import { test } from 'node:test';
import assert from 'node:assert/strict';
import db from '../src/data/database.json' with { type: 'json' };
import type { Database } from '../src/engine/types.ts';
import { newSeason } from '../src/engine/season.ts';
import * as M from '../src/engine/market.ts';
import { gossip, rumour, payDay, leaveForNba, ocean } from '../src/engine/history.ts';
import { Rng } from '../src/engine/rng.ts';

import * as T from '../src/engine/talks.ts';

const d = db as unknown as Database;

test('moves, fees and wages are remembered', () => {
  const s = newSeason(d, 'tgal', 3), p = s.world.freeAgents[0];
  s.economy.cash = 1e6;
  M.sign(s, p.id, { salary: 200, years: 2 }, 50);
  assert.deepEqual(s.career.moves![p.id], [{ year: s.career.year, to: 'tgal', salary: 200, years: 2, fee: 50 }]);
  payDay(s); payDay(s);
  assert.equal(s.career.earned![p.id], 400);
});

test('rumours raise what a player asks to stay', () => {
  const s = newSeason(d, 'tgal', 3), rng = new Rng(2);
  const mine = s.world.clubs.find(c => c.id === s.club)!;
  const before = new Map(mine.players.map(p => [p.id, M.asking(s, p, 'starter')]));
  for (let i = 0; i < 100; i++) gossip(s, rng);
  const talked = mine.players.filter(p => rumour(s, p.id));
  assert.ok(talked.length > 0 && talked.length <= 2);
  assert.ok(talked.every(p => M.asking(s, p, 'starter') >= before.get(p.id)!));
});

test('a yearly rise is worth something to him and is paid in later seasons', () => {
  const flat = { salary: 100, years: 3, role: 'bench' as const };
  assert.ok(T.worth({ ...flat, raise: 10 }) > T.worth(flat));
  assert.equal(T.worth({ ...flat, years: 1, raise: 10 }), T.worth({ ...flat, years: 1 }));
});

test('young stars leave for the NBA and some come back', () => {
  const s = newSeason(d, 'tgal', 3), rng = new Rng(4);
  const star = s.world.clubs[1].players[0];
  star.age = 22; star.hidden.ambition = 90;
  for (const a of Object.keys(star.ratings) as (keyof typeof star.ratings)[]) star.ratings[a] = 85;
  leaveForNba(s, star.id, rng);
  assert.ok(!s.world.clubs.some(c => c.players.includes(star)) && s.career.abroad!.length === 1);
  s.career.year += 4;
  ocean(s, rng, M.overall);
  assert.ok(s.world.freeAgents.includes(star) && star.age === 26);
});
