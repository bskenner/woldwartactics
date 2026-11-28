// Regras puras do jogo (sem DOM). Também carregável em Node: `node --test tests/*.test.js`.
const Rules = (() => {
    const COVER_NAMES = { tree: 'árvore', house: 'casa', trench: 'trincheira', crater: 'cratera' };
    const SIDE_NAMES = { Allies: 'Aliados', Germany: 'Alemanha' };
    const TYPE_NAMES = { soldier: 'Infantaria', machinegun: 'Metralhadora', artillery: 'Artilharia' };
    const SIDES = ['Allies', 'Germany'];

    const otherSide = side => (side === 'Allies' ? 'Germany' : 'Allies');

    function inBounds(map, x, y) {
        return Number.isInteger(x) && Number.isInteger(y) && x >= 0 && y >= 0 && x < map.width && y < map.height;
    }

    function unitAt(units, x, y) {
        return units.find(u => u.x === x && u.y === y) || null;
    }

    // Tile ocupado por outra unidade (ignora `except`, normalmente a própria unidade).
    function isOccupied(units, x, y, except = null) {
        return units.some(u => u !== except && u.x === x && u.y === y);
    }

    // Cobertura no próprio tile ou num tile vizinho (inclui diagonais).
    // Retorna o nome do terreno de cobertura (o do próprio tile tem prioridade) ou null.
    function coverNearby(map, x, y) {
        let found = null;
        for (let dy = -1; dy <= 1; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
                const nx = x + dx, ny = y + dy;
                if (!inBounds(map, nx, ny)) continue;
                const terrain = map.terrain[ny][nx];
                if (!COVER_NAMES[terrain]) continue;
                if (dx === 0 && dy === 0) return terrain;
                if (!found) found = terrain;
            }
        }
        return found;
    }

    function hasCoverNearby(map, x, y) {
        return coverNearby(map, x, y) !== null;
    }

    // Aliados ocupam a metade esquerda do mapa; a Alemanha, a direita.
    function isInDeployZone(side, x, mapWidth) {
        return side === 'Allies' ? x < mapWidth / 2 : x >= mapWidth / 2;
    }

    // Posicionamento (fase de setup): vale na zona do lado, em terreno transitável,
    // fora de bandeiras e de tiles ocupados por outras unidades.
    function deployCheck(unit, x, y, map, units) {
        if (!inBounds(map, x, y)) return { ok: false, reason: 'Fora do mapa.' };
        if (!isInDeployZone(unit.side, x, map.width)) return { ok: false, reason: 'Fora da sua zona de posicionamento.' };
        const terrain = map.terrain[y][x];
        if (terrain === 'river') return { ok: false, reason: 'Não é possível posicionar no rio.' };
        if (terrain === 'house' && unit.type === 'artillery') return { ok: false, reason: 'Artilharia não ocupa casas.' };
        if ((map.flags || []).some(f => f.x === x && f.y === y)) {
            return { ok: false, reason: 'Bandeiras só podem ser tomadas em batalha.' };
        }
        if (isOccupied(units, x, y, unit)) return { ok: false, reason: 'Posição ocupada por outra unidade.' };
        return { ok: true };
    }

    function countFlags(flags, side) {
        return flags.filter(f => f.owner === side).length;
    }

    // Avalia o estado da operação.
    //  - Vitória imediata: um lado controla todas as bandeiras ou o outro lado foi eliminado.
    //  - Com `timeout`: mais bandeiras vence; empate -> mais unidades sobreviventes
    //    (equivale a menos baixas, pois os dois lados começam iguais); empate total -> 'draw'.
    // Retorna null enquanto não há resultado (e `timeout` é falso).
    function evaluate({ flags, units, timeout = false, startingCount = 100 }) {
        const flagCount = {}, unitCount = {}, losses = {};
        SIDES.forEach(side => {
            flagCount[side] = countFlags(flags, side);
            unitCount[side] = units.filter(u => u.side === side).length;
            losses[side] = Math.max(0, startingCount - unitCount[side]);
        });
        const base = { flags: flagCount, units: unitCount, losses, totalFlags: flags.length };

        for (const side of SIDES) {
            if (flags.length > 0 && flagCount[side] === flags.length) return { ...base, winner: side, reason: 'all-flags' };
        }
        for (const side of SIDES) {
            if (unitCount[side] === 0 && unitCount[otherSide(side)] > 0) {
                return { ...base, winner: otherSide(side), reason: 'annihilation' };
            }
        }
        if (!timeout) return null;

        if (flagCount.Allies !== flagCount.Germany) {
            return { ...base, winner: flagCount.Allies > flagCount.Germany ? 'Allies' : 'Germany', reason: 'flags' };
        }
        if (unitCount.Allies !== unitCount.Germany) {
            return { ...base, winner: unitCount.Allies > unitCount.Germany ? 'Allies' : 'Germany', reason: 'units' };
        }
        return { ...base, winner: null, reason: 'draw' };
    }

    function formatClock(totalSeconds) {
        const s = Math.max(0, Math.floor(totalSeconds));
        return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
    }

    // Textos (pt-BR) da tela final, a partir do resultado de `evaluate`.
    function describeResult(result) {
        const A = SIDE_NAMES.Allies, G = SIDE_NAMES.Germany;
        const flagsLine = `Bandeiras: ${A} ${result.flags.Allies} × ${result.flags.Germany} ${G} (de ${result.totalFlags})`;
        const unitsLine = `Efetivos: ${A} ${result.units.Allies} (${result.losses.Allies} baixas) × ` +
            `${result.units.Germany} (${result.losses.Germany} baixas) ${G}`;
        const winnerName = result.winner ? SIDE_NAMES[result.winner] : null;
        const titles = { Allies: 'Vitória dos Aliados', Germany: 'Vitória da Alemanha' };
        let reason;
        switch (result.reason) {
            case 'all-flags':
                reason = 'Controle de todas as bandeiras do setor.';
                break;
            case 'annihilation':
                reason = `As forças de ${SIDE_NAMES[otherSide(result.winner)]} foram eliminadas.`;
                break;
            case 'flags':
                reason = `Tempo esgotado. Venceu quem controlava mais bandeiras (${winnerName}).`;
                break;
            case 'units':
                reason = `Tempo esgotado com as bandeiras empatadas. Venceu quem manteve mais unidades (${winnerName}).`;
                break;
            default:
                reason = 'Tempo esgotado com bandeiras e unidades empatadas.';
        }
        return {
            title: result.winner ? titles[result.winner] : 'Empate',
            reason,
            lines: [flagsLine, unitsLine]
        };
    }

    return {
        COVER_NAMES, SIDE_NAMES, TYPE_NAMES, SIDES,
        otherSide, inBounds, unitAt, isOccupied, coverNearby, hasCoverNearby,
        isInDeployZone, deployCheck, countFlags, evaluate, formatClock, describeResult
    };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = Rules;
