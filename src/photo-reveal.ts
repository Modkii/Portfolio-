/**
 * Cada foto surge como pontos, amostrando a luminância da imagem, e se
 * resolve na foto real ao entrar na tela. Funciona com qualquer imagem e
 * proporção: a amostragem recorta como object-fit: cover. Sem imagem (bloco
 * cinza) os pontos são uniformes. Com prefers-reduced-motion a foto aparece.
 */

const CELL = 3; // px CSS por célula de amostragem
const APPEAR_MS = 900;

interface Dot {
  x: number;
  y: number;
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

async function reveal(frame: HTMLElement, reduced: boolean): Promise<void> {
  const img = frame.querySelector<HTMLImageElement>('img');
  if (reduced) {
    frame.classList.add('is-resolved');
    return;
  }

  const rect = frame.getBoundingClientRect();
  const cols = Math.max(1, Math.ceil(rect.width / CELL));
  const rows = Math.max(1, Math.ceil(rect.height / CELL));
  if (img) await waitImage(img);
  const dots = buildDots(img && img.naturalWidth > 0 ? luminanceOf(img, cols, rows) : null, cols, rows);

  const canvas = document.createElement('canvas');
  canvas.className = 'photo__dots';
  canvas.setAttribute('aria-hidden', 'true');
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(rect.width * dpr);
  canvas.height = Math.round(rect.height * dpr);
  frame.append(canvas);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    frame.classList.add('is-resolved');
    return;
  }
  ctx.scale(dpr, dpr);
  ctx.fillStyle = getComputedStyle(frame).color;
  const size = 1.5;

  let drawn = 0;
  const t0 = performance.now();
  const step = (now: number): void => {
    const t = Math.min((now - t0) / APPEAR_MS, 1);
    const eased = 1 - (1 - t) ** 3;
    const target = Math.floor(dots.length * eased);
    for (; drawn < target; drawn++) {
      const d = dots[drawn];
      ctx.fillRect(d.x, d.y, size, size);
    }
    if (t < 1) {
      requestAnimationFrame(step);
      return;
    }
    frame.classList.add('is-resolved');
    canvas.addEventListener('transitionend', () => canvas.remove(), { once: true });
    window.setTimeout(() => canvas.remove(), 1600);
  };
  requestAnimationFrame(step);
}

export function initPhotoReveals(): void {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const frames = document.querySelectorAll<HTMLElement>('.photo__frame');
  if (frames.length === 0) return;
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        io.unobserve(e.target);
        void reveal(e.target as HTMLElement, reduced);
      }
    },
    { rootMargin: '0px 0px -10% 0px', threshold: 0.2 },
  );
  for (const f of frames) io.observe(f);
}
