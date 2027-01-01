// How a player takes the big moments. Composure counts for most; the rest is just who he is.
import type { Player } from './types.ts';

export type Nerve = 'clutch'|'steady'|'nervy';
export const NERVES: Record<Nerve, { label: string; hint: string }> = {
  clutch: { label: 'Rises to it', hint: 'Better in knockout games and tight finishes, and keeps his head in a bad run.' },
  steady: { label: 'Takes it as it comes', hint: 'Much the same whatever the occasion.' },
  nervy: { label: 'Can freeze', hint: 'Worse in knockout games and tight finishes, and a losing run gets to him.' },
};

export function nerve(p: Player): Nerve {
  let h = 0x7ed55d16;
  for (let i = 0; i < p.id.length; i++) h = Math.imul(h ^ p.id.charCodeAt(i), 0x27d4eb2d);
  h = Math.imul(h ^ (h >>> 15), 2246822519);
  const v = p.ratings.composure + (((h ^ (h >>> 13)) >>> 0) % 31) - 15;
  return v >= 80 ? 'clutch' : v <= 55 ? 'nervy' : 'steady';
}
/** Added to every rating when the moment is big. */
export const NERVE_SWING: Record<Nerve, number> = { clutch: 2, steady: 0, nervy: -2 };
