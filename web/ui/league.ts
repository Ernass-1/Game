// Looking around the league: another club's squad, the inbox and how each competition works.
import * as M from '../../src/engine/market.ts';
import * as T from '../../src/engine/talks.ts';
import { roster } from '../../src/engine/market.ts';
import { home as country, cupAfter } from '../../src/engine/domestic.ts';
import { ROUNDS } from '../../src/engine/season.ts';
import { esc, club, chip, pname, scroll, head, ltName, cupName } from './html.ts';
import type { Season } from '../../src/engine/season.ts';

export function squadPage(s: Season, id: string) {
  const c = club(id), list = [...roster(s, id)].sort((a, b) => M.overall(b) - M.overall(a));
  return `<button class="ghost" data-act="back">← Back</button><h2>${esc(c.name)}</h2><p>${list.length} players. Tap a name for his page.</p>`
    + scroll(head('<th>Player</th><td>Age</td><td>OVR</td><td>Value</td>') + list.map(p =>
      `<tr><th>${pname(p)}</th><td>${p.age}</td><td>${chip(M.known(s, p, 'overall'))}</td><td>${M.money(M.value(p))}</td></tr>`).join(''));
}

export function inbox(s: Season) {
  const e = s.economy, waiting: string[] = [];
  const add = (n: number, one: string, many: string, go: string) => { if (n) waiting.push(`<button class="ghost" ${go}>${n} ${n === 1 ? one : many}</button>`); };
  add((e.bids ?? []).length, 'offer for your players', 'offers for your players', 'data-deals="1"');
  add(T.talks(s).filter(x => x.stage !== 'closed').length, 'open negotiation', 'open negotiations', 'data-deals="1"');
  add(s.career.offers.length, 'job offer', 'job offers', 'data-tab="home"');
  return (waiting.length ? `<h2>Waiting for you</h2>${waiting.join('')}` : '')
    + `<h2>News</h2>` + (e.news.length ? scroll(e.news.map(n => `<tr><th>${esc(n)}</th></tr>`).join('')) : '<p>Nothing yet.</p>');
}

/** How the competitions you are in are decided, in plain words. */
export function rules(s: Season) {
  const out: [string, string][] = [], nation = s.nation;
  if (nation === 'nba') out.push(['NBA', `${country(s).rounds} games. In each conference places 1–6 go to the playoffs and places 7–10 meet in a play-in for the last two spots. Every playoff series is best of seven.`]);
  else {
    out.push([s.world.competition, `${ROUNDS} rounds. Places 1–6 go to the playoffs and places 7–10 meet in a play-in. Quarterfinals are best of five, then a Final Four of single games.`]);
    if (s.lt) out.push([ltName(), `${country(s).rounds} rounds. The top eight make the playoffs: quarterfinals are best of three, semifinals and final best of five.`]);
  }
  if (s.cup && nation !== 'nba') out.push([cupName(), nation && nation !== 'lt'
    ? `The top eight after round ${cupAfter(s)} of the league play single knockout games.`
    : 'The weakest league clubs play a qualifying group with lower division sides. Quarterfinals are two legs on total points, then a Final Four.']);
  if (s.ec) out.push(['EuroCup', 'Groups first; the best four of each group go through. Every knockout tie is best of three.']);
  if (s.cl) out.push(['Champions League', 'Groups of four. Winners go straight to a second group stage, second and third meet in a best-of-three play-in. The top two of each new group play best-of-three quarterfinals, then a Final Four.']);
  out.push(['Transfers and squads', `The window is open all summer and until round ${M.DEADLINE}. A squad holds ${M.MIN_ROSTER} to ${M.MAX_ROSTER} players.`]);
  if (nation === 'nba') out.push(['Salary cap', 'A soft cap. Over it you can still sign with the minimum salary or, once a season, the mid-level exception. Payroll above the tax line costs half as much again.']);
  return `<details data-panel="rules"><summary>How this works</summary>` + out.map(([t, text]) => `<h3>${esc(t)}</h3><p>${text}</p>`).join('') + `</details>`;
}
