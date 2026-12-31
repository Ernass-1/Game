import { test } from 'node:test';
import assert from 'node:assert/strict';
import db from '../src/data/database.json' with { type: 'json' };
import { newSeason } from '../src/engine/season.ts';
import * as X from '../src/engine/extras.ts';
import * as M from '../src/engine/market.ts';
import { heal, DAY } from '../src/engine/injuries.ts';
import { today } from '../src/engine/clock.ts';
import { worth } from '../src/engine/talks.ts';
import { simulateMatch } from '../src/engine/match.ts';
import type { Database } from '../src/engine/types.ts';

const data = db as Database;

test('a long injury can be covered, and the stand-in leaves when he is fit', () => {
  const s = newSeason(data, 'zal', 3), hurt = M.roster(s)[0].id, size = M.roster(s).length;
  s.economy.cash = 10 ** 6;
  s.career.injuries[hurt] = { until: today(s) + 60 * DAY, name: 'Knee', knock: false };
  const stand = X.coverOptions(s, hurt)[0];
  assert.ok(X.signCover(s, hurt, stand.id).ok);
  assert.equal(M.roster(s).length, size + 1);
  assert.equal(X.needsCover(s, hurt), false);
  heal(s, today(s) + 61 * DAY);
  assert.equal(M.roster(s).length, size);
});

test('an option keeps a player, and clauses change what an offer is worth', () => {
  const s = newSeason(data, 'zal', 3), id = M.roster(s)[0].id;
  Object.assign(s.economy.contracts[id], { years: 0, option: true });
  s.stage = 'offseason';
  assert.ok(X.useOption(s, id).ok);
  assert.equal(s.economy.contracts[id].years, 1);
  const terms = { salary: 1000, years: 2, role: 'starter' as const };
  assert.ok(worth({ ...terms, release: 3000 }) > worth(terms));
  assert.ok(worth({ ...terms, option: true }) < worth(terms));
});

test('games have fast breaks, unless the save is from before them', () => {
  const [a, b] = data.clubs;
  assert.ok(simulateMatch(a, b, { seed: 5 }).events.some(e => e.act?.fast));
  assert.ok(!simulateMatch(a, b, { seed: 5, noBreaks: true }).events.some(e => e.act?.fast));
});
