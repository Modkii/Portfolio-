/**
 * HUD e marcadores acessíveis. O losango é desenhado em WebGL; por cima dele
 * vai um <button> de verdade, que recebe mouse, toque, Tab e leitor de tela.
 * Caminho fora do quadro encosta na borda, com uma seta para o lado certo.
 */
import { content } from '../content';
import { isPlain } from '../crossing';
import { anchor, ProjectCard } from './card';
import { make } from './dom';
import type { DiveScene } from './scene';
import { contactSpots } from './room';
import { stoneLinks, type StoneLink } from './stones';
import { entryName, entryRole } from './texts';
import { indexOf, views, type Vec3 } from './views';
import { soundControl, type SoundEvents } from './volume';

/** Um caminho a partir do ponto atual, já na posição da sala. */
export interface Exit {
  to: string;
  at: Vec3;
  /** Giro que centraliza o marcador, em graus a partir do enquadramento */
  yaw: number;
  pitch: number;
  /** Caminho de volta: preso à tela, embaixo, no meio, para onde quer que se olhe */
  back?: boolean;
  /** Nome no marcador, quando não é o do ponto */
  name?: string;
  /** Texto próprio, sempre à vista */
  button?: string;
}

export interface HudEvents extends SoundEvents {
  travel: (to: number) => void;
  /** Foco por teclado: a câmera vira para o marcador */
  face: (yaw: number, pitch: number) => void;
  /** O mesmo, para um lugar qualquer da sala */
  faceAt: (at: Vec3) => void;
  /** Desconectar: falso deixa o link seguir sozinho */
  exit: (href: string) => boolean;
}

interface Marker {
  exit: Exit;
  el: HTMLButtonElement;
  glow: number;
  /** Metade do nome, em px, para ele não sair da tela */
  half: number;
}

/** px por metro do <a> deitado na pedra */
const PPM = 80;

/** Folga até a borda da tela, em px: em cima e embaixo ficam os textos. */
const EDGE = { x: 30, top: 84, bottom: 124 };
const BOTTOM_WIDE = 80; // em tela larga os textos ficam nos cantos, e o meio está livre
const BUTTON = 52; // altura do botão, igual a .dive-marker

const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));

/** O que há à frente do ponto, para quem usa leitor de tela. */
function seen(index: number): string {
  const { photos: list, project, id } = views[index];
  if (id === 'entrada') return ` ${entryName}, ${entryRole}.`;
  if (id === 'sobre') return ` ${[content.about.lead, ...content.about.blocks].join(' ')}`;
  if (id === 'contato') return ` ${content.contact.lead}`;
  if (project !== undefined) return ` ${content.projects.items[project].description}`;
  if (!list) return '';
  const [a, b] = list.map((i) => content.photography.photos[i].image.alt);
  return ` À esquerda: ${a}. À direita: ${b}.`;
}

export class Hud {
  private readonly nav = make('nav', 'dive-exits');
  private readonly name = make('h1', 'dive-name');
  private readonly hint = make('p', 'dive-hint');
  private readonly live = make('p', 'dive-live');
  /** Aviso curto, à vista: o que foi copiado */
  private readonly toast = make('p', 'dive-toast');
  private toastTimer = 0;
  private readonly card = new ProjectCard((open) => (this.nav.inert = open));
  private markers: Marker[] = [];
  /** Links gravados na pedra do projeto */
  private links: { spot: StoneLink; el: HTMLAnchorElement }[] = [];
  private quiet = false;

  constructor(
    stage: HTMLElement,
    private readonly events: HudEvents,
  ) {
    this.nav.setAttribute('aria-label', 'Caminhos e links');
    this.live.setAttribute('role', 'status');
    this.toast.setAttribute('role', 'status');
    this.hint.textContent = matchMedia('(pointer: coarse)').matches
      ? 'Arraste para olhar. Toque num marcador para ir.'
      : 'Mova o mouse para olhar. Clique num marcador para ir.';
    const out = make('a', 'dive-exit', 'Desconectar');
    out.href = '/';
    out.addEventListener('click', (e) => {
      if (isPlain(e) && events.exit(out.href)) e.preventDefault();
    });
    const corner = make('div', 'dive-corner');
    corner.append(soundControl(events), out);
    const place = make('div', 'dive-place');
    place.append(this.name);
    stage.append(this.nav, this.card.tools, corner, place, this.hint, this.live, this.toast, this.card.panel);
  }

  /** Chegou num ponto: nome e marcadores novos. */
  arrive(index: number, exits: Exit[], focus: boolean): void {
    const view = views[index];
    this.name.textContent = view.label;
    this.card.set(view.project);
    this.nav.inert = false;
    this.nav.classList.remove('is-away');
    this.markers = exits.map((exit) => {
      const label = exit.name ?? views[indexOf(exit.to)].label;
      const el = make('button', 'dive-marker');
      el.type = 'button';
      el.dataset.to = exit.to;
      el.setAttribute('aria-label', exit.button ?? `${exit.back ? 'Voltar para' : 'Ir para'} ${label}`);
      el.classList.toggle('is-button', exit.button !== undefined);
      el.append(make('span', 'dive-arrow'), make('span', 'dive-label', exit.button ?? label));
      el.addEventListener('click', () => this.events.travel(indexOf(exit.to)));
      el.addEventListener('focus', () => {
        if (!exit.back && !this.quiet && el.matches(':focus-visible')) this.events.face(exit.yaw, exit.pitch);
      });
      return { exit, el, glow: 0, half: 0 };
    });
    const spots = view.project !== undefined ? stoneLinks(view.project) : view.id === 'contato' ? contactSpots() : [];
    const of = view.project !== undefined ? content.projects.items[view.project].title : '';
    this.links = spots.map((spot) => this.engrave(spot, of));
    this.nav.replaceChildren(...this.links.map((l) => l.el), ...this.markers.map((m) => m.el));
    for (const m of this.markers) m.half = (m.el.querySelector<HTMLElement>('.dive-label')?.offsetWidth ?? 0) / 2 + 8;
    if (focus) {
      // Mantém o teclado nos marcadores, sem virar a câmera na chegada.
      const ahead = [...this.markers].sort((a, b) => Math.abs(a.exit.yaw) - Math.abs(b.exit.yaw))[0];
      this.quiet = true;
      ahead?.el.focus();
      this.quiet = false;
    }
  }

  /** O texto já está na pedra, em barrinhas: o <a> por cima só recebe o clique e o foco. */
  private engrave(spot: StoneLink, of: string): { spot: StoneLink; el: HTMLAnchorElement } {
    const el = anchor(spot.link, 'dive-stone-link', of);
    el.textContent = '';
    // Links lado a lado têm lugar livre acima e abaixo; os do Contato, empilhados, não.
    el.classList.toggle('is-roomy', of !== '');
    el.draggable = false;
    el.style.width = `${spot.w * PPM}px`;
    el.style.height = `${spot.h * PPM}px`;
    el.addEventListener('focus', () => {
      const [x, y, z] = spot.corner;
      if (el.matches(':focus-visible')) this.events.faceAt([x + (spot.along[0] * spot.w) / 2, y, z + (spot.along[1] * spot.w) / 2]);
    });
    const { href, label } = spot.link;
    // Sem aplicativo de e-mail ou de telefone o link não abre nada: o clique também copia.
    if (/^(mailto|tel):/.test(href)) el.addEventListener('click', () => void this.copy(label, href.startsWith('tel') ? 'Telefone copiado' : 'E-mail copiado'));
    return { spot, el };
  }

  private async copy(text: string, notice: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      return; // sem permissão: o link em si continua valendo
    }
    this.toast.textContent = notice;
    this.toast.classList.add('is-on');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.toast.classList.remove('is-on'), 2600);
  }

  announce(index: number): void {
    this.live.textContent = `Você está em ${views[index].label}.${seen(index)} Caminhos: ${views[index].links.map((l) => l.name ?? views[indexOf(l.to)].label).join(', ')}.`;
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
    for (const { spot, el } of this.links) {
      const flat = scene.onWall(spot.corner, spot.along, spot.w, PPM);
      el.style.visibility = flat ? '' : 'hidden';
      if (flat) el.style.transform = flat;
    }
    const w = innerWidth;
    const h = innerHeight;
    const bottom = h - (w > 700 ? (h < 500 ? 68 : BOTTOM_WIDE) : EDGE.bottom);
    // Celular em pé: o texto toma a largura toda, e os caminhos dos lados descem para baixo dele.
    const narrow = w <= 700 && h > 500;
    const k = 1 - Math.exp(-12 * dt);
    const home = this.markers.find((m) => m.exit.back);
    const spots = this.markers.map((m) => {
      if (m === home) return { m, side: 'down', x: w / 2, y: bottom };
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
      const y = clamp(p.y, EDGE.top, bottom);
      // Aos poucos, conforme o marcador se afasta da borda, para não pular.
      const out = !narrow || upright || !side ? 0 : p.front ? clamp((EDGE.x - Math.min(px, w - px)) / 90, 0, 1) : 1;
      return { m, side, x: clamp(px, left, w - right), y: y + (bottom + 10 - y) * out };
    });
    // Na borda, em tela estreita, o nome pode alcançar o do caminho de volta: fica acima dele.
    for (const s of spots) {
      if (home && (s.side === 'left' || s.side === 'right') && 38 + s.m.half * 2 > w / 2 - home.half) s.y = Math.min(s.y, bottom - 74);
    }
    // Embaixo ninguém cobre o caminho de volta nem o vizinho: quem chega depois sobe uma fileira ou vai para o lado.
    const flat = h <= 500;
    const row = flat ? 40 : 74;
    const reach = (s: { m: Marker; x: number }): [number, number] => (flat ? [s.x - 14, s.x + 14 + s.m.half * 2] : [s.x - s.m.half, s.x + s.m.half]);
    const low = spots.filter((s) => s.side === 'down' || (!s.side && s.y > bottom - row)).sort((a, b) => Number(b.m === home) - Number(a.m === home) || b.y - a.y);
    low.forEach((s, i) => {
      for (const o of low.slice(0, i)) {
        const [a, b] = [reach(s), reach(o)];
        if (Math.abs(s.y - o.y) >= row || a[0] > b[1] || b[0] > a[1]) continue;
        s.side = 'down';
        // Em pé, uma fileira acima é onde fica o texto: vai para o lado, se couber.
        const gap = Math.max(BUTTON, s.m.half + o.m.half + 12);
        const to = o.x + (s.x < o.x ? -gap : gap);
        if (narrow && to - s.m.half > 6 && to + s.m.half < w - 6) {
          s.x = to;
          s.y = o.y;
        } else s.y = o.y - row;
      }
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
