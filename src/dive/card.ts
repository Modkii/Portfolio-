/**
 * Ficha do projeto: o card do site inteiro (imagem, descrição, tecnologias,
 * contexto e links), aberta por um botão que fica à vista em cada sala. As pedras
 * dão a sala; a ficha dá a leitura calma e os links que se podem clicar.
 */
import { content } from '../content';
import { make } from './dom';
import { projectStack, projectTag } from './texts';

type Link = (typeof content.projects.items)[number]['links'][number];

function anchor(link: Link, className: string, title: string): HTMLAnchorElement {
  const a = make('a', className, link.label);
  a.href = link.href;
  a.setAttribute('aria-label', `${link.label} do ${title}${link.external ? ' (abre em outra aba)' : ''}`);
  if (link.external) {
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
  }
  return a;
}

export class ProjectCard {
  readonly tools = make('div', 'dive-tools');
  readonly panel = make('section', 'dive-card');
  private readonly opener = make('button', 'dive-tool', 'Ficha completa');
  private readonly close = make('button', 'dive-tool dive-card-close', 'Fechar');
  private index = -1;

  /** `onToggle` avisa o HUD, que desliga os marcadores enquanto se lê */
  constructor(private readonly onToggle: (open: boolean) => void) {
    this.panel.id = 'dive-card';
    this.panel.hidden = true;
    this.tools.hidden = true;
    this.opener.type = this.close.type = 'button';
    this.opener.setAttribute('aria-controls', this.panel.id);
    this.opener.setAttribute('aria-expanded', 'false');
    this.opener.addEventListener('click', () => (this.isOpen ? this.hide() : this.show()));
    this.close.addEventListener('click', () => this.hide());
    // Rolar a ficha ou passar o mouse nela não vira a câmera.
    for (const type of ['pointerdown', 'pointermove', 'pointerup'] as const) this.panel.addEventListener(type, (e) => e.stopPropagation());
  }

  get isOpen(): boolean {
    return !this.panel.hidden;
  }

  /** Sala nova: o projeto dela, ou nenhum. */
  set(project: number | undefined): void {
    this.hide(false);
    this.tools.hidden = project === undefined;
    if (project === undefined) return;
    this.index = project;
    const p = content.projects.items[project];
    this.opener.setAttribute('aria-label', `Ficha completa do ${p.title}`);
    this.tools.replaceChildren(this.opener, ...p.links.map((l) => anchor(l, 'dive-tool dive-tool-link', p.title)));
  }

  private show(): void {
    const p = content.projects.items[this.index];
    this.panel.setAttribute('aria-label', `Ficha do ${p.title}`);
    const stack = make('ul', 'dive-card-stack');
    stack.append(...projectStack(p).map((item) => make('li', '', item)));
    const links = make('p', 'dive-card-links');
    links.append(...p.links.map((l) => anchor(l, 'dive-tool', p.title)));
    const body = make('div', 'dive-card-body');
    body.append(
      make('p', 'dive-card-tag', projectTag(p)),
      make('h2', 'dive-card-title', p.title),
      make('p', '', p.description),
      make('h3', 'dive-card-heading', 'Tecnologias'),
      stack,
    );
    if (p.links.length) body.append(make('h3', 'dive-card-heading', content.projects.linksLabel), links);
    this.panel.replaceChildren(this.close, body);
    if (p.image.src) {
      const image = make('img', 'dive-card-image');
      image.src = p.image.src;
      image.alt = p.image.alt;
      image.width = 1600;
      image.height = 1000;
      body.before(image);
    }
    this.panel.hidden = false;
    this.panel.scrollTop = 0;
    this.opener.setAttribute('aria-expanded', 'true');
    this.onToggle(true);
    this.close.focus({ preventScroll: true });
  }

  /** Fecha; `back` devolve o foco ao botão que abriu. */
  hide(back = true): void {
    if (!this.isOpen) return;
    this.panel.hidden = true;
    this.opener.setAttribute('aria-expanded', 'false');
    this.onToggle(false);
    if (back) this.opener.focus({ preventScroll: true });
  }
}
