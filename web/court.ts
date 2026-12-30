// A top-down court for live games. It draws the last play: where the ten stood, who shot and where the ball went.
import type { Event } from '../src/engine/types.ts';

export interface CourtPlayer { id: string; name: string; pos: string }
export interface CourtTeam { color: string; five: CourtPlayer[] }
type At = [number, number];

const POS = ['PG', 'SG', 'SF', 'PF', 'C'];
/** Where each position stands in the half court, measured out from the basket being attacked. */
const SPOTS: At[] = [[-26, 0], [-19, -16], [-3, 20], [-11, 11], [-6, -8]];
const RIM: At = [88.75, 25];
/** Where the dots were last time, so they run from there. */
let before = new Map<string, At>();
export const resetCourt = () => { before = new Map(); };

const hash = (text: string) => { let h = 0; for (const c of text) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };
const css = ([x, y]: At) => `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
const initials = (name: string) => name.split(/\s+/).map(w => w[0]).slice(0, 2).join('');

function shotSpot(spot: string, seed: number): At {
  const side = seed % 2 ? 1 : -1, t = (seed % 97) / 97;
  if (spot === 'three') { const a = (t - 0.5) * 2.5; return [RIM[0] - 23.5 * Math.cos(a), RIM[1] + 22 * Math.sin(a)]; }
  if (spot === 'mid') return [RIM[0] - 11 - t * 4, RIM[1] + side * (8 + t * 5)];
  if (spot === 'post') return [RIM[0] - 4 - t * 3, RIM[1] + side * (7 + t * 2)];
  return [RIM[0] - 2.5, RIM[1] + side * 2];
}

/** `plays` are the events of the latest step, oldest first. The home side attacks right until half time. */
export function court(teams: [CourtTeam, CourtTeam], plays: Event[], half: 1|2, line: string): string {
  const main = plays.find(e => e.act && e.act.k !== 'reb') ?? plays.find(e => e.act), act = main?.act;
  const off: 0|1 = act?.off ?? 0, seed = hash(`${main?.period}:${main?.clock}:${main?.text}`);
  const left = (off === 0) === (half === 2);
  const flip = ([x, y]: At): At => (left ? [94 - x, y] : [x, y]);
  const order = (t: CourtTeam) => [...t.five].sort((a, b) => POS.indexOf(a.pos) - POS.indexOf(b.pos));
  const spot = new Map<string, At>();
  const attackers = order(teams[off]), defenders = order(teams[1 - off]);
  attackers.forEach((p, i) => {
    const [dx, dy] = SPOTS[i], j = hash(p.id + seed);
    spot.set(p.id, [RIM[0] + dx + (j % 7) - 3, Math.max(3, Math.min(47, RIM[1] + dy + (j % 5) - 2))]);
  });
  const shooter = act?.p && spot.has(act.p) ? act.p : undefined;
  let target: At | undefined;
  if (act && shooter && (act.k === 'score' || act.k === 'miss' || act.k === 'block')) target = shotSpot(act.spot!, seed);
  if (act?.k === 'ft' && shooter) target = [RIM[0] - 19, RIM[1]];
  if (target) spot.set(shooter!, target);
  defenders.forEach((p, i) => {
    const mark = attackers[i] && spot.get(attackers[i].id);
    if (mark) spot.set(p.id, [mark[0] + (RIM[0] - mark[0]) * 0.28, mark[1] + (RIM[1] - mark[1]) * 0.28]);
  });
  // Whoever blocked or stole it is right on his man.
  if (act?.o && act.k === 'block' && target) spot.set(act.o, [target[0] + 2.5, target[1] + 1]);
  const rebound = plays.find(e => e.act?.k === 'reb')?.act;
  if (rebound?.p && spot.has(rebound.p)) spot.set(rebound.p, [RIM[0] - 5, RIM[1] + (seed % 2 ? 4 : -4)]);

  // Nobody stands on top of anybody: push close dots apart so all ten can be read.
  const all = [...spot.values()];
  for (let pass = 0; pass < 12; pass++) for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
    const a = all[i], b = all[j], dx = b[0] - a[0] || 0.1, dy = b[1] - a[1] || (i % 2 ? 0.1 : -0.1), d = Math.hypot(dx, dy);
    if (d >= 6) continue;
    const move = (6 - d) / 2 / d;
    spot.set([...spot.keys()][i], all[i] = [a[0] - dx * move, Math.max(3, Math.min(47, a[1] - dy * move))]);
    spot.set([...spot.keys()][j], all[j] = [b[0] + dx * move, Math.max(3, Math.min(47, b[1] + dy * move))]);
  }
  const from = before;
  before = new Map([...spot].map(([id, at]) => [id, flip(at)]));
  const everyone = teams.flatMap(t => t.five.map(p => ({ t, p }))).sort((a, b) => Number(a.p.id === act?.p) - Number(b.p.id === act?.p));
  const dots = everyone.map(({ t, p }) => {
    const to = before.get(p.id);
    if (!to) return '';
    const lit = p.id === act?.p || p.id === act?.o || p.id === rebound?.p;
    return `<g class="dot${lit ? ' lit' : ''}" style="--a:${css(from.get(p.id) ?? to)};--b:${css(to)}"><circle r="2.7" fill="${t.color}"/><text y="1">${initials(p.name)}</text>${p.id === act?.p ? `<text class="who" y="${to[1] > 42 ? -3.8 : 5.8}">${p.name.split(/\s+/).pop()}</text>` : ''}</g>`;
  }).join('');

  // The ball: from the passer, to the man who finishes, to where it ends up.
  const passer = act?.k === 'score' && act.o ? act.o : attackers[0]?.id;
  const holder = shooter ?? attackers[0]?.id, hoop = flip(RIM);
  const start = before.get(passer ?? ''), mid = before.get(holder ?? '');
  let end = mid;
  if (act?.k === 'score' || act?.k === 'ft') end = hoop;
  else if (act?.k === 'miss') end = rebound?.p ? before.get(rebound.p) : [hoop[0] + (left ? 4 : -4), hoop[1] + 5];
  else if ((act?.k === 'block' || act?.k === 'steal') && act.o) end = before.get(act.o);
  const held = ([x, y]: At): At => (x === hoop[0] && y === hoop[1] ? [x, y] : [x + 2.3, y - 2]);
  const ball = main && start && mid && end ? `<circle class="ball-dot" r="1.2" style="--a:${css(held(start))};--b:${css(held(mid))};--c:${css(held(end))}"/>` : '';
  const flash = act?.k === 'score' ? `<circle class="made" cx="${hoop[0]}" cy="${hoop[1]}" r="3" stroke="${teams[off].color}"/>` : '';

  const halfLines = (x: number, d: 1|-1) => `<rect x="${d > 0 ? 0 : 75}" y="17" width="19" height="16"/><circle cx="${x + d * 19}" cy="25" r="6"/><path d="M${x} 3H${x + d * 14}A23.75 23.75 0 0 ${d > 0 ? 1 : 0} ${x + d * 14} 47H${x}"/><circle cx="${x + d * 5.25}" cy="25" r="0.9"/>`;
  return `<figure class="court"><svg viewBox="0 0 94 50" role="img" aria-label="${line.replace(/"/g, '')}"><rect class="floor" width="94" height="50"/><g class="lines"><rect x="0.3" y="0.3" width="93.4" height="49.4"/><path d="M47 0V50"/><circle cx="47" cy="25" r="6"/>${halfLines(0, 1)}${halfLines(94, -1)}</g>${flash}${dots}${ball}</svg><figcaption>${line}</figcaption></figure>`;
}
