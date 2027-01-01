// Reading a career back: refuse damaged or foreign data with a reason, and upgrade older saves.
import { upgradeSave, type Season } from './season.ts';
import type { Database, MatchResult } from './types.ts';

export const SAVE_VERSION = 3;
export interface Save { season: Season; last?: MatchResult }

const isObject = (v: unknown): v is Record<string, any> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** The first thing wrong with an upgraded season, if anything. */
function fault(s: any): string | undefined {
  if (!Array.isArray(s.world?.clubs) || !s.world.clubs.length) return 'the clubs are missing';
  if (!s.world.clubs.every((c: any) => c?.id && Array.isArray(c.players))) return 'a club is incomplete';
  if (!s.world.clubs.some((c: any) => c.id === s.club)) return 'your club is missing';
  if (!Array.isArray(s.games) || !Number.isFinite(s.round) || typeof s.stage !== 'string') return 'the schedule is missing';
  if (!Array.isArray(s.lineup?.starters) || !isObject(s.lineup.minutes)) return 'the line-up is missing';
  if (!isObject(s.economy)) return 'the finances are missing';
  if (!isObject(s.career)) return 'the career record is missing';
}

/** Throws an Error with a sentence the player can be shown. */
export function readSave(db: Database, text: string): Save {
  let v: any;
  try { v = JSON.parse(text); } catch { throw new Error('This is not a save, or it is damaged.'); }
  if (!isObject(v) || !isObject(v.season) || !Number.isFinite(v.season.version)) throw new Error('This is not a Basketball Manager save.');
  if (v.season.version > SAVE_VERSION) throw new Error('This save was made by a newer version of the game.');
  let season: Season;
  try { season = upgradeSave(db, v.season); } catch { throw new Error('This save is damaged and could not be upgraded.'); }
  const wrong = fault(season);
  if (wrong) throw new Error(`This save is damaged: ${wrong}.`);
  return { season, last: v.last };
}
