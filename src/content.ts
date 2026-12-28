/**
 * Todo o conteúdo do site vive neste arquivo.
 *
 * - O que ainda está entre colchetes é um espaço para preencher. Nenhum texto fica fixo no markup.
 * - Quebra de linha em títulos: use "\n" dentro da string.
 * - Imagens: coloque os arquivos em /public/img e aponte o caminho em `src`
 *   (ex.: "/img/projeto-1.jpg"). Com `src: null` a página mostra um bloco
 *   cinza com a proporção e a dimensão recomendada escritas dentro.
 */

export interface Link {
  label: string;
  href: string;
  external?: boolean;
  /** Nome do arquivo: com ele o link baixa o arquivo em vez de abrir. */
  download?: string;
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
  /** Etiqueta curta ao lado dos links: ano, edital, cliente (ex.: "2025", "Challenge FIAP") */
  context: string;
  links: Link[];
  image: ImageSlot;
}

export interface Photo {
  image: ImageSlot;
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
    /** Botão que leva ao ciberespaço, o que ele é, e os recados da passagem */
    dive: Link & { note: string; connecting: string; disconnecting: string };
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
    phoneLabel: string;
    linksLabel: string;
    topLabel: string;
    email: string;
    /** Como aparece na página; o link tel: usa só os dígitos e o + */
    phone: string;
    columns: { title: string; links: Link[] }[];
    footer: { copyright: string; note: string };
  };
}

export const content: SiteContent = {
  meta: {
    lang: 'pt-BR',
    title: 'Gabriel Matias Simões, Engenheiro de Software',
    description:
      'Portfólio de Gabriel Matias Simões, estudante de Engenharia de Software na FIAP com foco em IA, visão computacional e desenvolvimento full stack.',
  },

  nav: {
    name: 'Gabriel Matias',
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
    name: 'Gabriel Matias\nSimões',
    role: 'Engenheiro de Software',
    intro:
      'Estudante de Engenharia de Software na FIAP, com foco em inteligência artificial, visão computacional e desenvolvimento full stack.',
    corners: {
      location: 'Santos e São Paulo, SP',
      year: '2026',
      availability: '[DISPONÍVEL PARA ESTÁGIO E NOVOS PROJETOS]',
    },
    scrollHint: 'Rolar',
    dive: {
      label: 'Mergulhar no ciberespaço',
      href: '/deep-dive.html',
      note: 'Entre numa versão 3D deste portfólio e explore cada parte como um lugar.',
      connecting: 'Conectando',
      disconnecting: 'Desconectando',
    },
  },

  about: {
    number: '02',
    title: 'Sobre',
    lead: 'Engenharia de Software em formação, com foco em IA, machine learning e full stack.',
    blocks: [
      'Curso Engenharia de Software na FIAP, turma de 2024 a 2027. No caminho, construí sistemas completos: sensores IoT em Python falando com APIs REST em Java e Spring Boot, apps em React Native, bancos Oracle, testes com JUnit e Postman. Gosto de levar uma ideia até o app funcionando na mão de alguém.',
      'Tenho experiência prática em integração de APIs, visão computacional e automação de dados: analisei imagens médicas com modelos YOLO e montei plataformas interativas com dados em tempo real. Perfil analítico e orientado a resultados, com aprendizado contínuo e gosto por resolver problemas.',
      'Fora do código, faço fotografia urbana autoral e fotografia de eventos: composição, luz e narrativa visual, com edição no Lightroom e técnicas de processamento de imagem.',
    ],
    stack: {
      label: 'Stack e ferramentas',
      items: [
        'Python',
        'Java · Spring Boot',
        'React · React Native (Expo)',
        'JavaScript · Node.js',
        'Flutter · Firebase',
        'Oracle · SQL',
        'AWS · Azure',
        'YOLO · Visão computacional',
        'Git · JUnit · Postman',
      ],
    },
    facts: [
      { label: 'Formação', value: 'Engenharia de Software, FIAP (2024 a 2027)' },
      { label: 'Foco', value: 'IA, visão computacional e full stack' },
      { label: 'Idiomas', value: 'Português nativo, inglês avançado' },
      { label: 'Local', value: 'Santos e São Paulo, SP' },
    ],
  },

  projects: {
    number: '03',
    title: 'Projetos',
    lead: 'Sistemas completos, do sensor IoT à API e ao aplicativo no celular.',
    linksLabel: 'Links',
    items: [
      {
        title: 'Cardex',
        description:
          'Uma Pokédex de carros para car spotting. Nos jogos de Pokémon, a Pokédex é o catálogo onde fica registrada cada criatura que você encontra; aqui são carros: você fotografa um carro na rua, escolhe o modelo num catálogo de 1.643 versões em 61 marcas e ele entra na coleção como um card, com uma de seis raridades. XP por carro novo, progresso por marca e por coleção, e os carros desenhados em pontos, num preto e branco em que a cor só aparece na raridade. Roda no iPhone pelo Expo Go, fora das lojas.',
        stack: ['React Native (Expo)', 'TypeScript', 'Supabase', 'Skia', 'Reanimated'],
        context: '2026 · App pessoal',
        links: [
          { label: 'Repositório', href: 'https://github.com/Modkii/cardex', external: true },
          { label: 'Vídeo', href: 'https://youtu.be/FAzoMFHwIB4', external: true },
        ],
        image: { src: '/img/projeto-cardex.png', alt: 'Logo do Cardex: carro esportivo desenhado em pontos brancos', ratio: '16:10', recommended: '1600 x 1000 px' },
      },
      {
        title: 'Alerta Enchente',
        description:
          'Monitoramento de enchentes por bairro: sensores IoT simulados em Python enviam o nível do rio e a intensidade da chuva a uma API REST em Java e Spring Boot, que dispara alertas em três níveis para um app React Native em tempo real. Segurança com Spring Security, JWT e BCrypt.',
        stack: ['Python', 'Java', 'Spring Boot', 'Spring Security · JWT', 'Oracle', 'React Native (Expo)', 'JUnit'],
        context: 'Global Solution FIAP',
        links: [
          { label: 'Repositório', href: 'https://github.com/Modkii/flood-alert', external: true },
          { label: 'Vídeo', href: 'https://www.youtube.com/watch?v=ridrLSp0c24', external: true },
        ],
        image: { src: '/img/projeto-alerta-enchente.webp', alt: 'Logo do Alerta Enchente: gota de água caindo sobre um respingo, em azul', ratio: '16:10', recommended: '1600 x 1000 px' },
      },
      {
        title: 'PortãoZero',
        description:
          'Embarque sem fila: liga a compra da passagem ao terminal rodoviário, com check-in que recomenda o portão mais rápido, bilhete com QR assinado (HMAC) que funciona offline, avisos de plataforma em tempo real, modo fiscal com leitura pela câmera e painel web do terminal.',
        stack: ['React Native (Expo)', 'Java', 'Spring Boot', 'JPA · H2', 'HMAC', 'JUnit'],
        context: 'Challenge FIAP · ClickBus',
        links: [
          { label: 'Repositório', href: 'https://github.com/Modkii/Port-o-Zero', external: true },
          { label: 'Vídeo', href: 'https://www.youtube.com/watch?v=sXf-az4qBtc', external: true },
        ],
        image: { src: '/img/projeto-portaozero.webp', alt: 'Logo do PortãoZero: frente de um ônibus em traços roxos luminosos, com linhas de velocidade', ratio: '16:10', recommended: '1600 x 1000 px' },
      },
      {
        title: 'LUPA',
        description:
          'App para moradores reportarem e verem problemas de infraestrutura e segurança da comunidade: falta de água e luz, risco de desabamento, assaltos. Cada relato vai para um mapa interativo que mostra onde a atenção é urgente, para moradores e autoridades.',
        stack: ['App mobile', 'Mapa interativo', '[TECNOLOGIAS]'],
        context: 'Comunidades',
        links: [{ label: 'Repositório', href: 'https://github.com/Modkii/LUPA', external: true }],
        image: { src: '/img/projeto-lupa.webp', alt: 'Logo do LUPA: lupa com um rosto sorridente, branca sobre verde-escuro com ondas de luz', ratio: '16:10', recommended: '1600 x 1000 px' },
      },
      {
        title: 'SampleView',
        description:
          'Análise de amostras médicas com YOLO: o sistema lê as imagens, gera máscaras de segmentação, calcula o volume das estruturas e aponta as áreas de risco para quem avalia o exame.',
        stack: ['Python', 'YOLO', 'Visão computacional', 'Processamento de imagem'],
        context: 'Imagens médicas',
        links: [],
        image: { src: '/img/projeto-sampleview.webp', alt: 'Logo do SampleView: cápsula formando um coração, em tons de vermelho e rosa', ratio: '16:10', recommended: '1600 x 1000 px' },
      },
    ],
  },

  photography: {
    number: '04',
    title: 'Fotografia',
    lead: 'Fotografia urbana autoral e de eventos: composição, luz e narrativa visual, editada no Lightroom.',
    photos: [
      { image: { src: '/img/foto-6.jpg', alt: 'Fachada de restaurante em Shinsekai, Osaka, coberta de painéis iluminados com gato da sorte, Monte Fuji e lanternas, e silhuetas de pessoas na calçada', ratio: '2:3', recommended: '1340 x 2010 px' } },
      { image: { src: '/img/foto-1.jpg', alt: 'Beco estreito à noite, paredes cobertas de adesivos e a placa redonda vermelha de um bar, Rocket, acesa ao fundo', ratio: '2:3', recommended: '1340 x 2010 px' } },
      { image: { src: '/img/foto-3.jpg', alt: 'Casal sob um guarda-chuva atravessa uma rua molhada de Tóquio à noite, com letreiros de néon refletidos no asfalto', ratio: '2:3', recommended: '1340 x 2010 px' } },
      { image: { src: '/img/foto-4.jpg', alt: 'Senhora de cabelo branco sopra as velas em forma de 100 sobre um bolo de três andares, cercada pela família sorrindo e por flores amarelas', ratio: '2:3', recommended: '1340 x 2010 px' } },
      { image: { src: '/img/foto-5.jpg', alt: 'Flor amarela de pétalas finas em primeiro plano, contra folhagem verde desfocada', ratio: '2:3', recommended: '1340 x 2010 px' } },
      { image: { src: '/img/foto-2.jpg', alt: 'Corredor de portões torii vermelhos com inscrições em japonês, entre árvores, no santuário Fushimi Inari, em Kyoto', ratio: '2:3', recommended: '1340 x 2010 px' } },
    ],
    more: { label: 'Ver mais', href: 'https://www.instagram.com/modkii/', external: true },
  },

  contact: {
    number: '05',
    title: 'Contato',
    lead: 'Para projetos, oportunidades ou uma conversa sobre código e fotografia.',
    headline: 'Vamos construir\nalguma coisa?',
    emailLabel: 'E-mail',
    phoneLabel: 'Telefone',
    linksLabel: 'Links',
    topLabel: 'Voltar ao topo',
    email: 'gabrielmsimoes@icloud.com',
    phone: '+55 13 99600-2005',
    columns: [
      { title: 'Código', links: [{ label: 'GitHub', href: 'https://github.com/Modkii', external: true }] },
      {
        title: 'Rede',
        links: [{ label: 'LinkedIn', href: 'https://www.linkedin.com/in/gabriel-matias-simoes-5a55562b7/', external: true }],
      },
      { title: 'Fotografia', links: [{ label: 'Instagram', href: 'https://www.instagram.com/modkii/', external: true }] },
      { title: 'Documentos', links: [{ label: 'Currículo (PDF)', href: '/curriculo.pdf', download: 'CV_Gabriel_Matias.pdf' }] },
    ],
    footer: {
      copyright: '© 2026 Gabriel Matias Simões',
      note: 'Santos e São Paulo, SP',
    },
  },
};
