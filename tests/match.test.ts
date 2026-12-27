import { test } from 'node:test';
import assert from 'node:assert/strict';
import db from '../src/data/database.json' with { type: 'json' };
import { simulateMatch } from '../src/engine/match.ts';
import type { Database, Tactics } from '../src/engine/types.ts';
const clubs = (db as Database).clubs;

test('same seed gives the same game', () => {
  assert.deepEqual(simulateMatch(clubs[0], clubs[1], { seed: 5 }), simulateMatch(clubs[0], clubs[1], { seed: 5 }));
});

test('box scores are consistent across many games', () => {
  for (let seed = 1; seed <= 2000; seed++) {
    const h = clubs[seed % 20], a = clubs[(seed * 7 + 1) % 20];
    if (h === a) continue;
    const m = simulateMatch(h, a, { seed, log: false });
    assert.notEqual(m.teams[0].score, m.teams[1].score);
    for (const t of m.teams) {
      const periods = t.quarters.length, sum = (f: (l: typeof t.lines[number]) => number) => t.lines.reduce((x, l) => x + f(l), 0);
      assert.equal(sum(l => l.pts), t.score);
      assert.equal(t.quarters.reduce((x, y) => x + y, 0), t.score);
      assert.ok(Math.abs(sum(l => l.sec) - 5 * (2400 + (periods - 4) * 300)) < 0.001);
      for (const l of t.lines) {
        assert.equal(l.pts, l.m2 * 2 + l.m3 * 3 + l.ftm);
        assert.ok(l.pf <= 5 && l.m2 <= l.a2 && l.m3 <= l.a3 && l.ftm <= l.fta);
      }
    }
  }
});

test('every tactic combination runs', () => {
  for (const pace of ['slow','normal','fast'] as const) for (const focus of ['inside','balanced','outside'] as const) for (const defense of ['man','zone','switch'] as const) {
    const t: Tactics = { pace, focus, defense };
    simulateMatch(clubs[0], clubs[1], { seed: 1, home: t, away: t });
  }
});
