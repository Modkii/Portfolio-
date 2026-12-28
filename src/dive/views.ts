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
 * destino. `via` puxa a viagem para um ponto do chão (x, z), para contornar as
 * lâminas do Salão.
 */
export type Link = { to: string; door?: Door; button?: string; via?: [number, number] } & ({ at: Vec3 } | { aim: [number, number] });

/**
 * Passagem para outra sala: a câmera vai até `out` na sala de agora, tudo
 * escurece, e ela segue de `into` na outra até o destino.
 */
export interface Door {
  out: Vec3;
  into: Vec3;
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

/** Pelo eixo, antes das lâminas */
const AROUND: [number, number] = [0, -11];

/** Pontos de vista fixos, cada um com o quanto dá para olhar em volta. */
export interface View {
  id: string;
  label: string;
  space: Space;
  pos: Vec3;
  target: Vec3;
  fov: number;
  /**
   * Tela em pé, onde a cena não cabe na largura: a câmera recua para `pos` e,
   * ao virar para um dos lados, a lente fecha até `fov` para ler. O giro para
   * em `yaw` graus, de frente para o texto.
   */
  tall?: { pos: Vec3; fov: number; yaw: number };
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
    tall: { pos: [0, 1.5, z + 9.5], fov: 38, yaw: 17 },
    look: { left: 34, right: 34, up: 30, down: 14 },
    links,
    photos: [i * 2, i * 2 + 1],
  };
}

/** Ponto no eixo do corredor dos Projetos, olhando para a fenda. */
function passage(id: string, label: string, z: number, links: Link[]): View {
  return { id, label, space: 'proj', pos: [0, 1.5, z], target: [0, 4.4, z - 20], fov: 62, look: { left: 38, right: 38, up: 28, down: 12 }, links };
}

/**
 * Tudo em simetria: a câmera fica no eixo da sala (x = 0) olhando reto para o
 * fundo, com giro igual para os dois lados e marcadores espelhados. Projetos e
 * Escada são um o espelho do outro, cada um centrado na própria entrada. O
 * caminho de volta fica sempre embaixo, no meio.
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
    pos: [0, 1.4, -2],
    target: [0, 5.9, -20],
    fov: 64,
    look: { left: 38, right: 38, up: 26, down: 12 },
    links: [
      { to: 'projetos', aim: [-31, -10] },
      { to: 'sobre', at: [0, 1.9, -17] },
      { to: 'escada', aim: [31, -10] },
      { to: 'entrada', aim: [0, -24] },
    ],
  },
  {
    id: 'projetos',
    label: 'Projetos',
    space: 'sala',
    pos: [-SIDE_X, 1.5, -3],
    target: [-SIDE_X, 5.4, -20],
    fov: 60,
    look: { left: 34, right: 34, up: 24, down: 10 },
    links: [
      { to: 'salao', aim: [-14, -19] },
      { to: 'corredor', at: [-SIDE_X, 1.9, -24], door: { out: GATES_END, into: HALL_IN } },
      { to: 'sobre', aim: [14, -19], via: AROUND },
    ],
  },
  {
    id: 'escada',
    label: 'Escada',
    space: 'sala',
    pos: [SIDE_X, 1.5, -3],
    target: [SIDE_X, 6.4, -20],
    fov: 60,
    look: { left: 34, right: 34, up: 24, down: 10 },
    links: [
      { to: 'sobre', aim: [-14, -19], via: AROUND },
      { to: 'foto', at: [SIDE_X, 9.6, -21.4], door: { out: STAIRS_TOP, into: NAVE_IN } },
      { to: 'salao', aim: [14, -19] },
    ],
  },
  {
    id: 'sobre',
    label: 'Sobre',
    space: 'sala',
    pos: [0, 1.7, -19.5],
    target: [0, 5.2, -27],
    fov: 65,
    tall: { pos: [0, 1.7, -15.5], fov: 46, yaw: 21 },
    look: { left: 34, right: 34, up: 24, down: 20 },
    links: [
      { to: 'projetos', aim: [-29, -20], via: AROUND },
      { to: 'contato', at: [0, 2.3, -28.5] },
      { to: 'escada', aim: [29, -20], via: AROUND },
      { to: 'salao', aim: [0, -32] },
    ],
  },
  {
    id: 'contato',
    label: 'Contato',
    space: 'sala',
    pos: [0, 1.7, -26.6],
    target: [0, 5.4, -34.6],
    fov: 60,
    tall: { pos: [0, 1.7, -28.8], fov: 84, yaw: 34 },
    look: { left: 34, right: 34, up: 26, down: 18 },
    links: [{ to: 'sobre', aim: [0, -22] }],
  },
  {
    id: 'foto',
    label: 'Fotografia',
    space: 'foto',
    pos: [0, 1.5, 14],
    target: [0, 7.6, -16],
    fov: 62,
    look: { left: 34, right: 34, up: 30, down: 12 },
    links: [
      { to: 'foto-1', at: [0, 1.6, 0] },
      { to: 'escada', aim: [0, -30], door: { out: NAVE_IN, into: STAIRS_TOP } },
    ],
  },
  station(0, [
    { to: 'foto-2', at: [0, 1.7, -20] },
    { to: 'foto', aim: [0, -32] },
  ]),
  station(1, [
    { to: 'foto-3', at: [0, 1.7, -42] },
    { to: 'foto-1', aim: [0, -32] },
  ]),
  // Do último par sai-se pela fenda, direto para o Salão.
  station(2, [
    { to: 'salao', at: [0, 1.7, -64], button: 'Voltar ao Salão', door: { out: [0, 2.2, -80], into: [0, 1.8, 9] } },
    { to: 'foto-2', aim: [0, -32] },
  ]),
  // Duas paradas bastam: da primeira se entra em duas salas; da outra, em três.
  passage('corredor', 'Corredor', 1, [
    { to: 'alerta', at: [-3.6, 0.7, -12.4], door: { out: LEFT_DOOR, into: ROOM_IN, turnOut: Math.PI / 2 } },
    { to: 'cardex', at: [3.6, 0.7, -12.4], door: { out: RIGHT_DOOR, into: ROOM_IN, turnOut: -Math.PI / 2 } },
    { to: 'corredor-fundo', at: [0, 1.7, -17] },
    { to: 'projetos', aim: [0, -30], door: { out: HALL_IN, into: GATES_END } },
  ]),
  passage('corredor-fundo', 'Fundo do corredor', -21.5, [
    { to: 'salao', at: [0, 6.8, -50], button: 'Voltar ao Salão', door: { out: [0, 2.2, -59], into: [0, 1.8, 9] } },
    { to: 'portao', at: [-4.3, 0.1, -28.6], door: { out: PORTAO_DOOR, into: ROOM_IN, turnOut: Math.PI / 2 } },
    { to: 'sample', at: [-3.7, 0.3, -35.4], door: { out: SAMPLE_DOOR, into: ROOM_IN, turnOut: Math.PI / 2 } },
    { to: 'lupa', at: [3.7, 0.3, -35.4], door: { out: LUPA_DOOR, into: ROOM_IN, turnOut: -Math.PI / 2 } },
    { to: 'corredor', aim: [0, -32] },
  ]),
  {
    id: 'cardex',
    label: 'Cardex',
    space: 'cardex',
    pos: [0, 1.5, 11.5],
    target: [0, 4, -4.5],
    fov: 62,
    tall: { pos: [0, 1.5, 8.7], fov: 52, yaw: 35.5 },
    look: { left: 34, right: 34, up: 24, down: 12 },
    links: [
      { to: 'cardex-carro', at: [0, 0.6, 4.2] },
      { to: 'corredor', aim: [0, -30], door: { out: ROOM_IN, into: RIGHT_DOOR, turnIn: -Math.PI / 2 } },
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
    tall: { pos: [0, 1.45, 8.5], fov: 52, yaw: 35.5 },
    look: { left: 44, right: 44, up: 26, down: 14 },
    links: [{ to: 'cardex', aim: [0, -30] }],
    project: 0,
  },
  {
    id: 'alerta',
    label: 'Alerta Enchente',
    space: 'alerta',
    pos: [0, 1.6, 11.5],
    target: [0, 4.4, -5],
    fov: 62,
    tall: { pos: [0, 1.6, 8.7], fov: 52, yaw: 35.5 },
    look: { left: 38, right: 38, up: 24, down: 14 },
    links: [{ to: 'corredor', aim: [0, -30], door: { out: ROOM_IN, into: LEFT_DOOR, turnIn: Math.PI / 2 } }],
    project: 1,
  },
  {
    id: 'lupa',
    label: 'Lupa',
    space: 'lupa',
    pos: [0, 1.6, 11.5],
    target: [0, 3.9, -5],
    fov: 64,
    tall: { pos: [0, 1.6, 8.7], fov: 52, yaw: 35.5 },
    look: { left: 38, right: 38, up: 22, down: 18 },
    links: [{ to: 'corredor-fundo', aim: [0, -30], door: { out: ROOM_IN, into: LUPA_DOOR, turnIn: -Math.PI / 2 } }],
    project: 3,
  },
  {
    id: 'portao',
    label: 'PortãoZero',
    space: 'portao',
    pos: [0, 1.6, 11.5],
    target: [0, 4, -5],
    fov: 62,
    tall: { pos: [0, 1.6, 8.7], fov: 52, yaw: 35.5 },
    look: { left: 38, right: 38, up: 24, down: 14 },
    links: [{ to: 'corredor-fundo', aim: [0, -30], door: { out: ROOM_IN, into: PORTAO_DOOR, turnIn: Math.PI / 2 } }],
    project: 2,
  },
  {
    id: 'sample',
    label: 'SampleView',
    space: 'sample',
    pos: [0, 1.6, 11.5],
    target: [0, 4, -5],
    fov: 62,
    tall: { pos: [0, 1.6, 8.7], fov: 52, yaw: 35.5 },
    look: { left: 38, right: 38, up: 24, down: 14 },
    links: [{ to: 'corredor-fundo', aim: [0, -30], door: { out: ROOM_IN, into: SAMPLE_DOOR, turnIn: Math.PI / 2 } }],
    project: 4,
  },
];

export const indexOf = (id: string): number => {
  const i = views.findIndex((v) => v.id === id);
  if (i < 0) throw new Error(`Ponto de vista desconhecido: ${id}`);
  return i;
};
