// Review score, job focus and the review event.
import assert from 'node:assert/strict';
import * as sim from '../src/sim.js';
import { reviewScore } from '../src/review.js';

let seed = 11;
sim.setRandom(() => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff));

// a perfect job scores 10 and pays x1.4
const best = reviewScore({ avgSkill: 5, focus: 'polish', pref: 'polish', daysEarly: 2, hot: true, bugs: 0, streak: 2 });
assert.equal(best.score, 10);
assert.equal(best.payMult, 1.4);
assert.ok(best.factors.some((f) => f.label === 'Focus matched the client' && f.value === 1.5));

// a rushed, buggy job for a polish client: 3 + 1.6 - 0.5 - 1.8 = 2.3 -> 2
const bad = reviewScore({ avgSkill: 2, focus: 'rush', pref: 'polish', daysEarly: 0, hot: false, bugs: 3, streak: 0 });
assert.equal(bad.score, 2);
assert.equal(bad.payMult, 0.7);
const labels = bad.factors.map((f) => f.label);
assert.ok(labels.includes('Focus clashed with the client'));
assert.ok(labels.includes('Bugs'));
assert.ok(!labels.includes('Early delivery'), 'zero factors are left out');

// score never leaves 1..10 and never NaN
const floor = reviewScore({ avgSkill: 0, focus: 'rush', pref: 'polish', daysEarly: 0, hot: false, bugs: 40, streak: 0 });
assert.equal(floor.score, 1);
const odd = reviewScore({ avgSkill: NaN, focus: 'balanced', pref: 'rush', daysEarly: -1, hot: false, bugs: 0, streak: 0 });
assert.ok(Number.isInteger(odd.score) && odd.score >= 1 && odd.score <= 10);

// accepting with a focus
const s = sim.newGame();
s.offers = [sim.genOffer(s), sim.genOffer(s)];
const o = s.offers[0];
const orig = o.req.ENG;
assert.equal(sim.acceptOffer(s, o.id, 'bogus'), false, 'unknown focus refused');
assert.equal(s.active.length, 0);
assert.equal(sim.acceptOffer(s, o.id, 'polish'), true);
assert.equal(s.active[0].req.ENG, Math.round(orig * 1.3));
assert.equal(s.active[0].focus, 'polish');
assert.equal(s.active[0].bugs, 0);
while (s.active.length < sim.activeCap(s)) s.active.push({ ...s.active[0], id: s.nextId++ });
assert.equal(sim.acceptOffer(s, s.offers[0].id, 'rush'), false, 'full cap refused');

// a Marketing-only job still produces a finite review
const t = sim.newGame();
const reviews = [];
sim.on((type, d) => { if (type === 'review') reviews.push(d); });
t.active = [{ id: 500, tier: 1, name: 'Website', client: 'Bloom Bakery', req: { MKT: 5 }, prog: { ENG: 0, MKT: 0 }, pay: 1000, days: 3, daysLeft: 3, expires: 0, focus: 'balanced', quality: 0, bugs: 0, contrib: {} }];
const w = t.workers[0];
const cash0 = t.cash;
sim.__addPoints(t, 'MKT', 5, w);
assert.equal(reviews.length, 1, 'one review emitted');
const r = reviews[0];
assert.ok(Number.isFinite(r.score) && r.score >= 1 && r.score <= 10);
assert.equal(r.pay, Math.round(1000 * r.payMult));
assert.equal(t.cash - cash0, r.pay, 'pay follows the score');
assert.equal(t.clients['Bloom Bakery'].jobs, 1);

// a missed deadline hurts the client and breaks the streak
const u = sim.newGame();
u.streak = 3;
u.active = [{ id: 501, tier: 1, name: 'Website', client: 'Orbit Air', req: { ENG: 999 }, prog: { ENG: 0, MKT: 0 }, pay: 1000, days: 1, daysLeft: 1, expires: 0, focus: 'balanced', quality: 0, bugs: 0, contrib: {} }];
u.clients['Orbit Air'].loyalty = 3;
u.minute = 2000;
for (let i = 0; i < 3; i++) sim.tick(u, 1 / 60);
assert.equal(u.phase, 'summary');
assert.equal(u.clients['Orbit Air'].loyalty, 1);
assert.equal(u.streak, 0);

// the score is the rounded sum of the factors the card shows
for (let i = 0; i < 500; i++) {
  const r = reviewScore({ avgSkill: (i % 51) / 10, focus: ['rush', 'balanced', 'polish'][i % 3], pref: ['polish', 'rush', 'balanced'][i % 7 % 3], daysEarly: i % 4, hot: i % 5 === 0, bugs: (i % 9) / 2, streak: i % 4 });
  const shown = 3 + r.factors.reduce((a, f) => a + f.value, 0);
  assert.equal(r.score, Math.max(1, Math.min(10, Math.round(shown))), 'card adds up');
}

// bugs are whole numbers by the time the client sees them (0.4 bugs = no penalty)
const b = sim.newGame();
const got = [];
sim.on((type, d) => { if (type === 'review') got.push(d); });
b.active = [{ id: 600, tier: 1, name: 'Website', client: 'Maple Clinic', req: { ENG: 2 }, prog: { ENG: 0, MKT: 0 }, pay: 1000, days: 3, daysLeft: 1, expires: 0, focus: 'balanced', quality: 0, bugs: 0.4, contrib: {}, baseWork: 1000 }];
sim.__addPoints(b, 'ENG', 2, null);
assert.ok(!got.at(-1).factors.some((f) => f.label === 'Bugs'), 'rounded bugs');

// a score of 4 or less costs reputation
const lo = sim.newGame();
lo.rep = 30;
const repBefore = lo.rep;
lo.active = [{ id: 601, tier: 2, name: 'Website', client: 'Orbit Air', req: { ENG: 2 }, prog: { ENG: 0, MKT: 0 }, pay: 1000, days: 3, daysLeft: 1, expires: 0, focus: 'rush', quality: 0, bugs: 3, contrib: {} }];
lo.clients['Orbit Air'].pref = 'polish';
sim.__addPoints(lo, 'ENG', 2, null);
const lr = got.at(-1);
assert.ok(lr.score <= 4, `low score (${lr.score})`);
assert.ok(lo.rep < repBefore, 'bad review costs rep');

// the rush dilemma job really is a rush: less work
const rd = sim.newGame();
rd.minute = 700;
assert.ok(sim.forceDecision(rd, 'rush'));
const eng = rd.decision.ctx.eng;
sim.decide(rd, 0);
assert.equal(rd.active.at(-1).req.ENG, Math.round(eng * 0.75));

console.log('review OK');
