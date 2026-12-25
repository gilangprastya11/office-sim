// Cutscenes: scripted scenes played with the game's own characters. DOM-free runner.
import assert from 'node:assert/strict';
import * as sim from '../src/sim.js';
import { createScene, introStage, SCENES } from '../src/cutscene.js';
import { findPath } from '../src/path.js';
import { rebuildSolids } from '../src/map.js';

let seed = 7;
sim.setRandom(() => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff));
const run = (sc, secs, clicks = true) => { for (let i = 0; i < secs * 60 && !sc.done; i++) { sc.update(1 / 60); if (clicks && sc.balloon && sc.balloon.full) sc.advance(); } };

// steps run in order; say waits for a click
{
  const st = introStage();
  const sc = createScene([
    { cast: 'a', look: { skin: '#fff', hair: '#000', style: 'short', shirt: '#f00', pants: '#00f' }, at: [14, 4] },
    { say: 'a', text: 'Hello there.' },
    { caption: 'Later.' }, { wait: 2 },
  ], st);
  run(sc, 3, false);
  assert.ok(sc.balloon, 'balloon shows');
  assert.equal(st.sceneActors.length, 1, 'actor is drawn as a person');
  assert.ok(!st.workers.some((w) => w.actor), 'actors never count as staff');
  assert.equal(sc.caption, null, 'caption waits for the balloon');
  sc.advance(); if (sc.balloon) sc.advance();
  run(sc, 1, false);
  assert.equal(sc.caption, 'Later.');
  run(sc, 2, false);
  assert.ok(sc.done);
  assert.equal(sc.caption, null, 'ending clears the caption');
  assert.ok(!st.sceneActors, 'ending removes actors');
}

// walk reaches the tile; skip ends the scene at once
{
  const st = introStage();
  const sc = createScene([{ cast: 'a', look: {}, at: [14, 3] }, { walk: 'a', to: [20, 7] }, { wait: 30 }], st);
  run(sc, 20);
  const a = st.sceneActors[0];
  assert.equal(Math.floor(a.x / 16), 20); assert.equal(Math.floor(a.y / 16), 7);
  assert.ok(!sc.done, 'still waiting');
  sc.skip();
  assert.ok(sc.done, 'skip ends it');
}

// parallel groups finish when every branch has
{
  const st = introStage();
  const sc = createScene([{ cast: 'a', look: {}, at: [14, 3] }, { cast: 'b', look: {}, at: [12, 3] },
    { all: [{ walk: 'a', to: [14, 7] }, { walk: 'b', to: [10, 7] }] }], st);
  run(sc, 10);
  assert.ok(sc.done);
}

// every scripted scene ends by itself (clicks advance), and its walks are reachable
for (const [id, def] of Object.entries(SCENES)) {
  const live = sim.newGame();
  for (const d of ['MKT', 'HR', 'FIN', 'FAC']) live.depts[d].unlocked = true;
  live.expanded = true; rebuildSolids(live);
  const st = def.live ? live : introStage();
  const sc = createScene(def.script(st), st);
  for (const step of def.script(st).flatMap((x) => x.all || [x])) {
    if (step.walk) assert.ok(findPath(14, 6, step.to[0], step.to[1]), `${id}: ${step.to} reachable`);
  }
  run(sc, 120);
  assert.ok(sc.done, `${id} finishes`);
  if (def.live) assert.ok(!live.sceneActors && !live.workers.some((w) => w.actor), `${id} leaves no actors behind`);
  assert.ok(live.workers.every((w) => w.mode !== 'away' || w.outSick || w.fired || live.minute < 540), `${id} brings stashed workers back`);
  assert.ok(live.workers.every((w) => !w.bubble && w.mode !== 'party'), `${id} restores poses and bubbles`);
}

// seen flags persist in the save
{
  const s = sim.newGame();
  assert.deepEqual(s.seen, {});
  s.seen.intro = true;
  const back = sim.deserialize(sim.serialize(s));
  assert.equal(back.seen.intro, true);
  const old = JSON.parse(sim.serialize(s)); delete old.seen;
  assert.deepEqual(sim.deserialize(JSON.stringify(old)).seen, {}, 'old saves get an empty list');
}
console.log('cutscene OK');
