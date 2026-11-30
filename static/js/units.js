class Unit {
    constructor(type, x, y, side) {
        this.type = type;
        this.x = x;
        this.y = y;
        this.side = side;

        // Características da unidade
        this.experience = Math.random(); // 0 a 1
        this.leadership = Math.random(); // 0 a 1
        this.isVeteran = Math.random() > 0.7; // 30% chance de ser veterano

        // Estado do grupo
        this.health = 100;
        this.morale = 100;
        this.ammo = 100;
        this.energy = 100;
        this.energyState = 'normal'; // normal, tired, exhausted
        this.state = 'normal'; // normal, sneaking, hidden, defending
        this.facing = side === 'Allies' ? 0 : Math.PI; // só visual

        // Tamanho do grupo
        this.squadSize = this.calculateSquadSize();

        // Set unit-specific properties
        switch(type) {
            case 'soldier':
                this.range = 2;
                this.damage = 25;
                this.moveRange = 3;
                break;
            case 'artillery':
                this.range = 5;
                this.damage = 50;
                this.moveRange = 1;
                break;
            case 'machinegun':
                this.range = 4;
                this.damage = 35;
                this.moveRange = 2;
                break;
        }
    }

    calculateSquadSize() {
        switch(this.type) {
            case 'soldier': return 10;
            case 'artillery': return 5;
            case 'machinegun': return 3;
            default: return 5;
        }
    }

    updateEnergy(movement) {
        // Reduz energia baseado no movimento
        this.energy -= movement * (this.state === 'sneaking' ? 2 : 1);

        // Atualiza estado de energia
        if (this.energy <= 30) {
            this.energyState = 'exhausted';
            this.moveRange = Math.max(1, Math.floor(this.moveRange * 0.5));
        } else if (this.energy <= 60) {
            this.energyState = 'tired';
            this.moveRange = Math.floor(this.moveRange * 0.7);
        }
    }

    updateMorale(damage, healthBefore = this.health) {
        // Reduz moral baseado no dano recebido e experiência.
        // Usa a vida *antes* do tiro (healthBefore) para não dividir por 0/negativo
        // quando o disparo mata — o que, no cálculo antigo, podia até subir a moral.
        // Liderança alta amortece a perda de moral (até 25%).
        const base = Math.max(healthBefore, 1);
        const moraleLoss = (damage / base) * 100 * (1 - this.experience * 0.5) * (1 - this.leadership * 0.25);
        this.morale = Math.max(0, this.morale - moraleLoss);

        // Unidades com baixa moral têm penalidades
        if (this.morale < 30) {
            this.damage *= 0.7;
            this.moveRange = Math.max(1, Math.floor(this.moveRange * 0.7));
        }
    }

    useAmmo(amount) {
        // Só falha quando já não resta munição; o último tiro é válido e deixa a munição em 0.
        if (this.ammo <= 0) return false;
        this.ammo = Math.max(0, this.ammo - amount);
        return true;
    }

    // Valida um movimento e informa o motivo quando não é permitido.
    // `units` (opcional) é a lista de todas as unidades, usada para impedir dois no mesmo tile.
    moveCheck(newX, newY, map, units = []) {
        if (newX < 0 || newX >= map.width || newY < 0 || newY >= map.height) {
            return { ok: false, reason: 'Fora do mapa.' };
        }
        if (newX === this.x && newY === this.y) {
            return { ok: false, reason: 'A unidade já está nessa posição.' };
        }

        const distance = Math.abs(newX - this.x) + Math.abs(newY - this.y);
        const terrain = map.terrain[newY][newX];

        // Check movement restrictions based on terrain and unit state
        if (terrain === 'river') return { ok: false, reason: 'O rio é intransponível.' };
        if (terrain === 'house' && this.type === 'artillery') return { ok: false, reason: 'Artilharia não ocupa casas.' };
        if (units.some(u => u !== this && u.x === newX && u.y === newY)) {
            return { ok: false, reason: 'Posição ocupada por outra unidade.' };
        }

        // Modificadores de movimento baseados no estado
        let effectiveMoveRange = this.moveRange;
        if (this.state === 'sneaking') effectiveMoveRange *= 0.5;
        if (this.energyState === 'tired') effectiveMoveRange *= 0.7;
        if (this.energyState === 'exhausted') effectiveMoveRange *= 0.5;

        if (distance > effectiveMoveRange) return { ok: false, reason: 'Fora do alcance de movimento.' };
        return { ok: true };
    }

    canMove(newX, newY, map, units = []) {
        return this.moveCheck(newX, newY, map, units).ok;
    }

    attack(target) {
        if (!this.useAmmo(10)) return { fired: false, damage: 0, killed: false }; // Sem munição

        let damage = this.damage;

        // Modificadores de dano baseados no estado e experiência
        if (target.state === 'hidden') damage *= 0.5;
        if (target.state === 'defending') damage *= 0.7;
        if (this.state === 'hidden') damage *= 1.5;

        // Bônus de veterano e experiência
        if (this.isVeteran) damage *= 1.2;
        damage *= (1 + this.experience * 0.3);

        // Aplica o dano; a moral usa a vida de antes do tiro.
        const healthBefore = target.health;
        target.health -= damage;
        target.updateMorale(damage, healthBefore);

        return { fired: true, damage, killed: target.health <= 0 };
    }

    rest() {
        // Recupera energia durante o descanso
        this.energy = Math.min(100, this.energy + 20);
        if (this.energy > 60) {
            this.energyState = this.energy > 90 ? 'normal' : 'tired';
            this.moveRange = this.calculateMoveRange();
        }
    }

    calculateMoveRange() {
        // Retorna o moveRange base do tipo da unidade
        switch(this.type) {
            case 'soldier': return 3;
            case 'artillery': return 1;
            case 'machinegun': return 2;
            default: return 2;
        }
    }

    draw(ctx, tileSize) {
        if (typeof Sprites !== 'undefined') {
            Sprites.drawUnit(ctx, this, tileSize);
            return;
        }
        ctx.fillStyle = this.side === 'Allies' ? '#6b6a32' : '#5a5c52';
        ctx.fillRect(this.x * tileSize + 8, this.y * tileSize + 8, 8, 8);
    }
}


if (typeof module !== 'undefined' && module.exports) module.exports = { Unit };
