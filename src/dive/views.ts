import type { LookLimits } from './look';

export type Vec3 = [number, number, number];

/** Cada espaço tem a própria sala e as próprias coordenadas */
export type Space = 'sala' | 'foto' | 'proj' | 'cardex' | 'alerta' | 'lupa' | 'portao' | 'sample';

/** Meio dos caminhos laterais, espelhados (igual a SIDE_X em room.ts) */
const SIDE_X = 11.5;

/**
 * Caminho para um vizinho. O marcador fica num lugar da sala (`at`) ou, quando
 * o destino está atrás da câmera, numa direção a partir do enquadramento
 * (`aim`: graus para a direita e para cima).
 */
/**
 * `button` é um texto próprio, sempre à vista e com moldura, em vez do nome do
 * destino. `name` troca o nome do destino no marcador.
 */
export type Link = { to: string; door?: Door; button?: string; name?: string } & ({ at: Vec3 } | { aim: [number, number] } | { back: true });

/**
 * Passagem para outra sala: a câmera vai até `out` na sala de agora, tudo
 * escurece, e ela segue de `into` na outra até o destino.
 */
export interface Door {
  out: Vec3;
  into: Vec3;
  /** Puxa a ida até `out` numa curva, como `via` */
  via?: Vec3;
  /** Giro da câmera na porta, em radianos: ao sair daqui e ao entrar lá */
  turnOut?: number;
  turnIn?: number;
}

/** Porta no alto da escada, vista do Salão, e a entrada da Fotografia */
const STAIRS_TOP: Vec3 = [SIDE_X, 9.5, -22.3];
const NAVE_IN: Vec3 = [0, 1.6, 25];
/** Meio de cada par de blocos com fotos, em z */
export const PAIRS = [-16, -38, -60];
const STEP_BACK = 15.5;

/** Fim da fila de portais no Salão, e a entrada do corredor dos Projetos */
const GATES_END: Vec3 = [-SIDE_X, 1.6, -27.4];
const HALL_IN: Vec3 = [0, 1.6, 11];
/**
 * Portas do corredor, na ordem da planta: `project` é a posição em
 * content.projects.items; `side`, o lado; `fin`, a que distância do eixo a lâmina
 * para. Com `hang`, a lâmina fica suspensa acima da porta, para se ver a porta
 * seguinte por baixo dela: assim cabem duas à esquerda, de frente para a Lupa.
 */
export const DOORS = [
  { project: 1, side: -1, z: -12, fin: 2.55, open: true, hang: false },
  { project: 0, side: 1, z: -12, fin: 2.55, open: true, hang: false },
  { project: 2, side: -1, z: -28, fin: 2, open: true, hang: true },
  { project: 3, side: 1, z: -35, fin: 2.55, open: true, hang: false },
  { project: 4, side: -1, z: -35, fin: 2.55, open: true, hang: false },
];
/** Pelas duas primeiras portas, e a entrada das salas de projeto */
const RIGHT_DOOR: Vec3 = [6.6, 1.6, -13];
const LEFT_DOOR: Vec3 = [-6.6, 1.6, -13];
const LUPA_DOOR: Vec3 = [6.6, 1.6, -36];
const PORTAO_DOOR: Vec3 = [-6.6, 1.6, -29];
const SAMPLE_DOOR: Vec3 = [-6.6, 1.6, -36];
const ROOM_IN: Vec3 = [0, 1.6, 18];
/** De volta ao Salão: sempre pelo eixo, vindo da Entrada */
const SALAO_IN: Vec3 = [0, 1.8, 9];

/**
 * Do Salão se vai direto para as alas, sem parar no meio: pela fila de portais
 * até o corredor dos Projetos, e pela escada até as primeiras fotos.
 */
const toProjects: Door = { out: GATES_END, via: [-SIDE_X, 1.5, -3], into: HALL_IN };
const toPhotos: Door = { out: STAIRS_TOP, via: [SIDE_X, 1.5, -3], into: NAVE_IN };
/** Do Sobre, a curva dá a volta pelo eixo, antes das lâminas, até a frente de cada entrada. */
const AROUND: Vec3 = [0, 1.6, -11];
const aside = (door: Door, side: number): Door => ({ ...door, out: [side * SIDE_X, 1.5, -5], via: AROUND });

/** Pontos de vista fixos, cada um com o quanto dá para olhar em volta. */
export interface View {
  id: string;
  label: string;
  space: Space;
  pos: Vec3;
  target: Vec3;
  fov: number;
  /**
   * Tela em pé, onde a cena não cabe na largura: a câmera recua para `pos`, e o
   * giro para em `yaw` graus, de frente para o texto ou a foto. `box` é o que se
   * lê ali, em graus a partir do enquadramento: meia largura, topo e base. A lente
   * fecha até ele encher a parte livre da tela; sem `box`, até `fov`.
   */
  tall?: { pos: Vec3; yaw: number } & ({ box: [number, number, number] } | { fov: number });
  /**
   * Tela larga: a foto ou o texto de cada lado. Quando a câmera se vira para ele,
   * para de frente (`yaw` e `pitch`, em graus do enquadramento) e a lente fecha até `fov`.
   */
  near?: { yaw: number; pitch: number; fov: number };
  /** Giro máximo em graus, a partir do enquadramento */
  look: LookLimits;
  /** Vizinhos alcançáveis; todo caminho tem volta */
  links: Link[];
  /** Fotos à frente deste ponto (posição em content.photography.photos) */
  photos?: [number, number];
  /** Projeto desta sala (posição em content.projects.items) */
  project?: number;
}

/** Diante de um par de blocos: a foto da esquerda e a da direita. */
function station(i: number, links: Link[]): View {
  const z = PAIRS[i] + STEP_BACK;
  return {
    id: `foto-${i + 1}`,
    label: `Fotos ${i * 2 + 1} e ${i * 2 + 2}`,
    space: 'foto',
    pos: [0, 1.5, z],
    target: [0, 5.8, z - STEP_BACK],
    fov: 62,
    tall: { pos: [0, 1.5, z + 9.5], yaw: 17, box: [6, 12.7, -8] },
    near: { yaw: 30.5, pitch: 3, fov: 38 },
    look: { left: 34, right: 34, up: 30, down: 14 },
    links,
    photos: [i * 2, i * 2 + 1],
  };
}

/** As duas pedras escritas de cada projeto ficam no mesmo lugar em todas as salas. */
const STONES = { yaw: 30, pitch: 5.5, fov: 40 };

/** Ponto no eixo do corredor dos Projetos, olhando para a fenda. */
function passage(id: string, label: string, z: number, links: Link[]): View {
  return { id, label, space: 'proj', pos: [0, 1.5, z], target: [0, 4.4, z - 20], fov: 62, look: { left: 38, right: 38, up: 28, down: 12 }, links };
}

/**
 * Tudo em simetria: a câmera fica no eixo da sala (x = 0) olhando reto para o
 * fundo, com giro igual para os dois lados. O
 * caminho de volta (`back`) fica preso à tela, embaixo, no meio.
 */
export const views: View[] = [
  {
    id: 'entrada',
    label: 'Entrada',
    space: 'sala',
    pos: [0, 1.4, 13],
    target: [0, 5, -10],
    fov: 60,
    look: { left: 34, right: 34, up: 22, down: 10 },
    links: [{ to: 'salao', at: [0, 1.5, -0.5] }],
  },
  {
    id: 'salao',
    label: 'Salão',
    space: 'sala',
    pos: [0, 1.4, -0.3],
    target: [0, 6.6, -20],
    fov: 64,
    look: { left: 38, right: 38, up: 26, down: 12 },
    links: [
      { to: 'corredor', aim: [-31, -10], door: toProjects },
      { to: 'sobre', at: [0, 1.9, -17] },
      { to: 'foto-1', name: 'Fotografia', aim: [31, -10], door: toPhotos },
      { to: 'entrada', back: true },
    ],
  },
  {
    id: 'sobre',
    label: 'Sobre',
    space: 'sala',
    pos: [0, 1.7, -19.5],
    target: [0, 3.9, -27],
    fov: 65,
    tall: { pos: [0, 1.7, -15], yaw: 20.5, box: [8.7, 15.5, -12.3] },
    near: { yaw: 29, pitch: -4, fov: 55 },
    look: { left: 34, right: 34, up: 24, down: 20 },
    links: [
      { to: 'corredor', aim: [-29, -26], door: aside(toProjects, -1) },
      { to: 'contato', at: [0, 1.4, -28.5] },
      { to: 'foto-1', name: 'Fotografia', aim: [29, -26], door: aside(toPhotos, 1) },
      { to: 'salao', back: true },
    ],
  },
  {
    id: 'contato',
    label: 'Contato',
    space: 'sala',
    pos: [0, 1.7, -26.6],
    target: [0, 4.3, -34.6],
    fov: 60,
    tall: { pos: [0, 1.7, -27.8], fov: 84, yaw: 34 },
    look: { left: 34, right: 34, up: 26, down: 18 },
    links: [{ to: 'sobre', back: true }],
  },
  station(0, [
    { to: 'foto-2', at: [0, 1.7, -20] },
    { to: 'salao', back: true, door: { out: NAVE_IN, into: SALAO_IN } },
  ]),
  station(1, [
    { to: 'foto-3', at: [0, 1.7, -42] },
    { to: 'foto-1', back: true },
  ]),
  // Do último par sai-se pela fenda, direto para o Salão.
  station(2, [
    { to: 'salao', at: [0, 1.7, -64], button: 'Voltar ao Salão', door: { out: [0, 2.2, -80], into: SALAO_IN } },
    { to: 'foto-2', back: true },
  ]),
  // Duas paradas bastam: da primeira se entra em duas salas; da outra, em três.
  passage('corredor', 'Projetos', 1, [
    { to: 'alerta', at: [-3.6, 0.7, -12.4], door: { out: LEFT_DOOR, into: ROOM_IN, turnOut: Math.PI / 2 } },
    { to: 'cardex', at: [3.6, 0.7, -12.4], door: { out: RIGHT_DOOR, into: ROOM_IN, turnOut: -Math.PI / 2 } },
    { to: 'corredor-fundo', at: [0, 1.7, -17] },
    { to: 'salao', back: true, door: { out: HALL_IN, into: SALAO_IN } },
  ]),
  passage('corredor-fundo', 'Fundo do corredor', -21.5, [
    { to: 'salao', at: [0, 3.8, -50], button: 'Voltar ao Salão', door: { out: [0, 2.2, -59], into: SALAO_IN } },
    { to: 'portao', at: [-4.3, 0.1, -28.6], door: { out: PORTAO_DOOR, into: ROOM_IN, turnOut: Math.PI / 2 } },
    { to: 'sample', at: [-3.7, 0.3, -35.4], door: { out: SAMPLE_DOOR, into: ROOM_IN, turnOut: Math.PI / 2 } },
    { to: 'lupa', at: [3.7, 0.3, -35.4], door: { out: LUPA_DOOR, into: ROOM_IN, turnOut: -Math.PI / 2 } },
    { to: 'corredor', back: true },
  ]),
  {
    id: 'cardex',
    label: 'Cardex',
    space: 'cardex',
    pos: [0, 1.5, 11.5],
    target: [0, 4, -4.5],
    fov: 62,
    tall: { pos: [0, 1.5, 8.7], yaw: 35.5, box: [10.9, 23.1, -8.6] },
    near: STONES,
    look: { left: 34, right: 34, up: 24, down: 12 },
    links: [
      { to: 'cardex-carro', at: [0, 0.6, 4.2] },
      { to: 'corredor', back: true, door: { out: ROOM_IN, into: RIGHT_DOOR, turnIn: -Math.PI / 2 } },
    ],
    project: 0,
  },
  {
    id: 'cardex-carro',
    label: 'Carro',
    space: 'cardex',
    pos: [0, 1.45, 5],
    target: [0, 2.7, -4.5],
    fov: 62,
    tall: { pos: [0, 1.45, 8.5], yaw: 35.5, box: [11.4, 28.8, -3.1] },
    near: { yaw: 47, pitch: 11, fov: 50 },
    look: { left: 44, right: 44, up: 26, down: 14 },
    links: [{ to: 'cardex', back: true }],
    project: 0,
  },
  {
    id: 'alerta',
    label: 'Alerta Enchente',
    space: 'alerta',
    pos: [0, 1.6, 11.5],
    target: [0, 4.4, -5],
    fov: 62,
    tall: { pos: [0, 1.6, 8.7], yaw: 35.5, box: [10.7, 22, -2.9] },
    near: STONES,
    look: { left: 38, right: 38, up: 24, down: 14 },
    links: [{ to: 'corredor', back: true, door: { out: ROOM_IN, into: LEFT_DOOR, turnIn: Math.PI / 2 } }],
    project: 1,
  },
  {
    id: 'lupa',
    label: 'Lupa',
    space: 'lupa',
    pos: [0, 1.6, 11.5],
    target: [0, 3.9, -5],
    fov: 64,
    tall: { pos: [0, 1.6, 8.7], yaw: 35.5, box: [10.4, 24, 5] },
    near: STONES,
    look: { left: 38, right: 38, up: 22, down: 18 },
    links: [{ to: 'corredor-fundo', back: true, door: { out: ROOM_IN, into: LUPA_DOOR, turnIn: -Math.PI / 2 } }],
    project: 3,
  },
  {
    id: 'portao',
    label: 'PortãoZero',
    space: 'portao',
    pos: [0, 1.6, 11.5],
    target: [0, 4, -5],
    fov: 62,
    tall: { pos: [0, 1.6, 8.7], yaw: 35.5, box: [10.5, 23.6, -1.2] },
    near: STONES,
    look: { left: 38, right: 38, up: 24, down: 14 },
    links: [{ to: 'corredor-fundo', back: true, door: { out: ROOM_IN, into: PORTAO_DOOR, turnIn: Math.PI / 2 } }],
    project: 2,
  },
  {
    id: 'sample',
    label: 'SampleView',
    space: 'sample',
    pos: [0, 1.6, 11.5],
    target: [0, 4, -5],
    fov: 62,
    tall: { pos: [0, 1.6, 8.7], yaw: 35.5, box: [10.3, 23.6, 6.3] },
    near: STONES,
    look: { left: 38, right: 38, up: 24, down: 14 },
    links: [{ to: 'corredor-fundo', back: true, door: { out: ROOM_IN, into: SAMPLE_DOOR, turnIn: Math.PI / 2 } }],
    project: 4,
  },
];

export const indexOf = (id: string): number => {
  const i = views.findIndex((v) => v.id === id);
  if (i < 0) throw new Error(`Ponto de vista desconhecido: ${id}`);
  return i;
};
