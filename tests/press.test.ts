import { test } from 'node:test';
import assert from 'node:assert/strict';
import db from '../src/data/database.json' with { type: 'json' };
import { newSeason, playRound } from '../src/engine/season.ts';
import * as P from '../src/engine/press.ts';
import * as Mo from '../src/engine/morale.ts';
import * as M from '../src/engine/market.ts';
import type { Database } from '../src/engine/types.ts';

test('journalists ask questions and the answer is felt', () => {
  const s = newSeason(db as Database, 'zal', 9);
  for (let i = 0; i < 10 && !P.question(s); i++) playRound(s);
  const q = P.question(s)!;
  assert.equal(q.answers.length, 3);
  const before = M.roster(s).map(p => Mo.morale(s, p.id)).join() + s.economy.confidence;
  assert.equal(P.answer(s, 0).ok, true);
  assert.notEqual(M.roster(s).map(p => Mo.morale(s, p.id)).join() + s.economy.confidence, before);
  assert.equal(P.question(s), undefined);
  assert.equal(P.answer(s, 0).ok, false);
});

test('the board grants requests only when it trusts you, once a season', () => {
  const s = newSeason(db as Database, 'zal', 9);
  const budget = s.economy.salaryBudget;
  s.economy.confidence = 50;
  assert.equal(P.askBoard(s, 'budget').ok, false);
  assert.equal(s.economy.salaryBudget, budget);
  assert.equal(P.askBoard(s, 'budget').ok, false);
  s.economy.confidence = 90;
  const cash = s.economy.cash, goal = s.economy.goal;
  assert.equal(P.askBoard(s, 'cash').ok, true);
  assert.ok(s.economy.cash > cash);
  assert.equal(P.askBoard(s, 'cash').ok, false);
  assert.equal(P.askBoard(s, 'patience').ok, true);
  assert.ok(s.economy.goal > goal && s.economy.salaryBudget < budget);
});
