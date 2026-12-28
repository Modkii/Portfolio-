import '@fontsource/jetbrains-mono/400.css';
import '@fontsource/jetbrains-mono/500.css';

import './styles/tokens.css';
import './styles/base.css';
import './styles/layout.css';
import './styles/sections.css';

import { initCarousels } from './carousel';
import { content } from './content';
import { takeOver } from './crossing';
import { initDoor } from './dive-door';
import type { InkEngine } from './ink/engine';
import { initPhotoReveals } from './photo-reveal';
import { renderPage } from './render';
import { initReveals } from './reveal';
import { initSmoothScroll } from './scroll';
import { initSiteInk } from './site-ink';
import { veil } from './veil';

function applyMeta(): void {
  document.documentElement.lang = content.meta.lang;
  document.title = content.meta.title;

  let description = document.querySelector<HTMLMetaElement>('meta[name="description"]');
  if (!description) {
    description = document.createElement('meta');
    description.name = 'description';
    document.head.append(description);
  }
  description.content = content.meta.description;
}

function mount(): void {
  const app = document.getElementById('app');
  if (!app) throw new Error('Elemento #app não encontrado em index.html');
  app.innerHTML = renderPage(content);
}

// Voltando da sala, a página nasce escondida e os pontos a formam (dive-door.ts).
const back = takeOver('site');
if (back !== null) document.documentElement.classList.add('is-crossing', 'is-arriving', 'is-veiled');

applyMeta();
mount();
initReveals();
initPhotoReveals();
initCarousels();
initSmoothScroll();

function wet(): void {
  let ink: InkEngine | null = null;
  try {
    ink = initSiteInk(back !== null);
  } catch (e) {
    console.error(e);
  }
  // Sem tinta, é aqui que a página escondida aparece.
  initDoor(ink, back);
}

if (back === null) wet();
else {
  // Montar a tinta trava a página: antes, o anel já tem de estar na tela, girando.
  veil.raise(back, content.hero.dive.disconnecting);
  requestAnimationFrame(() => setTimeout(wet));
}
