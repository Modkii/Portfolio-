/**
 * Sala do Cardex: um arquivo de cards do chão ao teto, uma prensa de concreto
 * suspensa e, embaixo dela, o carro (car.ts). As informações ficam em duas
 * pedras, uma de cada lado. Entra-se em z = 18.
 */
import { Builder, onFace, type Face, type OccluderBox, type Room } from './builder';
import { inscribe, type Line } from './inscription';
import { block, cells, makeKit, type Placed } from './kit';
import { hash2, mix, mulberry32, noise2, smoothstep } from './noise';
import { CARDEX_COLS, cardexLeft, cardexRight } from './texts';
import { views } from './views';

const ROOM = { x: 13, near: 20, far: -19, h: 17 };
/** Meio do carro e altura do piso em que ele está */
export const STAND = { x: 0, y: 0.36, z: -4.5, r: 5.2 };
/** Pedras com o texto: largura, espessura e topo do texto */
const STONE = { x: 8.4, z: -3, yaw: 0.58, w: 5.6, d: 3, text: 4.8, top: 10.2 };
/** Prensa suspensa sobre o carro */
const PRESS = { x: 4.2, y: 7.4, z0: -2.2, z1: -11 };

const faces: Face[] = [-1, 1].map((s) => ({ x: s * STONE.x, z: STONE.z, yaw: -s * STONE.yaw }));

function floorLight(x: number, z: number): number {
  const r = Math.hypot(x - STAND.x, z - STAND.z);
  let l = 1.3 * Math.exp(-(((r - 4.2) / 4) ** 2)) + 0.13;
  // Sombra das pedras: a luz vem da prensa, no meio da sala.
  const ang = Math.atan2(x - STAND.x, z - STAND.z);
  if (r > 7 && Math.abs(Math.abs(ang) - 1.4) < 0.36) l *= 0.15;
  const jx = Math.abs(x / 2.6 - Math.round(x / 2.6)) * 2.6;
  const jz = Math.abs(z / 2.6 - Math.round(z / 2.6)) * 2.6;
  l *= jx < 0.05 || jz < 0.05 ? 0 : (0.4 + 0.6 * hash2(Math.floor(x / 2.6) + 60, Math.floor(z / 2.6) + 200)) * (0.4 + 0.6 * noise2(x * 1.7, z * 1.7));
  // Trilha da porta até o carro.
  const ax = Math.abs(x);
  if (ax < 1.1 && z > STAND.z + STAND.r) l += (ax > 1.02 ? 0.75 : 0.14) * smoothstep(20, 4, z);
  return l;
}

export function buildCardex(seed = 1643): Room {
  const rnd = mulberry32(seed);
  const b = new Builder(rnd, 300_000);
  const boxes: OccluderBox[] = [];
  const { span, box, put, dust, ridge, quad, crumble, rain } = makeKit(b, boxes);

  /* Texto --------------------------------------------------------------------- */
  const stone = (f: Face, lines: Line[], red: string, seed: number): Placed => ({
    marks: inscribe(lines, CARDEX_COLS, STONE.text, red, seed),
    at: (x, y) => {
      const [px, pz] = onFace(f, x - STONE.text / 2, STONE.d / 2 + 0.06);
      return [px, STONE.top - y, pz];
    },
  });
  const texts = [stone(faces[0], cardexLeft, 'RARIDADES', 81), stone(faces[1], cardexRight, 'PONTOS', 82)];
  texts.forEach(put);
  const keep = b.count;
  texts.forEach(dust);
  b.part('texto');

  /* Arquivo: paredes feitas de fichas, com a proporção de um card --------------- */
  const { x: X, near, far, h: H } = ROOM;
  box(-X - 2, -X, -1, H + 1, far - 2, near);
  box(X, X + 2, -1, H + 1, far - 2, near);
  box(-X - 2, X + 2, -1, H + 1, far - 2, far);
  box(-X - 2, X + 2, H, H + 2, far - 2, near);
  const archive = (u: number, v: number, salt: number): number => cells(u, v, 1.5, 2.1, salt) * (1 - 0.75 * smoothstep(5, H, v));
  quad([-X, 0, far + 0.03], [X, 0, far + 0.03], [X, H, far + 0.03], [-X, H, far + 0.03], 110_000, 1.35, (u, v) => 1.7 * archive(u, v, 5) * mix(1, 0.45, Math.abs(u - X) / X));
  for (const s of [-1, 1]) quad([s * (X - 0.03), 0, near], [s * (X - 0.03), 0, far], [s * (X - 0.03), H, far], [s * (X - 0.03), H, near], 90_000, 1.35, (u, v) => 1.35 * archive(u, v, 9 + s) * smoothstep(0, 16, u));
  b.part('arquivo');

  /* Pedras ------------------------------------------------------------------------ */
  faces.forEach((f, i) => {
    const s = Math.sign(f.x);
    const { w, d } = STONE;
    boxes.push({ min: [f.x - w / 2, -1, f.z - d / 2], max: [f.x + w / 2, H, f.z + d / 2], yaw: f.yaw });
    for (let k = 0; k < 24_000; k++) {
      const u = span(-w / 2, w / 2);
      const y = H * Math.pow(rnd(), 1.2);
      const label = y > 0.7 && y < STONE.top + 0.2 && Math.abs(u) < STONE.text / 2 + 0.2 ? 0.1 : 1;
      const l = 1.3 * label * block(u + 9, y, 1.4, 1.4, i + 5) * (1 - 0.55 * smoothstep(8, H, y));
      if (rnd() > 0.02 + 1.6 * l) continue;
      const [x, z] = onFace(f, u, d / 2 + 0.03);
      b.add(x, y, z, 0.034, span(0.09, 0.18), l * span(0.7, 1.1));
    }
    // Lado virado para o carro.
    for (let k = 0; k < 7000; k++) {
      const v = rnd();
      const y = H * Math.pow(rnd(), 1.3);
      const l = (0.35 + 0.6 * v) * (0.3 + 0.7 * hash2(Math.floor(y / 0.42), i + 30)) * (1 - 0.8 * smoothstep(3, H, y));
      if (rnd() > 0.02 + 1.6 * l) continue;
      const [x, z] = onFace(f, -s * (w / 2 + 0.03), d / 2 - v * d);
      b.add(x, y, z, 0.034, span(0.09, 0.18), l * span(0.7, 1.1));
    }
    for (const [u, bright] of [[-s * w / 2, 1.2], [s * w / 2, 0.6]]) {
      const [x, z] = onFace(f, u, d / 2);
      ridge([x, 0, z], [x, H, z], 1300, bright, bright * 0.4, 0.3);
    }
    const [cx, cz] = onFace(f, -s * (w / 2), d / 2 - 0.3);
    const [ex, ez] = onFace(f, s * (w / 2), d / 2 - 0.3);
    crumble([cx, 11.4, cz], [ex, 13.5, ez], 20, 0.9, 1, 0.8);
  });
  b.part('pedras');

  /* Prensa: um bloco do tamanho da sala parado em cima do carro -------------------- */
  const P = PRESS;
  const mid = (P.z0 + P.z1) / 2;
  box(-P.x, P.x, P.y, H + 1, P.z1, P.z0);
  quad([-P.x, P.y, P.z0 + 0.03], [P.x, P.y, P.z0 + 0.03], [P.x, H, P.z0 + 0.03], [-P.x, H, P.z0 + 0.03], 24_000, 1.6, (u, v) => (1.4 * (1 - 0.7 * smoothstep(0, 8, v)) + 0.05) * block(u, v, 1.68, 1.6, 90));
  // Face de baixo: molduras de luz, uma dentro da outra.
  quad([-P.x, P.y - 0.03, P.z0], [P.x, P.y - 0.03, P.z0], [P.x, P.y - 0.03, P.z1], [-P.x, P.y - 0.03, P.z1], 16_000, 1.5, (u, v) => {
    const e = Math.min(u, P.x * 2 - u, v, P.z0 - P.z1 - v);
    const ring = e / 1.05;
    return Math.abs(ring - Math.round(ring)) < 0.07 && ring > 0.5 ? 1.7 : 0.16 * hash2(Math.floor(u / 1.2), Math.floor(v / 1.2));
  });
  ridge([-P.x, P.y, P.z0], [P.x, P.y, P.z0], 1700, 1.3, 1.3);
  for (const s of [-1, 1]) ridge([s * P.x, P.y, P.z0], [s * P.x, H, P.z0], 700, 1, 0.3, 0.3);
  crumble([-P.x, P.y + 0.1, P.z0 - 0.3], [P.x, P.y + 0.1, P.z0 - 0.3], 34, 0.8, 0.9, 0.95);
  crumble([-P.x, P.y + 0.1, mid], [-P.x, P.y + 0.1, P.z1], 12, 0.8, 0.9, 0.8);
  crumble([P.x, P.y + 0.1, mid], [P.x, P.y + 0.1, P.z1], 12, 0.8, 0.9, 0.8);
  b.part('prensa');

  /* Piso do carro: disco baixo, com um fio de luz na beirada ------------------------ */
  const { x: cx, y: cy, z: cz, r: R } = STAND;
  const tubes = [{ a: [cx, -0.5, cz] as [number, number, number], b: [cx, cy - 0.02, cz] as [number, number, number], ra: R, rb: R }];
  for (let k = 0; k < 9000; k++) {
    const a = rnd() * Math.PI * 2;
    const r = R * Math.sqrt(rnd());
    const ringed = Math.abs(r / 0.94 - Math.round(r / 0.94)) < 0.05 ? 0.5 : 0.12;
    const l = r > R - 0.07 ? 1.2 : ringed * (0.4 + 0.6 * hash2(Math.floor(a * 6), Math.floor(r / 0.94)));
    if (rnd() < 0.05 + 1.4 * l) b.bar(cx + Math.sin(a) * r, cy, cz + Math.cos(a) * r, l, 0.7);
  }
  for (let k = 0; k < 4200; k++) {
    const a = rnd() * Math.PI * 2;
    const top = k % 3 > 0;
    b.add(cx + Math.sin(a) * (R + 0.02), top ? cy - 0.05 : span(0, cy - 0.06), cz + Math.cos(a) * (R + 0.02), 0.02, 0.05, top ? 1.25 : 0.25);
  }
  b.part('piso do carro');

  /* Chão, dados e poeira --------------------------------------------------------------- */
  b.scatter(X * 2 * (near - far), 48, () => {
    const x = span(-X, X);
    const z = span(far, near);
    return [x, 0, z, Math.hypot(x - cx, z - cz) < R ? 0 : floorLight(x, z)];
  }, 1.1);
  for (const v of views.filter((v) => v.space === 'cardex')) {
    b.scatter(1, 8000, () => {
      const r = 1 + 10 * Math.pow(rnd(), 0.8);
      const a = rnd() * Math.PI * 2;
      const x = v.pos[0] + Math.cos(a) * r;
      const z = v.pos[2] + Math.sin(a) * r;
      return [x, 0, z, Math.abs(x) > X || Math.hypot(x - cx, z - cz) < R ? 0 : floorLight(x, z)];
    }, 0.72);
  }
  b.part('chão');
  for (const s of [-1, 1]) {
    rain(s * 11.6, -12, 1.6, 1, 0, 13, 1500, 0.9);
    rain(s * 5.3, -15, 1.2, 1, 0, 12, 1100, 0.8);
  }
  for (let i = 0; i < 2600; i++) b.add(span(-11, 11), span(0, 26), span(-17, 14), 0.012 + 0.01 * rnd(), span(0.03, 0.12), 0.1 + 0.5 * Math.pow(rnd(), 3), 0, 0.3 + 0.7 * rnd());
  b.part('dados');

  return b.finish(keep, { floor: { w: 60, d: 60, z: 0 }, fog: 0.012, boxes, tubes });
}
