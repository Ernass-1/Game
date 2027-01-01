// How a career rises and falls. When a player blooms follows from who he is, like his trait.
import { trait } from './traits.ts';
import { bond } from './chemistry.ts';
import type { Player, Position } from './types.ts';

export type Bloom = 'early'|'normal'|'late';
export const BLOOMS: Record<Bloom, { label: string; hint: string }> = {
  early: { label: 'Early developer', hint: 'Grows fast as a teenager, levels off sooner and fades from about 30.' },
  normal: { label: 'Normal', hint: 'Grows until his late twenties and fades from about 31.' },
  late: { label: 'Late bloomer', hint: 'Slow at first, still improving near 30, and lasts longer.' },
};

export function bloom(p: Player): Bloom {
  let h = 0x1b873593;
  for (let i = 0; i < p.id.length; i++) h = Math.imul(h ^ p.id.charCodeAt(i), 0xcc9e2d51);
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  const r = ((h ^ (h >>> 13)) >>> 0) % 100;
  return r < 18 ? 'early' : r >= 82 ? 'late' : 'normal';
}

// The share of the gap to his potential that a player closes in a year, by age: up to 20, 23, 26, 29, 31.
const CURVE: Record<Bloom, number[]> = { early: [0.42, 0.24, 0.08, 0.02, 0], normal: [0.34, 0.25, 0.14, 0.04, 0], late: [0.25, 0.23, 0.21, 0.1, 0.04] };
export const pace = (p: Player) => CURVE[bloom(p)][p.age <= 20 ? 0 : p.age <= 23 ? 1 : p.age <= 26 ? 2 : p.age <= 29 ? 3 : p.age <= 31 ? 4 : 5] ?? 0;

const FADES: Record<Bloom, number> = { early: 30, normal: 31, late: 32 };
/** Rating points a veteran loses in a year; 0 before he starts to fade. */
export const fade = (p: Player) => Math.max(0, p.age - FADES[bloom(p)] + 1) * 0.8;

const group = (x: Position) => (x === 'PG' || x === 'SG' ? 'guard' : x === 'SF' ? 'wing' : 'big');
const canTeach = (v: Player) => v.age >= 29 && (trait(v) === 'professional' || trait(v) === 'team' || trait(v) === 'loyal');

/** The veteran in this squad who has taken a young player under his wing, if any. */
export function mentor(kid: Player, squad: Player[]): Player | undefined {
  if (kid.age > 22) return undefined;
  return squad.find(v => v.id !== kid.id && canTeach(v) && group(v.pos) === group(kid.pos) && bond(v, kid) !== 'dislike');
}
export const pupils = (v: Player, squad: Player[]) => squad.filter(k => mentor(k, squad)?.id === v.id);
