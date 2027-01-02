import type { Order } from '../src/engine/orders.ts';
import * as B from '../src/engine/business.ts';
import { squadPage, inbox, rules } from './ui/league.ts';
import type { Tone } from '../src/engine/speech.ts';
import { preview } from '../src/engine/preview.ts';
import type { Focus } from '../src/engine/scouting.ts';
import type { Position } from '../src/engine/types.ts';
import { retrain } from '../src/engine/positions.ts';
import { toggleListed } from '../src/engine/morale.ts';
import * as T from '../src/engine/talks.ts';
import * as Slots from './slots.ts';
import * as Store from './storage.ts';
import * as Fac from '../src/engine/facilities.ts';
import * as D from '../src/engine/deals.ts';
import * as P from '../src/engine/press.ts';
import * as A from '../src/engine/academy.ts';
import * as M from '../src/engine/market.ts';
import * as C from '../src/engine/career.ts';
import * as N from '../src/engine/names.ts';
import * as X from '../src/engine/extras.ts';
import * as K from '../src/engine/coach.ts';
import { advanceDay, playToday, gameToday, today, DAY, summerDay } from '../src/engine/days.ts';
import { readSave } from '../src/engine/savefile.ts';
import { showCourt, playCourt, skipCourt, resetCourt, animating, setSpeed } from './court.ts';
import { onClock, draftPick, grade } from '../src/engine/draft.ts';
import { championsStage } from '../src/engine/champions.ts';
import { EC_STAGES } from '../src/engine/eurocup.ts';
import { morale, mood, complaints, talk, roleOf, recentMinutes, expectedMinutes } from '../src/engine/morale.ts';
import { hire } from '../src/engine/staff.ts';
import { liveMatch, pending, finished, ROUNDS } from '../src/engine/season.ts';
import { inLeague, primary, ltStandings, NATIONS, home as country } from '../src/engine/domestic.ts';
import { nextFixture } from '../src/engine/calendar.ts';
import { currentRules, rulesSelect, RULES_KEY, coachScreen, newPicker, pickList, picker } from './ui/career.ts';
import { talkList, market, player, bids } from './ui/market.ts';
import { finances } from './ui/club.ts';
import { games, leaders } from './ui/calendar.ts';
import { box, when, liveScreen } from './ui/live.ts';
import { dot, esc, club, tag, overall, chip, badge, talkButtons, sub, current, seg, pname, scroll, head, dayName, ltName, cupName } from './ui/html.ts';
import { table_, standingsNear, table } from './ui/tables.ts';
import { myGame, team } from './ui/squad.ts';
import { history } from './ui/history.ts';
import { season, db, setSeason, setDb, base, ui, career } from './ui/state.ts';
import type { CourtTeam, Step } from './court.ts';
import type { StaffRole } from '../src/engine/staff.ts';
import type { Season } from '../src/engine/season.ts';
import type { Command, Talk } from '../src/engine/match.ts';
import type { Role } from '../src/engine/roles.ts';
import type { MatchResult, TeamResult } from '../src/engine/types.ts';

const NAMES = 'bm-names-1';
let pack: N.NamePack | undefined, screen: 'menu'|'coach'|'clubs'|'game'|'save'|'load'|'settings' = 'menu', slotNote = '', naming = false, nameNote: string[] = [], menuNote = '';
try { const raw = localStorage.getItem(NAMES); if (raw) { pack = JSON.parse(raw); setDb(N.namedDatabase(base, pack)); } } catch { /* use the default names */ }
function setNames(next?: N.NamePack) {
  pack = next; setDb(N.namedDatabase(base, pack));
  if (season) { N.renameSeason(season, base, pack, last); save(); }
  try { pack ? localStorage.setItem(NAMES, JSON.stringify(pack)) : localStorage.removeItem(NAMES); return true; } catch { return false; }
}
function importText(text: string) {
  const r = N.parseNames(text, base);
  if (!r.pack) nameNote = r.errors.slice(0, 5);
  else nameNote = [`Imported ${Object.keys(r.pack.clubs).length} club name(s) and ${Object.keys(r.pack.players).length} player name(s).` + (setNames(r.pack) ? '' : ' It could not be saved on this device.')];
  render();
}
const app = document.getElementById('app')!;
let more = false;



let last: MatchResult | undefined, tab = 'home', note = '';
function save() {
  if (!season) return;
  note = '';
  Store.autosave({ season, last }, () => { note = 'Progress could not be saved on this device.'; render(); });
}
const keepBackup = () => { if (season) void Store.backup({ season, last }); };
/** Puts a career that has been read back on screen. */
function adopt(loaded: Season, result?: MatchResult) {
  setSeason(loaded); last = result;
  N.renameSeason(loaded, base, pack, last);
  ui.coach = undefined; ui.draft = undefined; ui.liveNote = '';
  if (loaded.live) { ui.coach = liveMatch(loaded); if (!ui.coach) delete loaded.live; }
  tab = 'home'; ui.open = undefined;
}
/** The career as a file, to keep somewhere safe or move to another device. */
async function exportSave() {
  if (!season) return;
  const data = JSON.stringify({ season, last });
  const filename = `basketball-manager-${club(season.club).short.toLowerCase()}-${season.career.year}.json`;
  // Inside a claude.ai page a file can only be handed over by the page's host.
  const host = await (window as any).claude?.use?.('downloads');
  if (host) {
    try { await host.save({ filename, data }); slotNote = `Career file saved: ${filename}.`; }
    catch { slotNote = 'The career file was not saved.'; }
  } else {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([data], { type: 'application/json' }));
    a.download = filename; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
    slotNote = `Career file: ${filename}. Look in your downloads.`;
  }
  render();
}
async function importSave(file: File) {
  try {
    const v = readSave(db, await file.text());
    adopt(v.season, v.last);
    screen = 'game'; slotNote = ''; save(); keepBackup();
  } catch (e) { slotNote = e instanceof Error ? e.message : 'That file could not be read.'; }
  render(); scrollTo(0, 0);
}

/** Which competition a club's next game belongs to, and how far along it is. */
function stageName(s: Season) {
  if (s.stage === 'offseason') return 'Offseason';
  if (finished(s)) return 'Season over';
  if (s.slot === 'cup') { const g = pending(s)[0]; return `${cupName()}: ${g?.series === 'Group' ? 'qualifying group' : g?.series?.startsWith('QF') ? 'quarterfinals' : g?.series?.startsWith('SF') ? 'Final Four semifinals' : 'final'}`; }
  if (s.slot === 'ec') return `EuroCup: ${s.ec!.stage === 'regular' ? `group stage, round ${s.ec!.round}` : `${EC_STAGES[s.ec!.stage as keyof typeof EC_STAGES]}, game ${s.ec!.round}`}`;
  if (s.slot === 'cl') return `Champions League: ${championsStage(s)}`;
  if (s.slot === 'lt' && s.nation === 'nba' && s.lt!.stage !== 'regular') {
    const second = s.lt!.games.filter(g => g.stage === 'playoffs' && g.series!.startsWith('R2'));
    // The second round's games are numbered on from the first.
    const game = s.lt!.stage === 'playoffs' && second.length ? s.lt!.round - second[0].round + 1 : s.lt!.round;
    const name = { playin: 'play-in', playoffs: second.length ? 'second round' : 'first round', semis: 'conference finals', final: 'finals', regular: '', done: '' }[s.lt!.stage];
    return `NBA: ${s.lt!.stage === 'done' ? 'over' : s.lt!.stage === 'playin' ? name : `${name}, game ${game}`}`;
  }
  if (s.slot === 'lt') return `${ltName()}: ${({ regular: `round ${s.lt!.round} of ${country(s).rounds}`, playoffs: `quarterfinals, game ${s.lt!.round}`, semis: `semifinals, game ${s.lt!.round}`, final: `final, game ${s.lt!.round}`, done: 'over', playin: '' })[s.lt!.stage]}`;
  const el = { regular: `Round ${s.round} of ${ROUNDS}`, playin: 'Play-in', playoffs: `Playoffs, game ${s.round}`, semis: 'Final Four semifinals', final: 'Final', done: 'Season over', offseason: 'Offseason' }[s.stage];
  return s.lt ? `${s.world.competition}: ${el[0].toLowerCase()}${el.slice(1)}` : el;
}
/** Saves a pre-game order, dropping matchups meant for an earlier opponent. */
function setPlan(s: Season, change: (plan: NonNullable<Season['plan']>) => void) {
  const g = myGame(s), plan = (s.plan ??= {});
  const opponent = g && (g.home === s.club ? g.away : g.home);
  if (opponent && plan.opponent !== opponent) Object.assign(plan, { opponent, matchups: {}, double: '' });
  change(plan);
}

function friendlies(s: Season) {
  if (!D.preseason(s)) return '';
  const done = s.economy.friendlies ?? [];
  return `<div class="card"><h3>Preseason friendlies</h3><p>Up to ${D.MAX_FRIENDLIES}. They earn ticket money and tell you more about the opponent.</p>`
    + done.map(f => `<div class="row"><span>${tag(f.club)}</span><b>${f.us}-${f.them}</b></div>`).join('')
    + (done.length < D.MAX_FRIENDLIES ? `<select id="opponent" aria-label="Friendly opponent">${s.world.clubs.filter(c => c.id !== s.club && !done.some(f => f.club === c.id)).map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join('')}</select><button class="ghost" data-act="friendly">Play friendly</button>` : '') + `</div>`;
}

function lastGame() {
  const [h, a] = last!.teams;
  const q = (t: TeamResult) => `<tr><th>${tag(t.clubId)}</th>${t.quarters.map(x => `<td>${x}</td>`).join('')}<td class="final">${t.score}</td></tr>`;
  const show = current('box', ['home', 'away', 'plays']);
  return scroll(q(h) + q(a)) + seg('box', [['home', esc(club(h.clubId).short)], ['away', esc(club(a.clubId).short)], ['plays', 'Play-by-play']])
    + (show === 'plays' ? `<ul>${last!.events.map(e => `<li><span>${when(e.period, e.clock)}</span><span>${esc(e.text)}</span><b>${e.score[0]}-${e.score[1]}</b></li>`).join('')}</ul>` : box(show === 'home' ? h : a));
}

function pressCard(s: Season) {
  const q = P.question(s);
  if (!q) return '';
  return `<div class="card"><small>Press conference</small><h3>${esc(q.text)}</h3>`
    + q.answers.map((a, i) => `<button class="ghost" data-press="${i}">${esc(a.text)}<br><small>${esc(a.hint)}</small></button>`).join('') + `</div>`;
}

/** The assistant's notes on the next opponent. */
function opponentCard(s: Season, id: string) {
  const { star, weakest, advice } = preview(s, id);
  const done = (set: object) => Object.entries(set).every(([k, v]) => (s.tactics as unknown as Record<string, unknown>)[k] === v);
  return `<div class="card"><small>Opponent report: ${esc(club(id).name)}</small><p>Watch ${pname(star)}. ${pname(weakest)} is the one to attack.</p>`
    + advice.map(a => `<p>${esc(a.text)}</p>` + (done(a.set) ? `<p><small>${esc(a.label)}: in your plan.</small></p>` : `<button class="ghost" data-advice='${JSON.stringify(a.set)}'>Use ${esc(a.label.toLowerCase())}</button>`)).join('') + `</div>`;
}

function home(s: Season) {
  if (s.stage === 'offseason') return summer(s);
  const next = nextFixture(s), g = next?.game, row = table_(s), pos = row.findIndex(r => r.id === s.club) + 1, me = row[pos - 1], e = s.economy;
  const top = last ? seg('home', [['now', 'Overview'], ['last', 'Last game']]) : '';
  if (last && current('home', ['now', 'last']) === 'last') return top + lastGame();
  const about = !next || next.slot === s.slot ? stageName(s) : { el: s.world.competition, ec: 'EuroCup', cl: 'Champions League', lt: ltName(), cup: cupName() }[next.slot];
  let html = `<div class="card"><small>${dayName(today(s))} · ${esc(about)}</small>`;
  if (e.fired) html += `<h3>The board has fired you</h3><p>Results fell too far below the goal: ${M.GOALS[e.goal].toLowerCase()}.</p><button data-act="offseason">Look for a new job</button>`;
  else if (finished(s)) html += [[s.world.competition, s.champion], [ltName(), s.lt?.champion], [cupName(), s.cup?.champion], ['EuroCup', s.ec?.champion], ['Champions League', s.cl?.champion]].filter(([, id]) => id).map(([n, id]) => `<div class="row"><span>${esc(n!)} champions</span><b>${tag(id!)}</b></div>`).join('') + `<button data-act="offseason">Go to the offseason</button>`;
  else {
    const ready = gameToday(s), when = next?.date, wait = when ? Math.round((when - today(s)) / DAY) : 0;
    html += g ? `<div class="match"><div>${badge(g.home)}<b>${esc(club(g.home).name)}</b></div><em>vs</em><div>${badge(g.away)}<b>${esc(club(g.away).name)}</b></div></div>` : '<h3>No game coming up</h3>';
    html += ready ? `<div class="pair"><button data-act="coach">Coach live</button><button class="ghost" data-act="play">Instant result</button></div>`
      : g ? `<p>Game ${wait === 1 ? 'tomorrow' : `in ${wait} days`}.</p>` : '';
    // On a game day there is only somewhere to go if the assistant may play it.
    html += (sim ? '<button data-act="stop">■ Stop</button>' : ready && !autoGames ? ''
        : `<div class="pair"><select id="span" aria-label="How far to go">${Object.entries(SPANS).map(([k, v]) => `<option value="${k}"${k === span ? ' selected' : ''}>${v[0]}</option>`).join('')}</select><button data-act="sim">Continue ▸</button></div>`)
      + `<label class="check"><input type="checkbox" id="auto"${autoGames ? ' checked' : ''}> Assistant plays my games</label>`
      + (simNote ? `<p class="warn" role="status">${esc(simNote)}</p>` : '');
  }
  html += `</div>` + (ui.flash ? `<p class="card" role="status">${esc(ui.flash)}</p>` : '') + (g && !e.fired ? opponentCard(s, g.home === s.club ? g.away : g.home) : '') + pressCard(s) + complaints(s).slice(0, 2).map(p => `<div class="card"><h3>${pname(p)} wants to talk</h3><p>His mood is ${mood(morale(s, p.id)).toLowerCase()}: about ${Math.round(recentMinutes(s, p))} minutes a game, as a ${roleOf(s, p)} player he expects ${Math.round(expectedMinutes(s, p))}.</p>${talkButtons(s, p)}</div>`).join('') + (T.talks(s).some(T.yourMove) ? `<div class="card"><h3>Talks waiting for you</h3><button data-deals="1">Open talks</button></div>` : '') + bids(s) + friendlies(s);
  if (last) {
    const [h, a] = last.teams, won = (h.clubId === s.club) === (h.score > a.score);
    html += `<button class="ghost" data-sub="home:last" style="margin:0 0 10px">Last game: <b class="${won ? 'won' : 'lost'}">${won ? 'W' : 'L'}</b> ${esc(club(h.clubId).short)} ${h.score}–${a.score} ${esc(club(a.clubId).short)}</button>`;
  }
  const lt = s.lt && primary(s) === 'el' && inLeague(s)(s.world.clubs.find(c => c.id === s.club)!) ? ltStandings(s) : undefined, li = lt?.findIndex(x => x.id === s.club) ?? -1;
  html += `<div class="stats"><div><b>${me.w}-${me.l}</b><small>Record</small></div><div><b>${pos}</b><small>Place</small></div><div><b class="${e.confidence < 25 ? 'lost' : ''}">${Math.round(e.confidence)}%</b><small>Board</small></div><div><b class="${e.cash < 0 ? 'lost' : ''}">${M.money(e.cash)}</b><small>Cash</small></div></div>`;
  if (lt) html += `<p><small>${ltName()}: ${lt[li].w}-${lt[li].l}, place ${li + 1} · Board goal: ${M.GOALS[e.goal].toLowerCase()}</small></p>`;
  else html += `<p><small>Board goal: ${M.GOALS[e.goal].toLowerCase()}</small></p>`;
  if (e.news.length) html += `<p><small>Latest: ${esc(e.news[0])}</small> <button class="link" data-tab="inbox">Inbox ▸</button></p>`;
  return `<div class="cols"><div>${top}${html}</div><div>${standingsNear(s, 7)}</div></div>`;
}

function summer(s: Season) {
  const k = s.career, h = k.history[0], fired = s.economy.fired;
  const expiring = M.roster(s).filter(p => s.economy.contracts[p.id].years <= 0);
  const staying = M.roster(s).length - expiring.length;
  let html = `<div class="card"><small>Offseason ${k.year}</small>` + (ui.flash ? `<p role="status">${esc(ui.flash)}</p>` : '') + k.report.map(r => `<p>${esc(r)}</p>`).join('') + `</div>` + bids(s) + (T.talks(s).length && !fired ? `<h2>Talks</h2>` + talkList(s) : '') + (T.talks(s).some(T.waiting) && !fired ? '<button data-act="summerday">Next day ▸</button>' : '') + (s.draft && !fired ? draftView(s) : '')
    + `<h2>Awards</h2>` + scroll([['Champion', h.champion ? club(h.champion).name : '—'], ['MVP', h.mvp], ['Top scorer', h.scorer], ['Best defender', h.defender ?? '—'], ['Best young player', h.young]].map(([t, v]) => `<tr><th>${t}</th><td>${esc(v)}</td></tr>`).join(''));
  if (h.five) html += `<h2>All-League Five</h2>` + scroll(h.five.map((n, i) => `<tr><th>${['PG','SG','SF','PF','C'][i]}</th><td>${esc(n)}</td></tr>`).join(''));
  if (k.offers.length) html += `<h2>Job offers</h2>` + k.offers.map(id => `<button class="ghost" data-job="${id}">Take the job: ${dot(club(id))}</button>`).join('');
  if (fired) return html + (k.offers.length ? '' : `<button data-act="restart">Start a new career</button>`);
  html += `<h2>Expiring contracts</h2><p>Tap a name to offer a new deal. Anyone unsigned leaves when the season starts.</p>`
    + (expiring.length ? scroll(expiring.map(p => `<tr><th>${pname(p)}</th><td>${p.age} y</td><td>${chip(overall(p))}</td><td>${k.refused.includes(p.id) ? 'Leaving' : 'Unsigned'}</td><td>${s.economy.contracts[p.id].option ? `<button class="ghost" data-option="${p.id}">Use option</button>` : ''}</td></tr>`).join('')) : '<p>Nobody is waiting for a contract.</p>');
  if (onClock(s)) return html + '<p>Make your draft picks to start the next season.</p>';
  return html + `<p>${staying} players under contract. You need at least ${M.MIN_ROSTER}; 12 is safer. Open places up to 12 are filled with the best players your budget allows.</p><button data-act="next">Start the ${k.year + 1} season</button>`;
}

function draftView(s: Season) {
  const d = s.draft!, mine = d.picks.map((p, i) => ({ ...p, pick: i + 1 })).filter(p => p.club === s.club);
  let html = `<h2>NBA draft</h2>`;
  if (mine.length) html += scroll(mine.map(p => `<tr><th>Pick ${p.pick}</th><td>${esc(p.name)}</td></tr>`).join(''));
  if (!onClock(s)) return html + `<p>The draft is over. First pick: ${esc(d.picks[0].name)} (${esc(club(d.picks[0].club).short)}).</p>`;
  const best = [...d.pool].sort((a, b) => overall(b) + b.hidden.potential * 0.6 - overall(a) - a.hidden.potential * 0.6).slice(0, 12);
  return html + `<p>You are on the clock with pick ${d.at + 1} of ${d.order.length}. Potential runs from A (star) to E.</p>`
    + scroll(head('<th>Prospect</th><td>Age</td><td>OVR</td><td>Pot</td><td></td>') + best.map(p => `<tr><th>${esc(p.name)} <small>${p.pos}</small></th><td>${p.age}</td><td>${chip(overall(p))}</td><td>${grade(p)}</td><td><button data-draft="${p.id}">Draft</button></td></tr>`).join(''))
    + '<button class="ghost" data-draft="">Let the scouts pick</button>';
}

// The club open in the name editor; 'fa' is the free agents.

function editor() {
  const clubs = [...db.clubs].sort((a, b) => a.name.localeCompare(b.name));
  ui.editing ||= season?.club ?? clubs[0].id;
  const c = db.clubs.find(x => x.id === ui.editing), players = c ? c.players : db.freeAgents;
  const option = (id: string, label: string) => `<option value="${id}"${id === ui.editing ? ' selected' : ''}>${esc(label)}</option>`;
  return `<h2>Edit names</h2><div class="card"><label>Club<select id="edit-club">${clubs.map(x => option(x.id, x.name)).join('')}${option('fa', 'Free agents')}</select></label>`
    + (c ? `<div class="grid"><label>Club name<input type="text" id="edit-name" maxlength="40" value="${esc(c.name)}"></label>`
      + `<label>Short name<input type="text" id="edit-short" maxlength="4" value="${esc(c.short)}"></label>`
      + `<label>Colour<input type="color" id="edit-color" value="${esc(c.color)}"></label></div>` : '')
    + `<div class="grid">${players.map(p => `<label>${p.pos}, ${p.age}<input type="text" data-name="${p.id}" maxlength="40" value="${esc(p.name)}"></label>`).join('')}</div>`
    + `<button data-act="saveNames">Save names</button></div>`;
}
function saveNames() {
  const value = (id: string) => (document.getElementById(id) as HTMLInputElement).value;
  const players = Object.fromEntries([...document.querySelectorAll<HTMLInputElement>('input[data-name]')].map(i => [i.dataset.name!, i.value]));
  const r = N.editNames(base, pack, { club: ui.editing === 'fa' ? undefined : { id: ui.editing, name: value('edit-name'), short: value('edit-short'), color: value('edit-color') }, players });
  nameNote = [r.error ?? (setNames(r.pack) ? 'Names saved.' : 'Saved for now, but this device could not store them.')];
}

function names() {
  return `<button class="ghost" data-act="closeNames">← Back</button><h2>Custom names</h2>
    <p>Rename the league, clubs and players. Copy the template into a spreadsheet, change the names, keep the ids, and import it. Lines you delete keep their default names.</p>`
    + (nameNote.length ? `<div class="card" role="status">${nameNote.map(esc).join('<br>')}</div>` : '')
    + `<button class="ghost" data-act="copy">Copy template</button>
    <label>Import a CSV file<input type="file" id="file" accept=".csv,.txt,text/csv,text/plain"></label>
    <label>Or paste it here<textarea id="paste" rows="8" spellcheck="false" placeholder="type,id,name,short,color"></textarea></label>
    <button data-act="import">Import pasted names</button>`
    + (pack ? `<button class="ghost" data-act="defaults">Restore default names</button>` : '') + editor();
}


/** Where the latest step's events begin, and the game as it was just before it. */
let lastStep = 0;
function stopWatching() { ui.watching = false; }
/** What the court needs to act out the latest step. */
function courtStep(): Step {
  const v = ui.coach!.match.view(), before = ui.boardBefore ?? v, plays = ui.coach!.match.events.slice(lastStep);
  const named = new Set(plays.flatMap(e => [e.act?.p, e.act?.o]).filter(Boolean));
  const team = (i: 0|1): CourtTeam => {
    const all = v.sides[i].players, was = new Set(before.sides[i].players.filter(p => p.on).map(p => p.id));
    const five = all.filter(p => was.has(p.id));
    // Someone who came on during the step and had a part in it takes a place.
    for (const p of all) if (named.has(p.id) && !was.has(p.id)) {
      const at = five.findIndex(q => !named.has(q.id) && q.pos === p.pos), out = at >= 0 ? at : five.findIndex(q => !named.has(q.id));
      if (out >= 0) five[out] = p;
    }
    return { color: club(v.sides[i].clubId).color, five, tactics: v.sides[i].tactics };
  };
  return { teams: [team(0), team(1)], plays, half: before.period > 2 ? 2 : 1 };
}
/** Draws the court into the page, if the court is what is being looked at. */
function mountCourt() {
  const slot = document.getElementById('court-slot');
  if (!slot || !ui.coach) return;
  const v = ui.coach.match.view(), events = ui.coach.match.events, fresh = events.slice(lastStep);
  const latest = fresh.length ? fresh : events.slice(-1);
  const line = !latest.length ? 'Press Watch or Next play to tip off.' : animating() ? when(latest[0].period, latest[0].clock) : `${when(latest[0].period, latest[0].clock)} · ${latest.map(e => e.text).join('. ')}`;
  const team = (i: 0|1): CourtTeam => ({ color: club(v.sides[i].clubId).color, five: v.sides[i].players.filter(p => p.on), tactics: v.sides[i].tactics });
  showCourt(slot, [team(0), team(1)], line);
}
/** Acts out the latest step, then carries on if the game is being watched. */
function act_out() {
  const period = ui.boardBefore?.period;
  playCourt(courtStep(), () => {
    if (!season?.live || !ui.coach || screen !== 'game') { ui.watching = false; return; }
    const v = ui.coach.match.view();
    if (v.done || v.period !== period) ui.watching = false;
    if (ui.watching) watch();
    else if (current('live', ['court', 'feed', 'subs', 'timeout', 'tactics', 'match']) === 'court') render();
  });
}
/** Plays the game out a possession at a time until the quarter ends. */
function watch() {
  if (!season?.live || !ui.coach || screen !== 'game') return stopWatching();
  ui.watching = true;
  // A step that only burns clock shows nothing, so this moves on until something happens.
  advance('play');
  act_out(); save(); render();
}

/** Sends a coaching command and remembers it, so the game can be restored later. */
function command(cmd: Command, fail: string) {
  if (!season?.live || !ui.coach) return;
  ui.liveNote = ui.coach.match.apply(ui.coach.side, cmd) ? '' : fail;
  if (!ui.liveNote) season.live.actions.push({ at: ui.coach.match.steps, cmd });
}
function advance(to: string) {
  if (!season?.live || !ui.coach) return;
  const m = ui.coach.match, start = m.view(), events = m.events.length;
  ui.liveNote = '';
  lastStep = events; ui.boardBefore = start;
  while (!m.done) {
    lastStep = m.events.length; ui.boardBefore = m.view();
    m.step();
    const v = m.view();
    if (to === 'play' && m.events.length > events) break;
    if (to !== 'end' && v.period !== start.period) break;
    if (to === 'two' && start.clock - v.clock >= 120) break;
  }
  season.live.at = m.steps;
  ui.draft = undefined;
}
if (season?.live) { ui.coach = liveMatch(season); if (!ui.coach) delete season.live; }

function menu() {
  const mine = season && club(season.club);
  return `<div class="start"><div class="title"><span class="ball"></span><h1>Basketball Manager</h1><p>Run a club, coach the games, build a dynasty.</p></div><div class="choices">`
    + (menuNote ? `<p class="warn" role="status">${esc(menuNote)}</p>` : '')
    + (season && mine ? `<button data-act="resume">Continue<small>${esc(mine.name)} · ${esc(stageName(season))}</small></button>` : '')
    + `<button class="${season ? 'ghost' : ''}" data-act="newgame">New career</button><button class="ghost" data-act="load">Load game</button></div></div>`
    + `<button class="gear" data-act="settings" aria-label="Settings">${GEAR}</button>`;
}

const GEAR = `<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9" stroke-width="3" stroke-linecap="butt" stroke-dasharray="3.53 3.54"/><circle cx="12" cy="12" r="6.5"/><circle cx="12" cy="12" r="2.5"/></svg>`;

function settings() {
  return `<div class="narrow"><button class="ghost back" data-act="menu">← Main menu</button><h1>Settings</h1><div class="card"><h2>Names</h2><p>Import your own club and player names.</p><button class="ghost" data-act="names">Custom names</button></div>`
    + `<div class="card"><h2>Coach reputation</h2>${rulesSelect(currentRules()) + '<p>Where reputation locks clubs. Applies to your current career and new ones.</p>'}</div></div>`;
}

/** The save and load screens: the same five slots, with different buttons. */
function slotScreen(saving: boolean) {
  return `<div class="narrow"><button class="ghost back" data-act="${saving ? 'resume' : 'menu'}">← ${saving ? 'Back to the game' : 'Main menu'}</button><h1>${saving ? 'Save game' : 'Load game'}</h1>`
    + (slotNote ? `<p class="card" role="status">${esc(slotNote)}</p>` : '')
    + Slots.list().map((info, i) => `<div class="card slot"><div><b>${info ? esc(info.club) : `Slot ${i + 1}`}</b><small>${info ? `${esc(info.stage)}<br>Saved ${esc(info.saved)}` : 'Empty'}</small></div>`
      + (saving ? `<button data-save="${i + 1}">${info ? 'Overwrite' : 'Save'}</button>` : info ? `<button data-load="${i + 1}">Load</button>` : '')
      + (info ? `<button class="ghost" data-erase="${i + 1}">Delete</button>` : '') + `</div>`).join('')
    + (saving ? `<div class="card"><h2>Career file</h2><p>A copy you can keep elsewhere or move to another device.</p><button class="ghost" data-act="export">Export career</button></div>`
      : `<div class="card"><label>Load a career file<input type="file" id="save-file" accept=".json,application/json"></label></div>`) + `</div>`;
}

async function saveTo(n: number) {
  if (!season) return;
  const done = await Slots.write(n, { club: club(season.club).name, stage: stageName(season), saved: new Date().toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }) }, JSON.stringify({ season, last }));
  slotNote = done ? `Saved in slot ${n}.` : 'There is no room left on this device. Delete an old save and try again.';
  render();
}

async function loadFrom(n: number) {
  const raw = await Slots.load(n);
  try {
    const v = readSave(db, raw ?? '');
    adopt(v.season, v.last);
    screen = 'game'; save(); keepBackup();
  } catch (e) { slotNote = e instanceof Error ? e.message : 'That save could not be read.'; }
  render(); scrollTo(0, 0);
}

/** Days pass one at a time until the chosen span is over, something happens or you stop it. */
const SPANS: Record<string, [string, number]> = { game: ['Until next game', 400], week: ['One week', 7], day: ['One day', 1], month: ['One month', 30], season: ['Rest of the season', 999] };
/** Whether the assistant plays your games while the days pass. */
let autoGames = false;
try { autoGames = localStorage.getItem('bm-auto') === '1'; } catch { /* not remembered */ }
/** What happened on the way. */
const tally = (x: { won: number; lost: number }) => (x.won + x.lost ? `Your assistant played ${x.won + x.lost}: ${x.won} won, ${x.lost} lost.` : '');
let sim: { timer: number; left: number; won: number; lost: number } | undefined, span = 'game', simNote = '';
function stopSim() { if (sim) clearTimeout(sim.timer); sim = undefined; }
function startSim() {
  if (!season) return;
  stopSim(); simNote = ''; ui.flash = '';
  if (season.lineup.starters.length !== 5) { tab = 'team'; render(); return; }
  sim = { timer: 0, left: SPANS[span][1], won: 0, lost: 0 };
  tick();
}
function tick() {
  if (!season || !sim || screen !== 'game') return stopSim();
  const run = sim, mine = season.club;
  const why = advanceDay(season, autoGames && season.lineup.starters.length === 5 ? r => {
    const [h, a] = r.teams;
    if ((h.clubId === mine) === (h.score > a.score)) run.won++; else run.lost++;
    last = r;
    // "Until next game" means just that one.
    if (span === 'game') run.left = 1;
  } : undefined);
  sim.left--;
  save();
  if (why || sim.left <= 0) { simNote = [why, tally(run)].filter(Boolean).join('. '); sim = undefined; if (why) { tab = 'home'; sub.home = 'now'; ui.open = undefined; } }
  else sim.timer = window.setTimeout(tick, autoGames ? 200 : 450);
  if (!sim) keepBackup();
  render();
}

/** A new career starts with the coach, on a list of clubs from his own country when there is one. */
function newCoach() {
  if (season?.career.coach) career.profile = { ...season.career.coach };
  career.rules = currentRules();
  screen = 'coach'; newPicker();
  career.league = career.profile.nat in NATIONS ? career.profile.nat : career.league;
}
function render() {
  app.classList.remove('shell');
  if (screen === 'game' && season?.live && ui.coach) {
    const html = liveScreen(season, ui.coach.match.view(), ui.coach.side), cut = html.indexOf('<div class="seg"');
    app.innerHTML = `<div class="livecols"><div>${html.slice(0, cut)}</div><div>${html.slice(cut)}</div></div>`;
    mountCourt();
    return;
  }
  if (naming) { app.innerHTML = names(); return; }
  if (screen === 'menu') { app.innerHTML = menu(); return; }
  if (screen === 'settings') { app.innerHTML = settings(); return; }
  if (screen === 'load' || (screen === 'save' && season)) { app.innerHTML = slotScreen(screen === 'save'); return; }
  if (screen === 'coach') { app.innerHTML = coachScreen(); return; }
  if (screen === 'clubs' || !season) {
    app.innerHTML = picker();
    return;
  }
  const views = { home, team: (s: Season) => team(s, ui.flash), market, finances, table: (s: Season) => table(s) + rules(s), games, inbox, leaders, history };
  const labels: Record<string, string> = { home: 'Home', team: 'Squad', market: 'Market', games: 'Calendar', inbox: 'Inbox', table: 'Tables', finances: 'Club', leaders: 'Leaders', history: 'History' };
  const main = ['home', 'team', 'market', 'games'];
  const p = ui.open ? M.findPlayer(season, ui.open) : undefined, mine = club(season.club), g = season.stage === 'offseason' || finished(season) || season.economy.fired ? undefined : nextFixture(season)?.game;
  const item = (k: string, cls = '') => `<button class="${cls}" data-tab="${k}"${k === tab ? ' aria-current="page"' : ''}>${labels[k]}</button>`;
  // The header button moves the days on, or takes you to the match waiting on the home screen.
  const onward = season.stage === 'offseason' || finished(season) || season.economy.fired ? ''
    : sim ? '<button data-act="stop">■ Stop</button>'
    : tab === 'home' && !p ? '' : gameToday(season) ? '<button data-tab="home">Match ▸</button>' : '<button data-act="sim">Continue ▸</button>';
  const date = g ? `${dayName(today(season))} · ${gameToday(season) ? 'today' : 'next'}: ${club(g.home === season.club ? g.away : g.home).short}` : stageName(season);
  app.classList.add('shell');
  app.innerHTML = `<header class="top" style="--club:${mine.color}">${badge(mine.id)}<div><b>${esc(mine.name)}</b><small>${esc(date)}</small></div>${onward}</header>`
    + `<nav>${Object.keys(labels).map(k => item(k, main.includes(k) ? '' : 'more')).join('')}<button class="phone" data-more="1"${!main.includes(tab) ? ' aria-current="page"' : ''} aria-expanded="${more}">More</button><button class="more" data-act="save">Save game</button><button class="more" data-act="menu">Main menu</button></nav>`
    + (more ? `<div class="sheet">${Object.keys(labels).filter(k => !main.includes(k)).map(k => item(k)).join('')}<button data-act="save">Save game</button><button data-act="menu">Main menu</button></div>` : '') + `<div class="page">`
    + (note ? `<p class="warn">${note}</p>` : '') + (p ? player(season, p) : ui.squad ? squadPage(season, ui.squad) : views[tab as keyof typeof views](season))
    + `</div>`;
}

let confirmQuit = false;
app.addEventListener('click', e => {
  const b = (e.target as HTMLElement).closest('button'); if (!b) return;
  const { club: pick, tab: to, act, player: who, squad: look, job, sell, keep, month, sub: section, pos, counter, deals, mood: chat, hire: staffPick, promote: up, drop, press: reply, ask, build, price, sponsor: deal, loan } = b.dataset;
  // Any button stops the days passing.
  const wasSimming = !!sim, stopped = sim; stopSim();
  const wasWatching = ui.watching; stopWatching();
  if (act === 'pause') { render(); return; }
  if (act === 'export') { void exportSave(); return; }
  if (act === 'watch') { if (!wasWatching) { sub.live = 'court'; if (animating()) { ui.watching = true; render(); } else watch(); } return; }
  if (act === 'stop') { if (sim === undefined && wasSimming) simNote = tally(stopped!); render(); return; }
  if (act === 'sim') { if (!wasSimming) startSim(); return; }
  if (b.dataset.more) { more = !more; render(); return; }
  if (deals) { tab = 'market'; sub.market = 'talks'; ui.open = undefined; ui.flash = ''; render(); scrollTo(0, 0); return; }
  const { save: saveSlot, load: loadSlot, erase } = b.dataset;
  // Anything that would throw progress or a save away takes a second tap.
  const unsure = () => { if (b.dataset.sure !== undefined) return false; b.dataset.sure = ''; b.textContent = 'Tap again'; return true; };
  if (saveSlot) { if (b.textContent === 'Overwrite' && unsure()) return; b.disabled = true; void saveTo(Number(saveSlot)); return; }
  if (loadSlot) { if (season && unsure()) return; b.disabled = true; void loadFrom(Number(loadSlot)); return; }
  if (erase) { if (unsure()) return; Slots.remove(Number(erase)); slotNote = ''; render(); return; }
  if (act === 'newgame') { newCoach(); render(); scrollTo(0, 0); return; }
  if (act === 'profile' || act === 'clubs') { screen = act === 'profile' ? 'coach' : 'clubs'; render(); scrollTo(0, 0); return; }
  if (act === 'menu' || act === 'resume' || act === 'save' || act === 'load' || act === 'settings') {
    screen = act === 'menu' ? 'menu' : act === 'resume' ? 'game' : act; slotNote = '';
    more = false; confirmQuit = false; ui.open = undefined; ui.flash = ''; render(); scrollTo(0, 0); return;
  }
  if (pick) {
    career.club = pick; render();
    // Held upright, the club card sits above the list.
    document.querySelector('.preview')?.scrollIntoView({ block: 'nearest' }); return;
  }
  if (b.dataset.start && season && !season.economy.fired && b.dataset.sure === undefined) { b.dataset.sure = ''; b.textContent = 'Tap again to replace your career'; return; }
  if (to || who || act === 'next' || act === 'offseason') window.scrollTo(0, 0);
  if (to) more = false;
  if (section) { const [key, id] = section.split(':'); sub[key] = id; if (key === 'speed') { setSpeed(Number(id)); if (wasWatching) ui.watching = true; } render(); return; }
  if (pos) { ui.posFilter = pos; render(); return; }
  if ((chat || staffPick) && season) {
    const [first, second] = (chat ?? staffPick)!.split(':');
    ui.flash = (chat ? talk(season, second, first as 'promise' | 'explain') : hire(season, first as StaffRole, second)).text;
    save(); render(); return;
  }
  if (season && up) { ui.flash = A.promote(season, up).text; save(); render(); return; }
  if (season && drop) {
    if (b.textContent !== 'Tap again') { b.textContent = 'Tap again'; return; }
    A.release(season, drop); ui.flash = ''; save(); render(); return;
  }
  if (season && reply) { ui.flash = P.answer(season, Number(reply)).text; save(); render(); return; }
  if (season && (price || deal || loan)) { ui.flash = (price ? B.setPrice(season, Number(price)) : deal ? B.sign(season, deal as B.Sponsor) : B.borrow(season)).text; save(); render(); return; }
  if (season && build) { ui.flash = Fac.upgrade(season, build as Fac.Facility).text; save(); render(); return; }
  if (season && ask) { ui.flash = P.askBoard(season, ask as P.Ask).text; save(); render(); return; }
  if (month) { ui.calMonth = (ui.calMonth ?? 0) + Number(month); render(); return; }
  if (to) ui.calMonth = undefined;
  if (season && (sell || keep || counter)) {
    const id = (sell || keep || counter)!, price = () => Number((document.getElementById(`ask-${id}`) as HTMLInputElement).value);
    ui.flash = T.answerOffer(season, id, counter ? price() : sell ? 'accept' : 'reject').text; save(); render(); return;
  }
  if (job && season) { C.takeJob(season, job); ui.flash = `You are now the coach of ${club(job).name}.`; last = undefined; save(); render(); scrollTo(0, 0); return; }
  if (season && act === 'coach') {
    if (season.lineup.starters.length !== 5) tab = 'team';
    else { season.live = { v: 9, at: 0, actions: [] }; ui.coach = liveMatch(season); ui.draft = undefined; ui.liveNote = ''; sub.live = 'court'; lastStep = 0; resetCourt(); if (!ui.coach) delete season.live; }
    save(); render(); scrollTo(0, 0); return;
  }
  if (season && b.dataset.advice) { Object.assign(season.tactics, JSON.parse(b.dataset.advice)); ui.flash = 'Tactics changed.'; save(); render(); return; }
  if (season && b.dataset.draft !== undefined) { ui.flash = draftPick(season, b.dataset.draft || undefined).text; save(); render(); return; }
  if (season?.live && ui.coach) {
    const { go, talk } = b.dataset;
    if (go === 'play') { advance(go); act_out(); }
    else if (go) { advance(go); skipCourt(courtStep()); }
    else if (b.dataset.speech) command({ t: 'speech', tone: b.dataset.speech as Tone }, 'You have had your say for this half.');
    else if (talk) command({ t: 'timeout', talk: talk as Talk }, 'No timeout available now.');
    else if (act === 'sub') { if (ui.draft) command({ t: 'five', ids: [...ui.draft] }, 'Pick exactly five players.'); if (!ui.liveNote) ui.draft = undefined; }
    else if (act === 'assist') { command({ t: 'auto' }, ''); ui.draft = undefined; }
    else if (act === 'confirm') { last = playToday(season, ui.coach.match.result()) ?? last; ui.coach = undefined; tab = 'home'; sub.home = 'last'; scrollTo(0, 0); }
    save(); render(); return;
  }
  if (act === 'names' || act === 'closeNames') { naming = act === 'names'; nameNote = []; render(); scrollTo(0, 0); return; }
  if (act === 'import') { importText((document.getElementById('paste') as HTMLTextAreaElement).value); return; }
  if (act === 'defaults') { setNames(undefined); nameNote = ['Default names restored.']; render(); return; }
  if (act === 'saveNames') { saveNames(); render(); scrollTo(0, 0); return; }
  if (act === 'copy') {
    const template = N.exportNames(N.namedDatabase(base, pack));
    const manual = () => { const box = document.getElementById('paste') as HTMLTextAreaElement; box.value = template; box.select(); };
    navigator.clipboard?.writeText(template).then(() => { b.textContent = 'Copied'; }, manual) ?? manual();
    return;
  }
  if (who && season) { ui.open = who; more = false; ui.flash = ''; sub.player = T.talkFor(season, who) ? 'contract' : 'ratings'; ui.offerRole = T.talkFor(season, who)?.want?.role ?? 'rotation'; ui.offerYears = undefined; render(); scrollTo(0, 0); return; }
  if (look && season) { ui.squad = look; ui.open = undefined; ui.flash = ''; more = false; render(); scrollTo(0, 0); return; }
  // Back from a player returns to the squad you were looking through.
  if (act === 'back' && !ui.open) ui.squad = undefined;
  if (to) ui.squad = undefined;
  if (to || act === 'back') { ui.open = undefined; ui.flash = ''; }
  if (b.dataset.start && career.preview) { K.hire(career.preview, { ...career.profile, name: career.profile.name.trim() || 'Coach' }, career.rules); setSeason(career.preview); career.preview = undefined; last = undefined; ui.coach = undefined; tab = 'home'; screen = 'game'; save(); keepBackup(); }
  else if (to) tab = to;
  else if (act === 'back') { render(); return; }
  else if (!season) return;
  else if (act === 'restart') { newCoach(); scrollTo(0, 0);
  } else if (act === 'offseason') { ui.flash = ''; C.startOffseason(season); }
  else if (act === 'next') {
    if (T.talks(season).some(x => x.stage !== 'closed') && b.dataset.sure === undefined) { b.dataset.sure = ''; b.textContent = 'Tap again: unanswered talks will end'; return; }
    ui.flash = ''; if (C.startNextSeason(season, db)) last = undefined; }
  else if (act === 'hurt' && ui.open) { const i = season.career.injuries[ui.open]; if (i?.knock) i.playHurt = !i.playHurt; }
  else if (act === 'trade') {
    const reply = T.proposeTrade(season, ui.swap.with, [...ui.swap.give], [...ui.swap.get]);
    ui.flash = reply.text;
    if (reply.ok) { ui.swap.give.clear(); ui.swap.get.clear(); }
  }
  else if (act?.startsWith('play-') && ui.open) ui.flash = retrain(season, ui.open, act.slice(5) as Position).text;
  else if (act === 'list' && ui.open) ui.flash = toggleListed(season, ui.open).text;
  else if (b.dataset.cover && ui.open) ui.flash = X.signCover(season, ui.open, b.dataset.cover).text;
  else if (b.dataset.option) ui.flash = X.useOption(season, b.dataset.option).text;
  else if (act === 'auto') season.lineup = M.autoLineup(season);
  else if (act === 'offer' && ui.open) {
    const val = (id: string) => Math.round(Number((document.getElementById(id) as HTMLInputElement).value));
    const nba = (document.getElementById('nba') as HTMLInputElement).checked;
    ui.flash = T.propose(season, ui.open, { salary: val('salary'), years: val('years'), role: ui.offerRole, bonus: val('bonus'), signing: val('signing'), raise: val('raise') || undefined, nba,
      option: (document.getElementById('option') as HTMLInputElement).checked || undefined, release: val('release') ? val('release') * val('salary') : undefined }).text;
    ui.offerYears = undefined;
  } else if (act === 'meet' && ui.open) { const want = T.talkFor(season, ui.open)?.want; if (want) ui.flash = T.propose(season, ui.open, want).text;
  } else if (act === 'bid' && ui.open) ui.flash = T.bid(season, ui.open, Number((document.getElementById('fee') as HTMLInputElement).value)).text;
  else if (act === 'withdraw' && ui.open) ui.flash = T.withdraw(season, ui.open).text;
  else if (act === 'summerday') { const said = summerDay(season); ui.flash = said.join(' ') || 'A day passes.';
  } else if (act === 'release' && ui.open) {
    if (!confirmQuit) { confirmQuit = true; b.textContent = 'Tap again to release him'; return; }
    ui.flash = M.release(season, ui.open).text;
  } else if (act === 'loanOut' && ui.open) ui.flash = T.offerOnLoan(season, ui.open).text;
  else if (act === 'loanIn' && ui.open) ui.flash = T.askLoan(season, ui.open, Number((document.getElementById('share') as HTMLSelectElement).value)).text;
  else if (act === 'friendly') ui.flash = D.friendly(season, (document.getElementById('opponent') as HTMLSelectElement).value).text;
  else if (act === 'shortlist' && ui.open) ui.flash = M.toggleShortlist(season, ui.open).text;
  else if (act === 'scout' && ui.open) ui.flash = M.toggleScout(season, ui.open).text;
  else if (act === 'play') {
    if (season.lineup.starters.length !== 5) { tab = 'team'; }
    else { ui.flash = ''; simNote = ''; sub.home = 'now'; tab = 'home'; ui.open = undefined; last = playToday(season) ?? last; }
  }
  confirmQuit = false; save(); render(); if (to || b.dataset.start) scrollTo(0, 0);
});
// Only the list is redrawn while typing, so the search box keeps the cursor.
app.addEventListener('input', e => {
  const el = e.target as HTMLInputElement;
  if (el.id === 'coach-name') { career.profile.name = el.value; return; }
  if (el.id !== 'find') return;
  career.search = el.value;
  document.querySelector('.picks')!.innerHTML = pickList();
});
app.addEventListener('change', e => {
  const el = e.target as HTMLInputElement;
  if (el.id === 'rules') {
    const rules = el.value as K.Rules;
    try { localStorage.setItem(RULES_KEY, rules); } catch { /* it still applies to this career */ }
    if (season) { K.setRules(season, rules); save(); }
    return;
  }
  if (el.id.startsWith('coach-') && el.id !== 'coach-name') {
    const key = el.id.slice(6) as 'age'|'nat'|'background'|'style';
    career.profile = { ...career.profile, [key]: key === 'age' ? Number(el.value) : el.value };
    if (key === 'nat' && el.value in NATIONS) career.league = el.value;
    render(); return;
  }
  if (el.id === 'league') { career.league = el.value; career.search = ''; newPicker(); render(); return; }
  if (el.id === 'edit-club') { ui.editing = el.value; nameNote = []; render(); return; }
  if (el.id === 'save-file') { const f = el.files?.[0]; if (f) void importSave(f); return; }
  if (el.id === 'file') {
    const f = el.files?.[0];
    if (f && f.size > N.MAX_SIZE) { nameNote = ['The file is too large.']; render(); }
    else f?.text().then(importText);
    return;
  }
  if (!season) return;
  if (season.live && ui.coach) {
    const { five, live: key, guard } = el.dataset, me = ui.coach.match.view().sides[ui.coach.side];
    if (five) {
      ui.draft ??= new Set(me.players.filter(p => p.on).map(p => p.id));
      el.checked ? ui.draft.add(five) : ui.draft.delete(five);
    } else if (guard) command({ t: 'matchup', attacker: guard, defender: el.value }, 'That matchup is not possible.');
    else if (key === 'double') command({ t: 'double', id: el.value }, '');
    else if (key === 'goto') command({ t: 'goto', id: el.value }, '');
    else if (key === 'fouling') command({ t: 'fouling', on: el.checked }, '');
    else if (key) command({ t: 'tactics', tactics: { ...me.tactics, [key]: el.value } }, '');
    save(); render(); return;
  }
  if (el.dataset.role) {
    const roles = (season.roles ??= {});
    if (el.value) roles[el.dataset.role] = el.value as Role; else delete roles[el.dataset.role];
    save(); render(); return;
  }
  if (el.dataset.order) {
    const orders = (season.orders ??= {});
    if (el.value) orders[el.dataset.order] = el.value as Order; else delete orders[el.dataset.order];
    save(); render(); return;
  }
  if (el.dataset.plan || el.dataset.preguard) {
    const key = el.dataset.plan, guard = el.dataset.preguard;
    setPlan(season, plan => {
      if (guard) { const list = (plan.matchups ??= {}); if (el.value) list[guard] = el.value; else delete list[guard]; }
      else if (key === 'fouling') plan.fouling = (el as HTMLInputElement).checked;
      else if (key === 'goTo') plan.goTo = el.value;
      else plan.double = el.value;
    });
    save(); render(); return;
  }
  const { tactic, start, min } = el.dataset;
  if (el.id === 'span') { span = el.value; return; }
  if (el.id === 'auto') { stopSim(); autoGames = (el as HTMLInputElement).checked; try { localStorage.setItem('bm-auto', autoGames ? '1' : '0'); } catch { /* not remembered */ } render(); return; }
  if (el.id === 'mission') { const e = season.economy; e.mission = el.value ? { region: el.value, focus: e.mission?.focus ?? 'all' } : undefined; save(); render(); return; }
  if (el.id === 'mission-focus' && season.economy.mission) { season.economy.mission.focus = el.value as Focus; save(); render(); return; }
  if (el.id === 'compare-a' || el.id === 'compare-b') { ui.compare[el.id === 'compare-a' ? 0 : 1] = el.value; render(); return; }
  if (el.id === 'intensity') { season.career.intensity = el.value as C.Intensity; save(); return; }
  if (el.id === 'training') { season.career.training = el.value as C.Focus; save(); return; }
  if (el.id === 'plan' && ui.open) { if (el.value) season.career.plans[ui.open] = el.value as C.Focus; else delete season.career.plans[ui.open]; save(); return; }
  if (el.id === 'academy') { A.setLevel(season, Number(el.value)); save(); render(); return; }
  if (el.id === 'swapWith') { ui.swap = { with: el.value, give: new Set(), get: new Set() }; ui.flash = ''; render(); return; }
  if (el.dataset.trade) {
    const [side, id] = el.dataset.trade.split(':') as ['give'|'get', string];
    if (el.checked) ui.swap[side].add(id); else ui.swap[side].delete(id);
    ui.flash = ''; render(); return;
  }
  if (el.id === 'from') { ui.from = el.value; render(); return; }
  if (el.id === 'role') { ui.offerRole = el.value as M.Role; ui.flash = ''; render(); return; }
  if (el.id === 'years') { ui.offerYears = Number(el.value); ui.flash = ''; render(); return; }
  if (tactic) (season.tactics as unknown as Record<string, string>)[tactic] = el.value;
  else if (start) {
    const s = season.lineup.starters;
    if (!el.checked) season.lineup.starters = s.filter(id => id !== start);
    else if (s.length < 5) s.push(start);
  } else if (min) season.lineup.minutes[min] = Math.max(0, Math.min(48, Math.round(Number(el.value) || 0)));
  else return;
  save(); render();
});
document.getElementById('portrait')?.addEventListener('click', () => document.body.classList.add('portrait-ok'));
void Store.restore(db).then(({ save: v, warning }) => {
  if (v) { setSeason(v.season); last = v.last; keepBackup(); }
  if (warning) { note = warning; menuNote = warning; }
  render();
});
