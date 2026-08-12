<div align="center">

# ⚡ Simulador Elétrico Residencial

**Documente e simule a instalação elétrica da sua casa — direto no navegador.**

[![Ver ao vivo](https://img.shields.io/badge/▶_Abrir_o_simulador-0ea5e9?style=for-the-badge)](https://devmvrborges.github.io/eletric-simulator/)
[![Licença MIT](https://img.shields.io/badge/licença-MIT-16a34a?style=flat-square)](LICENSE)
![Sem dependências](https://img.shields.io/badge/dependências-nenhuma-64748b?style=flat-square)
![Testes](https://img.shields.io/badge/testes-134_passando-22c55e?style=flat-square)

[**▶ Abrir o simulador**](https://devmvrborges.github.io/eletric-simulator/)

![Diagrama elétrico residencial montado no simulador](preview.png)

</div>

---

## O que é

Um sandbox para desenhar a elétrica de uma residência e **ver o circuito funcionar**.
Você arrasta fase, neutro, terra e retorno a partir de um quadro de distribuição, monta
interruptores paralelos (*three-way*) e intermediários (*four-way*), e passa para o modo
simulação: as lâmpadas acendem, cada carga mostra tensão e corrente, e o disjuntor
desarma de verdade num curto-circuito.

Padrão brasileiro bifásico: **F1 e F2 a 127 V** em relação ao neutro, **220 V entre fases**.

Feito em HTML, SVG e JavaScript puro — **sem framework, sem build, sem servidor**.
O arquivo `index.html` aberto com dois cliques já funciona, inclusive offline.

## Por que existe

Documentar a elétrica de uma casa costuma acabar em foto de caixa de passagem no celular.
Aqui o diagrama fica versionável (JSON), visual e — o mais útil — **executável**: dá para
testar "se eu inverter esse retorno, o que acontece?" sem desligar o disjuntor de verdade.

---

## O que dá para fazer

**Montar**

| | |
|---|---|
| **Alimentação** | Quadro de distribuição com barramentos F1, F2, neutro e terra |
| **Proteção** | Disjuntor 1P e 2P (6 a 100 A, curvas B/C/D) e DR (30/100/300 mA) |
| **Comando** | Interruptor simples, paralelo (*three-way*), intermediário (*four-way*), botão de campainha e sensor de presença |
| **Cargas** | Lâmpada, tomada 127 V, tomada 220 V e campainha, cada uma com potência e ambiente |
| **Auxiliar** | Emenda / caixa de passagem e anotações no diagrama |

**Simular**

- Curto-circuito fase-neutro, fase-fase e fase-terra → desarma a proteção de menor corrente
  nominal que interrompe a falta.
- Sobrecarga: soma as correntes de cada circuito e desarma acima de ~1,13 × In.
- DR atuando por falta à terra **e** pelo erro clássico de o neutro não retornar por ele.
- Sobretensão: avisa (ou queima, se você quiser) a lâmpada de 127 V ligada entre fases.
- Lâmpada queimada: vira circuito aberto, continua com tensão nos terminais e some da
  corrente do disjuntor.
- Equilíbrio entre F1 e F2, com a corrente de cada fase.

**Documentar**

- Identificação e ambiente por ponto; a aba **Relatório** monta a lista de circuitos por
  disjuntor e a potência instalada por cômodo.
- Salva sozinho no navegador; exporta e importa **JSON**; exporta o diagrama em **PNG**.

---

## Atalhos

| Ação | Como |
|---|---|
| Adicionar componente | Arraste da paleta, ou clique nele e clique no diagrama |
| Mover | Arraste o componente; setas ajustam 10 px (`Shift` = 1 px); `Alt` desliga a grade |
| Ligar um fio | Arraste de um terminal ao outro, ou clique num e depois no outro |
| Desviar um fio | Arraste o fio: nasce um ponto de quebra. Duplo clique nele remove |
| Espelhar componente | `H` — troca os lados dos terminais |
| Apagar | `Delete`, ou botão direito sobre o item |
| Desfazer / refazer | `Ctrl+Z` / `Ctrl+Y` |
| Alternar editar ↔ simular | `Espaço` |
| Zoom / mover a tela | Roda do mouse / arrastar o fundo |

A **emenda** tem regra própria, porque o terminal dela fica no centro: **arrastar move, clicar liga**.

---

## Cores dos condutores

Os fios se colorem sozinhos pela função que cada trecho exerce — o retorno continua amarelo
mesmo com o interruptor fechado, porque a cor vem de uma análise "como instalado", com os
comandos abertos.

| Cor | Função |
|---|---|
| 🔴 Vermelho | Fase 1 |
| ⚫ Preto | Fase 2 |
| 🔵 Azul | Neutro |
| 🟢 Verde | Terra |
| 🟡 Amarelo escuro | Retorno (depois do interruptor) |
| ⚪ Cinza | Sem tensão |
| 🟠 Laranja | Curto-circuito ou falta |

Dá para forçar uma cor específica em qualquer fio.

---

## Ligação típica de iluminação

```
QDC F1 ──▶ disjuntor ──▶ interruptor (C)
                         interruptor (R) ──▶ lâmpada (a)   ← condutor de retorno
                                             lâmpada (b) ──▶ QDC N
```

**Three-way (2 pontos):** disjuntor → `C` do paralelo 1; `1` e `2` de um paralelo aos `1` e `2`
do outro; `C` do paralelo 2 → lâmpada.

**3 ou mais pontos:** um ou mais **intermediários** entre os dois paralelos, ligando `A1/A2`
de um lado e `B1/B2` do outro.

---

## Como funciona por dentro

O motor não é um solver SPICE — é uma **análise de nós por conjuntos disjuntos** (*union-find*),
que é o suficiente para instalação residencial e roda instantaneamente:

1. Cada terminal vira um elemento; fios e contatos fechados (disjuntor armado, interruptor
   ligado, posição do intermediário) unem os conjuntos.
2. Os terminais do quadro injetam os potenciais `F1`, `F2`, `N` e `T` nos seus nós.
3. Um nó com **dois potenciais diferentes** é curto-circuito; um nó com um só potencial
   está energizado; sem nenhum, está morto.
4. As cargas não propagam potencial: são avaliadas pela diferença entre os nós dos seus dois
   terminais — `F–N` dá 127 V, `F1–F2` dá 220 V.
5. A corrente de cada proteção é medida abrindo-a e somando as cargas que perderam energia.
   O mesmo truque identifica qual disjuntor interrompe uma falta.

```
index.html              interface e estilos
js/tipos.js             biblioteca de componentes (dimensões, terminais, propriedades)
js/motor.js             motor de simulação (nós, potenciais, cargas, proteções)
js/render.js            desenho SVG de cada componente
js/exemplo.js           projeto de demonstração
js/app.js               interação, inspetor, relatório, persistência
testes/                 testes automatizados
```

## Testes

```bash
npm install        # só o jsdom, para os testes de interface
npm test
```

- `testes/motor.test.js` — 69 testes do motor: three-way, intermediário, curto-circuito,
  sobrecarga, DR, 220 V, lâmpada queimada.
- `testes/interface.test.js` — 65 testes de interação em jsdom: arrastar componentes,
  criar fios, pontos de quebra, painéis e persistência.

---

## Limites do modelo

É um simulador didático de topologia:

- as cargas são resistivas e independentes (potência corrigida por `P·(V/Vnom)²`);
- cargas em **série** não são calculadas corretamente — o modelo assume paralelo, que é
  como se faz numa residência;
- não há queda de tensão por bitola de cabo, fator de potência nem curva tempo-corrente
  real do disjuntor (o disparo é imediato);
- **não substitui projeto assinado por profissional habilitado nem a NBR 5410.**

---

## Licença

[MIT](LICENSE) © 2026 devmvrborges
