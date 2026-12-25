// Stage 4a: the rival company, board meetings, office events.
import assert from 'node:assert/strict';
import * as sim from '../src/sim.js';
import { inRect, ROOMS } from '../src/map.js';

let seed = 4242;
sim.setRandom(() => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff));
const events = [];
sim.on((t, d) => events.push([t, d]));
const tickTo = (s, m) => { let g = 0; while (s.phase === 'day' && s.minute < m && g++ < 400000) sim.tick(s, 1 / 60); };
const endOfDay = (s) => { let g = 0; while (s.phase === 'day' && g++ < 400000) sim.tick(s, 1 / 60); };
const days = (s, n) => { for (let i = 0; i < n; i++) { s.cash = Math.max(s.cash, 50000); endOfDay(s); if (s.decision) sim.decide(s, 1); sim.nextDay(s); } };

// ---- Crane & Partners shows up on day 4, grows, and takes contested jobs you leave
{
  const s = sim.newGame();
  assert.ok(s.rival && !s.rival.appeared, 'rival exists but has not appeared');
  days(s, 2);
  assert.ok(!s.rival.appeared, 'not before day 4');
  days(s, 2);
  assert.ok(s.rival.appeared, 'appears on day 4');
  assert.ok(events.some(([t]) => t === 'rival'), 'emits rival');
  const r0 = s.rival.rep;
  s.offers.push({ ...sim.genOffer(s), contested: true, expires: 5 });
  const contested = s.offers[s.offers.length - 1];
  endOfDay(s);
  assert.ok(!s.offers.includes(contested), 'contested job gone at day end');
  assert.ok(s.rival.won >= 1, 'Crane took it');
  assert.ok(s.rival.rep > r0, 'rival rep grows');
  sim.nextDay(s);
  let anyContested = false;
  for (let i = 0; i < 40; i++) if (sim.genOffer(s).contested) anyContested = true;
  assert.ok(anyContested, 'some offers are contested once Crane is around');
  const back = sim.deserialize(sim.serialize(s));
  assert.equal(back.rival.rep, s.rival.rep, 'rival saved');
}

// ---- board meeting event at every quarter end
{
  const s = sim.newGame();
  events.length = 0;
  days(s, 5);
  const b = events.find(([t]) => t === 'board');
  assert.ok(b, 'board meets at quarter end');
  assert.equal(b[1].n, 1);
  assert.equal(typeof b[1].ok, 'boolean');
}

// ---- fire drill: everyone heads to the lobby, then back to work
{
  const s = sim.newGame();
  tickTo(s, 640);
  assert.ok(sim.startEvent(s, 'drill'), 'drill starts');
  tickTo(s, 670);
  const out = s.workers.filter((w) => w.mode === 'drill');
  assert.ok(out.length >= 2, 'people wait outside');
  assert.ok(out.every((w) => inRect(Math.floor(w.x / 16), Math.floor(w.y / 16), ROOMS.lobby) || inRect(Math.floor(w.x / 16), Math.floor(w.y / 16), { x0: 9, y0: 5, x1: 18, y1: 7 })), 'they gather in the lobby');
  tickTo(s, 760);
  assert.ok(s.workers.every((w) => w.mode !== 'drill'), 'drill ends');
}

// ---- power cut: no output until fixed or it times out
{
  const s = sim.newGame();
  tickTo(s, 620);
  s.active.push({ id: 999, tier: 1, name: 'Test', client: 'Bloom Bakery', req: { ENG: 1000 }, prog: { ENG: 0, MKT: 0 }, pay: 100, days: 3, daysLeft: 3, expires: 0, focus: 'balanced', quality: 0, bugs: 0, contrib: {}, done: 0, baseWork: 1000 });
  assert.ok(sim.startEvent(s, 'outage'), 'outage starts');
  assert.ok(s.breakdowns.some((b) => b.kind === 'power'), 'the breaker trips');
  const before = s.active[0].prog.ENG;
  tickTo(s, 640);
  assert.equal(s.active[0].prog.ENG, before, 'no work while the power is out');
  tickTo(s, 700);
  assert.ok(!s.breakdowns.some((b) => b.kind === 'power'), 'power comes back by itself');
  tickTo(s, 720);
  assert.ok(s.active[0].prog.ENG > before, 'work resumes');
}

// ---- press visit: a reporter walks the floor and writes it up
{
  const s = sim.newGame();
  tickTo(s, 620);
  const rep0 = s.rep;
  assert.ok(sim.startEvent(s, 'press'), 'reporter arrives');
  assert.ok(s.reporter && s.reporter.npc, 'reporter npc');
  for (const w of s.workers) w.slackCheck = 9999; // nobody slacks
  for (const w of s.workers) w.slack = 0;
  tickTo(s, 820);
  assert.ok(!s.reporter || s.reporter.state === 'done', 'reporter leaves');
  assert.ok(s.rep > rep0, 'a good article');
}

// ---- holiday party: the whole office cheers up and the kitchen fills at 15:00
{
  const s = sim.newGame();
  tickTo(s, 620);
  for (const w of s.workers) w.morale = 50;
  assert.ok(sim.startEvent(s, 'holiday'));
  assert.ok(s.workers.every((w) => w.morale >= 58), 'everyone +8 morale');
  tickTo(s, 915);
  assert.ok(s.workers.some((w) => w.mode === 'party' || (w.next && w.next.mode === 'party')), 'party in the kitchen');
  console.log('holiday OK');
}
// ---- events roll on their own from day 4, at most one a day
{
  const s = sim.newGame();
  let seenKinds = new Set();
  for (let d = 0; d < 30; d++) { if (s.event) seenKinds.add(s.event.kind); days(s, 1); }
  assert.ok(seenKinds.size >= 2, `several kinds of events (${[...seenKinds]})`);
}
console.log('stage4 OK');
// ---- every story scene, including rival and board, runs to the end without errors
{
  const { SCENES, createScene, introStage } = await import('../src/cutscene.js');
  for (const id of ['rival', 'board', 'fraudCaught', 'secondFloor', 'finale', 'sale', 'newOffice']) {
    for (const data of id === 'board' ? [{ n: 2, ok: true, earned: 20000, target: 18000 }, { n: 3, ok: false, earned: 9000, target: 24000 }] : [null]) {
      const st = sim.newGame();
      const run = createScene(SCENES[id].script(st, data || undefined), st);
      let g = 0; while (!run.done && g++ < 20000) { run.update(1 / 30); if (run.balloon) run.advance(); }
      assert.ok(run.done, `${id} finishes`);
      assert.equal(st.workers.length, sim.newGame().workers.length, `${id} adds no staff`);
    }
  }
  console.log('scenes OK');
}
