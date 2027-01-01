import { test } from 'node:test';
import assert from 'node:assert/strict';
import db from '../src/data/database.json' with { type: 'json' };
import type { Database } from '../src/engine/types.ts';
import { newSeason, playRound } from '../src/engine/season.ts';
import * as M from '../src/engine/market.ts';
import { settlingLeft, settlingPenalty, arrivals } from '../src/engine/settling.ts';

const d = db as unknown as Database;

test('a signing needs games to settle, and the rest do not', () => {
  const s = newSeason(d, 'tgal', 3);
  const mine = () => s.world.clubs.find(c => c.id === s.club)!;
  assert.ok(mine().players.every(p => settlingLeft(s, p, mine()) === 0));
  const p = s.world.freeAgents[0];
  M.move(s, p.id, s.club, { salary: 100, years: 1 });
  const before = settlingLeft(s, p, mine());
  assert.ok(before >= 2 && settlingPenalty(before) >= 1);
  arrivals(s);
  assert.equal(settlingLeft(s, p, mine()), before);
  for (let i = 0; i < 20; i++) playRound(s);
  assert.equal(settlingLeft(s, p, mine()), 0);
});

test('an older save starts with everyone settled', () => {
  const s = newSeason(d, 'tgal', 3);
  delete s.career.at;
  assert.ok(s.world.clubs.every(c => c.players.every(p => settlingLeft(s, p, c) === 0)));
});
