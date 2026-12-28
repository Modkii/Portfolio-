/** O que vai escrito em cada pedra, sempre a partir de src/content.ts. */
import { content } from '../content';
import { wrap, type Line } from './inscription';

const gap: Line = { text: '' };
const title = (text: string): Line[] => [{ text, scale: 2 }, gap];

const { about, contact, projects, photography } = content;

/** Nomes gravados sobre as entradas das outras salas */
export const projectsName = projects.title;
export const galleryName = photography.title;

export const ABOUT_COLS = 18;
export const CONTACT_COLS = 26;

/** Nome do projeto na lâmina do corredor, uma palavra por linha (PortãoZero são duas) */
export const projectSign = (i: number): Line[] =>
  projects.items[i].title.split(/ |(?<=\p{Ll})(?=\p{Lu})/u).map((text) => ({ text }));

const [cardex] = projects.items;
export const CARDEX_COLS = 24;
/** Descrição em frases; a segunda explica a Pokédex antes de chegar aos carros */
const [what, how, ...rest] = cardex.description.split(/(?<=\.) /);

/** Pedra esquerda do Cardex: o que é */
export const cardexLeft: Line[] = [
  ...title(cardex.title),
  ...wrap(cardex.context, CARDEX_COLS),
  gap,
  ...wrap(what, CARDEX_COLS),
  gap,
  ...wrap(how?.split(': ').pop() ?? '', CARDEX_COLS),
];

/** Pedra direita: do que é feito */
export const cardexRight: Line[] = [
  ...title('Stack'),
  ...cardex.stack.flatMap((item) => wrap(item, CARDEX_COLS)),
  ...rest.flatMap((text) => [gap, ...wrap(text, CARDEX_COLS)]),
];

/** Pilar esquerdo: quem é */
export const aboutLeft: Line[] = [
  ...title(about.title),
  ...wrap(about.lead, ABOUT_COLS),
  ...about.facts.filter((f) => f.label !== 'Foco').flatMap((f) => [gap, ...wrap(f.value, ABOUT_COLS)]),
];

/** Pilar direito: com o que trabalha */
export const aboutRight: Line[] = [...title('Stack'), ...about.stack.items.flatMap((item) => wrap(item, ABOUT_COLS))];

/** Monólito */
export const contactLines: Line[] = [
  ...title(contact.title),
  ...wrap(contact.headline, CONTACT_COLS),
  gap,
  ...wrap(contact.lead, CONTACT_COLS),
  gap,
  { text: contact.email },
  { text: contact.phone },
  gap,
  ...contact.columns.flatMap((c) => c.links.map((l) => ({ text: l.label }))),
];
