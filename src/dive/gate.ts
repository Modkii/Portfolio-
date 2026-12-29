/**
 * Conectar e desconectar, do lado da sala. Ao abrir, as barrinhas começam no
 * anel em que o site terminou e voam para o lugar delas. Ao sair, o sinal falha,
 * elas se juntam no mesmo anel, e o site continua dali (dive-door.ts).
 */
import { content } from '../content';
import { caption, handOver, ringOf, SPIN, takeOver, warm, type Ring } from '../crossing';
import { host } from '../host';
import type { DiveScene } from './scene';
import type { Sound } from './sound';
import { veil } from '../veil';

/** Durações, em segundos */
const HOLD = 0.3;
const OPEN = 2.8;
const FAIL = 0.8;
const CLOSE = 1.7;
const PATIENCE = 4;

export class Gate {
  /** Borrão e risco da viagem, por cima do da câmera */
  warp = 0;
  private mode: 'idle' | 'open' | 'close' | 'gone' = 'idle';
  private t = 0;
  private angle = 0;
  private ring: Ring | null = null;
  private href = '';
  private loaded = false;
  private say: (() => void) | null = null;

  constructor(
    private readonly stage: HTMLElement,
    private readonly dive: DiveScene,
    private readonly sound: Sound,
  ) {
    addEventListener('pagehide', () => {
      if (this.mode === 'gone') handOver('site', this.angle);
    });
    // Botão Avançar do navegador: a página volta como estava, com tudo no anel.
    addEventListener('pageshow', (e) => {
      if (!e.persisted || this.mode !== 'gone') return;
      this.angle = takeOver('sala') ?? this.angle;
      this.sound.comeBack();
      this.open();
    });
  }

  /** Há uma passagem em curso? */
  get busy(): boolean {
    return this.mode !== 'idle';
  }

  open(): void {
    this.begin('open', veil.up ? veil.ring : null);
    this.sound.move(OPEN);
  }

  close(href: string): void {
    if (this.busy) return;
    this.begin('close', null);
    this.href = href;
    this.loaded = false;
    this.angle = 0;
    void warm(href).then(() => (this.loaded = true));
    this.sound.move(FAIL + CLOSE);
    this.sound.leave(FAIL + CLOSE);
  }

  private begin(mode: 'open' | 'close', ring: Ring | null): void {
    this.mode = mode;
    this.t = 0;
    this.ring = ring ?? ringOf(innerWidth, innerHeight);
    this.dive.setRing(this.ring);
    this.stage.classList.add('is-crossing');
  }

  private end(): void {
    this.mode = 'idle';
    this.warp = 0;
    this.dive.gather(0, 1, 0, 0);
    this.stage.classList.remove('is-crossing');
  }

  update(dt: number): void {
    if (!this.ring || this.mode === 'idle') return;
    const { r } = this.ring;
    this.t += dt;
    // Enquanto a imagem do anel estiver por cima, é ela que marca o giro.
    if (veil.up) this.angle = veil.angle;
    else this.angle += SPIN * dt;

    if (this.mode === 'open') {
      // O primeiro quadro costuma demorar: só conta depois que a sala já desenha.
      if (veil.up && this.t > 0.1) veil.drop();
      this.say?.();
      this.say = null;
      const k = Math.min(1, Math.max(0, this.t - HOLD) / OPEN);
      const from = this.angle - SPIN * Math.max(0, this.t - HOLD);
      // O anel se abre e passa por quem olha, enquanto a sala se monta.
      this.warp = 0.2 * Math.sin(k * Math.PI);
      this.dive.gather(1 - k, r * (1 + 5 * k * k), this.angle, 0, { from, total: SPIN * OPEN, opening: true });
      if (k >= 1) this.end();
      return;
    }

    const k = Math.min(1, Math.max(0, this.t - FAIL) / CLOSE);
    // A falha vem aos trancos, cada vez mais forte, e se cala quando tudo se junta.
    const rise = Math.min(1, this.t / FAIL);
    const jolt = Math.sin(this.t * 31) + Math.sin(this.t * 47) > -0.1 - 1.1 * rise ? 1 : 0.15;
    const glitch = jolt * (0.55 + 0.45 * rise) * Math.max(0, 1 - k * 1.8);
    this.warp = 0.1 * glitch + 0.12 * Math.sin(k * Math.PI);
    const from = this.angle - SPIN * Math.max(0, this.t - FAIL);
    this.dive.gather(k, r, this.angle, glitch, { from, total: SPIN * CLOSE, opening: false });
    if (k > 0.3) this.say ??= caption(content.hero.dive.disconnecting, r);
    if (this.mode === 'close' && k >= 1 && (this.loaded || this.t > FAIL + CLOSE + PATIENCE)) {
      this.mode = 'gone';
      handOver('site', this.angle);
      // Dentro da moldura, é a página inteira que volta a ser o site.
      (host ? window.parent : window).location.assign(this.href);
    }
  }
}
