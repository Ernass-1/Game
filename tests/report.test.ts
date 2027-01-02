import { test } from 'node:test';
import assert from 'node:assert/strict';
import db from '../src/data/database.json' with { type: 'json' };
import type { Database } from '../src/engine/types.ts';
import { newSeason } from '../src/engine/season.ts';
import { potential, tips, price } from '../src/engine/report.ts';
import { staff } from '../src/engine/staff.ts';

const d = db as unknown as Database;

test('scouting narrows the estimate, and a better scout narrows it more', () => {
  const s = newSeason(d, 'tgal', 3), young = s.world.freeAgents.concat(s.world.clubs[1].players).filter(p => p.age <= 22);
  const width = () => young.reduce((t, p) => { const [lo, hi] = potential(s, p); assert.ok(lo <= hi && hi <= 99); return t + hi - lo; }, 0) / young.length;
  const unwatched = width();
  for (const p of young) s.economy.knowledge[p.id] = 1;
  const watched = width();
  assert.ok(watched < unwatched);
  staff(s).scout.rating = 90;
  assert.ok(width() < watched);
});

test('tips are young players the club could pay for', () => {
  const s = newSeason(d, 'tgal', 3), list = tips(s);
  assert.ok(list.length > 0);
  assert.ok(list.every(p => p.age <= 23 && price(s, p) <= s.economy.salaryBudget * 0.15 && !s.world.clubs.find(c => c.id === s.club)!.players.includes(p)));
});
