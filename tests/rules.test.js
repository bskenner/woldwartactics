// Testes das regras puras. Rodar com: node --test tests/
const test = require('node:test');
const assert = require('node:assert/strict');
const Rules = require('../static/js/rules.js');
const { Unit } = require('../static/js/units.js');
const { GameMap } = require('../static/js/map.js');

function makeMap(width = 40, height = 30, fill = 'ground') {
    return {
        width,
        height,
        terrain: Array.from({ length: height }, () => Array(width).fill(fill)),
        flags: []
    };
}

// Unidade com atributos aleatórios neutralizados para os testes serem determinísticos.
function makeUnit(type, x, y, side) {
    const u = new Unit(type, x, y, side);
    u.experience = 0;
    u.leadership = 0;
    u.isVeteran = false;
    return u;
}

const flagsOf = (...owners) => owners.map((owner, i) => ({ x: i, y: 0, owner }));
const unitsOf = (allies, germany) => [
    ...Array.from({ length: allies }, (_, i) => makeUnit('soldier', 1, i, 'Allies')),
    ...Array.from({ length: germany }, (_, i) => makeUnit('soldier', 38, i, 'Germany'))
];

// --- Zona e posicionamento ---------------------------------------------------

test('zonas de posicionamento: aliados à esquerda, Alemanha à direita', () => {
    assert.equal(Rules.isInDeployZone('Allies', 19, 40), true);
    assert.equal(Rules.isInDeployZone('Allies', 20, 40), false);
    assert.equal(Rules.isInDeployZone('Germany', 20, 40), true);
    assert.equal(Rules.isInDeployZone('Germany', 19, 40), false);
});

test('deployCheck: aceita tile livre na própria zona', () => {
    const map = makeMap();
    const u = makeUnit('soldier', 1, 3, 'Allies');
    assert.equal(Rules.deployCheck(u, 10, 10, map, [u]).ok, true);
});

test('deployCheck: recusa fora da zona, fora do mapa, rio, casa p/ artilharia, bandeira e tile ocupado', () => {
    const map = makeMap();
    map.terrain[5][5] = 'river';
    map.terrain[6][6] = 'house';
    map.flags.push({ x: 2, y: 2, owner: null });
    const soldier = makeUnit('soldier', 1, 3, 'Allies');
    const gun = makeUnit('artillery', 1, 4, 'Allies');
    const other = makeUnit('soldier', 8, 8, 'Allies');
    const units = [soldier, gun, other];

    assert.equal(Rules.deployCheck(soldier, 25, 5, map, units).ok, false, 'zona inimiga');
    assert.equal(Rules.deployCheck(soldier, -1, 5, map, units).ok, false, 'fora do mapa');
    assert.equal(Rules.deployCheck(soldier, 5, 5, map, units).ok, false, 'rio');
    assert.equal(Rules.deployCheck(gun, 6, 6, map, units).ok, false, 'artilharia em casa');
    assert.equal(Rules.deployCheck(soldier, 6, 6, map, units).ok, true, 'infantaria em casa é permitida');
    assert.equal(Rules.deployCheck(soldier, 2, 2, map, units).ok, false, 'bandeira');
    assert.equal(Rules.deployCheck(soldier, 8, 8, map, units).ok, false, 'ocupado');
});

// --- Ocupação ---------------------------------------------------------------

test('moveCheck bloqueia tile ocupado, mas libera o tile vazio ao lado', () => {
    const map = makeMap();
    const a = makeUnit('soldier', 5, 5, 'Allies');
    const b = makeUnit('soldier', 6, 5, 'Allies');
    const enemy = makeUnit('soldier', 5, 6, 'Germany');
    const units = [a, b, enemy];

    const blockedAlly = a.moveCheck(6, 5, map, units);
    assert.equal(blockedAlly.ok, false);
    assert.match(blockedAlly.reason, /ocupada/);
    assert.equal(a.moveCheck(5, 6, map, units).ok, false, 'inimigo também ocupa o tile');
    assert.equal(a.moveCheck(5, 4, map, units).ok, true);
    assert.equal(a.canMove(6, 5, map, units), false);
});

test('moveCheck: rio, casa para artilharia, fora do mapa, mesma posição e alcance', () => {
    const map = makeMap();
    map.terrain[5][6] = 'river';
    map.terrain[5][4] = 'house';
    const soldier = makeUnit('soldier', 5, 5, 'Allies');
    const gun = makeUnit('artillery', 5, 5, 'Allies');

    assert.equal(soldier.moveCheck(6, 5, map).ok, false, 'rio');
    assert.equal(gun.moveCheck(4, 5, map).ok, false, 'artilharia em casa');
    assert.equal(soldier.moveCheck(4, 5, map).ok, true, 'infantaria em casa');
    assert.equal(soldier.moveCheck(-1, 5, map).ok, false, 'fora do mapa');
    assert.equal(soldier.moveCheck(5, 5, map).ok, false, 'mesma posição');
    assert.equal(soldier.moveCheck(8, 5, map).ok, true, 'alcance 3');
    assert.equal(soldier.moveCheck(9, 5, map).ok, false, 'alcance 4 > 3');
});

// --- Ocultar ----------------------------------------------------------------

test('coverNearby: própria posição ou vizinhas (inclui diagonal), nunca distante', () => {
    const map = makeMap();
    map.terrain[10][10] = 'tree';
    assert.equal(Rules.coverNearby(map, 10, 10), 'tree', 'em cima');
    assert.equal(Rules.coverNearby(map, 11, 10), 'tree', 'ao lado');
    assert.equal(Rules.coverNearby(map, 11, 11), 'tree', 'diagonal');
    assert.equal(Rules.coverNearby(map, 12, 10), null, 'a 2 tiles não vale');
    assert.equal(Rules.hasCoverNearby(map, 20, 20), false, 'terreno aberto');
});

test('coverNearby aceita árvore, casa, trincheira e cratera; campo/estrada/rio não', () => {
    ['tree', 'house', 'trench', 'crater'].forEach(t => {
        const map = makeMap();
        map.terrain[5][5] = t;
        assert.equal(Rules.hasCoverNearby(map, 5, 5), true, t);
    });
    ['ground', 'field', 'road', 'river'].forEach(t => {
        const map = makeMap(40, 30, t);
        assert.equal(Rules.hasCoverNearby(map, 5, 5), false, t);
    });
});

test('coverNearby respeita os limites do mapa', () => {
    const map = makeMap(10, 10);
    map.terrain[0][1] = 'tree';
    assert.equal(Rules.coverNearby(map, 0, 0), 'tree');
    assert.equal(Rules.hasCoverNearby(map, 9, 9), false);
});

// --- Munição ----------------------------------------------------------------

test('munição chega a 0 sem desperdiçar o último tiro: 10 tiros de 10 e o 11º falha', () => {
    const u = makeUnit('soldier', 0, 0, 'Allies');
    for (let i = 1; i <= 10; i++) assert.equal(u.useAmmo(10), true, `tiro ${i}`);
    assert.equal(u.ammo, 0);
    assert.equal(u.useAmmo(10), false);
    assert.equal(u.ammo, 0);
});

test('attack com exatamente 10 de munição dispara e zera; sem munição não causa dano', () => {
    const shooter = makeUnit('soldier', 0, 0, 'Allies');
    const target = makeUnit('soldier', 1, 0, 'Germany');
    shooter.ammo = 10;

    const last = shooter.attack(target);
    assert.equal(last.fired, true);
    assert.equal(shooter.ammo, 0);
    assert.equal(target.health, 100 - last.damage);

    const healthBefore = target.health;
    const dry = shooter.attack(target);
    assert.equal(dry.fired, false);
    assert.equal(dry.killed, false);
    assert.equal(target.health, healthBefore);
});

test('attack informa abate quando a vida chega a 0', () => {
    const shooter = makeUnit('artillery', 0, 0, 'Allies');
    const target = makeUnit('soldier', 1, 0, 'Germany');
    target.health = 10;
    const result = shooter.attack(target);
    assert.equal(result.fired, true);
    assert.equal(result.killed, true);
});

test('moral no abate usa a vida anterior e permanece finita (não sobe)', () => {
    const shooter = makeUnit('artillery', 0, 0, 'Allies');
    const target = makeUnit('soldier', 1, 0, 'Germany');
    target.health = 10;
    const before = target.morale;
    const result = shooter.attack(target);
    assert.equal(result.killed, true);
    assert.ok(Number.isFinite(target.morale));
    assert.ok(target.morale <= before);
    assert.equal(target.morale, 0);
});

test('liderança alta reduz a perda de moral', () => {
    const low = makeUnit('soldier', 0, 0, 'Allies');
    const high = makeUnit('soldier', 0, 0, 'Allies');
    high.leadership = 1;
    low.updateMorale(30);
    high.updateMorale(30);
    assert.ok(high.morale > low.morale, `${high.morale} > ${low.morale}`);
});

// --- Vitória / fim de jogo -----------------------------------------------------

test('evaluate: sem resultado enquanto não há vitória imediata e o tempo não acabou', () => {
    assert.equal(Rules.evaluate({ flags: flagsOf('Allies', null, 'Germany'), units: unitsOf(5, 5) }), null);
});

test('evaluate: controlar todas as bandeiras vence na hora', () => {
    const r = Rules.evaluate({ flags: flagsOf('Germany', 'Germany', 'Germany'), units: unitsOf(5, 5) });
    assert.equal(r.winner, 'Germany');
    assert.equal(r.reason, 'all-flags');
});

test('evaluate: eliminar o inimigo vence na hora', () => {
    const r = Rules.evaluate({ flags: flagsOf(null, null), units: unitsOf(3, 0) });
    assert.equal(r.winner, 'Allies');
    assert.equal(r.reason, 'annihilation');
});

test('tempo esgotado: vence quem tem mais bandeiras, mesmo com menos unidades', () => {
    const r = Rules.evaluate({
        flags: flagsOf('Germany', 'Germany', 'Allies', null, null),
        units: unitsOf(90, 40),
        timeout: true
    });
    assert.equal(r.winner, 'Germany');
    assert.equal(r.reason, 'flags');
    assert.deepEqual(r.flags, { Allies: 1, Germany: 2 });
});

test('tempo esgotado com bandeiras empatadas: vence quem tem mais unidades', () => {
    const r = Rules.evaluate({
        flags: flagsOf('Allies', 'Germany', null, null, null),
        units: unitsOf(70, 82),
        timeout: true
    });
    assert.equal(r.winner, 'Germany');
    assert.equal(r.reason, 'units');
    assert.deepEqual(r.losses, { Allies: 30, Germany: 18 });
});

test('tempo esgotado sem bandeiras e com unidades iguais: empate', () => {
    const r = Rules.evaluate({ flags: flagsOf(null, null, null), units: unitsOf(100, 100), timeout: true });
    assert.equal(r.winner, null);
    assert.equal(r.reason, 'draw');
});

test('describeResult explica o motivo de cada desfecho', () => {
    const flags = Rules.describeResult(Rules.evaluate({
        flags: flagsOf('Allies', 'Allies', 'Germany', null, null), units: unitsOf(100, 100), timeout: true
    }));
    assert.equal(flags.title, 'Vitória dos Aliados');
    assert.match(flags.reason, /mais bandeiras/);
    assert.match(flags.lines[0], /Aliados 2 × 1 Alemanha/);

    const units = Rules.describeResult(Rules.evaluate({
        flags: flagsOf(null, null), units: unitsOf(60, 80), timeout: true
    }));
    assert.equal(units.title, 'Vitória da Alemanha');
    assert.match(units.reason, /bandeiras empatadas/);
    assert.match(units.reason, /mais unidades/);

    const draw = Rules.describeResult(Rules.evaluate({
        flags: flagsOf(null), units: unitsOf(10, 10), timeout: true
    }));
    assert.equal(draw.title, 'Empate');
    assert.match(draw.reason, /empatadas/);
});

test('formatClock formata mm:ss', () => {
    assert.equal(Rules.formatClock(0), '00:00');
    assert.equal(Rules.formatClock(75), '01:15');
    assert.equal(Rules.formatClock(3599), '59:59');
});

// --- Mapa -----------------------------------------------------------------------

test('GameMap real: 5 bandeiras, nenhuma sobre o rio', () => {
    const map = new GameMap(40, 30, 40);
    assert.equal(map.flags.length, 5);
    map.flags.forEach(f => assert.notEqual(map.terrain[f.y][f.x], 'river', `bandeira ${f.x},${f.y}`));
});
