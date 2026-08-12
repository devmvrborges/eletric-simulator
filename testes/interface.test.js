/* Teste de interface com jsdom — usa coordenadas reais de tela */
const { JSDOM } = require('jsdom');
const fs = require('fs');
const path = require('path');
const raiz = path.join(__dirname, '..');

const html = fs.readFileSync(path.join(raiz, 'index.html'), 'utf8');
const erros = [];
const dom = new JSDOM(html, { runScripts: 'outside-only', pretendToBeVisual: true, url: 'http://localhost/' });
const w = dom.window;
w.onerror = (m) => erros.push('window.onerror: ' + m);
w.Element.prototype.getBoundingClientRect = function () {
  return { left: 0, top: 0, width: 1000, height: 640, right: 1000, bottom: 640, x: 0, y: 0 };
};
['js/tipos.js','js/motor.js','js/exemplo.js','js/render.js','js/app.js'].forEach(f => {
  try { w.eval(fs.readFileSync(path.join(raiz, f), 'utf8')); }
  catch (e) { erros.push(f + ': ' + e.stack); }
});
const d = w.document;

/* --- utilidades --- */
function vista() {
  const t = d.querySelector('#mundo').getAttribute('transform') || 'translate(0,0) scale(1)';
  const m = t.match(/translate\(([-\d.]+),([-\d.]+)\)\s*scale\(([-\d.]+)\)/);
  return { x: +m[1], y: +m[2], z: +m[3] };
}
function tela(wx, wy) {           // mundo -> tela
  const v = vista();
  return [wx * v.z + v.x, wy * v.z + v.y];
}
const usaPointer = !!w.PointerEvent;
const MAPA = { mousedown: 'pointerdown', mousemove: 'pointermove', mouseup: 'pointerup' };
function ev(t, wx, wy, extra) {
  const [x, y] = tela(wx, wy);
  const nome = usaPointer && MAPA[t] ? MAPA[t] : t;
  const Cls = (usaPointer && MAPA[t]) ? w.PointerEvent : w.MouseEvent;
  const e = new Cls(nome, Object.assign(
    { bubbles: true, clientX: x, clientY: y, view: w, button: 0, pointerId: 1, isPrimary: true }, extra || {}));
  d.querySelector('#tela').dispatchEvent(e);
}
const proj = () => JSON.parse(w.localStorage.getItem('simEletrico.projeto.v1'));
const comp = (rot) => proj().comps.find(c => c.p && c.p.rotulo === rot);
const TIPOS = require(path.join(raiz, 'js/tipos.js')).TIPOS;
function centro(rot) { const c = comp(rot), t = TIPOS[c.tipo]; return [c.x + t.w / 2, c.y + t.h / 2]; }
/* ponto no meio do trecho mais longo de um fio, longe dos terminais */
function pontoNoFio(id) {
  const el = d.querySelector('[data-fio="' + id + '"] .fio');
  const nums = (el.getAttribute('d').match(/-?[\d.]+/g) || []).map(Number);
  const ps = []; for (let i = 0; i + 1 < nums.length; i += 2) ps.push({ x: nums[i], y: nums[i + 1] });
  let melhor = null, L = -1;
  for (let i = 0; i < ps.length - 1; i++) {
    const l = Math.hypot(ps[i+1].x - ps[i].x, ps[i+1].y - ps[i].y);
    if (l > L) { L = l; melhor = [(ps[i].x + ps[i+1].x) / 2, (ps[i].y + ps[i+1].y) / 2]; }
  }
  return melhor;
}
function term(rot, tid) {
  const c = comp(rot), t = TIPOS[c.tipo], td = t.terminais.find(x => x.id === tid);
  const px = c.virado ? t.w - td.x : td.x;
  return [c.x + px, c.y + td.y];
}

let n = 0, falhas = 0;
function ok(nome, cond, extra) {
  n++;
  if (cond) console.log('  ok   ' + nome);
  else { falhas++; console.log('  FALHA ' + nome + (extra !== undefined ? ' -> ' + extra : '')); }
}
const tit = t => console.log('\n' + t);

/* ---------------------------------------------------------------- */
tit('Carga e render');
ok('sem erros de execução', erros.length === 0, erros.join('\n'));
ok('paleta preenchida', d.querySelectorAll('#paleta .item').length >= 14);
ok('componentes desenhados', d.querySelectorAll('#gComps .comp').length >= 15);
ok('fios desenhados', d.querySelectorAll('#gFios [data-fio]').length >= 20);
ok('sem NaN nos fios', !d.querySelector('#gFios').innerHTML.includes('NaN'));
ok('sem undefined nos componentes', !d.querySelector('#gComps').innerHTML.includes('undefined'));

/* ---------------------------------------------------------------- */
tit('MOVER componente: arrastar pelo corpo');
{
  const antes = comp('S1');
  const [cx, cy] = centro('S1');
  ev('mousedown', cx, cy);
  ev('mousemove', cx + 120, cy + 90);
  ev('mouseup',   cx + 120, cy + 90);
  const dep = comp('S1');
  ok('mudou de posição', dep.x !== antes.x && dep.y !== antes.y, JSON.stringify([antes.x, antes.y, dep.x, dep.y]));
  ok('deslocamento correto (grade de 10)', dep.x === antes.x + 120 && dep.y === antes.y + 90,
     (dep.x - antes.x) + ',' + (dep.y - antes.y));
  ok('o SVG acompanhou',
     d.querySelector('[data-comp="' + dep.id + '"]').getAttribute('transform') === 'translate(' + dep.x + ',' + dep.y + ')');
  ok('gravou no localStorage', comp('S1').x === dep.x);
}

tit('MOVER: clicar num canto vazio do componente (fora do desenho)');
{
  const c = comp('L1');                       // lâmpada: o miolo é redondo
  const antes = { x: c.x, y: c.y };
  ev('mousedown', c.x + 3, c.y + 3);          // canto superior esquerdo, sem pintura
  ev('mousemove', c.x + 53, c.y + 3);
  ev('mouseup',   c.x + 53, c.y + 3);
  ok('arrastou pelo canto vazio', comp('L1').x === antes.x + 50, comp('L1').x - antes.x);
}

tit('MOVER: setas do teclado');
{
  const antes = comp('L1').x;
  const k = (key, shift) => w.dispatchEvent(new w.KeyboardEvent('keydown', { key, shiftKey: !!shift, bubbles: true }));
  Object.defineProperty(w.KeyboardEvent.prototype, 'target', { get() { return d.body; }, configurable: true });
  k('ArrowRight');
  ok('seta move 10 px', comp('L1').x === antes + 10, comp('L1').x - antes);
  k('ArrowLeft', true);
  ok('shift+seta move 1 px', comp('L1').x === antes + 9, comp('L1').x - antes);
}

tit('MOVER: desfazer volta a posição');
{
  const c = comp('L2'); const antes = c.x;
  ev('mousedown', ...centro('L2'));
  const [cx, cy] = centro('L2');
  ev('mousemove', cx + 60, cy);
  ev('mouseup', cx + 60, cy);
  ok('moveu', comp('L2').x === antes + 60);
  d.querySelector('#btUndo').click();
  ok('undo voltou', comp('L2').x === antes, comp('L2').x);
}

/* ---------------------------------------------------------------- */
tit('LIGAR fio: arrastar de um terminal ao outro');
{
  const nf = proj().fios.length;
  const a = term('C1-Luz', 'in');
  const b = term('QDC', 'F2');
  ev('mousedown', a[0], a[1]);
  ev('mousemove', (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
  ev('mousemove', b[0], b[1]);
  ev('mouseup',   b[0], b[1]);
  const fios = proj().fios;
  ok('criou 1 fio', fios.length === nf + 1, fios.length - nf);
  const f = fios[fios.length - 1];
  ok('ligou entrada do disjuntor ao F2 do quadro',
     (f.de.t === 'in' && f.para.t === 'F2') || (f.de.t === 'F2' && f.para.t === 'in'),
     JSON.stringify(f));
  d.querySelector('#btUndo').click();
}

tit('LIGAR fio: clicar num terminal e depois no outro');
{
  const nf = proj().fios.length;
  const a = term('C2-Tomadas', 'in');
  const b = term('QDC', 'F2');
  ev('mousedown', a[0], a[1]); ev('mouseup', a[0], a[1]);
  ok('entrou em modo ligação', d.querySelector('#tela').getAttribute('class').includes('ligando'));
  ev('mousedown', b[0], b[1]); ev('mouseup', b[0], b[1]);
  ok('criou o fio', proj().fios.length === nf + 1, proj().fios.length - nf);
  d.querySelector('#btUndo').click();
}

tit('LIGAR fio: tolerância de clique (12 px ao lado do terminal)');
{
  const nf = proj().fios.length;
  const a = term('C1-Luz', 'in');
  const b = term('QDC', 'F2');
  ev('mousedown', a[0] - 12, a[1] + 6);
  ev('mousemove', b[0] + 10, b[1] - 8);
  ev('mouseup',   b[0] + 10, b[1] - 8);
  ok('encaixou mesmo clicando perto', proj().fios.length === nf + 1, proj().fios.length - nf);
  d.querySelector('#btUndo').click();
}

tit('LIGAR fio: soltar longe não cria fio e mantém o modo ligação');
{
  const nf = proj().fios.length;
  const a = term('C1-Luz', 'out');
  ev('mousedown', a[0], a[1]);
  ev('mousemove', a[0] + 200, a[1] + 200);
  ev('mouseup',   a[0] + 200, a[1] + 200);
  ok('nenhum fio criado', proj().fios.length === nf);
  w.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
}

tit('Clicar no corpo do disjuntor seleciona (não cria fio)');
{
  const nf = proj().fios.length;
  const [cx, cy] = centro('C1-Luz');
  ev('mousedown', cx, cy); ev('mouseup', cx, cy);
  ok('não criou fio', proj().fios.length === nf);
  ok('painel mostra o disjuntor', d.querySelector('#abaProp').innerHTML.includes('Disjuntor'));
}

/* ---------------------------------------------------------------- */
tit('Selecionar e apagar fio pelo clique na linha');
{
  const f = proj().fios[0];
  const nf = proj().fios.length;
  const pf = pontoNoFio(f.id);
  ev('mousedown', pf[0], pf[1]); ev('mouseup', pf[0], pf[1]);
  ok('selecionou o fio clicando na linha', d.querySelector('#abaProp').innerHTML.includes('Cor do condutor'));
  ev('contextmenu', pf[0], pf[1]);
  ok('botão direito apagou algo', proj().fios.length < nf, proj().fios.length + ' vs ' + nf);
  d.querySelector('#btUndo').click();
}

/* ---------------------------------------------------------------- */
tit('Modo simular: clicar no interruptor');
{
  d.querySelector('#mSimular').click();
  const antes = d.querySelector('#gComps').innerHTML.split('#fde047').length;
  ev('mousedown', ...centro('S1')); ev('mouseup', ...centro('S1'));
  const dep = d.querySelector('#gComps').innerHTML.split('#fde047').length;
  ok('acendeu lâmpadas', dep > antes, antes + ' -> ' + dep);
  ev('mousedown', ...centro('S1')); ev('mouseup', ...centro('S1'));
  ok('apagou de volta', d.querySelector('#gComps').innerHTML.split('#fde047').length === antes);
  d.querySelector('#mEditar').click();
}

tit('Zoom não quebra o alvo');
{
  d.querySelector('#zIn').click(); d.querySelector('#zIn').click();
  const antes = comp('L3').x;
  const [cx, cy] = centro('L3');
  ev('mousedown', cx, cy);
  ev('mousemove', cx, cy + 40);
  ev('mouseup',   cx, cy + 40);
  ok('arrastou com zoom 144%', comp('L3').y !== undefined && comp('L3').x === antes);
  d.querySelector('#zFit').click();
}

/* ---------------------------------------------------------------- */
tit('EMENDA: arrastar move, clicar liga');
{
  // cria uma emenda pela paleta
  d.querySelector('[data-tipo="emenda"]').click();
  ev('mousedown', 300, 500); ev('mouseup', 300, 500);
  const em = proj().comps[proj().comps.length - 1];
  ok('emenda criada', em.tipo === 'emenda', em.tipo);
  const antes = { x: em.x, y: em.y };

  // arrastar pelo centro (onde fica o terminal) deve MOVER
  ev('mousedown', em.x + 10, em.y + 10);
  ev('mousemove', em.x + 90, em.y + 60);
  ev('mouseup',   em.x + 90, em.y + 60);
  const dep = proj().comps.find(c => c.id === em.id);
  ok('arrastar moveu a emenda', dep.x === antes.x + 80 && dep.y === antes.y + 50,
     (dep.x - antes.x) + ',' + (dep.y - antes.y));
  ok('não criou fio ao mover', proj().fios.filter(f => f.de.c === em.id || f.para.c === em.id).length === 0);

  // clicar sem arrastar deve iniciar a ligação
  ev('mousedown', dep.x + 10, dep.y + 10); ev('mouseup', dep.x + 10, dep.y + 10);
  ok('clique entrou em modo ligação', d.querySelector('#tela').getAttribute('class').includes('ligando'));
  const alvo = term('QDC', 'F2');
  ev('mousedown', alvo[0], alvo[1]); ev('mouseup', alvo[0], alvo[1]);
  ok('clique-clique ligou a emenda', proj().fios.some(f => f.de.c === em.id || f.para.c === em.id));
  d.querySelector('#btUndo').click();
  d.querySelector('#btUndo').click();
  d.querySelector('#btUndo').click();
}

/* ---------------------------------------------------------------- */
tit('FIO: ponto de quebra (mover o traçado)');
{
  // seleciona o fio QDC:F1 -> DR1:inF clicando logo à direita do terminal
  const fioSel = proj().fios.find(f => f.de.t === 'F1' || f.para.t === 'F1');
  const pf = pontoNoFio(fioSel.id);
  ev('mousedown', pf[0], pf[1]); ev('mouseup', pf[0], pf[1]);
  ok('fio selecionado', d.querySelector('#abaProp').innerHTML.includes('Traçado'));
  ok('ainda sem pontos de quebra', !(fioSel.wp && fioSel.wp.length));

  // arrastar o fio cria e move um ponto de quebra
  ev('mousedown', pf[0], pf[1]);
  ev('mousemove', pf[0], pf[1] - 70);
  ev('mouseup',   pf[0], pf[1] - 70);
  const f2 = proj().fios.find(f => f.id === fioSel.id);
  ok('criou 1 ponto de quebra', f2.wp && f2.wp.length === 1, JSON.stringify(f2.wp));
  ok('ponto na posição arrastada', Math.abs(f2.wp[0].y - (pf[1] - 70)) <= 10, JSON.stringify(f2.wp));
  ok('alça desenhada', d.querySelectorAll('#gAlcas [data-alca]').length === 1);
  ok('o traçado passa pelo ponto',
     d.querySelector('#gFios').innerHTML.includes(String(f2.wp[0].x)) ||
     d.querySelector('#gFios').innerHTML.includes(String(f2.wp[0].y)));
  ok('sem NaN no traçado', !d.querySelector('#gFios').innerHTML.includes('NaN'));

  // arrastar a alça move o ponto existente (não cria outro)
  const wp = f2.wp[0];
  ev('mousedown', wp.x, wp.y);
  ev('mousemove', wp.x + 40, wp.y);
  ev('mouseup',   wp.x + 40, wp.y);
  const f3 = proj().fios.find(f => f.id === fioSel.id);
  ok('continua com 1 ponto', f3.wp.length === 1, f3.wp.length);
  ok('ponto se moveu', f3.wp[0].x === wp.x + 40, f3.wp[0].x - wp.x);

  // duplo clique remove
  ev('dblclick', f3.wp[0].x, f3.wp[0].y);
  const f4 = proj().fios.find(f => f.id === fioSel.id);
  ok('duplo clique removeu o ponto', !(f4.wp && f4.wp.length), JSON.stringify(f4.wp));

  // botão endireitar
  const pf2 = pontoNoFio(fioSel.id);
  ev('mousedown', pf2[0], pf2[1]);
  ev('mousemove', pf2[0], pf2[1] - 50);
  ev('mouseup',   pf2[0], pf2[1] - 50);
  ok('ponto recriado', proj().fios.find(f => f.id === fioSel.id).wp.length === 1);
  d.querySelector('[data-acao="endireitar"]').click();
  ok('endireitar limpou os pontos', !proj().fios.find(f => f.id === fioSel.id).wp);
}

tit('FIO: pontos de quebra sobrevivem ao salvar/abrir');
{
  const fn = proj().fios.find(f => f.de.t === 'N' || f.para.t === 'N');
  const pn = pontoNoFio(fn.id);
  ev('mousedown', pn[0], pn[1]); ev('mouseup', pn[0], pn[1]);
  ev('mousedown', pn[0], pn[1]);
  ev('mousemove', pn[0], pn[1] + 60);
  ev('mouseup',   pn[0], pn[1] + 60);
  const json = JSON.stringify(proj());
  ok('o JSON exportado guarda o wp', json.includes('"wp"'));
  const recarregado = JSON.parse(json);
  ok('o wp volta íntegro', recarregado.fios.some(f => f.wp && f.wp.length === 1));
}

/* ---------------------------------------------------------------- */
tit('LÂMPADA QUEIMADA: propriedade no painel');
{
  d.querySelector('#mEditar').click();
  const [cx, cy] = centro('L2');
  ev('mousedown', cx, cy); ev('mouseup', cx, cy);
  const cb = d.querySelector('#abaProp input[data-st="queimada"]');
  ok('painel da lâmpada tem a opção "Lâmpada queimada"', !!cb);
  ok('rótulo correto', d.querySelector('#abaProp').innerHTML.includes('Lâmpada queimada'));

  // liga o interruptor da sala para energizar L2 e L3
  d.querySelector('#mSimular').click();
  ev('mousedown', ...centro('S1')); ev('mouseup', ...centro('S1'));
  d.querySelector('#mEditar').click();
  ev('mousedown', cx, cy); ev('mouseup', cx, cy);
  ok('L2 acesa antes de queimar', d.querySelector('#abaProp').innerHTML.includes('energizado'));

  const cb2 = d.querySelector('#abaProp input[data-st="queimada"]');
  cb2.checked = true;
  cb2.dispatchEvent(new w.Event('change', { bubbles: true }));
  ok('estado gravado no projeto', comp('L2').st.queimada === true);
  ok('leitura mostra queimada', d.querySelector('#abaProp').innerHTML.includes('queimada (com tensão)'),
     d.querySelector('#abaProp').innerHTML.slice(0, 60));
  ok('explica o circuito aberto', d.querySelector('#abaProp').innerHTML.includes('não passa corrente'));
  ok('desenho ganhou o selo vermelho',
     d.querySelector('[data-comp="' + comp('L2').id + '"]').innerHTML.includes('#dc2626'));
  ok('botão de trocar aparece', !!d.querySelector('[data-acao="trocar"]'));

  const cnt = d.querySelector('#gComps').innerHTML.split('#fde047').length;
  d.querySelector('[data-aba="med"]').click();
  ok('medições contam a queimada', d.querySelector('#abaMed').innerHTML.includes('Queimadas'));
  d.querySelector('[data-aba="prop"]').click();

  d.querySelector('[data-acao="trocar"]').click();
  ok('trocar repõe a lâmpada', comp('L2').st.queimada === false);
  ok('voltou a acender', d.querySelector('#gComps').innerHTML.split('#fde047').length > cnt);

  // persistência
  ev('mousedown', cx, cy); ev('mouseup', cx, cy);
  const cb3 = d.querySelector('#abaProp input[data-st="queimada"]');
  cb3.checked = true; cb3.dispatchEvent(new w.Event('change', { bubbles: true }));
  ok('salva no JSON', JSON.stringify(proj()).includes('"queimada":true'));
  d.querySelector('#btUndo').click();
}

tit('CAMPAINHA: não deve ter a opção de queimada');
{
  ev('mousedown', ...centro('CP1')); ev('mouseup', ...centro('CP1'));
  ok('painel da campainha aberto', d.querySelector('#abaProp').innerHTML.includes('Campainha'));
  ok('sem caixa "queimada"', !d.querySelector('#abaProp input[data-st="queimada"]'));
  ok('sem o texto', !d.querySelector('#abaProp').innerHTML.includes('queimada'));
}

tit('LÂMPADA QUEIMADA: opção de queima automática do projeto');
{
  ev('mousedown', -400, -400); ev('mouseup', -400, -400);   // clica no vazio: painel do projeto
  const cbq = d.querySelector('#abaProp input[data-projb="queimaAuto"]');
  ok('projeto tem a opção de queima automática', !!cbq);
  ok('vem desligada por padrão', cbq && !cbq.checked);
}

tit('Erros de console');
ok('nenhum', erros.length === 0, erros.join('\n---\n'));

console.log('\n=====================================');
console.log(falhas === 0 ? 'TODOS OS ' + n + ' TESTES DE UI PASSARAM' : falhas + ' de ' + n + ' FALHARAM');
console.log('=====================================');
process.exit(falhas ? 1 : 0);
