// EMBERFALL — game state, loop, combat, gathering, building, HUD.
// Original game, written for the make.fun best-survival-game bounty.
import { CFG, phaseAt, darknessAt } from './config.js';
import { hashSeed } from './random.js';
import { makeWorld, makePlayer, makeWolf, edgeSpawn, dist, clamp } from './world.js';
import { Renderer } from './render.js';
import { Input } from './input.js';
import { Sfx } from './audio.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const SEED = hashSeed(params.get('seed') || 'emberfall-1');

const canvas = $('game');
const renderer = new Renderer(canvas);
const input = new Input(canvas);
const sfx = new Sfx();

const game = {
  state: 'title', // title | play | pause | over | win
  world: null,
  player: null,
  wolves: [],
  buildings: [],
  particles: [],
  day: 1,
  timeFrac: 0.12, // 0..1 within the current day
  timeSec: 0,
  elapsed: 0,
  buildSel: null, // 'campfire' | 'wall' | 'spikes' | null
  kills: 0,
  gathered: 0,
  built: 0,
  nightSpawned: false,
  toastTimer: 0,
  invOpen: false,
  endReason: '',
};

function newRun(seed) {
  game.world = makeWorld(seed);
  game.player = makePlayer();
  game.wolves = [];
  game.buildings = [];
  game.particles = [];
  game.day = 1;
  game.timeFrac = 0.12;
  game.timeSec = 0;
  game.elapsed = 0;
  game.buildSel = null;
  game.kills = 0; game.gathered = 0; game.built = 0;
  game.nightSpawned = false;
  game.invOpen = false;
  game.endReason = '';
  $('inv-overlay').classList.add('hidden');
  setObjective('☀️ Gather wood, stone and berries before nightfall.');
}

function toast(msg, sec) {
  const el = $('toast');
  el.textContent = msg;
  el.style.opacity = '1';
  game.toastTimer = sec || 2.6;
}

function setObjective(msg) { $('objective').textContent = msg; }

function startGame() {
  sfx.ensure(); sfx.click();
  newRun(SEED + game.day * 0 + 0); // same seed every run: same world, fair replays
  game.state = 'play';
  $('title-screen').classList.add('hidden');
  $('end-screen').classList.add('hidden');
  $('pause-screen').classList.add('hidden');
  toast('Day 1 — gather before dark!', 3);
}

function endGame(won, reason) {
  game.state = won ? 'win' : 'over';
  game.endReason = reason;
  $('end-title').textContent = won ? '🌅 YOU SURVIVED — EMBERFALL!' : '🌙 THE FOREST KEEPS YOU';
  $('stats').innerHTML =
    `Days survived: <b>${won ? CFG.winDays : game.day - 1}</b> &nbsp;·&nbsp; Nights: <b>${won ? CFG.winDays : Math.max(0, game.day - 1)}</b><br>` +
    `Wolves driven off: <b>${game.kills}</b> &nbsp;·&nbsp; Resources gathered: <b>${game.gathered}</b><br>` +
    `Things built: <b>${game.built}</b> &nbsp;·&nbsp; ${reason}`;
  $('end-screen').classList.remove('hidden');
  if (won) sfx.win(); else sfx.lose();
}

// ---------- helpers ----------
function nearestNode(x, y, maxD) {
  let best = null, bd = maxD;
  for (const n of game.world.nodes) {
    if (n.charges <= 0) continue;
    const d = dist(x, y, n.x, n.y);
    if (d < bd) { bd = d; best = n; }
  }
  return best;
}

function canAfford(kind) {
  const c = CFG.costs[kind];
  if (!c) return false;
  const inv = game.player.inv;
  return Object.entries(c).every(([k, v]) => inv[k] >= v);
}

function payCost(kind) {
  const c = CFG.costs[kind];
  for (const [k, v] of Object.entries(c)) game.player.inv[k] -= v;
}

game.canPlace = function (kind, x, y) {
  if (x < 50 || x > CFG.worldW - 50 || y < 50 || y > CFG.worldH - 50) return false;
  const p = game.world.pond;
  const dx = (x - p.x) / (p.rx + 20), dy = (y - p.y) / (p.ry + 20);
  if (dx * dx + dy * dy < 1) return false;
  if (dist(x, y, game.player.x, game.player.y) < 44) return false;
  for (const b of game.buildings) if (dist(x, y, b.x, b.y) < 56) return false;
  for (const n of game.world.nodes) {
    if (n.charges <= 0) continue;
    if (dist(x, y, n.x, n.y) < n.size + 26) return false;
  }
  return canAfford(kind);
};

function placeBuild(kind, x, y) {
  if (!game.canPlace(kind, x, y)) { toast('Cannot build here', 1.2); return; }
  payCost(kind);
  game.buildings.push({ kind, x, y, id: game.buildings.length });
  game.built++;
  sfx.craft();
  burst(x, y, 10, '#ffd23e', 3);
  toast(kind === 'campfire' ? '🔥 Campfire lit — wolves fear the light!' :
    kind === 'wall' ? '🪵 Wall raised!' : '⚠️ Spikes set!', 1.8);
  if (!canAfford(kind)) game.buildSel = null;
  syncHotbar();
}

function burst(x, y, n, color, size) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * 6.29, s = 30 + Math.random() * 70;
    game.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 20,
      life: 0.5 + Math.random() * 0.4, maxLife: 0.9, size: (size || 3) * (0.6 + Math.random() * 0.8), color });
  }
}

function gatherYield(node) {
  const p = game.player;
  if (node.kind === 'tree') { p.inv.wood += 2; burst(node.x, node.y - 10, 8, '#7ec850', 3); }
  if (node.kind === 'rock') { p.inv.stone += 2; burst(node.x, node.y - 6, 8, '#b9bec7', 3); }
  if (node.kind === 'bush') { p.inv.berry += 2; burst(node.x, node.y - 8, 8, '#e14b6d', 3); }
  if (node.kind === 'shroom') { p.inv.shroom += 1; burst(node.x, node.y - 6, 6, '#e8ddc0', 3); }
  node.charges--;
  game.gathered++;
  if ((node.kind === 'bush' || node.kind === 'shroom') && node.charges === 0) node.regrow = 45;
  sfx.pickup();
}

function swingAxe(angle) {
  const p = game.player;
  if (p.axeCooldown > 0) return;
  p.axeCooldown = CFG.axeCooldown;
  p.axeTimer = 0.22;
  p.swingAngle = angle;
  sfx.swing();
  for (const w of game.wolves) {
    const d = dist(p.x, p.y, w.x, w.y);
    if (d > CFG.axeRange) continue;
    const a = Math.atan2(w.y - p.y, w.x - p.x);
    let diff = Math.abs(a - angle);
    if (diff > Math.PI) diff = 2 * Math.PI - diff;
    if (diff < CFG.axeArc / 2 + 0.35) {
      w.hp -= CFG.axeDamage;
      w.hitFlash = 0.18;
      const ka = Math.atan2(w.y - p.y, w.x - p.x);
      w.knockX = Math.cos(ka) * 260; w.knockY = Math.sin(ka) * 260;
      burst(w.x, w.y, 8, '#ff5a4a', 3);
      if (w.hp <= 0) {
        game.kills++;
        sfx.wolfDie();
        toast('🐺 Wolf driven off!', 1.5);
      }
    }
  }
  game.wolves = game.wolves.filter((w) => w.hp > 0);
}

function eatFood() {
  const p = game.player;
  if (p.inv.berry > 0) {
    p.inv.berry--;
    p.hunger = clamp(p.hunger + CFG.berryHunger, 0, p.maxHunger);
    p.hp = clamp(p.hp + CFG.berryHeal, 0, p.maxHp);
    sfx.eat(); toast('🫐 Ate berries (+30 hunger, +5 health)', 1.6);
  } else if (p.inv.shroom > 0) {
    p.inv.shroom--;
    p.hunger = clamp(p.hunger + CFG.shroomHunger, 0, p.maxHunger);
    sfx.eat(); toast('🍄 Ate a mushroom (+12 hunger)', 1.6);
  } else {
    toast('Nothing to eat — pick berries first!', 1.6);
  }
  syncHud();
}

function spawnNightWolves() {
  const n = Math.min(5, 1 + game.day);
  for (let i = 0; i < n; i++) {
    const s = edgeSpawn(Math.random, game.player);
    game.wolves.push(makeWolf(s.x, s.y, game.day));
  }
  sfx.growl();
  toast(`🐺 ${n} ${n === 1 ? 'wolf' : 'wolves'} stalk out of the dark!`, 3);
  setObjective('🌙 Night — stay near your campfire and fight!');
  $('wolves').textContent = `🐺 ${game.wolves.length} ${game.wolves.length === 1 ? 'wolf' : 'wolves'} hunting`;
}

// ---------- update ----------
function update(dt) {
  const p = game.player;
  game.timeSec += dt;
  game.elapsed += dt;
  const prevFrac = game.timeFrac;
  game.timeFrac += dt / CFG.dayLengthSec;

  if (game.timeFrac >= 1) {
    game.timeFrac -= 1;
    game.day++;
    game.nightSpawned = false;
    const retreated = game.wolves.length;
    if (retreated > 0) game.wolves = [];
    $('wolves').textContent = '';
    if (game.day > CFG.winDays) { endGame(true, 'Five dawns. The forest lets you go.'); return; }
    sfx.dawn();
    toast(retreated > 0
      ? `☀️ Day ${game.day} — dawn breaks, ${retreated} ${retreated === 1 ? 'wolf retreats' : 'wolves retreat'}!`
      : `☀️ Day ${game.day} — you survived the night!`, 3);
    setObjective('☀️ Gather wood, stone and berries before nightfall.');
  }
  const phase = phaseAt(game.timeFrac);
  if (phase.key === 'dusk' && phaseAt(prevFrac).key === 'day') { sfx.dusk(); toast('🌇 Dusk — night is coming. Get to your fire!', 3); }
  if (phase.key === 'night' && !game.nightSpawned) { game.nightSpawned = true; spawnNightWolves(); }

  // --- movement ---
  const ax = input.axis();
  p.moving = ax.x !== 0 || ax.y !== 0;
  if (p.moving) {
    p.x += ax.x * CFG.playerSpeed * dt;
    p.y += ax.y * CFG.playerSpeed * dt;
    if (ax.x !== 0) p.facing = ax.x > 0 ? 1 : -1;
    p.walkPhase += dt * 11;
    p.gatherTarget = null; p.gatherProgress = 0;
  }
  p.x = clamp(p.x, 24, CFG.worldW - 24);
  p.y = clamp(p.y, 24, CFG.worldH - 24);
  // pond blocks
  {
    const pd = game.world.pond;
    const ex = (p.x - pd.x) / pd.rx, ey = (p.y - pd.y) / pd.ry;
    const q = ex * ex + ey * ey;
    if (q < 1) {
      const s = 1 / Math.sqrt(q || 1);
      p.x = pd.x + ex * s * (pd.rx + 18);
      p.y = pd.y + ey * s * (pd.ry + 18);
    }
  }
  // solid nodes block
  for (const n of game.world.nodes) {
    if (n.charges <= 0 || (n.kind !== 'tree' && n.kind !== 'rock')) continue;
    const d = dist(p.x, p.y, n.x, n.y);
    const min = n.size * 0.55 + CFG.playerRadius;
    if (d < min && d > 0.01) {
      p.x = n.x + ((p.x - n.x) / d) * min;
      p.y = n.y + ((p.y - n.y) / d) * min;
    }
  }
  // walls block
  for (const b of game.buildings) {
    if (b.kind !== 'wall') continue;
    const d = dist(p.x, p.y, b.x, b.y - 12);
    if (d < 30 + CFG.playerRadius && d > 0.01) {
      p.x = b.x + ((p.x - b.x) / d) * (30 + CFG.playerRadius);
      p.y = (b.y - 12) + ((p.y - (b.y - 12)) / d) * (30 + CFG.playerRadius);
    }
  }

  // --- hunger / health ---
  p.hunger = Math.max(0, p.hunger - CFG.hungerDrainPerSec * dt);
  if (p.hunger <= 0) p.hp -= CFG.starveHpPerSec * dt;
  const nearFire = game.buildings.some((b) => b.kind === 'campfire' && dist(p.x, p.y, b.x, b.y) < 130);
  if (nearFire && phase.key === 'night' && p.hp < p.maxHp) p.hp = Math.min(p.maxHp, p.hp + CFG.fireHealPerSec * dt);
  if (p.hp <= 0) { p.hp = 0; endGame(false, p.hunger <= 0 ? 'Hunger took you in the dark.' : 'The wolves were faster.'); return; }

  // --- regrow ---
  for (const n of game.world.nodes) {
    if ((n.kind === 'bush' || n.kind === 'shroom') && n.charges === 0) {
      n.regrow -= dt;
      if (n.regrow <= 0) n.charges = n.maxCharges;
    }
  }

  // --- gather channel ---
  if (p.gatherTarget) {
    const n = p.gatherTarget;
    if (n.charges <= 0 || dist(p.x, p.y, n.x, n.y) > CFG.gatherRange + 10) {
      p.gatherTarget = null; p.gatherProgress = 0;
    } else {
      p.gatherProgress += dt / CFG.gatherTimeSec;
      if (Math.random() < dt * 6) sfx.chop();
      if (p.gatherProgress >= 1) {
        gatherYield(n);
        p.gatherProgress = 0;
        if (n.charges <= 0) p.gatherTarget = null;
      }
    }
  }

  // --- axe timers ---
  p.axeCooldown = Math.max(0, p.axeCooldown - dt);
  p.axeTimer = Math.max(0, p.axeTimer - dt);

  // --- wolves ---
  for (const w of game.wolves) {
    w.hitFlash = Math.max(0, w.hitFlash - dt);
    w.biteTimer = Math.max(0, w.biteTimer - dt);
    w.spikeCooldown = Math.max(0, w.spikeCooldown - dt);
    w.x += w.knockX * dt; w.y += w.knockY * dt;
    w.knockX *= 0.86; w.knockY *= 0.86;
    const d = dist(w.x, w.y, p.x, p.y);
    w.dirX = p.x >= w.x ? 1 : -1;
    // fire keeps wolves out
    let repelled = false;
    for (const b of game.buildings) {
      if (b.kind !== 'campfire') continue;
      const fd = dist(w.x, w.y, b.x, b.y);
      if (fd < CFG.fireSafeRadius) {
        repelled = true;
        const a = Math.atan2(w.y - b.y, w.x - b.x);
        w.x += Math.cos(a) * w.speed * 0.7 * dt;
        w.y += Math.sin(a) * w.speed * 0.7 * dt;
      }
    }
    if (!repelled) {
      if (d > CFG.wolfAttackRange) {
        const a = Math.atan2(p.y - w.y, p.x - w.x);
        w.x += Math.cos(a) * w.speed * dt;
        w.y += Math.sin(a) * w.speed * dt;
      } else if (w.biteTimer <= 0) {
        w.biteTimer = CFG.wolfBiteCooldown;
        p.hp -= CFG.wolfBiteDmg;
        sfx.hurt();
        burst(p.x, p.y, 6, '#ff5a4a', 3);
        toast('🐺 A wolf bites you! (-7 health)', 1.4);
        if (p.hp <= 0) { p.hp = 0; endGame(false, 'The wolves were faster.'); return; }
      }
    }
    // walls block wolves
    for (const b of game.buildings) {
      if (b.kind !== 'wall') continue;
      const wd = dist(w.x, w.y, b.x, b.y - 12);
      if (wd < 30 + 12 && wd > 0.01) {
        w.x = b.x + ((w.x - b.x) / wd) * 42;
        w.y = (b.y - 12) + ((w.y - (b.y - 12)) / wd) * 42;
      }
    }
    // spikes hurt wolves
    for (const b of game.buildings) {
      if (b.kind !== 'spikes') continue;
      if (dist(w.x, w.y, b.x, b.y) < 26 && w.spikeCooldown <= 0) {
        w.spikeCooldown = 0.8;
        w.hp -= CFG.spikeDamage;
        w.hitFlash = 0.2;
        const a = Math.atan2(w.y - b.y, w.x - b.x);
        w.knockX = Math.cos(a) * 300; w.knockY = Math.sin(a) * 300;
        burst(w.x, w.y, 8, '#ff5a4a', 3);
        if (w.hp <= 0) { game.kills++; sfx.wolfDie(); }
      }
    }
    w.x = clamp(w.x, 20, CFG.worldW - 20);
    w.y = clamp(w.y, 20, CFG.worldH - 20);
  }
  game.wolves = game.wolves.filter((w) => w.hp > 0);
  if (phase.key === 'night') $('wolves').textContent = `🐺 ${game.wolves.length} ${game.wolves.length === 1 ? 'wolf' : 'wolves'} hunting`;

  // --- campfire embers ---
  if (Math.random() < dt * 6) {
    for (const b of game.buildings) {
      if (b.kind !== 'campfire') continue;
      game.particles.push({ x: b.x + (Math.random() - 0.5) * 14, y: b.y - 6,
        vx: (Math.random() - 0.5) * 12, vy: -30 - Math.random() * 30,
        life: 0.9, maxLife: 0.9, size: 2 + Math.random() * 2, color: Math.random() < 0.5 ? '#ffb63d' : '#ff7a2a' });
    }
  }
  // --- particles ---
  for (const pt of game.particles) { pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.life -= dt; }
  game.particles = game.particles.filter((pt) => pt.life > 0);

  // --- toast fade ---
  if (game.toastTimer > 0) {
    game.toastTimer -= dt;
    if (game.toastTimer <= 0) $('toast').style.opacity = '0';
  }

  handleInput();
  syncHud();
}

function handleInput() {
  const p = game.player;
  // build selection
  if (input.wasPressed('1')) { game.buildSel = game.buildSel === 'campfire' ? null : 'campfire'; sfx.click(); syncHotbar(); }
  if (input.wasPressed('2')) { game.buildSel = game.buildSel === 'wall' ? null : 'wall'; sfx.click(); syncHotbar(); }
  if (input.wasPressed('3')) { game.buildSel = game.buildSel === 'spikes' ? null : 'spikes'; sfx.click(); syncHotbar(); }
  if (input.wasPressed('q')) eatFood();
  if (input.wasPressed('e')) {
    const n = nearestNode(p.x, p.y, CFG.gatherRange);
    if (n) { p.gatherTarget = n; p.gatherProgress = 0; }
  }
  if (input.wasPressed('i') || input.wasPressed('Tab')) {
    game.invOpen = !game.invOpen;
    $('inv-overlay').classList.toggle('hidden', !game.invOpen);
    syncInvOverlay();
  }
  if (input.wasPressed(' ')) {
    const w = renderer.toWorld(input.mouseX, input.mouseY);
    swingAxe(Math.atan2(w.y - p.y, w.x - p.x));
  }
  const click = input.consumeClick();
  if (click) {
    const w = renderer.toWorld(click.x, click.y);
    if (game.buildSel) { placeBuild(game.buildSel, w.x, w.y); return; }
    // A wolf close by beats gathering: a click swings the axe at danger.
    const nearWolf = game.wolves.find((wolf) => dist(p.x, p.y, wolf.x, wolf.y) < 110);
    if (nearWolf) { swingAxe(Math.atan2(w.y - p.y, w.x - p.x)); return; }
    const n = nearestNode(w.x, w.y, 40);
    if (n && dist(p.x, p.y, n.x, n.y) <= CFG.gatherRange) {
      p.gatherTarget = n; p.gatherProgress = 0; return;
    }
    swingAxe(Math.atan2(w.y - p.y, w.x - p.x));
  }
}

function togglePause() {
  if (game.state === 'play') {
    game.state = 'pause';
    $('pause-screen').classList.remove('hidden');
  } else if (game.state === 'pause') {
    game.state = 'play';
    $('pause-screen').classList.add('hidden');
  }
}

// ---------- HUD ----------
function syncHud() {
  const p = game.player;
  $('hp-fill').style.width = `${(p.hp / p.maxHp) * 100}%`;
  $('hp-num').textContent = `${Math.ceil(p.hp)}`;
  $('hunger-fill').style.width = `${(p.hunger / p.maxHunger) * 100}%`;
  $('hunger-num').textContent = `${Math.ceil(p.hunger)}`;
  $('day-label').textContent = `Day ${game.day} / ${CFG.winDays}`;
  const ph = phaseAt(game.timeFrac);
  $('phase-label').textContent = ph.label;
  $('dial-dot').style.left = `calc(${game.timeFrac * 100}% - 4px)`;
  $('inv-wood').textContent = p.inv.wood;
  $('inv-stone').textContent = p.inv.stone;
  $('inv-berry').textContent = p.inv.berry;
  $('inv-shroom').textContent = p.inv.shroom;
  const g = $('gather-bar'), gl = $('gather-label');
  if (p.gatherTarget && p.gatherProgress > 0) {
    g.classList.remove('hidden'); gl.classList.remove('hidden');
    $('gather-fill').style.width = `${p.gatherProgress * 100}%`;
    const n = p.gatherTarget;
    gl.textContent = n.kind === 'tree' ? '🪓 Chopping…' : n.kind === 'rock' ? '⛏️ Mining…' : n.kind === 'bush' ? '🫐 Picking…' : '🍄 Picking…';
  } else {
    g.classList.add('hidden'); gl.classList.add('hidden');
  }
  if (game.invOpen) syncInvOverlay();
}

function syncInvOverlay() {
  const p = game.player;
  $('ov-wood').textContent = p.inv.wood;
  $('ov-stone').textContent = p.inv.stone;
  $('ov-berry').textContent = p.inv.berry;
  $('ov-shroom').textContent = p.inv.shroom;
  $('ov-fires').textContent = game.buildings.filter((b) => b.kind === 'campfire').length;
  $('ov-wolves').textContent = game.kills;
}

function syncHotbar() {
  const kinds = ['campfire', 'wall', 'spikes'];
  kinds.forEach((k, i) => {
    const el = $('slot-' + (i + 1));
    el.classList.toggle('sel', game.buildSel === k);
    el.classList.toggle('poor', !canAfford(k));
  });
}

// ---------- main loop ----------
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  // The pause key is handled here, in frame(), not in update(): update()
  // does not run while paused, and handling it in both places would
  // toggle twice on one keypress.
  if (input.wasPressed('p') || input.wasPressed('Escape')) {
    if (game.state === 'play' || game.state === 'pause') togglePause();
  }
  if (game.state === 'play') update(dt);
  else if (game.state === 'title') {
    // gentle title backdrop: slow camera drift over a fresh world
    if (!game.world) newRun(SEED);
    game.timeSec += dt;
    const px = CFG.worldW / 2 + Math.sin(game.timeSec * 0.05) * 300;
    const py = CFG.worldH / 2 + Math.cos(game.timeSec * 0.04) * 200;
    renderer.updateCamera(px, py);
    renderer.draw({ ...game, timeFrac: 0.25, input });
  }
  if (game.state === 'play' || game.state === 'pause' || game.state === 'over' || game.state === 'win') {
    renderer.draw({ ...game, input });
  }
  input.endFrame();
  requestAnimationFrame(frame);
}

// ---------- buttons ----------
$('start-btn').addEventListener('click', startGame);
$('resume-btn').addEventListener('click', togglePause);
$('restart-btn').addEventListener('click', () => { startGame(); });
document.querySelectorAll('.slot').forEach((el, i) => {
  el.addEventListener('click', () => {
    if (game.state !== 'play') return;
    const kinds = ['campfire', 'wall', 'spikes'];
    if (i < 3) { game.buildSel = game.buildSel === kinds[i] ? null : kinds[i]; sfx.click(); syncHotbar(); }
    else eatFood();
  });
});

// ---------- screenshot presets + debug hooks ----------
// ?shot=day|night|build|inventory&seed=N — deterministic staged scenes.
function applyShotPreset() {
  const shot = params.get('shot');
  if (!shot) return;
  newRun(SEED);
  game.state = 'play';
  $('title-screen').classList.add('hidden');
  const p = game.player;
  p.inv = { wood: 8, stone: 6, berry: 5, shroom: 3 };
  if (shot === 'day') {
    game.timeFrac = 0.28; game.day = 1;
    const tree = game.world.nodes.find((n) => n.kind === 'tree' && dist(p.x, p.y, n.x, n.y) < 500);
    if (tree) { p.x = tree.x - 60; p.y = tree.y + 30; p.gatherTarget = tree; p.gatherProgress = 0.45; }
    setObjective('☀️ Gather wood, stone and berries before nightfall.');
  } else if (shot === 'night') {
    game.timeFrac = 0.86; game.day = 2;
    game.buildings.push({ kind: 'campfire', x: p.x + 90, y: p.y + 40, id: 0 });
    game.buildings.push({ kind: 'wall', x: p.x - 90, y: p.y - 60, id: 1 });
    game.buildings.push({ kind: 'spikes', x: p.x + 40, y: p.y - 110, id: 2 });
    p.hp = 62; p.hunger = 48;
    game.nightSpawned = true;
    for (let i = 0; i < 3; i++) {
      const w = makeWolf(p.x + 220 + i * 55, p.y - 120 + i * 70, 2);
      w.dirX = -1; game.wolves.push(w);
    }
    setObjective('🌙 Night — stay near your campfire and fight!');
    $('wolves').textContent = '🐺 3 wolves hunting';
    toast('🐺 Wolves stalk out of the dark!', 3);
  } else if (shot === 'build') {
    game.timeFrac = 0.5; game.day = 1;
    game.buildings.push({ kind: 'campfire', x: p.x + 110, y: p.y + 60, id: 0 });
    game.buildings.push({ kind: 'wall', x: p.x - 100, y: p.y - 40, id: 1 });
    game.buildings.push({ kind: 'wall', x: p.x - 100, y: p.y + 30, id: 2 });
    game.buildSel = 'campfire';
    setObjective('🔥 Build a campfire before nightfall!');
    toast('🔥 Campfire lit — wolves fear the light!', 3);
  } else if (shot === 'inventory') {
    game.timeFrac = 0.32; game.day = 3;
    p.inv = { wood: 14, stone: 9, berry: 7, shroom: 4 };
    game.built = 3; game.kills = 4; game.gathered = 21;
    game.invOpen = true;
    $('inv-overlay').classList.remove('hidden');
    setObjective('🎒 Check your backpack — eat before you starve.');
  }
  game.built = game.buildings.length;
  syncHud(); syncHotbar(); syncInvOverlay();
}

window.__emberfall = {
  game,
  input,
  renderer,
  start: startGame,
  setTime(frac) { game.timeFrac = frac; },
  setDay(d) { game.day = d; },
  give(inv) { Object.assign(game.player.inv, inv); syncHud(); },
  spawnWolves(n) { for (let i = 0; i < n; i++) { const s = edgeSpawn(Math.random, game.player); game.wolves.push(makeWolf(s.x, s.y, game.day)); } },
  teleport(x, y) { game.player.x = x; game.player.y = y; },
  selectBuild(kind) { game.buildSel = kind; syncHotbar(); },
  state() {
    const p = game.player;
    return { state: game.state, day: game.day, timeFrac: +game.timeFrac.toFixed(3),
      hp: Math.round(p.hp), hunger: Math.round(p.hunger), inv: { ...p.inv },
      wolves: game.wolves.length, buildings: game.buildings.length, kills: game.kills,
      gathered: game.gathered, built: game.built, buildSel: game.buildSel,
      pos: { x: Math.round(p.x), y: Math.round(p.y) } };
  },
};

newRun(SEED);
applyShotPreset();
syncHud(); syncHotbar();
requestAnimationFrame(frame);
