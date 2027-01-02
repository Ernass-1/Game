// Turns one step of a match into movement: where all ten go, who has the ball and what happens to it.
// It only illustrates what the engine decided; nothing here changes a result.
import type { Event, Tactics } from '../src/engine/types.ts';

export interface CourtPlayer { id: string; name: string; pos: string }
export interface CourtTeam { color: string; five: CourtPlayer[]; tactics: Tactics }
export type At = [number, number];
/** A player holding the ball, or a loose point on the floor or in the air. */
export type Ball = string | At;
export interface Beat {
  /** Seconds at normal speed. */ ms: number;
  to: Record<string, At>; ball: Ball;
  /** The ball travels high, as a shot or a long pass does. */ arc?: boolean; dribble?: boolean;
  tag?: string; screen?: string; flash?: At;
}
/** How a possession starts, taken from what ended the one before. */
export type Start = 'tip'|'inbound'|'rebound'|'steal'|'side';

const W = 94, H = 50, RIM: At = [88.75, 25];
const POS = ['PG', 'SG', 'SF', 'PF', 'C'];
export const order = (t: CourtTeam) => [...t.five].sort((a, b) => POS.indexOf(a.pos) - POS.indexOf(b.pos));

const hash = (text: string) => { let h = 7; for (const c of text) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };
const clampAt = ([x, y]: At): At => [Math.max(1.5, Math.min(W - 1.5, x)), Math.max(2.5, Math.min(H - 2.5, y))];
const between = (a: At, b: At, f: number): At => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];

/** Half court spots for PG, SG, SF, PF and C, attacking to the right. */
const SETS: Record<string, At[]> = {
  motion: [[62, 25], [72, 7], [72, 43], [80, 14], [80, 34]],
  pnr: [[63, 31], [86, 4], [73, 44], [86, 46], [68, 22]],
  post: [[64, 14], [73, 6], [68, 40], [79, 43], [83, 33]],
  iso: [[61, 13], [84, 4], [73, 8], [86, 46], [82, 14]],
  offball: [[62, 25], [85, 5], [85, 45], [74, 19], [77, 32]],
  horns: [[61, 25], [85, 4], [85, 46], [70, 16], [70, 34]],
  fiveout: [[61, 25], [72, 7], [72, 43], [87, 4], [87, 46]],
  spain: [[62, 25], [85, 5], [85, 45], [74, 21], [68, 31]],
};
const ZONE: At[] = [[71, 18], [71, 32], [82, 9], [82, 41], [84, 25]];

export function shotSpot(spot: string, seed: number): At {
  const side = seed % 2 ? 1 : -1, t = (seed % 97) / 97;
  if (spot === 'three') { const a = (t - 0.5) * 2.5; return [RIM[0] - 23.5 * Math.cos(a), RIM[1] + 22 * Math.sin(a)]; }
  if (spot === 'mid') return [RIM[0] - 11 - t * 4, RIM[1] + side * (8 + t * 5)];
  if (spot === 'post') return [RIM[0] - 4 - t * 3, RIM[1] + side * (7 + t * 2)];
  return [RIM[0] - 3, RIM[1] + side * 2];
}

/** Keeps dots from hiding each other. */
function spread(to: Record<string, At>) {
  const ids = Object.keys(to);
  for (let pass = 0; pass < 8; pass++) for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
    const a = to[ids[i]], b = to[ids[j]], dx = b[0] - a[0] || 0.1, dy = b[1] - a[1] || (i % 2 ? 0.1 : -0.1), d = Math.hypot(dx, dy);
    if (d >= 4.6) continue;
    const move = (4.6 - d) / 2 / d;
    to[ids[i]] = clampAt([a[0] - dx * move, a[1] - dy * move]);
    to[ids[j]] = clampAt([b[0] + dx * move, b[1] + dy * move]);
  }
}

export interface Scene {
  teams: [CourtTeam, CourtTeam];
  /** The events of this step, oldest first. */ plays: Event[];
  /** The side with the ball, how it got it, and whether it attacks to the left. */ off: 0|1; start: Start; left: boolean;
  /** Where everyone and the ball are now, in court coordinates. */ pos: Record<string, At>; ball: At;
}

export function choreograph(scene: Scene): Beat[] {
  const { teams, plays, off, start, left } = scene;
  const main = plays.find(e => e.act && e.act.k !== 'reb' && e.act.k !== 'ft') ?? plays.find(e => e.act);
  const act = main?.act, seed = hash(`${main?.period}:${main?.clock}:${main?.text}`);
  const flip = ([x, y]: At): At => (left ? [W - x, y] : [x, y]);
  const atk = order(teams[off]), def = order(teams[1 - off]), o = atk.map(p => p.id), d = def.map(p => p.id);
  const tac = teams[off].tactics, guard = teams[1 - off].tactics;
  // Everything below is worked out as if attacking to the right, and mirrored at the end.
  const now: Record<string, At> = {};
  [...o, ...d].forEach((id, i) => { now[id] = scene.pos[id] ? flip(scene.pos[id]) : [44 + (i % 2) * 6, 8 + i * 3.8]; });
  let holder: Ball = flip(scene.ball);
  const beats: Beat[] = [];
  const has = (id?: string): id is string => !!id && id in now;
  const jitter = (id: string, n: number) => (hash(id + seed) % (n * 2 + 1)) - n;

  /** Where the defence goes to guard attackers standing at `at`. */
  function guarding(at: Record<string, At>, ballAt: At, how: 'set'|'full'|'back'): Record<string, At> {
    const out: Record<string, At> = {};
    d.forEach((id, i) => {
      const mark = at[o[i]] ?? ballAt;
      if (how === 'back') out[id] = [Math.min(84, Math.max(mark[0] + 9, 66 + i * 4)), 12 + i * 6.5];
      else if (how === 'full') out[id] = between(mark, RIM, 0.08);
      else if (guard.defense === 'zone') out[id] = [ZONE[i][0] + (ballAt[0] - 66) * 0.12, ZONE[i][1] + (ballAt[1] - 25) * 0.28];
      else {
        const onBall = Math.hypot(mark[0] - ballAt[0], mark[1] - ballAt[1]) < 3;
        out[id] = between(between(mark, RIM, onBall ? 0.13 : 0.24), ballAt, onBall ? 0 : 0.12);
      }
    });
    return out;
  }
  type Extra = Partial<Beat> & { defence?: 'set'|'full'|'back'|'stay'; also?: Record<string, At> };
  /** Adds a beat: attackers listed in `moves` go there, the defence reacts, `also` overrides anybody. */
  function beat(ms: number, moves: Record<string, At>, ball: Ball, extra: Extra = {}) {
    const { defence = 'set', also, ...rest } = extra;
    for (const [id, at] of Object.entries(moves)) now[id] = clampAt(at);
    holder = ball;
    const ballAt = typeof ball === 'string' ? now[ball] : ball;
    if (defence !== 'stay') for (const [id, at] of Object.entries(guarding(now, ballAt, defence))) now[id] = clampAt(at);
    for (const [id, at] of Object.entries(also ?? {})) now[id] = clampAt(at);
    const to = Object.fromEntries(Object.entries(now).map(([id, at]) => [id, [...at] as At]));
    spread(to);
    Object.assign(now, to);
    beats.push({ ms, to, ball, ...rest });
  }

  const timeout = plays.find(e => e.text.startsWith('Timeout'));
  if (timeout && !act) {
    const to: Record<string, At> = {};
    atk.forEach((p, i) => { to[p.id] = [30 + i * 4, 45]; });
    def.forEach((p, i) => { to[p.id] = [48 + i * 4, 45]; });
    beat(900, to, [47, 25], { defence: 'stay', tag: 'TIMEOUT' });
    return mirrored();
  }
  if (!act) return [];

  const play = tac.play ?? 'motion', set = SETS[play] ?? SETS.motion;
  const formation = () => Object.fromEntries(o.map((id, i) => [id, [set[i][0] + jitter(id, 1), set[i][1] + jitter(id + 'y', 2)] as At]));
  const pg = o[0], big = o[4];
  const fast = !!act.fast, press = guard.press === 'on' && start !== 'side' && start !== 'steal' && !fast;
  const shooter = has(act.p) && o.includes(act.p) ? act.p : undefined;
  const rebounder = plays.find(e => e.act?.k === 'reb')?.act?.p;

  // 1. Getting the ball and getting up the floor.
  const loose = typeof holder === 'string' ? now[holder] : holder;
  const taker = [...o].sort((a, b) => Math.hypot(now[a][0] - loose[0], now[a][1] - loose[1]) - Math.hypot(now[b][0] - loose[0], now[b][1] - loose[1]))[0];
  if (start === 'tip') {
    beat(700, Object.fromEntries(o.map((id, i) => [id, i === 4 ? [45, 25] as At : [34 + i * 2, 9 + i * 10] as At])), [47, 25], { defence: 'stay', also: Object.fromEntries(d.map((id, i) => [id, i === 4 ? [49, 25] as At : [60 - i * 2, 9 + i * 10] as At])), tag: 'TIP-OFF' });
    beat(500, {}, pg, { defence: 'stay' });
  }

  if (fast) {
    const lead = start === 'steal' && has(act.p) ? act.p : typeof holder === 'string' && o.includes(holder) ? holder : taker;
    const runner = shooter ?? o[1], carry = lead === runner ? (runner === pg ? o[1] : pg) : lead;
    beat(350, {}, lead, { defence: 'stay', tag: 'FAST BREAK' });
    const wings = o.filter(id => id !== carry && id !== runner);
    const lanes: Record<string, At> = { [carry]: [56, 25], [runner]: [68, runner.length % 2 ? 7 : 43], [wings[0]]: [62, 40], [wings[1]]: [46, 14], [wings[2]]: [36, 30] };
    beat(750, lanes, carry, { dribble: true, defence: 'back', tag: 'FAST BREAK' });
    beat(650, { [carry]: [72, 24], [runner]: [80, now[runner][1] < 25 ? 13 : 37], [wings[0]]: [74, 42], [wings[1]]: [64, 16], [wings[2]]: [55, 32] }, carry, { dribble: true, defence: 'back' });
  } else if (start !== 'side') {
    // Set up where the last play left off: an inbound from the baseline, or an outlet pass.
    if (start === 'inbound' || start === 'tip') {
      if (start === 'inbound') beat(600, { [big]: [1.8, 33], [pg]: [13, 24], [o[1]]: [30, 8], [o[2]]: [34, 40], [o[3]]: [24, 18] }, big, { defence: press ? 'full' : 'back' });
      beat(350, {}, pg, { defence: press ? 'full' : 'back' });
    } else {
      const from = typeof holder === 'string' && o.includes(holder) ? holder : taker;
      beat(350, {}, from, { defence: press ? 'full' : 'back' });
      if (from !== pg) beat(450, { [pg]: [now[from][0] + 9, now[from][1] < 25 ? 14 : 36] }, pg, { defence: press ? 'full' : 'back' });
    }
    if (press) {
      const trapY = seed % 2 ? 11 : 39, wall = d[1], chaser = d[0];
      beat(750, { [pg]: [24, trapY], [o[1]]: [36, 50 - trapY], [o[2]]: [44, 25], [o[3]]: [56, 12], [big]: [62, 38] }, pg, { dribble: true, defence: 'full', tag: 'FULL-COURT PRESS' });
      beat(500, {}, pg, { dribble: true, defence: 'full', also: { [chaser]: [now[pg][0] + 2.5, now[pg][1] - 2], [wall]: [now[pg][0] + 2.5, now[pg][1] + 3] }, tag: 'TRAP' });
      if (act.k !== 'steal' && act.k !== 'tov') {
        beat(450, { [o[2]]: [42, 25] }, o[2], { defence: 'full' });
        beat(600, { [pg]: [46, trapY], [o[2]]: [50, 26] }, pg, { dribble: true, defence: 'full' });
        beat(700, formation(), pg, { dribble: true });
      }
    } else beat(1000, formation(), pg, { dribble: true });
  } else beat(500, formation(), pg, {});

  // 2. Running the play.
  const finisher = shooter ?? (has(act.p) && o.includes(act.p) ? act.p : pg);
  const assist = has(act.o) && act.k === 'score' && o.includes(act.o) ? act.o : undefined;
  if (!fast && !(press && (act.k === 'steal' || act.k === 'tov'))) {
    const handler = assist ?? (play === 'iso' || play === 'post' ? finisher : pg);
    if (handler !== pg) beat(450, {}, handler);
    if (play === 'pnr' || play === 'spain') {
      const screener = handler === big ? o[3] : big, at = now[handler];
      beat(700, { [screener]: [at[0] + 3, at[1] - 4] }, handler, { dribble: true, screen: screener, tag: 'SCREEN' });
      const help = d[o.indexOf(screener)], beaten = d[o.indexOf(handler)];
      const cover = guard.coverage ?? 'normal';
      const step: At = cover === 'drop' ? [at[0] + 14, at[1] - 4] : cover === 'hedge' ? [at[0] + 3, at[1] - 9] : cover === 'trap' ? [at[0] + 4, at[1] - 8] : [at[0] + 8, at[1] - 6];
      const switching = guard.defense === 'switch';
      beat(700, { [handler]: [at[0] + 6, at[1] - 9] }, handler, { dribble: true, screen: screener, tag: switching ? 'SWITCH' : cover === 'trap' ? 'TRAP' : cover === 'hedge' ? 'HEDGE' : cover === 'drop' ? 'DROP' : undefined,
        also: { [help]: switching ? [at[0] + 8, at[1] - 9] : step, [beaten]: switching ? [at[0] + 8, at[1] - 1] : cover === 'trap' ? [at[0] + 7, at[1] - 12] : [at[0] + 3, at[1] - 4] } });
      beat(600, { [screener]: [80, 25 + jitter(screener, 4)] }, handler, { dribble: true, tag: 'ROLL' });
    } else if (play === 'post') {
      beat(650, { [finisher]: [82, 34] }, handler === finisher ? pg : handler);
      beat(450, {}, finisher);
      beat(800, { [finisher]: [84, 30], [o[2]]: [66, 30] }, finisher, { dribble: true, tag: 'POST UP' });
    } else if (play === 'iso') {
      beat(600, { [finisher]: [66, 38] }, finisher, { dribble: true, tag: 'ISOLATION' });
      beat(450, { [finisher]: [70, 30] }, finisher, { dribble: true });
      beat(450, { [finisher]: [67, 36] }, finisher, { dribble: true });
    } else if (play === 'offball') {
      const screener = finisher === big ? o[3] : big, runner = finisher === handler ? o[1] : finisher, at = now[runner];
      beat(600, { [screener]: [at[0] - 5, (at[1] + 25) / 2] }, handler, { screen: screener, tag: 'OFF-BALL SCREEN' });
      beat(800, { [runner]: [70, at[1] < 25 ? 36 : 14] }, handler, { dribble: true, screen: screener });
    } else {
      const wing = o.find(id => id !== handler && id !== finisher && id !== big) ?? o[2];
      beat(550, { [handler]: [now[handler][0] + 3, now[handler][1] - 3] }, wing);
      beat(700, { [big]: [70, now[handler][1] > 25 ? 34 : 16], [o[3]]: [84, 20] }, wing, { screen: big, tag: 'SCREEN' });
      beat(500, { [handler]: [74, now[big][1] < 25 ? 40 : 10] }, handler);
    }
  }

  // 3. How it ends.
  const names = Object.fromEntries([...atk, ...def].map(p => [p.id, p.name.split(/\s+/).pop()!]));
  const bounce: At = [RIM[0] - 4 - (seed % 5), RIM[1] + (seed % 2 ? 1 : -1) * (4 + seed % 6)];
  const crash = () => Object.fromEntries(o.filter(id => id !== shooter).map((id, i) => [id, tac.glass === 'back' && i < 2 ? [58 - i * 6, 14 + i * 20] as At : [RIM[0] - 6 - (i % 2) * 4, 17 + i * 5] as At]));
  if (shooter && (act.k === 'score' || act.k === 'miss' || act.k === 'block' || (act.k === 'foul' && act.spot))) {
    const spot = shotSpot(act.spot!, seed);
    const passer = assist ?? (typeof holder === 'string' && o.includes(holder) && holder !== shooter ? holder : undefined);
    if (passer) {
      beat(fast ? 450 : 650, { [shooter]: fast ? between(now[shooter], spot, 0.7) : spot }, passer, { dribble: true });
      beat(380, { [shooter]: spot }, shooter);
    } else beat(fast ? 600 : 750, { [shooter]: spot }, shooter, { dribble: true });
    const close: At = between(spot, RIM, 0.14), mine = d[o.indexOf(shooter)];
    if (act.k === 'block' && has(act.o)) {
      beat(350, {}, shooter, { also: { [act.o]: [spot[0] + 2.4, spot[1]] } });
      beat(550, {}, [spot[0] - 9, spot[1] + (spot[1] < 25 ? -6 : 6)], { arc: true, tag: 'BLOCK' });
    } else {
      beat(280, {}, shooter, { also: { [mine]: close } });
      if (act.k === 'score') {
        beat(650, crash(), RIM, { arc: true });
        beat(550, {}, [RIM[0], RIM[1] + 3], { flash: RIM, tag: `${act.spot === 'three' ? '+3' : act.spot === 'rim' ? 'AT THE RIM +2' : '+2'} ${names[shooter]}` });
      } else {
        beat(650, crash(), [RIM[0] - 1, RIM[1] + (seed % 2 ? 2 : -2)], { arc: true });
        beat(450, {}, bounce, { arc: true, tag: 'MISS' });
      }
    }
  } else if (act.k === 'steal' && has(act.o)) {
    const victim = has(act.p) ? act.p : pg;
    if ((holder as Ball) !== victim) beat(400, {}, victim);
    beat(400, {}, victim, { dribble: true, defence: press ? 'full' : 'set', also: { [act.o]: [now[victim][0] + 2.3, now[victim][1] + 1] } });
    beat(400, {}, act.o, { defence: 'stay', tag: `STEAL ${names[act.o]}` });
  } else if (act.k === 'tov') {
    const loser = has(act.p) ? act.p : pg;
    if ((holder as Ball) !== loser) beat(400, {}, loser);
    beat(600, { [loser]: [now[loser][0] + 3, now[loser][1] + 2] }, loser, { dribble: true, defence: press ? 'full' : 'set' });
    beat(500, {}, [now[loser][0] + 6, now[loser][1] < 25 ? 0.5 : 49.5], { defence: 'stay', tag: 'TURNOVER' });
  } else if (act.k === 'foul') {
    const victim = typeof holder === 'string' && o.includes(holder) ? holder : pg;
    const fouler = has(act.o) ? act.o : d[o.indexOf(victim)];
    beat(500, {}, victim, { dribble: true, also: { [fouler]: [now[victim][0] + 2.2, now[victim][1]] } });
    beat(700, {}, victim, { defence: 'stay', tag: 'FOUL' });
  }

  // 4. Free throws, taken with everyone along the lane.
  for (const e of plays) {
    const f = e.act;
    if (f?.k !== 'ft' || !has(f.p)) continue;
    const line: At = [RIM[0] - 17, 25], lane: At[] = [[84, 16.4], [84, 33.6], [80, 16.4], [80, 33.6], [76, 16.4], [66, 12], [66, 38], [60, 25], [76, 33.6]];
    const rest = [d[4], d[3], o[4], o[3], d[2], o[2], o[1], o[0], d[1], d[0]].filter(id => id !== f.p);
    beat(800, { [f.p]: line }, f.p, { defence: 'stay', tag: 'FOUL: FREE THROWS', also: Object.fromEntries(rest.map((id, i) => [id, lane[i] ?? [58, 40]])) });
    const n = f.n ?? 2, made = f.m ?? n;
    for (let i = 0; i < n; i++) {
      // The engine says how many went in, not which; the misses are shown first.
      const good = i >= n - made;
      beat(600, {}, good ? RIM : [RIM[0] - 1.5, RIM[1] + 2], { arc: true, defence: 'stay' });
      beat(380, {}, i === n - 1 && !good ? bounce : f.p, { defence: 'stay', flash: good ? RIM : undefined, tag: good ? 'IN' : 'NO' });
    }
  }

  // 5. Whoever rebounds goes and gets it.
  if (has(rebounder)) {
    const own = o.includes(rebounder);
    beat(500, { [rebounder]: bounce }, rebounder, { defence: 'stay', tag: `${own ? 'OFFENSIVE ' : ''}REBOUND ${names[rebounder]}`, also: { [rebounder]: bounce } });
  }
  return mirrored();

  function mirrored(): Beat[] {
    return beats.map(b => ({ ...b, ball: typeof b.ball === 'string' ? b.ball : flip(b.ball), flash: b.flash && flip(b.flash),
      to: Object.fromEntries(Object.entries(b.to).map(([id, at]) => [id, flip(at)])) }));
  }
}

/** How the next possession starts after these events, given who had the ball in them. */
export function startAfter(plays: Event[]): Start | undefined {
  const last = [...plays].reverse().find(e => e.act)?.act;
  if (!last) return;
  if (last.k === 'steal') return 'steal';
  if (last.k === 'reb') return 'rebound';
  if (last.k === 'foul') return 'side';
  return 'inbound';
}
