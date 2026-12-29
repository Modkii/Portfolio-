/**
 * Qualidade: um nível é escolhido na abertura, pelo aparelho, e desce sozinho se a
 * sala não estiver fluida. Trocar de nível não gera nada de novo: as barrinhas de
 * cada sala são embaralhadas, e basta desenhar menos delas (builder.ts).
 */
export interface Tier {
  name: string;
  /** Teto de barrinhas por sala, sem contar os reflexos */
  bars: number;
  /** Teto de px do buffer por px de CSS */
  dpr: number;
  /** Teto de px do buffer inteiro, em milhões: em telas enormes é isso que pesa */
  mega: number;
  /** O brilho é tirado a 1/glow do tamanho da tela */
  glow: number;
  /** Largura máxima das fotos na placa */
  photo: number;
}

export const TIERS: readonly Tier[] = [
  { name: 'alto', bars: Infinity, dpr: 1.5, mega: 8.3, glow: 2, photo: 1333 },
  { name: 'médio', bars: 220_000, dpr: 1.25, mega: 3.7, glow: 4, photo: 1333 },
  { name: 'baixo', bars: 120_000, dpr: 1, mega: 2.1, glow: 4, photo: 800 },
  { name: 'mínimo', bars: 60_000, dpr: 1, mega: 1.3, glow: 4, photo: 800 },
];
/**
 * A tela do celular tem até 3 px por px de CSS, e é pequena: com os tetos do PC a
 * imagem seria esticada três vezes, e fotos e letras ficariam borradas. Aqui o que
 * se economiza são barrinhas: um px do buffer é um px da tela, menos no último nível.
 */
const PHONE_DPR = [3, 3, 3, 2];
export const tiersFor = (phone: boolean): readonly Tier[] =>
  phone ? TIERS.map((t, i) => ({ ...t, dpr: PHONE_DPR[i], mega: 3.2, photo: 1067 })) : TIERS;
const [HIGH, MEDIUM, LOW] = [0, 1, 2];

/** Placas que dividem a memória com o processador, e desenho feito sem placa */
const SHARED = /intel(?!.*\barc\b)|radeon(\(tm\))? (vega )?(\d+m? )?graphics|vega \d+|mali|adreno|powervr/i;
const NONE = /swiftshader|llvmpipe|basic render|software/i;

export function firstTier(gl: WebGL2RenderingContext, phone: boolean): number {
  // O Chrome esconde o nome da placa em RENDERER; o Firefox já o dá ali e avisa se a extensão for usada.
  let gpu = String(gl.getParameter(gl.RENDERER));
  const info = /webkit/i.test(gpu) && gl.getExtension('WEBGL_debug_renderer_info');
  if (info) gpu = String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL));
  if (phone || NONE.test(gpu)) return LOW;
  // O Safari não diz quanta memória há: conta como bastante.
  const { deviceMemory = 8 } = navigator as { deviceMemory?: number };
  return SHARED.test(gpu) || deviceMemory < 8 ? MEDIUM : HIGH;
}

/** Tempo parado antes de começar a medir, e quanto dura cada medida, em ms */
const SETTLE = 800;
const WINDOW = 1200;

/** Mede os quadros com a câmera parada num ponto e baixa um nível quando faltam. */
export class Governor {
  private times: number[] = [];
  private span = 0;
  private wait = SETTLE;
  private done = false;
  /** De onde começou a descer, e a quantos quadros por segundo estava */
  private from: { tier: number; fps: number } | null = null;

  constructor(
    public tier: number,
    /** Abaixo disto, em quadros por segundo, a qualidade desce */
    private readonly need: number,
    private readonly apply: (tier: number) => void,
  ) {}

  tick(ms: number, still: boolean): void {
    if (this.done) return;
    if (!still) return this.reset();
    if (this.wait > 0) {
      this.wait -= ms;
      return;
    }
    this.times.push(ms);
    this.span += ms;
    if (this.span < WINDOW) return;
    // O do meio, e não a média: um engasgo isolado não conta.
    const fps = 1000 / this.times.sort((a, b) => a - b)[this.times.length >> 1];
    this.reset();
    this.judge(fps);
  }

  /** Recomeça a medir: viagem, aba escondida ou nível novo. */
  reset(): void {
    this.times = [];
    this.span = 0;
    this.wait = SETTLE;
  }

  private judge(fps: number): void {
    if (fps >= this.need) {
      this.from = null;
      return;
    }
    if (this.tier < TIERS.length - 1) {
      this.from ??= { tier: this.tier, fps };
      this.apply(++this.tier);
      return;
    }
    this.done = true;
    // Desceu tudo e não adiantou: quem segura os quadros é o aparelho (economia de
    // bateria, tela de 30 Hz), não a sala. Volta para a imagem boa.
    if (this.from && fps < this.from.fps * 1.15) this.apply((this.tier = this.from.tier));
  }
}
