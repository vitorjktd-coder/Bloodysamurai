/* Bloody Samurai - procedural WebAudio (no audio files) */
(function () {
  'use strict';
  const BS = window.BS;

  class AudioSys {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.rainGain = null;
      this.noise = null;
      this.enabled = true;
      this.started = false;
      this.lastHit = 0;
      this.drone = null;
      try {
        this.enabled = localStorage.getItem('bs_mute') !== '1';
      } catch (e) {
        this.enabled = true;
      }
    }

    unlock() {
      if (!this.enabled) return;
      if (this.ctx) {
        if (this.ctx.state === 'suspended') this.ctx.resume();
        return;
      }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try {
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = 0.55;
        this.master.connect(this.ctx.destination);
        this.noise = this.makeNoise(2.2);
        this.startRain();
        this.startDrone();
        this.started = true;
      } catch (e) {
        this.ctx = null;
      }
    }

    makeNoise(seconds) {
      const ctx = this.ctx;
      const len = Math.floor(ctx.sampleRate * seconds);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        last = (last + 0.02 * white) / 1.02;
        d[i] = last * 3.2;
      }
      return buf;
    }

    startRain() {
      const ctx = this.ctx;
      const src = ctx.createBufferSource();
      src.buffer = this.noise;
      src.loop = true;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 300;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 2400;
      const g = ctx.createGain();
      g.gain.value = 0.085;
      src.connect(hp);
      hp.connect(lp);
      lp.connect(g);
      g.connect(this.master);
      src.start();
      this.rainGain = g;
    }

    startDrone() {
      const ctx = this.ctx;
      const g = ctx.createGain();
      g.gain.value = 0.018;
      g.connect(this.master);
      const oscs = [];
      [52, 77.8, 104.5].forEach((f, i) => {
        const o = ctx.createOscillator();
        o.type = i === 2 ? 'triangle' : 'sine';
        o.frequency.value = f;
        const og = ctx.createGain();
        og.gain.value = i === 2 ? 0.25 : 0.6;
        o.connect(og);
        og.connect(g);
        o.start();
        oscs.push(o);
      });
      this.drone = { g, oscs };
    }

    setMuted(m) {
      this.enabled = !m;
      try {
        localStorage.setItem('bs_mute', m ? '1' : '0');
      } catch (e) {}
      if (this.master) this.master.gain.value = m ? 0 : 0.55;
      if (this.rainGain) this.rainGain.gain.value = m ? 0 : 0.085;
      if (this.drone) this.drone.g.gain.value = m ? 0 : 0.018;
    }

    noiseBurst(dur, freq, gain, type) {
      if (!this.ctx || !this.enabled) return;
      const ctx = this.ctx;
      const src = ctx.createBufferSource();
      src.buffer = this.noise;
      src.loop = true;
      const f = ctx.createBiquadFilter();
      f.type = type || 'bandpass';
      f.frequency.setValueAtTime(freq, ctx.currentTime);
      f.frequency.exponentialRampToValueAtTime(Math.max(60, freq * 0.25), ctx.currentTime + dur);
      f.Q.value = 1.1;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(gain, ctx.currentTime + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
      src.connect(f);
      f.connect(g);
      g.connect(this.master);
      src.start();
      src.stop(ctx.currentTime + dur + 0.05);
    }

    tone(freq, dur, gain, type, slideTo) {
      if (!this.ctx || !this.enabled) return;
      const ctx = this.ctx;
      const o = ctx.createOscillator();
      o.type = type || 'sine';
      o.frequency.setValueAtTime(freq, ctx.currentTime);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + dur);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(gain, ctx.currentTime + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
      o.connect(g);
      g.connect(this.master);
      o.start();
      o.stop(ctx.currentTime + dur + 0.03);
    }

    slash() {
      this.noiseBurst(0.16, 2600, 0.15, 'highpass');
      this.tone(520, 0.1, 0.02, 'sawtooth', 180);
    }

    heavySlash() {
      this.noiseBurst(0.3, 1500, 0.2, 'bandpass');
      this.tone(220, 0.22, 0.035, 'sawtooth', 90);
    }

    hit(heavy) {
      const now = performance.now();
      if (now - this.lastHit < 45) return;
      this.lastHit = now;
      this.noiseBurst(heavy ? 0.22 : 0.12, heavy ? 500 : 900, heavy ? 0.22 : 0.13, 'lowpass');
      this.tone(heavy ? 90 : 150, heavy ? 0.2 : 0.1, 0.18, 'sine', heavy ? 40 : 70);
    }

    parry() {
      this.tone(2100, 0.16, 0.07, 'triangle', 2600);
      this.tone(3130, 0.22, 0.045, 'sine', 2900);
      this.noiseBurst(0.12, 5200, 0.1, 'highpass');
    }

    block() {
      this.noiseBurst(0.12, 800, 0.12, 'bandpass');
      this.tone(120, 0.08, 0.1, 'square', 90);
    }

    throwSound() {
      this.noiseBurst(0.12, 3000, 0.07, 'highpass');
    }

    arrowShot() {
      this.tone(900, 0.12, 0.05, 'triangle', 300);
      this.noiseBurst(0.16, 2200, 0.05, 'highpass');
    }

    death() {
      this.tone(180, 0.4, 0.08, 'sawtooth', 50);
      this.noiseBurst(0.5, 300, 0.16, 'lowpass');
    }

    playerHit() {
      this.noiseBurst(0.3, 350, 0.3, 'lowpass');
      this.tone(70, 0.3, 0.22, 'sine', 35);
    }

    thunder(power) {
      if (!this.ctx || !this.enabled) return;
      power = power || 1;
      this.noiseBurst(1.7 * power, 90, 0.24 * power, 'lowpass');
      this.tone(42, 1.4 * power, 0.2 * power, 'sine', 28);
      this.noiseBurst(0.22, 800, 0.1 * power, 'highpass');
    }

    pickup() {
      this.tone(880, 0.12, 0.06, 'triangle', 1320);
      this.tone(1320, 0.2, 0.04, 'sine', 1760);
    }

    special() {
      this.tone(160, 0.6, 0.16, 'sawtooth', 40);
      this.noiseBurst(0.7, 4000, 0.18, 'bandpass');
    }

    ui() {
      this.tone(660, 0.07, 0.035, 'square', 880);
    }

    taiko(power) {
      if (!this.ctx || !this.enabled) return;
      this.tone(power ? 58 : 74, 0.5, power ? 0.22 : 0.12, 'sine', 38);
      this.noiseBurst(0.18, 200, 0.12, 'lowpass');
    }
  }

  BS.audio = new AudioSys();
})();
