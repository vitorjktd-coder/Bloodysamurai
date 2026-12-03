import * as THREE from 'three';
import { clamp, lerp, terrainHeight, formatDistance } from './utils.js';

const GRAVITY = 9.81;

export class WeaponSystem {
  constructor(scene, camera, world, audio, effects, game) {
    this.scene = scene;
    this.camera = camera;
    this.world = world;
    this.audio = audio;
    this.effects = effects;
    this.game = game;
    this.bullets = [];
    this.def = null;
    this.scope = null;
    this.skin = null;
    this.ammo = 0;
    this.reserve = 0;
    this.boltTimer = 0;
    this.reloadTimer = 0;
    this.reloadTotal = 0;
    this.recoilKick = 0;
    this.boltAnim = 0;
    this.lastShotTime = -10;
    this.specialCooldown = 0;
    this.viewmodel = null;
    this.visible = true;
    this.fireQueued = false;
    this.shotsFired = 0;
    this.hits = 0;
    this.buildViewmodel();
  }

  setLoadout(weaponDef, scopeDef, skinDef) {
    this.def = weaponDef;
    this.scope = scopeDef;
    this.skin = skinDef;
    this.ammo = weaponDef.mag;
    this.reserve = weaponDef.reserve;
    this.boltTimer = 0;
    this.reloadTimer = 0;
    this.specialCooldown = 0;
    this.applySkin();
  }

  resetAmmo() {
    this.ammo = this.def.mag;
    this.reserve = this.def.reserve;
    this.boltTimer = 0;
    this.reloadTimer = 0;
  }

  buildViewmodel() {
    const g = new THREE.Group();
    this.bodyMat = new THREE.MeshStandardMaterial({ color: 0x666a4e, roughness: 0.68, metalness: 0.08 });
    this.metalMat = new THREE.MeshStandardMaterial({ color: 0x53564f, roughness: 0.48, metalness: 0.28 });
    this.accMat = new THREE.MeshStandardMaterial({ color: 0x424738, roughness: 0.82, metalness: 0.05 });
    this.glassMat = new THREE.MeshPhysicalMaterial({ color: 0x2a3a4a, roughness: 0.1, metalness: 0.4, transparent: true, opacity: 0.7 });
    const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.rotation.set(rx, ry, rz);
      m.scale.set(sx, sy, sz);
      m.castShadow = false;
      g.add(m);
      return m;
    };
    // stock
    add(new THREE.BoxGeometry(0.11, 0.16, 0.5), this.bodyMat, 0, -0.03, 0.18, 0.04);
    add(new THREE.BoxGeometry(0.14, 0.22, 0.18), this.bodyMat, 0, -0.06, 0.48);
    add(new THREE.BoxGeometry(0.09, 0.1, 0.5), this.accMat, 0, 0.08, -0.16);
    // receiver
    add(new THREE.BoxGeometry(0.13, 0.15, 0.7), this.metalMat, 0, 0.06, -0.5);
    // barrel
    add(new THREE.CylinderGeometry(0.022, 0.03, 1.15, 8), this.metalMat, 0, 0.085, -1.38, Math.PI / 2);
    // suppressor / muzzle brake
    add(new THREE.CylinderGeometry(0.042, 0.045, 0.22, 8), this.metalMat, 0, 0.085, -1.98, Math.PI / 2);
    // bolt handle
    this.boltHandle = add(new THREE.BoxGeometry(0.03, 0.03, 0.2), this.metalMat, 0.09, 0.06, -0.3, 0, 0.3, 0.9);
    this.boltKnob = add(new THREE.SphereGeometry(0.035, 8, 6), this.metalMat, 0.17, 0.01, -0.25);
    // magazine
    add(new THREE.BoxGeometry(0.1, 0.16, 0.16), this.accMat, 0, -0.09, -0.55);
    // trigger guard
    add(new THREE.TorusGeometry(0.055, 0.012, 6, 10, Math.PI), this.metalMat, 0, -0.09, -0.1, 0, 0, Math.PI);
    // stock detail
    add(new THREE.BoxGeometry(0.03, 0.05, 0.32), this.accMat, 0, -0.135, 0.16);
    // scope
    this.scopeGroup = new THREE.Group();
    this.scopeGroup.position.set(0, 0.21, -0.42);
    g.add(this.scopeGroup);
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.52, 12), this.metalMat);
    tube.rotation.x = Math.PI / 2;
    this.scopeGroup.add(tube);
    const bell1 = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.055, 0.13, 12), this.metalMat);
    bell1.rotation.x = Math.PI / 2; bell1.position.z = -0.3;
    this.scopeGroup.add(bell1);
    const bell2 = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.068, 0.13, 12), this.metalMat);
    bell2.rotation.x = Math.PI / 2; bell2.position.z = 0.28;
    this.scopeGroup.add(bell2);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.06, 16), this.glassMat);
    lens.position.z = 0.35; lens.rotation.y = Math.PI;
    this.scopeGroup.add(lens);
    for (const z of [-0.18, 0.18]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.062, 0.012, 6, 12), this.metalMat);
      ring.position.z = z; this.scopeGroup.add(ring);
    }
    // bipod
    add(new THREE.BoxGeometry(0.015, 0.2, 0.015), this.metalMat, -0.06, -0.12, -1.7, 0, 0, 0.45);
    add(new THREE.BoxGeometry(0.015, 0.2, 0.015), this.metalMat, 0.06, -0.12, -1.7, 0, 0, -0.45);
    // gloved hands on the grip and fore-end
    const gloveMat = new THREE.MeshStandardMaterial({ color: 0x3d3a2e, roughness: 0.94 });
    add(new THREE.BoxGeometry(0.085, 0.1, 0.18), gloveMat, 0, -0.07, -0.35);
    add(new THREE.BoxGeometry(0.08, 0.09, 0.15), gloveMat, 0, -0.08, 0.25);

    g.position.set(0.25, -0.19, -0.62);
    g.rotation.set(0.01, 0.04, 0.02);
    g.scale.setScalar(0.33);
    g.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
    this.camera.add(g);
    if (!this.camera.parent) this.scene.add(this.camera);
    this.viewmodel = g;
    this.muzzleLocal = new THREE.Vector3(0, 0.085, -2.08);
  }

  applySkin() {
    if (!this.skin) return;
    this.bodyMat.color.setHex(this.skin.color);
    this.accMat.color.setHex(this.skin.accent);
    this.metalMat.color.setHex(this.skin.metal);
    this.metalMat.metalness = this.skin.id === 'gold' ? 0.6 : 0.28;
    this.bodyMat.metalness = this.skin.id === 'gold' ? 0.45 : 0.08;
    this.bodyMat.roughness = this.skin.id === 'gold' ? 0.32 : 0.66;
  }

  get busy() { return this.reloadTimer > 0 || this.boltTimer > 0; }
  get reloading() { return this.reloadTimer > 0; }
  get cycling() { return this.boltTimer > 0 && this.reloadTimer <= 0; }

  startReload() {
    if (this.reloading || this.ammo >= this.def.mag) return false;
    if (this.reserve <= 0) return false;
    this.reloadTimer = this.def.reload;
    this.reloadTotal = this.def.reload;
    this.boltTimer = 0;
    this.audio.reload(this.def.reload);
    this.game.hud?.onReloadStart?.(this.def.reload);
    return true;
  }

  canFire() {
    return this.ammo > 0 && !this.busy && this.game.player.alive && !this.game.cine.active && this.game.missionManager.state !== 'debrief';
  }

  fire() {
    if (!this.canFire()) {
      if (this.ammo <= 0 && !this.reloading) { this.audio.dryFire(); this.startReload(); }
      return null;
    }
    this.ammo--;
    this.shotsFired++;
    this.lastShotTime = this.game.time;

    const player = this.game.player;
    const origin = this.camera.getWorldPosition(new THREE.Vector3());
    const dir = this.camera.getWorldDirection(new THREE.Vector3());

    // zeroing: angle barrel upward so trajectory crosses sight line at zero range
    const zero = player.zeroRange;
    const g = GRAVITY;
    const tZero = zero / this.def.velocity;
    const drop = 0.5 * g * tZero * tZero;
    const angle = Math.atan2(drop, zero);
    const right = new THREE.Vector3().crossVectors(dir, new THREE.Vector3(0, 1, 0)).normalize();
    if (right.lengthSq() < 0.01) right.set(1, 0, 0);
    dir.applyAxisAngle(right, angle);

    // sway/spread from player
    const spread = player.getSpread();
    const a = Math.random() * Math.PI * 2;
    const r = Math.sqrt(Math.random()) * spread;
    const up = new THREE.Vector3(0, 1, 0);
    const side = new THREE.Vector3().crossVectors(dir, up).normalize();
    dir.applyAxisAngle(up, Math.cos(a) * r).applyAxisAngle(side, Math.sin(a) * r).normalize();

    // muzzle offset from camera but near centre to avoid cover clipping
    origin.addScaledVector(dir, 0.4);

    const bullet = {
      pos: origin.clone(),
      prev: origin.clone(),
      vel: dir.clone().multiplyScalar(this.def.velocity),
      life: 5,
      tracer: this.makeTracer(origin),
      mesh: this.makeBulletMesh(origin),
      travelled: 0,
      start: origin.clone(),
      shot: { distance: 0, head: false, enemy: null },
      special: false,
      wind: this.game.wind.clone(),
    };
    this.bullets.push(bullet);

    // recoil + animation
    const kick = this.def.id === 'nemesis' ? 1.35 : this.def.id === 'vektor' ? 0.75 : 1;
    player.addRecoil(0.021 * kick, (Math.random() - 0.5) * 0.008 * kick, 0.12 * kick);
    this.recoilKick = 1;
    this.boltTimer = this.def.bolt;
    this.audio.gunshot(this.def.sound, this.def.suppressed, 0);
    const muzzleWorld = this.muzzleLocal.clone().applyMatrix4(this.viewmodel.matrixWorld);
    if (!player.aiming) {
      this.effects.muzzleFlash(muzzleWorld, this.def.suppressed ? 0xffa050 : 0xffd08a, this.def.suppressed ? 0.2 : 0.55);
    }
    this.game.effects.muzzleFlash(origin.clone().addScaledVector(dir, 0.8), this.def.suppressed ? 0xffa050 : 0xffd08a, this.def.suppressed ? 0.2 : 0.7);
    this.game.enemies.onPlayerShot(player.position, this.def.suppressed);
    this.game.onShotFired(this.def);

    // predicted trajectory for special-shot cinematic
    const prediction = this.predictTrajectory(origin.clone(), dir.clone(), bullet);
    if (prediction && prediction.enemy && prediction.enemy.alive) {
      const dist = prediction.dist;
      const expectedKill = prediction.head || this.def.damage * (prediction.head ? this.def.headMul : 1) >= prediction.enemy.health;
      if (expectedKill && (prediction.head ? dist > 70 : dist > 190) && this.specialCooldown <= 0 && this.game.settings.bulletCam !== false) {
        bullet.special = true;
        this.specialCooldown = 30;
        this.game.beginBulletCam(prediction, bullet);
      }
    }
    this.game.hud?.onShotFired?.();
    return bullet;
  }

  predictTrajectory(origin, dir, bullet) {
    const pos = origin.clone();
    const vel = dir.multiplyScalar(this.def.velocity);
    const step = 1 / 120;
    for (let i = 0; i < 360; i++) {
      const prev = pos.clone();
      vel.y -= GRAVITY * step;
      vel.x += bullet.wind.x * 0.34 * step;
      vel.z += bullet.wind.z * 0.34 * step;
      pos.addScaledVector(vel, step);
      const segDir = pos.clone().sub(prev);
      const len = segDir.length();
      if (len < 1e-5) continue;
      segDir.divideScalar(len);
      const eHit = this.game.enemies.raycastEnemies(prev, pos);
      const wHit = this.world.raycastStatic(prev, segDir, len);
      const terrain = pos.y <= terrainHeight(pos.x, pos.z);
      if (eHit && (!wHit.hit || eHit.dist < wHit.dist) && !terrain) {
        return { enemy: eHit.enemy, head: eHit.head, dist: prev.distanceTo(this.camera.getWorldPosition(new THREE.Vector3())), point: eHit.point };
      }
      if ((wHit.hit && wHit.dist < len) || terrain) return null;
    }
    return null;
  }

  makeTracer(pos) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([pos.x, pos.y, pos.z, pos.x, pos.y, pos.z], 3));
    const mat = new THREE.LineBasicMaterial({ color: 0xffe0a6, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
    const line = new THREE.Line(geo, mat);
    line.frustumCulled = false;
    this.scene.add(line);
    return line;
  }

  makeBulletMesh(pos) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.055, 6, 4), new THREE.MeshBasicMaterial({ color: 0xffd893 }));
    m.position.copy(pos);
    m.renderOrder = 4;
    this.scene.add(m);
    return m;
  }

  updateBullets(dt) {
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      b.life -= dt;
      if (b.life <= 0) { this.removeBullet(i); continue; }
      // high-speed substeps
      let remaining = dt;
      while (remaining > 0 && b.life > 0) {
        const step = Math.min(remaining, 0.012);
        remaining -= step;
        const prev = b.pos.clone();
        b.vel.y -= GRAVITY * step;
        b.vel.x += b.wind.x * 0.34 * step;
        b.vel.z += b.wind.z * 0.34 * step;
        const next = b.pos.clone().addScaledVector(b.vel, step);
        const seg = next.clone().sub(prev);
        const len = seg.length();
        if (len < 1e-5) continue;
        const dir = seg.clone().divideScalar(len);

        const eHit = this.game.enemies.raycastEnemies(prev, next);
        const wHit = this.world.raycastStatic(prev, dir, len);
        let terrainPoint = null;
        if (next.y <= terrainHeight(next.x, next.z)) {
          let lo = 0, hi = 1;
          for (let k = 0; k < 6; k++) {
            const mid = (lo + hi) / 2;
            const p = prev.clone().lerp(next, mid);
            if (p.y <= terrainHeight(p.x, p.z)) hi = mid; else lo = mid;
          }
          terrainPoint = prev.clone().lerp(next, hi);
        }

        let closest = null;
        if (eHit) closest = { type: 'enemy', dist: eHit.dist, hit: eHit, point: eHit.point };
        if (wHit.hit && (!closest || wHit.dist < closest.dist)) {
          const isDest = !!wHit.obj?.destructibleId;
          closest = { type: isDest ? 'destructible' : 'world', dist: wHit.dist, obj: wHit.obj, point: wHit.point };
        }
        if (terrainPoint) {
          const td = prev.distanceTo(terrainPoint);
          if (!closest || td < closest.dist) closest = { type: 'terrain', dist: td, point: terrainPoint };
        }

        if (closest) {
          this.handleImpact(b, closest);
          this.removeBullet(i);
          break;
        }
        b.pos.copy(next);
        b.travelled += len;
      }
      if (this.bullets[i] === b) {
        // update tracer tail
        const posArr = b.tracer.geometry.attributes.position.array;
        const tail = b.pos.clone().addScaledVector(b.vel.clone().normalize(), -Math.min(22, b.vel.length() * 0.028));
        posArr[0] = tail.x; posArr[1] = tail.y; posArr[2] = tail.z;
        posArr[3] = b.pos.x; posArr[4] = b.pos.y; posArr[5] = b.pos.z;
        b.tracer.geometry.attributes.position.needsUpdate = true;
        b.mesh.position.copy(b.pos);
        b.mesh.scale.setScalar(1 + Math.min(2, b.travelled / 300));
      }
    }
  }

  handleImpact(bullet, hit) {
    const game = this.game;
    const point = hit.point;
    if (hit.type === 'enemy') {
      const enemy = hit.hit.enemy;
      const head = hit.hit.head;
      const dist = bullet.start.distanceTo(point);
      const falloff = clamp(1 - dist / 3200, 0.72, 1);
      const damage = this.def.damage * (head ? this.def.headMul : 1) * falloff;
      const result = enemy.damage(damage, { head, point, byPlayer: true });
      this.hits++;
      game.effects.impactBlood(point, head ? 1.6 : 1.1);
      game.audio.hit(head);
      game.registerHit({ enemy, head, damage, point, dist, killed: result?.killed, bullet });
      if (result?.killed) {
        game.effects.spawn(head ? point : enemy.bodyCenter().clone(), { count: 12, color: 0x6d1111, speed: 2.2, spread: 0.3, gravity: 11, life: 0.7, size: 0.13 });
      }
    } else if (hit.type === 'destructible') {
      const d = hit.obj?.destructibleId ? this.world.destructibles.get(hit.obj.destructibleId) : null;
      if (d && d.alive) {
        const res = this.world.damageDestructible(d.id, this.def.damage * 1.2, point);
        game.effects.impactMetal(point, new THREE.Vector3(0, 1, 0));
        game.audio.ping();
        if (res?.destroyed) game.onObjectDestroyed(res.obj, point);
        else game.hud?.hitMarker?.(false, false);
        game.spawnFloatingText?.(point, 'BLOCKED', '#d9b06a');
      } else {
        game.effects.impactMetal(point, new THREE.Vector3(0, 1, 0));
      }
    } else if (hit.type === 'terrain') {
      const normal = new THREE.Vector3(0, 1, 0);
      game.effects.impactDust(point, normal, 1);
      game.audio.impact(true);
    } else {
      const normal = new THREE.Vector3(0, 1, 0);
      game.effects.impactDust(point, normal, 0.8);
      game.audio.impact(false);
    }
    if (bullet.special) game.onSpecialImpact?.(point, hit);
  }

  removeBullet(i) {
    const b = this.bullets[i];
    this.scene.remove(b.tracer);
    this.scene.remove(b.mesh);
    b.tracer.geometry.dispose();
    b.tracer.material.dispose();
    b.mesh.geometry.dispose();
    b.mesh.material.dispose();
    this.bullets.splice(i, 1);
  }

  update(dt, realDt) {
    if (this.reloadTimer > 0) {
      this.reloadTimer -= realDt;
      if (this.reloadTimer <= 0) {
        const need = this.def.mag - this.ammo;
        const take = Math.min(need, this.reserve);
        this.ammo += take;
        this.reserve -= take;
        this.game.hud?.onReloadEnd?.();
        this.audio.click();
        if (this.game.settings.autoBolt && this.ammo > 0) this.boltTimer = this.def.bolt * 0.6;
      }
    }
    if (this.boltTimer > 0) {
      const was = this.boltTimer;
      this.boltTimer -= realDt;
      if (was > 0 && this.boltTimer <= 0) {
        this.audio.click();
        this.game.hud?.onBoltReady?.();
      }
      this.boltAnim = Math.sin(clamp(1 - this.boltTimer / this.def.bolt, 0, 1) * Math.PI);
    } else this.boltAnim *= 0.8;

    this.recoilKick = Math.max(0, this.recoilKick - realDt * 6);
    this.specialCooldown = Math.max(0, this.specialCooldown - realDt);
    this.updateBullets(dt);
    this.updateViewmodel(realDt);
  }

  updateViewmodel(dt) {
    if (!this.viewmodel) return;
    const p = this.game.player;
    const hidden = p.aiming || this.game.cine.active;
    this.viewmodel.visible = this.visible && !hidden;
    this.viewmodel.position.set(0.25, -0.19, -0.62);
    this.viewmodel.rotation.set(0.01, 0.04, 0.02);
    if (this.reloading) {
      const t = 1 - this.reloadTimer / this.reloadTotal;
      const curve = Math.sin(Math.min(1, t) * Math.PI);
      this.viewmodel.position.y -= curve * 0.22;
      this.viewmodel.rotation.x += curve * 0.55;
      this.viewmodel.rotation.z += curve * 0.3;
    }
    this.viewmodel.position.z += this.recoilKick * 0.09;
    this.viewmodel.rotation.x += this.recoilKick * 0.12;
    if (this.boltAnim > 0.01) {
      this.boltHandle.rotation.z = 0.9 + this.boltAnim * 1.1;
      this.boltHandle.position.z = -0.3 + this.boltAnim * 0.12;
      this.boltKnob.position.copy(this.boltHandle.position).add(new THREE.Vector3(0.08, -0.05, 0.05));
    } else {
      this.boltHandle.rotation.z = 0.9;
      this.boltHandle.position.z = -0.3;
    }
    // sway idle
    const t = this.game.time;
    this.viewmodel.position.x += Math.sin(t * 1.1) * 0.002;
    this.viewmodel.position.y += Math.cos(t * 1.7) * 0.0015;
  }

  dispose() {
    this.bullets.slice().forEach((_, i) => this.removeBullet(0));
    if (this.viewmodel) {
      this.camera.remove(this.viewmodel);
      this.viewmodel.traverse(o => { if (o.isMesh) { o.geometry.dispose(); } });
    }
  }
}
