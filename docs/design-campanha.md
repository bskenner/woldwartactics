# Desenho da campanha — Salisbury, 1945

Jogo de táctica em tempo real, vista de cima, no espírito de *Close Combat*.  
O jogador comanda o lado **alemão**. Interface e briefings em pt-BR, com patentes e nomes de época.

## Premissa

A Segunda Guerra não termina em 1945. Um *Kampfgruppe* alemão, reunido às pressas com veteranos de companhias diferentes, desembarca na costa de Massachusetts, na barreira de **Salisbury Beach**. Do outro lado, uma unidade local de pouca experiência (State Guard / vigia costeira) e dois sargentos veteranos em recuperação tentam segurar a praia, a Broadway e, mais tarde, a Route 1A até Salisbury Square.

Não é uma invasão de exércitos inteiros: é um combate de pequenas equipas, com pouca munição, fadiga e a possibilidade real de rendição. No máximo **dois** carros alemães e **um** Sherman americano aparecem em toda a campanha.

## Facções

### Kampfgruppe Berger (jogador)

Veteranos de companhias distintas, embarcados juntos, ainda a aprender os nomes uns dos outros.

| Id | Chefe | Patente | Origem | Papel | Exp. inicial | Fadiga inicial |
| --- | --- | --- | --- | --- | --- | --- |
| elsbeth | Friedrich Berger | Leutnant | 8. Kompanie, PzRgt | Panzer IV Ausf. J «Elsbeth» | 0,78 | 0,35 |
| reinhardt | Klaus Reinhardt | Feldwebel | 3. Kompanie, PzGren | esquadra de fuzileiros | 0,72 | 0,40 |
| voigt | Hans Voigt | Unteroffizier | 7. Kompanie, Grenadier | esquadra de MG 42 | 0,70 | 0,38 |
| kruger | Walter Krüger | Obergefreiter | 2. Kompanie, Pionier | pioneiros de assalto | 0,65 | 0,45 |
| stein | Otto Stein | Unteroffizier | 5. Kompanie, Infanterie | fuzileiros (junta-se tarde) | 0,60 | 0,42 |

O segundo carro alemão, o Panzer IV «Grete» do Feldwebel Josef Hahn (11. Kompanie, mesmo regimento), **não está disponível** na missão 1. O seu destino é um mistério de briefing até ser esclarecido na missão 4.

### Defesa de Salisbury (IA)

Unidade local inexperiente, reforçada por dois veteranos ainda a recuperar de ferimentos na Europa (passagem plausível por Fort Devens ou hospital de retaguarda — Devens não é cenário).

| Id | Chefe | Patente | Origem | Papel | Exp. inicial | Fadiga inicial |
| --- | --- | --- | --- | --- | --- | --- |
| riley | Thomas «Tom» Riley | Sergeant | Massachusetts State Guard, praia | fuzileiros locais (verdes) | 0,22 | 0,10 |
| pavone | Edward «Eddie» Pavone | Corporal | guardas da Broadway | fuzileiros locais (verdes) | 0,18 | 0,12 |
| miller | Frank Miller | Staff Sergeant | veterano (Europa), em recuperação | esquadra de BAR, mais firme | 0,68 | 0,30 |
| chase | William «Bill» Chase | Sergeant | veterano (Europa), em recuperação | fuzileiros, efectivo reduzido | 0,62 | 0,33 |

O jogador deve reconhecer estes nomes até à última missão: quem chegou, quem caiu, quem se rendeu.

## Estrutura da campanha (7 missões)

1. **Ocean Front** (recorte jogável). Desembarque na areia, atravessar dunas e o passeio de madeira, tomar o primeiro quarteirão da Broadway (lojas e cottages, com interiores simples). *Elsbeth* começa com **6** projéteis. Americanos: Riley, Pavone e Miller. Stein ainda não desembarcou (fica no estado da campanha como «em trânsito»).
2. **As dunas**. Empurrão para sul, através das dunas e do *salt marsh* raso, em direcção à reserva. *Stub* nesta entrega: lê o estado gravado, mostra sobreviventes / fadiga / projéteis e a linha de reposição (nesta noite: **nenhuma** granada de canhão).
3. **A Reserva**. Combate em redor dos *Panama mounts* vazios e do antigo quartel da reserva estadual. Objectivo: um ponto de observação sobre a foz.
4. **A foz do Merrimack** — **destino do segundo tanque**. Ao alcançar a margem norte da foz, o *Kampfgruppe* encontra o casco do «Grete», atolado no pântano da vazante, com o canhão ainda virado para Plum Island. Hahn e dois tripulantes morreram no resgate; o motorista, Gefreiter Paul Neumann, é recuperado e pode entrar como infantaria (o carro está perdido de vez). Plum Island fica à vista; não se atravessa o rio nesta missão.
5. **Beach Road**. Avanço para oeste pela Route 1A (Beach Road): *motor courts*, bombas de gasolina, diners. A defesa americana começa a organizar-se rumo a Salisbury Square.
6. **O Sherman na 1A**. Entra o **único Sherman** da campanha (M4A3, também com 6 granadas), vindo à pressa de um depósito via Newburyport. É a primeira vez que *Elsbeth* enfrenta um carro de combate. Se o canhão alemão ainda estiver vazio e não tiver havido reposição no briefing, o jogador luta em desvantagem explícita.
7. **Salisbury Square**. Assalto final ao Common e à *Town Hall*. Os chefes que sobreviveram — Reinhardt, Voigt, Krüger, Stein, Berger, e do outro lado Riley, Pavone, Miller, Chase — são nomeados no briefing e no debrief. Não há terceiro tanque alemão nem segundo Sherman.

Reposições (quando existirem) são **sempre anunciadas no briefing** da missão seguinte. Uma reposição típica, se o desenho a conceder mais tarde, seria «3 granadas para a *Elsbeth*» — nunca um reabastecimento silencioso. Um tanque que gastou as 6 continua na campanha **com o canhão vazio** até haver carga nova. Carros perdidos não regressam.

## Estado persistente

Gravado em `localStorage` (`wwt-salisbury-campaign`) no fim de cada missão:

- missão seguinte a jogar;
- lista de chefes alemães e americanos: vivo / rendido / morto, vida, moral, fadiga, experiência, munição ligeira;
- tanques: `shells` (0–6), `lost`, `gunEmpty`;
- destino do «Grete» (`unknown` até à missão 4, depois `lost-marsh`);
- se o Sherman já entrou e se foi destruído;
- texto de reposição do *próximo* briefing (pode ser nulo).

A missão 2, nesta entrega, só lê e mostra este estado.

## Sistemas em tempo real

O combate não é por turnos. O laço corre em `requestAnimationFrame`, com **espaço** a pausar.

**Ordens** (por esquadra ou pelo carro): *Mover*, *Correr*, *Ocultar/Emboscar*, *Defender*, *Disparar*, *Recuar*. Correr atravessa mais depressa mas acumula fadiga. Ocultar exige cobertura (edifício, duna, interior). Recuar força um movimento para trás e tenta recuperar moral.

**Moral** (por esquadra, derivada dos homens e do fogo recebido):

| Estado | Condição típica | Efeito |
| --- | --- | --- |
| Em ordem | moral alta | obedece normalmente |
| Abalado | moral média / supressão | pontaria e velocidade piores |
| Imobilizado | moral baixa ou supressão forte | não avança; pode defender e devolver fogo fraco |
| Em pânico | moral muito baixa | foge ou fica preso; risco de rendição |
| Rendido | ver regras abaixo | sai do combate, sobrevive para a campanha |

**Fadiga:** aumenta ao correr e em combate prolongado; desce devagar parado ou em defesa. Fadiga alta reduz velocidade, piora a moral sob fogo e acelera o caminho para «imobilizado».

**Supressão:** cada impacto próximo sobe um contador que decai com o tempo. Alimenta os estados de moral.

**Rendição:** uma esquadra rende-se se estiver *em pânico* (ou moral ≤ 10) **e** (inimigo visível a 2 tiles **ou** mais de metade dos homens fora de combate). Veteranos (exp. alta) resistem mais. Um carro não se «rende»: abandona-se (tripulação rende-se ou foge) e marca-se `lost`.

**Linha de visão:** raio discreto (Bresenham). Edifícios e dunas bloqueiam. Interiores: quem está dentro vê o interior e as aberturas (portas); de fora só se vê a fachada, salvo a porta. A areia, o passeio e a estrada não bloqueiam.

**Munição de canhão:** cada disparo do KwK 40 gasta 1 dos 6 projéteis. O contador é sempre visível. Com 0, o estado é **CANHÃO VAZIO**: o carro continua no mapa (metralhadora, atropelamento simbólico não se modela), mas o canhão não dispara até uma reposição anunciada. A MG do carro usa uma reserva à parte, mais folgada.

## Mapa da missão 1 (ficção do jogo)

Vista de cima, estética do PR #3 (pixel art contínua, cromado Win95). De leste para oeste: rebentação e praia, dunas, passeio de madeira da Ocean Front, cottages com interiores, um quarteirão de lojas da Broadway (letreiros de época inventados: *Frolics Hall*, *Kelly's Lunch*, *Railroad Drugs*, *Beach Novelty*), uma estrada local. O *Wildcat* e o Dodgem aparecem só como silhueta/fundo, não como atrações jogáveis. Alemães entram pela areia; americanos seguram cottages e a Broadway.

## Tabela de equilíbrio inicial (missão 1)

| Elemento | Valor de partida | Notas |
| --- | --- | --- |
| Projéteis da *Elsbeth* | **6** | visíveis; o 6.º tiro deixa o canhão vazio |
| MG do Panzer | 40 rajadas | não substitui o canhão |
| Esquadras alemãs em campo | Berger + Reinhardt, Voigt, Krüger | Stein em trânsito |
| Esquadras americanas | Riley, Pavone, Miller | Chase entra numa missão seguinte |
| Alcance do canhão | 8 tiles (Manhattan) | infantil e MG: 3–5 |
| Objectivo | tomar 2 pontos na Broadway **ou** romper a defesa (mortos/rendidos) | «Encerrar acção» também fecha o recorte, para testes |

Ajustar depois de jogar: se 6 granadas forem demasiado decisivas contra infantaria em casa, baixar o dano do HE contra interiores ou exigir um segundo impacto.

## O que esta entrega implementa

- Missão 1 jogável em tempo real, com briefing e debrief, persistência, IA simples (segurar, disparar a visíveis, recuar/render-se se a moral cair).
- Missão 2 como *stub* de campanha (lê o estado e mostra a linha de reposição).
- Missões 3–7 e o Sherman ficam descritas, não jogáveis.

## Atualização — escolha de lado, batalhas de 15 minutos e visual mais próximo do CC1

**Escolha de lado.** Como no Close Combat, antes da campanha o jogador escolhe:

- **Kampfgruppe Berger (Alemanha)** — ataque; Panzer IV «Elsbeth» com 6 projéteis.
- **Defesa de Salisbury (EUA)** — Guarda Estadual de Massachusetts com veteranos em recuperação (Riley, Pavone, Miller; Chase chega depois). O único Sherman (M4A3, Sgt. Raymond Doucette, depósito de Newburyport) só entra na **missão 6**, com 6 granadas.

O outro lado fica com a IA. Os dois lados vivem a mesma história, com os mesmos chefes nomeados. Cada lado tem o seu briefing de época, o seu debrief e a sua campanha gravada em chave própria do `localStorage` (`wwt-salisbury-campaign-de` / `wwt-salisbury-campaign-us`).

**Relógio.** Cada batalha dura `Campaign.BATTLE_SECONDS` (15 × 60 s), em tempo real 1:1. O relógio regressivo fica no topo da barra direita e na barra de menus; pausa com Espaço (fica amarelo), e no último minuto fica vermelho e pisca. Ao chegar a 00:00 a batalha termina: os alemães vencem se controlarem todos os objetivos; nenhum = vitória americana; dividido = empate.

**Ritmo.** Para caber em 15 minutos, a infantaria anda ~0,42 casa/s e o tanque ~0,6. A IA alemã ataca em lanços (avança 3–4 casas, para 16–32 s, responde ao fogo) e poupa o canhão (só depois de 30 s, a até 6 casas, uma granada a cada 40 s). Os grupos do jogador respondem ao fogo sozinhos; o canhão do tanque nunca dispara sem ordem.

**Visual.** Terreno pintado pixel a pixel (`static/js/cc1-art.js`): grama pontilhada de verdes e marrons, bosquetes de copas redondas com sombra, sebes, muros de pedra, cercas e trincheiras finas, crateras com raios de terra, telhados de tábuas alaranjadas com vigas, arame farpado e uma barcaça de desembarque encalhada. Soldados de poucos pixels (verde-oliva americano, cinza-campo alemão). Barra de comandos estreita à direita com ícones quadrados e moral das forças; painel inferior em quatro partes (lista de grupos com estado colorido, soldados com arma e munição AP, mensagens, minimapa).

## Passe visual 3 (estética "Off the Beach" do CC1)

- Terreno pré-renderizado uma vez: grama granulada clara, campos de feno/trigo ocre com borda rasgada e sebes, trilhas de terra tracejadas, muros de pedra cinza, pátio de pedra da delegacia, arvoredos densos de copas pequenas (verde e outono) com sombra a sudeste, arbustos soltos e muitas crateras pequenas avermelhadas.
- Nomes dos prédios em texto branco com sombra direto no mapa.
- Soldados individuais em linha solta, com animação de passo, deitado e clarão de tiro.
- Grupo selecionado mostra ícone e nome; ordem de tiro mostra linha vermelha até o alvo.
- Inimigos fora da linha de visão ficam ocultos no mapa e no minimapa (revelados por 3 s ao atirar).
- Granadas de canhão carimbam crateras novas no terreno e soltam fumaça; tanques destruídos fumegam.
- Painel: barras "Contra pessoal" / "Contra blindado", ficha com posto (Líder/Soldado), munição, saúde, moral e fôlego; medidor vertical de moral das forças; botões verdes/vermelhos com texto amarelo; minimapa maior.
