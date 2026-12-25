// Stage 5: sell the company, Legacy perks, the finale choice.
import assert from 'node:assert/strict';
import * as sim from '../src/sim.js';
import { LEGACY_PERKS } from '../src/data.js';

let seed = 99;
sim.setRandom(() => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff));

// ---- company value and selling
{
  const s = sim.newGame();
  const v0 = sim.companyValue(s);
  assert.ok(v0 > 0 && v0 < sim.SELL_AT, `a new company is worth little (${v0})`);
  assert.ok(!sim.canSell(s));
  assert.equal(sim.sellCompany(s), null, 'cannot sell yet');
  s.cash = 200000;
  assert.ok(sim.companyValue(s) >= 200000);
  assert.ok(sim.canSell(s));
  const r = sim.sellCompany(s);
  assert.ok(r && r.value >= 200000);
  assert.equal(r.points, sim.legacyFromValue(r.value));
  assert.equal(sim.legacyFromValue(150000), 15);
  assert.ok(s.flags.sold, 'run marked as sold');
}

// ---- perks shape a new company
{
  assert.ok(LEGACY_PERKS.length >= 6);
  for (const p of LEGACY_PERKS) assert.ok(p.id && p.name && p.desc && p.cost > 0);
  const plain = sim.newGame();
  const s = sim.newGame({ perks: LEGACY_PERKS.map((p) => p.id) });
  assert.equal(s.rep, plain.rep + 10, '+10 starting rep');
  assert.ok(s.depts.MKT.unlocked, 'Marketing from day 1');
  assert.ok(s.workers.some((w) => w.dept === 'MKT' && w.head), 'with its head');
  assert.ok(s.upgrades.canteen, 'canteen from day 1');
  assert.ok(Object.values(s.clients).some((c) => c.loyalty >= 3 && c.known), 'a loyal client');
  for (const d of Object.keys(s.candidates)) for (const c of s.candidates[d]) assert.equal(c.fee, Math.round(c.salary * 1.5), 'cheaper hires');
  assert.deepEqual([...s.perks].sort(), LEGACY_PERKS.map((p) => p.id).sort());
  const back = sim.deserialize(sim.serialize(s));
  assert.deepEqual(back.perks, s.perks, 'perks saved');
  // unknown perks are ignored
  assert.doesNotThrow(() => sim.newGame({ perks: ['nope'] }));
}

// ---- the finale: hire Gordon or turn him in
{
  const s = sim.newGame();
  sim.winStory(s);
  assert.ok(s.flags.won);
  assert.equal(s.decision && s.decision.id, 'gordon');
  const n = s.workers.length;
  sim.decide(s, 0);
  const g = s.workers.find((w) => w.name === 'Gordon Vale');
  assert.ok(g, 'Gordon hired');
  assert.equal(s.workers.length, n + 1);
  assert.equal(g.dept, 'SALES', 'Sales when Finance is locked');
  assert.equal(g.skill, 4); assert.equal(g.trait, 'reformed'); assert.ok(!g.head);
  assert.ok(s.depts.SALES.desks >= s.workers.filter((w) => w.dept === 'SALES').length, 'a desk for him');
}
{
  const s = sim.newGame();
  s.cash = 50000; sim.unlockDept(s, 'FIN');
  sim.winStory(s);
  const rep = s.rep, cash = s.cash;
  sim.decide(s, 1);
  assert.equal(s.rep, rep + 10); assert.equal(s.cash, cash + 25000);
  assert.ok(!s.workers.some((w) => w.name === 'Gordon Vale'));
}
{
  const s = sim.newGame();
  s.cash = 50000; sim.unlockDept(s, 'FIN');
  sim.winStory(s); sim.decide(s, 0);
  assert.equal(s.workers.find((w) => w.name === 'Gordon Vale').dept, 'FIN');
}
console.log('stage5 OK');
