// The NBA's soft salary cap, its exceptions and the luxury tax.
import type { Season } from './season.ts';
import * as M from './market.ts';

export const isNBA = (s: Season) => s.world.clubs.find(c => c.id === s.club)!.nat === 'nba';
const round10 = (v: number) => Math.round(v / 10) * 10;

/** Fixed for a career: a little above what the middle club pays at the start. */
export function salaryCap(s: Season): number {
  if (!s.career.cap) {
    const pay = s.world.clubs.filter(c => c.nat === 'nba').map(c => M.payroll(s, c.id)).sort((a, b) => a - b);
    s.career.cap = round10(pay[Math.floor(pay.length / 2)] * 1.1);
  }
  return s.career.cap;
}
export const taxLine = (s: Season) => round10(salaryCap(s) * 1.2);
export const midLevel = (s: Season) => round10(salaryCap(s) * 0.09);
export const minimumSalary = (s: Season) => Math.max(50, round10(salaryCap(s) * 0.015));
export const midLevelLeft = (s: Season) => s.career.midLevel !== s.career.year;
/** Over the line costs half as much again, paid when the season ends. */
export const luxuryTax = (s: Season) => Math.round(Math.max(0, M.payroll(s) - taxLine(s)) * 1.5);

/** How a signing from outside fits under the rules, or null when it does not. */
export function room(s: Season, salary: number): 'cap'|'minimum'|'mid-level'|null {
  if (M.payroll(s) + salary <= salaryCap(s)) return 'cap';
  if (salary <= minimumSalary(s)) return 'minimum';
  if (salary <= midLevel(s) && midLevelLeft(s)) return 'mid-level';
  return null;
}
