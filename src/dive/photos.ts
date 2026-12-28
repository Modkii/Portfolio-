/**
 * As fotos nos blocos. De longe cada uma é feita de barrinhas coloridas; ao
 * chegar perto, as barrinhas se fecham uma a uma até a foto inteira, sem corte
 * nem filtro.
 */
import { DataTexture, GLSL3, LinearFilter, LinearMipmapLinearFilter, Mesh, PlaneGeometry, RawShaderMaterial, Texture, type IUniform, type WebGLRenderer } from 'three';

import { content } from '../content';
import { onFace } from './builder';
import { faces, PHOTO } from './gallery';
import { TALL } from './rig';

const BLOCK_FRONT = 2.3; // meia espessura do bloco

const vertex = /* glsl */ `
precision highp float;
in vec3 position;
in vec2 uv;
uniform mat4 modelMatrix;
uniform mat4 u_viewProj;
out vec2 v_uv;
out float v_d;
void main() {
  v_uv = vec2(uv.x, 1.0 - uv.y);
  gl_Position = u_viewProj * modelMatrix * vec4(position, 1.0);
  v_d = gl_Position.w;
}
`;

const fragment = /* glsl */ `
precision highp float;
in vec2 v_uv;
in float v_d;
uniform sampler2D u_photo;
uniform float u_ready;
uniform float u_time;
uniform float u_motion;
uniform float u_warp;
uniform float u_gather;
uniform float u_back;    // m a mais de recuo, com a tela em pé
out vec4 o_color;

const vec3 BG = vec3(0.031, 0.035, 0.039);
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

void main() {
  float t = u_time * u_motion;
  vec2 uv = v_uv;
  // Viagem: fiadas inteiras saem do lugar, como no resto da sala.
  float row = floor(uv.y * 26.0) + floor(t * 14.0) * 7.0;
  uv.x += u_warp * step(0.8, hash(vec2(row, 2.0))) * (hash(vec2(row, 5.0)) - 0.5) * 0.3;

  // Barrinhas: colunas estreitas, cada uma com a própria altura de corte.
  float col = floor(uv.x * 84.0);
  float y = uv.y * 46.0 + hash(vec2(col, 1.0)) * 7.0;
  vec2 cell = vec2(col, floor(y));
  vec2 in_cell = vec2(fract(uv.x * 84.0), fract(y));
  float seed = hash(cell);
  vec2 center = vec2((col + 0.5) / 84.0, (cell.y + 0.5 - hash(vec2(col, 1.0)) * 7.0) / 46.0);
  vec3 bar = textureLod(u_photo, clamp(center, 0.0, 1.0), 4.0).rgb;
  float gap = step(0.14, in_cell.x) * step(in_cell.x, 0.86) * step(0.06 + 0.3 * seed, in_cell.y);
  bar = mix(BG, bar * (1.05 + 0.25 * seed) + 0.012, gap);

  vec3 photo = texture(u_photo, uv).rgb;
  // Perto o bastante, cada barrinha vira o pedaço dela da foto.
  float near = 1.0 - smoothstep(22.0, 40.0, v_d - u_back);
  float open = step(seed * 0.96 + 0.02, near) * (1.0 - step(0.9 - 0.5 * u_warp, seed) * step(0.05, u_warp));
  vec3 c = mix(bar, photo, open);

  c = mix(BG, c, u_ready * step(seed, u_ready * 1.02));
  float fog = exp(-pow(max(v_d - 14.0, 0.0) * 0.0125, 1.3));
  o_color = vec4(mix(BG, c, fog * (1.0 - 0.45 * u_warp) * (1.0 - smoothstep(0.0, 0.35, u_gather))), 0.0);  // alfa 0: o acabamento não mexe na foto
}
`;

export class Photos {
  readonly meshes: Mesh[];
  private readonly ready: IUniform<number>[] = [];
  private readonly textures: (Texture | null)[] = [];
  private readonly back = { value: 0 };
  private asked = false;

  constructor(shared: Record<string, IUniform>) {
    const blank = new DataTexture(new Uint8Array([8, 9, 10, 255]), 1, 1);
    blank.needsUpdate = true;
    this.meshes = faces.map((f, i) => {
      const ready = (this.ready[i] = { value: 0 });
      const material = new RawShaderMaterial({
        glslVersion: GLSL3,
        vertexShader: vertex,
        fragmentShader: fragment,
        uniforms: { ...shared, u_photo: { value: blank }, u_ready: ready, u_back: this.back },
      });
      const mesh = new Mesh(new PlaneGeometry(PHOTO.w, PHOTO.h), material);
      const [x, z] = onFace(f, 0, BLOCK_FRONT + PHOTO.out);
      mesh.position.set(x, PHOTO.y + PHOTO.h / 2, z);
      mesh.rotation.y = f.yaw;
      mesh.updateMatrixWorld();
      return mesh;
    });
  }

  /** Baixa e manda para a placa. Chamado antes de entrar na sala; só vale uma vez. */
  load(renderer: WebGLRenderer, width: number): void {
    if (this.asked) return;
    this.asked = true;
    content.photography.photos.forEach(async ({ image }, i) => {
      const img = new Image();
      img.src = image.src ?? '';
      try {
        await img.decode();
      } catch {
        console.warn(`Foto não carregou: ${image.src}`);
        return;
      }
      // Reduz no celular, para não gastar memória com px que não aparecem.
      const k = Math.min(1, width / img.naturalWidth);
      const c = document.createElement('canvas');
      c.width = Math.round(img.naturalWidth * k);
      c.height = Math.round(img.naturalHeight * k);
      c.getContext('2d')?.drawImage(img, 0, 0, c.width, c.height);
      const tex = new Texture(c);
      tex.flipY = false;
      tex.minFilter = LinearMipmapLinearFilter;
      tex.magFilter = LinearFilter;
      tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
      tex.needsUpdate = true;
      renderer.initTexture(tex);
      this.textures[i] = tex;
      (this.meshes[i].material as RawShaderMaterial).uniforms.u_photo.value = tex;
    });
  }

  /** Tela em pé olha de mais longe: a foto se fecha mais longe também. */
  fit(aspect: number): void {
    this.back.value = aspect < TALL ? 11 : 0;
  }

  /** As fotos carregadas aparecem barrinha por barrinha. */
  update(dt: number, instant: boolean): void {
    this.ready.forEach((r, i) => {
      if (this.textures[i]) r.value = instant ? 1 : Math.min(1, r.value + dt / 0.9);
    });
  }
}
