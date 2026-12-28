/** O que vai escrito em cada pedra, sempre a partir de src/content.ts. */
import { content, type Link } from '../content';
import { wrap, type Line } from './inscription';

const gap: Line = { text: '' };
const title = (text: string): Line[] => [{ text, scale: 2 }, gap];

const { about, contact, hero, projects, photography } = content;

/** Nomes gravados sobre as entradas das outras salas */
export const projectsName = projects.title;
export const galleryName = photography.title;

/** Entrada: só o nome e o cargo; o resto já está no Sobre */
export const entryName = hero.name.replace('\n', ' ');
export const entryRole = hero.role;

export const ABOUT_COLS = 33;
export const CONTACT_COLS = 34;

/** Nome do projeto na lâmina do corredor, uma palavra por linha (PortãoZero são duas) */
export const projectSign = (i: number): Line[] =>
  projects.items[i].title.split(/ |(?<=\p{Ll})(?=\p{Lu})/u).map((text) => ({ text }));

/** Letras por linha nas pedras das salas de projeto */
export const STONE_COLS = 27;

const [cardex, alerta, portao, lupa, sample] = projects.items;
type Project = (typeof projects.items)[number];
const sentences = (text: string): string[] => text.split(/(?<=\.) /);
const pad = (n: number): string => String(n).padStart(2, '0');
/** Parágrafos, com um respiro antes de cada um */
const paragraphs = (texts: string[]): Line[] => texts.flatMap((text) => [gap, ...wrap(text, STONE_COLS)]);

/** Número e contexto, como no card do site */
export const projectTag = (p: Project): string => `${pad(projects.items.indexOf(p) + 1)}/${pad(projects.items.length)} · ${p.context}`;
/** O que ainda está por preencher em content.ts, entre colchetes, não aparece aqui. */
export const projectStack = (p: Project): string[] => p.stack.filter((item) => !item.startsWith('['));

/** Pedra esquerda: nome, contexto e o que é */
const front = (p: Project, texts: string[], name = [p.title]): Line[] => [
  ...name.map((text) => ({ text, scale: 2 })),
  gap,
  ...wrap(projectTag(p), STONE_COLS),
  ...paragraphs(texts),
];
/** Links do projeto lado a lado, como no card do site; sem links, sem linha */
const linkRow = (p: Project): Line[] => (p.links.length ? [gap, { text: p.links.map((l) => l.label).join('   '), scale: 1.25, link: true }] : []);
/** Pedra direita: do que é feito, o resto da descrição e os links */
const back = (p: Project, texts: string[]): Line[] => [
  ...title('Stack'),
  ...projectStack(p).flatMap((item) => wrap(item, STONE_COLS)),
  ...paragraphs(texts),
  ...linkRow(p),
];

// As duas primeiras frases dizem o que é; o resto, como funciona.
const cardexText = sentences(cardex.description);
export const cardexLeft = front(cardex, cardexText.slice(0, 2));
export const cardexRight = back(cardex, cardexText.slice(2));

const [warns, ...guards] = sentences(alerta.description);
export const alertaLeft = front(alerta, [warns], alerta.title.split(' '));
export const alertaRight = back(alerta, guards);

/** O que as cataratas despejam: o projeto inteiro, letra por letra, no meio de símbolos */
const SIGNS = '<>/{}[]#%+=*&$;:|01';
export const alertaStream = [...`${alerta.stack.join('')}${alerta.description}`.toUpperCase().replace(/[^\p{L}\d]/gu, '')].flatMap((char, i) =>
  i % 2 ? [char, SIGNS[(i * 7) % SIGNS.length]] : [char],
);

// Uma frase só, comprida: ela se parte onde começam os avisos.
const [boarding, notices] = portao.description.split(/, (?=avisos)/);

export const portaoLeft = front(portao, [`${boarding}.`]);
export const portaoRight = back(portao, [notices ?? '']);

/** Painel de partidas: cenário, como o de qualquer rodoviária */
export const departures: Line[] = [
  'HORA  DESTINO       PORTÃO',
  '06:10 SÃO PAULO        0',
  '06:25 CAMPINAS         3',
  '06:40 SANTOS           1',
  '07:05 CURITIBA         2',
].map((text) => ({ text }));

const [reports, ...map] = sentences(lupa.description);
export const lupaLeft = front(lupa, [reports]);
export const lupaRight = back(lupa, map);

// Uma frase só: ela se parte onde a leitura vira conta.
const [reads, measures] = sample.description.split(/, (?=calcula)/);

export const sampleLeft = front(sample, [`${reads}.`]);
export const sampleRight = back(sample, [measures ?? '']);

/** Pedra direita de cada projeto, na ordem de content.ts */
export const projectBacks = [cardexRight, alertaRight, portaoRight, lupaRight, sampleRight];

/** O que o painel do microscópio mostra, dois nomes de cada lado; o último é o de risco */
export const samplePanel = ['LEITURA', 'MÁSCARA', 'VOLUME', 'RISCO'];

const aboutText = (text: string): Line[] => [gap, ...wrap(text, ABOUT_COLS)];
const [study, practice, beyond] = about.blocks;

/** Pilar esquerdo: quem é e o que já fez */
export const aboutLeft: Line[] = [...title(about.title), ...wrap(about.lead, ABOUT_COLS), ...aboutText(study), ...aboutText(practice)];

/** Pilar direito: com o que trabalha, o que faz fora do código e os dados pessoais */
export const aboutRight: Line[] = [
  ...title('Stack'),
  ...about.stack.items.flatMap((item) => wrap(item, ABOUT_COLS)),
  ...aboutText(beyond),
  gap,
  ...about.facts.flatMap((f) => wrap(f.value, ABOUT_COLS)),
];

/** Mensagem que já vai começada no aplicativo de e-mail de quem clica */
const draft = `subject=${encodeURIComponent('Contato pelo portfólio')}&body=${encodeURIComponent('Olá, Gabriel!\r\n\r\n')}`;

/** Tudo o que se clica no Contato. O currículo abre em outra aba, sem baixar. */
export const contactLinks: Link[] = [
  { label: contact.email, href: `mailto:${contact.email}?${draft}` },
  { label: contact.phone, href: `tel:${contact.phone.replace(/[^+\d]/g, '')}` },
  ...contact.columns.flatMap((c) => c.links.map(({ label, href }) => ({ label, href, external: true }))),
];

/** E-mail e telefone numa linha cada; o resto em duas colunas */
const [mail, phone, ...pages] = contactLinks.map((l) => l.label);
const contactRows = [mail, phone, ...pages.flatMap((label, i) => (i % 2 ? [] : [`${label.padEnd(12)}${pages[i + 1] ?? ''}`.trimEnd()]))];

/** Monólito */
export const contactLines: Line[] = [
  ...title(contact.title),
  ...wrap(contact.headline, CONTACT_COLS),
  gap,
  ...wrap(contact.lead, CONTACT_COLS),
  ...contactRows.flatMap((text) => [gap, gap, { text, scale: 1.25, link: true }]),
];
