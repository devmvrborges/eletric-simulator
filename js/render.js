/* ==========================================================================
   render.js — Desenho SVG dos componentes
   Cada função devolve o "miolo" do componente em coordenadas locais (0,0 = canto).
   ========================================================================== */
(function (raiz) {
  'use strict';

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }

  var TXT = 'font-family="Inter,Segoe UI,system-ui,sans-serif"';

  /* X(): espelha a coordenada horizontal quando o componente está virado */
  function mk(c) {
    var d = TIPOS[c.tipo];
    return function (x) { return c.virado ? d.w - x : x; };
  }

  /* estado passado pelo app: { c, sim, ligada, cores{termId:cor}, medicao } */
  var DESENHO = {

    quadro: function (c, ctx) {
      var d = TIPOS.quadro, s = '';
      s += '<rect width="' + d.w + '" height="' + d.h + '" rx="8" fill="#e2e8f0" stroke="#334155" stroke-width="2"/>';
      s += '<rect x="7" y="7" width="' + (d.w - 14) + '" height="24" rx="4" fill="#334155"/>';
      s += '<text x="' + d.w / 2 + '" y="24" ' + TXT + ' font-size="12" font-weight="700" fill="#fff" text-anchor="middle">' +
           esc(c.p.rotulo || 'QDC') + '</text>';
      var barras = [
        { y: 44, cor: CORES.F1, t: 'F1  ' + (ctx.proj.tensaoFN) + 'V' },
        { y: 78, cor: CORES.F2, t: 'F2  ' + (ctx.proj.tensaoFN) + 'V' },
        { y: 116, cor: CORES.N, t: 'NEUTRO' },
        { y: 150, cor: CORES.T, t: 'TERRA' }
      ];
      barras.forEach(function (b) {
        s += '<rect x="14" y="' + (b.y - 7) + '" width="' + (d.w - 20) + '" height="14" rx="3" fill="' + b.cor + '"/>';
        s += '<text x="20" y="' + (b.y + 4) + '" ' + TXT + ' font-size="9.5" font-weight="700" fill="#fff">' + b.t + '</text>';
      });
      s += '<text x="' + d.w / 2 + '" y="' + (d.h - 6) + '" ' + TXT + ' font-size="8.5" fill="#64748b" text-anchor="middle">F1-F2 = ' + ctx.proj.tensaoFF + ' V</text>';
      return s;
    },

    disjuntor: function (c) { return disj(c, 1); },
    disjuntor2p: function (c) { return disj(c, 2); },

    dr: function (c) {
      var d = TIPOS.dr, on = c.st.on && !c.st.trip;
      var s = '<rect width="' + d.w + '" height="' + d.h + '" rx="5" fill="' + (c.st.trip ? '#fee2e2' : '#f1f5f9') +
              '" stroke="' + (c.st.trip ? '#dc2626' : '#475569') + '" stroke-width="2"/>';
      s += '<rect x="6" y="8" width="20" height="' + (d.h - 16) + '" rx="3" fill="#cbd5e1"/>';
      s += '<circle cx="' + (d.w - 26) + '" cy="' + (d.h / 2) + '" r="13" fill="none" stroke="#475569" stroke-width="2"/>';
      s += '<path d="M' + (d.w - 36) + ',' + (d.h / 2) + ' h20" stroke="#475569" stroke-width="2"/>';
      s += '<rect x="' + (d.w - 32) + '" y="' + (d.h / 2 - 22) + '" width="12" height="14" rx="2" fill="' +
           (on ? '#22c55e' : '#ef4444') + '"/>';
      s += '<text x="' + (d.w / 2) + '" y="' + (d.h - 6) + '" ' + TXT + ' font-size="8.5" font-weight="700" fill="#475569" text-anchor="middle">DR ' +
           c.p.sensibilidade + ' mA · ' + c.p.corrente + ' A</text>';
      if (c.st.trip) s += '<text x="' + (d.w / 2) + '" y="14" ' + TXT + ' font-size="9" font-weight="700" fill="#dc2626" text-anchor="middle">DESARMOU</text>';
      return s;
    },

    interruptor: function (c) {
      var d = TIPOS.interruptor, on = c.st.on, X = mk(c);
      var s = placa(d);
      s += '<path d="M' + X(14) + ',23 L' + X(on ? 44 : 42) + ',' + (on ? 23 : 13) + '" stroke="' +
           (on ? '#16a34a' : '#64748b') + '" stroke-width="3" stroke-linecap="round"/>';
      s += '<circle cx="' + X(14) + '" cy="23" r="3.5" fill="#334155"/>' +
           '<circle cx="' + X(46) + '" cy="23" r="3.5" fill="#334155"/>';
      return s;
    },

    paralelo: function (c) {
      var d = TIPOS.paralelo, pos = c.st.pos || 0, X = mk(c);
      var s = placa(d);
      s += '<circle cx="' + X(13) + '" cy="29" r="3.5" fill="#334155"/>';
      s += '<circle cx="' + X(47) + '" cy="16" r="3.5" fill="' + (pos === 0 ? '#16a34a' : '#94a3b8') + '"/>';
      s += '<circle cx="' + X(47) + '" cy="44" r="3.5" fill="' + (pos === 1 ? '#16a34a' : '#94a3b8') + '"/>';
      s += '<path d="M' + X(13) + ',29 L' + X(47) + ',' + (pos === 0 ? 16 : 44) +
           '" stroke="#16a34a" stroke-width="3" stroke-linecap="round"/>';
      return s;
    },

    intermediario: function (c) {
      var d = TIPOS.intermediario, pos = c.st.pos || 0, X = mk(c);
      var s = placa(d);
      [16, 44].forEach(function (y) {
        s += '<circle cx="' + X(13) + '" cy="' + y + '" r="3.5" fill="#334155"/>';
        s += '<circle cx="' + X(49) + '" cy="' + y + '" r="3.5" fill="#334155"/>';
      });
      if (pos === 0) {
        s += '<path d="M' + X(13) + ',16 L' + X(49) + ',16 M' + X(13) + ',44 L' + X(49) +
             ',44" stroke="#16a34a" stroke-width="3" stroke-linecap="round"/>';
      } else {
        s += '<path d="M' + X(13) + ',16 L' + X(49) + ',44 M' + X(13) + ',44 L' + X(49) +
             ',16" stroke="#16a34a" stroke-width="3" stroke-linecap="round"/>';
      }
      return s;
    },

    botao: function (c) {
      var d = TIPOS.botao, on = c.st.on;
      var s = placa(d);
      s += '<circle cx="' + d.w / 2 + '" cy="21" r="11" fill="' + (on ? '#16a34a' : '#cbd5e1') + '" stroke="#475569" stroke-width="1.5"/>';
      s += '<circle cx="' + d.w / 2 + '" cy="21" r="5" fill="' + (on ? '#bbf7d0' : '#94a3b8') + '"/>';
      return s;
    },

    sensor: function (c) {
      var d = TIPOS.sensor, on = c.st.on;
      var s = '<rect width="' + d.w + '" height="' + d.h + '" rx="8" fill="#f1f5f9" stroke="#475569" stroke-width="2"/>';
      s += '<path d="M' + (d.w / 2 - 14) + ',34 a14,14 0 0 1 28,0 z" fill="' + (on ? '#fbbf24' : '#cbd5e1') + '" stroke="#475569" stroke-width="1.5"/>';
      s += '<text x="' + d.w / 2 + '" y="48" ' + TXT + ' font-size="8" fill="#475569" text-anchor="middle">' + (on ? 'detectando' : 'em espera') + '</text>';
      return s;
    },

    lampada: function (c, ctx) {
      var d = TIPOS.lampada, on = ctx.carga && ctx.carga.on;
      var s = '';
      if (c.st && c.st.queimada) {
        var viva = ctx.carga && ctx.carga.alimentada;
        s += '<circle cx="27" cy="25" r="16" fill="#cbd5e1" stroke="#64748b" stroke-width="2"/>';
        /* filamento rompido */
        s += '<path d="M20,25 q2.5,-6 4.5,-1" fill="none" stroke="#475569" stroke-width="1.8" stroke-linecap="round"/>';
        s += '<path d="M29.5,24 q2,5 4.5,1" fill="none" stroke="#475569" stroke-width="1.8" stroke-linecap="round"/>';
        s += '<rect x="21" y="40" width="12" height="8" rx="2" fill="#94a3b8" stroke="#475569" stroke-width="1.2"/>';
        /* selo de queimada */
        s += '<circle cx="42" cy="9" r="8.5" fill="#dc2626" stroke="#fff" stroke-width="1.5"/>';
        s += '<path d="M38.6,5.6 L45.4,12.4 M45.4,5.6 L38.6,12.4" stroke="#fff" stroke-width="2" stroke-linecap="round"/>';
        if (viva) s += '<circle cx="27" cy="25" r="22" fill="none" stroke="#f59e0b" stroke-width="1.5" stroke-dasharray="3 3"/>';
        return s;
      }
      if (on) {
        s += '<circle cx="27" cy="25" r="24" fill="#fde047" opacity="0.35"/>';
        for (var i = 0; i < 8; i++) {
          var a = i * Math.PI / 4;
          s += '<line x1="' + (27 + Math.cos(a) * 20) + '" y1="' + (25 + Math.sin(a) * 20) + '" x2="' +
               (27 + Math.cos(a) * 26) + '" y2="' + (25 + Math.sin(a) * 26) + '" stroke="#facc15" stroke-width="2.5" stroke-linecap="round"/>';
        }
      }
      s += '<circle cx="27" cy="25" r="16" fill="' + (on ? '#fde047' : '#e2e8f0') + '" stroke="#475569" stroke-width="2"/>';
      s += '<path d="M20,25 q3.5,-8 7,0 q3.5,8 7,0" fill="none" stroke="' + (on ? '#b45309' : '#94a3b8') + '" stroke-width="1.8"/>';
      s += '<rect x="21" y="40" width="12" height="8" rx="2" fill="#94a3b8" stroke="#475569" stroke-width="1.2"/>';
      return s;
    },

    tomada: function (c, ctx) { return tom(c, ctx, false); },
    tomada220: function (c, ctx) { return tom(c, ctx, true); },

    campainha: function (c, ctx) {
      var d = TIPOS.campainha, on = ctx.carga && ctx.carga.on;
      var s = '<path d="M11,32 a16,16 0 0 1 32,0 z" fill="' + (on ? '#fbbf24' : '#cbd5e1') + '" stroke="#475569" stroke-width="2"/>';
      s += '<path d="M8,32 h38" stroke="#475569" stroke-width="2.5" stroke-linecap="round"/>';
      s += '<circle cx="27" cy="37" r="3.5" fill="#475569"/>';
      if (on) s += '<path d="M4,12 q-4,10 0,20 M50,12 q4,10 0,20" fill="none" stroke="#f59e0b" stroke-width="2" stroke-linecap="round"/>';
      return s;
    },

    emenda: function () {
      return '<circle cx="10" cy="10" r="7" fill="#334155" stroke="#0f172a" stroke-width="1.5"/>';
    },

    nota: function (c) {
      var d = TIPOS.nota;
      var linhas = String(c.p.rotulo || '').split('\n').slice(0, 3);
      var s = '<rect width="' + d.w + '" height="' + Math.max(d.h, 16 + linhas.length * 15) +
              '" rx="4" fill="#fef9c3" stroke="#ca8a04" stroke-width="1.5"/>';
      linhas.forEach(function (l, i) {
        s += '<text x="9" y="' + (22 + i * 15) + '" ' + TXT + ' font-size="11.5" fill="#713f12">' + esc(l) + '</text>';
      });
      return s;
    }
  };

  function placa(d) {
    return '<rect width="' + d.w + '" height="' + d.h + '" rx="6" fill="#f8fafc" stroke="#475569" stroke-width="2"/>';
  }

  function disj(c, polos) {
    var d = polos === 2 ? TIPOS.disjuntor2p : TIPOS.disjuntor;
    var on = c.st.on && !c.st.trip;
    var s = '<rect width="' + d.w + '" height="' + d.h + '" rx="4" fill="' + (c.st.trip ? '#fee2e2' : '#f1f5f9') +
            '" stroke="' + (c.st.trip ? '#dc2626' : '#475569') + '" stroke-width="2"/>';
    s += '<rect x="' + (d.w / 2 - 9) + '" y="6" width="18" height="' + (d.h - 12) + '" rx="3" fill="#cbd5e1" stroke="#94a3b8"/>';
    // alavanca
    s += '<rect x="' + (d.w / 2 - 6) + '" y="' + (on ? 9 : d.h - 23) + '" width="12" height="14" rx="2" fill="' +
         (c.st.trip ? '#dc2626' : (on ? '#22c55e' : '#94a3b8')) + '"/>';
    s += '<text x="' + (d.w / 2) + '" y="' + (d.h - 6) + '" ' + TXT +
         ' font-size="9.5" font-weight="700" fill="#334155" text-anchor="middle">' +
         c.p.curva + c.p.corrente + '</text>';
    s += '<text x="6" y="14" ' + TXT + ' font-size="8" fill="#64748b">' + (polos === 2 ? '2P' : '1P') + '</text>';
    return s;
  }

  function tom(c, ctx, bi) {
    var d = TIPOS.tomada, on = ctx.carga && ctx.carga.on, X = mk(c);
    var s = '<rect width="' + d.w + '" height="' + d.h + '" rx="10" fill="' + (on ? '#dcfce7' : '#f8fafc') +
            '" stroke="' + (c.st.falta ? '#dc2626' : '#475569') + '" stroke-width="2"' +
            (c.st.falta ? ' stroke-dasharray="4 3"' : '') + '/>';
    s += '<circle cx="' + X(34) + '" cy="29" r="19" fill="#e2e8f0" stroke="#94a3b8" stroke-width="1.5"/>';
    s += '<circle cx="' + X(28) + '" cy="22" r="3.2" fill="#334155"/><circle cx="' + X(28) + '" cy="36" r="3.2" fill="#334155"/>';
    s += '<circle cx="' + X(41) + '" cy="29" r="3.2" fill="#16a34a"/>';
    if (bi) s += '<text x="' + X(34) + '" y="53" ' + TXT + ' font-size="8" font-weight="700" fill="#7c3aed" text-anchor="middle">220V</text>';
    if (c.st.falta) s += '<text x="' + X(34) + '" y="12" ' + TXT + ' font-size="8" font-weight="700" fill="#dc2626" text-anchor="middle">FALTA</text>';
    return s;
  }

  raiz.Render = { DESENHO: DESENHO, esc: esc };

})(window);
