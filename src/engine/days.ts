// The calendar clock: the season moves on a day at a time, and games happen on their dates.
import { playNext, pending, finished, type Season } from './season.ts';
import { DAY, matchDate, today } from './clock.ts';
import * as T from './talks.ts';
import { heal } from './injuries.ts';
import * as M from './market.ts';
import type { MatchResult } from './types.ts';

export { DAY, matchDate, today };
const over = (s: Season) => finished(s) || s.stage === 'offseason' || s.economy.fired;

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

/** In the summer there are no games, but answers still take days. */
export function summerDay(s: Season): string[] {
  if (s.stage !== 'offseason') return [];
  s.today = today(s) + DAY;
  return T.resolve(s);
}

/**
 * Moves on one day. Returns why the manager should stop and look, or nothing to carry on.
 * Given `onGame`, the assistant plays your games instead of stopping for them.
 */
export function advanceDay(s: Season, onGame?: (r: MatchResult) => void): string | undefined {
  if (over(s)) return 'The season is over';
  const playing = gameToday(s);
  if (playing && !onGame) return 'Game day';
  const before = { bids: new Set((s.economy.bids ?? []).map(b => b.player)), hurt: hurt(s), open: M.windowOpen(s), confidence: s.economy.confidence };
  // A game day is spent playing; any other is spent getting to tomorrow.
  if (playing) { const r = playToday(s); if (r) onGame!(r); }
  else { s.today = today(s) + DAY; heal(s, s.today); settle(s); }
  const said = T.resolve(s);
  if (s.economy.fired) return 'The board has sacked you';
  if (finished(s)) return 'The season is over';
  if ((s.economy.bids ?? []).some(b => !before.bids.has(b.player))) return s.economy.news[0] ?? 'An offer has arrived';
  if (said.length) return said[0];
  const now = hurt(s), back = before.hurt.find(id => !now.includes(id)), out = now.find(id => !before.hurt.includes(id));
  if (back) return `${name(s, back)} is fit again`;
  if (out) return `${name(s, out)} is injured`;
  if (before.open && !M.windowOpen(s)) return 'The transfer window has closed';
  if (before.confidence >= 25 && s.economy.confidence < 25) return 'The board is losing patience';
  if (!onGame && gameToday(s)) return 'Game day';
}
