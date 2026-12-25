// Stage 4b: the second floor, team pods and elevator rides.
import assert from 'node:assert/strict';
import * as sim from '../src/sim.js';
import { findPath } from '../src/path.js';
import { isSolid, deskSlots, POD_RECTS, FLOOR2_ELEVATOR, FOOD_SEATS, rebuildSolids } from '../src/map.js';
import { FLOOR_ROWS, ROWS } from '../src/config.js';

let seed = 777;
sim.setRandom(() => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff));
const floorOf = (w) => (Math.floor(w.y / 16) >= FLOOR_ROWS ? 1 : 0);
const tickTo = (s, m) => { let g = 0; while (s.phase === 'day' && s.minute < m && g++ < 400000) sim.tick(s, 1 / 60); };
const endOfDay = (s) => { let g = 0; while (s.phase === 'day' && g++ < 400000) sim.tick(s, 1 / 60); };

assert.equal(ROWS, 36); assert.equal(FLOOR_ROWS, 18);

// ---- locked at first; needs the East Wing and $60k
{
  const s = sim.newGame();
  assert.ok(!s.floor2);
  assert.ok(isSolid(FLOOR2_ELEVATOR.x, FLOOR2_ELEVATOR.y), '2F is closed off before you buy it');
  s.cash = 100000;
  assert.ok(!sim.buyFloor2(s), 'needs the East Wing first');
  sim.expandWing(s); s.cash = 59000;
  assert.ok(!sim.buyFloor2(s), 'needs $60k');
  s.cash = 100000;
  assert.ok(sim.buyFloor2(s));
  assert.equal(s.cash, 40000);
  assert.ok(!isSolid(FLOOR2_ELEVATOR.x, FLOOR2_ELEVATOR.y), '2F open');
  assert.equal(findPath(14, 4, FLOOR2_ELEVATOR.x, FLOOR2_ELEVATOR.y + 2), null, 'floors are not joined by walkable tiles');
  // every pod seat and food court seat is reachable from the 2F elevator
  for (const [i] of POD_RECTS.entries()) assert.ok(POD_RECTS[i].desks.length === 6);
  for (const p of FOOD_SEATS) assert.ok(findPath(FLOOR2_ELEVATOR.x, FLOOR2_ELEVATOR.y, p.x, p.y), `food seat ${p.x},${p.y} reachable`);
}

// ---- pods: one per team, four at most, the team must have its 6 desks first
{
  const s = sim.newGame();
  s.cash = 500000; sim.expandWing(s); sim.buyFloor2(s);
  assert.ok(!sim.buyPod(s, 'ENG'), 'ENG has only 3 desks');
  while (sim.buyDesk(s, 'ENG')) {}
  assert.equal(s.depts.ENG.desks, 6, 'cap is 6 without a pod');
  const before = s.cash;
  assert.ok(sim.buyPod(s, 'ENG'));
  assert.equal(before - s.cash, 8000);
  assert.equal(s.depts.ENG.desks, 9, 'a pod comes with 3 desks');
  assert.ok(!sim.buyPod(s, 'ENG'), 'one pod per team');
  while (sim.buyDesk(s, 'ENG')) {}
  assert.equal(s.depts.ENG.desks, 12, 'cap is 12 with a pod');
  const slots = deskSlots('ENG');
  assert.equal(slots.length, 12);
  for (let i = 6; i < 12; i++) assert.ok(slots[i].dy >= FLOOR_ROWS, `slot ${i} is upstairs`);
  for (const d of ['SALES', 'MKT', 'HR']) { if (!s.depts[d].unlocked) sim.unlockDept(s, d); while (sim.buyDesk(s, d)) {} assert.ok(sim.buyPod(s, d), `pod for ${d}`); }
  sim.unlockDept(s, 'FIN'); while (sim.buyDesk(s, 'FIN')) {}
  assert.ok(!sim.buyPod(s, 'FIN'), 'four pods at most');
  // pods survive a save
  const back = sim.deserialize(sim.serialize(s));
  assert.deepEqual(back.pods, s.pods);
  assert.ok(back.floor2);
}

// ---- pod workers ride up in the morning, work upstairs and ride down at night
{
  const s = sim.newGame();
  s.cash = 500000; sim.expandWing(s); sim.buyFloor2(s);
  while (sim.buyDesk(s, 'ENG')) {} sim.buyPod(s, 'ENG');
  for (const c of [...(s.candidates.ENG || [])]) sim.hire(s, 'ENG', c.id);
  for (let k = 0; k < 6 && s.workers.filter((w) => w.dept === 'ENG').length < 8; k++) { sim.__rollCandidates(s); for (const c of [...s.candidates.ENG]) sim.hire(s, 'ENG', c.id); }
  const up = s.workers.find((w) => w.dept === 'ENG' && w.slot >= 6);
  assert.ok(up, 'someone sits in the pod');
  endOfDay(s); sim.nextDay(s);
  tickTo(s, 620);
  assert.equal(up.mode, 'desk', `pod worker reached the desk (mode ${up.mode})`);
  assert.equal(floorOf(up), 1, 'and it is upstairs');
  const head = s.workers.find((w) => w.dept === 'ENG' && w.head);
  assert.equal(floorOf(head), 0, 'the head stays on 1F');
  endOfDay(s);
  assert.equal(up.mode, 'away', 'went home');
}

// ---- the CEO can ride up and back
{
  const s = sim.newGame();
  s.cash = 500000; sim.expandWing(s); sim.buyFloor2(s);
  tickTo(s, 560);
  assert.ok(sim.ceoWalk(s, FLOOR2_ELEVATOR.x + 2, FLOOR2_ELEVATOR.y + 4));
  tickTo(s, 620);
  assert.equal(floorOf(s.ceo), 1, 'CEO upstairs');
  assert.equal(s.ceo.mode, 'idle');
  assert.ok(sim.ceoWalk(s, 4, 4));
  tickTo(s, 680);
  assert.equal(floorOf(s.ceo), 0, 'CEO back down');
}
console.log('floor2 OK');
// ---- upstairs staff eat in the food court
{
  const s = sim.newGame();
  s.cash = 500000; sim.expandWing(s); sim.buyFloor2(s); sim.buyUpgrade(s, 'canteen');
  while (sim.buyDesk(s, 'ENG')) {} sim.buyPod(s, 'ENG');
  for (let k = 0; k < 6 && s.workers.filter((w) => w.dept === 'ENG').length < 9; k++) { sim.__rollCandidates(s); for (const c of [...s.candidates.ENG]) sim.hire(s, 'ENG', c.id); }
  endOfDay(s); sim.nextDay(s);
  const up = s.workers.filter((w) => w.slot >= 6);
  let ate = false;
  for (let g = 0; g < 400000 && s.minute < 900; g++) { sim.tick(s, 1 / 60); if (up.some((w) => w.mode === 'eat' && w.seatIdx >= 100 && floorOf(w) === 1)) { ate = true; break; } }
  assert.ok(ate, 'someone eats upstairs');
  console.log('food court OK');
}
