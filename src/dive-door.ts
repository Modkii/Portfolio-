/**
 * Porta para o ciberespaço, do lado do site.
 *
 * Na ida, os pontos da tinta e as letras da tela se soltam e se juntam num anel
 * (crossing.ts), e a sala abre a partir dele, numa moldura por cima do site (host.ts). Na volta, a página abre com o anel,
 * que solta os pontos em ondas, como gotas de suminagashi: cada onda se abre e
 * deixa a tinta e as letras por onde passa. Sem WebGL 2 ou com movimento reduzido
 * o botão é só um link.
 */
import { content } from './content';
import { caption, handOver, isPlain, ringOf, SPIN, takeOver, warm } from './crossing';
import { loadMusic } from './host';
import type { InkEngine, Wave } from './ink/engine';
import { veil } from './veil';

/** Duração, em segundos: juntar, separar, e quanto se espera a sala baixar */
const GATHER = 1.9;
const SCATTER = 3.1;
/** Quando as letras de verdade começam a aparecer por cima dos pontos delas */
const WORDS = 2.1;
const PATIENCE = 5;
/** Sem sinal da sala na moldura depois disto (ms), troca de página */
const GIVE_UP = 12_000;
/** Teto de pontos tirados das letras */
const MOST = 40_000;

/** Lugares (px do documento) espalhados pelas letras e pelo botão que estão à vista. */
function textDots(app: HTMLElement): Float32Array {
  const w = innerWidth;
  const h = innerHeight;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext('2d', { willReadFrequently: true });
  if (!g) return new Float32Array(0);

  const seen = (r: DOMRect): boolean => r.width > 0 && r.bottom > 0 && r.top < h && r.right > 0 && r.left < w;
  for (const el of app.querySelectorAll('.btn')) {
    const r = el.getBoundingClientRect();
    g.fillStyle = getComputedStyle(el).backgroundColor;
    if (seen(r)) g.fillRect(r.left, r.top, r.width, r.height);
  }
  const range = document.createRange();
  const walker = document.createTreeWalker(app, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const el = n.parentElement;
    const text = n.textContent ?? '';
    if (!el || !text.trim() || !seen(el.getBoundingClientRect())) continue;
    const css = getComputedStyle(el);
    g.font = `${css.fontWeight} ${css.fontSize} ${css.fontFamily}`;
    g.fillStyle = css.color;
    const rise = g.measureText('x').fontBoundingBoxAscent;
    // Letra a letra: assim a quebra de linha e o espaçamento saem como na tela.
    for (let i = 0; i < text.length; i++) {
      if (!text[i].trim()) continue;
      range.setStart(n, i);
      range.setEnd(n, i + 1);
      const r = range.getBoundingClientRect();
      if (seen(r)) g.fillText(css.textTransform === 'uppercase' ? text[i].toUpperCase() : text[i], r.left, r.top + rise);
    }
  }

  const { data } = g.getImageData(0, 0, w, h);
  let ink = 0;
  for (let i = 0; i < data.length; i += 4) ink += (data[i] * data[i + 3]) / 65025;
  const chance = Math.min(0.42, MOST / Math.max(ink, 1));
  const dots: number[] = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      // Letra mais apagada solta menos pontos.
      if (data[i + 3] && Math.random() < ((data[i] * data[i + 3]) / 65025) * chance) dots.push(x + 0.5 + scrollX, y + 0.5 + scrollY);
    }
  }
  return new Float32Array(dots);
}

/** `back`: giro do anel, quando a página abre vindo da sala. */
export function initDoor(ink: InkEngine | null, back: number | null): void {
  const link = document.querySelector<HTMLAnchorElement>('[data-dive]');
  const app = document.getElementById('app');
  const root = document.documentElement;
  if (!link || !app || !ink || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    veil.drop();
    root.classList.remove('is-crossing', 'is-arriving', 'is-veiled');
    return;
  }

  const words = content.hero.dive;
  let ready: Promise<void> | null = null;
  const prepare = (): Promise<void> => (ready ??= warm(link.href));
  for (const type of ['pointerenter', 'touchstart', 'focus']) link.addEventListener(type, () => void prepare(), { passive: true });

  let busy = false;
  let leaving = false;
  /** A sala está aberta na moldura */
  let inside = false;
  /** Clicaram no botão enquanto a página ainda se formava */
  let again = false;
  let amount = 0;
  let wave: Wave | null = null;
  let angle = 0;
  /** Giro de quando os pontos começaram a se mexer */
  let from = 0;
  let ring = ringOf(innerWidth, innerHeight);
  let say: (() => void) | null = null;

  const place = (): void =>
    ink.setGather({
      amount,
      cx: scrollX + innerWidth / 2,
      cy: scrollY + innerHeight / 2,
      r: ring.r,
      angle,
      from,
      wave,
      view: { x: scrollX, y: scrollY, w: innerWidth, h: innerHeight },
    });
  /** Roda `step` por quadro, com o tempo decorrido em segundos, até ele dizer que acabou. */
  const run = (step: (t: number) => boolean): Promise<void> =>
    new Promise((done) => {
      let last = performance.now();
      let t = 0;
      const frame = (now: number): void => {
        const dt = Math.min(Math.max(now - last, 0) / 1000, 0.05);
        last = now;
        t += dt;
        angle += SPIN * dt;
        const over = step(t);
        place();
        if (over) done();
        else requestAnimationFrame(frame);
      };
      requestAnimationFrame(frame);
    });
  const label = (text: string): void => {
    say?.();
    say = caption(text, ring.r);
  };

  async function connect(): Promise<void> {
    if (busy) {
      again = true;
      return;
    }
    busy = true;
    from = angle;
    ring = ringOf(innerWidth, innerHeight);
    ink!.setDots(ring.dots, textDots(app!));
    root.classList.add('is-crossing');
    label(words.connecting);
    let loaded = false;
    void prepare().then(() => (loaded = true));
    await run((t) => {
      amount = Math.min(1, t / GATHER);
      return t >= GATHER + 0.25 && (loaded || t > PATIENCE);
    });
    // O anel continua girando até a sala desenhar o dela por cima, no mesmo giro.
    const opened = enter();
    await run(() => inside || leaving);
    if (await opened) return;
    await run(() => !leaving);
  }

  /** Libera o som e começa a baixar a música. Só vale dentro de um clique. */
  function wake(): void {
    if (window.sala) return void window.sala.audio.resume();
    const audio = new AudioContext();
    void audio.resume();
    window.sala = { audio, music: loadMusic(audio), angle: () => angle, arrived: () => undefined };
  }

  /** Abre a sala na moldura; se ela não der sinal, troca de página como um link comum. */
  function enter(): Promise<boolean> {
    return new Promise((done) => {
      const frame = document.createElement('iframe');
      const late = setTimeout(() => fail(), GIVE_UP);
      const fail = (): void => {
        if (inside || leaving) return;
        clearTimeout(late);
        leaving = true;
        handOver('sala', angle);
        location.assign(link!.href);
        done(false);
      };
      window.sala!.arrived = () => {
        if (inside || leaving) return;
        clearTimeout(late);
        inside = true;
        root.classList.add('is-diving');
        app!.inert = true;
        ink!.stop();
        say?.();
        say = null;
        document.title = frame.contentDocument?.title ?? document.title;
        history.pushState(null, '', link!.href);
        frame.contentWindow?.focus();
        done(true);
      };
      frame.className = 'dive-frame';
      frame.title = words.label;
      frame.src = link!.href;
      frame.addEventListener('load', fail);
      document.body.append(frame);
    });
  }

  async function scatter(): Promise<void> {
    busy = true;
    again = false;
    if (!veil.up) label(words.disconnecting);
    // As letras só podem virar pontos quando a fonte já está na tela.
    await Promise.all([
      run((t) => t > 0.3),
      ink!.ready,
      Promise.race([document.fonts.ready, new Promise((done) => setTimeout(done, 1200))]),
    ]);
    ink!.setDots(ring.dots, textDots(app!));
    if (veil.up) {
      // A tinta já desenha o mesmo anel, no mesmo giro: troca a imagem por ele.
      await run((t) => {
        angle = veil.angle;
        return t > 0.1;
      });
      root.classList.remove('is-veiled');
      veil.drop(0);
    }
    say?.();
    say = null;
    from = angle;
    await run((t) => {
      wave = { t, end: SCATTER };
      if (t > WORDS) root.classList.remove('is-crossing', 'is-arriving');
      return t >= SCATTER;
    });
    wave = null;
    amount = 0;
    // As letras de verdade já estão por cima: os pontos delas podem sair.
    ink!.setGather(null);
    busy = false;
    if (again) void connect();
  }

  link.addEventListener('click', (e) => {
    if (!isPlain(e)) return;
    e.preventDefault();
    wake();
    void connect();
  });
  // O giro do último quadro mostrado é o do primeiro da sala.
  addEventListener('pagehide', () => {
    if (leaving) handOver('sala', angle);
  });
  // Voltar e Avançar entre o site e a sala da moldura: o endereço muda sem trocar de
  // página, então ela é recarregada no lugar certo.
  addEventListener('popstate', () => {
    if ((location.pathname === link.pathname) === inside) return;
    if (inside) handOver('site', angle);
    location.reload();
  });
  // A troca de página comum, desfeita pelo Voltar: tudo volta como estava, no anel.
  addEventListener('pageshow', (e) => {
    if (!e.persisted || !leaving) return;
    leaving = false;
    angle = takeOver('site') ?? angle;
    void scatter();
  });

  if (back !== null) {
    angle = veil.angle;
    amount = 1;
    ink.setDots(ring.dots, new Float32Array(0));
    place();
    ink.draw();
    void scatter();
  }
}
