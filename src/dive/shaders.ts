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
in vec4 a_fx;       // vermelho, sobe, pulsa, glitch

uniform mat4 u_viewProj;
uniform vec2 u_res;      // px do buffer
uniform float u_focal;   // px por unidade a 1 m
uniform float u_time;
uniform float u_motion;  // 0 com movimento reduzido
uniform float u_size;    // compensa a densidade menor
uniform float u_fog;
uniform float u_px;      // px do buffer por px de CSS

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
  if (a_fx.y > 0.0) p.y = mod(p.y + t * (0.12 + 0.35 * hash(seed * 91.7)) * a_fx.y, 13.0);

  // Tremulação: respiração lenta mais um salto curto e raro.
  float slot = floor(t * 9.0 + seed * 37.0);
  float jump = step(0.985, hash(slot * 1.37 + seed * 511.0));
  p.y += jump * (hash(slot + seed) - 0.5) * 0.25;
  h *= 1.0 + 0.18 * sin(t * (0.8 + 2.4 * seed) + seed * 40.0) + jump * 1.5;

  vec4 lo = u_viewProj * vec4(p, 1.0);
  vec4 hi = u_viewProj * vec4(p + vec3(0.0, h, 0.0), 1.0);
  float d = min(lo.w, hi.w);

  float light = a_dim.z;
  light *= 0.86 + 0.14 * sin(t * (1.1 + 3.0 * hash(seed * 7.0)) + seed * 80.0);
  light *= mix(1.0, 0.72 + 0.28 * sin(t * 1.3 - p.y * 0.5), a_fx.z);
  light += jump * 0.25 * step(0.05, light);
  light *= exp(-pow(max(d - 6.0, 0.0) * u_fog, 1.3));
  // Perto demais da lente: some, em vez de virar um bloco. Fios altos e poeira somem antes.
  float loose = max(step(0.4, a_dim.y), step(0.01, a_fx.y));
  light *= smoothstep(mix(0.8, 3.0, loose), mix(2.2, 7.0, loose), d);

  // Largura mínima de 1 px: o que falta de largura vira menos brilho.
  float wpx = a_dim.x * u_size * u_focal / max(d, 0.01);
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
