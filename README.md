# Portfólio

Site de portfólio em página única: Vite + TypeScript, sem framework de UI.
Só preto, branco e cinzas. A tinta do fundo é suminagashi feito de pontos,
100% procedural em WebGL2 (`src/ink`).

No ar em [modki.vercel.app](https://modki.vercel.app).

## Novidades desta versão: o ciberespaço

O portfólio ganhou uma segunda forma de ser visto: um espaço 3D de concreto e
ruído, inspirado no ciberespaço de Cyberpunk 2077, em que cada seção é um lugar.

- **Botão na abertura:** "Mergulhar no ciberespaço", ao lado do nome, com uma
  linha que explica o que ele é.
- **Conectar:** as letras e a tinta da página se soltam em pontos, giram até
  formar um anel, e o anel se abre na sala.
- **Desconectar:** o sinal falha, a sala volta a ser o anel, e ele solta os
  pontos em ondas que desenham de novo a tinta e as letras.
- **As salas:** Entrada, Salão (Sobre e Contato nos pilares), galeria de fotos
  em blocos de concreto e a ala de projetos, com um cenário para cada um:
  Cardex, Alerta Enchente, Lupa, Portão Zero e SampleView.
- **O mesmo conteúdo:** textos, fotos e links saem de `src/content.ts`, como no
  site. Repositórios, vídeos, currículo e contatos abrem de dentro da sala.
- **Som:** música de fundo baixa, ruído leve, um som calmo nas viagens, volume e mudo.
- **Desempenho:** quatro níveis de qualidade, escolhidos pela placa e ajustados
  sozinhos. O Three.js só é baixado por quem demonstra que vai entrar.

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
`hero`, `about`, `projects`, `photography`, `contact`. O botão do ciberespaço e
a descrição dele estão em `hero.dive`.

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

## O ciberespaço (`/deep-dive.html`)

É uma página à parte, para a principal seguir leve. O botão do site a abre numa
moldura de tela cheia, porque no celular o toque só libera o som na página em que
aconteceu (`src/host.ts`). O código está em `src/dive`:

| Arquivo | O que faz |
| --- | --- |
| `main.ts`, `start.ts` | porta de entrada (testa o WebGL 2) e a sala em si |
| `room.ts`, `gallery.ts`, `corridor.ts` | Entrada e Salão, galeria de fotos, ala de projetos |
| `cardex.ts`, `alerta.ts`, `lupa.ts`, `portao.ts`, `sample.ts` | a sala de cada projeto |
| `views.ts`, `rig.ts`, `look.ts` | pontos de parada, viagens da câmera e o olhar |
| `clear.ts` | apaga os traços que passariam na frente dos textos |
| `scene.ts`, `shaders.ts`, `post.ts` | desenho em barrinhas e acabamento da imagem |
| `quality.ts` | níveis de qualidade e ajuste automático |
| `sound.ts`, `volume.ts` | ruído, som das viagens, música e volume |
| `gate.ts` | conectar e desconectar, do lado da sala |

A passagem entre as duas páginas está em `src/crossing.ts` (o anel, igual dos
dois lados), `src/dive-door.ts` (lado do site) e `src/veil.ts` (o anel enquanto
a página nova é montada).

**Controles:** clique ou toque nos marcadores para andar, arraste para olhar em
volta, Tab e Enter pelo teclado, Esc para voltar.

**Para testar:** `?debug` mostra FPS e nível, `?q=0` a `?q=3` fixa o nível de
qualidade e `?cru` tira o acabamento da imagem.

**Música:** `public/dive/trilha.aac` é um trecho de *SUBSTATION*, em loop e bem
baixo. A gravação é de terceiros e os direitos são de quem a fez: ela está aqui
só como fundo deste portfólio, não para reuso. Para trocar, substitua o arquivo
e ajuste `MUSIC.span` em `src/dive/sound.ts` com a duração do loop. Sem o
arquivo, a sala toca só o ruído e o som das viagens.

## Acessibilidade e movimento

Com `prefers-reduced-motion` a tinta vira um quadro parado, o scroll fica
nativo e os textos e fotos aparecem sem animação. Há link de pular para o
conteúdo, foco visível por teclado e contraste AA nos dois temas.

No ciberespaço, movimento reduzido troca as viagens por um corte suave e o botão
vira um link comum, sem a animação dos pontos. Sem WebGL 2 aparece um aviso com
o caminho de volta ao site, que tem o mesmo conteúdo.

## Publicar (Vercel, gratuito)

O site é estático: o build gera `dist/` e a Vercel serve essa pasta com HTTPS,
refazendo o deploy a cada push.

1. Crie um repositório vazio no GitHub e envie o código:

   ```powershell
   git remote add origin https://github.com/SEU-USUARIO/portfolio.git
   git push -u origin main
   ```

2. Em [vercel.com](https://vercel.com), entre com a conta do GitHub, clique em
   "Add New Project" e importe o repositório. A Vercel detecta o Vite sozinha
   (build `npm run build`, saída `dist`); basta confirmar em "Deploy".
3. O site sai em `nome.vercel.app`. Domínio próprio, se um dia tiver, entra em
   Settings > Domains, sem custo na Vercel.

Netlify e Cloudflare Pages funcionam do mesmo jeito. O `package.json` pede
Node 22 ou mais novo, que é o que a Vercel usa por padrão.

## Documentação

[`docs/brief.md`](docs/brief.md) tem o briefing, a leitura das referências
visuais e as decisões de cada fase.
