// What the assistant can tell you about the next opponent, and what he would do about it.
import type { Attribute, Club, Player, Tactics } from './types.ts';
import { overall } from './market.ts';
import type { Season } from './season.ts';

export interface Advice { text: string; set: Partial<Tactics>; label: string }
const rotation = (c: Club) => [...c.players].sort((a, b) => overall(b) - overall(a)).slice(0, 8);
const mean = (ps: Player[], of: Attribute[]) => ps.reduce((t, p) => t + of.reduce((x, a) => x + p.ratings[a], 0) / of.length, 0) / Math.max(1, ps.length);

const AREAS: { of: Attribute[]; strong?: Omit<Advice, 'text'> & { say: string }; weak?: Omit<Advice, 'text'> & { say: string } }[] = [
  { of: ['threePoint'], strong: { say: 'They shoot well from outside. Stay with your man.', set: { defense: 'man' }, label: 'Man-to-man' },
    weak: { say: 'They are poor from outside. Pack the paint and let them shoot.', set: { defense: 'zone' }, label: 'Zone' } },
  { of: ['post', 'layup'], strong: { say: 'They hurt teams inside. Drop the big man back on screens.', set: { coverage: 'drop' }, label: 'Drop coverage' } },
  { of: ['handling', 'passing'], weak: { say: 'Their ball handling is shaky. Press them.', set: { press: 'on' }, label: 'Full-court press' } },
  { of: ['speed'], strong: { say: 'They want to run. Slow the game down.', set: { pace: 'slow' }, label: 'Slow pace' },
    weak: { say: 'They are slow. Run at them.', set: { pace: 'fast' }, label: 'Fast pace' } },
  { of: ['offReb', 'defReb'], strong: { say: 'They own the boards. Get your men back rather than fight for every rebound.', set: { glass: 'back' }, label: 'Get back' },
    weak: { say: 'They rebound poorly. Crash the glass.', set: { glass: 'crash' }, label: 'Crash the glass' } },
];

export function preview(s: Season, clubId: string) {
  const them = s.world.clubs.find(c => c.id === clubId)!, ten = rotation(them);
  const others = s.world.clubs.filter(c => !c.lower).map(rotation);
  const advice: Advice[] = AREAS.flatMap(a => {
    const all = others.map(r => mean(r, a.of)), usual = all.reduce((x, y) => x + y, 0) / all.length;
    const gap = mean(ten, a.of) - usual, hit = gap > 3 ? a.strong : gap < -3 ? a.weak : undefined;
    return hit ? [{ text: hit.say, set: hit.set, label: hit.label, size: Math.abs(gap) }] : [];
  }).sort((a, b) => b.size - a.size).slice(0, 3);
  const star = ten[0];
  const weakest = [...ten.slice(0, 5)].sort((a, b) => a.ratings.perimeterD + a.ratings.interiorD - b.ratings.perimeterD - b.ratings.interiorD)[0];
  return { star, weakest, advice };
}
