import * as THREE from 'three';
import { clamp, formatDistance, bearingDeg, compassLetter, fmtTime } from './utils.js';

const $ = id => document.getElementById(id);

export class HUD {
  constructor(game) {
    this.game = game;
    this.el = {
      hud: $('hud'),
      op: $('hud-op'),
      objectives: $('objective-list'),
      timer: $('hud-timer'),
      compass: $('compass-canvas'),
      detection: $('detection-widget'),
      detectLabel: $('detection-label'),
      detectFill: $('detect-fill'),
      markers: $('markers'),
      killfeed: $('killfeed'),
      notifications: $('notifications'),
      healthFill: $('health-fill'),
      healthValue: $('health-value'),
      stanceLabel: $('stance-label'),
      stealthLabel: $('stealth-label'),
      ammo: $('ammo-current'),
      total: $('ammo-total'),
      rounds: $('rounds'),
      weaponName: $('hud-weapon-name'),
      weaponType: $('hud-weapon-type'),
      scopeName: $('hud-scope-name'),
      skinName: $('hud-skin-name'),
      status: $('weapon-status'),
      zero: $('hud-zero'),
      zoom: $('hud-zoom'),
      windSpeed: $('wind-speed'),
      windArrow: $('wind-arrow'),
      range: $('range-value'),
      scope: $('scope-overlay'),
      scopeZero: $('scope-zero'),
      scopeWind: $('scope-wind'),
      scopeZoom: $('scope-zoom'),
      scopeRange: $('scope-range'),
      scopeElev: $('scope-elev'),
      scopeWeapon: $('scope-weapon'),
      scopeBreath: $('scope-breath-fill'),
      scopeBolt: $('scope-bolt'),
      crosshair: $('crosshair'),
      hitmarker: $('hitmarker'),
      interact: $('interact-prompt'),
      promptLabel: $('prompt-label'),
      promptFill: $('prompt-fill'),
      damageFlash: $('damage-flash'),
      damageDir: $('damage-dir'),
      cine: $('cine-overlay'),
      cineDistance: $('cine-distance'),
      minimap: $('minimap'),
      floating: $('floating-texts'),
      windWidget: document.querySelector('.wind-widget')
    };
    this.markerPool = [];
    this.markerData = [];
    this.flash = 0;
    this.dirTimer = 0;
    this.notifications = [];
    this.objectiveSignature = '';
    this.lastAmmo = -1;
    this.lastRounds = -1;
    this.hitTimer = null;
    this.cineActive = false;
    this.scoped = false;
    this.windWorld = new THREE.Vector2(0, -1);
    this.minimapCtx = this.el.minimap.getContext('2d');
    this.staticMap = document.createElement('canvas');
    this.staticMap.width = 320; this.staticMap.height = 320;
    this.drawStaticMap();
    this.resize();
    window.addEventListener('resize', () => this.resize());
    this.el.compass.width = 520; this.el.compass.height = 54;
  }

  resize() {
    const r = Math.min(window.innerHeight * 0.415, window.innerWidth * 0.27);
    document.documentElement.style.setProperty('--scope-radius', Math.max(120, r) + 'px');
    this.drawStaticMap();
  }

  show() { this.el.hud.classList.remove('hidden'); }
  hide() { this.el.hud.classList.add('hidden'); }

  setMission(mission) {
    this.el.op.textContent = mission.name;
    this.el.objectives.innerHTML = '';
    this.mission = mission;
    this.objectiveSignature = '';
    for (const o of mission.objectives) {
      const li = document.createElement('li');
      li.dataset.id = o.id;
      li.innerHTML = `<span class="obj-box"></span><span class="obj-label">${o.label}</span><span class="obj-progress"></span>`;
      this.el.objectives.appendChild(li);
    }
    const w = this.game.wind;
    this.el.scopeWeapon.textContent = this.game.weapons.def?.name || '';
    this.updateObjectiveList(true);
  }

  updateObjectiveList(force = false) {
    const mm = this.game.missionManager;
    if (!mm) return;
    const sig = mm.objectives.map(o => `${o.id}:${o.done}:${o.progress || ''}`).join('|');
    if (!force && sig === this.objectiveSignature) return;
    this.objectiveSignature = sig;
    const items = this.el.objectives.children;
    mm.objectives.forEach((o, i) => {
      const li = items[i];
      if (!li) return;
      li.classList.toggle('done', o.done);
      const pr = li.querySelector('.obj-progress');
      pr.textContent = o.progress || '';
    });
  }

  setAmmo() {
    const w = this.game.weapons;
    if (!w.def) return;
    if (w.ammo !== this.lastAmmo) {
      this.lastAmmo = w.ammo;
      this.el.ammo.textContent = String(w.ammo).padStart(2, '0');
      this.el.ammo.classList.toggle('empty', w.ammo === 0);
    }
    this.el.total.textContent = w.reserve;
    if (w.ammo !== this.lastRounds) {
      this.lastRounds = w.ammo;
      this.el.rounds.innerHTML = '';
      for (let i = 0; i < w.def.mag; i++) {
        const d = document.createElement('i');
        if (i >= w.ammo) d.className = 'empty';
        this.el.rounds.appendChild(d);
      }
    }
  }

  update(dt) {
    const g = this.game;
    const p = g.player;
    const w = g.weapons;
    const mm = g.missionManager;
    if (!mm) return;
    this.setAmmo();
    this.el.healthFill.style.width = clamp(p.health, 0, 100) + '%';
    this.el.healthFill.classList.toggle('low', p.health < 35);
    this.el.healthValue.textContent = Math.ceil(p.health);
    this.el.stanceLabel.textContent = p.crouching ? 'CROUCHED' : 'STANDING';
    this.el.stanceLabel.classList.toggle('crouched', p.crouching);
    this.el.stealthLabel.textContent = p.aiming ? 'SCOPE GLINT' : p.crouching ? 'LOW PROFILE' : p.moveAmount > 0.4 ? 'MOVING' : 'EXPOSED';
    this.el.stealthLabel.style.color = p.aiming ? 'var(--amber)' : p.crouching ? 'var(--accent-dim)' : 'var(--muted)';

    if (p.aiming) {
      this.el.ammo.style.opacity = '0.85';
    }

    // weapon state
    let status = 'READY';
    let cls = '';
    if (w.reloading) { status = 'RELOADING ' + Math.max(0, w.reloadTimer).toFixed(1) + 's'; cls = 'reloading'; }
    else if (w.ammo === 0) { status = 'EMPTY'; cls = 'reloading'; }
    else if (w.cycling) { status = 'CYCLING'; cls = 'cycling'; }
    this.el.status.textContent = status;
    this.el.status.className = cls;
    this.el.zero.textContent = 'ZERO ' + p.zeroRange;
    this.el.zoom.textContent = (p.aiming ? p.zoom.toFixed(0) : p.zoom.toFixed(0)) + '×';
    this.el.timer.textContent = fmtTime(mm.timeElapsed);

    // detection
    const maxDet = g.enemies.maxDetection;
    const spotted = g.enemies.combatCount > 0;
    this.el.detection.classList.toggle('spotted', spotted);
    this.el.detectLabel.textContent = spotted ? 'SPOTTED' : maxDet > 0.12 ? 'SUSPICIOUS' : 'UNDETECTED';
    this.el.detectFill.style.width = clamp((spotted ? 1 : maxDet) * 100, 0, 100) + '%';

    // wind
    const wind = g.wind;
    this.el.windSpeed.textContent = wind.length().toFixed(1);
    this.el.windSpeed.parentElement.querySelector('small').textContent = wind.length() < 1 ? 'M/S' : 'M/S';
    const rel = Math.atan2(wind.x, -wind.z) - Math.atan2(-Math.sin(p.yaw), Math.cos(p.yaw));
    this.el.windArrow.querySelector('svg').style.transform = `rotate(${rel * 180 / Math.PI}deg)`;
    const arrowChars = ['↑', '↗', '→', '↘', '↓', '↙', '←', '↖'];
    const idx = Math.round(((rel * 180 / Math.PI) + 360) % 360 / 45) % 8;
    this.el.scopeWind.textContent = `WIND // ${wind.length().toFixed(1)} M/S ${arrowChars[idx]}`;

    // range
    const rng = g.rangeToTarget;
    this.el.range.textContent = rng ? Math.round(rng) : '---';

    // scope
    this.el.scopeZero.textContent = `ZERO // ${p.zeroRange}M`;
    this.el.scopeZoom.textContent = p.zoom.toFixed(1) + '×';
    this.el.scopeRange.textContent = 'RANGE // ' + (rng ? Math.round(rng) + 'M' : '---');
    const drop = 0.5 * 9.81 * Math.pow(rng / (w.def?.velocity || 780), 2);
    this.el.scopeElev.textContent = 'DROP // ' + (rng ? drop.toFixed(2) + 'M' : '--');
    this.el.scopeBreath.style.width = p.stamina + '%';
    this.el.scopeBolt.classList.toggle('hidden', !w.cycling && !w.reloading);

    // damage flash
    if (this.flash > 0) {
      this.flash = Math.max(0, this.flash - dt * 1.8);
      this.el.damageFlash.style.opacity = String(this.flash);
    }
    if (this.dirTimer > 0) {
      this.dirTimer -= dt;
      this.el.damageDir.style.opacity = String(clamp(this.dirTimer * 1.5, 0, 0.8));
    }

    // interaction
    if (mm.interactTarget) {
      this.el.promptFill.style.width = clamp(mm.interactProgress / 3.2 * 100, 0, 100) + '%';
    }

    this.updateObjectiveList();
    this.updateMarkers(dt);
    this.drawCompass();
    this.drawMinimap();
  }

  setInteractPrompt(target) {
    if (target) {
      this.el.interact.classList.remove('hidden');
      const isTouch = document.body.classList.contains('touch');
      this.el.interact.querySelector('.prompt-key').textContent = isTouch ? 'USE' : 'E';
      this.el.promptLabel.textContent = target.label;
      this.game.missionManager.interactTarget = target;
    } else {
      this.el.interact.classList.add('hidden');
      if (this.game.missionManager) this.game.missionManager.interactTarget = null;
      this.el.promptFill.style.width = '0%';
    }
  }

  setInteractProgress(progress) {
    const target = this.game.missionManager?.interactTarget;
    const obj = this.game.missionManager?.objectives.find(o => o.type === 'interact' && o.object === target?.id);
    const dur = obj?.duration || 3.2;
    this.el.promptFill.style.width = clamp(progress / dur * 100, 0, 100) + '%';
  }

  onScope(v) {
    this.scoped = v;
    this.el.scope.classList.toggle('hidden', !v);
    this.el.hud.classList.toggle('scoped', v);
  }

  onZoom(z) { this.el.scopeZoom.textContent = z.toFixed(1) + '×'; }
  onZero(z) { this.el.scopeZero.textContent = `ZERO // ${z}M`; this.el.zero.textContent = 'ZERO ' + z; }
  onStance(c) {
    this.el.stanceLabel.textContent = c ? 'CROUCHED' : 'STANDING';
    this.el.stanceLabel.classList.toggle('crouched', c);
  }

  onShotFired() {
    this.el.crosshair.animate(
      [{ transform: 'scale(1)' }, { transform: 'scale(1.55)' }, { transform: 'scale(1)' }],
      { duration: 160, easing: 'ease-out' }
    );
  }

  hitMarker(head = false, kill = false) {
    const el = this.el.hitmarker;
    el.className = 'show' + (kill ? ' kill' : '') + (head ? ' head' : '');
    clearTimeout(this.hitTimer);
    this.hitTimer = setTimeout(() => { el.className = ''; }, kill ? 420 : 180);
  }

  damageFlash(amount) {
    this.flash = Math.min(1, this.flash + amount / 35 + 0.25);
    this.el.damageFlash.style.opacity = String(this.flash);
  }

  damageDirection(dir, yaw) {
    const viewFwd = new THREE.Vector2(Math.sin(yaw), Math.cos(yaw));
    const d = new THREE.Vector2(dir.x, dir.z).normalize();
    const angle = Math.atan2(d.x * viewFwd.y - d.y * viewFwd.x, d.x * viewFwd.x + d.y * viewFwd.y);
    this.el.damageDir.style.transform = `rotate(${angle * 180 / Math.PI}deg)`;
    this.el.damageDir.style.opacity = '0.75';
    this.dirTimer = 0.55;
  }

  alertPulse() {
    this.el.detection.animate([{ filter: 'brightness(2)' }, { filter: 'brightness(1)' }], { duration: 400 });
  }

  notify(title, sub = '', type = '') {
    const el = document.createElement('div');
    el.className = 'toast ' + type;
    el.innerHTML = `<b>${title}</b>${sub ? `<span>${sub}</span>` : ''}`;
    this.el.notifications.appendChild(el);
    setTimeout(() => el.classList.add('fade'), 2600);
    setTimeout(() => el.remove(), 3100);
    while (this.el.notifications.children.length > 3) this.el.notifications.firstChild.remove();
  }

  objectiveComplete(label) {
    this.notify('OBJECTIVE COMPLETE', label, 'objective');
    const li = [...this.el.objectives.children].find(l => l.textContent.includes(label));
    if (li) { li.classList.add('flash'); setTimeout(() => li.classList.remove('flash'), 900); }
    this.audioPing();
  }
  audioPing() { this.game.audio.ping(); }

  killFeed(enemy, head, dist) {
    const el = document.createElement('div');
    el.className = 'kf' + (head ? ' head' : '');
    el.innerHTML = `<b>${enemy.name || (enemy.officer ? 'ENEMY OFFICER' : 'HOSTILE')}</b><span>${head ? 'HEADSHOT · ' : ''}${Math.round(dist)} M</span>`;
    this.el.killfeed.appendChild(el);
    setTimeout(() => el.classList.add('fade'), 4200);
    setTimeout(() => el.remove(), 4800);
    while (this.el.killfeed.children.length > 4) this.el.killfeed.firstChild.remove();
  }

  floatText(worldPos, text, cls = '') {
    const g = this.game;
    if (!worldPos) return;
    const v = worldPos.clone().project(g.camera);
    if (v.z > 1) return;
    const x = (v.x * 0.5 + 0.5) * window.innerWidth;
    const y = (-v.y * 0.5 + 0.5) * window.innerHeight;
    if (x < 0 || x > window.innerWidth || y < 0 || y > window.innerHeight) return;
    const el = document.createElement('div');
    el.className = 'float-text ' + cls;
    el.textContent = text;
    el.style.left = x + 'px';
    el.style.top = y + 'px';
    this.el.floating.appendChild(el);
    setTimeout(() => el.remove(), 1200);
  }

  showCine(distance) {
    this.cineActive = true;
    this.el.cine.classList.remove('hidden');
    this.el.cineDistance.textContent = Math.round(distance) + ' M';
  }
  hideCine() {
    this.cineActive = false;
    this.el.cine.classList.add('hidden');
    this.el.hitmarker.className = '';
  }

  updateMarkers() {
    const g = this.game;
    if (!g.settings.showMarkers) {
      this.markerPool.forEach(m => m.el.style.display = 'none');
      return;
    }
    const markers = g.missionManager ? g.missionManager.getMarkers() : [];
    while (this.markerPool.length < markers.length) {
      const el = document.createElement('div');
      el.className = 'marker';
      el.innerHTML = '<span class="mk-diamond"></span><span class="mk-label"></span><span class="mk-sub"></span>';
      this.el.markers.appendChild(el);
      this.markerPool.push({ el, label: el.querySelector('.mk-label'), sub: el.querySelector('.mk-sub') });
    }
    const w = window.innerWidth, h = window.innerHeight;
    this.markerPool.forEach((m, i) => {
      const data = markers[i];
      if (!data) { m.el.style.display = 'none'; return; }
      const pos = data.pos.clone();
      const camSpace = pos.clone().applyMatrix4(g.camera.matrixWorldInverse);
      const behind = camSpace.z > -0.1;
      const v = pos.project(g.camera);
      let x = (v.x * 0.5 + 0.5) * w;
      let y = (-v.y * 0.5 + 0.5) * h;
      let off = behind || x < 24 || x > w - 24 || y < 54 || y > h - 44;
      if (behind) { x = w - x; y = h - y; }
      if (!off && v.z <= 1) {
        m.el.style.display = 'flex';
        m.el.classList.remove('offscreen');
        m.el.className = 'marker ' + data.kind;
        m.el.style.left = x + 'px';
        m.el.style.top = y + 'px';
        m.el.style.opacity = '1';
      } else if (g.settings.showMarkers && !behind) {
        const cx = w / 2, cy = h / 2;
        let dx = x - cx, dy = y - cy;
        const ang = Math.atan2(dy, dx);
        const rx = w / 2 - 34, ry = h / 2 - 44;
        const scale = Math.min(rx / Math.abs(Math.cos(ang) || 0.001), ry / Math.abs(Math.sin(ang) || 0.001));
        x = cx + Math.cos(ang) * scale;
        y = cy + Math.sin(ang) * scale;
        m.el.style.display = 'flex';
        m.el.className = 'marker offscreen ' + data.kind;
        m.el.style.left = x + 'px';
        m.el.style.top = y + 'px';
        m.el.style.opacity = '0.7';
      } else {
        m.el.style.display = 'none';
      }
      m.label.textContent = data.label;
      const dist = g.player.position.distanceTo(data.pos);
      m.sub.textContent = data.sub || (dist ? formatDistance(dist) : '');
      if (data.kind === 'exfil' || data.kind === 'objective') m.sub.textContent = formatDistance(dist);
    });
  }

  drawCompass() {
    const c = this.el.compass;
    const ctx = c.getContext('2d');
    const W = c.width, H = c.height;
    ctx.clearRect(0, 0, W, H);
    const p = this.game.player;
    const heading = bearingDeg(-Math.sin(p.yaw), -Math.cos(p.yaw));
    const center = W / 2;
    const ppd = W / 110; // pixels per degree
    // vignette edges
    const grad = ctx.createLinearGradient(0, 0, W, 0);
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(0.15, 'rgba(4,7,5,0.55)');
    grad.addColorStop(0.85, 'rgba(4,7,5,0.55)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);
    // ticks
    for (let a = 0; a < 360; a += 5) {
      let diff = ((a - heading + 540) % 360) - 180;
      if (Math.abs(diff) > 58) continue;
      const x = center + diff * ppd;
      const major = a % 45 === 0;
      const med = a % 15 === 0;
      ctx.strokeStyle = major ? 'rgba(214,226,200,.9)' : med ? 'rgba(214,226,200,.5)' : 'rgba(214,226,200,.24)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, 8);
      ctx.lineTo(x, 8 + (major ? 12 : med ? 8 : 5));
      ctx.stroke();
      if (major) {
        const labels = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
        ctx.fillStyle = a % 90 === 0 ? 'rgba(226,235,214,.95)' : 'rgba(190,202,178,.7)';
        ctx.font = '600 13px "Barlow Condensed", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(labels[a], x, 36);
        ctx.fillStyle = 'rgba(150,164,140,.55)';
        ctx.font = '8px "Share Tech Mono", monospace';
        ctx.fillText(String(a).padStart(3, '0'), x, 47);
      }
    }
    // center caret
    ctx.fillStyle = '#c9d86a';
    ctx.beginPath();
    ctx.moveTo(center, 2);
    ctx.lineTo(center - 5, 9);
    ctx.lineTo(center + 5, 9);
    ctx.fill();
    // objective bearings
    const mm = this.game.missionManager;
    if (mm) {
      const markers = mm.getMarkers();
      markers.slice(0, 6).forEach(m => {
        if (m.kind === 'exfil' || m.kind === 'target' || m.kind === 'objective') {
          const b = bearingDeg(m.pos.x - p.position.x, m.pos.z - p.position.z);
          let diff = ((b - heading + 540) % 360) - 180;
          const x = clamp(center + diff * ppd, 14, W - 14);
          ctx.fillStyle = m.kind === 'target' ? '#ff8a6d' : m.kind === 'exfil' ? '#c9d86a' : '#e2a94e';
          if (m.kind === 'target') ctx.fillRect(x - 3, 23, 6, 6);
          else { ctx.beginPath(); ctx.moveTo(x, 20); ctx.lineTo(x + 4, 28); ctx.lineTo(x - 4, 28); ctx.fill(); }
        }
      });
    }
    // heading readout
    ctx.fillStyle = 'rgba(210,222,196,.7)';
    ctx.font = '9px "Share Tech Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(String(Math.round(heading)).padStart(3, '0') + '°  ' + compassLetter(heading), center, H - 3);
  }

  drawStaticMap() {
    const c = this.staticMap;
    const ctx = c.getContext('2d');
    const S = 320;
    const scale = S / 940;
    const toX = x => S / 2 + x * scale;
    const toY = z => S / 2 + z * scale;
    ctx.clearRect(0, 0, S, S);
    // terrain background
    const g = ctx.createRadialGradient(S / 2, S / 2, 10, S / 2, S / 2, S / 2);
    g.addColorStop(0, 'rgba(42,52,36,.88)');
    g.addColorStop(0.6, 'rgba(29,37,26,.88)');
    g.addColorStop(1, 'rgba(10,15,12,.92)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(S / 2, S / 2, S / 2 - 2, 0, Math.PI * 2); ctx.fill();
    // grid
    ctx.strokeStyle = 'rgba(201,216,106,.08)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 6; i++) {
      const r = (S / 2) * i / 6;
      ctx.beginPath(); ctx.arc(S / 2, S / 2, r, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(201,216,106,.055)';
    for (let i = -4; i <= 4; i++) {
      ctx.beginPath(); ctx.moveTo(S / 2 + i * 35, 0); ctx.lineTo(S / 2 + i * 35, S); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, S / 2 + i * 35); ctx.lineTo(S, S / 2 + i * 35); ctx.stroke();
    }
    // forest blob
    ctx.fillStyle = 'rgba(58,80,44,.65)';
    ctx.beginPath(); ctx.ellipse(toX(-275), toY(95), 85 * scale, 92 * scale, 0.2, 0, Math.PI * 2); ctx.fill();
    // village block
    ctx.fillStyle = 'rgba(96,91,68,.75)';
    ctx.beginPath(); ctx.arc(toX(65), toY(-70), 70 * scale, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(22,26,20,.8)';
    for (const [x, z] of [[28,-22],[88,-24],[24,-58],[100,-60],[30,-98],[98,-102],[65,-128]]) {
      ctx.fillRect(toX(x) - 4, toY(z) - 3, 8, 6);
    }
    // base
    ctx.fillStyle = 'rgba(72,78,67,.65)';
    ctx.save();
    ctx.translate(toX(-185), toY(-165));
    ctx.fillRect(-115 * scale, -100 * scale, 230 * scale, 200 * scale);
    ctx.restore();
    ctx.strokeStyle = 'rgba(201,216,106,.2)';
    ctx.strokeRect(toX(-290), toY(-264), 205 * scale, 198 * scale);
    // checkpoint
    ctx.fillStyle = 'rgba(90,86,65,.7)';
    ctx.fillRect(toX(195) - 10, toY(-115) - 8, 20, 16);
    // roads
    ctx.strokeStyle = 'rgba(170,160,125,.3)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    const pts = [[16,344],[24,280],[38,200],[52,128],[62,45],[58,-40],[56,-74],[48,-140],[20,-190],[-40,-190],[-105,-172],[-150,-155]];
    pts.forEach(([x,z],i)=> i?ctx.lineTo(toX(x),toY(z)):ctx.moveTo(toX(x),toY(z)));
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(toX(10),toY(-70)); ctx.lineTo(toX(190),toY(-112)); ctx.stroke();
  }

  drawMinimap() {
    const ctx = this.minimapCtx;
    const S = 320;
    const scale = S / 940;
    const toX = x => S / 2 + x * scale;
    const toY = z => S / 2 + z * scale;
    const p = this.game.player;
    ctx.clearRect(0, 0, S, S);
    ctx.save();
    ctx.beginPath(); ctx.arc(S / 2, S / 2, S / 2 - 2, 0, Math.PI * 2); ctx.clip();
    ctx.drawImage(this.staticMap, 0, 0);
    // view cone
    const heading = Math.atan2(-Math.cos(p.yaw), -Math.sin(p.yaw));
    ctx.fillStyle = 'rgba(201,216,106,.1)';
    ctx.beginPath();
    ctx.moveTo(toX(p.position.x), toY(p.position.z));
    ctx.arc(toX(p.position.x), toY(p.position.z), 90, heading - 0.48, heading + 0.48);
    ctx.closePath(); ctx.fill();
    // enemies (only known)
    for (const e of this.game.enemies.enemies) {
      if (!e.alive) continue;
      const dist = e.position.distanceTo(p.position);
      const known = e.state === 'combat' || dist < 95;
      if (!known) continue;
      ctx.fillStyle = e.officer ? '#ff8a6d' : '#d2492e';
      ctx.beginPath();
      ctx.arc(toX(e.position.x), toY(e.position.z), e.officer ? 4.5 : 3, 0, Math.PI * 2);
      ctx.fill();
    }
    // mission markers
    const markers = this.game.missionManager?.getMarkers() || [];
    for (const m of markers) {
      ctx.fillStyle = m.kind === 'target' ? '#ff8a6d' : m.kind === 'exfil' ? '#c9d86a' : '#e2a94e';
      ctx.save();
      ctx.translate(toX(m.pos.x), toY(m.pos.z));
      ctx.rotate(Math.PI / 4);
      ctx.fillRect(-4, -4, 8, 8);
      ctx.restore();
    }
    // player
    const px = toX(p.position.x), py = toY(p.position.z);
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(Math.atan2(-Math.sin(p.yaw), Math.cos(p.yaw)));
    ctx.fillStyle = '#ecf3df';
    ctx.beginPath(); ctx.moveTo(0, -8); ctx.lineTo(5, 6); ctx.lineTo(0, 3); ctx.lineTo(-5, 6); ctx.closePath(); ctx.fill();
    ctx.restore();
    // outer ring
    ctx.restore();
    ctx.strokeStyle = 'rgba(201,216,106,.14)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(S / 2, S / 2, S / 2 - 4, 0, Math.PI * 2); ctx.stroke();
  }

  reset() {
    this.el.killfeed.innerHTML = '';
    this.el.notifications.innerHTML = '';
    this.el.floating.innerHTML = '';
    this.el.scope.classList.add('hidden');
    this.el.interact.classList.add('hidden');
    this.el.cine.classList.add('hidden');
    this.el.detection.classList.remove('spotted');
    this.el.hud.classList.remove('scoped');
    this.markerPool.forEach(m => m.el.remove());
    this.markerPool = [];
    this.flash = 0;
    this.el.damageFlash.style.opacity = '0';
    this.el.scopeBolt.classList.add('hidden');
  }
}
