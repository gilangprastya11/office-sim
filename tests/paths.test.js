// Every seat, break spot, meeting, party and training spot must be reachable from the elevator
// and back, with every upgrade bought and every desk placed, with the East Wing closed and open.
import assert from 'node:assert/strict';
import {
  rebuildSolids, deskSlots, ZONES, BREAK_SPOTS, MEETING_SPOTS, PARTY_SPOTS, TRAIN_SPOTS, SERVER_FIX,
  ELEVATOR_TILE, CEO_OFFICE_SPOT, VISITOR_SPOT, isSolid, zoneProps, COFFEE, UPGRADE_PLANTS, LOUNGE, CANTEEN_SEATS, SERVE_SPOT,
} from '../src/map.js';
import { findPath } from '../src/path.js';
import { DEPTS } from '../src/data.js';

let total = 0;
for (const expanded of [false, true]) {
  const state = {
    expanded,
    depts: Object.fromEntries(Object.keys(ZONES).map((k) => [k, { unlocked: expanded || !DEPTS[k].wing, desks: 6 }])),
    upgrades: { plants: true, lounge: true, espresso: true, pcs: true, canteen: true },
  };
  rebuildSolids(state);
  const targets = [];
  for (const d of Object.keys(ZONES)) {
    if (!state.depts[d].unlocked) continue;
    for (const s of deskSlots(d)) targets.push([`${d} seat`, s.sx, s.sy]);
    const p = zoneProps(d).printer;
    targets.push([`${d} printer fix`, p.x - 1, p.y]);
  }
  for (const p of [...BREAK_SPOTS, ...MEETING_SPOTS, ...PARTY_SPOTS]) if (!isSolid(p.x, p.y)) targets.push(['spot', p.x, p.y]);
  CANTEEN_SEATS.forEach((p, i) => targets.push([`canteen seat ${i}`, p.x, p.y]));
  targets.push(['serving counter', SERVE_SPOT.x, SERVE_SPOT.y]);
  targets.push(['ceo', CEO_OFFICE_SPOT.x, CEO_OFFICE_SPOT.y], ['visitor', VISITOR_SPOT.x, VISITOR_SPOT.y], ['coffee fix', COFFEE.sx, COFFEE.sy]);
  if (expanded) {
    TRAIN_SPOTS.forEach((p, i) => { assert.ok(!isSolid(p.x, p.y), `training spot ${i} is free`); targets.push(['train', p.x, p.y]); });
    targets.push(['server fix', SERVER_FIX.sx, SERVER_FIX.sy]);
  }
  let bad = 0;
  for (const [n, x, y] of targets) {
    if (isSolid(x, y)) { console.log('solid target', n, x, y); bad++; continue; }
    if (!findPath(ELEVATOR_TILE.x, ELEVATOR_TILE.y, x, y)) { console.log('unreachable', n, x, y, { expanded }); bad++; }
    if (!findPath(x, y, ELEVATOR_TILE.x, ELEVATOR_TILE.y)) { console.log('stuck at', n, x, y, { expanded }); bad++; }
  }
  assert.equal(bad, 0);
  total += targets.length;
}
console.log(`paths OK (${total} targets)`);
