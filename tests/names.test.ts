import { test } from 'node:test';
import assert from 'node:assert/strict';
import db from '../src/data/database.json' with { type: 'json' };
import { exportNames, parseNames, namedDatabase, renameSeason } from '../src/engine/names.ts';
import { newSeason, playRound } from '../src/engine/season.ts';
import type { Database } from '../src/engine/types.ts';
const d = db as Database;

test('the template imports back unchanged, with commas or semicolons', () => {
  for (const text of [exportNames(d), '\uFEFF' + exportNames(d).replace(/,/g, ';').replace(/\n/g, '\r\n')]) {
    const { pack, errors } = parseNames(text, d);
    assert.deepEqual(errors, []);
    assert.deepEqual(namedDatabase(d, pack), d);
  }
});

test('renaming changes names only, and can be undone', () => {
  const s = newSeason(d, 'zal', 2);
  playRound(s);
  const before = structuredClone(s);
  const { pack } = parseNames('type,id,name,short,color\nleague,,My League\nclub,zal,"Žalia, giria",ŽG,#008000\nplayer,zal-p1,Jonas Jonaitis\n', d);
  renameSeason(s, d, pack);
  const c = s.world.clubs.find(x => x.id === 'zal')!;
  assert.equal(c.name, 'Žalia, giria');
  assert.equal(c.players.find(p => p.id === 'zal-p1')!.name, 'Jonas Jonaitis');
  assert.equal(s.world.competition, 'My League');
  renameSeason(s, d);
  assert.deepEqual(s, before);
});

test('bad files are rejected with a line number', () => {
  for (const line of ['club,nope,X', 'player,zzz,X', 'club,zal,X,TOOLONG', 'club,zal,X,X,red;}', 'thing,a,b', 'player,zal-p1,']) {
    const r = parseNames('type,id,name,short,color\n' + line, d);
    assert.equal(r.pack, undefined, line);
    assert.match(r.errors[0], /^Line 2/);
  }
  assert.equal(parseNames('hello', d).pack, undefined);
});

test('the in-game editor changes only what was typed, and undoes itself', async () => {
  const { editNames } = await import('../src/engine/names.ts');
  const data = (await import('../src/data/database.json', { with: { type: 'json' } })).default as any;
  const c = data.clubs[0], p = c.players[0], other = data.clubs[1];
  const club = { id: c.id, name: c.name, short: c.short, color: c.color };
  const edited = editNames(data, undefined, { club: { ...club, name: 'My Club' }, players: { [p.id]: 'My Player' } });
  assert.equal(edited.pack!.clubs[c.id].name, 'My Club');
  assert.equal(edited.pack!.players[p.id], 'My Player');
  assert.ok(editNames(data, undefined, { club: { ...club, short: other.short }, players: {} }).error);
  assert.equal(editNames(data, edited.pack, { club, players: { [p.id]: '' } }).pack, undefined);
});
