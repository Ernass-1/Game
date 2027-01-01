// Plays a sample of games and adds up what happened, for tuning and for the balance tests.
import { simulateMatch } from '../src/engine/match.ts';
import { Rng } from '../src/engine/rng.ts';
import type { Club } from '../src/engine/types.ts';

export function measure(clubs: Club[], games: number, seed = 1) {
  const rng = new Rng(seed), sum: Record<string, number> = {};
  let ot = 0, homeWins = 0, margin = 0, blowouts = 0;
  // How often the better squad wins, by how much better it is.
  const gaps = [0, 3, 8, 15].map(from => ({ from, games: 0, won: 0 }));
  for (let i = 0; i < games; i++) {
    const h = rng.pick(clubs);
    let a = rng.pick(clubs);
    while (a === h) a = rng.pick(clubs);
    const m = simulateMatch(h, a, { seed: rng.int(1, 2 ** 30), log: false });
    const [x, y] = m.teams, homeWon = x.score > y.score, gap = h.strength - a.strength;
    if (x.quarters.length > 4) ot++;
    if (homeWon) homeWins++;
    margin += Math.abs(x.score - y.score);
    if (Math.abs(x.score - y.score) >= 25) blowouts++;
    const band = [...gaps].reverse().find(g => Math.abs(gap) >= g.from)!;
    if (gap !== 0) { band.games++; if (homeWon === gap > 0) band.won++; }
    for (const t of m.teams) for (const l of t.lines) for (const [k, v] of Object.entries(l)) if (typeof v === 'number') sum[k] = (sum[k] ?? 0) + v;
  }
  const per = (k: string) => sum[k] / (games * 2);
  return {
    pts: per('pts'), reb: per('oreb') + per('dreb'), oreb: per('oreb'), ast: per('ast'), stl: per('stl'), blk: per('blk'), tov: per('tov'), pf: per('pf'),
    a2: per('a2'), p2: sum.m2 / sum.a2, a3: per('a3'), p3: sum.m3 / sum.a3, fta: per('fta'), pft: sum.ftm / sum.fta,
    minutes: sum.sec / (games * 2) / 60, ot: ot / games, homeWins: homeWins / games, margin: margin / games, blowouts: blowouts / games,
    better: gaps.map(g => ({ from: g.from, games: g.games, share: g.games ? g.won / g.games : 0 })),
  };
}
