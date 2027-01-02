// Negotiations: clubs and players take a few days to answer, rivals bid against you, and either side can counter.
import { NBA, leaveForNba } from './history.ts';
import { agent, agentPrice, remember, MANNERS } from './agents.ts';
import { clubNation } from './domestic.ts';
import { unwilling, dream, PERSUADED } from './wishes.ts';
import { askingFactor } from './coach.ts';
import { cityDraw } from './extras.ts';
import { Rng } from './rng.ts';
import { isNBA, salaryCap, room } from './cap.ts';
import { morale } from './morale.ts';
import * as M from './market.ts';
import * as D from './deals.ts';
import { trade } from './trade.ts';
import { today, DAY } from './clock.ts';
import type { Season } from './season.ts';
import type { Player } from './types.ts';

export interface Terms { salary: number; years: number; role: M.Role; bonus?: number; signing?: number; nba?: boolean; option?: boolean; release?: number; raise?: number }
export interface Rival { club: string; fee: number; salary: number; years: number }
export type TalkKind = 'sign'|'buy'|'renew'|'loan'|'loanOut'|'sale'|'trade';
export interface Talk {
  id: string; kind: TalkKind;
  /** club/player: they are thinking. counter/terms: your move. closed: over, kept for a while. */
  stage: 'club'|'player'|'counter'|'terms'|'closed';
  /** The club he belonged to when talks began. */ from?: string;
  fee?: number; terms?: Terms; share?: number;
  /** What they asked for in answer to you. */ wantFee?: number; want?: Terms;
  /** The buying club in a sale, or the other club in a trade. */ club?: string;
  give?: string[]; get?: string[];
  rivals: Rival[];
  due: number; tries: number; note: string; won?: boolean;
}

export const MAX_YEARS = 5, COOLDOWN = 30, MAX_TRIES = 3;
const round10 = (v: number) => Math.round(v / 10) * 10;
const no = (text: string): M.Reply => ({ ok: false, text });
const yes = (text: string): M.Reply => ({ ok: true, text });
const hash = (text: string) => { let h = 0; for (const ch of text) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h; };
const dice = (s: Season, key: string) => new Rng((s.seed ^ hash(`${key}:${today(s)}`)) >>> 0);
const clubName = (s: Season, id: string) => (id === NBA ? 'an NBA team' : s.world.clubs.find(c => c.id === id)!.name);
const byAbility = (players: Player[]) => [...players].sort((a, b) => M.overall(b) - M.overall(a));

export const talks = (s: Season) => (s.talks ??= []);
export const talkFor = (s: Season, id: string) => s.talks?.find(t => t.id === id);
export const waiting = (t: Talk) => t.stage === 'club' || t.stage === 'player';
export const yourMove = (t: Talk) => t.stage === 'counter' || t.stage === 'terms';

/** Older players cannot be given very long deals. */
export const maxYears = (p: Player) => (p.age >= 35 ? 2 : p.age >= 33 ? 3 : MAX_YEARS);
/** The length a player would pick for himself. */
export const wantedYears = (p: Player) => Math.min(maxYears(p), p.age <= 22 ? 3 : p.age <= 27 ? (p.hidden.ambition > 65 ? 2 : 4) : p.age <= 31 ? 3 : 2);
/** Veterans give up money for security; younger players charge for being tied down, or for too short a deal. */
function lengthFactor(p: Player, years: number) {
  const gap = years - wantedYears(p);
  if (p.age >= 31) return gap > 0 ? 1 - gap * 0.04 : 1 - gap * 0.07;
  return 1 + Math.abs(gap) * (gap > 0 ? 0.05 : 0.035);
}
/** What he would sign for: the salary for this role and length. */
export function demand(s: Season, p: Player, role: M.Role, years: number, nba = D.wantsNba(p)) {
  const exit = D.wantsNba(p) && !nba ? 1.15 : nba ? 0.95 : 1;
  const me = s.world.clubs.find(c => c.id === s.club)!;
  // A man asks a little less to play where he has always wanted to.
  const wished = M.clubOf(s, p.id)?.id !== s.club && dream(p) && clubNation(me) === dream(p) ? 0.92 : 1;
  return round10(M.asking(s, p, role) * lengthFactor(p, years) * exit * askingFactor(s) * wished * agentPrice(s, p) * (1 - cityDraw(me) * 0.04));
}
/** An offer as yearly money: a playoff bonus is not certain, a signing fee is spread over the deal. */
/** Yearly rises he can be offered, in percent. */
export const RAISES = [0, 5, 10];
export const worth = (t: Terms) => (t.salary * (1 + (t.raise ?? 0) / 100 * (t.years - 1) * 0.45) + (t.bonus ?? 0) * 0.6 + (t.signing ?? 0) / t.years) * clauses(t);
/** A release clause is a way out, which he likes; a club option ties him down, which he does not. */
function clauses(t: Terms) {
  const times = t.release ? t.release / t.salary : 0;
  return (t.option ? 0.96 : 1) * (!times ? 1 : times <= 3.5 ? 1.07 : times <= 5.5 ? 1.04 : 1.02);
}

/** The price his club has in mind. Stars cost well over the buyout estimate. */
export function price(s: Season, id: string) {
  const c = M.clubOf(s, id)!, rank = byAbility(c.players).findIndex(p => p.id === id);
  return round10(M.buyout(s, id) * (rank < 3 ? 1.5 : rank < 5 ? 1.25 : rank < 9 ? 1.05 : 0.8));
}

/** What a talk would add to the yearly salaries if it goes through. */
function wages(s: Season, t: Talk) {
  const c = s.economy.contracts[t.id];
  if (t.kind === 'loan') return (c?.salary ?? 0) * (t.share ?? 1);
  if (!t.terms) return 0;
  return t.kind === 'renew' ? Math.max(0, t.terms.salary - (c && c.years > 0 ? c.salary : 0)) : t.terms.salary;
}

/** Money you have already put on the table elsewhere. */
export function pledged(s: Season, except: string) {
  let salary = 0, cash = 0, places = 0;
  for (const t of talks(s)) {
    if (t.id === except || t.stage === 'closed' || t.kind === 'sale' || t.kind === 'loanOut' || t.kind === 'trade') continue;
    if (t.kind !== 'renew') places++;
    salary += wages(s, t);
    cash += (t.fee ?? 0) + (t.terms?.signing ?? 0);
  }
  return { salary, cash, places };
}

function checkMoney(s: Season, id: string, fee: number, terms?: Terms): string | undefined {
  const own = M.clubOf(s, id)?.id === s.club, other = pledged(s, id);
  if (!own) {
    if (!M.windowOpen(s)) return `The transfer window closed after round ${M.DEADLINE}.`;
    if (M.roster(s).length + other.places >= M.MAX_ROSTER) return `No room: your squad and open talks already make ${M.MAX_ROSTER}.`;
  }
  if (fee + (terms?.signing ?? 0) + other.cash > s.economy.cash) return `You cannot afford that. Cash: ${M.money(s.economy.cash)}, already offered: ${M.money(other.cash)}.`;
  if (terms) return M.wageProblem(s, id, terms.salary, other.salary);
}

function badTerms(p: Player, t: Terms): string | undefined {
  if (!Number.isFinite(t.salary) || t.salary <= 0) return 'Enter a salary.';
  if (!Number.isInteger(t.years) || t.years < 1 || t.years > MAX_YEARS) return `Contracts run from 1 to ${MAX_YEARS} years.`;
  if (t.years > maxYears(p)) return `At ${p.age} he can sign for ${maxYears(p)} years at most.`;
  if ((t.bonus ?? 0) < 0 || (t.bonus ?? 0) > t.salary * 0.5) return 'The playoff bonus can be at most half the salary.';
  if (t.release !== undefined && (t.release < t.salary * 2 || t.release > t.salary * 10)) return 'A release clause must be two to ten seasons of salary.';
  if (!RAISES.includes(t.raise ?? 0)) return 'A yearly rise is 0, 5 or 10 percent.';
  if ((t.signing ?? 0) < 0 || (t.signing ?? 0) > t.salary * 2) return 'The signing fee can be at most two seasons of salary.';
}

/** Clubs that would take him if the price is right. */
function findRivals(s: Season, p: Player, rng: Rng): Rival[] {
  const owner = M.clubOf(s, p.id)?.id, ovr = M.overall(p);
  const keen = s.world.clubs.filter(c => c.id !== s.club && c.id !== owner && !c.lower && c.players.length < M.MAX_ROSTER
    && ovr > M.overall(byAbility(c.players)[7] ?? p) && M.value(p) <= M.payroll(s, c.id) * 0.3);
  // The better he is, the likelier a fight for him.
  const chance = Math.max(0.08, Math.min(0.85, (ovr - 55) / 35));
  const out: Rival[] = [];
  // The NBA watches Europe's young stars too.
  if (!isNBA(s) && D.wantsNba(p) && ovr >= 80 && rng.chance(0.5)) out.push({ club: NBA, fee: owner ? round10(M.buyout(s, p.id) * 0.9) : 0, salary: round10(M.value(p) * 1.25), years: 3 });
  for (let i = 0; i < 3 && keen.length && rng.chance(chance * (i ? 0.45 : 1)); i++) {
    const c = keen.splice(rng.int(0, keen.length - 1), 1)[0];
    out.push({ club: c.id, fee: owner ? round10(M.buyout(s, p.id) * (0.85 + rng.next() * 0.45)) : 0,
      salary: round10(M.value(p) * (0.95 + rng.next() * 0.3)), years: Math.min(maxYears(p), rng.int(2, 4)) });
  }
  return out;
}

const answerIn = (s: Season, rng: Rng, slow = 0) => today(s) + rng.int(1 + slow, 3 + slow) * DAY;

function add(s: Season, t: Omit<Talk, 'tries'|'note'|'rivals'|'due'> & Partial<Talk>, note: string, slow = 0): Talk {
  const rng = dice(s, t.id + t.kind);
  const talk: Talk = { rivals: [], tries: 0, due: answerIn(s, rng, slow), ...t, note };
  s.talks = [...talks(s).filter(x => x.id !== t.id), talk];
  return talk;
}

function cooling(s: Season, id: string) {
  const t = talkFor(s, id);
  return t?.stage === 'closed' && !t.won && t.due > today(s);
}

/** Bids for another club's player. They answer in a few days. */
export function bid(s: Season, id: string, fee: number): M.Reply {
  const p = M.findPlayer(s, id), from = M.clubOf(s, id), t = talkFor(s, id);
  if (!p || !from || from.id === s.club) return no('He is not at another club.');
  if (s.economy.contracts[id].loan) return no(`${p.name} is on loan until the end of the season.`);
  if (cooling(s, id)) return no(`They will not talk about him for a while: ${t!.note}`);
  if (from.players.length <= M.MIN_ROSTER) return no(`${from.name} cannot sell: their squad is too small.`);
  fee = Math.round(fee);
  if (!Number.isFinite(fee) || fee <= 0) return no('Enter a fee.');
  const money = checkMoney(s, id, fee);
  if (money) return no(money);
  const open = t && t.stage !== 'closed' && t.kind === 'buy' ? t : undefined;
  if (open && waiting(open)) return no('Wait for their answer.');
  const talk = add(s, { id, kind: 'buy', stage: 'club', from: from.id, fee, tries: open?.tries ?? 0, rivals: open?.rivals ?? findRivals(s, p, dice(s, id)) }, `${from.name} are considering your bid.`);
  talk.fee = fee;
  return yes(`Bid of ${M.money(fee)} sent. ${from.name} will answer in a few days.`);
}

/** Puts contract terms to a player: a free agent, your own, or one whose club has agreed a fee. */
export function propose(s: Season, id: string, terms: Terms): M.Reply {
  const p = M.findPlayer(s, id), from = M.clubOf(s, id), t = talkFor(s, id), own = from?.id === s.club;
  if (!p) return no('Player not found.');
  if (s.economy.contracts[id]?.loan) return no(`${p.name} is on loan until the end of the season.`);
  if (own && s.stage === 'offseason' && s.career.refused.includes(id)) return no(`${p.name} has decided to leave.`);
  if (own && s.career.wantsOut?.includes(id)) return no(`${p.name} wants to leave and will not discuss a new contract.`);
  if (cooling(s, id)) return no(`His agent will not talk for a while: ${t!.note}`);
  const open = t && t.stage !== 'closed' ? t : undefined;
  if (open && waiting(open)) return no('Wait for his answer.');
  if (from && !own && !(open?.kind === 'buy' && (open.stage === 'terms' || !!open.want))) return no(`Agree a fee with ${from.name} first.`);
  const bad = badTerms(p, terms) ?? checkMoney(s, id, open?.fee ?? 0, terms);
  if (bad) return no(bad);
  const kind: TalkKind = own ? 'renew' : from ? 'buy' : 'sign';
  add(s, { id, kind, stage: 'player', from: from?.id, fee: open?.fee, tries: open?.tries ?? 0, terms,
    rivals: own ? [] : open?.rivals ?? findRivals(s, p, dice(s, id)) }, `${p.name} is thinking it over.`, own ? 0 : 1);
  return yes(`Offer sent. ${p.name} will answer in a few days.`);
}

/** Asks to borrow a player, paying all or half of his wages. */
export function askLoan(s: Season, id: string, share: number): M.Reply {
  const p = M.findPlayer(s, id), from = M.clubOf(s, id);
  if (!p || !from || from.id === s.club) return no('You can only borrow players from other clubs.');
  if (isNBA(s)) return no('NBA clubs do not take players on loan.');
  if (s.stage !== 'regular' || !M.windowOpen(s)) return no('Loans can only be agreed while the window is open during the season.');
  if (p.age > D.LOAN_IN_AGE) return no(`${from.name} only lend players aged ${D.LOAN_IN_AGE} or younger.`);
  if (cooling(s, id) || talkFor(s, id)?.stage === 'club') return no(talkFor(s, id)!.note);
  const wage = s.economy.contracts[id].salary * share;
  if (M.payroll(s) + pledged(s, id).salary + wage > s.economy.salaryBudget) return no(`No room for his ${M.money(wage)} salary once your other offers are counted.`);
  add(s, { id, kind: 'loan', stage: 'club', from: from.id, share }, `${from.name} are considering a loan.`);
  return yes(`Loan request sent to ${from.name}.`);
}

/** Puts your player up for loan; a club may take him in a few days. */
export function offerOnLoan(s: Season, id: string): M.Reply {
  const p = M.findPlayer(s, id);
  if (!p || M.clubOf(s, id)?.id !== s.club) return no('Not your player.');
  if (isNBA(s)) return no('NBA clubs do not loan players out.');
  if (s.stage !== 'regular' || !M.windowOpen(s)) return no('Loans can only be agreed while the window is open during the season.');
  if (p.age > D.LOAN_OUT_AGE) return no(`Only players aged ${D.LOAN_OUT_AGE} or younger can be loaned out.`);
  add(s, { id, kind: 'loanOut', stage: 'club', from: s.club }, 'Clubs are looking at him.');
  return yes(`${p.name} is offered on loan. Expect news in a few days.`);
}

/** Proposes an NBA trade; the other side takes its time. */
export function proposeTrade(s: Season, club: string, give: string[], get: string[]): M.Reply {
  if (!isNBA(s)) return no('Only NBA clubs trade players.');
  if (!M.windowOpen(s)) return no(`The trade deadline passed after round ${M.DEADLINE}.`);
  if (!give.length || !get.length) return no('Pick players on both sides.');
  if (talkFor(s, get[0])?.stage === 'club') return no('Wait for their answer.');
  add(s, { id: get[0], kind: 'trade', stage: 'club', from: club, club, give, get }, `${clubName(s, club)} are considering your trade.`);
  return yes(`Trade proposed. ${clubName(s, club)} will answer in a few days.`);
}

/** Answers a club's offer for your player: sell, say no, or name your price. */
export function answerOffer(s: Season, id: string, answer: 'accept'|'reject'|number): M.Reply {
  const e = s.economy, offer = e.bids?.find(b => b.player === id), p = M.findPlayer(s, id);
  if (!offer || !p) return no('That offer is no longer there.');
  // Trades need no talking it over: the deal is on the table as it stands.
  if (offer.get || answer === 'reject') return D.answerBid(s, id, answer === 'accept');
  if (M.roster(s).length <= M.MIN_ROSTER) return no(`You need at least ${M.MIN_ROSTER} players.`);
  const fee = answer === 'accept' ? offer.fee : Math.round(answer);
  if (!Number.isFinite(fee) || fee <= 0) return no('Enter a price.');
  e.bids = e.bids!.filter(b => b !== offer);
  const buyer = clubName(s, offer.club);
  if (answer === 'accept') {
    add(s, { id, kind: 'sale', stage: 'player', from: s.club, club: offer.club, fee }, `You accepted. ${p.name} is talking to ${buyer}.`);
    return yes(`You accepted. ${p.name} now decides whether to join ${buyer}.`);
  }
  add(s, { id, kind: 'sale', stage: 'club', from: s.club, club: offer.club, fee, wantFee: offer.fee }, `${buyer} are considering your price.`);
  return yes(`You asked for ${M.money(fee)}. ${buyer} will answer in a few days.`);
}

export function withdraw(s: Season, id: string): M.Reply {
  const t = talkFor(s, id);
  if (!t || t.stage === 'closed') return no('There are no talks.');
  // Walking out of a haggle and straight back in is not on: they need a week.
  const p = M.findPlayer(s, id);
  if (p && t.stage === 'counter' && t.kind !== 'sale') remember(s, p, -1);
  if (t.tries && t.kind !== 'sale') { close(t, 'You walked away from the talks.', s); t.due = today(s) + 7 * DAY; }
  else s.talks = talks(s).filter(x => x !== t);
  return yes('You walked away from the talks.');
}

function close(t: Talk, note: string, s: Season, won = false) {
  Object.assign(t, { stage: 'closed', note, won, due: today(s) + (won ? 3 : COOLDOWN) * DAY });
}

/** He joins a rival. */
function lose(s: Season, t: Talk, r: Rival) {
  const p = M.findPlayer(s, t.id)!;
  if (r.club === NBA) leaveForNba(s, t.id, dice(s, t.id));
  else M.move(s, t.id, r.club, { salary: r.salary, years: r.years });
  close(t, `${p.name} chose ${clubName(s, r.club)}.`, s);
}

function sellerAnswer(s: Season, t: Talk, p: Player, rng: Rng) {
  const from = M.clubOf(s, p.id)!, want = price(s, p.id);
  const top = [...t.rivals].sort((a, b) => b.fee - a.fee)[0];
  if (from.players.length <= M.MIN_ROSTER) return close(t, `${from.name} cannot spare him.`, s);
  if (top && top.fee > t.fee! && top.fee >= want * 0.95) {
    // Sometimes they give you the chance to beat it, otherwise he is sold.
    if (t.tries < MAX_TRIES - 1 && rng.chance(0.75)) {
      t.tries++; t.stage = 'counter'; t.wantFee = round10(top.fee * 1.05);
      t.note = `${clubName(s, top.club)} have bid ${M.money(top.fee)}. ${from.name} want ${M.money(t.wantFee)} from you.`;
      return;
    }
    return lose(s, t, top);
  }
  if (t.fee! >= want * 0.97) {
    t.stage = 'terms'; t.note = `${from.name} accept ${M.money(t.fee!)}. Now agree terms with ${p.name}.`;
    return;
  }
  t.tries++;
  if (t.fee! < want * 0.6) return close(t, `${from.name} rejected your bid as far too low.`, s);
  if (t.tries >= MAX_TRIES) return close(t, `${from.name} have ended the talks.`, s);
  t.stage = 'counter'; t.wantFee = round10(want * (1 + rng.next() * 0.08));
  t.note = `${from.name} turned it down. They want ${M.money(t.wantFee)}.`;
}

/** How much a player likes an offer beyond the money in it. */
function pull(s: Season, p: Player, clubId: string) {
  // The lure of the best league in the world.
  if (clubId === NBA) return 1 + 0.15 * (p.hidden.ambition / 100);
  const c = s.world.clubs.find(x => x.id === clubId)!;
  return 1 + (c.strength - 73) * 0.012 * (0.5 + p.hidden.ambition / 100) + cityDraw(c) * 0.05;
}

function playerAnswer(s: Season, t: Talk, p: Player, rng: Rng) {
  const terms = t.terms!, rep = agent(p), offer = worth(terms);
  const upFront = rep.manner !== 'showman' ? 1 : (terms.signing ?? 0) >= terms.salary * 0.1 ? 0.95 : 1.04;
  const need = demand(s, p, terms.role, terms.years, !!terms.nba) * upFront, limit = MAX_TRIES + MANNERS[rep.manner].tries;
  const mine = offer / need;
  // Rival money is judged against what he would want from a club of that standing.
  const rivals = t.rivals.filter(r => M.clubOf(s, p.id)?.id !== r.club)
    .map(r => ({ r, score: r.salary / (M.value(p) * 1.02) * pull(s, p, r.club) / pull(s, p, s.club) })).sort((a, b) => b.score - a.score);
  const best = rivals[0];
  // The clubs may have agreed, but he still has to want to come.
  const why = t.kind === 'renew' ? undefined : unwilling(s, p, s.club);
  if (why && mine < PERSUADED) return close(t, `${p.name} turned you down: he ${why}. Only far more money would change his mind.`, s);
  if (mine >= 0.97 && (!best || mine * (1 + rng.next() * 0.1) >= best.score)) return complete(s, t, p);
  t.tries++;
  if (best && best.score > Math.max(mine, 0.97) && (t.tries >= limit || rng.chance(0.35))) return lose(s, t, best.r);
  if (mine < 0.7) { remember(s, p, -3); return close(t, `${p.name}'s agent, ${rep.name}, called the offer far too low and left.`, s); }
  if (t.tries >= limit) { remember(s, p, -1); return close(t, `${p.name} has ended the talks.`, s); }
  const ratio = Math.max(1, best ? best.score * 1.02 : 1);
  const years = t.tries > 1 || Math.abs(terms.years - wantedYears(p)) < 2 ? terms.years : wantedYears(p);
  const salary = round10(Math.max(0, demand(s, p, terms.role, years, !!terms.nba) * ratio / clauses(terms) - (terms.bonus ?? 0) * 0.6 - (terms.signing ?? 0) / years) / (1 + (terms.raise ?? 0) / 100 * (years - 1) * 0.45));
  t.want = { ...terms, years, salary }; t.stage = 'counter';
  t.note = best && best.score >= mine
    ? `${p.name} has a better offer from ${clubName(s, best.r.club)}. He wants ${M.money(salary)} for ${years} year${years > 1 ? 's' : ''}.`
    : `${p.name} wants ${M.money(salary)} a season for ${years} year${years > 1 ? 's' : ''}.`;
}

function complete(s: Season, t: Talk, p: Player) {
  const terms = t.terms!;
  const problem = checkMoney(s, p.id, t.fee ?? 0, terms);
  if (problem) return close(t, `${p.name} agreed, but the deal fell through. ${problem}`, s);
  const { signing, ...rest } = terms;
  M.sign(s, p.id, rest, t.fee ?? 0, signing ?? 0);
  remember(s, p, 2);
  close(t, t.kind === 'renew' ? `${p.name} signed a new ${terms.years}-year contract.` : `${p.name} has joined your club on a ${terms.years}-year contract.`, s, true);
}

function saleAnswer(s: Season, t: Talk, p: Player, rng: Rng) {
  const buyer = s.world.clubs.find(c => c.id === t.club)!;
  if (M.clubOf(s, p.id)?.id !== s.club || buyer.players.length >= M.MAX_ROSTER || M.roster(s).length <= M.MIN_ROSTER) return close(t, `The sale of ${p.name} is off.`, s);
  if (t.stage === 'club') {
    // wantFee holds their last offer; fee is your price.
    const limit = round10(t.wantFee! * (1.08 + rng.next() * 0.3));
    if (t.fee! <= limit) { t.stage = 'player'; t.note = `${buyer.name} agree ${M.money(t.fee!)}. ${p.name} is talking to them.`; t.due = answerIn(s, rng); return; }
    if (t.tries === 0 && t.fee! <= limit * 1.3) {
      (s.economy.bids ??= []).push({ player: p.id, club: buyer.id, fee: limit, until: s.round + 2 });
      s.talks = talks(s).filter(x => x !== t);
      s.economy.news.unshift(`${buyer.name} raised their offer for ${p.name} to ${M.money(limit)}`);
      return;
    }
    return close(t, `${buyer.name} would not pay ${M.money(t.fee!)} and pulled out.`, s);
  }
  const step = buyer.strength - s.world.clubs.find(c => c.id === s.club)!.strength;
  const keen = 0.75 + step * 0.03 + (60 - morale(s, p.id)) * 0.006 - (p.hidden.loyalty - 50) * 0.004;
  if (!rng.chance(Math.max(0.15, Math.min(0.97, keen)))) return close(t, `${p.name} turned down ${buyer.name} and stays.`, s);
  M.move(s, p.id, buyer.id, { salary: M.value(p), years: Math.min(maxYears(p), 3) });
  M.book(s, `Sale: ${p.name}`, t.fee!);
  close(t, `${p.name} was sold to ${buyer.name} for ${M.money(t.fee!)}.`, s, true);
}

function answer(s: Season, t: Talk) {
  const p = M.findPlayer(s, t.id);
  if (!p) { s.talks = talks(s).filter(x => x !== t); return; }
  const rng = dice(s, t.id + t.kind + t.tries);
  if ((M.clubOf(s, p.id)?.id ?? undefined) !== t.from) return close(t, `${p.name} is no longer available.`, s);
  if (t.kind !== 'renew' && !M.windowOpen(s)) return close(t, 'The transfer window closed before the deal was done.', s);
  if (t.kind === 'sale') return saleAnswer(s, t, p, rng);
  if (t.kind === 'trade') { const r = trade(s, t.club!, t.give!, t.get!); return close(t, r.text, s, r.ok); }
  if (t.kind === 'loan') {
    const r = D.loanIn(s, t.id, t.share);
    return close(t, r.text, s, r.ok);
  }
  if (t.kind === 'loanOut') { const r = D.loanOut(s, t.id); return close(t, r.text, s, r.ok); }
  if (t.stage === 'club') sellerAnswer(s, t, p, rng);
  else playerAnswer(s, t, p, rng);
}

/** Forgets talks about players who have retired or left the game. */
export function prune(s: Season) { if (s.talks) s.talks = s.talks.filter(t => M.findPlayer(s, t.id)); }

/** Delivers every answer that is due. Returns what was said, newest last. */
export function resolve(s: Season, now = today(s)): string[] {
  const said: string[] = [];
  for (const t of [...talks(s)]) {
    if (!waiting(t) || t.due > now || !talks(s).includes(t)) continue;
    answer(s, t);
    const current = talkFor(s, t.id);
    const note = current ? current.note : s.economy.news[0];
    if (note) { said.push(note); if (current) s.economy.news.unshift(note); }
  }
  s.talks = talks(s).filter(t => t.stage !== 'closed' || t.due > now);
  s.economy.news.length = Math.min(s.economy.news.length, 15);
  return said;
}

/** Before a new season everything still in the air is answered once, then dropped. */
export function endTalks(s: Season): string[] {
  const said: string[] = [];
  for (let i = 0; i < 3 && talks(s).some(waiting); i++) said.push(...resolve(s, Infinity));
  delete s.talks;
  return said;
}

