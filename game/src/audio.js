// audio.js — every sound is synthesized with WebAudio: a puttering kart
// engine, drift squeal, item chimes and a little harbor-bell fanfare.
// Nothing is loaded; the first key press or click wakes the context.

export class HarborAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engineOsc = null;
    this.engineGain = null;
    this.driftOsc = null;
    this.driftGain = null;
  }

  wake() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    const ctx = this.ctx;

    this.engineOsc = ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0;
    const engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 900;
    this.engineOsc.connect(engineFilter).connect(this.engineGain).connect(ctx.destination);
    this.engineOsc.start();

    this.driftOsc = ctx.createOscillator();
    this.driftOsc.type = 'sine';
    this.driftOsc.frequency.value = 1400;
    this.driftGain = ctx.createGain();
    this.driftGain.gain.value = 0;
    this.driftOsc.connect(this.driftGain).connect(ctx.destination);
    this.driftOsc.start();
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.ctx) {
      if (this.muted) this.ctx.suspend();
      else this.ctx.resume();
    }
    return this.muted;
  }

  // speedRatio 0..1.35, drifting raises the squeal, boost adds a shimmer.
  engine(speedRatio, drifting, boosting) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const rpm = 55 + speedRatio * 165 + (boosting ? 35 : 0);
    this.engineOsc.frequency.setTargetAtTime(rpm, t, 0.06);
    this.engineGain.gain.setTargetAtTime(speedRatio > 0.01 ? 0.045 : 0.012, t, 0.09);
    this.driftGain.gain.setTargetAtTime(drifting ? 0.02 : 0, t, 0.05);
    if (drifting) this.driftOsc.frequency.setTargetAtTime(1250 + speedRatio * 500, t, 0.05);
  }

  tone(freq, dur, type = 'sine', gain = 0.08, when = 0, slideTo = null) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    const start = ctx.currentTime + when;
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, start + dur);
    g.gain.setValueAtTime(gain, start);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    osc.connect(g).connect(ctx.destination);
    osc.start(start);
    osc.stop(start + dur + 0.02);
  }

  pickup() { this.tone(880, 0.12, 'triangle', 0.09); this.tone(1318, 0.18, 'triangle', 0.09, 0.08); }
  boost() { this.tone(320, 0.5, 'sawtooth', 0.05, 0, 980); }
  orb() { this.tone(660, 0.35, 'sine', 0.08, 0, 180); }
  ink() { this.tone(240, 0.25, 'square', 0.04, 0, 120); }
  shield() { this.tone(523, 0.3, 'triangle', 0.08); this.tone(784, 0.35, 'triangle', 0.07, 0.1); }
  hit() { this.tone(180, 0.4, 'square', 0.09, 0, 60); }
  bump() { this.tone(110, 0.15, 'square', 0.07, 0, 70); }
  count(final) { this.tone(final ? 1046 : 523, final ? 0.6 : 0.25, 'triangle', 0.12); }
  lap() { this.tone(784, 0.16, 'triangle', 0.1); this.tone(1046, 0.28, 'triangle', 0.1, 0.13); }
  fanfare() {
    [523, 659, 784, 1046, 784, 1046].forEach((f, i) => this.tone(f, 0.42, 'triangle', 0.11, i * 0.16));
  }
}
