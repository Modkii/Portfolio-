/**
 * Sala da Lupa: uma comunidade no chão, vista do alto de uma laje. O córrego
 * preto passa no meio e devolve o reflexo dela; dos dois lados e no fundo sobem
 * os morros, com casa sobre casa. Uma escadaria sobe o do fundo, no eixo de quem
 * olha. Por cima, vigas de concreto. Entra-se em z = 18.
 *
 * As colunas de luz são os relatos do app: marcam no mapa onde é urgente.
 */
import { Builder, Flow, onFace, type Face, type OccluderBox, type Room } from './builder';
import { block, makeKit } from './kit';
import { hash2, mix, mulberry32, noise2, smoothstep } from './noise';
import { STONE, stoneBodies, stoneFaces, stoneText } from './stones';
import { lupaLeft, lupaRight } from './texts';

const ROOM = { x: 16, near: 20, far: -22, h: 20 };
const WATER = -2.1;
/** Laje onde se está, e o córrego lá embaixo */
const DECK = { x: 2.3, z: 7.8 };
const CREEK = { half: 1.5, end: -3.4 };
const STAIR = { half: 0.95, end: -19.4 };
/** Altura de um andar */
const STOREY = 1.5;
/** Distância entre uma casa e a vizinha: menor que a casa, elas se encostam */
const PITCH = 2.35;
/** De onde se olha: no PC, e com o celular em pé */
const EYES = [11.5, 8.7];
const EYE = { y: 1.6, z: EYES[0] };
const BEAMS = [
  { z: 3.4, y: 11.4, d: 2 },
  { z: -9, y: 15.6, d: 2.4 },
];

/** O morro: baixo no meio, subindo para os lados e para o fundo. */
function ground(x: number, z: number): number {
  const ax = Math.abs(x);
  const side = 1.9 * smoothstep(1.4, 5, ax) + 13 * smoothstep(7.6, 14.5, ax);
  // O do fundo é um cume só, mais alto no meio.
  const back = 15.5 * smoothstep(-2.5, -20, z) * (1 - 0.4 * smoothstep(1.5, 11, ax));
  return WATER + 0.25 + Math.max(side, back) + 0.3 * Math.min(side, back);
}

/** Casa em cima de uma pedra, da laje, do córrego ou da escadaria não entra. */
function free(x: number, z: number): boolean {
  const ax = Math.abs(x);
  if (z > DECK.z - 1.4 && ax < DECK.x + 1.3) return false;
  if (ax < (z > CREEK.end ? CREEK.half + 1.25 : STAIR.half + 0.8)) return false;
  return stoneFaces.every((f) => {
    const dx = x - f.x;
    const dz = z - f.z;
    const u = Math.cos(f.yaw) * dx - Math.sin(f.yaw) * dz;
    const v = Math.sin(f.yaw) * dx + Math.cos(f.yaw) * dz;
    return Math.abs(u) > STONE.w / 2 + 1 || Math.abs(v) > STONE.d / 2 + 1;
  });
}

/** Até onde uma casa pode subir sem tapar o texto da pedra atrás dela. `lastLines` traz o fim do texto em cada uma. */
function ceiling(x: number, z: number, lastLines: number[]): number {
  let top = Infinity;
  for (const [i, f] of stoneFaces.entries()) {
    if (f.x * x < 0) continue;
    const lastLine = lastLines[i];
    const corners = [-1, 1].map((k) => onFace(f, (k * STONE.w) / 2, STONE.d / 2));
    const [mx, mz] = onFace(f, 0, STONE.d / 2);
    for (const eye of EYES) {
      const dist = Math.hypot(x, eye - z);
      const full = Math.hypot(mx, eye - mz);
      if (z > eye - 0.5 || dist > full) continue;
      const a = Math.atan2(Math.abs(x), eye - z);
      const edges = corners.map(([cx, cz]) => Math.atan2(Math.abs(cx), eye - cz));
      const slack = 1.3 / dist;
      if (a > Math.min(...edges) - slack && a < Math.max(...edges) + slack) top = Math.min(top, EYE.y + ((lastLine - 0.3 - EYE.y) * Math.max(1, dist - 1)) / full);
    }
  }
  return top;
}

export function buildLupa(seed = 2023): Room {
  const rnd = mulberry32(seed);
  const b = new Builder(rnd, 560_000);
  const flow = new Flow(rnd, 40_000);
  const boxes: OccluderBox[] = [];
  const kit = makeKit(b, boxes);
  const { span, box, put, dust, ridge, quad, crumble, rain } = kit;
  const { x: X, near, far, h: H } = ROOM;

  /* Texto ---------------------------------------------------------------------- */
  const texts = [stoneText(stoneFaces[0], lupaLeft, 'COMUNIDADE', 101), stoneText(stoneFaces[1], lupaRight, 'URGENTE', 102)];
  texts.forEach(put);
  b.part('texto');

  /* Casas ------------------------------------------------------------------------------ */
  type Bar = Parameters<typeof b.add>;
  /** Janelas acesas e beiradas de laje, e o resto das casas */
  const loud: Bar[] = [];
  const soft: Bar[] = [];
  const lipLine = (p: [number, number, number], q: [number, number, number], n: number, light: number, size: number): void => {
    for (let k = 0; k < n; k++) {
      const t = rnd();
      loud.push([mix(p[0], q[0], t), mix(p[1], q[1], t), mix(p[2], q[2], t), 0.028 * size, span(0.03, 0.07) * size, light * span(0.6, 1.05)]);
    }
  };
  /**
   * Uma parede: tijolo em fiadas, pilares e lajes à mostra, porta embaixo e
   * janelas com grade, acesas ou no escuro. `k` é o tamanho da casa.
   */
  const wall = (f: Face, out: number, w: number, y0: number, floors: number, q: number, tone: number, salt: number, away: number, k: number): void => {
    const S = STOREY * k;
    const y1 = y0 + floors * S;
    const bays = Math.max(1, Math.round(w / (1.15 * k)));
    const size = 0.62 + 0.75 * away;
    const lay = (list: Bar[], u: number, y: number, wide: number, tall: number, l: number, pulse = 0): void => {
      const [x, z] = onFace(f, u, out);
      list.push([x, y, z, wide, tall, l, 0, 0, pulse]);
    };
    const holes: { u: number; y: number; hw: number; hh: number }[] = [];
    for (let floor = 0; floor < floors; floor++) {
      for (let bay = 0; bay < bays; bay++) {
        const id = hash2(bay + salt * 3, floor + salt);
        const door = floor === 0 && bay === salt % bays;
        if (id < 0.16 && !door) continue;
        const u = ((bay + 0.5) / bays - 0.5) * w + (id - 0.5) * 0.16 * k;
        const hw = (door ? 0.2 : 0.19 + 0.1 * hash2(salt, bay + floor * 5)) * k;
        const hh = (door ? 0.5 : 0.27) * k;
        const y = y0 + floor * S + (door ? hh : 0.88 * k);
        holes.push({ u, y, hw, hh });
        // Moldura.
        for (let i = 0; i < 26 * q; i++) {
          const t = span(-1, 1);
          const e = rnd() < 0.5 ? -1 : 1;
          if (rnd() < 0.5) lay(soft, u + t * hw, y + e * hh, 0.034 * size, 0.03 * size, tone + 0.55);
          else lay(soft, u + e * hw, y + t * hh, 0.022 * size, 0.09 * size, tone + 0.5);
        }
        if (id < 0.46) continue;
        // Luz de dentro, cortada pela grade.
        const power = (door ? 1.1 : 1.5 + 1.3 * hash2(salt + 7, floor * 9 + bay)) * (1 + 0.6 * away);
        const n = Math.ceil(hw * hh * 1900 * q * (1 - 0.55 * away));
        for (let i = 0; i < n; i++) {
          const a = span(-0.86, 0.86);
          const bar = (a + 1) * 3.5;
          if (away < 0.45 && Math.abs(bar - Math.round(bar)) < 0.13) continue;
          lay(i % 2 ? loud : soft, u + a * hw, y + span(-0.9, 0.72) * hh, 0.036 * size, 0.075 * size, power * span(0.8, 1.1), id > 0.93 ? 1 : 0);
        }
      }
    }
    // Pilares nas quinas e a laje de cada andar.
    for (const e of [-1, 1]) for (let i = 0; i < 26 * floors * k * q; i++) lay(soft, e * (w / 2 - span(0, 0.09) * k), span(y0, y1), 0.03 * size, 0.09 * size, tone + span(0.25, 0.7));
    for (let floor = 1; floor < floors; floor++) for (let i = 0; i < 44 * w * q; i++) lay(soft, span(-w / 2, w / 2), y0 + floor * S + span(0, 0.09) * k, 0.032 * size, 0.045 * size, tone + span(0.25, 0.7));
    // Tijolo: fiadas desencontradas, sem furo de luz; aqui e ali falta o reboco.
    for (let i = 0; i < 230 * w * (y1 - y0) * q * (1 - 0.5 * away); i++) {
      const u = span(-w / 2, w / 2);
      const row = Math.floor(span(y0, y1) / 0.085);
      const y = row * 0.085;
      if (holes.some((o) => Math.abs(u - o.u) < o.hw && Math.abs(y - o.y) < o.hh)) continue;
      const brick = hash2(Math.floor(u / 0.21 + 0.5 * (row & 1)), row + salt);
      const patch = noise2(u * 1.1 + salt * 3.3, y * 1.1) < 0.42 ? 0.45 : 1;
      const l = tone * patch * (0.55 + 0.6 * brick);
      if (rnd() < 0.06 + 1.7 * l) lay(soft, u, y, 0.034 * size, 0.05 * size, l * span(0.8, 1.1));
    }
  };
  /** Laje das casas já erguidas, para os relatos e os fios se prenderem */
  const lastLines = texts.map((t) => STONE.top - Math.max(...t.marks.map((m) => m.y)));
  const roofs: { x: number; y: number; z: number }[] = [];
  const house = (x: number, z: number, k: number): void => {
    const salt = roofs.length + 5;
    const f: Face = { x, z, yaw: span(-0.16, 0.16) };
    const w = span(1.7, 2.7) * k;
    const d = span(1.6, 2.4) * k;
    const y0 = ground(x, z) - 0.1;
    let floors = 1 + Math.floor(3.4 * rnd() ** 1.25);
    // Diante das pedras as casas ficam mais baixas, para não taparem o texto.
    const most = ceiling(x, z, lastLines);
    while (floors > 0 && y0 + floors * STOREY * k > most) floors--;
    if (!floors) return;
    const top = y0 + floors * STOREY * k;
    boxes.push({ min: [x - w / 2, WATER, z - d / 2], max: [x + w / 2, top, z + d / 2], yaw: f.yaw });
    roofs.push({ x, y: top, z });

    const dist = Math.hypot(x, EYE.z - z);
    const q = Math.min(2.1, Math.max(0.6, 11 / dist));
    /** 0 perto, 1 no alto dos morros: longe, a luz sobe para vencer a névoa */
    const away = smoothstep(8, 30, dist);
    const tone = 0.23 + 0.55 * rnd() ** 1.2 + 0.1 * away;
    const s = -Math.sign(x);
    wall(f, d / 2 + 0.02, w, y0, floors, q, tone, salt, away, k);
    // Lado virado para o meio do vale.
    const flank: Face = { x: onFace(f, (s * w) / 2, 0)[0], z: onFace(f, (s * w) / 2, 0)[1], yaw: f.yaw + (s * Math.PI) / 2 };
    wall(flank, 0.02, d, y0, floors, q * 0.75, tone * 0.5, salt + 900, away, k);

    // Laje: a beirada acesa, e o piso quando se vê por cima.
    const c = [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([i, j]): [number, number, number] => {
      const [px, pz] = onFace(f, (i * w) / 2, (j * d) / 2);
      return [px, top, pz];
    });
    const lip = span(1, 1.6) * (1 + 0.6 * away);
    const thick = 1.15 + 0.4 * away;
    lipLine(c[0], c[1], 60 * w * q, lip, thick);
    ridge(s > 0 ? c[1] : c[0], s > 0 ? c[2] : c[3], 34 * d * q, lip * 0.75, thick);
    if (top < EYE.y) {
      ridge(c[2], c[3], 30 * w * q, lip * 0.6, 0.8);
      ridge(s > 0 ? c[0] : c[1], s > 0 ? c[3] : c[2], 26 * d * q, lip * 0.6, 0.8);
      for (let i = 0; i < 60 * w * d * q; i++) {
        const [px, pz] = onFace(f, span(-w / 2, w / 2), span(-d / 2, d / 2));
        b.add(px, top, pz, 0.026, span(0.02, 0.05), tone * span(0.2, 0.9));
      }
    }
    // Em cima: caixa d'água, ferro de espera ou antena.
    // O que é fino e alto não sobe na frente das letras.
    const extra = top + 1.9 * k > most ? 0.3 * rnd() : rnd();
    if (extra < 0.3 && top + 0.7 * k < most) {
      const [px, pz] = onFace(f, span(-w / 4, w / 4), -d / 5);
      const r = 0.36 * k;
      box(px - r, px + r, top, top + 0.62 * k, pz - r, pz + r);
      for (let i = 0; i < 130 * q; i++) b.add(px + span(-r, r), top + span(0.02, 0.6) * k, pz + r + 0.02, 0.03, span(0.04, 0.09), span(0.3, 0.8));
      ridge([px - r, top + 0.62 * k, pz + r], [px + r, top + 0.62 * k, pz + r], 22 * q, 1.2, 1.2, 0.05);
    } else if (extra >= 0.3 && extra < 0.62) {
      for (const p of c) for (let i = 0; i < 3; i++) b.add(p[0] * 0.98 + x * 0.02 + span(-0.06, 0.06), top, p[2] * 0.98 + z * 0.02, 0.014, span(0.4, 0.85) * k, 0.9);
    } else if (extra >= 0.62 && extra < 0.75) {
      const h = span(1, 1.9) * k;
      b.add(x, top, z, 0.016, h, 0.9);
      for (let i = 0; i < 4; i++) b.add(x + span(-0.22, 0.22), top + h * (0.7 + 0.08 * i), z, 0.12, 0.014, 0.8);
    }
  };
  // Grandes perto de quem olha, miúdas e apertadas morro acima.
  for (let z = 14, k = 0.88; z > far + 1; z -= PITCH * 0.9 * k) {
    k = mix(0.88, 0.54, smoothstep(2, -7, z));
    for (let x = PITCH * 0.5; x < X; x += PITCH * k) {
      for (const s of [-1, 1]) {
        const px = s * (x + span(-0.35, 0.35) * k);
        const pz = z + span(-0.35, 0.35) * k;
        if (free(px, pz)) house(px, pz, k);
      }
    }
  }
  // Duas em cada cinco janelas e beiradas aparecem sempre; o celular corta só o resto.
  loud.filter((_, i) => i % 5 < 2).forEach((bar) => b.add(...bar));
  const keep = b.count;
  loud.filter((_, i) => i % 5 >= 2).forEach((bar) => b.add(...bar));
  soft.forEach((bar) => b.add(...bar));
  texts.forEach(dust);
  b.part('casas');

  /* Terreno: degraus de terra batida, quase no escuro ------------------------------ */
  const T = 1.4;
  for (let z = far; z < near; z += T) {
    for (let x = -X; x < X; x += T) {
      const cx = x + T / 2;
      const cz = z + T / 2;
      if (Math.abs(cx) < CREEK.half && cz > CREEK.end) continue;
      // Tudo nasce na linha da água: mais fundo, o espelho do bloco subiria na frente da sala.
      box(x, x + T, WATER, ground(cx, cz + T / 2) - 0.12, z, z + T);
    }
  }
  b.scatter(X * 2 * (near - far), 14, () => {
    const x = span(-X, X);
    const z = span(far, near);
    const l = Math.abs(x) < CREEK.half && z > CREEK.end ? 0 : 0.2 * noise2(x * 0.8, z * 0.8);
    return [x, ground(x, z), z, l];
  });
  // Muro do córrego.
  for (const s of [-1, 1]) {
    const x = s * CREEK.half;
    const top = WATER + 0.4;
    ridge([x, top, near], [x, top, CREEK.end], 2200, 0.8, 1.2, 0.06);
    quad([x, WATER, near], [x, WATER, CREEK.end], [x, top, CREEK.end], [x, top, near], 2600, 1, (u, v) => 0.5 * block(u, v, 1.1, 0.4, 7 + s));
  }
  b.part('terreno');

  /* Escadaria: do córrego ao alto do morro do fundo ---------------------------------------- */
  for (let z = CREEK.end; z > STAIR.end; z -= 0.32) {
    const y = ground(0, z - 0.32);
    const l = mix(1.5, 2, (CREEK.end - z) / 16);
    box(-STAIR.half, STAIR.half, WATER, y, z - 0.32, z);
    ridge([-STAIR.half, y, z], [STAIR.half, y, z], 90, l, l, 0.08);
    for (const s of [-1, 1]) if (rnd() < 0.75) b.add(s * (STAIR.half + 0.06), y, z, 0.022, 0.75, 0.5 * l);
  }
  for (let z = CREEK.end - 1.2; z > STAIR.end; z -= 2.1) {
    for (const s of [-1, 1]) {
      const [x, y] = [s * (STAIR.half + 0.22), ground(0, z)];
      for (let v = 0; v < 1.7; v += 0.16) b.add(x, y + v, z, 0.045, 0.13, 0.6);
      for (let k = 0; k < 22; k++) b.add(x + span(-0.11, 0.11), y + 1.7 + span(0, 0.14), z, 0.05, 0.08, 2.6);
    }
  }
  b.part('escadaria');

  /* Postes e fios, de uma margem à outra ------------------------------------------------------ */
  const wire = (p: [number, number, number], q: [number, number, number], sag: number): void => {
    const n = Math.round(26 * Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]));
    for (let k = 0; k < n; k++) {
      const t = k / n;
      b.add(mix(p[0], q[0], t), mix(p[1], q[1], t) - sag * 4 * t * (1 - t), mix(p[2], q[2], t), 0.036, 0.016, 0.75, 0, 0, 1);
    }
  };
  const posts: [number, number, number][] = [];
  for (let i = 0; i < 5; i++) {
    for (const s of [-1, 1]) {
      const p: [number, number, number] = [s * (CREEK.half + 0.35), WATER + 3.7 + 0.3 * hash2(i, s), 6 - i * 2.3];
      posts.push(p);
      for (let y = WATER + 0.3; y < p[1]; y += 0.16) b.add(p[0], y, p[2], 0.07, 0.15, 0.8);
      ridge([p[0] - 0.3, p[1] - 0.15, p[2]], [p[0] + 0.3, p[1] - 0.15, p[2]], 20, 0.9, 0.9, 0.04);
      // Lâmpada, e a poça de luz embaixo.
      for (let k = 0; k < 26; k++) b.add(p[0] - s * 0.35 + span(-0.07, 0.07), p[1] - 0.05 + span(-0.03, 0.03), p[2], 0.04, 0.07, 1.8);
    }
  }
  posts.forEach((p, i) => {
    if (posts[i + 2]) for (const dy of [0, -0.16]) wire([p[0], p[1] + dy, p[2]], [posts[i + 2][0], posts[i + 2][1] + dy, posts[i + 2][2]], 0.28);
    if (i % 2 === 0) wire(p, posts[i + 1], 0.35);
    // Gatos: do poste para as lajes vizinhas.
    roofs
      .filter((r) => r.x * p[0] > 0 && Math.hypot(r.x - p[0], r.z - p[2]) < 4.6 && r.y < p[1] + 0.6)
      .slice(0, 5)
      .forEach((r) => wire(p, [r.x, r.y + 0.15, r.z], 0.2));
  });
  b.part('fios');

  /* Relatos: colunas de luz sobre as casas onde é urgente ---------------------------------------- */
  const spots: [number, number][] = [[-3.4, -8], [3.4, -8], [-12, 3], [12, 3], [-4.6, -14], [4.6, -14]];
  for (const [sx, sz] of spots) {
    const r = roofs.reduce((a, c) => (Math.hypot(c.x - sx, c.z - sz) < Math.hypot(a.x - sx, a.z - sz) ? c : a));
    const tall = 5;
    rain(r.x, r.z, 0.42, 0.1, r.y + 0.1, r.y + tall, 200, 2.2);
    // Mira em volta da laje, como o alfinete no mapa.
    for (let k = 0; k < 90; k++) {
      const a = (k / 90) * Math.PI * 2;
      if (Math.floor(a / (Math.PI / 4)) % 2) continue;
      b.add(r.x + 1.5 * Math.cos(a), r.y + 0.12, r.z + 1.5 * Math.sin(a), 0.035, 0.05, 1.7, 0, 0, 1);
    }
    for (let k = 0; k < 40; k++) flow.add(r.x + span(-0.1, 0.1), r.y + 0.1, r.z, 0.03, span(0.08, 0.3), 1.6, [0, tall, 0], span(0.25, 0.5), rnd(), 'run');
  }
  b.part('relatos');

  stoneBodies(b, boxes, kit, H);
  b.part('pedras');

  /* Concreto em volta: paredes, teto e vigas -------------------------------------------------------- */
  box(-X - 2, -X, WATER, H + 1, far - 2, near);
  box(X, X + 2, WATER, H + 1, far - 2, near);
  box(-X - 2, X + 2, WATER, H + 1, far - 2, far);
  box(-X - 2, X + 2, H, H + 2, far - 2, near);
  quad([-X, 6, far + 0.03], [X, 6, far + 0.03], [X, H, far + 0.03], [-X, H, far + 0.03], 34_000, 1.9, (u, v) => 0.6 * block(u, v, 2.8, 2, 41) * mix(1, 0.4, Math.abs(u - X) / X));
  for (const s of [-1, 1]) quad([s * (X - 0.03), 4, near], [s * (X - 0.03), 4, far], [s * (X - 0.03), H, far], [s * (X - 0.03), H, near], 30_000, 1.7, (u, v) => 0.9 * block(u, v, 2.8, 2, 51 + s));
  for (const m of BEAMS) {
    box(-X, X, m.y, H + 1, m.z - m.d, m.z);
    quad([-X, m.y, m.z + 0.03], [X, m.y, m.z + 0.03], [X, H, m.z + 0.03], [-X, H, m.z + 0.03], 17_000, 1.8, (u, v) => 1.1 * block(u, v, 2.4, 1.8, Math.round(m.y)) * (1 - 0.5 * (v / (H - m.y))));
    ridge([-X, m.y, m.z], [X, m.y, m.z], 2600, 1.1, 1.1, 0.1);
    ridge([-X, m.y, m.z - m.d], [X, m.y, m.z - m.d], 1600, 1, 1);
    crumble([-X, m.y + 0.1, m.z - 0.3], [X, m.y + 0.1, m.z - 0.3], 36, 0.9, 1.2, 0.9);
  }
  b.part('concreto');

  /* Laje de quem olha ---------------------------------------------------------------------------------- */
  box(-DECK.x, DECK.x, -0.7, 0, DECK.z, near);
  quad([-DECK.x, -0.7, DECK.z - 0.02], [DECK.x, -0.7, DECK.z - 0.02], [DECK.x, 0, DECK.z - 0.02], [-DECK.x, 0, DECK.z - 0.02], 1200, 1, () => 0.3);
  ridge([-DECK.x, 0, DECK.z], [DECK.x, 0, DECK.z], 1100, 1.2, 1.2, 0.07);
  for (const s of [-1, 1]) ridge([s * DECK.x, 0, DECK.z], [s * DECK.x, 0, near], 1300, 1.1, 0.5, 0.06);
  b.scatter(DECK.x * 2 * 11, 420, () => {
    const x = span(-DECK.x, DECK.x);
    const z = span(DECK.z, near - 1);
    const seam = Math.abs(x / 1.7 - Math.round(x / 1.7)) < 0.03 || Math.abs(z / 1.7 - Math.round(z / 1.7)) < 0.03;
    return [x, 0, z, seam ? 0 : 0.34 * hash2(Math.floor(x / 1.7) + 9, Math.floor(z / 1.7) + 9) * (0.4 + 0.6 * noise2(x * 2, z * 2)) + 0.04];
  }, 0.6);
  b.part('laje');

  /* O que se move: o córrego, e gente e motos nos becos e na escadaria ------------------------------------ */
  for (let k = 0; k < 2600; k++) {
    const x = span(-CREEK.half, CREEK.half);
    const lane = hash2(Math.floor(x / 0.12) + 60, 2) ** 2.5;
    flow.add(x, WATER, span(CREEK.end, near - 4), span(0.05, 0.12), 0.014, (0.05 + 0.6 * lane) * span(0.6, 1.1), [0, 0, span(0.8, 1.8)], span(0.12, 0.3), rnd(), 'run');
  }
  const walker = (x: number, z: number, dx: number, dz: number, light: number): void => {
    const y = ground(x, z) + 0.25;
    flow.add(x, y, z, 0.05, 0.12, light, [dx, ground(x + dx, z + dz) + 0.25 - y, dz], span(0.05, 0.14), rnd(), 'run');
  };
  for (let k = 0; k < 90; k++) walker(span(-0.8, 0.8), span(-17, CREEK.end - 2), 0, rnd() < 0.5 ? 2 : -2, span(1, 1.9));
  for (let k = 0; k < 420; k++) {
    // Becos: entre uma fileira de casas e a outra.
    const row = 14 - PITCH * 0.9 * (Math.floor(rnd() * 15) + 0.5);
    const x = span(CREEK.half + 1, X - 3) * (rnd() < 0.5 ? -1 : 1);
    walker(x, row, span(1.2, 2.6) * (rnd() < 0.5 ? -1 : 1), 0, span(0.9, 1.9));
  }

  return b.finish(keep, { water: WATER, fog: 0.0105, boxes, tubes: [], flow: flow.finish() });
}
