import { test } from 'node:test';
import assert from 'node:assert/strict';
import db from '../src/data/database.json' with { type: 'json' };
import type { Database } from '../src/engine/types.ts';
import { newSeason } from '../src/engine/season.ts';
import * as M from '../src/engine/market.ts';
import * as Mo from '../src/engine/morale.ts';
import * as T from '../src/engine/talks.ts';
import { makeBid } from '../src/engine/deals.ts';
import { Rng } from '../src/engine/rng.ts';

const d = db as unknown as Database;

test('a miserable player asks to leave, will not renew, and takes it back when happier', () => {
  const s = newSeason(d, 'zal', 4), p = M.roster(s)[2];
  (s.career.morale ??= {})[p.id] = 5;
  Mo.requests(s);
  assert.ok(Mo.wantsOut(s, p.id));
  const r = T.propose(s, p.id, { salary: 5000, years: 2, role: 'star' });
  assert.ok(!r.ok && /wants to leave/.test(r.text), r.text);
  s.career.morale![p.id] = 75;
  Mo.requests(s);
  assert.ok(!Mo.wantsOut(s, p.id));
});

test('listing a player brings offers for him', () => {
  const s = newSeason(d, 'zal', 4), p = [...M.roster(s)].sort((a, b) => M.overall(b) - M.overall(a))[4];
  assert.ok(Mo.toggleListed(s, p.id).ok);
  assert.ok(Mo.morale(s, p.id) < 65);
  const rng = new Rng(1);
  for (let i = 0; i < 20 && !s.economy.bids?.length; i++) makeBid(s, rng, 0.1);
  assert.equal(s.economy.bids![0].player, p.id);
  Mo.toggleListed(s, p.id);
  assert.ok(!Mo.listed(s, p.id));
});
