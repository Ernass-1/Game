// The EuroCup: groups, then best-of-three knockout rounds up to the final.
import { makeSchedule, rankTable, type Season, type Game } from './season.ts';
import { Rng } from './rng.ts';

export const EC_STAGES = { regular: 'group stage', playin: 'round of 16', playoffs: 'quarterfinals', semis: 'semifinals', final: 'final', done: 'over' } as const;

export function startEuroCup(s: Season) {
  delete s.ec;
  const ids = s.world.clubs.filter(c => c.ec).map(c => c.id);
  const count = ids.length >= 30 ? 4 : ids.length >= 16 ? 2 : 0;
  if (!count) return;
  const seed = (s.seed + (s.career?.year ?? 2026) * 373) >>> 0, rng = new Rng(seed);
  for (let i = ids.length - 1; i > 0; i--) { const j = rng.int(0, i); [ids[i], ids[j]] = [ids[j], ids[i]]; }
  const games: Game[] = [];
  for (let g = 0; g < count; g++) {
    const series = 'ABCD'[g];
    games.push(...makeSchedule(ids.filter((_, i) => i % count === g), seed + g).map(x => ({ ...x, series })));
  }
  s.ec = { games, stage: 'regular', round: 1, stats: {} };
}

export const euroPending = (s: Season): Game[] => (s.ec?.games ?? []).filter(g => g.stage === s.ec!.stage && g.round === s.ec!.round && g.hs === undefined);

/** The group tables, in order A, B, C, D. */
export function euroGroups(s: Season) {
  const group = s.ec!.games.filter(g => g.stage === 'regular');
  return [...new Set(group.map(g => g.series!))].sort().map(name => {
    const games = group.filter(g => g.series === name);
    return { name, rows: rankTable([...new Set(games.flatMap(g => [g.home, g.away]))], games) };
  });
}

const winner = (g: Game) => (g.hs! > g.as! ? g.home : g.away);

export function progressEuroCup(s: Season) {
  const ec = s.ec!;
  if (ec.stage === 'done') return;
  if (ec.stage === 'regular') {
    if (ec.round < Math.max(...ec.games.map(g => g.round))) return void ec.round++;
    const g = euroGroups(s).map(x => x.rows.map(r => r.id));
    // Group winners meet the fourth of the neighbouring group, second meets third.
    const pairs: [string, string][] = g.length === 4
      ? [[g[0][0], g[1][3]], [g[2][1], g[3][2]], [g[1][0], g[0][3]], [g[3][1], g[2][2]], [g[2][0], g[3][3]], [g[0][1], g[1][2]], [g[3][0], g[2][3]], [g[1][1], g[0][2]]]
      : [[g[0][0], g[1][3]], [g[1][1], g[0][2]], [g[1][0], g[0][3]], [g[0][1], g[1][2]]];
    ec.stage = g.length === 4 ? 'playin' as typeof ec.stage : 'playoffs';
    ec.round = 1;
    pairs.forEach(([hi, lo], i) => ec.games.push({ stage: ec.stage, round: 1, home: hi, away: lo, series: `${ec.stage}${i + 1}` }));
    return;
  }
  const games = ec.games.filter(g => g.stage === ec.stage);
  const winners: string[] = [];
  let open = false;
  for (const series of [...new Set(games.map(g => g.series!))]) {
    const own = games.filter(g => g.series === series), [hi, lo] = [own[0].home, own[0].away];
    const wins = (id: string) => own.filter(g => g.hs !== undefined && winner(g) === id).length;
    if (wins(hi) === 2) winners.push(hi);
    else if (wins(lo) === 2) winners.push(lo);
    else {
      open = true;
      const home = ec.round === 1 ? lo : hi;
      ec.games.push({ stage: ec.stage, round: ec.round + 1, home, away: home === hi ? lo : hi, series });
    }
  }
  if (open) return void ec.round++;
  if (ec.stage === 'final') { ec.champion = winners[0]; ec.stage = 'done'; return; }
  // The club with the better group record hosts the first game of the next round.
  const record = new Map(euroGroups(s).flatMap(g => g.rows.map((r, i) => [r.id, r.w * 1000 + (r.pf - r.pa) - i] as const)));
  const next = (ec.stage as string) === 'playin' ? 'playoffs' : ec.stage === 'playoffs' ? 'semis' : 'final';
  ec.stage = next; ec.round = 1;
  for (let i = 0; i < winners.length; i += 2) {
    const [hi, lo] = [winners[i], winners[i + 1]].sort((a, b) => record.get(b)! - record.get(a)!);
    ec.games.push({ stage: next, round: 1, home: hi, away: lo, series: `${next}${i / 2 + 1}` });
  }
}
