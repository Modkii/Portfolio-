/**
 * O carro do Cardex, feito só de barrinhas: pontos tirados de um modelo 3D
 * (scripts/stl_para_pontos.py), com mais deles nas quinas. A luz é calculada no
 * shader, porque ele gira. Uma casca preta por dentro esconde o lado de trás.
 */
import { BufferAttribute, BufferGeometry, InstancedBufferAttribute, Mesh, RawShaderMaterial, Vector3, Vector4, type InstancedBufferGeometry, type IUniform, type Material } from 'three';

import { STAND } from './cardex';
import { mulberry32 } from './noise';

const FILE = '/dive/carro.bin';
/** O modelo tem 4,5 m; aqui ele cresce, para dominar a sala */
const SCALE = 1.95;
/** Volta inteira em segundos, e o ângulo na chegada: de frente, em três quartos */
const TURN_S = 70;
const ANGLE = Math.PI - 0.72;
const BUILD_S = 2.4;
const GROW = new Vector3(SCALE, SCALE, SCALE);

export class Car {
  readonly points: Mesh;
  readonly shell: Mesh;
  private readonly place = new Vector4(STAND.x, STAND.y, STAND.z, ANGLE);
  private readonly build: IUniform<number> = { value: 0 };
  private asked = false;
  private ready = false;
  private count = 0;
  private density = 1;

  constructor(
    private readonly quad: InstancedBufferGeometry,
    /** Material das barrinhas, já com o ramo CAR ligado */
    material: RawShaderMaterial,
    /** Preto da casca */
    black: Material,
  ) {
    Object.assign(material.uniforms, { u_car: { value: this.place }, u_scale: { value: SCALE }, u_build: this.build });
    quad.instanceCount = 0;
    this.points = new Mesh(quad, material);
    this.points.renderOrder = 1;
    this.shell = new Mesh(new BufferGeometry(), black);
    this.shell.visible = this.points.visible = false;
  }

  /** Baixa os pontos. Chamado já no corredor; só vale uma vez. */
  async load(): Promise<void> {
    if (this.asked) return;
    this.asked = true;
    try {
      const res = await fetch(FILE);
      if (!res.ok) throw new Error(String(res.status));
      this.fill(await res.arrayBuffer());
    } catch (e) {
      console.warn(`O carro não carregou: ${String(e)}`);
      this.asked = false;
    }
  }

  private fill(data: ArrayBuffer): void {
    const [n, vertices, indices] = new Uint32Array(data, 0, 3);
    let at = 12;
    const pos = new Int16Array(data, at, n * 3);
    at += n * 6;
    const normal = new Int8Array(data, at, n * 4);
    at += n * 4;
    const shell = new Int16Array(data, at, vertices * 3);
    at += vertices * 6;
    const index = new Uint16Array(data, at, indices);

    const rnd = mulberry32(4);
    const where = new Float32Array(n * 3);
    const dim = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < 3; k++) where[i * 3 + k] = pos[i * 3 + k] / 1e4;
      const edge = (normal[i * 4 + 3] & 255) / 255;
      dim.set([0.0085, 0.008 + 0.014 * rnd(), edge, rnd()], i * 4);
    }
    const g = this.quad;
    g.setAttribute('a_pos', new InstancedBufferAttribute(where, 3));
    g.setAttribute('a_dim', new InstancedBufferAttribute(dim, 4));
    g.setAttribute('a_fx', new InstancedBufferAttribute(new Uint8Array(n * 4), 4, true));
    g.setAttribute('a_normal', new InstancedBufferAttribute(normal, 4, true));
    this.count = n;
    this.thin(this.density);

    const s = this.shell.geometry;
    s.setAttribute('position', new BufferAttribute(Float32Array.from(shell, (v) => v / 1e4), 3));
    s.setIndex(new BufferAttribute(index, 1));
    this.ready = true;
    this.points.visible = true;
  }

  /** Desenha só uma parte dos pontos, 0..1. */
  thin(density: number): void {
    this.density = density;
    this.quad.instanceCount = Math.round(this.count * density);
  }

  /** Monta-se ponto a ponto na chegada e depois gira devagar. */
  update(dt: number, still: boolean): void {
    if (!this.ready) return;
    this.build.value = still ? 1 : Math.min(1, this.build.value + dt / BUILD_S);
    if (!still) this.place.w = (this.place.w + (dt * Math.PI * 2) / TURN_S) % (Math.PI * 2);
    // Enquanto os pontos chegam, a casca ainda não esconde nada.
    this.shell.visible = this.build.value > 0.8;
    const { x, y, z, w } = this.place;
    this.shell.matrixWorld.makeRotationY(w).scale(GROW).setPosition(x, y, z);
  }
}
