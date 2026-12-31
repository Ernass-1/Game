import { progressNBA } from './nba.ts';
// The domestic league and cup, played alongside the continental league.
import { makeSchedule, rankTable, type Season, type Game, type Slot, type Totals } from './season.ts';
import type { Club } from './types.ts';

export interface League { games: Game[]; stage: 'regular'|'playin'|'playoffs'|'semis'|'final'|'done'; round: number; champion?: string; stats: Record<string, Totals> }
export interface Cup { games: Game[]; champion?: string }

export type Nation = 'lt'|'es'|'fr'|'gr'|'tr'|'it'|'adr'|'de'|'il'|'pl'|'au'|'jp'|'cn'|'nba'|'int';
export const NATIONS: Record<Nation, { league: string; cup: string; label: string }> = {
  lt: { league: 'Lithuanian League', cup: "King's Cup", label: 'Lithuania' },
  es: { league: 'Spanish League', cup: 'Spanish Cup', label: 'Spain' },
  fr: { league: 'French League', cup: 'French Cup', label: 'France' },
  gr: { league: 'Greek League', cup: 'Greek Cup', label: 'Greece' },
  tr: { league: 'Turkish League', cup: 'Turkish Cup', label: 'Turkey' },
  it: { league: 'Italian League', cup: 'Italian Cup', label: 'Italy' },
  adr: { league: 'Adriatic League', cup: 'Adriatic Super Cup', label: 'Adriatic' },
  de: { league: 'German League', cup: 'German Cup', label: 'Germany' },
  il: { league: 'Israeli League', cup: 'Israeli Cup', label: 'Israel' },
  pl: { league: 'Polish League', cup: 'Polish Cup', label: 'Poland' },
  au: { league: 'Australian League', cup: 'Australian Cup', label: 'Australia' },
  jp: { league: 'Japanese League', cup: "Emperor's Cup", label: 'Japan' },
  cn: { league: 'Chinese League', cup: 'Chinese Cup', label: 'China' },
  // Clubs from countries with too few teams here for a league of their own play each other in this one.
  int: { league: 'International League', cup: 'International Cup', label: 'International' },
  nba: { league: 'NBA', cup: 'NBA Cup', label: 'NBA' },
};
export const nation = (s: Season): Nation => s.nation ?? 'lt';
/** The domestic league a club belongs to, if it is in the game. */
export const clubNation = (c: Club): Nation | undefined => c.nat ?? (c.es ? 'es' : c.lt ? 'lt' : undefined);
/** Where a club plays at home: its own country, or Lithuania when that league is not in the game. */
export const nationFor = (clubs: Club[], c: Club): Nation => {
  const n = clubNation(c);
  return n && clubs.filter(x => clubNation(x) === n).length >= 8 ? n : 'lt';
};
/** Ten Lithuanian clubs meet four times; other leagues are a double round robin. */
export const home = (s: Season) => ({ ...NATIONS[nation(s)], rounds: nation(s) === 'lt' ? LT_ROUNDS : nation(s) === 'nba' ? NBA_ROUNDS : 2 * (s.world.clubs.filter(inLeague(s)).length - 1) });
/** Outside Lithuania the cup is for the best eight after the first half of the league. */
export const cupAfter = (s: Season) => home(s).rounds / 2;
export const LT_ROUNDS = 36, NBA_ROUNDS = 82, CUP_GROUP_WEEKS = [3, 5, 7, 9, 11, 13], CUP_QF_WEEKS = [15, 16], CUP_FOUR_WEEKS = [22, 23];

export const inEL = (c: Club) => !c.noEL;
/**
 * A club you can manage: it needs a main competition to be judged by. Clubs that only visit the
 * EuroCup or Champions League, with no league of their own in the game, are opponents only.
 */
export const playable = (c: Club) => !c.lower && (inEL(c) || !!clubNation(c));
export const inLKL = (c: Club) => !!c.lt && !c.lower;
/** A member of the domestic league being played. */
export const inLeague = (s: Season) => (c: Club) => (nation(s) === 'lt' ? inLKL(c) : clubNation(c) === nation(s));
const me = (s: Season) => s.world.clubs.find(c => c.id === s.club)!;
/** The competition that decides the board's goal and pays the bills. */
export const primary = (s: Season): 'el'|'lt' => (s.lt && !inEL(me(s)) ? 'lt' : 'el');

export const ltStandings = (s: Season) => rankTable(s.world.clubs.filter(inLeague(s)).map(c => c.id), s.lt!.games);

/** Continental and domestic numbers added together. */
export function allStats(s: Season): Record<string, Totals> {
  const out: Record<string, Totals> = structuredClone(s.stats);
  for (const [id, t] of [...Object.entries(s.lt?.stats ?? {}), ...Object.entries(s.ec?.stats ?? {}), ...Object.entries(s.cl?.stats ?? {})]) {
    const to = (out[id] ??= { g:0, sec:0, pts:0, reb:0, ast:0, stl:0, blk:0 });
    for (const k of Object.keys(t) as (keyof Totals)[]) to[k] += t[k];
  }
  return out;
}

export function startDomestic(s: Season) {
  s.nation = nationFor(s.world.clubs, me(s));
  const league = s.world.clubs.filter(inLeague(s)).map(c => c.id);
  if (!league.length) return;
  const seed = (s.seed + (s.career?.year ?? 2026) * 101) >>> 0;
  const half = makeSchedule(league, seed);
  s.lt = { games: nation(s) === 'lt' ? [...half, ...half.map(g => ({ ...g, round: g.round + 2 * (league.length - 1) }))] : nation(s) === 'nba' ? [...half, ...half.filter(g => g.round <= NBA_ROUNDS - 2 * (league.length - 1)).map(g => ({ ...g, round: g.round + 2 * (league.length - 1) }))] : half, stage: 'regular', round: 1, stats: {} };
  if (nation(s) !== 'lt') s.cup = { games: [] };
  else {
    // Cup qualifying: the three weakest league clubs and the lower division guests play a group.
    const weakest = s.world.clubs.filter(inLKL).sort((a, b) => a.strength - b.strength).slice(0, 3);
    const group = [...weakest, ...s.world.clubs.filter(c => c.lower)].map(c => c.id);
    s.cup = { games: makeSchedule(group, seed + 1).map(g => ({ ...g, series: 'Group', week: CUP_GROUP_WEEKS[g.round - 1] })) };
  }
  s.week = 1;
  s.slot = inEL(me(s)) ? 'el' : 'lt';
}

export function domesticPending(s: Season, slot: Slot): Game[] {
  if (slot === 'lt') return s.lt!.games.filter(g => g.stage === s.lt!.stage && g.round === s.lt!.round && g.hs === undefined);
  return s.cup!.games.filter(g => g.week === s.week && g.hs === undefined);
}

const winner = (g: Game) => (g.hs! > g.as! ? g.home : g.away);

function progressLeague(s: Season) {
  const lt = s.lt!;
  if (nation(s) === 'nba') return progressNBA(s);
  const add = (round: number, home: string, away: string, series: string) => lt.games.push({ stage: lt.stage, round, home, away, series });
  if (lt.stage === 'regular') {
    const after = cupAfter(s), week = after + 3;
    if (nation(s) !== 'lt' && lt.round === after) {
      const top = ltStandings(s).map(r => r.id);
      for (const [i, [hi, lo]] of [[0, 7], [3, 4], [1, 6], [2, 5]].entries()) s.cup!.games.push({ stage: 'regular', round: week, week, home: top[hi], away: top[lo], series: `QF${i + 1}` });
    }
    if (lt.round < home(s).rounds) return void lt.round++;
    const top = ltStandings(s).map(r => r.id);
    lt.stage = 'playoffs'; lt.round = 1;
    for (const [hi, lo] of [[0, 7], [3, 4], [1, 6], [2, 5]]) add(1, top[hi], top[lo], `${hi + 1}v${lo + 1}`);
    return;
  }
  if (lt.stage === 'done') return;
  // Quarterfinals are best of three, later series best of five; the higher seed hosts games 1, 3 and 5.
  const need = lt.stage === 'playoffs' ? 2 : 3;
  const keys = [...new Set(lt.games.filter(g => g.stage === lt.stage).map(g => g.series!))];
  const winners: string[] = [];
  let open = false;
  for (const key of keys) {
    const games = lt.games.filter(g => g.stage === lt.stage && g.series === key), [hi, lo] = [games[0].home, games[0].away];
    const wins = (id: string) => games.filter(g => g.hs !== undefined && winner(g) === id).length;
    if (wins(hi) === need) winners.push(hi);
    else if (wins(lo) === need) winners.push(lo);
    else { open = true; const home = lt.round % 2 ? lo : hi; add(lt.round + 1, home, home === hi ? lo : hi, key); }
  }
  if (open) return void lt.round++;
  // Seeds decide who hosts in the next round.
  const seed = ltStandings(s).map(r => r.id);
  const pair = (a: string, b: string, key: string) => { const [hi, lo] = seed.indexOf(a) < seed.indexOf(b) ? [a, b] : [b, a]; add(1, hi, lo, key); };
  lt.round = 1;
  if (lt.stage === 'playoffs') { lt.stage = 'semis'; pair(winners[0], winners[1], 'SF1'); pair(winners[2], winners[3], 'SF2'); }
  else if (lt.stage === 'semis') { lt.stage = 'final'; pair(winners[0], winners[1], 'Final'); }
  else { lt.champion = winners[0]; lt.stage = 'done'; }
}

function progressCup(s: Season) {
  const cup = s.cup!;
  if (cup.games.some(g => g.hs === undefined)) return;
  const of = (series: string) => cup.games.filter(g => g.series === series);
  const add = (week: number, home: string, away: string, series: string, stage: Game['stage'] = 'regular') => cup.games.push({ stage, round: week, week, home, away, series });
  if (nation(s) !== 'lt') {
    const week = cupAfter(s) + 3;
    if (!of('SF1').length) {
      const through = [1, 2, 3, 4].map(n => winner(of(`QF${n}`)[0]));
      add(week + 1, through[0], through[1], 'SF1', 'semis');
      add(week + 1, through[2], through[3], 'SF2', 'semis');
    } else if (!of('Final').length) add(week + 2, winner(of('SF1')[0]), winner(of('SF2')[0]), 'Final', 'final');
    else cup.champion = winner(of('Final')[0]);
  } else if (!of('QF1').length) {
    const group = of('Group');
    const best = rankTable([...new Set(group.flatMap(g => [g.home, g.away]))], group)[0].id;
    // Seeded by the league table after every club has met once. A lower division winner is seeded last.
    const seed = rankTable(s.world.clubs.filter(inLKL).map(c => c.id), s.lt!.games.filter(g => g.round <= 9)).map(r => r.id);
    const out = new Set(group.flatMap(g => [g.home, g.away]).filter(id => id !== best));
    const eight = seed.filter(id => !out.has(id));
    if (!eight.includes(best)) eight.push(best);
    for (const [i, [hi, lo]] of [[0, 7], [3, 4], [1, 6], [2, 5]].entries()) {
      add(CUP_QF_WEEKS[0], eight[lo], eight[hi], `QF${i + 1}`);
      add(CUP_QF_WEEKS[1], eight[hi], eight[lo], `QF${i + 1}`);
    }
  } else if (!of('SF1').length) {
    // Two legs on aggregate; if level, the higher seed (host of the second leg) goes through.
    const through = [1, 2, 3, 4].map(n => {
      const [a, b] = of(`QF${n}`);
      return b.hs! + a.as! >= b.as! + a.hs! ? b.home : b.away;
    });
    add(CUP_FOUR_WEEKS[0], through[0], through[1], 'SF1', 'semis');
    add(CUP_FOUR_WEEKS[0], through[2], through[3], 'SF2', 'semis');
  } else if (!of('Final').length) {
    add(CUP_FOUR_WEEKS[1], winner(of('SF1')[0]), winner(of('SF2')[0]), 'Final', 'final');
  } else cup.champion = winner(of('Final')[0]);
}

export const progressDomestic = (s: Season, slot: Slot) => (slot === 'lt' ? progressLeague(s) : progressCup(s));
