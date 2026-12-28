/**
 * Shaders do motor de tinta em pontos (WebGL2, GLSL ES 3.00).
 *
 * UPDATE_VS roda por transform feedback: lê o estado de cada partícula
 * (x, y, viva, semente) e escreve o estado seguinte. Nada passa pela CPU.
 * RENDER_VS/RENDER_FS desenham cada partícula viva como um ponto sólido.
 * As posições são em px CSS do documento; o render desloca pelo scroll.
 */

import { SPIN } from '../crossing';

/** Simplex noise 3D (Ashima Arts / Stefan Gustavson, licença MIT). */
const NOISE_GLSL = /* glsl */ `
vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 mod289(vec4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 permute(vec4 x) { return mod289(((x * 34.0) + 1.0) * x); }
vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }

float snoise(vec3 v) {
  const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);
  const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
  vec3 i = floor(v + dot(v, C.yyy));
  vec3 x0 = v - i + dot(i, C.xxx);
  vec3 g = step(x0.yzx, x0.xyz);
  vec3 l = 1.0 - g;
  vec3 i1 = min(g.xyz, l.zxy);
  vec3 i2 = max(g.xyz, l.zxy);
  vec3 x1 = x0 - i1 + C.xxx;
  vec3 x2 = x0 - i2 + C.yyy;
  vec3 x3 = x0 - D.yyy;
  i = mod289(i);
  vec4 p = permute(permute(permute(
            i.z + vec4(0.0, i1.z, i2.z, 1.0))
          + i.y + vec4(0.0, i1.y, i2.y, 1.0))
          + i.x + vec4(0.0, i1.x, i2.x, 1.0));
  float n_ = 0.142857142857;
  vec3 ns = n_ * D.wyz - D.xzx;
  vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
  vec4 x_ = floor(j * ns.z);
  vec4 y_ = floor(j - 7.0 * x_);
  vec4 x = x_ * ns.x + ns.yyyy;
  vec4 y = y_ * ns.x + ns.yyyy;
  vec4 h = 1.0 - abs(x) - abs(y);
  vec4 b0 = vec4(x.xy, y.xy);
  vec4 b1 = vec4(x.zw, y.zw);
  vec4 s0 = floor(b0) * 2.0 + 1.0;
  vec4 s1 = floor(b1) * 2.0 + 1.0;
  vec4 sh = -step(h, vec4(0.0));
  vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
  vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;
  vec3 p0 = vec3(a0.xy, h.x);
  vec3 p1 = vec3(a0.zw, h.y);
  vec3 p2 = vec3(a1.xy, h.z);
  vec3 p3 = vec3(a1.zw, h.w);
  vec4 norm = taylorInvSqrt(vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)));
  p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
  vec4 m = max(0.6 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);
  m = m * m;
  return 42.0 * dot(m * m, vec4(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3)));
}
`;

export const UPDATE_VS = /* glsl */ `#version 300 es
precision highp float;
precision highp int;

in vec4 a_state;   // x, y (px CSS do documento), viva (0/1), semente
in float a_id;     // índice da partícula no pool

uniform float u_dt;          // segundos
uniform float u_noiseTime;   // tempo do ruído (já escalado pela velocidade)
uniform vec4 u_flow;         // amp1 (px/s), escala1 (1/px), amp2, escala2
uniform vec4 u_cursor;       // x, y, dir.x * força, dir.y * força
uniform float u_cursorSigma; // largura do sopro (px)
uniform int u_dropCount;
uniform vec4 u_drops[8];     // cx, cy, incremento de r², 0
uniform int u_rangeCount;
uniform vec4 u_rangeA[24];   // id inicial, id final, cx, cy
uniform vec4 u_rangeB[24];   // raio interno, raio externo, expoente, proporção x
uniform int u_islandCount;
uniform vec4 u_islands[24];  // x, y, largura, altura: blocos que a tinta contorna
uniform vec2 u_island;       // margem (px), empurrão (px/s)
uniform float u_seed;

out vec4 v_state;

${NOISE_GLSL}

uint hashu(uint x) {
  x ^= x >> 16u; x *= 0x7feb352du;
  x ^= x >> 15u; x *= 0x846ca68bu;
  x ^= x >> 16u;
  return x;
}

float rand(uint id, uint salt) {
  return float(hashu(id * 0x9e3779b1u ^ hashu(salt))) / 4294967296.0;
}

// Velocidade divergente-livre: rotacional de um campo escalar de ruído.
// s escala o domínio por eixo; s.x < s.y alonga as estruturas na horizontal,
// e o resultado continua sendo o rotacional de um campo em p, logo sem divergência.
vec2 curl(vec2 p, vec2 s, float t, float e) {
  vec2 q = p * s;
  float nx = snoise(vec3(q.x + e, q.y, t)) - snoise(vec3(q.x - e, q.y, t));
  float ny = snoise(vec3(q.x, q.y + e, t)) - snoise(vec3(q.x, q.y - e, t));
  return vec2(ny * s.y, -nx * s.x) / (2.0 * e * s.y);
}

void main() {
  vec4 s = a_state;
  uint id = uint(a_id);
  uint seed = uint(u_seed);

  // 1. Nascimento: a partícula cai numa faixa de spawn desta frame.
  for (int i = 0; i < 24; i++) {
    if (i >= u_rangeCount) break;
    vec4 ra = u_rangeA[i];
    if (a_id >= ra.x && a_id < ra.y) {
      vec4 rb = u_rangeB[i];
      float h1 = rand(id, seed);
      float h2 = rand(id, seed + 7919u);
      float u = pow(h1, rb.z);
      float rr = sqrt(mix(rb.x * rb.x, rb.y * rb.y, u));
      float ang = h2 * 6.28318530718;
      v_state = vec4(ra.z + cos(ang) * rr * rb.w, ra.w + sin(ang) * rr, 1.0, h2);
      return;
    }
  }

  if (s.z < 0.5) { v_state = s; return; }

  vec2 p = s.xy;

  // 2. Gotas: todo ponto a distância d do centro vai para sqrt(d² + Δr²).
  for (int i = 0; i < 8; i++) {
    if (i >= u_dropCount) break;
    vec4 d = u_drops[i];
    vec2 q = p - d.xy;
    float d2 = max(dot(q, q), 1e-4);
    p = d.xy + q * sqrt(1.0 + d.z / d2);
  }

  // 3. Fluxo: uma escala grande e alongada (faixas) e uma pequena (ondulação).
  vec2 v = u_flow.x * curl(p, vec2(u_flow.y * 0.45, u_flow.y), u_noiseTime, 0.002)
         + u_flow.z * curl(p + 1300.0, vec2(u_flow.w), u_noiseTime * 1.7 + 5.0, 0.004);

  // 4. Sopro do cursor: jato à frente do ponteiro, com abertura lateral.
  float f2 = dot(u_cursor.zw, u_cursor.zw);
  if (f2 > 1e-6) {
    float force = sqrt(f2);
    vec2 dir = u_cursor.zw / force;
    vec2 perp = vec2(-dir.y, dir.x);
    vec2 cq = p - u_cursor.xy;
    float along = dot(cq, dir);
    float side = dot(cq, perp);
    float sig = u_cursorSigma;
    float g = exp(-(side * side) / (2.0 * sig * sig))
            * exp(-((along - sig) * (along - sig)) / (8.0 * sig * sig));
    v += dir * force * g;
    v += perp * sign(side) * force * 0.35 * g * min(abs(side) / sig, 1.0);
  }

  // 5. Ilhas: perto de um bloco a tinta perde a componente que entra nele
  //    e escorrega pela borda; o que estiver dentro sai pela borda mais próxima.
  for (int i = 0; i < 24; i++) {
    if (i >= u_islandCount) break;
    vec4 b = u_islands[i];
    vec2 c = b.xy + b.zw * 0.5;
    vec2 q = abs(p - c) - b.zw * 0.5;
    float dOut = length(max(q, 0.0));
    float dIn = min(max(q.x, q.y), 0.0);
    float d = dOut + dIn;
    if (d < u_island.x) {
      vec2 sgn = sign(p - c + 1e-3);
      vec2 n = dOut > 0.0
        ? normalize(max(q, 0.0) * sgn)
        : (q.x > q.y ? vec2(sgn.x, 0.0) : vec2(0.0, sgn.y));
      // Cada partícula para a uma distância própria da borda (pela semente),
      // então a tinta se acumula numa faixa macia e não numa linha fina.
      float stopAt = u_island.x * (0.15 + 0.7 * s.w);
      float w = 1.0 - clamp((d - stopAt) / max(u_island.x - stopAt, 1.0), 0.0, 1.0);
      float vn = dot(v, n);
      if (vn < 0.0) v -= n * vn * w;
      v += n * u_island.y * (d < 0.0 ? 1.0 : 0.15 * w * w);
    }
  }

  p += v * u_dt;
  v_state = vec4(p, 1.0, s.w);
}
`;

/**
 * Faixa clara com espalhamento: dentro do retângulo, o claro é um disco de
 * borda orgânica (ruído) que cresce com o scroll a partir de (cx, cy), e a
 * borda de baixo é ondulada. Negativo = dentro do claro.
 */
const LIGHT_GLSL = /* glsl */ `
uniform vec4 u_spread;      // cx, cy, raio, amplitude da borda (px)
uniform float u_spreadSeed;

float lightField(vec2 p, vec4 rect) {
  if (p.x < rect.x || p.x > rect.x + rect.z || p.y < rect.y || p.y > rect.y + rect.w) return 1e5;
  vec2 d = p - u_spread.xy;
  float n = snoise(vec3(p * 0.0045, u_spreadSeed));
  float top = length(d) - u_spread.z + n * u_spread.w;
  float wave = snoise(vec3(p.x * 0.0035, 11.0, u_spreadSeed));
  float bottom = p.y - (rect.y + rect.w - 70.0 - 45.0 * wave);
  return max(top, bottom);
}
`;

export const EMPTY_FS = /* glsl */ `#version 300 es
precision highp float;
out vec4 o;
void main() { o = vec4(0.0); }
`;

export const RENDER_VS = /* glsl */ `#version 300 es
precision highp float;
in vec4 a_state;
uniform vec2 u_resolution; // px CSS
uniform vec2 u_offset;     // scroll: documento -> viewport
uniform float u_pointSize; // px de dispositivo
uniform int u_islandCount;
uniform vec4 u_islands[24];
uniform vec2 u_islandKeep; // opacidade dentro das ilhas, borda suave
uniform int u_quietCount;
uniform vec4 u_quiet[48];  // x, y, largura, altura: retângulos de texto
uniform vec2 u_quietKeep;  // opacidade dentro, largura da borda suave
uniform int u_lightCount;
uniform vec4 u_light[4];   // faixas claras do documento: ponto vira cinza claro
uniform float u_noiseTime;
uniform vec2 u_sway;       // amplitude (px) e escala (1/px) do balanço da água
uniform float u_lag;       // atraso vertical (px) da tinta em relação ao scroll
uniform vec3 u_dissolve;   // y inicial, profundidade, força (px): tinta se desfazendo
uniform float u_gather;    // 0 tinta no lugar, 1 pontos juntos no anel
uniform vec4 u_ring;       // cx, cy (documento), raio, giro
uniform vec4 u_view;       // janela em px do documento: x, y, largura, altura
uniform highp sampler2D u_ringDots; // lugares no anel, em raios
uniform highp sampler2D u_textDots; // lugares das letras à vista, em px do documento
uniform ivec2 u_dotCount;  // quantos há em cada textura
uniform vec3 u_wave;       // volta: segundos desde o começo (< 0 desligada), fim; e o giro do anel no começo, na ida e na volta
out float v_light;
out float v_alpha;

${NOISE_GLSL}
${LIGHT_GLSL}

vec2 dotAt(highp sampler2D from, int i) {
  int wide = textureSize(from, 0).x;
  return texelFetch(from, ivec2(i % wide, i / wide), 0).xy;
}

// Opacidade de um ponto em relação a um retângulo: 1 fora, k.x no miolo,
// com transição suave de k.y px a partir da borda, por dentro.
float alphaIn(vec2 p, vec4 q, vec2 k) {
  float dx = min(p.x - q.x, q.x + q.z - p.x);
  float dy = min(p.y - q.y, q.y + q.w - p.y);
  float inside = min(dx, dy);
  if (inside <= 0.0) return 1.0;
  return mix(1.0, k.x, smoothstep(0.0, k.y, inside));
}

void place(vec2 p) {
  vec2 c = (p - u_offset) / u_resolution * 2.0 - 1.0;
  gl_Position = vec4(c.x, -c.y, 0.0, 1.0);
  gl_PointSize = u_pointSize;
}

// Percurso de 0 a 1 que anda reto e pousa devagar.
float land(float x) {
  x = clamp(x, 0.0, 1.3);
  float over = max(x - 0.7, 0.0);
  return x - over * over / 1.2;
}

const float TURN = 6.2831853;
const float SPIN = ${SPIN.toFixed(3)};

// Volta da sala: o anel solta os pontos em ondas, como gotas de suminagashi. Cada
// onda é um anel que se abre, e cada ponto pousa quando ela passa pela distância
// dele. Tudo em raio e ângulo, para nenhum ponto cortar caminho pelo meio.
vec2 scatter(vec2 home, float luck, bool letter) {
  const float WAVES = 5.0;
  const float GAP = 0.24;
  float wave = floor(luck * WAVES);
  float leave = wave * GAP + 0.07 * fract(luck * 977.0);
  float t = u_wave.x - leave;
  float last = u_wave.y - WAVES * GAP;
  float reach = 1.3 * (length(u_view.zw) * 0.5 + 4.5 * u_ring.z);
  float front = reach * pow(clamp(t / last, 0.0, 1.0), 1.7);

  vec2 dot_ = dotAt(u_ringDots, gl_VertexID % max(u_dotCount.x, 1)) * u_ring.z;
  float from = length(dot_);
  float to = length(home);
  float at = atan(dot_.y, dot_.x) + u_wave.z + SPIN * min(u_wave.x, leave);
  // Quanto falta girar até o rumo dele, sempre para o lado do anel.
  float swing = mod(atan(home.y, home.x) - at - 0.6, TURN) + 0.6;

  float out_ = land(front / max(abs(to - from), 1.0));
  float side = land(front / (abs(to - from) + 0.45 * swing * min(to, from) + 1.0));
  // Sai no embalo do anel e pousa no rumo, sem nunca voltar.
  float ang = at + mix(min(SPIN * max(t, 0.0), 0.6), swing, side);
  float r = mix(from, to, out_);
  // Borda ondulada, a mesma para os vizinhos: anel de tinta na água, não compasso.
  vec2 dir = vec2(cos(ang), sin(ang));
  r += 0.16 * abs(to - from) * sin(3.14159265 * out_) * snoise(vec3(dir * 1.1, wave * 5.0 + u_wave.x * 0.35));

  v_alpha = mix(1.0, v_alpha, out_);
  if (letter) {
    // Há muito mais pontos fora da janela do que lugares nas letras: os que sobram se apagam ao sair.
    if (gl_VertexID >= u_dotCount.y * 3) v_alpha = 1.0 - clamp(t / 0.2, 0.0, 1.0);
    v_alpha *= 1.0 - smoothstep(u_wave.y - 0.4, u_wave.y, u_wave.x);
  }
  return dir * r;
}

void main() {
  if (a_state.z < 0.5) {
    gl_Position = vec4(2.0, 2.0, 0.0, 1.0);
    gl_PointSize = 0.0;
    return;
  }
  vec2 p = a_state.xy;

  // A tinta acompanha o scroll com um pequeno atraso, como água arrastada.
  p.y += u_lag;

  // No rodapé a tinta se desfaz em pontos soltos: cada ponto se afasta numa
  // direção própria (pela semente), tanto mais quanto mais fundo e quanto
  // mais o scroll avançou. Só no render: rolar de volta recompõe a forma.
  if (u_dissolve.z > 0.0 && p.y > u_dissolve.x) {
    float t = clamp((p.y - u_dissolve.x) / u_dissolve.y, 0.0, 1.0);
    float ang = a_state.w * 43.9823;
    float mag = fract(a_state.w * 13.37);
    p += vec2(cos(ang), sin(ang)) * (mag * mag) * t * u_dissolve.z;
  }

  // Balanço da água: deslocamento suave e limitado em torno da posição de
  // repouso. Dá vida sem acumular deformação, então a forma não se desfaz.
  if (u_sway.x > 0.0) {
    vec2 q = p * u_sway.y;
    p += u_sway.x * vec2(snoise(vec3(q, u_noiseTime * 0.6)), snoise(vec3(q + 41.0, u_noiseTime * 0.6 + 3.0)));
  }

  // Atrás de texto a tinta continua inteira, só mais transparente.
  float alpha = 1.0;
  for (int i = 0; i < 24; i++) {
    if (i >= u_islandCount) break;
    alpha = min(alpha, alphaIn(p, u_islands[i], u_islandKeep));
  }
  for (int i = 0; i < 48; i++) {
    if (i >= u_quietCount) break;
    alpha = min(alpha, alphaIn(p, u_quiet[i], u_quietKeep));
  }
  v_alpha = alpha;

  // Dentro do claro (já espalhado até aqui) o ponto muda de cor, sem mudar de lugar.
  float light = 0.0;
  for (int i = 0; i < 4; i++) {
    if (i >= u_lightCount) break;
    if (lightField(p, u_light[i]) < 0.0) light = 1.0;
  }
  v_light = light;

  // Passagem para a sala: cada ponto vai para um lugar fixo do anel.
  // Os que estão fora da janela saem das letras, que se desfazem junto.
  if (u_gather > 0.0 || u_wave.x >= 0.0) {
    v_light = 0.0;
    vec2 rel = p - u_view.xy;
    bool away = rel.x < -20.0 || rel.y < -20.0 || rel.x > u_view.z + 20.0 || rel.y > u_view.w + 20.0;
    if (away && u_dotCount.y > 0) {
      p = dotAt(u_textDots, gl_VertexID % u_dotCount.y);
      v_alpha = 1.0;
    }
    float luck = fract(sin(float(gl_VertexID % 65536) * 12.9898) * 43758.5453);
    if (u_wave.x >= 0.0) {
      place(u_ring.xy + scatter(p - u_ring.xy, luck, away));
      return;
    }
    float e = clamp(u_gather * 1.6 - 0.6 * luck, 0.0, 1.0);
    e = e * e * (3.0 - 2.0 * e);
    v_alpha = mix(v_alpha, 1.0, e);
    vec2 to = dotAt(u_ringDots, gl_VertexID % max(u_dotCount.x, 1));
    vec2 q = p - u_ring.xy;
    // Em raio e ângulo, sempre para o lado em que o anel gira: um redemoinho, sem ida e volta.
    float ang = atan(q.y, q.x);
    float swing = mod(atan(to.y, to.x) + u_wave.z - ang, TURN);
    ang += e * (swing + u_ring.w - u_wave.z);
    p = u_ring.xy + mix(length(q), length(to) * u_ring.z, e) * vec2(cos(ang), sin(ang));
  }

  place(p);
}
`;

export const RENDER_FS = /* glsl */ `#version 300 es
precision highp float;
in float v_light;
in float v_alpha;
uniform vec4 u_color;
uniform vec4 u_colorLight;
uniform float u_round;
out vec4 outColor;
void main() {
  if (u_round > 0.5) {
    vec2 d = gl_PointCoord - 0.5;
    if (dot(d, d) > 0.25) discard;
  }
  vec4 c = mix(u_color, u_colorLight, v_light);
  outColor = vec4(c.rgb, c.a * v_alpha);
}
`;

/** Retângulo de fundo (faixa clara), desenhado antes dos pontos. */
export const BG_VS = /* glsl */ `#version 300 es
precision highp float;
uniform vec4 u_rect;       // x, y, largura, altura (px do documento)
uniform vec2 u_resolution;
uniform vec2 u_offset;
out vec2 v_p;
void main() {
  int i = gl_VertexID;
  vec2 corner = vec2(float(i & 1), float(i >> 1));
  vec2 p = u_rect.xy + corner * u_rect.zw;
  v_p = p;
  vec2 c = (p - u_offset) / u_resolution * 2.0 - 1.0;
  gl_Position = vec4(c.x, -c.y, 0.0, 1.0);
}
`;

/**
 * O claro só é pintado onde o espalhamento já chegou; na borda, uma faixa
 * pontilhada (células de 2,5 px sorteadas) faz a tinta de papel parecer
 * feita de pontos, como o resto.
 */
export const BG_FS = /* glsl */ `#version 300 es
precision highp float;
in vec2 v_p;
uniform vec4 u_rect;
uniform vec4 u_color;
out vec4 outColor;

${NOISE_GLSL}
${LIGHT_GLSL}

float hash12(vec2 c) { return fract(sin(dot(c, vec2(12.9898, 78.233))) * 43758.5453); }

void main() {
  float f = lightField(v_p, u_rect);
  float band = 26.0;
  float cover = 1.0 - smoothstep(-band, band, f);
  if (cover <= 0.0) discard;
  if (cover < 1.0 && hash12(floor(v_p / 2.5)) > cover) discard;
  outColor = u_color;
}
`;
