# Publicar no GitHub Pages

O repositório **`devmvrborges/eletric-simulator`** já existe, público e vazio:
<https://github.com/devmvrborges/eletric-simulator>

Como o projeto é estático (HTML + SVG + JS, sem build), o Pages serve a pasta direto.
**Endereço final:**

```
https://devmvrborges.github.io/eletric-simulator/
```

---

## 1. Primeiro envio

Abra o terminal **dentro de `C:\github\eletric-simulator`** e rode:

```powershell
git init
git branch -M main
git add .
git commit -m "Simulador Elétrico Residencial"
git remote add origin https://github.com/devmvrborges/eletric-simulator.git
git push -u origin main
```

Ou simplesmente:

```powershell
.\publicar.bat "Simulador Elétrico Residencial"
```

O script faz tudo isso sozinho e, nas próximas vezes, só o commit e o push.

## 2. Ligar o GitHub Pages

Só precisa ser feito uma vez, depois que o código estiver lá:

1. Vá em **Settings → Pages** do repositório.
2. Em *Build and deployment → Source*, escolha **Deploy from a branch**.
3. Em *Branch*, escolha **main** e a pasta **/ (root)**. Salve.
4. Em 1 a 2 minutos o endereço acima responde.

## 3. Atualizações

```powershell
.\publicar.bat "o que mudou"
```

---

## Usar em outra máquina

```powershell
git clone https://github.com/devmvrborges/eletric-simulator.git
cd eletric-simulator
```

Abra o `index.html` com dois cliques. Não precisa instalar nada — o `npm install` só é
necessário para rodar os testes.

Os **diagramas** que você desenha ficam no localStorage do navegador, que é por máquina.
Para levar um projeto de um computador a outro use **⬇ JSON** e **⬆ Abrir**. Se quiser
versioná-los junto com o código, crie uma pasta `diagramas/` e guarde os `.json` lá.

---

## Card do LinkedIn

O `index.html` já traz as meta tags Open Graph apontando para `preview.png`, então o
LinkedIn monta o card com imagem, título e descrição sozinho.

1. **O card só funciona depois do Pages estar no ar** — o LinkedIn precisa acessar a URL.
2. O LinkedIn guarda o card em cache. Cole a URL no
   **[Post Inspector](https://www.linkedin.com/post-inspector/)** *antes* de criar o post,
   para forçar a primeira leitura.

---

## Se algo der errado

**`git push` pede usuário e senha**
O GitHub não aceita mais senha no push. Use o [GitHub CLI](https://cli.github.com)
(`gh auth login`) ou o Git Credential Manager, que abre o navegador para autenticar.

**A página dá 404 depois de ligar o Pages**
Confirme que o `index.html` está na **raiz** do repositório (e não dentro de uma subpasta),
e que a branch escolhida em Settings → Pages é a `main` com a pasta `/ (root)`.

**A página abre em branco**
Provavelmente a pasta `js/` não subiu. Rode `git ls-files js` — os cinco arquivos precisam
aparecer.

**Mudei algo e a página não atualiza**
O Pages leva ~1 minuto e o navegador guarda cache. Force com `Ctrl+F5`.
