/**
 * /lab: a tinta em pontos sozinha, em tela cheia, com painel de ajustes.
 * Página de teste da fase 2; sai da versão final na fase 7.
 */
import '@fontsource/jetbrains-mono/400.css';
import '@fontsource/jetbrains-mono/500.css';
import './styles/tokens.css';
import './styles/base.css';
import './styles/lab.css';

import { DEFAULT_PARAMS, InkEngine, type InkMode } from './ink/engine';
import { mountPanel } from './ink/panel';

const canvas = document.getElementById('ink') as HTMLCanvasElement | null;
const fallback = document.getElementById('fallback');
if (!canvas || !fallback) throw new Error('lab.html incompleto');

function setTheme(mode: InkMode): void {
  if (mode === 'light') document.documentElement.dataset.theme = 'light';
  else delete document.documentElement.dataset.theme;
}

if (!InkEngine.isSupported()) {
  fallback.hidden = false;
} else {
  const engine = new InkEngine(canvas, { mode: 'dark', autoDrops: true, params: DEFAULT_PARAMS });
  // Acesso pelo console do navegador, só na página de teste.
  (window as unknown as { ink?: InkEngine }).ink = engine;

  const panel = mountPanel(engine, { title: 'Lab: tinta em pontos', onMode: setTheme });

  // Ponteiro: sopro ao passar, gota ao clicar ----------------------------
  const inPanel = (e: Event): boolean => e.target instanceof Element && e.target.closest('.ink-panel') !== null;
  window.addEventListener('pointermove', (e) => {
    if (!inPanel(e)) engine.pointer(e.clientX, e.clientY);
  });
  window.addEventListener('pointerdown', (e) => {
    if (inPanel(e)) return;
    engine.pointer(e.clientX, e.clientY);
    engine.sequence(e.clientX, e.clientY, 0.7 + Math.random() * 0.6);
  });
  document.documentElement.addEventListener('pointerleave', () => engine.pointerLeave());
  window.addEventListener('blur', () => engine.pointerLeave());
  void panel;

  // Estado inicial: duas gotas já marmorizadas -----------------------------
  engine.sequence(innerWidth * 0.36, innerHeight * 0.52, 1);
  engine.sequence(innerWidth * 0.68, innerHeight * 0.4, 0.8, 1.6);
  engine.warmup(6);
  engine.start();
}
