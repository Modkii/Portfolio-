/**
 * Câmera: parada num ponto de vista (enquadramento + olhar) ou em viagem.
 * A viagem vai de uma pose à outra em 1,2 s, com aceleração, freio e uma leve
 * curva. Com movimento reduzido vira um corte com fade.
 */
import type { Exit } from './hud';
import type { LookControl } from './look';
import { views, type Vec3, type View } from './views';

/** Posição e direção da câmera; ângulos em radianos, fov em graus. */
export interface Pose {
  pos: Vec3;
  yaw: number;
  pitch: number;
  fov: number;
}

const TRAVEL_S = 1.2;
const FADE_S = 0.5;
const NECK = 0.45; // m
const RAD = Math.PI / 180;

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
/** Seno integrado: sai e chega com velocidade e aceleração suaves. */
const easeInOut = (t: number): number => t - Math.sin(t * Math.PI * 2) / (Math.PI * 2);

/** Enquadramento do ponto para a proporção atual da tela. */
export function framing(v: View, aspect: number): Pose {
  const target = aspect < 0.8 && v.portraitTarget ? v.portraitTarget : v.target;
  const dx = target[0] - v.pos[0];
  const dy = target[1] - v.pos[1];
  const dz = target[2] - v.pos[2];
  // No retrato abre o campo vertical, para caber uma largura mínima da cena.
  const need = (2 * Math.atan(Math.tan(23 * RAD) / aspect)) / RAD;
  return {
    pos: v.pos,
    yaw: Math.atan2(-dx, -dz),
    pitch: Math.atan2(dy, Math.hypot(dx, dz)),
    fov: Math.min(Math.max(v.fov, need), 84),
  };
}

/** Gira a partir do enquadramento (graus; positivo é direita e cima). */
function turned(base: Pose, yaw: number, pitch: number): Pose {
  // A cabeça gira em torno do pescoço: o leve deslocamento dá profundidade.
  const side = Math.sin(yaw * RAD) * NECK;
  const [x, y, z] = base.pos;
  return {
    pos: [x + Math.cos(base.yaw) * side, y + Math.sin(pitch * RAD) * NECK * 0.4, z - Math.sin(base.yaw) * side],
    yaw: base.yaw - yaw * RAD,
    pitch: base.pitch + pitch * RAD,
    fov: base.fov,
  };
}

/** Caminhos do ponto, com o lugar do marcador e o giro até ele. */
export function exitsOf(v: View, aspect: number): Exit[] {
  const base = framing(v, aspect);
  const [x, y, z] = v.pos;
  return v.links.map((l) => {
    if ('aim' in l) {
      const yaw = base.yaw - l.aim[0] * RAD;
      const pitch = base.pitch + l.aim[1] * RAD;
      const flat = Math.cos(pitch) * 7;
      return { to: l.to, at: [x - Math.sin(yaw) * flat, y + Math.sin(pitch) * 7, z - Math.cos(yaw) * flat], yaw: l.aim[0], pitch: l.aim[1] };
    }
    const dx = l.at[0] - x;
    const dz = l.at[2] - z;
    return {
      to: l.to,
      at: l.at,
      yaw: (base.yaw - Math.atan2(-dx, -dz)) / RAD,
      pitch: (Math.atan2(l.at[1] - y, Math.hypot(dx, dz)) - base.pitch) / RAD,
    };
  });
}

interface Travel {
  to: number;
  from: Pose;
  t: number;
  done: () => void;
}

export class Rig {
  current: number;
  /** 0 parado, até 1 no meio da viagem: comanda o "sinal" nos shaders */
  warp = 0;
  /** Opacidade da cena no corte com fade */
  fade = 1;
  aspect = 1;
  /** A respiração volta aos poucos depois da chegada, sem tranco */
  private calm = 0;
  private travel: Travel | null = null;
  private pose: Pose;

  constructor(
    start: number,
    private readonly look: LookControl,
    private readonly reducedMotion: boolean,
  ) {
    this.current = start;
    this.pose = framing(views[start], 1);
    look.reset(views[start].look);
  }

  get view(): View {
    return views[this.current];
  }

  get moving(): boolean {
    return this.travel !== null;
  }

  goTo(index: number, done: () => void): void {
    if (this.travel || index === this.current) return;
    this.travel = { to: index, from: this.pose, t: 0, done };
  }

  update(dt: number, time: number): Pose {
    if (this.travel) return (this.pose = this.advance(this.travel, dt));
    this.look.update(dt);
    // Respiração: a câmera nunca fica parada de verdade.
    this.calm = Math.min(1, this.calm + dt / 2);
    const sway = this.reducedMotion ? 0 : this.calm;
    this.pose = turned(
      framing(this.view, this.aspect),
      this.look.yaw + sway * 0.35 * Math.sin(time * 0.37),
      this.look.pitch + sway * 0.22 * Math.sin(time * 0.53 + 1),
    );
    return this.pose;
  }

  private arrive(tr: Travel): void {
    this.current = tr.to;
    this.calm = 0;
    this.look.reset(this.view.look);
  }

  private advance(tr: Travel, dt: number): Pose {
    tr.t = Math.min(1, tr.t + dt / (this.reducedMotion ? FADE_S : TRAVEL_S));
    const to = framing(views[tr.to], this.aspect);

    if (this.reducedMotion) {
      this.fade = Math.abs(tr.t * 2 - 1);
      const half = tr.t >= 0.5;
      if (half && this.current !== tr.to) this.arrive(tr);
      if (tr.t >= 1) this.finish(tr);
      return half ? to : tr.from;
    }

    const k = easeInOut(tr.t);
    this.warp = Math.pow(Math.sin(tr.t * Math.PI), 1.5);
    const a = tr.from.pos;
    const b = to.pos;
    const dx = b[0] - a[0];
    const dz = b[2] - a[2];
    // Curva: um arco para o lado e um pouco para cima, proporcional à distância.
    const bend = Math.sin(k * Math.PI) * 0.06;
    let turn = to.yaw - tr.from.yaw;
    turn -= Math.PI * 2 * Math.round(turn / (Math.PI * 2));
    const pose: Pose = {
      pos: [lerp(a[0], b[0], k) - dz * bend, lerp(a[1], b[1], k) + Math.hypot(dx, dz) * bend * 0.35, lerp(a[2], b[2], k) + dx * bend],
      yaw: tr.from.yaw + turn * k,
      pitch: lerp(tr.from.pitch, to.pitch, k),
      fov: lerp(tr.from.fov, to.fov, k) + 9 * this.warp,
    };
    if (tr.t >= 1) {
      this.arrive(tr);
      this.finish(tr);
    }
    return pose;
  }

  private finish(tr: Travel): void {
    this.warp = 0;
    this.fade = 1;
    this.travel = null;
    tr.done();
  }
}
