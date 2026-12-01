/* Bloody Samurai - game director: camera, waves, combat resolution, HUD, menus */
(function () {
  'use strict';
  const BS = window.BS;
  const U = BS.util;
  const A = BS.art;

  const VIEW_W = 512;
  const VIEW_H = 288;
  const GY = 234;
  const WORLD_W = 1560;
  const CAM_MAX = WORLD_W - VIEW_W;
  const TAU = Math.PI * 2;

  const WAVES = [
    {
      name: 'THE RONIN',
      sub: 'MASTERLESS BLADES IN THE RAIN',
      spawns: [
        ['ronin', -1],
        ['ronin', 1],
      ],
    },
    {
      name: 'SHADOW NINJA',
      sub: 'THEY STRIKE BETWEEN DROPS',
      spawns: [
        ['ninja', 1],
        ['ninja', -1],
        ['ninja', 1],
      ],
    },
    {
      name: 'ASH ARCHERS',
      sub: 'DEATH FROM THE RUINS',
      spawns: [
        ['archer', 1],
        ['ronin', -1],
        ['archer', -1],
        ['ronin', 1],
      ],
    },
    {
      name: 'THE BRUTE',
      sub: 'A WALL OF SCAR AND IRON',
      spawns: [
        ['brute', 1],
        ['ninja', -1],
        ['ninja', 1],
      ],
    },
    {
      name: 'THE ONI GENERAL',
      sub: 'ONLY ONE STORM ENDS TONIGHT',
      spawns: [
        ['boss', 1],
        ['ronin', -1],
        ['ronin', 1],
      ],
      boss: true,
    },
  ];

  function clamp(v, a, b) {
    return v < a ? a : v > b ? b : v;
  }

  function panel(ctx, x, y, w, h, accent) {
    ctx.fillStyle = 'rgba(6, 5, 9, 0.66)';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = accent || 'rgba(140, 26, 32, 0.38)';
    ctx.fillRect(x, y, w, 1);
    ctx.fillRect(x, y + h - 1, w, 1);
    ctx.fillRect(x, y, 1, h);
    ctx.fillRect(x + w - 1, y, 1, h);
    // little blade-cut corner marks
    ctx.fillStyle = 'rgba(168, 124, 40, 0.65)';
    ctx.fillRect(x + 3, y + 3, 4, 1);
    ctx.fillRect(x + w - 7, y + h - 4, 4, 1);
  }

  class Game {
    constructor() {
      this.canvas = document.getElementById('game');
      this.ctx = this.canvas.getContext('2d');
      this.ctx.imageSmoothingEnabled = false;

      this.loadingEl = document.getElementById('loading');
      this.touchEl = document.getElementById('touch');
      this.stickEl = document.getElementById('stick');
      this.stickKnob = document.getElementById('stickKnob');
      this.pauseMenu = document.getElementById('pauseMenu');
      this.btnPause = document.getElementById('btnPause');
      this.btnMute = document.getElementById('btnMute');
      this.btnResume = document.getElementById('btnResume');
      this.btnRestart = document.getElementById('btnRestart');
      this.btnMenuMute = document.getElementById('btnMenuMute');

      this.quality = this.detectQuality();
      this.ready = false;
      this.state = 'boot';
      this.time = 0;
      this.titleT = 0;
      this.last = 0;
      this.camX = 0;
      this.rawKeys = new Set();
      this.touchX = 0;
      this.stickId = null;
      this.prevBlockKey = false;
      this.coarse = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);

      this.player = null;
      this.enemies = [];
      this.projectiles = [];
      this.shockwaves = [];
      this.spawnQueue = [];
      this.floaters = [];
      this.boss = null;
      this.enemySeq = 0;
      this.score = 0;
      this.kills = 0;
      this.combo = 0;
      this.comboT = 0;
      this.maxCombo = 0;
      this.wave = 0;
      this.waveT = 0;
      this.waveState = 'intermission';
      this.hitstop = 0;
      this.slowmoT = 0;
      this.slowmoScale = 1;
      this.flashLevel = 0;
      this.shakeT = 0;
      this.shakePower = 0;
      this.deathT = 0;
      this.victoryT = 0;
      this.bossDown = false;
      this.hintT = 0;
      this.banner = { title: '', sub: '', t: 0, scale: 2 };
      this.effects = null;
      this.bg = null;
      this.best = this.loadBest();

      this.bindUI();
      this.bindKeyboard();
      this.bindPointer();
      this.bindTouch();
      this.refreshUI();
      this.updateMuteUI();

      // Let the loading screen paint before the procedural art is generated.
      requestAnimationFrame(() => {
        setTimeout(() => this.boot(), 30);
      });
    }

    // ------------------------------------------------------------ setup
    detectQuality() {
      const mem = navigator.deviceMemory || 8;
      const cores = navigator.hardwareConcurrency || 8;
      if (mem <= 4 || cores <= 4) return 2;
      if (mem <= 6 || cores <= 6) return 1;
      return 0;
    }

    loadBest() {
      try {
        return parseInt(localStorage.getItem('bs_best') || '0', 10) || 0;
      } catch (e) {
        return 0;
      }
    }

    saveBest() {
      if (this.score > this.best) {
        this.best = this.score;
        try {
          localStorage.setItem('bs_best', String(this.best));
        } catch (e) {}
      }
    }

    boot() {
      try {
        this.bg = A.buildBackground();
        A.buildAll();
        this.effects = new BS.Effects(this.bg, this.quality);
        this.effects.setQuality(this.quality);
        this.buildTitleScene();
        this.ready = true;
        this.state = 'title';
        this.loadingEl.hidden = true;
        this.refreshUI();
        this.last = performance.now();
        const loop = (now) => {
          const dt = Math.min(0.05, Math.max(0, (now - this.last) / 1000));
          this.last = now;
          this.tick(dt);
          this.render();
          requestAnimationFrame(loop);
        };
        requestAnimationFrame(loop);
      } catch (err) {
        console.error('Bloody Samurai failed to boot', err);
        this.loadingEl.textContent = 'THE BLADE BROKE - RELOAD THE PAGE';
        this.loadingEl.style.animation = 'none';
      }
    }

    buildTitleScene() {
      this.titlePlayer = new BS.Fighter('player', 160, this, { facing: 1 });
      this.titleRonin = new BS.Fighter('ronin', 350, this, { facing: -1 });
      this.titlePlayer.state = 'idle';
      this.titleRonin.state = 'idle';
      this.titlePlayer.pose = BS.basePose();
      this.titleRonin.pose = BS.basePose();
      this.titlePlayer.updateVisuals(0, this);
      this.titleRonin.updateVisuals(0, this);
      this.camX = 360;
    }

    // ------------------------------------------------------------ state
    startGame() {
      if (!this.ready) return;
      this.audioUnlock();
      if (BS.audio) BS.audio.taiko(true);
      this.state = 'playing';
      this.score = 0;
      this.kills = 0;
      this.combo = 0;
      this.comboT = 0;
      this.maxCombo = 0;
      this.wave = 0;
      this.waveT = 1.3;
      this.waveState = 'intermission';
      this.boss = null;
      this.bossDown = false;
      this.deathT = 0;
      this.victoryT = 0;
      this.hitstop = 0;
      this.slowmoT = 0;
      this.slowmoScale = 1;
      this.flashLevel = 0;
      this.shakeT = 0;
      this.shakePower = 0;
      this.hintT = this.coarse ? 0 : 14;
      this.banner = { title: '', sub: '', t: 0, scale: 2 };
      this.enemies.length = 0;
      this.projectiles.length = 0;
      this.shockwaves.length = 0;
      this.spawnQueue.length = 0;
      this.floaters.length = 0;
      this.rawKeys.clear();
      this.touchX = 0;
      this.stickId = null;
      this.prevBlockKey = false;
      this.resetStick();
      this.player = new BS.Fighter('player', 150, this, { facing: 1 });
      this.player.id = 'p';
      this.camX = clamp(this.player.x - 196, 0, CAM_MAX);
      this.effects.reset();
      this.effects.setQuality(this.quality);
      this.showPauseMenu(false);
      this.refreshUI();
    }

    togglePause() {
      if (this.state === 'playing') {
        this.audioUnlock();
        this.state = 'paused';
        this.showPauseMenu(true);
        this.refreshUI();
        if (BS.audio) BS.audio.ui();
      } else if (this.state === 'paused') {
        this.state = 'playing';
        this.showPauseMenu(false);
        this.refreshUI();
        if (BS.audio) BS.audio.ui();
      }
    }

    showPauseMenu(show) {
      this.pauseMenu.hidden = !show;
      if (show) this.updateMuteUI();
    }

    refreshUI() {
      const playing = this.state === 'playing';
      const paused = this.state === 'paused';
      const inRun = playing || paused || this.state === 'dying';
      this.btnPause.hidden = !inRun;
      this.btnPause.textContent = paused ? '▶' : 'II';
      this.touchEl.hidden = !playing;
      this.touchEl.classList.toggle('active', playing);
      if (!playing) this.touchX = 0;
      if (paused) {
        this.pauseMenu.hidden = false;
      } else if (!paused && !this.pauseMenu.hidden && this.state !== 'paused') {
        this.pauseMenu.hidden = true;
      }
    }

    updateMuteUI() {
      const on = BS.audio ? BS.audio.enabled : true;
      if (this.btnMute) {
        this.btnMute.textContent = on ? '♪' : '✕';
        this.btnMute.setAttribute('aria-label', on ? 'Mute sound' : 'Enable sound');
        this.btnMute.title = on ? 'Mute sound' : 'Enable sound';
      }
      if (this.btnMenuMute) this.btnMenuMute.textContent = 'SOUND: ' + (on ? 'ON' : 'OFF');
    }

    audioUnlock() {
      if (BS.audio && BS.audio.enabled) BS.audio.unlock();
    }

    toggleMute() {
      if (!BS.audio) return;
      const wantMute = BS.audio.enabled;
      BS.audio.setMuted(wantMute);
      if (!wantMute) {
        BS.audio.unlock();
        BS.audio.ui();
      }
      this.updateMuteUI();
    }

    // ------------------------------------------------------------ input
    bindUI() {
      this.btnPause.addEventListener('click', (e) => {
        e.preventDefault();
        this.togglePause();
      });
      this.btnMute.addEventListener('click', (e) => {
        e.preventDefault();
        this.audioUnlock();
        this.toggleMute();
      });
      this.btnResume.addEventListener('click', (e) => {
        e.preventDefault();
        this.togglePause();
      });
      this.btnRestart.addEventListener('click', (e) => {
        e.preventDefault();
        this.startGame();
      });
      this.btnMenuMute.addEventListener('click', (e) => {
        e.preventDefault();
        this.toggleMute();
      });
      document.addEventListener('visibilitychange', () => {
        if (document.hidden && this.state === 'playing') this.togglePause();
      });
      window.addEventListener('blur', () => this.releaseAllInput());
    }

    bindKeyboard() {
      window.addEventListener('keydown', (e) => {
        const k = e.key.toLowerCase();
        if (k === 'arrowleft' || k === 'arrowright' || k === 'arrowup' || k === 'arrowdown' || k === ' ') e.preventDefault();
        if (k === 'control' || k === 'alt' || k === 'meta' || k === 'tab' || /^f\d+$/.test(k)) return;
        this.audioUnlock();
        this.rawKeys.add(k);

        if (this.state === 'title') {
          if (!e.repeat && k !== 'shift') this.startGame();
          return;
        }
        if (this.state === 'gameover' || this.state === 'victory') {
          if (!e.repeat && k !== 'shift' && (k === 'enter' || k === 'r' || k === ' ')) this.startGame();
          return;
        }
        if (k === 'p' || k === 'escape') {
          if (!e.repeat) this.togglePause();
          return;
        }
        if (k === 'm') {
          if (!e.repeat) this.toggleMute();
          return;
        }
        if (this.state !== 'playing' || e.repeat) return;
        if (k === 'j' || k === 'z') this.doAction('attack');
        else if (k === 'k' || k === 'x') this.doAction('heavy');
        else if (k === 'l' || k === 'c') this.doAction('throw');
        else if (k === 'shift' || k === ' ') this.doAction('dash');
        else if (k === 'e' || k === 'q') this.doAction('special');
      });

      window.addEventListener('keyup', (e) => {
        this.rawKeys.delete(e.key.toLowerCase());
      });
    }

    bindPointer() {
      this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
      this.canvas.addEventListener('pointerdown', (e) => {
        this.audioUnlock();
        this.coarse = this.coarse || e.pointerType === 'touch';
        if (e.button === 2) {
          if (this.state === 'playing' && this.player) {
            this.player.blockHeld = true;
            this.player.pressBlock(true);
          }
          e.preventDefault();
          return;
        }
        if (this.state === 'title') {
          this.startGame();
          e.preventDefault();
          return;
        }
        if (this.state === 'gameover' || this.state === 'victory') {
          this.startGame();
          e.preventDefault();
          return;
        }
        if (this.state === 'playing') {
          this.doAction('attack');
        }
        e.preventDefault();
      });
      window.addEventListener('pointerup', (e) => {
        if (e.button === 2 && this.state === 'playing' && this.player) {
          this.player.blockHeld = false;
          this.player.pressBlock(false);
        }
      });
    }

    bindTouch() {
      if (!this.stickEl) return;
      const stick = this.stickEl;
      const knob = this.stickKnob;
      let cx = 0;
      let cy = 0;
      let maxR = 34;

      const updateStick = (e) => {
        const dx = e.clientX - cx;
        const dy = e.clientY - cy;
        const len = Math.hypot(dx, dy) || 1;
        const cl = Math.min(1, len / maxR);
        const kx = (dx / len) * cl * maxR * 0.58;
        const ky = (dy / len) * cl * maxR * 0.58;
        knob.style.transform = 'translate(-50%, -50%) translate(' + kx + 'px, ' + ky + 'px)';
        this.touchX = Math.abs(dx) > maxR * 0.22 ? clamp(dx / maxR, -1, 1) : 0;
      };

      stick.addEventListener('pointerdown', (e) => {
        if (this.state !== 'playing') return;
        this.audioUnlock();
        const r = stick.getBoundingClientRect();
        cx = r.left + r.width / 2;
        cy = r.top + r.height / 2;
        maxR = r.width * 0.34;
        this.stickId = e.pointerId;
        try {
          stick.setPointerCapture(e.pointerId);
        } catch (err) {}
        updateStick(e);
        e.preventDefault();
      });
      stick.addEventListener('pointermove', (e) => {
        if (e.pointerId !== this.stickId) return;
        updateStick(e);
        e.preventDefault();
      });
      const endStick = (e) => {
        if (e.pointerId !== this.stickId) return;
        this.stickId = null;
        this.touchX = 0;
        this.resetStick();
      };
      stick.addEventListener('pointerup', endStick);
      stick.addEventListener('pointercancel', endStick);
      stick.addEventListener('lostpointercapture', endStick);

      document.querySelectorAll('.tbtn').forEach((btn) => {
        const act = btn.dataset.act;
        btn.addEventListener('pointerdown', (e) => {
          if (this.state !== 'playing') return;
          this.audioUnlock();
          try {
            btn.setPointerCapture(e.pointerId);
          } catch (err) {}
          btn.classList.add('down');
          this.doAction(act, true);
          e.preventDefault();
          e.stopPropagation();
        });
        const release = (e) => {
          btn.classList.remove('down');
          if (act === 'guard') this.doAction('guard', false);
          if (e) e.preventDefault();
        };
        btn.addEventListener('pointerup', release);
        btn.addEventListener('pointercancel', release);
        btn.addEventListener('lostpointercapture', release);
      });
    }

    resetStick() {
      if (this.stickKnob) this.stickKnob.style.transform = 'translate(-50%, -50%)';
    }

    releaseAllInput() {
      this.rawKeys.clear();
      this.touchX = 0;
      this.prevBlockKey = false;
      this.resetStick();
      if (this.player) {
        this.player.blockHeld = false;
        this.player.moveX = 0;
        if (this.player.state === 'block' || this.player.state === 'parry') this.player.pressBlock(false);
      }
    }

    autoFace() {
      const p = this.player;
      if (!p) return;
      if (this.rawKeys.has('a') || this.rawKeys.has('arrowleft') || this.rawKeys.has('d') || this.rawKeys.has('arrowright')) return;
      let best = null;
      let bestDist = 96;
      for (const e of this.enemies) {
        if (!e.alive || e.state === 'spawn') continue;
        const d = Math.abs(e.x - p.x);
        if (d < bestDist) {
          bestDist = d;
          best = e;
        }
      }
      if (best) p.faceTo(best.x);
    }

    doAction(action, down) {
      const p = this.player;
      if (!p || p.state === 'dead') return;
      if (down !== false && (action === 'attack' || action === 'heavy' || action === 'throw' || action === 'special')) this.autoFace();
      switch (action) {
        case 'attack':
          if (down !== false) p.pressAttack();
          break;
        case 'heavy':
          if (down !== false) p.pressHeavy();
          break;
        case 'throw':
          if (down !== false) p.pressThrow();
          break;
        case 'dash':
          if (down !== false) p.pressDash();
          break;
        case 'guard':
          p.blockHeld = down !== false;
          p.pressBlock(down !== false);
          break;
        case 'special':
          if (down !== false && p.ki >= 100 && p.canAct) p.startSpecial();
          break;
      }
    }

    // ------------------------------------------------------------ update
    tick(dt) {
      if (!this.ready) return;
      this.time += dt;
      switch (this.state) {
        case 'title':
          this.updateTitle(dt);
          break;
        case 'paused':
          break;
        case 'playing':
        case 'dying':
          this.updateGame(dt);
          break;
        case 'gameover':
        case 'victory':
          this.updateAmbient(dt);
          break;
      }
    }

    updateTitle(dt) {
      this.titleT += dt;
      this.camX = 520 + Math.sin(this.titleT * 0.11) * 170;
      const tp = this.titlePlayer;
      const tr = this.titleRonin;
      const b = Math.sin(this.titleT * 1.9);
      const b2 = Math.sin(this.titleT * 1.9 + 0.7);
      tp.x = this.camX + 156;
      tr.x = this.camX + 360;
      tp.pose = BS.basePose();
      tp.pose.crouch = 0.7 + b * 0.5;
      tp.pose.lean = 0.035 + b * 0.008;
      tp.pose.armR = [0.3 + b2 * 0.02, 0.4];
      tp.pose.head = 0.03 + b * 0.01;
      tr.pose = BS.basePose();
      tr.pose.crouch = 0.6 + Math.sin(this.titleT * 1.4 + 1) * 0.4;
      tr.pose.head = -0.02 + b2 * 0.01;
      tp.updateVisuals(dt, this);
      tr.updateVisuals(dt, this);
      this.effects.update(dt, this.camX, 100);
      this.updateFloaters(dt);
    }

    updateGame(dt) {
      const p = this.player;
      if (!p) return;
      this.banner.t = Math.max(0, this.banner.t - dt);
      if (this.hintT > 0) this.hintT = Math.max(0, this.hintT - dt);
      this.shakeT = Math.max(0, this.shakeT - dt);
      this.flashLevel = Math.max(0, this.flashLevel - dt * 2.4);
      if (this.comboT > 0) {
        this.comboT -= dt;
        if (this.comboT <= 0) this.combo = 0;
      }

      // Vertical slice of time: hitstop freezes the actors but the storm continues.
      if (this.hitstop > 0) {
        this.hitstop = Math.max(0, this.hitstop - dt);
        this.effects.update(dt * 0.35, this.camX, p.hp);
        this.updateFloaters(dt * 0.4);
        this.updateShake(dt);
        return;
      }

      let scale = 1;
      if (this.slowmoT > 0) {
        this.slowmoT = Math.max(0, this.slowmoT - dt);
        scale = this.slowmoScale;
      }
      this.updateShake(dt);
      this.updateWorld(dt * scale, dt);
    }

    updateWorld(dt, rawDt) {
      const p = this.player;
      if (!p) return;

      if (this.state === 'playing') {
        let move = 0;
        if (this.rawKeys.has('a') || this.rawKeys.has('arrowleft')) move -= 1;
        if (this.rawKeys.has('d') || this.rawKeys.has('arrowright')) move += 1;
        p.moveX = clamp(move + this.touchX, -1, 1);
        const blockKey = this.rawKeys.has('s') || this.rawKeys.has('arrowdown');
        if (blockKey !== this.prevBlockKey && p.state !== 'attack' && p.state !== 'hurt' && p.state !== 'stagger') {
          this.prevBlockKey = blockKey;
          p.blockHeld = blockKey;
          p.pressBlock(blockKey);
        }
      } else {
        p.moveX = 0;
      }

      p.update(dt, this);

      // Delayed spawns keep waves readable.
      for (let i = this.spawnQueue.length - 1; i >= 0; i--) {
        const q = this.spawnQueue[i];
        q.delay -= rawDt;
        if (q.delay <= 0) {
          this.spawnEnemy(q.type, q.side);
          this.spawnQueue.splice(i, 1);
        }
      }

      for (let i = 0; i < this.enemies.length; i++) this.enemies[i].update(dt, this);
      this.updateProjectiles(dt);
      this.updateShockwaves(dt);

      if (this.state === 'playing') {
        this.resolveHits();
        this.updateWaves(rawDt);
      }

      this.separate();
      this.updateCamera(rawDt);
      this.effects.update(dt, this.camX, p.hp);
      this.updateFloaters(dt);

      for (let i = this.enemies.length - 1; i >= 0; i--) {
        const e = this.enemies[i];
        if (e.state === 'dead' && e.deadT > 4.2) this.enemies.splice(i, 1);
      }
      for (let i = this.projectiles.length - 1; i >= 0; i--) {
        if (this.projectiles[i].dead) this.projectiles.splice(i, 1);
      }

      if (this.state === 'dying') {
        this.deathT -= rawDt;
        if (this.deathT <= 0) {
          this.state = 'gameover';
          this.saveBest();
          this.refreshUI();
          if (BS.audio) BS.audio.taiko(false);
        }
      } else if (this.bossDown && this.state === 'playing') {
        this.victoryT -= rawDt;
        if (this.victoryT <= 0) {
          this.state = 'victory';
          this.saveBest();
          this.refreshUI();
          if (BS.audio) BS.audio.taiko(true);
        }
      }
    }

    updateAmbient(dt) {
      if (!this.player) return;
      this.player.moveX = 0;
      this.player.update(dt, this);
      for (const e of this.enemies) e.update(dt, this);
      this.updateProjectiles(dt);
      this.updateShockwaves(dt);
      this.updateCamera(dt);
      this.effects.update(dt, this.camX, this.player.hp);
      this.updateFloaters(dt);
      this.shakeT = Math.max(0, this.shakeT - dt);
      this.flashLevel = Math.max(0, this.flashLevel - dt * 2.4);
    }

    updateShake(dt) {
      if (this.shakeT <= 0) this.shakePower = 0;
    }

    updateCamera(dt) {
      if (!this.player) return;
      const look = this.player.facing * 18;
      let target = this.player.x - 196 + look;
      if (this.boss && this.boss.state !== 'dead') {
        target = (this.player.x + this.boss.x) * 0.5 - VIEW_W * 0.5;
      }
      target = clamp(target, 0, CAM_MAX);
      this.camX += (target - this.camX) * Math.min(1, dt * 6);
      this.camX = clamp(this.camX, 0, CAM_MAX);
    }

    updateFloaters(dt) {
      for (let i = this.floaters.length - 1; i >= 0; i--) {
        const f = this.floaters[i];
        f.life -= dt;
        f.y += f.vy * dt;
        f.vy *= 0.93;
        if (f.life <= 0) this.floaters.splice(i, 1);
      }
    }

    // ------------------------------------------------------------ waves & spawns
    updateWaves(dt) {
      if (this.bossDown || this.state !== 'playing') return;
      if (this.waveState === 'intermission') {
        this.waveT -= dt;
        if (this.waveT <= 0) this.beginWave(this.wave);
      } else if (this.waveState === 'active') {
        if (this.spawnQueue.length === 0 && !this.enemies.some((e) => e.alive)) {
          if (this.wave >= WAVES.length - 1) {
            if (!this.bossDown) {
              this.bossDown = true;
              this.victoryT = 1.6;
            }
          } else {
            this.waveState = 'cleared';
            this.waveT = 2.2;
            this.banner = { title: 'WAVE CLEAR', sub: 'STEEL REMEMBERS', t: 2.2, scale: 3 };
            this.score += Math.round(250 * (1 + this.wave * 0.3));
            this.healPlayer(28);
            this.player.ki = Math.min(100, this.player.ki + 35);
            this.combo = 0;
            this.comboT = 0;
            if (BS.audio) BS.audio.pickup();
          }
        }
      } else if (this.waveState === 'cleared') {
        this.waveT -= dt;
        if (this.waveT <= 0) {
          this.wave++;
          this.waveState = 'intermission';
          this.waveT = 1.0;
        }
      }
    }

    beginWave(index) {
      this.wave = index;
      this.waveState = 'active';
      const def = WAVES[index];
      this.banner = {
        title: 'WAVE ' + (index + 1) + ' - ' + def.name,
        sub: def.sub,
        t: 3.3,
        scale: 2,
      };
      this.spawnQueue = def.spawns.map((s, i) => ({ type: s[0], side: s[1], delay: 0.12 + i * 0.24 }));
      if (def.boss) {
        this.slowmo(1.0, 0.5);
        this.flashLevel = 0.65;
        if (BS.audio) BS.audio.taiko(true);
      } else if (BS.audio) {
        BS.audio.taiko(false);
      }
    }

    spawnEnemy(type, side) {
      const p = this.player;
      const e = new BS.Fighter(type, 0, this, { spawn: true, facing: side < 0 ? 1 : -1 });
      e.id = 'e' + ++this.enemySeq;

      const leftBound = this.camX + 30;
      const rightBound = this.camX + VIEW_W - 30;
      let x;
      if (side < 0) x = clamp(p.x - 196, leftBound, rightBound);
      else x = clamp(p.x + 196, leftBound, rightBound);
      x += U.rand(-14, 14);
      x = clamp(x, 26, WORLD_W - 26);
      e.x = x;
      e.spawnX = x;
      e.faceTo(p.x);
      e.attackCd = U.rand(0.8, 1.7);
      this.enemies.push(e);
      if (e.isBoss) {
        this.boss = e;
        this.banner = { title: 'THE ONI GENERAL', sub: 'BLOOD OF THE OLD WAR', t: 3.2, scale: 3 };
        this.slowmo(1.2, 0.4);
      }
      this.spawnSmoke(x, e);
      this.effects.spawnDust(x, GY, 10, side);
      if (BS.audio) BS.audio.noiseBurst(0.3, 480, 0.05, 'lowpass');
    }

    spawnSmoke(x, fighter) {
      const y = GY - 44;
      this.effects.spawnDust(x, y, this.quality >= 2 ? 6 : 11, 0);
      this.effects.spawnDust(x, y + 22, this.quality >= 2 ? 5 : 9, 0);
      if (this.quality < 2) this.effects.spawnSparks(x, y, 0, 3, ['#5b4b50', '#2a222b', '#8a7a78']);
    }

    healPlayer(n) {
      const p = this.player;
      if (!p) return;
      const before = p.hp;
      p.hp = Math.min(p.maxHp, p.hp + n);
      if (p.hp > before) this.addFloater('+' + (p.hp - before), p.x, GY - 126, '#7fd88a', 1);
    }

    // ------------------------------------------------------------ combat
    resolveHits() {
      const attackers = [this.player].concat(this.enemies);
      for (const atk of attackers) {
        if (!atk || !atk.alive || atk.state !== 'attack' || !atk.attack) continue;
        const def = atk.attack.def;
        if (!def.hits || !def.hits.length) continue;
        const t = atk.attack.t;
        const targets = atk.isPlayer ? this.enemies : [this.player];
        for (let hi = 0; hi < def.hits.length; hi++) {
          const h = def.hits[hi];
          if (t < h.from || t > h.to) continue;
          for (const target of targets) {
            if (!target || !target.alive || target.state === 'spawn') continue;
            const key = hi + ':' + target.id;
            if (atk.attack.hits.has(key)) continue;
            const dx = target.x - atk.x;
            if (Math.abs(dx) > (h.reach || 60) + 8) continue;
            if (dx * atk.facing < -10) continue;
            atk.attack.hits.add(key);
            const res = target.receiveHit(h, atk, this);
            if (!res) continue;
            this.onHitConfirm(atk, target, res, h);
          }
        }
      }
    }

    onHitConfirm(atk, target, res, hit) {
      if (atk.isPlayer) {
        if (res.parried) return;
        if (res.blocked) {
          this.addFloater('BLOCK', target.x, GY - 78, '#9fb4d8', 1);
          return;
        }
        this.creditHit(target, hit.dmg, hit.dmg >= 18);
      } else if (target.isPlayer) {
        if (res.parried || res.blocked) return;
        this.combo = 0;
        this.comboT = 0;
        target.invulnT = Math.max(target.invulnT, 0.28);
        this.addFloater(String(hit.dmg), target.x, GY - 82, '#ff5a4a', 2);
      }
    }

    creditHit(target, dmg, big) {
      const p = this.player;
      this.combo++;
      this.comboT = 1.65;
      if (this.combo > this.maxCombo) this.maxCombo = this.combo;
      const mult = 1 + Math.min(4, Math.floor(this.combo / 5));
      this.score += Math.round(dmg * 2.2 * mult);
      if (p) p.ki = Math.min(100, p.ki + 6);
      this.addFloater(String(Math.round(dmg)), target.x + U.rand(-4, 4), GY - 80, big ? '#ff9a7a' : '#f2e6cf', big ? 2 : 1);
      if (this.combo > 0 && this.combo % 5 === 0) {
        this.addFloater(this.combo + ' HIT', p ? p.x : target.x, GY - 118, '#e8c463', 2);
      }
      if (p && this.combo > 0 && this.combo % 10 === 0) {
        this.addFloater('BLOOD FRENZY', target.x, GY - 140, '#d63a3a', 2);
      }
    }

    addFloater(text, x, y, color, scale) {
      this.floaters.push({
        text: String(text),
        x,
        y,
        vy: -30,
        life: 0.8,
        maxLife: 0.8,
        color: color || '#f2e6cf',
        scale: scale || 1,
      });
      if (this.floaters.length > 30) this.floaters.shift();
    }

    specialHit(player, enemy) {
      if (!enemy || !enemy.alive) return;
      const hit = { dmg: 52, knock: 320, hitstop: 0.12, guardBreak: true };
      const res = enemy.receiveHit(hit, player, this);
      if (!res) return;
      this.effects.bloodBurst(enemy.x, GY - 64, player.facing, true);
      this.effects.spawnSparks(enemy.x, GY - 64, player.facing, 10, ['#ffd36a', '#ff6a4a', '#fff6d8']);
      this.effects.stain(enemy.x, 252, 8, 0.6);
      this.shake(7, 0.28);
      this.flashLevel = Math.max(this.flashLevel, 0.35);
      this.creditHit(enemy, 52, true);
      if (BS.audio) BS.audio.hit(true);
    }

    onParry(player, enemy) {
      this.slowmo(0.22, 0.2);
      this.shake(4, 0.18);
      this.score += 120;
      this.addFloater('PARRY', player.x, GY - 96, '#e8f2ff', 2);
      this.effects.spawnSparks(player.x + player.facing * 12, GY - 62, -player.facing, 12, ['#e8f2ff', '#fff6d8', '#9fb4d8']);
      if (BS.audio) BS.audio.parry();
    }

    onKill(enemy, killer) {
      this.kills++;
      const value = enemy.isBoss ? 1200 : enemy.type === 'brute' ? 800 : 320;
      this.score += value;
      this.effects.spawnSoul(enemy.x, GY - 86);
      this.effects.stain(enemy.x, 252, enemy.isBoss ? 10 : 6, 0.55);
      this.addFloater(enemy.isBoss ? 'SLAIN' : 'KILL', enemy.x, GY - 104, enemy.isBoss ? '#e8c463' : '#d63a3a', enemy.isBoss ? 3 : 1);
      if (this.player && this.player.alive) {
        this.player.hp = Math.min(this.player.maxHp, this.player.hp + 2);
        this.player.ki = Math.min(100, this.player.ki + 10);
      }
      if (BS.audio) BS.audio.death();
    }

    onBossKilled(boss) {
      if (this.bossDown) return;
      this.bossDown = true;
      this.victoryT = 2.5;
      this.slowmo(1.9, 0.3);
      this.flashLevel = 1;
      this.shake(10, 0.6);
      this.score += 5000;
      this.banner = { title: 'THE ONI FALLS', sub: 'THE STORM BEGINS TO FADE', t: 3.1, scale: 2 };
      if (BS.audio) BS.audio.taiko(true);
      for (const e of this.enemies) {
        if (e !== boss && e.alive) e.die(this, this.player);
      }
    }

    onPlayerDeath() {
      this.state = 'dying';
      this.deathT = 2.6;
      this.slowmo(1.5, 0.3);
      this.combo = 0;
      this.comboT = 0;
      this.shake(9, 0.5);
      this.saveBest();
      this.refreshUI();
      if (BS.audio) BS.audio.death();
    }

    shake(power, dur) {
      this.shakePower = Math.max(this.shakePower, power);
      this.shakeT = Math.max(this.shakeT, dur);
    }

    slowmo(dur, scale) {
      this.slowmoT = Math.max(this.slowmoT, dur);
      this.slowmoScale = scale || 0.35;
    }

    bloodBurst(x, y, dir, big) {
      this.effects.bloodBurst(x, y, dir, big);
    }

    spawnSparks(x, y, dir, count, palette) {
      this.effects.spawnSparks(x, y, dir, count, palette);
    }

    spawnDust(x, y, count, dir) {
      this.effects.spawnDust(x, y, count, dir);
    }

    shockwave(x, dmg) {
      this.shockwaves.push({ x, t: 0, life: 0.7, dmg: dmg || 14, hit: false });
      this.effects.spawnDust(x, GY, 12, 0);
      this.shake(5, 0.22);
    }

    spawnPlayerShuriken(player) {
      this.projectiles.push({
        kind: 'kunai',
        friendly: true,
        x: player.x + player.facing * 14,
        y: GY - 62,
        vx: player.facing * 305,
        vy: -4,
        rot: player.facing > 0 ? 0 : Math.PI,
        dmg: 8,
        life: 1.9,
        dead: false,
      });
    }

    spawnEnemyArrow(fighter, speed, dmg) {
      this.projectiles.push({
        kind: 'arrow',
        friendly: false,
        x: fighter.x + fighter.facing * 16,
        y: GY - 60,
        vx: fighter.facing * (speed || 235),
        vy: 0,
        rot: 0,
        dmg: dmg || 10,
        life: 3,
        dead: false,
      });
      if (BS.audio) BS.audio.arrowShot();
    }

    updateProjectiles(dt) {
      for (const pr of this.projectiles) {
        if (pr.dead) continue;
        pr.x += pr.vx * dt;
        pr.y += pr.vy * dt;
        pr.life -= dt;
        if (pr.life <= 0 || pr.x < 8 || pr.x > WORLD_W - 8) {
          pr.dead = true;
          continue;
        }
        if (pr.friendly) {
          for (const e of this.enemies) {
            if (!e.alive || e.state === 'spawn') continue;
            if (Math.abs(e.x - pr.x) > 15) continue;
            const res = e.receiveHit({ dmg: pr.dmg, knock: 72, hitstop: 0.035 }, this.player, this);
            if (res) {
              if (!res.blocked && !res.parried) this.creditHit(e, pr.dmg, false);
              this.effects.spawnSparks(pr.x, pr.y, Math.sign(pr.vx) || 1, 5, ['#e8f2ff', '#9fb4d8']);
              pr.dead = true;
              break;
            }
          }
        } else {
          const p = this.player;
          if (!p || !p.alive) continue;
          if (Math.abs(p.x - pr.x) < 13 && pr.y > GY - 118 && pr.y < GY + 4) {
            const fake = { x: pr.x - Math.sign(pr.vx) * 18, stagger: () => {} };
            const res = p.receiveHit({ dmg: pr.dmg, knock: 70, hitstop: 0.03 }, fake, this);
            if (res) {
              if (!res.parried && !res.blocked) {
                this.combo = 0;
                this.comboT = 0;
                p.invulnT = Math.max(p.invulnT, 0.18);
                this.addFloater(String(pr.dmg), p.x, GY - 82, '#ff5a4a', 1);
              }
              this.effects.spawnSparks(pr.x, pr.y, -Math.sign(pr.vx) || 1, 5);
              pr.dead = true;
            }
          }
        }
      }
      for (let i = this.projectiles.length - 1; i >= 0; i--) {
        if (this.projectiles[i].dead) this.projectiles.splice(i, 1);
      }
    }

    updateShockwaves(dt) {
      const p = this.player;
      for (const w of this.shockwaves) {
        w.t += dt;
        const radius = w.t * 165;
        if (!w.hit && p && p.alive && p.state !== 'dash' && Math.abs(p.x - w.x) < radius + 14) {
          const fake = { x: w.x, stagger: () => {} };
          const res = p.receiveHit({ dmg: w.dmg, knock: 190, hitstop: 0.06 }, fake, this);
          if (res) {
            w.hit = true;
            if (!res.parried && !res.blocked) {
              this.combo = 0;
              this.comboT = 0;
              p.invulnT = Math.max(p.invulnT, 0.3);
            }
          }
        }
      }
      for (let i = this.shockwaves.length - 1; i >= 0; i--) {
        if (this.shockwaves[i].t > this.shockwaves[i].life) this.shockwaves.splice(i, 1);
      }
    }

    separate() {
      const arr = [this.player].concat(this.enemies);
      for (let i = 0; i < arr.length; i++) {
        const a = arr[i];
        if (!a || !a.alive) continue;
        for (let j = i + 1; j < arr.length; j++) {
          const b = arr[j];
          if (!b || !b.alive) continue;
          const dx = b.x - a.x;
          const min = 19 * (a.scale + b.scale) * 0.5;
          if (Math.abs(dx) >= min) continue;
          const dir = dx === 0 ? (Math.random() < 0.5 ? -1 : 1) : Math.sign(dx);
          const push = (min - Math.abs(dx)) * 0.5;
          if (!(a.isPlayer && (a.state === 'attack' || a.state === 'dash'))) {
            a.x -= dir * push;
            a.clampX(this);
          }
          if (!(b.isPlayer && (b.state === 'attack' || b.state === 'dash'))) {
            b.x += dir * push;
            b.clampX(this);
          }
        }
      }
    }

    // ------------------------------------------------------------ render
    render() {
      const ctx = this.ctx;
      ctx.imageSmoothingEnabled = false;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, VIEW_W, VIEW_H);
      if (!this.ready) return;

      if (this.state === 'title') {
        this.drawWorld(ctx, this.camX, true);
        this.drawTitle(ctx);
        return;
      }

      let ox = 0;
      let oy = 0;
      if (this.shakeT > 0) {
        const amp = this.shakePower * Math.min(1, this.shakeT * 9);
        ox = Math.round((Math.random() * 2 - 1) * amp);
        oy = Math.round((Math.random() * 2 - 1) * amp * 0.65);
      }
      ctx.save();
      ctx.translate(ox, oy);
      this.drawWorld(ctx, this.camX, false);
      ctx.restore();

      this.drawHUD(ctx);
      if (this.state === 'gameover') this.drawGameOver(ctx);
      else if (this.state === 'victory') this.drawVictory(ctx);
    }

    drawWorld(ctx, camX, title) {
      const bg = this.bg;
      if (!bg) return;
      ctx.drawImage(bg.sky, 0, 0);

      const farX = -Math.round(camX * 0.16);
      ctx.drawImage(bg.far, farX, 0);

      const midX = -Math.round(camX * 0.48);
      ctx.drawImage(bg.mid, midX, 0);

      // lanterns flicker in the middle distance
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const l of bg.lanterns) {
        const lx = l.x + midX;
        if (lx < -22 || lx > 534) continue;
        const flick = 0.55 + 0.45 * Math.sin(this.time * 4 + l.seed * 6.7);
        ctx.globalAlpha = 0.035 + 0.05 * flick;
        ctx.fillStyle = '#ff9a4a';
        ctx.fillRect(lx - 8, l.y - 8, 16, 16);
        ctx.globalAlpha = 0.05 + 0.08 * flick;
        ctx.fillRect(lx - 4, l.y - 4, 8, 8);
      }
      ctx.restore();

      ctx.drawImage(bg.ground, -Math.round(camX), 0);

      this.effects.drawFog(ctx, camX, this.time);
      this.effects.drawGroundSplashes(ctx, camX);
      this.effects.drawBackParticles(ctx, camX);
      if (!title) this.drawShockwaves(ctx, camX);

      const fighters = title ? [this.titlePlayer, this.titleRonin] : [this.player].concat(this.enemies);
      fighters.sort((a, b) => a.x - b.x);
      for (const f of fighters) {
        if (f) f.draw(ctx, camX, this);
      }

      if (!title) {
        this.effects.drawGibs(ctx, camX);
        this.drawProjectiles(ctx, camX);
        this.effects.drawFrontParticles(ctx, camX);
        this.drawFloaters(ctx, camX);
      }

      // lose reeds and rocks
      const scroll = ((camX * 1.12) % 512 + 512) % 512;
      ctx.save();
      ctx.globalAlpha = 0.92;
      ctx.drawImage(bg.fore, -Math.round(scroll), 0);
      ctx.drawImage(bg.fore, -Math.round(scroll) + 512, 0);
      ctx.restore();

      this.effects.drawRain(ctx, camX);
      this.effects.drawAsh(ctx);
      this.effects.drawLightning(ctx);
      ctx.drawImage(bg.vignette, 0, 0);

      if (!title && this.player) {
        this.effects.drawOverlay(ctx, this.player.hp, this.player.maxHp);
      }
      if (this.flashLevel > 0.01) {
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        ctx.globalAlpha = Math.min(0.5, this.flashLevel * 0.55);
        ctx.fillStyle = '#ffb49a';
        ctx.fillRect(0, 0, VIEW_W, VIEW_H);
        ctx.restore();
      }
    }

    drawProjectiles(ctx, camX) {
      for (const pr of this.projectiles) {
        const x = pr.x - camX;
        if (x < -24 || x > 536) continue;
        if (pr.kind === 'arrow') {
          ctx.save();
          ctx.translate(Math.round(x), Math.round(pr.y));
          ctx.scale(pr.vx < 0 ? -1 : 1, 1);
          ctx.globalAlpha = 0.92;
          ctx.drawImage(A.arrowSprite.c, -A.arrowSprite.ax, -A.arrowSprite.ay);
          ctx.restore();
        } else {
          const sp = A.kunai;
          ctx.save();
          ctx.translate(Math.round(x), Math.round(pr.y));
          ctx.rotate(pr.rot);
          const s = pr.vx < 0 ? -1 : 1;
          ctx.scale(s, 1);
          ctx.drawImage(sp.c, -sp.ax, -sp.ay);
          ctx.restore();
          ctx.save();
          ctx.globalAlpha = 0.18;
          ctx.fillStyle = '#cfd9e8';
          ctx.fillRect(Math.round(x) - Math.sign(pr.vx) * 13, Math.round(pr.y), 10, 1);
          ctx.restore();
        }
      }
    }

    drawShockwaves(ctx, camX) {
      for (const w of this.shockwaves) {
        const r = w.t * 165;
        const x = w.x - camX;
        if (x < -160 || x > 672 || r < 1) continue;
        const a = Math.max(0, 1 - w.t / w.life);
        ctx.save();
        ctx.globalAlpha = a * 0.5;
        ctx.strokeStyle = '#c8b8a0';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.ellipse(x, GY + 8, r, Math.max(2, r * 0.17), 0, 0, TAU);
        ctx.stroke();
        ctx.globalAlpha = a * 0.28;
        ctx.beginPath();
        ctx.ellipse(x, GY + 8, Math.max(1, r - 5), Math.max(2, (r - 5) * 0.17), 0, 0, TAU);
        ctx.stroke();
        ctx.restore();
      }
    }

    drawFloaters(ctx, camX) {
      if (!this.floaters.length) return;
      ctx.save();
      for (const f of this.floaters) {
        const a = Math.min(1, f.life * 4);
        if (a <= 0) continue;
        ctx.globalAlpha = a;
        A.drawText(ctx, f.text, f.x - camX, f.y, f.scale, f.color, 'center', '#07070c');
      }
      ctx.restore();
    }

    // ------------------------------------------------------------ HUD
    drawHUD(ctx) {
      if (this.state === 'gameover' || this.state === 'victory') return;
      const p = this.player;
      if (!p) return;
      const hpFrac = Math.max(0, p.hp / p.maxHp);
      const kiFrac = Math.max(0, Math.min(1, p.ki / 100));
      const low = hpFrac < 0.32;
      const pulse = 0.5 + 0.5 * Math.sin(this.time * (low ? 10 : 4));

      // left: life and ki
      panel(ctx, 8, 8, 184, 40, low ? 'rgba(214,58,58,' + (0.45 + pulse * 0.45) + ')' : null);
      A.drawText(ctx, 'LIFE', 14, 12, 1, '#c9bfa8');
      A.drawText(ctx, Math.max(0, Math.ceil(p.hp)) + '/' + p.maxHp, 186, 12, 1, low ? '#ff8a7a' : '#c9bfa8', 'right');

      ctx.fillStyle = '#21080d';
      ctx.fillRect(14, 21, 172, 7);
      ctx.fillStyle = low ? '#d63a3a' : '#a31a22';
      ctx.fillRect(14, 21, Math.round(172 * hpFrac), 7);
      ctx.fillStyle = 'rgba(255, 190, 160, 0.34)';
      ctx.fillRect(14, 21, Math.round(172 * hpFrac), 1);
      ctx.fillStyle = 'rgba(0,0,0,0.34)';
      for (let i = 1; i < 10; i++) ctx.fillRect(14 + i * 17, 21, 1, 7);

      A.drawText(ctx, 'KI', 14, 32, 1, kiFrac >= 1 ? '#e8c463' : '#7d899f');
      ctx.fillStyle = '#0c1019';
      ctx.fillRect(32, 34, 154, 3);
      ctx.fillStyle = kiFrac >= 1 ? (pulse > 0.5 ? '#d63a3a' : '#e8c463') : '#5f9bc8';
      ctx.fillRect(32, 34, Math.round(154 * kiFrac), 3);
      if (kiFrac >= 1) {
        ctx.fillStyle = 'rgba(232,196,99,0.55)';
        ctx.fillRect(32, 34, 154, 1);
      }

      // right: wave, kills, score
      panel(ctx, 338, 8, 134, 40);
      A.drawText(ctx, 'WAVE ' + Math.min(this.wave + 1, WAVES.length) + '/' + WAVES.length, 344, 12, 1, '#d9d2c0');
      A.drawText(ctx, 'KILLS ' + this.kills, 466, 12, 1, '#a89c86', 'right');
      A.drawText(ctx, 'SCORE ' + this.score, 344, 22, 1, '#a89c86');
      A.drawText(ctx, 'BEST ' + this.best, 466, 32, 1, '#5f565d', 'right');

      // boss bar
      const boss = this.boss;
      if (boss && boss.hp > 0) {
        const w = 296;
        const x = 108;
        const y = 55;
        ctx.fillStyle = 'rgba(5, 4, 8, 0.7)';
        ctx.fillRect(x - 5, y - 16, w + 10, 24);
        A.drawText(ctx, 'THE ONI GENERAL', 256, y - 14, 1, '#e8c463', 'center');
        ctx.fillStyle = '#24070c';
        ctx.fillRect(x, y, w, 7);
        const frac = Math.max(0, boss.hp / boss.maxHp);
        ctx.fillStyle = '#8c1a20';
        ctx.fillRect(x, y, Math.round(w * frac), 7);
        ctx.fillStyle = 'rgba(255,180,140,0.42)';
        ctx.fillRect(x, y, Math.round(w * frac), 1);
        ctx.fillStyle = 'rgba(0,0,0,0.45)';
        for (let i = 1; i < 12; i++) ctx.fillRect(x + i * (w / 12), y, 1, 7);
      }

      // combo
      if (this.combo > 1 && this.comboT > 0) {
        const sc = this.combo >= 10 ? 3 : 2;
        ctx.save();
        ctx.globalAlpha = Math.min(1, this.comboT * 3);
        A.drawTextOutlined(ctx, this.combo + ' HIT', 504, 55, sc, '#e8c463', 'right', '#170409');
        A.drawText(ctx, 'COMBO', 504, 57 + 7 * sc, 1, '#a89c86', 'right');
        ctx.restore();
      }

      // wave banner
      if (this.banner.t > 0) {
        const b = this.banner;
        ctx.save();
        ctx.globalAlpha = Math.min(1, b.t * 2.2);
        ctx.fillStyle = 'rgba(4, 3, 7, 0.4)';
        ctx.fillRect(52, 79, 408, 47);
        ctx.fillStyle = 'rgba(140, 26, 32, 0.66)';
        ctx.fillRect(160, 82, 192, 1);
        ctx.fillRect(206, 119, 100, 1);
        A.drawTextOutlined(ctx, b.title, 256, 89, b.scale || 2, '#e8c463', 'center', '#1c0508');
        if (b.sub) A.drawText(ctx, b.sub, 256, 89 + 7 * (b.scale || 2) + 10, 1, '#b9ab9a', 'center', '#07070c');
        ctx.restore();
      }

      // controls hint for the first moments of a run
      if (this.hintT > 0 && !this.coarse && this.state === 'playing') {
        ctx.save();
        ctx.globalAlpha = Math.min(1, this.hintT * 0.8);
        A.drawText(ctx, 'A/D MOVE   J SLASH   K HEAVY   L KUNAI', 256, 260, 1, '#8d8798', 'center', '#07070c');
        A.drawText(ctx, 'SHIFT DASH   S GUARD   E BLOOD MOON   P PAUSE', 256, 271, 1, '#8d8798', 'center', '#07070c');
        ctx.restore();
      }

      // special ready
      if (p.ki >= 100 && p.alive) {
        const a = 0.55 + 0.45 * Math.sin(this.time * 6);
        ctx.save();
        ctx.globalAlpha = a;
        A.drawTextOutlined(ctx, 'BLOOD MOON READY - E', 256, 246, 1, '#e8c463', 'center', '#2a0507');
        ctx.globalAlpha = 0.07 + a * 0.06;
        ctx.fillStyle = '#8c1a20';
        ctx.fillRect(0, 0, 4, 288);
        ctx.fillRect(508, 0, 4, 288);
        ctx.restore();
      }

      // low-health edge bleed
      if (p.alive && low) {
        ctx.save();
        ctx.globalAlpha = 0.18 + pulse * 0.14;
        ctx.fillStyle = '#8c1a20';
        ctx.fillRect(0, 0, 512, 3);
        ctx.fillRect(0, 285, 512, 3);
        ctx.fillRect(0, 0, 3, 288);
        ctx.fillRect(509, 0, 3, 288);
        ctx.restore();
      }
    }

    drawTitle(ctx) {
      // darken the upper stage so the title sits over the storm
      const g = ctx.createLinearGradient(0, 0, 0, 288);
      g.addColorStop(0, 'rgba(5,4,8,0.78)');
      g.addColorStop(0.52, 'rgba(5,4,8,0.5)');
      g.addColorStop(0.8, 'rgba(5,4,8,0.08)');
      g.addColorStop(1, 'rgba(5,4,8,0.32)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 512, 288);

      ctx.save();
      ctx.globalAlpha = 0.7;
      ctx.fillStyle = '#7d0c14';
      ctx.beginPath();
      ctx.moveTo(0, 76);
      ctx.lineTo(512, 38);
      ctx.lineTo(512, 50);
      ctx.lineTo(0, 88);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      A.drawTextOutlined(ctx, 'BLOODY', 256, 51, 4, '#b81c25', 'center', '#07070c');
      A.drawTextOutlined(ctx, 'SAMURAI', 256, 88, 5, '#d9d2c0', 'center', '#07070c');

      ctx.fillStyle = 'rgba(168, 124, 40, 0.75)';
      ctx.fillRect(166, 132, 180, 1);
      A.drawText(ctx, 'A RAIN-SOAKED TALE OF STEEL', 256, 142, 1, '#a89c86', 'center', '#07070c');

      const blink = 0.5 + 0.5 * Math.sin(this.titleT * 3.2);
      ctx.save();
      ctx.globalAlpha = 0.45 + blink * 0.55;
      A.drawTextOutlined(ctx, this.coarse ? 'TAP TO DRAW YOUR BLADE' : 'PRESS ANY KEY TO DRAW YOUR BLADE', 256, 174, 2, '#e8c463', 'center', '#170409');
      ctx.restore();

      if (this.best > 0) A.drawText(ctx, 'BEST ' + this.best, 504, 14, 1, '#776a70', 'right', '#07070c');

      if (!this.coarse) {
        A.drawText(ctx, 'A/D OR ARROWS MOVE', 256, 220, 1, '#8d8798', 'center', '#07070c');
        A.drawText(ctx, 'J SLASH   K HEAVY   L KUNAI   SHIFT DASH', 256, 232, 1, '#8d8798', 'center', '#07070c');
        A.drawText(ctx, 'S GUARD/PARRY   E BLOOD MOON   P PAUSE   M MUTE', 256, 244, 1, '#8d8798', 'center', '#07070c');
      }

      A.drawText(ctx, 'WAVES OF RONIN, NINJA AND THE ONI GENERAL', 256, 268, 1, '#5f565d', 'center', '#07070c');
    }

    drawGameOver(ctx) {
      ctx.fillStyle = 'rgba(5, 4, 8, 0.74)';
      ctx.fillRect(0, 0, 512, 288);
      ctx.save();
      ctx.globalAlpha = 0.8;
      ctx.fillStyle = '#7d0c14';
      ctx.fillRect(120, 82, 272, 1);
      ctx.restore();
      A.drawTextOutlined(ctx, 'YOU DIED', 256, 94, 4, '#b81c25', 'center', '#07070c');
      A.drawText(ctx, 'THE RAIN CLAIMS ANOTHER', 256, 136, 1, '#a89c86', 'center', '#07070c');
      A.drawText(ctx, 'WAVE ' + Math.min(this.wave + 1, WAVES.length) + '   KILLS ' + this.kills + '   SCORE ' + this.score, 256, 156, 1, '#d9d2c0', 'center', '#07070c');
      if (this.score >= this.best && this.score > 0) {
        A.drawText(ctx, 'NEW BEST', 256, 170, 1, '#e8c463', 'center', '#07070c');
      }
      const blink = 0.5 + 0.5 * Math.sin(this.time * 3.4);
      ctx.save();
      ctx.globalAlpha = 0.45 + blink * 0.55;
      A.drawTextOutlined(ctx, this.coarse ? 'TAP TO RISE AGAIN' : 'PRESS ENTER TO RISE AGAIN', 256, 202, 2, '#d9d2c0', 'center', '#170409');
      ctx.restore();
      if (!this.coarse) A.drawText(ctx, 'R TO RESTART', 256, 226, 1, '#6f6269', 'center', '#07070c');
    }

    drawVictory(ctx) {
      ctx.fillStyle = 'rgba(5, 4, 8, 0.62)';
      ctx.fillRect(0, 0, 512, 288);
      ctx.save();
      ctx.globalAlpha = 0.85;
      ctx.fillStyle = '#a87c28';
      ctx.fillRect(112, 78, 288, 1);
      ctx.fillStyle = '#7d0c14';
      ctx.fillRect(170, 164, 172, 1);
      ctx.restore();
      A.drawTextOutlined(ctx, 'THE STORM ENDS', 256, 88, 4, '#e8c463', 'center', '#07070c');
      A.drawText(ctx, 'THE ONI GENERAL HAS FALLEN', 256, 130, 1, '#d9d2c0', 'center', '#07070c');
      A.drawText(ctx, 'BLOODY SAMURAI', 256, 144, 2, '#b81c25', 'center', '#07070c');
      A.drawText(ctx, 'KILLS ' + this.kills + '   BEST COMBO ' + this.maxCombo + '   SCORE ' + this.score, 256, 172, 1, '#a89c86', 'center', '#07070c');
      if (this.score >= this.best && this.score > 0) A.drawText(ctx, 'NEW BEST', 256, 186, 1, '#e8c463', 'center', '#07070c');
      const blink = 0.5 + 0.5 * Math.sin(this.time * 3.1);
      ctx.save();
      ctx.globalAlpha = 0.45 + blink * 0.55;
      A.drawTextOutlined(ctx, this.coarse ? 'TAP TO WALK AGAIN' : 'PRESS ENTER TO WALK AGAIN', 256, 214, 2, '#d9d2c0', 'center', '#170409');
      ctx.restore();
      if (!this.coarse) A.drawText(ctx, 'R TO RESTART', 256, 238, 1, '#6f6269', 'center', '#07070c');
    }
  }

  const game = new Game();
  BS.game = game;
})();
