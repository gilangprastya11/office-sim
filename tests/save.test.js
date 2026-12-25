// Save format v3: new state exists on a new game, and v2/v1 saves migrate into it.
import assert from 'node:assert/strict';
import * as sim from '../src/sim.js';
import { CLIENTS } from '../src/data.js';

let seed = 7;
sim.setRandom(() => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff));
const PREFS = ['rush', 'balanced', 'polish'];

// (a) a new game carries v3 state
const s = sim.newGame();
assert.equal(s.v, 3, 'new game is v3');
assert.equal(Object.keys(s.clients).length, CLIENTS.length, 'one record per client');
for (const name of CLIENTS) {
  const c = s.clients[name];
  assert.ok(PREFS.includes(c.pref), `${name} has a preference`);
  assert.equal(c.loyalty, 0); assert.equal(c.jobs, 0); assert.equal(c.known, false);
}
assert.ok(s.trend && s.trend.hot && s.trend.cold && s.trend.hot !== s.trend.cold, 'trend has distinct hot and cold');
assert.equal(s.streak, 0);

// (b) a v2-shaped save migrates, old contracts become balanced with no bugs
const v2 = JSON.parse(sim.serialize(s));
v2.v = 2; delete v2.clients; delete v2.trend; delete v2.streak;
v2.active = [{ id: 999, tier: 1, name: 'Website', client: 'Bloom Bakery', req: { ENG: 30 }, prog: { ENG: 5, MKT: 0 }, pay: 2000, days: 3, daysLeft: 2, expires: 0 }];
const m = sim.deserialize(JSON.stringify(v2));
assert.ok(m, 'v2 loads');
assert.equal(m.v, 3);
assert.equal(Object.keys(m.clients).length, CLIENTS.length);
assert.ok(m.trend.hot !== m.trend.cold);
assert.equal(m.streak, 0);
const c = m.active[0];
assert.equal(c.focus, 'balanced'); assert.equal(c.bugs, 0); assert.equal(c.quality, 0); assert.deepEqual(c.contrib, {});

// (c) a v1 save still loads
const v1 = JSON.parse(sim.serialize(s));
v1.v = 1; delete v1.clients; delete v1.trend; delete v1.streak; delete v1.policies;
const o = sim.deserialize(JSON.stringify(v1));
assert.ok(o && o.v === 3, 'v1 migrates to v3');

console.log('save OK');
