// Buildings you pay for once: each level helps a little, for as long as you manage the club.
import type { Season } from './season.ts';
import * as M from './market.ts';

export type Facility = 'training'|'medical'|'arena';
export const FACILITIES: Record<Facility, { label: string; does: string }> = {
  training: { label: 'Training centre', does: 'Your players develop 8% faster per level' },
  medical: { label: 'Medical centre', does: '12% fewer injuries per level' },
  arena: { label: 'Arena', does: 'More seats and 12% more ticket money per level' },
};
export const MAX_LEVEL = 3;
export const facility = (s: Season, id: Facility) => s.career.facilities?.[id] ?? 0;
export const upgradeCost = (s: Season, id: Facility) => Math.round(s.economy.salaryBudget * [0.1, 0.18, 0.28][facility(s, id)] / 10) * 10;

export function upgrade(s: Season, id: Facility): M.Reply {
  if (facility(s, id) >= MAX_LEVEL) return { ok: false, text: 'It is already as good as it gets.' };
  const cost = upgradeCost(s, id);
  if (cost > s.economy.cash) return { ok: false, text: `That costs ${M.money(cost)} and you have ${M.money(s.economy.cash)}.` };
  M.book(s, `Upgrade: ${FACILITIES[id].label}`, -cost);
  (s.career.facilities ??= {})[id] = facility(s, id) + 1;
  return { ok: true, text: `${FACILITIES[id].label} is now level ${facility(s, id)}.` };
}
