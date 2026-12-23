// render.js — pseudo-3D harbor at dusk. The road is projected segment by
// segment; karts, lanterns, gift boxes and banners are drawn as scaled
// vector sprites clipped by the hills they sit behind. HUD, minimap and
// the title / results cards are drawn here too.

import { SEG_LEN, ROAD_W, findSegment, wrapZ, minimapOutline } from './track.js';
import { ITEMS } from './items.js';
import { TOTAL_LAPS, lapOf, placeOf, standings } from './karts.js';

export const VIEW_W = 1280;
export const VIEW_H = 800;
const CAMERA_H = 1180;
const CAMERA_DEPTH = 0.84;
const DRAW_SEGMENTS = 170;
const FOG_DENSITY = 5;

let outlineCache = null;

function project(p, cameraX, cameraY, cameraZ) {
  p.camera.x = (p.world.x || 0) - cameraX;
  p.camera.y = p.world.y - cameraY;
  p.camera.z = p.world.z - cameraZ;
  p.screen.scale = CAMERA_DEPTH / Math.max(1, p.camera.z);
  p.screen.x = Math.round(VIEW_W / 2 + (p.screen.scale * p.camera.x * VIEW_W) / 2);
  p.screen.y = Math.round(VIEW_H / 2 - (p.screen.scale * p.camera.y * VIEW_H) / 2);
  p.screen.w = Math.round((p.screen.scale * ROAD_W * VIEW_W) / 2);
}

function polygon(ctx, x1, y1, x2, y2, x3, y3, x4, y4, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineTo(x3, y3); ctx.lineTo(x4, y4);
  ctx.closePath();
  ctx.fill();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// --- background -----------------------------------------------------------

function drawSky(ctx, skyOffset, hillOffset, time) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H * 0.62);
  grad.addColorStop(0, '#2b1055');
  grad.addColorStop(0.45, '#7597de');
  grad.addColorStop(0.78, '#ff9a76');
  grad.addColorStop(1, '#ffd6a5');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  // Stars fading into the dusk.
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  for (let i = 0; i < 70; i++) {
    const sx = ((i * 173.3) % VIEW_W + VIEW_W) % VIEW_W;
    const sy = (i * 57.7) % 210;
    const tw = 0.4 + 0.6 * Math.abs(Math.sin(time * 1.3 + i));
    ctx.globalAlpha = tw * (1 - sy / 240);
    ctx.fillRect(sx, sy, 2, 2);
  }
  ctx.globalAlpha = 1;

  // Low sun over the water.
  const sunX = VIEW_W * 0.72 - skyOffset * 0.25;
  const sunY = 318;
  const sun = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 130);
  sun.addColorStop(0, 'rgba(255,236,180,0.95)');
  sun.addColorStop(0.35, 'rgba(255,170,90,0.55)');
  sun.addColorStop(1, 'rgba(255,140,90,0)');
  ctx.fillStyle = sun;
  ctx.fillRect(sunX - 140, sunY - 140, 280, 280);
  ctx.fillStyle = '#fff3c4';
  ctx.beginPath(); ctx.arc(sunX, sunY, 42, 0, Math.PI * 2); ctx.fill();

  // Far headland with the lighthouse, then the near town rooftops.
  drawHeadland(ctx, -hillOffset * 0.35, 392, '#3d2c63', time);
  drawTown(ctx, -skyOffset * 0.8, 430, '#241a47');
}

function drawHeadland(ctx, offset, baseY, color, time) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, baseY);
  for (let x = 0; x <= VIEW_W; x += 32) {
    const y = baseY - 60 - 46 * Math.sin((x + offset) * 0.004) - 22 * Math.sin((x + offset) * 0.011);
    ctx.lineTo(x, y);
  }
  ctx.lineTo(VIEW_W, baseY);
  ctx.closePath();
  ctx.fill();
  // Lighthouse on the point, beam sweeping.
  const lx = ((980 + offset) % (VIEW_W + 240) + VIEW_W + 240) % (VIEW_W + 240) - 120;
  const ly = baseY - 118;
  ctx.fillStyle = '#f4f1e6';
  ctx.fillRect(lx - 9, ly, 18, 74);
  ctx.fillStyle = '#e4572e';
  ctx.fillRect(lx - 9, ly + 16, 18, 12);
  ctx.fillRect(lx - 9, ly + 42, 18, 12);
  ctx.fillRect(lx - 12, ly - 12, 24, 12);
  const beam = 0.25 + 0.2 * Math.sin(time * 0.7);
  ctx.fillStyle = `rgba(255,240,170,${beam})`;
  ctx.beginPath();
  ctx.moveTo(lx, ly - 6);
  ctx.lineTo(lx + 260, ly - 44);
  ctx.lineTo(lx + 260, ly + 30);
  ctx.closePath();
  ctx.fill();
}

function drawTown(ctx, offset, baseY, color) {
  ctx.fillStyle = color;
  const wrap = 1600;
  for (let i = 0; i < 26; i++) {
    const bx = (((i * 137 + offset) % wrap) + wrap) % wrap - 160;
    const bw = 74 + ((i * 53) % 60);
    const bh = 44 + ((i * 91) % 74);
    ctx.fillRect(bx, baseY - bh, bw, bh);
    ctx.beginPath();
    ctx.moveTo(bx - 4, baseY - bh);
    ctx.lineTo(bx + bw / 2, baseY - bh - 20);
    ctx.lineTo(bx + bw + 4, baseY - bh);
    ctx.closePath();
    ctx.fill();
    // Lit windows.
    ctx.fillStyle = 'rgba(255,209,102,0.9)';
    for (let wy = 0; wy < 3; wy++) {
      for (let wx = 0; wx < 3; wx++) {
        if ((i + wx * 3 + wy * 7) % 3 !== 0) {
          ctx.fillRect(bx + 10 + wx * (bw / 3), baseY - bh + 12 + wy * 20, 7, 9);
        }
      }
    }
    ctx.fillStyle = color;
  }
}

// --- sprites --------------------------------------------------------------

function drawLantern(ctx, x, y, w, side) {
  const h = w * 2.5;
  ctx.strokeStyle = '#2d2140';
  ctx.lineWidth = Math.max(1, w * 0.07);
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x, y - h);
  ctx.lineTo(x - side * w * 0.55, y - h);
  ctx.stroke();
  const lx = x - side * w * 0.55;
  const ly = y - h + w * 0.34;
  const glow = ctx.createRadialGradient(lx, ly, 1, lx, ly, w * 0.85);
  glow.addColorStop(0, 'rgba(255,205,110,0.8)');
  glow.addColorStop(1, 'rgba(255,160,60,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(lx - w, ly - w, w * 2, w * 2);
  ctx.fillStyle = '#ffb703';
  ctx.beginPath();
  ctx.ellipse(lx, ly, w * 0.3, w * 0.38, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#e4572e';
  ctx.lineWidth = Math.max(1, w * 0.045);
  for (const t of [-0.18, 0, 0.18]) {
    ctx.beginPath();
    ctx.ellipse(lx, ly, Math.abs(t) * w + w * 0.05, w * 0.38, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawCrate(ctx, x, y, w) {
  ctx.fillStyle = '#9c6644';
  ctx.fillRect(x - w / 2, y - w, w, w);
  ctx.strokeStyle = '#6f4518';
  ctx.lineWidth = Math.max(1, w * 0.06);
  ctx.strokeRect(x - w / 2, y - w, w, w);
  ctx.beginPath();
  ctx.moveTo(x - w / 2, y - w); ctx.lineTo(x + w / 2, y);
  ctx.moveTo(x + w / 2, y - w); ctx.lineTo(x - w / 2, y);
  ctx.stroke();
}

function drawBarrel(ctx, x, y, w) {
  ctx.fillStyle = '#7f5539';
  ctx.beginPath();
  ctx.ellipse(x, y - w * 0.5, w * 0.42, w * 0.52, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#3d2c1e';
  ctx.lineWidth = Math.max(1, w * 0.07);
  for (const t of [0.22, 0.5, 0.78]) {
    ctx.beginPath();
    ctx.ellipse(x, y - w * t, w * 0.42, w * 0.1, 0, 0, Math.PI);
    ctx.stroke();
  }
}

function drawBoat(ctx, x, y, w) {
  ctx.fillStyle = '#264653';
  ctx.beginPath();
  ctx.moveTo(x - w * 0.7, y - w * 0.22);
  ctx.lineTo(x + w * 0.7, y - w * 0.22);
  ctx.lineTo(x + w * 0.45, y);
  ctx.lineTo(x - w * 0.45, y);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#2d2140';
  ctx.lineWidth = Math.max(1, w * 0.04);
  ctx.beginPath(); ctx.moveTo(x, y - w * 0.22); ctx.lineTo(x, y - w * 1.25); ctx.stroke();
  ctx.fillStyle = '#f4f1e6';
  ctx.beginPath();
  ctx.moveTo(x + w * 0.04, y - w * 1.22);
  ctx.lineTo(x + w * 0.5, y - w * 0.3);
  ctx.lineTo(x + w * 0.04, y - w * 0.3);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#e4572e';
  ctx.beginPath();
  ctx.moveTo(x - w * 0.04, y - w * 1.1);
  ctx.lineTo(x - w * 0.42, y - w * 0.3);
  ctx.lineTo(x - w * 0.04, y - w * 0.3);
  ctx.closePath();
  ctx.fill();
}

function drawStall(ctx, x, y, w) {
  ctx.fillStyle = '#5a3d2b';
  ctx.fillRect(x - w * 0.55, y - w * 0.62, w * 1.1, w * 0.62);
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = i % 2 ? '#f4f1e6' : '#e4572e';
    ctx.beginPath();
    const ax = x - w * 0.68 + i * w * 0.272;
    ctx.moveTo(ax, y - w * 0.62);
    ctx.lineTo(ax + w * 0.136, y - w * 1.02);
    ctx.lineTo(ax + w * 0.272, y - w * 0.62);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = '#ffd166';
  for (let i = 0; i < 4; i++) ctx.beginPath(), ctx.arc(x - w * 0.36 + i * w * 0.24, y - w * 0.34, w * 0.09, 0, Math.PI * 2), ctx.fill();
}

function drawItemBox(ctx, x, y, w, time, seed) {
  const bob = Math.sin(time * 3 + seed) * w * 0.1;
  const cy = y - w * 0.85 + bob;
  const glow = ctx.createRadialGradient(x, cy, 1, x, cy, w * 1.15);
  glow.addColorStop(0, 'rgba(120,220,255,0.55)');
  glow.addColorStop(1, 'rgba(120,220,255,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(x - w * 1.2, cy - w * 1.2, w * 2.4, w * 2.4);
  const s = w * 0.52;
  const squash = 0.72 + 0.28 * Math.abs(Math.sin(time * 2.2 + seed));
  ctx.fillStyle = 'rgba(76,201,240,0.88)';
  roundRect(ctx, x - s * squash, cy - s, s * 2 * squash, s * 2, s * 0.24);
  ctx.fill();
  ctx.strokeStyle = '#eafcff';
  ctx.lineWidth = Math.max(1.5, w * 0.05);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 ${Math.round(w * 0.78)}px "Trebuchet MS", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('?', x, cy + w * 0.03);
}

function drawBanner(ctx, x, y, roadW, label, color) {
  const postH = roadW * 0.62;
  ctx.fillStyle = '#2d2140';
  ctx.fillRect(x - roadW * 1.08, y - postH, Math.max(3, roadW * 0.045), postH);
  ctx.fillRect(x + roadW * 1.03, y - postH, Math.max(3, roadW * 0.045), postH);
  ctx.fillStyle = color;
  roundRect(ctx, x - roadW * 1.1, y - postH, roadW * 2.2, roadW * 0.3, roadW * 0.05);
  ctx.fill();
  ctx.fillStyle = '#fff8e6';
  ctx.font = `900 ${Math.max(9, Math.round(roadW * 0.19))}px "Trebuchet MS", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x, y - postH + roadW * 0.16);
  // Bunting under the banner.
  for (let i = 0; i < 12; i++) {
    const bx = x - roadW * 1.02 + i * roadW * 0.185;
    ctx.fillStyle = ['#e4572e', '#ffd166', '#2a9d8f', '#f72585'][i % 4];
    ctx.beginPath();
    ctx.moveTo(bx, y - postH + roadW * 0.3);
    ctx.lineTo(bx + roadW * 0.16, y - postH + roadW * 0.3);
    ctx.lineTo(bx + roadW * 0.08, y - postH + roadW * 0.47);
    ctx.closePath();
    ctx.fill();
  }
}

// A kart seen from behind-three-quarter: wide rear tyres, spoiler, seat,
// driver with helmet, exhausts. `w` is its full screen width.
export function drawKart(ctx, x, y, w, def, opts = {}) {
  const { steer = 0, drift = 0, boost = false, spin = 0, shield = false, name = null } = opts;
  ctx.save();
  ctx.translate(x, y);
  if (spin > 0) ctx.rotate(Math.sin(spin * 22) * 0.5);
  ctx.rotate(drift * 0.16 + steer * 0.05);
  const u = w / 100;

  // Shadow.
  ctx.fillStyle = 'rgba(10,8,30,0.35)';
  ctx.beginPath(); ctx.ellipse(0, 2 * u, 52 * u, 9 * u, 0, 0, Math.PI * 2); ctx.fill();

  // Boost flames.
  if (boost) {
    for (const side of [-1, 1]) {
      const flick = 14 + Math.random() * 16;
      const flame = ctx.createLinearGradient(side * 16 * u, 0, side * 16 * u, flick * u);
      flame.addColorStop(0, 'rgba(255,240,170,0.95)');
      flame.addColorStop(0.5, 'rgba(255,140,50,0.8)');
      flame.addColorStop(1, 'rgba(255,60,40,0)');
      ctx.fillStyle = flame;
      ctx.beginPath();
      ctx.moveTo(side * 22 * u, -4 * u);
      ctx.lineTo(side * 10 * u, -4 * u);
      ctx.lineTo(side * 16 * u, flick * u);
      ctx.closePath();
      ctx.fill();
    }
  }

  // Rear tyres and front tyres.
  ctx.fillStyle = '#1b1b26';
  for (const side of [-1, 1]) {
    roundRect(ctx, side * 38 * u - 11 * u, -26 * u, 22 * u, 28 * u, 7 * u); ctx.fill();
    roundRect(ctx, side * 34 * u - 8 * u, -40 * u, 16 * u, 20 * u, 6 * u); ctx.fill();
    ctx.fillStyle = def.trim;
    ctx.beginPath(); ctx.arc(side * 38 * u, -12 * u, 6.5 * u, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#1b1b26';
  }
  // Chassis and nose.
  ctx.fillStyle = def.body;
  roundRect(ctx, -36 * u, -34 * u, 72 * u, 30 * u, 10 * u); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-24 * u, -34 * u); ctx.lineTo(24 * u, -34 * u);
  ctx.lineTo(15 * u, -52 * u); ctx.lineTo(-15 * u, -52 * u);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = def.trim;
  roundRect(ctx, -36 * u, -20 * u, 72 * u, 7 * u, 3 * u); ctx.fill();
  // Spoiler.
  ctx.fillStyle = def.body;
  roundRect(ctx, -40 * u, -58 * u, 80 * u, 9 * u, 4 * u); ctx.fill();
  ctx.fillStyle = def.trim;
  ctx.fillRect(-40 * u, -58 * u, 80 * u, 3 * u);
  ctx.fillStyle = '#23233d';
  ctx.fillRect(-26 * u, -50 * u, 6 * u, 16 * u);
  ctx.fillRect(20 * u, -50 * u, 6 * u, 16 * u);
  // Seat and driver.
  ctx.fillStyle = '#23233d';
  roundRect(ctx, -17 * u, -56 * u, 34 * u, 26 * u, 8 * u); ctx.fill();
  ctx.fillStyle = def.body;
  roundRect(ctx, -14 * u, -62 * u, 28 * u, 22 * u, 9 * u); ctx.fill();
  // Arms to the wheel.
  ctx.strokeStyle = def.body;
  ctx.lineWidth = 8 * u;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-12 * u, -56 * u); ctx.lineTo(-19 * u + steer * 4 * u, -44 * u);
  ctx.moveTo(12 * u, -56 * u); ctx.lineTo(19 * u + steer * 4 * u, -44 * u);
  ctx.stroke();
  // Helmet with visor stripe.
  ctx.fillStyle = def.helmet;
  ctx.beginPath(); ctx.arc(steer * 3 * u, -74 * u, 16 * u, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = def.body;
  ctx.beginPath(); ctx.arc(steer * 3 * u, -74 * u, 16 * u, Math.PI * 1.08, Math.PI * 1.92); ctx.fill();
  ctx.fillStyle = '#23233d';
  roundRect(ctx, -13 * u + steer * 3 * u, -78 * u, 26 * u, 7 * u, 3.5 * u); ctx.fill();

  if (shield) {
    ctx.strokeStyle = 'rgba(80,255,190,0.85)';
    ctx.lineWidth = Math.max(2, 3 * u);
    ctx.beginPath(); ctx.ellipse(0, -42 * u, 56 * u, 52 * u, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = 'rgba(80,255,190,0.12)';
    ctx.fill();
  }
  ctx.restore();

  if (name && w > 52) {
    ctx.font = `800 ${Math.max(11, Math.min(21, Math.round(w * 0.13)))}px "Trebuchet MS", sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(20,14,44,0.72)';
    const tw = ctx.measureText(name).width + 14;
    const plateH = Math.max(18, Math.min(30, w * 0.2));
    roundRect(ctx, x - tw / 2, y - w * 0.98 - plateH, tw, plateH, 8);
    ctx.fill();
    ctx.fillStyle = '#fff8e6';
    ctx.textBaseline = 'middle';
    ctx.fillText(name, x, y - w * 0.98 - plateH / 2 + 1);
  }
}

function drawSprite(ctx, sprite, seg, time) {
  const scale = seg.p1.screen.scale;
  const destX = seg.p1.screen.x + (scale * sprite.offset * ROAD_W * VIEW_W) / 2;
  const destY = seg.p1.screen.y;
  const unit = (scale * VIEW_W) / 2;   // screen px per world unit
  if (sprite.kind === 'lantern') drawLantern(ctx, destX, destY, 620 * unit * sprite.scale, Math.sign(sprite.offset));
  else if (sprite.kind === 'crate') drawCrate(ctx, destX, destY, 900 * unit * sprite.scale);
  else if (sprite.kind === 'barrel') drawBarrel(ctx, destX, destY, 760 * unit * sprite.scale);
  else if (sprite.kind === 'boat') drawBoat(ctx, destX, destY, 1500 * unit * sprite.scale);
  else if (sprite.kind === 'stall') drawStall(ctx, destX, destY, 1500 * unit * sprite.scale);
  else if (sprite.kind === 'itembox') drawItemBox(ctx, destX, destY, 500 * unit, time, seg.index);
  else if (sprite.kind === 'banner-start') drawBanner(ctx, seg.p1.screen.x, destY, seg.p1.screen.w, '🏮 HARBOR CUP 🏁', '#23233d');
  else if (sprite.kind === 'banner-lighthouse') drawBanner(ctx, seg.p1.screen.x, destY, seg.p1.screen.w, 'LIGHTHOUSE CLIMB', '#7209b7');
  else if (sprite.kind === 'banner-market') drawBanner(ctx, seg.p1.screen.x, destY, seg.p1.screen.w, 'MARKET HAIRPINS', '#9d0208');
  // boostpad is painted on the road itself, in the segment pass.
}

// --- road -----------------------------------------------------------------

export function drawScene(ctx, view) {
  const { track, player, racers, projectiles, time, skyOffset, hillOffset, particles } = view;
  drawSky(ctx, skyOffset, hillOffset, time);

  const segments = track.segments;
  const base = findSegment(track, player.z);
  const basePct = (player.z % SEG_LEN) / SEG_LEN;
  const playerSeg = findSegment(track, player.z + 900);
  const playerPct = ((player.z + 900) % SEG_LEN) / SEG_LEN;
  const playerY = playerSeg.p1.world.y + (playerSeg.p2.world.y - playerSeg.p1.world.y) * playerPct;
  const cameraZ = player.z - 900;
  const maxY = VIEW_H;

  let x = 0;
  let dx = -(base.curve * basePct);
  let clip = maxY;

  const drawn = [];
  for (let n = 0; n < DRAW_SEGMENTS; n++) {
    const seg = segments[(base.index + n) % segments.length];
    seg.looped = seg.index < base.index;
    seg.fog = Math.pow(n / DRAW_SEGMENTS, 2) * FOG_DENSITY / 5;
    seg.clip = clip;
    const camZ = cameraZ - (seg.looped ? track.trackLength : 0);
    project(seg.p1, player.x * ROAD_W - x, playerY + CAMERA_H, camZ);
    project(seg.p2, player.x * ROAD_W - x - dx, playerY + CAMERA_H, camZ);
    x += dx;
    dx += seg.curve;
    if (seg.p1.camera.z <= CAMERA_DEPTH || seg.p2.screen.y >= seg.p1.screen.y || seg.p2.screen.y >= clip) {
      continue;
    }
    drawn.push(seg);
    const c = track.palette[seg.color];
    const r1 = seg.p1.screen.w / 7;
    const r2 = seg.p2.screen.w / 7;
    const l1 = seg.p1.screen.w * 2 / 46;
    const l2 = seg.p2.screen.w * 2 / 46;
    // Shore (water-grass) then kerbs then asphalt.
    ctx.fillStyle = c.grass;
    ctx.fillRect(0, seg.p2.screen.y, VIEW_W, seg.p1.screen.y - seg.p2.screen.y);
    polygon(ctx, seg.p1.screen.x - seg.p1.screen.w - r1, seg.p1.screen.y,
      seg.p1.screen.x - seg.p1.screen.w, seg.p1.screen.y,
      seg.p2.screen.x - seg.p2.screen.w, seg.p2.screen.y,
      seg.p2.screen.x - seg.p2.screen.w - r2, seg.p2.screen.y, c.rumble);
    polygon(ctx, seg.p1.screen.x + seg.p1.screen.w + r1, seg.p1.screen.y,
      seg.p1.screen.x + seg.p1.screen.w, seg.p1.screen.y,
      seg.p2.screen.x + seg.p2.screen.w, seg.p2.screen.y,
      seg.p2.screen.x + seg.p2.screen.w + r2, seg.p2.screen.y, c.rumble);
    polygon(ctx, seg.p1.screen.x - seg.p1.screen.w, seg.p1.screen.y,
      seg.p1.screen.x + seg.p1.screen.w, seg.p1.screen.y,
      seg.p2.screen.x + seg.p2.screen.w, seg.p2.screen.y,
      seg.p2.screen.x - seg.p2.screen.w, seg.p2.screen.y, c.road);
    if (c.lane) {
      for (const laneX of [-1 / 3, 1 / 3]) {
        polygon(ctx,
          seg.p1.screen.x + laneX * seg.p1.screen.w - l1 / 2, seg.p1.screen.y,
          seg.p1.screen.x + laneX * seg.p1.screen.w + l1 / 2, seg.p1.screen.y,
          seg.p2.screen.x + laneX * seg.p2.screen.w + l2 / 2, seg.p2.screen.y,
          seg.p2.screen.x + laneX * seg.p2.screen.w - l2 / 2, seg.p2.screen.y, c.lane);
      }
    }
    // Boost pads painted on the asphalt.
    for (const sprite of seg.sprites) {
      if (sprite.kind !== 'boostpad') continue;
      const pw1 = seg.p1.screen.w * 0.42;
      const pw2 = seg.p2.screen.w * 0.42;
      polygon(ctx, seg.p1.screen.x - pw1, seg.p1.screen.y, seg.p1.screen.x + pw1, seg.p1.screen.y,
        seg.p2.screen.x + pw2, seg.p2.screen.y, seg.p2.screen.x - pw2, seg.p2.screen.y, 'rgba(255,183,3,0.85)');
      polygon(ctx, seg.p1.screen.x - pw1 * 0.55, seg.p1.screen.y, seg.p1.screen.x, seg.p1.screen.y - (seg.p1.screen.y - seg.p2.screen.y) * 0.8,
        seg.p1.screen.x + pw1 * 0.55, seg.p1.screen.y, seg.p1.screen.x, seg.p1.screen.y, '#e4572e');
    }
    if (seg.fog > 0.02) {
      ctx.fillStyle = `rgba(255,190,150,${Math.min(0.38, seg.fog * 0.55)})`;
      ctx.fillRect(0, seg.p2.screen.y, VIEW_W, seg.p1.screen.y - seg.p2.screen.y);
    }
    clip = seg.p1.screen.y;
  }

  // Sprites, rival karts and projectiles, far to near, hill-clipped.
  for (let n = drawn.length - 1; n >= 0; n--) {
    const seg = drawn[n];
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, VIEW_W, seg.clip);
    ctx.clip();
    for (const sprite of seg.sprites) {
      if (sprite.kind !== 'boostpad') drawSprite(ctx, sprite, seg, time);
    }
    for (const proj of projectiles) {
      if (findSegment(track, proj.z).index !== seg.index) continue;
      const scale = seg.p1.screen.scale;
      const px = seg.p1.screen.x + (scale * proj.x * ROAD_W * VIEW_W) / 2;
      const pw = 620 * scale * VIEW_W / 2;
      if (proj.kind === 'orb') {
        const glow = ctx.createRadialGradient(px, seg.p1.screen.y - pw * 0.5, 1, px, seg.p1.screen.y - pw * 0.5, pw);
        glow.addColorStop(0, 'rgba(160,240,255,0.95)');
        glow.addColorStop(1, 'rgba(60,140,255,0)');
        ctx.fillStyle = glow;
        ctx.fillRect(px - pw, seg.p1.screen.y - pw * 1.5, pw * 2, pw * 2);
        ctx.fillStyle = '#caf0f8';
        ctx.beginPath(); ctx.arc(px, seg.p1.screen.y - pw * 0.5, pw * 0.34, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.fillStyle = 'rgba(30,10,50,0.85)';
        ctx.beginPath();
        ctx.ellipse(px, seg.p1.screen.y - pw * 0.06, pw * 0.62, pw * 0.2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(150,80,220,0.5)';
        ctx.beginPath();
        ctx.ellipse(px - pw * 0.2, seg.p1.screen.y - pw * 0.1, pw * 0.25, pw * 0.09, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    for (const rival of racers) {
      if (rival.isPlayer) continue;
      if (findSegment(track, rival.z).index !== seg.index) continue;
      const scale = seg.p1.screen.scale;
      const kx = seg.p1.screen.x + (scale * rival.x * ROAD_W * VIEW_W) / 2;
      const kw = 740 * scale * VIEW_W / 2;
      if (kw < 4) continue;
      drawKart(ctx, kx, seg.p1.screen.y, kw, rival.def, {
        steer: rival.steer,
        drift: rival.drift,
        boost: rival.boostTime > 0,
        spin: rival.spinTime > 0 ? time : 0,
        shield: rival.shieldTime > 0,
        name: rival.name,
      });
    }
    ctx.restore();
  }

  // Particles (drift sparks, boost streaks, confetti).
  for (const p of particles) {
    ctx.globalAlpha = Math.max(0, Math.min(1, p.life));
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
  }
  ctx.globalAlpha = 1;

  // The player's own kart, low and centred, leaning with the steering.
  const bounce = Math.sin(time * 31) * (player.speed / 12000) * 2.2;
  const kartW = 300;
  const kartX = VIEW_W / 2 + player.steer * 26;
  const kartY = VIEW_H - 26 + bounce;
  drawKart(ctx, kartX, kartY, kartW, player.def, {
    steer: player.steer,
    drift: player.drift,
    boost: player.boostTime > 0,
    spin: player.spinTime > 0 ? time : 0,
    shield: player.shieldTime > 0,
  });
  return { kartX, kartY, kartW };
}

// --- HUD ------------------------------------------------------------------

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(18,12,44,0.88)';
  roundRect(ctx, x, y, w, h, 14);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,209,102,0.55)';
  ctx.lineWidth = 2;
  ctx.stroke();
}

export function formatTime(sec) {
  if (sec === null || sec === undefined) return '--:--.-';
  const m = Math.floor(sec / 60);
  const s = sec - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

export function drawHud(ctx, view) {
  const { track, player, racers, raceTime, message, messageTime, muted } = view;
  const lap = lapOf(player, track.trackLength);
  const place = placeOf(racers, player);

  panel(ctx, 22, 20, 252, 104);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#ffd166';
  ctx.font = '900 44px "Trebuchet MS", sans-serif';
  ctx.fillText(`LAP ${lap}/${TOTAL_LAPS}`, 40, 68);
  ctx.fillStyle = '#fff8e6';
  ctx.font = '800 30px "Trebuchet MS", sans-serif';
  const suffix = ['st', 'nd', 'rd'][place - 1] || 'th';
  ctx.fillText(`${place}${suffix} of ${racers.length}`, 40, 108);

  panel(ctx, VIEW_W - 274, 20, 252, 104);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#fff8e6';
  ctx.font = '900 40px "Trebuchet MS", sans-serif';
  ctx.fillText(formatTime(raceTime), VIEW_W - 40, 68);
  ctx.fillStyle = '#ffd166';
  ctx.font = '800 28px "Trebuchet MS", sans-serif';
  ctx.fillText(`${Math.round(player.speed / 12000 * 118)} km/h`, VIEW_W - 40, 108);

  // Item slot.
  panel(ctx, VIEW_W - 196, VIEW_H - 196, 174, 174);
  ctx.textAlign = 'center';
  if (player.item) {
    const item = ITEMS[player.item];
    ctx.font = '76px "Trebuchet MS", sans-serif';
    ctx.fillText(item.icon, VIEW_W - 109, VIEW_H - 104);
    ctx.fillStyle = item.color;
    ctx.font = `900 ${item.name.length >= 13 ? 15 : 20}px "Trebuchet MS", sans-serif`;
    ctx.fillText(item.name.toUpperCase(), VIEW_W - 109, VIEW_H - 52);
    ctx.fillStyle = 'rgba(255,248,230,0.85)';
    ctx.font = '700 16px "Trebuchet MS", sans-serif';
    ctx.fillText('SPACE / click', VIEW_W - 109, VIEW_H - 30);
  } else {
    ctx.fillStyle = 'rgba(255,248,230,0.5)';
    ctx.font = '900 54px "Trebuchet MS", sans-serif';
    ctx.fillText('?', VIEW_W - 109, VIEW_H - 96);
    ctx.font = '700 17px "Trebuchet MS", sans-serif';
    ctx.fillText('grab a gift box', VIEW_W - 109, VIEW_H - 52);
  }

  // Drift charge meter.
  if (player.driftCharge > 0.05 || Math.abs(player.drift) > 0) {
    const charge = Math.min(1, player.driftCharge / 1.4);
    panel(ctx, VIEW_W / 2 - 150, 216, 300, 44);
    ctx.fillStyle = charge >= 1 ? '#f72585' : charge > 0.55 ? '#ffb703' : '#4cc9f0';
    roundRect(ctx, VIEW_W / 2 - 138, 228, 276 * charge, 20, 9);
    ctx.fill();
    ctx.fillStyle = '#fff8e6';
    ctx.font = '900 17px "Trebuchet MS", sans-serif';
    ctx.fillText(charge >= 1 ? 'DRIFT BOOST READY!' : 'DRIFTING…', VIEW_W / 2, 244);
  }

  drawMinimap(ctx, view);

  if (message && messageTime > 0) {
    ctx.globalAlpha = Math.min(1, messageTime);
    ctx.textAlign = 'center';
    ctx.font = '900 54px "Trebuchet MS", sans-serif';
    ctx.lineWidth = 10;
    ctx.strokeStyle = 'rgba(20,14,44,0.85)';
    ctx.strokeText(message, VIEW_W / 2, 196);
    ctx.fillStyle = '#ffd166';
    ctx.fillText(message, VIEW_W / 2, 196);
    ctx.globalAlpha = 1;
  }
  if (muted) {
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(255,248,230,0.75)';
    ctx.font = '700 17px "Trebuchet MS", sans-serif';
    ctx.fillText('muted (M)', VIEW_W - 30, 152);
  }
}

function drawMinimap(ctx, view) {
  const { track, player, racers } = view;
  if (!outlineCache) outlineCache = minimapOutline(track);
  const { pts, minX, maxX, minY, maxY } = outlineCache;
  const boxX = 22, boxY = VIEW_H - 238, boxW = 216, boxH = 216;
  panel(ctx, boxX, boxY, boxW, boxH);
  const scale = Math.min((boxW - 36) / (maxX - minX || 1), (boxH - 36) / (maxY - minY || 1));
  const toMap = (frac) => {
    const idx = Math.floor(frac * pts.length) % pts.length;
    const p = pts[(idx + pts.length) % pts.length];
    return [boxX + boxW / 2 + (p.x - (minX + maxX) / 2) * scale,
            boxY + boxH / 2 + (p.y - (minY + maxY) / 2) * scale];
  };
  ctx.strokeStyle = 'rgba(255,248,230,0.9)';
  ctx.lineWidth = 7;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  pts.forEach((p, i) => {
    const [mx, my] = [boxX + boxW / 2 + (p.x - (minX + maxX) / 2) * scale,
                      boxY + boxH / 2 + (p.y - (minY + maxY) / 2) * scale];
    if (i === 0) ctx.moveTo(mx, my); else ctx.lineTo(mx, my);
  });
  ctx.closePath();
  ctx.stroke();
  ctx.strokeStyle = '#43435c';
  ctx.lineWidth = 3.5;
  ctx.stroke();
  // Start line tick.
  const [sx, sy] = toMap(0);
  ctx.fillStyle = '#ffd166';
  ctx.fillRect(sx - 5, sy - 5, 10, 10);
  for (const racer of racers) {
    const frac = wrapZ(track, racer.z) / track.trackLength;
    const [mx, my] = toMap(frac);
    ctx.fillStyle = racer.def.body;
    ctx.strokeStyle = racer.isPlayer ? '#ffffff' : 'rgba(20,14,44,0.8)';
    ctx.lineWidth = racer.isPlayer ? 3 : 1.5;
    ctx.beginPath();
    ctx.arc(mx, my, racer.isPlayer ? 8 : 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(255,248,230,0.85)';
  ctx.font = '800 15px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('HARBOR CUP', boxX + 16, boxY + 26);
}

// --- overlays -------------------------------------------------------------

export function drawTitle(ctx, time) {
  ctx.fillStyle = 'rgba(16,10,40,0.42)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.font = '900 92px "Trebuchet MS", sans-serif';
  ctx.lineWidth = 14;
  ctx.strokeStyle = 'rgba(20,14,44,0.9)';
  ctx.strokeText('LANTERN DRIFT', VIEW_W / 2, 196);
  const grad = ctx.createLinearGradient(0, 120, 0, 210);
  grad.addColorStop(0, '#ffe8a3');
  grad.addColorStop(1, '#ff8c42');
  ctx.fillStyle = grad;
  ctx.fillText('LANTERN DRIFT', VIEW_W / 2, 196);
  ctx.font = '900 44px "Trebuchet MS", sans-serif';
  ctx.fillStyle = '#a8ecff';
  ctx.strokeText('— HARBOR CUP —', VIEW_W / 2, 256);
  ctx.fillText('— HARBOR CUP —', VIEW_W / 2, 256);
  ctx.font = '700 25px "Trebuchet MS", sans-serif';
  ctx.fillStyle = '#fff8e6';
  ctx.fillText('8 karts · 3 laps · gift-box items · drift to boost', VIEW_W / 2, 312);
  ctx.fillText('↑ accelerate   ← → steer   ↓ brake   SHIFT drift   SPACE item', VIEW_W / 2, 356);
  const pulse = 0.72 + 0.28 * Math.sin(time * 4);
  ctx.globalAlpha = pulse;
  ctx.font = '900 36px "Trebuchet MS", sans-serif';
  ctx.fillStyle = '#ffd166';
  ctx.fillText('PRESS ENTER OR CLICK TO RACE', VIEW_W / 2, 448);
  ctx.globalAlpha = 1;
}

export function drawCountdown(ctx, count) {
  ctx.textAlign = 'center';
  const label = count > 0 ? String(Math.ceil(count)) : 'GO!';
  ctx.font = '900 190px "Trebuchet MS", sans-serif';
  ctx.lineWidth = 22;
  ctx.strokeStyle = 'rgba(20,14,44,0.9)';
  ctx.strokeText(label, VIEW_W / 2, 400);
  ctx.fillStyle = count > 0 ? '#ffd166' : '#06d6a0';
  ctx.fillText(label, VIEW_W / 2, 400);
  // Start lights in their housing.
  panel(ctx, VIEW_W / 2 - 118, 132, 236, 76);
  for (let i = 0; i < 3; i++) {
    const lit = count > 0 ? (3 - Math.ceil(count)) > i : true;
    ctx.fillStyle = lit ? (count > 0 ? '#e4572e' : '#06d6a0') : 'rgba(70,60,110,0.9)';
    ctx.strokeStyle = 'rgba(255,248,230,0.8)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(VIEW_W / 2 - 72 + i * 72, 170, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
}

export function drawResults(ctx, view) {
  const { racers, raceTime } = view;
  const order = standings(racers);
  const playerPlace = placeOf(racers, view.player);
  ctx.fillStyle = 'rgba(16,10,40,0.58)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  panel(ctx, VIEW_W / 2 - 330, 92, 660, 560);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd166';
  ctx.font = '900 56px "Trebuchet MS", sans-serif';
  const headline = playerPlace === 1 ? '🏆 YOU WIN THE CUP!' : `FINISHED ${playerPlace}${['st', 'nd', 'rd'][playerPlace - 1] || 'th'}`;
  ctx.fillText(headline, VIEW_W / 2, 172);
  ctx.fillStyle = '#fff8e6';
  ctx.font = '700 24px "Trebuchet MS", sans-serif';
  ctx.fillText(`Your time ${formatTime(view.player.finishedAt ?? raceTime)} · 3 laps of the harbor`, VIEW_W / 2, 212);
  order.forEach((racer, i) => {
    const y = 268 + i * 44;
    if (racer.isPlayer) {
      ctx.fillStyle = 'rgba(255,209,102,0.22)';
      roundRect(ctx, VIEW_W / 2 - 292, y - 32, 584, 42, 10);
      ctx.fill();
    }
    ctx.fillStyle = racer.def.body;
    ctx.beginPath(); ctx.arc(VIEW_W / 2 - 248, y - 10, 13, 0, Math.PI * 2); ctx.fill();
    ctx.textAlign = 'left';
    ctx.fillStyle = '#fff8e6';
    ctx.font = '800 27px "Trebuchet MS", sans-serif';
    ctx.fillText(`${i + 1}.  ${racer.name}`, VIEW_W / 2 - 218, y);
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(255,248,230,0.85)';
    ctx.fillText(racer.finishedAt !== null ? formatTime(racer.finishedAt) : 'racing…', VIEW_W / 2 + 272, y);
    ctx.textAlign = 'center';
  });
  ctx.fillStyle = '#ffd166';
  ctx.font = '900 28px "Trebuchet MS", sans-serif';
  ctx.fillText('ENTER — race again', VIEW_W / 2, 628);
}
