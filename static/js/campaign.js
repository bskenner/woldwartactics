// Regras puras da campanha Salisbury 1945 (sem DOM).
// Munição de canhão, moral/rendição, fadiga, persistência, linha de visão.
const Campaign = (() => {
    // Cada lado tem a sua própria campanha gravada.
    const STORAGE_KEYS = { Germany: 'wwt-salisbury-campaign-de', Allies: 'wwt-salisbury-campaign-us' };
    const STORAGE_KEY = STORAGE_KEYS.Germany; // compatibilidade
    const TANK_SHELLS = 6;
    // Duração de cada batalha, em segundos de jogo (tempo real 1:1).
    const BATTLE_SECONDS = 15 * 60;
    const SHERMAN_MISSION = 6;
    const SIDE_INFO = {
        Germany: { label: 'Kampfgruppe Berger', short: 'Alemanha', tankId: 'elsbeth', tankName: 'Elsbeth' },
        Allies: { label: 'Defesa de Salisbury', short: 'EUA', tankId: 'sherman', tankName: 'Sherman' }
    };
    const CANNON_RANGE = 8;
    const INF_RANGE = { rifle: 3, mg: 5, pioneer: 3, tank_mg: 4 };
    const BLOCKS_LOS = new Set(['dune', 'shop', 'cottage', 'brick', 'interior', 'trees']);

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
        { id: 'pavone', leader: 'Edward Pavone', rank: 'Corporal', origin: 'Guarda Estadual, pelotão da Broadway',
          type: 'rifle', side: 'Allies', exp: 0.18, fatigue: 0.12, present: true },
        { id: 'miller', leader: 'Frank Miller', rank: 'Staff Sergeant', origin: 'Veterano em recuperação',
          type: 'mg', side: 'Allies', exp: 0.68, fatigue: 0.30, present: true },
        { id: 'chase', leader: 'William Chase', rank: 'Sergeant', origin: 'Veterano em recuperação',
          type: 'rifle', side: 'Allies', exp: 0.62, fatigue: 0.33, present: false },
        // O único Sherman da campanha: só entra na missão 6, com 6 granadas.
        { id: 'sherman', leader: 'Raymond Doucette', rank: 'Sergeant', origin: 'Depósito de Newburyport (M4A3)',
          type: 'tank', side: 'Allies', name: 'Sherman', exp: 0.45, fatigue: 0.15, present: false,
          arrivesMission: SHERMAN_MISSION }
    ];

    // Soldados de cada grupo (nome, função, arma, munição AP de base).
    const WEAPON_AMMO = {
        'Kar98k': 45, 'MP 40': 192, 'StG 44': 180, 'MG 42': 300, 'Panzerfaust': 1, 'Carga': 3,
        'M1917 Enfield': 50, 'Garand': 64, 'Carabina M1': 75, 'BAR': 200, 'Thompson': 150, 'Springfield': 50,
        'MG 34': 150, '.30 cal coax': 300
    };
    const CREWS = {
        elsbeth: [['Friedrich Berger', 'Comandante', 'KwK 40 L/48', 'cannon'], ['Paul Lenz', 'Atirador', 'KwK 40 L/48', 'cannon'],
            ['Erich Haas', 'Municiador', 'MG 34'], ['Kurt Simon', 'Motorista', '—'], ['Josef Brandt', 'Rádio-operador', 'MG 34']],
        reinhardt: [['Klaus Reinhardt', 'Chefe', 'MP 40'], ['Heinz Albers', 'Fuzileiro', 'Kar98k'], ['Rolf Dietz', 'Fuzileiro', 'Kar98k'],
            ['Georg Faber', 'Fuzileiro', 'StG 44'], ['Willi Gerlach', 'Fuzileiro', 'Kar98k'], ['Max Horn', 'Antitanque', 'Panzerfaust']],
        voigt: [['Hans Voigt', 'Chefe', 'MP 40'], ['Bruno Jansen', 'Atirador', 'MG 42'], ['Emil Kraus', 'Municiador', 'Kar98k'],
            ['Fritz Ott', 'Municiador', 'Kar98k']],
        kruger: [['Walter Krüger', 'Chefe', 'MP 40'], ['Anton Lehner', 'Pioneiro', 'Carga'], ['Ludwig Maier', 'Pioneiro', 'Kar98k'],
            ['Karl Pohl', 'Pioneiro', 'Kar98k'], ['Johann Rist', 'Pioneiro', 'Kar98k']],
        stein: [['Otto Stein', 'Chefe', 'MP 40'], ['Peter Ude', 'Fuzileiro', 'Kar98k'], ['Gustav Wenz', 'Fuzileiro', 'Kar98k'],
            ['Alfred Zeller', 'Fuzileiro', 'Kar98k'], ['Hugo Bach', 'Fuzileiro', 'StG 44']],
        riley: [['Tom Riley', 'Sargento', 'Carabina M1'], ['Stan Kowalski', 'Fuzileiro', 'M1917 Enfield'], ['Jim Doyle', 'Fuzileiro', 'M1917 Enfield'],
            ['Pat Sullivan', 'Fuzileiro', 'Garand'], ['Leo Hebert', 'Fuzileiro', 'M1917 Enfield'], ['Danny Murphy', 'Fuzileiro', 'M1917 Enfield']],
        pavone: [['Eddie Pavone', 'Cabo', 'Carabina M1'], ['Sal Russo', 'Fuzileiro', 'M1917 Enfield'], ['Joe Costa', 'Fuzileiro', 'M1917 Enfield'],
            ['Walt Brennan', 'Fuzileiro', 'Springfield'], ['Hank Dube', 'Fuzileiro', 'M1917 Enfield'], ['Billy Shea', 'Fuzileiro', 'M1917 Enfield']],
        miller: [['Frank Miller', 'Sargento', 'BAR'], ['Gus Lambert', 'Auxiliar BAR', 'Garand'], ['Ray Ouellette', 'Fuzileiro', 'Garand'],
            ['Al Fontaine', 'Fuzileiro', 'Carabina M1']],
        chase: [['Bill Chase', 'Sargento', 'Thompson'], ['Lou Gagnon', 'Fuzileiro', 'Garand'], ['Mike Walsh', 'Fuzileiro', 'Garand'],
            ['Ted Pike', 'Fuzileiro', 'BAR']],
        sherman: [['Raymond Doucette', 'Comandante', '75 mm M3', 'cannon'], ['Earl Nadeau', 'Atirador', '75 mm M3', 'cannon'],
            ['Vic Moreau', 'Municiador', '.30 cal coax'], ['Bud Hale', 'Motorista', '—'], ['Carl Lind', 'Assistente', '.30 cal coax']]
    };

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
            arrivesMission: spec.arrivesMission || null,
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
            inside: false,
            smoke: spec.type === 'pioneer' ? 1 : (spec.smoke || 0)
        };
    }

    function initialState(side) {
        const playerSide = side === 'Allies' ? 'Allies' : 'Germany';
        return {
            version: 2,
            playerSide,
            nextMission: 1,
            history: [],
            secondTankFate: 'unknown',
            shermanArrived: false,
            shermanLost: false,
            resupplyNote: null,
            tanks: [
                { id: 'elsbeth', name: 'Elsbeth', side: 'Germany', commander: 'Friedrich Berger', shells: TANK_SHELLS, lost: false, gunEmpty: false, available: true },
                { id: 'sherman', name: 'Sherman', side: 'Allies', commander: 'Raymond Doucette', shells: TANK_SHELLS, lost: false, gunEmpty: false, available: false }
            ],
            units: GERMAN_ROSTER.concat(AMERICAN_ROSTER).map(makeUnit)
        };
    }

    function sideOf(state) {
        return state && state.playerSide === 'Allies' ? 'Allies' : 'Germany';
    }

    function enemyOf(side) {
        return side === 'Allies' ? 'Germany' : 'Allies';
    }

    function storageKey(side) {
        return STORAGE_KEYS[side === 'Allies' ? 'Allies' : 'Germany'];
    }

    // Sem id: o tanque do lado do jogador (Elsbeth para a Alemanha, Sherman para os EUA).
    function tankOf(state, id) {
        const want = id || SIDE_INFO[sideOf(state)].tankId;
        return (state.tanks || []).find(t => t.id === want);
    }

    function shermanAvailable(state) {
        return (state.nextMission || 1) >= SHERMAN_MISSION;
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
        (state.tanks || []).forEach(t => {
            const u = unitById(state, t.id);
            if (t && u) {
                t.shells = u.shells;
                t.gunEmpty = !!u.gunEmpty;
                t.lost = !u.alive || !!u.lost;
            }
        });
        return tankOf(state);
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

    // Linha de visão em Bresenham. Quem está dentro de um edifício (ou no alto de uma duna)
    // enxerga pelas janelas/crista: os tiles do próprio bloco no início não bloqueiam.
    // Um alvo dentro de um edifício é visto através de até 2 tiles da parede dele.
    function cellHasSmoke(map, x, y) {
        const list = map && map.smokes;
        if (!list || !list.length) return false;
        return list.some(s => s.x === x && s.y === y && (s.until == null || s.until > (map.smokeNow || 0)));
    }

    function hasLos(map, x0, y0, x1, y1) {
        if (!inBounds(map, x0, y0) || !inBounds(map, x1, y1)) return false;
        const isBld = t => t === 'shop' || t === 'cottage' || t === 'brick' || t === 'interior';
        const path = [];
        let x = x0, y = y0;
        const dx = Math.abs(x1 - x0), dy = Math.abs(y1 - y0);
        const sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
        let err = dx - dy;
        while (x !== x1 || y !== y1) {
            const e2 = 2 * err;
            if (e2 > -dy) { err -= dy; x += sx; }
            if (e2 < dx) { err += dx; y += sy; }
            if (x === x1 && y === y1) break;
            path.push({ t: terrainAt(map, x, y), x, y });
        }
        const startT = terrainAt(map, x0, y0);
        const endT = terrainAt(map, x1, y1);
        let i = 0, j = path.length;
        if (isBld(startT) || startT === 'dune') while (i < j && path[i].t === startT) i++;
        if (isBld(endT)) { let k = 0; while (j > i && path[j - 1].t === endT && k < 2) { j--; k++; } }
        for (let q = i; q < j; q++) {
            if (blocksLos(path[q].t)) return false;
            if (cellHasSmoke(map, path[q].x, path[q].y)) return false;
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
        if (look === 'panic' || look === 'surrendered') return { ok: false, reason: 'O grupo não obedece.' };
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
            // Granada de 75 mm: perigosa em campo aberto, mas 6 projéteis não resolvem a batalha sozinhos.
            return 12 * cover * (0.85 + shooter.exp * 0.3);
        }
        let dmg = shooter.type === 'mg' ? 14 : 11;
        dmg *= 0.7 + shooter.exp * 0.5;
        const look = moraleState(shooter);
        if (look === 'shaken') dmg *= 0.75;
        if (look === 'pinned') dmg *= 0.5;
        if (target.order === 'hide' || target.inside) dmg *= 0.6;
        if (target.order === 'defend') dmg *= 0.75;
        dmg *= 1 - (target.exp || 0) * 0.15;
        // fuzis quase não ferem um tanque; pioneiros com cargas, um pouco
        if (target.type === 'tank') dmg *= shooter.type === 'pioneer' ? 0.35 : 0.06;
        return dmg;
    }

    function moveSpeed(unit) {
        const look = moraleState(unit);
        if (look === 'surrendered' || !unit.alive) return 0;
        if (look === 'pinned') return unit.order === 'retreat' ? 0.6 : 0;
        if (look === 'panic') return 1.1;
        // Ritmo de uma batalha de 15 minutos: ~1 casa = 10 m.
        let spd = unit.type === 'tank' ? 0.6 : 0.42;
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
        if (!data || (data.version !== 1 && data.version !== 2) || !Array.isArray(data.units)) return null;
        if (!data.playerSide) data.playerSide = 'Germany';
        if (!Array.isArray(data.history)) data.history = [];
        return data;
    }

    function timeLeft(elapsed) {
        return Math.max(0, BATTLE_SECONDS - Math.max(0, elapsed || 0));
    }

    function formatClock(seconds) {
        const s = Math.max(0, Math.ceil(seconds || 0));
        return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
    }

    // Fim do tempo: a Alemanha precisa de todos os objetivos; nenhum = vitória americana.
    function resolveTimeout(objectives) {
        const total = (objectives || []).length;
        const held = (objectives || []).filter(o => o.owner === 'Germany').length;
        if (total && held === total) return { winner: 'Germany', held, total };
        if (held === 0) return { winner: 'Allies', held, total };
        return { winner: 'draw', held, total };
    }

    function outcomeFor(side, winner) {
        if (winner === 'draw') return 'empate';
        return winner === side ? 'vitória' : 'derrota';
    }

    function crewOf(unit) {
        if (!unit) return [];
        const spec = CREWS[unit.id] || [];
        const n = spec.length;
        const healthy = unit.alive ? Math.max(1, Math.ceil(n * Math.max(0, unit.health) / 100)) : 0;
        const frac = n * Math.max(0, unit.health) / 100 - Math.floor(n * Math.max(0, unit.health) / 100);
        const ms = moraleState(unit);
        const moraleText = { ok: 'Firme', shaken: 'Abalado', pinned: 'Imobilizado', panic: 'Em pânico', surrendered: 'Rendido' }[ms];
        return spec.map((row, i) => {
            const [name, role, weapon, kind] = row;
            const alive = i < healthy;
            let ammo;
            if (kind === 'cannon') ammo = unit.shells || 0;
            else if (weapon === '—') ammo = null;
            else ammo = Math.round((WEAPON_AMMO[weapon] || 40) * Math.max(0, unit.ammo == null ? 100 : unit.ammo) / 100);
            const wounded = alive && i === healthy - 1 && frac > 0 && frac < 0.5;
            const fat = unit.fatigue || 0;
            return {
                name, role, weapon, ammo, alive, leader: i === 0,
                rank: i === 0 ? 'Líder' : 'Soldado',
                stamina: !alive ? '—' : fat < 0.35 ? 'Descansado' : fat < 0.7 ? 'Cansado' : 'Exausto',
                health: !alive ? 'Baixa' : wounded ? 'Ferido' : 'Saudável',
                morale: !alive ? '—' : unit.surrendered ? 'Rendido' : moraleText
            };
        });
    }

    // Estado da equipe no estilo CC1 (texto + tom de cor).
    function teamStatus(unit) {
        if (!unit) return { label: '—', tone: 'grey' };
        if (unit.surrendered) return { label: 'Rendida', tone: 'red' };
        if (!unit.alive) return { label: 'Eliminada', tone: 'red' };
        if (!unit.present) return { label: 'Em trânsito', tone: 'grey' };
        const ms = moraleState(unit);
        if (ms === 'panic') return { label: 'Em pânico', tone: 'red' };
        if (ms === 'pinned') return { label: 'Imobilizada', tone: 'red' };
        if (ms === 'shaken' || (unit.suppression || 0) >= 40) return { label: 'Suprimida', tone: 'orange' };
        if (unit.type === 'tank' && (unit.gunEmpty || unit.shells <= 0)) return { label: 'Canhão vazio', tone: 'yellow' };
        if (unit.dest && unit.order === 'retreat') return { label: 'Recuando', tone: 'yellow' };
        if (unit.dest && unit.order === 'run') return { label: 'Correndo', tone: 'yellow' };
        if (unit.dest) return { label: 'Reposicionando', tone: 'green' };
        if (unit.order === 'hide') return { label: 'Emboscada', tone: 'green' };
        if (unit.order === 'defend') return { label: 'Cobrindo', tone: 'green' };
        return { label: 'Aguardando', tone: 'green' };
    }

    // Poder de fogo contra pessoal / contra blindados (0–100), como as barras do CC1.
    const AP_VALUE = {
        'Kar98k': 3, 'M1917 Enfield': 3, 'Springfield': 3, 'Garand': 4, 'Carabina M1': 3, 'MP 40': 5, 'Thompson': 5,
        'StG 44': 6, 'BAR': 7, 'MG 42': 11, 'MG 34': 8, '.30 cal coax': 8, 'Panzerfaust': 1, 'Carga': 1,
        'KwK 40 L/48': 4, '75 mm M3': 4
    };
    const AT_VALUE = { 'Panzerfaust': 30, 'Carga': 22 };
    function firepower(unit) {
        if (!unit || !unit.alive || unit.surrendered) return { ap: 0, at: 0 };
        const rows = crewOf(unit).filter(r => r.alive);
        let ap = 0, at = 0, cannon = false;
        rows.forEach(r => {
            const has = r.ammo == null ? false : r.ammo > 0;
            if (!has) return;
            ap += AP_VALUE[r.weapon] || 0;
            if (AT_VALUE[r.weapon]) at += AT_VALUE[r.weapon];
            if ((r.weapon === 'KwK 40 L/48' || r.weapon === '75 mm M3') && !cannon) {
                cannon = true;
                at += (r.weapon === 'KwK 40 L/48' ? 100 : 85) * Math.min(1, (unit.shells || 0) / TANK_SHELLS);
            }
        });
        return { ap: Math.min(100, Math.round(ap * 100 / 30)), at: Math.min(100, Math.round(at)) };
    }

    const ORDER_LABELS = {
        move: 'Mover', run: 'Correr', hide: 'Emboscar', defend: 'Defender',
        shoot: 'Disparar', smoke: 'Fumaça', retreat: 'Recuar', cancel: 'Cancelar ordem'
    };
    const ORDER_VOICE = {
        move: 'Entendido, movendo!',
        run: 'Entendido, correndo!',
        hide: 'Entendido, emboscada armada!',
        defend: 'Entendido, cobrindo!',
        shoot: 'Escolha o alvo.',
        smoke: 'Entendido, fumaça!',
        retreat: 'Entendido, recuando!',
        cancel: 'Ordem cancelada.'
    };

    function hasSmoke(unit) {
        return !!(unit && unit.alive && !unit.surrendered && (unit.smoke || 0) > 0);
    }

    // Por que uma ordem está disponível ou cinza, para o menu e os atalhos.
    function orderAvailability(unit, map, action) {
        if (!unit) return { ok: false, reason: 'Selecione um dos seus grupos.' };
        if (!unit.present) return { ok: false, reason: 'Esse grupo ainda não está em campo.' };
        if (!unit.alive) return { ok: false, reason: 'O grupo foi eliminado.' };
        if (unit.surrendered) return { ok: false, reason: 'O grupo se rendeu e está fora de combate.' };
        const look = moraleState(unit);
        if (action === 'cancel') {
            if (unit.dest || (unit.order && unit.order !== 'defend')) return { ok: true };
            return { ok: false, reason: 'Nenhuma ordem para cancelar.' };
        }
        if (look === 'panic') return { ok: false, reason: 'O grupo não obedece.' };
        if (action === 'smoke') {
            if (!hasSmoke(unit)) return { ok: false, reason: 'Sem granada de fumaça.' };
            return { ok: true };
        }
        if (action === 'shoot') {
            if (unit.type === 'tank' && (unit.shells <= 0 || unit.gunEmpty)) return { ok: false, reason: 'Canhão vazio.', empty: true };
            if (unit.type !== 'tank' && (unit.ammo || 0) <= 0) return { ok: false, reason: 'Sem munição.' };
            return { ok: true };
        }
        if (action === 'hide') {
            const t = map ? terrainAt(map, unit.x, unit.y) : null;
            if (!['shop', 'cottage', 'brick', 'dune', 'interior', 'trees'].includes(t)) {
                return { ok: false, reason: 'Sem cobertura para emboscar (edifício, duna ou mata).' };
            }
        }
        if (look === 'pinned' && action !== 'retreat' && action !== 'defend' && action !== 'hide') {
            return { ok: false, reason: 'O grupo está imobilizado.' };
        }
        return { ok: true };
    }

    function forceMorale(state, side) {
        const units = (state.units || []).filter(u => u.side === side && u.present);
        if (!units.length) return 0;
        const sum = units.reduce((a, u) => a + (u.alive && !u.surrendered ? u.morale : 0), 0);
        return Math.round(sum / units.length);
    }

    function persistNote(state) {
        const tank = tankOf(state);
        const side = sideOf(state);
        const mine = state.units.filter(u => u.side === side);
        const alive = mine.filter(u => u.alive && !u.surrendered);
        const surrendered = mine.filter(u => u.surrendered);
        const dead = mine.filter(u => !u.alive);
        return {
            nextMission: state.nextMission,
            shells: tank ? tank.shells : 0,
            gunEmpty: !!(tank && tank.gunEmpty),
            tankLost: !!(tank && tank.lost),
            resupplyNote: state.resupplyNote,
            secondTankFate: state.secondTankFate,
            playerSide: side,
            shermanAvailable: shermanAvailable(state),
            survivors: alive.map(u => ({ id: u.id, leader: u.leader, fatigue: u.fatigue, morale: u.morale, health: u.health })),
            surrendered: surrendered.map(u => ({ id: u.id, leader: u.leader })),
            fallen: dead.map(u => ({ id: u.id, leader: u.leader }))
        };
    }

    function afterMission(state, nextMission, resupplyNote) {
        state.nextMission = nextMission;
        state.resupplyNote = resupplyNote == null ? null : resupplyNote;
        if (nextMission >= SHERMAN_MISSION) {
            const sh = unitById(state, 'sherman');
            const st = tankOf(state, 'sherman');
            if (sh && !sh.lost && sh.alive) sh.present = true;
            if (st) st.available = true;
            state.shermanArrived = true;
        }
        if (resupplyNote && /projéteis|granadas|canhão/i.test(resupplyNote)) {
            const m = resupplyNote.match(/(\d+)/);
            const add = m ? parseInt(m[1], 10) : 0;
            if (add > 0) {
                const t = tankOf(state);
                const u = unitById(state, t ? t.id : 'elsbeth');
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
        STORAGE_KEY, STORAGE_KEYS, TANK_SHELLS, CANNON_RANGE, MORALE_LABEL, BATTLE_SECONDS, SHERMAN_MISSION, SIDE_INFO,
        GERMAN_ROSTER, AMERICAN_ROSTER, CREWS,
        initialState, makeUnit, tankOf, unitById, sideOf, enemyOf, storageKey, shermanAvailable,
        timeLeft, formatClock, resolveTimeout, outcomeFor, crewOf, teamStatus, forceMorale, firepower,
        ORDER_LABELS, ORDER_VOICE, hasSmoke, orderAvailability,
        fireCannon, syncTankShells,
        moraleState, moraleLabel, applyFatigue, applySuppression, decaySuppression,
        applyHit, checkSurrender, manhattan, inBounds, terrainAt, blocksLos, hasLos, cellHasSmoke,
        rangeOf, canShoot, shotDamage, moveSpeed,
        serialize, deserialize, persistNote, afterMission
    };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = Campaign;
