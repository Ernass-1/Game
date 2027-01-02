// Money, staff, facilities and the board.
import * as B from '../../src/engine/business.ts';
import * as T from '../../src/engine/talks.ts';
import * as Fac from '../../src/engine/facilities.ts';
import * as P from '../../src/engine/press.ts';
import * as M from '../../src/engine/market.ts';
import { isNBA, salaryCap, taxLine, midLevel, midLevelLeft, luxuryTax } from '../../src/engine/cap.ts';
import { staff, staffCost, candidates, STAFF, STAFF_ROLES } from '../../src/engine/staff.ts';
import { esc, chip, current, seg, scroll } from './html.ts';
import { ui } from './state.ts';
import type { Season } from '../../src/engine/season.ts';

export function finances(s: Season) {
  const e = s.economy, mood = e.confidence >= 70 ? 'Very happy' : e.confidence >= 45 ? 'Satisfied' : e.confidence >= 25 ? 'Concerned' : 'Your job is at risk';
  const view = current('money', ['board', 'staff', 'club', 'business', 'ledger']);
  const top = seg('money', [['board', 'Board'], ['staff', 'Staff'], ['club', 'Club'], ['business', 'Business'], ['ledger', 'Payments']]);
  if (view === 'club') return top + (ui.flash ? `<p class="card" role="status">${esc(ui.flash)}</p>` : '') + `<p>Cash: ${M.money(e.cash)}. You pay once and keep it while you manage this club.</p>`
    + (Object.keys(Fac.FACILITIES) as Fac.Facility[]).map(f => { const level = Fac.facility(s, f); return `<div class="card"><h2>${Fac.FACILITIES[f].label}</h2><div class="row"><b>Level ${level} of ${Fac.MAX_LEVEL}</b></div><p><small>${Fac.FACILITIES[f].does}.</small></p>${level < Fac.MAX_LEVEL ? `<button data-build="${f}"${Fac.upgradeCost(s, f) > e.cash ? ' disabled' : ''}>Upgrade · ${M.money(Fac.upgradeCost(s, f))}</button>` : ''}</div>`; }).join('');
  if (view === 'business') return top + business(s);
  if (view === 'staff') return top + (ui.flash ? `<p class="card" role="status">${esc(ui.flash)}</p>` : '') + `<p>Your staff cost ${M.money(staffCost(s))} a season. Replacing someone costs a quarter of his salary.</p>`
    + STAFF_ROLES.map(r => { const now = staff(s)[r]; return `<div class="card"><h2>${r === 'youth' && isNBA(s) ? 'Development coach' : STAFF[r].label}</h2><div class="row"><b>${esc(now.name)} ${chip(now.rating)}</b><small>${M.money(now.salary)}</small></div><p><small>${STAFF[r].does}.</small></p><details data-panel="${r}"><summary>Replace</summary>`
      + candidates(s, r).map(c => `<button class="ghost" data-hire="${r}:${esc(c.name)}">Hire ${esc(c.name)} ${chip(c.rating)} · ${M.money(c.salary)}</button>`).join('') + `</details></div>`; }).join('');
  if (view === 'ledger') return top + (e.ledger.length ? scroll(e.ledger.map(x => `<tr><th>${x.round} · ${esc(x.text)}</th><td>${x.amount > 0 ? '+' : '−'}${M.money(Math.abs(x.amount))}</td></tr>`).join('')) : '<p>No payments yet.</p>');
  return top + `<h2>Board</h2><div class="card">Goal: <b>${M.GOALS[e.goal]}</b><br>Confidence: <b>${Math.round(e.confidence)}%</b> (${mood})</div>
    <h2>Requests</h2>${ui.flash ? `<p class="card" role="status">${esc(ui.flash)}</p>` : ''}<div class="card">${(Object.keys(P.ASKS) as P.Ask[]).map(a => `<button class="ghost" data-ask="${a}"${s.career.asked?.[a] === s.career.year || s.stage === 'offseason' ? ' disabled' : ''}>${P.ASKS[a].label}</button><p><small>${P.ASKS[a].does}</small></p>`).join('')}</div>
    <h2>Money</h2><div class="card">Cash: <b class="${e.cash < 0 ? 'warn' : ''}">${M.money(e.cash)}</b><br>Salaries: <b>${M.money(M.payroll(s))}</b> of ${M.money(e.salaryBudget)} budget${T.pledged(s, '').salary ? `<br>Offered in open talks: ${M.money(T.pledged(s, '').salary)}` : ''}${isNBA(s) ? `<br>Salary cap: ${M.money(salaryCap(s))}<br>Luxury tax from: ${M.money(taxLine(s))}${luxuryTax(s) ? `<br><b class="warn">Tax due: ${M.money(luxuryTax(s))}</b>` : ''}<br>Mid-level exception: ${midLevelLeft(s) ? M.money(midLevel(s)) : 'used'}` : ''}</div>`;
}

function business(s: Season) {
  const b = B.business(s), f = B.forecast(s), seats = B.seats(s);
  const option = (on: boolean, attr: string, label: string, off = false) => `<button class="${on ? '' : 'ghost'}" ${attr} aria-pressed="${on}"${off ? ' disabled' : ''}>${label}</button>`;
  return (ui.flash ? `<p class="card" role="status">${esc(ui.flash)}</p>` : '')
    + `<h2>Crowd</h2><div class="card">Supporters: <b>${B.supporters(s)}</b><br>Arena: <b>${seats.toLocaleString('en-GB')}</b> seats<br>Season tickets: <b>${Math.round(seats * b.holders).toLocaleString('en-GB')}</b>${b.came ? `<br>Last home crowd: <b>${b.came.toLocaleString('en-GB')}</b>` : ''}<br>Expected next time: about <b>${(Math.round(seats * B.fill(s) / 100) * 100).toLocaleString('en-GB')}</b><p><small>A fuller arena gives your players more of a home advantage.</small></p></div>`
    + `<h2>Ticket price</h2><div class="card">${B.PRICES.map((p, i) => option(b.price === i, `data-price="${i}"`, p)).join('')}</div>`
    + `<h2>Sponsor</h2><div class="card">${(Object.keys(B.SPONSORS) as B.Sponsor[]).map(k => option(b.sponsor === k, `data-sponsor="${k}"`, B.SPONSORS[k].label, !B.canSign(s) && b.sponsor !== k) + `<p><small>${B.SPONSORS[k].does}.</small></p>`).join('')}${B.canSign(s) ? '' : '<p><small>Signed until the summer.</small></p>'}</div>`
    + (f.left ? `<h2>Forecast</h2><div class="card">${f.left} round${f.left === 1 ? '' : 's'} left<br>Coming in each round: <b>${M.money(f.income)}</b><br>Going out each round: <b>${M.money(f.costs)}</b><br>Cash at the end: <b class="${f.end < 0 ? 'warn' : ''}">${f.end < 0 ? '−' : ''}${M.money(Math.abs(f.end))}</b></div>` : '')
    + `<h2>Bank</h2><div class="card">${b.loan ? `Still to repay: <b>${M.money(b.loan)}</b>, ${M.money(b.payment!)} a round.` : `<button class="ghost" data-loan="1">Borrow ${M.money(B.loanSize(s))}</button><p><small>Paid back over twenty rounds with a tenth on top.</small></p>`}</div>`;
}
