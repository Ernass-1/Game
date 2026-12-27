import db from '../src/data/database.json' with { type: 'json' };
import { simulateMatch } from '../src/engine/match.ts';
import type { Database } from '../src/engine/types.ts';
const clubs = (db as Database).clubs;
// Real 2026-27 EuroLeague team averages (mean of the 19 rows retrieved)
const target: Record<string, number> = { pts:86.9, reb:36.0, ast:19.4, stl:6.5, blk:2.5, tov:12.8, pf:21.5, a2:38.4, p2:.546, a3:27.6, p3:.362, fta:19.8, pft:.767, oreb:11.6 };
const t: Record<string, number> = {}; let games = 0, ot = 0, homeW = 0; const wins: Record<string, number> = {};
for (let r = 0; r < 12; r++) for (const h of clubs) for (const a of clubs) if (h !== a) {
  const m = simulateMatch(h, a, { seed: ++games * 7919, log: false });
  if (m.teams[0].quarters.length > 4) ot++;
  const hw = m.teams[0].score > m.teams[1].score; if (hw) homeW++;
  wins[hw ? h.id : a.id] = (wins[hw ? h.id : a.id] ?? 0) + 1;
  for (const s of m.teams) for (const l of s.lines) for (const [k, v] of Object.entries(l)) if (typeof v === 'number') t[k] = (t[k] ?? 0) + v;
}
const n = games * 2, g = (k: string) => t[k] / n;
const got: Record<string, number> = { pts:g('pts'), reb:g('oreb')+g('dreb'), ast:g('ast'), stl:g('stl'), blk:g('blk'), tov:g('tov'), pf:g('pf'), a2:g('a2'), p2:t.m2/t.a2, a3:g('a3'), p3:t.m3/t.a3, fta:g('fta'), pft:t.ftm/t.fta, oreb:g('oreb') };
for (const k in target) console.log(k.padEnd(5), got[k].toFixed(3).padStart(8), 'real', target[k]);
console.log('games', games, 'OT', (ot/games).toFixed(3), 'homeWin', (homeW/games).toFixed(3), 'min/team', (t.sec/n/60).toFixed(1));
console.log(clubs.map(c => `${c.short}:${c.strength}=${(wins[c.id]/(12*38)*100).toFixed(0)}%`).join(' '));
