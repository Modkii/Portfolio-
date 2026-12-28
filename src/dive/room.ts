/**
 * Gera a sala por código: amostra superfícies (terreno, degraus, caixas,
 * cilindros) e devolve milhares de barrinhas verticais com a luz já calculada.
 * A densidade segue a luz: denso onde bate, ralo na sombra.
 *
 * Eixos em metros: x para a direita, y para cima, z negativo para o fundo.
 * O corredor vai de z = 16 a 2; o salão, de z = 2 a -40.
 */
import { views } from './views';
import { inscribe, type Mark } from './inscription';
import { ABOUT_COLS, aboutLeft, aboutRight, CONTACT_COLS, contactLines, galleryName, projectsName } from './texts';
import { clamp01, fbm, hash2, mix, mulberry32, noise2, smoothstep, type Rng } from './noise';

/** Caixa preta que só esconde o que está atrás. */
export interface OccluderBox {
  min: [number, number, number];
  max: [number, number, number];
}

export interface OccluderTube {
  a: [number, number, number];
  b: [number, number, number];
  ra: number;
  rb: number;
}

export interface Room {
  count: number;
  /** As primeiras são letras: nunca podem faltar, em nenhuma qualidade */
  keep: number;
  pos: Float32Array;
  dim: Float32Array;
  fx: Uint8Array;
  boxes: OccluderBox[];
  tubes: OccluderTube[];
  /** Quantas barrinhas cada parte usou (para o ?debug) */
  parts: Record<string, number>;
}

const MAX = 360_000;
const TAU = Math.PI * 2;

/** Meio dos dois caminhos laterais, espelhados: Projetos à esquerda, escada à direita */
export const SIDE_X = 11.5;
/** Escadaria: degraus enormes, que chegam à sala de cima */
const STAIR = { half: 4, z0: -13.2, steps: 14, rise: 0.56, run: 0.6, shift: 0.07 };
const UPPER = { y: STAIR.steps * STAIR.rise, z: STAIR.z0 - STAIR.steps * STAIR.run };
/** Portais em fila que levam aos Projetos */
const GATES = [-17, -19.8, -22.6, -25.4];
const DAIS = { x: 7.5, z0: -29, z1: -39, y: 1.05 };
/**
 * As pedras são muito maiores que o texto delas: a escrita fica embaixo, em
 * escala de gente, e a pedra continua subindo até sumir no preto.
 */
export const MONO = { x: 0, y0: 1.9, y1: 29, z: -35, w: 6.6, d: 1.6 };
/** Pilares suspensos: base e topo do eixo (x espelhado), e os raios. Pendem para a frente, sobre quem olha. */
const PILLAR = { a: [4.9, 1.5, -29.6], c: [9.6, 36, -21], ra: 3.0, rc: 6.2 } as const;
/** Topo do texto em cada pedra; daí para cima, só linhas ilegíveis */
const TEXT_TOP = { mono: 9.3, pillar: 8.2 };

/** Altura do chão: relevo suave, com parte dele em patamares, como dados. */
export function ground(x: number, z: number): number {
  let h = (fbm(x * 0.17 + 3, z * 0.17, 3) - 0.5) * 1.7 + (fbm(x * 0.7, z * 0.7 + 8, 2) - 0.5) * 0.28;
  h = mix(h, Math.round(h / 0.16) * 0.16, 0.55);
  // Plano no corredor, junto da escada e do estrado.
  const flat = Math.max(
    smoothstep(-1, 3, z),
    smoothstep(5, 7, Math.abs(x)) * smoothstep(-8.5, -11.5, z),
    smoothstep(-25, -28, z) * (1 - smoothstep(9, 12, Math.abs(x))),
  );
  return h * (1 - flat * 0.92);
}

/** Feixe rasante que sai da direita, junto da escada, e atravessa o chão. */
function sideBeam(x: number, z: number): number {
  const dx = -0.982;
  const dz = 0.19;
  const px = x - 21;
  const pz = z + 12.2;
  const s = px * dx + pz * dz;
  if (s < 0) return 0;
  const t = px * -dz + pz * dx;
  const w = 1.1 + s * 0.055;
  const edge = 1 - smoothstep(0.72, 1, Math.abs(t) / w);
  const rays = 0.45 + 0.75 * noise2((t / w) * 5 + 4, s * 0.05);
  return (edge * rays * 1.45) / (1 + s * 0.026);
}

/** Claridade que vem do monólito pelo eixo central até a entrada. */
function axisGlow(x: number, z: number): number {
  const s = clamp01((z + 30) / 46);
  const w = 1.2 + s * 1.9;
  return (1 - smoothstep(0.35, 1, Math.abs(x + Math.sin(z * 0.2) * 0.5) / w)) * mix(0.75, 0.5, s);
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
  // Buracos pretos de borda dura no meio do terreno.
  const holes = smoothstep(0.45, 0.52, fbm(x * 0.24 + 11, z * 0.31 + 2, 3));
  const patches = smoothstep(0.4, 0.72, fbm(x * 0.13 + 40, z * 0.16 + 7, 3));
  const inHall = smoothstep(4, 0, z);
  let l = 0.04 + inHall * holes * (0.07 + 0.2 * patches);
  l += 0.8 * sideBeam(x, z) * (0.1 + 0.9 * smoothstep(0.38, 0.5, fbm(x * 0.36, z * 0.45 + 30, 2)));
  l += axisGlow(x, z) * (0.4 + 0.6 * holes);
  l += 0.5 * holes * pool(x, z, -7, -13, 4.5, 3.2);
  l += 0.2 * pool(x, z, 0, -10, 3.2, 2.2) * holes;
  // Resto de luz ao pé do Salão, para o chão não sumir ao olhar para baixo.
  l += 0.12 * pool(x, z, 0, -5.5, 5.5, 2.6);
  // Aos pés de quem entra no Salão o chão escurece: a luz está lá no fundo.
  l *= mix(1, 0.24, smoothstep(-19, -9, z) * smoothstep(2, 0, z));
  // Corredor: duas manchas de luz rasante de cada lado.
  l += 0.8 * pool(x + (z - 7) * 0.35, z, -5.6, 7, 0.9, 2.6);
  l += 0.7 * pool(x - (z - 6) * 0.5, z, 6, 6, 0.9, 2.6);
  return l * mix(1, 0.25, smoothstep(12, 17, Math.abs(x))) + 0.85 * lane(x, z);
}

class Builder {
  readonly pos = new Float32Array(MAX * 3);
  readonly dim = new Float32Array(MAX * 4);
  readonly fx = new Uint8Array(MAX * 4);
  readonly parts: Record<string, number> = {};
  count = 0;
  private partStart = 0;

  constructor(readonly rnd: Rng) {}

  add(x: number, y: number, z: number, w: number, h: number, light: number, red = 0, rise = 0, pulse = 0, text = 0): void {
    if (this.count >= MAX || light < 0.01) return;
    const i = this.count++;
    this.pos.set([x, y, z], i * 3);
    this.dim.set([w, h, light, this.rnd()], i * 4);
    this.fx.set([red * 255, rise * 255, pulse * 255, text * 255], i * 4);
  }

  /** Barrinha comum: tamanho sorteado, com poucas grandes e poucas muito altas. */
  bar(x: number, y: number, z: number, light: number, scale = 1, pulse = 0): void {
    const r = this.rnd;
    let w = (0.01 + 0.011 * r()) * scale;
    let h = (0.035 + 0.07 * r() * r()) * scale;
    let l = light * (0.4 + 0.75 * r());
    const k = r();
    if (k < 0.01) {
      // bloco de dado
      w *= 2.2;
      h *= 1.8;
      l *= 1.2;
    } else if (k < 0.015) {
      // streak: sinal escorrendo
      h = (0.5 + 1.6 * r()) * scale;
      w *= 0.45;
      l *= 0.4;
    }
    const red = h < 0.4 && r() < 0.0004 ? 1 : 0;
    this.add(x, y, z, w, h, red ? Math.max(l, 0.5) : l, red, 0, pulse);
  }

  /** Sorteia `area * density` pontos e aceita na proporção da luz. */
  scatter(area: number, density: number, sample: () => [number, number, number, number], scale = 1): void {
    const n = Math.round(area * density);
    for (let i = 0; i < n; i++) {
      const [x, y, z, l] = sample();
      if (this.rnd() < 0.05 + 1.5 * l) this.bar(x, y, z, l, scale);
    }
  }

  part(name: string): void {
    this.parts[name] = this.count - this.partStart;
    this.partStart = this.count;
  }
}

export function buildRoom(seed = 2077): Room {
  const rnd = mulberry32(seed);
  const b = new Builder(rnd);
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
  /** Ponto na pele do pilar, na altura h; `turn` 0 é a face voltada para o eixo da sala. */
  const skin = (side: number, turn: number, h: number, out = 1.02): [number, number, number] => {
    const k = (h - PILLAR.a[1]) / (PILLAR.c[1] - PILLAR.a[1]);
    const r = mix(PILLAR.ra, PILLAR.rc, k) * out;
    const ang = turn - side * 0.5;
    return [side * mix(PILLAR.a[0], PILLAR.c[0], k) + Math.sin(ang) * r, h, mix(PILLAR.a[2], PILLAR.c[2], k) + Math.cos(ang) * r];
  };
  const onPillar = (side: number): Placed['at'] => (x, y) => skin(side, (x - ABOUT_W / 2) / 3.5, TEXT_TOP.pillar - y);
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

  /* Chão ---------------------------------------------------------- */
  b.scatter(34 * 43, 175, () => {
    const x = span(-17, 17);
    // Mais amostras perto das câmeras.
    const z = mix(2, -41, Math.pow(rnd(), 1.15));
    const inStair = z < STAIR.z0 && Math.abs(x - SIDE_X) < STAIR.half + 0.6;
    const inDais = z < DAIS.z0 && Math.abs(x) < DAIS.x;
    return [x, ground(x, z), z, inStair || inDais ? 0 : floorLight(x, z)];
  });
  b.scatter(20 * 15, 190, () => {
    const x = span(-10, 10);
    const z = span(2, 16.5);
    return [x, ground(x, z), z, floorLight(x, z)];
  });
  // Reforço ao redor de cada ponto de vista: barrinhas finas e densas perto da lente.
  for (const v of views) {
    const [vx, , vz] = v.pos;
    b.scatter(1, 11500, () => {
      const r = 0.9 + 7.5 * rnd();
      const ang = rnd() * TAU;
      const x = vx + Math.cos(ang) * r;
      const z = vz + Math.sin(ang) * r;
      const inPortal = z < 2.1 && z > 0.8 && Math.abs(x) > 2.7;
      return [x, ground(x, z), z, inPortal || z < DAIS.z0 ? 0 : floorLight(x, z)];
    }, 0.72);
  }
  b.part('chão');

  /* Corredor e portal --------------------------------------------- */
  const PORTAL = { x: 2.7, y: 24, z: 2 }; // fenda alta: o topo fica fora da vista
  box(-14, -PORTAL.x, -1, 40, PORTAL.z - 1.1, PORTAL.z);
  box(PORTAL.x, 14, -1, 40, PORTAL.z - 1.1, PORTAL.z);
  box(-PORTAL.x, PORTAL.x, PORTAL.y, 40, PORTAL.z - 1.1, PORTAL.z);
  for (const side of [-1, 1]) {
    // Batente: fios altos escorrendo na quina.
    for (let i = 0; i < 9000; i++) {
      const y = 20 * Math.pow(rnd(), 1.3);
      const off = Math.pow(rnd(), 2.2) * 1.1;
      const l = (0.95 - off * 0.75) * (0.35 + 0.65 * noise2(y * 0.9 + side * 5, off * 6)) * (0.45 + 0.55 * smoothstep(0, 4, y)) * (1 - 0.85 * smoothstep(5, 19, y));
      const h = rnd() < 0.16 ? span(0.3, 1.8) : span(0.04, 0.18);
      b.add(side * (PORTAL.x + off), y, PORTAL.z + 0.05, 0.014 + rnd() * 0.012, h, l * (0.45 + 0.65 * rnd()));
    }
    // Parede do portal e laterais do corredor, quase apagadas e muito altas.
    const u0 = side < 0 ? -10 : 3.6;
    wall('z', PORTAL.z, u0, u0 + 6.4, 0, 20, 48, (u, y) => 0.5 * panels(u, y, 1.7, 0.9, 3 + side) * (1 - y / 24), { scale: 1.3 });
    wall('x', side * 9.6, 2, 16, 0, 16, 60, (u, y) => 0.7 * panels(u, y, 2.6, 0.7, 9 + side, 0.35) * (1 - y / 20), { out: -side * 0.05, scale: 1.3 });
  }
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
  gate(SIDE_X, UPPER.y, UPPER.z, HALL.half, 4.6, HALL.h, 17, 0.95, 0.7);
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

  /* Bloco claro ao lado da escada --------------------------------- */
  box(16.3, 19.8, -1, 7.6, -21, -13.2);
  wall('z', -13.2, 16.3, 19.8, 0, 8.4, 330, (u, y) => (0.92 - y * 0.075) * (0.35 + 0.65 * noise2(u * 1.4, y * 1.1)), { dissolve: 0.3, row: 0.11 });
  wall('x', 16.3, -21, -13.2, 0, 8.4, 210, (u, y) => 0.7 * smoothstep(-21, -13.2, u) * (1 - y * 0.08) * noise2(u, y * 1.3), { dissolve: 0.35, out: -0.05, row: 0.11 });
  b.part('bloco');

  /* Colunas ------------------------------------------------------- */
  const column = (cx: number, cz: number, half: number, top: number, bright: number): void => {
    box(cx - half, cx + half, -1.5, top * 0.62, cz - half, cz + half);
    const face = (u: number, y: number): number => bright * (0.3 + 0.7 * noise2(u * 2.2 + cx, y * 0.55)) * (1 - 0.6 * (y / top)) * (0.4 + 0.6 * smoothstep(0, 1.2, y + 0.4));
    wall('z', cz + half, cx - half, cx + half, -0.6, top, 78, face, { dissolve: 0.55, row: 0.2, scale: 1.6 });
    const inner = cx < 0 ? 1 : -1;
    wall('x', cx + inner * half, cz - half, cz + half, -0.6, top, 78, (u, y) => 0.55 * face(u, y), { dissolve: 0.55, out: inner * 0.05, row: 0.2, scale: 1.6 });
    // Quina voltada para a luz.
    for (let i = 0; i < 1500; i++) {
      const y = span(-0.4, top * 0.5);
      b.add(cx + inner * (half + 0.03), y, cz + half + 0.03 + rnd() * 0.08, 0.026, span(0.08, 0.6), bright * (1 - y / (top * 0.55)) * smoothstep(0.35, 0.7, noise2(y * 1.7, cx)) * (0.3 + 0.7 * rnd()));
    }
  };
  column(-19, -10, 1.3, 36, 0.55);
  column(19, -10, 1.3, 36, 0.55);
  // Par ao fundo, espelhado, atrás dos pilares.
  column(-13.4, -33, 2.1, 42, 0.62);
  column(13.4, -34, 2.1, 42, 0.62);
  b.part('colunas');

  /* Parede parcial que se dissolve, à esquerda --------------------- */
  box(-16.5, -14.6, -1.5, 4.2, -33, -5);
  wall('x', -14.6, -33, -5, -0.4, 26, 62, (u, y) => 0.8 * panels(u, y, 2.3, 1.25, 31, 0.5) * (1 - y / 30) * (0.35 + 0.65 * noise2(u * 0.3, 4)), { dissolve: 0.7, scale: 1.4 });
  b.part('paredes');

  /* Estrado e parede de linhas atrás do monólito ------------------- */
  box(-DAIS.x, DAIS.x, -1.5, DAIS.y - 0.03, DAIS.z1, DAIS.z0);
  for (let i = 0; i < 5200; i++) {
    const x = span(-DAIS.x, DAIS.x);
    const l = 1.7 * (1 - 0.55 * Math.pow(Math.abs(x) / DAIS.x, 2)) * (0.5 + 0.5 * noise2(x * 1.6, 2));
    b.bar(x, DAIS.y - 0.05 * rnd(), DAIS.z0 + 0.05, l);
  }
  wall('z', DAIS.z0, -DAIS.x, DAIS.x, 0, DAIS.y - 0.12, 260, (u, y) => 0.2 + 0.25 * noise2(u * 1.3, y * 5), { row: 0.15 });
  b.scatter(DAIS.x * 2 * 10, 150, () => {
    const x = span(-DAIS.x, DAIS.x);
    const z = span(DAIS.z1, DAIS.z0);
    const l = 0.85 * pool(x, z, 0, MONO.z + 1.6, 3.4, 2.4) + 0.24 * noise2(x, z);
    return [x, DAIS.y, z, l];
  });
  // Contraluz: a claridade vaza pelas bordas do monólito e o recorta no preto.
  box(-13, 13, -1, 34, -41.6, -41);
  wall('z', -41, -13, 13, 1, 34, 62, (u, y) => {
    const line = hash2(Math.floor(y / 0.42), 77);
    const leak = Math.exp(-Math.max(0, Math.abs(u) - MONO.w * 0.55) / 2.1);
    return 1.15 * leak * (0.25 + 0.75 * line * line) * (1 - 0.75 * smoothstep(6, 32, y)) * panels(u, y, 3.1, 0.42, 53, 0.75);
  }, { dissolve: 0.35, row: 0.42, scale: 1.8 });
  b.part('estrado');

  /* Monólito: objeto de interesse, com linhas de dados -------------- */
  const M = MONO;
  box(M.x - M.w / 2, M.x + M.w / 2, M.y0, M.y1, M.z - M.d / 2, M.z + M.d / 2);
  dust(contact);
  const front = M.z + M.d / 2 + 0.03;
  script(M.w - 0.5, TEXT_TOP.mono + 0.75, M.y1, 901, (y) => 1.2 * (1 - 0.88 * smoothstep(12, 29, y)), (x, y) => [M.x + x, y, front]);
  // Pedra em volta do texto: veios verticais, quase apagados junto das letras.
  b.scatter(M.w * (M.y1 - M.y0), 120, () => {
    const x = span(-M.w / 2, M.w / 2);
    const y = M.y0 + (M.y1 - M.y0) * Math.pow(rnd(), 1.5);
    const margin = y > TEXT_TOP.mono + 0.4 ? 0.35 : smoothstep(CONTACT_W * 0.52, CONTACT_W * 0.62, Math.abs(x));
    return [M.x + x, y, front - 0.01, 0.5 * margin * Math.pow(noise2(x * 5, y * 0.35), 1.6) * (1 - 0.8 * smoothstep(4, 26, y))];
  }, 1.3);
  for (const side of [-1, 1]) {
    // Quina: fio de luz contínuo, de baixo até sumir.
    for (let i = 0; i < 4200; i++) {
      const y = M.y0 + (M.y1 - M.y0) * Math.pow(rnd(), 1.25);
      const l = 1.3 * (0.35 + 0.65 * noise2(y * 0.8, side * 3)) * (1 - 0.85 * smoothstep(6, 28, y));
      b.add(M.x + side * (M.w / 2 + 0.03 - 0.12 * Math.pow(rnd(), 3)), y, M.z + M.d / 2 - rnd() * 0.25, 0.022, span(0.06, 0.45), l * (0.4 + 0.6 * rnd()), 0, 0, 1);
    }
  }
  // Sinal escorrendo por baixo.
  for (let i = 0; i < 1400; i++) {
    b.add(M.x + span(-M.w / 2, M.w / 2), M.y0 - span(0.05, 0.9), M.z + span(-0.6, 0.8), 0.014, span(0.15, 0.8), Math.pow(rnd(), 2) * 0.6, 0, 0, 1);
  }
  b.part('monólito');

  /* Pilares suspensos: os dois feixes de matéria acesa --------------- */
  for (const side of [-1, 1]) {
    const { ra, rc } = PILLAR;
    const a: [number, number, number] = [side * PILLAR.a[0], PILLAR.a[1], PILLAR.a[2]];
    const c: [number, number, number] = [side * PILLAR.c[0], PILLAR.c[1], PILLAR.c[2]];
    tubes.push({ a, b: c, ra: ra * 0.93, rb: rc * 0.93 });
    const len = Math.hypot(c[0] - a[0], c[1] - a[1], c[2] - a[2]);
    const stone = (k: number): [number, number, number, number] => {
      const ang = rnd() * TAU;
      const r = mix(ra, rc, k) * mix(0.45, 1, smoothstep(0, 0.035, k));
      const nx = Math.cos(ang);
      const nz = Math.sin(ang);
      const y = mix(a[1], c[1], k);
      const facing = clamp01(nz * 0.8 + -side * nx * 0.6 + 0.3);
      // Caneluras: veios verticais que levam o olho para cima.
      const flute = noise2(ang * 11 + side * 3, k * 5);
      const grain = 0.12 + 1.15 * flute * flute + 0.35 * fbm(ang * 2.4 + side * 3, k * 14, 3);
      // Em volta do texto a pedra escurece, como um rebaixo.
      const off = Math.atan2(Math.sin(ang - Math.PI / 2 - side * 0.5), Math.cos(ang - Math.PI / 2 - side * 0.5));
      const niche = (1 - smoothstep(0.36, 0.46, Math.abs(off))) * (1 - smoothstep(TEXT_TOP.pillar + 0.2, TEXT_TOP.pillar + 0.9, y));
      const above = (1 - smoothstep(0.7, 1.1, Math.abs(off))) * 0.6;
      const l = facing * grain * mix(2.1, 0.08, smoothstep(0.08, 0.85, k)) * (1 - Math.max(0.95 * niche, above));
      return [mix(a[0], c[0], k) + nx * r, y + (rnd() - 0.5) * 0.1, mix(a[2], c[2], k) + nz * r, l];
    };
    // Embaixo, fino e denso, porque a câmera passa rente; em cima, mais grosso.
    b.scatter(len * 8, 150, () => stone(0.3 * Math.pow(rnd(), 1.1)), 0.85);
    b.scatter(len * 22, 62, () => stone(0.27 + 0.73 * Math.pow(rnd(), 1.4)), 1.55);
    script(6.4, TEXT_TOP.pillar + 0.8, 27, 300 + side * 40, (y) => 1.2 * (1 - 0.9 * smoothstep(10, 27, y)), (x, y) => skin(side, x / 4.2, y));
  }
  about.forEach(dust);
  b.part('pilares');

  /* Teto: não há. Blocos enormes pendem do preto sobre o eixo ---------- */
  const hang = (cx: number, cz: number, hw: number, hd: number, low: number, bright: number): void => {
    box(cx - hw, cx + hw, low, 60, cz - hd, cz + hd);
    const fall = (y: number): number => 1.35 * (1 - smoothstep(0, 12, y - low));
    const row = (u: number, y: number): number => bright * fall(y) * (0.25 + 0.75 * noise2(u * 1.4 + cx, y * 0.5)) * panels(u, y, 1.4, 0.8, 61 + Math.abs(Math.round(cx)), 0.6);
    wall('z', cz + hd, cx - hw, cx + hw, low, low + 12, 120, row, { row: 0.24, scale: 1.7 });
    // Quinas verticais, subindo até sumir.
    for (const s of [-1, 1]) {
      for (let i = 0; i < 420; i++) {
        const y = low + 13 * Math.pow(rnd(), 1.6);
        b.add(cx + s * hw, y, cz + hd + 0.04, 0.026, span(0.1, 0.7), bright * 1.1 * (1 - smoothstep(0, 13, y - low)) * (0.35 + 0.65 * rnd()));
      }
    }
    // Fio aceso na quina de baixo: é ele que mostra o peso.
    for (let i = 0; i < hw * 2 * 90; i++) {
      const u = span(-hw, hw);
      b.add(cx + u, low - 0.12 * rnd(), cz + hd + 0.04, 0.024, span(0.06, 0.35), bright * 1.05 * (0.25 + 0.75 * noise2(u * 1.7 + cx, cz)) * (0.4 + 0.6 * rnd()));
    }
    // Face de baixo, vista de quem está no chão.
    b.scatter(hw * hd * 4, 46, () => {
      const x = span(cx - hw, cx + hw);
      const z = span(cz - hd, cz + hd);
      return [x, low - 0.15, z, 0.42 * bright * panels(x, z, 0.9, 1.3, 83, 0.5)];
    }, 1.7);
  };
  hang(0, -20.5, 3.6, 2.4, 17, 0.95);
  hang(0, -9, 2.6, 2.2, 17.5, 0.6);
  for (const side of [-1, 1]) {
    hang(side * 7.4, -15.5, 2.3, 2, 14.4, 0.72);
    hang(side * 14, -22, 2.6, 2.4, 16, 0.6);
    hang(side * 6.4, -6.5, 1.5, 1.5, 15.5, 0.55);
  }
  b.part('teto');

  /* Ao longe: estruturas muito ralas, só para dar escala ------------- */
  for (let i = 0; i < 26; i++) {
    const side = rnd() < 0.5 ? -1 : 1;
    const x = side * span(20, 52);
    const z = span(-78, -22);
    const w = span(3, 9);
    const top = span(26, 70);
    const l = span(0.25, 0.6);
    for (let k = 0; k < 300; k++) {
      const u = rnd();
      const y = Math.round(span(-1, top) / 1.2) * 1.2;
      b.add(x + (u - 0.5) * w, y, z, 0.07, span(0.3, 1.2), l * rnd() * (1 - (y / top) * 0.6));
    }
  }
  b.part('longe');

  /* Poeira de dados subindo ------------------------------------------ */
  for (let i = 0; i < 5200; i++) {
    const hall = rnd() < 0.86;
    const x = hall ? span(-13, 13) : span(-6, 6);
    const z = hall ? span(-38, 1) : span(3, 14);
    b.add(x, span(0, 26), z, 0.011 + 0.01 * rnd(), span(0.03, 0.12), 0.12 + 0.6 * Math.pow(rnd(), 3), rnd() < 0.003 ? 1 : 0, 0.3 + 0.7 * rnd());
  }
  b.part('poeira');

  shuffle(b, keep);
  return {
    count: b.count,
    keep,
    pos: b.pos.slice(0, b.count * 3),
    dim: b.dim.slice(0, b.count * 4),
    fx: b.fx.slice(0, b.count * 4),
    boxes,
    tubes,
    parts: b.parts,
  };
}

/**
 * Embaralha as barrinhas: assim desenhar só as primeiras N rareia a sala
 * inteira por igual, e a qualidade pode mudar sem gerar nada de novo. As letras
 * (as `keep` primeiras) ficam de fora.
 */
function shuffle(b: Builder, keep: number): void {
  const swap = (arr: Float32Array | Uint8Array, i: number, j: number, n: number): void => {
    for (let k = 0; k < n; k++) {
      const t = arr[i * n + k];
      arr[i * n + k] = arr[j * n + k];
      arr[j * n + k] = t;
    }
  };
  for (let i = b.count - 1; i > keep; i--) {
    const j = keep + Math.floor(b.rnd() * (i - keep + 1));
    swap(b.pos, i, j, 3);
    swap(b.dim, i, j, 4);
    swap(b.fx, i, j, 4);
  }
}
