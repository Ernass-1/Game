import { test } from 'node:test';
import assert from 'node:assert/strict';
import db from '../src/data/database.json' with { type: 'json' };
import { newSeason, playRound, finished } from '../src/engine/season.ts';
import { startOffseason, startNextSeason } from '../src/engine/career.ts';
import { ltStandings, inEL } from '../src/engine/domestic.ts';
import * as M from '../src/engine/market.ts';
import type { Database } from '../src/engine/types.ts';
const d = db as Database;

test('a Spanish club plays an eighteen-club league and cup, season after season', () => {
  const s = newSeason(d, 'jov', 4);
  assert.equal(s.nation, 'es');
  assert.equal(ltStandings(s).length, 18);
  assert.equal(s.slot, 'lt');
  for (let year = 0; year < 2; year++) {
    while (!finished(s)) { s.economy.confidence = 60; playRound(s); }
    assert.ok(s.champion && s.lt!.champion && s.cup!.champion);
    assert.equal(s.lt!.games.filter(g => g.stage === 'regular' && (g.home === 'jov' || g.away === 'jov')).length, 34);
    assert.equal(s.cup!.games.length, 7);
    startOffseason(s);
    assert.equal(startNextSeason(s), true);
    assert.ok(s.world.clubs.filter(c => c.es || inEL(c)).every(c => c.players.length >= M.MIN_ROSTER));
  }
});

test('a Spanish club in the continental league plays both', () => {
  const s = newSeason(d, 'mad', 6);
  assert.equal(s.nation, 'es');
  while (!finished(s)) { s.economy.confidence = 60; playRound(s); }
  assert.ok(s.games.filter(g => g.home === 'mad' || g.away === 'mad').length >= 38);
  assert.ok(s.lt!.games.filter(g => g.home === 'mad' || g.away === 'mad').length >= 34);
});

test('other careers still have the Lithuanian league', () => {
  assert.equal(newSeason(d, 'hap', 1).nation, 'lt');
});
