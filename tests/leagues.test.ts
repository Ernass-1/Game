import { test } from 'node:test';
import assert from 'node:assert/strict';
import db from '../src/data/database.json' with { type: 'json' };
import { newSeason, playRound, finished } from '../src/engine/season.ts';
import { startOffseason, startNextSeason } from '../src/engine/career.ts';
import type { Database } from '../src/engine/types.ts';

const data = db as Database;

test('a season can be played in each of the newer leagues', () => {
  for (const id of ['igal', 'pwar', 'asyd', 'jchi', 'clia']) {
    const s = newSeason(data, id, 11), nat = data.clubs.find(c => c.id === id)!.nat;
    assert.equal(s.nation, nat);
    for (let guard = 0; !finished(s) && guard < 600; guard++) { s.economy.fired = false; playRound(s); }
    assert.ok(s.lt!.champion && s.cup!.champion, id);
    startOffseason(s); s.economy.fired = false;
    assert.ok(startNextSeason(s, data), id);
  }
});
