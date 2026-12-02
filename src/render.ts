/**
 * Transforma o conteúdo (src/content.ts) em HTML semântico.
 * Fase 1: nav, hero e as cabeças das seções 02 a 05, com número, título e linhas.
 */
import type { SectionHead, SiteContent } from './content';

const ESC: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

/** Escapa texto para HTML. */
export const esc = (s: string): string => s.replace(/[&<>"']/g, (c) => ESC[c] ?? c);

/** Escapa e converte "\n" em <br>. */
export const lines = (s: string): string => esc(s).split('\n').join('<br>');

function nav(c: SiteContent['nav']): string {
  const links = c.links
    .map((l) => `<a class="label" href="${esc(l.href)}">${esc(l.label)}</a>`)
    .join('\n      ');

  return `
<header class="nav">
  <div class="wrap grid nav__row">
    <a class="nav__name label" href="#inicio">${esc(c.name)}</a>
    <nav class="nav__links" aria-label="${esc(c.ariaLabel)}">
      ${links}
    </nav>
    <a class="nav__contact label" href="${esc(c.contact.href)}">${esc(c.contact.label)}</a>
  </div>
</header>`;
}

function hero(c: SiteContent['hero'], scrollTarget: string): string {
  return `
<section class="hero" id="inicio" aria-labelledby="hero-title">
  <div class="wrap grid hero__grid">
    <p class="hero__corner hero__corner--tl micro">${esc(c.corners.location)}</p>
    <p class="hero__corner hero__corner--tr micro">${esc(c.corners.year)}</p>
    <h1 class="hero__role display" id="hero-title">${lines(c.role)}</h1>
    <span class="hero__num label">${esc(c.number)}</span>
    <p class="hero__name label">${esc(c.name)}</p>
    <p class="hero__intro">${esc(c.intro)}</p>
    <a class="hero__scroll micro" href="${esc(scrollTarget)}">
      <span class="hero__scroll-line" aria-hidden="true"></span>
      <span>${esc(c.scrollHint)}</span>
    </a>
    <p class="hero__avail micro">${esc(c.corners.availability)}</p>
  </div>
</section>`;
}

function sectionHead(s: SectionHead, id: string): string {
  return `
    <div class="grid section__head">
      <span class="section__num label">${esc(s.number)}</span>
      <h2 class="section__title display" id="${id}-title">${lines(s.title)}</h2>
      <p class="section__lead">${esc(s.lead)}</p>
    </div>`;
}

interface SectionOptions {
  tag?: 'section' | 'footer';
  theme?: 'light';
}

function section(s: SectionHead, id: string, opts: SectionOptions = {}): string {
  const tag = opts.tag ?? 'section';
  const theme = opts.theme ? ` data-theme="${opts.theme}"` : '';

  return `
<${tag} class="section" id="${id}" aria-labelledby="${id}-title"${theme}>
  <div class="wrap">${sectionHead(s, id)}
    <div class="section__body"></div>
  </div>
</${tag}>`;
}

export function renderPage(c: SiteContent): string {
  return [
    nav(c.nav),
    '<main>',
    hero(c.hero, c.nav.links[0]?.href ?? '#sobre'),
    section(c.about, 'sobre'),
    section(c.projects, 'projetos'),
    section(c.photography, 'fotografia', { theme: 'light' }),
    '</main>',
    section(c.contact, 'contato', { tag: 'footer' }),
  ].join('\n');
}
