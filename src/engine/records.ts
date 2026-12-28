// Season awards, every player's career lines, and the records your teams set.
import { roster } from './market.ts';
import { morale } from './morale.ts';
import { allStats, primary, ltStandings } from './domestic.ts';
import { standings, type Season, type Totals } from './season.ts';
import type { Club, MatchResult, Player, Position } from './types.ts';

export interface SeasonLine { year: number; club: string; g: number; pts: number; reb: number; ast: number }
export interface Mark { value: number; name: string; year: number }
export interface Records { pts?: Mark; reb?: Mark; ast?: Mark; margin?: Mark; streak?: Mark; run: number }
export interface Awards { mvp: string; scorer: string; young: string; defender: string; five: string[] }
const POSITIONS: Position[] = ['PG','SG','SF','PF','C'];

export function recordGame(s: Season, result: MatchResult) {
  const side = result.teams[0].clubId === s.club ? 0 : 1, mine = result.teams[side], theirs = result.teams[1 - side];
  if (mine.clubId !== s.club) return;
  const r = (s.career.records ??= { run: 0 }), year = s.career.year;
  const beat = (key: 'pts'|'reb'|'ast'|'margin'|'streak', value: number, name: string) => { if (value > (r[key]?.value ?? 0)) r[key] = { value, name, year }; };
  for (const l of mine.lines) { beat('pts', l.pts, l.name); beat('reb', l.oreb + l.dreb, l.name); beat('ast', l.ast, l.name); }
  const opponent = s.world.clubs.find(c => c.id === theirs.clubId)?.short ?? theirs.clubId;
  beat('margin', mine.score - theirs.score, `${mine.score}-${theirs.score} against ${opponent}`);
  r.run = mine.score > theirs.score ? r.run + 1 : 0;
  beat('streak', r.run, s.world.clubs.find(c => c.id === s.club)!.short);
}

/** Hands out the awards of the main competition and remembers who won what. Call before anyone ages or moves. */
export function seasonAwards(s: Season): Awards {
  const lt = primary(s) === 'lt', stats = lt ? s.lt!.stats : s.stats;
  const wins = new Map((lt ? ltStandings(s) : standings(s)).map(r => [r.id, r.w]));
  const info = new Map(s.world.clubs.flatMap(c => c.players.map(p => [p.id, { p, c }] as const)));
  const eligible = Object.entries(stats).filter(([id, t]) => info.has(id) && t.g >= 15).map(([id, t]) => ({ id, t, ...info.get(id)! }));
  type Row = { id: string; t: Totals; p: Player; c: Club };
  const per = ({ t }: Row) => (t.pts + t.reb * 0.8 + t.ast * 1.2 + (t.stl + t.blk) * 1.5) / t.g;
  const value = (x: Row) => per(x) + (wins.get(x.c.id) ?? 0) * 0.25;
  const defence = (x: Row) => (x.t.stl * 2 + x.t.blk * 2 + x.t.reb * 0.3) / x.t.g + (x.p.ratings.defIQ + x.p.ratings.perimeterD + x.p.ratings.interiorD) / 60;
  const top = (f: (x: Row) => number, rows: Row[] = eligible) => [...rows].sort((a, b) => f(b) - f(a) || a.id.localeCompare(b.id))[0];
  const give = (x: Row | undefined, title: string) => {
    if (!x) return '—';
    ((s.career.awards ??= {})[x.id] ??= []).push(`${s.career.year} ${title}`);
    if (x.c.id === s.club) (s.career.morale ??= {})[x.id] = Math.min(100, morale(s, x.id) + 6);
    return `${x.p.name} (${x.c.short})`;
  };
  return {
    mvp: give(top(value), 'MVP'), scorer: give(top(x => x.t.pts / x.t.g), 'Top scorer'),
    young: give(top(per, eligible.filter(x => x.p.age <= 22)), 'Best young player'), defender: give(top(defence), 'Best defender'),
    five: POSITIONS.map(pos => give(top(value, eligible.filter(x => x.p.pos === pos)), 'All-League Five')),
  };
}

/** Adds this season to every player's career. Call once, at the end of the season. */
export function recordSeason(s: Season) {
  const stats = allStats(s), all = (s.career.seasons ??= {});
  for (const c of s.world.clubs) for (const p of c.players) {
    const t = stats[p.id];
    if (t?.g) (all[p.id] ??= []).push({ year: s.career.year, club: c.short, g: t.g, pts: t.pts, reb: t.reb, ast: t.ast });
  }
}

export const yourAwards = (s: Season) => roster(s).flatMap(p => (s.career.awards?.[p.id] ?? []).map(a => ({ name: p.name, award: a })));
