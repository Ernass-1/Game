// How computer clubs build a squad: each has a philosophy, looks for its weak spot and moves on from old players.
import { overall, value, move, payroll, MAX_ROSTER } from './market.ts';
import type { Rng } from './rng.ts';
import type { Club, Player, Position } from './types.ts';
import type { Season } from './season.ts';

export type Philosophy = 'youth'|'winNow'|'balanced';
export const PHILOSOPHIES: Record<Philosophy, string> = {
  youth: 'builds around young players', winNow: 'wants to win now and signs proven players', balanced: 'mixes youth and experience',
};
export function philosophy(c: Club): Philosophy {
  let h = 0; for (const ch of c.id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const r = h % 10;
  // The big clubs are the impatient ones.
  return c.strength >= 75 ? (r < 6 ? 'winNow' : r < 9 ? 'balanced' : 'youth') : r < 4 ? 'youth' : r < 8 ? 'balanced' : 'winNow';
}

/** What a player is worth to this kind of club, on the rating scale. */
export function worth(p: Player, kind: Philosophy) {
  const now = overall(p), room = Math.max(0, Math.min(15, p.hidden.potential - now));
  const taste = kind === 'youth' ? Math.max(0, 25 - p.age) * 0.9 + room * 0.25 : kind === 'winNow' ? (p.age < 22 ? -3 : p.age <= 31 ? 2 : 0) : p.age < 24 ? 1 : 0;
  // Every club looks past a player who is running down.
  return now + taste - Math.max(0, p.age - 32) * 1.5;
}

const POSITIONS: Position[] = ['PG','SG','SF','PF','C'];
/** The position where the club is weakest, counting the starter most. */
export function weakness(c: Club): Position {
  const kind = philosophy(c);
  const depth = (pos: Position) => { const [a = 30, b = 30] = c.players.filter(p => p.pos === pos).map(p => worth(p, kind)).sort((x, y) => y - x); return a + b * 0.4; };
  return [...POSITIONS].sort((a, b) => depth(a) - depth(b))[0];
}

/** Signs one free agent if he is clearly better for the club than someone it has. */
export function improve(s: Season, c: Club, rng: Rng): boolean {
  const kind = philosophy(c), weak = weakness(c), cap = payroll(s, c.id) * 0.12, short = c.players.length < 12;
  const free = s.world.freeAgents.filter(p => value(p) <= cap && !s.economy.scouting.includes(p.id) && !s.talks?.some(x => x.id === p.id));
  const rank = (p: Player) => worth(p, kind) + (p.pos === weak ? 4 : 0);
  const target = free.sort((a, b) => rank(b) - rank(a))[0];
  if (!target) return false;
  // Whoever makes way must not leave a position empty.
  const count = (pos: Position) => c.players.filter(p => p.pos === pos).length;
  const out = c.players.filter(p => !s.economy.contracts[p.id].loan && (p.pos === target.pos || count(p.pos) > 1)).sort((a, b) => worth(a, kind) - worth(b, kind))[0];
  if (!short && (!out || worth(target, kind) <= worth(out, kind) + 3)) return false;
  if (!short || c.players.length >= MAX_ROSTER) move(s, out.id, undefined);
  move(s, target.id, c.id, { salary: value(target), years: target.age <= 23 && kind === 'youth' ? 3 : target.age >= 32 ? 1 : rng.int(1, 2) });
  s.economy.news.unshift(`${c.name} signed ${target.name}`);
  return true;
}
