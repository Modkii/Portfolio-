/**
 * Tinta do site: um canvas fixo atrás da página inteira. As partículas vivem
 * em px do documento e acompanham o conteúdo ao rolar; os blocos marcados
 * com data-island viram ilhas que o fluxo contorna, os marcados com
 * data-quiet só ficam com menos pontos por trás. Faixas de pontos nascem na
 * linha de cima de cada seção quando ela entra na tela.
 */
import { DEFAULT_PARAMS, InkEngine, type Rect } from './ink/engine';
import { mountPanel } from './ink/panel';

export function initSiteInk(): InkEngine | null {
  if (!InkEngine.isSupported()) return null;

  const canvas = document.createElement('canvas');
  canvas.className = 'site-ink';
  canvas.setAttribute('aria-hidden', 'true');
  document.body.prepend(canvas);

  const engine = new InkEngine(canvas, {
    mode: 'dark',
    autoDrops: true,
    params: DEFAULT_PARAMS,
    poolSize: 1 << 19,
  });

  // Ilhas e zonas quietas, em px do documento ----------------------------
  const docRect = (el: Element, pad: number): Rect => {
    const r = el.getBoundingClientRect();
    return { x: r.left - pad, y: r.top + window.scrollY - pad, w: r.width + pad * 2, h: r.height + pad * 2 };
  };
  const measure = (): void => {
    const islands = Array.from(document.querySelectorAll('[data-island]')).map((el) => docRect(el, 12));
    const quiet = Array.from(document.querySelectorAll('[data-quiet]')).map((el) => docRect(el, 10));
    engine.setIslands(islands, { margin: 36, push: 50, keep: 0.15, feather: 24 });
    engine.setQuietZones(quiet, 0.3, 28);
  };
  let measureRaf = 0;
  const scheduleMeasure = (): void => {
    cancelAnimationFrame(measureRaf);
    measureRaf = requestAnimationFrame(measure);
  };
  measure();
  document.fonts?.ready.then(scheduleMeasure).catch(() => undefined);
  window.addEventListener('load', scheduleMeasure);
  new ResizeObserver(scheduleMeasure).observe(document.body);

  // Scroll ---------------------------------------------------------------
  const onScroll = (): void => engine.setScroll(window.scrollY);
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  // Ponteiro: sopro ao passar, gota ao clicar no fundo ------------------------
  const isUi = (t: EventTarget | null): boolean =>
    t instanceof Element &&
    t.closest('a, button, input, label, select, textarea, .nav, .ink-panel, [data-island], [data-quiet], h1, h2, h3, p, li, dt, dd, figure, img') !== null;
  window.addEventListener('pointermove', (e) => {
    if (e.target instanceof Element && e.target.closest('.ink-panel')) return;
    engine.pointer(e.clientX, e.clientY + window.scrollY);
  });
  window.addEventListener('pointerdown', (e) => {
    if (isUi(e.target)) return;
    const x = e.clientX;
    const y = e.clientY + window.scrollY;
    engine.pointer(x, y);
    engine.sequence(x, y, 0.7 + Math.random() * 0.6);
  });
  document.documentElement.addEventListener('pointerleave', () => engine.pointerLeave());
  window.addEventListener('blur', () => engine.pointerLeave());

  // Faixas de pontos na linha de cima de cada seção, quando ela entra na tela --
  const released = new WeakSet<Element>();
  const io = new IntersectionObserver(
    (entries) => {
      for (const en of entries) {
        if (!en.isIntersecting || released.has(en.target)) continue;
        released.add(en.target);
        const top = en.target.getBoundingClientRect().top + window.scrollY;
        const w = window.innerWidth;
        const h = window.innerHeight;
        engine.band(w * (0.3 + Math.random() * 0.4), top, w * 0.3, 44 + Math.random() * 20);
        engine.band(w * (0.2 + Math.random() * 0.6), top + 22, w * 0.18, 26, 0.3);
        // Uma gota dentro da seção, para a tinta circular entre os blocos.
        engine.sequence(w * (0.45 + Math.random() * 0.4), top + h * (0.45 + Math.random() * 0.3), 0.8 + Math.random() * 0.4, 0.8);
      }
    },
    { rootMargin: '0px 0px -8% 0px', threshold: 0 },
  );
  for (const s of document.querySelectorAll('main .section, footer.section')) io.observe(s);

  mountPanel(engine, {
    title: 'Tinta do site',
    hidden: true,
    modes: false,
    dropAt: () => [
      window.innerWidth * (0.2 + Math.random() * 0.6),
      window.scrollY + window.innerHeight * (0.2 + Math.random() * 0.6),
    ],
  });

  // A gota de abertura do hero: à direita do título, logo depois da primeira pintura.
  engine.start();
  window.setTimeout(() => {
    const hero = document.getElementById('inicio');
    if (!hero) return;
    const r = hero.getBoundingClientRect();
    engine.sequence(r.width * 0.66, r.top + window.scrollY + r.height * 0.42, 1.4);
  }, 400);

  return engine;
}
