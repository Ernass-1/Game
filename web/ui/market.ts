// Transfers, talks, trades and the player page.
import { rumour } from '../../src/engine/history.ts';
import { agent, standing, standingWord, MANNERS } from '../../src/engine/agents.ts';
import { unwilling, dreamLabel } from '../../src/engine/wishes.ts';
import { ATTRIBUTES, type Attribute } from '../../src/engine/types.ts';
import { philosophy, weakness, PHILOSOPHIES } from '../../src/engine/clubai.ts';
import { regions, covered, speciality, SPECIALITIES, FOCUSES, type Focus } from '../../src/engine/scouting.ts';
import { staff } from '../../src/engine/staff.ts';
import { potential, shape, tips, price } from '../../src/engine/report.ts';
import { fits, demands } from '../../src/engine/fit.ts';
import { feelings } from '../../src/engine/morale.ts';
import { nerve, NERVES } from '../../src/engine/nerve.ts';
import { couldPlay } from '../../src/engine/positions.ts';
import { settlingLeft } from '../../src/engine/settling.ts';
import { ROLES, preferredRole, preferredPace } from '../../src/engine/roles.ts';
import { bloom, BLOOMS, mentor, pupils } from '../../src/engine/growth.ts';
import { goal, GOALS } from '../../src/engine/goals.ts';
import { listed, wantsOut } from '../../src/engine/morale.ts';
import { bond } from '../../src/engine/chemistry.ts';
import { trait, TRAITS } from '../../src/engine/traits.ts';
import * as T from '../../src/engine/talks.ts';
import * as Trade from '../../src/engine/trade.ts';
import * as D from '../../src/engine/deals.ts';
import * as M from '../../src/engine/market.ts';
import * as C from '../../src/engine/career.ts';
import * as X from '../../src/engine/extras.ts';
import { today, DAY } from '../../src/engine/days.ts';
import { daysLeft } from '../../src/engine/injuries.ts';
import { isNBA, salaryCap, midLevel, midLevelLeft, minimumSalary } from '../../src/engine/cap.ts';
import { morale, canTalk, roleOf, recentMinutes, expectedMinutes, leader } from '../../src/engine/morale.ts';
import { esc, club, tag, overall, range, words, chip, moodChip, talkButtons, current, seg, pname, focusSelect, scroll, head, GROUPS } from './html.ts';
import { playerStats } from './squad.ts';
import { ui } from './state.ts';
import type { Season } from '../../src/engine/season.ts';
import type { Player } from '../../src/engine/types.ts';

export function bids(s: Season) {
  return (s.economy.bids ?? []).filter(b => M.clubOf(s, b.player)?.id === s.club && (b.get ?? []).every(id => M.clubOf(s, id)?.id === b.club)).map(b => {
    const p = M.findPlayer(s, b.player)!;
    if (b.get) {
      const who = (id: string) => { const x = M.findPlayer(s, id)!; return `<p>${pname(x)} · OVR ${overall(x)}, age ${x.age}, ${M.money(s.economy.contracts[id].salary)}</p>`; };
      return `<div class="card"><small>Trade offer from ${tag(b.club)}</small><p><b>You get</b></p>${b.get.map(who).join('')}<p><b>You send</b></p>${who(p.id)}<button data-sell="${p.id}">Accept trade</button><button class="ghost" data-keep="${p.id}">Turn it down</button></div>`;
    }
    return `<div class="card"><small>Transfer offer</small><p>${tag(b.club)} offer <b>${M.money(b.fee)}</b> for ${pname(p)} (OVR ${overall(p)}).</p><button data-sell="${p.id}">Accept</button><label style="margin-top:8px">Your price (€ thousands)<input type="number" id="ask-${p.id}" inputmode="numeric" step="10" value="${Math.round(b.fee * 1.25 / 10) * 10}"></label><button class="ghost" data-counter="${p.id}">Ask for this price</button><button class="ghost" data-keep="${p.id}">Turn it down</button></div>`;
  }).join('');
}

export function tradeView(s: Season) {
  const clubs = s.world.clubs.filter(c => c.nat === 'nba' && c.id !== s.club);
  if (!clubs.some(c => c.id === ui.swap.with)) ui.swap = { with: clubs[0].id, give: new Set(), get: new Set() };
  const theirs = M.roster(s, ui.swap.with), mine = M.roster(s);
  const table = (side: 'give'|'get', list: Player[]) => scroll(head('<th>Player</th><td>OVR</td><td>Age</td><td>Salary</td>')
    + list.filter(p => Trade.tradable(s, p)).sort((a, b) => overall(b) - overall(a)).map(p => `<tr><th><label style="display:flex;gap:8px;align-items:center;margin:0"><input type="checkbox" style="width:auto;flex:none;margin:0" data-trade="${side}:${p.id}"${ui.swap[side].has(p.id) ? ' checked' : ''}><span>${esc(p.name)} <small>${p.pos}</small></span></label></th><td>${chip(overall(p))}</td><td>${p.age}</td><td>${M.money(s.economy.contracts[p.id].salary)}</td></tr>`).join(''));
  const total = (side: 'give'|'get', list: Player[]) => M.money(list.filter(p => ui.swap[side].has(p.id)).reduce((t, p) => t + s.economy.contracts[p.id].salary, 0));
  return `<p>${M.windowOpen(s) ? `Pick up to ${Trade.MAX_PLAYERS} players a side. Over the cap, the salary coming in must be close to the salary going out.` : 'The trade deadline has passed.'}</p>`
    + `<select id="swapWith" aria-label="Trade with">${clubs.map(c => `<option value="${c.id}"${c.id === ui.swap.with ? ' selected' : ''}>${esc(c.name)}</option>`).join('')}</select>`
    + `<div class="card">You send ${total('give', mine)} · you get ${total('get', theirs)}${ui.flash ? `<p role="status">${esc(ui.flash)}</p>` : ''}<button data-act="trade"${M.windowOpen(s) && ui.swap.give.size && ui.swap.get.size ? '' : ' disabled'}>Propose trade</button></div>`
    + `<h2>You get</h2>` + table('get', theirs) + `<h2>You send</h2>` + table('give', mine);
}

/** Talks still going, newest business first: your move, then waiting, then finished. */
export const openTalks = (s: Season) => T.talks(s).filter(t => T.yourMove(t)).length + (s.economy.bids?.length ?? 0);
export const daysUntil = (s: Season, due: number) => { const n = Math.max(1, Math.round((due - today(s)) / DAY)); return `${n} day${n > 1 ? 's' : ''}`; };
export const TALK_NAMES: Record<T.TalkKind, string> = { sign: 'Signing', buy: 'Transfer', renew: 'New contract', loan: 'Loan', loanOut: 'Loan out', sale: 'Sale', trade: 'Trade' };
export function talkList(s: Season) {
  const order = (t: T.Talk) => (T.yourMove(t) ? 0 : T.waiting(t) ? 1 : 2);
  const list = [...T.talks(s)].sort((a, b) => order(a) - order(b));
  if (!list.length) return '<p>No talks yet. Bid for a player or offer a contract, and the answers show up here.</p>';
  return list.map(t => {
    const p = M.findPlayer(s, t.id);
    if (!p) return '';
    const state = T.yourMove(t) ? '<b class="warn">Your move</b>' : T.waiting(t) ? `Answer in about ${daysUntil(s, t.due)}` : t.won ? '<b class="won">Done</b>' : '<b class="lost">Over</b>';
    return `<div class="card"><small>${TALK_NAMES[t.kind]} · ${state}</small><h3>${pname(p)}</h3><p>${esc(t.note)}</p></div>`;
  }).join('');
}

/** Budget left once your other open offers are counted. */
export const salaryRoom = (s: Season, except: string) => s.economy.salaryBudget - M.payroll(s) - T.pledged(s, except).salary;

export function contractForm(s: Season, p: Player, own: boolean, t: T.Talk | undefined) {
  const c = s.economy.contracts[p.id], want = t?.want, most = T.maxYears(p);
  const years = Math.min(most, ui.offerYears ?? want?.years ?? T.wantedYears(p));
  const ask = want && ui.offerRole === want.role && years === want.years ? want.salary : T.demand(s, p, ui.offerRole, years);
  const room = isNBA(s) ? (own ? 'Your own players may take you over the cap.' : `Cap room: ${M.money(Math.max(0, salaryCap(s) - M.payroll(s)))}. Budget room: ${M.money(salaryRoom(s, p.id))}. ${midLevelLeft(s) ? `Mid-level exception: ${M.money(midLevel(s))}.` : 'Mid-level exception used.'} Minimum: ${M.money(minimumSalary(s))}.`)
    : `Salary room: ${M.money(salaryRoom(s, p.id) + (own && c.years > 0 ? c.salary : 0))}.`;
  return `<div class="grid">
    <label>Promised role<select id="role">${(['star','starter','rotation','bench'] as const).map(r => `<option${r === ui.offerRole ? ' selected' : ''}>${r}</option>`).join('')}</select></label>
    <label>Years<select id="years">${Array.from({ length: most }, (_, i) => `<option${i + 1 === years ? ' selected' : ''}>${i + 1}</option>`).join('')}</select></label>
    <label>Salary per season (€ thousands)<input type="number" id="salary" inputmode="numeric" min="50" step="10" value="${ask}"></label>
    <label>Signing fee, paid now (€ thousands)<input type="number" id="signing" inputmode="numeric" min="0" step="10" value="${want?.signing ?? 0}"></label>
    <label>Playoff bonus (€ thousands)<input type="number" id="bonus" inputmode="numeric" min="0" step="10" value="${want?.bonus ?? 0}"></label>
    <label>Yearly rise<select id="raise">${T.RAISES.map(n => `<option value="${n}"${n === (want?.raise ?? 0) ? ' selected' : ''}>${n ? `${n}% each season` : 'None'}</option>`).join('')}</select></label>
    <label class="check"><input type="checkbox" id="nba"${(want ? want.nba : D.wantsNba(p)) ? ' checked' : ''}> NBA exit clause</label>
    <label class="check"><input type="checkbox" id="option"${want?.option ? ' checked' : ''}> Club option for an extra season</label>
    <label${isNBA(s) ? ' hidden' : ''}>Release clause<select id="release">${[0, 3, 5, 8].map(n => `<option value="${n}"${n === (want?.release ? Math.round(want.release / want.salary) : 0) ? ' selected' : ''}>${n ? `${n} seasons of salary` : 'None'}</option>`).join('')}</select></label></div>
    <p><small>He would like ${T.wantedYears(p)} year${T.wantedYears(p) > 1 ? 's' : ''}. His agent suggests about ${M.money(ask)} for this deal. ${room} Cash: ${M.money(s.economy.cash)}.</small></p>${X.cityDraw(s.world.clubs.find(c => c.id === s.club)!) ? `<p><small>Players like living in ${esc(s.world.clubs.find(c => c.id === s.club)!.city)}, so they ask a little less.</small></p>` : ''}
    <button data-act="offer">${own ? 'Offer new contract' : 'Offer contract'}</button>`
    + (want ? '<button class="ghost" data-act="meet">Accept his demands</button>' : '');
}

/** Everything you can put to a player or his club. */
export function dealCard(s: Season, p: Player) {
  const owner = M.clubOf(s, p.id), own = owner?.id === s.club, t = T.talkFor(s, p.id);
  const extras = own ? couldPlay(p).map(x => `<button class="ghost" data-act="play-${x}">Train him as ${x}</button>`).join('') + `<button class="ghost" data-act="list">${listed(s, p.id) ? 'Take him off the transfer list' : 'Put him on the transfer list'}</button>` + `<button class="ghost" data-act="release">Release (cost ${M.money(M.releaseCost(s, p.id))})</button>` + (p.age <= D.LOAN_OUT_AGE && s.stage === 'regular' && !isNBA(s) ? '<button class="ghost" data-act="loanOut">Offer him on loan</button>' : '')
    : `<button class="ghost" data-act="scout">${s.economy.scouting.includes(p.id) ? 'Recall scout' : 'Scout this player'}</button>`;
  const rivals = t?.rivals.length && t.stage !== 'closed' ? `<p><small>Also interested: ${t.rivals.map(r => (r.club === 'nba' ? 'an NBA team' : esc(club(r.club).name))).join(', ')}</small></p>` : '';
  const walk = '<button class="ghost" data-act="withdraw">Walk away</button>';
  const card = (title: string, body: string) => `<div class="card"><h3>${title}</h3>${body}${extras}</div>`;
  if (t && T.waiting(t)) return card(TALK_NAMES[t.kind], `<p>${esc(t.note)}</p><p><b>Answer in about ${daysUntil(s, t.due)}.</b> Press Continue to move on.</p>`
    + (t.fee ? `<p><small>Fee: ${M.money(t.fee)}</small></p>` : '') + (t.terms ? `<p><small>Your offer: ${M.money(t.terms.salary)} a season, ${t.terms.years} year${t.terms.years > 1 ? 's' : ''}, ${t.terms.role}</small></p>` : '') + rivals + walk);
  if (t?.stage === 'closed' && !t.won && t.due > today(s)) return card('Talks are off', `<p>${esc(t.note)}</p><p><small>You can try again in ${daysUntil(s, t.due)}.</small></p>`);
  const open = t && T.yourMove(t) ? t : undefined, said = open ? `<p>${esc(open.note)}</p>${rivals}` : '';
  if (owner && !own && !(open && (open.stage === 'terms' || open.want))) {
    const guide = open?.wantFee ?? M.buyout(s, p.id);
    return card('Bid for him', said + `<label>Transfer fee (€ thousands)<input type="number" id="fee" inputmode="numeric" min="10" step="10" value="${guide}"></label>`
      + `<p><small>${open ? '' : `Guide price ${M.money(guide)}. His club decides how much they really want. `}Cash: ${M.money(s.economy.cash)}.</small></p><button data-act="bid">Send bid</button>`
      + (open ? walk : p.age <= D.LOAN_IN_AGE && s.stage === 'regular' && !isNBA(s) ? '<label>Loan: share of wages you pay<select id="share"><option value="1">All of it</option><option value="0.5">Half</option></select></label><button class="ghost" data-act="loanIn">Ask for a loan</button>' : ''));
  }
  return card(own ? 'New contract' : 'Contract offer', said + contractForm(s, p, own, open) + (open ? walk : ''));
}

export function market(s: Season) {
  const tabs: [string, string][] = [['buy', 'Sign players'], ['tips', 'Scout tips'], ['list', 'Shortlist'], ['talks', openTalks(s) ? `Talks (${openTalks(s)})` : 'Talks'], ...(isNBA(s) ? [['trade', 'Trade'] as [string, string]] : [])];
  const top = seg('market', tabs), view = current('market', tabs.map(x => x[0]));
  if (view === 'trade') return `<h2>Trades</h2>` + top + tradeView(s);
  if (view === 'tips') return `<h2>Scout tips</h2>` + top + `<p>Young players your budget could reach. Their potential is the scouts’ estimate: send a scout from a player’s Talks tab to narrow it.</p>` + missionCard(s)
    + scroll(head(`<th>Player</th><td>OVR</td><td>Could be</td><td>Age</td><td>Price</td>`) + tips(s).map(p =>
      `<tr><th>${s.economy.scouting.includes(p.id) ? '🔎 ' : ''}${pname(p)}<br><small>${shape(s, p).good.slice(0, 2).map(words).join(', ')}</small></th><td>${chip(M.known(s, p, 'overall'))}</td><td>${range(potential(s, p))}</td><td>${p.age}</td><td>${M.money(price(s, p))}</td></tr>`).join(''));
  if (view === 'list') return `<h2>Shortlist</h2>` + top + shortlistView(s);
  if (view === 'talks') return `<h2>Talks</h2>` + top + bids(s) + talkList(s);
  const list = ui.from === 'free' ? s.world.freeAgents : s.world.clubs.find(c => c.id === ui.from)!.players;
  const sorted = list.filter(p => ui.posFilter === 'All' || p.pos === ui.posFilter).sort((a, b) => M.known(s, b, 'overall')[1] + M.known(s, b, 'overall')[0] - M.known(s, a, 'overall')[1] - M.known(s, a, 'overall')[0]);
  const options = [['free', 'Free agents'], ...s.world.clubs.filter(c => c.id !== s.club).map(c => [c.id, c.name])];
  return `<h2>Transfer market</h2>${top}<p>${M.windowOpen(s) ? s.stage === 'offseason' ? 'Summer window: open.' : `Window open until round ${M.DEADLINE}.` : 'The transfer window is closed.'} Scouts watching: ${s.economy.scouting.length} of ${M.maxScouted(s)}.</p>
    ${ui.from === 'free' ? '' : (c => `<p><small>${esc(c.name)} ${PHILOSOPHIES[philosophy(c)]}. Weakest at ${weakness(c)}.</small></p>`)(s.world.clubs.find(c => c.id === ui.from)!)}
    <select id="from" aria-label="Show players from">${options.map(([v, t]) => `<option value="${v}"${v === ui.from ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select>
    <div class="seg" role="group" style="margin-top:8px">${['All','PG','SG','SF','PF','C'].map(x => `<button data-pos="${x}" aria-pressed="${ui.posFilter === x}">${x}</button>`).join('')}</div>`
    + scroll(head(`<th>Player</th><td>OVR</td><td>Age</td><td>${ui.from === 'free' ? 'Value' : 'Price'}</td>`) + sorted.map(p =>
      `<tr><th>${s.economy.scouting.includes(p.id) ? '🔎 ' : ''}${pname(p)}</th><td>${chip(M.known(s, p, 'overall'))}</td><td>${p.age}</td><td>${M.money(ui.from === 'free' ? M.value(p) : M.buyout(s, p.id))}</td></tr>`).join(''));
}

function bondLine(s: Season, p: Player) {
  const names = (x: 'friends'|'dislike') => M.roster(s).filter(o => o.id !== p.id && bond(p, o) === x).map(o => esc(o.name)).join(', ');
  const friends = names('friends'), foes = names('dislike');
  return (friends ? `<p><small>Friends with ${friends}.</small></p>` : '') + (foes ? `<p><small class="warn">Does not get on with ${foes}.</small></p>` : '');
}
export function moodCard(s: Season, p: Player) {
  const role = roleOf(s, p), promise = s.career.promises?.[p.id];
  return `<div class="card"><div class="row"><b>Mood ${moodChip(morale(s, p.id))}</b><small>${leader(s)?.id === p.id ? 'Dressing room leader' : ''}</small></div><p><small>As a ${role} player he expects about ${Math.round(expectedMinutes(s, p))} minutes and gets ${Math.round(recentMinutes(s, p))}.`
    + (promise ? ` Promised ${promise.minutes} minutes: ${promise.games} game(s) left, average so far ${promise.played ? Math.round(promise.total / promise.played) : '—'}.` : '') + `</small></p>`
    + onHisMind(s, p)
    + (wantsOut(s, p.id) ? '<p class="warn">He has asked for a transfer. If his mood recovers he may change his mind.</p>' : '') + bondLine(s, p)
    + (canTalk(s, p) ? talkButtons(s, p) : '') + `</div>`;
}

/** His reasons, worst first. Friendships have their own line. */
function onHisMind(s: Season, p: Player) {
  const list = feelings(s, p).filter(f => !f.text.startsWith('Friends with') && !f.text.startsWith('Does not get on')).sort((a, b) => a.change - b.change);
  return list.length ? `<p><small>${list.map(f => `<span${f.change < 0 ? ' class="warn"' : ''}>${esc(f.text)}</span>`).join(' · ')}</small></p>` : '';
}

/** The players you are keeping an eye on, and any two side by side. */
function shortlistView(s: Season) {
  const list = M.shortlist(s), all = [...list, ...M.roster(s)];
  const pick = (i: 0|1) => all.find(p => p.id === ui.compare[i]) ?? (i === 0 ? list[0] : M.roster(s).filter(p => p.pos === list[0]?.pos)[0] ?? M.roster(s)[0]);
  if (!list.length) return `<p>Nobody yet. Open a player and press “Add to shortlist” to follow him here.</p>`;
  const a = pick(0), b = pick(1);
  const select = (id: string, chosen: Player) => `<select id="${id}" aria-label="Player to compare">${all.map(p => `<option value="${p.id}"${p.id === chosen.id ? ' selected' : ''}>${esc(p.name)} · ${p.pos}</option>`).join('')}</select>`;
  const row = (label: string, x: string, y: string) => `<tr><th>${label}</th><td>${x}</td><td>${y}</td></tr>`;
  const rating = (label: string, at: 'overall' | Attribute) => {
    const [x, y] = [M.known(s, a, at), M.known(s, b, at)];
    return row(label, chip(x), chip(y));
  };
  const cost = (p: Player) => (M.clubOf(s, p.id)?.id === s.club ? 'yours' : M.money(price(s, p)));
  return scroll(head(`<th>Player</th><td>OVR</td><td>Age</td><td>Price</td>`) + list.map(p =>
      `<tr><th>${pname(p)}</th><td>${chip(M.known(s, p, 'overall'))}</td><td>${p.age}</td><td>${cost(p)}</td></tr>`).join(''))
    + `<div class="card"><h3>Compare</h3>${select('compare-a', a)}${select('compare-b', b)}</div>`
    + scroll(head(`<th></th><td>${esc(a.name)}</td><td>${esc(b.name)}</td>`) + row('Age', `${a.age}`, `${b.age}`) + row('Height', `${a.height} cm`, `${b.height} cm`) + row('Price', cost(a), cost(b))
      + row('Wage', s.economy.contracts[a.id] ? M.money(s.economy.contracts[a.id].salary) : '—', s.economy.contracts[b.id] ? M.money(s.economy.contracts[b.id].salary) : '—')
      + rating('Overall', 'overall') + row('Could become', a.age > 27 ? '—' : range(potential(s, a)), b.age > 27 ? '—' : range(potential(s, b)))
      + ATTRIBUTES.map(x => rating(words(x)[0].toUpperCase() + words(x).slice(1), x)).join(''));
}

/** What his agent lets slip about where he wants to be. */
function wishLine(s: Season, p: Player) {
  const why = unwilling(s, p, s.club), where = dreamLabel(p), rep = agent(p);
  return `<p><small><b>Agent:</b> ${esc(rep.name)}, ${MANNERS[rep.manner].label.toLowerCase()}. ${MANNERS[rep.manner].hint} He ${standingWord(standing(s, p))}.</small></p>` + (where ? `<p><small>He has always wanted to play in ${where}.</small></p>` : '')
    + (why ? `<p class="warn">Unlikely to join you: he ${esc(why)}. Only far more money would change that.</p>` : '');
}

/** Talk about him now, and where he has been since your career began. */
function pastCard(s: Season, p: Player) {
  const talk = rumour(s, p.id), moves = s.career.moves?.[p.id] ?? [], earned = s.career.earned?.[p.id];
  const name = (id?: string) => (id ? esc(s.world.clubs.find(c => c.id === id)?.name ?? id) : 'free agency');
  const linked = talk ? `<p class="warn">Linked with ${name(talk.club)}.</p>` : '';
  if (!moves.length && !earned) return linked;
  return linked + `<div class="card"><h3>Career</h3>` + [...moves].reverse().map(m =>
    `<p><small>${m.year}: ${name(m.from)} → ${name(m.to)}${m.loan ? ' on loan' : ''}, ${M.money(m.salary)} for ${m.years} year${m.years > 1 ? 's' : ''}${m.fee ? `, fee ${M.money(m.fee)}` : ''}</small></p>`).join('')
    + (earned ? `<p><small>Earned since your career began: ${M.money(earned)}</small></p>` : '') + `</div>`;
}

/** Where the scouting department is looking. */
function missionCard(s: Season) {
  const m = s.economy.mission, option = (v: string, label: string, chosen: string) => `<option value="${v}"${v === chosen ? ' selected' : ''}>${esc(label)}</option>`;
  const seen = m ? covered(s, m) : [], known = seen.filter(p => (s.economy.knowledge[p.id] ?? 0) >= 0.5).length;
  return `<div class="card"><h3>Scouting mission</h3><p><small>${esc(staff(s).scout.name)}: ${SPECIALITIES[speciality(s)]}</small></p>`
    + `<label>Region<select id="mission">${option('', 'Nowhere', m?.region ?? '')}${regions(s).map(([v, l]) => option(v, l, m?.region ?? '')).join('')}</select></label>`
    + (m ? `<label>Looking for<select id="mission-focus">${(Object.keys(FOCUSES) as Focus[]).map(f => option(f, FOCUSES[f], m.focus)).join('')}</select></label><p><small>Well enough known to judge character: ${known} of ${seen.length}. Reports build up after every matchday.</small></p>` : '') + `</div>`;
}

/** The scouts’ summary of a player. */
function report(s: Season, p: Player) {
  const { good, bad } = shape(s, p), list = (a: typeof good) => a.map(x => words(x).toLowerCase()).join(', ');
  const own = M.clubOf(s, p.id)?.id === s.club;
  const plan = demands(s.tactics).length ? fits(own ? M.roster(s) : [...M.roster(s), p], s.tactics)[own ? M.roster(s).indexOf(p) : M.roster(s).length] : undefined;
  return `<div class="card"><h3>${own ? 'Coaches’ view' : 'Scout report'}</h3><p><b>Strengths:</b> ${list(good)}<br><b>Weaknesses:</b> ${list(bad)}`
    + (p.age <= 27 ? `<br><b>Could become:</b> ${range(potential(s, p))} overall` : '')
    + (plan === undefined ? '' : `<br><b>Your game plan:</b> ${plan > 0 ? 'suits him' : plan < 0 ? 'does not suit him' : 'makes no difference to him'}`) + `</p></div>`;
}

/** When he blooms, and who in the squad is teaching him or learning from him. */
function development(s: Season, p: Player) {
  const at = s.world.clubs.find(c => c.players.some(x => x.id === p.id)), squad = at?.players ?? [];
  const settling = at ? settlingLeft(s, p, at) : 0;
  const b = BLOOMS[bloom(p)], teacher = mentor(p, squad), taught = pupils(p, squad);
  return `<p><b>Development:</b> ${b.label}. <small>${b.hint}</small></p>`
    + (settling ? `<p><b>Settling in:</b> ${settling} more game${settling === 1 ? '' : 's'} until he is at his best.</p>` : '')
    + (teacher ? `<p><b>Mentor:</b> ${esc(teacher.name)} is helping him along.</p>` : '')
    + (taught.length ? `<p><b>Mentoring:</b> ${taught.map(x => esc(x.name)).join(', ')}</p>` : '');
}

export function player(s: Season, p: Player) {
  const owner = M.clubOf(s, p.id), own = owner?.id === s.club, c = s.economy.contracts[p.id];
  const intro = `<button class="ghost" data-act="back">← Back</button><h2>${esc(p.name)}</h2><p>${p.pos}, age ${p.age}, ${p.height} cm · ${owner ? tag(owner.id) : 'Free agent'}<br>Overall ${range(M.known(s, p, 'overall'))}`
    + (c ? ` · ${M.money(c.salary)} a season, ${c.years > 0 ? `${c.years} year${c.years > 1 ? 's' : ''} left` : 'contract expired'}` : '')
    + (c?.bonus ? `<br>Playoff bonus ${M.money(c.bonus)}` : '') + (c?.nba ? '<br>NBA exit clause' : '') + (c?.option ? '<br>Club option for an extra season' : '') + (c?.release ? `<br>Release clause ${M.money(c.release)}` : '')
    + (c?.temp ? `<br>Short-term cover for ${esc(M.findPlayer(s, c.temp)?.name ?? 'an injured player')}` : '')
    + (c?.loan ? `<br>On loan from ${tag(c.loan.from)}` : '') + `</p>` + (own ? moodCard(s, p) : `<button class="ghost" data-act="shortlist">${M.shortlisted(s, p.id) ? 'Remove from shortlist' : 'Add to shortlist'}</button>` + wishLine(s, p));
  const t = trait(p), known = own || (s.economy.knowledge[p.id] ?? 0) >= 0.5;
  let html = '';
  const inj = s.career.injuries[p.id];
  if (inj) html += `<div class="card"><b class="warn">${inj.name}</b>: out for ${daysLeft(inj.until, today(s))} days.`
    + (own && inj.knock ? `<button class="ghost" data-act="hurt">${inj.playHurt ? 'Rest him' : 'Play him hurt'}</button><small>He plays below his level and risks a worse injury.</small>` : '')
    + (own && X.needsCover(s, p.id) ? `<p>Sign short-term cover until he is fit:</p>` + X.coverOptions(s, p.id).map(f => `<button class="ghost" data-cover="${f.id}">${esc(f.name)} · ${f.pos} · ${overall(f)} · ${M.money(X.coverSalary(f))} a season</button>`).join('') : '')
    + (own && X.coverFor(s, p.id) ? `<p>${esc(X.coverFor(s, p.id)!.name)} is covering for him.</p>` : '') + `</div>`;
  if (own && C.load(s, p.id, today(s)) > C.tiredAt(s)) html += `<p class="warn">Tired from recent games: more likely to get hurt.</p>`;
  if (own) html += `<label>Individual training${focusSelect('plan', s.career.plans[p.id] ?? '', 'Follow team focus')}</label>`;
  if (ui.flash) html += `<p class="card" role="status">${esc(ui.flash)}</p>`;
  if (c?.loan) html += `<div class="card"><p>He returns to his club at the end of the season.</p></div>`;
  else html += dealCard(s, p);
  const groups = Object.entries(GROUPS).map(([title, list]) => `<div class="card"><h3>${title}</h3>` + list.map(a => {
    const [lo, hi] = M.known(s, p, a);
    return `<div class="rating"><span>${words(a)}</span>${chip([lo, hi])}</div>`;
  }).join('') + `</div>`).join('');
  const view = current('player', ['ratings', 'contract', 'stats']);
  return intro + `<p><b>Character:</b> ${!known ? 'unknown until your scouts know him better' : t ? `${TRAITS[t].label}. <small>${TRAITS[t].hint}</small>` : 'nothing that stands out'}</p>` + (known ? `<p><b>Ambition:</b> ${GOALS[goal(p, isNBA(s))].label}. <small>${GOALS[goal(p, isNBA(s))].hint}</small></p>` : '') + (known ? `<p><b>Likes to play:</b> ${ROLES[preferredRole(p)].label}${preferredPace(p) ? `, at a ${preferredPace(p)} pace` : ''}</p>` + `<p><b>Under pressure:</b> ${NERVES[nerve(p)].label}. <small>${NERVES[nerve(p)].hint}</small></p>` + development(s, p) : '') + (known ? report(s, p) : '') + pastCard(s, p) + seg('player', [['ratings', 'Ratings'], ['contract', own ? 'Contract' : 'Talks'], ['stats', 'Stats']]) + (view === 'stats' ? playerStats(s, p) : view === 'ratings' ? (ui.flash ? `<p class="card" role="status">${esc(ui.flash)}</p>` : '') + `<div class="groups">${groups}</div>` : html);
}
