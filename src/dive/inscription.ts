/**
 * Escrita na pedra: texto de verdade, na fonte do site, feito de barrinhas.
 * Cada letra é cortada em tiras verticais e cada trecho com tinta vira uma
 * barrinha. As tiras se encostam e têm quase a mesma luz: ler vem antes do efeito.
 */
import { hash2 } from './noise';

export const FONT = '500 100px "JetBrains Mono"';
/** Tiras por letra, e a largura da letra em relação ao corpo (fonte mono) */
const STRIPS = 15;
const ADVANCE = 0.6;
const PX = 6; // px por tira no desenho de amostra
const EM = (STRIPS * PX) / ADVANCE;
const FOOT = 1.05; // linha de base, em corpos a partir do topo
const CAP = 0.73; // altura das maiúsculas da JetBrains Mono, em corpos
/**
 * Letras de canto redondo que viram esquadro. D, B, P e R ficam como na fonte:
 * sem o canto, o D viraria um O.
 */
const SQUARE = /[CGJOQSUÇÓÔÕÚ0235689]/;
/** Luz do texto e a dos links, mais claros */
const TEXT_LIGHT = 0.95;
const LINK_LIGHT = 2;
/** Largura da tira em relação ao passo: um pouco mais que ele, para não abrir fresta */
const FILL = 1.06;
const CORNER = 0.14; // até onde uma ponta é puxada para o topo ou para a base

export interface Line {
  text: string;
  /** 1 é o corpo normal; títulos usam 2 */
  scale?: number;
  /** Linha de links: letras mais claras e sublinhadas; três espaços separam dois links */
  link?: boolean;
}

export interface Mark {
  /** Metros a partir da borda esquerda, e do topo do texto até o pé da linha */
  x: number;
  y: number;
  /** Altura da base da barrinha acima do pé da linha */
  up: number;
  w: number;
  h: number;
  light: number;
  red: boolean;
  /** Barrinha apagada no fim da linha: dá textura, pode faltar no celular */
  dust: boolean;
}

/** Trechos com tinta de uma letra: [tira, topo, base], em corpos (em). */
type Run = [number, number, number];

const cache = new Map<string, Run[]>();
let ctx: CanvasRenderingContext2D | null = null;

/** Letra em tiras. `cut` traça a diagonal dentro do O, que o separa do zero. */
function runsOf(char: string, cut: boolean): Run[] {
  const slashed = cut && /[OÓÔÕ]/.test(char);
  const key = slashed ? `${char}/` : char;
  const known = cache.get(key);
  if (known) return known;
  const w = STRIPS * PX;
  const h = Math.ceil(EM * 1.4);
  if (!ctx) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    ctx = c.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('Canvas 2D indisponível para desenhar a escrita');
    ctx.font = FONT.replace('100px', `${EM}px`);
    ctx.textBaseline = 'alphabetic';
  }
  ctx.clearRect(0, 0, w, h);
  ctx.fillText(char, 0, EM * FOOT);
  const roof = FOOT - CAP;
  const data = ctx.getImageData(0, 0, w, h).data;
  const runs: Run[] = [];
  for (let s = 0; s < STRIPS; s++) {
    let top = -1;
    for (let y = 0; y <= h; y++) {
      let ink = 0;
      if (y < h) for (let i = 0; i < PX; i++) ink += data[(y * w + s * PX + i) * 4 + 3];
      const on = ink > PX * 255 * 0.45;
      if (on && top < 0) top = y;
      else if (!on && top >= 0) {
        if (y - top > 2) runs.push([s, top / EM, y / EM]);
        top = -1;
      }
    }
  }
  if (SQUARE.test(char)) {
    for (const run of runs) {
      if (run[1] > roof - 0.02 && run[1] < roof + CORNER) run[1] = roof;
      if (run[2] < FOOT + 0.02 && run[2] > FOOT - CORNER) run[2] = FOOT;
    }
  }
  if (slashed) {
    // Uma barrinha por tira do miolo, subindo da esquerda para a direita.
    for (let s = 5; s <= 9; s++) {
      const mid = FOOT - CAP * (0.5 + 0.1 * (s - 7));
      runs.push([s, mid - 0.06, mid + 0.06]);
    }
  }
  cache.set(key, runs);
  return runs;
}

/** Quebra o texto em linhas de até `cols` letras, sem cortar palavras. */
export function wrap(text: string, cols: number): Line[] {
  const out: string[] = [];
  let line = '';
  for (const word of text.replace(/\s+/g, ' ').trim().split(' ')) {
    if (line && line.length + 1 + word.length > cols) {
      out.push(line);
      line = word;
    } else line = line ? `${line} ${word}` : word;
  }
  if (line) out.push(line);
  // Separador que sobrou no fim da linha não diz nada na pedra.
  return out.map((text) => ({ text: text.replace(/ ·$/, '') }));
}

/** Altura de uma linha de corpo 1, em metros */
const leadingOf = (cols: number, width: number): number => (width / cols / ADVANCE) * 1.5;

/** Distância do topo do texto ao topo da linha `r`, em metros. */
export const rowTop = (lines: Line[], r: number, cols: number, width: number): number =>
  lines.slice(0, r).reduce((y, { text, scale = 1 }) => y + leadingOf(cols, width) * scale * (text ? 1 : 0.6), 0);

/**
 * Escreve as linhas numa área de `cols` letras e `width` metros. `red` é a
 * única palavra em vermelho, como a rubrica das inscrições antigas.
 */
export function inscribe(lines: Line[], cols: number, width: number, red: string, seed: number): Mark[] {
  const marks: Mark[] = [];
  const advance = width / cols;
  let painted = false;
  for (const [r, { text, scale = 1, link }] of lines.entries()) {
    const y = rowTop(lines, r, cols, width);
    const adv = advance * scale;
    const em = adv / ADVANCE;
    const strip = adv / STRIPS;
    let col = 0;
    // No e-mail o O fica limpo, para ninguém ler um zero.
    const cut = !text.includes('@');
    const words = text.toUpperCase().split(' ');
    for (const [i, word] of words.entries()) {
      const isRed = !painted && word.replace(/[^\p{L}]/gu, '') === red;
      if (isRed) painted = true;
      const power = link ? LINK_LIGHT : TEXT_LIGHT;
      if (link) {
        // Um espaço só ainda é o mesmo link; mais de um separa dois.
        const joined = word && words[i + 1] ? 1 : 0;
        for (let s = 0; s < (word.length + joined) * STRIPS; s++) {
          marks.push({ x: col * adv + (s + 0.5) * strip, y: y + FOOT * em, up: -0.24 * em, w: strip * FILL, h: 0.07 * em, light: power, red: false, dust: false });
        }
      }
      for (const char of word) {
        for (const [s, a, b] of runsOf(char, cut)) {
          const n = hash2(col * STRIPS + s, r * 7 + seed);
          marks.push({ x: col * adv + (s + 0.5) * strip, y: y + FOOT * em, up: (FOOT - b) * em, w: strip * FILL, h: (b - a) * em, light: power * (1 + 0.08 * n), red: isRed, dust: false });
        }
        col++;
      }
      col++;
    }
    // Resto da linha: sinal quase apagado.
    if (text && scale === 1) {
      for (let x = (col + 0.5) * STRIPS; x < cols * STRIPS; x += STRIPS / 6) {
        if (hash2(Math.floor((x / STRIPS) * 1.3) + seed, r + 50) < 0.45) continue;
        const n = hash2(x + seed, r + 90);
        marks.push({ x: x * strip, y: y + FOOT * em, up: 0, w: adv / 11, h: em * (0.4 + 0.35 * n), light: 0.05 + 0.06 * n, red: false, dust: true });
      }
    }
  }
  return marks;
}
