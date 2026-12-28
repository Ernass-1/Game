import { test } from 'node:test';
import assert from 'node:assert/strict';
import db from '../src/data/database.json' with { type: 'json' };
import { newSeason, playRound, finished } from '../src/engine/season.ts';
import { startOffseason, startNextSeason } from '../src/engine/career.ts';
import * as A from '../src/engine/academy.ts';
import * as M from '../src/engine/market.ts';
import type { Database } from '../src/engine/types.ts';

test('youngsters grow, arrive each summer, can be promoted and age out', () => {
  const s = newSeason(db as Database, 'zal', 5);
  const first = A.academy(s).map(p => ({ id: p.id, age: p.age, overall: M.overall(p) }));
  assert.equal(first.length, 3);
  A.setLevel(s, 2);
  playRound(s);
  assert.ok(s.economy.ledger.some(x => x.text === 'Youth academy'));
  s.economy.salaryBudget = M.payroll(s) + 1000;
  if (M.roster(s).length >= M.MAX_ROSTER) M.release(s, M.roster(s).at(-1)!.id);
  assert.equal(A.promote(s, first[0].id).ok, true);
  assert.ok(M.roster(s).some(p => p.id === first[0].id) && !A.academy(s).some(p => p.id === first[0].id));
  while (!finished(s)) { s.economy.confidence = 60; playRound(s); }
  startOffseason(s);
  const after = A.academy(s);
  assert.equal(after.length, 2 + 5);
  assert.ok(M.overall(after.find(p => p.id === first[1].id)!) > first[1].overall);
  assert.equal(new Set(after.map(p => p.id)).size, after.length);
  after[0].age = A.LAST_AGE;
  const old = after[0].id;
  assert.equal(startNextSeason(s), true);
  assert.ok(!A.academy(s).some(p => p.id === old));
});
