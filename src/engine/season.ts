import type { Order } from './orders.ts';
import { crowdBoost } from './business.ts';
import { arrivals, record, played as settled } from './settling.ts';
import { gameDate } from './calendar.ts';
import { learn, type Knows } from './system.ts';
import { edge } from './staff.ts';
import type { Plan } from './match.ts';
import type { Draft } from './draft.ts';
import { startChampions, championsPending, progressChampions } from './champions.ts';
import { Rng } from './rng.ts';
import { createMatch, defaultLineup, type Lineup, type Command, type Match } from './match.ts';
import { DEFAULT_TACTICS, type Database, type Tactics, type MatchResult } from './types.ts';
import { startEconomy, afterRound, afterSecondary, type Economy } from './market.ts';
import { startEuroCup, euroPending, progressEuroCup } from './eurocup.ts';
import { inEL, primary, clubNation, nationFor, startDomestic, domesticPending, progressDomestic, type League, type Cup, type Nation } from './domestic.ts';
import type { Role } from './roles.ts';
import { moraleAfterGame } from './morale.ts';
import { recordGame } from './records.ts';
import { pressAfterGame } from './press.ts';
import { hasStyle } from './coach.ts';
import { startCareer, matchSquad, injuriesAfterRound, type Career } from './career.ts';

export type Stage = 'regular'|'playin'|'playoffs'|'semis'|'final'|'done'|'offseason';
export interface Game { stage: Stage; round: number; home: string; away: string; hs?: number; as?: number; series?: string; week?: number }
export type Slot = 'el'|'ec'|'cl'|'lt'|'cup';
/** The order the competitions are played in within one matchday: your main one first. */
export const slotOrder = (s: Season): Slot[] => (primary(s) === 'el' ? ['el','ec','cl','cup','lt'] : ['lt','el','ec','cl','cup']);
export interface Totals { g:number; sec:number; pts:number; reb:number; ast:number; stl:number; blk:number }
export interface Season {
  version: 3; career: Career; seed: number; club: string; world: Database; economy: Economy; tactics: Tactics; lineup: Lineup;
  /** What single players have been told to do in matches. */ orders?: Record<string, Order>;
  stage: Stage; round: number; games: Game[]; seeds: string[]; champion?: string;
  stats: Record<string, Totals>;
  /** Lithuanian league and cup. Missing in careers started before they were added. */
  lt?: League; cup?: Cup; week?: number; slot?: Slot; /** The NBA draft, during the summer. */ draft?: Draft;
  /** The EuroCup, when enough of its clubs are in the game. */ ec?: League; /** The Champions League. */ cl?: League;
  /** Whose league and cup are played (the fields above keep their old names). */ nation?: Nation;
  /** A match being coached: replaying these commands from the same seed restores it exactly. */
  roles?: Record<string, Role>; /** The date the manager has reached. */ talks?: import('./talks.ts').Talk[]; today?: number; /** How well your team knows each tactical choice. */ system?: Knows; /** Matchups and late-game orders set before a game. */ plan?: Plan;
  live?: { v?: number /* 4: plans and computer styles, 5: learned systems */; at: number; actions: { at: number; cmd: Command }[] };
}
export interface Row { id: string; w: number; l: number; pf: number; pa: number }
export const ROUNDS = 38;

/** Double round robin (circle method); the second half swaps home and away. */
export function makeSchedule(ids: string[], seed: number): Game[] {
  const rng = new Rng(seed), t = [...ids];
  for (let i = t.length - 1; i > 0; i--) { const j = rng.int(0, i); [t[i], t[j]] = [t[j], t[i]]; }
  const n = t.length, half: Game[] = [];
  for (let r = 0; r < n - 1; r++) {
    const ring = [t[0], ...Array.from({ length: n - 1 }, (_, i) => t[1 + ((i + r) % (n - 1))])];
    for (let i = 0; i < n / 2; i++) {
      let h = ring[i], a = ring[n - 1 - i];
      if ((i === 0 ? r : i) % 2) [h, a] = [a, h];
      half.push({ stage: 'regular', round: r + 1, home: h, away: a });
    }
  }
  return [...half, ...half.map(g => ({ ...g, round: g.round + n - 1, home: g.away, away: g.home }))];
}

export function newSeason(db: Database, club: string, seed: number): Season {
  const c = db.clubs.find(x => x.id === club);
  if (!c) throw new Error(`Unknown club ${club}`);
  const world: Database = structuredClone(db);
  // Only the leagues this career can meet are kept, which keeps saves small.
  const nation = nationFor(db.clubs, c);
  world.clubs = world.clubs.filter(x => inEL(x) || clubNation(x) === nation || nation !== 'nba' && (x.ec || x.cl) || x.lower && nation === 'lt');
  const s: Season = { version: 3, career: undefined as unknown as Career, seed, club, world, economy: undefined as unknown as Economy, tactics: { ...DEFAULT_TACTICS }, lineup: defaultLineup(c), stage: 'regular', round: 1,
    games: makeSchedule(db.clubs.filter(inEL).map(x => x.id), seed), seeds: [], stats: {} };
  startDomestic(s);
  startEuroCup(s);
  startChampions(s);
  s.economy = startEconomy(s);
  s.career = startCareer(s);
  record(s);
  openSeason(s);
  return s;
}

/** A week of preseason before the first matchday. */
export function openSeason(s: Season) {
  delete s.today;
  const g = pending(s)[0];
  if (g) s.today = gameDate(s, s.slot ?? 'el', g) - 7 * 86_400_000;
}

/** Brings a season saved by an earlier prototype up to date without losing progress. */
export function upgradeSave(db: Database, old: any): Season {
  // Injuries used to be counted in matchdays.
  for (const i of Object.values<any>(old.career?.injuries ?? {})) if (i.until === undefined) {
    const g = pending(old)[0];
    i.until = (g ? gameDate(old, old.slot ?? 'el', g) : Date.UTC(old.career.year + 1, 5, 1)) + i.rounds * 4 * 86_400_000;
    delete i.rounds;
  }
  if (old.version === 3) return old as Season;
  const s = old as Season;
  if (old.version === 1) { s.world = structuredClone(db); s.world.clubs = s.world.clubs.filter(inEL); s.economy = startEconomy(s); }
  s.version = 3;
  s.career = startCareer(s);
  record(s);
  return s;
}

/** Wins, then head-to-head wins and point difference among tied clubs, then overall difference and points. */
export function rankTable(clubs: string[], games: Game[]): Row[] {
  const played = games.filter(g => g.stage === 'regular' && g.hs !== undefined);
  const table = (ids: Set<string>, games: Game[]) => {
    const rows = new Map<string, Row>([...ids].map(id => [id, { id, w: 0, l: 0, pf: 0, pa: 0 }]));
    for (const g of games) {
      const h = rows.get(g.home), a = rows.get(g.away), hw = g.hs! > g.as!;
      if (h) { h.pf += g.hs!; h.pa += g.as!; hw ? h.w++ : h.l++; }
      if (a) { a.pf += g.as!; a.pa += g.hs!; hw ? a.l++ : a.w++; }
    }
    return rows;
  };
  const all = table(new Set(clubs), played);
  const mini = new Map<string, Row>();
  for (const wins of new Set([...all.values()].map(r => r.w))) {
    const tied = new Set([...all.values()].filter(r => r.w === wins).map(r => r.id));
    for (const [id, r] of table(tied, played.filter(g => tied.has(g.home) && tied.has(g.away)))) mini.set(id, r);
  }
  const diff = (r: Row) => r.pf - r.pa;
  return [...all.values()].sort((a, b) => b.w - a.w || a.l - b.l || mini.get(b.id)!.w - mini.get(a.id)!.w
    || diff(mini.get(b.id)!) - diff(mini.get(a.id)!) || diff(b) - diff(a) || b.pf - a.pf || a.id.localeCompare(b.id));
}

export const standings = (s: Season) => rankTable(s.world.clubs.filter(inEL).map(c => c.id), s.games);

const winner = (g: Game) => (g.hs! > g.as! ? g.home : g.away);
const loser = (g: Game) => (g.hs! > g.as! ? g.away : g.home);

/** Games that are due now. */
export const pending = (s: Season): Game[] => s.slot === 'lt' || s.slot === 'cup' ? domesticPending(s, s.slot)
  : s.slot === 'ec' ? euroPending(s) : s.slot === 'cl' ? championsPending(s)
  : s.games.filter(g => g.stage === s.stage && g.round === s.round && g.hs === undefined);

/** Every competition is over. */
export const finished = (s: Season) => s.stage === 'done' && (!s.lt || s.lt.stage === 'done') && (!s.ec || s.ec.stage === 'done') && (!s.cl || s.cl.stage === 'done');

/** Moves to the next matchday that has games. Your main competition is played first each week. */
function nextSlot(s: Season) {
  if (!s.lt) return;
  const order = slotOrder(s);
  let at = order.indexOf(s.slot!);
  for (let i = 0; i < 200 && !finished(s); i++) {
    if (++at >= order.length) { at = 0; s.week!++; }
    s.slot = order[at];
    if (pending(s).length) return;
  }
}

/** When nothing is pending, move to the next round or stage and create its games. */
function progress(s: Season) {
  const add = (stage: Stage, round: number, home: string, away: string, series?: string) => s.games.push({ stage, round, home, away, series });
  const of = (stage: Stage, series?: string) => s.games.filter(g => g.stage === stage && (!series || g.series === series));
  const go = (stage: Stage, round = 1) => { s.stage = stage; s.round = round; };
  if (s.stage === 'regular') {
    if (s.round < ROUNDS) return void s.round++;
    s.seeds = standings(s).slice(0, 10).map(r => r.id);
    go('playin'); add('playin', 1, s.seeds[6], s.seeds[7], '7v8'); add('playin', 1, s.seeds[8], s.seeds[9], '9v10');
  } else if (s.stage === 'playin') {
    const a = of('playin', '7v8')[0], b = of('playin', '9v10')[0];
    if (s.round === 1) { s.round = 2; add('playin', 2, loser(a), winner(b), '8th'); return; }
    s.seeds = [...s.seeds.slice(0, 6), winner(a), winner(of('playin', '8th')[0])];
    go('playoffs');
    for (const [hi, lo] of [[0, 7], [3, 4], [1, 6], [2, 5]]) add('playoffs', 1, s.seeds[hi], s.seeds[lo], `${hi + 1}v${lo + 1}`);
  } else if (s.stage === 'playoffs') {
    const winners: string[] = [];
    let open = false;
    for (const key of ['1v8', '4v5', '2v7', '3v6']) {
      const games = of('playoffs', key), [hi, lo] = [games[0].home, games[0].away];
      const wins = (id: string) => games.filter(g => winner(g) === id).length;
      if (wins(hi) === 3) winners.push(hi);
      else if (wins(lo) === 3) winners.push(lo);
      else {
        open = true;
        const home = s.round + 1 === 3 || s.round + 1 === 4 ? lo : hi; // 2-2-1
        add('playoffs', s.round + 1, home, home === hi ? lo : hi, key);
      }
    }
    if (open) return void s.round++;
    go('semis'); add('semis', 1, winners[0], winners[1], 'SF1'); add('semis', 1, winners[2], winners[3], 'SF2');
  } else if (s.stage === 'semis') {
    go('final'); add('final', 1, winner(of('semis', 'SF1')[0]), winner(of('semis', 'SF2')[0]), 'Final');
  } else if (s.stage === 'final') {
    s.champion = winner(of('final')[0]); s.stage = 'done';
  }
}

const gameSeed = (s: Season, g: Game) => {
  const games = s.slot === 'lt' ? s.lt!.games : s.slot === 'cup' ? s.cup!.games : s.slot === 'ec' ? s.ec!.games : s.slot === 'cl' ? s.cl!.games : s.games;
  return (s.seed + games.indexOf(g) * 7919 + (s.slot === 'lt' ? 500009 : s.slot === 'cup' ? 900001 : s.slot === 'ec' ? 1300021 : s.slot === 'cl' ? 1700023 : 0)) >>> 0;
};
/** Final Four games are played on a neutral court; the domestic league's finals are not. */
const isNeutral = (s: Season, g: Game) => (s.slot === 'el' || s.slot === 'cup' || s.slot === 'cl' || !s.slot) && (g.stage === 'semis' || g.stage === 'final');

function setup(s: Season, g: Game): Match {
  const club = (id: string) => s.world.clubs.find(c => c.id === id)!;
  const isHome = g.home === s.club, isAway = g.away === s.club;
  const home = matchSquad(s, club(g.home)), away = matchSquad(s, club(g.away));
  return createMatch(home.club, away.club, {
    seed: gameSeed(s, g), neutral: isNeutral(s, g), log: isHome || isAway,
    home: isHome ? s.tactics : undefined, away: isAway ? s.tactics : undefined,
    homeLineup: home.lineup, awayLineup: away.lineup,
    homeRoles: isHome ? s.roles : undefined, awayRoles: isAway ? s.roles : undefined,
    homeOrders: isHome ? s.orders : undefined, awayOrders: isAway ? s.orders : undefined,
    // A game saved half-way by the previous version must replay as it was played.
    ...((!s.live || (s.live.v ?? 0) >= 5) && { homeKnows: isHome ? s.system ?? {} : undefined, awayKnows: isAway ? s.system ?? {} : undefined }),
    aiStyle: !(isHome || isAway) || !s.live || (s.live.v ?? 0) >= 4,
    ...((!s.live || (s.live.v ?? 0) >= 4) && s.plan && { homePlan: isHome ? s.plan : undefined, awayPlan: isAway ? s.plan : undefined }),
    aiPress: !(isHome || isAway) || !s.live || (s.live.v ?? 0) >= 3,
    noBreaks: (isHome || isAway) && !!s.live && (s.live.v ?? 0) < 6,
    big: g.stage !== 'regular' || s.slot === 'cup', noNerves: (isHome || isAway) && !!s.live && (s.live.v ?? 0) < 7, noFit: (isHome || isAway) && !!s.live && (s.live.v ?? 0) < 8,
    ...(isHome && (!s.live || (s.live.v ?? 0) >= 9) && { crowd: crowdBoost(s, g.away, g.stage !== 'regular') }),
    ai: s.live && !s.live.v && (isHome || isAway) ? undefined : [!isHome, !isAway],
  });
}

/** The user's game this round, rebuilt up to where the coach left it. */
export function liveMatch(s: Season): { match: Match; side: 0|1; game: Game } | undefined {
  const game = pending(s).find(g => g.home === s.club || g.away === s.club);
  if (!game || s.stage === 'offseason' || s.economy.fired) return;
  const side = game.home === s.club ? 0 : 1, match = setup(s, game);
  for (const a of s.live?.actions ?? []) { while (match.steps < a.at && !match.done) match.step(); match.apply(side, a.cmd); }
  while (match.steps < (s.live?.at ?? 0) && !match.done) match.step();
  return { match, side, game };
}

/** Plays one matchday. Returns the full result of the user's game, if they had one. */
function playSlot(s: Season, coached?: MatchResult): MatchResult | undefined {
  let mine: MatchResult | undefined;
  arrivals(s);
  const slot = s.slot ?? 'el', played = pending(s), stage = slot === 'lt' ? s.lt!.stage as Stage : slot === 'ec' ? s.ec!.stage as Stage : slot === 'cl' ? s.cl!.stage as Stage : slot === 'cup' ? 'regular' : s.stage;
  const date = gameDate(s, slot, played[0]);
  const stats = slot === 'el' ? s.stats : slot === 'ec' ? s.ec!.stats : slot === 'cl' ? s.cl!.stats : s.lt!.stats;
  for (const g of played) {
    const isHome = g.home === s.club, isAway = g.away === s.club;
    let m = isHome || isAway ? coached : undefined;
    if (!m) { const match = setup(s, g); while (!match.done) match.step(); m = match.result(); }
    g.hs = m.teams[0].score; g.as = m.teams[1].score;
    if (s.week) g.week ??= s.week;
    if (isHome || isAway) { mine = m; learn(s.system ??= {}, s.tactics, edge(s, 'assistant') + (hasStyle(s, 'tactician') ? 0.35 : 0)); }
    for (const team of m.teams) for (const l of team.lines) {
      if (l.sec <= 0) continue;
      if (team.clubId === s.club && l.pts > (s.career.best?.pts ?? 0)) s.career.best = { name: l.name, pts: l.pts, year: s.career.year };
      injuriesAfterRound.played.push({ id: l.id, minutes: l.sec / 60 });
      const t = (stats[l.id] ??= { g:0, sec:0, pts:0, reb:0, ast:0, stl:0, blk:0 });
      t.g++; t.sec += Math.round(l.sec); t.pts += l.pts; t.reb += l.oreb + l.dreb; t.ast += l.ast; t.stl += l.stl; t.blk += l.blk;
    }
  }
  settled(s, new Set(played.flatMap(g => [g.home, g.away])));
  delete s.live;
  if (mine) { moraleAfterGame(s, mine); recordGame(s, mine); pressAfterGame(s, mine); }
  if (slot === 'el') progress(s); else if (slot === 'ec') progressEuroCup(s); else if (slot === 'cl') progressChampions(s); else progressDomestic(s, slot);
  if (slot === primary(s)) afterRound(s, stage, played);
  else afterSecondary(s, slot, played);
  injuriesAfterRound(s, stage, slot, date);
  s.today = Math.max(s.today ?? date, date);
  nextSlot(s);
  return mine;
}

/** Plays the current matchday only. */
export function playNext(s: Season, coached?: MatchResult): MatchResult | undefined {
  if (finished(s) || s.stage === 'offseason' || s.economy.fired) return;
  return playSlot(s, coached);
}

/** Whether the current matchday needs the user. Other competitions are played in the background. */
function userSits(s: Season) {
  const mine = pending(s).some(g => g.home === s.club || g.away === s.club);
  return !mine && (s.slot === 'lt' || s.slot === 'cup' || s.slot === 'ec' || s.slot === 'cl' || primary(s) === 'lt');
}

/** Plays your next matchday, then any that do not involve you. */
export function playRound(s: Season, coached?: MatchResult): MatchResult | undefined {
  if (finished(s) || s.stage === 'offseason' || s.economy.fired) return;
  const mine = playSlot(s, coached);
  while (s.lt && !finished(s) && !s.economy.fired && userSits(s)) playSlot(s);
  return mine;
}
