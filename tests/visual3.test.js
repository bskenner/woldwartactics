const test = require('node:test');
const assert = require('node:assert');
global.Campaign = require('../static/js/campaign.js');
const Campaign = global.Campaign;
const CC1Art = require('../static/js/cc1-art.js');

function unitById(state, id) { return state.units.find(u => u.id === id); }

test('poder de fogo: MG e Panzerfaust contam; tanque sem projéteis perde força antitanque', () => {
    const st = Campaign.initialState('Germany');
    const tank = st.units.find(u => u.type === 'tank' && u.side === 'Germany');
    const full = Campaign.firepower(tank);
    assert.ok(full.at >= 90 && full.ap > 0, JSON.stringify(full));
    tank.shells = 0;
    assert.ok(Campaign.firepower(tank).at < 10);
    const inf = st.units.filter(u => u.side === 'Germany' && u.type !== 'tank');
    inf.forEach(u => { const fp = Campaign.firepower(u); assert.ok(fp.ap > 0 && fp.ap <= 100); });
    assert.ok(inf.some(u => Campaign.firepower(u).at > 0), 'algum grupo com arma antitanque');
    const dead = Object.assign({}, inf[0], { alive: false });
    assert.deepStrictEqual(Campaign.firepower(dead), { ap: 0, at: 0 });
});

test('ficha: posto Líder/Soldado e fôlego Descansado/Cansado/Exausto', () => {
    const st = Campaign.initialState('Allies');
    const u = st.units.find(x => x.side === 'Allies' && x.type !== 'tank' && x.present);
    let rows = Campaign.crewOf(u);
    assert.strictEqual(rows[0].rank, 'Líder');
    assert.ok(rows.slice(1).every(r => r.rank === 'Soldado'));
    assert.strictEqual(rows[0].stamina, 'Descansado');
    u.fatigue = 0.5; assert.strictEqual(Campaign.crewOf(u)[0].stamina, 'Cansado');
    u.fatigue = 0.9; assert.strictEqual(Campaign.crewOf(u)[0].stamina, 'Exausto');
});

test('estado do grupo: defesa = Cobrindo, imobilizado em vermelho', () => {
    const st = Campaign.initialState('Allies');
    const u = st.units.find(x => x.side === 'Allies' && x.type !== 'tank' && x.present);
    u.order = 'defend'; u.dest = null;
    assert.strictEqual(Campaign.teamStatus(u).label, 'Cobrindo');
    u.morale = 20;
    const s = Campaign.teamStatus(u);
    if (Campaign.moraleState(u) === 'pinned') assert.strictEqual(s.tone, 'red');
});

test('soldados espalhados numa linha solta, sem se sobrepor', () => {
    const offs = CC1Art.manOffsets({ id: 'riley' }, 6);
    assert.strictEqual(offs.length, 6);
    const along = offs.map(o => o.along).sort((a, b) => a - b);
    assert.ok(along[5] - along[0] > 30, 'frente larga');
    for (let i = 1; i < 6; i++) {
        const close = offs.some((o, j) => j !== i && Math.hypot(o.along - offs[i].along, o.depth - offs[i].depth) < 4);
        assert.ok(!close, 'dois homens no mesmo lugar');
    }
});

test('terreno: campos de feno no lado de terra, nunca na praia', () => {
    const ts = 40;
    assert.ok(CC1Art.FIELDS.length >= 5);
    CC1Art.FIELDS.forEach(f => {
        assert.ok(f.cx + f.rx < 23, 'campo invade o calçadão/praia');
        assert.ok(CC1Art.fieldAt(f.cx * ts, f.cy * ts, ts) >= 0, 'centro do campo');
    });
    assert.strictEqual(CC1Art.fieldAt(30 * ts, 10 * ts, ts), -1);
    assert.strictEqual(typeof CC1Art.stampCrater, 'function');
    assert.strictEqual(typeof CC1Art.drawSmoke, 'function');
});
