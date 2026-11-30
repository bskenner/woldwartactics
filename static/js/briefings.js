// Textos de briefing e de lado (português do Brasil, tom de época).
// Os letreiros das lojas continuam em inglês de 1945 no mapa.
const Briefings = (() => {
    const SIDES = {
        Germany: {
            title: 'Kampfgruppe Berger',
            flag: 'Alemanha',
            blurb: 'Veteranos de companhias diferentes, reunidos às pressas. Um único Panzer IV, o «Elsbeth», com 6 projéteis de canhão. O destino do segundo tanque será revelado na campanha.',
            leaders: 'Lt. Berger · Fw. Reinhardt · Uffz. Voigt · Ogfr. Krüger · Uffz. Stein',
            role: 'Ataque: tomar o Kelly\'s Lunch e o Frolics Hall.'
        },
        Allies: {
            title: 'Defesa de Salisbury',
            flag: 'Estados Unidos',
            blurb: 'Guarda Estadual de Massachusetts, sem experiência de combate, com alguns veteranos em recuperação. Nenhum blindado: o único Sherman da campanha só chega na missão 6, com 6 granadas.',
            leaders: 'Sgt. Riley · Cpl. Pavone · S/Sgt. Miller · Sgt. Chase',
            role: 'Defesa: manter o Kelly\'s Lunch e o Frolics Hall por 15 minutos.'
        }
    };

    const MISSION1 = {
        Germany: {
            header: 'Ordem de operações — 14 de agosto de 1945',
            title: 'Missão 1 — Ocean Front',
            html: [
                '<p>Ao Leutnant <strong>Friedrich Berger</strong>, Kampfgruppe Berger.</p>',
                '<p>A guerra não acabou. Desembarcamos na barreira de <strong>Salisbury Beach</strong>, Massachusetts. À sua frente: a areia, as dunas, o calçadão de madeira da Ocean Front e o primeiro quarteirão da Broadway — chalés, o <em>Kelly\'s Lunch</em>, a farmácia, o salão <em>Frolics Hall</em>. Plum Island fica ao sul, do outro lado da foz do Merrimack; hoje não vamos até lá.</p>',
                '<p>O senhor leva o <strong>Panzer IV «Elsbeth»</strong> com <strong>seis</strong> projéteis de canhão. Seis. Cada um conta. O segundo tanque, o «Grete» do Feldwebel Hahn, ainda não deu notícias. Reinhardt (3. PzGren), Voigt (7. Grenadier, MG) e Krüger (2. Pionier) avançam com o senhor. Stein está em trânsito.</p>',
                '<p>A defesa é local: Guarda Estadual inexperiente, com pelo menos um veterano em recuperação. Tomem o <em>Kelly\'s</em> e o <em>Frolics</em> ou rompam a linha. Não desperdicem o canhão. O senhor tem <strong>15 minutos</strong> antes que cheguem reforços de Newburyport.</p>',
                '<p class="brief-sign">— Posto de praia, 04h10.</p>'
            ].join('')
        },
        Allies: {
            header: 'Mensagem urgente — QG, Guarda Estadual de Massachusetts — 14 de agosto de 1945',
            title: 'Missão 1 — Ocean Front',
            html: [
                '<p>Para: Sgt. <strong>Thomas Riley</strong>, comandante interino, setor Ocean Front, Salisbury Beach.</p>',
                '<p>1. Às 03h50 a patrulha costeira avistou embarcações inimigas ao largo da barreira. Força alemã desembarcada na areia, estimada em três grupos de infantaria e <strong>um</strong> carro de combate (Panzer IV). Repito: um tanque.</p>',
                '<p>2. O senhor dispõe dos grupos Riley e Pavone (Guarda Estadual) e da equipe BAR do S/Sgt. <strong>Frank Miller</strong>, veterano em recuperação. O Sgt. William Chase e seus homens ainda não chegaram de Amesbury.</p>',
                '<p>3. Missão: manter o <em>Kelly\'s Lunch</em> e o <em>Frolics Hall</em>. Não ceder a Broadway. Aguentem <strong>15 minutos</strong>, até a chegada dos reforços.</p>',
                '<p>4. Não há blindados disponíveis. Um Sherman M4A3 está no depósito de Newburyport e não chegará tão cedo. Não contem com ele.</p>',
                '<p class="brief-sign">— Cap. H. Sargent, Newburyport. Confirmar recebimento.</p>'
            ].join('')
        }
    };

    const DEBRIEF_TITLE = {
        Germany: 'Depois da Ocean Front — Kampfgruppe Berger',
        Allies: 'Depois da Ocean Front — Guarda Estadual'
    };

    const MISSION2_NOTE = {
        Germany: 'Stein desembarca nesta marcha. Chase, do lado americano, ainda não foi visto.',
        Allies: 'Chase chega de Amesbury com seus homens. O Sherman continua no depósito de Newburyport.'
    };

    // Grafias do português europeu que não devem aparecer na interface.
    const PT_PT_FORMS = ['acção', 'Acção', 'seleccion', 'Seleccion', 'Desembarcámos', 'contacto', 'actualiz',
        'objectivo', 'direcção', 'À espera', 'rendeu-se', 'vossa', 'Seleccione', 'equipa', 'registo', 'ecrã', 'esquadra'];

    return { SIDES, MISSION1, DEBRIEF_TITLE, MISSION2_NOTE, PT_PT_FORMS };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = Briefings;
