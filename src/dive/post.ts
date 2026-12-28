/**
 * Acabamento da imagem, escrito à mão. A sala é desenhada numa textura; dela sai
 * um brilho em tamanho reduzido, e um passe de tela cheia junta tudo: brilho que
 * escorre, bordas fora de foco com as cores separadas, vinheta e grão.
 *
 * O alfa da sala diz o que é cenário (1) e o que é para ler ou olhar (perto de 0:
 * letras e fotos). Borrado junto com o brilho, ele vira uma máscara folgada, e em
 * volta dessas partes a imagem fica nítida e sem cor.
 */
import {
  BufferAttribute,
  BufferGeometry,
  Camera,
  GLSL3,
  LinearFilter,
  Mesh,
  RawShaderMaterial,
  Scene,
  Vector2,
  WebGLRenderTarget,
  type IUniform,
  type Texture,
  type WebGLRenderer,
} from 'three';

const vertex = /* glsl */ `
precision highp float;
in vec3 position;
out vec2 v_uv;
void main() {
  v_uv = position.xy * 0.5 + 0.5;
  gl_Position = vec4(position, 1.0);
}
`;

/** Só o que é claro passa, já reduzido; no alfa, a máscara do que é para ler. */
const bright = /* glsl */ `
precision highp float;
in vec2 v_uv;
uniform sampler2D u_from;
uniform vec2 u_texel;     // px da imagem de origem
uniform float u_spread;   // metade do quanto se reduz
out vec4 o_color;
void main() {
  vec4 sum = vec4(0.0);
  for (int i = 0; i < 4; i++) {
    vec2 at = (vec2(i & 1, i >> 1) - 0.5) * u_spread * u_texel;
    vec4 c = texture(u_from, v_uv + at);
    float light = max(c.r, max(c.g, c.b));
    sum += vec4(c.rgb * smoothstep(0.14, 0.7, light) * c.a, 1.0 - c.a);
  }
  o_color = sum * 0.25;
}
`;

/** De lado o borrão é curto; na vertical é longo, e em algumas colunas escorre. */
const blur = /* glsl */ `
precision highp float;
in vec2 v_uv;
uniform sampler2D u_from;
uniform vec2 u_step;
uniform float u_run;
out vec4 o_color;
float hash(float n) { return fract(sin(n) * 43758.5453); }
void main() {
  float run = hash(floor(v_uv.x * 210.0) * 1.31);
  float down = 1.0 + u_run * (0.6 + 3.4 * smoothstep(0.84, 1.0, run));
  vec4 sum = vec4(0.0);
  float total = 0.0;
  for (int i = -6; i <= 6; i++) {
    float k = float(i);
    float w = exp(-k * k / 14.0);
    // Para cima (de onde a luz vem) a busca vai mais longe: o brilho pende para baixo.
    sum += texture(u_from, v_uv + u_step * k * (i > 0 ? down : 1.0)) * w;
    total += w;
  }
  o_color = sum / total;
}
`;

const finish = /* glsl */ `
precision highp float;
in vec2 v_uv;
uniform sampler2D u_from;
uniform sampler2D u_glow;
uniform vec2 u_res;
uniform float u_px;
uniform float u_time;
uniform float u_motion;
uniform float u_warp;
out vec4 o_color;

float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

void main() {
  vec2 c = v_uv - 0.5;
  float far = length(c * vec2(1.08, 0.9)) * 1.42;   // 0 no meio, 1 no canto; o chão pesa menos
  vec4 glow = texture(u_glow, v_uv);
  float keep = smoothstep(0.02, 0.14, glow.a);
  float edge = smoothstep(0.5, 1.0, far) * (1.0 - keep);

  vec3 col;
  if (edge + u_warp < 0.004) {
    col = texture(u_from, v_uv).rgb;
  } else {
    // Oito leituras em linha com o centro: juntas borram, e cada uma pesa mais
    // numa cor, o que separa as cores na mesma conta.
    float turn = hash(gl_FragCoord.xy) * 6.283;
    // Na viagem o borrão é longo: cada px começa num lugar, senão as leituras viram trama.
    float start = mix(0.5, hash(gl_FragCoord.yx + 9.0), min(1.0, u_warp * 8.0));
    // E as cores quase não se separam, para o cinza não ganhar franjas azuis.
    float split = 1.3 - 0.95 * min(1.0, u_warp * 2.0);
    vec2 disc = 2.0 * u_px * edge / u_res;
    vec2 pull = c * (0.007 * edge + 0.13 * u_warp);
    vec3 sum = vec3(0.0);
    vec3 total = vec3(0.0);
    for (int i = 0; i < 8; i++) {
      float s = (float(i) + start) / 8.0;
      float a = turn + float(i) * 2.4;
      vec3 w = 1.0 + split * (s - 0.5) * vec3(1.0, 0.0, -1.0);
      sum += w * texture(u_from, v_uv + disc * sqrt(s) * vec2(cos(a), sin(a)) + pull * (s - 0.5)).rgb;
      total += w;
    }
    col = sum / total;
  }

  // O brilho tira o azulado do cinza, satura devagar e só ocupa o que falta para o
  // branco: onde há muita barrinha junta, elas continuam separadas.
  vec3 shine = glow.rgb * vec3(1.05, 1.0, 0.965) * (1.35 + 0.5 * u_warp) * (1.0 - 0.7 * keep);
  shine /= 1.0 + 1.7 * max(shine.r, shine.g);
  col += shine * (1.0 - col);
  // Vinheta: fecha as bordas, menos onde há o que ler.
  col *= 1.0 - 0.62 * smoothstep(0.55, 1.08, far) * (1.0 - keep);

  float light = max(col.r, max(col.g, col.b));
  float tick = floor(u_time * u_motion * 18.0);
  float grain = hash(gl_FragCoord.xy / max(1.0, u_px) + mod(tick, 64.0) * vec2(37.0, 17.0)) - 0.5;
  col += grain * (0.016 + 0.075 * light) * (1.0 - 0.7 * keep);
  o_color = vec4(col, 1.0);
}
`;

export class Post {
  /** Onde a sala é desenhada */
  readonly target = new WebGLRenderTarget(1, 1, { minFilter: LinearFilter, magFilter: LinearFilter, generateMipmaps: false });
  private readonly small: WebGLRenderTarget;
  private readonly ping: WebGLRenderTarget;
  private readonly pong: WebGLRenderTarget;
  private readonly scene = new Scene();
  private readonly camera = new Camera();
  private readonly screen: Mesh;
  private readonly bright: RawShaderMaterial;
  private readonly blur: RawShaderMaterial;
  private readonly finish: RawShaderMaterial;
  private readonly along = new Vector2();
  private readonly down = new Vector2();

  /** `scale`: o brilho é tirado a 1/scale do tamanho da tela e borrado à metade disso. */
  constructor(
    shared: Record<'u_res' | 'u_px' | 'u_time' | 'u_motion' | 'u_warp', IUniform>,
    private scale: number,
  ) {
    const small = (): WebGLRenderTarget => new WebGLRenderTarget(1, 1, { minFilter: LinearFilter, magFilter: LinearFilter, generateMipmaps: false, depthBuffer: false });
    [this.small, this.ping, this.pong] = [small(), small(), small()];
    const pass = (fragmentShader: string, uniforms: Record<string, IUniform>): RawShaderMaterial =>
      new RawShaderMaterial({ glslVersion: GLSL3, vertexShader: vertex, fragmentShader, uniforms: { u_from: { value: null }, ...uniforms }, depthTest: false, depthWrite: false });
    this.bright = pass(bright, { u_texel: { value: new Vector2() }, u_spread: { value: 0 } });
    this.blur = pass(blur, { u_step: { value: this.along }, u_run: { value: 0 } });
    this.finish = pass(finish, { ...shared, u_glow: { value: this.pong.texture } });

    // Um triângulo só, maior que a tela.
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    this.screen = new Mesh(g, this.finish);
    this.screen.frustumCulled = false;
    this.scene.add(this.screen);
  }

  resize(w: number, h: number, scale = this.scale): void {
    this.scale = scale;
    this.bright.uniforms.u_spread.value = scale / 2;
    this.target.setSize(w, h);
    const at = (k: number): [number, number] => [Math.max(1, Math.round(w / k)), Math.max(1, Math.round(h / k))];
    this.small.setSize(...at(this.scale));
    this.ping.setSize(...at(this.scale * 2));
    this.pong.setSize(...at(this.scale * 2));
    (this.bright.uniforms.u_texel.value as Vector2).set(1 / w, 1 / h);
    // Em fração da altura, para o brilho ter o mesmo tamanho em qualquer tela.
    this.along.set((0.0022 * h) / w, 0);
    this.down.set(0, 0.0046);
  }

  render(renderer: WebGLRenderer): void {
    this.pass(renderer, this.bright, this.target.texture, this.small);
    this.blur.uniforms.u_step.value = this.along;
    this.blur.uniforms.u_run.value = 0;
    this.pass(renderer, this.blur, this.small.texture, this.ping);
    this.blur.uniforms.u_step.value = this.down;
    this.blur.uniforms.u_run.value = 1;
    this.pass(renderer, this.blur, this.ping.texture, this.pong);
    this.pass(renderer, this.finish, this.target.texture, null);
  }

  private pass(renderer: WebGLRenderer, material: RawShaderMaterial, from: Texture, to: WebGLRenderTarget | null): void {
    material.uniforms.u_from.value = from;
    this.screen.material = material;
    renderer.setRenderTarget(to);
    renderer.render(this.scene, this.camera);
  }
}
