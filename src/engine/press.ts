// Questions from journalists, and the things you can ask the board for.
import { FACILITIES, MAX_LEVEL, facility, type Facility } from './facilities.ts';
import { roster, book, money, GOALS, type Reply, bottomGoal } from './market.ts';
import { morale } from './morale.ts';
import { primary, nation } from './domestic.ts';
import type { Season } from './season.ts';
import type { MatchResult, Player } from './types.ts';

export type Topic = 'winning'|'losing'|'star'|'routine';
export interface Press {
  /** Your games since the start of the career, and when the last question came. */ played: number; asked: number;
  wins: number; losses: number;
  question?: { topic: Topic; at: number; player?: string };
  /** You promised victory: losing the next game costs you. */ boast?: boolean;
}
interface Answer { text: string; hint: string; morale?: (p: Player) => number; board?: number; boast?: boolean; reply: string }

const press = (s: Season): Press => (s.career.press ??= { played: 0, asked: 0, wins: 0, losses: 0 });
const lift = (s: Season, p: Player, by: number) => { if (by) (s.career.morale ??= {})[p.id] = Math.max(0, Math.min(100, morale(s, p.id) + by)); };
const trust = (s: Season, by: number) => { s.economy.confidence = Math.max(0, Math.min(100, s.economy.confidence + by)); };
const team = (by: number) => () => by;

export function question(s: Season): { text: string; answers: Answer[] } | undefined {
  const q = s.career.press?.question;
  if (!q) return;
  const p = press(s), star = roster(s).find(x => x.id === q.player);
  if (q.topic === 'winning') return { text: `That is ${p.wins} wins in a row. Can anybody stop you?`, answers: [
    { text: 'One game at a time', hint: 'The board likes it', board: 2, reply: 'A calm answer. The board approves.' },
    { text: 'Nobody can', hint: 'Players love it. Lose the next game and you pay for it', morale: team(5), boast: true, reply: 'The dressing room is buzzing. Now back it up.' },
    { text: 'The players deserve the credit', hint: 'Good for morale', morale: team(2), reply: 'The players appreciate it.' },
  ] };
  if (q.topic === 'losing') return { text: `${p.losses} defeats in a row. What is going wrong?`, answers: [
    { text: 'I am responsible', hint: 'Players rally, the board worries', morale: team(4), board: -3, reply: 'You took the pressure off your players.' },
    { text: 'The players must do more', hint: 'The board agrees. Selfish players will resent it', morale: x => (x.ratings.teamwork >= 70 ? 1 : -5), board: 2, reply: 'Strong words. Not everyone liked them.' },
    { text: 'We will keep working', hint: 'Safe', morale: team(1), reply: 'Nothing for the headlines.' },
  ] };
  if (q.topic === 'star' && star) return { text: `${star.name} was superb. How important is he to you?`, answers: [
    { text: 'He is our leader', hint: 'He is delighted; ambitious team mates are not', morale: x => (x.id === star.id ? 8 : x.hidden.ambition > 70 ? -2 : 0), reply: `${star.name} is delighted.` },
    { text: 'It was a team win', hint: 'A small lift for everyone', morale: team(1), reply: 'The squad nods along.' },
    { text: 'He can still do better', hint: 'Hard workers respond, others sulk', morale: x => (x.id !== star.id ? 0 : x.ratings.workRate >= 70 ? 4 : -5), reply: 'He heard you.' },
  ] };
  return { text: 'How do you see your season so far?', answers: [
    { text: 'We are on the right track', hint: 'Reassures the board', board: 2, reply: 'The board is reassured.' },
    { text: 'I believe in this group', hint: 'Good for morale', morale: team(2), reply: 'The players feel backed.' },
    { text: 'We need better players', hint: 'The board may loosen up, the squad will not like it', morale: team(-3), board: -1, reply: 'An awkward day in the dressing room.' },
  ] };
}

export function answer(s: Season, index: number): Reply {
  const a = question(s)?.answers[index];
  if (!a) return { ok: false, text: 'The journalists have gone home.' };
  if (a.morale) for (const p of roster(s)) lift(s, p, a.morale(p));
  if (a.board) trust(s, a.board);
  const p = press(s);
  p.boast = a.boast; delete p.question;
  return { ok: true, text: a.reply };
}

export function pressAfterGame(s: Season, result: MatchResult) {
  const side = result.teams[0].clubId === s.club ? 0 : 1, mine = result.teams[side];
  if (mine.clubId !== s.club) return;
  const p = press(s), won = mine.score > result.teams[1 - side].score;
  p.played++; p.wins = won ? p.wins + 1 : 0; p.losses = won ? 0 : p.losses + 1;
  if (p.boast) {
    p.boast = false;
    if (!won) { for (const x of roster(s)) lift(s, x, -5); trust(s, -4); s.economy.news.unshift('The papers are laughing at your promise of victory'); }
  }
  // An unanswered question goes stale.
  if (p.question && p.played - p.question.at >= 2) delete p.question;
  if (p.question || p.played - p.asked < 3) return;
  const star = [...mine.lines].sort((a, b) => b.pts - a.pts)[0];
  const topic: Topic | undefined = p.wins >= 3 ? 'winning' : p.losses >= 3 ? 'losing' : star && star.pts >= 25 ? 'star' : p.played - p.asked >= 7 ? 'routine' : undefined;
  if (topic) { p.question = { topic, at: p.played, player: topic === 'star' ? star.id : undefined }; p.asked = p.played; }
}

export type Ask = 'budget'|'cash'|'patience'|'building';
export const ASKS: Record<Ask, { label: string; does: string; needs: number }> = {
  budget: { label: 'Raise the salary budget', does: '8% more for salaries. Costs some of the board’s trust.', needs: 65 },
  cash: { label: 'Ask for a cash injection', does: 'Cash for buyouts, worth 5% of the salary budget. Costs trust.', needs: 50 },
  patience: { label: 'Ask for an easier goal', does: 'A lower target for this season, with a 5% smaller salary budget. Early in the season only.', needs: 35 },
  building: { label: 'Ask for a building project', does: 'The owner pays to upgrade your weakest facility. Costs a lot of trust.', needs: 75 },
};

const ladder = (s: Season) => (primary(s) === 'lt' ? (nation(s) === 'nba' ? [1, 8, 16, 25] : nation(s) === 'lt' ? [1, 4, 8, 9] : [1, 4, 8, bottomGoal(s)]) : [1, 6, 10, 17]);

export function askBoard(s: Season, ask: Ask): Reply {
  const e = s.economy, rule = ASKS[ask], year = s.career.year;
  const asked = (s.career.asked ??= {});
  if (s.stage === 'offseason' || e.fired) return { ok: false, text: 'The board is not meeting now.' };
  if (asked[ask] === year) return { ok: false, text: 'You have already asked for that this season.' };
  if (ask === 'patience' && (s.stage !== 'regular' || s.round > 10)) return { ok: false, text: 'It is too late in the season to change the goal.' };
  const next = ladder(s)[ladder(s).indexOf(e.goal) + 1];
  if (ask === 'patience' && !next) return { ok: false, text: 'The goal cannot get any lower.' };
  const weakest = (Object.keys(FACILITIES) as Facility[]).sort((a, b) => facility(s, a) - facility(s, b))[0];
  if (ask === 'building' && facility(s, weakest) >= MAX_LEVEL) return { ok: false, text: 'There is nothing left to build.' };
  asked[ask] = year;
  if (e.confidence < rule.needs) { trust(s, -2); return { ok: false, text: `The board says no. They need to be at least ${rule.needs}% confident in you.` }; }
  const share = (f: number) => Math.round(e.salaryBudget * f / 10) * 10;
  if (ask === 'budget') { e.salaryBudget += share(0.08); trust(s, -8); return { ok: true, text: `Agreed. The salary budget is now ${money(e.salaryBudget)}.` }; }
  if (ask === 'cash') { const sum = share(0.05); book(s, 'Board cash injection', sum); trust(s, -10); return { ok: true, text: `Agreed. The owner adds ${money(sum)}.` }; }
  if (ask === 'building') { (s.career.facilities ??= {})[weakest] = facility(s, weakest) + 1; trust(s, -15); return { ok: true, text: `Agreed. ${FACILITIES[weakest].label} is now level ${facility(s, weakest)}.` }; }
  e.goal = next; e.salaryBudget -= share(0.05); trust(s, -4);
  return { ok: true, text: `Agreed. The new goal: ${GOALS[next].toLowerCase()}.` };
}
