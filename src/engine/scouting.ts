// A scouting mission: a country or the free agents, watched steadily while the season goes on.
import { NATIONS, clubNation, type Nation } from './domestic.ts';
import { staff, edge } from './staff.ts';
import type { Player } from './types.ts';
import type { Season } from './season.ts';

export type Focus = 'all'|'young'|'proven';
export interface Mission { region: string; focus: Focus }
export const FOCUSES: Record<Focus, string> = { all: 'Everyone', young: 'Young players (23 and under)', proven: 'Established players (24 and over)' };

export type Speciality = 'youth'|'pro'|'travel';
export const SPECIALITIES: Record<Speciality, string> = {
  youth: 'An eye for young players: learns about them faster on a mission.',
  pro: 'Knows the professionals: learns about established players faster on a mission.',
  travel: 'Well travelled: every mission goes a little faster.',
};
export function speciality(s: Season): Speciality {
  let h = 0; for (const ch of staff(s).scout.name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return (['youth', 'pro', 'travel'] as const)[h % 3];
}

/** Places a scout can be sent: every country with clubs in your world, and the unsigned. */
export function regions(s: Season): [string, string][] {
  const here = new Set(s.world.clubs.filter(c => c.id !== s.club).map(clubNation));
  return [['free', 'Free agents'], ...(Object.keys(NATIONS) as Nation[]).filter(n => here.has(n)).map(n => [n, NATIONS[n].label] as [string, string])];
}

export function covered(s: Season, m: Mission): Player[] {
  const all = m.region === 'free' ? s.world.freeAgents : s.world.clubs.filter(c => c.id !== s.club && clubNation(c) === m.region).flatMap(c => c.players);
  return all.filter(p => m.focus === 'all' || (m.focus === 'young') === (p.age <= 23));
}

/** A mission never learns as much as watching one man closely. */
const CEILING = 0.65;

/** Call after each matchday. */
export function travel(s: Season) {
  const m = s.economy.mission; if (!m) return;
  const players = covered(s, m), kind = speciality(s);
  // A small patch is learned quickly, a big one slowly.
  const pace = Math.min(0.12, 8 / Math.max(1, players.length)) * (1 + edge(s, 'scout') * 2);
  for (const p of players) {
    const bonus = kind === 'travel' ? 1.2 : (kind === 'youth') === (p.age <= 23) ? 1.4 : 1;
    const now = s.economy.knowledge[p.id] ?? 0;
    if (now < CEILING) s.economy.knowledge[p.id] = Math.min(CEILING, Math.round((now + pace * bonus) * 1000) / 1000);
  }
}
