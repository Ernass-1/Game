import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { simulateMatch, type Options } from '../src/engine/match.ts';
import { DEFAULT_TACTICS, type Tactics } from '../src/engine/types.ts';

const db = JSON.parse(readFileSync(new URL('../src/data/database.json', import.meta.url), 'utf8'));
const [home, away] = db.clubs;
/** One side's box scores added up over many games. */
function total(opts: Partial<Options>, pick: (lines: any[]) => number, side = 0) {
  let sum = 0;
  for (let seed = 1; seed <= 150; seed++) sum += pick(simulateMatch(home, away, { seed, log: false, ...opts }).teams[side].lines);
  return sum;
}
const with_ = (x: Partial<Tactics>): Tactics => ({ ...DEFAULT_TACTICS, ...x });
const threes = (l: any[]) => l.reduce((t, p) => t + p.a3, 0);

test('an instruction changes what that player does', () => {
  const star = home.players[0].id, of = (f: (p: any) => number) => (l: any[]) => f(l.find(p => p.id === star));
  const shots = of(p => p.a2 + p.a3), assists = of(p => p.ast);
  assert.ok(total({ homeOrders: { [star]: 'shoot' } }, shots) > total({}, shots) * 1.1);
  assert.ok(total({ homeOrders: { [star]: 'create' } }, shots) < total({}, shots) * 0.9);
  assert.ok(total({ homeOrders: { [star]: 'create' } }, assists) > total({}, assists));
});

test('five out shoots more threes and helping hard gives the other side more of them', () => {
  assert.ok(total({ home: with_({ play: 'fiveout' }) }, threes) > total({}, threes) * 1.05);
  assert.ok(total({ home: with_({ play: 'horns' }) }, threes) > 0);
  assert.ok(total({ home: with_({ play: 'spain' }) }, threes) > 0);
  const made = (l: any[]) => l.reduce((t, p) => t + p.m3, 0);
  assert.ok(total({ home: with_({ help: 'collapse' }) }, made, 1) > total({ home: with_({ help: 'stay' }) }, made, 1));
});
