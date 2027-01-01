import { test } from 'node:test';
import assert from 'node:assert/strict';
import db from '../src/data/database.json' with { type: 'json' };
import type { Database } from '../src/engine/types.ts';
import { newSeason } from '../src/engine/season.ts';
import { couldPlay, drift, retrain } from '../src/engine/positions.ts';
import { settlingLeft } from '../src/engine/settling.ts';
import { Rng } from '../src/engine/rng.ts';

const d = db as unknown as Database;

test('only a few players drift each summer, and only to a neighbouring position', () => {
  const s = newSeason(d, 'tgal', 3), total = s.world.clubs.reduce((t, c) => t + c.players.length, 0);
  const moved = drift(s.world.clubs, [], new Rng(1)), line = ['PG','SG','SF','PF','C'];
  assert.ok(moved.length > 0 && moved.length < total * 0.08, `${moved.length} of ${total}`);
  for (const m of moved) assert.equal(Math.abs(line.indexOf(m.p.pos) - line.indexOf(m.from)), 1);
});

test('retraining takes time and is once a season', () => {
  const s = newSeason(d, 'tgal', 3), club = s.world.clubs.find(c => c.id === s.club)!;
  const p = club.players.find(x => couldPlay(x).length)!, to = couldPlay(p)[0];
  assert.ok(retrain(s, p.id, to).ok);
  assert.equal(p.pos, to);
  assert.ok(settlingLeft(s, p, club) >= 6);
  assert.ok(!retrain(s, p.id, couldPlay(p)[0]).ok);
});
