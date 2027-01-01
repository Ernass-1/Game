// A player's character: one trait at most, and many players have none that stands out.
// It is worked out from things that never change, so it needs no room in a save.
import type { Player } from './types.ts';

export type Trait = 'professional'|'lazy'|'ambitious'|'loyal'|'competitive'|'temperamental'|'team';
export const TRAITS: Record<Trait, { label: string; hint: string }> = {
  professional: { label: 'Professional', hint: 'Trains hard, ages well and rarely has an off night.' },
  lazy: { label: 'Lazy', hint: 'Improves more slowly and fades sooner.' },
  ambitious: { label: 'Ambitious', hint: 'Wants minutes and money, and will leave for a bigger stage.' },
  loyal: { label: 'Loyal', hint: 'Happier to stay, and asks less to do it.' },
  competitive: { label: 'Competitive', hint: 'Lifts his game late in close matches.' },
  temperamental: { label: 'Temperamental', hint: 'Moods swing quickly, and he fouls more.' },
  team: { label: 'Team player', hint: 'Takes setbacks calmly and accepts his role.' },
};

function hash(text: string) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  // Mix the high bits down, as ids often differ only in their last digit.
  h = Math.imul(h ^ (h >>> 15), 2246822519);
  return (h ^ (h >>> 13)) >>> 0;
}

export function trait(p: Player): Trait | undefined {
  const roll = hash(p.id) % 100, { ambition, loyalty } = p.hidden;
  if (ambition >= 70 && roll < 55) return 'ambitious';
  if (loyalty >= 68 && roll >= 55 && roll < 90) return 'loyal';
  const other = (hash(p.id) >>> 8) % 100;
  return other < 12 ? 'professional' : other < 21 ? 'lazy' : other < 31 ? 'competitive' : other < 39 ? 'temperamental' : other < 51 ? 'team' : undefined;
}

/** A factor for whoever has one of these traits, and 1 for everyone else. */
export const by = (p: Player, table: Partial<Record<Trait, number>>) => { const t = trait(p); return (t && table[t]) ?? 1; };
