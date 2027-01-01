// What a player wants out of his career. Like his trait, it follows from who he is, so nothing is stored.
import type { Player } from './types.ts';

export type Goal = 'titles'|'money'|'starter'|'nba';
export const GOALS: Record<Goal, { label: string; hint: string }> = {
  titles: { label: 'To win titles', hint: 'Enjoys winning more than most, and takes defeat harder. Asks less to join a strong club.' },
  money: { label: 'To earn well', hint: 'Drives a harder bargain.' },
  starter: { label: 'To start', hint: 'Is not content coming off the bench.' },
  nba: { label: 'To play in the NBA', hint: 'A young player with this dream wants a way out in his contract.' },
};

export function goal(p: Player, nbaWorld = false): Goal {
  let h = 0x9747b28c;
  for (let i = 0; i < p.id.length; i++) h = Math.imul(h ^ p.id.charCodeAt(i), 0x5bd1e995);
  h = Math.imul(h ^ (h >>> 15), 2246822519);
  const own = (['titles', 'money', 'starter', 'nba'] as const)[((h ^ (h >>> 13)) >>> 0) % 4];
  // The NBA dream fades with age, and means nothing to a man already there.
  return own === 'nba' && (nbaWorld || p.age > 27) ? 'titles' : own;
}
