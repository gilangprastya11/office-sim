// Time-of-day lighting, drawn over the finished frame in screen space.
// 1. A low-res light map: filled with the ambient colour of the hour, then every light source
//    is added on top ('lighter'). It is multiplied over the frame, so dark hours darken the
//    office everywhere except where lamps, screens and machines shine.
// 2. A bloom pass adds a soft coloured glow around bright sources.
// 3. In daylight, sun shafts fall from the windows and lean with the hour; dust drifts in them.
import { TILE, W, H, WORK_START, WORK_END, WING_X } from './config.js';

const LS = 4; // light map is W/LS x H/LS, drawn smoothed for soft edges
let lc = null, lg = null, spriteCache = new Map(), vignette = null, vigKey = '';

const lerp = (a, b, k) => a + (b - a) * k;
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const mix = (c1, c2, k) => c1.map((v, i) => Math.round(lerp(v, c2[i], clamp01(k))));

// ambient light colour by game minute (white = full daylight)
const KEYS = [
  [480, [120, 130, 185]], [520, [190, 200, 235]], [570, [248, 248, 255]], [640, [255, 255, 255]],
  [900, [255, 255, 252]], [980, [255, 238, 210]], [1040, [250, 200, 165]], [1075, [190, 150, 170]],
  [1100, [92, 88, 150]], [1140, [58, 58, 112]], [1300, [48, 50, 100]],
];
function ambientAt(m) {
  if (m <= KEYS[0][0]) return KEYS[0][1];
  for (let i = 1; i < KEYS.length; i++) {
    if (m <= KEYS[i][0]) { const [a, ca] = KEYS[i - 1], [b, cb] = KEYS[i]; return mix(ca, cb, (m - a) / (b - a)); }
  }
  return KEYS[KEYS.length - 1][1];
}
// how much the room lights matter (0 at noon, 1 at night)
const darkness = (amb) => clamp01(1 - (amb[0] + amb[1] + amb[2]) / 3 / 255) * 1.6;

// a soft round light sprite in one colour, cached
function sprite(rgb) {
  const k = rgb.join(',');
  let c = spriteCache.get(k);
  if (c) return c;
  c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, `rgba(${k},1)`); gr.addColorStop(0.3, `rgba(${k},0.6)`); gr.addColorStop(0.6, `rgba(${k},0.18)`); gr.addColorStop(1, `rgba(${k},0)`);
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  spriteCache.set(k, c);
  return c;
}

const WARM = [255, 214, 160], COOL = [150, 200, 255], SCREEN = [120, 175, 255];
const F1_WINDOWS = [2, 5, 20, 24, 37, 40], F2_WINDOWS = [2, 5, 8, 20, 24, 37, 40];
// ceiling lamps: a grid over every room, skipping the locked East Wing
function lamps(s, fl) {
  const out = [];
  for (let x = 3; x <= 45; x += 5) for (const y of [3.6, 9.2, 14.6]) {
    if (!fl && !s.expanded && x >= WING_X) continue;
    out.push({ x: x * TILE + 8, y: y * TILE });
  }
  return out;
}

// sources that glow on each floor: [tileX, tileY, colour, radius px, strength]
function fixtureLights(s, fl, t) {
  const L = [];
  if (!fl) {
    L.push([32, 7.4, [120, 230, 255], 26, 0.7]); // vending machine
    L.push([33, 7.4, [210, 240, 255], 18, 0.4]); // fridge
    L.push([17, 3.3, [150, 210, 255], 14, 0.35]); // water cooler
    L.push([14, 1.6, [255, 220, 120], 22, 0.55]); // elevator lamp
    L.push([16.2, 1.5, [255, 160, 90], 26, 0.5]); // company sign
    L.push([4.5, 3.6, [255, 190, 120], 30, 0.6]); // CEO desk lamp
    if (s.upgrades.lounge) { L.push([34, 13.4, [255, 110, 220], 26, 0.7]); L.push([34, 14.4, [110, 255, 220], 26, 0.7]); }
    if (s.expanded) { const broken = s.breakdowns.some((b) => b.kind === 'server'); L.push([45, 2.6, broken ? [255, 80, 70] : [110, 255, 170], 46, broken ? 0.5 + 0.5 * Math.sin(t * 10) : 0.7]); }
    if (s.depts.ENG.unlocked) L.push([4.5, 7, [127, 224, 230], 22, 0.45]);
    if (s.depts.MKT.unlocked) L.push([4.5, 12, [255, 143, 177], 22, 0.45]);
    if (s.expanded && s.depts.RND.unlocked) L.push([40.5, 7, [143, 240, 176], 22, 0.45]);
    if (s.upgrades.canteen && s.minute >= 700 && s.minute < 850) L.push([33, 9.4, [242, 201, 76], 22, 0.5]);
  } else {
    L.push([29, 2.4, [120, 230, 255], 26, 0.7]);
    L.push([30, 2.4, [210, 240, 255], 18, 0.4]);
    L.push([17, 3.3, [150, 210, 255], 14, 0.35]);
    L.push([14, 1.6, [255, 220, 120], 22, 0.55]);
    L.push([46, 2.4, [255, 110, 220], 26, 0.7]); L.push([46, 3.4, [110, 255, 220], 26, 0.7]);
    L.push([22.5, 1.5, [140, 190, 255], 30, 0.5]); // boardroom screen
    L.push([41.5, 1.6, [159, 208, 255], 22, 0.4]);
  }
  return L;
}

export function drawLighting(g, s, t, view, fl, screens) {
  const m = s.minute;
  const power = s.breakdowns.some((b) => b.kind === 'power');
  const drill = s.event && s.event.kind === 'drill' && s.event.started;
  let amb = ambientAt(m);
  if (power) amb = mix(amb, [70, 64, 100], 0.55);
  if (drill) amb = mix(amb, [255, 120, 110], 0.45 * (0.5 + 0.5 * Math.sin(t * 7)));
  const dark = darkness(amb);
  const sun = clamp01((m - 520) / 60) * clamp01((1085 - m) / 70);
  const yOff = fl ? H : 0;

  // ---- sun shafts and dust (before the light map, so dusk tints them too)
  if (sun > 0.02) {
    const lean = lerp(46, -46, clamp01((m - WORK_START) / (WORK_END - WORK_START)));
    const gold = clamp01((m - 900) / 160);
    const col = mix([255, 250, 230], [255, 200, 130], gold);
    const a = (power ? 0.18 : 0.13) * sun;
    g.save(); g.globalCompositeOperation = 'lighter';
    for (const wx of fl ? F2_WINDOWS : F1_WINDOWS) {
      if (!fl && !s.expanded && wx >= WING_X) continue;
      const x = wx * TILE - 4, top = 2 * TILE, len = 4.2 * TILE;
      const gr = g.createLinearGradient(0, top, 0, top + len);
      gr.addColorStop(0, `rgba(${col},${a})`); gr.addColorStop(1, `rgba(${col},0)`);
      g.fillStyle = gr;
      g.beginPath(); g.moveTo(x, top); g.lineTo(x + 24, top); g.lineTo(x + 24 + lean, top + len); g.lineTo(x + lean, top + len); g.closePath(); g.fill();
      for (let i = 0; i < 4; i++) { // dust motes drifting in the beam
        const k = ((t * 0.05 + i * 0.27 + wx * 0.13) % 1);
        const px = x + 4 + ((i * 7 + wx * 3) % 18) + lean * k + Math.sin(t * 0.8 + i + wx) * 2, py = top + k * len;
        g.fillStyle = `rgba(255,250,235,${0.5 * sun * (1 - k)})`; g.fillRect(Math.round(px), Math.round(py), 1, 1);
      }
    }
    g.restore();
  }

  // ---- light map
  const needMap = dark > 0.02 || power || drill;
  if (needMap) {
    if (!lc) { lc = document.createElement('canvas'); lc.width = W / LS; lc.height = H / LS; lg = lc.getContext('2d'); }
    lg.globalCompositeOperation = 'source-over';
    lg.fillStyle = `rgb(${amb})`; lg.fillRect(0, 0, lc.width, lc.height);
    lg.globalCompositeOperation = 'lighter';
    const put = (x, y, r, rgb, k) => {
      if (k <= 0.01) return;
      lg.globalAlpha = Math.min(1, k);
      lg.drawImage(sprite(rgb), (x - r) / LS, (y - r) / LS, (2 * r) / LS, (2 * r) / LS);
    };
    // ceiling lamps come on as the day darkens (and flicker back after a power cut)
    const lampK = power ? 0 : clamp01((dark - 0.05) * 1.6);
    if (lampK > 0) for (const p of lamps(s, fl)) {
      put(p.x, p.y + 4, 44, WARM, 0.55 * lampK);
      put(p.x, p.y + 6, 20, [255, 236, 200], 0.35 * lampK);
    }
    // monitors light the faces in front of them
    if (!power) for (const sc of screens) {
      const y = sc.y - yOff;
      if (y < -20 || y > H + 20) continue;
      put(sc.x, y + 6, 22, SCREEN, 0.55);
    }
    for (const [tx, ty, rgb, r, k] of fixtureLights(s, fl, t)) put(tx * TILE + 8, ty * TILE, r, rgb, power ? k * 0.25 : k);
    // windows let in moonlight at night and daylight during a power cut
    for (const wx of fl ? F2_WINDOWS : F1_WINDOWS) {
      if (!fl && !s.expanded && wx >= WING_X) continue;
      put(wx * TILE + 8, 2.4 * TILE, 40, sun > 0.2 ? [255, 245, 220] : [110, 130, 200], sun > 0.2 ? 0.8 * sun : 0.35);
    }
    // the corner office window
    if (!fl) put(14, 3.4 * TILE, 40, sun > 0.2 ? [255, 245, 220] : [110, 130, 200], sun > 0.2 ? 0.7 * sun : 0.3);
    // a little light around the CEO, so you can always find yourself
    const c = s.ceo;
    if (c && c.mode !== 'away' && c.mode !== 'ride' && (c.y >= H) === !!fl) put(c.x, c.y - yOff - 6, 34, [255, 230, 190], 0.35 * dark + (power ? 0.25 : 0));
    // power cut: red emergency lamps over the exits
    if (power) for (const [ex, ey] of fl ? [[14, 1.4]] : [[14, 1.4], [28.5, 1.6], [1.5, 16]]) put(ex * TILE, ey * TILE, 30, [255, 60, 50], 0.6 + 0.2 * Math.sin(t * 3));
    // fire drill: a pulsing red alarm wash
    if (drill) for (const [ex, ey] of [[14, 1.4], [28, 1.6], [6, 1.6], [24, 1.6]]) put(ex * TILE, ey * TILE, 70, [255, 50, 40], 0.5 * (0.5 + 0.5 * Math.sin(t * 7)));
    lg.globalAlpha = 1;

    g.save();
    g.imageSmoothingEnabled = true;
    g.globalCompositeOperation = 'multiply';
    g.drawImage(lc, 0, 0, W, H);
    g.restore();

    // ---- bloom: a soft additive glow around the brightest sources
    const bloomK = clamp01(dark * 1.2) + (power ? 0.3 : 0);
    if (bloomK > 0.02) {
      g.save(); g.globalCompositeOperation = 'lighter';
      const bl = (x, y, r, rgb, k) => { g.globalAlpha = Math.min(1, k); g.drawImage(sprite(rgb), x - r, y - r, 2 * r, 2 * r); };
      if (!power) for (const sc of screens) { const y = sc.y - yOff; if (y > -20 && y < H + 20) bl(sc.x, y + 2, 10, SCREEN, 0.12 * bloomK); }
      for (const [tx, ty, rgb, r, k] of fixtureLights(s, fl, t)) bl(tx * TILE + 8, ty * TILE, r * 0.5, rgb, 0.16 * k * bloomK * (power ? 0.3 : 1));
      if (!power && lampK > 0) for (const p of lamps(s, fl)) bl(p.x, p.y - 4, 12, WARM, 0.08 * lampK);
      if (power) for (const [ex, ey] of fl ? [[14, 1.4]] : [[14, 1.4], [28.5, 1.6], [1.5, 16]]) bl(ex * TILE, ey * TILE, 12, [255, 60, 50], 0.35);
      g.restore();
    }
  } else if (m > 900) {
    // late afternoon before the light map kicks in: a faint warm wash
    g.fillStyle = `rgba(255,190,120,${0.05 * clamp01((m - 900) / 80)})`; g.fillRect(0, 0, W, H);
  }

  // ---- party: coloured spots sweep the kitchen, day or night
  if (s.party && !fl) {
    g.save(); g.globalCompositeOperation = 'overlay';
    for (let i = 0; i < 5; i++) {
      const px = (31 + Math.sin(t * 1.3 + i * 1.7) * 3.2) * TILE, py = (13 + Math.cos(t * 1.1 + i * 2.1) * 2.6) * TILE;
      g.globalAlpha = 0.85;
      g.drawImage(sprite([[255, 30, 130], [20, 150, 255], [255, 200, 0], [40, 230, 80], [150, 60, 255]][i]), px - 28, py - 28, 56, 56);
    }
    g.restore();
  }

  // ---- vignette, a little deeper at night
  const vk = `${Math.round(dark * 10)}`;
  if (!vignette || vigKey !== vk) {
    vigKey = vk;
    vignette = g.createRadialGradient(W / 2, H / 2, H * 0.4, W / 2, H / 2, W * 0.62);
    vignette.addColorStop(0, 'rgba(30,20,45,0)'); vignette.addColorStop(1, `rgba(20,14,40,${0.22 + 0.18 * clamp01(dark)})`);
  }
  g.fillStyle = vignette; g.fillRect(0, 0, W, H);
}
