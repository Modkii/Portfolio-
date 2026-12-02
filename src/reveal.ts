/**
 * Textos entrando por máscara de linha ao rolar: cada linha sobe de dentro
 * de um recorte, sem bounce. GSAP SplitText + ScrollTrigger. Com
 * prefers-reduced-motion o conteúdo simplesmente aparece.
 */
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';

gsap.registerPlugin(ScrollTrigger, SplitText);

export function initReveals(): void {
  const mm = gsap.matchMedia();
  mm.add('(prefers-reduced-motion: no-preference)', () => {
    const targets = Array.from(document.querySelectorAll<HTMLElement>('[data-reveal]'));
    const splits = targets.map((el) =>
      SplitText.create(el, {
        type: 'lines',
        mask: 'lines',
        linesClass: 'reveal-line',
        autoSplit: true,
        onSplit: (self) =>
          gsap.from(self.lines, {
            yPercent: 110,
            duration: 1.1,
            ease: 'power3.out',
            stagger: 0.07,
            scrollTrigger: { trigger: el, start: 'top 88%', once: true },
          }),
      }),
    );
    return () => {
      for (const s of splits) s.revert();
    };
  });

  document.fonts?.ready.then(() => ScrollTrigger.refresh()).catch(() => undefined);
}
