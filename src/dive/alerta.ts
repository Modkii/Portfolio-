/**
 * Sala do Alerta Enchente: o pé de uma barragem. Três cataratas tomam o fundo e
 * despejam letras e símbolos, a água atravessa o chão em rios e chove sem parar. As
 * informações ficam em duas pedras, com gotas escorrendo. Entra-se em z = 18.
 *
 * O que se move (água, chuva, gotas) vai em `Flow`; o resto é concreto parado.
 * A água reflete a sala, como no Salão.
 */
import { Builder, Flow, onFace, type OccluderBox, type Room } from './builder';
import { inscribe } from './inscription';
import { block, makeKit } from './kit';
import { hash2, mix, mulberry32, noise2, smoothstep } from './noise';
import { STONE, stoneBodies, stoneFaces, stoneText } from './stones';
import { alertaLeft, alertaRight, alertaStream } from './texts';
import { views } from './views';

const ROOM = { x: 13, near: 20, far: -22, h: 18 };
const WATER = -0.24;
/** Lajes do chão: o rio come lajes inteiras, e a margem fica em degraus */
const SLAB = 1.1;
/** Bacia onde as cataratas caem */
const BASIN = -15.4;
/** Bocas da barragem: meio, meia largura e altura de onde a água cai */
const FALLS = [
  { x: 0, half: 5.35, lip: 15 },
  { x: -9.75, half: 3, lip: 12.4 },
  { x: 9.75, half: 3, lip: 12.4 },
];
/** Contrafortes entre as bocas, com a régua do nível do rio */
const PIER = { x: 6.05, half: 0.62, foot: 4.2, head: 1, h: 16.6 };
/** Vigas baixas sobre quem olha, de onde a chuva pinga */
const BEAMS = [
  { z: 3.4, y: 10.2, d: 2 },
  { z: -9.5, y: 13.2, d: 2.2 },
];

/** Os dois rios que saem da bacia e se cruzam no meio da sala */
const RIVER = 1.55;
const course = (z: number, s: number): number => s * (0.72 * (z + 4) + 0.9 * Math.sin(z * 0.45));
/** O terceiro atravessa a sala de lado a lado, logo à frente de quem chega */
const FORD = { z: 5.6, half: 1.15 };
const ford = (x: number): number => FORD.z + 0.5 * Math.sin(x * 0.4);

function wetAt(x: number, z: number): boolean {
  if (z < BASIN || Math.abs(z - ford(x)) < FORD.half) return true;
  return Math.abs(x - course(z, 1)) < RIVER || Math.abs(x - course(z, -1)) < RIVER;
}
const cell = (v: number): number => Math.floor(v / SLAB);
/** A mesma pergunta, já em lajes inteiras */
const wet = (x: number, z: number): boolean => wetAt((cell(x) + 0.5) * SLAB, (cell(z) + 0.5) * SLAB);

/** Lajes molhadas, na contraluz das cataratas. */
function floorLight(x: number, z: number): number {
  if (wet(x, z)) return 0;
  const jx = x / SLAB - cell(x);
  const jz = z / SLAB - cell(z);
  if (jx < 0.05 || jz < 0.05) return 0;
  const tone = hash2(cell(x) + 40, cell(z) + 90);
  return (0.12 + 0.75 * tone * tone) * mix(1.1, 0.45, smoothstep(BASIN, 14, z)) * (0.4 + 0.6 * noise2(x * 1.9, z * 1.9)) + 0.03;
}

export function buildAlerta(seed = 2024): Room {
  const rnd = mulberry32(seed);
  const b = new Builder(rnd, 300_000);
  const flow = new Flow(rnd, 180_000);
  const boxes: OccluderBox[] = [];
  const kit = makeKit(b, boxes);
  const { span, box, put, dust, ridge, quad, crumble } = kit;
  const { x: X, near, far, h: H } = ROOM;

  /* Texto ---------------------------------------------------------------------- */
  const texts = [stoneText(stoneFaces[0], alertaLeft, 'CHUVA', 91), stoneText(stoneFaces[1], alertaRight, 'SEGURANÇA', 92)];
  texts.forEach(put);
  const keep = b.count;
  texts.forEach(dust);
  b.part('texto');

  /* Barragem: o fundo, com as bocas, e os contrafortes ---------------------------- */
  box(-X - 2, X + 2, -1, H + 1, far - 2, far);
  box(-X - 2, X + 2, H, H + 2, far - 2, near);
  /** Claridade que as cataratas jogam no concreto em volta */
  const spill = (x: number, y: number): number => {
    let l = 0.14;
    for (const f of FALLS) l += 1.25 * Math.exp(-Math.max(0, Math.abs(x - f.x) - f.half) / 1.4) * smoothstep(f.lip + 3.5, f.lip - 1, y);
    return Math.min(l, 1.6);
  };
  quad([-X, 0, far + 0.03], [X, 0, far + 0.03], [X, H, far + 0.03], [-X, H, far + 0.03], 60_000, 1.7, (u, v) => {
    const x = u - X;
    // Atrás da água não há o que ver; acima da boca, a comporta erguida.
    const f = FALLS.find((f) => Math.abs(x - f.x) < f.half);
    if (f && v < f.lip) return 0;
    if (f && v < f.lip + 2.6) return (0.5 + 0.8 * hash2(Math.floor(v / 0.65), 7)) * ((v - f.lip) % 0.65 < 0.1 ? 0 : 1) * 0.8;
    return 1.25 * spill(x, v) * block(u, v, 2.1, 1.6, 21);
  });
  for (const f of FALLS) {
    ridge([f.x - f.half, f.lip, far + 0.5], [f.x + f.half, f.lip, far + 0.5], 1500, 1.4, 1.4, 0.14);
    for (const s of [-1, 1]) ridge([f.x + s * f.half, 0, far + 0.1], [f.x + s * f.half, f.lip + 2.6, far + 0.1], 700, 1, 0.8, 0.3);
    crumble([f.x - f.half, f.lip + 2.7, far + 0.4], [f.x + f.half, f.lip + 2.7, far + 0.4], 14, 0.8, 0.5, 0.9);
  }
  for (const s of [-1, 1]) {
    const x0 = s * PIER.x - PIER.half;
    const x1 = s * PIER.x + PIER.half;
    const foot = far + PIER.foot;
    const head = far + PIER.head;
    boxes.push({ min: [x0, -1, far], max: [x1, PIER.h, foot], top: [x0, x1, far, head] });
    quad([x0, 0, foot + 0.04], [x1, 0, foot + 0.04], [x1, PIER.h, head + 0.04], [x0, PIER.h, head + 0.04], 9000, 1.6, (u, v) => {
      // Régua: um traço curto a cada meio metro, um comprido a cada dois.
      const tick = v % 0.5 < 0.14 && u > PIER.half * 2 - (v % 2 < 0.14 ? 1.1 : 0.45);
      return tick && v < 11 ? 1.5 : 0.75 * block(u + 3, v, 0.95, 1.5, 33 + s) * (1 - 0.5 * smoothstep(4, PIER.h, v));
    });
    for (const x of [x0, x1]) ridge([x, 0, foot], [x, PIER.h, head], 1100, 1.2, 0.6, 0.3);
    ridge([x0, PIER.h, head], [x1, PIER.h, head], 300, 0.9, 0.9);
  }
  b.part('barragem');

  /* Paredes de lado: blocos, com três linhas de cheia, uma por nível de alerta ------- */
  for (const s of [-1, 1]) {
    const x = s * (X - 0.03);
    box(Math.min(s * X, s * (X + 2)), Math.max(s * X, s * (X + 2)), -1, H + 1, far - 2, near);
    quad([x, 0, near], [x, 0, far], [x, H, far], [x, H, near], 62_000, 1.45, (u, v) => {
      const below = v < 5.4 ? 1.25 : 0.75;
      return 1.25 * below * block(u, v, 2.6, 1.8, 61 + s) * mix(0.5, 1.1, u / (near - far)) * (1 - 0.7 * smoothstep(3, H, v));
    });
    [1.8, 3.6, 5.4].forEach((y, i) => ridge([x, y, near], [x, y, far], 1500 + 500 * i, 0.5 + 0.25 * i, 0.7 + 0.3 * i, 0.06));
  }
  b.part('paredes');

  stoneBodies(b, boxes, kit, H);
  b.part('pedras');

  /* Vigas ------------------------------------------------------------------------------ */
  for (const m of BEAMS) {
    box(-X, X, m.y, H + 1, m.z - m.d, m.z);
    quad([-X, m.y, m.z + 0.03], [X, m.y, m.z + 0.03], [X, H, m.z + 0.03], [-X, H, m.z + 0.03], 13_000, 1.8, (u, v) => 1.1 * block(u, v, 2.2, 1.7, Math.round(m.y)) * (1 - 0.6 * (v / (H - m.y))));
    quad([-X, m.y - 0.03, m.z], [X, m.y - 0.03, m.z], [X, m.y - 0.03, m.z - m.d], [-X, m.y - 0.03, m.z - m.d], 7000, 1.6, (u, v) => (0.2 + 0.7 * (v / m.d)) * (0.2 + 0.8 * hash2(Math.floor(u / 1.6), 5)));
    ridge([-X, m.y, m.z], [X, m.y, m.z], 2400, 1.1, 1.1, 0.1);
    ridge([-X, m.y, m.z - m.d], [X, m.y, m.z - m.d], 1600, 1.1, 1.1);
    crumble([-X, m.y + 0.1, m.z - 0.3], [X, m.y + 0.1, m.z - 0.3], 34, 0.9, 1.3, 0.9);
  }
  b.part('vigas');

  /* Chão: lajes inteiras, e as margens acesas -------------------------------------------- */
  const ci = cell(X) + 1;
  for (let j = cell(BASIN); j <= cell(near); j++) {
    let from: number | null = null;
    for (let i = -ci; i <= ci; i++) {
      const dry = i < ci && !wet((i + 0.5) * SLAB, (j + 0.5) * SLAB);
      if (dry && from === null) from = i;
      if (!dry && from !== null) {
        // Rente à água dos dois lados do espelho, para o reflexo da laje não aparecer em cima dela.
        box(from * SLAB, i * SLAB, WATER * 2 + 0.02, -0.02, j * SLAB, (j + 1) * SLAB);
        from = null;
      }
    }
    for (let i = -ci; i < ci; i++) {
      const [x0, z0] = [i * SLAB, j * SLAB];
      if (wet(x0 + 0.5, z0 + 0.5)) continue;
      const l = 0.95 * mix(1.15, 0.55, smoothstep(BASIN, 14, z0));
      if (wet(x0 + 0.5, z0 + 1.5 * SLAB)) ridge([x0, -0.03, z0 + SLAB], [x0 + SLAB, -0.03, z0 + SLAB], 60, l, l, 0.07);
      if (wet(x0 + 0.5, z0 - 0.5 * SLAB)) ridge([x0, -0.03, z0], [x0 + SLAB, -0.03, z0], 40, l * 0.7, l * 0.7, 0.05);
      if (wet(x0 + 1.5 * SLAB, z0 + 0.5)) ridge([x0 + SLAB, -0.03, z0], [x0 + SLAB, -0.03, z0 + SLAB], 60, l, l, 0.05);
      if (wet(x0 - 0.5 * SLAB, z0 + 0.5)) ridge([x0, -0.03, z0], [x0, -0.03, z0 + SLAB], 60, l, l, 0.05);
    }
  }
  b.scatter(X * 2 * (near - BASIN), 60, () => {
    const x = span(-X, X);
    const z = span(BASIN, near);
    return [x, 0, z, floorLight(x, z)];
  }, 1.05);
  for (const v of views.filter((v) => v.space === 'alerta')) {
    b.scatter(1, 14_000, () => {
      const r = 1 + 10 * Math.pow(rnd(), 0.8);
      const a = rnd() * Math.PI * 2;
      const x = v.pos[0] + Math.cos(a) * r;
      const z = v.pos[2] + Math.sin(a) * r;
      return [x, 0, z, Math.abs(x) > X ? 0 : floorLight(x, z)];
    }, 0.7);
  }
  b.part('chão');

  /* Cataratas: letras inteiras caindo em colunas, no meio de fios de água ------------------- */
  // No celular um terço das colunas de letras fica inteiro; o resto se desfaz.
  let letter = 0;
  const columns = FALLS.flatMap((f) => {
    const xs: { f: (typeof FALLS)[number]; x: number }[] = [];
    for (let x = f.x - f.half + 0.2; x < f.x + f.half - 0.15; x += span(0.3, 0.44)) xs.push({ f, x });
    return xs;
  });
  const spell = ({ f, x }: (typeof columns)[number]): void => {
    const drop = f.lip - WATER;
    const size = span(0.24, 0.36);
    const step = (size / 0.6) * 1.12;
    const n = Math.floor(drop / step);
    const speed = span(0.13, 0.26);
    const first = rnd();
    const power = span(1.1, 2.6);
    for (let k = 0; k < n; k++) {
      const char = alertaStream[letter++ % alertaStream.length];
      if (rnd() < 0.3) continue;
      const z = far + span(1, 1.25);
      for (const m of inscribe([{ text: char }], 1, size, '', letter)) {
        flow.add(x - size / 2 + m.x, f.lip - m.y + m.up, z, m.w, m.h, power * m.light, [0, -drop, 1.3], speed, first + k / n, 'fall');
      }
    }
  };
  columns.filter((_, i) => i % 3 === 0).forEach(spell);
  flow.keep();
  columns.filter((_, i) => i % 3 !== 0).forEach(spell);
  for (const m of BEAMS) {
    // Goteira na beirada das vigas.
    for (let k = 0; k < 260; k++) flow.add(span(-X, X), m.y, m.z - span(0, 0.2), 0.02, span(0.1, 0.3), span(0.4, 1), [0, -m.y, 0], span(0.5, 0.75), rnd(), 'fall');
  }
  for (const [i, f] of FALLS.entries()) {
    const drop = f.lip - WATER;
    for (let k = 0; k < f.half * 3400; k++) {
      const x = f.x + span(-f.half, f.half);
      const strand = hash2(Math.floor(x / 0.11) + 400, i);
      const l = 0.22 + 1.9 * strand ** 3;
      flow.add(x, f.lip, far + span(0.4, 0.95), span(0.018, 0.045), span(0.2, 1.1), l * span(0.6, 1.2), [span(-0.1, 0.1), -drop, 1.4], span(0.34, 0.6), rnd(), 'fall');
    }
    // Névoa onde a água bate.
    for (let k = 0; k < f.half * 1300; k++) {
      flow.add(f.x + span(-f.half - 0.4, f.half + 0.4), WATER, far + span(1.2, 4), span(0.02, 0.05), span(0.05, 0.22), span(0.6, 1.9), [span(-0.8, 0.8), 0.5 + 4.2 * rnd() ** 2.4, span(0.2, 1.8)], span(0.25, 0.6), rnd(), 'run');
    }
  }

  /* Rios: riscos de luz em raias, cada um andando um trecho do curso ----------------------- */
  const streak = (x: number, z: number, lane: number, path: [number, number, number], speed: number): void => {
    const l = (0.14 + 1.05 * hash2(Math.floor(lane / 0.13) + 700, 3) ** 2.4) * mix(1.7, 0.8, smoothstep(-6, 6, z));
    flow.add(x, WATER, z, span(0.05, 0.17), span(0.012, 0.03), l * span(0.6, 1.2), path, speed, rnd(), 'run');
  };
  for (const s of [-1, 1]) {
    for (let k = 0; k < 9500; k++) {
      const z = span(BASIN - 2, 13);
      const off = span(-RIVER - 0.5, RIVER + 0.5);
      const len = span(1.6, 3.2);
      streak(course(z, s) + off, z, off + s * 9, [course(z + len, s) - course(z, s), 0, len], span(0.45, 0.8));
    }
  }
  for (let k = 0; k < 9000; k++) {
    const x = span(-X, X);
    const off = span(-FORD.half - 0.5, FORD.half + 0.5);
    const len = span(1.8, 3.4);
    streak(x, ford(x) + off, off + 30, [len, 0, ford(x + len) - ford(x)], span(0.45, 0.8));
  }
  for (let k = 0; k < 7000; k++) {
    const x = span(-X, X);
    const z = span(far + 1, BASIN + 0.6);
    streak(x, z, x, [span(-0.5, 0.5), 0, span(1, 2.2)], span(0.3, 0.6));
  }

  /* Chuva, e o respingo dela nas lajes -------------------------------------------------------- */
  for (let k = 0; k < 8500; k++) {
    const x = span(-X, X);
    const z = span(far + 2, near - 1);
    if (z > STONE.z && Math.abs(x) > 2.5 && rnd() < 0.6) continue;
    flow.add(x, H - 0.5, z, 0.008, span(0.2, 0.62), span(0.2, 0.62), [-0.7, -H + 0.5, 0], span(0.55, 0.8), rnd(), 'run');
  }
  for (let k = 0; k < 6000; k++) {
    const x = span(-X, X);
    const z = span(BASIN, 16);
    if (!wet(x, z)) flow.add(x, 0, z, 0.014, span(0.02, 0.06), span(0.35, 0.95), [span(-0.1, 0.1), span(0.08, 0.3), 0], span(1, 2), rnd(), 'run');
  }

  /* Gotas nas pedras: descem, param, descem, com um rastro atrás -------------------------------- */
  stoneFaces.forEach((face, i) => {
    const inner = -Math.sign(face.x);
    const lastLine = STONE.top - Math.max(...texts[i].marks.map((m) => m.y));
    for (let k = 0; k < 340; k++) {
      const side = k % 4 === 0;
      const u = span(-STONE.w / 2, STONE.w / 2);
      const at = side ? onFace(face, inner * (STONE.w / 2 + 0.05), span(-STONE.d / 2, STONE.d / 2)) : onFace(face, u, STONE.d / 2 + 0.03);
      // Sobre as letras a gota é um fio fraco, atrás delas: o texto vem primeiro.
      // Um terço brota embaixo da última linha, e ali corre inteira.
      const below = k % 3 === 0;
      const quiet = !side && !below && Math.abs(u) < STONE.text / 2 + 0.1 ? 0.45 : 1;
      const top = below && !side ? lastLine - span(0.3, 0.9) : span(6, 14);
      const speed = span(0.035, 0.085);
      const phase = rnd();
      const size = span(0.7, 1.3);
      const path: [number, number, number] = [0, -top, 0];
      flow.add(at[0], top, at[1], 0.06 * size * (0.4 + 0.6 * quiet), 0.13 * size, 1.25 * quiet, path, speed, phase, 'drop');
      const tail = 4 + Math.floor(rnd() * 8);
      for (let t = 0; t < tail; t++) flow.add(at[0], top + 0.14 * size + t * 0.15, at[1], 0.017, 0.15, 0.6 * quiet * (1 - t / tail), path, speed, phase, 'drop');
    }
    // Pingos que se soltam da beirada quebrada, no alto.
    for (let k = 0; k < 60; k++) {
      const [x, z] = onFace(face, span(-STONE.w / 2, STONE.w / 2), STONE.d / 2 + 0.3);
      flow.add(x, 11.5 + i * 0.3, z, 0.022, span(0.12, 0.3), span(0.5, 1), [0, -11.5, 0], span(0.4, 0.7), rnd(), 'fall');
    }
  });

  return b.finish(keep, { water: WATER, fog: 0.0105, boxes, tubes: [], flow: flow.finish() });
}
