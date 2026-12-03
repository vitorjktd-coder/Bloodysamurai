import * as THREE from 'three';
import { mergeGeometries } from '../vendor/addons/utils/BufferGeometryUtils.js';
import { terrainHeight, clamp, lerp, smoothstep, segmentSphere, lineAABB, mulberry32, TAU } from './utils.js';

const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _box = new THREE.Box3();
const _head = new THREE.Vector3();

function paint(geo, color) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  g.deleteAttribute('uv');
  g.deleteAttribute('uv1');
  const n = g.attributes.position.count;
  const arr = new Float32Array(n * 3);
  const c = new THREE.Color(color);
  for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return g;
}

function makeBodyGeometry(officer = false, winter = false) {
  const uniform = officer
    ? (winter ? 0x4a4f5a : 0x4e4a35)
    : (winter ? 0xb9beb8 : 0x59603f);
  const gear = winter ? 0x757c78 : officer ? 0x30322c : 0x3f4532;
  const skin = officer ? 0xb08568 : 0x9c765a;
  const parts = [];
  const add = (geo, x, y, z, color, rx = 0, ry = 0, rz = 0) => {
    const g = paint(geo, color);
    g.applyMatrix4(new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
      new THREE.Vector3(1, 1, 1)
    ));
    parts.push(g);
    geo.dispose();
  };
  // torso & hips
  add(new THREE.BoxGeometry(0.62, 0.78, 0.34), 0, 1.22, 0, uniform);
  add(new THREE.BoxGeometry(0.66, 0.24, 0.38), 0, 0.88, 0, gear);
  add(new THREE.BoxGeometry(0.56, 0.18, 0.24), 0, 1.62, 0, skin);
  // head + helmet
  add(new THREE.BoxGeometry(0.28, 0.3, 0.26), 0, 1.77, 0, skin);
  add(new THREE.BoxGeometry(0.34, 0.16, 0.34), 0, 1.9, 0, gear);
  add(new THREE.BoxGeometry(0.42, 0.08, 0.4), 0, 1.99, 0, gear);
  // shoulders / arms holding rifle across chest
  add(new THREE.BoxGeometry(0.2, 0.62, 0.22), -0.4, 1.3, 0.06, uniform, 0.5, 0, -0.18);
  add(new THREE.BoxGeometry(0.2, 0.58, 0.22), 0.4, 1.3, 0.1, uniform, 0.45, 0, 0.15);
  add(new THREE.BoxGeometry(0.16, 0.18, 0.16), -0.3, 1.04, 0.36, skin);
  add(new THREE.BoxGeometry(0.16, 0.18, 0.16), 0.3, 1.1, 0.34, skin);
  // vest
  add(new THREE.BoxGeometry(0.64, 0.5, 0.38), 0, 1.28, 0.02, gear);
  // backpack
  add(new THREE.BoxGeometry(0.44, 0.5, 0.22), 0, 1.25, -0.27, gear);
  // rifle (barrel angled forward)
  add(new THREE.BoxGeometry(0.09, 0.11, 1.5), 0.24, 1.25, 0.5, 0x2c2c28);
  add(new THREE.BoxGeometry(0.08, 0.22, 0.3), 0.24, 1.13, 0.62, 0x3a3a32);
  add(new THREE.BoxGeometry(0.05, 0.05, 0.5), 0.24, 1.31, 1.05, 0x1e1e1c);
  add(new THREE.BoxGeometry(0.1, 0.1, 0.32), 0.24, 1.38, 0.62, 0x111111);
  // officer extras: peaked cap and shoulder boards
  if (officer) {
    add(new THREE.BoxGeometry(0.44, 0.1, 0.42), 0, 2.03, 0.05, 0x2c2b24);
    add(new THREE.BoxGeometry(0.2, 0.04, 0.14), 0.4, 1.63, 0, 0xb08a3e);
    add(new THREE.BoxGeometry(0.2, 0.04, 0.14), -0.4, 1.63, 0, 0xb08a3e);
  }
  return mergeGeometries(parts, false);
}

function makeLegGeometry(winter) {
  return paint(new THREE.BoxGeometry(0.22, 0.86, 0.26), winter ? 0xa9b0aa : 0x4a5036);
}

const STATE = { PATROL: 'patrol', SUSPICIOUS: 'suspicious', COMBAT: 'combat', SEARCH: 'search', DEAD: 'dead' };

export class Enemy {
  constructor(spec, scene, world, manager) {
    this.id = spec.id;
    this.name = spec.name || null;
    this.officer = !!spec.officer;
    this.zone = spec.zone;
    this.spec = spec;
    this.world = world;
    this.manager = manager;
    this.scene = scene;
    this.state = STATE.PATROL;
    this.health = this.officer ? 130 : 100;
    this.maxHealth = this.health;
    this.alive = true;
    this.alert = 0;
    this.suspicion = 0;
    this.detectMeter = 0;
    this.waypoints = (spec.patrol || []).map(([x, z]) => new THREE.Vector3(x, 0, z));
    this.wpIndex = 0;
    this.pauseTimer = Math.random() * 2;
    this.yaw = Math.random() * TAU;
    this.speed = 1.25;
    this.phase = Math.random() * 10;
    this.fireTimer = 1.5 + Math.random() * 2;
    this.reaction = 0;
    this.lastSeen = new THREE.Vector3();
    this.hasSeen = false;
    this.hitFlash = 0;
    this.deathTimer = 0;
    this.fallDir = 1;
    this.bodyPitch = 0;

    const [x, z] = spec.pos;
    const y = terrainHeight(x, z);
    this.group = new THREE.Group();
    this.group.position.set(x, y, z);
    this.group.rotation.y = this.yaw;
    scene.add(this.group);

    const key = (this.officer ? 'o' : 'r') + (world.snowy ? 'w' : '');
    if (!manager.geoCache[key]) manager.geoCache[key] = makeBodyGeometry(this.officer, world.snowy);
    const bodyGeo = manager.geoCache[key];
    if (!manager.legGeo) manager.legGeo = makeLegGeometry(world.snowy);

    if (!manager.bodyMat) manager.bodyMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0.05 });
    this.body = new THREE.Mesh(bodyGeo, manager.bodyMat);
    this.body.castShadow = true;
    this.body.receiveShadow = true;
    this.group.add(this.body);

    this.legL = new THREE.Mesh(manager.legGeo, manager.bodyMat);
    this.legL.position.set(-0.16, 0.44, 0);
    this.legL.castShadow = true;
    this.group.add(this.legL);
    this.legR = new THREE.Mesh(manager.legGeo, manager.bodyMat);
    this.legR.position.set(0.16, 0.44, 0);
    this.legR.castShadow = true;
    this.group.add(this.legR);

    // visual alert marker (small chevron) — only shown by HUD markers
    this.eyeHeight = 1.72;
    this.headHeight = 1.86;
    this.radius = 1.1;
  }

  get position() { return this.group.position; }

  headWorld(out = _head) { return out.copy(this.group.position).add(new THREE.Vector3(0, this.headHeight, 0)); }

  bodyCenter(out = _v1) { return out.copy(this.group.position).add(new THREE.Vector3(0, 1.15, 0)); }

  segmentHit(p0, p1) {
    if (!this.alive) return null;
    const head = this.headWorld(new THREE.Vector3());
    const th = segmentSphere(p0, p1, head, 0.23);
    const box = _box.set(
      new THREE.Vector3(this.group.position.x - 0.4, this.group.position.y + 0.55, this.group.position.z - 0.4),
      new THREE.Vector3(this.group.position.x + 0.4, this.group.position.y + 1.7, this.group.position.z + 0.4)
    );
    const dir = _v1.copy(p1).sub(p0);
    const len = dir.length();
    let tb = -1;
    if (len > 0.0001) {
      dir.divideScalar(len);
      tb = lineAABB(p0, dir, len, box);
    }
    let best = null;
    if (th >= 0) best = { enemy: this, head: true, t: th, dist: th * len, point: p0.clone().lerp(p1, th) };
    if (tb >= 0) {
      const dist = tb * len;
      const point = p0.clone().addScaledVector(dir, tb);
      if (!best || dist < best.dist) best = { enemy: this, head: false, t: tb, dist, point };
      else if (best.head) {
        // head sphere may be inside box; prefer head
      }
    }
    return best;
  }

  damage(amount, { head = false, point = null, byPlayer = true } = {}) {
    if (!this.alive) return null;
    this.health -= amount;
    this.hitFlash = 0.18;
    this.alert = 1;
    this.detectMeter = 1;
    if (this.state === STATE.PATROL || this.state === STATE.SUSPICIOUS) this.enterCombat(true);
    if (this.health <= 0) {
      this.die(head, point);
      return { killed: true, head };
    }
    return { killed: false, head };
  }

  die(head, point) {
    this.alive = false;
    this.state = STATE.DEAD;
    this.deathTimer = 0;
    this.fallDir = Math.random() > 0.5 ? 1 : -1;
    this.body.material = this.body.material;
    this.manager.onKill?.(this, { head, point });
  }

  enterCombat(immediate = false) {
    if (!this.alive) return;
    if (this.state !== STATE.COMBAT) {
      this.state = STATE.COMBAT;
      this.reaction = immediate ? 0.5 : 1.1 + Math.random() * 1.2;
      this.fireTimer = 0.8 + Math.random() * 1.4;
      this.manager.reportContact(this);
    }
    this.alert = 1;
  }

  alertTo(pos, level = 0.7) {
    if (!this.alive || this.state === STATE.COMBAT || this.state === STATE.DEAD) return;
    this.detectMeter = Math.max(this.detectMeter, level);
    this.lastSeen.copy(pos);
    if (level >= 0.7) {
      this.state = STATE.SEARCH;
      this.pauseTimer = 0;
      this.searchTimer = 6 + Math.random() * 5;
    }
  }

  moveToward(target, dt, speed) {
    const dx = target.x - this.group.position.x;
    const dz = target.z - this.group.position.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.5) return true;
    const step = Math.min(d, speed * dt);
    const nx = dx / d, nz = dz / d;
    const px = this.group.position.x + nx * step;
    const pz = this.group.position.z + nz * step;
    // simple obstacle avoidance: if inside a collider, sidestep
    let blocked = false;
    for (const c of this.world.colliders) {
      if (!c.alive) continue;
      if (px > c.box.min.x - 0.4 && px < c.box.max.x + 0.4 && pz > c.box.min.z - 0.4 && pz < c.box.max.z + 0.4 && this.world.y(px, pz) < c.box.max.y) {
        blocked = true; break;
      }
    }
    if (!blocked) {
      this.group.position.x = px;
      this.group.position.z = pz;
    } else {
      const sx = this.group.position.x + nz * step;
      const sz = this.group.position.z - nx * step;
      if (!this.world.raycastStatic(new THREE.Vector3(sx, this.world.y(sx, sz) + 1, sz), new THREE.Vector3(0, 1, 0), 3).hit) {
        this.group.position.x = sx;
        this.group.position.z = sz;
      }
    }
    this.targetYaw = Math.atan2(nx, nz);
    this.group.position.y = terrainHeight(this.group.position.x, this.group.position.z);
    return false;
  }

  update(dt, player, game) {
    if (!this.alive) {
      this.deathTimer += dt;
      const t = Math.min(1, this.deathTimer / 0.65);
      this.group.rotation.x = this.fallDir * t * Math.PI * 0.47;
      this.group.position.y = terrainHeight(this.group.position.x, this.group.position.z) - t * 0.35;
      this.group.rotation.z = this.fallDir * t * 0.1;
      return;
    }
    if (game.cine && game.cine.active) {
      // freeze AI while the ballistic camera is running
      this.group.position.y = terrainHeight(this.group.position.x, this.group.position.z);
      this.legL.rotation.x *= 0.9;
      this.legR.rotation.x *= 0.9;
      return;
    }
    this.phase += dt * (this.state === STATE.COMBAT ? 6 : 3.2);
    if (this.hitFlash > 0) {
      this.hitFlash -= dt;
      this.body.rotation.z = Math.sin(this.hitFlash * 70) * 0.06;
    } else this.body.rotation.z *= 0.9;

    const playerEye = player.eyePosition;
    const myEye = _v2.copy(this.group.position).add(new THREE.Vector3(0, this.eyeHeight, 0));
    const toPlayer = _v3.copy(playerEye).sub(myEye);
    const dist = toPlayer.length();
    const toPlayerNorm = toPlayer.clone().normalize();

    let canSee = false;
    if (dist < 320) {
      const fwd = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
      const flat = new THREE.Vector3(player.position.x - this.group.position.x, 0, player.position.z - this.group.position.z).normalize();
      const dot = fwd.dot(flat);
      const inFov = this.state === STATE.COMBAT || this.state === STATE.SEARCH || dot > 0.18;
      if (inFov && this.world.hasLineOfSight(myEye, playerEye)) canSee = true;
    }

    const nightPenalty = game.missionDef?.lighting === 'night' ? 0.55 : game.missionDef?.lighting === 'dusk' ? 0.75 : 1;
    const fogPenalty = game.missionDef?.weather === 'fog' ? 0.5 : 1;
    const baseRange = 250 * nightPenalty * fogPenalty;
    let detectRate = 0;
    if (canSee) {
      const distFactor = 1 - smoothstep(baseRange * 0.4, baseRange, dist);
      const stance = player.crouching ? 0.45 : player.aiming ? 0.7 : 1;
      const move = player.moveAmount > 0.3 ? 1.35 : 1;
      detectRate = (0.34 + 0.9 * distFactor) * stance * move * (this.state === STATE.COMBAT ? 2.2 : 1);
      this.lastSeen.copy(player.position);
      this.hasSeen = true;
      if (this.state === STATE.PATROL) this.state = STATE.SUSPICIOUS;
      this.detectMeter += detectRate * dt;
      if (this.detectMeter > 0.35) {
        this.state = STATE.SUSPICIOUS;
      }
      if (this.detectMeter >= 1) {
        this.enterCombat();
      }
    } else {
      this.detectMeter = Math.max(0, this.detectMeter - dt * 0.18);
      this.alert = Math.max(0, this.alert - dt * 0.08);
    }

    // state logic
    if (this.state === STATE.PATROL) {
      this.speed = 1.25;
      if (this.waypoints.length) {
        if (this.pauseTimer > 0) {
          this.pauseTimer -= dt;
          this.yaw = smoothAngle(this.yaw, this.targetYaw ?? this.yaw, dt * 0.8);
        } else {
          const wp = this.waypoints[this.wpIndex];
          const arrived = this.moveToward(wp, dt, this.speed);
          if (arrived) {
            this.wpIndex = (this.wpIndex + 1) % this.waypoints.length;
            this.pauseTimer = 1.0 + Math.random() * 2.8;
            this.targetYaw = Math.random() * TAU;
          }
        }
      } else if (this.spec.look) {
        this.targetYaw = (this.spec.look * Math.PI / 180) + Math.sin(this.phase * 0.15) * 0.9;
        this.yaw = smoothAngle(this.yaw, this.targetYaw, dt * 0.5);
      }
    } else if (this.state === STATE.SUSPICIOUS) {
      this.speed = 1.5;
      this.targetYaw = Math.atan2(player.position.x - this.group.position.x, player.position.z - this.group.position.z);
      this.yaw = smoothAngle(this.yaw, this.targetYaw, dt * 2.2);
      if (!canSee) {
        this.suspicion -= dt;
        if (this.suspicion < -2.5 && this.detectMeter < 0.25) this.state = STATE.PATROL;
      } else this.suspicion = 1;
    } else if (this.state === STATE.SEARCH) {
      this.speed = 2.1;
      this.searchTimer -= dt;
      if (canSee && dist < baseRange) this.enterCombat();
      else {
        this.moveToward(this.lastSeen, dt, this.speed);
        this.yaw = smoothAngle(this.yaw, this.targetYaw ?? this.yaw, dt * 2);
        if (this.searchTimer <= 0) { this.state = STATE.PATROL; this.detectMeter = 0; }
      }
    } else if (this.state === STATE.COMBAT) {
      this.speed = 2.6;
      const flat = new THREE.Vector3(player.position.x - this.group.position.x, 0, player.position.z - this.group.position.z);
      const flatDist = flat.length();
      flat.normalize();
      this.targetYaw = Math.atan2(flat.x, flat.z);
      this.yaw = smoothAngle(this.yaw, this.targetYaw, dt * 4.5);
      // close distance if far, back off if too close
      if (flatDist > 110) {
        this.moveToward(player.position, dt, 3.1);
      } else if (flatDist < 28) {
        this.moveToward(new THREE.Vector3(this.group.position.x - flat.x * 12, 0, this.group.position.z - flat.z * 12), dt, 2.5);
      } else {
        // strafe for cover
        const dir = Math.sin(this.phase * 0.35) > 0 ? 1 : -1;
        this.moveToward(new THREE.Vector3(this.group.position.x + flat.z * dir * 7, 0, this.group.position.z - flat.x * dir * 7), dt, 1.6);
      }
      if (!canSee && dist > 45) {
        this.searchTimer = (this.searchTimer || 5) - dt;
        if (this.searchTimer < 0) {
          this.state = STATE.SEARCH;
          this.searchTimer = 6;
        }
      } else this.searchTimer = 5;

      // shooting
      if (canSee) {
        this.reaction -= dt;
        this.fireTimer -= dt;
        if (this.reaction <= 0 && this.fireTimer <= 0) {
          this.fireTimer = 1.5 + Math.random() * 2.2 + dist / 340;
          this.shootAt(player, game, dist);
        }
      }
    }

    // body animation
    this.group.rotation.y = this.yaw;
    const moving = this.state !== STATE.DEAD && (this.state !== STATE.SUSPICIOUS || Math.random() > 0);
    const stride = this.state === STATE.PATROL ? (this.pauseTimer > 0 ? 0 : 1) : (this.state === STATE.SUSPICIOUS ? 0 : 1);
    const sw = Math.sin(this.phase) * 0.65 * stride;
    this.legL.rotation.x = sw;
    this.legR.rotation.x = -sw;
    this.group.position.y = terrainHeight(this.group.position.x, this.group.position.z);
    this.detectMeter = clamp(this.detectMeter, 0, 1);
    this.alert = clamp(this.alert, 0, 1);
  }

  shootAt(player, game, dist) {
    const origin = this.group.position.clone().add(new THREE.Vector3(0, 1.35, 0));
    const fwd = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    origin.addScaledVector(fwd, 0.7);
    const target = player.eyePosition.clone();
    // inaccuracy
    const spread = clamp(1.2 + dist * 0.024, 1.2, 9);
    target.x += (Math.random() - 0.5) * spread;
    target.y += (Math.random() - 0.5) * spread * 0.6;
    target.z += (Math.random() - 0.5) * spread;
    const dir = target.clone().sub(origin).normalize();
    const worldHit = game.world.raycastStatic(origin, dir, dist + 5);
    const end = origin.clone().addScaledVector(dir, Math.min(dist, worldHit.hit ? worldHit.dist : dist));
    game.effects.muzzleFlash(origin, 0xffc36a, 0.35);
    game.effects.tracer(origin, end, 0xffd39a, 0.06);
    game.audio.enemyShot(dist, false);
    const hitChance = clamp(0.62 - dist / 460 - (player.crouching ? 0.14 : 0) - (player.moveAmount > 0.4 ? 0.12 : 0), 0.08, 0.72);
    if (Math.random() < hitChance) {
      const dmg = 7 + Math.random() * 10;
      player.takeDamage(dmg, this);
      game.effects.impactBlood(player.eyePosition.clone(), 0.35);
    } else {
      game.audio.whiz();
    }
    game.hud?.enemyTracer?.(origin, end);
  }

  dispose() {
    this.scene.remove(this.group);
  }
}

function smoothAngle(a, b, t) {
  let d = ((b - a + Math.PI) % TAU) - Math.PI;
  if (d < -Math.PI) d += TAU;
  return a + d * Math.min(1, t);
}

export class EnemyManager {
  constructor(scene, world, audio, game) {
    this.scene = scene;
    this.world = world;
    this.audio = audio;
    this.game = game;
    this.enemies = [];
    this.geoCache = {};
    this.bodyMat = null;
    this.legGeo = null;
    this.maxDetection = 0;
    this.combatCount = 0;
    this.alarmCooldown = 0;
    this.onKill = null;
    this.lastContact = 0;
  }

  spawn(roster) {
    for (const spec of roster) {
      this.enemies.push(new Enemy(spec, this.scene, this.world, this));
    }
  }

  reportContact(enemy) {
    this.lastContact = 0;
    if (this.alarmCooldown <= 0) {
      this.audio.alarm();
      this.alarmCooldown = 9;
      this.game.hud?.alertPulse?.();
    }
  }

  alertArea(pos, radius, level = 0.8) {
    for (const e of this.enemies) {
      if (!e.alive) continue;
      if (e.position.distanceTo(pos) < radius) e.alertTo(pos, level);
    }
  }

  onPlayerShot(pos, suppressed) {
    const radius = suppressed ? 70 : 300;
    for (const e of this.enemies) {
      if (!e.alive) continue;
      const d = e.position.distanceTo(pos);
      if (d < radius) {
        const level = d < radius * 0.5 ? 1 : 0.55;
        e.alertTo(pos, level);
        if (level >= 1 && e.state !== STATE.COMBAT) {
          // close-range shots give away position
          e.detectMeter = 0.95;
        }
      }
    }
  }

  raycastEnemies(p0, p1) {
    let best = null;
    for (const e of this.enemies) {
      if (!e.alive) continue;
      const hit = e.segmentHit(p0, p1);
      if (hit && (!best || hit.dist < best.dist)) best = hit;
    }
    return best;
  }

  get(id) { return this.enemies.find(e => e.id === id); }

  update(dt, player, game) {
    this.alarmCooldown = Math.max(0, this.alarmCooldown - dt);
    this.maxDetection = 0;
    this.combatCount = 0;
    for (const e of this.enemies) {
      e.update(dt, player, game);
      if (e.alive) {
        this.maxDetection = Math.max(this.maxDetection, e.detectMeter);
        if (e.state === STATE.COMBAT) this.combatCount++;
      }
    }
  }

  aliveCount() { return this.enemies.reduce((n, e) => n + (e.alive ? 1 : 0), 0); }
  killedCount() { return this.enemies.reduce((n, e) => n + (e.alive ? 0 : 1), 0); }
  officerKilled(id) { const e = this.get(id); return e ? !e.alive : false; }
  getEnemy(id) { return this.get(id); }
}

export { STATE };
