const { test } = require('node:test');
const assert = require('node:assert/strict');
const Campaign = require('../static/js/campaign.js');

test('escala CC: 10 m por casa e velocidades reais (andar ~1,4 m/s, correr ~3,5 m/s)', () => {
    assert.equal(Campaign.METERS_PER_TILE, 10);
    const u = Campaign.makeUnit(Campaign.GERMAN_ROSTER[1]);
    u.fatigue = 0;
    u.order = 'move';
    const walk = Campaign.moveSpeedMps(u, 'lot');
    u.order = 'run';
    const run = Campaign.moveSpeedMps(u, 'lot');
    assert.ok(walk >= 1.3 && walk <= 1.5, 'andar ' + walk);
    assert.ok(run >= 3 && run <= 4, 'correr ' + run);
    assert.ok(Math.abs(Campaign.moveSpeed(u, 'lot') - run / 10) < 1e-9, 'casas/s = m/s ÷ 10');
    u.fatigue = 0.9;
    assert.ok(Campaign.moveSpeedMps(u, 'lot') < run * 0.6, 'exausto não corre');
    u.fatigue = 0; u.suppression = 70; u.morale = 100; u.order = 'retreat';
    assert.ok(Campaign.moveSpeedMps(u, 'lot') <= 0.5, 'imobilizado só rasteja');
});

test('tanque é mais rápido na estrada que fora dela', () => {
    const t = Campaign.makeUnit(Campaign.GERMAN_ROSTER[0]);
    t.order = 'run';
    assert.ok(Campaign.moveSpeedMps(t, 'road') > Campaign.moveSpeedMps(t, 'lot'));
    assert.ok(Campaign.moveSpeedMps(t, 'lot') > Campaign.moveSpeedMps(t, 'sand'));
});

test('alcances em metros: fuzil 300–400 m, MG maior, submetralhadora curta, canhão longo, fumaça ~30 m', () => {
    const W = Campaign.WEAPONS;
    assert.ok(W.rifle.range >= 300 && W.rifle.range <= 400);
    assert.ok(W.mg.range > W.rifle.range);
    assert.ok(W.pioneer.effective < W.rifle.effective);
    assert.ok(W.tank.range >= 800);
    assert.ok(Campaign.THROW_RANGE_M >= 25 && Campaign.THROW_RANGE_M <= 35);
});

test('precisão cai com a distância, o movimento e a fadiga', () => {
    const st = Campaign.initialState('Germany');
    const rif = st.units.find(u => u.id === 'reinhardt');
    const us = st.units.find(u => u.id === 'riley');
    rif.fatigue = 0; us.order = 'move';
    const near = Campaign.shotDamage(rif, us, { meters: 50 });
    const far = Campaign.shotDamage(rif, us, { meters: 300 });
    assert.ok(far < near * 0.5, near + ' vs ' + far);
    rif.dest = { x: 1, y: 1 };
    assert.ok(Campaign.shotDamage(rif, us, { meters: 50 }) < near, 'atirar andando erra mais');
    rif.dest = null; rif.fatigue = 0.9;
    assert.ok(Campaign.shotDamage(rif, us, { meters: 50 }) < near, 'cansado erra mais');
    assert.ok(Campaign.fireCooldown(rif, 300) > Campaign.fireCooldown(rif, 30), 'mira demora mais longe');
});

test('canShoot mede em metros e explica o motivo', () => {
    const map = { width: 60, height: 3, terrain: Array.from({ length: 3 }, () => Array(60).fill('sand')) };
    const rif = Campaign.makeUnit(Campaign.GERMAN_ROSTER[1]);
    const tgt = Campaign.makeUnit(Campaign.AMERICAN_ROSTER[0]);
    rif.x = 0; rif.y = 1; tgt.x = 18; tgt.y = 1;
    const ok = Campaign.canShoot(map, rif, tgt);
    assert.equal(ok.ok, true);
    assert.equal(Math.round(ok.dist), 180);
    tgt.x = 45;
    const no = Campaign.canShoot(map, rif, tgt);
    assert.equal(no.ok, false);
    assert.match(no.reason, /450 m/);
    assert.equal(Campaign.formatMeters(183), '185 m');
    assert.equal(Campaign.formatMeters(42.4), '42 m');
});

test('fadiga: correr cansa em minutos (não segundos), andar pouco, parado recupera', () => {
    const u = Campaign.makeUnit(Campaign.GERMAN_ROSTER[1]);
    u.fatigue = 0;
    Campaign.applyFatigue(u, true, 60);
    assert.ok(u.fatigue > 0.3 && u.fatigue < 0.6, 'um minuto correndo: ' + u.fatigue);
    const f = u.fatigue;
    Campaign.applyFatigue(u, 'walk', 60);
    assert.ok(u.fatigue > f && u.fatigue < f + 0.1);
    Campaign.applyFatigue(u, false, 60);
    assert.ok(u.fatigue < f);
});

test('zonas de posicionamento: alemães nas dunas/praia, americanos na cidade, sem sobreposição', () => {
    const { SalisburyMap } = require('../static/js/salisbury-map.js');
    const map = new SalisburyMap(40, 24, 48);
    assert.ok(Campaign.inDeployZone('Germany', 28, 12));
    assert.ok(!Campaign.inDeployZone('Germany', 15, 12));
    assert.ok(Campaign.inDeployZone('Allies', 9, 10));
    assert.ok(!Campaign.inDeployZone('Allies', 28, 12));
    for (let x = 0; x < 40; x++) assert.ok(!(Campaign.inDeployZone('Germany', x, 5) && Campaign.inDeployZone('Allies', x, 5)));
    // nenhuma casa alemã é água; os objetivos ficam na zona americana
    const z = Campaign.DEPLOY_ZONES.Germany;
    for (let y = z.y0; y <= z.y1; y++) for (let x = z.x0; x <= z.x1; x++) assert.notEqual(map.terrain[y][x], 'water');
    map.objectives.forEach(o => assert.ok(Campaign.inDeployZone('Allies', o.x, o.y)));
});

test('moral se recupera longe do fogo, limitada pelas baixas', () => {
    const u = Campaign.makeUnit(Campaign.AMERICAN_ROSTER[0]);
    u.morale = 30; u.health = 50; u.suppression = 0;
    Campaign.recoverMorale(u, 60, 5);
    assert.equal(u.morale, 30, 'ainda sob fogo recente');
    Campaign.recoverMorale(u, 600, 60);
    assert.ok(u.morale > 30 && u.morale < 100, String(u.morale));
});
