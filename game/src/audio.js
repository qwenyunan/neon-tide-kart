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
  laser() { this.tone(1600, 0.22, "sawtooth", 0.12, 0, 240); }
  hover() { this.tone(220, 0.5, "sine", 0.12, 0, 660); }
  slip() { this.tone(900, 0.3, "triangle", 0.07, 0, 1500); }
  thunder() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const len = this.ctx.sampleRate * 1.4;
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.03 * white) / 1.03;
      data[i] = last * 3.2 * (1 - i / len);
    }
    const src = this.ctx.createBufferSource(); src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = "lowpass"; filter.frequency.setValueAtTime(420, t);
    filter.frequency.exponentialRampToValueAtTime(70, t + 1.3);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.55, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 1.4);
    src.connect(filter).connect(g).connect(this.master);
    src.start(t);
    this.tone(1800, 0.08, "sawtooth", 0.05, 0, 300);
  }
  rain() { this.tone(2400, 0.05, "triangle", 0.012, 0, 1800); }
  splash() { this.tone(900 + Math.random() * 500, 0.16, "triangle", 0.05, 0, 320); }
  shield() { this.tone(520, 0.35, "sine", 0.13, 0, 1040); this.tone(780, 0.3, "triangle", 0.08, 0.08); }
  mine() { this.tone(340, 0.18, "square", 0.1, 0, 140); this.tone(1200, 0.07, "sine", 0.09, 0.16); }
  explosion() { this.tone(160, 0.55, "sawtooth", 0.2, 0, 45); this.tone(90, 0.7, "square", 0.16, 0.03, 38); }
  cloak() { this.tone(1100, 0.5, "sine", 0.1, 0, 220); }
  emp() { this.tone(1400, 0.4, "sawtooth", 0.14, 0, 90); this.tone(70, 0.5, "square", 0.14, 0.05, 50); }
  magnet() { [440, 554, 659, 880].forEach((f, i) => this.tone(f, 0.16, "triangle", 0.11, i * 0.07)); }
  abduct() {
    [523, 659, 784, 1046, 1318].forEach((f, i) => this.tone(f, 0.18, "sine", 0.12, i * 0.09));
    this.tone(300, 0.9, "sine", 0.08, 0, 1400);
  }
  drop() { this.tone(1200, 0.45, "sine", 0.13, 0, 180); this.tone(140, 0.3, "square", 0.12, 0.42, 60); }
  star() { [784, 988, 1175, 1568].forEach((f, i) => this.tone(f, 0.2, "square", 0.09, i * 0.08)); }
  comet() { this.tone(500, 0.5, "sawtooth", 0.11, 0, 1900); }
  perfectStart() { [659, 880, 1318].forEach((f, i) => this.tone(f, 0.24, "triangle", 0.15, i * 0.09)); }
  tooEarly() { this.tone(220, 0.4, "square", 0.14, 0, 110); }
  unlock() { [523, 659, 784, 1046, 1318].forEach((f, i) => this.tone(f, 0.26, "triangle", 0.14, i * 0.1)); }
  chargeFull() { this.tone(1180, 0.12, "sine", 0.12); this.tone(1770, 0.16, "sine", 0.1, 0.08); }
  overtake() { this.tone(740, 0.14, "triangle", 0.1, 0, 1180); }
  rainLoop(on) {
    if (!this.ctx) return;
    if (on && !this.rainSrc) {
      const len = this.ctx.sampleRate * 2;
      const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * 0.35;
      this.rainSrc = this.ctx.createBufferSource();
      this.rainSrc.buffer = buffer; this.rainSrc.loop = true;
      const filter = this.ctx.createBiquadFilter();
      filter.type = "bandpass"; filter.frequency.value = 1600;
      this.rainGain = this.ctx.createGain(); this.rainGain.gain.value = 0.045;
      this.rainSrc.connect(filter).connect(this.rainGain).connect(this.master);
      this.rainSrc.start();
    } else if (!on && this.rainSrc) {
      try { this.rainSrc.stop(); } catch { /* already stopped */ }
      this.rainSrc = null;
    }
  }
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
