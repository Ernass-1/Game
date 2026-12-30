import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { newSeason, pending, finished, upgradeSave } from '../src/engine/season.ts';
import * as D from '../src/engine/days.ts';
import * as C from '../src/engine/career.ts';

const db = JSON.parse(readFileSync(new URL('../src/data/database.json', import.meta.url), 'utf8'));

/** Plays a whole season through the clock, as the game does. */
function play(club: string) {
  const s = newSeason(db, club, 5), played: number[] = [];
  for (let i = 0; i < 500 && !finished(s) && !s.economy.fired; i++) {
    const before = D.today(s);
    if (D.gameToday(s)) { played.push(before); assert.ok(D.playToday(s)); assert.equal(D.today(s), before); }
    else { D.advanceDay(s); if (!finished(s) && !s.economy.fired) assert.equal(D.today(s), before + D.DAY); }
  }
  assert.ok(finished(s) || s.economy.fired);
  return { s, played };
}

test('the season moves a day at a time and stops for your games', () => {
  for (const club of ['nden', db.clubs[0].id, 'zal']) {
    const { s, played } = play(club);
    assert.ok(played.length > 20, `${club}: ${played.length}`);
    assert.equal(new Set(played).size, played.length, 'never two games in a day');
    C.startOffseason(s);
    if (!s.economy.fired) { C.startNextSeason(s, db); assert.ok(!D.gameToday(s)); assert.equal(D.matchDate(s)! - D.today(s), 7 * D.DAY); }
  }
});

test('nothing is played before its date', () => {
  const s = newSeason(db, 'zal', 1), first = D.matchDate(s)!;
  for (let i = 0; i < 6; i++) D.advanceDay(s);
  assert.equal(D.matchDate(s), first);
  assert.ok(pending(s).every(g => g.hs === undefined));
});

test('injuries end on a date', () => {
  const s = newSeason(db, 'zal', 2), id = s.lineup.starters[0];
  s.career.injuries[id] = { until: D.today(s) + 3 * D.DAY, name: 'Knock', knock: true };
  D.advanceDay(s); D.advanceDay(s);
  assert.ok(s.career.injuries[id]);
  assert.match(D.advanceDay(s)!, /fit again/);
  assert.equal(s.career.injuries[id], undefined);
  const old: any = structuredClone(newSeason(db, 'zal', 2));
  delete old.today; old.career.injuries[id] = { rounds: 2, name: 'Knock', knock: true };
  assert.ok(upgradeSave(db, old).career.injuries[id].until > D.today(old));
});

test('the assistant can play your games while the days pass', async () => {
  const { newSeason } = await import('../src/engine/season.ts');
  const { advanceDay } = await import('../src/engine/days.ts');
  const { readFileSync } = await import('node:fs');
  const db = JSON.parse(readFileSync(new URL('../src/data/database.json', import.meta.url), 'utf8'));
  const s = newSeason(db, 'zal', 5);
  let played = 0;
  for (let i = 0; i < 60; i++) { assert.notEqual(advanceDay(s, () => played++), 'Game day'); s.economy.fired = false; }
  assert.ok(played >= 8, `played ${played}`);
});

test('every club you can pick can start a career and play', async () => {
  const { newSeason } = await import('../src/engine/season.ts');
  const { advanceDay } = await import('../src/engine/days.ts');
  const { playable } = await import('../src/engine/domestic.ts');
  const { readFileSync } = await import('node:fs');
  const db = JSON.parse(readFileSync(new URL('../src/data/database.json', import.meta.url), 'utf8'));
  for (const c of db.clubs.filter(playable)) {
    const s = newSeason(db, c.id, 3);
    for (let i = 0; i < 6; i++) { advanceDay(s, () => {}); s.economy.fired = false; }
  }
});
