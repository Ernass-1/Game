import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { newSeason, playRound, finished } from '../src/engine/season.ts';
import * as M from '../src/engine/market.ts';
import * as T from '../src/engine/talks.ts';
import * as C from '../src/engine/career.ts';
import { advanceDay, gameToday, playToday, DAY, today } from '../src/engine/days.ts';

const db = JSON.parse(readFileSync(new URL('../src/data/database.json', import.meta.url), 'utf8'));
const rich = (seed: number, club = 'zal') => { const s = newSeason(db, club, seed); s.economy.cash += 1e6; s.economy.salaryBudget += 1e6; return s; };
const wait = (s: ReturnType<typeof newSeason>) => { for (let i = 0; i < 10 && T.talks(s).some(T.waiting); i++) { if (gameToday(s)) playToday(s); advanceDay(s); } };

test('a free agent takes days to answer and can sign for five years', () => {
  const s = rich(4), p = [...s.world.freeAgents].filter(x => x.age < 30).sort((a, b) => M.overall(a) - M.overall(b))[0];
  const salary = T.demand(s, p, 'bench', 5) * 3;
  assert.ok(T.propose(s, p.id, { salary, years: 5, role: 'bench' }).ok);
  assert.notEqual(M.clubOf(s, p.id)?.id, 'zal');
  assert.ok(T.talkFor(s, p.id)!.due > today(s));
  wait(s);
  assert.equal(M.clubOf(s, p.id)?.id, 'zal');
  assert.equal(s.economy.contracts[p.id].years, 5);
});

test('buying: the club answers, asks for more, then the player decides', () => {
  const s = rich(6), target = [...M.roster(s, 'asv')].sort((a, b) => M.overall(a) - M.overall(b))[2];
  assert.equal(T.propose(s, target.id, { salary: 500, years: 2, role: 'bench' }).ok, false);
  assert.ok(T.bid(s, target.id, T.price(s, target.id) * 0.8).ok);
  T.talkFor(s, target.id)!.rivals = [];
  wait(s);
  const t = T.talkFor(s, target.id)!;
  assert.equal(t.stage, 'counter');
  // A club's asking price is not a contract: the fee has to be agreed first.
  assert.equal(T.propose(s, target.id, { salary: 500, years: 2, role: 'bench' }).ok, false);
  assert.ok(T.bid(s, target.id, t.wantFee!).ok);
  wait(s);
  assert.equal(T.talkFor(s, target.id)!.stage, 'terms');
  const cash = s.economy.cash, fee = T.talkFor(s, target.id)!.fee!;
  assert.ok(T.propose(s, target.id, { salary: T.demand(s, target, 'star', 2) * 2, years: 2, role: 'star', signing: 100 }).ok);
  T.talkFor(s, target.id)!.rivals = [];
  T.resolve(s, today(s) + 9 * DAY);
  assert.equal(M.clubOf(s, target.id)?.id, 'zal');
  assert.equal(s.economy.cash, cash - fee - 100);
});

test('a low offer brings a counter, and an insulting one ends the talks', () => {
  const s = rich(2), [a, b] = s.world.freeAgents;
  T.propose(s, a.id, { salary: Math.round(T.demand(s, a, 'rotation', 2) * 0.85), years: 2, role: 'rotation' });
  T.propose(s, b.id, { salary: 10, years: 1, role: 'bench' });
  for (const t of T.talks(s)) t.rivals = [];
  T.resolve(s, today(s) + 9 * DAY);
  assert.equal(T.talkFor(s, a.id)!.stage, 'counter');
  assert.ok(T.talkFor(s, a.id)!.want!.salary > 0);
  assert.equal(T.talkFor(s, b.id)!.stage, 'closed');
  assert.equal(T.propose(s, b.id, { salary: 9000, years: 1, role: 'bench' }).ok, false);
});

test('rivals can win the race', () => {
  const s = rich(3), p = s.world.freeAgents[0];
  T.propose(s, p.id, { salary: Math.round(T.demand(s, p, 'bench', 2) * 0.8), years: 2, role: 'bench' });
  const t = T.talkFor(s, p.id)!;
  t.rivals = [{ club: 'mad', fee: 0, salary: M.value(p) * 3, years: 3 }]; t.tries = T.MAX_TRIES; // enough for even the most patient agent
  T.resolve(s, today(s) + 9 * DAY);
  assert.equal(M.clubOf(s, p.id)?.id, 'mad');
});

test('selling takes time too', () => {
  const s = rich(8), p = M.roster(s)[3], cash = s.economy.cash;
  s.economy.bids = [{ player: p.id, club: 'mad', fee: 1000, until: 9 }];
  assert.ok(T.answerOffer(s, p.id, 'accept').ok);
  assert.equal(M.clubOf(s, p.id)?.id, 'zal');
  T.resolve(s, today(s) + 9 * DAY);
  const sold = M.clubOf(s, p.id)!.id === 'mad';
  assert.equal(s.economy.cash, cash + (sold ? 1000 : 0));
});

test('talks end with the summer, and careers keep running with them', () => {
  const s = rich(5);
  T.propose(s, s.world.freeAgents[0].id, { salary: 900, years: 3, role: 'bench' });
  while (!finished(s)) { playRound(s); s.economy.fired = false; }
  C.startOffseason(s); s.economy.fired = false;
  assert.ok(C.startNextSeason(s, db));
  assert.equal(s.talks, undefined);
});

test('offers to many players at once can never add up past the salary budget', () => {
  for (const club of ['zal', 'nden']) for (const renew of [false, true]) {
    const s = newSeason(db, club, 4); s.economy.cash += 1e6;
    const before = M.payroll(s), list = renew ? M.roster(s) : [...s.world.freeAgents].sort((a, b) => M.value(a) - M.value(b));
    for (const p of list) T.propose(s, p.id, { salary: Math.round(T.demand(s, p, 'bench', 2) * 1.1), years: 2, role: 'bench' });
    for (const t of T.talks(s)) t.rivals = [];
    const said = T.resolve(s, today(s) + 9 * DAY);
    assert.ok(M.payroll(s) <= Math.max(before, s.economy.salaryBudget), `${club} ${M.payroll(s)} of ${s.economy.salaryBudget}`);
    // What could not be paid was refused when offered, not after the player said yes.
    assert.ok(!said.some(x => x.includes('fell through')), said.join(' | '));
  }
});
