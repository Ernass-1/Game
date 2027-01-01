// The season calendar and the league leaders.
import { today, DAY } from '../../src/engine/days.ts';
import { primary } from '../../src/engine/domestic.ts';
import { fixtures } from '../../src/engine/calendar.ts';
import { esc, club, tag, current, seg, scroll, dayName, ltName, cupName } from './html.ts';
import { ui } from './state.ts';
import type { Season } from '../../src/engine/season.ts';
import type { Fixture } from '../../src/engine/calendar.ts';

export const monthOf = (t: number) => new Date(t).getUTCFullYear() * 12 + new Date(t).getUTCMonth();


export function compName(s: Season, f: Fixture) { return f.slot === 'el' ? (s.lt ? s.world.competition : 'League') : f.slot === 'lt' ? ltName() : f.slot === 'ec' ? 'EuroCup' : f.slot === 'cl' ? 'Champions League' : cupName(); }

export function games(s: Season) {
  const all = fixtures(s), next = all.find(f => f.game.hs === undefined);
  const first = all.length ? monthOf(all[0].date) : s.career.year * 12 + 8, end = all.length ? monthOf(all.at(-1)!.date) : first;
  const month = Math.max(first, Math.min(end, ui.calMonth ?? monthOf((next ?? all.at(-1))?.date ?? 0)));
  ui.calMonth = month;
  const year = Math.floor(month / 12), m = month % 12, start = Date.UTC(year, m, 1), length = new Date(Date.UTC(year, m + 1, 0)).getUTCDate();
  const blank = (new Date(start).getUTCDay() + 6) % 7; // weeks start on Monday
  const home = (f: Fixture) => f.game.home === s.club;
  const foe = (f: Fixture) => (home(f) ? f.game.away : f.game.home);
  const result = (f: Fixture) => { const g = f.game; if (g.hs === undefined) return ''; const won = home(f) === (g.hs > g.as!); return `<b class="${won ? 'won' : 'lost'}">${won ? 'W' : 'L'}</b> ${home(f) ? `${g.hs}-${g.as}` : `${g.as}-${g.hs}`}`; };
  let cells = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(d => `<span class="dow">${d}</span>`).join('') + '<span></span>'.repeat(blank);
  for (let d = 1; d <= length; d++) {
    const now = Date.UTC(Math.floor(month / 12), month % 12, d) === today(s) ? ' today' : '';
    const date = start + (d - 1) * DAY, f = all.find(x => x.date === date);
    cells += f ? `<div class="day game ${f.slot}${f === next ? ' next' : ''}${now}" title="${esc(`${compName(s, f)}: ${home(f) ? 'home to' : 'away at'} ${club(foe(f)).name}`)}"><small>${d}</small><strong>${home(f) ? 'vs' : '@'} ${esc(club(foe(f)).short)}</strong><span>${result(f).replace(/ (\d+-\d+)/, ' <em>$1</em>')}</span></div>`
      : `<div class="day${now}"><small>${d}</small></div>`;
  }
  const mine = all.filter(f => monthOf(f.date) === month);
  const list = mine.length ? scroll(mine.map(f => `<tr class="${f === next ? 'me' : ''}"><th>${dayName(f.date)} <small>${esc(compName(s, f))}</small><br>${home(f) ? 'vs' : '@'} ${tag(foe(f))}</th><td>${result(f) || (home(f) ? 'Home' : 'Away')}</td></tr>`).join('')) : '<p>No games this month.</p>';
  const names = { regular: '', playin: 'Play-in', playoffs: 'Playoffs', semis: 'Semifinal', final: 'Final', done: '', offseason: '' };
  const post = s.games.filter(g => g.stage !== 'regular');
  const views: [string, string][] = [['month', 'Month'], ['list', 'List'], ...(post.length ? [['post', 'Postseason'] as [string, string]] : [])];
  const view = current('cal', views.map(v => v[0]));
  const bar = `<div class="monthbar"><button class="ghost" data-month="-1" aria-label="Previous month"${month <= first ? ' disabled' : ''}>‹</button><h2>${dayName(start, { month: 'long', year: 'numeric' })}</h2><button class="ghost" data-month="1" aria-label="Next month"${month >= end ? ' disabled' : ''}>›</button></div>`;
  const legend = s.nation === 'nba' ? `<p class="legend"><span class="lt"></span>NBA</p>` : `<p class="legend"><span class="el"></span>${esc(s.lt ? s.world.competition : 'League')}${s.lt ? `<span class="lt"></span>${ltName()}<span class="cup"></span>${cupName()}` : ''}${s.ec ? '<span class="ec"></span>EuroCup' : ''}${s.cl ? '<span class="cl"></span>Champions League' : ''}</p>`;
  const body = view === 'month' ? `${bar}<div class="cal">${cells}</div>${legend}` : view === 'list' ? bar + list
    : scroll(post.map(g => `<tr><th>${names[g.stage]} ${g.series}: ${esc(club(g.home).short)} – ${esc(club(g.away).short)}</th><td>${g.hs === undefined ? '' : `${g.hs}-${g.as}`}</td></tr>`).join(''));
  return seg('cal', views) + body;
}

export function leaders(s: Season) {
  const stats = primary(s) === 'lt' ? s.lt!.stats : s.stats;
  const info = new Map([...s.world.clubs.flatMap(c => c.players.map(p => [p.id, { p, short: c.short, mine: c.id === s.club }] as const)), ...s.world.freeAgents.map(p => [p.id, { p, short: 'FA', mine: false }] as const)]);
  const minGames = Math.max(1, Math.floor(Math.max(0, ...Object.values(stats).map(t => t.g)) / 2));
  const list = (f: 'pts'|'reb'|'ast'|'stl'|'blk') => scroll(Object.entries(stats).filter(([id, t]) => t.g >= minGames && info.has(id))
    .sort((a, b) => b[1][f] / b[1].g - a[1][f] / a[1].g).slice(0, 10)
    .map(([id, t], i) => `<tr class="${info.get(id)!.mine ? 'me' : ''}"><th>${i + 1}. ${esc(info.get(id)!.p.name)} <small>${esc(info.get(id)!.short)}</small></th><td>${(t[f] / t.g).toFixed(1)}</td></tr>`).join(''));
  if (!Object.keys(stats).length) return `<p>Play a game to see leaders.</p>`;
  const opts: [string, string][] = [['pts','Points'],['reb','Rebounds'],['ast','Assists'],['stl','Steals'],['blk','Blocks']];
  return seg('lead', opts) + list(current('lead', opts.map(o => o[0])) as 'pts');
}
