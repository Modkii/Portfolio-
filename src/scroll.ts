/**
 * Scroll suave com Lenis, no relógio do GSAP para o ScrollTrigger e a tinta
 * verem o mesmo scroll. Âncoras compensam a altura da nav. Com
 * prefers-reduced-motion o scroll fica nativo.
 */
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import 'lenis/dist/lenis.css';

export function initSmoothScroll(): Lenis | null {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return null;

  const nav = document.querySelector<HTMLElement>('.nav');
  const lenis = new Lenis({
    lerp: 0.09,
    smoothWheel: true,
    anchors: { offset: -(nav?.offsetHeight ?? 0) },
  });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((time) => lenis.raf(time * 1000));
  gsap.ticker.lagSmoothing(0);
  return lenis;
}
