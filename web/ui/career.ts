// A new career: the coach, then the club.
import * as M from '../../src/engine/market.ts';
import * as K from '../../src/engine/coach.ts';
import { newSeason } from '../../src/engine/season.ts';
import { inEL, playable, clubNation, NATIONS } from '../../src/engine/domestic.ts';
import { esc, overall, choices } from './html.ts';
import { nationalities } from './history.ts';
import { season, db, career } from './state.ts';
import type { Database } from '../../src/engine/types.ts';

/** The new career screen: choose a league, look a club over, then take the job. */

// The coach being set up for a new career.

// Chosen in Settings, and kept for the careers you start later.
export const RULES_KEY = 'bm-rules';
export const savedRules = (): K.Rules => { try { const v = localStorage.getItem(RULES_KEY); if (v && v in K.RULES) return v as K.Rules; } catch { /* use the default */ } return 'always'; };
export const currentRules = () => (season ? K.rulesOf(season) : savedRules());
export const reputationOf = () => K.BACKGROUNDS[career.profile.background].reputation;
export const lockedFor = (c: Entry) => K.limitsStart(career.rules) && K.required(c, career.profile.nat) > reputationOf();
export const rulesSelect = (value: K.Rules) => `<label>Reputation limits<select id="rules">${choices(Object.entries(K.RULES), value)}</select></label>`;
export function coachScreen() {
  const p = career.profile;
  return `<div class="narrow"><button class="ghost back" data-act="menu">← Main menu</button><h1>Your coach</h1><div class="card"><div class="grid">`
    + `<label>Name<input id="coach-name" maxlength="24" placeholder="Coach" value="${esc(p.name)}"></label>`
    + `<label>Age<select id="coach-age">${choices(Array.from({ length: 41 }, (_, i): [string, string] => [String(25 + i), String(25 + i)]), String(p.age))}</select></label>`
    + `<label>Nationality<select id="coach-nat">${choices(nationalities(), p.nat)}</select></label>`
    + `<label>Playing career<select id="coach-background">${choices(Object.entries(K.BACKGROUNDS).map(([k, v]): [string, string] => [k, v.label]), p.background)}</select></label>`
    + `<label>Speciality<select id="coach-style">${choices(Object.entries(K.STYLES).map(([k, v]): [string, string] => [k, v.label]), p.style)}</select></label></div>`
    + `<p>Starting reputation: <b>${reputationOf()}</b> · ${K.standing(reputationOf())}. ${K.STYLES[p.style].text}</p>`
    + `<button data-act="clubs">Choose your club</button></div></div>`;
}
export const newPicker = () => { career.club = undefined; career.preview = undefined; career.search = ''; career.seed = (Math.random() * 2 ** 31) | 0; };
export type Entry = Database['clubs'][number];
/** How good a squad is, on the same scale as the players: the average of its ten best. */
export const squadRating = (c: Entry) => { const best = c.players.map(p => M.overall(p)).sort((a, b) => b - a).slice(0, 10); return Math.round(best.reduce((t, v) => t + v, 0) / (best.length || 1)); };
export const ratingChip = (v: number) => `<span class="r r${v >= 75 ? 4 : v >= 68 ? 3 : v >= 60 ? 1 : 2}">${v}</span>`;
export function leagues(): [string, string, Entry[]][] {
  return ([['el', db.competition, db.clubs.filter(inEL)],
    ...Object.entries(NATIONS).map(([key, n]) => [key, n.league, db.clubs.filter(c => !c.lower && clubNation(c) === key)])] as [string, string, Entry[]][]).filter(([, , list]) => list.length);
}
export function pickList() {
  const q = career.search.trim().toLowerCase();
  const found = q ? db.clubs.filter(c => playable(c) && `${c.name} ${c.city}`.toLowerCase().includes(q)) : (leagues().find(l => l[0] === career.league) ?? leagues()[0])[2];
  const list = found.map(c => [c, squadRating(c)] as const).sort((a, b) => Number(lockedFor(a[0])) - Number(lockedFor(b[0])) || b[1] - a[1]);
  return list.length ? list.map(([c, v]) => `<button class="ghost${lockedFor(c) ? ' locked' : ''}" data-club="${c.id}"${c.id === career.club ? ' aria-pressed="true"' : ''}><span class="badge" style="background:${c.color}">${esc(c.short)}</span><span><b>${esc(c.name)}</b>${lockedFor(c) ? `<small>🔒 Needs reputation ${K.required(c, career.profile.nat)}</small>` : ''}<small>${esc(c.city)}</small></span>${ratingChip(v)}</button>`).join('') : '<p>No club by that name.</p>';
}
export function pickPreview() {
  if (!career.club) return '<div class="card"><p>Tap a club to see its squad, money and what the board expects.</p></div>';
  // The preview is the career you get: same seed, so the money and the goal are exact.
  if (career.preview?.club !== career.club) career.preview = newSeason(db, career.club, career.seed);
  const c = db.clubs.find(x => x.id === career.club)!, e = career.preview.economy, at = clubNation(c);
  const comps = [inEL(c) ? db.competition : '', at ? NATIONS[at].league : '', c.ec ? 'EuroCup' : '', c.cl ? 'Champions League' : ''].filter(Boolean);
  const best = [...c.players].sort((a, b) => M.overall(b) - M.overall(a)).slice(0, 5);
  return `<div class="card"><div class="who"><span class="badge" style="background:${c.color}">${esc(c.short)}</span><div><h3>${esc(c.name)}</h3><small>${esc(comps.join(' · '))}</small></div></div>`
    + `<div class="stats three"><div><b>${squadRating(c)}</b><small>Squad</small></div><div><b>${M.money(e.salaryBudget)}</b><small>Salary budget</small></div><div><b>${M.money(e.cash)}</b><small>Cash</small></div></div>`
    + `<p>Board goal: <b>${esc(M.GOALS[e.goal])}</b></p>`
    + (lockedFor(c) ? `<p class="warn">🔒 This club wants a reputation of ${K.required(c, career.profile.nat)}. Yours is ${reputationOf()}.</p>`
      : `<p>Expects reputation ${K.required(c, career.profile.nat)} · yours ${reputationOf()}</p><button data-start="1">Manage this club</button>`)
    + `<h2>Best players</h2>${best.map(p => `<div class="rating"><span>${esc(p.name)} <small>${p.pos}, ${p.age}</small></span>${ratingChip(overall(p))}</div>`).join('')}</div>`;
}
export function picker() {
  return `<button class="ghost back" data-act="profile">← Your coach</button><h1>Choose your club</h1>`
    + `<p>Your reputation: <b>${reputationOf()}</b> · ${K.limitsStart(career.rules) ? 'locked clubs want a bigger name' : 'any club will take you'}</p>`
    + `<div class="pair"><select id="league" aria-label="League">${leagues().map(([key, name, list]) => `<option value="${key}"${key === career.league ? ' selected' : ''}>${esc(name)} (${list.length})</option>`).join('')}</select>`
    + `<input type="search" id="find" placeholder="Search all clubs" aria-label="Search all clubs" value="${esc(career.search)}"></div>`
    + `<div class="picker"><div class="picks">${pickList()}</div><div class="preview">${pickPreview()}</div></div>`;
}
