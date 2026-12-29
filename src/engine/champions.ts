// The Champions League: groups of four, a play-in, a second group stage, quarterfinals and a Final Four.
import { makeSchedule, rankTable, type Season, type Game } from './season.ts';
import { Rng } from './rng.ts';

export const CL_NAMES = { playin: 'play-in', playoffs: 'quarterfinal', semis: 'semifinal', final: 'final' } as const;
const SECOND = ['I', 'J', 'K', 'L'];

export function startChampions(s: Season) {
  delete s.cl;
  const ids = s.world.clubs.filter(c => c.cl).map(c => c.id).slice(0, 32);
  if (ids.length < 32) return;
  const seed = (s.seed + (s.career?.year ?? 2026) * 521) >>> 0, rng = new Rng(seed);
  for (let i = ids.length - 1; i > 0; i--) { const j = rng.int(0, i); [ids[i], ids[j]] = [ids[j], ids[i]]; }
  const games = Array.from({ length: 8 }, (_, g) => makeSchedule(ids.slice(g * 4, g * 4 + 4), seed + g).map(x => ({ ...x, series: 'ABCDEFGH'[g] }))).flat();
  s.cl = { games, stage: 'regular', round: 1, stats: {} };
}

export const championsPending = (s: Season): Game[] => (s.cl?.games ?? []).filter(g => g.stage === s.cl!.stage && g.round === s.cl!.round && g.hs === undefined);

const table = (games: Game[]) => rankTable([...new Set(games.flatMap(g => [g.home, g.away]))], games);
const groupGames = (s: Season, name: string) => s.cl!.games.filter(g => g.series === (SECOND.includes(name) ? `R16-${name}` : name));

/** The tables of the stage being played: the first groups, or the last sixteen once it is drawn. */
export function championsGroups(s: Season) {
  const second = s.cl!.games.some(g => g.series!.startsWith('R16'));
  return (second ? SECOND : [...'ABCDEFGH']).map(name => ({ title: `group ${name}`, through: second ? 2 : 1, rows: table(groupGames(s, name)) }));
}

export function championsStage(s: Season): string {
  const { stage, round } = s.cl!;
  if (stage === 'regular') return `group stage, round ${round}`;
  if (stage === 'playoffs') return round <= 6 ? `round of 16, game ${round}` : `quarterfinals, game ${round - 6}`;
  return stage === 'playin' ? `play-in, game ${round}` : stage === 'semis' ? 'semifinals' : stage === 'final' ? 'final' : 'over';
}

const winner = (g: Game) => (g.hs! > g.as! ? g.home : g.away);

/** Plays on best-of-three series; returns their winners, or nothing while a decider is still needed. */
function bestOfThree(s: Season, games: Game[], first: number): string[] | undefined {
  const cl = s.cl!, winners: string[] = [];
  let open = false;
  for (const series of [...new Set(games.map(g => g.series!))]) {
    const own = games.filter(g => g.series === series), [hi, lo] = [own[0].home, own[0].away];
    const wins = (id: string) => own.filter(g => g.hs !== undefined && winner(g) === id).length;
    if (wins(hi) === 2) winners.push(hi);
    else if (wins(lo) === 2) winners.push(lo);
    else {
      open = true;
      const home = cl.round - first === 0 ? lo : hi;
      cl.games.push({ stage: cl.stage as Game['stage'], round: cl.round + 1, home, away: home === hi ? lo : hi, series });
    }
  }
  return open ? undefined : winners;
}

export function progressChampions(s: Season) {
  const cl = s.cl!;
  if (cl.stage === 'done') return;
  const add = (stage: Game['stage'], round: number, home: string, away: string, series: string) => cl.games.push({ stage, round, home, away, series });
  if (cl.stage === 'regular') {
    if (cl.round < 6) return void cl.round++;
    const rows = [...'ABCDEFGH'].map(n => table(groupGames(s, n)));
    cl.stage = 'playin'; cl.round = 1;
    rows.forEach((r, i) => add('playin', 1, r[1].id, r[2].id, `PI${i + 1}`));
    return;
  }
  if (cl.stage === 'playin') {
    const winners = bestOfThree(s, cl.games.filter(g => g.stage === 'playin'), 1);
    if (!winners) return void cl.round++;
    const first = [...'ABCDEFGH'].map(n => table(groupGames(s, n))[0].id);
    cl.stage = 'playoffs'; cl.round = 1;
    SECOND.forEach((name, i) => {
      // Two group winners and two play-in winners from other groups.
      const four = [first[i * 2], first[i * 2 + 1], winners[(i * 2 + 3) % 8], winners[(i * 2 + 6) % 8]];
      for (const g of makeSchedule(four, s.seed + i + 40)) add('playoffs', g.round, g.home, g.away, `R16-${name}`);
    });
    return;
  }
  if (cl.stage === 'playoffs') {
    if (cl.round < 6) return void cl.round++;
    if (cl.round === 6) {
      const [i, j, k, l] = SECOND.map(n => table(groupGames(s, n)).map(r => r.id));
      cl.round = 7;
      [[i[0], j[1]], [k[0], l[1]], [j[0], i[1]], [l[0], k[1]]].forEach(([hi, lo], n) => add('playoffs', 7, hi, lo, `QF${n + 1}`));
      return;
    }
    const winners = bestOfThree(s, cl.games.filter(g => g.series!.startsWith('QF')), 7);
    if (!winners) return void cl.round++;
    cl.stage = 'semis'; cl.round = 1;
    add('semis', 1, winners[0], winners[1], 'SF1'); add('semis', 1, winners[2], winners[3], 'SF2');
    return;
  }
  const games = cl.games.filter(g => g.stage === cl.stage);
  if (cl.stage === 'semis') { cl.stage = 'final'; add('final', 1, winner(games[0]), winner(games[1]), 'Final'); }
  else { cl.champion = winner(games[0]); cl.stage = 'done'; }
}
