import { rumour } from './history.ts';
import { nerve } from './nerve.ts';
import { preferredRole, preferredPace } from './roles.ts';
import { goal } from './goals.ts';
import { bond } from './chemistry.ts';
import { hasStyle } from './coach.ts';
import { trait, by } from './traits.ts';
import { isNBA } from './cap.ts';
// How your players feel: playing time against what they expect, results, promises and leaders.
import { overall, roster, findPlayer, type Role, type Reply } from './market.ts';
import { edge } from './staff.ts';
import type { Season } from './season.ts';
import type { MatchResult, Player } from './types.ts';

export interface Promise_ { minutes: number; games: number; total: number; played: number }
export const EXPECTED: Record<Role, number> = { star: 27, starter: 22, rotation: 13, bench: 0 };
export const PROMISE_GAMES = 6;
const START = 65, UNHAPPY = 40;
const clamp = (v: number) => Math.max(0, Math.min(100, v));

export const morale = (s: Season, id: string) => s.career.morale?.[id] ?? START;
export const mood = (v: number) => (v >= 82 ? 'Superb' : v >= 70 ? 'Good' : v >= 45 ? 'Fine' : v >= 30 ? 'Low' : 'Angry');
/** What morale adds to or takes from every rating during a match. */
export const moraleBoost = (v: number) => (v >= 82 ? 2 : v >= 72 ? 1 : v >= 45 ? 0 : v >= 30 ? -1 : -3);

/** The role in his contract, or else the one his place in the squad suggests. */
export function roleOf(s: Season, p: Player): Role {
  const agreed = s.economy.contracts[p.id]?.role;
  if (agreed) return agreed;
  const better = roster(s).filter(x => x.id !== p.id && overall(x) > overall(p)).length;
  return better < 2 ? 'star' : better < 5 ? 'starter' : better < 9 ? 'rotation' : 'bench';
}
/** Longer NBA games mean more minutes for the same role. */
export const expectedMinutes = (s: Season, p: Player) => EXPECTED[roleOf(s, p)] * (isNBA(s) ? 1.2 : 1);
export const recentMinutes = (s: Season, p: Player) => s.career.recent?.[p.id] ?? expectedMinutes(s, p);

/** The most respected voice in the dressing room. */
export const leader = (s: Season): Player | undefined => [...roster(s)].sort((a, b) => b.ratings.leadership - a.ratings.leadership)[0];

export interface Feeling { text: string; change: number }
/**
 * What is on a player's mind apart from his minutes, and how much each thing moves his mood after a game.
 * Without a `game` it lists only the lasting things, for the screen.
 */
export function feelings(s: Season, p: Player, game?: { won: boolean; played: boolean; streak: number }): Feeling[] {
  const out: Feeling[] = [], add = (text: string, change: number) => out.push({ text, change });
  const aim = goal(p, isNBA(s)), club = s.world.clubs.find(c => c.id === s.club)!;
  if (game && aim === 'titles') add(game.won ? 'Enjoys winning' : 'Hates losing', game.won ? 0.25 : -0.25);
  // A man who wants to start, and is good enough to think he should, feels every game on the bench.
  if (aim === 'starter' && !s.lineup.starters.includes(p.id) && roster(s).filter(x => overall(x) > overall(p)).length < 8) add('Wants to be in the starting five', -0.4);
  // Being used the way he likes to play matters, if he is on the floor to notice.
  if (!game || game.played) {
    const given = s.roles?.[p.id], pace = preferredPace(p);
    if (given) given === preferredRole(p) ? add('Has the role he wants', 0.15) : add('Would rather play another role', -0.3);
    if (pace && s.tactics.pace !== 'normal') s.tactics.pace === pace ? add('Likes the pace you play', 0.1) : add('Dislikes the pace you play', -0.2);
  }
  // A bad run weighs on some far more than others.
  const streak = game ? game.streak : s.career.streak ?? 0;
  if (streak >= 3) add('The losing run is on his mind', { clutch: 0.1, steady: -0.2, nervy: -0.6 }[nerve(p)]);
  if (rumour(s, p.id) && p.hidden.ambition > 60) add('Distracted by transfer talk', -0.25);
  // A proven player wonders about a coach who has done little.
  if (overall(p) >= 76 && s.career.reputation < overall(p) - 40) add('Doubts a coach with your record', -0.25);
  if (s.career.intensity === 'hard' && (trait(p) === 'lazy' || p.age >= 32)) add('Finds your training too hard', -0.25);
  // The ambitious look around if the club is not at their level.
  if (p.hidden.ambition > 65 && overall(p) >= club.strength + 5) add('Feels the club is too small for him', -0.3);
  else if (!isNBA(s) && aim === 'titles' && overall(p) >= 74 && club.noEL && !club.ec && !club.cl) add('Wants to play in Europe', -0.2);
  // A friend in the room helps, and someone he cannot stand wears on him.
  for (const other of roster(s)) if (other !== p) {
    const x = bond(p, other);
    if (x) add(x === 'friends' ? `Friends with ${other.name}` : `Does not get on with ${other.name}`, x === 'friends' ? 0.15 : -0.25);
  }
  return out;
}

export function moraleAfterGame(s: Season, result: MatchResult) {
  const side = result.teams[0].clubId === s.club ? 0 : 1, mine = result.teams[side];
  if (mine.clubId !== s.club) return;
  const k = s.career, won = mine.score > result.teams[1 - side].score;
  const all = (k.morale ??= {}), recent = (k.recent ??= {}), promises = (k.promises ??= {}), talked = (k.talked ??= {});
  const calm = edge(s, 'assistant'), boss = leader(s), bossMood = boss ? morale(s, boss.id) : START;
  const news = (text: string) => s.economy.news.unshift(text);
  k.streak = won ? 0 : (k.streak ?? 0) + 1;
  if (k.streak === 4) news('Four defeats in a row. Heads are starting to drop.');
  for (const p of roster(s)) {
    if (talked[p.id] && --talked[p.id] <= 0) delete talked[p.id];
    if (k.injuries[p.id]) continue; // nobody complains about minutes from the treatment table
    const minutes = (mine.lines.find(l => l.id === p.id)?.sec ?? 0) / 60, expected = expectedMinutes(s, p);
    const average = (recent[p.id] = recentMinutes(s, p) * 0.75 + minutes * 0.25);
    const before = morale(s, p.id), short = expected - average;
    let change = won ? 0.6 : -0.6;
    for (const g of feelings(s, p, { won, played: minutes > 0, streak: k.streak ?? 0 })) change += g.change;
    if (short > 5) change -= Math.min(2.5, short / 5) * (0.6 + p.hidden.ambition / 150) * by(p, { ambitious: 1.25 });
    else change += (68 - before) * 0.08 + 0.2;
    if (boss && boss.id !== p.id) change += bossMood >= 70 ? 0.3 : bossMood < UNHAPPY ? -0.6 : 0;
    change *= change < 0 ? 1 - calm : 1 + calm * 0.5;
    // Some take everything to heart, and some hardly notice.
    change *= change < 0 ? by(p, { temperamental: 1.4, team: 0.7 }) : by(p, { temperamental: 1.25 });
    if (hasStyle(s, 'motivator')) change = change < 0 ? change * 0.75 : change * 1.25 + 0.15;
    let now = before + change;
    const promise = promises[p.id];
    if (promise) {
      // Fouling out is not the coach going back on his word.
      const fouledOut = (mine.lines.find(l => l.id === p.id)?.pf ?? 0) >= (isNBA(s) ? 6 : 5);
      promise.total += fouledOut ? Math.max(minutes, promise.minutes) : minutes; promise.played++;
      if (--promise.games <= 0) {
        const kept = promise.total / promise.played >= promise.minutes - 1;
        now += kept ? 8 : -22;
        news(kept ? `${p.name} is glad you kept your word on minutes` : `${p.name} says you broke your promise`);
        delete promises[p.id];
      }
    }
    all[p.id] = clamp(now);
    if (before >= UNHAPPY && all[p.id] < UNHAPPY) news(`${p.name} is unhappy`);
  }
  requests(s);
  s.economy.news.length = Math.min(s.economy.news.length, 15);
}

export const wantsOut = (s: Season, id: string) => !!s.career.wantsOut?.includes(id);
export const listed = (s: Season, id: string) => !!s.career.listed?.includes(id);

/** A player who stays miserable asks to go; one who cheers up takes it back. */
export function requests(s: Season) {
  const out = (s.career.wantsOut ??= []);
  for (const p of roster(s)) {
    const at = out.indexOf(p.id), now = morale(s, p.id), t = trait(p);
    const limit = t === 'loyal' || t === 'team' ? 20 : t === 'ambitious' || t === 'temperamental' ? 35 : 28;
    if (at < 0 && now < limit && !s.economy.contracts[p.id]?.loan) { out.push(p.id); s.economy.news.unshift(`${p.name} has asked for a transfer`); }
    else if (at >= 0 && now >= 60) { out.splice(at, 1); s.economy.news.unshift(`${p.name} is happy to stay after all`); }
  }
}

/** Puts one of your players up for sale, or takes him off the list again. */
export function toggleListed(s: Season, id: string): Reply {
  const p = roster(s).find(x => x.id === id), list = (s.career.listed ??= []);
  if (!p) return { ok: false, text: 'He is not your player.' };
  if (listed(s, id)) { list.splice(list.indexOf(id), 1); return { ok: true, text: `${p.name} is no longer for sale.` }; }
  list.push(id);
  // Nobody likes being shown the door, unless he was already looking for it.
  (s.career.morale ??= {})[id] = clamp(morale(s, id) + (wantsOut(s, id) ? 4 : -6));
  return { ok: true, text: `${p.name} is now for sale. Expect offers while the transfer window is open.` };
}

/** Players who are waiting to speak to you. */
export const complaints = (s: Season) => roster(s).filter(p => morale(s, p.id) < UNHAPPY && canTalk(s, p));
export const canTalk = (s: Season, p: Player) => morale(s, p.id) < 55 && !s.career.promises?.[p.id] && !s.career.talked?.[p.id];
export const promisedMinutes = (s: Season, p: Player) => Math.max(12, Math.round(expectedMinutes(s, p)));

export function talk(s: Season, id: string, how: 'promise'|'explain'): Reply {
  const p = findPlayer(s, id);
  if (!p || !roster(s).includes(p) || !canTalk(s, p)) return { ok: false, text: 'There is nothing to talk about right now.' };
  const k = s.career, all = (k.morale ??= {});
  if (how === 'promise') {
    const minutes = promisedMinutes(s, p);
    (k.promises ??= {})[id] = { minutes, games: PROMISE_GAMES, total: 0, played: 0 };
    all[id] = clamp(morale(s, id) + 12);
    return { ok: true, text: `You promised ${p.name} about ${minutes} minutes a game over the next ${PROMISE_GAMES} games.` };
  }
  const accepts = trait(p) === 'team' || (trait(p) !== 'temperamental' && p.ratings.teamwork >= 70);
  all[id] = clamp(morale(s, id) + (accepts ? 8 : -6));
  (k.talked ??= {})[id] = 8;
  return { ok: true, text: accepts ? `${p.name} accepts that he has to earn his minutes.` : `${p.name} did not like hearing that.` };
}

export function forget(s: Season, id: string) {
  const k = s.career;
  if (!k) return;
  for (const book of [k.morale, k.recent, k.promises, k.talked]) delete book?.[id];
  k.wantsOut = k.wantsOut?.filter(x => x !== id); k.listed = k.listed?.filter(x => x !== id);
}

/** A summer away cools tempers and ends every promise. */
export function summerMorale(s: Season) {
  const k = s.career;
  for (const id of Object.keys(k.morale ?? {})) k.morale![id] = (k.morale![id] + START) / 2;
  k.recent = {}; k.promises = {}; k.talked = {};
}
