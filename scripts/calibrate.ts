// Prints what the match engine produces against real averages, one competition at a time.
import db from '../src/data/database.json' with { type: 'json' };
import type { Database } from '../src/engine/types.ts';
import { inEL, clubNation, NATIONS } from '../src/engine/domestic.ts';
import { measure } from './measure.ts';

const clubs = (db as unknown as Database).clubs, games = Number(process.argv[2] ?? 3000);
// Usage: npm run calibrate [games per competition] [competition name]
// NBA 2025-26: 115.6 pts, 43.8 reb, 11.4 oreb, 26.7 ast, 8.4 stl, 4.8 blk, 14.5 tov, about 20 pf, 37.0 threes at .360, 23.5 fta at .783.
// Real 2026-27 EuroLeague team averages (mean of the 19 rows retrieved)
const target: Record<string, number> = { pts: 86.9, reb: 36.0, oreb: 11.6, ast: 19.4, stl: 6.5, blk: 2.5, tov: 12.8, pf: 21.5, a2: 38.4, p2: .546, a3: 27.6, p3: .362, fta: 19.8, pft: .767 };
const groups = [['EuroLeague', clubs.filter(inEL)] as const,
  ...Object.entries(NATIONS).map(([key, n]) => [n.league, clubs.filter(c => !c.lower && clubNation(c) === key)] as const)].filter(g => g[1].length > 1 && (!process.argv[3] || g[0] === process.argv[3]));
for (const [name, list] of groups) {
  const m = measure(list, games) as unknown as Record<string, number> & { better: { from: number; games: number; share: number }[] };
  console.log(`\n${name} (${list.length} clubs, strength ${Math.min(...list.map(c => c.strength))}-${Math.max(...list.map(c => c.strength))})`);
  console.log(Object.keys(target).map(k => `${k} ${m[k].toFixed(k.startsWith('p') && k !== 'pts' && k !== 'pf' ? 3 : 1)}${name === 'EuroLeague' ? ` (${target[k]})` : ''}`).join('  '));
  console.log(`overtime ${(m.ot * 100).toFixed(1)}%  home wins ${(m.homeWins * 100).toFixed(1)}%  margin ${m.margin.toFixed(1)}  25+ blowouts ${(m.blowouts * 100).toFixed(1)}%`);
  console.log('better squad wins: ' + m.better.filter(b => b.games).map(b => `gap ${b.from}+ ${(b.share * 100).toFixed(0)}% of ${b.games}`).join(', '));
}
