import { test } from 'node:test';
import assert from 'node:assert/strict';
import db from '../src/data/database.json' with { type: 'json' };
import { newSeason, playRound, finished } from '../src/engine/season.ts';
import { startOffseason, startNextSeason } from '../src/engine/career.ts';
import type { Database } from '../src/engine/types.ts';

test('a season ends with awards, career lines and team records', () => {
  const s = newSeason(db as Database, 'zal', 3);
  while (!finished(s)) { s.economy.confidence = 60; playRound(s); }
  assert.ok(s.career.records!.pts!.value > 10 && s.career.records!.streak!.value > 0);
  startOffseason(s);
  const h = s.career.history[0];
  assert.equal(h.five!.length, 5);
  assert.ok(h.mvp !== '—' && h.defender !== '—');
  assert.ok(Object.values(s.career.awards!).flat().some(a => a === '2026 MVP'));
  assert.ok(Object.values(s.career.seasons!).every(x => x.length === 1 && x[0].g > 0));
  assert.equal(startNextSeason(s), true);
});
