import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { newSeason, playRound } from '../src/engine/season.ts';
import * as B from '../src/engine/business.ts';
import * as P from '../src/engine/press.ts';
import * as F from '../src/engine/facilities.ts';
import * as M from '../src/engine/market.ts';

const db = JSON.parse(readFileSync(new URL('../src/data/database.json', import.meta.url), 'utf8'));
const start = () => newSeason(db, db.clubs[0].id, 12);

test('dearer tickets mean a thinner crowd and a smaller home advantage', () => {
  const s = start(), foe = db.clubs[1].id;
  B.setPrice(s, 0); const cheap = B.fill(s, foe), loud = B.crowdBoost(s, foe, false);
  B.setPrice(s, 3); assert.ok(B.fill(s, foe) < cheap); assert.ok(B.crowdBoost(s, foe, false) < loud);
  assert.ok(B.fill(s, foe) >= B.business(s).holders, 'season ticket holders still come');
});

test('a sponsor is signed before the first game and rounds pay in', () => {
  const s = start();
  assert.ok(B.sign(s, 'results').ok);
  playRound(s); playRound(s);
  assert.equal(B.sign(s, 'safe').ok, false);
  const lines = s.economy.ledger.map(x => x.text);
  for (const t of ['TV money', 'Sponsor', 'Merchandise']) assert.ok(lines.includes(t), t);
  const f = B.forecast(s);
  assert.ok(f.left > 20 && f.income > 0 && f.costs > 0);
});

test('a bank loan is repaid over the rounds, and heavy debt stops signings', () => {
  const s = start();
  assert.ok(B.borrow(s).ok);
  assert.equal(B.borrow(s).ok, false);
  const owed = B.business(s).loan!;
  playRound(s);
  assert.ok(B.business(s).loan! < owed);
  s.economy.cash = -s.economy.salaryBudget;
  const other = s.world.clubs[1].players[0];
  assert.match(M.wageProblem(s, other.id, 10)!, /debts/);
});

test('the board can pay for a building', () => {
  const s = start();
  s.economy.confidence = 90;
  assert.ok(P.askBoard(s, 'building').ok);
  assert.equal(F.facility(s, 'training') + F.facility(s, 'medical') + F.facility(s, 'arena'), 1);
});
