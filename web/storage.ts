// The career kept between visits, with a backup behind it in case it is ever damaged.
import { pack, unpack } from './slots.ts';
import { readSave, type Save } from '../src/engine/savefile.ts';
import type { Database } from '../src/engine/types.ts';

const KEY = 'bm-save-1', BACKUP = 'bm-backup', BROKEN = 'bm-save-broken';
const PACKED = 'gz:';
let turn = 0;

const get = (key: string) => { try { return localStorage.getItem(key) ?? undefined; } catch { return; } };
const put = (key: string, value: string) => { try { localStorage.setItem(key, value); return true; } catch { return false; } };

/** Saves at once, or packed small when the device is short of room. Calls back if neither works. */
export function autosave(save: Save, failed: () => void) {
  const text = JSON.stringify(save), mine = ++turn;
  if (put(KEY, text)) return;
  pack(text).then(small => { if (mine === turn && !put(KEY, PACKED + small)) failed(); }, failed);
}

/** A packed second copy. Taken at quiet moments, as it costs some time. */
export async function backup(save: Save) {
  try { put(BACKUP, PACKED + await pack(JSON.stringify(save))); } catch { /* the main save still stands */ }
}

const open = async (db: Database, raw: string) => readSave(db, raw.startsWith(PACKED) ? await unpack(raw.slice(PACKED.length)) : raw);

/** The career to carry on with, and anything the player should be told about it. */
export async function restore(db: Database): Promise<{ save?: Save; warning?: string }> {
  const raw = get(KEY);
  // A first visit, or a new career not yet begun.
  if (raw === undefined) return {};
  try { return { save: await open(db, raw) }; } catch {
    // Keep the damaged copy, so that the next autosave does not destroy it.
    put(BROKEN, raw);
    const spare = get(BACKUP);
    try { if (spare) return { save: await open(db, spare), warning: 'Your last save was damaged, so the backup copy has been loaded.' }; } catch { /* both are unreadable */ }
    return { warning: 'Your saved career could not be read. Try one of your save slots or a career file.' };
  }
}
