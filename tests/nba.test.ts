import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { newSeason, playRound, finished } from '../src/engine/season.ts';
import * as C from '../src/engine/career.ts';
import * as M from '../src/engine/market.ts';
import * as cap from '../src/engine/cap.ts';
import * as D from '../src/engine/draft.ts';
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
  C.startNextSeason(s, db);
  assert.equal(s.draft, undefined);
  for (const c of s.world.clubs.filter(c => c.nat === 'nba')) assert.ok(c.players.length <= M.MAX_ROSTER, c.id);
});
