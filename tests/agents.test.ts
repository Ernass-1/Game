import { test } from 'node:test';
import assert from 'node:assert/strict';
import db from '../src/data/database.json' with { type: 'json' };
import type { Database } from '../src/engine/types.ts';
import { newSeason } from '../src/engine/season.ts';
import { agent, remember, standing, agentPrice } from '../src/engine/agents.ts';

const d = db as unknown as Database;

test('agents are shared among players and remember how you deal with them', () => {
  const players = d.clubs.flatMap(c => c.players);
  assert.equal(new Set(players.map(p => agent(p).name)).size, 12);
  const s = newSeason(d, 'tgal', 3), p = players[0], colleague = players.find(x => x !== p && agent(x).name === agent(p).name)!;
  const before = agentPrice(s, colleague);
  for (let i = 0; i < 8; i++) remember(s, p, 2);
  assert.equal(standing(s, colleague), 10);
  assert.ok(agentPrice(s, colleague) < before);
});
