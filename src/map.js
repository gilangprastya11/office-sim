// Office layout: a 48x18 tile grid seen top-down at a 3/4 angle. The main floor is
// columns 1-34; the East Wing (x >= WING_X = 35) is locked at the start.
// The main floor is built around an indoor garden, with each team in its own corner.
import { COLS, ROWS, TILE, WING_X, FLOOR_ROWS } from './config.js';

// Each department: the area it owns (rect), six desk positions (slot 0 belongs to the
// head; the seat is the tile below the desk), and where its printer and plant stand.
const grid = (x0, r) => [[x0 + 1, r], [x0 + 3, r], [x0 + 5, r], [x0 + 1, r + 2], [x0 + 3, r + 2], [x0 + 5, r + 2]];
export const ZONES = {
  ENG: { rect: { x0: 1, y0: 8, x1: 8, y1: 11 }, desks: [[2, 8], [4, 8], [6, 8], [3, 10], [5, 10], [7, 10]], printer: { x: 8, y: 11 }, plant: { x: 8, y: 8 } },
  SALES: { rect: { x0: 19, y0: 8, x1: 27, y1: 11 }, desks: [[23, 8], [21, 8], [25, 8], [20, 10], [23, 10], [26, 10]], printer: { x: 19, y: 8 }, plant: { x: 19, y: 11 } },
  MKT: { rect: { x0: 1, y0: 13, x1: 8, y1: 16 }, desks: [[4, 13], [2, 13], [6, 13], [3, 15], [5, 15], [7, 15]], printer: { x: 8, y: 13 }, plant: { x: 1, y: 13 } },
  HR: { rect: { x0: 10, y0: 13, x1: 17, y1: 16 }, desks: [[13, 13], [11, 13], [15, 13], [11, 15], [13, 15], [16, 15]], printer: { x: 17, y: 13 }, plant: { x: 10, y: 13 } },
  FIN: { rect: { x0: 19, y0: 13, x1: 26, y1: 16 }, desks: [[22, 13], [20, 13], [24, 13], [20, 15], [22, 15], [24, 15]], printer: { x: 26, y: 13 }, plant: { x: 26, y: 16 } },
  FAC: { rect: { x0: 28, y0: 2, x1: 34, y1: 5 }, desks: [[31, 2], [29, 2], [33, 2], [29, 4], [31, 4], [33, 4]], printer: { x: 34, y: 5 }, plant: { x: 28, y: 4 } },
  RND: { rect: { x0: 37, y0: 8, x1: 44, y1: 11 }, desks: grid(37, 8), printer: { x: 44, y: 10 }, plant: { x: 44, y: 8 } },
  SUP: { rect: { x0: 37, y0: 13, x1: 44, y1: 16 }, desks: grid(37, 13), printer: { x: 44, y: 15 }, plant: { x: 44, y: 13 } },
};

// ---- second floor (rows 18-35) ----
const F = FLOOR_ROWS;
export const FLOOR2_ELEVATOR = { x: 14, y: F + 2 };
export const ELEVATOR2 = { x: 13.5 * TILE + 8, y: (F + 2) * TILE + 6 };
// Four team pods, same desk layout as a zone. A department that buys one gets desk slots 6-11 here.
export const POD_RECTS = [2, 13, 25, 37].map((x0) => ({ rect: { x0, y0: F + 8, x1: x0 + 7, y1: F + 11 }, desks: grid(x0, F + 8), plant: { x: x0 + 7, y: F + 8 } }));
let podOf = {};
export function deskSlots(dept) {
  const own = ZONES[dept].desks.map(([dx, dy]) => ({ dx, dy, sx: dx, sy: dy + 1 }));
  const p = podOf[dept];
  if (p == null) return own;
  return own.concat(POD_RECTS[p].desks.map(([dx, dy]) => ({ dx, dy, sx: dx, sy: dy + 1 })));
}
export function podIndexOf(dept) { return podOf[dept] == null ? null : podOf[dept]; }
export const ROOMS2 = {
  landing: { x0: 9, y0: F + 2, x1: 17, y1: F + 5 },
  boardroom: { x0: 19, y0: F + 2, x1: 26, y1: F + 5 },
  food: { x0: 28, y0: F + 2, x1: 34, y1: F + 6 },
  lounge: { x0: 36, y0: F + 2, x1: 46, y1: F + 5 },
};
// Food court: four tables, everyone sits facing up; pick up a tray at the counter.
export const FOOD_SEATS = [29, 30, 32, 33].flatMap((x) => [{ x, y: F + 4 }, { x, y: F + 6 }]);
export const FOOD_SERVE = { x: 34, y: F + 3, face: 'up' };
export const FLOOR2_FIXTURES = [
  { kind: 'sofa', x: 9, y: F + 2, w: 2, color: '#c8443a' },
  { kind: 'plantBig', x: 11, y: F + 2 },
  { kind: 'plantBig', x: 17, y: F + 2 },
  { kind: 'cooler', x: 17, y: F + 3 },
  { kind: 'roundTable', x: 21, y: F + 3, w: 4, h: 2 },
  { kind: 'plant', x: 26, y: F + 2 },
  { kind: 'vending', x: 29, y: F + 2 },
  { kind: 'fridge', x: 30, y: F + 2 },
  { kind: 'counter', x: 33, y: F + 2, w: 2 },
  { kind: 'breakTable', x: 29, y: F + 3, w: 2 },
  { kind: 'breakTable', x: 32, y: F + 3, w: 2 },
  { kind: 'breakTable', x: 29, y: F + 5, w: 2 },
  { kind: 'breakTable', x: 32, y: F + 5, w: 2 },
  { kind: 'plantBig', x: 36, y: F + 2 },
  { kind: 'sofa', x: 37, y: F + 2, w: 2, color: '#3f6fa8' },
  { kind: 'sofa', x: 41, y: F + 2, w: 2, color: '#3f6fa8' },
  { kind: 'plantBig', x: 44, y: F + 2 },
  { kind: 'arcade', x: 46, y: F + 2 },
  { kind: 'arcade', x: 46, y: F + 3 },
  { kind: 'beanbag', x: 39, y: F + 4, color: '#f2c94c' },
  { kind: 'beanbag', x: 43, y: F + 4, color: '#e8603c' },
  ...[1, 11, 23, 35, 46].map((x) => ({ kind: 'plant', x, y: F + 16 })),
  ...[5, 17, 29, 41].map((x) => ({ kind: 'bench', x, y: F + 14, w: 2 })),
];
export function zoneProps(dept) { const z = ZONES[dept]; return { plant: z.plant, printer: z.printer }; }

export const ROOMS = {
  ceo: { x0: 1, y0: 2, x1: 7, y1: 5 },
  lobby: { x0: 9, y0: 2, x1: 17, y1: 5 },
  meeting: { x0: 19, y0: 2, x1: 26, y1: 5 },
  garden: { x0: 10, y0: 8, x1: 17, y1: 11 },
  break: { x0: 28, y0: 12, x1: 34, y1: 16 },     // kitchen (plus the coffee bar arm, x 31-34, y 7-11)
  breakArm: { x0: 31, y0: 7, x1: 34, y1: 11 },
  training: { x0: 36, y0: 2, x1: 41, y1: 5 },
  server: { x0: 43, y0: 2, x1: 46, y1: 5 },
};

export const ELEVATOR = { x: 13.5 * TILE + 8, y: 2 * TILE + 6 }; // spawn point in px (between the doors)
export const ELEVATOR_TILE = { x: 14, y: 2 };
export const COFFEE = { tx: 31, ty: 7, sx: 31, sy: 8 }; // coffee machine and where you stand to fix it

// Static furniture. kind is used by the renderer; dept means it only exists once that team is open;
// solid: false means people can walk over it.
export const FIXTURES = [
  // corner office
  { kind: 'bookshelf', x: 1, y: 2, w: 2 },
  { kind: 'ceoDesk', x: 3, y: 3, w: 3 },
  { kind: 'plantBig', x: 7, y: 2 },
  { kind: 'armchair', x: 6, y: 4, solid: false },
  { kind: 'plant', x: 1, y: 5 },
  // lobby
  { kind: 'sofa', x: 9, y: 2, w: 2, color: '#5aa6a0' },
  { kind: 'plantBig', x: 11, y: 2 },
  { kind: 'plantBig', x: 17, y: 2 },
  { kind: 'cooler', x: 17, y: 3 },
  { kind: 'reception', x: 11, y: 4, w: 5, px: 8 },
  // meeting pod
  { kind: 'roundTable', x: 21, y: 3, w: 4, h: 2 },
  { kind: 'plant', x: 26, y: 2 },
  // garden
  { kind: 'tree', x: 13, y: 8 },
  { kind: 'bench', x: 10, y: 10, w: 2, px: 4 },
  { kind: 'bench', x: 16, y: 10, w: 2, px: -4 },
  { kind: 'plant', x: 16, y: 8 },
  // team corners
  { kind: 'beanbag', x: 1, y: 11, color: '#e8603c', dept: 'ENG' },
  { kind: 'beanbag', x: 8, y: 9, color: '#6a9fd8', dept: 'ENG' },
  { kind: 'gong', x: 27, y: 9, dept: 'SALES' },
  { kind: 'moodboard', x: 1, y: 15, w: 2, dept: 'MKT' },
  { kind: 'beanbag', x: 8, y: 16, color: '#f2c94c', dept: 'MKT' },
  { kind: 'sofa', x: 14, y: 15, w: 2, color: '#9b6fc4', py: 6, dept: 'HR' },
  { kind: 'plantBig', x: 17, y: 16, dept: 'HR' },
  { kind: 'booth', x: 9, y: 15 },
  { kind: 'booth', x: 9, y: 16 },
  // stairs to the (future) second floor
  { kind: 'staircase', x: 28, y: 8, w: 2, h: 2 },
  // kitchen
  { kind: 'coffee', x: 31, y: 7 },
  { kind: 'vending', x: 32, y: 7 },
  { kind: 'fridge', x: 33, y: 7 },
  { kind: 'counter', x: 32, y: 10, w: 2 },
  { kind: 'stool', x: 32, y: 11, solid: false },
  { kind: 'stool', x: 33, y: 11, solid: false },
  { kind: 'pingpong', x: 29, y: 13, w: 3 },
  { kind: 'breakTable', x: 30, y: 15, w: 2 },
  { kind: 'breakTable', x: 33, y: 15, w: 1 },
  { kind: 'sofa', x: 28, y: 16, w: 2, color: '#e8603c' },
  { kind: 'plantBig', x: 34, y: 12 },
];

// Extra plants that appear once the "plants" upgrade is bought.
export const UPGRADE_PLANTS = [{ x: 1, y: 12 }, { x: 17, y: 12 }, { x: 27, y: 7 }, { x: 34, y: 11 }, { x: 10, y: 11 }, { x: 10, y: 8 }];
// East Wing furniture (drawn and solid only once the wing is open).
export const WING_FIXTURES = [
  { kind: 'servers', x: 43, y: 2, w: 4 },
  { kind: 'plant', x: 41, y: 2 },
  { kind: 'lectern', x: 36, y: 2 },
];
// Training room seats, all facing the screen on the top wall. Column 39 is the aisle.
export const TRAIN_SPOTS = [36, 37, 38, 40, 41].flatMap((x) => [{ x, y: 3 }, { x, y: 4 }]).filter((p) => !(p.x === 36 && p.y === 3));
export const SERVER_FIX = { tx: 44, ty: 2, sx: 44, sy: 3, face: 'up' };
export const LOUNGE = [{ kind: 'arcade', x: 34, y: 13 }, { kind: 'arcade', x: 34, y: 14 }];

// Standing spots for coffee breaks (kitchen and garden) and parties (kitchen).
export const BREAK_SPOTS = [
  { x: 31, y: 8, face: 'up', use: 'coffee' }, { x: 32, y: 8, face: 'up' }, { x: 33, y: 8, face: 'up' },
  { x: 32, y: 11, face: 'up' }, { x: 33, y: 11, face: 'up' },
  { x: 33, y: 13, face: 'down' }, { x: 33, y: 14, face: 'down' },
  { x: 32, y: 16, face: 'up' }, { x: 11, y: 11, face: 'up' }, { x: 16, y: 11, face: 'up' }, { x: 14, y: 10, face: 'up' },
];
// Canteen (upgrade): everyone sits facing up at a table or the counter. The ping-pong table
// becomes a long dining table with the same footprint.
export const CANTEEN_SEATS = [
  { x: 29, y: 14 }, { x: 30, y: 14 }, { x: 31, y: 14 }, { x: 30, y: 16 }, { x: 31, y: 16 },
  { x: 33, y: 16 }, { x: 32, y: 11 }, { x: 33, y: 11 },
];
export const SERVE_SPOT = { x: 34, y: 10, face: 'side', flip: true }; // pick up a tray at the counter
// Fire drill: everyone gathers in the lobby.
export const DRILL_SPOTS = [];
for (let y = 5; y <= 6; y++) for (let x = 9; x <= 17; x++) DRILL_SPOTS.push({ x, y });
// The breaker box in the workshop (power cuts) and the reporter's walk around the floor.
export const BREAKER = { tx: 28, ty: 2, sx: 28, sy: 3, face: 'up' };
export const PRESS_ROUTE = [[9, 9], [4, 12], [13, 12], [18, 9], [23, 7], [30, 7], [14, 6]];
export const PARTY_SPOTS = [];
for (let y = 12; y <= 16; y++) for (let x = 28; x <= 34; x++) PARTY_SPOTS.push({ x, y });
for (let y = 8; y <= 11; y++) for (let x = 30; x <= 34; x++) PARTY_SPOTS.push({ x, y });
export const MEETING_SPOTS = [
  { x: 21, y: 2, face: 'down' }, { x: 22, y: 2, face: 'down' }, { x: 23, y: 2, face: 'down' }, { x: 24, y: 2, face: 'down' },
  { x: 20, y: 3, face: 'side' }, { x: 25, y: 4, face: 'side', flip: true }, { x: 21, y: 5, face: 'up' }, { x: 24, y: 5, face: 'up' },
];
export const CEO_OFFICE_SPOT = { x: 4, y: 2 };    // behind the CEO desk
export const VISITOR_SPOT = { x: 4, y: 5 };       // in front of the CEO desk

// ---- walls ----
// Glass walls: '|' vertical, '-' horizontal, '/' and '\' 45-degree panes, 'D' door (open).
// wing: drawn and solid only once the East Wing is open. half: a low kitchen counter wall.
export const WALLS = [];
const V = (x, y0, y1, wing) => { for (let y = y0; y <= y1; y++) WALLS.push({ k: '|', x, y, wing }); };
const Hz = (y, x0, x1, doors, wing, half) => { for (let x = x0; x <= x1; x++) WALLS.push({ k: doors.includes(x) ? 'D' : half ? '=' : '-', x, y, wing }); };
const Dg = (k, x, y) => WALLS.push({ k, x, y });
// boardroom on 2F (same shape as the meeting pod)
V(18, F + 2, F + 4); Dg('\\', 18, F + 5); Dg('\\', 19, F + 6); Hz(F + 6, 20, 25, [22]); Dg('/', 26, F + 6); Dg('/', 27, F + 5); V(27, F + 2, F + 4);
// corner office, with a cut corner
V(8, 2, 4); Dg('/', 8, 5); Dg('/', 7, 6); Hz(6, 1, 6, [4]);
// meeting pod, cut corners on both sides
V(18, 2, 4); Dg('\\', 18, 5); Dg('\\', 19, 6); Hz(6, 20, 25, [22]); Dg('/', 26, 6); Dg('/', 27, 5); V(27, 2, 4);
// finance glass box
Dg('/', 18, 12); Hz(12, 19, 26, [21]); Dg('\\', 27, 12); V(18, 13, 16); V(27, 13, 16);
// low counter wall between the workshop and the kitchen
Hz(6, 28, 34, [29], false, true);
// East Wing: training room (door x=39) and server room (door x=44)
V(35, 2, 6, true); V(42, 2, 6, true); V(35, 7, 9, true); V(35, 12, 16, true);
Hz(6, 36, 41, [39], true); Hz(6, 43, 46, [44], true);

// The same walls as drawn: continuous lines in pixels along the floor (x, y = where the glass
// meets the floor). Gaps between lines are the doorways. Must match WALLS above.
export const WALL_LINES = [
  { pts: [[136, 30], [136, 84], [112, 108], [80, 108]] },                 // corner office
  { pts: [[64, 108], [11, 108]] },
  { pts: [[296, 30], [296, 84], [320, 108], [352, 108]] },                // meeting pod
  { pts: [[368, 108], [416, 108], [440, 84], [440, 30]] },
  { pts: [[296, 273], [296, 228], [320, 204], [336, 204]] },              // finance box
  { pts: [[352, 204], [416, 204], [440, 228], [440, 273]] },
  { pts: [[296, 318], [296, 372], [320, 396], [352, 396]], f2: true },   // boardroom (2F)
  { pts: [[368, 396], [416, 396], [440, 372], [440, 318]], f2: true },
  { pts: [[568, 30], [568, 156]], wing: true },                           // East Wing
  { pts: [[568, 192], [568, 273]], wing: true },
  { pts: [[568, 108], [624, 108]], wing: true },
  { pts: [[640, 108], [688, 108], [704, 108]], wing: true },
  { pts: [[680, 30], [680, 108]], wing: true },
  { pts: [[720, 108], [757, 108]], wing: true },
];

// ---- solidity grid ----
const staticSolid = [];
for (let y = 0; y < ROWS; y++) staticSolid.push(new Array(COLS).fill(false));
function solid(x, y) { if (x >= 0 && y >= 0 && x < COLS && y < ROWS) staticSolid[y][x] = true; }

for (let x = 0; x < COLS; x++) { solid(x, 0); solid(x, 1); solid(x, F - 1); solid(x, F); solid(x, F + 1); solid(x, ROWS - 1); }
for (let y = 0; y < ROWS; y++) { solid(0, y); solid(COLS - 1, y); }
for (const w of WALLS) if (w.k !== 'D') solid(w.x, w.y);
const footprint = (f) => { const out = []; for (let i = 0; i < (f.w || 1); i++) for (let j = 0; j < (f.h || 1); j++) out.push([f.x + i, f.y + j]); return out; };
for (const p of POD_RECTS) solid(p.plant.x, p.plant.y);
for (const f of [...FIXTURES, ...WING_FIXTURES, ...FLOOR2_FIXTURES]) {
  if (f.solid === false || f.dept) continue;
  for (const [x, y] of footprint(f)) solid(x, y);
}
for (const d of Object.keys(ZONES)) { const z = ZONES[d]; solid(z.plant.x, z.plant.y); solid(z.printer.x, z.printer.y); }

// Dynamic solids: desks that exist, the team furniture of open teams, upgrade props.
let dynSolid = null;
export function rebuildSolids(state) {
  dynSolid = [];
  for (let y = 0; y < ROWS; y++) dynSolid.push(new Array(COLS).fill(false));
  if (!state.expanded) for (let y = 1; y < F; y++) for (let x = WING_X; x < COLS; x++) dynSolid[y][x] = true;
  if (!state.floor2) for (let y = F; y < ROWS; y++) dynSolid[y].fill(true);
  podOf = { ...(state.pods || {}) };
  for (const d of Object.keys(ZONES)) {
    const dep = state.depts[d];
    if (!dep || !dep.unlocked) continue;
    deskSlots(d).slice(0, dep.desks).forEach((s) => { dynSolid[s.dy][s.dx] = true; });
  }
  for (const f of FIXTURES) {
    if (!f.dept || f.solid === false || !(state.depts[f.dept] && state.depts[f.dept].unlocked)) continue;
    for (const [x, y] of footprint(f)) dynSolid[y][x] = true;
  }
  if (state.upgrades.plants) for (const p of UPGRADE_PLANTS) dynSolid[p.y][p.x] = true;
  if (state.upgrades.lounge) for (const p of LOUNGE) dynSolid[p.y][p.x] = true;
}

export function isSolid(x, y) {
  if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return true;
  return staticSolid[y][x] || (dynSolid ? dynSolid[y][x] : false);
}

export function inRect(tx, ty, r) { return tx >= r.x0 && tx <= r.x1 && ty >= r.y0 && ty <= r.y1; }

export function tileCenter(tx, ty) { return { x: tx * TILE + 8, y: ty * TILE + 11 }; }
