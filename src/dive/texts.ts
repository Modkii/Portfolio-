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

/** Letras por linha nas pedras das salas de projeto */
export const STONE_COLS = 24;

const [cardex, alerta, portao, lupa, sample] = projects.items;
const sentences = (text: string): string[] => text.split(/(?<=\.) /);
/** Descrição em frases; a segunda explica a Pokédex antes de chegar aos carros */
const [what, how, ...rest] = sentences(cardex.description);

/** Pedra esquerda do Cardex: o que é */
export const cardexLeft: Line[] = [
  ...title(cardex.title),
  ...wrap(cardex.context, STONE_COLS),
  gap,
  ...wrap(what, STONE_COLS),
  gap,
  ...wrap(how?.split(': ').pop() ?? '', STONE_COLS),
];

/** Pedra direita: do que é feito */
export const cardexRight: Line[] = [
  ...title('Stack'),
  ...cardex.stack.flatMap((item) => wrap(item, STONE_COLS)),
  ...rest.flatMap((text) => [gap, ...wrap(text, STONE_COLS)]),
];

const [warns, ...guards] = sentences(alerta.description);

/** Pedra esquerda do Alerta Enchente: o que é */
export const alertaLeft: Line[] = [
  ...alerta.title.split(' ').map((text) => ({ text, scale: 2 })),
  gap,
  ...wrap(alerta.context, STONE_COLS),
  gap,
  ...wrap(warns, STONE_COLS),
];

/** Pedra direita: do que é feito */
export const alertaRight: Line[] = [
  ...title('Stack'),
  ...alerta.stack.flatMap((item) => wrap(item, STONE_COLS)),
  ...guards.flatMap((text) => [gap, ...wrap(text, STONE_COLS)]),
];

/** O que as cataratas despejam: o projeto inteiro, letra por letra, no meio de símbolos */
const SIGNS = '<>/{}[]#%+=*&$;:|01';
export const alertaStream = [...`${alerta.stack.join('')}${alerta.description}`.toUpperCase().replace(/[^\p{L}\d]/gu, '')].flatMap((char, i) =>
  i % 2 ? [char, SIGNS[(i * 7) % SIGNS.length]] : [char],
);

// Uma frase só, comprida: ela se parte onde começam os avisos.
const [boarding, notices] = portao.description.split(/, (?=avisos)/);

/** Pedra esquerda do PortãoZero: o que é */
export const portaoLeft: Line[] = [
  ...portao.title.split(/(?=Z)/).map((text) => ({ text, scale: 2 })),
  gap,
  ...wrap(portao.context, STONE_COLS),
  gap,
  ...wrap(`${boarding}.`, STONE_COLS),
];

/** Pedra direita: do que é feito */
export const portaoRight: Line[] = [
  ...title('Stack'),
  ...portao.stack.flatMap((item) => wrap(item, STONE_COLS)),
  gap,
  ...wrap(notices ?? '', STONE_COLS),
];

/** Painel de partidas: cenário, como o de qualquer rodoviária */
export const departures: Line[] = [
  'HORA  DESTINO       PORTÃO',
  '06:10 SÃO PAULO        0',
  '06:25 CAMPINAS         3',
  '06:40 SANTOS           1',
  '07:05 CURITIBA         2',
].map((text) => ({ text }));

const [reports, ...map] = sentences(lupa.description);

/** Pedra esquerda da Lupa: o que é */
export const lupaLeft: Line[] = [...title(lupa.title), ...wrap(lupa.context, STONE_COLS), gap, ...wrap(reports, STONE_COLS)];

/** Pedra direita: do que é feito. O que ainda está por preencher não vai para a pedra. */
export const lupaRight: Line[] = [
  ...title('Stack'),
  ...lupa.stack.filter((item) => !item.startsWith('[')).flatMap((item) => wrap(item, STONE_COLS)),
  ...map.flatMap((text) => [gap, ...wrap(text, STONE_COLS)]),
];

// Uma frase só: ela se parte onde a leitura vira conta.
const [reads, measures] = sample.description.split(/, (?=calcula)/);

/** Pedra esquerda da SampleView: o que é */
export const sampleLeft: Line[] = [...title(sample.title), ...wrap(sample.context, STONE_COLS), gap, ...wrap(`${reads}.`, STONE_COLS)];

/** Pedra direita: do que é feito */
export const sampleRight: Line[] = [
  ...title('Stack'),
  ...sample.stack.flatMap((item) => wrap(item, STONE_COLS)),
  gap,
  ...wrap(measures ?? '', STONE_COLS),
];

/** O que o painel do microscópio mostra, dois nomes de cada lado; o último é o de risco */
export const samplePanel = ['LEITURA', 'MÁSCARA', 'VOLUME', 'RISCO'];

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
