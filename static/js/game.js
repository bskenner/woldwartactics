class Game {
    constructor() {
        this.canvas = document.getElementById('gameCanvas');
        this.ctx = this.canvas.getContext('2d');
        this.tileSize = 48;
        this.zoomLevel = 1.75;
        this.map = new GameMap(40, 30, this.tileSize); // Mapa maior para comportar mais unidades
        this.units = [];
        this.selectedUnit = null;
        this.currentAction = null;
        this.currentPlayer = 'Allies';
        this.totalGameTime = 300;
        this.setupPhaseTime = Math.floor(this.totalGameTime * 0.2);
        this.battlePhaseTime = this.totalGameTime - this.setupPhaseTime;
        this.timeLeft = this.setupPhaseTime;
        this.elapsed = 0; // segundos de operação (usado no horário do registro)
        this.gamePhase = 'setup';
        this.isPaused = false;
        this.gameOver = false;
        this.viewportX = 0;
        this.viewportY = 0;
        this.logEntries = [];
        this.toastTimer = null;
        this.dragMoved = false;
        this.effects = [];
        this.orderLines = [];
        this.stoneReady = false;

        this.initializeGame();
        this.setupEventListeners();
        this.startGameLoop();
    }

    initializeGame() {
        // Set initial canvas size
        this.updateCanvasSize();

        // Initialize units for both sides
        this.initializeUnits('Allies');
        this.initializeUnits('Germany');
        this.updateHud();
        this.refreshTurnUi();
        this.log('Fase de posicionamento: Aliados reposicionam suas unidades.');

        // Start timer
        this.timer = setInterval(() => {
            if (this.isPaused || this.gameOver) return;
            this.elapsed++;
            this.timeLeft--;
            if (this.gamePhase === 'setup' && this.timeLeft <= 0) {
                this.log('Tempo de posicionamento esgotado.');
                this.startBattlePhase();
            } else if (this.gamePhase === 'battle' && this.timeLeft <= 0) {
                this.endGame(Rules.evaluate({ flags: this.map.flags, units: this.units, timeout: true }));
            }

            // Update unit states
            if (this.gamePhase === 'battle') {
                this.units.forEach(unit => {
                    if (unit.energyState !== 'normal') {
                        unit.rest();
                    }
                });
            }

            document.getElementById('timeLeft').textContent = Math.max(0, this.timeLeft);
            document.getElementById('phase').textContent =
                `Fase: ${this.gamePhase === 'setup' ? 'Posicionamento' : 'Batalha'}`;
        }, 1000);
    }

    updateCanvasSize() {
        const frame = this.canvas.parentElement;
        this.canvas.width = Math.max(320, frame.clientWidth);
        this.canvas.height = Math.max(420, frame.clientHeight);
        if (typeof Sprites !== 'undefined') Sprites.crisp(this.ctx);
    }

    // Formação inicial: 4 colunas junto à borda do lado, 50 infantarias, 30 metralhadoras e
    // 20 artilharias. Pula tiles em que a unidade não pode ficar (rio, bandeira, casa p/ artilharia).
    initializeUnits(side) {
        const unitTypes = [];
        // 50 soldados
        for (let i = 0; i < 50; i++) unitTypes.push('soldier');
        // 30 metralhadoras
        for (let i = 0; i < 30; i++) unitTypes.push('machinegun');
        // 20 artilharias
        for (let i = 0; i < 20; i++) unitTypes.push('artillery');

        const columns = side === 'Allies' ? [1, 2, 3, 4] : [this.map.width - 2, this.map.width - 3, this.map.width - 4, this.map.width - 5];
        const slots = [];
        for (let row = 3; row < this.map.height - 1; row++) {
            columns.forEach(column => slots.push({ x: column, y: row }));
        }

        let next = 0;
        unitTypes.forEach(type => {
            const unit = new Unit(type, 0, 0, side);
            while (next < slots.length) {
                const slot = slots[next++];
                if (Rules.deployCheck(unit, slot.x, slot.y, this.map, this.units).ok) {
                    unit.x = slot.x;
                    unit.y = slot.y;
                    this.units.push(unit);
                    break;
                }
            }
        });
    }

    handleZoom(delta, mouseX, mouseY) {
        const oldZoom = this.zoomLevel;
        this.zoomLevel = Math.max(0.5, Math.min(3, this.zoomLevel + delta * 0.1));

        // Ajusta o viewport para manter o ponto do mouse no mesmo lugar
        const zoomRatio = this.zoomLevel / oldZoom;
        this.viewportX = mouseX - (mouseX - this.viewportX) * zoomRatio;
        this.viewportY = mouseY - (mouseY - this.viewportY) * zoomRatio;

        // Limita o viewport
        this.constrainViewport();
    }

    constrainViewport() {
        const maxX = this.map.width * this.tileSize * this.zoomLevel - this.canvas.width;
        const maxY = this.map.height * this.tileSize * this.zoomLevel - this.canvas.height;

        this.viewportX = Math.max(Math.min(this.viewportX, maxX), 0);
        this.viewportY = Math.max(Math.min(this.viewportY, maxY), 0);
    }

    setupEventListeners() {
        this.canvas.addEventListener('click', (e) => {
            // Soltar o botão depois de arrastar o mapa não conta como clique.
            if (this.dragMoved) {
                this.dragMoved = false;
                return;
            }
            if (!this.isPaused) {
                const rect = this.canvas.getBoundingClientRect();
                const sx = this.canvas.width / rect.width;
                const sy = this.canvas.height / rect.height;
                const x = Math.floor(((e.clientX - rect.left) * sx + this.viewportX) / (this.tileSize * this.zoomLevel));
                const y = Math.floor(((e.clientY - rect.top) * sy + this.viewportY) / (this.tileSize * this.zoomLevel));
                this.handleClick(x, y);
            }
        });

        // Adiciona eventos de zoom
        this.canvas.addEventListener('wheel', (e) => {
            e.preventDefault();
            const rect = this.canvas.getBoundingClientRect();
            const mouseX = e.clientX - rect.left + this.viewportX;
            const mouseY = e.clientY - rect.top + this.viewportY;
            this.handleZoom(e.deltaY > 0 ? -1 : 1, mouseX, mouseY);
        });

        // Adiciona eventos de arrastar o mapa
        let isDragging = false;
        let lastX = 0;
        let lastY = 0;
        let startX = 0;
        let startY = 0;

        this.canvas.addEventListener('mousedown', (e) => {
            isDragging = true;
            this.dragMoved = false;
            lastX = startX = e.clientX;
            lastY = startY = e.clientY;
        });

        window.addEventListener('mousemove', (e) => {
            if (isDragging) {
                if (Math.abs(e.clientX - startX) + Math.abs(e.clientY - startY) > 4) this.dragMoved = true;
                const dx = e.clientX - lastX;
                const dy = e.clientY - lastY;
                this.viewportX = Math.max(0, this.viewportX - dx);
                this.viewportY = Math.max(0, this.viewportY - dy);
                this.constrainViewport();
                lastX = e.clientX;
                lastY = e.clientY;
            }
        });

        window.addEventListener('mouseup', () => {
            isDragging = false;
        });

        // Atualiza o tamanho do canvas quando a janela é redimensionada
        window.addEventListener('resize', () => {
            this.updateCanvasSize();
        });
    }

    // ---- Interface: registro, avisos e textos ------------------------------------

    coord(x, y) {
        return `[${x},${y}]`;
    }

    unitLabel(unit) {
        return `${Rules.TYPE_NAMES[unit.type] || unit.type} ${this.coord(unit.x, unit.y)}`;
    }

    // Registro de operação: eventos reais, mais recente primeiro.
    log(message) {
        this.logEntries.unshift({ time: Rules.formatClock(this.elapsed), message });
        if (this.logEntries.length > 60) this.logEntries.pop();
        const el = document.getElementById('battleLog');
        if (!el) return;
        el.textContent = '';
        this.logEntries.forEach(entry => {
            const line = document.createElement('div');
            const msg = entry.message;
            if (/Baixa|destruída|atingiu/.test(msg)) line.className = 'log-hit';
            else if (/Bandeira|Vitória|encerrada/.test(msg)) line.className = 'log-alert';
            else if (/Turno|batalha|posicionamento/.test(msg)) line.className = 'log-info';
            else line.className = 'log-move';
            const time = document.createElement('span');
            time.className = 'log-time';
            time.textContent = entry.time;
            line.appendChild(time);
            line.appendChild(document.createTextNode(msg));
            el.appendChild(line);
        });
    }

    // Aviso rápido sobre o mapa (ordem inválida, mudança de fase...). Não entra no registro.
    notify(message) {
        const toast = document.getElementById('toast');
        if (!toast) return;
        toast.textContent = message;
        toast.classList.add('show');
        clearTimeout(this.toastTimer);
        this.toastTimer = setTimeout(() => this.clearToast(), 2600);
    }

    clearToast() {
        clearTimeout(this.toastTimer);
        this.toastTimer = null;
        const toast = document.getElementById('toast');
        if (toast) toast.classList.remove('show');
    }

    refreshTurnUi() {
        const sideName = Rules.SIDE_NAMES[this.currentPlayer];
        document.getElementById('currentPlayer').textContent = `Jogador Atual: ${sideName}`;
        const badge = document.getElementById('turnBadge');
        if (badge) badge.textContent = sideName.toUpperCase();

        const endTurn = document.getElementById('endTurn');
        const notes = document.getElementById('fieldNotes');
        if (this.gamePhase === 'setup') {
            const label = this.currentPlayer === 'Allies' ? 'Concluir posicionamento' : 'Iniciar batalha';
            if (endTurn) endTurn.innerHTML = `${label} <span>→</span>`;
            if (notes) {
                notes.textContent = `Posicionamento: clique numa unidade sua e depois numa posição livre da zona ` +
                    `destacada (tracejado amarelo, metade ${this.currentPlayer === 'Allies' ? 'esquerda' : 'direita'}) para movê-la. ` +
                    `Quando os dois lados concluírem, ou o tempo acabar, a batalha começa.`;
            }
        } else {
            if (endTurn) endTurn.innerHTML = 'Encerrar turno <span>→</span>';
            if (notes) {
                notes.textContent = 'Selecione uma unidade, escolha uma ordem e clique no destino ou alvo. ' +
                    'Bandeiras capturadas mudam o controle do setor; se o tempo acabar, vence quem tiver mais bandeiras.';
            }
        }
        this.updateUnitInfo(this.selectedUnit);
    }

    disableActions() {
        document.querySelectorAll('#actions button').forEach(btn => {
            btn.disabled = true;
            btn.classList.remove('selected-action');
        });
    }

    // ---- Seleção, cliques e ordens ---------------------------------------------------

    handleClick(x, y) {
        if (this.gameOver) return;
        if (!Rules.inBounds(this.map, x, y)) return;

        const clickedUnit = Rules.unitAt(this.units, x, y);

        if (this.gamePhase === 'setup') {
            this.handleSetupClick(x, y, clickedUnit);
        } else {
            if (clickedUnit && clickedUnit.side === this.currentPlayer) {
                this.selectedUnit = clickedUnit;
                this.updateUnitInfo(clickedUnit);
                // Ativa os botões de ação quando uma unidade é selecionada
                document.querySelectorAll('#actions button').forEach(btn => btn.disabled = false);
            } else if (this.selectedUnit && this.currentAction) {
                this.executeAction(x, y);
            }
        }
    }

    // Fase de posicionamento: clique numa unidade sua e depois numa posição livre da sua zona.
    handleSetupClick(x, y, clickedUnit) {
        if (clickedUnit) {
            if (clickedUnit.side === this.currentPlayer) {
                this.selectedUnit = clickedUnit;
                this.updateUnitInfo(clickedUnit);
            } else {
                this.notify('Essa unidade pertence ao outro lado.');
            }
            return;
        }
        if (!this.selectedUnit) {
            this.notify('Clique primeiro numa unidade sua.');
            return;
        }

        const unit = this.selectedUnit;
        const check = Rules.deployCheck(unit, x, y, this.map, this.units);
        if (!check.ok) {
            this.notify(check.reason);
            return;
        }
        const from = this.coord(unit.x, unit.y);
        this.faceToward(unit, x, y);
        this.addOrderLine('move', unit.x, unit.y, x, y, unit.side);
        unit.x = x;
        unit.y = y;
        this.log(`${Rules.SIDE_NAMES[unit.side]}: ${Rules.TYPE_NAMES[unit.type]} reposicionada ${from} → ${this.coord(x, y)}.`);
        this.updateUnitInfo(unit);
    }

    draw() {
        if (typeof Sprites !== 'undefined') Sprites.crisp(this.ctx);
        this.ctx.save();
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

        // Aplica transformações de zoom e viewport
        this.ctx.translate(-this.viewportX, -this.viewportY);
        this.ctx.scale(this.zoomLevel, this.zoomLevel);

        // Desenha o mapa e unidades
        this.map.draw(this.ctx);
        if (this.gamePhase === 'setup' && !this.gameOver) this.drawDeployZone();
        this.units.forEach(unit => unit.draw(this.ctx, this.tileSize));

        this.orderLines = this.orderLines.filter(l => (l.life -= 1) > 0);
        this.orderLines.forEach(line => {
            if (typeof Sprites !== 'undefined') Sprites.drawOrderLine(this.ctx, line, this.tileSize);
        });

        if (this.selectedUnit && typeof Sprites !== 'undefined') {
            Sprites.drawSelection(this.ctx, this.selectedUnit, this.tileSize);
        }

        this.tickEffects();
        this.effects.forEach(e => {
            if (typeof Sprites !== 'undefined') Sprites.drawEffect(this.ctx, e, this.tileSize);
        });

        this.ctx.restore();
        this.updateHud();
    }

    tickEffects() {
        this.effects.forEach(e => { e.life -= 1; });
        this.effects = this.effects.filter(e => e.life > 0);
    }

    addEffect(type, fields) {
        this.effects.push({ type, life: fields.life || 10, maxLife: fields.life || 10, ...fields });
    }

    // Destaca a zona de posicionamento do jogador da vez (traço amarelo, no estilo CC1).
    drawDeployZone() {
        const ts = this.tileSize;
        const half = this.map.width / 2;
        const from = this.currentPlayer === 'Allies' ? 0 : Math.ceil(half);
        const to = this.currentPlayer === 'Allies' ? Math.ceil(half) : this.map.width;
        this.ctx.fillStyle = 'rgba(232, 208, 96, 0.10)';
        for (let y = 0; y < this.map.height; y++) {
            for (let x = from; x < to; x++) {
                if (this.map.terrain[y][x] !== 'river') this.ctx.fillRect(x * ts, y * ts, ts, ts);
            }
        }
        this.ctx.strokeStyle = '#e8d060';
        this.ctx.lineWidth = 2;
        this.ctx.setLineDash([6, 4]);
        this.ctx.strokeRect(from * ts + 1, 1, (to - from) * ts - 2, this.map.height * ts - 2);
        this.ctx.setLineDash([]);
    }

    startBattlePhase() {
        this.gamePhase = 'battle';
        this.timeLeft = this.battlePhaseTime;
        this.currentPlayer = 'Allies';
        this.selectedUnit = null;
        this.currentAction = null;
        this.disableActions();
        this.refreshTurnUi();
        document.getElementById('phase').textContent = 'Fase: Batalha';
        document.getElementById('timeLeft').textContent = this.timeLeft;
        this.log('Fase de batalha iniciada. Turno dos Aliados.');
        this.notify('A batalha começa agora!');
    }

    togglePause() {
        if (this.gameOver) return;
        this.isPaused = !this.isPaused;
        document.getElementById('pauseBtn').textContent = 
            this.isPaused ? 'Retomar operação' : 'Pausar operação';
        this.log(this.isPaused ? 'Operação pausada.' : 'Operação retomada.');
    }
    
    updateUnitInfo(unit) {
        // Atualiza informações da unidade na interface
        const idEl = document.getElementById('unitId');
        const infoEl = document.getElementById('unitInfo');
        if (!unit) {
            if (idEl) idEl.textContent = '—';
            infoEl.textContent = this.gamePhase === 'setup'
                ? 'Nenhuma unidade selecionada\n\nClique numa unidade sua para\nreposicioná-la.'
                : 'Nenhuma unidade selecionada\n\nClique numa unidade sua para\nconsultar o relatório e dar ordens.';
            return;
        }
        const stateNames = { normal: 'Em posição', sneaking: 'Avanço cauteloso', hidden: 'Oculta', defending: 'Em defesa' };
        const energyNames = { normal: 'Normal', tired: 'Cansada', exhausted: 'Exausta' };
        const lookNames = { healthy: 'Em ordem', suppressed: 'Suprimida', panicked: 'Em pânico' };
        const look = (typeof Sprites !== 'undefined' && Sprites.moraleLook)
            ? Sprites.moraleLook(unit) : 'healthy';
        if (idEl) idEl.textContent = this.coord(unit.x, unit.y);
        infoEl.textContent = [
            `Tipo: ${Rules.TYPE_NAMES[unit.type] || unit.type}`,
            `Experiência: ${Math.floor(unit.experience * 100)}%`,
            `Liderança: ${Math.floor(unit.leadership * 100)}%`,
            `Status: ${unit.isVeteran ? 'Veterano' : 'Novato'}`,
            `Vida: ${Math.max(0, Math.floor(unit.health))}%`,
            `Energia: ${energyNames[unit.energyState] || unit.energyState}`,
            `Munição: ${Math.floor(unit.ammo)}%`,
            `Moral: ${Math.floor(unit.morale)}% (${lookNames[look] || look})`,
            `Estado: ${stateNames[unit.state] || unit.state}`
        ].join('\n');
    }

    updateHud() {
        const allies = this.units.filter(unit => unit.side === 'Allies').length;
        const germany = this.units.filter(unit => unit.side === 'Germany').length;
        const alliesCount = document.getElementById('alliesCount');
        const germanyCount = document.getElementById('germanyCount');
        if (alliesCount) alliesCount.textContent = String(allies).padStart(2, '0');
        if (germanyCount) germanyCount.textContent = String(germany).padStart(2, '0');
        const alliesLosses = document.getElementById('alliesLosses');
        const germanyLosses = document.getElementById('germanyLosses');
        if (alliesLosses) alliesLosses.textContent = `${100 - allies} baixas`;
        if (germanyLosses) germanyLosses.textContent = `${100 - germany} baixas`;
        const setBar = (id, value) => {
            const el = document.getElementById(id);
            if (el) el.style.width = `${Math.max(0, Math.min(100, value))}%`;
        };
        setBar('alliesForceBar', allies);
        setBar('germanyForceBar', germany);
        ['soldier', 'machinegun', 'artillery'].forEach(type => {
            const el = document.getElementById('roster-' + type);
            if (el) {
                el.textContent = String(this.units.filter(u => u.side === this.currentPlayer && u.type === type).length);
            }
        });
        this.drawPortrait();
        this.drawMiniMap();
        this.renderTeamList();
        this.renderSoldierSheet();
        this.applyStoneTexture();
    }

    applyStoneTexture() {
        if (this.stoneReady || typeof Sprites === 'undefined' || !Sprites.stoneDataURL) return;
        const url = Sprites.stoneDataURL();
        if (!url) return;
        document.documentElement.style.setProperty('--stone', 'url(' + url + ')');
        this.stoneReady = true;
    }

    faceToward(unit, x, y) {
        const dx = x - unit.x, dy = y - unit.y;
        if (dx !== 0 || dy !== 0) unit.facing = Math.atan2(dy, dx);
    }

    addOrderLine(kind, x0, y0, x1, y1, side) {
        this.orderLines = this.orderLines.filter(l => !(l.side === side && l.kind === kind));
        this.orderLines.push({ kind, x0, y0, x1, y1, side, life: 120 });
    }

    renderTeamList() {
        const el = document.getElementById('teamList');
        if (!el) return;
        const list = this.units.filter(u => u.side === this.currentPlayer);
        const selected = this.selectedUnit;
        // Recria só quando muda o conjunto ou a selecção (evita 60 fps no DOM).
        const sig = list.map(u => u.x + ',' + u.y + ':' + Math.floor(u.health) + ':' + u.state + ':' + Math.floor(u.morale)).join('|') + '#' + (selected ? selected.x + ',' + selected.y : '');
        if (el.dataset.sig === sig) return;
        el.dataset.sig = sig;
        el.innerHTML = '';
        list.forEach((u, idx) => {
            const row = document.createElement('button');
            row.type = 'button';
            row.className = 'team-row' + (selected === u ? ' selected' : '');
            const cv = document.createElement('canvas');
            cv.width = 48; cv.height = 32;
            cv.className = 'team-portrait';
            if (typeof Sprites !== 'undefined') Sprites.drawTeamPortrait(cv.getContext('2d'), u, 48, 32);
            const meta = document.createElement('span');
            meta.className = 'team-meta';
            const st = typeof Sprites !== 'undefined' ? Sprites.teamStatus(u) : { label: '', color: '#3cfc3c' };
            meta.innerHTML = `<b>${Rules.TYPE_NAMES[u.type] || u.type}</b><em style="color:${st.color}">${st.label}</em>`;
            row.appendChild(cv);
            row.appendChild(meta);
            row.addEventListener('click', () => {
                this.selectedUnit = u;
                this.updateUnitInfo(u);
                const ts = this.tileSize * this.zoomLevel;
                this.viewportX = Math.max(0, (u.x + 0.5) * ts - this.canvas.width / 2);
                this.viewportY = Math.max(0, (u.y + 0.5) * ts - this.canvas.height / 2);
                this.constrainViewport();
            });
            el.appendChild(row);
        });
        const selRow = el.querySelector('.team-row.selected');
        if (selRow) selRow.scrollIntoView({ block: 'nearest' });
    }

    renderSoldierSheet() {
        const el = document.getElementById('soldierSheet');
        if (!el || typeof Sprites === 'undefined') return;
        const unit = this.selectedUnit;
        const rows = Sprites.soldierSheet(unit);
        const sig = unit ? (unit.x + ',' + unit.y + ':' + Math.floor(unit.health) + ':' + Math.floor(unit.morale) + ':' + unit.state) : 'none';
        if (el.dataset.sig === sig) return;
        el.dataset.sig = sig;
        if (!unit) {
            el.innerHTML = '<p class="sheet-empty">Seleccione uma esquadra para ver o detalhe de cada homem.</p>';
            return;
        }
        const ammo = Math.floor(unit.ammo);
        el.innerHTML = rows.map(r => {
            const hpCls = r.hp >= 70 ? 'ok' : r.hp >= 30 ? 'mid' : 'bad';
            const moCls = r.morale >= 70 ? 'ok' : r.morale >= 30 ? 'mid' : 'bad';
            return `<div class="sheet-row ${r.alive ? '' : 'casualty'}">
                <span class="sn">${r.name}</span>
                <span class="sr">${r.role}</span>
                <span class="sw">${r.weapon}</span>
                <span class="cell ${hpCls}">Vida</span>
                <span class="cell ${moCls}">Moral</span>
                <span class="cell ok">${r.stance}</span>
                <span class="sa">${r.alive ? ammo + '%' : '—'}</span>
            </div>`;
        }).join('');
    }

    drawPortrait() {
        const canvas = document.getElementById('unitPortrait');
        if (!canvas || typeof Sprites === 'undefined') return;
        const ctx = canvas.getContext('2d');
        Sprites.drawPortrait(ctx, this.selectedUnit, canvas.width, canvas.height);
    }

    drawMiniMap() {
        const miniMap = document.getElementById('miniMap');
        if (!miniMap) return;
        const ctx = miniMap.getContext('2d');
        const scaleX = miniMap.width / this.map.width;
        const scaleY = miniMap.height / this.map.height;
        if (typeof Sprites !== 'undefined') Sprites.crisp(ctx);
        ctx.fillStyle = '#3d7a21';
        ctx.fillRect(0, 0, miniMap.width, miniMap.height);
        for (let y = 0; y < this.map.height; y++) {
            for (let x = 0; x < this.map.width; x++) {
                const terrain = this.map.terrain[y][x];
                if (terrain === 'river') ctx.fillStyle = '#2a5a74';
                else if (terrain === 'house') ctx.fillStyle = '#8a5a28';
                else if (terrain === 'trench') ctx.fillStyle = '#3a2c1c';
                else if (terrain === 'tree') ctx.fillStyle = '#165214';
                else if (terrain === 'road') ctx.fillStyle = '#6e5a38';
                else if (terrain === 'field') ctx.fillStyle = '#c4a43a';
                else if (terrain === 'crater') ctx.fillStyle = '#4a3824';
                else ctx.fillStyle = '#3d7a21';
                ctx.fillRect(Math.floor(x * scaleX), Math.floor(y * scaleY), Math.ceil(scaleX), Math.ceil(scaleY));
            }
        }
        this.map.flags.forEach(flag => {
            ctx.fillStyle = flag.owner === 'Allies' ? '#6a8aa0' : flag.owner === 'Germany' ? '#8a4a40' : '#d4b44a';
            ctx.fillRect(Math.floor(flag.x * scaleX) - 1, Math.floor(flag.y * scaleY) - 1, 3, 3);
        });
        this.units.forEach(unit => {
            ctx.fillStyle = unit.side === 'Allies' ? '#3cfc3c' : '#fc3c3c';
            ctx.fillRect(Math.floor(unit.x * scaleX), Math.floor(unit.y * scaleY), 2, 2);
        });
        // retângulo da câmara, como no minimapa do CC1
        ctx.strokeStyle = '#ffff00';
        ctx.lineWidth = 1;
        const vx = this.viewportX / (this.tileSize * this.zoomLevel);
        const vy = this.viewportY / (this.tileSize * this.zoomLevel);
        const vw = this.canvas.width / (this.tileSize * this.zoomLevel);
        const vh = this.canvas.height / (this.tileSize * this.zoomLevel);
        ctx.strokeRect(Math.floor(vx * scaleX) + 0.5, Math.floor(vy * scaleY) + 0.5, Math.floor(vw * scaleX), Math.floor(vh * scaleY));
    }

    // ---- Ordens de batalha ---------------------------------------------------------------

    executeAction(x, y) {
        if (this.isPaused || this.gameOver) return;

        switch(this.currentAction) {
            case 'move':
            case 'sneak':
                this.doMove(x, y);
                break;
            case 'shoot':
                this.doShoot(x, y);
                break;
        }
    }

    doMove(x, y) {
        const unit = this.selectedUnit;
        const check = unit.moveCheck(x, y, this.map, this.units);
        if (!check.ok) {
            this.notify(check.reason);
            return;
        }
        const distance = Math.abs(x - unit.x) + Math.abs(y - unit.y);
        const sneaking = this.currentAction === 'sneak';
        const from = this.coord(unit.x, unit.y);
        this.faceToward(unit, x, y);
        this.addOrderLine('move', unit.x, unit.y, x, y, unit.side);
        unit.state = sneaking ? 'sneaking' : 'normal';
        unit.x = x;
        unit.y = y;
        unit.updateEnergy(distance);
        this.log(`${Rules.SIDE_NAMES[unit.side]}: ${Rules.TYPE_NAMES[unit.type]} ${from} → ${this.coord(x, y)}` +
            `${sneaking ? ' (avanço cauteloso)' : ''}.`);
        this.checkFlagCapture(unit, x, y);
        this.updateUnitInfo(unit);
    }

    doShoot(x, y) {
        const unit = this.selectedUnit;
        const target = Rules.unitAt(this.units, x, y);
        if (!target || target.side === unit.side) {
            this.notify('Selecione um alvo inimigo.');
            return;
        }
        const distance = Math.abs(x - unit.x) + Math.abs(y - unit.y);
        if (distance > unit.range) {
            this.notify(`Alvo fora de alcance (alcance: ${unit.range}).`);
            return;
        }
        const result = unit.attack(target);
        if (!result.fired) {
            this.notify('Sem munição.');
            this.updateUnitInfo(unit);
            return;
        }
        this.faceToward(unit, target.x, target.y);
        this.addOrderLine('fire', unit.x, unit.y, target.x, target.y, unit.side);
        this.addEffect('muzzle', { x: unit.x, y: unit.y, life: 12 });
        this.addEffect('tracer', { x0: unit.x, y0: unit.y, x1: target.x, y1: target.y, side: unit.side, life: 22 });
        const attacker = `${Rules.SIDE_NAMES[unit.side]}: ${this.unitLabel(unit)}`;
        this.log(`${attacker} atingiu ${this.unitLabel(target)} inimiga: -${Math.round(result.damage)} de vida.`);
        if (result.killed) {
            this.addEffect('explosion', { x: target.x, y: target.y, life: 36 });
            this.units = this.units.filter(u => u !== target);
            this.log(`Baixa: ${this.unitLabel(target)} de ${Rules.SIDE_NAMES[target.side]} foi destruída.`);
            this.checkVictory();
        } else {
            this.addEffect('hit', { x: target.x, y: target.y, life: 18 });
        }
        this.updateUnitInfo(unit);
    }

    // Ordens sem alvo no mapa: valem para a unidade selecionada assim que o botão é clicado.
    applySelfOrder(action) {
        const unit = this.selectedUnit;
        if (!unit || this.isPaused || this.gameOver) return;
        const who = `${Rules.SIDE_NAMES[unit.side]}: ${this.unitLabel(unit)}`;
        if (action === 'hide') {
            const cover = Rules.coverNearby(this.map, unit.x, unit.y);
            if (!cover) {
                this.notify('Sem cobertura: a unidade precisa estar sobre ou ao lado de árvore, casa, trincheira ou cratera.');
                return;
            }
            unit.state = 'hidden';
            this.log(`${who} ocultou-se (${Rules.COVER_NAMES[cover]}).`);
        } else if (action === 'defend') {
            unit.state = 'defending';
            this.log(`${who} assumiu posição defensiva.`);
        }
        this.currentAction = null;
        document.querySelectorAll('#actions button').forEach(btn => btn.classList.remove('selected-action'));
        this.updateUnitInfo(unit);
    }

    checkFlagCapture(unit, x, y) {
        const flag = this.map.flags.find(f => f.x === x && f.y === y);
        if (flag && flag.owner !== unit.side) {
            flag.owner = unit.side;
            this.log(`Bandeira ${this.coord(x, y)} capturada pelos ${Rules.SIDE_NAMES[unit.side]}.`);
            this.checkVictory();
        }
    }

    // Vitória imediata (todas as bandeiras ou inimigo eliminado).
    checkVictory() {
        const result = Rules.evaluate({ flags: this.map.flags, units: this.units });
        if (result) this.endGame(result);
    }

    endGame(result) {
        if (this.gameOver) return;
        this.gameOver = true;
        clearInterval(this.timer);
        this.clearToast();
        this.selectedUnit = null;
        this.currentAction = null;
        this.disableActions();
        const text = Rules.describeResult(result);
        this.log(`Operação encerrada: ${text.title}. ${text.reason}`);
        this.showEndScreen(text);
    }

    showEndScreen(text) {
        const overlay = document.getElementById('endOverlay');
        if (!overlay) return;
        document.getElementById('endTitle').textContent = text.title;
        document.getElementById('endReason').textContent = text.reason;
        const stats = document.getElementById('endStats');
        stats.textContent = '';
        text.lines.forEach(line => {
            const row = document.createElement('div');
            row.textContent = line;
            stats.appendChild(row);
        });
        overlay.hidden = false;
    }

    endTurn() {
        if (this.gameOver || this.isPaused) return;
        if (this.gamePhase === 'setup') {
            if (this.currentPlayer === 'Allies') {
                this.currentPlayer = 'Germany';
                this.log('Aliados concluíram o posicionamento. Vez da Alemanha.');
            } else {
                this.log('Alemanha concluiu o posicionamento.');
                this.startBattlePhase();
                return;
            }
        } else {
            this.currentPlayer = this.currentPlayer === 'Allies' ? 'Germany' : 'Allies';
            this.log(`Turno: ${Rules.SIDE_NAMES[this.currentPlayer]}.`);
        }
        this.selectedUnit = null;
        this.currentAction = null;
        // Desativa os botões de ação quando o turno termina
        this.disableActions();
        this.refreshTurnUi();
    }

    setAction(action) {
        if (this.gameOver) return;
        if (action === 'hide' || action === 'defend') {
            this.applySelfOrder(action);
            return;
        }
        this.currentAction = action;
        document.querySelectorAll('#actions button').forEach(btn => {
            btn.classList.toggle('selected-action', btn.getAttribute('onclick') === `game.setAction('${action}')`);
        });
    }

    startGameLoop() {
        const gameLoop = () => {
            this.draw();
            requestAnimationFrame(gameLoop);
        };
        gameLoop();
    }
}

// Initialize game when page loads
window.onload = () => {
    window.game = new Game();
};
