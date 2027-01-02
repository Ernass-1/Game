import { summer as ticketSummer, type Business } from './business.ts';
import { payDay, forgetPlayer, ocean, type Abroad, type Move, type Rumour } from './history.ts';
import { improve } from './clubai.ts';
import { drift } from './positions.ts';
import { settlingLeft, settlingPenalty, record } from './settling.ts';
import { pace, fade, mentor } from './growth.ts';
import { chemistry, chemistryBoost } from './chemistry.ts';
import { endTalks, prune } from './talks.ts';
import { trait, by } from './traits.ts';
import { heal, DAY } from './injuries.ts';
import { facility, type Facility } from './facilities.ts';
import { qualify } from './qualify.ts';
import { releaseCover, triggerClauses } from './extras.ts';
import { isNBA, luxuryTax } from './cap.ts';
import { startDraft, runDraft } from './draft.ts';
import { startChampions } from './champions.ts';
import type { Database } from './types.ts';
import { returnLoans, nbaExits, makeBid } from './deals.ts';
import namePools from '../data/names.json' with { type: 'json' };
import { Rng } from './rng.ts';
import { defaultLineup, type Lineup } from './match.ts';
import { makeSchedule, standings, finished, openSeason, type Season, type Stage, type Slot } from './season.ts';
import { startEuroCup } from './eurocup.ts';
import { inEL, playable, primary, clubNation, nationFor, nation, home, startDomestic, ltStandings, allStats } from './domestic.ts';
import * as M from './market.ts';
import { edge, staff } from './staff.ts';
import type { Press } from './press.ts';
import { academySummer, academyDeadline } from './academy.ts';
import { seasonAwards, recordSeason, type SeasonLine, type Records } from './records.ts';
import { jobOffers, patience, hasStyle, type Coach, type Rules } from './coach.ts';
import { morale, moraleBoost, summerMorale, type Promise_ } from './morale.ts';
import { ATTRIBUTES, type Attribute, type Club, type Player, type Position } from './types.ts';

export type Focus = 'balanced'|'shooting'|'playmaking'|'defense'|'rebounding'|'physical';
export const FOCUS: Record<Focus, Attribute[]> = {
  balanced: [], shooting: ['midRange','threePoint','freeThrow','layup'], playmaking: ['passing','handling','vision','offIQ'],
  defense: ['perimeterD','interiorD','steal','block','defIQ'], rebounding: ['offReb','defReb','strength'], physical: ['speed','strength','jumping','stamina'],
};
export interface Injury { until: number /* the day he is fit again */; name: string; knock: boolean; playHurt?: boolean }
export interface Honour { year: number; champion: string; club: string; wins: number; losses: number; place: number; mvp: string; scorer: string; young: string; defender?: string; five?: string[] }
export interface Career {
  /** Levels of the buildings you have paid for. */ facilities?: Partial<Record<Facility, number>>;
  business?: Business;
  /** The average rating the world started at. */ level?: number;
  /** NBA: the salary cap, and the year the mid-level exception was last used. */ cap?: number; midLevel?: number;
  year: number; injuries: Record<string, Injury>; training: Focus; plans: Record<string, Focus>;
  /** How hard you train, and how much each of your players has played lately. */ intensity?: Intensity; load?: Record<string, { minutes: number; at: number }>;
  history: Honour[]; totals: Record<string, { name: string; seasons: number; games: number; pts: number }>;
  hall: { name: string; games: number; pts: number }[];
  best?: { name: string; pts: number; year: number };
  reputation: number; baseline: Record<string, number>;
  /** Who you are, and where your reputation matters. Missing in older careers. */ coach?: Coach; rules?: Rules;
  /** Dressing room. All missing in careers started before morale was added. */
  morale?: Record<string, number>; recent?: Record<string, number>; promises?: Record<string, Promise_>; talked?: Record<string, number>;
  /** Your youth players, and how much the club spends on them (0-2). */ academy?: Player[]; academyLevel?: number;
  press?: Press; asked?: Record<string, number>;
  seasons?: Record<string, SeasonLine[]>; awards?: Record<string, string[]>; records?: Records;
  report: string[]; offers: string[]; refused: string[]; developedHalf: boolean;
  /** Gone to the NBA. */ abroad?: Abroad[];
  /** Past moves, career earnings and current transfer talk. */ moves?: Record<string, Move[]>; earned?: Record<string, number>; rumours?: Record<string, Rumour>;
  /** What each agent thinks of you. */ agents?: Record<string, number>;
  /** Defeats in a row. */ streak?: number;
  /** The season in which each player last changed position. */ moved?: Record<string, number>;
  /** The club each player was last seen at, and games left for the newcomers to settle. */ at?: Record<string, string>; settling?: Record<string, number>;
  /** Your players who have asked to leave, and those you have put up for sale. */
  wantsOut?: string[]; listed?: string[];
}

const squadLevel = (c: Club) => { const top = c.players.map(M.overall).sort((a, b) => b - a).slice(0, 10); return top.reduce((a, b) => a + b, 0) / top.length; };
const clamp = (v: number) => Math.max(20, Math.min(99, Math.round(v)));
const fame = (v: number) => Math.max(5, Math.min(99, Math.round(v)));

export function startCareer(s: Season): Career {
  return { year: 2026, injuries: {}, training: 'balanced', plans: {}, history: [], totals: {}, hall: [], reputation: 40,
    baseline: Object.fromEntries(s.world.clubs.map(c => [c.id, c.strength - squadLevel(c)])), report: [], offers: [], refused: [], developedHalf: false };
}

/** The players who can take part, and the lineup to use. Injuries never overwrite the user's saved lineup. */
export function matchSquad(s: Season, club: Club): { club: Club; lineup?: Lineup } {
  const inj = s.career.injuries;
  let players = club.players.filter(p => !inj[p.id] || (inj[p.id].knock && inj[p.id].playHurt && club.id === s.club));
  if (players.length < 5) players = club.players;
  players = players.map(p => (inj[p.id] ? { ...p, ratings: Object.fromEntries(ATTRIBUTES.map(a => [a, clamp(p.ratings[a] - 7)])) as Player['ratings'] } : p));
  // The ten who will play set the mood on the floor.
  const ten = [...players].sort((a, b) => (club.id === s.club ? (s.lineup.minutes[b.id] ?? 0) - (s.lineup.minutes[a.id] ?? 0) : 0) || M.overall(b) - M.overall(a)).slice(0, 10);
  const together = chemistryBoost(chemistry(ten));
  const view = { ...club, players };
  players = players.map(p => {
    const boost = together + (club.id === s.club ? moraleBoost(morale(s, p.id)) : 0) - settlingPenalty(settlingLeft(s, p, club));
    return boost ? { ...p, ratings: Object.fromEntries(ATTRIBUTES.map(a => [a, clamp(p.ratings[a] + boost)])) as Player['ratings'] } : p;
  });
  view.players = players;
  if (club.id !== s.club) return { club: view };
  const ids = new Set(players.map(p => p.id));
  const starters = s.lineup.starters.filter(id => ids.has(id));
  const minutes: Record<string, number> = {};
  let missing = 0;
  for (const [id, m] of Object.entries(s.lineup.minutes)) if (ids.has(id)) minutes[id] = m; else missing += m;
  // Cover comes from the rotation first; anyone you gave no minutes is the last resort.
  const used = (p: Player) => Number((s.lineup.minutes[p.id] ?? 0) > 0);
  const bench = [...players].sort((a, b) => used(b) - used(a) || M.overall(b) - M.overall(a));
  for (const p of bench) if (starters.length < 5 && !starters.includes(p.id)) starters.push(p.id);
  for (const p of bench) {
    if (missing <= 0) break;
    const add = Math.min(missing, Math.max(0, (isNBA(s) ? 36 : 30) - (minutes[p.id] ?? 0)), 14);
    minutes[p.id] = (minutes[p.id] ?? 0) + add; missing -= add;
  }
  return { club: view, lineup: { starters, minutes } };
}

const INJURIES: [number, number, number, string][] = [ // weight, fewest days, most days, name
  [45, 2, 6, 'Knock'], [35, 9, 24, 'Muscle strain'], [15, 28, 55, 'Sprained knee'], [5, 150, 260, 'Torn ligament'],
];

export type Intensity = 'light'|'normal'|'hard';
export const INTENSITY: Record<Intensity, { label: string; risk: number; growth: number }> = {
  light: { label: 'Light', risk: 0.8, growth: 0.9 }, normal: { label: 'Normal', risk: 1, growth: 1 }, hard: { label: 'Hard', risk: 1.25, growth: 1.12 },
};
const intensity = (s: Season) => INTENSITY[s.career.intensity ?? 'normal'];
/** Minutes in his legs: recent games count in full and fade over a week or two. */
export function load(s: Season, id: string, now: number) {
  const l = s.career.load?.[id];
  return l ? l.minutes * Math.exp(-Math.max(0, now - l.at) / (7 * DAY)) : 0;
}
/** Beyond this he is tired, and likelier to get hurt. */
export const tiredAt = (s: Season) => (isNBA(s) ? 80 : 45);

export function injuriesAfterRound(s: Season, stage: Stage, slot: Slot = 'el', now = 0) {
  const played = injuriesAfterRound.played.splice(0), inj = s.career.injuries;
  const rng = new Rng((s.seed + s.career.year * 7907 + s.games.length * 31 + s.round + (s.lt ? (s.week! * 131 + ['el','lt','cup','ec','cl'].indexOf(slot) * 17) : 0)) >>> 0);
  const main = slot === primary(s) || (slot === 'lt' && primary(s) === 'el' && s.stage === 'done');
  const hurtBefore = new Set(Object.keys(inj).filter(id => inj[id].playHurt));
  for (const { id, minutes } of played) {
    const p = M.findPlayer(s, id);
    if (!p || (inj[id] && !hurtBefore.has(id))) continue;
    const mine = M.clubOf(s, id)?.id === s.club, legs = mine ? load(s, id, now) : 0;
    if (mine) (s.career.load ??= {})[id] = { minutes: legs + minutes, at: now };
    const fatigue = mine ? (1 + Math.min(1, Math.max(0, legs + minutes - tiredAt(s)) / tiredAt(s))) * intensity(s).risk : 1;
    const risk = fatigue * 0.011 * (0.5 + p.hidden.injuryProneness / 80) * (minutes / (isNBA(s) ? 40 : 22)) * (p.age > 31 ? 1.35 : 1) * (hurtBefore.has(id) ? 5 : 1)
      * (M.clubOf(s, id)?.id === s.club ? (1 - edge(s, 'physio')) * (1 - facility(s, 'medical') * 0.12) : 1);
    if (rng.chance(risk)) {
      const [, lo, hi, name] = rng.weighted(INJURIES, x => (hurtBefore.has(id) && x[0] === 45 ? 0 : x[0]));
      const faster = M.clubOf(s, id)?.id === s.club && staff(s).physio.rating >= 75 && lo >= 9 ? 0.85 : 1;
      const days = Math.round(rng.int(lo, hi) * faster);
      inj[id] = { until: now + days * DAY, name, knock: name === 'Knock' };
      if (M.clubOf(s, id)?.id === s.club) s.economy.news.unshift(`${p.name} is injured: ${name.toLowerCase()}, ${days} days`);
    }
  }
  heal(s, now);
  s.economy.news.length = Math.min(s.economy.news.length, 80);
  if (main && stage === 'regular' && !s.career.developedHalf && (s.round === 20 || s.stage !== 'regular')) { develop(s, 0.4, rng); s.career.developedHalf = true; }
}
injuriesAfterRound.played = [] as { id: string; minutes: number }[];

const PHYSICAL: Attribute[] = ['speed','jumping','stamina','strength','dunk'];

/** Young players grow toward potential, veterans decline. `share` is the part of a year that passed. */
export function develop(s: Season, share: number, rng: Rng) {
  const mine: { name: string; change: number }[] = [];
  const all = [...s.world.clubs.flatMap(c => c.players.map(p => ({ p, c: c as Club | undefined }))), ...s.world.freeAgents.map(p => ({ p, c: undefined }))];
  // Club quality counts against the rest of the world, so that a world which improves does not feed on itself.
  const usual = s.world.clubs.reduce((t, c) => t + c.strength, 0) / s.world.clubs.length;
  const stats = allStats(s);
  // A world that has got better than it began grows more slowly, so ratings do not creep up for ever.
  const level = s.world.clubs.reduce((t, c) => t + c.players.reduce((n, p) => n + M.overall(p), 0), 0) / s.world.clubs.reduce((n, c) => n + c.players.length, 0);
  const damp = Math.max(0.7, 1 - Math.max(0, level - (s.career.level ??= level)) * 0.08);
  for (const { p, c } of all) {
    const before = M.overall(p), t = stats[p.id];
    const minutes = t && t.g ? t.sec / 60 / Math.max(t.g, 10) : c ? 4 : 2;
    const effort = (p.ratings.workRate - 65) / 100 + Math.min(minutes, 28) / 28 - 0.5 + (c ? (c.strength - usual) / 60 : -0.2);
    const own = c?.id === s.club;
    const focus = FOCUS[own ? s.career.plans[p.id] ?? s.career.training : 'balanced'];
    const room = p.hidden.potential - before;
    const coaching = own ? (1 + edge(s, 'assistant') * 0.3) * (p.age <= 22 ? 1 + edge(s, 'youth') * 1.5 : 1) * (1 + facility(s, 'training') * 0.08) * (hasStyle(s, 'developer') ? 1.12 : 1) * intensity(s).growth : 1;
    const growth = room > 0 ? Math.max(0, room * pace(p) * (1 + effort * 0.8) + rng.normal(0, 1.2)) * coaching * by(p, { professional: 1.15, lazy: 0.8, competitive: 1.05 })
      // Hunger matters as much as talent, and a good veteran alongside helps.
      * (1 + (p.hidden.ambition - 60) / 300) * (c && mentor(p, c.players) ? 1.12 : 1) * damp : 0;
    const decline = fade(p) * by(p, { professional: 0.85, lazy: 1.15 });
    for (const a of ATTRIBUTES) {
      const weight = focus.length === 0 ? 1 : focus.includes(a) ? 2 : 0.75;
      const loss = decline * (PHYSICAL.includes(a) ? 2 : 0.55);
      const delta = (growth * weight - loss) * share + rng.normal(0, 0.8 * Math.sqrt(share));
      // Round up or down at random so that small gains are not lost.
      p.ratings[a] = clamp(Math.floor(p.ratings[a] + delta + rng.next()));
    }
    if (own) mine.push({ name: p.name, change: Math.round(M.overall(p) - before) });
  }
  for (const c of s.world.clubs) c.strength = Math.round(squadLevel(c) + s.career.baseline[c.id]);
  const notable = mine.filter(x => x.change !== 0).sort((a, b) => b.change - a.change);
  if (share < 0.5 && notable.length) s.economy.news.unshift(`Midseason training: ${notable[0].name} ${notable[0].change > 0 ? '+' : ''}${notable[0].change} overall`);
  return notable;
}

export function youth(s: Season, rng: Rng, n: number, pos: Position, o: { level?: number; potential?: number; age?: [number, number]; id?: string } = {}): Player {
  const pools = Object.values(namePools as unknown as Record<string, [string[], string[]]>);
  const taken = new Set([...s.world.clubs.flatMap(c => c.players), ...s.world.freeAgents, ...(s.career.academy ?? [])].map(p => p.name));
  let name = '';
  do { const pool = rng.pick(pools); name = `${rng.pick(pool[0])} ${rng.pick(pool[1])}`; } while (taken.has(name) && rng.chance(0.98));
  const big = pos === 'C' || pos === 'PF', guard = pos === 'PG' || pos === 'SG';
  const level = rng.normal(o.level ?? 55, 5);
  const fit = (a: Attribute) => (big && ['offReb','defReb','block','interiorD','post','strength','dunk'].includes(a) ? 9 : 0)
    + (big && ['handling','passing','vision','threePoint','speed'].includes(a) ? -11 : 0)
    + (guard && ['handling','passing','vision','threePoint','speed'].includes(a) ? 8 : 0)
    + (guard && ['offReb','defReb','block','interiorD','post'].includes(a) ? -12 : 0);
  return {
    id: o.id ?? `y${s.career.year}-${n}`, name, age: rng.int(...(o.age ?? [18, 20])), pos, height: big ? rng.int(203, 216) : guard ? rng.int(183, 198) : rng.int(196, 205),
    ratings: Object.fromEntries(ATTRIBUTES.map(a => [a, clamp(level + fit(a) + rng.normal(0, 6))])) as Player['ratings'],
    hidden: { potential: clamp(rng.normal(o.potential ?? 68, 8)), consistency: clamp(rng.normal(58, 12)), injuryProneness: clamp(rng.normal(40, 15)), ambition: clamp(rng.normal(60, 15)), loyalty: clamp(rng.normal(55, 15)) },
    tendencies: { three: clamp(rng.normal(big ? 30 : 65, 10)), drive: clamp(rng.normal(55, 12)), post: clamp(rng.normal(big ? 65 : 25, 10)), pass: clamp(rng.normal(pos === 'PG' ? 80 : 45, 10)) },
  };
}

/** Closes a finished season (or a sacking) and opens the summer. */
export function startOffseason(s: Season) {
  if (!finished(s) && !s.economy.fired) return;
  const k = s.career, e = s.economy, rng = new Rng((s.seed + k.year * 65537) >>> 0);
  const lt = primary(s) === 'lt', champion = lt ? s.lt!.champion : s.champion;
  const table = lt ? ltStandings(s) : standings(s), place = table.findIndex(r => r.id === s.club) + 1, me = table[place - 1];
  const info = new Map(s.world.clubs.flatMap(c => c.players.map(p => [p.id, { p, c }] as const)));
  const awards = seasonAwards(s);
  k.history.unshift({ year: k.year, champion: champion ?? '', club: s.club, wins: me.w, losses: me.l, place, ...awards });
  recordSeason(s);
  payDay(s);
  releaseCover(s);
  // The places go to the clubs whether or not the coach kept his job.
  const earned = qualify(s), europe = e.fired ? undefined : earned;
  const tax = isNBA(s) && !e.fired ? luxuryTax(s) : 0;
  if (tax) M.book(s, 'Luxury tax', -tax);

  const stats = allStats(s);
  for (const p of M.roster(s)) {
    const t = stats[p.id]; if (!t) continue;
    const c = (k.totals[p.id] ??= { name: p.name, seasons: 0, games: 0, pts: 0 });
    c.seasons++; c.games += t.g; c.pts += t.pts;
  }

  const met = place <= e.goal || champion === s.club || (e.goal === 1 && place <= 4);
  const extra = lt ? 0 : (s.lt?.champion === s.club ? 8 : 0);
  const cupWin = s.cup?.champion === s.club ? 4 : 0, euro = s.ec?.champion === s.club ? 8 : s.cl?.champion === s.club ? 6 : 0;
  const was = k.reputation;
  k.reputation = fame(k.reputation + (e.fired ? -12 : (met ? 6 : -5) + (champion === s.club ? 20 : 0) + extra + cupWin + euro));
  k.report = [`${me.w}-${me.l}, place ${place}. Board goal (${M.GOALS[e.goal].toLowerCase()}): ${met ? 'met' : 'missed'}.`];
  if (k.reputation !== was) k.report.push(`Your reputation ${k.reputation > was ? 'rose' : 'fell'} from ${was} to ${k.reputation}.`);
  if (!lt && s.lt?.champion === s.club) k.report.push(`You won the ${home(s).league}.`);
  if (cupWin) k.report.push(`You won the ${home(s).cup}.`);
  if (euro) k.report.push(`You won the ${s.ec?.champion === s.club ? 'EuroCup' : 'Champions League'}.`);
  s.stage = 'offseason'; s.round = 1; s.slot = 'el';

  if (europe) k.report.push(europe);
  if (tax) k.report.push(`You paid ${M.money(tax)} of luxury tax.`);

  const growth = develop(s, k.developedHalf ? 0.6 : 1, rng);
  if (growth.length) k.report.push(`Training: ${growth.slice(0, 3).map(x => `${x.name} ${x.change > 0 ? '+' : ''}${x.change}`).join(', ')}; biggest drop ${growth.at(-1)!.name} ${growth.at(-1)!.change}.`);

  // Age everyone, then let veterans retire.
  for (const p of [...s.world.clubs.flatMap(c => c.players), ...s.world.freeAgents]) {
    p.age++;
    const free = !M.clubOf(s, p.id);
    const retire = p.age >= 39 || (p.age >= 33 && rng.chance((p.age - 32) * 0.13 + (free ? 0.25 : 0))) || (free && p.age >= 26 && M.overall(p) < 54);
    if (!retire) continue;
    const own = M.clubOf(s, p.id)?.id === s.club;
    if (own) k.report.push(`${p.name} has retired.`);
    const c = k.totals[p.id];
    if (c && c.pts >= 800) k.hall.push({ name: c.name, games: c.games, pts: c.pts });
    forgetPlayer(s, p.id); delete k.totals[p.id]; delete k.seasons?.[p.id]; delete k.awards?.[p.id]; delete e.contracts[p.id]; delete k.plans[p.id];
    for (const club of s.world.clubs) club.players = club.players.filter(x => x.id !== p.id);
    s.world.freeAgents = s.world.freeAgents.filter(x => x.id !== p.id);
  }

  returnLoans(s);
  k.report.push(...nbaExits(s, rng));
  if (!isNBA(s)) k.report.push(...ocean(s, rng, M.overall));
  for (const m of drift(s.world.clubs, s.world.freeAgents, rng)) if (m.club?.id === s.club) k.report.push(`${m.p.name} has grown from a ${m.from} into a ${m.p.pos}.`);

  // New generation, and trim the weakest unsigned players so the pool stays a manageable size.
  const positions: Position[] = ['PG','SG','SF','PF','C'];
  // Bigger worlds need more newcomers to keep every squad full.
  const clubs = s.world.clubs.length, newcomers = Math.max(30, Math.round(clubs * 1.2));
  for (let i = 0; i < newcomers; i++) s.world.freeAgents.push(youth(s, rng, i, positions[i % 5]));
  s.world.freeAgents.sort((a, b) => M.overall(b) + Math.max(0, 24 - b.age) * 3 - M.overall(a) - Math.max(0, 24 - a.age) * 3);
  s.world.freeAgents.length = Math.min(s.world.freeAgents.length, Math.max(80, clubs * 3));

  // Contracts run down.
  k.injuries = {}; k.load = {}; k.refused = [];
  for (const c of s.world.clubs) for (const p of [...c.players]) {
    const con = e.contracts[p.id];
    if (--con.years > 0) {
      // Agreed rises take effect with the new season.
      if (con.raise) con.salary = Math.round(con.salary * (1 + con.raise / 100) / 10) * 10;
      continue;
    }
    if (c.id === s.club) {
      const attached = p.hidden.loyalty + (trait(p) === 'loyal' ? 25 : trait(p) === 'ambitious' ? -10 : 0);
      if (attached + rng.int(0, 60) < p.hidden.ambition || morale(s, p.id) < 30 || k.wantsOut?.includes(p.id)) k.refused.push(p.id);
    } else if (rng.chance(0.72) && p.age < 35) { con.salary = M.value(p); con.years = rng.int(1, 3); }
    else M.move(s, p.id, undefined);
  }

  triggerClauses(s, rng);
  summerMorale(s);
  delete k.press;
  academySummer(s, rng);
  const level = lt && nation(s) === 'nba' ? Math.round(place * 2 / 3) : lt ? Math.round(place * 40 / (home(s).rounds + (nation(s) === 'lt' ? -16 : 2))) : place; // smaller tables, on the same scale as twenty
  const factor = level <= 4 ? 1.08 : level <= 10 ? 1.03 : level <= 16 ? 0.98 : 0.93;
  const market = M.roster(s).reduce((t, p) => t + M.value(p), 0);
  e.salaryBudget = Math.round(Math.max(market * 1.02, Math.min(e.salaryBudget * factor + Math.max(0, e.cash) * 0.15, Math.max(market * 1.3, e.salaryBudget * factor))) / 10) * 10;
  if (e.cash < 0) { e.salaryBudget = Math.round(e.salaryBudget * 0.92 / 10) * 10; e.cash = 0; k.report.push('The owner covered your losses and cut the budget.'); }
  // The owner does not let cash pile up forever.
  if (e.cash > e.salaryBudget * 0.6) { const taken = Math.round(e.cash - e.salaryBudget * 0.6); e.cash -= taken; k.report.push(`The owner took ${M.money(taken)} of spare cash out of the club.`); }
  k.report.push(`New salary budget: ${M.money(e.salaryBudget)}.`);

  prune(s);
  e.bids = [];
  makeBid(s, rng, 0.7);
  startDraft(s);
  M.fixLineup(s);
  k.offers = jobOffers(s);
}

export function takeJob(s: Season, clubId: string) {
  if (s.stage !== 'offseason' || !s.career.offers.includes(clubId)) return;
  // The old club looks after its own expiring contracts.
  for (const p of M.roster(s)) if (s.economy.contracts[p.id].years <= 0) s.economy.contracts[p.id] = { salary: M.value(p), years: 1 };
  s.club = clubId;
  delete s.talks;
  runDraft(s);
  delete s.system;
  const e = s.economy, wages = M.payroll(s);
  for (const p of M.roster(s)) if (e.contracts[p.id].years <= 0) e.contracts[p.id].years = 1;
  Object.assign(e, { salaryBudget: Math.round(wages * 1.12 / 10) * 10, cash: Math.round(wages * 0.2), ledger: [], bids: [], friendlies: [], scouting: [], knowledge: {}, confidence: 60, fired: false, staff: undefined });
  Object.assign(s.career, { morale: {}, recent: {}, promises: {}, talked: {}, academy: undefined, academyLevel: undefined, press: undefined, asked: undefined, facilities: undefined, business: undefined });
  e.confidence = patience(s);
  s.career.offers = []; s.career.refused = []; s.career.wantsOut = []; s.career.listed = []; s.career.plans = {}; s.lineup = defaultLineup(s.world.clubs.find(c => c.id === clubId)!);
}

/** Ends the summer: unsigned players leave, squads are filled and a new schedule is drawn. */
function joinLeague(s: Season, db: Database) {
  const nation = nationFor(db.clubs, db.clubs.find(c => c.id === s.club)!);
  for (const club of db.clubs) {
    if (!(clubNation(club) === nation || club.lower && nation === 'lt') || s.world.clubs.some(c => c.id === club.id)) continue;
    const copy = structuredClone(club);
    s.world.clubs.push(copy);
    s.career.baseline[copy.id] = copy.strength - squadLevel(copy);
    for (const p of copy.players) s.economy.contracts[p.id] = { salary: M.value(p), years: 1 + (p.age % 3) };
  }
}

/** `db` supplies the rest of a league when you have taken a job in another country. */
export function startNextSeason(s: Season, db?: Database): boolean {
  if (s.stage !== 'offseason' || s.economy.fired) return false;
  const e = s.economy, k = s.career, rng = new Rng((s.seed + k.year * 92821) >>> 0);
  ticketSummer(s);
  if (db) {
    // Clubs met for the first time have had their squads all along.
    const known = new Set(s.world.clubs.map(c => c.id));
    joinLeague(s, db);
    record(s, s.world.clubs.filter(c => !known.has(c.id)));
  }
  endTalks(s);
  runDraft(s, true);
  delete s.draft;
  for (const p of [...M.roster(s)]) if (e.contracts[p.id].years <= 0) M.move(s, p.id, undefined);
  academyDeadline(s);
  const order = [...s.world.clubs].sort((a, b) => b.strength - a.strength);
  for (let want = 1; want <= 12; want++) for (const c of order) {
    const mine = c.id === s.club;
    if (c.players.length >= want) continue;
    const count = (pos: Position) => c.players.filter(p => p.pos === pos).length;
    // Fill the thinnest position; stronger clubs get the better players. Your club only gets cheap cover.
    // Your club gets the best player it can afford for each open place.
    const room = (e.salaryBudget - M.payroll(s)) / Math.max(1, 12 - c.players.length);
    const rank = (a: Player, b: Player) => count(a.pos) - count(b.pos) || M.overall(b) - M.overall(a);
    let pool = [...s.world.freeAgents].sort(rank);
    if (mine) {
      const affordable = pool.filter(p => M.value(p) <= room);
      // Over budget: only add what is needed to field a squad, as cheaply as possible.
      pool = affordable.length ? affordable : c.players.length < M.MIN_ROSTER ? pool.sort((a, b) => M.value(a) - M.value(b)) : [];
    }
    const pick = pool[mine ? 0 : Math.min(pool.length - 1, rng.int(0, 2))];
    if (!pick) continue;
    M.move(s, pick.id, c.id, { salary: M.value(pick), years: rng.int(1, 2) });
    if (mine) k.report.push(`${pick.name} was signed to complete your squad.`);
  }
  // Computer clubs never start a season without cover at every position.
  for (const c of order) for (const pos of ['PG','SG','SF','PF','C'] as const) {
    if (c.id === s.club || c.players.some(p => p.pos === pos)) continue;
    if (c.players.length >= M.MAX_ROSTER) {
      // A full squad lets go of the weakest man where it has the most.
      const count = (p: Player) => c.players.filter(x => x.pos === p.pos).length;
      const out = [...c.players].sort((a, b) => count(b) - count(a) || M.overall(a) - M.overall(b))[0];
      M.move(s, out.id, undefined);
    }
    const pick = s.world.freeAgents.filter(p => p.pos === pos).sort((a, b) => M.overall(b) - M.overall(a))[0]
      ?? youth(s, rng, s.world.clubs.indexOf(c), pos, { id: `c${k.year}-${c.id}-${pos}` });
    if (!s.world.freeAgents.includes(pick)) s.world.freeAgents.push(pick);
    M.move(s, pick.id, c.id, { salary: M.value(pick), years: rng.int(1, 2) });
  }
  // The summer business: every club gets a go at its weak spots, in no fixed order.
  for (const c of [...order].map(c => [rng.next(), c] as const).sort((a, b) => a[0] - b[0]).map(x => x[1]))
    if (c.id !== s.club) for (let i = 0; i < 2 && improve(s, c, rng); i++);
  for (const c of s.world.clubs) c.strength = Math.round(squadLevel(c) + k.baseline[c.id]);
  M.fixLineup(s);
  e.bids = []; e.friendlies = [];
  k.year++; k.offers = []; k.developedHalf = false;
  s.stats = {}; s.seeds = []; s.champion = undefined; s.stage = 'regular'; s.round = 1;
  s.games = makeSchedule(s.world.clubs.filter(inEL).map(c => c.id), (s.seed + k.year) >>> 0);
  if (s.lt) startDomestic(s);
  startEuroCup(s);
  startChampions(s);
  e.goal = M.boardGoal(s);
  e.confidence = Math.max(45, Math.min(80, e.confidence));
  e.news = [`The ${k.year}-${(k.year + 1) % 100} season is about to start.`];
  openSeason(s);
  return true;
}
