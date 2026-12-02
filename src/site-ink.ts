/**
 * Tinta do site: um canvas fixo atrás da página inteira. As partículas vivem
 * em px do documento e acompanham o conteúdo ao rolar; os blocos marcados
 * com data-island viram ilhas que o fluxo contorna, os marcados com
 * data-quiet só ficam com menos pontos por trás, e as seções com
 * data-theme="light" viram faixas claras em que os pontos ficam cinza claro.
 *
 * A tinta é uma corrente só: poucas gotas, cada uma perto da anterior, que
 * vai descendo a página conforme as seções entram na tela. Nada reinicia
 * de seção para seção.
 */
import { DEFAULT_PARAMS, InkEngine, type Rect } from './ink/engine';
import { mountPanel } from './ink/panel';

const rand = (a: number, b: number): number => a + Math.random() * (b - a);
const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));

export function initSiteInk(): InkEngine | null {
  if (!InkEngine.isSupported()) return null;

  const canvas = document.createElement('canvas');
  canvas.className = 'site-ink';
  canvas.setAttribute('aria-hidden', 'true');
  document.body.prepend(canvas);
  document.documentElement.classList.add('has-ink');

  const engine = new InkEngine(canvas, {
    mode: 'dark',
    autoDrops: false,
    params: DEFAULT_PARAMS,
    poolSize: 1 << 19,
  });

  // Ilhas, zonas quietas e faixas claras, em px do documento ------------------
  const docRect = (el: Element, pad: number): Rect => {
    const r = el.getBoundingClientRect();
    return { x: r.left - pad, y: r.top + window.scrollY - pad, w: r.width + pad * 2, h: r.height + pad * 2 };
  };
  const measure = (): void => {
    const islands = Array.from(document.querySelectorAll('[data-island]')).map((el) => docRect(el, 12));
    const quiet = Array.from(document.querySelectorAll('[data-quiet]')).map((el) => docRect(el, 10));
    const light = Array.from(document.querySelectorAll('[data-theme="light"]')).map((el) => {
      const r = docRect(el, 0);
      return { x: 0, y: r.y, w: window.innerWidth, h: r.h };
    });
    engine.setIslands(islands, { margin: 36, push: 50, keep: 0.15, feather: 24 });
    engine.setQuietZones(quiet, 0.3, 28);
    engine.setLightZones(light);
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

  // A corrente de tinta: cada gota nasce perto da anterior ---------------------
  const anchor = { x: window.innerWidth * 0.66, y: window.innerHeight * 0.5 };
  const dropNear = (scale: number, yMin: number, yMax: number): void => {
    const w = window.innerWidth;
    const x = clamp(anchor.x + rand(-260, 260), w * 0.12, w * 0.88);
    const y = clamp(anchor.y + rand(140, 380), yMin, yMax);
    engine.sequence(x, y, scale);
    anchor.x = x;
    anchor.y = y;
  };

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
    engine.sequence(x, y, rand(0.7, 1.3));
    anchor.x = x;
    anchor.y = y;
  });
  document.documentElement.addEventListener('pointerleave', () => engine.pointerLeave());
  window.addEventListener('blur', () => engine.pointerLeave());

  // Uma gota por seção, perto da corrente, quando a seção entra na tela ---------
  const released = new WeakSet<Element>();
  const io = new IntersectionObserver(
    (entries) => {
      for (const en of entries) {
        if (!en.isIntersecting || released.has(en.target)) continue;
        released.add(en.target);
        const top = en.target.getBoundingClientRect().top + window.scrollY;
        const h = window.innerHeight;
        // Se a corrente ficou para trás, ela pula para perto da seção nova.
        if (anchor.y < top - h * 0.6) anchor.y = top - h * 0.25;
        dropNear(rand(0.85, 1.15), top + 80, top + h * 0.75);
      }
    },
    { rootMargin: '0px 0px -8% 0px', threshold: 0 },
  );
  for (const s of document.querySelectorAll('main .section, footer.section')) io.observe(s);

  // De tempos em tempos, uma gota menor junto da corrente, só onde o leitor está.
  const tick = (): void => {
    const top = window.scrollY;
    const h = window.innerHeight;
    if (anchor.y < top - 200 || anchor.y > top + h + 200) {
      anchor.y = top + h * rand(0.25, 0.55);
    }
    dropNear(rand(0.6, 0.9), top + 60, top + h - 60);
    window.setTimeout(tick, rand(18000, 30000));
  };
  window.setTimeout(tick, rand(14000, 20000));

  mountPanel(engine, {
    title: 'Tinta do site',
    hidden: true,
    modes: false,
    dropAt: () => [anchor.x, clamp(anchor.y, window.scrollY, window.scrollY + window.innerHeight)],
  });

  // A abertura: uma gota grande à direita do título e uma companheira menor.
  engine.start();
  window.setTimeout(() => {
    const hero = document.getElementById('inicio');
    const r = hero?.getBoundingClientRect();
    const w = window.innerWidth;
    anchor.x = w * 0.66;
    anchor.y = r ? r.top + window.scrollY + r.height * 0.42 : window.innerHeight * 0.45;
    engine.sequence(anchor.x, anchor.y, 1.4);
    engine.sequence(clamp(anchor.x - 320, w * 0.15, w * 0.85), anchor.y + 220, 0.75, 1.6);
  }, 400);

  return engine;
}
