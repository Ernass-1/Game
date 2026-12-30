// Puts dates on the season's matchdays.
import { ROUNDS, slotOrder as order, type Season, type Game, type Slot } from './season.ts';
import { primary, nation } from './domestic.ts';

const DAY = 86_400_000;
/** Matchdays come in cycles of five days, so that a season runs from late September to May. */
const CYCLE = 5;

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
  const offset = slot === 'el' || slot === 'ec' || slot === 'cl' || nation(s) === 'nba' ? 0 : slot === 'cup' ? 1 : primary(s) === 'el' ? 3 : -2;
  return (nation(s) === 'nba' ? Date.UTC(s.career.year, 9, 20) : Date.UTC(s.career.year, 8, 24)) + ((cycleOf(s, slot, g) - 1) * (nation(s) === 'nba' ? 2 : CYCLE) + offset) * DAY;
}

export interface Fixture { date: number; slot: Slot; game: Game }
/** Every game the club has played or is due to play, in date order. */
export function fixtures(s: Season): Fixture[] {
  const of = (slot: Slot, games: Game[]) => games.filter(g => g.home === s.club || g.away === s.club).map(game => ({ date: gameDate(s, slot, game), slot, game }));
  return [...of('el', s.games), ...of('ec', s.ec?.games ?? []), ...of('cl', s.cl?.games ?? []), ...of('lt', s.lt?.games ?? []), ...of('cup', s.cup?.games ?? [])].sort((a, b) => a.date - b.date);
}

/** The club's next game, which may be several matchdays away. */
export const nextFixture = (s: Season): Fixture | undefined => fixtures(s).find(f => f.game.hs === undefined);
