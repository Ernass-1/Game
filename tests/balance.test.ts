// The engine's output has to stay close to real basketball, whatever else changes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import db from '../src/data/database.json' with { type: 'json' };
import type { Database } from '../src/engine/types.ts';
import { inEL, clubNation } from '../src/engine/domestic.ts';
import { measure } from '../scripts/measure.ts';

const clubs = (db as unknown as Database).clubs;
const between = (value: number, lo: number, hi: number, what: string) =>
  assert.ok(value >= lo && value <= hi, `${what} is ${value.toFixed(3)}, expected ${lo} to ${hi}`);
type Ranges = Record<string, [number, number]>;
const check = (list: typeof clubs, ranges: Ranges) => {
  const m = measure(list, 1500) as unknown as Record<string, number>;
  for (const [k, [lo, hi]] of Object.entries(ranges)) between(m[k], lo, hi, k);
};

test('40-minute games look like European basketball', () => {
  check(clubs.filter(inEL), { pts: [82, 92], reb: [33, 40], ast: [17, 23], stl: [5, 8], blk: [1.8, 3.4], tov: [11, 14.5], pf: [19, 24],
    p2: [.52, .58], p3: [.34, .39], pft: [.74, .82], a3: [24, 31], fta: [16, 23], ot: [.01, .07], margin: [9, 17] });
});

test('48-minute games look like the NBA', () => {
  check(clubs.filter(c => clubNation(c) === 'nba'), { pts: [110, 121], reb: [42, 54], ast: [23, 30], stl: [6.5, 9.5], blk: [4, 6], tov: [13, 16.5],
    pf: [18, 24], p2: [.52, .58], p3: [.34, .39], pft: [.76, .84], a3: [33, 41], fta: [20, 27], margin: [10, 19] });
});

test('better squads win more often without it being certain', () => {
  const m = measure(clubs.filter(c => !c.lower && clubNation(c) !== 'nba'), 6000);
  const [close, clear, big, huge] = m.better;
  between(close.share, .48, .65, 'near equals');
  between(clear.share, .6, .8, 'a clear gap');
  between(big.share, .78, .95, 'a big gap');
  between(huge.share, .9, .995, 'a huge gap');
});
