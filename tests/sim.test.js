// Headless smoke test: a simple bot plays a month of in-game days and every system gets exercised.
import assert from 'node:assert/strict';
import * as sim from '../src/sim.js';
import { SIM_HZ, WORK_START, EXPAND_COST } from '../src/config.js';
import { DEPTS, TECH, MISSIONS } from '../src/data.js';
import { isSolid } from '../src/map.js';

let seed = Number(process.env.SEED || 12345);
sim.setRandom(() => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff));

const events = {};
sim.on((t) => { events[t] = (events[t] || 0) + 1; });

const DAYS = Number(process.env.DAYS || 30);
const s = sim.newGame();
assert.equal(s.workers.length, 3);
const dt = 1 / SIM_HZ;
const tile = (v) => Math.floor(v / 16);

let sawDesk = false, sawSlack = false, sawTrain = false, maxActive = 0;
const still = new Map(); // id -> ticks spent walking without moving
for (let day = 1; day <= DAYS; day++) {
  let guard = 0;
  while (s.phase === 'day') {
    if (s.decision) sim.decide(s, guard % 2);
    if (guard % 30 === 0) {
      if (s.offers.length && s.active.length < sim.activeCap(s)) {
        const o = s.offers[0], cl = s.clients[o.client];
        const focus = cl && cl.known ? cl.pref : ['balanced', 'polish', 'rush'][guard % 3];
        assert.ok(sim.acceptOffer(s, o.id, focus), 'accept with a focus');
      }
      const reserve = 6000 + sim.payrollOf(s) * 4;
      for (const d of Object.keys(s.candidates)) {
        const c = s.candidates[d][0];
        if (c && s.cash > c.fee + reserve && sim.staffCount(s, d) < s.depts[d].desks) sim.hire(s, d, c.id);
        else if (c && s.depts[d].desks < 6 && s.cash > reserve + 4000) sim.buyDesk(s, d);
      }
      for (const d of ['MKT', 'HR', 'FAC', 'FIN', 'RND', 'SUP']) if (!s.depts[d].unlocked && s.cash > DEPTS[d].unlock + reserve) sim.unlockDept(s, d);
      if (!s.expanded && s.depts.FIN.unlocked && s.cash > EXPAND_COST + reserve) sim.expandWing(s);
      for (const w of s.workers) if (w.promoReady) sim.promote(s, w.id);
      for (const t of TECH) sim.research(s, t.id);
      if (s.day === 3 && !s.policies.lunch) sim.togglePolicy(s, 'lunch');
      if (s.expanded && s.minute > 620 && s.minute < 700 && s.cash > 15000) {
        const w = s.workers.find((x) => sim.canTrain(s, x) === 'ok');
        if (w && sim.train(s, w.id)) sawTrain = true;
      }
    }
    if (guard % 3000 === 0 && s.ceo.mode === 'idle') sim.ceoWalk(s, 2 + (guard / 3000 % 20), 7);
    if (s.minute > WORK_START + 30 && s.workers.some((w) => w.mode === 'desk')) sawDesk = true;
    if (s.workers.some((w) => w.slack > 0)) sawSlack = true;
    maxActive = Math.max(maxActive, s.active.length);
    sim.tick(s, dt);
    // invariants
    assert.ok(Number.isFinite(s.cash) && Number.isFinite(s.rep), 'cash and rep are numbers');
    for (const w of s.workers) {
      if (w.mode === 'walk') {
        const k = still.get(w.id) || { x: w.x, y: w.y, n: 0 };
        if (Math.abs(k.x - w.x) + Math.abs(k.y - w.y) < 0.01) k.n++; else { k.n = 0; k.x = w.x; k.y = w.y; }
        still.set(w.id, k);
        assert.ok(k.n < SIM_HZ * 5, `${w.name} is stuck walking at ${tile(w.x)},${tile(w.y)}`);
      } else still.delete(w.id);
      if (w.mode === 'desk' || w.mode === 'train') assert.ok(!isSolid(tile(w.x), tile(w.y)) || w.mode === 'desk', 'trainee on a free tile');
      for (const k of ['morale', 'stress', 'energy', 'xp']) assert.ok(Number.isFinite(w[k]), `${k} is a number`);
    }
    if (++guard > SIM_HZ * 60 * 20) throw new Error('day never ended');
  }
  const sum = s.lastSummary;
  console.log(`day ${sum.day}: rev ${sum.revenue} ret ${sum.retainer} fin ${Math.round(sum.finance)} pay ${Math.round(sum.payroll)} net ${Math.round(sum.net)} cash ${Math.round(s.cash)} rep ${s.rep.toFixed(1)} staff ${s.workers.length} shipped ${sum.shipped} morale ${sum.morale} tix ${sum.tickets} csat ${sum.csat} burn ${sum.burnouts} quit ${sum.quits.length} RP ${Math.floor(s.research.points)} mission ${s.mission}`);
  if (s.phase === 'over') { console.log('bankrupt'); break; }
  // everyone who came in went home
  for (const w of s.workers) if (w.mode !== "away" && !(w.mode === "walk" && w.next && w.next.mode === "gone")) { console.log("NOT HOME", w.name, w.dept, w.mode, w.next, tile(w.x), tile(w.y), w.path.length, w.hiredDay, s.lastSummary.day); throw new Error("not home"); }
  sim.nextDay(s);
}

// save/load round trip
const json = sim.serialize(s);
const s2 = sim.deserialize(json);
assert.ok(s2, 'deserialize works');
assert.equal(s2.workers.length, s.workers.length);
assert.equal(s2.expanded, s.expanded);

// a v1 save still loads
const v1 = JSON.parse(json);
v1.v = 1; v1.mission = 6; delete v1.policies; delete v1.research; delete v1.support; delete v1.accounts; delete v1.expanded; delete v1.depts.RND; delete v1.depts.SUP;
for (const w of v1.workers) { delete w.xp; delete w.stress; }
const s3 = sim.deserialize(JSON.stringify(v1));
assert.ok(s3 && s3.v === 3, 'v1 save migrates');
assert.equal(MISSIONS[s3.mission].title, 'Word of mouth', 'v1 mission index maps by title');
assert.ok(s3.workers.every((w) => w.stress === 10));

// every dilemma can be built and resolved both ways
for (const id of ['rush', 'raise', 'poach', 'teamlunch', 'press', 'charity', 'flu', 'bug', 'audit', 'hackathon']) {
  for (const choice of [0, 1]) {
    const t = sim.deserialize(json);
    t.minute = 700;
    for (const w of t.workers) w.mode = 'desk';
    if (!sim.forceDecision(t, id)) continue;
    assert.ok(sim.decide(t, choice));
    for (let i = 0; i < SIM_HZ * 30; i++) sim.tick(t, dt);
    assert.ok(Number.isFinite(t.cash));
  }
}

assert.ok(sawDesk, 'workers reach their desks');
assert.ok(sawSlack, 'somebody slacks off');
assert.ok(s.counters.shipped > 0, 'contracts get shipped');
assert.ok(s.counters.promoted > 0, 'someone got promoted');
assert.ok(maxActive > 0);
assert.ok((events.review || 0) >= Math.floor(DAYS / 3), `about one review every 3 days (got ${events.review})`);
assert.equal(events.review, s.counters.shipped, 'every shipped job gets a review');
assert.ok(Number.isFinite(s.streak));
console.log('events', events);
console.log('expanded', s.expanded, 'trained', sawTrain, 'tech', Object.keys(s.research.owned), 'missions reached', s.mission, MISSIONS[s.mission].title);
console.log('counters', s.counters);
console.log('OK');
