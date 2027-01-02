// A match as it is coached, and its box score.
import { grade, why } from '../../src/engine/grades.ts';
import { TONES, type Tone } from '../../src/engine/speech.ts';
import { animating } from '../court.ts';
import { isNBA } from '../../src/engine/cap.ts';
import { esc, club, dot, current, seg, scroll, head } from './html.ts';
import { PLANS } from './squad.ts';
import { season, ui } from './state.ts';
import type { Season } from '../../src/engine/season.ts';
import type { LiveView } from '../../src/engine/match.ts';
import type { TeamResult, Tactics } from '../../src/engine/types.ts';


export function box(t: TeamResult) {
  const rows = t.lines.filter(l => l.sec > 0).sort((a, b) => b.sec - a.sec).map(l =>
    `<tr><th>${esc(l.name)}</th><td>${Math.round(l.sec / 60)}</td><td><b>${l.pts}</b></td><td>${l.oreb + l.dreb}</td><td>${l.ast}</td><td>${l.m2}/${l.a2}</td><td>${l.m3}/${l.a3}</td><td>${l.ftm}/${l.fta}</td><td>${l.stl}</td><td>${l.blk}</td><td>${l.tov}</td><td>${l.pf}</td></tr>`).join('');
  return `<h3>${dot(club(t.clubId))}</h3>` + scroll(head(`<th>Player</th><td>MIN</td><td>PTS</td><td>REB</td><td>AST</td><td>2P</td><td>3P</td><td>FT</td><td>STL</td><td>BLK</td><td>TO</td><td>PF</td>`) + rows)
    + `<div class="card"><h3>Ratings</h3>${t.lines.filter(l => l.sec >= 300).map(l => [l, grade(l)] as const).sort((a, b) => b[1].mark - a[1].mark).map(([l, g]) => `<p><b>${g.mark.toFixed(1)}</b> ${esc(l.name)} <small>${esc(why(g))}</small></p>`).join('')}</div>`;
}

export const when = (p: number, c: number) => `${p <= 4 ? 'Q' + p : 'OT' + (p - 4)} ${Math.floor(c / 60)}:${String(c % 60).padStart(2, '0')}`;

export function liveScreen(s: Season, v: LiveView, side: 0|1) {
  const me = v.sides[side], opp = v.sides[1 - side as 0|1];
  const onCourt = new Set(me.players.filter(p => p.on).map(p => p.id)), chosen = ui.draft ?? onCourt;
  const option = (id: string, label: string, sel: string) => `<option value="${id}"${id === sel ? ' selected' : ''}>${esc(label)}</option>`;
  const team = (i: 0|1) => `<div class="row"><span>${dot(club(v.sides[i].clubId))}<br><small>Team fouls ${v.sides[i].fouls} · Timeouts ${v.sides[i].timeouts}</small></span><b class="final">${(animating() && ui.boardBefore ? ui.boardBefore : v).score[i]}</b></div>`;
  // While the court is still moving, the board shows the score from before the play.
  const shown = animating() && ui.boardBefore ? ui.boardBefore : v;
  let html = `<div class="card board"><small>${v.done && !animating() ? 'Final' : when(shown.period, shown.clock)}</small>${team(0)}${team(1)}</div>`;
  html += v.done ? `<button data-act="confirm">Continue</button>`
    : `<div class="controls"><button data-act="${ui.watching ? 'pause' : 'watch'}">${ui.watching ? '❚❚ Pause' : '▶ Watch'}</button><button class="ghost" data-go="play">Next play</button><button data-go="two">2 minutes</button><button data-go="quarter">End of quarter</button><button class="ghost" data-go="end">Assistant finishes</button></div>`;
  if (ui.liveNote) html += `<p class="warn" role="status">${esc(ui.liveNote)}</p>`;
  const feed = `<ul>${ui.coach!.match.events.slice(-12).reverse().map(e => `<li><span>${when(e.period, e.clock)}</span><span>${esc(e.text)}</span><b>${e.score[0]}-${e.score[1]}</b></li>`).join('')}</ul>`;
  const players = [...me.players].sort((a, b) => Number(b.on) - Number(a.on) || b.sec - a.sec);
  const subs = scroll(head(`<th>Player</th><td>On</td><td>Energy</td><td>Fouls</td><td>PTS</td><td>MIN</td>`) + players.map(p =>
    `<tr class="${p.pf >= (isNBA(season!) ? 6 : 5) ? 'out' : ''}"><th>${esc(p.name)} <small>${p.pos}</small></th><td><input type="checkbox" data-five="${p.id}" aria-label="On court ${esc(p.name)}"${chosen.has(p.id) && p.pf < 5 ? ' checked' : ''}${p.pf >= 5 || v.done ? ' disabled' : ''}></td><td class="${p.energy < 60 ? 'warn' : ''}">${p.energy}</td><td>${p.pf}</td><td>${p.pts}</td><td>${Math.round(p.sec / 60)}</td></tr>`).join(''))
    + `<button data-act="sub"${v.done ? ' disabled' : ''}>Make substitution (${chosen.size}/5)</button>`
    + (me.manual ? `<button class="ghost" data-act="assist">Let the assistant substitute</button>` : `<p><small>The assistant is handling substitutions.</small></p>`);
  const views: [string, string][] = v.done ? [['court', 'Court'], ['feed', 'Plays'], ['subs', 'Players']] : [['court', 'Court'], ['feed', 'Plays'], ['subs', 'Subs'], ['timeout', `Timeout ${me.timeouts}`], ['tactics', 'Tactics'], ['match', 'Matchups']];
  const view = current('live', views.map(x => x[0]));
  html += seg('live', views);
  // The dressing room: before tip-off and at half-time.
  const room = !v.done && !animating() && (v.period === 1 || v.period === 3) && ui.coach!.match.atBreak(side);
  if (room) html += `<div class="card"><small>${v.period === 1 ? 'Before tip-off' : 'Half-time'}: a word to the team</small>${(Object.keys(TONES) as Tone[]).map(k => `<button class="ghost" data-speech="${k}">${TONES[k]}</button>`).join('')}</div>`;
  if (view === 'court') return html + `<div id="court-slot"></div>` + seg('speed', [['1', 'Normal'], ['2', 'Fast'], ['4', 'Very fast']]);
  if (view === 'feed') return html + (ui.coach!.match.events.length ? feed : '<p>Press Next play to tip off.</p>');
  if (view === 'subs') return html + subs;
  const t = me.tactics;
  const pick = (key: keyof Tactics, label: string, opts: string[]) => `<label>${label}<select data-live="${key}">${opts.map(o => option(o, o[0].toUpperCase() + o.slice(1), t[key] ?? '')).join('')}</select></label>`;
  if (view === 'timeout') return html + `<p>Rests your five and breaks their momentum. Choose what to say.</p>`
    + ([['encourage', 'Encourage: safe, small lift'], ['demand', 'Demand more: for when you trail'], ['calm', 'Stay calm: for a close game']] as const).map(([k, l]) => `<button class="ghost" data-talk="${k}">${l}</button>`).join('');
  if (view === 'tactics') return html + pick('pace', 'Pace', ['slow','normal','fast']) + pick('focus', 'Offense', ['inside','balanced','outside']) + pick('defense', 'Defense', ['man','zone','switch'])
    + (['play', 'glass', 'coverage', 'press', 'aggression'] as const).map(k => `<label>${PLANS[k]![0]}<select data-live="${k}">${PLANS[k]![1].map(([v, l]) => option(v, l, t[k] ?? PLANS[k]![1][0][0])).join('')}</select></label>`).join('')
    + `<label>Go-to player in a close finish<select data-live="goto">${option('', 'Nobody in particular', me.goTo)}${me.players.map(p => option(p.id, p.name, me.goTo)).join('')}</select></label>
      <label class="check"><input type="checkbox" data-live="fouling"${me.fouling ? ' checked' : ''}> Foul late when trailing</label>`;
  const theirs = opp.players.filter(p => p.on || me.matchups[p.id] || me.double === p.id);
  return html + theirs.map(o => `<label>${esc(o.name)} <small>${o.pos}, ${o.pts} pts</small><select data-guard="${o.id}">${option('', 'Default defender', me.matchups[o.id] ?? '')}${me.players.filter(p => p.on || me.matchups[o.id] === p.id).map(p => option(p.id, p.name, me.matchups[o.id] ?? '')).join('')}</select></label>`).join('')
    + `<label>Double team<select data-live="double">${option('', 'Nobody', me.double)}${opp.players.map(p => option(p.id, `${p.name} (${p.pts} pts)`, me.double)).join('')}</select></label>`;
}
