import * as B from './business.ts';
import { recordMove, recordFee, rumour, gossip } from './history.ts';
import { improve } from './clubai.ts';
import { travel, type Mission } from './scouting.ts';
import { goal } from './goals.ts';
import { facility } from './facilities.ts';
import { by } from './traits.ts';
import { isNBA, room, salaryCap, midLevel, midLevelLeft, minimumSalary } from './cap.ts';
import { Rng } from './rng.ts';
import { defaultLineup } from './match.ts';
import { makeBid, payBonuses, wantsNba, type Bid, type Friendly } from './deals.ts';
import { standings, ROUNDS, type Season, type Game, type Stage, type Slot } from './season.ts';
import { inEL, inLeague, NBA_ROUNDS, primary, ltStandings, nation, home } from './domestic.ts';
import { staff, staffCost, edge, type StaffRole, type StaffMember } from './staff.ts';
import { morale, forget } from './morale.ts';
import { academyCost } from './academy.ts';
import { ATTRIBUTES, type Attribute, type Club, type Player } from './types.ts';

// All money is in thousands of euros.
export interface Contract { salary: number; years: number; bonus?: number; nba?: boolean; loan?: { from: string; salary?: number }; role?: Role;
  /** The injured player he is standing in for. */ temp?: string;
  /** The club may add a season. */ option?: boolean;
  /** Another club may buy him for this. */ release?: number; /** Percent the salary goes up each new season. */ raise?: number }
export interface Entry { round: string; text: string; amount: number }
export interface Economy {
  contracts: Record<string, Contract>; cash: number; salaryBudget: number;
  ledger: Entry[]; news: string[];
  scouting: string[]; knowledge: Record<string, number>; mission?: Mission; /** Players the coach is keeping an eye on. */ shortlist?: string[];
  goal: number; confidence: number; fired: boolean;
  staff?: Record<StaffRole, StaffMember>;
  bids?: Bid[]; friendlies?: Friendly[];
}
export type Role = 'star'|'starter'|'rotation'|'bench';
export const DEADLINE = 28, MIN_ROSTER = 10, MAX_ROSTER = 16, MAX_SCOUTED = 3;

export const overall = (p: Player) => ATTRIBUTES.reduce((t, a) => t + p.ratings[a], 0) / ATTRIBUTES.length;
const round10 = (v: number) => Math.round(v / 10) * 10;
/** What a player is worth per season. */
export function value(p: Player): number {
  const age = p.age > 32 ? 1 - (p.age - 32) * 0.1 : p.age < 22 ? 0.75 : 1;
  return Math.max(50, round10(90 * Math.exp((overall(p) - 55) / 9.5) * Math.max(0.5, age)));
}

export const roster = (s: Season, clubId = s.club) => s.world.clubs.find(c => c.id === clubId)!.players;
export const payroll = (s: Season, clubId = s.club) => roster(s, clubId).reduce((t, p) => t + (s.economy.contracts[p.id].years > 0 ? s.economy.contracts[p.id].salary : 0), 0);
export const clubOf = (s: Season, id: string): Club | undefined => s.world.clubs.find(c => c.players.some(p => p.id === id));
export const findPlayer = (s: Season, id: string): Player | undefined => clubOf(s, id)?.players.find(p => p.id === id) ?? s.world.freeAgents.find(p => p.id === id);
export const windowOpen = (s: Season) => s.stage === 'offseason' || (s.stage === 'regular' && s.round <= DEADLINE);

export const GOALS: Record<number, string> = { 1: 'Win the title', 4: 'Reach the league semifinals', 6: 'Reach the playoffs', 8: 'Reach the league playoffs', 9: 'Avoid last place', 10: 'Reach the play-in', 11: 'Avoid the bottom three', 12: 'Avoid the bottom three', 13: 'Avoid the bottom three', 14: 'Avoid the bottom three', 15: 'Avoid the bottom three', 16: 'Reach the playoffs', 25: 'Avoid the bottom five', 17: 'Avoid the bottom three' };
/** Staying clear of the last three, in a league of any size. */
export const bottomGoal = (s: Season) => Math.max(11, Math.min(15, home(s).rounds / 2 - 2));
/** What the board asks for, judged by how the squad compares in the club's main competition. */
export function boardGoal(s: Season) {
  const lt = primary(s) === 'lt';
  const rank = s.world.clubs.filter(c => (lt ? inLeague(s)(c) : inEL(c))).sort((a, b) => b.strength - a.strength).findIndex(c => c.id === s.club) + 1;
  if (lt && nation(s) === 'nba') return rank <= 3 ? 1 : rank <= 10 ? 8 : rank <= 20 ? 16 : 25;
  if (lt && nation(s) !== 'lt') return rank <= 2 ? 1 : rank <= 5 ? 4 : rank <= 9 ? 8 : bottomGoal(s);
  if (lt) return rank <= 1 ? 1 : rank <= 3 ? 4 : rank <= 7 ? 8 : 9;
  return rank <= 2 ? 1 : rank <= 6 ? 6 : rank <= 12 ? 10 : 17;
}

export function startEconomy(s: Season): Economy {
  const rng = new Rng(s.seed ^ 0x51ab);
  const contracts: Record<string, Contract> = {};
  for (const c of s.world.clubs) for (const p of c.players) contracts[p.id] = { salary: round10(value(p) * (0.9 + rng.next() * 0.2)), years: rng.int(1, p.age > 31 ? 2 : 3) };
  const e: Economy = { contracts, cash: 0, salaryBudget: 0, ledger: [], news: [], scouting: [], knowledge: {}, goal: boardGoal(s), confidence: 60, fired: false };
  const wages = s.world.clubs.find(c => c.id === s.club)!.players.reduce((t, p) => t + contracts[p.id].salary, 0);
  e.salaryBudget = round10(wages * 1.12);
  e.cash = round10(wages * 0.2);
  return e;
}

/** Money coming in and going out for the user's club. Sized so that a normal season roughly breaks even. */
export function book(s: Season, text: string, amount: number) {
  const round = s.stage === 'regular' ? `R${s.round}` : s.stage === 'offseason' ? 'Summer' : 'Post';
  amount = Math.round(amount);
  s.economy.cash += amount;
  s.economy.ledger.unshift({ round, text, amount });
  s.economy.ledger.length = Math.min(s.economy.ledger.length, 60);
}

export function afterRound(s: Season, stage: Stage, played: Game[]) {
  const e = s.economy, me = s.world.clubs.find(c => c.id === s.club)!;
  const mine = played.find(g => g.home === s.club || g.away === s.club);
  const won = mine ? (mine.home === s.club) === (mine.hs! > mine.as!) : false;
  const lt = primary(s) === 'lt', inRegular = lt ? s.lt!.stage === 'regular' : s.stage === 'regular';
  const table = () => (lt ? ltStandings(s) : standings(s));
  // An 82-game season pays out the same money in smaller pieces, and each result moves the board less.
  const long = lt && nation(s) === 'nba' ? 36 / NBA_ROUNDS : 1;
  const size = e.salaryBudget; // bigger clubs have bigger crowds and sponsors
  if (mine) B.result(s, won);
  if (mine && mine.home === s.club && (lt || (stage !== 'semis' && stage !== 'final'))) B.gate(s, mine.away, stage !== 'regular');
  if (mine && won) book(s, 'Prize money', long * size * (stage === 'regular' ? 0.004 : 0.012));
  if ((lt ? s.lt!.champion : s.champion) === s.club) book(s, 'Champions bonus', size * 0.15);
  if (stage === 'regular') {
    B.roundIncome(s, mine ? won : undefined);
    book(s, 'Salaries', -payroll(s) / (lt ? home(s).rounds : ROUNDS));
    book(s, 'Staff, travel and arena', -long * size * 0.0082);
    book(s, 'Coaching staff', -staffCost(s) / (lt ? home(s).rounds : ROUNDS));
    if (s.career.academyLevel) book(s, 'Youth academy', -academyCost(s) / (lt ? home(s).rounds : ROUNDS));
  }
  for (const id of e.scouting) e.knowledge[id] = Math.min(1, (e.knowledge[id] ?? 0) + 0.25 * (1 + edge(s, 'scout') * 2));
  e.scouting = e.scouting.filter(id => e.knowledge[id] < 1 && clubOf(s, id)?.id !== s.club);
  travel(s);

  if (mine) {
    const strength = (id: string) => s.world.clubs.find(c => c.id === id)!.strength;
    const foe = mine.home === s.club ? mine.away : mine.home;
    const expected = 1 / (1 + Math.exp(-(me.strength - strength(foe) + (mine.home === s.club ? 1.6 : -1.6)) / 5)); // matches how often the engine lets the stronger side win
    e.confidence += (Number(won) - expected) * 7 * long - (e.cash < 0 ? 1.5 : 0);
    e.confidence = Math.max(0, Math.min(100, e.confidence));
  }
  if (stage === 'regular') {
    const place = table().findIndex(r => r.id === s.club) + 1;
    if (!inRegular) e.confidence = Math.max(0, Math.min(100, e.confidence + (place <= e.goal || (e.goal === 1 && place <= 4) ? 10 : -25)));
    if (!inRegular) { payBonuses(s, place <= (lt ? 8 : 6)); B.seasonBonus(s, place <= e.goal); }
    aiMoves(s);
    if (windowOpen(s)) gossip(s, new Rng((s.seed + s.round * 6131 + s.career.year) >>> 0));
    makeBid(s, new Rng((s.seed + s.round * 7907) >>> 0), 0.12);
  }
  // No board keeps a coach who has barely won a game by mid-season.
  const wins = stage === 'regular' ? table().find(r => r.id === s.club)!.w : Infinity;
  const played_ = lt ? s.lt!.round : s.round;
  if ((e.confidence < 12 && (!inRegular || played_ > 15)) || (played_ > 20 && wins <= 2 && inRegular)) e.fired = true;
}

/** Games outside the club's main competition: gate money, prizes and a smaller say in the board's mood. */
export function afterSecondary(s: Season, slot: Slot, played: Game[]) {
  const mine = played.find(g => g.home === s.club || g.away === s.club);
  if (!mine) return;
  const e = s.economy, won = (mine.home === s.club) === (mine.hs! > mine.as!), size = e.salaryBudget;
  const name = slot === 'cup' ? 'Cup' : slot === 'lt' ? 'League' : slot === 'ec' ? 'EuroCup' : slot === 'cl' ? 'Champions League' : 'Continental';
  if (mine.home === s.club) book(s, `${name} tickets`, size * 0.004);
  if (won) book(s, `${name} prize money`, size * 0.002);
  const comp = slot === 'cup' ? s.cup : slot === 'ec' ? s.ec : slot === 'cl' ? s.cl : s.lt;
  if (comp?.champion === s.club) book(s, `${name} champions bonus`, size * (slot === 'cup' ? 0.03 : 0.06));
  const strength = (id: string) => s.world.clubs.find(c => c.id === id)!.strength;
  const foe = mine.home === s.club ? mine.away : mine.home;
  const expected = 1 / (1 + Math.exp(-(strength(s.club) - strength(foe) + (mine.home === s.club ? 1.6 : -1.6)) / 5)); // matches how often the engine lets the stronger side win
  e.confidence = Math.max(0, Math.min(100, e.confidence + (Number(won) - expected) * 3));
}

/** Now and then a computer club strengthens its weak spot. */
function aiMoves(s: Season) {
  if (!windowOpen(s)) return;
  const rng = new Rng((s.seed + s.round * 104729) >>> 0);
  for (const c of s.world.clubs) {
    if (c.id === s.club || !rng.chance(c.players.length < 12 ? 0.8 : 0.04)) continue;
    improve(s, c, rng);
  }
  s.economy.news.length = Math.min(s.economy.news.length, 80);
}

export function move(s: Season, id: string, to: string | undefined, contract?: Contract) {
  const p = findPlayer(s, id)!, from = clubOf(s, id);
  if (from?.id === s.club && to !== s.club) forget(s, id);
  if (from) from.players = from.players.filter(x => x.id !== id);
  else s.world.freeAgents = s.world.freeAgents.filter(x => x.id !== id);
  if (to) { s.world.clubs.find(c => c.id === to)!.players.push(p); s.economy.contracts[id] = contract!; recordMove(s, id, from?.id, to, contract!); }
  else { s.world.freeAgents.push(p); delete s.economy.contracts[id]; }
  if (from?.id === s.club || to === s.club) fixLineup(s);
}

/** Keeps the user's choices while filling gaps left by departures. */
export function fixLineup(s: Season) {
  const players = roster(s), ids = new Set(players.map(p => p.id)), l = s.lineup;
  l.starters = l.starters.filter(id => ids.has(id));
  let freed = 0;
  for (const id of Object.keys(l.minutes)) if (!ids.has(id)) { freed += l.minutes[id]; delete l.minutes[id]; }
  for (const p of players) l.minutes[p.id] ??= 0;
  const best = [...players].sort((a, b) => overall(b) - overall(a)), most = isNBA(s) ? 38 : 32;
  for (const p of best) if (l.starters.length < 5 && !l.starters.includes(p.id)) l.starters.push(p.id);
  while (freed > 0) {
    const next = best.filter(p => l.minutes[p.id] < most).sort((a, b) => l.minutes[b.id] - l.minutes[a.id])[0];
    if (!next) break;
    const add = Math.min(freed, most - l.minutes[next.id]); l.minutes[next.id] += add; freed -= add;
  }
}

export const autoLineup = (s: Season) => defaultLineup(s.world.clubs.find(c => c.id === s.club)!);

/** What his ambition does to the price of signing for a club of this strength. */
const aim = (p: Player, strength: number) => (goal(p) === 'money' ? 1.07 : goal(p) === 'titles' ? (strength >= 80 ? 0.95 : 1.04) : 1);

/** The salary a player wants from the user's club for this role. */
export function asking(s: Season, p: Player, role: Role): number {
  const me = s.world.clubs.find(c => c.id === s.club)!;
  const rank = [...me.players.filter(x => x.id !== p.id)].filter(x => overall(x) > overall(p)).length; // team mates who are better
  const fair = rank < 2 ? 'star' : rank < 5 ? 'starter' : rank < 9 ? 'rotation' : 'bench';
  const levels: Role[] = ['bench','rotation','starter','star'];
  const gap = levels.indexOf(fair) - levels.indexOf(role); // positive: offered less than he deserves
  const roleFactor = gap > 0 ? 1 + gap * (0.1 + p.hidden.ambition / 600) : 1 + gap * 0.05;
  const appeal = 1 + (73 - me.strength) * 0.012; // weaker clubs must pay more
  const stay = clubOf(s, p.id)?.id === s.club ? (1 - p.hidden.loyalty / 700) * by(p, { loyal: 0.92 }) : 1;
  const sulk = clubOf(s, p.id)?.id === s.club ? 1 + Math.max(0, 60 - morale(s, p.id)) * 0.005 : 1;
  // A man being talked about knows his price has gone up.
  const noticed = clubOf(s, p.id)?.id === s.club && rumour(s, p.id) ? 1.08 : 1;
  return round10(value(p) * noticed * roleFactor * appeal * stay * sulk * by(p, { ambitious: 1.06 }) * aim(p, me.strength) * 1.02);
}

/** The fee that buys a player out of his contract. */
export const buyout = (s: Season, id: string) => { const c = s.economy.contracts[id]; return c ? round10(c.salary * (0.5 + 0.35 * c.years)) : 0; };
/** Cost of releasing one of your own players now: the rest of this season, and part of any years after it. */
export function releaseCost(s: Season, id: string) {
  const c = s.economy.contracts[id];
  if (s.stage === 'offseason' && c.years <= 0) return 0;
  const left = s.stage === 'regular' ? (ROUNDS - s.round + 1) / ROUNDS : s.stage === 'offseason' ? 1 : 0;
  return round10(c.salary * (0.5 * left + 0.2 * Math.max(0, c.years - 1)));
}

export interface Reply { ok: boolean; text: string }
const no = (text: string): Reply => ({ ok: false, text });

export function offer(s: Season, id: string, salary: number, years: number, role: Role, extra: { bonus?: number; nba?: boolean } = {}): Reply {
  const p = findPlayer(s, id);
  if (!p) return no('Player not found.');
  if (!Number.isFinite(salary) || salary <= 0 || ![1,2,3,4,5].includes(years)) return no('Enter a salary and contract length.');
  const from = clubOf(s, id), own = from?.id === s.club, e = s.economy;
  const fee = from && !own ? buyout(s, id) : 0;
  const bonus = Math.round(extra.bonus ?? 0), nba = !!extra.nba;
  if (bonus < 0 || bonus > salary * 0.5) return no('The playoff bonus can be at most half the salary.');
  if (e.contracts[id]?.loan) return no(`${p.name} is on loan until the end of the season.`);
  if (own && s.stage === 'offseason' && s.career.refused.includes(id)) return no(`${p.name} has decided to leave.`);
  if (!own) {
    if (!windowOpen(s)) return no(`The transfer window closed after round ${DEADLINE}.`);
    if (roster(s).length >= MAX_ROSTER) return no(`Your roster is full (${MAX_ROSTER}). Release someone first.`);
    if (from && from.players.length <= MIN_ROSTER) return no(`${from.name} cannot sell: their squad is too small.`);
    if (fee > e.cash) return no(`You cannot afford the ${money(fee)} buyout.`);
  }
  const wages = wageProblem(s, id, salary);
  if (wages) return no(wages);
  const nbaClub = isNBA(s), how = nbaClub && !own ? room(s, salary) : 'cap';
  const want = asking(s, p, role) * (years === 3 && p.age < 25 ? 1.06 : years === 1 && p.age > 30 ? 1.05 : 1) * (wantsNba(p) && !nba ? 1.15 : nba ? 0.95 : 1);
  const worth = salary + bonus * 0.6; // a bonus is not certain money
  if (worth < want * 0.97 && wantsNba(p) && !nba && worth >= want / 1.15 * 0.97) return no(`${p.name} wants an NBA exit clause, or a lot more money.`);
  if (worth < want * 0.97) return no(worth < want * 0.75 ? `${p.name}'s agent calls the offer far too low.` : `${p.name} wants a bit more money for that role.`);
  const contract: Contract = { salary, years, role, ...(bonus && { bonus }), ...(nba && { nba }) };
  sign(s, id, contract, fee);
  return { ok: true, text: own ? `${p.name} signed a new contract.` : `${p.name} has joined your club.` };
}

/** Why the salary cannot be paid, if it cannot. `extra` is wages already offered to others. */
export function wageProblem(s: Season, id: string, salary: number, extra = 0): string | undefined {
  const own = clubOf(s, id)?.id === s.club, e = s.economy;
  const counted = own && e.contracts[id].years > 0 ? e.contracts[id].salary : 0;
  const after = payroll(s) + salary - counted + extra;
  // In the NBA you may go over the cap to keep your own players, but new ones have to fit the rules.
  const nbaClub = isNBA(s);
  if (nbaClub && !own && !room(s, salary)) return `Over the salary cap of ${money(salaryCap(s))}. You can offer ${midLevelLeft(s) ? `up to ${money(midLevel(s))} with your mid-level exception` : `only the minimum, ${money(minimumSalary(s))}`}.`;
  if (!own && e.cash < -e.salaryBudget * 0.1) return 'The league has stopped new signings until the club’s debts are paid.';
  // The budget holds for everyone. Only two things may pass it: keeping a player for no more than he
  // costs now, and a minimum contract when an NBA squad is short.
  const limit = e.salaryBudget, cover = nbaClub && salary <= minimumSalary(s) && roster(s).length < 12;
  if (after > limit && !cover && !(own && salary <= counted)) return `The board refuses: salaries would be ${money(after)}, the budget is ${money(limit)}.`;
}

/** Writes an agreed deal into the books. */
export function sign(s: Season, id: string, contract: Contract, fee = 0, signing = 0) {
  const e = s.economy, p = findPlayer(s, id)!;
  if (signing) book(s, `Signing fee: ${p.name}`, -signing);
  if (clubOf(s, id)?.id === s.club) { e.contracts[id] = contract; return; }
  const how = isNBA(s) ? room(s, contract.salary) : 'cap';
  if (fee) book(s, `Transfer: ${p.name}`, -fee);
  move(s, id, s.club, contract);
  recordFee(s, id, fee);
  if (how === 'mid-level') s.career.midLevel = s.career.year;
  delete e.knowledge[id];
  e.scouting = e.scouting.filter(x => x !== id);
}

export function release(s: Season, id: string): Reply {
  if (clubOf(s, id)?.id !== s.club) return no('Not your player.');
  if (roster(s).length <= MIN_ROSTER) return no(`You need at least ${MIN_ROSTER} players.`);
  if (s.economy.contracts[id].loan) return no('He is only here on loan.');
  const p = findPlayer(s, id)!, cost = releaseCost(s, id);
  if (cost) book(s, `Release: ${p.name}`, -cost);
  move(s, id, undefined);
  return { ok: true, text: `${p.name} was released.` };
}

export const maxScouted = (s: Season) => MAX_SCOUTED + Number(staff(s).scout.rating >= 75) + Number(staff(s).scout.rating >= 85);

export function toggleScout(s: Season, id: string): Reply {
  const e = s.economy;
  if (e.scouting.includes(id)) { e.scouting = e.scouting.filter(x => x !== id); return { ok: true, text: 'Scout recalled.' }; }
  if (e.scouting.length >= maxScouted(s)) return no(`Your scouts can watch ${maxScouted(s)} players at once.`);
  e.scouting.push(id);
  return { ok: true, text: 'Scout assigned. You learn more after each round.' };
}

/** What you know about a rating: exact for your own players, a range for others. */
export function known(s: Season, p: Player, a: Attribute | 'overall'): [number, number] {
  const v = Math.round(a === 'overall' ? overall(p) : p.ratings[a]);
  if (clubOf(s, p.id)?.id === s.club) return [v, v];
  const width = Math.round((a === 'overall' ? 12 : 18) * (1 - (s.economy.knowledge[p.id] ?? 0)));
  let h = 0; for (const ch of p.id + a) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const lo = Math.max(1, v - (h % (width + 1)));
  return [lo, Math.min(100, lo + width)];
}

export const money = (k: number) => (Math.abs(k) >= 1000 ? `€${(k / 1000).toFixed(2)}M` : `€${Math.round(k)}k`);

export const shortlisted = (s: Season, id: string) => !!s.economy.shortlist?.includes(id);
/** Everyone on the list who is still playing and not already yours. */
export const shortlist = (s: Season) => (s.economy.shortlist ?? []).map(id => findPlayer(s, id)).filter((p): p is Player => !!p && clubOf(s, p.id)?.id !== s.club);
export function toggleShortlist(s: Season, id: string): Reply {
  const e = s.economy;
  if (shortlisted(s, id)) { e.shortlist = e.shortlist!.filter(x => x !== id); return { ok: true, text: 'Taken off your shortlist.' }; }
  (e.shortlist ??= []).push(id);
  return { ok: true, text: 'Added to your shortlist.' };
}
