// World generation + entities. The world is a meadow clearing ringed by forest,
// with a pond, scattered trees / rocks / berry bushes / mushrooms.
import { mulberry32, range, rangeInt } from './random.js';
import { CFG } from './config.js';

export function makeWorld(seed) {
  const rng = mulberry32(seed);
  const nodes = []; // gatherable nodes
  const decor = []; // grass tufts, flowers, pebbles
  const pond = { x: 1780, y: 420, rx: 220, ry: 130 };

  const farFromPond = (x, y, pad) => {
    const dx = (x - pond.x) / (pond.rx + pad), dy = (y - pond.y) / (pond.ry + pad);
    return dx * dx + dy * dy > 1;
  };
  const farFromSpawn = (x, y) => {
    const dx = x - CFG.worldW / 2, dy = y - CFG.worldH / 2;
    return dx * dx + dy * dy > 220 * 220;
  };
  const trySpot = (pad) => {
    for (let i = 0; i < 40; i++) {
      const x = range(rng, 90, CFG.worldW - 90), y = range(rng, 90, CFG.worldH - 90);
      if (farFromPond(x, y, pad) && farFromSpawn(x, y)) return { x, y };
    }
    return { x: range(rng, 200, CFG.worldW - 200), y: range(rng, 200, CFG.worldH - 200) };
  };

  // Ring of pines near the border so the world reads as a forest clearing.
  for (let i = 0; i < 46; i++) {
    const t = (i / 46) * Math.PI * 2;
    const rx = CFG.worldW / 2 - 60 + Math.cos(t) * (CFG.worldW / 2 - 40);
    const ry = CFG.worldH / 2 - 60 + Math.sin(t) * (CFG.worldH / 2 - 40);
    nodes.push({ kind: 'tree', x: rx + range(rng, -30, 30), y: ry + range(rng, -30, 30),
      charges: 3, maxCharges: 3, size: range(rng, 26, 40), sway: rng() * 6.28, id: nodes.length });
  }
  for (let i = 0; i < 26; i++) {
    const s = trySpot(40);
    nodes.push({ kind: 'tree', x: s.x, y: s.y, charges: 3, maxCharges: 3,
      size: range(rng, 22, 34), sway: rng() * 6.28, id: nodes.length });
  }
  for (let i = 0; i < 18; i++) {
    const s = trySpot(50);
    nodes.push({ kind: 'rock', x: s.x, y: s.y, charges: 3, maxCharges: 3,
      size: range(rng, 18, 28), sway: 0, id: nodes.length });
  }
  for (let i = 0; i < 16; i++) {
    const s = trySpot(40);
    nodes.push({ kind: 'bush', x: s.x, y: s.y, charges: 2, maxCharges: 2,
      size: range(rng, 16, 22), sway: rng() * 6.28, regrow: 0, id: nodes.length });
  }
  for (let i = 0; i < 14; i++) {
    const s = trySpot(30);
    nodes.push({ kind: 'shroom', x: s.x, y: s.y, charges: 1, maxCharges: 1,
      size: range(rng, 10, 14), sway: 0, regrow: 0, id: nodes.length });
  }
  for (let i = 0; i < 260; i++) {
    const x = range(rng, 40, CFG.worldW - 40), y = range(rng, 40, CFG.worldH - 40);
    if (!farFromPond(x, y, 0)) continue;
    decor.push({ kind: rangeInt(rng, 0, 9) < 7 ? 'grass' : 'flower', x, y,
      s: range(rng, 0.7, 1.4), hue: rangeInt(rng, 0, 3) });
  }
  return { nodes, decor, pond, rng };
}

export function makePlayer() {
  return {
    x: CFG.worldW / 2, y: CFG.worldH / 2 + 40,
    hp: 100, maxHp: 100, hunger: 100, maxHunger: 100,
    facing: 1, moving: false, walkPhase: 0,
    axeTimer: 0, axeCooldown: 0, swingAngle: 0,
    inv: { wood: 0, stone: 0, berry: 0, shroom: 0 },
    gatherTarget: null, gatherProgress: 0,
  };
}

export function makeWolf(x, y, day) {
  return {
    x, y, hp: CFG.wolfHp + (day - 1) * 8, maxHp: CFG.wolfHp + (day - 1) * 8,
    speed: CFG.wolfSpeed + Math.min(30, (day - 1) * 6),
    biteTimer: 0, hitFlash: 0, knockX: 0, knockY: 0, phase: Math.random() * 6.28,
    spikeCooldown: 0, state: 'hunt',
  };
}

// Spawn points at the world edges, away from the player.
export function edgeSpawn(rng, player) {
  for (let i = 0; i < 20; i++) {
    const side = Math.floor(rng() * 4);
    let x, y;
    if (side === 0) { x = rng() * CFG.worldW; y = 60; }
    else if (side === 1) { x = rng() * CFG.worldW; y = CFG.worldH - 60; }
    else if (side === 2) { x = 60; y = rng() * CFG.worldH; }
    else { x = CFG.worldW - 60; y = rng() * CFG.worldH; }
    const dx = x - player.x, dy = y - player.y;
    if (dx * dx + dy * dy > 500 * 500) return { x, y };
  }
  return { x: 80, y: 80 };
}

export function dist(ax, ay, bx, by) { return Math.hypot(ax - bx, ay - by); }
export function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
