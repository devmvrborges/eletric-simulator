/* ==========================================================================
   exemplo.js — Projeto de demonstração
   ========================================================================== */
(function (raiz) {
  'use strict';
  var T = (typeof require !== 'undefined' && typeof module !== 'undefined')
    ? require('./tipos.js') : { TIPOS: raiz.TIPOS };
  var TIPOS = T.TIPOS;

  function exemplo() {
    var p = { nome: 'Casa — exemplo', tensaoFN: 127, tensaoFF: 220, seq: 1, comps: [], fios: [] };
    var n = 1;
    function add(tipo, x, y, props, st) {
      var d = TIPOS[tipo];
      var c = {
        id: 'c' + (n++), tipo: tipo, x: x, y: y,
        p: Object.assign(JSON.parse(JSON.stringify(d.padrao || {})), props || {}),
        st: Object.assign(JSON.parse(JSON.stringify(d.estado || {})), st || {})
      };
      p.comps.push(c); return c;
    }
    function fio(a, ta, b, tb, cor) {
      p.fios.push({ id: 'f' + (n++), de: { c: a.id, t: ta }, para: { c: b.id, t: tb }, cor: cor || null });
    }

    var q  = add('quadro', 40, 210, { rotulo: 'QDC' });
    var dr = add('dr', 250, 190, { rotulo: 'DR1', corrente: 40, sensibilidade: 30 });
    var d1 = add('disjuntor', 440, 70,  { rotulo: 'C1-Luz', corrente: 10 });
    var d2 = add('disjuntor', 440, 330, { rotulo: 'C2-Tomadas', corrente: 20 });

    fio(q, 'F1', dr, 'inF');
    fio(q, 'N',  dr, 'inN');
    fio(dr, 'outF', d1, 'in');
    fio(dr, 'outF', d2, 'in');

    /* Corredor: paralelo + intermediário + paralelo (3 pontos de comando) */
    var p1 = add('paralelo', 600, 50,  { rotulo: 'P1' });
    var im = add('intermediario', 730, 50, { rotulo: 'I1' });
    var p2 = add('paralelo', 860, 50,  { rotulo: 'P2' });
    p2.virado = true;   // comum à direita, retornos à esquerda
    var l1 = add('lampada', 990, 52, { rotulo: 'L1', potencia: 12, ambiente: 'Corredor' });
    fio(d1, 'out', p1, 'c');
    fio(p1, 'r1', im, 'a1');
    fio(p1, 'r2', im, 'a2');
    fio(im, 'b1', p2, 'r1');
    fio(im, 'b2', p2, 'r2');
    fio(p2, 'c', l1, 'a');
    fio(l1, 'b', dr, 'outN');

    /* Sala: interruptor simples com duas lâmpadas em paralelo */
    var s1 = add('interruptor', 600, 180, { rotulo: 'S1' });
    var l2 = add('lampada', 780, 160, { rotulo: 'L2', potencia: 9, ambiente: 'Sala' });
    var l3 = add('lampada', 780, 265, { rotulo: 'L3', potencia: 9, ambiente: 'Sala' });
    fio(d1, 'out', s1, 'c');
    fio(s1, 'r', l2, 'a');
    fio(s1, 'r', l3, 'a');
    fio(l2, 'b', dr, 'outN');
    fio(l3, 'b', dr, 'outN');

    /* Tomadas da sala */
    var t1 = add('tomada', 620, 340, { rotulo: 'TUG1', potencia: 600, ambiente: 'Sala' });
    var t2 = add('tomada', 620, 450, { rotulo: 'TUG2', potencia: 300, ambiente: 'Sala' });
    fio(d2, 'out', t1, 'F');
    fio(d2, 'out', t2, 'F');
    fio(t1, 'N', dr, 'outN');
    fio(t2, 'N', dr, 'outN');
    fio(t1, 'T', q, 'T');
    fio(t2, 'T', q, 'T');

    /* Campainha */
    var b1 = add('botao', 800, 370, { rotulo: 'B1' });
    var cp = add('campainha', 930, 366, { rotulo: 'CP1', potencia: 15, ambiente: 'Entrada' });
    fio(d2, 'out', b1, 'c');
    fio(b1, 'r', cp, 'a');
    fio(cp, 'b', dr, 'outN');

    add('nota', 40, 440, { rotulo: 'Corredor: 3 pontos de comando\n(P1 + I1 + P2).' });
    add('nota', 40, 510, { rotulo: 'Sala: 1 interruptor para\nduas lâmpadas em paralelo.' });

    p.seq = n + 1;
    return p;
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = { exemplo: exemplo };
  else raiz.Exemplo = { exemplo: exemplo };
})(typeof window !== 'undefined' ? window : globalThis);
