import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { newSeason, playRound, finished } from '../src/engine/season.ts';
import * as M from '../src/engine/market.ts';
import * as D from '../src/engine/deals.ts';
import * as C from '../src/engine/career.ts';

const d = JSON.parse(readFileSync(new URL('../src/data/database.json', import.meta.url), 'utf8'));
const total = (s: ReturnType<typeof newSeason>) => s.world.clubs.flatMap(c => c.players).length + s.world.freeAgents.length;

test('loans move a player for one season and bring him back', () => {
  const s = newSeason(d, 'mad', 3), n = total(s);
  const young = M.roster(s).find(p => p.age <= D.LOAN_OUT_AGE)!;
  assert.equal(D.loanOut(s, young.id).ok, true);
  assert.equal(D.loanedOut(s).length, 1);
  const target = s.world.clubs.filter(c => c.id !== 'mad').flatMap(c => [...c.players].sort((a, b) => M.overall(b) - M.overall(a)).slice(8)).find(p => p.age <= D.LOAN_IN_AGE)!;
  const home = M.clubOf(s, target.id)!.id;
  s.economy.salaryBudget += 100000;
  assert.equal(D.loanIn(s, target.id).ok, true);
  assert.equal(M.release(s, target.id).ok, false);
  while (!finished(s)) { playRound(s); s.economy.fired = false; }
  C.startOffseason(s);
  assert.equal(D.loanedOut(s).length, 0);
  assert.ok(s.world.clubs.every(c => c.players.every(p => !s.economy.contracts[p.id].loan)));
  if (M.findPlayer(s, target.id)) assert.notEqual(M.clubOf(s, target.id)?.id, 'mad');
  if (M.findPlayer(s, young.id) && s.economy.contracts[young.id]?.years > 0) assert.equal(M.clubOf(s, young.id)?.id, 'mad');
  assert.ok(total(s) >= n - 20);
});

test('bids can be accepted or turned down', () => {
  const s = newSeason(d, 'zal', 8);
  for (let i = 0; i < 20 && !s.economy.bids?.length; i++) D.makeBid(s, new (class { chance() { return true; } pick<T>(a: T[]) { return a[i % a.length]; } next() { return 0.5; } })() as any, 1);
  const bid = s.economy.bids![0];
  assert.ok(bid && bid.fee > 0);
  const cash = s.economy.cash;
  assert.equal(D.answerBid(s, bid.player, true).ok, true);
  assert.equal(M.clubOf(s, bid.player)?.id, bid.club);
  assert.equal(s.economy.cash, cash + bid.fee);
  assert.equal(D.answerBid(s, bid.player, false).ok, false);
});

test('friendlies only happen before the season, three at most', () => {
  const s = newSeason(d, 'zal', 2);
  const others = s.world.clubs.filter(c => c.id !== 'zal').map(c => c.id);
  for (const id of others.slice(0, 3)) assert.equal(D.friendly(s, id).ok, true);
  assert.equal(D.friendly(s, others[3]).ok, false);
  playRound(s);
  assert.equal(D.preseason(s), false);
});

test('a playoff bonus and an exit clause are part of the contract', () => {
  const s = newSeason(d, 'mad', 5), p = M.roster(s)[2], cash = s.economy.cash;
  s.economy.salaryBudget += 100000;
  const pay = M.asking(s, p, 'starter') * 2;
  assert.equal(M.offer(s, p.id, pay, 2, 'starter', { bonus: pay }).ok, false);
  assert.equal(M.offer(s, p.id, pay, 2, 'starter', { bonus: 100, nba: true }).ok, true);
  assert.deepEqual(s.economy.contracts[p.id], { salary: pay, years: 2, role: 'starter', bonus: 100, nba: true });
  D.payBonuses(s, true);
  assert.equal(s.economy.cash, cash - 100);
});
