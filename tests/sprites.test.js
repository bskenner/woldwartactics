const { test } = require('node:test');
const assert = require('node:assert/strict');
const { GameMap } = require('../static/js/map.js');
const Sprites = require('../static/js/sprites.js');
const { Unit } = require('../static/js/units.js');

test('planDecor não altera a grelha de terreno nem as bandeiras', () => {
    const map = new GameMap(40, 30, 16);
    const before = JSON.stringify(map.terrain);
    const flags = JSON.stringify(map.flags);
    const decor = Sprites.planDecor(map);
    assert.equal(JSON.stringify(map.terrain), before);
    assert.equal(JSON.stringify(map.flags), flags);
    assert.ok(decor.wires.length > 0, 'deve haver arame no no-man\'s-land');
    assert.ok(decor.walls.length > 0, 'deve haver muros junto às casas');
    assert.ok(decor.hedges.length > 0, 'deve haver sebes nas orlas');
});

test('prerender no Node (sem document) devolve null e o mapa continua válido', () => {
    const map = new GameMap(40, 30, 16);
    assert.equal(typeof document, 'undefined');
    assert.equal(Sprites.prerender(map), null);
    assert.equal(map.flags.length, 5);
    assert.ok(map.terrain.some(row => row.includes('river')));
});

test('moraleLook e teamStatus só leem o estado existente', () => {
    const u = new Unit('soldier', 2, 2, 'Allies');
    assert.equal(Sprites.moraleLook(u), 'healthy');
    assert.equal(Sprites.teamStatus(u).label, 'Em posição');
    u.morale = 40;
    assert.equal(Sprites.moraleLook(u), 'suppressed');
    assert.equal(Sprites.teamStatus(u).label, 'Suprimida');
    u.morale = 20;
    assert.equal(Sprites.moraleLook(u), 'panicked');
    assert.equal(Sprites.teamStatus(u).label, 'Em pânico');
    assert.equal(u.health, 100);
});

test('soldierSheet gera figuras de sabor visual sem mudar atributos', () => {
    const u = new Unit('soldier', 3, 4, 'Allies');
    const before = { health: u.health, morale: u.morale, ammo: u.ammo, squadSize: u.squadSize };
    const rows = Sprites.soldierSheet(u);
    assert.equal(rows.length, 6);
    assert.ok(rows[0].name);
    assert.ok(rows[0].role);
    assert.equal(u.health, before.health);
    assert.equal(u.morale, before.morale);
    assert.equal(u.ammo, before.ammo);
    assert.equal(u.squadSize, before.squadSize);
});

test('figureCount e facingToDir são estáveis', () => {
    assert.equal(Sprites.figureCount('soldier'), 6);
    assert.equal(Sprites.figureCount('machinegun'), 3);
    assert.equal(Sprites.figureCount('artillery'), 4);
    assert.equal(Sprites.facingToDir(0), 0);
    assert.equal(Sprites.facingToDir(Math.PI), 4);
});
