// track.js — the Harbor Cup circuit: a closed loop of road segments.
// Each segment has a curve (how hard the road bends) and a hill (its height
// change). Sprites (lanterns, crates, item boxes, banners) hang off segments
// at a lateral offset, where 1 is the road's edge and beyond is the shore.

export const SEG_LEN = 200;          // world units per segment
export const ROAD_W = 2100;          // half-width of the road
export const RUMBLE = 3;             // segments per kerb stripe
export const LANES = 3;

const PALETTE = {
  light: { road: '#4a4a63', grass: '#177e7a', rumble: '#f4f1e6', lane: '#ffd166' },
  dark:  { road: '#43435c', grass: '#126b6d', rumble: '#e4572e', lane: null },
  start: { road: '#f4f1e6', grass: '#177e7a', rumble: '#23233d', lane: null },
};

function lastY(segments) {
  return segments.length === 0 ? 0 : segments[segments.length - 1].p2.world.y;
}

function addSegment(segments, curve, y) {
  const n = segments.length;
  segments.push({
    index: n,
    curve,
    sprites: [],
    cars: [],
    p1: { world: { y: lastY(segments), z: n * SEG_LEN }, camera: {}, screen: {} },
    p2: { world: { y, z: (n + 1) * SEG_LEN }, camera: {}, screen: {} },
    color: Math.floor(n / RUMBLE) % 2 ? 'dark' : 'light',
    fog: 0,
    clip: 0,
    looped: false,
  });
}

function easeIn(a, b, t) { return a + (b - a) * t * t; }
function easeInOut(a, b, t) { return a + (b - a) * (-Math.cos(t * Math.PI) / 2 + 0.5); }

function addRoad(segments, enter, hold, leave, curve, dy) {
  const startY = lastY(segments);
  const endY = startY + dy * SEG_LEN;
  const total = enter + hold + leave;
  for (let n = 0; n < enter; n++) {
    addSegment(segments, easeIn(0, curve, n / enter), easeInOut(startY, endY, n / total));
  }
  for (let n = 0; n < hold; n++) {
    addSegment(segments, curve, easeInOut(startY, endY, (enter + n) / total));
  }
  for (let n = 0; n < leave; n++) {
    addSegment(segments, easeInOut(curve, 0, n / leave), easeInOut(startY, endY, (enter + hold + n) / total));
  }
}

function addSprite(segments, n, kind, offset, scale = 1) {
  const seg = segments[((n % segments.length) + segments.length) % segments.length];
  seg.sprites.push({ kind, offset, scale });
}

// Deterministic pseudo-random so every load builds the same harbor.
function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function buildTrack() {
  const segments = [];
  // The lap: harbor straight, lantern sweeper, lighthouse climb, market
  // hairpins, a shortcut-causeway dip, then the home straight.
  addRoad(segments, 25, 25, 25, 0, 0);        // start straight
  addRoad(segments, 30, 30, 30, 2, 6);        // lantern sweeper (right, rising)
  addRoad(segments, 25, 25, 25, -3, 10);      // lighthouse climb (left)
  addRoad(segments, 20, 20, 20, 0, -14);      // crest and drop
  addRoad(segments, 18, 18, 18, 4, 0);        // market hairpin right
  addRoad(segments, 18, 18, 18, -4, 4);       // market hairpin left
  addRoad(segments, 30, 40, 30, 1, -6);       // causeway, gentle bend
  addRoad(segments, 22, 22, 22, -2, 0);       // ferry bend
  addRoad(segments, 25, 25, 25, 3, 8);        // bell-tower rise
  addRoad(segments, 20, 20, 20, 0, -8);       // home straight approach

  const rand = mulberry(20261223);
  for (let n = 0; n < segments.length; n++) {
    // Paper lanterns on poles line both shores, alternating colours.
    if (n % 6 === 0) {
      addSprite(segments, n, 'lantern', -1.55, 1);
      addSprite(segments, n + 3, 'lantern', 1.55, 1);
    }
    if (n % 17 === 5) addSprite(segments, n, 'crate', rand() > 0.5 ? 1.9 : -1.9, 0.9 + rand() * 0.5);
    if (n % 23 === 9) addSprite(segments, n, 'barrel', rand() > 0.5 ? 2.4 : -2.4, 0.8 + rand() * 0.4);
    if (n % 31 === 14) addSprite(segments, n, 'boat', rand() > 0.5 ? 4.6 : -4.6, 1.6 + rand());
    if (n % 41 === 20) addSprite(segments, n, 'stall', rand() > 0.5 ? 2.8 : -2.8, 1.1);
  }

  // Item boxes: glowing gift cubes in rows of three across the road.
  const itemRows = [42, 118, 196, 268, 344, 428, 512, 596];
  for (const n of itemRows) {
    for (const offset of [-0.55, 0, 0.55]) addSprite(segments, n, 'itembox', offset, 1);
  }
  // Boost pads on the causeway and the home straight.
  for (const n of [356, 358, 640, 642]) addSprite(segments, n, 'boostpad', 0, 1);
  // Banners over the road: start/finish and two landmarks.
  addSprite(segments, 2, 'banner-start', 0, 1);
  addSprite(segments, 150, 'banner-lighthouse', 0, 1);
  addSprite(segments, 470, 'banner-market', 0, 1);

  // Start/finish chequers just before the line.
  for (let n = 0; n < RUMBLE; n++) segments[n].color = 'start';

  const trackLength = segments.length * SEG_LEN;
  return { segments, trackLength, palette: PALETTE, itemRows };
}

export function findSegment(track, z) {
  const n = track.segments.length;
  const idx = Math.floor(z / SEG_LEN) % n;
  return track.segments[(idx + n) % n];
}

export function wrapZ(track, z) {
  const L = track.trackLength;
  return ((z % L) + L) % L;
}

// A tiny top-down outline of the circuit for the minimap: a closed
// Catmull-Rom loop through the harbor's landmarks, sampled once per
// segment so a kart's fraction of the lap lands on the right bend.
export function minimapOutline(track) {
  const control = [
    [0, 46], [34, 44], [58, 30], [62, 2], [44, -18], [52, -42],
    [26, -56], [-2, -44], [-14, -58], [-40, -48], [-34, -22],
    [-56, -6], [-48, 24], [-24, 40],
  ];
  const pts = [];
  const n = track.segments.length;
  for (let i = 0; i < n; i++) {
    const t = (i / n) * control.length;
    const i0 = Math.floor(t) % control.length;
    const f = t - Math.floor(t);
    const p0 = control[(i0 + control.length - 1) % control.length];
    const p1 = control[i0];
    const p2 = control[(i0 + 1) % control.length];
    const p3 = control[(i0 + 2) % control.length];
    const catmull = (a, b, c, d) =>
      0.5 * (2 * b + (-a + c) * f + (2 * a - 5 * b + 4 * c - d) * f * f +
        (-a + 3 * b - 3 * c + d) * f * f * f);
    pts.push({ x: catmull(p0[0], p1[0], p2[0], p3[0]), y: catmull(p0[1], p1[1], p2[1], p3[1]) });
  }
  let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
  for (const p of pts) {
    minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
  }
  return { pts, minX, maxX, minY, maxY };
}
