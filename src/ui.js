// DOM interface: HUD, side panel tabs, worker card, toasts, modals, zone labels.
import { SPECIAL_TRAITS, LEGACY_PERKS } from './data.js';
import { DEPTS, DEPT_KEYS, UPGRADES, MISSIONS, STAFF_TRAITS, POLICIES, TECH, FOCUS, FOCUS_KEYS, DAILY_GOALS } from './data.js';
import { ZONES } from './map.js';
import { TILE, W, H, WING_X, EXPAND_COST, COLS, FLOOR2_COST, FLOOR2_RENT, POD_COST, BANKRUPT_AT } from './config.js';
import {
  fmtTime, money, staffCount, deskCost, hasHead, payrollOf, xpNeed, activeCap, trainCost, canTrain, canResearch, AUDIT_COST, friendsOf, rivalsOf, deskCap, canBuyPod, companyValue, canSell, legacyFromValue, SELL_AT,
} from './sim.js';

const $ = (id) => document.getElementById(id);
const esc = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const stars = (n) => '★'.repeat(n) + '☆'.repeat(5 - n);
const traitOf = (id) => STAFF_TRAITS.find((t) => t.id === id) || SPECIAL_TRAITS.find((t) => t.id === id) || { name: '', desc: '' };
const traitName = (id) => traitOf(id).name;
const traitDesc = (id) => traitOf(id).desc;

let tab = 'goals';
let lastPanel = '';
let lastLabels = '';
let lastCard = '';
const log = []; // recent notable events, newest first
export function logEvent(day, time, text, kind) { log.unshift({ day, time, text, kind }); if (log.length > 12) log.pop(); }
export function clearLog() { log.length = 0; }
let staffFilter = 'all';
export function setStaffFilter(f) { staffFilter = f; lastPanel = ''; }

export function setTab(t) {
  tab = t;
  document.querySelectorAll('.tabs button').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === t)));
  lastPanel = '';
}
export const currentTab = () => tab;

export function hud(s) {
  $('hDay').textContent = s.day;
  $('hTime').textContent = fmtTime(s.minute);
  $('hCash').textContent = money(s.cash);
  const risk = cashRisk(s);
  $('hCash').dataset.risk = risk;
  $('hRep').textContent = Math.floor(s.rep);
  const people = s.workers.filter((w) => !w.fired);
  $('hStaff').textContent = people.length;
  const m = people.length ? Math.round(people.reduce((a, w) => a + w.morale, 0) / people.length) : 0;
  const hm = $('hMorale');
  hm.textContent = m;
  hm.style.color = m < 40 ? '#ff8a7a' : m > 70 ? '#9fe0b0' : '';
  const last = s.history[s.history.length - 1];
  const hn = $('hNet');
  hn.textContent = last ? `${last.net >= 0 ? '+' : ''}${money(last.net)}` : '';
  $('hNetBox').hidden = !last;
  hn.style.color = last && last.net < 0 ? '#ff8a7a' : '#9fe0b0';
  const st = $('hStreakBox');
  if (st) { st.hidden = !(s.streak >= 2); $('hStreak').textContent = `×${s.streak}`; }
}

// Small inline icons (no emoji, no image files).
const svg = (body, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 16 16" aria-hidden="true">${body}</svg>`;
export const ICON = {
  check: svg('<circle cx="8" cy="8" r="7" fill="currentColor"/><path d="M4.5 8.2l2.3 2.3 4.7-4.9" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>', 'good'),
  ring: svg('<circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" stroke-width="2"/>', 'mute'),
  alert: svg('<path d="M8 1.5L15 14H1z" fill="currentColor"/><path d="M8 6v4" stroke="#fff" stroke-width="2" stroke-linecap="round"/><circle cx="8" cy="12" r="1" fill="#fff"/>', 'bad'),
  info: svg('<circle cx="8" cy="8" r="7" fill="currentColor"/><path d="M8 7.5v4" stroke="#fff" stroke-width="2" stroke-linecap="round"/><circle cx="8" cy="4.8" r="1.1" fill="#fff"/>', 'info'),
  star: svg('<path d="M8 1l2.1 4.5 4.9.6-3.6 3.4.9 4.9L8 12l-4.3 2.4.9-4.9L1 6.1l4.9-.6z" fill="currentColor"/>', 'gold'),
  cross: svg('<circle cx="8" cy="8" r="7" fill="currentColor"/><path d="M5.5 5.5l5 5m0-5l-5 5" stroke="#fff" stroke-width="2" stroke-linecap="round"/>', 'bad'),
};
const TOAST_ICON = { good: 'check', bad: 'alert', info: 'info', event: 'star' };

export function speedButtons(speed, paused) {
  for (const v of [0, 1, 2, 4]) $(`sp${v}`).setAttribute('aria-pressed', String(paused ? v === 0 : v === speed));
}

// ---------------------------------------------------------------- panel
export function panel(s) {
  const html = tab === 'goals' ? goals(s) : tab === 'contracts' ? contracts(s) : tab === 'staff' ? staffTab(s)
    : tab === 'hire' ? hireTab(s) : tab === 'tech' ? techTab(s) : office(s);
  if (html !== lastPanel) {
    const el = $('panel');
    const keep = el.scrollTop;
    el.innerHTML = html; lastPanel = html;
    el.scrollTop = keep;
  }
  setDot('tab-contracts', 'Jobs', s.offers.length);
  setDot('tab-staff', 'Staff', s.workers.filter((w) => w.promoReady && !w.fired).length);
  setDot('tab-tech', 'Tech', s.depts.RND.unlocked ? TECH.filter((t) => canResearch(s, t.id)).length : 0);
}
function setDot(id, label, n) {
  const want = `${label}${n ? `<span class="dot">${n}</span>` : ''}`;
  const el = $(id);
  if (el.innerHTML !== want) el.innerHTML = want;
}
const sinceDay = (q) => q.startDay + 4;

function sparkline(hist) {
  if (hist.length < 2) return '<p class="hint">Your cash history appears after the first day.</p>';
  const w = 300, h = 60, vals = hist.map((x) => x.cash);
  const lo = Math.min(0, ...vals), hi = Math.max(...vals, 1);
  const X = (i) => (i / (vals.length - 1)) * (w - 4) + 2, Y = (v) => h - 4 - ((v - lo) / (hi - lo || 1)) * (h - 8);
  const pts = vals.map((v, i) => `${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join(' ');
  const zero = lo < 0 ? `<line x1="0" x2="${w}" y1="${Y(0)}" y2="${Y(0)}" stroke="#c8443a" stroke-dasharray="3 3"/>` : '';
  const bars = hist.map((x, i) => `<rect x="${X(i) - 2}" y="${x.net >= 0 ? h - 2 - Math.min(14, x.net / 800) : h - 2}" width="4" height="${Math.max(1, Math.min(14, Math.abs(x.net) / 800))}" fill="${x.net >= 0 ? '#4f9a6a' : '#c8443a'}" opacity=".55"/>`).join('');
  return `<svg class="spark" viewBox="0 0 ${w} ${h}" role="img" aria-label="Cash over the last ${vals.length} days, now ${money(vals[vals.length - 1])}">${zero}${bars}<polyline points="${pts}" fill="none" stroke="#e8603c" stroke-width="2"/><circle cx="${X(vals.length - 1)}" cy="${Y(vals[vals.length - 1])}" r="3" fill="#e8603c"/></svg>`;
}

function goals(s) {
  const m = MISSIONS[s.mission];
  const [cur, goal] = m.progress(s);
  const pct = Math.min(100, (cur / goal) * 100);
  const reward = [m.reward.cash ? money(m.reward.cash) : '', m.reward.rep ? `+${m.reward.rep} rep` : ''].filter(Boolean).join(', ');
  const q = s.quarter;
  const qEnd = sinceDay(q);
  const t = s.today;
  const goalRows = (s.goals || []).map((g) => {
    const def = DAILY_GOALS.find((d) => d.id === g.id);
    if (!def) return '';
    const cur = Math.min(g.n, Math.floor(def.progress(s)));
    const prog = g.done ? 'Done' : def.at === 'end' ? 'at closing' : g.n > 1 ? `${g.n > 999 ? money(cur) : cur} / ${g.n > 999 ? money(g.n) : g.n}` : '';
    const rw = [def.reward.cash ? money(def.reward.cash) : '', def.reward.rep ? `+${def.reward.rep} rep` : ''].filter(Boolean).join(' ');
    return `<li class="${g.done ? 'done' : ''}">${ICON[g.done ? 'check' : 'ring']}<span>${esc(def.text(s, g.n))}</span><small>${prog}</small><em>${rw}</em></li>`;
  }).join('');
  const doneN = (s.goals || []).filter((g) => g.done).length;
  return `
  <div class="today"><div class="k"><b>Today's goals</b><span>${doneN === 3 ? 'Perfect day!' : `${doneN}/3 · all three for a bonus`}</span></div><ul class="goals">${goalRows}</ul></div>
  <div class="mission">
    <div class="k">${s.missionDone ? 'All missions complete' : `Mission ${s.mission + 1} of ${MISSIONS.length}`}</div>
    <h3>${esc(m.title)}</h3>
    <p>${esc(m.desc)}</p>
    <div class="bar"><i style="width:${pct}%"></i></div>
    <div class="row"><span>${goal > 100 ? money(cur) + ' / ' + money(goal) : `${Math.min(cur, goal)} / ${goal}`}</span><span>${reward ? 'Reward: ' + reward : ''}</span></div>
  </div>
  <div class="item">
    <div class="top"><b>Quarter ${q.n} target</b><span>ends day ${qEnd}</span></div>
    <div class="bar"><i style="width:${Math.min(100, (q.earned / q.target) * 100)}%;background:var(--accent)"></i></div>
    <div class="row"><span>Revenue ${money(q.earned)} of ${money(q.target)}</span></div>
    <p>Hit it for +5 rep and a 10% bonus. Miss it and you lose 5 rep.</p>
  </div>
  ${s.rival && s.rival.appeared ? `<div class="item rival">
    <div class="top"><b>Crane &amp; Partners</b><span>${s.rep >= s.rival.rep ? 'you lead' : 'they lead'}</span></div>
    <div class="vs"><span>You</span><div class="bar"><i style="width:${Math.min(100, s.rep)}%;background:var(--accent)"></i></div><b>${Math.floor(s.rep)}</b></div>
    <div class="vs"><span>Crane</span><div class="bar"><i style="width:${Math.min(100, s.rival.rep)}%;background:#5b6b8a"></i></div><b>${Math.floor(s.rival.rep)}</b></div>
    <p>Reputation race. Jobs marked <i>Crane is bidding</i> go to them if you leave them overnight.${s.rival.won ? ` They have taken ${s.rival.won} so far.` : ''}</p>
  </div>` : ''}
  ${alerts(s)}
  <h4>${s.history.length >= 2 ? `Cash over the last ${s.history.length} days` : 'Cash history'}</h4>
  ${sparkline(s.history)}
  <h4>Today</h4>
  <div class="row"><span>Contract revenue</span><b>${money(t.revenue)}</b></div>
  ${t.finance ? `<div class="row"><span>Finance income</span><b>${money(t.finance)}</b></div>` : ''}
  ${s.accounts.length ? `<div class="row"><span>Retainer clients</span><b>${s.accounts.length} · satisfaction ${Math.round(s.support.csat)}</b></div>` : ''}
  <div class="row"><span>Slackers caught</span><b>${t.caught}</b></div>
  <div class="row"><span>Daily costs (payroll, rent${s.policies.lunch ? ', lunch' : ''})</span><b>${money(dailyCosts(s))}</b></div>
  <h4>Recent</h4>
  ${log.length ? `<ul class="log">${log.map((e) => `<li class="${e.kind}"><span>D${e.day} ${e.time}</span>${e.text}</li>`).join('')}</ul>` : '<p class="hint">Nothing yet.</p>'}
  <details class="help"><summary>How to run the floor</summary>
  <ul class="tips">
    <li>Click the floor to walk. Anyone slacking near you switches back to work, and you catch them.</li>
    <li>Strict heads (Priya, Harold, Tomas) keep their teams focused. At 10:30 the heads meet and everyone is unsupervised.</li>
    <li>Engineering builds contracts. Sales finds offers. Marketing grows reputation, which unlocks bigger clients.</li>
    <li>Staff earn XP while working. A gold arrow means they want a promotion: promote them within 3 days or morale drops.</li>
    <li>Stress builds at the desk and drains on breaks and overnight. At 100 a person burns out and goes home sick.</li>
    <li>Morale below 22 for two days in a row and people quit.</li>
    <li>The East Wing adds R&D (technologies), Support (retainer income) and a training room.</li>
    <li>Click a broken printer, coffee machine or server to fix it yourself, or unlock Facilities.</li>
  </ul></details>`;
}

export function dailyCosts(s) {
  const desks = DEPT_KEYS.reduce((a, k) => a + s.depts[k].desks, 0);
  return payrollOf(s) + 350 + desks * 35 + (s.expanded ? 400 : 0) + (s.policies.lunch ? s.workers.filter((w) => !w.fired).length * 20 : 0);
}

// How worried to be about money: 'danger' means a day with no income ends the company at closing.
export function cashRisk(s) {
  const costs = dailyCosts(s);
  if (s.cash - costs < BANKRUPT_AT) return 'danger';
  if (s.cash < costs) return 'low';
  return 'ok';
}

function alerts(s) {
  const out = [];
  const risk = cashRisk(s);
  if (risk !== 'ok') out.push(`<button class="alert bad" data-act="tab" data-id="contracts"><b>${risk === 'danger' ? 'Bankruptcy risk' : 'Low cash'}</b>: closing costs ${money(dailyCosts(s))}. Below ${money(BANKRUPT_AT)} the company folds.</button>`);
  const promo = s.workers.filter((w) => w.promoReady && !w.fired);
  if (promo.length) out.push(`<button class="alert" data-act="tab" data-id="staff"><b>${promo.length}</b> ${promo.length === 1 ? 'person wants' : 'people want'} a promotion</button>`);
  const stressed = s.workers.filter((w) => w.stress > 80 && !w.fired);
  if (stressed.length) out.push(`<button class="alert bad" data-act="tab" data-id="staff"><b>${stressed.length}</b> close to burnout</button>`);
  const late = s.active.filter((c) => c.daysLeft <= 1);
  if (late.length) out.push(`<button class="alert bad" data-act="tab" data-id="contracts"><b>${late.length}</b> contract${late.length === 1 ? '' : 's'} due today</button>`);
  if (s.offers.length && s.active.length < activeCap(s)) out.push(`<button class="alert" data-act="tab" data-id="contracts"><b>${s.offers.length}</b> offer${s.offers.length === 1 ? '' : 's'} waiting</button>`);
  if (s.accounts.length && s.support.tickets >= 6) out.push(`<button class="alert bad" data-act="tab" data-id="staff"><b>${Math.floor(s.support.tickets)}</b> open tickets</button>`);
  return out.length ? `<div class="alerts">${out.join('')}</div>` : '';
}

function reqBars(c) {
  return Object.keys(c.req).map((k) => {
    const pct = Math.min(100, (c.prog[k] / c.req[k]) * 100);
    return `<div class="row"><span>${DEPTS[k].name}</span><span>${Math.floor(c.prog[k])} / ${c.req[k]}</span></div><div class="bar"><i style="width:${pct}%;background:${DEPTS[k].color}"></i></div>`;
  }).join('');
}

// ---------------------------------------------------------------- jobs
const TIER_COLOR = ['', '#4f9a6a', '#6a8fc4', '#e8603c', '#9b6fc4'];
const pendingFocus = new Map(); // offer id -> focus picked on the card
export function setFocus(id, f) { if (FOCUS[f]) { pendingFocus.set(id, f); lastPanel = ''; } }
export const focusFor = (id) => pendingFocus.get(id) || 'balanced';
const hue = (name) => { let h = 0; for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) % 360; return h; };
const initials = (name) => name.split(' ').map((p) => p[0]).join('').slice(0, 2);
export function clientBadge(name, loyalty = 0) {
  const hearts = loyalty > 0 ? `<i class="hearts" aria-label="loyalty ${loyalty} of 5">${'♥'.repeat(loyalty)}</i>` : '';
  return `<span class="badge" style="--h:${hue(name)}" aria-hidden="true">${esc(initials(name))}${hearts}</span>`;
}
const PREF_WORD = { rush: 'speed', balanced: 'balance', polish: 'polish' };
function prefTag(s, client) {
  const c = s.clients && s.clients[client];
  return c && c.known ? `<span class="tag pref">Wants ${PREF_WORD[c.pref]}</span>` : '';
}
function trendTags(o) {
  return (o.contested ? '<span class="tag crane">Crane is bidding: take it today</span>' : '') + (o.hot ? '<span class="tag hot">Hot this week</span>' : o.cold ? '<span class="tag cold">Out of fashion</span>' : '');
}
const daysChip = (c) => `<span class="chipd ${c.daysLeft <= 1 ? 'due' : c.daysLeft <= 2 ? 'soon' : ''}">${c.daysLeft <= 1 ? 'Due today' : `${c.daysLeft} days left`}</span>`;

function contracts(s) {
  const cap = activeCap(s);
  const loyal = (n) => (s.clients && s.clients[n] ? s.clients[n].loyalty : 0);
  const active = s.active.map((c, i) => `
    <div class="job ${i === 0 ? 'now' : ''}" style="--tier:${TIER_COLOR[c.tier] || '#888'}">
      <div class="jhead">${clientBadge(c.client, loyal(c.client))}<div class="jt"><b>${esc(c.name)}</b><small>${esc(c.client)} · Tier ${c.tier}</small></div><span class="pay">${money(c.pay)}</span></div>
      <div class="jtags"><span class="tag f-${c.focus || 'balanced'}">${FOCUS[c.focus || 'balanced'].label}</span>${daysChip(c)}<span class="tag ${Math.round(c.bugs || 0) >= 2 ? 'bugs' : ''}">${Math.round(c.bugs || 0)} bug${Math.round(c.bugs || 0) === 1 ? '' : 's'}</span>${i === 0 ? '<span class="tag live">In progress</span>' : '<span class="tag">Queued</span>'}${prefTag(s, c.client)}</div>
      ${reqBars(c)}
    </div>`).join('') || '<p class="hint">No active jobs. Pick an offer below and choose how your team should build it.</p>';
  const lead = Math.min(100, (s.pools.SALES / 14) * 100);
  const full = s.active.length >= cap;
  const offers = s.offers.map((o) => {
    const f = focusFor(o.id);
    return `
    <div class="job" style="--tier:${TIER_COLOR[o.tier] || '#888'}">
      <div class="jhead">${clientBadge(o.client, loyal(o.client))}<div class="jt"><b>${esc(o.name)}</b><small>${esc(o.client)} · Tier ${o.tier}</small></div><span class="pay">${money(o.pay)}</span></div>
      <div class="jtags">${Object.entries(o.req).map(([k, v]) => `<span class="tag">${Math.max(1, Math.round(v * FOCUS[f].work))} ${DEPTS[k].name}</span>`).join('')}<span class="tag">${o.days} days</span>${trendTags(o)}${prefTag(s, o.client)}</div>
      <div class="focus" role="group" aria-label="How to build it">${FOCUS_KEYS.map((k) => `<button class="fchip" data-act="focus" data-id="${o.id}" data-d="${k}" aria-pressed="${f === k}" title="${esc(FOCUS[k].desc)}">${FOCUS[k].label}</button>`).join('')}</div>
      <div class="jfoot"><small>${esc(FOCUS[f].desc)} · expires in ${o.expires} day${o.expires === 1 ? '' : 's'}</small>
        <span class="btns"><button class="small ghost" data-act="decline" data-id="${o.id}">Decline</button><button class="small" data-act="accept" data-id="${o.id}" ${full ? 'disabled' : ''}>Accept</button></span></div>
    </div>`;
  }).join('') || '<p class="hint">No offers right now. Your Sales team finds new ones as they work.</p>';
  const trend = s.trend ? `<div class="trend"><span>This week</span><b class="up">${esc(s.trend.hot)} +30%</b><b class="down">${esc(s.trend.cold)} −20%</b></div>` : '';
  const known = Object.entries(s.clients || {}).filter(([, c]) => c.jobs > 0).sort((a, b) => b[1].loyalty - a[1].loyalty || b[1].jobs - a[1].jobs);
  const clientList = known.length ? `<h4>Clients</h4><div class="clients">${known.map(([n, c]) => `<div class="client">${clientBadge(n, c.loyalty)}<div><b>${esc(n)}</b><small>${c.jobs} job${c.jobs === 1 ? '' : 's'} · best ${c.best}/10 · ${c.known ? `wants ${PREF_WORD[c.pref]}` : 'taste unknown'}</small></div></div>`).join('')}</div>` : '';
  const accounts = s.depts.SUP.unlocked
    ? `<h4>Retainer clients</h4>
      <div class="row"><span>Open tickets</span><b>${Math.floor(s.support.tickets)}</b></div>
      <div class="row"><span>Client satisfaction</span><b>${Math.round(s.support.csat)}</b></div><div class="bar"><i style="width:${s.support.csat}%;background:${DEPTS.SUP.color}"></i></div>
      ${s.accounts.map((a) => `<div class="row"><span>${esc(a.client)} · tier ${a.tier}</span><span>${a.days} days left</span></div>`).join('') || '<p class="hint">Every contract you ship now becomes a retainer that pays daily.</p>'}`
    : '';
  return `${trend}<h2>Active <span class="count">${s.active.length}/${cap}</span></h2>${active}
    <h4>Offers${full ? ' · finish a job to take another' : ''}</h4>
    <div class="row"><span>Next sales lead</span><span>${Math.floor(lead)}%</span></div><div class="bar"><i style="width:${lead}%;background:${DEPTS.SALES.color}"></i></div>
    ${offers}${clientList}${accounts}`;
}

const meter = (v, color) => `<span class="mini"><i style="width:${Math.round(v)}%;background:${color}"></i></span>`;
function staffTab(s) {
  const all = s.workers.filter((w) => !w.fired);
  const filters = [['all', 'All'], ['promo', 'Ready to promote'], ['stress', 'Stressed'], ['low', 'Unhappy']];
  const keep = (w) => staffFilter === 'promo' ? w.promoReady : staffFilter === 'stress' ? w.stress > 65 : staffFilter === 'low' ? w.morale < 40 : true;
  let out = `<h2>Staff <span style="color:var(--mute);font-size:15px">${all.length}</span></h2>
    <div class="chips">${filters.map(([k, n]) => `<button class="chip" data-act="filter" data-id="${k}" aria-pressed="${staffFilter === k}">${n}</button>`).join('')}</div>
    <div class="legend"><span>${meter(100, 'var(--good)')} morale</span><span>${meter(100, '#d9746a')} stress</span><span>${meter(100, '#d9a441')} XP</span></div>`;
  let any = false;
  for (const d of DEPT_KEYS) {
    const list = all.filter((w) => w.dept === d && keep(w)).sort((a, b) => (b.head - a.head) || (b.skill - a.skill));
    if (!list.length) continue;
    any = true;
    out += `<h4 style="color:${DEPTS[d].color}">${DEPTS[d].name}</h4>`;
    out += list.map((w) => `
      <div class="person" data-act="select" data-id="${w.id}" tabindex="0" role="button" aria-label="Select ${esc(w.name)}">
        <div class="who"><b>${esc(w.name)}</b><small>${esc(w.title)} · <span class="stars">${stars(w.skill)}</span></small></div>
        <div class="meters">${meter(w.morale, w.morale < 40 ? 'var(--bad)' : 'var(--good)')}${meter(w.stress, w.stress > 80 ? 'var(--bad)' : '#d9746a')}${w.head ? '' : meter((w.xp / xpNeed(w)) * 100, '#d9a441')}</div>
        <div class="act">${w.promoReady ? `<button class="small" data-act="promote" data-id="${w.id}">Promote</button>` : `<span class="st">${esc(shortStatus(w, s))}</span>`}</div>
      </div>`).join('');
  }
  if (!any) out += '<p class="hint">Nobody matches this filter.</p>';
  return out;
}
function shortStatus(w, s) {
  if (w.outSick) return 'Off sick';
  if (w.sentHome) return 'Sent home';
  if (w.mode === 'train') return 'Training';
  if (w.mode === 'walk' && w.next && w.next.mode === 'train') return 'To training';
  if (w.mode === 'desk') return w.slack > 0 ? 'Slacking' : 'Working';
  if (w.mode === 'break') return 'Break';
  if (w.mode === 'away') return s.minute < 600 ? 'Not in yet' : 'Home';
  if (w.mode === 'meeting') return 'Meeting';
  if (w.mode === 'fix') return 'Repairing';
  return 'Walking';
}

function techTab(s) {
  if (!s.depts.RND.unlocked) {
    return `<h2>Technology</h2><p class="hint">Research needs the R&D department in the East Wing. ${s.expanded ? 'Unlock R&D in the Office tab.' : 'Expand into the East Wing first.'}</p>
      ${TECH.map((t) => `<div class="item dim"><div class="top"><b>${esc(t.name)}</b><span>${t.cost} RP</span></div><p>${esc(t.desc)}</p></div>`).join('')}`;
  }
  const pts = s.research.points;
  return `<h2>Technology</h2>
    <div class="row"><span>Research points</span><b>${Math.floor(pts)} RP</b></div>
    <p class="hint">R&D staff earn research points while they work. Amara adds 25%.</p>
    ${TECH.map((t) => {
      const owned = s.research.owned[t.id];
      const locked = t.req && !s.research.owned[t.req];
      const pct = Math.min(100, (pts / t.cost) * 100);
      return `<div class="item ${owned ? 'owned' : locked ? 'dim' : ''}"><div class="top"><b>${esc(t.name)}</b>${owned ? '<span class="tag">Done</span>' : `<button class="small" data-act="tech" data-id="${t.id}" ${canResearch(s, t.id) ? '' : 'disabled'}>Research · ${t.cost} RP</button>`}</div>
        <p>${esc(t.desc)}${locked ? ` Needs ${esc(TECH.find((x) => x.id === t.req).name)}.` : ''}</p>
        ${owned || locked ? '' : `<div class="bar"><i style="width:${pct}%;background:${DEPTS.RND.color}"></i></div>`}</div>`;
    }).join('')}`;
}

function hireTab(s) {
  let out = '<h2>Hire</h2><p style="font-size:13px;color:var(--mute);margin-top:0">New hires walk in from the elevator. Each person needs a desk in their department.</p>';
  for (const d of DEPT_KEYS) {
    const dep = s.depts[d];
    if (!dep.unlocked) continue;
    const used = staffCount(s, d);
    const full = used >= dep.desks;
    const dc = deskCost(s, d);
    out += `<h4 style="color:${DEPTS[d].color}">${DEPTS[d].name} · desks ${used}/${dep.desks}</h4>`;
    if (canBuyPod(s, d)) out += `<div class="btns" style="margin:0 0 6px"><button class="small" data-act="pod" data-d="${d}" ${s.cash < POD_COST ? 'disabled' : ''}>Rent a 2F pod · ${money(POD_COST)}</button></div>`;
    if (dep.desks < deskCap(s, d)) out += `<div class="btns" style="margin:0 0 6px"><button class="small ghost" data-act="desk" data-d="${d}" ${s.cash < dc ? 'disabled' : ''}>Buy a desk · ${money(dc)}</button></div>`;
    const list = s.candidates[d] || [];
    out += list.map((c) => `
      <div class="item">
        <div class="top"><b>${esc(c.name)}</b><span class="stars" aria-label="skill ${c.skill} of 5">${stars(c.skill)}</span></div>
        <p>${esc(DEPTS[d].titles[c.skill - 1])} · ${esc(traitName(c.trait))}: ${esc(traitDesc(c.trait))}</p>
        <div class="row"><span>${money(c.salary)}/day salary</span><button class="small" data-act="hire" data-d="${d}" data-id="${c.id}" ${full || s.cash < c.fee ? 'disabled' : ''}>Hire · ${money(c.fee)}</button></div>
      </div>`).join('') || '<p>No candidates left today. New ones arrive tomorrow.</p>';
  }
  return out;
}

function office(s) {
  let out = '<h2>Policies</h2><p class="hint">Switch them any time. Effects apply at once.</p>';
  out += POLICIES.map((p) => `<label class="pol"><input type="checkbox" data-act="policy" data-id="${p.id}" ${s.policies[p.id] ? 'checked' : ''}><span><b>${esc(p.name)}</b><small>${esc(p.desc)}</small></span></label>`).join('');
  out += '<h4>East Wing</h4>';
  out += s.expanded
    ? '<div class="item owned"><div class="top"><b>East Wing</b><span class="tag">Open</span></div><p>Training room, server room, and space for R&D and Support. Rent +$400/day.</p></div>'
    : `<div class="item"><div class="top"><b>East Wing</b><button class="small" data-act="expand" ${s.cash < EXPAND_COST ? 'disabled' : ''}>Expand · ${money(EXPAND_COST)}</button></div><p>Adds a training room, a server room, and space for R&D and Support. Rent +$400/day.</p></div>`;
  out += '<h4>Second floor</h4>';
  const pods = Object.keys(s.pods || {});
  out += s.floor2
    ? `<div class="item owned"><div class="top"><b>Second floor</b><span class="tag">Open</span></div><p>Boardroom, food court, executive lounge and four team pods (${pods.length}/4 rented${pods.length ? ': ' + pods.map((d) => esc(DEPTS[d].name)).join(', ') : ''}). A team with 6 desks can rent a pod in the Hire tab: 3 more desks at once, room for 12. Switch floors with the 1F/2F buttons or Page Up/Down.</p></div>`
    : `<div class="item"><div class="top"><b>Second floor</b><button class="small" data-act="floor2" ${!s.expanded || s.cash < FLOOR2_COST ? 'disabled' : ''}>Buy · ${money(FLOOR2_COST)}</button></div><p>${s.expanded ? '' : 'Needs the East Wing first. '}The whole floor upstairs: a boardroom, a food court with 8 more lunch seats, an executive lounge and four team pods. Rent +${money(FLOOR2_RENT)}/day.</p></div>`;
  const val = companyValue(s);
  out += `<h4>Sell the company</h4><div class="item"><div class="top"><b>Company value ${money(val)}</b><button class="small ${canSell(s) ? '' : 'ghost'}" data-act="sell" ${canSell(s) ? '' : 'disabled'}>Sell</button></div><p>${canSell(s) ? `A buyer would pay ${money(val)}. You would earn <b>${legacyFromValue(val)} Legacy points</b> for perks in your next company. This ends this company.` : `Buyers start calling at ${money(SELL_AT)}. Value counts cash, people, teams, space and reputation.`}</p></div>`;
  out += '<h4>Departments</h4>';
  for (const d of DEPT_KEYS) {
    const dep = s.depts[d], info = DEPTS[d];
    if (dep.unlocked) {
      out += `<div class="item"><div class="top"><b style="color:${info.color}">${info.name}</b><span>${staffCount(s, d)} staff</span></div>
        <p>${esc(info.head.name)}, ${esc(info.head.title)}. <b>${esc(info.head.trait)}:</b> ${esc(info.head.traitDesc)}</p><p>${esc(info.desc)}</p></div>`;
    } else {
      out += `<div class="item"><div class="top"><b>${info.name}</b><span>locked</span></div><p>${esc(info.desc)} Led by ${esc(info.head.name)} (${esc(info.head.trait)}).</p>
        <div class="btns">${info.wing && !s.expanded ? '<span class="hint">Needs the East Wing.</span>' : `<button class="small" data-act="unlock" data-d="${d}" ${s.cash < info.unlock ? 'disabled' : ''}>Unlock · ${money(info.unlock)}</button>`}</div></div>`;
    }
  }
  out += '<h4>Upgrades</h4>';
  out += UPGRADES.map((u) => `<div class="item"><div class="top"><b>${esc(u.name)}</b>${s.upgrades[u.id] ? '<span class="tag">Owned</span>' : `<button class="small" data-act="upgrade" data-id="${u.id}" ${s.cash < u.cost ? 'disabled' : ''}>Buy · ${money(u.cost)}</button>`}</div><p>${esc(u.desc)}</p></div>`).join('');
  if (s.depts.FIN.unlocked) {
    const done = s.auditDay === s.day;
    out += `<h4>Finance</h4><div class="item"><div class="top"><b>Run an audit</b><button class="small" data-act="audit" ${done || s.cash < AUDIT_COST ? 'disabled' : ''}>${done ? 'Audit running' : `Audit · ${money(AUDIT_COST)}`}</button></div><p>Harold's team goes through the books today. If someone is skimming, a red <b>?</b> appears over them by closing time. Click them and choose <b>Confront</b>.</p></div>`;
  }
  out += `<h4>Company</h4><div class="btns"><button class="small ghost" data-act="newgame">Start a new company</button></div>`;
  return out;
}

// ---------------------------------------------------------------- labels over the canvas
export function labels(s, floor = 0) {
  $('labels').hidden = !!floor;
  const key = DEPT_KEYS.map((d) => `${d}${s.depts[d].unlocked ? 1 : 0}${s.cash >= DEPTS[d].unlock ? 1 : 0}`).join('') + (s.expanded ? 'E' : s.cash >= EXPAND_COST ? 'e1' : 'e0');
  if (key === lastLabels) return;
  lastLabels = key;
  const pct = (x, y) => `left:${(x / W) * 100}%;top:${(y / H) * 100}%`;
  let html = '';
  // Room and team names are signs painted in the scene; only the action overlays live here.
  if (!s.expanded) {
    // Sits on the taped-off door in the temporary east wall.
    html += `<div class="wingtab" style="${pct(WING_X * TILE - 3, 12.5 * TILE)}" title="Training room, servers, R&D and Support">
      <span>East Wing</span>
      <button data-act="expand" ${s.cash < EXPAND_COST ? 'disabled' : ''}>Expand ${money(EXPAND_COST)}</button></div>`;
  }
  for (const d of DEPT_KEYS) {
    const r = ZONES[d].rect, info = DEPTS[d];
    if ((info.wing && !s.expanded) || s.depts[d].unlocked) continue;
    const x = r.x0 * TILE + 2, y = r.y0 * TILE - 3, w = (r.x1 - r.x0 + 1) * TILE - 4, h = (r.y1 - r.y0 + 1) * TILE + 2;
    html += `<div class="lock" style="${pct(x, y)};width:${(w / W) * 100}%;height:${(h / H) * 100}%">
        <div>${info.name}<small>${esc(info.head.name)} · ${esc(info.head.trait)}</small></div>
        <button data-act="unlock" data-d="${d}" ${s.cash < info.unlock ? 'disabled' : ''}>Unlock ${money(info.unlock)}</button></div>`;
  }
  $('labels').innerHTML = html;
}

// ---------------------------------------------------------------- worker card
function statusOf(w, s) {
  if (w.fired) return 'Packing up and leaving';
  if (w.outSick) return 'Off sick today';
  if (w.sentHome && w.mode === 'away') return 'Sent home';
  switch (w.mode) {
    case 'train': return `In training (${Math.ceil(w.t)} min left)`;
    case 'desk': return w.eatDesk > 0 ? 'Eating lunch at the desk' : w.slack > 0 && w.slackType === 'ledger' ? 'Busy with some spreadsheets' : w.slack > 0 ? `Slacking off: ${w.slackType === 'solitaire' ? 'playing solitaire' : w.slackType === 'video' ? 'watching videos' : 'scrolling social media'}` : 'Working';
    case 'walk': return w.next && w.next.mode === 'break' ? 'Heading for coffee' : w.next && w.next.mode === 'gone' ? 'Going home' : w.next && w.next.mode === 'fix' ? 'On the way to a repair' : w.next && w.next.mode === 'train' ? 'Heading to training' : 'Walking';
    case 'break': return 'On a coffee break';
    case 'meeting': return 'In the heads meeting';
    case 'party': return 'At the birthday party';
    case 'fix': return 'Fixing something';
    case 'queue': return 'Picking up lunch';
    case 'eat': return 'Having lunch in the canteen';
    case 'away': return s.minute < 600 ? 'Not in yet' : 'Gone home';
    default: return 'Standing around';
  }
}

const TRAIN_WHY = { busy: 'Already in training', away: 'Not at their desk', late: 'Too late in the day', full: 'Training room is full', cash: 'Not enough cash' };
export function card(s, sel, confirmFire, swapFrom = null) {
  const el = $('card');
  const w = sel != null ? s.workers.find((x) => x.id === sel) : null;
  if (!w) { if (!el.hidden) { el.hidden = true; lastCard = ''; } return; }
  const info = DEPTS[w.dept];
  const trait = w.head ? `<b>${esc(info.head.trait)}:</b> ${esc(info.head.traitDesc)}` : `<b>${esc(traitName(w.trait))}:</b> ${esc(traitDesc(w.trait))}`;
  const tc = canTrain(s, w);
  const xpRow = w.head ? '' : w.skill >= 5 ? '<div class="row"><span>XP</span><span>Top of their field</span></div>'
    : `<div class="row"><span>XP to promotion</span><span>${Math.floor(w.xp)} / ${xpNeed(w)}</span></div><div class="bar"><i style="width:${(w.xp / xpNeed(w)) * 100}%;background:#d9a441"></i></div>`;
  const promo = w.promoReady ? `<div class="promo">Ready for promotion to <b>${esc(info.titles[w.skill])}</b>${w.promoWait >= 2 ? ' · getting impatient' : ''}</div>` : '';
  const btns = [];
  if (w.promoReady) btns.push(`<button class="small" data-act="promote" data-id="${w.id}">Promote</button>`);
  btns.push(`<button class="small ${w.promoReady ? 'ghost' : ''}" data-act="praise" data-id="${w.id}" ${w.praisedDay === s.day ? 'disabled' : ''}>${w.praisedDay === s.day ? 'Praised today' : 'Praise'}</button>`);
  if (s.expanded && !w.head && w.skill < 5 && !w.promoReady) btns.push(`<button class="small ghost" data-act="train" data-id="${w.id}" ${tc === 'ok' ? '' : 'disabled'} title="${esc(TRAIN_WHY[tc] || '')}">Train · ${money(trainCost(w))}</button>`);
  if (!w.head) btns.push(confirmFire === w.id ? `<button class="small danger" data-act="fire" data-id="${w.id}">Confirm fire</button>` : `<button class="small ghost" data-act="fire" data-id="${w.id}" ${w.fired ? 'disabled' : ''}>Fire</button>`);
  if (w.suspect) btns.unshift(`<button class="small danger" data-act="confront" data-id="${w.id}">Confront</button>`);
  if (!w.fired && s.workers.filter((o) => o.dept === w.dept && !o.fired).length > 1) btns.push(`<button class="small ghost" data-act="swap" data-id="${w.id}">${swapFrom === w.id ? 'Pick a teammate…' : 'Swap seat'}</button>`);
  btns.push('<button class="small ghost" data-act="close" aria-label="Close card">Close</button>');
  const fr = friendsOf(s, w), rv = rivalsOf(s, w);
  const first = (o) => esc(o.name.split(' ')[0]);
  const social = fr.length || rv.length ? `<div class="row"><span>Desk neighbours</span><span>${fr.map((o) => `<span class="rel f">♥ ${first(o)}</span>`).join(' ')} ${rv.map((o) => `<span class="rel r">⚡ ${first(o)}</span>`).join(' ')}</span></div>` : '';
  const html = `<h3>${esc(w.name)}</h3><div class="sub">${esc(w.title)} · ${info.name}${w.head ? ' · department head' : ''}</div>
    ${promo}
    <div class="row"><span>Skill</span><span class="stars">${stars(w.skill)}</span></div>
    ${xpRow}
    <div class="row"><span>Morale</span><span>${Math.round(w.morale)}</span></div><div class="bar"><i style="width:${w.morale}%;background:${w.morale < 40 ? 'var(--bad)' : 'var(--good)'}"></i></div>
    <div class="row"><span>Stress</span><span>${Math.round(w.stress)}${w.stress > 80 ? ' · near burnout' : ''}</span></div><div class="bar"><i style="width:${w.stress}%;background:${w.stress > 80 ? 'var(--bad)' : '#d9746a'}"></i></div>
    <div class="row"><span>Energy</span><span>${Math.round(w.energy)}</span></div><div class="bar"><i style="width:${w.energy}%;background:#6a8fc4"></i></div>
    <div class="row"><span>Status</span><span>${esc(statusOf(w, s))}</span></div>
    <div class="row"><span>Salary</span><span>${money(w.salary)}/day</span></div>
    ${social}
    <p style="font-size:13px;margin:6px 0 0">${trait}</p>
    <div class="btns">${btns.join('')}</div>`;
  if (html !== lastCard) { el.innerHTML = html; lastCard = html; }
  el.hidden = false;
}

// ---------------------------------------------------------------- toasts
export function toast(text, kind = 'good', ms = 4200) {
  const el = document.createElement('div');
  el.className = `toast ${kind}`;
  el.innerHTML = `${ICON[TOAST_ICON[kind] || 'info']}<span>${text}</span>`;
  const box = $('toasts');
  box.appendChild(el);
  while (box.children.length > 3) box.firstChild.remove();
  setTimeout(() => el.remove(), ms);
}

// ---------------------------------------------------------------- modals
export function modal(html) {
  $('modalBox').innerHTML = html;
  $('modal').hidden = false;
  const b = $('modalBox').querySelector('button');
  if (b) b.focus();
}
export function closeModal() { $('modal').hidden = true; }
export const modalOpen = () => !$('modal').hidden;

const MEMORY_NOTE = {
  intro: 'How you bought the floor for one dollar.', firstShip: 'Your first paying client.', firstTen: 'A client gave you a perfect 10.',
  newTeam: 'A new team moved in.', eastWing: 'The locked wing opened up.', investorDeal: 'Your first investor said yes.', fraudCaught: 'A postcard from Gordon.', secondFloor: 'The keys to 2F.', finale: 'Gordon comes back.', sale: 'You sold the company.', newOffice: 'Starting over, with a head start.', rival: 'Victor Crane drops by.', board: 'The latest board meeting.',
};
const MEMORY_TITLE = { intro: 'The one-dollar office', firstShip: 'First job shipped', firstTen: 'A perfect 10', newTeam: 'A new team moves in', eastWing: 'The East Wing', investorDeal: 'Money on the table', fraudCaught: 'Case closed', secondFloor: 'Going up', finale: 'The unicorn', sale: 'Sold', newOffice: 'A new office', rival: 'The competition', board: 'Board meeting' };
export function settingsHTML(s, scenesOn, inGame, boardOn = true, vol = { music: 0.6, sfx: 0.85, amb: 0.6 }) {
  const seen = (inGame && s.seen) || {};
  const rows = Object.keys(MEMORY_TITLE).map((id) => {
    const open = id === 'intro' || seen[id];
    return `<li class="${open ? '' : 'locked'}"><span>${open ? esc(MEMORY_TITLE[id]) : '???'}<small>${open ? esc(id === 'newTeam' && DEPTS[seen.newTeam] ? `${DEPTS[seen.newTeam].name} moved in.` : MEMORY_NOTE[id]) : 'Not reached yet'}</small></span>${open ? `<button class="ghost" data-act="replay" data-id="${id}">Replay</button>` : ''}</li>`;
  }).join('');
  const slider = (k, label, sub = '') => `<div class="setrow vol"><span>${label}${sub ? `<br><small class="mute">${sub}</small>` : ''}</span><label><input type="range" min="0" max="100" step="5" value="${Math.round(vol[k] * 100)}" data-vol="${k}" aria-label="${label} volume"><output>${Math.round(vol[k] * 100)}</output></label></div>`;
  return `<h2>Settings</h2>
  ${slider('music', 'Music')}${slider('sfx', 'Sound effects')}${slider('amb', 'Office ambience', 'Keyboards, phones, printers, chatter.')}
  <div class="setrow"><span>Board meeting scenes<br><small class="mute">Off shows the quarter result in the day summary only.</small></span><button class="ghost" data-act="board-toggle">${boardOn ? 'On' : 'Off'}</button></div>
  <div class="setrow"><span>Milestone cutscenes<br><small class="mute">The opening story always plays for a new company.</small></span><button class="ghost" data-act="scenes-toggle">${scenesOn ? 'On' : 'Off'}</button></div>
  <h5>Memories</h5><ul class="memories">${rows}</ul>
  <div class="btns"><button data-act="${inGame ? 'close-modal' : 'back-title'}">Done</button></div>`;
}

export function titleHTML(save, legacy = null) {
  return `<h1>Corner <em>Office</em></h1>
  <p>You run a small company from one floor. Hire people under eight department heads, land client contracts, promote your best people and grow from three desks into the East Wing.</p>
  <p>Your staff slack off when nobody is watching. Walk past their desks and they scramble back to work.</p>
  <div class="keys"><kbd>Click</kbd><span>walk, or inspect a person</span><kbd>Space</kbd><span>pause</span><kbd>1 2 3</kbd><span>game speed</span><kbd>M</kbd><span>sound</span><kbd>Drag</kbd><span>look around a bigger office (or arrow keys)</span></div>
  <div class="btns">${save ? `<button data-act="continue">Continue day ${save.day}</button><button class="ghost" data-act="newgame-confirm">New company</button>` : '<button data-act="start">Open the office</button>'}<button class="ghost" data-act="replay" data-id="intro">Watch the story</button>${legacy && (legacy.points || legacy.perks.length) ? `<button class="ghost" data-act="legacy">Legacy · ${legacy.points} pts</button>` : ''}</div>`;
}

export function summaryHTML(sum) {
  const q = sum.quarter;
  const inc = [
    [`Contracts (${sum.shipped} shipped)`, sum.revenue],
    ['Finance income', sum.finance], ['Investor', sum.investor],
    [`Retainers (${sum.accounts} clients)`, sum.retainer], ['Goal rewards', sum.bonus], ['Repaid fraud', sum.repaid],
  ].filter(([, v]) => v > 0);
  const out = [['Payroll', sum.payroll], ['Rent and desks', sum.rent], ['Free lunch', sum.lunch], ['Unexplained loss', sum.fraudLoss]].filter(([, v]) => v > 0);
  const top = Math.max(1, ...inc.map(([, v]) => v), ...out.map(([, v]) => v));
  const line = (cls) => ([n, v]) => `<li><span>${esc(n)}</span><i class="${cls}" style="width:${Math.max(3, (v / top) * 100)}%"></i><b>${money(cls === 'in' ? v : -v)}</b></li>`;
  const stats = [
    ['Slackers caught', sum.caught], ['Average morale', sum.morale],
    sum.failed ? ['Missed deadlines', sum.failed, 'bad'] : null,
    sum.resolved ? ['Tickets solved', sum.resolved] : null,
    sum.burnouts ? ['Burnouts', sum.burnouts, 'bad'] : null,
    sum.promoReady ? ['Want a promotion', sum.promoReady] : null,
    sum.streak >= 2 ? ['Review streak', `×${sum.streak}`] : null,
  ].filter(Boolean);
  const goals = (sum.goals || []).map((g) => `<li class="${g.done ? 'done' : ''}">${ICON[g.done ? 'check' : 'cross']}<span>${esc(g.text)}</span></li>`).join('');
  return `<div class="k">End of day ${sum.day}</div>
  <div class="net ${sum.net >= 0 ? 'up' : 'down'}"><span>Net today</span><b>${sum.net >= 0 ? '+' : ''}${money(sum.net)}</b></div>
  <div class="flows"><div><h5>Money in</h5><ul>${inc.map(line('in')).join('') || '<li class="none">Nothing came in today.</li>'}</ul></div>
  <div><h5>Money out</h5><ul>${out.map(line('out')).join('')}</ul></div></div>
  ${goals ? `<h5>Today's goals${sum.perfect ? ` <span class="ribbon">Perfect day +${money(sum.perfectBonus)}</span>` : ''}</h5><ul class="goals sum-goals">${goals}</ul>` : ''}
  <div class="kv">${stats.map(([k, v, c]) => `<div><span>${k}</span><b class="${c || ''}">${v}</b></div>`).join('')}</div>
  ${sum.booksOff ? '<p class="warn"><b>Harold:</b> the books don\'t balance. Money is leaving that nobody can explain. Run an audit in the Office tab.</p>' : ''}
  ${sum.quits.length ? `<p class="warn">${esc(sum.quits.join(', '))} quit today.</p>` : ''}
  ${sum.cash < 0 ? `<p class="warn"><b>You are in the red.</b> If cash is below ${money(BANKRUPT_AT)} at closing, the company folds. Ship a job, cut costs or let someone go.</p>` : ''}
  ${q ? `<p class="${q.ok ? 'okq' : 'warn'}"><b>Quarter ${q.n} ${q.ok ? 'target hit' : 'target missed'}.</b> ${money(q.earned)} of ${money(q.target)}. ${q.ok ? '+5 rep and a bonus.' : '−5 rep.'}</p>` : ''}
  <div class="btns spread"><span class="bank">Cash in the bank <b>${money(sum.cash)}</b></span><button data-act="nextday">Start day ${sum.day + 1}</button></div>`;
}

const PREF_LINE = { rush: 'cares most about speed', balanced: 'likes a steady, balanced job', polish: 'cares most about polish' };
export function reviewHTML(r) {
  const fill = Math.max(0, Math.min(10, r.score));
  const starRow = Array.from({ length: 5 }, (_, i) => {
    const v = fill - i * 2;
    return `<i class="st ${v >= 2 ? 'full' : v === 1 ? 'half' : ''}" style="--d:${i * 0.12}s"></i>`;
  }).join('');
  const fx = r.factors.map((f) => `<li class="${f.value >= 0 ? 'plus' : 'minus'}"><b>${f.value >= 0 ? '+' : '−'}${Math.abs(f.value)}</b><span>${esc(f.label)}</span></li>`).join('');
  const verdict = r.score >= 9 ? 'Outstanding' : r.score >= 8 ? 'Great work' : r.score >= 6 ? 'Solid' : r.score >= 4 ? 'Shaky' : 'Disaster';
  return `<div class="review s${r.score >= 8 ? 'hi' : r.score <= 4 ? 'lo' : 'mid'}">
    <div class="rhead">${clientBadge(r.client, r.loyalty || 0)}<div><div class="k">Client review</div><b>${esc(r.client)}</b><small>${esc(r.contract.name)} · ${FOCUS[r.contract.focus || 'balanced'].label}</small></div></div>
    <div class="score"><div class="stars" aria-label="${r.score} out of 10">${starRow}</div><div class="num"><b>${r.score}</b><span>/10</span></div><div class="verdict">${verdict}</div></div>
    <blockquote>“${esc(r.quote)}”</blockquote>
    <h5>Why this score</h5>
    <ul class="factors"><li class="base"><b>3</b><span>Starting score</span></li>${fx}</ul>
    <div class="paymath"><span>Pay</span><span>${money(r.base)} × ${r.payMult.toFixed(2)}</span><b>${money(r.pay)}</b></div>
    ${r.revealed ? `<p class="reveal">${ICON.info}<span>You learned something: <b>${esc(r.client)}</b> ${PREF_LINE[r.pref]}.</span></p>` : ''}
    ${r.streak >= 2 ? `<p class="streak">${ICON.star}<span>Review streak ×${r.streak}. Keep scoring 8+ for a bonus point.</span></p>` : ''}
    <div class="btns"><button data-act="close-modal">Nice</button></div></div>`;
}

export function overHTML(s) {
  return `<h2>Out of cash</h2><p>Your company ran out of money on day ${s.day}. The lights are off and the plants are judging you.</p>
  <p>Tip: take contracts your engineers can finish in time, and only hire when the work is there.</p>
  <div class="btns"><button data-act="newgame">Start a new company</button></div>`;
}
export function wonHTML(s) {
  return `<h2>You built a unicorn</h2><p>${money(s.cash)} in the bank on day ${s.day}. The corner office is yours for good. Keep growing, or sell the company from the Office tab for Legacy points.</p>
  <div class="btns"><button data-act="close-modal">Keep playing</button><button class="ghost" data-act="newgame">New company</button></div>`;
}
export function decisionHTML(d) {
  return `<div class="k">Decision</div><h2>${esc(d.title)}</h2><p>${esc(d.text)}</p>
  <div class="btns col">${d.choices.map((c, i) => `<button class="${i ? 'ghost' : ''}" data-act="decide" data-id="${i}">${esc(c)}</button>`).join('')}</div>`;
}
export function sellHTML(value, points) {
  return `<h2>Sell Corner Office?</h2><p>A buyer offers <b>${money(value)}</b>. You get <b>${points} Legacy points</b> to spend on perks that every new company starts with.</p><p class="warn">This ends this company and deletes its save.</p>
  <div class="btns"><button data-act="sell-yes">Sell it</button><button class="ghost" data-act="close-modal">Not yet</button></div>`;
}
export function legacyHTML(lg) {
  const rows = LEGACY_PERKS.map((p) => {
    const own = lg.perks.includes(p.id);
    return `<div class="item ${own ? 'owned' : ''}"><div class="top"><b>${esc(p.name)}</b>${own ? '<span class="tag">Owned</span>' : `<button class="small" data-act="perk" data-id="${p.id}" ${lg.points < p.cost ? 'disabled' : ''}>${p.cost} pts</button>`}</div><p>${esc(p.desc)}</p></div>`;
  }).join('');
  return `<div class="k">Legacy</div><h2>${lg.points} points to spend</h2><p>Perks you buy apply to every new company, for good. Companies sold: ${lg.sold}.</p><div class="perks">${rows}</div>
  <div class="btns"><button data-act="legacy-start">Start a new company</button></div>`;
}
export function confirmHTML() {
  return `<h2>Start over?</h2><p>This replaces your saved company.</p><div class="btns"><button data-act="newgame">Yes, start fresh</button><button class="ghost" data-act="back-title">Cancel</button></div>`;
}
