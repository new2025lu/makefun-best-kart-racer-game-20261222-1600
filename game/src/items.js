// items.js — Harbor Cup pickups. Drive through a gift box to draw one;
// trailing racers draw stronger comebacks, the leader draws defence.

export const ITEMS = {
  boost:  { name: 'Lantern Boost', icon: '🏮', color: '#ffd166', blurb: 'A burst of lantern-light speed' },
  orb:    { name: 'Tide Orb',      icon: '🔮', color: '#4cc9f0', blurb: 'Hurls forward and spins the kart it catches' },
  ink:    { name: 'Ink Slick',     icon: '🖋️', color: '#7209b7', blurb: 'Dropped behind; whoever crosses it spins' },
  shield: { name: 'Shield Lantern', icon: '🛡️', color: '#06d6a0', blurb: 'One hit bounces off harmlessly' },
  triple: { name: 'Triple Lanterns', icon: '✨', color: '#f72585', blurb: 'Three boosts in a row' },
};

export function drawItem(place, fieldSize) {
  const roll = Math.random();
  if (place === 1) return roll < 0.55 ? 'ink' : roll < 0.85 ? 'shield' : 'boost';
  if (place <= 3) return roll < 0.4 ? 'boost' : roll < 0.7 ? 'orb' : roll < 0.88 ? 'ink' : 'shield';
  if (place >= fieldSize - 1) return roll < 0.45 ? 'triple' : roll < 0.8 ? 'boost' : 'orb';
  return roll < 0.45 ? 'boost' : roll < 0.75 ? 'orb' : roll < 0.9 ? 'shield' : 'triple';
}

// Projectiles and dropped hazards live in track space: a z position, a
// lateral x, and the racer who loosed them (who is immune to their own).
export function makeOrb(owner) {
  return { kind: 'orb', owner, z: owner.z + 500, total: owner.total + 500, x: owner.x, speed: 16500, life: 4 };
}

export function makeInk(owner) {
  return { kind: 'ink', owner, z: owner.z - 700, total: owner.total - 700, x: owner.x, speed: 0, life: 26 };
}

// Use a racer's held item. Returns a short event tag for sound/HUD, or null.
export function useItem(racer, world) {
  if (!racer.item || racer.spinTime > 0) return null;
  const item = racer.item;
  racer.item = null;
  if (item === 'boost') {
    racer.boostTime = Math.max(racer.boostTime, 1.6);
    return 'boost';
  }
  if (item === 'triple') {
    racer.boostTime = Math.max(racer.boostTime, 4.2);
    return 'boost';
  }
  if (item === 'shield') {
    racer.shieldTime = 14;
    return 'shield';
  }
  if (item === 'orb') {
    world.projectiles.push(makeOrb(racer));
    return 'orb';
  }
  if (item === 'ink') {
    world.projectiles.push(makeInk(racer));
    return 'ink';
  }
  return null;
}
