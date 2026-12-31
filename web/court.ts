// A top-down court for live games. One SVG is kept between screen redraws and animated frame by frame.
import { choreograph, order, startAfter, type At, type Ball, type Beat, type CourtTeam, type Start } from './play.ts';
import type { Event } from '../src/engine/types.ts';
export type { CourtTeam } from './play.ts';

const NS = 'http://www.w3.org/2000/svg';
const el = (tag: string, attrs: Record<string, string | number> = {}) => {
  const node = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
  return node;
};
const initials = (name: string) => name.split(/\s+/).map(w => w[0]).slice(0, 2).join('');
const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
const halfLines = (x: number, d: 1|-1) => `<rect x="${d > 0 ? 0 : 75}" y="17" width="19" height="16"/><circle cx="${x + d * 19}" cy="25" r="6"/><path d="M${x} 3H${x + d * 14}A23.75 23.75 0 0 ${d > 0 ? 1 : 0} ${x + d * 14} 47H${x}"/><circle cx="${x + d * 5.25}" cy="25" r="0.9"/>`;

let figure: HTMLElement | undefined, svg: SVGSVGElement, layer: SVGGElement, ball: SVGCircleElement, screenBar: SVGLineElement, ring: SVGCircleElement, tag: SVGTextElement;
const dots = new Map<string, SVGGElement>();
let pos: Record<string, At> = {}, ballAt: At = [47, 25], holder: Ball = [47, 25];
let start: Start = 'tip', frame = 0, running = false, done: (() => void) | undefined;
export let speed = 1;
export const setSpeed = (v: number) => { speed = v; };
export const animating = () => running;

function build() {
  figure = document.createElement('figure');
  figure.className = 'court';
  figure.innerHTML = `<svg viewBox="0 0 94 50" role="img" aria-label="Court"><rect class="floor" width="94" height="50"/><g class="lines"><rect x="0.3" y="0.3" width="93.4" height="49.4"/><path d="M47 0V50"/><circle cx="47" cy="25" r="6"/>${halfLines(0, 1)}${halfLines(94, -1)}</g></svg><figcaption></figcaption>`;
  svg = figure.querySelector('svg')!;
  ring = el('circle', { class: 'made', r: 3, opacity: 0 }) as SVGCircleElement;
  screenBar = el('line', { class: 'screen', opacity: 0 }) as SVGLineElement;
  layer = el('g') as SVGGElement;
  ball = el('circle', { class: 'ball-dot', r: 1.2 }) as SVGCircleElement;
  tag = el('text', { class: 'tag', x: 47, y: 4.6 }) as SVGTextElement;
  svg.append(ring, screenBar, layer, ball, tag);
}

/** Forgets the last game. */
export function resetCourt() {
  cancelAnimationFrame(frame); running = false; done = undefined;
  figure = undefined; dots.clear(); pos = {}; ballAt = [47, 25]; holder = [47, 25]; start = 'tip';
}

/** Two teams in nearly the same colour cannot be told apart, so the visitors change into white. */
const clash = (a: string, b: string) => [1, 3, 5].reduce((t, i) => t + Math.abs(parseInt(a.slice(i, i + 2), 16) - parseInt(b.slice(i, i + 2), 16)), 0) < 140;

/** Puts a dot on the floor for each of the ten; substitutes come in from the sideline. */
function line_up(teams: [CourtTeam, CourtTeam]) {
  const here = new Set<string>();
  teams.forEach((t, side) => order(t).forEach((p, i) => {
    here.add(p.id);
    if (dots.has(p.id)) return;
    const white = side === 1 && clash(teams[0].color, t.color), g = el('g', { class: white ? 'dot white' : 'dot' }) as SVGGElement;
    g.append(el('circle', { r: 2.5, fill: white ? '#eceae4' : t.color }), Object.assign(el('text', { y: 0.9 }), { textContent: initials(p.name) }),
      Object.assign(el('text', { class: 'who', y: 5.4 }), { textContent: p.name.split(/\s+/).pop()! }));
    layer.append(g); dots.set(p.id, g);
    pos[p.id] ??= Object.keys(pos).length >= 10 ? [47, 48] : [side ? 52 + i * 5 : 42 - i * 5, side ? 30 : 20];
  }));
  for (const [id, g] of dots) if (!here.has(id)) { g.remove(); dots.delete(id); delete pos[id]; if (holder === id) holder = ballAt; }
}

function draw(at: Record<string, At>, b: At, lift = 0) {
  for (const [id, g] of dots) if (at[id]) {
    g.setAttribute('transform', `translate(${at[id][0].toFixed(2)},${at[id][1].toFixed(2)})`);
    g.classList.toggle('lit', holder === id);
  }
  ball.setAttribute('cx', b[0].toFixed(2)); ball.setAttribute('cy', (b[1] - lift).toFixed(2)); ball.setAttribute('r', (1.2 + lift * 0.09).toFixed(2));
}
const beside = ([x, y]: At): At => [x + 2, y - 1.7];
const where = (b: Ball, at: Record<string, At>): At => (typeof b === 'string' ? beside(at[b] ?? [47, 25]) : b);

/** Shows the court in `slot` without moving anyone. */
export function showCourt(slot: Element, teams: [CourtTeam, CourtTeam], caption: string) {
  if (!figure) build();
  if (!running) { line_up(teams); draw(pos, where(holder, pos)); }
  figure!.querySelector('figcaption')!.textContent = caption;
  slot.append(figure!);
}

/** Runs the beats one after another, then calls `next`. */
function run(beats: Beat[], next?: () => void) {
  cancelAnimationFrame(frame);
  done = next; running = true;
  let i = 0, began = 0, from = { ...pos }, ballFrom = ballAt;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const apply = (beat: Beat) => {
    holder = beat.ball;
    tag.textContent = beat.tag ?? '';
    if (beat.flash) { ring.setAttribute('cx', String(beat.flash[0])); ring.setAttribute('cy', String(beat.flash[1])); }
    ring.setAttribute('opacity', beat.flash ? '1' : '0');
  };
  const tick = (time: number) => {
    const beat = beats[i];
    if (!beat) { running = false; const then = done; done = undefined; then?.(); return; }
    if (!began) { began = time; apply(beat); }
    const t = still ? 1 : Math.min(1, (time - began) * speed / beat.ms), e = ease(t);
    const at: Record<string, At> = {};
    for (const [id, to] of Object.entries(beat.to)) { const a = from[id] ?? to; at[id] = [a[0] + (to[0] - a[0]) * e, a[1] + (to[1] - a[1]) * e]; }
    const target = where(beat.ball, at);
    let b: At = [ballFrom[0] + (target[0] - ballFrom[0]) * e, ballFrom[1] + (target[1] - ballFrom[1]) * e];
    // A dribbled ball bounces beside its man as he moves.
    if (beat.dribble && typeof beat.ball === 'string') { const h = Math.abs(Math.sin((time - began) * speed / 95)); b = [b[0] + h * 0.9 - 0.4, b[1] + h * 1.8 - 0.7]; }
    draw(at, b, beat.arc ? Math.sin(Math.PI * t) * 6 : 0);
    const man = beat.screen ? at[beat.screen] : undefined;
    screenBar.setAttribute('opacity', man ? '1' : '0');
    if (man) for (const [k, v] of Object.entries({ x1: man[0] - 3, y1: man[1] - 2.6, x2: man[0] - 3, y2: man[1] + 2.6 })) screenBar.setAttribute(k, v.toFixed(2));
    ballAt = b;
    if (t >= 1 && (!still || time - began > 250 / speed)) { pos = { ...pos, ...at }; from = { ...pos }; ballFrom = b; began = 0; i++; }
    frame = requestAnimationFrame(tick);
  };
  frame = requestAnimationFrame(tick);
}

export interface Step { teams: [CourtTeam, CourtTeam]; plays: Event[]; half: 1|2 }

function scene({ teams, plays, half }: Step): Beat[] {
  const act = (plays.find(e => e.act && e.act.k !== 'reb') ?? plays.find(e => e.act))?.act;
  const off: 0|1 = act?.off ?? 0;
  // An offensive rebound keeps the ball in the half court.
  const carried = typeof holder === 'string' && teams[off].five.some(p => p.id === holder);
  const from: Start = start === 'rebound' && carried && pos[holder as string] && Math.abs(pos[holder as string][0] - ((off === 0) === (half === 2) ? 5 : 89)) < 30 ? 'side' : start;
  return choreograph({ teams, plays, off, start: from, left: (off === 0) === (half === 2), pos, ball: ballAt });
}

/** Animates one step of the match. */
export function playCourt(step: Step, next?: () => void) {
  if (!figure) build();
  // Anything still moving is finished at once, so nothing is left half way.
  if (running) finishCourt();
  line_up(step.teams);
  const beats = scene(step);
  start = startAfter(step.plays) ?? start;
  run(beats, next);
}

/** Jumps to the end of the current movement. */
export function finishCourt() {
  cancelAnimationFrame(frame); running = false; done = undefined;
  if (figure) { tag.textContent = ''; screenBar.setAttribute('opacity', '0'); ring.setAttribute('opacity', '0'); }
}

/** After skipping ahead, stands everyone where the last play ended. */
export function skipCourt(step: Step) {
  if (!figure) build();
  finishCourt();
  line_up(step.teams);
  const beats = scene(step), last = beats.at(-1);
  start = startAfter(step.plays) ?? start;
  if (last) { pos = { ...pos, ...last.to }; holder = last.ball; ballAt = where(holder, pos); }
  draw(pos, ballAt);
}
