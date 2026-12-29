// The NBA draft: a lottery for the clubs that missed the playoffs, then two rounds.
import type { Season } from './season.ts';
import { rankTable } from './season.ts';
import type { Player, Position } from './types.ts';
import { youth } from './career.ts';
import { Rng } from './rng.ts';
import * as M from './market.ts';
import { salaryCap, minimumSalary, isNBA } from './cap.ts';

export interface Draft { pool: Player[]; order: string[]; at: number; picks: { club: string; name: string }[] }

/** A rough grade for how good a prospect may become. */
export const grade = (p: Player) => (p.hidden.potential >= 88 ? 'A' : p.hidden.potential >= 81 ? 'B' : p.hidden.potential >= 74 ? 'C' : p.hidden.potential >= 66 ? 'D' : 'E');
export const onClock = (s: Season) => (s.draft && s.draft.at < s.draft.order.length ? s.draft.order[s.draft.at] : undefined);

export function startDraft(s: Season) {
  delete s.draft;
  if (!isNBA(s)) return;
  salaryCap(s);
  const rng = new Rng((s.seed + s.career.year * 8849) >>> 0);
  const clubs = s.world.clubs.filter(c => c.nat === 'nba').map(c => c.id);
  const worstFirst = rankTable(clubs, s.lt!.games.filter(g => g.stage === 'regular')).map(r => r.id).reverse();
  // The lottery: the fourteen weakest draw for the first four picks, the weakest with the best odds.
  const lottery = worstFirst.slice(0, 14), top: string[] = [];
  while (top.length < 4) {
    const left = lottery.filter(id => !top.includes(id));
    top.push(rng.weighted(left, id => 15 - lottery.indexOf(id)));
  }
  const positions: Position[] = ['PG','SG','SF','PF','C'];
  const pool = Array.from({ length: 70 }, (_, i) => youth(s, rng, i, positions[rng.int(0, 4)], { level: 78 - i * 0.3, potential: 90 - i * 0.35, age: [19, 22], id: `d${s.career.year}-${i}` }));
  s.draft = { pool, order: [...top, ...worstFirst.filter(id => !top.includes(id)), ...worstFirst], at: 0, picks: [] };
  runDraft(s);
}

const promise = (p: Player) => M.overall(p) + p.hidden.potential * 0.6;

function take(s: Season, id: string) {
  const d = s.draft!, club = s.world.clubs.find(c => c.id === d.order[d.at])!, p = d.pool.find(x => x.id === id)!;
  const pick = d.at + 1;
  d.pool = d.pool.filter(x => x !== p);
  club.players.push(p);
  s.economy.contracts[p.id] = pick <= 30
    ? { salary: Math.round(salaryCap(s) * (0.085 - (pick - 1) * 0.0024) / 10) * 10, years: 3, role: 'bench' }
    : { salary: minimumSalary(s), years: 2, role: 'bench' };
  d.picks.push({ club: club.id, name: p.name });
  d.at++;
  // Computer clubs make room by letting their weakest older player go.
  if (club.id !== s.club && club.players.length > M.MAX_ROSTER) {
    const cut = [...club.players].filter(x => x !== p).sort((a, b) => M.overall(a) - M.overall(b))[0];
    M.move(s, cut.id, undefined);
  }
  if (club.id === s.club) M.fixLineup(s);
}

/** Lets the other clubs pick until it is your turn, or to the end when `all` is set. */
export function runDraft(s: Season, all = false) {
  while (onClock(s) && (all || onClock(s) !== s.club)) take(s, [...s.draft!.pool].sort((a, b) => promise(b) - promise(a))[0].id);
}

/** Makes your pick; without an id, the scouts choose. */
export function draftPick(s: Season, id?: string): M.Reply {
  if (onClock(s) !== s.club) return { ok: false, text: 'You are not on the clock.' };
  const p = id ? s.draft!.pool.find(x => x.id === id) : [...s.draft!.pool].sort((a, b) => promise(b) - promise(a))[0];
  if (!p) return { ok: false, text: 'He has already been taken.' };
  take(s, p.id);
  runDraft(s);
  return { ok: true, text: `You drafted ${p.name}.` };
}
