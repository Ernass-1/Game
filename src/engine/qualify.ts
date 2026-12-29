// Where you finish at home decides who plays in Europe next season.
import type { Season } from './season.ts';
import { clubNation, inEL, nation, ltStandings } from './domestic.ts';

/** Hands this country's European places to its best finishers. Returns what your club got. */
export function qualify(s: Season): string | undefined {
  const home = nation(s);
  if (home === 'nba' || !s.lt) return;
  const clubs = s.world.clubs.filter(c => clubNation(c) === home && !inEL(c) && !c.lower);
  const euro = clubs.filter(c => c.ec).length, champions = clubs.filter(c => c.cl && !c.ec).length;
  if (!euro && !champions) return;
  const order = ltStandings(s).map(r => r.id), rank = (id: string) => (order.indexOf(id) + 1 || 99);
  clubs.sort((a, b) => rank(a.id) - rank(b.id)).forEach((c, i) => {
    delete c.ec; delete c.cl;
    if (i < euro) c.ec = true; else if (i < euro + champions) c.cl = true;
  });
  const me = clubs.find(c => c.id === s.club);
  if (me) return me.ec ? 'You qualified for next season’s EuroCup.' : me.cl ? 'You qualified for next season’s Champions League.' : 'You missed out on European basketball next season.';
}
