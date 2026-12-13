const { test } = require('node:test');
const assert = require('node:assert/strict');
const Campaign = require('../static/js/campaign.js');

test('ordens: rendido, pânico, canhão vazio e sem munição ficam indisponíveis', () => {
    const st = Campaign.initialState('Germany');
    const tank = st.units.find(u => u.id === 'elsbeth');
    const rif = st.units.find(u => u.id === 'reinhardt');
    const pio = st.units.find(u => u.id === 'kruger');
    assert.equal(pio.smoke, 1);
    assert.equal(Campaign.hasSmoke(pio), true);
    assert.equal(Campaign.hasSmoke(rif), false);
    assert.equal(Campaign.orderAvailability(pio, null, 'smoke').ok, true);
    assert.equal(Campaign.orderAvailability(rif, null, 'smoke').ok, false);
    assert.match(Campaign.orderAvailability(rif, null, 'smoke').reason, /fumaça/);

    tank.shells = 0; tank.gunEmpty = true;
    const empty = Campaign.orderAvailability(tank, null, 'shoot');
    assert.equal(empty.ok, false);
    assert.equal(empty.empty, true);
    assert.match(empty.reason, /Canhão vazio/);

    rif.ammo = 0;
    assert.match(Campaign.orderAvailability(rif, null, 'shoot').reason, /munição/);
    rif.ammo = 40;
    rif.surrendered = true;
    const surr = Campaign.orderAvailability(rif, null, 'move');
    assert.equal(surr.ok, false);
    assert.match(surr.reason, /rendeu/);
    rif.surrendered = false;
    rif.morale = 10;
    assert.equal(Campaign.moraleState(rif), 'panic');
    assert.match(Campaign.orderAvailability(rif, null, 'move').reason, /não obedece/);
    assert.match(Campaign.canShoot(null, rif, tank).reason, /grupo não obedece/);
    assert.ok(!/esquadra/.test(Campaign.canShoot(null, rif, tank).reason));
});

test('frases de confirmação em pt-BR e rótulos do menu', () => {
    assert.equal(Campaign.ORDER_VOICE.move, 'Entendido, movendo!');
    assert.equal(Campaign.ORDER_VOICE.run, 'Entendido, correndo!');
    assert.equal(Campaign.ORDER_VOICE.defend, 'Entendido, cobrindo!');
    assert.equal(Campaign.ORDER_LABELS.shoot, 'Atirar');
    assert.equal(Campaign.ORDER_LABELS.sneak, 'Mover com cuidado');
    assert.equal(Campaign.ORDER_VOICE.sneak, 'Entendido, avançando com cuidado!');
    assert.equal(Campaign.ORDER_LABELS.smoke, 'Fumaça');
    assert.equal(Campaign.ORDER_LABELS.cancel, 'Cancelar ordem');
    const forms = ['acção', 'esquadra', 'seleccion', 'contacto'];
    const blob = JSON.stringify(Campaign.ORDER_VOICE) + JSON.stringify(Campaign.ORDER_LABELS);
    forms.forEach(w => assert.ok(!blob.includes(w), w));
});

test('canhão reequilibrado: 6 granadas não eliminam um grupo coberto sozinhas', () => {
    const st = Campaign.initialState('Germany');
    const tank = st.units.find(u => u.id === 'elsbeth');
    const us = Campaign.initialState('Allies').units.find(u => u.id === 'riley');
    us.order = 'defend';
    us.inside = true;
    tank.exp = 0.5;
    const dmg = Campaign.shotDamage(tank, us);
    assert.ok(dmg > 4 && dmg < 12, 'dano coberto: ' + dmg);
    assert.ok(dmg * 6 < us.health, '6 granadas em cobertura não matam sozinhas: ' + (dmg * 6));
    const open = Object.assign({}, us, { order: 'move', inside: false });
    const raw = Campaign.shotDamage(tank, open);
    assert.ok(raw > dmg, 'campo aberto dói mais');
    assert.ok(raw < 18, 'não volta ao valor antigo de 18: ' + raw);
});

test('fumaça no meio do caminho bloqueia a linha de visão', () => {
    const map = { width: 10, height: 4, terrain: Array.from({ length: 4 }, () => Array(10).fill('lot')), smokes: [], smokeNow: 0 };
    assert.equal(Campaign.hasLos(map, 0, 1, 8, 1), true);
    map.smokes = [{ x: 4, y: 1, until: 20 }];
    map.smokeNow = 5;
    assert.equal(Campaign.hasLos(map, 0, 1, 8, 1), false);
    map.smokeNow = 21;
    assert.equal(Campaign.hasLos(map, 0, 1, 8, 1), true);
});
