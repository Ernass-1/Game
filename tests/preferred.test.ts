import { test } from 'node:test';
import assert from 'node:assert/strict';
import db from '../src/data/database.json' with { type: 'json' };
import type { Database } from '../src/engine/types.ts';
import { preferredRole, preferredPace, ROLES, roleFit } from '../src/engine/roles.ts';

const players = (db as unknown as Database).clubs.flatMap(c => c.players);

test('players want a role that suits their position and their skills', () => {
  for (const p of players) {
    const r = preferredRole(p);
    assert.ok(ROLES[r]);
    if (p.pos === 'C') assert.notEqual(r, 'floorGeneral');
    if (p.pos === 'PG') assert.notEqual(r, 'rimProtector');
  }
  assert.ok(new Set(players.map(preferredRole)).size === Object.keys(ROLES).length);
  const fit = players.reduce((t, p) => t + roleFit(p, preferredRole(p)), 0) / players.length;
  assert.ok(fit > 55, `${fit}`);
  assert.ok(players.some(p => preferredPace(p) === 'fast') && players.some(p => preferredPace(p) === 'slow'));
});
