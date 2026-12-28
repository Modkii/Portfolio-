/**
 * Carrossel horizontal dos projetos: um card no centro e um de cada lado.
 * O central mostra texto e imagem; os laterais mostram só a imagem, ainda em
 * pontos; os demais esperam fora da vista. Ao trocar, a imagem que chega ao
 * centro se resolve dos pontos e a que entra pela lateral se forma em pontos,
 * com a mesma amostragem das fotos (src/photo-reveal.ts). Navega por botões,
 * setas do teclado, arraste/swipe e clique no card lateral. É circular.
 */
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { createDotFrame, type DotMode } from './photo-reveal';

const SWIPE_PX = 48; // arraste mínimo para trocar
const NARROW = matchMedia('(max-width: 47.9375em)'); // aqui a altura segue o card atual
const VISIBLE_RATIO = 0.25; // fração do carrossel na tela para acordar

const pad2 = (n: number): string => String(n).padStart(2, '0');

function setup(root: HTMLElement): void {
  const stage = root.querySelector<HTMLElement>('.carousel__stage');
  const cards = Array.from(root.querySelectorAll<HTMLElement>('.carousel__track > .project'));
  const count = root.querySelector<HTMLElement>('[data-carousel-count]');
  const status = root.querySelector<HTMLElement>('[data-carousel-status]');
  const n = cards.length;
  if (!stage || n === 0) return;

  const frames = cards.map((c) => {
    const f = c.querySelector<HTMLElement>('.reveal-frame');
    return f ? createDotFrame(f) : (): void => undefined;
  });
  let current = 0;
  let awake = false;

  /** Distância circular do card i ao atual: 0, ±1, ±2... */
  const offset = (i: number): number => {
    let d = (((i - current) % n) + n) % n;
    if (d > n / 2) d -= n;
    return d;
  };

  let height = 0;
  let settle = 0;
  /** Passa ao CSS a altura do card atual; o que vem depois do carrossel anda junto. */
  const fit = (): void => {
    const h = cards[current].offsetHeight;
    if (h === height) return;
    height = h;
    root.style.setProperty('--current-h', `${h}px`);
    if (!NARROW.matches) return;
    // As entradas de texto mais abaixo mudaram de lugar.
    window.clearTimeout(settle);
    settle = window.setTimeout(() => ScrollTrigger.refresh(), 800);
  };

  const render = (announce: boolean): void => {
    cards.forEach((card, i) => {
      const o = offset(i);
      const pos = Math.abs(o) <= 1 ? o : Math.sign(o) * 2;
      card.dataset.pos = String(pos);
      const isCurrent = o === 0;
      card.classList.toggle('is-current', isCurrent);
      // Fora do centro: fora do foco e do leitor de tela; o clique cai no palco.
      card.inert = !isCurrent;
      const mode: DotMode = !awake ? 'hidden' : isCurrent ? 'photo' : Math.abs(o) === 1 ? 'dots' : 'hidden';
      frames[i](mode);
    });
    fit();
    if (count) count.textContent = `${pad2(current + 1)} / ${pad2(n)}`;
    if (announce && status) {
      const title = cards[current].querySelector('.project__title')?.textContent ?? '';
      status.textContent = `Projeto ${current + 1} de ${n}: ${title}`;
    }
  };

  const go = (delta: number): void => {
    current = (((current + delta) % n) + n) % n;
    render(true);
  };

  root.querySelector('[data-carousel-prev]')?.addEventListener('click', () => go(-1));
  root.querySelector('[data-carousel-next]')?.addEventListener('click', () => go(1));

  root.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      go(-1);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      go(1);
    }
  });

  // Arraste (mouse, caneta, dedo). touch-action: pan-y deixa a rolagem vertical.
  let start: { x: number; y: number; id: number } | null = null;
  let dragged = false;
  stage.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    start = { x: e.clientX, y: e.clientY, id: e.pointerId };
    dragged = false;
  });
  const end = (e: PointerEvent): void => {
    if (!start || e.pointerId !== start.id) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    start = null;
    if (Math.abs(dx) >= SWIPE_PX && Math.abs(dx) > Math.abs(dy)) {
      dragged = true;
      go(dx < 0 ? 1 : -1);
    }
  };
  stage.addEventListener('pointerup', end);
  // Sem o arrastar nativo de imagens e links, que cancelaria o gesto.
  stage.addEventListener('dragstart', (e) => e.preventDefault());
  stage.addEventListener('pointercancel', () => (start = null));

  // Clique nos cards laterais (inertes): o evento chega ao palco; o lado decide.
  stage.addEventListener('click', (e) => {
    if (dragged) {
      dragged = false;
      e.preventDefault();
      return;
    }
    const target = e.target as HTMLElement;
    if (target.closest('.project.is-current')) return;
    const box = cards[current].getBoundingClientRect();
    if (e.clientX < box.left) go(-1);
    else if (e.clientX > box.right) go(1);
  });
  // Links do card central não disparam no fim de um arraste.
  stage.addEventListener(
    'click',
    (e) => {
      if (dragged && (e.target as HTMLElement).closest('a')) e.preventDefault();
    },
    true,
  );

  render(false);
  root.classList.add('is-ready');
  const sizes = new ResizeObserver(fit);
  for (const card of cards) sizes.observe(card);

  // Os pontos só se formam quando o carrossel entra na tela.
  const io = new IntersectionObserver(
    (entries) => {
      if (!entries.some((e) => e.isIntersecting && e.intersectionRatio >= VISIBLE_RATIO)) return;
      io.disconnect();
      awake = true;
      render(false);
    },
    { threshold: [0, VISIBLE_RATIO] },
  );
  io.observe(root);
}

export function initCarousels(): void {
  for (const root of document.querySelectorAll<HTMLElement>('[data-carousel]')) setup(root);
}
