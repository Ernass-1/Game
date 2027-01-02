// Small pieces of HTML that many screens share.
import * as M from '../../src/engine/market.ts';
import * as C from '../../src/engine/career.ts';
import { today } from '../../src/engine/days.ts';
import { daysLeft } from '../../src/engine/injuries.ts';
import { mood } from '../../src/engine/morale.ts';
import { home as country } from '../../src/engine/domestic.ts';
import { season, db } from './state.ts';
import type { Season } from '../../src/engine/season.ts';
import type { Player } from '../../src/engine/types.ts';

export const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' }[c]!));
export const club = (id: string) => (season?.world ?? db).clubs.find(c => c.id === id)!;
export const dot = (c: { color: string; name: string }) => `<i style="background:${c.color}"></i>${esc(c.name)}`;
/** A club's name that opens its squad. Use dot() inside another button. */
export const tag = (id: string) => `<button class="link" data-squad="${id}">${dot(club(id))}</button>`;
export const overall = (p: Player) => Math.round(M.overall(p));
export const range = ([lo, hi]: [number, number]) => (lo === hi ? `${lo}` : `${lo}–${hi}`);
export const LABELS: Record<string, string> = { offIQ: 'offensive IQ', defIQ: 'defensive IQ', perimeterD: 'perimeter defense', interiorD: 'interior defense', offReb: 'offensive rebounding', defReb: 'defensive rebounding' };
export const words = (a: string) => LABELS[a] ?? a.replace(/([A-Z])/g, ' $1').toLowerCase();
export const tier = (v: number) => (v >= 80 ? 4 : v >= 70 ? 3 : v >= 60 ? 2 : 1);
export const chip = (v: number | [number, number]) => { const [lo, hi] = typeof v === 'number' ? [v, v] : v; return `<span class="r r${tier((lo + hi) / 2)}">${range([lo, hi])}</span>`; };
export const badge = (id: string) => `<span class="badge" style="background:${club(id).color}">${esc(club(id).short)}</span>`;
export const moodChip = (v: number) => `<span class="r r${v >= 70 ? 4 : v >= 45 ? 1 : v >= 30 ? 2 : 0}">${mood(v)}</span>`;
export const talkButtons = (s: Season, p: Player) => `<div class="pair"><button data-mood="promise:${p.id}">Promise minutes</button><button class="ghost" data-mood="explain:${p.id}">He must earn it</button></div>`;
/** Which section of each screen is showing. */
export const sub: Record<string, string> = {};
export const current = (key: string, ids: string[]) => (ids.includes(sub[key]) ? sub[key] : ids[0]);
export const seg = (key: string, opts: [string, string][]) => `<div class="seg" role="group">${opts.map(([id, label]) => `<button data-sub="${key}:${id}" aria-pressed="${current(key, opts.map(o => o[0])) === id}">${label}</button>`).join('')}</div>`;
export const pname = (p: Player) => `<button class="link" data-player="${p.id}">${esc(p.name)}</button> <small>${p.pos}</small>${hurt(p)}`;
export const hurt = (p: Player) => { const i = season?.career.injuries[p.id]; return i ? ` <small class="warn">${i.name.toLowerCase()}, ${daysLeft(i.until, today(season!))} d${i.playHurt ? ', playing' : ''}</small>` : ''; };
export const focusSelect = (id: string, value: string, first?: string) => `<select id="${id}">${first ? `<option value="">${first}</option>` : ''}${Object.keys(C.FOCUS).map(f => `<option value="${f}"${f === value ? ' selected' : ''}>${f[0].toUpperCase() + f.slice(1)}</option>`).join('')}</select>`;
export const ltName = () => (season ? country(season).league : ''), cupName = () => (season ? country(season).cup : '');
export const scroll = (inner: string) => `<div class="scroll"><table>${inner}</table></div>`;
export const head = (cells: string) => `<tr class="head">${cells}</tr>`;
export const dayName = (t: number, opts: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short' }) => new Date(t).toLocaleDateString('en-GB', { ...opts, timeZone: 'UTC' });
export const GROUPS = {
  Scoring: ['layup','dunk','post','midRange','threePoint','freeThrow'], Playmaking: ['passing','handling','vision','offIQ'],
  Defense: ['perimeterD','interiorD','steal','block','defIQ'], Rebounding: ['offReb','defReb'],
  Physical: ['speed','strength','jumping','stamina'], Mental: ['composure','workRate','teamwork','leadership'],
} as const;

export const choices = (list: [string, string][], value: string) => list.map(([v, label]) => `<option value="${v}"${v === value ? ' selected' : ''}>${esc(label)}</option>`).join('');
