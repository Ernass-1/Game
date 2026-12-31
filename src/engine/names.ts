// Custom name packs: a spreadsheet-friendly CSV that renames the league, clubs and players.
import type { Database } from './types.ts';
import type { Season } from './season.ts';
import type { MatchResult } from './types.ts';

export interface NamePack {
  league?: string;
  clubs: Record<string, { name: string; short?: string; color?: string }>;
  players: Record<string, string>;
}
export const MAX_SIZE = 500_000;
const HEADER = ['type','id','name','short','color'];

const cell = (v: string) => (/[",;\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);

export function exportNames(db: Database): string {
  const rows = [HEADER, ['league', '', db.competition, '', '']];
  for (const c of db.clubs) rows.push(['club', c.id, c.name, c.short, c.color]);
  for (const p of [...db.clubs.flatMap(c => c.players), ...db.freeAgents]) rows.push(['player', p.id, p.name, '', '']);
  return rows.map(r => r.map(cell).join(',')).join('\n') + '\n';
}

/** Reads CSV with commas, semicolons (common in European Excel) or tabs (pasted from a spreadsheet). */
function rows(text: string): string[][] {
  const first = text.slice(0, text.indexOf('\n') + 1 || text.length);
  const sep = first.includes('\t') ? '\t' : first.includes(';') ? ';' : ',';
  const out: string[][] = [];
  let row: string[] = [], value = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch !== '"') value += ch;
      else if (text[i + 1] === '"') { value += '"'; i++; }
      else quoted = false;
    } else if (ch === '"' && value === '') quoted = true;
    else if (ch === sep) { row.push(value); value = ''; }
    else if (ch === '\n') { row.push(value); out.push(row); row = []; value = ''; }
    else if (ch !== '\r') value += ch;
  }
  if (value !== '' || row.length) { row.push(value); out.push(row); }
  return out;
}

export function parseNames(text: string, base: Database): { pack?: NamePack; errors: string[] } {
  if (text.length > MAX_SIZE) return { errors: ['The file is too large.'] };
  const [head, ...body] = rows(text.replace(/^\uFEFF/, ''));
  if (!head || HEADER.slice(0, 3).some((h, i) => head[i]?.trim().toLowerCase() !== h))
    return { errors: ['The first line must be: type,id,name,short,color'] };
  const clubs = new Set(base.clubs.map(c => c.id));
  const players = new Set([...base.clubs.flatMap(c => c.players), ...base.freeAgents].map(p => p.id));
  const pack: NamePack = { clubs: {}, players: {} }, errors: string[] = [];
  body.forEach((r, i) => {
    const [type = '', id = '', name = '', short = '', color = ''] = r.map(v => v.trim());
    if (r.every(v => !v.trim())) return;
    const bad = (why: string) => errors.push(`Line ${i + 2}: ${why}`);
    if (!name || name.length > 40) return bad('name must be 1 to 40 characters');
    if (type === 'league') pack.league = name;
    else if (type === 'club') {
      if (!clubs.has(id)) return bad(`unknown club id "${id}"`);
      if (short.length > 4) return bad('short name can be 4 characters at most');
      if (color && !/^#[0-9a-f]{6}$/i.test(color)) return bad('color must look like #00703c');
      pack.clubs[id] = { name, short: short || undefined, color: color || undefined };
    } else if (type === 'player') {
      if (!players.has(id)) return bad(`unknown player id "${id}"`);
      pack.players[id] = name;
    } else bad(`type must be league, club or player`);
  });
  return errors.length ? { errors } : { pack, errors };
}

/** A copy of the database with the pack's names. Anything the pack leaves out keeps its default. */
export function namedDatabase(base: Database, pack?: NamePack): Database {
  const db = structuredClone(base);
  if (!pack) return db;
  db.competition = pack.league ?? db.competition;
  for (const c of db.clubs) {
    const n = pack.clubs[c.id];
    if (n) Object.assign(c, { name: n.name, short: n.short ?? c.short, color: n.color ?? c.color });
  }
  for (const p of [...db.clubs.flatMap(c => c.players), ...db.freeAgents]) p.name = pack.players[p.id] ?? p.name;
  return db;
}

/** Renames a career in progress. Ratings, contracts and results are not touched. */
export function renameSeason(s: Season, base: Database, pack?: NamePack, last?: MatchResult) {
  const named = namedDatabase(base, pack);
  const clubs = new Map(named.clubs.map(c => [c.id, c]));
  const players = new Map([...named.clubs.flatMap(c => c.players), ...named.freeAgents].map(p => [p.id, p.name]));
  s.world.competition = named.competition;
  for (const c of s.world.clubs) { const n = clubs.get(c.id)!; Object.assign(c, { name: n.name, short: n.short, color: n.color }); }
  for (const p of [...s.world.clubs.flatMap(c => c.players), ...s.world.freeAgents]) p.name = players.get(p.id) ?? p.name;
  for (const [id, t] of Object.entries(s.career.totals)) t.name = players.get(id) ?? t.name;
  for (const team of last?.teams ?? []) for (const l of team.lines) l.name = players.get(l.id) ?? l.name;
}

/** What was typed into the in-game editor for one club (or for the free agents). Blank means the default name. */
export interface Edit { club?: { id: string; name: string; short: string; color: string }; players: Record<string, string> }

/** Folds an edit into the name pack, keeping only what differs from the database. */
export function editNames(base: Database, pack: NamePack | undefined, edit: Edit): { pack?: NamePack; error?: string } {
  const next: NamePack = structuredClone(pack ?? { clubs: {}, players: {} });
  const names = new Map([...base.clubs.flatMap(c => c.players), ...base.freeAgents].map(p => [p.id, p.name]));
  for (const [id, typed] of Object.entries(edit.players)) {
    const name = typed.trim();
    if (!names.has(id)) continue;
    if (name.length > 40) return { error: 'A name can be 40 characters at most.' };
    if (!name || name === names.get(id)) delete next.players[id]; else next.players[id] = name;
  }
  if (edit.club) {
    const c = base.clubs.find(x => x.id === edit.club!.id)!;
    const name = edit.club.name.trim() || c.name, short = edit.club.short.trim() || c.short, color = edit.club.color || c.color;
    if (name.length > 40) return { error: 'A name can be 40 characters at most.' };
    if (short.length > 4) return { error: 'A short name can be 4 characters at most.' };
    const clash = namedDatabase(base, pack).clubs.find(x => x.id !== c.id && x.short.toLowerCase() === short.toLowerCase());
    if (clash) return { error: `${clash.name} already uses the short name ${clash.short}.` };
    if (name === c.name && short === c.short && color === c.color) delete next.clubs[c.id];
    else next.clubs[c.id] = { name, short, color };
  }
  const empty = !next.league && !Object.keys(next.clubs).length && !Object.keys(next.players).length;
  return { pack: empty ? undefined : next };
}
