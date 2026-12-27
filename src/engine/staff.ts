// The backroom staff. A rating of 60 is the level the game is balanced around.
import namePools from '../data/names.json' with { type: 'json' };
import { Rng } from './rng.ts';
import { book, money, type Reply } from './market.ts';
import type { Season } from './season.ts';

export type StaffRole = 'assistant'|'scout'|'physio'|'youth';
export interface StaffMember { name: string; rating: number; salary: number }
export const STAFF: Record<StaffRole, { label: string; does: string }> = {
  assistant: { label: 'Assistant coach', does: 'Keeps the dressing room calm and helps training' },
  scout: { label: 'Head scout', does: 'Learns about players faster; 75+ and 85+ can watch one more each' },
  physio: { label: 'Physio', does: 'Fewer injuries; 75+ also shortens long ones' },
  youth: { label: 'Youth coach', does: 'Players aged 22 or younger develop faster' },
};
export const STAFF_ROLES = Object.keys(STAFF) as StaffRole[];

const salaryFor = (budget: number, rating: number) => Math.max(10, Math.round(budget * 0.0075 * (1 + Math.max(-0.5, (rating - 60) / 20)) / 10) * 10);

function name(rng: Rng) {
  const pools = Object.values(namePools as unknown as Record<string, [string[], string[]]>), pool = rng.pick(pools);
  return `${rng.pick(pool[0])} ${rng.pick(pool[1])}`;
}

/** The people you have now. Created on first use, so older saves get them too. */
export function staff(s: Season): Record<StaffRole, StaffMember> {
  const rng = new Rng((s.seed ^ 0x57aff) >>> 0);
  return (s.economy.staff ??= Object.fromEntries(STAFF_ROLES.map(r => [r, { name: name(rng), rating: 60, salary: salaryFor(s.economy.salaryBudget, 60) }])) as Record<StaffRole, StaffMember>);
}

/** How far above (or below) the usual level a member of staff is, as a fraction. */
export const edge = (s: Season, role: StaffRole) => (staff(s)[role].rating - 60) / 100;
export const staffCost = (s: Season) => STAFF_ROLES.reduce((t, r) => t + staff(s)[r].salary, 0);

/** Who would take the job this year. Better coaches and clubs attract better people. */
export function candidates(s: Season, role: StaffRole): StaffMember[] {
  const club = s.world.clubs.find(c => c.id === s.club)!;
  const top = Math.max(62, Math.min(95, Math.round(62 + s.career.reputation * 0.25 + (club.strength - 70) * 0.6)));
  let h = 0; for (const ch of s.club + role) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const rng = new Rng((s.seed + s.career.year * 48611 + h) >>> 0);
  return [1, 0.5, 0].map(share => {
    const rating = Math.round(52 + (top - 52) * share) + rng.int(-2, 2);
    return { name: name(rng), rating, salary: salaryFor(s.economy.salaryBudget, rating) };
  }).filter(c => c.name !== staff(s)[role].name);
}

/** Paying off the person you replace costs a quarter of his salary. */
export const severance = (s: Season, role: StaffRole) => Math.round(staff(s)[role].salary / 4);

export function hire(s: Season, role: StaffRole, who: string): Reply {
  const next = candidates(s, role).find(c => c.name === who);
  if (!next) return { ok: false, text: 'That person is no longer available.' };
  const cost = severance(s, role);
  if (cost > s.economy.cash) return { ok: false, text: `You cannot afford the ${money(cost)} payoff.` };
  book(s, `Staff payoff: ${staff(s)[role].name}`, -cost);
  staff(s)[role] = next;
  return { ok: true, text: `${next.name} is your new ${STAFF[role].label.toLowerCase()}.` };
}
