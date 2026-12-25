# Corner Office v3: design

Date: 2026-12-20. Status: approved in conversation ("okay, build it"), written up here.

## Intent and why

The user plays Corner Office and finds it boring, the UI flat and not pretty. They asked for:
fixes to gameplay and UX, an employee fraud situation, a canteen where they can watch people eat,
a second floor that unlocks later, story cutscenes at the start (not just a New/Continue menu) and
at milestones, and "the bigger the better". They approved every item in the pitch below.

Research (Game Dev Tycoon analysis, r/tycoon and r/gamedesign threads, design essays) says the
game's core problem is that jobs are progress bars with no decisions and no feedback, effects are
mostly additive, and the long game runs out once everything is unlocked.

## Goals

1. Every job involves a decision and ends in a visible, explained result (review card).
2. Something is always nearly done: daily goals, missions, quarter targets, streaks.
3. Rules that push against each other: seating friendships/rivalries, chain reactions, rival company, trends.
4. A story told with the game's own sprites: intro + milestone cutscenes, skippable, replayable.
5. New spaces: canteen with visible lunch, a second floor reached by elevator.
6. A long tail: sell the company for Legacy perks and start again.
7. Prettier, livelier UI around the map (panels, cards, modals, toasts).

## Non-goals / anti-goals

- Do not change existing art or animations (characters, furniture, the floor). New things are drawn
  in the same procedural pixel style (same palette, outline color, 14x20 character sheets).
- No video files, no external images, no build step, no new dependencies, no engine.
- No recreation of an existing game or TV show; names and characters stay original.
- Never break existing saves: v2 saves load into v3 (save key `cornerOffice.save.v3`, migrate v1/v2).
- `sim.js` stays DOM-free and testable in Node; `npm test` must stay green and grow.
- A failure if: the game stalls (stuck walkers, cutscene that cannot be exited), the map gets
  cluttered, or the extra systems make the first 10 minutes slower to understand.

## Constraints (from the codebase)

- Plain ES modules + Canvas. Grid is `COLS=42 x ROWS=18`, `TILE=16`; `H = ROWS*TILE` is used as the
  floor height throughout render.js and main.js.
- Characters use `S.characterSheet(look, carry)`: rows 0-2 walk (down/up/side), 3-5 carry, 6 seated
  (back view at a desk), 7 cheer. Seated poses only exist facing up (back view).
- Movement: `walkTo` → A* over `isSolid` → `toWaypoints`. Elevator tile (19,2) is the spawn/exit.
- Camera (main.js) crops top/bottom wall bands and pans horizontally; view fills the stage.
- Sim emits events through `on()`; main.js turns them into toasts/sfx/particles.

## Approaches (chosen in conversation)

Second floor:
- **A, chosen: one tall building.** The grid grows to 36 rows. Rows 0-17 stay floor 1 exactly as
  today; rows 18-35 are floor 2. Floors are not connected by walkable tiles; the elevator connects
  them. The camera shows one floor at a time and slides between them. Keeps one pathfinder, one
  solidity grid, one render pass; existing coordinates are untouched.
- B, rejected: two separate maps with per-floor grids. Same result on screen, much larger rewrite.

Cutscenes:
- **In-engine scripted scenes, chosen.** A small script runner moves actors (the same character
  sheets), shows DOM speech balloons and captions, letterbox bars, camera moves and fades. The sim
  is frozen during a scene. Rejected: pre-rendered video (forbidden by "same animation", heavy).

## Design

### 1. Jobs with focus, quality and reviews (stage 1)

- Accepting an offer opens a small chooser: **Rush** (work needed x0.75, bug rate x2, +0.5 day
  slack), **Balanced**, **Polish** (work x1.3, quality x1.25). Default Balanced. Rush dilemma jobs
  are Rush.
- While Engineering/Marketing add points to a job, the job accrues `quality` (skill x efficiency)
  and `bugs` (chance per point rises with stress > 60, morale < 40, crunch, Rush, slacking right
  before). The CEO walking by an Engineering desk working on the job removes a little bug chance
  ("pair review") — small, visible bonus to walking around.
- On completion compute a **review score 1-10**:
  `base 3 + 4 x avg contributor skill/5 + focus match (+1.5 if the client's preference matches,
  -0.5 if opposite) + early delivery (+0.5 per full day early, max +1) + trend (+1 if hot type)
  - bugs x 0.6 + streak (+0.5 if 2+ prior 8+ scores)`, clamped 1-10, one decimal hidden, shown as
  integer with stars (5 stars = 10).
- Pay multiplier from score: 1-3: x0.7, 4-5: x0.9, 6-7: x1.0, 8: x1.15, 9: x1.3, 10: x1.4.
  Rep gain scales with score; scores <= 4 cost rep.
- **Review card** (modal-like overlay, game paused): client name + badge, job, stars animating in,
  score, a quote, and a breakdown of every factor that applied (the "hide the formula, show the
  result" rule). Dismiss with a button; optional auto-dismiss toggle in settings is not needed.
- **Clients**: a fixed roster (existing CLIENTS list) gets persistent records:
  `{ name, pref: 'rush'|'balanced'|'polish', loyalty 0-5, jobs, best, known }`. Preference is hidden
  until revealed (after the first review the card says "Bloom Bakery seems to care about polish"
  if the score breakdown shows the focus factor; or 2 jobs). Loyalty: +1 for 8+, -1 for <= 4.
  Loyal clients (3+) offer higher tiers early and +8% pay per loyalty. Jobs tab gets a Clients list.
- **Market trend**: each week (5 days) one project type is hot (+30% pay, +1 score) and one is
  cold (-20% pay). Shown as a banner in the Jobs tab and on offer cards.
- **Streak**: consecutive 8+ reviews show a streak chip in the HUD; a bad review breaks it.

### 2. Chain reactions (stage 3, small parts in stage 1)

- Missed deadline: -6 morale to every contributor's department, +10 stress to Engineering,
  client loyalty -2. Bad review (<= 4): client loyalty -1, -3 rep.
- Good streak of 3+: +5 morale company-wide once per streak step, pay bonus via score.
- Burnouts during an active job add bugs to it. Low morale raises slacking (exists), slacking now
  also feeds bugs. So one missed deadline can snowball, and a good streak can too.

### 3. Daily goals (stage 1)

- Each morning roll 3 goals from a pool scaled by progress: catch N slackers, ship a job with 8+,
  keep average morale >= X at 17:00, fix a breakdown, hire someone, earn $X revenue today, answer
  N support tickets, no burnouts today, everyone eats lunch (after canteen), take an investor
  meeting. Each pays small cash/rep; all three: bonus + "Perfect day" toast.
- Shown at the top of the Goals tab as three compact rows with progress, and in the summary.

### 4. Prettier UI (stage 1, then polish each stage)

- Panels become card-based: offer cards with client badge (initials on a colored circle derived
  from the name), tier stripe, pay, work bars, focus chips, trend tag, loyalty hearts.
- Active job cards show progress, bugs count, days left with a color ramp.
- New review card, redesigned end-of-day summary (big net figure, income vs costs bars, daily goals
  results, streak, tomorrow hint), toasts with small inline SVG icons per kind.
- HUD: add streak chip and a floor switch (1F/2F) when floor 2 exists.
- Settings popover: sound, music, cutscenes on/off (story scenes always offered, milestone scenes
  can be turned off), replay a scene (Memories).
- Typography/colors stay as established (Jersey 10 headings, Rubik text, paper/plum palette).

### 5. Story and cutscenes (stage 2)

Premise: the previous CEO, **Gordon Vale**, emptied the company account and vanished. The player
buys the deserted floor for $1. Priya (Engineering) and Marcus (Sales) stayed. Over the game,
fraud cases turn up clues; the finale reveals what happened (he is found running a sandwich stand
and asks for a job; the player chooses).

Cutscene system (`src/cutscene.js`, DOM-free logic + `src/stage.js` or ui hooks for DOM text):
- A scene is a list of steps: `cast` (spawn actors with looks at tiles), `walk` (actor to tile),
  `face`, `say` (speech balloon with typed text, waits for click or timeout), `caption` (bottom
  caption), `title` (big title card), `wait`, `camera` (pan/floor), `fade` (in/out), `emote`
  (bubble icon), `pose` (cheer/sit), `sfx`, `music`. Steps run sequentially; `parallel` groups.
- Actors are lightweight character objects rendered by the existing renderer (same sheets,
  shadows, bubbles). The sim state is frozen; the scene renders on top of the live office or on a
  staged copy (intro uses a staged empty office with dust motes and a broken coffee machine).
- Letterbox bars slide in, "Skip" button and Esc skip the scene, clicking advances a balloon.
- Each scene plays once per save (`s.seen[id]`), with a Memories list to replay.
- Scenes: `intro` (new company), `firstShip`, `firstTen` (first 10/10), `marketing` (first new
  department), `eastWing`, `canteen`, `fraudCaught` (first case solved, clue), `secondFloor`,
  `board` (quarter verdict, short, every quarter end; skippable via setting), `investorDeal`
  (first investor), `rival` (rival CEO introduced), `finale` (Unicorn / Gordon found),
  `sale` (selling the company).
- The title screen moves after the intro for new players; Continue skips straight in.

### 6. Canteen and lunch (stage 3)

- Upgrade **Canteen** ($6,000): converts the break room. The break table is replaced by two small
  dining tables with stools on their south side (seated back view, so the existing seated frame
  is right), a serving counter keeps the counter/fridge, and a menu board on the wall.
- Lunch runs 12:00-13:30 in two waves by department order. Each person walks to the counter
  (queue spots), waits 1-2 min, gets a tray (new carry kind 'tray': drawn in the same carry
  rows style), then sits at a free canteen seat; if none are free they carry the tray back to
  their desk and eat there. Eating = seated pose with a plate drawn on the table/desk in front,
  steam puffs, and a slow chew bob (reuse seated frames 0/1 at a slower rate).
- Eating refills energy to 100, -10 stress, +3 morale. Free lunch policy: costs as before and
  adds +5 morale. Without the canteen, people still take a shorter lunch at their desks (no queue).
- Floor 2 food court adds 8 more seats.
- Lunch interacts with slacking (people are away from desks) and meetings (meeting at 10:30 is
  unaffected).

### 7. Fraud (stage 3)

- From day 6, a non-head employee may start skimming (chance rises with low morale, low salary
  vs skill, 'shady' trait added to the trait pool). A fraudster steals a growing amount per day
  (start $80-200, +25% per day undetected), taken from cash at day end and shown in the summary
  as "Unexplained loss".
- Clues: their screen sometimes shows a red ledger (new screen kind 'ledger'), they stay late,
  and with Finance unlocked the summary flags "the books don't balance".
- Detection: (a) CEO walks by while the ledger is on screen (like catching slackers) → caught
  red-handed; (b) **Run audit** ($800, needs Finance) marks the culprit with a red "?" marker by
  the end of the next day; (c) if unnoticed for 6 days, a whistleblower dilemma names them.
- Resolution dilemma (modal): **Fire and press charges** (recover 80%, 30% chance of press -4 rep,
  staff morale +3), **Quiet settlement** (recover 50%, fire, no rep risk), **Second chance**
  (recover 100% over time via salary cut, 40% relapse chance, their morale -15).
- First solved case triggers the `fraudCaught` cutscene and a Gordon Vale clue.

### 8. Seating chart (stage 3)

- Each worker has relationship values with desk neighbors in the same department (adjacent slots:
  0-1-2 and 3-4-5 rows, plus vertical pairs). Values drift each day: same trait combos and
  matching ages of hire → friends; clashing traits (slacker vs workaholic, etc.) → rivals.
- Friends: +6% output each, +3 morale; rivals: -8% output, more slacking, occasional argument
  bubbles. Shown in the worker card and as small heart/bolt icons on hover.
- **Swap desks**: worker card button "Swap seat" then click another person in the same department.

### 9. Second floor (stage 4)

- Unlocks after the East Wing via Office tab ($60,000; rent +$700/day). `secondFloor` scene.
- Grid rows 18-35. Layout: elevator at the same columns (18-19, row 20), lobby landing, a
  **Boardroom** (big table, board meetings and big investor pitches), a **Food court** (8 seats),
  an executive lounge strip, and four **team pods** (6 desks each, same desk layout as a zone).
- Pods: buy a pod for a department ($8,000); that department's desk cap goes 6 → 12, extra desks
  are placed in the pod. Desk slots 6-11 map to the pod.
- Elevator travel: when a walker's target is on another floor, they walk to the elevator, enter
  (hidden for ~2 s game time), and come out on the other floor, then continue. Arrival from home
  in the morning uses floor 1's elevator; pod workers ride up.
- Camera: floor switch in the HUD and keys PageUp/PageDown; clicking the floor while viewing 2F
  sends the CEO there (rides the elevator). The camera follows the CEO when they ride.
- Path tests cover both floors and cross-floor trips.

### 10. Rival company (stage 4)

- **Crane & Partners**, CEO **Victor Crane** (original). Has its own reputation that grows daily.
- Contested offers: some offers carry a "Crane is bidding" tag; if not accepted the same day the
  rival takes them (rival rep +). Poach dilemma names the rival.
- Rival rep is shown next to yours in the Goals tab. Missions: overtake Crane's reputation.
- `rival` cutscene when the rival first appears (Victor visits the lobby and smirks).

### 11. Board meetings (stage 4)

- At each quarter end (every 5 days) a short scene in the meeting room/boardroom: three board
  members react to the quarter (target met or missed), with the existing bonus/penalty. Can be
  set to "summary only" in settings.

### 12. Sell the company and Legacy (stage 5)

- From $150,000 company value (cash + staff + upgrades estimate), Office tab offers **Sell the
  company**. Value → Legacy points, stored outside the save (`cornerOffice.legacy`).
- New company with Legacy: pick perks (cheaper hires, a starting Marketing dept, +10 starting
  rep, a loyal client from day 1, faster coffee, start with canteen). Perks stack across runs.
- `sale` cutscene. The Unicorn mission still ends the story with the `finale` scene.

### 13. More office events (stage 4)

- Fire drill (everyone walks to the lobby/elevator area for 20 min, CEO bonus if all arrive),
  power outage (screens off, output stops 30 min unless Facilities fixes the breaker), holiday
  party (end of every 4th quarter, like the birthday party but bigger), press visit (a reporter
  NPC walks the floor; slackers caught by the reporter cost rep).

### 14. Missions

Keep the 23 existing missions; insert new ones in order: ship an 8+ job, reveal a client's
preference, complete a perfect day, open the canteen, solve a fraud case, swap seats to make two
friends, open the second floor, buy a pod, overtake Crane, sell a company (optional, not in the
main chain), Unicorn (finale) last.

## Data / save changes

- Save key v3, `s.v = 3`. Normalize adds: `clients`, `trend`, `streak`, `goals`, `seen`, `fraud`,
  `rival`, `floor2`, `pods`, `canteen` upgrade, worker `rel`, `fraud` fields. v1/v2 migrate.
- `config.js`: `ROWS` → 36 (`FLOOR_ROWS = 18`, `H` stays one floor's height; add `WORLD_H`).
  Every use of `ROWS` in map/path/render must be reviewed for floor semantics.

## Calls made after the builder check (author's calls, open to correction)

1. **End state.** Play continues after the finale ("Keep playing"). Selling is possible any time
   company value reaches $150,000, before or after the finale; it ends the run after a confirm
   step and deletes that save. Story progress and `seen` live in the save. A Legacy run plays a
   short "new office" scene instead of the full intro (the full intro stays replayable).
2. **Finale choice.** Gordon asks for a job. Hire him: he joins as a real non-head worker in
   Finance (Sales if Finance is locked), skill 4, trait `reformed` (never commits fraud, audits
   take half the time). Turn him in: +10 rep and a cash recovery of $25,000. The finale does not
   require clues; clues found change his lines only.
3. **Legacy.** Selling converts value to Legacy points (`cornerOffice.legacy`, never cleared by
   `clearSave`). Points buy perks once; owned perks apply to every new company. New companies
   are always available; perks apply automatically.
4. **Pods.** Any department can buy a pod, first come first served, four at most. A pod costs
   $8,000, comes with 3 desks and raises that department's desk cap from 6 to 12 (more desks via
   Buy a desk). The head keeps slot 0 on floor 1. Pod workers ride the elevator every morning.
5. **Board scene.** Plays from quarter 1, about 8 seconds, skippable, and a setting switches board
   meetings to "summary only". It is the only scene that repeats.

## What's left to the builder

- Exact tuning numbers beyond those above (keep the 30-day bot test balanced: the bot should not
  go bankrupt with sensible play, and should not hit Unicorn before day 25).
- Exact 2F furniture positions, as long as path tests pass and the pods mirror zone layouts.
- Speech text and captions (keep them short, warm, a little funny, original).
- UI microcopy, icon shapes.

## Stages and acceptance

Each stage ends with `npm test` green, screenshots reviewed at 1906x860, 1280x720 and 420x860,
and the artifact updated.

1. UI pretty pass, job focus/quality/reviews, clients, trend, streak, daily goals.
2. Cutscene system, intro story, milestone scenes, Memories, settings.
3. Canteen + lunch, fraud, seating chart, chain reactions.
4. Second floor + elevator + pods, rival, board meetings, office events.
5. Legacy/sell, finale, new missions, balance pass.
