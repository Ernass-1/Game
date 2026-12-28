import test from 'node:test';
import assert from 'node:assert/strict';
import db from '../src/data/database.json' with { type: 'json' };
import type { Database } from '../src/engine/types.ts';
import { newSeason, playRound, finished } from '../src/engine/season.ts';
import { clubNation, NATIONS, type Nation } from '../src/engine/domestic.ts';
import { euroGroups } from '../src/engine/eurocup.ts';
import * as C from '../src/engine/career.ts';

const d = db as unknown as Database;
const pick = (n: Nation) => d.clubs.find(c => c.noEL && !c.lower && clubNation(c) === n)!.id;
const run = (s: ReturnType<typeof newSeason>) => { while (!finished(s)) { s.economy.confidence = 60; s.economy.fired = false; playRound(s); } };

test('every new country plays a league, a cup and the EuroCup to a champion', () => {
  for (const n of ['fr', 'gr', 'tr', 'it', 'adr', 'de'] as const) {
    const s = newSeason(d, pick(n), 3);
    assert.equal(s.nation, n, NATIONS[n].league);
    assert.equal(euroGroups(s).length, 4);
    assert.equal(s.ec!.games.filter(g => g.series === 'A' && g.round === 1).length, 4);
    run(s);
    assert.ok(s.lt!.champion && s.cup!.champion && s.ec!.champion && s.champion, n);
  }
});

test('a job abroad brings that league into the career', () => {
  const s = newSeason(d, pick('fr'), 4);
  run(s);
  C.startOffseason(s);
  const target = pick('gr');
  s.career.offers = [target];
  s.economy.fired = false;
  C.takeJob(s, target);
  assert.equal(C.startNextSeason(s, d), true);
  assert.equal(s.nation, 'gr');
  assert.ok(s.world.clubs.filter(c => clubNation(c) === 'gr').length >= 12);
  run(s);
  assert.ok(s.lt!.champion);
});
