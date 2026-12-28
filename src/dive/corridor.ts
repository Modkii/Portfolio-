/**
 * Corredor dos Projetos: um cânion de concreto com cinco portas, na ordem da
 * planta: Alerta Enchente, PortãoZero e SampleView à esquerda; Cardex e Lupa à
 * direita. Depois de cada porta uma lâmina avança sobre o caminho, com o nome do
 * projeto virado para quem chega. No fundo, a mesma fenda de luz da Fotografia.
 *
 * Entra-se em z = 11; a fenda fica em z = -62.
 */
import { Builder, type OccluderBox, type Room } from './builder';
import { inscribe } from './inscription';
import { block, cells, makeKit, type Placed } from './kit';
import { hash2, mix, mulberry32, noise2, smoothstep } from './noise';
import { projectSign } from './texts';
import { DOORS, views } from './views';

/** Meia largura embaixo e no alto, onde a parede avança sobre quem passa */
const W = 5.6;
const LEDGE = { x: 4, y: 7.2 };
const TOP = 15;
const START = 14;
const END = -62;
const SLIT = 0.8;
const DOOR = { half: 2.5, h: 5.2, deep: 2.6 };
/** Lâmina: começa logo depois da porta e vai até o teto, tombando para o meio */
const FIN = { gap: 0.25, d: 2.2, lean: 0.85 };
/** Lâmina suspensa: mais fina, e só um pilar curto desce até o chão */
const HANG = { d: 1.25, pier: 5.1, y: 5 };
const BEAMS = [
  { z: -4, y: 10 },
  { z: -19, y: 10.6 },
  { z: -28, y: 9.8 },
  { z: -47, y: 10.4 },
];

const finFront = (z: number): number => z - DOOR.half - FIN.gap;

/** Luz da fenda no chão, com a sombra das lâminas e a claridade da porta aberta. */
function floorLight(x: number, z: number): number {
  const ax = Math.abs(x);
  let l = 0.75 * mix(1, 0.5, smoothstep(END, 20, z));
  for (const d of DOORS) {
    const f = finFront(d.z) - FIN.d;
    if (z > f) {
      // Onde o raio que vem da fenda cruza a linha da lâmina.
      const at = (x * (f - END)) / (z - END);
      const edge = d.hang ? HANG.pier : d.fin;
      l *= 1 - 0.85 * smoothstep(edge - 0.3, edge + 0.2, at * d.side) * smoothstep(26, 2, z - f);
    }
    if (d.open) l += 2.4 * smoothstep(DOOR.half + 0.4, DOOR.half - 0.5, Math.abs(z - d.z + (W - x * d.side) * 0.25)) * smoothstep(-3, W, x * d.side);
  }
  const jx = Math.abs(x / 2.8 - Math.round(x / 2.8)) * 2.8;
  const jz = Math.abs(z / 2.8 - Math.round(z / 2.8)) * 2.8;
  const slab = 0.4 + 0.6 * hash2(Math.floor(x / 2.8) + 11, Math.floor(z / 2.8) + 130);
  l *= jx < 0.05 || jz < 0.05 ? 0 : slab * (0.4 + 0.6 * noise2(x * 1.7, z * 1.7));
  if (ax < SLIT) l += (ax > SLIT - 0.07 ? 0.7 : 0.2 + 0.25 * noise2(x * 6, z * 0.6)) * mix(1, 0.5, smoothstep(END, 20, z));
  return l;
}

export function buildCorridor(seed = 1337): Room {
  const rnd = mulberry32(seed);
  const b = new Builder(rnd, 420_000);
  const boxes: OccluderBox[] = [];
  const { span, box, put, dust, ridge, quad, crumble, rain } = makeKit(b, boxes);

  /* Nomes nas lâminas: primeiro na lista, para nunca serem rareados -------- */
  const signs: Placed[] = DOORS.map((d, i) => {
    const lines = projectSign(d.project);
    const cols = Math.max(...lines.map((l) => l.text.length));
    const width = Math.min(W - d.fin - 0.5, cols * (d.hang ? 0.25 : 0.3));
    // Encostado na beirada de dentro: a lâmina da frente não cobre a de trás.
    const left = d.side > 0 ? d.fin + 0.25 : -(d.fin + (d.hang ? 0.2 : 0.25) + width);
    const top = d.hang ? 6.75 : 3.5;
    return { marks: inscribe(lines, cols, width, '', 60 + i), at: (x, y) => [left + x, top - y, finFront(d.z) + 0.06] };
  });
  signs.forEach(put);
  const keep = b.count;
  signs.forEach(dust);
  b.part('nomes');

  /** Quanto a fenda alcança cada z */
  const reach = (z: number): number => mix(1.05, 0.72, smoothstep(END, 14, z));

  for (const side of [-1, 1]) {
    const doors = DOORS.filter((d) => d.side === side).sort((p, q) => q.z - p.z);
    const wall = (z0: number, z1: number, y0: number, y1: number): void => {
      const w = z0 - z1;
      const mid = (z0 + z1) / 2;
      box(Math.min(side * W, side * (W + DOOR.deep)), Math.max(side * W, side * (W + DOOR.deep)), y0 - (y0 ? 0 : 1), y1, z1, z0);
      const x = side * (W - 0.03);
      quad([x, y0, z0], [x, y0, z1], [x, y1, z1], [x, y1, z0], Math.round(w * (y1 - y0) * 135), 1.3, (u, v) => 1.5 * reach(z0 - u) * block(z0 - u + 90, y0 + v, 2.8, 1.8, 3 + side) * (1 - 0.6 * smoothstep(1, LEDGE.y, y0 + v)));
      // Pé da parede: fio de luz rente ao chão.
      if (!y0) ridge([x, 0, z0], [x, 0, z1], Math.round(w * 45), 0.75 * reach(mid), 0.9 * reach(mid));
    };
    let z = START;
    for (const d of doors) {
      wall(z, d.z + DOOR.half, 0, LEDGE.y);
      wall(d.z + DOOR.half, d.z - DOOR.half, DOOR.h, LEDGE.y);
      z = d.z - DOOR.half;
    }
    wall(z, END, 0, LEDGE.y);

    /* Parede de cima, avançada: celas em grade, com o fio de luz na beirada */
    const x0 = side * LEDGE.x;
    box(Math.min(x0, side * 9), Math.max(x0, side * 9), LEDGE.y, TOP + 1, END, START);
    quad([x0 - side * 0.03, LEDGE.y, START], [x0 - side * 0.03, LEDGE.y, END], [x0 - side * 0.03, TOP, END], [x0 - side * 0.03, TOP, START], 50_000, 1.7, (u, v) => {
      const at = START - u;
      return cells(u, v, 1.7, 1.55, 40 + side) * reach(at) * 1.15 * (1 - 0.7 * smoothstep(1, 7.5, v));
    });
    ridge([x0, LEDGE.y, START], [x0, LEDGE.y, END], 7500, 0.8, 1.25, 0.1);
    quad([x0, LEDGE.y - 0.03, START], [x0, LEDGE.y - 0.03, END], [side * W, LEDGE.y - 0.03, END], [side * W, LEDGE.y - 0.03, START], 9000, 1.5, (u, v) => 0.5 * reach(START - u) * (1 - v / 1.7) * (hash2(Math.floor(u / 1.7), 8) * 0.8 + 0.2));
    crumble([x0, LEDGE.y + 0.1, START - 2], [x0, LEDGE.y + 0.1, END], 90, 0.55, 1.1, 0.8, (_x, _y, at) => DOORS.some((d) => Math.abs(at - finFront(d.z) - 3) < 3.4));
  }
  b.part('paredes');

  /* Portas e lâminas ------------------------------------------------------- */
  DOORS.forEach((d, i) => {
    const s = d.side;
    const near = d.z + DOOR.half;
    const far = d.z - DOOR.half;
    const inner = s * (W + DOOR.deep);
    // Batente do fundo, de frente para quem chega, e a verga.
    const jamb = d.open ? 2.6 : 0.4;
    quad([s * W, 0, far + 0.02], [inner, 0, far + 0.02], [inner, DOOR.h, far + 0.02], [s * W, DOOR.h, far + 0.02], 5200, 1.2, (u, v) => jamb * (0.35 + 0.65 * hash2(Math.floor(v / 0.42), i)) * (d.open ? 0.4 + 0.6 * (u / DOOR.deep) : 1 - 0.8 * (u / DOOR.deep)));
    const edge = d.open ? 1.2 : 1;
    ridge([s * W, 0, near], [s * W, DOOR.h, near], 700, edge, edge, 0.3);
    ridge([s * W, 0, far], [s * W, DOOR.h, far], 420, edge, edge, 0.3);
    ridge([s * W, DOOR.h, near], [s * W, DOOR.h, far], 500, edge, edge);
    crumble([s * (W - 0.1), DOOR.h + 0.1, near], [s * (W - 0.1), DOOR.h + 0.1, far + 0.5], 12, 0.5, 0.7, 0.8);
    if (d.open) {
      // Cortina de luz no vão, que se vê de longe.
      for (let k = 0; k < 6000; k++) {
        const y = DOOR.h * rnd();
        const z = span(far, near);
        const strand = hash2(Math.floor(z * 9), 77);
        b.add(s * (W + span(-0.2, 1.4)), y, z, 0.026, span(0.12, 0.7), (0.45 + 1.5 * strand * strand) * (1 - 0.5 * (y / DOOR.h)), 0, 0, 1);
      }
      // Sala acesa lá dentro: luz que sai pelo vão e um fundo de fichas.
      const deep = s * (W + 9);
      box(Math.min(deep, deep + s), Math.max(deep, deep + s), -1, DOOR.h + 1, far - 8, near + 1);
      quad([deep - s * 0.04, 0, near], [deep - s * 0.04, 0, far - 8], [deep - s * 0.04, DOOR.h + 1, far - 8], [deep - s * 0.04, DOOR.h + 1, near], 9000, 1.7, (u, v) => 1.5 * cells(u, v, 1.1, 1.5, 70 + i));
      b.scatter(9 * 5, 260, () => {
        const x = span(W, W + 9);
        const z = span(far, near);
        return [s * x, 0, z, 0.75 * (0.4 + 0.6 * noise2(x * 1.7, z * 1.7))];
      });
    } else {
      // Sala que ainda não abriu: grade de sinal parado no vão.
      box(Math.min(inner, inner + s), Math.max(inner, inner + s), -1, DOOR.h + 1, far, near);
      for (let k = 0; k < 2600; k++) {
        const z = far + (Math.floor(rnd() * 13) + 0.5) * ((near - far) / 13);
        const y = DOOR.h * rnd();
        const lit = hash2(Math.floor(y / 0.5) + i * 9, Math.round(z * 10));
        b.add(s * (W + 0.9), y, z + span(-0.03, 0.03), 0.02, span(0.06, 0.3), 0.24 + 0.75 * lit * lit * lit, 0, 0, 1);
      }
    }

    // Lâmina
    const front = finFront(d.z);
    const thick = d.hang ? HANG.d : FIN.d;
    const back = front - thick;
    const y0 = d.hang ? HANG.y : 0;
    const p = s * d.fin;
    const q = s * (d.fin - FIN.lean);
    const wide = s * (W + 0.2);
    if (d.hang) {
      const pier = s * HANG.pier;
      box(Math.min(pier, wide), Math.max(pier, wide), -1, y0, back, front);
      quad([pier, 0, front + 0.03], [wide, 0, front + 0.03], [wide, y0, front + 0.03], [pier, y0, front + 0.03], 900, 1.4, (u, v) => 0.9 * block(u, v, 1.1, 1.4, i + 7));
      ridge([pier, 0, front], [pier, y0, front], 420, 1.2, 1, 0.3);
      ridge([pier, 0, back], [pier, y0, back], 260, 1.1, 0.9, 0.3);
      ridge([p, y0, front], [wide, y0, front], 560, 1.5, 1.2);
      ridge([p, y0, back], [wide, y0, back], 300, 1, 0.8);
    }
    boxes.push({ min: [Math.min(p, wide), y0 || -1, back], max: [Math.max(p, wide), TOP + 1, front], top: [Math.min(q, wide), Math.max(q, wide), back, front] });
    const tone = (v: number): number => 0.95 * (1 - 0.55 * smoothstep(0, 9, v)) + 0.12;
    quad([p, y0, front + 0.03], [wide, y0, front + 0.03], [wide, TOP, front + 0.03], [q, TOP, front + 0.03], d.hang ? 8500 : 12_500, 1.45, (u, v, m) => {
      const label = d.hang ? (v < 2 ? 0.1 : 1) : v > 2 && v < 3.75 ? 0.12 : 1;
      return 1.25 * tone(v) * label * block(u, v, 1.1, 1.4, i + 7) * mix(1.15, 0.6, m);
    });
    // Lado voltado para o caminho, na contraluz da fenda.
    quad([p - s * 0.03, y0, front], [p - s * 0.03, y0, back], [q - s * 0.03, TOP, back], [q - s * 0.03, TOP, front], 7000, 1.5, (u, v) => (0.5 + 0.7 * (u / thick)) * (0.3 + 0.7 * hash2(Math.floor(v / 0.42), i + 60)) * (1 - 0.65 * smoothstep(2, TOP, v)));
    ridge([p, y0, front], [q, TOP, front], 1300, 1.2, 0.6, 0.3);
    ridge([p, y0, back], [q, TOP, back], 900, 1.3, 0.7, 0.3);
    crumble([mix(p, q, 0.45), 6.8, front - 0.4], [q, TOP - 1, front - 0.4], 22, 0.7, 0.5, 0.8);
  });
  b.part('portas');

  /* Teto e vigas ------------------------------------------------------------ */
  box(-9, 9, TOP, TOP + 2, END, START);
  quad([-LEDGE.x, TOP - 0.03, START], [LEDGE.x, TOP - 0.03, START], [LEDGE.x, TOP - 0.03, END], [-LEDGE.x, TOP - 0.03, END], 14_000, 1.7, (u, v) => 0.75 * reach(START - v) * block(u, v, 1.6, 2.8, 50));
  for (const m of BEAMS) {
    box(-LEDGE.x, LEDGE.x, m.y, TOP + 1, m.z - 2.2, m.z);
    quad([-LEDGE.x, m.y, m.z + 0.03], [LEDGE.x, m.y, m.z + 0.03], [LEDGE.x, TOP, m.z + 0.03], [-LEDGE.x, TOP, m.z + 0.03], 9500, 1.4, (u, v) => 1.2 * (1 - 0.6 * (v / 5)) * block(u, v, 1.6, 1.5, Math.abs(m.z)));
    quad([-LEDGE.x, m.y - 0.03, m.z], [LEDGE.x, m.y - 0.03, m.z], [LEDGE.x, m.y - 0.03, m.z - 2.2], [-LEDGE.x, m.y - 0.03, m.z - 2.2], 4200, 1.5, (u, v) => (0.25 + 0.6 * (v / 2.2)) * (0.2 + 0.8 * hash2(Math.floor(u / 1.4), Math.abs(m.z))));
    ridge([-LEDGE.x, m.y, m.z], [LEDGE.x, m.y, m.z], 1300, 1.2, 1.2, 0.1);
    ridge([-LEDGE.x, m.y, m.z - 2.2], [LEDGE.x, m.y, m.z - 2.2], 700, 1.1, 1.1);
    crumble([-LEDGE.x, m.y + 0.1, m.z - 0.3], [LEDGE.x, m.y + 0.1, m.z - 0.3], 22, 0.8, 1.2, 0.9);
  }
  b.part('teto');

  /* Fundo: a fenda ----------------------------------------------------------- */
  box(-10, -SLIT, -1, TOP + 2, END - 1, END);
  box(SLIT, 10, -1, TOP + 2, END - 1, END);
  for (let k = 0; k < 11_000; k++) {
    const u = span(-W, W);
    const y = TOP * rnd();
    const leak = Math.exp(-Math.max(0, Math.abs(u) - SLIT) / 1.5);
    const l = 1.9 * leak * (0.3 + 0.7 * hash2(Math.floor(u / 0.6) + 20, Math.floor(y / 1.4)));
    if (Math.abs(u) > SLIT && rnd() < 0.03 + 1.4 * l) b.bar(u, y, END + 0.04, l, 3);
  }
  for (let k = 0; k < 7000; k++) b.add(span(-SLIT, SLIT), (TOP + 1) * rnd(), END - 1.2, 0.09, span(0.2, 1.2), 3.2 * (0.6 + 0.4 * rnd()), 0, 0, 1);
  b.part('fenda');

  /* Chão ---------------------------------------------------------------------- */
  b.scatter(W * 2 * (START - END), 48, () => {
    const x = span(-W, W);
    const z = span(END, START);
    return [x, 0, z, floorLight(x, z)];
  }, 1.15);
  b.scatter(1.7 * (START - END), 100, () => {
    const x = span(-SLIT, SLIT);
    const z = span(END, START);
    return [x, 0, z, floorLight(x, z)];
  });
  for (const v of views.filter((v) => v.space === 'proj')) {
    b.scatter(1, 12_000, () => {
      const r = 1 + 12 * Math.pow(rnd(), 0.8);
      const a = rnd() * Math.PI * 2;
      const x = v.pos[0] + Math.cos(a) * r;
      const z = v.pos[2] + Math.sin(a) * r;
      return [x, 0, z, Math.abs(x) < W ? floorLight(x, z) : 0];
    }, 0.72);
  }
  b.part('chão');

  /* Dados que escorrem pelas quinas, e poeira ---------------------------------- */
  for (const [x, z] of [[4.9, -6], [-4.9, -19], [4.9, -27], [-4.9, -23.5], [4.9, -47], [-4.9, -50]]) rain(x, z, 1, 0.6, 0, LEDGE.y, 900, 0.8);
  for (let i = 0; i < 3000; i++) b.add(span(-5, 5), span(0, 26), span(END + 4, START - 4), 0.012 + 0.01 * rnd(), span(0.03, 0.14), 0.1 + 0.5 * Math.pow(rnd(), 3), 0, 0.3 + 0.7 * rnd());
  b.part('dados');

  return b.finish(keep, { floor: { w: 60, d: 90, z: -24 }, fog: 0.0095, boxes, tubes: [] });
}
