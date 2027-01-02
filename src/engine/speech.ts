// The words before each half. The right ones depend on the man and on how the game stands.
import { nerve } from './nerve.ts';
import { trait } from './traits.ts';
import type { Player } from './types.ts';

export type Tone = 'calm'|'fire'|'praise'|'demand';
export const TONES: Record<Tone, string> = {
  calm: 'Stay calm: settles nervous players', fire: 'Fire them up: lifts the bold, rattles the nervous',
  praise: 'Praise them: good when you are ahead', demand: 'Demand more: good when you trail badly',
};
/** Added to a player's ratings for the half. `margin` is your lead when you speak. */
export function reaction(p: Player, tone: Tone, margin: number): number {
  const n = nerve(p), t = trait(p);
  const v = tone === 'calm' ? (n === 'nervy' ? 1.5 : 0) + (t === 'temperamental' ? 1 : 0)
    : tone === 'fire' ? (n === 'clutch' ? 1.5 : n === 'nervy' ? -1.5 : 0.5)
    : tone === 'praise' ? (margin >= 6 ? 1 : margin <= -6 ? -1 : 0.3) + (t === 'lazy' ? -0.8 : 0)
    : (margin <= -8 ? 1.5 : margin >= 4 ? -1 : 0) + (t === 'temperamental' ? -1 : t === 'professional' || t === 'competitive' ? 0.5 : 0);
  return Math.max(-2, Math.min(2, v));
}
