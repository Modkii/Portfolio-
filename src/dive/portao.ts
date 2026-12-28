/**
 * Sala do PortãoZero: o saguão de uma rodoviária. No meio, os guichês de vidro;
 * atrás deles, os ônibus parados nas plataformas, de farol aceso, com o Portão 0
 * no eixo de quem olha. Teto em grelha de concreto, pilares que se abrem no alto
 * e chão polido, que devolve o reflexo de tudo. Entra-se em z = 18.
 *
 * O concreto aqui é mais leve que no resto: o lugar tem de parecer de verdade.
 */
import { Builder, Flow, onFace, type Face, type OccluderBox, type Room } from './builder';
import { inscribe, type Line } from './inscription';
import { block, makeKit } from './kit';
import { hash2, mix, mulberry32, noise2, smoothstep } from './noise';
import { stoneBodies, stoneFaces, stoneText } from './stones';
import { departures, portaoLeft, portaoRight } from './texts';

const ROOM = { x: 15, near: 20, far: -27, h: 13.6 };
/** Chão polido: o espelho fica rente a ele */
const FLOOR = -0.03;
/** Grelha do teto: passo, e quanto as nervuras descem */
const GRID = { step: 2.8, drop: 0.95, half: 0.2 };
/** Guichês: do meio para fora, fundura, balcão e testeira */
const BOOTH = { x0: 1.55, x1: 5, z: -3.5, d: 0.8, counter: 1.05, y0: 3.85, y1: 4.5 };
/** Ônibus: largura, altura, comprimento e onde param */
const BUS = { w: 2.9, h: 4.1, len: 12, z: -8.3, gap: 3.95 };
/** Painel de partidas, pendurado no meio */
const BOARD = { x: 3.7, y0: 5.3, y1: 8.85, z: -3.7 };
/** Pilares: finos no pé, abertos no teto */
const PILLARS: [number, number][] = [[8.3, 4.4], [7.5, -6.6], [13, -14]];

export function buildPortao(seed = 2025): Room {
  const rnd = mulberry32(seed);
  const b = new Builder(rnd, 360_000);
  const flow = new Flow(rnd, 40_000);
  const boxes: OccluderBox[] = [];
  const kit = makeKit(b, boxes);
  const { span, box, put, dust, ridge, quad } = kit;
  const { x: X, near, far, h: H } = ROOM;
  /** Letreiro aceso, centrado em x, com o topo em y. */
  const sign = (lines: Line[], cols: number, width: number, at: (u: number) => [number, number], y: number, light: number, seed: number): void => {
    for (const m of inscribe(lines, cols, width, '', seed)) {
      if (m.dust) continue;
      const [x, z] = at(m.x - width / 2);
      b.add(x, y - m.y + m.up, z, m.w, m.h, m.light * light, 0, 0, 0, 1);
    }
  };

  /* Texto e letreiros: nunca são rareados no celular ------------------------------ */
  const texts = [stoneText(stoneFaces[0], portaoLeft, 'EMBARQUE', 111), stoneText(stoneFaces[1], portaoRight, 'PLATAFORMA', 112)];
  texts.forEach(put);
  sign(departures, 26, BOARD.x * 2 - 0.5, (u) => [u, BOARD.z + 0.05], BOARD.y1 - 0.12, 1.15, 5);
  const booths = [-1, 1].flatMap((s) => [0, 1].map((i) => ({ s, i, x: s * (BOOTH.x0 + ((BOOTH.x1 - BOOTH.x0) * (i + 0.5)) / 2) })));
  booths.sort((p, q) => p.x - q.x).forEach((o, n) => sign([{ text: `GUICHÊ ${n + 1}` }], 8, 1.35, (u) => [o.x + u, BOOTH.z + 0.05], BOOTH.y1 - 0.1, 1.2, 20 + n));
  sign([{ text: 'PORTÃO 0' }], 8, 2.5, (u) => [u, BOOTH.z + 0.05], BOOTH.y1 + 0.02, 1.7, 31);

  const buses = [0, -1, 1, -2, 2].map((n) => ({ n, f: { x: n * BUS.gap, z: BUS.z + 0.5 * Math.abs(n), yaw: -n * 0.09 } as Face }));
  const names = ['PORTÃO 0', 'EXPRESSO', 'LEITO', 'EXTRA', 'RESERVADO'];
  buses.forEach(({ f }, i) => sign([{ text: names[i] }], 9, 1.9, (u) => onFace(f, u + (0.9 * (9 - names[i].length) * 1.9) / 18, 0.05), BUS.h - 0.14, 1.7, 40 + i));
  const keep = b.count;
  texts.forEach(dust);
  b.part('texto');

  /* Ônibus ---------------------------------------------------------------------------- */
  const W = BUS.w / 2;
  for (const { n, f } of buses) {
    const [cx, cz] = onFace(f, 0, -BUS.len / 2);
    boxes.push({ min: [cx - W, 0.4, cz - BUS.len / 2], max: [cx + W, BUS.h, cz + BUS.len / 2], yaw: f.yaw });
    const lay = (face: Face, u: number, y: number, w: number, h: number, l: number, out = 0.03): void => {
      const [x, z] = onFace(face, u, out);
      b.add(x, y, z, w, h, l);
    };
    /** Linha deitada ou em pé numa face do ônibus */
    const line = (face: Face, u0: number, y0: number, u1: number, y1: number, n: number, l: number, out = 0.03): void => {
      const flat = Math.abs(u1 - u0) > Math.abs(y1 - y0);
      for (let k = 0; k < n; k++) {
        const t = rnd();
        lay(face, mix(u0, u1, t), mix(y0, y1, t), flat ? 0.045 : 0.03, flat ? 0.035 : 0.1, l * span(0.7, 1.05), out);
      }
    };
    // Frente: contorno, para-brisa, letreiro, grade, para-choque.
    for (const s of [-1, 1]) {
      line(f, s * W, 0.45, s * W, BUS.h - 0.25, 300, 1.6);
      line(f, s * (W - 0.2), 1.45, s * (W - 0.12), 3.3, 150, 0.8);
      line(f, s * W, BUS.h - 0.25, s * (W - 0.25), BUS.h, 40, 1.1);
    }
    line(f, -W + 0.25, BUS.h, W - 0.25, BUS.h, 240, 1.8);
    line(f, -W + 0.14, 3.36, W - 0.14, 3.36, 190, 1.3);
    line(f, -W + 0.2, 1.42, W - 0.2, 1.42, 210, 1.4);
    line(f, 0, 1.45, 0, 3.32, 70, 0.5);
    line(f, -W, 0.46, W, 0.46, 220, 1.3);
    for (let k = 0; k < 5; k++) line(f, -0.75, 0.74 + k * 0.12, 0.75, 0.74 + k * 0.12, 60, 0.5);
    for (let k = 0; k < 1100; k++) {
      // Vidro: reflexos em diagonal, e a luz do salão lá dentro, no alto.
      const u = span(-W + 0.2, W - 0.2);
      const y = span(1.48, 3.3);
      const sheen = Math.abs(((u + y * 0.55 + n) % 1.5) - 0.5) < 0.2 ? 0.6 : 0.09;
      const l = sheen + 0.7 * smoothstep(2.75, 3.25, y);
      if (rnd() < 0.05 + 1.5 * l) lay(f, u, y, 0.032, span(0.05, 0.11), l);
    }
    for (let k = 0; k < 900; k++) {
      const u = span(-W, W);
      const y = span(0.5, 1.4);
      if (Math.abs(u) < 0.8 && y > 0.7) continue;
      const l = 0.55 * (0.5 + 0.5 * noise2(u * 2 + n, y * 2));
      if (rnd() < 0.1 + 1.6 * l) lay(f, u, y, 0.034, 0.06, l);
    }
    for (const s of [-1, 1]) {
      // Farol, seta e a poça de luz no chão.
      for (let k = 0; k < 190; k++) {
        const a = span(0, Math.PI * 2);
        const r = Math.sqrt(rnd());
        lay(f, s * 1.12 + 0.24 * r * Math.cos(a), 0.92 + 0.15 * r * Math.sin(a), 0.045, 0.06, 3.2 - 1.2 * r, 0.05);
      }
      for (let k = 0; k < 620; k++) {
        const out = 0.3 + 4.2 * rnd() ** 1.4;
        const u = s * 1.05 + span(-1, 1) * (0.25 + 0.3 * out);
        const [x, z] = onFace(f, u, out);
        b.add(x, 0, z, 0.05, 0.02, 1.2 * Math.exp(-out / 2) * span(0.4, 1));
      }
      // Retrovisor, pendurado na frente.
      const [mx, mz] = onFace(f, s * (W + 0.24), 0.32);
      box(mx - 0.1, mx + 0.1, 2.3, 3.05, mz - 0.08, mz + 0.08);
      for (let k = 0; k < 60; k++) b.add(mx + span(-0.12, 0.12), span(2.3, 3), mz + 0.1, 0.03, 0.07, 0.75);
      line(f, s * (W - 0.05), 3.3, s * (W + 0.24), 3.08, 24, 0.9, 0.2);
      // Lado: janelas acesas, faixa, rodas.
      const [sx, sz] = onFace(f, s * W, -BUS.len / 2);
      const side: Face = { x: sx, z: sz, yaw: f.yaw + (s * Math.PI) / 2 };
      const L = BUS.len / 2;
      line(side, -L, BUS.h, L, BUS.h, 420, 1.1);
      line(side, -L, 1.7, L, 1.7, 420, 0.75);
      line(side, -L, 0.5, L, 0.5, 300, 0.5);
      for (let k = 0; k < 3400; k++) {
        const u = span(-L, L);
        const y = span(0.55, BUS.h - 0.1);
        const pane = (u + L) / 1.5;
        const id = hash2(Math.floor(pane) + n * 9, s + 4);
        const glass = y > 2 && y < 3.4;
        const post = pane - Math.floor(pane) < 0.09;
        const l = glass ? (post ? 0.6 : id > 0.35 ? 0.9 * smoothstep(1.7, 3.3, y) : 0.07) : 0.24 * noise2(u, y * 2 + n);
        if (rnd() < 0.05 + 1.4 * l) lay(side, u, y, 0.036, span(0.05, 0.1), l);
      }
      for (const wheel of [-L + 2.6, L - 2.4]) {
        for (let k = 0; k < 150; k++) {
          const a = (k / 150) * Math.PI * 2;
          for (const [r, l] of [[0.52, 0.9], [0.24, 0.7]]) lay(side, wheel + r * Math.cos(a), 0.54 + r * Math.sin(a), 0.035, 0.05, l, 0.05);
        }
      }
    }
    // Vapor do motor, rente ao chão.
    for (let k = 0; k < 220; k++) {
      const [x, z] = onFace(f, span(-W, W), span(-2, 0.4));
      flow.add(x, span(0.05, 0.4), z, span(0.03, 0.06), span(0.04, 0.12), span(0.15, 0.5), [span(-0.6, 0.6), span(0.3, 1.5), span(0.2, 1.2)], span(0.1, 0.22), rnd(), 'run');
    }
  }
  // Plataformas: ilhas baixas entre um ônibus e outro, e a faixa no chão.
  for (const n of [-2.5, -1.5, -0.5, 0.5, 1.5, 2.5]) {
    const x = n * BUS.gap * 1.04;
    box(x - 0.45, x + 0.45, 0, 0.22, far + 3, BUS.z + 0.8);
    ridge([x - 0.45, 0.22, BUS.z + 0.8], [x + 0.45, 0.22, BUS.z + 0.8], 70, 1.3, 1.3, 0.05);
    for (const s of [-1, 1]) ridge([x + s * 0.45, 0.22, BUS.z + 0.8], [x + s * 0.45, 0.22, far + 3], 260, 1, 0.4, 0.05);
  }
  b.part('ônibus');

  /* Guichês --------------------------------------------------------------------------------- */
  const { z: gz, d: gd, counter: C } = BOOTH;
  box(-BOOTH.x1 - 0.2, BOOTH.x1 + 0.2, BOOTH.y0, BOOTH.y1, gz - 1.5, gz);
  quad([-BOOTH.x1 - 0.2, BOOTH.y0, gz + 0.02], [BOOTH.x1 + 0.2, BOOTH.y0, gz + 0.02], [BOOTH.x1 + 0.2, BOOTH.y1, gz + 0.02], [-BOOTH.x1 - 0.2, BOOTH.y1, gz + 0.02], 2600, 1, () => 0.12);
  ridge([-BOOTH.x1 - 0.2, BOOTH.y1, gz], [BOOTH.x1 + 0.2, BOOTH.y1, gz], 900, 1.1, 1.1, 0.05);
  ridge([-BOOTH.x1 - 0.2, BOOTH.y0, gz], [BOOTH.x1 + 0.2, BOOTH.y0, gz], 1100, 1.5, 1.5, 0.05);
  for (const s of [-1, 1]) {
    const lo = Math.min(s * BOOTH.x0, s * BOOTH.x1);
    const hi = Math.max(s * BOOTH.x0, s * BOOTH.x1);
    box(lo, hi, 0, C, gz - gd, gz);
    quad([lo, 0, gz + 0.02], [hi, 0, gz + 0.02], [hi, C, gz + 0.02], [lo, C, gz + 0.02], 6500, 1.1, (u, v) => (v < 0.12 ? 0 : 0.75 * block(u, v, 0.86, 0.46, 12 + s) + 0.08));
    ridge([lo - 0.08, C, gz + 0.06], [hi + 0.08, C, gz + 0.06], 700, 1.7, 1.7, 0.06);
    quad([s * BOOTH.x0, 0, gz], [s * BOOTH.x0, 0, gz - gd], [s * BOOTH.x0, C, gz - gd], [s * BOOTH.x0, C, gz], 500, 1, () => 0.35);
    // Caixilho: montantes e a travessa.
    for (const x of [s * BOOTH.x0, s * ((BOOTH.x0 + BOOTH.x1) / 2), s * BOOTH.x1]) for (const dx of [-0.05, 0.05]) ridge([x + dx, C, gz], [x + dx, BOOTH.y0, gz], 230, 1.1, 0.9, 0.13);
    ridge([lo, 2.75, gz], [hi, 2.75, gz], 320, 0.7, 0.7, 0.04);
  }
  for (const { x } of booths) {
    // Furo da fala, tela do caixa e luminária.
    for (let k = 0; k < 90; k++) {
      const a = (k / 90) * Math.PI * 2;
      b.add(x + 0.19 * Math.cos(a), 1.78 + 0.19 * Math.sin(a), gz + 0.01, 0.026, 0.035, 1.3);
    }
    box(x + 0.32, x + 0.72, C, C + 0.42, gz - 0.62, gz - 0.56);
    for (let k = 0; k < 130; k++) b.add(x + span(0.33, 0.71), C + 0.05 * Math.floor(span(1, 8)), gz - 0.54, 0.04, 0.03, span(0.5, 1.5));
    for (let k = 0; k < 90; k++) b.add(x + span(-0.5, 0.5), BOOTH.y0 - 0.12, gz - 0.7, 0.05, 0.05, 2.4);
    // Vidro: um reflexo fino, que não esconde os ônibus.
    for (let k = 0; k < 130; k++) {
      const y = span(C + 0.1, 2.7);
      b.add(x + 0.55 - (y - C) * 0.45 + span(-0.1, 0.1), y, gz + 0.01, 0.016, span(0.06, 0.16), 0.32);
    }
  }
  b.part('guichês');

  /* Painel de partidas --------------------------------------------------------------------------- */
  box(-BOARD.x, BOARD.x, BOARD.y0, BOARD.y1, BOARD.z - 0.35, BOARD.z);
  for (const y of [BOARD.y0, BOARD.y1]) ridge([-BOARD.x, y, BOARD.z + 0.02], [BOARD.x, y, BOARD.z + 0.02], 760, 1.2, 1.2, 0.05);
  for (const s of [-1, 1]) {
    ridge([s * BOARD.x, BOARD.y0, BOARD.z + 0.02], [s * BOARD.x, BOARD.y1, BOARD.z + 0.02], 300, 1.2, 1.2, 0.12);
    ridge([s * 2.6, BOARD.y1, BOARD.z - 0.1], [s * 2.6, H, BOARD.z - 0.1], 200, 0.8, 0.4, 0.25);
  }
  b.part('painel');

  /* Bancos, dos dois lados do corredor ------------------------------------------------------------ */
  for (const z of [5.4, 3.1, 0.8]) {
    for (const s of [-1, 1]) {
      const x0 = 1.75;
      const x1 = 5.1;
      const seats = 6;
      box(Math.min(s * x0, s * x1), Math.max(s * x0, s * x1), 0.4, 0.46, z - 0.5, z);
      for (let i = 0; i < seats; i++) {
        const w = (x1 - x0) / seats;
        const c = s * (x0 + w * (i + 0.5));
        // De costas para quem chega: vê-se o encosto.
        box(c - w * 0.43, c + w * 0.43, 0.48, 0.92, z - 0.04, z + 0.02);
        for (let k = 0; k < 210; k++) {
          const v = rnd();
          b.add(c + span(-0.42, 0.42) * w, 0.5 + 0.4 * v, z + 0.04, 0.026, 0.045, (0.1 + 0.3 * v * v) * span(0.6, 1.2));
        }
        ridge([c - w * 0.43, 0.92, z + 0.02], [c + w * 0.43, 0.92, z + 0.02], 60, 1.25, 1.25, 0.04);
      }
      ridge([s * x0, 0.44, z], [s * x1, 0.44, z], 240, 0.55, 0.55, 0.03);
      for (const x of [x0 + 0.4, x1 - 0.4]) ridge([s * x, 0, z - 0.2], [s * x, 0.42, z - 0.2], 26, 0.7, 0.7, 0.1);
    }
  }
  b.part('bancos');

  /* Totens de check-in, com o bilhete em QR --------------------------------------------------------- */
  for (const s of [-1, 1]) {
    const x = s * 3.25;
    const z = 7.1;
    box(x - 0.42, x + 0.42, 0, 1.5, z - 0.2, z);
    for (const e of [-1, 1]) ridge([x + e * 0.42, 0, z + 0.02], [x + e * 0.42, 1.5, z + 0.02], 130, 1.1, 1.1, 0.08);
    ridge([x - 0.42, 1.5, z + 0.02], [x + 0.42, 1.5, z + 0.02], 80, 1.4, 1.4, 0.04);
    const N = 17;
    for (let i = 0; i < N; i++) {
      for (let j = 0; j < N; j++) {
        // Os três quadrados de canto, e o resto sorteado: parece um QR, mas não abre nada.
        const corner = [[0, 0], [N - 5, 0], [0, N - 5]].find(([a, c]) => i >= a && i < a + 5 && j >= c && j < c + 5);
        const r = corner ? Math.max(Math.abs(i - corner[0] - 2), Math.abs(j - corner[1] - 2)) : -1;
        if (corner ? r === 1 : hash2(i * 3 + 1, j * 7 + 2) < 0.5) continue;
        for (let k = 0; k < 4; k++) b.add(x + ((i + 0.25 + 0.5 * (k % 2)) / N - 0.5) * 0.66, 1.36 - ((j + 0.5 * (k >> 1)) / N) * 0.66, z + 0.03, 0.017, 0.018, 1.7);
      }
    }
  }
  b.part('totens');

  /* Teto: grelha de concreto, com algumas casas acesas ------------------------------------------------ */
  box(-X - 2, X + 2, H, H + 2, far - 2, near);
  const low = H - GRID.drop;
  const cols = Math.floor(X / GRID.step);
  for (let i = -cols; i <= cols; i++) {
    const x = (i + 0.5) * GRID.step;
    if (Math.abs(x) > X) continue;
    box(x - GRID.half, x + GRID.half, low, H, far, near);
    for (const e of [-1, 1]) ridge([x + e * GRID.half, low, near], [x + e * GRID.half, low, far], 1100, 0.8, 1.5, 0.06);
  }
  for (let z = near - 1; z > far; z -= GRID.step) {
    box(-X, X, low, H, z - GRID.half, z + GRID.half);
    ridge([-X, low, z + GRID.half], [X, low, z + GRID.half], 1100, 1.2, 1.2, 0.06);
    quad([-X, low, z + GRID.half + 0.02], [X, low, z + GRID.half + 0.02], [X, H, z + GRID.half + 0.02], [-X, H, z + GRID.half + 0.02], 2600, 1.4, (u, v) => 0.42 * block(u, v, 1.4, 1, 71));
    for (let i = -cols; i < cols; i++) {
      if (hash2(i + 40, Math.round(z * 3) + 90) < 0.52) continue;
      const x = (i + 1) * GRID.step;
      for (let k = 0; k < 260; k++) b.add(x + span(-0.95, 0.95), H - 0.12, z - GRID.step / 2 + span(-0.95, 0.95), 0.08, 0.04, span(1.1, 2.4));
    }
  }
  b.part('teto');

  /* Pilares: quatro faces que se abrem até a grelha ------------------------------------------------------- */
  for (const [px, pz] of PILLARS) {
    for (const s of [-1, 1]) {
      const x = s * px;
      const foot = 0.42;
      const head = 1.75;
      boxes.push({ min: [x - foot, 0, pz - foot], max: [x + foot, low, pz + foot], top: [x - head, x + head, pz - head, pz + head] });
      const inner = -s;
      const f0 = pz + foot + 0.03;
      const f1 = pz + head + 0.03;
      quad([x - foot, 0, f0], [x + foot, 0, f0], [x + head, low, f1], [x - head, low, f1], 9000, 1.4, (_, v, m) => {
        const seam = Math.abs(v / 1.5 - Math.round(v / 1.5)) < 0.025 || Math.abs(m - 0.5) < 0.012;
        return seam ? 0 : (0.2 + 0.4 * noise2(m * 5 + px, v * 0.7)) * (0.7 + 0.5 * smoothstep(6, low, v));
      });
      quad([x + inner * (foot + 0.03), 0, pz + foot], [x + inner * (foot + 0.03), 0, pz - foot], [x + inner * (head + 0.03), low, pz - head], [x + inner * (head + 0.03), low, pz + head], 6500, 1.4, (_, v, m) => (0.12 + 0.3 * noise2(m * 5 + 3, v * 0.7)) * (Math.abs(v / 1.5 - Math.round(v / 1.5)) < 0.025 ? 0 : 1));
      for (const e of [-1, 1]) ridge([x + e * foot, 0, f0], [x + e * head, low, f1], 620, 1.25, 0.9, 0.16);
      ridge([x + inner * foot, 0, pz - foot], [x + inner * head, low, pz - head], 380, 0.8, 0.6, 0.16);
    }
  }
  b.part('pilares');

  stoneBodies(b, boxes, kit, H);
  b.part('pedras');

  /* Paredes: concreto liso e, no alto, cobogó com a noite atrás ------------------------------------------------ */
  for (const s of [-1, 1]) {
    const x = s * (X - 0.03);
    box(Math.min(s * X, s * (X + 2)), Math.max(s * X, s * (X + 2)), 0, H + 1, far - 2, near);
    quad([x, 0, near], [x, 0, far], [x, low, far], [x, low, near], 62_000, 1.4, (u, v) => {
      if (v < 5.2) return 0.62 * block(u, v, 2.8, 1.7, 81 + s);
      const cu = (u / 0.7) % 1;
      const cv = (v / 0.7) % 1;
      return cu < 0.2 || cv < 0.2 ? 0.5 : cu > 0.85 && hash2(Math.floor(u / 0.7), Math.floor(v / 0.7)) > 0.8 ? 0.9 : 0;
    });
    ridge([x, 5.2, near], [x, 5.2, far], 1500, 1.1, 1.1, 0.06);
  }
  box(-X - 2, X + 2, 0, H + 1, far - 2, far);
  quad([-X, 4.6, far + 0.03], [X, 4.6, far + 0.03], [X, low, far + 0.03], [-X, low, far + 0.03], 16_000, 1.6, (u, v) => 0.7 * block(u, v, 2.8, 1.7, 91));
  ridge([-X, 4.6, far + 0.05], [X, 4.6, far + 0.05], 1100, 1.4, 1.4, 0.08);
  b.part('paredes');

  /* Chão: placas polidas, e o piso tátil até o portão ------------------------------------------------------------- */
  const tile = (x: number, z: number): number => {
    const jx = Math.abs(x / 1.4 - Math.round(x / 1.4)) * 1.4;
    const jz = Math.abs(z / 1.4 - Math.round(z / 1.4)) * 1.4;
    if (jx < 0.02 || jz < 0.02) return 0.42;
    return 0.1 * hash2(Math.floor(x / 1.4) + 50, Math.floor(z / 1.4) + 80) * (0.4 + 0.6 * noise2(x * 2, z * 2));
  };
  b.scatter(X * 2 * (near - far), 26, () => {
    const x = span(-X, X);
    const z = span(far, near);
    return [x, 0, z, tile(x, z)];
  }, 0.9);
  for (let x = -X; x <= X; x += 1.4) ridge([x, 0, near], [x, 0, far + 8], 420, 0.3, 0.6, 0.025);
  for (let z = 16.8; z > far + 8; z -= 1.4) ridge([-X, 0, z], [X, 0, z], 420, 0.4, 0.4, 0.025);
  for (let z = 15; z > BUS.z + 1.4; z -= 0.17) for (let i = -2; i <= 2; i++) b.add(i * 0.085, 0, z, 0.034, 0.03, mix(1.3, 0.75, smoothstep(BUS.z, 12, z)));
  b.part('chão');

  /* O que se move: avisos correndo pelo chão, do totem ao portão, e linhas que varrem o painel --------------------------- */
  for (let k = 0; k < 260; k++) {
    const n = [0, 0, -1, 1][k % 4];
    const z = span(BUS.z + 3, 10);
    const lane = n * 0.4;
    flow.add(lane + span(-0.02, 0.02), 0.02, z, 0.05, 0.05, span(0.9, 2), [0, 0, -2.6], span(0.25, 0.5), rnd(), 'run');
  }
  for (let k = 0; k < 260; k++) {
    flow.add(span(-BOARD.x + 0.2, BOARD.x - 0.2), BOARD.y1 - 0.15, BOARD.z + 0.07, 0.05, span(0.02, 0.09), span(0.12, 0.45), [0, BOARD.y0 - BOARD.y1 + 0.25, 0], 0.11, 0.5 * Math.floor(rnd() * 2) + 0.012 * rnd(), 'run');
  }
  // Poeira na luz do saguão.
  for (let k = 0; k < 700; k++) {
    flow.add(span(-X, X), span(1, low), span(far + 4, near - 2), 0.02, 0.03, span(0.15, 0.5), [span(-1, 1), span(-0.8, 0.8), span(-1, 1)], span(0.03, 0.08), rnd(), 'run');
  }

  return b.finish(keep, { water: FLOOR, fog: 0.0115, boxes, tubes: [], flow: flow.finish() });
}
