/**
 * As duas pedras com as informações de um projeto, uma de cada lado, voltadas
 * para quem entra. Iguais em todas as salas de projeto.
 */
import { onFace, type Builder, type Face, type OccluderBox } from './builder';
import { content, type Link } from '../content';
import { inscribe, rowTop, type Line } from './inscription';
import { block, type makeKit, type P3, type Placed } from './kit';
import { hash2, smoothstep } from './noise';
import { projectBacks, STONE_COLS } from './texts';

/** Largura, espessura, largura do texto e topo dele */
export const STONE = { x: 8.4, z: -3, yaw: 0.58, w: 5.6, d: 3, text: 4.8, top: 10.2 };

export const stoneFaces: Face[] = [-1, 1].map((s) => ({ x: s * STONE.x, z: STONE.z, yaw: -s * STONE.yaw }));

export const stoneText = (f: Face, lines: Line[], red: string, seed: number): Placed => ({
  marks: inscribe(lines, STONE_COLS, STONE.text, red, seed),
  at: (x, y) => {
    const [px, pz] = onFace(f, x - STONE.text / 2, STONE.d / 2 + 0.06);
    return [px, STONE.top - y, pz];
  },
});

/** Um link gravado: o canto de cima, à esquerda, e os lados da área que se clica */
export interface StoneLink {
  link: Link;
  corner: P3;
  /** Direção da escrita, no plano do chão */
  along: [number, number];
  w: number;
  h: number;
}

/** Onde cada link caiu na pedra, para o HUD pôr um <a> em cima. `tall` é a altura da área, em letras. */
export function linkSpots(lines: Line[], links: Link[], cols: number, width: number, at: Placed['at'], tall = 3.1): StoneLink[] {
  const [ax, , az] = at(0, 0);
  const [bx, , bz] = at(1, 0);
  return links.map((link) => {
    const r = lines.findIndex((l) => l.link && l.text.includes(link.label));
    const { text, scale = 1 } = lines[r];
    const advance = (width / cols) * scale;
    const pad = advance; // folga para o dedo, sem encostar no link ao lado
    return {
      link,
      corner: at(text.indexOf(link.label) * advance - pad, rowTop(lines, r, cols, width) - 0.04 - ((tall - 3.1) / 2) * advance),
      along: [bx - ax, bz - az],
      w: link.label.length * advance + pad * 2,
      h: advance * tall,
    };
  });
}

/** Os links na pedra direita do projeto */
export const stoneLinks = (project: number): StoneLink[] =>
  linkSpots(projectBacks[project], content.projects.items[project].links, STONE_COLS, STONE.text, stoneText(stoneFaces[1], [], '', 0).at);

/** O concreto das duas, do chão ao teto da sala (`H`). */
export function stoneBodies(b: Builder, boxes: OccluderBox[], { span, ridge, crumble }: ReturnType<typeof makeKit>, H: number): void {
  const { rnd } = b;
  stoneFaces.forEach((f, i) => {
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
    // Nenhum pedaço da quebra pende sobre o título: visto de baixo, ele taparia as letras.
    crumble([cx, 11.4, cz], [ex, 13.5, ez], 20, 0.9, 1, 0.8, (_x, foot) => foot < STONE.top + 0.35);
  });
}
