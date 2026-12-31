import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { newSeason, playRound, finished } from '../src/engine/season.ts';
import * as C from '../src/engine/career.ts';
import * as F from '../src/engine/facilities.ts';
import { ltStandings } from '../src/engine/domestic.ts';

const db = JSON.parse(readFileSync(new URL('../src/data/database.json', import.meta.url), 'utf8'));

test('facilities cost cash and stop at the top level', () => {
  const s = newSeason(db, db.clubs[0].id, 4);
  s.economy.cash = 0;
  assert.equal(F.upgrade(s, 'arena').ok, false);
  s.economy.cash = 10 ** 7;
  for (let i = 0; i < 3; i++) assert.ok(F.upgrade(s, 'medical').ok);
  assert.equal(F.upgrade(s, 'medical').ok, false);
  assert.equal(F.facility(s, 'medical'), 3);
  assert.ok(s.economy.cash < 10 ** 7);
});

test('the league table hands out next season’s European places', () => {
  const home = db.clubs.filter((c: any) => c.es && c.noEL && c.ec);
  assert.ok(home.length > 0);
  const s = newSeason(db, home[0].id, 9);
  let guard = 0;
  while (!finished(s) && guard++ < 600) playRound(s);
  C.startOffseason(s);
  const order = ltStandings(s).map(r => r.id);
  const pool = s.world.clubs.filter(c => c.es && c.noEL);
  const count = pool.filter(c => c.ec).length;
  assert.equal(count, home.length);
  const best = order.filter(id => pool.some(c => c.id === id)).slice(0, count);
  assert.deepEqual(pool.filter(c => c.ec).map(c => c.id).sort(), best.sort());
  s.economy.fired = false; // a sacking is not what this test is about
  C.startNextSeason(s, db);
  assert.ok(s.ec!.games.some(g => g.home === best[0] || g.away === best[0]));
});
