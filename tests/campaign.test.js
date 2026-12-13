const { test } = require('node:test');
const assert = require('node:assert/strict');
const Campaign = require('../static/js/campaign.js');

test('estado inicial: Elsbeth começa com exactamente 6 projéteis', () => {
    const s = Campaign.initialState();
    const tank = Campaign.tankOf(s);
    const unit = Campaign.unitById(s, 'elsbeth');
    assert.equal(Campaign.TANK_SHELLS, 6);
    assert.equal(tank.shells, 6);
    assert.equal(unit.shells, 6);
    assert.equal(tank.gunEmpty, false);
    assert.equal(unit.gunEmpty, false);
});

test('fireCannon gasta 1 a 1 e no 7.º tiro recusa, deixando o canhão vazio', () => {
    const tank = { shells: 6, gunEmpty: false, lost: false };
    const seen = [];
    for (let i = 0; i < 6; i++) {
        const r = Campaign.fireCannon(tank);
        assert.equal(r.fired, true);
        seen.push(r.shells);
    }
    assert.deepEqual(seen, [5, 4, 3, 2, 1, 0]);
    assert.equal(tank.shells, 0);
    assert.equal(tank.gunEmpty, true);
    const empty = Campaign.fireCannon(tank);
    assert.equal(empty.fired, false);
    assert.equal(empty.empty, true);
    assert.equal(empty.shells, 0);
    assert.equal(tank.shells, 0);
});

test('um tanque com canhão vazio permanece na campanha até haver reposição', () => {
    const s = Campaign.initialState();
    const u = Campaign.unitById(s, 'elsbeth');
    for (let i = 0; i < 6; i++) Campaign.fireCannon(u);
    Campaign.syncTankShells(s);
    assert.equal(s.tanks[0].gunEmpty, true);
    assert.equal(s.tanks[0].lost, false);
    assert.equal(u.alive, true);
    // Sem reposição na missão 2
    Campaign.afterMission(s, 2, 'Nenhuma reposição de projéteis chegou esta noite.');
    assert.equal(s.nextMission, 2);
    assert.equal(s.tanks[0].shells, 0);
    assert.equal(s.tanks[0].gunEmpty, true);
    // Reposição anunciada
    Campaign.afterMission(s, 3, 'Reposição: 3 projéteis de canhão para a Elsbeth.');
    assert.equal(s.tanks[0].shells, 3);
    assert.equal(s.tanks[0].gunEmpty, false);
});

test('serialize / deserialize preserva sobreviventes, fadiga, munição e veículos', () => {
    const s = Campaign.initialState();
    const u = Campaign.unitById(s, 'reinhardt');
    u.health = 62;
    u.fatigue = 0.7;
    u.morale = 40;
    Campaign.fireCannon(Campaign.unitById(s, 'elsbeth'));
    Campaign.syncTankShells(s);
    s.nextMission = 2;
    s.resupplyNote = 'Nenhuma reposição de projéteis chegou esta noite.';
    const raw = Campaign.serialize(s);
    const back = Campaign.deserialize(raw);
    assert.equal(back.nextMission, 2);
    assert.equal(Campaign.unitById(back, 'reinhardt').fatigue, 0.7);
    assert.equal(Campaign.unitById(back, 'reinhardt').health, 62);
    assert.equal(Campaign.tankOf(back).shells, 5);
    assert.equal(back.resupplyNote.includes('Nenhuma reposição'), true);
    assert.equal(Campaign.deserialize('{"version":2}'), null);
    assert.equal(Campaign.deserialize(null), null);
});

test('moral baixa com inimigo próximo leva à rendição; veteranos resistem mais', () => {
    const green = Campaign.makeUnit(Campaign.AMERICAN_ROSTER[0]); // Riley
    green.morale = 12;
    green.health = 50;
    assert.equal(Campaign.moraleState(green), 'panic');
    assert.equal(Campaign.checkSurrender(green, { enemyWithin2: true }), true);
    assert.equal(green.surrendered, true);
    assert.equal(Campaign.moraleLabel(green), 'Rendido');

    const vet = Campaign.makeUnit(Campaign.AMERICAN_ROSTER[2]); // Miller, exp 0.68
    vet.morale = 12;
    vet.health = 50;
    assert.equal(Campaign.checkSurrender(vet, { enemyWithin2: true }), false);
    vet.morale = 4;
    vet.health = 40;
    assert.equal(Campaign.checkSurrender(vet, { enemyWithin2: true }), true);
});

test('applyHit pode abater ou render e nunca deixa vida negativa', () => {
    const u = Campaign.makeUnit(Campaign.GERMAN_ROSTER[1]);
    const r = Campaign.applyHit(u, 40, { enemyWithin2: false });
    assert.equal(r.killed, false);
    assert.ok(u.health === 60);
    assert.ok(u.morale < 100);
    Campaign.applyHit(u, 80, {});
    assert.equal(u.alive, false);
    assert.equal(u.health, 0);
});

test('correr aumenta fadiga; parado reduz', () => {
    const u = Campaign.makeUnit(Campaign.GERMAN_ROSTER[1]);
    u.fatigue = 0.4;
    Campaign.applyFatigue(u, true, 2);
    assert.ok(u.fatigue > 0.4);
    const high = u.fatigue;
    Campaign.applyFatigue(u, false, 4);
    assert.ok(u.fatigue < high);
});

test('LOS: dunas e edifícios bloqueiam; areia e estrada não', () => {
    const map = {
        width: 6, height: 3,
        terrain: [
            ['sand', 'sand', 'dune', 'sand', 'sand', 'sand'],
            ['sand', 'shop', 'sand', 'sand', 'road', 'sand'],
            ['sand', 'sand', 'sand', 'sand', 'sand', 'sand']
        ]
    };
    assert.equal(Campaign.hasLos(map, 0, 0, 1, 0), true);
    assert.equal(Campaign.hasLos(map, 0, 0, 4, 0), false); // duna no meio
    assert.equal(Campaign.hasLos(map, 0, 1, 3, 1), false); // loja no meio
    assert.equal(Campaign.hasLos(map, 3, 1, 5, 1), true); // estrada
});

test('canShoot recusa canhão vazio e fora de alcance', () => {
    // escala CC: 10 m por casa; o canhão alcança 1000 m (100 casas)
    const map = { width: 120, height: 3, terrain: Array.from({ length: 3 }, () => Array(120).fill('sand')) };
    const tank = Campaign.makeUnit(Campaign.GERMAN_ROSTER[0]);
    tank.x = 0; tank.y = 1;
    const tgt = Campaign.makeUnit(Campaign.AMERICAN_ROSTER[0]);
    tgt.x = 3; tgt.y = 1;
    assert.equal(Campaign.canShoot(map, tank, tgt).ok, true);
    tank.shells = 0; tank.gunEmpty = true;
    const r = Campaign.canShoot(map, tank, tgt);
    assert.equal(r.ok, false);
    assert.equal(r.empty, true);
    tank.shells = 6; tank.gunEmpty = false;
    tgt.x = 101;
    const far = Campaign.canShoot(map, tank, tgt);
    assert.equal(far.ok, false);
    assert.match(far.reason, /1010 m/);
});

test('chefes nomeados estão no estado inicial', () => {
    const s = Campaign.initialState();
    const names = s.units.map(u => u.leader);
    for (const n of ['Friedrich Berger', 'Klaus Reinhardt', 'Hans Voigt', 'Walter Krüger', 'Otto Stein',
        'Thomas Riley', 'Edward Pavone', 'Frank Miller', 'William Chase']) {
        assert.ok(names.includes(n), n);
    }
    assert.equal(Campaign.unitById(s, 'stein').present, false);
    assert.equal(Campaign.unitById(s, 'chase').present, false);
});
