// Boot, fixed-timestep loop, input, and glue between the sim, renderer and UI.
import { W, H, TILE, SIM_HZ, SAVE_KEY, OLD_SAVE_KEYS, WORK_END, WING_X } from './config.js';
import { played } from './played.js';
import * as sim from './sim.js';
import { render } from './render.js';
import * as ui from './ui.js';
import { initAudio, startMusic, sfx, setMuted, isMuted, setScene, setVolume, getVolumes } from './audio.js';
import { isSolid, ZONES, rebuildSolids } from './map.js';
import { sceneFor, introStage, SCENES } from './cutscene.js';
import { nearestWalkable } from './path.js';
import { DEPTS, LEGACY_PERKS } from './data.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const view = { selected: null, hover: null, particles: [], glow: 0, confirmFire: null, swapFrom: null, floor: 0, ceoFloor: 0 };
function setFloor(f) {
  if (!s || !s.floor2) f = 0;
  view.floor = f;
  for (const b of document.querySelectorAll('#floorSw button')) b.setAttribute('aria-pressed', String(Number(b.dataset.floor) === f));
  ui.labels(s, f);
}
document.getElementById('floorSw').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { setFloor(Number(b.dataset.floor)); sfx('tab'); } });
let s = null;
let R = 2;
let speed = 1, paused = true;
let started = false;
let demo = false; // title-screen attract mode: the office runs behind the menu
let quiet = false; // building a staged scene: ignore the sim's events

// ---------------------------------------------------------------- cutscenes
// One scene at a time. Milestone scenes wait in a queue and play before any
// modal; the sim is frozen while a scene runs.
let scene = null, sceneDone = null;
const sceneQueue = [];
const boardOn = () => { try { return localStorage.getItem('cornerOffice.board') !== 'off'; } catch { return true; } };
const scenesOn = () => { try { return localStorage.getItem('cornerOffice.scenes') !== 'off'; } catch { return true; } };
function milestone(id, data) {
  if (!s || s.seen[id] && id !== 'newTeam' && id !== 'board') return;
  s.seen[id] = id === 'newTeam' ? data.dept : id === 'board' ? data : true;
  if (id === 'board') { if (boardOn()) sceneQueue.push({ id, data }); return; }
  if (scenesOn()) sceneQueue.push({ id, data });
}
function playScene(id, data, done) {
  const live = !!SCENES[id].live;
  let st = s;
  if (!live) { quiet = true; try { st = introStage(); } finally { quiet = false; } }
  scene = sceneFor(id, st, data);
  sceneDone = () => { if (!live && s) rebuildSolids(s); if (done) done(); };
  view.selected = null;
  ui.closeModal();
  document.getElementById('scene').hidden = false;
  document.getElementById('view').classList.add('scene');
  requestAnimationFrame(() => document.getElementById('scene').classList.add('on'));
  initAudio();
}
let talkKey = '';
function drawScene() {
  const sc = scene;
  for (const f of sc.fx.splice(0)) { if (f.sfx) sfx(f.sfx); if (f.confetti) confetti(...f.confetti); }
  if (sc.cam != null && cam.max > 0) { const tx = Math.min(cam.max, Math.max(0, sc.cam - cam.vw / 2)); const nx = cam.x + (tx - cam.x) * 0.06; if (Math.abs(nx - cam.x) > 0.05) { cam.x = nx; placeCamera(); } }
  const cap = document.getElementById('sceneCap');
  if (cap.textContent !== (sc.caption || '')) cap.textContent = sc.caption || '';
  const ttl = document.getElementById('sceneTtl');
  const tk = sc.title ? sc.title.text + sc.title.sub : '';
  if (ttl.dataset.k !== tk) { ttl.dataset.k = tk; ttl.hidden = !sc.title; if (sc.title) { ttl.querySelector('h2').textContent = sc.title.text; ttl.querySelector('p').textContent = sc.title.sub; } }
  document.getElementById('sceneFade').style.opacity = sc.fade;
  const talk = document.getElementById('sceneTalk');
  const b = sc.balloon;
  if (!b) { if (talkKey) { talk.innerHTML = ''; talkKey = ''; } return; }
  const shown = b.text.slice(0, Math.floor(b.shown));
  const k = b.name + shown + b.full;
  if (k !== talkKey) { talkKey = k; talk.innerHTML = `<div class="talk"><b>${esc(b.name)}</b>${esc(shown)}${b.full ? '<i>▼</i>' : ''}</div>`; }
  const w = b.who, pos = w.mode === 'desk' ? sim.seatPx(w) : w;
  const el = talk.firstChild;
  const below = pos.y < 4 * TILE; // too close to the top bar: speak from below the feet
  el.classList.toggle('below', below);
  el.style.left = `${(pos.x / W) * 100}%`; el.style.top = `${((below ? pos.y + 6 : pos.y - 26) / H) * 100}%`;
}
function endScene() {
  scene = null; talkKey = '';
  document.getElementById('sceneTalk').innerHTML = '';
  const el = document.getElementById('scene');
  el.classList.remove('on'); el.hidden = true;
  document.getElementById('view').classList.remove('scene');
  document.getElementById('sceneFade').style.opacity = 0;
  const done = sceneDone; sceneDone = null;
  if (done) done();
}
document.getElementById('scene').addEventListener('click', (e) => { if (scene && !e.target.closest('.skip')) scene.advance(); });

// ---------------------------------------------------------------- persistence
function rawSave() {
  try { for (const k of [SAVE_KEY, ...OLD_SAVE_KEYS]) { const j = localStorage.getItem(k); if (j) return j; } return null; } catch { return null; }
}
function loadSave() {
  try { const j = rawSave(); return j ? sim.deserialize(j) : null; } catch { return null; }
}
function save() {
  if (!s) return;
  try { localStorage.setItem(SAVE_KEY, sim.serialize(s)); } catch { /* storage unavailable */ }
}
// Legacy lives outside the save and survives selling and new games.
const LEGACY_KEY = 'cornerOffice.legacy';
function loadLegacy() {
  try { const v = JSON.parse(localStorage.getItem(LEGACY_KEY) || 'null'); if (v && Array.isArray(v.perks)) return { points: v.points | 0, perks: v.perks, sold: v.sold | 0 }; } catch { /* ignore */ }
  return { points: 0, perks: [], sold: 0 };
}
function saveLegacy(lg) { try { localStorage.setItem(LEGACY_KEY, JSON.stringify(lg)); } catch { /* ignore */ } }
function clearSave() { try { for (const k of [SAVE_KEY, ...OLD_SAVE_KEYS]) localStorage.removeItem(k); } catch { /* ignore */ } }

// ---------------------------------------------------------------- sizing
// ---------------------------------------------------------------- camera
// The view always fills the whole stage. The dark wall bands at the top and
// bottom of the art are trimmed and the zoom is set by the stage height. While
// the East Wing is locked the camera keeps to the main floor (spare width shows
// the construction zone behind the temporary wall). When the floor is wider
// than the screen the camera pans: drag, scroll, arrow keys, and it follows the
// CEO when they walk near an edge.
const CROP_TOP = 6, CROP_BOT = 6;
const VIEW_H = H - CROP_TOP - CROP_BOT;
const MAIN_W = WING_X * TILE + 11; // main floor up to the temporary east wall
const cam = { x: 0, vw: W, scale: 1, max: 0 };
let fitKey = '';
function fit() {
  const stage = document.getElementById('stage');
  const r = stage.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  const sw = Math.max(1, r.width), sh = Math.max(1, r.height);
  const expanded = !!(s && s.expanded);
  // cover the stage (fill the height, or the width if the stage is wider than
  // the building), but never zoom in so far that less than 300px of floor shows
  const scale = Math.max(0.5, Math.max(sw / W, Math.min(sh / VIEW_H, sw / 300)));
  const vw = Math.min(W, sw / scale);
  cam.scale = scale; cam.vw = vw;
  cam.max = Math.max(0, (expanded ? W : MAIN_W) - vw);
  cam.x = Math.min(cam.max, Math.max(0, cam.x));
  R = Math.max(1, Math.ceil(scale * dpr));
  if (canvas.width !== W * R) { canvas.width = W * R; canvas.height = H * R; }
  const cssW = W * scale, cssH = H * scale;
  canvas.style.width = `${cssW}px`;
  canvas.style.height = `${cssH}px`;
  const v = document.getElementById('view');
  v.style.width = `${Math.min(sw, vw * scale)}px`;
  v.style.height = `${Math.min(sh, VIEW_H * scale)}px`;
  v.style.setProperty('--u', `${scale}px`);
  v.classList.toggle('pan', cam.max > 0);
  const lb = document.getElementById('labels');
  lb.style.width = `${cssW}px`; lb.style.height = `${cssH}px`;
  fitKey = `${expanded}`;
  placeCamera();
}
function placeCamera() {
  document.getElementById('world').style.transform =
    `translate(${-Math.round(cam.x * cam.scale)}px, ${-Math.round(CROP_TOP * cam.scale)}px)`;
  document.getElementById('panL').hidden = cam.x <= 0.5;
  document.getElementById('panR').hidden = cam.x >= cam.max - 0.5;
}
// edge arrows glide the camera; holding one keeps it moving
let edgeDir = 0;
for (const [id, dir] of [['panL', -1], ['panR', 1]]) {
  const b = document.getElementById(id);
  b.addEventListener('pointerdown', (e) => { e.preventDefault(); edgeDir = dir; });
  b.addEventListener('click', (e) => { if (e.detail === 0) panBy(dir * 80); });
}
window.addEventListener('pointerup', () => { edgeDir = 0; });
function panBy(dx) {
  const x = Math.min(cam.max, Math.max(0, cam.x + dx));
  if (x !== cam.x) { cam.x = x; placeCamera(); }
}
function followCeo(dt) {
  if (!s || cam.max <= 0 || s.ceo.mode !== 'walk') return;
  const c = s.ceo, margin = Math.min(110, cam.vw * 0.22);
  let target = cam.x;
  if (c.x < cam.x + margin) target = c.x - margin;
  else if (c.x > cam.x + cam.vw - margin) target = c.x - cam.vw + margin;
  if (Math.abs(target - cam.x) > 0.3) panBy((target - cam.x) * Math.min(1, dt * 4));
}
new ResizeObserver(fit).observe(document.getElementById('stage'));

// ---------------------------------------------------------------- sim events
sim.on((type, d) => {
  if (demo || quiet) return;
  switch (type) {
    case 'caught':
      sfx('caught');
      floatText(sim.seatPx(d).x, sim.seatPx(d).y - 34, 'CAUGHT!', '#ff8a6a');
      break;
    case 'review': {
      const z = ZONES.ENG;
      sfx(d.score >= 4 ? 'cash' : 'bad');
      ui.logEvent(s.day, sim.fmtTime(s.minute), `<b>${esc(d.contract.name)}</b> for ${esc(d.client)}: ${d.score}/10, +${sim.money(d.pay)}`, d.score >= 6 ? 'good' : 'bad');
      floatText((z.rect.x0 + z.rect.x1 + 1) * TILE / 2, z.rect.y0 * TILE + 4, `${d.score}/10  +${sim.money(d.pay)}`, d.score >= 8 ? '#f2c94c' : d.score <= 4 ? '#ff8a6a' : '#e9e4da');
      if (s.depts.SALES.unlocked) { view.gongAt = t; if (d.score >= 6) setTimeout(() => sfx('gong'), 350); }
      if (d.score >= 8) confetti((z.rect.x0 + z.rect.x1 + 1) * TILE / 2, z.rect.y0 * TILE + 10);
      queueModal(ui.reviewHTML(d), d.score >= 8 ? 'mission' : null);
      milestone('firstShip');
      if (d.score >= 10) milestone('firstTen');
      break;
    }
    case 'goal': sfx('fix'); note(`Goal done: <b>${esc(d.text)}</b>`, 'good'); break;
    case 'perfectDay': break;
    case 'trend': note(`New week: <b>${esc(d.hot)}</b> jobs are hot, <b>${esc(d.cold)}</b> jobs are out of fashion.`, 'info', 6000); break;
    case 'offer': if (ui.currentTab() !== 'contracts') sfx('click'); break;
    case 'toast': note(esc(d.text), d.kind); if (d.kind === 'bad') sfx('bad'); break;
    case 'breakdown':
      sfx('alert');
      note(d.kind === 'power' ? 'Power cut! Screens are dark and nobody can work. Fix the <b>breaker</b> in the workshop, or wait it out.'
        : d.kind === 'coffee' ? 'The <b>coffee machine</b> broke. Breaks will not recharge anyone. Click it to fix it.'
        : d.kind === 'server' ? 'A <b>server</b> crashed. Engineering and R&D slow down. Click the rack to fix it.'
          : `The <b>${DEPTS[d.dept].name} printer</b> jammed. That team works slower. Click it to fix it.`, 'event');
      break;
    case 'fixed': sfx('fix'); floatText(d.b.tx * TILE + 8, d.b.ty * TILE - 10, 'FIXED', '#9fe0b0'); break;
    case 'investor': milestone('investorDeal'); sfx('cash'); note(`The investor loved the pitch. <b>+${sim.money(d.bonus)}</b>`, 'good'); floatText(4 * TILE + 8, 4 * TILE, `+${sim.money(d.bonus)}`, '#f2c94c'); break;
    case 'alert': sfx('alert'); break;
    case 'auditFound': sfx('alert'); note(`The audit points at <b>${esc(d.name)}</b>. Click the red <b>?</b> and confront them.`, 'event', 7000); break;
    case 'rival': milestone('rival'); break;
    case 'floor2': sfx('mission'); note('The <b>second floor</b> is yours. Ride up with the 2F button, and rent team pods in the Hire tab.', 'event', 7000); milestone('secondFloor'); break;
    case 'pod': sfx('cash'); note(`<b>${DEPTS[d.dept].name}</b> moved into a pod upstairs. 3 new desks, room for 12.`, 'good'); break;
    case 'board': milestone('board', d); break;
    case 'event': sfx(d.kind === 'drill' ? 'alarm' : d.kind === 'holiday' ? 'party' : 'alert'); note(esc(d.text), 'event', 6000); break;
    case 'fraudSolved': sfx('mission'); if (d.first) milestone('fraudCaught'); break;
    case 'mission': sfx('mission'); note(`Mission complete: <b>${esc(d.title)}</b>`, 'event', 5000); break;
    case 'hired': sfx('hire'); note(`<b>${esc(d.name)}</b> joined ${DEPTS[d.dept].name}.`, 'info'); break;
    case 'unlocked': milestone('newTeam', { dept: d }); sfx('mission'); note(`<b>${DEPTS[d].name}</b> is open. ${esc(DEPTS[d].head.name)} is on the way up.`, 'event'); break;
    case 'promoReady': sfx('click'); note(`<b>${esc(d.name)}</b> is ready for a promotion.`, 'info'); break;
    case 'promoted': sfx('promote'); note(`<b>${esc(d.name)}</b> is now ${esc(d.title)}.`, 'good'); floatText(d.x, d.y - 30, 'PROMOTED', '#f2c94c'); break;
    case 'trained': sfx('fix'); note(`<b>${esc(d.name)}</b> finished training.`, 'good'); break;
    case 'tech': sfx('tech'); note(`Research complete: <b>${esc(d.name)}</b>.`, 'event'); break;
    case 'expanded': sfx('mission'); note('The <b>East Wing</b> is open. Unlock R&D and Support in the Office tab.', 'event', 6000); confetti(41 * TILE, 9 * TILE); fit(); milestone('eastWing'); break;
    case 'decision': sfx('alert'); break;
    case 'dayEnd':
      if (s.phase === 'over') { clearSave(); modalQueue.length = 0; ui.modal(ui.overHTML(s)); sfx('bad'); } else queueModal(ui.summaryHTML(d), d.perfect ? 'mission' : null);
      break;
    case 'won': milestone('finale'); queueModal(ui.wonHTML(s), 'mission'); break;
    default: break;
  }
});

function note(html, kind = 'good', ms) {
  ui.toast(html, kind, ms);
  if (s && kind !== 'info') ui.logEvent(s.day, sim.fmtTime(s.minute), html, kind);
}
const esc = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function floatText(x, y, text, color) { view.particles.push({ x, y, vy: -9, life: 1.8, text, color }); }
function confetti(x, y) {
  const cols = ['#e8603c', '#f2c94c', '#6a9fd8', '#5fd38c', '#d9746a'];
  sfx('pop');
  for (let i = 0; i < 26; i++) view.particles.push({ x, y, vx: (Math.random() - 0.5) * 70, vy: -30 - Math.random() * 40, g: 90, life: 1.2 + Math.random() * 0.6, color: cols[i % 5], size: 1 + (i % 2) });
}

// ---------------------------------------------------------------- loop
let last = performance.now(), acc = 0, t = 0, uiTimer = 0;
const STEP = 1 / SIM_HZ;
const modalQueue = []; // { html, sfx } shown in order when no other modal is open
function queueModal(html, sound) { modalQueue.push({ html, sfx: sound }); }
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  t += dt;
  if (scene) { scene.update(dt); if (scene.done) endScene(); }
  const running = !scene && s && s.phase === 'day' && (demo || (started && !paused && !ui.modalOpen()));
  if (running) {
    acc += dt;
    while (acc >= STEP) {
      for (let i = 0; i < speed && s.phase === 'day'; i++) sim.tick(s, STEP);
      acc -= STEP;
    }
  } else acc = 0;
  for (const p of view.particles) {
    p.life -= dt;
    if (p.vx) p.x += p.vx * dt;
    if (p.vy) p.y += p.vy * dt;
    if (p.g) p.vy += p.g * dt;
  }
  view.particles = view.particles.filter((p) => p.life > 0);
  if (s) {
    if (fitKey !== `${!!s.expanded}`) fit();
    // the camera follows the CEO between floors
    if (!scene) { const cf = s.ceo.y >= H ? 1 : 0; if (cf !== view.ceoFloor) { view.ceoFloor = cf; setFloor(cf); } }
    if (scene) drawScene(); else if (edgeDir) panBy(edgeDir * 260 * dt); else followCeo(dt);
    view.glow = s.minute > WORK_END - 60 ? Math.min(1, (s.minute - (WORK_END - 60)) / 90) : 0;
    if (!demo && started && !scene && !ui.modalOpen()) {
      // One modal at a time: milestone scenes first, then a pending decision, then reviews, then the day summary.
      if (sceneQueue.length) { const q = sceneQueue.shift(); playScene(q.id, q.data); }
      else if (s.decision && s.phase === 'day') { ui.modal(ui.decisionHTML(s.decision)); sfx('open'); }
      else if (modalQueue.length) { const m = modalQueue.shift(); ui.modal(m.html); sfx(m.sfx || 'open'); }
    }
    if (scene && view.floor) setFloor(0);
    render(ctx, scene ? scene.st : s, running ? acc / STEP : 1, R, t, view);
    soundWatch(running);
    ui.hud(s);
    uiTimer -= dt;
    if (uiTimer <= 0) { uiTimer = 0.25; refresh(); }
  }
  requestAnimationFrame(frame);
}

// Office ambience and sounds that follow state changes rather than sim events.
let prevSound = null, sceneTimer = 0;
function soundWatch(running) {
  const st = s;
  const now = { ride: st.ceo.mode === 'ride', party: !!st.party, dusk: st.minute >= WORK_END, day: st.day };
  if (prevSound && !demo && started && !scene) {
    if (prevSound.ride && !now.ride) sfx('ding');
    if (!prevSound.party && now.party) sfx('party');
    if (!prevSound.dusk && now.dusk && st.phase === 'day') sfx('dusk');
    if (prevSound.day !== now.day) sfx('day');
  }
  prevSound = now;
  sceneTimer -= 1 / 60;
  if (sceneTimer > 0) return;
  sceneTimer = 0.2;
  const live = !demo && started && !scene && st.phase === 'day';
  const music = !live ? 'title' : st.party ? 'party' : st.minute >= WORK_END - 90 ? 'evening' : 'day';
  const here = st.workers.filter((w) => w.mode !== 'away' && !w.fired);
  setScene({
    on: live,
    music,
    paused: live && !running,
    typing: running ? here.filter((w) => w.mode === 'desk' && !(w.slack > 0) && !(w.eatDesk > 0)).length : 0,
    people: running ? here.length : 0,
    walking: running && st.ceo.mode === 'walk' && st.ceo.path && st.ceo.path.length > 0,
    night: st.minute > WORK_END - 10,
    power: live && st.breakdowns.some((b) => b.kind === 'power'),
    drill: running && !!(st.event && st.event.kind === 'drill' && st.event.started),
    party: running && !!st.party,
    speed,
  });
}

function refresh() { document.getElementById('floorSw').hidden = !(s && s.floor2); ui.panel(s); ui.labels(s, view.floor); ui.card(s, view.selected, view.confirmFire, view.swapFrom); }

// ---------------------------------------------------------------- input
function toWorld(e) {
  const r = canvas.getBoundingClientRect();
  return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H + (view.floor ? H : 0) };
}
function personAt(p) {
  let best = null, by = -1;
  for (const w of s.workers) {
    if (w.mode === 'away' || w.mode === 'ride') continue;
    const seated = w.mode === 'desk' || w.mode === 'train';
    const pos = w.mode === 'desk' ? sim.seatPx(w) : w;
    const top = seated ? pos.y - 18 : pos.y - 20;
    if (p.x >= pos.x - 7 && p.x <= pos.x + 7 && p.y >= top && p.y <= pos.y + 3 && pos.y > by) { best = w; by = pos.y; }
  }
  return best;
}
canvas.addEventListener('pointermove', (e) => {
  if (!s) return;
  const p = toWorld(e);
  const w = personAt(p);
  view.hover = w ? w.id : null;
  const b = s.breakdowns.find((x) => Math.floor(p.x / TILE) === x.tx && Math.abs(Math.floor(p.y / TILE) - x.ty) <= 1);
  canvas.style.cursor = w || b ? 'pointer' : 'crosshair';
});
canvas.addEventListener('pointerleave', () => { view.hover = null; });
// drag to look around when the floor is wider than the screen
let drag = null, dragged = false;
canvas.addEventListener('pointerdown', (e) => {
  dragged = false;
  if (cam.max > 0 && e.button === 0) drag = { x: e.clientX, cam: cam.x, id: e.pointerId };
});
window.addEventListener('pointermove', (e) => {
  if (!drag || e.pointerId !== drag.id) return;
  const dx = e.clientX - drag.x;
  if (!dragged && Math.abs(dx) > 6) { dragged = true; document.getElementById('view').classList.add('dragging'); }
  if (dragged) { cam.x = drag.cam; panBy(-dx / cam.scale); }
});
window.addEventListener('pointerup', () => { drag = null; document.getElementById('view').classList.remove('dragging'); });
canvas.addEventListener('wheel', (e) => {
  if (cam.max <= 0) return;
  e.preventDefault();
  panBy((Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) / cam.scale);
}, { passive: false });
canvas.addEventListener('click', (e) => {
  if (scene) { scene.advance(); return; }
  if (!s || !started || demo) return;
  if (dragged) { dragged = false; return; }
  initAudio();
  const p = toWorld(e);
  const w = personAt(p);
  if (w && view.swapFrom != null && w.id !== view.swapFrom) {
    const a = s.workers.find((x) => x.id === view.swapFrom);
    if (a && a.dept === w.dept && sim.swapSeats(s, a.id, w.id)) { sfx('hire'); note(`<b>${esc(a.name)}</b> and <b>${esc(w.name)}</b> swapped desks.`, 'info'); }
    else { sfx('deny'); note('Pick someone from the same team to swap with.', 'info'); }
    view.swapFrom = null; refresh(); return;
  }
  if (w) { select(w.id); return; }
  const tx = Math.floor(p.x / TILE), ty = Math.floor(p.y / TILE);
  const b = s.breakdowns.find((x) => tx === x.tx && Math.abs(ty - x.ty) <= 1);
  if (b) { sim.ceoFix(s, b); sfx('click'); return; }
  view.selected = null; view.confirmFire = null;
  const dest = isSolid(tx, ty) ? nearestWalkable(tx, ty) : { x: tx, y: ty };
  if (dest && sim.ceoWalk(s, dest.x, dest.y)) {
    view.particles.push({ x: dest.x * TILE + 7, y: dest.y * TILE + 10, life: 0.5, color: '#f2c94c', size: 2 });
  }
});

function setSpeed(v) {
  if (v === 0) paused = !paused; else { speed = v; paused = false; }
  ui.speedButtons(speed, paused);
}
document.querySelector('.speed').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-speed]');
  if (b) { initAudio(); setSpeed(Number(b.dataset.speed)); }
});
document.getElementById('mute').addEventListener('click', toggleMute);
function toggleMute() {
  initAudio();
  setMuted(!isMuted());
  document.getElementById('mute').textContent = isMuted() ? 'Sound off' : 'Sound on';
  try { localStorage.setItem('cornerOffice.muted', isMuted() ? '1' : '0'); } catch { /* ignore */ }
}
document.querySelector('.tabs').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-tab]');
  if (b && s) { ui.setTab(b.dataset.tab); ui.panel(s); sfx('tab'); }
});
window.addEventListener('keydown', (e) => {
  if (e.target.closest && e.target.closest('input,textarea')) return;
  if (scene) {
    if (e.key === 'Escape') scene.skip();
    else if (e.code === 'Space' || e.key === 'Enter') { e.preventDefault(); scene.advance(); }
    return;
  }
  if (ui.modalOpen() || !started) return;
  if (e.code === 'Space') { e.preventDefault(); setSpeed(0); }
  else if (e.key === '1') setSpeed(1);
  else if (e.key === '2') setSpeed(2);
  else if (e.key === '3') setSpeed(4);
  else if (e.key === 'm' || e.key === 'M') toggleMute();
  else if (e.key === 'PageUp') { e.preventDefault(); setFloor(1); }
  else if (e.key === 'PageDown') { e.preventDefault(); setFloor(0); }
  else if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') panBy(-40);
  else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') panBy(40);
  else if (e.key === 'Escape') { view.selected = null; view.confirmFire = null; }
  else if (e.key === 'Enter' && e.target.matches && e.target.matches('[role=button][data-act]')) e.target.click();
});
function select(id) { view.selected = id; view.confirmFire = null; sfx('click'); ui.card(s, view.selected, view.confirmFire); }

// All buttons rendered into panels, labels, cards and modals use data-act.
// pointerdown keeps clicks reliable while panels refresh; click covers keyboard use.
let lastAct = 0;
const SPEND = new Set(['desk', 'unlock', 'upgrade', 'expand', 'floor2', 'pod', 'tech', 'accept', 'train']);
document.addEventListener('input', (e) => {
  const r = e.target.closest && e.target.closest('input[data-vol]');
  if (!r) return;
  initAudio(); setVolume(r.dataset.vol, Number(r.value) / 100);
  const o = r.parentElement.querySelector('output'); if (o) o.textContent = r.value;
});
document.addEventListener('change', (e) => { if (e.target.closest && e.target.closest('input[data-vol="sfx"]')) sfx('coin'); });
function onAct(e) {
  const b = e.target.closest('[data-act]');
  if (!b || b.disabled) return;
  if (e.type === 'click' && performance.now() - lastAct < 400) return;
  if (e.type === 'pointerdown') { if (e.button !== 0) return; lastAct = performance.now(); }
  initAudio();
  const id = Number(b.dataset.id), d = b.dataset.d;
  let ok = true;
  const act = b.dataset.act;
  if (act !== 'fire') view.confirmFire = null;
  switch (act) {
    case 'promote': ok = sim.promote(s, id); break;
    case 'train': ok = sim.train(s, id); if (ok) note('Off to the training room.', 'info'); break;
    case 'policy': ok = sim.togglePolicy(s, b.dataset.id); break;
    case 'tech': ok = sim.research(s, b.dataset.id); break;
    case 'expand': ok = sim.expandWing(s); break;
    case 'floor2': ok = sim.buyFloor2(s); break;
    case 'pod': ok = sim.buyPod(s, d); break;
    case 'filter': ui.setStaffFilter(b.dataset.id); break;
    case 'tab': ui.setTab(b.dataset.id); break;
    case 'select': select(id); refresh(); return;
    case 'decide': ui.closeModal(); sim.decide(s, id); sfx('click'); refresh(); return;
    case 'accept': ok = sim.acceptOffer(s, id, ui.focusFor(id)); if (ok) note(`Job accepted: ${ui.focusFor(id) === 'balanced' ? 'a balanced build' : ui.focusFor(id) === 'rush' ? 'rush it out' : 'polish it'}.`, 'info'); break;
    case 'focus': ui.setFocus(id, d); sfx('click'); refresh(); return;
    case 'decline': sim.declineOffer(s, id); break;
    case 'hire': ok = sim.hire(s, d, id); break;
    case 'desk': ok = sim.buyDesk(s, d); break;
    case 'unlock': ok = sim.unlockDept(s, d); break;
    case 'upgrade': ok = sim.buyUpgrade(s, b.dataset.id); if (ok) ui.toast('Upgrade installed.', 'good'); break;
    case 'praise': ok = sim.praise(s, id); break;
    case 'fire':
      if (view.confirmFire !== id) { view.confirmFire = id; break; }
      ok = sim.fire(s, id); view.confirmFire = null; if (ok) { view.selected = null; sfx('fired'); refresh(); return; } break;
    case 'close': view.selected = null; view.swapFrom = null; break;
    case 'swap': view.swapFrom = view.swapFrom === id ? null : id; if (view.swapFrom != null) note('Now click a teammate to swap desks with.', 'info'); refresh(); return;
    case 'audit': ok = sim.runAudit(s); if (ok) note('Finance is auditing the books. Results by closing time.', 'info'); break;
    case 'confront': ok = sim.confront(s, id); if (ok) view.selected = null; break;
    case 'start': case 'newgame': demo = false; started = false; if (loadLegacy().sold) { ui.closeModal(); newCompany(); } else playScene('intro', null, newCompany); return;
    case 'sell': if (s && sim.canSell(s)) { const v = sim.companyValue(s); ui.modal(ui.sellHTML(v, sim.legacyFromValue(v))); } return;
    case 'sell-yes': {
      const r = sim.sellCompany(s);
      if (!r) return;
      const lg = loadLegacy(); lg.points += r.points; lg.sold++; saveLegacy(lg);
      clearSave(); started = false; modalQueue.length = 0; sceneQueue.length = 0;
      ui.closeModal(); sfx('cash');
      playScene('sale', { value: r.value }, () => ui.modal(ui.legacyHTML(loadLegacy())));
      return;
    }
    case 'legacy': ui.modal(ui.legacyHTML(loadLegacy())); return;
    case 'perk': {
      const lg = loadLegacy(), p = LEGACY_PERKS.find((x) => x.id === b.dataset.id);
      if (p && !lg.perks.includes(p.id) && lg.points >= p.cost) { lg.points -= p.cost; lg.perks.push(p.id); saveLegacy(lg); sfx('cash'); }
      ui.modal(ui.legacyHTML(lg)); return;
    }
    case 'legacy-start': demo = false; started = false; ui.closeModal(); newCompany(); return;
    case 'scene-skip': if (scene) scene.skip(); return;
    case 'settings': if (s && !scene) { ui.modal(ui.settingsHTML(s, scenesOn(), started, boardOn(), getVolumes())); } return;
    case 'scenes-toggle': try { localStorage.setItem('cornerOffice.scenes', scenesOn() ? 'off' : 'on'); } catch { /* ignore */ } ui.modal(ui.settingsHTML(s, scenesOn(), started, boardOn(), getVolumes())); return;
    case 'board-toggle': try { localStorage.setItem('cornerOffice.board', boardOn() ? 'off' : 'on'); } catch { /* ignore */ } ui.modal(ui.settingsHTML(s, scenesOn(), started, boardOn(), getVolumes())); return;
    case 'replay': {
      const id = b.dataset.id;
      if (!SCENES[id]) return;
      if (!started) { playScene(id, null, () => ui.modal(ui.titleHTML(peekSave(), loadLegacy()))); return; }
      playScene(id, id === 'newTeam' ? { dept: s.seen.newTeam } : id === 'board' ? s.seen.board : null);
      return;
    }
    case 'newgame-confirm': ui.modal(ui.confirmHTML()); return;
    case 'back-title': ui.modal(ui.titleHTML(peekSave(), loadLegacy())); return;
    case 'continue': continueCompany(); return;
    case 'nextday': ui.closeModal(); sim.nextDay(s); save(); return;
    case 'close-modal': ui.closeModal(); return;
    default: return;
  }
  sfx(!ok ? 'deny' : SPEND.has(act) ? 'coin' : 'click');
  refresh();
}
document.addEventListener('pointerdown', onAct);
// browsers only allow sound after the first click or key press; start the soundtrack then
const wake = () => { initAudio(); window.removeEventListener('pointerdown', wake); window.removeEventListener('keydown', wake); };
window.addEventListener('pointerdown', wake); window.addEventListener('keydown', wake);
document.addEventListener('click', onAct);

// ---------------------------------------------------------------- start
function peekSave() { try { const j = rawSave(); return j ? JSON.parse(j) : null; } catch { return null; } }

function begin() {
  demo = false;
  played(); // counts one player on game.brainmelter.org, nowhere else
  started = true; paused = false; speed = 1;
  ui.speedButtons(speed, paused);
  ui.closeModal();
  initAudio(); startMusic();
  try { if (localStorage.getItem('cornerOffice.muted') === '1' && !isMuted()) toggleMute(); } catch { /* ignore */ }
}
function newCompany() {
  clearSave();
  const lg = loadLegacy();
  s = sim.newGame({ perks: lg.perks });
  s.seen.intro = true;
  if (lg.sold) { s.seen.newOffice = true; sceneQueue.length = 0; }
  sceneQueue.length = 0;
  view.selected = null; view.particles = []; view.confirmFire = null;
  ui.clearLog();
  modalQueue.length = 0;
  save();
  ui.setTab('goals');
  begin();
  ui.toast('Welcome, CEO. Your first mission is in the Goals tab: walk over to Engineering.', 'event', 6000);
  if (lg.sold && scenesOn()) sceneQueue.push({ id: 'newOffice' });
}
function continueCompany() {
  s = loadSave() || sim.newGame();
  modalQueue.length = 0; sceneQueue.length = 0;
  begin();
}

function boot(hotData) {
  fit();
  let restored = null;
  if (hotData && hotData.save) { try { restored = sim.deserialize(hotData.save); } catch { restored = null; } }
  ui.speedButtons(speed, true);
  if (restored) { s = restored; begin(); }
  else {
    demo = true;
    s = sim.newGame();
    for (let i = 0; i < 1700; i++) sim.tick(s, STEP); // fast-forward so people are at their desks
    ui.modal(ui.titleHTML(peekSave(), loadLegacy()));
  }
  requestAnimationFrame(frame);
}

window.claude?.hot?.snapshot?.(() => (s && started ? { save: sim.serialize(s) } : {}));
if (window.claude?.hot?.ready) window.claude.hot.ready(boot); else boot(window.claude?.hot?.data ?? {});

// Local debugging hook (dev server only).
if (location.hostname === 'localhost') window.__game = { state: () => s, sim };
