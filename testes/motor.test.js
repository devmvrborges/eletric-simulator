/* Testes do motor de simulação — rodar com:  node testes/motor.test.js  */
var M = require('../js/motor.js');
var T = require('../js/tipos.js');

var falhas = 0, total = 0;
function ok(nome, cond, extra) {
  total++;
  if (cond) console.log('  ok   ' + nome);
  else { falhas++; console.log('  FALHA ' + nome + (extra ? '  -> ' + extra : '')); }
}
function titulo(t) { console.log('\n' + t); }

var seq = 0;
function comp(tipo, extraP, extraSt) {
  var d = T.TIPOS[tipo];
  var c = {
    id: 'c' + (++seq), tipo: tipo, x: 0, y: 0,
    p: Object.assign({}, d.padrao, extraP || {}),
    st: Object.assign({}, d.estado || {}, extraSt || {})
  };
  return c;
}
function proj(comps, fios) {
  return { nome: 't', tensaoFN: 127, tensaoFF: 220, comps: comps, fios: (fios || []).map(function (f, i) {
    return { id: 'f' + i, de: { c: f[0], t: f[1] }, para: { c: f[2], t: f[3] } };
  }) };
}
function carga(r, id) { return r.cargas.filter(function (c) { return c.id === id; })[0]; }

/* ---------------------------------------------------------------- */
titulo('1) Circuito simples: quadro -> disjuntor -> interruptor -> lâmpada -> neutro');
(function () {
  var q = comp('quadro'), d = comp('disjuntor', { corrente: 10 }),
      s = comp('interruptor'), l = comp('lampada', { potencia: 100 });
  var p = proj([q, d, s, l], [
    [q.id, 'F1', d.id, 'in'],
    [d.id, 'out', s.id, 'c'],
    [s.id, 'r', l.id, 'a'],
    [l.id, 'b', q.id, 'N']
  ]);
  var r = M.simular(p);
  ok('lâmpada apagada com interruptor aberto', carga(r, l.id).on === false);

  s.st.on = true;
  r = M.simular(p);
  ok('lâmpada acesa com interruptor fechado', carga(r, l.id).on === true);
  ok('tensão = 127 V', carga(r, l.id).V === 127, carga(r, l.id).V);
  ok('corrente ~0,79 A', Math.abs(carga(r, l.id).I - 100 / 127) < 0.01, carga(r, l.id).I);
  ok('disjuntor mede a mesma corrente', Math.abs(r.medicoes[d.id].I - 100 / 127) < 0.01, r.medicoes[d.id].I);
  ok('fio do retorno é colorido como retorno',
     r.noDe(s.id, 'r').cor === T.CORES.RETORNO, r.noDe(s.id, 'r').cor);

  d.st.on = false;
  r = M.simular(p);
  ok('disjuntor desligado apaga a lâmpada', carga(r, l.id).on === false);
})();

/* ---------------------------------------------------------------- */
titulo('2) Two-way: dois interruptores paralelos comandam a mesma lâmpada');
(function () {
  var q = comp('quadro'), d = comp('disjuntor'),
      p1 = comp('paralelo'), p2 = comp('paralelo'), l = comp('lampada');
  var p = proj([q, d, p1, p2, l], [
    [q.id, 'F1', d.id, 'in'],
    [d.id, 'out', p1.id, 'c'],
    [p1.id, 'r1', p2.id, 'r1'],
    [p1.id, 'r2', p2.id, 'r2'],
    [p2.id, 'c', l.id, 'a'],
    [l.id, 'b', q.id, 'N']
  ]);
  function acesa(a, b) { p1.st.pos = a; p2.st.pos = b; return carga(M.simular(p), l.id).on; }
  ok('0/0 acesa', acesa(0, 0) === true);
  ok('1/0 apagada', acesa(1, 0) === false);
  ok('0/1 apagada', acesa(0, 1) === false);
  ok('1/1 acesa', acesa(1, 1) === true);
})();

/* ---------------------------------------------------------------- */
titulo('3) Three-way com intermediário no meio');
(function () {
  var q = comp('quadro'), d = comp('disjuntor'),
      p1 = comp('paralelo'), im = comp('intermediario'), p2 = comp('paralelo'), l = comp('lampada');
  var p = proj([q, d, p1, im, p2, l], [
    [q.id, 'F1', d.id, 'in'],
    [d.id, 'out', p1.id, 'c'],
    [p1.id, 'r1', im.id, 'a1'],
    [p1.id, 'r2', im.id, 'a2'],
    [im.id, 'b1', p2.id, 'r1'],
    [im.id, 'b2', p2.id, 'r2'],
    [p2.id, 'c', l.id, 'a'],
    [l.id, 'b', q.id, 'N']
  ]);
  function est(a, m, b) { p1.st.pos = a; im.st.pos = m; p2.st.pos = b; return carga(M.simular(p), l.id).on; }
  // qualquer um dos três deve inverter o estado
  var base = est(0, 0, 0);
  ok('estado inicial 0/0/0 acesa', base === true);
  ok('mudar só o paralelo 1 inverte', est(1, 0, 0) === !base);
  ok('mudar só o intermediário inverte', est(0, 1, 0) === !base);
  ok('mudar só o paralelo 2 inverte', est(0, 0, 1) === !base);
  ok('mudar os três inverte', est(1, 1, 1) === !base);
  ok('mudar dois mantém', est(1, 1, 0) === base);
})();

/* ---------------------------------------------------------------- */
titulo('4) Curto-circuito fase-neutro desarma o disjuntor');
(function () {
  var q = comp('quadro'), d = comp('disjuntor', { corrente: 16 }), e = comp('emenda');
  var p = proj([q, d, e], [
    [q.id, 'F1', d.id, 'in'],
    [d.id, 'out', e.id, 'p'],
    [e.id, 'p', q.id, 'N']
  ]);
  var r = M.simular(p);
  ok('disjuntor desarmado', d.st.trip === true);
  ok('evento de curto registrado', r.eventos.some(function (x) { return /CURTO/.test(x.msg); }));
})();

/* ---------------------------------------------------------------- */
titulo('5) Sobrecarga: 3000 W num disjuntor de 10 A');
(function () {
  var q = comp('quadro'), d = comp('disjuntor', { corrente: 10 }),
      t = comp('tomada', { potencia: 3000 }, { on: true });
  var p = proj([q, d, t], [
    [q.id, 'F1', d.id, 'in'],
    [d.id, 'out', t.id, 'F'],
    [t.id, 'N', q.id, 'N'],
    [t.id, 'T', q.id, 'T']
  ]);
  var r = M.simular(p);
  ok('disjuntor de 10 A desarmou', d.st.trip === true);
  ok('mensagem de sobrecarga', r.eventos.some(function (x) { return /SOBRECARGA/.test(x.msg); }));

  d.st.trip = false; d.p.corrente = 32;
  r = M.simular(p);
  ok('com 32 A não desarma', d.st.trip === false);
  ok('corrente medida ~23,6 A', Math.abs(r.medicoes[d.id].I - 3000 / 127) < 0.1, r.medicoes[d.id].I);
})();

/* ---------------------------------------------------------------- */
titulo('6) DR desarma com falta à terra (e o disjuntor não)');
(function () {
  var q = comp('quadro'), d = comp('disjuntor', { corrente: 20 }), dr = comp('dr'),
      t = comp('tomada', { potencia: 100 }, { on: true, falta: true });
  var p = proj([q, d, dr, t], [
    [q.id, 'F1', d.id, 'in'],
    [d.id, 'out', dr.id, 'inF'],
    [q.id, 'N', dr.id, 'inN'],
    [dr.id, 'outF', t.id, 'F'],
    [dr.id, 'outN', t.id, 'N'],
    [t.id, 'T', q.id, 'T']
  ]);
  var r = M.simular(p);
  ok('DR desarmou', dr.st.trip === true);
  ok('disjuntor continua armado', d.st.trip === false);
})();

/* ---------------------------------------------------------------- */
titulo('7) 220 V entre F1 e F2');
(function () {
  var q = comp('quadro'), d = comp('disjuntor2p', { corrente: 32 }),
      t = comp('tomada220', { potencia: 4400, tensaoNom: 220 }, { on: true });
  var p = proj([q, d, t], [
    [q.id, 'F1', d.id, 'inA'],
    [q.id, 'F2', d.id, 'inB'],
    [d.id, 'outA', t.id, 'F'],
    [d.id, 'outB', t.id, 'N'],
    [t.id, 'T', q.id, 'T']
  ]);
  var r = M.simular(p);
  ok('tensão 220 V', carga(r, t.id).V === 220, carga(r, t.id).V);
  ok('corrente 20 A', Math.abs(carga(r, t.id).I - 20) < 0.1, carga(r, t.id).I);
  ok('não desarmou (32 A)', d.st.trip === false);
})();

/* ---------------------------------------------------------------- */
titulo('8) Sobretensão: lâmpada 127 V ligada entre fases');
(function () {
  var q = comp('quadro'), l = comp('lampada', { potencia: 100, tensaoNom: 127 });
  var p = proj([q, l], [
    [q.id, 'F1', l.id, 'a'],
    [q.id, 'F2', l.id, 'b']
  ]);
  var r = M.simular(p);
  ok('recebe 220 V', carga(r, l.id).V === 220);
  ok('aviso de sobretensão', r.eventos.some(function (x) { return /queimar/.test(x.msg); }));
})();

/* ---------------------------------------------------------------- */
titulo('9) Duas lâmpadas em paralelo somam corrente no disjuntor');
(function () {
  var q = comp('quadro'), d = comp('disjuntor', { corrente: 16 }),
      l1 = comp('lampada', { potencia: 100 }), l2 = comp('lampada', { potencia: 60 });
  var p = proj([q, d, l1, l2], [
    [q.id, 'F1', d.id, 'in'],
    [d.id, 'out', l1.id, 'a'],
    [d.id, 'out', l2.id, 'a'],
    [l1.id, 'b', q.id, 'N'],
    [l2.id, 'b', q.id, 'N']
  ]);
  var r = M.simular(p);
  ok('as duas acesas', carga(r, l1.id).on && carga(r, l2.id).on);
  ok('corrente = 160/127', Math.abs(r.medicoes[d.id].I - 160 / 127) < 0.01, r.medicoes[d.id].I);
  ok('potência total 160 W', Math.abs(r.totalP - 160) < 0.01, r.totalP);
})();

/* ---------------------------------------------------------------- */
titulo('10) Campainha com botão de pulso');
(function () {
  var q = comp('quadro'), b = comp('botao'), cp = comp('campainha', { potencia: 15 });
  var p = proj([q, b, cp], [
    [q.id, 'F1', b.id, 'c'],
    [b.id, 'r', cp.id, 'a'],
    [cp.id, 'b', q.id, 'N']
  ]);
  ok('em repouso, silenciosa', carga(M.simular(p), cp.id).on === false);
  b.st.on = true;
  ok('pressionado, toca', carga(M.simular(p), cp.id).on === true);
})();

/* ---------------------------------------------------------------- */
titulo('11) DR desarma se o neutro da carga não passa por ele');
(function () {
  var q = comp('quadro'), dr = comp('dr'), l = comp('lampada', { potencia: 60 });
  var p = proj([q, dr, l], [
    [q.id, 'F1', dr.id, 'inF'],
    [q.id, 'N', dr.id, 'inN'],
    [dr.id, 'outF', l.id, 'a'],
    [l.id, 'b', q.id, 'N']          // neutro direto do quadro: errado
  ]);
  var r = M.simular(p);
  ok('DR desarmou por desequilíbrio', dr.st.trip === true);

  // agora com o neutro correto
  var q2 = comp('quadro'), dr2 = comp('dr'), l2 = comp('lampada', { potencia: 60 });
  var p2 = proj([q2, dr2, l2], [
    [q2.id, 'F1', dr2.id, 'inF'],
    [q2.id, 'N', dr2.id, 'inN'],
    [dr2.id, 'outF', l2.id, 'a'],
    [l2.id, 'b', dr2.id, 'outN']
  ]);
  var r2 = M.simular(p2);
  ok('com o neutro pelo DR, não desarma', dr2.st.trip === false);
  ok('lâmpada acesa', carga(r2, l2.id).on === true);
})();

/* ---------------------------------------------------------------- */
titulo('12) Projeto de exemplo do aplicativo');
(function () {
  var E = require('../js/exemplo.js');
  var p = E.exemplo();
  var r = M.simular(p);
  var trip = p.comps.filter(function (c) { return c.st && c.st.trip; });
  ok('nenhuma proteção desarmada', trip.length === 0,
     trip.map(function (c) { return c.p.rotulo; }).join(','));
  ok('sem curto-circuito', r.curtos.length === 0);
  ok('sem eventos de erro', !r.eventos.some(function (e) { return e.nivel === 'erro'; }),
     JSON.stringify(r.eventos));

  // liga tudo e confere que as lâmpadas acendem
  p.comps.forEach(function (c) {
    if (['interruptor', 'botao', 'sensor'].indexOf(c.tipo) >= 0) c.st.on = true;
    if (c.tipo === 'tomada') c.st.on = true;
  });
  r = M.simular(p);
  var lamps = r.cargas.filter(function (c) { return c.tipo === 'lampada'; });
  ok('todas as lâmpadas acesas', lamps.every(function (l) { return l.on; }),
     lamps.map(function (l) { return l.rotulo + '=' + l.on; }).join(' '));
  ok('todas em 127 V', lamps.every(function (l) { return l.V === 127; }));
  var d2 = p.comps.filter(function (c) { return c.p.rotulo === 'C2-Tomadas'; })[0];
  ok('C2 mede ~7,2 A (900 W + campainha)', r.medicoes[d2.id].I > 7 && r.medicoes[d2.id].I < 7.5,
     r.medicoes[d2.id].I);
  ok('nada desarmou com tudo ligado', p.comps.filter(function (c) { return c.st && c.st.trip; }).length === 0);

  // three-way: mexer só no P1 do corredor apaga L1
  var p1 = p.comps.filter(function (c) { return c.p.rotulo === 'P1'; })[0];
  p1.st.pos = 1;
  r = M.simular(p);
  var L1 = r.cargas.filter(function (c) { return c.rotulo === 'L1'; })[0];
  ok('P1 sozinho apaga L1', L1.on === false);
  var im = p.comps.filter(function (c) { return c.p.rotulo === 'I1'; })[0];
  im.st.pos = 1;
  r = M.simular(p);
  L1 = r.cargas.filter(function (c) { return c.rotulo === 'L1'; })[0];
  ok('I1 acende L1 de volta', L1.on === true);
})();

/* ---------------------------------------------------------------- */
titulo('13) Lâmpada queimada');
(function () {
  var q = comp('quadro'), d = comp('disjuntor', { corrente: 10 }),
      s = comp('interruptor', {}, { on: true }),
      l1 = comp('lampada', { potencia: 100 }),
      l2 = comp('lampada', { potencia: 100 });
  var p = proj([q, d, s, l1, l2], [
    [q.id, 'F1', d.id, 'in'],
    [d.id, 'out', s.id, 'c'],
    [s.id, 'r', l1.id, 'a'], [l1.id, 'b', q.id, 'N'],
    [s.id, 'r', l2.id, 'a'], [l2.id, 'b', q.id, 'N']
  ]);
  var r = M.simular(p);
  ok('as duas acesas no início', carga(r, l1.id).on && carga(r, l2.id).on);
  var Iantes = r.medicoes[d.id].I;

  l1.st.queimada = true;
  r = M.simular(p);
  var c1 = carga(r, l1.id), c2 = carga(r, l2.id);
  ok('a queimada não acende', c1.on === false);
  ok('mas continua com tensão nos terminais', c1.V === 127, c1.V);
  ok('marcada como alimentada', c1.alimentada === true);
  ok('não consome corrente', c1.I === 0, c1.I);
  ok('não consome potência', c1.P === 0, c1.P);
  ok('a outra continua acesa', c2.on === true);
  ok('a corrente do disjuntor caiu pela metade',
     Math.abs(r.medicoes[d.id].I - Iantes / 2) < 0.01, r.medicoes[d.id].I + ' vs ' + Iantes);
  ok('avisa que está queimada', r.eventos.some(function (e) { return /queimada/.test(e.msg); }));

  s.st.on = false;
  r = M.simular(p);
  ok('sem tensão, não avisa nada', !M.simular(p).eventos.some(function (e) { return /queimada/.test(e.msg); }));
  ok('alimentada = false com o interruptor aberto', carga(M.simular(p), l1.id).alimentada === false);

  l1.st.queimada = false; s.st.on = true;
  r = M.simular(p);
  ok('trocando a lâmpada, volta a acender', carga(r, l1.id).on === true);
  ok('corrente volta ao valor original', Math.abs(r.medicoes[d.id].I - Iantes) < 0.01);
})();

/* ---------------------------------------------------------------- */
titulo('14) Queima automática por sobretensão (opcional)');
(function () {
  var q = comp('quadro'), l = comp('lampada', { potencia: 100, tensaoNom: 127 });
  var p = proj([q, l], [[q.id, 'F1', l.id, 'a'], [q.id, 'F2', l.id, 'b']]);

  var r = M.simular(p);
  ok('com a opção desligada, não queima sozinha', l.st.queimada === false);
  ok('mas avisa que vai queimar', r.eventos.some(function (e) { return /vai queimar/.test(e.msg); }));

  p.queimaAuto = true;
  r = M.simular(p);
  ok('com a opção ligada, queima', l.st.queimada === true);
  ok('mensagem de que queimou', r.eventos.some(function (e) { return /QUEIMOU/.test(e.msg); }));
  ok('depois de queimada não acende', carga(r, l.id).on === false);
  ok('não avisa mais "vai queimar"', !r.eventos.some(function (e) { return /vai queimar/.test(e.msg); }));

  var cp = comp('campainha', { potencia: 15 });
  var pq = proj([comp('quadro'), cp], []);
  pq.fios = [{ id: 'y1', de: { c: pq.comps[0].id, t: 'F1' }, para: { c: cp.id, t: 'a' } },
             { id: 'y2', de: { c: pq.comps[0].id, t: 'N' }, para: { c: cp.id, t: 'b' } }];
  cp.st.queimada = true;                       // resíduo de projeto antigo
  ok('campainha não tem o estado "queimada"', !(T.TIPOS.campainha.estado && 'queimada' in T.TIPOS.campainha.estado));
  ok('e a marca residual é ignorada', carga(M.simular(pq), cp.id).on === true);

  var l2 = comp('lampada', { potencia: 100, tensaoNom: 220 });
  var p2 = proj([comp('quadro'), l2], []);
  p2.fios = [{ id: 'x1', de: { c: p2.comps[0].id, t: 'F1' }, para: { c: l2.id, t: 'a' } },
             { id: 'x2', de: { c: p2.comps[0].id, t: 'F2' }, para: { c: l2.id, t: 'b' } }];
  p2.queimaAuto = true;
  M.simular(p2);
  ok('lâmpada de 220 V em 220 V não queima', l2.st.queimada === false);
})();

console.log('\n=====================================');
console.log(falhas === 0 ? 'TODOS OS ' + total + ' TESTES PASSARAM' : falhas + ' de ' + total + ' FALHARAM');
console.log('=====================================');
process.exit(falhas ? 1 : 0);
