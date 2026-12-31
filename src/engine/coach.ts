// The person in charge: who you are decides where you can get a job and how people treat you.
import { inEL, clubNation, playable, type Nation } from './domestic.ts';
import type { Club } from './types.ts';
import type { Season } from './season.ts';

export type Background = 'none'|'amateur'|'pro'|'star';
export type Style = 'tactician'|'motivator'|'developer'|'negotiator';
export interface Coach { name: string; age: number; nat: Nation | 'other'; background: Background; style: Style }
/** Where reputation limits you: every job, only the later ones, only the first one, or nowhere. */
export type Rules = 'always'|'later'|'first'|'off';

export const BACKGROUNDS: Record<Background, { label: string; reputation: number }> = {
  none: { label: 'Never played', reputation: 10 },
  amateur: { label: 'Amateur player', reputation: 25 },
  pro: { label: 'Professional player', reputation: 40 },
  star: { label: 'Star player', reputation: 65 },
};
export const STYLES: Record<Style, { label: string; text: string }> = {
  tactician: { label: 'Tactician', text: 'Your team learns new tactics faster.' },
  motivator: { label: 'Motivator', text: 'Players stay happier and recover from bad spells sooner.' },
  developer: { label: 'Developer', text: 'Your players improve a little more in training.' },
  negotiator: { label: 'Negotiator', text: 'Players ask you for less money.' },
};
export const RULES: Record<Rules, string> = {
  always: 'Whole career',
  later: 'Later jobs only',
  first: 'First club only',
  off: 'Off',
};

export const limitsStart = (r: Rules) => r === 'always' || r === 'first';
export const limitsJobs = (r: Rules) => r === 'always' || r === 'later';
/** Careers from before the setting existed keep the normal rules. */
export const rulesOf = (s: Season): Rules => s.career.rules ?? 'always';

/** The reputation a club expects. A coach working in his own country gets the benefit of the doubt. */
export function required(c: Club, nat?: Coach['nat']): number {
  const level = (c.strength - 62) * 4 + (clubNation(c) === 'nba' ? 12 : 0) + (inEL(c) && clubNation(c) !== 'nba' ? 5 : 0);
  return Math.max(0, Math.min(90, Math.round(level - (nat && clubNation(c) === nat ? 8 : 0))));
}

export const standing = (reputation: number) =>
  reputation >= 85 ? 'Legend' : reputation >= 70 ? 'Renowned' : reputation >= 50 ? 'Respected' : reputation >= 30 ? 'Known' : 'Unknown';

/** How patient a new board is: more with a big name, less with someone out of his depth. */
export const patience = (s: Season) => {
  const c = s.world.clubs.find(x => x.id === s.club)!;
  return Math.max(45, Math.min(75, Math.round(60 + (s.career.reputation - required(c, s.career.coach?.nat)) * 0.25)));
};

/** Sets up a new career around its coach. */
export function hire(s: Season, coach: Coach, rules: Rules) {
  Object.assign(s.career, { coach, rules, reputation: BACKGROUNDS[coach.background].reputation });
  s.economy.confidence = patience(s);
}

export const hasStyle = (s: Season, style: Style) => s.career.coach?.style === style;
/** What players ask of you, compared with what they would ask of anybody. */
export function askingFactor(s: Season) {
  if (!s.career.coach) return 1;
  const name = rulesOf(s) === 'off' ? 0 : (s.career.reputation - 40) * 0.0012;
  return 1 - name - (hasStyle(s, 'negotiator') ? 0.05 : 0);
}

/** The clubs that would hire you this summer. */
export function jobOffers(s: Season): string[] {
  const here = s.world.clubs.find(c => c.id === s.club)!, fired = s.economy.fired, limit = limitsJobs(rulesOf(s));
  // Very old careers have no domestic leagues, so only continental clubs can take them on.
  const others = s.world.clubs.filter(c => c.id !== s.club && playable(c) && (s.lt || inEL(c))).sort((a, b) => a.strength - b.strength);
  const open = others.filter(c => !limit || required(c, s.career.coach?.nat) <= s.career.reputation);
  if (fired) {
    const down = open.filter(c => c.strength <= here.strength).reverse().slice(0, 3);
    return (down.length ? down : others.slice(0, 2)).map(c => c.id);
  }
  const up = open.filter(c => c.strength > here.strength);
  // Without the limit anyone may come calling, so show a small step, a big one and the best.
  const chosen = limit || up.length <= 3 ? up.slice(0, 3) : [up[0], up[up.length >> 1], up.at(-1)!];
  return chosen.map(c => c.id);
}

/** Changing the rules in the summer also changes who is calling. */
export function setRules(s: Season, rules: Rules) {
  s.career.rules = rules;
  if (s.stage === 'offseason') s.career.offers = jobOffers(s);
}
