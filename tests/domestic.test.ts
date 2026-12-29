import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { newSeason, playRound, finished, pending, standings, upgradeSave } from '../src/engine/season.ts';
import { ltStandings, inEL, inLKL } from '../src/engine/domestic.ts';
import * as C from '../src/engine/career.ts';

const d = JSON.parse(readFileSync(new URL('../src/data/database.json', import.meta.url), 'utf8'));
const run = (s: ReturnType<typeof newSeason>) => {
  let clicks = 0;
  while (!finished(s)) { playRound(s); s.economy.fired = false; assert.ok(++clicks < 200); }
  return clicks;
};

test('Kaunas plays the continental league, the domestic league and the cup', () => {
  const s = newSeason(d, 'zal', 11);
  run(s);
  assert.equal(standings(s).length, 20);
  assert.equal(ltStandings(s).length, 10);
  assert.ok(ltStandings(s).every(r => r.w + r.l === 36));
  assert.ok(s.champion && s.lt!.champion && s.cup!.champion);
  assert.equal(s.cup!.games.filter(g => g.series === 'Group').length, 12);
  assert.equal(s.cup!.games.filter(g => g.series!.startsWith('QF')).length, 8);
  assert.ok(s.games.filter(g => g.home === 'zal' || g.away === 'zal').length >= 38);
  assert.ok(s.lt!.games.filter(g => g.home === 'zal' || g.away === 'zal').length >= 36);
  const all = [...s.games, ...s.lt!.games, ...s.cup!.games];
  assert.ok(all.every(g => g.hs !== undefined));
});

test('a Lithuanian club is judged by the domestic league and can start a second season', () => {
  const s = newSeason(d, 'nep', 5);
  assert.equal(s.slot, 'lt');
  assert.ok(s.economy.goal <= 9);
  assert.ok(pending(s).some(g => g.home === 'nep' || g.away === 'nep'));
  run(s);
  C.startOffseason(s);
  assert.equal(s.career.history[0].wins + s.career.history[0].losses, 36);
  assert.equal(C.startNextSeason(s), true);
  assert.equal(s.week, 1);
  assert.equal(s.games.length, 380);
  assert.ok(s.games.every(g => g.home !== 'nep'));
  assert.ok(s.world.clubs.filter(c => inLKL(c) || inEL(c)).every(c => c.players.length >= 10));
  run(s);
});

test('a career saved before the Lithuanian league still plays without it', () => {
  const old = newSeason(d, 'mad', 2) as any;
  delete old.lt; delete old.ec; delete old.cl; delete old.cup; delete old.week; delete old.slot;
  old.world.clubs = old.world.clubs.filter((c: any) => !c.noEL);
  const s = upgradeSave(d, old);
  while (s.stage !== 'done') { playRound(s); s.economy.fired = false; }
  C.startOffseason(s);
  assert.equal(C.startNextSeason(s), true);
  assert.equal(s.lt, undefined);
});
