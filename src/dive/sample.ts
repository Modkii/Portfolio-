/**
 * Sala da SampleView: um centro clínico que também é laboratório. O meio fica
 * livre até o painel do microscópio, onde cada célula ganha a sua máscara e a de
 * risco aparece em vermelho; dos lados, bancadas com microscópio, tubos e vidraria,
 * o soro e o monitor cardíaco; no fundo e nas paredes, estantes de remédio até o
 * teto. Entra-se em z = 18.
 */
import { Builder, Flow, onFace, type Face, type OccluderBox, type Room } from './builder';
import { inscribe } from './inscription';
import { block, makeKit } from './kit';
import { hash2, mix, mulberry32, noise2, smoothstep } from './noise';
import { stoneBodies, stoneFaces, stoneText } from './stones';
import { sampleLeft, samplePanel, sampleRight } from './texts';

const ROOM = { x: 12.6, near: 20, far: -9.4, h: 13.6 };
/** Piso lavado: o espelho fica rente a ele */
const FLOOR = -0.03;
/** Bancadas, dos dois lados do caminho */
const BENCH = { x0: 2.75, x1: 6.5, y: 0.96, z0: 4.3, z1: 3.3 };
/** Painel do microscópio */
const PANEL = { x: 4, y0: 2.2, y1: 6.75, z: -6, r: 2.02 };
/** Estantes: altura de cada prateleira e largura de cada módulo */
const SHELF = { h: 0.94, w: 2.1 };

type P2 = [number, number];

export function buildSample(seed = 4242): Room {
  const rnd = mulberry32(seed);
  const b = new Builder(rnd, 360_000);
  const flow = new Flow(rnd, 20_000);
  const boxes: OccluderBox[] = [];
  const kit = makeKit(b, boxes);
  const { span, box, put, dust, ridge, quad } = kit;
  const { x: X, near, far, h: H } = ROOM;

  /* Texto: nunca é rareado no celular ------------------------------------------- */
  const texts = [stoneText(stoneFaces[0], sampleLeft, 'AMOSTRAS', 121), stoneText(stoneFaces[1], sampleRight, 'RISCO', 122)];
  texts.forEach(put);
  samplePanel.forEach((text, i) => {
    const s = i < 2 ? -1 : 1;
    for (const m of inscribe([{ text }], 7, 1.45, '', 130 + i)) {
      if (!m.dust) b.add(s * 3.05 + m.x - 0.725, (i % 2 ? 4.1 : 6.25) - m.y + m.up, PANEL.z + 0.06, m.w, m.h, m.light * 1.2, i === 3 ? 1 : 0, 0, 0, 1);
    }
  });

  /** Traço entre dois pontos do plano da frente */
  const stroke = (p: P2, q: P2, z: number, l: number, dens = 95, size = 1, red = 0): void => {
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const steep = Math.abs(q[1] - p[1]) > Math.abs(q[0] - p[0]);
    for (let k = 0; k < len * dens; k++) {
      const t = rnd();
      b.add(mix(p[0], q[0], t), mix(p[1], q[1], t), z, (steep ? 0.016 : 0.028) * size, (steep ? 0.06 : 0.022) * size, l * span(0.7, 1.1), red);
    }
  };
  /** Contorno fechado, com o miolo mal aceso: é assim que se desenha cada aparelho */
  const shape = (pts: P2[], z: number, edge: number, fill = 0, dens = 95): void => {
    pts.forEach((p, i) => stroke(p, pts[(i + 1) % pts.length], z, edge, dens));
    if (!fill) return;
    const xs = pts.map((p) => p[0]);
    const ys = pts.map((p) => p[1]);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    for (let k = 0; k < (x1 - x0) * (y1 - y0) * 1500; k++) {
      const x = span(x0, x1);
      const y = span(y0, y1);
      let inside = false;
      pts.forEach((p, i) => {
        const q = pts[(i + 1) % pts.length];
        if (p[1] > y !== q[1] > y && x < ((q[0] - p[0]) * (y - p[1])) / (q[1] - p[1]) + p[0]) inside = !inside;
      });
      if (inside) b.add(x, y, z - 0.01, 0.02, 0.045, fill * span(0.5, 1.1));
    }
  };
  const ring = (cx: number, cy: number, z: number, rx: number, ry: number, n: number, l: number, size = 1): void => {
    for (let k = 0; k < n; k++) {
      const a = rnd() * Math.PI * 2;
      b.add(cx + rx * Math.cos(a), cy + ry * Math.sin(a), z, 0.022 * size, 0.026 * size, l * span(0.7, 1.1));
    }
  };
  /**
   * Vidro de laboratório: perfil de meio lado (raio, altura), líquido até `level`
   * e bolhas subindo.
   */
  const glass = (cx: number, y0: number, z: number, profile: P2[], level: number, liquid: number, bubbles = 6): void => {
    const top = profile[profile.length - 1];
    for (const s of [-1, 1]) for (let i = 1; i < profile.length; i++) stroke([cx + s * profile[i - 1][0], y0 + profile[i - 1][1]], [cx + s * profile[i][0], y0 + profile[i][1]], z, 1.15, 120);
    stroke([cx - profile[0][0], y0], [cx + profile[0][0], y0], z, 1.2, 120);
    ring(cx, y0 + top[1], z, top[0], 0.018, 26, 1.4);
    const radius = (y: number): number => {
      const i = Math.max(1, profile.findIndex((p) => p[1] >= y));
      const [p, q] = [profile[i - 1], profile[i]];
      return mix(p[0], q[0], (y - p[1]) / (q[1] - p[1] || 1));
    };
    for (let k = 0; k < level * 2 * profile[0][0] * 4200; k++) {
      const y = level * rnd();
      b.add(cx + span(-0.92, 0.92) * radius(y), y0 + y, z - 0.01, 0.018, 0.035, liquid * span(0.4, 1.1) * mix(0.6, 1.1, y / level));
    }
    ring(cx, y0 + level, z, radius(level) * 0.94, 0.014, 34, 1.7);
    for (let k = 0; k < bubbles; k++) flow.add(cx + span(-0.5, 0.5) * radius(level), y0 + 0.02, z + 0.01, 0.018, 0.018, 1.8, [0, level - 0.03, 0], span(0.15, 0.4), rnd(), 'run');
  };
  const keep = b.count;
  texts.forEach(dust);
  b.part('texto');

  /* Soro, à direita, e monitor cardíaco, à esquerda ------------------------------------- */
  const poles: [number, number][] = [[2.05, 2.25], [-2.05, 1.45]];
  for (const [x, top] of poles) {
    stroke([x, 0.1], [x, top], 4.6, 1.2, 130);
    stroke([x + 0.03, 0.1], [x + 0.03, top], 4.6, 0.6, 90);
    for (const dx of [-0.24, 0, 0.24]) {
      stroke([x, 0.16], [x + dx, 0.06], 4.6 + (dx ? 0 : 0.24), 1.1, 130);
      ring(x + dx, 0.04, 4.6 + (dx ? 0 : 0.24), 0.04, 0.04, 26, 1);
    }
  }
  const IV = 2.05;
  stroke([IV - 0.24, 2.25], [IV + 0.24, 2.25], 4.6, 1.3, 130);
  for (const s of [-1, 1]) {
    const cx = IV + s * 0.17;
    shape([[cx - 0.1, 1.83], [cx - 0.03, 1.78], [cx + 0.03, 1.78], [cx + 0.1, 1.83], [cx + 0.1, 2.14], [cx + 0.05, 2.18], [cx - 0.05, 2.18], [cx - 0.1, 2.14]], 4.62, 1.35, 0.25, 130);
    for (let k = 0; k < 130; k++) b.add(cx + span(-0.09, 0.09), span(1.83, 2.02), 4.63, 0.016, 0.03, span(0.5, 1.2));
    for (let k = 0; k < 7; k++) flow.add(cx, 1.77, 4.63, 0.016, 0.035, 2, [0, -0.36, 0], 0.55, k / 7, 'run');
  }
  // Mangueira, enrolada na haste.
  for (let k = 0; k < 190; k++) {
    const t = rnd();
    b.add(IV - 0.17 * (1 - t) - 0.16 * Math.sin(Math.PI * t), mix(1.42, 1.15, t) - 0.42 * Math.sin(Math.PI * t), 4.64, 0.014, 0.035, 0.85);
  }
  const MX = -2.05;
  box(MX - 0.42, MX + 0.42, 1.42, 2.04, 4.5, 4.66);
  shape([[MX - 0.42, 1.42], [MX + 0.42, 1.42], [MX + 0.42, 2.04], [MX - 0.42, 2.04]], 4.68, 1.3, 0, 130);
  const beat = (t: number): number => {
    const f = (t * 3) % 1;
    return f < 0.3 ? 0 : f < 0.36 ? 0.03 : f < 0.42 ? -0.04 : f < 0.5 ? 0.17 * (1 - Math.abs(f - 0.46) / 0.04) : f < 0.56 ? -0.05 : f < 0.72 ? 0.035 * Math.sin(((f - 0.56) / 0.16) * Math.PI) : 0;
  };
  for (let k = 0; k < 520; k++) {
    const t = rnd();
    const wave = k % 3;
    const y = wave < 2 ? 1.79 + beat(t) : 1.55 + 0.045 * Math.sin(t * 19);
    b.add(MX - 0.37 + 0.74 * t, y, 4.69, 0.014, 0.024, wave < 2 ? 2 : 0.9, 0, 0, wave < 2 ? 1 : 0);
  }
  for (let k = 0; k < 40; k++) flow.add(MX - 0.37, span(1.62, 1.98), 4.7, 0.016, 0.04, 1.2, [0.74, 0, 0], 0.3, 0.01 * rnd(), 'run');
  b.part('soro e monitor');

  /* Bancadas --------------------------------------------------------------------------------- */
  const { y: T, z0: F, z1: K } = BENCH;
  for (const s of [-1, 1]) {
    const lo = Math.min(s * BENCH.x0, s * BENCH.x1);
    const hi = Math.max(s * BENCH.x0, s * BENCH.x1);
    box(lo, hi, 0, T - 0.02, K, F);
    // Gavetas de concreto, com puxador.
    quad([lo, 0, F + 0.02], [hi, 0, F + 0.02], [hi, T, F + 0.02], [lo, T, F + 0.02], 6500, 0.9, (u, v) => {
      const fu = (u / 0.9375) % 1;
      const fv = ((v - 0.1) / 0.28) % 1;
      if (v < 0.1 || fu < 0.03 || fv < 0.08) return 0;
      return 0.16 + 0.3 * hash2(Math.floor(u / 0.9375) + s * 5, Math.floor((v - 0.1) / 0.28));
    });
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) stroke([lo + (i + 0.36) * 0.9375, 0.3 + j * 0.28], [lo + (i + 0.64) * 0.9375, 0.3 + j * 0.28], F + 0.05, 1.7, 170);
    for (let k = 0; k < 2200; k++) b.add(span(lo, hi), T, span(K, F), 0.03, 0.02, 0.5 * span(0.3, 1));
    stroke([lo, T], [hi, T], F + 0.04, 1.8, 170, 1.2);
    stroke([s * BENCH.x0, 0], [s * BENCH.x0, T], F + 0.03, 1.2, 130);
  }
  /** Aparelhos maiores que o natural: a sala é grande, e eles têm de se ler de longe */
  const M = 1.36;
  const zf = F - 0.25; // fila da frente
  const zb = F - 0.6; // fila de trás

  /** Microscópio de perfil; `s` diz para que lado ele olha. */
  const microscope = (cx: number, s: number, k: number): void => {
    const at = (pts: P2[]): P2[] => pts.map(([x, y]) => [cx + s * x * k, T + y * k]);
    shape(at([[-0.32, 0], [0.32, 0], [0.32, 0.08], [-0.32, 0.08]]), zf, 1.6, 0.6, 130);
    shape(at([[0.16, 0.08], [0.29, 0.08], [0.32, 0.45], [0.22, 0.69], [0.09, 0.73], [0.09, 0.62], [0.15, 0.55], [0.19, 0.42]]), zf, 1.5, 0.45, 130);
    shape(at([[-0.26, 0.29], [0.2, 0.29], [0.2, 0.34], [-0.26, 0.34]]), zf + 0.01, 1.7, 0.7, 130);
    shape(at([[-0.11, 0.37], [-0.05, 0.37], [-0.02, 0.51], [-0.14, 0.51]]), zf, 1.5, 0.6, 130);
    shape(at([[-0.16, 0.51], [0.1, 0.51], [0.1, 0.74], [-0.16, 0.74]]), zf, 1.5, 0.5, 130);
    shape(at([[-0.02, 0.74], [0.09, 0.74], [0.27, 0.93], [0.19, 1]]), zf, 1.6, 0.5, 130);
    ring(cx + s * 0.22 * k, T + 0.22 * k, zf + 0.02, 0.06 * k, 0.06 * k, 90, 1.7);
    ring(cx + s * 0.22 * k, T + 0.22 * k, zf + 0.02, 0.025 * k, 0.025 * k, 30, 1.2);
    // A luz que atravessa a lâmina.
    for (let i = 0; i < 150; i++) b.add(cx + s * (-0.08 + span(-0.05, 0.05)) * k, T + span(0.1, 0.36) * k, zf, 0.014, 0.05, span(1.2, 3));
  };
  /** Suporte com tubos de ensaio */
  const rack = (cx: number, n: number): void => {
    const w = n * 0.105 * M;
    for (const y of [0.13, 0.36]) shape([[cx - w / 2 - 0.05, T + y], [cx + w / 2 + 0.05, T + y], [cx + w / 2 + 0.05, T + y + 0.03], [cx - w / 2 - 0.05, T + y + 0.03]], zf + 0.05, 1.3, 0.4);
    for (const s of [-1, 1]) stroke([cx + s * (w / 2 + 0.05), T], [cx + s * (w / 2 + 0.05), T + 0.4], zf + 0.05, 1.3, 130);
    for (let i = 0; i < n; i++) glass(cx + (i - (n - 1) / 2) * 0.105 * M, T + 0.03, zf, [[0.027, 0], [0.047, 0.04], [0.047, 0.6], [0.055, 0.61]], 0.16 + 0.33 * hash2(i, n), 0.7 + 1.1 * hash2(i + 5, n), 2);
  };
  const FLASK: P2[] = [[0.27, 0], [0.28, 0.04], [0.085, 0.46], [0.085, 0.62], [0.11, 0.65]];
  const BEAKER: P2[] = [[0.18, 0], [0.19, 0.03], [0.19, 0.48], [0.21, 0.51]];

  // Esquerda: microscópio, tubos e balões.
  microscope(-3.3, 1, 1.5);
  rack(-4.38, 7);
  glass(-5.27, T, zf, FLASK, 0.26, 1.2, 12);
  glass(-5.78, T, zf, BEAKER, 0.3, 0.75, 8);
  for (let i = 0; i < 5; i++) stroke([-5.93, T + 0.1 + i * 0.07], [-5.85 + (i % 2) * 0.04, T + 0.1 + i * 0.07], zf + 0.01, 1.5, 200);
  glass(-6.24, T, zf, FLASK.map(([r, y]) => [r * 0.8, y * 0.8]), 0.14, 1.5, 6);

  // Direita: destilação, centrífuga e a tela da análise.
  {
    const cx = 3.3;
    const cy = T + 0.5 * M;
    ring(cx, cy, zf, 0.2 * M, 0.2 * M, 300, 1.4);
    for (let k = 0; k < 700; k++) {
      const a = Math.PI * (1 + rnd());
      const r = 0.185 * M * Math.sqrt(rnd());
      b.add(cx + r * Math.cos(a), cy + r * Math.sin(a), zf - 0.01, 0.018, 0.034, 1.3 * span(0.4, 1));
    }
    for (let k = 0; k < 16; k++) flow.add(cx + span(-0.09, 0.09) * M, cy - 0.15 * M, zf + 0.01, 0.02, 0.02, 2, [0, 0.14 * M, 0], span(0.3, 0.7), rnd(), 'run');
    for (const s of [-1, 1]) stroke([cx + s * 0.05 * M, cy + 0.19 * M], [cx + s * 0.05 * M, cy + 0.46 * M], zf, 1.2, 130);
    // Condensador: tubo dentro de tubo, descendo até o béquer.
    for (const [d, l] of [[-0.075, 0.9], [-0.025, 1.4], [0.025, 1.4], [0.075, 0.9]]) stroke([cx + 0.05 * M, cy + 0.36 * M + d], [cx + 0.86 * M, cy + 0.02 * M + d], zf, l, 120);
    for (let k = 0; k < 9; k++) flow.add(cx + 0.06 * M, cy + 0.36 * M, zf + 0.01, 0.026, 0.026, 2, [0.8 * M, -0.34 * M, 0], 0.22, k / 9, 'run');
    glass(cx + 0.9 * M, T, zf, BEAKER.map(([r, y]) => [r * 0.9, y * 0.95]), 0.2, 1.1, 5);
    // Tripé e chama.
    stroke([cx - 0.24 * M, T + 0.29 * M], [cx + 0.24 * M, T + 0.29 * M], zf, 1.4, 130);
    for (const s of [-1, 1]) stroke([cx + s * 0.18 * M, T + 0.29 * M], [cx + s * 0.25 * M, T], zf, 1.2, 130);
    shape([[cx - 0.04, T], [cx + 0.04, T], [cx + 0.04, T + 0.17], [cx - 0.04, T + 0.17]], zf, 1.2, 0.5, 130);
    for (let k = 0; k < 50; k++) flow.add(cx + span(-0.03, 0.03), T + 0.17, zf, 0.016, span(0.03, 0.07), 2.4, [span(-0.02, 0.02), 0.2, 0], span(1.2, 2.2), rnd(), 'run');
  }
  {
    const cx = 5.2;
    box(cx - 0.38, cx + 0.38, T, T + 0.48, zb - 0.1, zf - 0.04);
    shape([[cx - 0.4, T], [cx + 0.4, T], [cx + 0.38, T + 0.4], [cx + 0.26, T + 0.56], [cx - 0.26, T + 0.56], [cx - 0.38, T + 0.4]], zf, 1.5, 0.35, 130);
    stroke([cx - 0.38, T + 0.36], [cx + 0.38, T + 0.36], zf + 0.01, 1.2, 130);
    ring(cx - 0.16, T + 0.18, zf + 0.01, 0.085, 0.085, 100, 1.6);
    for (let i = 0; i < 3; i++) shape([[cx + 0.05 + i * 0.1, T + 0.14], [cx + 0.11 + i * 0.1, T + 0.14], [cx + 0.11 + i * 0.1, T + 0.22], [cx + 0.05 + i * 0.1, T + 0.22]], zf + 0.01, 1.4);
  }
  {
    const cx = 5.98;
    const y = T + 0.2;
    box(cx - 0.5, cx + 0.5, y, y + 0.8, zb - 0.05, zb + 0.04);
    shape([[cx - 0.5, y], [cx + 0.5, y], [cx + 0.5, y + 0.8], [cx - 0.5, y + 0.8]], zb + 0.06, 1.5, 0, 140);
    stroke([cx, T], [cx, y], zb + 0.06, 1.2, 200);
    stroke([cx - 0.22, T + 0.01], [cx + 0.22, T + 0.01], zb + 0.06, 1.4, 160);
    for (let i = 0; i < 12; i++) {
      const h = 0.1 + 0.48 * Math.exp(-(((i - 6.5) / 3) ** 2)) * (0.75 + 0.4 * hash2(i, 3));
      for (let k = 0; k < 100 * h + 8; k++) b.add(cx - 0.4 + i * 0.073 + span(-0.02, 0.02), y + 0.07 + h * rnd(), zb + 0.07, 0.014, 0.03, span(0.7, 1.6));
    }
  }
  b.part('bancadas');

  /* Painel do microscópio: lê, separa cada célula e marca a de risco ----------------------------- */
  {
    const { x: px, y0, y1, z, r: FR } = PANEL;
    const cy = (y0 + y1) / 2;
    const front = z + 0.04;
    box(-px, px, y0, y1, z - 0.4, z);
    box(-px + 0.5, px - 0.5, 0, y0, z - 0.4, z - 0.1);
    for (const y of [y0, y1]) stroke([-px, y], [px, y], front, 1.4, 130, 1.7);
    for (const s of [-1, 1]) {
      stroke([s * px, y0], [s * px, y1], front, 1.4, 90, 1.7);
      ridge([s * 2.6, y1, z - 0.2], [s * 2.6, H, z - 0.2], 200, 0.8, 0.3, 0.25);
    }
    ring(0, cy, front, FR, FR, 1100, 1.5, 1.6);
    ring(0, cy, front, FR + 0.1, FR + 0.1, 320, 0.6, 1.5);
    // Células, sem se encostar; a de risco vem primeiro.
    const blobs: { x: number; y: number; r: number; seed: number }[] = [{ x: 0.62, y: cy + 0.55, r: 0.46, seed: 1 }];
    for (let tries = 0; tries < 900 && blobs.length < 19; tries++) {
      const r = span(0.2, 0.42);
      const a = rnd() * Math.PI * 2;
      const d = (FR - r - 0.12) * Math.sqrt(rnd());
      const c = { x: d * Math.cos(a), y: cy + d * Math.sin(a), r, seed: tries + 2 };
      if (blobs.every((o) => Math.hypot(o.x - c.x, o.y - c.y) > o.r + c.r + 0.1)) blobs.push(c);
    }
    const edge = (o: (typeof blobs)[number], a: number): number => o.r * (1 + 0.11 * Math.sin(3 * a + o.seed) + 0.06 * Math.sin(5 * a + o.seed * 2.3));
    for (let k = 0; k < 5200; k++) {
      const a = rnd() * Math.PI * 2;
      const d = (FR - 0.04) * Math.sqrt(rnd());
      const x = d * Math.cos(a);
      const y = d * Math.sin(a);
      const l = 0.24 * noise2(x * 3 + 20, y * 3 + 20);
      if (rnd() < 0.1 + 2.4 * l) b.add(x, cy + y, front, 0.03, 0.03, l);
    }
    blobs.forEach((o, i) => {
      const risk = i === 0;
      for (let k = 0; k < 900 * o.r; k++) {
        const a = rnd() * Math.PI * 2;
        b.add(o.x + edge(o, a) * Math.cos(a), o.y + edge(o, a) * Math.sin(a), front + 0.02, 0.034, 0.034, risk ? 1.5 : 1.35, risk ? 1 : 0);
      }
      for (let k = 0; k < 2600 * o.r * o.r; k++) {
        const a = rnd() * Math.PI * 2;
        const t = Math.sqrt(rnd());
        const x = o.x + t * edge(o, a) * Math.cos(a);
        const y = o.y + t * edge(o, a) * Math.sin(a);
        const core = Math.hypot(x - o.x - 0.1 * o.r, y - o.y) < 0.36 * o.r;
        b.add(x, y, front + 0.01, 0.03, 0.03, core ? 1.5 : 0.5 * span(0.4, 1));
      }
      if (i > 6) return;
      // Caixa de detecção, só as quinas.
      const h = o.r * 1.24;
      for (const sx of [-1, 1]) {
        for (const sy of [-1, 1]) {
          const c: P2 = [o.x + sx * h, o.y + sy * h];
          stroke(c, [c[0] - sx * h * 0.4, c[1]], front + 0.03, 1.4, 110, 1.4, risk ? 1 : 0);
          stroke(c, [c[0], c[1] - sy * h * 0.4], front + 0.03, 1.4, 110, 1.4, risk ? 1 : 0);
        }
      }
    });
    // Leituras dos lados: barras debaixo de cada nome.
    for (const s of [-1, 1]) {
      for (const top of [5.75, 3.6]) {
        for (let i = 0; i < 6; i++) {
          const w = 1.4 * (0.25 + 0.75 * hash2(i + s * 4, top * 3));
          stroke([s * 3.05 - 0.7, top - i * 0.2], [s * 3.05 - 0.7 + w, top - i * 0.2], front, 0.75, 60, 1.6);
        }
      }
    }
    // Linha de leitura, varrendo a lâmina.
    for (let k = 0; k < 220; k++) flow.add(span(-px + 0.15, px - 0.15), y1 - 0.1, front + 0.05, 0.05, 0.03, span(0.7, 1.6), [0, y0 - y1 + 0.2, 0], 0.12, 0.004 * rnd(), 'run');
  }
  b.part('painel');

  /* Estantes de remédio, do chão ao teto ------------------------------------------------------------ */
  /** `n` diz quanto detalhe cada frasco leva */
  const shelves = (f: Face, w: number, n: number, salt: number, hidden: (u: number, y: number) => boolean): void => {
    const lay = (u: number, y: number, wide: number, tall: number, l: number): void => {
      if (hidden(u, y)) return;
      const [x, z] = onFace(f, u, 0.04);
      b.add(x, y, z, wide, tall, l);
    };
    const across = (u0: number, u1: number, y: number, l: number): void => {
      for (let k = 0; k < (u1 - u0) * 46 * n; k++) lay(span(u0, u1), y, 0.034, 0.026, l * span(0.7, 1.1));
    };
    const up = (u: number, y0: number, y1: number, l: number): void => {
      for (let k = 0; k < (y1 - y0) * 30 * n; k++) lay(u, span(y0, y1), 0.022, 0.07, l * span(0.7, 1.1));
    };
    for (let u = -w / 2; u <= w / 2 + 0.01; u += SHELF.w) up(u, 0, H, 0.6);
    for (let row = 0; row * SHELF.h < H - 0.6; row++) {
      const y = 0.16 + row * SHELF.h;
      const far = mix(1, 0.42, smoothstep(2, H, y));
      across(-w / 2, w / 2, y, 1.15 * far);
      for (let u = -w / 2 + 0.14; u < w / 2 - 0.3; ) {
        const id = hash2(Math.round(u * 50) + salt, row * 7 + salt);
        const kind = hash2(row * 5 + salt, Math.round(u * 40));
        const wide = 0.15 + 0.17 * id;
        const c = u + wide / 2;
        u += wide + 0.05 + (id > 0.86 ? 0.45 : 0.05 * kind);
        const mod = (((c + w / 2) % SHELF.w) + SHELF.w) % SHELF.w;
        if (mod < wide / 2 + 0.05 || mod > SHELF.w - wide / 2 - 0.05) continue;
        const l = far * (0.45 + 0.85 * hash2(Math.round(c * 30), row + salt));
        const y0 = y + 0.03;
        if (kind < 0.45) {
          // Frasco: corpo, ombro, tampa e rótulo.
          const tall = 0.28 + 0.2 * id;
          for (const s of [-1, 1]) up(c + (s * wide) / 2, y0, y0 + tall, l);
          across(c - wide / 2, c + wide / 2, y0 + tall, l);
          across(c - wide * 0.3, c + wide * 0.3, y0 + tall + 0.12, l * 1.5);
          across(c - wide * 0.3, c + wide * 0.3, y0 + tall + 0.07, l * 1.5);
          for (let k = 0; k < 13 * n; k++) lay(c + span(-0.42, 0.42) * wide, y0 + tall * span(0.25, 0.65), 0.03, 0.04, l * 0.95);
        } else if (kind < 0.78) {
          // Caixa, com a cruz.
          const tall = 0.24 + 0.34 * id;
          for (const s of [-1, 1]) up(c + (s * wide) / 2, y0, y0 + tall, l);
          across(c - wide / 2, c + wide / 2, y0 + tall, l * 1.2);
          for (let k = 0; k < 7 * n; k++) {
            lay(c + span(-0.055, 0.055), y0 + tall * 0.55, 0.026, 0.03, l * 1.7);
            lay(c, y0 + tall * 0.55 + span(-0.055, 0.055), 0.026, 0.03, l * 1.7);
          }
        } else {
          // Pote de comprimidos.
          const tall = 0.3 + 0.12 * id;
          for (const s of [-1, 1]) up(c + (s * wide) / 2, y0, y0 + tall, l * 0.8);
          across(c - wide * 0.55, c + wide * 0.55, y0 + tall + 0.04, l * 1.5);
          for (let k = 0; k < 20 * n; k++) lay(c + span(-0.42, 0.42) * wide, y0 + tall * 0.7 * rnd(), 0.036, 0.026, l * span(0.5, 1.4));
        }
      }
    }
  };
  box(-X - 2, X + 2, 0, H + 1, far - 2, far);
  shelves({ x: 0, z: far, yaw: 0 }, SHELF.w * 6, 0.9, 11, (u, y) => Math.abs(u) < PANEL.x + 0.35 && y < PANEL.y1 + 0.35);
  for (const s of [-1, 1]) {
    box(Math.min(s * X, s * (X + 2)), Math.max(s * X, s * (X + 2)), 0, H + 1, far - 2, near);
    shelves({ x: s * X, z: 3.8, yaw: (-s * Math.PI) / 2 }, SHELF.w * 7, 0.8, 20 + s, () => false);
  }
  b.part('estantes');

  /* Teto: vigas pesadas e duas calhas de luz fria -------------------------------------------------------- */
  box(-X - 2, X + 2, H, H + 2, far - 2, near);
  for (const z of [11, 6.5, 2.6, -2.4, -6.8]) {
    const low = H - 1.15;
    box(-X, X, low, H, z - 0.9, z);
    quad([-X, low, z + 0.02], [X, low, z + 0.02], [X, H, z + 0.02], [-X, H, z + 0.02], 4200, 1.5, (u, v) => 0.6 * block(u, v, 1.6, 1.15, 61 + z));
    ridge([-X, low, z], [X, low, z], 1100, 1.1, 1.1, 0.06);
    ridge([-X, low, z - 0.9], [X, low, z - 0.9], 600, 0.7, 0.7, 0.05);
  }
  for (const s of [-1, 1]) {
    for (const dx of [-0.16, 0.16]) ridge([s * 3.7 + dx, H - 1.3, near - 4], [s * 3.7 + dx, H - 1.3, far], 900, 0.8, 0.8, 0.04);
    for (let k = 0; k < 2800; k++) {
      const z = span(far, near - 4);
      if ((z + 40) % 2.2 < 0.35 || hash2(Math.floor((z + 40) / 2.2), s + 3) < 0.22) continue;
      b.add(s * 3.7 + span(-0.12, 0.12), H - 1.32, z, 0.06, 0.03, span(1.2, 2.6));
    }
  }
  b.part('teto');

  stoneBodies(b, boxes, kit, H);
  b.part('pedras');

  /* Piso: azulejo miúdo, com a luz do painel que se espalha até quem entra --------------------------------------------------- */
  const pool = (x: number, z: number): number => Math.exp(-((x / 3.4) ** 2)) * smoothstep(12, PANEL.z, z);
  b.scatter(X * 2 * (near - far), 58, () => {
    const x = span(-X, X);
    const z = span(far, near);
    const jx = Math.abs(x / 0.7 - Math.round(x / 0.7)) * 0.7;
    const jz = Math.abs(z / 0.7 - Math.round(z / 0.7)) * 0.7;
    const lit = 1 + 3.5 * pool(x, z);
    return [x, 0, z, jx < 0.014 || jz < 0.014 ? 0 : 0.11 * lit * hash2(Math.floor(x / 0.7) + 50, Math.floor(z / 0.7) + 80) * (0.4 + 0.6 * noise2(x * 2, z * 2))];
  }, 0.9);
  for (let i = -18; i <= 18; i++) ridge([i * 0.7, 0, near], [i * 0.7, 0, far], 260, 0.35, 0.35, 0.02);
  for (let z = 16.8; z > far; z -= 0.7) ridge([-X, 0, z], [X, 0, z], 240, 0.35, 0.35, 0.02);
  b.part('piso');

  return b.finish(keep, { water: FLOOR, fog: 0.0115, boxes, tubes: [], flow: flow.finish() });
}
