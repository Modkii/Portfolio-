import { openGl } from './gl';
import { Gate } from './gate';
import { Hud } from './hud';
import { FONT } from './inscription';
import { LookControl } from './look';
import { firstTier, Governor, tiersFor } from './quality';
import { bearing, exitsOf, Rig } from './rig';
import { DiveScene } from './scene';
import { Sound } from './sound';
import { veil } from '../veil';
import { views } from './views';

/*
 * Deep dive: o Salão, a Fotografia e a ala de Projetos, com marcadores, viagem e HUD.
 * O mouse ou o dedo olham em volta (look.ts); clicar num marcador viaja até o
 * vizinho (rig.ts). Teclado: Tab ou setas escolhem, Enter viaja, Esc volta (ou fecha a ficha).
 * Parâmetros: ?debug (medidas, e teclas 1 a 9 vão direto), ?pv=1..15, ?q=0..3
 * (qualidade fixa, de alto a mínimo), ?cru (sem o acabamento de post.ts).
 */
const params = new URLSearchParams(location.search);
const stage = document.querySelector<HTMLElement>('#stage');
const canvas = document.querySelector<HTMLCanvasElement>('#dive');
const gl = canvas && openGl(canvas);
if (!stage || !canvas || !gl) throw new Error('#stage ou #dive não encontrado em deep-dive.html');

// Antes de tudo: a música carrega enquanto a sala é montada.
const sound = new Sound();

// A escrita é desenhada com a fonte do site: espera por ela, mas não para sempre.
await Promise.race([document.fonts.load(FONT, 'AÇ'), new Promise((done) => setTimeout(done, 3000))]);

const phone = matchMedia('(pointer: coarse)').matches;
const t0 = performance.now();
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const tiers = tiersFor(phone);
const fixed = tiers[Number(params.get('q') ?? NaN)] ? Number(params.get('q')) : null;
const governor = new Governor(fixed ?? firstTier(gl, phone), phone ? 29 : 50, (tier) => dive.setTier(tiers[tier]));
const dive = new DiveScene(canvas, {
  tier: tiers[governor.tier],
  reducedMotion,
  glow: params.has('cru') ? 0 : undefined,
});
const start = Math.min(Math.max(Math.trunc(Number(params.get('pv')) || 1), 1), views.length) - 1;
dive.show(views[start].space);
const buildMs = performance.now() - t0;
const look = new LookControl(stage, () => dive.degPerPx);
const rig = new Rig(start, look, reducedMotion);
const hud = new Hud(stage, {
  travel,
  face: (yaw, pitch) => look.face(yaw, pitch),
  faceAt: (at) => {
    const { yaw, pitch } = bearing(rig.view, rig.aspect, at);
    look.face(yaw, pitch);
  },
  sound: (on) => sound.set(on),
  volume: (v) => sound.volume(v),
  exit: (href) => {
    // No meio de uma viagem, ou sem movimento, é só um link.
    if (reducedMotion || rig.moving) return false;
    hud.closeCard();
    gate.close(href);
    return true;
  },
});
const gate = new Gate(stage, dive, sound);
/** Pontos por onde passou, para o Esc voltar */
const trail: number[] = [];

function travel(to: number, back = false): void {
  if (rig.moving || gate.busy || to === rig.current) return;
  const from = rig.current;
  const keyboard = hud.focused && document.activeElement?.matches(':focus-visible') === true;
  hud.leave();
  rig.goTo(to, () => {
    if (!back) trail.push(from);
    hud.arrive(to, exitsOf(rig.view, rig.aspect), keyboard);
    hud.announce(to);
    foresee();
  });
  sound.move(rig.lasts);
}

/** As fotos e o carro começam a baixar quando a porta deles está à frente. */
function foresee(): void {
  if (rig.view.links.some((l) => l.to === 'foto-1')) dive.loadPhotos();
  if (rig.view.space === 'proj') dive.loadCar();
}

function resize(): void {
  // Celular girado: o ponto pode ter outro lugar, e os marcadores vão junto.
  if (rig.fit(dive.resize())) hud.arrive(rig.current, exitsOf(rig.view, rig.aspect), false);
}
rig.fit(dive.resize());
hud.arrive(start, exitsOf(rig.view, rig.aspect), false);
addEventListener('resize', resize);
foresee();
if (veil.up) gate.open();

addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.altKey || e.metaKey || rig.moving || gate.busy) return;
  if (hud.reading) {
    if (e.key === 'Escape') hud.closeCard();
    return;
  }
  if (e.key === 'ArrowRight' || e.key === 'ArrowDown') hud.step(1);
  else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') hud.step(-1);
  else if (e.key === 'Escape') {
    const back = trail.pop();
    if (back !== undefined) travel(back, true);
  } else if (params.has('debug') && Number(e.key) >= 1 && Number(e.key) <= views.length) travel(Number(e.key) - 1);
  else return;
  e.preventDefault();
});

let debug: HTMLPreElement | null = null;
if (params.has('debug')) {
  debug = document.createElement('pre');
  debug.className = 'dive-debug';
  document.body.append(debug);
}

let raf = 0;
let frames = 0;
let since = performance.now();
let last = since;
let fade = 1;
function frame(now: number): void {
  raf = requestAnimationFrame(frame);
  const dt = Math.min(Math.max(now - last, 0) / 1000, 0.1);
  if (fixed === null) governor.tick(now - last, !rig.moving && !gate.busy);
  last = now;
  const pose = rig.update(dt, now / 1000);
  dive.show(rig.space);
  dive.setPose(pose);
  gate.update(dt);
  hud.update(dive, dt, rig.crossing || gate.busy);
  if (rig.fade !== fade) canvas!.style.opacity = String((fade = rig.fade));
  dive.render(now / 1000, Math.max(rig.warp, gate.warp), dt);
  frames++;
  if (debug && now - since > 500) {
    const fps = (frames * 1000) / (now - since);
    debug.textContent = [
      `${fps.toFixed(0)} fps`,
      `qualidade ${governor.tier}: ${tiers[governor.tier].name}${fixed === null ? '' : ' (fixa)'}`,
      `${dive.drawn.toLocaleString('pt-BR')} de ${dive.total.toLocaleString('pt-BR')} barrinhas`,
      `${dive.renderer.info.render.calls} draw calls`,
      `montagem ${buildMs.toFixed(0)} ms`,
      `ponto ${rig.current + 1}: ${rig.view.label} | yaw ${look.yaw.toFixed(1)} pitch ${look.pitch.toFixed(1)}`,
    ].join('\n');
    frames = 0;
    since = now;
  }
}

function sync(): void {
  cancelAnimationFrame(raf);
  if (!document.hidden) {
    frames = 0;
    governor.reset();
    last = since = performance.now();
    raf = requestAnimationFrame(frame);
  }
}
document.addEventListener('visibilitychange', sync);
sync();
