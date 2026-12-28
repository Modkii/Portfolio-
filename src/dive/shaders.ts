/**
 * Barrinhas: um quad por instância, sempre na vertical do mundo e de frente
 * para a câmera. A luz já vem calculada por barrinha (room.ts); aqui entram
 * perspectiva, névoa, tremulação e a paleta cinza.
 */
export const barVertex = /* glsl */ `#version 300 es
precision highp float;

in vec2 position;   // x: -0.5..0.5, y: 0..1
in vec3 a_pos;      // base da barrinha
in vec4 a_dim;      // largura, altura, luz, semente
in vec4 a_fx;       // vermelho, sobe, pulsa, letra

uniform mat4 u_viewProj;
uniform vec2 u_res;      // px do buffer
uniform float u_focal;   // px por unidade a 1 m
uniform float u_time;
uniform float u_motion;  // 0 com movimento reduzido
uniform float u_size;    // compensa a densidade menor
uniform float u_fog;
uniform float u_px;      // px do buffer por px de CSS
uniform float u_warp;    // 0 parado, 1 no meio da viagem
uniform float u_mirror;  // 1 para o reflexo na água
uniform float u_water;   // altura da água

out vec3 v_color;
out float v_y;

float hash(float n) { return fract(sin(n) * 43758.5453); }

vec3 palette(float l) {
  // preto -> grafite -> cinza-aço -> quase branco
  vec3 c0 = vec3(0.031, 0.035, 0.039);
  vec3 c1 = vec3(0.190, 0.208, 0.224);
  vec3 c2 = vec3(0.500, 0.540, 0.565);
  vec3 c3 = vec3(0.925, 0.937, 0.933);
  vec3 c = mix(c0, c1, smoothstep(0.0, 0.2, l));
  c = mix(c, c2, smoothstep(0.15, 0.56, l));
  return mix(c, c3, smoothstep(0.55, 1.08, l));
}

void main() {
  float seed = a_dim.w;
  vec3 p = a_pos;
  float h = a_dim.y;
  float t = u_time * u_motion;

  // Poeira de dados: sobe devagar e recomeça.
  if (a_fx.y > 0.0) p.y = mod(p.y + t * (0.12 + 0.35 * hash(seed * 91.7)) * a_fx.y, 26.0);

  // Tremulação: respiração lenta mais um salto curto e raro.
  float slot = floor(t * 9.0 + seed * 37.0);
  float jump = step(0.985 - 0.12 * u_warp, hash(slot * 1.37 + seed * 511.0));
  // Letra treme bem menos, para continuar legível.
  float text = a_fx.w;
  jump *= mix(1.0, step(0.9, hash(slot * 0.71 + seed * 97.0)), text);
  p.y += jump * (hash(slot + seed) - 0.5) * 0.25;
  h *= 1.0 + mix(0.18, 0.0, text) * sin(t * (0.8 + 2.4 * seed) + seed * 40.0) + jump * 1.5;

  // Falha: de vez em quando uma fiada inteira da sala sai do lugar por um instante.
  float beat = floor(t * 7.0);
  float strip = floor(p.y * 1.6);
  float slip = step(0.93, hash(beat * 3.1)) * step(0.8, hash(strip * 1.7 + beat * 5.3)) * step(0.001, u_motion) * (1.0 - text);
  p.x += slip * (hash(strip + beat) - 0.5) * 0.5;

  // Viagem: o sinal escorre na vertical e fiadas inteiras saem do lugar.
  h *= 1.0 + u_warp * (2.0 + 9.0 * hash(seed * 23.0));
  float row = floor(p.y * 2.2) + floor(t * 14.0) * 7.0;
  p.x += u_warp * step(0.86, hash(row)) * (hash(row + 3.0) - 0.5) * 1.6;

  if (u_mirror > 0.5) {
    // Reflexo: espelha na água, estica e ondula por fiada.
    float over = p.y - u_water;
    h *= 1.7;
    p.y = u_water - over - h;
    p.x += sin(p.y * 3.1 + t * 0.9) * 0.035 + (hash(floor(p.y * 5.0)) - 0.5) * 0.12;
    if (over < 0.0 || a_fx.y > 0.0) h = 0.0;
  }

  vec4 lo = u_viewProj * vec4(p, 1.0);
  vec4 hi = u_viewProj * vec4(p + vec3(0.0, h, 0.0), 1.0);
  float d = min(lo.w, hi.w);

  float light = a_dim.z;
  light *= 0.86 + 0.14 * sin(t * (1.1 + 3.0 * hash(seed * 7.0)) + seed * 80.0);
  light *= mix(1.0, 0.72 + 0.28 * sin(t * 1.3 - p.y * 0.5), a_fx.z);
  // Sombra que atravessa a sala do fundo para a frente, como algo enorme passando.
  float wave = 0.5 + 0.5 * sin(p.z * 0.11 - t * 0.55 + sin(p.x * 0.09) * 0.8);
  light *= 1.0 - 0.5 * smoothstep(0.62, 1.0, wave) * (1.0 - 0.75 * text) * step(0.001, u_motion);
  light += jump * 0.25 * step(0.05, light);
  light *= 1.0 - 0.68 * u_warp;
  light *= exp(-pow(max(d - 6.0, 0.0) * u_fog, 1.3));
  light *= 1.0 - 0.22 * u_mirror;
  if (h <= 0.0) light = 0.0;
  // Perto demais da lente: some, em vez de virar um bloco. Fios altos e poeira somem antes.
  float loose = (1.0 - text) * max(step(0.4, a_dim.y), step(0.01, a_fx.y));
  light *= smoothstep(mix(0.8, 3.0, loose), mix(2.2, 7.0, loose), d);

  // Largura mínima de 1 px: o que falta de largura vira menos brilho.
  float wpx = a_dim.x * mix(u_size, 1.0, text) * u_focal / max(d, 0.01);
  float wdraw = max(wpx, 1.05 * u_px);
  light *= mix(1.0, clamp(wpx / wdraw, 0.0, 1.0), 0.35);

  if (d < 0.4 || light < 0.012) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    v_color = vec3(0.0);
    v_y = 0.0;
    return;
  }

  // Altura mínima, para a barrinha continuar em pé ao longe.
  float hpx = abs(hi.y / hi.w - lo.y / lo.w) * 0.5 * u_res.y;
  float stretch = max(1.0, 1.7 * u_px / max(hpx, 0.05));
  vec4 c = mix(lo, hi, position.y * min(stretch, 6.0));
  c.x += position.x * wdraw * 2.0 / u_res.x * c.w;
  gl_Position = c;

  vec3 col = palette(clamp(light, 0.0, 1.0));
  vec3 red = vec3(0.62, 0.06, 0.09) * (0.35 + 1.1 * light);
  v_color = mix(col, red, a_fx.x);
  v_y = position.y;
}
`;

export const barFragment = /* glsl */ `#version 300 es
precision mediump float;
in vec3 v_color;
in float v_y;
out vec4 o_color;
void main() {
  // topo mais claro que a base: a barrinha parece escorrer
  o_color = vec4(mix(vec3(0.031, 0.035, 0.039), v_color, 0.55 + 0.45 * v_y), 1.0);
}
`;

/** Barrinhas por losango e quantos losangos cabem de uma vez. */
export const MARK_BARS = 44;
export const MARK_SLOTS = 4;

/**
 * Marcadores: losango de barrinhas em tamanho de tela, com um fio até o chão.
 * Pulsa de leve e cresce com o destaque (mouse em cima ou foco).
 */
export const markVertex = /* glsl */ `#version 300 es
precision highp float;

in vec2 position;
uniform mat4 u_viewProj;
uniform vec2 u_res;
uniform float u_time;
uniform float u_motion;
uniform float u_px;
uniform float u_warp;
uniform vec4 u_marks[${MARK_SLOTS}];  // posição e destaque; destaque < 0 é vaga livre

out vec3 v_color;
out float v_y;

float hash(float n) { return fract(sin(n) * 43758.5453); }

void main() {
  int slot = gl_InstanceID / ${MARK_BARS};
  float i = float(gl_InstanceID - slot * ${MARK_BARS});
  vec4 m = u_marks[slot];
  vec4 c = u_viewProj * vec4(m.xyz, 1.0);
  if (m.w < 0.0 || c.w < 0.5) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    v_color = vec3(0.0);
    v_y = 0.0;
    return;
  }
  float t = u_time * u_motion;
  float pulse = 0.5 + 0.5 * sin(t * 2.4 + float(slot) * 1.7);
  float r = 11.0 + 1.6 * pulse + 6.0 * m.w;
  vec2 at;
  vec2 size;
  float light;
  if (i < 32.0) {
    // contorno do losango, 8 barrinhas por lado
    float k = i / 8.0;
    float side = floor(k);
    float f = fract(k);
    vec2 a = side < 1.0 ? vec2(0.0, 1.0) : side < 2.0 ? vec2(1.0, 0.0) : side < 3.0 ? vec2(0.0, -1.0) : vec2(-1.0, 0.0);
    vec2 b = side < 1.0 ? vec2(1.0, 0.0) : side < 2.0 ? vec2(0.0, -1.0) : side < 3.0 ? vec2(-1.0, 0.0) : vec2(0.0, 1.0);
    at = mix(a, b, f) * r;
    size = vec2(1.6, 4.2);
    light = 0.62 + 0.18 * pulse + 0.2 * m.w;
  } else if (i < 35.0) {
    // miolo
    at = vec2((i - 33.0) * 3.2, 0.0);
    size = vec2(1.6, 3.0 + 4.0 * m.w + 2.0 * hash(i));
    light = 0.5 + 0.45 * m.w;
  } else {
    // fio escorrendo do losango
    float k = i - 35.0;
    at = vec2(0.0, -r - 7.0 - k * 5.0);
    size = vec2(1.0, 3.0);
    light = 0.42 * (1.0 - k / 9.0) * (0.6 + 0.4 * sin(t * 3.0 - k));
  }
  at.x += step(0.97, hash(floor(t * 8.0) + i * 3.1)) * 3.0;
  // Na viagem o losango encolhe até sumir; escurecer deixaria um recorte preto.
  float shown = 1.0 - smoothstep(0.02, 0.2, u_warp);
  at *= shown;
  size *= shown;
  vec2 px = at + vec2(position.x * size.x, (position.y - 0.5) * size.y);
  gl_Position = vec4(c.xy / c.w + px * u_px * 2.0 / u_res, 0.0, 1.0);
  v_color = vec3(0.925, 0.937, 0.933) * light;
  v_y = 1.0;
}
`;
