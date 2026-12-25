// Throwaway preview of the redesigned floor. Static picture, no game logic.
// Reuses the game's own sprites; new props are drawn here in the same style.
import * as S from './sprites.js';
import { PALETTE, HAIR_STYLES, DEPTS } from './data.js';

const T = 16, COLS = 36, ROWS = 18, W = COLS * T, H = ROWS * T;
const SCALE = Number(new URLSearchParams(location.search).get('s') || 3);
const cv = document.getElementById('c');
cv.width = W * SCALE; cv.height = H * SCALE;
const g = cv.getContext('2d');
g.imageSmoothingEnabled = false;
g.setTransform(SCALE, 0, 0, SCALE, 0, 0);
const t = 1.3;

let seed = 7;
const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
const pick = (a) => a[Math.floor(rnd() * a.length)];
const hash = (x, y) => { let h = x * 374761393 + y * 668265263; h = (h ^ (h >> 13)) * 1274126177; return ((h ^ (h >> 16)) >>> 0) / 4294967295; };
const P = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
const inR = (x, y, x0, y0, x1, y1) => x >= x0 && x <= x1 && y >= y0 && y <= y1;

// ------------------------------------------------------------------ floors
const FL = {
  carpet: ['#c4b8a8', '#bfb3a2', '#b4a895', '#cdc2b3'],
  cave: ['#5d566b', '#58516a', '#4c4660', '#67607a'],
  sales: ['#a9b3c6', '#a3adc0', '#96a0b4', '#b3bccd'],
  studio: ['#d8c3bd', '#d2bdb7', '#c6b0aa', '#e0cdc8'],
  cozy: ['#c9c09a', '#c3ba93', '#b6ad86', '#d1c8a4'],
  fin: ['#c9ccd4', '#c3c6ce', '#b7bac4', '#d1d4db'],
  wood: ['#b98a5a', '#ad7f51', '#9c7048', '#c69868'],
  marble: ['#e4ddd1', '#ddd6ca', '#cfc7b9', '#ece6dc'],
  tile: ['#e6ded1', '#d9cfbf', '#cfc4b3', '#efe8dd'],
  concrete: ['#a7a29c', '#a19c96', '#938e88', '#b0aba5'],
  meet: ['#9ea6b6', '#99a1b1', '#8d95a6', '#a8b0bf'],
  grass: ['#7fae5c', '#78a756', '#6a9a4b', '#8cbb66'],
};
const lobbyFan = (x, y) => ((x + 0.5 - 14) / 5.2) ** 2 + ((y + 0.5 - 2) / 4.2) ** 2 <= 1;
const garden = (x, y) => ((x + 0.5 - 14) / 4.4) ** 2 + ((y + 0.5 - 10) / 2.6) ** 2 <= 1;
function floorOf(x, y) {
  if (inR(x, y, 1, 2, 7, 5)) return 'wood';
  if (inR(x, y, 19, 2, 26, 5)) return 'meet';
  if (inR(x, y, 28, 2, 34, 5)) return 'concrete';
  if (lobbyFan(x, y) && y <= 6) return 'marble';
  if (garden(x, y)) return 'grass';
  if (inR(x, y, 19, 13, 26, 16)) return 'fin';
  if (inR(x, y, 28, 12, 34, 16) || inR(x, y, 31, 7, 34, 11)) return 'tile';
  if (inR(x, y, 1, 8, 8, 11)) return 'cave';
  if (inR(x, y, 19, 8, 27, 11)) return 'sales';
  if (inR(x, y, 1, 13, 8, 16)) return 'studio';
  if (inR(x, y, 10, 13, 17, 16)) return 'cozy';
  return 'carpet';
}
for (let y = 1; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
  const k = floorOf(x, y), f = FL[k];
  P(x * T, y * T, T, T, (x + y) % 2 ? f[0] : f[1]);
  if (k === 'wood') { g.fillStyle = f[2]; for (let i = 0; i < 4; i++) g.fillRect(x * T, y * T + i * 4 + 3, T, 1); g.fillRect(x * T + ((y * 7) % 16), y * T, 1, T); }
  if (k === 'tile' || k === 'marble') { P(x * T, y * T + 15, T, 1, f[2]); P(x * T + 15, y * T, 1, T, f[2]); }
  if (k === 'concrete') { if (hash(x, y) > 0.6) P(x * T + 3, y * T + 9, 5, 1, f[2]); }
  for (let i = 0; i < (k === 'grass' ? 18 : 10); i++) {
    const px = Math.floor(hash(x * 16 + i, y * 7) * 16), py = Math.floor(hash(y * 16 + i, x * 5 + i) * 16);
    g.fillStyle = hash(x + i, y - i) > 0.5 ? f[2] : f[3];
    g.fillRect(x * T + px, y * T + py, 1, k === 'grass' ? 2 : 1);
  }
}
// soft edges where the lobby marble and the garden lawn meet the carpet
function edgeBlend(test, color) {
  for (let y = 2; y < ROWS - 1; y++) for (let x = 1; x < COLS - 1; x++) {
    if (!test(x, y)) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!test(x + dx, y + dy) && floorOf(x + dx, y + dy) === 'carpet') {
      if (dx === 1) P(x * T + 15, y * T, 1, T, color); if (dx === -1) P(x * T, y * T, 1, T, color);
      if (dy === 1) P(x * T, y * T + 15, T, 1, color); if (dy === -1) P(x * T, y * T, T, 1, color);
    }
  }
}
edgeBlend((x, y) => lobbyFan(x, y) && y <= 6, '#b9ad9a');
edgeBlend(garden, '#5b8a43');

// carpet runner: elevator -> lobby -> hallways, bending round the garden
function runner(cells) {
  for (const [x, y] of cells) { P(x * T, y * T + 3, T, 10, '#8f4f45'); P(x * T, y * T + 4, T, 8, '#a85f50'); P(x * T, y * T + 7, T, 2, '#c4806a'); }
}
const run = [];
for (let y = 5; y <= 7; y++) run.push([13, y], [14, y]);
for (let x = 2; x <= 33; x++) if (!(x >= 13 && x <= 14)) run.push([x, 7]);
for (let x = 2; x <= 9; x++) run.push([x, 12]);
for (let x = 18; x <= 27; x++) run.push([x, 12]);
for (const [x, y] of [[9, 8], [9, 9], [9, 10], [9, 11], [18, 8], [18, 9], [18, 10], [18, 11]]) run.push([x, y]);
// vertical runners drawn sideways
for (const [x, y] of run) {
  const vertical = (x === 9 || x === 18) && y >= 8 && y <= 11 || (x === 13 || x === 14) && y >= 5 && y <= 6;
  if (!vertical) { runner([[x, y]]); continue; }
  P(x * T + 3, y * T, 10, T, '#8f4f45'); P(x * T + 4, y * T, 8, T, '#a85f50'); P(x * T + 7, y * T, 2, T, '#c4806a');
}
// stepping stones through the garden
for (const [x, y] of [[10.4, 10.2], [11.5, 9.5], [12.7, 10.6], [14.2, 11.2], [15.6, 10.4], [16.8, 9.6]]) {
  P(x * T, y * T, 7, 5, '#b8b2a6'); P(x * T, y * T, 7, 1, '#d2cdc2'); P(x * T + 1, y * T + 5, 6, 1, '#7a8a62');
}
// round and oval rugs
function oval(cx, cy, rx, ry, cols) {
  cols.forEach((c, i) => { g.fillStyle = c; g.beginPath(); g.ellipse(cx, cy, rx - i * 3, ry - i * 2, 0, 0, Math.PI * 2); g.fill(); });
}
oval(4.5 * T, 5 * T, 42, 12, ['#4e5f8a', '#6b7dab', '#4e5f8a']);       // CEO
oval(14 * T + 4, 14.6 * T, 40, 20, ['#8e6aa8', '#ad8bc4', '#c8a9da']);  // People
oval(4.5 * T, 15 * T, 36, 13, ['#d06b5a', '#e8a85c', '#f2d27a']);       // Marketing
oval(23 * T, 10.5 * T, 58, 14, ['#3f5f9a', '#5577b5']);                 // Sales arc

// ------------------------------------------------------------------ top wall
P(0, 0, W, T - 4, '#4a3f52'); P(0, T - 5, W, 1, '#5c5065');
P(0, T - 4, W, T + 4, '#ece3d3'); P(0, T - 4, W, 1, '#f5eee2'); P(0, 2 * T - 3, W, 3, '#c9bca6');
function windowAt(tx) {
  const x = tx * T - 4, y = T - 1;
  P(x, y, 24, 14, '#5a4e60'); P(x + 1, y + 1, 22, 12, '#a8cbe0'); P(x + 1, y + 1, 22, 4, '#c6e0ee');
  P(x + 3, y + 2, 2, 9, '#e9f4fa'); P(x + 6, y + 2, 1, 9, '#e9f4fa'); P(x + 11, y, 2, 14, '#5a4e60'); P(x - 1, y + 13, 26, 2, '#d8cdb9');
  g.fillStyle = 'rgba(255,248,230,0.10)'; g.beginPath(); g.moveTo(x - 2, 2 * T); g.lineTo(x + 26, 2 * T); g.lineTo(x + 38, 5 * T); g.lineTo(x + 10, 5 * T); g.fill();
}
[2, 5, 20, 24].forEach(windowAt);
// elevator
{
  const ex = 13 * T, ey = T - 3;
  P(ex - 3, ey - 2, 38, 21, '#7d7886'); P(ex, ey, 32, 19, '#b9bcc6'); P(ex + 1, ey + 1, 14, 17, '#d4d7df'); P(ex + 17, ey + 1, 14, 17, '#d4d7df');
  P(ex + 15, ey, 2, 19, '#8f939e'); P(ex + 12, ey - 6, 8, 4, '#2b2232'); P(ex + 14, ey - 5, 1, 2, '#f2c94c'); P(ex + 17, ey - 5, 1, 2, '#f2c94c');
}
// big company sign beside the elevator
{
  const sx = 15 * T + 6, sy = T - 2;
  P(sx, sy, 36, 16, '#2b2232'); P(sx, sy, 36, 1, '#4a3f52');
  P(sx + 3, sy + 5, 5, 6, '#e8603c'); P(sx + 4, sy + 6, 3, 4, '#f2c94c');
  S.pixelText(g, 'CORNER', sx + 10, sy + 2, '#f2c94c'); S.pixelText(g, 'OFFICE', sx + 10, sy + 9, '#f3ebdd');
}
// whiteboard in the meeting pod, art in the CEO office, tool wall in the workshop
P(21 * T + 4, T, 44, 14, '#8a8592'); P(21 * T + 5, T + 1, 42, 12, '#fbfaf6');
P(21 * T + 8, T + 4, 12, 1, '#e8603c'); P(21 * T + 8, T + 7, 20, 1, '#3f6fa8'); P(21 * T + 32, T + 3, 1, 8, '#3f6fa8'); P(21 * T + 32, T + 10, 10, 1, '#3f6fa8');
P(3.6 * T, T + 1, 20, 13, '#6e5036'); P(3.6 * T + 2, T + 3, 16, 9, '#e8b65c'); P(3.6 * T + 4, T + 7, 6, 5, '#d9746a'); P(3.6 * T + 10, T + 5, 6, 7, '#6a8fc4');
{
  const tx = 28 * T + 4, ty = T;
  P(tx, ty, 104, 15, '#b48a5e'); P(tx, ty, 104, 1, '#caa47a');
  for (let i = 0; i < 26; i++) P(tx + 3 + i * 4, ty + 3, 1, 1, '#7a5a3c');
  for (let i = 0; i < 26; i++) P(tx + 3 + i * 4, ty + 9, 1, 1, '#7a5a3c');
  // hammer, wrench, saw, screwdrivers, tape
  P(tx + 8, ty + 3, 2, 9, '#6e5036'); P(tx + 6, ty + 3, 6, 3, '#8a8592');
  P(tx + 20, ty + 3, 2, 9, '#9aa0aa'); P(tx + 19, ty + 2, 4, 3, '#9aa0aa');
  P(tx + 32, ty + 4, 14, 5, '#c9cdd6'); P(tx + 32, ty + 8, 14, 1, '#8a8592'); P(tx + 44, ty + 3, 4, 7, '#c8443a');
  for (let i = 0; i < 4; i++) { P(tx + 56 + i * 4, ty + 3, 1, 6, '#9aa0aa'); P(tx + 55 + i * 4, ty + 8, 3, 4, ['#e8603c', '#f2c94c', '#3f6fa8', '#4f9a6a'][i]); }
  P(tx + 78, ty + 4, 7, 7, '#f2c94c'); P(tx + 80, ty + 6, 3, 3, '#b48a5e');
  P(tx + 90, ty + 3, 10, 9, '#4a4452'); P(tx + 91, ty + 4, 8, 3, '#e8603c');
}
const shadowGrad = g.createLinearGradient(0, 2 * T, 0, 2 * T + 8);
shadowGrad.addColorStop(0, 'rgba(62,44,92,0.28)'); shadowGrad.addColorStop(1, 'rgba(62,44,92,0)');
g.fillStyle = shadowGrad; g.fillRect(0, 2 * T, W, 8);
// outer walls
P(0, 0, 6, H, '#2b2232'); P(W - 6, 0, 6, H, '#2b2232'); P(0, H - 10, W, 10, '#2b2232');
P(6, T, 5, H - T - 10, '#4a3f52'); P(W - 11, T, 5, H - T - 10, '#4a3f52'); P(6, H - 15, W - 12, 5, '#4a3f52');
P(10, T, 1, H - T - 15, '#5c5065'); P(W - 11, T, 1, H - T - 15, '#5c5065'); P(11, H - 15, W - 22, 1, '#5c5065');
// a window in the west wall of the corner office
P(6, 2.5 * T, 5, 30, '#a8cbe0'); P(6, 2.5 * T, 5, 1, '#5a4e60'); P(6, 2.5 * T + 29, 5, 1, '#5a4e60'); P(7, 2.5 * T + 3, 1, 22, '#e9f4fa');
g.fillStyle = 'rgba(255,248,230,0.10)'; g.beginPath(); g.moveTo(11, 2.5 * T); g.lineTo(11, 2.5 * T + 30); g.lineTo(60, 2.5 * T + 44); g.lineTo(60, 2.5 * T + 10); g.fill();

// ------------------------------------------------------------------ depth-sorted items
const items = [];
const add = (y, fn) => items.push({ y, fn });

// glass walls: '|' vertical, '-' horizontal, '/' '\' diagonal, 'D' door frame
const WALLS = [];
const v = (x, y0, y1) => { for (let y = y0; y <= y1; y++) WALLS.push(['|', x, y]); };
const h = (y, x0, x1, door) => { for (let x = x0; x <= x1; x++) WALLS.push([x === door ? 'D' : '-', x, y]); };
v(8, 2, 4); WALLS.push(['/', 8, 5], ['/', 7, 6]); h(6, 1, 6, 4);                                  // corner office, cut corner
v(18, 2, 4); WALLS.push(['\\', 18, 5], ['\\', 19, 6]); h(6, 20, 25, 22); WALLS.push(['/', 26, 6], ['/', 27, 5]); v(27, 2, 4); // meeting pod
h(12, 19, 26, 22); v(18, 13, 16); v(27, 13, 16); WALLS.push(['/', 18, 12], ['\\', 27, 12]);      // finance glass box
function glassH(x, y) {
  const px = x * T, top = y * T - 8;
  P(px, top, 16, 20, 'rgba(214,232,240,0.5)'); P(px + 3, top + 2, 2, 14, 'rgba(255,255,255,0.35)'); P(px + 7, top + 2, 1, 14, 'rgba(255,255,255,0.35)');
  P(px, top, 16, 2, '#3d3542'); P(px, top + 18, 16, 3, '#3d3542'); P(px, top, 1, 21, '#3d3542');
  P(px, top + 21, 16, 3, 'rgba(62,44,92,0.2)');
}
function glassV(x, y) {
  const px = x * T + 6, top = y * T - 6;
  P(px, top, 4, 18, 'rgba(214,232,240,0.55)'); P(px, top, 1, 18, '#3d3542'); P(px + 3, top, 1, 18, '#3d3542');
  P(px + 4, top + 4, 3, 14, 'rgba(62,44,92,0.18)');
}
function glassD(x, y, dir) { // 45 degree pane as a parallelogram
  const x0 = x * T + (dir === '/' ? 16 : 0), x1 = x * T + (dir === '/' ? 0 : 16), y0 = y * T - 8, y1 = y * T + 8;
  g.fillStyle = 'rgba(214,232,240,0.5)';
  g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.lineTo(x1, y1 + 18); g.lineTo(x0, y0 + 18); g.closePath(); g.fill();
  g.strokeStyle = '#3d3542'; g.lineWidth = 2;
  g.beginPath(); g.moveTo(x0, y0 + 1); g.lineTo(x1, y1 + 1); g.stroke();
  g.lineWidth = 3; g.beginPath(); g.moveTo(x0, y0 + 19); g.lineTo(x1, y1 + 19); g.stroke();
  g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 1;
  g.beginPath(); g.moveTo(x0 + (x1 - x0) * 0.3, y0 + 6 + (y1 - y0) * 0.3); g.lineTo(x0 + (x1 - x0) * 0.3, y0 + 14 + (y1 - y0) * 0.3); g.stroke();
}
for (const [k, x, y] of WALLS) {
  add(y * T + 13, () => {
    if (k === '-') glassH(x, y);
    else if (k === '|') glassV(x, y);
    else if (k === 'D') { P(x * T, y * T - 8, 2, 22, '#3d3542'); P(x * T + 14, y * T - 8, 2, 22, '#3d3542'); P(x * T, y * T - 8, 16, 2, '#3d3542'); }
    else glassD(x, y, k);
  });
}
// half-wall between the workshop and the kitchen
add(6 * T + 13, () => {
  for (let x = 28; x <= 34; x++) { if (x === 29) continue; P(x * T, 6 * T + 2, 16, 10, '#9a8f86'); P(x * T, 6 * T + 2, 16, 2, '#b8ada3'); P(x * T, 6 * T + 11, 16, 2, '#6e655e'); }
});

// ---- new props in the game's style
function tree(x, y) { // canopy ~3 tiles
  g.fillStyle = S.SHADOW; g.beginPath(); g.ellipse(x + 24, y + 30, 20, 6, 0, 0, Math.PI * 2); g.fill();
  P(x + 21, y + 14, 6, 16, '#6e5036'); P(x + 21, y + 14, 2, 16, '#86623f'); P(x + 17, y + 27, 14, 3, '#5e3c27');
  const blobs = [[4, 2, 18, 14], [16, -6, 18, 16], [28, 2, 16, 14], [10, 8, 28, 12], [8, -2, 14, 10], [26, -4, 14, 10], [18, 4, 14, 10]];
  blobs.forEach(([bx, by, w, hh], i) => { g.fillStyle = ['#3f6b35', '#4f7d40', '#5f8f4a'][i % 3]; g.beginPath(); g.ellipse(x + bx + w / 2, y + by + hh / 2, w / 2, hh / 2, 0, 0, Math.PI * 2); g.fill(); });
  for (let i = 0; i < 14; i++) P(x + 8 + Math.floor(hash(i, 3) * 32), y - 4 + Math.floor(hash(3, i) * 20), 2, 2, '#8cbf6a');
  P(x + 14, y + 2, 2, 2, '#e8603c'); P(x + 32, y + 8, 2, 2, '#e8603c'); P(x + 24, y - 2, 2, 2, '#e8603c');
}
function bench(x, y, w) {
  g.fillStyle = S.SHADOW; g.fillRect(x + 1, y + 13, w * T - 2, 3);
  P(x + 1, y + 5, w * T - 2, 3, '#9c7048'); P(x + 1, y + 8, w * T - 2, 3, '#b98a5a'); P(x + 1, y + 8, w * T - 2, 1, '#d3a676');
  P(x + 3, y + 11, 2, 3, '#4a4452'); P(x + w * T - 5, y + 11, 2, 3, '#4a4452');
}
function beanbag(x, y, c) {
  g.fillStyle = S.SHADOW; g.beginPath(); g.ellipse(x + 8, y + 14, 7, 2.5, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = S.shade(c, 0.8); g.beginPath(); g.ellipse(x + 8, y + 10, 7, 5, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = c; g.beginPath(); g.ellipse(x + 8, y + 8, 6, 4, 0, 0, Math.PI * 2); g.fill();
  P(x + 5, y + 6, 3, 1, S.shade(c, 1.3));
}
function hangingSign(cx, y, text, bg, fg, glow) { // hangs from the ceiling on two wires
  const w = S.textWidth(text) + 8, x = Math.round(cx - w / 2);
  P(x + 3, y - 14, 1, 14, '#3d3542'); P(x + w - 4, y - 14, 1, 14, '#3d3542');
  if (glow) { g.fillStyle = glow; g.fillRect(x - 2, y - 2, w + 4, 13); }
  P(x, y, w, 9, bg); P(x, y, w, 1, S.shade(bg, 1.3)); P(x, y + 8, w, 1, S.shade(bg, 0.7));
  if (glow) S.pixelText(g, text, x + 4, y + 3, glow.replace(/[\d.]+\)$/, '0.9)'));
  S.pixelText(g, text, x + 4, y + 2, fg);
}
function gong(x, y) {
  g.fillStyle = S.SHADOW; g.fillRect(x + 2, y + 14, 12, 3);
  P(x + 2, y - 6, 2, 20, '#6e5036'); P(x + 12, y - 6, 2, 20, '#6e5036'); P(x + 1, y - 7, 14, 2, '#86623f');
  g.fillStyle = '#c99a2c'; g.beginPath(); g.arc(x + 8, y + 3, 5, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#f2c94c'; g.beginPath(); g.arc(x + 8, y + 3, 3, 0, Math.PI * 2); g.fill(); P(x + 7, y + 1, 2, 1, '#fff2b0');
}
function leaderboard(x, y) { // big screen hung on the meeting pod's glass
  P(x - 1, y - 1, 66, 20, '#2b2232'); P(x, y, 64, 18, '#18141f');
  S.pixelText(g, 'TOP SELLERS', x + 3, y + 2, '#f2c94c');
  [26, 20, 15, 9].forEach((bw, i) => { P(x + 3, y + 9 + i * 2, bw, 1, ['#5fd38c', '#6a9fd8', '#e8603c', '#9b6fc4'][i]); });
  P(x + 40, y + 9, 20, 7, '#2b2440'); P(x + 41, y + 14, 3, 1, '#5fd38c'); P(x + 45, y + 12, 3, 3, '#5fd38c'); P(x + 49, y + 10, 3, 5, '#5fd38c'); P(x + 53, y + 11, 3, 4, '#5fd38c');
}
function moodboard(x, y) {
  g.fillStyle = S.SHADOW; g.fillRect(x + 2, y + 14, 26, 3);
  P(x + 4, y + 6, 2, 9, '#6e5036'); P(x + 24, y + 6, 2, 9, '#6e5036');
  P(x, y - 10, 30, 18, '#c8a27a'); P(x + 1, y - 9, 28, 16, '#e9dcc6');
  P(x + 3, y - 7, 8, 6, '#e8603c'); P(x + 12, y - 8, 7, 9, '#6a9fd8'); P(x + 20, y - 6, 7, 5, '#f2c94c'); P(x + 4, y - 0, 10, 5, '#9b6fc4'); P(x + 16, y + 1, 10, 4, '#5fa37a');
  P(x + 6, y - 8, 1, 1, '#c8443a'); P(x + 15, y - 9, 1, 1, '#c8443a'); P(x + 23, y - 7, 1, 1, '#c8443a');
}
function roundTable(x, y, w, hh) {
  g.fillStyle = S.SHADOW; g.beginPath(); g.ellipse(x + w * 8, y + hh * 16 - 2, w * 8 - 2, 4, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#a8865d'; g.beginPath(); g.ellipse(x + w * 8, y + hh * 8 + 2, w * 8 - 2, hh * 8 - 3, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#c8a77e'; g.beginPath(); g.ellipse(x + w * 8, y + hh * 8, w * 8 - 2, hh * 8 - 4, 0, 0, Math.PI * 2); g.fill();
  P(x + 14, y + 10, 6, 5, '#f4f1ea'); P(x + 28, y + 14, 4, 3, '#3a3340'); P(x + 22, y + 8, 3, 3, '#e8603c');
}
function reception(x, y) { // curved front desk, 5 tiles
  g.fillStyle = S.SHADOW; g.fillRect(x + 2, y + 15, 76, 3);
  for (let i = 0; i < 80; i++) {
    const dip = Math.round(4 * Math.sin((i / 79) * Math.PI));
    P(x + i, y + 2 + dip, 1, 4, '#e9e4da'); P(x + i, y + 6 + dip, 1, 9 - dip, '#7a4f33'); P(x + i, y + 6 + dip, 1, 1, '#5e3c27');
  }
  P(x + 34, y + 5, 12, 4, '#2b2232'); P(x + 35, y + 6, 10, 2, '#6a8fc4');       // monitor
  P(x + 58, y + 3, 4, 2, '#d9b44a'); P(x + 59, y + 2, 2, 1, '#f2d98a');          // bell
  P(x + 14, y + 3, 5, 3, '#f4f1ea');
  S.pixelText(g, 'WELCOME', x + 26, y + 11, '#f2c94c');
}
function staircase(x, y) { // spiral stairs going up, taped off
  g.fillStyle = S.SHADOW; g.beginPath(); g.ellipse(x + 16, y + 28, 15, 5, 0, 0, Math.PI * 2); g.fill();
  P(x + 15, y - 14, 3, 40, '#4a4452'); P(x + 15, y - 14, 1, 40, '#6b6474');
  for (let i = 0; i < 12; i++) { // wedge steps climbing round the pole
    const a = Math.PI * 0.5 + i * 0.55, cy = y + 22 - i * 3;
    const ex = x + 16 + Math.cos(a) * 13, ey = cy + Math.sin(a) * 5;
    g.fillStyle = i % 2 ? '#9a8f86' : '#b8ada3';
    g.beginPath(); g.moveTo(x + 16, cy); g.lineTo(ex, ey); g.lineTo(x + 16 + Math.cos(a + 0.55) * 13, cy + Math.sin(a + 0.55) * 5); g.closePath(); g.fill();
    P(Math.round(ex), Math.round(ey) - 6, 1, 6, '#3d3542');
  }
  P(x + 13, y - 16, 7, 3, '#3d3542');
  for (let i = 0; i < 32; i += 4) { P(x + i, y + 20, 2, 2, '#f2c94c'); P(x + i + 2, y + 20, 2, 2, '#2b2232'); }
  P(x + 9, y + 23, 15, 7, '#f6f1e6'); S.pixelText(g, '2F', x + 13, y + 24, '#c8443a');
}
function booth(x, y) { // phone booth
  g.fillStyle = S.SHADOW; g.fillRect(x + 1, y + 14, 15, 3);
  P(x + 1, y - 12, 14, 26, '#3a5a6a'); P(x + 1, y - 12, 14, 2, '#4f7484');
  P(x + 3, y - 8, 10, 18, 'rgba(190,225,240,0.75)'); P(x + 4, y - 7, 2, 14, 'rgba(255,255,255,0.5)');
  P(x + 6, y - 4, 4, 6, '#e8603c'); P(x + 6, y - 6, 4, 2, '#f3d2b3');
  P(x + 4, y - 11, 8, 2, '#f2c94c');
}
function pingpong(x, y) {
  g.fillStyle = S.SHADOW; g.fillRect(x + 2, y + 14, 44, 3);
  P(x + 1, y + 2, 46, 10, '#2f7a5a'); P(x + 1, y + 2, 46, 1, '#4f9a7a'); P(x + 23, y + 2, 2, 10, '#f4f1ea'); P(x + 1, y + 7, 46, 1, '#d8e8dc');
  P(x + 2, y + 12, 2, 3, '#3a3340'); P(x + 44, y + 12, 2, 3, '#3a3340'); P(x + 22, y, 4, 2, '#3a3340');
  P(x + 9, y + 4, 4, 4, '#c8443a'); P(x + 35, y + 5, 4, 4, '#3a3340'); P(x + 30, y + 3, 2, 2, '#ffffff');
}
function stool(x, y) { P(x + 5, y + 8, 6, 2, '#c8443a'); P(x + 7, y + 10, 2, 4, '#4a4452'); P(x + 5, y + 13, 6, 1, '#4a4452'); }
function dog(x, y) { // a sitting corgi-ish office dog
  g.fillStyle = S.SHADOW; g.beginPath(); g.ellipse(x + 8, y + 13, 6, 2, 0, 0, Math.PI * 2); g.fill();
  P(x + 4, y + 6, 9, 6, '#d9873a'); P(x + 5, y + 9, 6, 3, '#f4e6d2'); P(x + 11, y + 3, 5, 5, '#d9873a'); P(x + 12, y + 6, 4, 2, '#f4e6d2');
  P(x + 11, y + 1, 2, 2, '#b8682a'); P(x + 14, y + 1, 2, 2, '#b8682a'); P(x + 13, y + 4, 1, 1, '#2b2232'); P(x + 15, y + 6, 1, 1, '#2b2232');
  P(x + 3, y + 7, 2, 1, '#b8682a'); P(x + 5, y + 12, 2, 1, '#b8682a'); P(x + 10, y + 12, 2, 1, '#b8682a'); P(x + 11, y + 8, 3, 1, '#c8443a');
}
function ticker(x, y, w) { // stock ticker strip on the finance glass
  P(x, y, w, 7, '#141018'); P(x, y, w, 1, '#3d3542');
  S.pixelText(g, 'FIN +2.4 ACME -0.8 CO +5.1', x + 2, y + 1, '#5fd38c');
}

// ---- desks with people at them
const looks = () => ({ skin: pick(PALETTE.SKIN), hair: pick(PALETTE.HAIR), style: pick(HAIR_STYLES), shirt: pick(PALETTE.SHIRT), pants: pick(PALETTE.PANTS), glasses: rnd() < 0.2 });
const sheets = new Map();
const sheet = (l) => { const k = JSON.stringify(l); if (!sheets.has(k)) sheets.set(k, S.characterSheet(l, 'cup')); return sheets.get(k); };
function seated(tx, ty, look, col = 0, head = false) {
  const x = tx * T + 8, y = ty * T + 11, sh = sheet(look);
  add(y + 1, () => { g.drawImage(sh, col * S.FW, 6 * S.FH, S.FW, S.FH, x - 7, y - 18, S.FW, S.FH); g.drawImage(S.chairBack(head ? '#5a3f4a' : '#3e3747'), x - 6, y - 4); });
}
function standing(px, py, look, row = 0, col = 4, flip = false) {
  const sh = sheet(look);
  add(py, () => {
    g.fillStyle = S.SHADOW; g.beginPath(); g.ellipse(px, py, 5, 2, 0, 0, Math.PI * 2); g.fill();
    if (flip) { g.save(); g.translate(px * 2, 0); g.scale(-1, 1); }
    g.drawImage(sh, col * S.FW, row * S.FH, S.FW, S.FH, px - 7, py - 19, S.FW, S.FH);
    if (flip) g.restore();
  });
}
function deskAt(tx, ty, dept, i, opts = {}) {
  const x = tx * T, y = ty * T, hh = hash(tx, ty);
  add(y + 14, () => {
    S.desk(g, x, y, { mug: hh > 0.5 ? ['#e8603c', '#6a9fd8', '#f4f1ea', '#5fa37a'][Math.floor(hh * 8) % 4] : null, papers: hh < 0.35, plant: hh > 0.85 && i !== 0 });
    S.drawScreen(g, x + 4, y + 2, opts.screen || DEPTS[dept].screen, t + i, (tx * 3 + ty) % 7);
    if (opts.glow) { g.fillStyle = 'rgba(120,200,255,0.18)'; g.fillRect(x + 1, y, 14, 12); }
    if (i === 0) P(x + 1, y + 13, 3, 2, DEPTS[dept].color);
  });
  if (opts.empty) add(y + 22, () => g.drawImage(S.chairEmpty(i === 0 ? '#5a3f4a' : '#3e3747'), tx * T + 2, (ty + 1) * T - 1));
  else seated(tx, ty + 1, opts.look || looks(), (i + tx) % 3 === 0 ? 2 : 0, i === 0);
}
const PRIYA = DEPTS.ENG.head.look, MARCUS = DEPTS.SALES.head.look;
const team = (dept, slots, headLook) => slots.forEach(([x, y], i) => deskAt(x, y, dept, i, { look: i === 0 && headLook ? headLook : undefined, glow: dept === 'ENG' }));
team('ENG', [[2, 8], [4, 8], [6, 8], [3, 10], [5, 10], [7, 10]], PRIYA);                          // staggered dev cave
team('SALES', [[20, 10], [21, 8], [23, 8], [25, 8], [26, 10], [23, 10]], MARCUS);              // arc round the leaderboard
team('MKT', [[2, 13], [4, 14], [6, 13], [2, 15]], DEPTS.MKT.head.look);
team('HR', [[11, 13], [13, 13], [16, 13], [12, 15]], DEPTS.HR.head.look);
team('FIN', [[20, 13], [22, 13], [24, 13], [20, 15], [22, 15], [24, 15]], DEPTS.FIN.head.look);  // neat glass box
team('FAC', [[29, 2], [31, 2], [33, 2]], DEPTS.FAC.head.look);

// ---- furniture
const prop = (y, fn) => add(y, fn);
prop(2 * T - 2 + 16, () => S.bookshelf(g, 1 * T, 2 * T, 2));
prop(3 * T + 14, () => S.ceoDesk(g, 3 * T, 3 * T));
prop(2 * T + 14, () => S.plant(g, 7 * T, 2 * T, true));
prop(4 * T + 14, () => S.armchair(g, 6 * T, 4 * T));
prop(5 * T + 14, () => S.plant(g, 1 * T, 5 * T, false));
prop(4 * T + 14, () => reception(11 * T + 8, 4 * T));
prop(2 * T + 14, () => S.sofa(g, 9 * T, 2 * T, 2, '#5aa6a0'));
prop(2 * T + 14, () => S.plant(g, 11 * T, 2 * T, true));
prop(2 * T + 14, () => S.plant(g, 17 * T, 2 * T, true));
prop(3 * T + 14, () => S.cooler(g, 17 * T, 3 * T));
prop(4 * T + 14, () => roundTable(21 * T, 3 * T, 4, 2));
prop(2 * T + 14, () => S.plant(g, 26 * T, 2 * T, false));
prop(4 * T + 14, () => S.printer(g, 34 * T, 4 * T, false, t));
prop(4 * T + 14, () => S.counter(g, 29 * T, 4 * T, 2));
prop(4 * T + 14, () => S.plant(g, 32 * T, 4 * T, false));
// ENG dev cave
prop(11 * T + 14, () => beanbag(1 * T, 11 * T, '#e8603c'));
prop(9 * T + 14, () => beanbag(8 * T, 9 * T, '#6a9fd8'));
prop(8 * T + 14, () => S.plant(g, 8 * T, 8 * T, false));
prop(11 * T + 14, () => S.printer(g, 8 * T, 11 * T, false, t));
// garden
prop(8 * T + 30, () => tree(12 * T, 7 * T + 4));
prop(10 * T + 14, () => bench(10 * T + 4, 10 * T, 2));
prop(10 * T + 14, () => bench(16 * T - 4, 10 * T, 2));
prop(9 * T + 14, () => S.plant(g, 16 * T + 4, 8 * T + 4, false));
prop(11 * T + 14, () => dog(14 * T + 4, 11 * T));
// sales
prop(9 * T + 14, () => gong(27 * T, 9 * T));
prop(11 * T + 14, () => S.plant(g, 19 * T, 11 * T, false));
prop(8 * T + 14, () => S.printer(g, 19 * T, 8 * T, false, t));
// marketing studio
prop(13 * T + 14, () => moodboard(6 * T + 4, 15 * T));
prop(13 * T + 14, () => S.plant(g, 8 * T, 13 * T, true));
prop(16 * T + 14, () => beanbag(4 * T, 16 * T, '#f2c94c'));
// people (HR) cozy corner
prop(14 * T + 14, () => S.sofa(g, 14 * T, 14 * T + 6, 2, '#9b6fc4'));
prop(13 * T + 14, () => S.plant(g, 10 * T, 13 * T, true));
prop(16 * T + 14, () => S.plant(g, 17 * T, 16 * T, true));
prop(16 * T + 14, () => S.plant(g, 15 * T, 16 * T, false));
prop(15 * T + 14, () => booth(9 * T, 15 * T));
prop(16 * T + 14, () => booth(9 * T, 16 * T));
// finance
prop(16 * T + 14, () => S.plant(g, 26 * T, 16 * T, false));
prop(13 * T + 14, () => S.printer(g, 26 * T, 13 * T, false, t));
// staircase + kitchen
prop(9 * T + 28, () => staircase(28 * T + 4, 8 * T));
prop(7 * T + 14, () => S.coffeeMachine(g, 31 * T, 7 * T + 4, false, t, true));
prop(7 * T + 14, () => S.vending(g, 32 * T, 7 * T + 4));
prop(7 * T + 14, () => S.fridge(g, 33 * T, 7 * T + 4));
prop(7 * T + 14, () => S.counter(g, 33 * T - 16, 9 * T, 0));
prop(10 * T + 14, () => S.counter(g, 32 * T, 10 * T, 2));
prop(11 * T + 14, () => { stool(32 * T, 11 * T); stool(33 * T, 11 * T); });
prop(13 * T + 14, () => pingpong(28 * T + 8, 13 * T));
prop(15 * T + 14, () => S.breakTable(g, 30 * T, 15 * T, 2));
prop(15 * T + 14, () => S.breakTable(g, 33 * T - 8, 15 * T, 1.5));
prop(16 * T + 14, () => S.sofa(g, 28 * T, 16 * T, 2, '#e8603c'));
prop(12 * T + 14, () => S.plant(g, 34 * T, 12 * T, true));

// signs that belong to each place
add(8 * T - 2, () => hangingSign(4.5 * T, 7 * T - 4, '{CODE}', '#1d1a2a', '#7fe0e6', 'rgba(127,224,230,0.25)'));
add(6 * T + 15, () => leaderboard(20 * T + 8, 6 * T - 10));
add(13 * T - 2, () => hangingSign(4.5 * T, 12 * T - 6, 'STUDIO', '#2b1d2a', '#ff8fb1', 'rgba(255,143,177,0.25)'));
add(13 * T - 2, () => hangingSign(14 * T, 12 * T - 6, 'PEOPLE', '#8a6a4a', '#fbf0d8'));
add(12 * T + 14, () => ticker(19 * T + 2, 12 * T - 5, 7 * T + 12));
add(12 * T + 14, () => hangingSign(31.5 * T, 11 * T + 8, 'KITCHEN', '#c8443a', '#fbf0d8'));
add(0, () => { P(31 * T - 6, T + 5, 44, 9, '#5a4e3a'); S.pixelText(g, 'WORKSHOP', 31 * T - 2, T + 7, '#f2c94c'); });
add(2 * T, () => hangingSign(4.5 * T, 2 * T + 3, 'CEO', '#2b2232', '#f2c94c'));
add(2 * T, () => hangingSign(23 * T, 2 * T + 2, 'MEETING', '#2b2232', '#9fd0ff'));

// a few people out and about
const CEO = { skin: '#f3d2b3', hair: '#2a2230', style: 'slick', shirt: '#2a2230', pants: '#2a2230', tie: '#c8443a' };
standing(14 * T + 8, 6 * T + 10, CEO, 0, 4);
standing(15 * T + 2, 13 * T + 10, looks(), 2, 1);
standing(30 * T + 8, 14 * T + 12, looks(), 7, 0);
standing(32 * T + 4, 14 * T + 12, looks(), 7, 1);
standing(31 * T + 8, 8 * T + 12, looks(), 4, 4);
standing(11 * T + 8, 8 * T + 10, looks(), 2, 2, true);
standing(13 * T + 8, 3 * T + 12, looks(), 0, 4);

items.sort((a, b) => a.y - b.y);
for (const it of items) it.fn();
window.__done = true;
