// Laço em tempo real da Missão 1 — Ocean Front. Pausa com Espaço.
class SalisburyGame {
    constructor() {
        this.canvas = document.getElementById('gameCanvas');
        this.ctx = this.canvas.getContext('2d');
        this.tileSize = 48;
        this.zoomLevel = 1.5;
        this.viewportX = 0;
        this.viewportY = 0;
        this.map = new SalisburyMap(40, 24, this.tileSize);
        this.state = Campaign.initialState();
        this.placeUnits();
        this.selected = null;
        this.currentAction = 'move';
        this.paused = false;
        this.phase = 'briefing';
        this.effects = [];
        this.orderLines = [];
        this.elapsed = 0;
        this.lastTs = 0;
        this.dragMoved = false;
        this.gameOver = false;
        this.endReason = '';
        this.toastTimer = null;
        this.stoneReady = false;
        this.logEntries = [];
        this.updateCanvasSize();
        this.setupEvents();
        this.showBriefing();
        this.loop = this.loop.bind(this);
        requestAnimationFrame(this.loop);
        this.centerOn(29, 12);
        this.draw();
        this.refreshHud();
    }

    fieldUnits() {
        return this.state.units.filter(u => u.present && (u.alive || u.surrendered));
    }

    placeUnits() {
        const spots = {
            elsbeth: [29, 12], reinhardt: [28, 10], voigt: [28, 14], kruger: [27, 12],
            riley: [9, 9], pavone: [23, 12], miller: [9, 15]
        };
        this.state.units.forEach(u => {
            const p = spots[u.id];
            if (p && u.present) { u.x = p[0]; u.y = p[1]; }
            if (u.side === 'Allies') u.kit = 'us';
            u.px = u.x; u.py = u.y; // posição suave
            u.home = { x: u.x, y: u.y };
            if (u.side === 'Germany') u.facing = Math.PI; // virados a oeste, para o quarteirão
            else u.facing = 0;
        });
    }

    showBriefing() {
        this.phase = 'briefing';
        this.paused = true;
        const el = document.getElementById('briefingOverlay');
        if (el) el.hidden = false;
    }

    startMission() {
        const el = document.getElementById('briefingOverlay');
        if (el) el.hidden = true;
        this.phase = 'battle';
        this.paused = false;
        this.log('Missão 1 — Ocean Front. O Kampfgruppe Berger avança da areia.');
        this.log('Elsbeth: 6 projéteis de canhão. Sem desperdício.');
        this.refreshHud();
    }

    loop(ts) {
        const dt = this.lastTs ? Math.min(0.05, (ts - this.lastTs) / 1000) : 0.016;
        this.lastTs = ts;
        if (this.phase === 'battle' && !this.paused && !this.gameOver) this.update(dt);
        this.draw();
        requestAnimationFrame(this.loop);
    }

    update(dt) {
        this.elapsed += dt;
        this.fieldUnits().forEach(u => {
            if (!u.alive) return;
            Campaign.decaySuppression(u, dt);
            const running = u.order === 'run' || u.order === 'retreat';
            Campaign.applyFatigue(u, running && u.dest, dt);
            if (u.cooldown > 0) u.cooldown -= dt;
            this.stepMove(u, dt);
            u.inside = this.isInside(u);
        });
        this.tickAi(dt);
        this.checkObjectives();
        this.checkEnd();
        this.effects.forEach(e => { e.life -= 1; });
        this.effects = this.effects.filter(e => e.life > 0);
        this.orderLines.forEach(l => { l.life -= 1; });
        this.orderLines = this.orderLines.filter(l => l.life > 0);
    }

    isInside(u) {
        const t = Campaign.terrainAt(this.map, u.x, u.y);
        return t === 'shop' || t === 'cottage' || t === 'brick' || t === 'interior';
    }

    stepMove(u, dt) {
        const look = Campaign.moraleState(u);
        if (!u.dest || u.surrendered) return;
        if (look === 'pinned' && u.order !== 'retreat') return;
        const spd = Campaign.moveSpeed(u);
        const tx = u.dest.x, ty = u.dest.y;
        const dx = tx - u.px, dy = ty - u.py;
        const dist = Math.hypot(dx, dy);
        if (dist < 0.08) {
            u.px = tx; u.py = ty; u.x = tx; u.y = ty;
            if (u.order !== 'hide' && u.order !== 'defend') u.dest = null;
            this.tryCapture(u);
            return;
        }
        const step = spd * dt;
        const nx = u.px + (dx / dist) * Math.min(step, dist);
        const ny = u.py + (dy / dist) * Math.min(step, dist);
        const ix = Math.round(nx), iy = Math.round(ny);
        if (!this.map.passable(u, ix, iy) && (ix !== u.x || iy !== u.y)) {
            // tenta um desvio em eixo
            if (this.map.passable(u, u.x, iy)) { u.py = ny; u.y = iy; }
            else if (this.map.passable(u, ix, u.y)) { u.px = nx; u.x = ix; }
            else { u.dest = null; }
            return;
        }
        const occ = this.unitAt(ix, iy);
        if (occ && occ !== u && occ.alive && !occ.surrendered) {
            u.dest = null;
            return;
        }
        u.facing = Math.atan2(dy, dx);
        u.px = nx; u.py = ny;
        u.x = ix; u.y = iy;
        this.tryCapture(u);
    }

    unitAt(x, y) {
        return this.fieldUnits().find(u => u.alive && !u.surrendered && u.x === x && u.y === y);
    }

    tryCapture(u) {
        if (u.side !== 'Germany' || !u.alive || u.surrendered) return;
        this.map.objectives.forEach(o => {
            if (o.x === u.x && o.y === u.y && o.owner !== 'Germany') {
                o.owner = 'Germany';
                this.log(`${u.leader} tomou ${o.name}.`);
            }
        });
    }

    tickAi(dt) {
        if (!this._aiAcc) this._aiAcc = 0;
        this._aiAcc += dt;
        if (this._aiAcc < 0.45) return;
        this._aiAcc = 0;
        this.state.units.filter(u => u.side === 'Allies' && u.present && u.alive && !u.surrendered).forEach(u => {
            const enemy = this.nearestEnemy(u);
            const near = enemy && Campaign.manhattan(u, enemy) <= 2;
            Campaign.checkSurrender(u, { enemyWithin2: near });
            if (u.surrendered) {
                this.log(`${u.leader} rendeu-se.`);
                return;
            }
            const look = Campaign.moraleState(u);
            if (look === 'panic' || look === 'pinned') {
                if (enemy) {
                    const dx = u.x - enemy.x, dy = u.y - enemy.y;
                    const rx = Math.max(0, Math.min(this.map.width - 1, u.x + Math.sign(dx || 1)));
                    const ry = Math.max(0, Math.min(this.map.height - 1, u.y + Math.sign(dy)));
                    if (this.map.passable(u, rx, ry)) {
                        u.order = 'retreat';
                        u.dest = { x: rx, y: ry };
                    }
                }
                return;
            }
            if (enemy && Campaign.canShoot(this.map, u, enemy).ok && u.cooldown <= 0) {
                this.resolveShot(u, enemy);
                return;
            }
            // segura a posição-casa se não houver alvo imediato
            if (!enemy || Campaign.manhattan(u, enemy) > Campaign.rangeOf(u) + 2) {
                if (u.x !== u.home.x || u.y !== u.home.y) {
                    u.order = 'move';
                    u.dest = { x: u.home.x, y: u.home.y };
                } else u.order = 'defend';
            }
        });
    }

    nearestEnemy(u) {
        let best = null, bestD = 99;
        this.fieldUnits().forEach(o => {
            if (o.side === u.side || !o.alive || o.surrendered) return;
            if (!Campaign.hasLos(this.map, u.x, u.y, o.x, o.y)) return;
            const d = Campaign.manhattan(u, o);
            if (d < bestD) { bestD = d; best = o; }
        });
        return best;
    }

    resolveShot(shooter, target) {
        const chk = Campaign.canShoot(this.map, shooter, target);
        if (!chk.ok) {
            this.notify(chk.reason);
            return false;
        }
        let emptyNote = false;
        if (shooter.type === 'tank') {
            const r = Campaign.fireCannon(shooter);
            Campaign.syncTankShells(this.state);
            if (!r.fired) {
                this.notify('Canhão vazio.');
                this.refreshHud();
                return false;
            }
            emptyNote = r.empty;
            this.log(`${shooter.name || shooter.leader}: canhão ${r.shells + 1} → ${r.shells}${r.empty ? ' — CANHÃO VAZIO.' : '.'}`);
        } else {
            shooter.ammo = Math.max(0, (shooter.ammo || 0) - 8);
            this.log(`${shooter.leader} abriu fogo sobre ${target.leader}.`);
        }
        const dmg = Campaign.shotDamage(shooter, target);
        const near = Campaign.manhattan(shooter, target) <= 2;
        const res = Campaign.applyHit(target, dmg, { enemyWithin2: near });
        this.addEffect('muzzle', { x: shooter.x, y: shooter.y, life: 18 });
        this.addEffect('tracer', { x0: shooter.x, y0: shooter.y, x1: target.x, y1: target.y, side: shooter.side, life: 36 });
        shooter.facing = Math.atan2(target.y - shooter.y, target.x - shooter.x);
        shooter.cooldown = shooter.type === 'tank' ? 2.2 : 1.3;
        if (res.killed) {
            this.addEffect('explosion', { x: target.x, y: target.y, life: 28 });
            this.log(`${target.leader} foi abatido.`);
            if (target.type === 'tank') target.lost = true;
        } else {
            this.addEffect('hit', { x: target.x, y: target.y, life: 12 });
            if (res.surrendered) this.log(`${target.leader} rendeu-se sob o fogo.`);
        }
        if (emptyNote) this.notify('Elsbeth: CANHÃO VAZIO. O carro permanece em campo.');
        this.refreshHud();
        return true;
    }

    checkObjectives() {
        this.map.objectives.forEach(o => {
            const here = this.unitAt(o.x, o.y);
            if (here && here.side === 'Germany' && here.alive) o.owner = 'Germany';
        });
    }

    checkEnd() {
        if (this.gameOver) return;
        const am = this.state.units.filter(u => u.side === 'Allies' && u.present);
        const broken = am.every(u => !u.alive || u.surrendered);
        const taken = this.map.objectives.every(o => o.owner === 'Germany');
        if (broken) this.endMission('A defesa local cedeu — mortos ou rendidos.');
        else if (taken) this.endMission('Kelly\'s Lunch e o Frolics Hall estão nas nossas mãos.');
    }

    endMission(reason) {
        if (this.gameOver) return;
        this.gameOver = true;
        this.paused = true;
        this.endReason = reason || 'Acção encerrada.';
        this.log('Missão encerrada: ' + this.endReason);
        Campaign.syncTankShells(this.state);
        Campaign.afterMission(this.state, 2, 'Nenhuma reposição de projéteis chegou esta noite.');
        try {
            localStorage.setItem(Campaign.STORAGE_KEY, Campaign.serialize(this.state));
        } catch (err) { /* modo privado */ }
        this.showDebrief();
    }

    showDebrief() {
        this.phase = 'debrief';
        const toast = document.getElementById('toast');
        if (toast) { toast.classList.remove('show'); toast.textContent = ''; }
        const ov = document.getElementById('debriefOverlay');
        if (!ov) return;
        const note = Campaign.persistNote(this.state);
        const tank = Campaign.tankOf(this.state);
        document.getElementById('debriefTitle').textContent = 'Depois da Ocean Front';
        document.getElementById('debriefReason').textContent = this.endReason;
        const lines = [];
        lines.push(`Elsbeth — projéteis restantes: ${tank.shells}${tank.gunEmpty ? ' (CANHÃO VAZIO)' : ''}${tank.lost ? ' (perdida)' : ''}.`);
        const presentIds = new Set(this.state.units.filter(u => u.side === 'Germany' && u.present).map(u => u.id));
        const transit = this.state.units.filter(u => u.side === 'Germany' && !u.present && u.alive);
        lines.push('Sobreviventes alemães:');
        note.survivors.filter(s => presentIds.has(s.id)).forEach(s => {
            lines.push(`  ${s.leader} — vida ${Math.round(s.health)}, moral ${Math.round(s.morale)}, fadiga ${Math.round(s.fatigue * 100)}%.`);
        });
        if (transit.length) lines.push('Em trânsito: ' + transit.map(u => u.leader).join(', ') + '.');
        if (note.surrendered.length) lines.push('Rendidos: ' + note.surrendered.map(s => s.leader).join(', ') + '.');
        if (note.fallen.length) lines.push('Caídos: ' + note.fallen.map(s => s.leader).join(', ') + '.');
        lines.push('');
        lines.push('Próxima missão: As dunas. ' + (note.resupplyNote || ''));
        document.getElementById('debriefStats').textContent = lines.join('\n');
        ov.hidden = false;
    }

    openMission2() {
        document.getElementById('debriefOverlay').hidden = true;
        let stored = null;
        try { stored = Campaign.deserialize(localStorage.getItem(Campaign.STORAGE_KEY)); } catch (e) { stored = null; }
        const st = stored || this.state;
        const tank = Campaign.tankOf(st);
        const ov = document.getElementById('mission2Overlay');
        const body = document.getElementById('mission2Body');
        const lines = [];
        lines.push('MISSÃO 2 — As dunas (ainda não jogável).');
        lines.push('');
        lines.push('Estado gravado da campanha:');
        lines.push(`  Elsbeth: ${tank ? tank.shells : '?'} projéteis${tank && tank.gunEmpty ? ' — CANHÃO VAZIO' : ''}.`);
        lines.push('  Reposição: ' + (st.resupplyNote || 'nada anunciado') + '.');
        lines.push('  Destino do «Grete»: ainda desconhecido.');
        (st.units || []).filter(u => u.side === 'Germany').forEach(u => {
            const stt = !u.alive ? 'caído' : u.surrendered ? 'rendido' : u.present ? 'em linha' : 'em trânsito';
            lines.push(`  ${u.rank} ${u.leader} (${u.origin}) — ${stt}, fadiga ${Math.round((u.fatigue || 0) * 100)}%.`);
        });
        lines.push('');
        lines.push('Stein desembarca nesta marcha. Chase, no lado americano, ainda não foi visto.');
        body.textContent = lines.join('\n');
        ov.hidden = false;
        this.phase = 'mission2';
    }

    setAction(action) {
        this.currentAction = action;
        document.querySelectorAll('#actions button').forEach(btn => {
            btn.classList.toggle('selected-action', btn.getAttribute('onclick') === `game.setAction('${action}')`);
        });
        const u = this.selected;
        if (!u || this.phase !== 'battle' || this.gameOver || this.paused && action) {
            // still allow setting action
        }
        if (u && (action === 'defend' || action === 'hide')) {
            if (action === 'hide') {
                const t = Campaign.terrainAt(this.map, u.x, u.y);
                if (!['shop', 'cottage', 'brick', 'dune', 'interior'].includes(t)) {
                    this.notify('Sem cobertura para ocultar (edifício ou duna).');
                    return;
                }
            }
            u.order = action;
            u.dest = null;
            this.log(`${u.leader}: ${action === 'defend' ? 'em defesa' : 'oculto'}.`);
            this.refreshHud();
        }
    }

    handleClick(tx, ty) {
        if (this.phase !== 'battle' || this.gameOver || this.paused) return;
        if (!Campaign.inBounds(this.map, tx, ty)) return;
        const clicked = this.unitAt(tx, ty);
        if (clicked && clicked.side === 'Germany' && clicked.alive && !clicked.surrendered) {
            this.selected = clicked;
            this.refreshHud();
            return;
        }
        const u = this.selected;
        if (!u) {
            this.notify('Seleccione uma esquadra sua.');
            return;
        }
        const act = this.currentAction || 'move';
        if (act === 'shoot') {
            if (!clicked || clicked.side === u.side) {
                this.notify('Seleccione um alvo inimigo.');
                return;
            }
            this.resolveShot(u, clicked);
            return;
        }
        if (act === 'defend' || act === 'hide') {
            this.setAction(act);
            return;
        }
        if (act === 'retreat') {
            const dx = u.x < 20 ? 1 : -1; // recuar para a praia (este) se estiver no quarteirão
            const rx = Math.max(0, Math.min(this.map.width - 1, u.x + (u.side === 'Germany' ? 2 : -2)));
            const dest = this.pickDest(u, rx, u.y);
            if (!dest) { this.notify('Recuo bloqueado.'); return; }
            u.order = 'retreat';
            u.dest = dest;
            this.addOrderLine(u.x, u.y, dest.x, dest.y);
            this.refreshHud();
            return;
        }
        // move / run
        if (!this.map.passable(u, tx, ty)) {
            this.notify(u.type === 'tank' ? 'O carro não entra aí.' : 'Terreno intransitável.');
            return;
        }
        const occ = this.unitAt(tx, ty);
        if (occ && occ !== u) { this.notify('Posição ocupada.'); return; }
        u.order = act === 'run' ? 'run' : 'move';
        u.dest = { x: tx, y: ty };
        this.addOrderLine(u.x, u.y, tx, ty);
        this.refreshHud();
    }

    pickDest(u, x, y) {
        if (this.map.passable(u, x, y) && !this.unitAt(x, y)) return { x, y };
        return null;
    }

    addOrderLine(x0, y0, x1, y1) {
        this.orderLines = this.orderLines.filter(l => false);
        this.orderLines.push({ kind: 'move', x0, y0, x1, y1, side: 'Germany', life: 90 });
    }

    addEffect(type, fields) {
        this.effects.push({ type, life: fields.life || 10, maxLife: fields.life || 10, ...fields });
    }

    centerOn(x, y) {
        const ts = this.tileSize * this.zoomLevel;
        this.viewportX = Math.max(0, (x + 0.5) * ts - this.canvas.width / 2);
        this.viewportY = Math.max(0, (y + 0.5) * ts - this.canvas.height / 2);
        this.constrainViewport();
    }

    constrainViewport() {
        const maxX = this.map.width * this.tileSize * this.zoomLevel - this.canvas.width;
        const maxY = this.map.height * this.tileSize * this.zoomLevel - this.canvas.height;
        this.viewportX = Math.max(0, Math.min(this.viewportX, Math.max(0, maxX)));
        this.viewportY = Math.max(0, Math.min(this.viewportY, Math.max(0, maxY)));
    }

    updateCanvasSize() {
        const frame = this.canvas.parentElement;
        this.canvas.width = Math.max(320, frame.clientWidth);
        this.canvas.height = Math.max(280, frame.clientHeight);
        if (typeof Sprites !== 'undefined') Sprites.crisp(this.ctx);
        this.constrainViewport();
    }

    setupEvents() {
        window.addEventListener('resize', () => this.updateCanvasSize());
        window.addEventListener('keydown', (e) => {
            if (e.code === 'Space') {
                e.preventDefault();
                if (this.phase === 'battle' && !this.gameOver) {
                    this.paused = !this.paused;
                    const btn = document.getElementById('pauseBtn');
                    if (btn) btn.textContent = this.paused ? 'Retomar (espaço)' : 'Pausar (espaço)';
                    this.notify(this.paused ? 'Pausa.' : 'Combate retomado.');
                }
            }
        });
        let isDragging = false, lastX = 0, lastY = 0, startX = 0, startY = 0;
        this.canvas.addEventListener('mousedown', (e) => {
            isDragging = true; this.dragMoved = false;
            lastX = startX = e.clientX; lastY = startY = e.clientY;
        });
        window.addEventListener('mousemove', (e) => {
            if (!isDragging) return;
            if (Math.abs(e.clientX - startX) + Math.abs(e.clientY - startY) > 4) this.dragMoved = true;
            this.viewportX = Math.max(0, this.viewportX - (e.clientX - lastX));
            this.viewportY = Math.max(0, this.viewportY - (e.clientY - lastY));
            this.constrainViewport();
            lastX = e.clientX; lastY = e.clientY;
        });
        window.addEventListener('mouseup', () => { isDragging = false; });
        this.canvas.addEventListener('click', (e) => {
            if (this.dragMoved) { this.dragMoved = false; return; }
            const rect = this.canvas.getBoundingClientRect();
            const sx = this.canvas.width / rect.width, sy = this.canvas.height / rect.height;
            const x = Math.floor(((e.clientX - rect.left) * sx + this.viewportX) / (this.tileSize * this.zoomLevel));
            const y = Math.floor(((e.clientY - rect.top) * sy + this.viewportY) / (this.tileSize * this.zoomLevel));
            this.handleClick(x, y);
        });
        this.canvas.addEventListener('wheel', (e) => {
            e.preventDefault();
            const old = this.zoomLevel;
            this.zoomLevel = Math.max(0.8, Math.min(2.5, this.zoomLevel + (e.deltaY > 0 ? -0.1 : 0.1)));
            const ratio = this.zoomLevel / old;
            this.viewportX = (this.viewportX + this.canvas.width / 2) * ratio - this.canvas.width / 2;
            this.viewportY = (this.viewportY + this.canvas.height / 2) * ratio - this.canvas.height / 2;
            this.constrainViewport();
        }, { passive: false });
        const start = document.getElementById('startMission');
        if (start) start.addEventListener('click', () => this.startMission());
        const pauseBtn = document.getElementById('pauseBtn');
        if (pauseBtn) pauseBtn.addEventListener('click', () => {
            if (this.phase === 'battle' && !this.gameOver) {
                this.paused = !this.paused;
                pauseBtn.textContent = this.paused ? 'Retomar (espaço)' : 'Pausar (espaço)';
            }
        });
        const endBtn = document.getElementById('endTurn');
        if (endBtn) endBtn.addEventListener('click', () => {
            if (this.phase === 'battle' && !this.gameOver) this.endMission('O Leutnant Berger encerra a acção.');
        });
        const m2 = document.getElementById('openMission2');
        if (m2) m2.addEventListener('click', () => this.openMission2());
    }

    handleZoom(delta) {
        const old = this.zoomLevel;
        this.zoomLevel = Math.max(0.8, Math.min(2.5, this.zoomLevel + delta * 0.15));
        const ratio = this.zoomLevel / old;
        this.viewportX = (this.viewportX + this.canvas.width / 2) * ratio - this.canvas.width / 2;
        this.viewportY = (this.viewportY + this.canvas.height / 2) * ratio - this.canvas.height / 2;
        this.constrainViewport();
    }

    openRooms() {
        const rooms = [];
        this.fieldUnits().forEach(u => {
            if (!u.alive || !u.inside) return;
            const r = this.map.roomAt(u.x, u.y);
            if (r && !rooms.includes(r)) rooms.push(r);
        });
        return rooms;
    }

    draw() {
        if (typeof Sprites !== 'undefined') Sprites.crisp(this.ctx);
        const ctx = this.ctx;
        ctx.save();
        ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
        ctx.translate(-this.viewportX, -this.viewportY);
        ctx.scale(this.zoomLevel, this.zoomLevel);
        this.map.draw(ctx, this.openRooms());
        this.orderLines.forEach(l => {
            if (typeof Sprites !== 'undefined') Sprites.drawOrderLine(ctx, l, this.tileSize);
        });
        this.fieldUnits().forEach(u => {
            if (!u.alive && !u.surrendered) return;
            const drawU = Object.assign({}, u, { x: u.px, y: u.py });
            // drawUnit usa unit.x * tileSize — px é fracionário, melhor temporariamente
            const savedX = u.x, savedY = u.y;
            u.x = u.px; u.y = u.py;
            if (typeof Sprites !== 'undefined') {
                if (u.surrendered) {
                    ctx.globalAlpha = 0.55;
                    Sprites.drawUnit(ctx, u, this.tileSize);
                    ctx.globalAlpha = 1;
                } else Sprites.drawUnit(ctx, u, this.tileSize);
            }
            u.x = savedX; u.y = savedY;
        });
        if (this.selected && typeof Sprites !== 'undefined') {
            const s = Object.assign({}, this.selected, { x: this.selected.px, y: this.selected.py });
            Sprites.drawSelection(ctx, s, this.tileSize);
        }
        this.effects.forEach(e => {
            if (typeof Sprites !== 'undefined') Sprites.drawEffect(ctx, e, this.tileSize);
        });
        ctx.restore();
        this.refreshHudSoft();
    }

    refreshHudSoft() {
        // actualiza só o relógio / pausa, a ficha pesada vai no refreshHud
        const t = Campaign.tankOf(this.state);
        const el = document.getElementById('shellCount');
        if (el && t) {
            el.textContent = t.gunEmpty || t.shells <= 0 ? 'CANHÃO VAZIO (0)' : String(t.shells);
            el.classList.toggle('empty', !!(t.gunEmpty || t.shells <= 0));
        }
        const clock = document.getElementById('timeLeft');
        if (clock) {
            const sec = Math.max(0, Math.floor(this.elapsed));
            clock.textContent = String(Math.floor(sec / 60)).padStart(2, '0') + ':' + String(sec % 60).padStart(2, '0');
        }
        const phase = document.getElementById('phase');
        if (phase) phase.textContent = this.gameOver ? 'Fase: Encerrada' : this.paused ? 'Fase: Pausa' : 'Fase: Combate';
    }

    refreshHud() {
        this.refreshHudSoft();
        this.applyStone();
        const list = document.getElementById('teamList');
        if (list) {
            const mine = this.state.units.filter(u => u.side === 'Germany');
            const sig = mine.map(u => [u.id, u.alive, u.surrendered, Math.round(u.health), u.order, this.selected && this.selected.id].join()).join('|');
            if (list.dataset.sig !== sig) {
                list.dataset.sig = sig;
                list.innerHTML = '';
                mine.forEach(u => {
                    const row = document.createElement('button');
                    row.type = 'button';
                    row.className = 'team-row' + (this.selected === u ? ' selected' : '') + (!u.present ? ' away' : '');
                    const cv = document.createElement('canvas');
                    cv.width = 48; cv.height = 32; cv.className = 'team-portrait';
                    if (typeof Sprites !== 'undefined') {
                        if (u.type === 'tank') {
                            const c = cv.getContext('2d');
                            c.fillStyle = '#1a1a14'; c.fillRect(0, 0, 48, 32);
                            Sprites.drawTank(c, Object.assign({}, u, { x: 0.5, y: 0.35, facing: 0 }), 48);
                        } else Sprites.drawTeamPortrait(cv.getContext('2d'), u, 48, 32);
                    }
                    const st = u.surrendered ? { label: 'Rendido', color: '#e04030' }
                        : !u.alive ? { label: 'Caído', color: '#e04030' }
                            : !u.present ? { label: 'Em trânsito', color: '#d0c020' }
                                : { label: Campaign.moraleLabel(u), color: Campaign.moraleState(u) === 'ok' ? '#3cfc3c' : '#e8c040' };
                    const meta = document.createElement('span');
                    meta.className = 'team-meta';
                    meta.innerHTML = `<b>${u.leader}</b><em style="color:${st.color}">${st.label}</em>`;
                    row.appendChild(cv); row.appendChild(meta);
                    if (u.present && u.alive && !u.surrendered) {
                        row.addEventListener('click', () => {
                            this.selected = u;
                            this.centerOn(u.x, u.y);
                            this.refreshHud();
                        });
                    }
                    list.appendChild(row);
                });
            }
        }
        const info = document.getElementById('unitInfo');
        const idEl = document.getElementById('unitId');
        const u = this.selected;
        if (idEl) idEl.textContent = u ? u.leader : '—';
        if (info) {
            if (!u) info.textContent = 'Nenhuma unidade seleccionada.\n\nClique numa esquadra sua ou no Panzer.';
            else {
                const lines = [
                    `${u.rank} ${u.leader}`,
                    u.origin,
                    u.type === 'tank' ? `Panzer IV «${u.name}»` : `Esquadra (${u.type})`,
                    `Vida: ${Math.round(u.health)}%`,
                    `Moral: ${Campaign.moraleLabel(u)} (${Math.round(u.morale)})`,
                    `Fadiga: ${Math.round(u.fatigue * 100)}%`,
                    u.type === 'tank' ? `Canhão: ${u.shells}/${Campaign.TANK_SHELLS}${u.gunEmpty ? ' — VAZIO' : ''}` : `Munição: ${Math.round(u.ammo)}%`
                ];
                info.textContent = lines.join('\n');
            }
        }
        if (typeof Sprites !== 'undefined') {
            const p = document.getElementById('unitPortrait');
            if (p) {
                const c = p.getContext('2d');
                if (u && u.type === 'tank') {
                    c.fillStyle = '#1a1a14'; c.fillRect(0, 0, p.width, p.height);
                    Sprites.drawTank(c, Object.assign({}, u, { x: 0.7, y: 0.5, facing: 0 }), 56);
                } else Sprites.drawPortrait(c, u, p.width, p.height);
            }
        }
        const sheet = document.getElementById('soldierSheet');
        if (sheet) {
            if (!u) sheet.innerHTML = '<p class="sheet-empty">Seleccione uma esquadra.</p>';
            else if (u.type === 'tank') {
                sheet.innerHTML = `<div class="sheet-row"><span class="sn">${u.leader}</span><span class="sr">Comandante</span><span class="sw">KwK 40 L/48</span><span class="cell ${u.gunEmpty ? 'bad' : 'ok'}">${u.shells} granadas</span></div>`;
            } else if (typeof Sprites !== 'undefined') {
                const rows = Sprites.soldierSheet(u);
                sheet.innerHTML = rows.map(r => `<div class="sheet-row ${r.alive ? '' : 'casualty'}"><span class="sn">${r.name}</span><span class="sr">${r.role}</span><span class="cell ok">${r.stance}</span></div>`).join('');
            }
        }
        this.drawMiniMap();
    }

    drawMiniMap() {
        const c = document.getElementById('miniMap');
        if (!c) return;
        const ctx = c.getContext('2d');
        if (typeof Sprites !== 'undefined') Sprites.crisp(ctx);
        const sx = c.width / this.map.width, sy = c.height / this.map.height;
        for (let y = 0; y < this.map.height; y++) {
            for (let x = 0; x < this.map.width; x++) {
                const t = this.map.terrain[y][x];
                ctx.fillStyle = t === 'water' ? '#1a4a64' : t === 'sand' ? '#c4b078' : t === 'dune' ? '#a09060'
                    : t === 'boardwalk' ? '#8a6a38' : t === 'road' ? '#3a3a3a'
                        : t === 'shop' ? '#8a4a22' : t === 'cottage' ? '#6a5a38' : t === 'brick' ? '#7a3a2a' : '#4a6a30';
                ctx.fillRect(Math.floor(x * sx), Math.floor(y * sy), Math.ceil(sx), Math.ceil(sy));
            }
        }
        this.fieldUnits().forEach(u => {
            if (!u.alive && !u.surrendered) return;
            ctx.fillStyle = u.side === 'Germany' ? '#fc3c3c' : '#3cfc3c';
            ctx.fillRect(Math.floor(u.x * sx), Math.floor(u.y * sy), 2, 2);
        });
        ctx.strokeStyle = '#ffff00'; ctx.lineWidth = 1;
        const vx = this.viewportX / (this.tileSize * this.zoomLevel);
        const vy = this.viewportY / (this.tileSize * this.zoomLevel);
        const vw = this.canvas.width / (this.tileSize * this.zoomLevel);
        const vh = this.canvas.height / (this.tileSize * this.zoomLevel);
        ctx.strokeRect(vx * sx, vy * sy, vw * sx, vh * sy);
    }

    applyStone() {
        if (this.stoneReady || typeof Sprites === 'undefined') return;
        const url = Sprites.stoneDataURL();
        if (!url) return;
        document.documentElement.style.setProperty('--stone', 'url(' + url + ')');
        this.stoneReady = true;
    }

    log(msg) {
        const t = String(Math.floor(this.elapsed / 60)).padStart(2, '0') + ':' + String(Math.floor(this.elapsed % 60)).padStart(2, '0');
        this.logEntries.unshift({ time: t, message: msg });
        if (this.logEntries.length > 40) this.logEntries.pop();
        const el = document.getElementById('battleLog');
        if (!el) return;
        el.innerHTML = '';
        this.logEntries.forEach(e => {
            const d = document.createElement('div');
            if (/VAZIO|abatido|rendeu/.test(e.message)) d.className = 'log-hit';
            else if (/tomou|encerrada|Missão/.test(e.message)) d.className = 'log-alert';
            else d.className = 'log-move';
            const s = document.createElement('span'); s.className = 'log-time'; s.textContent = e.time;
            d.appendChild(s); d.appendChild(document.createTextNode(e.message));
            el.appendChild(d);
        });
    }

    notify(text) {
        const toast = document.getElementById('toast');
        if (!toast) return;
        toast.textContent = text;
        toast.classList.add('show');
        clearTimeout(this.toastTimer);
        this.toastTimer = setTimeout(() => toast.classList.remove('show'), 2400);
    }
}

window.addEventListener('load', () => {
    window.game = new SalisburyGame();
    window.Campaign = Campaign;
});
