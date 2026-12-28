/**
 * Transforma o conteúdo (src/content.ts) em HTML semântico.
 *
 * Atributos de dados usados pelo resto do site:
 * - data-island: bloco que a tinta contorna (e com menos pontos por trás)
 * - data-quiet: texto pequeno que só fica com menos pontos por trás
 * - data-reveal: texto que entra por máscara de linha ao rolar
 */
import type { ImageSlot, Link, Project, SectionHead, SiteContent } from './content';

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

/** Número de item com dois dígitos: 1 -> "01". */
const pad2 = (n: number): string => String(n).padStart(2, '0');

/** "16:10" -> "16 / 10" para aspect-ratio; cai para "4 / 3" se vier torto. */
function aspect(ratio: string): string {
  const m = /^\s*(\d+(?:\.\d+)?)\s*:\s*(\d+(?:\.\d+)?)\s*$/.exec(ratio);
  return m ? `${m[1]} / ${m[2]}` : '4 / 3';
}

function externalAttrs(external?: boolean): string {
  return external ? ' target="_blank" rel="noopener noreferrer"' : '';
}

/** Arquivo para baixar (com o nome dado) ou link externo em nova aba. */
function linkAttrs(l: Link): string {
  return l.download ? ` download="${esc(l.download)}"` : externalAttrs(l.external);
}

/** Imagem real ou bloco cinza com a proporção e a dimensão recomendada. */
function image(slot: ImageSlot, className: string, loading: 'lazy' | 'eager' = 'lazy'): string {
  const ar = aspect(slot.ratio);
  if (slot.src) {
    return `<img class="${className}" src="${esc(slot.src)}" alt="${esc(slot.alt)}" loading="${loading}" decoding="async" style="aspect-ratio: ${ar}">`;
  }
  return `<div class="placeholder ${className}" role="img" aria-label="${esc(slot.alt)}" style="aspect-ratio: ${ar}">
      <span class="micro">${esc(slot.ratio)}</span>
      <span class="micro">${esc(slot.recommended)}</span>
    </div>`;
}

function nav(c: SiteContent['nav']): string {
  const links = c.links
    .map((l) => `<a class="label" href="${esc(l.href)}">${esc(l.label)}</a>`)
    .join('\n      ');

  return `
<a class="skip-link" href="#conteudo">${esc(c.skipLabel)}</a>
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

/** Indicador de rolar: linha de 1px que cresce e encolhe, mais o rótulo. */
function scrollHint(target: string, label: string, opts: { className?: string; up?: boolean } = {}): string {
  const cls = ['scroll-hint', opts.up ? 'scroll-hint--up' : '', opts.className ?? ''].filter(Boolean).join(' ');
  return `<a class="${cls}" href="${esc(target)}" data-quiet data-lit>
      <span class="scroll-hint__line" aria-hidden="true"></span>
      <span class="scroll-hint__label">${esc(label)}</span>
    </a>`;
}

function hero(c: SiteContent['hero'], scrollTarget: string): string {
  return `
<section class="hero" id="inicio" aria-labelledby="hero-title">
  <div class="wrap grid hero__grid">
    <p class="hero__corner hero__corner--tl micro" data-quiet>${esc(c.corners.location)}</p>
    <p class="hero__corner hero__corner--tr micro" data-quiet>${esc(c.corners.year)}</p>
    <h1 class="hero__title display" id="hero-title">${lines(c.name)}</h1>
    <span class="hero__num label" data-quiet>${esc(c.number)}</span>
    <p class="hero__sub label" data-quiet>${esc(c.role)}</p>
    <p class="hero__intro" data-quiet>${esc(c.intro)}</p>
    <div class="hero__dive">
      <a class="btn" href="${esc(c.dive.href)}" aria-describedby="dive-note" data-dive>${esc(c.dive.label)}</a>
      <p class="hero__note" id="dive-note" data-quiet>${esc(c.dive.note)}</p>
    </div>
    ${scrollHint(scrollTarget, c.scrollHint, { className: 'hero__scroll' })}
    <p class="hero__avail micro" data-quiet>${esc(c.corners.availability)}</p>
  </div>
</section>`;
}

function sectionHead(s: SectionHead, id: string): string {
  return `
    <div class="grid section__head">
      <span class="section__num label" data-quiet data-lit>${esc(s.number)}</span>
      <h2 class="section__title display" id="${id}-title" data-reveal data-lit>${lines(s.title)}</h2>
      <p class="section__lead" data-island data-reveal data-lit>${esc(s.lead)}</p>
    </div>`;
}

interface SectionOptions {
  tag?: 'section' | 'footer';
  theme?: 'light';
  body?: string;
  /** Indicador de rolar no fim da seção: alvo e rótulo */
  scroll?: { target: string; label: string; up?: boolean };
}

function section(s: SectionHead, id: string, opts: SectionOptions = {}): string {
  const tag = opts.tag ?? 'section';
  const theme = opts.theme ? ` data-theme="${opts.theme}"` : '';
  const body = opts.body ?? '<div class="section__body"></div>';
  const hint = opts.scroll
    ? `
    <div class="section__scroll">${scrollHint(opts.scroll.target, opts.scroll.label, { up: opts.scroll.up })}</div>`
    : '';

  return `
<${tag} class="section" id="${id}" aria-labelledby="${id}-title"${theme}>
  <div class="wrap">${sectionHead(s, id)}
    ${body}${hint}
  </div>
</${tag}>`;
}

/* 02 Sobre ------------------------------------------------------------- */
function about(c: SiteContent['about']): string {
  const blocks = c.blocks.map((b) => `<p class="about__block" data-reveal>${esc(b)}</p>`).join('\n        ');
  const stack = c.stack.items.map((i) => `<li data-reveal>${esc(i)}</li>`).join('\n          ');
  const facts = c.facts
    .map(
      (f) => `<div class="about__fact">
            <dt class="label" data-reveal>${esc(f.label)}</dt>
            <dd data-reveal>${esc(f.value)}</dd>
          </div>`,
    )
    .join('\n          ');

  return `
    <div class="grid about">
      <div class="about__text" data-island>
        ${blocks}
      </div>
      <div class="about__stack" data-island>
        <h3 class="label about__heading">${esc(c.stack.label)}</h3>
        <ul class="about__list">
          ${stack}
        </ul>
      </div>
      <dl class="about__facts" data-island>
          ${facts}
      </dl>
    </div>`;
}

/* 03 Projetos ----------------------------------------------------------- */
/* Carrossel horizontal: um projeto no centro e um de cada lado. O JS em
   src/carousel.ts posiciona os cards (data-pos) e liga os pontos das imagens.
   Sem JS, os cards ficam empilhados como lista. */
function project(p: Project, index: number, total: number): string {
  const stack = p.stack.map((s) => `<li>${esc(s)}</li>`).join('');
  const links = p.links
    .map((l) => `<a href="${esc(l.href)}"${externalAttrs(l.external)}>${esc(l.label)}</a>`)
    .join('\n          ');

  return `
      <li class="project" aria-roledescription="slide" aria-label="${index + 1} de ${total}: ${esc(p.title)}">
        <figure class="project__media">
          <div class="reveal-frame" data-dots-manual style="aspect-ratio: ${aspect(p.image.ratio)}">${image(p.image, 'project__image', 'eager')}</div>
        </figure>
        <div class="project__body">
          <span class="project__num label" aria-hidden="true">${pad2(index + 1)} / ${pad2(total)}</span>
          <h3 class="project__title display">${esc(p.title)}</h3>
          <p class="project__desc">${esc(p.description)}</p>
          <ul class="project__stack label">${stack}</ul>
          <p class="project__meta label">
            <span class="project__context">${esc(p.context)}</span>
            ${links}
          </p>
        </div>
      </li>`;
}

function projects(c: SiteContent['projects']): string {
  const total = c.items.length;
  return `
    <div class="carousel" data-carousel role="region" aria-roledescription="carrossel" aria-label="${esc(c.title)}">
      <div class="carousel__controls">
        <button class="carousel__btn label" type="button" data-carousel-prev aria-label="Projeto anterior">&larr;</button>
        <span class="carousel__count label" data-carousel-count aria-hidden="true">${pad2(1)} / ${pad2(total)}</span>
        <button class="carousel__btn label" type="button" data-carousel-next aria-label="Próximo projeto">&rarr;</button>
      </div>
      <div class="carousel__stage" data-island>
        <ol class="projects carousel__track">${c.items.map((p, i) => project(p, i, total)).join('')}
        </ol>
      </div>
      <p class="sr-only" aria-live="polite" data-carousel-status></p>
    </div>`;
}

/* 04 Fotografia --------------------------------------------------------- */
function photography(c: SiteContent['photography']): string {
  const photos = c.photos
    .map(
      (p, i) => `
      <figure class="photo photo--${i + 1}" data-lit>
        <div class="photo__frame reveal-frame" style="aspect-ratio: ${aspect(p.image.ratio)}">${image(p.image, 'photo__img')}</div>
      </figure>`,
    )
    .join('');

  return `
    <div class="grid photos">${photos}
    </div>
    <p class="photos__more" data-lit>
      <a class="label" href="${esc(c.more.href)}"${externalAttrs(c.more.external)}>${esc(c.more.label)}</a>
    </p>`;
}

/* 05 Contato / rodapé --------------------------------------------------- */
function contact(c: SiteContent['contact']): string {
  const columns = c.columns
    .map(
      (col) => `
        <div class="contact__col">
          <h3 class="label contact__col-title">${esc(col.title)}</h3>
          <ul>${col.links
            .map((l) => `<li><a class="label" href="${esc(l.href)}"${linkAttrs(l)}>${esc(l.label)}</a></li>`)
            .join('')}</ul>
        </div>`,
    )
    .join('');

  return `
    <div class="grid contact">
      <p class="contact__headline display" data-reveal>${lines(c.headline)}</p>
      <div class="contact__channels">
        <p class="contact__email-wrap" data-island>
          <span class="contact__email-label label">${esc(c.emailLabel)}</span>
          <a class="contact__email" href="mailto:${esc(c.email)}">${esc(c.email)}</a>
        </p>
        <p class="contact__email-wrap" data-island>
          <span class="contact__email-label label">${esc(c.phoneLabel)}</span>
          <a class="contact__email" href="tel:${esc(c.phone.replace(/[^+\d]/g, ''))}">${esc(c.phone)}</a>
        </p>
      </div>
      <nav class="contact__columns" aria-label="${esc(c.linksLabel)}" data-island>${columns}
      </nav>
    </div>
    <div class="footer-line" data-quiet>
      <span class="micro">${esc(c.footer.copyright)}</span>
      <span class="micro">${esc(c.footer.note)}</span>
    </div>`;
}

export function renderPage(c: SiteContent): string {
  return [
    nav(c.nav),
    '<main id="conteudo" tabindex="-1">',
    hero(c.hero, c.nav.links[0]?.href ?? '#sobre'),
    section(c.about, 'sobre', { body: about(c.about), scroll: { target: '#projetos', label: c.hero.scrollHint } }),
    section(c.projects, 'projetos', { body: projects(c.projects), scroll: { target: '#fotografia', label: c.hero.scrollHint } }),
    section(c.photography, 'fotografia', {
      theme: 'light',
      body: photography(c.photography),
      scroll: { target: '#contato', label: c.hero.scrollHint },
    }),
    '</main>',
    section(c.contact, 'contato', {
      tag: 'footer',
      body: contact(c.contact),
      scroll: { target: '#inicio', label: c.contact.topLabel, up: true },
    }),
  ].join('\n');
}
