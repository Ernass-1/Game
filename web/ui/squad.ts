// The squad screen: line-up, tactics, roles, ratings and the youth academy.
import { ORDERS, type Order } from '../../src/engine/orders.ts';
import { fits, demands } from '../../src/engine/fit.ts';
import { settlingLeft } from '../../src/engine/settling.ts';
import { listed, wantsOut } from '../../src/engine/morale.ts';
import { chemistry, chemistryWord, pairs } from '../../src/engine/chemistry.ts';
import { trait, TRAITS } from '../../src/engine/traits.ts';
import * as Sys from '../../src/engine/system.ts';
import * as D from '../../src/engine/deals.ts';
import * as A from '../../src/engine/academy.ts';
import * as M from '../../src/engine/market.ts';
import * as C from '../../src/engine/career.ts';
import { defaultLineup, gameMinutes } from '../../src/engine/match.ts';
import { isNBA } from '../../src/engine/cap.ts';
import { morale } from '../../src/engine/morale.ts';
import { pending } from '../../src/engine/season.ts';
import { allStats } from '../../src/engine/domestic.ts';
import { ROLES, roleFit, preferredRole } from '../../src/engine/roles.ts';
import { ATTRIBUTES } from '../../src/engine/types.ts';
import { esc, tag, overall, words, chip, moodChip, current, seg, pname, focusSelect, scroll, head, GROUPS } from './html.ts';
import { season } from './state.ts';
import type { Season } from '../../src/engine/season.ts';
import type { Role } from '../../src/engine/roles.ts';
import type { Player, Tactics } from '../../src/engine/types.ts';

export const select = (key: keyof Tactics, label: string, opts: [string, string][]) =>
  `<label>${label}<select data-tactic="${key}">${opts.map(([v, t]) => `<option value="${v}"${season!.tactics[key] === v ? ' selected' : ''}>${t}</option>`).join('')}</select></label>`;
/** The game plan choices; the first of each list is what you get if you change nothing. */
export const PLANS: Partial<Record<keyof Tactics, [string, [string, string][]]>> = {
  play: ['Main play', [['motion','Motion'],['pnr','Pick and roll'],['iso','Isolation'],['post','Post up'],['offball','Off-ball screens'],['horns','Horns'],['fiveout','Five out'],['spain','Spain pick and roll']]],
  glass: ['After a shot', [['normal','Balanced'],['crash','Crash the glass'],['back','Get back']]],
  coverage: ['Pick and roll defense', [['normal','Normal'],['drop','Drop'],['hedge','Hedge'],['trap','Trap'],['ice','Ice']]],
  help: ['Help defense', [['normal','Normal'],['stay','Stay home'],['collapse','Help hard']]],
  press: ['Press', [['off','Off'],['on','Full court']]],
  aggression: ['Aggressiveness', [['normal','Normal'],['hard','Physical'],['careful','Avoid fouls']]],
};
export const plan = (key: keyof Tactics) => select(key, PLANS[key]![0], PLANS[key]![1]);
/** How well the team knows what it is being asked to play. */
/** Who the chosen plan helps and who it hurts. */
function fitView(s: Season, players: Player[]) {
  const value = fits(players, s.tactics), list = (sign: number) => players.map((p, i) => [p, value[i]] as const).filter(x => x[1] * sign > 0)
    .sort((a, b) => (b[1] - a[1]) * sign).slice(0, 5).map(([p, v]) => `${esc(p.name)} ${v > 0 ? '+' : ''}${v}`).join(', ') || 'nobody much';
  return `<div class="card"><h2>Who fits this plan</h2>` + (demands(s.tactics).length
    ? `<p><b>Suits:</b> ${list(1)}</p><p><b>Struggle:</b> ${list(-1)}</p><small>Added to their ratings in a match. A lesser player who suits the plan can outplay a better one who does not.</small>`
    : `<p>With the plain choices everyone plays to his rating. Pick a style below and some will gain and others lose.</p>`) + `</div>`;
}

export function familiarity(s: Season) {
  const knows = s.system ?? {}, tac = s.tactics;
  const fresh = [...Sys.OFFENSE, ...Sys.DEFENSE].filter(c => Sys.known(knows, c, tac[c]) < 100)
    .map(c => `${[...(PLANS[c]?.[1] ?? [])].find(o => o[0] === tac[c])?.[1] ?? words(tac[c] ?? Sys.PLAIN[c])}${c === 'pace' ? ' pace' : c === 'defense' ? ' defense' : ''} ${Sys.known(knows, c, tac[c])}%`);
  return `<p><b>Team knows it:</b> offense ${Sys.learned(knows, tac, Sys.OFFENSE)}%, defense ${Sys.learned(knows, tac, Sys.DEFENSE)}%</p>`
    + `<p><small>${fresh.length ? `Still learning: ${esc(fresh.join(', '))}. ` : ''}Each game with a choice teaches it; until then it costs you.</small></p>`;
}

/** Who to stop and who finishes, set ahead of the next game. */
export function planView(s: Season) {
  const g = myGame(s), plan = s.plan ?? {};
  const mine = C.matchSquad(s, s.world.clubs.find(c => c.id === s.club)!).club.players;
  const item = (value: string, label: string, chosen: string) => `<option value="${value}"${value === chosen ? ' selected' : ''}>${esc(label)}</option>`;
  let html = `<div class="card"><h2>Next game${g ? `: ${esc(s.world.clubs.find(c => c.id === (g.home === s.club ? g.away : g.home))!.name)}` : ''}</h2>`
    + `<label>Go-to player in a close finish<select data-plan="goTo">${item('', 'Nobody in particular', plan.goTo ?? '')}${mine.map(p => item(p.id, p.name, plan.goTo ?? '')).join('')}</select></label>`
    + `<label class="check"><input type="checkbox" data-plan="fouling"${plan.fouling ?? true ? ' checked' : ''}> Foul late when trailing</label>`;
  if (!g) return html + '</div>';
  const squad = C.matchSquad(s, s.world.clubs.find(c => c.id === (g.home === s.club ? g.away : g.home))!);
  const current = plan.opponent === squad.club.id ? plan : {};
  const five = (squad.lineup ?? defaultLineup(squad.club)).starters.map(id => squad.club.players.find(p => p.id === id)!).filter(p => !!p);
  html += `<label>Double-team<select data-plan="double">${item('', 'Nobody', current.double ?? '')}${five.map(p => item(p.id, `${p.name} (${overall(p)})`, current.double ?? '')).join('')}</select></label>`;
  return html + `<details data-panel="matchups"><summary>Matchups</summary>` + five.map(p => `<label>${esc(p.name)} · ${p.pos} · ${overall(p)}<select data-preguard="${p.id}">${item('', 'Same position', current.matchups?.[p.id] ?? '')}${mine.map(m => item(m.id, `${m.name} (${m.pos})`, current.matchups?.[p.id] ?? '')).join('')}</select></label>`).join('') + `</details></div>`;
}

export const myGame = (s: Season) => pending(s).find(g => g.home === s.club || g.away === s.club);
export function playerStats(s: Season, p: Player) {
  const now = allStats(s)[p.id], per = (v: number, g: number) => (v / g).toFixed(1);
  const row = (label: string, g: number, pts: number, reb: number, ast: number) => `<tr><th>${label}</th><td>${g}</td><td>${per(pts, g)}</td><td>${per(reb, g)}</td><td>${per(ast, g)}</td></tr>`;
  const past = [...(s.career.seasons?.[p.id] ?? [])].reverse(), awards = s.career.awards?.[p.id] ?? [];
  // In the offseason this year's numbers are already part of the career.
  const rows = (now?.g && s.stage !== 'offseason' ? row('This season', now.g, now.pts, now.reb, now.ast) : '') + past.map(x => row(`${x.year} · ${esc(x.club)}`, x.g, x.pts, x.reb, x.ast)).join('');
  return (rows ? scroll(head('<th>Season</th><td>G</td><td>PTS</td><td>REB</td><td>AST</td>') + rows) : '<p>No games played yet.</p>')
    + (awards.length ? `<h2>Awards</h2>` + scroll([...awards].reverse().map(a => `<tr><th>${esc(a)}</th></tr>`).join('')) : '');
}

export function youthView(s: Season, flash: string) {
  const list = [...A.academy(s)].sort((a, b) => overall(b) - overall(a)), at = s.career.academyLevel ?? 0;
  return (flash ? `<p class="card" role="status">${esc(flash)}</p>` : '')
    + `<div class="card"><label>Academy investment<select id="academy">${A.LEVELS.map((l, i) => `<option value="${i}"${i === at ? ' selected' : ''}>${l.name}: ${l.intake} new players a summer, ${l.cost ? `${M.money(Math.round(s.economy.salaryBudget * l.cost / 10) * 10)} a season` : 'free'}</option>`).join('')}</select></label>`
    + `<p><small>More money and a better youth coach bring more promising players. At ${A.LAST_AGE} a player must be promoted or he leaves when the season starts.</small></p></div>`
    + (list.length ? list.map(p => `<div class="card"><div class="row"><b>${esc(p.name)} <small>${p.pos}, age ${p.age}</small></b>${chip(overall(p))}</div>`
      + `<div class="row"><small>Potential <span class="warn">${'★'.repeat(A.stars(p))}</span>${'☆'.repeat(5 - A.stars(p))}</small>${p.age >= A.LAST_AGE ? '<small class="warn">Last chance</small>' : ''}</div>`
      + `${trait(p) ? `<p><small><b>${TRAITS[trait(p)!].label}.</b> ${TRAITS[trait(p)!].hint}</small></p>` : ''}<details><summary>Ratings</summary><div class="groups">${Object.entries(GROUPS).map(([title, group]) => `<div class="card"><h3>${title}</h3>${group.map(a => `<div class="rating"><span>${words(a)}</span>${chip(p.ratings[a])}</div>`).join('')}</div>`).join('')}</div></details>`
      + `<div class="pair"><button data-promote="${p.id}">Promote · ${M.money(A.promotionSalary(p))}</button><button class="ghost" data-drop="${p.id}">Let him go</button></div></div>`).join('') : '<p>The academy is empty until next summer.</p>');
}

export function team(s: Season, flash: string) {
  const c = s.world.clubs.find(x => x.id === s.club)!, total = Object.values(s.lineup.minutes).reduce((a, b) => a + b, 0);
  const players = [...c.players].sort((a, b) => Number(s.lineup.starters.includes(b.id)) - Number(s.lineup.starters.includes(a.id)) || overall(b) - overall(a));
  const away = D.loanedOut(s), youthTeam = !isNBA(s), view = current('team', ['squad', 'tactics', 'roles', 'ratings', ...(youthTeam ? ['academy'] : [])]);
  const top = seg('team', [['squad', 'Squad'], ['tactics', 'Tactics'], ['roles', 'Roles'], ['ratings', 'Ratings'], ...(youthTeam ? [['academy', 'Youth'] as [string, string]] : [])]);
  if (view === 'academy') return top + youthView(s, flash);
  if (view === 'tactics') return top + planView(s) + fitView(s, players) + `<div class="card"><h2>Game plan</h2><div class="grid" style="grid-template-columns:repeat(2,minmax(0,1fr));align-items:end">`
    + select('pace', 'Pace', [['slow','Slow'],['normal','Normal'],['fast','Fast']])
    + select('focus', 'Offense', [['inside','Attack inside'],['balanced','Balanced'],['outside','Shoot outside']])
    + select('defense', 'Defense', [['man','Man'],['zone','Zone'],['switch','Switch all']])
    + (['play', 'glass', 'coverage', 'help', 'press', 'aggression'] as const).map(plan).join('')
    + `</div>${familiarity(s)}<p><small>A main play works if you have the players for it. Ice pushes the ball handler into the mid-range. Helping hard protects the rim and leaves shooters open. Drop protects the rim, hedge takes away threes, trap and press force turnovers but give up easy shots, and the press tires your players.</small></p></div><div class="card"><h2>Training</h2><label>Team focus${focusSelect('training', s.career.training)}</label><label>Intensity<select id="intensity">${Object.entries(C.INTENSITY).map(([k, v]) => `<option value="${k}"${k === (s.career.intensity ?? 'normal') ? ' selected' : ''}>${v.label}</option>`).join('')}</select></label><p><small>Hard training develops players faster but injures more of them. Rest tired players.</small></p></div>`;
  if (view === 'roles') return top + `<p>A role changes how a player plays. The number is how well he suits it: above 70 helps him, below 70 hurts. ★ is the role he wants: he plays a little better in it, and grows unhappy in another.</p><div class="card grid">`
    + players.map(p => `<label>${esc(p.name)} · ${p.pos}<select data-role="${p.id}"><option value="">Natural game</option>${(Object.keys(ROLES) as Role[]).map(r =>
      `<option value="${r}"${s.roles?.[p.id] === r ? ' selected' : ''}>${ROLES[r].label} (${roleFit(p, r)})${preferredRole(p) === r ? ' ★' : ''}</option>`).join('')}</select>${s.roles?.[p.id] ? `<small>${ROLES[s.roles[p.id]].hint}</small>` : ''}</label>` + `<label><small>Instruction for ${esc(p.name)}</small><select data-order="${p.id}"><option value="">None</option>${(Object.keys(ORDERS) as Order[]).map(o =>
      `<option value="${o}"${s.orders?.[p.id] === o ? ' selected' : ''}>${ORDERS[o].label}</option>`).join('')}</select></label>`).join('') + `</div>`;
  if (view === 'ratings') return top + scroll(head(`<th>Player</th>${ATTRIBUTES.map(a => `<td>${words(a)}</td>`).join('')}`) + players.map(p => `<tr><th>${pname(p)}</th>${ATTRIBUTES.map(a => `<td>${chip(p.ratings[a])}</td>`).join('')}</tr>`).join(''));
  const ten = [...c.players].sort((a, b) => (s.lineup.minutes[b.id] ?? 0) - (s.lineup.minutes[a.id] ?? 0) || overall(b) - overall(a)).slice(0, 10);
  const mood = chemistry(ten), bonds = pairs(c.players);
  const room = `<details data-panel="chemistry"><summary>Chemistry: <b>${chemistryWord(mood)}</b> (${mood} of 100)</summary><div class="card">`
    + (bonds.length ? bonds.map(x => `<div class="row"><span>${esc(x.a.name)} &amp; ${esc(x.b.name)}</span><small class="${x.bond === 'dislike' ? 'warn' : ''}">${x.bond === 'friends' ? 'Friends' : 'Do not get on'}</small></div>`).join('') : '<p>No close friendships or quarrels.</p>')
    + `<p><small>It is the ten who play most that count. Good chemistry lifts the whole team, and a quarrelsome one drags it down.</small></p></div></details>`;
  return top + `<div class="row"><small>Starters <b class="${s.lineup.starters.length === 5 ? '' : 'warn'}">${s.lineup.starters.length}/5</b> · Minutes <b class="${total === gameMinutes(c) * 5 ? '' : 'warn'}">${total}/${gameMinutes(c) * 5}</b></small></div>`
    + scroll(head('<th>Player</th><td>Start</td><td>Min</td><td>OVR</td><td>Mood</td><td class="x">Age</td><td class="x">Height</td><td class="x">Salary</td><td class="x">Years</td>') + players.map(p =>
      `<tr><th>${pname(p)}${s.economy.contracts[p.id].loan ? ' <small>loan</small>' : ''}${wantsOut(s, p.id) ? ' <small class="warn">wants out</small>' : listed(s, p.id) ? ' <small>for sale</small>' : ''}${settlingLeft(s, p, s.world.clubs.find(c => c.id === s.club)!) ? ' <small>settling in</small>' : ''}</th><td><input type="checkbox" aria-label="Start ${esc(p.name)}" data-start="${p.id}"${s.lineup.starters.includes(p.id) ? ' checked' : ''}></td><td><input type="number" inputmode="numeric" min="0" max="${gameMinutes(c)}" aria-label="Minutes ${esc(p.name)}" data-min="${p.id}" value="${s.lineup.minutes[p.id] ?? 0}"></td><td>${chip(overall(p))}</td><td>${moodChip(morale(s, p.id))}</td><td class="x">${p.age}</td><td class="x">${p.height}</td><td class="x">${M.money(s.economy.contracts[p.id].salary)}</td><td class="x">${s.economy.contracts[p.id].years}</td></tr>`).join(''))
    + (away.length ? `<h2>Out on loan</h2>` + scroll(away.map(x => `<tr><th>${pname(x.p)}</th><td>${tag(x.club.id)}</td><td>${chip(overall(x.p))}</td></tr>`).join('')) : '')
    + `<button class="ghost" data-act="auto">Reset to coach's pick</button>` + room;
}
