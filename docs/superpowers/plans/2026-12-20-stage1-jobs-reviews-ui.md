# Stage 1: Jobs, reviews, clients, daily goals, prettier UI — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn contracts into decisions with an explained review score, give clients memory, add a weekly trend, a review streak and three daily goals, and restyle the panels, summary and toasts.

**Architecture:** Rules live in `src/sim.js` (DOM-free) with new tables in `src/data.js`; a new `src/review.js` holds the pure scoring function so it can be tested alone. `src/ui.js` renders new cards/modals; `src/main.js` wires the new `review` event and `accept` focus. No art changes.

**Tech Stack:** Plain ES modules, Canvas, Node test scripts (`npm test`), puppeteer-core screenshots (scratchpad `shot.mjs`).

**Spec:** `docs/superpowers/specs/2026-12-20-corner-office-v3-design.md` (sections 1, 2 partial, 3, 4, Data/save changes).

## Global Constraints

- Do not change existing art or animations; no new dependencies; no build step.
- `sim.js` stays DOM-free; `npm test` must pass after every task.
- Save key becomes `cornerOffice.save.v3`, `s.v = 3`; v1 and v2 saves must load (main.js reads v3, then v2, then v1 keys).
- Fonts/palette unchanged: Jersey 10 headings, Rubik text, CSS vars in index.html.
- The project is not a git repository: replace "commit" with running `npm test` and keeping the change.
- Names and copy stay original; no emoji in UI (inline SVG icons only).

## Review Focus

1. Accepting a job when the active cap is full or with an unknown focus value → returns false, state unchanged (test in Task 2).
2. A v2 save with active contracts that have no `focus`, `quality`, `bugs` fields → loads, treats them as Balanced with zero bugs, completes normally (test in Task 1).
3. A job finished by Marketing only, or with zero recorded contributors → review still computes (skill defaults to 2), no NaN (test in Task 2).
4. The review modal arriving while a decision or day-summary modal is open → queued, never lost or stacked over another modal (Task 5: queue in main.js, checked by the bot test counting `review` events vs. shown cards is not possible headless, so Task 5's screenshot step forces both and verifies order).
5. Daily goal that becomes impossible mid-day (e.g. "fix a breakdown" when none happen) → simply unmet at day end, no penalty, summary shows it unmet (test in Task 3).

---

### Task 1: Save v3, client roster, trend and streak state

**Files:**
- Modify: `src/config.js` (SAVE_KEY → `'cornerOffice.save.v3'`, add `OLD_SAVE_KEYS = ['cornerOffice.save.v2', 'cornerOffice.save.v1']`, remove `OLD_SAVE_KEY`)
- Modify: `src/data.js` (add `CLIENT_PREFS`, `FOCUS`, `TREND_WEEK_DAYS = 5`)
- Modify: `src/sim.js` (`newGame`, `normalize`, `deserialize`, `startDay`)
- Modify: `src/main.js` (`rawSave`, `clearSave` use the key list)
- Test: `tests/save.test.js` (new; add to `npm test` script in package.json)

**Interfaces:**
- Produces: `FOCUS = { rush: { work: 0.75, bug: 2, quality: 0.9, label: 'Rush' }, balanced: { work: 1, bug: 1, quality: 1, label: 'Balanced' }, polish: { work: 1.3, bug: 0.7, quality: 1.25, label: 'Polish' } }`
- Produces: `s.clients: { [name]: { pref: 'rush'|'balanced'|'polish', loyalty: 0..5, jobs: number, best: number, known: boolean, seenFocus: number } }`, created for every name in `CLIENTS` with a seeded pref.
- Produces: `s.trend: { hot: string, cold: string, week: number }` (project names from `PROJECTS`), rolled in `startDay` when `Math.floor((s.day-1)/5)` changes.
- Produces: `s.streak: number`, `s.v === 3`.
- Produces: contract objects gain `focus`, `quality`, `bugs`, `contrib: { [workerId]: points }`.

- [ ] **Step 1: Write the failing test** `tests/save.test.js`: (a) `newGame()` has `v===3`, 12 clients each with a pref in the three keys, `trend.hot !== trend.cold`, `streak===0`; (b) take a `newGame()`, serialize, then rewrite to a v2-shaped JSON (`v:2`, delete `clients`, `trend`, `streak`, give `active` one contract without `focus/quality/bugs/contrib`) → `deserialize` returns `v===3`, the contract has `focus==='balanced'`, `bugs===0`, `quality===0`, `contrib` `{}`; (c) the v1 save fixture path still works (`v:1` minimal object from the existing sim test, if present, else just `v:1` with workers).
- [ ] **Step 2:** Run `node tests/save.test.js` → FAIL (`v` is 2).
- [ ] **Step 3:** Implement state + normalize migration. Pref seeding: `pick(['rush','balanced','polish'])` via the sim rng.
- [ ] **Step 4:** Run `npm test` → all pass (sim test may need `s.v` expectations updated only).

### Task 2: Focus, quality, bugs and the review score

**Files:**
- Create: `src/review.js`
- Modify: `src/sim.js` (`acceptOffer`, `addPoints` ENG/MKT branch, `completeContract`, `endDay` missed-deadline branch, `genOffer`, rush dilemma `apply`)
- Modify: `src/data.js` (`REVIEW_QUOTES` by band: low 1-4, mid 5-7, high 8-10, 4 lines each, original)
- Test: `tests/review.test.js` (new; add to `npm test`)

**Interfaces:**
- Produces: `reviewScore({ avgSkill, focus, pref, daysEarly, hot, bugs, streak }) -> { score: int 1..10, factors: Array<{ label: string, value: number }>, payMult: number }` in `src/review.js`, pure.
  Formula (spec): raw = 3 + 4*avgSkill/5 + (focus===pref ? 1.5 : opposite ? -0.5 : 0) + min(1, 0.5*daysEarly) + (hot ? 1 : 0) − 0.6*bugs + (streak>=2 ? 0.5 : 0); score = clamp(round(raw),1,10). Opposite pairs: rush↔polish. payMult table: 1-3→0.7, 4-5→0.9, 6-7→1.0, 8→1.15, 9→1.3, 10→1.4. `factors` lists only non-zero terms with labels "Team skill", "Focus matched the client", "Focus clashed with the client", "Early delivery", "Hot this week", "Bugs", "On a streak".
- Produces: `acceptOffer(s, id, focus = 'balanced') -> boolean` (false for unknown focus or full cap). Scales `req` by `FOCUS[focus].work` (rounded), `daysLeft += focus==='rush' ? 0 : 0` (no day change; rush just needs less work).
- Produces: sim event `emit('review', { contract, client, score, factors, payMult, pay, quote, revealed: boolean })` fired from `completeContract` before `shipped`.
- Produces: `genOffer` pay ×1.3 when `name === s.trend.hot`, ×0.8 when cold; offer gets `hot`/`cold` booleans; loyal clients (loyalty ≥3) get tier+1 (cap by rep rules) and pay ×(1+0.08*loyalty).
- Bugs: in `addPoints` for ENG/MKT, per point `bugs += pts * 0.02 * FOCUS.bug * (stress>60 ? 1.6 : 1) * (morale<40 ? 1.4 : 1) * (crunch ? 1.3 : 1)`; if the CEO is within `CATCH_RADIUS` of the worker, multiply by 0.5. `quality += pts * worker.skill`; `contrib[w.id] += pts`. avgSkill = quality / totalPoints (default 2 when no points).
- Client effects in `completeContract`: loyalty +1 if score ≥8, −1 if ≤4 (clamp 0..5); `jobs++`, `best=max`; `seenFocus++` when focus ≠ balanced; `known` becomes true when `seenFocus>=1 && score factors include a focus term` or `jobs>=2` → `revealed` true the first time. Streak: score ≥8 → `streak++`, else `streak=0`. Rep: `addRep(s, c.tier * (score-3) * 0.6)` when score ≥4, else `s.rep -= 3`.
- Missed deadline (chain reaction, spec §2): additionally −6 morale to ENG and MKT staff, +10 stress to ENG, client loyalty −2, streak = 0.

- [ ] **Step 1: Write failing tests** `tests/review.test.js`:
  `reviewScore({avgSkill:5,focus:'polish',pref:'polish',daysEarly:2,hot:true,bugs:0,streak:2}).score === 10` and `payMult===1.4`;
  `reviewScore({avgSkill:2,focus:'rush',pref:'polish',daysEarly:0,hot:false,bugs:3,streak:0})` → raw 3+1.6−0.5−1.8 = 2.3 → `score===2`, `payMult===0.7`, factors labels include "Focus clashed with the client" and "Bugs";
  sim-level: `newGame`, push an offer, `acceptOffer(s,id,'bogus')===false`, `acceptOffer(s,id,'polish')` → `active[0].req.ENG === Math.round(orig*1.3)`; fill `activeCap` then accept → false;
  a contract completed with only MKT points (set `req={MKT:5}`, call the exported test hook `__addPoints(s,'MKT',5,worker)`) emits a `review` with finite score.
- [ ] **Step 2:** Run → FAIL (no `review.js`).
- [ ] **Step 3:** Implement `src/review.js` and the sim changes. Export `__addPoints` as a test hook alongside `forceDecision`.
- [ ] **Step 4:** `npm test` → PASS; the 30-day bot (update it to accept with a rotating focus) stays solvent and logs `review` counts.

### Task 3: Daily goals

**Files:**
- Modify: `src/data.js` (`DAILY_GOALS` table)
- Modify: `src/sim.js` (`startDay` rolls, tick/endDay evaluate)
- Test: `tests/goals.test.js` (new; add to `npm test`)

**Interfaces:**
- Produces: `DAILY_GOALS: Array<{ id, text(s,n): string, n(s): number, can(s): boolean, progress(s, g): number, reward: { cash?: number, rep?: number }, at?: 'end' }>` with ids: `catch` (catch n=2..4 slackers), `ship8` (ship a job scoring 8+), `morale` (average morale ≥ n at day end, n = 60 or 65), `fix` (fix a breakdown), `hire` (hire someone), `revenue` (contract revenue ≥ n, n scales with quarter target / 5), `tickets` (solve n tickets, needs Support), `noburn` (no burnouts, at end), `investor` (meet the investor; can only when `s.visitor` is set).
- Produces: `s.goals: Array<{ id, n, done: boolean }>` (3, distinct, chosen from `can(s)` options), `s.today.goalsDone`, `s.today.perfect: boolean`; event `emit('goal', { id, text })` when one completes; all three → extra `{ cash: 1000 + 200*s.day capped 6000 }` and `emit('perfectDay')`. `at:'end'` goals are judged in `endDay` before the summary.
- Summary gains `goals: [{ text, done }]`, `perfect`.

- [ ] **Step 1: Write failing tests**: after `newGame()`+`nextDay`, `s.goals.length===3` with distinct ids; force `s.goals=[{id:'catch',n:1,done:false},…]`, increment `s.counters.caught`/`s.today.caught` and tick once → `done===true` and cash rose by reward; an `at:'end'` goal `fix` with no breakdowns stays `done===false` in `lastSummary.goals` and cash is not reduced.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement. Goal progress reads `s.today` counters (add `s.today.hired`, `s.today.fixed`, `s.today.best`).
- [ ] **Step 4:** `npm test` → PASS.

### Task 4: Jobs tab, Goals tab and HUD restyle

**Files:**
- Modify: `src/ui.js` (`contracts`, `goals`, `hud`, new `clientBadge(name)`, `offerCard`, `activeCard`, `clientsList`)
- Modify: `index.html` (CSS for cards, badges, focus chips, trend banner, streak chip, goal rows; HUD gets `<div class="stat" id="hStreakBox" hidden>`)
- Modify: `src/main.js` (`onAct`: `accept` reads `data-focus`; new act `focus` sets a per-offer pending focus kept in a `Map` in ui.js)

**Interfaces:**
- Consumes: `FOCUS`, `s.clients`, `s.trend`, `s.streak`, `s.goals`, `DAILY_GOALS`, offer `hot/cold`, contract `bugs/focus`.
- Produces: `clientBadge(name) -> string` (HTML: 28px circle, initials, background hue from a string hash, loyalty hearts underneath when loyalty>0).
- Offer card: badge, project name, client, tier stripe color (1 green, 2 blue, 3 orange, 4 purple), pay (with hot/cold tag), work tags, deadline, three focus chips (`data-act="focus" data-id=offerId data-d=focus`, aria-pressed), Accept / Decline. Known client pref shows "Prefers polish" tag.
- Active card: progress bars per dept, bug counter chip (`N bugs`), focus tag, days-left chip red at ≤1.
- Goals tab top: three goal rows (checkbox-style icon, text, progress `x/n`, reward), then mission card, quarter, alerts, cash chart, today, recent, help.
- HUD streak chip shows `Streak ×N` when `s.streak ≥ 2`.

- [ ] **Step 1:** Implement the markup and CSS.
- [ ] **Step 2:** Run the scratchpad screenshot script at 1906×860, 1280×720, 420×860 with the Jobs and Goals tabs open (`shot.mjs` gains a `tab` argument that clicks `[data-tab=…]`). Expected: cards readable, nothing overflowing the 360px panel, no console errors (script prints `PAGEERR`/`CONSOLE` lines; expected none).
- [ ] **Step 3:** `npm test` → PASS.

### Task 5: Review card, summary redesign, toast icons, modal queue

**Files:**
- Modify: `src/ui.js` (`reviewHTML(r)`, `summaryHTML(sum)` rewrite, `toast` adds icon by kind)
- Modify: `src/main.js` (handle `review`, `goal`, `perfectDay` events; modal queue)
- Modify: `index.html` (CSS: `.review` card, star animation with `prefers-reduced-motion` fallback, summary layout, toast icon slot)

**Interfaces:**
- Consumes: `review` event payload from Task 2; `lastSummary.goals/perfect` from Task 3.
- Produces: `ui.queueModal(html, kind)` and `ui.modalOpen()`; main.js shows queued modals in order: decision > review > summary; a review that arrives at day end is shown before the summary.
- `reviewHTML(r)`: client badge + name, project, 5 stars filled to `score/2` (half stars allowed), big `score/10`, quote in quotation marks, factor list (`+1.5 Focus matched the client`, colored), pay line `Base $X × 1.15 = $Y`, "Bloom Bakery seems to care about polish" line when `revealed`, button "Nice" (`data-act="close-modal"`).
- Summary: header "Day N wrap-up", large net figure colored, two-column income vs cost list with small bars proportional to amounts, goals list with done/undone icons and "Perfect day" ribbon, streak line, quarter line, cash, button "Start day N+1".
- Toast icons: inline SVG 16px per kind (good: check, bad: alert triangle, info: i-circle, event: star).

- [ ] **Step 1:** Implement.
- [ ] **Step 2:** Screenshot test: a scratchpad script forces a review (via `window.__game`: set an active contract nearly complete and tick) and a day end; capture the review card, then the summary. Expected: review card shows before summary; star row, factors and pay math visible; no console errors.
- [ ] **Step 3:** `npm test` → PASS.

### Task 6: Balance check and update the artifact

**Files:**
- Modify: `tests/sim.test.js` (bot picks focus by client pref when known else balanced; assert ≥1 `review` per 3 days on average, no bankruptcy over 30 days for seeds 1, 2, 12345, `streak` finite)
- Modify: `README.md` (new "Jobs and reviews" and "Daily goals" sections)

- [ ] **Step 1:** Run `SEED=1 npm test`, `SEED=2 npm test`, `npm test` → all PASS; adjust only the numbers in `FOCUS`/pay table if a seed goes bankrupt.
- [ ] **Step 2:** Republish the artifact with `publish_files` (list_files first; files: index.html, src/*.js changed).
- [ ] **Step 3:** Update the memory note about the game (v3 stage 1 shipped).
