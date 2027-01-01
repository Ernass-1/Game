import { test } from 'node:test';
import assert from 'node:assert/strict';
import db from '../src/data/database.json' with { type: 'json' };
import type { Database } from '../src/engine/types.ts';
import { nerve } from '../src/engine/nerve.ts';
import { simulateMatch } from '../src/engine/match.ts';

const clubs = (db as unknown as Database).clubs;
const players = clubs.flatMap(c => c.players);

test('most players are steady, a few rise to it and a few freeze', () => {
  const share = (n: string) => players.filter(p => nerve(p) === n).length / players.length;
  assert.ok(share('clutch') > 0.06 && share('clutch') < 0.22, `clutch ${share('clutch')}`);
  assert.ok(share('nervy') > 0.08 && share('nervy') < 0.25, `nervy ${share('nervy')}`);
});

test('a knockout game plays differently, and older saved games do not', () => {
  const score = (seed: number, o: object) => simulateMatch(clubs[0], clubs[1], { seed, log: false, ...o }).teams.map(t => t.score).join('-');
  const seeds = [1, 2, 3, 4, 5, 6];
  assert.ok(seeds.some(n => score(n, { big: true }) !== score(n, {})));
  assert.ok(seeds.every(n => score(n, { big: true, noNerves: true }) === score(n, { noNerves: true })));
});
