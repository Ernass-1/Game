import { test } from 'node:test';
import assert from 'node:assert/strict';
import db from '../src/data/database.json' with { type: 'json' };
import { newSeason, playRound, finished, standings, makeSchedule, ROUNDS } from '../src/engine/season.ts';
import { simulateMatch, defaultLineup } from '../src/engine/match.ts';
import type { Database } from '../src/engine/types.ts';
const d = db as Database, ids = d.clubs.filter(c => !c.noEL).map(c => c.id);

test('schedule: each club plays every other home and away, once per round', () => {
  const games = makeSchedule(ids, 3);
  assert.equal(games.length, 380);
  assert.equal(new Set(games.map(g => g.home + g.away)).size, 380);
  for (let r = 1; r <= ROUNDS; r++) assert.equal(new Set(games.filter(g => g.round === r).flatMap(g => [g.home, g.away])).size, 20);
});

test('whole seasons finish with a valid champion, and survive saving', () => {
  for (let seed = 1; seed <= 5; seed++) {
    let s = newSeason(d, ids[seed % 20], seed), steps = 0;
    while (!finished(s)) {
      playRound(s);
      // Reloading is slow, so the first season does it every day and the rest now and then.
      if (seed === 1 || steps % 10 === 0) s = JSON.parse(JSON.stringify(s));
      assert.ok(++steps < 140);
      if (s.economy.fired) s.economy.fired = false; // keep going for this test
    }
    const table = standings(s);
    assert.equal(table.reduce((n, r) => n + r.w, 0), 380);
    assert.ok(table.every(r => r.w + r.l === ROUNDS));
    assert.ok(s.seeds.includes(s.champion!));
    const po = s.games.filter(g => g.stage === 'playoffs');
    assert.ok(po.length >= 12 && po.length <= 20);
    assert.equal(s.games.filter(g => g.stage === 'playin').length, 3);
  }
});

test('chosen lineup and minutes are respected', () => {
  const c = d.clubs[0], l = defaultLineup(c), bench = c.players.find(p => (l.minutes[p.id] ?? 0) === 0)!;
  l.minutes[bench.id] = 32; l.starters[0] = bench.id;
  let sec = 0;
  for (let seed = 1; seed <= 50; seed++) sec += simulateMatch(c, d.clubs[1], { seed, homeLineup: l, log: false }).teams[0].lines.find(x => x.id === bench.id)!.sec;
  assert.ok(sec / 50 / 60 > 24, `played ${sec / 3000} min`);
});
