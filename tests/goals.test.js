// Daily goals: three each morning, they pay out when met, impossible ones just stay unmet.
import assert from 'node:assert/strict';
import * as sim from '../src/sim.js';
import { DAILY_GOALS } from '../src/data.js';

let seed = 21;
sim.setRandom(() => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff));
const events = [];
sim.on((t, d) => events.push([t, d]));

const s = sim.newGame();
assert.equal(s.goals.length, 3, 'three goals on day one');
s.minute = 2000; sim.tick(s, 1 / 60); sim.nextDay(s);
assert.equal(s.goals.length, 3, 'three goals each morning');
assert.equal(new Set(s.goals.map((g) => g.id)).size, 3, 'goals are distinct');
for (const g of s.goals) {
  const def = DAILY_GOALS.find((d) => d.id === g.id);
  assert.ok(def, `${g.id} is a known goal`);
  assert.equal(typeof def.text(s, g.n), 'string');
}

// a met goal pays its reward during the day
const catchDef = DAILY_GOALS.find((d) => d.id === 'catch');
s.goals = [{ id: 'catch', n: 1, done: false }, { id: 'fix', n: 1, done: false }, { id: 'noburn', n: 1, done: false }];
s.minute = 520;
s.today.caught = 1;
const cash0 = s.cash;
sim.tick(s, 1 / 60);
assert.equal(s.goals[0].done, true, 'catch goal done');
assert.equal(Math.round(s.cash - cash0), catchDef.reward.cash, 'reward paid');
assert.ok(events.some(([t, d]) => t === 'goal' && d.id === 'catch'));
const cash1 = s.cash;
sim.tick(s, 1 / 60);
assert.equal(s.cash, cash1, 'reward paid once');

// a goal that never had a chance stays unmet with no penalty; end-of-day goals are judged at day end
s.minute = 2000; sim.tick(s, 1 / 60);
const sum = s.lastSummary;
assert.equal(sum.goals.length, 3);
assert.equal(sum.goals.find((g) => g.id === 'fix').done, false, 'fix stays unmet');
assert.equal(sum.goals.find((g) => g.id === 'noburn').done, true, 'no burnouts judged at day end');
assert.equal(sum.perfect, false);

// all three met is a perfect day with a bonus
const t = sim.newGame();
t.minute = 2000; sim.tick(t, 1 / 60); sim.nextDay(t);
t.goals = [{ id: 'catch', n: 1, done: false }, { id: 'hire', n: 1, done: false }, { id: 'noburn', n: 1, done: false }];
t.minute = 520; t.today.caught = 1; t.today.hired = 1;
sim.tick(t, 1 / 60);
const before = t.cash;
t.minute = 2000; sim.tick(t, 1 / 60);
assert.equal(t.lastSummary.perfect, true, 'perfect day');
assert.ok(t.lastSummary.perfectBonus > 0);
assert.ok(events.some(([e]) => e === 'perfectDay'));
assert.ok(Number.isFinite(before));

console.log('goals OK');
