// Arte procedural no espírito de Close Combat (1996), vista de cima.
// Tudo é desenhado pixel a pixel por código; nenhum asset do jogo original é usado.
const CC1Art = (() => {
    function hash(x, y, s) {
        let n = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 1442695041);
        n = Math.imul(n ^ (n >>> 13), 1274126177);
        return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
    }
    function vnoise(x, y, scale, seed) {
        const gx = x / scale, gy = y / scale;
        const x0 = Math.floor(gx), y0 = Math.floor(gy);
        const fx = gx - x0, fy = gy - y0;
        const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
        const a = hash(x0, y0, seed), b = hash(x0 + 1, y0, seed);
        const c = hash(x0, y0 + 1, seed), d = hash(x0 + 1, y0 + 1, seed);
        return (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v;
    }
    function fbm(x, y, scale, seed) {
        return 0.58 * vnoise(x, y, scale, seed) + 0.28 * vnoise(x, y, scale / 2.3, seed + 7) + 0.14 * vnoise(x, y, scale / 5, seed + 13);
    }
    const isBuilding = t => t === 'shop' || t === 'cottage' || t === 'brick';
    const pick = (pal, r) => pal[Math.min(pal.length - 1, (r * pal.length) | 0)];

    const GRASS = [[26, 70, 20], [38, 92, 28], [52, 112, 34], [68, 130, 42], [88, 148, 50]];
    const GRASS_DRY = [[44, 76, 24], [58, 92, 30], [74, 108, 36], [90, 122, 44], [108, 136, 52]];
    const HAY = [[218, 178, 70], [200, 160, 56], [182, 140, 46], [160, 122, 42], [132, 100, 38]];
    // Campos de feno-de-salina e trigo no lado de terra (centro e raios em casas).
    const FIELDS = [
        { cx: 11.5, cy: 1.6, rx: 4.6, ry: 1.9, seed: 1 },
        { cx: 8.2, cy: 20.6, rx: 4.0, ry: 2.6, seed: 2 },
        { cx: 14.8, cy: 6.2, rx: 2.8, ry: 1.25, seed: 3 },
        { cx: 5.6, cy: 8.9, rx: 1.7, ry: 1.05, seed: 4 },
        { cx: 1.9, cy: 8.7, rx: 1.6, ry: 1.3, seed: 5 },
        { cx: 19.4, cy: 23.4, rx: 2.4, ry: 1.3, seed: 6 }
    ];
    // campo = superelipse girada (cantos de lavoura) com borda rasgada por ruído em duas escalas
    function fieldAt(px, py, ts) {
        for (let i = 0; i < FIELDS.length; i++) {
            const f = FIELDS[i];
            const ang = (hash(f.seed, 0, 299) - 0.5) * 0.5;
            const ux = px / ts - f.cx, uy = py / ts - f.cy;
            const rx = ux * Math.cos(ang) + uy * Math.sin(ang), ry = -ux * Math.sin(ang) + uy * Math.cos(ang);
            const ax = Math.abs(rx / f.rx), ay = Math.abs(ry / f.ry);
            if (ax > 1.5 || ay > 1.5) continue;
            const d = Math.pow(ax, 3.2) + Math.pow(ay, 3.2);
            const edge = 0.62 + 0.5 * fbm(px, py, 30, 300 + f.seed) + 0.28 * (vnoise(px, py, 6, 330 + f.seed) - 0.5);
            if (d * edge < 0.85) return i;
        }
        return -1;
    }
    function hayPixel(px, py, f) {
        const r = hash(px, py, 301), r2 = hash(px, py, 302);
        const streak = vnoise(px * 4, py * 0.3, 9, 310 + f);
        const patch = vnoise(px, py, 40, 320 + f);
        if (r2 < 0.045) return [96, 72, 34];
        if (r2 > 0.972) return [230, 210, 126];
        if (r2 > 0.955) return [104, 112, 48];
        const v = r * 0.62 + streak * 0.38 + (patch - 0.5) * 0.3;
        return HAY[Math.max(0, Math.min(4, Math.floor((1 - v) * 5)))];
    }
    const BROWN = [[92, 64, 30], [72, 50, 24], [112, 82, 42], [60, 40, 20]];
    const PLANK_SHOP = [[176, 110, 46], [158, 94, 38], [190, 124, 56], [140, 82, 32]];
    const PLANK_COTT = [[150, 118, 80], [132, 102, 66], [164, 132, 92], [118, 90, 58]];
    const BOARD = [[140, 102, 54], [124, 88, 44], [154, 116, 64], [112, 78, 38]];
    const LEAF = [[12, 32, 10], [22, 54, 16], [36, 80, 24], [56, 108, 34], [92, 136, 50]];

    // ---- Terreno -----------------------------------------------------------
    function buildingRects(map) {
        const ts = map.tileSize;
        return (map.interiors || []).map((room, id) => {
            let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
            room.tiles.forEach(t => { x0 = Math.min(x0, t.x); y0 = Math.min(y0, t.y); x1 = Math.max(x1, t.x); y1 = Math.max(y1, t.y); });
            return { id, kind: room.kind, x0: x0 * ts, y0: y0 * ts, w: (x1 - x0 + 1) * ts, h: (y1 - y0 + 1) * ts };
        });
    }

    function paintTerrain(map) {
        if (typeof document === 'undefined') return null;
        const ts = map.tileSize, W = map.width * ts, H = map.height * ts;
        const c = document.createElement('canvas');
        c.width = W; c.height = H;
        const ctx = c.getContext('2d');
        const img = ctx.createImageData(W, H);
        const d = img.data;
        const T = map.terrain;
        const tAt = (px, py) => {
            const tx = Math.min(map.width - 1, Math.max(0, Math.floor(px / ts)));
            const ty = Math.min(map.height - 1, Math.max(0, Math.floor(py / ts)));
            const t = T[ty][tx];
            return t === 'trees' ? 'lot' : t;
        };
        const rects = buildingRects(map);
        const rectIdx = new Int16Array(map.width * map.height).fill(-1);
        rects.forEach(r => {
            for (let y = r.y0 / ts; y < (r.y0 + r.h) / ts; y++) for (let x = r.x0 / ts; x < (r.x0 + r.w) / ts; x++) rectIdx[y * map.width + x] = r.id;
        });
        const bmask = new Uint8Array(W * H);
        const set = (i, col) => { d[i] = col[0]; d[i + 1] = col[1]; d[i + 2] = col[2]; d[i + 3] = 255; };

        for (let py = 0; py < H; py++) {
            for (let px = 0; px < W; px++) {
                const i = (py * W + px) * 4;
                const exact = tAt(px, py);
                let t = exact;
                if (!isBuilding(exact) && exact !== 'boardwalk') {
                    const big = exact === 'water' || exact === 'sand' ? 20 : 12;
                    const jx = px + (vnoise(px, py, 7, 11) - 0.5) * 12 + (vnoise(px, py, 29, 12) - 0.5) * big;
                    const jy = py + (vnoise(px, py, 7, 21) - 0.5) * 12 + (vnoise(px, py, 29, 22) - 0.5) * big;
                    const jt = tAt(jx, jy);
                    if (!isBuilding(jt) && jt !== 'boardwalk') t = jt;
                }
                if (isBuilding(exact)) {
                    const r = rects[rectIdx[Math.floor(py / ts) * map.width + Math.floor(px / ts)]];
                    set(i, r ? roofPixel(r, px - r.x0, py - r.y0) : [80, 70, 50]);
                    bmask[py * W + px] = 1;
                    continue;
                }
                set(i, groundPixel(t, px, py, ts, map));
            }
        }
        const ctxBuf = { d, W, H, ts, map };
        shoreFoam(ctxBuf);
        buildingShadows(ctxBuf, bmask);
        tankTracks(ctxBuf);
        ctxBuf.bmask = bmask;
        ctxBuf.noRoof = true;
        courtyard(ctxBuf);
        fieldHedges(ctxBuf, map);
        dirtTracks(ctxBuf);
        decorLines(ctxBuf, map);
        beachWire(ctxBuf);
        landingCraft(ctxBuf);
        craters(ctxBuf, map, bmask);
        duneGrass(ctxBuf, map);
        trees(ctxBuf, map, bmask);
        ctxBuf.noRoof = false;
        roofDamage(ctxBuf, rects);
        ctx.putImageData(img, 0, 0);
        return c;
    }

    function groundPixel(t, px, py, ts, map) {
        const r = hash(px, py, 3), r2 = hash(px, py, 4);
        if (t === 'water') {
            const n = fbm(px, py, 46, 51);
            const deep = Math.min(1, Math.max(0, (px / ts - 35) / 5));
            const ripple = vnoise(px * 2.4, py * 0.45, 10, 53);
            if (ripple > 0.74 && r > 0.25) return [44 - deep * 10, 94 - deep * 16, 114 - deep * 14];
            const k = n * 0.7 + r * 0.3;
            return k < 0.35 ? [12, 40 - deep * 6, 62 - deep * 6] : k < 0.65 ? [16, 52 - deep * 8, 76 - deep * 8] : [22, 64 - deep * 10, 88 - deep * 8];
        }
        if (t === 'sand' || t === 'dune') {
            const n = fbm(px, py, 30, 31);
            let base = n < 0.45 ? [184, 164, 112] : n < 0.6 ? [196, 178, 124] : [206, 190, 136];
            if (r < 0.10) base = [156, 136, 90];
            else if (r > 0.94) base = [222, 208, 160];
            else if (r2 < 0.012) base = [108, 94, 68];
            let k = 1;
            if (t === 'dune') {
                const hl = vnoise(px - 5, py - 5, 34, 41) - vnoise(px + 5, py + 5, 34, 41);
                k = 0.96 + hl * 0.75;
            }
            const wet = Math.max(0, Math.min(1, (px / ts - 33.2) / 1.8));
            const col = base.map(v => v * k);
            if (wet > 0) return col.map((v, j) => v * (1 - wet * 0.32) + [120, 108, 80][j] * wet * 0.1);
            return col;
        }
        if (t === 'road') {
            const n = fbm(px, py, 18, 61);
            let col = n < 0.5 ? [46, 46, 48] : [56, 56, 56];
            if (r < 0.16) col = [32, 32, 34];
            else if (r > 0.9) col = [78, 76, 72];
            const tx = px / ts;
            if (tx > 18 && r2 < 0.012 * (tx - 18)) col = [170, 152, 104];
            if (vnoise(px, py, 3, 62) > 0.86 && r > 0.4) col = [26, 26, 28];
            return col;
        }
        if (t === 'boardwalk') {
            const plank = Math.floor(py / 4);
            if (py % 4 === 0) return [40, 26, 12];
            const off = hash(plank, 0, 70) * 96;
            const seg = Math.floor((px + off) / 96);
            if (Math.floor(px + off) % 96 === 0) return [52, 34, 16];
            const base = pick(BOARD, hash(plank, seg, 71));
            const g = (r - 0.5) * 18;
            const lx = px - 23 * ts;
            if (lx < 2 || lx >= 2 * ts - 2) return [46, 30, 14];
            return base.map(v => v + g);
        }
        // campos de feno/trigo sobre a grama
        if (map) {
            const f = fieldAt(px, py, ts);
            if (f >= 0) return hayPixel(px, py, f);
        }
        // grama: ruído fino por pixel, mais clara e granulada
        const n = fbm(px, py, 44, 1);
        const patch = vnoise(px, py, 110, 2);
        if (r2 < 0.03 + 0.06 * patch) return pick(BROWN, hash(px, py, 5));
        if (r2 > 0.965) return [132, 160, 64];
        if (r2 > 0.945) return [16, 42, 12];
        const pal = patch > 0.74 ? GRASS_DRY : GRASS;
        const v = n * 0.42 + r * 0.72 - 0.08;
        return pal[Math.max(0, Math.min(4, Math.floor(v * 5)))];
    }

    function roofPixel(rect, lx, ly) {
        const w = rect.w, h = rect.h;
        const r = hash(rect.x0 + lx, rect.y0 + ly, 81);
        if (rect.kind === 'brick') {
            if (lx < 5 || ly < 5 || lx >= w - 5 || ly >= h - 5) {
                const mortar = (ly % 4 === 0) || ((lx + (Math.floor(ly / 4) % 2) * 4) % 8 === 0);
                if (lx < 1 || ly < 1 || lx >= w - 1 || ly >= h - 1) return [24, 16, 12];
                return mortar ? [44, 42, 38] : (r > 0.5 ? [128, 126, 118] : [104, 102, 96]);
            }
            const g = r < 0.2 ? [78, 76, 70] : r > 0.85 ? [130, 126, 116] : [100, 98, 90];
            if (lx > w * 0.3 && lx < w * 0.3 + 10 && ly > h * 0.4 && ly < h * 0.4 + 8) return [52, 52, 50];
            return g;
        }
        const pal = rect.kind === 'shop' ? PLANK_SHOP : PLANK_COTT;
        if (lx < 1 || ly < 1 || lx >= w - 1 || ly >= h - 1) return [14, 8, 4];
        if (lx < 4 || ly < 4 || lx >= w - 4 || ly >= h - 4) {
            return (lx === 1 || ly === 1) ? [96, 60, 26] : [40, 24, 10];
        }
        const midY = Math.floor(h / 2), midX = Math.floor(w / 2);
        if (Math.abs(ly - midY) <= 1) return ly === midY - 1 ? [92, 58, 26] : [38, 22, 10];
        if (w >= 120 && Math.abs(lx - midX) <= 1) return lx === midX - 1 ? [92, 58, 26] : [38, 22, 10];
        const plank = Math.floor(lx / 4);
        if (lx % 4 === 0) return rect.kind === 'shop' ? [70, 40, 16] : [70, 54, 34];
        const seg = Math.floor((ly + hash(plank, rect.id, 83) * 40) / 40);
        const base = pick(pal, hash(plank, seg * 7 + rect.id, 82));
        const g = (r - 0.5) * 22 + (hash(rect.x0 + lx, Math.floor((rect.y0 + ly) / 3), 84) - 0.5) * 12;
        if (r > 0.992) return [60, 36, 14];
        return base.map(v => v + g);
    }

    function mul(buf, x, y, f) {
        x |= 0; y |= 0;
        if (x < 0 || y < 0 || x >= buf.W || y >= buf.H) return;
        if (buf.noRoof && buf.bmask && buf.bmask[y * buf.W + x]) return;
        const i = (y * buf.W + x) * 4;
        buf.d[i] *= f; buf.d[i + 1] *= f; buf.d[i + 2] *= f;
    }
    function put(buf, x, y, col) {
        x |= 0; y |= 0;
        if (x < 0 || y < 0 || x >= buf.W || y >= buf.H) return;
        if (buf.noRoof && buf.bmask && buf.bmask[y * buf.W + x]) return;
        const i = (y * buf.W + x) * 4;
        buf.d[i] = col[0]; buf.d[i + 1] = col[1]; buf.d[i + 2] = col[2];
    }
    function isWaterPx(buf, x, y) {
        const i = (y * buf.W + x) * 4;
        const d = buf.d;
        return d[i + 2] > d[i] + 30 && d[i + 2] > 50;
    }

    function shoreFoam(buf) {
        const { W, H } = buf;
        for (let y = 0; y < H; y++) {
            let shore = -1;
            for (let x = Math.floor(W * 0.78); x < W; x++) {
                if (isWaterPx(buf, x, y)) { shore = x; break; }
            }
            if (shore < 0) continue;
            const w1 = 3 + Math.floor(vnoise(0, y, 14, 91) * 7);
            for (let k = 0; k < w1; k++) {
                if (hash(shore + k, y, 92) < 0.85 - k * 0.09) put(buf, shore + k, y, [216, 222, 214]);
            }
            for (let k = 1; k < 4; k++) mul(buf, shore - k, y, 0.86);
            const off = 16 + Math.floor(vnoise(0, y, 20, 93) * 10);
            const w2 = Math.floor(vnoise(0, y, 9, 94) * 4);
            for (let k = 0; k < w2; k++) if (hash(shore + off + k, y, 95) < 0.6) put(buf, shore + off + k, y, [150, 176, 178]);
        }
    }

    function buildingShadows(buf, bmask) {
        const { W, H } = buf;
        for (let y = 0; y < H; y++) {
            for (let x = 0; x < W; x++) {
                if (bmask[y * W + x]) continue;
                let sh = false;
                for (let k = 2; k <= 7 && !sh; k++) {
                    const sx = x - k, sy = y - k;
                    if (sx >= 0 && sy >= 0 && bmask[sy * W + sx]) sh = true;
                }
                if (sh) mul(buf, x, y, 0.52);
            }
        }
    }

    function tankTracks(buf) {
        const ts = buf.ts;
        const cy = 12 * ts + ts / 2;
        for (let x = Math.floor(29.6 * ts); x < 36 * ts; x++) {
            [-8, 7].forEach(o => {
                for (let w = 0; w < 4; w++) {
                    const y = cy + o + w + Math.round(Math.sin(x / 40) * 1.5);
                    if (x % 3 === 0) mul(buf, x, y, 0.72);
                    else mul(buf, x, y, 0.88);
                }
            });
        }
    }

    // muros, sebes, cercas e trincheiras (só decoração)
    const DECOR_LINES = [
        { kind: 'wall', pts: [[7.3, 0.2], [7.3, 6.8], [0.2, 7.4]] },
        { kind: 'hedge', pts: [[0, 17.6], [5.5, 17.4], [11.6, 17.7]] },
        { kind: 'hedge', pts: [[12.3, 17.7], [12.4, 21], [12.2, 23.9]] },
        { kind: 'hedge', pts: [[8.2, 4.4], [12.5, 4.2], [17.2, 4.5]] },
        { kind: 'fence', pts: [[17.6, 2.2], [17.6, 9.8]] },
        { kind: 'fence', pts: [[17.6, 13.6], [17.6, 21.6]] },
        { kind: 'wall', pts: [[3.6, 13.4], [7.4, 13.4], [7.4, 17.2]] },
        { kind: 'trench', pts: [[25.6, 1.6], [25.3, 3.2], [25.8, 4.8], [25.4, 6.4], [25.7, 8.2], [25.5, 9.6]] },
        { kind: 'trench', pts: [[25.5, 14.6], [25.8, 16.2], [25.3, 17.8], [25.7, 19.6], [25.4, 21.4], [25.6, 22.6]] },
        { kind: 'trench', pts: [[12.6, 13.55], [14.2, 13.4], [15.8, 13.62], [17.2, 13.45]] }
    ];

    function walkLine(buf, pts, fn) {
        const ts = buf.ts;
        for (let s = 0; s < pts.length - 1; s++) {
            const ax = pts[s][0] * ts, ay = pts[s][1] * ts, bx = pts[s + 1][0] * ts, by = pts[s + 1][1] * ts;
            const len = Math.hypot(bx - ax, by - ay);
            const nx = -(by - ay) / len, ny = (bx - ax) / len;
            for (let k = 0; k <= len; k++) {
                const t = k / len;
                const wob = (vnoise(ax + k, ay, 9, 101) - 0.5) * 3;
                fn(ax + (bx - ax) * t + nx * wob, ay + (by - ay) * t + ny * wob, nx, ny, k);
            }
        }
    }

    function decorLines(buf, map) {
        DECOR_LINES.forEach(line => {
            if (line.kind === 'hedge') {
                walkLine(buf, line.pts, (x, y, nx, ny, k) => {
                    const r = 1.6 + vnoise(x, y, 5, 102) * 1.8;
                    for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
                        const dd = Math.hypot(dx, dy);
                        if (dd > r) continue;
                        const h = hash(x + dx | 0, y + dy | 0, 103);
                        put(buf, x + dx, y + dy, h > 0.86 ? [58, 90, 30] : h > 0.4 ? [26, 46, 16] : [16, 30, 10]);
                    }
                    if (k % 2 === 0) { mul(buf, x + r + 2, y + r + 2, 0.7); mul(buf, x + r + 1, y + r + 3, 0.75); }
                });
            } else if (line.kind === 'wall') {
                walkLine(buf, line.pts, (x, y, nx, ny, k) => {
                    const stone = Math.floor(k / 3);
                    const gap = k % 3 === 0;
                    const tone = hash(stone, 0, 104);
                    const col = gap ? [34, 32, 28] : tone < 0.33 ? [96, 94, 88] : tone < 0.66 ? [74, 72, 66] : [122, 120, 110];
                    put(buf, x, y, col); put(buf, x + nx, y + ny, gap ? col : col.map(v => v * 0.8));
                    mul(buf, x + 2, y + 2, 0.6); mul(buf, x + 3, y + 2, 0.7);
                });
            } else if (line.kind === 'fence') {
                walkLine(buf, line.pts, (x, y, nx, ny, k) => {
                    put(buf, x, y, [58, 40, 22]);
                    if (k % 7 === 0) { put(buf, x + nx, y + ny, [40, 26, 14]); put(buf, x - nx, y - ny, [40, 26, 14]); }
                    mul(buf, x + 2, y + 2, 0.75);
                });
            } else if (line.kind === 'trench') {
                walkLine(buf, line.pts, (x, y, nx, ny, k) => {
                    for (let w = -2; w <= 2; w++) put(buf, x + nx * w, y + ny * w, Math.abs(w) <= 1 ? [30, 22, 14] : [54, 40, 24]);
                    if (hash(k, 1, 105) > 0.3) put(buf, x + nx * 3.5, y + ny * 3.5, [150, 128, 88]);
                    if (hash(k, 2, 105) > 0.5) put(buf, x - nx * 3.5, y - ny * 3.5, [128, 108, 74]);
                    if (hash(k, 3, 105) > 0.8) put(buf, x + nx * 4.5, y + ny * 4.5, [112, 94, 64]);
                });
            }
        });
        // tocas individuais atrás da duna
        [[26.4, 5.4], [26.6, 15.6], [26.2, 19.8], [27.6, 3.4]].forEach(([tx, ty], j) => {
            const cx = tx * buf.ts, cy = ty * buf.ts;
            for (let dy = -5; dy <= 5; dy++) for (let dx = -5; dx <= 5; dx++) {
                const dd = Math.hypot(dx / 1.2, dy);
                if (dd < 3) put(buf, cx + dx, cy + dy, [30, 22, 14]);
                else if (dd < 5 && hash(dx, dy, 106 + j) > 0.4) put(buf, cx + dx, cy + dy, [150, 128, 88]);
            }
        });
    }

    // arame farpado da Guarda Estadual na areia
    function beachWire(buf) {
        const ts = buf.ts;
        [[30.4, 1.5, 9.2], [30.8, 15.2, 22.6], [32.2, 4.5, 8.5]].forEach(([tx, y0, y1], j) => {
            const x = tx * ts;
            for (let y = y0 * ts; y < y1 * ts; y++) {
                const zig = ((y % 8) < 4 ? (y % 4) : 4 - (y % 4)) - 2;
                if (hash(j, y, 141) > 0.12) put(buf, x + zig, y, [74, 72, 66]);
                if (hash(j, y, 142) > 0.5) put(buf, x - zig, y, [96, 94, 86]);
                if (y % 22 === 0) { for (let k = -3; k <= 3; k++) put(buf, x + k * 0.3, y + k, [52, 40, 26]); }
                mul(buf, x + 2, y + 2, 0.85);
            }
        });
    }

    // barcaça de desembarque encalhada (o Kampfgruppe chegou por aqui)
    function landingCraft(buf) {
        const ts = buf.ts;
        const x0 = Math.round(34.3 * ts), y0 = Math.round(17.2 * ts), L = Math.round(2.6 * ts), Wd = 30;
        for (let y = y0 - 2; y < y0 + Wd + 6; y++) for (let x = x0 - 2; x < x0 + L + 6; x++) {
            const lx = x - x0, ly = y - y0;
            if (lx >= 4 && ly >= 4 && lx < L + 4 && ly < Wd + 4 && !(lx < L && ly < Wd)) { mul(buf, x, y, 0.5); continue; }
            if (lx < 0 || ly < 0 || lx >= L || ly >= Wd) continue;
            const bow = lx < 10;
            const r = hash(x, y, 143);
            let col;
            if (lx < 2 || ly < 2 || lx >= L - 2 || ly >= Wd - 2) col = [36, 38, 36];
            else if (bow) col = ly % 3 === 0 ? [60, 62, 58] : [86, 88, 82];
            else if (ly >= 6 && ly < Wd - 6 && lx < L - 22) col = r > 0.85 ? [70, 64, 50] : [52, 54, 50];
            else if (lx >= L - 22) col = (lx === L - 22 || lx === L - 10) ? [40, 42, 40] : [96, 98, 92];
            else col = [104, 106, 100];
            if (r > 0.97) col = [120, 72, 40];
            put(buf, x, y, col);
        }
        // caixas abandonadas e marcas de botas até a areia
        for (let i = 0; i < 6; i++) {
            const bx = x0 - 20 - hash(i, 1, 144) * 40, by = y0 + hash(i, 2, 144) * Wd;
            for (let dy = 0; dy < 4; dy++) for (let dx = 0; dx < 6; dx++) put(buf, bx + dx, by + dy, dx === 0 || dy === 0 ? [60, 44, 24] : [104, 78, 44]);
            mul(buf, bx + 6, by + 4, 0.6);
        }
        for (let k = 0; k < 220; k++) {
            const fx = x0 - hash(k, 3, 145) * 6 * ts, fy = y0 + Wd / 2 + (hash(k, 4, 145) - 0.5) * 2.2 * ts * (0.3 + hash(k, 3, 145));
            mul(buf, fx, fy, 0.8);
        }
    }

    // sebes que acompanham a borda irregular dos campos (com falhas, como nas sebes reais)
    function fieldHedges(buf, map) {
        const ts = buf.ts;
        FIELDS.forEach((f, fi) => {
            const steps = Math.round((f.rx + f.ry) * 90);
            for (let k = 0; k < steps; k++) {
                const a = k / steps * Math.PI * 2;
                if (vnoise(k, fi * 50, 30, 330) < 0.42) continue;
                const cx = f.cx * ts, cy = f.cy * ts;
                const ex = Math.cos(a) * f.rx * ts, ey = Math.sin(a) * f.ry * ts;
                let t = 0.4, last = -1;
                for (; t < 1.6; t += 0.01) {
                    const x = cx + ex * t, y = cy + ey * t;
                    if (x < 0 || y < 0 || x >= buf.W || y >= buf.H) break;
                    if (fieldAt(x, y, ts) !== fi) { last = t; break; }
                }
                if (last < 0) continue;
                const x = cx + ex * last, y = cy + ey * last;
                const tx = Math.floor(x / ts), ty = Math.floor(y / ts);
                if (!map.terrain[ty] || (map.terrain[ty][tx] !== 'lot' && map.terrain[ty][tx] !== 'trees')) continue;
                const r = 1.2 + vnoise(x, y, 4, 331) * 1.6 + (hash(k, fi, 332) > 0.93 ? 2 : 0);
                for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
                    if (Math.hypot(dx, dy) > r) continue;
                    const h = hash(x + dx | 0, y + dy | 0, 333);
                    put(buf, x + dx, y + dy, h > 0.85 ? [62, 98, 32] : h > 0.4 ? [28, 50, 16] : [16, 32, 10]);
                }
                mul(buf, x + r + 1, y + r + 1, 0.65);
            }
        });
    }

    // trilhas de terra: tracejado marrom fino, em curva suave
    const TRACKS = [
        [[3.0, 11.0], [2.6, 7.4], [9.2, 3.7]],
        [[11.2, 12.9], [7.6, 17.6], [9.6, 23.8]],
        [[0.0, 13.6], [2.2, 14.0], [3.4, 17.2]],
        [[18.4, 12.9], [16.6, 15.2], [15.0, 19.4]],
        [[17.0, 8.0], [14.0, 7.8], [11.0, 6.4]]
    ];
    function dirtTracks(buf) {
        const ts = buf.ts;
        TRACKS.forEach((tr, ti) => {
            const [a, b, c] = tr.map(p => [p[0] * ts, p[1] * ts]);
            const len = Math.hypot(b[0] - a[0], b[1] - a[1]) + Math.hypot(c[0] - b[0], c[1] - b[1]);
            for (let k = 0; k <= len; k++) {
                const t = k / len, u = 1 - t;
                const x = u * u * a[0] + 2 * u * t * b[0] + t * t * c[0];
                const y = u * u * a[1] + 2 * u * t * b[1] + t * t * c[1];
                if ((k + ti * 3) % 7 >= 5) continue;
                // duas trilhas de roda, terra clara com borda escura
                const dx = (2 * u * (b[0] - a[0]) + 2 * t * (c[0] - b[0])), dy = (2 * u * (b[1] - a[1]) + 2 * t * (c[1] - b[1]));
                const dl = Math.hypot(dx, dy) || 1, nx = -dy / dl, ny = dx / dl;
                [-2, 2].forEach(o => {
                    put(buf, x + nx * o, y + ny * o, hash(k, ti + o, 340) > 0.5 ? [146, 112, 66] : [124, 92, 52]);
                    if (hash(k, ti + o, 341) > 0.55) put(buf, x + nx * o * 1.5, y + ny * o * 1.5, [72, 52, 28]);
                });
            }
        });
    }

    // pátio de pedra da delegacia (cinza pontilhado, muro baixo)
    function courtyard(buf) {
        const ts = buf.ts;
        const x0 = Math.round(1.4 * ts), y0 = Math.round(14.1 * ts), x1 = Math.round(3.92 * ts), y1 = Math.round(16.9 * ts);
        for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
            const r = hash(x, y, 350);
            const edge = x - x0 < 2 || y - y0 < 2 || y1 - y < 3;
            if (edge) { if ((x + y) % 3) put(buf, x, y, r > 0.5 ? [118, 116, 108] : [84, 82, 76]); else put(buf, x, y, [40, 38, 34]); continue; }
            put(buf, x, y, r < 0.15 ? [86, 84, 80] : r > 0.85 ? [150, 148, 140] : r > 0.5 ? [124, 122, 116] : [108, 106, 100]);
        }
    }

    function craters(buf, map, bmask) {
        const ts = buf.ts;
        const list = [];
        for (let i = 0; i < 160 && list.length < 70; i++) {
            const tx = Math.floor(hash(i, 0, 111) * map.width), ty = Math.floor(hash(i, 1, 111) * map.height);
            const t = map.terrain[ty][tx];
            if (!['lot', 'sand', 'dune', 'road'].includes(t)) continue;
            if ((map.objectives || []).some(o => Math.abs(o.x - tx) + Math.abs(o.y - ty) < 2)) continue;
            list.push({ x: (tx + hash(i, 2, 111)) * ts, y: (ty + hash(i, 3, 111)) * ts, r: 2.2 + hash(i, 4, 111) * 2.6, s: i });
        }
        list.forEach(c => {
            const R = c.r, out = R * 2.8;
            const phase = hash(c.s, 5, 111) * 6.28, K = 7 + Math.floor(hash(c.s, 6, 111) * 4);
            for (let dy = -out; dy <= out; dy++) for (let dx = -out; dx <= out; dx++) {
                const x = Math.round(c.x + dx), y = Math.round(c.y + dy);
                if (x < 0 || y < 0 || x >= buf.W || y >= buf.H || bmask[y * buf.W + x]) continue;
                const dd = Math.hypot(dx, dy) * (0.85 + vnoise(x, y, 3, c.s + 112) * 0.3);
                const h = hash(x, y, 113);
                if (dd < R * 0.55) put(buf, x, y, h > 0.7 ? [44, 24, 14] : [24, 14, 8]);
                else if (dd < R) put(buf, x, y, h > 0.5 ? [96, 50, 28] : [70, 36, 20]);
                else if (dd < out) {
                    const ang = Math.atan2(dy, dx);
                    const ray = Math.pow(0.5 + 0.5 * Math.cos(ang * K + phase), 6);
                    const fall = 1 - (dd - R) / (out - R);
                    if (h < ray * fall * 0.95) put(buf, x, y, [58, 30, 16]);
                    else if (h > 1 - 0.12 * fall) put(buf, x, y, [110, 64, 34]);
                }
            }
        });
    }

    function duneGrass(buf, map) {
        const ts = buf.ts;
        for (let ty = 0; ty < map.height; ty++) for (let tx = 0; tx < map.width; tx++) {
            if (map.terrain[ty][tx] !== 'dune') continue;
            const n = 6 + Math.floor(hash(tx, ty, 121) * 6);
            for (let i = 0; i < n; i++) {
                const bx = (tx + hash(tx, ty * 31 + i, 122)) * ts, by = (ty + hash(tx * 17 + i, ty, 123)) * ts;
                const strokes = 4 + Math.floor(hash(i, tx, 124) * 4);
                for (let s = 0; s < strokes; s++) {
                    const ang = -Math.PI / 2 + (hash(i, s, 125) - 0.5) * 1.6;
                    const len = 3 + hash(s, i, 126) * 4;
                    const col = hash(s, ty, 127) > 0.5 ? [96, 110, 46] : hash(s, tx, 128) > 0.5 ? [70, 84, 34] : [128, 130, 66];
                    for (let k = 0; k < len; k++) put(buf, bx + Math.cos(ang) * k, by + Math.sin(ang) * k, col);
                    mul(buf, bx + 2, by + 1, 0.75);
                }
            }
        }
    }

    function crownList(map) {
        const ts = map.tileSize;
        const list = [];
        const T = map.terrain;
        const isTree = (x, y) => T[y] && T[y][x] === 'trees';
        const nearObj = (tx, ty) => (map.objectives || []).some(o => Math.abs(o.x - tx) + Math.abs(o.y - ty) < 2);
        for (let ty = 0; ty < map.height; ty++) for (let tx = 0; tx < map.width; tx++) {
            const t = T[ty][tx];
            if (t === 'trees') {
                const n = 9 + Math.floor(hash(tx, ty, 131) * 5);
                for (let i = 0; i < n; i++) list.push({ x: (tx - 0.05 + hash(tx, ty * 7 + i, 132) * 1.1) * ts, y: (ty - 0.05 + hash(tx * 7 + i, ty, 133) * 1.1) * ts, r: 4.5 + hash(i, tx + ty, 134) * 3.5, s: tx * 97 + ty * 13 + i });
            } else if (t === 'lot' && !nearObj(tx, ty)) {
                // orla irregular dos bosquetes
                const edge = isTree(tx - 1, ty) || isTree(tx + 1, ty) || isTree(tx, ty - 1) || isTree(tx, ty + 1);
                const n = edge ? Math.floor(hash(tx, ty, 139) * 5) : 0;
                for (let i = 0; i < n; i++) list.push({ x: (tx + hash(tx, ty * 5 + i, 141) * 1) * ts, y: (ty + hash(tx * 5 + i, ty, 142) * 1) * ts, r: 3.5 + hash(i, tx, 143) * 3, s: tx * 53 + ty * 7 + i });
                // arbustos e árvores isoladas no campo aberto
                if (hash(tx, ty, 135) > 0.62) list.push({ x: (tx + 0.15 + hash(tx, ty, 136) * 0.7) * ts, y: (ty + 0.15 + hash(tx, ty, 137) * 0.7) * ts, r: 2.5 + hash(tx, ty, 138) * 2.5, s: tx * 31 + ty });
                if (hash(tx, ty, 144) > 0.9) list.push({ x: (tx + 0.2 + hash(tx, ty, 145) * 0.6) * ts, y: (ty + 0.2 + hash(tx, ty, 146) * 0.6) * ts, r: 5 + hash(tx, ty, 147) * 3, s: tx * 37 + ty * 3 });
            }
        }
        return list.sort((a, b) => a.y - b.y);
    }

    // paletas por copa: verde-escuro, verde-vivo, verde-amarelado e outonal
    const CROWNS = [
        [[12, 32, 10], [22, 54, 16], [36, 80, 24], [56, 108, 34], [92, 136, 50]],
        [[16, 44, 12], [34, 84, 22], [58, 120, 34], [90, 152, 48], [134, 180, 70]],
        [[30, 50, 14], [62, 90, 28], [100, 128, 42], [140, 160, 60], [182, 190, 92]],
        [[40, 22, 10], [80, 44, 20], [120, 70, 30], [154, 100, 42], [186, 138, 64]]
    ];

    function trees(buf, map, bmask) {
        const list = crownList(map);
        const shadow = new Uint8Array(buf.W * buf.H);
        list.forEach(c => {
            const r = c.r;
            const ox = r * 0.55 + 2, oy = r * 0.65 + 2;
            for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
                if (Math.hypot(dx, dy) > r * (0.82 + vnoise(c.x + dx, c.y + dy, 3, c.s) * 0.3)) continue;
                const x = Math.round(c.x + dx + ox), y = Math.round(c.y + dy + oy);
                if (x >= 0 && y >= 0 && x < buf.W && y < buf.H) shadow[y * buf.W + x] = 1;
            }
        });
        for (let i = 0; i < shadow.length; i++) if (shadow[i] && !bmask[i]) mul(buf, i % buf.W, (i / buf.W) | 0, 0.42);
        list.forEach(c => {
            const r = c.r;
            const ph = hash(c.s, 7, 148);
            const pal = ph < 0.42 ? CROWNS[0] : ph < 0.72 ? CROWNS[1] : ph < 0.9 ? CROWNS[2] : CROWNS[3];
            for (let dy = -r - 2; dy <= r + 2; dy++) for (let dx = -r - 2; dx <= r + 2; dx++) {
                const x = Math.round(c.x + dx), y = Math.round(c.y + dy);
                if (x < 0 || y < 0 || x >= buf.W || y >= buf.H || bmask[y * buf.W + x]) continue;
                const edge = r * (0.8 + vnoise(x, y, 2.5, c.s + 3) * 0.34);
                const dd = Math.hypot(dx, dy);
                if (dd > edge) continue;
                const light = (-dx * 0.6 - dy * 0.8) / r;
                const clump = vnoise(x, y, 2.2, c.s + 5) - 0.5;
                const h = hash(x, y, 139);
                let v = 0.46 + light * 0.4 + clump * 0.6 + (h - 0.5) * 0.55;
                if (dd > edge * 0.84) v -= 0.3;
                let col = pal[Math.max(0, Math.min(4, Math.floor(v * 5)))];
                if (h > 0.95) col = hash(x, y, 140) > 0.5 ? [112, 60, 30] : [150, 96, 40];
                put(buf, x, y, col);
            }
        });
    }

    function roofDamage(buf, rects) {
        // dois telhados atingidos por granadas da noite anterior
        rects.filter((r, i) => r.kind === 'cottage' && i % 3 === 1).slice(0, 2).forEach((r, j) => {
            const cx = r.x0 + r.w * (0.3 + j * 0.3), cy = r.y0 + r.h * 0.62;
            for (let dy = -10; dy <= 10; dy++) for (let dx = -10; dx <= 10; dx++) {
                const dd = Math.hypot(dx, dy) * (0.8 + vnoise(cx + dx, cy + dy, 3, 151) * 0.4);
                if (dd < 5) put(buf, cx + dx, cy + dy, [18, 12, 8]);
                else if (dd < 8 && hash(dx, dy, 152) > 0.45) put(buf, cx + dx, cy + dy, [70, 46, 22]);
                else if (dd < 10 && hash(dx, dy, 153) > 0.8) put(buf, cx + dx, cy + dy, [120, 116, 108]);
            }
        });
    }

    // ---- Sinais e objetivos --------------------------------------------------
    function drawObjective(ctx, o, ts) {
        const x = Math.round(o.x * ts + ts / 2 - 8), y = Math.round(o.y * ts + 4);
        ctx.fillStyle = '#000'; ctx.fillRect(x - 1, y - 1, 18, 18);
        ctx.fillStyle = o.owner === 'Germany' ? '#c8c8c0' : o.owner === 'Allies' ? '#203c84' : '#6a6a60';
        ctx.fillRect(x, y, 16, 16);
        if (o.owner === 'Germany') {
            ctx.fillStyle = '#fff'; ctx.fillRect(x + 6, y + 2, 4, 12); ctx.fillRect(x + 2, y + 6, 12, 4);
            ctx.fillStyle = '#000'; ctx.fillRect(x + 7, y + 3, 2, 10); ctx.fillRect(x + 3, y + 7, 10, 2);
        } else if (o.owner === 'Allies') {
            ctx.fillStyle = '#fff';
            const star = [[7, 2, 2, 4], [3, 6, 10, 2], [5, 8, 6, 2], [4, 10, 3, 3], [9, 10, 3, 3]];
            star.forEach(s => ctx.fillRect(x + s[0], y + s[1], s[2], s[3]));
        }
        ctx.font = 'bold 9px Tahoma, sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'top';
        ctx.fillStyle = '#000'; ctx.fillText(o.name, x + 9, y + 19);
        ctx.fillStyle = '#f0d020'; ctx.fillText(o.name, x + 8, y + 18);
        ctx.textAlign = 'left';
    }

    // ---- Soldados ------------------------------------------------------------
    const KITS = {
        US: { body: [84, 100, 52], lit: [112, 128, 70], dark: [56, 68, 34], helm: [66, 80, 40], helmLit: [98, 114, 62] },
        DE: { body: [112, 118, 106], lit: [142, 148, 136], dark: [76, 80, 72], helm: [84, 88, 80], helmLit: [118, 122, 112] }
    };
    const atlas = {};

    function inEllipse(x, y, cx, cy, rx, ry) { const a = (x - cx) / rx, b = (y - cy) / ry; return a * a + b * b <= 1; }

    function renderFigure(kitName, pose, dir) {
        const S = 15, H = 7;
        const c = document.createElement('canvas');
        c.width = S; c.height = S;
        const ctx = c.getContext('2d');
        const img = ctx.createImageData(S, S);
        const kit = KITS[kitName];
        const ang = dir * Math.PI / 4, ca = Math.cos(ang), sa = Math.sin(ang);
        const fill = new Array(S * S).fill(null);
        for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
            const wx = i + 0.5 - H - 0.5, wy = j + 0.5 - H - 0.5;
            const lx = wx * ca + wy * sa, ly = -wx * sa + wy * ca;
            let col = null;
            if (pose === 'prone' || pose === 'down') {
                if (inEllipse(lx, ly, -1.0, 0, 3.3, 1.7)) col = pose === 'down' ? [70, 40, 30] : ((ly < 0) ? kit.lit : kit.body);
                if (inEllipse(lx, ly, -4.0, 0.0, 1.0, 1.2)) col = [34, 28, 20];
                if (inEllipse(lx, ly, 2.0, 0, 1.4, 1.35)) col = pose === 'down' ? [54, 48, 40] : (ly < 0 ? kit.helmLit : kit.helm);
                if (pose === 'prone' && lx > 2.6 && lx < 5.6 && ly > 0.5 && ly < 1.4) col = [30, 26, 20];
                if (pose === 'down' && inEllipse(lx, ly, -0.5, 1.6, 1.2, 0.9)) col = [150, 22, 16];
            } else {
                // em pé / andando (walk1, walk2) / atirando / ajoelhado
                const kneel = pose === 'kneel';
                const walk = pose === 'walk1' ? 1 : pose === 'walk2' ? -1 : 0;
                if (inEllipse(lx, ly, -0.5, 0, kneel ? 1.6 : 1.75, kneel ? 2.5 : 2.75)) col = (lx * -0.3 + ly * -0.95 > 0.5) ? kit.lit : (ly > 1.8 ? kit.dark : kit.body);
                if (kneel && inEllipse(lx, ly, -2.3, 0.9, 1.3, 1.1)) col = kit.dark;
                if (!kneel && !walk) { if (inEllipse(lx, ly, -2.4, 0, 0.8, 1.6)) col = [40, 34, 24]; }
                if (walk) {
                    if (inEllipse(lx, ly, -2.2 + walk * 1.1, -0.9, 0.9, 0.7)) col = [40, 34, 24];
                    if (inEllipse(lx, ly, -2.2 - walk * 1.1, 0.9, 0.9, 0.7)) col = [40, 34, 24];
                }
                if (inEllipse(lx, ly, 0.5, -0.1, 1.5, 1.5)) col = (lx + ly < 0.2) ? kit.helmLit : kit.helm;
                const tip = pose === 'fire' ? 6.2 : 5.0;
                if (lx > 0.9 && lx < tip && ly > 1.2 && ly < 2.1) col = [36, 30, 22];
                if (pose === 'fire' && lx >= tip - 0.2 && lx < tip + 1.6 && ly > 0.6 && ly < 2.7) col = [255, 226, 90];
            }
            fill[j * S + i] = col;
        }
        for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
            const k = (j * S + i) * 4, col = fill[j * S + i];
            if (col) { img.data[k] = col[0]; img.data[k + 1] = col[1]; img.data[k + 2] = col[2]; img.data[k + 3] = 255; continue; }
            const nb = (a, b) => a >= 0 && b >= 0 && a < S && b < S && fill[b * S + a];
            if (nb(i - 1, j) || nb(i + 1, j) || nb(i, j - 1) || nb(i, j + 1)) {
                img.data[k] = 14; img.data[k + 1] = 16; img.data[k + 2] = 10; img.data[k + 3] = 200;
            } else if (nb(i - 2, j - 2) || nb(i - 1, j - 2)) {
                img.data[k + 3] = 90;
            }
        }
        ctx.putImageData(img, 0, 0);
        return c;
    }

    function figure(kitName, pose, dir) {
        const key = kitName + pose + dir;
        if (!atlas[key]) atlas[key] = renderFigure(kitName, pose, dir);
        return atlas[key];
    }

    function dirOf(facing) {
        let a = Math.atan2(Math.sin(facing || 0), Math.cos(facing || 0));
        let dir = Math.round(a / (Math.PI / 4)) % 8;
        return dir < 0 ? dir + 8 : dir;
    }

    function poseOf(unit) {
        const ms = typeof Campaign !== 'undefined' ? Campaign.moraleState(unit) : 'ok';
        if (unit.order === 'hide' || ms === 'pinned' || ms === 'panic') return 'prone';
        if (unit.dest && unit.order === 'sneak') return 'kneel'; // avançando com cuidado: agachado
        if (!unit.dest && (unit.order === 'defend' || ms === 'shaken')) return 'kneel';
        return 'stand';
    }

    // Cada homem tem a sua posição numa linha solta, perpendicular à frente do grupo.
    function manOffsets(unit, n) {
        const seed = (unit.id || 'x').split('').reduce((a, c) => a + c.charCodeAt(0), 0);
        const out = [];
        for (let i = 0; i < n; i++) {
            const along = (i - (n - 1) / 2) * 8.5 + (hash(i, 1, seed) - 0.5) * 5;
            const depth = (hash(i, 2, seed) - 0.5) * 9 + (i % 2 ? 3 : -2);
            out.push({ along, depth });
        }
        return out;
    }

    function drawSquad(ctx, unit, ts, timeSec) {
        if (typeof document === 'undefined') return;
        const crew = typeof Campaign !== 'undefined' ? Campaign.crewOf(unit) : [];
        const n = crew.length || 4;
        const kitName = unit.side === 'Allies' ? 'US' : 'DE';
        const facing = unit.facing || 0;
        const dir = dirOf(facing);
        const cx = (unit.x + 0.5) * ts, cy = (unit.y + 0.5) * ts;
        const ca = Math.cos(facing), sa = Math.sin(facing);
        const pose = unit.surrendered ? 'stand' : poseOf(unit);
        const moving = !!unit.dest && pose === 'stand';
        const t = timeSec || 0;
        const firing = unit.lastFire != null && t - unit.lastFire < 0.5;
        const offs = manOffsets(unit, n);
        for (let i = 0; i < n; i++) {
            const o = offs[i];
            // eixo local: x = frente, y = lateral
            const lx = o.depth, ly = o.along;
            let fx = cx + lx * ca - ly * sa, fy = cy + lx * sa + ly * ca;
            const alive = crew[i] ? crew[i].alive : true;
            let p = alive ? pose : 'down';
            if (alive && moving) p = Math.floor(t * 5 + i * 0.7) % 2 ? 'walk1' : 'walk2';
            if (alive && firing && !moving && p !== 'prone' && (i + Math.floor(t * 8)) % 3 === 0) p = 'fire';
            const spr = figure(kitName, p, dir);
            ctx.drawImage(spr, Math.round(fx) - 7, Math.round(fy) - 7);
            if (alive && firing && p === 'prone' && (i + Math.floor(t * 8)) % 3 === 0) {
                ctx.fillStyle = '#ffe25a';
                ctx.fillRect(Math.round(fx + ca * 6), Math.round(fy + sa * 6), 2, 2);
            }
            if (unit.surrendered && alive) {
                ctx.fillStyle = '#f0f0e8';
                ctx.fillRect(Math.round(fx) - 1, Math.round(fy) - 6, 1, 2);
                ctx.fillRect(Math.round(fx) + 1, Math.round(fy) - 6, 1, 2);
            }
        }
    }

    // fumaça pontilhada (padrão em xadrez, como a paleta de 256 cores)
    function drawSmoke(ctx, x, y, age, life, seed) {
        const k = age / life;
        const r = 4 + k * 16;
        const a = Math.max(0, 0.75 * (1 - k));
        const ox = x + k * 10, oy = y - k * 14;
        for (let dy = -r; dy <= r; dy += 2) for (let dx = -r; dx <= r; dx += 2) {
            const d = Math.hypot(dx, dy) / r;
            if (d > 1) continue;
            const h = hash(dx + seed, dy, 400 + Math.floor(age / 6));
            if (h > (1 - d * 0.7) * 0.9) continue;
            const g = h < 0.3 ? 70 : h < 0.6 ? 110 : 150;
            ctx.fillStyle = `rgba(${g},${g},${g - 6},${a})`;
            ctx.fillRect(Math.round(ox + dx), Math.round(oy + dy), 2, 2);
        }
    }

    // cratera nova carimbada na camada do terreno, depois de uma granada
    function stampCrater(layer, px, py, seed) {
        if (!layer || !layer.getContext) return;
        const ctx = layer.getContext('2d');
        const R = 3 + hash(seed, 1, 410) * 2, out = R * 2.8;
        const phase = hash(seed, 2, 410) * 6.28, K = 7 + Math.floor(hash(seed, 3, 410) * 4);
        for (let dy = -out; dy <= out; dy++) for (let dx = -out; dx <= out; dx++) {
            const dd = Math.hypot(dx, dy);
            const h = hash(dx + seed * 7, dy, 411);
            let col = null;
            if (dd < R * 0.55) col = h > 0.7 ? '#2c180e' : '#180e08';
            else if (dd < R) col = h > 0.5 ? '#60321c' : '#462414';
            else if (dd < out) {
                const ray = Math.pow(0.5 + 0.5 * Math.cos(Math.atan2(dy, dx) * K + phase), 6);
                const fall = 1 - (dd - R) / (out - R);
                if (h < ray * fall * 0.95) col = '#3a1e10';
            }
            if (col) { ctx.fillStyle = col; ctx.fillRect(Math.round(px + dx), Math.round(py + dy), 1, 1); }
        }
    }

    // ---- Tanques -------------------------------------------------------------
    const tankCache = {};
    function renderTank(kind, empty, dead) {
        const Wt = 40, Ht = 22;
        const c = document.createElement('canvas');
        c.width = Wt; c.height = Ht;
        const ctx = c.getContext('2d');
        const img = ctx.createImageData(Wt, Ht);
        const sher = kind === 'sherman';
        const base = sher ? [78, 84, 48] : [150, 134, 84];
        const camoG = sher ? [62, 68, 38] : [72, 86, 46];
        const camoB = sher ? [90, 96, 58] : [104, 70, 40];
        const px = (x, y) => {
            const h = hash(x, y, 161);
            // lagartas
            if ((y <= 3 || y >= 18) && x >= 1 && x <= 32) {
                if (!sher && (y === 0 || y === 1 || y === 20 || y === 21) && x >= 4 && x <= 29) return x % 7 === 0 ? [60, 56, 36] : [108, 98, 64];
                return x % 2 ? [34, 32, 26] : [58, 54, 44];
            }
            if (y > 3 && y < 18 && x >= 2 && x <= 31) {
                // torre
                const tcx = sher ? 16 : 17, tcy = 11;
                const inTurret = sher ? inEllipse(x, y, tcx, tcy, 7, 6.2) : (x >= 11 && x <= 23 && y >= 5 && y <= 16 && !((x === 11 || x === 23) && (y === 5 || y === 16)));
                const cam = vnoise(x, y, 4, sher ? 171 : 172);
                let col = cam < 0.33 ? camoG : cam > 0.72 ? camoB : base;
                if (sher) col = cam > 0.6 ? camoB : cam < 0.25 ? camoG : base;
                if (inTurret) {
                    if (inEllipse(x, y, tcx - 2, tcy - 2, 2.2, 2.2)) return [36, 36, 28];
                    if (sher && Math.abs(x - tcx) + Math.abs(y - tcy - 1) <= 2 && (x === tcx || y === tcy + 1)) return [220, 220, 210];
                    col = col.map(v => v * 1.1);
                    if (x === 11 || y === 5) col = col.map(v => v * 1.15);
                    if (x === 23 || y === 16) col = col.map(v => v * 0.7);
                    return col.map(v => v + (h - 0.5) * 8);
                }
                if (x <= 9 && (y % 3 === 0)) return col.map(v => v * 0.65);
                if (x >= 27 && (y === 6 || y === 15) && x <= 29) return [36, 36, 28];
                if (y === 4 || x === 2) col = col.map(v => v * 1.15);
                if (y === 17 || x === 31) col = col.map(v => v * 0.72);
                return col.map(v => v + (h - 0.5) * 10);
            }
            // canhão
            const gx0 = sher ? 22 : 23, gx1 = sher ? 34 : 37;
            if (x >= gx0 && x <= gx1 && (y === 10 || y === 11)) return empty ? [60, 40, 34] : [44, 42, 34];
            if (!sher && x >= 36 && x <= 39 && y >= 9 && y <= 12) return [34, 32, 26];
            return null;
        };
        const fill = [];
        for (let y = 0; y < Ht; y++) for (let x = 0; x < Wt; x++) {
            let col = px(x, y);
            if (col && dead) col = col.map(v => v * 0.32 + 10);
            fill.push(col);
        }
        for (let y = 0; y < Ht; y++) for (let x = 0; x < Wt; x++) {
            const k = (y * Wt + x) * 4, col = fill[y * Wt + x];
            if (col) { img.data[k] = col[0]; img.data[k + 1] = col[1]; img.data[k + 2] = col[2]; img.data[k + 3] = 255; }
        }
        ctx.putImageData(img, 0, 0);
        return c;
    }

    function drawTank(ctx, unit, ts) {
        if (typeof document === 'undefined') return;
        const kind = unit.id === 'sherman' ? 'sherman' : 'panzer';
        const dead = !unit.alive || unit.lost;
        const key = kind + (unit.gunEmpty ? 'e' : '') + (dead ? 'd' : '');
        if (!tankCache[key]) tankCache[key] = renderTank(kind, unit.gunEmpty, dead);
        const spr = tankCache[key];
        const x = (unit.x + 0.5) * ts, y = (unit.y + 0.5) * ts;
        const scale = ts / 48;
        const facing = Math.round((unit.facing || 0) / (Math.PI / 8)) * (Math.PI / 8);
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        ctx.translate(Math.round(x) + 3, Math.round(y) + 3);
        ctx.rotate(facing);
        ctx.fillStyle = 'rgba(0,0,0,0.42)';
        ctx.fillRect(-17 * scale, -10 * scale, 33 * scale, 21 * scale);
        ctx.restore();
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        ctx.translate(Math.round(x), Math.round(y));
        ctx.rotate(facing);
        ctx.scale(scale, scale);
        ctx.drawImage(spr, -17, -11);
        if (unit.gunEmpty && !dead) { ctx.fillStyle = '#c02818'; ctx.fillRect(4, 13, 2, 2); }
        ctx.restore();
    }

    // emblemas da tela de escolha de lado
    function drawEmblem(canvas, side) {
        if (!canvas || !canvas.getContext) return;
        const ctx = canvas.getContext('2d');
        ctx.imageSmoothingEnabled = false;
        const W = canvas.width, H = canvas.height;
        const img = ctx.createImageData(W, H);
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
            const kind = side === 'Allies' ? (y > 50 && y < 62 ? 'road' : 'lot') : (x < 40 ? 'sand' : 'lot');
            const col = groundPixel(kind, x + 900, y + 300, 48, null);
            const k = (y * W + x) * 4;
            img.data[k] = col[0]; img.data[k + 1] = col[1]; img.data[k + 2] = col[2]; img.data[k + 3] = 255;
        }
        ctx.putImageData(img, 0, 0);
        if (side === 'Germany') {
            drawTank(ctx, { id: 'elsbeth', x: 0.55, y: 0.7, facing: Math.PI, alive: true }, 48);
            const u = { id: 'reinhardt', side: 'Germany', type: 'rifle', x: 1.5, y: 0.4, facing: Math.PI, health: 100, alive: true, ammo: 100, order: 'move', morale: 100, suppression: 0 };
            drawSquad(ctx, u, 48, 0);
        } else {
            const u = { id: 'riley', side: 'Allies', type: 'rifle', x: 0.3, y: 0.5, facing: 0, health: 100, alive: true, ammo: 100, order: 'defend', morale: 100, suppression: 0 };
            drawSquad(ctx, u, 48, 0);
            const m = { id: 'miller', side: 'Allies', type: 'mg', x: 1.3, y: 0.2, facing: 0, health: 100, alive: true, ammo: 100, order: 'hide', morale: 100, suppression: 0 };
            drawSquad(ctx, m, 48, 0);
        }
    }

    return {
        hash, vnoise, fbm, paintTerrain, groundPixel, roofPixel, buildingRects, crownList, DECOR_LINES,
        drawObjective, drawSquad, drawSmoke, stampCrater, manOffsets, fieldAt, FIELDS, TRACKS, drawTank, drawEmblem, renderFigure, dirOf, poseOf, KITS
    };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = CC1Art;
