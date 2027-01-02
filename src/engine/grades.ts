// A mark out of ten for each man's night, with the reasons for it.
import type { TeamResult } from './types.ts';

type Line = TeamResult['lines'][number];
export interface Grade { mark: number; good: string[]; bad: string[] }

export function grade(l: Line): Grade {
  const fgm = l.m2 + l.m3, fga = l.a2 + l.a3, min = l.sec / 60;
  // Hollinger's game score, set against what an ordinary player does in the same minutes.
  const score = l.pts + 0.4 * fgm - 0.7 * fga - 0.4 * (l.fta - l.ftm) + 0.7 * l.oreb + 0.3 * l.dreb + l.stl + 0.7 * l.ast + 0.7 * l.blk - 0.4 * l.pf - l.tov;
  const mark = Math.round(Math.max(1, Math.min(10, 6 + (score - min * 0.28) / 5)) * 10) / 10;
  const good: string[] = [], bad: string[] = [], share = fga ? (l.m2 + 1.5 * l.m3) / fga : 0;
  if (fga >= 5 && share >= 0.58) good.push('shot efficiently');
  if (fga >= 6 && share <= 0.38) bad.push(`missed ${fga - fgm} of ${fga} shots`);
  if (l.pts >= 18) good.push(`scored ${l.pts}`);
  if (l.ast >= 6) good.push('created for others');
  if (l.oreb + l.dreb >= 8) good.push('controlled the boards');
  if (l.stl + l.blk >= 3) good.push('made plays on defense');
  if (l.tov >= 4) bad.push(`${l.tov} turnovers`);
  if (l.pf >= 5) bad.push('got into foul trouble');
  if (l.fta >= 4 && l.ftm / l.fta < 0.55) bad.push('poor at the line');
  if (min >= 20 && l.pts <= 3 && l.oreb + l.dreb <= 2 && l.ast <= 2) bad.push('made little impact');
  return { mark, good, bad };
}
export const why = (g: Grade) => [...g.good, ...g.bad].slice(0, 3).join(', ') || 'a quiet, steady night';
