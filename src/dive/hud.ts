/**
 * HUD e marcadores acessíveis. O losango é desenhado em WebGL; por cima dele
 * vai um <button> de verdade, que recebe mouse, toque, Tab e leitor de tela.
 * Caminho fora do quadro encosta na borda, com uma seta para o lado certo.
 */
import { content } from '../content';
import { ProjectCard } from './card';
import { make } from './dom';
import type { DiveScene } from './scene';
import { indexOf, views, type Vec3 } from './views';

/** Um caminho a partir do ponto atual, já na posição da sala. */
export interface Exit {
  to: string;
  at: Vec3;
  /** Giro que centraliza o marcador, em graus a partir do enquadramento */
  yaw: number;
  pitch: number;
  /** Texto próprio, sempre à vista */
  button?: string;
}

export interface HudEvents {
  travel: (to: number) => void;
  /** Foco por teclado: a câmera vira para o marcador */
  face: (yaw: number, pitch: number) => void;
}

interface Marker {
  exit: Exit;
  el: HTMLButtonElement;
  glow: number;
  /** Metade do nome, em px, para ele não sair da tela */
  half: number;
}

/** Folga até a borda da tela, em px: em cima e embaixo ficam os textos. */
const EDGE = { x: 30, top: 84, bottom: 124 };
const BOTTOM_WIDE = 80; // em tela larga os textos ficam nos cantos, e o meio está livre
const BUTTON = 52; // altura do botão, igual a .dive-marker

const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));

/** O que há à frente do ponto (fotos ou projeto), para quem usa leitor de tela. */
function seen(index: number): string {
  const { photos: list, project } = views[index];
  if (project !== undefined) return ` ${content.projects.items[project].description}`;
  if (!list) return '';
  const [a, b] = list.map((i) => content.photography.photos[i].image.alt);
  return ` À esquerda: ${a}. À direita: ${b}.`;
}

export class Hud {
  private readonly nav = make('nav', 'dive-exits');
  private readonly count = make('span', 'dive-count');
  private readonly name = make('h1', 'dive-name');
  private readonly hint = make('p', 'dive-hint');
  private readonly live = make('p', 'dive-live');
  private readonly card = new ProjectCard((open) => (this.nav.inert = open));
  private markers: Marker[] = [];
  private quiet = false;

  constructor(
    stage: HTMLElement,
    private readonly events: HudEvents,
  ) {
    this.nav.setAttribute('aria-label', 'Caminhos');
    this.live.setAttribute('role', 'status');
    this.hint.textContent = matchMedia('(pointer: coarse)').matches
      ? 'Arraste para olhar. Toque num marcador para ir.'
      : 'Mova o mouse para olhar. Clique num marcador para ir.';
    const out = make('a', 'dive-exit', 'Desconectar');
    out.href = '/';
    const place = make('div', 'dive-place');
    place.append(this.count, this.name);
    stage.append(this.nav, this.card.tools, out, place, this.hint, this.live, this.card.panel);
  }

  /** Chegou num ponto: nome, contagem e marcadores novos. */
  arrive(index: number, exits: Exit[], focus: boolean): void {
    const view = views[index];
    this.count.textContent = `${String(index + 1).padStart(2, '0')}/${String(views.length).padStart(2, '0')}`;
    this.name.textContent = view.label;
    this.card.set(view.project);
    this.nav.inert = false;
    this.nav.classList.remove('is-away');
    this.markers = exits.map((exit) => {
      const label = views[indexOf(exit.to)].label;
      const el = make('button', 'dive-marker');
      el.type = 'button';
      el.dataset.to = exit.to;
      el.setAttribute('aria-label', exit.button ?? `Ir para ${label}`);
      el.classList.toggle('is-button', exit.button !== undefined);
      el.append(make('span', 'dive-arrow'), make('span', 'dive-label', exit.button ?? label));
      el.addEventListener('click', () => this.events.travel(indexOf(exit.to)));
      el.addEventListener('focus', () => {
        if (!this.quiet && el.matches(':focus-visible')) this.events.face(exit.yaw, exit.pitch);
      });
      return { exit, el, glow: 0, half: 0 };
    });
    this.nav.replaceChildren(...this.markers.map((m) => m.el));
    for (const m of this.markers) m.half = (m.el.querySelector<HTMLElement>('.dive-label')?.offsetWidth ?? 0) / 2 + 8;
    if (focus) {
      // Mantém o teclado nos marcadores, sem virar a câmera na chegada.
      const ahead = [...this.markers].sort((a, b) => Math.abs(a.exit.yaw) - Math.abs(b.exit.yaw))[0];
      this.quiet = true;
      ahead?.el.focus();
      this.quiet = false;
    }
  }

  announce(index: number): void {
    this.live.textContent = `Você está em ${views[index].label}.${seen(index)} Caminhos: ${views[index].links.map((l) => views[indexOf(l.to)].label).join(', ')}.`;
  }

  /** Saiu do ponto: marcadores somem até a chegada. */
  leave(): void {
    this.card.set(undefined);
    this.nav.classList.add('is-away');
    this.nav.inert = true;
    this.hint.classList.add('is-gone');
  }

  /** Há uma ficha aberta? As setas rolam o texto dela. */
  get reading(): boolean {
    return this.card.isOpen;
  }

  closeCard(): void {
    this.card.hide();
  }

  /** O foco está num marcador? */
  get focused(): boolean {
    return this.nav.contains(document.activeElement);
  }

  /** Setas: passa o foco para o marcador ao lado, da esquerda para a direita. */
  step(dir: 1 | -1): void {
    const list = [...this.markers].sort((a, b) => a.exit.yaw - b.exit.yaw);
    if (!list.length) return;
    const at = list.findIndex((m) => m.el === document.activeElement);
    const next = at < 0 ? (dir > 0 ? 0 : list.length - 1) : (at + dir + list.length) % list.length;
    list[next].el.focus();
  }

  /** Põe os botões sobre os losangos e passa o destaque para o shader. */
  update(scene: DiveScene, dt: number, crossing: boolean): void {
    // Entre duas salas os losangos não têm lugar em nenhuma delas.
    if (crossing) return scene.setMarkers([]);
    const w = innerWidth;
    const h = innerHeight;
    const bottom = h - (w > 700 ? (h < 500 ? 68 : BOTTOM_WIDE) : EDGE.bottom);
    const k = 1 - Math.exp(-12 * dt);
    const spots = this.markers.map((m) => {
      const p = scene.project(m.exit.at);
      // Atrás da câmera a projeção espelha: vale só o lado.
      const px = p.front ? p.x : p.x < w / 2 ? w : 0;
      const side = px < EDGE.x ? 'left' : px > w - EDGE.x ? 'right' : p.y < EDGE.top ? 'up' : p.y > bottom ? 'down' : '';
      // Em cima e embaixo o nome fica centrado no marcador; com o celular
      // deitado, o de baixo vai à direita da seta (ver dive.css).
      const upright = side === 'up' || side === 'down';
      const beside = side === 'down' && h <= 500;
      const left = upright && !beside ? Math.max(EDGE.x, m.half) : EDGE.x;
      const right = beside ? m.half * 2 + 14 : left;
      return { m, side, x: clamp(px, left, w - right), y: clamp(p.y, EDGE.top, bottom) };
    });
    // Dois caminhos na mesma borda: empilha, para os botões não se cobrirem.
    for (const side of ['left', 'right']) {
      const pile = spots.filter((s) => s.side === side).sort((a, b) => b.y - a.y);
      pile.forEach((s, i) => {
        if (i) s.y = Math.min(s.y, pile[i - 1].y - BUTTON);
        // Nem cobrir o nome de um marcador solto, que fica acima do losango.
        const hit = spots.find((o) => (!o.side || o.side === 'down') && Math.abs(o.x - s.x) < 140 && Math.abs(o.y - 36 - s.y) < 28);
        if (hit) s.y = hit.y - 36 - BUTTON * 0.6;
      });
    }
    scene.setMarkers(
      spots.map(({ m, side, x, y }) => {
        if (m.el.dataset.edge !== side) m.el.dataset.edge = side;
        m.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
        const hot = m.el.matches(':hover, :focus-visible');
        m.glow += ((hot ? 1 : 0) - m.glow) * k;
        return { at: m.exit.at, glow: side ? -1 : m.glow };
      }),
    );
  }
}
