import { test } from 'node:test';
import assert from 'node:assert/strict';
import db from '../src/data/database.json' with { type: 'json' };
import type { Database } from '../src/engine/types.ts';
import { createMatch, simulateMatch } from '../src/engine/match.ts';
import { grade } from '../src/engine/grades.ts';
import { preview } from '../src/engine/preview.ts';
import { newSeason } from '../src/engine/season.ts';

const d = db as unknown as Database;

test('ratings stay between 1 and 10 and sit near six', () => {
  const marks: number[] = [];
  for (let seed = 1; seed <= 10; seed++) for (const t of simulateMatch(d.clubs[0], d.clubs[1], { seed, log: false }).teams)
    for (const l of t.lines) if (l.sec >= 600) marks.push(grade(l).mark);
  const mean = marks.reduce((a, b) => a + b, 0) / marks.length;
  assert.ok(marks.every(m => m >= 1 && m <= 10));
  assert.ok(mean > 5.4 && mean < 7, `mean ${mean}`);
});

test('a team talk is allowed once before tip-off and once at half-time', () => {
  const m = createMatch(d.clubs[0], d.clubs[1], { seed: 1 });
  assert.ok(m.apply(0, { t: 'speech', tone: 'calm' }));
  assert.ok(!m.apply(0, { t: 'speech', tone: 'fire' }));
  m.step();
  assert.ok(!m.atBreak(0) && !m.apply(0, { t: 'speech', tone: 'calm' }));
  while (m.view().period < 3) m.step();
  assert.ok(m.apply(0, { t: 'speech', tone: 'demand' }));
});

test('the opponent report gives advice for most clubs', () => {
  const s = newSeason(d, 'tgal', 3), others = s.world.clubs.filter(c => c.id !== s.club);
  assert.ok(others.filter(c => preview(s, c.id).advice.length).length > others.length / 2);
});
