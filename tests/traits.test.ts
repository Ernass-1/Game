import { test } from 'node:test';
import assert from 'node:assert/strict';
import db from '../src/data/database.json' with { type: 'json' };
import type { Database, Player } from '../src/engine/types.ts';
import { trait, TRAITS, type Trait } from '../src/engine/traits.ts';
import { newSeason } from '../src/engine/season.ts';
import { asking } from '../src/engine/market.ts';

const d = db as unknown as Database, players = d.clubs.flatMap(c => c.players);
const count = (t?: Trait) => players.filter(p => trait(p) === t).length / players.length;

test('every trait turns up, and plenty of players have none', () => {
  for (const t of Object.keys(TRAITS) as Trait[]) assert.ok(count(t) > 0.03 && count(t) < 0.3, `${t}: ${count(t)}`);
  assert.ok(count(undefined) > 0.25 && count(undefined) < 0.6, `none: ${count(undefined)}`);
});

test('a player keeps his character as he develops', () => {
  const p = structuredClone(players[5]), before = trait(p);
  p.age += 8;
  for (const a of Object.keys(p.ratings) as (keyof Player['ratings'])[]) p.ratings[a] = 40;
  assert.equal(trait(p), before);
});

test('ambitious players ask for more than loyal ones of the same ability', () => {
  const s = newSeason(d, 'tgal', 3), mine = s.world.clubs.find(c => c.id === s.club)!.players;
  const p = mine[3], ambitious: Player = { ...p, hidden: { ...p.hidden, ambition: 90, loyalty: 20 } };
  const loyal: Player = { ...p, hidden: { ...p.hidden, ambition: 30, loyalty: 90 } };
  assert.ok(asking(s, ambitious, 'rotation') > asking(s, loyal, 'rotation'));
});
