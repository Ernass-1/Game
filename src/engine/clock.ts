// What day it is in the game.
import { pending, type Season } from './season.ts';
import { gameDate } from './calendar.ts';

export const DAY = 86_400_000;
/** When the next matchday is played. */
export function matchDate(s: Season): number | undefined {
  const g = pending(s)[0];
  return g && gameDate(s, s.slot ?? 'el', g);
}
/** A save from before the calendar clock stands on the eve of its next game. */
export const today = (s: Season) => s.today ?? (matchDate(s) ?? Date.UTC(s.career.year + 1, 5, 1)) - DAY;
