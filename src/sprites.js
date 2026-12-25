// Every graphic in the game is painted here, pixel by pixel, at runtime.
import { TILE } from './config.js';

export const FW = 14, FH = 20; // character frame size
export const OUTLINE = '#2b2232';
export const SHADOW = 'rgba(62,44,92,0.24)';

export function canvas(w, h) {
  const c = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h });
  return c;
}

export function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  if (f < 1) { r *= f; g *= f; b *= f * 1.04; } else { r += (255 - r) * (f - 1); g += (255 - g) * (f - 1); b += (255 - b) * (f - 1); }
  const c = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return `#${c(r)}${c(g)}${c(b)}`;
}

function painter(g, ox, oy) {
  return (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(ox + x, oy + y, w, h); };
}

// ---------------------------------------------------------------- characters
// Sheet rows: 0 down, 1 up, 2 side, 3 carry-down, 4 carry-up, 5 carry-side, 6 sit, 7 cheer.
// Columns 0-3 walk cycle, 4 stand. Sit row: 0-1 typing, 2-3 slacking, 4 idle.
export function characterSheet(look, carryKind = 'box') {
  const c = canvas(FW * 5, FH * 8);
  const g = c.getContext('2d');
  const L = {
    skin: look.skin, skinD: shade(look.skin, 0.84), hair: look.hair, hairD: shade(look.hair, 0.75), hairL: shade(look.hair, 1.25),
    shirt: look.shirt, shirtD: shade(look.shirt, 0.78), shirtL: shade(look.shirt, 1.15),
    pants: look.pants, pantsD: shade(look.pants, 0.75), shoes: '#2b2530', tie: look.tie, glasses: look.glasses, style: look.style,
  };
  const views = ['down', 'up', 'side'];
  for (let r = 0; r < 6; r++) {
    for (let f = 0; f < 5; f++) {
      const p = painter(g, f * FW, r * FH);
      const walk = f < 4;
      figure(p, L, { view: views[r % 3], phase: walk ? f : -1, carry: r >= 3 ? carryKind : null });
    }
  }
  for (let f = 0; f < 5; f++) sitting(painter(g, f * FW, 6 * FH), L, f);
  for (let f = 0; f < 2; f++) cheer(painter(g, f * FW, 7 * FH), L, f);
  return c;
}

function head(p, L, view, b) {
  const { skin, skinD, hair, hairD, hairL } = L;
  if (view === 'down') {
    p(4, 3 + b, 6, 6, skin); p(5, 2 + b, 4, 1, skin); p(9, 3 + b, 1, 6, skinD);
    p(5, 6 + b, 1, 1, OUTLINE); p(8, 6 + b, 1, 1, OUTLINE);
    p(4, 7 + b, 1, 1, '#e7a48c'); p(9, 7 + b, 1, 1, '#d99580');
    switch (L.style) {
      case 'short': p(4, 2 + b, 6, 2, hair); p(5, 1 + b, 4, 1, hair); p(4, 4 + b, 1, 1, hair); p(9, 4 + b, 1, 1, hairD); p(6, 1 + b, 2, 1, hairL); break;
      case 'bob': p(3, 2 + b, 8, 2, hair); p(4, 1 + b, 6, 1, hair); p(3, 4 + b, 1, 4, hair); p(10, 4 + b, 1, 4, hairD); p(5, 1 + b, 2, 1, hairL); break;
      case 'long': p(4, 1 + b, 6, 1, hair); p(3, 2 + b, 8, 2, hair); p(3, 4 + b, 1, 7, hair); p(10, 4 + b, 1, 7, hairD); p(5, 1 + b, 2, 1, hairL); break;
      case 'bun': p(4, 2 + b, 6, 2, hair); p(5, 1 + b, 4, 1, hair); p(6, -1 + b, 2, 2, hairD); p(4, 4 + b, 1, 1, hair); p(9, 4 + b, 1, 1, hair); break;
      case 'bald': p(4, 4 + b, 1, 2, hair); p(9, 4 + b, 1, 2, hair); p(6, 3 + b, 1, 1, shade(skin, 1.15)); break;
      case 'curly': p(3, 1 + b, 8, 3, hair); p(4, 0 + b, 1, 1, hair); p(6, 0 + b, 2, 1, hair); p(9, 0 + b, 1, 1, hair); p(3, 4 + b, 1, 2, hair); p(10, 4 + b, 1, 2, hairD); p(5, 1 + b, 1, 1, hairL); p(8, 2 + b, 1, 1, hairL); break;
      case 'spiky': p(4, 2 + b, 6, 2, hair); p(4, 1 + b, 1, 1, hair); p(6, 0 + b, 1, 2, hair); p(8, 1 + b, 1, 1, hair); p(9, 0 + b, 1, 2, hairD); break;
      default: p(4, 2 + b, 6, 2, hair); p(4, 1 + b, 5, 1, hair); p(5, 2 + b, 1, 1, hairL); p(9, 3 + b, 1, 1, hairD); break; // slick
    }
    if (L.glasses) { p(4, 6 + b, 3, 1, '#3a3340'); p(7, 6 + b, 3, 1, '#3a3340'); p(5, 6 + b, 1, 1, '#a9cfe0'); p(8, 6 + b, 1, 1, '#a9cfe0'); }
  } else if (view === 'up') {
    p(4, 3 + b, 6, 6, hair); p(5, 2 + b, 4, 1, hair); p(9, 3 + b, 1, 6, hairD); p(5, 3 + b, 2, 1, hairL);
    p(6, 9 + b, 2, 1, skinD);
    if (L.style === 'bald') { p(4, 2 + b, 6, 5, skin); p(5, 2 + b, 4, 1, skin); p(9, 3 + b, 1, 4, skinD); p(6, 3 + b, 1, 1, shade(skin, 1.15)); }
    if (L.style === 'long' || L.style === 'bob') { p(3, 3 + b, 1, L.style === 'long' ? 8 : 5, hair); p(10, 3 + b, 1, L.style === 'long' ? 8 : 5, hairD); if (L.style === 'long') p(4, 9 + b, 6, 2, hair); }
    if (L.style === 'bun') p(6, 1 + b, 2, 2, hairD);
    if (L.style === 'curly') { p(3, 2 + b, 8, 5, hair); p(4, 1 + b, 6, 1, hair); }
    if (L.style === 'spiky') { p(4, 1 + b, 1, 1, hair); p(6, 0 + b, 1, 2, hair); p(9, 0 + b, 1, 2, hair); }
  } else { // side, facing right
    p(4, 3 + b, 6, 6, skin); p(5, 2 + b, 4, 1, skin); p(10, 6 + b, 1, 1, skin);
    p(8, 6 + b, 1, 1, OUTLINE); p(6, 6 + b, 1, 1, skinD);
    switch (L.style) {
      case 'bald': p(4, 4 + b, 2, 2, hair); break;
      case 'long': p(4, 1 + b, 5, 1, hair); p(3, 2 + b, 7, 2, hair); p(3, 4 + b, 3, 7, hair); break;
      case 'bob': p(4, 1 + b, 5, 1, hair); p(3, 2 + b, 7, 2, hair); p(3, 4 + b, 3, 4, hair); break;
      case 'bun': p(4, 2 + b, 6, 1, hair); p(4, 1 + b, 5, 1, hair); p(4, 3 + b, 2, 3, hair); p(2, 2 + b, 2, 2, hairD); break;
      case 'curly': p(3, 1 + b, 7, 3, hair); p(3, 4 + b, 3, 3, hair); p(4, 0 + b, 1, 1, hair); p(7, 0 + b, 1, 1, hair); break;
      case 'spiky': p(4, 2 + b, 6, 1, hair); p(4, 1 + b, 1, 1, hair); p(6, 0 + b, 1, 2, hair); p(8, 0 + b, 1, 2, hair); p(4, 3 + b, 2, 3, hair); break;
      default: p(4, 2 + b, 6, 1, hair); p(4, 1 + b, 5, 1, hair); p(4, 3 + b, 2, 3, hair); p(5, 1 + b, 2, 1, hairL); break;
    }
    if (L.glasses) { p(7, 6 + b, 3, 1, '#3a3340'); p(8, 6 + b, 1, 1, '#a9cfe0'); }
  }
}

function figure(p, L, o) {
  const { view, phase, carry } = o;
  const walking = phase >= 0;
  const b = walking && (phase === 1 || phase === 3) ? -1 : 0;
  if (view === 'side') {
    // legs
    if (walking && (phase === 0 || phase === 2)) {
      const front = phase === 0;
      p(5, 15, 2, 4, front ? L.pantsD : L.pants); p(4, 19, 2, 1, L.shoes);
      p(8, 15, 2, 4, front ? L.pants : L.pantsD); p(9, 19, 2, 1, L.shoes);
      p(6, 15 + b, 3, 1, L.pants);
    } else {
      p(6, 15 + b, 3, 4 - b, L.pants); p(6, 19, 4, 1, L.shoes); p(6, 15 + b, 1, 4, L.pantsD);
    }
    p(5, 9 + b, 5, 6, L.shirt); p(5, 9 + b, 1, 6, L.shirtD); p(5, 14 + b, 5, 1, L.shirtD);
    if (L.tie) p(9, 10 + b, 1, 3, L.tie);
    head(p, L, 'side', b);
    if (carry === 'box') { p(7, 9 + b, 6, 6, '#c69a63'); p(7, 9 + b, 6, 1, '#dcb27c'); p(9, 9 + b, 2, 6, '#e6d3a8'); p(8, 12 + b, 1, 1, L.skin); }
    else {
      const s = walking ? (phase === 0 ? 1 : phase === 2 ? -1 : 0) : 0;
      p(7 + s, 10 + b, 1, 4, L.shirtD); p(7 + s, 14 + b, 1, 1, L.skin);
      if (carry === 'cup') { p(8 + s, 12 + b, 2, 2, '#f4f1ea'); p(8 + s, 12 + b, 2, 1, '#8a5a3a'); }
      if (carry === 'case') { p(6 + s, 14 + b, 4, 3, '#5a3d2b'); p(7 + s, 13 + b, 2, 1, '#3a281c'); }
      if (carry === 'tray') { p(7 + s, 12 + b, 6, 2, '#b8b0a4'); p(8 + s, 11 + b, 2, 1, '#f4f1ea'); p(10 + s, 11 + b, 2, 1, '#e8a04c'); }
    }
    return;
  }
  // down / up: legs
  const lUp = walking && phase === 2 ? 1 : 0, rUp = walking && phase === 0 ? 1 : 0;
  p(4, 15 + b, 6, 1, L.pants);
  p(4, 15, 2, 4 - lUp, L.pants); p(4, 19 - lUp, 2, 1, L.shoes);
  p(8, 15, 2, 4 - rUp, L.pantsD); p(8, 19 - rUp, 2, 1, L.shoes);
  // torso
  p(3, 9 + b, 8, 6, L.shirt); p(10, 9 + b, 1, 6, L.shirtD); p(3, 14 + b, 8, 1, L.shirtD); p(4, 9 + b, 1, 1, L.shirtL);
  if (view === 'down') { p(6, 9 + b, 2, 1, L.skinD); if (L.tie) { p(6, 10 + b, 2, 4, L.tie); p(7, 10 + b, 1, 4, shade(L.tie, 0.8)); } }
  const la = walking ? (phase === 0 ? -1 : phase === 2 ? 1 : 0) : 0;
  if (carry === 'box' && view === 'down') {
    head(p, L, view, b);
    p(2, 10 + b, 10, 6, '#c69a63'); p(2, 10 + b, 10, 1, '#dcb27c'); p(6, 10 + b, 2, 6, '#e6d3a8'); p(2, 15 + b, 10, 1, '#a87d4c');
    p(2, 12 + b, 1, 2, L.skin); p(11, 12 + b, 1, 2, L.skin);
    return;
  }
  p(2, 10 + b + la, 1, 4, L.shirtD); p(2, 14 + b + la, 1, 1, L.skin);
  p(11, 10 + b - la, 1, 4, L.shirtD); p(11, 14 + b - la, 1, 1, L.skin);
  if (view === 'down' && carry === 'cup') { p(11, 13 + b - la, 2, 2, '#f4f1ea'); p(11, 13 + b - la, 2, 1, '#8a5a3a'); }
  if (view === 'down' && carry === 'case') { p(11, 14 + b - la, 3, 3, '#5a3d2b'); }
  if (view === 'down' && carry === 'tray') { p(3, 12 + b, 8, 2, '#b8b0a4'); p(4, 11 + b, 3, 1, '#f4f1ea'); p(7, 11 + b, 2, 1, '#e8a04c'); p(9, 11 + b, 1, 1, '#5fa37a'); }
  if (view === 'up' && carry === 'tray') { p(2, 10 + b, 1, 3, '#b8b0a4'); p(11, 10 + b, 1, 3, '#b8b0a4'); }
  head(p, L, view, b);
  if (view === 'up' && carry === 'box') { p(2, 9 + b, 1, 5, '#c69a63'); p(11, 9 + b, 1, 5, '#c69a63'); p(3, 8 + b, 8, 1, '#dcb27c'); }
}

function sitting(p, L, f) {
  // Seen from behind, at a desk. f: 0-1 typing, 2-3 slacking (leaning back), 4 idle.
  const slack = f === 2 || f === 3;
  const dy = slack ? 1 : 0, dx = slack ? (f === 3 ? 1 : 0) : 0;
  p(3, 10 + dy, 8, 6, L.shirt); p(10, 10 + dy, 1, 6, L.shirtD); p(2, 11 + dy, 1, 3, L.shirtD); p(11, 11 + dy, 1, 3, L.shirtD);
  if (f === 0) { p(2, 9, 1, 2, L.shirtD); p(11, 10, 1, 2, L.shirtD); p(2, 8, 1, 1, L.skin); p(11, 9, 1, 1, L.skin); }
  else if (f === 1) { p(2, 10, 1, 2, L.shirtD); p(11, 9, 1, 2, L.shirtD); p(2, 9, 1, 1, L.skin); p(11, 8, 1, 1, L.skin); }
  else if (slack) { p(11, 9 + dy, 1, 2, L.shirtD); p(11, 8 + dy, 1, 1, L.skin); }
  else { p(2, 10, 1, 1, L.skin); p(11, 10, 1, 1, L.skin); }
  const hp = (x, y, w, h, c) => p(x + dx, y + dy + 1, w, h, c);
  head(hp, L, 'up', 0);
}

function cheer(p, L, f) {
  const b = f ? -1 : 0;
  p(4, 15 + b, 6, 1, L.pants); p(4, 15, 2, 4, L.pants); p(8, 15, 2, 4, L.pantsD); p(4, 19, 2, 1, L.shoes); p(8, 19, 2, 1, L.shoes);
  p(3, 9 + b, 8, 6, L.shirt); p(10, 9 + b, 1, 6, L.shirtD); p(3, 14 + b, 8, 1, L.shirtD);
  if (L.tie) p(6, 10 + b, 2, 4, L.tie);
  if (f) { p(1, 5 + b, 1, 5, L.shirtD); p(12, 5 + b, 1, 5, L.shirtD); p(1, 4 + b, 1, 1, L.skin); p(12, 4 + b, 1, 1, L.skin); }
  else { p(2, 4, 1, 6, L.shirtD); p(11, 4, 1, 6, L.shirtD); p(2, 3, 1, 1, L.skin); p(11, 3, 1, 1, L.skin); }
  head(p, L, 'down', b);
}

const chairCache = {};
export function chairBack(color = '#3e3747') {
  if (chairCache['b' + color]) return chairCache['b' + color];
  const c = canvas(12, 8); chairCache['b' + color] = c; const g = c.getContext('2d'); const p = painter(g, 0, 0);
  p(1, 0, 10, 6, color); p(1, 0, 10, 1, shade(color, 1.35)); p(0, 1, 1, 4, shade(color, 0.8)); p(11, 1, 1, 4, shade(color, 0.8));
  p(2, 6, 8, 1, shade(color, 0.7)); p(5, 7, 2, 1, '#2b2532');
  return c;
}
export function chairEmpty(color = '#3e3747') {
  if (chairCache['e' + color]) return chairCache['e' + color];
  const c = canvas(12, 12); chairCache['e' + color] = c; const g = c.getContext('2d'); const p = painter(g, 0, 0);
  p(2, 1, 8, 5, shade(color, 1.15)); p(2, 1, 8, 1, shade(color, 1.4));
  p(1, 5, 10, 6, color); p(1, 5, 10, 1, shade(color, 1.35)); p(2, 11, 8, 1, shade(color, 0.7));
  return c;
}

// ---------------------------------------------------------------- bubbles
const ICONS = {
  '!': ['..#..', '..#..', '..#..', '.....', '..#..'],
  '$': ['.###.', '#.#..', '.###.', '..#.#', '.###.'],
  heart: ['.#.#.', '#####', '#####', '.###.', '..#..'],
  wrench: ['#..#.', '####.', '.##..', '.##..', '.##..'],
  check: ['....#', '...##', '#.##.', '###..', '.#...'],
  angry: ['#...#', '.#.#.', '.....', '.###.', '#...#'],
  sad: ['.....', '#...#', '.....', '.###.', '#...#'],
  talk: ['.....', '#.#.#', '.....', '.....', '.....'],
  note: ['..##.', '..#.#', '..#..', '###..', '##...'],
  cake: ['..#..', '.###.', '#####', '#.#.#', '#####'],
  zzz: ['####.', '...#.', '..#..', '.#...', '####.'],
  up: ['..#..', '.###.', '#####', '..#..', '..#..'],
  bulb: ['.###.', '#...#', '#...#', '.###.', '.###.'],
  '?': ['.###.', '#...#', '..##.', '.....', '..#..'],
};
const ICON_COLOR = { '?': '#d8452f', '!': '#d8452f', '$': '#3f8f55', heart: '#d84a6a', wrench: '#5b6070', check: '#3f8f55', angry: '#d8452f', sad: '#5b7fb5', talk: '#5b6070', note: '#7a4fc4', cake: '#d97a3c', zzz: '#5b7fb5', up: '#c99a1c', bulb: '#d9a441' };
const bubbleCache = {};
export function bubble(icon) {
  if (bubbleCache[icon]) return bubbleCache[icon];
  const c = canvas(11, 11); const g = c.getContext('2d'); const p = painter(g, 0, 0);
  p(1, 0, 9, 1, OUTLINE); p(0, 1, 1, 7, OUTLINE); p(10, 1, 1, 7, OUTLINE); p(1, 8, 9, 1, OUTLINE);
  p(1, 1, 9, 7, '#fbf7ef'); p(4, 9, 3, 1, OUTLINE); p(5, 10, 1, 1, OUTLINE); p(5, 8, 1, 1, '#fbf7ef');
  const rows = ICONS[icon] || ICONS['!'];
  rows.forEach((r, y) => [...r].forEach((ch, x) => { if (ch === '#') p(3 + x, 2 + y, 1, 1, ICON_COLOR[icon] || OUTLINE); }));
  bubbleCache[icon] = c;
  return c;
}

// ---------------------------------------------------------------- screens (8x6)
export function drawScreen(g, x, y, kind, t, seed) {
  const p = painter(g, x, y);
  const tick = Math.floor(t * 2 + seed);
  switch (kind) {
    case 'off': p(0, 0, 8, 6, '#1f1b27'); p(1, 1, 2, 1, '#2f2a3a'); break;
    case 'flash': p(0, 0, 8, 6, '#ffffff'); break;
    case 'code': {
      p(0, 0, 8, 6, '#24202e');
      const cols = ['#7fb7e6', '#e6a07f', '#a6d38c', '#d9c46a'];
      for (let r = 0; r < 5; r++) { const k = (r + tick) % 7; const len = 2 + ((k * 5 + seed) % 5); p(1 + (k % 2), 1 + r, len, 1, cols[(k + seed) % 4]); }
      break;
    }
    case 'chart': {
      p(0, 0, 8, 6, '#f2eee6'); p(0, 0, 8, 1, '#d9a441');
      for (let i = 0; i < 4; i++) { const h = 1 + ((tick + i * 3 + seed) % 4); p(1 + i * 2, 6 - h, 1, h, i % 2 ? '#5b8fd6' : '#e8603c'); }
      break;
    }
    case 'design': {
      p(0, 0, 8, 6, '#fbe9e4'); p(0, 0, 8, 1, '#d9746a');
      const k = tick % 3; p(1, 2, 3, 3, ['#e8603c', '#6a9fd8', '#f2c94c'][k]); p(5, 2, 2, 1, '#2b2232'); p(5, 4, 2, 1, '#b9a9a4');
      break;
    }
    case 'people': {
      p(0, 0, 8, 6, '#efe9f6'); p(0, 0, 8, 1, '#a27cc9');
      for (let i = 0; i < 3; i++) { p(1 + i * 2 + (i > 0 ? i - 1 : 0), 2, 1, 1, '#c98d63'); p(1 + i * 2 + (i > 0 ? i - 1 : 0), 3, 1, 2, ['#6a9fd8', '#e8603c', '#4f9a6a'][(i + tick) % 3]); }
      break;
    }
    case 'ledger': {
      p(0, 0, 8, 6, '#fbeeee'); p(0, 0, 8, 1, '#c8443a');
      for (let r = 0; r < 4; r++) { p(1, 1 + r, 3, 1, '#9a8a8a'); p(5, 1 + r, 2, 1, (r + tick) % 3 ? '#c8443a' : '#2b2232'); }
      break;
    }
    case 'dash': {
      p(0, 0, 8, 6, '#20262b'); p(1, 1, 2, 2, (tick % 2) ? '#5fd38c' : '#2f6b48'); p(4, 1, 3, 1, '#d98a3c'); p(4, 3, 2, 1, '#7fb7e6'); p(1, 4, 6, 1, '#3a444c'); p(1, 4, 1 + (tick % 6), 1, '#5fd38c');
      break;
    }
    case 'sheet': {
      p(0, 0, 8, 6, '#eef3f0'); p(0, 0, 8, 1, '#4f9a6a');
      p(2, 1, 1, 5, '#c9d6cf'); p(5, 1, 1, 5, '#c9d6cf'); p(0, 3, 8, 1, '#dbe5df');
      const hx = [0, 3, 6][tick % 3], hy = 1 + (Math.floor(tick / 3) % 4);
      p(hx, hy, 2, 1, '#f2c94c');
      break;
    }
    case 'solitaire': {
      p(0, 0, 8, 6, '#2f7a45');
      for (let i = 0; i < 3; i++) { p(i * 3, 0, 2, 3, '#f6f2ea'); p(i * 3, 1, 1, 1, i === 1 ? '#2b2232' : '#d8452f'); }
      p(1, 4, 2, 2, '#f6f2ea'); p(4 + (tick % 2), 4, 2, 2, '#f6f2ea'); p(2, 4, 1, 1, '#d8452f');
      break;
    }
    case 'video': {
      p(0, 0, 8, 6, '#141018'); p(3, 1, 1, 3, '#f6f2ea'); p(4, 2, 1, 1, '#f6f2ea'); p(0, 5, 8, 1, '#3a3340'); p(0, 5, 1 + (tick % 8), 1, '#e0443a');
      break;
    }
    case 'social': {
      p(0, 0, 8, 6, '#eaeef7'); p(0, 0, 8, 1, '#4a6fd1');
      const o = tick % 2; p(1, 2 - o + 1, 1, 1, '#d8a07a'); p(3, 2 - o + 1, 4, 1, '#9aa3b8'); p(1, 4 - o + 1, 1, 1, '#7aa07a'); p(3, 4 - o + 1, 3, 1, '#9aa3b8');
      break;
    }
    case 'lab': {
      p(0, 0, 8, 6, '#13272b');
      const k = tick % 4;
      p(1, 1, 1, 1, '#7fe0e6'); p(3, 2, 1, 1, '#7fe0e6'); p(2, 1, 1, 1, '#3f8f96'); p(5, 3 + (k % 2), 1, 1, '#f2c94c');
      p(1, 4, 6, 1, '#24464b'); p(1, 4, 1 + k + (seed % 3), 1, '#7fe0e6');
      p(6, 1, 1, 2, k > 1 ? '#e8603c' : '#7fe0e6');
      break;
    }
    case 'ticket': {
      p(0, 0, 8, 6, '#f6eef2'); p(0, 0, 8, 1, '#c9678f');
      for (let r = 0; r < 4; r++) {
        const open = (r + tick + seed) % 5 === 0;
        p(1, 1 + r + (r > 1 ? 0 : 0), 1, 1, open ? '#d8452f' : '#4f9a6a'); p(3, 1 + r, 3 + ((r + seed) % 2), 1, '#b9a9b3');
      }
      break;
    }
    default: p(0, 0, 8, 6, '#1f1b27');
  }
}

// ---------------------------------------------------------------- props
export function desk(g, x, y, opts) {
  const p = painter(g, x, y);
  // shadow
  g.fillStyle = SHADOW; g.fillRect(x + 1, y + 15, 16, 3); g.fillRect(x + 15, y + 4, 2, 12);
  p(0, 3, 16, 10, '#d7ab70'); p(0, 3, 16, 1, '#e6c08a'); p(0, 12, 16, 1, '#c29558');
  p(0, 13, 16, 3, '#b0834d'); p(0, 13, 16, 1, '#9b7142'); p(1, 16, 2, 1, '#6e5036'); p(13, 16, 2, 1, '#6e5036');
  // monitor
  p(6, 10, 4, 2, '#4a4452'); p(7, 9, 2, 1, '#4a4452');
  p(3, 1, 10, 9, '#2d2836'); p(3, 1, 10, 1, '#4a4452');
  if (opts.dual) { p(13, 3, 3, 7, '#2d2836'); p(14, 4, 1, 4, '#4a6f8f'); }
  p(5, 11, 6, 2, '#dcd8e0'); p(5, 12, 6, 1, '#b9b4c0');
  if (opts.mug) { p(13, 9, 2, 2, opts.mug); p(13, 9, 2, 1, shade(opts.mug, 1.2)); }
  if (opts.papers) { p(0, 5, 3, 4, '#f4f1ea'); p(1, 6, 2, 1, '#c9c2b8'); }
  if (opts.plant) { p(0, 8, 2, 2, '#b8613f'); p(0, 6, 2, 2, '#5f8a4a'); }
}

export function plant(g, x, y, big) {
  const p = painter(g, x, y);
  g.fillStyle = SHADOW; g.beginPath(); g.ellipse(x + 9, y + 15, 6, 2.5, 0, 0, Math.PI * 2); g.fill();
  p(4, 10, 8, 5, '#b8613f'); p(4, 10, 8, 1, '#cf7a55'); p(5, 14, 6, 1, '#94492f'); p(11, 11, 1, 3, '#9d5235');
  const leaves = big
    ? [[3, -2, 4, 4], [8, -4, 4, 5], [1, 2, 5, 4], [9, 1, 6, 4], [5, 0, 6, 6], [6, -6, 3, 3], [2, 5, 4, 4], [10, 5, 4, 4]]
    : [[4, 1, 4, 4], [8, 0, 4, 5], [2, 4, 5, 4], [9, 4, 5, 4], [5, 3, 6, 6], [6, -1, 3, 3]];
  leaves.forEach(([lx, ly, w, h], i) => p(lx, ly, w, h, i % 3 === 0 ? '#46703a' : i % 3 === 1 ? '#5f8a4a' : '#78a35a'));
  p(6, 1, 1, 1, '#9cc47a'); p(10, 3, 1, 1, '#9cc47a'); p(4, 6, 1, 1, '#9cc47a');
}

export function printer(g, x, y, broken, t) {
  const p = painter(g, x, y);
  g.fillStyle = SHADOW; g.fillRect(x + 2, y + 14, 14, 3);
  p(1, 4, 14, 10, '#d9d6dc'); p(1, 4, 14, 1, '#eeebf0'); p(1, 11, 14, 3, '#b8b3bf'); p(3, 6, 10, 3, '#4a4452');
  p(4, 2, 8, 3, '#f6f3ec'); p(12, 7, 2, 1, broken ? (Math.floor(t * 4) % 2 ? '#e0443a' : '#6a2a24') : '#5fd38c');
  if (broken) { p(4, 8, 8, 1, '#f6f3ec'); p(6, 9, 3, 2, '#f6f3ec'); }
}

export function coffeeMachine(g, x, y, broken, t, espresso) {
  const p = painter(g, x, y);
  p(1, -4, 14, 18, espresso ? '#3a3540' : '#5b5662'); p(1, -4, 14, 1, espresso ? '#5a5462' : '#7b7682');
  p(3, -2, 10, 4, '#2b2532'); p(4, -1, 3, 1, broken ? '#e0443a' : '#5fd38c');
  p(5, 5, 6, 6, '#2b2532'); p(6, 8, 4, 3, '#f4f1ea'); p(6, 8, 4, 1, '#8a5a3a');
  if (espresso) { p(11, -1, 2, 2, '#d9b44a'); }
}

export function vending(g, x, y) {
  const p = painter(g, x, y);
  p(1, -6, 14, 20, '#c8443a'); p(1, -6, 14, 1, '#e0605a');
  p(3, -4, 8, 13, '#2b2532');
  const cols = ['#f2c94c', '#6a9fd8', '#5fd38c', '#e8603c'];
  for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) p(4 + c * 2 + (c > 0 ? c - 1 : 0) - (c > 0 ? c - 1 : 0), -3 + r * 3, 2, 2, cols[(r + c) % 4]);
  p(12, -2, 2, 4, '#d9d6dc'); p(4, 10, 7, 2, '#1d1922');
}

export function fridge(g, x, y) {
  const p = painter(g, x, y);
  p(2, -8, 12, 22, '#e9e6ee'); p(2, -8, 12, 1, '#ffffff'); p(2, 1, 12, 1, '#c9c4d0'); p(12, -5, 1, 4, '#9a95a3'); p(12, 3, 1, 5, '#9a95a3');
  p(4, -5, 3, 2, '#f2c94c'); p(7, -4, 2, 2, '#6a9fd8');
}

export function counter(g, x, y, w) {
  const p = painter(g, x, y);
  p(0, 2, w * 16, 12, '#a9b6bf'); p(0, 2, w * 16, 2, '#c9d4da'); p(0, 10, w * 16, 4, '#7d8a93');
  p(4, 4, 8, 5, '#8c9aa3'); p(7, 1, 2, 4, '#d9d6dc'); // sink
  p(20, 3, 6, 6, '#e9e4da'); p(21, 4, 4, 1, '#c8443a'); // microwave-ish
}

export function cooler(g, x, y) {
  const p = painter(g, x, y);
  g.fillStyle = SHADOW; g.fillRect(x + 3, y + 14, 11, 3);
  p(4, 4, 8, 10, '#e9e6ee'); p(4, 4, 8, 1, '#ffffff'); p(5, -4, 6, 8, '#9ed0ea'); p(6, -3, 2, 5, '#c8e7f5'); p(5, -5, 6, 1, '#7fb5d0');
  p(6, 7, 1, 2, '#3f6fa8'); p(9, 7, 1, 2, '#c8443a');
}

export function sofa(g, x, y, w, color = '#6a7fb0') {
  const p = painter(g, x, y);
  g.fillStyle = SHADOW; g.fillRect(x + 1, y + 14, w * 16, 3);
  p(0, 1, w * 16, 6, shade(color, 0.85)); p(0, 6, w * 16, 7, color); p(0, 6, w * 16, 1, shade(color, 1.25));
  p(0, 2, 3, 11, shade(color, 0.75)); p(w * 16 - 3, 2, 3, 11, shade(color, 0.75)); p(w * 8 - 1, 7, 1, 6, shade(color, 0.8));
}

export function armchair(g, x, y) { sofa(g, x + 2, y, 0.75, '#a2735a'); }

export function arcade(g, x, y, t) {
  const p = painter(g, x, y);
  p(2, -8, 12, 22, '#3a2f5c'); p(2, -8, 12, 2, '#e8603c'); p(4, -5, 8, 7, '#141018');
  p(5, -4, 6, 5, Math.floor(t * 3 + x) % 2 ? '#5fd38c' : '#6a9fd8'); p(4, 4, 8, 3, '#2b2440'); p(5, 5, 1, 1, '#e0443a'); p(8, 5, 1, 1, '#f2c94c');
}

export function servers(g, x, y, w, t, broken) {
  const p = painter(g, x, y);
  g.fillStyle = SHADOW; g.fillRect(x + 2, y + 14, w * 16 - 2, 3);
  for (let i = 0; i < w; i++) {
    const ox = i * 16;
    p(ox + 1, -10, 14, 24, '#2f2a36'); p(ox + 1, -10, 14, 1, '#4a4452'); p(ox + 14, -9, 1, 23, '#221e28');
    for (let r = 0; r < 6; r++) {
      p(ox + 3, -8 + r * 4, 10, 3, '#3b3644');
      const on = (Math.floor(t * 6 + r * 3 + i * 5) % 7) !== 0;
      p(ox + 4, -7 + r * 4, 1, 1, broken && i === 1 ? (Math.floor(t * 4) % 2 ? '#e0443a' : '#6a2a24') : on ? '#5fd38c' : '#2f6b48');
      p(ox + 6, -7 + r * 4, 1, 1, (r + i) % 3 ? '#7fb7e6' : '#f2c94c');
      p(ox + 8, -7 + r * 4, 4, 1, '#26222c');
    }
  }
}

export function lectern(g, x, y) {
  const p = painter(g, x, y);
  g.fillStyle = SHADOW; g.fillRect(x + 4, y + 14, 10, 2);
  p(5, 4, 7, 10, '#7a5236'); p(4, 2, 9, 3, '#9a6c48'); p(4, 2, 9, 1, '#b48760'); p(7, 6, 3, 6, '#5e3c27');
}

export function trainChair(g, x, y) {
  const p = painter(g, x, y);
  p(3, 6, 10, 5, '#4f6a8a'); p(3, 6, 10, 1, '#6d8bad'); p(4, 11, 1, 3, '#3a3340'); p(11, 11, 1, 3, '#3a3340');
  p(10, 4, 4, 3, '#d8cdb9');
}

export function bookshelf(g, x, y, w) {
  const p = painter(g, x, y);
  p(0, -10, w * 16, 24, '#7a5236'); p(0, -10, w * 16, 1, '#9a6c48');
  const cols = ['#c8443a', '#3f6fa8', '#d9b44a', '#4f9a6a', '#e9e4da', '#9b6fc4'];
  for (let r = 0; r < 3; r++) {
    p(1, -8 + r * 7, w * 16 - 2, 6, '#4f3424');
    for (let i = 0; i < w * 6; i++) p(2 + i * 2.4 | 0, -7 + r * 7 + (i % 3 === 0 ? 1 : 0), 2, 5 - (i % 3 === 0 ? 1 : 0), cols[(i * 7 + r * 3) % cols.length]);
  }
}

export function ceoDesk(g, x, y) {
  const p = painter(g, x, y);
  g.fillStyle = SHADOW; g.fillRect(x + 2, y + 15, 48, 3);
  p(0, 1, 48, 12, '#7a4f33'); p(0, 1, 48, 1, '#9c6a46'); p(0, 12, 48, 4, '#5e3c27'); p(0, 12, 48, 1, '#4c301f');
  p(18, 2, 12, 7, '#3a3340'); p(19, 3, 10, 5, '#a9cfe0'); p(17, 9, 14, 2, '#cfcbd4'); // laptop
  p(4, 2, 3, 5, '#d9b44a'); p(3, 1, 5, 2, '#f2d98a'); // lamp
  p(36, 4, 6, 4, '#f4f1ea'); p(37, 5, 4, 1, '#b9b2a6');
  p(20, 13, 8, 2, '#d9b44a'); // nameplate
}

export function meetingTable(g, x, y, w, h) {
  const p = painter(g, x, y);
  g.fillStyle = SHADOW; g.fillRect(x + 3, y + h * 16 - 1, w * 16 - 2, 3);
  p(1, 2, w * 16 - 2, h * 16 - 6, '#c8a77e'); p(1, 2, w * 16 - 2, 1, '#dcc09a'); p(1, h * 16 - 5, w * 16 - 2, 3, '#a8865d');
  p(10, 8, 6, 5, '#f4f1ea'); p(30, 10, 5, 4, '#f4f1ea'); p(46, 7, 3, 3, '#e8603c'); p(22, 16, 4, 3, '#3a3340');
}

export function breakTable(g, x, y, w) {
  const p = painter(g, x, y);
  g.fillStyle = SHADOW; g.beginPath(); g.ellipse(x + w * 8 + 1, y + 14, w * 8, 3, 0, 0, Math.PI * 2); g.fill();
  p(2, 3, w * 16 - 4, 9, '#e9e4da'); p(2, 3, w * 16 - 4, 1, '#ffffff'); p(2, 10, w * 16 - 4, 2, '#c9c2b8'); p(w * 8 - 1, 12, 2, 3, '#8c8594');
}

export function cake(g, x, y, t) {
  const p = painter(g, x, y);
  p(0, 3, 10, 5, '#f4f1ea'); p(0, 3, 10, 1, '#f6b8c8'); p(0, 7, 10, 1, '#d9c2a6');
  for (let i = 0; i < 3; i++) { p(2 + i * 3, 0, 1, 3, '#6a9fd8'); p(2 + i * 3, -1, 1, 1, Math.floor(t * 6 + i) % 2 ? '#f2c94c' : '#e8603c'); }
}

// Pixel text (3x5 font) for banners and signs.
const FONT = {
  A: '010101111101101', B: '110101110101110', C: '011100100100011', D: '110101101101110', E: '111100110100111',
  F: '111100110100100', G: '011100101101011', H: '101101111101101', I: '111010010010111', J: '001001001101010',
  K: '101101110101101', L: '100100100100111', M: '101111111101101', N: '110101101101101', O: '010101101101010',
  P: '110101110100100', Q: '010101101110011', R: '110101110101101', S: '011100010001110', T: '111010010010010',
  U: '101101101101111', V: '101101101101010', W: '101101111111101', X: '101101010101101', Y: '101101010010010',
  Z: '111001010100111', ' ': '000000000000000', '!': '010010010000010', '.': '000000000000010', ',': '000000000010100',
  '0': '111101101101111', '1': '010110010010111', '2': '110001010100111', '3': '110001010001110', '4': '101101111001001',
  '5': '111100110001110', '6': '011100111101111', '7': '111001010010010', '8': '111101111101111', '9': '111101111001110',
  ':': '000010000010000', '-': '000000111000000', "'": '010010000000000',
  '$': '011110010011110', '+': '000010111010000',
};
export function pixelText(g, text, x, y, color) {
  g.fillStyle = color;
  let cx = x;
  for (const ch of text.toUpperCase()) {
    const bits = FONT[ch] || FONT[' '];
    for (let i = 0; i < 15; i++) if (bits[i] === '1') g.fillRect(cx + (i % 3), y + Math.floor(i / 3), 1, 1);
    cx += 4;
  }
  return cx - x;
}
export const textWidth = (t) => t.length * 4 - 1;

export { TILE };

// ---------------------------------------------------------------- v3 floor props
const fill = (g, x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
const ell = (g, cx, cy, rx, ry, c) => { g.fillStyle = c; g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); g.fill(); };
const nz = (a, b) => { let h = a * 374761393 + b * 668265263; h = (h ^ (h >> 13)) * 1274126177; return ((h ^ (h >> 16)) >>> 0) / 4294967295; };

export function tree(g, x, y) { // x, y: top-left of a 3-tile-wide canopy
  ell(g, x + 24, y + 30, 20, 6, SHADOW);
  fill(g, x + 21, y + 14, 6, 16, '#6e5036'); fill(g, x + 21, y + 14, 2, 16, '#86623f'); fill(g, x + 17, y + 27, 14, 3, '#5e3c27');
  [[4, 2, 18, 14], [16, -6, 18, 16], [28, 2, 16, 14], [10, 8, 28, 12], [8, -2, 14, 10], [26, -4, 14, 10], [18, 4, 14, 10]]
    .forEach(([bx, by, w, h], i) => ell(g, x + bx + w / 2, y + by + h / 2, w / 2, h / 2, ['#3f6b35', '#4f7d40', '#5f8f4a'][i % 3]));
  for (let i = 0; i < 14; i++) fill(g, x + 8 + Math.floor(nz(i, 3) * 32), y - 4 + Math.floor(nz(3, i) * 20), 2, 2, '#8cbf6a');
  fill(g, x + 14, y + 2, 2, 2, '#e8603c'); fill(g, x + 32, y + 8, 2, 2, '#e8603c'); fill(g, x + 24, y - 2, 2, 2, '#e8603c');
}
export function bench(g, x, y, w) {
  fill(g, x + 1, y + 13, w * 16 - 2, 3, SHADOW);
  fill(g, x + 1, y + 5, w * 16 - 2, 3, '#9c7048'); fill(g, x + 1, y + 8, w * 16 - 2, 3, '#b98a5a'); fill(g, x + 1, y + 8, w * 16 - 2, 1, '#d3a676');
  fill(g, x + 3, y + 11, 2, 3, '#4a4452'); fill(g, x + w * 16 - 5, y + 11, 2, 3, '#4a4452');
}
export function beanbag(g, x, y, c) {
  ell(g, x + 8, y + 14, 7, 2.5, SHADOW); ell(g, x + 8, y + 10, 7, 5, shade(c, 0.8)); ell(g, x + 8, y + 8, 6, 4, c);
  fill(g, x + 5, y + 6, 3, 1, shade(c, 1.3));
}
// A sign hanging from the ceiling on two wires, centred on cx. glow: rgba() for a neon halo.
export function hangingSign(g, cx, y, text, bg, fg, glow) {
  const w = textWidth(text) + 8, x = Math.round(cx - w / 2);
  fill(g, x + 3, y - 14, 1, 14, '#3d3542'); fill(g, x + w - 4, y - 14, 1, 14, '#3d3542');
  if (glow) fill(g, x - 2, y - 2, w + 4, 13, glow);
  fill(g, x, y, w, 9, bg); fill(g, x, y, w, 1, shade(bg, 1.3)); fill(g, x, y + 8, w, 1, shade(bg, 0.7));
  pixelText(g, text, x + 4, y + 2, fg);
}
export function wallSign(g, cx, y, text, bg, fg) { // painted plaque on a wall
  const w = textWidth(text) + 8, x = Math.round(cx - w / 2);
  fill(g, x, y, w, 9, bg); fill(g, x, y, w, 1, shade(bg, 1.3)); fill(g, x, y + 8, w, 1, shade(bg, 0.7));
  pixelText(g, text, x + 4, y + 2, fg);
}
export function gong(g, x, y, t, ringing) {
  fill(g, x + 2, y + 14, 12, 3, SHADOW);
  fill(g, x + 2, y - 6, 2, 20, '#6e5036'); fill(g, x + 12, y - 6, 2, 20, '#6e5036'); fill(g, x + 1, y - 7, 14, 2, '#86623f');
  const dx = ringing ? Math.round(Math.sin(t * 40)) : 0;
  g.fillStyle = '#c99a2c'; g.beginPath(); g.arc(x + 8 + dx, y + 3, 5, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#f2c94c'; g.beginPath(); g.arc(x + 8 + dx, y + 3, 3, 0, Math.PI * 2); g.fill(); fill(g, x + 7 + dx, y + 1, 2, 1, '#fff2b0');
}
export function leaderboard(g, x, y, t) {
  fill(g, x - 1, y - 1, 66, 20, '#2b2232'); fill(g, x, y, 64, 18, '#18141f');
  pixelText(g, 'TOP SELLERS', x + 3, y + 2, '#f2c94c');
  [26, 20, 15, 9].forEach((bw, i) => fill(g, x + 3, y + 9 + i * 2, bw + (Math.floor(t + i) % 3), 1, ['#5fd38c', '#6a9fd8', '#e8603c', '#9b6fc4'][i]));
  fill(g, x + 40, y + 9, 20, 7, '#2b2440');
  [[41, 14, 1], [45, 12, 3], [49, 10, 5], [53, 11, 4]].forEach(([bx, by, bh]) => fill(g, x + bx, y + by, 3, bh, '#5fd38c'));
}
export function moodboard(g, x, y) {
  fill(g, x + 2, y + 14, 26, 3, SHADOW);
  fill(g, x + 4, y + 6, 2, 9, '#6e5036'); fill(g, x + 24, y + 6, 2, 9, '#6e5036');
  fill(g, x, y - 10, 30, 18, '#c8a27a'); fill(g, x + 1, y - 9, 28, 16, '#e9dcc6');
  fill(g, x + 3, y - 7, 8, 6, '#e8603c'); fill(g, x + 12, y - 8, 7, 9, '#6a9fd8'); fill(g, x + 20, y - 6, 7, 5, '#f2c94c'); fill(g, x + 4, y, 10, 5, '#9b6fc4'); fill(g, x + 16, y + 1, 10, 4, '#5fa37a');
  fill(g, x + 6, y - 8, 1, 1, '#c8443a'); fill(g, x + 15, y - 9, 1, 1, '#c8443a'); fill(g, x + 23, y - 7, 1, 1, '#c8443a');
}
export function roundTable(g, x, y, w, h) {
  ell(g, x + w * 8, y + h * 16 - 2, w * 8 - 2, 4, SHADOW);
  ell(g, x + w * 8, y + h * 8 + 2, w * 8 - 2, h * 8 - 3, '#a8865d'); ell(g, x + w * 8, y + h * 8, w * 8 - 2, h * 8 - 4, '#c8a77e');
  fill(g, x + 14, y + 10, 6, 5, '#f4f1ea'); fill(g, x + 28, y + 14, 4, 3, '#3a3340'); fill(g, x + 22, y + 8, 3, 3, '#e8603c');
}
export function reception(g, x, y) { // curved front desk, 80 px wide
  fill(g, x + 2, y + 15, 76, 3, SHADOW);
  for (let i = 0; i < 80; i++) {
    const dip = Math.round(4 * Math.sin((i / 79) * Math.PI));
    fill(g, x + i, y + 2 + dip, 1, 4, '#e9e4da'); fill(g, x + i, y + 6 + dip, 1, 9 - dip, '#7a4f33'); fill(g, x + i, y + 6 + dip, 1, 1, '#5e3c27');
  }
  fill(g, x + 34, y + 5, 12, 4, '#2b2232'); fill(g, x + 35, y + 6, 10, 2, '#6a8fc4');
  fill(g, x + 58, y + 3, 4, 2, '#d9b44a'); fill(g, x + 59, y + 2, 2, 1, '#f2d98a');
  fill(g, x + 14, y + 3, 5, 3, '#f4f1ea');
  pixelText(g, 'WELCOME', x + 26, y + 11, '#f2c94c');
}
export function staircase(g, x, y, open) { // spiral stairs up to the second floor
  ell(g, x + 16, y + 28, 15, 5, SHADOW);
  fill(g, x + 15, y - 14, 3, 40, '#4a4452'); fill(g, x + 15, y - 14, 1, 40, '#6b6474');
  for (let i = 0; i < 12; i++) {
    const a = Math.PI * 0.5 + i * 0.55, cy = y + 22 - i * 3;
    const ex = x + 16 + Math.cos(a) * 13, ey = cy + Math.sin(a) * 5;
    g.fillStyle = i % 2 ? '#9a8f86' : '#b8ada3';
    g.beginPath(); g.moveTo(x + 16, cy); g.lineTo(ex, ey); g.lineTo(x + 16 + Math.cos(a + 0.55) * 13, cy + Math.sin(a + 0.55) * 5); g.closePath(); g.fill();
    fill(g, Math.round(ex), Math.round(ey) - 6, 1, 6, '#3d3542');
  }
  fill(g, x + 13, y - 16, 7, 3, '#3d3542');
  if (!open) {
    for (let i = 0; i < 32; i += 4) { fill(g, x + i, y + 20, 2, 2, '#f2c94c'); fill(g, x + i + 2, y + 20, 2, 2, '#2b2232'); }
    fill(g, x + 9, y + 23, 15, 7, '#f6f1e6'); pixelText(g, '2F', x + 13, y + 24, '#c8443a');
  }
}
export function booth(g, x, y) { // phone booth
  fill(g, x + 1, y + 14, 15, 3, SHADOW);
  fill(g, x + 1, y - 12, 14, 26, '#3a5a6a'); fill(g, x + 1, y - 12, 14, 2, '#4f7484');
  fill(g, x + 3, y - 8, 10, 18, 'rgba(190,225,240,0.75)'); fill(g, x + 4, y - 7, 2, 14, 'rgba(255,255,255,0.5)');
  fill(g, x + 4, y - 11, 8, 2, '#f2c94c');
}
export function pingpong(g, x, y) {
  fill(g, x + 2, y + 14, 44, 3, SHADOW);
  fill(g, x + 1, y + 2, 46, 10, '#2f7a5a'); fill(g, x + 1, y + 2, 46, 1, '#4f9a7a'); fill(g, x + 23, y + 2, 2, 10, '#f4f1ea'); fill(g, x + 1, y + 7, 46, 1, '#d8e8dc');
  fill(g, x + 2, y + 12, 2, 3, '#3a3340'); fill(g, x + 44, y + 12, 2, 3, '#3a3340'); fill(g, x + 22, y, 4, 2, '#3a3340');
  fill(g, x + 9, y + 4, 4, 4, '#c8443a'); fill(g, x + 35, y + 5, 4, 4, '#3a3340');
}
export function stool(g, x, y) { fill(g, x + 5, y + 8, 6, 2, '#c8443a'); fill(g, x + 7, y + 10, 2, 4, '#4a4452'); fill(g, x + 5, y + 13, 6, 1, '#4a4452'); }
// The office dog: sitting (frame 0) or trotting (frames 1-2). Faces right; flip for left.
export function dog(g, x, y, frame = 0) {
  ell(g, x + 8, y + 13, 6, 2, SHADOW);
  if (frame === 0) {
    fill(g, x + 4, y + 6, 9, 6, '#d9873a'); fill(g, x + 5, y + 9, 6, 3, '#f4e6d2'); fill(g, x + 11, y + 3, 5, 5, '#d9873a'); fill(g, x + 12, y + 6, 4, 2, '#f4e6d2');
    fill(g, x + 11, y + 1, 2, 2, '#b8682a'); fill(g, x + 14, y + 1, 2, 2, '#b8682a'); fill(g, x + 13, y + 4, 1, 1, '#2b2232'); fill(g, x + 15, y + 6, 1, 1, '#2b2232');
    fill(g, x + 3, y + 7, 2, 1, '#b8682a'); fill(g, x + 5, y + 12, 2, 1, '#b8682a'); fill(g, x + 10, y + 12, 2, 1, '#b8682a'); fill(g, x + 11, y + 8, 3, 1, '#c8443a');
  } else {
    const k = frame === 1 ? 0 : 1;
    fill(g, x + 2, y + 6, 11, 5, '#d9873a'); fill(g, x + 4, y + 9, 7, 2, '#f4e6d2'); fill(g, x + 11, y + 3, 5, 5, '#d9873a'); fill(g, x + 12, y + 6, 4, 2, '#f4e6d2');
    fill(g, x + 11, y + 1, 2, 2, '#b8682a'); fill(g, x + 14, y + 1, 2, 2, '#b8682a'); fill(g, x + 13, y + 4, 1, 1, '#2b2232'); fill(g, x + 15, y + 6, 1, 1, '#2b2232');
    fill(g, x + 1, y + 5 + k, 2, 1, '#b8682a');
    fill(g, x + 3 + k, y + 11, 2, 2, '#b8682a'); fill(g, x + 6 - k, y + 11, 2, 2, '#b8682a'); fill(g, x + 9 + k, y + 11, 2, 2, '#b8682a'); fill(g, x + 12 - k, y + 11, 2, 2, '#b8682a');
  }
}
export function ticker(g, x, y, w, t) { // stock ticker strip, scrolls
  fill(g, x, y, w, 7, '#141018'); fill(g, x, y, w, 1, '#3d3542');
  g.save(); g.beginPath(); g.rect(x + 1, y, w - 2, 7); g.clip();
  const msg = 'FINANCE  FIN +2.4  ACME -0.8  CO +5.1  BLOOM +1.2  ';
  const span = textWidth(msg) + 4, off = Math.floor(t * 12) % span;
  pixelText(g, msg, x + 2 - off, y + 1, '#5fd38c'); pixelText(g, msg, x + 2 - off + span, y + 1, '#5fd38c');
  g.restore();
}
export function toolWall(g, x, y, w) { // pegboard with tools
  fill(g, x, y, w, 15, '#b48a5e'); fill(g, x, y, w, 1, '#caa47a');
  for (let i = 0; i < w / 4 - 1; i++) { fill(g, x + 3 + i * 4, y + 3, 1, 1, '#7a5a3c'); fill(g, x + 3 + i * 4, y + 12, 1, 1, '#7a5a3c'); }
  fill(g, x + 8, y + 3, 2, 9, '#6e5036'); fill(g, x + 6, y + 3, 6, 3, '#8a8592');
  fill(g, x + 16, y + 3, 2, 9, '#9aa0aa'); fill(g, x + 15, y + 2, 4, 3, '#9aa0aa');
  fill(g, x + w - 26, y + 3, 4, 7, '#c8443a');
  for (let i = 0; i < 3; i++) { fill(g, x + w - 18 + i * 4, y + 3, 1, 6, '#9aa0aa'); fill(g, x + w - 19 + i * 4, y + 8, 3, 4, ['#e8603c', '#f2c94c', '#3f6fa8'][i]); }
}

// A lunch plate on a table, with a little steam.
export function plate(g, x, y, t, seed = 0) {
  const p = painter(g, x, y);
  p(0, 1, 7, 3, '#f4f1ea'); p(1, 0, 5, 1, '#f4f1ea'); p(1, 4, 5, 1, '#d9d2c6');
  p(1, 1, 3, 2, ['#e8a04c', '#c8443a', '#d9b44a'][seed % 3]); p(4, 1, 2, 2, '#5fa37a');
  for (let i = 0; i < 2; i++) { const k = (t * 0.6 + i * 0.5 + seed * 0.13) % 1; g.fillStyle = `rgba(255,255,255,${0.55 * (1 - k)})`; g.fillRect(Math.round(x + 2 + i * 2 + Math.sin(t * 3 + i) * 1), Math.round(y - 1 - k * 8), 1, 2); }
}
