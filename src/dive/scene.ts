/**
 * Monta a cena: por sala, volumes pretos e barrinhas (mais as fotos, na de
 * Fotografia); por cima, os marcadores. Só a sala de agora é desenhada.
 */
import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  CylinderGeometry,
  GLSL3,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Group,
  LinearSRGBColorSpace,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  Quaternion,
  RawShaderMaterial,
  Scene,
  Sphere,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderer,
} from 'three';

import type { Room } from './builder';
import { buildAlerta } from './alerta';
import { buildLupa } from './lupa';
import { buildPortao } from './portao';
import { buildSample } from './sample';
import { Car } from './car';
import { buildCardex } from './cardex';
import { buildCorridor } from './corridor';
import { buildGallery } from './gallery';
import { Photos } from './photos';
import { Post } from './post';
import { buildRoom } from './room';
import type { Pose } from './rig';
import { barFragment, barVertex, MARK_BARS, MARK_SLOTS, markVertex } from './shaders';
import type { Space, Vec3 } from './views';

export const BACKGROUND = 0x08090a;

const BUILD: Record<Space, () => Room> = { sala: buildRoom, foto: buildGallery, proj: buildCorridor, cardex: buildCardex, alerta: buildAlerta, lupa: buildLupa, portao: buildPortao, sample: buildSample };

export interface DiveOptions {
  /** Fração das barrinhas desenhadas, 0..1 */
  density: number;
  maxDpr: number;
  reducedMotion: boolean;
  /** Redução do brilho no acabamento (2 ou 4); 0 mostra a sala crua */
  glow?: number;
}

/** Uma sala já montada */
interface Place {
  room: Room;
  drawn: number;
  group: Group;
}

export class DiveScene {
  readonly renderer: WebGLRenderer;
  readonly camera = new PerspectiveCamera(60, 1, 0.1, 140);
  private readonly places = new Map<Space, Place>();
  private readonly photos: Photos;
  private readonly car: Car;
  private readonly bars: RawShaderMaterial;
  /** As mesmas barrinhas, de cabeça para baixo na água */
  private readonly reflected: RawShaderMaterial;
  /** As que correm (água, chuva, gotas), e o reflexo delas */
  private readonly flow: RawShaderMaterial;
  private readonly flowReflected: RawShaderMaterial;
  private readonly black = new MeshBasicMaterial({ color: new Color().setHex(BACKGROUND, LinearSRGBColorSpace), toneMapped: false });
  private readonly fog = { value: 0 };
  private readonly water = { value: 0 };
  private place!: Place;
  private readonly scene = new Scene();
  private readonly viewProj = new Matrix4();
  private readonly tmp = new Vector4();
  /** Uniforms comuns às barrinhas e aos marcadores */
  private readonly shared = {
    u_viewProj: { value: this.viewProj },
    u_res: { value: new Vector2(1, 1) },
    u_focal: { value: 1 },
    u_time: { value: 0 },
    u_motion: { value: 1 },
    u_px: { value: 1 },
    u_warp: { value: 0 },
  };
  private readonly markers: RawShaderMaterial;
  private readonly post: Post | null;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly opts: DiveOptions,
  ) {
    // Canvas opaco: o alfa da sala é só um recado para o acabamento.
    const look = { alpha: false, antialias: false, powerPreference: 'high-performance' } as const;
    this.renderer = new WebGLRenderer({ canvas, context: (canvas.getContext('webgl2', look) as WebGL2RenderingContext | null) ?? undefined, ...look });
    // As cores dos shaders já são as da tela: nada é convertido, nem na textura do acabamento.
    this.renderer.outputColorSpace = LinearSRGBColorSpace;
    this.renderer.setClearColor(new Color().setHex(BACKGROUND, LinearSRGBColorSpace), 1);
    this.renderer.info.autoReset = false;
    const glow = opts.glow ?? (opts.maxDpr > 1 ? 2 : 4);
    this.post = glow ? new Post(this.shared, glow) : null;
    this.scene.matrixWorldAutoUpdate = false;
    this.camera.rotation.order = 'YXZ';

    this.shared.u_motion.value = opts.reducedMotion ? 0 : 1;
    const bars = (mirror: number, defines = {}): RawShaderMaterial =>
      new RawShaderMaterial({
        defines,
        glslVersion: GLSL3,
        vertexShader: barVertex.replace('#version 300 es\n', ''),
        fragmentShader: barFragment.replace('#version 300 es\n', ''),
        uniforms: {
          ...this.shared,
          u_size: { value: Math.pow(1 / opts.density, 0.2) },
          u_fog: this.fog,
          u_mirror: { value: mirror },
          u_water: this.water,
          u_eye: { value: this.camera.position },
        },
      });
    this.bars = bars(0);
    this.reflected = bars(1);
    this.flow = bars(0, { FLOW: '' });
    this.flowReflected = bars(1, { FLOW: '' });
    // Marcadores por cima de tudo: um losango de barrinhas por vizinho.
    this.markers = new RawShaderMaterial({
      glslVersion: GLSL3,
      vertexShader: markVertex.replace('#version 300 es\n', ''),
      fragmentShader: barFragment.replace('#version 300 es\n', ''),
      uniforms: { ...this.shared, u_marks: { value: Array.from({ length: MARK_SLOTS }, () => new Vector4(0, 0, 0, -1)) } },
      depthTest: false,
      depthWrite: false,
    });

    const quad = this.quad();
    quad.instanceCount = MARK_BARS * MARK_SLOTS;
    const marks = new Mesh(quad, this.markers);
    marks.renderOrder = 2;
    marks.frustumCulled = false;
    marks.matrixAutoUpdate = false;
    this.scene.add(marks);
    this.photos = new Photos(this.shared);
    // No celular o carro perde menos pontos que a sala: ele é o assunto.
    this.car = new Car(this.quad(), bars(0, { CAR: '' }), this.black, Math.min(1, Math.max(opts.density, 0.5)));
  }

  /** Passa para a sala pedida, montando-a na primeira vez. */
  show(space: Space): void {
    let place = this.places.get(space);
    if (!place) this.places.set(space, (place = this.build(space)));
    if (place === this.place) return;
    if (this.place) this.place.group.visible = false;
    place.group.visible = true;
    this.place = place;
    this.fog.value = place.room.fog;
    this.water.value = place.room.water ?? 0;
    if (space === 'foto') this.loadPhotos();
    if (space === 'cardex') this.loadCar();
  }

  /** Começa a baixar as fotos; chamado já ao pé da escada. */
  loadPhotos(): void {
    this.photos.load(this.renderer, this.opts.maxDpr > 1 ? 1333 : 800);
  }

  /** Começa a baixar o carro; chamado já no corredor. */
  loadCar(): void {
    void this.car.load();
  }

  get room(): Room {
    return this.place.room;
  }

  get drawn(): number {
    return this.place.drawn;
  }

  private build(space: Space): Place {
    const room = BUILD[space]();
    const drawn = room.keep + Math.round((room.count - room.keep) * this.opts.density);
    // Primeiro os volumes pretos: o teste de profundidade corta o que está atrás.
    const occluders = new Mesh(this.occluderGeometry(room), this.black);
    const geometry = this.barGeometry(room, drawn);
    const bars = new Mesh(geometry, this.bars);
    bars.renderOrder = 1;
    const group = new Group();
    group.add(occluders, bars, ...(space === 'foto' ? this.photos.meshes : space === 'cardex' ? [this.car.shell, this.car.points] : []));
    for (const m of group.children) {
      m.frustumCulled = false;
      m.matrixAutoUpdate = false;
    }
    if (room.flow) {
      const { count, keep, pos, dim, fx, path, gait } = room.flow;
      const g = this.quad();
      g.setAttribute('a_pos', new InstancedBufferAttribute(pos, 3));
      g.setAttribute('a_dim', new InstancedBufferAttribute(dim, 4));
      g.setAttribute('a_fx', new InstancedBufferAttribute(fx, 4, true));
      g.setAttribute('a_path', new InstancedBufferAttribute(path, 4));
      g.setAttribute('a_gait', new InstancedBufferAttribute(gait, 2));
      // No celular a água perde menos que o concreto: é ela que se mexe.
      g.instanceCount = keep + Math.round((count - keep) * Math.min(1, Math.max(this.opts.density, 0.35)));
      for (const material of room.water === undefined ? [this.flow] : [this.flow, this.flowReflected]) {
        const m = new Mesh(g, material);
        m.renderOrder = 1;
        m.frustumCulled = false;
        m.matrixAutoUpdate = false;
        group.add(m);
      }
    }
    if (room.water !== undefined) {
      // Reflexo de verdade: a sala espelhada na água. A lista é embaralhada, então
      // metade dela já dá a imagem, mais rala, como se espera de um reflexo.
      const under = new Mesh(occluders.geometry, occluders.material);
      under.scale.y = -1;
      under.position.y = room.water * 2;
      under.updateMatrix();
      const half = geometry.clone();
      for (const name of ['a_pos', 'a_dim', 'a_fx']) half.setAttribute(name, geometry.getAttribute(name));
      half.instanceCount = room.keep + Math.round((drawn - room.keep) * 0.5);
      const image = new Mesh(half, this.reflected);
      image.renderOrder = 1;
      for (const m of [under, image]) {
        m.frustumCulled = false;
        m.matrixAutoUpdate = false;
        group.add(m);
      }
      group.updateMatrixWorld(true);
    }
    this.scene.add(group);
    return { room, drawn, group };
  }

  /** Ajusta o buffer ao tamanho da tela; devolve a proporção. */
  resize(): number {
    const w = this.canvas.clientWidth || innerWidth;
    const h = this.canvas.clientHeight || innerHeight;
    const dpr = Math.min(devicePixelRatio || 1, this.opts.maxDpr);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    const { x, y } = this.renderer.getDrawingBufferSize(this.shared.u_res.value);
    this.post?.resize(x, y);
    this.shared.u_px.value = dpr;
    this.photos.fit(w / h);
    return w / h;
  }

  /** Graus que um px de tela cobre no centro da imagem. */
  get degPerPx(): number {
    return this.camera.fov / (this.canvas.clientHeight || innerHeight);
  }

  setPose(p: Pose): void {
    const c = this.camera;
    c.position.set(...p.pos);
    c.rotation.set(p.pitch, p.yaw, 0);
    c.fov = p.fov;
    c.updateProjectionMatrix();
    c.updateMatrixWorld();
    this.viewProj.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse);
    this.shared.u_focal.value = this.shared.u_res.value.y / (2 * Math.tan((p.fov * Math.PI) / 360));
  }

  /** Ponto da sala em px de tela; `front` é falso quando está atrás da câmera. */
  project(p: Vec3): { x: number; y: number; front: boolean } {
    const v = this.tmp.set(p[0], p[1], p[2], 1).applyMatrix4(this.viewProj);
    const w = Math.abs(v.w) || 1e-6;
    return {
      x: (v.x / w * 0.5 + 0.5) * (this.canvas.clientWidth || innerWidth),
      y: (0.5 - v.y / w * 0.5) * (this.canvas.clientHeight || innerHeight),
      front: v.w > 0,
    };
  }

  /**
   * Matriz CSS que deita um elemento sobre uma face em pé da sala, a `ppm` px por
   * metro; vazia quando a face está atrás da câmera.
   */
  onWall(corner: Vec3, along: [number, number], w: number, ppm: number): string {
    const m = this.viewProj.elements;
    const wide = (this.canvas.clientWidth || innerWidth) / 2;
    const tall = (this.canvas.clientHeight || innerHeight) / 2;
    // Leva um ponto (ou uma direção, com p = 0) da sala para px de tela, antes da divisão.
    const col = (x: number, y: number, z: number, p: number): [number, number, number] => {
      const at = (r: number): number => m[r] * x + m[r + 4] * y + m[r + 8] * z + m[r + 12] * p;
      return [wide * (at(3) + at(0)), tall * (at(3) - at(1)), at(3)];
    };
    const o = col(corner[0], corner[1], corner[2], 1);
    const u = col(along[0] / ppm, 0, along[1] / ppm, 0);
    const v = col(0, -1 / ppm, 0, 0);
    if (o[2] < 0.5 || o[2] + u[2] * w * ppm < 0.5) return '';
    // Dividir tudo pelo w do canto não muda o resultado e mantém os números pequenos.
    const n = (k: number): string => (k / o[2]).toFixed(8);
    return `matrix3d(${n(u[0])},${n(u[1])},0,${n(u[2])},${n(v[0])},${n(v[1])},0,${n(v[2])},0,0,1,0,${n(o[0])},${n(o[1])},0,1)`;
  }

  /** Marcadores visíveis: posição e destaque (0..1). */
  setMarkers(list: { at: Vec3; glow: number }[]): void {
    const slots = this.markers.uniforms.u_marks.value as Vector4[];
    slots.forEach((s, i) => {
      const m = list[i];
      if (m) s.set(m.at[0], m.at[1], m.at[2], m.glow);
      else s.set(0, 0, 0, -1);
    });
  }

  render(time: number, warp: number, dt = 0): void {
    this.photos.update(dt, this.opts.reducedMotion);
    if (this.place.group === this.car.points.parent) this.car.update(dt, this.opts.reducedMotion);
    this.shared.u_time.value = time;
    this.shared.u_warp.value = warp;
    this.renderer.info.reset();
    this.renderer.setRenderTarget(this.post?.target ?? null);
    this.renderer.render(this.scene, this.camera);
    this.post?.render(this.renderer);
  }

  /** Quad de uma barrinha: x de -0,5 a 0,5 e y de 0 a 1. */
  private quad(): InstancedBufferGeometry {
    const g = new InstancedBufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array([-0.5, 0, 0.5, 0, 0.5, 1, -0.5, 1]), 2));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    // Sem corte por volume; informado à mão porque o quad só tem x e y.
    g.boundingSphere = new Sphere(new Vector3(), 200);
    return g;
  }

  private barGeometry(room: Room, drawn: number): InstancedBufferGeometry {
    const g = this.quad();
    g.setAttribute('a_pos', new InstancedBufferAttribute(room.pos, 3));
    g.setAttribute('a_dim', new InstancedBufferAttribute(room.dim, 4));
    g.setAttribute('a_fx', new InstancedBufferAttribute(room.fx, 4, true));
    g.instanceCount = drawn;
    return g;
  }

  /** Junta caixas, tubos e o terreno numa geometria só. */
  private occluderGeometry(room: Room): BufferGeometry {
    const parts: BufferGeometry[] = [];
    for (const { min, max, yaw, top } of room.boxes) {
      const g = new BoxGeometry(max[0] - min[0], max[1] - min[1], max[2] - min[2]);
      if (top) {
        const p = g.getAttribute('position');
        for (let i = 0; i < p.count; i++) {
          if (p.getY(i) < 0) continue;
          p.setX(i, (p.getX(i) < 0 ? top[0] : top[1]) - (min[0] + max[0]) / 2);
          p.setZ(i, (p.getZ(i) < 0 ? top[2] : top[3]) - (min[2] + max[2]) / 2);
        }
      }
      if (yaw) g.rotateY(yaw);
      g.translate((min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2);
      parts.push(g);
    }
    for (const t of room.tubes) {
      const a = new Vector3(...t.a);
      const b = new Vector3(...t.b);
      const dir = b.clone().sub(a);
      const g = new CylinderGeometry(t.rb, t.ra, dir.length(), 20, 1);
      g.applyQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), dir.normalize()));
      const mid = a.add(b).multiplyScalar(0.5);
      g.translate(mid.x, mid.y, mid.z);
      parts.push(g);
    }
    if (room.floor) {
      const floor = new PlaneGeometry(room.floor.w, room.floor.d);
      floor.rotateX(-Math.PI / 2);
      floor.translate(0, -0.1, room.floor.z);
      parts.push(floor);
    }

    let vertices = 0;
    let indices = 0;
    for (const g of parts) {
      vertices += g.getAttribute('position').count;
      indices += g.index?.count ?? 0;
    }
    const pos = new Float32Array(vertices * 3);
    const idx = new Uint32Array(indices);
    let v = 0;
    let k = 0;
    for (const g of parts) {
      pos.set(g.getAttribute('position').array, v * 3);
      const src = g.index;
      if (src) for (let i = 0; i < src.count; i++) idx[k++] = src.getX(i) + v;
      v += g.getAttribute('position').count;
      g.dispose();
    }
    const out = new BufferGeometry();
    out.setAttribute('position', new BufferAttribute(pos, 3));
    out.setIndex(new BufferAttribute(idx, 1));
    return out;
  }
}
