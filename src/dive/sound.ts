/**
 * Som da sala: um ruído leve e contínuo, feito aqui, sem baixar arquivo. Só toca
 * depois do clique no botão do HUD e cala quando a aba fica escondida.
 */

/** Volume do ruído no alto-falante. É o número a mexer se ele estiver forte ou fraco. */
const LEVEL = 0.5;
/** Segundos de ruído antes de repetir, e a emenda entre o fim e o começo */
const LOOP = 11;
const SEAM = 1;
/** Entrada e saída do som, em segundos */
const FADE = { in: 2, out: 0.4 };

/** Ruído rosa (grave e agudo com o mesmo peso no ouvido), sem emenda audível. */
function hiss(ctx: BaseAudioContext): AudioBuffer {
  const n = Math.round(LOOP * ctx.sampleRate);
  const seam = Math.round(SEAM * ctx.sampleRate);
  const buffer = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    // Filtro de Paul Kellet, versão curta: soma de três ruídos cada vez mais lentos.
    let [a, b, d] = [0, 0, 0];
    const raw = Float32Array.from({ length: n + seam }, () => {
      const white = Math.random() * 2 - 1;
      a = 0.99765 * a + white * 0.099046;
      b = 0.963 * b + white * 0.2965164;
      d = 0.57 * d + white * 1.0526913;
      return (a + b + d + white * 0.1848) * 0.11;
    });
    const out = buffer.getChannelData(c);
    out.set(raw.subarray(0, n));
    // O que viria depois do fim se mistura ao começo, com a potência constante.
    for (let i = 0; i < seam; i++) {
      const t = ((i / seam) * Math.PI) / 2;
      out[i] = raw[i] * Math.sin(t) + raw[n + i] * Math.cos(t);
    }
  }
  return buffer;
}

/**
 * O ruído em duas camadas: o ar grave de um lugar enorme e um chiado fino de sinal.
 * Cada uma sobe e desce no seu tempo, devagar, para o ouvido não achar a repetição.
 */
export function bed(ctx: BaseAudioContext, to: AudioNode): void {
  const source = ctx.createBufferSource();
  source.buffer = hiss(ctx);
  source.loop = true;
  const sway = (target: AudioParam, hz: number, depth: number): void => {
    const lfo = ctx.createOscillator();
    const amount = ctx.createGain();
    lfo.frequency.value = hz;
    amount.gain.value = depth;
    lfo.connect(amount).connect(target);
    lfo.start();
  };
  const layer = (type: BiquadFilterType, hz: number, q: number, gain: number, turn: number): void => {
    const filter = ctx.createBiquadFilter();
    const volume = ctx.createGain();
    filter.type = type;
    filter.frequency.value = hz;
    filter.Q.value = q;
    volume.gain.value = gain;
    sway(filter.frequency, turn, hz * 0.3);
    sway(volume.gain, turn * 0.62, gain * 0.25);
    source.connect(filter).connect(volume).connect(to);
  };
  layer('lowpass', 380, 0.3, 0.3, 0.043);
  layer('bandpass', 2400, 0.7, 0.07, 0.071);
  source.start();
}

export class Sound {
  private ctx: AudioContext | null = null;
  private out!: GainNode;
  private on = false;
  private rest = 0;

  constructor() {
    document.addEventListener('visibilitychange', () => {
      if (this.on) void (document.hidden ? this.ctx?.suspend() : this.ctx?.resume());
    });
  }

  /** Liga ou desliga. O navegador só deixa ligar dentro de um clique. */
  set(on: boolean): void {
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.out = this.ctx.createGain();
      this.out.gain.value = 0;
      this.out.connect(this.ctx.destination);
      bed(this.ctx, this.out);
    }
    const { ctx, out } = this;
    this.on = on;
    clearTimeout(this.rest);
    if (on) void ctx.resume();
    // Desligado, o áudio para de verdade, para não gastar bateria.
    else this.rest = setTimeout(() => void ctx.suspend(), FADE.out * 1000 + 100);
    const now = ctx.currentTime;
    out.gain.cancelScheduledValues(now);
    out.gain.setValueAtTime(out.gain.value, now);
    out.gain.linearRampToValueAtTime(on ? LEVEL : 0, now + (on ? FADE.in : FADE.out));
  }
}
