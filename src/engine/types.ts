export const ATTRIBUTES = [
  'layup','dunk','post','midRange','threePoint','freeThrow',
  'passing','handling','vision',
  'perimeterD','interiorD','steal','block',
  'offReb','defReb',
  'speed','strength','jumping','stamina',
  'offIQ','defIQ','composure','workRate','teamwork','leadership',
] as const;
export type Attribute = typeof ATTRIBUTES[number];
export type Position = 'PG'|'SG'|'SF'|'PF'|'C';

export interface Player {
  id: string; name: string; age: number; pos: Position; height: number;
  ratings: Record<Attribute, number>;                       // 1-100
  hidden: { potential:number; consistency:number; injuryProneness:number; ambition:number; loyalty:number };
  tendencies: { three:number; drive:number; post:number; pass:number }; // 1-100, style not skill
}
export interface Club { id:string; name:string; short:string; city:string; color:string; strength:number; players: Player[];
  /** Plays in Lithuania (league or cup). */ lt?: boolean;
  /** Plays in the Spanish league. */ es?: boolean;
  /** Not a member of the continental league. */ noEL?: boolean;
  /** Domestic league, for countries other than Lithuania and Spain. */ nat?: 'fr'|'gr'|'tr'|'it'|'adr'|'de'|'nba'|'int'|'il'|'pl'|'au'|'jp'|'cn';
  /** NBA conference. */ conf?: 'E'|'W';
  /** Plays in the Champions League. */ cl?: boolean;
  /** Plays in the EuroCup. */ ec?: boolean;
  /** A lower division guest in the cup. */ lower?: boolean }
export interface Database { version:1; competition:string; clubs: Club[]; freeAgents: Player[] }

export interface Tactics {
  pace: 'slow'|'normal'|'fast';
  focus: 'inside'|'balanced'|'outside';
  defense: 'man'|'zone'|'switch';
  // Left out means the plain choice, so older saves play as they did.
  play?: 'motion'|'pnr'|'iso'|'post'|'offball'|'horns'|'fiveout'|'spain';
  coverage?: 'normal'|'drop'|'hedge'|'trap'|'ice';
  /** How far team mates leave their man to help. */ help?: 'normal'|'stay'|'collapse';
  press?: 'off'|'on';
  aggression?: 'normal'|'hard'|'careful';
  glass?: 'normal'|'crash'|'back';
}
export const DEFAULT_TACTICS: Tactics = { pace:'normal', focus:'balanced', defense:'man' };

export interface Line {
  id:string; name:string; pos:Position; sec:number; pts:number;
  m2:number; a2:number; m3:number; a3:number; ftm:number; fta:number;
  oreb:number; dreb:number; ast:number; stl:number; blk:number; tov:number; pf:number;
}
export interface TeamResult { clubId:string; score:number; quarters:number[]; lines: Line[] }
/** What happened, for drawing it: who did it (p), who else was in it (o), from where, and which side attacked. */
export interface Act { k:'score'|'miss'|'block'|'steal'|'tov'|'reb'|'foul'|'ft'; off:0|1; p?:string; o?:string; spot?:string; /** On a fast break. */ fast?:boolean; /** Free throws taken and made. */ n?:number; m?:number }
export interface Event { period:number; clock:number; side:0|1; text:string; score:[number,number]; act?:Act }
export interface MatchResult { seed:number; teams:[TeamResult,TeamResult]; events: Event[] }
