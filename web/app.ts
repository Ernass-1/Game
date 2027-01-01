import { advanceDay, playToday, gameToday, today, DAY , summerDay } from '../src/engine/days.ts';
import * as T from '../src/engine/talks.ts';
import { daysLeft } from '../src/engine/injuries.ts';
import * as Slots from './slots.ts';
import * as Store from './storage.ts';
import { readSave } from '../src/engine/savefile.ts';
import * as Sys from '../src/engine/system.ts';
import * as Fac from '../src/engine/facilities.ts';
import { defaultLineup } from '../src/engine/match.ts';
import { showCourt, playCourt, skipCourt, resetCourt, animating, setSpeed, type CourtTeam, type Step } from './court.ts';
import * as Trade from '../src/engine/trade.ts';
import { gameMinutes } from '../src/engine/match.ts';
import { isNBA, salaryCap, taxLine, midLevel, midLevelLeft, minimumSalary, luxuryTax } from '../src/engine/cap.ts';
import { onClock, draftPick, grade } from '../src/engine/draft.ts';
import { conference } from '../src/engine/nba.ts';
import { championsGroups, championsStage, CL_NAMES } from '../src/engine/champions.ts';
import { euroGroups, EC_STAGES } from '../src/engine/eurocup.ts';
import * as D from '../src/engine/deals.ts';
import * as P from '../src/engine/press.ts';
import * as A from '../src/engine/academy.ts';
import { yourAwards } from '../src/engine/records.ts';
import { morale, mood, complaints, canTalk, talk, roleOf, recentMinutes, expectedMinutes, leader, EXPECTED } from '../src/engine/morale.ts';
import { staff, staffCost, candidates, hire, STAFF, STAFF_ROLES, type StaffRole } from '../src/engine/staff.ts';
import data from '../src/data/database.json';
import { newSeason, liveMatch, pending, standings, finished, ROUNDS, type Season, type Game } from '../src/engine/season.ts';
import { inEL, playable, inLeague, primary, ltStandings, allStats, cupAfter, clubNation, NATIONS, home as country } from '../src/engine/domestic.ts';
import { fixtures, gameDate, nextFixture, type Fixture } from '../src/engine/calendar.ts';
import * as M from '../src/engine/market.ts';
import * as C from '../src/engine/career.ts';
import * as N from '../src/engine/names.ts';
import type { Command, Talk, LiveView } from '../src/engine/match.ts';
import * as X from '../src/engine/extras.ts';
import * as K from '../src/engine/coach.ts';
import { ROLES, roleFit, type Role } from '../src/engine/roles.ts';
import { ATTRIBUTES, type Database, type MatchResult, type Player, type TeamResult, type Tactics } from '../src/engine/types.ts';

const base = data as Database, NAMES = 'bm-names-1';
let pack: N.NamePack | undefined, db = base, screen: 'menu'|'coach'|'clubs'|'game'|'save'|'load'|'settings' = 'menu', slotNote = '', naming = false, nameNote: string[] = [], menuNote = '';
try { const raw = localStorage.getItem(NAMES); if (raw) { pack = JSON.parse(raw); db = N.namedDatabase(base, pack); } } catch { /* use the default names */ }
function setNames(next?: N.NamePack) {
  pack = next; db = N.namedDatabase(base, pack);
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
const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' }[c]!));
const club = (id: string) => (season?.world ?? db).clubs.find(c => c.id === id)!;
const dot = (c: { color: string; name: string }) => `<i style="background:${c.color}"></i>${esc(c.name)}`;
const tag = (id: string) => dot(club(id));
const overall = (p: Player) => Math.round(M.overall(p));
const range = ([lo, hi]: [number, number]) => (lo === hi ? `${lo}` : `${lo}–${hi}`);
const LABELS: Record<string, string> = { offIQ: 'offensive IQ', defIQ: 'defensive IQ', perimeterD: 'perimeter defense', interiorD: 'interior defense', offReb: 'offensive rebounding', defReb: 'defensive rebounding' };
const words = (a: string) => LABELS[a] ?? a.replace(/([A-Z])/g, ' $1').toLowerCase();
const tier = (v: number) => (v >= 80 ? 4 : v >= 70 ? 3 : v >= 60 ? 2 : 1);
const chip = (v: number | [number, number]) => { const [lo, hi] = typeof v === 'number' ? [v, v] : v; return `<span class="r r${tier((lo + hi) / 2)}">${range([lo, hi])}</span>`; };
const badge = (id: string) => `<span class="badge" style="background:${club(id).color}">${esc(club(id).short)}</span>`;
const moodChip = (v: number) => `<span class="r r${v >= 70 ? 4 : v >= 45 ? 1 : v >= 30 ? 2 : 0}">${mood(v)}</span>`;
const talkButtons = (s: Season, p: Player) => `<div class="pair"><button data-mood="promise:${p.id}">Promise minutes</button><button class="ghost" data-mood="explain:${p.id}">He must earn it</button></div>`;
/** Which section of each screen is showing. */
const sub: Record<string, string> = {};
const current = (key: string, ids: string[]) => (ids.includes(sub[key]) ? sub[key] : ids[0]);
const seg = (key: string, opts: [string, string][]) => `<div class="seg" role="group">${opts.map(([id, label]) => `<button data-sub="${key}:${id}" aria-pressed="${current(key, opts.map(o => o[0])) === id}">${label}</button>`).join('')}</div>`;
let more = false, posFilter = 'All';
const pname = (p: Player) => `<button class="link" data-player="${p.id}">${esc(p.name)}</button> <small>${p.pos}</small>${hurt(p)}`;
const hurt = (p: Player) => { const i = season?.career.injuries[p.id]; return i ? ` <small class="warn">${i.name.toLowerCase()}, ${daysLeft(i.until, today(season!))} d${i.playHurt ? ', playing' : ''}</small>` : ''; };
const focusSelect = (id: string, value: string, first?: string) => `<select id="${id}">${first ? `<option value="">${first}</option>` : ''}${Object.keys(C.FOCUS).map(f => `<option value="${f}"${f === value ? ' selected' : ''}>${f[0].toUpperCase() + f.slice(1)}</option>`).join('')}</select>`;
let open: string | undefined, from = 'free', flash = '', offerRole: M.Role = 'rotation', offerYears: number | undefined;
let swap = { with: '', give: new Set<string>(), get: new Set<string>() };

let season: Season | undefined, last: MatchResult | undefined, tab = 'home', note = '';
function save() {
  if (!season) return;
  note = '';
  Store.autosave({ season, last }, () => { note = 'Progress could not be saved on this device.'; render(); });
}
const keepBackup = () => { if (season) void Store.backup({ season, last }); };
/** Puts a career that has been read back on screen. */
function adopt(loaded: Season, result?: MatchResult) {
  season = loaded; last = result;
  N.renameSeason(loaded, base, pack, last);
  coach = undefined; draft = undefined; liveNote = '';
  if (loaded.live) { coach = liveMatch(loaded); if (!coach) delete loaded.live; }
  tab = 'home'; open = undefined;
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

const ltName = () => (season ? country(season).league : ''), cupName = () => (season ? country(season).cup : '');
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
const table_ = (s: Season) => (primary(s) === 'lt' ? ltStandings(s) : standings(s));
const inRegular = (s: Season) => (primary(s) === 'lt' ? s.lt!.stage === 'regular' : s.stage === 'regular');
const scroll = (inner: string) => `<div class="scroll"><table>${inner}</table></div>`;
const head = (cells: string) => `<tr class="head">${cells}</tr>`;
const select = (key: keyof Tactics, label: string, opts: [string, string][]) =>
  `<label>${label}<select data-tactic="${key}">${opts.map(([v, t]) => `<option value="${v}"${season!.tactics[key] === v ? ' selected' : ''}>${t}</option>`).join('')}</select></label>`;
/** The game plan choices; the first of each list is what you get if you change nothing. */
const PLANS: Partial<Record<keyof Tactics, [string, [string, string][]]>> = {
  play: ['Main play', [['motion','Motion'],['pnr','Pick and roll'],['iso','Isolation'],['post','Post up'],['offball','Off-ball screens']]],
  glass: ['After a shot', [['normal','Balanced'],['crash','Crash the glass'],['back','Get back']]],
  coverage: ['Pick and roll defense', [['normal','Normal'],['drop','Drop'],['hedge','Hedge'],['trap','Trap']]],
  press: ['Press', [['off','Off'],['on','Full court']]],
  aggression: ['Aggressiveness', [['normal','Normal'],['hard','Physical'],['careful','Avoid fouls']]],
};
const plan = (key: keyof Tactics) => select(key, PLANS[key]![0], PLANS[key]![1]);
/** How well the team knows what it is being asked to play. */
function familiarity(s: Season) {
  const knows = s.system ?? {}, tac = s.tactics;
  const fresh = [...Sys.OFFENSE, ...Sys.DEFENSE].filter(c => Sys.known(knows, c, tac[c]) < 100)
    .map(c => `${[...(PLANS[c]?.[1] ?? [])].find(o => o[0] === tac[c])?.[1] ?? words(tac[c] ?? Sys.PLAIN[c])}${c === 'pace' ? ' pace' : c === 'defense' ? ' defense' : ''} ${Sys.known(knows, c, tac[c])}%`);
  return `<p><b>Team knows it:</b> offense ${Sys.learned(knows, tac, Sys.OFFENSE)}%, defense ${Sys.learned(knows, tac, Sys.DEFENSE)}%</p>`
    + `<p><small>${fresh.length ? `Still learning: ${esc(fresh.join(', '))}. ` : ''}Each game with a choice teaches it; until then it costs you.</small></p>`;
}

/** Who to stop and who finishes, set ahead of the next game. */
function planView(s: Season) {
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

/** Saves a pre-game order, dropping matchups meant for an earlier opponent. */
function setPlan(s: Season, change: (plan: NonNullable<Season['plan']>) => void) {
  const g = myGame(s), plan = (s.plan ??= {});
  const opponent = g && (g.home === s.club ? g.away : g.home);
  if (opponent && plan.opponent !== opponent) Object.assign(plan, { opponent, matchups: {}, double: '' });
  change(plan);
}

const myGame = (s: Season) => pending(s).find(g => g.home === s.club || g.away === s.club);
/** True while the user's club can still play again. */

function box(t: TeamResult) {
  const rows = t.lines.filter(l => l.sec > 0).sort((a, b) => b.sec - a.sec).map(l =>
    `<tr><th>${esc(l.name)}</th><td>${Math.round(l.sec / 60)}</td><td><b>${l.pts}</b></td><td>${l.oreb + l.dreb}</td><td>${l.ast}</td><td>${l.m2}/${l.a2}</td><td>${l.m3}/${l.a3}</td><td>${l.ftm}/${l.fta}</td><td>${l.stl}</td><td>${l.blk}</td><td>${l.tov}</td><td>${l.pf}</td></tr>`).join('');
  return `<h3>${tag(t.clubId)}</h3>` + scroll(head(`<th>Player</th><td>MIN</td><td>PTS</td><td>REB</td><td>AST</td><td>2P</td><td>3P</td><td>FT</td><td>STL</td><td>BLK</td><td>TO</td><td>PF</td>`) + rows);
}

function bids(s: Season) {
  return (s.economy.bids ?? []).filter(b => M.clubOf(s, b.player)?.id === s.club && (b.get ?? []).every(id => M.clubOf(s, id)?.id === b.club)).map(b => {
    const p = M.findPlayer(s, b.player)!;
    if (b.get) {
      const who = (id: string) => { const x = M.findPlayer(s, id)!; return `<p>${pname(x)} · OVR ${overall(x)}, age ${x.age}, ${M.money(s.economy.contracts[id].salary)}</p>`; };
      return `<div class="card"><small>Trade offer from ${tag(b.club)}</small><p><b>You get</b></p>${b.get.map(who).join('')}<p><b>You send</b></p>${who(p.id)}<button data-sell="${p.id}">Accept trade</button><button class="ghost" data-keep="${p.id}">Turn it down</button></div>`;
    }
    return `<div class="card"><small>Transfer offer</small><p>${tag(b.club)} offer <b>${M.money(b.fee)}</b> for ${pname(p)} (OVR ${overall(p)}).</p><button data-sell="${p.id}">Accept</button><label style="margin-top:8px">Your price (€ thousands)<input type="number" id="ask-${p.id}" inputmode="numeric" step="10" value="${Math.round(b.fee * 1.25 / 10) * 10}"></label><button class="ghost" data-counter="${p.id}">Ask for this price</button><button class="ghost" data-keep="${p.id}">Turn it down</button></div>`;
  }).join('');
}

function friendlies(s: Season) {
  if (!D.preseason(s)) return '';
  const done = s.economy.friendlies ?? [];
  return `<div class="card"><h3>Preseason friendlies</h3><p>Up to ${D.MAX_FRIENDLIES}. They earn ticket money and tell you more about the opponent.</p>`
    + done.map(f => `<div class="row"><span>${tag(f.club)}</span><b>${f.us}-${f.them}</b></div>`).join('')
    + (done.length < D.MAX_FRIENDLIES ? `<select id="opponent" aria-label="Friendly opponent">${s.world.clubs.filter(c => c.id !== s.club && !done.some(f => f.club === c.id)).map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join('')}</select><button class="ghost" data-act="friendly">Play friendly</button>` : '') + `</div>`;
}

function standingsNear(s: Season, size: number) {
  const row = table_(s), pos = row.findIndex(r => r.id === s.club) + 1, from = Math.max(0, Math.min(pos - Math.ceil(size / 2), row.length - size));
  return `<h2>${primary(s) === 'lt' ? ltName() : s.lt ? esc(s.world.competition) : 'Standings'}</h2>` + scroll(head('<th>Club</th><td>W</td><td>L</td><td>+/-</td>') + row.slice(from, from + size).map((r, i) =>
    `<tr class="${r.id === s.club ? 'me' : ''}"><th>${from + i + 1}. ${tag(r.id)}</th><td>${r.w}</td><td>${r.l}</td><td>${r.pf - r.pa}</td></tr>`).join(''));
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
  html += `</div>` + (flash ? `<p class="card" role="status">${esc(flash)}</p>` : '') + pressCard(s) + complaints(s).slice(0, 2).map(p => `<div class="card"><h3>${pname(p)} wants to talk</h3><p>His mood is ${mood(morale(s, p.id)).toLowerCase()}: about ${Math.round(recentMinutes(s, p))} minutes a game, as a ${roleOf(s, p)} player he expects ${Math.round(expectedMinutes(s, p))}.</p>${talkButtons(s, p)}</div>`).join('') + (T.talks(s).some(T.yourMove) ? `<div class="card"><h3>Talks waiting for you</h3><button data-deals="1">Open talks</button></div>` : '') + bids(s) + friendlies(s);
  if (last) {
    const [h, a] = last.teams, won = (h.clubId === s.club) === (h.score > a.score);
    html += `<button class="ghost" data-sub="home:last" style="margin:0 0 10px">Last game: <b class="${won ? 'won' : 'lost'}">${won ? 'W' : 'L'}</b> ${esc(club(h.clubId).short)} ${h.score}–${a.score} ${esc(club(a.clubId).short)}</button>`;
  }
  const lt = s.lt && primary(s) === 'el' && inLeague(s)(s.world.clubs.find(c => c.id === s.club)!) ? ltStandings(s) : undefined, li = lt?.findIndex(x => x.id === s.club) ?? -1;
  html += `<div class="stats"><div><b>${me.w}-${me.l}</b><small>Record</small></div><div><b>${pos}</b><small>Place</small></div><div><b class="${e.confidence < 25 ? 'lost' : ''}">${Math.round(e.confidence)}%</b><small>Board</small></div><div><b class="${e.cash < 0 ? 'lost' : ''}">${M.money(e.cash)}</b><small>Cash</small></div></div>`;
  if (lt) html += `<p><small>${ltName()}: ${lt[li].w}-${lt[li].l}, place ${li + 1} · Board goal: ${M.GOALS[e.goal].toLowerCase()}</small></p>`;
  else html += `<p><small>Board goal: ${M.GOALS[e.goal].toLowerCase()}</small></p>`;
  if (e.news.length) html += `<p><small>Latest: ${esc(e.news[0])}</small></p>`;
  return `<div class="cols"><div>${top}${html}</div><div>${standingsNear(s, 7)}</div></div>`;
}

function summer(s: Season) {
  const k = s.career, h = k.history[0], fired = s.economy.fired;
  const expiring = M.roster(s).filter(p => s.economy.contracts[p.id].years <= 0);
  const staying = M.roster(s).length - expiring.length;
  let html = `<div class="card"><small>Offseason ${k.year}</small>` + (flash ? `<p role="status">${esc(flash)}</p>` : '') + k.report.map(r => `<p>${esc(r)}</p>`).join('') + `</div>` + bids(s) + (T.talks(s).length && !fired ? `<h2>Talks</h2>` + talkList(s) : '') + (T.talks(s).some(T.waiting) && !fired ? '<button data-act="summerday">Next day ▸</button>' : '') + (s.draft && !fired ? draftView(s) : '')
    + `<h2>Awards</h2>` + scroll([['Champion', h.champion ? club(h.champion).name : '—'], ['MVP', h.mvp], ['Top scorer', h.scorer], ['Best defender', h.defender ?? '—'], ['Best young player', h.young]].map(([t, v]) => `<tr><th>${t}</th><td>${esc(v)}</td></tr>`).join(''));
  if (h.five) html += `<h2>All-League Five</h2>` + scroll(h.five.map((n, i) => `<tr><th>${['PG','SG','SF','PF','C'][i]}</th><td>${esc(n)}</td></tr>`).join(''));
  if (k.offers.length) html += `<h2>Job offers</h2>` + k.offers.map(id => `<button class="ghost" data-job="${id}">Take the job: ${tag(id)}</button>`).join('');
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

function history(s: Season) {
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

function playerStats(s: Season, p: Player) {
  const now = allStats(s)[p.id], per = (v: number, g: number) => (v / g).toFixed(1);
  const row = (label: string, g: number, pts: number, reb: number, ast: number) => `<tr><th>${label}</th><td>${g}</td><td>${per(pts, g)}</td><td>${per(reb, g)}</td><td>${per(ast, g)}</td></tr>`;
  const past = [...(s.career.seasons?.[p.id] ?? [])].reverse(), awards = s.career.awards?.[p.id] ?? [];
  // In the offseason this year's numbers are already part of the career.
  const rows = (now?.g && s.stage !== 'offseason' ? row('This season', now.g, now.pts, now.reb, now.ast) : '') + past.map(x => row(`${x.year} · ${esc(x.club)}`, x.g, x.pts, x.reb, x.ast)).join('');
  return (rows ? scroll(head('<th>Season</th><td>G</td><td>PTS</td><td>REB</td><td>AST</td>') + rows) : '<p>No games played yet.</p>')
    + (awards.length ? `<h2>Awards</h2>` + scroll([...awards].reverse().map(a => `<tr><th>${esc(a)}</th></tr>`).join('')) : '');
}

function youthView(s: Season) {
  const list = [...A.academy(s)].sort((a, b) => overall(b) - overall(a)), at = s.career.academyLevel ?? 0;
  return (flash ? `<p class="card" role="status">${esc(flash)}</p>` : '')
    + `<div class="card"><label>Academy investment<select id="academy">${A.LEVELS.map((l, i) => `<option value="${i}"${i === at ? ' selected' : ''}>${l.name}: ${l.intake} new players a summer, ${l.cost ? `${M.money(Math.round(s.economy.salaryBudget * l.cost / 10) * 10)} a season` : 'free'}</option>`).join('')}</select></label>`
    + `<p><small>More money and a better youth coach bring more promising players. At ${A.LAST_AGE} a player must be promoted or he leaves when the season starts.</small></p></div>`
    + (list.length ? list.map(p => `<div class="card"><div class="row"><b>${esc(p.name)} <small>${p.pos}, age ${p.age}</small></b>${chip(overall(p))}</div>`
      + `<div class="row"><small>Potential <span class="warn">${'★'.repeat(A.stars(p))}</span>${'☆'.repeat(5 - A.stars(p))}</small>${p.age >= A.LAST_AGE ? '<small class="warn">Last chance</small>' : ''}</div>`
      + `<details><summary>Ratings</summary><div class="groups">${Object.entries(GROUPS).map(([title, group]) => `<div class="card"><h3>${title}</h3>${group.map(a => `<div class="rating"><span>${words(a)}</span>${chip(p.ratings[a])}</div>`).join('')}</div>`).join('')}</div></details>`
      + `<div class="pair"><button data-promote="${p.id}">Promote · ${M.money(A.promotionSalary(p))}</button><button class="ghost" data-drop="${p.id}">Let him go</button></div></div>`).join('') : '<p>The academy is empty until next summer.</p>');
}

function team(s: Season) {
  const c = s.world.clubs.find(x => x.id === s.club)!, total = Object.values(s.lineup.minutes).reduce((a, b) => a + b, 0);
  const players = [...c.players].sort((a, b) => Number(s.lineup.starters.includes(b.id)) - Number(s.lineup.starters.includes(a.id)) || overall(b) - overall(a));
  const away = D.loanedOut(s), youthTeam = !isNBA(s), view = current('team', ['squad', 'tactics', 'roles', 'ratings', ...(youthTeam ? ['academy'] : [])]);
  const top = seg('team', [['squad', 'Squad'], ['tactics', 'Tactics'], ['roles', 'Roles'], ['ratings', 'Ratings'], ...(youthTeam ? [['academy', 'Youth'] as [string, string]] : [])]);
  if (view === 'academy') return top + youthView(s);
  if (view === 'tactics') return top + planView(s) + `<div class="card"><h2>Game plan</h2><div class="grid" style="grid-template-columns:repeat(2,minmax(0,1fr));align-items:end">`
    + select('pace', 'Pace', [['slow','Slow'],['normal','Normal'],['fast','Fast']])
    + select('focus', 'Offense', [['inside','Attack inside'],['balanced','Balanced'],['outside','Shoot outside']])
    + select('defense', 'Defense', [['man','Man'],['zone','Zone'],['switch','Switch all']])
    + (['play', 'glass', 'coverage', 'press', 'aggression'] as const).map(plan).join('')
    + `</div>${familiarity(s)}<p><small>A main play works if you have the players for it. Drop protects the rim, hedge takes away threes, trap and press force turnovers but give up easy shots, and the press tires your players.</small></p></div><div class="card"><h2>Training</h2><label>Team focus${focusSelect('training', s.career.training)}</label><label>Intensity<select id="intensity">${Object.entries(C.INTENSITY).map(([k, v]) => `<option value="${k}"${k === (s.career.intensity ?? 'normal') ? ' selected' : ''}>${v.label}</option>`).join('')}</select></label><p><small>Hard training develops players faster but injures more of them. Rest tired players.</small></p></div>`;
  if (view === 'roles') return top + `<p>A role changes how a player plays. The number is how well he suits it: above 70 helps him, below 70 hurts.</p><div class="card grid">`
    + players.map(p => `<label>${esc(p.name)} · ${p.pos}<select data-role="${p.id}"><option value="">Natural game</option>${(Object.keys(ROLES) as Role[]).map(r =>
      `<option value="${r}"${s.roles?.[p.id] === r ? ' selected' : ''}>${ROLES[r].label} (${roleFit(p, r)})</option>`).join('')}</select>${s.roles?.[p.id] ? `<small>${ROLES[s.roles[p.id]].hint}</small>` : ''}</label>`).join('') + `</div>`;
  if (view === 'ratings') return top + scroll(head(`<th>Player</th>${ATTRIBUTES.map(a => `<td>${words(a)}</td>`).join('')}`) + players.map(p => `<tr><th>${pname(p)}</th>${ATTRIBUTES.map(a => `<td>${chip(p.ratings[a])}</td>`).join('')}</tr>`).join(''));
  return top + `<div class="row"><small>Starters <b class="${s.lineup.starters.length === 5 ? '' : 'warn'}">${s.lineup.starters.length}/5</b> · Minutes <b class="${total === gameMinutes(c) * 5 ? '' : 'warn'}">${total}/${gameMinutes(c) * 5}</b></small></div>`
    + scroll(head('<th>Player</th><td>Start</td><td>Min</td><td>OVR</td><td>Mood</td><td class="x">Age</td><td class="x">Height</td><td class="x">Salary</td><td class="x">Years</td>') + players.map(p =>
      `<tr><th>${pname(p)}${s.economy.contracts[p.id].loan ? ' <small>loan</small>' : ''}</th><td><input type="checkbox" aria-label="Start ${esc(p.name)}" data-start="${p.id}"${s.lineup.starters.includes(p.id) ? ' checked' : ''}></td><td><input type="number" inputmode="numeric" min="0" max="${gameMinutes(c)}" aria-label="Minutes ${esc(p.name)}" data-min="${p.id}" value="${s.lineup.minutes[p.id] ?? 0}"></td><td>${chip(overall(p))}</td><td>${moodChip(morale(s, p.id))}</td><td class="x">${p.age}</td><td class="x">${p.height}</td><td class="x">${M.money(s.economy.contracts[p.id].salary)}</td><td class="x">${s.economy.contracts[p.id].years}</td></tr>`).join(''))
    + (away.length ? `<h2>Out on loan</h2>` + scroll(away.map(x => `<tr><th>${pname(x.p)}</th><td>${tag(x.club.id)}</td><td>${chip(overall(x.p))}</td></tr>`).join('')) : '')
    + `<button class="ghost" data-act="auto">Reset to coach's pick</button>`;
}

const ROUND_NAMES: Record<string, string> = { playin: 'Play-in', playoffs: 'Quarterfinals', semis: 'Semifinals', final: 'Final', QF: 'Quarterfinals', SF: 'Semifinals', F: 'Final', R1: 'First round', R2: 'Second round' };
/** The knockout games of a competition, one column for each round. */
function bracket(games: Game[], names: Record<string, string> = {}) {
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
const s_club = () => season!.club;

function euro(s: Season) {
  const groups = euroGroups(s), mine = (id: string) => (id === s.club ? 'me' : '');
  // Your group first.
  groups.sort((a, b) => Number(b.rows.some(r => r.id === s.club)) - Number(a.rows.some(r => r.id === s.club)));
  const ties = s.ec!.games.filter(g => g.stage !== 'regular');
  const knockout = ties.length ? '<h2>Knockout</h2>' + bracket(ties, { playoffs: 'Quarterfinals' }) : '';
  return knockout + groups.map(g => `<h2>EuroCup group ${g.name}</h2>` + scroll(head('<th>Club</th><td>W</td><td>L</td><td>+/-</td>') + g.rows.map((r, i) =>
    `<tr class="${i < 4 ? 'po' : ''} ${mine(r.id)}"><th>${i + 1}. ${tag(r.id)}</th><td>${r.w}</td><td>${r.l}</td><td>${r.pf - r.pa}</td></tr>`).join(''))).join('');
}

function champions(s: Season) {
  const mine = (id: string) => (id === s.club ? 'me' : '');
  const groups = championsGroups(s).sort((a, b) => Number(b.rows.some(r => r.id === s.club)) - Number(a.rows.some(r => r.id === s.club)));
  const ties = s.cl!.games.filter(g => g.stage !== 'regular' && !/^R16/.test(g.series!));
  const knockout = ties.length ? '<h2>Knockout</h2>' + bracket(ties, CL_NAMES) : '';
  return knockout + groups.map(g => `<h2>Champions League ${g.title}</h2>` + scroll(head('<th>Club</th><td>W</td><td>L</td><td>+/-</td>') + g.rows.map((r, i) =>
    `<tr class="${i < g.through ? 'po' : ''} ${mine(r.id)}"><th>${i + 1}. ${tag(r.id)}</th><td>${r.w}</td><td>${r.l}</td><td>${r.pf - r.pa}</td></tr>`).join(''))).join('');
}

function nbaTable(s: Season) {
  const mine = (id: string) => (id === s.club ? 'me' : '');
  const playoffs = s.lt!.games.filter(g => g.stage !== 'regular');
  const rounds = playoffs.length ? '<h2>Playoffs</h2>' + bracket(playoffs, { playoffs: 'First round', semis: 'Conference finals', final: 'NBA Finals' }) : '';
  // Your conference first.
  const own = s.world.clubs.find(c => c.id === s.club)!.conf!;
  return rounds + [own, own === 'E' ? 'W' as const : 'E' as const].map(c => `<h2>${c === 'E' ? 'Eastern' : 'Western'} Conference</h2><p>Places 1–6 go to the playoffs, 7–10 to the play-in.</p>` + scroll(head('<th>Club</th><td>W</td><td>L</td><td>+/-</td>') + conference(s, c).map((r, i) =>
    `<tr class="${i < 6 ? 'po' : i < 10 ? 'pi' : ''} ${mine(r.id)}"><th>${i + 1}. ${tag(r.id)}</th><td>${r.w}</td><td>${r.l}</td><td>${r.pf - r.pa}</td></tr>`).join(''))).join('');
}

function table(s: Season) {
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

const dayName = (t: number, opts: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short' }) => new Date(t).toLocaleDateString('en-GB', { ...opts, timeZone: 'UTC' });
const monthOf = (t: number) => new Date(t).getUTCFullYear() * 12 + new Date(t).getUTCMonth();
let calMonth: number | undefined;

function compName(s: Season, f: Fixture) { return f.slot === 'el' ? (s.lt ? s.world.competition : 'League') : f.slot === 'lt' ? ltName() : f.slot === 'ec' ? 'EuroCup' : f.slot === 'cl' ? 'Champions League' : cupName(); }

function games(s: Season) {
  const all = fixtures(s), next = all.find(f => f.game.hs === undefined);
  const first = all.length ? monthOf(all[0].date) : s.career.year * 12 + 8, end = all.length ? monthOf(all.at(-1)!.date) : first;
  const month = Math.max(first, Math.min(end, calMonth ?? monthOf((next ?? all.at(-1))?.date ?? 0)));
  calMonth = month;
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

function leaders(s: Season) {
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

function tradeView(s: Season) {
  const clubs = s.world.clubs.filter(c => c.nat === 'nba' && c.id !== s.club);
  if (!clubs.some(c => c.id === swap.with)) swap = { with: clubs[0].id, give: new Set(), get: new Set() };
  const theirs = M.roster(s, swap.with), mine = M.roster(s);
  const table = (side: 'give'|'get', list: Player[]) => scroll(head('<th>Player</th><td>OVR</td><td>Age</td><td>Salary</td>')
    + list.filter(p => Trade.tradable(s, p)).sort((a, b) => overall(b) - overall(a)).map(p => `<tr><th><label style="display:flex;gap:8px;align-items:center;margin:0"><input type="checkbox" style="width:auto;flex:none;margin:0" data-trade="${side}:${p.id}"${swap[side].has(p.id) ? ' checked' : ''}><span>${esc(p.name)} <small>${p.pos}</small></span></label></th><td>${chip(overall(p))}</td><td>${p.age}</td><td>${M.money(s.economy.contracts[p.id].salary)}</td></tr>`).join(''));
  const total = (side: 'give'|'get', list: Player[]) => M.money(list.filter(p => swap[side].has(p.id)).reduce((t, p) => t + s.economy.contracts[p.id].salary, 0));
  return `<p>${M.windowOpen(s) ? `Pick up to ${Trade.MAX_PLAYERS} players a side. Over the cap, the salary coming in must be close to the salary going out.` : 'The trade deadline has passed.'}</p>`
    + `<select id="swapWith" aria-label="Trade with">${clubs.map(c => `<option value="${c.id}"${c.id === swap.with ? ' selected' : ''}>${esc(c.name)}</option>`).join('')}</select>`
    + `<div class="card">You send ${total('give', mine)} · you get ${total('get', theirs)}${flash ? `<p role="status">${esc(flash)}</p>` : ''}<button data-act="trade"${M.windowOpen(s) && swap.give.size && swap.get.size ? '' : ' disabled'}>Propose trade</button></div>`
    + `<h2>You get</h2>` + table('get', theirs) + `<h2>You send</h2>` + table('give', mine);
}

/** Talks still going, newest business first: your move, then waiting, then finished. */
const openTalks = (s: Season) => T.talks(s).filter(t => T.yourMove(t)).length + (s.economy.bids?.length ?? 0);
const daysUntil = (s: Season, due: number) => { const n = Math.max(1, Math.round((due - today(s)) / DAY)); return `${n} day${n > 1 ? 's' : ''}`; };
const TALK_NAMES: Record<T.TalkKind, string> = { sign: 'Signing', buy: 'Transfer', renew: 'New contract', loan: 'Loan', loanOut: 'Loan out', sale: 'Sale', trade: 'Trade' };
function talkList(s: Season) {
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
const salaryRoom = (s: Season, except: string) => s.economy.salaryBudget - M.payroll(s) - T.pledged(s, except).salary;

function contractForm(s: Season, p: Player, own: boolean, t: T.Talk | undefined) {
  const c = s.economy.contracts[p.id], want = t?.want, most = T.maxYears(p);
  const years = Math.min(most, offerYears ?? want?.years ?? T.wantedYears(p));
  const ask = want && offerRole === want.role && years === want.years ? want.salary : T.demand(s, p, offerRole, years);
  const room = isNBA(s) ? (own ? 'Your own players may take you over the cap.' : `Cap room: ${M.money(Math.max(0, salaryCap(s) - M.payroll(s)))}. Budget room: ${M.money(salaryRoom(s, p.id))}. ${midLevelLeft(s) ? `Mid-level exception: ${M.money(midLevel(s))}.` : 'Mid-level exception used.'} Minimum: ${M.money(minimumSalary(s))}.`)
    : `Salary room: ${M.money(salaryRoom(s, p.id) + (own && c.years > 0 ? c.salary : 0))}.`;
  return `<div class="grid">
    <label>Promised role<select id="role">${(['star','starter','rotation','bench'] as const).map(r => `<option${r === offerRole ? ' selected' : ''}>${r}</option>`).join('')}</select></label>
    <label>Years<select id="years">${Array.from({ length: most }, (_, i) => `<option${i + 1 === years ? ' selected' : ''}>${i + 1}</option>`).join('')}</select></label>
    <label>Salary per season (€ thousands)<input type="number" id="salary" inputmode="numeric" min="50" step="10" value="${ask}"></label>
    <label>Signing fee, paid now (€ thousands)<input type="number" id="signing" inputmode="numeric" min="0" step="10" value="${want?.signing ?? 0}"></label>
    <label>Playoff bonus (€ thousands)<input type="number" id="bonus" inputmode="numeric" min="0" step="10" value="${want?.bonus ?? 0}"></label>
    <label class="check"><input type="checkbox" id="nba"${(want ? want.nba : D.wantsNba(p)) ? ' checked' : ''}> NBA exit clause</label>
    <label class="check"><input type="checkbox" id="option"${want?.option ? ' checked' : ''}> Club option for an extra season</label>
    <label${isNBA(s) ? ' hidden' : ''}>Release clause<select id="release">${[0, 3, 5, 8].map(n => `<option value="${n}"${n === (want?.release ? Math.round(want.release / want.salary) : 0) ? ' selected' : ''}>${n ? `${n} seasons of salary` : 'None'}</option>`).join('')}</select></label></div>
    <p><small>He would like ${T.wantedYears(p)} year${T.wantedYears(p) > 1 ? 's' : ''}. His agent suggests about ${M.money(ask)} for this deal. ${room} Cash: ${M.money(s.economy.cash)}.</small></p>${X.cityDraw(s.world.clubs.find(c => c.id === s.club)!) ? `<p><small>Players like living in ${esc(s.world.clubs.find(c => c.id === s.club)!.city)}, so they ask a little less.</small></p>` : ''}
    <button data-act="offer">${own ? 'Offer new contract' : 'Offer contract'}</button>`
    + (want ? '<button class="ghost" data-act="meet">Accept his demands</button>' : '');
}

/** Everything you can put to a player or his club. */
function dealCard(s: Season, p: Player) {
  const owner = M.clubOf(s, p.id), own = owner?.id === s.club, t = T.talkFor(s, p.id);
  const extras = own ? `<button class="ghost" data-act="release">Release (cost ${M.money(M.releaseCost(s, p.id))})</button>` + (p.age <= D.LOAN_OUT_AGE && s.stage === 'regular' && !isNBA(s) ? '<button class="ghost" data-act="loanOut">Offer him on loan</button>' : '')
    : `<button class="ghost" data-act="scout">${s.economy.scouting.includes(p.id) ? 'Recall scout' : 'Scout this player'}</button>`;
  const rivals = t?.rivals.length && t.stage !== 'closed' ? `<p><small>Also interested: ${t.rivals.map(r => esc(club(r.club).name)).join(', ')}</small></p>` : '';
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

function market(s: Season) {
  const tabs: [string, string][] = [['buy', 'Sign players'], ['talks', openTalks(s) ? `Talks (${openTalks(s)})` : 'Talks'], ...(isNBA(s) ? [['trade', 'Trade'] as [string, string]] : [])];
  const top = seg('market', tabs), view = current('market', tabs.map(x => x[0]));
  if (view === 'trade') return `<h2>Trades</h2>` + top + tradeView(s);
  if (view === 'talks') return `<h2>Talks</h2>` + top + bids(s) + talkList(s);
  const list = from === 'free' ? s.world.freeAgents : s.world.clubs.find(c => c.id === from)!.players;
  const sorted = list.filter(p => posFilter === 'All' || p.pos === posFilter).sort((a, b) => M.known(s, b, 'overall')[1] + M.known(s, b, 'overall')[0] - M.known(s, a, 'overall')[1] - M.known(s, a, 'overall')[0]);
  const options = [['free', 'Free agents'], ...s.world.clubs.filter(c => c.id !== s.club).map(c => [c.id, c.name])];
  return `<h2>Transfer market</h2>${top}<p>${M.windowOpen(s) ? s.stage === 'offseason' ? 'Summer window: open.' : `Window open until round ${M.DEADLINE}.` : 'The transfer window is closed.'} Scouts watching: ${s.economy.scouting.length} of ${M.maxScouted(s)}.</p>
    <select id="from" aria-label="Show players from">${options.map(([v, t]) => `<option value="${v}"${v === from ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select>
    <div class="seg" role="group" style="margin-top:8px">${['All','PG','SG','SF','PF','C'].map(x => `<button data-pos="${x}" aria-pressed="${posFilter === x}">${x}</button>`).join('')}</div>`
    + scroll(head(`<th>Player</th><td>OVR</td><td>Age</td><td>${from === 'free' ? 'Value' : 'Price'}</td>`) + sorted.map(p =>
      `<tr><th>${s.economy.scouting.includes(p.id) ? '🔎 ' : ''}${pname(p)}</th><td>${chip(M.known(s, p, 'overall'))}</td><td>${p.age}</td><td>${M.money(from === 'free' ? M.value(p) : M.buyout(s, p.id))}</td></tr>`).join(''));
}

const GROUPS = {
  Scoring: ['layup','dunk','post','midRange','threePoint','freeThrow'], Playmaking: ['passing','handling','vision','offIQ'],
  Defense: ['perimeterD','interiorD','steal','block','defIQ'], Rebounding: ['offReb','defReb'],
  Physical: ['speed','strength','jumping','stamina'], Mental: ['composure','workRate','teamwork','leadership'],
} as const;

function moodCard(s: Season, p: Player) {
  const role = roleOf(s, p), promise = s.career.promises?.[p.id];
  return `<div class="card"><div class="row"><b>Mood ${moodChip(morale(s, p.id))}</b><small>${leader(s)?.id === p.id ? 'Dressing room leader' : ''}</small></div><p><small>As a ${role} player he expects about ${Math.round(expectedMinutes(s, p))} minutes and gets ${Math.round(recentMinutes(s, p))}.`
    + (promise ? ` Promised ${promise.minutes} minutes: ${promise.games} game(s) left, average so far ${promise.played ? Math.round(promise.total / promise.played) : '—'}.` : '') + `</small></p>`
    + (canTalk(s, p) ? talkButtons(s, p) : '') + `</div>`;
}

function player(s: Season, p: Player) {
  const owner = M.clubOf(s, p.id), own = owner?.id === s.club, c = s.economy.contracts[p.id];
  const intro = `<button class="ghost" data-act="back">← Back</button><h2>${esc(p.name)}</h2><p>${p.pos}, age ${p.age}, ${p.height} cm · ${owner ? tag(owner.id) : 'Free agent'}<br>Overall ${range(M.known(s, p, 'overall'))}`
    + (c ? ` · ${M.money(c.salary)} a season, ${c.years > 0 ? `${c.years} year${c.years > 1 ? 's' : ''} left` : 'contract expired'}` : '')
    + (c?.bonus ? `<br>Playoff bonus ${M.money(c.bonus)}` : '') + (c?.nba ? '<br>NBA exit clause' : '') + (c?.option ? '<br>Club option for an extra season' : '') + (c?.release ? `<br>Release clause ${M.money(c.release)}` : '')
    + (c?.temp ? `<br>Short-term cover for ${esc(M.findPlayer(s, c.temp)?.name ?? 'an injured player')}` : '')
    + (c?.loan ? `<br>On loan from ${tag(c.loan.from)}` : '') + `</p>` + (own ? moodCard(s, p) : '');
  let html = '';
  const inj = s.career.injuries[p.id];
  if (inj) html += `<div class="card"><b class="warn">${inj.name}</b>: out for ${daysLeft(inj.until, today(s))} days.`
    + (own && inj.knock ? `<button class="ghost" data-act="hurt">${inj.playHurt ? 'Rest him' : 'Play him hurt'}</button><small>He plays below his level and risks a worse injury.</small>` : '')
    + (own && X.needsCover(s, p.id) ? `<p>Sign short-term cover until he is fit:</p>` + X.coverOptions(s, p.id).map(f => `<button class="ghost" data-cover="${f.id}">${esc(f.name)} · ${f.pos} · ${overall(f)} · ${M.money(X.coverSalary(f))} a season</button>`).join('') : '')
    + (own && X.coverFor(s, p.id) ? `<p>${esc(X.coverFor(s, p.id)!.name)} is covering for him.</p>` : '') + `</div>`;
  if (own && C.load(s, p.id, today(s)) > C.tiredAt(s)) html += `<p class="warn">Tired from recent games: more likely to get hurt.</p>`;
  if (own) html += `<label>Individual training${focusSelect('plan', s.career.plans[p.id] ?? '', 'Follow team focus')}</label>`;
  if (flash) html += `<p class="card" role="status">${esc(flash)}</p>`;
  if (c?.loan) html += `<div class="card"><p>He returns to his club at the end of the season.</p></div>`;
  else html += dealCard(s, p);
  const groups = Object.entries(GROUPS).map(([title, list]) => `<div class="card"><h3>${title}</h3>` + list.map(a => {
    const [lo, hi] = M.known(s, p, a);
    return `<div class="rating"><span>${words(a)}</span>${chip([lo, hi])}</div>`;
  }).join('') + `</div>`).join('');
  const view = current('player', ['ratings', 'contract', 'stats']);
  return intro + seg('player', [['ratings', 'Ratings'], ['contract', own ? 'Contract' : 'Talks'], ['stats', 'Stats']]) + (view === 'stats' ? playerStats(s, p) : view === 'ratings' ? (flash ? `<p class="card" role="status">${esc(flash)}</p>` : '') + `<div class="groups">${groups}</div>` : html);
}

function finances(s: Season) {
  const e = s.economy, mood = e.confidence >= 70 ? 'Very happy' : e.confidence >= 45 ? 'Satisfied' : e.confidence >= 25 ? 'Concerned' : 'Your job is at risk';
  const view = current('money', ['board', 'staff', 'club', 'ledger', 'news']);
  const top = seg('money', [['board', 'Board'], ['staff', 'Staff'], ['club', 'Club'], ['ledger', 'Payments'], ['news', 'News']]);
  if (view === 'club') return top + (flash ? `<p class="card" role="status">${esc(flash)}</p>` : '') + `<p>Cash: ${M.money(e.cash)}. You pay once and keep it while you manage this club.</p>`
    + (Object.keys(Fac.FACILITIES) as Fac.Facility[]).map(f => { const level = Fac.facility(s, f); return `<div class="card"><h2>${Fac.FACILITIES[f].label}</h2><div class="row"><b>Level ${level} of ${Fac.MAX_LEVEL}</b></div><p><small>${Fac.FACILITIES[f].does}.</small></p>${level < Fac.MAX_LEVEL ? `<button data-build="${f}"${Fac.upgradeCost(s, f) > e.cash ? ' disabled' : ''}>Upgrade · ${M.money(Fac.upgradeCost(s, f))}</button>` : ''}</div>`; }).join('');
  if (view === 'staff') return top + (flash ? `<p class="card" role="status">${esc(flash)}</p>` : '') + `<p>Your staff cost ${M.money(staffCost(s))} a season. Replacing someone costs a quarter of his salary.</p>`
    + STAFF_ROLES.map(r => { const now = staff(s)[r]; return `<div class="card"><h2>${r === 'youth' && isNBA(s) ? 'Development coach' : STAFF[r].label}</h2><div class="row"><b>${esc(now.name)} ${chip(now.rating)}</b><small>${M.money(now.salary)}</small></div><p><small>${STAFF[r].does}.</small></p><details data-panel="${r}"><summary>Replace</summary>`
      + candidates(s, r).map(c => `<button class="ghost" data-hire="${r}:${esc(c.name)}">Hire ${esc(c.name)} ${chip(c.rating)} · ${M.money(c.salary)}</button>`).join('') + `</details></div>`; }).join('');
  if (view === 'ledger') return top + (e.ledger.length ? scroll(e.ledger.map(x => `<tr><th>${x.round} · ${esc(x.text)}</th><td>${x.amount > 0 ? '+' : '−'}${M.money(Math.abs(x.amount))}</td></tr>`).join('')) : '<p>No payments yet.</p>');
  if (view === 'news') return top + (e.news.length ? scroll(e.news.map(n => `<tr><th>${esc(n)}</th></tr>`).join('')) : '<p>Nothing yet.</p>');
  return top + `<h2>Board</h2><div class="card">Goal: <b>${M.GOALS[e.goal]}</b><br>Confidence: <b>${Math.round(e.confidence)}%</b> (${mood})</div>
    <h2>Requests</h2>${flash ? `<p class="card" role="status">${esc(flash)}</p>` : ''}<div class="card">${(Object.keys(P.ASKS) as P.Ask[]).map(a => `<button class="ghost" data-ask="${a}"${s.career.asked?.[a] === s.career.year || s.stage === 'offseason' ? ' disabled' : ''}>${P.ASKS[a].label}</button><p><small>${P.ASKS[a].does}</small></p>`).join('')}</div>
    <h2>Money</h2><div class="card">Cash: <b class="${e.cash < 0 ? 'warn' : ''}">${M.money(e.cash)}</b><br>Salaries: <b>${M.money(M.payroll(s))}</b> of ${M.money(e.salaryBudget)} budget${T.pledged(s, '').salary ? `<br>Offered in open talks: ${M.money(T.pledged(s, '').salary)}` : ''}${isNBA(s) ? `<br>Salary cap: ${M.money(salaryCap(s))}<br>Luxury tax from: ${M.money(taxLine(s))}${luxuryTax(s) ? `<br><b class="warn">Tax due: ${M.money(luxuryTax(s))}</b>` : ''}<br>Mid-level exception: ${midLevelLeft(s) ? M.money(midLevel(s)) : 'used'}` : ''}</div>`;
}

// The club open in the name editor; 'fa' is the free agents.
let editing = '';
function editor() {
  const clubs = [...db.clubs].sort((a, b) => a.name.localeCompare(b.name));
  editing ||= season?.club ?? clubs[0].id;
  const c = db.clubs.find(x => x.id === editing), players = c ? c.players : db.freeAgents;
  const option = (id: string, label: string) => `<option value="${id}"${id === editing ? ' selected' : ''}>${esc(label)}</option>`;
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
  const r = N.editNames(base, pack, { club: editing === 'fa' ? undefined : { id: editing, name: value('edit-name'), short: value('edit-short'), color: value('edit-color') }, players });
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

let coach: ReturnType<typeof liveMatch>, draft: Set<string> | undefined, liveNote = '';
const when = (p: number, c: number) => `${p <= 4 ? 'Q' + p : 'OT' + (p - 4)} ${Math.floor(c / 60)}:${String(c % 60).padStart(2, '0')}`;

function liveScreen(s: Season, v: LiveView, side: 0|1) {
  const me = v.sides[side], opp = v.sides[1 - side as 0|1];
  const onCourt = new Set(me.players.filter(p => p.on).map(p => p.id)), chosen = draft ?? onCourt;
  const option = (id: string, label: string, sel: string) => `<option value="${id}"${id === sel ? ' selected' : ''}>${esc(label)}</option>`;
  const team = (i: 0|1) => `<div class="row"><span>${tag(v.sides[i].clubId)}<br><small>Team fouls ${v.sides[i].fouls} · Timeouts ${v.sides[i].timeouts}</small></span><b class="final">${(animating() && boardBefore ? boardBefore : v).score[i]}</b></div>`;
  // While the court is still moving, the board shows the score from before the play.
  const shown = animating() && boardBefore ? boardBefore : v;
  let html = `<div class="card board"><small>${v.done && !animating() ? 'Final' : when(shown.period, shown.clock)}</small>${team(0)}${team(1)}</div>`;
  html += v.done ? `<button data-act="confirm">Continue</button>`
    : `<div class="controls"><button data-act="${watching ? 'pause' : 'watch'}">${watching ? '❚❚ Pause' : '▶ Watch'}</button><button class="ghost" data-go="play">Next play</button><button data-go="two">2 minutes</button><button data-go="quarter">End of quarter</button><button class="ghost" data-go="end">Assistant finishes</button></div>`;
  if (liveNote) html += `<p class="warn" role="status">${esc(liveNote)}</p>`;
  const feed = `<ul>${coach!.match.events.slice(-12).reverse().map(e => `<li><span>${when(e.period, e.clock)}</span><span>${esc(e.text)}</span><b>${e.score[0]}-${e.score[1]}</b></li>`).join('')}</ul>`;
  const players = [...me.players].sort((a, b) => Number(b.on) - Number(a.on) || b.sec - a.sec);
  const subs = scroll(head(`<th>Player</th><td>On</td><td>Energy</td><td>Fouls</td><td>PTS</td><td>MIN</td>`) + players.map(p =>
    `<tr class="${p.pf >= (isNBA(season!) ? 6 : 5) ? 'out' : ''}"><th>${esc(p.name)} <small>${p.pos}</small></th><td><input type="checkbox" data-five="${p.id}" aria-label="On court ${esc(p.name)}"${chosen.has(p.id) && p.pf < 5 ? ' checked' : ''}${p.pf >= 5 || v.done ? ' disabled' : ''}></td><td class="${p.energy < 60 ? 'warn' : ''}">${p.energy}</td><td>${p.pf}</td><td>${p.pts}</td><td>${Math.round(p.sec / 60)}</td></tr>`).join(''))
    + `<button data-act="sub"${v.done ? ' disabled' : ''}>Make substitution (${chosen.size}/5)</button>`
    + (me.manual ? `<button class="ghost" data-act="assist">Let the assistant substitute</button>` : `<p><small>The assistant is handling substitutions.</small></p>`);
  const views: [string, string][] = v.done ? [['court', 'Court'], ['feed', 'Plays'], ['subs', 'Players']] : [['court', 'Court'], ['feed', 'Plays'], ['subs', 'Subs'], ['timeout', `Timeout ${me.timeouts}`], ['tactics', 'Tactics'], ['match', 'Matchups']];
  const view = current('live', views.map(x => x[0]));
  html += seg('live', views);
  if (view === 'court') return html + `<div id="court-slot"></div>` + seg('speed', [['1', 'Normal'], ['2', 'Fast'], ['4', 'Very fast']]);
  if (view === 'feed') return html + (coach!.match.events.length ? feed : '<p>Press Next play to tip off.</p>');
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

/** Where the latest step's events begin, and the game as it was just before it. */
let lastStep = 0, watching = false, boardBefore: LiveView | undefined;
function stopWatching() { watching = false; }
/** What the court needs to act out the latest step. */
function courtStep(): Step {
  const v = coach!.match.view(), before = boardBefore ?? v, plays = coach!.match.events.slice(lastStep);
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
  if (!slot || !coach) return;
  const v = coach.match.view(), events = coach.match.events, fresh = events.slice(lastStep);
  const latest = fresh.length ? fresh : events.slice(-1);
  const line = !latest.length ? 'Press Watch or Next play to tip off.' : animating() ? when(latest[0].period, latest[0].clock) : `${when(latest[0].period, latest[0].clock)} · ${latest.map(e => e.text).join('. ')}`;
  const team = (i: 0|1): CourtTeam => ({ color: club(v.sides[i].clubId).color, five: v.sides[i].players.filter(p => p.on), tactics: v.sides[i].tactics });
  showCourt(slot, [team(0), team(1)], line);
}
/** Acts out the latest step, then carries on if the game is being watched. */
function act_out() {
  const period = boardBefore?.period;
  playCourt(courtStep(), () => {
    if (!season?.live || !coach || screen !== 'game') { watching = false; return; }
    const v = coach.match.view();
    if (v.done || v.period !== period) watching = false;
    if (watching) watch();
    else if (current('live', ['court', 'feed', 'subs', 'timeout', 'tactics', 'match']) === 'court') render();
  });
}
/** Plays the game out a possession at a time until the quarter ends. */
function watch() {
  if (!season?.live || !coach || screen !== 'game') return stopWatching();
  watching = true;
  // A step that only burns clock shows nothing, so this moves on until something happens.
  advance('play');
  act_out(); save(); render();
}

/** Sends a coaching command and remembers it, so the game can be restored later. */
function command(cmd: Command, fail: string) {
  if (!season?.live || !coach) return;
  liveNote = coach.match.apply(coach.side, cmd) ? '' : fail;
  if (!liveNote) season.live.actions.push({ at: coach.match.steps, cmd });
}
function advance(to: string) {
  if (!season?.live || !coach) return;
  const m = coach.match, start = m.view(), events = m.events.length;
  liveNote = '';
  lastStep = events; boardBefore = start;
  while (!m.done) {
    lastStep = m.events.length; boardBefore = m.view();
    m.step();
    const v = m.view();
    if (to === 'play' && m.events.length > events) break;
    if (to !== 'end' && v.period !== start.period) break;
    if (to === 'two' && start.clock - v.clock >= 120) break;
  }
  season.live.at = m.steps;
  draft = undefined;
}
if (season?.live) { coach = liveMatch(season); if (!coach) delete season.live; }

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
  stopSim(); simNote = ''; flash = '';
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
  if (why || sim.left <= 0) { simNote = [why, tally(run)].filter(Boolean).join('. '); sim = undefined; if (why) { tab = 'home'; sub.home = 'now'; open = undefined; } }
  else sim.timer = window.setTimeout(tick, autoGames ? 200 : 450);
  if (!sim) keepBackup();
  render();
}

/** The new career screen: choose a league, look a club over, then take the job. */
let pickLeague = 'el', pickClub: string | undefined, pickSearch = '', preview: Season | undefined, pickSeed = 0;
// The coach being set up for a new career.
let profile: K.Coach = { name: '', age: 40, nat: 'lt', background: 'amateur', style: 'tactician' }, profileRules: K.Rules = 'always';
// Chosen in Settings, and kept for the careers you start later.
const RULES_KEY = 'bm-rules';
const savedRules = (): K.Rules => { try { const v = localStorage.getItem(RULES_KEY); if (v && v in K.RULES) return v as K.Rules; } catch { /* use the default */ } return 'always'; };
const currentRules = () => (season ? K.rulesOf(season) : savedRules());
const reputationOf = () => K.BACKGROUNDS[profile.background].reputation;
const lockedFor = (c: Entry) => K.limitsStart(profileRules) && K.required(c, profile.nat) > reputationOf();
/** A new career starts with the coach, on a list of clubs from his own country when there is one. */
function newCoach() {
  if (season?.career.coach) profile = { ...season.career.coach };
  profileRules = currentRules();
  screen = 'coach'; newPicker();
  pickLeague = profile.nat in NATIONS ? profile.nat : pickLeague;
}
const choices = (list: [string, string][], value: string) => list.map(([v, label]) => `<option value="${v}"${v === value ? ' selected' : ''}>${esc(label)}</option>`).join('');
const rulesSelect = (value: K.Rules) => `<label>Reputation limits<select id="rules">${choices(Object.entries(K.RULES), value)}</select></label>`;
const nationalities = (): [string, string][] => [...Object.entries(NATIONS).filter(([k]) => k !== 'int').map(([k, n]): [string, string] => [k, k === 'nba' ? 'United States' : n.label]), ['other', 'Other']];
function coachScreen() {
  const p = profile;
  return `<div class="narrow"><button class="ghost back" data-act="menu">← Main menu</button><h1>Your coach</h1><div class="card"><div class="grid">`
    + `<label>Name<input id="coach-name" maxlength="24" placeholder="Coach" value="${esc(p.name)}"></label>`
    + `<label>Age<select id="coach-age">${choices(Array.from({ length: 41 }, (_, i): [string, string] => [String(25 + i), String(25 + i)]), String(p.age))}</select></label>`
    + `<label>Nationality<select id="coach-nat">${choices(nationalities(), p.nat)}</select></label>`
    + `<label>Playing career<select id="coach-background">${choices(Object.entries(K.BACKGROUNDS).map(([k, v]): [string, string] => [k, v.label]), p.background)}</select></label>`
    + `<label>Speciality<select id="coach-style">${choices(Object.entries(K.STYLES).map(([k, v]): [string, string] => [k, v.label]), p.style)}</select></label></div>`
    + `<p>Starting reputation: <b>${reputationOf()}</b> · ${K.standing(reputationOf())}. ${K.STYLES[p.style].text}</p>`
    + `<button data-act="clubs">Choose your club</button></div></div>`;
}
const newPicker = () => { pickClub = undefined; preview = undefined; pickSearch = ''; pickSeed = (Math.random() * 2 ** 31) | 0; };
type Entry = Database['clubs'][number];
/** How good a squad is, on the same scale as the players: the average of its ten best. */
const squadRating = (c: Entry) => { const best = c.players.map(p => M.overall(p)).sort((a, b) => b - a).slice(0, 10); return Math.round(best.reduce((t, v) => t + v, 0) / (best.length || 1)); };
const ratingChip = (v: number) => `<span class="r r${v >= 75 ? 4 : v >= 68 ? 3 : v >= 60 ? 1 : 2}">${v}</span>`;
function leagues(): [string, string, Entry[]][] {
  return ([['el', db.competition, db.clubs.filter(inEL)],
    ...Object.entries(NATIONS).map(([key, n]) => [key, n.league, db.clubs.filter(c => !c.lower && clubNation(c) === key)])] as [string, string, Entry[]][]).filter(([, , list]) => list.length);
}
function pickList() {
  const q = pickSearch.trim().toLowerCase();
  const found = q ? db.clubs.filter(c => playable(c) && `${c.name} ${c.city}`.toLowerCase().includes(q)) : (leagues().find(l => l[0] === pickLeague) ?? leagues()[0])[2];
  const list = found.map(c => [c, squadRating(c)] as const).sort((a, b) => Number(lockedFor(a[0])) - Number(lockedFor(b[0])) || b[1] - a[1]);
  return list.length ? list.map(([c, v]) => `<button class="ghost${lockedFor(c) ? ' locked' : ''}" data-club="${c.id}"${c.id === pickClub ? ' aria-pressed="true"' : ''}><span class="badge" style="background:${c.color}">${esc(c.short)}</span><span><b>${esc(c.name)}</b>${lockedFor(c) ? `<small>🔒 Needs reputation ${K.required(c, profile.nat)}</small>` : ''}<small>${esc(c.city)}</small></span>${ratingChip(v)}</button>`).join('') : '<p>No club by that name.</p>';
}
function pickPreview() {
  if (!pickClub) return '<div class="card"><p>Tap a club to see its squad, money and what the board expects.</p></div>';
  // The preview is the career you get: same seed, so the money and the goal are exact.
  if (preview?.club !== pickClub) preview = newSeason(db, pickClub, pickSeed);
  const c = db.clubs.find(x => x.id === pickClub)!, e = preview.economy, at = clubNation(c);
  const comps = [inEL(c) ? db.competition : '', at ? NATIONS[at].league : '', c.ec ? 'EuroCup' : '', c.cl ? 'Champions League' : ''].filter(Boolean);
  const best = [...c.players].sort((a, b) => M.overall(b) - M.overall(a)).slice(0, 5);
  return `<div class="card"><div class="who"><span class="badge" style="background:${c.color}">${esc(c.short)}</span><div><h3>${esc(c.name)}</h3><small>${esc(comps.join(' · '))}</small></div></div>`
    + `<div class="stats three"><div><b>${squadRating(c)}</b><small>Squad</small></div><div><b>${M.money(e.salaryBudget)}</b><small>Salary budget</small></div><div><b>${M.money(e.cash)}</b><small>Cash</small></div></div>`
    + `<p>Board goal: <b>${esc(M.GOALS[e.goal])}</b></p>`
    + (lockedFor(c) ? `<p class="warn">🔒 This club wants a reputation of ${K.required(c, profile.nat)}. Yours is ${reputationOf()}.</p>`
      : `<p>Expects reputation ${K.required(c, profile.nat)} · yours ${reputationOf()}</p><button data-start="1">Manage this club</button>`)
    + `<h2>Best players</h2>${best.map(p => `<div class="rating"><span>${esc(p.name)} <small>${p.pos}, ${p.age}</small></span>${ratingChip(overall(p))}</div>`).join('')}</div>`;
}
function picker() {
  return `<button class="ghost back" data-act="profile">← Your coach</button><h1>Choose your club</h1>`
    + `<p>Your reputation: <b>${reputationOf()}</b> · ${K.limitsStart(profileRules) ? 'locked clubs want a bigger name' : 'any club will take you'}</p>`
    + `<div class="pair"><select id="league" aria-label="League">${leagues().map(([key, name, list]) => `<option value="${key}"${key === pickLeague ? ' selected' : ''}>${esc(name)} (${list.length})</option>`).join('')}</select>`
    + `<input type="search" id="find" placeholder="Search all clubs" aria-label="Search all clubs" value="${esc(pickSearch)}"></div>`
    + `<div class="picker"><div class="picks">${pickList()}</div><div class="preview">${pickPreview()}</div></div>`;
}

function render() {
  app.classList.remove('shell');
  if (screen === 'game' && season?.live && coach) {
    const html = liveScreen(season, coach.match.view(), coach.side), cut = html.indexOf('<div class="seg"');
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
  const views = { home, team, market, finances, table, games, leaders, history };
  const labels: Record<string, string> = { home: 'Home', team: 'Squad', market: 'Market', games: 'Calendar', table: 'Tables', finances: 'Club', leaders: 'Leaders', history: 'History' };
  const main = ['home', 'team', 'market', 'games'];
  const p = open ? M.findPlayer(season, open) : undefined, mine = club(season.club), g = season.stage === 'offseason' || finished(season) || season.economy.fired ? undefined : nextFixture(season)?.game;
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
    + (note ? `<p class="warn">${note}</p>` : '') + (p ? player(season, p) : views[tab as keyof typeof views](season))
    + `</div>`;
}

let confirmQuit = false;
app.addEventListener('click', e => {
  const b = (e.target as HTMLElement).closest('button'); if (!b) return;
  const { club: pick, tab: to, act, player: who, job, sell, keep, month, sub: section, pos, counter, deals, mood: chat, hire: staffPick, promote: up, drop, press: reply, ask, build } = b.dataset;
  // Any button stops the days passing.
  const wasSimming = !!sim, stopped = sim; stopSim();
  const wasWatching = watching; stopWatching();
  if (act === 'pause') { render(); return; }
  if (act === 'export') { void exportSave(); return; }
  if (act === 'watch') { if (!wasWatching) { sub.live = 'court'; if (animating()) { watching = true; render(); } else watch(); } return; }
  if (act === 'stop') { if (sim === undefined && wasSimming) simNote = tally(stopped!); render(); return; }
  if (act === 'sim') { if (!wasSimming) startSim(); return; }
  if (b.dataset.more) { more = !more; render(); return; }
  if (deals) { tab = 'market'; sub.market = 'talks'; open = undefined; flash = ''; render(); scrollTo(0, 0); return; }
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
    more = false; confirmQuit = false; open = undefined; flash = ''; render(); scrollTo(0, 0); return;
  }
  if (pick) {
    pickClub = pick; render();
    // Held upright, the club card sits above the list.
    document.querySelector('.preview')?.scrollIntoView({ block: 'nearest' }); return;
  }
  if (b.dataset.start && season && !season.economy.fired && b.dataset.sure === undefined) { b.dataset.sure = ''; b.textContent = 'Tap again to replace your career'; return; }
  if (to || who || act === 'next' || act === 'offseason') window.scrollTo(0, 0);
  if (to) more = false;
  if (section) { const [key, id] = section.split(':'); sub[key] = id; if (key === 'speed') { setSpeed(Number(id)); if (wasWatching) watching = true; } render(); return; }
  if (pos) { posFilter = pos; render(); return; }
  if ((chat || staffPick) && season) {
    const [first, second] = (chat ?? staffPick)!.split(':');
    flash = (chat ? talk(season, second, first as 'promise' | 'explain') : hire(season, first as StaffRole, second)).text;
    save(); render(); return;
  }
  if (season && up) { flash = A.promote(season, up).text; save(); render(); return; }
  if (season && drop) {
    if (b.textContent !== 'Tap again') { b.textContent = 'Tap again'; return; }
    A.release(season, drop); flash = ''; save(); render(); return;
  }
  if (season && reply) { flash = P.answer(season, Number(reply)).text; save(); render(); return; }
  if (season && build) { flash = Fac.upgrade(season, build as Fac.Facility).text; save(); render(); return; }
  if (season && ask) { flash = P.askBoard(season, ask as P.Ask).text; save(); render(); return; }
  if (month) { calMonth = (calMonth ?? 0) + Number(month); render(); return; }
  if (to) calMonth = undefined;
  if (season && (sell || keep || counter)) {
    const id = (sell || keep || counter)!, price = () => Number((document.getElementById(`ask-${id}`) as HTMLInputElement).value);
    flash = T.answerOffer(season, id, counter ? price() : sell ? 'accept' : 'reject').text; save(); render(); return;
  }
  if (job && season) { C.takeJob(season, job); flash = `You are now the coach of ${club(job).name}.`; last = undefined; save(); render(); scrollTo(0, 0); return; }
  if (season && act === 'coach') {
    if (season.lineup.starters.length !== 5) tab = 'team';
    else { season.live = { v: 6, at: 0, actions: [] }; coach = liveMatch(season); draft = undefined; liveNote = ''; sub.live = 'court'; lastStep = 0; resetCourt(); if (!coach) delete season.live; }
    save(); render(); scrollTo(0, 0); return;
  }
  if (season && b.dataset.draft !== undefined) { flash = draftPick(season, b.dataset.draft || undefined).text; save(); render(); return; }
  if (season?.live && coach) {
    const { go, talk } = b.dataset;
    if (go === 'play') { advance(go); act_out(); }
    else if (go) { advance(go); skipCourt(courtStep()); }
    else if (talk) command({ t: 'timeout', talk: talk as Talk }, 'No timeout available now.');
    else if (act === 'sub') { if (draft) command({ t: 'five', ids: [...draft] }, 'Pick exactly five players.'); if (!liveNote) draft = undefined; }
    else if (act === 'assist') { command({ t: 'auto' }, ''); draft = undefined; }
    else if (act === 'confirm') { last = playToday(season, coach.match.result()) ?? last; coach = undefined; tab = 'home'; sub.home = 'last'; scrollTo(0, 0); }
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
  if (who && season) { open = who; more = false; flash = ''; sub.player = T.talkFor(season, who) ? 'contract' : 'ratings'; offerRole = T.talkFor(season, who)?.want?.role ?? 'rotation'; offerYears = undefined; render(); scrollTo(0, 0); return; }
  if (to || act === 'back') { open = undefined; flash = ''; }
  if (b.dataset.start && preview) { K.hire(preview, { ...profile, name: profile.name.trim() || 'Coach' }, profileRules); season = preview; preview = undefined; last = undefined; coach = undefined; tab = 'home'; screen = 'game'; save(); keepBackup(); }
  else if (to) tab = to;
  else if (act === 'back') { render(); return; }
  else if (!season) return;
  else if (act === 'restart') { newCoach(); scrollTo(0, 0);
  } else if (act === 'offseason') { flash = ''; C.startOffseason(season); }
  else if (act === 'next') {
    if (T.talks(season).some(x => x.stage !== 'closed') && b.dataset.sure === undefined) { b.dataset.sure = ''; b.textContent = 'Tap again: unanswered talks will end'; return; }
    flash = ''; if (C.startNextSeason(season, db)) last = undefined; }
  else if (act === 'hurt' && open) { const i = season.career.injuries[open]; if (i?.knock) i.playHurt = !i.playHurt; }
  else if (act === 'trade') {
    const reply = T.proposeTrade(season, swap.with, [...swap.give], [...swap.get]);
    flash = reply.text;
    if (reply.ok) { swap.give.clear(); swap.get.clear(); }
  }
  else if (b.dataset.cover && open) flash = X.signCover(season, open, b.dataset.cover).text;
  else if (b.dataset.option) flash = X.useOption(season, b.dataset.option).text;
  else if (act === 'auto') season.lineup = M.autoLineup(season);
  else if (act === 'offer' && open) {
    const val = (id: string) => Math.round(Number((document.getElementById(id) as HTMLInputElement).value));
    const nba = (document.getElementById('nba') as HTMLInputElement).checked;
    flash = T.propose(season, open, { salary: val('salary'), years: val('years'), role: offerRole, bonus: val('bonus'), signing: val('signing'), nba,
      option: (document.getElementById('option') as HTMLInputElement).checked || undefined, release: val('release') ? val('release') * val('salary') : undefined }).text;
    offerYears = undefined;
  } else if (act === 'meet' && open) { const want = T.talkFor(season, open)?.want; if (want) flash = T.propose(season, open, want).text;
  } else if (act === 'bid' && open) flash = T.bid(season, open, Number((document.getElementById('fee') as HTMLInputElement).value)).text;
  else if (act === 'withdraw' && open) flash = T.withdraw(season, open).text;
  else if (act === 'summerday') { const said = summerDay(season); flash = said.join(' ') || 'A day passes.';
  } else if (act === 'release' && open) {
    if (!confirmQuit) { confirmQuit = true; b.textContent = 'Tap again to release him'; return; }
    flash = M.release(season, open).text;
  } else if (act === 'loanOut' && open) flash = T.offerOnLoan(season, open).text;
  else if (act === 'loanIn' && open) flash = T.askLoan(season, open, Number((document.getElementById('share') as HTMLSelectElement).value)).text;
  else if (act === 'friendly') flash = D.friendly(season, (document.getElementById('opponent') as HTMLSelectElement).value).text;
  else if (act === 'scout' && open) flash = M.toggleScout(season, open).text;
  else if (act === 'play') {
    if (season.lineup.starters.length !== 5) { tab = 'team'; }
    else { flash = ''; simNote = ''; sub.home = 'now'; tab = 'home'; open = undefined; last = playToday(season) ?? last; }
  }
  confirmQuit = false; save(); render(); if (to || b.dataset.start) scrollTo(0, 0);
});
// Only the list is redrawn while typing, so the search box keeps the cursor.
app.addEventListener('input', e => {
  const el = e.target as HTMLInputElement;
  if (el.id === 'coach-name') { profile.name = el.value; return; }
  if (el.id !== 'find') return;
  pickSearch = el.value;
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
    profile = { ...profile, [key]: key === 'age' ? Number(el.value) : el.value };
    if (key === 'nat' && el.value in NATIONS) pickLeague = el.value;
    render(); return;
  }
  if (el.id === 'league') { pickLeague = el.value; pickSearch = ''; newPicker(); render(); return; }
  if (el.id === 'edit-club') { editing = el.value; nameNote = []; render(); return; }
  if (el.id === 'save-file') { const f = el.files?.[0]; if (f) void importSave(f); return; }
  if (el.id === 'file') {
    const f = el.files?.[0];
    if (f && f.size > N.MAX_SIZE) { nameNote = ['The file is too large.']; render(); }
    else f?.text().then(importText);
    return;
  }
  if (!season) return;
  if (season.live && coach) {
    const { five, live: key, guard } = el.dataset, me = coach.match.view().sides[coach.side];
    if (five) {
      draft ??= new Set(me.players.filter(p => p.on).map(p => p.id));
      el.checked ? draft.add(five) : draft.delete(five);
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
  if (el.id === 'intensity') { season.career.intensity = el.value as C.Intensity; save(); return; }
  if (el.id === 'training') { season.career.training = el.value as C.Focus; save(); return; }
  if (el.id === 'plan' && open) { if (el.value) season.career.plans[open] = el.value as C.Focus; else delete season.career.plans[open]; save(); return; }
  if (el.id === 'academy') { A.setLevel(season, Number(el.value)); save(); render(); return; }
  if (el.id === 'swapWith') { swap = { with: el.value, give: new Set(), get: new Set() }; flash = ''; render(); return; }
  if (el.dataset.trade) {
    const [side, id] = el.dataset.trade.split(':') as ['give'|'get', string];
    if (el.checked) swap[side].add(id); else swap[side].delete(id);
    flash = ''; render(); return;
  }
  if (el.id === 'from') { from = el.value; render(); return; }
  if (el.id === 'role') { offerRole = el.value as M.Role; flash = ''; render(); return; }
  if (el.id === 'years') { offerYears = Number(el.value); flash = ''; render(); return; }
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
  if (v) { season = v.season; last = v.last; keepBackup(); }
  if (warning) { note = warning; menuNote = warning; }
  render();
});
