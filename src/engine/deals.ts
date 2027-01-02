import { rumour } from './history.ts';
import { goal } from './goals.ts';
import { listed, wantsOut } from './morale.ts';
import { tradeOffer, acceptOffer } from './trade.ts';
import { isNBA } from './cap.ts';
// Loans, bids for your players, playoff bonuses, NBA exit clauses and friendlies.
import { Rng } from './rng.ts';
import { simulateMatch } from './match.ts';
import { matchSquad } from './career.ts';
import * as M from './market.ts';
import type { Season } from './season.ts';
import type { Player } from './types.ts';

export interface Bid { /** NBA: the players offered in exchange, instead of a fee. */ get?: string[]; player: string; club: string; fee: number; until: number }
export interface Friendly { club: string; us: number; them: number }

export const LOAN_OUT_AGE = 24, LOAN_IN_AGE = 25, MAX_FRIENDLIES = 3;
const no = (text: string): M.Reply => ({ ok: false, text });
const round10 = (v: number) => Math.round(v / 10) * 10;
const byAbility = (players: Player[]) => [...players].sort((a, b) => M.overall(b) - M.overall(a));
const loanWindow = (s: Season) => s.stage === 'regular' && M.windowOpen(s);

/** Young, ambitious, good players want the right to leave for the NBA. */
export const wantsNba = (p: Player) => p.age <= 25 && (p.hidden.ambition > 65 || goal(p) === 'nba') && M.overall(p) >= 75;

export const loanedOut = (s: Season) => s.world.clubs.filter(c => c.id !== s.club)
  .flatMap(c => c.players.filter(p => s.economy.contracts[p.id].loan?.from === s.club).map(p => ({ p, club: c })));

export function loanOut(s: Season, id: string): M.Reply {
  const c = s.economy.contracts[id], p = M.findPlayer(s, id);
  if (isNBA(s)) return no('NBA clubs do not loan players out.');
  if (!p || M.clubOf(s, id)?.id !== s.club) return no('Not your player.');
  if (!loanWindow(s)) return no('Loans can only be agreed while the window is open during the season.');
  if (c.loan) return no(`${p.name} is here on loan himself.`);
  if (p.age > LOAN_OUT_AGE) return no(`Only players aged ${LOAN_OUT_AGE} or younger can be loaned out.`);
  if (c.years <= 0) return no('His contract has expired.');
  if (M.roster(s).length <= M.MIN_ROSTER) return no(`You need at least ${M.MIN_ROSTER} players.`);
  // The weakest club where he would be among the ten who play.
  const to = [...s.world.clubs].filter(x => x.id !== s.club && !x.lower && x.players.length < M.MAX_ROSTER).sort((a, b) => a.strength - b.strength)
    .find(x => M.overall(p) > M.overall(byAbility(x.players)[9] ?? p) - 0.01);
  if (!to) return no('No club would give him enough minutes.');
  M.move(s, id, to.id, { ...c, loan: { from: s.club } });
  return { ok: true, text: `${p.name} joins ${to.name} on loan until the end of the season.` };
}

/** `share` is the part of his wages you pay; the lender prefers you pay it all. */
export function loanIn(s: Season, id: string, share = 1): M.Reply {
  const p = M.findPlayer(s, id), from = M.clubOf(s, id), c = s.economy.contracts[id];
  if (isNBA(s)) return no('NBA clubs do not take players on loan.');
  if (!p || !from || from.id === s.club) return no('You can only borrow players from other clubs.');
  if (!loanWindow(s)) return no('Loans can only be agreed while the window is open during the season.');
  if (c.loan) return no(`${p.name} is already on loan.`);
  if (p.age > LOAN_IN_AGE) return no(`${from.name} only lend players aged ${LOAN_IN_AGE} or younger.`);
  if (byAbility(from.players).findIndex(x => x.id === id) < 8) return no(`${from.name} need him in their rotation.`);
  if (from.players.length <= M.MIN_ROSTER) return no(`${from.name} cannot spare anyone.`);
  if (M.roster(s).length >= M.MAX_ROSTER) return no('Your roster is full.');
  const wage = round10(c.salary * share);
  if (M.payroll(s) + wage > s.economy.salaryBudget) return no(`There is no room for his ${M.money(wage)} salary.`);
  if (share < 1 && byAbility(from.players).findIndex(x => x.id === id) < 10) return no(`${from.name} will only lend him if you pay all his wages.`);
  M.move(s, id, s.club, { ...c, salary: wage, loan: { from: from.id, ...(wage !== c.salary && { salary: c.salary }) } });
  return { ok: true, text: `${p.name} joins you on loan until the end of the season.` };
}

/** Sends every borrowed player home. */
export function returnLoans(s: Season) {
  for (const club of s.world.clubs) for (const p of [...club.players]) {
    const c = s.economy.contracts[p.id];
    if (!c.loan) continue;
    const { loan, ...contract } = c;
    M.move(s, p.id, loan.from, { ...contract, salary: loan.salary ?? contract.salary });
  }
}

/** Another club may make an offer for one of your better players. */
export function makeBid(s: Season, rng: Rng, chance: number) {
  const e = s.economy;
  const open = (e.bids ?? []).filter(b => M.windowOpen(s) && b.until >= s.round && M.clubOf(s, b.player)?.id === s.club);
  e.bids = open;
  // Players known to be available draw interest far more often.
  const available = byAbility(M.roster(s)).filter(p => (listed(s, p.id) || wantsOut(s, p.id)) && !open.some(b => b.player === p.id));
  if (!M.windowOpen(s) || open.length >= 2 || !rng.chance(available.length ? Math.max(chance, 0.6) : chance)) return;
  if (isNBA(s)) {
    const offer = tradeOffer(s, rng, open.map(b => b.player));
    if (!offer) return;
    open.push({ ...offer, fee: 0, until: s.round + 1 });
    e.news.unshift(`${s.world.clubs.find(c => c.id === offer.club)!.name} want to trade for ${M.findPlayer(s, offer.player)!.name}`);
    return;
  }
  const players = (available.length ? available : byAbility(M.roster(s))).filter(p => !e.contracts[p.id].loan && !e.contracts[p.id].temp && e.contracts[p.id].years > 0 && !open.some(b => b.player === p.id) && !s.talks?.some(t => t.id === p.id && t.stage !== 'closed')).slice(0, 8);
  if (!players.length) return;
  // Talk in the papers often comes before a real offer.
  const talked = players.filter(x => rumour(s, x.id));
  const p = talked.length && rng.chance(0.5) ? rng.pick(talked) : rng.pick(players), me = s.world.clubs.find(c => c.id === s.club)!;
  const buyers = s.world.clubs.filter(c => c.id !== s.club && !c.lower && c.strength >= me.strength - (available.length ? 20 : 5) && c.players.length < M.MAX_ROSTER
    && M.overall(p) > M.overall(byAbility(c.players)[available.length ? 11 : 7] ?? p));
  if (!buyers.length) return;
  // Nobody pays over the odds for a man you are trying to move.
  const linked = buyers.find(c => c.id === rumour(s, p.id)?.club);
  const buyer = linked ?? rng.pick(buyers), fee = round10(M.buyout(s, p.id) * (available.length ? 0.8 + rng.next() * 0.35 : 1 + rng.next() * 0.5));
  open.push({ player: p.id, club: buyer.id, fee, until: s.round + 1 });
  e.news.unshift(`${buyer.name} made an offer for ${p.name}`);
}

export function answerBid(s: Season, id: string, accept: boolean): M.Reply {
  const e = s.economy, bid = e.bids?.find(b => b.player === id), p = M.findPlayer(s, id);
  if (!bid || !p) return no('That offer is no longer there.');
  if (bid.get) {
    if (!accept) { e.bids = e.bids!.filter(b => b !== bid); return { ok: true, text: `You turned down the trade for ${p.name}.` }; }
    return acceptOffer(s, bid.club, id, bid.get);
  }
  if (accept && M.roster(s).length <= M.MIN_ROSTER) return no(`You need at least ${M.MIN_ROSTER} players.`);
  e.bids = e.bids!.filter(b => b !== bid);
  if (!accept) return { ok: true, text: `You turned down the offer for ${p.name}.` };
  M.move(s, id, bid.club, { salary: M.value(p), years: 2 });
  M.book(s, `Sale: ${p.name}`, bid.fee);
  return { ok: true, text: `${p.name} was sold for ${M.money(bid.fee)}.` };
}

export function payBonuses(s: Season, madePlayoffs: boolean) {
  if (!madePlayoffs) return;
  const total = M.roster(s).reduce((t, p) => t + (s.economy.contracts[p.id].bonus ?? 0), 0);
  if (total) M.book(s, 'Playoff bonuses', -total);
}

/** At the end of a season, stars with an exit clause may leave for the NBA. */
export function nbaExits(s: Season, rng: Rng): string[] {
  const report: string[] = [];
  for (const p of [...M.roster(s)]) {
    const c = s.economy.contracts[p.id];
    if (!c.nba || p.age > 27 || M.overall(p) < 78 || !rng.chance(0.5)) continue;
    const fee = round10(c.salary * 0.75);
    s.world.clubs.find(x => x.id === s.club)!.players = M.roster(s).filter(x => x.id !== p.id);
    delete s.economy.contracts[p.id];
    M.book(s, `NBA buyout: ${p.name}`, fee);
    report.push(`${p.name} left for the NBA. The club received ${M.money(fee)}.`);
  }
  return report;
}

export const preseason = (s: Season) => s.stage === 'regular' && s.round === 1 && ![...s.games, ...(s.lt?.games ?? [])].some(g => g.hs !== undefined);

export function friendly(s: Season, clubId: string): M.Reply {
  const e = s.economy, done = (e.friendlies ??= []);
  const me = s.world.clubs.find(c => c.id === s.club)!, opp = s.world.clubs.find(c => c.id === clubId);
  if (!preseason(s)) return no('Friendlies are only played before the season.');
  if (!opp || opp === me || done.some(f => f.club === clubId)) return no('Pick another opponent.');
  if (done.length >= MAX_FRIENDLIES) return no(`${MAX_FRIENDLIES} friendlies is enough.`);
  if (s.lineup.starters.length !== 5) return no('Pick five starters first.');
  const home = matchSquad(s, me), away = matchSquad(s, opp);
  const r = simulateMatch(home.club, away.club, { seed: (s.seed + s.career.year * 31 + done.length * 977) >>> 0, home: s.tactics, homeLineup: home.lineup, homeRoles: s.roles, awayLineup: away.lineup });
  done.push({ club: clubId, us: r.teams[0].score, them: r.teams[1].score });
  M.book(s, `Friendly: ${opp.name}`, e.salaryBudget * 0.004);
  for (const p of opp.players) e.knowledge[p.id] = Math.min(1, (e.knowledge[p.id] ?? 0) + 0.25);
  return { ok: true, text: `Friendly against ${opp.name}: ${r.teams[0].score}-${r.teams[1].score}.` };
}
