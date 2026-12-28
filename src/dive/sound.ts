/**
 * Som da sala: a música em loop e, bem baixo atrás dela, um ruído contínuo feito
 * aqui mesmo; nas viagens, um sopro no tom da música. Já começa ligado, mas o
 * navegador só deixa tocar depois do primeiro clique, toque ou tecla. Cala quando a
 * aba fica escondida.
 */

/**
 * Música: fica fora do git (a gravação não é nossa, e o repositório é público).
 * Sem o arquivo, a sala toca só o ruído. O arquivo tem 0,25 s de sobra em cada
 * ponta, com a continuação do loop, para a volta cair dentro do áudio.
 */
const MUSIC = { url: '/dive/trilha.aac', from: 0.12, span: 123.40002083 };
/** Grave profundo da música, em dB: um pouco menos, para ela não pesar */
const BASS = { hz: 110, db: -6 };
/** Volume do ruído em relação à música. É o número a mexer se ele aparecer demais. */
const NOISE = 0.18;
/** Volume do som das viagens em relação à música */
const MOVE = 0.75;
/**
 * Tom da música, ré sustenido menor: ré#, lá# e ré#, e uma nota de cima que muda a
 * cada viagem. Uma oitava acima do grave da música, para não se esconder nele nem
 * sumir em caixa pequena.
 */
const CHORD = [311.1, 466.2, 622.3];
const TOPS = [698.5, 932.3, 830.6, 1108.7];
/** Segundos de ruído antes de repetir, e a emenda entre o fim e o começo */
const LOOP = 11;
const SEAM = 1;
/** Entrada e saída do som, em segundos */
const FADE = { in: 0.8, out: 0.4 };

/** Ruído rosa (grave e agudo com o mesmo peso no ouvido), sem emenda audível. */
export function hiss(ctx: BaseAudioContext): AudioBuffer {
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
export function bed(ctx: BaseAudioContext, to: AudioNode, air = hiss(ctx)): void {
  const source = ctx.createBufferSource();
  source.buffer = air;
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

/**
 * Som de uma viagem: ar que passa e um acorde bem baixo, sem ataque. Cresce no
 * caminho e se desfaz depois da chegada.
 */
export function passage(ctx: BaseAudioContext, to: AudioNode, air: AudioBuffer, seconds: number, turn: number): void {
  const t0 = ctx.currentTime;
  const end = t0 + seconds + 7;
  const swell = ctx.createGain();
  swell.gain.setValueAtTime(0, t0);
  swell.gain.linearRampToValueAtTime(MOVE, t0 + seconds * 0.65);
  swell.gain.setTargetAtTime(0, t0 + seconds * 0.65, 1.1);
  swell.connect(to);

  const wind = ctx.createBufferSource();
  const band = ctx.createBiquadFilter();
  wind.buffer = air;
  wind.loop = true;
  band.type = 'bandpass';
  band.Q.value = 0.8;
  band.frequency.setValueAtTime(420, t0);
  band.frequency.linearRampToValueAtTime(1150, t0 + seconds * 0.65);
  band.frequency.linearRampToValueAtTime(380, t0 + seconds + 2);
  wind.connect(band).connect(swell);
  wind.start(t0, Math.random() * LOOP);
  wind.stop(end);

  for (const [i, hz] of [...CHORD, TOPS[turn % TOPS.length]].entries()) {
    const tone = ctx.createOscillator();
    const part = ctx.createGain();
    tone.frequency.value = hz;
    part.gain.value = [0.2, 0.16, 0.1, 0.05][i];
    tone.connect(part).connect(swell);
    tone.start(t0);
    tone.stop(end);
  }
}

export class Sound {
  // Tudo é montado já na abertura da página, em silêncio: quando o navegador
  // deixar tocar, não falta baixar nem preparar nada.
  private readonly ctx = new AudioContext();
  private readonly out = this.ctx.createGain();
  private readonly air = hiss(this.ctx);
  private level = 0;
  private on = true;
  private rest = 0;
  private trips = 0;

  constructor() {
    const noise = this.ctx.createGain();
    noise.gain.value = NOISE;
    this.out.gain.value = 0;
    noise.connect(this.out).connect(this.ctx.destination);
    bed(this.ctx, noise, this.air);
    void this.music();

    // Quem vem de um clique no site já ouve na abertura. Quem abre o endereço direto
    // só no primeiro clique, toque ou tecla: é regra dos navegadores. Vale também
    // para quando o celular interrompe o áudio (uma ligação, por exemplo).
    const wake = (): void => {
      if (this.on && !document.hidden && this.ctx.state !== 'running') void this.ctx.resume();
    };
    for (const type of ['pointerdown', 'pointerup', 'click', 'keydown']) addEventListener(type, wake, true);
    document.addEventListener('visibilitychange', () => (document.hidden ? void this.ctx.suspend() : wake()));
    if (document.hidden) void this.ctx.suspend();
    else wake();
  }

  /** Volume, 0..1. Ao quadrado, porque o ouvido não mede em linha reta. */
  volume(v: number): void {
    const first = this.level === 0;
    this.level = v * v;
    if (this.on) this.ramp(this.level, first ? FADE.in : 0.08);
  }

  private async music(): Promise<void> {
    const { ctx } = this;
    try {
      const file = await fetch(MUSIC.url);
      const source = ctx.createBufferSource();
      source.buffer = await ctx.decodeAudioData(await file.arrayBuffer());
      source.loop = true;
      source.loopStart = MUSIC.from;
      source.loopEnd = MUSIC.from + MUSIC.span;
      const bass = ctx.createBiquadFilter();
      bass.type = 'lowshelf';
      bass.frequency.value = BASS.hz;
      bass.gain.value = BASS.db;
      // Se o ruído já estiver tocando, a música entra sem tranco.
      const enter = ctx.createGain();
      enter.gain.setValueAtTime(0, ctx.currentTime);
      enter.gain.linearRampToValueAtTime(1, ctx.currentTime + 0.4);
      source.connect(bass).connect(enter).connect(this.out);
      source.start(0, MUSIC.from);
    } catch {
      // Sem o arquivo, ou sem rede: fica o ruído.
    }
  }

  /** A câmera saiu para uma viagem que dura `seconds`. */
  move(seconds: number): void {
    if (this.on) passage(this.ctx, this.out, this.air, seconds, this.trips++);
  }

  /** Desconectou: o som se apaga em `seconds`. */
  leave(seconds: number): void {
    this.ramp(0, seconds);
  }

  /** Voltou para a sala pelo histórico do navegador. */
  comeBack(): void {
    if (!this.on) return;
    void this.ctx.resume();
    this.ramp(this.level, FADE.in);
  }

  private ramp(to: number, time: number): void {
    const { gain } = this.out;
    const now = this.ctx.currentTime;
    gain.cancelScheduledValues(now);
    gain.setValueAtTime(gain.value, now);
    gain.linearRampToValueAtTime(to, now + time);
  }

  /** Liga ou desliga. */
  set(on: boolean): void {
    this.on = on;
    clearTimeout(this.rest);
    if (on) void this.ctx.resume();
    // Desligado, o áudio para de verdade, para não gastar bateria.
    else this.rest = setTimeout(() => void this.ctx.suspend(), FADE.out * 1000 + 100);
    this.ramp(on ? this.level : 0, on ? FADE.in : FADE.out);
  }
}
