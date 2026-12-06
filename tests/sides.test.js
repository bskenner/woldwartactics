const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Campaign = require('../static/js/campaign.js');
const Briefings = require('../static/js/briefings.js');
const { SalisburyMap } = require('../static/js/salisbury-map.js');

test('escolha de lado: Alemanha por omissão, EUA com playerSide Allies', () => {
    const de = Campaign.initialState();
    const us = Campaign.initialState('Allies');
    assert.equal(de.playerSide, 'Germany');
    assert.equal(us.playerSide, 'Allies');
    assert.equal(Campaign.tankOf(de).id, 'elsbeth');
    assert.equal(Campaign.tankOf(us).id, 'sherman');
    assert.equal(Campaign.enemyOf('Germany'), 'Allies');
    assert.equal(Campaign.enemyOf('Allies'), 'Germany');
    // os mesmos chefes nomeados nos dois lados
    const names = s => s.units.map(u => u.leader).sort().join('|');
    assert.equal(names(de), names(us));
});

test('Sherman: só um, ausente até a missão 6, com 6 granadas', () => {
    const s = Campaign.initialState('Allies');
    const sh = Campaign.unitById(s, 'sherman');
    assert.equal(s.units.filter(u => u.side === 'Allies' && u.type === 'tank').length, 1);
    assert.equal(sh.present, false);
    assert.equal(sh.shells, 6);
    assert.equal(Campaign.shermanAvailable(s), false);
    for (let m = 2; m <= 5; m++) {
        Campaign.afterMission(s, m, null);
        assert.equal(Campaign.unitById(s, 'sherman').present, false, 'missão ' + m);
    }
    Campaign.afterMission(s, 6, null);
    assert.equal(Campaign.unitById(s, 'sherman').present, true);
    assert.equal(Campaign.tankOf(s).available, true);
    assert.equal(Campaign.tankOf(s).shells, 6);
    assert.equal(s.shermanArrived, true);
});

test('cada lado grava em chave própria e o estado volta com o lado certo', () => {
    assert.notEqual(Campaign.storageKey('Germany'), Campaign.storageKey('Allies'));
    assert.equal(Campaign.STORAGE_KEY, Campaign.storageKey('Germany'));
    const de = Campaign.initialState('Germany');
    for (let i = 0; i < 6; i++) Campaign.fireCannon(Campaign.unitById(de, 'elsbeth'));
    Campaign.syncTankShells(de);
    de.history.push({ mission: 1, side: 'Germany', winner: 'draw', outcome: 'empate', cause: 'tempo' });
    Campaign.afterMission(de, 2, 'Nenhuma reposição de projéteis chegou esta noite.');
    const us = Campaign.initialState('Allies');
    Campaign.unitById(us, 'riley').fatigue = 0.55;
    us.history.push({ mission: 1, side: 'Allies', winner: 'Allies', outcome: 'vitória', cause: 'tempo' });
    Campaign.afterMission(us, 2, 'Nenhum reforço blindado: o Sherman continua no depósito de Newburyport.');
    const store = {};
    store[Campaign.storageKey('Germany')] = Campaign.serialize(de);
    store[Campaign.storageKey('Allies')] = Campaign.serialize(us);
    const backDe = Campaign.deserialize(store[Campaign.storageKey('Germany')]);
    const backUs = Campaign.deserialize(store[Campaign.storageKey('Allies')]);
    assert.equal(backDe.playerSide, 'Germany');
    assert.equal(Campaign.tankOf(backDe).shells, 0);
    assert.equal(Campaign.tankOf(backDe).gunEmpty, true);
    assert.equal(backUs.playerSide, 'Allies');
    assert.equal(Campaign.tankOf(backUs).shells, 6);
    assert.equal(Campaign.unitById(backUs, 'sherman').present, false);
    assert.equal(Campaign.unitById(backUs, 'riley').fatigue, 0.55);
    assert.equal(backUs.history[0].outcome, 'vitória');
    const noteUs = Campaign.persistNote(backUs);
    assert.equal(noteUs.playerSide, 'Allies');
    assert.ok(noteUs.survivors.some(s => s.id === 'riley'));
    assert.ok(!noteUs.survivors.some(s => s.id === 'reinhardt'));
    // a reposição americana não mexe nas granadas do Sherman nem do Elsbeth
    assert.equal(Campaign.tankOf(backUs, 'elsbeth').shells, 6);
});

test('estado antigo (versão 1, sem lado) continua legível como Alemanha', () => {
    const s = Campaign.initialState();
    s.version = 1; delete s.playerSide; delete s.history;
    const back = Campaign.deserialize(JSON.stringify(s));
    assert.equal(back.playerSide, 'Germany');
    assert.deepEqual(back.history, []);
});

test('relógio: 15 minutos numa constante, contagem regressiva e formato mm:ss', () => {
    assert.equal(Campaign.BATTLE_SECONDS, 15 * 60);
    assert.equal(Campaign.timeLeft(0), 900);
    assert.equal(Campaign.timeLeft(899.2), 0.7999999999999545);
    assert.equal(Campaign.timeLeft(1000), 0);
    assert.equal(Campaign.formatClock(900), '15:00');
    assert.equal(Campaign.formatClock(Campaign.timeLeft(0.4)), '15:00');
    assert.equal(Campaign.formatClock(Campaign.timeLeft(61)), '13:59');
    assert.equal(Campaign.formatClock(0), '00:00');
});

test('fim do tempo decide pelo controle dos objetivos', () => {
    const obj = (a, b) => [{ owner: a }, { owner: b }];
    assert.equal(Campaign.resolveTimeout(obj('Germany', 'Germany')).winner, 'Germany');
    assert.equal(Campaign.resolveTimeout(obj('Allies', 'Allies')).winner, 'Allies');
    assert.equal(Campaign.resolveTimeout(obj('Germany', 'Allies')).winner, 'draw');
    assert.equal(Campaign.outcomeFor('Allies', 'Allies'), 'vitória');
    assert.equal(Campaign.outcomeFor('Germany', 'Allies'), 'derrota');
    assert.equal(Campaign.outcomeFor('Germany', 'draw'), 'empate');
});

test('crewOf: uma linha por soldado, com arma e munição AP; no tanque, as granadas exatas', () => {
    const s = Campaign.initialState('Allies');
    const riley = Campaign.unitById(s, 'riley');
    const rows = Campaign.crewOf(riley);
    assert.equal(rows.length, 6);
    assert.equal(rows[0].name, 'Tom Riley');
    assert.ok(rows.every(r => r.alive && r.health === 'Saudável'));
    assert.ok(rows.some(r => r.weapon === 'Garand'));
    riley.health = 40; riley.ammo = 50;
    const hurt = Campaign.crewOf(riley);
    assert.ok(hurt.filter(r => !r.alive).length >= 3);
    assert.equal(hurt.find(r => r.weapon === 'Garand').ammo, 32); // 64 de base × 50%
    const tank = Campaign.unitById(Campaign.initialState(), 'elsbeth');
    Campaign.fireCannon(tank); Campaign.fireCannon(tank);
    const crew = Campaign.crewOf(tank);
    assert.equal(crew[0].ammo, 4);
    assert.equal(crew[0].weapon, 'KwK 40 L/48');
});

test('teamStatus no estilo CC1', () => {
    const u = Campaign.makeUnit(Campaign.AMERICAN_ROSTER[0]);
    u.present = true; u.order = 'idle';
    assert.equal(Campaign.teamStatus(u).label, 'Aguardando');
    u.dest = { x: 1, y: 1 }; u.order = 'move';
    assert.equal(Campaign.teamStatus(u).label, 'Reposicionando');
    u.dest = null; u.suppression = 50;
    assert.equal(Campaign.teamStatus(u).label, 'Suprimida');
    u.surrendered = true;
    assert.equal(Campaign.teamStatus(u).tone, 'red');
});

test('fuzis quase não ferem um tanque', () => {
    const tank = Campaign.makeUnit(Campaign.GERMAN_ROSTER[0]);
    const rifle = Campaign.makeUnit(Campaign.AMERICAN_ROSTER[0]);
    const man = Campaign.makeUnit(Campaign.GERMAN_ROSTER[1]);
    assert.ok(Campaign.shotDamage(rifle, tank) < Campaign.shotDamage(rifle, man) * 0.1);
});

test('briefings dos dois lados: época, chefes nomeados, 15 minutos', () => {
    const de = Briefings.MISSION1.Germany.html, us = Briefings.MISSION1.Allies.html;
    for (const n of ['Berger', 'Reinhardt', 'Voigt', 'Krüger', 'Stein', 'Elsbeth', 'seis']) assert.ok(de.includes(n), n);
    for (const n of ['Riley', 'Pavone', 'Miller', 'Chase', 'Sherman']) assert.ok(us.includes(n), n);
    assert.ok(de.includes('15 minutos') && us.includes('15 minutos'));
    assert.ok(de.includes('Desembarcamos'));
    assert.ok(Briefings.SIDES.Germany && Briefings.SIDES.Allies);
});

test('interface em português do Brasil: nenhuma grafia europeia nos textos', () => {
    const root = path.join(__dirname, '..');
    const files = ['templates/index.html', 'static/js/game-rt.js', 'static/js/briefings.js', 'static/js/cc1-art.js', 'static/js/campaign.js'];
    const forms = Briefings.PT_PT_FORMS;
    files.forEach(f => {
        let txt = fs.readFileSync(path.join(root, f), 'utf8');
        if (f.endsWith('briefings.js')) txt = txt.slice(0, txt.indexOf('PT_PT_FORMS'));
        forms.forEach(w => assert.ok(!txt.includes(w), `${f} contém «${w}»`));
    });
});

test('mapa: bosquetes bloqueiam a visão e o tanque, sem tocar objetivos nem posições iniciais', () => {
    const map = new SalisburyMap(40, 24, 48);
    const trees = [];
    map.terrain.forEach((row, y) => row.forEach((t, x) => { if (t === 'trees') trees.push({ x, y }); }));
    assert.ok(trees.length > 20, 'deve haver bosquetes');
    const tree = trees[0];
    assert.equal(map.passable({ type: 'tank' }, tree.x, tree.y), false);
    assert.equal(map.passable({ type: 'rifle' }, tree.x, tree.y), true);
    assert.equal(Campaign.blocksLos('trees'), true);
    map.objectives.forEach(o => assert.notEqual(map.terrain[o.y][o.x], 'trees'));
    [[29, 12], [28, 10], [28, 14], [27, 12], [9, 9], [23, 12], [9, 15]].forEach(([x, y]) => assert.notEqual(map.terrain[y][x], 'trees'));
    // o corredor do Panzer até a Broadway continua livre
    for (let x = 21; x <= 29; x++) assert.equal(map.passable({ type: 'tank' }, x, 12), true, 'x=' + x);
});
