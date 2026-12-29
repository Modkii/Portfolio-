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
uniform float u_glitch;  // falha do sinal ao desconectar
uniform float u_gather;  // 0 sala no lugar, 1 barrinhas juntas no anel
uniform vec3 u_ring;     // raio em px do buffer, giro, lado do ponto em px do buffer
uniform vec3 u_turn;     // giro do anel quando as barrinhas começam a se mexer, quanto ele gira até o fim, 1 abrindo
uniform highp sampler2D u_ringDots; // lugares no anel, em raios (crossing.ts)
uniform int u_ringCount;
const float TURN = 6.2831853;

#ifdef CAR
in vec4 a_normal;        // normal da superfície
uniform vec4 u_car;      // lugar e giro
uniform float u_scale;
uniform float u_build;   // 0 solto no ar, 1 montado
uniform vec3 u_eye;
#endif

#ifdef FLOW
in vec4 a_path;          // percurso e voltas por segundo
in vec2 a_gait;          // começo da volta e jeito: 0 corre, 1 cai, 2 gota
#endif

out vec3 v_color;
out float v_y;
out float v_set;    // 1 cenário, perto de 0 o que é para ler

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
  v_set = 1.0 - 0.75 * a_fx.w;
  vec3 p = a_pos;
  float h = a_dim.y;
  float t = u_time * u_motion;
  float light = a_dim.z;

#ifdef CAR
  // O carro gira, então a luz é calculada aqui. Falhas: pedaços da lataria se
  // soltam por um instante e voltam, e uma linha de leitura corre por ele.
  vec3 q = a_pos;
  vec3 n = normalize(a_normal.xyz);
  float piece = hash(dot(floor(q / 0.21), vec3(1.0, 17.0, 131.0)) + 3.0);
  float turn = fract(piece * 7.0 + t * 0.045);
  float torn = smoothstep(0.945, 0.955, turn) * (1.0 - smoothstep(0.975, 1.0, turn));
  float scan = exp(-pow((q.z - mix(-2.6, 2.6, fract(t * 0.09))) / 0.05, 2.0)) * step(0.001, u_motion);
  q = q * u_scale + n * torn * (0.05 + 0.4 * hash(seed * 77.0));
  float landed = clamp(u_build * 1.7 - 0.7 * hash(seed * 31.0), 0.0, 1.0);
  float air = pow(1.0 - landed, 3.0);
  q.y += air * (2.0 + 7.0 * hash(seed * 13.0));
  h *= u_scale * (1.0 + 9.0 * air);
  float cs = cos(u_car.w);
  float sn = sin(u_car.w);
  p = u_car.xyz + vec3(cs * q.x + sn * q.z, q.y, cs * q.z - sn * q.x);
  n = vec3(cs * n.x + sn * n.z, n.y, cs * n.z - sn * n.x);
  float facing = dot(n, normalize(u_eye - p));
  float edge = a_dim.z;
  float top = max(n.y, 0.0);
  light = 0.12 + 0.46 * top * top + 0.5 * pow(1.0 - max(facing, 0.0), 2.4) + 0.85 * edge * edge + 0.5 * torn + 0.7 * scan;
  light *= max(step(-0.06, facing), 0.8 * max(torn, air)) * step(0.02, landed);
#endif

#ifdef FLOW
  float lap = fract(a_gait.x + t * a_path.w);
  float along = lap;
  bool falls = a_gait.y > 0.5 && a_gait.y < 1.5;
  if (falls) along = lap * (0.45 + 0.55 * lap);
  else if (a_gait.y > 1.5) {
    // Gota: escorre, para, escorre, e muda um pouco de caminho.
    float leg = lap * 11.0;
    along = (floor(leg) + smoothstep(0.3, 1.0, fract(leg))) / 11.0;
    p.x += (hash(floor(leg) + floor(a_gait.x * 997.0)) - 0.5) * 0.07;
  }
  p += a_path.xyz * along;
  light *= smoothstep(0.0, 0.05, lap) * (1.0 - smoothstep(0.94, 1.0, lap));
  if (falls) {
    // Falha na catarata: blocos inteiros saltam para o lado, acesos, e voltam.
    vec2 chunk = floor(vec2(p.x / 1.1, p.y / 0.8));
    float bad = step(0.93, hash(dot(chunk, vec2(13.1, 71.7)) + floor(t * 4.0) * 3.7));
    p.x += bad * (hash(chunk.y * 3.3 + floor(t * 4.0)) - 0.5) * 1.3;
    light *= 1.0 + 0.9 * bad;
  }
#endif

  // Poeira de dados: sobe devagar e recomeça.
  if (a_fx.y > 0.0) p.y = mod(p.y + t * (0.12 + 0.35 * hash(seed * 91.7)) * a_fx.y, 26.0);

  // Tremulação: respiração lenta mais um salto curto e raro.
  float slot = floor(t * 9.0 + seed * 37.0);
  float jump = step(0.985 - 0.12 * u_warp, hash(slot * 1.37 + seed * 511.0));
  // A letra não treme: esticada, ela viraria um traço no meio da palavra.
  float text = a_fx.w;
#ifdef CAR
  jump *= 0.06;
#endif
#ifdef FLOW
  jump *= 0.15;
#endif
  jump *= 1.0 - text;
  p.y += jump * (hash(slot + seed) - 0.5) * 0.25;
  h *= 1.0 + mix(0.18, 0.0, text) * sin(t * (0.8 + 2.4 * seed) + seed * 40.0) + jump * 1.5;

  // Falha: de vez em quando uma fiada inteira da sala sai do lugar por um instante.
  float beat = floor(t * 7.0);
#ifdef CAR
  float strip = floor(p.y * 9.0);
#else
  float strip = floor(p.y * 1.6);
#endif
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
#ifdef FLOW
    // Na água só se vê o reflexo das cataratas, não o da chuva nem o dos rios.
    if (!falls) h = 0.0;
#endif
  }

  vec4 lo = u_viewProj * vec4(p, 1.0);
  vec4 hi = u_viewProj * vec4(p + vec3(0.0, h, 0.0), 1.0);
  float d = min(lo.w, hi.w);

  // A luz da letra quase não oscila: palavra apagada pela metade cansa de ler.
  light *= 1.0 - mix(0.14, 0.03, text) * (1.0 - sin(t * (1.1 + 3.0 * hash(seed * 7.0)) + seed * 80.0));
  light *= mix(1.0, 0.72 + 0.28 * sin(t * 1.3 - p.y * 0.5), a_fx.z);
  // Sombra que atravessa a sala do fundo para a frente, como algo enorme passando.
  float wave = 0.5 + 0.5 * sin(p.z * 0.11 - t * 0.55 + sin(p.x * 0.09) * 0.8);
  light *= 1.0 - 0.5 * smoothstep(0.62, 1.0, wave) * (1.0 - 0.9 * text) * step(0.001, u_motion);
  light += jump * 0.25 * step(0.05, light);
  light *= 1.0 - 0.68 * u_warp;
  // Na letra a névoa pesa um terço: de longe, no celular, ela ficava cinza e difícil de ler.
  light *= exp(-pow(max(d - 6.0, 0.0) * u_fog, 1.3) * mix(1.0, 0.33, text));
  light *= 1.0 - 0.22 * u_mirror;
  if (h <= 0.0) light = 0.0;
#if defined(CAR) || defined(FLOW)
  // Na passagem só as barrinhas da sala viram o anel; o resto se apaga antes.
  light *= 1.0 - smoothstep(0.0, 0.3, u_gather);
#else
  light *= 1.0 - u_mirror * smoothstep(0.0, 0.3, u_gather);
#endif
  // Perto demais da lente: some, em vez de virar um bloco. Fios altos e poeira somem antes.
  float loose = (1.0 - text) * max(step(0.4, a_dim.y), step(0.01, a_fx.y));
  light *= smoothstep(mix(0.8, 3.0, loose), mix(2.2, 7.0, loose), d);

  // Largura mínima de 1 px: o que falta de largura vira menos brilho. Na letra é o px
  // do buffer: com o de CSS, na tela do celular os traços engrossavam e fechavam o miolo dela.
  float fine = mix(u_px, 1.0, text);
  float wpx = a_dim.x * mix(u_size, 1.0, text) * u_focal / max(d, 0.01);
  float wdraw = max(wpx, 1.05 * fine);
  light *= mix(1.0, clamp(wpx / wdraw, 0.0, 1.0), 0.35);

  // Quanto esta barrinha já está no anel: cada uma sai na sua hora.
  float e = 0.0;
#if !defined(CAR) && !defined(FLOW)
  if (u_mirror < 0.5 && u_gather > 0.0) {
    if (gl_InstanceID < u_ringCount * 3) {
      e = clamp(u_gather * 1.7 - 0.7 * hash(seed * 57.0), 0.0, 1.0);
      e = e * e * (3.0 - 2.0 * e);
    } else {
      // Só parte delas voa, senão a tela vira um borrão: as outras se acendem no lugar.
      light *= 1.0 - smoothstep(0.0, 0.4, u_gather - 0.4 * hash(seed * 19.0));
    }
  }
#endif

  if (e <= 0.0 && (d < 0.4 || light < 0.012)) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    v_color = vec3(0.0);
    v_y = 0.0;
    return;
  }

  // Altura mínima, para a barrinha continuar em pé ao longe.
  float hpx = abs(hi.y / hi.w - lo.y / lo.w) * 0.5 * u_res.y;
  float stretch = max(1.0, mix(1.7, 1.2, text) * fine / max(hpx, 0.05));
  vec4 c = mix(lo, hi, position.y * min(stretch, 6.0));
  c.x += position.x * wdraw * 2.0 / u_res.x * c.w;
  gl_Position = c;

  vec3 col = palette(clamp(light, 0.0, 1.0));
  vec3 red = vec3(0.62, 0.06, 0.09) * (0.35 + 1.1 * light);
  v_color = mix(col, red, a_fx.x);
  v_y = position.y;

  if (e > 0.0) {
    int wide = textureSize(u_ringDots, 0).x;
    int dot_ = gl_InstanceID % u_ringCount;
    vec2 to = texelFetch(u_ringDots, ivec2(dot_ % wide, dot_ / wide), 0).xy;
    vec2 mid = u_res * 0.5;
    // Ângulos como no site, onde o y desce. O que está atrás da câmera vem de fora da tela.
    vec2 home = clamp(lo.xy / max(lo.w, 0.001), -1.6, 1.6) * mid;
    float far = d < 0.4 ? length(mid) * 1.3 : length(home);
    float aim = d < 0.4 ? hash(seed * 83.0) * TURN : atan(-home.y, home.x);
    float rest = atan(to.y, to.x) + u_turn.x;
    float spun = u_ring.y - u_turn.x;
    float ang;
    // Sempre para o lado em que o anel gira, sem ida e volta.
    if (u_turn.z > 0.5) {
      // Abrindo: sai no embalo do anel, na hora dela, e pousa no rumo do lugar dela.
      float left = u_turn.y * 0.7 * (1.0 - hash(seed * 57.0)) / 1.7;
      rest += min(spun, left);
      float swing = mod(aim - rest - 0.6, TURN) + 0.6;
      ang = rest + mix(clamp(spun - left, 0.0, 0.6), swing, 1.0 - e);
    } else {
      ang = aim + e * (mod(rest - aim, TURN) + spun);
    }
    vec2 at = mix(far, length(to) * u_ring.x, e) * vec2(cos(ang), -sin(ang));
    // No caminho a barrinha risca o ar; no anel é um ponto igual ao do site.
    float tall = max(hpx * stretch, 1.7 * u_px) * (1.0 + 2.0 * sin(e * 3.14159265));
    // Rente à câmera a barrinha é larga: no ar ela fica fina, para não virar risco deitado.
    float wide_ = mix(wdraw, min(wdraw, 2.5 * u_px), smoothstep(0.0, 0.25, e));
    vec2 size = mix(vec2(wide_, d < 0.4 ? 2.0 * u_px : min(tall, 0.4 * u_res.y)), vec2(u_ring.z), e);
    float z = d < 0.4 ? -0.95 : mix(clamp(lo.z / lo.w, -1.0, 1.0), -0.95, min(1.0, e * 5.0));
    gl_Position = vec4((at + vec2(position.x, position.y - 0.5 * e) * size) / mid, z, 1.0);
    v_color = mix(v_color, vec3(0.949, 0.941, 0.918), e);
    v_y = mix(v_y, 1.0, e);
    v_set *= 1.0 - e;
  }

  // Falha do sinal: faixas da tela inteira saltam de lado.
  if (u_glitch > 0.0) {
    float tick = floor(u_time * 17.0);
    // Pela base, igual para os quatro cantos: a barrinha salta inteira, sem entortar.
    float band = floor((clamp(lo.y / max(lo.w, 0.4), -3.0, 3.0) + 3.0) * (4.0 + 9.0 * hash(tick)));
    float hit = step(1.0 - 0.75 * u_glitch, hash(band * 1.9 + tick * 3.1));
    gl_Position.x += hit * u_glitch * (1.0 - e) * (hash(band + tick * 7.3) - 0.5) * 0.9 * gl_Position.w;
    v_color *= 1.0 + 0.9 * hit * u_glitch;
  }
}
`;

export const barFragment = /* glsl */ `#version 300 es
precision mediump float;
in vec3 v_color;
in float v_y;
in float v_set;
out vec4 o_color;
void main() {
  // topo mais claro que a base: a barrinha parece escorrer; a letra fica lisa
  float fade = 0.45 * smoothstep(0.25, 0.6, v_set);
  o_color = vec4(mix(vec3(0.031, 0.035, 0.039), v_color, 1.0 - fade * (1.0 - v_y)), v_set);
}
`;

/** Barrinhas por losango e quantos losangos cabem de uma vez. */
export const MARK_BARS = 44;
export const MARK_SLOTS = 5;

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
out float v_set;    // 1 cenário, perto de 0 o que é para ler

float hash(float n) { return fract(sin(n) * 43758.5453); }

void main() {
  v_set = 0.4;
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
