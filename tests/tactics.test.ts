import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { simulateMatch } from '../src/engine/match.ts';
import { DEFAULT_TACTICS, type Tactics, type TeamResult } from '../src/engine/types.ts';

const db = JSON.parse(readFileSync(new URL('../src/data/database.json', import.meta.url), 'utf8'));
const [a, b] = db.clubs;
const average = (extra: Partial<Tactics>, value: (mine: TeamResult, theirs: TeamResult) => number) => {
  let total = 0;
  for (let seed = 1; seed <= 300; seed++) {
    const r = simulateMatch(a, b, { seed, home: { ...DEFAULT_TACTICS, ...extra } });
    total += value(r.teams[0], r.teams[1]);
  }
  return total / 300;
};
const sum = (t: TeamResult, k: 'tov'|'pf'|'oreb'|'ast'|'a3') => t.lines.reduce((n, l) => n + l[k], 0);

test('the plain choices change nothing', () => {
  const named = { play: 'motion', coverage: 'normal', press: 'off', aggression: 'normal', glass: 'normal' } as const;
  assert.deepEqual(simulateMatch(a, b, { seed: 3, home: { ...DEFAULT_TACTICS, ...named } }), simulateMatch(a, b, { seed: 3 }));
});

test('each choice does what it says', () => {
  const theirTov = (e: Partial<Tactics>) => average(e, (_, t) => sum(t, 'tov'));
  assert.ok(theirTov({ press: 'on' }) > theirTov({}) + 0.8);
  assert.ok(theirTov({ coverage: 'trap' }) > theirTov({}));
  const fouls = (e: Partial<Tactics>) => average(e, m => sum(m, 'pf'));
  assert.ok(fouls({ aggression: 'hard' }) > fouls({}) + 2 && fouls({ aggression: 'careful' }) < fouls({}) - 2);
  const boards = (e: Partial<Tactics>) => average(e, m => sum(m, 'oreb'));
  assert.ok(boards({ glass: 'crash' }) > boards({ glass: 'back' }) + 1.5);
  const assists = (e: Partial<Tactics>) => average(e, m => sum(m, 'ast'));
  assert.ok(assists({ play: 'offball' }) > assists({ play: 'iso' }) + 2);
});

test('no single choice wins games by itself', () => {
  const margin = (e: Partial<Tactics>) => average(e, (m, t) => m.score - t.score);
  const base = margin({});
  for (const e of [{ play: 'pnr' }, { play: 'iso' }, { play: 'post' }, { play: 'offball' }, { coverage: 'drop' }, { coverage: 'hedge' }, { coverage: 'trap' }, { press: 'on' }, { aggression: 'hard' }, { aggression: 'careful' }, { glass: 'crash' }, { glass: 'back' }] as Partial<Tactics>[]) {
    const gain = margin(e) - base;
    console.log(JSON.stringify(e), gain.toFixed(1));
    assert.ok(Math.abs(gain) < 6, `${JSON.stringify(e)} ${gain.toFixed(1)}`);
  }
});
