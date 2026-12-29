import test from 'node:test';
import assert from 'node:assert/strict';
import db from '../src/data/database.json' with { type: 'json' };
import type { Database } from '../src/engine/types.ts';
import { newSeason, playRound, finished } from '../src/engine/season.ts';
import { championsGroups } from '../src/engine/champions.ts';
import { fixtures } from '../src/engine/calendar.ts';
import * as C from '../src/engine/career.ts';

const d = db as unknown as Database;
const run = (s: ReturnType<typeof newSeason>) => { let n = 0; while (!finished(s)) { s.economy.confidence = 60; s.economy.fired = false; playRound(s); assert.ok(++n < 2000, 'season never ends'); } };

test('the Champions League runs from 32 clubs to a champion', () => {
  const s = newSeason(d, 'tgal', 5);
  assert.equal(s.world.clubs.filter(c => c.cl).length, 32);
  assert.equal(championsGroups(s).length, 8);
  run(s);
  assert.ok(s.cl!.champion && s.ec!.champion && s.lt!.champion);
});

test('an NBA season has 82 games, playoffs and a next summer', () => {
  const s = newSeason(d, 'nbos', 2);
  assert.equal(s.nation, 'nba');
  assert.ok(!s.cl && !s.ec);
  for (const c of s.world.clubs.filter(x => x.nat === 'nba')) assert.equal(s.lt!.games.filter(g => g.home === c.id || g.away === c.id).length, 82, c.id);
  run(s);
  assert.ok(s.lt!.champion);
  const finals = s.lt!.games.filter(g => g.stage === 'final');
  assert.ok(finals.length >= 4 && finals.length <= 7);
  const dates = fixtures(s).filter(f => f.slot === 'lt').map(f => f.date);
  assert.equal(new Set(dates).size, dates.length);
  assert.ok(new Date(dates.at(-1)!).getUTCFullYear() === 2027 && new Date(dates.at(-1)!).getUTCMonth() <= 7);
  C.startOffseason(s);
  assert.equal(C.startNextSeason(s, d) || s.economy.fired, true);
});
