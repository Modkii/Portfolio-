# Brief do portfólio

Este arquivo guarda o briefing original, o que foi extraído das imagens de
referência (que não estão no repositório) e o status de cada fase. Uma sessão
nova deve conseguir continuar o trabalho só com este documento e o código.

## Status das fases

| Fase | Entrega | Status |
| --- | --- | --- |
| 1 | Fundação: projeto, tokens, grid, content.ts, seções 00 a 05 no lugar | Aprovada em 01/12/2026, com um ajuste: títulos em JetBrains Mono |
| 2 | Motor de tinta em pontos (/lab) | Aprovada em 02/12/2026 com a gota contínua. Valores padrão depois da revisão: densidade 26, ponto 1,5 px, faixas 140 px, 1 anel (pedido: "só um anel que gere mais dots"), velocidade 1, sopro 1. O painel fica até a fase 7 |
| 3 | Hero e navegação | Aprovada em 02/12/2026 |
| 4 | Sobre e Projetos | Aprovada em 02/12/2026, com a tinta no site inteiro (ver ajustes) |
| 5 | Fotografia | Aprovada em 02/12/2026 (com a forma da tinta preservada) |
| 6 | Contato e coreografia de scroll | Aprovada em 02/12/2026 (com o indicador de rolar em todas as seções) |
| 7 | Acabamento | Concluída, aguardando aprovação |

## Conteúdo real: dados do currículo (02/12/2026)

Pedido: "agora vamos adicionar os dados. primeiro adicione os dados desse [CV em PDF]. Na parte de projetos os primeiros devem ser os flood-alert, portao zero e Lupa. adicione somente os dados mais importantes do cv".

O que entrou em `src/content.ts`, a partir do PDF do currículo:

- Nome (Gabriel Matias Simões; o CV escreve SIMOES em caixa alta e o acento foi assumido), título da aba e descrição para buscadores.
- Hero: frase de apresentação tirada do resumo profissional.
- Sobre: três blocos (formação na FIAP de 2024 a 2027 e os sistemas construídos; experiência prática com APIs, visão computacional e YOLO; fotografia urbana), stack com nove itens escolhidos da lista de competências e os fatos de formação, foco e idiomas.
- Projetos, nesta ordem: Alerta Enchente (flood-alert), PortãoZero, LUPA, SampleView. E-Race Verse e a experiência de oficina mecânica ficaram de fora por serem menos relevantes. O campo `year` do projeto virou `context` (etiqueta curta ao lado dos links: edital, cliente ou ano), porque o CV não traz anos e traz o contexto (Global Solution FIAP, Challenge FIAP com a ClickBus).
- Fotografia: só a linha de abertura (fotografia urbana autoral, Lightroom). As fotos continuam placeholders.
- Contato: e-mail, GitHub (Modkii) e LinkedIn. Telefone e CPF não entram no site.

Ainda entre colchetes, porque o CV não informa: disponibilidade, stack do LUPA (repositório adicionado depois: github.com/Modkii/LUPA; o SampleView ficou sem link de repositório, a pedido), Instagram, link do currículo em PDF (o PDF atual tem CPF e telefone; gerar uma versão sem esses dados antes de publicar), fotos, legendas e o link "Ver mais".

Verificação: tsc e build limpos, console sem erros, capturas em 1440 px das seções 01, 02, 03 e 05 pelo Playwright (`.playwright-mcp/dados-*.jpg`); a página aberta no Chrome do usuário e no painel do app recarregou pelo HMR do Vite.

Ajuste pedido em seguida: "inverta o Engenheiro de Software e o Gabriel Matias Simoes de local". Depois, "tambem adicionar fotografia de eventos" ao terceiro bloco do Sobre: o texto passou a "fotografia urbana autoral e fotografia de eventos"; a linha de abertura da seção 04 ficou como estava. O nome virou o título grande do hero ("Gabriel Matias" / "Simões", quebra por `\n` em `hero.name`) e "Engenheiro de Software" foi para a linha de assinatura, ao lado do 01. No markup e no CSS as classes passaram a `hero__title` (h1) e `hero__sub` (linha). Conferido em 1440 px (duas linhas, dentro da coluna) e 390 px (três linhas, sem estouro).

Ajustes seguintes (02/12/2026): "adicionar cidades, santos/SP e Sao Paulo/SP": "Santos e São Paulo, SP" no canto do hero (que passou a ficar em uma linha, sem o limite de 24ch), no fato "Base" e no rodapé. "ADICIONAR TELEFONE 13996002005": campos `phoneLabel` e `phone` no contato; o telefone aparece ao lado do e-mail, no mesmo estilo, com link `tel:` só com os dígitos; abaixo de 64em os dois empilham. Fotos ("agora vamos ver as fotografias... tambem retire o local e ano"): as seis fotos do usuário estão em `public/img/foto-1.jpg` a `foto-6.jpg` (1340 x 2010 px, 200 a 490 KB), todas em retrato; a proporção de cada espaço passou a 2:3 para mostrar a foto inteira, sem recorte, e as colunas da grade foram reequilibradas (6/4, 4/5 e 5/4 em vez de 7/4, 4/5 e 8/3). Os campos `place` e `year` saíram do tipo `Photo` e a legenda saiu do markup. Ordem (depois de "coloque a sexta foto no lugar da segunda" e "troque a primeira com a segunda"): fachada em Shinsekai, Osaka; beco com a placa Rocket; Shinjuku na chuva; aniversário de 100 anos; flor amarela; torii do Fushimi Inari. Os nomes dos arquivos não mudaram, só a ordem das entradas. "arrume os suminagashis da pagina Contato" (02/12/2026): o efeito de dissolver da fase 6 (a tinta se desfazendo em pontos soltos conforme o rodapé entra na tela) espalhava a gota do Contato e deixava só um arco fino da gota de cima; o efeito saiu de `src/site-ink.ts` (o motor ainda tem `setDissolve`, sem uso) e a tinta mantém a forma até o fim da página, como nas outras seções. A semeadura da corrente passou a mirar o miolo de cada seção (30% a 70% da altura) em vez da borda de cima, para a gota do Contato cair perto do e-mail e dos links, e não colada na divisa com a Fotografia. "quando saio da parte de fotografia ela volta a ser preta aos poucos, tambem faça com as imagens, da mesma forma que elas aparecem elas tambem somem" (02/12/2026): a revelação em pontos (`src/photo-reveal.ts`) ficou reversível. Uma foto aparece quando 35% dela entra na tela (pontos se formam em 0,9 s e cruzam para a foto em 0,9 s) e some quando cai abaixo desses 35% ao sair (a foto cruza para os pontos em 0,9 s e os pontos se apagam em 0,9 s); voltando, forma-se de novo. Mudança de direção no meio interrompe a animação em curso. Com movimento reduzido a foto aparece uma vez e fica. Ajuste seguinte ("elas so somem quando o branco da parte fotografia some, entao quando é scrolado para cima, tambem deixe elas minimamente mais rapidas ao aparecer"): a foto só some quando sai pela borda de baixo da tela (rolando para cima, junto com o claro que recua); saindo por cima, ao descer, ela fica. O aparecer passou de 0,9 s + 0,9 s para 0,7 s + 0,7 s; o sumir continua 0,9 s + 0,9 s (a duração do cruzamento vai por `--photo-fade`, definida pelo JS em cada sentido). Imagens dos projetos ("aplique esse mesmo efeito das imagens para as imagens dos projetos"): o quadro de revelação virou a classe genérica `.reveal-frame` (pontos em `.reveal-dots`), usada pelas fotos e pelas imagens dos projetos; os quatro logos vieram do cliente em WebP, copiados sem recompressão para `public/img/projeto-*.webp` (LUPA verde, Alerta Enchente azul, PortãoZero roxo, SampleView vermelho), todos em 16:10 como os espaços. Depois: a imagem do LUPA foi trocada por uma segunda versão (fundo verde-escuro com ondas), e Alerta Enchente e PortãoZero ganharam um link "Vídeo" (YouTube) ao lado do repositório, só com o rótulo, sem o endereço escrito. Instagram (instagram.com/modkii) na coluna Fotografia do Contato. Publicação ("de que forma eu consigo upar esse site... sem custo" / "Vercel"): o site é estático e vai para a Vercel pelo repositório no GitHub (ainda sem remoto quando isso foi escrito); nada muda no código, só `engines.node >= 22` no package.json e uma seção "Publicar" no README com os passos. Em seguida o cliente pediu "deixe as imagens nas cores originais, NAO TOQUE NAS IMAGENS EM QUESTAO DE QUALIDADE": o filtro `grayscale(1)` da fase 5 saiu do CSS e as fotos são a única cor do site, por decisão do cliente; os arquivos foram copiados sem recompressão (`cmp` confirma byte a byte). "diminua ainda mais a opacidade dos suminagashis atras dos textos, para melhor leitura": a opacidade da tinta dentro das caixas de texto (zonas quietas, `setQuietZones` em `src/site-ink.ts`) caiu de 35% para 18%, com a mesma borda suave de 24 px; o título do hero segue sem zona quieta, só com o contorno do texto. E "adicionar nesta parte fotografia de eventos" na abertura da seção 04: ficou "Fotografia urbana autoral e de eventos: composição, luz e narrativa visual, editada no Lightroom."

Carrossel de projetos ("inves de eles estarem um atras do outro quero fazer um Horizontal Carousel... um do lado direito, e um do lado esquerdo, os outros devem se formar com os pontos", 28/12/2026): a lista da seção 03 virou um carrossel circular (`src/carousel.ts`). O card do centro mostra imagem e texto; os dois vizinhos mostram só a imagem, em pontos, menores (scale 0,78); os outros esperam fora da vista. Ao trocar, a imagem que chega ao centro se resolve dos pontos, a que sai vira pontos e a que entra pela lateral se forma em pontos (0,7 s), com a mesma amostragem de `src/photo-reveal.ts`, que ganhou `createDotFrame` para o carrossel decidir o estado de cada quadro (`data-dots-manual` tira o quadro da revelação por rolagem). Na seção escura a densidade dos pontos segue o claro da imagem (antes seguia o escuro, pensado para pontos pretos sobre o papel), normalizada pelo trecho mais claro de cada imagem. Navegação: botões ← → com contador acima do palco, setas do teclado, arraste/swipe (touch-action: pan-y mantém a rolagem vertical) e clique no card lateral; os cards fora do centro ficam `inert`, e um aviso `aria-live` diz o projeto atual. Sem JS os cards ficam empilhados; com movimento reduzido as trocas são instantâneas e as imagens aparecem sem pontos. A tinta fica quieta atrás do palco inteiro (`data-island` no palco em vez de em cada card).

Ajuste do carrossel ("a remoção de deixar o projeto branco quando clicado ou mouse em cima", 28/12/2026): saiu a inversão de cores do card central no hover e no foco (`:hover` e `:focus-within` em `src/styles/sections.css`), junto com o filtro que escurecia os pontos do Cardex sobre o card claro. O card fica escuro o tempo todo; o foco por teclado continua visível pelo contorno de 1 px nos links.

## Direção adicional do cliente (02/12/2026): tinta no site inteiro

Depois da fase 3 o cliente pediu que o suminagashi valha para o site todo:
a página tem animações ao rolar para baixo e a tinta deve circular ao redor
dos blocos ("quadrados") onde ficam as informações escritas. Isso redefine
como as fases 4 a 6 serão feitas:

- **Um canvas só, fixo atrás da página inteira**, em vez de um canvas por
  seção. As partículas vivem em coordenadas do documento e o render desloca
  pelo scroll, então a tinta acompanha o conteúdo ao rolar.
- **Blocos como ilhas:** cada bloco de texto, card de projeto e foto vira um
  retângulo-obstáculo em coordenadas do documento. O campo de velocidade
  ganha um empurrão para fora perto das bordas (com deslizamento tangencial),
  então a tinta contorna os blocos em vez de passar por cima. As zonas
  quietas do render continuam como segurança de legibilidade.
- **Scroll move a tinta:** o deslocamento do scroll vira passos extras da
  simulação e um arrasto vertical, para rolar do topo ao fim parecer um
  movimento contínuo (critério da fase 6).
- **A "faixa horizontal de pontos" da fase 4** deixa de ser um componente à
  parte: é a própria tinta correndo entre os blocos, mais densa nos
  divisores.
- Gotas novas nascem perto de cada seção quando ela entra na tela.

Fases 5 (transição escuro/claro e fotos em pontos) e 7 (acabamento) seguem
como no briefing.

## Como rodar

```powershell
npm install
npm run dev
```

Abra http://localhost:5173. Os textos ficam em `src/content.ts`.

## Decisões tomadas na fase 1

- **Stack:** Vite 8 + TypeScript, sem framework de UI. O HTML é montado em
  `src/render.ts` a partir de `src/content.ts`; `index.html` só tem o esqueleto.
- **Fontes:** uma só família, JetBrains Mono (400 e 500), auto-hospedada via
  Fontsource, sem chamada ao Google Fonts. Os títulos usam a mesma fonte dos
  textos, por pedido do cliente na aprovação da fase 1 (a Instrument Serif
  itálica do briefing foi removida). `--font-display` aponta para
  `--font-mono`, então trocar a fonte dos títulos continua sendo uma linha.
- **Scroll (a instalar quando for usado, fase 3 em diante):** GSAP ScrollTrigger
  + Lenis. ScrollTrigger dá scrub e pin confiáveis para ligar o progresso do
  scroll à simulação; Lenis suaviza o scroll sem sequestrar o scroll nativo.
- **Tokens** (`src/styles/tokens.css`): `--black #0A0A0A`, `--paper #F2F0EA`,
  três cinzas (`#C9C7C1`, `#8C8A85`, `#5C5B57`) e duas cores de linha
  (`#2A2A28` no escuro, `#CFCCC4` no claro). O tema é trocado por seção com
  `data-theme="light"`, que redefine `--bg`, `--fg`, `--fg-2`, `--fg-3`, `--line`.
- **Escala tipográfica:** rótulos 11px mono caixa alta com tracking 0.08em;
  corpo 15px mono; frase do hero 18px mono caixa alta com recuo de 3ch na
  primeira linha (eco do parágrafo da referência); títulos de seção em
  `clamp(36px, 1rem + 4.5vw, 88px)`; cargo do hero em
  `clamp(44px, 0.5rem + 10.5vw, 176px)`. Display com line-height 0.95 e
  tracking -0.04em (mono em tamanho grande pede tracking mais fechado).
- **Grid:** 12 colunas, gutter `clamp(20px, 4vw, 72px)`, gap `clamp(16px, 1.5vw, 24px)`,
  largura máxima 1760px. Toda seção começa com uma linha de 1px de borda a borda.
  Cabeça de seção: número (col. 1–2) sobre o título (col. 1–8), lead alinhado à
  base do título nas colunas 9–12.
- **Sem:** border-radius, sombra, gradiente, cor. Foco por teclado é um
  contorno de 1px na cor do texto.
- **Modo claro:** a seção 04 Fotografia já renderiza no tema claro para validar
  os tokens dos dois modos. A transição animada é da fase 5.

## Decisões tomadas na fase 2 (motor de tinta)

Código em `src/ink/engine.ts` (classe `InkEngine`) e `src/ink/shaders.ts`.
Página de teste em `lab.html` + `src/lab.ts` (sai na fase 7).

- **Abordagem:** suminagashi lagrangiano em WebGL2. Cada ponto é uma partícula
  com rótulo "tinta" persistente, num buffer de GPU atualizado por transform
  feedback (pool de 2^18 partículas, ping-pong entre dois buffers; a CPU só
  manda uniforms). Sem imagem, vídeo ou SVG.
- **Gota:** deformação analítica do marbling (todo ponto a distância d do
  centro vai para sqrt(d² + r²)), aplicada em incrementos de r² enquanto o raio
  abre com ease-out. A gota deposita partículas no disco novo de cada frame
  (subdividido em 4 faixas para o perfil ficar liso); quem nasce primeiro
  termina na borda de fora, quem nasce por último fica no centro, como na
  tinta de verdade.
- **Gota contínua (ajuste pedido na revisão da fase 2):** `sequence(x, y)`
  é UMA expansão só, de 1 + 0,45 × anéis segundos, sem etapas. A contagem de
  partículas por frame segue uma tabela de densidade por raio final: em área
  (a = x²) os pares tinta/água se repetem `rings` vezes, a água fica no começo
  de cada par (o centro abre limpo) e cada faixa de tinta tem densidade
  parabólica, densa no miolo e rala nas bordas. O raio total cobre a área de
  todos os pares (R × sqrt(anéis / 0,67)). Um halo de 8% da primeira faixa cai
  logo fora da borda e, ao terminar, 3 a 6 "respingos" pequenos caem ao redor.
  `drop(x, y, R, ink)` continua existindo para uma gota de um anel só ou de
  água pura. Medido com velocidade zero: centro limpo até 96 px, três faixas
  com pico no meio, separadas por água, para raio 140 e 3 anéis.
- **Fluxo:** velocidade divergente-livre = rotacional de simplex noise 3D em
  duas escalas: grande (1/760 px, alongada 0,45x na horizontal, 18 px/s) e
  pequena (1/240 px, 4 px/s), com o tempo do ruído avançando 0,05/s. Por ser
  sem divergência e a gota preservar área, a densidade dos pontos não muda
  com o movimento: as faixas só esticam.
- **Sopro:** jato gaussiano à frente do ponteiro (sigma 70 px), força
  proporcional à velocidade do cursor (até 700 px/s), com abertura lateral;
  decai em 0,35 s quando o cursor para. Não é divergente-livre de propósito:
  comprime a tinta à frente, como uma pincelada.
- **Render:** gl.POINTS sólidos, tamanho `dotSize * dpr` (1,5 px por padrão),
  sem blend, blur ou glow; só vira círculo acima de 2,5 px de dispositivo.
  DPR limitado a 2. Pausa com IntersectionObserver e visibilitychange.
- **Painel do /lab:** densidade (pontos por 10 x 10 px no miolo, 18),
  tamanho do ponto (1,5 px), largura das faixas (raio da gota, 140 px),
  anéis por gota (3), velocidade (1x), sopro (1x), gotas automáticas,
  modo escuro/claro, nova gota, limpar, FPS e contagem. Clique solta uma
  gota, arrastar é o sopro, H esconde o painel.
- **Aquecimento:** o /lab abre com duas gotas e 6 s de simulação adiantada.

## Decisões tomadas na fase 3 (hero e navegação)

- **Nav fixa:** `position: fixed`, fundo sólido na cor do tema e linha de 1px
  embaixo; o body ganha `padding-top` da altura da nav e `scroll-padding-top`
  para as âncoras. A tinta corre numa "janela" abaixo da nav.
- **Hero:** `src/hero-ink.ts` cria o canvas (`.hero__ink`, aria-hidden) como
  primeiro filho da seção, atrás do grid. Uma gota abre a 66% da largura e
  42% da altura 400 ms depois da primeira pintura; gotas automáticas a cada
  8 a 16 s; o cursor é o sopro; clique no fundo do hero (não em texto ou
  link) solta outra gota. Mesmo motor e mesmos valores padrão do /lab.
- **Legibilidade do título:** `-webkit-text-stroke` de 0,028em na cor do fundo
  com `paint-order: stroke fill`, então só a metade de fora do contorno
  aparece (uns 2 px) e separa as letras dos pontos. O título não tem zona
  quieta de propósito: a tinta deve passar por trás dele.
- **Textos pequenos (cantos, assinatura, frase, indicador):** contorno de
  0,18em mais "zonas quietas" no render (`InkEngine.setQuietZones`): dentro
  do retângulo de cada texto, com 10 px de folga, só 30% dos pontos são
  desenhados, com borda suave de 28 px. A escolha usa a semente de cada
  partícula, então não pisca. Os retângulos são remedidos ao carregar as
  fontes e quando o hero muda de tamanho.
- **Grid do hero:** linha 1 cantos (local à esquerda, ano à direita), linha 2
  vazia que empurra o título para baixo, linha 3 título, linha 4 assinatura
  (01, nome, frase), linha 5 indicador de scroll (linha de 1px que cresce e
  encolhe, sem animação com prefers-reduced-motion) e disponibilidade à
  direita. No mobile a frase e a linha de baixo ganham linhas próprias.
- **Painel:** virou módulo (`src/ink/panel.ts`, `src/styles/panel.css`) usado
  pelo /lab e pela página principal, onde começa escondido e a tecla H mostra
  (sem botões de modo, porque o tema do hero é o da seção).
- **Ainda não:** scroll suave e GSAP (fase 6); a nav não muda de tema ao
  passar pela seção clara (fase 5).

## Decisões tomadas na fase 7 (Acabamento)

- **Celular e máquinas modestas** (`max-width: 47.9375em` ou até 4 núcleos):
  densidade a 55%, ponto 1,25 px, pool de 2^17 (contra 2^18), DPR até 1,5 e
  uma gota por seção na semeadura.
- **Simulação parada quando assentada:** se a água assentou (30 s sem gesto),
  não há scroll rápido, sopro, gota, faixa nem spawn pendente, o passo de
  transform feedback é pulado e só o render roda; o balanço é calculado no
  render. O custo em repouso é só desenhar os pontos.
- **prefers-reduced-motion:** a tinta é semeada e marmorizada uma vez
  (4 s de simulação) e depois `speed = 0`: sem fluxo, balanço, atraso de
  scroll nem sopro (os listeners de ponteiro nem são ligados). Lenis fica
  desligado, as máscaras de linha e a revelação em pontos não rodam, a linha
  do indicador de rolar fica parada. O espalhamento do claro e a dissolução
  do rodapé continuam, porque seguem a posição do scroll e não o tempo.
- **Fora da versão final:** `lab.html` só entra no `rollupOptions.input` no
  dev server; o painel é importado dinamicamente dentro de
  `import.meta.env.DEV`, então some do build.
- **Acessibilidade (auditoria WCAG 2.1 AA, ver seção abaixo):** link de
  pular para o conteúdo (`nav.skipLabel`, `main#conteudo`), alvos de toque
  com 24 px ou mais (padding nos links da nav, dos projetos, das fotos e do
  rodapé), e o cinza apagado sobre o claro passou de #8C8A85 (3,0:1) para
  #67655F (5,1:1): tema claro, nav invertida e projeto em hover.
- **README.md** com como rodar, onde editar os textos, como trocar as fotos,
  onde ajustar a tinta e o comportamento com movimento reduzido.

## Auditoria de acessibilidade (WCAG 2.1 AA, 02/12/2026)

Feita no DOM real com Playwright (medições de contraste, ordem de foco,
tamanhos de alvo, landmarks, títulos, nomes acessíveis) e revisão manual.

| # | Achado | Critério | Gravidade | Correção |
| --- | --- | --- | --- | --- |
| 1 | Sem link para pular a navegação | 2.4.1 | Maior | `.skip-link` antes da nav, visível só com foco; `main#conteudo` com tabindex -1 |
| 2 | Cinza apagado #8C8A85 sobre papel: 3,0:1 (número da seção, legendas, títulos de coluna no tema claro, nav invertida e projeto em hover) | 1.4.3 | Crítico | Token `--gray-50` #67655F (5,1:1) como `--fg-3` dos contextos claros |
| 3 | Links da nav com 15 px de altura; links de projeto, "ver mais", colunas do rodapé e e-mail abaixo de 24 px | 2.5.8 | Menor | Padding vertical: nav 0,6 rem; demais 0,3 a 0,35 rem |
| 4 | Animação infinita do indicador de rolar | 2.3.3 (AAA) | Menor | Já parada com prefers-reduced-motion; mantida como está |

Conferido e sem achado: títulos em ordem (h1, h2 por seção, h3 dentro);
landmarks header, nav (2, com aria-label), main e footer; toda imagem com
`alt` e placeholder com `role="img"` e nome; canvas da tinta e dos pontos
das fotos com `aria-hidden`; foco visível de 1 px em todo elemento
interativo, inclusive sobre o projeto invertido (`:focus-within`); contraste
do texto principal 17:1 (escuro) e 17:1 (claro), secundário 11,7:1 e 6,0:1,
apagado 5,7:1 e 5,1:1; `lang="pt-BR"` e título definidos; links externos com
`rel="noopener noreferrer"`; zoom a 200% equivale ao layout de 720 px, que
empilha sem cortar. Clicar no fundo para soltar uma gota e o sopro do cursor
são decorativos e não têm equivalente por teclado de propósito.

## Decisões tomadas na fase 6 (Contato e coreografia de scroll)

- **Contato/rodapé:** frase grande (display, colunas 1 a 9, com contorno),
  rótulo e e-mail em mono maior sublinhado (`mailto:`), quatro colunas de
  links com título em caixa alta e linha de 1px acima (duas colunas no
  celular), e a linha final com copyright e nota, separada por 1px. Tudo
  vem de `content.contact`; `linksLabel` entrou no content para o aria-label.
- **Tinta se desfazendo no rodapé (`InkEngine.setDissolve`):** a partir de
  140 px acima do rodapé cada ponto se afasta numa direção própria (pela
  semente), tanto mais quanto mais fundo e quanto mais o rodapé entrou na
  tela (força até 280 px, progresso ao quadrado). É só no render: rolar de
  volta recompõe a forma, coerente com a decisão de preservar a forma.
- **Scroll suave:** Lenis 1.3 (`src/scroll.ts`), lerp 0,09, no relógio do
  GSAP (`gsap.ticker`) com `ScrollTrigger.update` no evento de scroll, para o
  ScrollTrigger e a tinta verem o mesmo scroll. Âncoras com offset da nav.
  Com prefers-reduced-motion o scroll é nativo.
- **Scroll move a tinta:** o motor mede a velocidade do scroll (suavizada,
  0,12 s). (1) Atraso: no render a tinta fica até 80 px para trás na
  direção oposta ao scroll e alcança o conteúdo em 0,3 s, como água
  arrastada. (2) Rajada: rolar rápido acorda o fluxo até 35% da força (sem
  acumular depois que para), então a composição se mexe de leve ao passar de
  uma seção a outra, sem destruir a forma.
- **Nav sobre a seção clara:** quando o topo da seção clara passa por baixo
  da nav, ela ganha `nav--light` e inverte a paleta; sai ao passar o fim.
- **Indicador de rolar em todas as seções (pedido na revisão da fase 6):**
  o `scrollHint` do hero virou componente (`.scroll-hint`), um pouco maior
  (texto 12 px, linha de 3,5 rem), e aparece no fim de cada seção apontando
  para a próxima; no rodapé aponta para cima com `contact.topLabel`
  ("Voltar ao topo") e a linha animada ao contrário.

## Forma da tinta ao longo do tempo (revisão da fase 5, 02/12/2026)

O cliente notou que, depois de um tempo aberta, a tinta virava fios e pontos
espalhados. Causa: o fluxo de curl noise agia para sempre e, mesmo sendo
sem divergência, o cisalhamento acumulado sem limite estica qualquer faixa
até virar fio (mistura caótica). No suminagashi real a água fica parada
entre um gesto e outro: os anéis só se deformam quando alguém sopra ou passa
o estilete, e o padrão é capturado no papel como está. O motor passou a
fazer o mesmo:

- **Fluxo que assenta:** a amplitude do curl noise é multiplicada por
  exp(−(t − último gesto) / 6 s). Gota, faixa e sopro forte (força > 120)
  contam como gesto. Alguns segundos depois a água para e a forma fica.
  A escala pequena do ruído caiu de 4 para 2,5 px/s, porque é ela que
  mais fragmenta as faixas.
- **Balanço limitado no render:** cada ponto é desenhado em
  repouso + 18 px × ruído suave (escala 1/700 px, lento). Dá vida sem
  acumular deformação; o slider de velocidade em 0 zera o balanço também.
- O sopro do cursor continua deformando de verdade (é um gesto), então
  "pentear" muito a tinta ainda a desfaz, como na água.

## Decisões tomadas na fase 5 (Fotografia)

- **Transição escuro -> claro como tinta se espalhando:** a faixa clara
  deixou de ser um retângulo cheio. Nos shaders, `lightField` define o claro
  como um disco de borda orgânica (simplex noise, amplitude 90 px) que cresce
  a partir de um ponto da seção (62% da largura, 35% de uma tela abaixo do
  topo) e uma borda de baixo ondulada. O raio é dirigido pelo scroll em
  `site-ink.ts` (`updateSpread`): cresce com suavização enquanto os primeiros
  85% de uma tela da seção entram e depois só acompanha o scroll, então a
  parte visível está sempre coberta. O quad de fundo pinta o papel só dentro
  do campo, com uma faixa pontilhada de 26 px na borda (células de 2,5 px
  sorteadas), e os pontos da tinta ficam cinza claro só onde o claro já
  chegou: a tinta parece se espalhar e inverter a página.
- **Paleta por bloco:** dentro da seção clara, os blocos com `data-lit`
  (cabeça da seção, cada foto com legenda, "ver mais") usam a paleta escura
  até o disco alcançar o seu centro; aí ganham `is-lit` e trocam para a
  paleta clara. Sem blend de CSS, porque `difference` deixaria os pontos
  aparecerem como manchas dentro das letras.
- **Grade editorial:** 6 fotos em 12 colunas, assimétrica: 1 (3:2) nas colunas
  1 a 7; 2 (2:3) nas 9 a 12 descida; 3 (4:5) nas 2 a 5; 4 (1:1) nas 7 a 11
  descida; 5 (16:9) nas 1 a 8; 6 (3:2) nas 10 a 12 alinhada embaixo. Legenda
  mono por foto ("local, ano"), filtro grayscale nas imagens, link "Ver mais"
  à direita. No celular, 1, 2, 5 e 6 ocupam a largura e 3 e 4 dividem a linha.
  Sem `src` o bloco cinza com proporção e dimensão continua valendo.
- **Revelação por pontos (`src/photo-reveal.ts`):** ao entrar na tela (20%
  visível), cada quadro amostra a luminância da imagem em células de 3 px,
  recortando como `object-fit: cover`, e sorteia um ponto por célula com
  probabilidade (1 − luminância)^1,4; os pontos aparecem em ordem aleatória
  em 0,9 s num canvas 2D sobre o quadro e então a foto real (ou o bloco
  cinza) surge em 0,9 s enquanto os pontos somem. Sem imagem os pontos são
  uniformes. Imagem de outra origem sem CORS cai nos pontos uniformes. Com
  prefers-reduced-motion a foto aparece direto. Testado com um SVG
  temporário em 3:2 e 2:3 (não fica no repositório).

## Decisões tomadas na fase 4 (Sobre, Projetos e tinta no site inteiro)

- **Canvas único:** `src/site-ink.ts` cria `.site-ink` (fixo, z-index 0) como
  primeiro filho do body; `main` e `footer` ficam acima com fundo
  transparente. As partículas vivem em px do documento; `setScroll` passa o
  scroll ao render (`u_offset`) e o ponteiro é convertido para coordenadas
  do documento. O canvas do hero e `src/hero-ink.ts` foram removidos.
  Pool de 2^19 partículas na página principal (2^18 no /lab).
- **Ilhas (`data-island`):** `InkEngine.setIslands` manda até 24 retângulos ao
  shader de atualização. Perto de um bloco (margem 36 px) a velocidade perde
  a componente que entra nele e escorrega pela borda; dentro, um empurrão de
  50 px/s expulsa pela borda mais próxima. No render só 15% dos pontos
  aparecem dentro da ilha (borda suave de 24 px). Ilhas: lead de cada seção,
  os três blocos do Sobre (textos, stack, dados), e em cada projeto o texto e
  a imagem separadamente, para a tinta correr pelos canais entre as linhas e
  pela coluna dos números. Zonas quietas (`data-quiet`, 30%): textos pequenos
  do hero e os números. Os retângulos são medidos ao carregar as fontes e por
  ResizeObserver no body.
- **Faixas de pontos (`InkEngine.band`):** elipse de pontos que surge em
  1,2 s sem deformar a tinta ao redor. Quando a linha de cima de uma seção
  entra na tela (IntersectionObserver, uma vez por seção) nascem duas faixas
  nela (meia largura 30% e 18% da tela) e uma gota dentro da seção.
- **Máscara de linha (`src/reveal.ts`):** GSAP 3.15 com SplitText (grátis
  desde o 3.13) e ScrollTrigger. Todo `data-reveal` é dividido em linhas com
  `mask: 'lines'` e `autoSplit`; as linhas sobem de 110% com `power3.out`,
  1,1 s, stagger 0,07 s, uma vez, a partir de 88% da tela. Dentro de
  `gsap.matchMedia('(prefers-reduced-motion: no-preference)')`: com movimento
  reduzido o texto só aparece. Títulos com line-height 1,05 para a máscara
  não cortar descendentes.
- **Hover de projeto:** `.project:hover` e `:focus-within` redefinem os tokens
  do tema (fundo, texto, linha, bloco) para o tema oposto e pintam o fundo,
  então tudo dentro inverte, inclusive o bloco da imagem. Na seção clara a
  regra inverte para o escuro.
- **Layout do Sobre:** textos nas colunas 1 a 6 (primeiro bloco maior), stack
  nas 8 a 9 (lista com linhas de 1px), dados nas 10 a 12 (dl com linhas).
- **Layout dos Projetos:** lista numerada com linha de 1px entre itens;
  número na coluna 1, texto nas 2 a 7 (título, descrição, tags de stack,
  ano e links), imagem nas 9 a 12 com `aspect-ratio` vindo de `ratio`.
  Sem `src` entra o bloco cinza (`--block`) com proporção e dimensão.
- **Lenis** fica para a fase 6, junto com o scroll avançando a simulação.

### Ajustes pedidos na revisão da fase 4 (02/12/2026)

- **Tinta contínua, menos e mais aglomerada, já pronta ao abrir:** saíram
  as faixas, as gotas por seção ao rolar e as gotas automáticas do motor. Ao
  carregar, `seedChain` semeia uma corrente de gotas do hero ao rodapé (uma
  companheira no hero, uma gota por seção, duas nas seções altas, cada uma
  perto da anterior) e roda 4,5 s de simulação antes da primeira pintura
  (`warmup`): o bastante para as gotas abrirem e marmorizarem; com 9 s a
  tinta virava fios finos. Só a gota principal do hero abre ao vivo. Nada
  nasce ao rolar; depois disso só o sopro do cursor e o clique no fundo
  mexem na tinta.
- **Contorno macio das ilhas:** cada partícula para a uma distância própria
  da borda (15% a 85% da margem, pela semente), então a tinta se acumula
  numa faixa ao redor do bloco e não numa linha de 1 px.
- **Mais densidade, massa com borda (pedido seguinte, com a referência de
  tinta marmorizada reenviada):** densidade padrão 36 (slider até 60) e o
  perfil de cada faixa deixou de ser parabólico: agora é 1 − (2t − 1)^6,
  miolo cheio como platô e borda curta, para o bloco ler como tinta sólida
  de perto e de longe, e as faixas esticadas virarem linhas pretas firmes
  como na referência, não névoa. K é calibrado para o platô ter a densidade
  do slider (média do perfil 6/7).
- **Ilhas desligadas, só opacidade (pedido seguinte):** o cliente preferiu
  a tinta passando por trás dos textos. A página principal não chama mais
  `setIslands`; `data-island` e `data-quiet` viram zonas quietas que só
  reduzem a opacidade dos pontos para 35% dentro do retângulo do texto
  (folga de 10 px, borda suave de 24 px), sem desviar o fluxo nem apagar
  pontos. O render passou a usar blend (SRC_ALPHA). Os contornos dos textos
  continuam. A capacidade de ilhas segue no motor, sem uso.
- **Faixa clara (`InkEngine.setLightZones`):** a seção com
  `data-theme="light"` deixa de ter fundo sólido quando a tinta está ativa
  (classe `has-ink` no html); o canvas pinta o papel naquela faixa do
  documento (`BG_VS`/`BG_FS`, um quad por faixa) e os pontos que estão dentro
  dela são desenhados em cinza claro (#BDBAB4), sem mudar de lugar. A tinta
  que entra na faixa muda de cor, a que sai volta a ser branca. A borda é
  reta por enquanto; a transição por tinta se espalhando é da fase 5.

## Verificação da fase 4 (02/12/2026)

- `tsc` e `vite build` passam; console limpo em 1440 px e 390 px.
- Screenshots: hero, Sobre com a tinta contornando stack e dados, Projetos
  com a tinta nos canais entre as linhas, hover invertendo o item, celular.

## Revisão antes da fase 4 (02/12/2026)

Pedidos: revisar o que existe e deixar a gota com um anel só, mais denso.

- Gota padrão: `rings` 1 e `density` 26 (antes 3 e 18). Com um par, o centro
  abre limpo até 0,57 do raio total e a faixa de tinta ocupa o resto; a gota
  de abertura do hero usa escala 1,4.
- O halo passou a usar os pares da própria gota, não o slider do momento.
- Fallback de legibilidade sem `paint-order`: contorno por `text-shadow` de
  deslocamentos duros (sem desfoque).
- Limpezas: listener morto no painel, variável sem uso no /lab, condição
  impossível no clique do hero.
- Conferido de novo: `tsc`, `vite build`, console limpo, screenshots do hero
  e do /lab com a gota de um anel.

## Verificação da fase 3 (02/12/2026)

- `tsc` e `vite build` passam; console limpo em 1440 px e 390 px.
- Screenshots conferidos: gota abrindo à direita do título, tinta marmorizada
  3 s depois com o título legível por cima, zoom da frase de apresentação
  antes e depois das zonas quietas, versão celular.

## Verificação da fase 2 (02/12/2026)

- `tsc` e `vite build` passam; `/lab` resolve no dev server e no build.
- Chromium do Playwright, 1440 x 900, GPU AMD RX 7900: 60 fps com 176 mil
  pontos vivos, console limpo. Falta medir em notebook comum e celular (fase 7).
- Screenshots conferidos: modo escuro e claro, anéis abrindo após clique,
  faixas marmorizadas após o fluxo, pincelada do sopro.

## Verificação da fase 1 (01/12/2026)

- `npx tsc --noEmit` e `npx vite build` passam.
- O Claude in Chrome não estava conectado nesta sessão. A conferência visual foi
  feita com o Chromium do Playwright (screenshots em 1440 px e 390 px, console
  sem erros). Nas próximas fases, conectar a extensão do Chrome antes de começar.
- Teste do conteúdo: trocar `about.title` em `src/content.ts` mudou o h2 da
  seção 02 na página; o valor foi revertido depois.

## O que foi extraído das imagens de referência

Sete imagens foram anexadas (o briefing cita seis; a sétima é um frame de vídeo).
Nenhuma é usada como asset. Descrição do que importa em cada uma:

1. **Site escuro "Constellations and Absence" (referência principal de layout).**
   Fundo quase preto. Nav mínima em mono pequena: marca à esquerda, âncoras ao
   centro, botão retangular claro ("contacts") à direita. Microtexto em mono
   caixa alta nos cantos do hero (um bloco de 3 linhas à esquerda, outro à
   direita). Título em serifada condensada itálica, duas linhas, ocupando cerca
   de 60% da largura, com uma figura humana luminosa atrás. À direita, na base
   do título, data em mono e botão claro "buy ticket". Abaixo, parágrafo de
   abertura em mono caixa alta, grande, com recuo na primeira linha. Uma faixa
   horizontal de "galáxia" feita de pontos cruza a página: densa no centro,
   dispersa nas bordas, com alguns pontos maiores soltos. Seções com título em
   itálica serifada ("Structure", "Dome experience", "Other programs") e
   sub-blocos numerados 01 e 02, cada um com linha fina de 1px acima e texto
   curto em coluna estreita. Imagem quadrada em p&b. Setas de navegação e um
   ícone de link externo em mono. Grade final de quatro miniaturas com legenda
   em mono. Tudo sem cor.

2. **Site escuro com duas figuras e dunas de pontos (como os pontos devem parecer).**
   Fundo preto. Duas silhuetas humanas de mãos dadas e um terreno de ondas, tudo
   feito de pontos brancos pequenos e nítidos. A densidade dos pontos desenha o
   volume e a luz; nas bordas das formas os pontos ficam esparsos e soltos, como
   poeira. Abaixo, frase grande em cinza claro com uma palavra mais clara, botão
   retangular branco à direita. Rodapé em quatro colunas de links com título
   pequeno em caixa alta, e linha de copyright com uma régua de 1px acima.

3. **Pôster com vórtice em malha de pontos.** Fundo escuro com leve vinheta. Uma
   moldura retangular vertical feita de várias linhas brancas finas aninhadas,
   em perspectiva. Dentro, uma malha de pontos e linhas forma um funil/vórtice
   drapeado que se desfaz em pontos e poeira na parte de baixo. Microtexto
   técnico em blocos pequenos nos cantos superiores e na base; colunas de
   pontinhos nas laterais, como réguas. O reflexo colorido do meio é ignorado.

4. **Tinta preta sobre branco, marmorizado horizontal.** Faixas longas e
   alternadas de tinta e água, como suminagashi soprado. No centro, um
   redemoinho onde as faixas se enrolam em espiral. À esquerda, estrias finas e
   paralelas; nas bordas, grão fino e respingos. Massas pretas que afinam em
   fios. Movimento: fluxo horizontal laminar com um vórtice.

5. **Tinta preta sobre branco, pincelada vertical.** Massa densa de tinta com
   bordas rasgadas e penugentas, traços diagonais que afinam até virar
   manchas cinza, gotas e respingos soltos na base. Movimento: um gesto longo,
   de cima para baixo, com arrasto.

6. **Tinta preta sobre branco, curva em S.** Uma faixa de estrias paralelas
   (como um pente passado na tinta) descreve uma curva longa e sinuosa. No
   topo, manchas redondas e respingos; na base, fios finos se dissolvendo.
   Movimento: uma única curva contínua com textura interna de linhas.

7. **Frame de vídeo, terreno de pontos.** Fundo preto, céu vazio. Colinas e
   ondas feitas só de pontos brancos; a densidade varia com a inclinação da
   superfície e desenha o volume. Referência direta da faixa de pontos e do
   divisor entre seções.

**Síntese para o motor de tinta (fase 2):** campo escalar animado (gotas em
anéis concêntricos + curl noise/domain warping) convertido em faixas alternadas;
pontos de 1 a 2px só onde há tinta, densos no miolo e esparsos nas bordas,
carregados pelo fluxo; respingos soltos; cursor como sopro. As formas a buscar
são as das imagens 4, 5 e 6; o aspecto dos pontos é o das imagens 2 e 7.

## Briefing original

```
Crie um site de portfólio pessoal em página única (landing page de scroll vertical).
Quero o design e as animações funcionando, com todos os textos e fotos como
placeholders que vou preencher depois.

O trabalho é dividido em FASES. Execute uma fase por vez e pare ao final de cada
uma para eu aprovar (regras na seção FASES). Nesta mensagem, execute só a Fase 1.

Anexei 6 imagens de referência. Olhe todas antes de escrever código. Elas são
referência de linguagem visual: não copie layout, textos ou marcas delas e não use
nenhuma como asset do site.

== REFERÊNCIAS (identifique pelo conteúdo) ==
- Site escuro "Constellations and Absence": referência principal de layout. Título
  enorme em serifada condensada itálica, corpo em monoespaçada caixa alta, seções
  numeradas (01, 02), linhas finas de 1px, botões retangulares claros e a faixa
  horizontal de "galáxia" feita de pontos.
- Site escuro com duas figuras e dunas feitas de pontos brancos: referência de como
  os pontos devem parecer. Densidade variável formando volume, pontos soltos nas
  bordas. Também é referência do rodapé em colunas de links.
- Pôster com vórtice em malha de pontos dentro de uma moldura de linhas: referência
  de microtexto técnico nos cantos e de pontos se desfazendo. Ignore o reflexo
  colorido dele.
- Três imagens de tinta preta sobre branco (marmorizado e pinceladas): referência
  do MOVIMENTO e das formas. Faixas alternadas de tinta e água, curvas longas,
  redemoinhos, respingos. As animações devem ter esse desenho, só que feito de pontos.

== DIREÇÃO VISUAL ==
- Só preto e branco: escuro #0A0A0A, claro #F2F0EA e cinzas para texto secundário.
  Nenhuma cor, nem em hover, link ou foco.
- Minimalista com traços brutalistas: grid visível, linhas de 1px, cantos retos,
  sem sombra, sem gradiente, sem border-radius, tipografia grande, muito espaço
  vazio, rótulos pequenos em monoespaçada caixa alta, seções numeradas.
- Tipografia: display serifada itálica (sugestão: Instrument Serif) e monoespaçada
  para todo o resto (sugestão: JetBrains Mono).
- A página alterna modo escuro (pontos brancos no preto) e modo claro (tinta preta
  no branco).

== REGRAS DA TINTA ==
Suminagashi é a técnica japonesa de tinta flutuando na água: gotas formam anéis
concêntricos que são deformados por sopro e viram faixas marmorizadas. Quero esse
comportamento, renderizado inteiramente com pontos.
- 100% procedural em canvas (WebGL de preferência, pelo volume de pontos). Proibido
  usar imagem, vídeo, SVG pronto ou imagem gerada por IA para a tinta.
- Como fazer: calcule um campo escalar animado (anéis concêntricos a partir de
  "gotas", distorcidos por curl noise / domain warping), transforme-o em faixas
  alternadas de tinta e água e desenhe pontos só onde há tinta. Densidade alta no
  miolo da faixa, pontos esparsos nas bordas, alguns respingos soltos. Os pontos
  devem ser carregados pelo fluxo, não piscar parados no lugar.
- Pontos pequenos e nítidos (1 a 2px), sem blur e sem glow. De longe se lê a mancha
  de tinta; de perto se veem os pontos.
- Movimento lento e contínuo, como líquido. O cursor funciona como o sopro: empurra
  a tinta ao passar.

== ESTRUTURA DA PÁGINA ==
00 Nav fixa mínima: [NOME] à esquerda, âncoras, link de contato.
01 Hero, "Engenheiro de Software": nome, cargo em destaque, uma frase de
   apresentação, microtexto nos cantos (local, ano, disponibilidade), indicador
   de scroll.
02 Sobre: 2 a 3 blocos de texto, lista de stack/ferramentas, dados curtos.
03 Projetos: 3 a 4 itens numerados, cada um com título, descrição curta, stack,
   ano, links (repositório/demo) e área para imagem.
04 Fotografia: aparição breve. 5 a 6 fotos em composição editorial assimétrica,
   título curto, uma linha de texto, legenda mono por foto (local, ano) e link
   "ver mais". Fotos exibidas em preto e branco (filtro grayscale).
05 Contato/rodapé: frase grande, e-mail, colunas de links (GitHub, LinkedIn,
   Instagram, currículo).

== CONTEÚDO ==
- Todos os textos, links e caminhos de imagem em um único arquivo (src/content.ts).
  Nenhum texto fixo no markup.
- Placeholders explícitos entre colchetes e com tamanho realista, por exemplo
  [SEU NOME] e [FRASE DE APRESENTAÇÃO, ATÉ 20 PALAVRAS].
- Fotos e imagens de projeto: blocos cinza com a proporção e a dimensão recomendada
  escritas dentro. Não use banco de imagens nem imagem gerada.
- Site em português.

== TÉCNICA ==
- Vite + TypeScript, sem framework de UI. HTML semântico, CSS com variáveis.
- Scroll suave e animações de scroll com GSAP ScrollTrigger + Lenis, ou equivalente
  (escolha e justifique em uma linha).
- Limite o devicePixelRatio, pause o canvas fora da tela e mire 60fps em notebook comum.
- Canvas decorativo com aria-hidden; foco visível por teclado.

== FERRAMENTAS ==
Use estas ferramentas se estiverem instaladas. Se alguma não estiver, me avise e
siga sem ela.
- frontend-design: carregue antes de definir a base visual (Fase 1) e antes de
  desenhar cada seção nova (Fases 3 a 6). A direção visual deste briefing manda;
  a skill serve para refinar tipografia, espaçamento e detalhe, não para trocar
  o estilo.
- superpowers: este briefing e as fases abaixo já são a especificação e o plano.
  Não refaça o brainstorming do zero nem escreva outro plano; pergunte só o que
  estiver faltando. Não aplique TDD ao trabalho visual (canvas, layout, animação):
  nele a verificação é olhar o resultado no navegador. Use
  verification-before-completion antes de declarar uma fase concluída e
  systematic-debugging quando algo quebrar.
- Navegador (Claude in Chrome): ao fim de cada fase, abra o localhost, tire
  screenshot, leia o console e compare com as referências antes de me entregar.
  Se o navegador não estiver conectado, me avise em vez de entregar sem ver.
- design (accessibility-review): rode na Fase 7 e corrija o que encontrar.

== FASES ==
Regras, válidas para todas as fases:
- Execute só a fase pedida. Não adiante nada das fases seguintes, mesmo que pareça rápido.
- Tudo o que está acima (direção visual, regras da tinta, estrutura, conteúdo,
  técnica, ferramentas) vale em todas as fases.
- Ao terminar uma fase: rode o projeto e confira o resultado no navegador, como
  descrito em FERRAMENTAS. Faça um commit "fase N: ...". Me diga em poucas linhas
  o que foi feito, como ver e o que ficou em aberto. Depois pare e espere meu ok.
- Se eu pedir ajustes, continue na mesma fase até eu aprovar.
- Mantenha docs/brief.md com este briefing, a descrição em texto do que você
  extraiu das imagens e a lista de fases com o status de cada uma, para uma sessão
  nova conseguir continuar sem os anexos.

Fase 1: Fundação
  Entrega: projeto criado e rodando; variáveis de cor, tipografia e grid;
  src/content.ts com todos os placeholders; página com as seções 00 a 05 já no
  lugar, só com títulos, numeração e linhas, sem animação e sem tinta; docs/brief.md.
  Pronto quando: tipografia, grid e proporções lembram a referência principal, e
  mudar um texto no content.ts muda a página.

Fase 2: Motor de tinta em pontos (a parte mais importante do projeto)
  Entrega: a animação de suminagashi em pontos, sozinha, em tela cheia numa página
  de teste (/lab). Dois modos (pontos brancos no preto, tinta preta no branco),
  cursor como sopro e um painel simples para ajustar densidade, tamanho do ponto,
  largura das faixas e velocidade. Comece me dizendo em 3 ou 4 linhas a abordagem
  escolhida.
  Pronto quando: de longe parece tinta marmorizada como nas três imagens de tinta,
  de perto se veem os pontos, e roda fluido.

Fase 3: Hero e navegação
  Entrega: nav fixa; hero com a tinta em tela cheia atrás do título, uma gota se
  abrindo em anéis ao carregar, microtexto nos cantos e indicador de scroll.
  Pronto quando: o título continua legível sobre a tinta em qualquer momento da
  animação.

Fase 4: Sobre e Projetos
  Entrega: layout das duas seções com placeholders; faixa horizontal de pontos
  fluindo como divisor; textos entrando por máscara de linha, sem bounce; hover de
  projeto invertendo as cores do item.
  Pronto quando: fica claro onde entra cada texto e imagem, e 3 ou 4 projetos cabem
  sem quebrar o grid.

Fase 5: Fotografia
  Entrega: transição escuro -> claro com a tinta se espalhando até inverter as
  cores da página; grade editorial de 5 a 6 fotos; cada foto surge como pontos
  (amostrando a luminância da imagem) e se resolve na foto real ao entrar na tela.
  Pronto quando: a revelação funciona com qualquer imagem que eu colocar, em
  qualquer proporção.

Fase 6: Contato e coreografia de scroll
  Entrega: seção de contato/rodapé com a tinta se desfazendo em pontos soltos;
  scroll suave; o progresso do scroll avançando a simulação e mudando a composição
  de uma seção para outra ao longo da página inteira.
  Pronto quando: rolar do topo ao fim parece um movimento contínuo, sem cortes
  entre as seções.

Fase 7: Acabamento
  Entrega: responsivo (no mobile, menos pontos); ajuste de desempenho;
  prefers-reduced-motion (tinta vira quadro estático, conteúdo aparece sem
  animação); auditoria de acessibilidade com as correções aplicadas; página /lab
  e painel de ajuste fora da versão final; README curto com como rodar, onde
  editar os textos e como trocar as fotos.
  Pronto quando: a página inteira rola sem travar em notebook e celular, toda a
  tinta é feita de pontos gerados em código, não existe nenhuma cor além de preto,
  branco e cinza, e eu troco qualquer texto ou foto editando só o src/content.ts.
```

## Deep dive, etapa 1: sala de teste

Fase 1, a sala parada ("comece o projeto com fases... as cores inves de azul devem ser mais para um cinza, e nao é necessario a recriaçao das pessoas em vermelho", 28/12/2026): página isolada `deep-dive.html`, segunda entrada do Vite, com o código em `src/dive/` e sem ligação com o site. O Three.js só entra nesse bundle (141 KB gzip); o da página principal não mudou. A sala é gerada por código com seed fixa (`room.ts`): corredor com portal, terreno com buracos pretos, feixe rasante, escadaria, colunas, dois pilares suspensos, teto pendurado, estrado e o monólito, que ficou como ponto focal no lugar da figura humana. São 279 mil barrinhas verticais, cada uma um quad instanciado, em um draw call; um segundo draw call desenha volumes pretos que escondem o que está atrás, para o vazio ficar preto. A luz é calculada na geração e define também a densidade; névoa, tremulação e paleta ficam no shader. Paleta de preto a grafite, cinza-aço e quase branco; vermelho só em faíscas raras e uma palavra no monólito. A lista é embaralhada, então desenhar só as primeiras N rareia a sala por igual (celular: 28%, 78 mil). Cinco pontos de vista em corte seco (teclas 1 a 5 ou clique); `?debug`, `?pv=1..5` e `?n=0..1`. Medido numa RX 7900 GRE, esperando a placa terminar cada quadro: menos de 1 ms por quadro em 1440x900 e em 2880x1620. Falta medir em PC médio e em celular real. Ficam para as próximas fases: olhar em volta (2), marcadores e viagem (3), pós-processamento (4), qualidade adaptativa e aviso sem WebGL2 (5).

Fase 2, olhar em volta (aprovada a fase 1 com "Seguir para a Fase 2", 28/12/2026): a câmera continua presa em cinco pontos de vista e agora gira dentro de limites próprios de cada um (`look` em `views.ts`, de 26° a 42° para os lados e de 9° a 20° na vertical). No PC ela segue o mouse sem arrastar, com atraso suave, pouco giro no centro e mais nas bordas (`edgeCurve` em `look.ts`); quando o mouse sai da janela, volta ao enquadramento. No celular, arrastar puxa a cena, com inércia curta que para no limite; um toque curto (menos de 10 px) não conta como arraste. A cabeça gira em torno de um pescoço de 45 cm, então olhar para o lado desloca a câmera de leve e dá profundidade, e há uma respiração de 0,35°, desligada com movimento reduzido. A lateral da escada, a parede do corredor e a da esquerda ganharam luz, porque ficavam pretas nos extremos do giro (294 mil barrinhas; celular 27%, 79 mil). Clique, toque e teclas 1 a 5 ainda trocam de ponto em corte seco, até os marcadores da fase 3. O giroscópio, opcional no brief, espera o botão do HUD. Testado com mouse e toque emulados nos cinco pontos; falta o celular real.

Fase 3, marcadores e viagem (fase 2 testada no iPhone do usuário, "Rodou bem", 28/12/2026): cada ponto tem os seus vizinhos (`links` em `views.ts`) e todo caminho tem volta. O marcador é um losango de barrinhas desenhado em WebGL, que pulsa e cresce no hover e no foco; por cima dele vai um `<button>` de verdade (`hud.ts`), que recebe mouse, toque, Tab e leitor de tela. Caminho fora do quadro encosta na borda com uma seta e o nome. A viagem (`rig.ts`) dura 1,2 s, com aceleração e freio suaves, leve curva e campo de visão que abre um pouco; as barrinhas esticam na vertical, a cena escurece e fiadas saem do lugar, e tudo fica nítido na chegada. Aberração e desfoque ficam para o pós-processamento da fase 4. Com movimento reduzido a viagem vira corte com fade de 0,5 s. Teclado: Tab ou setas escolhem e viram a câmera, Enter viaja, Esc volta pelo caminho feito. HUD em mono com ponto atual, dica que some na primeira viagem e "Desconectar", que leva à página principal. São 3 draw calls. As teclas 1 a 5 só funcionam com `?debug`. Testado com entrada simulada nos dez caminhos, com mouse e toque; falta o celular real nesta fase.

Ajuste da fase 3, simetria ("deixe os pontos simetricos, quando ele vai para o salao deixe o bem no meio. quero essa sensação de estar no meio e nao deslocado", 28/12/2026): todos os pontos ficam no eixo da sala (x = 0) olhando reto para o fundo, com giro igual para os dois lados e marcadores espelhados na tela. O Salão saiu da porta e foi para dentro da sala; o Monólito ficou de frente. A Escada é a única fora do eixo, centrada na própria escadaria. A escadaria começa agora a 4,4 m do eixo (antes 2,6 m), alinhada com os pilares, para o corredor central ficar livre dos dois lados; a coluna da direita foi para a lateral. Ainda há uma escadaria só, à direita: a sala não é espelhada, a composição é.

Escrita na pedra ("tente algo mais assim, com a fonte de escrita importada da outra parte do portfolio" e "deixe a parte about me nos pilares, e o monolito o contato", 28/12/2026): as linhas falsas do monólito viraram texto de verdade, em JetBrains Mono, a fonte do site. `inscription.ts` desenha cada letra num canvas, corta em 9 tiras verticais e cada trecho com tinta vira uma barrinha; de longe parece dado, de perto dá para ler. Uma palavra por pedra fica em vermelho e o fim de cada linha tem barrinhas quase apagadas. Os textos saem de `src/content.ts` (`texts.ts`): Sobre no pilar esquerdo (frase de abertura, formação, idiomas, base), Stack no direito e Contato no monólito. Os pontos Pilares e Monólito passaram a se chamar Sobre e Contato. As letras ficam no começo da lista e nunca são rareadas no celular. Em tela em pé o ponto Sobre recua para mostrar os dois pilares, e a lente fecha ao virar para um deles (`tall` em `views.ts`). Ainda não há links clicáveis nas pedras, nem os três parágrafos do Sobre. Planta combinada: Projetos em sala à esquerda do Salão, Fotografia no alto da escada.

Escala e peso ("quero que ele se imponha com mais grandesa, me sentir pequeno perante ele ou em lugar mais hostil", 28/12/2026): o texto continua do tamanho de gente e a pedra passou a ser muito maior que ele. Os pilares foram de 18 para 36 m de altura e o dobro do raio, e pendem para a frente, sobre quem olha; o monólito foi de 6 para 27 m. Acima do texto, linhas ilegíveis seguem pedra acima até sumir no preto. O teto baixo saiu: no lugar pendem oito blocos enormes. Portal em fenda alta, colunas de até 42 m e um par espelhado ao fundo. A câmera desceu para perto de 1,5 m do chão e dá para olhar bem mais para cima (22° a 26°). A luz se inverteu: chão escuro aos pés, pedras acesas ao fundo, e uma sombra lenta atravessa a sala de tempos em tempos (desligada com movimento reduzido). São 315 mil barrinhas no PC e 90 mil no celular, ainda em 3 draw calls e menos de 1 ms por quadro numa RX 7900 GRE.

Entradas das outras salas ("melhore um pouco a escada (colocando uma sala acima dela) e adicione tambem o caminho a esquerda para os projetos. por enquanto só prepare na sala principal isso. depois vamos fazer os designs das salas especificas", 28/12/2026): a escada ficou mais larga, com 14 degraus gigantes e guarda-corpo, saiu de trás do pilar e chega a uma porta acesa com o letreiro Fotografia. À esquerda, no mesmo afastamento do eixo (`SIDE_X`), quatro portais em fila com o letreiro Projetos levam a uma fresta de luz. Uma trilha no chão liga o centro aos dois lados. São só as entradas: ainda não se passa delas. Há um ponto novo, Projetos (agora são seis), e no Salão e no Sobre o caminho de volta fica embaixo, no meio. 344 mil barrinhas no PC, 91 mil no celular.

Letras ("use para a escrita a mesma fonte do site, algo mais quadrado com a letra O com o traço a dividindo", 28/12/2026): a fonte já era a JetBrains Mono; o corte em barrinhas é que a arredondava. Agora as letras redondas têm canto em esquadro, sem tremor de altura, e o O leva um traço diagonal desenhado por nós, porque a fonte só tem ponto no zero. No e-mail o O fica sem traço, para ninguém ler um zero.

Sala de Fotografia ("ela deve funcionar como uma esposiçao, com as fotografias em pilares, quero que passe a ideia que sou pequeno perante a esse mundo, entao de uma forma muito brutalista faça pilares grandes e coloque as todos ja existentes no portfolio neles", 28/12/2026): `gallery.ts` monta uma nave com três pares de blocos de concreto de 8 m de largura e 52 m de altura, vigas atravessadas e uma fenda de luz no fundo. As seis fotos do site têm 8 m de altura e são a única cor da sala. De longe são barrinhas coloridas; perto, fecham até a foto inteira, sem corte nem filtro (`photos.ts`). Na pedra vai só o número ("retire as descriçoes das fotos, deixe so os numeros"); a descrição continua no aviso para leitor de tela. Entra-se pela porta no alto da escada, com a troca de sala no meio de um escuro (`door` em `views.ts`), e no fim há o botão Voltar ao Salão. São dez pontos agora. A sala só é montada quando se entra nela, e as fotos começam a baixar já ao chegar ao Salão. 252 mil barrinhas no PC, 63 mil no celular, 9 draw calls.

### Salão: brutalismo pesado dentro do cyberspace

Pedidos: "algo puxado para o brutalismo extremo, com formatos fortes"; depois "crie um teto [...] coloque paredes vindo para cima de mim, um pouco como era o antigo [...] um mundo mais hostil"; e, sobre o chão, "mantenha esse efeito".

- **Chão (não mexer):** água preta dos dois lados do caminho, com reflexo de verdade (a sala desenhada de novo, espelhada, com metade das barrinhas).
- **Teto:** vigas enormes, mais baixas quanto mais perto de quem olha, cortadas ao meio por uma fenda no eixo. No fundo da fenda, um rasgo de luz.
- **Paredes que avançam:** duas lâminas saem da água e tombam sobre o caminho; as paredes de fora se deitam para dentro; os pilares avançam em degraus acima do texto.
- **Cyberspace:** celas em grade nas paredes, bordas que se desfazem em blocos, desgaste de canto vivo, colunas de dados subindo da água e fiadas que saem do lugar por um instante (nada disso se mexe com movimento reduzido).
- Os letreiros têm de aparecer inteiros do Salão e da Escada; a viagem entre os lados e o Sobre contorna as lâminas (`via` em `views.ts`).

### Ala de Projetos, etapa 1: corredor e Cardex

Pedidos: seguir a planta ("para os projetos siga a imagem, como sera mais complicado separe por salas e etapas"), carro "feito somente por pontos e falhas como o fundo", e depois "retire um pouco o quanto precisa andar, quando entra na sala de projetos ja se pode clicar imediatamente nas salas 1 e 2" e "deixe as outras 3 salas em uma unica andada".

- **Planta:** à esquerda, da entrada para o fundo, Alerta Enchente, PortãoZero e SampleView; à direita, Cardex e Lupa (a pedido, Lupa e Alerta Enchente trocaram de lugar na etapa 2); no fundo, a fenda de luz igual à da Fotografia, com o botão Voltar ao Salão.
- **Só duas paradas:** da chegada se alcançam Alerta Enchente e Cardex; um avanço depois, as outras três. `DOORS` em `views.ts` diz lado, lugar e se a sala já abriu. As fechadas têm uma grade de sinal no vão e ainda não têm marcador.
- **Corredor (`corridor.ts`):** paredes de blocos, andar de cima avançado com celas, e uma lâmina depois de cada porta, com o nome do projeto virado para quem chega.
- **Cardex (`cardex.ts`):** paredes como um arquivo de cards, uma prensa de concreto suspensa sobre o carro e duas pedras com os textos de `src/content.ts`.
- **Carro (`car.ts`):** 40 mil pontos tirados do STL por `scripts/stl_para_pontos.py` (75 MB viram 526 KB, em `public/dive/carro.bin`). Só ficam os pontos visíveis por fora, com mais deles nas quinas. Ele se monta na chegada, gira devagar e tem falhas: pedaços que se soltam e voltam, e uma linha de leitura. Com movimento reduzido fica parado. O STL original não entra no repositório.
- As ferramentas de concreto que as salas dividem foram para `kit.ts`, sem mudar o Salão.
- **Fundo do corredor:** duas portas à esquerda (PortãoZero e, logo depois, SampleView) e uma à direita (Lupa, de frente para a SampleView). A lâmina do PortãoZero ficou suspensa acima da porta (`hang` em `DOORS`), para não tapar a porta seguinte.

### Ala de Projetos, etapa 2: Alerta Enchente

Pedidos: "troque o lugar da lupa pelo alerta enchente, e para essa sala simule rios atravessando o chao, algumas cachoeiras no fundo (como cataratas despejando informaçoes com glitchs), uma chuva constante e as pedras como se tivessem gotas caindo", e depois "deixe as informaçoes das cachoeiras menores (simbolos e letras bem menores) tambem aumente o tamanho delas, para serem como cataratas".

- **Sala (`alerta.ts`):** o pé de uma barragem. Três cataratas tomam o fundo, com o texto do projeto e símbolos em letra miúda; blocos inteiros da água saltam de lado, como falha.
- **Chão:** três rios em degraus, que comem lajes inteiras. A água reflete só as cataratas, como a do Salão. Nas paredes, três linhas de cheia, uma por nível de alerta.
- **Gotas:** descem, param e descem de novo. Sobre as letras são só um fio fraco, para o texto vir primeiro.
- **O que se move** é uma lista à parte (`Flow` em `builder.ts`, ramo FLOW em `shaders.ts`): cada barrinha tem o próprio percurso, e a placa de vídeo faz a conta. Com movimento reduzido tudo para.
- As duas pedras de texto são as mesmas em todas as salas de projeto (`stones.ts`).

### Ala de Projetos, etapa 3: Lupa

Pedido: "vamos agora para Lupa, simule uma favela no chao, com morros a sua volta". A planta já pedia "no chão um reflexo simulando uma comunidade (reflexo justo como no salão)".

- **Sala (`lupa.ts`):** quem entra fica no alto de uma laje. Embaixo, as casas se apertam nas duas margens de um córrego preto, que as reflete; dos lados e no fundo sobem os morros. Uma escadaria com postes de luz sobe o do fundo, no eixo do olhar, e vigas de concreto fecham o alto.
- **Escala:** a primeira versão ficou longe e apagada ("deixe a comunidade mais proxima ao usuario [...] quero algo um pouco mais forte"). Agora as casas são grandes e encostam na laje de quem olha, e ficam miúdas e apertadas morro acima.
- **Casas:** tijolo em fiadas, pilares e lajes à mostra, porta, janelas com grade, e às vezes caixa d'água, ferro de espera ou antena. `ceiling()` limita a altura delas pela linha do olhar, para não taparem o texto das pedras.
- **Relatos:** as colunas de luz com mira em volta são os alertas do app no mapa.
- **No celular** duas em cada cinco janelas e beiradas de laje nunca são cortadas, para as casas não sumirem.
- O item `[TECNOLOGIAS]`, ainda por preencher em `src/content.ts`, não vai para a pedra.
- **Cuidado:** a cena espelha também os blocos que escondem o que está atrás. Numa sala com água, nenhum bloco pode descer muito abaixo dela, ou o espelho dele sobe na frente de tudo.

### Ala de Projetos, etapa 4: PortãoZero

Pedido: "vamos simular uma rodoviaria, vamos colocar o guiche e alguns onibus parados no fundo [...] pode adaptar um pouco do traço brutalista ja que estamos falando de um ambiente".

- **Sala (`portao.ts`):** saguão com bancos, quatro guichês de vidro, painel de partidas e, atrás do vidro, os ônibus de farol aceso, com o Portão 0 no eixo do olhar. Teto em grelha e pilares que se abrem no alto; chão polido, com reflexo.
- **Cenário, não dado:** os horários e destinos do painel e o QR dos totens são inventados. O QR não abre nada.

### Ala de Projetos, etapa 5: SampleView

Pedidos: "faça uma sala medica, com aparatos de laboratorio, uma maca etc" e depois "retire a maca do meio tambem retire essa luminaria".

- **Sala (`sample.ts`):** meio livre até o painel do microscópio, onde cada célula ganha a sua máscara e a de risco aparece em vermelho, que é o que o projeto faz. Dos lados, bancadas com microscópio, tubos, vidraria, destilação e centrífuga, o soro e o monitor cardíaco; no fundo e nas paredes, estantes de remédio até o teto.

### Mais informação em cada projeto

Pedido: "em todas as salas de projetos, adicione mais informaçoes. como as que estavam no site original".

- **Pedras:** descrição inteira de `src/content.ts` nas duas pedras (o Cardex tinha perdido a explicação da Pokédex), com número e contexto. São 27 letras por linha, e não 24.
- **Ficha (`card.ts`):** o botão "Ficha completa" abre o card do site: imagem em cinza, descrição, tecnologias, contexto e links. Esc fecha.
- **Cardex no celular** ganhou enquadramento próprio (`tall`), como as outras salas, para o texto não ficar miúdo.

### Links nas pedras, Sobre completo e Contato

Pedidos: links "repositório" e "vídeo" mais claros em cada projeto; "deixe sempre a opçao de voltar [...] no meio embaixo da tela"; Sobre com as informações do site principal; links do Contato funcionando; Contato e Sobre mais baixos, "para melhor leitura"; e-mail "ja preparado para enviar", ou copiar.

- **Link na pedra:** uma linha com `link: true` sai mais clara e sublinhada. Por cima dela o HUD deita um `<a>` de verdade com uma `matrix3d` (`onWall` em `scene.ts`), que acompanha a câmera. `linkSpots` em `stones.ts` calcula onde cada um caiu. Projeto sem link fica sem a linha.
- **Volta (`back: true`):** presa à tela, embaixo, no meio, para onde quer que se olhe. Quem cairia em cima dela sobe uma fileira.
- **Sobre:** os três parágrafos, a stack e os dados do site, em 33 letras por linha.
- **Contato:** GitHub, LinkedIn, Instagram e currículo abrem em outra aba (o currículo abre, não baixa). E-mail e telefone abrem o aplicativo e também copiam, com aviso na tela; o e-mail já vai com assunto e saudação.
- **Leitura:** nos dois pontos o texto desceu e a câmera olha menos para cima.

### Fase 4: acabamento da imagem, teto do Salão e Entrada

- **Acabamento (`src/dive/post.ts`):** a sala vai para uma textura; dela sai um brilho reduzido (½ no PC, ¼ no celular) e um passe de tela cheia junta brilho que escorre, bordas fora de foco com leve separação de cores, vinheta e grão. São 4 draw calls a mais. `?cru` mostra a sala sem ele.
- **Máscara de leitura:** o alfa da sala marca letras e fotos. Em volta delas não há desfoque, cor nem vinheta, para nada ficar mais difícil de ler.
- **Cinza, não azul:** o brilho é neutralizado, e nas viagens as cores quase não se separam, porque abriam franjas azuis.
- **Viagem:** escurece, borra a partir do centro e chega nítida.
- **Teto do Salão:** pedido com a foto de vigas de concreto encaixadas. `CROSS` e `SIDES` em `room.ts` dão as medidas; o fundo de cada viga fica acima das linhas de visão até o letreiro da Fotografia e até o rasgo de luz. O chão não mudou.
- **Salão:** o ponto recuou 1,7 m ("algo bem leve") e olha um pouco mais para cima.
- **Entrada:** "deve ser crua mas não tanto". Só o nome e o cargo, na verga; o resto já está no Sobre. O que enche a sala são pedras de concreto, muretas, pilastras e dois fios de luz no chão.

### Som da sala (28/12/2026)

- Pedidos: "colocar um ruido leve invés de chuva"; depois, música em loop com o ruído bem mais baixo, ícone em vez de texto, barra de volume que some sem o mouse, e "deixe o volume inicial mais baixo, é so para ficar no fundo".
- **Música:** a primeira (*Rite of Passage*, trilha de Cyberpunk 2077) saiu por dar "um ar muito pesado para um currículo". A atual é um trecho de *SUBSTATION*, de 4:41 a 6:50, em loop de 2min03, com o grave profundo 6 dB mais baixo.
- **A música vai no git e no site:** a gravação é de terceiros e sem licença confirmada. Ficou de fora até a publicação; avisado disso, o Gabriel decidiu incluí-la ("é algo pequeno entao pode deixar a musica"). Se um dia pedirem a remoção, basta apagar `public/dive/trilha.aac`: a sala toca só o ruído.
- **Trocar a faixa:** o arquivo tem 0,25 s de sobra em cada ponta; `MUSIC.span` em `sound.ts` é a duração do loop.
- **Ruído (`sound.ts`):** feito por código, uns 20 dB abaixo da música (`NOISE`).
- **Viagens:** "um ruido muito leve e com tonalidade calma que nem a musica". `passage()` em `sound.ts`: ar que passa e um acorde aberto em ré sustenido menor, o tom da música, sem ataque. As duas primeiras versões não se ouviam: o acorde caía nas notas graves da própria música. Agora fica uma oitava acima, com o sopro entre 400 e 1150 Hz, passa uns 12 dB da música no auge (`MOVE`) e se desfaz em uns 3 s.
- **Começa ligado, baixo:** `START` em `volume.ts`. A música baixa e é preparada na abertura da página. Vindo de um clique no site, toca sozinha; pelo endereço direto, só no primeiro clique, toque ou tecla, por regra dos navegadores.
- **Controle (`volume.ts`):** o clique abre a barra; com ela aberta, corta. Some quando o mouse sai, no toque fora, com Esc ou Tab. Aba escondida cala.
- **Projetos:** "retire essas datas": saíram das pedras e das fichas a numeração (03/05) e o ano do Cardex. No site atual nada mudou.
- **HUD:** saiu a contagem (01/18) do canto; ficou só o nome do lugar.
- Candidatas com licença lida na página: Darkeyes Ambient (Rob Cawley), Cyberscapes (CC BY, exige crédito), Nexus Core (CC0), Gloomy Drone Loops (mumusi).

### Fase 5: desempenho, celular e o que fazer quando não dá (28/12/2026)

- **Quatro níveis (`quality.ts`):** alto (sala inteira, até 482 mil barrinhas), médio (220 mil), baixo (120 mil, celular) e mínimo (60 mil), cada um com teto de DPR e de px do buffer. O brief pedia 120 mil no médio: com isso o concreto virava poeira, e o chip fraco tinha folga. Com menos barrinhas, cada uma engrossa. Letras nunca saem.
- **Escolha e ajuste:** o nível vem do nome da placa, do toque e da memória. Com a câmera parada, abaixo de 50 fps (29 no celular) desce um. Se descer tudo não adiantar, quem segura é o aparelho (economia de bateria, tela de 30 Hz), e volta à imagem boa. Nunca sobe além do nível da abertura.
- **Medidas, ms por quadro na sala mais pesada:** RX 7900 GRE, alto, 1,0 em 1440x900; chip integrado do Ryzen 9 7900X, médio, 10,4 em 1080p (60 fps pedem 16,7). Em 4K o chip integrado desce para o baixo e estabiliza perto de 60 fps. 7 a 13 draw calls. Dá para repetir no chip fraco com `--use-adapter-luid` no Chrome.
- **Carregamento:** 191 KB gzip de JS no modo; a página principal continua sem Three.js. Celular médio simulado (CPU 4x mais lenta, 4G): sala pronta em 1,6 s; pausas de até 0,8 s ao entrar numa sala nova, com a tela já preta. A montagem ficou uns 30% mais rápida, com as salas idênticas byte a byte.
- **`main.ts` virou porta de entrada:** sem WebGL 2, ou se a sala falhar, aparece um recado curto com "Voltar ao site", sem baixar o Three.js nem a música. A sala está em `start.ts`.
- **Movimento reduzido:** imagem parada e viagem como corte com fade. Placa perdida e recuperada volta a desenhar.
- **`?debug`** mostra FPS, nível, barrinhas e draw calls; `?q=0..3` fixa o nível.
- **Falta:** medir num iPhone de verdade. Giroscópio (opcional no brief) não foi feito.

### Fase 6: botão no site, conectar e desconectar (28/12/2026)

- **Pedido:** botão "visivel logo ao abrir o site"; na entrada, os pontos da tela "se juntando [...] depois se transformam no ambiente virtual"; na saída, "um efeito de glitch e os pontos se juntando, depois eles se separam e viram os suminagashis".
- **Botão:** à direita do nome, nos lugares que o Gabriel circulou, com uma descrição curta, "ja que cyberespaço nao é muito bem entendido". Em telas a partir de 2200 px ele sai da coluna e fica ao lado do nome inteiro; abaixo disso, ao lado da segunda linha; no celular, ao lado das três linhas. Conferido em 16 larguras, de 320 a 2560 px, sem encostar no nome.
- **O anel (`crossing.ts`):** as duas páginas continuam separadas. Uma termina num anel de pontos e a outra começa nele, com os mesmos pontos (sorteio de semente fixa) e no mesmo giro (`sessionStorage`). `blocking="render"` no script segura a imagem da página anterior até a nova desenhar.
- **Giro para um lado só:** "deixe eles girando para o mesmo lado [...] no connect tbm". Os pontos andam em raio e ângulo, sempre no sentido do anel, na ida e na volta. Antes uma torção ia e voltava no meio do voo, e as rotas em linha reta cruzavam o centro.
- **Volta (`scatter` em `ink/shaders.ts`):** o anel solta cinco ondas, como gotas de suminagashi. Cada ponto pousa quando a onda passa pelo lugar dele, então a tinta e as letras aparecem desenhadas de dentro para fora. A versão anterior soltava uns 100 mil pontos de uma vez e virava uma mancha branca.
- **O site piscava antes de se formar:** a página nascia visível e a transição de opacidade partia daí. Agora nasce escondida (`is-arriving`). A tinta também é adiantada um pouco por quadro (`warmupGently`), com a imagem do anel (`veil.ts`) girando por cima: a maior pausa na volta caiu de 0,62 s para 0,4 s abrindo o site pela primeira vez, e é de 0,27 s para quem veio dele, com o anel na tela.
- **Quando não dá:** movimento reduzido, sem WebGL 2 ou Ctrl+clique, o botão é um link comum. Os botões Voltar e Avançar do navegador refazem a animação.
- **"Rolar" no celular:** "fica muito distante do final do texto". Agora fica a 24 px do fim de cada seção. No carrossel a altura segue o projeto da tela (`--current-h`, em `carousel.ts`), e não a do mais comprido, que deixava até uns 500 px vazios. No PC nada mudou.
- **Celular nítido:** no iPhone "esse filtro deixou tudo borrado, as fotos ficaram totalmente borradas". Não era o acabamento: o nível baixo, dado a todo celular, desenhava 1 px por px de CSS numa tela de 3, e a imagem era esticada três vezes. O celular agora tem tetos próprios (`tiersFor`, em `quality.ts`): 2,5 px no nível em que abre e 1,5 no último; o que se economiza são barrinhas. Na placa integrada do PC, o quadro foi de 3-5 ms para 6-9 ms.
- **Texto primeiro:** "reduza os efeitos dos traços brancos na tela quando se tem uma escrita na frente". Na montagem de cada sala, `clear.ts` acha os fios, a poeira e a chuva que passam na frente das letras, vistas de cada ponto, e tira. As letras não tremem mais, e as gotas do Alerta Enchente quase somem sobre o texto.
- **Menos paradas:** "precisamos focar em poupar tempo". Projetos vai direto ao corredor, e Fotografia direto às Fotos 1 e 2, também a partir do Sobre. São 15 pontos de vista, não 18.
- **Som na abertura:** no celular ele só começava no primeiro toque dentro da sala, porque o navegador libera som só na página que recebeu o toque. O botão agora abre a sala numa moldura de tela cheia, na mesma página (`host.ts`), e o toque nele já libera o som. O endereço muda para `/deep-dive.html`; Voltar e Avançar recarregam no lugar certo. Quem abre esse endereço direto ainda precisa de um toque.
- **Zoom de perto:** "da zoom quando se coloca a camera exatamente em uma foto ou texto [...] deixe esse efeito para [...] tela tamanho normal tambem". Na tela larga, ao virar para um lado a câmera é puxada para o meio da foto ou do texto e a lente fecha (`near`, em `views.ts`). Olhar para o chão ou o teto desfaz. Depois: "um movimento menor para lateral ja de zoom", "um pouco mais lento" e, com o mouse no meio, "diminuir um pouco mais rapido". Um terço do caminho até a borda já basta; a ida leva uns 2 s e a volta, metade (`PULL`, `EASE` e `EASE_BACK`, em `rig.ts`). Com o mouse embaixo a câmera não é puxada, para os marcadores não fugirem dele. Com o celular deitado a lente fecha menos, para o texto ficar acima do botão de voltar.
- **Letras cheias:** "esse filtro ainda esta deixando a leitura complicada [...] deixe mais facil a leitura". As letras continuam feitas de tiras em pé, mas agora são 15 por letra, encostadas e com quase a mesma luz. Saíram as frestas, as palavras mais apagadas que as outras, a base escura e a oscilação do brilho. Nenhum pedaço quebrado da pedra pende sobre o título (cobria o "Stack" do Alerta Enchente).
- **Leitura no iPhone:** com uma captura do Safari, "no telefone ainda fica um pouco borrado, dificultando a leitura". Eram três coisas. A imagem era desenhada a 2,5 px por px de CSS e esticada até 3: agora é 3, e só o último nível de qualidade baixa. Os traços das letras engrossavam até 1 px de CSS e fechavam o miolo delas, e a névoa as deixava cinza: agora vão até 1 px da tela, com um terço da névoa. E as barras do Safari encurtam a tela (393×660, não 393×852), o que encolhia o texto e o punha atrás dos nomes dos caminhos: a lente agora se ajusta ao tamanho de cada texto (`box`, em `views.ts`) e ao espaço livre entre os botões (`fitted`, em `rig.ts`), e os caminhos dos lados descem para baixo dele. Conferido em 393×660, 390×844, 375×553 e com o celular deitado.
- **Falta:** ver esta versão no iPhone.
