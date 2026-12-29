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
const smooth = (a: number, b: number, v: number): number => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** Seno integrado: sai e chega com velocidade e aceleração suaves. */
const easeInOut = (t: number): number => t - Math.sin(t * Math.PI * 2) / (Math.PI * 2);

export const TALL = 0.8; // proporção abaixo da qual a tela conta como em pé
const FLAT = 1.9; // e acima da qual conta como celular deitado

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

/** Giro para o lado, giro para cima e abertura da lente, em graus */
type Pull = [number, number, number];

/** Giro, em fração do caminho até a foto ou o texto, em que a aproximação começa e em que já está inteira */
const PULL = [0.05, 0.22] as const;
const PULL_TALL = [0.08, 0.4] as const; // no dedo o giro é direto, e precisa de um pouco mais
/** Quanto a câmera ainda acompanha o olhar depois de puxada */
const SLACK = 0.15;
/** Tela em pé: px tomados em cima pelos botões e embaixo pelos caminhos, e quanto da largura o texto ocupa */
const FREE = { top: 78, foot: 188, wide: 0.86 };
/** Ritmo da aproximação, em 1/s: uns dois segundos do começo ao fim, com saída e chegada macias */
const EASE = 2.2;
/** E o da volta, quando o olhar retorna ao meio: mais rápido */
const EASE_BACK = 3.2;

/** Tela em pé: giro para cima e lente que põem o que se lê na parte livre da tela. */
function fitted(tall: NonNullable<View['tall']>, aspect: number): { pitch: number; fov: number } {
  if ('fov' in tall) return { pitch: 0, fov: tall.fov };
  const [wide, top, foot] = tall.box.map((a) => Math.tan(a * RAD));
  // Meia altura e meio da parte livre, em meias telas.
  const half = 1 - (FREE.top + FREE.foot) / innerHeight;
  const mid = (FREE.foot - FREE.top) / innerHeight;
  const lens = Math.max(wide / FREE.wide / aspect, (top - foot) / 2 / half);
  return { pitch: (Math.atan((top + foot) / 2) - Math.atan(mid * lens)) / RAD, fov: (2 * Math.atan(lens)) / RAD };
}

/**
 * Basta virar um pouco para um lado: a câmera é puxada para o meio da foto ou do
 * texto de lá e a lente fecha. Na tela larga, olhar para o teto ou para baixo, onde
 * ficam os marcadores, desfaz: senão eles fugiriam do mouse. Recebe a abertura da
 * lente no enquadramento e devolve o que somar ao giro e a ela, em graus.
 */
function drawn(v: View, aspect: number, open: number, yaw: number, pitch: number): Pull {
  const pulled = (to: number): number => Math.sign(yaw) * to + (yaw - Math.sign(yaw) * to) * SLACK;
  if (v.tall && aspect < TALL) {
    const [from, to] = v.near ? PULL_TALL : [0.25, 1];
    const zoom = smooth(from, to, Math.abs(yaw) / v.tall.yaw);
    const { pitch: lift, fov } = fitted(v.tall, aspect);
    // O Contato se lê de frente: em tela curta a câmera baixa um pouco, e o último link sai de trás do botão de voltar.
    if (!v.near) return [0, -4.5 * smooth(0.6, 0.68, aspect), (fov - open) * zoom];
    return [(pulled(v.tall.yaw) - yaw) * zoom, lift * zoom, (fov - open) * zoom];
  }
  if (!v.near) return [0, 0, 0];
  // Celular deitado: o botão de voltar toma mais da altura, e o texto fica acima dele.
  const n = aspect > FLAT ? { ...v.near, pitch: v.near.pitch - 4, fov: Math.min(v.fov, v.near.fov * 1.2) } : v.near;
  const zoom = smooth(...PULL, Math.abs(yaw) / n.yaw) * (1 - smooth(4, 8.5, -pitch)) * (1 - smooth(10, 20, pitch - n.pitch));
  return [(pulled(n.yaw) - yaw) * zoom, (n.pitch - pitch / 2) * zoom, (n.fov - open) * zoom];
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
    if ('back' in l) return { to: l.to, name: l.name, at: base.pos, yaw: 0, pitch: 0, back: true };
    if ('aim' in l) {
      const yaw = base.yaw - l.aim[0] * RAD;
      const pitch = base.pitch + l.aim[1] * RAD;
      const flat = Math.cos(pitch) * 7;
      return { to: l.to, name: l.name, button: l.button, at: [x - Math.sin(yaw) * flat, y + Math.sin(pitch) * 7, z - Math.cos(yaw) * flat], yaw: l.aim[0], pitch: l.aim[1] };
    }
    return { to: l.to, name: l.name, button: l.button, at: l.at, ...bearing(v, aspect, l.at) };
  });
}

interface Travel {
  to: number;
  from: Pose;
  door?: Door;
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
  /** O que a aproximação soma agora ao olhar, e a velocidade disso */
  private pull: Pull = [0, 0, 0];
  private speed: Pull = [0, 0, 0];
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
    this.settle();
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
    this.travel = { to: index, from: this.pose, t: 0, done, door: link?.door };
  }

  update(dt: number, time: number): Pose {
    if (this.travel) return (this.pose = this.advance(this.travel, dt));
    this.look.update(dt);
    // Respiração: a câmera nunca fica parada de verdade.
    this.calm = Math.min(1, this.calm + dt / 2);
    const sway = this.reducedMotion ? 0 : this.calm;
    const base = framing(this.view, this.aspect);
    const { yaw, pitch } = this.look;
    // Mola sem balanço: o giro segue o mouse na hora, e a aproximação vem atrás, devagar.
    const goals = drawn(this.view, this.aspect, base.fov, yaw, pitch);
    const ease = Math.abs(goals[2]) < Math.abs(this.pull[2]) - 0.05 ? EASE_BACK : EASE;
    const slip = Math.exp(-ease * dt);
    goals.forEach((goal, i) => {
      const off = this.pull[i] - goal;
      const push = (this.speed[i] + ease * off) * dt;
      this.speed[i] = (this.speed[i] - ease * push) * slip;
      this.pull[i] = goal + (off + push) * slip;
    });
    const pose = turned(
      base,
      yaw + this.pull[0] + sway * 0.35 * Math.sin(time * 0.37),
      pitch + this.pull[1] + sway * 0.22 * Math.sin(time * 0.53 + 1),
    );
    pose.fov += this.pull[2];
    return (this.pose = pose);
  }

  private arrive(tr: Travel): void {
    this.current = tr.to;
    this.space = this.view.space;
    this.calm = 0;
    this.settle();
  }

  /** Olhar de volta ao enquadramento, sem resto de aproximação. */
  private settle(): void {
    this.look.reset(limitsOf(this.view, this.aspect));
    this.pull = [0, 0, 0];
    this.speed = [0, 0, 0];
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
    // Com `via`, a ida até a porta é uma curva puxada por aquele ponto.
    const via = half ? undefined : tr.door?.via;
    const on = (i: 0 | 1 | 2): number => lerp(a.pos[i], b.pos[i], k) + (via ? (via[i] - (a.pos[i] + b.pos[i]) / 2) * 2 * k * (1 - k) : 0);
    return {
      pos: [on(0), on(1), on(2)],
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
