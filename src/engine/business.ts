// The club as a business: ticket prices and crowds, sponsors, merchandise, forecasts and bank loans.
import type { Season } from './season.ts';
import * as M from './market.ts';
import { facility } from './facilities.ts';
import { primary, nation, home, ltStandings, NBA_ROUNDS } from './domestic.ts';
import { standings, ROUNDS } from './season.ts';
import { staffCost } from './staff.ts';

export type Sponsor = 'safe'|'results'|'ambition';
export interface Business {
  price: number; sponsor: Sponsor; /** Share of seats sold as season tickets. */ holders: number; seats: number;
  /** Recent home and away results, newest last. */ form: boolean[]; came?: number; loan?: number; payment?: number;
}
export const PRICES = ['Cheap', 'Normal', 'High', 'Premium'];
const PRICE_MONEY = [0.75, 1, 1.3, 1.6], PRICE_PULL = [0.14, 0, -0.14, -0.27];
export const SPONSORS: Record<Sponsor, { label: string; does: string }> = {
  safe: { label: 'Steady partner', does: 'The same payment every round' },
  results: { label: 'Performance deal', does: 'Less each round, plus a bonus for every win' },
  ambition: { label: 'Ambition deal', does: 'Less each round, plus a large bonus for meeting the board’s goal' },
};
/** What a normal crowd fills, the measure ticket money is paid against. */
const USUAL = 0.6;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export function business(s: Season): Business {
  return s.career.business ??= { price: 1, sponsor: 'safe', holders: 0.35, form: [], seats: s.world.clubs.find(c => c.id === s.club)!.nat === 'nba' ? 18500 : clamp(Math.round(12 * Math.sqrt(s.economy.salaryBudget / 500)) * 100, 1500, 15000) };
}
export const seats = (s: Season) => Math.round(business(s).seats * (1 + 0.1 * facility(s, 'arena')) / 100) * 100;
const winShare = (b: Business) => (b.form.length ? b.form.filter(Boolean).length / b.form.length : 0.5);

/** How full the arena will be against this opponent. */
export function fill(s: Season, foe?: string, knockout = false): number {
  const b = business(s), strength = (id: string) => s.world.clubs.find(c => c.id === id)!.strength;
  const pull = foe ? clamp((strength(foe) - strength(s.club)) * 0.006, -0.08, 0.12) : 0;
  const demand = USUAL + (s.economy.confidence - 60) / 250 + (winShare(b) - 0.5) * 0.2 + pull + PRICE_PULL[b.price] + (knockout ? 0.2 : 0);
  return clamp(Math.max(demand, b.holders), 0.1, 1);
}
/** Home advantage grows with the crowd: 1 is an ordinary night. */
export const crowdBoost = (s: Season, foe: string, knockout: boolean) => clamp(0.5 + fill(s, foe, knockout) * 0.8, 0.75, 1.3);
export const supporters = (s: Season) => {
  const v = (s.economy.confidence + winShare(business(s)) * 100) / 2;
  return v >= 70 ? 'Delighted' : v >= 50 ? 'Content' : v >= 35 ? 'Restless' : 'Angry';
};

const pace = (s: Season) => (primary(s) === 'lt' && nation(s) === 'nba' ? 36 / NBA_ROUNDS : 1);
const totalRounds = (s: Season) => (primary(s) === 'lt' ? home(s).rounds : ROUNDS);
const ticketMoney = (s: Season, full: number) => (1 + facility(s, 'arena') * 0.12) * pace(s) * s.economy.salaryBudget * 0.0132 * PRICE_MONEY[business(s).price] * (full / USUAL);
const star = (s: Season) => (M.roster(s).some(p => M.overall(p) >= 85) ? 1.4 : 1);
const merchandise = (s: Season) => pace(s) * s.economy.salaryBudget * 0.003 * (0.5 + winShare(business(s))) * star(s);
const television = (s: Season) => pace(s) * s.economy.salaryBudget * ((primary(s) === 'lt' ? 0.029 : 0.025) - 0.012);
const sponsorMoney = (s: Season, won: number) => {
  const size = pace(s) * s.economy.salaryBudget, deal = business(s).sponsor;
  return size * (deal === 'safe' ? 0.009 : deal === 'results' ? 0.006 + 0.006 * won : 0.007);
};
const ambitionBonus = (s: Season) => pace(s) * s.economy.salaryBudget * 0.004 * totalRounds(s);

/** Tickets for a home game in the main competition. */
export function gate(s: Season, foe: string, knockout: boolean) {
  const full = fill(s, foe, knockout);
  business(s).came = Math.round(seats(s) * full);
  M.book(s, 'Tickets', ticketMoney(s, full));
}
/** Keeps the run of results that supporters and shoppers judge by. */
export function result(s: Season, won: boolean) {
  const b = business(s);
  b.form.push(won); if (b.form.length > 8) b.form.shift();
}
/** Money that arrives, or leaves, once each round of the regular season. */
export function roundIncome(s: Season, won: boolean | undefined) {
  const b = business(s);
  M.book(s, 'TV money', television(s));
  M.book(s, 'Sponsor', sponsorMoney(s, Number(won ?? 0)));
  M.book(s, 'Merchandise', merchandise(s));
  if (b.loan) {
    const pay = Math.min(b.loan, b.payment!);
    M.book(s, 'Loan repayment', -pay);
    b.loan -= pay;
  }
}
export function seasonBonus(s: Season, met: boolean) {
  if (met && business(s).sponsor === 'ambition') M.book(s, 'Sponsor bonus', ambitionBonus(s));
}

/** Deals are signed before a season's first game. */
export const canSign = (s: Season) => s.stage === 'offseason' || (s.stage === 'regular' && s.round === 1 && (!s.lt || s.lt.round === 1));
export function sign(s: Season, deal: Sponsor): M.Reply {
  if (!canSign(s)) return { ok: false, text: 'The sponsor is signed for this season.' };
  business(s).sponsor = deal;
  return { ok: true, text: `${SPONSORS[deal].label} signed.` };
}
export function setPrice(s: Season, price: number): M.Reply {
  business(s).price = clamp(price, 0, PRICES.length - 1);
  return { ok: true, text: `Tickets are now ${PRICES[business(s).price].toLowerCase()} price.` };
}
/** Season tickets are sold each summer, on the strength of the year that ended. */
export function summer(s: Season) {
  const b = business(s);
  b.holders = clamp(Math.round((0.35 + (s.economy.confidence - 60) / 300 + (winShare(b) - 0.5) * 0.3 + PRICE_PULL[b.price] / 2) * 100) / 100, 0.1, 0.65);
  b.form = [];
}

/** Where the cash should stand after the regular season, if results stay as they are. */
export function forecast(s: Season) {
  const total = totalRounds(s), round = primary(s) === 'lt' ? s.lt!.round : s.round;
  const regular = primary(s) === 'lt' ? s.lt!.stage === 'regular' : s.stage === 'regular';
  const left = regular && s.stage !== 'offseason' ? total - round + 1 : 0, b = business(s), share = winShare(b);
  const table = primary(s) === 'lt' ? ltStandings(s) : standings(s);
  const onTarget = table.findIndex(r => r.id === s.club) + 1 <= s.economy.goal;
  const size = pace(s) * s.economy.salaryBudget;
  const income = ticketMoney(s, fill(s)) / 2 + television(s) + sponsorMoney(s, share) + merchandise(s) + size * 0.004 * share;
  const costs = (M.payroll(s) + staffCost(s)) / total + size * 0.0082;
  const end = s.economy.cash + left * (income - costs) - Math.min(b.loan ?? 0, left * (b.payment ?? 0)) + (left && onTarget && b.sponsor === 'ambition' ? ambitionBonus(s) : 0);
  return { left, income: Math.round(income), costs: Math.round(costs), end: Math.round(end) };
}

export const loanSize = (s: Season) => Math.round(s.economy.salaryBudget * 0.2 / 10) * 10;
/** One bank loan at a time, paid back over twenty rounds with a tenth on top. */
export function borrow(s: Season): M.Reply {
  const b = business(s);
  if (b.loan) return { ok: false, text: 'Pay off the loan you have first.' };
  const sum = loanSize(s);
  b.loan = Math.round(sum * 1.1); b.payment = Math.ceil(b.loan / 20);
  M.book(s, 'Bank loan', sum);
  return { ok: true, text: `The bank lends you ${M.money(sum)}.` };
}
