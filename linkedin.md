# Rascunho para o LinkedIn

> Escolha uma das versões, ajuste o que não soar como você e apague este arquivo antes
> de publicar (ou deixe — não atrapalha em nada).
>
> **Antes de postar:** rode a URL no [Post Inspector](https://www.linkedin.com/post-inspector/)
> para o LinkedIn ler as meta tags e montar o card com a imagem.
>
> **Como postar:** cole o texto, e o link na primeira linha do primeiro comentário
> (o LinkedIn entrega menos posts com link no corpo). Se preferir o link no post mesmo,
> deixe-o no final.

---

## Versão 1 — a história (recomendada)

Fui documentar a elétrica de casa e percebi que "documentar" tinha virado uma pasta de fotos
de caixa de passagem no celular.

Então construí a ferramenta que eu queria ter: um simulador elétrico residencial que roda no
navegador.

Você arrasta fase, neutro, terra e retorno a partir de um quadro de distribuição, monta
interruptores paralelos e intermediários, e passa para o modo simulação. As lâmpadas acendem,
cada carga mostra tensão e corrente — e o disjuntor desarma de verdade se você fizer besteira.

O que ele simula:
• Curto-circuito fase-neutro, fase-fase e fase-terra, desarmando a proteção certa
• Sobrecarga, somando as correntes de cada circuito
• DR atuando por falta à terra e pelo erro clássico do neutro que não retorna por ele
• Lâmpada de 127 V ligada entre fases — que avisa, ou queima, se você quiser
• Equilíbrio de corrente entre as duas fases

A parte que mais gostei de resolver foi o motor. Não é um SPICE: é uma análise de nós com
union-find. Cada terminal é um elemento, fios e contatos fechados unem os conjuntos, e os
barramentos do quadro injetam os potenciais. Um nó que recebe dois potenciais diferentes é
curto-circuito. A corrente de cada disjuntor sai de um truque simples — abrir o disjuntor e
somar as cargas que apagaram.

Tudo em HTML, SVG e JavaScript puro. Sem framework, sem build, sem servidor: o arquivo aberto
com dois cliques funciona offline. 134 testes automatizados cobrindo three-way, intermediário,
curto, sobrecarga e DR.

É didático, não substitui projeto assinado por profissional habilitado nem a NBR 5410 — mas
resolve muito bem a pergunta "se eu inverter esse retorno, o que acontece?" sem precisar
desligar o disjuntor de verdade.

Aberto e MIT. Link nos comentários. 👇

#Eletrica #JavaScript #OpenSource #SVG #DesenvolvimentoWeb #NBR5410

---

## Versão 2 — curta e direta

Construí um simulador elétrico residencial que roda inteiro no navegador.

Arraste fase, neutro e retorno de um quadro de distribuição, monte three-way e intermediário,
e veja o circuito funcionar: lâmpada acendendo, corrente por disjuntor, curto-circuito
desarmando a proteção certa e DR atuando por falta à terra.

Por baixo, o motor é uma análise de nós com union-find — não é SPICE, mas dá conta de
instalação residencial e responde instantaneamente. HTML, SVG e JavaScript puro: sem
framework, sem build, funciona offline. 134 testes.

Fiz para documentar a elétrica da minha casa e parar de depender de foto de caixa de
passagem. Ficou útil o bastante para abrir. MIT.

#JavaScript #OpenSource #Eletrica #SVG

---

## Versão 3 — foco técnico (bom para dev)

Um problema divertido: como simular uma instalação elétrica sem escrever um SPICE?

Resposta que usei — análise de nós com **union-find**:

1. Cada terminal de componente vira um elemento do conjunto disjunto.
2. Fios e contatos fechados (disjuntor armado, interruptor ligado, posição do intermediário)
   unem os conjuntos.
3. Os barramentos do quadro injetam os potenciais F1, F2, N e T nos seus nós.
4. Nó com dois potenciais diferentes = curto-circuito. Com um só = energizado. Com nenhum = morto.
5. Cargas não propagam potencial: são avaliadas pela diferença entre os nós dos dois terminais.
   F–N dá 127 V, F1–F2 dá 220 V.

A corrente de cada proteção sai de graça: abre o disjuntor, resolve de novo, soma as cargas
que perderam energia. O mesmo truque descobre qual disjuntor interrompe uma falta — e permite
desarmar o de menor corrente nominal, como na vida real.

Detalhe que quase me pegou: colorir o condutor de retorno. Com o interruptor fechado, o
retorno e a fase são o mesmo nó, então a cor "certa" ficava vermelha. Resolvi com uma segunda
resolução, estrutural, em que todos os comandos estão abertos — a cor vem de como está
instalado, não de como está no momento.

Resultado: simulador elétrico residencial em HTML + SVG + JS puro, sem dependências, 134 testes.
MIT, link nos comentários.

#JavaScript #Algoritmos #OpenSource #SVG #UnionFind

---

## Ideias de material visual

O card do link já mostra o diagrama, mas post com mídia própria costuma render mais:

- **GIF (melhor opção):** grave 8 a 12 segundos alternando os três pontos de comando do
  corredor — clicar no paralelo, depois no intermediário, e a lâmpada respondendo. É o que
  explica o projeto mais rápido.
- **Carrossel de 3 imagens:** (1) o diagrama montado, (2) o curto-circuito com o disjuntor
  desarmado e a mensagem em vermelho, (3) a aba Relatório com os circuitos por ambiente.
- Use o botão **🖼 PNG** do simulador para exportar cada quadro em boa resolução.
