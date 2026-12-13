const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Campaign = require('../static/js/campaign.js');

const root = path.join(__dirname, '..');
const src = f => fs.readFileSync(path.join(root, f), 'utf8');

test('coluna do botão direito: seis ações na ordem pedida', () => {
    const g = src('static/js/game-rt.js');
    const m = g.match(/const shown = \[([^\]]*)\];/);
    assert.ok(m, 'lista shown do menu');
    const acts = m[1].split(',').map(x => x.trim().replace(/'/g, ''));
    assert.deepEqual(acts, ['move', 'run', 'sneak', 'defend', 'shoot', 'hide']);
    assert.deepEqual(acts.map(a => Campaign.ORDER_LABELS[a]), ['Mover', 'Correr', 'Mover com cuidado', 'Defender', 'Atirar', 'Emboscar']);
});

test('"Disparar" virou "Atirar" na interface', () => {
    ['templates/index.html', 'static/js/game-rt.js', 'static/js/campaign.js', 'static/js/briefings.js'].forEach(f => {
        assert.ok(!/disparar/i.test(src(f)), f + ' ainda diz Disparar');
    });
    assert.ok(src('templates/index.html').includes('<b>Atirar</b>'));
});

test('ajuda cita fumaça (S), recuo (R), cancelar (Esc) e mover com cuidado (V)', () => {
    const html = src('templates/index.html');
    const notes = html.slice(html.indexOf('id="fieldNotes"'));
    ['S fumaça', 'R recuar', 'Esc cancela', 'V mover com cuidado', 'F atirar'].forEach(x => assert.ok(notes.includes(x), x));
});

test('mover com cuidado: mais lento que andar (~0,6 m/s), pouca fadiga, difícil de acertar', () => {
    const u = Campaign.makeUnit(Campaign.GERMAN_ROSTER[1]);
    u.fatigue = 0.2;
    u.order = 'move';
    const walk = Campaign.moveSpeedMps(u, 'lot');
    u.order = 'sneak';
    const sneak = Campaign.moveSpeedMps(u, 'lot');
    assert.ok(sneak >= 0.5 && sneak <= 0.7, 'velocidade com cuidado: ' + sneak);
    assert.ok(sneak < walk, 'mais lento que andar');
    const a = Campaign.makeUnit(Campaign.GERMAN_ROSTER[1]); a.fatigue = 0.2;
    const b = Campaign.makeUnit(Campaign.GERMAN_ROSTER[1]); b.fatigue = 0.2;
    Campaign.applyFatigue(a, 'sneak', 60);
    Campaign.applyFatigue(b, 'walk', 60);
    assert.ok(a.fatigue > 0.2 && a.fatigue < b.fatigue, 'cansa menos que andar');

    const shooter = Campaign.makeUnit(Campaign.AMERICAN_ROSTER[2]);
    const tgt = Campaign.makeUnit(Campaign.GERMAN_ROSTER[1]);
    tgt.order = 'move'; tgt.dest = { x: 1, y: 1 };
    const moving = Campaign.shotDamage(shooter, tgt, { meters: 80 });
    tgt.order = 'sneak';
    assert.ok(Campaign.shotDamage(shooter, tgt, { meters: 80 }) < moving * 0.7, 'alvo com cuidado é mais difícil de acertar');
});

test('mover com cuidado: só é notado de perto (80 m), e se revela ao atirar', () => {
    const map = { width: 40, height: 3, terrain: Array.from({ length: 3 }, () => Array(40).fill('sand')) };
    const obs = Campaign.makeUnit(Campaign.AMERICAN_ROSTER[0]);
    const tgt = Campaign.makeUnit(Campaign.GERMAN_ROSTER[1]);
    obs.x = 0; obs.y = 1; obs.px = 0; obs.py = 1;
    tgt.y = 1; tgt.py = 1;
    tgt.order = 'sneak'; tgt.dest = { x: 5, y: 1 };
    tgt.x = 15; tgt.px = 15;
    assert.equal(Campaign.canDetect(map, obs, tgt, 10), false, '150 m: escondido');
    tgt.x = 6; tgt.px = 6;
    assert.equal(Campaign.canDetect(map, obs, tgt, 10), true, '60 m: notado');
    tgt.x = 15; tgt.px = 15;
    tgt.revealUntil = 12;
    assert.equal(Campaign.canDetect(map, obs, tgt, 10), true, 'atirou há pouco: revelado');
    tgt.revealUntil = 0;
    tgt.order = 'move';
    assert.equal(Campaign.canDetect(map, obs, tgt, 10), true, 'andando: visto pela linha de visão');
    tgt.order = 'sneak'; tgt.dest = null;
    assert.equal(Campaign.isSneaking(tgt, 10), false, 'parado, deixa de estar avançando');
});
