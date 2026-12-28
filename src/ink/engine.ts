/**
 * Motor de tinta em pontos: suminagashi lagrangiano em WebGL2.
 *
 * Cada ponto é uma partícula com rótulo "tinta" persistente, guardada em um
 * buffer de GPU e atualizada por transform feedback. Uma gota é a deformação
 * analítica do suminagashi (d -> sqrt(d² + r²)), aplicada em incrementos
 * enquanto o raio abre; a gota deposita partículas no disco novo e a
 * alternância tinta/água (em área) forma os anéis. Um campo de velocidade
 * divergente-livre (curl noise) e o sopro do cursor carregam as partículas,
 * esticando os anéis em faixas sem mudar a densidade dos pontos. Blocos de
 * conteúdo ("ilhas") desviam o fluxo; as posições são em px do documento e
 * o render desloca pelo scroll.
 */
import { ROW, toRows } from '../crossing';
import { BG_FS, BG_VS, EMPTY_FS, RENDER_FS, RENDER_VS, UPDATE_VS } from './shaders';

export type InkMode = 'dark' | 'light';

export interface InkParams {
  /** Pontos por 10 x 10 px no miolo da faixa */
  density: number;
  /** Diâmetro do ponto em px CSS */
  dotSize: number;
  /** Raio da gota de tinta em px; define a largura das faixas */
  bandWidth: number;
  /** Pares tinta/água por gota */
  rings: number;
  /** Multiplicador da velocidade do fluxo */
  speed: number;
  /** Força do sopro do cursor */
  breath: number;
}

export interface InkOptions {
  /** Tamanho do pool de partículas (padrão 2^18) */
  poolSize?: number;
  /** Limite do devicePixelRatio (padrão 2) */
  maxDpr?: number;
  mode?: InkMode;
  params?: Partial<InkParams>;
  /** Solta gotas sozinho de tempos em tempos */
  autoDrops?: boolean;
}

/** Retângulo em px CSS do documento */
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Tinta se desfazendo em pontos soltos a partir de um y do documento. */
export interface Dissolve {
  /** y do documento onde começa */
  y: number;
  /** Profundidade (px) até o efeito ser total */
  depth: number;
  /** Deslocamento máximo (px); 0 desliga */
  strength: number;
}

/** Espalhamento do claro dentro das faixas claras (px do documento). */
export interface LightSpread {
  cx: number;
  cy: number;
  /** Raio já coberto; bem grande = faixa inteira clara */
  r: number;
  /** Amplitude do ruído na borda */
  amp: number;
  seed: number;
}

/** Pontos se juntando no anel da passagem para a sala (px do documento). */
export interface Gather {
  /** 0 tinta no lugar, 1 tudo no anel */
  amount: number;
  cx: number;
  cy: number;
  r: number;
  angle: number;
  /** Giro que o anel tinha quando os pontos começaram a se juntar, ou a se soltar */
  from: number;
  view: Rect;
  /** Volta: o anel se desfaz em ondas. Sem ela, vale `amount`. */
  wave: Wave | null;
}

export interface Wave {
  /** Segundos desde que o anel começou a se desfazer, e quando tudo acaba */
  t: number;
  end: number;
}

export interface InkStats {
  fps: number;
  spawned: number;
  pool: number;
  activeDrops: number;
}

export const DEFAULT_PARAMS: InkParams = {
  density: 36,
  dotSize: 1.5,
  bandWidth: 140,
  rings: 1,
  speed: 1,
  breath: 1,
};

const MAX_DROPS = 8;
const MAX_RANGES = 24;
const MAX_ISLANDS = 24;
const MAX_QUIET = 48;
const INK_DURATION = 0.55;
const WATER_DURATION = 0.4;
const WATER_RATIO = 0.7;
/** Fração da área de cada par tinta/água que é tinta */
const INK_FRACTION = 1 / (1 + WATER_RATIO * WATER_RATIO);
const HALO_FRACTION = 0.08;
const MAX_DT = 0.05;
/** Subdivisões do disco novo de cada frame, para o perfil dos anéis ficar liso */
const SPAWN_SUBSTEPS = 4;
const CDF_SAMPLES = 1024;
/**
 * Como no suminagashi real, a água só se move quando alguém mexe nela: o
 * fluxo que marmoriza decai com esta constante (s) depois de cada gota ou
 * sopro, e o padrão para. Sem isso o cisalhamento acumula sem limite e
 * toda faixa vira fio.
 */
const SETTLE_TAU = 6;
/** Balanço residual da água no render: amplitude (px) e escala (1/px) */
const SWAY_AMP = 18;
const SWAY_SCALE = 1 / 700;

type Rgb = [number, number, number];
const rgb = (hex: number): Rgb => [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255];

/**
 * Cores por modo. `lightBg` e `lightDots` valem para as faixas claras do
 * documento (setLightZones): fundo de papel e pontos cinza claro.
 */
const PALETTE: Record<InkMode, { bg: Rgb; fg: Rgb; lightBg: Rgb; lightDots: Rgb }> = {
  dark: { bg: rgb(0x0a0a0a), fg: rgb(0xf2f0ea), lightBg: rgb(0xf2f0ea), lightDots: rgb(0xbdbab4) },
  light: { bg: rgb(0xf2f0ea), fg: rgb(0x0a0a0a), lightBg: rgb(0xf2f0ea), lightDots: rgb(0xbdbab4) },
};
const MAX_LIGHT = 4;

interface Drop {
  cx: number;
  cy: number;
  R: number;
  ink: boolean;
  /** Total de partículas que a gota deposita */
  K: number;
  t0: number;
  dur: number;
  r2Prev: number;
  remainder: number;
  done: boolean;
  /** Pares tinta/água desta gota (1 para gota simples) */
  pairs: number;
  /**
   * Fração acumulada da massa de tinta por raio final x em [0, 1], amostrada
   * em CDF_SAMPLES + 1 pontos. null usa o perfil parabólico de um anel só.
   */
  cdf: Float32Array | null;
}

/** Faixa elíptica de pontos que surge aos poucos, sem deformar o resto. */
interface Band {
  cx: number;
  cy: number;
  hw: number;
  hh: number;
  K: number;
  t0: number;
  dur: number;
  spawned: number;
  done: boolean;
}

interface SpawnRange {
  start: number;
  end: number;
  cx: number;
  cy: number;
  rIn: number;
  rOut: number;
  shape: number;
  aspect: number;
}

const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));

/** Fração da massa de um disco com densidade parabólica (0 no centro e na borda) até o raio x em [0, 1]. */
const cdf = (x: number): number => {
  const c = clamp(x, 0, 1);
  return 4 * c * c * c - 3 * c * c * c * c;
};

const easeOut = (t: number): number => 1 - (1 - t) ** 3;

/**
 * Perfil de uma gota contínua com `pairs` pares tinta/água, em área: a = x²
 * percorre os pares, a água fica no começo de cada par (o centro abre limpo)
 * e cada faixa de tinta tem miolo cheio (platô) e borda curta, para a massa
 * ler como tinta e não como névoa. Devolve a fração acumulada da massa até
 * o raio final x.
 */
function ringCdf(pairs: number): Float32Array {
  const table = new Float32Array(CDF_SAMPLES + 1);
  let acc = 0;
  for (let i = 1; i <= CDF_SAMPLES; i++) {
    const x = i / CDF_SAMPLES;
    const a = x * x;
    const u = (a * pairs) % 1;
    const water = 1 - INK_FRACTION;
    const t = u < water ? 0 : (u - water) / INK_FRACTION;
    const rho = t > 0 ? 1 - (2 * t - 1) ** 6 : 0;
    acc += rho * x;
    table[i] = acc;
  }
  for (let i = 1; i <= CDF_SAMPLES; i++) table[i] /= acc;
  return table;
}

function lookup(table: Float32Array, x: number): number {
  const f = clamp(x, 0, 1) * CDF_SAMPLES;
  const i = Math.min(Math.floor(f), CDF_SAMPLES - 1);
  return table[i] + (table[i + 1] - table[i]) * (f - i);
}

function compile(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader {
  const shader = gl.createShader(type);
  if (!shader) throw new Error('Não foi possível criar o shader');
  gl.shaderSource(shader, src);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(shader) ?? '';
    gl.deleteShader(shader);
    throw new Error(`Erro ao compilar shader: ${log}`);
  }
  return shader;
}

function link(gl: WebGL2RenderingContext, vs: string, fs: string, varyings?: string[]): WebGLProgram {
  const program = gl.createProgram();
  if (!program) throw new Error('Não foi possível criar o programa');
  gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, vs));
  gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, fs));
  if (varyings) gl.transformFeedbackVaryings(program, varyings, gl.SEPARATE_ATTRIBS);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const log = gl.getProgramInfoLog(program) ?? '';
    gl.deleteProgram(program);
    throw new Error(`Erro ao linkar programa: ${log}`);
  }
  return program;
}

function fillRects(target: Float32Array, rects: Rect[], max: number): number {
  const n = Math.min(rects.length, max);
  target.fill(0);
  for (let i = 0; i < n; i++) {
    const r = rects[i];
    target[i * 4] = r.x;
    target[i * 4 + 1] = r.y;
    target[i * 4 + 2] = r.w;
    target[i * 4 + 3] = r.h;
  }
  return n;
}

export class InkEngine {
  readonly canvas: HTMLCanvasElement;
  readonly pool: number;
  params: InkParams;
  mode: InkMode;
  autoDrops: boolean;

  private readonly gl: WebGL2RenderingContext;
  private readonly maxDpr: number;
  private dpr = 1;
  private width = 1;
  private height = 1;
  private scrollY = 0;

  private readonly updateProg: WebGLProgram;
  private readonly renderProg: WebGLProgram;
  private readonly bgProg: WebGLProgram;
  private readonly uu: Record<string, WebGLUniformLocation | null> = {};
  private readonly ur: Record<string, WebGLUniformLocation | null> = {};
  private readonly ub: Record<string, WebGLUniformLocation | null> = {};
  private readonly stateBufs: WebGLBuffer[];
  private readonly idBuf: WebGLBuffer;
  private readonly updateVaos: WebGLVertexArrayObject[];
  private readonly renderVaos: WebGLVertexArrayObject[];
  private readonly tf: WebGLTransformFeedback;
  private cur = 0;

  private drops: Drop[] = [];
  private bands: Band[] = [];
  private pending: SpawnRange[] = [];
  private ptr = 0;
  private spawned = 0;
  private time = 0;
  private noiseTime = 0;
  private seed = 1;
  private autoNext = 4;
  /** Instante do último gesto (gota, faixa ou sopro forte) */
  private lastDisturb = 0;

  private readonly dropData = new Float32Array(MAX_DROPS * 4);
  private readonly rangeA = new Float32Array(MAX_RANGES * 4);
  private readonly rangeB = new Float32Array(MAX_RANGES * 4);
  private readonly islandData = new Float32Array(MAX_ISLANDS * 4);
  private islandCount = 0;
  private islandMargin = 36;
  private islandPush = 50;
  private islandKeep = 0.15;
  private islandFeather = 24;
  private readonly quietData = new Float32Array(MAX_QUIET * 4);
  private quietCount = 0;
  private quietKeep = 0.3;
  private quietFeather = 28;
  private readonly lightData = new Float32Array(MAX_LIGHT * 4);
  private lightCount = 0;
  private spread: LightSpread = { cx: 0, cy: 0, r: 1e7, amp: 0, seed: 0 };
  private dissolve: Dissolve = { y: 1e9, depth: 600, strength: 0 };
  private gather: Gather | null = null;
  /** Resolve quando a tinta já está marmorizada e se movendo */
  ready: Promise<void> = Promise.resolve();
  private readonly dotTextures: WebGLTexture[];
  private readonly dotCount = [0, 0];
  private lastScrollY = 0;
  private scrollVel = 0;
  private lag = 0;

  private readonly pointerState = {
    x: -1e4,
    y: -1e4,
    vx: 0,
    vy: 0,
    dirX: 1,
    dirY: 0,
    force: 0,
    lastT: -1,
    active: false,
  };

  private raf = 0;
  private running = false;
  private visible = true;
  private lastFrame = 0;
  private fpsAcc = 0;
  private fpsCount = 0;
  private fps = 0;
  private readonly intersection: IntersectionObserver | null;
  private readonly resizeObserver: ResizeObserver | null;

  static isSupported(): boolean {
    try {
      return !!document.createElement('canvas').getContext('webgl2');
    } catch {
      return false;
    }
  }

  constructor(canvas: HTMLCanvasElement, opts: InkOptions = {}) {
    const gl = canvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      preserveDrawingBuffer: false,
      powerPreference: 'high-performance',
    });
    if (!gl) throw new Error('WebGL2 indisponível neste navegador');

    this.canvas = canvas;
    this.gl = gl;
    this.pool = opts.poolSize ?? 1 << 18;
    this.maxDpr = opts.maxDpr ?? 2;
    this.mode = opts.mode ?? 'dark';
    this.params = { ...DEFAULT_PARAMS, ...opts.params };
    this.autoDrops = opts.autoDrops ?? false;

    this.updateProg = link(gl, UPDATE_VS, EMPTY_FS, ['v_state']);
    this.renderProg = link(gl, RENDER_VS, RENDER_FS);
    for (const name of [
      'u_dt', 'u_noiseTime', 'u_flow', 'u_cursor', 'u_cursorSigma',
      'u_dropCount', 'u_drops', 'u_rangeCount', 'u_rangeA', 'u_rangeB',
      'u_islandCount', 'u_islands', 'u_island', 'u_seed',
    ]) {
      this.uu[name] = gl.getUniformLocation(this.updateProg, name);
    }
    for (const name of [
      'u_resolution', 'u_offset', 'u_pointSize', 'u_color', 'u_colorLight', 'u_round',
      'u_islandCount', 'u_islands', 'u_islandKeep', 'u_quietCount', 'u_quiet', 'u_quietKeep',
      'u_lightCount', 'u_light', 'u_spread', 'u_spreadSeed', 'u_noiseTime', 'u_sway',
      'u_lag', 'u_dissolve', 'u_gather', 'u_ring', 'u_view', 'u_ringDots', 'u_textDots', 'u_dotCount', 'u_wave',
    ]) {
      this.ur[name] = gl.getUniformLocation(this.renderProg, name);
    }
    this.bgProg = link(gl, BG_VS, BG_FS);
    for (const name of ['u_rect', 'u_resolution', 'u_offset', 'u_color', 'u_spread', 'u_spreadSeed']) {
      this.ub[name] = gl.getUniformLocation(this.bgProg, name);
    }

    this.dotTextures = [0, 1].map(() => {
      const tex = gl.createTexture();
      if (!tex) throw new Error('Não foi possível criar a textura');
      return tex;
    });
    this.setDots(new Float32Array(2), new Float32Array(0));

    const zeros = new Float32Array(this.pool * 4);
    this.stateBufs = [this.makeBuffer(zeros, gl.DYNAMIC_COPY), this.makeBuffer(zeros, gl.DYNAMIC_COPY)];
    const ids = new Float32Array(this.pool);
    for (let i = 0; i < this.pool; i++) ids[i] = i;
    this.idBuf = this.makeBuffer(ids, gl.STATIC_DRAW);

    const aState = gl.getAttribLocation(this.updateProg, 'a_state');
    const aId = gl.getAttribLocation(this.updateProg, 'a_id');
    const rState = gl.getAttribLocation(this.renderProg, 'a_state');

    this.updateVaos = [0, 1].map((i) => {
      const vao = gl.createVertexArray();
      if (!vao) throw new Error('Não foi possível criar o VAO');
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.stateBufs[i]);
      gl.enableVertexAttribArray(aState);
      gl.vertexAttribPointer(aState, 4, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.idBuf);
      gl.enableVertexAttribArray(aId);
      gl.vertexAttribPointer(aId, 1, gl.FLOAT, false, 0, 0);
      gl.bindVertexArray(null);
      return vao;
    });

    this.renderVaos = [0, 1].map((i) => {
      const vao = gl.createVertexArray();
      if (!vao) throw new Error('Não foi possível criar o VAO');
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.stateBufs[i]);
      gl.enableVertexAttribArray(rState);
      gl.vertexAttribPointer(rState, 4, gl.FLOAT, false, 0, 0);
      gl.bindVertexArray(null);
      return vao;
    });

    const tf = gl.createTransformFeedback();
    if (!tf) throw new Error('Transform feedback indisponível');
    this.tf = tf;

    // O buffer de saída do transform feedback não pode estar preso a
    // ARRAY_BUFFER na hora do draw; o último bindBuffer acima deixaria.
    gl.bindBuffer(gl.ARRAY_BUFFER, null);

    // Pontos sólidos, só com opacidade reduzida atrás de texto.
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.disable(gl.DEPTH_TEST);

    this.resize();

    this.intersection =
      typeof IntersectionObserver === 'undefined'
        ? null
        : new IntersectionObserver((entries) => {
            for (const e of entries) this.visible = e.isIntersecting;
          });
    this.intersection?.observe(canvas);

    this.resizeObserver =
      typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => this.resize());
    this.resizeObserver?.observe(canvas);

    document.addEventListener('visibilitychange', this.onVisibility);
  }

  // ---------------------------------------------------------------- público

  get stats(): InkStats {
    return { fps: this.fps, spawned: this.spawned, pool: this.pool, activeDrops: this.drops.length + this.bands.length };
  }

  /** Lê o estado das partículas de volta da GPU (lento; só para depuração). */
  readState(): Float32Array {
    const gl = this.gl;
    const out = new Float32Array(this.pool * 4);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.stateBufs[this.cur]);
    gl.getBufferSubData(gl.ARRAY_BUFFER, 0, out);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
    return out;
  }

  setMode(mode: InkMode): void {
    this.mode = mode;
  }

  setParams(patch: Partial<InkParams>): void {
    this.params = { ...this.params, ...patch };
  }

  /**
   * y do documento que fica no topo do canvas: o scroll, quando o canvas é
   * fixo na janela, ou a posição do próprio canvas, quando ele rola com a página.
   */
  setScroll(y: number): void {
    this.scrollY = y;
  }

  /**
   * Ilhas: blocos (px do documento) que a tinta contorna. Dentro deles os
   * pontos ficam com opacidade `keep`, com borda suave de `feather` px.
   * A página principal não usa ilhas desde a revisão da fase 4; a tinta
   * passa por trás dos textos só com o filtro de opacidade das zonas quietas.
   */
  setIslands(rects: Rect[], opts: { margin?: number; push?: number; keep?: number; feather?: number } = {}): void {
    this.islandCount = fillRects(this.islandData, rects, MAX_ISLANDS);
    this.islandMargin = opts.margin ?? this.islandMargin;
    this.islandPush = opts.push ?? this.islandPush;
    this.islandKeep = opts.keep ?? this.islandKeep;
    this.islandFeather = opts.feather ?? this.islandFeather;
  }

  /**
   * Zonas quietas: retângulos (px do documento) em que os pontos ficam mais
   * transparentes (`alpha` no miolo, borda suave de `feather` px), para não
   * atrapalhar a leitura. Não desviam o fluxo nem apagam pontos.
   */
  setQuietZones(rects: Rect[], alpha = 0.18, feather = 24): void {
    this.quietCount = fillRects(this.quietData, rects, MAX_QUIET);
    this.quietKeep = alpha;
    this.quietFeather = feather;
  }

  /**
   * Faixas claras do documento: o canvas pinta o fundo de papel nelas e os
   * pontos que estiverem dentro ficam cinza claro. A tinta não é isolada,
   * só muda de cor ao entrar.
   */
  setLightZones(rects: Rect[]): void {
    this.lightCount = fillRects(this.lightData, rects, MAX_LIGHT);
  }

  /**
   * Até onde o claro já se espalhou dentro das faixas claras: um disco de
   * borda orgânica a partir de (cx, cy). Com `r` enorme a faixa fica toda clara.
   */
  setLightSpread(spread: Partial<LightSpread>): void {
    this.spread = { ...this.spread, ...spread };
  }

  /** Tinta se desfazendo em pontos soltos abaixo de um y (só no render). */
  setDissolve(d: Partial<Dissolve>): void {
    this.dissolve = { ...this.dissolve, ...d };
  }

  /** Lugares que os pontos ocupam na passagem: no anel (em raios) e nas letras (px do documento). */
  setDots(ring: Float32Array, text: Float32Array): void {
    const gl = this.gl;
    [ring, text].forEach((dots, i) => {
      const { data, height } = toRows(dots);
      this.dotCount[i] = dots.length / 2;
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, this.dotTextures[i]);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG32F, ROW, height, 0, gl.RG, gl.FLOAT, data);
    });
  }

  /** Junta os pontos no anel, ou devolve à tinta (null). Só no render: a tinta não se mexe. */
  setGather(gather: Gather | null): void {
    this.gather = gather;
  }

  /** Desenha já, sem esperar o próximo quadro. */
  draw(): void {
    this.render();
  }

  /**
   * Uma gota de suminagashi no ponto (x, y): uma única expansão contínua
   * em que `rings` anéis de tinta emergem do centro, separados por água.
   * `bandWidth` é o raio que cada anel teria como gota isolada; o raio total
   * cobre a área de todos os pares.
   */
  sequence(x: number, y: number, scale = 1, delay = 0): void {
    const R = this.params.bandWidth * scale;
    const pairs = Math.max(1, Math.round(this.params.rings));
    const total = R * Math.sqrt(pairs / INK_FRACTION);
    const dens = this.params.density / 100;
    // Média do perfil 1 − (2t − 1)^6 sobre a faixa é 6/7: K dá o pico igual à densidade.
    const K = Math.round(pairs * Math.PI * R * R * dens * (6 / 7));
    this.lastDisturb = Math.max(this.lastDisturb, this.time + delay);
    this.drops.push({
      cx: x,
      cy: y,
      R: total,
      ink: true,
      K,
      t0: this.time + delay,
      dur: 1 + 0.45 * pairs,
      r2Prev: 0,
      remainder: 0,
      done: false,
      pairs,
      cdf: ringCdf(pairs),
    });
  }

  /** Uma gota isolada de um anel só. `ink = false` é uma gota de água, que só empurra. */
  drop(x: number, y: number, R: number, ink: boolean, delay = 0): void {
    const dens = this.params.density / 100;
    const K = ink ? Math.round(Math.PI * R * R * dens * (2 / 3)) : 0;
    this.lastDisturb = Math.max(this.lastDisturb, this.time + delay);
    this.drops.push({
      cx: x,
      cy: y,
      R,
      ink,
      K,
      t0: this.time + delay,
      dur: ink ? INK_DURATION : WATER_DURATION,
      r2Prev: 0,
      remainder: 0,
      done: false,
      pairs: 1,
      cdf: null,
    });
  }

  /**
   * Faixa horizontal de pontos centrada em (x, y), com meia largura `hw` e
   * meia altura `hh`, que surge aos poucos em `dur` segundos. Não deforma
   * a tinta ao redor; o fluxo a carrega depois.
   */
  band(x: number, y: number, hw: number, hh: number, delay = 0, dur = 1.2): void {
    const dens = this.params.density / 100;
    const K = Math.round(Math.PI * hw * hh * dens * 0.55);
    this.lastDisturb = Math.max(this.lastDisturb, this.time + delay);
    this.bands.push({ cx: x, cy: y, hw, hh, K, t0: this.time + delay, dur, spawned: 0, done: false });
  }

  /** Posição do ponteiro em px do documento. */
  pointer(x: number, y: number): void {
    const p = this.pointerState;
    const now = performance.now() / 1000;
    if (p.lastT >= 0) {
      const dt = now - p.lastT;
      if (dt > 0.001 && dt < 0.25) {
        p.vx = p.vx * 0.4 + ((x - p.x) / dt) * 0.6;
        p.vy = p.vy * 0.4 + ((y - p.y) / dt) * 0.6;
      }
    }
    p.x = x;
    p.y = y;
    p.lastT = now;
    p.active = true;
  }

  pointerLeave(): void {
    const p = this.pointerState;
    p.active = false;
    p.vx = 0;
    p.vy = 0;
  }

  /** Remove toda a tinta. */
  clear(): void {
    const gl = this.gl;
    this.drops = [];
    this.bands = [];
    this.pending = [];
    this.ptr = 0;
    this.spawned = 0;
    const zeros = new Float32Array(this.pool * 4);
    for (const buf of this.stateBufs) {
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, zeros, gl.DYNAMIC_COPY);
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
  }

  /** Avança a simulação sem desenhar, para a tela já abrir com tinta marmorizada. */
  warmup(seconds: number, dt = 1 / 30): void {
    const steps = Math.round(seconds / dt);
    for (let i = 0; i < steps; i++) this.simulate(dt);
    this.render();
  }

  /** O mesmo, um pouco por quadro: não trava o que estiver se movendo na tela. */
  async warmupGently(seconds: number, dt = 1 / 30): Promise<void> {
    for (let left = Math.round(seconds / dt); left > 0; left -= 9) {
      for (let i = Math.min(9, left); i > 0; i--) this.simulate(dt);
      this.render();
      await new Promise(requestAnimationFrame);
    }
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.lastFrame = performance.now();
    this.raf = requestAnimationFrame(this.frame);
  }

  stop(): void {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }

  resize(): void {
    const rect = this.canvas.getBoundingClientRect();
    const w = Math.max(1, rect.width);
    const h = Math.max(1, rect.height);
    this.dpr = Math.min(window.devicePixelRatio || 1, this.maxDpr);
    this.width = w;
    this.height = h;
    const pw = Math.round(w * this.dpr);
    const ph = Math.round(h * this.dpr);
    if (this.canvas.width !== pw || this.canvas.height !== ph) {
      this.canvas.width = pw;
      this.canvas.height = ph;
      // Mudar o tamanho apaga o canvas, e o ResizeObserver roda depois do
      // requestAnimationFrame do mesmo quadro: sem redesenhar aqui o navegador
      // pintaria um quadro vazio. No celular a barra de endereço muda a altura
      // a cada rolagem, e a tinta e o fundo claro piscavam.
      this.render();
    }
  }

  dispose(): void {
    this.stop();
    this.intersection?.disconnect();
    this.resizeObserver?.disconnect();
    document.removeEventListener('visibilitychange', this.onVisibility);
    const gl = this.gl;
    for (const b of this.stateBufs) gl.deleteBuffer(b);
    gl.deleteBuffer(this.idBuf);
    for (const v of this.updateVaos) gl.deleteVertexArray(v);
    for (const v of this.renderVaos) gl.deleteVertexArray(v);
    for (const t of this.dotTextures) gl.deleteTexture(t);
    gl.deleteTransformFeedback(this.tf);
    gl.deleteProgram(this.updateProg);
    gl.deleteProgram(this.renderProg);
    gl.deleteProgram(this.bgProg);
  }

  // --------------------------------------------------------------- interno

  private readonly onVisibility = (): void => {
    if (document.visibilityState === 'visible') this.lastFrame = performance.now();
  };

  private readonly frame = (now: number): void => {
    if (!this.running) return;
    const dt = clamp((now - this.lastFrame) / 1000, 0, MAX_DT);
    this.lastFrame = now;
    if (this.visible && document.visibilityState === 'visible') {
      this.updateScroll(dt);
      if (this.isIdle()) {
        // Água parada: nada muda de lugar, então só o render roda (o balanço
        // é calculado no render). Economiza o passo de transform feedback.
        this.time += dt;
        this.noiseTime += dt * 0.05 * this.params.speed;
      } else {
        this.simulate(dt);
      }
      this.render();
      this.fpsAcc += dt;
      this.fpsCount++;
      if (this.fpsAcc >= 0.5) {
        this.fps = Math.round(this.fpsCount / this.fpsAcc);
        this.fpsAcc = 0;
        this.fpsCount = 0;
      }
    }
    this.raf = requestAnimationFrame(this.frame);
  };

  private makeBuffer(data: Float32Array, usage: number): WebGLBuffer {
    const gl = this.gl;
    const buf = gl.createBuffer();
    if (!buf) throw new Error('Não foi possível criar o buffer');
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, data, usage);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
    return buf;
  }

  private queueRange(
    n: number,
    cx: number,
    cy: number,
    rIn: number,
    rOut: number,
    shape: number,
    aspect = 1,
  ): void {
    let left = Math.floor(n);
    while (left > 0) {
      const take = Math.min(left, this.pool - this.ptr);
      this.pending.push({ start: this.ptr, end: this.ptr + take, cx, cy, rIn, rOut, shape, aspect });
      this.ptr = (this.ptr + take) % this.pool;
      this.spawned = Math.min(this.spawned + take, this.pool);
      left -= take;
    }
  }

  /** Respingos soltos ao redor de uma gota de tinta que acabou de abrir. */
  private splatter(drop: Drop): void {
    const blobs = 3 + Math.floor(Math.random() * 4);
    const dens = this.params.density / 100;
    for (let i = 0; i < blobs; i++) {
      const ang = Math.random() * Math.PI * 2;
      const dist = drop.R * (1.2 + Math.random() * 1.1);
      const r = Math.random();
      const rad = 1 + 7 * r * r;
      const count = Math.max(2, Math.round(Math.PI * rad * rad * dens * 1.4));
      this.queueRange(count, drop.cx + Math.cos(ang) * dist, drop.cy + Math.sin(ang) * dist, 0, rad, 1);
    }
  }

  /** Avança as gotas ativas; preenche u_drops e enfileira os spawns. */
  private collectDrops(): number {
    const d = this.dropData;
    d.fill(0);
    let n = 0;
    for (const drop of this.drops) {
      if (drop.done || this.time < drop.t0) continue;
      const tau = Math.min((this.time - drop.t0) / drop.dur, 1);
      const r = drop.R * easeOut(tau);
      const r2 = r * r;
      const dr2 = r2 - drop.r2Prev;
      if (dr2 > 1e-6 && n < MAX_DROPS) {
        d[n * 4] = drop.cx;
        d[n * 4 + 1] = drop.cy;
        d[n * 4 + 2] = dr2;
        n++;
        if (drop.ink && drop.K > 0) {
          const R2 = drop.R * drop.R;
          // Quem nasce a ρ do centro nesta frame termina no raio final x·R
          // com x² R² = ρ² + R² − r². O disco novo cobre x de lo a hi.
          const lo = Math.sqrt(Math.max(R2 - r2, 0)) / drop.R;
          const hi = Math.sqrt(Math.max(R2 - drop.r2Prev, 0)) / drop.R;
          const F = (x: number): number => (drop.cdf ? lookup(drop.cdf, x) : cdf(x));
          const toRho = (x: number): number => Math.sqrt(Math.max(x * x * R2 - R2 + r2, 0));
          const steps = drop.cdf ? SPAWN_SUBSTEPS : 1;
          for (let s = 0; s < steps; s++) {
            const x0 = lo + ((hi - lo) * s) / steps;
            const x1 = lo + ((hi - lo) * (s + 1)) / steps;
            const want = drop.K * (F(x1) - F(x0)) + drop.remainder;
            const count = Math.floor(want);
            drop.remainder = want - count;
            if (count > 0) this.queueRange(count, drop.cx, drop.cy, toRho(x0), toRho(x1), 1);
          }
          if (drop.r2Prev === 0) {
            const rOut = Math.sqrt(dr2);
            // O halo é proporcional à faixa de fora, não à gota inteira.
            const halo = Math.round((drop.K * HALO_FRACTION) / drop.pairs);
            if (halo > 0) this.queueRange(halo, drop.cx, drop.cy, rOut, Math.sqrt(dr2 + 0.32 * R2), 3);
          }
        }
        drop.r2Prev = r2;
      }
      if (tau >= 1 && drop.r2Prev >= drop.R * drop.R - 1e-3) {
        drop.done = true;
        if (drop.ink) this.splatter(drop);
      }
    }
    if (this.drops.some((x) => x.done)) this.drops = this.drops.filter((x) => !x.done);
    return n;
  }

  /** Avança as faixas: pontos surgindo aos poucos numa elipse. */
  private collectBands(): void {
    for (const b of this.bands) {
      if (b.done || this.time < b.t0) continue;
      const frac = Math.min((this.time - b.t0) / b.dur, 1);
      const want = Math.floor(b.K * frac) - b.spawned;
      if (want > 0) {
        const core = Math.round(want * 0.8);
        const aspect = b.hw / b.hh;
        if (core > 0) this.queueRange(core, b.cx, b.cy, 0, b.hh, 1, aspect);
        if (want - core > 0) this.queueRange(want - core, b.cx, b.cy, b.hh, b.hh * 1.35, 3, aspect);
        b.spawned += want;
      }
      if (frac >= 1) b.done = true;
    }
    if (this.bands.some((x) => x.done)) this.bands = this.bands.filter((x) => !x.done);
  }

  private collectRanges(): number {
    const a = this.rangeA;
    const b = this.rangeB;
    a.fill(0);
    b.fill(0);
    const n = Math.min(this.pending.length, MAX_RANGES);
    for (let i = 0; i < n; i++) {
      const r = this.pending[i];
      a[i * 4] = r.start;
      a[i * 4 + 1] = r.end;
      a[i * 4 + 2] = r.cx;
      a[i * 4 + 3] = r.cy;
      b[i * 4] = r.rIn;
      b[i * 4 + 1] = r.rOut;
      b[i * 4 + 2] = r.shape;
      b[i * 4 + 3] = r.aspect;
    }
    if (n > 0) this.pending.splice(0, n);
    return n;
  }

  /**
   * Velocidade do scroll (suavizada) e o atraso da tinta: ao rolar, a tinta
   * fica um pouco para trás e depois alcança o conteúdo, como água arrastada.
   * Com velocidade 0 (movimento reduzido) não há atraso.
   */
  private updateScroll(dt: number): void {
    if (dt <= 0) return;
    const v = (this.scrollY - this.lastScrollY) / dt;
    this.lastScrollY = this.scrollY;
    this.scrollVel += (v - this.scrollVel) * (1 - Math.exp(-dt / 0.12));
    const target = this.params.speed > 0 ? clamp(-this.scrollVel * 0.045, -80, 80) : 0;
    this.lag += (target - this.lag) * (1 - Math.exp(-dt / 0.3));
  }

  /** Nada vai mudar de lugar nesta frame: água assentada, sem gesto, scroll e spawn. */
  private isIdle(): boolean {
    const p = this.pointerState;
    return (
      this.time - this.lastDisturb > SETTLE_TAU * 5 &&
      Math.abs(this.scrollVel) < 40 &&
      p.force < 1 &&
      Math.hypot(p.vx, p.vy) < 5 &&
      this.drops.length === 0 &&
      this.bands.length === 0 &&
      this.pending.length === 0
    );
  }

  private updatePointer(dt: number): void {
    const p = this.pointerState;
    const sp = Math.hypot(p.vx, p.vy);
    if (sp > 1) {
      p.dirX = p.vx / sp;
      p.dirY = p.vy / sp;
    }
    const target = p.active ? Math.min(sp * 0.8, 700) * this.params.breath : 0;
    const tau = target > p.force ? 0.05 : 0.35;
    p.force += (target - p.force) * (1 - Math.exp(-dt / tau));
    // Um sopro forte acorda a água por alguns segundos.
    if (p.force > 120) this.lastDisturb = this.time;
    const decay = Math.exp(-dt / 0.15);
    p.vx *= decay;
    p.vy *= decay;
  }

  private updateAuto(): void {
    if (!this.autoDrops || this.time < this.autoNext) return;
    const x = this.width * (0.15 + Math.random() * 0.7);
    const y = this.scrollY + this.height * (0.15 + Math.random() * 0.7);
    this.sequence(x, y, 0.6 + Math.random() * 0.7);
    this.autoNext = this.time + 8 + Math.random() * 8;
  }

  private simulate(dt: number): void {
    const gl = this.gl;
    const uu = this.uu;
    this.time += dt;
    this.noiseTime += dt * 0.05 * this.params.speed;
    this.updatePointer(dt);
    this.updateAuto();
    const dropCount = this.collectDrops();
    this.collectBands();
    const rangeCount = this.collectRanges();
    this.seed = (this.seed + 1) % 16777216;

    const sp = this.params.speed;
    const p = this.pointerState;
    // O fluxo que marmoriza só existe logo depois de um gesto; depois a
    // água para e a forma fica. Rolar rápido também acorda a água, de leve.
    const settled = Math.exp(-Math.max(0, this.time - this.lastDisturb) / SETTLE_TAU);
    const gust = Math.min(1, Math.abs(this.scrollVel) / 2200) * 0.35;
    const flow = sp * Math.max(settled, gust);

    gl.useProgram(this.updateProg);
    gl.uniform1f(uu.u_dt, dt);
    gl.uniform1f(uu.u_noiseTime, this.noiseTime);
    gl.uniform4f(uu.u_flow, 18 * flow, 1 / 760, 2.5 * flow, 1 / 240);
    gl.uniform4f(uu.u_cursor, p.x, p.y, p.dirX * p.force, p.dirY * p.force);
    gl.uniform1f(uu.u_cursorSigma, 70);
    gl.uniform1i(uu.u_dropCount, dropCount);
    gl.uniform4fv(uu.u_drops, this.dropData);
    gl.uniform1i(uu.u_rangeCount, rangeCount);
    gl.uniform4fv(uu.u_rangeA, this.rangeA);
    gl.uniform4fv(uu.u_rangeB, this.rangeB);
    gl.uniform1i(uu.u_islandCount, this.islandCount);
    gl.uniform4fv(uu.u_islands, this.islandData);
    gl.uniform2f(uu.u_island, this.islandMargin, this.islandPush);
    gl.uniform1f(uu.u_seed, this.seed);

    gl.bindVertexArray(this.updateVaos[this.cur]);
    gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, this.tf);
    gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, this.stateBufs[1 - this.cur]);
    gl.enable(gl.RASTERIZER_DISCARD);
    gl.beginTransformFeedback(gl.POINTS);
    gl.drawArrays(gl.POINTS, 0, this.pool);
    gl.endTransformFeedback();
    gl.disable(gl.RASTERIZER_DISCARD);
    gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, null);
    gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, null);
    gl.bindVertexArray(null);
    this.cur = 1 - this.cur;
  }

  private render(): void {
    const gl = this.gl;
    const ur = this.ur;
    const pal = PALETTE[this.mode];
    const size = Math.max(1, this.params.dotSize * this.dpr);
    const sp = this.spread;

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(pal.bg[0], pal.bg[1], pal.bg[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT);

    // Fundo das faixas claras, antes dos pontos.
    if (this.lightCount > 0 && !this.gather) {
      const ub = this.ub;
      gl.useProgram(this.bgProg);
      gl.uniform2f(ub.u_resolution, this.width, this.height);
      gl.uniform2f(ub.u_offset, 0, this.scrollY);
      gl.uniform4f(ub.u_color, pal.lightBg[0], pal.lightBg[1], pal.lightBg[2], 1);
      gl.uniform4f(ub.u_spread, sp.cx, sp.cy, sp.r, sp.amp);
      gl.uniform1f(ub.u_spreadSeed, sp.seed);
      for (let i = 0; i < this.lightCount; i++) {
        const o = i * 4;
        gl.uniform4f(ub.u_rect, this.lightData[o], this.lightData[o + 1], this.lightData[o + 2], this.lightData[o + 3]);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
    }

    gl.useProgram(this.renderProg);
    gl.uniform2f(ur.u_resolution, this.width, this.height);
    gl.uniform2f(ur.u_offset, 0, this.scrollY);
    gl.uniform1f(ur.u_pointSize, size);
    gl.uniform4f(ur.u_color, pal.fg[0], pal.fg[1], pal.fg[2], 1);
    gl.uniform4f(ur.u_colorLight, pal.lightDots[0], pal.lightDots[1], pal.lightDots[2], 1);
    gl.uniform1i(ur.u_lightCount, this.lightCount);
    gl.uniform4fv(ur.u_light, this.lightData);
    gl.uniform4f(ur.u_spread, sp.cx, sp.cy, sp.r, sp.amp);
    gl.uniform1f(ur.u_spreadSeed, sp.seed);
    gl.uniform1f(ur.u_noiseTime, this.noiseTime);
    gl.uniform2f(ur.u_sway, SWAY_AMP * Math.min(1, this.params.speed), SWAY_SCALE);
    gl.uniform1f(ur.u_lag, this.lag);
    gl.uniform3f(ur.u_dissolve, this.dissolve.y, this.dissolve.depth, this.dissolve.strength);
    gl.uniform1f(ur.u_round, size > 2.5 ? 1 : 0);
    gl.uniform1i(ur.u_islandCount, this.islandCount);
    gl.uniform4fv(ur.u_islands, this.islandData);
    gl.uniform2f(ur.u_islandKeep, this.islandKeep, this.islandFeather);
    gl.uniform1i(ur.u_quietCount, this.quietCount);
    gl.uniform4fv(ur.u_quiet, this.quietData);
    gl.uniform2f(ur.u_quietKeep, this.quietKeep, this.quietFeather);
    const ga = this.gather;
    gl.uniform1f(ur.u_gather, ga?.amount ?? 0);
    gl.uniform1i(ur.u_ringDots, 0);
    gl.uniform1i(ur.u_textDots, 1);
    gl.uniform2i(ur.u_dotCount, this.dotCount[0], this.dotCount[1]);
    gl.uniform3f(ur.u_wave, ga?.wave?.t ?? -1, ga?.wave?.end ?? 1, ga?.from ?? 0);
    if (ga) {
      gl.uniform4f(ur.u_ring, ga.cx, ga.cy, ga.r, ga.angle);
      gl.uniform4f(ur.u_view, ga.view.x, ga.view.y, ga.view.w, ga.view.h);
    }
    gl.bindVertexArray(this.renderVaos[this.cur]);
    gl.drawArrays(gl.POINTS, 0, this.pool);
    gl.bindVertexArray(null);
  }
}
