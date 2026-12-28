/** Pontos de vista fixos. Na fase 2 ganham limites de giro e vizinhos. */
export interface View {
  id: string;
  label: string;
  pos: [number, number, number];
  target: [number, number, number];
  fov: number;
  /** Alvo no retrato (celular), quando o enquadramento precisa mudar */
  portraitTarget?: [number, number, number];
}

export const views: View[] = [
  { id: 'entrada', label: 'Entrada', pos: [0, 1.9, 12.5], target: [0, 2.9, -10], fov: 56 },
  { id: 'salao', label: 'Salão', pos: [-2.2, 2.9, -0.4], target: [1.3, 2.3, -20], fov: 60 },
  { id: 'escada', label: 'Escada', pos: [-2.6, 1.5, -5.5], target: [4.6, 2.7, -19], fov: 58, portraitTarget: [6, 3, -19] },
  { id: 'pilares', label: 'Pilares', pos: [0, 1.6, -15.5], target: [0, 7.2, -29], fov: 62 },
  { id: 'monolito', label: 'Monólito', pos: [-3.4, 2.7, -24.5], target: [0.3, 4.6, -34], fov: 56, portraitTarget: [-0.1, 4.8, -34] },
];
