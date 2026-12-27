import { test } from 'node:test';
import assert from 'node:assert/strict';
import db from '../src/data/database.json' with { type: 'json' };
import { newSeason, playRound, upgradeSave } from '../src/engine/season.ts';
import * as M from '../src/engine/market.ts';
import type { Database } from '../src/engine/types.ts';
const d = db as Database;
const everyone = (s: ReturnType<typeof newSeason>) => [...s.world.clubs.flatMap(c => c.players), ...s.world.freeAgents].map(p => p.id);

test('signing, releasing and buying keep players, money and lineup consistent', () => {
  const s = newSeason(d, 'zal', 4);
  const total = everyone(s).length;
  const fa = [...s.world.freeAgents].sort((a, b) => M.value(a) - M.value(b))[0];
  assert.equal(M.offer(s, fa.id, 1, 1, 'bench').ok, false);
  assert.equal(M.offer(s, fa.id, 999999, 1, 'bench').ok, false);
  assert.equal(M.offer(s, fa.id, M.asking(s, fa, 'bench') + 10, 2, 'bench').ok, true);
  assert.equal(M.clubOf(s, fa.id)?.id, 'zal');
  const starter = s.lineup.starters[0];
  assert.equal(M.release(s, starter).ok, true);
  assert.equal(s.lineup.starters.length, 5);
  assert.ok(!s.lineup.starters.includes(starter));
  assert.equal(Object.values(s.lineup.minutes).reduce((a, b) => a + b, 0), 200);
  const target = M.roster(s, 'asv')[11], cash = s.economy.cash, fee = M.buyout(s, target.id);
  s.economy.salaryBudget += 100000; s.economy.cash += 100000;
  assert.equal(M.offer(s, target.id, M.asking(s, target, 'rotation') * 2, 1, 'rotation').ok, true);
  assert.equal(s.economy.cash, cash + 100000 - fee);
  assert.equal(new Set(everyone(s)).size, total);
  assert.equal(everyone(s).length, total);
});

test('others are shown as ranges that contain the truth; scouting narrows them', () => {
  const s = newSeason(d, 'zal', 9), p = s.world.freeAgents[0];
  const [lo, hi] = M.known(s, p, 'overall');
  assert.ok(hi > lo && lo <= Math.round(M.overall(p)) && hi >= Math.round(M.overall(p)));
  M.toggleScout(s, p.id);
  for (let i = 0; i < 8; i++) playRound(s);
  if (M.clubOf(s, p.id) === undefined) { const [a, b] = M.known(s, p, 'overall'); assert.equal(a, b); }
});

test('window closes, and every club keeps a playable squad all season', () => {
  const s = newSeason(d, 'mad', 2);
  while (s.stage !== 'done') {
    playRound(s); s.economy.fired = false;
    for (const c of s.world.clubs) assert.ok(c.players.length >= M.MIN_ROSTER && c.players.every(p => s.economy.contracts[p.id]));
  }
  assert.equal(M.offer(s, s.world.freeAgents[0].id, 100, 1, 'bench').ok, false);
});

test('a season saved before transfers existed still loads and plays', () => {
  const s = newSeason(d, 'zal', 1);
  playRound(s);
  const { world, economy, lt, cup, week, slot, ...rest } = s;
  const up = upgradeSave(d, structuredClone({ ...rest, version: 1 }));
  assert.equal(up.round, 2);
  playRound(up);
  assert.equal(up.round, 3);
});
