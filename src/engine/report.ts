// What the scouts make of a player. Their view of his future is an estimate, and it can be wrong.
import { ATTRIBUTES, type Attribute, type Player, type Position } from './types.ts';
import { known, overall, clubOf, value, buyout, roster } from './market.ts';
import { staff } from './staff.ts';
import type { Season } from './season.ts';

const noise = (text: string) => {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  h = Math.imul(h ^ (h >>> 15), 2246822519);
  return (((h ^ (h >>> 13)) >>> 0) % 2001) / 1000 - 1;
};
/** How much your staff know: your own players well, others as far as they have been watched. */
const insight = (s: Season, p: Player) => (clubOf(s, p.id)?.id === s.club ? 0.8 : s.economy.knowledge[p.id] ?? 0);

/** Where the scouts think he could end up. Better scouts and longer watching narrow it. */
export function potential(s: Season, p: Player): [number, number] {
  const now = Math.round(overall(p)), real = Math.max(now, p.hidden.potential);
  const spread = 12 * (1 - 0.6 * insight(s, p)) * Math.max(0.5, 1.5 - staff(s).scout.rating / 120);
  const guess = real + noise(`${s.seed}:${p.id}`) * spread * 0.45;
  const [floor] = known(s, p, 'overall');
  const lo = Math.max(floor, Math.round(guess - spread / 2));
  return [Math.min(99, lo), Math.min(99, Math.max(lo, Math.round(guess + spread / 2)))];
}

/** His best and worst things, as far as anyone can tell. */
export function shape(s: Season, p: Player): { good: Attribute[]; bad: Attribute[] } {
  const seen = ATTRIBUTES.map(a => { const [lo, hi] = known(s, p, a); return [a, (lo + hi) / 2] as const; }).sort((x, y) => y[1] - x[1]);
  return { good: seen.slice(0, 3).map(x => x[0]), bad: seen.slice(-2).reverse().map(x => x[0]) };
}

export const price = (s: Season, p: Player) => (clubOf(s, p.id) ? buyout(s, p.id) : value(p));

/** Young players within reach that the scouts would take a look at, best first. */
export function tips(s: Season, n = 8): Player[] {
  const mine = roster(s), best = (pos: Position) => Math.max(0, ...mine.filter(p => p.pos === pos).map(overall));
  const thin = [...(['PG','SG','SF','PF','C'] as const)].sort((a, b) => best(a) - best(b))[0];
  const cap = s.economy.salaryBudget * 0.15, own = new Set(mine.map(p => p.id));
  return [...s.world.freeAgents, ...s.world.clubs.flatMap(c => c.players)]
    .filter(p => p.age <= 23 && !own.has(p.id) && price(s, p) <= cap)
    .map(p => { const [lo, hi] = potential(s, p); return { p, score: (lo + hi) / 2 + (p.pos === thin ? 4 : 0) - (p.age - 18) * 0.5 }; })
    .sort((a, b) => b.score - a.score).slice(0, n).map(x => x.p);
}
