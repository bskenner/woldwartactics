// Laço em tempo real da Missão 1 — Ocean Front. O jogador escolhe o lado; o outro é da IA.
// Cada batalha dura Campaign.BATTLE_SECONDS (15 minutos) e a pausa é no Espaço.
class SalisburyGame {
    constructor() {
        this.canvas = document.getElementById('gameCanvas');
        this.ctx = this.canvas.getContext('2d');
        this.tileSize = 48;
        this.zoomLevel = 1;
        this.viewportX = 0;
        this.viewportY = 0;
        this.map = new SalisburyMap(40, 24, this.tileSize);
        this.side = 'Germany';
        this.enemy = 'Allies';
        this.state = Campaign.initialState(this.side);
        this.placeUnits();
        this.selected = null;
        this.currentAction = 'move';
        this.paused = true;
        this.phase = 'select';
        this.effects = [];
        this.orderLines = [];
        this.elapsed = 0;
        this.lastTs = 0;
        this.dragMoved = false;
        this.gameOver = false;
        this.endReason = '';
        this.winner = null;
        this.toastTimer = null;
        this.stoneReady = false;
        this.logEntries = [];
        this.lastAiCannon = -99;
        this.visible = new Set();
        this.hover = null;
        this._visAcc = 0;
        this.keys = new Set();
        this.pointerOnCanvas = false;
        this.pointerPx = null;
        this.smokes = [];
        this.lastClickAt = 0;
        this._ignoreNextClick = false;
        this.updateCanvasSize();
        this.setupEvents();
        this.centerOn(24, 12);
        this.showSideSelect();
        this.loop = this.loop.bind(this);
        requestAnimationFrame(this.loop);
        this.draw();
        this.refreshHud();
    }

    // ---- lados -------------------------------------------------------------
    sideLabel(side) { return Campaign.SIDE_INFO[side || this.side].label; }

    showSideSelect() {
        this.phase = 'select';
        this.paused = true;
        const ov = document.getElementById('sideOverlay');
        if (!ov) return;
        ['Germany', 'Allies'].forEach(side => {
            const btn = ov.querySelector(`.side-choice[data-side="${side}"]`);
            const info = Briefings.SIDES[side];
            btn.querySelectorAll('[data-k]').forEach(el => { el.textContent = info[el.dataset.k]; });
            if (typeof CC1Art !== 'undefined') CC1Art.drawEmblem(btn.querySelector('canvas'), side);
            const save = document.getElementById(side === 'Germany' ? 'saveGermany' : 'saveAllies');
            let st = null;
            try { st = Campaign.deserialize(localStorage.getItem(Campaign.storageKey(side))); } catch (e) { st = null; }
            if (save) {
                if (st) {
                    const last = (st.history || [])[st.history.length - 1];
                    save.textContent = `Campanha gravada: próxima missão ${st.nextMission}` + (last ? ` · última: ${last.outcome}` : '') + '.';
                } else save.textContent = 'Nenhuma campanha gravada.';
            }
        });
        ov.hidden = false;
    }

    chooseSide(side) {
        this.side = side === 'Allies' ? 'Allies' : 'Germany';
        this.enemy = Campaign.enemyOf(this.side);
        this.state = Campaign.initialState(this.side);
        this.map = new SalisburyMap(40, 24, this.tileSize);
        this.placeUnits();
        this.selected = null;
        this.elapsed = 0;
        this.gameOver = false;
        this.logEntries = [];
        this.smokes = [];
        this.effects = [];
        this.orderLines = [];
        this.visible = new Set();
        this._visInit = false;
        this.closeActionMenu();
        const ov = document.getElementById('sideOverlay');
        if (ov) ov.hidden = true;
        document.getElementById('windowTitle').textContent = `${this.sideLabel()} — Salisbury Beach, 1945`;
        document.getElementById('currentPlayer').textContent = 'Jogador: ' + this.sideLabel();
        const tank = Campaign.SIDE_INFO[this.side];
        document.getElementById('shellLabel').textContent = tank.tankName;
        if (this.side === 'Allies') this.centerOn(14, 12);
        else this.centerOn(26, 12);
        const team = document.getElementById('teamList');
        if (team) team.dataset.sig = '';
        this.showBriefing();
        this.refreshHud();
    }

    mine(u) { return u.side === this.side; }

    fieldUnits() {
        return this.state.units.filter(u => u.present && (u.alive || u.surrendered));
    }

    placeUnits() {
        const spots = {
            elsbeth: [29, 12], reinhardt: [28, 10], voigt: [28, 14], kruger: [27, 12],
            riley: [9, 9], pavone: [20, 8], miller: [9, 15]
        };
        // a IA americana alterna o posto avançado do Pavone (cottage norte ou sul), como no CC
        if (this.side === 'Germany' && Math.random() < 0.5) spots.pavone = [20, 16];
        this.state.units.forEach(u => {
            const p = spots[u.id];
            if (p && u.present) { u.x = p[0]; u.y = p[1]; }
            if (u.side === 'Allies') u.kit = 'us';
            u.px = u.x; u.py = u.y;
            u.home = { x: u.x, y: u.y };
            u.facing = u.side === 'Germany' ? Math.PI : 0;
            u.order = 'defend';
            u.dest = null;
            u.path = null;
        });
    }

    showBriefing() {
        this.phase = 'briefing';
        this.paused = true;
        const b = Briefings.MISSION1[this.side];
        document.getElementById('briefingHeader').textContent = b.header;
        document.getElementById('briefingTitle').textContent = b.title;
        document.getElementById('briefingText').innerHTML = b.html;
        const el = document.getElementById('briefingOverlay');
        if (el) el.hidden = false;
    }

    // Depois do briefing vem o posicionamento, como no Close Combat: o relógio fica parado
    // e o jogador arruma os grupos na sua zona antes de iniciar a batalha.
    startMission() {
        const el = document.getElementById('briefingOverlay');
        if (el) el.hidden = true;
        this.enterDeploy();
    }

    enterDeploy() {
        this.phase = 'deploy';
        this.paused = true;
        this.elapsed = 0;
        this.visible = new Set();
        this._visInit = false;
        this.currentAction = 'move';
        this.highlightAction('move');
        const z = Campaign.DEPLOY_ZONES[this.side];
        this.centerOn(Math.round((z.x0 + z.x1) / 2), 12);
        const mine = this.commandableTeams();
        if (!this.selected || !this.mine(this.selected)) this.selected = mine.find(u => u.type !== 'tank') || mine[0] || null;
        const banner = document.getElementById('deployBanner');
        if (banner) banner.hidden = false;
        this.log('QG', 'Posicionamento: arraste os grupos dentro da zona sombreada. Enter inicia a batalha.', 'yellow');
        this.notify('Posicione as tropas na zona sombreada e clique em Iniciar batalha.');
        this.refreshHud();
    }

    startBattle() {
        if (this.phase !== 'deploy') return;
        const banner = document.getElementById('deployBanner');
        if (banner) banner.hidden = true;
        this.closeActionMenu();
        this.state.units.forEach(u => {
            if (!u.present) return;
            u.home = { x: u.x, y: u.y };
            u.dest = null;
            u.path = null;
        });
        this.phase = 'battle';
        this.paused = false;
        this.elapsed = 0;
        const pauseBtn = document.getElementById('pauseBtn');
        if (pauseBtn) pauseBtn.textContent = 'Pausar';
        this.computeVisibility();
        this._visInit = true;
        this.notify('Batalha iniciada — 15 minutos no relógio.');
        if (this.side === 'Germany') {
            this.log('Kampfgruppe', 'Missão 1 — Ocean Front. Avançar da areia.', 'yellow');
            this.log('Elsbeth', `Canhão: ${Campaign.TANK_SHELLS} projéteis. Sem desperdício.`, 'white');
        } else {
            this.log('Guarda Estadual', 'Missão 1 — Ocean Front. Manter o Kelly\'s e o Frolics.', 'yellow');
            this.log('QG', 'Sem blindados. O Sherman continua em Newburyport.', 'white');
        }
        this.refreshHud();
    }

    // ---- laço --------------------------------------------------------------
    loop(ts) {
        const dt = this.lastTs ? Math.min(0.05, (ts - this.lastTs) / 1000) : 0.016;
        this.lastTs = ts;
        this.scrollCamera(dt);
        if (this.phase === 'battle' && !this.paused && !this.gameOver) this.update(dt);
        this.draw();
        requestAnimationFrame(this.loop);
    }

    update(dt) {
        if (this.paused || this.gameOver || this.phase !== 'battle') return;
        this.elapsed += dt;
        if (this.elapsed >= Campaign.BATTLE_SECONDS) {
            this.elapsed = Campaign.BATTLE_SECONDS;
            this.endByTimeout();
            return;
        }
        this.fieldUnits().forEach(u => {
            if (!u.alive) return;
            Campaign.decaySuppression(u, dt);
            Campaign.recoverMorale(u, dt, this.elapsed - (u.lastHitAt != null ? u.lastHitAt : -99));
            const running = u.order === 'run' || u.order === 'retreat';
            const moving = !!u.dest && Campaign.moveSpeedMps(u, null) > 0;
            const sneaking = moving && u.order === 'sneak';
            const crawling = moving && !running && !sneaking && (u.order === 'hide' || (u.suppression || 0) >= 40);
            Campaign.applyFatigue(u, moving ? (running ? true : sneaking ? 'sneak' : crawling ? 'crawl' : 'walk') : false, dt);
            if (u.cooldown > 0) u.cooldown -= dt;
            this.stepMove(u, dt);
            u.inside = this.isInside(u);
            const ms = Campaign.moraleState(u);
            if (u._ms && ms !== u._ms && (this.mine(u) || this.visible.has(u.id))) {
                if (ms === 'panic') this.log(this.teamName(u), `${this.teamName(u)} está em pânico!`, 'red');
                else if (ms === 'pinned') this.log(this.teamName(u), `${this.teamName(u)} está imobilizado!`, 'red');
                else if (ms === 'ok' && (u._ms === 'pinned' || u._ms === 'panic')) this.log(this.teamName(u), 'Recuperou o controle.', 'green');
            }
            u._ms = ms;
        });
        this.smokes = this.smokes.filter(c => c.until > this.elapsed);
        if (this.map) { this.map.smokes = this.smokes; this.map.smokeNow = this.elapsed; }
        this._visAcc += dt;
        if (this._visAcc >= 0.25) { this._visAcc = 0; this.computeVisibility(); }
        this.tickAi(dt);
        this.checkObjectives();
        this.checkEnd();
        this.effects.forEach(e => { e.life -= 1; });
        this.effects = this.effects.filter(e => e.life > 0);
        this.orderLines.forEach(l => { l.life -= 1; });
        this.orderLines = this.orderLines.filter(l => l.life > 0);
    }

    // Inimigos só aparecem no mapa quando algum grupo seu tem linha de visão (ou logo depois de atirarem).
    computeVisibility() {
        const vis = new Set();
        const mine = this.state.units.filter(m => this.mine(m) && m.present && m.alive && !m.surrendered);
        this.state.units.forEach(u => {
            if (this.mine(u) || !u.present) return;
            if ((u.revealUntil || 0) > this.elapsed) { vis.add(u.id); return; }
            // quem avança com cuidado só é notado de perto (ou logo depois de atirar)
            if (mine.some(m => Campaign.canDetect(this.map, m, u, this.elapsed))) vis.add(u.id);
        });
        this.visible = vis;
        return vis;
    }

    seen(u) {
        if (this.mine(u)) return true;
        if (this.phase === 'deploy') return false; // no posicionamento o inimigo não aparece
        if (this.phase === 'debrief' || this.phase === 'mission2' || this.phase === 'select') return true;
        return this.visible.has(u.id);
    }

    isInside(u) {
        const t = Campaign.terrainAt(this.map, u.x, u.y);
        return t === 'shop' || t === 'cottage' || t === 'brick' || t === 'interior';
    }

    // Custo de cada casa para o caminho: o tanque prefere estrada; a infantaria evita areia fofa.
    tileCost(u, x, y) {
        const t = Campaign.terrainAt(this.map, x, y);
        if (u.type === 'tank') return t === 'road' ? 1 : (t === 'sand' || t === 'dune') ? 2.4 : 1.7;
        return t === 'dune' ? 1.4 : t === 'trees' ? 1.25 : t === 'sand' ? 1.15 : 1;
    }

    // A* em 8 direções (sem cortar quina de obstáculo) e depois "puxa o barbante" para
    // o grupo andar em linhas retas contínuas, não de casa em casa.
    planPath(u, dest) {
        const W = this.map.width, H = this.map.height;
        const sx = u.x, sy = u.y, gx = dest.x, gy = dest.y;
        if (!this.map.passable(u, gx, gy)) return null;
        if (sx === gx && sy === gy) return [{ x: gx, y: gy }];
        const idx = (x, y) => y * W + x;
        const g = new Float64Array(W * H).fill(Infinity);
        const from = new Int32Array(W * H).fill(-1);
        const closed = new Uint8Array(W * H);
        const open = [];
        const h = (x, y) => Math.hypot(x - gx, y - gy);
        g[idx(sx, sy)] = 0;
        open.push({ x: sx, y: sy, f: h(sx, sy) });
        const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
        let found = false, guard = 0;
        while (open.length && guard++ < 4000) {
            let bi = 0;
            for (let i = 1; i < open.length; i++) if (open[i].f < open[bi].f) bi = i;
            const cur = open.splice(bi, 1)[0];
            const ci = idx(cur.x, cur.y);
            if (closed[ci]) continue;
            closed[ci] = 1;
            if (cur.x === gx && cur.y === gy) { found = true; break; }
            for (const [dx, dy] of dirs) {
                const nx = cur.x + dx, ny = cur.y + dy;
                if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
                if (!this.map.passable(u, nx, ny)) continue;
                if (dx && dy && (!this.map.passable(u, cur.x + dx, cur.y) || !this.map.passable(u, cur.x, cur.y + dy))) continue;
                const ni = idx(nx, ny);
                if (closed[ni]) continue;
                const step = (dx && dy ? Math.SQRT2 : 1) * this.tileCost(u, nx, ny);
                const ng = g[ci] + step;
                if (ng < g[ni]) {
                    g[ni] = ng;
                    from[ni] = ci;
                    open.push({ x: nx, y: ny, f: ng + h(nx, ny) });
                }
            }
        }
        if (!found) return null;
        const cells = [];
        for (let i = idx(gx, gy); i !== -1 && i !== idx(sx, sy); i = from[i]) cells.unshift({ x: i % W, y: Math.floor(i / W) });
        // suaviza: pula pontos intermediários quando o trecho reto é transitável
        const out = [];
        let ax = u.px, ay = u.py, k = 0;
        while (k < cells.length) {
            let far = k;
            for (let j = cells.length - 1; j > k; j--) {
                if (this.segmentClear(u, ax, ay, cells[j].x, cells[j].y)) { far = j; break; }
            }
            out.push(cells[far]);
            ax = cells[far].x; ay = cells[far].y;
            k = far + 1;
        }
        return out;
    }

    segmentClear(u, x0, y0, x1, y1) {
        const d = Math.hypot(x1 - x0, y1 - y0);
        const n = Math.max(1, Math.ceil(d / 0.2));
        let lastCost = null;
        for (let i = 0; i <= n; i++) {
            const x = Math.round(x0 + (x1 - x0) * i / n), y = Math.round(y0 + (y1 - y0) * i / n);
            if (!this.map.passable(u, x, y)) return false;
            // o tanque não larga a estrada para cortar caminho pela areia
            if (u.type === 'tank') {
                const c = this.tileCost(u, x, y);
                if (lastCost === 1 && c > 1 && i < n) return false;
                lastCost = c;
            }
        }
        return true;
    }

    // Movimento contínuo em metros por segundo (escala do Close Combat), seguindo o caminho.
    stepMove(u, dt) {
        if (!u.dest || u.surrendered) return;
        const look = Campaign.moraleState(u);
        if (look === 'pinned' && u.order !== 'retreat') return;
        const key = u.dest.x + ',' + u.dest.y;
        if (!u.path || u._pathKey !== key) {
            u._pathKey = key;
            u.path = this.planPath(u, u.dest);
            if (!u.path) {
                if (this.mine(u)) this.notify('Sem caminho até lá.');
                u.dest = null;
                if (['move', 'run', 'sneak'].includes(u.order)) u.order = 'defend';
                return;
            }
        }
        const terr = Campaign.terrainAt(this.map, u.x, u.y);
        let remaining = Campaign.moveSpeed(u, terr) * dt;
        let guard = 0;
        while (remaining > 1e-6 && u.path.length && guard++ < 8) {
            const wp = u.path[0];
            if (u.path.length === 1) {
                // destino ocupado por outro grupo: para na casa livre mais próxima
                const occ = this.unitAt(wp.x, wp.y);
                if (occ && occ !== u && Math.hypot(wp.x - u.px, wp.y - u.py) < 1.6) {
                    const alt = this.findOpenTile(u, wp.x, wp.y, 2);
                    if (alt && (alt.x !== wp.x || alt.y !== wp.y)) {
                        if (this.mine(u) && this.elapsed - (u._blockMsg || -99) > 6) {
                            u._blockMsg = this.elapsed;
                            this.log(this.teamName(u), 'Destino ocupado — parando ao lado.', 'orange');
                        }
                        u.dest = alt;
                        u._pathKey = alt.x + ',' + alt.y;
                        u.path = [alt];
                        continue;
                    }
                    u.path = [];
                    break;
                }
            }
            const dx = wp.x - u.px, dy = wp.y - u.py, d = Math.hypot(dx, dy);
            if (d > 1e-6) u.facing = Math.atan2(dy, dx);
            if (d <= remaining) { u.px = wp.x; u.py = wp.y; remaining -= d; u.path.shift(); }
            else { u.px += dx / d * remaining; u.py += dy / d * remaining; remaining = 0; }
        }
        u.x = Math.round(u.px); u.y = Math.round(u.py);
        if (!u.path.length) {
            u.dest = null;
            u.path = null;
            if (['move', 'run', 'sneak'].includes(u.order)) u.order = 'defend';
        }
        this.tryCapture(u);
    }

    unitAt(x, y) {
        return this.fieldUnits().find(u => u.alive && !u.surrendered && u.x === x && u.y === y);
    }

    teamName(u) {
        if (u.type === 'tank') return u.name;
        const parts = u.leader.split(' ');
        return parts[parts.length - 1];
    }

    tryCapture(u) {
        if (!u.alive || u.surrendered) return;
        this.map.objectives.forEach(o => {
            if (o.x === u.x && o.y === u.y && o.owner !== u.side) {
                o.owner = u.side;
                this.log(this.teamName(u), `Tomou ${o.name}.`, 'yellow');
            }
        });
    }

    // ---- IA ----------------------------------------------------------------
    tickAi(dt) {
        if (!this._aiAcc) this._aiAcc = 0;
        this._aiAcc += dt;
        if (this._aiAcc < 0.45) return;
        this._aiAcc = 0;
        this.state.units.filter(u => u.side === this.enemy && u.present && u.alive && !u.surrendered).forEach(u => {
            const enemy = this.nearestEnemy(u);
            const near = enemy && Campaign.distMeters(u, enemy) <= Campaign.CLOSE_RANGE_M;
            Campaign.checkSurrender(u, { enemyWithin2: near });
            if (u.surrendered) {
                this.log(this.teamName(u), 'Rendeu-se!', 'red');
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
            if (u.side === 'Allies') this.defenderAi(u, enemy);
            else this.attackerAi(u, enemy);
        });
        this.autoFire();
    }

    // Pode abrir fogo por conta própria? Só dentro do alcance eficaz (o máximo fica para ordens).
    canEngage(u, enemy) {
        if (!enemy) return false;
        const chk = Campaign.canShoot(this.map, u, enemy);
        return chk.ok && chk.dist <= Campaign.effectiveMeters(u);
    }

    // Como no CC: os grupos do jogador respondem ao fogo sozinhos, priorizam quem atirou neles
    // e, sob fogo pesado no aberto, procuram a cobertura mais próxima.
    // O canhão do tanque nunca dispara sem ordem — cada granada é decisão do jogador.
    autoFire() {
        this.state.units.filter(u => this.mine(u) && u.present && u.alive && !u.surrendered && u.type !== 'tank').forEach(u => {
            const look = Campaign.moraleState(u);
            if (look === 'panic') return;
            if (!u.dest && !u.inside && (u.suppression || 0) >= 45 && (u.order === 'defend' || u.order === 'hide')
                && this.elapsed - (u._coverSeek || -99) > 20) {
                u._coverSeek = this.elapsed;
                const t = Campaign.terrainAt(this.map, u.x, u.y);
                if (!['dune', 'trees'].includes(t)) {
                    const cover = this.nearestCover(u, 3);
                    if (cover) {
                        u.order = 'move';
                        u.dest = cover;
                        this.log(this.teamName(u), 'Sob fogo — buscando cobertura!', 'orange');
                        return;
                    }
                }
            }
            if (look === 'pinned') return;
            if (u.cooldown > 0 || u.order === 'run' || u.order === 'retreat') return;
            // com cuidado: não atira enquanto avança, a menos que tenha levado fogo há pouco
            if (u.order === 'sneak' && u.dest && this.elapsed - (u.lastHitAt || -99) > 4) return;
            const att = u.lastAttacker && this.state.units.find(o => o.id === u.lastAttacker);
            const enemy = att && this.elapsed - (u.lastHitAt || -99) < 20 && this.canEngage(u, att) ? att : this.nearestEnemy(u);
            if (!enemy) return;
            // emboscada: segura o fogo até o inimigo chegar a 60 m (ou abrir fogo contra ela)
            if (u.order === 'hide' && Campaign.distMeters(u, enemy) > 60 && this.elapsed - (u.lastHitAt || -99) > 3) return;
            if (this.canEngage(u, enemy)) this.resolveShot(u, enemy);
        });
    }

    defenderAi(u, enemy) {
        if (enemy && this.canEngage(u, enemy) && u.cooldown <= 0) {
            this.resolveShot(u, enemy);
            if (!u.dest) u.order = 'defend';
            return;
        }
        const close = enemy && Campaign.distMeters(u, enemy) <= Campaign.effectiveMeters(u) + 50;
        // procura um teto ou uma mata vizinha quando o inimigo se aproxima
        if (close && !u.dest && !u.inside) {
            const cover = this.nearestCover(u, 4);
            if (cover && (cover.x !== u.x || cover.y !== u.y)) {
                u.order = 'move';
                u.dest = cover;
                return;
            }
        }
        if (!enemy || !close) {
            if (u.x !== u.home.x || u.y !== u.home.y) {
                u.order = 'move';
                u.dest = { x: u.home.x, y: u.home.y };
            } else u.order = 'defend';
        } else if (!u.dest) u.order = 'defend';
    }

    nearestCover(u, radius) {
        let best = null, bestD = 99;
        const r = radius || 4;
        for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
            const x = u.x + dx, y = u.y + dy;
            if (!this.map.passable(u, x, y) || this.unitAt(x, y)) continue;
            const t = Campaign.terrainAt(this.map, x, y);
            if (!['shop', 'cottage', 'brick', 'interior', 'trees', 'dune'].includes(t)) continue;
            const d = Math.abs(dx) + Math.abs(dy);
            if (d < bestD) { bestD = d; best = { x, y }; }
        }
        return best;
    }

    // procura um tile transitável e livre perto de (x, y), para a IA não parar no primeiro obstáculo
    findOpenTile(u, x, y, radius) {
        const r = radius || 3;
        const opts = [];
        for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
            const tx = x + dx, ty = y + dy;
            if (!this.map.passable(u, tx, ty)) continue;
            if (this.unitAt(tx, ty) && !(tx === u.x && ty === u.y)) continue;
            opts.push({ x: tx, y: ty, d: Math.abs(dx) + Math.abs(dy) });
        }
        opts.sort((a, b) => a.d - b.d);
        return opts.length ? { x: opts[0].x, y: opts[0].y } : null;
    }

    // Ataque em lanços: avança alguns metros, para, observa e atira; nunca corre direto ao objetivo.
    attackerAi(u, enemy) {
        const canFire = enemy && (u.type === 'tank' ? Campaign.canShoot(this.map, u, enemy).ok : this.canEngage(u, enemy));
        if (canFire && u.type !== 'tank' && u.dest && !u._stoppedFor) {
            // contato: o grupo para e responde ao fogo antes de seguir
            u.dest = null;
            u._bounding = false;
            u._stoppedFor = true;
            u.holdUntil = this.elapsed + 10 + CC1Art.hash(u.x, u.y, 7) * 8;
        }
        if (canFire && u.cooldown <= 0) {
            if (u.type === 'tank') {
                // a IA também poupa granadas: só depois de 30 s, a curta distância, uma a cada 40 s
                if (Campaign.distMeters(u, enemy) <= 300 && this.elapsed >= 30 && this.elapsed - this.lastAiCannon >= 40) {
                    this.lastAiCannon = this.elapsed;
                    this.resolveShot(u, enemy);
                    return;
                }
            } else {
                this.resolveShot(u, enemy);
                return;
            }
        }
        if (u._bounding && !u.dest) {
            u._bounding = false;
            u.holdUntil = this.elapsed + 16 + CC1Art.hash(u.x, u.y, 3) * 16;
        }
        if (u.holdUntil && this.elapsed < u.holdUntil) { if (!u.dest) u.order = 'defend'; return; }
        if ((u.suppression || 0) >= 35) return;
        if (u.dest) return;
        u._stoppedFor = false;
        const goals = { reinhardt: 'kellys', kruger: 'frolics' };
        let target = null;
        // depois de 4 minutos, ou se os grupos de assalto caírem, o MG e o tanque também avançam
        const assault = this.state.units.filter(o => o.side === 'Germany' && o.present && o.alive && !o.surrendered && (o.id === 'reinhardt' || o.id === 'kruger'));
        const late = this.elapsed > 480;
        if (u.type === 'tank') target = late ? { x: 12, y: 12 } : { x: 21, y: 12 };
        else if (u.id === 'voigt' && !late) target = { x: 23, y: 10 };
        else {
            const want = this.map.objectives.find(o => o.id === goals[u.id] && o.owner !== 'Germany')
                || this.map.objectives.find(o => o.owner !== 'Germany');
            if (want) target = { x: want.x, y: want.y };
        }
        if (!target || (u.x === target.x && u.y === target.y)) { u.order = 'defend'; return; }
        // próximo lanço: 3 a 4 casas na direção do objetivo
        const span = u.x - target.x;
        let next = target;
        if (Math.abs(span) > 4) {
            const nx = u.x - Math.sign(span) * (3 + Math.round(CC1Art.hash(u.x, u.y, 11)));
            const ny = Math.round(u.y + (target.y - u.y) * (Math.abs(u.x - nx) / Math.abs(span)));
            if (this.map.passable(u, nx, ny) && !this.unitAt(nx, ny)) next = { x: nx, y: ny };
        }
        if (!this.map.passable(u, next.x, next.y) || this.unitAt(next.x, next.y)) {
            const alt = this.findOpenTile(u, next.x, next.y, 3) || this.findOpenTile(u, u.x + Math.sign((next.x || u.x) - u.x), u.y, 2);
            if (!alt) return;
            next = alt;
        }
        u.order = 'move';
        u.dest = { x: next.x, y: next.y };
        u._bounding = true;
    }

    nearestEnemy(u) {
        let best = null, bestD = Infinity;
        this.fieldUnits().forEach(o => {
            if (o.side === u.side || !o.alive || o.surrendered) return;
            if (!Campaign.canDetect(this.map, u, o, this.elapsed)) return;
            const d = Campaign.distMeters(u, o);
            if (d < bestD) { bestD = d; best = o; }
        });
        return best;
    }

    // ---- fogo --------------------------------------------------------------
    resolveShot(shooter, target) {
        const chk = Campaign.canShoot(this.map, shooter, target);
        if (!chk.ok) {
            if (this.mine(shooter)) this.notify(chk.reason);
            return false;
        }
        let emptyNote = false;
        const who = this.teamName(shooter), tgt = this.teamName(target);
        shooter.lastFire = this.elapsed;
        shooter.revealUntil = this.elapsed + 3; // quem atira se revela (inclusive quem avançava com cuidado)
        if (this.mine(shooter)) this.addEffect('fireline', { x0: shooter.x, y0: shooter.y, x1: target.x, y1: target.y, life: 50 });
        if (shooter.type === 'tank') {
            const r = Campaign.fireCannon(shooter);
            Campaign.syncTankShells(this.state);
            if (!r.fired) {
                if (this.mine(shooter)) this.notify('Canhão vazio.');
                this.refreshHud();
                return false;
            }
            emptyNote = r.empty;
            this.log(who, `Canhão ${r.shells + 1} → ${r.shells}${r.empty ? ' — CANHÃO VAZIO.' : ' projéteis.'}`, r.empty ? 'red' : 'white');
        } else {
            // munição por rajada: ~200 rajadas de fuzil e ~285 de metralhadora para os 15 minutos
            shooter.ammo = Math.max(0, (shooter.ammo || 0) - (shooter.type === 'mg' ? 0.35 : 0.5));
        }
        const meters = chk.dist != null ? chk.dist : Campaign.distMeters(shooter, target);
        // dano esperado (distância, cobertura, movimento, fadiga) com variação de rajada a rajada
        const dmg = Campaign.shotDamage(shooter, target, { meters, map: this.map }) * (0.6 + Math.random() * 0.8);
        const w = Campaign.weaponOf(shooter);
        // supressão: mesmo errando, o fogo faz o alvo baixar a cabeça (menos a longa distância)
        const supp = w.suppress * (0.45 + 0.55 * Campaign.rangeFactor(shooter, meters) / 1.25) * (target.inside ? 0.7 : 1) + dmg * 0.4;
        const near = meters <= Campaign.CLOSE_RANGE_M;
        target.lastAttacker = shooter.id;
        target.lastHitAt = this.elapsed;
        const res = Campaign.applyHit(target, dmg, { enemyWithin2: near, suppression: supp });
        this.addEffect('muzzle', { x: shooter.x, y: shooter.y, life: 18 });
        this.addEffect('tracer', { x0: shooter.x, y0: shooter.y, x1: target.x, y1: target.y, side: shooter.side, life: 36 });
        shooter.facing = Math.atan2(target.y - shooter.y, target.x - shooter.x);
        shooter.cooldown = Campaign.fireCooldown(shooter, meters);
        if (shooter.type === 'tank') {
            // granada: cratera nova no terreno e fumaça
            const ts = this.tileSize;
            const seed = Math.floor(this.elapsed * 100) % 9973;
            const jx = (CC1Art.hash(seed, 1, 5) - 0.5) * ts * 0.6, jy = (CC1Art.hash(seed, 2, 5) - 0.5) * ts * 0.6;
            CC1Art.stampCrater(this.map.layer, (target.x + 0.5) * ts + jx, (target.y + 0.5) * ts + jy, seed);
            for (let i = 0; i < 3; i++) this.addEffect('smoke', { x: target.x, y: target.y, ox: jx + (i - 1) * 6, oy: jy + i * 3, life: 220 + i * 40, seed: seed + i });
        }
        if (res.killed) {
            this.addEffect('explosion', { x: target.x, y: target.y, life: 28 });
            this.log(who, `Eliminou ${tgt}.`, 'red');
            this.log(tgt, 'Fora de combate.', 'red');
            if (target.type === 'tank') target.lost = true;
        } else {
            this.addEffect('hit', { x: target.x, y: target.y, life: 12 });
            if (shooter.type !== 'tank' && this.elapsed - (shooter._shotMsg || -99) > 7) {
                shooter._shotMsg = this.elapsed;
                this.log(who, dmg < 2 ? `Disparou contra ${tgt} a ${Campaign.formatMeters(meters)} e errou.` : `Disparou contra ${tgt} a ${Campaign.formatMeters(meters)} e acertou.`, 'green');
            }
            if (res.surrendered) this.log(tgt, 'Rendeu-se sob o fogo!', 'red');
            else if ((target.suppression || 0) >= 40 && this.elapsed - (target._coverMsg || -99) > 8) {
                target._coverMsg = this.elapsed;
                this.log(tgt, 'Abrigando-se do fogo inimigo.', 'orange');
            }
        }
        if (emptyNote && this.mine(shooter)) this.notify(`${shooter.name}: CANHÃO VAZIO. O tanque permanece em campo.`);
        this.refreshHud();
        return true;
    }

    // ---- fim de batalha ----------------------------------------------------
    checkObjectives() {
        this.map.objectives.forEach(o => {
            const here = this.unitAt(o.x, o.y);
            if (here && here.alive && here.side !== o.owner) {
                o.owner = here.side;
                this.log(this.teamName(here), `Tomou ${o.name}.`, 'yellow');
            }
        });
    }

    checkEnd() {
        if (this.gameOver) return;
        const broken = side => {
            const list = this.state.units.filter(u => u.side === side && u.present);
            return list.length > 0 && list.every(u => !u.alive || u.surrendered);
        };
        if (broken('Allies')) this.endMission('A defesa local cedeu — mortos ou rendidos.', 'Germany', 'quebra');
        else if (broken('Germany')) this.endMission('O Kampfgruppe foi destruído ou rendido na praia.', 'Allies', 'quebra');
        else if (this.map.objectives.every(o => o.owner === 'Germany')) this.endMission('Kelly\'s Lunch e Frolics Hall caíram nas mãos alemãs.', 'Germany', 'objetivos');
    }

    endByTimeout() {
        const r = Campaign.resolveTimeout(this.map.objectives);
        const txt = r.winner === 'Germany' ? 'Fim do tempo: os alemães controlam todos os objetivos.'
            : r.winner === 'Allies' ? 'Fim do tempo: a Guarda Estadual manteve o Kelly\'s e o Frolics.'
                : `Fim do tempo: objetivos divididos (${r.held} de ${r.total} com os alemães).`;
        this.endMission(txt, r.winner, 'tempo');
    }

    resupplyNote() {
        return this.side === 'Germany'
            ? 'Nenhuma reposição de projéteis chegou esta noite.'
            : 'Nenhum reforço blindado: o Sherman continua no depósito de Newburyport.';
    }

    endMission(reason, winner, cause) {
        if (this.gameOver) return;
        this.gameOver = true;
        this.paused = true;
        this.winner = winner || 'draw';
        this.endCause = cause || 'ordem';
        this.endReason = reason || 'Ação encerrada.';
        this.log('Fim', 'Batalha encerrada: ' + this.endReason, 'yellow');
        Campaign.syncTankShells(this.state);
        this.state.history.push({
            mission: 1, side: this.side, winner: this.winner, cause: this.endCause,
            outcome: Campaign.outcomeFor(this.side, this.winner), seconds: Math.round(this.elapsed)
        });
        Campaign.afterMission(this.state, 2, this.resupplyNote());
        try {
            localStorage.setItem(Campaign.storageKey(this.side), Campaign.serialize(this.state));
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
        document.getElementById('debriefTitle').textContent = Briefings.DEBRIEF_TITLE[this.side];
        const outcome = Campaign.outcomeFor(this.side, this.winner).toUpperCase();
        document.getElementById('debriefReason').textContent = `${outcome}. ${this.endReason}`;
        const lines = [];
        lines.push(`Tempo de combate: ${Campaign.formatClock(this.elapsed)} de ${Campaign.formatClock(Campaign.BATTLE_SECONDS)}.`);
        if (this.side === 'Germany') {
            const tank = Campaign.tankOf(this.state);
            lines.push(`Elsbeth — projéteis restantes: ${tank.shells}${tank.gunEmpty ? ' (CANHÃO VAZIO)' : ''}${tank.lost ? ' (perdida)' : ''}.`);
        } else {
            lines.push(`Sherman M4A3 — ainda no depósito de Newburyport; entra na missão ${Campaign.SHERMAN_MISSION} com ${Campaign.TANK_SHELLS} granadas.`);
        }
        const presentIds = new Set(this.state.units.filter(u => u.side === this.side && u.present).map(u => u.id));
        const transit = this.state.units.filter(u => u.side === this.side && !u.present && u.alive && u.type !== 'tank');
        lines.push(this.side === 'Germany' ? 'Sobreviventes alemães:' : 'Sobreviventes americanos:');
        note.survivors.filter(s => presentIds.has(s.id)).forEach(s => {
            lines.push(`  ${s.leader} — vida ${Math.round(s.health)}, moral ${Math.round(s.morale)}, fadiga ${Math.round(s.fatigue * 100)}%.`);
        });
        if (transit.length) lines.push('Em trânsito: ' + transit.map(u => u.leader).join(', ') + '.');
        if (note.surrendered.length) lines.push('Rendidos: ' + note.surrendered.map(s => s.leader).join(', ') + '.');
        if (note.fallen.length) lines.push('Caídos: ' + note.fallen.map(s => s.leader).join(', ') + '.');
        const foe = this.state.units.filter(u => u.side === this.enemy && u.present);
        const foeLost = foe.filter(u => !u.alive || u.surrendered);
        lines.push(`Inimigo: ${foe.length - foeLost.length} de ${foe.length} grupos ainda em combate` + (foeLost.length ? ` (fora: ${foeLost.map(u => u.leader).join(', ')}).` : '.'));
        lines.push('');
        lines.push('Próxima missão: As dunas. ' + (note.resupplyNote || ''));
        document.getElementById('debriefStats').textContent = lines.join('\n');
        ov.hidden = false;
        this.refreshHud();
    }

    openMission2() {
        document.getElementById('debriefOverlay').hidden = true;
        let stored = null;
        try { stored = Campaign.deserialize(localStorage.getItem(Campaign.storageKey(this.side))); } catch (e) { stored = null; }
        const st = stored || this.state;
        const lines = [];
        lines.push(`MISSÃO 2 — As dunas (${this.sideLabel()}, ainda não jogável).`);
        lines.push('');
        lines.push('Estado gravado da campanha:');
        if (this.side === 'Germany') {
            const tank = Campaign.tankOf(st);
            lines.push(`  Elsbeth: ${tank ? tank.shells : '?'} projéteis${tank && tank.gunEmpty ? ' — CANHÃO VAZIO' : ''}.`);
            lines.push('  Destino do «Grete»: ainda desconhecido.');
        } else {
            lines.push(`  Sherman: no depósito de Newburyport — chega na missão ${Campaign.SHERMAN_MISSION}, com ${Campaign.TANK_SHELLS} granadas.`);
        }
        lines.push('  Reposição: ' + (st.resupplyNote || 'nada anunciado') + '.');
        (st.units || []).filter(u => u.side === this.side && u.type !== 'tank').forEach(u => {
            const stt = !u.alive ? 'caído' : u.surrendered ? 'rendido' : u.present ? 'em linha' : 'em trânsito';
            lines.push(`  ${u.rank} ${u.leader} (${u.origin}) — ${stt}, fadiga ${Math.round((u.fatigue || 0) * 100)}%.`);
        });
        lines.push('');
        lines.push(Briefings.MISSION2_NOTE[this.side]);
        document.getElementById('mission2Body').textContent = lines.join('\n');
        document.getElementById('mission2Overlay').hidden = false;
        this.phase = 'mission2';
    }

    // ---- ordens ------------------------------------------------------------
    confirmOrder(u, action, extra) {
        const line = Campaign.ORDER_VOICE[action] || 'Entendido!';
        this.log(this.teamName(u), line + (extra ? ' ' + extra : ''), action === 'retreat' ? 'yellow' : 'green');
        this.notify(line);
    }

    canCommand(u) {
        if (!u || !this.mine(u) || !u.present) return { ok: false, reason: 'Selecione um dos seus grupos.' };
        return Campaign.orderAvailability(u, this.map, 'defend');
    }

    highlightAction(action) {
        document.querySelectorAll('#actions button').forEach(btn => {
            const onclick = btn.getAttribute('onclick') || '';
            btn.classList.toggle('selected-action', onclick === `game.setAction('${action}')`);
        });
    }

    setAction(action, opts) {
        if (action === 'cancel') {
            this.cancelOrder();
            return;
        }
        const silent = opts && opts.silent;
        const u = this.selected;
        if (this.phase === 'deploy') return this.setDeployStance(action);
        if (u && this.phase === 'battle' && !this.gameOver) {
            const av = Campaign.orderAvailability(u, this.map, action);
            if (!av.ok) {
                this.notify(av.reason);
                return false;
            }
        }
        this.currentAction = action;
        this.highlightAction(action);
        if (u && (action === 'defend' || action === 'hide')) {
            u.order = action;
            u.dest = null;
            if (!silent) this.confirmOrder(u, action);
            this.refreshHud();
        } else if (u && action === 'retreat') {
            this.issueRetreat(u);
        } else if (u && action === 'shoot' && !silent) {
            this.log(this.teamName(u), Campaign.ORDER_VOICE.shoot, 'yellow');
            this.notify(Campaign.ORDER_VOICE.shoot);
        } else if (u && action === 'smoke' && !silent) {
            this.notify('Escolha o ponto da fumaça.');
        }
        return true;
    }

    // Posicionamento: só a postura inicial (Defender ou Emboscar) vale aqui.
    setDeployStance(action) {
        const u = this.selected;
        if (action !== 'defend' && action !== 'hide') {
            this.notify('No posicionamento só dá para escolher Defender ou Emboscar. Arraste os grupos para posicioná-los.');
            return false;
        }
        if (!u || !this.mine(u) || !u.present) { this.notify('Selecione um dos seus grupos.'); return false; }
        const av = Campaign.orderAvailability(u, this.map, action);
        if (!av.ok) { this.notify(av.reason); return false; }
        u.order = action;
        this.highlightAction(action);
        this.notify(`${this.teamName(u)}: começa em ${Campaign.ORDER_LABELS[action]}.`);
        this.refreshHud();
        return true;
    }

    // Coloca um grupo numa casa da zona de posicionamento (clique ou arrasto).
    deployPlace(u, x, y) {
        if (this.phase !== 'deploy' || !u || !this.mine(u) || !u.present) return false;
        if (!Campaign.inBounds(this.map, x, y)) { this.notify('Fora do mapa.'); return false; }
        if (!Campaign.inDeployZone(this.side, x, y)) { this.notify('Fora da zona de posicionamento.'); return false; }
        if (!this.map.passable(u, x, y)) {
            this.notify(u.type === 'tank' ? 'O tanque não entra aí.' : 'Terreno intransitável.');
            return false;
        }
        const occ = this.unitAt(x, y);
        if (occ && occ !== u) { this.notify('Posição ocupada.'); return false; }
        u.x = x; u.y = y; u.px = x; u.py = y;
        u.home = { x, y };
        u.dest = null; u.path = null;
        u.facing = this.side === 'Germany' ? Math.PI : 0;
        if (u.order === 'hide' && !Campaign.orderAvailability(u, this.map, 'hide').ok) {
            u.order = 'defend';
            this.notify(`${this.teamName(u)} posicionado — sem cobertura ali, fica em Defender.`);
        } else {
            this.notify(`${this.teamName(u)} posicionado.`);
        }
        this.refreshHud();
        return true;
    }

    cancelOrder() {
        const u = this.selected;
        this.closeActionMenu();
        this.currentAction = 'move';
        this.highlightAction('move');
        if (u && this.mine(u) && u.present && u.alive && !u.surrendered) {
            u.dest = null;
            if (['run', 'move', 'sneak', 'retreat', 'smoke'].includes(u.order)) u.order = 'defend';
            this.log(this.teamName(u), Campaign.ORDER_VOICE.cancel, 'yellow');
            this.notify(Campaign.ORDER_VOICE.cancel);
            this.refreshHud();
        }
    }

    issueRetreat(u) {
        const back = u.side === 'Germany' ? 5 : -5; // recua uns 50 m
        const rx = Math.max(0, Math.min(this.map.width - 1, u.x + back));
        const dest = this.findOpenTile(u, rx, u.y, 3) || this.pickDest(u, rx, u.y);
        if (!dest) { this.notify('Recuo bloqueado.'); return false; }
        u.order = 'retreat';
        u.dest = dest;
        this.confirmOrder(u, 'retreat');
        this.addOrderLine(u.x, u.y, dest.x, dest.y);
        this.refreshHud();
        return true;
    }

    issueMove(u, tx, ty, act) {
        if (!Campaign.inBounds(this.map, tx, ty)) {
            this.notify('Fora do mapa.');
            return false;
        }
        if (!this.map.passable(u, tx, ty)) {
            this.notify(u.type === 'tank' ? 'O tanque não entra aí.' : 'Terreno intransitável.');
            return false;
        }
        const occ = this.unitAt(tx, ty);
        if (occ && occ !== u && this.seen(occ)) { this.notify('Posição ocupada.'); return false; }
        if (occ && occ !== u) { this.notify('Algo bloqueia o caminho.'); return false; }
        const av = Campaign.orderAvailability(u, this.map, act);
        if (!av.ok) { this.notify(av.reason); return false; }
        u.order = act === 'run' ? 'run' : act === 'sneak' ? 'sneak' : 'move';
        u.dest = { x: tx, y: ty };
        u.path = null;
        this.confirmOrder(u, u.order, '(' + Campaign.formatMeters(Campaign.distMeters(u, u.dest)) + ')');
        this.addOrderLine(u.x, u.y, tx, ty);
        this.refreshHud();
        return true;
    }

    issueSmoke(u, tx, ty) {
        const av = Campaign.orderAvailability(u, this.map, 'smoke');
        if (!av.ok) { this.notify(av.reason); return false; }
        if (!Campaign.inBounds(this.map, tx, ty)) { this.notify('Fora do mapa.'); return false; }
        const sm = Campaign.distMeters(u, { x: tx, y: ty });
        if (sm > Campaign.THROW_RANGE_M) { this.notify(`A granada de fumaça só alcança ${Campaign.THROW_RANGE_M} m (ponto a ${Campaign.formatMeters(sm)}).`); return false; }
        u.smoke = Math.max(0, (u.smoke || 0) - 1);
        const cloud = { x: tx, y: ty, until: this.elapsed + 22, seed: Math.floor(this.elapsed * 10) };
        this.smokes.push(cloud);
        if (this.map) { this.map.smokes = this.smokes; this.map.smokeNow = this.elapsed; }
        this.confirmOrder(u, 'smoke');
        this.addEffect('smoke', { x: tx, y: ty, ox: 0, oy: 0, life: 220, seed: cloud.seed });
        this.currentAction = 'move';
        this.highlightAction('move');
        this.refreshHud();
        this.computeVisibility();
        return true;
    }

    handleClick(tx, ty) {
        if (this.phase === 'deploy') { this.handleDeployClick(tx, ty); return; }
        if (this.phase !== 'battle' || this.gameOver) return;
        // ordens valem na pausa (como no CC1); só o relógio para
        if (this._ignoreNextClick) { this._ignoreNextClick = false; return; }
        if (!Campaign.inBounds(this.map, tx, ty)) {
            this.notify('Fora do mapa.');
            return;
        }
        const clicked = this.unitAt(tx, ty);
        const act = this.currentAction || 'move';
        if (clicked && this.mine(clicked) && clicked.alive && !clicked.surrendered && act !== 'shoot' && act !== 'smoke') {
            this.selected = clicked;
            this.refreshHud();
            return;
        }
        if (clicked && this.mine(clicked) && (act === 'shoot' || act === 'smoke') && clicked !== this.selected) {
            this.selected = clicked;
            this.refreshHud();
            return;
        }
        const u = this.selected;
        if (!u) {
            this.notify('Selecione um dos seus grupos.');
            return;
        }
        const cmd = this.canCommand(u);
        if (!cmd.ok) { this.notify(cmd.reason); return; }
        if (act === 'shoot') {
            if (clicked && clicked.side !== u.side && !this.seen(clicked)) {
                this.notify('Sem alvo visível aí.');
                return;
            }
            if (!clicked || clicked.side === u.side) {
                this.notify('Selecione um alvo inimigo.');
                return;
            }
            const av = Campaign.orderAvailability(u, this.map, 'shoot');
            if (!av.ok) { this.notify(av.reason); return; }
            if (this.resolveShot(u, clicked)) this.notify(`Fogo em ${this.teamName(clicked)} — alvo a ${Campaign.formatMeters(Campaign.distMeters(u, clicked))}.`);
            return;
        }
        if (act === 'smoke') {
            this.issueSmoke(u, tx, ty);
            return;
        }
        if (act === 'defend' || act === 'hide') {
            this.setAction(act);
            return;
        }
        if (act === 'retreat') {
            this.issueRetreat(u);
            return;
        }
        this.issueMove(u, tx, ty, act);
    }

    handleDeployClick(tx, ty) {
        if (this._ignoreNextClick) { this._ignoreNextClick = false; return; }
        const clicked = Campaign.inBounds(this.map, tx, ty) ? this.unitAt(tx, ty) : null;
        if (clicked && this.mine(clicked)) {
            this.selected = clicked;
            this.refreshHud();
            return;
        }
        if (!this.selected || !this.mine(this.selected)) { this.notify('Selecione um dos seus grupos.'); return; }
        this.deployPlace(this.selected, tx, ty);
    }

    pickDest(u, x, y) {
        if (this.map.passable(u, x, y) && !this.unitAt(x, y)) return { x, y };
        return null;
    }

    addOrderLine(x0, y0, x1, y1) {
        this.orderLines = [{ kind: 'move', x0, y0, x1, y1, side: this.side, life: 90 }];
    }

    addEffect(type, fields) {
        this.effects.push({ type, life: fields.life || 10, maxLife: fields.life || 10, ...fields });
    }

    // ---- câmera ------------------------------------------------------------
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

    togglePause() {
        if (this.phase !== 'battle' || this.gameOver) return;
        this.paused = !this.paused;
        const btn = document.getElementById('pauseBtn');
        if (btn) btn.textContent = this.paused ? 'Retomar' : 'Pausar';
        this.notify(this.paused ? 'Pausa — o relógio parou.' : 'Combate retomado.');
    }

    setupEvents() {
        window.addEventListener('resize', () => this.updateCanvasSize());
        window.addEventListener('keydown', (e) => this.handleKey(e));
        window.addEventListener('keyup', (e) => this.keys.delete(e.code));
        let isDragging = false, lastX = 0, lastY = 0, startX = 0, startY = 0;
        this.canvas.addEventListener('mousedown', (e) => {
            isDragging = true; this.dragMoved = false;
            lastX = startX = e.clientX; lastY = startY = e.clientY;
            this._dragUnit = null;
            if (this.phase === 'deploy' && e.button === 0) {
                const t = this.tileFromEvent(e);
                const u = t && Campaign.inBounds(this.map, t.x, t.y) ? this.unitAt(t.x, t.y) : null;
                if (u && this.mine(u)) { this._dragUnit = u; this.selected = u; this.refreshHud(); }
            }
        });
        window.addEventListener('mousemove', (e) => {
            if (!isDragging) return;
            if (Math.abs(e.clientX - startX) + Math.abs(e.clientY - startY) > 4) this.dragMoved = true;
            if (this._dragUnit) return; // arrastando um grupo: a câmera fica parada
            this.viewportX = Math.max(0, this.viewportX - (e.clientX - lastX));
            this.viewportY = Math.max(0, this.viewportY - (e.clientY - lastY));
            this.constrainViewport();
            lastX = e.clientX; lastY = e.clientY;
        });
        window.addEventListener('mouseup', (e) => {
            isDragging = false;
            const du = this._dragUnit;
            this._dragUnit = null;
            if (du && this.dragMoved && this.phase === 'deploy') {
                const t = this.tileFromEvent(e);
                if (t) this.deployPlace(du, t.x, t.y);
            }
        });
        this.canvas.addEventListener('click', (e) => {
            if (this.dragMoved) { this.dragMoved = false; return; }
            if (this.closeActionMenu(e)) return;
            const t = this.tileFromEvent(e);
            if (t) this.handleClick(t.x, t.y);
        });
        this.canvas.addEventListener('dblclick', (e) => {
            e.preventDefault();
            this._ignoreNextClick = true;
            const t = this.tileFromEvent(e);
            if (!t) return;
            const u = this.unitAt(t.x, t.y);
            if (u && this.seen(u)) this.centerOn(u.px, u.py);
            else if (this.selected) this.centerOn(this.selected.px, this.selected.py);
        });
        this.canvas.addEventListener('contextmenu', (e) => {
            e.preventDefault();
            if (this.dragMoved) return;
            const t = this.tileFromEvent(e);
            this.handleRightClick(t, e);
        });
        this.canvas.addEventListener('mousemove', (e) => {
            this.pointerOnCanvas = true;
            const rect = this.canvas.getBoundingClientRect();
            const sx = this.canvas.width / rect.width, sy = this.canvas.height / rect.height;
            this.pointerPx = { x: (e.clientX - rect.left) * sx, y: (e.clientY - rect.top) * sy };
            this.hover = {
                x: Math.floor((this.pointerPx.x + this.viewportX) / (this.tileSize * this.zoomLevel)),
                y: Math.floor((this.pointerPx.y + this.viewportY) / (this.tileSize * this.zoomLevel))
            };
        });
        this.canvas.addEventListener('mouseleave', () => { this.hover = null; this.pointerOnCanvas = false; this.pointerPx = null; });
        this.canvas.addEventListener('wheel', (e) => {
            e.preventDefault();
            this.handleZoom(e.deltaY > 0 ? -1 : 1);
        }, { passive: false });
        const mini = document.getElementById('miniMap');
        if (mini) mini.addEventListener('click', (e) => {
            const r = mini.getBoundingClientRect();
            const tx = (e.clientX - r.left) / r.width * this.map.width;
            const ty = (e.clientY - r.top) / r.height * this.map.height;
            this.centerOn(Math.floor(tx), Math.floor(ty));
        });
        document.getElementById('pickGermany').addEventListener('click', () => this.chooseSide('Germany'));
        document.getElementById('pickUS').addEventListener('click', () => this.chooseSide('Allies'));
        const back = document.getElementById('backToSides');
        if (back) back.addEventListener('click', () => {
            document.getElementById('briefingOverlay').hidden = true;
            this.showSideSelect();
        });
        const start = document.getElementById('startMission');
        if (start) start.addEventListener('click', () => this.startMission());
        const go = document.getElementById('startBattle');
        if (go) go.addEventListener('click', () => this.startBattle());
        const pauseBtn = document.getElementById('pauseBtn');
        if (pauseBtn) pauseBtn.addEventListener('click', () => this.togglePause());
        const endBtn = document.getElementById('endTurn');
        if (endBtn) endBtn.addEventListener('click', () => {
            if (this.phase === 'battle' && !this.gameOver) {
                const r = Campaign.resolveTimeout(this.map.objectives);
                const who = this.side === 'Germany' ? 'O Leutnant Berger encerra a ação.' : 'O Sgt. Riley encerra a ação.';
                this.endMission(who, r.winner, 'ordem');
            }
        });
        const m2 = document.getElementById('openMission2');
        if (m2) m2.addEventListener('click', () => this.openMission2());
        document.addEventListener('click', (e) => this.closeActionMenu(e));
        const list = document.getElementById('teamList');
        if (list) {
            list.addEventListener('contextmenu', (e) => {
                const row = e.target.closest && e.target.closest('.team-row');
                if (!row) return;
                e.preventDefault();
                const u = this.state.units.find(x => x.id === row.dataset.id);
                if (!u || !this.mine(u)) return;
                this.selected = u;
                this.refreshHud();
                if (u.present) this.openActionMenu(e.clientX, e.clientY);
            });
        }
    }

    tileFromEvent(e) {
        const rect = this.canvas.getBoundingClientRect();
        if (!rect.width || !rect.height) return null;
        const sx = this.canvas.width / rect.width, sy = this.canvas.height / rect.height;
        return {
            x: Math.floor(((e.clientX - rect.left) * sx + this.viewportX) / (this.tileSize * this.zoomLevel)),
            y: Math.floor(((e.clientY - rect.top) * sy + this.viewportY) / (this.tileSize * this.zoomLevel))
        };
    }

    overlayOpen() {
        return ['sideOverlay', 'briefingOverlay', 'debriefOverlay', 'mission2Overlay']
            .some(id => { const el = document.getElementById(id); return el && !el.hidden; });
    }

    handleKey(e) {
        const tag = (e.target && e.target.tagName) || '';
        if (tag === 'INPUT' || tag === 'TEXTAREA') return;
        this.keys.add(e.code);
        if (['Space', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault();
        if (e.code === 'Escape') {
            e.preventDefault();
            if (this.isActionMenuOpen()) this.closeActionMenu();
            else if (this.phase === 'battle' && !this.gameOver) this.cancelOrder();
            return;
        }
        if ((e.code === 'Enter' || e.code === 'NumpadEnter') && this.phase === 'deploy' && !this.overlayOpen()) {
            e.preventDefault();
            this.startBattle();
            return;
        }
        if (e.code === 'Space') {
            e.preventDefault();
            if (this.phase === 'deploy') this.notify('O relógio está parado: posicione as tropas e clique em Iniciar batalha (Enter).');
            else this.togglePause();
            return;
        }
        if (this.overlayOpen() || (this.phase !== 'battle' && this.phase !== 'deploy') || this.gameOver) return;
        const map = {
            KeyM: 'move', KeyC: 'run', KeyV: 'sneak', KeyD: 'defend', KeyF: 'shoot', KeyE: 'hide', KeyR: 'retreat',
            KeyS: 'smoke'
        };
        if (map[e.code]) {
            e.preventDefault();
            this.setAction(map[e.code]);
            return;
        }
        if (e.code.startsWith('Digit') || e.code.startsWith('Numpad')) {
            const n = parseInt(e.code.replace('Digit', '').replace('Numpad', ''), 10);
            if (n >= 1 && n <= 6) {
                e.preventDefault();
                this.selectTeamByIndex(n - 1);
            }
        }
    }

    selectTeamByIndex(i) {
        const mine = this.state.units.filter(u => u.side === this.side);
        const u = mine[i];
        if (!u) return;
        this.selected = u;
        if (u.present) this.centerOn(u.px, u.py);
        this.refreshHud();
    }

    commandableTeams() {
        return this.state.units.filter(u => this.mine(u) && u.present && u.alive && !u.surrendered);
    }

    handleRightClick(tile, e) {
        if ((this.phase !== 'battle' && this.phase !== 'deploy') || this.gameOver) return;
        if (!tile || !Campaign.inBounds(this.map, tile.x, tile.y)) {
            this.closeActionMenu();
            return;
        }
        const clicked = this.unitAt(tile.x, tile.y);
        if (clicked && this.mine(clicked) && clicked.present) {
            this.selected = clicked;
            this.refreshHud();
            this.openActionMenu(e.clientX, e.clientY);
            return;
        }
        if (this.selected && this.mine(this.selected) && this.selected.present) {
            // chão com um grupo selecionado: abre o menu de ações no cursor
            this.openActionMenu(e.clientX, e.clientY, tile);
            return;
        }
        this.closeActionMenu();
    }

    isActionMenuOpen() {
        const el = document.getElementById('actionMenu');
        return !!(el && !el.hidden);
    }

    closeActionMenu(e) {
        const el = document.getElementById('actionMenu');
        if (!el || el.hidden) return false;
        if (e && el.contains(e.target)) return false;
        el.hidden = true;
        el.innerHTML = '';
        this._menuTile = null;
        return true;
    }

    openActionMenu(cx, cy, tile) {
        const u = this.selected;
        const el = document.getElementById('actionMenu');
        if (!el || !u) return;
        this._menuTile = tile || null;
        // Fumaça só aparece para pioneiros (ou quem ainda tiver granada); senão some do menu
        const deploy = this.phase === 'deploy';
        // coluna de ações pedida pelo Bruno: Mover / Correr / Mover com cuidado / Defender / Atirar / Emboscar.
        // Fumaça (S), Recuar (R) e Cancelar ordem (Esc) continuam pelos atalhos.
        const shown = ['move', 'run', 'sneak', 'defend', 'shoot', 'hide'];
        const keys = { move: 'M', run: 'C', sneak: 'V', hide: 'E', defend: 'D', shoot: 'F' };
        el.innerHTML = '';
        const title = document.createElement('div');
        title.className = 'ctx-title';
        title.textContent = this.teamName(u) + (deploy ? ' · postura inicial' : '');
        el.appendChild(title);
        shown.forEach(act => {
            let av = Campaign.orderAvailability(u, this.map, act);
            if (deploy && act !== 'defend' && act !== 'hide') av = { ok: false, reason: 'Disponível depois que a batalha começar.' };
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'ctx-item' + (av.ok ? '' : ' disabled');
            btn.dataset.action = act;
            if (!av.ok) btn.title = av.reason;
            const lab = document.createElement('span');
            lab.className = 'ctx-label';
            lab.textContent = Campaign.ORDER_LABELS[act];
            const k = document.createElement('span');
            k.className = 'ctx-key';
            k.textContent = keys[act] || '';
            btn.appendChild(lab);
            btn.appendChild(k);
            if (av.ok) {
                btn.addEventListener('click', (ev) => {
                    ev.stopPropagation();
                    this.closeActionMenu();
                    if (deploy) this.setDeployStance(act);
                    else if (act === 'cancel') this.cancelOrder();
                    else if ((act === 'move' || act === 'run' || act === 'sneak') && this._menuTile) {
                        this.currentAction = act;
                        this.highlightAction(act);
                        this.issueMove(u, this._menuTile.x, this._menuTile.y, act);
                    } else if (act === 'smoke' && this._menuTile) {
                        this.issueSmoke(u, this._menuTile.x, this._menuTile.y);
                    } else {
                        this.setAction(act);
                    }
                });
            } else {
                btn.addEventListener('click', (ev) => {
                    ev.stopPropagation();
                    this.notify(av.reason);
                });
            }
            el.appendChild(btn);
        });
        el.hidden = false;
        const pad = 6;
        const vw = window.innerWidth, vh = window.innerHeight;
        const w = el.offsetWidth || 180, h = el.offsetHeight || 220;
        let x = cx, y = cy;
        if (x + w + pad > vw) x = Math.max(pad, vw - w - pad);
        if (y + h + pad > vh) y = Math.max(pad, vh - h - pad);
        el.style.left = x + 'px';
        el.style.top = y + 'px';
    }

    scrollCamera(dt) {
        if (this.phase === 'select' || this.phase === 'briefing') return;
        if (this._dragUnit) return;
        const speed = 420 * (dt || 0.016);
        let dx = 0, dy = 0;
        if (this.keys.has('ArrowLeft')) dx -= 1;
        if (this.keys.has('ArrowRight')) dx += 1;
        if (this.keys.has('ArrowUp')) dy -= 1;
        if (this.keys.has('ArrowDown')) dy += 1;
        const edge = 28;
        if (this.pointerOnCanvas && this.pointerPx && !this.dragMoved) {
            if (this.pointerPx.x < edge) dx -= 1;
            if (this.pointerPx.x > this.canvas.width - edge) dx += 1;
            if (this.pointerPx.y < edge) dy -= 1;
            if (this.pointerPx.y > this.canvas.height - edge) dy += 1;
        }
        if (!dx && !dy) return;
        const len = Math.hypot(dx, dy) || 1;
        this.viewportX += (dx / len) * speed;
        this.viewportY += (dy / len) * speed;
        this.constrainViewport();
    }

    handleZoom(delta) {
        const old = this.zoomLevel;
        this.zoomLevel = Math.max(0.75, Math.min(2.5, this.zoomLevel + delta * 0.25));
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

    // ---- desenho -----------------------------------------------------------
    draw() {
        if (typeof Sprites !== 'undefined') Sprites.crisp(this.ctx);
        const ctx = this.ctx;
        ctx.save();
        ctx.fillStyle = '#000';
        ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
        ctx.translate(-Math.round(this.viewportX), -Math.round(this.viewportY));
        ctx.scale(this.zoomLevel, this.zoomLevel);
        this.map.draw(ctx, this.openRooms());
        if (this.phase === 'deploy') this.drawDeployZone(ctx);
        this.orderLines.forEach(l => {
            if (typeof Sprites !== 'undefined') Sprites.drawOrderLine(ctx, l, this.tileSize);
        });
        const t = this.elapsed;
        // os mortos ficam no chão, como no CC1
        if (this.phase === 'battle' && !this._visInit) { this._visInit = true; this.computeVisibility(); }
        this.state.units.filter(u => u.present && this.seen(u)).forEach(u => {
            const view = Object.assign({}, u, { x: u.px, y: u.py });
            if (u.type === 'tank') CC1Art.drawTank(ctx, view, this.tileSize);
            else CC1Art.drawSquad(ctx, view, this.tileSize, t);
        });
        const ts = this.tileSize;
        // destroços fumegantes
        this.state.units.filter(u => u.present && u.type === 'tank' && (!u.alive || u.lost)).forEach((u, k) => {
            for (let i = 0; i < 3; i++) CC1Art.drawSmoke(ctx, (u.px + 0.5) * ts, (u.py + 0.5) * ts, (t * 40 + i * 80) % 240, 240, k * 7 + i);
        });
        this.smokes.forEach((c, i) => {
            const age = Math.max(0, 22 - (c.until - t));
            CC1Art.drawSmoke(ctx, (c.x + 0.5) * ts, (c.y + 0.5) * ts, age * 8, 200, (c.seed || 0) + i);
        });
        if (this.selected) this.drawSelection(ctx, this.selected);
        this.drawMovePreview(ctx);
        this.drawFireLine(ctx);
        this.effects.forEach(e => {
            if (e.type === 'smoke') CC1Art.drawSmoke(ctx, (e.x + 0.5) * ts + e.ox, (e.y + 0.5) * ts + e.oy, e.maxLife - e.life, e.maxLife, e.seed);
            else if (e.type === 'fireline') this.drawRedLine(ctx, e.x0, e.y0, e.x1, e.y1, e.life / e.maxLife);
            else if (typeof Sprites !== 'undefined') Sprites.drawEffect(ctx, e, ts);
        });
        ctx.restore();
        this.refreshHudSoft();
    }

    drawDeployZone(ctx) {
        const ts = this.tileSize, z = Campaign.DEPLOY_ZONES[this.side];
        const x = z.x0 * ts, y = z.y0 * ts, w = (z.x1 - z.x0 + 1) * ts, h = (z.y1 - z.y0 + 1) * ts;
        const col = this.side === 'Germany' ? '90,140,255' : '80,220,90';
        ctx.fillStyle = 'rgba(' + col + ',0.24)';
        ctx.fillRect(x, y, w, h);
        // borda tracejada em pixels, no estilo do CC
        ctx.fillStyle = 'rgba(' + col + ',0.95)';
        for (let k = 0; k < w; k += 8) { ctx.fillRect(x + k, y, 5, 2); ctx.fillRect(x + k, y + h - 2, 5, 2); }
        for (let k = 0; k < h; k += 8) { ctx.fillRect(x, y + k, 2, 5); ctx.fillRect(x + w - 2, y + k, 2, 5); }
        ctx.font = 'bold 11px Tahoma, sans-serif';
        ctx.textBaseline = 'top';
        const label = 'ZONA DE POSICIONAMENTO — ' + z.label.toUpperCase();
        ctx.fillStyle = '#000'; ctx.fillText(label, x + 9, y + 7);
        ctx.fillStyle = '#f4f4ec'; ctx.fillText(label, x + 8, y + 6);
        // casa sob o cursor: verde se aceita, vermelha se fora da zona
        const u = this.selected;
        if (this.hover && u && this.mine(u)) {
            const hx = this.hover.x, hy = this.hover.y;
            const occ = this.unitAt(hx, hy);
            const ok = Campaign.inDeployZone(this.side, hx, hy) && this.map.passable(u, hx, hy) && (!occ || occ === u);
            ctx.strokeStyle = ok ? '#3cdc3c' : '#e62014';
            ctx.lineWidth = 2;
            ctx.strokeRect(hx * ts + 2, hy * ts + 2, ts - 4, ts - 4);
        }
    }

    // rótulo de distância no mapa (contorno preto, como o texto do CC)
    drawMeterLabel(ctx, tx, ty, text, color) {
        const ts = this.tileSize;
        ctx.font = 'bold 10px Tahoma, sans-serif';
        ctx.textBaseline = 'top';
        const x = Math.round(tx * ts + ts / 2 + 9), y = Math.round(ty * ts + ts / 2 + 6);
        const w = ctx.measureText(text).width;
        ctx.fillStyle = 'rgba(0,0,0,0.65)';
        ctx.fillRect(x - 2, y - 1, w + 4, 12);
        ctx.fillStyle = color || '#f4f4ec';
        ctx.fillText(text, x, y);
    }

    drawRedLine(ctx, x0, y0, x1, y1, alpha) {
        const ts = this.tileSize;
        const ax = (x0 + 0.5) * ts, ay = (y0 + 0.5) * ts, bx = (x1 + 0.5) * ts, by = (y1 + 0.5) * ts;
        const len = Math.hypot(bx - ax, by - ay);
        ctx.fillStyle = `rgba(230,30,20,${alpha == null ? 1 : alpha})`;
        for (let k = 0; k < len; k += 2) {
            if ((k / 2) % 4 === 3) continue;
            ctx.fillRect(Math.round(ax + (bx - ax) * k / len), Math.round(ay + (by - ay) * k / len), 2, 2);
        }
    }

    drawDash(ctx, x0, y0, x1, y1, color, alpha) {
        const ts = this.tileSize;
        const ax = (x0 + 0.5) * ts, ay = (y0 + 0.5) * ts, bx = (x1 + 0.5) * ts, by = (y1 + 0.5) * ts;
        const len = Math.hypot(bx - ax, by - ay);
        ctx.fillStyle = color.replace('ALPHA', String(alpha == null ? 1 : alpha));
        for (let k = 0; k < len; k += 2) {
            if ((k / 2) % 4 === 3) continue;
            ctx.fillRect(Math.round(ax + (bx - ax) * k / len), Math.round(ay + (by - ay) * k / len), 2, 2);
        }
    }

    // linha de tiro: verde se há linha de visão e alcance; vermelha se o alvo está bloqueado
    drawFireLine(ctx) {
        const u = this.selected;
        if (!u || this.currentAction !== 'shoot' || !this.hover || this.phase !== 'battle') return;
        const hx = this.hover.x, hy = this.hover.y;
        const target = this.unitAt(hx, hy);
        let ok = false;
        const visibleTgt = target && target.side !== u.side && this.seen(target);
        const meters = Campaign.distMeters(u, visibleTgt ? target : { x: hx, y: hy });
        const los = Campaign.inBounds(this.map, hx, hy) && Campaign.hasLos(this.map, u.x, u.y, hx, hy);
        const inRange = meters <= Campaign.rangeMeters(u);
        if (visibleTgt) ok = Campaign.canShoot(this.map, u, target).ok;
        else if (Campaign.inBounds(this.map, hx, hy)) ok = los && inRange;
        const mtxt = Campaign.formatMeters(meters);
        const label = !los ? 'sem visão · ' + mtxt : !inRange ? 'fora de alcance · ' + mtxt + ' (máx. ' + Campaign.rangeMeters(u) + ' m)'
            : meters > Campaign.effectiveMeters(u) ? 'alvo a ' + mtxt + ' · tiro difícil' : 'alvo a ' + mtxt;
        const color = ok ? 'rgba(40,200,50,ALPHA)' : 'rgba(230,30,20,ALPHA)';
        this.drawDash(ctx, u.px, u.py, hx, hy, color, 0.95);
        const ts = this.tileSize, x = hx * ts + ts / 2, y = hy * ts + ts / 2;
        ctx.fillStyle = ok ? '#28c832' : '#e62014';
        ctx.fillRect(x - 6, y, 4, 1); ctx.fillRect(x + 3, y, 4, 1); ctx.fillRect(x, y - 6, 1, 4); ctx.fillRect(x, y + 3, 1, 4);
        this.drawMeterLabel(ctx, hx, hy, label, ok ? '#7cf07c' : '#ff7a6a');
    }

    // prévia de "Mover com cuidado": pontos azuis bem espaçados, diferente do tracejado normal
    drawDotted(ctx, x0, y0, x1, y1, color) {
        const ts = this.tileSize;
        const ax = (x0 + 0.5) * ts, ay = (y0 + 0.5) * ts, bx = (x1 + 0.5) * ts, by = (y1 + 0.5) * ts;
        const len = Math.hypot(bx - ax, by - ay);
        ctx.fillStyle = color.replace('ALPHA', '0.95');
        for (let k = 0; k < len; k += 9) {
            ctx.fillRect(Math.round(ax + (bx - ax) * k / len) - 1, Math.round(ay + (by - ay) * k / len) - 1, 3, 3);
        }
    }

    drawFlag(ctx, x, y, color) {
        const ts = this.tileSize;
        const px = Math.round((x + 0.5) * ts), py = Math.round((y + 0.5) * ts);
        ctx.fillStyle = '#000';
        ctx.fillRect(px - 1, py - 8, 2, 12);
        ctx.fillStyle = color;
        ctx.fillRect(px + 1, py - 8, 7, 5);
        ctx.strokeStyle = color;
        ctx.lineWidth = 1;
        ctx.strokeRect(Math.round(x * ts) + 1.5, Math.round(y * ts) + 1.5, ts - 3, ts - 3);
    }

    // prévia do caminho até o cursor e bandeira no destino já ordenado
    drawMovePreview(ctx) {
        if (this.phase !== 'battle' || this.gameOver) return;
        const u = this.selected;
        if (!u || !this.mine(u) || !u.present) return;
        if (u.dest) this.drawFlag(ctx, u.dest.x, u.dest.y, '#f0e040');
        const act = this.currentAction || 'move';
        if (!this.hover || (act !== 'move' && act !== 'run' && act !== 'sneak' && act !== 'smoke')) return;
        const hx = this.hover.x, hy = this.hover.y;
        if (!Campaign.inBounds(this.map, hx, hy)) return;
        if (u.dest && u.dest.x === hx && u.dest.y === hy) return;
        const meters = Campaign.distMeters(u, this.hover);
        if (act === 'smoke') {
            const ok = meters <= Campaign.THROW_RANGE_M && Campaign.inBounds(this.map, hx, hy);
            const color = ok ? 'rgba(180,180,180,ALPHA)' : 'rgba(230,30,20,ALPHA)';
            this.drawDash(ctx, u.px, u.py, hx, hy, color, 0.85);
            this.drawMeterLabel(ctx, hx, hy, Campaign.formatMeters(meters) + (ok ? '' : ' (máx. ' + Campaign.THROW_RANGE_M + ' m)'), ok ? '#e0e0e0' : '#ff7a6a');
            return;
        }
        const pass = this.map.passable(u, hx, hy);
        const occ = this.unitAt(hx, hy);
        const free = pass && (!occ || occ === u);
        const color = !free ? 'rgba(230,30,20,ALPHA)' : act === 'sneak' ? 'rgba(90,170,255,ALPHA)' : act === 'run' ? 'rgba(240,220,60,ALPHA)' : 'rgba(40,200,50,ALPHA)';
        if (act === 'sneak' && free) this.drawDotted(ctx, u.px, u.py, hx, hy, color);
        else this.drawDash(ctx, u.px, u.py, hx, hy, color, 0.85);
        if (free) {
            this.drawFlag(ctx, hx, hy, '#3cdc3c');
            // distância e tempo estimado na marcha escolhida (andar ~1,4 m/s, correr ~3,5 m/s)
            const v = Campaign.moveSpeedMps(Object.assign({}, u, { order: act }), Campaign.terrainAt(this.map, u.x, u.y));
            const eta = v > 0 ? Math.round(meters / v) : 0;
            this.drawMeterLabel(ctx, hx, hy, Campaign.formatMeters(meters) + ' · ~' + Campaign.formatClock(eta), '#f4f4ec');
        }
    }

    drawSelection(ctx, u) {
        const ts = this.tileSize;
        const x = Math.round(u.px * ts) + 2, y = Math.round(u.py * ts) + 2, s = ts - 4, k = 7;
        ctx.fillStyle = '#f0e040';
        [[x, y, k, 1], [x, y, 1, k], [x + s - k, y, k, 1], [x + s - 1, y, 1, k],
            [x, y + s - 1, k, 1], [x, y + s - k, 1, k], [x + s - k, y + s - 1, k, 1], [x + s - 1, y + s - k, 1, k]]
            .forEach(r => ctx.fillRect(r[0], r[1], r[2], r[3]));
        // ícone e nome do grupo, como no CC1
        const name = this.teamName(u);
        ctx.font = 'bold 9px Tahoma, sans-serif';
        ctx.textBaseline = 'top';
        const w = ctx.measureText(name).width;
        const lx = Math.round(u.px * ts + ts / 2 - (w + 12) / 2), ly = y - 14;
        const tone = { green: '#28a428', yellow: '#d0c020', orange: '#e07818', red: '#d02020', grey: '#6a6a64' }[Campaign.teamStatus(u).tone];
        ctx.fillStyle = '#000'; ctx.fillRect(lx - 1, ly - 1, 10, 10);
        ctx.fillStyle = tone; ctx.fillRect(lx, ly, 8, 8);
        ctx.fillStyle = '#000'; ctx.fillText(name, lx + 12, ly);
        ctx.fillStyle = '#f4f4ec'; ctx.fillText(name, lx + 11, ly - 1);
    }

    refreshHudSoft() {
        const shellEl = document.getElementById('shellCount');
        const sub = document.getElementById('shellSub');
        const box = document.getElementById('shellBox');
        const t = Campaign.tankOf(this.state);
        const tu = t && Campaign.unitById(this.state, t.id);
        if (shellEl && t) {
            if (tu && !tu.present) {
                shellEl.textContent = '—';
                shellEl.classList.remove('empty');
                if (sub) sub.textContent = `na missão ${Campaign.SHERMAN_MISSION}`;
                if (box) box.classList.add('absent');
            } else {
                const empty = !!(t.gunEmpty || t.shells <= 0);
                shellEl.textContent = empty ? 'CANHÃO VAZIO (0)' : String(t.shells);
                shellEl.classList.toggle('empty', empty);
                if (sub) sub.textContent = `de ${Campaign.TANK_SHELLS} proj.`;
                if (box) box.classList.remove('absent');
            }
        }
        const left = Campaign.timeLeft(this.elapsed);
        const txt = Campaign.formatClock(left);
        const clock = document.getElementById('timeLeft');
        if (clock) clock.textContent = txt;
        const big = document.getElementById('battleClock');
        if (big) {
            big.textContent = txt;
            big.classList.toggle('low', left <= 60 && this.phase === 'battle');
            big.classList.toggle('paused', this.paused && this.phase === 'battle');
        }
        const phase = document.getElementById('phase');
        if (phase) phase.textContent = this.phase === 'select' ? 'Fase: Escolha de lado' : this.phase === 'briefing' ? 'Fase: Briefing'
            : this.phase === 'deploy' ? 'Fase: Posicionamento'
            : this.gameOver ? 'Fase: Encerrada' : this.paused ? 'Fase: Pausa' : 'Fase: Combate';
        const mm = document.getElementById('moraleMine'), me = document.getElementById('moraleEnemy');
        if (mm) mm.style.height = Campaign.forceMorale(this.state, this.side) + '%';
        if (me) me.style.height = Campaign.forceMorale(this.state, this.enemy) + '%';
        if (!this._miniAcc || performance.now() - this._miniAcc > 250) {
            this._miniAcc = performance.now();
            this.drawMiniMap();
        }
    }

    refreshHud() {
        this.refreshHudSoft();
        this.applyStone();
        const list = document.getElementById('teamList');
        if (list) {
            const mine = this.state.units.filter(u => u.side === this.side);
            const sig = this.side + mine.map(u => [u.id, u.alive, u.surrendered, Math.round(u.health), u.order, !!u.dest, Campaign.teamStatus(u).label, this.selected && this.selected.id].join()).join('|');
            if (list.dataset.sig !== sig) {
                list.dataset.sig = sig;
                list.innerHTML = '';
                mine.forEach(u => {
                    const row = document.createElement('button');
                    row.type = 'button';
                    row.className = 'team-row' + (this.selected === u ? ' selected' : '') + (!u.present ? ' away' : '');
                    row.dataset.id = u.id;
                    const cv = document.createElement('canvas');
                    cv.width = 44; cv.height = 22; cv.className = 'team-portrait';
                    this.paintTeamIcon(cv, u);
                    const st = Campaign.teamStatus(u);
                    const meta = document.createElement('span');
                    meta.className = 'team-meta';
                    const kind = u.type === 'tank' ? (u.id === 'sherman' ? 'Sherman M4A3' : 'Panzer IV') : u.type === 'mg' ? (u.side === 'Allies' ? 'Equipe BAR' : 'Grupo MG') : u.type === 'pioneer' ? 'Pioneiros' : 'Fuzileiros';
                    const away = !u.present && u.arrivesMission ? `Chega na missão ${u.arrivesMission}` : st.label;
                    meta.innerHTML = `<b class="tone-${st.tone}">${this.teamName(u)} · ${kind}</b><em>${away}</em>`;
                    const radio = document.createElement('i');
                    radio.className = 'radio-ico tone-' + st.tone;
                    row.appendChild(cv); row.appendChild(meta); row.appendChild(radio);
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
        const u = this.selected;
        const idEl = document.getElementById('unitId');
        const typeEl = document.getElementById('unitType');
        const info = document.getElementById('unitInfo');
        if (idEl) {
            idEl.textContent = u ? `${u.rank} ${u.leader}` : '—';
            idEl.className = 'name-box tone-' + (u ? Campaign.teamStatus(u).tone : 'grey');
        }
        if (typeEl) typeEl.textContent = u ? (u.type === 'tank' ? `${u.id === 'sherman' ? 'Sherman M4A3' : 'Panzer IV'} «${u.name}» · ${u.origin}` : u.origin) : 'Nenhuma unidade selecionada';
        if (info) {
            info.textContent = u ? `${Campaign.teamStatus(u).label} · moral ${Math.round(u.morale)} · fadiga ${Math.round(u.fatigue * 100)}%` : 'Clique num grupo seu.';
        }
        const fp = u ? Campaign.firepower(u) : { ap: 0, at: 0 };
        const apEl = document.getElementById('apBar'), atEl = document.getElementById('atBar');
        if (apEl) apEl.style.width = fp.ap + '%';
        if (atEl) atEl.style.width = fp.at + '%';
        const p = document.getElementById('unitPortrait');
        if (p) this.paintTeamIcon(p, u);
        const sheet = document.getElementById('soldierSheet');
        if (sheet) {
            if (!u) sheet.innerHTML = '<p class="sheet-empty">Selecione um grupo.</p>';
            else {
                const rows = Campaign.crewOf(u);
                const cell = (txt) => {
                    const cls = /Baixa|Rendido|pânico|Exausto/.test(txt) ? 'bad' : /Ferido|Abalado|Imobilizado|Cansado/.test(txt) ? 'mid' : 'ok';
                    return `<span class="cell ${cls}">${txt}</span>`;
                };
                sheet.innerHTML = rows.map(r => `<div class="sheet-row ${r.alive ? '' : 'casualty'}"><span class="rk">${r.leader ? '<i class="chev"></i>' : ''}</span><span class="sn">${r.name}</span><span class="sr">${r.rank}</span><span class="sw">${r.weapon}</span><span class="sa">${r.ammo == null ? '—' : r.ammo}</span>${cell(r.health)}${cell(r.morale)}${cell(r.stamina)}</div>`).join('');
            }
        }
    }

    paintTeamIcon(cv, u) {
        const c = cv.getContext('2d');
        c.imageSmoothingEnabled = false;
        c.fillStyle = '#1e5a1a';
        c.fillRect(0, 0, cv.width, cv.height);
        c.fillStyle = '#2a6e22';
        for (let i = 0; i < 40; i++) c.fillRect((CC1Art.hash(i, 1, 9) * cv.width) | 0, (CC1Art.hash(i, 2, 9) * cv.height) | 0, 1, 1);
        if (!u) return;
        if (u.type === 'tank') {
            CC1Art.drawTank(c, Object.assign({}, u, { x: cv.width / 2 / 32 - 0.5, y: cv.height / 2 / 32 - 0.5, facing: 0 }), 32);
        } else {
            const crew = Campaign.crewOf(u);
            const kit = u.side === 'Allies' ? 'US' : 'DE';
            crew.slice(0, 5).forEach((r, i) => {
                c.drawImage(this.figureFor(kit, r.alive ? 'stand' : 'down'), 1 + i * 8, cv.height / 2 - 7);
            });
        }
    }

    figureFor(kit, pose) {
        this._figs = this._figs || {};
        const k = kit + pose;
        if (!this._figs[k]) this._figs[k] = CC1Art.renderFigure(kit, pose, 6);
        return this._figs[k];
    }

    drawMiniMap() {
        const c = document.getElementById('miniMap');
        if (!c) return;
        const ctx = c.getContext('2d');
        ctx.imageSmoothingEnabled = true;
        if (this.map.layer) ctx.drawImage(this.map.layer, 0, 0, c.width, c.height);
        const sx = c.width / this.map.width, sy = c.height / this.map.height;
        ctx.imageSmoothingEnabled = false;
        this.map.objectives.forEach(o => {
            ctx.fillStyle = '#000';
            ctx.fillRect(Math.floor(o.x * sx) - 1, Math.floor(o.y * sy) - 1, 6, 6);
            ctx.fillStyle = o.owner === 'Germany' ? '#e8e8e0' : '#3050c0';
            ctx.fillRect(Math.floor(o.x * sx), Math.floor(o.y * sy), 4, 4);
        });
        this.fieldUnits().forEach(u => {
            if (!u.alive && !u.surrendered) return;
            if (!this.seen(u)) return;
            ctx.fillStyle = '#000';
            ctx.fillRect(Math.floor(u.px * sx) - 1, Math.floor(u.py * sy) - 1, 4, 4);
            ctx.fillStyle = this.mine(u) ? '#3cfc3c' : '#fc3c3c';
            ctx.fillRect(Math.floor(u.px * sx), Math.floor(u.py * sy), 2, 2);
        });
        ctx.strokeStyle = '#ffff00'; ctx.lineWidth = 1;
        const vx = this.viewportX / (this.tileSize * this.zoomLevel);
        const vy = this.viewportY / (this.tileSize * this.zoomLevel);
        const vw = this.canvas.width / (this.tileSize * this.zoomLevel);
        const vh = this.canvas.height / (this.tileSize * this.zoomLevel);
        ctx.strokeRect(Math.floor(vx * sx) + 0.5, Math.floor(vy * sy) + 0.5, Math.floor(vw * sx), Math.floor(vh * sy));
    }

    visibleToPlayer(u) {
        return this.fieldUnits().some(m => this.mine(m) && m.alive && !m.surrendered && Campaign.hasLos(this.map, m.x, m.y, u.x, u.y));
    }

    applyStone() {
        if (this.stoneReady || typeof Sprites === 'undefined') return;
        const url = Sprites.stoneDataURL();
        if (!url) return;
        document.documentElement.style.setProperty('--stone', 'url(' + url + ')');
        this.stoneReady = true;
    }

    log(team, msg, tone) {
        const t = Campaign.formatClock(this.elapsed);
        this.logEntries.unshift({ time: t, team, message: msg, tone: tone || 'green' });
        if (this.logEntries.length > 40) this.logEntries.pop();
        const el = document.getElementById('battleLog');
        if (!el) return;
        el.innerHTML = '';
        this.logEntries.forEach(e => {
            const d = document.createElement('div');
            d.className = 'log-entry';
            const head = document.createElement('div');
            head.className = 'log-team';
            head.textContent = e.team;
            const s = document.createElement('span'); s.className = 'log-time'; s.textContent = e.time;
            head.appendChild(s);
            const body = document.createElement('div');
            body.className = 'log-msg tone-' + e.tone;
            body.textContent = e.message;
            d.appendChild(head); d.appendChild(body);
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
