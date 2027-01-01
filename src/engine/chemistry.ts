// Who gets on with whom, and what that does to a team.
// Like a player's trait, a friendship or dislike follows from who the two are, so nothing is stored.
import { trait } from './traits.ts';
import type { Player } from './types.ts';

export type Bond = 'friends'|'dislike';

function roll(a: string, b: string) {
  const text = a < b ? `${a}|${b}` : `${b}|${a}`;
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  h = Math.imul(h ^ (h >>> 15), 2246822519);
  return ((h ^ (h >>> 13)) >>> 0) % 1000;
}

export function bond(a: Player, b: Player): Bond | undefined {
  const pair = [trait(a), trait(b)], has = (t: string) => pair.filter(x => x === t).length;
  const friendly = 40 + has('team') * 25 + has('loyal') * 10;
  // Rivals for one position fall out more readily, above all if either wants it badly.
  const friction = Math.max(4, 20 + has('temperamental') * 30 - has('team') * 12 + (a.pos === b.pos ? 10 + has('ambitious') * 20 : 0));
  const r = roll(a.id, b.id);
  return r < friendly ? 'friends' : r >= 1000 - friction ? 'dislike' : undefined;
}

export interface Pair { a: Player; b: Player; bond: Bond }
export function pairs(players: Player[]): Pair[] {
  const out: Pair[] = [];
  players.forEach((a, i) => players.slice(i + 1).forEach(b => { const x = bond(a, b); if (x) out.push({ a, b, bond: x }); }));
  return out;
}

/** 0 to 100 for the players who share the court; 60 is an ordinary dressing room. */
export function chemistry(players: Player[]) {
  const all = pairs(players), n = (x: Bond) => all.filter(p => p.bond === x).length;
  return Math.max(0, Math.min(100, 60 + n('friends') * 5 - n('dislike') * 8));
}
export const chemistryWord = (v: number) => (v >= 75 ? 'Excellent' : v >= 55 ? 'Good' : v >= 40 ? 'Uneasy' : 'Poisonous');
/** Added to every rating during a match. */
export const chemistryBoost = (v: number) => (v >= 75 ? 1 : v >= 40 ? 0 : v >= 25 ? -1 : -2);
