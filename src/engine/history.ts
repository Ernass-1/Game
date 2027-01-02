// Where each player has been, what he has earned, and the talk about where he might go next.
import { today } from './clock.ts';
import { allStats } from './domestic.ts';
import type { Rng } from './rng.ts';
import type { Season } from './season.ts';

export interface Move { year: number; from?: string; to: string; salary: number; years: number; fee?: number; loan?: boolean }
export interface Rumour { club: string; until: number }
const DAY = 86_400_000, KEPT = 8, clamp = (v: number) => Math.max(0, Math.min(100, v));

export function recordMove(s: Season, id: string, from: string | undefined, to: string, contract: { salary: number; years: number; loan?: unknown }) {
  if (!s.career || from === to) return;
  const list = ((s.career.moves ??= {})[id] ??= []);
  list.push({ year: s.career.year, ...(from && { from }), to, salary: contract.salary, years: contract.years, ...(contract.loan ? { loan: true } : {}) });
  if (list.length > KEPT) list.shift();
  delete s.career.rumours?.[id];
}
export const recordFee = (s: Season, id: string, fee: number) => { const last = s.career.moves?.[id]?.at(-1); if (last && fee) last.fee = fee; };
/** A season's wages go into everyone's pocket. */
export function payDay(s: Season) {
  const earned = (s.career.earned ??= {});
  for (const [id, c] of Object.entries(s.economy.contracts)) earned[id] = (earned[id] ?? 0) + c.salary;
}
export function forgetPlayer(s: Season, id: string) { delete s.career.moves?.[id]; delete s.career.earned?.[id]; delete s.career.rumours?.[id]; }

export function rumour(s: Season, id: string): Rumour | undefined {
  const r = s.career.rumours?.[id];
  return r && r.until >= today(s) ? r : undefined;
}

/** Now and then the papers link one of your players, above all one who is playing well, with another club. */
export function gossip(s: Season, rng: Rng) {
  const k = s.career, book = (k.rumours ??= {});
  for (const id of Object.keys(book)) if (!rumour(s, id)) delete book[id];
  if (Object.keys(book).length >= 2 || !rng.chance(0.15)) return;
  const me = s.world.clubs.find(c => c.id === s.club)!, stats = allStats(s);
  const players = me.players.filter(p => !book[p.id] && !s.economy.contracts[p.id]?.loan);
  if (!players.length) return;
  // Points a game draws the eye, and so does being on the market.
  const p = rng.weighted(players, x => { const t = stats[x.id]; return 1 + (t?.g ? (t.pts / t.g) ** 2 / 10 : 0) + (k.listed?.includes(x.id) || k.wantsOut?.includes(x.id) ? 20 : 0); });
  const buyers = s.world.clubs.filter(c => c.id !== s.club && !c.lower && c.strength >= me.strength - 4);
  if (!buyers.length) return;
  const buyer = rng.pick(buyers);
  book[p.id] = { club: buyer.id, until: today(s) + 24 * DAY };
  const turned = p.hidden.ambition > 60 && buyer.strength > me.strength;
  if (turned) (k.morale ??= {})[p.id] = clamp((k.morale[p.id] ?? 65) - 4);
  s.economy.news.unshift(`Rumour: ${buyer.name} are interested in ${p.name}${turned ? ', and it has turned his head' : ''}`);
}
