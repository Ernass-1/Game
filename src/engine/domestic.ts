// The domestic league and cup (Lithuania or Spain), played alongside the continental league.
import { makeSchedule, rankTable, type Season, type Game, type Slot, type Totals } from './season.ts';
import type { Club } from './types.ts';

export interface League { games: Game[]; stage: 'regular'|'playoffs'|'semis'|'final'|'done'; round: number; champion?: string; stats: Record<string, Totals> }
export interface Cup { games: Game[]; champion?: string }

export type Nation = 'lt'|'es';
export const NATIONS: Record<Nation, { league: string; cup: string; label: string; rounds: number }> = {
  lt: { league: 'Lithuanian League', cup: "King's Cup", label: 'Lithuania', rounds: 36 },
  es: { league: 'Spanish League', cup: 'Spanish Cup', label: 'Spain', rounds: 34 },
};
export const nation = (s: Season): Nation => s.nation ?? 'lt';
export const home = (s: Season) => NATIONS[nation(s)];
/** The Spanish cup: the best eight after the first half of the league, one game a round. */
export const ES_CUP_AFTER = 17, ES_CUP_WEEKS = [20, 21, 22];
export const LT_ROUNDS = 36, CUP_GROUP_WEEKS = [3, 5, 7, 9, 11, 13], CUP_QF_WEEKS = [15, 16], CUP_FOUR_WEEKS = [22, 23];

export const inEL = (c: Club) => !c.noEL;
export const inLKL = (c: Club) => !!c.lt && !c.lower;
/** A member of the domestic league being played. */
export const inLeague = (s: Season) => (c: Club) => (nation(s) === 'es' ? !!c.es : inLKL(c));
const me = (s: Season) => s.world.clubs.find(c => c.id === s.club)!;
/** The competition that decides the board's goal and pays the bills. */
export const primary = (s: Season): 'el'|'lt' => (s.lt && !inEL(me(s)) ? 'lt' : 'el');

export const ltStandings = (s: Season) => rankTable(s.world.clubs.filter(inLeague(s)).map(c => c.id), s.lt!.games);

/** Continental and domestic numbers added together. */
export function allStats(s: Season): Record<string, Totals> {
  const out: Record<string, Totals> = structuredClone(s.stats);
  for (const [id, t] of Object.entries(s.lt?.stats ?? {})) {
    const to = (out[id] ??= { g:0, sec:0, pts:0, reb:0, ast:0, stl:0, blk:0 });
    for (const k of Object.keys(t) as (keyof Totals)[]) to[k] += t[k];
  }
  return out;
}

export function startDomestic(s: Season) {
  // Spain is played when you coach there; otherwise Lithuania. Older careers have no Spanish clubs.
  s.nation = me(s).es && s.world.clubs.filter(c => c.es).length >= 10 ? 'es' : 'lt';
  const league = s.world.clubs.filter(inLeague(s)).map(c => c.id);
  if (!league.length) return;
  const seed = (s.seed + (s.career?.year ?? 2026) * 101) >>> 0;
  const half = makeSchedule(league, seed);
  // Ten Lithuanian clubs meet four times; eighteen Spanish clubs meet twice.
  s.lt = { games: nation(s) === 'es' ? half : [...half, ...half.map(g => ({ ...g, round: g.round + 2 * (league.length - 1) }))], stage: 'regular', round: 1, stats: {} };
  if (nation(s) === 'es') s.cup = { games: [] };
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
  const add = (round: number, home: string, away: string, series: string) => lt.games.push({ stage: lt.stage, round, home, away, series });
  if (lt.stage === 'regular') {
    if (nation(s) === 'es' && lt.round === ES_CUP_AFTER) {
      const top = ltStandings(s).map(r => r.id);
      for (const [i, [hi, lo]] of [[0, 7], [3, 4], [1, 6], [2, 5]].entries()) s.cup!.games.push({ stage: 'regular', round: ES_CUP_WEEKS[0], week: ES_CUP_WEEKS[0], home: top[hi], away: top[lo], series: `QF${i + 1}` });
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
  if (nation(s) === 'es') {
    if (!of('SF1').length) {
      const through = [1, 2, 3, 4].map(n => winner(of(`QF${n}`)[0]));
      add(ES_CUP_WEEKS[1], through[0], through[1], 'SF1', 'semis');
      add(ES_CUP_WEEKS[1], through[2], through[3], 'SF2', 'semis');
    } else if (!of('Final').length) add(ES_CUP_WEEKS[2], winner(of('SF1')[0]), winner(of('SF2')[0]), 'Final', 'final');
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
