import * as THREE from 'three';

export class Effects {
  constructor(scene, audio) {
    this.scene = scene;
    this.audio = audio;
    this.max = 1400;
    this.cursor = 0;
    this.tracers = [];
    this.flashes = [];
    this.lights = [];

    this.positions = new Float32Array(this.max * 3);
    this.colors = new Float32Array(this.max * 3);
    this.sizes = new Float32Array(this.max);
    this.alphas = new Float32Array(this.max);
    this.vel = new Float32Array(this.max * 3);
    this.life = new Float32Array(this.max);
    this.maxLife = new Float32Array(this.max);
    this.gravity = new Float32Array(this.max);
    this.drag = new Float32Array(this.max);
    this.baseSize = new Float32Array(this.max);
    for (let i = 0; i < this.max; i++) this.positions[i * 3 + 1] = -9999;

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    geo.setAttribute('aColor', new THREE.BufferAttribute(this.colors, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(this.sizes, 1));
    geo.setAttribute('aAlpha', new THREE.BufferAttribute(this.alphas, 1));
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1000);
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {},
      vertexShader: `
        attribute vec3 aColor; attribute float aSize; attribute float aAlpha;
        varying vec3 vColor; varying float vAlpha;
        void main() {
          vColor = aColor; vAlpha = aAlpha;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = aSize * (260.0 / max(1.0, -mv.z));
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        varying vec3 vColor; varying float vAlpha;
        void main() {
          vec2 p = gl_PointCoord - 0.5;
          float d = length(p);
          if (d > 0.5) discard;
          float a = smoothstep(0.5, 0.12, d) * vAlpha;
          gl_FragColor = vec4(vColor, a);
        }
      `
    });
    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
    scene.add(this.points);
    this.geo = geo;

    this.flashTex = (() => {
      const c = document.createElement('canvas');
      c.width = c.height = 64;
      const ctx = c.getContext('2d');
      const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
      g.addColorStop(0, 'rgba(255,255,220,1)');
      g.addColorStop(0.25, 'rgba(255,205,100,0.95)');
      g.addColorStop(0.6, 'rgba(255,130,30,0.35)');
      g.addColorStop(1, 'rgba(255,80,0,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 64);
      const t = new THREE.CanvasTexture(c);
      return t;
    })();
  }

  spawn(pos, { count = 10, color = 0xffaa55, speed = 3, spread = 0.6, gravity = 9, life = 0.8, size = 0.18, dir = null, drag = 1.5 } = {}) {
    const c = new THREE.Color(color);
    for (let n = 0; n < count; n++) {
      const i = this.cursor;
      this.cursor = (this.cursor + 1) % this.max;
      this.positions[i * 3] = pos.x + (Math.random() - 0.5) * spread;
      this.positions[i * 3 + 1] = pos.y + (Math.random() - 0.5) * spread;
      this.positions[i * 3 + 2] = pos.z + (Math.random() - 0.5) * spread;
      const sp = speed * (0.35 + Math.random() * 0.9);
      let vx = (Math.random() - 0.5) * 2, vy = Math.random(), vz = (Math.random() - 0.5) * 2;
      if (dir) { vx = dir.x + (Math.random() - 0.5) * 0.7; vy = dir.y + Math.random() * 0.7; vz = dir.z + (Math.random() - 0.5) * 0.7; }
      const l = Math.hypot(vx, vy, vz) || 1;
      this.vel[i * 3] = vx / l * sp;
      this.vel[i * 3 + 1] = vy / l * sp;
      this.vel[i * 3 + 2] = vz / l * sp;
      const v = 0.7 + Math.random() * 0.6;
      this.colors[i * 3] = c.r * v; this.colors[i * 3 + 1] = c.g * v; this.colors[i * 3 + 2] = c.b * v;
      this.baseSize[i] = size * (0.5 + Math.random() * 1.0);
      this.sizes[i] = this.baseSize[i];
      this.alphas[i] = 0.9;
      this.life[i] = life * (0.6 + Math.random() * 0.7);
      this.maxLife[i] = this.life[i];
      this.gravity[i] = gravity;
      this.drag[i] = drag;
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.aColor.needsUpdate = true;
    this.geo.attributes.aSize.needsUpdate = true;
    this.geo.attributes.aAlpha.needsUpdate = true;
  }

  muzzleFlash(pos, color = 0xffc36a, scale = 0.6) {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: this.flashTex, color, transparent: true, depthWrite: false,
      blending: THREE.AdditiveBlending, opacity: 0.95
    }));
    sprite.position.copy(pos);
    sprite.scale.setScalar(scale * (4 + Math.random() * 2));
    this.scene.add(sprite);
    this.flashes.push({ sprite, life: 0.06 });
    if (this.lights.length < 2) {
      const light = new THREE.PointLight(color, 12, 14, 2);
      light.position.copy(pos);
      this.scene.add(light);
      this.lights.push({ light, life: 0.07 });
    }
  }

  tracer(a, b, color = 0xffd7a0, width = 0.05) {
    const geo = new THREE.BufferGeometry().setFromPoints([a, b]);
    const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false });
    const line = new THREE.Line(geo, mat);
    line.frustumCulled = false;
    this.scene.add(line);
    this.tracers.push({ line, life: 0.05, max: 0.05 });
  }

  impactDust(point, normal, amount = 1) {
    const dir = normal ? normal.clone().multiplyScalar(0.7) : new THREE.Vector3(0, 1, 0);
    this.spawn(point, { count: Math.round(12 * amount), color: 0x9a8b6d, speed: 2.6, spread: 0.15, gravity: 6, life: 0.9, size: 0.24, dir, drag: 2.2 });
    this.spawn(point, { count: Math.round(5 * amount), color: 0x655a46, speed: 1.4, spread: 0.1, gravity: 3, life: 0.6, size: 0.15, dir });
  }

  impactMetal(point, normal) {
    this.spawn(point, { count: 18, color: 0xffd28a, speed: 7, spread: 0.1, gravity: 11, life: 0.45, size: 0.07, dir: normal, drag: 0.5 });
    this.spawn(point, { count: 6, color: 0xdddddd, speed: 2, spread: 0.15, gravity: 4, life: 0.8, size: 0.14 });
  }

  impactBlood(point, amount = 1) {
    this.spawn(point, { count: Math.round(16 * amount), color: 0x8e1616, speed: 3.8, spread: 0.14, gravity: 12, life: 0.65, size: 0.15, drag: 0.8 });
    this.spawn(point, { count: Math.round(6 * amount), color: 0x4d0b0b, speed: 1.8, spread: 0.2, gravity: 9, life: 0.5, size: 0.1 });
  }

  explosion(pos, scale = 1) {
    this.spawn(pos, { count: Math.round(46 * scale), color: 0xff9a3c, speed: 11 * scale, spread: 0.6, gravity: 7, life: 1.1, size: 0.55, drag: 2.4 });
    this.spawn(pos, { count: Math.round(28 * scale), color: 0xffe3a0, speed: 16, spread: 0.4, gravity: 8, life: 0.55, size: 0.24, drag: 1.2 });
    this.spawn(pos, { count: Math.round(40 * scale), color: 0x3b3833, speed: 4.5, spread: 1.0, gravity: -1.2, life: 2.6, size: 0.9, drag: 1.5 });
    this.spawn(pos, { count: 18, color: 0x9e9588, speed: 7, spread: 0.5, gravity: 4, life: 1.8, size: 0.4 });
    // shockwave ring
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(1, 1.5, 32),
      new THREE.MeshBasicMaterial({ color: 0xffc078, transparent: true, opacity: 0.7, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.copy(pos);
    ring.position.y += 0.2;
    this.scene.add(ring);
    this.tracers.push({ ring, life: 0.5, max: 0.5, ring: true });
    const light = new THREE.PointLight(0xff8a30, 200, 70, 2);
    light.position.copy(pos).add(new THREE.Vector3(0, 2, 0));
    this.scene.add(light);
    this.lights.push({ light, life: 0.4, max: 0.4, intensity: 200 });
  }

  update(dt) {
    const pos = this.positions, size = this.sizes, alpha = this.alphas;
    for (let i = 0; i < this.max; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      if (this.life[i] <= 0) {
        alpha[i] = 0; pos[i * 3 + 1] = -9999;
        continue;
      }
      const drag = Math.max(0, 1 - this.drag[i] * dt);
      this.vel[i * 3] *= drag;
      this.vel[i * 3 + 1] = this.vel[i * 3 + 1] * drag - this.gravity[i] * dt;
      this.vel[i * 3 + 2] *= drag;
      pos[i * 3] += this.vel[i * 3] * dt;
      pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt;
      pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      const t = this.life[i] / this.maxLife[i];
      alpha[i] = Math.min(1, t * 1.6) * 0.9;
      size[i] = this.baseSize[i] * (1 + (1 - t) * 1.4);
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.aAlpha.needsUpdate = true;
    this.geo.attributes.aSize.needsUpdate = true;

    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const t = this.tracers[i];
      t.life -= dt;
      const k = Math.max(0, t.life / t.max);
      if (t.ring) {
        t.ring.scale.setScalar(1 + (1 - k) * 16);
        t.ring.material.opacity = k * 0.6;
        if (t.life <= 0) { this.scene.remove(t.ring); t.ring.geometry.dispose(); t.ring.material.dispose(); this.tracers.splice(i, 1); }
      } else {
        t.line.material.opacity = k * 0.85;
        if (t.life <= 0) { this.scene.remove(t.line); t.line.geometry.dispose(); t.line.material.dispose(); this.tracers.splice(i, 1); }
      }
    }
    for (let i = this.flashes.length - 1; i >= 0; i--) {
      const f = this.flashes[i];
      f.life -= dt;
      f.sprite.material.opacity = Math.max(0, f.life / 0.06) * 0.95;
      if (f.life <= 0) { this.scene.remove(f.sprite); f.sprite.material.dispose(); this.flashes.splice(i, 1); }
    }
    for (let i = this.lights.length - 1; i >= 0; i--) {
      const l = this.lights[i];
      l.life -= dt;
      if (l.max) l.light.intensity = Math.max(0, l.life / l.max) * l.intensity;
      else l.light.intensity = Math.max(0, l.life / 0.07) * 12;
      if (l.life <= 0) { this.scene.remove(l.light); this.lights.splice(i, 1); }
    }
  }

  clear() {
    for (let i = 0; i < this.max; i++) { this.life[i] = 0; this.positions[i * 3 + 1] = -9999; }
    this.tracers.forEach(t => { this.scene.remove(t.line || t.ring); });
    this.tracers = [];
    this.flashes.forEach(f => { this.scene.remove(f.sprite); });
    this.flashes = [];
    this.lights.forEach(l => { this.scene.remove(l.light); });
    this.lights = [];
  }
}
