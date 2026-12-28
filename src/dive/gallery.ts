/**
 * Sala de Fotografia: uma nave de concreto com três pares de blocos gigantes,
 * uma foto em cada um. A sala é toda cinza; a única cor são as fotos. No fundo,
 * uma fenda de luz da altura da nave, por onde se sai.
 *
 * Eixos como no Salão, com origem própria: entra-se em z = 24 e a fenda fica
 * em z = -84.
 */
import { Builder, type OccluderBox, type Room } from './builder';
import { inscribe } from './inscription';
import { hash2, mix, mulberry32, noise2, smoothstep } from './noise';
import { PAIRS, views } from './views';

/** Bloco: largura, espessura e altura. O topo some no preto. */
const BLOCK = { x: 8.6, w: 8.2, d: 4.6, top: 52, toe: 0.36 };
/** Foto 2:3, muito maior que uma pessoa; `y` é a borda de baixo */
export const PHOTO = { w: 5.4, h: 8.1, y: 3.5, out: 0.36 };
/** Blocos sem foto, atrás e entre os pares: a sala continua para os lados */
const BLANKS = [3, -27, -49, -71];
const END = -84;
const SLIT = 0.8;
/** Número da foto, gravado embaixo dela: largura e topo */
const NUMBER = { w: 0.9, y: 2.95 };

/** Face da frente de um bloco: `u` para a direita de quem olha, `out` para fora. */
export interface Face {
  x: number;
  z: number;
  /** Giro em torno do eixo vertical: a face se volta um pouco para o meio da nave */
  yaw: number;
}

export const faces: Face[] = PAIRS.flatMap((z) => [-1, 1].map((s) => ({ x: s * BLOCK.x, z, yaw: -s * BLOCK.toe })));

export function onFace(f: Face, u: number, out: number): [number, number] {
  return [f.x + Math.cos(f.yaw) * u + Math.sin(f.yaw) * out, f.z - Math.sin(f.yaw) * u + Math.cos(f.yaw) * out];
}

/**
 * Concreto de fôrma: tábuas em pé, concretagens de 2,7 m com junta escura e um
 * beiço claro, e os furos dos tirantes. Devolve 0..1,3.
 */
function concrete(u: number, y: number, salt: number): number {
  const lift = Math.floor(y / 2.7);
  const fy = y - lift * 2.7;
  if (fy < 0.08) return 0;
  const hu = u - Math.round(u / 1.36) * 1.36;
  const hy = Math.abs(fy - 1.35) - 0.75;
  if (hu * hu + hy * hy < 0.012) return 0;
  const board = hash2(Math.floor(u / 0.34) + salt * 31, lift + salt * 7);
  const slab = hash2(Math.floor(u / 2.72) + salt * 13, lift + salt * 3);
  const grain = noise2(u * 9 + salt, y * 0.7);
  return (0.12 + 0.4 * board * board + 0.62 * slab * slab) * (0.45 + 0.55 * grain) + (fy < 0.2 ? 0.3 : 0);
}

/** Luz da fenda no chão, com as sombras compridas que os blocos deixam. */
function floorLight(x: number, z: number): number {
  let l = 0.8 * smoothstep(34, 4, Math.abs(x)) * mix(1, 0.42, smoothstep(END, 10, z));
  for (const f of faces) {
    if (f.z < z) {
      // Onde o raio que vem da fenda cruza a linha do bloco.
      const at = (x * (f.z - END)) / (z - END);
      l *= smoothstep(3.7, 4.5, Math.abs(at - f.x));
    }
    // Claridade da foto ao pé do bloco.
    const [px, pz] = onFace(f, 0, 2.6);
    l += 0.5 * Math.exp(-(((x - px) / 3) ** 2) - ((z - pz) / 2) ** 2);
  }
  // Lajes de 3 m com junta escura.
  const jx = Math.abs(x / 3 - Math.round(x / 3)) * 3;
  const jz = Math.abs(z / 3 - Math.round(z / 3)) * 3;
  const slab = 0.45 + 0.55 * hash2(Math.floor(x / 3) + 40, Math.floor(z / 3) + 90);
  l *= jx < 0.05 || jz < 0.05 ? 0 : slab * (0.4 + 0.6 * noise2(x * 1.7, z * 1.7));
  // Reflexo da fenda no eixo, com fio claro dos dois lados.
  const ax = Math.abs(x);
  if (ax < SLIT) l += (ax > SLIT - 0.07 ? 0.7 : 0.2 + 0.25 * noise2(x * 6, z * 0.6)) * mix(1, 0.55, smoothstep(END, 14, z));
  return l;
}

export function buildGallery(seed = 1964): Room {
  const rnd = mulberry32(seed);
  const b = new Builder(rnd, 300_000);
  const boxes: OccluderBox[] = [];
  const span = (a: number, c: number): number => a + (c - a) * rnd();
  const box = (cx: number, cz: number, w: number, d: number, y0: number, y1: number, yaw = 0): void => {
    boxes.push({ min: [cx - w / 2, y0, cz - d / 2], max: [cx + w / 2, y1, cz + d / 2], yaw });
  };

  /* Número ao pé de cada foto: primeiro na lista, para nunca ser rareado -- */
  faces.forEach((f, i) => {
    for (const m of inscribe([{ text: String(i + 1).padStart(2, '0') }], 2, NUMBER.w, '', 40 + i)) {
      const [x, z] = onFace(f, m.x - PHOTO.w / 2, BLOCK.d / 2 + 0.05);
      b.add(x, NUMBER.y - m.y + m.up, z, m.w, m.h, m.light, 0, 0, 0, 1);
    }
  });
  const keep = b.count;
  b.part('números');

  /** Barrinha de concreto: em colunas, como a marca das tábuas, e sem faísca. */
  const PITCH = 0.085;
  const stripe = (u: number): number => Math.round(u / PITCH) * PITCH + (rnd() - 0.5) * 0.014;
  const stone = (x: number, y: number, z: number, l: number, scale: number): void =>
    b.add(x, y, z, 0.021 * scale, (0.09 + 0.1 * rnd()) * scale, l * (0.72 + 0.4 * rnd()));

  /* Blocos --------------------------------------------------------------- */
  /** Quina em pé: fio de luz que sobe até sumir. */
  const edge = (f: Face, u: number, out: number, top: number, bright: number, n: number): void => {
    for (let i = 0; i < n; i++) {
      const y = top * Math.pow(rnd(), 1.5);
      const [x, z] = onFace(f, u, out);
      b.add(x, y, z, 0.026, span(0.08, 0.6), bright * (1 - 0.9 * smoothstep(8, top, y)) * (0.35 + 0.65 * noise2(y * 0.8, u + f.z)) * (0.4 + 0.6 * rnd()));
    }
  };
  faces.forEach((f, i) => {
    const side = Math.sign(f.x);
    const { w, d, top } = BLOCK;
    box(f.x, f.z, w - 0.06, d - 0.06, -1, top, f.yaw);
    const mid = PHOTO.y + PHOTO.h / 2;
    const front = (n: number, y0: number, y1: number, pow: number, scale: number): void => {
      for (let k = 0; k < n; k++) {
        const u = stripe(span(-w / 2, w / 2));
        const y = mix(y0, y1, Math.pow(rnd(), pow));
        const du = Math.max(0, Math.abs(u) - PHOTO.w / 2);
        const dy = Math.max(0, Math.abs(y - mid) - PHOTO.h / 2);
        const gap = Math.hypot(du, dy);
        if (gap === 0) continue;
        // A foto acende o concreto em volta; em cima resta uma luz rasante.
        const halo = 0.95 * Math.exp(-gap / 0.75);
        const wash = 1.25 * (1 - 0.94 * smoothstep(7, 46, y));
        const label = y < 3.05 && y > 2 && u > -PHOTO.w / 2 - 0.15 && u < NUMBER.w - PHOTO.w / 2 + 0.15 ? 0.1 : 1;
        const l = (wash + halo) * concrete(u + 20, y, i + 1) * label;
        if (rnd() > 0.04 + 1.5 * l) continue;
        const [x, z] = onFace(f, u, d / 2 + 0.03);
        stone(x, y, z, l, scale);
      }
    };
    front(27_000, 0, 15, 1, 1.35);
    front(15_000, 15, top, 1.35, 2.5);
    // Lado voltado para a nave, na contraluz da fenda.
    for (let k = 0; k < 9500; k++) {
      const v = stripe(rnd() * d) / d;
      const y = 40 * Math.pow(rnd(), 1.5);
      const l = 1.7 * mix(0.35, 1, v) * concrete(v * d + 50, y, i + 21) * (1 - 0.85 * smoothstep(8, 40, y));
      if (rnd() > 0.04 + 1.5 * l) continue;
      const [x, z] = onFace(f, -side * (w / 2 + 0.03), d / 2 - v * d);
      stone(x, y, z, l, 1.6);
    }
    edge(f, -side * (w / 2 + 0.03), d / 2, top, 1.15, 1500);
    edge(f, -side * (w / 2 + 0.03), -d / 2, top, 1.3, 900);
    edge(f, side * (w / 2 + 0.03), d / 2, top, 0.55, 700);
    // Moldura: a laje da foto, solta da parede, com a beirada acesa.
    const [bx, bz] = onFace(f, 0, d / 2 + PHOTO.out / 2);
    box(bx, bz, PHOTO.w + 0.08, PHOTO.out - 0.04, PHOTO.y - 0.04, PHOTO.y + PHOTO.h + 0.04, f.yaw);
    for (let k = 0; k < 1500; k++) {
      const flat = rnd() < PHOTO.w / (PHOTO.w + PHOTO.h);
      const s = rnd() < 0.5 ? -1 : 1;
      const [x, z] = onFace(f, flat ? span(-PHOTO.w / 2, PHOTO.w / 2) : s * (PHOTO.w / 2 + 0.05), d / 2 + PHOTO.out);
      const y = flat ? (s < 0 ? PHOTO.y - 0.12 : PHOTO.y + PHOTO.h + 0.04) : PHOTO.y + PHOTO.h * rnd();
      b.add(x, y, z, 0.018, flat ? span(0.04, 0.09) : span(0.06, 0.3), 0.75 * (0.4 + 0.6 * rnd()));
    }
  });
  b.part('blocos');

  /* Vigas: um peso enorme atravessado sobre cada par --------------------- */
  for (const z of PAIRS) {
    const low = 25;
    const front = z + 1.6;
    box(0, z, 60, 3.2, low, 33);
    for (let k = 0; k < 9000; k++) {
      const u = span(-20, 20);
      const y = low + 8 * Math.pow(rnd(), 1.4);
      const l = 1.5 * concrete(u + 60, y - low + 0.3, Math.abs(z)) * (1 - 0.75 * ((y - low) / 8)) * smoothstep(21, 6, Math.abs(u));
      if (rnd() < 0.04 + 1.5 * l) stone(u, y, front + 0.03, l, 2.4);
    }
    for (let k = 0; k < 1700; k++) {
      const u = span(-20, 20);
      b.add(u, low - 0.1 * rnd(), front + 0.03, 0.03, span(0.06, 0.4), 0.95 * smoothstep(22, 3, Math.abs(u)) * (0.3 + 0.7 * noise2(u * 1.3, z)));
    }
    b.scatter(40 * 3.2, 22, () => {
      const u = span(-20, 20);
      return [u, low - 0.1, z + span(-1.6, 1.6), 0.75 * smoothstep(20, 2, Math.abs(u)) * (hash2(Math.floor(u / 1.36), 4) * 0.8 + 0.2)];
    }, 2.6);
  }
  b.part('vigas');

  /* Floresta de blocos lisos nas laterais -------------------------------- */
  for (const z of BLANKS) {
    for (const s of [-1, 1]) {
      const f: Face = { x: s * 20.5, z, yaw: 0 };
      box(f.x, z, 6.6, 6.6, -1, 60);
      for (let k = 0; k < 5600; k++) {
        const v = rnd();
        const y = 40 * Math.pow(rnd(), 1.4);
        const inner = k % 2 === 0;
        const l = 1.05 * concrete(v * 6.6 + 80, y, Math.abs(z) + s) * (1 - 0.9 * smoothstep(6, 40, y));
        if (rnd() > 0.04 + 1.5 * l) continue;
        const [x, pz] = inner ? onFace(f, -s * 3.33, 3.3 - v * 6.6) : onFace(f, (v - 0.5) * 6.6, 3.33);
        stone(x, y, pz, l, 2);
      }
      edge(f, -s * 3.33, 3.3, 46, 0.6, 520);
      edge(f, -s * 3.33, -3.3, 46, 0.75, 420);
    }
  }
  b.part('laterais');

  /* Fundo: parede com a fenda --------------------------------------------- */
  box(-30 - SLIT / 2, END - 0.6, 60 - SLIT, 1, -1, 70);
  box(30 + SLIT / 2, END - 0.6, 60 - SLIT, 1, -1, 70);
  for (let k = 0; k < 16_000; k++) {
    const u = span(-16, 16);
    const y = 56 * Math.pow(rnd(), 1.15);
    const leak = Math.exp(-Math.max(0, Math.abs(u) - SLIT) / 2.4);
    const l = 1.9 * leak * (0.25 + concrete(u + 90, y, 77)) * (1 - 0.6 * (y / 56));
    if (Math.abs(u) > SLIT && rnd() < 0.03 + 1.4 * l) b.bar(u, y, END, l, 4);
  }
  for (let k = 0; k < 9000; k++) {
    const y = 62 * rnd();
    b.add(span(-SLIT, SLIT), y, END - 1.2, 0.09, span(0.2, 1.4), 3.2 * (0.6 + 0.4 * rnd()), 0, 0, 1);
  }
  b.part('fenda');

  /* Chão ----------------------------------------------------------------- */
  b.scatter(52 * 104, 13, () => {
    const x = span(-26, 26);
    const z = span(END, 20);
    return [x, 0, z, floorLight(x, z)];
  }, 1.3);
  b.scatter(1.7 * 104, 90, () => {
    const x = span(-SLIT, SLIT);
    const z = span(END, 20);
    return [x, 0, z, floorLight(x, z)];
  });
  for (const v of views.filter((v) => v.space === 'foto')) {
    b.scatter(1, 13_000, () => {
      const r = 1 + 13 * Math.pow(rnd(), 0.8);
      const a = rnd() * Math.PI * 2;
      const x = v.pos[0] + Math.cos(a) * r;
      const z = v.pos[2] + Math.sin(a) * r;
      return [x, 0, z, floorLight(x, z)];
    }, 0.72);
  }
  // Bancos de concreto diante de cada par: são eles que dão a medida de gente.
  for (const z of PAIRS) {
    const cz = z + 6.4;
    for (const s of [-1, 1]) {
      const cx = s * 2.6;
      box(cx, cz, 2.2, 0.6, -1, 0.43);
      b.scatter(2.2 * 0.6, 520, () => [cx + span(-1.1, 1.1), 0.44, cz + span(-0.3, 0.3), 0.6]);
      b.scatter(2.2 * 0.43, 300, () => [cx + span(-1.1, 1.1), 0.4 * rnd(), cz + 0.32, 0.16]);
    }
  }
  b.part('chão');

  /* Poeira ---------------------------------------------------------------- */
  for (let i = 0; i < 4200; i++) {
    b.add(span(-14, 14), span(0, 26), span(-80, 16), 0.012 + 0.01 * rnd(), span(0.03, 0.14), 0.1 + 0.55 * Math.pow(rnd(), 3), 0, 0.3 + 0.7 * rnd());
  }
  b.part('poeira');

  return b.finish(keep, { floor: { w: 120, d: 130, z: -34, height: () => 0 }, fog: 0.0085, boxes, tubes: [] });
}
