/**
 * Ferramentas de concreto que as salas dividem: planos de tábuas, celas, quinas
 * acesas, bordas que se desfazem em blocos e colunas de dados.
 */
import { onFace, type Builder, type Face, type OccluderBox } from './builder';
import type { Mark } from './inscription';
import { hash2, mix, noise2, smoothstep } from './noise';

export type P3 = [number, number, number];
/** Texto já cortado em barrinhas, e onde cada uma cai na sala */
export type Placed = { marks: Mark[]; at: (x: number, y: number) => P3 };

/**
 * Desgaste: pedaços da face somem no preto, em blocos de canto vivo, como um
 * arquivo corrompido. Nada fica aceso por inteiro.
 */
export function worn(u: number, y: number, salt: number): number {
  const bu = Math.floor(u / 0.8 + 0.5 * hash2(Math.floor(y / 0.56), salt)) * 0.8;
  const by = Math.floor(y / 0.56) * 0.56;
  const n = noise2(bu * 0.3 + salt * 3.1, by * 0.38 + salt) + 0.22 * (hash2(bu * 5 + salt, by * 7) - 0.5);
  return n < 0.4 ? 0.07 : n < 0.5 ? 0.4 : 1;
}

/**
 * Parede de celas, como um arquivo de gente guardada: nichos pretos em grade, com
 * o peitoril aceso; em alguns ainda correm linhas de dados.
 */
export function cells(u: number, v: number, w: number, h: number, salt: number): number {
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
export function plank(u: number, y: number, salt: number): number {
  const row = Math.floor(y / 0.42);
  const cell = Math.floor((u + 5 * hash2(row, salt)) / 4.2);
  const tone = hash2(cell + salt * 17, row + salt * 5);
  return (0.3 + 0.7 * tone) * (0.6 + 0.4 * noise2(u * 0.9 + salt, row * 3.7));
}

/**
 * Blocos de concreto moldado: fiadas de altura `h` com junta seca e um beiço
 * claro, cada bloco com o próprio tom. Poucos claros, muitos apagados. 0..1
 */
export function block(u: number, v: number, w: number, h: number, salt: number): number {
  const lift = Math.floor(v / h);
  const fv = v - lift * h;
  if (fv < 0.07) return 0;
  const at = u + w * 0.5 * (lift & 1);
  const col = Math.floor(at / w);
  if (at - col * w < 0.05) return 0;
  const tone = hash2(col + salt * 7, lift + salt * 3);
  return (0.1 + 0.9 * Math.pow(tone, 1.7)) * (0.5 + 0.5 * noise2(u * 6 + salt, v * 0.8)) + (fv < 0.15 ? 0.3 : 0);
}

// O tipo sai da própria função: cada sala pega só o que usa.
export function makeKit(b: Builder, boxes: OccluderBox[]) {
  const { rnd } = b;
  const span = (a: number, c: number): number => a + (c - a) * rnd();
  const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): void => {
    boxes.push({ min: [x0, y0, z0], max: [x1, y1, z1] });
  };

  const write = ({ marks, at }: Placed, faint: boolean): void => {
    for (const m of marks) {
      if (m.dust !== faint) continue;
      const [x, y, z] = at(m.x, m.y);
      // A pedra pode esticar o texto para os lados: a tira estica junto.
      const [x2, , z2] = at(m.x + m.w, m.y);
      b.add(x, y + m.up, z, Math.hypot(x2 - x, z2 - z), m.h, m.light, m.red ? 1 : 0, 0, 0, 1);
    }
  };
  /** Letras: vão primeiro na lista, para nunca serem rareadas. */
  const put = (p: Placed): void => write(p, false);
  /** Resto de sinal em volta das letras */
  const dust = (p: Placed): void => write(p, true);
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
  /**
   * Borda que se desfaz em blocos, como dado corrompido: cubos presos à aresta
   * de p a q, pendendo para baixo, cada um com a quina de baixo acesa.
   */
  const crumble = (p: P3, q: P3, n: number, size: number, drop: number, bright: number, blocked?: (x: number, y: number, z: number, half: number) => boolean): void => {
    for (let k = 0; k < n; k++) {
      const t = rnd();
      const e = Math.ceil(4 * Math.pow(rnd(), 1.8)) * 0.25 * size;
      const hgt = e * span(0.5, 1.6);
      const fall = drop * Math.pow(rnd(), 2.6);
      const x = mix(p[0], q[0], t);
      const y = mix(p[1], q[1], t) - fall;
      const z = mix(p[2], q[2], t) + (rnd() - 0.4) * e;
      if (blocked?.(x, y - hgt, z, e / 2)) continue;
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

  return { span, box, put, dust, slab, ridge, quad, crumble, rain };
}
