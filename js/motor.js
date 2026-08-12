/* ==========================================================================
   motor.js — Motor de simulação elétrica
   Modelo: análise de nós por conjuntos disjuntos (union-find).
   Fontes: F1, F2 (fases 127 V, defasadas 180°), N (neutro), T (terra).
   Cargas não propagam potencial: são avaliadas pela diferença entre os nós
   dos seus dois terminais (F-N = 127 V, F1-F2 = 220 V).
   ========================================================================== */
(function (raiz) {
  'use strict';

  var T = (typeof require !== 'undefined' && typeof module !== 'undefined')
    ? require('./tipos.js') : { TIPOS: raiz.TIPOS, CORES: raiz.CORES, PARES_CARGA: raiz.PARES_CARGA };
  var TIPOS = T.TIPOS, PARES_CARGA = T.PARES_CARGA;

  /* ---------------- union-find ---------------- */
  function DSU() { this.p = {}; }
  DSU.prototype.find = function (a) {
    if (this.p[a] === undefined) this.p[a] = a;
    while (this.p[a] !== a) { this.p[a] = this.p[this.p[a]]; a = this.p[a]; }
    return a;
  };
  DSU.prototype.union = function (a, b) {
    a = this.find(a); b = this.find(b);
    if (a !== b) this.p[b] = a;
  };

  var chave = function (c, t) { return c + ':' + t; };

  /* ---------------- tensão entre dois potenciais ---------------- */
  function tensaoEntre(p1, p2, proj) {
    if (!p1 || !p2 || p1 === p2) return 0;
    var s = [p1, p2].sort().join('-');
    var fn = (proj && proj.tensaoFN) || 127;
    var ff = (proj && proj.tensaoFF) || 220;
    if (s === 'F1-N' || s === 'F2-N') return fn;
    if (s === 'F1-F2') return ff;
    if (s === 'F1-T' || s === 'F2-T') return fn;   // falta para a terra
    return 0;                                       // N-T = 0 V
  }

  /* ---------------- resolve um estado do circuito ----------------
     abertos: array de ids de proteções forçadas abertas (para medição) */
  function resolver(proj, abertos, opts) {
    abertos = abertos || [];
    opts = opts || {};
    var estr = !!opts.estrutural;   // vista "como está instalado": proteções fechadas,
                                    // comandos abertos — serve para colorir os condutores
    var dsu = new DSU();
    var i, j;

    proj.comps.forEach(function (c) {
      (TIPOS[c.tipo].terminais || []).forEach(function (t) { dsu.find(chave(c.id, t.id)); });
    });

    proj.fios.forEach(function (f) {
      dsu.union(chave(f.de.c, f.de.t), chave(f.para.c, f.para.t));
    });

    proj.comps.forEach(function (c) {
      var forcado = abertos.indexOf(c.id) >= 0;
      var st = c.st || {};
      var u = function (a, b) { dsu.union(chave(c.id, a), chave(c.id, b)); };
      var fechada = estr ? !forcado : (!forcado && st.on && !st.trip);
      switch (c.tipo) {
        case 'disjuntor':
          if (fechada) u('in', 'out'); break;
        case 'disjuntor2p':
          if (fechada) { u('inA', 'outA'); u('inB', 'outB'); } break;
        case 'dr':
          if (fechada) { u('inF', 'outF'); u('inN', 'outN'); } break;
        case 'interruptor':
        case 'botao':
          if (!estr && st.on) u('c', 'r'); break;
        case 'paralelo':
          if (estr) break;
          if (st.pos === 1) u('c', 'r2'); else u('c', 'r1'); break;
        case 'intermediario':
          if (estr) break;
          if (st.pos === 1) { u('a1', 'b2'); u('a2', 'b1'); }
          else { u('a1', 'b1'); u('a2', 'b2'); } break;
        case 'sensor':
          if (!estr && st.on) u('F', 'S'); break;
        case 'tomada':
        case 'tomada220':
          if (!estr && st.falta) u('F', 'T');   // falha de isolamento: fase na carcaça
          break;
      }
    });

    /* --- monta os nós --- */
    var nos = {};
    proj.comps.forEach(function (c) {
      (TIPOS[c.tipo].terminais || []).forEach(function (t) {
        var r = dsu.find(chave(c.id, t.id));
        var n = nos[r];
        if (!n) n = nos[r] = { id: r, fontes: [], retorno: false, terms: [] };
        n.terms.push({ c: c.id, t: t.id });
        if (t.ret) n.retorno = true;
        if (TIPOS[c.tipo].comando) n.comando = true;
        if (c.tipo === 'quadro' && n.fontes.indexOf(t.id) < 0) n.fontes.push(t.id);
      });
    });

    var listaNos = Object.keys(nos).map(function (k) { return nos[k]; });
    listaNos.forEach(function (n) {
      n.fontes.sort();
      n.potencial = n.fontes.length === 1 ? n.fontes[0] : null;
      n.curto = n.fontes.length > 1;
      n.fuga = n.curto && n.fontes.indexOf('T') >= 0;      // envolve a terra
      n.cor = corDoNo(n);
    });

    /* --- cargas --- */
    var cargas = [];
    proj.comps.forEach(function (c) {
      var par = PARES_CARGA[c.tipo];
      if (!par) return;
      var na = nos[dsu.find(chave(c.id, par[0]))];
      var nb = nos[dsu.find(chave(c.id, par[1]))];
      var V = tensaoEntre(na && na.potencial, nb && nb.potencial, proj);
      var ligadoManual = (c.tipo === 'tomada' || c.tipo === 'tomada220') ? !!(c.st && c.st.on) : true;
      /* só vale para os tipos que declaram esse estado (hoje: lâmpada) */
      var td = TIPOS[c.tipo];
      var queimada = !!(c.st && c.st.queimada) && !!(td.estado && 'queimada' in td.estado);
      var P = Number((c.p && c.p.potencia) || 0);
      var Vnom = Number((c.p && c.p.tensaoNom) || 127);
      var alimentada = V > 0 && ligadoManual;      // tem tensão nos terminais
      var energizado = alimentada && !queimada;    // e realmente funciona
      // potência real ~ P * (V/Vnom)^2 para carga resistiva
      var Preal = energizado ? P * Math.pow(V / Vnom, 2) : 0;
      var I = energizado && V > 0 ? Preal / V : 0;
      cargas.push({
        id: c.id, tipo: c.tipo, rotulo: (c.p && c.p.rotulo) || '',
        ambiente: (c.p && c.p.ambiente) || '',
        V: V, P: Preal, Pnom: P, I: I, Vnom: Vnom,
        on: energizado,
        queimada: queimada,
        alimentada: alimentada,
        sobretensao: alimentada && V > Vnom * 1.15,
        subtensao: energizado && V < Vnom * 0.85,
        na: na ? na.id : null, nb: nb ? nb.id : null,
        pa: na ? na.potencial : null, pb: nb ? nb.potencial : null
      });
    });

    return {
      dsu: dsu,
      nos: nos,
      listaNos: listaNos,
      cargas: cargas,
      noDe: function (compId, termId) { return nos[dsu.find(chave(compId, termId))]; },
      curtos: listaNos.filter(function (n) { return n.curto; })
    };
  }

  function corDoNo(n) {
    var C = (typeof CORES !== 'undefined') ? CORES : T.CORES;
    if (n.curto) return C.CURTO;
    if (!n.potencial) return C.MORTO;
    if (n.potencial === 'N') return C.N;
    if (n.potencial === 'T') return C.T;
    if (n.retorno) return C.RETORNO;
    return n.potencial === 'F1' ? C.F1 : C.F2;
  }

  /* ---------------- corrente que atravessa uma proteção ----------------
     Método: abre a proteção e soma as cargas que perderam energia. */
  function correnteEm(proj, base, protId) {
    var r2 = resolver(proj, [protId]);
    var mapa = {}; r2.cargas.forEach(function (c) { mapa[c.id] = c; });
    var I = 0, P = 0;
    base.cargas.forEach(function (c) {
      if (!c.on) return;
      var d = mapa[c.id];
      if (!d || !d.on) { I += c.I; P += c.P; }
    });
    return { I: I, P: P };
  }

  /* cargas alimentadas por uma proteção */
  function cargasDe(proj, base, protId) {
    var r2 = resolver(proj, [protId]);
    var mapa = {}; r2.cargas.forEach(function (c) { mapa[c.id] = c; });
    return base.cargas.filter(function (c) {
      if (!c.on) return false;
      var d = mapa[c.id];
      return !d || !d.on;
    });
  }

  /* ---------------- proteções que eliminam um curto ---------------- */
  function protecoesQueEliminam(proj, noAlvo) {
    var termsAlvo = noAlvo.terms.map(function (t) { return t.c + ':' + t.t; });
    var resultado = [];
    proj.comps.forEach(function (c) {
      var d = TIPOS[c.tipo];
      if (!d.protecao) return;
      if (!c.st || !c.st.on || c.st.trip) return;
      var r2 = resolver(proj, [c.id]);
      // o curto sumiu deste conjunto de terminais?
      var aindaCurto = termsAlvo.some(function (k) {
        var p = k.split(':');
        var n = r2.noDe(p[0], p[1]);
        return n && n.curto;
      });
      if (!aindaCurto) resultado.push(c);
    });
    return resultado;
  }

  /* ---------------- aplica disparos das proteções ----------------
     Retorna { resultado, eventos[] }. Muta c.st.trip dos componentes. */
  function simular(proj, opcoes) {
    opcoes = opcoes || {};
    var eventos = [];
    var r = resolver(proj);
    var voltas = 0;

    while (voltas++ < 8) {
      var mudou = false;

      /* 1. curto-circuito / falta */
      var curto = r.curtos[0];
      if (curto) {
        var cands = protecoesQueEliminam(proj, curto);
        if (cands.length) {
          // preferir DR quando a falta envolve a terra; senão o menor In
          var alvo = null;
          if (curto.fuga) alvo = cands.filter(function (c) { return TIPOS[c.tipo].dr; })[0];
          if (!alvo) {
            alvo = cands.slice().sort(function (a, b) {
              return ((a.p && a.p.corrente) || 999) - ((b.p && b.p.corrente) || 999);
            })[0];
          }
          alvo.st.trip = true;
          eventos.push({
            nivel: 'erro',
            comp: alvo.id,
            msg: (curto.fuga ? 'Falta à terra' : 'CURTO-CIRCUITO') + ' entre ' +
                 curto.fontes.join(' e ') + ' — ' + ((alvo.p && alvo.p.rotulo) || TIPOS[alvo.tipo].nome) + ' desarmou.'
          });
          r = resolver(proj); mudou = true;
        } else {
          eventos.push({
            nivel: 'erro', comp: null,
            msg: 'CURTO-CIRCUITO entre ' + curto.fontes.join(' e ') + ' sem proteção que o interrompa!'
          });
        }
      }

      /* 2. DR: neutro que não retorna pelo próprio DR = corrente de fuga */
      if (!mudou) {
        var drs = proj.comps.filter(function (c) {
          return TIPOS[c.tipo].dr && c.st.on && !c.st.trip;
        });
        for (var k = 0; k < drs.length; k++) {
          var dr = drs[k];
          var r2 = resolver(proj, [dr.id]);
          var mapa2 = {}; r2.cargas.forEach(function (x) { mapa2[x.id] = x; });
          var vazando = null;
          r.cargas.forEach(function (cg) {
            if (!cg.on || vazando) return;
            var dd = mapa2[cg.id];
            if (dd && dd.on) return;                 // não depende deste DR
            var par = PARES_CARGA[cg.tipo];
            var lado = cg.pa === 'N' ? par[0] : (cg.pb === 'N' ? par[1] : null);
            if (!lado) return;                       // carga entre fases
            var n2 = r2.noDe(cg.id, lado);
            if (n2 && n2.potencial === 'N') vazando = cg;
          });
          if (vazando) {
            dr.st.trip = true;
            eventos.push({
              nivel: 'erro', comp: dr.id,
              msg: 'DR ' + ((dr.p && dr.p.rotulo) || '') + ' desarmou: o neutro de ' +
                   (vazando.rotulo || 'uma carga') + ' não passa pelo DR (corrente de fuga).'
            });
            r = resolver(proj); mudou = true;
            break;
          }
        }
      }

      /* 3. sobrecarga */
      if (!mudou) {
        var protecoes = proj.comps.filter(function (c) {
          return TIPOS[c.tipo].protecao && c.st.on && !c.st.trip;
        });
        for (var i = 0; i < protecoes.length; i++) {
          var pr = protecoes[i];
          var m = correnteEm(proj, r, pr.id);
          var In = Number((pr.p && pr.p.corrente) || 0);
          if (In > 0 && m.I > In * 1.13) {
            pr.st.trip = true;
            eventos.push({
              nivel: 'erro', comp: pr.id,
              msg: 'SOBRECARGA: ' + m.I.toFixed(1) + ' A em ' +
                   ((pr.p && pr.p.rotulo) || 'disjuntor') + ' de ' + In + ' A — desarmou.'
            });
            r = resolver(proj); mudou = true;
            break;
          }
        }
      }

      if (!mudou) break;
    }

    /* 3. medições finais por proteção */
    var medicoes = {};
    proj.comps.forEach(function (c) {
      if (!TIPOS[c.tipo].protecao) return;
      if (!c.st.on || c.st.trip) { medicoes[c.id] = { I: 0, P: 0 }; return; }
      medicoes[c.id] = correnteEm(proj, r, c.id);
    });

    /* 4. queima por sobretensão (opcional, ligado nas propriedades do projeto) */
    if (proj.queimaAuto) {
      var queimou = null;
      r.cargas.forEach(function (cg) {
        if (queimou || cg.queimada || !cg.sobretensao) return;
        var alvo2 = proj.comps.filter(function (x) { return x.id === cg.id; })[0];
        if (alvo2 && alvo2.st && 'queimada' in alvo2.st) { alvo2.st.queimada = true; queimou = cg; }
      });
      if (queimou) {
        eventos.push({
          nivel: 'erro', comp: queimou.id,
          msg: (queimou.rotulo || 'Carga') + ' QUEIMOU: recebeu ' + queimou.V +
               ' V sendo de ' + queimou.Vnom + ' V.'
        });
        r = resolver(proj);
      }
    }

    /* 5. avisos */
    r.cargas.forEach(function (c) {
      if (c.queimada && c.alimentada) eventos.push({
        nivel: 'aviso', comp: c.id,
        msg: (c.rotulo || 'Carga') + ' está queimada: há ' + c.V + ' V nos terminais, mas não acende.'
      });
      if (c.sobretensao && !c.queimada) eventos.push({
        nivel: 'aviso', comp: c.id,
        msg: (c.rotulo || 'Carga') + ': ' + c.V + ' V numa carga de ' + c.Vnom + ' V — vai queimar.'
      });
      if (c.subtensao) eventos.push({
        nivel: 'aviso', comp: c.id,
        msg: (c.rotulo || 'Carga') + ': apenas ' + c.V + ' V (nominal ' + c.Vnom + ' V).'
      });
    });

    /* neutro/terra interligados fora do quadro */
    r.listaNos.forEach(function (n) {
      if (n.fontes.length === 2 && n.fontes.indexOf('N') >= 0 && n.fontes.indexOf('T') >= 0) {
        eventos.push({ nivel: 'aviso', comp: null, msg: 'Neutro ligado ao terra fora do quadro — o DR vai desarmar.' });
      }
    });

    r.medicoes = medicoes;
    r.eventos = eventos;
    r.estrutural = resolver(proj, [], { estrutural: true });
    r.totalP = r.cargas.reduce(function (s, c) { return s + (c.on ? c.P : 0); }, 0);
    r.totalI = r.cargas.reduce(function (s, c) { return s + (c.on ? c.I : 0); }, 0);
    return r;
  }

  var API = {
    DSU: DSU, resolver: resolver, simular: simular, correnteEm: correnteEm,
    cargasDe: cargasDe, tensaoEntre: tensaoEntre, corDoNo: corDoNo
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else raiz.Motor = API;

})(typeof window !== 'undefined' ? window : globalThis);
