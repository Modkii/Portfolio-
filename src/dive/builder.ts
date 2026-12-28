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

  /** Embaralha e entrega a sala pronta. */
  finish(keep: number, volumes: Pick<Room, 'floor' | 'water' | 'fog' | 'boxes' | 'tubes'>): Room {
    shuffle(this, keep);
    const n = this.count;
    return { count: n, keep, pos: this.pos.slice(0, n * 3), dim: this.dim.slice(0, n * 4), fx: this.fx.slice(0, n * 4), parts: this.parts, ...volumes };
  }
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
