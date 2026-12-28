/**
 * Controle de som do HUD: o alto-falante, ligado ou cortado, e a barra de volume.
 * Começa ligado. O clique abre a barra; com ela aberta, liga e desliga. A barra some
 * quando o mouse sai (no toque, ao tocar fora) ou quando o teclado vai para outro lugar.
 */
import { make } from './dom';

/** Volume ao entrar: só um fundo */
const START = 0.3;

// Desenhos fixos, sem nada de fora: podem entrar como HTML.
const icon = (lines: string): string =>
  `<svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M3 9v6h4l5 4.5v-15L7 9z" fill="currentColor"/>${lines}</svg>`;
const ON = icon('<path d="M15.5 8.5a5 5 0 0 1 0 7M18.3 5.7a9 9 0 0 1 0 12.6"/>');
const OFF = icon('<path d="M16 9l6 6M22 9l-6 6"/>');

export interface SoundEvents {
  sound: (on: boolean) => void;
  /** 0..1 */
  volume: (v: number) => void;
}

export function soundControl(events: SoundEvents): HTMLElement {
  const box = make('div', 'dive-sound');
  const button = make('button', 'dive-sound-button');
  const bar = make('input', 'dive-sound-bar');
  button.type = 'button';
  bar.type = 'range';
  bar.min = '0';
  bar.max = '100';
  bar.value = String(START * 100);
  bar.setAttribute('aria-label', 'Volume do som');
  box.append(bar, button);

  let on = true;
  let open = false;
  const draw = (): void => {
    button.innerHTML = on ? ON : OFF;
    button.setAttribute('aria-label', on ? (open ? 'Desligar som' : 'Abrir volume do som') : 'Ligar som');
    box.classList.toggle('is-open', open);
    bar.style.setProperty('--v', `${on ? bar.value : 0}%`);
  };
  const show = (to: boolean): void => {
    open = to;
    draw();
  };
  const turn = (to: boolean): void => {
    if (to !== on) events.sound((on = to));
    draw();
  };

  button.addEventListener('click', () => {
    if (on && !open) return show(true);
    open = true;
    if (!on && bar.value === '0') {
      bar.value = String(START * 100);
      events.volume(START);
    }
    turn(!on);
  });
  bar.addEventListener('input', () => {
    events.volume(Number(bar.value) / 100);
    turn(bar.value !== '0');
  });

  // Some sem o mouse; quem está arrastando a barra pode passar por fora dela.
  box.addEventListener('pointerleave', (e) => {
    if (e.pointerType === 'mouse' && !e.buttons) show(false);
  });
  addEventListener('pointerup', (e) => {
    if (open && e.pointerType === 'mouse' && !box.contains(document.elementFromPoint(e.clientX, e.clientY))) show(false);
  });
  addEventListener('pointerdown', (e) => {
    if (open && !box.contains(e.target as Node)) show(false);
  });
  box.addEventListener('focusout', (e) => {
    if (open && e.relatedTarget && !box.contains(e.relatedTarget as Node)) show(false);
  });
  // Arrastar a barra não gira a câmera, e as setas nela mudam o volume, não o marcador.
  bar.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse') e.stopPropagation();
  });
  box.addEventListener('keydown', (e) => {
    if (open && e.key === 'Escape') {
      button.focus();
      show(false);
    } else if (e.target !== bar || !e.key.startsWith('Arrow')) return;
    e.stopPropagation();
  });
  events.volume(START);
  draw();
  return box;
}
