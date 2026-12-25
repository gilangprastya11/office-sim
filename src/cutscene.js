// Cutscenes: short scripted scenes acted out by the game's own characters, on the
// real office floor. DOM-free: main.js reads the runner's balloon/caption/title/fade
// state each frame and draws them; the renderer draws actors as ordinary people.
//
// A script is a list of steps run one after another:
//   cast  {cast, look, at:[tx,ty], dir, name}   add a temporary actor
//   use   {use, head:'ENG' | ceo:true}           act with a live worker (live scenes)
//   walk  {walk, to:[tx,ty]}                      face  {face, dir, flip}
//   say   {say, text}  balloon, waits for a click (or a long timeout)
//   caption {caption}  title {title, sub}  wait {wait}  cam {cam: tileX}
//   fade {fade:'in'|'out', d}  emote {emote, icon, d}  pose {pose, as:'cheer'|'stand'}
//   carry {carry, item}  hide {hide}  stash {stash} (hide a live worker until the end)
//   sfx {sfx}  confetti {confetti:[tx,ty]}
//   all {all:[...steps]}  runs steps side by side
import { TILE, WALK_SPEED } from './config.js';
import { DEPTS, CEO_LOOK, GORDON_LOOK } from './data.js';
import { ELEVATOR, ELEVATOR_TILE, COFFEE, ZONES, rebuildSolids } from './map.js';
import { findPath, toWaypoints } from './path.js';
import * as sim from './sim.js';

const tileOf = (px) => Math.floor(px / TILE);
const center = (tx, ty) => ({ x: tx * TILE + 8, y: ty * TILE + 11 });
export const VICTOR_LOOK = { skin: '#f3d2b3', hair: '#1f1a24', style: 'slick', shirt: '#1f1f2e', pants: '#1f1f2e', tie: '#c9a227', glasses: true };
export { GORDON_LOOK };

// The deserted floor for the opening story: no desks, no staff, a broken coffee machine.
export function introStage() {
  const s = sim.newGame();
  s.workers = [];
  for (const k of Object.keys(s.depts)) s.depts[k] = { unlocked: false, desks: 0 };
  s.ceo.mode = 'away';
  s.minute = 620;
  s.goals = [];
  s.breakdowns = [{ id: -1, kind: 'coffee', tx: COFFEE.tx, ty: COFFEE.ty }];
  s.staged = true;
  rebuildSolids(s);
  return s;
}

function makeActor(id, step) {
  const c = center(step.at[0], step.at[1]);
  return {
    id, actor: true, name: step.name || step.cast, look: { skin: '#e8b48f', hair: '#2a2230', style: 'short', shirt: '#6a8fc4', pants: '#3b3446', ...step.look },
    x: c.x, y: c.y, px: c.x, py: c.y, path: [], v: 0, dir: step.dir || 'down', flip: !!step.flip, dist: 0,
    mode: 'idle', carry: step.carry || null, bubble: null, stress: 0, slack: 0, flash: 0, typePhase: 0,
  };
}

export function createScene(script, st) {
  const cast = new Map();
  const touched = new Map(); // live worker -> what to restore
  let nextId = 9000;
  const sc = {
    st, done: false, balloon: null, caption: null, title: null, fade: 0, cam: null, fx: [],
    update, advance, skip,
  };
  const actor = (name) => cast.get(name) || st.ceo;
  const touch = (w) => { if (!w.actor && !touched.has(w)) touched.set(w, { mode: w.mode, bubble: w.bubble, dir: w.dir, flip: w.flip }); };

  function start(step) {
    if (step.all) { const subs = step.all.map(start); return (dt) => subs.map((f) => f(dt)).every(Boolean); }
    if (step.cast) {
      const a = makeActor(nextId++, step); cast.set(step.cast, a); (st.sceneActors ||= []).push(a);
      return () => true;
    }
    if (step.use) {
      const w = step.ceo ? st.ceo : st.workers.find((x) => x.dept === step.head && x.head && x.mode !== 'away' && !x.fired) || st.ceo;
      cast.set(step.use, w);
      return () => true;
    }
    if (step.walk) {
      const a = actor(step.walk); touch(a);
      const tiles = findPath(tileOf(a.x), tileOf(a.y), step.to[0], step.to[1]);
      a.path = tiles ? toWaypoints(tiles, { x: a.x, y: a.y }) : [center(step.to[0], step.to[1])];
      a.mode = 'walk';
      return (dt) => {
        a.px = a.x; a.py = a.y;
        if (!a.path.length) { a.mode = 'idle'; return true; }
        const tgt = a.path[0], dx = tgt.x - a.x, dy = tgt.y - a.y, d = Math.hypot(dx, dy), stp = WALK_SPEED * dt;
        if (d <= stp) { a.x = tgt.x; a.y = tgt.y; a.dist += d; a.path.shift(); }
        else {
          a.x += (dx / d) * stp; a.y += (dy / d) * stp; a.dist += stp;
          if (Math.abs(dx) > Math.abs(dy) * 0.9) { a.dir = 'side'; a.flip = dx < 0; } else a.dir = dy > 0 ? 'down' : 'up';
        }
        if (!a.path.length) { a.mode = 'idle'; return true; }
        return false;
      };
    }
    if (step.stash) { const a = actor(step.stash); if (!a.actor && !a.ceo) { touch(a); a.mode = 'away'; } return () => true; }
    if (step.face) { const a = actor(step.face); touch(a); a.dir = step.dir; a.flip = !!step.flip; return () => true; }
    if (step.carry) { const a = actor(step.carry); a.carry = step.item || null; return () => true; }
    if (step.hide) {
      const a = actor(step.hide);
      if (a.actor) { st.sceneActors.splice(st.sceneActors.indexOf(a), 1); cast.delete(step.hide); }
      return () => true;
    }
    if (step.pose) { const a = actor(step.pose); touch(a); a.mode = step.as === 'cheer' ? 'party' : 'idle'; return () => true; }
    if (step.emote) {
      const a = actor(step.emote); touch(a); a.bubble = { icon: step.icon, t: 99 };
      let left = step.d ?? 1.5;
      return (dt) => { left -= dt; if (left > 0) return false; a.bubble = null; return true; };
    }
    if (step.say != null) {
      const a = actor(step.say);
      sc.balloon = { who: a, name: a.actor ? a.name : a.ceo ? 'You' : a.name.split(' ')[0], text: step.text, shown: 0, full: false, closed: false, life: 7 + step.text.length * 0.06 };
      const b = sc.balloon;
      return (dt) => {
        b.shown = Math.min(b.text.length, b.shown + dt * 45);
        b.full = b.shown >= b.text.length;
        b.life -= dt;
        if (b.closed || b.life <= 0) { if (sc.balloon === b) sc.balloon = null; return true; }
        return false;
      };
    }
    if ('caption' in step) { sc.caption = step.caption; return () => true; }
    if ('title' in step) { sc.title = step.title ? { text: step.title, sub: step.sub || '' } : null; return () => true; }
    if (step.wait != null) { let left = step.wait; return (dt) => (left -= dt) <= 0; }
    if (step.cam != null) { sc.cam = step.cam * TILE + 8; return () => true; }
    if (step.fade) {
      const to = step.fade === 'out' ? 1 : 0, from = step.fade === 'out' ? 0 : 1, d = step.d || 1;
      let k = 0; sc.fade = from;
      return (dt) => { k = Math.min(1, k + dt / d); sc.fade = from + (to - from) * k; return k >= 1; };
    }
    if (step.sfx) { sc.fx.push({ sfx: step.sfx }); return () => true; }
    if (step.confetti) { const c = center(...step.confetti); sc.fx.push({ confetti: [c.x, c.y - 16] }); return () => true; }
    return () => true;
  }

  let i = 0, cur = null;
  function update(dt) {
    if (sc.done) return;
    let guard = 0;
    while (!sc.done && guard++ < 50) {
      if (!cur) {
        if (i >= script.length) { finish(); return; }
        cur = start(script[i++]);
      }
      if (cur(dt)) { cur = null; dt = 0; } else return;
    }
  }
  function advance() {
    const b = sc.balloon;
    if (!b) return;
    if (!b.full) { b.shown = b.text.length; b.full = true; } else b.closed = true;
  }
  function finish() {
    sc.done = true; sc.balloon = null; sc.title = null; sc.caption = null;
    delete st.sceneActors;
    for (const [w, o] of touched) Object.assign(w, o, { path: w.mode === 'walk' ? w.path : [] });
  }
  function skip() { if (!sc.done) finish(); }
  return sc;
}

// ---------------------------------------------------------------- the scenes
const NEW_TEAM = {
  MKT: 'Give me a wall of sticky notes and I will make this place famous.',
  HR: 'Happy people stay. I will make sure they are happy.',
  FIN: 'First job: find out where every dollar went. Every single one.',
  FAC: 'Coffee machine, printers, lights. Leave it to me.',
  RND: 'You keep the lights on. I will build what comes next.',
  SUP: 'Clients call, we answer. Every time.',
};
// Where a new head stands to say hello: on the walkway in front of their corner.
const TEAM_SPOT = { MKT: [6, 12], HR: [13, 12], FIN: [21, 12], FAC: [30, 7], RND: [40, 12], SUP: [40, 12], ENG: [5, 7], SALES: [23, 7] };
const zoneMid = (d) => { const r = ZONES[d].rect; return [Math.round((r.x0 + r.x1) / 2), r.y0]; };

export const SCENES = {
  intro: {
    title: 'The one-dollar office',
    script: () => [
      { fade: 'out', d: 0.01 }, { cam: 7 },
      { cast: 'gordon', name: 'Gordon Vale', look: GORDON_LOOK, at: [2, 4], dir: 'side' },
      { fade: 'in', d: 1.4 },
      { caption: 'Vale & Co. was the busiest little studio in the city.' }, { wait: 2.6 },
      { caption: 'Then, one Friday night, its CEO stayed late.' }, { wait: 1 },
      { emote: 'gordon', icon: '$', d: 1.6 },
      { say: 'gordon', text: 'Every last dollar. And not a soul here to notice.' },
      { carry: 'gordon', item: 'case' },
      { all: [{ cam: 13 }, { walk: 'gordon', to: [ELEVATOR_TILE.x, ELEVATOR_TILE.y + 1] }] },
      { face: 'gordon', dir: 'up' }, { wait: 0.6 },
      { caption: 'Gordon Vale emptied the company account and took the elevator down.' }, { wait: 1.6 },
      { hide: 'gordon' }, { sfx: 'click' }, { wait: 1 },
      { caption: 'Nobody has seen him since.' }, { wait: 2.2 },
      { fade: 'out', d: 1.2 }, { caption: null },
      { title: 'Three weeks later', sub: 'The floor sold for one dollar' }, { wait: 2.6 }, { title: null },
      { cast: 'you', name: 'You', look: CEO_LOOK, at: [ELEVATOR_TILE.x, ELEVATOR_TILE.y], dir: 'down' },
      { fade: 'in', d: 1 },
      { walk: 'you', to: [14, 6] },
      { emote: 'you', icon: '!', d: 1 },
      { say: 'you', text: 'One whole floor for one dollar. I can see why.' },
      { cast: 'priya', name: 'Priya', look: DEPTS.ENG.head.look, at: [3, 9] },
      { cast: 'marcus', name: 'Marcus', look: DEPTS.SALES.head.look, at: [24, 9] },
      { all: [{ walk: 'priya', to: [11, 7] }, { walk: 'marcus', to: [17, 7] }] },
      { face: 'priya', dir: 'side', flip: false }, { face: 'marcus', dir: 'side', flip: true }, { face: 'you', dir: 'down' },
      { say: 'priya', text: 'You bought this place? Priya. Engineering. Everyone else walked out.' },
      { say: 'marcus', text: 'Marcus, Sales. I stayed for the view. And the three months of pay Gordon owes me.' },
      { say: 'you', text: 'Then let us earn it back. Honest work, real clients, no secrets.' },
      { say: 'priya', text: 'We have twelve thousand dollars and a coffee machine that only makes smoke.' },
      { say: 'you', text: 'Then it is a start. Let us open the office.' },
      { all: [{ pose: 'you', as: 'cheer' }, { pose: 'priya', as: 'cheer' }, { pose: 'marcus', as: 'cheer' }] },
      { sfx: 'mission' }, { confetti: [14, 6] },
      { title: 'Corner Office', sub: 'Day 1' }, { wait: 2.8 },
      { fade: 'out', d: 1 },
    ],
  },
  firstShip: {
    title: 'First job shipped', live: true,
    script: () => [
      { use: 'eng', head: 'ENG' }, { use: 'you', ceo: true }, { cam: zoneMid('ENG')[0] },
      { title: 'First job shipped', sub: 'A paying client' }, { sfx: 'mission' }, { confetti: zoneMid('ENG') }, { wait: 1.6 }, { title: null },
      { emote: 'eng', icon: 'check', d: 0.8 },
      { say: 'eng', text: 'It is out the door, and the client actually paid. First time in months.' },
      { say: 'you', text: 'Gordon never shipped anything on time. Keep it up.' },
    ],
  },
  firstTen: {
    title: 'A perfect 10', live: true,
    script: () => [
      { use: 'sales', head: 'SALES' }, { use: 'eng', head: 'ENG' }, { cam: zoneMid('SALES')[0] },
      { title: 'A perfect 10', sub: 'The client loved it' }, { sfx: 'mission' }, { confetti: zoneMid('SALES') }, { wait: 1.6 }, { title: null },
      { all: [{ emote: 'sales', icon: 'heart', d: 1 }, { emote: 'eng', icon: 'heart', d: 1 }] },
      { say: 'sales', text: 'Ten out of ten! They are already asking what else we can build.' },
    ],
  },
  newTeam: {
    title: 'A new team moves in', live: true,
    script: (st, data = { dept: 'MKT' }) => {
      const d = data.dept, at = TEAM_SPOT[d] || [14, 7], h = DEPTS[d].head;
      return [
        { use: 'real', head: d }, { stash: 'real' }, { cam: at[0] },
        { cast: 'head', name: h.name.split(' ')[0], look: h.look, at, dir: 'down' },
        { title: `${DEPTS[d].name} is open`, sub: h.name }, { sfx: 'mission' }, { pose: 'head', as: 'cheer' }, { confetti: at }, { wait: 1.8 }, { title: null },
        { pose: 'head', as: 'stand' },
        { say: 'head', text: NEW_TEAM[d] || 'Glad to be here. Let us get to work.' },
      ];
    },
  },
  eastWing: {
    title: 'The East Wing', live: true,
    script: () => [
      { use: 'you', ceo: true }, { cam: 40 },
      { title: 'The East Wing', sub: 'Training, servers, two more teams' }, { sfx: 'mission' }, { confetti: [40, 9] }, { wait: 2 }, { title: null },
      { caption: 'Gordon kept this wing locked for years. Now the dust sheets are off.' }, { wait: 3 }, { caption: null },
    ],
  },
  secondFloor: {
    title: 'Going up', live: true,
    script: () => [
      { use: 'you', ceo: true }, { cam: 14 },
      { title: 'Going up', sub: 'The second floor is yours' }, { sfx: 'mission' }, { confetti: [14, 4] }, { wait: 2 }, { title: null },
      { caption: 'The building manager hands over a second key card. Gordon never once rode past 1F.' }, { wait: 3 },
      { caption: 'Upstairs: a boardroom, a food court, a lounge and four empty team pods.' }, { wait: 3 }, { caption: null },
      { say: 'you', text: 'One floor was a rescue. Two floors is a company.' },
    ],
  },
  finale: {
    title: 'The unicorn', live: true,
    script: (st) => [
      { use: 'you', ceo: true }, { cam: 14 },
      { title: 'Corner Office', sub: 'A billion-dollar company, if you believe the press' }, { sfx: 'mission' }, { confetti: [14, 6] }, { wait: 2.2 }, { title: null },
      { caption: 'The morning after the valuation, the elevator opens on a familiar face.' }, { wait: 2.6 }, { caption: null },
      { cast: 'gordon', name: 'Gordon Vale', look: GORDON_LOOK, at: [ELEVATOR_TILE.x, ELEVATOR_TILE.y], dir: 'down' },
      { walk: 'gordon', to: [14, 6] },
      { emote: 'you', icon: '!', d: 1 },
      { say: 'gordon', text: 'Hello, kid. Nice place. Last time I saw it, the plants were plastic and the payroll was fiction.' },
      ...(st && st.seen && st.seen.fraudCaught ? [{ say: 'gordon', text: 'About that postcard. I never went to Port Calloway. I sell sandwiches on Pier 9.' }] : [{ say: 'gordon', text: 'I run a sandwich stand on Pier 9 these days. Honest money. Small money.' }]),
      { say: 'gordon', text: 'I know where every dollar in this building used to hide. I could make sure nobody hides one again.' },
      { say: 'you', text: 'You want a job. At the company you nearly sank.' },
    ],
  },
  sale: {
    title: 'Sold', live: true,
    script: (st, d = { value: 150000 }) => [
      { use: 'you', ceo: true }, { cam: 5 },
      { caption: 'The buyers arrive at nine. By noon, Corner Office has a new owner.' }, { wait: 3 }, { caption: null },
      { title: 'Sold', sub: `$${Math.round(d.value).toLocaleString('en-US')}` }, { sfx: 'cash' }, { confetti: [5, 4] }, { wait: 2.4 }, { title: null },
      { say: 'you', text: 'Time to start again. Somewhere smaller. Somewhere with a corner.' },
      { fade: 1, d: 1.2 },
    ],
  },
  newOffice: {
    title: 'A new office', live: true,
    script: () => [
      { use: 'you', ceo: true }, { cam: 14 },
      { title: 'A new office', sub: 'Same elevator, new building' }, { wait: 2 }, { title: null },
      { caption: 'This time you bring what you learned. And a few friends.' }, { wait: 2.6 }, { caption: null },
      { say: 'you', text: 'Three desks again. Let\'s see how fast we can fill them.' },
    ],
  },
  fraudCaught: {
    title: 'Case closed', live: true,
    script: () => [
      { use: 'you', ceo: true }, { cam: 5 },
      { title: 'Case closed', sub: 'Your first fraud case' }, { sfx: 'mission' }, { wait: 1.8 }, { title: null },
      { caption: 'Clearing out the desk, you find a postcard tucked under the keyboard.' }, { wait: 2.6 },
      { caption: '"Greetings from Port Calloway. Keep the change. G.V."' }, { wait: 2.8 }, { caption: null },
      { emote: 'you', icon: '!', d: 1.2 },
      { say: 'you', text: 'Gordon. So you taught them the trick before you left. And you are still out there.' },
    ],
  },
  rival: {
    title: 'The competition', live: true,
    script: () => [
      { use: 'you', ceo: true }, { cam: 14 },
      { cast: 'victor', name: 'Victor Crane', look: VICTOR_LOOK, at: [ELEVATOR_TILE.x, ELEVATOR_TILE.y], dir: 'down' },
      { walk: 'victor', to: [14, 6] },
      { title: 'Crane & Partners', sub: 'Victor Crane, the competition' }, { wait: 1.8 }, { title: null },
      { emote: 'victor', icon: '$', d: 1 },
      { say: 'victor', text: 'So this is the famous one-dollar office. Cute. Enjoy it while the clients still call.' },
      { say: 'victor', text: 'Every job you leave on the table, I take. Every single one.' },
      { walk: 'victor', to: [ELEVATOR_TILE.x, ELEVATOR_TILE.y] }, { hide: 'victor' },
      { say: 'you', text: 'Noted, Victor. Race you to the top.' },
    ],
  },
  board: {
    title: 'Board meeting', live: true, repeat: true,
    script: (st, q = { n: 1, ok: true, earned: 12000, target: 12000 }) => [
      { cam: 22 },
      { cast: 'b1', name: 'Ms. Okoro', look: { skin: '#6e4428', hair: '#2a2230', style: 'bun', shirt: '#4a3f52', pants: '#2f3550', glasses: true }, at: [21, 2] },
      { cast: 'b2', name: 'Mr. Hale', look: { skin: '#f3d2b3', hair: '#c9c4cc', style: 'short', shirt: '#2f3550', pants: '#2f3550', tie: '#3f6fa8' }, at: [23, 2] },
      { cast: 'b3', name: 'Dr. Ines', look: { skin: '#e8b48f', hair: '#8a4a2a', style: 'long', shirt: '#5a7a6a', pants: '#3b3446' }, at: [24, 2] },
      { title: `Board meeting · Quarter ${q.n}`, sub: `${q.ok ? 'Target hit' : 'Target missed'}: $${Math.round(q.earned).toLocaleString('en-US')} of $${Math.round(q.target).toLocaleString('en-US')}` }, { wait: 1.8 }, { title: null },
      q.ok ? { all: [{ pose: 'b1', as: 'cheer' }, { emote: 'b2', icon: 'heart', d: 1 }] } : { all: [{ emote: 'b1', icon: 'angry', d: 1 }, { emote: 'b3', icon: 'sad', d: 1 }] },
      { pose: 'b1', as: 'stand' },
      { say: 'b2', text: q.ok ? 'Numbers like these keep the board very quiet. In a good way.' : 'We expected more this quarter. The board is watching.' },
      { say: q.ok ? 'b3' : 'b1', text: q.ok ? 'Bonus approved. Keep going.' : 'Next quarter, we need to see that target. Five points off your reputation.' },
    ],
  },
  investorDeal: {
    title: 'Money on the table', live: true,
    script: () => [
      { use: 'you', ceo: true }, { cam: 5 },
      { title: 'Money on the table', sub: 'Your first investor' }, { sfx: 'mission' }, { wait: 1.8 }, { title: null },
      { say: 'you', text: 'Someone believes in us. This time the money stays in the company.' },
    ],
  },
};
// The cutscenes in the order the Memories list shows them.
export const SCENE_ORDER = ['intro', 'firstShip', 'firstTen', 'newTeam', 'eastWing', 'investorDeal', 'fraudCaught', 'rival', 'secondFloor', 'finale', 'sale', 'newOffice', 'board'];

export function sceneFor(id, st, data) { return createScene(SCENES[id].script(st, data), st); }
export { ELEVATOR };
