import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { simulateMatch, createMatch } from '../src/engine/match.ts';
import { DEFAULT_TACTICS, type Tactics, type TeamResult } from '../src/engine/types.ts';
import * as Sys from '../src/engine/system.ts';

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

test('a plan set before the game is used, and only against that opponent', () => {
  const guard = a.players[0].id, their = b.players[0].id;
  const plan = { goTo: guard, fouling: false, opponent: b.id, matchups: { [their]: guard }, double: their };
  const mine = createMatch(a, b, { seed: 1, homePlan: plan }).view().sides[0];
  assert.equal(mine.goTo, guard); assert.equal(mine.fouling, false); assert.equal(mine.double, their); assert.equal(mine.matchups[their], guard);
  const other = createMatch(a, b, { seed: 1, homePlan: { ...plan, opponent: 'someone-else' } }).view().sides[0];
  assert.equal(other.double, ''); assert.deepEqual(other.matchups, {});
});

test('computer coaches choose plays and coverage', () => {
  const plays = new Set<string>(), covers = new Set<string>();
  for (let i = 0; i + 1 < db.clubs.length && i < 60; i += 2) {
    const sides = createMatch(db.clubs[i], db.clubs[i + 1], { seed: i, ai: [true, true], aiStyle: true }).view().sides;
    for (const x of sides) { plays.add(x.tactics.play!); covers.add(x.tactics.coverage!); }
  }
  console.log([...plays].join(), '|', [...covers].join());
  assert.ok(plays.size >= 3 && covers.size >= 2);
});

test('a new system is learned by playing it, and the old one fades', () => {
  const knows: Sys.Knows = {}, zone = { ...DEFAULT_TACTICS, defense: 'zone' as const };
  assert.equal(Sys.drag(knows, DEFAULT_TACTICS, Sys.DEFENSE), 0);
  assert.ok(Sys.drag(knows, zone, Sys.DEFENSE) > 0);
  for (let i = 0; i < 5; i++) Sys.learn(knows, zone);
  assert.equal(Sys.known(knows, 'defense', 'zone'), 100);
  for (let i = 0; i < 40; i++) Sys.learn(knows, DEFAULT_TACTICS);
  assert.equal(Sys.known(knows, 'defense', 'zone'), 40);
  assert.equal(Sys.known(knows, 'defense', 'man'), 100);
});

test('playing something unfamiliar costs points', () => {
  const tac = { ...DEFAULT_TACTICS, defense: 'zone' as const, play: 'pnr' as const, coverage: 'drop' as const };
  const margin = (homeKnows?: Sys.Knows) => { let t = 0; for (let seed = 1; seed <= 600; seed++) { const r = simulateMatch(a, b, { seed, home: tac, homeKnows }); t += r.teams[0].score - r.teams[1].score; } return t / 600; };
  assert.ok(margin() > margin({}) + 1);
});
