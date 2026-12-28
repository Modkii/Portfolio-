import type { LookLimits } from './look';

export type Vec3 = [number, number, number];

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
  /** Alvo no retrato (celular), quando o enquadramento precisa mudar */
  portraitTarget?: Vec3;
  /** Giro máximo em graus, a partir do enquadramento */
  look: LookLimits;
  /** Vizinhos alcançáveis; todo caminho tem volta */
  links: Link[];
}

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
    pos: [-2.2, 2.9, -0.4],
    target: [1.3, 2.3, -20],
    fov: 60,
    look: { left: 38, right: 38, up: 16, down: 12 },
    links: [
      { to: 'entrada', aim: [-33, -3] },
      { to: 'pilares', at: [0.9, 2.2, -17] },
      { to: 'escada', at: [4.2, 3.1, -12] },
    ],
  },
  {
    id: 'escada',
    label: 'Escada',
    pos: [-2.6, 1.5, -5.5],
    target: [4.6, 2.7, -19],
    fov: 58,
    portraitTarget: [6, 3, -19],
    look: { left: 42, right: 26, up: 16, down: 9 },
    links: [
      { to: 'salao', aim: [-38, -8] },
      { to: 'pilares', at: [1.1, 2.1, -15.5] },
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
      { to: 'monolito', at: [-2.6, 2.9, -27.5] },
      { to: 'escada', aim: [31, -9] },
    ],
  },
  {
    id: 'monolito',
    label: 'Monólito',
    pos: [-3.4, 2.7, -24.5],
    target: [0.3, 4.6, -34],
    fov: 56,
    portraitTarget: [-0.1, 4.8, -34],
    look: { left: 30, right: 36, up: 14, down: 14 },
    links: [{ to: 'pilares', aim: [-27, -7] }],
  },
];

export const indexOf = (id: string): number => {
  const i = views.findIndex((v) => v.id === id);
  if (i < 0) throw new Error(`Ponto de vista desconhecido: ${id}`);
  return i;
};
