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
import { ABOUT_COLS, aboutLeft, aboutRight, CONTACT_COLS, contactLines } from './texts';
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

const MAX = 340_000;
const TAU = Math.PI * 2;

export const STAIR = { x0: 4.4, x1: 12.6, z0: -13.5, steps: 18, rise: 0.4, run: 0.78, shift: 0.3 };
const DAIS = { x: 7.5, z0: -29, z1: -39, y: 1.05 };
export const MONO = { x: 0, y0: 2.3, y1: 8.1, z: -34, w: 2.9, d: 0.8 };
/** Pilares suspensos: base e topo do eixo (x espelhado), e os raios */
const PILLAR = { a: [3.3, 2.5, -26.5], c: [9.0, 18, -28.5], ra: 1.35, rc: 2.2 } as const;

/** Altura do chão: relevo suave, com parte dele em patamares, como dados. */
export function ground(x: number, z: number): number {
  let h = (fbm(x * 0.17 + 3, z * 0.17, 3) - 0.5) * 1.7 + (fbm(x * 0.7, z * 0.7 + 8, 2) - 0.5) * 0.28;
  h = mix(h, Math.round(h / 0.16) * 0.16, 0.55);
  // Plano no corredor, junto da escada e do estrado.
  const flat = Math.max(
    smoothstep(-1, 3, z),
    smoothstep(1.5, 3.5, x) * smoothstep(-10.5, -13, z),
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

function floorLight(x: number, z: number): number {
  // Buracos pretos de borda dura no meio do terreno.
  const holes = smoothstep(0.45, 0.52, fbm(x * 0.24 + 11, z * 0.31 + 2, 3));
  const patches = smoothstep(0.4, 0.72, fbm(x * 0.13 + 40, z * 0.16 + 7, 3));
  const inHall = smoothstep(4, 0, z);
  let l = 0.05 + inHall * holes * (0.13 + 0.27 * patches);
  l += sideBeam(x, z) * (0.1 + 0.9 * smoothstep(0.38, 0.5, fbm(x * 0.36, z * 0.45 + 30, 2)));
  l += axisGlow(x, z) * (0.4 + 0.6 * holes);
  l += 0.5 * holes * pool(x, z, -7, -13, 4.5, 3.2);
  l += 0.2 * pool(x, z, 0, -10, 3.2, 2.2) * holes;
  // Resto de luz ao pé do Salão, para o chão não sumir ao olhar para baixo.
  l += 0.2 * pool(x, z, 0, -5.5, 5.5, 2.6);
  // Corredor: duas manchas de luz rasante de cada lado.
  l += 0.8 * pool(x + (z - 7) * 0.35, z, -5.6, 7, 0.9, 2.6);
  l += 0.7 * pool(x - (z - 6) * 0.5, z, 6, 6, 0.9, 2.6);
  return l * mix(1, 0.25, smoothstep(12, 17, Math.abs(x)));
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
  const contact: Placed = {
    marks: inscribe(contactLines, CONTACT_COLS, MONO.w - 0.24, 'CONSTRUIR', 5),
    at: (x, y) => [MONO.x - MONO.w / 2 + 0.12 + x, MONO.y1 - 0.12 - y, MONO.z + MONO.d / 2 + 0.03],
  };
  const ABOUT_W = 2.05;
  const onPillar = (side: number): Placed['at'] => (x, y) => {
    const h = 8.6 - y;
    const k = (h - PILLAR.a[1]) / (PILLAR.c[1] - PILLAR.a[1]);
    const r = mix(PILLAR.ra, PILLAR.rc, k) * 1.02;
    // Virado para quem está no eixo da sala, com curva mais aberta que a do
    // pilar: nas pontas a linha sairia de vista.
    const face = -side * 0.5;
    const bend = r * 1.9;
    const turn = face + (x - ABOUT_W / 2) / bend;
    return [
      side * mix(PILLAR.a[0], PILLAR.c[0], k) + Math.sin(face) * (r - bend) + Math.sin(turn) * bend,
      h,
      mix(PILLAR.a[2], PILLAR.c[2], k) + Math.cos(face) * (r - bend) + Math.cos(turn) * bend,
    ];
  };
  const about: Placed[] = [
    { marks: inscribe(aboutLeft, ABOUT_COLS, ABOUT_W, 'FOCO', 17), at: onPillar(-1) },
    { marks: inscribe(aboutRight, ABOUT_COLS, ABOUT_W, 'YOLO', 29), at: onPillar(1) },
  ];
  const put = ({ marks, at }: Placed, faint: boolean): void => {
    for (const m of marks) {
      if (m.dust !== faint) continue;
      const [x, y, z] = at(m.x, m.y);
      b.add(x, y + m.up, z, m.w, m.h, m.light, m.red ? 1 : 0, 0, 0, 1);
    }
  };
  const dust = (p: Placed): void => put(p, true);
  for (const p of [contact, ...about]) put(p, false);
  const keep = b.count;
  b.part('escrita');

  /* Chão ---------------------------------------------------------- */
  b.scatter(34 * 43, 175, () => {
    const x = span(-17, 17);
    // Mais amostras perto das câmeras.
    const z = mix(2, -41, Math.pow(rnd(), 1.15));
    const inStair = z < STAIR.z0 && x > STAIR.x0 + ((STAIR.z0 - z) / STAIR.run) * STAIR.shift && x < STAIR.x1;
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
  const PORTAL = { x: 2.7, y: 5.6, z: 2 };
  box(-14, -PORTAL.x, -1, 13, PORTAL.z - 1.1, PORTAL.z);
  box(PORTAL.x, 14, -1, 13, PORTAL.z - 1.1, PORTAL.z);
  box(-PORTAL.x, PORTAL.x, PORTAL.y, 13, PORTAL.z - 1.1, PORTAL.z);
  for (const side of [-1, 1]) {
    // Batente: fios altos escorrendo na quina.
    for (let i = 0; i < 5200; i++) {
      const y = span(0, 7.4);
      const off = Math.pow(rnd(), 2.2) * 0.9;
      const l = (0.85 - off * 0.75) * (0.35 + 0.65 * noise2(y * 0.9 + side * 5, off * 6)) * (0.45 + 0.55 * smoothstep(0, 5, y));
      const h = rnd() < 0.16 ? span(0.3, 1.3) : span(0.04, 0.16);
      b.add(side * (PORTAL.x + off), y, PORTAL.z + 0.05, 0.014 + rnd() * 0.012, h, l * (0.45 + 0.65 * rnd()));
    }
    // Parede do portal e laterais do corredor, quase apagadas.
    wall('z', PORTAL.z, side < 0 ? -10 : 3.4, side < 0 ? -3.4 : 10, 0, 7, 90, (u, y) => 0.5 * panels(u, y, 1.7, 0.9, 3 + side));
    wall('x', side * 9.6, 2, 16, 0, 6.5, 110, (u, y) => 0.75 * panels(u, y, 2.6, 0.7, 9 + side, 0.35), { out: -side * 0.05 });
    // Sanca: faixa inclinada de luz no canto do teto.
    b.scatter(26, 330, () => {
      const z = span(2.2, 12);
      const k = rnd();
      const l = (1.3 - 0.6 * k) * (0.35 + 0.65 * noise2(z * 1.3, side * 9)) * smoothstep(12.5, 6, z);
      return [side * (2.9 + k * 1.5), 6.1 + k * 1.7, z, l];
    });
  }
  b.scatter(5.4 * 10, 170, () => {
    const x = span(-2.8, 2.8);
    const z = span(2.2, 12);
    return [x, 6.15 + (hash2(Math.floor(x / 0.45), Math.floor(z / 0.6)) - 0.5) * 0.22, z, 0.3 * panels(x, z, 0.5, 1.1, 21, 0.5)];
  });
  b.part('corredor');

  /* Escadaria ----------------------------------------------------- */
  const S = STAIR;
  for (let i = 0; i < S.steps; i++) {
    const x0 = S.x0 + i * S.shift;
    const z0 = S.z0 - i * S.run;
    const y = (i + 1) * S.rise;
    box(x0, S.x1, -1, y - 0.03, S.z0 - S.steps * S.run, z0);
    const up = i / (S.steps - 1);
    const fade = mix(1, 0.12, smoothstep(0.25, 1, up));
    const len = S.x1 - x0;
    // Quina do degrau: a linha clara que desenha a escada.
    const nEdge = Math.round(len * 210 * mix(1, 0.55, up));
    for (let k = 0; k < nEdge; k++) {
      const u = rnd();
      const x = x0 + u * len;
      const broken = 0.2 + 0.8 * smoothstep(0.34, 0.6, noise2(x * 1.1 + i * 7, i * 3.3));
      const l = 0.92 * fade * broken * mix(0.55, 1, u);
      b.bar(x, y - 0.02 - 0.09 * rnd() * rnd(), z0 + 0.04, l);
    }
    // Piso e espelho, bem mais escuros.
    b.scatter(len * S.run, 190, () => {
      const x = span(x0, S.x1);
      const k = rnd();
      return [x, y, z0 - k * S.run, 0.42 * fade * (1 - 0.75 * k) * noise2(x * 0.9, i * 1.7)];
    });
    b.scatter(len * S.rise, 90, () => {
      const x = span(x0, S.x1);
      return [x, y - rnd() * S.rise, z0 + 0.03, 0.12 * fade];
    });
    // Ponta esquerda de cada degrau.
    b.scatter(S.run * S.rise * 2, 240, () => [x0 - 0.03, y - rnd() * S.rise, z0 - rnd() * S.run, 0.2 * fade]);
  }
  // Lateral esquerda: também recua em degraus, então cada altura tem seu plano.
  const back = S.z0 - S.steps * S.run;
  b.scatter(S.steps * S.rise * S.steps * S.run * 0.55, 210, () => {
    const i = Math.floor(rnd() * S.steps);
    const z = span(S.z0 - i * S.run, back);
    const edge = rnd() < 0.45;
    const y = (i + 1) * S.rise - (edge ? 0.06 * rnd() : rnd() * S.rise);
    const broken = smoothstep(0.38, 0.62, noise2(z * 0.8 + i * 5, i * 2.1));
    const near = mix(1, 0.4, i / S.steps) * mix(1, 0.35, (S.z0 - z) / (S.z0 - back));
    return [S.x0 + i * S.shift - 0.04, y, z, near * (edge ? 0.12 + 0.5 * broken : 0.05 + 0.16 * broken)];
  });
  b.part('escada');

  /* Bloco claro ao lado da escada --------------------------------- */
  box(12.7, 16.2, -1, 7.6, -21, -13.2);
  wall('z', -13.2, 12.7, 16.2, 0, 8.4, 330, (u, y) => (0.92 - y * 0.075) * (0.35 + 0.65 * noise2(u * 1.4, y * 1.1)), { dissolve: 0.3, row: 0.11 });
  wall('x', 12.7, -21, -13.2, 0, 8.4, 210, (u, y) => 0.7 * smoothstep(-21, -13.2, u) * (1 - y * 0.08) * noise2(u, y * 1.3), { dissolve: 0.35, out: -0.05, row: 0.11 });
  b.part('bloco');

  /* Colunas ------------------------------------------------------- */
  const column = (cx: number, cz: number, half: number, top: number, bright: number): void => {
    box(cx - half, cx + half, -1.5, top * 0.62, cz - half, cz + half);
    const face = (u: number, y: number): number => bright * (0.3 + 0.7 * noise2(u * 2.2 + cx, y * 0.55)) * (1 - 0.6 * (y / top)) * (0.4 + 0.6 * smoothstep(0, 1.2, y + 0.4));
    wall('z', cz + half, cx - half, cx + half, -0.6, top, 230, face, { dissolve: 0.55, row: 0.13 });
    const inner = cx < 0 ? 1 : -1;
    wall('x', cx + inner * half, cz - half, cz + half, -0.6, top, 230, (u, y) => 0.55 * face(u, y), { dissolve: 0.55, out: inner * 0.05, row: 0.13 });
    // Quina voltada para a luz.
    for (let i = 0; i < 900; i++) {
      const y = span(-0.4, top * 0.5);
      b.add(cx + inner * (half + 0.03), y, cz + half + 0.03 + rnd() * 0.08, 0.018, span(0.05, 0.3), bright * (1 - y / (top * 0.55)) * smoothstep(0.35, 0.7, noise2(y * 1.7, cx)) * (0.3 + 0.7 * rnd()));
    }
  };
  column(-8.4, -8.5, 0.75, 13, 0.5);
  column(-9, -17, 0.8, 14, 0.62);
  column(-9.6, -25.5, 0.85, 14, 0.5);
  column(13.4, -7, 0.8, 13, 0.34);
  b.part('colunas');

  /* Parede parcial que se dissolve, à esquerda --------------------- */
  box(-16.5, -14.6, -1.5, 4.2, -33, -5);
  wall('x', -14.6, -33, -5, -0.4, 13, 130, (u, y) => 0.9 * panels(u, y, 2.3, 1.25, 31, 0.5) * (1 - y / 17) * (0.35 + 0.65 * noise2(u * 0.3, 4)), { dissolve: 0.7 });
  // Fundo da escada: poucos fragmentos.
  wall('z', -30, 7.6, 16, 2, 13, 65, (u, y) => 0.34 * panels(u, y, 1.6, 0.8, 47, 0.35), { dissolve: 0.5 });
  b.part('paredes');

  /* Estrado e parede de linhas atrás do monólito ------------------- */
  box(-DAIS.x, DAIS.x, -1.5, DAIS.y - 0.03, DAIS.z1, DAIS.z0);
  for (let i = 0; i < 5200; i++) {
    const x = span(-DAIS.x, DAIS.x);
    const l = 1.25 * (1 - 0.55 * Math.pow(Math.abs(x) / DAIS.x, 2)) * (0.5 + 0.5 * noise2(x * 1.6, 2));
    b.bar(x, DAIS.y - 0.05 * rnd(), DAIS.z0 + 0.05, l);
  }
  wall('z', DAIS.z0, -DAIS.x, DAIS.x, 0, DAIS.y - 0.12, 260, (u, y) => 0.2 + 0.25 * noise2(u * 1.3, y * 5), { row: 0.15 });
  b.scatter(DAIS.x * 2 * 10, 150, () => {
    const x = span(-DAIS.x, DAIS.x);
    const z = span(DAIS.z1, DAIS.z0);
    const l = 0.85 * pool(x, z, 0, MONO.z + 1.6, 3.4, 2.4) + 0.24 * noise2(x, z);
    return [x, DAIS.y, z, l];
  });
  box(-9, 9, -1, 9.2, -41.6, -41);
  wall('z', -41, -9, 9, 1, 12, 120, (u, y) => {
    const line = hash2(Math.floor(y / 0.34), 77);
    return (0.2 + 0.8 * line * line) * (1 - 0.7 * Math.pow(Math.abs(u) / 9, 2)) * panels(u, y, 3.1, 0.34, 53, 0.7);
  }, { dissolve: 0.45, row: 0.34 });
  b.part('estrado');

  /* Monólito: objeto de interesse, com linhas de dados -------------- */
  const M = MONO;
  box(M.x - M.w / 2, M.x + M.w / 2, M.y0, M.y1, M.z - M.d / 2, M.z + M.d / 2);
  dust(contact);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 1500; i++) {
      const y = span(M.y0, M.y1);
      b.add(M.x + side * (M.w / 2 + 0.03), y, M.z + span(-M.d / 2, M.d / 2), 0.016, span(0.04, 0.2), (side < 0 ? 0.6 : 0.3) * noise2(y * 1.5, side) * (0.5 + rnd()), 0, 0, 1);
    }
  }
  // Sinal escorrendo por baixo e subindo por cima.
  for (let i = 0; i < 750; i++) {
    const x = M.x + span(-M.w / 2, M.w / 2);
    const down = rnd() < 0.55;
    const l = Math.pow(rnd(), 2) * 0.5;
    b.add(x, down ? M.y0 - span(0.05, 1.2) : M.y1 + Math.pow(rnd(), 1.6) * 5.5, M.z + span(-0.3, 0.4), 0.012, span(0.15, down ? 0.7 : 1.8), l, 0, 0, 1);
  }
  b.part('monólito');

  /* Pilares suspensos: os dois feixes de matéria acesa --------------- */
  for (const side of [-1, 1]) {
    const { ra, rc } = PILLAR;
    const a: [number, number, number] = [side * PILLAR.a[0], PILLAR.a[1], PILLAR.a[2]];
    const c: [number, number, number] = [side * PILLAR.c[0], PILLAR.c[1], PILLAR.c[2]];
    tubes.push({ a, b: c, ra: ra * 0.93, rb: rc * 0.93 });
    const len = Math.hypot(c[0] - a[0], c[1] - a[1], c[2] - a[2]);
    b.scatter(len * 9.5, 330, () => {
      const k = Math.pow(rnd(), 1.35);
      const ang = rnd() * TAU;
      const r = mix(ra, rc, k) * mix(0.35, 1, smoothstep(0, 0.09, k));
      const nx = Math.cos(ang);
      const nz = Math.sin(ang);
      const facing = clamp01(nz * 0.75 + -side * nx * 0.55 + 0.1);
      const grain = 0.45 + 0.55 * fbm(ang * 1.6 + side * 3, k * 9, 3);
      // Face escrita: pedra escura, para as letras aparecerem.
      const off = Math.atan2(Math.sin(ang - Math.PI / 2 - side * 0.5), Math.cos(ang - Math.PI / 2 - side * 0.5));
      const face = (1 - smoothstep(0.78, 1.0, Math.abs(off))) * (1 - smoothstep(0.38, 0.47, k));
      const l = facing * grain * smoothstep(0, 0.05, k) * mix(1.45, 0.14, smoothstep(0.1, 0.9, k)) * (1 - 0.94 * face);
      return [mix(a[0], c[0], k) + nx * r, mix(a[1], c[1], k) + nz * 0 + (rnd() - 0.5) * 0.1, mix(a[2], c[2], k) + nz * r, l];
    });
  }
  about.forEach(dust);
  b.part('pilares');

  /* Teto: barrinhas penduradas em manchas ---------------------------- */
  b.scatter(30 * 34, 34, () => {
    const x = span(-15, 15);
    const z = span(-37, -2);
    const l = 0.6 * smoothstep(0.46, 0.7, fbm(x * 0.2 + 70, z * 0.22, 3)) * (1 - 0.5 * (Math.abs(x) / 15));
    return [x, 11.4 + fbm(x * 0.3, z * 0.3 + 50, 2) * 1.6, z, l];
  }, 2.1);
  b.scatter(20 * 3, 120, () => {
    const x = span(-10, 10);
    return [x, 10.2 + rnd() * rnd() * 1.6, span(-25, -22), 0.55 * noise2(x * 0.9, 3) * (1 - Math.abs(x) / 13)];
  }, 2);
  b.part('teto');

  /* Ao longe: estruturas muito ralas, só para dar escala ------------- */
  for (let i = 0; i < 26; i++) {
    const side = rnd() < 0.5 ? -1 : 1;
    const x = side * span(20, 52);
    const z = span(-78, -22);
    const w = span(3, 9);
    const top = span(6, 24);
    const l = span(0.25, 0.6);
    for (let k = 0; k < 300; k++) {
      const u = rnd();
      const y = Math.round(span(-1, top) / 0.8) * 0.8;
      b.add(x + (u - 0.5) * w, y, z, 0.05, span(0.15, 0.7), l * rnd() * (1 - (y / top) * 0.6));
    }
  }
  b.part('longe');

  /* Poeira de dados subindo ------------------------------------------ */
  for (let i = 0; i < 3600; i++) {
    const hall = rnd() < 0.86;
    const x = hall ? span(-13, 13) : span(-6, 6);
    const z = hall ? span(-38, 1) : span(3, 14);
    b.add(x, span(0, 13), z, 0.011 + 0.01 * rnd(), span(0.03, 0.12), 0.12 + 0.6 * Math.pow(rnd(), 3), rnd() < 0.003 ? 1 : 0, 0.3 + 0.7 * rnd());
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
