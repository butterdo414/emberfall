// All canvas drawing: terrain, nodes, buildings, player, wolves, particles,
// day/night lighting with campfire glow.
import { CFG, darknessAt } from './config.js';
import { clamp } from './world.js';

const GRASS_A = '#5d7d3a', GRASS_B = '#54743a', GRASS_C = '#67884470';

export class Renderer {
  constructor(canvas) {
    this.cv = canvas;
    this.ctx = canvas.getContext('2d');
    this.camX = 0; this.camY = 0;
    // Offscreen layer for night darkness: holes are punched out of THIS
    // layer only, never out of the world itself.
    this.light = document.createElement('canvas');
    this.light.width = CFG.canvasW;
    this.light.height = CFG.canvasH;
    this.lctx = this.light.getContext('2d');
  }
  updateCamera(px, py) {
    this.camX = clamp(px - CFG.canvasW / 2, 0, CFG.worldW - CFG.canvasW);
    this.camY = clamp(py - CFG.canvasH / 2, 0, CFG.worldH - CFG.canvasH);
  }
  toWorld(sx, sy) { return { x: sx + this.camX, y: sy + this.camY }; }
  toScreen(wx, wy) { return { x: wx - this.camX, y: wy - this.camY }; }

  draw(game) {
    const c = this.ctx;
    const { world, player, wolves, buildings, particles, timeFrac, timeSec } = game;
    this.updateCamera(player.x, player.y);
    const dark = darknessAt(timeFrac);
    // --- terrain base ---
    c.fillStyle = GRASS_A;
    c.fillRect(0, 0, CFG.canvasW, CFG.canvasH);
    c.save();
    c.translate(-this.camX, -this.camY);
    // mown patches
    for (let i = 0; i < 26; i++) {
      const px = ((i * 733) % CFG.worldW), py = ((i * 389) % CFG.worldH);
      c.fillStyle = i % 2 ? GRASS_B : GRASS_C;
      c.beginPath(); c.ellipse(px, py, 150 + (i % 5) * 22, 95 + (i % 3) * 18, (i % 7) * 0.4, 0, 6.29); c.fill();
    }
    // pond
    c.fillStyle = '#3f7d9e';
    c.beginPath(); c.ellipse(world.pond.x, world.pond.y, world.pond.rx, world.pond.ry, 0, 0, 6.29); c.fill();
    c.fillStyle = '#4f93b5';
    c.beginPath(); c.ellipse(world.pond.x - 18, world.pond.y - 10, world.pond.rx * 0.82, world.pond.ry * 0.72, 0, 0, 6.29); c.fill();
    c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = 2;
    c.beginPath(); c.ellipse(world.pond.x + 30, world.pond.y - 24, 60, 12, -0.3, 0.4, 2.4); c.stroke();
    // decor
    for (const d of world.decor) {
      if (d.x < this.camX - 20 || d.x > this.camX + CFG.canvasW + 20 || d.y < this.camY - 20 || d.y > this.camY + CFG.canvasH + 20) continue;
      if (d.kind === 'grass') {
        c.strokeStyle = '#47682c'; c.lineWidth = 1.6;
        c.beginPath();
        c.moveTo(d.x, d.y); c.lineTo(d.x - 3 * d.s, d.y - 8 * d.s);
        c.moveTo(d.x, d.y); c.lineTo(d.x + 2 * d.s, d.y - 10 * d.s);
        c.moveTo(d.x, d.y); c.lineTo(d.x + 5 * d.s, d.y - 7 * d.s);
        c.stroke();
      } else {
        const cols = ['#e8e6f2', '#f2c94c', '#e87a9a', '#c9a0f2'];
        c.fillStyle = cols[d.hue % 4];
        c.beginPath(); c.arc(d.x, d.y - 4 * d.s, 3.4 * d.s, 0, 6.29); c.fill();
        c.fillStyle = '#3d6b22'; c.fillRect(d.x - 0.8, d.y - 4 * d.s, 1.6, 5 * d.s);
      }
    }
    // --- gather nodes (sorted by y for depth) ---
    const drawables = [];
    for (const n of world.nodes) if (n.charges > 0 || n.kind === 'bush' || n.kind === 'shroom') drawables.push({ y: n.y, f: () => this.drawNode(c, n, timeSec) });
    for (const b of buildings) drawables.push({ y: b.y, f: () => this.drawBuilding(c, b, timeSec) });
    for (const w of wolves) drawables.push({ y: w.y, f: () => this.drawWolf(c, w, timeSec) });
    drawables.push({ y: player.y, f: () => this.drawPlayer(c, player, timeSec) });
    drawables.sort((a, b) => a.y - b.y);
    for (const d of drawables) d.f();
    // particles
    for (const p of particles) {
      c.globalAlpha = Math.max(0, p.life / p.maxLife);
      c.fillStyle = p.color;
      c.beginPath(); c.arc(p.x, p.y, p.size, 0, 6.29); c.fill();
    }
    c.globalAlpha = 1;
    // build ghost preview
    if (game.buildSel && game.state === 'play') {
      const w = this.toWorld(game.input.mouseX, game.input.mouseY);
      const ok = game.canPlace(game.buildSel, w.x, w.y);
      this.drawGhost(c, game.buildSel, w.x, w.y, ok, timeSec);
    }
    // axe swing arc
    if (player.axeTimer > 0) {
      const a0 = player.swingAngle - 0.9, a1 = player.swingAngle + 0.9;
      c.strokeStyle = 'rgba(255,255,255,.85)'; c.lineWidth = 5; c.lineCap = 'round';
      c.beginPath(); c.arc(player.x, player.y, 52, a0, a1); c.stroke();
      c.strokeStyle = 'rgba(255,210,100,.9)'; c.lineWidth = 2.5;
      c.beginPath(); c.arc(player.x, player.y, 62, a0, a1); c.stroke();
    }
    // gather ring on target node
    if (player.gatherTarget && player.gatherProgress > 0) {
      const n = player.gatherTarget;
      c.strokeStyle = 'rgba(255,255,255,.25)'; c.lineWidth = 5;
      c.beginPath(); c.arc(n.x, n.y - n.size - 6, 20, 0, 6.29); c.stroke();
      c.strokeStyle = '#a5e075'; c.lineWidth = 5; c.lineCap = 'round';
      c.beginPath(); c.arc(n.x, n.y - n.size - 6, 20, -Math.PI / 2, -Math.PI / 2 + player.gatherProgress * 6.29); c.stroke();
    }
    c.restore();
    // --- night lighting (darkness on an offscreen layer, light holes punched out of it) ---
    if (dark > 0.02) {
      const lc = this.lctx;
      lc.clearRect(0, 0, CFG.canvasW, CFG.canvasH);
      lc.globalCompositeOperation = 'source-over';
      lc.fillStyle = `rgba(8, 12, 38, ${dark})`;
      lc.fillRect(0, 0, CFG.canvasW, CFG.canvasH);
      lc.globalCompositeOperation = 'destination-out';
      for (const b of buildings) {
        if (b.kind !== 'campfire') continue;
        const s = this.toScreen(b.x, b.y);
        const flick = 1 + Math.sin(timeSec * 7 + b.x) * 0.06;
        const g = lc.createRadialGradient(s.x, s.y, 20, s.x, s.y, CFG.fireLightRadius * flick);
        g.addColorStop(0, 'rgba(0,0,0,0.98)'); g.addColorStop(0.6, 'rgba(0,0,0,0.75)'); g.addColorStop(1, 'rgba(0,0,0,0)');
        lc.fillStyle = g; lc.beginPath(); lc.arc(s.x, s.y, CFG.fireLightRadius * flick, 0, 6.29); lc.fill();
      }
      const ps = this.toScreen(player.x, player.y);
      const pg = lc.createRadialGradient(ps.x, ps.y, 8, ps.x, ps.y, 120);
      pg.addColorStop(0, 'rgba(0,0,0,0.55)'); pg.addColorStop(1, 'rgba(0,0,0,0)');
      lc.fillStyle = pg; lc.beginPath(); lc.arc(ps.x, ps.y, 120, 0, 6.29); lc.fill();
      c.drawImage(this.light, 0, 0);
      // warm glow tint over the holes
      c.globalCompositeOperation = 'lighter';
      for (const b of buildings) {
        if (b.kind !== 'campfire') continue;
        const s = this.toScreen(b.x, b.y);
        const flick = 1 + Math.sin(timeSec * 7 + b.x) * 0.06;
        const g = c.createRadialGradient(s.x, s.y, 8, s.x, s.y, CFG.fireLightRadius * flick);
        g.addColorStop(0, 'rgba(255,170,60,0.20)'); g.addColorStop(1, 'rgba(255,120,30,0)');
        c.fillStyle = g; c.beginPath(); c.arc(s.x, s.y, CFG.fireLightRadius * flick, 0, 6.29); c.fill();
      }
      c.globalCompositeOperation = 'source-over';
      // stars
      if (dark > 0.4) {
        c.fillStyle = `rgba(255,255,255,${(dark - 0.4) * 1.2})`;
        for (let i = 0; i < 40; i++) {
          const sx = ((i * 173) % CFG.canvasW), sy = ((i * 97) % 200);
          const tw = 0.5 + 0.5 * Math.sin(timeSec * 2 + i * 1.7);
          c.globalAlpha = tw * (dark - 0.35);
          c.fillRect(sx, sy, 2, 2);
        }
        c.globalAlpha = 1;
      }
    }
    // dusk orange wash
    if (timeFrac >= 0.58 && timeFrac < 0.72) {
      c.fillStyle = `rgba(232, 120, 50, ${0.10 * Math.sin((timeFrac - 0.58) / 0.14 * Math.PI)})`;
      c.fillRect(0, 0, CFG.canvasW, CFG.canvasH);
    }
    // vignette
    const vg = c.createRadialGradient(CFG.canvasW / 2, CFG.canvasH / 2, 260, CFG.canvasW / 2, CFG.canvasH / 2, 620);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.28)');
    c.fillStyle = vg; c.fillRect(0, 0, CFG.canvasW, CFG.canvasH);
  }

  drawNode(c, n, t) {
    const sway = Math.sin(t * 1.2 + n.sway) * 0.03;
    if (n.kind === 'tree') {
      const h = n.size * 2.1;
      c.fillStyle = '#6b4423';
      c.fillRect(n.x - 4, n.y - h * 0.42, 8, h * 0.42 + 4);
      c.save(); c.translate(n.x, n.y - h * 0.55); c.rotate(sway);
      c.fillStyle = '#2f5d2a';
      c.beginPath(); c.moveTo(0, -n.size * 1.15); c.lineTo(-n.size * 0.95, 0); c.lineTo(n.size * 0.95, 0); c.closePath(); c.fill();
      c.fillStyle = '#3a7031';
      c.beginPath(); c.moveTo(0, -n.size * 0.8); c.lineTo(-n.size * 0.8, n.size * 0.45); c.lineTo(n.size * 0.8, n.size * 0.45); c.closePath(); c.fill();
      c.restore();
      if (n.charges < n.maxCharges) { // stump marker: fewer leaves
        c.fillStyle = 'rgba(0,0,0,.25)';
        c.beginPath(); c.arc(n.x, n.y - h * 0.55, n.size * 0.5, 0, 6.29); c.fill();
      }
    } else if (n.kind === 'rock') {
      c.fillStyle = '#7d838c';
      c.beginPath(); c.moveTo(n.x - n.size, n.y + 4); c.lineTo(n.x - n.size * 0.6, n.y - n.size * 0.9);
      c.lineTo(n.x + n.size * 0.5, n.y - n.size * 0.75); c.lineTo(n.x + n.size, n.y + 4); c.closePath(); c.fill();
      c.fillStyle = '#9aa0a8';
      c.beginPath(); c.moveTo(n.x - n.size * 0.6, n.y - n.size * 0.9); c.lineTo(n.x - n.size * 0.1, n.y - n.size * 1.15);
      c.lineTo(n.x + n.size * 0.5, n.y - n.size * 0.75); c.closePath(); c.fill();
      c.fillStyle = 'rgba(255,255,255,.18)';
      c.beginPath(); c.arc(n.x - n.size * 0.2, n.y - n.size * 0.4, 5, 0, 6.29); c.fill();
    } else if (n.kind === 'bush') {
      c.fillStyle = '#2e6b2f';
      c.beginPath(); c.arc(n.x - 8, n.y - 4, n.size * 0.62, 0, 6.29); c.fill();
      c.beginPath(); c.arc(n.x + 8, n.y - 4, n.size * 0.62, 0, 6.29); c.fill();
      c.beginPath(); c.arc(n.x, n.y - 10, n.size * 0.7, 0, 6.29); c.fill();
      if (n.charges > 0) {
        c.fillStyle = '#e14b6d';
        for (let i = 0; i < 3 + n.charges; i++) {
          const a = i * 2.1 + n.sway;
          c.beginPath(); c.arc(n.x + Math.cos(a) * 10, n.y - 6 + Math.sin(a) * 6, 3.2, 0, 6.29); c.fill();
        }
      } else {
        c.fillStyle = 'rgba(255,255,255,.5)'; c.font = '11px sans-serif'; c.textAlign = 'center';
        c.fillText('regrowing…', n.x, n.y - 26);
      }
    } else if (n.kind === 'shroom') {
      if (n.charges > 0) {
        c.fillStyle = '#e8ddc0'; c.fillRect(n.x - 2, n.y - 6, 4, 7);
        c.fillStyle = '#d95f43';
        c.beginPath(); c.arc(n.x, n.y - 6, 8, Math.PI, 0); c.fill();
        c.fillStyle = '#fff';
        c.beginPath(); c.arc(n.x - 3, n.y - 10, 1.6, 0, 6.29); c.fill();
        c.beginPath(); c.arc(n.x + 3, n.y - 8, 1.4, 0, 6.29); c.fill();
      }
    }
    // depleted marker
    if (n.charges === 0 && (n.kind === 'tree' || n.kind === 'rock')) {
      c.fillStyle = 'rgba(255,255,255,.55)'; c.font = 'bold 11px sans-serif'; c.textAlign = 'center';
      c.fillText('✕', n.x, n.y - n.size - 8);
    }
  }

  drawBuilding(c, b, t) {
    if (b.kind === 'campfire') {
      c.fillStyle = '#6e6a63';
      c.beginPath(); c.arc(b.x - 10, b.y + 4, 7, 0, 6.29); c.fill();
      c.beginPath(); c.arc(b.x + 10, b.y + 4, 7, 0, 6.29); c.fill();
      c.beginPath(); c.arc(b.x, b.y + 7, 7, 0, 6.29); c.fill();
      c.strokeStyle = '#7a4a21'; c.lineWidth = 4; c.lineCap = 'round';
      c.beginPath(); c.moveTo(b.x - 12, b.y + 2); c.lineTo(b.x + 12, b.y + 8); c.stroke();
      c.beginPath(); c.moveTo(b.x + 12, b.y + 2); c.lineTo(b.x - 12, b.y + 8); c.stroke();
      const fl = 1 + Math.sin(t * 9 + b.x) * 0.18 + Math.sin(t * 23) * 0.08;
      c.fillStyle = '#ff8c1a';
      c.beginPath(); c.moveTo(b.x, b.y - 26 * fl); c.quadraticCurveTo(b.x + 11, b.y - 8, b.x, b.y + 2);
      c.quadraticCurveTo(b.x - 11, b.y - 8, b.x, b.y - 26 * fl); c.fill();
      c.fillStyle = '#ffd23e';
      c.beginPath(); c.moveTo(b.x, b.y - 15 * fl); c.quadraticCurveTo(b.x + 6, b.y - 4, b.x, b.y + 2);
      c.quadraticCurveTo(b.x - 6, b.y - 4, b.x, b.y - 15 * fl); c.fill();
    } else if (b.kind === 'wall') {
      c.fillStyle = '#8a5a2b';
      c.fillRect(b.x - 26, b.y - 14, 52, 14);
      c.fillStyle = '#a06a33';
      for (let i = 0; i < 4; i++) c.fillRect(b.x - 24 + i * 13, b.y - 26, 9, 14);
      c.fillStyle = 'rgba(0,0,0,.25)';
      c.fillRect(b.x - 26, b.y - 2, 52, 2);
    } else if (b.kind === 'spikes') {
      c.fillStyle = '#5d4a33';
      c.beginPath(); c.ellipse(b.x, b.y, 24, 10, 0, 0, 6.29); c.fill();
      c.fillStyle = '#d8cbb2';
      for (let i = -1; i <= 1; i++) {
        c.beginPath(); c.moveTo(b.x + i * 13 - 6, b.y + 4); c.lineTo(b.x + i * 13, b.y - 14); c.lineTo(b.x + i * 13 + 6, b.y + 4); c.closePath(); c.fill();
      }
    }
  }

  drawPlayer(c, p, t) {
    // shadow
    c.fillStyle = 'rgba(0,0,0,.3)';
    c.beginPath(); c.ellipse(p.x, p.y + 12, 14, 5, 0, 0, 6.29); c.fill();
    const bob = p.moving ? Math.sin(p.walkPhase) * 2 : 0;
    // legs
    c.fillStyle = '#3a3f4a';
    const lp = p.moving ? Math.sin(p.walkPhase) * 4 : 0;
    c.fillRect(p.x - 8, p.y + 2 + lp * 0.3, 6, 10);
    c.fillRect(p.x + 2, p.y + 2 - lp * 0.3, 6, 10);
    // body — orange jacket
    c.fillStyle = '#e8823a';
    c.beginPath(); c.arc(p.x, p.y - 2 + bob * 0.4, 12, 0, 6.29); c.fill();
    c.fillStyle = '#c96a24';
    c.fillRect(p.x - 12, p.y - 2 + bob * 0.4, 24, 6);
    // head + hat
    c.fillStyle = '#f2c79b';
    c.beginPath(); c.arc(p.x, p.y - 16 + bob * 0.4, 9, 0, 6.29); c.fill();
    c.fillStyle = '#7a4a21';
    c.beginPath(); c.arc(p.x, p.y - 18 + bob * 0.4, 9.5, Math.PI, 0); c.fill();
    c.fillRect(p.x - 11, p.y - 19 + bob * 0.4, 22, 3);
    // eyes face the movement direction
    c.fillStyle = '#221a08';
    c.beginPath(); c.arc(p.x + p.facing * 3 - 3, p.y - 16 + bob * 0.4, 1.4, 0, 6.29); c.fill();
    c.beginPath(); c.arc(p.x + p.facing * 3 + 3, p.y - 16 + bob * 0.4, 1.4, 0, 6.29); c.fill();
    // axe in hand
    const ax = p.x + p.facing * 14, ay = p.y - 4 + bob * 0.4;
    c.strokeStyle = '#8a5a2b'; c.lineWidth = 3;
    c.beginPath(); c.moveTo(p.x + p.facing * 8, p.y + 2); c.lineTo(ax, ay - 8); c.stroke();
    c.fillStyle = '#c8ccd2';
    c.beginPath(); c.arc(ax, ay - 10, 6, 0, 6.29); c.fill();
    // low-hp flash
    if (p.hp < 30) {
      c.strokeStyle = `rgba(255,60,40,${0.4 + 0.3 * Math.sin(t * 6)})`; c.lineWidth = 2;
      c.beginPath(); c.arc(p.x, p.y - 4, 20, 0, 6.29); c.stroke();
    }
  }

  drawWolf(c, w, t) {
    c.fillStyle = 'rgba(0,0,0,.3)';
    c.beginPath(); c.ellipse(w.x, w.y + 9, 15, 5, 0, 0, 6.29); c.fill();
    const run = Math.sin(t * 10 + w.phase) * 2;
    const flash = w.hitFlash > 0 ? 0.55 : 0;
    c.fillStyle = flash ? '#8a8f98' : '#3c4048';
    // body
    c.beginPath(); c.ellipse(w.x, w.y + run * 0.3, 20, 10, 0, 0, 6.29); c.fill();
    // head
    const dir = w.dirX >= 0 ? 1 : -1;
    const hx = w.x + dir * 20, hy = w.y - 4 + run * 0.3;
    c.beginPath(); c.arc(hx, hy, 9, 0, 6.29); c.fill();
    // ears
    c.beginPath(); c.moveTo(hx - 6, hy - 6); c.lineTo(hx - 8, hy - 14); c.lineTo(hx - 1, hy - 8); c.closePath(); c.fill();
    c.beginPath(); c.moveTo(hx + 2, hy - 8); c.lineTo(hx + 6, hy - 14); c.lineTo(hx + 8, hy - 6); c.closePath(); c.fill();
    // tail
    c.strokeStyle = flash ? '#8a8f98' : '#3c4048'; c.lineWidth = 5; c.lineCap = 'round';
    c.beginPath(); c.moveTo(w.x - dir * 18, w.y - 2); c.quadraticCurveTo(w.x - dir * 30, w.y - 8, w.x - dir * 28, w.y + 4); c.stroke();
    // glowing eyes
    c.fillStyle = '#ff3b30';
    c.beginPath(); c.arc(hx + dir * 4 - 2, hy - 2, 1.8, 0, 6.29); c.fill();
    c.beginPath(); c.arc(hx + dir * 4 + 3, hy - 2, 1.8, 0, 6.29); c.fill();
    // hp bar
    if (w.hp < w.maxHp) {
      c.fillStyle = 'rgba(0,0,0,.55)'; c.fillRect(w.x - 16, w.y - 26, 32, 5);
      c.fillStyle = '#e23b3b'; c.fillRect(w.x - 16, w.y - 26, 32 * (w.hp / w.maxHp), 5);
    }
  }

  drawGhost(c, kind, x, y, ok, t) {
    c.save();
    c.globalAlpha = 0.65 + 0.1 * Math.sin(t * 5);
    if (kind === 'campfire') {
      c.strokeStyle = ok ? '#ffd23e' : '#ff5a4a'; c.lineWidth = 2; c.setLineDash([6, 4]);
      c.beginPath(); c.arc(x, y, 26, 0, 6.29); c.stroke();
      c.setLineDash([]);
      c.fillStyle = ok ? 'rgba(255,180,60,.5)' : 'rgba(255,60,40,.4)';
      c.beginPath(); c.arc(x, y, 12, 0, 6.29); c.fill();
    } else if (kind === 'wall') {
      c.fillStyle = ok ? 'rgba(160,106,51,.75)' : 'rgba(255,60,40,.5)';
      c.fillRect(x - 26, y - 26, 52, 14);
    } else if (kind === 'spikes') {
      c.fillStyle = ok ? 'rgba(216,203,178,.75)' : 'rgba(255,60,40,.5)';
      c.beginPath(); c.ellipse(x, y, 24, 10, 0, 0, 6.29); c.fill();
    }
    c.restore();
  }
}
