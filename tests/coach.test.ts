import { test } from 'node:test';
import assert from 'node:assert/strict';
import db from '../src/data/database.json' with { type: 'json' };
import { createMatch } from '../src/engine/match.ts';
import { roleFit } from '../src/engine/roles.ts';
import type { Database } from '../src/engine/types.ts';
const clubs = (db as Database).clubs;
const play = (seed: number, opts = {}, h = 0, a = 1) => { const m = createMatch(clubs[h], clubs[a], { seed, ...opts }); while (!m.done) m.step(); return m.result(); };

test('the opposing coach calls timeouts, adjusts, and keeps scoring realistic', () => {
  let timeouts = 0, changes = 0, pts = 0;
  for (let seed = 1; seed <= 600; seed++) {
    const r = play(seed, { ai: [true, true] }, seed % 20, (seed + 7) % 20);
    timeouts += r.events.filter(e => e.text.startsWith('Timeout')).length;
    changes += r.events.filter(e => /switch to|double-team|speed up|slow the game/.test(e.text)).length;
    pts += r.teams[0].score + r.teams[1].score;
  }
  console.log('# timeouts', (timeouts / 600).toFixed(1), 'changes', (changes / 600).toFixed(1), 'points', (pts / 1200).toFixed(1));
  assert.ok(timeouts / 600 > 2 && timeouts / 600 < 10);
  assert.ok(changes > 0 && pts / 1200 > 82 && pts / 1200 < 92);
});

test('roles change how a player plays', () => {
  const guard = clubs[0].players[0], id = guard.id;
  const total = (role?: string) => {
    let ast = 0, fga = 0;
    for (let seed = 1; seed <= 500; seed++) {
      const l = play(seed, { log: false, homeRoles: role ? { [id]: role } : undefined }).teams[0].lines.find(x => x.id === id)!;
      ast += l.ast; fga += l.a2 + l.a3;
    }
    return { ast, fga };
  };
  const natural = total(), passer = total('floorGeneral'), scorer = total('shotCreator');
  assert.ok(roleFit(guard, 'floorGeneral') > 0);
  assert.ok(passer.ast > natural.ast && passer.fga < natural.fga);
  assert.ok(scorer.fga > natural.fga * 1.1);
});
