// Players can move along the line from point guard to center as their game and body change.
import { settlingLeft, arrivals } from './settling.ts';
import type { Rng } from './rng.ts';
import type { Club, Player, Position } from './types.ts';
import type { Season } from './season.ts';

const LINE: Position[] = ['PG','SG','SF','PF','C'];
const HEIGHTS: Record<Position, [number, number]> = { PG: [0, 196], SG: [188, 203], SF: [193, 208], PF: [198, 240], C: [203, 240] };

/** The neighbouring positions his height allows. */
export function couldPlay(p: Player): Position[] {
  const i = LINE.indexOf(p.pos);
  return [LINE[i - 1], LINE[i + 1]].filter((x): x is Position => !!x && p.height >= HEIGHTS[x][0] && p.height <= HEIGHTS[x][1]);
}

/** The move his game is asking for, if any. */
export function calling(p: Player): Position | undefined {
  const r = p.ratings, can = couldPlay(p), playmaking = (r.passing + r.vision + r.handling) / 3;
  // A veteran who has lost his legs drifts toward the basket.
  const bigger = can.find(x => LINE.indexOf(x) > LINE.indexOf(p.pos));
  if (p.age >= 31 && r.speed < 58 && bigger) return bigger;
  if (p.age > 25) return undefined;
  if (p.pos === 'SG' && can.includes('PG') && playmaking >= 72) return 'PG';
  if (p.pos === 'PF' && can.includes('SF') && r.threePoint >= 70 && r.speed >= 68) return 'SF';
  if (p.pos === 'SF' && can.includes('PF') && r.strength >= 72 && r.defReb >= 70) return 'PF';
  return undefined;
}

/** Each summer a few players grow into a new position. */
export function drift(clubs: Club[], free: Player[], rng: Rng) {
  const moved: { p: Player; from: Position; club?: Club }[] = [];
  for (const [p, club] of [...clubs.flatMap(c => c.players.map(p => [p, c] as const)), ...free.map(p => [p, undefined] as const)]) {
    const to = calling(p);
    if (!to || !rng.chance(0.3)) continue;
    moved.push({ p, from: p.pos, club });
    p.pos = to;
  }
  return moved;
}

/** The coach asks one of his own to learn a new position. */
export function retrain(s: Season, id: string, to: Position): { ok: boolean; text: string } {
  const club = s.world.clubs.find(c => c.id === s.club)!, p = club.players.find(x => x.id === id);
  if (!p || !couldPlay(p).includes(to)) return { ok: false, text: 'He cannot play there.' };
  const moved = (s.career.moved ??= {});
  if (moved[id] === s.career.year) return { ok: false, text: `${p.name} has already changed position this season.` };
  arrivals(s);
  moved[id] = s.career.year;
  (s.career.settling ??= {})[id] = Math.max(settlingLeft(s, p, club), p.age <= 23 ? 6 : 10);
  p.pos = to;
  return { ok: true, text: `${p.name} now trains as a ${to}. Give him some games to learn it.` };
}
