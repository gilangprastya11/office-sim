// Grid A* (8 directions, no corner cutting) plus line-of-sight smoothing so
// characters walk in natural straight lines instead of tile zig-zags.
import { COLS, ROWS, TILE } from './config.js';
import { isSolid } from './map.js';

const SQRT2 = Math.SQRT2;

export function findPath(sx, sy, tx, ty) {
  if (isSolid(tx, ty)) return null;
  if (sx === tx && sy === ty) return [{ x: tx, y: ty }];
  const N = COLS * ROWS;
  const g = new Float32Array(N).fill(Infinity);
  const f = new Float32Array(N).fill(Infinity);
  const from = new Int32Array(N).fill(-1);
  const closed = new Uint8Array(N);
  const open = [];
  const start = sy * COLS + sx;
  const goal = ty * COLS + tx;
  const h = (i) => {
    const dx = Math.abs((i % COLS) - tx), dy = Math.abs(((i / COLS) | 0) - ty);
    return (dx + dy) + (SQRT2 - 2) * Math.min(dx, dy);
  };
  g[start] = 0; f[start] = h(start); open.push(start);
  while (open.length) {
    let bi = 0;
    for (let i = 1; i < open.length; i++) if (f[open[i]] < f[open[bi]]) bi = i;
    const cur = open[bi];
    open[bi] = open[open.length - 1]; open.pop();
    if (cur === goal) break;
    if (closed[cur]) continue;
    closed[cur] = 1;
    const cx = cur % COLS, cy = (cur / COLS) | 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const nx = cx + dx, ny = cy + dy;
      if (isSolid(nx, ny)) continue;
      if (dx && dy && (isSolid(cx + dx, cy) || isSolid(cx, cy + dy))) continue;
      const ni = ny * COLS + nx;
      if (closed[ni]) continue;
      const ng = g[cur] + (dx && dy ? SQRT2 : 1);
      if (ng < g[ni]) { g[ni] = ng; f[ni] = ng + h(ni); from[ni] = cur; open.push(ni); }
    }
  }
  if (from[goal] === -1) return null;
  const out = [];
  for (let i = goal; i !== -1; i = from[i]) out.push({ x: i % COLS, y: (i / COLS) | 0 });
  return out.reverse();
}

// Is a straight walk from a to b (pixel coords) clear, with a little body clearance?
function clear(ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const len = Math.hypot(dx, dy);
  const steps = Math.ceil(len / 3);
  const nx = len ? -dy / len : 0, ny = len ? dx / len : 0;
  for (let i = 0; i <= steps; i++) {
    const t = steps ? i / steps : 0;
    const px = ax + dx * t, py = ay + dy * t;
    for (const o of [-4, 0, 4]) {
      const qx = px + nx * o, qy = py + ny * o;
      if (isSolid(Math.floor(qx / TILE), Math.floor(qy / TILE))) return false;
    }
  }
  return true;
}

// Turn a tile path into smooth pixel waypoints. Feet sit near the bottom of a tile.
export function toWaypoints(tiles, startPx) {
  const pts = tiles.map((t) => ({ x: t.x * TILE + 8, y: t.y * TILE + 11 }));
  if (!pts.length) return pts;
  const out = [];
  let anchor = startPx || pts[0];
  let i = 0;
  while (i < pts.length - 1) {
    let j = pts.length - 1;
    while (j > i + 1 && !clear(anchor.x, anchor.y, pts[j].x, pts[j].y)) j--;
    out.push(pts[j]);
    anchor = pts[j];
    i = j;
  }
  if (!out.length) out.push(pts[pts.length - 1]);
  return out;
}

export function nearestWalkable(tx, ty) {
  if (!isSolid(tx, ty)) return { x: tx, y: ty };
  for (let r = 1; r < 6; r++) {
    let best = null, bd = Infinity;
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      const x = tx + dx, y = ty + dy;
      if (!isSolid(x, y)) { const d = dx * dx + dy * dy; if (d < bd) { bd = d; best = { x, y }; } }
    }
    if (best) return best;
  }
  return null;
}
