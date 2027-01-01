import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { newSeason, playRound, finished } from '../src/engine/season.ts';
import { fixtures } from '../src/engine/calendar.ts';
import * as C from '../src/engine/career.ts';

const d = JSON.parse(readFileSync(new URL('../src/data/database.json', import.meta.url), 'utf8'));

test('a club never has two games on one day, and dates do not move once played', () => {
  for (const club of ['zal', 'mad', 'nep', 'tau']) {
    const s = newSeason(d, club, 7);
    // The two big clubs go on into a second season.
    for (let season = 0; season < (club === 'zal' || club === 'mad' ? 2 : 1); season++) {
      const seen = new Map<object, number>();
      let last = 0;
      while (!finished(s)) {
        const next = fixtures(s).find(f => f.game.hs === undefined);
        if (next) seen.set(next.game, next.date);
        playRound(s); s.economy.fired = false;
        if (next && next.game.hs !== undefined) { assert.equal(fixtures(s).find(f => f.game === next.game)!.date, next.date, `${club} ${next.slot} ${next.game.stage}`); assert.ok(next.date > last); last = next.date; }
      }
      const dates = fixtures(s).map(f => f.date);
      assert.equal(new Set(dates).size, dates.length, club);
      assert.ok(dates.at(-1)! < Date.UTC(s.career.year + 1, 5, 15), new Date(dates.at(-1)!).toISOString());
      C.startOffseason(s); C.startNextSeason(s);
    }
  }
});
