import { readFileSync } from 'node:fs';
import { newSeason } from './src/engine/season.ts';
import * as M from './src/engine/market.ts';
import * as T from './src/engine/talks.ts';
import { today, DAY } from './src/engine/days.ts';
const db = JSON.parse(readFileSync('src/data/database.json','utf8'));
for (const club of ['zal','nden']) for (const mode of ['new','renew']) {
  const s = newSeason(db, club, 4); s.economy.cash += 1e6;
  const list = mode === 'new' ? [...s.world.freeAgents].sort((a,b)=>M.value(a)-M.value(b)) : M.roster(s);
  let sent = 0, left = 0;
  for (const p of list) { if (sent >= 6) break; const salary = T.demand(s,p,'bench',2) + (mode==='renew'?0:0); const r = T.propose(s,p.id,{salary: Math.round(salary*1.1),years:2,role:'bench'}); if (r.ok) sent++; }
  for (const t of T.talks(s)) t.rivals = [];
  const before = M.payroll(s);
  const said = T.resolve(s, today(s)+9*DAY);
  console.log(club, mode, 'budget', s.economy.salaryBudget, 'payroll', before, '->', M.payroll(s), 'sent', sent, 'failed', said.filter(x=>x.includes('fell through')).length);
}
