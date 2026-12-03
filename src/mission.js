import * as THREE from 'three';
import { clamp, formatDistance, fmtTime } from './utils.js';

export class MissionManager {
  constructor(game, mission) {
    this.game = game;
    this.mission = mission;
    this.state = 'active';
    this.startTime = game.time;
    this.objectives = mission.objectives.map(o => ({ ...o, done: false }));
    this.exfil = new THREE.Vector3(mission.exfil[0], game.world.y(mission.exfil[0], mission.exfil[1]), mission.exfil[1]);
    this.exfilUnlocked = false;
    this.spotted = false;
    this.headshots = 0;
    this.kills = 0;
    this.longest = 0;
    this.interactProgress = 0;
    this.interactTarget = null;
    this.completeTimer = 0;
    this.failed = false;
    this.wasInExfil = false;
    this.beaconVisible = false;
    game.world.createBeacon(this.exfil);
    game.world.setBeaconVisible(false);
    this.refreshObjectiveLabels();
  }

  get timeElapsed() { return this.game.time - this.startTime; }

  countKills() {
    return this.game.killedEnemies.size;
  }

  isEnemyDead(id) {
    if (this.game.killedEnemies.has(id)) return true;
    const e = this.game.enemies.get(id);
    return e ? !e.alive : false;
  }

  objDone(objective) {
    if (objective.type === 'kill') {
      if (objective.enemies) return objective.enemies.every(id => this.isEnemyDead(id));
      return this.isEnemyDead(objective.enemy);
    }
    if (objective.type === 'killcount') return this.countKills() >= objective.count;
    if (objective.type === 'destroy') {
      return objective.objects.every(id => {
        const d = this.game.world.destructibles.get(id);
        return d ? !d.alive : true;
      });
    }
    if (objective.type === 'interact') return !!objective.done;
    if (objective.type === 'reach') return !!objective.done;
    return false;
  }

  refreshObjectiveLabels() {
    for (const o of this.objectives) {
      const wasDone = o.done;
      o.done = this.objDone(o);
      if (o.type === 'killcount') o.progress = `${Math.min(this.countKills(), o.count)}/${o.count}`;
      if (o.type === 'destroy') {
        const total = o.objects.length;
        const dead = o.objects.filter(id => {
          const d = this.game.world.destructibles.get(id);
          return d ? !d.alive : true;
        }).length;
        o.progress = `${dead}/${total}`;
      }
      if (!wasDone && o.done) this.game.hud?.objectiveComplete?.(o.label);
    }
    const nonExfil = this.objectives.filter(o => o.type !== 'reach');
    const allDone = nonExfil.every(o => o.done);
    if (allDone && !this.exfilUnlocked) {
      this.exfilUnlocked = true;
      this.game.world.setBeaconVisible(true);
      this.game.hud?.notify?.('EXTRACTION READY', 'Reach the green beacon', 'exfil');
      this.game.audio.ping();
    }
  }

  findNearbyInteractable(playerPos) {
    if (this.state !== 'active') return null;
    for (const o of this.objectives) {
      if (o.type !== 'interact' || o.done) continue;
      const d = this.game.world.destructibles.get(o.object);
      if (!d) continue;
      const dist = playerPos.distanceTo(d.pos);
      if (dist < 3.4) return { ...d, dist };
    }
    return null;
  }

  progressInteract(target, dt) {
    if (this.state !== 'active') return false;
    const obj = this.objectives.find(o => o.type === 'interact' && o.object === target.id && !o.done);
    if (!obj) return false;
    this.interactProgress += dt;
    if (this.interactProgress >= obj.duration) {
      obj.done = true;
      this.interactProgress = 0;
      this.game.audio.ping();
      this.game.hud?.objectiveComplete?.(obj.label);
      this.game.audio.noise(0.2, { gain: 0.12, freq: 1200 });
      this.game.hud?.notify?.('TAP PLANTED', 'Relay compromised', 'objective');
      this.refreshObjectiveLabels();
      return true;
    }
    return false;
  }

  update(dt) {
    if (this.state !== 'active') return;
    this.refreshObjectiveLabels();
    if (this.game.enemies.combatCount > 0) {
      if (!this.spotted) this.game.hud?.notify?.('COMPROMISED', 'You have been spotted', 'danger');
      this.spotted = true;
    }
    const playerPos = this.game.player.position;
    const dExfil = Math.hypot(playerPos.x - this.exfil.x, playerPos.z - this.exfil.z);
    if (this.exfilUnlocked && dExfil < 11) {
      const ro = this.objectives.find(o => o.type === 'reach');
      if (ro && !ro.done) {
        ro.done = true;
        this.game.hud?.objectiveComplete?.(ro.label);
      }
    }
    if (this.objectives.every(o => o.done)) this.complete();
  }

  complete() {
    if (this.state !== 'active') return;
    this.state = 'debrief';
    const time = this.timeElapsed;
    const allKills = this.game.killedEnemies.size;
    let stars = 1;
    if (!this.spotted) stars++;
    if (this.headshots >= 2) stars++;
    stars += this.mission.starsBase ? 0 : 0;
    stars = clamp(stars, 1, 3);
    const timeBonus = time < 240 ? 1.15 : time < 420 ? 1 : 0.9;
    const cash = Math.round(this.mission.cash * (1 + (stars - 1) * 0.3) * timeBonus);
    const xp = Math.round(this.mission.xp * (1 + (stars - 1) * 0.25));
    const summary = {
      mission: this.mission,
      stars, cash, xp,
      kills: allKills,
      headshots: this.headshots,
      longest: this.longest,
      time,
      spotted: this.spotted,
      complete: true,
      shots: this.game.stats.shots,
      hits: this.game.stats.hits,
      accuracy: this.game.stats.shots ? Math.round(this.game.stats.hits / this.game.stats.shots * 100) : 0
    };
    this.game.completeMission(summary);
  }

  getMarkers() {
    if (this.state !== 'active') return [];
    const markers = [];
    for (const o of this.objectives) {
      if (o.done) continue;
      if (o.type === 'kill') {
        const ids = o.enemies || [o.enemy];
        ids.forEach((id, i) => {
          const e = this.game.enemies.get(id);
          if (e && e.alive) markers.push({ pos: e.position.clone().add(new THREE.Vector3(0, 2.2, 0)), label: o.label, sub: e.name || 'TARGET', kind: 'target', priority: 2 });
        });
      } else if (o.type === 'destroy') {
        for (const id of o.objects) {
          const d = this.game.world.destructibles.get(id);
          if (d && d.alive) markers.push({ pos: d.pos.clone().add(new THREE.Vector3(0, 3, 0)), label: d.label, sub: 'DESTROY', kind: 'objective', priority: 1 });
        }
      } else if (o.type === 'interact') {
        const d = this.game.world.destructibles.get(o.object);
        if (d) markers.push({ pos: d.pos.clone().add(new THREE.Vector3(0, 2.5, 0)), label: o.label, sub: 'PLANT TAP', kind: 'objective', priority: 1 });
      } else if (o.type === 'reach' && this.exfilUnlocked) {
        markers.push({ pos: this.exfil.clone().add(new THREE.Vector3(0, 4, 0)), label: 'EXTRACTION', sub: formatDistance(this.game.player.position.distanceTo(this.exfil)), kind: 'exfil', priority: 3 });
      }
    }
    return markers;
  }
}
