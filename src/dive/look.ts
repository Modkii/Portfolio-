/**
 * Olhar em volta, sem sair do lugar (estilo Five Nights at Freddy's).
 *
 * Mouse: a posição na tela decide para onde olhar, sem arrastar; perto das
 * bordas laterais a câmera gira mais. Dedo: arrastar puxa a cena, com um
 * resto de inércia. Nos dois casos o giro para nos limites do ponto de vista.
 *
 * Ângulos em graus, relativos ao enquadramento do ponto: yaw positivo olha
 * para a direita, pitch positivo olha para cima.
 */
export interface LookLimits {
  left: number;
  right: number;
  up: number;
  down: number;
}

const FOLLOW = 3.4; // 1/s: quanto a câmera corre atrás do alvo
const FOLLOW_TOUCH = 14; // no dedo a cena precisa ficar presa ao toque
const GLIDE = 4.5; // 1/s: freio da inércia ao soltar o dedo
const DRAG_PX = 10; // até aqui é toque num marcador, não arraste

const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));

/** Centro calmo e bordas fortes: 0..1 vira 0..1 com pouco giro no meio. */
const edgeCurve = (n: number): number => {
  const a = Math.min(1, Math.abs(n));
  return Math.sign(n) * (0.4 * a + 0.6 * a * a * a);
};

export class LookControl {
  yaw = 0;
  pitch = 0;
  private targetYaw = 0;
  private targetPitch = 0;
  private velYaw = 0;
  private velPitch = 0;
  private limits: LookLimits = { left: 0, right: 0, up: 0, down: 0 };
  /** Última posição do mouse em -1..1, ou null se ele não está na página */
  private mouse: { x: number; y: number } | null = null;
  private touch: { id: number; x: number; y: number; t: number; moved: number } | null = null;
  private byTouch = false;

  constructor(
    private readonly el: HTMLElement,
    /** Graus por px de tela, para a cena acompanhar o dedo */
    private readonly degPerPx: () => number,
  ) {
    el.addEventListener('pointerdown', this.down);
    el.addEventListener('pointermove', this.move);
    el.addEventListener('pointerup', this.up);
    el.addEventListener('pointercancel', this.cancel);
    // Mouse fora da janela: a câmera volta devagar ao enquadramento.
    document.documentElement.addEventListener('mouseleave', () => {
      this.mouse = null;
      if (!this.byTouch) this.aim();
    });
  }

  /** Novo ponto de vista: começa no enquadramento, já indo para o mouse. */
  reset(limits: LookLimits): void {
    this.limits = limits;
    this.yaw = this.pitch = this.targetYaw = this.targetPitch = this.velYaw = this.velPitch = 0;
    if (!this.byTouch) this.aim();
  }

  /** Vira para uma direção (teclado), até o mouse ou o dedo mexerem de novo. */
  face(yaw: number, pitch: number): void {
    this.velYaw = this.velPitch = 0;
    this.setTarget(yaw, pitch);
  }

  update(dt: number): void {
    if (this.byTouch && !this.touch) {
      // Inércia: o alvo continua um pouco e para no limite.
      this.setTarget(this.targetYaw + this.velYaw * dt, this.targetPitch + this.velPitch * dt);
      const brake = Math.exp(-GLIDE * dt);
      this.velYaw *= brake;
      this.velPitch *= brake;
    }
    const k = 1 - Math.exp(-(this.byTouch ? FOLLOW_TOUCH : FOLLOW) * dt);
    this.yaw += (this.targetYaw - this.yaw) * k;
    this.pitch += (this.targetPitch - this.pitch) * k;
  }

  private setTarget(yaw: number, pitch: number): void {
    const l = this.limits;
    this.targetYaw = clamp(yaw, -l.left, l.right);
    this.targetPitch = clamp(pitch, -l.down, l.up);
  }

  private aim(): void {
    if (!this.mouse) return this.setTarget(0, 0);
    const l = this.limits;
    const x = edgeCurve(this.mouse.x);
    const y = edgeCurve(this.mouse.y);
    this.setTarget(x * (x < 0 ? l.left : l.right), -y * (y > 0 ? l.down : l.up));
  }

  private readonly down = (e: PointerEvent): void => {
    if (!e.isPrimary || (e.pointerType === 'mouse' && e.button !== 0)) return;
    this.touch = { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp, moved: 0 };
    if (e.pointerType === 'mouse') return;
    this.byTouch = true;
    this.velYaw = this.velPitch = 0;
    this.targetYaw = this.yaw;
    this.targetPitch = this.pitch;
  };

  private readonly move = (e: PointerEvent): void => {
    if (e.pointerType === 'mouse') {
      this.byTouch = false;
      this.mouse = { x: (e.clientX / innerWidth) * 2 - 1, y: (e.clientY / innerHeight) * 2 - 1 };
      this.aim();
      return;
    }
    const t = this.touch;
    if (!t || e.pointerId !== t.id) return;
    const dx = e.clientX - t.x;
    const dy = e.clientY - t.y;
    const dt = Math.max(e.timeStamp - t.t, 1) / 1000;
    t.x = e.clientX;
    t.y = e.clientY;
    t.t = e.timeStamp;
    t.moved += Math.hypot(dx, dy);
    // Só captura depois de virar arraste: antes disso o toque ainda é do botão.
    if (t.moved >= DRAG_PX && !this.el.hasPointerCapture(e.pointerId)) this.el.setPointerCapture(e.pointerId);
    const deg = this.degPerPx();
    // Puxar a cena para a direita mostra o que está à esquerda.
    this.setTarget(this.targetYaw - dx * deg, this.targetPitch + dy * deg);
    this.velYaw = this.velYaw * 0.6 + ((-dx * deg) / dt) * 0.4;
    this.velPitch = this.velPitch * 0.6 + ((dy * deg) / dt) * 0.4;
  };

  private readonly up = (e: PointerEvent): void => {
    const t = this.touch;
    if (!t || e.pointerId !== t.id) return;
    this.touch = null;
    // Dedo parado antes de soltar: sem inércia.
    if (e.timeStamp - t.t > 80 || t.moved < DRAG_PX) this.velYaw = this.velPitch = 0;
  };

  private readonly cancel = (e: PointerEvent): void => {
    if (this.touch?.id === e.pointerId) this.touch = null;
  };
}
