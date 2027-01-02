// Where a player would like to play, and where he will not go however the clubs agree.
import { NATIONS, clubNation, type Nation } from './domestic.ts';
import { trait } from './traits.ts';
import { overall, clubOf } from './market.ts';
import type { Player } from './types.ts';
import type { Season } from './season.ts';

/** Money this far above his price changes most minds. */
export const PERSUADED = 1.35;
const DREAMS: Nation[] = ['es', 'it', 'fr', 'gr', 'tr', 'de', 'lt', 'adr'];

const roll = (text: string) => {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  h = Math.imul(h ^ (h >>> 13), 2246822519);
  return (h ^ (h >>> 16)) >>> 0;
};

/** A country he has always fancied, if he has one. */
export const dream = (p: Player): Nation | undefined => (roll(`${p.id}:dream`) % 100 < 30 ? DREAMS[roll(`${p.id}:where`) % DREAMS.length] : undefined);
export const dreamLabel = (p: Player) => { const n = dream(p); return n && NATIONS[n].label; };

/** Why he would not join this club for ordinary money, if there is a reason. */
export function unwilling(s: Season, p: Player, clubId: string): string | undefined {
  const club = s.world.clubs.find(c => c.id === clubId)!, now = clubOf(s, p.id), level = overall(p);
  if (now?.id === clubId) return;
  if (p.hidden.ambition > 60 && level - club.strength >= 10 && clubNation(club) !== dream(p)) return 'does not want to step down to a club of this level';
  if (now && trait(p) === 'loyal' && club.strength < now.strength + 3 && roll(`${p.id}:stay`) % 2 === 0) return `is settled at ${now.name} and sees no reason to leave`;
}
