import { test } from 'node:test';
import assert from 'node:assert/strict';
import db from '../src/data/database.json' with { type: 'json' };
import type { Database } from '../src/engine/types.ts';
import { goal, GOALS, type Goal } from '../src/engine/goals.ts';

const players = (db as unknown as Database).clubs.flatMap(c => c.players);

test('ambitions are spread across the world, and the NBA dream fades', () => {
  const young = players.filter(p => p.age <= 27);
  for (const g of Object.keys(GOALS) as Goal[]) {
    const share = young.filter(p => goal(p) === g).length / young.length;
    assert.ok(share > 0.18 && share < 0.32, `${g}: ${share}`);
  }
  assert.ok(players.every(p => goal({ ...p, age: 30 }) !== 'nba' && goal(p, true) !== 'nba'));
});
