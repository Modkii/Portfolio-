import '@fontsource/jetbrains-mono/400.css';
import '@fontsource/jetbrains-mono/500.css';
import './dive.css';

import { make } from './dom';
import { openGl } from './gl';

/** Porta de entrada: só baixa a sala (start.ts, com o Three.js) se o navegador der conta. */
const canvas = document.querySelector<HTMLCanvasElement>('#dive');

function sorry(text: string): void {
  canvas?.remove();
  const box = make('div', 'dive-sorry');
  const back = make('a', 'dive-exit', 'Voltar ao site');
  back.href = '/';
  box.append(make('h1', '', 'Sem conexão com a sala'), make('p', '', text), back);
  document.querySelector('#stage')?.replaceChildren(box);
}

if (!canvas || !openGl(canvas)) {
  sorry('Este espaço é desenhado em 3D, e este navegador não tem WebGL 2 ou está com ele desligado. O mesmo conteúdo está no site.');
} else {
  import('./start').catch((e: unknown) => {
    console.error(e);
    sorry('Algo falhou ao montar o espaço. Recarregue a página para tentar de novo, ou veja o mesmo conteúdo no site.');
  });
}
