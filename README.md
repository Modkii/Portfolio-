# Portfólio

Site de portfólio em página única: Vite + TypeScript, sem framework de UI.
Só preto, branco e cinzas. A tinta do fundo é suminagashi feito de pontos,
100% procedural em WebGL2 (`src/ink`).

## Rodar

```powershell
npm install
npm run dev
```

Abra http://localhost:5173. Para gerar a versão final:

```powershell
npm run build
npm run preview
```

O build sai em `dist/`. A página de teste `/lab` e o painel de ajustes (tecla
H) existem só no dev server; não entram no build.

## Editar os textos

Tudo que aparece na página vem de um arquivo: [`src/content.ts`](src/content.ts).
Os dados do currículo já estão nele; o que ficou entre colchetes é espaço para preencher. Quebra de linha em título é `\n`
dentro da string. Nenhum texto fica fixo no HTML.

Seções, na ordem do arquivo: `meta` (título da aba e descrição), `nav`,
`hero`, `about`, `projects`, `photography`, `contact`.

## Trocar as fotos e imagens de projeto

1. Coloque os arquivos em `public/img/` (ex.: `public/img/foto-1.jpg`).
2. Em `src/content.ts`, no item correspondente, troque `src: null` por
   `src: '/img/foto-1.jpg'` e escreva o `alt`.

Qualquer proporção funciona: `ratio` ("3:2", "2:3", "1:1"...) define a caixa e
a imagem é recortada como `object-fit: cover`. Com `src: null` a página mostra
um bloco cinza com a proporção e a dimensão recomendada. As fotos da seção
04 e as imagens dos projetos ficam nas cores originais, surgem como pontos ao
entrar na tela e, ao rolar para cima, somem do mesmo jeito.

## Ajustar a tinta

Os valores padrão (densidade, tamanho do ponto, largura das faixas, anéis,
velocidade, sopro) estão em `DEFAULT_PARAMS` em [`src/ink/engine.ts`](src/ink/engine.ts).
No dev server, a tecla H abre o painel para testar ao vivo na própria página;
`/lab` mostra a tinta sozinha em tela cheia.

## Acessibilidade e movimento

Com `prefers-reduced-motion` a tinta vira um quadro parado, o scroll fica
nativo e os textos e fotos aparecem sem animação. Há link de pular para o
conteúdo, foco visível por teclado e contraste AA nos dois temas.

## Documentação

[`docs/brief.md`](docs/brief.md) tem o briefing, a leitura das referências
visuais e as decisões de cada fase.
