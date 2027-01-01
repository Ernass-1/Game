// A world has to hold together over many seasons: ratings, money and squads.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import db from '../src/data/database.json' with { type: 'json' };
import type { Database } from '../src/engine/types.ts';
import { newSeason } from '../src/engine/season.ts';
import { snapshot, year } from '../scripts/seasons.ts';
import { readSave } from '../src/engine/savefile.ts';

const d = db as unknown as Database;

for (const [name, club] of [['Europe', 'tgal'], ['the NBA', 'nbos']]) {
  test(`${name} stays believable over twelve seasons`, () => {
    const s = newSeason(d, club, 7), start = snapshot(s);
    for (let i = 1; i <= 12; i++) {
      year(s);
      const now = snapshot(s), when = `season ${i}`;
      assert.ok(Math.abs(now.squad - start.squad) < 3, `${when}: average squad ${now.squad.toFixed(1)}, began at ${start.squad.toFixed(1)}`);
      assert.ok(now.stars < start.stars * 2.2, `${when}: ${now.stars} stars, began with ${start.stars}`);
      assert.ok(now.budget < start.budget * 4 && now.cash >= 0 && now.cash < now.budget, `${when}: budget ${now.budget}, cash ${now.cash}`);
      assert.ok(now.minRoster >= 10 && now.maxRoster <= 16, `${when}: squads of ${now.minRoster} to ${now.maxRoster}`);
      assert.ok(now.age > 24 && now.age < 30, `${when}: average age ${now.age.toFixed(1)}`);
      assert.equal(now.ids, 0, `${when}: a player is in two places`);
      for (const c of s.world.clubs.filter(c => c.id !== s.club)) for (const pos of ['PG','SG','SF','PF','C']) assert.ok(c.players.some(p => p.pos === pos), `${when}: ${c.name} has no ${pos}`);
    }
    readSave(d, JSON.stringify({ season: s }));
  });
}
