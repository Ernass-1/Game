import { test } from 'node:test';
import assert from 'node:assert/strict';
import db from '../src/data/database.json' with { type: 'json' };
import { DEFAULT_TACTICS, type Database } from '../src/engine/types.ts';
import { fits } from '../src/engine/fit.ts';

const clubs = (db as unknown as Database).clubs;

test('a plain plan suits everyone equally; a style helps some at the cost of others', () => {
  for (const c of clubs.slice(0, 30)) {
    assert.ok(fits(c.players, DEFAULT_TACTICS).every(v => v === 0));
    const v = fits(c.players, { ...DEFAULT_TACTICS, focus: 'outside', pace: 'fast' });
    assert.ok(v.every(x => x >= -3 && x <= 3));
    assert.ok(Math.abs(v.reduce((t, x) => t + x, 0) / v.length) < 0.6);
  }
  const all = clubs.flatMap(c => fits(c.players, { ...DEFAULT_TACTICS, play: 'post' }));
  assert.ok(all.some(v => v >= 2) && all.some(v => v <= -2));
});
