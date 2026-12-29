import '@fontsource/jetbrains-mono/400.css';
import '@fontsource/jetbrains-mono/500.css';
import './dive.css';

import { content } from '../content';
import { takeOver } from '../crossing';
import { host } from '../host';
import { make } from './dom';
import { openGl } from './gl';
import { veil } from '../veil';

/** Porta de entrada: só baixa a sala (start.ts, com o Three.js) se o navegador der conta. */
const canvas = document.querySelector<HTMLCanvasElement>('#dive');

function sorry(text: string): void {
  veil.drop();
  canvas?.remove();
  const box = make('div', 'dive-sorry');
  const back = make('a', 'dive-exit', 'Voltar ao site');
  back.href = '/';
  box.append(make('h1', '', 'Sem conexão com a sala'), make('p', '', text), back);
  document.querySelector('#stage')?.replaceChildren(box);
}

const gl = canvas && openGl(canvas);

if (!gl) {
  sorry('Este espaço é desenhado em 3D, e este navegador não tem WebGL 2 ou está com ele desligado. O mesmo conteúdo está no site.');
} else {
  // O canvas nasce preto puro; já fica no tom da sala enquanto ela não vem.
  gl.clearColor(0.031, 0.035, 0.039, 1);
  gl.clear(gl.COLOR_BUFFER_BIT);
  // Vindo do site, o anel de pontos já está na tela no primeiro quadro.
  const angle = host ? host.angle() : takeOver('sala');
  if (angle !== null && !matchMedia('(prefers-reduced-motion: reduce)').matches) veil.raise(angle, content.hero.dive.connecting);
  import('./start').catch((e: unknown) => {
    console.error(e);
    sorry('Algo falhou ao montar o espaço. Recarregue a página para tentar de novo, ou veja o mesmo conteúdo no site.');
  });
}
// O anel, ou o recado, já está na página: o site pode mostrar a moldura.
host?.arrived();
