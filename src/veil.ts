/**
 * O anel da passagem enquanto a página que chega é montada. É uma imagem parada
 * que o próprio navegador gira: montar a sala, ou a tinta do site, ocupa o JS por
 * alguns décimos de segundo, e o anel não pode travar.
 */
import { caption, dotSize, ringOf, SPIN, type Ring } from './crossing';

let canvas: HTMLCanvasElement | null = null;
let spin: Animation | null = null;
let from = 0;
let say: (() => void) | null = null;
let ring: Ring | null = null;

export const veil = {
  get up(): boolean {
    return canvas !== null;
  },

  get ring(): Ring | null {
    return ring;
  },

  /** Giro de agora, em radianos */
  get angle(): number {
    return from + (Number(spin?.currentTime ?? 0) / 1000) * SPIN;
  },

  raise(angle: number, text: string): void {
    from = angle;
    ring = ringOf(innerWidth, innerHeight);
    const { r, dots } = ring;
    const side = Math.ceil(r * 4.6);
    const dpr = Math.min(devicePixelRatio || 1, 2);
    canvas = document.createElement('canvas');
    canvas.className = 'crossing-veil';
    canvas.width = canvas.height = side * dpr;
    canvas.style.cssText = `width:${side}px;height:${side}px;margin:${-side / 2}px`;
    const g = canvas.getContext('2d');
    if (g) {
      const dot = Math.max(1, dotSize() * dpr);
      g.fillStyle = '#f2f0ea';
      for (let i = 0; i < dots.length; i += 2) g.fillRect((side / 2 + dots[i] * r) * dpr - dot / 2, (side / 2 + dots[i + 1] * r) * dpr - dot / 2, dot, dot);
    }
    document.body.append(canvas);
    const turn = (a: number): Keyframe => ({ transform: `rotate(${a}rad)` });
    spin = canvas.animate([turn(angle), turn(angle + Math.PI * 2)], { duration: (Math.PI * 2000) / SPIN, iterations: Infinity });
    say = caption(text, r);
  },

  /** A página já desenha o mesmo anel: a imagem se apaga, em `fade` ms. */
  drop(fade = 220): void {
    say?.();
    say = null;
    const old = canvas;
    canvas = null;
    if (!old) return;
    old.animate([{ opacity: 1 }, { opacity: 0 }], { duration: fade, fill: 'forwards' }).onfinish = () => old.remove();
  },
};
