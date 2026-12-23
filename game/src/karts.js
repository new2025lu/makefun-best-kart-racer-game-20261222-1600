// karts.js — the eight racers of the Harbor Cup: who they are, how the
// rivals drive, and how a kart's speed, drift and spin are simulated.

export const RACERS = [
  { name: 'YOU',        body: '#e4572e', trim: '#ffd166', helmet: '#f4f1e6', skill: 1.0 },
  { name: 'Mina',       body: '#2a9d8f', trim: '#e9f5db', helmet: '#264653', skill: 0.985 },
  { name: 'Captain Bo', body: '#4361ee', trim: '#caf0f8', helmet: '#ffd166', skill: 0.975 },
  { name: 'Pip',        body: '#f72585', trim: '#ffe5ec', helmet: '#3a0ca3', skill: 0.965 },
  { name: 'Old Ferran', body: '#7209b7', trim: '#ffd166', helmet: '#f4f1e6', skill: 0.955 },
  { name: 'Suki',       body: '#ffb703', trim: '#023047', helmet: '#e4572e', skill: 0.95 },
  { name: 'Noor',       body: '#06d6a0', trim: '#073b4c', helmet: '#f4f1e6', skill: 0.94 },
  { name: 'Bram',       body: '#8d6e63', trim: '#ffe0b2', helmet: '#37474f', skill: 0.93 },
];

export const MAX_SPEED = 12000;      // world units per second
export const TOTAL_LAPS = 3;

export function makeRacer(def, gridSlot, isPlayer) {
  // Two-column starting grid, player at the back for a proper comeback.
  const row = Math.floor(gridSlot / 2);
  const col = gridSlot % 2 === 0 ? -0.42 : 0.42;
  return {
    def,
    isPlayer,
    name: def.name,
    z: -row * 1500 - 700 - (isPlayer ? 500 : 0),   // behind the line, wraps
    total: -row * 1500 - 700 - (isPlayer ? 500 : 0), // lifetime progress
    x: col,
    speed: 0,
    steer: 0,
    drift: 0,                      // -1..1 while sliding
    driftCharge: 0,                // seconds of drift banked
    boostTime: 0,
    spinTime: 0,
    shieldTime: 0,
    item: null,
    itemCooldown: 0,
    finishedAt: null,
    lanePhase: gridSlot * 1.7,
    wobble: 0,
  };
}

export function makeField() {
  // Rivals fill grid slots 0..6, the player starts 8th in slot 7.
  const racers = [];
  for (let i = 1; i < RACERS.length; i++) racers.push(makeRacer(RACERS[i], i - 1, false));
  racers.push(makeRacer(RACERS[0], 7, true));
  return racers;
}

export function lapOf(racer, trackLength) {
  return Math.min(TOTAL_LAPS, Math.max(1, Math.floor(racer.total / trackLength) + 1));
}

export function placeOf(racers, racer) {
  let place = 1;
  for (const other of racers) {
    if (other !== racer && other.total > racer.total) place++;
  }
  return place;
}

export function standings(racers) {
  return [...racers].sort((a, b) => b.total - a.total);
}

// One rival's driving for a frame: chase a racing line, ease off for bends,
// rubber-band a little so the pack stays a race, and use items sometimes.
export function driveRival(rival, dt, ctx) {
  const { segment, playerTotal, time, onUseItem } = ctx;
  if (rival.spinTime > 0) {
    rival.spinTime -= dt;
    rival.speed = Math.max(0, rival.speed - MAX_SPEED * 1.6 * dt);
    return;
  }
  const bend = Math.abs(segment.curve);
  let target = MAX_SPEED * rival.def.skill * (1 - Math.min(0.34, bend * 0.055));
  const gap = rival.total - playerTotal;
  if (gap > 26000) target *= 0.94;        // leaders ease off a touch
  if (gap < -26000) target *= 1.045;      // stragglers find pace
  if (rival.boostTime > 0) {
    rival.boostTime -= dt;
    target = MAX_SPEED * 1.32;
  }
  const accel = rival.speed < target ? MAX_SPEED * 0.42 : MAX_SPEED * 1.1;
  rival.speed += Math.sign(target - rival.speed) * Math.min(Math.abs(target - rival.speed), accel * dt);

  // Racing line: drift toward the inside of the bend, plus a personal sway.
  const inside = -Math.sign(segment.curve) * Math.min(0.62, bend * 0.16);
  const sway = Math.sin(time * 0.35 + rival.lanePhase) * 0.3;
  const wanted = inside + sway;
  rival.x += Math.max(-dt * 0.9, Math.min(dt * 0.9, (wanted - rival.x) * dt * 1.6));
  rival.steer = Math.max(-1, Math.min(1, (wanted - rival.x) * 2));
  rival.drift = bend > 2.4 && rival.speed > MAX_SPEED * 0.72 ? Math.sign(segment.curve) : 0;

  if (rival.item && rival.itemCooldown <= 0 && Math.random() < dt * 0.25) {
    onUseItem(rival);
    rival.itemCooldown = 6;
  }
  rival.itemCooldown = Math.max(0, rival.itemCooldown - dt);
  rival.shieldTime = Math.max(0, rival.shieldTime - dt);
}

// Advance any kart along the track and settle its lap/finish state.
export function advance(racer, dt, trackLength, raceTime) {
  const dz = racer.speed * dt;
  racer.z += dz;
  racer.total += dz;
  if (racer.z >= trackLength) racer.z -= trackLength;
  if (racer.finishedAt === null && racer.total >= TOTAL_LAPS * trackLength) {
    racer.finishedAt = raceTime;
  }
}

export function spinOut(racer) {
  if (racer.shieldTime > 0) {
    racer.shieldTime = 0;
    return false;               // the shield lantern ate the hit
  }
  racer.spinTime = 1.15;
  racer.driftCharge = 0;
  return true;
}
