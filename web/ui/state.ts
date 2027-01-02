// What more than one screen needs to read. Only app.ts changes it, through the setters.
import data from '../../src/data/database.json';
import type { Database } from '../../src/engine/types.ts';
import type { Season, liveMatch } from '../../src/engine/season.ts';
import type { LiveView } from '../../src/engine/match.ts';
import type { Coach, Rules } from '../../src/engine/coach.ts';
import type { Role } from '../../src/engine/market.ts';

export const base = data as Database;
/** The database with any custom names applied. */
export let db = base;
export let season: Season | undefined;
export const setDb = (next: Database) => { db = next; };
export const setSeason = (next: Season) => { season = next; };

/** What the screens remember between redraws: choices, half-filled forms and messages. */
export const ui = {
  open: undefined as string | undefined, squad: undefined as string | undefined, from: 'free', flash: '', posFilter: 'All', calMonth: undefined as number | undefined,
  offerRole: 'rotation' as Role, offerYears: undefined as number | undefined,
  /** The two players being compared. */ compare: ['', ''] as [string, string],
  swap: { with: '', give: new Set<string>(), get: new Set<string>() },
  draft: undefined as Set<string> | undefined, liveNote: '', watching: false, editing: '',
  coach: undefined as ReturnType<typeof liveMatch>, boardBefore: undefined as LiveView | undefined,
};
/** The new career being set up: the coach, and the club being looked over. */
export const career = {
  league: 'el', club: undefined as string | undefined, search: '', preview: undefined as Season | undefined, seed: 0,
  profile: { name: '', age: 40, nat: 'lt', background: 'amateur', style: 'tactician' } as Coach, rules: 'always' as Rules,
};
