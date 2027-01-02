// A rating says how good a player is; this says whether he suits the way you ask him to play.
import { ATTRIBUTES, type Attribute, type Player, type Tactics } from './types.ts';

const NEEDS: { [K in keyof Tactics]?: Record<string, Attribute[]> } = {
  pace: { fast: ['speed','stamina'], slow: ['offIQ','composure'] },
  focus: { inside: ['post','layup','strength'], outside: ['threePoint','midRange'] },
  play: { pnr: ['handling','passing','midRange'], iso: ['handling','layup','midRange'], post: ['post','strength'], offball: ['threePoint','offIQ'], horns: ['passing','midRange','strength'], fiveout: ['threePoint','passing'], spain: ['handling','passing','offIQ'] },
  defense: { zone: ['defIQ','defReb'], switch: ['perimeterD','speed','strength'] },
  coverage: { drop: ['interiorD','block'], hedge: ['speed','defIQ'], trap: ['speed','steal'], ice: ['perimeterD','defIQ'] },
  help: { collapse: ['speed','defIQ'], stay: ['perimeterD','interiorD'] },
  press: { on: ['speed','stamina','steal'] },
  aggression: { hard: ['strength','workRate'] },
  glass: { crash: ['offReb','workRate'], back: ['speed','defIQ'] },
};

/** What the plan asks for. The plain choices ask for nothing in particular. */
export const demands = (tac: Tactics): Attribute[] =>
  (Object.keys(NEEDS) as (keyof Tactics)[]).flatMap(k => NEEDS[k]![tac[k] ?? ''] ?? []);

/**
 * For each player, how much better or worse he plays in this plan than in a plain one, from -3 to 3.
 * It is measured against his own level and then against his teammates, so a plan lifts the men it
 * suits at the expense of the others and is never free.
 */
export function fits(squad: Player[], tac: Tactics): number[] {
  const need = demands(tac);
  if (!need.length) return squad.map(() => 0);
  const shape = squad.map(p => need.reduce((t, a) => t + p.ratings[a], 0) / need.length - ATTRIBUTES.reduce((t, a) => t + p.ratings[a], 0) / ATTRIBUTES.length);
  const usual = shape.reduce((t, v) => t + v, 0) / shape.length;
  return shape.map(v => Math.max(-3, Math.min(3, Math.round((v - usual) / 4))));
}
