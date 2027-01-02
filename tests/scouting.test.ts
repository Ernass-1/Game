import { test } from 'node:test';
import assert from 'node:assert/strict';
import db from '../src/data/database.json' with { type: 'json' };
import type { Database } from '../src/engine/types.ts';
import { newSeason, playRound } from '../src/engine/season.ts';
import { regions, covered, travel } from '../src/engine/scouting.ts';

import * as M from '../src/engine/market.ts';

const d = db as unknown as Database;

test('a mission slowly builds knowledge of one region and no other', () => {
  const s = newSeason(d, 'tgal', 3);
  assert.ok(regions(s).length >= 3);
  s.economy.mission = { region: 'free', focus: 'young' };
  const inside = covered(s, s.economy.mission), outside = s.world.clubs.find(c => c.id !== s.club)!.players[0];
  assert.ok(inside.length && inside.every(p => p.age <= 23));
  for (let i = 0; i < 60; i++) travel(s);
  assert.ok(inside.every(p => s.economy.knowledge[p.id] > 0.3 && s.economy.knowledge[p.id] <= 0.65));
  assert.equal(s.economy.knowledge[outside.id], undefined);
  playRound(s);
});

test('a shortlist keeps players who are not yours', () => {
  const s = newSeason(d, 'tgal', 3), target = s.world.freeAgents[0], own = s.world.clubs.find(c => c.id === s.club)!.players[0];
  M.toggleShortlist(s, target.id); M.toggleShortlist(s, own.id);
  assert.deepEqual(M.shortlist(s).map(p => p.id), [target.id]);
  M.toggleShortlist(s, target.id);
  assert.equal(M.shortlist(s).length, 0);
});
