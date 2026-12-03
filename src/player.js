import * as THREE from 'three';
import { clamp, lerp, damp, terrainHeight, terrainNormal } from './utils.js';

const _euler = new THREE.Euler(0, 0, 0, 'YXZ');

export class Player {
  constructor(camera, world, audio, game) {
    this.camera = camera;
    this.world = world;
    this.audio = audio;
    this.game = game;
    this.position = new THREE.Vector3();
    this.velocity = new THREE.Vector3();
    this.yaw = 0;
    this.pitch = 0;
    this.baseFov = 72;
    this.fov = 72;
    this.aiming = false;
    this.aimHeld = false;
    this.crouching = false;
    this.eyeHeight = 1.68;
    this.eyeSmooth = 1.68;
    this.standingEye = 1.68;
    this.crouchEye = 1.05;
    this.health = 100;
    this.maxHealth = 100;
    this.alive = true;
    this.stamina = 100;
    this.holdingBreath = false;
    this.breathLock = false;
    this.zoom = 8;
    this.zeroRange = 200;
    this.moveAmount = 0;
    this.recoilOffset = new THREE.Vector2();
    this.recoilVel = new THREE.Vector2();
    this.shake = 0;
    this.hurtFlash = 0;
    this.lastDamageTime = -20;
    this.lastStepDist = 0;
    this.walkDist = 0;
    this.bobTimer = 0;
    this.sensitivity = 1;
    this.busy = false;
    this.interactHold = 0;
    this.deathHandled = false;
    this.inWater = false;
  }

  spawn(x, z, facing) {
    this.position.set(x, terrainHeight(x, z), z);
    this.yaw = facing;
    this.pitch = -0.02;
    this.health = 100;
    this.stamina = 100;
    this.alive = true;
    this.deathHandled = false;
    this.aiming = false;
    this.crouching = false;
    this.recoilOffset.set(0, 0);
    this.recoilVel.set(0, 0);
    this.shake = 0;
    this.lastDamageTime = -20;
    this.interactHold = 0;
    this.eyeSmooth = this.standingEye;
    this.updateCamera(0);
  }

  get eyePosition() {
    return new THREE.Vector3(this.position.x, this.position.y + this.eyeSmooth, this.position.z);
  }

  get forward() { return new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)); }

  look(dx, dy) {
    if (!this.alive || this.game.cine.active) return;
    let sens = this.sensitivity * (this.game.settings.sensitivity || 1);
    if (this.aiming) sens *= clamp(1.6 / Math.sqrt(this.zoom), 0.16, 1);
    this.yaw -= dx * sens * 0.0024;
    this.pitch -= dy * sens * 0.0024 * (this.game.settings.invertY ? -1 : 1);
    this.pitch = clamp(this.pitch, -1.42, 1.42);
  }

  applyLookPixels(dx, dy, dt) {
    // used by desktop pointer for smoothness
    this.look(dx, dy);
  }

  toggleCrouch() {
    if (!this.alive) return;
    this.crouching = !this.crouching;
    this.audio.click();
    this.game.hud?.onStance?.(this.crouching);
  }

  setAim(v) {
    if (!this.alive) return;
    if (v === this.aiming) return;
    this.aiming = v;
    if (v) {
      this.audio.click();
      this.game.hud?.onScope?.(true);
    } else {
      this.game.hud?.onScope?.(false);
    }
  }

  toggleAim() {
    this.setAim(!this.aiming);
  }

  cycleZoom(dir) {
    if (!this.alive) return;
    const scope = this.game.weapons?.scope;
    if (!scope) return;
    const steps = [4, 5, 6, 8, 10, 12].filter(z => z >= scope.minZoom && z <= scope.maxZoom);
    if (!steps.length) return;
    let idx = steps.findIndex(z => z >= this.zoom);
    if (idx < 0) idx = 0;
    idx = clamp(idx + dir, 0, steps.length - 1);
    this.zoom = steps[idx];
    this.audio.click();
    this.game.hud?.onZoom?.(this.zoom);
  }

  cycleZero(dir) {
    this.zeroRange = clamp(this.zeroRange + dir * 100, 100, 500);
    this.audio.click();
    this.game.hud?.onZero?.(this.zeroRange);
  }

  addRecoil(pitch, yaw, shake = 0.1) {
    this.recoilVel.x += pitch * 6;
    this.recoilVel.y += yaw * 6;
    this.shake = Math.max(this.shake, shake);
  }

  get shotSway() {
    const t = this.game.time;
    const steady = this.holdingBreath ? 0.1 : 1;
    const crouch = this.crouching ? 0.65 : 1;
    const moveFactor = 1 + Math.min(1.6, this.moveAmount * 1.2);
    const wind = 1 + (this.game.wind.length() / 12);
    const scope = this.game.weapons?.scope?.maxZoom || 8;
    const zoomFactor = this.aiming ? Math.sqrt(this.zoom) * 0.65 : 1;
    const amp = 0.00115 * steady * crouch * moveFactor * wind;
    return {
      x: (Math.sin(t * 1.05) * 0.7 + Math.sin(t * 2.37 + 1.4) * 0.3) * amp * zoomFactor,
      y: (Math.cos(t * 1.63 + 0.5) * 0.65 + Math.sin(t * 0.71) * 0.35) * amp * zoomFactor * 0.8
    };
  }

  getSpread() {
    const base = this.aiming ? 0.00055 : 0.006;
    const sway = this.aiming ? (this.holdingBreath ? 0.3 : 1) : 1.7;
    const move = 1 + this.moveAmount * (this.aiming ? 1.8 : 3.5);
    const crouch = this.crouching ? 0.72 : 1;
    const stability = 1 - (this.game.weapons?.def?.stability || 0.5) * 0.55;
    return base * sway * move * crouch * stability;
  }

  update(dt, moveX, moveY, analyzing = false) {
    if (!this.alive) { this.updateCamera(dt); return; }
    const game = this.game;
    const wantHold = game.input.holdingBreath;
    this.holdingBreath = wantHold && this.stamina > 2 && this.aiming;

    if (this.aiming && this.holdingBreath) {
      this.stamina -= dt * 18;
    } else {
      this.stamina = Math.min(100, this.stamina + dt * (this.aiming ? 9 : 14));
    }
    this.stamina = clamp(this.stamina, 0, 100);

    const speedBase = this.crouching ? 2.15 : 4.25;
    const sprint = !this.aiming && !this.crouching && Math.hypot(moveX, moveY) > 0.92;
    const speed = speedBase * (sprint ? 1.42 : 1);
    const mag = Math.min(1, Math.hypot(moveX, moveY));
    if (this.aiming) {
      const aimMove = 0.55;
      this.moveAmount = damp(this.moveAmount, mag * aimMove, 8, dt);
    } else {
      this.moveAmount = damp(this.moveAmount, mag, 9, dt);
    }

    if (mag > 0.01) {
      const fwd = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
      const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
      const dir = fwd.multiplyScalar(moveY).add(right.multiplyScalar(moveX));
      dir.normalize().multiplyScalar(speed * mag);
      this.tryMove(dir.x * dt, dir.z * dt);
      this.walkDist += Math.hypot(dir.x, dir.z) * dt;
      if (this.walkDist > (sprint ? 2.8 : 2.2)) {
        this.walkDist = 0;
        this.audio.noise(0.08, { gain: sprint ? 0.025 : 0.012, freq: 280, type: 'lowpass' });
      }
    }
    this.position.y = terrainHeight(this.position.x, this.position.z);

    // breathe / stamina lock
    if (this.stamina <= 1) this.holdingBreath = false;

    // recoil spring
    this.recoilVel.x -= this.recoilOffset.x * 32 * dt;
    this.recoilVel.y -= this.recoilOffset.y * 32 * dt;
    this.recoilVel.x *= Math.exp(-9 * dt);
    this.recoilVel.y *= Math.exp(-9 * dt);
    this.recoilOffset.x = clamp(this.recoilOffset.x + this.recoilVel.x * dt, -0.18, 0.18);
    this.recoilOffset.y = clamp(this.recoilOffset.y + this.recoilVel.y * dt, -0.18, 0.18);

    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 1.8);

    // health regen
    if (this.health < this.maxHealth && game.time - this.lastDamageTime > 6.5) {
      this.health = Math.min(this.maxHealth, this.health + dt * 5.5);
    }
    this.hurtFlash = Math.max(0, this.hurtFlash - dt * 2);

    // eye height smooth
    const targetEye = this.crouching ? this.crouchEye : this.standingEye;
    this.eyeSmooth = damp(this.eyeSmooth, targetEye, 10, dt);

    // fov
    let targetFov = this.baseFov;
    if (this.aiming) {
      const z = this.zoom;
      targetFov = 2 * Math.atan(Math.tan(this.baseFov * Math.PI / 360) / z) * 180 / Math.PI;
    }
    this.fov = damp(this.fov, targetFov, this.aiming ? 12 : 14, dt);

    this.updateCamera(dt);
    this.checkInteract();
  }

  tryMove(dx, dz) {
    const radius = 0.42;
    let nx = this.position.x + dx;
    let nz = this.position.z + dz;
    const feet = this.position.y;
    const head = feet + 1.7;
    for (const c of this.world.colliders) {
      if (!c.alive) continue;
      const box = c.box;
      if (box.max.y < feet + 0.25 || box.min.y > head) continue;
      if (nx + radius > box.min.x && nx - radius < box.max.x && nz + radius > box.min.z && nz - radius < box.max.z) {
        // push out along smallest axis
        const pX = Math.min(Math.abs(nx + radius - box.min.x), Math.abs(box.max.x - (nx - radius)));
        const pZ = Math.min(Math.abs(nz + radius - box.min.z), Math.abs(box.max.z - (nz - radius)));
        if (pX < pZ) {
          nx = (nx + radius < (box.min.x + box.max.x) / 2) ? box.min.x - radius : box.max.x + radius;
        } else {
          nz = (nz + radius < (box.min.z + box.max.z) / 2) ? box.min.z - radius : box.max.z + radius;
        }
      }
    }
    const r = Math.hypot(nx, nz);
    if (r > 438) {
      nx *= 438 / r; nz *= 438 / r;
    }
    // slope block
    const n = terrainNormal(nx, nz);
    if (n.y < 0.5) return;
    this.position.x = nx;
    this.position.z = nz;
  }

  updateCamera(dt) {
    const sway = this.shotSway;
    const t = this.game.time;
    const bob = this.aiming ? 0 : Math.sin(t * 8) * 0.012 * this.moveAmount;
    const bobX = this.aiming ? 0 : Math.cos(t * 4) * 0.018 * this.moveAmount;
    const shakeX = (Math.random() - 0.5) * this.shake * 0.02;
    const shakeY = (Math.random() - 0.5) * this.shake * 0.02;
    const ex = this.position.x + bobX + shakeX;
    const ey = this.position.y + this.eyeSmooth + bob + shakeY;
    const ez = this.position.z;
    this.camera.position.set(ex, ey, ez);
    const pitch = this.pitch + this.recoilOffset.x + sway.y;
    const yaw = this.yaw + this.recoilOffset.y + sway.x;
    _euler.set(pitch, yaw, 0, 'YXZ');
    this.camera.quaternion.setFromEuler(_euler);
    if (Math.abs(this.camera.fov - this.fov) > 0.001) {
      this.camera.fov = this.fov;
      this.camera.updateProjectionMatrix();
    }
  }

  takeDamage(amount, enemy = null) {
    if (!this.alive) return;
    this.health -= amount;
    this.lastDamageTime = this.game.time;
    this.hurtFlash = Math.min(1.4, this.hurtFlash + amount / 45);
    this.shake = Math.min(1.4, this.shake + amount / 26);
    this.audio.hit(false);
    this.game.hud?.damageFlash?.(amount);
    if (enemy) {
      const dir = enemy.position.clone().sub(this.position).normalize();
      this.game.hud?.damageDirection?.(dir, this.yaw);
    }
    if (this.health <= 0) {
      this.health = 0;
      this.alive = false;
      this.aiming = false;
      this.game.onPlayerDeath(enemy);
    }
  }

  checkInteract() {
    const game = this.game;
    if (!game.missionManager) return;
    const target = game.missionManager.findNearbyInteractable(this.position);
    game.hud?.setInteractPrompt?.(target);
    if (target && game.input.interacting) {
      const done = game.missionManager.progressInteract(target, game.dt);
      if (done) game.input.interacting = false;
      game.hud?.setInteractProgress?.(game.missionManager.interactProgress);
    } else {
      game.missionManager.interactProgress = 0;
      game.hud?.setInteractProgress?.(0);
    }
  }

  heal(amount) {
    this.health = clamp(this.health + amount, 0, this.maxHealth);
  }

  dispose() {}
}
