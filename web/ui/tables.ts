// Standings, group tables and knockout brackets.
import { conference } from '../../src/engine/nba.ts';
import { championsGroups, CL_NAMES } from '../../src/engine/champions.ts';
import { euroGroups } from '../../src/engine/eurocup.ts';
import { standings } from '../../src/engine/season.ts';
import { primary, ltStandings, cupAfter, home as country } from '../../src/engine/domestic.ts';
import { esc, club, tag, current, seg, scroll, head, ltName, cupName } from './html.ts';
import { season } from './state.ts';
import type { Season, Game } from '../../src/engine/season.ts';

export const table_ = (s: Season) => (primary(s) === 'lt' ? ltStandings(s) : standings(s));
export const inRegular = (s: Season) => (primary(s) === 'lt' ? s.lt!.stage === 'regular' : s.stage === 'regular');
export function standingsNear(s: Season, size: number) {
  const row = table_(s), pos = row.findIndex(r => r.id === s.club) + 1, from = Math.max(0, Math.min(pos - Math.ceil(size / 2), row.length - size));
  return `<h2>${primary(s) === 'lt' ? ltName() : s.lt ? esc(s.world.competition) : 'Standings'}</h2>` + scroll(head('<th>Club</th><td>W</td><td>L</td><td>+/-</td>') + row.slice(from, from + size).map((r, i) =>
    `<tr class="${r.id === s.club ? 'me' : ''}"><th>${from + i + 1}. ${tag(r.id)}</th><td>${r.w}</td><td>${r.l}</td><td>${r.pf - r.pa}</td></tr>`).join(''));
}

export const ROUND_NAMES: Record<string, string> = { playin: 'Play-in', playoffs: 'Quarterfinals', semis: 'Semifinals', final: 'Final', QF: 'Quarterfinals', SF: 'Semifinals', F: 'Final', R1: 'First round', R2: 'Second round' };
/** The knockout games of a competition, one column for each round. */
export function bracket(games: Game[], names: Record<string, string> = {}) {
  const columns = new Map<string, Map<string, Game[]>>();
  for (const g of games) {
    const round = g.series?.match(/^(R\d|QF|SF|F)/)?.[1] ?? g.stage;
    const ties = columns.get(round) ?? columns.set(round, new Map()).get(round)!, id = g.series ?? `${g.home}-${g.away}`;
    (ties.get(id) ?? ties.set(id, []).get(id)!).push(g);
  }
  if (!columns.size) return '';
  return `<div class="bracket">` + [...columns].map(([round, ties]) => `<div><h3>${names[round] ?? ROUND_NAMES[round] ?? round}</h3>` + [...ties.values()].map(list => {
    const [a, b] = [list[0].home, list[0].away], played = list.filter(g => g.hs !== undefined);
    const wins = (id: string) => played.filter(g => (g.hs! > g.as! ? g.home : g.away) === id).length;
    const row = (id: string) => `<div class="${id === s_club() ? 'me' : ''}"><span>${tag(id)}</span><b>${played.length ? wins(id) : ''}</b></div>`;
    const scores = played.map(g => (g.home === a ? `${g.hs}–${g.as}` : `${g.as}–${g.hs}`)).join(', ');
    return `<div class="tie">${row(a)}${row(b)}${scores ? `<small>${scores}</small>` : ''}</div>`;
  }).join('') + `</div>`).join('') + `</div>`;
}
export const s_club = () => season!.club;

export function euro(s: Season) {
  const groups = euroGroups(s), mine = (id: string) => (id === s.club ? 'me' : '');
  // Your group first.
  groups.sort((a, b) => Number(b.rows.some(r => r.id === s.club)) - Number(a.rows.some(r => r.id === s.club)));
  const ties = s.ec!.games.filter(g => g.stage !== 'regular');
  const knockout = ties.length ? '<h2>Knockout</h2>' + bracket(ties, { playoffs: 'Quarterfinals' }) : '';
  return knockout + groups.map(g => `<h2>EuroCup group ${g.name}</h2>` + scroll(head('<th>Club</th><td>W</td><td>L</td><td>+/-</td>') + g.rows.map((r, i) =>
    `<tr class="${i < 4 ? 'po' : ''} ${mine(r.id)}"><th>${i + 1}. ${tag(r.id)}</th><td>${r.w}</td><td>${r.l}</td><td>${r.pf - r.pa}</td></tr>`).join(''))).join('');
}

export function champions(s: Season) {
  const mine = (id: string) => (id === s.club ? 'me' : '');
  const groups = championsGroups(s).sort((a, b) => Number(b.rows.some(r => r.id === s.club)) - Number(a.rows.some(r => r.id === s.club)));
  const ties = s.cl!.games.filter(g => g.stage !== 'regular' && !/^R16/.test(g.series!));
  const knockout = ties.length ? '<h2>Knockout</h2>' + bracket(ties, CL_NAMES) : '';
  return knockout + groups.map(g => `<h2>Champions League ${g.title}</h2>` + scroll(head('<th>Club</th><td>W</td><td>L</td><td>+/-</td>') + g.rows.map((r, i) =>
    `<tr class="${i < g.through ? 'po' : ''} ${mine(r.id)}"><th>${i + 1}. ${tag(r.id)}</th><td>${r.w}</td><td>${r.l}</td><td>${r.pf - r.pa}</td></tr>`).join(''))).join('');
}

export function nbaTable(s: Season) {
  const mine = (id: string) => (id === s.club ? 'me' : '');
  const playoffs = s.lt!.games.filter(g => g.stage !== 'regular');
  const rounds = playoffs.length ? '<h2>Playoffs</h2>' + bracket(playoffs, { playoffs: 'First round', semis: 'Conference finals', final: 'NBA Finals' }) : '';
  // Your conference first.
  const own = s.world.clubs.find(c => c.id === s.club)!.conf!;
  return rounds + [own, own === 'E' ? 'W' as const : 'E' as const].map(c => `<h2>${c === 'E' ? 'Eastern' : 'Western'} Conference</h2><p>Places 1–6 go to the playoffs, 7–10 to the play-in.</p>` + scroll(head('<th>Club</th><td>W</td><td>L</td><td>+/-</td>') + conference(s, c).map((r, i) =>
    `<tr class="${i < 6 ? 'po' : i < 10 ? 'pi' : ''} ${mine(r.id)}"><th>${i + 1}. ${tag(r.id)}</th><td>${r.w}</td><td>${r.l}</td><td>${r.pf - r.pa}</td></tr>`).join(''))).join('');
}

export function table(s: Season) {
  const league = (title: string, note: string, rows: ReturnType<typeof standings>, po: number, pi: number) => `<h2>${esc(title)}</h2><p>${note}</p>` + scroll(head('<th>Club</th><td>W</td><td>L</td><td>+/-</td>') + rows.map((r, i) =>
    `<tr class="${i < po ? 'po' : i < pi ? 'pi' : ''}${r.id === s.club ? ' me' : ''}"><th>${i + 1}. ${tag(r.id)}</th><td>${r.w}</td><td>${r.l}</td><td>${r.pf - r.pa}</td></tr>`).join(''));
  const knockouts = s.games.filter(g => g.stage !== 'regular');
  const el = (knockouts.length ? '<h2>Playoffs</h2>' + bracket(knockouts, { semis: 'Final Four', final: 'Final' }) : '') + league(s.lt ? s.world.competition : 'Standings', 'Places 1–6 go to the playoffs, 7–10 to the play-in.', standings(s), 6, 10);
  if (!s.lt) return el;
  if (s.nation === 'nba') return nbaTable(s);
  const order: [string, string][] = primary(s) === 'lt' ? [['lt', country(s).label], ['el', 'Continental'], ['cup', 'Cup']] : [['el', 'Continental'], ['lt', country(s).label], ['cup', 'Cup']];
  if (s.cl) {
    if (s.world.clubs.find(c => c.id === s.club)!.cl) order.splice(1, 0, ['cl', 'Champions']);
    else order.push(['cl', 'Champions']);
  }
  if (s.ec) {
    // Your own competitions come first.
    if (s.world.clubs.find(c => c.id === s.club)!.ec) order.splice(1, 0, ['ec', 'EuroCup']);
    else order.push(['ec', 'EuroCup']);
  }
  const view = current('table', order.map(o => o[0]));
  const body = view === 'el' ? el : view === 'ec' ? euro(s) : view === 'cl' ? champions(s) : view === 'lt' ? (s.lt.games.some(g => g.stage !== 'regular') ? '<h2>Playoffs</h2>' + bracket(s.lt.games.filter(g => g.stage !== 'regular')) : '') + league(ltName(), 'Places 1–8 go to the playoffs.', ltStandings(s), 8, 8)
    : `<h2>${cupName()}</h2>` + bracket(s.cup!.games.filter(g => g.series !== 'Group')) + (s.cup!.games.length ? '' : `<p>The best eight after round ${cupAfter(s)} of the league play for the cup.</p>`) + scroll(s.cup!.games.map(g => `<tr class="${g.home === s.club || g.away === s.club ? 'me' : ''}"><th>${g.series!.replace(/(QF|SF)(\d)/, '$1 $2')}: ${esc(club(g.home).short)} – ${esc(club(g.away).short)}</th><td>${g.hs === undefined ? '' : `${g.hs}-${g.as}`}</td></tr>`).join(''));
  return seg('table', order) + body;
}
