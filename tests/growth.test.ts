import { test } from 'node:test';
import assert from 'node:assert/strict';
import db from '../src/data/database.json' with { type: 'json' };
import type { Database, Player } from '../src/engine/types.ts';
import { bloom, pace, fade, mentor, pupils } from '../src/engine/growth.ts';
import { trait } from '../src/engine/traits.ts';
import { bond } from '../src/engine/chemistry.ts';

const world = (db as unknown as Database).clubs;
const players = world.flatMap(c => c.players);
const of = (b: string) => players.find(p => bloom(p) === b)!;

test('players bloom at different ages', () => {
  const share = (b: string) => players.filter(p => bloom(p) === b).length / players.length;
  assert.ok(share('early') > 0.12 && share('early') < 0.25 && share('late') > 0.12 && share('late') < 0.25);
  const at = (b: string, age: number): Player => ({ ...of(b), age });
  assert.ok(pace(at('early', 19)) > pace(at('late', 19)));
  assert.ok(pace(at('late', 28)) > pace(at('early', 28)));
  assert.ok(fade(at('early', 31)) > fade(at('late', 31)));
  assert.equal(pace(at('normal', 33)), 0);
});

test('mentors are willing veterans in the same kind of position', () => {
  let found = 0;
  for (const c of world) for (const kid of c.players) {
    const m = mentor(kid, c.players); if (!m) continue;
    found++;
    assert.ok(kid.age <= 22 && m.age >= 29 && ['professional', 'team', 'loyal'].includes(trait(m) ?? '') && bond(m, kid) !== 'dislike');
    assert.ok(pupils(m, c.players).includes(kid));
  }
  assert.ok(found > 10, `${found}`);
});
