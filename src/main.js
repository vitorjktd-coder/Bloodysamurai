import * as THREE from 'three';
import { World } from './world.js';
import { Player } from './player.js';
import { EnemyManager } from './enemies.js';
import { WeaponSystem } from './weapons.js';
import { Effects } from './effects.js';
import { AudioEngine } from './audio.js';
import { MissionManager } from './mission.js';
import { HUD } from './hud.js';
import {
  MISSIONS, WEAPONS, SCOPES, SKINS, ENEMY_ROSTER, DEFAULT_SAVE, DEFAULT_SETTINGS,
  QUALITY, RANKS, missionById
} from './config.js';
import {
  clamp, lerp, terrainHeight, loadSave, writeSave, levelFromXp,
  fmtTime, formatDistance, bearingDeg
} from './utils.js';

const $ = id => document.getElementById(id);
const sleep = ms => new Promise(r => setTimeout(r, ms));

class Game {
  constructor(profile) {
    this.profile = profile;
    this.settings = profile.settings;
    this.quality = QUALITY[this.settings.quality] || QUALITY.medium;
    this.isTouch = (navigator.maxTouchPoints > 0 && matchMedia('(pointer: coarse)').matches) || window.innerWidth < 900 || new URLSearchParams(location.search).has('touch');
    document.body.classList.toggle('touch', this.isTouch);
    document.body.classList.toggle('desktop', !this.isTouch);

    this.canvas = $('game-canvas');
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas, antialias: !this.isTouch, powerPreference: 'high-performance',
      alpha: false, stencil: false
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.quality.pixelRatio));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1;
    this.renderer.shadowMap.enabled = !!this.quality.shadow;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.06, 2400);
    this.scene = null;
    this.world = null;
    this.player = null;
    this.enemies = null;
    this.weapons = null;
    this.effects = null;
    this.missionManager = null;
    this.missionDef = null;

    this.audio = new AudioEngine();
    this.audio.setSettings(this.settings);

    this.state = 'boot';
    this.time = 0;
    this.menuTime = 0;
    this.rangeToTarget = 0;
    this.rangeTimer = 0;
    this.last = performance.now();
    this.wind = new THREE.Vector3(0, 0, 0);
    this.cine = { active: false, phase: 'travel', timer: 0, impactTimer: 0, bullet: null };
    this.introTimer = 0;
    this.failTimer = 0;
    this.killedEnemies = new Set();
    this.killXp = 0;
    this.stats = { shots: 0, hits: 0, headshots: 0, longest: 0 };
    this.transitioning = false;
    this.currentMissionId = null;
    this.debriefSuccess = false;
    this.debriefNextMissionId = null;
    this.selectedMission = this.profile.lastMission && missionById(this.profile.lastMission) ? this.profile.lastMission : 'm1';
    this.armoryWeapon = this.profile.equipped.weapon || 'ranger';
    this.pausedFrom = null;
    this.input = {
      keys: {}, joyX: 0, joyY: 0, fireHeld: false, breathHeld: false,
      interacting: false, mouseFire: false, joyPointer: null, lookPointers: new Map()
    };

    this.hud = new HUD(this);
    this.hud.hide();
    this.bindUI();
    this.bindInput();
    this.refreshMenu();
    this.updateProfileUI();

    window.addEventListener('resize', () => this.resize());
    this.resize();
    this.loop = this.loop.bind(this);
    requestAnimationFrame(this.loop);

    // debug / test surface
    window.__IRONVEIL__ = {
      game: this,
      start: id => this.startMission(id),
      menu: () => this.returnToMenu(),
      state: () => this.state,
      aim: v => this.player?.setAim(v),
      shoot: () => this.tryFire(),
      teleport: (x, z) => {
        if (!this.player) return;
        this.player.position.set(x, terrainHeight(x, z), z);
      },
      lookAtEnemy: () => this.debugAimAtNearestEnemy(),
      nearestEnemy: () => this.nearestEnemy(),
      fireAtEnemy: () => this.debugFireAtEnemy(),
      skipIntro: () => { this.introTimer = 0; },
      setQuality: q => this.setQuality(q),
      complete: () => this.missionManager?.complete()
    };
  }

  /* ---------------------------------------------------------------- helpers */
  get isMission() { return this.state === 'mission'; }

  nearestEnemy() {
    if (!this.enemies || !this.player) return null;
    let best = null, bd = Infinity;
    for (const e of this.enemies.enemies) {
      if (!e.alive) continue;
      const d = e.position.distanceTo(this.player.position);
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  }

  debugAimAtNearestEnemy() {
    const e = this.nearestEnemy();
    if (!e || !this.player) return null;
    const target = e.headWorld(new THREE.Vector3());
    const eye = this.player.eyePosition;
    const d = target.clone().sub(eye);
    const dist = d.length();
    this.player.yaw = Math.atan2(-d.x, -d.z);
    this.player.pitch = Math.asin(clamp(d.y / dist, -1, 1));
    this.player.zeroRange = Math.round(clamp(dist, 100, 500) / 100) * 100;
    this.player.updateCamera(0);
    return { enemy: e, dist };
  }

  debugFireAtEnemy() {
    if (!this.player) return;
    const info = this.debugAimAtNearestEnemy();
    if (!info) return;
    this.player.setAim(true);
    setTimeout(() => this.tryFire(), 120);
    return info;
  }

  /* ------------------------------------------------------------------ UI/UX */
  updateProfileUI() {
    const info = levelFromXp(this.profile.xp);
    const rank = RANKS[Math.min(RANKS.length - 1, Math.floor((info.level - 1) / 5))];
    $('profile-rank').textContent = rank;
    $('profile-level').textContent = 'LV ' + info.level;
    $('profile-xp-fill').style.width = clamp(info.into / info.need * 100, 0, 100) + '%';
    $('profile-cash').textContent = this.profile.cash.toLocaleString('en-US');
    const ac = $('armory-cash');
    if (ac) ac.textContent = this.profile.cash.toLocaleString('en-US');
  }

  refreshMenu() {
    this.renderMissionList();
    this.renderArmory();
    this.syncSettingsUI();
    this.updateProfileUI();
    $('deploy-note-text').textContent = this.missionNote(this.selectedMission);
  }

  missionNote(id) {
    const m = missionById(id);
    return `OP ${m.number} // ${m.brief} ${m.intel}`;
  }

  isMissionUnlocked(id, index = MISSIONS.findIndex(m => m.id === id)) {
    if (index <= 0) return true;
    return !!this.profile.completed[MISSIONS[index - 1].id];
  }

  renderMissionList() {
    const list = $('mission-list');
    list.innerHTML = '';
    MISSIONS.forEach((m, i) => {
      const unlocked = this.isMissionUnlocked(m.id, i);
      const stars = this.profile.best[m.id] || 0;
      const card = document.createElement('article');
      card.className = 'mission-card' + (unlocked ? '' : ' locked') + (this.selectedMission === m.id ? ' selected' : '');
      card.dataset.mission = m.id;
      const weatherClass = m.weather === 'rain' ? 'rain' : m.weather === 'snow' ? 'snow' : m.weather === 'fog' ? 'fog' : '';
      const weatherLabel = m.weather.toUpperCase();
      card.innerHTML = `
        <div class="mission-top">
          <span class="mission-num">${m.number}</span>
          <span class="mission-diff">${m.difficulty}</span>
        </div>
        <div class="mission-body">
          <h3 class="mission-name">${m.name}</h3>
          <div class="mission-loc">${m.location}</div>
          <p class="mission-brief">${m.brief}</p>
          <div class="mission-objs">${m.objectives.map(o => `<div class="mission-obj"><i></i><span>${o.label}</span></div>`).join('')}</div>
        </div>
        <div class="mission-meta-row">
          <span class="mission-weather"><span class="weather-icon ${weatherClass}"></span>${weatherLabel} · ${m.time}</span>
          <span class="mission-stars">${[1,2,3].map(s => `<i class="${s <= stars ? 'on' : ''}"></i>`).join('')}</span>
        </div>
        <button class="mission-deploy">${unlocked ? 'DEPLOY OPERATION' : 'LOCKED'}</button>
        ${unlocked ? '' : '<div class="mission-lock"><span class="lock-icon"></span><span>COMPLETE OP ' + MISSIONS[i-1].number + '</span></div>'}
      `;
      list.appendChild(card);
    });
  }

  selectMission(id) {
    this.selectedMission = id;
    document.querySelectorAll('.mission-card').forEach(c => c.classList.toggle('selected', c.dataset.mission === id));
    $('deploy-note-text').textContent = this.missionNote(id);
    this.audio.ui();
  }

  renderArmory() {
    const weaponsEl = $('armory-weapons');
    const available = this.profile.availableWeapons || ['ranger'];
    const owned = this.profile.unlockedWeapons || ['ranger'];
    if (!WEAPONS[this.armoryWeapon]) this.armoryWeapon = 'ranger';
    weaponsEl.innerHTML = '';
    for (const w of Object.values(WEAPONS)) {
      const acc = available.includes(w.id);
      const own = owned.includes(w.id);
      const equipped = this.profile.equipped.weapon === w.id;
      const el = document.createElement('div');
      el.className = 'weapon-item' + (this.armoryWeapon === w.id ? ' selected' : '') + (acc ? '' : ' locked');
      el.dataset.weapon = w.id;
      el.innerHTML = `
        <div><h4>${w.name}</h4><p>${w.type} · ${w.velocity} M/S</p></div>
        <div>${equipped ? '<div class="w-equipped">EQUIPPED</div>' : own ? '<div class="w-equipped">OWNED</div>' : acc ? `<div class="w-price">CR ${w.price.toLocaleString('en-US')}</div>` : `<div class="w-price">OP ${this.weaponUnlockOp(w.id)}</div>`}</div>
      `;
      weaponsEl.appendChild(el);
    }
    const w = WEAPONS[this.armoryWeapon];
    const acc = available.includes(w.id);
    const own = owned.includes(w.id);
    const equipped = this.profile.equipped.weapon === w.id;
    $('weapon-name').textContent = w.name;
    $('weapon-type').textContent = w.type;
    $('weapon-desc').textContent = w.desc;
    $('render-weapon-id').textContent = w.id.toUpperCase();
    $('stat-damage').style.width = clamp(w.damage / 140 * 100, 4, 100) + '%';
    $('stat-damage-val').textContent = w.damage;
    $('stat-velocity').style.width = clamp(w.velocity / 1000 * 100, 4, 100) + '%';
    $('stat-velocity-val').textContent = w.velocity;
    $('stat-stability').style.width = clamp(w.stability * 100, 4, 100) + '%';
    $('stat-stability-val').textContent = Math.round(w.stability * 100);
    $('stat-reload').style.width = clamp((6 - w.reload) / 4 * 100, 4, 100) + '%';
    $('stat-reload-val').textContent = w.reload.toFixed(1) + 's';

    const action = $('armory-action');
    if (!acc) {
      action.textContent = 'ACCESS LOCKED · OP ' + this.weaponUnlockOp(w.id);
      action.disabled = true;
    } else if (!own) {
      action.textContent = `BUY · CR ${w.price.toLocaleString('en-US')}`;
      action.disabled = this.profile.cash < w.price;
    } else if (equipped) {
      action.textContent = 'EQUIPPED';
      action.disabled = true;
    } else {
      action.textContent = 'EQUIP';
      action.disabled = false;
    }

    const scopeList = $('scope-list');
    scopeList.innerHTML = '';
    for (const s of Object.values(SCOPES)) {
      const ownedScope = this.profile.unlockedScopes.includes(s.id);
      const eq = this.profile.equipped.scope === s.id;
      const el = document.createElement('div');
      el.className = 'scope-item' + (eq ? ' equipped' : '') + (ownedScope ? '' : ' locked');
      el.dataset.scope = s.id;
      el.innerHTML = `<div><b>${s.name}</b><br><span>${s.minZoom}–${s.maxZoom}×</span></div><span class="${ownedScope ? 'scope-zoom' : 'scope-price'}">${ownedScope ? (eq ? 'EQUIPPED' : 'EQUIP') : 'CR ' + s.price.toLocaleString('en-US')}</span>`;
      scopeList.appendChild(el);
    }
    $('scope-equipped').textContent = SCOPES[this.profile.equipped.scope]?.name || '—';

    const skinList = $('skin-list');
    skinList.innerHTML = '';
    for (const s of Object.values(SKINS)) {
      const ownedSkin = this.profile.unlockedSkins.includes(s.id);
      const eq = this.profile.equipped.skin === s.id;
      const el = document.createElement('div');
      el.className = 'skin-item' + (eq ? ' equipped' : '') + (ownedSkin ? '' : ' locked');
      el.dataset.skin = s.id;
      const col = '#' + s.color.toString(16).padStart(6, '0');
      const acc2 = '#' + s.accent.toString(16).padStart(6, '0');
      el.innerHTML = `<div class="skin-swatch" style="background:linear-gradient(135deg,${col} 0 55%,${acc2} 55% 100%)"></div><span>${s.name}</span>${ownedSkin ? '' : `<span class="skin-price">CR ${s.price}</span>`}`;
      skinList.appendChild(el);
    }
    $('skin-equipped').textContent = (SKINS[this.profile.equipped.skin]?.name || '—').toUpperCase();
    $('armory-cash').textContent = this.profile.cash.toLocaleString('en-US');
  }

  weaponUnlockOp(id) {
    const m = MISSIONS.find(x => x.unlock === id);
    return m ? m.number : '—';
  }

  buyWeapon(id) {
    const w = WEAPONS[id];
    if (!this.profile.availableWeapons.includes(id)) return;
    if (this.profile.unlockedWeapons.includes(id)) {
      this.profile.equipped.weapon = id;
      this.toast(`EQUIPPED ${w.name}`);
    } else if (this.profile.cash >= w.price) {
      this.profile.cash -= w.price;
      this.profile.unlockedWeapons.push(id);
      this.profile.equipped.weapon = id;
      this.audio.levelUp();
      this.toast(`PURCHASED ${w.name}`);
    } else {
      this.toast('INSUFFICIENT CREDITS', true);
      return;
    }
    this.saveProfile();
    this.renderArmory();
    this.updateProfileUI();
  }

  buyScope(id) {
    const s = SCOPES[id];
    if (this.profile.unlockedScopes.includes(id)) {
      this.profile.equipped.scope = id;
    } else if (this.profile.cash >= s.price) {
      this.profile.cash -= s.price;
      this.profile.unlockedScopes.push(id);
      this.profile.equipped.scope = id;
      this.audio.levelUp();
      this.toast(`OPTIC ACQUIRED · ${s.name}`);
    } else {
      this.toast('INSUFFICIENT CREDITS', true);
      return;
    }
    this.saveProfile();
    this.renderArmory();
    this.updateProfileUI();
  }

  buySkin(id) {
    const s = SKINS[id];
    if (this.profile.unlockedSkins.includes(id)) {
      this.profile.equipped.skin = id;
    } else if (this.profile.cash >= s.price) {
      this.profile.cash -= s.price;
      this.profile.unlockedSkins.push(id);
      this.profile.equipped.skin = id;
      this.audio.levelUp();
      this.toast(`FINISH ACQUIRED · ${s.name}`);
    } else {
      this.toast('INSUFFICIENT CREDITS', true);
      return;
    }
    this.saveProfile();
    this.renderArmory();
    this.updateProfileUI();
  }

  syncSettingsUI() {
    const s = this.settings;
    $('settings-sensitivity').value = s.sensitivity;
    $('sensitivity-out').textContent = Number(s.sensitivity).toFixed(2);
    $('settings-sound').value = s.sound;
    $('sound-out').textContent = Math.round(s.sound * 100) + '%';
    $('settings-music').value = s.music;
    $('music-out').textContent = Math.round(s.music * 100) + '%';
    $('pause-sensitivity').value = s.sensitivity;
    $('pause-sens-out').textContent = Number(s.sensitivity).toFixed(2);
    document.querySelectorAll('[data-toggle]').forEach(btn => {
      btn.classList.toggle('on', !!s[btn.dataset.toggle]);
    });
    document.querySelectorAll('#quality-buttons button, #pause-quality button').forEach(b => {
      b.classList.toggle('active', b.dataset.quality === s.quality);
    });
    $('device-label').textContent = this.isTouch ? 'MOBILE' : 'DESKTOP';
  }

  showPanel(tab) {
    document.querySelectorAll('.menu-panel').forEach(p => p.classList.toggle('active', p.id === 'panel-' + tab));
    document.querySelectorAll('.nav-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
    if (tab === 'armory') this.renderArmory();
    if (tab === 'settings') this.syncSettingsUI();
    if (tab === 'deploy') this.renderMissionList();
    this.audio.ui();
  }

  toast(msg, bad = false) {
    const root = $('toast-root');
    const el = document.createElement('div');
    el.className = 'global-toast' + (bad ? ' bad' : '');
    el.textContent = msg;
    root.appendChild(el);
    setTimeout(() => el.remove(), 2400);
    while (root.children.length > 3) root.firstChild.remove();
  }

  saveProfile() {
    this.profile.settings = this.settings;
    writeSave(this.profile);
  }

  /* --------------------------------------------------------------- binding */
  bindUI() {
    document.querySelectorAll('.nav-btn').forEach(btn => {
      if (btn.id === 'resume-nav') return;
      btn.addEventListener('click', () => this.showPanel(btn.dataset.tab));
    });
    $('mission-list').addEventListener('click', e => {
      const card = e.target.closest('.mission-card');
      if (!card) return;
      if (card.classList.contains('locked')) { this.audio.uiBack(); this.toast('COMPLETE THE PREVIOUS OPERATION', true); return; }
      this.selectMission(card.dataset.mission);
      if (e.target.closest('.mission-deploy')) this.startMission(card.dataset.mission);
    });
    $('armory-weapons').addEventListener('click', e => {
      const item = e.target.closest('.weapon-item');
      if (!item) return;
      this.armoryWeapon = item.dataset.weapon;
      this.audio.click();
      this.renderArmory();
    });
    $('armory-action').addEventListener('click', () => this.buyWeapon(this.armoryWeapon));
    $('scope-list').addEventListener('click', e => {
      const item = e.target.closest('.scope-item');
      if (item) this.buyScope(item.dataset.scope);
    });
    $('skin-list').addEventListener('click', e => {
      const item = e.target.closest('.skin-item');
      if (item) this.buySkin(item.dataset.skin);
    });

    const sens = $('settings-sensitivity');
    sens.addEventListener('input', () => {
      this.settings.sensitivity = parseFloat(sens.value);
      $('sensitivity-out').textContent = this.settings.sensitivity.toFixed(2);
      $('pause-sensitivity').value = this.settings.sensitivity;
      $('pause-sens-out').textContent = this.settings.sensitivity.toFixed(2);
      if (this.player) this.player.sensitivity = this.settings.sensitivity;
      this.saveProfile();
    });
    const sound = $('settings-sound');
    sound.addEventListener('input', () => {
      this.settings.sound = parseFloat(sound.value);
      $('sound-out').textContent = Math.round(this.settings.sound * 100) + '%';
      this.audio.setSettings({ sound: this.settings.sound });
      this.saveProfile();
    });
    const music = $('settings-music');
    music.addEventListener('input', () => {
      this.settings.music = parseFloat(music.value);
      $('music-out').textContent = Math.round(this.settings.music * 100) + '%';
      this.audio.setSettings({ music: this.settings.music });
      this.saveProfile();
    });
    document.querySelectorAll('[data-toggle]').forEach(btn => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.toggle;
        this.settings[key] = !this.settings[key];
        btn.classList.toggle('on', !!this.settings[key]);
        this.audio.click();
        this.saveProfile();
      });
    });
    document.querySelectorAll('#quality-buttons button, #pause-quality button').forEach(btn => {
      btn.addEventListener('click', () => this.setQuality(btn.dataset.quality));
    });
    $('btn-reset-progress').addEventListener('click', () => {
      if (!confirm('Reset all XP, credits, unlocks and mission records?')) return;
      const fresh = JSON.parse(JSON.stringify(DEFAULT_SAVE));
      this.profile = fresh;
      this.settings = this.profile.settings;
      this.armoryWeapon = 'ranger';
      this.selectedMission = 'm1';
      this.saveProfile();
      this.audio.setSettings(this.settings);
      this.applyQuality();
      this.refreshMenu();
      this.toast('PROGRESSION ARCHIVE WIPED');
    });

    // pause
    $('btn-pause').addEventListener('click', () => this.pause());
    $('btn-resume').addEventListener('click', () => this.resume());
    $('btn-restart-pause').addEventListener('click', () => {
      $('pause-screen').classList.add('hidden');
      this.startMission(this.currentMissionId);
    });
    $('btn-abandon').addEventListener('click', () => {
      $('pause-screen').classList.add('hidden');
      this.returnToMenu();
    });
    $('pause-sensitivity').addEventListener('input', () => {
      this.settings.sensitivity = parseFloat($('pause-sensitivity').value);
      $('pause-sens-out').textContent = this.settings.sensitivity.toFixed(2);
      $('settings-sensitivity').value = this.settings.sensitivity;
      $('sensitivity-out').textContent = this.settings.sensitivity.toFixed(2);
      if (this.player) this.player.sensitivity = this.settings.sensitivity;
      this.saveProfile();
    });

    // debrief
    $('debrief-retry').addEventListener('click', () => this.startMission(this.currentMissionId));
    $('debrief-next').addEventListener('click', () => {
      if (this.debriefNextMissionId) this.startMission(this.debriefNextMissionId);
      else this.returnToMenu();
    });
    $('debrief-hq').addEventListener('click', () => this.returnToMenu());

    // touch controls
    this.bindControl('btn-fire', {
      down: () => { this.audio.init(); this.tryFire(); this.input.fireHeld = true; },
      up: () => { this.input.fireHeld = false; }
    });
    $('btn-aim').addEventListener('pointerdown', e => {
      e.preventDefault(); e.stopPropagation();
      if (!this.isMission) return;
      this.audio.init();
      const on = !this.player.aiming;
      this.player.setAim(on);
      $('btn-aim').classList.toggle('active', on);
    });
    $('btn-reload').addEventListener('pointerdown', e => {
      e.preventDefault(); e.stopPropagation();
      if (this.isMission) this.weapons.startReload();
    });
    $('btn-crouch').addEventListener('pointerdown', e => {
      e.preventDefault(); e.stopPropagation();
      if (!this.isMission) return;
      this.player.toggleCrouch();
      $('btn-crouch').classList.toggle('active', this.player.crouching);
    });
    this.bindControl('btn-breath', {
      down: () => { this.input.breathHeld = true; $('btn-breath').classList.add('pressed'); },
      up: () => { this.input.breathHeld = false; $('btn-breath').classList.remove('pressed'); }
    });
    this.bindControl('btn-interact', {
      down: () => { this.input.interacting = true; $('btn-interact').classList.add('pressed'); },
      up: () => { this.input.interacting = false; $('btn-interact').classList.remove('pressed'); }
    });
    $('btn-zoom-in').addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); if (this.isMission) this.player.cycleZoom(1); });
    $('btn-zoom-out').addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); if (this.isMission) this.player.cycleZoom(-1); });
    $('btn-zero').addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); if (this.isMission) this.player.cycleZero(1); });

    // joystick
    const joy = $('joystick');
    const knob = $('joystick-knob');
    const setJoy = (cx, cy) => {
      const r = joy.getBoundingClientRect();
      const dx = cx - (r.left + r.width / 2);
      const dy = cy - (r.top + r.height / 2);
      const max = r.width * 0.34;
      const d = Math.hypot(dx, dy);
      const k = d > max ? max / d : 1;
      const kx = dx * k, ky = dy * k;
      knob.style.transform = `translate(${kx}px,${ky}px)`;
      this.input.joyX = kx / max;
      this.input.joyY = ky / max;
    };
    joy.addEventListener('pointerdown', e => {
      e.preventDefault(); e.stopPropagation();
      this.input.joyPointer = e.pointerId;
      joy.setPointerCapture(e.pointerId);
      setJoy(e.clientX, e.clientY);
      this.audio.init();
    });
    joy.addEventListener('pointermove', e => {
      if (this.input.joyPointer !== e.pointerId) return;
      setJoy(e.clientX, e.clientY);
    });
    const releaseJoy = e => {
      if (this.input.joyPointer !== e.pointerId) return;
      this.input.joyPointer = null;
      this.input.joyX = 0; this.input.joyY = 0;
      knob.style.transform = 'translate(0,0)';
    };
    joy.addEventListener('pointerup', releaseJoy);
    joy.addEventListener('pointercancel', releaseJoy);
  }

  bindControl(id, handlers) {
    const el = $(id);
    if (!el) return;
    el.addEventListener('pointerdown', e => {
      e.preventDefault(); e.stopPropagation();
      el.classList.add('pressed');
      handlers.down?.();
    });
    const up = e => {
      e?.preventDefault?.();
      el.classList.remove('pressed');
      handlers.up?.();
    };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('pointerleave', e => { if (e.buttons === 0) up(e); });
  }

  bindInput() {
    const unlockAudio = () => {
      this.audio.init();
      this.audio.setSettings(this.settings);
      if (this.state === 'menu') this.audio.setWeather('clear', false);
    };
    window.addEventListener('pointerdown', unlockAudio, { capture: true });
    window.addEventListener('keydown', unlockAudio, { capture: true });

    window.addEventListener('keydown', e => {
      if (e.repeat) {
        if (this.isMission) this.input.keys[e.code] = true;
        return;
      }
      this.input.keys[e.code] = true;
      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (this.isMission) this.pause();
        else if (this.state === 'paused') this.resume();
      }
      if (!this.isMission) return;
      if (['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space','ShiftLeft','ShiftRight'].includes(e.code)) e.preventDefault();
      if (e.code === 'KeyR') this.weapons.startReload();
      if (e.code === 'KeyC') { this.player.toggleCrouch(); $('btn-crouch').classList.toggle('active', this.player.crouching); }
      if (e.code === 'KeyE') this.input.interacting = true;
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') this.input.breathHeld = true;
      if (e.code === 'BracketLeft') this.player.cycleZero(1);
      if (e.code === 'BracketRight') this.player.cycleZero(-1);
      if (e.code === 'Space') this.tryFire();
      if (e.code === 'KeyQ') this.player.setAim(!this.player.aiming);
      if (e.code === 'KeyZ') this.player.cycleZoom(1);
      if (e.code === 'KeyX') this.player.cycleZoom(-1);
    });
    window.addEventListener('keyup', e => {
      this.input.keys[e.code] = false;
      if (e.code === 'KeyE') this.input.interacting = false;
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') this.input.breathHeld = false;
    });

    document.addEventListener('contextmenu', e => e.preventDefault());

    // mouse controls
    this.canvas.addEventListener('mousedown', e => {
      if (!this.isMission) return;
      this.audio.init();
      if (document.pointerLockElement !== this.canvas) {
        this.canvas.requestPointerLock?.();
        return;
      }
      if (e.button === 0) { this.tryFire(); this.input.mouseFire = true; }
      if (e.button === 2) this.player.setAim(true);
    });
    window.addEventListener('mouseup', e => {
      if (e.button === 0) this.input.mouseFire = false;
      if (e.button === 2 && this.player && this.isMission) this.player.setAim(false);
    });
    document.addEventListener('mousemove', e => {
      if (!this.isMission) return;
      if (document.pointerLockElement === this.canvas) {
        this.player.look(e.movementX || 0, e.movementY || 0);
      } else if (this.dragging && (e.buttons & 1)) {
        this.player.look(e.movementX || 0, e.movementY || 0);
      }
    });
    this.canvas.addEventListener('wheel', e => {
      if (!this.isMission) return;
      e.preventDefault();
      this.player.cycleZoom(e.deltaY > 0 ? -1 : 1);
    }, { passive: false });

    // drag-look fallback (also for desktop without pointer lock)
    this.canvas.addEventListener('pointerdown', e => {
      if (e.pointerType === 'mouse') { this.dragging = true; return; }
      if (!this.isMission) return;
      this.input.lookPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      this.canvas.setPointerCapture?.(e.pointerId);
    });
    window.addEventListener('pointermove', e => {
      if (e.pointerType === 'mouse') return;
      const last = this.input.lookPointers.get(e.pointerId);
      if (!last || !this.isMission) return;
      const dx = e.clientX - last.x;
      const dy = e.clientY - last.y;
      last.x = e.clientX; last.y = e.clientY;
      this.player.look(dx, dy);
    });
    const endLook = e => {
      if (e.pointerType === 'mouse') { this.dragging = false; return; }
      this.input.lookPointers.delete(e.pointerId);
      if (e.pointerType !== 'mouse') {
        this.input.fireHeld = false;
        this.input.mouseFire = false;
      }
    };
    window.addEventListener('pointerup', endLook);
    window.addEventListener('pointercancel', endLook);

    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.isMission) this.pause();
    });
  }

  /* ---------------------------------------------------------------- quality */
  setQuality(q) {
    if (!QUALITY[q]) return;
    this.settings.quality = q;
    this.saveProfile();
    this.applyQuality();
    this.syncSettingsUI();
    if (this.state === 'menu') {
      this.buildMenuWorld();
      this.toast('GRAPHICS · ' + QUALITY[q].label);
    } else {
      this.toast('GRAPHICS · ' + QUALITY[q].label + ' · NEW VEGETATION NEXT DEPLOY');
    }
    this.audio.ui();
  }

  applyQuality() {
    this.quality = QUALITY[this.settings.quality] || QUALITY.medium;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.quality.pixelRatio));
    this.renderer.shadowMap.enabled = !!this.quality.shadow;
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    if (this.world?.sun) this.world.sun.castShadow = !!this.quality.shadow;
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.quality.pixelRatio));
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.hud.resize();
  }

  /* ----------------------------------------------------------- menu / world */
  buildMenuWorld() {
    this.disposeCurrent();
    const menuMission = { ...MISSIONS[0], id: 'menu', name: 'KARST THEATER', lighting: 'dusk', weather: 'clear', time: '18:20' };
    this.scene = new THREE.Scene();
    this.world = new World(this.scene, menuMission, this.quality, this.audio);
    this.world.setBeaconVisible(false);
    this.renderer.toneMappingExposure = this.world.lightPreset.exposure;
    this.camera.fov = 58;
    this.camera.updateProjectionMatrix();
    this.state = 'menu';
    this.menuTime = 0;
    this.audio.setWeather('clear', false);
    this.updateMenuCamera(0);
  }

  updateMenuCamera(dt) {
    if (!this.world || !this.scene) return;
    this.menuTime += dt;
    const cx = 65, cz = -70;
    const a = 0.5 + this.menuTime * 0.012;
    const r = 138;
    const px = cx + Math.cos(a) * r;
    const pz = cz + Math.sin(a) * r;
    const py = terrainHeight(px, pz) + 36 + Math.sin(this.menuTime * 0.18) * 5;
    this.camera.position.set(px, py, pz);
    this.camera.lookAt(cx, terrainHeight(cx, cz) + 8, cz);
  }

  disposeCurrent() {
    if (this.weapons) { this.weapons.dispose(); this.weapons = null; }
    if (this.effects) { this.effects.clear(); this.effects = null; }
    this.camera.parent?.remove(this.camera);
    if (this.scene) {
      this.scene.traverse(o => {
        if (o.isMesh || o.isPoints || o.isLine || o.isLineSegments || o.isSprite) {
          o.geometry?.dispose?.();
          const mats = Array.isArray(o.material) ? o.material : (o.material ? [o.material] : []);
          mats.forEach(m => {
            for (const key of ['map', 'normalMap', 'roughnessMap', 'alphaMap', 'emissiveMap']) {
              if (m[key]?.dispose) m[key].dispose();
            }
            m.dispose?.();
          });
        }
      });
      this.scene.clear();
    }
    this.scene = null;
    this.world = null;
    this.player = null;
    this.enemies = null;
    this.missionManager = null;
    this.rangeToTarget = 0;
  }

  /* --------------------------------------------------------------- mission */
  async startMission(id) {
    if (this.transitioning) return;
    const def = missionById(id);
    if (!this.isMissionUnlocked(id)) { this.toast('OPERATION LOCKED', true); return; }
    this.transitioning = true;
    this.currentMissionId = id;
    this.audio.init();
    this.audio.resume();
    this.hideOverlays();
    this.hud.hide();
    this.showLoading('DEPLOYING', def.name);
    this.setLoading(8, 'ESTABLISHING UPLINK');
    await sleep(140);
    try {
      this.disposeCurrent();
      this.setLoading(42, 'BUILDING OPERATION AREA');
      await sleep(60);
      this.setupMission(def);
      this.setLoading(88, 'SYNCING BALLISTIC SOLUTION');
      await sleep(180);
      this.setLoading(100, 'GO LOUD');
      await sleep(260);
    } catch (err) {
      console.error('Mission setup failed', err);
      this.toast('DEPLOYMENT FAILED', true);
      this.transitioning = false;
      this.returnToMenu();
      return;
    }
    $('loading-screen').classList.add('hidden');
    this.hud.show();
    this.state = 'mission';
    this.transitioning = false;
    $('btn-aim').classList.remove('active');
    $('btn-crouch').classList.remove('active');
    this.audio.setWeather(def.weather, def.lighting === 'night');
  }

  setupMission(def) {
    this.missionDef = def;
    this.scene = new THREE.Scene();
    this.world = new World(this.scene, def, this.quality, this.audio);
    this.renderer.toneMappingExposure = this.world.lightPreset.exposure;
    this.effects = new Effects(this.scene, this.audio);
    this.camera.fov = this.settings.fov || 72;
    this.camera.updateProjectionMatrix();

    this.player = new Player(this.camera, this.world, this.audio, this);
    this.player.baseFov = this.settings.fov || 72;
    this.player.sensitivity = this.settings.sensitivity;
    this.player.zeroRange = 300;
    this.player.spawn(def.start[0], def.start[1], def.facing);

    this.enemies = new EnemyManager(this.scene, this.world, this.audio, this);
    this.enemies.spawn(ENEMY_ROSTER);
    this.enemies.onKill = (enemy, info) => this.onEnemyKilled(enemy, info);

    const weapon = WEAPONS[this.profile.equipped.weapon] || WEAPONS.ranger;
    const scope = SCOPES[this.profile.equipped.scope] || SCOPES.x8;
    const skin = SKINS[this.profile.equipped.skin] || SKINS.woodland;
    this.weapons = new WeaponSystem(this.scene, this.camera, this.world, this.audio, this.effects, this);
    this.weapons.setLoadout(weapon, scope, skin);
    this.player.zoom = scope.maxZoom;

    const ang = Math.random() * Math.PI * 2;
    const spd = lerp(def.wind[0], def.wind[1], Math.random());
    this.wind.set(Math.cos(ang) * spd, 0, Math.sin(ang) * spd);

    this.killedEnemies = new Set();
    this.killXp = 0;
    this.stats = { shots: 0, hits: 0, headshots: 0, longest: 0 };
    this.time = 0;
    this.rangeToTarget = 0;
    this.rangeTimer = 0;
    this.cine = { active: false, phase: 'travel', timer: 0, impactTimer: 0, bullet: null };
    this.introTimer = 1.9;
    this.failTimer = 0;

    this.missionManager = new MissionManager(this, def);
    this.hud.reset();
    this.hud.setMission(def);
    this.hud.show();
    this.hud.onScope(false);
    this.hud.el.scopeBolt.classList.add('hidden');

    this.profile.lastMission = def.id;
    this.saveProfile();

    this.audio.setSettings(this.settings);
    this.audio.setWeather(def.weather, def.lighting === 'night');
    this.player.updateCamera(0);
    this.state = 'deploying';
  }

  /* ---------------------------------------------------------------- update */
  loop(now) {
    requestAnimationFrame(this.loop);
    const dt = Math.min(0.05, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    if (!this.scene) return;

    if (this.state === 'menu') {
      this.updateMenuCamera(dt);
      this.world.update(dt, this.camera, this.camera.position);
      this.audio.update(dt, {});
    } else if (this.state === 'mission') {
      this.updateMission(dt);
    } else if (this.state === 'dying') {
      this.updateDying(dt);
    }
    this.renderer.render(this.scene, this.camera);
  }

  getMoveInput() {
    const k = this.input.keys;
    let mx = (k.KeyD || k.ArrowRight ? 1 : 0) - (k.KeyA || k.ArrowLeft ? 1 : 0);
    let my = (k.KeyW || k.ArrowUp ? 1 : 0) - (k.KeyS || k.ArrowDown ? 1 : 0);
    mx += this.input.joyX;
    my -= this.input.joyY;
    const m = Math.hypot(mx, my);
    if (m > 1) { mx /= m; my /= m; }
    return { x: mx, y: my };
  }

  updateMission(dtReal) {
    if (!this.player || !this.missionManager) return;
    if (this.introTimer > 0) {
      this.introTimer -= dtReal;
      const total = 1.9;
      const k = clamp(1 - Math.max(0, this.introTimer) / total, 0, 1);
      const ease = k * k * (3 - 2 * k);
      const eye = this.player.eyePosition;
      const fwd = this.player.forward;
      const start = this.player.position.clone().addScaledVector(fwd, -15).add(new THREE.Vector3(0, 9.5, 0));
      this.camera.position.lerpVectors(start, eye, ease);
      const look = this.player.position.clone().addScaledVector(fwd, 45).add(new THREE.Vector3(0, 3.5, 0));
      this.camera.lookAt(look);
      const fov = lerp(60, this.player.baseFov, ease);
      if (Math.abs(this.camera.fov - fov) > 0.01) { this.camera.fov = fov; this.camera.updateProjectionMatrix(); }
      this.world.update(dtReal, this.camera, this.player.position);
      this.audio.update(dtReal, { aiming: false, holding: false, night: this.missionDef.lighting === 'night', weather: this.missionDef.weather });
      this.hud.update(dtReal);
      if (this.introTimer <= 0) this.player.updateCamera(0);
      return;
    }

    const tScale = this.cine.active ? (this.cine.phase === 'impact' ? 0.16 : 0.34) : 1;
    const dt = dtReal * tScale;
    this.time += dt;

    const move = this.cine.active ? { x: 0, y: 0 } : this.getMoveInput();
    this.player.update(dtReal, move.x, move.y);
    if (!this.player.alive) return;

    if (!this.cine.active && this.input.fireHeld && this.weapons.def.bolt < 0.5) this.tryFire();
    if (!this.cine.active && this.input.mouseFire && this.weapons.def.bolt < 0.5) this.tryFire();

    this.weapons.update(dt, dtReal);
    this.enemies.update(dt, this.player, this);
    this.effects.update(dt);
    this.world.update(dt, this.camera, this.player.position);
    this.missionManager.update(dtReal);

    this.rangeTimer -= dtReal;
    if (this.rangeTimer <= 0) { this.rangeTimer = 0.15; this.computeRange(); }

    this.audio.update(dtReal, {
      aiming: this.player.aiming,
      holding: this.player.holdingBreath,
      night: this.missionDef.lighting === 'night',
      weather: this.missionDef.weather
    });

    if (this.cine.active) this.updateCine(dtReal);
    this.hud.update(dtReal);
  }

  updateDying(dtReal) {
    if (!this.player) return;
    this.failTimer -= dtReal;
    this.effects?.update(dtReal * 0.4);
    this.world?.update(dtReal * 0.4, this.camera, this.player.position);
    this.hud.update(dtReal);
    if (this.failTimer <= 0) this.failMission();
  }

  tryFire() {
    if (!this.isMission || this.transitioning || this.introTimer > 0 || this.cine.active) return;
    if (!this.player?.alive) return;
    this.audio.init();
    this.weapons.fire();
  }

  computeRange() {
    if (!this.enemies || !this.world) return;
    const origin = this.camera.getWorldPosition(new THREE.Vector3());
    const dir = this.camera.getWorldDirection(new THREE.Vector3());
    const maxD = 1400;
    const end = origin.clone().addScaledVector(dir, maxD);
    let best = maxD;
    let found = false;
    const eh = this.enemies.raycastEnemies(origin, end);
    if (eh && eh.dist < best) { best = eh.dist; found = true; }
    const wh = this.world.raycastStatic(origin, dir, maxD);
    if (wh.hit && wh.dist < best) { best = wh.dist; found = true; }
    const th = this.world.terrainHit(origin, dir, Math.min(best, maxD));
    if (th.hit && th.dist < best) { best = th.dist; found = true; }
    this.rangeToTarget = found ? best : 0;
  }

  onShotFired() {
    this.stats.shots++;
    this.player.shake = Math.max(this.player.shake, 0.12);
    if (!this.player.aiming) this.hud.onShotFired();
  }

  registerHit(info) {
    this.stats.hits++;
    if (info.head) this.stats.headshots++;
    this.stats.longest = Math.max(this.stats.longest, info.dist);
    if (this.missionManager) this.missionManager.longest = Math.max(this.missionManager.longest, info.dist);
    this.hud.hitMarker(info.head, !!info.killed);
    if (!info.killed) this.hud.floatText(info.point, Math.round(info.damage), 'dmg');
  }

  onEnemyKilled(enemy, info) {
    if (this.killedEnemies.has(enemy.id)) return;
    this.killedEnemies.add(enemy.id);
    const head = !!info?.head;
    const officer = enemy.officer;
    const dist = this.player ? this.player.position.distanceTo(enemy.position) : 0;
    const xp = (head ? 80 : 40) + (officer ? 120 : 0);
    this.killXp += xp;
    if (this.missionManager) {
      this.missionManager.kills = this.killedEnemies.size;
      if (head) this.missionManager.headshots++;
    }
    this.hud.killFeed(enemy, head, dist);
    const label = head ? `HEADSHOT +${xp}` : officer ? `HVT DOWN +${xp}` : `+${xp} XP`;
    this.hud.floatText(enemy.position.clone().add(new THREE.Vector3(0, 2, 0)), label, head || officer ? 'kill' : '');
    this.audio.ping();
    if (officer) this.hud.notify('HIGH VALUE TARGET DOWN', enemy.name || 'ENEMY OFFICER', 'objective');
    if (this.audio.ready) this.weapons.reserve = Math.min(this.weapons.reserve + 2, 40);
  }

  onObjectDestroyed(d, point) {
    const p = point || d.pos;
    this.effects.explosion(p, d.type === 'barrel' ? 0.8 : 1.5);
    const dist = this.player ? this.player.position.distanceTo(p) : 100;
    this.audio.explosion(dist);
    if (this.player) this.player.shake = Math.min(2, this.player.shake + clamp(1.2 - dist / 30, 0, 1.2));
    this.hud.floatText(p, d.label + ' DESTROYED', 'kill');
    if (this.player && dist < 12) this.player.takeDamage(45 * (1 - dist / 12));

    for (const e of this.enemies.enemies) {
      if (!e.alive) continue;
      const ed = e.position.distanceTo(p);
      if (ed < 17) {
        e.damage(240 * (1 - ed / 17), { head: false, point: e.position.clone().add(new THREE.Vector3(0, 1, 0)) });
      }
    }
    // chain reaction
    for (const other of this.world.destructibles.values()) {
      if (!other.alive || other === d || other.type === 'relay') continue;
      if (other.pos.distanceTo(p) < 11) {
        setTimeout(() => {
          if (!other.alive || !this.world) return;
          const res = this.world.damageDestructible(other.id, 999, other.pos.clone());
          if (res?.destroyed) this.onObjectDestroyed(res.obj, other.pos.clone());
        }, 120 + Math.random() * 120);
      }
    }
    if (d.objective) this.hud.notify('ASSET DESTROYED', d.label, 'objective');
  }

  onPlayerDeath() {
    if (this.cine.active) this.endCine();
    this.state = 'dying';
    this.failTimer = 1.7;
    this.audio.fail();
    this.hud.notify('OPERATOR DOWN', 'Mission failed', 'danger');
  }

  /* --------------------------------------------------------------- cinematics */
  beginBulletCam(prediction, bullet) {
    if (this.cine.active || !this.isMission) return;
    this.cine = {
      active: true, phase: 'travel', timer: 0, impactTimer: 0,
      bullet, target: prediction.enemy, point: prediction.point.clone(),
      distance: prediction.dist, wasAiming: this.player.aiming
    };
    if (this.player.aiming) {
      this.player.aiming = false;
      this.hud.onScope(false);
    }
    this.input.breathHeld = false;
    this.hud.showCine(prediction.dist);
    this.player.setAim?.(false);
  }

  onSpecialImpact(point, hit) {
    if (!this.cine.active || this.cine.phase !== 'travel') return;
    this.cine.phase = 'impact';
    this.cine.impactTimer = 1.25;
    this.cine.point = point.clone();
    this.cine.hit = hit;
    this.audio.hit(!!hit?.hit?.head);
  }

  endCine() {
    if (!this.cine.active) return;
    const wasAiming = this.cine.wasAiming;
    this.cine.active = false;
    this.hud.hideCine();
    this.camera.up.set(0, 1, 0);
    this.camera.fov = this.player.fov;
    this.camera.updateProjectionMatrix();
    this.player.updateCamera(0);
    if (wasAiming) {
      this.player.aiming = true;
      this.hud.onScope(true);
    }
  }

  updateCine(dtReal) {
    const c = this.cine;
    if (!c.active || !c.bullet) return;
    c.timer += dtReal;
    if (c.phase === 'travel') {
      if (!this.weapons.bullets.includes(c.bullet)) { this.endCine(); return; }
      if (c.timer > 4.4) { this.endCine(); return; }
      const dir = c.bullet.vel.clone().normalize();
      const up = new THREE.Vector3(0, 1, 0);
      const right = new THREE.Vector3().crossVectors(dir, up).normalize();
      if (right.lengthSq() < 0.01) right.set(1, 0, 0);
      const pos = c.bullet.pos.clone()
        .addScaledVector(dir, -3.0)
        .addScaledVector(right, 1.35)
        .add(new THREE.Vector3(0, 0.75, 0));
      const ground = terrainHeight(pos.x, pos.z);
      if (pos.y < ground + 0.8) pos.y = ground + 0.8;
      this.camera.position.copy(pos);
      this.camera.up.copy(up);
      this.camera.lookAt(c.bullet.pos.clone().addScaledVector(dir, 30));
      this.camera.rotation.z += Math.sin(c.timer * 2.2) * 0.012;
      if (this.camera.fov !== 44) { this.camera.fov = 44; this.camera.updateProjectionMatrix(); }
    } else {
      c.impactTimer -= dtReal;
      const t = clamp(1 - c.impactTimer / 1.25, 0, 1);
      const angle = 0.4 + t * 1.55;
      const radius = 7.5 + t * 3;
      const target = c.point.clone().add(new THREE.Vector3(0, 1.1, 0));
      const pos = target.clone().add(new THREE.Vector3(Math.cos(angle) * radius, 1.8 + t * 1.4, Math.sin(angle) * radius));
      const ground = terrainHeight(pos.x, pos.z);
      if (pos.y < ground + 0.7) pos.y = ground + 0.7;
      this.camera.position.lerp(pos, 0.2);
      this.camera.lookAt(target);
      if (this.camera.fov !== 50) { this.camera.fov = 50; this.camera.updateProjectionMatrix(); }
      if (c.impactTimer <= 0) this.endCine();
    }
  }

  /* --------------------------------------------------------------- complete */
  completeMission(summary) {
    if (this.state === 'debrief') return;
    if (this.cine.active) this.endCine();
    this.state = 'debrief';
    const before = levelFromXp(this.profile.xp);
    const totalXp = summary.xp + this.killXp;
    this.profile.cash += summary.cash;
    this.profile.xp += totalXp;
    summary.xp = totalXp;
    this.profile.completed[summary.mission.id] = true;
    this.profile.best[summary.mission.id] = Math.max(this.profile.best[summary.mission.id] || 0, summary.stars);
    this.profile.stats.kills += summary.kills;
    this.profile.stats.headshots += summary.headshots;
    this.profile.stats.shots += summary.shots;
    this.profile.stats.hits += summary.hits;
    this.profile.stats.longest = Math.max(this.profile.stats.longest, summary.longest);
    this.profile.stats.missions += 1;
    this.profile.lastMission = summary.mission.id;
    if (summary.mission.unlock && !this.profile.availableWeapons.includes(summary.mission.unlock)) {
      this.profile.availableWeapons.push(summary.mission.unlock);
      $('debrief-sub').dataset.unlock = WEAPONS[summary.mission.unlock]?.name || '';
    }
    const after = levelFromXp(this.profile.xp);
    summary.leveledUp = after.level > before.level;
    this.saveProfile();
    this.updateProfileUI();
    this.audio.success();
    if (summary.leveledUp) setTimeout(() => this.audio.levelUp(), 400);
    this.debriefSuccess = true;
    const idx = MISSIONS.findIndex(m => m.id === summary.mission.id);
    this.debriefNextMissionId = MISSIONS[idx + 1]?.id || null;
    this.showDebrief(summary, true);
  }

  failMission() {
    if (this.state === 'debrief') return;
    this.state = 'debrief';
    const summary = {
      mission: this.missionDef, stars: 0, cash: 0, xp: 0,
      kills: this.killedEnemies.size,
      headshots: this.missionManager?.headshots || 0,
      longest: this.stats.longest,
      time: this.missionManager?.timeElapsed || 0,
      spotted: true, complete: false,
      shots: this.stats.shots, hits: this.stats.hits,
      accuracy: this.stats.shots ? Math.round(this.stats.hits / this.stats.shots * 100) : 0
    };
    this.debriefSuccess = false;
    this.debriefNextMissionId = null;
    this.showDebrief(summary, false);
  }

  showDebrief(summary, success) {
    this.hud.hide();
    const scr = $('debrief-screen');
    scr.classList.remove('hidden');
    const head = document.querySelector('.debrief-head');
    head.classList.toggle('failed', !success);
    $('debrief-eyebrow').textContent = success ? 'OPERATION COMPLETE' : 'OPERATION FAILED';
    $('debrief-title').textContent = success ? 'MISSION ACCOMPLISHED' : 'OPERATOR DOWN';
    $('debrief-sub').textContent = `${summary.mission.name} · ${summary.mission.location}`;
    const unlockName = $('debrief-sub').dataset.unlock;
    if (success && unlockName) {
      $('debrief-sub').textContent += ` · UNLOCKED: ${unlockName}`;
      delete $('debrief-sub').dataset.unlock;
    }
    const stars = $('stars').children;
    for (let i = 0; i < 3; i++) stars[i].classList.toggle('on', success && i < summary.stars);
    $('debrief-kills').textContent = summary.kills;
    $('debrief-headshots').textContent = summary.headshots;
    $('debrief-accuracy').textContent = summary.accuracy + '%';
    $('debrief-longest').textContent = Math.round(summary.longest) + ' M';
    $('debrief-time').textContent = fmtTime(summary.time);
    $('debrief-stealth').textContent = summary.spotted ? 'COMPROMISED' : 'CLEAN';
    $('debrief-cash').textContent = summary.cash.toLocaleString('en-US');
    $('debrief-xp').textContent = summary.xp.toLocaleString('en-US');
    const info = levelFromXp(this.profile.xp);
    $('debrief-xp-fill').style.width = clamp(info.into / info.need * 100, 0, 100) + '%';
    $('debrief-xp-text').textContent = `LV ${info.level} · ${info.into} / ${info.need} XP`;
    const next = $('debrief-next');
    const hq = $('debrief-hq');
    $('debrief-retry').classList.remove('hidden');
    if (success) {
      if (this.debriefNextMissionId) {
        next.textContent = 'NEXT OPERATION';
        next.classList.remove('hidden');
        hq.classList.remove('hidden');
      } else {
        next.textContent = 'RETURN TO HQ';
        next.classList.remove('hidden');
        hq.classList.add('hidden');
      }
    } else {
      next.classList.add('hidden');
      hq.classList.remove('hidden');
    }
    this.audio.ui();
  }

  pause() {
    if (!this.isMission) return;
    this.state = 'paused';
    this.pausedFrom = 'mission';
    $('pause-screen').classList.remove('hidden');
    this.syncSettingsUI();
    this.audio.ui();
    document.exitPointerLock?.();
  }

  resume() {
    if (this.state !== 'paused') return;
    $('pause-screen').classList.add('hidden');
    this.state = 'mission';
    this.last = performance.now();
    this.audio.resume();
  }

  async returnToMenu() {
    if (this.transitioning) return;
    this.transitioning = true;
    this.hideOverlays();
    this.hud.hide();
    this.showLoading('RETURNING TO HQ', 'DEBRIEF');
    this.setLoading(20, 'PACKING GEAR');
    await sleep(80);
    this.buildMenuWorld();
    this.setLoading(100, 'UPLINK RESTORED');
    await sleep(180);
    $('loading-screen').classList.add('hidden');
    $('menu-screen').classList.remove('hidden');
    $('toast-root').innerHTML = '';
    this.refreshMenu();
    this.showPanel('deploy');
    this.state = 'menu';
    this.transitioning = false;
    this.audio.setWeather('clear', false);
  }

  hideOverlays() {
    ['loading-screen', 'menu-screen', 'pause-screen', 'debrief-screen'].forEach(id => $(id).classList.add('hidden'));
  }

  showLoading(title = 'DEPLOYING', sub = '') {
    const scr = $('loading-screen');
    scr.classList.remove('hidden');
    $('loading-status').textContent = sub || title;
    $('loading-pct').textContent = '0%';
    $('loading-progress').style.width = '0%';
  }

  setLoading(pct, status) {
    $('loading-progress').style.width = pct + '%';
    $('loading-pct').textContent = pct + '%';
    if (status) $('loading-status').textContent = status;
  }

  /* ---------------------------------------------------------------- boot */
  async boot() {
    const tips = [
      'TIP // Elevation, wind and range decide the shot. The rifle only delivers it.',
      'TIP // Hold your breath to steady the reticle before a long shot.',
      'TIP // Crouching reduces your silhouette and slows enemy detection.',
      'TIP // A round through a fuel barrel will cook off everything nearby.',
      'TIP // Adjust zeroing with [ and ] to match the range card.',
      'TIP // Headshots at extreme range trigger the ballistic camera.',
      'TIP // Enemies search your last known position after losing sight of you.'
    ];
    $('loading-tip').textContent = tips[Math.floor(Math.random() * tips.length)];
    this.setLoading(8, 'CALIBRATING BALLISTIC CORE');
    await sleep(220);
    this.setLoading(26, 'GENERATING KARST THEATER');
    await sleep(120);
    this.buildMenuWorld();
    this.setLoading(58, 'PLACING VEGETATION AND STRUCTURES');
    await sleep(160);
    this.setLoading(78, 'TRAINING GARRISON AI');
    this.audio.setSettings(this.settings);
    await sleep(180);
    this.setLoading(94, 'SYNCING FIELD COMMAND');
    await sleep(140);
    this.setLoading(100, 'READY FOR DEPLOYMENT');
    await sleep(300);
    $('loading-screen').classList.add('hidden');
    $('menu-screen').classList.remove('hidden');
    this.state = 'menu';
    this.refreshMenu();
  }
}

/* ---------------------------------------------------------------- bootstrap */
function mergeSave() {
  const base = JSON.parse(JSON.stringify(DEFAULT_SAVE));
  const loaded = loadSave();
  if (!loaded) return base;
  const profile = {
    ...base, ...loaded,
    settings: { ...base.settings, ...(loaded.settings || {}) },
    stats: { ...base.stats, ...(loaded.stats || {}) },
    equipped: { ...base.equipped, ...(loaded.equipped || {}) },
    best: { ...(loaded.best || {}) },
    completed: { ...(loaded.completed || {}) },
    unlockedWeapons: Array.isArray(loaded.unlockedWeapons) ? loaded.unlockedWeapons : base.unlockedWeapons,
    unlockedScopes: Array.isArray(loaded.unlockedScopes) ? loaded.unlockedScopes : base.unlockedScopes,
    unlockedSkins: Array.isArray(loaded.unlockedSkins) ? loaded.unlockedSkins : base.unlockedSkins,
    availableWeapons: Array.isArray(loaded.availableWeapons) ? loaded.availableWeapons : ['ranger']
  };
  if (!profile.unlockedWeapons.includes('ranger')) profile.unlockedWeapons.push('ranger');
  if (!profile.availableWeapons.includes('ranger')) profile.availableWeapons.push('ranger');
  if (!profile.unlockedScopes.includes('x4')) profile.unlockedScopes.push('x4');
  if (!profile.unlockedScopes.includes('x8')) profile.unlockedScopes.push('x8');
  if (!profile.unlockedSkins.includes('woodland')) profile.unlockedSkins.push('woodland');
  if (profile.settings.bulletCam === undefined) profile.settings.bulletCam = true;
  return profile;
}

async function main() {
  try {
    const profile = mergeSave();
    const game = new Game(profile);
    await document.fonts?.ready;
    await game.boot();
  } catch (err) {
    console.error(err);
    const el = document.querySelector('.loading-tip');
    if (el) el.textContent = 'CRITICAL // WebGL unavailable. Enable hardware acceleration and reload.';
  }
}

main();
