import { test } from 'node:test';
import assert from 'node:assert/strict';
import db from '../src/data/database.json' with { type: 'json' };
import { createMatch, simulateMatch } from '../src/engine/match.ts';
import { newSeason, liveMatch, playRound } from '../src/engine/season.ts';
import type { Database } from '../src/engine/types.ts';
const d = db as Database, [a, b] = d.clubs;

test('stepping through a match equals simulating it', () => {
  const m = createMatch(a, b, { seed: 8 });
  while (!m.done) m.step();
  assert.deepEqual(m.result(), simulateMatch(a, b, { seed: 8 }));
});

test('a chosen five stays on court and timeouts are limited', () => {
  const m = createMatch(a, b, { seed: 3 });
  const bench = m.view().sides[0].players.filter(p => !p.on).slice(0, 5).map(p => p.id);
  assert.equal(m.apply(0, { t: 'five', ids: bench.slice(0, 4) }), false);
  assert.equal(m.apply(0, { t: 'five', ids: bench }), true);
  for (let i = 0; i < 20; i++) m.step();
  const on = m.view().sides[0].players.filter(p => p.on);
  assert.equal(on.length, 5);
  assert.ok(on.filter(p => bench.includes(p.id)).length >= 4);
  assert.equal(m.apply(0, { t: 'timeout', talk: 'calm' }), true);
  assert.equal(m.apply(0, { t: 'timeout', talk: 'calm' }), true);
  assert.equal(m.apply(0, { t: 'timeout', talk: 'calm' }), false);
});

test('double teams and matchups cut the target\'s scoring', () => {
  const star = createMatch(a, b, { seed: 1 }).view().sides[1].players[0].id;
  let plain = 0, doubled = 0;
  for (let seed = 1; seed <= 600; seed++) for (const dbl of [false, true]) {
    const m = createMatch(a, b, { seed, log: false });
    if (dbl) assert.ok(m.apply(0, { t: 'double', id: star }));
    while (!m.done) m.step();
    const pts = m.result().teams[1].lines.find(l => l.id === star)!.pts;
    if (dbl) doubled += pts; else plain += pts;
  }
  assert.ok(doubled < plain * 0.85, `${doubled} vs ${plain}`);
});

test('a saved half-coached game resumes exactly and counts in the season', () => {
  let s = newSeason(d, 'zal', 6);
  s.live = { v: 2, at: 0, actions: [] };
  const first = liveMatch(s)!;
  s.live = { v: 2, at: 0, actions: [] };
  for (let i = 0; i < 60; i++) first.match.step();
  for (const cmd of [{ t: 'timeout', talk: 'demand' }, { t: 'tactics', tactics: { pace: 'fast', focus: 'outside', defense: 'zone' } }] as const) {
    assert.ok(first.match.apply(first.side, cmd));
    s.live.actions.push({ at: 60, cmd });
  }
  for (let i = 0; i < 30; i++) first.match.step();
  s.live.at = 90;
  s = JSON.parse(JSON.stringify(s));
  const again = liveMatch(s)!;
  assert.deepEqual(again.match.view(), first.match.view());
  while (!again.match.done) again.match.step();
  const result = playRound(s, again.match.result())!;
  assert.equal(result, again.match.result() && result);
  assert.equal(s.live, undefined);
  const g = s.games.find(x => x.round === 1 && (x.home === 'zal' || x.away === 'zal'))!;
  assert.equal(g.hs, again.match.result().teams[0].score);
});
