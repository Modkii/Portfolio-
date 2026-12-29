/**
 * O texto vem primeiro: fios altos, poeira e chuva que passariam na frente das
 * letras, vistas de algum ponto da sala, somem. O concreto não muda. Como quem
 * olha não sai dos pontos, dá para resolver isso na montagem.
 */
import type { Room } from './builder';
import type { Vec3, View } from './views';

/** Tamanho da célula, em radianos, e a folga em volta das letras, em células */
const CELL = 0.012;
const PAD = 2;
const COLS = Math.ceil((Math.PI * 2) / CELL);
const ROWS = Math.ceil(Math.PI / CELL);
/** De mais longe que isto o texto não é lido dali */
const READ = 30;
/** Fio: a partir desta altura a barrinha vira um traço */
const TALL = 0.3;

/** De onde se olha: o ponto, com o que a cabeça anda ao girar para cada lado. */
const eyesOf = (views: View[]): Vec3[] =>
  views.flatMap((v) => [v.pos, ...(v.tall ? [v.tall.pos] : [])]).flatMap(([x, y, z]): Vec3[] => [[x - 0.25, y, z], [x + 0.25, y, z]]);

export function clearText(room: Room, views: View[]): void {
  const { pos, dim, fx, keep, count, flow } = room;
  if (!keep) return;
  // Só o que é solto pode apagar: fios, poeira que sobe e colunas de dados.
  const loose: number[] = [];
  for (let i = keep; i < count; i++) {
    if (dim[i * 4 + 1] >= TALL || fx[i * 4 + 1] > 0 || (fx[i * 4 + 3] > 0 && dim[i * 4] < 0.013)) loose.push(i);
  }
  const hidden = new Set<number>();
  const wet = new Set<number>();
  /** Distância das letras em cada direção, e a maior delas em cada rumo */
  const near = new Float32Array(COLS * ROWS);
  const column = new Float32Array(COLS);
  for (const [ex, ey, ez] of eyesOf(views)) {
    near.fill(0);
    column.fill(0);
    const colOf = (x: number, z: number): number => Math.floor((Math.atan2(x - ex, z - ez) + Math.PI) / CELL) % COLS;
    const rowOf = (y: number, d: number): number => Math.floor((Math.atan2(y - ey, d) + Math.PI / 2) / CELL);
    for (let i = 0; i < keep; i += 2) {
      const [x, y, z] = [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]];
      const d = Math.hypot(x - ex, z - ez);
      if (d > READ) continue;
      const c = colOf(x, z);
      const r = rowOf(y, d);
      for (let u = -PAD; u <= PAD; u++) {
        const at = (c + u + COLS) % COLS;
        column[at] = Math.max(column[at], d);
        for (let v = -PAD; v <= PAD; v++) {
          const k = at * ROWS + Math.min(ROWS - 1, Math.max(0, r + v));
          near[k] = Math.max(near[k], d);
        }
      }
    }
    /** Um traço em pé, de y0 a y1, tapa alguma letra daqui? O que está rente à pedra também conta. */
    const covers = (x: number, z: number, y0: number, y1: number): boolean => {
      const c = colOf(x, z);
      const d = Math.hypot(x - ex, z - ez);
      if (d > column[c] + 0.12) return false;
      const top = rowOf(y1, d);
      for (let r = rowOf(y0, d); r <= top; r++) if (near[c * ROWS + r] > d - 0.12) return true;
      return false;
    };
    for (const i of loose) {
      if (hidden.has(i)) continue;
      const y = pos[i * 3 + 1];
      const rises = fx[i * 4 + 1] > 0;
      if (covers(pos[i * 3], pos[i * 3 + 2], rises ? 0 : y, rises ? 26 : y + dim[i * 4 + 1])) hidden.add(i);
    }
    if (!flow) continue;
    for (let i = 0; i < flow.count; i++) {
      if (wet.has(i)) continue;
      const [x, y, z] = [flow.pos[i * 3], flow.pos[i * 3 + 1], flow.pos[i * 3 + 2]];
      const [px, py, pz] = [flow.path[i * 4], flow.path[i * 4 + 1], flow.path[i * 4 + 2]];
      // Quem corre deitado é rio; só o que cai passa na frente das letras.
      if (Math.abs(py) < 2) continue;
      for (let k = 0; k < 8; k++) {
        const [a, b] = [y + (py * k) / 8, y + (py * (k + 1)) / 8];
        if (!covers(x + (px * (k + 0.5)) / 8, z + (pz * (k + 0.5)) / 8, Math.min(a, b), Math.max(a, b))) continue;
        wet.add(i);
        break;
      }
    }
  }
  // Sem luz a barrinha nem é desenhada; só escurecida, ela taparia um pedaço da letra.
  for (const i of hidden) dim[i * 4 + 2] = 0;
  // As gotas na pedra já nascem fracas sobre o texto (alerta.ts).
  if (flow) for (const i of wet) if (flow.gait[i * 2 + 1] < 2) flow.dim[i * 4 + 2] = 0;
}
