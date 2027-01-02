// A team has to learn how it is asked to play: something new costs efficiency until it has been used for a few games.
import type { Tactics } from './types.ts';

export type Choice = keyof Tactics;
export const OFFENSE: Choice[] = ['pace','focus','play','glass'];
export const DEFENSE: Choice[] = ['defense','coverage','help','press','aggression'];
/** What every team already knows how to do. */
export const PLAIN: Required<Tactics> = { pace: 'normal', focus: 'balanced', defense: 'man', play: 'motion', coverage: 'normal', help: 'normal', press: 'off', aggression: 'normal', glass: 'normal' };
const NEW = 40, KEPT = 70, PER_GAME = 12, FADE = 2;

export type Knows = Record<string, number>;
const key = (c: Choice, value: string) => `${c}:${value}`;
export const known = (knows: Knows, c: Choice, value: string = PLAIN[c]) => knows[key(c, value)] ?? (value === PLAIN[c] ? 100 : NEW);

/** Shot quality lost by these choices, out of the offensive or defensive half of the plan. */
export const drag = (knows: Knows | undefined, tac: Tactics, side: Choice[]) =>
  knows ? side.reduce((t, c) => t + (100 - known(knows, c, tac[c])) / 100 * 0.012, 0) : 0;
/** The same as a percentage, for the screen. */
export const learned = (knows: Knows, tac: Tactics, side: Choice[]) =>
  Math.round(side.reduce((t, c) => t + known(knows, c, tac[c]), 0) / side.length);

/** After a game the team knows what it played better, and slowly forgets what it did not. */
export function learn(knows: Knows, tac: Tactics, quicker = 0) {
  const used = new Set([...OFFENSE, ...DEFENSE].map(c => key(c, tac[c] ?? PLAIN[c])));
  for (const k of new Set([...Object.keys(knows), ...used])) {
    const [c, value] = k.split(':') as [Choice, string], now = known(knows, c, value);
    knows[k] = used.has(k) ? Math.min(100, Math.round(now + PER_GAME * (1 + quicker))) : Math.max(value === PLAIN[c] ? KEPT : NEW, now - FADE);
  }
}
