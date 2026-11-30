// Mapa original da Missão 1 — Ocean Front / Broadway, Salisbury Beach.
// Quarteirões e interiores são ficção do jogo, inspirados na praia de 1945.
const SalisburyMap = (() => {
    const SIGNS = [
        { label: "KELLY'S LUNCH", color: '#7a2a1a' },
        { label: 'RAILROAD DRUGS', color: '#1a3a5a' },
        { label: 'BEACH NOVELTY', color: '#5a3a10' },
        { label: 'FROLICS HALL', color: '#3a1a3a' }
    ];

    function hash(x, y, s) {
        let n = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 1442695041);
        n = Math.imul(n ^ (n >>> 13), 1274126177);
        return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
    }

    class Map {
        constructor(width, height, tileSize) {
            this.width = width;
            this.height = height;
            this.tileSize = tileSize;
            this.terrain = this.generate();
            this.objectives = this.markObjectives();
            this.interiors = this.collectInteriors();
            this.layer = (typeof document !== 'undefined') ? this.prerender() : null;
            this.interiorLayer = (typeof document !== 'undefined') ? this.prerenderInteriors() : null;
        }

        generate() {
            const w = this.width, h = this.height;
            const t = Array.from({ length: h }, () => Array(w).fill('lot'));
            for (let y = 0; y < h; y++) {
                for (let x = 0; x < w; x++) {
                    if (x >= 35) t[y][x] = 'water';
                    else if (x >= 29) t[y][x] = 'sand';
                    else if (x >= 25) t[y][x] = (hash(x, y, 1) > 0.22 && !(x === 27 && y >= 10 && y <= 14)) ? 'dune' : 'sand';
                    else if (x >= 23) t[y][x] = 'boardwalk';
                    else t[y][x] = 'lot';
                }
            }
            // Ocean Front (N-S) entre o passeio e os cottages
            for (let y = 2; y < h - 2; y++) t[y][22] = 'road';
            // Broadway (E-W)
            for (let x = 4; x <= 23; x++) {
                t[11][x] = 'road';
                t[12][x] = 'road';
            }
            // rua local para oeste
            for (let x = 0; x <= 4; x++) t[11][x] = 'road';

            // Cottages em Ocean Front (lados da rua 22)
            const cottages = [
                [20, 4, 2, 2], [20, 7, 2, 2], [20, 15, 2, 3], [20, 19, 2, 2],
                [18, 5, 2, 2], [18, 16, 2, 2]
            ];
            cottages.forEach(([x, y, bw, bh]) => {
                for (let yy = y; yy < y + bh && yy < h; yy++)
                    for (let xx = x; xx < x + bw && xx < w; xx++)
                        t[yy][xx] = 'cottage';
            });

            // Quarteirão de lojas da Broadway
            const shops = [
                [8, 8, 3, 3, 0],   // Kelly's
                [12, 8, 3, 3, 1],  // Drugs
                [16, 8, 3, 3, 2],  // Novelty
                [8, 14, 4, 3, 3]   // Frolics Hall
            ];
            this.shopMeta = shops;
            shops.forEach(([x, y, bw, bh]) => {
                for (let yy = y; yy < y + bh && yy < h; yy++)
                    for (let xx = x; xx < x + bw && xx < w; xx++)
                        t[yy][xx] = 'shop';
            });

            // Esquadra de tijolo (Railroad Ave, ficção no quarteirão)
            for (let yy = 14; yy <= 16; yy++)
                for (let xx = 4; xx <= 6; xx++) t[yy][xx] = 'brick';

            // caminho de areia compacta nas dunas para o Panzer
            for (let x = 25; x <= 28; x++) t[12][x] = 'sand';
            t[11][26] = 'sand'; t[13][26] = 'sand';

            // Bosquetes nos fundos dos quarteirões (bloqueiam a visão, o tanque não entra).
            const groves = [[0, 0, 6, 6], [9, 0, 16, 3], [0, 18, 3, 23], [13, 19, 17, 23], [0, 8, 2, 9], [18, 22, 21, 23], [18, 0, 21, 1], [13, 15, 16, 17]];
            groves.forEach(([x0, y0, x1, y1]) => {
                for (let yy = y0; yy <= y1; yy++) for (let xx = x0; xx <= x1; xx++) {
                    if (t[yy][xx] !== 'lot') continue;
                    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
                    const rx = (x1 - x0) / 2 + 0.6, ry = (y1 - y0) / 2 + 0.6;
                    const dd = ((xx - cx) / rx) ** 2 + ((yy - cy) / ry) ** 2;
                    if (dd < 0.75 + (hash(xx, yy, 5) - 0.5) * 0.6) t[yy][xx] = 'trees';
                }
            });

            return t;
        }

        markObjectives() {
            // Dois pontos: Kelly's (porta para a Broadway) e Frolics
            return [
                { id: 'kellys', x: 9, y: 10, name: "Kelly's Lunch", owner: 'Allies' },
                { id: 'frolics', x: 10, y: 14, name: 'Frolics Hall', owner: 'Allies' }
            ];
        }

        collectInteriors() {
            const rooms = [];
            const seen = Array.from({ length: this.height }, () => Array(this.width).fill(false));
            const isB = (x, y) => {
                const t = this.terrain[y] && this.terrain[y][x];
                return t === 'shop' || t === 'cottage' || t === 'brick';
            };
            for (let y = 0; y < this.height; y++) {
                for (let x = 0; x < this.width; x++) {
                    if (!isB(x, y) || seen[y][x]) continue;
                    const tiles = [];
                    const q = [[x, y]];
                    seen[y][x] = true;
                    while (q.length) {
                        const [cx, cy] = q.pop();
                        tiles.push({ x: cx, y: cy, kind: this.terrain[cy][cx] });
                        [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dx, dy]) => {
                            const nx = cx + dx, ny = cy + dy;
                            if (ny >= 0 && nx >= 0 && ny < this.height && nx < this.width && isB(nx, ny) && !seen[ny][nx]) {
                                seen[ny][nx] = true;
                                q.push([nx, ny]);
                            }
                        });
                    }
                    rooms.push({ tiles, kind: tiles[0].kind });
                }
            }
            return rooms;
        }

        roomAt(x, y) {
            return this.interiors.find(r => r.tiles.some(t => t.x === x && t.y === y)) || null;
        }

        passable(unit, x, y) {
            if (x < 0 || y < 0 || x >= this.width || y >= this.height) return false;
            const t = this.terrain[y][x];
            if (t === 'water') return false;
            if (unit && unit.type === 'tank' && t === 'trees') return false;
            if (unit && unit.type === 'tank' && (t === 'cottage' || t === 'shop' || t === 'brick' || t === 'interior' || t === 'dune')) {
                // dunas: o tanque só passa no corredor de areia
                if (t === 'dune') return false;
                return false;
            }
            return true;
        }

        prerender() {
            const ts = this.tileSize, W = this.width * ts, H = this.height * ts;
            const c = document.createElement('canvas');
            c.width = W; c.height = H;
            const ctx = c.getContext('2d');
            if (typeof Sprites !== 'undefined') Sprites.crisp(ctx);
            if (typeof CC1Art !== 'undefined') {
                const art = CC1Art.paintTerrain(this);
                if (art) ctx.drawImage(art, 0, 0);
            } else this.paintAll(ctx, false);
            return c;
        }

        prerenderInteriors() {
            const ts = this.tileSize, W = this.width * ts, H = this.height * ts;
            const c = document.createElement('canvas');
            c.width = W; c.height = H;
            const ctx = c.getContext('2d');
            if (typeof Sprites !== 'undefined') Sprites.crisp(ctx);
            // só os edifícios: o resto da camada nunca é mostrado
            const ts2 = this.tileSize;
            for (let y = 0; y < this.height; y++) for (let x = 0; x < this.width; x++) {
                const typ = this.terrain[y][x];
                if (typ === 'shop' || typ === 'cottage' || typ === 'brick') this.paintInterior(ctx, x * ts2, y * ts2, ts2, typ, x, y);
            }
            return c;
        }

        paintAll(ctx, asInterior) {
            const ts = this.tileSize;
            for (let y = 0; y < this.height; y++) {
                for (let x = 0; x < this.width; x++) {
                    this.paintTile(ctx, x, y, ts, asInterior);
                }
            }
            if (!asInterior) this.paintSigns(ctx);
        }

        paintSigns(ctx) {
            const ts = this.tileSize;
            (this.shopMeta || []).forEach(meta => {
                const [x, y, bw, bh, si] = meta;
                const sign = SIGNS[si] || SIGNS[0];
                const southY = y + bh - 1;
                const southFacesRoad = this.terrain[southY + 1] && this.terrain[southY + 1][x] === 'road';
                const py = southFacesRoad ? southY * ts + ts - 15 : y * ts + 3;
                const px = x * ts;
                const w = bw * ts;
                ctx.fillStyle = '#0e0a06';
                ctx.fillRect(px + 10, py, w - 20, 11);
                ctx.fillStyle = sign.color;
                ctx.fillRect(px + 11, py + 1, w - 22, 9);
                ctx.fillStyle = '#e8d8a8';
                ctx.font = 'bold 7px Tahoma, sans-serif';
                ctx.textBaseline = 'middle';
                ctx.textAlign = 'center';
                ctx.fillText(sign.label, px + w / 2, py + 6);
                ctx.textAlign = 'left';
            });
        }

        paintTile(ctx, x, y, ts, asInterior) {
            const typ = this.terrain[y][x];
            const px = x * ts, py = y * ts;
            if (typ === 'water') this.dither(ctx, px, py, ts, ts, [[14, 50, 78], [20, 70, 100], [10, 36, 58], [40, 90, 110]], x, y);
            else if (typ === 'sand') this.dither(ctx, px, py, ts, ts, [[196, 176, 120], [180, 156, 100], [164, 140, 88], [210, 190, 130]], x, y);
            else if (typ === 'dune') {
                this.dither(ctx, px, py, ts, ts, [[196, 176, 120], [180, 156, 100], [164, 140, 88]], x, y);
                this.paintDuneGrass(ctx, px, py, ts, x, y);
            } else if (typ === 'boardwalk') this.paintBoardwalk(ctx, px, py, ts, x, y);
            else if (typ === 'road') this.paintRoad(ctx, px, py, ts, x, y);
            else if (typ === 'lot') this.dither(ctx, px, py, ts, ts, [[90, 110, 60], [70, 92, 48], [50, 70, 36], [110, 120, 70]], x, y);
            else if (typ === 'shop' || typ === 'cottage' || typ === 'brick') {
                if (asInterior) this.paintInterior(ctx, px, py, ts, typ, x, y);
                else this.paintBuilding(ctx, px, py, ts, typ, x, y);
            } else {
                this.dither(ctx, px, py, ts, ts, [[90, 110, 60], [70, 92, 48]], x, y);
            }
        }

        dither(ctx, px, py, w, h, pal, tx, ty) {
            for (let yy = 0; yy < h; yy++) {
                for (let xx = 0; xx < w; xx++) {
                    const n = hash(px + xx, py + yy, 3 + (tx || 0));
                    const col = pal[(n * pal.length) | 0];
                    ctx.fillStyle = 'rgb(' + col[0] + ',' + col[1] + ',' + col[2] + ')';
                    ctx.fillRect(px + xx, py + yy, 1, 1);
                }
            }
        }

        paintDuneGrass(ctx, px, py, ts, x, y) {
            for (let i = 0; i < 18; i++) {
                const gx = px + hash(x, y, 10 + i) * ts;
                const gy = py + hash(x, y, 20 + i) * ts;
                ctx.fillStyle = hash(x, i, 30) > 0.5 ? '#6a7a30' : '#4a5a20';
                ctx.fillRect(gx, gy, 1, 4 + hash(x, i, 40) * 5);
            }
        }

        paintBoardwalk(ctx, px, py, ts, x, y) {
            for (let yy = 0; yy < ts; yy++) {
                const plank = Math.floor((py + yy) / 4);
                const shade = hash(x, plank, 50);
                ctx.fillStyle = shade < 0.3 ? '#6a4a24' : shade < 0.7 ? '#8a6a38' : '#5a3a18';
                ctx.fillRect(px, py + yy, ts, 1);
            }
            ctx.fillStyle = '#2a1a0c';
            for (let yy = 0; yy < ts; yy += 4) ctx.fillRect(px, py + yy, ts, 1);
        }

        paintRoad(ctx, px, py, ts, x, y) {
            this.dither(ctx, px, py, ts, ts, [[50, 50, 52], [40, 40, 42], [70, 70, 68], [30, 30, 32]], x, y);
        }

        paintBuilding(ctx, px, py, ts, typ, x, y) {
            const n = this.neighbors(x, y, typ);
            this.dither(ctx, px, py, ts, ts, [[90, 80, 60], [70, 60, 44]], x, y);
            const padL = n.left ? 0 : 3, padR = n.right ? 0 : 3, padT = n.top ? 0 : 3, padB = n.bottom ? 0 : 3;
            if (typ === 'brick') {
                for (let yy = padT; yy < ts - padB; yy++) {
                    for (let xx = padL; xx < ts - padR; xx++) {
                        const brick = Math.floor((yy) / 4) % 2 === 0 ? (xx % 8 < 7) : ((xx + 4) % 8 < 7);
                        ctx.fillStyle = brick ? (hash(x * ts + xx, y * ts + yy, 60) > 0.5 ? '#7a3a2a' : '#6a3020') : '#3a2018';
                        ctx.fillRect(px + xx, py + yy, 1, 1);
                    }
                }
            } else {
                const roof = typ === 'shop' ? '#8a4a22' : '#7a6a40';
                const roof2 = typ === 'shop' ? '#6a3418' : '#5a4a28';
                for (let yy = padT; yy < ts - padB; yy++) {
                    const band = Math.floor((y * ts + yy) / 3);
                    ctx.fillStyle = (band % 2) ? roof : roof2;
                    ctx.fillRect(px + padL, py + yy, ts - padL - padR, 1);
                }
                // cumeeira E-O
                if (!n.top || !n.bottom) {
                    ctx.fillStyle = typ === 'shop' ? '#4a2410' : '#3a2e18';
                    const mid = py + (padT + (ts - padB)) / 2;
                    ctx.fillRect(px + padL, mid, ts - padL - padR, 2);
                }
                ctx.fillStyle = '#2a1a0c';
                if (!n.bottom) ctx.fillRect(px + padL, py + ts - padB - 2, ts - padL - padR, 2);
                if (!n.top) ctx.fillRect(px + padL, py + padT, ts - padL - padR, 2);
                if (!n.top && hash(x, y, 90) > 0.62) {
                    ctx.fillStyle = '#4a3020';
                    ctx.fillRect(px + Math.floor(ts * 0.62), py + padT + 3, 5, 7);
                    ctx.fillStyle = '#2a1a10';
                    ctx.fillRect(px + Math.floor(ts * 0.62) - 1, py + padT + 2, 7, 3);
                }
            }
        }

        paintInterior(ctx, px, py, ts, typ, x, y) {
            this.dither(ctx, px, py, ts, ts, typ === 'brick'
                ? [[80, 70, 60], [60, 52, 44], [100, 90, 80]]
                : [[150, 120, 72], [130, 100, 60], [110, 84, 48], [160, 128, 80]], x, y);
            ctx.fillStyle = 'rgba(40,20,8,0.35)';
            for (let yy = 0; yy < ts; yy += 5) ctx.fillRect(px, py + yy, ts, 1);
            const n = this.neighbors(x, y, typ);
            const wall = typ === 'brick' ? '#4a3028' : '#5a4030';
            const wallD = typ === 'brick' ? '#2a1814' : '#3a2818';
            if (!n.left) { ctx.fillStyle = wall; ctx.fillRect(px, py, 5, ts); ctx.fillStyle = wallD; ctx.fillRect(px + 4, py, 1, ts); }
            if (!n.right) { ctx.fillStyle = wall; ctx.fillRect(px + ts - 5, py, 5, ts); ctx.fillStyle = wallD; ctx.fillRect(px + ts - 5, py, 1, ts); }
            if (!n.top) { ctx.fillStyle = wall; ctx.fillRect(px, py, ts, 5); ctx.fillStyle = wallD; ctx.fillRect(px, py + 4, ts, 1); }
            if (!n.bottom) { ctx.fillStyle = wall; ctx.fillRect(px, py + ts - 5, ts, 5); ctx.fillStyle = wallD; ctx.fillRect(px, py + ts - 5, ts, 1); }
            if (!n.left && hash(x, y, 82) > 0.4) {
                ctx.fillStyle = '#8aa0b0';
                ctx.fillRect(px + 1, py + 14, 3, 10);
            }
            // móveis simples
            if (hash(x, y, 80) > 0.45) {
                ctx.fillStyle = typ === 'brick' ? '#3a2a1a' : '#5a3a1a';
                ctx.fillRect(px + 8, py + 10, 16, 8);
                ctx.fillStyle = '#2a1a0c';
                ctx.fillRect(px + 8, py + 10, 16, 1);
            }
            if (hash(x, y, 81) > 0.6) {
                ctx.fillStyle = '#c0b090';
                ctx.fillRect(px + ts - 14, py + ts - 16, 8, 10);
            }
            // porta para a estrada (sul ou norte)
            if ((!n.bottom && this.terrain[y + 1] && this.terrain[y + 1][x] === 'road') ||
                (!n.top && this.terrain[y - 1] && this.terrain[y - 1][x] === 'road')) {
                ctx.fillStyle = '#1a1208';
                if (!n.bottom && this.terrain[y + 1] && this.terrain[y + 1][x] === 'road')
                    ctx.fillRect(px + ts / 2 - 4, py + ts - 6, 8, 6);
                else
                    ctx.fillRect(px + ts / 2 - 4, py, 8, 6);
            }
        }

        // nomes dos edifícios em texto branco com sombra, direto no mapa (como no CC1)
        labels() {
            if (this._labels) return this._labels;
            const ts = this.tileSize;
            const out = [];
            const isObj = (x, y, bw, bh) => (this.objectives || []).some(o => o.x >= x && o.x < x + bw && o.y >= y && o.y < y + bh);
            (this.shopMeta || []).forEach(([x, y, bw, bh, si]) => {
                if (isObj(x, y, bw, bh)) return;
                out.push({ text: (SIGNS[si] || SIGNS[0]).label, x: (x + bw / 2) * ts, y: (y + bh / 2) * ts - 6 });
            });
            out.push({ text: 'DELEGACIA', x: 5.5 * ts, y: 15.5 * ts - 6 });
            out.push({ text: 'Chalés da Ocean Front', x: 20.6 * ts, y: 1.5 * ts });
            this._labels = out;
            return out;
        }

        drawLabels(ctx) {
            ctx.font = 'bold 9px Tahoma, sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            this.labels().forEach(l => {
                ctx.fillStyle = '#000';
                ctx.fillText(l.text, l.x + 1, l.y + 1);
                ctx.fillStyle = '#f4f4ec';
                ctx.fillText(l.text, l.x, l.y);
            });
            ctx.textAlign = 'left';
        }

        neighbors(x, y, typ) {
            const g = (xx, yy) => this.terrain[yy] && this.terrain[yy][xx] === typ;
            return { left: g(x - 1, y), right: g(x + 1, y), top: g(x, y - 1), bottom: g(x, y + 1) };
        }

        draw(ctx, openRooms) {
            if (typeof Sprites !== 'undefined') Sprites.crisp(ctx);
            if (this.layer) ctx.drawImage(this.layer, 0, 0);
            // revela interiores das salas abertas
            if (this.interiorLayer && openRooms && openRooms.length) {
                const ts = this.tileSize;
                openRooms.forEach(room => {
                    room.tiles.forEach(t => {
                        ctx.drawImage(
                            this.interiorLayer,
                            t.x * ts, t.y * ts, ts, ts,
                            t.x * ts, t.y * ts, ts, ts
                        );
                    });
                });
            }
            this.drawLabels(ctx);
            // objetivos
            this.objectives.forEach(o => {
                const ts = this.tileSize;
                if (typeof CC1Art !== 'undefined') { CC1Art.drawObjective(ctx, o, ts); return; }
                ctx.strokeStyle = o.owner === 'Germany' ? '#8a4a40' : o.owner === 'Allies' ? '#6a8aa0' : '#d4b44a';
                ctx.lineWidth = 1;
                ctx.strokeRect(o.x * ts + 2, o.y * ts + 2, ts - 4, ts - 4);
            });
        }
    }

    return Map;
})();

if (typeof module !== 'undefined' && module.exports) module.exports = { SalisburyMap };
