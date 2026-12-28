import type { LookLimits } from './look';

export type Vec3 = [number, number, number];

/** Meio dos caminhos laterais, espelhados (igual a SIDE_X em room.ts) */
const SIDE_X = 11.5;

/**
 * Caminho para um vizinho. O marcador fica num lugar da sala (`at`) ou, quando
 * o destino está atrás da câmera, numa direção a partir do enquadramento
 * (`aim`: graus para a direita e para cima).
 */
export type Link = { to: string } & ({ at: Vec3 } | { aim: [number, number] });

/** Pontos de vista fixos, cada um com o quanto dá para olhar em volta. */
export interface View {
  id: string;
  label: string;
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
    pos: [0, 1.4, 13],
    target: [0, 5, -10],
    fov: 60,
    look: { left: 34, right: 34, up: 22, down: 10 },
    links: [{ to: 'salao', at: [0, 1.5, -0.5] }],
  },
  {
    id: 'salao',
    label: 'Salão',
    pos: [0, 1.4, -2],
    target: [0, 4.9, -20],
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
    pos: [-SIDE_X, 1.5, -3],
    target: [-SIDE_X, 5.4, -20],
    fov: 60,
    look: { left: 34, right: 34, up: 24, down: 10 },
    links: [
      { to: 'salao', aim: [-14, -19] },
      { to: 'sobre', aim: [14, -19] },
    ],
  },
  {
    id: 'escada',
    label: 'Escada',
    pos: [SIDE_X, 1.5, -3],
    target: [SIDE_X, 6.4, -20],
    fov: 60,
    look: { left: 34, right: 34, up: 24, down: 10 },
    links: [
      { to: 'sobre', aim: [-14, -19] },
      { to: 'salao', aim: [14, -19] },
    ],
  },
  {
    id: 'sobre',
    label: 'Sobre',
    pos: [0, 1.7, -19.5],
    target: [0, 5.2, -27],
    fov: 65,
    tall: { pos: [0, 1.7, -15.5], fov: 46, yaw: 21 },
    look: { left: 34, right: 34, up: 24, down: 20 },
    links: [
      { to: 'projetos', aim: [-29, -20] },
      { to: 'contato', at: [0, 2.3, -28.5] },
      { to: 'escada', aim: [29, -20] },
      { to: 'salao', aim: [0, -32] },
    ],
  },
  {
    id: 'contato',
    label: 'Contato',
    pos: [0, 1.7, -26.6],
    target: [0, 5.4, -34.6],
    fov: 60,
    tall: { pos: [0, 1.7, -28.8], fov: 84, yaw: 34 },
    look: { left: 34, right: 34, up: 26, down: 18 },
    links: [{ to: 'sobre', aim: [0, -22] }],
  },
];

export const indexOf = (id: string): number => {
  const i = views.findIndex((v) => v.id === id);
  if (i < 0) throw new Error(`Ponto de vista desconhecido: ${id}`);
  return i;
};
