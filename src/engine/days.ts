// The calendar clock: the season moves on a day at a time, and games happen on their dates.
import { playNext, pending, finished, type Season } from './season.ts';
import { gameDate } from './calendar.ts';
import { heal } from './injuries.ts';
import * as M from './market.ts';
import type { MatchResult } from './types.ts';

export const DAY = 86_400_000;
const over = (s: Season) => finished(s) || s.stage === 'offseason' || s.economy.fired;

/** When the next matchday is played. */
export function matchDate(s: Season): number | undefined {
  const g = pending(s)[0];
  return g && gameDate(s, s.slot ?? 'el', g);
}
/** A save from before the calendar clock stands on the eve of its next game. */
export const today = (s: Season) => s.today ?? (matchDate(s) ?? Date.UTC(s.career.year + 1, 5, 1)) - DAY;

const myTurn = (s: Season) => pending(s).some(g => g.home === s.club || g.away === s.club);
/** You have a game to play today. */
export const gameToday = (s: Season) => !over(s) && myTurn(s) && matchDate(s)! <= today(s);

/** Plays everything due by today that is not your own game. */
function settle(s: Season) {
  for (let i = 0; i < 50 && !over(s); i++) {
    const date = matchDate(s);
    if (date === undefined || date > today(s) || myTurn(s)) return;
    playNext(s);
  }
}

/** Your game of the day, coached live or left to the assistant. */
export function playToday(s: Season, coached?: MatchResult): MatchResult | undefined {
  if (!gameToday(s)) return;
  const mine = playNext(s, coached);
  settle(s);
  return mine;
}

const name = (s: Season, id: string) => M.findPlayer(s, id)?.name ?? 'A player';
const hurt = (s: Season) => M.roster(s).filter(p => s.career.injuries[p.id]).map(p => p.id);

/** Moves on one day. Returns why the manager should stop and look, or nothing to carry on. */
export function advanceDay(s: Season): string | undefined {
  if (over(s)) return 'The season is over';
  if (gameToday(s)) return 'Game day';
  const before = { bids: new Set((s.economy.bids ?? []).map(b => b.player)), hurt: hurt(s), open: M.windowOpen(s), confidence: s.economy.confidence };
  s.today = today(s) + DAY;
  heal(s, s.today);
  settle(s);
  if (s.economy.fired) return 'The board has sacked you';
  if (finished(s)) return 'The season is over';
  if ((s.economy.bids ?? []).some(b => !before.bids.has(b.player))) return s.economy.news[0] ?? 'An offer has arrived';
  const now = hurt(s), back = before.hurt.find(id => !now.includes(id)), out = now.find(id => !before.hurt.includes(id));
  if (back) return `${name(s, back)} is fit again`;
  if (out) return `${name(s, out)} is injured`;
  if (before.open && !M.windowOpen(s)) return 'The transfer window has closed';
  if (before.confidence >= 25 && s.economy.confidence < 25) return 'The board is losing patience';
  if (gameToday(s)) return 'Game day';
}
