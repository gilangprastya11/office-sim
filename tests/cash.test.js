// Low-cash warnings: the player hears about bankruptcy before it happens.
import assert from 'node:assert/strict';
import * as sim from '../src/sim.js';
import { cashRisk, dailyCosts, summaryHTML } from '../src/ui.js';
import { SIM_HZ, BANKRUPT_AT } from '../src/config.js';

let seed = 5;
sim.setRandom(() => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff));

// ---- cashRisk grades cash against tonight's bills
{
  const s = sim.newGame();
  const costs = dailyCosts(s);
  s.cash = costs + 1000;
  assert.equal(cashRisk(s), 'ok', 'enough to cover closing costs');
  s.cash = costs - 1;
  assert.equal(cashRisk(s), 'low', 'cannot cover closing costs from the bank alone');
  s.cash = BANKRUPT_AT + costs - 1;
  assert.equal(cashRisk(s), 'danger', 'a day with no income would end the company');
}

// ---- the end-of-day summary warns when the bank is in the red
{
  const s = sim.newGame();
  let guard = 0;
  while (s.phase === 'day' && guard++ < 100000) sim.tick(s, 1 / SIM_HZ);
  assert.equal(s.phase, 'summary');
  const sum = { ...s.lastSummary, cash: 5000 };
  assert.ok(!/folds/.test(summaryHTML(sum)), 'no warning with money in the bank');
  const red = summaryHTML({ ...sum, cash: -1200 });
  assert.ok(/folds/.test(red), 'warns about folding when cash is negative');
  assert.ok(red.includes(sim.money(BANKRUPT_AT)), 'names the bankruptcy line');
}

console.log('cash warnings OK');
