// Stage 3: lunch and the canteen, fraud cases, the seating chart.
import assert from 'node:assert/strict';
import * as sim from '../src/sim.js';
import { CANTEEN_SEATS } from '../src/map.js';

let seed = 99;
sim.setRandom(() => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff));
const events = [];
sim.on((t, d) => events.push([t, d]));
const runUntil = (s, minute) => { let guard = 0; while (s.phase === 'day' && s.minute < minute && guard++ < 400000) sim.tick(s, 1 / 60); };
const endOfDay = (s) => { let guard = 0; while (s.phase === 'day' && guard++ < 400000) sim.tick(s, 1 / 60); };

// ---- lunch with a canteen: people queue, sit in the kitchen and come back refreshed
{
  const s = sim.newGame();
  s.cash = 50000;
  assert.ok(sim.buyUpgrade(s, 'canteen'), 'canteen can be bought');
  assert.ok(!sim.buyUpgrade(s, 'canteen'), 'only once');
  runUntil(s, 700);
  for (const w of s.workers) w.energy = 40;
  let sat = new Set(), seen = new Set();
  let guard = 0;
  while (s.minute < 880 && guard++ < 200000) {
    sim.tick(s, 1 / 60);
    for (const w of s.workers) {
      if (w.mode === 'eat') { sat.add(w.id); assert.ok(CANTEEN_SEATS.some((p) => Math.floor(w.x / 16) === p.x && Math.floor(w.y / 16) === p.y), 'eats at a canteen seat'); }
      if (w.carry === 'tray') seen.add(w.id);
    }
  }
  assert.ok(sat.size >= 2, `people ate in the canteen (${sat.size})`);
  assert.ok(seen.size >= 2, 'they carried trays');
  for (const w of s.workers) assert.ok(w.ateToday, `${w.name} had lunch`);
  const ate = s.workers.filter((w) => w.mode === 'desk');
  assert.ok(ate.length >= 1 && ate.every((w) => w.energy > 70), 'lunch refills energy');
}

// ---- lunch without a canteen happens at the desk, with no output while eating
{
  const s = sim.newGame();
  runUntil(s, 700);
  let atDesk = 0, guard = 0;
  while (s.minute < 830 && guard++ < 200000) { sim.tick(s, 1 / 60); atDesk = Math.max(atDesk, s.workers.filter((w) => w.mode === 'desk' && w.eatDesk > 0).length); }
  assert.ok(atDesk >= 1, 'someone ate at their desk');
  assert.ok(s.workers.every((w) => w.mode !== 'eat'), 'nobody uses a canteen that does not exist');
}

// ---- fraud: money goes missing, grows, and an audit finds the culprit
{
  const s = sim.newGame();
  s.cash = 100000;
  const thief = s.workers.find((w) => !w.head);
  sim.__startFraud(s, thief.id, 100);
  endOfDay(s);
  const sum1 = s.lastSummary;
  assert.equal(sum1.fraudLoss, 100, 'first day loss');
  assert.ok(sum1.net <= sum1.revenue - 100, 'the loss counts against net');
  sim.nextDay(s);
  endOfDay(s);
  assert.equal(s.lastSummary.fraudLoss, 125, 'grows 25% a day');
  sim.nextDay(s);
  assert.ok(!sim.runAudit(s), 'audit needs Finance');
  s.depts.FIN.unlocked = true;
  assert.ok(sim.runAudit(s), 'audit with Finance');
  assert.ok(!sim.runAudit(s), 'one audit a day');
  assert.ok(s.lastSummary === null || true);
  endOfDay(s);
  assert.ok(s.workers.find((w) => w.id === thief.id).suspect, 'audit marks the culprit');
  assert.ok(s.lastSummary.booksOff, 'Finance flags the books');
  sim.nextDay(s);
  assert.ok(sim.confront(s, thief.id), 'confront the suspect');
  assert.equal(s.decision.id, 'fraud');
  const before = s.cash;
  const stolen = s.fraud.total;
  sim.decide(s, 0); // fire and press charges
  const gone = s.workers.find((w) => w.id === thief.id);
  assert.ok(!gone || gone.fired, 'fired');
  assert.equal(Math.round(s.cash - before), Math.round(stolen * 0.8), 'recovers 80%');
  assert.equal(s.fraud, null, 'case closed');
  assert.equal(s.counters.fraudSolved, 1);
  assert.ok(events.some(([t]) => t === 'fraudSolved'), 'emits fraudSolved');
}

// ---- catching the ledger on screen opens the case; second chance repays over time
{
  const s = sim.newGame();
  const thief = s.workers.find((w) => !w.head);
  sim.__startFraud(s, thief.id, 200);
  runUntil(s, 640);
  const w = s.workers.find((x) => x.id === thief.id);
  if (w.mode !== 'desk') { w.mode = 'desk'; }
  w.slack = 20; w.slackType = 'ledger';
  const seat = sim.seatPx(w);
  s.ceo.x = seat.x; s.ceo.y = seat.y + 10;
  sim.tick(s, 1 / 60);
  assert.equal(s.decision && s.decision.id, 'fraud', 'caught red-handed opens the case');
  s.fraud.total = 1000;
  const sal = w.salary;
  sim.decide(s, 2); // second chance
  assert.ok(!w.fired, 'kept on');
  assert.ok(w.salary < sal, 'salary cut');
  assert.equal(w.debt, 1000, 'owes it back');
  endOfDay(s);
  assert.ok(w.debt < 1000, 'repays at day end');
}

// ---- a whistleblower names a fraud left alone for 6 days
{
  const s = sim.newGame();
  s.cash = 500000;
  const thief = s.workers.find((w) => !w.head);
  sim.__startFraud(s, thief.id, 50);
  for (let d = 0; d < 6; d++) { endOfDay(s); sim.nextDay(s); }
  assert.equal(s.decision && s.decision.id, 'fraud', 'whistleblower');
  assert.ok(s.decision.text.includes(thief.name), 'names them');
}

// ---- fraud starts on its own from day 6, never before
{
  const s = sim.newGame();
  s.cash = 1e7;
  for (const w of s.workers) if (!w.head) { w.trait = 'shady'; w.morale = 10; }
  let firstDay = 0;
  for (let d = 1; d < 40 && !firstDay; d++) { if (s.fraud) firstDay = s.day; endOfDay(s); sim.nextDay(s); }
  assert.ok(firstDay >= 6, `fraud began on day ${firstDay}`);
}

// ---- seating chart: neighbours drift into friends, friends work faster, seats swap
{
  const s = sim.newGame();
  s.cash = 1e6;
  s.depts.ENG.desks = 6;
  const a = s.workers.find((w) => w.dept === 'ENG' && !w.head);
  const head = s.workers.find((w) => w.dept === 'ENG' && w.head);
  a.trait = 'cheerful'; head.trait = 'cheerful';
  const ns = sim.neighbors(s, a);
  assert.ok(ns.includes(head), 'the head sits next to them');
  for (let d = 0; d < 12; d++) { endOfDay(s); sim.nextDay(s); }
  assert.ok((a.rel[head.id] || 0) >= 40, `became friends (${a.rel[head.id]})`);
  assert.equal(a.rel[head.id], head.rel[a.id], 'relationships are mutual');
  assert.ok(sim.socialMult(s, a) > 1, 'friends work faster');
  const slotA = a.slot, slotH = head.slot;
  assert.ok(sim.swapSeats(s, a.id, head.id), 'swap');
  assert.equal(a.slot, slotH); assert.equal(head.slot, slotA);
  const other = s.workers.find((w) => w.dept === 'SALES');
  assert.ok(!sim.swapSeats(s, a.id, other.id), 'only within a team');
  const back = sim.deserialize(sim.serialize(s));
  assert.equal(back.workers.find((w) => w.id === a.id).rel[head.id], a.rel[head.id], 'saved');
}

// ---- rivals: a slacker next to a workaholic
{
  const s = sim.newGame();
  const a = s.workers.find((w) => w.dept === 'ENG' && !w.head);
  const head = s.workers.find((w) => w.dept === 'ENG' && w.head);
  a.trait = 'slacker'; head.trait = 'workaholic';
  for (let d = 0; d < 12; d++) { s.cash = 1e6; endOfDay(s); sim.nextDay(s); }
  assert.ok((a.rel[head.id] || 0) <= -40, `became rivals (${a.rel[head.id]})`);
  assert.ok(sim.socialMult(s, a) < 1, 'rivals work slower');
}

// ---- old saves gain the new fields
{
  const s = sim.newGame();
  const old = JSON.parse(sim.serialize(s));
  delete old.fraud; delete old.upgrades.canteen; for (const w of old.workers) delete w.rel;
  const back = sim.deserialize(JSON.stringify(old));
  assert.equal(back.fraud, null); assert.equal(back.upgrades.canteen, false);
  assert.ok(back.workers.every((w) => w.rel && typeof w.rel === 'object'));
}
console.log('stage3 OK');
