// Your own youth players: a new intake each summer, trained until you promote or lose them.
import { isNBA } from './cap.ts';
import { Rng } from './rng.ts';
import { youth } from './career.ts';
import { edge } from './staff.ts';
import { roster, payroll, overall, value, money, fixLineup, MAX_ROSTER, type Reply } from './market.ts';
import { ATTRIBUTES, type Player, type Position } from './types.ts';
import type { Season } from './season.ts';

export const LEVELS = [
  { name: 'Basic', cost: 0, intake: 3, bonus: 0 },
  { name: 'Good', cost: 0.012, intake: 4, bonus: 4 },
  { name: 'Elite', cost: 0.03, intake: 5, bonus: 8 },
];
// NBA clubs have no youth teams: their young players come through the draft.
/** At this age a player must join the first team or he leaves. */
export const LAST_AGE = 20;
const POSITIONS: Position[] = ['PG','SG','SF','PF','C'];

export const level = (s: Season) => LEVELS[s.career.academyLevel ?? 0];
/** What the academy costs for a whole season. */
export const academyCost = (s: Season) => isNBA(s) ? 0 : Math.round(s.economy.salaryBudget * level(s).cost / 10) * 10;

function intake(s: Season, rng: Rng, ages: [number, number][], tag: string): Player[] {
  const club = s.world.clubs.find(c => c.id === s.club)!, strong = (club.strength - 72) * 0.25, first = rng.int(0, 4);
  return ages.map((age, i) => youth(s, rng, i, POSITIONS[(first + i) % 5], {
    id: `a${s.career.year}${tag}-${s.club}-${i}`, age,
    level: 43 + strong + level(s).bonus * 0.5, potential: 66 + strong + level(s).bonus + edge(s, 'youth') * 20,
  }));
}

const seeded = (s: Season) => { let h = 0; for (const c of s.club) h = (h * 31 + c.charCodeAt(0)) >>> 0; return new Rng((s.seed + s.career.year * 15485 + h) >>> 0); };

/** The youngsters you have now. Created on first use, so older saves get them too. */
export const academy = (s: Season): Player[] => isNBA(s) ? [] : (s.career.academy ??= intake(s, seeded(s), [[16, 17], [17, 18], [18, 19]], ''));

/** A year passes: everyone improves and ages, and a new group arrives. */
export function academySummer(s: Season, rng: Rng) {
  if (isNBA(s)) return;
  const list = academy(s);
  for (const p of list) {
    const growth = Math.max(0, p.hidden.potential - overall(p)) * 0.22 * (1 + edge(s, 'youth') * 1.5);
    for (const a of ATTRIBUTES) p.ratings[a] = Math.max(20, Math.min(99, Math.floor(p.ratings[a] + growth + rng.normal(0, 1.5) + rng.next())));
    p.age++;
  }
  const next = intake(s, rng, Array.from({ length: level(s).intake }, () => [16, 17] as [number, number]), 's');
  s.career.academy = [...list, ...next];
  const best = [...next].sort((a, b) => b.hidden.potential - a.hidden.potential)[0];
  if (best) s.career.report.push(`Academy: ${next.length} new players. The coaches like ${best.name} (${best.pos}).`);
}

export function academyDeadline(s: Season) {
  s.career.academy = academy(s).filter(p => p.age < LAST_AGE);
}

/** How good he may become, as the youth coach sees it: one to five stars. */
export const stars = (p: Player) => Math.max(1, Math.min(5, Math.round((p.hidden.potential - 62) / 6)));
export const promotionSalary = (p: Player) => Math.max(50, Math.round(value(p) * 0.6 / 10) * 10);

export function promote(s: Season, id: string): Reply {
  const p = academy(s).find(x => x.id === id);
  if (!p) return { ok: false, text: 'He is not in your academy.' };
  if (roster(s).length >= MAX_ROSTER) return { ok: false, text: `Your roster is full (${MAX_ROSTER}). Release someone first.` };
  const salary = promotionSalary(p), after = payroll(s) + salary;
  if (after > s.economy.salaryBudget) return { ok: false, text: `The board refuses: salaries would be ${money(after)}, the budget is ${money(s.economy.salaryBudget)}.` };
  s.career.academy = academy(s).filter(x => x.id !== id);
  roster(s).push(p);
  s.economy.contracts[p.id] = { salary, years: 3, role: 'bench' };
  s.economy.knowledge[p.id] = 1;
  fixLineup(s);
  return { ok: true, text: `${p.name} joins the first team on a three-year contract.` };
}

export function release(s: Season, id: string) { s.career.academy = academy(s).filter(x => x.id !== id); }

export function setLevel(s: Season, to: number) { if (LEVELS[to]) s.career.academyLevel = to; }
