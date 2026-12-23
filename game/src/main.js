// main.js — Lantern Drift: Harbor Cup. Game state, input, kart physics,
// item pickups and hits, particles, and the ?shot= scenes used for the
// entry screenshots (real renders of this same code, posed mid-race).

import { buildTrack, findSegment, wrapZ, SEG_LEN } from './track.js';
import { makeField, driveRival, advance, spinOut, lapOf, placeOf, MAX_SPEED, TOTAL_LAPS } from './karts.js';
import { drawItem, useItem, ITEMS } from './items.js';
import { drawScene, drawHud, drawTitle, drawCountdown, drawResults, VIEW_W, VIEW_H } from './render.js';
import { HarborAudio } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const audio = new HarborAudio();
const track = buildTrack();

const keys = new Set();
let mouseDown = false;
let mouseX = VIEW_W / 2;

const game = {
  state: 'title',            // title | countdown | race | finished
  racers: [],
  player: null,
  projectiles: [],
  particles: [],
  raceTime: 0,
  countdown: 3.2,
  lastCountBeep: 4,
  time: 0,
  skyOffset: 0,
  hillOffset: 0,
  message: '',
  messageTime: 0,
  takenBoxes: new Map(),     // "seg:offset" -> respawn time
  bumpCooldown: 0,
  lastLap: 1,
  lastPlace: 8,
  finishTimer: 0,
  paused: false,
};

function say(text, seconds = 2.2) {
  game.message = text;
  game.messageTime = seconds;
  statusEl.textContent = text;
}

function resetRace() {
  game.racers = makeField();
  for (const racer of game.racers) racer.z = wrapZ(track, racer.z);
  game.player = game.racers.find((r) => r.isPlayer);
  game.projectiles = [];
  game.particles = [];
  game.raceTime = 0;
  game.countdown = 3.2;
  game.lastCountBeep = 4;
  game.takenBoxes.clear();
  game.lastLap = 1;
  game.lastPlace = 8;
  game.finishTimer = 0;
  game.message = '';
  game.messageTime = 0;
}

function startCountdown() {
  resetRace();
  game.state = 'countdown';
  audio.wake();
}

// --- input ----------------------------------------------------------------

const PREVENT = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space']);
window.addEventListener('keydown', (e) => {
  if (PREVENT.has(e.code)) e.preventDefault();
  audio.wake();
  if (e.repeat) return;
  keys.add(e.code);
  if (e.code === 'Enter') {
    if (game.state === 'title' || game.state === 'finished') startCountdown();
  }
  if (e.code === 'Space') fireItem();
  if (e.code === 'KeyM') say(audio.toggleMute() ? 'Sound off' : 'Sound on', 1.2);
  if (e.code === 'KeyP' && game.state === 'race') {
    game.paused = !game.paused;
    say(game.paused ? 'Paused — P to resume' : 'Go!', 1.4);
  }
  if (e.code === 'KeyR' && game.state !== 'title') startCountdown();
});
window.addEventListener('keyup', (e) => keys.delete(e.code));

canvas.addEventListener('pointerdown', (e) => {
  audio.wake();
  mouseDown = true;
  mouseX = e.offsetX * (VIEW_W / canvas.clientWidth);
  if (game.state === 'title' || game.state === 'finished') startCountdown();
  else if (game.state === 'race') fireItem();
});
window.addEventListener('pointerup', () => { mouseDown = false; });
canvas.addEventListener('pointermove', (e) => {
  mouseX = e.offsetX * (VIEW_W / canvas.clientWidth);
});

function fireItem() {
  if (game.state !== 'race' || !game.player) return;
  const used = useItem(game.player, game);
  if (!used) return;
  if (used === 'boost') { audio.boost(); say('🏮 Lantern Boost!', 1.1); }
  if (used === 'orb') { audio.orb(); say('🔮 Tide Orb away!', 1.1); }
  if (used === 'ink') { audio.ink(); say('🖋️ Ink Slick dropped!', 1.1); }
  if (used === 'shield') { audio.shield(); say('🛡️ Shield Lantern up!', 1.1); }
}

// --- player physics ---------------------------------------------------------

function drivePlayer(dt) {
  const p = game.player;
  const seg = findSegment(track, p.z);
  const speedRatio = p.speed / MAX_SPEED;
  const left = keys.has('ArrowLeft') || keys.has('KeyA');
  const right = keys.has('ArrowRight') || keys.has('KeyD');
  const up = keys.has('ArrowUp') || keys.has('KeyW') || mouseDown;
  const down = keys.has('ArrowDown') || keys.has('KeyS');
  const wantDrift = keys.has('ShiftLeft') || keys.has('ShiftRight') || keys.has('KeyX');

  let steerInput = (right ? 1 : 0) - (left ? 1 : 0);
  if (steerInput === 0 && mouseDown) {
    steerInput = Math.max(-1, Math.min(1, (mouseX - VIEW_W / 2) / 260));
  }
  p.steer += (steerInput - p.steer) * Math.min(1, dt * 10);

  if (p.spinTime > 0) {
    p.spinTime -= dt;
    p.speed = Math.max(0, p.speed - MAX_SPEED * 1.7 * dt);
    p.drift = 0;
    p.driftCharge = 0;
    return;
  }

  // Drift: hold Shift while steering at speed to slide and bank a boost.
  const canDrift = wantDrift && steerInput !== 0 && speedRatio > 0.42;
  if (canDrift) {
    if (p.drift === 0) p.drift = Math.sign(steerInput);
    p.driftCharge = Math.min(1.8, p.driftCharge + dt);
    spawnDriftSparks(p);
  } else if (p.drift !== 0) {
    if (p.driftCharge >= 1.35) {
      p.boostTime = Math.max(p.boostTime, 1.9);
      say('🔥 SUPER DRIFT BOOST!', 1.3);
      audio.boost();
    } else if (p.driftCharge >= 0.6) {
      p.boostTime = Math.max(p.boostTime, 1.0);
      say('💨 Drift boost!', 1.0);
      audio.boost();
    }
    p.drift = 0;
    p.driftCharge = 0;
  }

  const steerPower = (p.drift !== 0 ? 3.1 : 2.15) * Math.min(1, speedRatio * 1.6 + 0.12);
  p.x += p.steer * steerPower * dt * (p.drift !== 0 ? 1 : 1);
  // Centrifugal push throws you wide in bends; drifting resists it.
  p.x -= seg.curve * speedRatio * dt * (p.drift !== 0 ? 0.16 : 0.3);

  const offroad = Math.abs(p.x) > 1.02;
  let top = MAX_SPEED * (offroad ? 0.36 : 1);
  if (p.boostTime > 0) {
    p.boostTime -= dt;
    top = MAX_SPEED * 1.34;
    spawnBoostStreaks();
  }
  if (up) p.speed += MAX_SPEED * 0.5 * dt * (1 - Math.max(0, p.speed / top - 0.55));
  else p.speed -= MAX_SPEED * 0.32 * dt;
  if (down) p.speed -= MAX_SPEED * 1.15 * dt;
  if (offroad && p.speed > top) p.speed -= MAX_SPEED * 0.9 * dt;
  p.speed = Math.max(0, Math.min(p.speed, top + (p.boostTime > 0 ? 0 : MAX_SPEED * 0.02)));

  // Shore barriers.
  if (Math.abs(p.x) > 2.25) {
    p.x = Math.sign(p.x) * 2.25;
    if (p.speed > MAX_SPEED * 0.4 && game.bumpCooldown <= 0) {
      audio.bump();
      game.bumpCooldown = 0.5;
    }
    p.speed *= 1 - dt * 2.2;
  }
  p.shieldTime = Math.max(0, p.shieldTime - dt);
  game.bumpCooldown = Math.max(0, game.bumpCooldown - dt);
}

function spawnDriftSparks(p) {
  const tier = p.driftCharge >= 1.35 ? '#f72585' : p.driftCharge >= 0.6 ? '#ffb703' : '#4cc9f0';
  for (let i = 0; i < 3; i++) {
    game.particles.push({
      x: VIEW_W / 2 + (Math.random() - 0.5) * 240 - p.drift * 60,
      y: VIEW_H - 34 + Math.random() * 16,
      vx: -p.drift * (90 + Math.random() * 160),
      vy: -(40 + Math.random() * 110),
      size: 4 + Math.random() * 6,
      color: tier,
      life: 0.45 + Math.random() * 0.3,
    });
  }
}

function spawnBoostStreaks() {
  for (let i = 0; i < 2; i++) {
    game.particles.push({
      x: VIEW_W / 2 + (Math.random() - 0.5) * 180,
      y: VIEW_H - 60 + Math.random() * 50,
      vx: (Math.random() - 0.5) * 60,
      vy: 260 + Math.random() * 220,
      size: 3 + Math.random() * 5,
      color: Math.random() > 0.5 ? '#ffd166' : '#ff8c42',
      life: 0.35,
    });
  }
}

function spawnConfetti() {
  const colors = ['#e4572e', '#ffd166', '#2a9d8f', '#f72585', '#4cc9f0'];
  for (let i = 0; i < 130; i++) {
    game.particles.push({
      x: Math.random() * VIEW_W,
      y: -20 - Math.random() * 260,
      vx: (Math.random() - 0.5) * 70,
      vy: 130 + Math.random() * 170,
      size: 6 + Math.random() * 7,
      color: colors[i % colors.length],
      life: 2.6 + Math.random(),
    });
  }
}

// --- pickups, projectiles, collisions --------------------------------------

function checkPickups(racer) {
  const seg = findSegment(track, racer.z);
  for (const sprite of seg.sprites) {
    if (sprite.kind === 'itembox' && !racer.item && Math.abs(racer.x - sprite.offset) < 0.3) {
      const key = `${seg.index}:${sprite.offset}`;
      if ((game.takenBoxes.get(key) || 0) > game.raceTime) continue;
      game.takenBoxes.set(key, game.raceTime + 7);
      racer.item = drawItem(placeOf(game.racers, racer), game.racers.length);
      if (racer.isPlayer) {
        audio.pickup();
        say(`${ITEMS[racer.item].icon} ${ITEMS[racer.item].name} — SPACE to use`, 1.6);
      }
    }
    if (sprite.kind === 'boostpad' && Math.abs(racer.x) < 0.45) {
      if (racer.boostTime < 0.9) {
        racer.boostTime = 0.9;
        if (racer.isPlayer) { audio.boost(); say('⚡ Boost pad!', 0.9); }
      }
    }
  }
}

function updateProjectiles(dt) {
  for (const proj of game.projectiles) {
    proj.life -= dt;
    if (proj.kind === 'orb') {
      proj.total += proj.speed * dt;
      proj.z = wrapZ(track, proj.total);
      // The orb hunts the nearest kart ahead of it.
      let best = null;
      for (const racer of game.racers) {
        if (racer === proj.owner) continue;
        const ahead = racer.total - proj.total;
        if (ahead > 0 && ahead < 9000 && (!best || ahead < best.ahead)) best = { racer, ahead };
      }
      if (best) proj.x += Math.max(-dt * 2.4, Math.min(dt * 2.4, (best.racer.x - proj.x) * dt * 3));
    }
    for (const racer of game.racers) {
      if (racer === proj.owner || racer.spinTime > 0) continue;
      if (Math.abs(racer.total - proj.total) < 620 && Math.abs(racer.x - proj.x) < 0.36) {
        const spun = spinOut(racer);
        proj.life = 0;
        if (racer.isPlayer) {
          audio.hit();
          say(spun ? '💫 You spun out!' : '🛡️ Shield ate the hit!', 1.6);
        } else if (proj.owner.isPlayer) {
          audio.hit();
          say(spun ? `💫 ${racer.name} spun out!` : `🛡️ ${racer.name}'s shield held`, 1.6);
        }
        break;
      }
    }
  }
  game.projectiles = game.projectiles.filter((p) => p.life > 0);
}

function checkKartCollisions() {
  const p = game.player;
  for (const rival of game.racers) {
    if (rival.isPlayer) continue;
    const dz = rival.total - p.total;
    if (Math.abs(dz) < 720 && Math.abs(rival.x - p.x) < 0.34) {
      const push = Math.sign(p.x - rival.x || 1);
      p.x += push * 0.012;
      rival.x -= push * 0.008;
      if (dz > 0 && p.speed > rival.speed) p.speed = rival.speed * 0.985;
      if (game.bumpCooldown <= 0 && p.speed > MAX_SPEED * 0.35) {
        audio.bump();
        game.bumpCooldown = 0.45;
      }
    }
  }
}

// --- race flow --------------------------------------------------------------

function updateRace(dt) {
  game.raceTime += dt;
  drivePlayer(dt);
  for (const racer of game.racers) {
    if (!racer.isPlayer) {
      driveRival(racer, dt, {
        segment: findSegment(track, racer.z),
        playerTotal: game.player.total,
        time: game.time,
        onUseItem: (rival) => {
          const used = useItem(rival, game);
          if (used && Math.abs(rival.total - game.player.total) < 16000) {
            if (used === 'orb') audio.orb();
            if (used === 'ink') audio.ink();
          }
        },
      });
    }
    advance(racer, dt, track.trackLength, game.raceTime);
    checkPickups(racer);
  }
  updateProjectiles(dt);
  checkKartCollisions();

  const p = game.player;
  const lap = lapOf(p, track.trackLength);
  if (lap > game.lastLap && p.finishedAt === null) {
    game.lastLap = lap;
    audio.lap();
    say(lap === TOTAL_LAPS ? '🏁 FINAL LAP!' : `LAP ${lap}`, 2);
  }
  const place = placeOf(game.racers, p);
  if (place < game.lastPlace && game.raceTime > 4) say(`⬆️ ${place}${['st', 'nd', 'rd'][place - 1] || 'th'} place!`, 1.2);
  game.lastPlace = place;

  const seg = findSegment(track, p.z);
  game.skyOffset += seg.curve * (p.speed / MAX_SPEED) * dt * 14;
  game.hillOffset += seg.curve * (p.speed / MAX_SPEED) * dt * 30;
  audio.engine(p.speed / MAX_SPEED, p.drift !== 0, p.boostTime > 0);

  if (p.finishedAt !== null) {
    game.finishTimer += dt;
    if (game.finishTimer === dt) {
      spawnConfetti();
      audio.fanfare();
      say(place === 1 ? '🏆 YOU WIN THE HARBOR CUP!' : `🏁 Finished ${place}${['st', 'nd', 'rd'][place - 1] || 'th'}!`, 3);
    }
    if (game.finishTimer > 2.6) game.state = 'finished';
  }
}

function update(dt) {
  game.time += dt;
  game.messageTime = Math.max(0, game.messageTime - dt);
  for (const particle of game.particles) {
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
    particle.vy += (particle.color && particle.life > 1 ? 60 : 320) * dt;
    particle.life -= dt;
  }
  game.particles = game.particles.filter((p) => p.life > 0 && p.y < VIEW_H + 40);

  if (game.state === 'countdown') {
    game.countdown -= dt;
    const beep = Math.ceil(game.countdown);
    if (beep !== game.lastCountBeep && beep >= 0 && beep <= 3) {
      game.lastCountBeep = beep;
      audio.count(beep === 0);
    }
    if (game.countdown <= -0.7) {
      game.state = 'race';
      say('GO! 🏁', 1.2);
    }
  } else if (game.state === 'race' && !game.paused) {
    updateRace(dt);
  }
}

function render() {
  const view = {
    track,
    player: game.player,
    racers: game.racers,
    projectiles: game.projectiles,
    particles: game.particles,
    time: game.time,
    skyOffset: game.skyOffset,
    hillOffset: game.hillOffset,
    raceTime: game.raceTime,
    message: game.message,
    messageTime: game.messageTime,
    muted: audio.muted,
  };
  drawScene(ctx, view);
  if (game.state === 'title') drawTitle(ctx, game.time);
  else if (game.state === 'countdown') {
    drawHud(ctx, view);
    drawCountdown(ctx, game.countdown);
  } else if (game.state === 'race') drawHud(ctx, view);
  else if (game.state === 'finished') {
    drawHud(ctx, view);
    drawResults(ctx, view);
  }
}

// --- screenshot scenes --------------------------------------------------------
// ?shot=grid|race|drift|finish poses the real game for the entry photos.

function poseAt(racer, segmentIndex, x, speedRatio, lap = 1) {
  racer.total = (lap - 1) * track.trackLength + segmentIndex * SEG_LEN;
  racer.z = wrapZ(track, racer.total);
  racer.x = x;
  racer.speed = MAX_SPEED * speedRatio;
}

function setupShot(name) {
  resetRace();
  const p = game.player;
  const rivals = game.racers.filter((r) => !r.isPlayer);
  if (name === 'grid') {
    game.state = 'countdown';
    game.countdown = 2.4;
    game.raceTime = 0;
  } else if (name === 'race') {
    game.state = 'race';
    game.raceTime = 54.6;
    poseAt(p, 330, -0.18, 1.3, 2);
    p.boostTime = 1.2;
    p.item = 'orb';
    const spots = [[352, 0.42], [358, -0.45], [366, 0.08], [322, 0.55], [316, -0.6], [376, -0.2], [310, 0.15]];
    rivals.forEach((r, i) => poseAt(r, spots[i][0], spots[i][1], 0.92, 2));
    game.projectiles.push({ kind: 'ink', owner: rivals[0], z: wrapZ(track, 338 * SEG_LEN), total: track.trackLength + 338 * SEG_LEN, x: 0.42, speed: 0, life: 20 });
    say('🏮 Lantern Boost!', 2);
  } else if (name === 'drift') {
    game.state = 'race';
    game.raceTime = 58.7;
    poseAt(p, 326, 0.34, 0.94, 1);
    p.steer = 1;
    p.drift = 1;
    p.driftCharge = 1.5;
    p.item = 'boost';
    const spots = [[338, -0.4], [344, 0.45], [318, -0.55], [312, 0.2], [352, -0.15], [306, -0.3], [360, 0.5]];
    rivals.forEach((r, i) => poseAt(r, spots[i][0], spots[i][1], 0.9, 1));
    for (let i = 0; i < 46; i++) spawnDriftSparks(p);
    say('🔥 SUPER DRIFT BOOST READY!', 2);
  } else if (name === 'finish') {
    game.state = 'finished';
    game.raceTime = 167.3;
    poseAt(p, 6, 0, 0.55, 3);
    p.total = TOTAL_LAPS * track.trackLength + 1200;
    p.finishedAt = 167.3;
    const gaps = [2.4, 5.1, 7.8, 11.2, 14.6, 18.9, 23.4];
    rivals.forEach((r, i) => {
      poseAt(r, 640 - i * 9, (i % 2 ? 0.45 : -0.45), 0.8, 3);
      r.total = TOTAL_LAPS * track.trackLength - gaps[i] * 5200;
      r.finishedAt = 167.3 + gaps[i];
    });
    spawnConfetti();
    for (const particle of game.particles) particle.y += 180 + Math.random() * 320;
  }
  game.lastLap = lapOf(p, track.trackLength);
  game.lastPlace = placeOf(game.racers, p);
}

const shot = new URLSearchParams(location.search).get('shot');
if (shot) setupShot(shot);
else {
  resetRace();
  game.state = 'title';
}

// Fixed-step simulation so physics is frame-rate independent.
let last = performance.now();
let accumulator = 0;
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  accumulator += dt;
  const step = 1 / 120;
  while (accumulator >= step) {
    if (!shot) update(step);
    else {
      game.time += step;
      game.messageTime = Math.max(0, game.messageTime - step);
    }
    accumulator -= step;
  }
  render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Small handle for automated play-testing in a headless browser.
window.__lanternDrift = { game, track, startCountdown, fireItem };
