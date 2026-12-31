// Builds src/data/database.json from src/data/rosters.txt. Free agents are fully invented.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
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
const used = new Set<string>();
const rosters: Record<string, string[][]> = {};
let current = '';
for (const line of readFileSync(new URL('../src/data/rosters.txt', import.meta.url), 'utf8').split('\n')) {
  if (line.startsWith('@')) rosters[(current = line.slice(1).trim())] = [];
  else if (line.trim() && !line.startsWith('#')) rosters[current].push(line.trim().split('|'));
}
const STYLE: Record<string, Attribute[]> = { s: ['threePoint','freeThrow','midRange'], p: ['passing','vision','handling','offIQ'], d: ['perimeterD','interiorD','steal','defIQ'], r: ['offReb','defReb','block','strength'] };

function make(rng: Rng, id: string, [full, position, height, years, rated, style = '']: string[]): Player {    const pos = position as Position, age = Number(years), level = Number(rated);
    used.add(full);
    const offsets = ATTRIBUTES.map(a => (shape[pos][a] ?? 0) + ([...style].some(c => STYLE[c].includes(a)) ? 8 : 0) + rng.normal(0, 5));
    // Centre the offsets so that the overall rating matches the listed level.
    const mean = offsets.reduce((t, v) => t + v, 0) / offsets.length;
    const ratings = Object.fromEntries(ATTRIBUTES.map((a, j) => [a, clamp(level + offsets[j] - mean)])) as Player['ratings'];
    const big = pos === 'C' || pos === 'PF', three = style.includes('s') ? 14 : 0;
    return {
      id: id, name: full, age, pos, height: Number(height), ratings,
      hidden: { potential: clamp(level + Math.max(0, 28 - age) * 1.4 + rng.normal(0, 3)), consistency: clamp(rng.normal(level - 10, 8)),
        injuryProneness: clamp(rng.normal(40 + Math.max(0, age - 32) * 3, 12)), ambition: clamp(rng.normal(60, 15)), loyalty: clamp(rng.normal(55, 15)) },
      tendencies: { three: clamp(rng.normal(pos === 'C' ? 18 : pos === 'PF' ? 45 : 62, 8) + three), drive: clamp(rng.normal(big ? 40 : 60, 10)),
        post: clamp(rng.normal(big ? 65 : 25, 10)), pass: clamp(rng.normal(pos === 'PG' ? 78 : 45, 8) + (style.includes('p') ? 10 : 0)) },
    };
}
// A club is as strong as its ten best players.
const strengthOf = (players: Player[]) => {
  const top = players.map(p => ATTRIBUTES.reduce((t, a) => t + p.ratings[a], 0) / ATTRIBUTES.length).sort((a, b) => b - a).slice(0, 10);
  return Math.round(top.reduce((a, b) => a + b, 0) / 10);
};

const out: Club[] = clubs.map(([id, name, short, city, color]) => {
  const players = rosters[id].map((row, i) => { used.add(row[0]); return make(rng, `${id}-p${i + 1}`, row); });
  return { id, name, short, city, color, strength: strengthOf(players), players, ...(id === 'zal' && { lt: true }), ...(['mad','bar','val','bas'].includes(id) && { es: true }) };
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
// Lithuanian clubs have their own generator, so that adding them changes nothing above.
const rng2 = new Rng(1253);
const heightsOf = (pos: Position) => String(rng2.int(...heights[pos]));
for (const block of readFileSync(new URL('../src/data/rosters-lt.txt', import.meta.url), 'utf8').split('\n').filter(l => l.trim() && !l.startsWith('#')).join('\n').split('@').slice(1)) {
  const [head, ...rows] = block.trim().split('\n');
  const [id, name, short, city, color, fill, flag] = head.split('|');
  const players = rows.map((row, i) => { const r = row.split('|'); used.add(r[0]); return make(rng2, `${id}-p${i + 1}`, r); });
  while (players.length < 12) {
    const count = (pos: Position) => players.filter(p => p.pos === pos).length;
    const pos = (['PG','SG','SF','PF','C'] as const).reduce((a, b) => (count(b) < count(a) ? b : a));
    let full = '';
    do { const pool = names[rng2.chance(0.85) ? 'lt' : 'us']; full = `${rng2.pick(pool[0])} ${rng2.pick(pool[1])}`; } while (used.has(full));
    used.add(full);
    const age = rng2.int(19, 33);
    players.push(make(rng2, `${id}-p${players.length + 1}`, [full, pos, heightsOf(pos), String(age), String(Math.round(rng2.normal(Number(fill), 3)))]));
  }
  out.push({ id, name, short, city, color, strength: strengthOf(players), players, lt: true, noEL: true, ...(flag === 'lower' && { lower: true }) });
}
// Spanish clubs, again with their own generator.
const rng3 = new Rng(3418);
for (const block of readFileSync(new URL('../src/data/rosters-es.txt', import.meta.url), 'utf8').split('\n').filter(l => l.trim() && !l.startsWith('#')).join('\n').split('@').slice(1)) {
  const [head, ...rows] = block.trim().split('\n');
  const [id, name, short, city, color] = head.split('|');
  const players = rows.map((row, i) => { const r = row.split('|'); if (used.has(r[0])) throw new Error(`Duplicate player ${r[0]}`); return make(rng3, `${id}-p${i + 1}`, r); });
  out.push({ id, name, short, city, color, strength: strengthOf(players), players, es: true, noEL: true });
}
// Domestic leagues of continental clubs that are not Spanish or Lithuanian.
const domestic: Record<string, Club['nat']> = { asv:'fr', prs:'fr', oly:'gr', pan:'gr', fen:'tr', efs:'tr', bjk:'tr', mil:'it', vir:'it', bay:'de', czv:'adr', par:'adr', dub:'adr' };
for (const c of out) { if (domestic[c.id]) c.nat = domestic[c.id]; if (['brg','ten','man','sia','nep','lie'].includes(c.id)) c.ec = true; }
// Bigger name pools for the invented squad players of these leagues.
const more: Record<string, [string, string]> = {
  fr: ['Hugo Lucas Théo Mathis Enzo Yanis Kylian Adrien Bastien Clément Maxime Romain', 'Moreau Lefèvre Girard Roux Fontaine Chevalier Gauthier Perrin Masson Renard Barbier Colin'],
  de: ['Lukas Jonas Leon Finn Niklas Moritz Jannik Felix Tim Paul Erik Ben', 'Becker Hoffmann Krüger Schulz Wagner Neumann Braun Lange Vogel Winter Seidel Brandt'],
  it: ['Luca Marco Matteo Davide Simone Andrea Federico Lorenzo Riccardo Nicolò Stefano Giacomo', 'Rinaldi Ferraro Galli Conti Marchetti Bianco Moretti Barbieri Leone Fontana Caruso Villa'],
  rs: ['Nikola Luka Marko Stefan Vuk Filip Uroš Ognjen Lazar Dušan Petar Aleksa', 'Jovanović Petrović Marković Ilić Pavlović Kovač Babić Horvat Zupan Vuković Radić Simić'],
  gr: ['Giannis Nikos Kostas Giorgos Dimitris Christos Panagiotis Michalis Stelios Manolis Alexis Vasilis', 'Karalis Petridis Vlachos Nikolaidis Georgiou Samaras Lamprou Kyriakou Antoniou Zervas Mavridis Stavrou'],
  tr: ['Emre Kerem Arda Mert Berk Ege Onur Yiğit Can Deniz Furkan Alp', 'Aydemir Korkut Sezer Kaplan Yıldız Aksoy Demirci Şahin Güneş Ertaş Özkan Bulut'],
  us: ['Marcus Devin Trey Jalen Corey Andre Malik Tyrell Brandon Isaiah Darius Kendall Xavier Desmond', 'Holloway Banks Whitaker Grant Pryor Mercer Tolbert Vance Langston Rhodes Coleman Sutton Barnes Fields'],
};
const split = ([first, last]: [string, string]): [string[], string[]] => [first.split(' '), last.split(' ')];
// The other leagues, each with its own generator. `ec` holds EuroCup clubs from countries without a league here.
for (const [i, key] of ['fr','gr','tr','it','adr','de','ec','cl','nba'].entries()) {
  const file = new URL(`../src/data/rosters-${key}.txt`, import.meta.url);
  if (!existsSync(file)) continue;
  const own = new Rng(7001 + i * 97), pool = split(more[key === 'adr' ? 'rs' : key === 'ec' || key === 'cl' || key === 'nba' ? 'us' : key]);
  for (const block of readFileSync(file, 'utf8').split('\n').filter(l => l.trim() && !l.startsWith('#')).join('\n').split('@').slice(1)) {
    const [head, ...rows] = block.trim().split('\n');
    const [id, name, short, city, color, fill, flag, conf] = head.split('|');
    const players = rows.map((row, j) => { const r = row.split('|'); if (used.has(r[0])) throw new Error(`Duplicate player ${r[0]}`); return make(own, `${id}-p${j + 1}`, r); });
    while (players.length < 12) {
      const count = (pos: Position) => players.filter(p => p.pos === pos).length;
      const pos = (['PG','SG','SF','PF','C'] as const).reduce((a, b) => (count(b) < count(a) ? b : a));
      let full = '';
      // Mostly local names. Once those run thin, first and last names are mixed across countries.
      for (let tries = 0; !full || used.has(full); tries++) {
        const any = () => split(more[own.pick(Object.keys(more))]);
        const from = tries < 3 && own.chance(0.75) ? pool : any();
        full = `${own.pick(from[0])} ${own.pick((tries < 6 ? from : any())[1])}`;
      }
      used.add(full);
      players.push(make(own, `${id}-p${players.length + 1}`, [full, pos, String(own.int(...heights[pos])), String(own.int(19, 33)), String(Math.round(own.normal(Number(fill), 3)))]));
    }
    out.push({ id, name, short, city, color, strength: strengthOf(players), players, noEL: true, ...(key !== 'ec' && key !== 'cl' && { nat: key as Club['nat'] }), ...((flag === 'ec' || key === 'ec') && { ec: true }), ...((flag === 'cl' || key === 'cl') && { cl: true }), ...(conf && { conf: conf as Club['conf'] }) });
  }
}
// Leagues outside Europe's core, added later: their own name pools and generators, so nothing above changes.
const later: Record<string, [string, string]> = {
  il: ['Noam Itay Omer Yuval Tomer Guy Roi Idan Amit Nadav Yam Ido Gal Tal Oren Lior Shahar Eitan Raz Matan Or Ben Yotam Ariel', 'Cohen Levi Mizrahi Peretz Biton Avraham Friedman Azulay Katz Dahan Amar Gabay Shapira Golan Segal Ben-David Ohana Malka Hadad Yosef Barak Sasson Nissim Ashkenazi'],
  pl: ['Jakub Kacper Szymon Filip Michał Mateusz Bartosz Piotr Tomasz Paweł Łukasz Kamil Adrian Dawid Marcin Krzysztof Igor Wojciech Maciej Patryk Oskar Damian Rafał Sebastian', 'Nowak Kowalski Wiśniewski Wójcik Kowalczyk Kamiński Lewandowski Zieliński Szymański Woźniak Dąbrowski Kozłowski Mazur Jankowski Krawczyk Piotrowski Grabowski Pawłowski Michalski Król Wieczorek Jabłoński Wróbel Olszewski'],
  au: ['Jack Lachlan Cooper Mitchell Riley Angus Flynn Hamish Callum Nathan Kane Brody Jye Tom Sam Josh Darcy Hunter Zac Beau Ethan Liam Harrison Keanu', 'Kelly Walsh Murphy Campbell Ryan O’Brien Fraser Mackay Sutherland Hayes Doyle Nicholls Pearce Dawson Harvey Gleeson Cameron Reid Fletcher Barlow Tait Kingsley Ngata Parata'],
  jp: ['Haruto Yuto Sota Riku Yuki Kaito Ren Daiki Shota Takumi Kenta Ryo Naoki Hayato Tsubasa Kazuki Shun Yusei Koki Tomoya Masaya Ryusei Itsuki Sora', 'Sato Suzuki Takahashi Tanaka Watanabe Ito Yamamoto Nakamura Kobayashi Kato Yoshida Yamada Sasaki Matsumoto Inoue Kimura Hayashi Shimizu Mori Ikeda Hashimoto Ishikawa Ogawa Fujita'],
  cn: ['Wei Hao Jun Lei Tao Yang Bo Chen Peng Rui Zihan Yuhang Haoran Mingze Jiahui Zhenyu Xiang Kai Long Feng Qiang Yifan Zeyu Junjie', 'Wang Li Zhang Liu Chen Yang Huang Zhao Wu Zhou Xu Sun Ma Zhu Hu Guo He Gao Lin Luo Zheng Liang Xie Song'],
};
const importNames: [string, string] = ['Jaylen Deshawn Cameron Tyler Jordan Justin Aaron Donovan Elijah Quentin Terrence Rashad Keyon Dorian Amari Myles Zion Javon Kobe Lamar Nate Shaquan Trevon Wendell', 'Carter Brooks Ellison Ward Hayes Bryant Dawson Everett Franklin Gaines Harper Ingram Jefferson Lockett Maddox Nolan Odom Parks Quarles Ramsey Shelton Tillman Underwood Whitfield'];
for (const [i, key] of Object.keys(later).entries()) {
  const own = new Rng(9101 + i * 89), local = split(later[key]), imports = split(importNames);
  for (const block of readFileSync(new URL(`../src/data/rosters-${key}.txt`, import.meta.url), 'utf8').split('\n').filter(l => l.trim() && !l.startsWith('#')).join('\n').split('@').slice(1)) {
    const [id, name, short, city, color, fill] = block.trim().split('|');
    const players: Player[] = [];
    while (players.length < 12) {
      const pos = (['PG','SG','SF','PF','C'] as const)[players.length % 5];
      let full = '';
      // Each squad has a few American imports, who are its better players.
      const foreign = players.length % 4 === 0;
      do { const pool = foreign ? imports : local; full = `${own.pick(pool[0])} ${own.pick(pool[1])}`; } while (used.has(full));
      used.add(full);
      players.push(make(own, `${id}-p${players.length + 1}`, [full, pos, String(own.int(...heights[pos])), String(own.int(19, 33)), String(Math.round(own.normal(Number(fill) + (foreign ? 6 : 0), 3)))]));
    }
    out.push({ id, name, short, city, color, strength: strengthOf(players), players, noEL: true, nat: key as Club['nat'] });
  }
}
// Clubs already in the game that belong to one of these countries.
const moved: Record<string, Club['nat']> = { hap:'il', mta:'il', xjer:'il', chol:'il', xwro:'pl' };
for (const c of out) if (moved[c.id]) c.nat = moved[c.id];
// Champions League entrants from the Spanish and Lithuanian lists.
for (const c of out) if (['uni','ucm','bil','jov','ryt'].includes(c.id)) c.cl = true;
const ids = out.map(c => c.id), shorts = out.map(c => c.short);
if (new Set(ids).size !== ids.length || new Set(shorts).size !== shorts.length) throw new Error('Club ids and short names must be unique');
const db: Database = { version: 1, competition: 'Continental League', clubs: out, freeAgents };
// EuroCup and Champions League visitors from smaller basketball countries share one league.
for (const c of out) if (c.noEL && !c.nat && !c.es && !c.lt && !c.lower && (c.ec || c.cl)) c.nat = 'int';
writeFileSync(new URL('../src/data/database.json', import.meta.url), JSON.stringify(db));
console.log(out.length, 'clubs,', out.reduce((n, c) => n + c.players.length, 0), 'players');
