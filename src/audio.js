/* Fully synthesised audio engine — no external assets, mobile-safe. */
export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.ready = false;
    this.master = null;
    this.sfx = null;
    this.music = null;
    this.ambient = null;
    this.ambientFilter = null;
    this.rainGain = null;
    this.windGain = null;
    this.noiseBuf = null;
    this.settings = { sound: 0.8, music: 0.35 };
    this.birdTimer = 4;
    this.heartTimer = 0;
    this.hearts = 0;
    this.weather = 'clear';
    this.night = false;
    this.suspended = false;
  }

  init() {
    if (this.ready) { this.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = this.ctx = new AC();
    this.master = ctx.createGain();
    this.master.gain.value = 0.9;
    this.master.connect(ctx.destination);

    this.sfx = ctx.createGain();
    this.sfx.connect(this.master);
    this.music = ctx.createGain();
    this.music.connect(this.master);

    // shared noise buffer
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 3.2;
    }
    this.noiseBuf = buf;

    // ambient wind bed
    const src = ctx.createBufferSource();
    src.buffer = buf; src.loop = true;
    const filt = ctx.createBiquadFilter();
    filt.type = 'bandpass'; filt.frequency.value = 420; filt.Q.value = 0.7;
    const g = ctx.createGain(); g.gain.value = 0.055;
    src.connect(filt); filt.connect(g); g.connect(this.master);
    src.start();
    this.ambient = src; this.ambientFilter = filt; this.windGain = g;

    // rain bed
    const rain = ctx.createBufferSource();
    rain.buffer = buf; rain.loop = true;
    const rf = ctx.createBiquadFilter();
    rf.type = 'highpass'; rf.frequency.value = 1400;
    const rg = ctx.createGain(); rg.gain.value = 0;
    rain.connect(rf); rf.connect(rg); rg.connect(this.master);
    rain.start();
    this.rainGain = rg;

    this.ready = true;
    this.setSettings(this.settings);
    this.resume();
  }

  resume() {
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  }
  suspend() { if (this.ctx && this.ctx.state === 'running') this.ctx.suspend(); }

  setSettings(s = {}) {
    this.settings = { ...this.settings, ...s };
    if (!this.ready) return;
    this.master.gain.setTargetAtTime(this.settings.sound, this.ctx.currentTime, 0.1);
    this.music.gain.setTargetAtTime(this.settings.music * 0.5, this.ctx.currentTime, 0.1);
  }

  setWeather(weather, night) {
    this.weather = weather; this.night = !!night;
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    const rainLevel = weather === 'rain' ? 0.16 : weather === 'snow' ? 0.015 : 0.0;
    this.rainGain.gain.setTargetAtTime(rainLevel, t, 0.8);
    this.windGain.gain.setTargetAtTime(weather === 'clear' ? 0.04 : 0.1, t, 0.8);
    this.ambientFilter.frequency.setTargetAtTime(this.night ? 280 : 460, t, 1);
  }

  now() { return this.ctx ? this.ctx.currentTime : 0; }

  noise(duration, { gain = 0.5, freq = 1200, type = 'lowpass', q = 0.8, time = 0, attack = 0.002, dest = null } = {}) {
    if (!this.ready) return;
    const ctx = this.ctx, t = ctx.currentTime + time;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.playbackRate.value = 1;
    const f = ctx.createBiquadFilter();
    f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    src.connect(f); f.connect(g); g.connect(dest || this.sfx);
    src.start(t, Math.random() * 1.5);
    src.stop(t + duration + 0.05);
  }

  tone(freq, duration, { gain = 0.15, type = 'sine', time = 0, slide = null, attack = 0.003, dest = null } = {}) {
    if (!this.ready) return;
    const ctx = this.ctx, t = ctx.currentTime + time;
    const o = ctx.createOscillator();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, slide), t + duration);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    o.connect(g); g.connect(dest || this.sfx);
    o.start(t); o.stop(t + duration + 0.03);
  }

  gunshot(type = 'heavy', suppressed = false, distance = 0) {
    if (!this.ready) return;
    const far = Math.min(1, distance / 700);
    if (suppressed) {
      this.noise(0.16, { gain: 0.22, freq: 620, type: 'lowpass' });
      this.tone(90, 0.18, { gain: 0.08, slide: 45 });
      this.tone(1800, 0.03, { gain: 0.04, type: 'square', time: 0.01 });
      return;
    }
    const base = type === 'cannon' ? 1.3 : type === 'sharp' ? 1.05 : 1.0;
    // supersonic crack + muzzle boom
    this.noise(0.22 * base, { gain: 0.65, freq: 3200, type: 'highpass' });
    this.noise(0.5 * base, { gain: 0.55, freq: 480, type: 'lowpass' });
    this.tone(type === 'cannon' ? 55 : 72, 0.42 * base, { gain: 0.4, slide: 32 });
    this.tone(140, 0.06, { gain: 0.14, type: 'square' });
    // rolling valley echo
    for (let i = 1; i <= 3; i++) {
      this.noise(0.55, { gain: 0.1 / i, freq: 330 - i * 40, time: 0.16 * i + far * 0.1, attack: 0.02 });
    }
    if (far > 0.15) this.noise(0.8, { gain: 0.05, freq: 220, time: 0.25 });
  }

  bolt() {
    if (!this.ready) return;
    const clicks = [0, 0.14, 0.34, 0.55];
    clicks.forEach((t, i) => {
      this.noise(0.05, { gain: 0.09 + (i === 1 ? 0.05 : 0), freq: 2600 + i * 320, type: 'bandpass', q: 2.4, time: t });
      this.tone(420 + i * 90, 0.035, { gain: 0.03, type: 'square', time: t });
    });
  }

  reload(long = 3.2) {
    if (!this.ready) return;
    const seq = [0.05, 0.32, long * 0.55, long * 0.78, long * 0.94];
    seq.forEach((t, i) => {
      this.noise(0.07, { gain: 0.08, freq: 1800 + i * 260, type: 'bandpass', q: 2, time: t });
      this.tone(300, 0.04, { gain: 0.025, type: 'square', time: t });
    });
    this.noise(0.1, { gain: 0.05, freq: 600, time: long * 0.6 });
  }

  dryFire() { this.noise(0.04, { gain: 0.06, freq: 2200, type: 'bandpass', q: 3 }); }
  hit(head = false) {
    this.noise(0.1, { gain: head ? 0.3 : 0.22, freq: head ? 900 : 300, type: 'lowpass' });
    if (head) this.tone(1250, 0.16, { gain: 0.12, type: 'triangle', slide: 720 });
  }
  ping() { this.tone(1650, 0.08, { gain: 0.06, type: 'sine' }); }
  impact(dirt = true) {
    this.noise(dirt ? 0.12 : 0.08, { gain: 0.08, freq: dirt ? 500 : 1800, type: 'bandpass', q: 1.2 });
  }

  enemyShot(distance = 100, suppressed = false) {
    if (!this.ready) return;
    const g = Math.max(0.05, 0.4 - distance / 900);
    if (suppressed) { this.noise(0.08, { gain: g * 0.3, freq: 700 }); return; }
    this.noise(0.12, { gain: g, freq: 2100, type: 'highpass' });
    this.tone(65, 0.2, { gain: g * 0.5, slide: 40 });
    const delay = Math.min(0.9, distance / 900);
    this.noise(0.35, { gain: g * 0.25, freq: 380, time: delay, attack: 0.02 });
  }

  whiz() {
    this.noise(0.12, { gain: 0.12, freq: 3200, type: 'bandpass', q: 4 });
    this.tone(900, 0.08, { gain: 0.05, type: 'sine', slide: 300 });
  }

  explosion(distance = 0) {
    if (!this.ready) return;
    const g = Math.max(0.07, 0.7 - distance / 700);
    this.noise(1.1, { gain: g, freq: 220, type: 'lowpass', attack: 0.005 });
    this.noise(0.3, { gain: g * 0.5, freq: 2800, type: 'highpass' });
    this.tone(42, 1.0, { gain: g * 0.6, slide: 24 });
    this.noise(0.8, { gain: g * 0.2, freq: 500, time: 0.3, attack: 0.1 });
  }

  click() { this.tone(760, 0.03, { gain: 0.04, type: 'square' }); }
  ui() { this.tone(560, 0.05, { gain: 0.035, type: 'triangle', slide: 720 }); }
  uiBack() { this.tone(340, 0.07, { gain: 0.03, type: 'triangle', slide: 230 }); }
  alarm() {
    if (!this.ready) return;
    this.tone(420, 0.5, { gain: 0.05, type: 'sawtooth', slide: 680 });
    this.tone(680, 0.5, { gain: 0.04, type: 'sawtooth', slide: 420, time: 0.42 });
  }
  success() {
    if (!this.ready) return;
    const notes = [392, 523, 659, 784];
    notes.forEach((f, i) => this.tone(f, 0.55, { gain: 0.07, type: 'triangle', time: i * 0.13 }));
    this.tone(196, 1.2, { gain: 0.06, type: 'sine', time: 0.3 });
  }
  fail() {
    if (!this.ready) return;
    this.tone(220, 0.9, { gain: 0.1, type: 'sawtooth', slide: 90 });
    this.tone(110, 1.2, { gain: 0.08, type: 'sine', slide: 55, time: 0.1 });
  }
  levelUp() {
    [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.4, { gain: 0.06, type: 'triangle', time: i * 0.1 }));
  }

  heartbeat(strength = 1) {
    if (!this.ready) return;
    this.tone(58, 0.12, { gain: 0.12 * strength, type: 'sine', slide: 42 });
    this.tone(52, 0.1, { gain: 0.08 * strength, time: 0.16 });
  }

  chirp() {
    if (!this.ready) return;
    const base = 1800 + Math.random() * 1400;
    for (let i = 0; i < 3; i++) {
      this.tone(base, 0.06, { gain: 0.015, type: 'sine', slide: base * (0.7 + Math.random() * 0.6), time: i * 0.07 });
    }
  }

  update(dt, { aiming = false, holding = false, night = false, weather = 'clear' } = {}) {
    if (!this.ready) return;
    // wind modulation
    if (this.ambientFilter) {
      const t = this.ctx.currentTime;
      this.ambientFilter.frequency.setTargetAtTime(380 + Math.sin(t * 0.23) * 120, t, 0.5);
    }
    if (!night) {
      this.birdTimer -= dt;
      if (this.birdTimer < 0) { this.birdTimer = 5 + Math.random() * 9; this.chirp(); }
    }
    if (aiming && holding) {
      this.heartTimer -= dt;
      if (this.heartTimer < 0) { this.heartTimer = 0.85; this.heartbeat(1); }
    } else {
      this.heartTimer = 0;
    }
  }
}
