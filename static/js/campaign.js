// Regras puras da campanha Salisbury 1945 (sem DOM).
// Munição de canhão, moral/rendição, fadiga, persistência, linha de visão.
const Campaign = (() => {
    const STORAGE_KEY = 'wwt-salisbury-campaign';
    const TANK_SHELLS = 6;
    const CANNON_RANGE = 8;
    const INF_RANGE = { rifle: 3, mg: 5, pioneer: 3, tank_mg: 4 };
    const BLOCKS_LOS = new Set(['dune', 'shop', 'cottage', 'brick', 'interior']);

    const MORALE_LABEL = {
        ok: 'Em ordem',
        shaken: 'Abalado',
        pinned: 'Imobilizado',
        panic: 'Em pânico',
        surrendered: 'Rendido'
    };

    const GERMAN_ROSTER = [
        { id: 'elsbeth', leader: 'Friedrich Berger', rank: 'Leutnant', origin: '8. Kompanie, PzRgt',
          type: 'tank', side: 'Germany', name: 'Elsbeth', exp: 0.78, fatigue: 0.35, present: true },
        { id: 'reinhardt', leader: 'Klaus Reinhardt', rank: 'Feldwebel', origin: '3. Kompanie, PzGren',
          type: 'rifle', side: 'Germany', exp: 0.72, fatigue: 0.40, present: true },
        { id: 'voigt', leader: 'Hans Voigt', rank: 'Unteroffizier', origin: '7. Kompanie, Grenadier',
          type: 'mg', side: 'Germany', exp: 0.70, fatigue: 0.38, present: true },
        { id: 'kruger', leader: 'Walter Krüger', rank: 'Obergefreiter', origin: '2. Kompanie, Pionier',
          type: 'pioneer', side: 'Germany', exp: 0.65, fatigue: 0.45, present: true },
        { id: 'stein', leader: 'Otto Stein', rank: 'Unteroffizier', origin: '5. Kompanie, Infanterie',
          type: 'rifle', side: 'Germany', exp: 0.60, fatigue: 0.42, present: false }
    ];

    const AMERICAN_ROSTER = [
        { id: 'riley', leader: 'Thomas Riley', rank: 'Sergeant', origin: 'Massachusetts State Guard',
          type: 'rifle', side: 'Allies', exp: 0.22, fatigue: 0.10, present: true },
        { id: 'pavone', leader: 'Edward Pavone', rank: 'Corporal', origin: 'Guardas da Broadway',
          type: 'rifle', side: 'Allies', exp: 0.18, fatigue: 0.12, present: true },
        { id: 'miller', leader: 'Frank Miller', rank: 'Staff Sergeant', origin: 'Veterano em recuperação',
          type: 'mg', side: 'Allies', exp: 0.68, fatigue: 0.30, present: true },
        { id: 'chase', leader: 'William Chase', rank: 'Sergeant', origin: 'Veterano em recuperação',
          type: 'rifle', side: 'Allies', exp: 0.62, fatigue: 0.33, present: false }
    ];

    function makeUnit(spec) {
        const isTank = spec.type === 'tank';
        return {
            id: spec.id,
            leader: spec.leader,
            rank: spec.rank,
            origin: spec.origin,
            type: spec.type,
            side: spec.side,
            name: spec.name || spec.leader,
            exp: spec.exp,
            fatigue: spec.fatigue,
            present: !!spec.present,
            alive: true,
            surrendered: false,
            lost: false,
            health: 100,
            morale: 100,
            ammo: isTank ? 40 : 100,
            shells: isTank ? TANK_SHELLS : 0,
            gunEmpty: false,
            suppression: 0,
            x: 0,
            y: 0,
            facing: spec.side === 'Germany' ? 0 : Math.PI,
            order: 'defend',
            dest: null,
            cooldown: 0,
            inside: false
        };
    }

    function initialState() {
        return {
            version: 1,
            nextMission: 1,
            secondTankFate: 'unknown',
            shermanArrived: false,
            shermanLost: false,
            resupplyNote: null,
            tanks: [
                { id: 'elsbeth', name: 'Elsbeth', commander: 'Friedrich Berger', shells: TANK_SHELLS, lost: false, gunEmpty: false }
            ],
            units: GERMAN_ROSTER.concat(AMERICAN_ROSTER).map(makeUnit)
        };
    }

    function tankOf(state, id) {
        return (state.tanks || []).find(t => t.id === (id || 'elsbeth'));
    }

    function unitById(state, id) {
        return (state.units || []).find(u => u.id === id);
    }

    function fireCannon(tankOrUnit) {
        const shells = tankOrUnit.shells == null ? 0 : tankOrUnit.shells;
        if (shells <= 0 || tankOrUnit.gunEmpty || tankOrUnit.lost) {
            tankOrUnit.shells = 0;
            tankOrUnit.gunEmpty = true;
            return { fired: false, empty: true, shells: 0 };
        }
        tankOrUnit.shells = shells - 1;
        tankOrUnit.gunEmpty = tankOrUnit.shells <= 0;
        if (tankOrUnit.shells < 0) tankOrUnit.shells = 0;
        return { fired: true, empty: tankOrUnit.gunEmpty, shells: tankOrUnit.shells };
    }

    function syncTankShells(state) {
        const t = tankOf(state);
        const u = unitById(state, 'elsbeth');
        if (t && u) {
            t.shells = u.shells;
            t.gunEmpty = !!u.gunEmpty;
            t.lost = !u.alive || !!u.lost;
        }
        return t;
    }

    function moraleState(unit) {
        if (!unit || !unit.alive) return 'surrendered';
        if (unit.surrendered) return 'surrendered';
        if (unit.morale <= 15) return 'panic';
        if (unit.morale <= 30 || unit.suppression >= 70) return 'pinned';
        if (unit.morale <= 55 || unit.suppression >= 40) return 'shaken';
        return 'ok';
    }

    function moraleLabel(unit) {
        return MORALE_LABEL[moraleState(unit)] || MORALE_LABEL.ok;
    }

    function applyFatigue(unit, running, dtSeconds) {
        const dt = Math.max(0, dtSeconds || 0);
        if (!unit || !unit.alive || unit.surrendered) return unit ? unit.fatigue : 0;
        if (running) unit.fatigue = Math.min(1, unit.fatigue + 0.08 * dt);
        else unit.fatigue = Math.max(0, unit.fatigue - 0.03 * dt);
        return unit.fatigue;
    }

    function applySuppression(unit, amount) {
        unit.suppression = Math.max(0, Math.min(100, (unit.suppression || 0) + amount));
    }

    function decaySuppression(unit, dtSeconds) {
        unit.suppression = Math.max(0, (unit.suppression || 0) - 18 * Math.max(0, dtSeconds || 0));
    }

    function applyHit(unit, damage, opts) {
        if (!unit || !unit.alive || unit.surrendered) return { killed: false, surrendered: false };
        const healthBefore = unit.health;
        unit.health = Math.max(0, unit.health - damage);
        const expResist = (unit.exp || 0) * 0.25;
        const fatiguePen = (unit.fatigue || 0) * 0.2;
        const moraleLoss = (damage * 0.7) * (1 - expResist + fatiguePen);
        unit.morale = Math.max(0, unit.morale - moraleLoss);
        applySuppression(unit, 20 + damage * 0.4);
        if (unit.health <= 0) {
            unit.alive = false;
            unit.health = 0;
            if (unit.type === 'tank') unit.lost = true;
            return { killed: true, surrendered: false, healthBefore };
        }
        const nearEnemy = !!(opts && opts.enemyWithin2);
        const surrendered = checkSurrender(unit, { enemyWithin2: nearEnemy });
        return { killed: false, surrendered, healthBefore };
    }

    function checkSurrender(unit, ctx) {
        if (!unit || !unit.alive || unit.surrendered) return !!unit && !!unit.surrendered;
        if (unit.type === 'tank') return false;
        const state = moraleState(unit);
        const heavyLoss = unit.health <= 45;
        const panicked = state === 'panic' || unit.morale <= 10;
        const near = !!(ctx && ctx.enemyWithin2);
        const expHold = (unit.exp || 0) >= 0.6 && unit.morale > 8;
        if (panicked && (near || heavyLoss) && !expHold) {
            unit.surrendered = true;
            unit.order = 'defend';
            unit.dest = null;
            return true;
        }
        if (unit.morale <= 5 && heavyLoss) {
            unit.surrendered = true;
            unit.order = 'defend';
            unit.dest = null;
            return true;
        }
        return false;
    }

    function manhattan(a, b) {
        return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
    }

    function inBounds(map, x, y) {
        return x >= 0 && y >= 0 && x < map.width && y < map.height;
    }

    function terrainAt(map, x, y) {
        if (!inBounds(map, x, y)) return null;
        return map.terrain[y][x];
    }

    function blocksLos(terrain) {
        return BLOCKS_LOS.has(terrain);
    }

    function hasLos(map, x0, y0, x1, y1) {
        if (!inBounds(map, x0, y0) || !inBounds(map, x1, y1)) return false;
        let x = x0, y = y0;
        const dx = Math.abs(x1 - x0), dy = Math.abs(y1 - y0);
        const sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
        let err = dx - dy;
        const startT = terrainAt(map, x0, y0);
        const endT = terrainAt(map, x1, y1);
        const sameBuilding = (startT === 'interior' || startT === 'shop' || startT === 'cottage' || startT === 'brick')
            && startT === endT && dx + dy <= 2;
        while (x !== x1 || y !== y1) {
            const e2 = 2 * err;
            if (e2 > -dy) { err -= dy; x += sx; }
            if (e2 < dx) { err += dx; y += sy; }
            if (x === x1 && y === y1) break;
            const t = terrainAt(map, x, y);
            if (blocksLos(t) && !sameBuilding) return false;
        }
        return true;
    }

    function rangeOf(unit) {
        if (unit.type === 'tank') return CANNON_RANGE;
        if (unit.type === 'mg') return INF_RANGE.mg;
        if (unit.type === 'pioneer') return INF_RANGE.pioneer;
        return INF_RANGE.rifle;
    }

    function canShoot(map, shooter, target) {
        if (!shooter || !target || !shooter.alive || !target.alive) return { ok: false, reason: 'Alvo inválido.' };
        if (shooter.surrendered || target.surrendered) return { ok: false, reason: 'Fora de combate.' };
        const look = moraleState(shooter);
        if (look === 'panic' || look === 'surrendered') return { ok: false, reason: 'A esquadra não obedece.' };
        const dist = manhattan(shooter, target);
        if (dist > rangeOf(shooter)) return { ok: false, reason: 'Fora de alcance.' };
        if (map && !hasLos(map, shooter.x, shooter.y, target.x, target.y)) {
            return { ok: false, reason: 'Sem linha de visão.' };
        }
        if (shooter.type === 'tank') {
            if (shooter.shells <= 0 || shooter.gunEmpty) {
                return { ok: false, reason: 'Canhão vazio.', empty: true };
            }
        } else if ((shooter.ammo || 0) <= 0) {
            return { ok: false, reason: 'Sem munição.' };
        }
        return { ok: true, dist };
    }

    function shotDamage(shooter, target, los) {
        if (shooter.type === 'tank') {
            const cover = target.inside || target.order === 'hide' || target.order === 'defend' ? 0.55 : 1;
            return 18 * cover * (0.85 + shooter.exp * 0.3);
        }
        let dmg = shooter.type === 'mg' ? 18 : 14;
        dmg *= 0.7 + shooter.exp * 0.5;
        const look = moraleState(shooter);
        if (look === 'shaken') dmg *= 0.75;
        if (look === 'pinned') dmg *= 0.5;
        if (target.order === 'hide' || target.inside) dmg *= 0.6;
        if (target.order === 'defend') dmg *= 0.75;
        dmg *= 1 - (target.exp || 0) * 0.15;
        return dmg;
    }

    function moveSpeed(unit) {
        const look = moraleState(unit);
        if (look === 'surrendered' || !unit.alive) return 0;
        if (look === 'pinned') return unit.order === 'retreat' ? 0.6 : 0;
        if (look === 'panic') return 1.1;
        let spd = unit.type === 'tank' ? 1.6 : 2.2;
        if (unit.order === 'run') spd *= 1.55;
        if (unit.order === 'retreat') spd *= 1.25;
        if (unit.order === 'hide') spd *= 0.7;
        spd *= 1 - (unit.fatigue || 0) * 0.4;
        if (look === 'shaken') spd *= 0.85;
        return Math.max(0.4, spd);
    }

    function serialize(state) {
        const copy = JSON.parse(JSON.stringify(state));
        return JSON.stringify(copy);
    }

    function deserialize(raw) {
        if (!raw) return null;
        const data = typeof raw === 'string' ? JSON.parse(raw) : raw;
        if (!data || data.version !== 1 || !Array.isArray(data.units)) return null;
        return data;
    }

    function persistNote(state) {
        const tank = tankOf(state);
        const germans = state.units.filter(u => u.side === 'Germany');
        const alive = germans.filter(u => u.alive && !u.surrendered);
        const surrendered = germans.filter(u => u.surrendered);
        const dead = germans.filter(u => !u.alive);
        return {
            nextMission: state.nextMission,
            shells: tank ? tank.shells : 0,
            gunEmpty: !!(tank && tank.gunEmpty),
            tankLost: !!(tank && tank.lost),
            resupplyNote: state.resupplyNote,
            secondTankFate: state.secondTankFate,
            survivors: alive.map(u => ({ id: u.id, leader: u.leader, fatigue: u.fatigue, morale: u.morale, health: u.health })),
            surrendered: surrendered.map(u => ({ id: u.id, leader: u.leader })),
            fallen: dead.map(u => ({ id: u.id, leader: u.leader }))
        };
    }

    function afterMission(state, nextMission, resupplyNote) {
        state.nextMission = nextMission;
        state.resupplyNote = resupplyNote == null ? null : resupplyNote;
        if (resupplyNote && /projéteis|granadas|canhão/i.test(resupplyNote)) {
            const m = resupplyNote.match(/(\d+)/);
            const add = m ? parseInt(m[1], 10) : 0;
            if (add > 0) {
                const t = tankOf(state);
                const u = unitById(state, 'elsbeth');
                if (t && !t.lost) {
                    t.shells = Math.min(TANK_SHELLS, (t.shells || 0) + add);
                    t.gunEmpty = t.shells <= 0;
                }
                if (u && !u.lost) {
                    u.shells = Math.min(TANK_SHELLS, (u.shells || 0) + add);
                    u.gunEmpty = u.shells <= 0;
                }
            }
        }
        syncTankShells(state);
        return state;
    }

    return {
        STORAGE_KEY, TANK_SHELLS, CANNON_RANGE, MORALE_LABEL,
        GERMAN_ROSTER, AMERICAN_ROSTER,
        initialState, makeUnit, tankOf, unitById,
        fireCannon, syncTankShells,
        moraleState, moraleLabel, applyFatigue, applySuppression, decaySuppression,
        applyHit, checkSurrender, manhattan, inBounds, terrainAt, blocksLos, hasLos,
        rangeOf, canShoot, shotDamage, moveSpeed,
        serialize, deserialize, persistNote, afterMission
    };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = Campaign;
