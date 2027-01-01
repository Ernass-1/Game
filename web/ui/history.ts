// Past seasons, awards, records and the coach.
import * as K from '../../src/engine/coach.ts';
import { yourAwards } from '../../src/engine/records.ts';
import { hire } from '../../src/engine/staff.ts';
import { NATIONS } from '../../src/engine/domestic.ts';
import { esc, club, current, seg, scroll, head } from './html.ts';
import { team } from './squad.ts';
import { season } from './state.ts';
import type { Season } from '../../src/engine/season.ts';
import type { Player } from '../../src/engine/types.ts';

export function history(s: Season) {
  const k = s.career, view = current('past', ['seasons', 'awards', 'records', 'coach']);
  const top = seg('past', [['seasons', 'Seasons'], ['awards', 'Awards'], ['records', 'Records'], ['coach', 'Coach']]);
  if (view === 'coach') {
    const c = k.coach, wins = k.history.reduce((t, h) => t + h.wins, 0), losses = k.history.reduce((t, h) => t + h.losses, 0);
    const rows: [string, string][] = [
      ...(c ? [['Name', c.name], ['Age', String(c.age + k.year - 2026)], ['Nationality', nationalities().find(n => n[0] === c.nat)?.[1] ?? 'Other'], ['Played', K.BACKGROUNDS[c.background].label], ['Speciality', K.STYLES[c.style].label]] as [string, string][] : []),
      ['Reputation', `${k.reputation} of 99 · ${K.standing(k.reputation)}`], ['Seasons', String(k.history.length)], ['Record', `${wins}-${losses}`],
      ['League titles', String(k.history.filter(h => h.champion === h.club).length)],
    ];
    return top + scroll(rows.map(([t, v]) => `<tr><th>${t}</th><td style="white-space:normal">${esc(v)}</td></tr>`).join(''))
      + (c ? `<p>${K.STYLES[c.style].text}</p>` : '') + `<p>Reputation rises when you meet the board's goal and win trophies, and falls when you miss it or get sacked. It decides which clubs hire you and how much players ask for.</p>`;
  }
  if (view === 'awards') {
    const own = yourAwards(s);
    return top + (own.length ? `<h2>Your current players</h2>` + scroll(own.map(a => `<tr><th>${esc(a.name)}</th><td>${esc(a.award)}</td></tr>`).join('')) : '')
      + (k.history.length ? k.history.map(h => `<h2>${h.year}</h2>` + scroll([['MVP', h.mvp], ['Top scorer', h.scorer], ['Best defender', h.defender ?? '—'], ['Best young', h.young], ['Five', (h.five ?? []).join(', ') || '—']]
        .map(([t, v]) => `<tr><th>${t}</th><td style="white-space:normal">${esc(v)}</td></tr>`).join(''))).join('') : '<p>Awards are given at the end of each season.</p>');
  }
  if (view === 'records') {
    const r = k.records, marks: [string, keyof NonNullable<typeof r>][] = [['Most points', 'pts'], ['Most rebounds', 'reb'], ['Most assists', 'ast'], ['Biggest win', 'margin'], ['Longest winning run', 'streak']];
    const set = marks.flatMap(([title, key]) => { const m = r?.[key]; return typeof m === 'object' ? [`<tr><th>${title}<br><small>${esc(m.name)}, ${m.year}</small></th><td><b>${key === 'margin' ? '+' : ''}${m.value}</b></td></tr>`] : []; });
    return top + `<h2>Your team records</h2>` + (set.length ? scroll(set.join('')) : '<p>Play a game to set the first records.</p>')
      + `<h2>Club legends</h2>` + (Object.keys(k.totals).length ? scroll(head('<th>Player</th><td>Games</td><td>Points</td>') + Object.values(k.totals).sort((a, b) => b.pts - a.pts).slice(0, 10).map(t => `<tr><th>${esc(t.name)}</th><td>${t.games}</td><td>${t.pts}</td></tr>`).join('')) : '<p>No completed seasons yet.</p>')
      + `<h2>Hall of fame</h2>` + (k.hall.length ? scroll(k.hall.map(t => `<tr><th>${esc(t.name)}</th><td>${t.games} games</td><td>${t.pts} pts</td></tr>`).join('')) : '<p>Retired greats of your clubs appear here.</p>');
  }
  return top + `<div class="card">Coach reputation: <b>${k.reputation}</b> of 99</div>`
    + (k.history.length ? scroll(head('<th>Season</th><td>Record</td><td>Place</td><td>Champion</td>') + k.history.map(h => `<tr><th>${h.year} · ${esc(club(h.club).short)}</th><td>${h.wins}-${h.losses}</td><td>${h.place}</td><td>${h.champion ? esc(club(h.champion).short) : '—'}</td></tr>`).join('')) : '<p>Finish a season to build a history.</p>');
}

export const nationalities = (): [string, string][] => [...Object.entries(NATIONS).filter(([k]) => k !== 'int').map(([k, n]): [string, string] => [k, k === 'nba' ? 'United States' : n.label]), ['other', 'Other']];
