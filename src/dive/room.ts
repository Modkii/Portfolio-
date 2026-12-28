/**
 * O Salão, gerado por código: poucos volumes enormes de concreto, um rasgo de
 * luz no teto e água preta dos dois lados do caminho. Amostra as superfícies e
 * devolve milhares de barrinhas verticais com a luz já calculada; a densidade
 * segue a luz: denso onde bate, ralo na sombra.
 *
 * Eixos em metros: x para a direita, y para cima, z negativo para o fundo.
 * O corredor vai de z = 16 a 2; o salão, de z = 2 a -40.
 */
import { Builder, onFace, type Face, type OccluderBox, type OccluderTube, type Room } from './builder';
import { views } from './views';
import { inscribe, type Mark } from './inscription';
import { ABOUT_COLS, aboutLeft, aboutRight, CONTACT_COLS, contactLines, galleryName, projectsName } from './texts';
import { hash2, mix, mulberry32, noise2, smoothstep } from './noise';

const TAU = Math.PI * 2;

/** Meio dos dois caminhos laterais, espelhados: Projetos à esquerda, escada à direita */
export const SIDE_X = 11.5;
/** Escadaria: degraus enormes, que chegam à sala de cima */
const STAIR = { half: 4, z0: -13.2, steps: 14, rise: 0.56, run: 0.6, shift: 0.07 };
const UPPER = { y: STAIR.steps * STAIR.rise, z: STAIR.z0 - STAIR.steps * STAIR.run };
/** Portais em fila que levam aos Projetos */
const GATES = [-17, -19.8, -22.6, -25.4];
/** Tronco de pirâmide sob o monólito, com uma escada fina no eixo */
const DAIS = { x: 9.5, z0: -26.6, z1: -40, y: 1.5, topX: 6.6, topZ: -29.8 };
export const MONO = { x: 0, y0: 1.5, y1: 17, z: -35, w: 6.6, d: 1.6 };
/** Pilares do Sobre: dois paralelepípedos virados para o eixo, sob o bloco suspenso */
const PILLAR = { x: 5.4, z: -29.6, yaw: 0.35, w: 5.4, d: 5, y0: 0, y1: 17 };
/** Massa suspensa sobre as pedras; acima dela, o rasgo de luz */
const CROWN = { x: 17, z: -30, y0: 16.8, y1: 25.2 };
const SKY = { x: 7.6, y: 28.6, z: -33 };
/**
 * Teto: vigas enormes, cada uma mais baixa quanto mais perto de quem olha,
 * cortadas ao meio por uma fenda no eixo. `y` é a face de baixo da viga; `up`, a
 * do forro que vem atrás dela. Do Salão, a linha de visão até o letreiro da
 * Fotografia passa rente por baixo de todas.
 */
const CLEFT = 2.8;
const BEAMS = [
  { z: -7, d: 1.8, y: 7.2, up: 13.6 },
  { z: -12.5, d: 1.8, y: 11.4, up: 17.8 },
  { z: -17.5, d: 1.8, y: 15.3, up: 15.3 },
];
const OVERHEAD = 9.8; // forro logo acima do Salão
/** Altura do teto em cada z */
function ceiling(z: number): number {
  for (let i = BEAMS.length - 1; i >= 0; i--) {
    const m = BEAMS[i];
    if (z <= m.z) return z >= m.z - m.d ? m.y : m.up;
  }
  return OVERHEAD;
}
/** Duas lâminas de concreto na água, tombando sobre o caminho até encostar no teto */
const FIN = { in: 4.6, out: 5.4, topIn: 2.5, topOut: 3.1, front: -13.6, back: -18.2, lean: 4.2, h: 13.6 };
/** Paredes de fora: nascem longe e se deitam sobre quem passa */
const LEAN = { foot: 19, slope: 0.5, z0: 1, z1: -12, top: 26 };
/** Topo do texto em cada pedra */
const TEXT_TOP = { mono: 9.3, pillar: 8.2 };

/** Espelhos d'água pretos dos dois lados do caminho do meio */
export const WATER = -0.09;
const POOL = { in: 1.3, out: 9, near: [-8.2, 0.6], far: [-26.4, -10.4] } as const;
function wet(x: number, z: number): boolean {
  const ax = Math.abs(x);
  return ax > POOL.in && ax < POOL.out && ((z > POOL.near[0] && z < POOL.near[1]) || (z > POOL.far[0] && z < POOL.far[1]));
}

/**
 * Desgaste: pedaços da face somem no preto, em blocos de canto vivo, como um
 * arquivo corrompido. Nada fica aceso por inteiro.
 */
function worn(u: number, y: number, salt: number): number {
  const bu = Math.floor(u / 0.8 + 0.5 * hash2(Math.floor(y / 0.56), salt)) * 0.8;
  const by = Math.floor(y / 0.56) * 0.56;
  const n = noise2(bu * 0.3 + salt * 3.1, by * 0.38 + salt) + 0.22 * (hash2(bu * 5 + salt, by * 7) - 0.5);
  return n < 0.4 ? 0.07 : n < 0.5 ? 0.4 : 1;
}

/**
 * Parede de celas, como um arquivo de gente guardada: nichos pretos em grade, com
 * o peitoril aceso; em alguns ainda correm linhas de dados.
 */
function cells(u: number, v: number, w: number, h: number, salt: number): number {
  const cu = Math.floor(u / w);
  const cv = Math.floor(v / h);
  const fu = (u / w - cu) * w;
  const fv = (v / h - cv) * h;
  const id = hash2(cu + salt * 31, cv + salt * 13);
  if (fu < 0.32 || fv < 0.3) return fv > 0.22 && fv < 0.3 && fu > 0.32 ? 1.5 * (0.3 + 0.7 * id) : 0.42;
  if (id > 0.74) return hash2(Math.floor(v / 0.28), cu + salt) < 0.6 && fu < 0.5 + 1.2 * hash2(Math.floor(v / 0.28), cu + 9) ? 0.8 : 0.03;
  return fu < 0.42 ? 0.5 : 0.03;
}

/** Concreto de tábuas deitadas: pranchas compridas, desencontradas, com veio. 0..1 */
function plank(u: number, y: number, salt: number): number {
  const row = Math.floor(y / 0.42);
  const cell = Math.floor((u + 5 * hash2(row, salt)) / 4.2);
  const tone = hash2(cell + salt * 17, row + salt * 5);
  return (0.3 + 0.7 * tone) * (0.6 + 0.4 * noise2(u * 0.9 + salt, row * 3.7));
}

function pool(x: number, z: number, cx: number, cz: number, rx: number, rz: number): number {
  const a = (x - cx) / rx;
  const b = (z - cz) / rz;
  return Math.exp(-(a * a + b * b));
}

/** Trilha acesa: sai do eixo para os dois lados e dobra para cada entrada. */
function lane(x: number, z: number): number {
  const ax = Math.abs(x);
  const across = z > -10.2 && z < -8.4 && ax < SIDE_X + 0.9 ? Math.min(z + 10.2, -8.4 - z) : -1;
  const ahead = Math.abs(ax - SIDE_X) < 0.9 && z <= -8.4 && z > (x < 0 ? -28.2 : STAIR.z0) ? 0.9 - Math.abs(ax - SIDE_X) : -1;
  const d = Math.max(across, ahead);
  if (d < 0) return 0;
  // Fio claro nas beiradas, miolo em lajes apagadas.
  const slab = hash2(Math.floor(x / 0.9), Math.floor(z / 0.9) + 17);
  return (d < 0.1 ? 0.95 : 0.1 + 0.3 * slab * slab) * (across >= 0 ? smoothstep(0.8, 4, ax) : 1);
}

function floorLight(x: number, z: number): number {
  if (wet(x, z)) return 0;
  const ax = Math.abs(x);
  // Lajes de 2,4 m, com junta seca.
  const sx = x / 2.4 + 0.5;
  const jx = Math.abs(sx - Math.round(sx)) * 2.4;
  const jz = Math.abs(z / 2.4 - Math.round(z / 2.4)) * 2.4;
  const slab = jx < 0.04 || jz < 0.04 ? 0 : (0.4 + 0.6 * hash2(Math.floor(sx) + 30, Math.floor(z / 2.4) + 70)) * (0.55 + 0.45 * noise2(x * 1.5, z * 1.5));
  // A luz do rasgo cai diante do estrado e morre em direção à entrada.
  let l = 0.95 * pool(x, z, 0, -27, 9, 5) + 0.16 * smoothstep(24, 6, ax) * smoothstep(8, -6, z);
  // Caminho do meio, entre as duas águas.
  if (ax < POOL.in) l += 0.55 * smoothstep(12, -24, z) + 0.05;
  l *= slab;
  // Beirada da água: fio claro.
  if (wet(x + (x < 0 ? -0.09 : 0.09), z) || wet(x - (x < 0 ? -0.09 : 0.09), z) || wet(x, z + 0.09) || wet(x, z - 0.09)) l += 0.55 * smoothstep(8, -14, z) + 0.12;
  // Corredor: duas manchas de luz rasante de cada lado.
  l += 0.6 * (pool(x + (z - 7) * 0.35, z, -5.6, 7, 0.9, 2.6) + pool(x - (z - 7) * 0.35, z, 5.6, 7, 0.9, 2.6));
  return l * mix(1, 0.3, smoothstep(13, 19, ax)) + 0.8 * lane(x, z);
}

export function buildRoom(seed = 2077): Room {
  const rnd = mulberry32(seed);
  const b = new Builder(rnd, 360_000);
  const boxes: OccluderBox[] = [];
  const tubes: OccluderTube[] = [];
  const span = (a: number, c: number): number => a + (c - a) * rnd();
  const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): void => {
    boxes.push({ min: [x0, y0, z0], max: [x1, y1, z1] });
  };

  /**
   * Parede no plano x ou z, em fiadas horizontais. Painéis inteiros faltam e o
   * topo se desfaz em pontos soltos.
   */
  const wall = (
    axis: 'x' | 'z',
    at: number,
    u0: number,
    u1: number,
    y0: number,
    y1: number,
    density: number,
    light: (u: number, y: number) => number,
    opts: { row?: number; dissolve?: number; scale?: number; out?: number } = {},
  ): void => {
    const { row = 0.17, dissolve = 0, scale = 1, out = 0.04 } = opts;
    const n = Math.round((u1 - u0) * (y1 - y0) * density);
    for (let i = 0; i < n; i++) {
      const u = span(u0, u1);
      let y = span(y0, y1);
      const up = (y - y0) / (y1 - y0);
      if (rnd() < 0.8) y = Math.round(y / row) * row + (rnd() - 0.5) * 0.03;
      const l = light(u, y);
      const keep = dissolve > 0 ? 1 - smoothstep(1 - dissolve, 1, up + (noise2(u * 0.8, y * 0.5) - 0.5) * 0.5) : 1;
      if (rnd() > (0.04 + 1.5 * l) * (0.03 + 0.97 * keep)) continue;
      // O que se solta da parede flutua um pouco para fora dela.
      const loose = (1 - keep) * (rnd() - 0.5) * 2.4;
      const w = at + out + loose;
      if (axis === 'x') b.bar(w, y + (1 - keep) * rnd() * 0.8, u, l, scale);
      else b.bar(u, y + (1 - keep) * rnd() * 0.8, w, l, scale);
    }
  };

  /** Painéis retangulares: brilho por célula, com muitas apagadas. */
  const panels = (u: number, y: number, cu: number, cy: number, salt: number, lit = 0.45): number => {
    const h = hash2(Math.floor(u / cu) + salt * 131, Math.floor(y / cy) + salt * 57);
    return h < lit ? 0.25 + 0.75 * (h / lit) : 0.06;
  };

  /* Escrita: vem primeiro na lista, para nunca ser rareada ----------- */
  type Placed = { marks: Mark[]; at: (x: number, y: number) => [number, number, number] };
  const CONTACT_W = 3.6;
  const contact: Placed = {
    marks: inscribe(contactLines, CONTACT_COLS, CONTACT_W, 'CONSTRUIR', 5),
    at: (x, y) => [MONO.x - CONTACT_W / 2 + x, TEXT_TOP.mono - y, MONO.z + MONO.d / 2 + 0.03],
  };
  const ABOUT_W = 2.2;
  const pillars: Face[] = [-1, 1].map((side) => ({ x: side * PILLAR.x, z: PILLAR.z, yaw: -side * PILLAR.yaw }));
  const onPillar = (side: number): Placed['at'] => (x, y) => {
    const [px, pz] = onFace(pillars[side < 0 ? 0 : 1], (x - ABOUT_W / 2) * 1.18, PILLAR.d / 2 + 0.05);
    return [px, TEXT_TOP.pillar - y, pz];
  };
  const about: Placed[] = [
    { marks: inscribe(aboutLeft, ABOUT_COLS, ABOUT_W, 'FOCO', 17), at: onPillar(-1) },
    { marks: inscribe(aboutRight, ABOUT_COLS, ABOUT_W, 'YOLO', 29), at: onPillar(1) },
  ];
  // Nome gravado sobre cada entrada, no meio da verga.
  const sign = (text: string, cx: number, y: number, z: number, seed: number): Placed => {
    const w = text.length * 0.5;
    return { marks: inscribe([{ text }], text.length, w, '', seed), at: (x, d) => [cx - w / 2 + x, y - d, z] };
  };
  const signs = [
    sign(projectsName, -SIDE_X, 9.75, GATES[0] + 0.05, 61),
    sign(galleryName, SIDE_X, UPPER.y + 8.3, UPPER.z + 0.05, 67),
  ];
  const put = ({ marks, at }: Placed, faint: boolean): void => {
    for (const m of marks) {
      if (m.dust !== faint) continue;
      const [x, y, z] = at(m.x, m.y);
      b.add(x, y + m.up, z, m.w, m.h, m.light, m.red ? 1 : 0, 0, 0, 1);
    }
  };
  const dust = (p: Placed): void => put(p, true);
  /**
   * Linhas ilegíveis que continuam a escrita pedra acima. `at` recebe metros a
   * partir do meio da linha; `light` cai com a altura.
   */
  const script = (width: number, y0: number, y1: number, salt: number, light: (y: number) => number, at: (x: number, y: number) => [number, number, number]): void => {
    const ROW = 0.34;
    for (let r = 0; y0 + r * ROW < y1; r++) {
      const y = y0 + r * ROW;
      if (hash2(r, salt) < 0.12) continue;
      const end = 0.45 + 0.55 * hash2(r, salt + 1);
      for (let i = 0; i < width * 34; i++) {
        const u = rnd();
        const cell = Math.floor(u * width * 1.5 + hash2(r, salt + 2) * 6);
        if (u > end || hash2(cell, r + salt) < 0.3) continue;
        const l = light(y) * mix(0.45, 1.1, hash2(cell, r + salt + 90)) * (0.65 + 0.35 * rnd());
        const [px, py, pz] = at((u - 0.5) * width, y);
        b.add(px, py, pz, 0.026, 0.15 + 0.07 * rnd(), l, 0, 0, 1);
      }
    }
  };
  for (const p of [contact, ...about, ...signs]) put(p, false);
  const keep = b.count;
  b.part('escrita');

  /**
   * Plano de concreto em fiadas deitadas. `light` recebe a posição na face e
   * devolve a luz que bate ali; a textura das tábuas entra por cima.
   */
  const slab = (f: Face, out: number, w: number, y0: number, y1: number, n: number, scale: number, salt: number, light: (u: number, y: number) => number, pow = 1): void => {
    for (let k = 0; k < n; k++) {
      const u = span(-w / 2, w / 2);
      const y = Math.round(mix(y0, y1, Math.pow(rnd(), pow)) / 0.14) * 0.14 + (rnd() - 0.5) * 0.02;
      if (y < y0 || y > y1) continue;
      const l = light(u, y) * plank(u + 40, y, salt) * worn(u, y, salt);
      if (rnd() > 0.03 + 1.7 * l) continue;
      const [x, z] = onFace(f, u, out);
      b.add(x, y, z, 0.026 * scale, (0.07 + 0.05 * rnd()) * scale, l * (0.75 + 0.35 * rnd()));
    }
  };
  /** Aresta: linha reta e limpa entre dois pontos, com a luz em cada ponta. */
  const ridge = (p: [number, number, number], q: [number, number, number], n: number, l0: number, l1: number, tall = 0.07): void => {
    for (let k = 0; k < n; k++) {
      const t = rnd();
      b.add(mix(p[0], q[0], t), mix(p[1], q[1], t), mix(p[2], q[2], t), 0.028, span(0.4, 1) * tall, mix(l0, l1, t) * (0.6 + 0.45 * rnd()));
    }
  };

  type P3 = [number, number, number];
  /**
   * Plano qualquer, pelos quatro cantos (a, b embaixo; d, c em cima). `light`
   * recebe metros ao longo de cada lado; quem quer textura traz a própria.
   */
  const quad = (a: P3, b1: P3, c: P3, d: P3, n: number, scale: number, light: (u: number, v: number, s: number, t: number) => number): void => {
    const w = Math.hypot(b1[0] - a[0], b1[1] - a[1], b1[2] - a[2]);
    const h = Math.hypot(d[0] - a[0], d[1] - a[1], d[2] - a[2]);
    for (let k = 0; k < n; k++) {
      const m = rnd();
      const t = Math.min(1, (Math.round((rnd() * h) / 0.14) * 0.14) / h);
      const l = light(m * w, t * h, m, t);
      if (rnd() > 0.02 + 1.6 * l) continue;
      const at = (i: number): number => mix(mix(a[i], b1[i], m), mix(d[i], c[i], m), t);
      b.add(at(0), at(1), at(2), 0.026 * scale, (0.06 + 0.06 * rnd()) * scale, l * (0.7 + 0.4 * rnd()));
    }
  };
  /** O letreiro da Fotografia tem de aparecer inteiro do Salão e da Escada. */
  const hidesSign = (x: number, y: number, z: number, half: number): boolean =>
    views.some((v) => {
      if (v.id !== 'salao' && v.id !== 'escada') return false;
      const k = (UPPER.z - v.pos[2]) / (z - v.pos[2]);
      return k > 1 && Math.abs(v.pos[0] + (x - v.pos[0]) * k - SIDE_X) < 3 + half * k && v.pos[1] + (y - v.pos[1]) * k < UPPER.y + 9;
    });
  /**
   * Borda que se desfaz em blocos, como dado corrompido: cubos presos à aresta
   * de p a q, pendendo para baixo, cada um com a quina de baixo acesa.
   */
  const crumble = (p: P3, q: P3, n: number, size: number, drop: number, bright: number): void => {
    for (let k = 0; k < n; k++) {
      const t = rnd();
      const e = Math.ceil(4 * Math.pow(rnd(), 1.8)) * 0.25 * size;
      const hgt = e * span(0.5, 1.6);
      const fall = drop * Math.pow(rnd(), 2.6);
      const x = mix(p[0], q[0], t);
      const y = mix(p[1], q[1], t) - fall;
      const z = mix(p[2], q[2], t) + (rnd() - 0.4) * e;
      if (hidesSign(x, y - hgt, z, e / 2)) continue;
      box(x - e / 2, x + e / 2, y - hgt, y + 0.1, z - e / 2, z + e / 2);
      const l = bright * (1 - 0.6 * (fall / Math.max(drop, 0.01))) * span(0.35, 1);
      for (let i = 0; i < 26 * e + 4; i++) b.add(x + span(-e / 2, e / 2), y - hgt + 0.05 * rnd(), z + e / 2 + 0.02, 0.022, span(0.03, 0.1), l * (0.5 + 0.5 * rnd()));
      for (let i = 0; i < 14 * e; i++) b.add(x + span(-e / 2, e / 2), y - hgt * rnd(), z + e / 2 + 0.02, 0.022, span(0.05, 0.14), l * 0.3 * rnd());
    }
  };
  /** Coluna de dados: fios que sobem da água e se apagam no alto, com a luz correndo por eles. */
  const rain = (cx: number, cz: number, w: number, d: number, y0: number, y1: number, n: number, bright: number): void => {
    for (let k = 0; k < n; k++) {
      const x = span(-0.5, 0.5);
      const lane = hash2(Math.floor((x + 0.5) * w * 7), Math.round(cx * 3) + 50);
      const l = bright * lane * lane * Math.pow(1 - Math.abs(x) * 1.7, 1) * (0.3 + 0.7 * rnd());
      const y = mix(y0, y1, Math.pow(rnd(), 1.2));
      b.add(cx + x * w, y, cz + span(-d / 2, d / 2), 0.012, span(0.12, 0.38) + (rnd() < 0.25 ? span(0.5, 1.4) : 0), l * smoothstep(y1, y0 + (y1 - y0) * 0.45, y), 0, 0, 1);
    }
  };

  /* Chão: lajes, e a água preta dos dois lados do caminho ----------- */
  const pave = (x0: number, x1: number, z0: number, z1: number): void => box(x0, x1, WATER * 2 - 0.02, -0.02, z0, z1);
  pave(-POOL.in, POOL.in, POOL.far[0], 2);
  pave(-40, 40, POOL.far[1], POOL.near[0]);
  pave(-40, -POOL.out, -46, 2);
  pave(POOL.out, 40, -46, 2);
  pave(-40, 40, -46, POOL.far[0]);
  pave(-40, 40, POOL.near[1], 24);
  b.scatter(44 * 44, 50, () => {
    const x = span(-22, 22);
    const z = span(-42, 2);
    const inStair = z < STAIR.z0 && Math.abs(x - SIDE_X) < STAIR.half + 0.6;
    const inDais = z < DAIS.z0 && Math.abs(x) < DAIS.x;
    return [x, 0, z, inStair || inDais ? 0 : floorLight(x, z)];
  });
  b.scatter(POOL.in * 2 * 28, 620, () => {
    const x = span(-POOL.in, POOL.in);
    const z = span(-26.4, 1);
    return [x, 0, z, floorLight(x, z)];
  }, 0.55);
  b.scatter(20 * 15, 150, () => {
    const x = span(-10, 10);
    const z = span(2, 16.5);
    return [x, 0, z, floorLight(x, z)];
  });
  // Reforço ao redor de cada ponto de vista: barrinhas finas e densas perto da lente.
  for (const v of views.filter((v) => v.space === 'sala')) {
    const [vx, , vz] = v.pos;
    b.scatter(1, 9500, () => {
      const r = 0.9 + 7.5 * rnd();
      const ang = rnd() * TAU;
      const x = vx + Math.cos(ang) * r;
      const z = vz + Math.sin(ang) * r;
      const inPortal = z < 2.1 && z > 0.8 && Math.abs(x) > 2.7;
      return [x, 0, z, inPortal || z < DAIS.z0 ? 0 : floorLight(x, z)];
    }, 0.5);
  }
  // Beiradas da água, retas de ponta a ponta.
  for (const s of [-1, 1]) {
    for (const [z0, z1] of [POOL.near, POOL.far]) {
      const k0 = 0.35 + 0.65 * smoothstep(0, -24, z0);
      const k1 = 0.35 + 0.65 * smoothstep(0, -24, z1);
      ridge([s * POOL.in, -0.05, z0], [s * POOL.in, -0.05, z1], 1500, k0, k1, 0.045);
      ridge([s * POOL.out, -0.05, z0], [s * POOL.out, -0.05, z1], 900, k0 * 0.7, k1 * 0.7, 0.045);
      ridge([s * POOL.in, -0.05, z0], [s * POOL.out, -0.05, z0], 700, k0, k0 * 0.6, 0.045);
    }
  }
  b.part('chão');

  /* Corredor e portal --------------------------------------------- */
  const PORTAL = { x: 2.7, y: 24, z: 2 }; // fenda alta: o topo fica fora da vista
  box(-14, -PORTAL.x, -1, 40, PORTAL.z - 1.1, PORTAL.z);
  box(PORTAL.x, 14, -1, 40, PORTAL.z - 1.1, PORTAL.z);
  box(-PORTAL.x, PORTAL.x, PORTAL.y, 40, PORTAL.z - 1.1, PORTAL.z);
  for (const side of [-1, 1]) {
    // Batente: fios altos escorrendo na quina.
    for (let i = 0; i < 6000; i++) {
      const y = 12 * Math.pow(rnd(), 1.3);
      const off = Math.pow(rnd(), 2.2) * 1.1;
      const l = (0.95 - off * 0.75) * (0.35 + 0.65 * noise2(y * 0.9 + side * 5, off * 6)) * (0.45 + 0.55 * smoothstep(0, 4, y)) * (1 - 0.85 * smoothstep(5, 19, y));
      const h = rnd() < 0.16 ? span(0.3, 1.8) : span(0.04, 0.18);
      b.add(side * (PORTAL.x + off), y, PORTAL.z + 0.05, 0.014 + rnd() * 0.012, h, l * (0.45 + 0.65 * rnd()));
    }
    // Parede do portal e laterais do corredor, quase apagadas e muito altas.
    slab({ x: side * 6.8, z: PORTAL.z, yaw: 0 }, 0.05, 6.6, 0, 9, 6000, 1.4, 3 + side, (u, y) => 1.6 * smoothstep(3.6, -3.2, u * side) * (1 - 0.8 * smoothstep(3, 20, y)));
    slab({ x: side * 9.6, z: 9, yaw: (-side * Math.PI) / 2 }, 0.05, 14, 0, 9, 5000, 1.35, 9 + side, (_, y) => 1.1 * (1 - 0.85 * smoothstep(2, 16, y)));
  }
  // Forro baixo do corredor, em nervuras: o Salão só se abre depois dele.
  box(-14, 14, 8.6, 40, 1, 24);
  for (const z of [3.4, 5.6, 7.8]) {
    box(-14, 14, 7.6, 9, z - 0.9, z);
    quad([-9.6, 7.6, z + 0.04], [9.6, 7.6, z + 0.04], [9.6, 8.6, z + 0.04], [-9.6, 8.6, z + 0.04], 1600, 1.2, (u, v) => 0.5 * plank(u, v, 21) * worn(u, z, 23));
    ridge([-9.6, 7.6, z + 0.05], [9.6, 7.6, z + 0.05], 900, 0.55, 0.55);
  }
  crumble([-9, 7.6, 3.4], [9, 7.6, 3.4], 26, 0.7, 0.5, 0.7);
  b.part('corredor');

  /**
   * Portal: dois batentes e uma verga, com a quina de dentro acesa. `y0` é o
   * piso e `z` a face da frente.
   */
  const gate = (cx: number, y0: number, z: number, half: number, outer: number, h: number, top: number, bright: number, depth = 0.9): void => {
    box(cx - outer, cx - half, y0 - 1, y0 + top, z - depth, z);
    box(cx + half, cx + outer, y0 - 1, y0 + top, z - depth, z);
    box(cx - outer, cx + outer, y0 + h, y0 + top, z - depth, z);
    for (const s of [-1, 1]) {
      for (let i = 0; i < h * 125; i++) {
        const y = h * rnd();
        const off = Math.pow(rnd(), 2.4) * (outer - half);
        const l = bright * (1.25 - 1.1 * (off / (outer - half))) * (0.35 + 0.65 * noise2(y * 0.9 + z, off * 5 + s)) * mix(1, 0.6, y / h);
        b.add(cx + s * (half + off), y0 + y, z + 0.04, 0.02, rnd() < 0.12 ? span(0.3, 1.1) : span(0.05, 0.2), l * (0.4 + 0.65 * rnd()));
      }
      // Espessura do batente, vista de lado.
      b.scatter(h * depth, 110, () => [cx + s * (half - 0.03), y0 + h * rnd(), z - depth * rnd(), 0.4 * bright * (0.3 + 0.7 * rnd())]);
      // Quina de fora: um fio, até sumir.
      for (let i = 0; i < 260; i++) {
        const y = top * Math.pow(rnd(), 1.2);
        b.add(cx + s * outer, y0 + y, z + 0.04, 0.02, span(0.08, 0.5), 0.6 * bright * (1 - 0.8 * (y / top)) * (0.3 + 0.7 * rnd()));
      }
    }
    for (let i = 0; i < half * 2 * 130; i++) {
      const up = Math.pow(rnd(), 2.6) * (top - h);
      b.add(cx + span(-half, half), y0 + h + up, z + 0.04, 0.02, span(0.05, 0.22), bright * (1.1 - 0.9 * (up / (top - h))) * (0.4 + 0.65 * rnd()));
    }
  };

  /* Escadaria, e a sala acesa no alto ------------------------------ */
  const S = STAIR;
  /** Luz que desce da sala pelo meio dos degraus */
  const spill = (x: number, up: number): number => (1 - smoothstep(0.8, mix(4.2, 2.1, up), Math.abs(x - SIDE_X))) * smoothstep(0.1, 1, up);
  for (let i = 0; i < S.steps; i++) {
    const half = S.half - i * S.shift;
    const z0 = S.z0 - i * S.run;
    const y = (i + 1) * S.rise;
    const up = i / (S.steps - 1);
    box(SIDE_X - half, SIDE_X + half, -1, y - 0.03, UPPER.z - 0.4, z0);
    // Quina do degrau: a linha clara que desenha a escada.
    for (let k = 0; k < half * 2 * 150; k++) {
      const x = SIDE_X + span(-half, half);
      const broken = 0.25 + 0.75 * smoothstep(0.34, 0.6, noise2(x * 1.1 + i * 7, i * 3.3));
      b.bar(x, y - 0.02 - 0.09 * rnd() * rnd(), z0 + 0.04, mix(0.85, 0.42, up) * broken + 0.75 * spill(x, up));
    }
    // Piso e espelho, mais escuros.
    b.scatter(half * 2 * S.run, 130, () => {
      const x = SIDE_X + span(-half, half);
      const k = rnd();
      return [x, y, z0 - k * S.run, (0.3 * noise2(x * 0.9, i * 1.7) + 0.55 * spill(x, up)) * (1 - 0.7 * k)];
    });
    b.scatter(half * 2 * S.rise, 90, () => {
      const x = SIDE_X + span(-half, half);
      return [x, y - rnd() * S.rise, z0 + 0.03, 0.08 + 0.16 * spill(x, up)];
    });
    // Guarda-corpo dos dois lados, acompanhando os degraus.
    for (const s of [-1, 1]) {
      const x0 = SIDE_X + s * (half + (s > 0 ? 0 : 0.55));
      box(x0, x0 + 0.55, -1, y + 1.05, z0 - S.run, z0);
      b.scatter(0.55 * S.run, 420, () => [x0 + 0.55 * rnd(), y + 1.08, z0 - S.run * rnd(), 0.55 * mix(1, 0.5, up)]);
      b.scatter(0.55 * 1.7, 260, () => [x0 + 0.55 * rnd(), y + 1.05 - 1.6 * rnd(), z0 + 0.03, 0.3 * mix(1, 0.6, up)]);
    }
    // Face de fora, a que se vê do Salão.
    const xo = SIDE_X - half - 0.58;
    b.scatter(S.run * (y + 1), 120, () => {
      const h = (y + 1) * rnd();
      return [xo, h, z0 - S.run * rnd(), 0.5 * panels(z0 * 3, h, 1.9, 0.56, 71, 0.5) * mix(0.4, 1, h / (y + 1))];
    });
  }
  // Sala de cima: portal, e uma claridade que não deixa ver o que há dentro.
  const HALL = { half: 2.1, h: 7, back: UPPER.z - 2.4 };
  gate(SIDE_X, UPPER.y, UPPER.z, HALL.half, 4.6, HALL.h, 9, 0.95, 0.7);
  box(SIDE_X - 4.6, SIDE_X + 4.6, UPPER.y - 1, UPPER.y + HALL.h + 1, HALL.back - 0.4, HALL.back);
  b.scatter(HALL.half * 2 * HALL.h, 480, () => {
    const x = span(-HALL.half - 0.6, HALL.half + 0.6);
    const y = HALL.h * rnd();
    const core = Math.exp(-Math.pow(x / 1.25, 2)) * (0.55 + 0.45 * noise2(x * 5, y * 0.4));
    return [SIDE_X + x, UPPER.y + y, HALL.back + 0.05, (0.18 + 1.05 * core) * mix(1.05, 0.5, y / HALL.h)];
  });
  for (const s of [-1, 1]) b.scatter(2 * HALL.h, 240, () => [SIDE_X + s * (HALL.half + 0.02), UPPER.y + HALL.h * rnd(), UPPER.z - 0.7 - 1.6 * rnd(), 0.42]);
  // Forro da sala, que se vê de baixo: ripas acesas.
  b.scatter(HALL.half * 2 * 2.2, 420, () => {
    const z = UPPER.z - 2.3 * rnd();
    return [SIDE_X + span(-HALL.half, HALL.half), UPPER.y + HALL.h - 0.12, z, hash2(Math.floor(z / 0.28), 5) < 0.5 ? 0.75 : 0.12];
  });
  // Poeira iluminada saindo da porta.
  for (let i = 0; i < 900; i++) {
    const k = Math.pow(rnd(), 1.6);
    b.add(SIDE_X + span(-1, 1) * mix(1.8, 3.6, k), UPPER.y + span(0.2, 5) - k * 4.4, UPPER.z + k * 6, 0.012, span(0.04, 0.3), 0.5 * (1 - k) * rnd(), 0, 0, 1);
  }
  b.part('escada');

  /* Caminho dos Projetos: portais em fila, cada um mais fundo ------- */
  GATES.forEach((z, i) => gate(-SIDE_X, 0, z, 2.1, 3.3, 8.2, i ? 11 : 13, mix(0.95, 0.6, i / 3)));
  // No fim, uma fresta de luz entre duas folhas fechadas.
  const END = -28.4;
  box(-SIDE_X - 3.3, -SIDE_X + 3.3, -1, 11, END - 0.5, END);
  wall('z', END, -SIDE_X - 3.2, -SIDE_X + 3.2, 0, 10, 190, (u, y) => {
    const d = Math.abs(u + SIDE_X);
    return (d < 0.16 ? 1.2 : 0.5 * Math.exp(-d / 0.55) + 0.1 * panels(u, y, 0.8, 0.5, 91, 0.5)) * mix(1, 0.45, y / 10);
  });
  b.scatter(4.2 * 10, 120, () => {
    const x = span(-2.1, 2.1);
    const z = span(END, -18);
    return [-SIDE_X + x, 0.02, z, 0.7 * Math.exp(-Math.abs(x) / 0.5) * smoothstep(-18, END, z)];
  });
  b.part('projetos');

  /* Teto: blocos que descem em direção a quem entra, com a fenda no eixo -- */
  box(-40, 40, SKY.y, 60, CROWN.z - 0.2, 1);
  for (const s of [-1, 1]) {
    const slabBox = (z0: number, z1: number, y: number): void => box(Math.min(s * CLEFT, s * 26), Math.max(s * CLEFT, s * 26), y, 60, z1, z0);
    slabBox(1, BEAMS[0].z, OVERHEAD);
    // Forro sobre a cabeça: caixotões fundos, com a luz do fundo raspando.
    const soffit = (z0: number, z1: number, y: number, n: number, bright: number): void =>
      quad([s * CLEFT, y - 0.12, z0], [s * 19, y - 0.12, z0], [s * 19, y - 0.12, z1], [s * CLEFT, y - 0.12, z1], n, 1.5, (u, v, m, t) => bright * cells(u, v, 2.1, 1.5, 7 + Math.round(y)) * (0.4 + 0.6 * worn(u, z0 - v, 31)) * mix(0.5, 1, t) * mix(1, 0.45, m));
    soffit(1, BEAMS[0].z, OVERHEAD, 5500, 1.3);
    BEAMS.forEach((m, i) => {
      const back = m.z - m.d;
      const next = BEAMS[i + 1]?.z ?? back;
      slabBox(m.z, back, m.y);
      if (next < back) {
        slabBox(back, next, m.up);
        soffit(back, next, m.up, 2600, 1.4);
      }
      soffit(m.z, back, m.y, 2600, 1.9);
      // Frente da viga: quase preta, lavada por baixo; o alto some.
      const face = i ? 4.6 : 2.8;
      quad([s * CLEFT, m.y, m.z + 0.05], [s * 18, m.y, m.z + 0.05], [s * 18, m.y + face, m.z + 0.05], [s * CLEFT, m.y + face, m.z + 0.05], 6500, 1.55, (u, v, k, t) => 2.4 * plank(u, v, 90 + i) * (0.25 + 0.75 * worn(u + s * 9, v, 60 + i)) * (1 - 0.6 * t) * mix(1, 0.55, k));
      ridge([s * CLEFT, m.y, m.z + 0.06], [s * 18, m.y, m.z + 0.06], 2200, 1.3, 0.7, 0.1);
      ridge([s * CLEFT, m.y, back], [s * 18, m.y, back], 700, 1.1, 0.4, 0.06);
      crumble([s * CLEFT, m.y, m.z - 0.3], [s * 15, m.y, m.z - 0.3], 22, 0.8, 0.7, 1.2);
      crumble([s * CLEFT, m.y, back + 0.4], [s * CLEFT, m.y, m.z - 0.2], 5, 0.7, 1.6, 1.1);
      // Quina da fenda, subindo.
      ridge([s * CLEFT, m.y, m.z + 0.05], [s * CLEFT, m.y + 11, m.z + 0.05], 900, 1.1, 0.15, 0.3);
    });
    // Paredes da fenda: a luz do rasgo vem do fundo e morre na direção da entrada.
    for (let k = 0; k < 10_000; k++) {
      const z = span(BEAMS[2].z - BEAMS[2].d, 1);
      const y = ceiling(z) + 13 * Math.pow(rnd(), 1.5);
      const l = 1.25 * smoothstep(6, -20, z) * plank(z + 40, y, 33 + s) * worn(z, y, 35 + s) * (1 - 0.6 * smoothstep(14, 27, y));
      if (y > SKY.y || rnd() > 0.02 + 1.6 * l) continue;
      b.add(s * (CLEFT - 0.04), y, z, 0.034, span(0.08, 0.18), l * (0.7 + 0.4 * rnd()));
    }
  }
  b.part('teto');

  /* Massa ao fundo: a luz do rasgo escorre por ela --------------------- */
  const C = CROWN;
  box(-C.x, C.x, C.y0, C.y1, C.z - 2.4, C.z);
  box(-40, 40, C.y1, 60, SKY.z - 1, SKY.z);
  slab({ x: 0, z: C.z, yaw: 0 }, 0.05, C.x * 2, C.y0, C.y1, 15_000, 1.8, 41, (u, y) => 2.7 * mix(0.3, 1, smoothstep(C.y0, C.y1, y)) * mix(1, 0.16, smoothstep(4, 13, Math.abs(u))));
  ridge([-C.x, C.y0, C.z + 0.05], [0, C.y0, C.z + 0.05], 900, 0.15, 0.85);
  ridge([C.x, C.y0, C.z + 0.05], [0, C.y0, C.z + 0.05], 900, 0.15, 0.85);
  crumble([-11, C.y0, C.z - 0.2], [11, C.y0, C.z - 0.2], 46, 1.3, 1.5, 0.8);
  for (let k = 0; k < 9000; k++) {
    const x = span(-SKY.x, SKY.x);
    const y = span(C.y1 - 0.2, SKY.y);
    b.add(x, y, SKY.z + 0.1, 0.07, span(0.15, 0.5), 3.4 * (0.6 + 0.4 * plank(x, y, 7)) * (0.8 + 0.25 * rnd()));
  }
  crumble([-SKY.x, SKY.y, SKY.z + 1], [SKY.x, SKY.y, SKY.z + 1], 10, 0.8, 0.8, 0.4);
  b.part('massa');

  /* Paredes que avançam: de fora, deitadas sobre quem passa ------------- */
  for (const s of [-1, 1]) {
    const L = LEAN;
    const at = (y: number): number => L.foot - L.slope * y;
    const far = s * 40;
    boxes.push({
      min: [Math.min(s * at(-1), far), -1, L.z1],
      max: [Math.max(s * at(-1), far), L.top, L.z0],
      top: s < 0 ? [far, s * at(L.top), L.z1, L.z0] : [s * at(L.top), far, L.z1, L.z0],
    });
    const p = (y: number, z: number): P3 => [s * (at(y) - 0.06), y, z];
    quad(p(0, L.z0), p(0, L.z1), p(15, L.z1), p(15, L.z0), 20_000, 1.35, (u, v, m, t) => 1.7 * cells(u, v, 2.4, 1.9, 40 + s) * worn(u, v, 43 + s) * mix(0.4, 1, m) * (1 - 0.6 * t));
    ridge(p(0, L.z1), p(15, L.z1), 1400, 0.9, 0.4, 0.3);
    ridge(p(0, L.z0), p(0, L.z1), 700, 0.25, 0.6, 0.06);
    // Atrás delas a sala continua fechada, até o fundo.
    box(Math.min(s * 17, far), Math.max(s * 17, far), -1, 60, -42, L.z1);
    quad([s * 16.95, 0, L.z1], [s * 16.95, 0, -30], [s * 16.95, 24, -30], [s * 16.95, 24, L.z1], 12_000, 1.6, (u, v, _, t) => 1.5 * cells(u, v, 2.4, 1.9, 50 + s) * worn(u, v, 53 + s) * (1 - 0.7 * t));
    // Colunas de dados, dos dois lados das pedras.
    rain(s * 6.5, -16, 0.9, 0.9, 0, 10, 1900, 2);
    rain(s * 15.4, -11.6, 1.1, 0.8, 0, 9, 700, 1.1);
  }
  b.part('paredes');

  /* Lâminas: saem da água dos dois lados do caminho e tombam para a frente */
  for (const s of [-1, 1]) {
    const F = FIN;
    const inTop = s * F.topIn;
    const outTop = s * F.topOut;
    boxes.push({
      min: [Math.min(s * F.in, s * F.out), -0.4, F.back],
      max: [Math.max(s * F.in, s * F.out), F.h, F.front],
      top: [Math.min(inTop, outTop), Math.max(inTop, outTop), F.back + F.lean, F.front + F.lean],
    });
    const e = 0.05;
    const a: P3 = [s * (F.in - e), 0, F.front + e];
    const d: P3 = [s * (F.topIn - e), F.h, F.front + F.lean + e];
    const a1: P3 = [s * (F.out + e), 0, F.front + e];
    const d1: P3 = [s * (F.topOut + e), F.h, F.front + F.lean + e];
    const a2: P3 = [s * (F.in - e), 0, F.back];
    const d2: P3 = [s * (F.topIn - e), F.h, F.back + F.lean];
    const a3: P3 = [s * (F.out + e), 0, F.back];
    const d3: P3 = [s * (F.topOut + e), F.h, F.back + F.lean];
    // De frente quase não se acende: é um vulto. O lado de dentro pega a luz do fundo.
    quad(a, a1, d1, d, 5500, 1, (u, v, _, t) => 0.8 * plank(u, v, 95) * worn(u + s * 5, v, 97) * (1 - 0.5 * t));
    quad(a, a2, d2, d, 9500, 1.15, (u, v, m, t) => 1.7 * plank(u, v, 101) * worn(u, v, 103 + s) * smoothstep(-0.2, 1, m) * (1 - 0.35 * t));
    quad(a1, a3, d3, d1, 9000, 1.05, (u, v, m, t) => 0.8 * cells(u, v, 1.5, 1.3, 105) * worn(u, v, 107 + s) * mix(0.5, 1, m) * (1 - 0.4 * t));
    ridge(a, d, 1700, 1.15, 0.5, 0.25);
    ridge(a1, d1, 900, 0.5, 0.25, 0.25);
    ridge(a2, d2, 1200, 1.2, 0.6, 0.25);
  }
  b.part('lâminas');

  /* Estrado: tronco de pirâmide, com a escada fina no eixo -------------- */
  boxes.push({ min: [-DAIS.x, -1, DAIS.z1], max: [DAIS.x, DAIS.y - 0.04, DAIS.z0], top: [-DAIS.topX, DAIS.topX, DAIS.z1, DAIS.topZ] });
  const climb = DAIS.z0 - DAIS.topZ;
  b.scatter(DAIS.x * 2 * climb, 420, () => {
    const k = rnd();
    const x = span(-1, 1) * mix(DAIS.x, DAIS.topX, k);
    const l = Math.abs(x) < 0.75 ? 0 : 0.5 * (0.55 + 0.45 * noise2(x * 2, k * 4)) * smoothstep(11, 2, Math.abs(x)) * mix(0.55, 1, k);
    return [x, k * DAIS.y, DAIS.z0 - k * climb, l];
  }, 0.55);
  for (let i = 0; i <= 12; i++) {
    const k = i / 12;
    ridge([-0.7, k * DAIS.y + 0.03, DAIS.z0 - k * climb + 0.05], [0.7, k * DAIS.y + 0.03, DAIS.z0 - k * climb + 0.05], 130, 0.85, 0.85, 0.045);
  }
  for (const s of [-1, 1]) {
    ridge([s * DAIS.x, 0, DAIS.z0], [s * DAIS.topX, DAIS.y, DAIS.topZ], 500, 0.6, 1);
    ridge([s * 0.75, 0.02, DAIS.z0], [s * 0.75, DAIS.y, DAIS.topZ], 260, 0.9, 1, 0.1);
  }
  ridge([-DAIS.topX, DAIS.y, DAIS.topZ], [DAIS.topX, DAIS.y, DAIS.topZ], 1700, 0.9, 0.9, 0.04);
  b.scatter(DAIS.topX * 2 * 8, 120, () => {
    const x = span(-DAIS.topX, DAIS.topX);
    const z = span(-38, DAIS.topZ);
    return [x, DAIS.y, z, 0.75 * pool(x, z, 0, MONO.z + 1.8, 4, 2.6) + 0.14];
  });
  // Parede do fundo, vista pelos vãos entre as pedras.
  box(-40, 40, -1, 60, -41.6, -41);
  slab({ x: 0, z: -41, yaw: 0 }, 0.05, 26, 1, 17, 12_000, 1.7, 53, (u, y) => 1.5 * Math.exp(-Math.max(0, Math.abs(u) - MONO.w * 0.5) / 2.6) * mix(0.55, 1, y / 17));
  b.part('estrado');

  /* Monólito: objeto de interesse, com linhas de dados -------------- */
  const M = MONO;
  box(M.x - M.w / 2, M.x + M.w / 2, M.y0, M.y1, M.z - M.d / 2, M.z + M.d / 2);
  dust(contact);
  const front = M.z + M.d / 2 + 0.03;
  script(M.w - 0.5, TEXT_TOP.mono + 0.75, M.y1, 901, (y) => 1.2 * (1 - 0.55 * smoothstep(12, 17, y)), (x, y) => [M.x + x, y, front]);
  // Pedra em volta do texto, quase apagada junto das letras.
  slab({ x: M.x, z: front - 0.02, yaw: 0 }, 0, M.w, M.y0, M.y1, 6000, 1.2, 59, (u, y) => 0.42 * (y > TEXT_TOP.mono + 0.4 ? 0.5 : smoothstep(CONTACT_W * 0.52, CONTACT_W * 0.62, Math.abs(u))));
  for (const s of [-1, 1]) ridge([(s * M.w) / 2, M.y0, front], [(s * M.w) / 2, M.y1, front], 2600, 1.25, 0.7, 0.4);
  b.part('monólito');

  /* Pilares: a frente leva o Sobre, o lado de dentro recebe a luz ------- */
  pillars.forEach((f, i) => {
    const s = i ? 1 : -1;
    const P = PILLAR;
    boxes.push({ min: [f.x - P.w / 2 + 0.04, -1, f.z - P.d / 2 + 0.04], max: [f.x + P.w / 2 - 0.04, P.y1, f.z + P.d / 2 - 0.04], yaw: f.yaw });
    slab(f, P.d / 2 + 0.02, P.w, P.y0, 9.5, 13_000, 1.1, 71 + i, (u, y) => {
      // Rebaixo escuro onde fica o texto.
      const niche = Math.abs(u) < 1.62 && y < TEXT_TOP.pillar + 0.35 && y > 0.9;
      return niche ? 0.02 : 1.7 * mix(1, 0.6, smoothstep(-P.w / 2, P.w / 2, u * s)) * mix(1, 0.4, smoothstep(5, 17, y));
    });
    const inner: Face = { x: onFace(f, (-s * P.w) / 2, 0)[0], z: onFace(f, (-s * P.w) / 2, 0)[1], yaw: f.yaw - (s * Math.PI) / 2 };
    slab(inner, 0.03, P.d, P.y0, 9.5, 10_000, 1, 81 + i, (u, y) => 2 * smoothstep(-P.d * 0.75, P.d / 2, u * -s) * mix(1, 0.55, y / 17));
    for (const [u, out, l] of [[(-s * P.w) / 2, P.d / 2, 1.2], [(s * P.w) / 2, P.d / 2, 0.5], [(-s * P.w) / 2, -P.d / 2, 1]] as const) {
      const [x, z] = onFace(f, u, out + 0.04);
      ridge([x, 0, z], [x, P.y1, z], 1500, l, l * 0.55, 0.35);
    }
    const [ax, az] = onFace(f, -P.w / 2, P.d / 2 + 0.05);
    const [cx, cz] = onFace(f, P.w / 2, P.d / 2 + 0.05);
    ridge([ax, 0.02, az], [cx, 0.02, cz], 700, 0.8, 0.8, 0.045);
  });
  // Acima do texto o pilar avança em degraus, em balanço sobre quem lê.
  pillars.forEach((f, i) => {
    const s = i ? 1 : -1;
    [
      { y0: 9.5, y1: 13.2, w: 6.6, out: 1.7, inner: 2.2 },
      { y0: 13.2, y1: 17, w: 7.8, out: 3.5, inner: 2.5 },
    ].forEach((T, k) => {
      const front = PILLAR.d / 2 + T.out;
      // A quina de dentro fica sempre à mesma distância do eixo, sem fechar o vão.
      const [ix] = onFace(f, 0, front);
      const mid = (s * (T.inner - Math.abs(ix))) / Math.cos(f.yaw) + (s * T.w) / 2;
      const [cx, cz] = onFace(f, mid, front - 3.5);
      boxes.push({ min: [cx - T.w / 2 + 0.04, T.y0, cz - 3.46], max: [cx + T.w / 2 - 0.04, T.y1 + 0.05, cz + 3.46], yaw: f.yaw });
      const g: Face = { x: onFace(f, mid, front)[0], z: onFace(f, mid, front)[1], yaw: f.yaw };
      slab(g, 0.02, T.w, T.y0, T.y1, 6500, 1.25, 111 + i + k * 2, (u, y) => 1.5 * mix(1, 0.35, (y - T.y0) / (T.y1 - T.y0)) * mix(1, 0.6, smoothstep(-T.w / 2, T.w / 2, u * s)));
      const [lx, lz] = onFace(g, -T.w / 2, 0.05);
      const [rx, rz] = onFace(g, T.w / 2, 0.05);
      ridge([lx, T.y0, lz], [rx, T.y0, rz], 1300, 0.95, 0.95, 0.07);
      const [nx, nz] = s < 0 ? [rx, rz] : [lx, lz];
      ridge([nx, T.y0, nz], [nx, T.y1, nz], 600, 1.1, 0.7, 0.25);
      crumble([lx, T.y0, lz - 0.4], [rx, T.y0, rz - 0.4], 16, 0.6, 0.5, 0.9);
      // Face de baixo do balanço.
      const [bx, bz] = onFace(g, -T.w / 2, -T.out - 0.3);
      const [dx, dz] = onFace(g, T.w / 2, -T.out - 0.3);
      quad([lx, T.y0 - 0.12, lz], [rx, T.y0 - 0.12, rz], [dx, T.y0 - 0.12, dz], [bx, T.y0 - 0.12, bz], 2600, 1.1, (u, v) => 0.55 * plank(u, v, 121) * worn(u, v, 123));
    });
  });
  about.forEach(dust);
  b.part('pilares');

  /* Poeira de dados subindo ------------------------------------------ */
  for (let i = 0; i < 5200; i++) {
    const hall = rnd() < 0.86;
    const x = hall ? span(-13, 13) : span(-6, 6);
    const z = hall ? span(-38, 1) : span(3, 14);
    b.add(x, span(0, 26), z, 0.011 + 0.01 * rnd(), span(0.03, 0.12), 0.12 + 0.6 * Math.pow(rnd(), 3), rnd() < 0.003 ? 1 : 0, 0.3 + 0.7 * rnd());
  }
  b.part('poeira');

  return b.finish(keep, { water: WATER, fog: 0.0125, boxes, tubes });
}
