// Player-for-player trades between NBA clubs, proposed by you.
import type { Season } from './season.ts';
import type { Club, Player } from './types.ts';
import type { Rng } from './rng.ts';
import * as M from './market.ts';
import { isNBA, salaryCap } from './cap.ts';

export const MAX_PLAYERS = 3;

/** How much a club thinks of a player in a trade: stars count for far more than several squad players. */
export function worth(s: Season, p: Player): number {
  const young = p.age < 26 ? 1 + Math.max(0, p.hidden.potential - M.overall(p)) * (26 - p.age) / 250 : 1;
  const c = s.economy.contracts[p.id];
  const bargain = Math.min(1.15, Math.max(0.85, (M.value(p) / c.salary) ** 0.3));
  return M.value(p) ** 1.3 * young * bargain;
}
/** Extra players in a package count for less each time. */
const bundle = (s: Season, list: Player[]) => list.map(p => worth(s, p)).sort((a, b) => b - a).reduce((t, w, i) => t + w * [1, 0.7, 0.45][i], 0);

export const tradable = (s: Season, p: Player) => { const c = s.economy.contracts[p.id]; return !!c && !c.loan && c.years > 0; };

/** Why the salaries or squad sizes do not allow it for one club, or '' when they do. */
function blocked(s: Season, clubId: string, out: Player[], into: Player[]): string {
  const size = M.roster(s, clubId).length - out.length + into.length;
  if (size < M.MIN_ROSTER) return `would be left with fewer than ${M.MIN_ROSTER} players`;
  if (size > M.MAX_ROSTER) return `would have more than ${M.MAX_ROSTER} players`;
  const pay = (l: Player[]) => l.reduce((t, p) => t + s.economy.contracts[p.id].salary, 0);
  const sent = pay(out), got = pay(into), after = M.payroll(s, clubId) - sent + got;
  const most = Math.round(sent * 1.25 + salaryCap(s) * 0.005);
  if (after > salaryCap(s) && got > most) return `is over the cap and can take in at most ${M.money(most)} in salary`;
  return '';
}

export function trade(s: Season, clubId: string, give: string[], get: string[]): M.Reply {
  const no = (text: string): M.Reply => ({ ok: false, text });
  if (!isNBA(s)) return no('Only NBA clubs trade players.');
  if (!M.windowOpen(s)) return no(`The trade deadline passed after round ${M.DEADLINE}.`);
  const club = s.world.clubs.find(c => c.id === clubId && c.nat === 'nba' && c.id !== s.club);
  if (!club) return no('Choose an NBA club.');
  if (!give.length || !get.length) return no('Choose at least one player from each side.');
  if (give.length > MAX_PLAYERS || get.length > MAX_PLAYERS) return no(`At most ${MAX_PLAYERS} players a side.`);
  const out = M.roster(s).filter(p => give.includes(p.id) && tradable(s, p));
  const into = club.players.filter(p => get.includes(p.id) && tradable(s, p));
  if (out.length !== give.length || into.length !== get.length) return no('One of these players cannot be traded.');
  const mine = blocked(s, s.club, out, into);
  if (mine) return no(`Your club ${mine}.`);
  const theirs = blocked(s, club.id, into, out);
  if (theirs) return no(`${club.name} ${theirs}.`);
  const pay = (l: Player[]) => l.reduce((t, p) => t + s.economy.contracts[p.id].salary, 0);
  const limit = s.economy.salaryBudget;
  if (pay(into) > pay(out) && M.payroll(s) - pay(out) + pay(into) > limit) return no(`The owner will not let salaries go over ${M.money(limit)}.`);
  // A club wants a little more than it gives up, and a lot more for its best player.
  const best = [...club.players].sort((a, b) => M.overall(b) - M.overall(a))[0];
  const need = bundle(s, into) * (into.includes(best) ? 1.3 : 1.08), offer = bundle(s, out);
  if (offer < need) return no(offer > need * 0.85 ? `${club.name} are close to saying yes, but want a bit more.` : `${club.name} say no: this is well short of what they want.`);
  return swap(s, club, out, into);
}

function swap(s: Season, club: Club, out: Player[], into: Player[]): M.Reply {
  const deals = new Map([...out, ...into].map(p => [p.id, s.economy.contracts[p.id]]));
  for (const p of out) M.move(s, p.id, club.id, deals.get(p.id));
  for (const p of into) M.move(s, p.id, s.club, deals.get(p.id));
  M.fixLineup(s);
  s.economy.bids = (s.economy.bids ?? []).filter(b => !deals.has(b.player));
  const names = (l: Player[]) => l.map(p => p.name).join(', ');
  const text = `Trade with ${club.name}: ${names(into)} in, ${names(out)} out.`;
  s.economy.news.unshift(text);
  return { ok: true, text };
}

/** Another club asks for one of your better players and offers one or two of its own, at a price it finds fair. */
export function tradeOffer(s: Season, rng: Rng, taken: string[]): { player: string; club: string; get: string[] } | undefined {
  const by = (l: Player[]) => [...l].sort((a, b) => M.overall(b) - M.overall(a));
  const wanted = by(M.roster(s)).filter(p => tradable(s, p) && !taken.includes(p.id)).slice(0, 8);
  const clubs = s.world.clubs.filter(c => c.nat === 'nba' && c.id !== s.club);
  for (let attempt = 0; attempt < 30 && wanted.length; attempt++) {
    const p = rng.pick(wanted), club = rng.pick(clubs), theirs = by(club.players);
    if (M.overall(p) <= M.overall(theirs[5] ?? p)) continue;
    const spare = theirs.slice(1).filter(x => tradable(s, x)), price = worth(s, p);
    const packages = [...spare.map(x => [x]), ...spare.flatMap((x, i) => spare.slice(i + 1).map(y => [x, y]))].filter(list => {
      const v = bundle(s, list);
      return v >= price * 0.85 && v <= price * 1.08 && !blocked(s, s.club, [p], list) && !blocked(s, club.id, list, [p]);
    });
    if (packages.length) return { player: p.id, club: club.id, get: rng.pick(packages).map(x => x.id) };
  }
}

/** Takes up a club's offer, if it still works for both sides. */
export function acceptOffer(s: Season, clubId: string, give: string, get: string[]): M.Reply {
  const club = s.world.clubs.find(c => c.id === clubId)!;
  const out = M.roster(s).filter(p => p.id === give && tradable(s, p)), into = club.players.filter(p => get.includes(p.id) && tradable(s, p));
  if (!M.windowOpen(s) || !out.length || into.length !== get.length) return { ok: false, text: 'That offer is no longer there.' };
  const mine = blocked(s, s.club, out, into), theirs = blocked(s, club.id, into, out);
  if (mine || theirs) return { ok: false, text: mine ? `Your club ${mine}.` : `${club.name} ${theirs}.` };
  const pay = (l: Player[]) => l.reduce((t, p) => t + s.economy.contracts[p.id].salary, 0);
  if (pay(into) > pay(out) && M.payroll(s) - pay(out) + pay(into) > s.economy.salaryBudget) return { ok: false, text: `The board refuses: the trade would take salaries over the ${M.money(s.economy.salaryBudget)} budget.` };
  return swap(s, club, out, into);
}
