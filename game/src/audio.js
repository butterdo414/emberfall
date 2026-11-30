// Tiny WebAudio synth — every sound is generated, no audio files.
export class Sfx {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.fireNodes = null;
  }
  ensure() {
    if (!this.ctx) {
      try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { this.ctx = null; }
    }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
    return this.ctx;
  }
  tone(freq, dur, type, vol, slideTo) {
    if (this.muted) return;
    const ctx = this.ensure(); if (!ctx) return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
    g.gain.setValueAtTime(vol || 0.15, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(ctx.destination);
    o.start(t); o.stop(t + dur + 0.02);
  }
  noise(dur, vol, lowpass) {
    if (this.muted) return;
    const ctx = this.ensure(); if (!ctx) return;
    const t = ctx.currentTime;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource(); src.buffer = buf;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lowpass || 1200;
    const g = ctx.createGain(); g.gain.value = vol || 0.2;
    src.connect(f).connect(g).connect(ctx.destination);
    src.start(t);
  }
  chop() { this.noise(0.09, 0.25, 900); this.tone(160, 0.08, 'triangle', 0.18, 70); }
  pickup() { this.tone(660, 0.09, 'sine', 0.14, 990); }
  eat() { this.tone(320, 0.08, 'square', 0.07, 180); setTimeout(() => this.tone(260, 0.08, 'square', 0.07, 150), 90); }
  craft() { this.tone(440, 0.1, 'triangle', 0.14, 660); setTimeout(() => this.tone(660, 0.14, 'triangle', 0.14, 880), 100); }
  hurt() { this.tone(220, 0.18, 'sawtooth', 0.16, 90); this.noise(0.12, 0.15, 500); }
  swing() { this.noise(0.12, 0.12, 2400); }
  wolfDie() { this.tone(300, 0.35, 'sawtooth', 0.14, 60); }
  growl() { this.tone(85, 0.7, 'sawtooth', 0.12, 55); }
  dawn() { [523, 659, 784].forEach((f, i) => setTimeout(() => this.tone(f, 0.35, 'sine', 0.12), i * 130)); }
  dusk() { [392, 330, 262].forEach((f, i) => setTimeout(() => this.tone(f, 0.4, 'sine', 0.11), i * 150)); }
  win() { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => this.tone(f, 0.4, 'triangle', 0.13), i * 160)); }
  lose() { [330, 262, 196, 131].forEach((f, i) => setTimeout(() => this.tone(f, 0.5, 'sine', 0.12), i * 200)); }
  click() { this.tone(880, 0.05, 'sine', 0.1); }
}
