import { test } from 'node:test';
import assert from 'node:assert/strict';
import db from '../src/data/database.json' with { type: 'json' };
import type { Database } from '../src/engine/types.ts';
import { newSeason } from '../src/engine/season.ts';
import { unwilling, dream } from '../src/engine/wishes.ts';
import { demand } from '../src/engine/talks.ts';

const d = db as unknown as Database;

test('an ambitious star will not step down, and a few have a country in mind', () => {
  const s = newSeason(d, 'tgal', 3), p = s.world.clubs.find(c => c.id !== s.club)!.players[0];
  for (const a of Object.keys(p.ratings) as (keyof typeof p.ratings)[]) p.ratings[a] = 95;
  p.hidden.ambition = 90;
  s.world.clubs.find(c => c.id === s.club)!.strength = 65;
  assert.ok(unwilling(s, p, s.club));
  assert.ok(demand(s, p, 'star', 2) > 0);
  const all = d.clubs.flatMap(c => c.players), share = all.filter(dream).length / all.length;
  assert.ok(share > 0.2 && share < 0.4, `${share}`);
});
