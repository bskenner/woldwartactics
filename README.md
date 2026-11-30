# Salisbury 1945 — Kampfgruppe Berger

Táctica em **tempo real**, vista de cima, no espírito de *Close Combat*. História alternativa: a Segunda Guerra não acaba em 1945 e um *Kampfgruppe* alemão desembarca em **Salisbury Beach**, Massachusetts. O jogador comanda os alemães. Interface e briefings em pt-BR.

Recorte jogável desta entrega: **Missão 1 — Ocean Front**. A campanha (7 missões, persistência, munição escassa de canhão) está desenhada em `docs/design-campanha.md`. As notas de lugar e de época estão em `docs/pesquisa-salisbury-1945.md`.

O visual (pixel art contínua, cromado Windows 95) parte do trabalho de *Close Combat* (1996) do PR #3. Nenhum asset proprietário é usado. O cenário da Argonne (1917, por turnos) deixou de ser o caminho de jogo; o código e os testes antigos permanecem no repositório como legado.

## Premissa curta

- No máximo dois Panzer IV e um Sherman em toda a campanha. Começa-se com a **«Elsbeth»** e **6 projéteis de canhão**, mostrados ao jogador. A «Grete» (segundo carro) tem o destino revelado na missão 4. O Sherman entra só na missão 6.
- Um tanque que gaste as seis granadas **continua em campo com o canhão vazio** até uma reposição anunciada no briefing.
- Veteranos alemães de companhias diferentes, reunidos às pressas; americanos locais inexperientes e dois sargentos em recuperação. Os chefes têm nome.
- Persistência entre missões (sobreviventes, fadiga, veículos, munição) em `localStorage`.

## Como rodar

```bash
python3 -m venv .venv
.venv/bin/pip install flask
.venv/bin/python main.py
# http://127.0.0.1:5000
```

Controles: clicar numa esquadra ou no Panzer, escolher uma ordem (Mover, Correr, Ocultar, Defender, Disparar, Recuar) e clicar no destino ou no alvo. **Espaço** pausa. Arrastar o mapa e roda do rato para o zoom. **Encerrar acção** abre o debrief e grava a campanha.

### Testes

```bash
node --test tests/*.test.js
```

Cobre as regras antigas (legado Argonne), a arte, e as regras novas: 6 projéteis e canhão vazio, persistência, moral/rendição, fadiga, linha de visão.

## Estrutura

```
main.py                      Flask (rota /)
docs/pesquisa-salisbury-1945.md
docs/design-campanha.md
templates/index.html         briefing, combate, debrief, stub da missão 2
static/css/style.css
static/js/campaign.js        regras puras da campanha
static/js/salisbury-map.js   mapa original da Ocean Front
static/js/game-rt.js         laço em tempo real
static/js/sprites.js         pixel art (partilhada com o visual CC1)
static/js/rules.js, map.js, units.js, game.js   legado (Argonne, por turnos)
tests/
```

## Lacunas desta entrega

- Só a missão 1 é jogável; a 2 é um briefing que lê o estado gravado. Missões 3–7 estão no documento de desenho.
- A IA americana é simples (segura, dispara a visíveis, recua ou rende-se).
- Sem som, sem campanha com mapa estratégico, sem o Sherman em jogo.
