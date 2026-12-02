/**
 * Cada imagem num .reveal-frame (fotos da seção 04 e imagens dos projetos)
 * surge como pontos, amostrando a luminância da imagem, e se
 * resolve na imagem real ao entrar na tela. Ao rolar de volta para cima, junto
 * com o claro da seção que recua, ela faz o caminho inverso quando sai pela
 * borda de baixo: a foto vira pontos e os pontos se apagam. Descendo, a foto
 * que sai por cima fica como está. Funciona com qualquer imagem e proporção:
 * a amostragem recorta como object-fit: cover. Sem imagem (bloco cinza) os
 * pontos são uniformes. Com prefers-reduced-motion a foto aparece uma vez e fica.
 */

const CELL = 3; // px CSS por célula de amostragem
const APPEAR_DOTS_MS = 700; // pontos se formando
const APPEAR_FADE_MS = 700; // cruzamento pontos -> foto
const HIDE_FADE_MS = 900; // cruzamento foto -> pontos
const HIDE_DOTS_MS = 900; // pontos se apagando
const VISIBLE_RATIO = 0.35; // fração da foto na tela para aparecer / sumir

interface Dot {
  x: number;
  y: number;
}

type Phase = 'hidden' | 'appearing' | 'shown' | 'hiding';

interface State {
  phase: Phase;
  token: number;
}

function luminanceOf(media: HTMLImageElement | null, cols: number, rows: number): Float32Array | null {
  if (!media) return null;
  const off = document.createElement('canvas');
  off.width = cols;
  off.height = rows;
  const ctx = off.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  // Recorte como object-fit: cover.
  const iw = media.naturalWidth || 1;
  const ih = media.naturalHeight || 1;
  const scale = Math.max(cols / iw, rows / ih);
  const dw = iw * scale;
  const dh = ih * scale;
  try {
    ctx.drawImage(media, (cols - dw) / 2, (rows - dh) / 2, dw, dh);
    const data = ctx.getImageData(0, 0, cols, rows).data;
    const lum = new Float32Array(cols * rows);
    for (let i = 0; i < cols * rows; i++) {
      lum[i] = (0.2126 * data[i * 4] + 0.7152 * data[i * 4 + 1] + 0.0722 * data[i * 4 + 2]) / 255;
    }
    return lum;
  } catch {
    return null; // imagem de outra origem sem CORS: cai nos pontos uniformes
  }
}

function buildDots(lum: Float32Array | null, cols: number, rows: number): Dot[] {
  const dots: Dot[] = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const l = lum ? lum[y * cols + x] : 0.5;
      const p = Math.pow(1 - l, 1.4) * 0.92;
      if (Math.random() < p) dots.push({ x: (x + Math.random()) * CELL, y: (y + Math.random()) * CELL });
    }
  }
  // Ordem aleatória: a foto se forma de uma vez, não de cima para baixo.
  for (let i = dots.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [dots[i], dots[j]] = [dots[j], dots[i]];
  }
  return dots;
}

async function waitImage(img: HTMLImageElement): Promise<void> {
  if (img.complete && img.naturalWidth > 0) return;
  try {
    await img.decode();
  } catch {
    await new Promise<void>((resolve) => {
      img.addEventListener('load', () => resolve(), { once: true });
      img.addEventListener('error', () => resolve(), { once: true });
    });
  }
}

/** Pontos da foto no tamanho atual do quadro, prontos para desenhar. */
async function prepareDots(frame: HTMLElement): Promise<{ dots: Dot[]; canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null> {
  const img = frame.querySelector<HTMLImageElement>('img');
  const rect = frame.getBoundingClientRect();
  const cols = Math.max(1, Math.ceil(rect.width / CELL));
  const rows = Math.max(1, Math.ceil(rect.height / CELL));
  if (img) await waitImage(img);
  const dots = buildDots(img && img.naturalWidth > 0 ? luminanceOf(img, cols, rows) : null, cols, rows);

  const canvas = document.createElement('canvas');
  canvas.className = 'reveal-dots';
  canvas.setAttribute('aria-hidden', 'true');
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(rect.width * dpr);
  canvas.height = Math.round(rect.height * dpr);
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.scale(dpr, dpr);
  ctx.fillStyle = getComputedStyle(frame).color;
  return { dots, canvas, ctx };
}

const DOT = 1.5;

function clearDots(frame: HTMLElement): void {
  for (const c of frame.querySelectorAll('.reveal-dots')) c.remove();
}

/** Anima de 0 a 1 em `ms`, chamando `draw(t)`; para se o token mudar. */
function animate(state: State, token: number, ms: number, draw: (t: number) => void): Promise<boolean> {
  return new Promise((resolve) => {
    const t0 = performance.now();
    const step = (now: number): void => {
      if (state.token !== token) {
        resolve(false);
        return;
      }
      const t = Math.min((now - t0) / ms, 1);
      draw(t);
      if (t < 1) requestAnimationFrame(step);
      else resolve(true);
    };
    requestAnimationFrame(step);
  });
}

const wait = (state: State, token: number, ms: number): Promise<boolean> =>
  new Promise((resolve) => window.setTimeout(() => resolve(state.token === token), ms));

/** Pontos se formam e depois cruzam para a foto. */
async function appear(frame: HTMLElement, state: State): Promise<void> {
  const token = ++state.token;
  state.phase = 'appearing';
  clearDots(frame);
  frame.classList.remove('is-resolved');

  const prep = await prepareDots(frame);
  if (state.token !== token) return;
  if (!prep) {
    frame.classList.add('is-resolved');
    state.phase = 'shown';
    return;
  }
  const { dots, canvas, ctx } = prep;
  frame.append(canvas);

  let drawn = 0;
  const ok = await animate(state, token, APPEAR_DOTS_MS, (t) => {
    const target = Math.floor(dots.length * (1 - (1 - t) ** 3));
    for (; drawn < target; drawn++) ctx.fillRect(dots[drawn].x, dots[drawn].y, DOT, DOT);
  });
  if (!ok) return;

  frame.style.setProperty('--photo-fade', `${APPEAR_FADE_MS}ms`);
  frame.classList.add('is-resolved'); // CSS: foto entra, pontos saem
  if (!(await wait(state, token, APPEAR_FADE_MS + 100))) return;
  canvas.remove();
  state.phase = 'shown';
}

/** O caminho de volta: a foto cruza para os pontos e os pontos se apagam. */
async function hide(frame: HTMLElement, state: State): Promise<void> {
  const token = ++state.token;
  const wasShown = state.phase === 'shown';
  state.phase = 'hiding';
  clearDots(frame);

  if (!wasShown) {
    // Ainda se formando: só interrompe.
    frame.classList.remove('is-resolved');
    state.phase = 'hidden';
    return;
  }

  const prep = await prepareDots(frame);
  if (state.token !== token) return;
  if (!prep) {
    frame.classList.remove('is-resolved');
    state.phase = 'hidden';
    return;
  }
  const { dots, canvas, ctx } = prep;
  for (const d of dots) ctx.fillRect(d.x, d.y, DOT, DOT);
  frame.append(canvas); // nasce invisível (is-resolved) e cruza ao tirar a classe
  frame.style.setProperty('--photo-fade', `${HIDE_FADE_MS}ms`);
  void canvas.offsetWidth;
  frame.classList.remove('is-resolved');
  if (!(await wait(state, token, HIDE_FADE_MS))) return;

  let erased = 0;
  const ok = await animate(state, token, HIDE_DOTS_MS, (t) => {
    const target = Math.floor(dots.length * (t * t * t));
    for (; erased < target; erased++) ctx.clearRect(dots[erased].x - 0.5, dots[erased].y - 0.5, DOT + 1, DOT + 1);
  });
  if (!ok) return;
  canvas.remove();
  state.phase = 'hidden';
}

export function initPhotoReveals(): void {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const frames = document.querySelectorAll<HTMLElement>('.reveal-frame');
  if (frames.length === 0) return;

  if (reduced) {
    // Aparece uma vez e fica.
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          io.unobserve(e.target);
          e.target.classList.add('is-resolved');
        }
      },
      { threshold: 0.1 },
    );
    for (const f of frames) io.observe(f);
    return;
  }

  const states = new WeakMap<Element, State>();
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        const frame = e.target as HTMLElement;
        let state = states.get(frame);
        if (!state) {
          state = { phase: 'hidden', token: 0 };
          states.set(frame, state);
        }
        const visible = e.isIntersecting && e.intersectionRatio >= VISIBLE_RATIO;
        // Fora da tela por baixo: o usuário rolou para cima e o claro recuou.
        const below = e.boundingClientRect.top > (e.rootBounds?.height ?? window.innerHeight) / 2;
        if (visible && (state.phase === 'hidden' || state.phase === 'hiding')) void appear(frame, state);
        else if (!visible && below && (state.phase === 'shown' || state.phase === 'appearing')) void hide(frame, state);
      }
    },
    { threshold: [0, VISIBLE_RATIO] },
  );
  for (const f of frames) io.observe(f);
}
