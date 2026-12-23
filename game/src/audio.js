// Procedural WebAudio: engine hum, pickups, countdown and a small marimba loop.
// No audio files; everything is synthesized after the first user gesture.

export class KartAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engineOsc = null;
    this.engineGain = null;
    this.musicTimer = 0;
    this.noteIndex = 0;
  }

  ensure() {
    if (this.ctx) {
      if (this.ctx.state === "suspended") this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.5;
    this.master.connect(this.ctx.destination);
    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = "sawtooth";
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;
    const filter = this.ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 900;
    this.engineOsc.connect(filter).connect(this.engineGain).connect(this.master);
    this.engineOsc.start();
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  setEngine(speedRatio, racing) {
    if (!this.ctx || !this.engineOsc) return;
    const t = this.ctx.currentTime;
    const freq = 55 + speedRatio * 165;
    this.engineOsc.frequency.setTargetAtTime(freq, t, 0.06);
    this.engineGain.gain.setTargetAtTime(racing ? 0.035 + speedRatio * 0.05 : 0, t, 0.1);
  }

  tone(freq, dur = 0.12, type = "sine", gain = 0.16, when = 0, slideTo = null) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + when;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  countdown(final) {
    if (final) { this.tone(880, 0.4, "square", 0.14); this.tone(1320, 0.4, "sine", 0.12, 0.02); }
    else this.tone(440, 0.18, "square", 0.12);
  }
  pickup() { this.tone(990, 0.09, "sine", 0.14); this.tone(1480, 0.12, "sine", 0.12, 0.06); }
  pearl() { this.tone(1560, 0.07, "triangle", 0.1); }
  boost() { this.tone(300, 0.45, "sawtooth", 0.1, 0, 1200); }
  bump() { this.tone(120, 0.12, "square", 0.14, 0, 70); }
  spin() { this.tone(700, 0.5, "triangle", 0.14, 0, 180); }
  drift() { this.tone(500, 0.2, "sawtooth", 0.04, 0, 900); }
  lap() { [660, 880, 1100].forEach((f, i) => this.tone(f, 0.14, "triangle", 0.13, i * 0.09)); }
  fanfare() {
    [523, 659, 784, 1046, 784, 1046].forEach((f, i) => this.tone(f, 0.22, "triangle", 0.15, i * 0.13));
  }

  // Light marimba arpeggio while racing; called from the game loop.
  updateMusic(dt, racing) {
    if (!this.ctx || !racing || this.muted) return;
    this.musicTimer -= dt;
    if (this.musicTimer > 0) return;
    this.musicTimer = 0.24;
    const scale = [523, 587, 659, 784, 880, 784, 659, 587, 523, 659, 784, 1046];
    const freq = scale[this.noteIndex % scale.length];
    this.noteIndex += 1;
    this.tone(freq, 0.18, "triangle", 0.045);
    if (this.noteIndex % 4 === 0) this.tone(freq / 2, 0.3, "sine", 0.05);
  }
}
