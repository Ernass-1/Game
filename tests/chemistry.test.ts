import { test } from 'node:test';
import assert from 'node:assert/strict';
import db from '../src/data/database.json' with { type: 'json' };
import type { Database } from '../src/engine/types.ts';
import { bond, chemistry, chemistryBoost } from '../src/engine/chemistry.ts';

const clubs = (db as unknown as Database).clubs;

test('a bond works both ways', () => {
  const p = clubs[0].players;
  for (const a of p) for (const b of p) if (a !== b) assert.equal(bond(a, b), bond(b, a));
});

test('most dressing rooms are ordinary, and a few are very good or bad', () => {
  const all = clubs.map(c => chemistry(c.players.slice(0, 10))), share = (b: number) => all.filter(v => chemistryBoost(v) === b).length / all.length;
  assert.ok(share(0) > 0.6, `ordinary ${share(0)}`);
  assert.ok(share(1) > 0.03 && share(1) < 0.3, `very good ${share(1)}`);
  assert.ok(share(-1) + share(-2) > 0.02 && share(-1) + share(-2) < 0.2, `bad ${share(-1) + share(-2)}`);
  // On balance chemistry neither strengthens nor weakens the world.
  const mean = all.reduce((t, v) => t + chemistryBoost(v), 0) / all.length;
  assert.ok(Math.abs(mean) < 0.2, `mean boost ${mean}`);
});
