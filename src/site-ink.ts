/**
 * Tinta do site: um canvas fixo atrás da página inteira. As partículas vivem
 * em px do documento e acompanham o conteúdo ao rolar. A tinta passa por
 * trás de tudo; nos retângulos de texto (data-island e data-quiet) ela só
 * fica mais transparente, para não atrapalhar a leitura. As seções com
 * data-theme="light" viram faixas claras em que os pontos ficam cinza claro.
 *
 * A tinta é uma corrente só, semeada inteira ao abrir: poucas gotas, cada
 * uma perto da anterior, do hero ao rodapé, simuladas por alguns segundos
 * antes da primeira pintura. Nada nasce ao rolar; só o cursor (sopro) e o
 * clique no fundo (gota) mexem na tinta depois.
 */
import { DEFAULT_PARAMS, InkEngine, type Rect } from './ink/engine';

const rand = (a: number, b: number): number => a + Math.random() * (b - a);
const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));

/**
 * Caixa do que se vê num bloco: a união das caixas dos textos (glifos, não
 * as linhas de bloco inteiras que o SplitText cria) e das imagens. Cai na
 * caixa do elemento se não houver nada.
 */
function contentBox(el: HTMLElement): DOMRect {
  let left = Infinity;
  let top = Infinity;
  let right = -Infinity;
  let bottom = -Infinity;
  const add = (r: DOMRect): void => {
    if (r.width <= 0 || r.height <= 0) return;
    left = Math.min(left, r.left);
    top = Math.min(top, r.top);
    right = Math.max(right, r.right);
    bottom = Math.max(bottom, r.bottom);
  };
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (!n.textContent?.trim()) continue;
    range.selectNodeContents(n);
    add(range.getBoundingClientRect());
  }
  for (const m of el.querySelectorAll('img, .placeholder, .photo__frame')) add(m.getBoundingClientRect());
  if (left === Infinity) return el.getBoundingClientRect();
  return new DOMRect(left, top, right - left, bottom - top);
}

export function initSiteInk(): InkEngine | null {
  if (!InkEngine.isSupported()) return null;

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Celular ou máquina modesta: menos pontos, pool menor, DPR mais baixo.
  const small =
    window.matchMedia('(max-width: 47.9375em)').matches || (navigator.hardwareConcurrency ?? 8) <= 4;

  const canvas = document.createElement('canvas');
  canvas.className = 'site-ink';
  canvas.setAttribute('aria-hidden', 'true');
  document.body.prepend(canvas);
  document.documentElement.classList.add('has-ink');

  const engine = new InkEngine(canvas, {
    mode: 'dark',
    autoDrops: false,
    params: small ? { ...DEFAULT_PARAMS, density: Math.round(DEFAULT_PARAMS.density * 0.55), dotSize: 1.25 } : DEFAULT_PARAMS,
    poolSize: small ? 1 << 17 : 1 << 18,
    maxDpr: small ? 1.5 : 2,
  });

  // Retângulos de texto (opacidade menor) e faixas claras, em px do documento --
  const docRect = (el: Element, pad: number): Rect => {
    const r = el.getBoundingClientRect();
    return { x: r.left - pad, y: r.top + window.scrollY - pad, w: r.width + pad * 2, h: r.height + pad * 2 };
  };
  // O claro se espalha com o scroll a partir de um ponto da seção clara;
  // os blocos marcados com data-lit trocam de paleta quando o claro os alcança.
  let lightRect: Rect | null = null;
  let footerRect: Rect | null = null;
  let litTargets: { el: HTMLElement; cx: number; cy: number }[] = [];
  const nav = document.querySelector<HTMLElement>('.nav');
  const spreadSeed = Math.random() * 100;
  const updateSpread = (): void => {
    const h = window.innerHeight;
    const w = window.innerWidth;

    // No rodapé a tinta se desfaz em pontos soltos, tanto mais quanto mais
    // ele entra na tela.
    if (footerRect) {
      const entered = window.scrollY + h - footerRect.y;
      const p = clamp(entered / (h * 0.9), 0, 1);
      engine.setDissolve({ y: footerRect.y - 140, depth: Math.max(400, footerRect.h + 140), strength: p * p * 280 });
    }

    if (!lightRect) return;

    // A nav inverte junto quando a seção clara passa por baixo dela.
    if (nav) {
      const under = window.scrollY + nav.offsetHeight;
      nav.classList.toggle('nav--light', under > lightRect.y && under < lightRect.y + lightRect.h);
    }
    // Quanto da seção já entrou na tela, em px. O claro se espalha enquanto
    // os primeiros 85% de uma tela entram; depois o raio só acompanha o scroll.
    const entered = window.scrollY + h - lightRect.y;
    const progress = clamp(entered / (h * 0.85), 0, 1);
    const eased = progress * progress * (3 - 2 * progress);
    const cx = w * 0.62;
    const cy = lightRect.y + Math.min(lightRect.h * 0.3, h * 0.35);
    const cover = Math.hypot(w * 0.62, h * 1.1) + 100;
    const extra = Math.max(0, entered - h * 0.85) * 1.6;
    const amp = 90;
    const r = eased * cover + extra;
    engine.setLightSpread({ cx, cy, r, amp, seed: spreadSeed });
    for (const t of litTargets) {
      t.el.classList.toggle('is-lit', Math.hypot(t.cx - cx, t.cy - cy) < r - amp);
    }
  };

  const measure = (): void => {
    const text = Array.from(document.querySelectorAll('[data-island], [data-quiet]')).map((el) => docRect(el, 10));
    const lightSections = Array.from(document.querySelectorAll<HTMLElement>('[data-theme="light"]'));
    const light = lightSections.map((el) => {
      const r = docRect(el, 0);
      return { x: 0, y: r.y, w: window.innerWidth, h: r.h };
    });
    engine.setQuietZones(text, 0.18, 24);
    engine.setLightZones(light);
    lightRect = light[0] ?? null;
    const footer = document.querySelector('footer.section');
    footerRect = footer ? docRect(footer, 0) : null;
    litTargets = lightSections.flatMap((s) =>
      Array.from(s.querySelectorAll<HTMLElement>('[data-lit]')).map((el) => {
        const box = contentBox(el);
        return { el, cx: box.left + box.width / 2, cy: box.top + window.scrollY + box.height / 2 };
      }),
    );
    updateSpread();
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
  const onScroll = (): void => {
    engine.setScroll(window.scrollY);
    updateSpread();
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  // A corrente de tinta: cada gota nasce perto da anterior ---------------------
  const anchor = { x: window.innerWidth * 0.66, y: window.innerHeight * 0.5 };
  const dropNear = (scale: number, yMin: number, yMax: number, delay = 0): void => {
    const w = window.innerWidth;
    const x = clamp(anchor.x + rand(-260, 260), w * 0.12, w * 0.88);
    const y = clamp(anchor.y + rand(140, 380), yMin, yMax);
    engine.sequence(x, y, scale, delay);
    anchor.x = x;
    anchor.y = y;
  };

  /** Semeia a corrente do hero ao rodapé e adianta a simulação. */
  const seedChain = (): void => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const hero = document.getElementById('inicio');
    const hr = hero?.getBoundingClientRect();
    anchor.x = w * 0.66;
    anchor.y = hr ? hr.top + window.scrollY + hr.height * 0.42 : h * 0.45;
    // No hero, só a companheira; a gota principal abre ao vivo logo depois.
    engine.sequence(clamp(anchor.x - 320, w * 0.15, w * 0.85), anchor.y + 220, 0.8);

    let delay = 0.2;
    for (const s of document.querySelectorAll<HTMLElement>('main .section, footer.section')) {
      const top = s.getBoundingClientRect().top + window.scrollY;
      const sh = s.offsetHeight;
      const parts = sh > h * 1.3 && !small ? 2 : 1;
      for (let i = 0; i < parts; i++) {
        const yMin = top + 80 + (sh / parts) * i;
        const yMax = top + (sh / parts) * (i + 1) - 80;
        dropNear(rand(0.8, 1.15), yMin, Math.max(yMin + 1, yMax), delay);
        delay += 0.25;
      }
    }
    // O bastante para as gotas abrirem e começarem a marmorizar, sem virar fios.
    engine.warmup(4.5);
  };

  // Ponteiro: sopro ao passar, gota ao clicar no fundo ------------------------
  const isUi = (t: EventTarget | null): boolean =>
    t instanceof Element &&
    t.closest('a, button, input, label, select, textarea, .nav, .ink-panel, [data-island], [data-quiet], h1, h2, h3, p, li, dt, dd, figure, img') !== null;
  if (!reduced) {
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
  }

  // Painel de ajustes só no dev server (tecla H); some do build.
  if (import.meta.env.DEV) {
    void import('./ink/panel').then(({ mountPanel }) =>
      mountPanel(engine, {
        title: 'Tinta do site',
        hidden: true,
        modes: false,
        dropAt: () => [anchor.x, clamp(anchor.y, window.scrollY, window.scrollY + window.innerHeight)],
      }),
    );
  }

  // A tinta já existe na página inteira ao abrir. Com movimento reduzido ela
  // vira um quadro parado (marmorizado uma vez, sem fluxo, balanço, atraso
  // nem sopro); senão, só a gota principal do hero abre ao vivo.
  if (reduced) {
    const hero = document.getElementById('inicio');
    const r = hero?.getBoundingClientRect();
    const y = r ? r.top + window.scrollY + r.height * 0.42 : window.innerHeight * 0.45;
    engine.sequence(window.innerWidth * 0.66, y, 1.3);
    seedChain();
    engine.setParams({ speed: 0 });
    engine.start();
    return engine;
  }
  seedChain();
  engine.start();
  window.setTimeout(() => {
    const hero = document.getElementById('inicio');
    const r = hero?.getBoundingClientRect();
    const x = window.innerWidth * 0.66;
    const y = r ? r.top + window.scrollY + r.height * 0.42 : window.innerHeight * 0.45;
    engine.sequence(x, y, 1.3);
  }, 400);

  return engine;
}
