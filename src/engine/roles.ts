import type { Attribute, Player, Position } from './types.ts';

export type Role = 'floorGeneral'|'shotCreator'|'threeAndD'|'stretchBig'|'postScorer'|'rimProtector'|'glassCleaner';
interface Spec { label: string; hint: string; needs: Attribute[]; usage: number; pass: number; three: number; drive: number; post: number }

export const ROLES: Record<Role, Spec> = {
  floorGeneral: { label: 'Floor general', hint: 'Runs the offense, passes first', needs: ['passing','vision','handling','offIQ'], usage: 0.8, pass: 1.5, three: 1, drive: 1, post: 1 },
  shotCreator: { label: 'Shot creator', hint: 'Takes more shots, attacks', needs: ['handling','midRange','layup','composure'], usage: 1.45, pass: 0.85, three: 1, drive: 1.2, post: 1 },
  threeAndD: { label: '3-and-D', hint: 'Shoots threes, guards the perimeter', needs: ['threePoint','perimeterD','defIQ'], usage: 0.9, pass: 0.8, three: 1.5, drive: 0.6, post: 0.5 },
  stretchBig: { label: 'Stretch big', hint: 'Big man who steps out to shoot', needs: ['threePoint','midRange','offIQ'], usage: 1, pass: 1, three: 1.9, drive: 0.7, post: 0.5 },
  postScorer: { label: 'Post scorer', hint: 'Works with his back to the basket', needs: ['post','strength','composure'], usage: 1.25, pass: 0.8, three: 0.3, drive: 0.8, post: 2 },
  rimProtector: { label: 'Rim protector', hint: 'Anchors the defense', needs: ['block','interiorD','defIQ'], usage: 0.7, pass: 0.8, three: 0.5, drive: 1, post: 0.9 },
  glassCleaner: { label: 'Glass cleaner', hint: 'Lives for rebounds', needs: ['offReb','defReb','strength','workRate'], usage: 0.7, pass: 0.8, three: 0.5, drive: 1, post: 1 },
};
const IMPROVES: Record<Role, Attribute[]> = {
  floorGeneral: ['passing','vision','handling'], shotCreator: ['midRange','layup','handling'], threeAndD: ['threePoint','perimeterD','steal'],
  stretchBig: ['threePoint','midRange'], postScorer: ['post'], rimProtector: ['block','interiorD'], glassCleaner: ['offReb','defReb'],
};

/** How well a player suits a role, on the 1-100 scale. */
export const roleFit = (p: Player, r: Role) => Math.round(ROLES[r].needs.reduce((t, a) => t + p.ratings[a], 0) / ROLES[r].needs.length);
/** A suited player gets better at the role's skills; an unsuited one gets worse. */
export const roleBonus = (p: Player, r: Role | undefined, a: Attribute) =>
  r && IMPROVES[r].includes(a) ? Math.max(-5, Math.min(4, (roleFit(p, r) - 70) / 3)) : 0;

const CHOICES: Record<Position, Role[]> = {
  PG: ['floorGeneral', 'shotCreator', 'threeAndD'], SG: ['shotCreator', 'threeAndD', 'floorGeneral'], SF: ['threeAndD', 'shotCreator', 'glassCleaner'],
  PF: ['stretchBig', 'postScorer', 'glassCleaner', 'rimProtector'], C: ['rimProtector', 'postScorer', 'glassCleaner', 'stretchBig'],
};
/** The role a player sees himself in: what he does best, with a little of his own taste. */
export function preferredRole(p: Player): Role {
  let h = 0x2545f491;
  for (let i = 0; i < p.id.length; i++) h = Math.imul(h ^ p.id.charCodeAt(i), 0x5bd1e995);
  const taste = (i: number) => (((h >>> (i * 5)) & 31) % 9) - 4;
  const scored = CHOICES[p.pos].map((r, i) => [r, roleFit(p, r) + taste(i)] as const);
  return scored.sort((a, b) => b[1] - a[1])[0][0];
}
/** The pace he likes to play at, if he cares. */
export function preferredPace(p: Player): 'fast'|'slow'|undefined {
  const { speed, strength, post } = p.ratings;
  return speed >= 75 && speed > strength ? 'fast' : speed <= 55 && Math.max(strength, post) >= 65 ? 'slow' : undefined;
}
