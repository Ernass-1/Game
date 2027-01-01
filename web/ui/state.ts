// What more than one screen needs to read. Only app.ts changes it, through the setters.
import data from '../../src/data/database.json';
import type { Database } from '../../src/engine/types.ts';
import type { Season } from '../../src/engine/season.ts';

export const base = data as Database;
/** The database with any custom names applied. */
export let db = base;
export let season: Season | undefined;
export const setDb = (next: Database) => { db = next; };
export const setSeason = (next: Season) => { season = next; };
