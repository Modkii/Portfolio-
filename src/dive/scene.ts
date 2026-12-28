/** Monta a cena: barrinhas em um draw call e volumes pretos em outro. */
import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  CylinderGeometry,
  GLSL3,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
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
  WebGLRenderer,
} from 'three';

import { buildRoom, ground, type Room } from './room';
import { barFragment, barVertex } from './shaders';
import type { View } from './views';

export const BACKGROUND = 0x08090a;
const NECK = 0.45; // m

export interface DiveOptions {
  /** Fração das barrinhas desenhadas, 0..1 */
  density: number;
  maxDpr: number;
  reducedMotion: boolean;
}

export class DiveScene {
  readonly room: Room;
  readonly renderer: WebGLRenderer;
  readonly camera = new PerspectiveCamera(60, 1, 0.1, 140);
  readonly drawn: number;
  private readonly scene = new Scene();
  private readonly viewProj = new Matrix4();
  private readonly bars: RawShaderMaterial;
  private view: View | null = null;
  /** Direção do enquadramento, em radianos */
  private baseYaw = 0;
  private basePitch = 0;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly opts: DiveOptions,
  ) {
    this.renderer = new WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.renderer.setClearColor(new Color(BACKGROUND), 1);
    this.scene.matrixWorldAutoUpdate = false;
    this.camera.rotation.order = 'YXZ';

    this.room = buildRoom();
    this.drawn = Math.round(this.room.count * opts.density);

    this.bars = new RawShaderMaterial({
      glslVersion: GLSL3,
      vertexShader: barVertex.replace('#version 300 es\n', ''),
      fragmentShader: barFragment.replace('#version 300 es\n', ''),
      uniforms: {
        u_viewProj: { value: this.viewProj },
        u_res: { value: new Vector2(1, 1) },
        u_focal: { value: 1 },
        u_time: { value: 0 },
        u_motion: { value: opts.reducedMotion ? 0 : 1 },
        u_size: { value: Math.pow(1 / opts.density, 0.2) },
        u_fog: { value: 0.0155 },
        u_px: { value: 1 },
      },
    });

    // Primeiro os volumes pretos: o teste de profundidade corta o que está atrás.
    const occluders = new Mesh(this.occluderGeometry(), new MeshBasicMaterial({ color: BACKGROUND, toneMapped: false }));
    occluders.renderOrder = 0;
    const bars = new Mesh(this.barGeometry(), this.bars);
    bars.renderOrder = 1;
    for (const m of [occluders, bars]) {
      m.frustumCulled = false;
      m.matrixAutoUpdate = false;
      this.scene.add(m);
    }
  }

  setView(view: View): void {
    this.view = view;
    this.resize();
  }

  resize(): void {
    const w = this.canvas.clientWidth || innerWidth;
    const h = this.canvas.clientHeight || innerHeight;
    const dpr = Math.min(devicePixelRatio || 1, this.opts.maxDpr);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);

    const aspect = w / h;
    const v = this.view;
    this.camera.aspect = aspect;
    if (v) {
      // No retrato abre o campo vertical, para caber uma largura mínima da cena.
      const minH = (46 * Math.PI) / 180;
      const need = (2 * Math.atan(Math.tan(minH / 2) / aspect) * 180) / Math.PI;
      this.camera.fov = Math.min(Math.max(v.fov, need), 84);
      const [tx, ty, tz] = aspect < 0.8 && v.portraitTarget ? v.portraitTarget : v.target;
      const dx = tx - v.pos[0];
      const dy = ty - v.pos[1];
      const dz = tz - v.pos[2];
      this.baseYaw = Math.atan2(-dx, -dz);
      this.basePitch = Math.atan2(dy, Math.hypot(dx, dz));
      this.look(0, 0);
    }
    this.camera.updateProjectionMatrix();

    const u = this.bars.uniforms;
    const size = this.renderer.getDrawingBufferSize(u.u_res.value as Vector2);
    u.u_focal.value = size.y / (2 * Math.tan((this.camera.fov * Math.PI) / 360));
    u.u_px.value = dpr;
  }

  /** Gira a partir do enquadramento (graus; positivo é direita e cima). */
  look(yaw: number, pitch: number): void {
    const v = this.view;
    if (!v) return;
    const y = (yaw * Math.PI) / 180;
    const p = (pitch * Math.PI) / 180;
    this.camera.rotation.set(this.basePitch + p, this.baseYaw - y, 0);
    // A cabeça gira em torno do pescoço: o leve deslocamento dá profundidade.
    const side = Math.sin(y) * NECK;
    this.camera.position.set(v.pos[0] + Math.cos(this.baseYaw) * side, v.pos[1] + Math.sin(p) * NECK * 0.4, v.pos[2] - Math.sin(this.baseYaw) * side);
  }

  /** Graus que um px de tela cobre no centro da imagem. */
  get degPerPx(): number {
    return this.camera.fov / (this.canvas.clientHeight || innerHeight);
  }

  render(time: number): void {
    this.camera.updateMatrixWorld();
    this.viewProj.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse);
    this.bars.uniforms.u_time.value = time;
    this.renderer.render(this.scene, this.camera);
  }

  private barGeometry(): InstancedBufferGeometry {
    const g = new InstancedBufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array([-0.5, 0, 0.5, 0, 0.5, 1, -0.5, 1]), 2));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('a_pos', new InstancedBufferAttribute(this.room.pos, 3));
    g.setAttribute('a_dim', new InstancedBufferAttribute(this.room.dim, 4));
    g.setAttribute('a_fx', new InstancedBufferAttribute(this.room.fx, 4, true));
    g.instanceCount = this.drawn;
    // Sem corte por volume; informado à mão porque o quad só tem x e y.
    g.boundingSphere = new Sphere(new Vector3(), 200);
    return g;
  }

  /** Junta caixas, tubos e o terreno numa geometria só. */
  private occluderGeometry(): BufferGeometry {
    const parts: BufferGeometry[] = [];
    for (const { min, max } of this.room.boxes) {
      const g = new BoxGeometry(max[0] - min[0], max[1] - min[1], max[2] - min[2]);
      g.translate((min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2);
      parts.push(g);
    }
    for (const t of this.room.tubes) {
      const a = new Vector3(...t.a);
      const b = new Vector3(...t.b);
      const dir = b.clone().sub(a);
      const g = new CylinderGeometry(t.rb, t.ra, dir.length(), 20, 1);
      g.applyQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), dir.normalize()));
      const mid = a.add(b).multiplyScalar(0.5);
      g.translate(mid.x, mid.y, mid.z);
      parts.push(g);
    }
    const floor = new PlaneGeometry(60, 62, 120, 124);
    floor.rotateX(-Math.PI / 2);
    floor.translate(0, 0, -13);
    const p = floor.getAttribute('position');
    for (let i = 0; i < p.count; i++) p.setY(i, ground(p.getX(i), p.getZ(i)) - 0.1);
    parts.push(floor);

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
