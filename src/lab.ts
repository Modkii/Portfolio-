/**
 * /lab: a tinta em pontos sozinha, em tela cheia, com painel de ajustes.
 * Página de teste da fase 2; sai da versão final na fase 7.
 */
import '@fontsource/jetbrains-mono/400.css';
import '@fontsource/jetbrains-mono/500.css';
import './styles/tokens.css';
import './styles/base.css';
import './styles/lab.css';

import { DEFAULT_PARAMS, InkEngine, type InkMode, type InkParams } from './ink/engine';

const canvas = document.getElementById('ink') as HTMLCanvasElement | null;
const panel = document.getElementById('panel');
const fallback = document.getElementById('fallback');
if (!canvas || !panel || !fallback) throw new Error('lab.html incompleto');

function $<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`#${id} não encontrado`);
  return el as T;
}

function setTheme(mode: InkMode): void {
  if (mode === 'light') document.documentElement.dataset.theme = 'light';
  else delete document.documentElement.dataset.theme;
}

if (!InkEngine.isSupported()) {
  fallback.hidden = false;
  panel.hidden = true;
} else {
  const engine = new InkEngine(canvas, { mode: 'dark', autoDrops: true, params: DEFAULT_PARAMS });
  // Acesso pelo console do navegador, só na página de teste.
  (window as unknown as { ink?: InkEngine }).ink = engine;

  // Sliders ------------------------------------------------------------
  const fields: { id: keyof InkParams; format: (v: number) => string }[] = [
    { id: 'density', format: (v) => v.toFixed(0) },
    { id: 'dotSize', format: (v) => `${v.toFixed(2)} px` },
    { id: 'bandWidth', format: (v) => `${v.toFixed(0)} px` },
    { id: 'rings', format: (v) => v.toFixed(0) },
    { id: 'speed', format: (v) => `${v.toFixed(1)}x` },
    { id: 'breath', format: (v) => `${v.toFixed(1)}x` },
  ];
  for (const f of fields) {
    const input = $<HTMLInputElement>(f.id);
    const output = input.parentElement?.querySelector('output');
    input.value = String(engine.params[f.id]);
    const show = (): void => {
      if (output) output.value = f.format(Number(input.value));
    };
    show();
    input.addEventListener('input', () => {
      engine.setParams({ [f.id]: Number(input.value) });
      show();
    });
  }

  // Modo ---------------------------------------------------------------
  const modeButtons = Array.from(panel.querySelectorAll<HTMLButtonElement>('[data-mode]'));
  const applyMode = (mode: InkMode): void => {
    engine.setMode(mode);
    setTheme(mode);
    for (const b of modeButtons) {
      const active = b.dataset.mode === mode;
      b.setAttribute('aria-pressed', String(active));
      b.classList.toggle('btn--ghost', !active);
    }
  };
  for (const b of modeButtons) {
    b.addEventListener('click', () => applyMode(b.dataset.mode as InkMode));
  }

  // Ações --------------------------------------------------------------
  const auto = $<HTMLInputElement>('auto');
  auto.checked = engine.autoDrops;
  auto.addEventListener('change', () => {
    engine.autoDrops = auto.checked;
  });

  $('drop').addEventListener('click', () => {
    engine.sequence(innerWidth * (0.2 + Math.random() * 0.6), innerHeight * (0.2 + Math.random() * 0.6));
  });
  $('clear').addEventListener('click', () => engine.clear());

  const togglePanel = (): void => {
    panel.classList.toggle('is-hidden');
  };
  $('hide').addEventListener('click', togglePanel);
  window.addEventListener('keydown', (e) => {
    if (e.key.toLowerCase() === 'h' && !(e.target instanceof HTMLInputElement)) togglePanel();
  });

  // Ponteiro: sopro ao passar, gota ao clicar ----------------------------
  const inPanel = (e: Event): boolean => e.target instanceof Element && e.target.closest('.lab-panel') !== null;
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

  // Estatísticas -------------------------------------------------------
  const statFps = $('stat-fps');
  const statPoints = $('stat-points');
  const fmt = new Intl.NumberFormat('pt-BR');
  setInterval(() => {
    const s = engine.stats;
    statFps.textContent = String(s.fps);
    statPoints.textContent = `${fmt.format(s.spawned)} / ${fmt.format(s.pool)}`;
  }, 500);

  // Estado inicial: duas gotas já marmorizadas -----------------------------
  engine.sequence(innerWidth * 0.36, innerHeight * 0.52, 1);
  engine.sequence(innerWidth * 0.68, innerHeight * 0.4, 0.8, 1.6);
  engine.warmup(6);
  engine.start();
}
