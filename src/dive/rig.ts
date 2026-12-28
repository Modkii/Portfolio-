/**
 * Câmera: parada num ponto de vista (enquadramento + olhar) ou em viagem.
 * A viagem vai de uma pose à outra em 1,2 s, com aceleração, freio e uma leve
 * curva. Com movimento reduzido vira um corte com fade.
 */
import type { Exit } from './hud';
import type { LookControl, LookLimits } from './look';
import { views, type Door, type Space, type Vec3, type View } from './views';

/** Posição e direção da câmera; ângulos em radianos, fov em graus. */
export interface Pose {
  pos: Vec3;
  yaw: number;
  pitch: number;
  fov: number;
}

const TRAVEL_S = 1.2;
const FADE_S = 0.5;
const CROSS_S = 2.6; // de uma sala para outra
const NECK = 0.45; // m
const RAD = Math.PI / 180;

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
/** Seno integrado: sai e chega com velocidade e aceleração suaves. */
const easeInOut = (t: number): number => t - Math.sin(t * Math.PI * 2) / (Math.PI * 2);

export const TALL = 0.8; // proporção abaixo da qual a tela conta como em pé

const placeOf = (v: View, aspect: number): Vec3 => (v.tall && aspect < TALL ? v.tall.pos : v.pos);
const limitsOf = (v: View, aspect: number): LookLimits => (v.tall && aspect < TALL ? { ...v.look, left: v.tall.yaw, right: v.tall.yaw } : v.look);

/** Enquadramento do ponto para a proporção atual da tela. */
export function framing(v: View, aspect: number): Pose {
  const { target } = v;
  const pos = placeOf(v, aspect);
  const dx = target[0] - pos[0];
  const dy = target[1] - pos[1];
  const dz = target[2] - pos[2];
  // No retrato abre o campo vertical, para caber uma largura mínima da cena.
  const need = (2 * Math.atan(Math.tan(23 * RAD) / aspect)) / RAD;
  return {
    pos,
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

/** Tela em pé: fecha a lente conforme a câmera vira para o texto de um lado. */
function reading(v: View, aspect: number, pose: Pose, yaw: number): Pose {
  if (!v.tall || aspect >= TALL) return pose;
  const t = Math.min(1, Math.max(0, Math.abs(yaw) / v.tall.yaw - 0.25) / 0.75);
  return { ...pose, fov: lerp(pose.fov, v.tall.fov, t * t * (3 - 2 * t)) };
}

/** Giro, em graus a partir do enquadramento, que centraliza um lugar da sala. */
export function bearing(v: View, aspect: number, at: Vec3): { yaw: number; pitch: number } {
  const base = framing(v, aspect);
  const dx = at[0] - base.pos[0];
  const dz = at[2] - base.pos[2];
  return {
    yaw: (base.yaw - Math.atan2(-dx, -dz)) / RAD,
    pitch: (Math.atan2(at[1] - base.pos[1], Math.hypot(dx, dz)) - base.pitch) / RAD,
  };
}

/** Caminhos do ponto, com o lugar do marcador e o giro até ele. */
export function exitsOf(v: View, aspect: number): Exit[] {
  const base = framing(v, aspect);
  const [x, y, z] = base.pos;
  return v.links.map((l) => {
    if ('back' in l) return { to: l.to, at: base.pos, yaw: 0, pitch: 0, back: true };
    if ('aim' in l) {
      const yaw = base.yaw - l.aim[0] * RAD;
      const pitch = base.pitch + l.aim[1] * RAD;
      const flat = Math.cos(pitch) * 7;
      return { to: l.to, button: l.button, at: [x - Math.sin(yaw) * flat, y + Math.sin(pitch) * 7, z - Math.cos(yaw) * flat], yaw: l.aim[0], pitch: l.aim[1] };
    }
    return { to: l.to, button: l.button, at: l.at, ...bearing(v, aspect, l.at) };
  });
}

interface Travel {
  to: number;
  from: Pose;
  door?: Door;
  via?: [number, number];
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
  /** Sala em que a câmera está; na passagem, muda no meio, com a tela preta */
  space: Space;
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
    this.space = views[start].space;
    this.pose = framing(views[start], 1);
    look.reset(views[start].look);
  }

  /** Nova proporção da tela. Devolve true se o ponto mudou de enquadramento. */
  fit(aspect: number): boolean {
    const turned = aspect < TALL !== this.aspect < TALL;
    this.aspect = aspect;
    if (!turned || !this.view.tall || this.travel) return false;
    this.look.reset(limitsOf(this.view, aspect));
    return true;
  }

  get view(): View {
    return views[this.current];
  }

  get moving(): boolean {
    return this.travel !== null;
  }

  /** Em viagem para outra sala? */
  get crossing(): boolean {
    return this.travel !== null && views[this.travel.to].space !== this.view.space;
  }

  /** Quanto dura a viagem de agora, em segundos */
  get lasts(): number {
    return this.reducedMotion ? FADE_S : this.crossing ? CROSS_S : TRAVEL_S;
  }

  goTo(index: number, done: () => void): void {
    if (this.travel || index === this.current) return;
    const link = this.view.links.find((l) => l.to === views[index].id);
    this.travel = { to: index, from: this.pose, t: 0, done, door: link?.door, via: link?.via };
  }

  update(dt: number, time: number): Pose {
    if (this.travel) return (this.pose = this.advance(this.travel, dt));
    this.look.update(dt);
    // Respiração: a câmera nunca fica parada de verdade.
    this.calm = Math.min(1, this.calm + dt / 2);
    const sway = this.reducedMotion ? 0 : this.calm;
    const pose = turned(
      framing(this.view, this.aspect),
      this.look.yaw + sway * 0.35 * Math.sin(time * 0.37),
      this.look.pitch + sway * 0.22 * Math.sin(time * 0.53 + 1),
    );
    return (this.pose = reading(this.view, this.aspect, pose, this.look.yaw));
  }

  private arrive(tr: Travel): void {
    this.current = tr.to;
    this.space = this.view.space;
    this.calm = 0;
    this.look.reset(limitsOf(this.view, this.aspect));
  }

  /**
   * De uma sala para outra: acelera até a porta, tudo escurece, e na outra sala
   * freia até o ponto. Sem porta (tecla direta), só escurece e clareia.
   */
  private cross(tr: Travel, to: Pose): Pose {
    const half = tr.t >= 0.5;
    const k = half ? 1 - Math.pow(2 - tr.t * 2, 2) : Math.pow(tr.t * 2, 2);
    this.warp = 0.55 * Math.pow(Math.sin(tr.t * Math.PI), 2);
    this.fade = Math.min(1, Math.abs(tr.t - 0.5) / 0.22);
    if (half) this.space = views[tr.to].space;
    const a: Pose = half ? { ...to, pos: tr.door?.into ?? to.pos, yaw: tr.door?.turnIn ?? to.yaw, pitch: 0 } : tr.from;
    const b: Pose = half ? to : { ...tr.from, pos: tr.door?.out ?? tr.from.pos, yaw: tr.door?.turnOut ?? 0, pitch: 0 };
    if (tr.t >= 1) {
      this.arrive(tr);
      this.finish(tr);
    }
    return {
      pos: [lerp(a.pos[0], b.pos[0], k), lerp(a.pos[1], b.pos[1], k), lerp(a.pos[2], b.pos[2], k)],
      yaw: lerp(a.yaw, b.yaw, k),
      pitch: lerp(a.pitch, b.pitch, k),
      fov: lerp(a.fov, b.fov, k),
    };
  }

  private advance(tr: Travel, dt: number): Pose {
    tr.t = Math.min(1, tr.t + dt / this.lasts);
    const to = framing(views[tr.to], this.aspect);

    if (this.reducedMotion) {
      this.fade = Math.abs(tr.t * 2 - 1);
      const half = tr.t >= 0.5;
      if (half && this.current !== tr.to) this.arrive(tr);
      if (tr.t >= 1) this.finish(tr);
      return half ? to : tr.from;
    }

    if (this.crossing) return this.cross(tr, to);

    const k = easeInOut(tr.t);
    this.warp = Math.pow(Math.sin(tr.t * Math.PI), 1.5);
    const a = tr.from.pos;
    const b = to.pos;
    const dx = b[0] - a[0];
    const dz = b[2] - a[2];
    // Curva: um arco para o lado e um pouco para cima, proporcional à distância.
    const bend = Math.sin(k * Math.PI) * 0.06;
    // Com `via`, a curva passa a ser puxada por aquele ponto.
    const pull = tr.via ? 2 * k * (1 - k) : 0;
    const side = tr.via ? 0 : bend;
    const vx = tr.via ? (tr.via[0] - (a[0] + b[0]) / 2) * pull : 0;
    const vz = tr.via ? (tr.via[1] - (a[2] + b[2]) / 2) * pull : 0;
    let turn = to.yaw - tr.from.yaw;
    turn -= Math.PI * 2 * Math.round(turn / (Math.PI * 2));
    const pose: Pose = {
      pos: [lerp(a[0], b[0], k) - dz * side + vx, lerp(a[1], b[1], k) + Math.hypot(dx, dz) * bend * 0.35, lerp(a[2], b[2], k) + dx * side + vz],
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
