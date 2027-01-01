import { test } from 'node:test';
import assert from 'node:assert/strict';
import db from '../src/data/database.json' with { type: 'json' };
import { newSeason, playRound } from '../src/engine/season.ts';
import * as M from '../src/engine/market.ts';
import * as Mo from '../src/engine/morale.ts';
import * as St from '../src/engine/staff.ts';
import type { Database } from '../src/engine/types.ts';
const d = db as Database;

test('a benched star grows unhappy and a kept promise wins him back', () => {
  const s = newSeason(d, 'zal', 7);
  const star = [...M.roster(s)].sort((a, b) => M.overall(b) - M.overall(a))[0];
  const sit = () => {
    const l = s.lineup, sub = M.roster(s).find(p => !l.starters.includes(p.id))!;
    if (l.starters.includes(star.id)) l.starters.splice(l.starters.indexOf(star.id), 1, sub.id);
    l.minutes[sub.id] += l.minutes[star.id]; l.minutes[star.id] = 0;
  };
  sit();
  // A team player takes longer to lose heart than others.
  for (let i = 0; i < 30 && (i < 16 || Mo.morale(s, star.id) >= 40); i++) { delete s.career.injuries[star.id]; playRound(s); }
  assert.ok(Mo.morale(s, star.id) < 40, `morale ${Mo.morale(s, star.id)}`);
  assert.ok(Mo.complaints(s).some(p => p.id === star.id));
  assert.ok(Mo.moraleBoost(Mo.morale(s, star.id)) < 0);
  assert.equal(Mo.talk(s, star.id, 'promise').ok, true);
  assert.equal(Mo.talk(s, star.id, 'promise').ok, false);
  const promise = s.career.promises![star.id];
  const before = Mo.morale(s, star.id);
  s.lineup = M.autoLineup(s);
  for (let i = 0; i < 20 && s.career.promises![star.id]; i++) { delete s.career.injuries[star.id]; playRound(s); }
  assert.equal(s.career.promises![star.id], undefined);
  assert.ok(promise.total / promise.played >= promise.minutes - 1);
  assert.ok(Mo.morale(s, star.id) > before);
});

test('staff cost money, can be replaced and change what they look after', () => {
  const s = newSeason(d, 'zal', 8);
  assert.equal(St.edge(s, 'scout'), 0);
  assert.equal(M.maxScouted(s), M.MAX_SCOUTED);
  const best = St.candidates(s, 'scout')[0], cash = s.economy.cash, pay = St.severance(s, 'scout');
  s.career.reputation = 99;
  const top = St.candidates(s, 'scout')[0];
  assert.ok(top.rating >= best.rating && top.rating >= 75);
  assert.equal(St.hire(s, 'scout', top.name).ok, true);
  assert.equal(s.economy.cash, cash - pay);
  assert.ok(M.maxScouted(s) > M.MAX_SCOUTED);
  playRound(s);
  assert.ok(s.economy.ledger.some(x => x.text === 'Coaching staff'));
});
