// A player new to a club takes a few games to find his feet, longer in a new country.
import { trait, by } from './traits.ts';
import { bond } from './chemistry.ts';
import type { Club, Player } from './types.ts';
import type { Season } from './season.ts';

const league = (c: Club) => c.nat ?? (c.lt ? 'lt' : c.es ? 'es' : 'euro');

/** Writes down where everyone is now, without anyone counting as new. */
export function record(s: Season, clubs: Club[] = s.world.clubs) {
  const at = (s.career.at ??= {});
  for (const c of clubs) for (const p of c.players) at[p.id] = c.id;
}

/** Games a player needs before he is at home, having come from `from` (a club id, or nowhere). */
function need(s: Season, p: Player, club: Club, from: string | undefined) {
  const old = from ? s.world.clubs.find(c => c.id === from) : undefined;
  let games = !old ? 7 : league(old) === league(club) ? 6 : 10;
  if (p.age <= 21) games += 2;
  if (club.players.some(x => x.id !== p.id && bond(x, p) === 'friends')) games -= 2;
  return Math.max(2, Math.round(games * (trait(p) ? by(p, { professional: 0.7, team: 0.7, temperamental: 1.3 }) : 1)));
}

/** Games left before this player is settled at this club. */
export function settlingLeft(s: Season, p: Player, club: Club): number {
  const at = s.career.at;
  if (!at) return 0;
  return at[p.id] === club.id ? s.career.settling?.[p.id] ?? 0 : need(s, p, club, at[p.id]);
}

/** Taken off every rating while he is still finding his feet. */
export const settlingPenalty = (left: number) => Math.min(3, Math.ceil(left / 4));

/** Call before a matchday: notes who has changed clubs. Older saves start with everyone settled. */
export function arrivals(s: Season) {
  if (!s.career.at) return record(s);
  const left = (s.career.settling ??= {});
  for (const c of s.world.clubs) for (const p of c.players) if (s.career.at[p.id] !== c.id) {
    left[p.id] = need(s, p, c, s.career.at[p.id]);
    s.career.at[p.id] = c.id;
  }
}

/** Call after a matchday with the clubs that played. */
export function played(s: Season, clubIds: Set<string>) {
  const left = s.career.settling; if (!left) return;
  for (const c of s.world.clubs) if (clubIds.has(c.id)) for (const p of c.players) if (left[p.id] && --left[p.id] <= 0) delete left[p.id];
}
