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
  DataTexture,
  FloatType,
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
  RGFormat,
  Scene,
  Sphere,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderer,
} from 'three';

import { dotSize, ROW, toRows, type Ring } from '../crossing';
import type { Room } from './builder';
import { buildAlerta } from './alerta';
import { buildLupa } from './lupa';
import { buildPortao } from './portao';
import { buildSample } from './sample';
import { Car } from './car';
import { openGl } from './gl';
import type { Tier } from './quality';
import { buildCardex } from './cardex';
import { buildCorridor } from './corridor';
import { buildGallery } from './gallery';
import { Photos } from './photos';
import { Post } from './post';
import { buildRoom } from './room';
import type { Pose } from './rig';
import { barFragment, barVertex, MARK_BARS, MARK_SLOTS, markVertex } from './shaders';
import { clearText } from './clear';
import { views, type Space, type Vec3 } from './views';

export const BACKGROUND = 0x08090a;

const BUILD: Record<Space, () => Room> = { sala: buildRoom, foto: buildGallery, proj: buildCorridor, cardex: buildCardex, alerta: buildAlerta, lupa: buildLupa, portao: buildPortao, sample: buildSample };

export interface DiveOptions {
  /** O nível da abertura */
  tier: Tier;
  reducedMotion: boolean;
  /** 0 mostra a sala crua, sem o acabamento */
  glow?: 0;
}

/** Uma sala já montada */
interface Place {
  room: Room;
  group: Group;
  bars: InstancedBufferGeometry;
  /** Reflexo na água, e o que corre */
  image?: InstancedBufferGeometry;
  flow?: InstancedBufferGeometry;
  /** Barrinhas desenhadas agora, e a fração que isso é das que podem faltar */
  drawn: number;
  density: number;
}

/** Fração das barrinhas soltas que cabe no nível. As letras ficam sempre, e nenhuma sala some. */
function densityOf({ count, keep, flow }: Room, tier: Tier): number {
  const kept = keep + (flow?.keep ?? 0);
  return Math.min(1, Math.max(0.12, (tier.bars - kept) / (count + (flow?.count ?? 0) - kept)));
}

const part = (count: number, keep: number, density: number): number => keep + Math.round((count - keep) * density);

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
  /** Com menos barrinhas, cada uma cresce um pouco */
  private readonly size = { value: 1 };
  private tier: Tier;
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
    u_gather: { value: 0 },
    u_glitch: { value: 0 },
    u_ring: { value: new Vector3() },
    u_turn: { value: new Vector3() },
    u_ringDots: { value: null as DataTexture | null },
    u_ringCount: { value: 1 },
  };
  private readonly markers: RawShaderMaterial;
  private readonly post: Post | null;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly opts: DiveOptions,
  ) {
    this.tier = opts.tier;
    this.renderer = new WebGLRenderer({ canvas, context: openGl(canvas) ?? undefined });
    // As cores dos shaders já são as da tela: nada é convertido, nem na textura do acabamento.
    this.renderer.outputColorSpace = LinearSRGBColorSpace;
    this.renderer.setClearColor(new Color().setHex(BACKGROUND, LinearSRGBColorSpace), 1);
    this.renderer.info.autoReset = false;
    this.post = opts.glow === 0 ? null : new Post(this.shared, opts.tier.glow);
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
          u_size: this.size,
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
    this.car = new Car(this.quad(), bars(0, { CAR: '' }), this.black);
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
    this.thin();
    if (space === 'foto') this.loadPhotos();
    if (space === 'cardex') this.loadCar();
  }

  /** Troca a qualidade na hora, sem montar nada de novo. */
  setTier(tier: Tier): void {
    this.tier = tier;
    this.resize();
    this.thin();
  }

  /** Quantas barrinhas da sala de agora são desenhadas. */
  private thin(): void {
    const { place } = this;
    const { room, bars, image, flow } = place;
    const density = densityOf(room, this.tier);
    place.density = density;
    place.drawn = bars.instanceCount = part(room.count, room.keep, density);
    // A lista é embaralhada, então metade dela já dá o reflexo, mais ralo, como se espera.
    if (image) image.instanceCount = part(room.count, room.keep, density / 2);
    // A água perde menos que o concreto, e o carro menos que a sala: são eles que se mexem.
    if (flow && room.flow) flow.instanceCount = part(room.flow.count, room.flow.keep, Math.max(density, 0.35));
    if (room === this.places.get('cardex')?.room) this.car.thin(Math.max(density, 0.5));
    this.size.value = Math.pow(1 / density, 0.3);
  }

  /** Lugares que as barrinhas ocupam no anel da passagem. */
  setRing(ring: Ring): void {
    const { data, height } = toRows(ring.dots);
    const tex = new DataTexture(data, ROW, height, RGFormat, FloatType);
    tex.needsUpdate = true;
    this.shared.u_ringDots.value?.dispose();
    this.shared.u_ringDots.value = tex;
    this.shared.u_ringCount.value = ring.dots.length / 2;
  }

  /** Passagem: quanto já está no anel, o raio dele em px CSS, o giro e a falha do sinal. */
  gather(amount: number, r: number, angle: number, glitch: number, turn?: { from: number; total: number; opening: boolean }): void {
    const css = this.shared.u_res.value.y / (this.canvas.clientHeight || innerHeight);
    this.shared.u_gather.value = amount;
    this.shared.u_ring.value.set(r * css, angle, Math.max(1, dotSize() * css));
    this.shared.u_glitch.value = glitch;
    if (turn) this.shared.u_turn.value.set(turn.from, turn.total, turn.opening ? 1 : 0);
  }

  /** Começa a baixar as fotos; chamado já no Salão. */
  loadPhotos(): void {
    this.photos.load(this.renderer, this.tier.photo);
  }

  /** Começa a baixar o carro; chamado já no corredor. */
  loadCar(): void {
    void this.car.load();
  }

  /** Barrinhas desenhadas agora e as que a sala tem, com as que correm */
  get drawn(): number {
    return this.place.drawn + (this.place.flow?.instanceCount ?? 0);
  }

  get total(): number {
    return this.place.room.count + (this.place.room.flow?.count ?? 0);
  }

  private build(space: Space): Place {
    const room = BUILD[space]();
    clearText(room, views.filter((v) => v.space === space));
    // Do nível da abertura não se sobe: o que ele não desenha nem fica na memória.
    const most = part(room.count, room.keep, densityOf(room, this.opts.tier));
    room.pos = room.pos.slice(0, most * 3);
    room.dim = room.dim.slice(0, most * 4);
    room.fx = room.fx.slice(0, most * 4);
    // Primeiro os volumes pretos: o teste de profundidade corta o que está atrás.
    const occluders = new Mesh(this.occluderGeometry(room), this.black);
    const geometry = this.barGeometry(room);
    const bars = new Mesh(geometry, this.bars);
    bars.renderOrder = 1;
    const group = new Group();
    const place: Place = { room, group, bars: geometry, drawn: 0, density: 1 };
    group.add(occluders, bars, ...(space === 'foto' ? this.photos.meshes : space === 'cardex' ? [this.car.shell, this.car.points] : []));
    for (const m of group.children) {
      m.frustumCulled = false;
      m.matrixAutoUpdate = false;
    }
    if (room.flow) {
      const { pos, dim, fx, path, gait } = room.flow;
      const g = (place.flow = this.quad());
      g.setAttribute('a_pos', new InstancedBufferAttribute(pos, 3));
      g.setAttribute('a_dim', new InstancedBufferAttribute(dim, 4));
      g.setAttribute('a_fx', new InstancedBufferAttribute(fx, 4, true));
      g.setAttribute('a_path', new InstancedBufferAttribute(path, 4));
      g.setAttribute('a_gait', new InstancedBufferAttribute(gait, 2));
      for (const material of room.water === undefined ? [this.flow] : [this.flow, this.flowReflected]) {
        const m = new Mesh(g, material);
        m.renderOrder = 1;
        m.frustumCulled = false;
        m.matrixAutoUpdate = false;
        group.add(m);
      }
    }
    if (room.water !== undefined) {
      // Reflexo de verdade: a sala espelhada na água.
      const under = new Mesh(occluders.geometry, occluders.material);
      under.scale.y = -1;
      under.position.y = room.water * 2;
      under.updateMatrix();
      const half = (place.image = this.quad());
      for (const name of ['a_pos', 'a_dim', 'a_fx']) half.setAttribute(name, geometry.getAttribute(name));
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
    return place;
  }

  /** Ajusta o buffer ao tamanho da tela; devolve a proporção. */
  resize(): number {
    const w = this.canvas.clientWidth || innerWidth;
    const h = this.canvas.clientHeight || innerHeight;
    const dpr = Math.min(devicePixelRatio || 1, this.tier.dpr, Math.sqrt((this.tier.mega * 1e6) / (w * h)));
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    const { x, y } = this.renderer.getDrawingBufferSize(this.shared.u_res.value);
    this.post?.resize(x, y, this.tier.glow);
    // Com menos de 1 px por px de tela, as barrinhas mais finas sumiriam.
    this.shared.u_px.value = Math.max(1, dpr);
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

  private barGeometry(room: Room): InstancedBufferGeometry {
    const g = this.quad();
    g.setAttribute('a_pos', new InstancedBufferAttribute(room.pos, 3));
    g.setAttribute('a_dim', new InstancedBufferAttribute(room.dim, 4));
    g.setAttribute('a_fx', new InstancedBufferAttribute(room.fx, 4, true));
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
