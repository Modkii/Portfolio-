import type { LookLimits } from './look';

export type Vec3 = [number, number, number];

/** Meio do primeiro degrau da escadaria (STAIR em room.ts) */
const STAIR_X = 8.5;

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
  /** Giro máximo em graus, a partir do enquadramento */
  look: LookLimits;
  /** Vizinhos alcançáveis; todo caminho tem volta */
  links: Link[];
}

/**
 * Tudo em simetria: a câmera fica no eixo da sala (x = 0) olhando reto para o
 * fundo, com giro igual para os dois lados e marcadores espelhados. A Escada é
 * a única fora do eixo, e fica centrada na própria escadaria.
 */
export const views: View[] = [
  {
    id: 'entrada',
    label: 'Entrada',
    pos: [0, 1.9, 12.5],
    target: [0, 2.9, -10],
    fov: 56,
    look: { left: 34, right: 34, up: 14, down: 10 },
    links: [{ to: 'salao', at: [0, 1.75, -0.5] }],
  },
  {
    id: 'salao',
    label: 'Salão',
    pos: [0, 2.7, -4],
    target: [0, 2.7, -20],
    fov: 60,
    look: { left: 38, right: 38, up: 16, down: 12 },
    links: [
      { to: 'entrada', aim: [-31, -3] },
      { to: 'pilares', at: [0, 1.9, -17] },
      { to: 'escada', aim: [31, -3] },
    ],
  },
  {
    id: 'escada',
    label: 'Escada',
    pos: [STAIR_X, 1.7, -5],
    target: [STAIR_X, 3.4, -20],
    fov: 58,
    look: { left: 34, right: 34, up: 16, down: 10 },
    links: [
      { to: 'pilares', aim: [-14, -17] },
      { to: 'salao', aim: [14, -17] },
    ],
  },
  {
    id: 'pilares',
    label: 'Pilares',
    pos: [0, 1.6, -15.5],
    target: [0, 7.2, -29],
    fov: 62,
    look: { left: 34, right: 34, up: 12, down: 20 },
    links: [
      { to: 'salao', aim: [-31, -9] },
      { to: 'monolito', at: [0, 2, -27.5] },
      { to: 'escada', aim: [31, -9] },
    ],
  },
  {
    id: 'monolito',
    label: 'Monólito',
    pos: [0, 2.7, -24.5],
    target: [0, 4.6, -34],
    fov: 56,
    look: { left: 34, right: 34, up: 14, down: 14 },
    links: [{ to: 'pilares', aim: [0, -18] }],
  },
];

export const indexOf = (id: string): number => {
  const i = views.findIndex((v) => v.id === id);
  if (i < 0) throw new Error(`Ponto de vista desconhecido: ${id}`);
  return i;
};
