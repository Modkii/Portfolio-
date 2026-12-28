/**
 * Passagem entre o site e a sala: o que as duas páginas têm em comum.
 *
 * No meio do caminho os pontos formam um anel que gira. Uma página termina
 * nele e a outra começa nele: os mesmos pontos, nos mesmos lugares, com o giro
 * de onde parou. É isso que esconde a troca de página.
 */
import './crossing.css';

/** Giro do anel, em radianos por segundo. Tudo na passagem gira para este lado, sem voltar. */
export const SPIN = 0.9;
/** Pontos por linha nas texturas que levam lugares para os shaders */
export const ROW = 512;

export type Side = 'sala' | 'site';

export interface Ring {
  /** Raio em px CSS; o anel fica no meio da janela */
  r: number;
  /** Lugar de cada ponto, em raios a partir do meio: x0, y0, x1, y1... */
  dots: Float32Array;
}

/** Celular ou máquina modesta: menos pontos, e menores. */
export const isSmall = (): boolean => matchMedia('(max-width: 47.9375em)').matches || (navigator.hardwareConcurrency ?? 8) <= 4;

export const dotSize = (): number => (isSmall() ? 1.25 : 1.5);

/** Anel da janela de agora. O sorteio tem semente fixa: sai igual nas duas páginas. */
export function ringOf(w: number, h: number): Ring {
  const r = Math.round(Math.min(190, Math.max(64, Math.min(w, h) * 0.2)));
  const n = Math.round(r * r * 0.62);
  let seed = 7;
  const rand = (): number => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const dots = new Float32Array(n * 2);
  for (let i = 0; i < n; ) {
    const a = rand() * Math.PI * 2;
    // Borda de dentro nítida, a de fora se desfaz, como uma faixa de tinta.
    const far = rand() < 0.07 ? 0.9 * rand() : 0;
    const out = 0.74 + 0.5 * Math.pow(rand(), 1.6) + far;
    // Três braços: sem eles não se veria o anel girar.
    if (rand() > 0.42 + 0.58 * (0.5 + 0.5 * Math.sin(a * 3 - out * 6))) continue;
    const at = out * (1 + 0.05 * Math.sin(a * 3 + 0.6) + 0.03 * Math.sin(a * 5));
    dots[i * 2] = Math.cos(a) * at;
    dots[i * 2 + 1] = Math.sin(a) * at;
    i++;
  }
  return { r, dots };
}

/** Lugares prontos para uma textura RG32F de ROW colunas. */
export function toRows(dots: Float32Array): { data: Float32Array<ArrayBuffer>; height: number } {
  const height = Math.max(1, Math.ceil(dots.length / 2 / ROW));
  const data = new Float32Array(ROW * height * 2);
  data.set(dots);
  return { data, height };
}

const KEY = 'passagem';

/** Avisa a outra página de que se está chegando pelo anel, e em que giro ele está. */
export function handOver(to: Side, angle: number): void {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ to, angle, at: Date.now() }));
  } catch {
    // Sem armazenamento a outra página só abre do jeito normal.
  }
}

/** Giro do anel, se esta página está sendo aberta pela passagem. Vale uma vez. */
export function takeOver(side: Side): number | null {
  try {
    const { to, angle, at } = JSON.parse(sessionStorage.getItem(KEY) ?? '{}') as { to?: Side; angle?: number; at?: number };
    sessionStorage.removeItem(KEY);
    if (to === side && typeof angle === 'number' && Date.now() - (at ?? 0) < 15_000) return angle;
  } catch {
    // Idem.
  }
  return null;
}

/** O clique é para seguir o link aqui mesmo, e não numa aba nova? */
export const isPlain = (e: MouseEvent): boolean => e.button === 0 && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey;

/** Baixa a outra página e o que ela pede, para a troca ser curta. */
export async function warm(url: string): Promise<void> {
  try {
    const page = new DOMParser().parseFromString(await (await fetch(url)).text(), 'text/html');
    const parts = page.querySelectorAll('script[src], link[rel="modulepreload"], link[rel="stylesheet"]');
    await Promise.all([...parts].map(async (p) => (await fetch(p.getAttribute('src') ?? p.getAttribute('href') ?? '')).arrayBuffer()));
  } catch {
    // Sem rede agora: a própria navegação tenta de novo.
  }
}

/** Recado curto debaixo do anel; devolve como tirar. */
export function caption(text: string, r: number): () => void {
  const el = document.createElement('p');
  el.className = 'crossing-caption';
  el.setAttribute('role', 'status');
  el.textContent = text;
  el.style.setProperty('--ring', `${r}px`);
  document.body.append(el);
  return () => {
    el.classList.add('is-gone');
    setTimeout(() => el.remove(), 400);
  };
}
