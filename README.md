# Frente Ocidental — WorldWarTactics

Jogo de tática por turnos para dois jogadores no mesmo computador (*hotseat*), ambientado na
Frente Ocidental de 1917 (setor Argonne). Aliados e Alemanha disputam 5 bandeiras num mapa de
40×30 quadrículas, com 100 unidades por lado. Interface em pt-BR, com estética visual inspirada
em *Close Combat* (1996, Atomic Games / Microsoft): vista de cima, soldados como figuras
pequenas, terreno em pixel art e cromado no estilo Windows 95. O cenário permanece a Argonne
de 1917 (sem tanques da Normandia). Nenhum asset proprietário do jogo original é usado.

## Como rodar

Requisitos: Python 3.11+ (Flask). Não há banco de dados nem build de front-end.

```bash
python3 -m venv .venv
.venv/bin/pip install flask
.venv/bin/python main.py
# abra http://127.0.0.1:5000
```

No Replit basta usar o botão **Run** (`.replit` já aponta para `python main.py`; o deploy usa gunicorn).

### Testes

Testes das regras puras (Node 18+, sem dependências):

```bash
node --test tests/*.test.js
```

## Controles

| Ação | Como |
| --- | --- |
| Mover a câmera | Arrastar o mapa com o mouse |
| Zoom | Roda do mouse ou botões **+** / **−** |
| Selecionar unidade | Clicar numa unidade do jogador da vez |
| Mover / Avanço cauteloso / Disparar | Escolher a ordem no painel e clicar no destino ou alvo |
| Ocultar / Defender | Clicar no botão (vale para a unidade selecionada, sem clicar no mapa) |
| Passar a vez | **Encerrar turno** (no posicionamento: **Concluir posicionamento** / **Iniciar batalha**) |
| Pausar | **Pausar operação** |

Clicar no tile de uma unidade da própria vez apenas troca a seleção.

## Regras atuais

**Fase de posicionamento (60 s, compartilhados pelos dois lados).** Começa com os Aliados.
Clique numa unidade sua e depois numa posição livre da zona destacada (Aliados: metade esquerda;
Alemanha: metade direita) para reposicioná-la. Não vale rio, bandeira, posição ocupada nem casa
para artilharia. **Concluir posicionamento** passa a vez; quando a Alemanha concluir (ou o tempo
acabar) a batalha começa, sempre com os Aliados.

**Fase de batalha (240 s).** Os jogadores se alternam em turnos (**Encerrar turno**).

- **Mover / Avanço cauteloso:** alcance por distância Manhattan (infantaria 3, metralhadora 2,
  artilharia 1; reduzido por cansaço). Não vale rio, posição ocupada (aliada ou inimiga) nem casa
  para artilharia. As estradas atravessam o rio.
- **Disparar:** alcance por distância Manhattan (infantaria 2, metralhadora 4, artilharia 5);
  cada tiro gasta 10 de munição, que pode chegar a 0 (o último tiro funciona). Sem munição não
  há disparo. Dano reduzido contra alvos ocultos/em defesa; bônus para veteranos e experientes.
- **Ocultar:** só vale se a unidade estiver sobre ou ao lado (inclusive na diagonal) de cobertura:
  árvore, casa, trincheira ou cratera.
- **Defender:** reduz o dano recebido.
- **Liderança** reduz a perda de moral (até 25%).
- **Bandeiras:** capturadas ao mover uma unidade para o tile da bandeira durante a batalha.

**Fim da operação**

1. Um lado controla as 5 bandeiras ou elimina o outro: vitória imediata.
2. Tempo esgotado: vence quem controla **mais bandeiras**.
3. Empate de bandeiras: vence quem tem **mais unidades** (equivale a menos baixas, pois os dois
   lados começam com 100).
4. Ainda empatado: **empate**.

A tela final mostra o motivo, as bandeiras e os efetivos de cada lado.

**Registro de operação:** lista os eventos reais (fases, turnos, movimentos, tiros, baixas,
capturas, pausa), mais recente primeiro. Ordens inválidas aparecem como aviso rápido sobre o mapa.

## Estrutura

```
main.py                 servidor Flask (uma rota: /)
templates/index.html    interface
static/css/style.css    estilo
static/js/rules.js      regras puras (sem DOM): zona, cobertura, ocupação, vitória, textos
static/js/sprites.js    pixel art original (terreno, soldados, retrato, efeitos)
static/js/units.js      classe Unit (atributos, movimento, combate)
static/js/map.js        classe GameMap (terreno procedural, bandeiras, desenho)
static/js/game.js       laço do jogo, entrada do mouse, fases, turnos, registro e UI
tests/rules.test.js     testes de rules.js, units.js e map.js
screenshots/, attached_assets/   imagens de referência do projeto
```


## Estética visual (Close Combat, 1996)

A apresentação foi refeita no espírito do primeiro *Close Combat* (julho de 1996), sem alterar
as regras de jogo — só o tamanho da quadrícula (48 px) e o zoom inicial (1,75×, até 3×)
mudam, para uma escala próxima da vista de Close Combat. O terreno é pré-renderizado numa
camada contínua (sem grelha visível), com ruído de gramado, sebes, muros, arame e trincheiras
em ziguezague; as unidades são figurinhas individuais com direcção e linhas de ordem.

- Mapa em pixel art procedural (gramado pontilhado, estradas de terra, bosques, casas de
  madeira, trincheiras, crateras, rio). `imageSmoothingEnabled` desligado / `image-rendering: pixelated`.
- Unidades: 6 figuras (infantaria), 3 + metralhadora, ou 4 + peça de artilharia. Uniforme cáqui
  (Aliados) e cinza-campo (Alemanha), com silhueta de capacete distinta. Pose e cor acompanham
  o estado já existente (oculto, defesa, moral baixa → deitado / ajoelhado, paleta “em ordem /
  suprimida / em pânico”), só no desenho.
- Disparo: traçador, clarão de boca e explosão/impacto, também só visuais.
- Interface: janela cinza chanfrada, barra de título azul, painel de ordens à direita, cais
  inferior com lista de efetivos, retrato 64×64, registro de mensagens e minimapa.

Referências usadas só para estudo (não incluídas no repositório):

- Artigo e captura da Wikipédia: [Close Combat (video game)](https://en.wikipedia.org/wiki/Close_Combat_(video_game)),
  [File:Close_combat_1996_battle.png](https://en.wikipedia.org/wiki/File:Close_combat_1996_battle.png)
- Galeria Windows no MobyGames (jogo de 1996, Moby ID 1964):
  [screenshots](https://www.mobygames.com/game/1964/close-combat/screenshots/windows/)
- Relato contemporâneo do layout: [The Computer Show, 1996](http://www.thecomputershow.com/computershow/reviews/closecombat.htm)

## Lacunas conhecidas

- **Sem IA**: só dois jogadores no mesmo teclado/mouse.
- **Sem fog of war**: o rótulo "Visibilidade: Limitada" é apenas texto; ocultar só afeta o dano.
- **Sem limite de ações por turno**: cada unidade pode agir várias vezes; só energia, alcance e
  munição limitam. Não há linha de visão nem *pathfinding* (o movimento é por distância).
- **`squadSize` não entra no combate** (só `leadership` foi ligada, na perda de moral).
- **Penalidades acumulam**: cansaço e moral baixa reduzem `moveRange`/`damage` de forma
  cumulativa a cada evento; `moveCheck` aplica a penalidade de cansaço em dobro; o alcance do
  avanço cauteloso usa o estado *anterior* da unidade (e não o da ordem atual).
- Uma unidade oculta continua oculta depois de disparar.
- O tempo de posicionamento (60 s) é compartilhado entre os dois lados.
- `pyproject.toml` lista Flask-SQLAlchemy, psycopg2, gunicorn e email-validator, mas só Flask
  é usado hoje (gunicorn serve o deploy do Replit).
- Sem salvar/carregar partida, campanha, som ou multiplayer online.
