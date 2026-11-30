// EMBERFALL — tuning constants. All my own values, written for this game.
export const CFG = {
  canvasW: 960,
  canvasH: 600,
  worldW: 2400,
  worldH: 1800,
  playerSpeed: 185,
  playerRadius: 16,
  dayLengthSec: 150, // one full day/night cycle
  winDays: 5, // survive this many nights -> win at dawn of day winDays+1
  hungerDrainPerSec: 0.55,
  starveHpPerSec: 2.5,
  fireHealPerSec: 2.0,
  wolfBiteDmg: 7,
  wolfBiteCooldown: 0.9,
  wolfHp: 45,
  wolfSpeed: 118,
  wolfAttackRange: 34,
  axeDamage: 25,
  axeRange: 78,
  axeArc: 1.9, // radians of swing arc
  axeCooldown: 0.45,
  gatherRange: 86,
  gatherTimeSec: 0.7,
  costs: {
    campfire: { wood: 4, stone: 2 },
    wall: { wood: 3 },
    spikes: { wood: 2, stone: 1 },
  },
  fireLightRadius: 250,
  fireSafeRadius: 185, // wolves will not step inside this of a lit fire
  spikeDamage: 20,
  berryHunger: 30,
  berryHeal: 5,
  shroomHunger: 12,
};

// Day-phase boundaries as fractions of the day (0 = dawn).
export const PHASES = [
  { from: 0.0, to: 0.58, key: 'day', label: '☀️ Daytime', dark: 0 },
  { from: 0.58, to: 0.72, key: 'dusk', label: '🌇 Dusk — get home!', dark: 0.35 },
  { from: 0.72, to: 1.0, key: 'night', label: '🌙 Night — wolves hunt', dark: 0.62 },
];

export function phaseAt(frac) {
  for (const p of PHASES) if (frac >= p.from && frac < p.to) return p;
  return PHASES[0];
}

// Smooth darkness 0..1 across the cycle: bright at noon, darkest at midnight.
export function darknessAt(frac) {
  if (frac < 0.5) return 0;
  if (frac < 0.62) return ((frac - 0.5) / 0.12) * 0.35;
  if (frac < 0.72) return 0.35 + ((frac - 0.62) / 0.1) * 0.27;
  if (frac < 0.9) return 0.62;
  return 0.62 - ((frac - 0.9) / 0.1) * 0.62; // dawn breaks
}
