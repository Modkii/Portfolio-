/**
 * Painel de ajustes da tinta. Ferramenta de desenvolvimento: fica no /lab e,
 * escondido, na página principal (tecla H). Sai da versão final na fase 7.
 */
import '../styles/panel.css';
import type { InkEngine, InkMode, InkParams } from './engine';

export interface PanelOptions {
  title?: string;
  /** Começa escondido (tecla H mostra) */
  hidden?: boolean;
  /** Mostra os botões de modo escuro/claro */
  modes?: boolean;
  onMode?: (mode: InkMode) => void;
  /** Onde cai a gota do botão "Nova gota", em px do canvas */
  dropAt?: () => [number, number];
}

interface Field {
  key: keyof InkParams;
  label: string;
  min: number;
  max: number;
  step: number;
  format: (v: number) => string;
}

const FIELDS: Field[] = [
  { key: 'density', label: 'Densidade', min: 3, max: 30, step: 1, format: (v) => v.toFixed(0) },
  { key: 'dotSize', label: 'Tamanho do ponto', min: 1, max: 3, step: 0.25, format: (v) => `${v.toFixed(2)} px` },
  { key: 'bandWidth', label: 'Largura das faixas', min: 60, max: 320, step: 10, format: (v) => `${v.toFixed(0)} px` },
  { key: 'rings', label: 'Anéis por gota', min: 1, max: 8, step: 1, format: (v) => v.toFixed(0) },
  { key: 'speed', label: 'Velocidade', min: 0, max: 3, step: 0.1, format: (v) => `${v.toFixed(1)}x` },
  { key: 'breath', label: 'Sopro', min: 0, max: 3, step: 0.1, format: (v) => `${v.toFixed(1)}x` },
];

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Record<string, string> = {},
  children: (Node | string)[] = [],
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  node.append(...children);
  return node;
}

export function mountPanel(engine: InkEngine, opts: PanelOptions = {}): HTMLElement {
  const panel = el('aside', { class: 'ink-panel', 'aria-label': 'Ajustes da tinta' });
  if (opts.hidden) panel.classList.add('is-hidden');

  // Cabeçalho ----------------------------------------------------------
  const hide = el('button', { type: 'button', class: 'label ink-panel__hide' }, ['Ocultar [H]']);
  panel.append(el('header', { class: 'ink-panel__head' }, [el('span', { class: 'label' }, [opts.title ?? 'Tinta em pontos']), hide]));

  // Modo -----------------------------------------------------------------
  if (opts.modes !== false) {
    const modes = el('div', { class: 'ink-panel__modes', role: 'group', 'aria-label': 'Modo' });
    const buttons: HTMLButtonElement[] = [];
    const apply = (mode: InkMode): void => {
      engine.setMode(mode);
      opts.onMode?.(mode);
      for (const b of buttons) {
        const active = b.dataset.mode === mode;
        b.setAttribute('aria-pressed', String(active));
        b.classList.toggle('btn--ghost', !active);
      }
    };
    for (const [mode, label] of [['dark', 'Escuro'], ['light', 'Claro']] as [InkMode, string][]) {
      const b = el('button', { type: 'button', class: 'btn', 'data-mode': mode, 'aria-pressed': 'false' }, [label]);
      b.addEventListener('click', () => apply(mode));
      buttons.push(b);
      modes.append(b);
    }
    panel.append(modes);
    apply(engine.mode);
  }

  // Sliders -------------------------------------------------------------
  for (const f of FIELDS) {
    const input = el('input', {
      type: 'range',
      id: `ink-${f.key}`,
      min: String(f.min),
      max: String(f.max),
      step: String(f.step),
      value: String(engine.params[f.key]),
    });
    const output = el('output', {}, [f.format(engine.params[f.key])]);
    input.addEventListener('input', () => {
      const v = Number(input.value);
      engine.setParams({ [f.key]: v });
      output.value = f.format(v);
    });
    panel.append(el('label', { class: 'ink-field' }, [el('span', { class: 'label' }, [f.label]), output, input]));
  }

  // Gotas automáticas --------------------------------------------------
  const auto = el('input', { type: 'checkbox', id: 'ink-auto' });
  auto.checked = engine.autoDrops;
  auto.addEventListener('change', () => {
    engine.autoDrops = auto.checked;
  });
  panel.append(el('label', { class: 'ink-check' }, [auto, el('span', { class: 'label' }, ['Gotas automáticas'])]));

  // Ações ---------------------------------------------------------------
  const drop = el('button', { type: 'button', class: 'btn' }, ['Nova gota']);
  drop.addEventListener('click', () => {
    const rect = engine.canvas.getBoundingClientRect();
    const [x, y] = opts.dropAt?.() ?? [rect.width * (0.2 + Math.random() * 0.6), rect.height * (0.2 + Math.random() * 0.6)];
    engine.sequence(x, y, 0.7 + Math.random() * 0.6);
  });
  const clear = el('button', { type: 'button', class: 'btn btn--ghost' }, ['Limpar']);
  clear.addEventListener('click', () => engine.clear());
  panel.append(el('div', { class: 'ink-panel__actions' }, [drop, clear]));

  // Estatísticas -------------------------------------------------------
  const fps = el('dd', {}, ['0']);
  const points = el('dd', {}, ['0']);
  panel.append(
    el('dl', { class: 'ink-stats' }, [
      el('div', {}, [el('dt', { class: 'label' }, ['FPS']), fps]),
      el('div', {}, [el('dt', { class: 'label' }, ['Pontos']), points]),
    ]),
  );
  const fmt = new Intl.NumberFormat('pt-BR');
  const timer = setInterval(() => {
    if (panel.classList.contains('is-hidden')) return;
    const s = engine.stats;
    fps.textContent = String(s.fps);
    points.textContent = `${fmt.format(s.spawned)} / ${fmt.format(s.pool)}`;
  }, 500);

  panel.append(el('p', { class: 'micro' }, ['Clique: nova gota. Arraste: sopro. H: painel.']));

  // Mostrar / esconder -------------------------------------------------
  const toggle = (): void => {
    panel.classList.toggle('is-hidden');
  };
  hide.addEventListener('click', toggle);
  window.addEventListener('keydown', (e) => {
    if (e.key.toLowerCase() !== 'h' || e.ctrlKey || e.metaKey || e.altKey) return;
    const t = e.target;
    if (t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement) return;
    toggle();
  });

  document.body.append(panel);
  panel.addEventListener('ink:dispose', () => clearInterval(timer));
  return panel;
}
