/* ==========================================================================
   app.js — Interface do simulador
   ========================================================================== */
(function () {
'use strict';

var $ = function (s) { return document.querySelector(s); };
var esc = Render.esc;
var CHAVE_LS = 'simEletrico.projeto.v1';

/* ------------------------------------------------------------------ estado */
var proj, vista = { x: 60, y: 40, z: 1 };
var modo = 'editar';
var sel = null;          // {k:'comp'|'fio', id}
var ligacao = null;      // {c, t, x, y}
var arraste = null;
var arrasteAlca = null;  // {fio, idx} — ponto de quebra sendo movido
var arrasteFio = null;   // fio prestes a ganhar um ponto de quebra
var pan = null;
var novoTipo = null;     // tipo escolhido na paleta (clique para posicionar)
var R = null;            // resultado da simulação
var pilhaU = [], pilhaR = [];
var abaAtual = 'prop';

function projVazio() {
  return { nome: 'Minha casa', tensaoFN: 127, tensaoFF: 220, seq: 1, comps: [], fios: [] };
}

/* ------------------------------------------------------------------ util */
function novoId(pref) { return pref + (proj.seq++); }
function tipoDe(c) { return TIPOS[c.tipo]; }
function acharComp(id) { for (var i = 0; i < proj.comps.length; i++) if (proj.comps[i].id === id) return proj.comps[i]; return null; }
function acharFio(id) { for (var i = 0; i < proj.fios.length; i++) if (proj.fios[i].id === id) return proj.fios[i]; return null; }
function termDef(c, tid) {
  var ts = tipoDe(c).terminais;
  for (var i = 0; i < ts.length; i++) if (ts[i].id === tid) return ts[i];
  return null;
}
function tx(c, x) { var d = tipoDe(c); return c.virado ? d.w - x : x; }
function posTerm(c, tid) {
  var t = termDef(c, tid); if (!t) return { x: c.x, y: c.y, lado: 0 };
  var d = tipoDe(c);
  var lx = tx(c, t.x);
  var lado = lx <= 0 ? -1 : (lx >= d.w ? 1 : 0);
  return { x: c.x + lx, y: c.y + t.y, lado: lado };
}
function nfmt(v, d) { return Number(v).toFixed(d === undefined ? 2 : d).replace('.', ','); }

/* ------------------------------------------------------------------ histórico */
function snapshot() {
  pilhaU.push(JSON.stringify(proj));
  if (pilhaU.length > 60) pilhaU.shift();
  pilhaR.length = 0;
  atualizaUndo();
}
function desfazer() {
  if (!pilhaU.length) return;
  pilhaR.push(JSON.stringify(proj));
  proj = JSON.parse(pilhaU.pop());
  sel = null; tudo();
}
function refazer() {
  if (!pilhaR.length) return;
  pilhaU.push(JSON.stringify(proj));
  proj = JSON.parse(pilhaR.pop());
  sel = null; tudo();
}
function atualizaUndo() {
  $('#btUndo').disabled = !pilhaU.length;
  $('#btRedo').disabled = !pilhaR.length;
}

/* ------------------------------------------------------------------ persistência */
function salvarLocal() {
  try { localStorage.setItem(CHAVE_LS, JSON.stringify(proj)); } catch (e) {}
}
function carregarLocal() {
  try {
    var s = localStorage.getItem(CHAVE_LS);
    if (s) { var p = JSON.parse(s); if (p && p.comps) return p; }
  } catch (e) {}
  return null;
}

/* ------------------------------------------------------------------ paleta */
function montaPaleta() {
  var cats = {};
  Object.keys(TIPOS).forEach(function (k) {
    var d = TIPOS[k];
    (cats[d.cat] = cats[d.cat] || []).push(k);
  });
  var h = '';
  Object.keys(cats).forEach(function (cat) {
    h += '<div class="cat">' + cat + '</div>';
    cats[cat].forEach(function (k) {
      var d = TIPOS[k];
      h += '<div class="item" data-tipo="' + k + '" draggable="true" title="' + esc(d.nome) + '">' +
             icone(k) + '<span>' + esc(d.nome) + '</span></div>';
    });
  });
  $('#paleta').innerHTML = h;
}
function icone(tipo) {
  var d = TIPOS[tipo];
  var c = { id: '_', tipo: tipo, x: 0, y: 0, p: Object.assign({}, d.padrao), st: Object.assign({}, d.estado || {}) };
  var esc2 = d.w / d.h;
  var w = 38, hgt = 34;
  var mi = Render.DESENHO[tipo](c, { proj: proj || projVazio(), carga: null });
  return '<svg width="' + w + '" height="' + hgt + '" viewBox="-3 -3 ' + (d.w + 6) + ' ' + (d.h + 6) + '">' + mi + '</svg>';
}

/* ------------------------------------------------------------------ criação */
function criar(tipo, x, y) {
  var d = TIPOS[tipo];
  if (d.unico && proj.comps.some(function (c) { return c.tipo === tipo; })) {
    aviso('Já existe um ' + d.nome + ' no projeto.', 'info'); return null;
  }
  snapshot();
  var c = {
    id: novoId('c'), tipo: tipo,
    x: Math.round((x - d.w / 2) / 10) * 10,
    y: Math.round((y - d.h / 2) / 10) * 10,
    p: JSON.parse(JSON.stringify(d.padrao || {})),
    st: JSON.parse(JSON.stringify(d.estado || {}))
  };
  // rótulo automático incremental
  if (c.p.rotulo) {
    var base = c.p.rotulo.replace(/\d+$/, ''), n = 1;
    while (proj.comps.some(function (o) { return o.p && o.p.rotulo === base + n; })) n++;
    c.p.rotulo = base + n;
  }
  proj.comps.push(c);
  sel = { k: 'comp', id: c.id };
  tudo();
  return c;
}

function apagarSel() {
  if (!sel) return;
  snapshot();
  if (sel.k === 'comp') {
    proj.comps = proj.comps.filter(function (c) { return c.id !== sel.id; });
    proj.fios = proj.fios.filter(function (f) { return f.de.c !== sel.id && f.para.c !== sel.id; });
  } else {
    proj.fios = proj.fios.filter(function (f) { return f.id !== sel.id; });
  }
  sel = null; tudo();
}

function ligar(a, b) {
  if (a.c === b.c && a.t === b.t) return;
  var existe = proj.fios.some(function (f) {
    return (f.de.c === a.c && f.de.t === a.t && f.para.c === b.c && f.para.t === b.t) ||
           (f.de.c === b.c && f.de.t === b.t && f.para.c === a.c && f.para.t === a.t);
  });
  if (existe) { aviso('Esses terminais já estão ligados.', 'info'); return; }
  snapshot();
  proj.fios.push({ id: novoId('f'), de: { c: a.c, t: a.t }, para: { c: b.c, t: b.t }, cor: null });
  tudo();
}

/* ------------------------------------------------------------------ mensagens */
var timers = [];
function aviso(msg, nivel) {
  var el = document.createElement('div');
  el.className = 'msg ' + (nivel || 'info');
  el.textContent = msg;
  $('#log').appendChild(el);
  setTimeout(function () { el.style.opacity = 0; setTimeout(function () { el.remove(); }, 300); }, 4200);
}
var ultimosEventos = '';
function mostraEventos(evs) {
  var ass = evs.map(function (e) { return e.nivel + e.msg; }).join('|');
  if (ass === ultimosEventos) return;
  ultimosEventos = ass;
  $('#log').innerHTML = '';
  evs.slice(0, 4).forEach(function (e) { aviso(e.msg, e.nivel); });
}

/* ------------------------------------------------------------------ desenho */
/* Cor de função do condutor: usa a vista "estrutural" (comandos abertos),
   assim o retorno fica amarelo mesmo com o interruptor fechado. */
function corDeFuncao(compId, termId) {
  if (!R) return CORES.MORTO;
  var c = acharComp(compId); if (!c) return CORES.MORTO;
  var td = termDef(c, termId);
  var vivo = R.noDe(compId, termId);
  if (vivo && vivo.curto) return CORES.CURTO;
  var n = R.estrutural ? R.estrutural.noDe(compId, termId) : vivo;
  if (!n) return (td && td.ret) ? CORES.RETORNO : CORES.MORTO;
  if (n.curto) return CORES.CURTO;
  if (n.potencial) return CORES[n.potencial] || CORES.MORTO;
  // sem potencial: se o trecho encosta num comando, é condutor de retorno
  if (n.retorno || n.comando || (td && td.ret)) return CORES.RETORNO;
  return CORES.MORTO;
}
function energizado(compId, termId) {
  if (!R) return false;
  var n = R.noDe(compId, termId);
  return !!(n && (n.potencial || n.curto));
}
function corDoTerminal(c, tid) { return corDeFuncao(c.id, tid); }

/* Traçado do fio.
   Sem pontos de quebra: roteamento automático (H-V-H para a frente, V-H-V para trás).
   Com pontos de quebra (f.wp): passa por cada um deles, sempre em ângulo reto. */
function pontosDet(f) {
  var ca = acharComp(f.de.c), cb = acharComp(f.para.c);
  if (!ca || !cb) return null;
  var a = posTerm(ca, f.de.t), b = posTerm(cb, f.para.t);
  var s = 14;
  var a2 = { x: a.x + a.lado * s, y: a.y }, b2 = { x: b.x + b.lado * s, y: b.y };
  var wp = f.wp || [];
  var bruto, marca = [];

  if (!wp.length) {
    bruto = [a, a2];
    if (Math.abs(a2.y - b2.y) > 1) {
      if (b2.x >= a2.x - 2) {
        var mx = (a2.x + b2.x) / 2;
        bruto.push({ x: mx, y: a2.y }, { x: mx, y: b2.y });
      } else {
        var my = (a2.y + b2.y) / 2;
        bruto.push({ x: a2.x, y: my }, { x: b2.x, y: my });
      }
    }
    bruto.push(b2, b);
  } else {
    var seq = [a, a2].concat(wp.map(function (q, i) { return { x: q.x, y: q.y, wp: i }; })).concat([b2, b]);
    bruto = [seq[0]];
    for (var i = 1; i < seq.length; i++) {
      var p0 = bruto[bruto.length - 1], p1 = seq[i];
      if (Math.abs(p1.x - p0.x) > 0.5 && Math.abs(p1.y - p0.y) > 0.5) {
        if (Math.abs(p1.x - p0.x) >= Math.abs(p1.y - p0.y)) bruto.push({ x: p1.x, y: p0.y });
        else bruto.push({ x: p0.x, y: p1.y });
      }
      bruto.push(p1);
    }
  }

  var out = [];
  bruto.forEach(function (p) {
    var l = out[out.length - 1];
    if (!l || Math.abs(l.x - p.x) > 0.5 || Math.abs(l.y - p.y) > 0.5) out.push(p);
    else if (p.wp !== undefined) l.wp = p.wp;
  });
  out.forEach(function (p, i) { if (p.wp !== undefined) marca[p.wp] = i; });
  return { pts: out, marca: marca };
}
function pontos(f) { var d = pontosDet(f); return d && d.pts; }

/* distância acumulada ao longo da linha até a projeção de p */
function posNaLinha(pts, p) {
  var acc = 0, melhor = { d: Infinity, t: 0 };
  for (var i = 0; i < pts.length - 1; i++) {
    var a = pts[i], b = pts[i + 1];
    var vx = b.x - a.x, vy = b.y - a.y, L = vx * vx + vy * vy;
    var u = L ? Math.max(0, Math.min(1, ((p.x - a.x) * vx + (p.y - a.y) * vy) / L)) : 0;
    var qx = a.x + vx * u, qy = a.y + vy * u;
    var d = Math.hypot(p.x - qx, p.y - qy);
    if (d < melhor.d) melhor = { d: d, t: acc + Math.hypot(qx - a.x, qy - a.y), x: qx, y: qy };
    acc += Math.hypot(vx, vy);
  }
  return melhor;
}
function comprimentoAte(pts, idx) {
  var acc = 0;
  for (var i = 0; i < idx && i < pts.length - 1; i++) acc += Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y);
  return acc;
}

/* insere um ponto de quebra na posição certa da sequência e devolve o índice */
function inserirQuebra(f, p) {
  var det = pontosDet(f); if (!det) return -1;
  var alvo = posNaLinha(det.pts, p);
  var wp = f.wp || (f.wp = []);
  var idx = 0;
  for (var i = 0; i < wp.length; i++) {
    if (det.marca[i] !== undefined && comprimentoAte(det.pts, det.marca[i]) < alvo.t) idx = i + 1;
  }
  wp.splice(idx, 0, { x: Math.round(p.x / 10) * 10, y: Math.round(p.y / 10) * 10 });
  return idx;
}
function rota(pts, r) {
  if (!pts || pts.length < 2) return '';
  if (pts.length === 2) return 'M' + pts[0].x + ',' + pts[0].y + ' L' + pts[1].x + ',' + pts[1].y;
  var d = 'M' + pts[0].x + ',' + pts[0].y;
  for (var i = 1; i < pts.length - 1; i++) {
    var p0 = pts[i - 1], p1 = pts[i], p2 = pts[i + 1];
    var d1 = Math.hypot(p1.x - p0.x, p1.y - p0.y), d2 = Math.hypot(p2.x - p1.x, p2.y - p1.y);
    var rr = Math.min(r, d1 / 2, d2 / 2);
    var u1 = { x: (p0.x - p1.x) / (d1 || 1), y: (p0.y - p1.y) / (d1 || 1) };
    var u2 = { x: (p2.x - p1.x) / (d2 || 1), y: (p2.y - p1.y) / (d2 || 1) };
    d += ' L' + (p1.x + u1.x * rr) + ',' + (p1.y + u1.y * rr) +
         ' Q' + p1.x + ',' + p1.y + ' ' + (p1.x + u2.x * rr) + ',' + (p1.y + u2.y * rr);
  }
  d += ' L' + pts[pts.length - 1].x + ',' + pts[pts.length - 1].y;
  return d;
}

function desenhar() {
  /* --- fios --- */
  var hf = '';
  proj.fios.forEach(function (f) {
    var pts = pontos(f); if (!pts) return;
    var d = rota(pts, 8);
    var cb = acharComp(f.para.c);
    var td2 = termDef(cb, f.para.t);
    var cor = f.cor || corDeFuncao(f.de.c, f.de.t);
    var selo = sel && sel.k === 'fio' && sel.id === f.id;
    var energ = energizado(f.de.c, f.de.t) || energizado(f.para.c, f.para.t);
    var op = (modo === 'simular' && !energ) ? 0.42 : 1;
    hf += '<g data-fio="' + f.id + '">' +
            '<path class="fio-hit" d="' + d + '"/>' +
            '<path class="fio' + (selo ? ' sel' : '') + '" d="' + d + '" stroke="' + cor +
              '" stroke-width="' + (selo ? 5 : (energ && modo === 'simular' ? 3.6 : 3)) +
              '" opacity="' + op + '"/>' +
          '</g>';
  });
  $('#gFios').innerHTML = hf;

  /* --- componentes --- */
  var hc = '';
  proj.comps.forEach(function (c) {
    var d = tipoDe(c);
    var carga = R ? R.cargas.filter(function (x) { return x.id === c.id; })[0] : null;
    var mi = Render.DESENHO[c.tipo](c, { proj: proj, carga: carga, R: R });
    var selo = sel && sel.k === 'comp' && sel.id === c.id;
    hc += '<g class="comp' + (selo ? ' sel' : '') + '" data-comp="' + c.id + '" transform="translate(' + c.x + ',' + c.y + ')">';
    hc += '<rect class="marco" x="-6" y="-6" width="' + (d.w + 12) + '" height="' + (d.h + 12) + '" rx="8" fill="' +
          (selo ? 'none' : 'transparent') + '"/>';
    hc += mi;
    // terminais
    (d.terminais || []).forEach(function (t) {
      var cor = corDoTerminal(c, t.id);
      var lig = ligacao && ligacao.c === c.id && ligacao.t === t.id;
      var px = tx(c, t.x);
      var dest = destaque && destaque.c === c.id && destaque.t === t.id;
      hc += '<g class="term" data-comp="' + c.id + '" data-term="' + t.id + '">';
      if (dest || lig) hc += '<circle cx="' + px + '" cy="' + t.y + '" r="11" fill="' +
              (lig ? 'rgba(14,165,233,.25)' : 'rgba(14,165,233,.18)') + '" stroke="#0ea5e9" stroke-width="1.5"/>';
      hc += '<circle cx="' + px + '" cy="' + t.y + '" r="' + (lig || dest ? 7 : 5) + '" fill="' + cor +
              '" stroke="' + (lig ? '#0ea5e9' : '#1e293b') + '" stroke-width="' + (lig ? 2.5 : 1.2) + '"/>' +
            '</g>';
      if (t.rot && vista.z > 0.75) {
        var dx = px <= 0 ? -9 : (px >= d.w ? 9 : 0);
        hc += '<text x="' + (px + dx) + '" y="' + (t.y - 8) + '" class="rotulo" font-size="8.5" fill="#64748b" text-anchor="' +
              (dx < 0 ? 'end' : (dx > 0 ? 'start' : 'middle')) + '">' + esc(t.rot) + '</text>';
      }
    });
    // rótulo
    if (c.p.rotulo && c.tipo !== 'nota' && c.tipo !== 'emenda') {
      var txt = c.p.rotulo + (c.p.potencia ? '  ' + c.p.potencia + 'W' : '');
      hc += '<text x="' + (d.w / 2) + '" y="' + (d.h + 14) + '" class="rotulo" text-anchor="middle">' + esc(txt) + '</text>';
      if (c.p.ambiente) hc += '<text x="' + (d.w / 2) + '" y="' + (d.h + 25) + '" class="rotulo" font-size="9" fill="#94a3b8" text-anchor="middle">' + esc(c.p.ambiente) + '</text>';
    }
    // leitura de tensão em modo simulação
    if (modo === 'simular' && carga && carga.on) {
      hc += '<text x="' + (d.w / 2) + '" y="-10" class="rotulo" font-size="10" fill="#b45309" text-anchor="middle">' +
            carga.V + ' V · ' + nfmt(carga.I, 2) + ' A</text>';
    } else if (modo === 'simular' && carga && carga.queimada && carga.alimentada) {
      hc += '<text x="' + (d.w / 2) + '" y="-10" class="rotulo" font-size="10" fill="#dc2626" text-anchor="middle">' +
            carga.V + ' V · queimada</text>';
    }
    if (modo === 'simular' && d.protecao && R && R.medicoes && R.medicoes[c.id]) {
      var m = R.medicoes[c.id];
      if (m.I > 0.005) hc += '<text x="' + (d.w / 2) + '" y="-10" class="rotulo" font-size="10" fill="#0369a1" text-anchor="middle">' +
            nfmt(m.I, 1) + ' A</text>';
    }
    hc += '</g>';
  });
  $('#gComps').innerHTML = hc;

  /* --- alças do fio selecionado --- */
  var ha = '';
  if (sel && sel.k === 'fio' && modo === 'editar') {
    var fs = acharFio(sel.id);
    if (fs) {
      (fs.wp || []).forEach(function (q, i) {
        var at = arrasteAlca && arrasteAlca.fio === fs.id && arrasteAlca.idx === i;
        ha += '<g data-alca="' + i + '">' +
              '<circle cx="' + q.x + '" cy="' + q.y + '" r="' + (at ? 9 : 6.5) + '" fill="#fff" stroke="#0ea5e9" stroke-width="2.5"/>' +
              '</g>';
      });
      var ptsS = pontos(fs);
      if (ptsS) {
        var meio = ptsS[Math.floor((ptsS.length - 1) / 2)];
        if (!(fs.wp || []).length && meio) {
          ha += '<circle cx="' + meio.x + '" cy="' + meio.y + '" r="4.5" fill="#0ea5e9" opacity="0.55"/>';
        }
      }
    }
  }
  $('#gAlcas').innerHTML = ha;

  $('#mundo').setAttribute('transform', 'translate(' + vista.x + ',' + vista.y + ') scale(' + vista.z + ')');
  $('#fundo').setAttribute('fill', 'url(#grade5)');
  $('#zVal').textContent = Math.round(vista.z * 100) + '%';
  $('#tela').classList.toggle('ligando', !!ligacao || !!novoTipo);
  atualizaDica();
}

function desenhaTemp(x, y, encaixe) {
  if (!ligacao) { $('#gTemp').innerHTML = ''; return; }
  var c = acharComp(ligacao.c); if (!c) return;
  var a = posTerm(c, ligacao.t);
  var cor = encaixe ? '#16a34a' : '#0ea5e9';
  $('#gTemp').innerHTML =
    '<path d="M' + a.x + ',' + a.y + ' L' + x + ',' + y + '" stroke="' + cor +
      '" stroke-width="2.5" stroke-dasharray="6 4" fill="none" pointer-events="none"/>' +
    '<circle cx="' + x + '" cy="' + y + '" r="' + (encaixe ? 9 : 4) + '" fill="' +
      (encaixe ? 'none' : cor) + '" stroke="' + cor + '" stroke-width="2.5" pointer-events="none"/>';
}

function atualizaDica() {
  var t = '';
  if (novoTipo) t = 'Clique no diagrama para posicionar: ' + TIPOS[novoTipo].nome + '  (Esc cancela)';
  else if (ligacao) t = 'Clique no outro terminal para fechar o fio  (Esc cancela)';
  else if (modo === 'simular') t = 'Modo simulação — clique nos interruptores, disjuntores e tomadas para operá-los.';
  else if (sel && sel.k === 'fio') t = 'Arraste o fio para desviá-lo · arraste a bolinha azul para mover o ponto de quebra · duplo clique nela remove.';
  else t = 'Arraste para mover · arraste de um terminal ao outro para ligar · arraste um fio para desviá-lo · Delete ou botão direito apaga.';
  $('#dica').textContent = t;
}

/* ------------------------------------------------------------------ simulação */
function simular() {
  R = Motor.simular(proj);
  if (modo === 'simular') mostraEventos(R.eventos.filter(function (e) { return e.nivel !== 'info'; }));
}

function tudo() {
  simular(); desenhar(); inspetor(); salvarLocal(); atualizaUndo();
  $('#nomeProj').value = proj.nome || '';
}

/* ------------------------------------------------------------------ coordenadas */
function paraMundo(ev) {
  var r = $('#tela').getBoundingClientRect();
  return { x: (ev.clientX - r.left - vista.x) / vista.z, y: (ev.clientY - r.top - vista.y) / vista.z };
}

/* ------------------------------------------------------------------ alvo geométrico
   Nada aqui depende de acertar o pixel do desenho: o alvo é calculado a partir
   do modelo, o que torna o clique bem mais tolerante.                          */
var RAIO_TERM = 16;   // raio de captura de um terminal, em pixels de tela

function terminalPerto(p, ignorarComp) {
  var raio = RAIO_TERM / vista.z, melhor = null, dmin = raio;
  proj.comps.forEach(function (c) {
    if (ignorarComp && c.id === ignorarComp) return;
    (tipoDe(c).terminais || []).forEach(function (t) {
      var q = posTerm(c, t.id);
      var d = Math.hypot(q.x - p.x, q.y - p.y);
      if (d <= dmin) { dmin = d; melhor = { c: c.id, t: t.id, x: q.x, y: q.y }; }
    });
  });
  return melhor;
}

function compEm(p) {
  for (var i = proj.comps.length - 1; i >= 0; i--) {   // o de cima primeiro
    var c = proj.comps[i], d = tipoDe(c);
    if (p.x >= c.x - 4 && p.x <= c.x + d.w + 4 && p.y >= c.y - 4 && p.y <= c.y + d.h + 4) return c;
  }
  return null;
}

function distSeg(p, a, b) {
  var vx = b.x - a.x, vy = b.y - a.y;
  var L = vx * vx + vy * vy;
  var t = L ? Math.max(0, Math.min(1, ((p.x - a.x) * vx + (p.y - a.y) * vy) / L)) : 0;
  return Math.hypot(p.x - (a.x + vx * t), p.y - (a.y + vy * t));
}

function fioEm(p) {
  var lim = 9 / vista.z, melhor = null, dmin = lim;
  proj.fios.forEach(function (f) {
    var pts = pontos(f); if (!pts) return;
    for (var i = 0; i < pts.length - 1; i++) {
      var d = distSeg(p, pts[i], pts[i + 1]);
      if (d <= dmin) { dmin = d; melhor = f; }
    }
  });
  return melhor;
}

/* alça (ponto de quebra) do fio selecionado */
function alcaEm(p) {
  if (!sel || sel.k !== 'fio') return null;
  var f = acharFio(sel.id); if (!f || !f.wp) return null;
  var lim = 12 / vista.z, melhor = null, dmin = lim;
  f.wp.forEach(function (q, i) {
    var d = Math.hypot(q.x - p.x, q.y - p.y);
    if (d <= dmin) { dmin = d; melhor = { fio: f.id, idx: i }; }
  });
  return melhor;
}

function acharAlvo(p) {
  var al = alcaEm(p);
  if (al) return { k: 'alca', alca: al };
  var t = terminalPerto(p);
  if (t) return { k: 'term', term: t };
  var c = compEm(p);
  if (c) return { k: 'comp', comp: c };
  var f = fioEm(p);
  if (f) return { k: 'fio', fio: f };
  return { k: 'fundo' };
}

/* ------------------------------------------------------------------ interação */
var tela = $('#tela');
var destaque = null;      // terminal sob o cursor
var apontador = null;     // id do ponteiro capturado

function ptDown(ev) {
  if (ev.button !== undefined && ev.button !== 0) return;
  tela.focus && tela.focus();
  var p = paraMundo(ev);

  if (novoTipo) {
    criar(novoTipo, p.x, p.y);
    if (!ev.shiftKey) { novoTipo = null; document.querySelectorAll('.item.sel').forEach(function (e) { e.classList.remove('sel'); }); }
    return;
  }

  try { tela.setPointerCapture && ev.pointerId != null && tela.setPointerCapture(ev.pointerId); } catch (e) {}
  apontador = ev.pointerId;

  var alvo = acharAlvo(p);

  /* alça de um fio: arrasta o ponto de quebra */
  if (alvo.k === 'alca' && modo === 'editar') {
    snapshot();
    arrasteAlca = alvo.alca;
    desenhar();
    ev.preventDefault(); return;
  }

  if (alvo.k === 'term') {
    var t = alvo.term;
    var ct = acharComp(t.c);
    /* emenda: o terminal ocupa o componente inteiro. Arrastar move, clicar liga. */
    if (ct && tipoDe(ct).ponto && !ligacao && modo === 'editar') {
      sel = { k: 'comp', id: ct.id };
      arraste = { id: ct.id, dx: p.x - ct.x, dy: p.y - ct.y, moveu: false, term: t };
      tela.classList.add('arrastando');
      desenhar(); inspetor();
      ev.preventDefault(); return;
    }
    if (ligacao) {
      ligar(ligacao, t);
      ligacao = null; $('#gTemp').innerHTML = '';
    } else {
      ligacao = { c: t.c, t: t.t, arrastou: false };
      desenhar(); desenhaTemp(p.x, p.y);
    }
    ev.preventDefault(); return;
  }

  if (ligacao) { ligacao = null; $('#gTemp').innerHTML = ''; }

  if (alvo.k === 'comp') {
    var c = alvo.comp;
    sel = { k: 'comp', id: c.id };
    if (modo === 'simular') { operar(c, true); return; }
    arraste = { id: c.id, dx: p.x - c.x, dy: p.y - c.y, moveu: false };
    tela.classList.add('arrastando');
    desenhar(); inspetor();
    ev.preventDefault(); return;
  }

  if (alvo.k === 'fio') {
    sel = { k: 'fio', id: alvo.fio.id };
    /* arrastar o fio cria (e move) um ponto de quebra ali */
    if (modo === 'editar') arrasteFio = { id: alvo.fio.id, p: p };
    desenhar(); inspetor();
    ev.preventDefault(); return;
  }

  sel = null;
  pan = { x: ev.clientX, y: ev.clientY, vx: vista.x, vy: vista.y };
  desenhar(); inspetor();
}

function ptMove(ev, dentro) {
  var p = paraMundo(ev);
  if (dentro === false && !arraste && !pan && !ligacao) {
    if (destaque) { destaque = null; desenhar(); }
    return;
  }

  /* começou a arrastar em cima de um fio: cria o ponto de quebra */
  if (arrasteFio) {
    if (Math.hypot(p.x - arrasteFio.p.x, p.y - arrasteFio.p.y) > 4 / vista.z) {
      var ff = acharFio(arrasteFio.id);
      if (ff) {
        snapshot();
        var idx = inserirQuebra(ff, arrasteFio.p);
        arrasteAlca = { fio: ff.id, idx: idx, novo: true };
      }
      arrasteFio = null;
    }
  }

  if (arrasteAlca) {
    var fa = acharFio(arrasteAlca.fio);
    if (fa && fa.wp && fa.wp[arrasteAlca.idx]) {
      var passoA = ev.altKey ? 1 : 10;
      fa.wp[arrasteAlca.idx].x = Math.round(p.x / passoA) * passoA;
      fa.wp[arrasteAlca.idx].y = Math.round(p.y / passoA) * passoA;
      desenhar();
    }
    return;
  }

  if (arraste) {
    var c = acharComp(arraste.id); if (!c) return;
    if (!arraste.moveu) { snapshot(); arraste.moveu = true; }
    var passo = ev.altKey ? 1 : 10;
    c.x = Math.round((p.x - arraste.dx) / passo) * passo;
    c.y = Math.round((p.y - arraste.dy) / passo) * passo;
    desenhar();
    return;
  }

  if (pan) {
    vista.x = pan.vx + (ev.clientX - pan.x);
    vista.y = pan.vy + (ev.clientY - pan.y);
    $('#mundo').setAttribute('transform', 'translate(' + vista.x + ',' + vista.y + ') scale(' + vista.z + ')');
    return;
  }

  var alvo = terminalPerto(p);
  if (ligacao) {
    ligacao.arrastou = true;
    desenhaTemp(alvo ? alvo.x : p.x, alvo ? alvo.y : p.y, !!alvo);
  }

  var nova = alvo ? alvo.c + ':' + alvo.t : null;
  var velha = destaque ? destaque.c + ':' + destaque.t : null;
  if (nova !== velha) {
    destaque = alvo;
    if (!ligacao) desenhar(); else desenhar(), desenhaTemp(alvo ? alvo.x : p.x, alvo ? alvo.y : p.y, !!alvo);
  }
  var sobre = alvo && acharComp(alvo.c);
  if (novoTipo) tela.style.cursor = 'crosshair';
  else if (alcaEm(p)) tela.style.cursor = 'move';
  else if (alvo && sobre && tipoDe(sobre).ponto && !ligacao) tela.style.cursor = 'move';
  else if (ligacao || alvo) tela.style.cursor = 'crosshair';
  else if (compEm(p)) tela.style.cursor = 'move';
  else if (fioEm(p)) tela.style.cursor = 'pointer';
  else tela.style.cursor = 'default';
}

function ptUp(ev) {
  var p = paraMundo(ev);

  if (arrasteAlca) { arrasteAlca = null; salvarLocal(); desenhar(); }
  arrasteFio = null;

  if (arraste) {
    tela.classList.remove('arrastando');
    if (arraste.moveu) salvarLocal();
    else if (arraste.term) {          // emenda clicada sem arrastar: inicia/fecha o fio
      var t0 = arraste.term;
      if (ligacao) { ligar(ligacao, t0); ligacao = null; $('#gTemp').innerHTML = ''; }
      else { ligacao = { c: t0.c, t: t0.t, arrastou: false }; desenhar(); }
    }
    arraste = null;
  } else if (ligacao && ligacao.arrastou) {
    // soltou em cima de outro terminal: fecha o fio
    var t = terminalPerto(p, null);
    if (t && !(t.c === ligacao.c && t.t === ligacao.t)) {
      ligar(ligacao, t);
      ligacao = null; $('#gTemp').innerHTML = '';
    } else {
      ligacao.arrastou = false;   // continua no modo clique-clique
    }
  }
  pan = null;
  try { tela.releasePointerCapture && apontador != null && tela.releasePointerCapture(apontador); } catch (e) {}
  apontador = null;

  if (modo === 'simular') {   // botão de campainha volta ao repouso
    var mudou = false;
    proj.comps.forEach(function (c) {
      if (tipoDe(c).pulso && c.st.on) { c.st.on = false; mudou = true; }
    });
    if (mudou) tudo();
  }
}

/* Registra ponteiro E mouse. Se o navegador entregar eventos de ponteiro,
   os de mouse (disparados por compatibilidade) são ignorados. */
var usouPonteiro = false;
function noPalco(ev) {
  var t = ev.target;
  return t === tela || (t && t.closest && !!t.closest('#palco'));
}
if (window.PointerEvent) {
  tela.addEventListener('pointerdown', function (e) { usouPonteiro = true; ptDown(e); });
  window.addEventListener('pointermove', function (e) { usouPonteiro = true; ptMove(e, noPalco(e)); });
  window.addEventListener('pointerup', function (e) { usouPonteiro = true; ptUp(e); });
  window.addEventListener('pointercancel', function (e) { ptUp(e); });
}
tela.addEventListener('mousedown', function (e) { if (!usouPonteiro) ptDown(e); });
window.addEventListener('mousemove', function (e) { if (!usouPonteiro) ptMove(e, noPalco(e)); });
window.addEventListener('mouseup', function (e) { if (!usouPonteiro) ptUp(e); });

tela.addEventListener('dblclick', function (ev) {
  var p = paraMundo(ev);
  var al = alcaEm(p);
  if (al && modo === 'editar') {          // duplo clique na alça remove o ponto de quebra
    var f = acharFio(al.fio);
    if (f && f.wp) { snapshot(); f.wp.splice(al.idx, 1); if (!f.wp.length) delete f.wp; tudo(); }
    return;
  }
  var c = compEm(p);
  if (c && modo === 'editar') operar(c, false);
});

tela.addEventListener('contextmenu', function (ev) {
  var p = paraMundo(ev);
  var f = fioEm(p);
  var c = f ? null : compEm(p);
  if (f || c) {
    ev.preventDefault();
    snapshot();
    if (f) proj.fios = proj.fios.filter(function (x) { return x.id !== f.id; });
    else {
      proj.comps = proj.comps.filter(function (x) { return x.id !== c.id; });
      proj.fios = proj.fios.filter(function (x) { return x.de.c !== c.id && x.para.c !== c.id; });
    }
    sel = null; tudo();
  }
});

tela.addEventListener('wheel', function (ev) {
  ev.preventDefault();
  var r = tela.getBoundingClientRect();
  var mx = ev.clientX - r.left, my = ev.clientY - r.top;
  var z2 = Math.min(3, Math.max(0.25, vista.z * (ev.deltaY < 0 ? 1.12 : 1 / 1.12)));
  vista.x = mx - (mx - vista.x) * (z2 / vista.z);
  vista.y = my - (my - vista.y) * (z2 / vista.z);
  vista.z = z2;
  desenhar();
}, { passive: false });

/* operar componentes (modo simulação) */
function operar(c, pressionar) {
  if (!c) return;
  var d = tipoDe(c);
  if (c.tipo === 'interruptor') c.st.on = !c.st.on;
  else if (c.tipo === 'paralelo' || c.tipo === 'intermediario') c.st.pos = c.st.pos === 1 ? 0 : 1;
  else if (c.tipo === 'botao') c.st.on = pressionar ? true : !c.st.on;
  else if (c.tipo === 'sensor') c.st.on = !c.st.on;
  else if (d.protecao) {
    if (c.st.trip) { c.st.trip = false; c.st.on = true; }
    else c.st.on = !c.st.on;
  }
  else if (c.tipo === 'tomada' || c.tipo === 'tomada220') c.st.on = !c.st.on;
  else return;
  tudo();
}

/* teclado */
window.addEventListener('keydown', function (ev) {
  var t = ev.target.tagName;
  if (t === 'INPUT' || t === 'TEXTAREA' || t === 'SELECT') return;
  if (ev.key === 'Delete' || ev.key === 'Backspace') { apagarSel(); ev.preventDefault(); }
  else if (ev.key === 'Escape') { ligacao = null; novoTipo = null; $('#gTemp').innerHTML = ''; document.querySelectorAll('.item.sel').forEach(function (e) { e.classList.remove('sel'); }); desenhar(); }
  else if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'z') { desfazer(); ev.preventDefault(); }
  else if ((ev.ctrlKey || ev.metaKey) && (ev.key.toLowerCase() === 'y' || (ev.shiftKey && ev.key.toLowerCase() === 'z'))) { refazer(); ev.preventDefault(); }
  else if (ev.key === ' ') { trocaModo(modo === 'editar' ? 'simular' : 'editar'); ev.preventDefault(); }
  else if (ev.key.toLowerCase() === 'h' && sel && sel.k === 'comp') {
    var cf = acharComp(sel.id);
    if (cf) { snapshot(); cf.virado = !cf.virado; tudo(); }
  }
  else if (ev.key.indexOf('Arrow') === 0 && sel && sel.k === 'comp') {
    var cm = acharComp(sel.id); if (!cm) return;
    var passo = ev.shiftKey ? 1 : 10;
    if (!nudge) { snapshot(); nudge = true; setTimeout(function () { nudge = false; }, 700); }
    if (ev.key === 'ArrowLeft') cm.x -= passo;
    if (ev.key === 'ArrowRight') cm.x += passo;
    if (ev.key === 'ArrowUp') cm.y -= passo;
    if (ev.key === 'ArrowDown') cm.y += passo;
    desenhar(); salvarLocal();
    ev.preventDefault();
  }
});
var nudge = false;

/* ------------------------------------------------------------------ paleta: drag & drop + clique */
$('#paleta').addEventListener('dragstart', function (ev) {
  var it = ev.target.closest('.item'); if (!it) return;
  ev.dataTransfer.setData('text/plain', it.getAttribute('data-tipo'));
  ev.dataTransfer.effectAllowed = 'copy';
});
$('#paleta').addEventListener('click', function (ev) {
  var it = ev.target.closest('.item'); if (!it) return;
  document.querySelectorAll('.item.sel').forEach(function (e) { e.classList.remove('sel'); });
  var tp = it.getAttribute('data-tipo');
  novoTipo = (novoTipo === tp) ? null : tp;
  if (novoTipo) it.classList.add('sel');
  atualizaDica(); desenhar();
});
$('#palco').addEventListener('dragover', function (ev) { ev.preventDefault(); ev.dataTransfer.dropEffect = 'copy'; });
$('#palco').addEventListener('drop', function (ev) {
  ev.preventDefault();
  var tp = ev.dataTransfer.getData('text/plain');
  if (!TIPOS[tp]) return;
  var p = paraMundo(ev);
  criar(tp, p.x, p.y);
});

/* ------------------------------------------------------------------ inspetor */
function inspetor() {
  if (abaAtual === 'prop') painelProp();
  else if (abaAtual === 'med') painelMed();
  else painelRel();
}

document.querySelectorAll('.abas button').forEach(function (b) {
  b.addEventListener('click', function () {
    document.querySelectorAll('.abas button').forEach(function (x) { x.classList.remove('on'); });
    b.classList.add('on');
    abaAtual = b.getAttribute('data-aba');
    $('#abaProp').hidden = abaAtual !== 'prop';
    $('#abaMed').hidden = abaAtual !== 'med';
    $('#abaRel').hidden = abaAtual !== 'rel';
    inspetor();
  });
});

function campo(rot, html) { return '<div class="campo"><label>' + rot + '</label>' + html + '</div>'; }

function painelProp() {
  var el = $('#abaProp');
  if (!sel) {
    el.innerHTML = '<h3>Projeto</h3>' +
      campo('Tensão fase-neutro (V)', '<input type="number" data-proj="tensaoFN" value="' + proj.tensaoFN + '">') +
      campo('Tensão fase-fase (V)', '<input type="number" data-proj="tensaoFF" value="' + proj.tensaoFF + '">') +
      '<label class="check"><input type="checkbox" data-projb="queimaAuto"' + (proj.queimaAuto ? ' checked' : '') +
      '> Queimar lâmpadas automaticamente em sobretensão</label>' +
      '<div class="mini" style="margin-top:14px">' +
        '<b>Como usar</b><br>1. Arraste o <b>Quadro de Distribuição</b> para o diagrama.<br>' +
        '2. Ligue F1 (ou F2) a um <b>disjuntor</b>.<br>' +
        '3. Do disjuntor vá para o <b>interruptor</b> e dele o <b>retorno</b> à lâmpada.<br>' +
        '4. Feche o circuito ligando a lâmpada ao <b>Neutro</b> do quadro.<br>' +
        '5. Passe para <b>Simular</b> e acione os interruptores.</div>' +
      '<div class="vazio">Selecione um componente ou fio para editar.</div>';
    return;
  }
  if (sel.k === 'fio') {
    var f = acharFio(sel.id);
    if (!f) { sel = null; return painelProp(); }
    var ca = acharComp(f.de.c), cb = acharComp(f.para.c);
    var n = R ? R.noDe(f.de.c, f.de.t) : null;
    el.innerHTML = '<h3>Fio</h3>' +
      '<div class="mini" style="margin-bottom:10px">' +
        esc(ca.p.rotulo || ca.tipo) + ' · <b>' + f.de.t + '</b> &nbsp;→&nbsp; ' +
        esc(cb.p.rotulo || cb.tipo) + ' · <b>' + f.para.t + '</b></div>' +
      campo('Cor do condutor', '<select data-fio="cor">' +
        '<option value="">Automática (pela função)</option>' +
        ['#dc2626|Vermelho (fase)', '#0f172a|Preto (fase)', '#2563eb|Azul (neutro)',
         '#16a34a|Verde (terra)', '#a16207|Amarelo (retorno)', '#ffffff|Branco', '#7c3aed|Roxo'].map(function (o) {
          var q = o.split('|');
          return '<option value="' + q[0] + '"' + (f.cor === q[0] ? ' selected' : '') + '>' + q[1] + '</option>';
        }).join('') + '</select>') +
      '<div class="cartao"><h4>Estado <span class="pill' + (n && n.curto ? ' err' : (n && n.potencial ? ' ok' : '')) + '">' +
        (n ? (n.curto ? 'CURTO' : (n.potencial ? NOME_POT[n.potencial] + (n.retorno && n.potencial !== 'N' && n.potencial !== 'T' ? ' (retorno)' : '') : 'sem tensão')) : '—') +
        '</span></h4></div>' +
      '<div class="cartao"><h4>Traçado<span class="pill">' + ((f.wp || []).length) + ' pontos</span></h4>' +
        '<div class="mini">Arraste o fio para criar um ponto de quebra e desviar o caminho. ' +
        'Arraste a bolinha para movê-la; duplo clique nela remove.</div>' +
        '<button class="btn" style="width:100%;margin-top:8px" data-acao="endireitar">↔ Endireitar (caminho automático)</button></div>' +
      '<button class="btn perigo" style="width:100%" data-acao="apagar">🗑 Apagar fio</button>';
    return;
  }

  var c = acharComp(sel.id);
  if (!c) { sel = null; return painelProp(); }
  var d = tipoDe(c), h = '<h3>' + esc(d.nome) + '</h3>';

  if (c.tipo === 'nota') {
    h += campo('Texto', '<textarea data-p="rotulo">' + esc(c.p.rotulo) + '</textarea>');
  } else {
    h += campo('Identificação', '<input data-p="rotulo" value="' + esc(c.p.rotulo || '') + '">');
  }
  if ((d.terminais || []).length > 1) {
    h += '<label class="check"><input type="checkbox" data-cp="virado"' + (c.virado ? ' checked' : '') +
         '> Espelhar (trocar os lados) &nbsp;<span class="mini">tecla H</span></label>';
  }
  if ('ambiente' in c.p) {
    var ambs = ambientes();
    h += campo('Ambiente / cômodo', '<input data-p="ambiente" list="listaAmb" value="' + esc(c.p.ambiente || '') + '">' +
      '<datalist id="listaAmb">' + ambs.map(function (a) { return '<option value="' + esc(a) + '">'; }).join('') + '</datalist>');
  }
  if ('potencia' in c.p) {
    h += '<div class="linha2">' +
      campo('Potência (W)', '<input type="number" min="0" step="1" data-p="potencia" value="' + c.p.potencia + '">') +
      campo('Tensão nom. (V)', '<select data-p="tensaoNom"><option value="127"' + (c.p.tensaoNom == 127 ? ' selected' : '') + '>127</option>' +
        '<option value="220"' + (c.p.tensaoNom == 220 ? ' selected' : '') + '>220</option></select>') + '</div>';
  }
  if ('corrente' in c.p) {
    h += '<div class="linha2">' +
      campo('Corrente nom. (A)', '<select data-p="corrente">' + [6, 10, 16, 20, 25, 32, 40, 50, 63, 70, 80, 100].map(function (a) {
        return '<option value="' + a + '"' + (c.p.corrente == a ? ' selected' : '') + '>' + a + ' A</option>';
      }).join('') + '</select>');
    if ('curva' in c.p) h += campo('Curva', '<select data-p="curva">' + ['B', 'C', 'D'].map(function (a) {
      return '<option' + (c.p.curva === a ? ' selected' : '') + '>' + a + '</option>'; }).join('') + '</select>');
    if ('sensibilidade' in c.p) h += campo('Sensibilidade', '<select data-p="sensibilidade">' + [30, 100, 300].map(function (a) {
      return '<option value="' + a + '"' + (c.p.sensibilidade == a ? ' selected' : '') + '>' + a + ' mA</option>'; }).join('') + '</select>');
    h += '</div>';
  }

  /* estado / operação */
  var opc = '';
  if (d.protecao) {
    opc += '<label class="check"><input type="checkbox" data-st="on"' + (c.st.on ? ' checked' : '') + '> Ligado (alavanca)</label>';
    if (c.st.trip) opc += '<div class="cartao" style="border-color:#b91c1c"><b style="color:#f87171">⚠ DESARMOU</b>' +
      '<div class="mini">Corrija o defeito e clique em rearmar.</div>' +
      '<button class="btn" style="width:100%;margin-top:7px" data-acao="rearmar">🔌 Rearmar</button></div>';
  }
  if (c.tipo === 'interruptor' || c.tipo === 'botao' || c.tipo === 'sensor')
    opc += '<label class="check"><input type="checkbox" data-st="on"' + (c.st.on ? ' checked' : '') + '> ' +
           (c.tipo === 'sensor' ? 'Detectando presença' : 'Fechado (ligado)') + '</label>';
  if (c.tipo === 'paralelo' || c.tipo === 'intermediario')
    opc += campo('Posição', '<select data-st="pos"><option value="0"' + (c.st.pos ? '' : ' selected') + '>Posição A</option>' +
           '<option value="1"' + (c.st.pos ? ' selected' : '') + '>Posição B</option></select>');
  if (d.estado && 'queimada' in d.estado) {
    opc += '<label class="check"><input type="checkbox" data-st="queimada"' + (c.st.queimada ? ' checked' : '') +
           '> Lâmpada queimada</label>';
    if (c.st.queimada) opc += '<button class="btn" style="width:100%;margin-bottom:8px" data-acao="trocar">💡 Trocar (repor nova)</button>';
  }
  if (c.tipo === 'tomada' || c.tipo === 'tomada220') {
    opc += '<label class="check"><input type="checkbox" data-st="on"' + (c.st.on ? ' checked' : '') + '> Aparelho plugado e ligado</label>';
    opc += '<label class="check"><input type="checkbox" data-st="falta"' + (c.st.falta ? ' checked' : '') + '> Simular falha de isolamento (fase na carcaça)</label>';
  }
  if (opc) h += '<h3 style="margin-top:16px">Operação</h3>' + opc;

  /* leitura */
  var cg = R ? R.cargas.filter(function (x) { return x.id === c.id; })[0] : null;
  if (cg) {
    var rot = cg.queimada ? (cg.alimentada ? 'queimada (com tensão)' : 'queimada')
                          : (cg.on ? 'energizado' : 'sem energia');
    h += '<div class="cartao"><h4>Leitura <span class="pill' +
      (cg.queimada ? ' err' : (cg.on ? ' ok' : '')) + '">' + rot + '</span></h4>' +
      '<div class="med"><span>Tensão nos terminais</span><b>' + nfmt(cg.V, 0) + ' V</b></div>' +
      '<div class="med"><span>Corrente</span><b>' + nfmt(cg.I, 2) + ' A</b></div>' +
      '<div class="med"><span>Potência real</span><b>' + nfmt(cg.P, 0) + ' W</b></div>' +
      (cg.queimada && cg.alimentada
        ? '<div class="mini" style="margin-top:6px;color:#fcd34d">Circuito aberto na lâmpada: chega tensão, mas não passa corrente.</div>'
        : '') + '</div>';
  }
  if (d.protecao && R && R.medicoes[c.id]) {
    var m = R.medicoes[c.id], pc = c.p.corrente ? Math.min(100, m.I / c.p.corrente * 100) : 0;
    h += '<div class="cartao"><h4>Circuito</h4>' +
      '<div class="med"><span>Corrente</span><b>' + nfmt(m.I, 2) + ' A</b></div>' +
      '<div class="med"><span>Potência</span><b>' + nfmt(m.P, 0) + ' W</b></div>' +
      '<div class="med"><span>Ocupação</span><b>' + nfmt(pc, 0) + '%</b></div>' +
      '<div class="barra"><i class="' + (pc > 90 ? 'max' : pc > 70 ? 'alto' : '') + '" style="width:' + pc + '%"></i></div></div>';
  }

  h += '<div style="display:flex;gap:7px;margin-top:12px">' +
       '<button class="btn" style="flex:1" data-acao="duplicar">⧉ Duplicar</button>' +
       '<button class="btn perigo" style="flex:1" data-acao="apagar">🗑 Apagar</button></div>';
  el.innerHTML = h;
}

function ambientes() {
  var s = {};
  proj.comps.forEach(function (c) { if (c.p && c.p.ambiente) s[c.p.ambiente] = 1; });
  return Object.keys(s).sort();
}

/* eventos do inspetor */
$('#inspetor').addEventListener('change', aplicaCampo);
$('#inspetor').addEventListener('input', function (ev) {
  if (ev.target.tagName === 'TEXTAREA' || ev.target.type === 'text' || ev.target.tagName === 'INPUT') aplicaCampo(ev, true);
});
function aplicaCampo(ev, leve) {
  var t = ev.target;
  var pk = t.getAttribute('data-p'), sk = t.getAttribute('data-st'),
      fk = t.getAttribute('data-fio'), jk = t.getAttribute('data-proj'),
      jb = t.getAttribute('data-projb'), ck = t.getAttribute('data-cp');
  var val = t.type === 'checkbox' ? t.checked : t.value;
  if (t.type === 'number' || (t.tagName === 'SELECT' && /^\d+$/.test(t.value))) val = Number(t.value);

  if (jb) { proj[jb] = !!val; simular(); desenhar(); salvarLocal(); return; }
  if (jk) { proj[jk] = Number(val); simular(); desenhar(); salvarLocal(); return; }
  if (fk) { var f = acharFio(sel.id); if (f) { f.cor = val || null; desenhar(); salvarLocal(); } return; }
  if (!sel || sel.k !== 'comp') return;
  var c = acharComp(sel.id); if (!c) return;
  if (ck) { c[ck] = val; }
  else if (pk) { c.p[pk] = val; }
  else if (sk) { c.st[sk] = (sk === 'pos') ? Number(val) : val; }
  else return;
  simular(); desenhar(); salvarLocal();
  if (!leve) inspetor();
}
$('#inspetor').addEventListener('click', function (ev) {
  var b = ev.target.closest('[data-acao]'); if (!b) return;
  var a = b.getAttribute('data-acao');
  if (a === 'apagar') apagarSel();
  else if (a === 'duplicar') {
    var c = acharComp(sel.id); if (!c) return;
    snapshot();
    var n = JSON.parse(JSON.stringify(c));
    n.id = novoId('c'); n.x += 30; n.y += 30;
    if (n.p.rotulo) {
      var base = n.p.rotulo.replace(/\d+$/, ''), k = 1;
      while (proj.comps.some(function (o) { return o.p && o.p.rotulo === base + k; })) k++;
      n.p.rotulo = base + k;
    }
    proj.comps.push(n); sel = { k: 'comp', id: n.id }; tudo();
  }
  else if (a === 'rearmar') { var c2 = acharComp(sel.id); if (c2) { c2.st.trip = false; c2.st.on = true; tudo(); } }
  else if (a === 'trocar') {
    var c3 = acharComp(sel.id);
    if (c3) { snapshot(); c3.st.queimada = false; tudo(); }
  }
  else if (a === 'endireitar') {
    var f2 = acharFio(sel.id);
    if (f2) { snapshot(); delete f2.wp; tudo(); }
  }
});

/* ------------------------------------------------------------------ medições */
function painelMed() {
  var el = $('#abaMed');
  if (!R) { el.innerHTML = '<div class="vazio">—</div>'; return; }
  var porFase = { F1: 0, F2: 0 };
  R.cargas.forEach(function (c) {
    if (!c.on) return;
    if (c.pa === 'F1' || c.pb === 'F1') porFase.F1 += c.I;
    if (c.pa === 'F2' || c.pb === 'F2') porFase.F2 += c.I;
  });
  var maxF = Math.max(porFase.F1, porFase.F2, 1);
  var h = '<h3>Geral</h3><div class="cartao">' +
    '<div class="med"><span>Potência instalada em uso</span><b>' + nfmt(R.totalP, 0) + ' W</b></div>' +
    '<div class="med"><span>Cargas energizadas</span><b>' + R.cargas.filter(function (c) { return c.on; }).length + ' / ' + R.cargas.length + '</b></div>' +
    (R.cargas.some(function (c) { return c.queimada; })
      ? '<div class="med"><span style="color:#f87171">Queimadas</span><b style="color:#f87171">' +
        R.cargas.filter(function (c) { return c.queimada; }).length + '</b></div>' : '') +
    '<div class="med"><span>Componentes</span><b>' + proj.comps.length + '</b></div>' +
    '<div class="med"><span>Fios</span><b>' + proj.fios.length + '</b></div></div>';

  h += '<h3>Equilíbrio das fases</h3><div class="cartao">' +
    ['F1', 'F2'].map(function (f) {
      return '<div class="med"><span><i style="display:inline-block;width:10px;height:10px;border-radius:2px;background:' +
        CORES[f] + ';margin-right:6px"></i>' + f + '</span><b>' + nfmt(porFase[f], 2) + ' A</b></div>' +
        '<div class="barra"><i style="width:' + (porFase[f] / maxF * 100) + '%"></i></div>';
    }).join('') +
    '<div class="mini" style="margin-top:8px">Desequilíbrio: <b>' + nfmt(Math.abs(porFase.F1 - porFase.F2), 2) + ' A</b>' +
    (Math.abs(porFase.F1 - porFase.F2) > 10 ? ' — considere redistribuir os circuitos.' : ' — ok.') + '</div></div>';

  var prots = proj.comps.filter(function (c) { return tipoDe(c).protecao; });
  h += '<h3>Proteções</h3>';
  if (!prots.length) h += '<div class="mini">Nenhum disjuntor no diagrama.</div>';
  prots.forEach(function (c) {
    var m = R.medicoes[c.id] || { I: 0, P: 0 };
    var pc = c.p.corrente ? Math.min(100, m.I / c.p.corrente * 100) : 0;
    h += '<div class="cartao"><h4>' + esc(c.p.rotulo) + ' <span class="pill' +
      (c.st.trip ? ' err' : (c.st.on ? ' ok' : '')) + '">' +
      (c.st.trip ? 'desarmado' : (c.st.on ? 'ligado' : 'desligado')) + '</span></h4>' +
      '<div class="med"><span>' + nfmt(m.I, 2) + ' A de ' + c.p.corrente + ' A</span><b>' + nfmt(m.P, 0) + ' W</b></div>' +
      '<div class="barra"><i class="' + (pc > 90 ? 'max' : pc > 70 ? 'alto' : '') + '" style="width:' + pc + '%"></i></div></div>';
  });

  var eventos = R.eventos;
  if (eventos.length) {
    h += '<h3>Ocorrências</h3>';
    eventos.forEach(function (e) {
      h += '<div class="cartao" style="border-color:' + (e.nivel === 'erro' ? '#b91c1c' : '#b45309') + '">' +
           '<div class="mini" style="color:' + (e.nivel === 'erro' ? '#fca5a5' : '#fcd34d') + '">' + esc(e.msg) + '</div></div>';
    });
  }
  el.innerHTML = h;
}

/* ------------------------------------------------------------------ relatório */
function painelRel() {
  var el = $('#abaRel');
  if (!R) { el.innerHTML = '<div class="vazio">—</div>'; return; }
  var h = '<h3>' + esc(proj.nome) + '</h3>';

  var prots = proj.comps.filter(function (c) { return tipoDe(c).protecao && !TIPOS[c.tipo].dr; });
  h += '<div class="mini" style="margin-bottom:10px">Circuitos por disjuntor (todas as cargas do projeto, independentemente de estarem ligadas).</div>';

  // para o relatório considera todas as cargas como ligadas
  var copia = JSON.parse(JSON.stringify(proj));
  copia.comps.forEach(function (c) {
    if (c.st && ('on' in c.st) && (c.tipo === 'tomada' || c.tipo === 'tomada220')) c.st.on = true;
    if (c.st) { c.st.trip = false; c.st.queimada = false; }
    if (TIPOS[c.tipo].protecao) c.st.on = true;
    if (c.tipo === 'interruptor' || c.tipo === 'botao' || c.tipo === 'sensor') c.st.on = true;
  });
  var RR;
  try { RR = Motor.simular(copia); } catch (e) { RR = R; }

  prots.forEach(function (c) {
    var cargas = Motor.cargasDe(copia, RR, c.id);
    var P = cargas.reduce(function (s, x) { return s + x.Pnom; }, 0);
    var I = cargas.reduce(function (s, x) { return s + x.I; }, 0);
    h += '<div class="cartao"><h4>' + esc(c.p.rotulo) + ' · ' + (c.p.curva || '') + c.p.corrente + ' A' +
         '<span class="pill' + (I > c.p.corrente ? ' err' : ' ok') + '">' + nfmt(I, 1) + ' A</span></h4>';
    if (!cargas.length) h += '<div class="mini">sem cargas ligadas</div>';
    else {
      h += '<div class="mini">' + cargas.map(function (x) {
        return esc(x.rotulo || x.tipo) + ' (' + nfmt(x.Pnom, 0) + ' W' + (x.ambiente ? ' · ' + esc(x.ambiente) : '') + ')';
      }).join('<br>') + '</div>';
      h += '<div class="med" style="margin-top:6px"><span>Total</span><b>' + nfmt(P, 0) + ' W</b></div>';
    }
    h += '</div>';
  });

  var ambs = {};
  proj.comps.forEach(function (c) {
    if (!('potencia' in (c.p || {}))) return;
    var a = c.p.ambiente || '(sem ambiente)';
    ambs[a] = ambs[a] || { n: 0, P: 0, itens: [] };
    ambs[a].n++; ambs[a].P += Number(c.p.potencia || 0);
    ambs[a].itens.push(c.p.rotulo);
  });
  var keys = Object.keys(ambs).sort();
  if (keys.length) {
    h += '<h3 style="margin-top:16px">Por ambiente</h3>';
    keys.forEach(function (a) {
      h += '<div class="cartao"><h4>' + esc(a) + '<span class="pill">' + ambs[a].n + ' pontos</span></h4>' +
           '<div class="med"><span>Potência instalada</span><b>' + nfmt(ambs[a].P, 0) + ' W</b></div>' +
           '<div class="mini">' + ambs[a].itens.map(esc).join(', ') + '</div></div>';
    });
  }
  el.innerHTML = h;
}

/* ------------------------------------------------------------------ topo */
function trocaModo(m) {
  modo = m;
  $('#mEditar').classList.toggle('on', m === 'editar');
  $('#mSimular').classList.toggle('on', m === 'simular');
  ligacao = null; novoTipo = null; $('#gTemp').innerHTML = '';
  ultimosEventos = '';
  tudo();
}
$('#mEditar').onclick = function () { trocaModo('editar'); };
$('#mSimular').onclick = function () { trocaModo('simular'); };
$('#btUndo').onclick = desfazer;
$('#btRedo').onclick = refazer;
$('#btApagar').onclick = apagarSel;
$('#btRearmar').onclick = function () {
  snapshot();
  proj.comps.forEach(function (c) { if (c.st && 'trip' in c.st) { c.st.trip = false; c.st.on = true; } });
  ultimosEventos = ''; tudo();
};
$('#nomeProj').oninput = function () { proj.nome = this.value; salvarLocal(); };
$('#btNovo').onclick = function () {
  if (!confirm('Apagar tudo e começar um projeto novo?')) return;
  snapshot(); proj = projVazio(); sel = null; tudo();
};
$('#btSalvar').onclick = function () {
  var b = new Blob([JSON.stringify(proj, null, 2)], { type: 'application/json' });
  baixar(b, (proj.nome || 'projeto').replace(/[^\w\-À-ÿ ]+/g, '') + '.json');
};
$('#btAbrir').onclick = function () { $('#arquivo').click(); };
$('#arquivo').onchange = function () {
  var f = this.files[0]; if (!f) return;
  var fr = new FileReader();
  fr.onload = function () {
    try {
      var p = JSON.parse(fr.result);
      if (!p.comps) throw 0;
      snapshot(); proj = p; sel = null; enquadrar(); tudo();
      aviso('Projeto "' + (p.nome || '') + '" carregado.', 'info');
    } catch (e) { aviso('Arquivo inválido.', 'erro'); }
  };
  fr.readAsText(f);
  this.value = '';
};
$('#btPNG').onclick = exportarPNG;
$('#zIn').onclick = function () { zoomPasso(1.2); };
$('#zOut').onclick = function () { zoomPasso(1 / 1.2); };
$('#zFit').onclick = function () { enquadrar(); desenhar(); };
function zoomPasso(k) {
  var r = tela.getBoundingClientRect(), mx = r.width / 2, my = r.height / 2;
  var z2 = Math.min(3, Math.max(0.25, vista.z * k));
  vista.x = mx - (mx - vista.x) * (z2 / vista.z);
  vista.y = my - (my - vista.y) * (z2 / vista.z);
  vista.z = z2; desenhar();
}
function limites() {
  if (!proj.comps.length) return null;
  var x1 = 1e9, y1 = 1e9, x2 = -1e9, y2 = -1e9;
  proj.comps.forEach(function (c) {
    var d = tipoDe(c);
    x1 = Math.min(x1, c.x - 20); y1 = Math.min(y1, c.y - 24);
    x2 = Math.max(x2, c.x + d.w + 20); y2 = Math.max(y2, c.y + d.h + 34);
  });
  return { x1: x1, y1: y1, x2: x2, y2: y2, w: x2 - x1, h: y2 - y1 };
}
function enquadrar() {
  var b = limites(); if (!b) { vista = { x: 60, y: 40, z: 1 }; return; }
  var r = tela.getBoundingClientRect();
  var z = Math.min((r.width - 40) / b.w, (r.height - 40) / b.h, 1.6);
  vista.z = Math.max(0.25, z);
  vista.x = (r.width - b.w * vista.z) / 2 - b.x1 * vista.z;
  vista.y = (r.height - b.h * vista.z) / 2 - b.y1 * vista.z;
}
function baixar(blob, nome) {
  var a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = nome;
  document.body.appendChild(a); a.click();
  setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 400);
}

function exportarPNG() {
  var b = limites(); if (!b) { aviso('Nada para exportar.', 'info'); return; }
  var esc2 = 2;
  var clone = tela.cloneNode(true);
  clone.querySelector('#fundo').setAttribute('fill', '#ffffff');
  clone.querySelector('#fundo').setAttribute('x', b.x1);
  clone.querySelector('#fundo').setAttribute('y', b.y1);
  clone.querySelector('#fundo').setAttribute('width', b.w);
  clone.querySelector('#fundo').setAttribute('height', b.h);
  clone.querySelector('#mundo').removeAttribute('transform');
  clone.setAttribute('viewBox', b.x1 + ' ' + b.y1 + ' ' + b.w + ' ' + b.h);
  clone.setAttribute('width', b.w); clone.setAttribute('height', b.h);
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  var estilo = document.createElementNS('http://www.w3.org/2000/svg', 'style');
  estilo.textContent = '.rotulo{font-family:sans-serif;font-size:10.5px;fill:#334155;font-weight:600}' +
                       'text{font-family:Inter,Segoe UI,sans-serif}.fio{fill:none}.fio-hit{display:none}';
  clone.insertBefore(estilo, clone.firstChild);
  var xml = new XMLSerializer().serializeToString(clone);
  var img = new Image();
  img.onload = function () {
    var cv = document.createElement('canvas');
    cv.width = b.w * esc2; cv.height = b.h * esc2;
    var cx = cv.getContext('2d');
    cx.fillStyle = '#fff'; cx.fillRect(0, 0, cv.width, cv.height);
    cx.drawImage(img, 0, 0, cv.width, cv.height);
    cv.toBlob(function (bl) { baixar(bl, (proj.nome || 'diagrama') + '.png'); });
  };
  img.onerror = function () { aviso('Não foi possível gerar o PNG.', 'erro'); };
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(xml);
}

/* ------------------------------------------------------------------ exemplo */
$('#btExemplo').onclick = function () {
  if (proj.comps.length && !confirm('Substituir o diagrama atual pelo exemplo?')) return;
  snapshot();
  proj = Exemplo.exemplo();
  sel = null; enquadrar(); tudo();
  aviso('Exemplo carregado: corredor com three-way + intermediário, sala e tomadas.', 'info');
};

/* ------------------------------------------------------------------ início */
proj = carregarLocal() || Exemplo.exemplo();
montaPaleta();
window.addEventListener('resize', function () { desenhar(); });
enquadrar();
tudo();
atualizaUndo();

})();
