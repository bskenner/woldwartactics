// Pixel art original inspirado na estética de Close Combat (1996):
// vista de cima, soldados pequenos, gramado pontilhado, cromado Win95.
// Nenhum asset proprietário do jogo original é usado.
const Sprites = (() => {
    const ALLY_BODY = '#6b6a32';
    const ALLY_LIT = '#8c8a48';
    const ALLY_HELM = '#4a4c28';
    const GER_BODY = '#5a5c52';
    const GER_LIT = '#7a7c70';
    const GER_HELM = '#2e2e28';

    function crisp(ctx) {
        ctx.imageSmoothingEnabled = false;
        if ('webkitImageSmoothingEnabled' in ctx) ctx.webkitImageSmoothingEnabled = false;
        if ('mozImageSmoothingEnabled' in ctx) ctx.mozImageSmoothingEnabled = false;
        if ('msImageSmoothingEnabled' in ctx) ctx.msImageSmoothingEnabled = false;
    }

    function hash(x, y, salt = 0) {
        const n = Math.sin((x + 11 + salt * 3.1) * 12.9898 + (y + 7) * 78.233) * 43758.5453;
        return n - Math.floor(n);
    }

    function px(ctx, x, y, color, s = 1) {
        ctx.fillStyle = color;
        ctx.fillRect(Math.round(x), Math.round(y), s, s);
    }

    function dither(ctx, x, y, w, h, c1, c2, parity = 0) {
        ctx.fillStyle = c1;
        ctx.fillRect(x, y, w, h);
        ctx.fillStyle = c2;
        for (let yy = 0; yy < h; yy++) {
            for (let xx = ((yy + parity) & 1); xx < w; xx += 2) {
                ctx.fillRect(x + xx, y + yy, 1, 1);
            }
        }
    }

    function scatter(ctx, x, y, w, h, color, chance, seedX, seedY, salt) {
        ctx.fillStyle = color;
        for (let yy = 0; yy < h; yy++) {
            for (let xx = 0; xx < w; xx++) {
                if (hash(seedX + xx, seedY + yy, salt) < chance) ctx.fillRect(x + xx, y + yy, 1, 1);
            }
        }
    }

    // ---- Terreno -------------------------------------------------------------

    function drawGrass(ctx, x, y, s, tx, ty) {
        dither(ctx, x, y, s, s, '#3d7a21', '#4e8f2a', (tx + ty) & 1);
        scatter(ctx, x, y, s, s, '#2c5c18', 0.08, tx * 8, ty * 8, 1);
        scatter(ctx, x, y, s, s, '#6aaa38', 0.05, tx * 8, ty * 8, 2);
    }

    function drawField(ctx, x, y, s, tx, ty) {
        ctx.fillStyle = '#8a7a28';
        ctx.fillRect(x, y, s, s);
        for (let i = 1; i < s; i += 3) {
            ctx.fillStyle = i % 6 === 1 ? '#c4a43a' : '#9a882e';
            ctx.fillRect(x, y + i, s, 1);
            ctx.fillStyle = '#6a5a1c';
            if ((i + tx) % 2 === 0) ctx.fillRect(x, y + i + 1, s, 1);
        }
        scatter(ctx, x, y, s, s, '#d8bc54', 0.04, tx * 8, ty * 8, 4);
    }

    function drawRoad(ctx, x, y, s, tx, ty) {
        dither(ctx, x, y, s, s, '#6e5a38', '#7d6844', tx & 1);
        // sulcos
        ctx.fillStyle = '#5a482c';
        ctx.fillRect(x, y + Math.floor(s * 0.35), s, 1);
        ctx.fillRect(x, y + Math.floor(s * 0.62), s, 1);
        scatter(ctx, x, y, s, s, '#8e7a54', 0.08, tx * 8, ty * 8, 5);
        scatter(ctx, x, y, s, s, '#4a3a24', 0.06, tx * 8, ty * 8, 6);
    }

    function drawRiver(ctx, x, y, s, tx, ty) {
        dither(ctx, x, y, s, s, '#2a5a74', '#34708c', (tx + ty) & 1);
        ctx.fillStyle = '#9ec8d4';
        const phase = (tx * 3 + ty) % s;
        ctx.fillRect(x, y + ((phase + 4) % s), 3, 1);
        ctx.fillRect(x + 8, y + ((phase + 10) % s), 4, 1);
        ctx.fillStyle = '#1a3e54';
        scatter(ctx, x, y, s, s, '#1a3e54', 0.06, tx * 8, ty * 8, 7);
        // margem
        ctx.fillStyle = '#5a4a28';
        if (ty % 2 === 0) ctx.fillRect(x, y, 1, s);
        ctx.fillRect(x + s - 1, y, 1, s);
    }

    function drawTree(ctx, x, y, s, tx, ty) {
        drawGrass(ctx, x, y, s, tx, ty);
        const clumps = [
            { dx: 6 + hash(tx, ty, 1) * 6, dy: 5 + hash(tx, ty, 2) * 5, r: 7 },
            { dx: 16 + hash(tx, ty, 3) * 5, dy: 8 + hash(tx, ty, 4) * 6, r: 8 },
            { dx: 10 + hash(tx, ty, 5) * 6, dy: 16 + hash(tx, ty, 6) * 4, r: 6 }
        ];
        clumps.forEach((c, i) => {
            const cx = x + c.dx, cy = y + c.dy, r = Math.max(5, Math.floor(c.r * s / 32));
            ctx.fillStyle = '#0e3a0c';
            ctx.fillRect(cx - r + 1, cy - r + 2, r * 2 - 2, r * 2 - 3);
            ctx.fillStyle = i % 2 ? '#1f6a18' : '#165214';
            ctx.fillRect(cx - r + 2, cy - r + 1, r * 2 - 4, r * 2 - 4);
            ctx.fillStyle = '#3a8c28';
            ctx.fillRect(cx - 2, cy - r + 2, 3, 2);
            ctx.fillStyle = '#082408';
            ctx.fillRect(cx, cy + r - 3, 2, 2);
        });
    }

    function drawHouse(ctx, x, y, s, tx, ty, neighbors) {
        // pátio / terra ao redor
        dither(ctx, x, y, s, s, '#6a5a38', '#5a4a2c', 0);
        const pad = 2;
        const roof = '#8a5a28';
        const roofDk = '#5a3818';
        const roofLt = '#b07838';
        const n = neighbors || {};
        const left = n.left ? 0 : pad;
        const right = n.right ? 0 : pad;
        const top = n.top ? 0 : pad;
        const bottom = n.bottom ? 0 : pad;
        ctx.fillStyle = roofDk;
        ctx.fillRect(x + left, y + top, s - left - right, s - top - bottom);
        ctx.fillStyle = roof;
        ctx.fillRect(x + left + (n.left ? 0 : 1), y + top + (n.top ? 0 : 1), s - left - right - (n.left || n.right ? 1 : 2), s - top - bottom - (n.top || n.bottom ? 1 : 2));
        // tábuas do telhado
        ctx.fillStyle = roofDk;
        for (let i = y + top + 3; i < y + s - bottom; i += 3) ctx.fillRect(x + left, i, s - left - right, 1);
        ctx.fillStyle = roofLt;
        for (let i = x + left + 3; i < x + s - right; i += 7) ctx.fillRect(i, y + top, 1, s - top - bottom);
        // chaminé
        if (!n.top && !n.right && hash(tx, ty, 9) > 0.4) {
            ctx.fillStyle = '#6a6a62';
            ctx.fillRect(x + s - right - 7, y + top + 3, 5, 5);
            ctx.fillStyle = '#3a3a36';
            ctx.fillRect(x + s - right - 6, y + top + 2, 3, 2);
        }
        // sombra da beira
        ctx.fillStyle = '#3a2410';
        if (!n.bottom) ctx.fillRect(x + left, y + s - bottom - 1, s - left - right, 1);
    }

    function drawTrench(ctx, x, y, s, tx, ty) {
        drawGrass(ctx, x, y, s, tx, ty);
        const y0 = y + Math.floor(s * 0.28);
        const h = Math.floor(s * 0.44);
        ctx.fillStyle = '#3a2c1c';
        ctx.fillRect(x, y0, s, h);
        ctx.fillStyle = '#1e1610';
        ctx.fillRect(x, y0 + 3, s, h - 6);
        // sacos de terra
        for (let i = 0; i < s; i += 5) {
            ctx.fillStyle = '#7a6238';
            ctx.fillRect(x + i, y0 - 2, 4, 3);
            ctx.fillStyle = '#4a3820';
            ctx.fillRect(x + i + 1, y0 - 1, 2, 1);
            ctx.fillStyle = '#8a7248';
            ctx.fillRect(x + i, y0 + h - 1, 4, 3);
        }
    }

    function drawCrater(ctx, x, y, s, tx, ty) {
        drawGrass(ctx, x, y, s, tx, ty);
        const cx = x + Math.floor(s * 0.5), cy = y + Math.floor(s * 0.55);
        const rx = Math.floor(s * 0.38), ry = Math.floor(s * 0.26);
        ctx.fillStyle = '#4a3824';
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx + 2, ry + 2, -0.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#2a1e12';
        ctx.beginPath();
        ctx.ellipse(cx, cy + 1, rx - 1, ry - 1, -0.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#1a120a';
        ctx.beginPath();
        ctx.ellipse(cx, cy + 2, rx - 4, ry - 3, -0.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#6a5a38';
        ctx.fillRect(cx - rx, cy - 2, 3, 1);
        ctx.fillRect(cx + rx - 2, cy, 3, 1);
    }

    function drawTile(ctx, terrain, x, y, size, tx, ty, neighbors) {
        switch (terrain) {
            case 'field': drawField(ctx, x, y, size, tx, ty); break;
            case 'tree': drawTree(ctx, x, y, size, tx, ty); break;
            case 'house': drawHouse(ctx, x, y, size, tx, ty, neighbors); break;
            case 'trench': drawTrench(ctx, x, y, size, tx, ty); break;
            case 'crater': drawCrater(ctx, x, y, size, tx, ty); break;
            case 'road': drawRoad(ctx, x, y, size, tx, ty); break;
            case 'river': drawRiver(ctx, x, y, size, tx, ty); break;
            default: drawGrass(ctx, x, y, size, tx, ty);
        }
    }

    function drawFlag(ctx, flag, tileSize) {
        const x = flag.x * tileSize, y = flag.y * tileSize;
        const cx = x + Math.floor(tileSize / 2), cy = y + Math.floor(tileSize / 2);
        // mastro
        ctx.fillStyle = '#2a2a22';
        ctx.fillRect(cx, cy - 10, 2, 16);
        ctx.fillStyle = '#c8c4a8';
        ctx.fillRect(cx, cy - 10, 1, 16);
        let cloth = '#d4b44a';
        if (flag.owner === 'Allies') cloth = '#6a8aa0';
        if (flag.owner === 'Germany') cloth = '#8a4a40';
        ctx.fillStyle = cloth;
        ctx.fillRect(cx + 2, cy - 10, 8, 6);
        ctx.fillStyle = '#f0e8c8';
        ctx.fillRect(cx + 2, cy - 10, 8, 1);
        ctx.fillStyle = '#000';
        ctx.fillRect(cx, cy + 6, 3, 2);
    }

    // ---- Soldados ------------------------------------------------------------

    // Mapeamento só visual da moral/energia já existentes (não altera regras).
    function moraleLook(unit) {
        if (unit.morale < 30) return 'panicked';
        if (unit.morale < 50 || unit.energyState === 'exhausted') return 'suppressed';
        return 'healthy';
    }

    function colorsFor(unit) {
        const ally = unit.side === 'Allies';
        let body = ally ? ALLY_BODY : GER_BODY;
        let lit = ally ? ALLY_LIT : GER_LIT;
        let helm = ally ? ALLY_HELM : GER_HELM;
        const look = moraleLook(unit);
        if (look === 'suppressed') {
            body = ally ? '#4a4a28' : '#42443c';
            lit = ally ? '#626230' : '#5a5c52';
        }
        if (look === 'panicked') {
            body = ally ? '#5a4a28' : '#5a5244';
            lit = ally ? '#7a6a38' : '#6a6254';
            helm = '#2a2a20';
        }
        return { body, lit, helm, look };
    }

    // Soldado visto de cima, ~8×8 px. pose: 'stand' | 'prone' | 'kneel'
    function drawMan(ctx, x, y, unit, pose, flip) {
        const c = colorsFor(unit);
        const f = flip ? -1 : 1;
        const p = (dx, dy, col, w = 1, h = 1) => px(ctx, x + dx * f - (f < 0 ? w - 1 : 0), y + dy, col, w, h);
        const fill = (dx, dy, w, h, col) => {
            ctx.fillStyle = col;
            const xx = x + dx * f - (f < 0 ? w - 1 : 0);
            ctx.fillRect(Math.round(xx), Math.round(y + dy), w, h);
        };
        void p;
        if (pose === 'prone') {
            fill(-1, 2, 8, 3, c.body);
            fill(5, 1, 3, 3, c.helm);
            fill(2, 2, 3, 2, c.lit);
            fill(-1, 3, 2, 1, '#3a3020'); // botas
            // arma
            fill(6, 2, 4, 1, '#2a2a22');
        } else if (pose === 'kneel') {
            fill(1, 1, 4, 3, c.body);
            fill(1, 0, 4, 2, c.helm);
            fill(2, 2, 2, 2, c.lit);
            fill(0, 4, 2, 2, '#3a3020');
            fill(3, 4, 2, 2, '#3a3020');
            fill(5, 2, 3, 1, '#2a2a22');
        } else {
            fill(1, 2, 5, 4, c.body);
            fill(1, 0, 5, 3, c.helm);
            fill(2, 1, 3, 1, c.lit);
            fill(2, 3, 3, 2, c.lit);
            fill(0, 3, 2, 2, c.body); // braço
            fill(5, 3, 2, 2, c.body);
            fill(1, 6, 2, 2, '#3a3020');
            fill(4, 6, 2, 2, '#3a3020');
            fill(6, 3, 3, 1, '#2a2a22');
        }
    }

    function drawMachineGun(ctx, x, y, facing) {
        const dir = facing < 0 ? -1 : 1;
        ctx.fillStyle = '#2a2a24';
        ctx.fillRect(Math.round(x), Math.round(y), 8 * (dir < 0 ? -1 : 1) + (dir < 0 ? 1 : 0), 2);
        if (dir < 0) ctx.fillRect(x - 8, y, 8, 2);
        else ctx.fillRect(x, y, 9, 2);
        ctx.fillStyle = '#4a4a40';
        ctx.fillRect(x - 1, y + 1, 3, 2);
        ctx.fillStyle = '#1a1a14';
        ctx.fillRect(x + (dir > 0 ? 7 : -7), y, 3, 1);
    }

    function drawGun(ctx, x, y, facing) {
        const dir = facing < 0 ? -1 : 1;
        // rodas
        ctx.fillStyle = '#3a2a18';
        ctx.fillRect(x - 3, y + 2, 3, 5);
        ctx.fillRect(x + 2, y + 2, 3, 5);
        ctx.fillStyle = '#6a5a38';
        ctx.fillRect(x - 2, y + 3, 1, 3);
        ctx.fillRect(x + 3, y + 3, 1, 3);
        // canhão
        ctx.fillStyle = '#4a4a3a';
        if (dir > 0) ctx.fillRect(x, y, 11, 3);
        else ctx.fillRect(x - 11, y, 11, 3);
        ctx.fillStyle = '#2a2a22';
        if (dir > 0) ctx.fillRect(x + 10, y + 1, 3, 1);
        else ctx.fillRect(x - 13, y + 1, 3, 1);
        ctx.fillStyle = '#5a4a28';
        ctx.fillRect(x - 1, y + 1, 4, 3);
    }

    function figureCount(type) {
        if (type === 'machinegun') return 3;
        if (type === 'artillery') return 4;
        return 6;
    }

    function poseFor(unit) {
        const look = moraleLook(unit);
        if (unit.state === 'hidden' || look === 'panicked') return 'prone';
        if (unit.state === 'defending' || unit.state === 'sneaking' || look === 'suppressed') return 'kneel';
        return 'stand';
    }

    function drawUnit(ctx, unit, tileSize) {
        const baseX = unit.x * tileSize;
        const baseY = unit.y * tileSize;
        const n = figureCount(unit.type);
        const facing = unit.side === 'Allies' ? 1 : -1;
        const pose = poseFor(unit);
        const cols = unit.type === 'soldier' ? 3 : 2;
        const ox = Math.floor(tileSize * 0.18);
        const oy = Math.floor(tileSize * 0.22);
        const sx = Math.max(8, Math.floor(tileSize * 0.28));
        const sy = Math.max(7, Math.floor(tileSize * 0.26));

        if (unit.type === 'artillery') {
            drawGun(ctx, baseX + Math.floor(tileSize * 0.45), baseY + Math.floor(tileSize * 0.4), facing);
        }
        if (unit.type === 'machinegun') {
            drawMachineGun(ctx, baseX + Math.floor(tileSize * 0.5), baseY + Math.floor(tileSize * 0.48), facing);
        }

        for (let i = 0; i < n; i++) {
            const col = i % cols;
            const row = Math.floor(i / cols);
            const jx = Math.floor((hash(unit.x, unit.y, i + 1) - 0.5) * 3);
            const jy = Math.floor((hash(unit.x, unit.y, i + 7) - 0.5) * 3);
            const fx = baseX + ox + col * sx + jx;
            const fy = baseY + oy + row * sy + jy;
            const p = (unit.type !== 'soldier' && i === 0) ? 'prone' : pose;
            drawMan(ctx, fx, fy, unit, p, facing < 0);
        }
    }

    // Retrato 64×64, pixel art, tipo da unidade.
    function drawPortrait(ctx, unit, w, h) {
        crisp(ctx);
        ctx.fillStyle = '#2a2a22';
        ctx.fillRect(0, 0, w, h);
        if (!unit) return;
        // fundo de campo
        dither(ctx, 2, 2, w - 4, h - 4, '#3d7a21', '#2c5c18', 0);
        const scale = Math.floor(Math.min(w, h) / 16);
        const cx = Math.floor(w / 2), cy = Math.floor(h / 2) + 4;
        const ally = unit.side === 'Allies';
        const c = colorsFor(unit);
        const p = (x, y, col, sw = 1, sh = 1) => {
            ctx.fillStyle = col;
            ctx.fillRect(cx + x * scale - Math.floor(scale / 2), cy + y * scale - Math.floor(scale / 2), sw * scale, sh * scale);
        };
        // ombros
        p(-3, 2, c.body, 7, 4);
        p(-2, 3, c.lit, 5, 2);
        // cabeça / capacete
        p(-2, -3, c.helm, 5, 4);
        p(-1, -2, c.lit, 3, 2);
        p(-2, -4, c.helm, 5, 1);
        if (!ally) {
            // aba do Stahlhelm (silhueta distinta, arte original)
            p(-3, -2, c.helm, 1, 2);
            p(3, -2, c.helm, 1, 2);
        }
        // rosto
        p(0, -1, '#c4a878', 2, 2);
        p(0, 0, '#3a2a18', 1, 1);
        if (unit.type === 'artillery') {
            ctx.fillStyle = '#4a4a3a';
            ctx.fillRect(4, h - 14, w - 8, 4);
        }
        if (unit.type === 'machinegun') {
            ctx.fillStyle = '#2a2a22';
            ctx.fillRect(6, cy + 8, w - 12, 3);
        }
        // faixa da moral
        const look = moraleLook(unit);
        ctx.fillStyle = look === 'healthy' ? '#3c8c28' : look === 'suppressed' ? '#c8a028' : '#a02820';
        ctx.fillRect(2, h - 4, w - 4, 2);
    }

    // ---- Efeitos visuais -----------------------------------------------------

    function drawTracer(ctx, e, tileSize) {
        const x0 = e.x0 * tileSize + tileSize / 2, y0 = e.y0 * tileSize + tileSize / 2;
        const x1 = e.x1 * tileSize + tileSize / 2, y1 = e.y1 * tileSize + tileSize / 2;
        ctx.strokeStyle = e.side === 'Germany' ? '#e8d080' : '#e05030';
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
        const r = Math.floor((1 - t) * 10 + 3);
        ctx.fillStyle = t > 0.6 ? '#fff4c0' : t > 0.35 ? '#e07020' : '#5a4a38';
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#2a1e10';
        ctx.fillRect(Math.round(x) - 1, Math.round(y) - r, 2, 2);
        // terra
        ctx.fillStyle = '#6a5a38';
        for (let i = 0; i < 6; i++) {
            const a = i * 1.1 + e.x;
            ctx.fillRect(Math.round(x + Math.cos(a) * r), Math.round(y + Math.sin(a) * r * 0.7), 2, 2);
        }
        if (t < 0.5) {
            ctx.fillStyle = 'rgba(200,200,190,' + (0.5 - t) + ')';
            ctx.beginPath();
            ctx.arc(x, y - 4, r + 3, 0, Math.PI * 2);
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

    return {
        crisp, drawTile, drawFlag, drawUnit, drawPortrait, drawEffect,
        moraleLook, figureCount
    };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = Sprites;
