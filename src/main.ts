import '@fontsource/jetbrains-mono/400.css';
import '@fontsource/jetbrains-mono/500.css';

import './styles/tokens.css';
import './styles/base.css';
import './styles/layout.css';
import './styles/sections.css';

import { initCarousels } from './carousel';
import { content } from './content';
import { initPhotoReveals } from './photo-reveal';
import { renderPage } from './render';
import { initReveals } from './reveal';
import { initSmoothScroll } from './scroll';
import { initSiteInk } from './site-ink';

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

applyMeta();
mount();
initReveals();
initPhotoReveals();
initCarousels();
initSiteInk();
initSmoothScroll();
