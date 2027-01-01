// Plays a career for many seasons without a human, and reports how the world holds up.
import db from '../src/data/database.json' with { type: 'json' };
import type { Database } from '../src/engine/types.ts';
import { newSeason, playRound, finished, type Season } from '../src/engine/season.ts';
import * as C from '../src/engine/career.ts';
import * as M from '../src/engine/market.ts';

const d = db as unknown as Database;
const mean = (a: number[]) => a.reduce((t, v) => t + v, 0) / (a.length || 1);

export function snapshot(s: Season) {
  const clubs = s.world.clubs, players = clubs.flatMap(c => c.players);
  const top = clubs.map(c => mean(c.players.map(p => M.overall(p)).sort((a, b) => b - a).slice(0, 10)));
  return {
    year: s.career.year, players: players.length, free: s.world.freeAgents?.length ?? 0,
    minRoster: Math.min(...clubs.map(c => c.players.length)), maxRoster: Math.max(...clubs.map(c => c.players.length)),
    age: mean(players.map(p => p.age)), oldest: Math.max(...players.map(p => p.age)), squad: mean(top), best: Math.max(...top), worst: Math.min(...top),
    stars: players.filter(p => M.overall(p) >= 80).length, cash: s.economy.cash, payroll: M.payroll(s), budget: s.economy.salaryBudget,
    ids: players.length - new Set(players.map(p => p.id)).size, size: JSON.stringify(s).length,
  };
}

/** One full season and the summer after it. */
export function year(s: Season) {
  let n = 0;
  while (!finished(s)) { s.economy.confidence = 60; s.economy.fired = false; playRound(s); if (++n > 3000) throw new Error('the season never ends'); }
  C.startOffseason(s);
  if (!C.startNextSeason(s, d)) { s.economy.fired = false; if (!C.startNextSeason(s, d)) throw new Error('the next season would not start: ' + s.career.report.join(' ')); }
}

if (process.argv[1]?.endsWith('seasons.ts')) {
  const s = newSeason(d, process.argv[3] ?? 'tgal', 7);
  console.log(snapshot(s));
  for (let i = 1; i <= Number(process.argv[2] ?? 10); i++) {
    const t = Date.now(); year(s);
    const x = snapshot(s);
    console.log(i, Object.entries(x).map(([k, v]) => `${k}=${typeof v === 'number' && !Number.isInteger(v) ? v.toFixed(1) : v}`).join(' '), `${((Date.now() - t) / 1000).toFixed(0)}s`);
  }
}
