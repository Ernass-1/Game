import { test } from 'node:test';
import assert from 'node:assert/strict';
import db from '../src/data/database.json' with { type: 'json' };
import { newSeason } from '../src/engine/season.ts';
import { hire, required, jobOffers, setRules, askingFactor, BACKGROUNDS, type Coach } from '../src/engine/coach.ts';
import type { Database } from '../src/engine/types.ts';

const coach: Coach = { name: 'E', age: 40, nat: 'lt', background: 'amateur', style: 'negotiator' };
const data = db as Database;

test('a new coach gets the reputation of his playing career', () => {
  const s = newSeason(data, 'zal', 3);
  hire(s, coach, 'always');
  assert.equal(s.career.reputation, BACKGROUNDS.amateur.reputation);
  assert.ok(s.economy.confidence >= 45 && s.economy.confidence <= 75);
  assert.ok(askingFactor(s) < 1);
});

test('some club is open to every beginner, and the giants are not', () => {
  const levels = data.clubs.filter(c => !c.lower).map(c => required(c));
  assert.ok(levels.some(v => v <= BACKGROUNDS.none.reputation));
  assert.ok(Math.max(...levels) > BACKGROUNDS.star.reputation);
});

test('job offers respect reputation unless the limit is off', () => {
  const s = newSeason(data, 'zal', 3);
  hire(s, coach, 'always');
  s.stage = 'offseason';
  const club = (id: string) => s.world.clubs.find(c => c.id === id)!;
  for (const id of jobOffers(s)) assert.ok(required(club(id), 'lt') <= s.career.reputation);
  setRules(s, 'off');
  assert.ok(s.career.offers.some(id => required(club(id), 'lt') > s.career.reputation));
});
