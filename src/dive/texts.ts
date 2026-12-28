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
