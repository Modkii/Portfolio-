/**
 * Todo o conteúdo do site vive neste arquivo.
 *
 * - Troque os textos entre colchetes pelos seus. Nenhum texto fica fixo no markup.
 * - Quebra de linha em títulos: use "\n" dentro da string.
 * - Imagens: coloque os arquivos em /public/img e aponte o caminho em `src`
 *   (ex.: "/img/projeto-1.jpg"). Com `src: null` a página mostra um bloco
 *   cinza com a proporção e a dimensão recomendada escritas dentro.
 */

export interface Link {
  label: string;
  href: string;
  external?: boolean;
}

export interface ImageSlot {
  src: string | null;
  alt: string;
  /** Proporção largura:altura, ex. "3:2" */
  ratio: string;
  /** Dimensão recomendada, escrita no placeholder */
  recommended: string;
}

export interface SectionHead {
  number: string;
  title: string;
  lead: string;
}

export interface Project {
  title: string;
  description: string;
  stack: string[];
  year: string;
  links: Link[];
  image: ImageSlot;
}

export interface Photo {
  image: ImageSlot;
  place: string;
  year: string;
}

export interface SiteContent {
  meta: {
    lang: string;
    title: string;
    description: string;
  };
  nav: {
    name: string;
    ariaLabel: string;
    skipLabel: string;
    links: Link[];
    contact: Link;
  };
  hero: {
    number: string;
    name: string;
    role: string;
    intro: string;
    corners: {
      location: string;
      year: string;
      availability: string;
    };
    scrollHint: string;
  };
  about: SectionHead & {
    blocks: string[];
    stack: { label: string; items: string[] };
    facts: { label: string; value: string }[];
  };
  projects: SectionHead & {
    items: Project[];
    linksLabel: string;
  };
  photography: SectionHead & {
    photos: Photo[];
    more: Link;
  };
  contact: SectionHead & {
    headline: string;
    emailLabel: string;
    linksLabel: string;
    topLabel: string;
    email: string;
    columns: { title: string; links: Link[] }[];
    footer: { copyright: string; note: string };
  };
}

export const content: SiteContent = {
  meta: {
    lang: 'pt-BR',
    title: '[SEU NOME], Engenheiro de Software',
    description: '[DESCRIÇÃO PARA BUSCADORES E REDES, ATÉ 155 CARACTERES, EM UMA FRASE]',
  },

  nav: {
    name: '[SEU NOME]',
    ariaLabel: 'Seções do site',
    skipLabel: 'Pular para o conteúdo',
    links: [
      { label: 'Sobre', href: '#sobre' },
      { label: 'Projetos', href: '#projetos' },
      { label: 'Fotografia', href: '#fotografia' },
    ],
    contact: { label: 'Contato', href: '#contato' },
  },

  hero: {
    number: '01',
    name: '[SEU NOME]',
    role: 'Engenheiro\nde Software',
    intro: '[FRASE DE APRESENTAÇÃO, ATÉ 20 PALAVRAS: O QUE VOCÊ FAZ, PARA QUEM E O QUE TE MOVE]',
    corners: {
      location: '[CIDADE, UF]',
      year: '2026',
      availability: '[DISPONÍVEL PARA NOVOS PROJETOS]',
    },
    scrollHint: 'Rolar',
  },

  about: {
    number: '02',
    title: 'Sobre',
    lead: '[UMA LINHA QUE RESUME QUEM VOCÊ É, ATÉ 15 PALAVRAS]',
    blocks: [
      '[BLOCO 1, TRAJETÓRIA: ONDE COMEÇOU, O QUE FAZ HOJE E O QUE PROCURA. ENTRE 40 E 60 PALAVRAS, O BASTANTE PARA QUATRO LINHAS NESTA COLUNA.]',
      '[BLOCO 2, COMO VOCÊ TRABALHA: O QUE VALORIZA EM CÓDIGO, EM TIMES E EM PRODUTO. ENTRE 40 E 60 PALAVRAS.]',
      '[BLOCO 3, OPCIONAL, FORA DO TRABALHO: FOTOGRAFIA E OUTROS INTERESSES. ATÉ 40 PALAVRAS.]',
    ],
    stack: {
      label: 'Stack e ferramentas',
      items: [
        '[LINGUAGEM 1]',
        '[LINGUAGEM 2]',
        '[FRAMEWORK 1]',
        '[FRAMEWORK 2]',
        '[BANCO DE DADOS]',
        '[INFRA OU CLOUD]',
        '[FERRAMENTA 1]',
        '[FERRAMENTA 2]',
      ],
    },
    facts: [
      { label: 'Base', value: '[CIDADE, UF]' },
      { label: 'Experiência', value: '[N ANOS]' },
      { label: 'Foco', value: '[ÁREA PRINCIPAL, EX.: BACK-END]' },
      { label: 'Idiomas', value: '[PORTUGUÊS, INGLÊS]' },
    ],
  },

  projects: {
    number: '03',
    title: 'Projetos',
    lead: '[UMA LINHA SOBRE O TIPO DE TRABALHO QUE VOCÊ MOSTRA AQUI, ATÉ 15 PALAVRAS]',
    linksLabel: 'Links',
    items: [
      {
        title: '[NOME DO PROJETO 1]',
        description: '[O QUE É, PARA QUEM E QUAL FOI O SEU PAPEL. ENTRE 25 E 40 PALAVRAS, DUAS OU TRÊS LINHAS.]',
        stack: ['[TECNOLOGIA]', '[TECNOLOGIA]', '[TECNOLOGIA]'],
        year: '[ANO]',
        links: [
          { label: 'Repositório', href: '[LINK DO REPOSITÓRIO]', external: true },
          { label: 'Demo', href: '[LINK DA DEMO]', external: true },
        ],
        image: { src: null, alt: '[DESCRIÇÃO DA IMAGEM DO PROJETO 1]', ratio: '16:10', recommended: '1600 x 1000 px' },
      },
      {
        title: '[NOME DO PROJETO 2]',
        description: '[O QUE É, PARA QUEM E QUAL FOI O SEU PAPEL. ENTRE 25 E 40 PALAVRAS, DUAS OU TRÊS LINHAS.]',
        stack: ['[TECNOLOGIA]', '[TECNOLOGIA]', '[TECNOLOGIA]', '[TECNOLOGIA]'],
        year: '[ANO]',
        links: [{ label: 'Repositório', href: '[LINK DO REPOSITÓRIO]', external: true }],
        image: { src: null, alt: '[DESCRIÇÃO DA IMAGEM DO PROJETO 2]', ratio: '16:10', recommended: '1600 x 1000 px' },
      },
      {
        title: '[NOME DO PROJETO 3]',
        description: '[O QUE É, PARA QUEM E QUAL FOI O SEU PAPEL. ENTRE 25 E 40 PALAVRAS, DUAS OU TRÊS LINHAS.]',
        stack: ['[TECNOLOGIA]', '[TECNOLOGIA]'],
        year: '[ANO]',
        links: [
          { label: 'Repositório', href: '[LINK DO REPOSITÓRIO]', external: true },
          { label: 'Demo', href: '[LINK DA DEMO]', external: true },
        ],
        image: { src: null, alt: '[DESCRIÇÃO DA IMAGEM DO PROJETO 3]', ratio: '16:10', recommended: '1600 x 1000 px' },
      },
      {
        title: '[NOME DO PROJETO 4]',
        description: '[O QUE É, PARA QUEM E QUAL FOI O SEU PAPEL. ENTRE 25 E 40 PALAVRAS, DUAS OU TRÊS LINHAS.]',
        stack: ['[TECNOLOGIA]', '[TECNOLOGIA]', '[TECNOLOGIA]'],
        year: '[ANO]',
        links: [{ label: 'Demo', href: '[LINK DA DEMO]', external: true }],
        image: { src: null, alt: '[DESCRIÇÃO DA IMAGEM DO PROJETO 4]', ratio: '16:10', recommended: '1600 x 1000 px' },
      },
    ],
  },

  photography: {
    number: '04',
    title: 'Fotografia',
    lead: '[UMA LINHA SOBRE SUA RELAÇÃO COM A FOTOGRAFIA, ATÉ 15 PALAVRAS]',
    photos: [
      { image: { src: null, alt: '[DESCRIÇÃO DA FOTO 1]', ratio: '3:2', recommended: '1800 x 1200 px' }, place: '[LOCAL]', year: '[ANO]' },
      { image: { src: null, alt: '[DESCRIÇÃO DA FOTO 2]', ratio: '2:3', recommended: '1200 x 1800 px' }, place: '[LOCAL]', year: '[ANO]' },
      { image: { src: null, alt: '[DESCRIÇÃO DA FOTO 3]', ratio: '4:5', recommended: '1440 x 1800 px' }, place: '[LOCAL]', year: '[ANO]' },
      { image: { src: null, alt: '[DESCRIÇÃO DA FOTO 4]', ratio: '1:1', recommended: '1600 x 1600 px' }, place: '[LOCAL]', year: '[ANO]' },
      { image: { src: null, alt: '[DESCRIÇÃO DA FOTO 5]', ratio: '16:9', recommended: '1920 x 1080 px' }, place: '[LOCAL]', year: '[ANO]' },
      { image: { src: null, alt: '[DESCRIÇÃO DA FOTO 6]', ratio: '3:2', recommended: '1800 x 1200 px' }, place: '[LOCAL]', year: '[ANO]' },
    ],
    more: { label: 'Ver mais', href: '[LINK PARA O PORTFÓLIO DE FOTOS]', external: true },
  },

  contact: {
    number: '05',
    title: 'Contato',
    lead: '[UMA LINHA SOBRE O QUE VOCÊ ESTÁ ABERTO A RECEBER, ATÉ 15 PALAVRAS]',
    headline: '[FRASE GRANDE DE CONVITE, ATÉ 8 PALAVRAS]',
    emailLabel: 'E-mail',
    linksLabel: 'Links',
    topLabel: 'Voltar ao topo',
    email: '[SEU@EMAIL.COM]',
    columns: [
      { title: 'Código', links: [{ label: 'GitHub', href: '[LINK DO GITHUB]', external: true }] },
      { title: 'Rede', links: [{ label: 'LinkedIn', href: '[LINK DO LINKEDIN]', external: true }] },
      { title: 'Fotografia', links: [{ label: 'Instagram', href: '[LINK DO INSTAGRAM]', external: true }] },
      { title: 'Documentos', links: [{ label: 'Currículo (PDF)', href: '[/curriculo.pdf]' }] },
    ],
    footer: {
      copyright: '© 2026 [SEU NOME]',
      note: '[CIDADE, UF]',
    },
  },
};
