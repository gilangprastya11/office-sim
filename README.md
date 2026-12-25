# Corner Office

![Corner Office: a pixel-art office at the end of the work day](docs/screenshot.png)

A pixel-art office tycoon. You are the CEO of a small company on one floor: hire staff under six department heads, take client contracts, buy upgrades, and walk past desks to catch people slacking off.

## Run it

```
npm install
npm run dev      # http://localhost:5173
npm test         # path reachability + a 10-day headless simulation
```

No build step. The game is plain ES modules on an HTML canvas. Every sprite, prop and the music are generated in code.

## Files

| File | What it does |
|---|---|
| `src/sim.js` | All game rules: day cycle, staff behaviour, slacking, contracts, missions, events, save/load. No DOM, so it runs in Node tests. |
| `src/data.js` | Departments and their heads, names, contracts, upgrades, the mission chain. Tune the game here. |
| `src/map.js` | Floor layout, desk slots, rooms, walkable grid. |
| `src/review.js` | The client review score for a shipped job (pure function). |
| `src/cutscene.js` | Cutscene runner and the scripted scenes (DOM-free; main.js draws balloons, captions and title cards). |
| `src/path.js` | A* pathfinding with line-of-sight smoothing. |
| `src/render.js` | Depth-sorted drawing, lighting, interpolated movement. |
| `src/sprites.js` | Procedural pixel art: characters (walk/sit/cheer/carry), desks, screens, props, 3x5 pixel font. |
| `src/audio.js` | Original chiptune loop and sound effects (Web Audio). |
| `src/ui.js` | HUD, side panel, worker card, toasts, modals. |
| `src/main.js` | Boot, fixed 60 Hz loop, input. |

## How it plays

The day runs from 08:20 to 18:00 (1 real second is 4 game minutes at 1x). Staff arrive from the elevator, work at their desks, take coffee breaks and go home. At 10:30 the department heads go to a meeting, leaving their teams unsupervised. Slackers switch their screens to solitaire, videos or social media. If the CEO walks within about 3.5 tiles, they flip back to work and you catch them.

Engineering builds contracts, Sales finds new offers, Marketing grows reputation (which unlocks bigger clients), People raises morale, Finance earns income and trims payroll, and Facilities repairs breakdowns automatically. Random events: broken printers and coffee machines, birthday parties and investor visits.

### Growing the company (v2)

- **East Wing** ($20,000, Office tab or the overlay on the map): a training room, a server room, and space for two more departments. Rent goes up by $400 a day.
- **R&D** (Amara Osei, Visionary) earns research points. Spend them in the Tech tab on 9 technologies: Agile sprints, CRM, Ergonomic chairs, Mentorship, Cloud servers, Brand playbook, Automated billing, Enterprise suite (tier 4 contracts) and AI copilots.
- **Support** (Tomas Reyes, Patient, strict): once Support is open, every shipped contract becomes a retainer client that pays daily for 12 days. Clients file tickets, Support answers them, and the share of the retainer you actually collect depends on client satisfaction.
- **Progression:** staff earn XP while they work. At full XP a gold arrow appears over them. Promote them (Staff tab or their card) for a better title, more skill and a raise. Leave them waiting 3 days and their morale drops. Training in the East Wing costs money but gives half a level of XP.
- **Stress:** builds at the desk, faster under crunch and close to deadlines. Breaks, the lounge, parties and nights at home bring it down. At 100 a person burns out, goes home and misses the next day. Morale below 22 for two days in a row and they quit.
- **Policies:** Crunch mode, Flexible hours, Free lunch and Performance reviews, each with a trade-off.
- **Decisions:** most days one dilemma arrives, such as a rush job, a raise request, a headhunter, the press, an audit or a hackathon.
- **Reputation** is capped at 100, and gains slow down as it climbs. There are 23 missions, ending with Unicorn ($500,000).

### Jobs and reviews (v3)

- **Focus:** each offer has a Rush / Balanced / Polish switch. Rush needs 25% less work but makes twice the bugs. Polish needs 30% more work, makes fewer bugs and raises quality.
- **Bugs** creep in while people work, faster when they are stressed, unhappy, just back from slacking, or under crunch. Standing next to an engineer halves their bug rate.
- **Review card:** every shipped job gets a 1 to 10 score from the client with a quote and the reasons: team skill, whether your focus matched what the client wanted, early delivery, the weekly trend, bugs and your streak. The score sets the pay (x0.7 to x1.4) and the reputation you earn.
- **Clients remember you.** Each client secretly prefers speed, balance or polish. You learn it from their reviews. Scores of 8+ build loyalty (hearts on their badge); loyal clients bring bigger, better-paid jobs. A missed deadline costs two hearts and hurts team morale.
- **Trends:** each week one kind of project is hot (+30% pay, +1 score) and one is out of fashion (-20%).
- **Streak:** reviews of 8+ in a row show a streak in the HUD and add a point to the next score.

### Cutscenes (v3)

Scenes are acted out by the game's own characters on the office floor, with letterbox bars,
captions, speech balloons and title cards. Click, Space or Enter advances a balloon; Esc or
Skip ends a scene. The sim is frozen while a scene plays.

- **Opening story** (every new company): Gordon Vale empties the account and leaves; you buy the
  floor for $1 and meet Priya and Marcus.
- **Milestones**: first job shipped, first 10/10 review, each new team, the East Wing, the first
  investor. They can be turned off in Settings.
- **Memories** (Settings): replay any scene you have reached. `s.seen` in the save records them.

### Lunch, fraud and the seating chart (v3)

- **Canteen** (Office tab, $6,000): from about 12:00, in two waves, people collect a tray at the
  counter and eat at one of 8 canteen seats (full energy, -10 stress, +3 morale). Without it, they
  eat at their desks (no output for ~15 minutes).
- **Fraud** (from day 6): a non-head employee may start skimming; the loss grows 25% a day and
  shows as "Unexplained loss". Clues: a red ledger on their screen, staying late, Finance
  flagging the books. Catch them at it, run an audit ($800, Finance), or a whistleblower names
  them after 6 days. Then choose: press charges (80% back), settle (50%), or a second chance
  (they repay from a cut salary, may relapse).
- **Seating chart**: desk neighbours drift into friends (+6% output, +3 morale each) or rivals
  (-8% output, more slacking, arguments). The worker card shows them and has **Swap seat**.

### Growing up: rival, board, events, second floor (v3)

- **Crane & Partners** (from day 4): Victor Crane's firm races you on reputation (Goals tab). Offers
  tagged *Crane is bidding* go to them if you leave them overnight.
- **Board meetings** at every quarter end: a short scene (Settings can switch it to summary only).
- **Office events** (from day 4, at most one a day): fire drill (join everyone in the lobby for
  +2 rep), power cut (fix the breaker in the workshop or wait), press visit (a reporter tours the
  office; slackers cost rep, a clean tour earns +3), holiday party (+8 morale, party at 15:00).
- **Second floor** ($60,000 after the East Wing, rent +$700/day): boardroom, food court (8 more lunch
  seats for upstairs staff), executive lounge and four team pods. A team with 6 desks can rent a pod
  ($8,000, Hire tab): 3 desks at once, room for 12. Staff ride the elevator. Switch floors with the
  1F/2F buttons or Page Up / Page Down; the view follows the CEO.

### The ending and Legacy (v3)

- The last mission plays the **finale**: Gordon Vale comes back and asks for a job. Hire him
  (Finance or Sales, skill 4, never skims) or turn him in (+10 rep, $25,000 recovered). Play goes on.
- **Sell the company** (Office tab) once it is worth $150,000: the save is deleted and you earn
  Legacy points (1 per $10,000), kept in `cornerOffice.legacy`. Points buy perks that every new
  company starts with: +10 rep, cheaper hires, better coffee, a loyal client, the canteen, Marketing
  from day 1. Legacy runs open with a short "new office" scene instead of the intro.

### Daily goals (v3)

Three small goals each morning (catch slackers, ship an 8+, keep morale up, fix a breakdown, hire someone, hit a revenue number, solve tickets, no burnouts, meet the investor). Each pays a small reward; all three make a Perfect day with a bonus.

`npm test` runs `tests/paths.test.js`, which checks every seat and spot is reachable with the wing closed and open, and `tests/save.test.js` (v3 save and v1/v2 migration), `tests/review.test.js` (review score, focus, missed deadlines), `tests/goals.test.js` (daily goals), and `tests/sim.test.js`, a bot that plays 30 days with checks for stuck walkers, NaN values, save/load, v1 save migration and every dilemma. Use `SEED=n DAYS=n` to vary it.
