// Pixel art original no espírito de Close Combat (1996).
// Nenhum asset, ícone ou logotipo proprietário do jogo original é usado.
const Sprites = (() => {
    const BAYER = [
        [0, 8, 2, 10],
        [12, 4, 14, 6],
        [3, 11, 1, 9],
        [15, 7, 13, 5]
    ];

    const ALLY = { body: '#8a8c38', lit: '#b0b45a', helm: '#3a3c18', shadow: '#3a3c14', skin: '#c4a878' };
    const GER = { body: '#8a9086', lit: '#b4b8b0', helm: '#2a2c24', shadow: '#1e2218', skin: '#c4a878' };
    const US = { body: '#4a5c30', lit: '#6a7c48', helm: '#3a3a28', shadow: '#2a2c18', skin: '#c4a878' };

    const ALLY_NAMES = [
        'Dupont', 'Moreau', 'Bernard', 'Lefèvre', 'Roux', 'Girard', 'Lambert', 'Fournier',
        'Dubois', 'Marchand', 'Petit', 'Renard', 'Beaumont', 'Chevalier', 'Martin', 'Giraud',
        'Miller', 'Kelly', 'Walsh', 'Brennan', 'Baker', 'Clarke', 'Shaw', 'O\'Neil',
        'Walker', 'Harris', 'Brooks', 'Dunn', 'Foster', 'Reed'
    ];
    const GER_NAMES = [
        'Müller', 'Schmidt', 'Schneider', 'Fischer', 'Weber', 'Wagner', 'Becker', 'Hoffmann',
        'Schäfer', 'Koch', 'Bauer', 'Richter', 'Klein', 'Wolf', 'Schröder', 'Neumann',
        'Schwarz', 'Zimmermann', 'Krüger', 'Hartmann', 'Braun', 'Kranz', 'Lange', 'Werner',
        'Schultz', 'Köhler', 'Kaiser', 'Graf', 'Vogel', 'Albrecht'
    ];

    function crisp(ctx) {
        ctx.imageSmoothingEnabled = false;
        if ('webkitImageSmoothingEnabled' in ctx) ctx.webkitImageSmoothingEnabled = false;
        if ('mozImageSmoothingEnabled' in ctx) ctx.mozImageSmoothingEnabled = false;
        if ('msImageSmoothingEnabled' in ctx) ctx.msImageSmoothingEnabled = false;
    }

    function uhash(x, y, s = 0) {
        let n = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 1442695041);
        n = Math.imul(n ^ (n >>> 13), 1274126177);
        return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
    }

    function lerp(a, b, t) { return a + (b - a) * t; }

    function moraleLook(unit) {
        if (!unit) return 'healthy';
        if (unit.morale < 30) return 'panicked';
        if (unit.morale < 50 || unit.energyState === 'exhausted') return 'suppressed';
        return 'healthy';
    }

    function figureCount(type) {
        if (type === 'machinegun') return 3;
        if (type === 'artillery') return 4;
        return 6;
    }

    function colorsFor(unit) {
        const base = unit.side === 'Allies' ? { ...ALLY } : { ...GER };
        const look = moraleLook(unit);
        if (look === 'suppressed') {
            base.body = unit.side === 'Allies' ? '#4a4a28' : '#42443c';
            base.lit = unit.side === 'Allies' ? '#626230' : '#5a5c52';
        }
        if (look === 'panicked') {
            base.body = unit.side === 'Allies' ? '#5a4a28' : '#5a5244';
            base.lit = unit.side === 'Allies' ? '#7a6a38' : '#6a6254';
            base.helm = '#2a2a20';
        }
        return base;
    }

    function teamStatus(unit) {
        if (!unit) return { label: '—', color: '#9aa080' };
        const look = moraleLook(unit);
        if (look === 'panicked') return { label: 'Em pânico', color: '#e04030' };
        if (unit.state === 'hidden') return { label: 'Oculta', color: '#d0c020' };
        if (look === 'suppressed') return { label: 'Suprimida', color: '#e8a020' };
        if (unit.morale < 70 && unit.health < 90) return { label: 'Sob fogo', color: '#e07020' };
        if (unit.state === 'defending') return { label: 'Em defesa', color: '#3cfc3c' };
        if (unit.state === 'sneaking') return { label: 'Avanço cauteloso', color: '#d0c020' };
        if (unit.energyState === 'tired') return { label: 'Cansada', color: '#d0c020' };
        if (unit.energyState === 'exhausted') return { label: 'Exausta', color: '#e8a020' };
        return { label: 'Em posição', color: '#3cfc3c' };
    }

    function soldierSheet(unit) {
        if (!unit) return [];
        const n = figureCount(unit.type);
        const names = unit.side === 'Allies' ? ALLY_NAMES : GER_NAMES;
        const rolesInf = ['Líder', 'Fuzileiro', 'Fuzileiro', 'Granadeiro', 'Atirador', 'Fuzileiro'];
        const rolesMg = ['Chefe', 'Atirador', 'Carregador'];
        const rolesGun = ['Chefe', 'Atirador', 'Servente', 'Observador'];
        const roles = unit.type === 'machinegun' ? rolesMg : unit.type === 'artillery' ? rolesGun : rolesInf;
        const weapon = unit.type === 'machinegun'
            ? (unit.side === 'Allies' ? 'Hotchkiss M1914' : 'MG 08')
            : unit.type === 'artillery'
                ? (unit.side === 'Allies' ? 'Canon 75 mm' : 'Feldkanone 77')
                : (unit.side === 'Allies' ? 'Lebel 1886' : 'Gewehr 98');
        const look = moraleLook(unit);
        const stance = unit.state === 'hidden' || look === 'panicked' ? 'Deitado'
            : unit.state === 'defending' || look === 'suppressed' ? 'Ajoelhado' : 'Em pé';
        const rows = [];
        for (let i = 0; i < n; i++) {
            const ni = Math.floor(uhash(unit.x + 3, unit.y + 5, 20 + i) * names.length);
            // Distribui vida/moral da esquadra pelas figuras (só visual).
            const alive = unit.health > (i / n) * 100 - 5;
            const hp = alive ? Math.max(8, Math.min(100, Math.round(unit.health + (uhash(i, 1, 3) - 0.5) * 18))) : 0;
            const mor = alive ? Math.max(5, Math.min(100, Math.round(unit.morale + (uhash(i, 2, 4) - 0.5) * 16))) : 0;
            rows.push({
                name: names[ni],
                role: roles[i] || 'Fuzileiro',
                weapon: i === 0 && unit.type === 'soldier' && unit.side === 'Allies' ? 'Chauchat' : weapon,
                hp, morale: mor,
                stance: alive ? stance : 'Baixa',
                alive
            });
        }
        return rows;
    }

    // ---- Planeamento de decorações (não altera o grelha de regras) ------------

    function planDecor(map) {
        const hedges = [], walls = [], wires = [], stumps = [];
        const t = map.terrain, w = map.width, h = map.height;
        const at = (x, y) => (x >= 0 && y >= 0 && x < w && y < h) ? t[y][x] : null;
        const isOpen = typ => typ === 'ground' || typ === 'field' || typ === 'crater';

        for (let y = 0; y < h; y++) {
            for (let x = 0; x < w; x++) {
                const typ = t[y][x];
                // Sebes na orla de bosques e de alguns campos.
                if (typ === 'tree' || typ === 'field') {
                    [[1, 0], [0, 1]].forEach(([dx, dy]) => {
                        const o = at(x + dx, y + dy);
                        if (!o) return;
                        const border = typ === 'tree' ? o !== 'tree' && o !== 'river' && o !== 'house'
                            : o === 'ground' || o === 'crater';
                        if (border && uhash(x, y, 30 + dx) > 0.45) {
                            hedges.push({ x, y, dx, dy });
                        }
                    });
                }
                if (typ === 'house') {
                    [[-1, 0], [1, 0], [0, -1], [0, 1]].forEach(([dx, dy]) => {
                        const o = at(x + dx, y + dy);
                        if (o && o !== 'house' && o !== 'river' && uhash(x, y, 40 + dx * 3 + dy) > 0.25) {
                            walls.push({ x, y, dx, dy });
                        }
                    });
                }
                if (typ === 'tree' && uhash(x, y, 55) > 0.82) stumps.push({ x, y, kind: 'inwood' });
                if (typ === 'crater' && (at(x - 1, y) === 'tree' || at(x + 1, y) === 'tree' || at(x, y - 1) === 'tree')) {
                    stumps.push({ x, y, kind: 'shattered' });
                }
            }
        }

        // Arame farpado: duas linhas no no-man's-land, paralelas ao rio.
        for (let y = 0; y < h; y++) {
            let riverMin = Infinity, riverMax = -1;
            for (let x = 0; x < w; x++) {
                if (t[y][x] === 'river') { riverMin = Math.min(riverMin, x); riverMax = Math.max(riverMax, x); }
            }
            if (riverMax < 0) continue;
            [riverMin - 3, riverMin - 2, riverMax + 2, riverMax + 3].forEach((x, i) => {
                if (at(x, y) && isOpen(at(x, y)) && uhash(x, y, 70 + i) > 0.2) {
                    wires.push({ x, y, vertical: false });
                }
            });
        }
        return { hedges, walls, wires, stumps };
    }

    // ---- Terreno pré-renderizado ----------------------------------------------

    function prerender(map) {
        const ts = map.tileSize;
        const W = map.width * ts, H = map.height * ts;
        const c = (typeof document !== 'undefined') ? document.createElement('canvas') : null;
        if (!c) return null;
        c.width = W; c.height = H;
        const ctx = c.getContext('2d');
        crisp(ctx);
        const decor = map.decor || planDecor(map);
        paintGrass(ctx, map, ts);
        paintFields(ctx, map, ts);
        paintRoads(ctx, map, ts);
        paintRiver(ctx, map, ts);
        paintTrenches(ctx, map, ts);
        paintCraters(ctx, map, ts);
        paintHouses(ctx, map, ts);
        paintWalls(ctx, map, ts, decor.walls);
        paintHedges(ctx, map, ts, decor.hedges);
        paintWire(ctx, map, ts, decor.wires);
        paintStumps(ctx, map, ts, decor.stumps);
        paintTrees(ctx, map, ts);
        return c;
    }

    function paintGrass(ctx, map, ts) {
        const W = map.width * ts, H = map.height * ts;
        const img = ctx.createImageData(W, H);
        const d = img.data;
        // Distância ao rio, em tiles, para o no-man's-land lamacento.
        const riverDist = Array.from({ length: map.height }, () => Array(map.width).fill(99));
        for (let y = 0; y < map.height; y++) {
            for (let x = 0; x < map.width; x++) {
                if (map.terrain[y][x] !== 'river') continue;
                for (let yy = Math.max(0, y - 4); yy <= Math.min(map.height - 1, y + 4); yy++) {
                    for (let xx = Math.max(0, x - 4); xx <= Math.min(map.width - 1, x + 4); xx++) {
                        const dd = Math.abs(xx - x) + Math.abs(yy - y);
                        if (dd < riverDist[yy][xx]) riverDist[yy][xx] = dd;
                    }
                }
            }
        }
        // Paleta VGA-like do CC1: verdes escuros saturados + preto.
        const pal = [
            [0x00, 0x33, 0x00],
            [0x05, 0x1e, 0x05],
            [0x14, 0x44, 0x10],
            [0x1c, 0x5c, 0x0c],
            [0x27, 0x5a, 0x1c],
            [0x27, 0x6b, 0x21],
            [0x2f, 0x7a, 0x28],
            [0x21, 0x30, 0x0c]
        ];
        const mud = [
            [0x3a, 0x32, 0x18],
            [0x4a, 0x3c, 0x20],
            [0x2a, 0x24, 0x10],
            [0x5a, 0x4a, 0x28],
            [0x21, 0x30, 0x0c],
            [0x27, 0x5a, 0x1c]
        ];
        for (let y = 0; y < H; y++) {
            for (let x = 0; x < W; x++) {
                const i = (y * W + x) * 4;
                const tx = Math.min(map.width - 1, x / ts | 0);
                const ty = Math.min(map.height - 1, y / ts | 0);
                const patch = uhash(x >> 4, y >> 4, 3);
                const n = uhash(x, y, 1);
                const n2 = uhash(x, y, 2);
                const b = (BAYER[y & 3][x & 3] / 16) * 0.55 + n * 0.45;
                const near = riverDist[ty][tx];
                const muddy = near <= 3 && map.terrain[ty][tx] !== 'river' && map.terrain[ty][tx] !== 'house';
                const src = muddy ? mud : pal;
                let idx;
                if (n < 0.07) idx = muddy ? 2 : 0;
                else if (n2 < 0.08) idx = muddy ? 0 : 1;
                else if (b + patch * 0.25 > 0.78) idx = muddy ? 1 : 7;
                else if (n > 0.88) idx = Math.min(src.length - 1, muddy ? 5 : 6);
                else idx = 2 + ((patch * 3 + n * 2 + n2) | 0) % (muddy ? 4 : 5);
                if (idx < 0) idx = 0;
                if (idx >= src.length) idx = src.length - 1;
                // manchas de terra isoladas
                if (!muddy && uhash(x >> 3, y >> 3, 9) > 0.93 && n > 0.5) {
                    d[i] = 0x3a; d[i + 1] = 0x2c; d[i + 2] = 0x14; d[i + 3] = 255;
                } else {
                    d[i] = src[idx][0]; d[i + 1] = src[idx][1]; d[i + 2] = src[idx][2]; d[i + 3] = 255;
                }
            }
        }
        ctx.putImageData(img, 0, 0);
    }

    function noisyEdge(ctx, map, ts, typ, paint) {
        for (let y = 0; y < map.height; y++) {
            for (let x = 0; x < map.width; x++) {
                if (map.terrain[y][x] !== typ) continue;
                paint(x * ts, y * ts, x, y);
            }
        }
    }

    function paintFields(ctx, map, ts) {
        noisyEdge(ctx, map, ts, 'field', (px, py, tx, ty) => {
            const wheat = uhash(tx, ty, 12) > 0.35;
            if (wheat) {
                // Trigo: terra + fileiras douradas irregulares, bordas ruidosas.
                for (let yy = 0; yy < ts; yy++) {
                    for (let xx = 0; xx < ts; xx++) {
                        const edge = edgeFade(map, tx, ty, 'field', xx, yy, ts);
                        if (edge < 0.45 && uhash(px + xx, py + yy, 2) > edge * 0.7) continue;
                        const row = ((py + yy) + (uhash(px + xx, 0, 4) * 2 | 0)) % 3;
                        let col;
                        if (row === 0) col = uhash(px + xx, py + yy, 5) > 0.5 ? '#8a8820' : '#7a7818';
                        else if (row === 1) col = '#c4a43a';
                        else col = uhash(px + xx, py + yy, 6) > 0.7 ? '#d8bc54' : '#6a5a1c';
                        ctx.fillStyle = col;
                        ctx.fillRect(px + xx, py + yy, 1, 1);
                    }
                }
            } else {
                // Campo lavrado, sulcos castanhos.
                for (let yy = 0; yy < ts; yy++) {
                    for (let xx = 0; xx < ts; xx++) {
                        const edge = edgeFade(map, tx, ty, 'field', xx, yy, ts);
                        if (edge < 0.45 && uhash(px + xx, py + yy, 2) > edge * 0.7) continue;
                        const furrow = (py + yy) % 4;
                        ctx.fillStyle = furrow === 0 ? '#3a2c14' : furrow === 1 ? '#5a4a28' : furrow === 2 ? '#6a5a30' : '#4a3c20';
                        if (uhash(px + xx, py + yy, 8) > 0.92) ctx.fillStyle = '#8a7a48';
                        ctx.fillRect(px + xx, py + yy, 1, 1);
                    }
                }
            }
        });
    }

    function edgeFade(map, tx, ty, typ, xx, yy, ts) {
        // 0 na orla (vizinho diferente), 1 no interior.
        let e = 1;
        if (tx <= 0 || map.terrain[ty][tx - 1] !== typ) e = Math.min(e, xx / 10);
        if (tx >= map.width - 1 || map.terrain[ty][tx + 1] !== typ) e = Math.min(e, (ts - 1 - xx) / 10);
        if (ty <= 0 || map.terrain[ty - 1][tx] !== typ) e = Math.min(e, yy / 10);
        if (ty >= map.height - 1 || map.terrain[ty + 1][tx] !== typ) e = Math.min(e, (ts - 1 - yy) / 10);
        return e;
    }

    function paintRoads(ctx, map, ts) {
        // Estrada relativamente estreita (~22 px) no centro do tile, seixos cinzentos.
        for (let y = 0; y < map.height; y++) {
            for (let x = 0; x < map.width; x++) {
                if (map.terrain[y][x] !== 'road') continue;
                const horiz = (x > 0 && map.terrain[y][x - 1] === 'road') || (x < map.width - 1 && map.terrain[y][x + 1] === 'road');
                const vert = (y > 0 && map.terrain[y - 1][x] === 'road') || (y < map.height - 1 && map.terrain[y + 1][x] === 'road');
                const cx = x * ts, cy = y * ts;
                const half = Math.max(9, Math.floor(ts * 0.22));
                for (let yy = 0; yy < ts; yy++) {
                    for (let xx = 0; xx < ts; xx++) {
                        const onH = horiz && Math.abs(yy - ts / 2) < half + (uhash(cx + xx, cy + yy, 11) * 2.5 - 1);
                        const onV = vert && Math.abs(xx - ts / 2) < half + (uhash(cx + xx, cy + yy, 12) * 2.5 - 1);
                        const onC = !horiz && !vert && Math.hypot(xx - ts / 2, yy - ts / 2) < half;
                        if (!(onH || onV || onC)) continue;
                        const n = uhash(cx + xx, cy + yy, 13);
                        let col;
                        if (n < 0.15) col = '#17171c';
                        else if (n < 0.4) col = '#212121';
                        else if (n < 0.7) col = '#313139';
                        else if (n < 0.88) col = '#3a3a42';
                        else col = '#505048';
                        ctx.fillStyle = col;
                        ctx.fillRect(cx + xx, cy + yy, 1, 1);
                    }
                }
            }
        }
    }

    function riverCenterX(py, ts) {
        // Mesma curva do gerador: riverX = 20 + sin(y * 0.35) * 3, em pixels.
        const yTile = py / ts;
        return (20.5 + Math.sin(yTile * 0.35) * 3) * ts;
    }

    function paintRiver(ctx, map, ts) {
        // Canal sinuoso contínuo, independente das orlas em escada dos tiles.
        const halfWater = ts * 0.42;
        const halfMud = ts * 0.78;
        for (let y = 0; y < map.height; y++) {
            for (let x = 0; x < map.width; x++) {
                if (map.terrain[y][x] !== 'river') continue;
                const cx = x * ts, cy = y * ts;
                for (let yy = 0; yy < ts; yy++) {
                    const mid = riverCenterX(cy + yy, ts);
                    for (let xx = 0; xx < ts; xx++) {
                        const px = cx + xx, py = cy + yy;
                        const dist = Math.abs(px - mid) + (uhash(px, py, 15) - 0.5) * 5;
                        if (dist > halfMud) continue; // deixa o gramado já pintado nas esquinas
                        if (dist > halfWater) {
                            const n = uhash(px, py, 17);
                            ctx.fillStyle = n < 0.35 ? '#4a3c20' : n < 0.7 ? '#3a3220' : '#5a4a28';
                            ctx.fillRect(px, py, 1, 1);
                        } else {
                            const n = uhash(px, py, 18);
                            const wave = ((py + Math.round(mid / 8)) % 11) === 0;
                            ctx.fillStyle = wave && n > 0.4 ? '#4a7a8c' : n < 0.25 ? '#1a3e54' : n < 0.7 ? '#2a5a74' : '#24586c';
                            ctx.fillRect(px, py, 1, 1);
                        }
                    }
                }
            }
        }
    }

    function paintTrenches(ctx, map, ts) {
        for (let y = 0; y < map.height; y++) {
            for (let x = 0; x < map.width; x++) {
                if (map.terrain[y][x] !== 'trench') continue;
                const cx = x * ts, cy = y * ts;
                const zig = Math.sin((x + 0.3) * 2.2) * (ts * 0.12);
                const mid = ts * 0.5 + zig;
                const half = ts * 0.18;
                for (let yy = 0; yy < ts; yy++) {
                    for (let xx = 0; xx < ts; xx++) {
                        const d = Math.abs(yy - mid);
                        if (d > half + 3) continue;
                        if (d > half) {
                            // sacos de terra / orla
                            ctx.fillStyle = uhash(cx + xx, cy + yy, 19) > 0.5 ? '#7a6238' : '#5a4a28';
                            ctx.fillRect(cx + xx, cy + yy, 1, 1);
                        } else if (d > half - 3) {
                            ctx.fillStyle = '#3a2c1c';
                            ctx.fillRect(cx + xx, cy + yy, 1, 1);
                        } else {
                            ctx.fillStyle = uhash(cx + xx, cy + yy, 20) > 0.7 ? '#2a2014' : '#1a120c';
                            ctx.fillRect(cx + xx, cy + yy, 1, 1);
                        }
                    }
                }
            }
        }
    }

    function paintCraters(ctx, map, ts) {
        for (let y = 0; y < map.height; y++) {
            for (let x = 0; x < map.width; x++) {
                if (map.terrain[y][x] !== 'crater') continue;
                const cx = x * ts + ts * 0.5 + (uhash(x, y, 21) - 0.5) * 6;
                const cy = y * ts + ts * 0.55 + (uhash(x, y, 22) - 0.5) * 6;
                const rays = 9 + (uhash(x, y, 23) * 5 | 0);
                for (let i = 0; i < rays; i++) {
                    const a = (i / rays) * Math.PI * 2 + uhash(x, y, 24 + i);
                    const len = ts * (0.22 + uhash(x, y, 30 + i) * 0.22);
                    for (let p = 0; p < len; p++) {
                        const px = Math.round(cx + Math.cos(a) * p);
                        const py = Math.round(cy + Math.sin(a) * p * 0.85);
                        const t = p / len;
                        ctx.fillStyle = t < 0.25 ? '#1a120a' : t < 0.55 ? '#3a2c1c' : '#5a4a28';
                        ctx.fillRect(px, py, 1 + (t < 0.4 ? 1 : 0), 1);
                    }
                }
                ctx.fillStyle = '#0e0a06';
                ctx.beginPath();
                ctx.ellipse(cx, cy, ts * 0.1, ts * 0.07, 0, 0, Math.PI * 2);
                ctx.fill();
            }
        }
    }

    function paintHouses(ctx, map, ts) {
        for (let y = 0; y < map.height; y++) {
            for (let x = 0; x < map.width; x++) {
                if (map.terrain[y][x] !== 'house') continue;
                const ruined = uhash(x, y, 41) > 0.72;
                const n = {
                    left: x > 0 && map.terrain[y][x - 1] === 'house',
                    right: x < map.width - 1 && map.terrain[y][x + 1] === 'house',
                    top: y > 0 && map.terrain[y - 1][x] === 'house',
                    bottom: y < map.height - 1 && map.terrain[y + 1][x] === 'house'
                };
                const px = x * ts, py = y * ts;
                // pátio de terra à volta (já está no tile)
                for (let yy = 0; yy < ts; yy++) {
                    for (let xx = 0; xx < ts; xx++) {
                        const n2 = uhash(px + xx, py + yy, 42);
                        ctx.fillStyle = n2 < 0.3 ? '#5a4a2c' : n2 < 0.65 ? '#4a3c24' : '#6a5a38';
                        ctx.fillRect(px + xx, py + yy, 1, 1);
                    }
                }
                const pad = 4;
                const x0 = px + (n.left ? 0 : pad), y0 = py + (n.top ? 0 : pad);
                const x1 = px + ts - (n.right ? 0 : pad), y1 = py + ts - (n.bottom ? 0 : pad);
                if (ruined && !n.left && !n.right) {
                    // escombros de pedra, textura quebrada
                    for (let yy = y0; yy < y1; yy++) {
                        for (let xx = x0; xx < x1; xx++) {
                            const n2 = uhash(xx, yy, 43);
                            ctx.fillStyle = n2 < 0.2 ? '#282828' : n2 < 0.45 ? '#505048' : n2 < 0.7 ? '#686058' : n2 < 0.88 ? '#707070' : '#3a342c';
                            ctx.fillRect(xx, yy, 1, 1);
                        }
                    }
                    // buracos
                    ctx.fillStyle = '#1a1410';
                    ctx.fillRect(x0 + 8, y0 + 8, 10, 8);
                    ctx.fillRect(x1 - 16, y0 + 14, 8, 7);
                } else {
                    // telhado de tábuas, variação por prancha, beiral escuro
                    const boards = Math.max(6, Math.floor((x1 - x0) / 3));
                    const bw = (x1 - x0) / boards;
                    for (let b = 0; b < boards; b++) {
                        const shade = uhash(x, y, 50 + b);
                        const col = shade < 0.3 ? '#4a3e2d' : shade < 0.55 ? '#5a4229' : shade < 0.8 ? '#724a23' : '#8c8243';
                        const bx = Math.round(x0 + b * bw);
                        const bwI = Math.max(2, Math.round(bw) - 1);
                        ctx.fillStyle = col;
                        ctx.fillRect(bx, y0, bwI, y1 - y0);
                        ctx.fillStyle = '#2a1c10';
                        ctx.fillRect(bx + bwI, y0, 1, y1 - y0);
                    }
                    // viga / cumeeira
                    ctx.fillStyle = '#2a1a0c';
                    ctx.fillRect(x0, Math.round((y0 + y1) / 2) - 1, x1 - x0, 2);
                    if (!n.top && !n.bottom) {
                        ctx.fillRect(Math.round((x0 + x1) / 2) - 1, y0, 2, y1 - y0);
                    }
                    // beiral
                    ctx.fillStyle = '#1a1008';
                    if (!n.bottom) ctx.fillRect(x0, y1 - 2, x1 - x0, 2);
                    if (!n.top) ctx.fillRect(x0, y0, x1 - x0, 1);
                    if (!n.left) ctx.fillRect(x0, y0, 1, y1 - y0);
                    if (!n.right) ctx.fillRect(x1 - 1, y0, 1, y1 - y0);
                }
            }
        }
    }

    function paintWalls(ctx, map, ts, walls) {
        walls.forEach(w => {
            const x0 = w.x * ts + ts / 2, y0 = w.y * ts + ts / 2;
            const x1 = x0 + w.dx * ts, y1 = y0 + w.dy * ts;
            const steps = ts;
            for (let i = 0; i <= steps; i++) {
                const t = i / steps;
                const x = Math.round(lerp(x0, x1, t) + (uhash(w.x, i, 60) - 0.5) * 1.5);
                const y = Math.round(lerp(y0, y1, t) + (uhash(w.y, i, 61) - 0.5) * 1.5);
                const lump = 2 + (uhash(w.x, i, 62) * 2 | 0);
                ctx.fillStyle = '#1a1a14';
                ctx.fillRect(x - 1, y + 1, lump + 1, lump);
                ctx.fillStyle = uhash(i, w.x, 63) > 0.5 ? '#6a6a62' : '#585850';
                ctx.fillRect(x - 1, y - 1, lump, lump);
                ctx.fillStyle = '#8a8a80';
                ctx.fillRect(x, y - 1, 1, 1);
            }
        });
    }

    function paintHedges(ctx, map, ts, hedges) {
        hedges.forEach(h => {
            const x0 = h.x * ts + ts / 2, y0 = h.y * ts + ts / 2;
            const x1 = x0 + h.dx * ts, y1 = y0 + h.dy * ts;
            const steps = ts;
            for (let i = 0; i <= steps; i++) {
                const t = i / steps;
                const x = lerp(x0, x1, t) + (uhash(h.x, i, 70) - 0.5) * 4;
                const y = lerp(y0, y1, t) + (uhash(h.y, i, 71) - 0.5) * 4;
                const r = 3 + (uhash(i, h.y, 72) * 4 | 0);
                ctx.fillStyle = '#0a2808';
                ctx.fillRect(Math.round(x - r + 1), Math.round(y - r + 2), r * 2 - 1, r * 2 - 2);
                ctx.fillStyle = uhash(i, 1, 73) > 0.5 ? '#165214' : '#1f6a18';
                ctx.fillRect(Math.round(x - r + 2), Math.round(y - r), r * 2 - 3, r * 2 - 3);
                if (uhash(i, 2, 74) > 0.7) {
                    ctx.fillStyle = '#3a8c28';
                    ctx.fillRect(Math.round(x - 1), Math.round(y - r + 1), 2, 2);
                }
                if (uhash(i, 3, 75) > 0.82) {
                    ctx.fillStyle = '#4a3820';
                    ctx.fillRect(Math.round(x), Math.round(y + 1), 2, 2);
                }
            }
        });
    }

    function paintWire(ctx, map, ts, wires) {
        // Estacas + fios ligeiramente folgados — arte original de arame da Argonne.
        const byRow = new Map();
        wires.forEach(w => {
            const k = w.x + ',' + (w.vertical ? 'v' : 'h');
            // agrupa por coluna para correr ao longo de y
            const key = w.x;
            if (!byRow.has(key)) byRow.set(key, []);
            byRow.get(key).push(w.y);
        });
        byRow.forEach((ys, x) => {
            ys.sort((a, b) => a - b);
            ys.forEach(y => {
                const px = x * ts + ts * 0.5, py = y * ts;
                for (let i = 0; i < ts; i += 8) {
                    const sx = Math.round(px + (uhash(x, y, i) - 0.5) * 3);
                    const sy = py + i;
                    ctx.fillStyle = '#3a3020';
                    ctx.fillRect(sx, sy, 2, 5);
                    ctx.fillStyle = '#1a140c';
                    ctx.fillRect(sx, sy + 5, 2, 1);
                    ctx.fillStyle = '#6a6a62';
                    // três fios
                    for (let k = 0; k < 3; k++) {
                        ctx.fillRect(sx - 6, sy + 1 + k, 14, 1);
                    }
                    // cruzeta
                    ctx.fillStyle = '#5a5a52';
                    ctx.fillRect(sx - 2, sy + 2, 6, 1);
                }
            });
        });
    }

    function paintStumps(ctx, map, ts, stumps) {
        stumps.forEach(s => {
            const cx = s.x * ts + ts * (0.3 + uhash(s.x, s.y, 80) * 0.4);
            const cy = s.y * ts + ts * (0.3 + uhash(s.x, s.y, 81) * 0.4);
            ctx.fillStyle = '#2a1c10';
            ctx.fillRect(Math.round(cx) - 2, Math.round(cy) - 1, 5, 4);
            ctx.fillStyle = '#5a3c1c';
            ctx.fillRect(Math.round(cx) - 1, Math.round(cy) - 1, 3, 2);
            if (s.kind === 'shattered') {
                ctx.fillStyle = '#3a2c14';
                for (let i = 0; i < 5; i++) {
                    const a = i * 1.2 + s.x;
                    ctx.fillRect(Math.round(cx + Math.cos(a) * 6), Math.round(cy + Math.sin(a) * 4), 2, 1);
                }
            }
        });
    }

    function paintTrees(ctx, map, ts) {
        for (let y = 0; y < map.height; y++) {
            for (let x = 0; x < map.width; x++) {
                if (map.terrain[y][x] !== 'tree') continue;
                const count = 2 + (uhash(x, y, 90) * 3 | 0);
                for (let i = 0; i < count; i++) {
                    const cx = x * ts + 6 + uhash(x, y, 91 + i) * (ts - 12);
                    const cy = y * ts + 6 + uhash(x, y, 101 + i) * (ts - 12);
                    const r = 5 + uhash(x, y, 111 + i) * 8;
                    // copa irregular (vários rectângulos deslocados)
                    const blobs = 3 + (uhash(x, i, 121) * 3 | 0);
                    for (let b = 0; b < blobs; b++) {
                        const ox = (uhash(x, b, 130 + i) - 0.5) * r;
                        const oy = (uhash(y, b, 140 + i) - 0.5) * r;
                        const rw = r * (0.7 + uhash(b, i, 150) * 0.6);
                        const rh = r * (0.6 + uhash(b, i, 160) * 0.6);
                        ctx.fillStyle = '#082408';
                        ctx.fillRect(Math.round(cx + ox - rw / 2) + 1, Math.round(cy + oy - rh / 2) + 2, Math.round(rw), Math.round(rh));
                        ctx.fillStyle = uhash(b, i, 170) > 0.5 ? '#165214' : '#0e3a0c';
                        ctx.fillRect(Math.round(cx + ox - rw / 2 + 1), Math.round(cy + oy - rh / 2), Math.round(rw - 2), Math.round(rh - 2));
                        ctx.fillStyle = uhash(b, i, 180) > 0.45 ? '#3a8c28' : '#2a6a1c';
                        ctx.fillRect(Math.round(cx + ox - 2), Math.round(cy + oy - rh / 2 + 1), 3, 2);
                        if (uhash(b, i, 190) > 0.78) {
                            ctx.fillStyle = '#6a4a1c';
                            ctx.fillRect(Math.round(cx + ox + 1), Math.round(cy + oy), 2, 2);
                        }
                    }
                }
            }
        }
    }

    function drawFlag(ctx, flag, tileSize) {
        const x = flag.x * tileSize, y = flag.y * tileSize;
        const cx = x + Math.floor(tileSize / 2), cy = y + Math.floor(tileSize / 2);
        ctx.fillStyle = '#1a1a14';
        ctx.fillRect(cx, cy - 12, 2, 18);
        ctx.fillStyle = '#c8c4a8';
        ctx.fillRect(cx, cy - 12, 1, 18);
        let cloth = '#d4b44a';
        if (flag.owner === 'Allies') cloth = '#6a8aa0';
        if (flag.owner === 'Germany') cloth = '#8a4a40';
        ctx.fillStyle = cloth;
        ctx.fillRect(cx + 2, cy - 12, 9, 6);
        ctx.fillStyle = '#f0e8c8';
        ctx.fillRect(cx + 2, cy - 12, 9, 1);
        ctx.fillStyle = '#000';
        ctx.fillRect(cx - 1, cy + 6, 4, 2);
    }

    // ---- Soldados (sprites pré-gerados por direcção) --------------------------

    const manAtlas = {}; // key side|pose|dir -> canvas

    function manKey(side, pose, dir) { return side + '|' + pose + '|' + dir; }

    function ensureAtlas() {
        if (typeof document === 'undefined') return;
        if (Object.keys(manAtlas).length) return;
        ['Allies', 'Germany', 'US'].forEach(side => {
            ['stand', 'kneel', 'prone', 'down'].forEach(pose => {
                for (let dir = 0; dir < 8; dir++) {
                    manAtlas[manKey(side, pose, dir)] = renderMan(side, pose, dir);
                }
            });
        });
    }

    function renderMan(side, pose, dir) {
        const c = document.createElement('canvas');
        c.width = 16; c.height = 16;
        const ctx = c.getContext('2d');
        crisp(ctx);
        const col = side === 'Allies' ? ALLY : side === 'US' ? US : GER;
        const ang = dir * Math.PI / 4;
        // sombra no chão (não roda com o tronco, só desloca)
        ctx.fillStyle = 'rgba(0,0,0,0.45)';
        ctx.fillRect(5, 10, pose === 'prone' ? 8 : 6, 3);

        ctx.save();
        ctx.translate(8, 8);
        ctx.rotate(ang);
        const ink = (fx, fy, fw, fh) => { ctx.fillStyle = '#0a0a08'; ctx.fillRect(fx - 1, fy, fw + 2, fh); ctx.fillRect(fx, fy - 1, fw, fh + 2); };
        if (pose === 'down') {
            ink(-5, -1, 10, 3);
            ctx.fillStyle = '#5a2a1c';
            ctx.fillRect(-5, -1, 10, 3);
            ctx.fillStyle = '#2a1a10';
            ctx.fillRect(3, -1, 3, 3);
        } else if (pose === 'prone') {
            ink(-5, -1, 9, 3);
            ink(3, -2, 4, 4);
            ctx.fillStyle = col.body;
            ctx.fillRect(-5, -1, 9, 3);
            ctx.fillStyle = col.lit;
            ctx.fillRect(-2, -1, 4, 2);
            ctx.fillStyle = col.helm;
            ctx.fillRect(3, -2, 4, 4);
            ctx.fillStyle = '#2a2a22';
            ctx.fillRect(6, -1, 5, 1);
        } else if (pose === 'kneel') {
            ink(-2, -4, 5, 7);
            ctx.fillStyle = col.body;
            ctx.fillRect(-2, -1, 5, 4);
            ctx.fillStyle = col.lit;
            ctx.fillRect(-1, 0, 3, 2);
            ctx.fillStyle = col.helm;
            ctx.fillRect(-2, -4, 5, 4);
            ctx.fillStyle = '#3a3020';
            ctx.fillRect(-3, 3, 2, 2);
            ctx.fillRect(1, 3, 2, 2);
            ctx.fillStyle = '#2a2a22';
            ctx.fillRect(3, 0, 5, 1);
        } else {
            ink(-2, -5, 5, 9);
            ctx.fillStyle = col.body;
            ctx.fillRect(-2, -1, 5, 5);
            ctx.fillStyle = col.lit;
            ctx.fillRect(-1, 0, 3, 2);
            ctx.fillStyle = col.helm;
            ctx.fillRect(-2, -5, 5, 4);
            if (side === 'Germany') {
                ctx.fillRect(-3, -3, 1, 2);
                ctx.fillRect(3, -3, 1, 2);
            }
            ctx.fillStyle = '#3a3020';
            ctx.fillRect(-2, 4, 2, 2);
            ctx.fillRect(1, 4, 2, 2);
            ctx.fillStyle = '#2a2a22';
            ctx.fillRect(3, 0, 6, 1);
        }
        ctx.restore();
        return c;
    }

    function facingToDir(facing) {
        // facing em radianos, 0 = direita (Aliados). 8 direcções.
        let a = facing;
        if (a == null || Number.isNaN(a)) a = 0;
        a = Math.atan2(Math.sin(a), Math.cos(a));
        let dir = Math.round(a / (Math.PI / 4)) % 8;
        if (dir < 0) dir += 8;
        return dir;
    }

    function poseFor(unit, casualty) {
        if (casualty) return 'down';
        const look = moraleLook(unit);
        if (unit.state === 'hidden' || look === 'panicked') return 'prone';
        if (unit.state === 'defending' || unit.state === 'sneaking' || look === 'suppressed') return 'kneel';
        return 'stand';
    }

    function drawUnit(ctx, unit, tileSize) {
        ensureAtlas();
        const baseX = unit.x * tileSize;
        const baseY = unit.y * tileSize;
        const n = figureCount(unit.type);
        const facing = unit.facing != null ? unit.facing : (unit.side === 'Allies' ? 0 : Math.PI);
        const dir = facingToDir(facing);
        const visible = Math.max(1, Math.round(n * Math.max(0, unit.health) / 100));
        const kit = unit.kit === 'us' ? 'US' : unit.side;

        if (unit.type === 'tank') { drawTank(ctx, unit, tileSize); return; }
        if (unit.type === 'artillery') drawGun(ctx, baseX + tileSize * 0.5, baseY + tileSize * 0.48, facing);
        if (unit.type === 'machinegun') drawMachineGun(ctx, baseX + tileSize * 0.5, baseY + tileSize * 0.5, facing);

        // posições ligeiramente dispersas, não numa grelha rígida
        for (let i = 0; i < n; i++) {
            const ring = 0.22 + (i % 3) * 0.12;
            const ang = (i / n) * Math.PI * 2 + uhash(unit.x, unit.y, i) * 0.8;
            const jx = (uhash(unit.x, unit.y, i + 3) - 0.5) * 6;
            const jy = (uhash(unit.x, unit.y, i + 9) - 0.5) * 6;
            const fx = baseX + tileSize * 0.5 + Math.cos(ang) * tileSize * ring + jx;
            const fy = baseY + tileSize * 0.55 + Math.sin(ang) * tileSize * ring * 0.75 + jy;
            const casualty = i >= visible;
            const pose = poseFor(unit, casualty);
            const spr = manAtlas[manKey(kit, pose, dir)];
            if (spr) ctx.drawImage(spr, Math.round(fx) - 8, Math.round(fy) - 8);
            else {
                ctx.fillStyle = casualty ? '#5a2a1c' : colorsFor(unit).body;
                ctx.fillRect(Math.round(fx) - 2, Math.round(fy) - 2, 5, 5);
            }
        }
    }


    function drawTank(ctx, unit, tileSize) {
        const x = unit.x * tileSize + tileSize / 2;
        const y = unit.y * tileSize + tileSize / 2;
        const ang = unit.facing != null ? unit.facing : 0;
        ctx.save();
        ctx.translate(Math.round(x), Math.round(y));
        ctx.rotate(ang);
        const sc = tileSize / 32;
        ctx.scale(sc, sc);
        ctx.fillStyle = 'rgba(0,0,0,0.4)';
        ctx.fillRect(-16, -10, 34, 22);
        ctx.fillStyle = '#1a1a14';
        ctx.fillRect(-15, -12, 30, 5);
        ctx.fillRect(-15, 7, 30, 5);
        ctx.fillStyle = '#3a3a30';
        for (let i = -14; i < 14; i += 4) {
            ctx.fillRect(i, -11, 2, 3);
            ctx.fillRect(i, 8, 2, 3);
        }
        ctx.fillStyle = unit.kit === 'us' || unit.side === 'Allies' ? '#5a6a40' : '#5a5c40';
        ctx.fillRect(-13, -8, 26, 16);
        ctx.fillStyle = unit.kit === 'us' || unit.side === 'Allies' ? '#6a7a50' : '#5a5c46';
        ctx.fillRect(-11, -6, 18, 12);
        ctx.fillStyle = '#3a3c2c';
        ctx.fillRect(-4, -7, 12, 14);
        ctx.fillStyle = unit.gunEmpty ? '#5a3030' : '#2a2c20';
        ctx.fillRect(6, -2, 16, 3);
        ctx.fillStyle = '#1a1a14';
        ctx.fillRect(21, -3, 3, 5);
        if (unit.gunEmpty) {
            ctx.fillStyle = '#a02820';
            ctx.fillRect(-3, -1, 6, 2);
        }
        ctx.restore();
    }

    function drawMachineGun(ctx, x, y, facing) {
        ctx.save();
        ctx.translate(Math.round(x), Math.round(y));
        ctx.rotate(facing || 0);
        ctx.fillStyle = '#2a2a24';
        ctx.fillRect(0, -1, 10, 2);
        ctx.fillStyle = '#4a4a40';
        ctx.fillRect(-2, -2, 5, 4);
        ctx.fillStyle = '#1a1a14';
        ctx.fillRect(9, -1, 3, 1);
        ctx.restore();
    }

    function drawGun(ctx, x, y, facing) {
        ctx.save();
        ctx.translate(Math.round(x), Math.round(y));
        ctx.rotate(facing || 0);
        ctx.fillStyle = '#3a2a18';
        ctx.fillRect(-4, 1, 3, 5);
        ctx.fillRect(1, 1, 3, 5);
        ctx.fillStyle = '#6a5a38';
        ctx.fillRect(-3, 2, 1, 3);
        ctx.fillRect(2, 2, 1, 3);
        ctx.fillStyle = '#4a4a3a';
        ctx.fillRect(0, -1, 14, 3);
        ctx.fillStyle = '#2a2a22';
        ctx.fillRect(13, 0, 3, 1);
        ctx.fillStyle = '#5a4a28';
        ctx.fillRect(-2, -1, 5, 3);
        ctx.restore();
    }

    function drawSelection(ctx, unit, tileSize) {
        const x = unit.x * tileSize, y = unit.y * tileSize;
        const s = tileSize;
        const col = unit.side === 'Allies' ? '#3c80ff' : '#e04030';
        ctx.strokeStyle = col;
        ctx.lineWidth = 1;
        const L = Math.max(6, Math.floor(s * 0.22));
        ctx.beginPath();
        // cantos em L, estilo de suporte do CC1
        ctx.moveTo(x + 1, y + L); ctx.lineTo(x + 1, y + 1); ctx.lineTo(x + L, y + 1);
        ctx.moveTo(x + s - L, y + 1); ctx.lineTo(x + s - 1, y + 1); ctx.lineTo(x + s - 1, y + L);
        ctx.moveTo(x + 1, y + s - L); ctx.lineTo(x + 1, y + s - 1); ctx.lineTo(x + L, y + s - 1);
        ctx.moveTo(x + s - L, y + s - 1); ctx.lineTo(x + s - 1, y + s - 1); ctx.lineTo(x + s - 1, y + s - L);
        ctx.stroke();
    }

    function drawOrderLine(ctx, line, tileSize) {
        const x0 = line.x0 * tileSize + tileSize / 2, y0 = line.y0 * tileSize + tileSize / 2;
        const x1 = line.x1 * tileSize + tileSize / 2, y1 = line.y1 * tileSize + tileSize / 2;
        ctx.strokeStyle = line.kind === 'fire' ? '#e04030' : '#3c80ff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(Math.round(x0), Math.round(y0));
        ctx.lineTo(Math.round(x1), Math.round(y1));
        ctx.stroke();
        // suporte no destino
        const col = line.kind === 'fire' ? '#e04030' : '#3c80ff';
        ctx.strokeStyle = col;
        ctx.lineWidth = 1;
        const s = 6;
        ctx.strokeRect(Math.round(x1) - s, Math.round(y1) - s, s * 2, s * 2);
    }

    // Retrato de lado, grupo de 3 — arte original, para a lista de esquadras.
    function drawTeamPortrait(ctx, unit, w, h) {
        crisp(ctx);
        ctx.fillStyle = '#1a1a14';
        ctx.fillRect(0, 0, w, h);
        if (!unit) return;
        ditherGrass(ctx, 1, 1, w - 2, h - 2);
        const n = unit.type === 'artillery' ? 2 : 3;
        const col = colorsFor(unit);
        for (let i = 0; i < n; i++) {
            const x = 4 + i * Math.floor((w - 8) / n);
            const y = h - 12;
            // sombra
            ctx.fillStyle = 'rgba(0,0,0,0.5)';
            ctx.fillRect(x + 1, y + 8, 8, 2);
            // pernas
            ctx.fillStyle = col.shadow;
            ctx.fillRect(x + 2, y + 6, 2, 4);
            ctx.fillRect(x + 5, y + 6, 2, 4);
            // tronco
            ctx.fillStyle = col.body;
            ctx.fillRect(x + 1, y + 1, 7, 6);
            ctx.fillStyle = col.lit;
            ctx.fillRect(x + 2, y + 2, 3, 3);
            // capacete
            ctx.fillStyle = col.helm;
            ctx.fillRect(x + 2, y - 3, 6, 5);
            if (unit.side === 'Germany') ctx.fillRect(x + 1, y - 1, 8, 2);
            // rifle
            ctx.fillStyle = '#2a2a22';
            ctx.fillRect(x + 7, y + 2, 6, 1);
        }
        if (unit.type === 'machinegun') {
            ctx.fillStyle = '#2a2a22';
            ctx.fillRect(2, h - 7, w - 8, 2);
        }
        if (unit.type === 'artillery') {
            ctx.fillStyle = '#4a4a3a';
            ctx.fillRect(2, h - 8, w - 6, 3);
        }
    }

    function ditherGrass(ctx, x, y, w, h) {
        for (let yy = 0; yy < h; yy++) {
            for (let xx = 0; xx < w; xx++) {
                const b = BAYER[yy & 3][xx & 3];
                ctx.fillStyle = b < 8 ? '#276b21' : '#003300';
                ctx.fillRect(x + xx, y + yy, 1, 1);
            }
        }
    }

    function drawPortrait(ctx, unit, w, h) {
        crisp(ctx);
        ctx.fillStyle = '#1a1a14';
        ctx.fillRect(0, 0, w, h);
        if (!unit) return;
        drawTeamPortrait(ctx, unit, w, h);
        const look = moraleLook(unit);
        ctx.fillStyle = look === 'healthy' ? '#3c8c28' : look === 'suppressed' ? '#c8a028' : '#a02820';
        ctx.fillRect(1, h - 3, w - 2, 2);
    }

    function drawTracer(ctx, e, tileSize) {
        const x0 = e.x0 * tileSize + tileSize / 2, y0 = e.y0 * tileSize + tileSize / 2;
        const x1 = e.x1 * tileSize + tileSize / 2, y1 = e.y1 * tileSize + tileSize / 2;
        ctx.strokeStyle = e.side === 'Germany' ? '#e8d080' : '#e04030';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(Math.round(x0), Math.round(y0));
        ctx.lineTo(Math.round(x1), Math.round(y1));
        ctx.stroke();
        ctx.fillStyle = '#fff4c0';
        ctx.fillRect(Math.round(x1) - 1, Math.round(y1) - 1, 2, 2);
    }

    function drawMuzzle(ctx, e, tileSize) {
        const x = e.x * tileSize + tileSize / 2, y = e.y * tileSize + tileSize / 2;
        ctx.fillStyle = '#fff4a0';
        ctx.fillRect(Math.round(x) - 1, Math.round(y) - 1, 3, 3);
        ctx.fillStyle = '#f0c040';
        ctx.fillRect(Math.round(x) - 2, Math.round(y), 5, 1);
        ctx.fillRect(Math.round(x), Math.round(y) - 2, 1, 5);
    }

    function drawExplosion(ctx, e, tileSize) {
        const x = e.x * tileSize + tileSize / 2, y = e.y * tileSize + tileSize / 2;
        const t = e.life / e.maxLife;
        const r = Math.floor((1 - t) * 12 + 3);
        ctx.fillStyle = t > 0.6 ? '#fff4c0' : t > 0.35 ? '#e07020' : '#5a4a38';
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#2a1e10';
        for (let i = 0; i < 8; i++) {
            const a = i * 0.9 + e.x;
            ctx.fillRect(Math.round(x + Math.cos(a) * r), Math.round(y + Math.sin(a) * r * 0.7), 2, 2);
        }
        if (t < 0.55) {
            ctx.fillStyle = 'rgba(180,180,170,' + (0.45 - t * 0.6) + ')';
            ctx.beginPath();
            ctx.arc(x, y - 5, r + 4, 0, Math.PI * 2);
            ctx.fill();
        }
    }

    function drawHit(ctx, e, tileSize) {
        const x = e.x * tileSize + tileSize / 2, y = e.y * tileSize + tileSize / 2;
        ctx.fillStyle = '#dcc07a';
        ctx.fillRect(Math.round(x) - 1, Math.round(y) - 1, 3, 3);
        ctx.fillStyle = '#6a4a28';
        ctx.fillRect(Math.round(x) + 2, Math.round(y), 2, 1);
        ctx.fillRect(Math.round(x) - 3, Math.round(y) + 1, 2, 1);
    }

    function drawEffect(ctx, e, tileSize) {
        if (e.type === 'tracer') drawTracer(ctx, e, tileSize);
        else if (e.type === 'muzzle') drawMuzzle(ctx, e, tileSize);
        else if (e.type === 'explosion') drawExplosion(ctx, e, tileSize);
        else if (e.type === 'hit') drawHit(ctx, e, tileSize);
    }

    function stoneDataURL() {
        if (typeof document === 'undefined') return '';
        const c = document.createElement('canvas');
        c.width = 64; c.height = 64;
        const ctx = c.getContext('2d');
        const img = ctx.createImageData(64, 64);
        for (let y = 0; y < 64; y++) {
            for (let x = 0; x < 64; x++) {
                const n = uhash(x, y, 200);
                const p = uhash(x >> 2, y >> 2, 201);
                let v = 0x42 + (n - 0.5) * 28 + (p - 0.5) * 12;
                if (n > 0.92) v += 18;
                if (n < 0.08) v -= 16;
                v = Math.max(0x28, Math.min(0x62, v));
                const i = (y * 64 + x) * 4;
                img.data[i] = v;
                img.data[i + 1] = v;
                img.data[i + 2] = v + (n > 0.6 ? 4 : 0);
                img.data[i + 3] = 255;
            }
        }
        ctx.putImageData(img, 0, 0);
        return c.toDataURL();
    }

    return {
        crisp, prerender, planDecor, drawFlag, drawUnit, drawPortrait, drawTeamPortrait,
        drawSelection, drawOrderLine, drawEffect, drawTank, moraleLook, figureCount, teamStatus,
        soldierSheet, stoneDataURL, facingToDir, colorsFor
    };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = Sprites;
