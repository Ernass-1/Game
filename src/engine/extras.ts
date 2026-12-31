// Short-term injury cover, club options and release clauses, and the pull of a city.
import type { Season } from './season.ts';
import type { Player, Club } from './types.ts';
import type { Rng } from './rng.ts';
import * as M from './market.ts';
import { today } from './clock.ts';
import { daysLeft } from './injuries.ts';

/** How long somebody must be out before a stand-in may be signed. */
export const COVER_DAYS = 30;
const round10 = (v: number) => Math.round(v / 10) * 10;

export const coverFor = (s: Season, injured: string) => M.roster(s).find(p => s.economy.contracts[p.id].temp === injured);
export const coverSalary = (p: Player) => round10(M.value(p) * 0.8);
export function needsCover(s: Season, id: string) {
  const i = s.career.injuries[id];
  return !!i && s.stage !== 'offseason' && M.clubOf(s, id)?.id === s.club && daysLeft(i.until, today(s)) >= COVER_DAYS && !coverFor(s, id);
}
/** The best free agents who could stand in: his position first. */
export function coverOptions(s: Season, injured: string): Player[] {
  const pos = M.findPlayer(s, injured)!.pos;
  return [...s.world.freeAgents].sort((a, b) => Number(b.pos === pos) - Number(a.pos === pos) || M.overall(b) - M.overall(a)).slice(0, 3);
}
/** Signs a free agent until the injured man is fit. It may be done after the transfer window, and in a full squad. */
export function signCover(s: Season, injured: string, id: string): M.Reply {
  const p = s.world.freeAgents.find(x => x.id === id);
  if (!needsCover(s, injured) || !p) return { ok: false, text: 'Cover can only be signed for a long injury.' };
  if (M.roster(s).length > M.MAX_ROSTER) return { ok: false, text: 'There is no room left in the squad.' };
  const salary = coverSalary(p), cost = round10(salary * Math.min(300, daysLeft(s.career.injuries[injured].until, today(s))) / 300);
  if (cost > s.economy.cash) return { ok: false, text: `Covering him costs about ${M.money(cost)} and you have ${M.money(s.economy.cash)}.` };
  M.move(s, id, s.club, { salary, years: 1, temp: injured });
  return { ok: true, text: `${p.name} has joined as cover until ${M.findPlayer(s, injured)!.name} is fit.` };
}
/** Sends stand-ins home: all of them, or those whose man has recovered. */
export function releaseCover(s: Season, injured?: string) {
  for (const p of [...M.roster(s)]) {
    const temp = s.economy.contracts[p.id].temp;
    if (!temp || (injured && temp !== injured)) continue;
    M.move(s, p.id, undefined);
    s.economy.news.unshift(`${p.name}'s short-term deal is over`);
  }
}

/** Takes up the extra season written into a contract that has just run out. */
export function useOption(s: Season, id: string): M.Reply {
  const c = s.economy.contracts[id];
  if (s.stage !== 'offseason' || M.clubOf(s, id)?.id !== s.club || !c.option || c.years > 0) return { ok: false, text: 'There is no option to use.' };
  c.years = 1; delete c.option;
  s.career.refused = s.career.refused.filter(x => x !== id);
  return { ok: true, text: `${M.findPlayer(s, id)!.name} stays for another season under the club's option.` };
}

/** Bigger clubs look through release clauses in the summer, and sometimes pay one. */
export function triggerClauses(s: Season, rng: Rng) {
  const mine = s.world.clubs.find(c => c.id === s.club)!;
  for (const p of [...M.roster(s)]) {
    const c = s.economy.contracts[p.id];
    if (!c.release || c.years <= 0 || M.overall(p) < 68 || M.roster(s).length <= M.MIN_ROSTER) continue;
    const times = c.release / c.salary;
    if (!rng.chance(times <= 3.5 ? 0.3 : times <= 5.5 ? 0.15 : 0.05)) continue;
    const buyers = s.world.clubs.filter(x => x.id !== s.club && !x.lower && x.strength > mine.strength && x.players.length < M.MAX_ROSTER);
    if (!buyers.length) continue;
    const buyer = buyers[rng.int(0, buyers.length - 1)], fee = c.release;
    M.move(s, p.id, buyer.id, { salary: round10(c.salary * 1.3), years: 3 });
    M.book(s, `Release clause: ${p.name}`, fee);
    s.career.report.push(`${buyer.name} paid ${p.name}'s ${M.money(fee)} release clause and he has left.`);
  }
}

const GREAT = ['Madrid','Barcelona','Milan','Paris','London','Istanbul','Athens','Rome','New York','Brooklyn','Los Angeles','Miami','Dubai','Tel Aviv','Monaco','Valencia','Berlin','Vienna','Venice','Málaga','Chicago','San Francisco','Boston'];
const GOOD = ['Piraeus','Kaunas','Vilnius','Klaipėda','Belgrade','Munich','Bologna','Lyon','Bilbao','Naples','Thessaloniki','Ljubljana','Zagreb','Split','Riga','Porto','Toronto','Dallas','Houston','Atlanta','Phoenix','Washington','Philadelphia','Denver','Frankfurt','Jerusalem','Izmir','Ankara','Rhodes','Mykonos','A Coruña','Santiago','Strasbourg'];
/** How much players like living there: 1 for a great city, 0.5 for a good one, 0 otherwise. */
export const cityDraw = (c: Pick<Club, 'city'>) => (GREAT.includes(c.city) ? 1 : GOOD.includes(c.city) ? 0.5 : 0);
