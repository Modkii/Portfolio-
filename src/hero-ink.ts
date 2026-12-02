/**
 * Tinta do hero: canvas em tela cheia atrás do título, uma gota abrindo em
 * anéis ao carregar, o cursor como sopro e gotas automáticas de vez em quando.
 */
import { DEFAULT_PARAMS, InkEngine } from './ink/engine';
import { mountPanel } from './ink/panel';

export function initHeroInk(hero: HTMLElement): InkEngine | null {
  if (!InkEngine.isSupported()) return null;

  const canvas = document.createElement('canvas');
  canvas.className = 'hero__ink';
  canvas.setAttribute('aria-hidden', 'true');
  hero.prepend(canvas);

  const engine = new InkEngine(canvas, { mode: 'dark', autoDrops: true, params: DEFAULT_PARAMS });

  const local = (e: PointerEvent): [number, number] => {
    const r = canvas.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };

  window.addEventListener('pointermove', (e) => {
    if (e.target instanceof Element && e.target.closest('.ink-panel')) return;
    const [x, y] = local(e);
    engine.pointer(x, y);
  });
  hero.addEventListener('pointerdown', (e) => {
    // Só no fundo do hero: links e textos continuam clicáveis.
    if (e.target !== hero && e.target !== canvas && !(e.target instanceof Element && e.target.classList.contains('hero__grid'))) return;
    const [x, y] = local(e);
    engine.pointer(x, y);
    engine.sequence(x, y, 0.7 + Math.random() * 0.6);
  });
  document.documentElement.addEventListener('pointerleave', () => engine.pointerLeave());
  window.addEventListener('blur', () => engine.pointerLeave());

  mountPanel(engine, { title: 'Tinta do hero', hidden: true, modes: false });

  // Zonas quietas atrás dos textos pequenos do hero (o título fica sem,
  // só com o contorno: a tinta deve passar por trás dele).
  const quietSelectors = '.hero__corner, .hero__num, .hero__name, .hero__intro, .hero__scroll, .hero__avail';
  const updateQuiet = (): void => {
    const base = canvas.getBoundingClientRect();
    const pad = 10;
    const zones = Array.from(hero.querySelectorAll<HTMLElement>(quietSelectors)).map((n) => {
      const r = n.getBoundingClientRect();
      return { x: r.left - base.left - pad, y: r.top - base.top - pad, w: r.width + pad * 2, h: r.height + pad * 2 };
    });
    engine.setQuietZones(zones, 0.3, 28);
  };
  updateQuiet();
  document.fonts?.ready.then(updateQuiet).catch(() => undefined);
  new ResizeObserver(updateQuiet).observe(hero);

  // A gota de abertura: à direita do título, logo depois da primeira pintura.
  engine.start();
  window.setTimeout(() => {
    const r = canvas.getBoundingClientRect();
    engine.sequence(r.width * 0.66, r.height * 0.42, 1.1);
  }, 400);

  return engine;
}
