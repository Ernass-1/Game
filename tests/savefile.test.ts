import test from 'node:test';
import assert from 'node:assert/strict';
import db from '../src/data/database.json' with { type: 'json' };
import type { Database } from '../src/engine/types.ts';
import { newSeason, playRound } from '../src/engine/season.ts';
import { readSave } from '../src/engine/savefile.ts';

const d = db as unknown as Database;
const fresh = () => newSeason(d, d.clubs[0].id, 3);

test('a career survives being written and read back', () => {
  const s = fresh();
  playRound(s);
  const back = readSave(d, JSON.stringify({ season: s })).season;
  assert.deepEqual(JSON.parse(JSON.stringify(back)), JSON.parse(JSON.stringify(s)));
  playRound(back);
});

test('damaged and foreign files are refused with a reason', () => {
  assert.throws(() => readSave(d, '{"season":'), /damaged/);
  assert.throws(() => readSave(d, '[1,2]'), /not a Basketball Manager save/);
  assert.throws(() => readSave(d, JSON.stringify({ season: { version: 99 } })), /newer version/);
  assert.throws(() => readSave(d, JSON.stringify({ season: { ...fresh(), club: 'nobody' } })), /your club is missing/);
  assert.throws(() => readSave(d, JSON.stringify({ season: { ...fresh(), lineup: null } })), /line-up/);
});
