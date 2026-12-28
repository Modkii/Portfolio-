import './dive.css';

import { DiveScene } from './scene';
import { views } from './views';

/*
 * Deep dive, etapa 1, fase 1: a sala parada, com luz e paleta.
 * Teclas 1 a 5 (ou toque) trocam o ponto de vista em corte seco; a câmera de
 * verdade entra na fase 2. Parâmetros: ?debug, ?pv=1..5, ?n=0..1 (densidade).
 */
const params = new URLSearchParams(location.search);
const canvas = document.querySelector<HTMLCanvasElement>('#dive');
if (!canvas) throw new Error('Canvas #dive não encontrado em deep-dive.html');

const phone = matchMedia('(pointer: coarse)').matches;
const n = Number(params.get('n'));
const t0 = performance.now();
const dive = new DiveScene(canvas, {
  density: n > 0 && n <= 1 ? n : phone ? 0.28 : 1,
  maxDpr: phone ? 1 : 1.5,
  reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
});
const buildMs = performance.now() - t0;

let current = 0;
function show(i: number): void {
  current = (i + views.length) % views.length;
  dive.setView(views[current]);
}
show((Number(params.get('pv')) || 1) - 1);

addEventListener('resize', () => dive.resize());
addEventListener('keydown', (e) => {
  const k = Number(e.key);
  if (k >= 1 && k <= views.length) show(k - 1);
});
canvas.addEventListener('click', () => show(current + 1));

let debug: HTMLPreElement | null = null;
if (params.has('debug')) {
  debug = document.createElement('pre');
  debug.className = 'dive-debug';
  document.body.append(debug);
}

let raf = 0;
let frames = 0;
let since = performance.now();
function frame(now: number): void {
  raf = requestAnimationFrame(frame);
  dive.render(now / 1000);
  frames++;
  if (debug && now - since > 500) {
    const fps = (frames * 1000) / (now - since);
    debug.textContent = [
      `${fps.toFixed(0)} fps`,
      `${dive.drawn.toLocaleString('pt-BR')} de ${dive.room.count.toLocaleString('pt-BR')} barrinhas`,
      `${dive.renderer.info.render.calls} draw calls`,
      `montagem ${buildMs.toFixed(0)} ms`,
      `ponto ${current + 1}: ${views[current].label}`,
      Object.entries(dive.room.parts).map(([k, v]) => `${k} ${v}`).join('\n'),
    ].join('\n');
    frames = 0;
    since = now;
  }
}

function sync(): void {
  cancelAnimationFrame(raf);
  if (!document.hidden) {
    frames = 0;
    since = performance.now();
    raf = requestAnimationFrame(frame);
  }
}
document.addEventListener('visibilitychange', sync);
sync();
