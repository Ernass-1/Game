// Injuries last a number of days.
import type { Season } from './season.ts';
import * as M from './market.ts';
import { releaseCover } from './extras.ts';

export const DAY = 86_400_000;
/** Clears everyone whose return date has come. */
export function heal(s: Season, now: number) {
  for (const [id, i] of Object.entries(s.career.injuries)) {
    if (i.until > now) continue;
    delete s.career.injuries[id];
    releaseCover(s, id);
    if (M.clubOf(s, id)?.id === s.club) s.economy.news.unshift(`${M.findPlayer(s, id)!.name} is fit again`);
  }
}
export const daysLeft = (until: number, now: number) => Math.max(1, Math.ceil((until - now) / DAY));
