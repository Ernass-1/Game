// Builds src/data/database.json. Player names here are fully invented placeholders.
import { writeFileSync } from 'node:fs';
import namePools from '../src/data/names.json' with { type: 'json' };
import { Rng } from '../src/engine/rng.ts';
import { ATTRIBUTES, type Attribute, type Club, type Player, type Position, type Database } from '../src/engine/types.ts';

// id, fictional name, short, city, colour, home nationality, strength
const clubs: [string,string,string,string,string,string,number][] = [
  ['mad','Madrid Royals','MAD','Madrid','#6b5fb5','es',80],['oly','Piraeus Reds','PIR','Piraeus','#c8102e','gr',80],
  ['fen','Istanbul Canaries','ICA','Istanbul','#d9a400','tr',78],['val','Valencia Oranges','VAL','Valencia','#ef6c00','es',77],
  ['pan','Athens Shamrocks','ATH','Athens','#0a7d3b','gr',77],['zal','Kaunas Green Forest','KGF','Kaunas','#00703c','lt',75],
  ['bar','Catalunya Barcelona','CAT','Barcelona','#8a1538','es',76],['hap','Tel Aviv Hammers','TAH','Tel Aviv','#d32f2f','il',76],
  ['czv','Belgrade Comets','BCO','Belgrade','#b71c1c','rs',73],['dub','Dubai Falcons','DUB','Dubai','#00838f','ae',72],
  ['mil','Milano Fashion Five','MFF','Milan','#c62828','it',72],['vir','Bologna Blackjackets','BOL','Bologna','#424242','it',70],
  ['bay','Munich Bavarians','MUN','Munich','#b00020','de',71],['mta','Tel Aviv Suns','TAS','Tel Aviv','#e6b800','il',71],
  ['efs','Anatolia Istanbul','ANA','Istanbul','#1a3a8f','tr',72],['par','Belgrade Grobari','BGR','Belgrade','#212121','rs',71],
  ['bas','Vitoria Basques','VIT','Vitoria','#1f3f7a','es',71],['prs','Paris Capitals','PAR','Paris','#3949ab','fr',71],
  ['bjk','Istanbul Eagles','EAG','Istanbul','#333333','tr',69],['asv','Lyon Lions Club','LYN','Lyon','#2e7d32','fr',66],
];

const names = namePools as unknown as Record<string, [string[], string[]]>;
const rng = new Rng(2026);
const clamp = (v: number) => Math.max(20, Math.min(99, Math.round(v)));
const shape: Record<Position, Partial<Record<Attribute, number>>> = {
  PG: { passing:14, handling:14, vision:12, speed:10, threePoint:6, post:-20, block:-22, offReb:-20, defReb:-12, interiorD:-18, dunk:-14, strength:-10, perimeterD:4, steal:6 },
  SG: { threePoint:9, midRange:6, handling:4, speed:6, post:-12, block:-15, offReb:-13, defReb:-6, interiorD:-12, perimeterD:4 },
  SF: { threePoint:3, perimeterD:4, post:-4, block:-6, offReb:-4, vision:-3 },
  PF: { offReb:7, defReb:8, strength:8, interiorD:5, post:5, handling:-10, passing:-6, threePoint:-4, speed:-4, vision:-6 },
  C:  { offReb:13, defReb:13, block:14, interiorD:12, post:11, dunk:12, strength:13, jumping:2, handling:-22, passing:-9, vision:-9, threePoint:-22, midRange:-8, speed:-12, steal:-10, perimeterD:-12, freeThrow:-8 },
};
const heights: Record<Position, [number, number]> = { PG:[183,194], SG:[190,199], SF:[196,204], PF:[202,210], C:[208,218] };
const slots: Position[] = ['PG','SG','SF','PF','C','PG','SG','SF','PF','C','PG','SF'];
const used = new Set<string>();

const out: Club[] = clubs.map(([id, name, short, city, color, nat, strength]) => {
  const players: Player[] = slots.map((pos, i) => {
    const level = strength + (i < 5 ? 3 : i < 10 ? -5 : -13) + rng.normal(0, 3);
    let full = '';
    do { const pool = names[rng.chance(0.45) ? 'us' : nat]; full = `${rng.pick(pool[0])} ${rng.pick(pool[1])}`; } while (used.has(full));
    used.add(full);
    const age = i >= 10 ? rng.int(18, 23) : rng.int(21, 35);
    const ratings = Object.fromEntries(ATTRIBUTES.map(a => [a, clamp(level + (shape[pos][a] ?? 0) + rng.normal(0, 7))])) as Player['ratings'];
    const big = pos === 'C' || pos === 'PF';
    return {
      id: `${id}-${i + 1}`, name: full, age, pos, height: rng.int(...heights[pos]), ratings,
      hidden: { potential: clamp(level + Math.max(0, 30 - age) * 1.6 + rng.normal(0, 4)), consistency: clamp(rng.normal(65, 12)),
        injuryProneness: clamp(rng.normal(40, 15)), ambition: clamp(rng.normal(60, 15)), loyalty: clamp(rng.normal(55, 15)) },
      tendencies: { three: clamp(rng.normal(pos === 'C' ? 20 : pos === 'PF' ? 45 : 65, 10)), drive: clamp(rng.normal(big ? 40 : 60, 12)),
        post: clamp(rng.normal(big ? 65 : 25, 10)), pass: clamp(rng.normal(pos === 'PG' ? 80 : 45, 10)) },
    };
  });
  return { id, name, short, city, color, strength, players };
});
// Unsigned players: experienced free agents and young prospects.
const nats = Object.keys(names);
const freeAgents: Player[] = Array.from({ length: 60 }, (_, i) => {
  const pos = (['PG','SG','SF','PF','C'] as const)[i % 5], young = i >= 40;
  const level = young ? rng.normal(52, 4) : rng.normal(65, 6);
  let full = '';
  do { const pool = names[rng.pick(nats)]; full = `${rng.pick(pool[0])} ${rng.pick(pool[1])}`; } while (used.has(full));
  used.add(full);
  const ratings = Object.fromEntries(ATTRIBUTES.map(a => [a, clamp(level + (shape[pos][a] ?? 0) + rng.normal(0, 7))])) as Player['ratings'];
  const age = young ? rng.int(18, 21) : rng.int(23, 36);
  return { id: `fa-${i + 1}`, name: full, age, pos, height: rng.int(...heights[pos]), ratings,
    hidden: { potential: clamp(level + Math.max(0, 30 - age) * 1.9 + rng.normal(0, 5)), consistency: clamp(rng.normal(60, 12)), injuryProneness: clamp(rng.normal(40, 15)), ambition: clamp(rng.normal(60, 15)), loyalty: clamp(rng.normal(55, 15)) },
    tendencies: { three: clamp(rng.normal(pos === 'C' ? 20 : pos === 'PF' ? 45 : 65, 10)), drive: clamp(rng.normal(55, 12)), post: clamp(rng.normal(pos === 'C' || pos === 'PF' ? 65 : 25, 10)), pass: clamp(rng.normal(pos === 'PG' ? 80 : 45, 10)) },
  };
});
const db: Database = { version: 1, competition: 'Continental League', clubs: out, freeAgents };
writeFileSync(new URL('../src/data/database.json', import.meta.url), JSON.stringify(db));
console.log(out.length, 'clubs,', out.reduce((n, c) => n + c.players.length, 0), 'players');
