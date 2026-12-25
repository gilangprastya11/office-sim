// Draws the office. Background (floors, walls) is cached; everything that can
// overlap is depth-sorted by its feet position every frame.
import { TILE, COLS, FLOOR_ROWS, W, H, WORK_START, WORK_END, PARTY_AT, WING_X } from './config.js';
import { DEPTS, DEPT_KEYS } from './data.js';
import {
  ZONES, deskSlots, ROOMS, FIXTURES, WALLS, WALL_LINES, UPGRADE_PLANTS, LOUNGE, zoneProps, inRect,
  WING_FIXTURES, TRAIN_SPOTS, COFFEE, FLOOR2_FIXTURES, POD_RECTS, ROOMS2, FOOD_SERVE,
} from './map.js';
import * as S from './sprites.js';
import { seatPx } from './sim.js';
import { drawLighting } from './lighting.js';

const FLOORS = {
  carpet: ['#c4b8a8', '#bfb3a2', '#b4a895', '#cdc2b3'],
  wood: ['#b98a5a', '#ad7f51', '#9c7048', '#c69868'],
  meet: ['#9ea6b6', '#99a1b1', '#8d95a6', '#a8b0bf'],
  tile: ['#e6ded1', '#d9cfbf', '#cfc4b3', '#efe8dd'],
  marble: ['#e4ddd1', '#ddd6ca', '#cfc7b9', '#ece6dc'],
  server: ['#8d8a96', '#86838f', '#77747f', '#97949f'],
  concrete: ['#a7a29c', '#a19c96', '#938e88', '#b0aba5'],
  grass: ['#7fae5c', '#78a756', '#6a9a4b', '#8cbb66'],
  ENG: ['#5d566b', '#58516a', '#4c4660', '#67607a'],
  SALES: ['#a9b3c6', '#a3adc0', '#96a0b4', '#b3bccd'],
  MKT: ['#d8c3bd', '#d2bdb7', '#c6b0aa', '#e0cdc8'],
  HR: ['#c9c09a', '#c3ba93', '#b6ad86', '#d1c8a4'],
  FIN: ['#c9ccd4', '#c3c6ce', '#b7bac4', '#d1d4db'],
  RND: ['#9fb8a8', '#99b2a2', '#8ca595', '#a9c1b1'],
  SUP: ['#dcb39c', '#d6ad96', '#c99f88', '#e3bea9'],
};
const lobbyFan = (x, y) => y <= 6 && ((x + 0.5 - 14) / 5.2) ** 2 + ((y + 0.5 - 2) / 4.2) ** 2 <= 1;
const lawn = (x, y) => ((x + 0.5 - 14) / 4.4) ** 2 + ((y + 0.5 - 10) / 2.6) ** 2 <= 1;

function floorKind(x, y, s) {
  if (inRect(x, y, ROOMS.ceo)) return 'wood';
  if (inRect(x, y, ROOMS.meeting)) return 'meet';
  if (inRect(x, y, ROOMS.training)) return 'wood';
  if (inRect(x, y, ROOMS.server)) return 'server';
  if (inRect(x, y, ZONES.FAC.rect)) return 'concrete';
  if (lobbyFan(x, y)) return 'marble';
  if (lawn(x, y)) return 'grass';
  if (inRect(x, y, ROOMS.break) || inRect(x, y, ROOMS.breakArm)) return 'tile';
  for (const d of ['ENG', 'SALES', 'MKT', 'HR', 'FIN', 'RND', 'SUP']) if (inRect(x, y, ZONES[d].rect)) return s.depts[d].unlocked ? d : 'carpet';
  return 'carpet';
}

// deterministic noise
function hash(x, y) { let h = x * 374761393 + y * 668265263; h = (h ^ (h >> 13)) * 1274126177; return ((h ^ (h >> 16)) >>> 0) / 4294967295; }
const P = (g, x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); };

// The red carpet runner: from the elevator into the hallways, round the garden.
const RUNNER = (() => {
  const h = [], v = [];
  for (let y = 5; y <= 6; y++) v.push([13, y], [14, y]);
  for (let x = 2; x <= 33; x++) h.push([x, 7]);
  for (let x = 2; x <= 9; x++) h.push([x, 12]);
  for (let y = 8; y <= 11; y++) v.push([9, y], [18, y]);
  return { h, v };
})();

let bg = null, bgKey = '';
function buildBackground(s) {
  const c = S.canvas(W, H); const g = c.getContext('2d');
  // floors
  for (let y = 1; y < FLOOR_ROWS; y++) for (let x = 0; x < COLS; x++) {
    const kind = floorKind(x, y, s), f = FLOORS[kind];
    P(g, x * TILE, y * TILE, TILE, TILE, (x + y) % 2 ? f[0] : f[1]);
    if (kind === 'wood') { g.fillStyle = f[2]; for (let i = 0; i < 4; i++) g.fillRect(x * TILE, y * TILE + i * 4 + 3, TILE, 1); g.fillRect(x * TILE + ((y * 7) % 16), y * TILE, 1, TILE); }
    if (kind === 'tile' || kind === 'marble') { P(g, x * TILE, y * TILE + 15, TILE, 1, f[2]); P(g, x * TILE + 15, y * TILE, 1, TILE, f[2]); }
    if (kind === 'concrete' && hash(x, y) > 0.6) P(g, x * TILE + 3, y * TILE + 9, 5, 1, f[2]);
    const grass = kind === 'grass';
    for (let i = 0; i < (grass ? 18 : 10); i++) {
      const px = Math.floor(hash(x * 16 + i, y * 7) * 16), py = Math.floor(hash(y * 16 + i, x * 5 + i) * 16);
      g.fillStyle = hash(x + i, y - i) > 0.5 ? f[2] : f[3];
      g.fillRect(x * TILE + px, y * TILE + py, 1, grass ? 2 : 1);
    }
  }
  // soft edges where marble and lawn meet carpet
  const edge = (test, color) => {
    for (let y = 2; y < FLOOR_ROWS - 1; y++) for (let x = 1; x < WING_X; x++) {
      if (!test(x, y)) continue;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        if (test(x + dx, y + dy) || floorKind(x + dx, y + dy, s) !== 'carpet') continue;
        if (dx === 1) P(g, x * TILE + 15, y * TILE, 1, TILE, color); if (dx === -1) P(g, x * TILE, y * TILE, 1, TILE, color);
        if (dy === 1) P(g, x * TILE, y * TILE + 15, TILE, 1, color); if (dy === -1) P(g, x * TILE, y * TILE, TILE, 1, color);
      }
    }
  };
  edge(lobbyFan, '#b9ad9a'); edge(lawn, '#5b8a43');
  // carpet runner
  for (const [x, y] of RUNNER.h) { P(g, x * TILE, y * TILE + 3, TILE, 10, '#8f4f45'); P(g, x * TILE, y * TILE + 4, TILE, 8, '#a85f50'); P(g, x * TILE, y * TILE + 7, TILE, 2, '#c4806a'); }
  for (const [x, y] of RUNNER.v) { P(g, x * TILE + 3, y * TILE, 10, TILE, '#8f4f45'); P(g, x * TILE + 4, y * TILE, 8, TILE, '#a85f50'); P(g, x * TILE + 7, y * TILE, 2, TILE, '#c4806a'); }
  // stepping stones through the garden
  for (const [x, y] of [[10.4, 10.9], [11.6, 9.6], [12.7, 10.6], [14.6, 11.2], [15.6, 10.6], [16.8, 9.3]]) {
    P(g, x * TILE, y * TILE, 7, 5, '#b8b2a6'); P(g, x * TILE, y * TILE, 7, 1, '#d2cdc2'); P(g, x * TILE + 1, y * TILE + 5, 6, 1, '#7a8a62');
  }
  // round rugs
  const oval = (cx, cy, rx, ry, cols) => cols.forEach((col, i) => { g.fillStyle = col; g.beginPath(); g.ellipse(cx, cy, rx - i * 3, ry - i * 2, 0, 0, Math.PI * 2); g.fill(); });
  oval(4.5 * TILE, 5 * TILE, 42, 12, ['#4e5f8a', '#6b7dab', '#4e5f8a']);
  if (s.depts.HR.unlocked) oval(14 * TILE + 4, 14.6 * TILE, 40, 20, ['#8e6aa8', '#ad8bc4', '#c8a9da']);
  if (s.depts.MKT.unlocked) oval(4.5 * TILE, 15 * TILE, 36, 13, ['#d06b5a', '#e8a85c', '#f2d27a']);
  oval(23 * TILE, 10.5 * TILE, 58, 14, ['#3f5f9a', '#5577b5']);
  // locked team corners: dust sheets and hatching
  for (const d of DEPT_KEYS) {
    if (s.depts[d].unlocked || (DEPTS[d].wing && !s.expanded)) continue;
    const r = ZONES[d].rect, rx = r.x0 * TILE + 2, ry = r.y0 * TILE - 3, rw = (r.x1 - r.x0 + 1) * TILE - 4, rh = (r.y1 - r.y0 + 1) * TILE + 2;
    g.fillStyle = 'rgba(70,55,80,0.10)'; g.fillRect(rx, ry, rw, rh);
    g.fillStyle = 'rgba(70,55,80,0.16)';
    for (let i = -rh; i < rw; i += 6) for (let j = 0; j < rh; j++) { const xx = i + j; if (xx >= 0 && xx < rw) g.fillRect(rx + xx, ry + j, 1, 1); }
    g.strokeStyle = 'rgba(70,55,80,0.35)'; g.setLineDash([3, 3]); g.strokeRect(rx + 0.5, ry + 0.5, rw - 1, rh - 1); g.setLineDash([]);
  }

  // top wall
  P(g, 0, 0, W, TILE - 4, '#4a3f52'); P(g, 0, TILE - 5, W, 1, '#5c5065');
  P(g, 0, TILE - 4, W, TILE + 4, '#ece3d3'); P(g, 0, TILE - 4, W, 1, '#f5eee2'); P(g, 0, 2 * TILE - 3, W, 3, '#c9bca6');
  for (const wx of WINDOWS) {
    const x = wx * TILE - 4, y = TILE - 1;
    g.fillStyle = 'rgba(255,248,230,0.10)'; g.beginPath(); g.moveTo(x - 2, 2 * TILE); g.lineTo(x + 26, 2 * TILE); g.lineTo(x + 38, 5 * TILE); g.lineTo(x + 10, 5 * TILE); g.fill();
    P(g, x, y, 24, 14, '#5a4e60'); P(g, x + 1, y + 1, 22, 12, '#a8cbe0'); P(g, x + 1, y + 1, 22, 4, '#c6e0ee');
    P(g, x + 3, y + 2, 2, 9, '#e9f4fa'); P(g, x + 6, y + 2, 1, 9, '#e9f4fa'); P(g, x + 11, y, 2, 14, '#5a4e60'); P(g, x - 1, y + 13, 26, 2, '#d8cdb9');
  }
  // elevator
  const ex = 13 * TILE, ey = TILE - 3;
  P(g, ex - 3, ey - 2, 38, 21, '#7d7886'); P(g, ex, ey, 32, 19, '#b9bcc6'); P(g, ex + 1, ey + 1, 14, 17, '#d4d7df'); P(g, ex + 17, ey + 1, 14, 17, '#d4d7df');
  P(g, ex + 15, ey, 2, 19, '#8f939e'); P(g, ex + 12, ey - 6, 8, 4, '#2b2232'); P(g, ex + 14, ey - 5, 1, 2, '#f2c94c'); P(g, ex + 17, ey - 5, 1, 2, '#f2c94c');
  // company sign
  const sx = 15 * TILE + 6, sy = TILE - 2;
  P(g, sx, sy, 36, 16, '#2b2232'); P(g, sx, sy, 36, 1, '#4a3f52'); P(g, sx + 3, sy + 5, 5, 6, '#e8603c'); P(g, sx + 4, sy + 6, 3, 4, '#f2c94c');
  S.pixelText(g, 'CORNER', sx + 10, sy + 2, '#f2c94c'); S.pixelText(g, 'OFFICE', sx + 10, sy + 9, '#f3ebdd');
  // whiteboard in the meeting pod, art in the corner office, tool wall in the workshop
  P(g, 21 * TILE + 4, TILE, 44, 14, '#8a8592'); P(g, 21 * TILE + 5, TILE + 1, 42, 12, '#fbfaf6');
  P(g, 21 * TILE + 8, TILE + 4, 12, 1, '#e8603c'); P(g, 21 * TILE + 8, TILE + 7, 20, 1, '#3f6fa8'); P(g, 21 * TILE + 32, TILE + 3, 1, 8, '#3f6fa8'); P(g, 21 * TILE + 32, TILE + 10, 10, 1, '#3f6fa8');
  P(g, 58, TILE + 1, 20, 13, '#6e5036'); P(g, 60, TILE + 3, 16, 9, '#e8b65c'); P(g, 62, TILE + 7, 6, 5, '#d9746a'); P(g, 68, TILE + 5, 6, 7, '#6a8fc4');
  S.toolWall(g, 28 * TILE + 4, TILE, 104);
  // breaker box
  P(g, 28 * TILE + 3, TILE + 16, 10, 12, '#6b6474'); P(g, 28 * TILE + 4, TILE + 17, 8, 10, '#9a95a3'); P(g, 28 * TILE + 6, TILE + 19, 1, 4, '#2b2232'); P(g, 28 * TILE + 9, TILE + 19, 1, 4, '#2b2232'); P(g, 28 * TILE + 5, TILE + 24, 6, 1, '#f2c94c');
  S.wallSign(g, 31 * TILE + 8, TILE + 4, 'WORKSHOP', '#5a4e3a', '#f2c94c');
  // room signs on the wall
  S.wallSign(g, 4.5 * TILE, TILE + 17, 'CEO', '#2b2232', '#f2c94c');
  S.wallSign(g, 23 * TILE, TILE + 17, 'MEETING', '#2b2232', '#9fd0ff');
  // wall shadow on the floor
  const grad = g.createLinearGradient(0, 2 * TILE, 0, 2 * TILE + 8);
  grad.addColorStop(0, 'rgba(62,44,92,0.28)'); grad.addColorStop(1, 'rgba(62,44,92,0)');
  g.fillStyle = grad; g.fillRect(0, 2 * TILE, W, 8);
  // side + bottom walls
  P(g, 0, 0, 6, H, '#2b2232'); P(g, W - 6, 0, 6, H, '#2b2232'); P(g, 0, H - 10, W, 10, '#2b2232');
  P(g, 6, TILE, 5, H - TILE - 10, '#4a3f52'); P(g, W - 11, TILE, 5, H - TILE - 10, '#4a3f52'); P(g, 6, H - 15, W - 12, 5, '#4a3f52');
  P(g, 10, TILE, 1, H - TILE - 15, '#5c5065'); P(g, W - 11, TILE, 1, H - TILE - 15, '#5c5065'); P(g, 11, H - 15, W - 22, 1, '#5c5065');
  // a window in the west wall of the corner office
  P(g, 6, 40, 5, 30, '#a8cbe0'); P(g, 6, 40, 5, 1, '#5a4e60'); P(g, 6, 69, 5, 1, '#5a4e60'); P(g, 7, 43, 1, 22, '#e9f4fa');
  g.fillStyle = 'rgba(255,248,230,0.10)'; g.beginPath(); g.moveTo(11, 40); g.lineTo(11, 70); g.lineTo(60, 84); g.lineTo(60, 50); g.fill();
  // East Wing: training screen and server room sign, or a construction zone while locked
  if (s.expanded) {
    const tx = 37 * TILE + 4, ty = TILE - 2;
    P(g, tx - 1, ty - 1, 58, 17, '#5a4e60'); P(g, tx, ty, 56, 15, '#f4f6f8');
    P(g, tx + 4, ty + 3, 14, 2, '#6a8fc4'); P(g, tx + 4, ty + 7, 22, 1, '#c9cdd6'); P(g, tx + 4, ty + 10, 18, 1, '#c9cdd6');
    P(g, tx + 34, ty + 9, 3, 4, '#e8603c'); P(g, tx + 39, ty + 6, 3, 7, '#f2c94c'); P(g, tx + 44, ty + 3, 3, 10, '#5fa37a');
    P(g, 43 * TILE + 14, TILE + 1, 36, 9, '#2b2232');
    S.pixelText(g, 'SERVERS', 43 * TILE + 18, TILE + 3, '#7fe0e6');
    S.wallSign(g, 39 * TILE, TILE + 17, 'TRAINING', '#2b2232', '#f2c94c');
  } else {
    const x0 = WING_X * TILE, y0 = TILE - 4, x1 = W - 11, y1 = H - 15;
    P(g, x0, y0, x1 - x0, y1 - y0, '#3b3142');
    g.fillStyle = '#433849';
    for (let i = -(y1 - y0); i < x1 - x0; i += 8) for (let j = 0; j < y1 - y0; j++) { const xx = i + j; if (xx >= 0 && xx < x1 - x0) g.fillRect(x0 + xx, y0 + j, 2, 1); }
    for (let y = y0; y < y1; y += 8) { P(g, x0, y, 4, 4, '#f2c94c'); P(g, x0, y + 4, 4, 4, '#2b2232'); }
    P(g, x0 + 40, y1 - 40, 18, 14, '#9c7048'); P(g, x0 + 60, y1 - 34, 14, 8, '#9c7048'); P(g, x0 + 40, y1 - 34, 18, 1, '#7a5236'); P(g, x0 + 48, y1 - 40, 1, 14, '#7a5236');
    g.fillStyle = '#b9bcc6'; g.fillRect(x0 + 130, y0 + 40, 2, 40); g.fillRect(x0 + 142, y0 + 40, 2, 40); for (let k = 0; k < 6; k++) g.fillRect(x0 + 130, y0 + 44 + k * 6, 14, 1);
    // a temporary east wall with a taped-off door
    P(g, x0, y0, 5, H - y0 - 10, '#4a3f52'); P(g, x0, y0, 1, H - y0 - 15, '#5c5065'); P(g, x0 + 5, 0, 6, H, '#2b2232');
    const dy = 12 * TILE - 4;
    P(g, x0, dy, 5, TILE + 8, '#3b3142');
    for (let y = dy; y < dy + TILE + 8; y += 6) { P(g, x0, y, 5, 3, '#f2c94c'); P(g, x0, y + 3, 5, 3, '#2b2232'); }
  }
  return c;
}
const WINDOWS = [2, 5, 20, 24, 37, 40];

// ---------------------------------------------------------------- second floor
// Drawn in its own local coordinates (row 18 of the world = row 0 here).
const FR = FLOOR_ROWS;
function floorKind2(x, y, s) {
  const wy = y + FR;
  if (inRect(x, wy, ROOMS2.boardroom)) return 'wood';
  if (inRect(x, wy, ROOMS2.food)) return 'tile';
  if (inRect(x, wy, ROOMS2.lounge)) return 'meet';
  if (inRect(x, wy, ROOMS2.landing) || (x >= 12 && x <= 15 && wy <= FR + 7)) return 'marble';
  for (const [i, p] of POD_RECTS.entries()) {
    if (!inRect(x, wy, p.rect)) continue;
    const d = Object.keys(s.pods || {}).find((k) => s.pods[k] === i);
    return d ? d : 'carpet';
  }
  return 'carpet';
}
let bg2 = null, bg2Key = '';
function buildFloor2(s) {
  const c = S.canvas(W, H); const g = c.getContext('2d');
  for (let y = 1; y < FR; y++) for (let x = 0; x < COLS; x++) {
    const kind = floorKind2(x, y, s), f = FLOORS[kind];
    P(g, x * TILE, y * TILE, TILE, TILE, (x + y) % 2 ? f[0] : f[1]);
    if (kind === 'wood') { g.fillStyle = f[2]; for (let i = 0; i < 4; i++) g.fillRect(x * TILE, y * TILE + i * 4 + 3, TILE, 1); }
    if (kind === 'tile' || kind === 'marble') { P(g, x * TILE, y * TILE + 15, TILE, 1, f[2]); P(g, x * TILE + 15, y * TILE, 1, TILE, f[2]); }
    for (let i = 0; i < 10; i++) {
      const px = Math.floor(hash(x * 16 + i, y * 7 + 99) * 16), py = Math.floor(hash(y * 16 + i, x * 5 + i + 99) * 16);
      g.fillStyle = hash(x + i, y - i + 50) > 0.5 ? f[2] : f[3]; g.fillRect(x * TILE + px, y * TILE + py, 1, 1);
    }
  }
  // a runner along the corridor
  for (let x = 2; x <= 45; x++) { const y = 7; P(g, x * TILE, y * TILE + 3, TILE, 10, '#4a5a7a'); P(g, x * TILE, y * TILE + 4, TILE, 8, '#5b6f96'); P(g, x * TILE, y * TILE + 7, TILE, 2, '#8296bd'); }
  const oval = (cx, cy, rx, ry, cols) => cols.forEach((col, i) => { g.fillStyle = col; g.beginPath(); g.ellipse(cx, cy, rx - i * 3, ry - i * 2, 0, 0, Math.PI * 2); g.fill(); });
  oval(41.5 * TILE, 4.2 * TILE, 70, 16, ['#2f3e5e', '#3f5277']);
  oval(23 * TILE, 4 * TILE, 52, 18, ['#6a3a3a', '#8a4a44']);
  // locked pods: dust sheets
  POD_RECTS.forEach((p, i) => {
    if (Object.values(s.pods || {}).includes(i)) return;
    const r = p.rect, rx = r.x0 * TILE + 2, ry = (r.y0 - FR) * TILE - 3, rw = (r.x1 - r.x0 + 1) * TILE - 4, rh = (r.y1 - r.y0 + 1) * TILE + 2;
    g.fillStyle = 'rgba(70,55,80,0.10)'; g.fillRect(rx, ry, rw, rh);
    g.strokeStyle = 'rgba(70,55,80,0.35)'; g.setLineDash([3, 3]); g.strokeRect(rx + 0.5, ry + 0.5, rw - 1, rh - 1); g.setLineDash([]);
    S.pixelText(g, 'POD FOR RENT', rx + rw / 2 - S.textWidth('POD FOR RENT') / 2, ry + rh / 2 - 3, 'rgba(70,55,80,0.55)');
  });
  // top wall, windows, elevator, sign
  P(g, 0, 0, W, TILE - 4, '#4a3f52'); P(g, 0, TILE - 5, W, 1, '#5c5065');
  P(g, 0, TILE - 4, W, TILE + 4, '#e3e6ec'); P(g, 0, TILE - 4, W, 1, '#f3f5f8'); P(g, 0, 2 * TILE - 3, W, 3, '#b8bcc8');
  for (const wx of [2, 5, 8, 20, 24, 37, 40]) {
    const x = wx * TILE - 4, y = TILE - 1;
    g.fillStyle = 'rgba(255,248,230,0.10)'; g.beginPath(); g.moveTo(x - 2, 2 * TILE); g.lineTo(x + 26, 2 * TILE); g.lineTo(x + 38, 5 * TILE); g.lineTo(x + 10, 5 * TILE); g.fill();
    P(g, x, y, 24, 14, '#5a4e60'); P(g, x + 1, y + 1, 22, 12, '#a8cbe0'); P(g, x + 1, y + 1, 22, 4, '#c6e0ee');
    P(g, x + 3, y + 2, 2, 9, '#e9f4fa'); P(g, x + 11, y, 2, 14, '#5a4e60'); P(g, x - 1, y + 13, 26, 2, '#d8cdb9');
  }
  const ex = 13 * TILE, ey = TILE - 3;
  P(g, ex - 3, ey - 2, 38, 21, '#7d7886'); P(g, ex, ey, 32, 19, '#b9bcc6'); P(g, ex + 1, ey + 1, 14, 17, '#d4d7df'); P(g, ex + 17, ey + 1, 14, 17, '#d4d7df');
  P(g, ex + 15, ey, 2, 19, '#8f939e'); P(g, ex + 12, ey - 6, 8, 4, '#2b2232'); S.pixelText(g, '2', ex + 15, ey - 6, '#f2c94c');
  S.wallSign(g, 23 * TILE, TILE + 17, 'BOARDROOM', '#2b2232', '#f2c94c');
  S.wallSign(g, 31.5 * TILE, TILE + 4, 'FOOD COURT', '#c8443a', '#fbf0d8');
  S.wallSign(g, 41.5 * TILE, TILE + 4, 'EXEC LOUNGE', '#1d2a3a', '#9fd0ff');
  P(g, 21 * TILE + 4, TILE, 44, 14, '#6e5036'); P(g, 21 * TILE + 6, TILE + 2, 40, 10, '#2b2232'); // boardroom screen
  P(g, 21 * TILE + 10, TILE + 8, 4, 3, '#5fa37a'); P(g, 21 * TILE + 16, TILE + 6, 4, 5, '#f2c94c'); P(g, 21 * TILE + 22, TILE + 4, 4, 7, '#e8603c');
  const grad = g.createLinearGradient(0, 2 * TILE, 0, 2 * TILE + 8);
  grad.addColorStop(0, 'rgba(62,44,92,0.28)'); grad.addColorStop(1, 'rgba(62,44,92,0)');
  g.fillStyle = grad; g.fillRect(0, 2 * TILE, W, 8);
  P(g, 0, 0, 6, H, '#2b2232'); P(g, W - 6, 0, 6, H, '#2b2232'); P(g, 0, H - 10, W, 10, '#2b2232');
  P(g, 6, TILE, 5, H - TILE - 10, '#4a3f52'); P(g, W - 11, TILE, 5, H - TILE - 10, '#4a3f52'); P(g, 6, H - 15, W - 12, 5, '#4a3f52');
  P(g, 10, TILE, 1, H - TILE - 15, '#5c5065'); P(g, W - 11, TILE, 1, H - TILE - 15, '#5c5065'); P(g, 11, H - 15, W - 22, 1, '#5c5065');
  return c;
}

function bgSignature(s) {
  return DEPT_KEYS.map((d) => (s.depts[d].unlocked ? 1 : 0)).join('') + (s.expanded ? 'E' : '');
}

// ---------------------------------------------------------------- glass walls
// Every wall line is stamped pixel by pixel into two cached layers (glass, frame) and
// split into one piece per tile row, so people sort in front of or behind it correctly.
const GH = 14; // glass height in px
let wallPieces = null, wallKey = '';
function buildWalls(expanded, floor2) {
  const rows = new Map();
  const piece = (row) => { if (!rows.has(row)) rows.set(row, { glass: [], cap: [], hi: [], post: [], mull: [] }); return rows.get(row); };
  for (const line of WALL_LINES) {
    if (line.wing && !expanded) continue;
    if (line.f2 && !floor2) continue;
    const pts = line.pts;
    for (let k = 0; k < pts.length - 1; k++) {
      const [x0, y0] = pts[k], [x1, y1] = pts[k + 1];
      const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
      const flat = y0 === y1;
      for (let i = 0; i <= n; i++) {
        const px = Math.round(x0 + ((x1 - x0) * i) / n), py = Math.round(y0 + ((y1 - y0) * i) / n);
        const p = piece(Math.floor((py - 1) / TILE));
        p.glass.push([px, py]); p.cap.push([px, py]); p.hi.push([px, py]);
        if (flat && i > 2 && i < n - 2 && (px % 32) === 0) p.mull.push([px, py]);
      }
    }
    for (const [px, py] of pts) piece(Math.floor((py - 1) / TILE)).post.push([px, py]);
  }
  const out = [];
  for (const [row, p] of rows) {
    const all = p.glass;
    const minX = Math.min(...all.map((q) => q[0])) - 3, maxX = Math.max(...all.map((q) => q[0])) + 3;
    const minY = Math.min(...all.map((q) => q[1])) - GH - 3, maxY = Math.max(...all.map((q) => q[1])) + 3;
    const w = maxX - minX, h = maxY - minY;
    const glass = S.canvas(w, h), frame = S.canvas(w, h);
    const g = glass.getContext('2d'), f = frame.getContext('2d');
    for (const [px, py] of p.glass) {
      P(g, px - minX - 1, py - minY - GH, 3, GH, '#cfe4ee');
      P(g, px - minX - 1, py - minY - GH + 2, 3, 1, '#f2fafe');
    }
    for (const [px, py] of p.cap) { P(f, px - minX - 1, py - minY - GH - 1, 3, 3, '#3d3542'); P(f, px - minX - 1, py - minY - 1, 3, 2, '#5a4e60'); }
    for (const [px, py] of p.hi) P(f, px - minX, py - minY - GH - 1, 1, 1, '#6e6278');
    for (const [px, py] of p.mull) P(f, px - minX, py - minY - GH + 1, 1, GH - 2, '#9aa9b4');
    for (const [px, py] of p.post) P(f, px - minX - 1, py - minY - GH - 1, 3, GH + 2, '#3d3542');
    out.push({ y: row * TILE + 13, x: minX, top: minY, glass, frame });
  }
  return out;
}
function halfWall(g, x, y) { P(g, x * TILE, y * TILE + 2, 16, 10, '#9a8f86'); P(g, x * TILE, y * TILE + 2, 16, 2, '#b8ada3'); P(g, x * TILE, y * TILE + 11, 16, 2, '#6e655e'); }

// ---------------------------------------------------------------- sheets
const sheets = new Map();
function sheetFor(w) {
  const kind = w.carry === 'case' ? 'case' : w.carry === 'cup' ? 'cup' : w.carry === 'tray' ? 'tray' : 'box';
  const key = `${w.id}|${kind}|${w.look.shirt}${w.look.hair}${w.look.style}${w.look.skin}`;
  let sh = sheets.get(key);
  if (!sh) { sh = S.characterSheet(w.look, kind); sheets.set(key, sh); }
  return sh;
}

// ---------------------------------------------------------------- frame
const lerp = (a, b, t) => a + (b - a) * t;

function drawFixture(g, f, s, t, view) {
  const x = f.x * TILE + (f.px || 0), y = f.y * TILE + (f.py || 0), w = f.w || 1, h = f.h || 1;
  switch (f.kind) {
    case 'plant': S.plant(g, x, y, false); break;
    case 'plantBig': S.plant(g, x, y, true); break;
    case 'bookshelf': S.bookshelf(g, x, y, w); break;
    case 'ceoDesk': S.ceoDesk(g, x, y); break;
    case 'armchair': S.armchair(g, x, y); break;
    case 'cooler': S.cooler(g, x, y); break;
    case 'sofa': S.sofa(g, x, y, w, f.color); break;
    case 'reception': S.reception(g, x, y); break;
    case 'roundTable': S.roundTable(g, x, y, w, h); break;
    case 'tree': S.tree(g, x - TILE, y - TILE + 4); break;
    case 'bench': S.bench(g, x, y, w); break;
    case 'beanbag': S.beanbag(g, x, y, f.color); break;
    case 'gong': S.gong(g, x, y, t, view.gongAt && t - view.gongAt < 1.2); break;
    case 'moodboard': S.moodboard(g, x, y); break;
    case 'booth': S.booth(g, x, y); break;
    case 'staircase': S.staircase(g, x + 4, y, !!s.floor2); break;
    case 'coffee': S.coffeeMachine(g, x, y + 4, s.breakdowns.some((b) => b.kind === 'coffee'), t, s.upgrades.espresso); break;
    case 'vending': S.vending(g, x, y + 4); break;
    case 'fridge': S.fridge(g, x, y + 4); break;
    case 'counter': S.counter(g, x, y, w); break;
    case 'stool': S.stool(g, x, y); break;
    case 'pingpong': if (s.upgrades.canteen) S.breakTable(g, x, y, w); else S.pingpong(g, x, y); break;
    case 'breakTable': S.breakTable(g, x, y, w); if (w === 2 && (s.birthday && !s.birthday.done || s.party)) S.cake(g, x + 11, y + 1, t); break;
    case 'servers': S.servers(g, x, y, w, t, s.breakdowns.some((b) => b.kind === 'server')); break;
    case 'lectern': S.lectern(g, x, y); break;
    default: break;
  }
}
// Fixtures whose sprite reaches further down than their tile get a later sort key.
const SORT_EXTRA = { tree: 14, staircase: 14, roundTable: 16 };

export function render(ctx, s, alpha, R, t, view) {
  ctx.setTransform(R, 0, 0, R, 0, 0);
  ctx.imageSmoothingEnabled = false;
  const fl = s.floor2 && view.floor ? 1 : 0;
  if (fl) {
    const k2 = JSON.stringify(s.pods || {});
    if (!bg2 || k2 !== bg2Key) { bg2 = buildFloor2(s); bg2Key = k2; }
    ctx.drawImage(bg2, 0, 0);
    ctx.setTransform(R, 0, 0, R, 0, -H * R); // world rows 18-35 on screen
  } else {
    const sig = bgSignature(s);
    if (!bg || sig !== bgKey) { bg = buildBackground(s); bgKey = sig; }
    ctx.drawImage(bg, 0, 0);
  }

  const snap = (v) => Math.round(v * R) / R; // smooth sub-pixel motion, crisp sprites
  const items = [];
  const add = (y, fn) => items.push({ y, fn });

  // occupied seats
  const seated = new Map();
  for (const w of s.workers) if (w.mode === 'desk') seated.set(`${w.dept}:${w.slot}`, w);

  const power = s.breakdowns.some((b) => b.kind === 'power');
  screens.length = 0;
  // desks
  for (const d of DEPT_KEYS) {
    const dep = s.depts[d];
    if (!dep.unlocked) continue;
    deskSlots(d).slice(0, dep.desks).forEach((sl, i) => {
      const owner = s.workers.find((w) => w.dept === d && w.slot === i && !w.fired);
      const x = sl.dx * TILE, y = sl.dy * TILE;
      const h = hash(sl.dx, sl.dy);
      add(y + 14, (g) => {
        S.desk(g, x, y, { mug: h > 0.5 ? ['#e8603c', '#6a9fd8', '#f4f1ea', '#5fa37a'][Math.floor(h * 8) % 4] : null, papers: h < 0.35, plant: h > 0.85 && i !== 0, dual: s.upgrades.pcs });
        let kind = 'off';
        const w = seated.get(`${d}:${i}`);
        if (w) kind = w.flash > 0 ? 'flash' : w.slack > 0 ? w.slackType : DEPTS[d].screen;
        if (power) kind = 'off';
        else if (owner && owner.mode !== 'away' && s.minute < WORK_END) kind = 'off';
        S.drawScreen(g, x + 4, y + 2, kind, t, (sl.dx * 3 + sl.dy) % 7);
        if (d === 'ENG' && kind !== 'off') { g.fillStyle = 'rgba(120,200,255,0.16)'; g.fillRect(x + 1, y, 14, 12); }
        if (kind !== 'off') screens.push({ x: x + 8, y });
        if (kind !== 'off' && view.glow > 0) { g.fillStyle = `rgba(190,225,255,${0.35 * view.glow})`; g.fillRect(x + 2, y + 1, 12, 10); }
        if (i === 0) { g.fillStyle = DEPTS[d].color; g.fillRect(x + 1, y + 13, 3, 2); }
      });
      if (!seated.get(`${d}:${i}`)) {
        add(sl.sy * TILE + 6, (g) => g.drawImage(S.chairEmpty(i === 0 ? '#5a3f4a' : '#3e3747'), sl.sx * TILE + 2, sl.sy * TILE - 1));
      }
    });
  }

  // fixtures
  for (const f of (s.expanded ? [...FIXTURES, ...WING_FIXTURES] : FIXTURES)) {
    if (f.dept && !s.depts[f.dept].unlocked) continue;
    add(f.y * TILE + (f.h || 1) * TILE - 2 + (SORT_EXTRA[f.kind] || 0), (g) => drawFixture(g, f, s, t, view));
  }
  if (s.expanded) {
    const used = new Set(s.workers.filter((w) => w.mode === 'train').map((w) => w.trainSpot));
    TRAIN_SPOTS.forEach((p, i) => { if (!used.has(i)) add(p.y * TILE + 6, (g) => S.trainChair(g, p.x * TILE, p.y * TILE)); });
  }
  for (const d of DEPT_KEYS) {
    if (DEPTS[d].wing && !s.expanded) continue;
    const p = zoneProps(d);
    add(p.plant.y * TILE + 14, (g) => S.plant(g, p.plant.x * TILE, p.plant.y * TILE, false));
    if (s.depts[d].unlocked) {
      const broken = s.breakdowns.some((b) => b.kind === 'printer' && b.dept === d);
      add(p.printer.y * TILE + 14, (g) => S.printer(g, p.printer.x * TILE, p.printer.y * TILE, broken, t));
    }
  }
  if (s.upgrades.plants) for (const p of UPGRADE_PLANTS) add(p.y * TILE + 14, (g) => S.plant(g, p.x * TILE, p.y * TILE, false));
  if (s.upgrades.lounge) for (const p of LOUNGE) add(p.y * TILE + 14, (g) => S.arcade(g, p.x * TILE, p.y * TILE, t));
  if (fl) {
    for (const f of FLOOR2_FIXTURES) {
      if (f.kind === 'arcade') { add(f.y * TILE + 14, (g) => S.arcade(g, f.x * TILE, f.y * TILE, t)); continue; }
      add(f.y * TILE + (f.h || 1) * TILE - 2 + (SORT_EXTRA[f.kind] || 0), (g) => drawFixture(g, f, s, t, view));
    }
    POD_RECTS.forEach((p, i) => {
      add(p.plant.y * TILE + 14, (g) => S.plant(g, p.plant.x * TILE, p.plant.y * TILE, false));
      const d = Object.keys(s.pods || {}).find((k) => s.pods[k] === i);
      if (d) add(p.rect.y0 * TILE - 2, (g) => S.hangingSign(g, (p.rect.x0 + 4) * TILE, (p.rect.y0 - 1) * TILE - 6, `${DEPTS[d].name.toUpperCase()} POD`, '#2b2232', DEPTS[d].color));
    });
    if (s.upgrades.canteen) add((FOOD_SERVE.y - 1) * TILE + 14, (g) => S.hangingSign(g, 33.5 * TILE, (FOOD_SERVE.y - 2) * TILE + 6, s.minute >= 700 && s.minute < 850 ? 'LUNCH ON' : 'LUNCH 12', '#2b2232', '#f2c94c'));
  }

  // glass walls, in depth order so people behind them sit behind the glass
  if (!wallPieces || wallKey !== `${!!s.expanded}${!!s.floor2}`) { wallPieces = buildWalls(s.expanded, s.floor2); wallKey = `${!!s.expanded}${!!s.floor2}`; }
  for (const wp of wallPieces) {
    add(wp.y, (g) => { g.globalAlpha = 0.55; g.drawImage(wp.glass, wp.x, wp.top); g.globalAlpha = 1; g.drawImage(wp.frame, wp.x, wp.top); });
  }
  for (const wl of WALLS) if (wl.k === '=') add(wl.y * TILE + 13, (g) => halfWall(g, wl.x, wl.y));

  // signs that belong to each place
  const on = (d) => s.depts[d].unlocked;
  if (on('ENG')) add(8 * TILE - 2, (g) => { S.hangingSign(g, 4.5 * TILE, 7 * TILE - 4, '{CODE}', '#1d1a2a', '#7fe0e6', 'rgba(127,224,230,0.22)'); });
  if (on('SALES')) add(6 * TILE + 15, (g) => S.leaderboard(g, 20 * TILE + 8, 6 * TILE - 10, t));
  if (on('MKT')) add(13 * TILE - 2, (g) => S.hangingSign(g, 4.5 * TILE, 12 * TILE - 6, 'STUDIO', '#2b1d2a', '#ff8fb1', 'rgba(255,143,177,0.22)'));
  if (on('HR')) add(13 * TILE - 2, (g) => S.hangingSign(g, 14 * TILE, 12 * TILE - 6, 'PEOPLE', '#8a6a4a', '#fbf0d8'));
  if (on('FIN')) add(12 * TILE + 14, (g) => S.ticker(g, 19 * TILE + 2, 12 * TILE - 5, 7 * TILE + 12, t));
  if (s.expanded && on('RND')) add(8 * TILE - 2, (g) => S.hangingSign(g, 40.5 * TILE, 7 * TILE - 4, 'R+D LAB', '#1d2a22', '#8ff0b0', 'rgba(143,240,176,0.22)'));
  if (s.expanded && on('SUP')) add(13 * TILE - 2, (g) => S.hangingSign(g, 40.5 * TILE, 12 * TILE - 6, 'SUPPORT', '#2a2a3a', '#ffd27a'));
  add(12 * TILE + 14, (g) => S.hangingSign(g, 31.5 * TILE, 11 * TILE + 8, s.upgrades.canteen ? 'CANTEEN' : 'KITCHEN', '#c8443a', '#fbf0d8'));
  if (s.upgrades.canteen) add(10 * TILE + 14, (g) => S.hangingSign(g, 33 * TILE, 9 * TILE + 2, s.minute >= 700 && s.minute < 850 ? 'LUNCH ON' : 'LUNCH 12', '#2b2232', '#f2c94c', s.minute >= 700 && s.minute < 850 ? 'rgba(242,201,76,0.25)' : null));
  // birthday banner over the kitchen
  if (s.birthday && (!s.birthday.done || s.party)) {
    add(12 * TILE + 15, (g) => {
      const b = s.workers.find((w) => w.id === s.birthday.id);
      const label = `HAPPY BIRTHDAY ${b ? b.name.split(' ')[0] : ''}!`;
      const tw = S.textWidth(label) + 6, bx = 31.5 * TILE - tw / 2, by = 12 * TILE + 6;
      g.fillStyle = '#f6f1e6'; g.fillRect(bx, by, tw, 9); g.fillStyle = '#e8603c'; g.fillRect(bx, by, tw, 1); g.fillRect(bx, by + 8, tw, 1);
      S.pixelText(g, label, bx + 3, by + 2, '#2b2232');
      for (let i = 0; i < tw; i += 5) { g.fillStyle = ['#e8603c', '#f2c94c', '#6a9fd8'][(i / 5) % 3]; g.fillRect(bx + i, by + 9 + (i % 10 === 0 ? 1 : 0), 2, 2); }
    });
  }

  // the office dog
  if (s.dog) {
    const d = s.dog, x = snap(lerp(d.px, d.x, alpha)), y = snap(lerp(d.py, d.y, alpha));
    add(y, (g) => {
      const frame = d.moving ? 1 + (Math.floor(t * 8) % 2) : 0;
      if (d.flip) { g.save(); g.translate(x * 2, 0); g.scale(-1, 1); }
      S.dog(g, x - 8, y - 13, frame);
      if (d.flip) g.restore();
    });
  }

  // characters
  const people = [...s.workers.filter((w) => w.mode !== 'away'), ...(s.ceo.mode === 'away' ? [] : [s.ceo]), ...(s.sceneActors || [])];
  if (s.visitor && s.visitor.npc && s.visitor.npc.mode !== 'away') people.push(s.visitor.npc);
  if (s.reporter && s.reporter.npc && s.reporter.npc.mode !== 'away') people.push(s.reporter.npc);
  for (const w of people) {
    if (w.mode === 'ride') continue; // inside the elevator
    if (w.mode === 'desk') {
      const sp = seatPx(w);
      add(sp.y + 1, (g) => drawSeated(g, w, sp.x, sp.y, t, view));
    } else if (w.mode === 'train') {
      const x = Math.round(w.x), y = Math.round(w.y);
      add(y + 1, (g) => drawSeated(g, w, x, y, t, view, true));
    } else if (w.mode === 'eat') {
      const x = Math.round(w.x), y = Math.round(w.y);
      add(y + 1, (g) => drawSeated(g, w, x, y, t, view, false, true));
    } else {
      const x = snap(lerp(w.px, w.x, alpha)), y = snap(lerp(w.py, w.y, alpha));
      add(y, (g) => drawStanding(g, w, x, y, t, view));
    }
  }

  items.sort((a, b) => a.y - b.y);
  for (const it of items) if (fl ? it.y >= H : it.y < H + 6) it.fn(ctx);

  // breakdown effects
  for (const b of s.breakdowns) {
    const bx = b.tx * TILE + 8, by = b.ty * TILE + (b.kind === 'coffee' ? -4 : b.kind === 'server' ? -8 : 2);
    for (let i = 0; i < 3; i++) {
      const k = ((t * 0.8 + i / 3) % 1);
      ctx.fillStyle = `rgba(90,84,98,${0.55 * (1 - k)})`;
      const sz = 2 + k * 3;
      ctx.fillRect(snap(bx - 2 + Math.sin(t * 2 + i) * 3), snap(by - k * 14), sz, sz);
    }
    const pulse = Math.floor(t * 3) % 2;
    ctx.drawImage(S.bubble('wrench'), bx - 5, by - 24 - pulse);
  }
  // coffee steam
  if (!s.breakdowns.some((b) => b.kind === 'coffee') && s.workers.some((w) => w.mode === 'break' && w.spotIdx === 0)) {
    for (let i = 0; i < 2; i++) { const k = (t * 0.7 + i * 0.5) % 1; ctx.fillStyle = `rgba(255,255,255,${0.5 * (1 - k)})`; ctx.fillRect(snap(COFFEE.tx * TILE + 9 + Math.sin(t * 3 + i) * 2), snap(COFFEE.ty * TILE + 10 - k * 10), 2, 2); }
  }

  // particles
  for (const p of view.particles) {
    const a = Math.min(1, p.life * 2);
    ctx.globalAlpha = a;
    if (p.text) {
      const w = S.textWidth(p.text);
      ctx.fillStyle = 'rgba(43,34,50,0.75)'; ctx.fillRect(snap(p.x - w / 2 - 2), snap(p.y - 2), w + 4, 9);
      S.pixelText(ctx, p.text, snap(p.x - w / 2), snap(p.y), p.color || '#f2c94c');
    } else { ctx.fillStyle = p.color; ctx.fillRect(snap(p.x), snap(p.y), p.size || 1, p.size || 1); }
    ctx.globalAlpha = 1;
  }

  // lighting (screen space)
  ctx.setTransform(R, 0, 0, R, 0, 0);
  drawLighting(ctx, s, t, view, fl, screens);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}

function drawShadow(g, x, y, rx = 5) {
  g.fillStyle = S.SHADOW; g.beginPath(); g.ellipse(x + 0.5, y + 0.5, rx, 2, 0, 0, Math.PI * 2); g.fill();
}

function drawStanding(g, w, x, y, t, view) {
  const sh = sheetFor(w);
  let row = { down: 0, up: 1, side: 2 }[w.dir] ?? 0;
  if (w.carry === 'box' || w.carry === 'case' || w.carry === 'cup' || w.carry === 'tray') row += 3;
  let col = 4;
  if (w.mode === 'walk' && w.path.length) col = Math.floor(w.dist / 5) % 4;
  if (w.mode === 'fix') { row = 2; col = Math.floor(t * 4) % 2 ? 0 : 4; }
  if (w.mode === 'party') { row = 7; col = Math.floor(t * 3 + w.id) % 2; }
  if (w.mode === 'meeting' && Math.floor(t * 0.7 + w.id) % 5 === 0) col = 1;
  drawShadow(g, x, y);
  const flip = w.dir === 'side' && w.flip && w.mode !== 'party';
  if (flip) { g.save(); g.translate(x * 2, 0); g.scale(-1, 1); }
  g.drawImage(sh, col * S.FW, row * S.FH, S.FW, S.FH, x - 7, y - 19, S.FW, S.FH);
  if (flip) g.restore();
  marker(g, w, x, y - 20, t, view);
}

function drawSeated(g, w, x, y, t, view, training = false, canteen = false) {
  const sh = sheetFor(w);
  const eating = canteen || w.eatDesk > 0;
  if (eating) S.plate(g, x - 4, y - 15, t, w.id);
  let col;
  if (eating) col = Math.floor(t * 1.6 + w.id) % 2;
  else if (training) col = Math.floor(t * 0.6 + w.id) % 6 === 0 ? 0 : 4;
  else if (w.slack > 0 || w.flash > 0) col = w.flash > 0 ? 0 : 2 + (Math.floor(t * 0.8 + w.id) % 2);
  else if (w.energy < 15) col = 4;
  else col = Math.floor(t * 5 + w.typePhase) % 2;
  g.drawImage(sh, col * S.FW, 6 * S.FH, S.FW, S.FH, x - 7, y - 18, S.FW, S.FH);
  g.drawImage(S.chairBack(canteen ? '#c8443a' : training ? '#4f6a8a' : w.head ? '#5a3f4a' : '#3e3747'), x - 6, y - 4);
  marker(g, w, x, y - 18, t, view);
}

function marker(g, w, x, top, t, view) {
  if (w.stress > 80 && !w.ceo && Math.floor(t * 2 + w.id) % 3 !== 0) { // sweat drop
    g.fillStyle = '#7fc4ee'; g.fillRect(Math.round(x) + 5, Math.round(top) + 4, 1, 2); g.fillRect(Math.round(x) + 4, Math.round(top) + 5, 3, 2);
  }
  if (w.suspect && !w.bubble) {
    const bob = Math.round(Math.sin(t * 4) * 1);
    g.drawImage(S.bubble('?'), Math.round(x) - 5, Math.round(top) - 11 + bob);
  } else if (w.bubble) {
    const bob = Math.round(Math.sin(t * 5) * 1);
    g.drawImage(S.bubble(w.bubble.icon), Math.round(x) - 5, Math.round(top) - 11 + bob);
  } else if (w.promoReady && !w.fired) {
    const mx = Math.round(x), my = Math.round(top) - 7 - (Math.floor(t * 3) % 2);
    g.fillStyle = '#2b2232'; g.fillRect(mx - 3, my - 1, 7, 6);
    g.fillStyle = '#f2c94c'; g.fillRect(mx, my, 1, 4); g.fillRect(mx - 1, my + 1, 3, 1); g.fillRect(mx - 2, my + 2, 5, 1);
    if (view.selected === w.id) { g.fillStyle = '#e8603c'; g.fillRect(mx - 3, my + 6, 7, 1); }
  } else if (view.selected === w.id || view.hover === w.id) {
    const b = Math.floor(t * 4) % 2;
    g.fillStyle = view.selected === w.id ? '#e8603c' : 'rgba(43,34,50,0.6)';
    const mx = Math.round(x), my = Math.round(top) - 5 - b;
    g.fillRect(mx - 2, my, 5, 1); g.fillRect(mx - 1, my + 1, 3, 1); g.fillRect(mx, my + 2, 1, 1);
  } else if (w.ceo) {
    const mx = Math.round(x), my = Math.round(top) - 3;
    g.fillStyle = '#f2c94c'; g.fillRect(mx - 1, my, 3, 1); g.fillRect(mx - 2, my - 1, 1, 1); g.fillRect(mx, my - 1, 1, 1); g.fillRect(mx + 2, my - 1, 1, 1);
  }
}

const screens = []; // lit monitors this frame, for the light map

export function invalidateBackground() { bg = null; }
export { PARTY_AT };
