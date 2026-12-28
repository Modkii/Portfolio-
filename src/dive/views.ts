import type { LookLimits } from './look';

/** Pontos de vista fixos, cada um com o quanto dá para olhar em volta. */
export interface View {
  id: string;
  label: string;
  pos: [number, number, number];
  target: [number, number, number];
  fov: number;
  /** Alvo no retrato (celular), quando o enquadramento precisa mudar */
  portraitTarget?: [number, number, number];
  /** Giro máximo em graus, a partir do enquadramento */
  look: LookLimits;
}

export const views: View[] = [
  { id: 'entrada', label: 'Entrada', pos: [0, 1.9, 12.5], target: [0, 2.9, -10], fov: 56, look: { left: 34, right: 34, up: 14, down: 10 } },
  { id: 'salao', label: 'Salão', pos: [-2.2, 2.9, -0.4], target: [1.3, 2.3, -20], fov: 60, look: { left: 38, right: 38, up: 16, down: 12 } },
  { id: 'escada', label: 'Escada', pos: [-2.6, 1.5, -5.5], target: [4.6, 2.7, -19], fov: 58, portraitTarget: [6, 3, -19], look: { left: 42, right: 26, up: 16, down: 9 } },
  { id: 'pilares', label: 'Pilares', pos: [0, 1.6, -15.5], target: [0, 7.2, -29], fov: 62, look: { left: 34, right: 34, up: 12, down: 20 } },
  { id: 'monolito', label: 'Monólito', pos: [-3.4, 2.7, -24.5], target: [0.3, 4.6, -34], fov: 56, portraitTarget: [-0.1, 4.8, -34], look: { left: 30, right: 36, up: 14, down: 14 } },
];
