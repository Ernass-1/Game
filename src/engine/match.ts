import { reaction, type Tone } from './speech.ts';
import { fits } from './fit.ts';
import { nerve, NERVE_SWING } from './nerve.ts';
import { drag, OFFENSE, DEFENSE, type Knows } from './system.ts';
import { Rng } from './rng.ts';
import { trait, by, type Trait } from './traits.ts';
import { ROLES, roleBonus, preferredRole, type Role } from './roles.ts';
import { ORDERS, type Order } from './orders.ts';
import { DEFAULT_TACTICS, type Attribute, type Club, type Act, type Event, type Line, type MatchResult, type Player, type Tactics } from './types.ts';

/** Calibration knobs, tuned with scripts/calibrate.ts */
export const TUNE = {
  two: { rim: 0.605, post: 0.50, mid: 0.44 }, three: 0.348, ft: 0.768,
  turnover: 0.152, stealShare: 0.51, floorFoul: 0.17, shootFoul: { rim: 0.172, post: 0.15, mid: 0.055, three: 0.02 },
  block: { rim: 0.066, post: 0.05, mid: 0.02, three: 0.005 }, offReb: 0.33, assist: 0.61,
  homeEdge: 1.6, possession: 14.7,
  // The 48-minute game is played faster, with more threes and blocks and fewer fouls away from the shot.
  nba: { possession: 13.3, threes: 1.12, blocks: 1.3, floorFoul: 0.12, shootFoul: 1.17, turnover: 0.91, offReb: -0.07 },
};
type Shot = 'rim'|'post'|'mid'|'three';
interface P { p: Player; line: Line; energy: number; on: boolean; target: number; form: number; role?: Role; order?: Order; liked?: Role; trait?: Trait; swing?: number; fit?: number; /** What the last team talk did for him. */ words?: number }
interface Side {
  club: Club; tac: Tactics; /** The plan the squad's fit was last worked out for. */ fitFor?: Tactics; squad: P[]; score: number; quarters: number[]; fouls: number;
  manual: boolean; /** The period of the last team talk. */ spoke?: number; boost: number; boostLeft: number; timeouts: number; lateTimeouts: number;
  matchups: Record<string, string>; double: string; goTo: string; fouling: boolean;
}
export type Talk = 'calm'|'demand'|'encourage';
export type Command =
  | { t: 'five'; ids: string[] } | { t: 'auto' } | { t: 'tactics'; tactics: Tactics }
  | { t: 'timeout'; talk: Talk } | { t: 'matchup'; attacker: string; defender: string }
  | { t: 'speech'; tone: Tone }
  | { t: 'double'; id: string } | { t: 'goto'; id: string } | { t: 'fouling'; on: boolean };
export interface LiveView {
  period: number; clock: number; done: boolean; score: [number, number];
  sides: { clubId: string; tactics: Tactics; manual: boolean; timeouts: number; fouls: number; matchups: Record<string, string>; double: string; goTo: string; fouling: boolean;
    players: (Line & { energy: number; on: boolean })[] }[];
}

/** NBA games have four quarters of twelve minutes; everyone else plays tens. */
export const gameMinutes = (c: Club) => (c.nat === 'nba' ? 48 : 40);
const LONG_TARGETS = [35, 34, 33, 32, 31, 18, 17, 16, 14, 10, 0, 0];
const MIN_TARGETS = [29, 28, 28, 27, 26, 15, 15, 13, 12, 7, 0, 0];
const overall = (p: Player) => Object.values(p.ratings).reduce((a, b) => a + b, 0);

export interface Lineup { starters: string[]; minutes: Record<string, number> }

/** Best player at each position starts, then the rest by ability. */
export function defaultLineup(club: Club): Lineup {
  const sorted = [...club.players].sort((a, b) => overall(b) - overall(a));
  const starters = (['PG','SG','SF','PF','C'] as const).map(pos => sorted.find(p => p.pos === pos)).filter((p): p is Player => !!p);
  const order = [...starters, ...sorted.filter(p => !starters.includes(p))];
  return { starters: order.slice(0, 5).map(p => p.id), minutes: Object.fromEntries(order.map((p, i) => [p.id, (club.nat === 'nba' ? LONG_TARGETS : MIN_TARGETS)[i] ?? 0])) };
}

function makeSide(club: Club, tac: Tactics, rng: Rng, lineup = defaultLineup(club), length = 40): Side {
  const first = new Set(lineup.starters);
  const order = [...club.players].sort((a, b) => Number(first.has(b.id)) - Number(first.has(a.id)) || (lineup.minutes[b.id] ?? 0) - (lineup.minutes[a.id] ?? 0));
  const squad = order.map((p, i): P => ({
    p, energy: 100, on: i < 5, target: (lineup.minutes[p.id] ?? 0) * 60 * length / gameMinutes(club), form: rng.normal(0, (110 - p.hidden.consistency) / 14) * by(p, { professional: 0.6 }), trait: trait(p),
    line: { id:p.id, name:p.name, pos:p.pos, sec:0, pts:0, m2:0,a2:0,m3:0,a3:0,ftm:0,fta:0, oreb:0,dreb:0,ast:0,stl:0,blk:0,tov:0,pf:0 },
  }));
  return { club, tac, squad, score: 0, quarters: [], fouls: 0, manual: false, boost: 0, boostLeft: 0, timeouts: 0, lateTimeouts: 0, matchups: {}, double: '', goTo: '', fouling: true };
}

/** What a coach settles before the game; matchups and the double team only hold against that opponent. */
export interface Plan { goTo?: string; fouling?: boolean; opponent?: string; matchups?: Record<string, string>; double?: string }

export interface Options { /** How well each side knows its choices; left out, it knows them all. */ homeKnows?: Knows; awayKnows?: Knows;
  homePlan?: Plan; awayPlan?: Plan; /** Computer coaches pick a game plan to suit their players. */ aiStyle?: boolean; seed: number; home?: Tactics; away?: Tactics; neutral?: boolean; log?: boolean; homeLineup?: Lineup; awayLineup?: Lineup;
  homeRoles?: Record<string, Role>; awayRoles?: Record<string, Role>;
  /** What single players have been told to do. */ homeOrders?: Record<string, Order>; awayOrders?: Record<string, Order>;
  /** Which sides are run by a coach who calls timeouts and adjusts tactics during the game. */
  ai?: [boolean, boolean]; /** Computer coaches may press. */ aiPress?: boolean; /** Games saved part way by an older version have no fast breaks. */ noBreaks?: boolean;
  /** A knockout game. */ big?: boolean; /** Games saved part way by an older version ignore nerves. */ noNerves?: boolean; /** And how players fit the plan. */ noFit?: boolean; /** How much the home crowd adds: 1 is usual. */ crowd?: number }

export function simulateMatch(homeClub: Club, awayClub: Club, opts: Options): MatchResult {
  const match = createMatch(homeClub, awayClub, opts);
  while (!match.done) match.step();
  return match.result();
}

/** A match that advances one possession at a time, so a coach can step in between. */
export function createMatch(homeClub: Club, awayClub: Club, opts: Options) {
  for (const c of [homeClub, awayClub]) if (c.players.length < 5) throw new Error(`${c.name} needs at least 5 players`);
  const rng = new Rng(opts.seed);
  const long = gameMinutes(homeClub) === 48 && gameMinutes(awayClub) === 48;
  const quarter = long ? 720 : 600, foulLimit = long ? 6 : 5;
  const sides: [Side, Side] = [makeSide(homeClub, opts.home ?? DEFAULT_TACTICS, rng, opts.homeLineup, quarter / 15), makeSide(awayClub, opts.away ?? DEFAULT_TACTICS, rng, opts.awayLineup, quarter / 15)];
  for (const [i, roles] of [opts.homeRoles, opts.awayRoles].entries()) for (const x of sides[i].squad) { x.role = roles?.[x.p.id]; x.order = (i ? opts.awayOrders : opts.homeOrders)?.[x.p.id]; if (x.role) x.liked = preferredRole(x.p); x.swing = opts.noNerves ? 0 : NERVE_SWING[nerve(x.p)]; }
  const events: Event[] = [];
  let period = 1, clock = quarter, offense: 0|1 = rng.chance(0.5) ? 0 : 1;

  const NATURAL = { usage: 1, pass: 1, three: 1, drive: 1, post: 1 };
  const spec = (x: P) => {
    const r = x.role ? ROLES[x.role] : NATURAL;
    if (!x.order) return r;
    const o = ORDERS[x.order].does;
    return { usage: r.usage * (o.usage ?? 1), pass: r.pass * (o.pass ?? 1), three: r.three * (o.three ?? 1), drive: r.drive * (o.drive ?? 1), post: r.post * (o.post ?? 1) };
  };
  /** Worked out again whenever the plan changes. */
  const suit = (side: Side) => {
    if (side.fitFor === side.tac) return;
    side.fitFor = side.tac;
    const value = opts.noFit ? [] : fits(side.squad.map(x => x.p), side.tac);
    side.squad.forEach((x, i) => (x.fit = value[i] ?? 0));
  };
  const rate = (s: 0|1, x: P, a: Attribute) => (suit(sides[s]), x.fit!) + (x.words ?? 0) +
    (x.p.ratings[a] + roleBonus(x.p, x.role, a)) * (0.82 + 0.18 * x.energy / 100) + x.form + sides[s].boost + (x.role && x.role === x.liked ? 1 : 0) + (x.trait === 'competitive' && lateAndClose() ? 3 : 0) + (x.swing && (opts.big || lateAndClose()) ? x.swing : 0) + (s === 0 && !opts.neutral ? TUNE.homeEdge * (opts.crowd ?? 1) : 0);
  const lateAndClose = () => period >= 4 && clock < 300 && Math.abs(sides[0].score - sides[1].score) <= 8;
  const on = (s: 0|1) => sides[s].squad.filter(x => x.on);
  const avg = (s: 0|1, a: Attribute) => { const f = on(s); return f.reduce((t, x) => t + rate(s, x, a), 0) / f.length; };
  const log = (side: 0|1, text: string, act?: Act) => { if (opts.log !== false) events.push({ period, clock: Math.max(0, Math.round(clock)), side, text, score: [sides[0].score, sides[1].score], ...(act && { act }) }); };
  const score = (s: 0|1, x: P, pts: number) => { sides[s].score += pts; sides[s].quarters[period - 1] += pts; x.line.pts += pts; };

  function substitute() {
    const length = period > 4 ? 300 : quarter;
    const elapsed = period > 4 ? 4 * quarter : (period - 1) * quarter + (length - clock);
    const closing = period >= 4 && clock < 240;
    for (const s of sides) {
      const fouledOut = (x: P) => x.line.pf >= foulLimit;
      // Higher need = should be on court now.
      const need = (x: P) => {
        if (fouledOut(x)) return -1e9;
        // A player given no minutes only comes on when nobody else can.
        if (closing) return overall(x.p) / 25 * 10 + x.energy + (x.target > 1200 ? 100 : 0) - (x.target ? 0 : 1e6);
        const behind = x.target * Math.min(1, elapsed / (4 * quarter)) - x.line.sec;
        const foulTrouble = period < 4 && x.line.pf >= period + (long ? 2 : 1) ? 300 : 0;
        return behind + (x.energy - 75) * 6 + (x.target ? 0 : -1e6) - foulTrouble + (x.on ? 90 : 0);
      };
      if (s.manual) {
        // The coach picks the five; only fouled-out players are replaced for him.
        for (const x of s.squad.filter(q => q.on && fouledOut(q))) {
          const next = s.squad.filter(q => !q.on && !fouledOut(q)).sort((a, b) => Number(b.p.pos === x.p.pos) - Number(a.p.pos === x.p.pos) || b.energy - a.energy)[0];
          if (next) { x.on = false; next.on = true; }
        }
        continue;
      }
      const five = [...s.squad].sort((a, b) => need(b) - need(a)).slice(0, 5);
      for (const x of s.squad) x.on = five.includes(x);
    }
  }

  function elapse(sec: number) {
    sec = Math.min(sec, clock); clock -= sec;
    for (const s of sides) for (const x of s.squad) {
      if (x.on) { x.line.sec += sec; x.energy = Math.max(30, x.energy - sec * (0.115 - x.p.ratings.stamina * 0.00065) * (s.tac.press === 'on' ? 1.3 : 1)); }
      else x.energy = Math.min(100, x.energy + sec * 0.12);
    }
  }

  function foul(s: 0|1): P {
    const x = rng.weighted(on(s), q => (130 - q.p.ratings.defIQ) * (q.line.pf >= foulLimit - 1 ? 0.4 : 1));
    x.line.pf++; sides[s].fouls++;
    if (x.line.pf === foulLimit) log(s, `${x.p.name} fouls out`);
    return x;
  }

  /** Returns true if the last free throw missed. */
  function freeThrows(s: 0|1, x: P, n: number): boolean {
    let missed = false, made = 0;
    for (let i = 0; i < n; i++) {
      const late = period >= 4 && clock < 120 ? (x.p.ratings.composure - 65) * 0.001 : 0;
      missed = !rng.chance(Math.min(0.95, TUNE.ft + (rate(s, x, 'freeThrow') - 73) * 0.0050 + late));
      x.line.fta++; if (!missed) { x.line.ftm++; made++; score(s, x, 1); }
    }
    log(s, `${x.p.name} makes ${made} of ${n} free throws`, { k: 'ft', off: s, p: x.p.id, n, m: made });
    return missed;
  }

  /** How well the five on the floor can run the main play; around 74 is ordinary. */
  function playFit(s: 0|1): number {
    const five = on(s), top = (f: (q: P) => number, n = 1) => five.map(f).sort((a, b) => b - a).slice(0, n).reduce((t, v) => t + v, 0) / n;
    const big = (q: P) => q.p.pos === 'C' || q.p.pos === 'PF';
    switch (sides[s].tac.play) {
      case 'pnr': return (top(q => (rate(s, q, 'vision') + rate(s, q, 'handling')) / 2) + top(q => (big(q) ? rate(s, q, 'layup') : 0))) / 2;
      case 'iso': return top(q => (Math.max(rate(s, q, 'midRange'), rate(s, q, 'layup')) + rate(s, q, 'handling')) / 2);
      case 'post': return top(q => (big(q) ? rate(s, q, 'post') : 0));
      case 'offball': return top(q => rate(s, q, 'threePoint'), 3);
      case 'horns': return top(q => (big(q) ? (rate(s, q, 'passing') + rate(s, q, 'midRange')) / 2 + 6 : 0), 2);
      case 'fiveout': return top(q => rate(s, q, 'threePoint'), 5) + 4;
      case 'spain': return (top(q => (rate(s, q, 'vision') + rate(s, q, 'handling')) / 2) + top(q => rate(s, q, 'offIQ'), 3)) / 2;
      default: return 74;
    }
  }

  for (const i of [0, 1] as const) {
    const plan = i === 0 ? opts.homePlan : opts.awayPlan, side = sides[i];
    if (!plan) continue;
    side.goTo = plan.goTo ?? '';
    side.fouling = plan.fouling ?? true;
    if (plan.opponent === sides[1 - i].club.id) { side.matchups = { ...plan.matchups }; side.double = plan.double ?? ''; }
  }

  const computer = (i: 0|1) => !!(opts.aiStyle && opts.ai?.[i]);
  // Computer coaches run the play their five suit best, if any suits them well enough.
  for (const i of [0, 1] as const) {
    if (!computer(i)) continue;
    const tac = sides[i].tac;
    const best = (['pnr','iso','post','offball'] as const).map(play => { sides[i].tac = { ...tac, play }; return { play, fit: playFit(i) }; }).sort((a, b) => b.fit - a.fit)[0];
    sides[i].tac = { ...tac, play: best.fit >= 80 ? best.play : 'motion' };
  }
  /** Against the pick and roll: hedge when their ball handlers can shoot, otherwise drop. */
  const coverAgainst = (i: 0|1): NonNullable<Tactics['coverage']> => {
    if (!['pnr','spain'].includes(sides[1 - i].tac.play!)) return 'normal';
    const shooting = Math.max(...on((1 - i) as 0|1).filter(q => q.p.pos === 'PG' || q.p.pos === 'SG').map(q => q.p.ratings.threePoint), 0);
    return shooting >= 78 ? 'hedge' : 'drop';
  };
  for (const i of [0, 1] as const) if (computer(i)) sides[i].tac = { ...sides[i].tac, coverage: coverAgainst(i) };

  function rebound(off: 0|1): 0|1 {
    const def = (1 - off) as 0|1;
    const pOff = TUNE.offReb + (long ? TUNE.nba.offReb : 0) + (avg(off, 'offReb') - avg(def, 'defReb')) * 0.004 - (sides[def].tac.defense === 'zone' ? -0.015 : 0)
      + (sides[off].tac.play === 'fiveout' ? -0.03 : 0) + (sides[def].tac.help === 'collapse' ? -0.02 : 0)
      + (sides[off].tac.glass === 'crash' ? 0.05 : sides[off].tac.glass === 'back' ? -0.05 : 0);
    const side = rng.chance(pOff) ? off : def;
    const attr: Attribute = side === off ? 'offReb' : 'defReb';
    const x = rng.weighted(on(side), q => Math.pow(rate(side, q, attr) / 60, 4));
    if (side === off) x.line.oreb++; else { x.line.dreb++; broke = 'reb'; }
    log(side, `${x.p.name} grabs the ${side === off ? 'offensive' : 'defensive'} rebound`, { k: 'reb', off, p: x.p.id });
    return side;
  }

  /** Plays one chance. Returns the side that has the ball next. */
  function play(off: 0|1, secondChance: boolean): { next: 0|1; second: boolean } {
    const def = (1 - off) as 0|1, o = sides[off], d = sides[def];
    const flip = { next: def, second: false };
    // Late in a close game the team that trails fouls to stop the clock.
    const lead = o.score - d.score;
    if (d.fouling && period >= 4 && clock <= 40 && clock > 2 && lead >= 1 && lead <= 8) {
      elapse(rng.int(2, 4));
      const fouler = foul(def); substitute();
      log(def, `${fouler.p.name} fouls to stop the clock`, { k: 'foul', off, o: fouler.p.id });
      if (d.fouls >= 5) {
        const x = rng.weighted(on(off), q => Math.pow(rate(off, q, 'handling') / 70, 4));
        return freeThrows(off, x, 2) ? { next: rebound(off), second: true } : flip;
      }
      return { next: off, second: true };
    }
    const play = o.tac.play ?? 'motion', hard = d.tac.aggression === 'hard' ? 1 : d.tac.aggression === 'careful' ? -1 : 0;
    // Pick and roll coverage matters most against a team that lives on the pick and roll.
    const cover = d.tac.coverage ?? 'normal', k = play === 'pnr' || play === 'spain' ? 1 : 0.4, press = d.tac.press === 'on';
    const pace = { slow: 1.12, normal: 1, fast: 0.89 }[o.tac.pace];
    // A break is on after a steal, and sometimes after a defensive rebound, before the defense gets back.
    const chance = opts.noBreaks || secondChance || !broke ? 0 : (broke === 'steal' ? 0.5 : 0.1)
      + (o.tac.pace === 'fast' ? 0.08 : o.tac.pace === 'slow' ? -0.08 : 0) + (d.tac.glass === 'crash' ? 0.06 : d.tac.glass === 'back' ? -0.07 : 0);
    const fast = chance > 0 && rng.chance(chance);
    broke = undefined;
    const quick = fast ? { fast: true } : {};
    const time = fast ? rng.int(3, 7) : secondChance ? rng.int(4, 12) : Math.min(24, Math.max(4, rng.normal((long ? TUNE.nba.possession : TUNE.possession) * pace, 4)));
    if (time >= clock) { if (clock < 3) { elapse(clock); return flip; } }
    elapse(time);

    const handler = rng.weighted(on(off), q => Math.pow(q.p.tendencies.pass * spec(q).pass, 2) * rate(off, q, 'handling'));
    const pTov = TUNE.turnover * (long ? TUNE.nba.turnover : 1) * (secondChance || fast ? 0.5 : 1) - (rate(off, handler, 'handling') - 70) * 0.0012
      + (avg(def, 'steal') - 70) * 0.0015 + (o.tac.pace === 'fast' ? 0.012 : o.tac.pace === 'slow' ? -0.01 : 0)
      + (press && !fast ? 0.022 : 0) + (cover === 'trap' ? 0.025 * k : 0) + hard * 0.009
      + (play === 'iso' ? -0.01 : play === 'offball' ? 0.006 : play === 'post' ? 0.004 : play === 'spain' ? 0.01 : play === 'horns' ? 0.002 : 0);
    if (rng.chance(pTov)) {
      const loser = rng.chance(0.55) ? handler : rng.pick(on(off));
      loser.line.tov++;
      if (rng.chance(TUNE.stealShare)) {
        const thief = rng.weighted(on(def), q => Math.pow(rate(def, q, 'steal') / 60, 3));
        thief.line.stl++; broke = 'steal'; log(def, `${thief.p.name} steals from ${loser.p.name}`, { k: 'steal', off, p: loser.p.id, o: thief.p.id, ...quick });
      } else log(off, `${loser.p.name} turns it over`, { k: 'tov', off, p: loser.p.id, ...quick });
      return flip;
    }
    if (rng.chance((long ? TUNE.nba.floorFoul : TUNE.floorFoul) * (1 + hard * 0.32) + (cover === 'hedge' ? 0.01 * k : 0))) {
      foul(def); substitute();
      if (d.fouls >= 5) {
        const x = rng.pick(on(off));
        return freeThrows(off, x, 2) ? { next: rebound(off), second: true } : flip;
      }
      log(def, `Foul on ${d.club.short}`, { k: 'foul', off, ...quick });
      return { next: off, second: true };
    }

    // Who shoots: scorers with confidence in their reads take more shots.
    const skill = (q: P) => Math.max(rate(off, q, 'threePoint'), rate(off, q, 'midRange'), rate(off, q, 'layup'), rate(off, q, 'post')) * 0.7 + rate(off, q, 'offIQ') * 0.3;
    const clutch = period >= 4 && clock < 120 && Math.abs(o.score - d.score) <= 6;
    // The main play decides who gets the ball to finish with.
    const star = play === 'iso' ? [...on(off)].sort((a, b) => skill(b) - skill(a))[0] : undefined;
    const called = (q: P) => play === 'pnr' ? (q.p.pos === 'C' ? 1.3 : q.p.pos === 'PG' ? 1.2 : 1)
      : play === 'iso' ? (q === star ? 1.7 : 1) : play === 'post' ? (q.p.pos === 'C' ? 1.6 : q.p.pos === 'PF' ? 1.35 : 1)
      : play === 'offball' ? (q.p.pos === 'SG' || q.p.pos === 'SF' ? 1.3 : 1)
      : play === 'horns' ? (q.p.pos === 'C' || q.p.pos === 'PF' ? 1.25 : q.p.pos === 'PG' ? 1.1 : 1)
      : play === 'spain' ? (q.p.pos === 'PG' || q.p.pos === 'C' ? 1.2 : 1) : 1;
    const x = rng.weighted(on(off), q => called(q) * Math.pow(skill(q) / 70, 5) * (130 - q.p.tendencies.pass * 0.45) * (0.5 + q.energy / 200) * spec(q).usage
      * (clutch && q.p.id === o.goTo ? 3 : 1) * (q.p.id === d.double ? 0.72 : 1));
    const r = spec(x), f = o.tac.focus;
    const t = { three: x.p.tendencies.three * r.three, drive: x.p.tendencies.drive * r.drive, post: x.p.tendencies.post * r.post };
    const w: Record<Shot, number> = {
      three: Math.pow(t.three / 60, 1.6) * 46 * (f === 'outside' ? 1.25 : f === 'inside' ? 0.75 : 1) * (d.tac.defense === 'zone' ? 1.18 : 1) * (play === 'offball' ? 1.2 : play === 'fiveout' ? 1.3 : play === 'spain' ? 1.08 : 1) * (long ? TUNE.nba.threes : 1),
      rim: t.drive * 0.62 * (f === 'inside' ? 1.15 : f === 'outside' ? 0.88 : 1) * (d.tac.defense === 'zone' ? 0.85 : 1) * (play === 'pnr' ? 1.15 : play === 'spain' ? 1.2 : play === 'horns' ? 1.08 : 1),
      post: t.post * 0.27 * (f === 'inside' ? 1.35 : f === 'outside' ? 0.7 : 1) * (play === 'post' ? 1.8 : play === 'fiveout' ? 0.5 : 1),
      mid: play === 'iso' || play === 'horns' ? 16 : 11,
    };
    // On the break it is a run to the rim, or a quick three from the wing.
    const shot = fast ? (rng.chance(0.74) ? 'rim' : 'three') : rng.weighted(['rim','post','mid','three'] as Shot[], s => w[s]);
    // A switching defense leaves random matchups; man and zone keep like on like.
    const assigned = on(def).find(q => q.p.id === d.matchups[x.p.id]);
    const defender = assigned ?? (d.tac.defense === 'switch' ? rng.pick(on(def)) : on(def).find(q => q.p.pos === x.p.pos) ?? rng.pick(on(def)));
    const inside = shot === 'rim' || shot === 'post';
    const attack = shot === 'three' ? rate(off, x, 'threePoint') : shot === 'mid' ? rate(off, x, 'midRange')
      : shot === 'post' ? rate(off, x, 'post') : (rate(off, x, 'layup') + rate(off, x, 'dunk')) / 2;
    const guard: Attribute = inside ? 'interiorD' : 'perimeterD';
    const resist = rate(def, defender, guard) * 0.6 + avg(def, 'defIQ') * 0.4;
    let edge = (attack - 70) * 0.0028 - (resist - 70) * 0.0027 + (avg(off, 'offIQ') - 70) * 0.0012;
    if (d.tac.defense === 'zone') edge += inside ? -0.025 : 0.012;
    if (d.tac.defense === 'switch') edge += shot === 'three' ? -0.012 : shot === 'post' ? 0.02 : 0;

    if (play !== 'motion') edge += (playFit(off) - 82) * 0.0011;
    if (cover === 'drop') edge += (inside ? -0.025 : shot === 'mid' ? 0.022 : 0.012) * k;
    if (cover === 'hedge') edge += (shot === 'three' ? -0.02 : inside ? 0.012 : 0) * k;
    if (cover === 'trap') edge += 0.022 * k;
    // Forced away from the screen and into the mid-range.
    if (cover === 'ice') edge += (shot === 'mid' ? 0.015 : shot === 'three' ? -0.01 : -0.012) * k;
    if (d.tac.help === 'collapse') edge += inside ? -0.022 : shot === 'three' ? 0.02 : 0;
    if (d.tac.help === 'stay') edge += inside ? 0.018 : shot === 'three' ? -0.018 : 0;
    if (press && !fast) edge += shot === 'rim' ? 0.06 : 0.008;
    if (fast) edge += shot === 'rim' ? 0.045 : 0;
    edge -= hard * 0.013;
    edge += drag(off === 0 ? opts.awayKnows : opts.homeKnows, d.tac, DEFENSE) - drag(off === 0 ? opts.homeKnows : opts.awayKnows, o.tac, OFFENSE);
    // Sending men to the offensive glass leaves you open the other way.
    edge += d.tac.glass === 'crash' ? 0.014 : d.tac.glass === 'back' ? -0.014 : 0;

    // A double team makes the target's shots harder and leaves a team mate open.
    if (d.double && on(off).some(q => q.p.id === d.double)) edge += x.p.id === d.double ? -0.06 : 0.022;

    const fouled = rng.chance(TUNE.shootFoul[shot] * (long ? TUNE.nba.shootFoul : 1) * (130 - defender.p.ratings.defIQ) / 60 * (1 + hard * 0.2) * (defender.trait === 'temperamental' ? 1.25 : 1));
    if (!fouled && rng.chance(TUNE.block[shot] * (long ? TUNE.nba.blocks : 1) * Math.pow(rate(def, defender, 'block') / 65, 2))) {
      const blocker = rng.weighted(on(def), q => Math.pow(rate(def, q, 'block') / 60, 4));
      blocker.line.blk++; if (shot === 'three') x.line.a3++; else x.line.a2++;
      log(def, `${blocker.p.name} blocks ${x.p.name}`, { k: 'block', off, p: x.p.id, o: blocker.p.id, spot: shot, ...quick });
      const side = rebound(off); return { next: side, second: side === off };
    }
    const base = shot === 'three' ? TUNE.three : TUNE.two[shot];
    const made = rng.chance((base + edge) * (fouled ? 0.62 : 1));
    const label = { rim: 'at the rim', post: 'in the post', mid: 'from mid-range', three: 'from three' }[shot];
    // A missed shot with a foul does not count as an attempt.
    if (made || !fouled) { if (shot === 'three') { x.line.a3++; if (made) x.line.m3++; } else { x.line.a2++; if (made) x.line.m2++; } }
    if (fouled) foul(def);
    if (made) {
      score(off, x, shot === 'three' ? 3 : 2);
      let helper = '', from: string | undefined;
      if (rng.chance(TUNE.assist + ({ motion: 0, pnr: 0.04, iso: -0.16, post: -0.05, offball: 0.08, horns: 0.03, fiveout: 0.04, spain: 0.05 })[play] + (avg(off, 'vision') - 70) * 0.004 + (shot === 'three' ? 0.1 : shot === 'post' ? -0.2 : 0))) {
        const a = rng.weighted(on(off).filter(q => q !== x), q => Math.pow(q.p.tendencies.pass * spec(q).pass / 50, 2.5) * rate(off, q, 'vision'));
        a.line.ast++; helper = ` (assist ${a.p.name})`; from = a.p.id;
      }
      log(off, `${x.p.name} scores ${label}${helper}${fast ? ' on the break' : ''}`, { k: 'score', off, p: x.p.id, o: from, spot: shot, ...quick });
      if (fouled) { substitute(); if (freeThrows(off, x, 1)) { const s = rebound(off); return { next: s, second: s === off }; } }
      else if (rng.chance(0.3)) substitute();
      return flip;
    }
    if (fouled) {
      substitute();
      return freeThrows(off, x, shot === 'three' ? 3 : 2) ? ((s) => ({ next: s, second: s === off }))(rebound(off)) : flip;
    }
    log(off, `${x.p.name} misses ${label}`, { k: 'miss', off, p: x.p.id, spot: shot, ...quick });
    const side = rebound(off); return { next: side, second: side === off };
  }

  let second = false, done = false, steps = 0, broke: 'steal'|'reb'|undefined;
  function startPeriod() {
    for (const s of sides) {
      s.quarters[period - 1] = 0;
      if (period <= 4) s.fouls = 0;
      if (period === 1) s.timeouts = 2;
      if (period === 3) { s.timeouts = 3; s.lateTimeouts = 0; }
      if (period > 4) s.timeouts = 1;
    }
    clock = period <= 4 ? quarter : 300;
    for (const s of sides) for (const x of s.squad) x.energy = Math.min(100, x.energy + (period === 3 ? 30 : 10));
    second = false; broke = undefined; substitute();
  }
  startPeriod();

  // The computer's coaching. It only looks at what has happened on court.
  const run = [0, 0], conceded = [{ inside: 0, three: 0 }, { inside: 0, three: 0 }], seen: [number, number] = [0, 0];
  // Announce each adjustment once a quarter, so the play-by-play is not flooded.
  const announced = new Set<string>();
  const say = (i: 0|1, text: string) => { if (!announced.has(period + text)) { announced.add(period + text); log(i, text); } };
  function coach(i: 0|1) {
    const s = sides[i], other = sides[(1 - i) as 0|1], behind = other.score - s.score;
    if (run[i] >= 8 && s.timeouts > 0 && (period >= 4 || s.timeouts > 1) && apply(i, { t: 'timeout', talk: behind >= 6 ? 'demand' : Math.abs(behind) <= 6 ? 'calm' : 'encourage' })) run[i] = 0;
    const tac = { ...s.tac };
    const late = period >= 4 && clock < 360;
    tac.pace = behind >= 10 && period >= 3 ? 'fast' : behind <= -10 && late ? 'slow' : 'normal';
    tac.focus = behind >= 12 && late ? 'outside' : 'balanced';
    if (opts.aiPress) tac.press = late && behind >= 8 ? 'on' : 'off';
    if (tac.press === 'on' && s.tac.press !== 'on') say(i, `${s.club.short} start to press`);
    if (opts.aiStyle) {
      tac.coverage = coverAgainst(i);
      tac.glass = late && behind >= 6 ? 'crash' : late && behind <= -8 ? 'back' : 'normal';
      // Two players in foul trouble, and the whole team is told to be careful.
      tac.aggression = period < 4 && on(i).filter(q => q.line.pf >= period + 1).length >= 2 ? 'careful' : 'normal';
    }
    const c = conceded[i];
    if (c.inside + c.three >= 30) {
      tac.defense = c.inside > c.three * 2.5 ? 'zone' : 'man';
      c.inside = c.three = 0;
    }
    if (tac.defense !== s.tac.defense) say(i, `${s.club.short} switch to ${tac.defense === 'man' ? 'man-to-man' : tac.defense} defense`);
    if (tac.pace !== s.tac.pace && tac.pace !== 'normal') say(i, `${s.club.short} ${tac.pace === 'fast' ? 'speed up the game' : 'slow the game down'}`);
    s.tac = tac;
    const hot = other.squad.filter(x => x.on && x.line.pts >= 16).sort((a, b) => b.line.pts - a.line.pts)[0];
    const double = hot && hot.line.pts * 2400 / Math.max(600, hot.line.sec) >= 26 ? hot.p.id : '';
    if (double && double !== s.double) say(i, `${s.club.short} double-team ${hot!.p.name}`);
    s.double = double;
    s.goTo = [...s.squad].filter(x => x.on).sort((a, b) => b.line.pts - a.line.pts)[0]?.p.id ?? '';
  }
  function watch() {
    const gained: [number, number] = [sides[0].score - seen[0], sides[1].score - seen[1]];
    for (const i of [0, 1] as const) {
      const theirs = gained[1 - i];
      if (gained[i] > 0) run[i] = 0;
      run[i] += theirs;
      if (theirs === 3) conceded[i].three += theirs; else if (theirs === 2) conceded[i].inside += theirs;
      seen[i] = sides[i].score;
    }
    for (const i of [0, 1] as const) if (opts.ai?.[i]) coach(i);
  }

  function step() {
    if (done) return;
    const r = play(offense, second);
    offense = r.next; second = r.second; steps++;
    for (const s of sides) if (s.boostLeft > 0 && --s.boostLeft === 0) s.boost = 0;
    if (rng.chance(0.13)) substitute();
    if (opts.ai && clock > 0) watch();
    if (clock <= 0) {
      if (period >= 4 && sides[0].score !== sides[1].score) done = true;
      else { period++; startPeriod(); }
    }
  }

  /** Returns false when the rules do not allow the command. */
  function apply(side: 0|1, c: Command): boolean {
    if (done) return false;
    const s = sides[side], other = sides[(1 - side) as 0|1];
    const mine = (id: string) => s.squad.some(x => x.p.id === id), theirs = (id: string) => other.squad.some(x => x.p.id === id);
    if (c.t === 'five') {
      const five = s.squad.filter(x => c.ids.includes(x.p.id) && x.line.pf < foulLimit);
      if (five.length !== Math.min(5, s.squad.filter(x => x.line.pf < foulLimit).length)) return false;
      s.manual = true;
      for (const x of s.squad) x.on = five.includes(x);
    } else if (c.t === 'auto') { s.manual = false; substitute(); }
    else if (c.t === 'tactics') s.tac = { ...c.tactics };
    else if (c.t === 'speech') {
      // Only in the dressing room: before the start and at half-time, once each.
      if ((period !== 1 && period !== 3) || clock < quarter || s.spoke === period) return false;
      s.spoke = period;
      for (const x of s.squad) x.words = reaction(x.p, c.tone, s.score - other.score);
      log(side, `${s.club.short} team talk`);
    }
    else if (c.t === 'timeout') {
      const late = period === 4 && clock <= 120;
      if (s.timeouts <= 0 || (late && s.lateTimeouts >= 2)) return false;
      s.timeouts--; if (late) s.lateTimeouts++;
      const behind = other.score - s.score;
      // The right words depend on the score; the wrong ones cost a little.
      s.boost = c.talk === 'encourage' ? 1 : c.talk === 'demand' ? (behind >= 6 ? 2.5 : behind < -4 ? -1.5 : 0.5) : (Math.abs(behind) <= 6 ? 2 : 0);
      s.boostLeft = 16; other.boost = Math.min(other.boost, 0);
      for (const x of s.squad) x.energy = Math.min(100, x.energy + (x.on ? 7 : 2));
      log(side, `Timeout ${s.club.short}`);
    } else if (c.t === 'matchup') {
      if (!theirs(c.attacker) || (c.defender && !mine(c.defender))) return false;
      if (c.defender) s.matchups[c.attacker] = c.defender; else delete s.matchups[c.attacker];
    } else if (c.t === 'double') { if (c.id && !theirs(c.id)) return false; s.double = c.id; }
    else if (c.t === 'goto') { if (c.id && !mine(c.id)) return false; s.goTo = c.id; }
    else s.fouling = c.on;
    return true;
  }

  /** Whether a side may give a team talk now. */
  const atBreak = (side: 0|1) => !done && (period === 1 || period === 3) && clock >= quarter && sides[side].spoke !== period;
  const view = (): LiveView => ({
    period, clock: Math.max(0, Math.round(clock)), done, score: [sides[0].score, sides[1].score],
    sides: sides.map(s => ({ clubId: s.club.id, tactics: s.tac, manual: s.manual, timeouts: s.timeouts, fouls: s.fouls, matchups: s.matchups, double: s.double, goTo: s.goTo, fouling: s.fouling,
      players: s.squad.map(x => ({ ...x.line, energy: Math.round(x.energy), on: x.on })) })),
  });
  const teamResult = (s: Side) => ({ clubId: s.club.id, score: s.score, quarters: s.quarters, lines: s.squad.map(x => x.line) });
  const result = (): MatchResult => ({ seed: opts.seed, teams: [teamResult(sides[0]), teamResult(sides[1])], events });
  return { step, apply, view, atBreak, result, events, get done() { return done; }, get steps() { return steps; } };
}
export type Match = ReturnType<typeof createMatch>;
