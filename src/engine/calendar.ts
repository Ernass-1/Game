// Puts dates on the season's matchdays.
import { ROUNDS, type Season, type Game, type Slot } from './season.ts';
import { primary } from './domestic.ts';

const DAY = 86_400_000;
/** Matchdays come in cycles of five days, so that a season runs from late September to May. */
const CYCLE = 5;

/** The order the competitions are played in within one cycle. */
const order = (s: Season): Slot[] => (primary(s) === 'el' ? ['el','cup','lt'] : ['lt','el','cup']);

function cycleOf(s: Season, slot: Slot, g: Game): number {
  if (g.week) return g.week;
  if (g.stage === 'regular') return g.round;
  // A later round that has been drawn but not played yet.
  if (g.hs === undefined && s.week) return order(s).indexOf(slot) >= order(s).indexOf(s.slot!) ? s.week : s.week + 1;
  // Careers started before dates were recorded.
  return g.stage === 'playin' ? ROUNDS + g.round : g.stage === 'playoffs' ? ROUNDS + 2 + g.round : g.stage === 'semis' ? ROUNDS + 8 : ROUNDS + 9;
}

/** Midnight UTC of the day a game is played. */
export function gameDate(s: Season, slot: Slot, g: Game): number {
  const offset = slot === 'el' ? 0 : slot === 'cup' ? 1 : primary(s) === 'el' ? 3 : -2;
  return Date.UTC(s.career.year, 8, 24) + ((cycleOf(s, slot, g) - 1) * CYCLE + offset) * DAY;
}

export interface Fixture { date: number; slot: Slot; game: Game }
/** Every game the club has played or is due to play, in date order. */
export function fixtures(s: Season): Fixture[] {
  const of = (slot: Slot, games: Game[]) => games.filter(g => g.home === s.club || g.away === s.club).map(game => ({ date: gameDate(s, slot, game), slot, game }));
  return [...of('el', s.games), ...of('lt', s.lt?.games ?? []), ...of('cup', s.cup?.games ?? [])].sort((a, b) => a.date - b.date);
}
