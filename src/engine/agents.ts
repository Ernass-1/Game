// Players are represented by a handful of agents, each with his own way of doing business, who remember how you treat them.
import type { Player } from './types.ts';
import type { Season } from './season.ts';

export type Manner = 'hard'|'patient'|'friendly'|'showman';
export const MANNERS: Record<Manner, { label: string; hint: string; price: number; tries: number }> = {
  hard: { label: 'Hard bargainer', hint: 'Asks for more and walks away sooner.', price: 1.06, tries: -1 },
  patient: { label: 'Patient', hint: 'Will go back and forth longer.', price: 1, tries: 1 },
  friendly: { label: 'Easy to deal with', hint: 'Asks a little less.', price: 0.97, tries: 0 },
  showman: { label: 'Wants it up front', hint: 'Cheaper with a signing fee of a tenth of the salary or more, dearer without.', price: 1, tries: 0 },
};
const AGENTS: [string, Manner][] = [
  ['Marius Vaitkus', 'friendly'], ['Goran Petrović', 'hard'], ['Nikos Andreou', 'showman'], ['Carlos Ibáñez', 'patient'],
  ['Luca Moretti', 'showman'], ['Julien Marchand', 'friendly'], ['Emre Kaya', 'hard'], ['Stefan Brandt', 'patient'],
  ['Derek Cole', 'hard'], ['Tomas Rimkus', 'patient'], ['Ana Kovač', 'friendly'], ['Ray Whitfield', 'showman'],
];

export function agent(p: Player): { name: string; manner: Manner } {
  let h = 0x811c9dc5;
  for (let i = 0; i < p.id.length; i++) h = Math.imul(h ^ p.id.charCodeAt(i), 0x01000193);
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  const [name, manner] = AGENTS[((h ^ (h >>> 16)) >>> 0) % AGENTS.length];
  return { name, manner };
}

/** From -10 to 10: what this agent thinks of you. */
export const standing = (s: Season, p: Player) => s.career.agents?.[agent(p).name] ?? 0;
export const standingWord = (v: number) => (v >= 6 ? 'trusts you' : v >= 2 ? 'likes dealing with you' : v > -2 ? 'has no strong view of you' : v > -6 ? 'is wary of you' : 'thinks little of you');
export function remember(s: Season, p: Player, change: number) {
  const book = (s.career.agents ??= {}), name = agent(p).name;
  book[name] = Math.max(-10, Math.min(10, (book[name] ?? 0) + change));
}
/** What the agent does to the asking price, including what he thinks of you. */
export const agentPrice = (s: Season, p: Player) => MANNERS[agent(p).manner].price * (1 - standing(s, p) * 0.006);
