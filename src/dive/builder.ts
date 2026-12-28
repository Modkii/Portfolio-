/** O que as salas têm em comum: a lista de barrinhas e os volumes pretos. */
import type { Rng } from './noise';

/** Caixa preta que só esconde o que está atrás. */
export interface OccluderBox {
  min: [number, number, number];
  max: [number, number, number];
  /** Giro em torno do próprio eixo vertical, em radianos */
  yaw?: number;
  /** Topo menor que a base (tronco de pirâmide): x0, x1, z0, z1 */
  top?: [number, number, number, number];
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
  /** Chão preto liso: largura, comprimento e meio em z */
  floor?: { w: number; d: number; z: number };
  /** Altura da lâmina d'água: tudo que está acima dela aparece refletido */
  water?: number;
  /** Quanto a distância apaga a sala; 0.0155 é o do Salão */
  fog: number;
  boxes: OccluderBox[];
  tubes: OccluderTube[];
  /** O que corre: água, chuva, gotas */
  flow?: Stream;
  /** Quantas barrinhas cada parte usou (para o ?debug) */
  parts: Record<string, number>;
}

/** Face em pé: `u` para a direita de quem olha, `out` para fora. */
export interface Face {
  x: number;
  z: number;
  /** Giro em torno do eixo vertical, em radianos */
  yaw: number;
}

export function onFace(f: Face, u: number, out: number): [number, number] {
  return [f.x + Math.cos(f.yaw) * u + Math.sin(f.yaw) * out, f.z - Math.sin(f.yaw) * u + Math.cos(f.yaw) * out];
}

export class Builder {
  readonly pos: Float32Array;
  readonly dim: Float32Array;
  readonly fx: Uint8Array;
  readonly parts: Record<string, number> = {};
  count = 0;
  private partStart = 0;

  constructor(
    readonly rnd: Rng,
    private readonly max: number,
  ) {
    this.pos = new Float32Array(max * 3);
    this.dim = new Float32Array(max * 4);
    this.fx = new Uint8Array(max * 4);
  }

  add(x: number, y: number, z: number, w: number, h: number, light: number, red = 0, rise = 0, pulse = 0, text = 0): void {
    if (this.count >= this.max || light < 0.01) return;
    const i = this.count++;
    // Direto nas listas: são centenas de milhares, e criar um array por barrinha pesa no celular.
    const { pos, dim, fx } = this;
    const p = i * 3;
    const q = i * 4;
    pos[p] = x;
    pos[p + 1] = y;
    pos[p + 2] = z;
    dim[q] = w;
    dim[q + 1] = h;
    dim[q + 2] = light;
    dim[q + 3] = this.rnd();
    fx[q] = red * 255;
    fx[q + 1] = rise * 255;
    fx[q + 2] = pulse * 255;
    fx[q + 3] = text * 255;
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

  /** Embaralha e entrega a sala pronta. */
  finish(keep: number, volumes: Pick<Room, 'floor' | 'water' | 'fog' | 'boxes' | 'tubes' | 'flow'>): Room {
    shuffle(this, keep);
    const n = this.count;
    return { count: n, keep, pos: this.pos.slice(0, n * 3), dim: this.dim.slice(0, n * 4), fx: this.fx.slice(0, n * 4), parts: this.parts, ...volumes };
  }
}

/** Barrinhas que correm, prontas para a placa de vídeo */
export interface Stream {
  count: number;
  /** Quantas, no começo da lista, nunca são cortadas */
  keep: number;
  pos: Float32Array;
  dim: Float32Array;
  fx: Uint8Array;
  /** Percurso inteiro (x, y, z) e voltas por segundo */
  path: Float32Array;
  /** Onde a volta começa, de 0 a 1, e o jeito de andar */
  gait: Float32Array;
}

/** Corre reto; cai acelerando, com falhas; ou desce aos poucos, como gota na pedra */
const GAIT = { run: 0, fall: 1, drop: 2 };

/**
 * Lista das barrinhas que correm: cada uma sai de um lugar, anda o próprio
 * percurso e recomeça. O shader faz a conta (ramo FLOW em shaders.ts).
 */
export class Flow {
  private readonly rows: number[][] = [];
  private kept = 0;

  constructor(
    private readonly rnd: Rng,
    private readonly max: number,
  ) {}

  add(x: number, y: number, z: number, w: number, h: number, light: number, path: [number, number, number], speed: number, phase: number, gait: keyof typeof GAIT): void {
    if (this.rows.length < this.max) this.rows.push([x, y, z, w, h, light, this.rnd(), ...path, speed, phase % 1, GAIT[gait]]);
  }

  /** O que já entrou aparece inteiro também no celular. */
  keep(): void {
    this.kept = this.rows.length;
  }

  /** Embaralha o resto, para o celular poder desenhar só uma parte. */
  finish(): Stream {
    const { rows } = this;
    for (let i = rows.length - 1; i > this.kept; i--) {
      const j = this.kept + Math.floor(this.rnd() * (i + 1 - this.kept));
      [rows[i], rows[j]] = [rows[j], rows[i]];
    }
    const take = (from: number, n: number): Float32Array => {
      const out = new Float32Array(rows.length * n);
      rows.forEach((row, i) => {
        for (let k = 0; k < n; k++) out[i * n + k] = row[from + k];
      });
      return out;
    };
    return { count: rows.length, keep: this.kept, pos: take(0, 3), dim: take(3, 4), fx: new Uint8Array(rows.length * 4), path: take(7, 4), gait: take(11, 2) };
  }
}

/**
 * Embaralha as barrinhas: assim desenhar só as primeiras N rareia a sala
 * inteira por igual, e a qualidade pode mudar sem gerar nada de novo. As letras
 * (as `keep` primeiras) ficam de fora.
 */
function shuffle(b: Builder, keep: number): void {
  const { pos, dim } = b;
  // Os quatro bytes de uma vez.
  const fx = new Uint32Array(b.fx.buffer);
  for (let i = b.count - 1; i > keep; i--) {
    const j = keep + Math.floor(b.rnd() * (i - keep + 1));
    for (let k = 0; k < 3; k++) {
      const t = pos[i * 3 + k];
      pos[i * 3 + k] = pos[j * 3 + k];
      pos[j * 3 + k] = t;
    }
    for (let k = 0; k < 4; k++) {
      const t = dim[i * 4 + k];
      dim[i * 4 + k] = dim[j * 4 + k];
      dim[j * 4 + k] = t;
    }
    const t = fx[i];
    fx[i] = fx[j];
    fx[j] = t;
  }
}
