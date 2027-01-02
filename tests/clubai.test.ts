import { test } from 'node:test';
import assert from 'node:assert/strict';
import db from '../src/data/database.json' with { type: 'json' };
import type { Database } from '../src/engine/types.ts';
import { newSeason } from '../src/engine/season.ts';
import { philosophy, worth, weakness, improve } from '../src/engine/clubai.ts';
import { Rng } from '../src/engine/rng.ts';

const d = db as unknown as Database;

test('philosophies differ in what they value', () => {
  assert.ok(new Set(d.clubs.map(philosophy)).size === 3);
  const p = d.clubs[0].players[0], young = { ...p, age: 19 }, old = { ...p, age: 36 };
  assert.ok(worth(young, 'youth') > worth(young, 'winNow'));
  assert.ok(worth(old, 'winNow') < worth({ ...p, age: 28 }, 'winNow'));
});

test('a club with a hole signs someone, and keeps every position covered', () => {
  const s = newSeason(d, 'tgal', 3), c = s.world.clubs.find(c => c.id !== s.club)!, rng = new Rng(1);
  const weak = weakness(c), star = s.world.freeAgents.find(p => p.pos === weak)!;
  for (const a of Object.keys(star.ratings) as (keyof typeof star.ratings)[]) star.ratings[a] = 75;
  star.age = 26;
  s.world.freeAgents = [star];
  s.economy.contracts[c.players[0].id].salary = 9000;
  assert.ok(improve(s, c, rng));
  assert.ok(c.players.some(p => p.id === star.id));
  for (const pos of ['PG','SG','SF','PF','C']) assert.ok(c.players.some(p => p.pos === pos), pos);
});
