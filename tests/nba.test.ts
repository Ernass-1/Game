import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { newSeason, playRound, finished } from '../src/engine/season.ts';
import * as C from '../src/engine/career.ts';
import * as M from '../src/engine/market.ts';
import * as cap from '../src/engine/cap.ts';
import * as D from '../src/engine/draft.ts';
import * as T from '../src/engine/trade.ts';
import * as A from '../src/engine/academy.ts';
import * as Deals from '../src/engine/deals.ts';
import { Rng } from '../src/engine/rng.ts';
import { simulateMatch } from '../src/engine/match.ts';

const db = JSON.parse(readFileSync(new URL('../src/data/database.json', import.meta.url), 'utf8'));
const nba = () => newSeason(db, 'nden', 11);

test('NBA games last 48 minutes', () => {
  const s = nba(), [a, b] = s.world.clubs.filter(c => c.nat === 'nba');
  const r = simulateMatch(a, b, { seed: 5 });
  const minutes = r.teams[0].lines.reduce((n: number, l: any) => n + l.sec, 0) / 60;
  assert.ok(minutes >= 239.9, `team minutes ${minutes}`);
  assert.ok(Math.max(...r.teams[0].lines.map((l: any) => l.pf)) <= 6);
});

test('the cap stops big signings but not minimum ones', () => {
  const s = nba();
  s.career.cap = M.payroll(s) - 100;
  assert.equal(cap.room(s, cap.midLevel(s) + 10), null);
  assert.equal(cap.room(s, cap.midLevel(s)), 'mid-level');
  assert.equal(cap.room(s, cap.minimumSalary(s)), 'minimum');
});

test('the summer brings a two-round draft', () => {
  const s = nba();
  let guard = 0;
  while (!finished(s) && guard++ < 400) playRound(s);
  C.startOffseason(s);
  assert.equal(s.draft!.order.length, 60);
  while (D.onClock(s)) assert.ok(D.draftPick(s).ok);
  assert.equal(s.draft!.picks.length, 60);
  assert.equal(s.draft!.picks.filter(p => p.club === 'nden').length, 2);
  s.economy.fired = false; // the draft is tested here, not the board's patience
  assert.ok(C.startNextSeason(s, db));
  assert.equal(s.draft, undefined);
  for (const c of s.world.clubs.filter(c => c.nat === 'nba')) assert.ok(c.players.length <= M.MAX_ROSTER, c.id);
});

test('clubs refuse lopsided trades and accept generous ones', () => {
  const s = nba(), other = s.world.clubs.find(c => c.nat === 'nba' && c.id !== s.club)!;
  s.career.cap = 10 ** 7; s.economy.salaryBudget = 10 ** 7;
  const rank = (id: string) => [...M.roster(s, id)].sort((a, b) => T.worth(s, b) - T.worth(s, a));
  const mine = rank(s.club), theirs = rank(other.id);
  assert.equal(T.trade(s, other.id, [mine.at(-1)!.id], [theirs[0].id]).ok, false);
  const star = mine[0], scrub = theirs.at(-1)!, salary = s.economy.contracts[star.id].salary;
  assert.ok(T.trade(s, other.id, [star.id], [scrub.id]).ok);
  assert.equal(M.clubOf(s, star.id)!.id, other.id);
  assert.equal(M.clubOf(s, scrub.id)!.id, s.club);
  assert.equal(s.economy.contracts[star.id].salary, salary);
});

test('NBA clubs send trade offers you can accept, and have no youth team', () => {
  const s = nba();
  assert.deepEqual(A.academy(s), []);
  s.career.cap = 10 ** 7;
  for (let i = 1; i < 40 && !s.economy.bids?.length; i++) Deals.makeBid(s, new Rng(i), 1);
  const offer = s.economy.bids![0];
  assert.ok(offer.get!.length >= 1);
  assert.ok(Deals.answerBid(s, offer.player, true).ok);
  assert.equal(M.clubOf(s, offer.player)!.id, offer.club);
  for (const id of offer.get!) assert.equal(M.clubOf(s, id)!.id, s.club);
});
