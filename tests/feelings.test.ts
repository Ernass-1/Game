import { test } from 'node:test';
import assert from 'node:assert/strict';
import db from '../src/data/database.json' with { type: 'json' };
import type { Database } from '../src/engine/types.ts';
import { newSeason } from '../src/engine/season.ts';
import { feelings } from '../src/engine/morale.ts';

const d = db as unknown as Database;

test('players have reasons for how they feel about coach and club', () => {
  const s = newSeason(d, 'tgal', 3), club = s.world.clubs.find(c => c.id === s.club)!;
  const p = club.players[0];
  for (const a of Object.keys(p.ratings) as (keyof typeof p.ratings)[]) p.ratings[a] = 92;
  p.hidden.ambition = 90; p.age = 33; s.career.reputation = 10; s.career.intensity = 'hard';
  const said = () => feelings(s, p).map(f => f.text);
  for (const text of ['Doubts a coach with your record', 'Finds your training too hard', 'Feels the club is too small for him']) assert.ok(said().includes(text), text);
  s.career.reputation = 90; s.career.intensity = 'normal';
  assert.ok(!said().includes('Doubts a coach with your record') && !said().includes('Finds your training too hard'));
});
