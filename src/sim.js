// Game simulation. No DOM access here, so it can be tested in Node.
import {
  TILE, MIN_PER_SEC, SIM_HZ, DAY_START, WORK_START, WORK_END, MEETING_AT, MEETING_END,
  PARTY_AT, PARTY_END, WALK_SPEED, CEO_SPEED, CATCH_RADIUS, BANKRUPT_AT, EXPAND_COST, TRAIN_MIN,
  FLOOR_ROWS, FLOOR2_COST, FLOOR2_RENT, POD_COST,
} from './config.js';
import {
  DEPTS, DEPT_KEYS, PALETTE, HAIR_STYLES, FIRST_NAMES, LAST_INITIALS, STAFF_TRAITS,
  LEGACY_PERKS, GORDON_LOOK,
  PROJECTS, CLIENTS, UPGRADES, MISSIONS, CEO_LOOK, VISITOR_LOOK, POLICIES, TECH, FOCUS, FOCUS_KEYS, TREND_WEEK_DAYS, REVIEW_QUOTES, DAILY_GOALS,
} from './data.js';
import {
  ZONES, deskSlots, ROOMS, ELEVATOR, ELEVATOR_TILE, BREAK_SPOTS, PARTY_SPOTS, MEETING_SPOTS,
  CEO_OFFICE_SPOT, VISITOR_SPOT, TRAIN_SPOTS, SERVER_FIX, COFFEE, CANTEEN_SEATS, SERVE_SPOT, DRILL_SPOTS, BREAKER, PRESS_ROUTE, FLOOR2_ELEVATOR, ELEVATOR2, FOOD_SEATS, FOOD_SERVE, zoneProps, rebuildSolids, isSolid, inRect, tileCenter,
} from './map.js';
import { findPath, toWaypoints, nearestWalkable } from './path.js';
import { reviewScore } from './review.js';

// ---------- helpers ----------
let rng = Math.random;
export function setRandom(fn) { rng = fn; }
const rand = (a, b) => a + rng() * (b - a);
const randi = (a, b) => Math.floor(rand(a, b + 1));
const pick = (arr) => arr[Math.floor(rng() * arr.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const tileOf = (px) => Math.floor(px / TILE);

const listeners = [];
export function on(fn) { listeners.push(fn); }
function emit(type, data) { for (const fn of listeners) fn(type, data); }

export function fmtTime(min) {
  const h = Math.floor(min / 60) % 24, m = Math.floor(min % 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}
export const money = (n) => (n < 0 ? '-$' : '$') + Math.abs(Math.round(n)).toLocaleString('en-US');

// ---------- creation ----------
function randomLook() {
  return {
    skin: pick(PALETTE.SKIN), hair: pick(PALETTE.HAIR), style: pick(HAIR_STYLES),
    shirt: pick(PALETTE.SHIRT), pants: pick(PALETTE.PANTS), glasses: rng() < 0.2,
    tie: rng() < 0.12 ? pick(['#c8443a', '#3f6fa8', '#2a2230']) : null,
  };
}

function runtime(w) {
  Object.assign(w, {
    x: ELEVATOR.x, y: ELEVATOR.y, px: ELEVATOR.x, py: ELEVATOR.y,
    path: [], v: 0, dir: 'down', flip: false, dist: 0,
    mode: 'away', next: null, t: 0, slack: 0, slackType: 'solitaire', slackCheck: rand(10, 40),
    flash: 0, bubble: null, arriveAt: 0, leaveAt: 0, carry: null, typePhase: rng() * 10, fixTarget: null,
    sentHome: false, outSick: false, trainSpot: null, spotIdx: null, rusty: 0,
    lunchAt: 99999, ateToday: false, eatDesk: 0, seatIdx: null,
  });
  return w;
}

function makeWorker(s, dept, head = false, cand = null) {
  const d = DEPTS[dept];
  const skill = head ? 4 : cand ? cand.skill : 2;
  const w = {
    id: s.nextId++, dept, head,
    name: head ? d.head.name : cand ? cand.name : genName(),
    title: head ? d.head.title : d.titles[clamp(skill - 1, 0, 4)],
    skill, salary: head ? 420 : cand ? cand.salary : 180,
    trait: head ? 'head' : cand ? cand.trait : 'none',
    look: head ? { ...d.head.look } : cand ? cand.look : randomLook(),
    morale: 72, energy: 100, slot: -1, praisedDay: 0, fired: false,
    xp: 0, stress: 10, promoReady: false, promoWait: 0, lowDays: 0, sickDays: 0, hiredDay: s.day || 1,
    rel: {}, suspect: false, debt: 0,
  };
  runtime(w);
  w.lunchAt = 715 + rand(0, 45); // new hires get a lunch slot on their first day too
  return w;
}

function genName() { return `${pick(FIRST_NAMES)} ${LAST_INITIALS[Math.floor(rng() * LAST_INITIALS.length)]}.`; }

export function newGame(opts = {}) {
  const perks = (opts.perks || []).filter((id) => LEGACY_PERKS.some((p) => p.id === id));
  const s = {
    v: 3, day: 1, minute: DAY_START, speed: 1, paused: false, phase: 'day',
    cash: 12000, rep: 5,
    depts: Object.fromEntries(DEPT_KEYS.map((k) => [k, { unlocked: k === 'ENG' || k === 'SALES', desks: k === 'ENG' || k === 'SALES' ? 3 : 0 }])),
    pools: { SALES: 6, FAC: 0 }, offers: [], active: [], candidates: {}, nextId: 1,
    workers: [], upgrades: { plants: false, espresso: false, pcs: false, lounge: false, canteen: false },
    mission: 0, missionDone: false, flags: { visitedEng: false, won: false, over: false, sold: false },
    counters: blankCounters(),
    expanded: false, floor2: false, pods: {}, policies: blankPolicies(), research: { points: 0, owned: {} },
    support: { tickets: 0, prog: 0, csat: 80 }, accounts: [], history: [], decision: null, decisionAt: 0,
    quarter: { n: 1, earned: 0, target: 12000, startDay: 1 },
    today: blankDay(), lastSummary: null,
    breakdowns: [], birthday: null, visitor: null, meeting: false, party: false,
    ceo: null,
    clients: blankClients(), trend: null, streak: 0, seen: {},
    fraud: null, fraudRelapse: null, auditDay: 0,
    rival: { rep: 6, appeared: false, won: 0 }, event: null, reporter: null,
  };
  rollTrend(s);
  s.dog = makeDog();
  s.ceo = runtime({ id: 0, name: 'You', title: 'CEO', look: CEO_LOOK, ceo: true });
  const c = tileCenter(CEO_OFFICE_SPOT.x, CEO_OFFICE_SPOT.y);
  Object.assign(s.ceo, { x: c.x, y: c.y, px: c.x, py: c.y, mode: 'idle', dir: 'down' });
  hireInto(s, makeWorker(s, 'ENG', true));
  hireInto(s, makeWorker(s, 'ENG', false, { skill: 2, salary: 200, trait: 'none', name: genName(), look: randomLook() }));
  hireInto(s, makeWorker(s, 'SALES', true));
  s.perks = perks;
  if (perks.includes('rep10')) s.rep += 10;
  if (perks.includes('canteen')) s.upgrades.canteen = true;
  if (perks.includes('startMkt')) { s.depts.MKT = { unlocked: true, desks: 3 }; hireInto(s, makeWorker(s, 'MKT', true)); }
  if (perks.includes('loyal')) { const c = s.clients[CLIENTS[0]]; c.loyalty = 3; c.known = true; c.jobs = 3; }
  rebuildSolids(s);
  startDay(s, true);
  return s;
}

function blankClients() {
  return Object.fromEntries(CLIENTS.map((n) => [n, { pref: pick(FOCUS_KEYS), loyalty: 0, jobs: 0, best: 0, known: false, seenFocus: 0 }]));
}
// One project type is hot and one is cold each week.
function rollTrend(s) {
  const week = Math.floor((s.day - 1) / TREND_WEEK_DAYS);
  if (s.trend && s.trend.week === week) return;
  const hot = pick(PROJECTS);
  let cold = pick(PROJECTS);
  while (cold === hot) cold = pick(PROJECTS);
  s.trend = { hot, cold, week };
  if (week > 0) emit('trend', s.trend);
}
// Fields every contract carries for quality and reviews.
function jobFields(c) {
  if (!FOCUS[c.focus]) c.focus = 'balanced';
  if (!Number.isFinite(c.quality)) c.quality = 0;
  if (!Number.isFinite(c.bugs)) c.bugs = 0;
  if (!c.contrib || typeof c.contrib !== 'object') c.contrib = {};
  return c;
}

function blankDay() {
  return { revenue: 0, finance: 0, payroll: 0, rent: 0, shipped: 0, caught: 0, hired: 0, fixed: 0, best: 0, bonus: 0, failed: 0, investor: 0, retainer: 0, lunch: 0, resolved: 0, quits: [], burnouts: 0, promoReady: 0, fraudLoss: 0, repaid: 0 };
}
function blankCounters() {
  return { caught: 0, shipped: 0, hired: 0, fixed: 0, investors: 0, tier3: 0, tier4: 0, accepted: 0, promoted: 0, trained: 0, quits: 0, burnouts: 0, decisions: 0, fraudSolved: 0 };
}
function blankPolicies() { return Object.fromEntries(POLICIES.map((p) => [p.id, false])); }
const pol = (s, id) => !!s.policies[id];
const tech = (s, id) => !!s.research.owned[id];
export const xpNeed = (w) => 10 + w.skill * 10;
export const activeCap = (s) => (tech(s, 'agile') ? 4 : 3);
export const trainCost = (w) => 300 + w.skill * 150;

function hireInto(s, w) {
  const used = new Set(s.workers.filter((o) => o.dept === w.dept && !o.fired).map((o) => o.slot));
  const cap = s.depts[w.dept].desks;
  for (let i = 0; i < cap; i++) if (!used.has(i)) { w.slot = i; break; }
  if (w.slot < 0) return false;
  s.workers.push(w);
  return true;
}

export function staffCount(s, dept) { return s.workers.filter((w) => w.dept === dept && !w.fired).length; }
export function deskCost(s, dept) { return 500 + 150 * s.depts[dept].desks; }
function seatOf(w) { const sl = deskSlots(w.dept)[w.slot]; return { tx: sl.sx, ty: sl.sy }; }

// ---------- save / load ----------
const RUNTIME_KEYS = ['x', 'y', 'px', 'py', 'path', 'v', 'dir', 'flip', 'dist', 'mode', 'next', 't', 'slack', 'slackType',
  'slackCheck', 'flash', 'bubble', 'arriveAt', 'leaveAt', 'carry', 'typePhase', 'fixTarget', 'sentHome', 'outSick', 'trainSpot', 'spotIdx', 'rusty',
  'lunchAt', 'ateToday', 'eatDesk', 'seatIdx', 'ride'];
export function serialize(s) {
  const strip = (w) => { const o = { ...w }; for (const k of RUNTIME_KEYS) delete o[k]; return o; };
  return JSON.stringify({
    ...s, sceneActors: undefined, workers: s.workers.filter((w) => !w.fired).map(strip), ceo: strip(s.ceo),
    breakdowns: [], visitor: null, meeting: false, party: false, speed: 1, paused: false, decision: null, dog: null, event: null, reporter: null,
  });
}

// Fill in anything an older save is missing, so v1 companies keep playing.
function normalize(s) {
  const oldMission = s.v === 1 ? (MISSIONS_V1[s.mission] || null) : null;
  for (const k of DEPT_KEYS) if (!s.depts[k]) s.depts[k] = { unlocked: false, desks: 0 };
  s.counters = { ...blankCounters(), ...(s.counters || {}) };
  s.policies = { ...blankPolicies(), ...(s.policies || {}) };
  s.research = s.research || { points: 0, owned: {} };
  s.support = s.support || { tickets: 0, prog: 0, csat: 80 };
  s.accounts = s.accounts || [];
  s.seen = s.seen || {};
  s.upgrades = { plants: false, espresso: false, pcs: false, lounge: false, canteen: false, ...(s.upgrades || {}) };
  s.rival = s.rival || { rep: 6, appeared: false, won: 0 };
  s.event = null; s.reporter = null;
  s.fraud = s.fraud || null; s.fraudRelapse = s.fraudRelapse || null; s.auditDay = s.auditDay || 0;
  for (const w of s.workers) { w.rel = w.rel || {}; w.suspect = !!w.suspect; w.debt = w.debt || 0; }
  s.history = s.history || [];
  s.expanded = !!s.expanded;
  s.floor2 = !!s.floor2; s.pods = s.pods || {}; s.perks = s.perks || [];
  s.upgrades = { plants: false, espresso: false, pcs: false, lounge: false, ...(s.upgrades || {}) };
  s.today = { ...blankDay(), ...(s.today || {}) };
  for (const w of s.workers) {
    for (const [k, v] of Object.entries({ xp: 0, stress: 10, promoReady: false, promoWait: 0, lowDays: 0, sickDays: 0, hiredDay: 1 })) if (w[k] == null) w[k] = v;
  }
  if (oldMission) { const i = MISSIONS.findIndex((m) => m.title === oldMission); s.mission = i >= 0 ? i : 0; }
  s.mission = clamp(s.mission | 0, 0, MISSIONS.length - 1);
  const fresh = blankClients();
  s.clients = s.clients || {};
  for (const n of CLIENTS) s.clients[n] = { ...fresh[n], ...(s.clients[n] || {}) };
  if (!s.trend || !s.trend.hot) { s.trend = null; rollTrend(s); }
  s.streak = Number.isFinite(s.streak) ? s.streak : 0;
  s.active = (s.active || []).map(jobFields);
  s.v = 3;
  return s;
}
const MISSIONS_V1 = ['Take a walk', 'Land a client', 'Ship it', 'Grow the team', 'Caught in the act', 'Make some noise', 'Word of mouth',
  'People first', 'Keep the lights on', 'Follow the money', 'Shake hands', 'Big league', 'Full house', 'Unicorn'];
export function deserialize(json) {
  const s = JSON.parse(json);
  if (!s || ![1, 2, 3].includes(s.v)) return null;
  normalize(s);
  s.workers.forEach(runtime);
  runtime(s.ceo);
  s.dog = makeDog();
  const c = tileCenter(CEO_OFFICE_SPOT.x, CEO_OFFICE_SPOT.y);
  Object.assign(s.ceo, { x: c.x, y: c.y, px: c.x, py: c.y, mode: 'idle' });
  rebuildSolids(s);
  s.phase = 'day';
  startDay(s, false);
  return s;
}

// ---------- day cycle ----------
function startDay(s, first) {
  s.minute = DAY_START;
  s.phase = 'day';
  s.today = blankDay();
  s.breakdowns = [];
  s.meeting = false; s.party = false;
  s.decision = null;
  s.decisionAt = !first && s.day >= 2 && rng() < 0.55 ? randi(600, 950) : 0;
  for (const w of s.workers) {
    runtime(w);
    w.arriveAt = DAY_START + (w.head ? rand(0, 25) : rand(8, 55)) + (pol(s, 'flex') ? rand(15, 45) : 0);
    w.leaveAt = WORK_END + rand(0, 25);
    w.energy = 100;
    if (w.sickDays > 0) { w.sickDays--; w.outSick = true; w.arriveAt = 99999; }
    // lunch in two waves by team
    w.lunchAt = LUNCH_AT + (DEPT_KEYS.indexOf(w.dept) % 2) * 35 + rand(0, 12);
    if (s.fraud && s.fraud.id === w.id) w.leaveAt += rand(30, 50); // stays late with the books
  }
  rollTrend(s);
  rollCandidates(s);
  while (s.offers.length < 2) s.offers.push(genOffer(s));
  // Day events
  s.birthday = null; s.visitor = null;
  const people = s.workers.filter((w) => !w.fired);
  if (!first && s.day >= 2 && rng() < 0.3 && people.length >= 3) s.birthday = { id: pick(people).id, done: false };
  if (!first && s.day >= 3 && rng() < 0.3) s.visitor = { at: randi(600, 840), state: 'pending' };
  rollGoals(s);
  fraudMorning(s);
  // the rival turns up on day 4
  if (s.day >= 4 && !s.rival.appeared) { s.rival.appeared = true; emit('rival', s.rival); }
  // at most one office event a day, from day 4
  s.event = null; s.reporter = null;
  if (!first && s.day >= 4 && rng() < 0.3) s.event = { kind: pick(['drill', 'outage', 'press', 'holiday']), at: randi(600, 880), started: false };
}

// ---------- daily goals ----------
function rollGoals(s) {
  const opts = DAILY_GOALS.filter((g) => g.can(s));
  const out = [];
  while (out.length < 3 && opts.length) {
    const g = opts.splice(Math.floor(rng() * opts.length), 1)[0];
    out.push({ id: g.id, n: g.n(s, rng), done: false });
  }
  s.goals = out;
}
function payGoal(s, def, g) {
  g.done = true;
  if (def.reward.cash) { s.cash += def.reward.cash; s.today.bonus += def.reward.cash; }
  if (def.reward.rep) bumpRep(s, def.reward.rep);
  emit('goal', { id: g.id, text: def.text(s, g.n), reward: def.reward });
}
function checkGoals(s, atEnd) {
  for (const g of s.goals || []) {
    if (g.done) continue;
    const def = DAILY_GOALS.find((d) => d.id === g.id);
    if (!def || (def.at === 'end') !== atEnd) continue;
    if (def.progress(s) >= g.n) payGoal(s, def, g);
  }
}

function endDay(s) {
  const staffNow = s.workers.filter((w) => !w.fired);
  const payroll = payrollOf(s);
  const desks = DEPT_KEYS.reduce((a, k) => a + s.depts[k].desks, 0);
  const rent = 350 + desks * 35 + (s.expanded ? 400 : 0) + (s.floor2 ? FLOOR2_RENT : 0);
  const lunch = pol(s, 'lunch') ? staffNow.length * 20 : 0;
  s.cash -= payroll + rent + lunch;
  s.today.payroll = payroll; s.today.rent = rent; s.today.lunch = lunch;
  const booksOff = fraudEvening(s);
  driftRelationships(s);
  // retainers and client satisfaction
  if (s.accounts.length) {
    const open = Math.floor(s.support.tickets);
    const target = clamp(100 - open * 7, 0, 100);
    const k = target < s.support.csat ? (hasHead(s, 'SUP') ? 0.25 : 0.5) : 0.5;
    s.support.csat = clamp(s.support.csat + (target - s.support.csat) * k, 0, 100);
    const fee = s.accounts.reduce((a, c) => a + c.tier * 160, 0) * (s.support.csat / 100) * (tech(s, 'billing') ? 1.25 : 1);
    s.cash += fee; s.today.retainer = Math.round(fee);
    if (s.support.csat < 40) { s.rep = Math.max(0, s.rep - 2); emit('toast', { text: 'Clients are unhappy with support. -2 rep', kind: 'bad' }); }
    for (const c of s.accounts) c.days--;
    s.accounts = s.accounts.filter((c) => c.days > 0);
  }
  // people: stress recovery, promotions waiting, resignations
  for (const w of staffNow) {
    w.stress = clamp(w.stress - (pol(s, 'flex') ? 50 : 35), 0, 100);
    if (w.promoReady) { w.promoWait++; if (w.promoWait >= 3) w.morale = clamp(w.morale - 8, 0, 100); s.today.promoReady++; }
    if (w.head) continue;
    w.lowDays = w.morale < 22 ? w.lowDays + 1 : 0;
    if (w.lowDays >= 2) {
      w.fired = true;
      s.today.quits.push(w.name); s.counters.quits++;
      emit('toast', { text: `${w.name} quit. Their morale had been low for days.`, kind: 'bad' });
    }
  }
  // contracts
  for (const c of [...s.active]) {
    c.daysLeft--;
    if (c.daysLeft <= 0) {
      s.active.splice(s.active.indexOf(c), 1);
      s.rep = Math.max(0, s.rep - c.tier * 3);
      s.today.failed++;
      s.streak = 0;
      const cl = s.clients[c.client];
      if (cl) cl.loyalty = Math.max(0, cl.loyalty - 2);
      for (const w of staffNow) {
        if (w.dept === 'ENG' || w.dept === 'MKT') w.morale = clamp(w.morale - 6, 0, 100);
        if (w.dept === 'ENG') w.stress = clamp(w.stress + 10, 0, 100);
      }
      emit('toast', { text: `Missed the deadline on ${c.name}. -${c.tier * 3} rep, ${c.client} is unhappy`, kind: 'bad' });
    }
  }
  for (const o of [...s.offers]) {
    if (o.contested && s.rival.appeared) { // Crane & Partners snaps up the jobs you leave on the table
      s.offers.splice(s.offers.indexOf(o), 1);
      s.rival.won++; s.rival.rep = Math.min(100, s.rival.rep + o.tier);
      emit('toast', { text: `Crane & Partners took the ${o.name} job for ${o.client}.`, kind: 'bad' });
      continue;
    }
    o.expires--; if (o.expires <= 0) s.offers.splice(s.offers.indexOf(o), 1);
  }
  if (s.rival.appeared) s.rival.rep = Math.min(100, s.rival.rep + 0.5 + 0.08 * Math.min(s.day, 60) + rng() * 0.6);
  // quarter
  let quarter = null;
  if (s.day % 5 === 0) {
    const ok = s.quarter.earned >= s.quarter.target;
    quarter = { n: s.quarter.n, earned: s.quarter.earned, target: s.quarter.target, ok };
    if (ok) { bumpRep(s, 5); s.cash += Math.round(s.quarter.target * 0.1); } else s.rep = Math.max(0, s.rep - 5);
    emit('board', quarter);
    s.quarter = { n: s.quarter.n + 1, earned: 0, target: Math.round(12000 * Math.pow(s.quarter.n + 1, 1.35) / 500) * 500, startDay: s.day + 1 };
  }
  // daily goals
  checkGoals(s, true);
  const goals = (s.goals || []).map((g) => { const d = DAILY_GOALS.find((x) => x.id === g.id); return { id: g.id, text: d ? d.text(s, g.n) : g.id, done: g.done }; });
  const perfect = goals.length === 3 && goals.every((g) => g.done);
  let perfectBonus = 0;
  if (perfect) { perfectBonus = Math.min(6000, 1000 + 200 * s.day); s.cash += perfectBonus; s.today.bonus += perfectBonus; s.counters.perfect = (s.counters.perfect || 0) + 1; emit('perfectDay', perfectBonus); }
  const people = s.workers.filter((w) => !w.fired);
  const net = s.today.revenue + s.today.bonus + s.today.finance + s.today.investor + s.today.retainer + s.today.repaid - payroll - rent - lunch - s.today.fraudLoss;
  s.history.push({ day: s.day, cash: Math.round(s.cash), net: Math.round(net) });
  if (s.history.length > 30) s.history.shift();
  s.lastSummary = {
    day: s.day, ...s.today, net, tickets: Math.floor(s.support.tickets), csat: Math.round(s.support.csat), accounts: s.accounts.length,
    morale: people.length ? Math.round(people.reduce((a, w) => a + w.morale, 0) / people.length) : 0,
    cash: s.cash, quarter, goals, perfect, perfectBonus, streak: s.streak, booksOff,
  };
  s.workers = s.workers.filter((w) => !w.fired);
  s.phase = 'summary';
  s.decision = null;
  if (s.cash < BANKRUPT_AT) { s.flags.over = true; s.phase = 'over'; }
  emit('dayEnd', s.lastSummary);
}

export function nextDay(s) {
  s.day++;
  startDay(s, false);
  emit('dayStart', s.day);
}

// ---------- movement ----------
// Which floor a tile row is on (0 = ground, 1 = second floor).
export const floorOfRow = (ty) => (ty >= FLOOR_ROWS ? 1 : 0);
const elevatorOn = (f) => (f ? FLOOR2_ELEVATOR : ELEVATOR_TILE);
// Walk anywhere; a target on the other floor means walking to the elevator, riding, then going on.
function walkTo(s, w, tx, ty, next) {
  const here = floorOfRow(tileOf(w.y));
  w.ride = null;
  if (floorOfRow(ty) !== here) {
    const e = elevatorOn(here);
    if (next && next.mode === 'gone') return walkOn(s, w, e.x, e.y, next); // leave from this floor's elevator
    w.ride = { tx, ty, next };
    if (tileOf(w.x) === e.x && tileOf(w.y) === e.y) { w.path = []; w.mode = 'ride'; w.t = RIDE_MIN; return true; }
    return walkOn(s, w, e.x, e.y, { mode: 'ride', t: RIDE_MIN });
  }
  return walkOn(s, w, tx, ty, next);
}
const RIDE_MIN = 8; // game minutes in the elevator (~2 s at 1x)
function tickRide(s, w, dtMin) {
  w.t -= dtMin;
  if (w.t > 0) return;
  const r = w.ride; w.ride = null;
  const up = floorOfRow(tileOf(w.y)) === 0;
  const p = up ? ELEVATOR2 : ELEVATOR;
  w.x = w.px = p.x; w.y = w.py = p.y; w.dir = 'down';
  if (!r || !walkTo(s, w, r.tx, r.ty, r.next)) { w.mode = 'idle'; if (r && r.next && r.next.mode === 'desk') { w.mode = 'walk'; w.path = []; w.next = r.next; } }
}
function walkOn(s, w, tx, ty, next) {
  const from = { x: tileOf(w.x), y: tileOf(w.y) };
  let start = from;
  if (isSolid(start.x, start.y)) start = nearestWalkable(start.x, start.y) || start;
  const target = isSolid(tx, ty) ? nearestWalkable(tx, ty) : { x: tx, y: ty };
  if (!target) return false;
  const tiles = findPath(start.x, start.y, target.x, target.y);
  if (!tiles) return false;
  w.path = toWaypoints(tiles, { x: w.x, y: w.y });
  w.mode = 'walk';
  w.next = next;
  return true;
}

function stepMove(w, dtReal, speed) {
  if (!w.path.length) return true;
  const tgt = w.path[0];
  const dx = tgt.x - w.x, dy = tgt.y - w.y;
  const d = Math.hypot(dx, dy);
  const last = w.path.length === 1;
  w.v = Math.min(speed, w.v + speed * 5 * dtReal);
  if (last) w.v = Math.min(w.v, 10 + d * 5);
  const step = w.v * dtReal;
  if (d <= step || d < 0.01) {
    w.x = tgt.x; w.y = tgt.y; w.dist += d;
    w.path.shift();
    if (!w.path.length) { w.v = 0; return true; }
    return false;
  }
  const vx = dx / d, vy = dy / d;
  w.x += vx * step; w.y += vy * step; w.dist += step;
  if (Math.abs(vx) > Math.abs(vy) * 0.9) { w.dir = 'side'; w.flip = vx < 0; } else w.dir = vy > 0 ? 'down' : 'up';
  return false;
}

function arrive(s, w) {
  const n = w.next || { mode: 'idle' };
  w.next = null;
  w.mode = n.mode;
  w.t = n.t || 0;
  if (n.face) { w.dir = n.face; w.flip = !!n.flip; }
  if (n.mode === 'desk') { w.dir = 'up'; }
  if (n.mode === 'gone') {
    w.mode = 'away'; w.carry = null;
    if (w.fired) s.workers.splice(s.workers.indexOf(w), 1);
  }
  if (n.mode === 'fix' && w.fixTarget != null) {
    const b = s.breakdowns.find((x) => x.id === w.fixTarget);
    if (!b) { backToWork(s, w); return; }
    w.t = (hasHead(s, 'FAC') ? 0.5 : 1) * (w.ceo ? 20 : 26);
    w.bubble = { icon: 'wrench', t: 99 };
  }
}

function backToWork(s, w) {
  if (w.ceo) { w.mode = 'idle'; w.bubble = null; return; }
  if (s.minute >= w.leaveAt) { goHome(s, w); return; }
  const seat = seatOf(w);
  if (!walkTo(s, w, seat.tx, seat.ty, { mode: 'desk' })) {
    // No route (should not happen with the current layout): never leave someone stranded.
    const c = tileCenter(seat.tx, seat.ty);
    w.x = w.px = c.x; w.y = w.py = c.y; w.path = []; w.mode = 'desk'; w.dir = 'up';
  }
}

function goHome(s, w) {
  w.bubble = null;
  walkTo(s, w, ELEVATOR_TILE.x, ELEVATOR_TILE.y, { mode: 'gone' });
}

// ---------- queries ----------
export function hasHead(s, dept) { return s.depts[dept].unlocked && s.workers.some((w) => w.dept === dept && w.head && !w.fired); }
function ceoDist(s, w) {
  const seat = w.mode === 'desk' ? tileCenter(seatOf(w).tx, seatOf(w).ty) : w;
  return Math.hypot(s.ceo.x - seat.x, s.ceo.y - seat.y);
}
function strictHeadPresent(s, w) {
  if (w.head) return false;
  const h = s.workers.find((o) => o.dept === w.dept && o.head);
  return h && DEPTS[w.dept].head.strict && h.mode === 'desk' && h.slack <= 0;
}
export function payrollOf(s) {
  return s.workers.filter((w) => !w.fired).reduce((a, w) => a + w.salary, 0) * (hasHead(s, 'FIN') ? 0.9 : 1);
}
export function moraleTarget(s, w) {
  let t = 56;
  if (s.upgrades.plants) t += 6;
  if (s.upgrades.espresso) t += 4;
  if (s.upgrades.lounge) t += 10;
  if (hasHead(s, 'HR')) t += 8;
  if (w.trait === 'cheerful') t += 12;
  if (pol(s, 'crunch')) t -= 6;
  if (pol(s, 'flex')) t += 6;
  if (pol(s, 'lunch')) t += 5;
  if (pol(s, 'reviews')) t -= 5;
  if (s.upgrades.canteen) t += 3;
  t += 3 * friendsOf(s, w).length - 3 * rivalsOf(s, w).length;
  if (w.stress > 75) t -= 10;
  if (w.promoReady && w.promoWait >= 3) t -= 10;
  return t;
}
function outputMult(s, dept) {
  let m = s.upgrades.pcs ? 1.2 : 1;
  if (dept === 'ENG' && hasHead(s, 'ENG')) m *= 1.15;
  if (dept === 'ENG' && tech(s, 'agile')) m *= 1.1;
  if ((dept === 'ENG' || dept === 'MKT') && tech(s, 'ai')) m *= 1.2;
  if (dept === 'MKT' && tech(s, 'brand')) m *= 1.25;
  if (pol(s, 'crunch')) m *= 1.25;
  if (s.breakdowns.some((b) => b.kind === 'printer' && b.dept === dept)) m *= 0.7;
  if ((dept === 'ENG' || dept === 'RND') && s.breakdowns.some((b) => b.kind === 'server')) m *= 0.8;
  return m;
}
function stressRate(s, w) {
  let r = 0.065;
  if (pol(s, 'crunch')) r *= 1.9;
  if (tech(s, 'ergo')) r *= 0.75;
  if (w.trait === 'workaholic') r *= 1.2;
  if (w.head) r *= 0.6;
  if (s.active.some((c) => c.daysLeft <= 1)) r *= 1.25; // deadline pressure
  return r;
}
const stressEff = (w) => (w.stress > 60 ? Math.max(0.6, 1 - (w.stress - 60) / 100) : 1);

function gainXp(s, w, amt) {
  if (w.head || w.skill >= 5 || w.promoReady) return;
  w.xp += amt * (tech(s, 'mentor') ? 1.5 : 1) * (pol(s, 'reviews') ? 1.2 : 1);
  if (w.xp >= xpNeed(w)) {
    w.xp = xpNeed(w); w.promoReady = true; w.promoWait = 0;
    emit('promoReady', w);
  }
}

function burnout(s, w) {
  w.stress = 45; w.sickDays = 1; w.sentHome = true; w.slack = 0;
  w.morale = clamp(w.morale - 10, 0, 100);
  s.counters.burnouts++; s.today.burnouts++;
  emit('toast', { text: `${w.name} burned out and went home. They will be off tomorrow too.`, kind: 'bad' });
  goHome(s, w);
  w.bubble = { icon: 'sad', t: 3 };
}

// ---------- the office dog: wanders between favourite spots, naps, says hi ----------
const DOG_SPOTS = [[14, 11], [12, 9], [16, 9], [11, 6], [4, 4], [30, 12], [23, 12], [2, 12], [27, 8], [33, 9], [20, 7]];
function makeDog() {
  const c = tileCenter(14, 11);
  return { x: c.x, y: c.y, px: c.x, py: c.y, path: [], v: 0, dir: 'side', flip: false, dist: 0, moving: false, wait: 6 };
}
function tickDog(s, dtReal) {
  const d = s.dog;
  if (!d) return;
  d.px = d.x; d.py = d.y;
  if (d.path.length) {
    stepMove(d, dtReal, WALK_SPEED * 0.8);
    d.moving = d.path.length > 0;
    return;
  }
  d.moving = false;
  d.wait -= dtReal;
  if (d.wait > 0) return;
  d.wait = rand(6, 16);
  const [tx, ty] = pick(DOG_SPOTS);
  const tiles = findPath(tileOf(d.x), tileOf(d.y), tx, ty);
  if (tiles) d.path = toWaypoints(tiles, { x: d.x, y: d.y });
}

// ---------- the tick ----------
export function tick(s, dtReal) {
  if (s.phase !== 'day') return;
  const dtMin = dtReal * MIN_PER_SEC;
  const prevMin = s.minute;
  s.minute += dtMin;
  const crossed = (m) => prevMin < m && s.minute >= m;

  // CEO
  const ceo = s.ceo;
  ceo.px = ceo.x; ceo.py = ceo.y;
  if (ceo.mode === 'walk' && stepMove(ceo, dtReal, CEO_SPEED)) arrive(s, ceo);
  if (ceo.mode === 'fix') tickFix(s, ceo, dtMin);
  if (ceo.mode === 'ride') tickRide(s, ceo, dtMin);
  if (ceo.bubble && ceo.bubble.t < 90) { ceo.bubble.t -= dtReal; if (ceo.bubble.t <= 0) ceo.bubble = null; }
  if (!s.flags.visitedEng && inRect(tileOf(ceo.x), tileOf(ceo.y), ZONES.ENG.rect)) s.flags.visitedEng = true;

  // Scheduled events
  if (crossed(MEETING_AT)) startMeeting(s);
  if (crossed(MEETING_END)) endMeeting(s);
  if (s.birthday && !s.birthday.done && crossed(PARTY_AT)) startParty(s);
  else if (s.event && s.event.kind === 'holiday' && s.event.started && crossed(PARTY_AT) && !s.party) startParty(s, true);
  if (s.party && crossed(PARTY_END)) endParty(s);
  if (s.visitor) tickVisitor(s, dtReal, dtMin);
  if (s.event && !s.event.started && crossed(s.event.at)) startEvent(s, s.event.kind);
  tickEvent(s, dtReal, dtMin);

  // Random breakdowns during work hours, roughly one every couple of days
  const brk = 0.0009 * (1 + Math.min(s.day, 40) / 12) * (tech(s, 'cloud') ? 0.6 : 1);
  if (s.minute > WORK_START && s.minute < WORK_END - 60 && rng() < dtMin * brk && s.breakdowns.length < 3) spawnBreakdown(s);
  // Client tickets from retainer accounts
  if (s.accounts.length && s.minute > WORK_START && s.minute < WORK_END) {
    const load = s.accounts.reduce((a, c) => a + c.tier, 0);
    s.support.tickets = Math.min(60, s.support.tickets + load * 0.004 * dtMin * (tech(s, 'cloud') ? 0.8 : 1));
  }
  // A dilemma lands on the CEO's desk
  if (s.decisionAt && crossed(s.decisionAt)) { s.decisionAt = 0; makeDecision(s); }

  for (const w of [...s.workers]) tickWorker(s, w, dtReal, dtMin);
  tickDog(s, dtReal);

  // Facilities auto-dispatch
  if (s.depts.FAC.unlocked) {
    for (const b of s.breakdowns) {
      if (b.assigned) continue;
      const fixer = s.workers.find((w) => w.dept === 'FAC' && w.mode === 'desk' && !w.fired);
      if (fixer) {
        fixer.fixTarget = b.id; fixer.slack = 0;
        if (walkTo(s, fixer, b.sx, b.sy, { mode: 'fix', face: b.face })) b.assigned = fixer.id;
        else fixer.fixTarget = null;
      }
    }
  }

  checkMission(s);
  checkGoals(s, false);

  // End of day once everybody is out (or it is getting late)
  if (s.minute >= WORK_END + 20) {
    const anyone = s.workers.some((w) => w.mode !== 'away');
    if (!anyone || s.minute >= WORK_END + 90) endDay(s);
  }
}

function tickWorker(s, w, dtReal, dtMin) {
  w.px = w.x; w.py = w.y;
  if (w.flash > 0) w.flash -= dtReal;
  if (w.bubble && w.bubble.t < 90) { w.bubble.t -= dtReal; if (w.bubble.t <= 0) w.bubble = null; }
  w.morale = clamp(w.morale + (moraleTarget(s, w) - w.morale) * 0.004 * dtMin, 0, 100);

  switch (w.mode) {
    case 'away':
      if (!w.fired && !w.sentHome && s.minute >= w.arriveAt && s.minute < WORK_END - 30) {
        w.x = w.px = ELEVATOR.x; w.y = w.py = ELEVATOR.y; w.dir = 'down';
        const seat = seatOf(w);
        if (!walkTo(s, w, seat.tx, seat.ty, { mode: 'desk' })) w.mode = 'away';
      }
      break;
    case 'walk':
      if (stepMove(w, dtReal, WALK_SPEED)) arrive(s, w);
      break;
    case 'ride':
      tickRide(s, w, dtMin);
      break;
    case 'desk':
      tickDesk(s, w, dtMin);
      break;
    case 'break':
      w.t -= dtMin;
      if (w.t <= 0) {
        const broken = s.breakdowns.some((b) => b.kind === 'coffee');
        w.energy = broken ? Math.min(100, w.energy + 25) : s.upgrades.espresso || (s.perks || []).includes('coffee') ? 100 : 88;
        w.morale = clamp(w.morale + (broken ? -3 : 3), 0, 100);
        w.stress = clamp(w.stress - (s.upgrades.lounge ? 18 : 12), 0, 100);
        w.carry = null;
        if (broken) w.bubble = { icon: 'angry', t: 2 };
        backToWork(s, w);
      }
      break;
    case 'fix':
      tickFix(s, w, dtMin);
      break;
    case 'queue':
      w.t -= dtMin;
      if (w.t <= 0) takeTray(s, w);
      break;
    case 'eat':
      w.t -= dtMin;
      if (w.t <= 0) { w.seatIdx = null; finishLunch(s, w); backToWork(s, w); }
      break;
    case 'drill':
      if (!s.event || s.event.kind !== 'drill' || !s.event.started) backToWork(s, w);
      break;
    case 'train':
      w.t -= dtMin;
      if (w.t <= 0) {
        w.trainSpot = null;
        w.stress = clamp(w.stress - 15, 0, 100);
        w.bubble = { icon: 'check', t: 1.6 };
        gainXp(s, w, xpNeed(w) * 0.5);
        emit('trained', w);
        backToWork(s, w);
      }
      break;
    case 'idle':
      if (!s.meeting && !s.party) backToWork(s, w);
      break;
    default: break; // meeting, party: wait for the scheduler
  }
  if (s.minute >= w.leaveAt && (w.mode === 'desk' || w.mode === 'break' || w.mode === 'idle')) goHome(s, w);
}

function tickDesk(s, w, dtMin) {
  if (w.eatDesk > 0) { // lunch at the desk: no work
    w.eatDesk -= dtMin;
    if (w.eatDesk <= 0) { w.eatDesk = 0; finishLunch(s, w); }
    return;
  }
  if (!w.ateToday && s.minute >= w.lunchAt && s.minute < LUNCH_END && w.slack <= 0 && !s.meeting && !s.party) { goLunch(s, w); return; }
  const drain = (w.trait === 'coffee' ? 0.15 : 0.09) * (pol(s, 'lunch') ? 0.8 : 1);
  w.energy = clamp(w.energy - drain * dtMin, 0, 100);
  const dist = ceoDist(s, w);

  if (w.slack > 0) {
    if (dist < CATCH_RADIUS && w.slackType === 'ledger' && s.fraud && s.fraud.id === w.id) {
      w.slack = 0; w.flash = 0.3; w.bubble = { icon: '!', t: 2 };
      emit('caught', w);
      openFraudCase(s, w, 'caught');
    } else if (dist < CATCH_RADIUS) {
      w.slack = 0; w.flash = 0.3; w.bubble = { icon: '!', t: 1.6 };
      w.morale = clamp(w.morale - 3, 0, 100);
      s.counters.caught++; s.today.caught++;
      emit('caught', w);
    } else {
      w.slack -= dtMin;
      w.morale = clamp(w.morale + 0.04 * dtMin, 0, 100);
      w.stress = clamp(w.stress - 0.05 * dtMin, 0, 100);
      if (w.slack <= 0) { w.slack = 0; w.flash = 0.15; w.rusty = 10; }
    }
  } else if (s.breakdowns.some((b) => b.kind === 'power')) {
    // power cut: nothing to do but wait
  } else {
    // work
    const eff = (0.55 + w.morale / 200) * (w.energy < 15 ? 0.6 : 1) * stressEff(w) * outputMult(s, w.dept) * socialMult(s, w);
    if (rivalsOf(s, w).length && rng() < 0.0015 * dtMin) w.bubble = { icon: 'angry', t: 1.5 };
    addPoints(s, w.dept, (w.skill * eff * dtMin) / 60, w);
    if (w.rusty > 0) w.rusty -= dtMin;
    gainXp(s, w, dtMin / 60);
    w.stress = clamp(w.stress + stressRate(s, w) * dtMin, 0, 100);
    if (w.stress >= 100 && !w.head) { burnout(s, w); return; }
    w.slackCheck -= dtMin;
    if (w.slackCheck <= 0) {
      w.slackCheck = rand(18, 45);
      let p = 0.05 + ((100 - w.morale) / 100) * 0.3;
      if (w.trait === 'slacker') p *= 1.8;
      if (w.trait === 'workaholic') p *= 0.3;
      if (w.head) p *= 0.4;
      if (s.upgrades.lounge) p *= 1.2;
      if (pol(s, 'reviews')) p *= 0.6;
      p *= 1 + 0.3 * rivalsOf(s, w).length;
      if (strictHeadPresent(s, w)) p *= 0.35;
      else if (!w.head && !DEPTS[w.dept].head.strict && hasHead(s, w.dept)) p *= 1.15;
      if (dist >= CATCH_RADIUS * 1.5 && rng() < p) {
        w.slack = rand(15, 50);
        w.slackType = pick(['solitaire', 'video', 'social', 'solitaire']);
        if (s.fraud && s.fraud.id === w.id && rng() < 0.6) { w.slackType = 'ledger'; w.slack = rand(10, 25); }
      }
    }
  }
  if (w.energy < 32 && s.minute < WORK_END - 45 && !s.party && !s.meeting) goBreak(s, w);
}

function goBreak(s, w) {
  const taken = new Set(s.workers.filter((o) => o !== w && o.next && o.next.spot != null).map((o) => o.next.spot)
    .concat(s.workers.filter((o) => o.mode === 'break').map((o) => o.spotIdx)));
  const free = BREAK_SPOTS.map((sp, i) => i).filter((i) => !taken.has(i) && !isSolid(BREAK_SPOTS[i].x, BREAK_SPOTS[i].y));
  if (!free.length) { w.energy += 10; return; }
  const i = pick(free);
  const sp = BREAK_SPOTS[i];
  w.slack = 0;
  w.spotIdx = i;
  w.carry = 'cup';
  walkTo(s, w, sp.x, sp.y, { mode: 'break', t: rand(10, 16), face: sp.face, flip: sp.flip, spot: i });
}

function tickFix(s, w, dtMin) {
  w.t -= dtMin;
  const b = s.breakdowns.find((x) => x.id === w.fixTarget);
  if (!b) { w.fixTarget = null; w.bubble = null; backToWork(s, w); return; }
  if (w.t <= 0) {
    s.breakdowns.splice(s.breakdowns.indexOf(b), 1);
    s.counters.fixed++; s.today.fixed++;
    w.fixTarget = null;
    w.bubble = { icon: 'check', t: 1.5 };
    emit('fixed', { b, by: w });
    backToWork(s, w);
  }
}

// ---------- lunch ----------
const LUNCH_AT = 715, LUNCH_END = 840;
function goLunch(s, w) {
  w.ateToday = true;
  if (!s.upgrades.canteen) { w.eatDesk = rand(14, 20); return; }
  w.slack = 0;
  const sv = upstairs(s, w) ? FOOD_SERVE : SERVE_SPOT;
  if (!walkTo(s, w, sv.x, sv.y, { mode: 'queue', t: rand(1, 2.2), face: sv.face, flip: sv.flip })) w.eatDesk = rand(14, 20);
}
const upstairs = (s, w) => s.floor2 && w.slot >= 6 && w.slot < 12 && floorOfRow(seatOf(w).ty) === 1;
export const seatSpot = (i) => (i >= 100 ? FOOD_SEATS[i - 100] : CANTEEN_SEATS[i]);
function takeTray(s, w) {
  w.carry = 'tray';
  const taken = new Set(s.workers.filter((o) => o.seatIdx != null).map((o) => o.seatIdx));
  // upstairs staff eat in the 2F food court (seat ids 100+), everyone else in the canteen
  const up = upstairs(s, w);
  const seats = up ? FOOD_SEATS : CANTEEN_SEATS, base = up ? 100 : 0;
  const free = seats.map((p, i) => i + base).filter((i) => !taken.has(i));
  if (free.length) {
    const i = pick(free), p = seats[i - base];
    w.seatIdx = i;
    if (walkTo(s, w, p.x, p.y, { mode: 'eat', t: rand(14, 20), face: 'up' })) return;
    w.seatIdx = null;
  }
  // canteen full: take the tray back to the desk
  w.eatDesk = rand(14, 20);
  backToWork(s, w);
}
function finishLunch(s, w) {
  w.carry = null;
  w.energy = 100;
  w.stress = clamp(w.stress - 10, 0, 100);
  w.morale = clamp(w.morale + 3, 0, 100);
}

// ---------- fraud ----------
const culprit = (s) => (s.fraud ? s.workers.find((w) => w.id === s.fraud.id && !w.fired) : null);
// Test hook and internal: someone starts skimming `amount` a day.
export function __startFraud(s, id, amount) { s.fraud = { id, amount, total: 0, days: 0, audit: 0 }; }
function fraudMorning(s) {
  if (s.fraudRelapse && s.day >= s.fraudRelapse.day) {
    const w = s.workers.find((x) => x.id === s.fraudRelapse.id && !x.fired);
    s.fraudRelapse = null;
    if (w && !s.fraud) __startFraud(s, w.id, randi(120, 240));
  }
  if (s.fraud && !culprit(s)) s.fraud = null;
  if (!s.fraud && s.day >= 6) {
    const pool = s.workers.filter((w) => !w.head && !w.fired && w.trait !== 'reformed');
    const shady = pool.filter((w) => w.trait === 'shady').length;
    const unhappy = pool.filter((w) => w.morale < 40).length;
    if (pool.length && rng() < Math.min(0.35, 0.06 + 0.05 * shady + 0.03 * unhappy)) {
      const wts = pool.map((w) => (w.trait === 'shady' ? 4 : 1) * (w.morale < 40 ? 2 : 1) * (w.salary < 120 + w.skill * 50 ? 1.4 : 1));
      let r = rng() * wts.reduce((a, b) => a + b, 0), k = 0;
      while (k < pool.length - 1 && (r -= wts[k]) > 0) k++;
      __startFraud(s, pool[k].id, randi(80, 200));
    }
  }
  if (s.fraud && s.fraud.days >= 6) { const w = culprit(s); if (w) openFraudCase(s, w, 'whistle'); }
}
// Runs at day end: the money goes missing, audits report, debts are repaid. Returns booksOff.
function fraudEvening(s) {
  const w = culprit(s);
  let loss = 0;
  if (w) {
    loss = Math.round(s.fraud.amount);
    s.cash -= loss; s.today.fraudLoss = loss;
    s.fraud.total += loss; s.fraud.days++; s.fraud.amount *= 1.25;
    if (s.fraud.audit === s.day) { w.suspect = true; emit('auditFound', { id: w.id, name: w.name }); }
  } else if (s.auditDay === s.day) emit('toast', { text: 'The audit is back: the books are clean.', kind: 'good' });
  for (const x of s.workers) {
    if (x.debt > 0 && !x.fired) { const r = Math.min(x.debt, Math.round(x.salary * 0.5)); x.debt -= r; s.cash += r; s.today.repaid += r; }
  }
  return loss > 0 && s.depts.FIN.unlocked;
}
export function runAudit(s) {
  if (!s.depts.FIN.unlocked || s.cash < AUDIT_COST || s.auditDay === s.day) return false;
  s.cash -= AUDIT_COST; s.auditDay = s.day;
  if (s.fraud) s.fraud.audit = s.day;
  return true;
}
export const AUDIT_COST = 800;
export function confront(s, id) {
  const w = s.workers.find((x) => x.id === id);
  if (!w || !w.suspect || !s.fraud || s.fraud.id !== id || s.decision) return false;
  openFraudCase(s, w, 'audit');
  return true;
}
function openFraudCase(s, w, how) {
  if (s.decision && s.decision.id === 'fraud') return;
  const total = s.fraud ? s.fraud.total : 0;
  const lead = how === 'caught' ? `You walked past ${w.name}'s desk and saw a second set of books on the screen.`
    : how === 'audit' ? `The audit points at ${w.name}, ${w.title} in ${DEPTS[w.dept].name}.`
      : `A whistleblower slipped a note under your door: ${w.name} has been skimming for days.`;
  s.decision = {
    id: 'fraud', title: 'Fraud', how,
    text: `${lead} ${money(total)} is missing so far. What now?`,
    choices: [`Fire and press charges (get back ${money(total * 0.8)}, the press may hear)`, `Quiet settlement (get back ${money(total * 0.5)}, they leave)`, 'Second chance (they repay it from their salary)'],
    ctx: { id: w.id, how },
  };
  emit('decision', s.decision);
}
function resolveFraud(s, c, i) {
  const w = s.workers.find((x) => x.id === c.id);
  const total = s.fraud ? s.fraud.total : 0;
  s.fraud = null;
  if (!w) return;
  w.suspect = false;
  if (i === 0) {
    s.cash += Math.round(total * 0.8);
    fire(s, w.id);
    for (const o of s.workers) if (o !== w && !o.fired) o.morale = clamp(o.morale + 3, 0, 100);
    if (rng() < 0.3) { s.rep = Math.max(0, s.rep - 4); emit('toast', { text: 'The papers picked up the story. -4 rep', kind: 'bad' }); }
  } else if (i === 1) {
    s.cash += Math.round(total * 0.5);
    fire(s, w.id);
  } else {
    w.debt = total; w.salary = Math.round(w.salary * 0.7);
    w.morale = clamp(w.morale - 15, 0, 100);
    if (rng() < 0.4) s.fraudRelapse = { id: w.id, day: s.day + 3 };
  }
  s.counters.fraudSolved = (s.counters.fraudSolved || 0) + 1;
  emit('fraudSolved', { first: s.counters.fraudSolved === 1, name: w.name, how: c.how, choice: i });
}

// ---------- seating chart ----------
// Desk neighbours: same team, desks within two tiles of each other.
export function neighbors(s, w) {
  if (w.slot == null || w.slot < 0 || !ZONES[w.dept]) return [];
  const me = ZONES[w.dept].desks[w.slot];
  if (!me) return [];
  return s.workers.filter((o) => o !== w && !o.fired && o.dept === w.dept && o.slot >= 0 && ZONES[o.dept].desks[o.slot]
    && Math.abs(ZONES[o.dept].desks[o.slot][0] - me[0]) <= 2 && Math.abs(ZONES[o.dept].desks[o.slot][1] - me[1]) <= 2);
}
export const FRIEND_AT = 40;
export function friendsOf(s, w) { return neighbors(s, w).filter((o) => (w.rel && w.rel[o.id]) >= FRIEND_AT); }
export function rivalsOf(s, w) { return neighbors(s, w).filter((o) => (w.rel && w.rel[o.id]) <= -FRIEND_AT); }
export function socialMult(s, w) { return 1 + 0.06 * friendsOf(s, w).length - 0.08 * rivalsOf(s, w).length; }
function compat(a, b) {
  const ta = a.trait, tb = b.trait;
  let d = 1;
  if (ta === tb && ta !== 'none' && ta !== 'head') d += 4;
  if ((ta === 'slacker' && tb === 'workaholic') || (ta === 'workaholic' && tb === 'slacker')) d -= 9;
  if (ta === 'cheerful' || tb === 'cheerful') d += 3;
  if (ta === 'shady' || tb === 'shady') d -= 3;
  if (a.hiredDay === b.hiredDay) d += 1;
  return d;
}
function driftRelationships(s) {
  for (const w of s.workers) {
    if (w.fired) continue;
    w.rel = w.rel || {};
    for (const o of neighbors(s, w)) {
      if (o.id < w.id) continue;
      o.rel = o.rel || {};
      const v = clamp((w.rel[o.id] || 0) + compat(w, o) + (rng() - 0.5) * 4, -100, 100);
      const was = w.rel[o.id] || 0;
      w.rel[o.id] = o.rel[w.id] = Math.round(v);
      if (was < FRIEND_AT && v >= FRIEND_AT) emit('toast', { text: `${w.name} and ${o.name} are friends now.`, kind: 'good' });
      if (was > -FRIEND_AT && v <= -FRIEND_AT) emit('toast', { text: `${w.name} and ${o.name} can't stand each other.`, kind: 'bad' });
    }
  }
}
export function swapSeats(s, aId, bId) {
  const a = s.workers.find((w) => w.id === aId), b = s.workers.find((w) => w.id === bId);
  if (!a || !b || a === b || a.dept !== b.dept || a.fired || b.fired) return false;
  [a.slot, b.slot] = [b.slot, a.slot];
  for (const w of [a, b]) {
    if (w.mode === 'desk' || (w.mode === 'walk' && w.next && w.next.mode === 'desk')) {
      const seat = seatOf(w);
      w.mode = 'idle';
      walkTo(s, w, seat.tx, seat.ty, { mode: 'desk' });
    }
  }
  return true;
}

// ---------- points & contracts ----------
function addPoints(s, dept, pts, w) {
  if (pts <= 0) return;
  switch (dept) {
    case 'ENG':
    case 'MKT': {
      const c = s.active.find((k) => (k.req[dept] || 0) > k.prog[dept]);
      if (c) {
        const got = Math.min(c.req[dept] - c.prog[dept], pts);
        c.prog[dept] += got;
        trackWork(s, c, got, w);
        if (DEPT_KEYS.every((k) => (c.prog[k] || 0) >= (c.req[k] || 0))) completeContract(s, c);
      } else if (dept === 'MKT') addRep(s, pts / 30);
      else addRep(s, pts / 40);
      break;
    }
    case 'SALES':
      s.pools.SALES += pts * (hasHead(s, 'SALES') ? 1.3 : 1);
      addRep(s, pts / 90);
      if (tech(s, 'crm')) s.pools.SALES += pts * 0.25;
      while (s.pools.SALES >= 14) {
        s.pools.SALES -= 14;
        if (s.offers.length < (tech(s, 'crm') ? 6 : 5)) { s.offers.push(genOffer(s)); emit('offer', null); }
      }
      break;
    case 'HR':
      for (const o of s.workers) o.morale = clamp(o.morale + pts * 0.35, 0, 100);
      break;
    case 'FIN': {
      const v = pts * 32 * (tech(s, 'billing') ? 1.25 : 1);
      s.cash += v; s.today.finance += v;
      break;
    }
    case 'FAC':
      for (const o of s.workers) o.morale = clamp(o.morale + pts * 0.08, 0, 100);
      break;
    case 'RND':
      s.research.points += (pts / 3) * (hasHead(s, 'RND') ? 1.25 : 1);
      break;
    case 'SUP': {
      const sp = s.support;
      sp.prog += pts;
      while (sp.prog >= 3 && sp.tickets >= 1) { sp.prog -= 3; sp.tickets -= 1; s.today.resolved++; }
      if (sp.tickets < 1) { sp.prog = Math.min(sp.prog, 3); addRep(s, pts / 90); }
      break;
    }
    default: break;
  }
}

// Quality and bugs build up while people work on a job.
function trackWork(s, c, pts, w) {
  jobFields(c);
  const skill = w ? w.skill : 2;
  c.quality += pts * skill;
  c.done = (c.done || 0) + pts;
  if (w && w.id != null) c.contrib[w.id] = (c.contrib[w.id] || 0) + pts;
  // About 0.8 bugs on a balanced job, whatever its size.
  const size = c.baseWork || Object.values(c.req).reduce((a, v) => a + v, 0) || 1;
  let rate = (0.8 / size) * FOCUS[c.focus].bug;
  if (w) {
    if (w.stress > 60) rate *= 1.6;
    if (w.morale < 40) rate *= 1.4;
    if (w.rusty > 0) rate *= 1.5;
    if (ceoDist(s, w) < CATCH_RADIUS) rate *= 0.5; // the CEO looking over their shoulder
  }
  if (pol(s, 'crunch')) rate *= 1.3;
  c.bugs += pts * rate;
}
export const __addPoints = addPoints; // test hook

// Reputation runs 0-100 and gains slow down as it climbs.
export const REP_MAX = 100;
function bumpRep(s, v) { s.rep = Math.min(REP_MAX, s.rep + v); }
function addRep(s, v) {
  const gain = v * (hasHead(s, 'MKT') ? 1.5 : 1) * (tech(s, 'brand') ? 1.2 : 1);
  s.rep = Math.min(REP_MAX, s.rep + gain * Math.max(0.05, 1 - s.rep / (REP_MAX + 10)));
}

function completeContract(s, c) {
  jobFields(c);
  s.active.splice(s.active.indexOf(c), 1);
  const cl = s.clients[c.client] || (s.clients[c.client] = { pref: 'balanced', loyalty: 0, jobs: 0, best: 0, known: false, seenFocus: 0 });
  const avgSkill = c.done > 0 ? Math.min(5, (c.quality / c.done) * FOCUS[c.focus].quality) : 2;
  const r = reviewScore({ avgSkill, focus: c.focus, pref: cl.pref, daysEarly: (c.daysLeft || 1) - 1, hot: !!c.hot, bugs: Math.round(c.bugs), streak: s.streak });
  const pay = Math.round(c.pay * r.payMult);
  // the client remembers
  cl.jobs++; cl.best = Math.max(cl.best, r.score);
  if (r.score >= 8) cl.loyalty = Math.min(5, cl.loyalty + 1);
  if (r.score <= 4) cl.loyalty = Math.max(0, cl.loyalty - 1);
  if (c.focus !== 'balanced') cl.seenFocus++;
  const focusTerm = r.factors.some((f) => f.label.startsWith('Focus'));
  let revealed = false;
  if (!cl.known && ((cl.seenFocus >= 1 && focusTerm) || cl.jobs >= 2)) { cl.known = true; revealed = true; }
  s.streak = r.score >= 8 ? s.streak + 1 : 0;
  s.today.best = Math.max(s.today.best || 0, r.score);
  s.cash += pay;
  s.today.revenue += pay; s.today.shipped++;
  s.quarter.earned += pay;
  s.counters.shipped++;
  if (r.score >= 8) s.counters.great = (s.counters.great || 0) + 1;
  if (c.tier === 3) s.counters.tier3++;
  if (c.tier === 4) s.counters.tier4++;
  if (r.score >= 5) addRep(s, c.tier * (r.score - 3) * 0.6); else s.rep = Math.max(0, s.rep - 3);
  const band = r.score <= 4 ? 'low' : r.score <= 7 ? 'mid' : 'high';
  emit('review', { contract: c, client: c.client, score: r.score, factors: r.factors, payMult: r.payMult, base: c.pay, pay, quote: pick(REVIEW_QUOTES[band]), revealed, pref: cl.pref, loyalty: cl.loyalty, streak: s.streak });
  if (s.depts.SUP.unlocked) {
    s.accounts.push({ id: c.id, client: c.client, tier: c.tier, days: 12 });
    if (s.accounts.length > 12) s.accounts.shift();
  }
  emit('shipped', c);
}

export function genOffer(s) {
  const rep = s.rep;
  const tiers = [1];
  if (rep >= 15) tiers.push(2, 2);
  if (rep >= 40) tiers.push(3, 3);
  if (rep >= 70 && tech(s, 'enterprise')) tiers.push(4, 4);
  const client = pick(CLIENTS);
  const loyalty = (s.clients && s.clients[client]) ? s.clients[client].loyalty : 0;
  const tier = loyalty >= 3 ? Math.max(...tiers) : pick(tiers);
  const eng = Math.round(tier === 1 ? rand(28, 55) : tier === 2 ? rand(90, 150) : tier === 3 ? rand(220, 340) : rand(420, 560));
  const mkt = s.depts.MKT.unlocked && (tier > 1 || rng() < 0.3) ? Math.round(eng * rand(0.25, 0.4)) : 0;
  const name = pick(PROJECTS);
  const hot = !!s.trend && name === s.trend.hot, cold = !!s.trend && name === s.trend.cold;
  const mult = (hot ? 1.3 : cold ? 0.8 : 1) * (1 + 0.08 * loyalty);
  const pay = Math.round(((eng * 80 + mkt * 95) * (1 + rep / 120) * mult) / 50) * 50;
  const req = { ENG: eng }; if (mkt) req.MKT = mkt;
  const contested = !!(s.rival && s.rival.appeared) && rng() < 0.3;
  return {
    id: s.nextId++, tier, name, client, hot, cold, contested,
    req, prog: { ENG: 0, MKT: 0 }, pay,
    days: tier === 1 ? randi(2, 3) : tier === 2 ? randi(3, 4) : tier === 3 ? randi(4, 6) : randi(6, 8), expires: 2,
  };
}

// ---------- events ----------
function spawnBreakdown(s) {
  const opts = [];
  for (const d of DEPT_KEYS) if (s.depts[d].unlocked) opts.push({ kind: 'printer', dept: d });
  if (!s.breakdowns.some((b) => b.kind === 'coffee')) opts.push({ kind: 'coffee' }, { kind: 'coffee' });
  if (s.expanded && !s.breakdowns.some((b) => b.kind === 'server')) opts.push({ kind: 'server' });
  const o = pick(opts.filter((x) => !s.breakdowns.some((b) => b.kind === x.kind && b.dept === x.dept)));
  if (!o) return;
  let tx, ty, sx, sy, face, flip = false;
  if (o.kind === 'coffee') { ({ tx, ty, sx, sy } = COFFEE); face = 'up'; } else if (o.kind === 'server') {
    ({ tx, ty, sx, sy, face } = SERVER_FIX);
  } else {
    const p = zoneProps(o.dept).printer; tx = p.x; ty = p.y; sx = p.x - 1; sy = p.y; face = 'side';
  }
  const b = { id: s.nextId++, ...o, tx, ty, sx, sy, face, flip, assigned: null };
  s.breakdowns.push(b);
  emit('breakdown', b);
}

export function ceoFix(s, b) {
  s.ceo.fixTarget = b.id;
  b.assigned = 'ceo';
  return walkTo(s, s.ceo, b.sx, b.sy, { mode: 'fix', face: b.face, flip: b.flip });
}

function startMeeting(s) {
  const heads = s.workers.filter((w) => w.head && (w.mode === 'desk' || w.mode === 'idle'));
  if (heads.length < 2) return;
  s.meeting = true;
  heads.forEach((h, i) => {
    const sp = MEETING_SPOTS[i % MEETING_SPOTS.length];
    h.slack = 0;
    walkTo(s, h, sp.x, sp.y, { mode: 'meeting', face: sp.face, flip: sp.flip });
  });
  emit('toast', { text: 'Department heads went to the 10:30 meeting. Their teams are unsupervised.', kind: 'info' });
}
function endMeeting(s) {
  if (!s.meeting) return;
  s.meeting = false;
  for (const w of s.workers) if (w.mode === 'meeting' || (w.mode === 'walk' && w.next && w.next.mode === 'meeting')) backToWork(s, w);
}

function startParty(s, holiday = false) {
  const b = holiday ? null : s.workers.find((w) => w.id === s.birthday.id);
  if (!holiday) { s.birthday.done = true; if (!b || b.mode === 'away') return; }
  s.party = true;
  const spots = PARTY_SPOTS.filter((p) => !isSolid(p.x, p.y));
  let i = 0;
  for (const w of s.workers) {
    if (!['desk', 'idle', 'break'].includes(w.mode)) continue;
    const sp = spots[i++ % spots.length];
    w.slack = 0; w.carry = null;
    walkTo(s, w, sp.x, sp.y, { mode: 'party', face: 'down' });
  }
  emit('toast', { text: holiday ? 'Holiday party! Everyone heads to the kitchen.' : `Party time! Everyone is celebrating ${b.name} in the break room.`, kind: 'info' });
}
function endParty(s) {
  s.party = false;
  for (const w of s.workers) {
    if (w.mode === 'party' || (w.mode === 'walk' && w.next && w.next.mode === 'party')) {
      w.morale = clamp(w.morale + 14, 0, 100);
      w.energy = clamp(w.energy + 20, 0, 100);
      backToWork(s, w);
    }
  }
}

function tickVisitor(s, dtReal, dtMin) {
  const v = s.visitor;
  if (v.state === 'pending') {
    if (s.minute >= v.at) {
      const npc = runtime({ id: -1, name: 'Investor', title: 'Visitor', look: VISITOR_LOOK, visitor: true });
      npc.carry = 'case';
      v.npc = npc; v.state = 'arriving'; v.wait = 75; v.meet = 0;
      walkTo(s, npc, VISITOR_SPOT.x, VISITOR_SPOT.y, { mode: 'idle', face: 'up' });
      emit('toast', { text: 'An investor just arrived. Meet them in your office.', kind: 'event' });
      emit('alert');
    }
    return;
  }
  const npc = v.npc;
  if (!npc) return;
  npc.px = npc.x; npc.py = npc.y;
  if (npc.bubble && npc.bubble.t < 90) { npc.bubble.t -= dtReal; if (npc.bubble.t <= 0) npc.bubble = null; }
  if (npc.mode === 'walk') { if (stepMove(npc, dtReal, WALK_SPEED)) arrive(s, npc); }
  if (v.state === 'arriving' && npc.mode === 'idle') { v.state = 'waiting'; npc.mode = 'visit'; npc.dir = 'up'; }
  if (v.state === 'waiting') {
    const inOffice = inRect(tileOf(s.ceo.x), tileOf(s.ceo.y), ROOMS.ceo);
    if (inOffice) {
      v.meet += dtMin;
      npc.bubble = { icon: 'talk', t: 99 };
      if (v.meet >= 12) {
        const bonus = Math.round((2500 + s.rep * 120 + s.today.revenue * 0.15) / 50) * 50;
        s.cash += bonus; s.today.investor += bonus; s.counters.investors++;
        npc.bubble = { icon: '$', t: 2 };
        emit('investor', { bonus });
        leaveVisitor(s);
      }
    } else {
      v.wait -= dtMin;
      if (npc.bubble && npc.bubble.icon === 'talk') npc.bubble = null;
      if (v.wait <= 0) {
        s.rep = Math.max(0, s.rep - 2);
        npc.bubble = { icon: 'angry', t: 2 };
        emit('toast', { text: 'The investor got tired of waiting and left. -2 rep', kind: 'bad' });
        leaveVisitor(s);
      }
    }
  }
  if (v.state === 'leaving' && npc.mode === 'away') { v.state = 'done'; v.npc = null; }
}
function leaveVisitor(s) {
  const v = s.visitor;
  v.state = 'leaving';
  walkTo(s, v.npc, ELEVATOR_TILE.x, ELEVATOR_TILE.y, { mode: 'gone' });
}

// ---------- office events: fire drill, power cut, press visit ----------
export function startEvent(s, kind) {
  if (s.phase !== 'day') return false;
  s.event = { kind, at: s.minute, started: true, until: 0 };
  if (kind === 'drill') {
    s.event.until = s.minute + 60;
    let i = 0;
    for (const w of s.workers) {
      if (w.fired || w.mode === 'away' || w.mode === 'train' || w.next && w.next.mode === 'gone') continue;
      const p = DRILL_SPOTS[(i++ * 7) % DRILL_SPOTS.length];
      w.slack = 0; w.carry = null; w.seatIdx = null;
      if (w.fixTarget != null) { const b = s.breakdowns.find((x) => x.id === w.fixTarget); if (b) b.assigned = null; w.fixTarget = null; }
      walkTo(s, w, p.x, p.y, { mode: 'drill', face: 'down' });
    }
    emit('event', { kind, text: 'Fire drill! Everyone out to the lobby. Join them for a bonus.' });
  } else if (kind === 'outage') {
    if (s.breakdowns.some((b) => b.kind === 'power')) return false;
    const b = { id: s.nextId++, kind: 'power', ...BREAKER, flip: false, assigned: null, until: s.minute + 45 };
    s.breakdowns.push(b);
    emit('breakdown', b);
  } else if (kind === 'holiday') {
    for (const w of s.workers) if (!w.fired) w.morale = clamp(w.morale + 8, 0, 100);
    emit('event', { kind, text: 'Holiday party today! Garlands in the kitchen, everyone in a good mood (+8 morale). The party starts at 15:00.' });
  } else if (kind === 'press') {
    const npc = runtime({ id: -2, name: 'Reporter', title: 'Press', look: { skin: '#c98d63', hair: '#5a3a2a', style: 'bun', shirt: '#c8443a', pants: '#2f3550', glasses: true }, visitor: true });
    npc.carry = 'case';
    s.reporter = { npc, leg: 0, seen: [], state: 'walk' };
    walkTo(s, npc, PRESS_ROUTE[0][0], PRESS_ROUTE[0][1], { mode: 'idle' });
    emit('event', { kind, text: 'A reporter from the City Ledger is touring the office. Keep everyone working.' });
  } else return false;
  return true;
}
function tickEvent(s, dtReal, dtMin) {
  const e = s.event;
  if (e && e.started && e.kind === 'drill' && s.minute >= e.until) {
    const lobby = inRect(tileOf(s.ceo.x), tileOf(s.ceo.y), { x0: 9, y0: 2, x1: 17, y1: 7 });
    if (lobby) { bumpRep(s, 2); emit('toast', { text: 'Everyone made it out, the CEO included. +2 rep', kind: 'good' }); }
    s.event = null;
  }
  for (const b of [...s.breakdowns]) {
    if (b.kind === 'power' && b.until && s.minute >= b.until) {
      s.breakdowns.splice(s.breakdowns.indexOf(b), 1);
      for (const w of s.workers) if (w.fixTarget === b.id) { w.fixTarget = null; w.bubble = null; backToWork(s, w); }
      if (s.ceo.fixTarget === b.id) { s.ceo.fixTarget = null; s.ceo.mode = 'idle'; s.ceo.bubble = null; }
      emit('toast', { text: 'The power is back on.', kind: 'good' });
    }
  }
  const r = s.reporter;
  if (!r || r.state === 'done') return;
  const npc = r.npc;
  npc.px = npc.x; npc.py = npc.y;
  if (npc.bubble && npc.bubble.t < 90) { npc.bubble.t -= dtReal; if (npc.bubble.t <= 0) npc.bubble = null; }
  if (npc.mode === 'walk') { if (stepMove(npc, dtReal, WALK_SPEED * 0.8)) arrive(s, npc); }
  // the reporter notices slackers nearby
  for (const w of s.workers) {
    if (w.mode !== 'desk' || w.slack <= 0 || r.seen.includes(w.id)) continue;
    const seat = seatPx(w);
    if (Math.hypot(seat.x - npc.x, seat.y - npc.y) < 44) {
      r.seen.push(w.id);
      npc.bubble = { icon: 'note', t: 1.5 };
      if (r.seen.length <= 3) { s.rep = Math.max(0, s.rep - 1); emit('toast', { text: `The reporter saw ${w.name} goofing off. -1 rep`, kind: 'bad' }); }
    }
  }
  if (npc.mode === 'idle' && r.state === 'walk') {
    r.leg++;
    if (r.leg < PRESS_ROUTE.length) { const [x, y] = PRESS_ROUTE[r.leg]; walkTo(s, npc, x, y, { mode: 'idle' }); }
    else {
      r.state = 'leaving';
      if (!r.seen.length) { bumpRep(s, 3); emit('toast', { text: 'Glowing article in the City Ledger: "a team that actually works". +3 rep', kind: 'good' }); }
      walkTo(s, npc, ELEVATOR_TILE.x, ELEVATOR_TILE.y, { mode: 'gone' });
    }
  }
  if (r.state === 'leaving' && npc.mode === 'away') { r.state = 'done'; if (s.event && s.event.kind === 'press') s.event = null; }
}

// ---------- missions ----------
function checkMission(s) {
  const m = MISSIONS[s.mission];
  if (!m || s.missionDone) return;
  const [cur, goal] = m.progress(s);
  if (cur >= goal) {
    if (m.reward.cash) s.cash += m.reward.cash;
    if (m.reward.rep) bumpRep(s, m.reward.rep);
    emit('mission', m);
    if (s.mission === MISSIONS.length - 1) winStory(s); else s.mission++;
  }
}

// ---------- player actions ----------
export function ceoWalk(s, tx, ty) {
  if (s.ceo.mode === 'fix') { const b = s.breakdowns.find((x) => x.id === s.ceo.fixTarget); if (b) b.assigned = null; s.ceo.fixTarget = null; s.ceo.bubble = null; }
  return walkTo(s, s.ceo, tx, ty, { mode: 'idle' });
}

export function acceptOffer(s, id, focus = 'balanced') {
  const o = s.offers.find((x) => x.id === id);
  if (!o || !FOCUS[focus] || s.active.length >= activeCap(s)) return false;
  s.offers.splice(s.offers.indexOf(o), 1);
  o.daysLeft = o.days;
  o.baseWork = Object.values(o.req).reduce((a, v) => a + v, 0);
  for (const k of Object.keys(o.req)) o.req[k] = Math.max(1, Math.round(o.req[k] * FOCUS[focus].work));
  Object.assign(o, { focus, quality: 0, bugs: 0, contrib: {}, done: 0 });
  s.active.push(o);
  s.counters.accepted++;
  return true;
}
export function declineOffer(s, id) { s.offers = s.offers.filter((x) => x.id !== id); }

function rollCandidates(s) {
  s.candidates = {};
  for (const d of DEPT_KEYS) {
    if (!s.depts[d].unlocked) continue;
    s.candidates[d] = Array.from({ length: 3 }, () => {
      const base = 1 + rng() * 2.2 + s.rep / 35 + (hasHead(s, 'HR') ? 0.6 : 0);
      const skill = clamp(Math.floor(base), 1, 5);
      const salary = Math.round((110 + skill * 65 + rand(0, 40)) / 5) * 5;
      return { id: s.nextId++, name: genName(), skill, salary, fee: Math.round(salary * ((s.perks || []).includes('cheapHires') ? 1.5 : 2)), trait: pick(STAFF_TRAITS).id, look: randomLook() };
    });
  }
}

export function hire(s, dept, candId) {
  const list = s.candidates[dept] || [];
  const c = list.find((x) => x.id === candId);
  if (!c || s.cash < c.fee || staffCount(s, dept) >= s.depts[dept].desks) return false;
  const w = makeWorker(s, dept, false, c);
  if (!hireInto(s, w)) return false;
  s.cash -= c.fee;
  list.splice(list.indexOf(c), 1);
  s.counters.hired++; s.today.hired++;
  w.arriveAt = s.minute; w.leaveAt = WORK_END + rand(0, 25);
  emit('hired', w);
  return true;
}

export function fire(s, id) {
  const w = s.workers.find((x) => x.id === id);
  if (!w || w.head || w.fired) return false;
  w.fired = true; w.trainSpot = null;
  if (w.fixTarget != null) { const b = s.breakdowns.find((x) => x.id === w.fixTarget); if (b) b.assigned = null; w.fixTarget = null; }
  w.slack = 0; w.bubble = { icon: 'sad', t: 3 };
  if (w.mode === 'away') { s.workers.splice(s.workers.indexOf(w), 1); return true; }
  w.carry = 'box';
  w.leaveAt = s.minute;
  goHome(s, w);
  return true;
}

export function praise(s, id) {
  const w = s.workers.find((x) => x.id === id);
  if (!w || w.praisedDay === s.day) return false;
  w.praisedDay = s.day;
  w.morale = clamp(w.morale + 12, 0, 100);
  w.bubble = { icon: 'heart', t: 1.8 };
  return true;
}

export const deskCap = (s, dept) => (s.pods && s.pods[dept] != null ? 12 : 6);
export function buyFloor2(s) {
  if (s.floor2 || !s.expanded || s.cash < FLOOR2_COST) return false;
  s.cash -= FLOOR2_COST; s.floor2 = true;
  rebuildSolids(s);
  emit('floor2');
  return true;
}
export function canBuyPod(s, dept) {
  const d = s.depts[dept];
  return !!(s.floor2 && d.unlocked && d.desks >= 6 && s.pods[dept] == null && Object.keys(s.pods).length < 4);
}
export function buyPod(s, dept) {
  if (!canBuyPod(s, dept) || s.cash < POD_COST) return false;
  const used = new Set(Object.values(s.pods));
  let i = 0; while (used.has(i)) i++;
  s.cash -= POD_COST; s.pods[dept] = i; s.depts[dept].desks = 9;
  rebuildSolids(s);
  emit('pod', { dept });
  return true;
}
export function buyDesk(s, dept) {
  const d = s.depts[dept];
  const cost = deskCost(s, dept);
  if (!d.unlocked || d.desks >= deskCap(s, dept) || s.cash < cost) return false;
  s.cash -= cost; d.desks++;
  rebuildSolids(s);
  return true;
}

export function unlockDept(s, dept) {
  const d = s.depts[dept];
  const cost = DEPTS[dept].unlock;
  if (d.unlocked || s.cash < cost || (DEPTS[dept].wing && !s.expanded)) return false;
  s.cash -= cost; d.unlocked = true; d.desks = 3;
  rebuildSolids(s);
  const h = makeWorker(s, dept, true);
  hireInto(s, h);
  h.arriveAt = s.minute; h.leaveAt = WORK_END + rand(0, 25); h.carry = null;
  rollCandidates(s);
  emit('unlocked', dept);
  return true;
}

export function buyUpgrade(s, id) {
  const u = UPGRADES.find((x) => x.id === id);
  if (!u || s.upgrades[id] || s.cash < u.cost) return false;
  s.cash -= u.cost; s.upgrades[id] = true;
  rebuildSolids(s);
  // Anyone standing on a newly solid tile steps aside.
  for (const w of [s.ceo, ...s.workers]) {
    if (w.mode !== 'away' && isSolid(tileOf(w.x), tileOf(w.y))) {
      const n = nearestWalkable(tileOf(w.x), tileOf(w.y));
      if (n) { const c = tileCenter(n.x, n.y); w.x = w.px = c.x; w.y = w.py = c.y; }
    }
  }
  return true;
}

export function promote(s, id) {
  const w = s.workers.find((x) => x.id === id);
  if (!w || !w.promoReady || w.fired) return false;
  w.skill = Math.min(5, w.skill + 1);
  w.xp = 0; w.promoReady = false; w.promoWait = 0;
  w.title = DEPTS[w.dept].titles[w.skill - 1];
  w.salary = Math.max(w.salary + 35, Math.round((110 + w.skill * 65) / 5) * 5);
  w.morale = clamp(w.morale + 15, 0, 100);
  w.bubble = { icon: 'up', t: 2 };
  s.counters.promoted++;
  emit('promoted', w);
  return true;
}

export function canTrain(s, w) {
  if (!w || w.head || w.fired || !s.expanded || w.skill >= 5 || w.promoReady) return 'no';
  if (w.mode === 'train' || w.trainSpot != null) return 'busy';
  if (!(w.mode === 'desk' || w.mode === 'idle')) return 'away';
  if (s.minute < WORK_START - 20 || s.minute > WORK_END - 200) return 'late';
  if (!freeTrainSpots(s).length) return 'full';
  if (s.cash < trainCost(w)) return 'cash';
  return 'ok';
}
function freeTrainSpots(s) {
  const taken = new Set(s.workers.map((o) => o.trainSpot).filter((v) => v != null));
  return TRAIN_SPOTS.map((p, i) => i).filter((i) => !taken.has(i));
}
export function train(s, id) {
  const w = s.workers.find((x) => x.id === id);
  if (canTrain(s, w) !== 'ok') return false;
  const i = freeTrainSpots(s)[0];
  const sp = TRAIN_SPOTS[i];
  if (!walkTo(s, w, sp.x, sp.y, { mode: 'train', t: TRAIN_MIN, face: 'up' })) return false;
  s.cash -= trainCost(w);
  w.trainSpot = i; w.slack = 0;
  s.counters.trained++;
  return true;
}

export function togglePolicy(s, id) {
  if (!(id in s.policies)) return false;
  s.policies[id] = !s.policies[id];
  return true;
}

export function canResearch(s, id) {
  const t = TECH.find((x) => x.id === id);
  if (!t || tech(s, id) || !s.depts.RND.unlocked) return false;
  if (t.req && !tech(s, t.req)) return false;
  return s.research.points >= t.cost;
}
export function research(s, id) {
  if (!canResearch(s, id)) return false;
  const t = TECH.find((x) => x.id === id);
  s.research.points -= t.cost;
  s.research.owned[id] = true;
  emit('tech', t);
  return true;
}

export function expandWing(s) {
  if (s.expanded || s.cash < EXPAND_COST) return false;
  s.cash -= EXPAND_COST;
  s.expanded = true;
  rebuildSolids(s);
  emit('expanded');
  return true;
}

// ---------- dilemmas ----------
const nonHeads = (s) => s.workers.filter((w) => !w.head && !w.fired && w.mode !== 'away');
const DILEMMAS = [
  { id: 'fraud', can: () => false, make: () => null, apply: (s, c, i) => resolveFraud(s, c, i) },
  { id: 'gordon', can: () => false, make: () => null, apply: (s, c, i) => resolveGordon(s, c, i) },
  {
    id: 'rush', can: (s) => s.active.length < activeCap(s),
    make(s) {
      const eng = randi(18, 30);
      const pay = Math.round((eng * 80 * 1.7 * (1 + s.rep / 120)) / 50) * 50;
      const c = { client: pick(CLIENTS), name: pick(PROJECTS), eng, pay };
      return { title: 'Rush job', text: `${c.client} needs a small ${c.name} by the end of tomorrow and will pay ${money(pay)}. Miss it and you lose 3 reputation.`, choices: ['Take the rush job', 'Pass'], ctx: c };
    },
    apply(s, c, i) {
      if (i !== 0 || s.active.length >= activeCap(s)) return;
      s.active.push({ id: s.nextId++, tier: 1, name: c.name, client: c.client, req: { ENG: Math.max(1, Math.round(c.eng * FOCUS.rush.work)) }, prog: { ENG: 0, MKT: 0 }, pay: c.pay, days: 2, daysLeft: 2, expires: 0, rush: true, focus: 'rush', quality: 0, bugs: 0, contrib: {}, done: 0, baseWork: c.eng });
      s.counters.accepted++;
    },
  },
  {
    id: 'raise', can: (s) => nonHeads(s).some((w) => w.skill >= 2),
    make(s) {
      const w = pick(nonHeads(s).filter((x) => x.skill >= 2));
      return { title: 'Raise request', text: `${w.name}, ${w.title} in ${DEPTS[w.dept].name}, asks for a raise of $40 a day.`, choices: ['Grant it (+$40/day, +20 morale)', 'Refuse (-20 morale)'], ctx: { id: w.id } };
    },
    apply(s, c, i) {
      const w = s.workers.find((x) => x.id === c.id); if (!w) return;
      if (i === 0) { w.salary += 40; w.morale = clamp(w.morale + 20, 0, 100); w.bubble = { icon: 'heart', t: 2 }; } else { w.morale = clamp(w.morale - 20, 0, 100); w.bubble = { icon: 'angry', t: 2 }; }
    },
  },
  {
    id: 'poach', can: (s) => nonHeads(s).some((w) => w.skill >= 3),
    make(s) {
      const w = pick(nonHeads(s).filter((x) => x.skill >= 3));
      return { title: 'Headhunted', text: `${s.rival && s.rival.appeared ? 'Victor Crane of Crane & Partners' : 'A rival studio'} offered ${w.name} (${w.title}) a job. They will leave today unless you counter.`, choices: ['Counter-offer (+$70/day)', 'Let them go'], ctx: { id: w.id } };
    },
    apply(s, c, i) {
      const w = s.workers.find((x) => x.id === c.id); if (!w) return;
      if (i === 0) { w.salary += 70; w.morale = clamp(w.morale + 10, 0, 100); w.bubble = { icon: 'heart', t: 2 }; } else { fire(s, w.id); s.counters.quits++; }
    },
  },
  {
    id: 'teamlunch', can: (s) => nonHeads(s).length >= 4,
    make(s) {
      const n = s.workers.filter((w) => !w.fired).length;
      return { title: 'Team lunch', text: `The team hit a rough patch. A lunch out costs ${money(n * 60)} for ${n} people.`, choices: [`Treat everyone (${money(n * 60)})`, 'Not this week (-3 morale)'], ctx: { cost: n * 60 } };
    },
    apply(s, c, i) {
      for (const w of s.workers) {
        if (i === 0) { w.morale = clamp(w.morale + 12, 0, 100); w.stress = clamp(w.stress - 15, 0, 100); } else w.morale = clamp(w.morale - 3, 0, 100);
      }
      if (i === 0) s.cash -= c.cost;
    },
  },
  {
    id: 'press', can: () => true,
    make() { return { title: 'Press interview', text: 'A tech blog wants a quote about your company.', choices: ['Hype the roadmap (risky)', 'Keep it modest (+2 rep)'], ctx: {} }; },
    apply(s, c, i) {
      if (i === 1) { bumpRep(s, 2); return; }
      if (rng() < 0.7) { bumpRep(s, 6); emit('toast', { text: 'The article went viral. +6 rep', kind: 'good' }); } else { s.rep = Math.max(0, s.rep - 3); emit('toast', { text: 'Readers called the roadmap vaporware. -3 rep', kind: 'bad' }); }
    },
  },
  {
    id: 'charity', can: (s) => s.cash > 6000,
    make() { return { title: 'Sponsorship', text: 'A local school asks you to sponsor its coding club for $2,500.', choices: ['Sponsor it (+6 rep, +5 morale)', 'Decline'], ctx: {} }; },
    apply(s, c, i) { if (i === 0) { s.cash -= 2500; bumpRep(s, 6); for (const w of s.workers) w.morale = clamp(w.morale + 5, 0, 100); } },
  },
  {
    id: 'flu', can: (s) => nonHeads(s).length >= 6,
    make() { return { title: 'Office cold', text: 'A cold is going around. A few people are sniffling at their desks.', choices: ['Send the sick ones home', 'Hand out tissues (-15 energy for all)'], ctx: {} }; },
    apply(s, c, i) {
      if (i === 0) {
        const sick = nonHeads(s).filter((w) => w.mode === 'desk' || w.mode === 'idle').slice(0, 2);
        for (const w of sick) { w.sentHome = true; w.stress = 0; w.bubble = { icon: 'sad', t: 2 }; goHome(s, w); }
      } else for (const w of s.workers) w.energy = clamp(w.energy - 15, 0, 100);
    },
  },
  {
    id: 'bug', can: (s) => s.accounts.length >= 2,
    make() { return { title: 'Critical bug', text: 'A retainer client found a nasty bug in production.', choices: ['Pay contractors ($1,800)', 'Let Support handle it (+8 tickets)'], ctx: {} }; },
    apply(s, c, i) { if (i === 0) s.cash -= 1800; else s.support.tickets += 8; },
  },
  {
    id: 'audit', can: (s) => s.day >= 6,
    make(s) {
      const odds = hasHead(s, 'FIN') ? 85 : 50;
      return { title: 'Tax audit', text: `The tax office is auditing your books. ${hasHead(s, 'FIN') ? 'Harold says the paperwork is in order.' : 'Nobody is quite sure where the receipts are.'}`, choices: ['Hire outside accountants ($1,500)', `Handle it yourselves (${odds}% chance of no fine, else $4,000)`], ctx: { odds } };
    },
    apply(s, c, i) {
      if (i === 0) { s.cash -= 1500; return; }
      if (rng() * 100 >= c.odds) { s.cash -= 4000; emit('toast', { text: 'The auditors found problems. Fined $4,000.', kind: 'bad' }); } else emit('toast', { text: 'The audit came back clean.', kind: 'good' });
    },
  },
  {
    id: 'hackathon', can: (s) => s.depts.RND.unlocked,
    make() { return { title: 'Hackathon', text: 'R&D wants to run an all-night hackathon. Pizza and prizes cost $1,000.', choices: ['Fund it (+25 research, +15 stress for R&D)', 'Skip it'], ctx: {} }; },
    apply(s, c, i) {
      if (i !== 0) return;
      s.cash -= 1000; s.research.points += 25;
      for (const w of s.workers) if (w.dept === 'RND') w.stress = clamp(w.stress + 15, 0, 100);
    },
  },
];

function makeDecision(s) {
  if (s.decision) return;
  const opts = DILEMMAS.filter((d) => d.can(s));
  if (!opts.length) return;
  const d = pick(opts);
  s.decision = { id: d.id, ...d.make(s) };
  emit('decision', s.decision);
}
// ---------- the end of the story, selling, Legacy ----------
export const SELL_AT = 150000;
export function companyValue(s) {
  const staff = s.workers.filter((w) => !w.fired).reduce((a, w) => a + 1500 + w.skill * 1500, 0);
  const teams = DEPT_KEYS.filter((d) => s.depts[d].unlocked).reduce((a, d) => a + (DEPTS[d].unlock || 0) * 0.6 + s.depts[d].desks * 300, 0);
  const owned = UPGRADES.filter((u) => s.upgrades[u.id]).reduce((a, u) => a + u.cost * 0.5, 0);
  const space = (s.expanded ? 12000 : 0) + (s.floor2 ? 40000 : 0) + Object.keys(s.pods || {}).length * 5000;
  const brand = s.rep * 600 + s.accounts.length * 4000;
  return Math.max(0, Math.round((s.cash + staff + teams + owned + space + brand) / 100) * 100);
}
export const canSell = (s) => companyValue(s) >= SELL_AT && !s.flags.sold;
export const legacyFromValue = (v) => Math.floor(v / 10000);
export function sellCompany(s) {
  if (!canSell(s)) return null;
  const value = companyValue(s);
  s.flags.sold = true;
  emit('sold', { value });
  return { value, points: legacyFromValue(value) };
}
export function winStory(s) {
  s.missionDone = true; s.flags.won = true;
  s.decision = {
    id: 'gordon', title: 'Gordon Vale',
    text: 'Gordon is standing in your lobby with his sandwich-stand apron folded over one arm. He wants a job. He knows every trick in the book, because he wrote most of them.',
    choices: ['Hire him (skill 4, he never skims again)', 'Turn him in (+10 rep, recover $25,000)'], ctx: {},
  };
  emit('won');
}
function resolveGordon(s, c, i) {
  if (i === 1) { bumpRep(s, 10); s.cash += 25000; emit('toast', { text: 'Gordon Vale was arrested at his sandwich stand. $25,000 recovered. +10 rep', kind: 'good' }); return; }
  // Finance if it is open, else Sales; any open team with a free (or buyable) desk as a fallback
  const order = [s.depts.FIN.unlocked ? 'FIN' : 'SALES', 'SALES', ...DEPT_KEYS].filter((d) => s.depts[d].unlocked);
  let dept = order.find((d) => staffCount(s, d) < s.depts[d].desks);
  if (!dept) { dept = order.find((d) => s.depts[d].desks < deskCap(s, d)); if (dept) s.depts[dept].desks++; }
  if (!dept) { bumpRep(s, 5); emit('toast', { text: 'No desk free, so Gordon consults from the lobby sofa. +5 rep', kind: 'good' }); return; }
  const g = makeWorker(s, dept, false, { skill: 4, salary: 320, trait: 'reformed', name: 'Gordon Vale', look: GORDON_LOOK });
  hireInto(s, g);
  rebuildSolids(s);
  g.arriveAt = s.minute; g.leaveAt = WORK_END;
  emit('hired', g);
}
export function decide(s, idx) {
  const d = s.decision;
  if (!d) return false;
  const def = DILEMMAS.find((x) => x.id === d.id);
  s.decision = null;
  if (def) def.apply(s, d.ctx, idx);
  s.counters.decisions++;
  return true;
}
// Test hook: force a dilemma right now.
export function forceDecision(s, id) {
  const d = DILEMMAS.find((x) => x.id === id);
  if (!d || !d.can(s)) return false;
  s.decision = { id: d.id, ...d.make(s) };
  return true;
}

export function seatPx(w) { const st = seatOf(w); return tileCenter(st.tx, st.ty); }
export { SIM_HZ };
export { rollCandidates as __rollCandidates }; // for tests
