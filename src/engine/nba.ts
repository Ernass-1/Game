// NBA playoffs: a play-in for places 7 to 10 in each conference, then best-of-seven rounds.
import { rankTable, type Season, type Game } from './season.ts';

const winner = (g: Game) => (g.hs! > g.as! ? g.home : g.away);
const loser = (g: Game) => (g.hs! > g.as! ? g.away : g.home);

export const conference = (s: Season, conf: 'E'|'W') => {
  const ids = s.world.clubs.filter(c => c.conf === conf).map(c => c.id);
  return rankTable([...new Set(s.world.clubs.filter(c => c.nat === 'nba').map(c => c.id))], s.lt!.games.filter(g => g.stage === 'regular')).filter(r => ids.includes(r.id));
};

export function progressNBA(s: Season) {
  const lt = s.lt!;
  if (lt.stage === 'done') return;
  const add = (round: number, home: string, away: string, series: string) => lt.games.push({ stage: lt.stage as Game['stage'], round, home, away, series });
  if (lt.stage === 'regular') {
    if (lt.round < Math.max(...lt.games.map(g => g.round))) return void lt.round++;
    lt.stage = 'playin'; lt.round = 1;
    for (const c of ['E', 'W'] as const) {
      const t = conference(s, c).map(r => r.id);
      add(1, t[6], t[7], `${c}-7v8`); add(1, t[8], t[9], `${c}-9v10`);
    }
    return;
  }
  const table = rankTable(s.world.clubs.filter(c => c.nat === 'nba').map(c => c.id), lt.games.filter(g => g.stage === 'regular')).map(r => r.id);
  const pair = (a: string, b: string, series: string) => { const [hi, lo] = table.indexOf(a) < table.indexOf(b) ? [a, b] : [b, a]; add(1, hi, lo, series); };
  const stage = lt.games.filter(g => g.stage === lt.stage);
  const of = (series: string) => stage.find(g => g.series === series)!;
  if (lt.stage === 'playin') {
    if (lt.round === 1) {
      lt.round = 2;
      for (const c of ['E', 'W']) add(2, loser(of(`${c}-7v8`)), winner(of(`${c}-9v10`)), `${c}-8th`);
      return;
    }
    lt.stage = 'playoffs'; lt.round = 1;
    for (const c of ['E', 'W'] as const) {
      const t = conference(s, c).map(r => r.id);
      const eight = [...t.slice(0, 6), winner(of(`${c}-7v8`)), winner(of(`${c}-8th`))];
      for (const [hi, lo] of [[0, 7], [3, 4], [1, 6], [2, 5]]) add(1, eight[hi], eight[lo], `R1-${c}${hi + 1}`);
    }
    return;
  }
  // The first two rounds share a stage; their games are numbered on so that each game keeps its own matchday.
  const current = lt.games.filter(g => g.stage === lt.stage && (lt.stage !== 'playoffs' || g.series!.startsWith(stage.some(x => x.series!.startsWith('R2')) ? 'R2' : 'R1')));
  const winners: string[] = [];
  let open = false;
  for (const series of [...new Set(current.map(g => g.series!))]) {
    const games = current.filter(g => g.series === series), [hi, lo] = [games[0].home, games[0].away];
    const wins = (id: string) => games.filter(g => g.hs !== undefined && winner(g) === id).length;
    if (wins(hi) === 4) winners.push(hi);
    else if (wins(lo) === 4) winners.push(lo);
    else {
      open = true;
      // Two at home, two away, then one each.
      const home = [hi, hi, lo, lo, hi, lo, hi][games.length];
      add(lt.round + 1, home, home === hi ? lo : hi, series);
    }
  }
  if (open) return void lt.round++;
  if (lt.stage === 'final') { lt.champion = winners[0]; lt.stage = 'done'; return; }
  if (lt.stage === 'playoffs' && current[0].series!.startsWith('R1')) {
    lt.round++;
    // Winners are listed East first, in bracket order.
    for (let i = 0; i < 8; i += 2) pair2(winners[i], winners[i + 1], `R2-${i / 2 + 1}`, lt.round);
    return;
  }
  lt.round = 1;
  if (lt.stage === 'playoffs') { lt.stage = 'semis'; pair(winners[0], winners[1], 'CF-E'); pair(winners[2], winners[3], 'CF-W'); }
  else { lt.stage = 'final'; pair(winners[0], winners[1], 'Finals'); }

  function pair2(a: string, b: string, series: string, round: number) {
    const [hi, lo] = table.indexOf(a) < table.indexOf(b) ? [a, b] : [b, a];
    add(round, hi, lo, series);
  }
}
