import { test } from 'node:test';
import assert from 'node:assert/strict';
import db from '../src/data/database.json' with { type: 'json' };
import { newSeason, playRound, upgradeSave, finished } from '../src/engine/season.ts';
import * as C from '../src/engine/career.ts';
import * as M from '../src/engine/market.ts';
import type { Database } from '../src/engine/types.ts';
const d = db as Database;

test('an eight-season career stays playable and balanced', () => {
  let s = newSeason(d, 'zal', 11);
  const level = () => s.world.clubs.flatMap(c => c.players).reduce((t, p, _, a) => t + M.overall(p) / a.length, 0);
  const start = level(), levels: number[] = [];
  for (let y = 0; y < 8; y++) {
    let steps = 0, points = 0, games = 0;
    while (!finished(s)) { playRound(s); s.economy.fired = false; assert.ok(++steps < 140); }
    for (const g of s.games) { points += g.hs! + g.as!; games += 2; }
    assert.ok(points / games > 76 && points / games < 98, `scoring ${points / games}`);
    C.startOffseason(s);
    assert.equal(s.stage, 'offseason');
    s = JSON.parse(JSON.stringify(s));
    assert.ok(C.startNextSeason(s));
    levels.push(Math.round(level() * 10) / 10);
    const all = [...s.world.clubs.flatMap(c => c.players), ...s.world.freeAgents];
    assert.equal(new Set(all.map(p => p.id)).size, all.length);
    for (const c of s.world.clubs) assert.ok(c.players.length >= M.MIN_ROSTER && c.players.every(p => s.economy.contracts[p.id].years > 0), `${c.id} ${c.players.length}`);
  }
  console.log('# average level', start.toFixed(1), levels.join(' '), 'bytes', JSON.stringify(s).length);
  assert.ok(levels.every(l => Math.abs(l - start) < 7));
  assert.equal(s.career.history.length, 8);
  assert.equal(s.career.year, 2034);
});

test('injured players sit out without changing the saved lineup', () => {
  const s = newSeason(d, 'zal', 3), id = s.lineup.starters[0], before = structuredClone(s.lineup);
  s.career.injuries[id] = { until: Date.UTC(2030, 0, 1), name: 'Muscle strain', knock: false };
  const me = playRound(s)!.teams.find(t => t.clubId === 'zal')!;
  assert.equal(me.lines.find(l => l.id === id), undefined);
  assert.deepEqual(s.lineup, before);
});

test('a fired coach can take another job; older saves upgrade', () => {
  const s = newSeason(d, 'zal', 5);
  playRound(s);
  const { career, lt, cup, week, slot, ...rest } = s;
  const up = upgradeSave(d, structuredClone({ ...rest, version: 2 }));
  up.economy.fired = true;
  C.startOffseason(up);
  assert.ok(up.career.offers.length);
  C.takeJob(up, up.career.offers[0]);
  assert.equal(up.economy.fired, false);
  assert.ok(C.startNextSeason(up));
  playRound(up);
  assert.equal(up.round, 2);
});
