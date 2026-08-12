/* ==========================================================================
   tipos.js — Biblioteca de componentes do simulador elétrico residencial
   Padrão: Brasil bifásico 127/220 V (F1 e F2 defasadas 180°, N e T)
   ========================================================================== */

var CORES = {
  F1:      '#dc2626',  // fase 1 — vermelho
  F2:      '#0f172a',  // fase 2 — preto
  N:       '#2563eb',  // neutro — azul
  T:       '#16a34a',  // terra  — verde
  RETORNO: '#a16207',  // retorno — amarelo escuro
  MORTO:   '#94a3b8',  // sem energia — cinza
  CURTO:   '#f97316'   // curto/falta — laranja
};

var NOME_POT = { F1: 'Fase 1', F2: 'Fase 2', N: 'Neutro', T: 'Terra' };

/* Cada tipo:
   nome, cat, w, h, carga(bool), terminais[{id, x, y, rot, ret}]
   ret = true -> terminal do lado "retorno" (usado para colorir o fio)      */
var TIPOS = {

  quadro: {
    nome: 'Quadro de Distribuição', cat: 'Alimentação', w: 132, h: 176, unico: true,
    terminais: [
      { id: 'F1', x: 132, y: 44,  rot: 'F1' },
      { id: 'F2', x: 132, y: 78,  rot: 'F2' },
      { id: 'N',  x: 132, y: 116, rot: 'N'  },
      { id: 'T',  x: 132, y: 150, rot: 'T'  }
    ],
    padrao: { rotulo: 'QDC' }
  },

  disjuntor: {
    nome: 'Disjuntor 1P', cat: 'Proteção', w: 66, h: 46, protecao: true,
    terminais: [
      { id: 'in',  x: 0,  y: 23, rot: 'ent' },
      { id: 'out', x: 66, y: 23, rot: 'sai' }
    ],
    padrao: { rotulo: 'C1', corrente: 16, curva: 'C' },
    estado: { on: true, trip: false }
  },

  disjuntor2p: {
    nome: 'Disjuntor 2P', cat: 'Proteção', w: 66, h: 70, protecao: true,
    terminais: [
      { id: 'inA',  x: 0,  y: 21, rot: 'L1' },
      { id: 'inB',  x: 0,  y: 49, rot: 'L2' },
      { id: 'outA', x: 66, y: 21 },
      { id: 'outB', x: 66, y: 49 }
    ],
    padrao: { rotulo: 'C2', corrente: 32, curva: 'C' },
    estado: { on: true, trip: false }
  },

  dr: {
    nome: 'DR (dif. residual)', cat: 'Proteção', w: 88, h: 70, protecao: true, dr: true,
    terminais: [
      { id: 'inF',  x: 0,  y: 21, rot: 'F' },
      { id: 'inN',  x: 0,  y: 49, rot: 'N' },
      { id: 'outF', x: 88, y: 21 },
      { id: 'outN', x: 88, y: 49 }
    ],
    padrao: { rotulo: 'DR1', corrente: 40, sensibilidade: 30 },
    estado: { on: true, trip: false }
  },

  interruptor: {
    nome: 'Interruptor simples', cat: 'Comando', w: 60, h: 46, comando: true,
    terminais: [
      { id: 'c', x: 0,  y: 23, rot: 'C' },
      { id: 'r', x: 60, y: 23, rot: 'R', ret: true }
    ],
    padrao: { rotulo: 'S1' },
    estado: { on: false }
  },

  paralelo: {
    nome: 'Interruptor paralelo (three-way)', cat: 'Comando', w: 60, h: 58, comando: true,
    terminais: [
      { id: 'c',  x: 0,  y: 29, rot: 'C' },
      { id: 'r1', x: 60, y: 16, rot: '1', ret: true },
      { id: 'r2', x: 60, y: 44, rot: '2', ret: true }
    ],
    padrao: { rotulo: 'P1' },
    estado: { pos: 0 }
  },

  intermediario: {
    nome: 'Interruptor intermediário (four-way)', cat: 'Comando', w: 62, h: 58, comando: true,
    terminais: [
      { id: 'a1', x: 0,  y: 16, rot: 'A1', ret: true },
      { id: 'a2', x: 0,  y: 44, rot: 'A2', ret: true },
      { id: 'b1', x: 62, y: 16, rot: 'B1', ret: true },
      { id: 'b2', x: 62, y: 44, rot: 'B2', ret: true }
    ],
    padrao: { rotulo: 'I1' },
    estado: { pos: 0 }
  },

  botao: {
    nome: 'Botão de campainha', cat: 'Comando', w: 54, h: 42, comando: true, pulso: true,
    terminais: [
      { id: 'c', x: 0,  y: 21, rot: 'C' },
      { id: 'r', x: 54, y: 21, rot: 'R', ret: true }
    ],
    padrao: { rotulo: 'B1' },
    estado: { on: false }
  },

  sensor: {
    nome: 'Sensor de presença', cat: 'Comando', w: 68, h: 54, comando: true,
    terminais: [
      { id: 'F', x: 0,  y: 16, rot: 'F' },
      { id: 'N', x: 0,  y: 40, rot: 'N' },
      { id: 'S', x: 68, y: 28, rot: 'S', ret: true }
    ],
    padrao: { rotulo: 'SP1' },
    estado: { on: false }
  },

  lampada: {
    nome: 'Lâmpada', cat: 'Cargas', w: 54, h: 54, carga: true,
    terminais: [
      { id: 'a', x: 0,  y: 27, rot: 'a' },
      { id: 'b', x: 54, y: 27, rot: 'b' }
    ],
    padrao: { rotulo: 'L1', potencia: 9, tensaoNom: 127, ambiente: '' },
    estado: { queimada: false }
  },

  tomada: {
    nome: 'Tomada 127 V', cat: 'Cargas', w: 58, h: 58, carga: true,
    terminais: [
      { id: 'F', x: 0, y: 14, rot: 'F' },
      { id: 'N', x: 0, y: 29, rot: 'N' },
      { id: 'T', x: 0, y: 44, rot: 'T' }
    ],
    padrao: { rotulo: 'TUG1', potencia: 100, tensaoNom: 127, ambiente: '' },
    estado: { on: false, falta: false }
  },

  tomada220: {
    nome: 'Tomada 220 V', cat: 'Cargas', w: 58, h: 58, carga: true,
    terminais: [
      { id: 'F', x: 0, y: 14, rot: 'F1' },
      { id: 'N', x: 0, y: 29, rot: 'F2' },
      { id: 'T', x: 0, y: 44, rot: 'T'  }
    ],
    padrao: { rotulo: 'TUE1', potencia: 1500, tensaoNom: 220, ambiente: '' },
    estado: { on: false, falta: false }
  },

  campainha: {
    nome: 'Campainha', cat: 'Cargas', w: 54, h: 50, carga: true,
    terminais: [
      { id: 'a', x: 0,  y: 25, rot: 'a' },
      { id: 'b', x: 54, y: 25, rot: 'b' }
    ],
    padrao: { rotulo: 'CP1', potencia: 15, tensaoNom: 127, ambiente: '' }
  },

  emenda: {
    /* ponto: o terminal fica no centro, então arrastar = mover e clicar = ligar */
    nome: 'Emenda / caixa de passagem', cat: 'Auxiliar', w: 20, h: 20, ponto: true,
    terminais: [ { id: 'p', x: 10, y: 10 } ],
    padrao: { rotulo: '' }
  },

  nota: {
    nome: 'Anotação', cat: 'Auxiliar', w: 150, h: 46, semTerminal: true,
    terminais: [],
    padrao: { rotulo: 'Anotação...' }
  }
};

/* Pares de carga: quais terminais formam a carga */
var PARES_CARGA = {
  lampada:   ['a', 'b'],
  campainha: ['a', 'b'],
  tomada:    ['F', 'N'],
  tomada220: ['F', 'N']
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { TIPOS: TIPOS, CORES: CORES, PARES_CARGA: PARES_CARGA, NOME_POT: NOME_POT };
}
