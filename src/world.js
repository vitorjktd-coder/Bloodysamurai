import * as THREE from 'three';
import { mergeGeometries } from '../vendor/addons/utils/BufferGeometryUtils.js';
import {
  terrainHeight, terrainNormal, clamp, lerp, smoothstep, mulberry32,
  noise2, fbm, makeCanvasTexture, lineAABB
} from './utils.js';

const LIGHT_PRESETS = {
  day: {
    skyTop: 0x386c9c, skyBottom: 0xc2c9c2, sunColor: 0xfff1d2, sunIntensity: 2.45,
    sunDir: [-0.62, 0.78, 0.16], hemiSky: 0x9db6c4, hemiGround: 0x4a4d36, hemi: 0.62,
    fog: 0xaab3aa, fogDensity: 0.00082, exposure: 0.94, stars: 0
  },
  dusk: {
    skyTop: 0x242d47, skyBottom: 0xb47b5c, sunColor: 0xff9a5c, sunIntensity: 1.45,
    sunDir: [-0.55, 0.24, -0.4], hemiSky: 0x7886a0, hemiGround: 0x3e4136, hemi: 0.52,
    fog: 0x6d7077, fogDensity: 0.0038, exposure: 0.8, stars: 0.1
  },
  night: {
    skyTop: 0x030714, skyBottom: 0x1a2941, sunColor: 0xc9dcff, sunIntensity: 0.5,
    sunDir: [0.3, 0.6, -0.45], hemiSky: 0x4c6285, hemiGround: 0x1c2320, hemi: 0.3,
    fog: 0x101a28, fogDensity: 0.0042, exposure: 0.72, stars: 1
  },
  dawn: {
    skyTop: 0x526477, skyBottom: 0xd6b18c, sunColor: 0xffd7a8, sunIntensity: 1.85,
    sunDir: [0.72, 0.2, 0.38], hemiSky: 0x9aa6ad, hemiGround: 0x555a49, hemi: 0.62,
    fog: 0x9ba29e, fogDensity: 0.0065, exposure: 0.88, stars: 0
  }
};

class Batcher {
  constructor() {
    this.lists = {};
  }
  add(batch, geo, matrix, color) {
    let g = geo.index ? geo.toNonIndexed() : geo.clone();
    g.applyMatrix4(matrix);
    g.deleteAttribute('uv');
    g.deleteAttribute('uv1');
    const count = g.attributes.position.count;
    const arr = new Float32Array(count * 3);
    const c = new THREE.Color(color);
    for (let i = 0; i < count; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    if (!this.lists[batch]) this.lists[batch] = [];
    this.lists[batch].push(g);
  }
  build(scene, materials, castShadow = true) {
    const meshes = [];
    for (const [key, list] of Object.entries(this.lists)) {
      if (!list.length) continue;
      const merged = mergeGeometries(list, false);
      if (!merged) continue;
      const mesh = new THREE.Mesh(merged, materials[key] || materials.static);
      mesh.castShadow = castShadow && key !== 'glow';
      mesh.receiveShadow = key !== 'glow';
      mesh.matrixAutoUpdate = false;
      mesh.updateMatrix();
      mesh.name = 'batch_' + key;
      scene.add(mesh);
      meshes.push(mesh);
      list.forEach(g => g.dispose());
    }
    this.lists = {};
    return meshes;
  }
}

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _v = new THREE.Vector3();
const _s = new THREE.Vector3(1, 1, 1);

function matrixAt(x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  _e.set(rx, ry, rz);
  _q.setFromEuler(_e);
  return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), _q.clone(), new THREE.Vector3(sx, sy, sz));
}

export class World {
  constructor(scene, mission, quality, audio) {
    this.scene = scene;
    this.mission = mission;
    this.quality = quality;
    this.audio = audio;
    this.colliders = [];
    this.destructibles = new Map();
    this.batches = new Batcher();
    this.time = 0;
    this.glowMat = null;
    this.weather = mission.weather;
    this.lighting = mission.lighting;
    this.lightPreset = LIGHT_PRESETS[mission.lighting] || LIGHT_PRESETS.day;
    this.beacon = null;
    this.particles = null;
    this.snowTex = null;
    this.aaRotors = [];
    this.radarDish = null;
    this.fires = [];
    this.night = mission.lighting === 'night';
    this.snowy = mission.weather === 'snow';
    this.random = mulberry32(1337 + mission.id.charCodeAt(1) * 97);
    this.buildLights();
    this.buildSky();
    this.buildTerrain();
    this.buildRoads();
    this.buildVegetation();
    this.buildVillage();
    this.buildBase();
    this.buildCheckpoint();
    this.buildForestOutpost();
    this.buildSniperNest();
    this.buildScatterProps();
    this.buildWeather();
    this.finalize();
    this.addBoundaryCliffs();
  }

  /* ---------------------------------------------------------------- lights */
  buildLights() {
    const p = this.lightPreset;
    this.hemi = new THREE.HemisphereLight(p.hemiSky, p.hemiGround, p.hemi);
    this.scene.add(this.hemi);

    const sun = new THREE.DirectionalLight(p.sunColor, p.sunIntensity);
    sun.position.set(p.sunDir[0] * 280, p.sunDir[1] * 280, p.sunDir[2] * 280);
    sun.castShadow = !!this.quality.shadow;
    sun.shadow.mapSize.set(this.quality.shadowSize, this.quality.shadowSize);
    const cam = sun.shadow.camera;
    cam.left = -70; cam.right = 70; cam.top = 70; cam.bottom = -70;
    cam.near = 1; cam.far = 760;
    cam.updateProjectionMatrix();
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.03;
    sun.shadow.radius = 2;
    this.scene.add(sun);
    this.scene.add(sun.target);
    this.sun = sun;

    const amb = new THREE.AmbientLight(0x3d4a56, this.night ? 0.24 : 0.08);
    this.scene.add(amb);
    this.ambient = amb;
  }

  buildSky() {
    const p = this.lightPreset;
    const geo = new THREE.SphereGeometry(1900, 32, 18);
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        topColor: { value: new THREE.Color(p.skyTop) },
        bottomColor: { value: new THREE.Color(p.skyBottom) },
        sunColor: { value: new THREE.Color(p.sunColor) },
        sunDir: { value: new THREE.Vector3(...p.sunDir).normalize() },
        haze: { value: p.fogDensity * 350 },
        time: { value: 0 }
      },
      vertexShader: `
        varying vec3 vWorld;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorld = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 topColor; uniform vec3 bottomColor; uniform vec3 sunColor;
        uniform vec3 sunDir; uniform float haze; uniform float time;
        varying vec3 vWorld;

        float hash21(vec2 p) {
          p = fract(p * vec2(123.34, 456.21));
          p += dot(p, p + 45.32);
          return fract(p.x * p.y);
        }
        float vnoise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          float a = hash21(i);
          float b = hash21(i + vec2(1.0, 0.0));
          float c = hash21(i + vec2(0.0, 1.0));
          float d = hash21(i + vec2(1.0, 1.0));
          return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
        }
        float fbm(vec2 p) {
          float v = 0.0, a = 0.5;
          for (int i = 0; i < 4; i++) {
            v += a * vnoise(p);
            p = p * 2.03 + 17.1;
            a *= 0.5;
          }
          return v;
        }

        void main() {
          vec3 dir = normalize(vWorld);
          float h = pow(max(dir.y, 0.0), 0.55);
          vec3 col = mix(bottomColor, topColor, h);
          float s = max(dot(dir, normalize(sunDir)), 0.0);
          col += sunColor * pow(s, 1200.0) * 2.1;
          col += sunColor * pow(s, 16.0) * 0.14;
          // soft cloud deck, drifting very slowly
          if (dir.y > 0.0) {
            vec2 uv = dir.xz / (dir.y + 0.18) * 1.6 + vec2(time * 0.003, time * 0.0012);
            float layer = fbm(uv * 2.0 + fbm(uv * 0.72 + 4.7) * 0.65);
            float horizon = smoothstep(0.008, 0.17, dir.y);
            float zenith = 1.0 - smoothstep(0.72, 1.0, dir.y) * 0.55;
            float cloud = smoothstep(0.51, 0.7, layer) * horizon * zenith;
            float glow = pow(s, 7.0);
            vec3 cloudCol = mix(vec3(0.70, 0.73, 0.75), sunColor, glow * 0.5);
            cloudCol *= 0.72 + 0.28 * smoothstep(0.3, 0.8, layer);
            col = mix(col, cloudCol, cloud * 0.66);
          }
          // haze band on horizon
          col = mix(col, bottomColor, smoothstep(0.08, -0.05, dir.y) * 0.3);
          gl_FragColor = vec4(col, 1.0);
        }
      `
    });
    this.sky = new THREE.Mesh(geo, mat);
    this.sky.frustumCulled = false;
    this.scene.add(this.sky);
    this.scene.fog = new THREE.FogExp2(p.fog, p.fogDensity);

    if (p.stars > 0) {
      const rng = mulberry32(99);
      const count = 900;
      const pos = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        const theta = rng() * Math.PI * 2;
        const phi = Math.acos(rng() * 0.92);
        const r = 1500;
        pos[i * 3] = Math.sin(phi) * Math.cos(theta) * r;
        pos[i * 3 + 1] = Math.cos(phi) * r;
        pos[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * r;
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      this.stars = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xd8e4ff, size: 2.0, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.9 }));
      this.stars.frustumCulled = false;
      this.scene.add(this.stars);
    }
  }

  /* --------------------------------------------------------------- terrain */
  buildTerrain() {
    const size = 1100, seg = 170;
    const geo = new THREE.PlaneGeometry(size, size, seg, seg);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const color = new Float32Array(pos.count * 3);
    const tint = {
      day: [0.31, 0.40, 0.21],
      dusk: [0.26, 0.30, 0.22],
      night: [0.25, 0.30, 0.36],
      dawn: [0.32, 0.36, 0.24]
    }[this.lighting] || [0.31, 0.40, 0.21];
    const c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      const h = terrainHeight(x, z);
      pos.setY(i, h);
      const n = terrainNormal(x, z);
      const slope = 1 - n.y;
      const micro = noise2(x * 0.08, z * 0.08) * 0.065 + noise2(x * 0.31, z * 0.31) * 0.025;
      let r = tint[0], g = tint[1], b = tint[2];
      // sun-bleached dirt patches
      const dirt = smoothstep(0.18, 0.72, noise2(x * 0.012 + 3, z * 0.012 + 9) * 0.5 + 0.5);
      r = lerp(r, 0.41, dirt * 0.42); g = lerp(g, 0.35, dirt * 0.42); b = lerp(b, 0.23, dirt * 0.42);
      // darker grass / scrub pockets
      const scrub = smoothstep(0.15, 0.75, noise2(x * 0.026 - 8, z * 0.026 + 4) * 0.5 + 0.5);
      r = lerp(r, 0.21, scrub * 0.3); g = lerp(g, 0.32, scrub * 0.3); b = lerp(b, 0.14, scrub * 0.3);
      // rock on slopes
      const rock = smoothstep(0.2, 0.52, slope);
      r = lerp(r, 0.34, rock); g = lerp(g, 0.32, rock); b = lerp(b, 0.29, rock);
      // altitude rock/snow
      const alt = smoothstep(52, 100, h);
      r = lerp(r, 0.43, alt); g = lerp(g, 0.44, alt); b = lerp(b, 0.44, alt);
      if (this.snowy || h > 95) {
        const snow = Math.max(smoothstep(65, 105, h), this.snowy ? 0.45 : 0);
        r = lerp(r, 0.74, snow); g = lerp(g, 0.78, snow); b = lerp(b, 0.82, snow);
      }
      c.setRGB(clamp(r + micro, 0.02, 1), clamp(g + micro, 0.02, 1), clamp(b + micro, 0.02, 1));
      color[i * 3] = c.r; color[i * 3 + 1] = c.g; color[i * 3 + 2] = c.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(color, 3));
    geo.computeVertexNormals();

    this.groundTex = makeCanvasTexture(512, (ctx, s) => {
      ctx.fillStyle = '#b2b5a5'; ctx.fillRect(0, 0, s, s);
      const rng = mulberry32(55);
      // broad tonal patches keep the ground from reading as one flat colour
      for (let i = 0; i < 150; i++) {
        const x = rng() * s, y = rng() * s, r = 12 + rng() * 70;
        const g = ctx.createRadialGradient(x, y, 0, x, y, r);
        const warm = rng() > 0.55;
        g.addColorStop(0, warm ? 'rgba(122,111,82,.16)' : 'rgba(72,88,50,.18)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.fillRect(x - r, y - r, r * 2, r * 2);
      }
      for (let i = 0; i < 5200; i++) {
        const g = 82 + Math.floor(rng() * 92);
        ctx.fillStyle = `rgba(${g - 4},${g},${g - 20},${0.08 + rng() * 0.2})`;
        const x = rng() * s, y = rng() * s, r = 0.4 + rng() * 2.8;
        ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
      }
      for (let i = 0; i < 700; i++) {
        ctx.strokeStyle = `rgba(${50 + rng() * 32},${74 + rng() * 32},${34 + rng() * 22},${0.1 + rng() * 0.18})`;
        ctx.lineWidth = 0.5 + rng();
        ctx.beginPath();
        const x = rng() * s, y = rng() * s;
        ctx.moveTo(x, y); ctx.lineTo(x + (rng() - 0.5) * 9, y + (rng() - 0.5) * 9); ctx.stroke();
      }
    }, 220, 220, { aniso: 8 });

    this.groundBump = makeCanvasTexture(256, (ctx, s) => {
      ctx.fillStyle = '#7c7c7c'; ctx.fillRect(0, 0, s, s);
      const rng = mulberry32(73);
      for (let i = 0; i < 1500; i++) {
        const g = 58 + Math.floor(rng() * 96);
        ctx.fillStyle = `rgba(${g},${g},${g},${0.18 + rng() * 0.35})`;
        const x = rng() * s, y = rng() * s, r = 0.8 + rng() * 5.5;
        ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
      }
      for (let i = 0; i < 200; i++) {
        ctx.strokeStyle = `rgba(38,38,38,${0.12 + rng() * 0.22})`;
        ctx.lineWidth = 0.7 + rng() * 1.2;
        ctx.beginPath();
        const x = rng() * s, y = rng() * s;
        ctx.moveTo(x, y); ctx.lineTo(x + (rng() - 0.5) * 8, y + (rng() - 0.5) * 8); ctx.stroke();
      }
    }, 110, 110, { srgb: false, aniso: 8 });

    const mat = new THREE.MeshStandardMaterial({
      map: this.groundTex, bumpMap: this.groundBump, bumpScale: 0.42,
      vertexColors: true, roughness: 0.98, metalness: 0.0
    });
    this.terrain = new THREE.Mesh(geo, mat);
    this.terrain.receiveShadow = true;
    this.terrain.name = 'terrain';
    this.scene.add(this.terrain);

    this.buildMountainRidges();
  }

  buildMountainRidges() {
    const layers = [
      { inner: 505, outer: 815, amp: 92, base: -28, seed: 4.2, seg: 168, rings: 7, snow: 1.4, low: 0x3d4631, high: 0x6b6d54 },
      { inner: 780, outer: 1280, amp: 205, base: -38, seed: 12.7, seg: 144, rings: 8, snow: 0.82, low: 0x47514b, high: 0x7b8076 }
    ];
    const snowColor = new THREE.Color(this.snowy ? 0xd7dee1 : 0xb8c0c3);
    const lowColor = new THREE.Color();
    const highColor = new THREE.Color();
    const tmp = new THREE.Color();

    for (const layer of layers) {
      const verts = [], cols = [], inds = [];
      const rings = layer.rings, seg = layer.seg;
      for (let j = 0; j <= rings; j++) {
        const t = j / rings;
        const profile = Math.pow(Math.sin(Math.PI * t), 0.82);
        const radius = lerp(layer.inner, layer.outer, t);
        for (let i = 0; i < seg; i++) {
          const a = (i / seg) * Math.PI * 2;
          const ca = Math.cos(a), sa = Math.sin(a);
          const broad = fbm(ca * 2.25 + layer.seed, sa * 2.25 - layer.seed * 0.6, 4) * 0.5 + 0.5;
          const fine = noise2(ca * 7.2 + layer.seed * 3, sa * 7.2 + layer.seed) * 0.5 + 0.5;
          const peak = 0.34 + broad * 1.05 + fine * 0.3;
          const r = radius + noise2(ca * 3.1 + layer.seed * 2, sa * 3.1 + layer.seed) * 24 * profile;
          const h = layer.base + profile * layer.amp * peak
            + fbm(ca * 5.5 + layer.seed, sa * 5.5 + layer.seed * 2, 3) * 13 * profile;
          verts.push(ca * r, h, sa * r);

          const hn = clamp((h - layer.base) / (layer.amp * 1.35), 0, 1);
          lowColor.setHex(layer.low);
          highColor.setHex(layer.high);
          tmp.copy(lowColor).lerp(highColor, smoothstep(0.12, 0.78, hn));
          if (hn > layer.snow) {
            tmp.lerp(snowColor, smoothstep(layer.snow, layer.snow + 0.16, hn) * 0.85);
          }
          cols.push(tmp.r, tmp.g, tmp.b);
        }
      }
      for (let j = 0; j < rings; j++) {
        for (let i = 0; i < seg; i++) {
          const a = j * seg + i;
          const b = j * seg + (i + 1) % seg;
          const cIdx = (j + 1) * seg + i;
          const d = (j + 1) * seg + (i + 1) % seg;
          inds.push(a, cIdx, b, b, cIdx, d);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
      geo.setIndex(inds);
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
        vertexColors: true, roughness: 0.96, metalness: 0, flatShading: true,
        side: THREE.DoubleSide, fog: true
      }));
      mesh.receiveShadow = false;
      mesh.castShadow = false;
      mesh.name = 'mountain-ridge';
      this.scene.add(mesh);
    }
  }

  buildRoads() {
    const paths = [
      { width: 7, color: 0x695e48, pts: [[16, 344], [24, 280], [38, 200], [52, 128], [62, 45], [58, -40], [56, -74], [48, -140], [20, -190], [-40, -190], [-105, -172], [-150, -155]] },
      { width: 5, color: 0x6e634d, pts: [[10, -70], [40, -70], [72, -70], [110, -68], [150, -84], [190, -112]] },
      { width: 4, color: 0x71664f, pts: [[-155, -155], [-200, -160], [-240, -170], [-280, -200], [-322, 40]] },
      { width: 4, color: 0x6b604a, pts: [[-250, 90], [-300, 120], [-345, 175]] }
    ];
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 });
    paths.forEach((p, idx) => {
      const curve = new THREE.CatmullRomCurve3(p.pts.map(([x, z]) => new THREE.Vector3(x, 0, z)));
      const segs = 160;
      const verts = [], cols = [], inds = [];
      const c = new THREE.Color(p.color);
      for (let i = 0; i <= segs; i++) {
        const t = i / segs;
        const pt = curve.getPoint(t);
        const tan = curve.getTangent(t);
        const nx = -tan.z, nz = tan.x;
        const w = p.width * (0.8 + 0.2 * Math.sin(t * 25 + idx));
        for (const side of [-1, 1]) {
          const x = pt.x + nx * w * 0.5 * side;
          const z = pt.z + nz * w * 0.5 * side;
          verts.push(x, terrainHeight(x, z) + 0.08, z);
          const v = 0.92 + noise2(x * 0.2, z * 0.2) * 0.06;
          cols.push(c.r * v, c.g * v, c.b * v);
        }
        if (i < segs) {
          const a = i * 2;
          inds.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
      g.setIndex(inds);
      g.computeVertexNormals();
      const mesh = new THREE.Mesh(g, mat);
      mesh.receiveShadow = true;
      mesh.material.polygonOffset = true;
      mesh.material.polygonOffsetFactor = -2;
      this.scene.add(mesh);
    });

    // base tarmac
    const tg = new THREE.PlaneGeometry(230, 200, 20, 18);
    tg.rotateX(-Math.PI / 2);
    const tp = tg.attributes.position;
    for (let i = 0; i < tp.count; i++) {
      tp.setY(i, Math.max(terrainHeight(tp.getX(i) - 185, tp.getZ(i) - 165), 4.2) + 0.1);
    }
    tg.translate(-185, 0, -165);
    tg.computeVertexNormals();
    const tarmac = new THREE.Mesh(tg, new THREE.MeshStandardMaterial({ color: 0x3c403c, roughness: 0.97, polygonOffset: true, polygonOffsetFactor: -2 }));
    tarmac.receiveShadow = true;
    this.scene.add(tarmac);

    // village square
    const sg = new THREE.CircleGeometry(30, 28);
    sg.rotateX(-Math.PI / 2);
    const sq = new THREE.Mesh(sg, new THREE.MeshStandardMaterial({ color: 0x7c7059, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2 }));
    sq.position.set(60, terrainHeight(60, -68) + 0.09, -68);
    sq.receiveShadow = true;
    this.scene.add(sq);
  }

  /* ------------------------------------------------------------- vegetation */
  buildVegetation() {
    const rng = mulberry32(90210);
    const maxTrees = Math.round(560 * this.quality.treeScale);
    const exclusions = [
      [65, -70, 92], [-185, -165, 112], [195, -115, 52], [0, 355, 42], [-270, 90, 40], [60, 20, 25]
    ];
    const treePositions = [];
    let attempts = 0;
    while (treePositions.length < maxTrees && attempts < 6000) {
      attempts++;
      const x = (rng() * 2 - 1) * 470;
      const z = (rng() * 2 - 1) * 470;
      const r = Math.hypot(x, z);
      if (r > 500) continue;
      let bad = false;
      for (const [ex, ez, er] of exclusions) if (Math.hypot(x - ex, z - ez) < er) { bad = true; break; }
      if (bad) continue;
      if (Math.abs(x - 60) < 9 && z > -180 && z < 345) continue;
      const h = terrainHeight(x, z);
      if (h > 62) continue;
      const n = terrainNormal(x, z);
      if (n.y < 0.83) continue;
      // forest density: west forest and northern fringe
      const forest = Math.exp(-Math.pow((x + 275) / 140, 2) - Math.pow((z - 75) / 150, 2));
      const north = smoothstep(-220, -390, z) * 0.7;
      const chance = 0.18 + forest * 0.9 + north;
      if (rng() > chance) continue;
      const scale = 0.75 + rng() * 0.8;
      treePositions.push({ x, z, h, scale, rot: rng() * Math.PI * 2, tint: rng(), type: rng() > 0.7 ? 1 : 0 });
      if (treePositions.length >= maxTrees) break;
    }

    // hand-placed clusters frame the southern ridge nests and village outskirts
    const setTrees = [
      [4, 320, 1.45], [37, 324, 1.2], [-2, 313, 1.05],
      [1, -26, 1.35], [129, -38, 1.15], [139, -83, 1.3], [-8, -109, 1.2],
      [52, -174, 1.1], [112, -172, 1.05], [174, -74, 1.25]
    ];
    for (const [x, z, scale] of setTrees) {
      const h = terrainHeight(x, z);
      if (h > 62 || terrainNormal(x, z).y < 0.7) continue;
      treePositions.push({ x, z, h, scale, rot: rng() * Math.PI * 2, tint: rng(), type: 1 });
    }

    const trunkGeo = new THREE.CylinderGeometry(0.22, 0.4, 4.4, 5);
    trunkGeo.translate(0, 2.2, 0);
    const trunkMat = new THREE.MeshStandardMaterial({ color: this.snowy ? 0x4b4740 : 0x5a4a37, roughness: 0.95, flatShading: true });

    const foliageParts = [];
    for (let i = 0; i < 5; i++) {
      const c = new THREE.ConeGeometry(2.0 - i * 0.3, 2.1, 7);
      c.translate(0, 2.9 + i * 0.88, 0);
      foliageParts.push(c);
    }
    const foliageGeo = mergeGeometries(foliageParts, false);
    const foliageMat = new THREE.MeshStandardMaterial({ roughness: 0.94, flatShading: true });

    this.trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treePositions.length);
    this.foliage = new THREE.InstancedMesh(foliageGeo, foliageMat, treePositions.length);
    this.trunks.castShadow = this.quality.shadow;
    this.foliage.castShadow = this.quality.shadow;
    this.trunks.receiveShadow = true;
    this.foliage.receiveShadow = true;

    const mat4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const col = new THREE.Color();
    treePositions.forEach((t, i) => {
      q.setFromEuler(new THREE.Euler(0, t.rot, 0));
      mat4.compose(new THREE.Vector3(t.x, t.h - 0.1, t.z), q, new THREE.Vector3(t.scale, t.scale * (0.9 + t.tint * 0.3), t.scale));
      this.trunks.setMatrixAt(i, mat4);
      this.foliage.setMatrixAt(i, mat4);
      if (this.snowy) {
        col.setHSL(0.32, 0.08 + t.tint * 0.06, 0.45 + t.tint * 0.2);
      } else if (this.lighting === 'dusk') {
        col.setHSL(0.27 + t.tint * 0.03, 0.22, 0.20 + t.tint * 0.10);
      } else {
        col.setHSL(0.26 + t.tint * 0.04, 0.24 + t.tint * 0.10, 0.24 + t.tint * 0.11);
      }
      this.foliage.setColorAt(i, col);
    });
    this.trunks.instanceMatrix.needsUpdate = true;
    this.foliage.instanceMatrix.needsUpdate = true;
    if (this.foliage.instanceColor) this.foliage.instanceColor.needsUpdate = true;
    this.scene.add(this.trunks, this.foliage);

    // rocks
    const rockCount = Math.round(150 * this.quality.treeScale);
    const rockGeo = new THREE.DodecahedronGeometry(1.4, 0);
    const rockMat = new THREE.MeshStandardMaterial({ color: this.snowy ? 0x8b9296 : 0x686a63, roughness: 0.95, flatShading: true });
    this.rocks = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
    this.rocks.castShadow = this.quality.shadow;
    this.rocks.receiveShadow = true;
    for (let i = 0; i < rockCount; i++) {
      const x = (rng() * 2 - 1) * 460, z = (rng() * 2 - 1) * 460;
      const h = terrainHeight(x, z);
      q.setFromEuler(new THREE.Euler(rng() * 3, rng() * 3, rng() * 3));
      const s = 0.4 + rng() * 2.1;
      mat4.compose(new THREE.Vector3(x, h + 0.1, z), q, new THREE.Vector3(s, s * (0.5 + rng() * 0.5), s));
      this.rocks.setMatrixAt(i, mat4);
    }
    this.rocks.instanceMatrix.needsUpdate = true;
    this.scene.add(this.rocks);

    // grass — crossed alpha planes
    const grassTex = makeCanvasTexture(64, (ctx, s) => {
      ctx.clearRect(0, 0, s, s);
      for (let i = 0; i < 20; i++) {
        const x = 6 + Math.random() * (s - 12);
        const h = 20 + Math.random() * 30;
        const w = 1.6 + Math.random() * 1.6;
        ctx.strokeStyle = `rgba(${112 + Math.random() * 46},${132 + Math.random() * 42},${66 + Math.random() * 28},0.92)`;
        ctx.lineWidth = w;
        ctx.beginPath(); ctx.moveTo(x, s);
        ctx.quadraticCurveTo(x + (Math.random() - 0.5) * 14, s - h * 0.6, x + (Math.random() - 0.5) * 22, s - h);
        ctx.stroke();
      }
    }, 1, 1, { srgb: true });
    grassTex.wrapS = grassTex.wrapT = THREE.ClampToEdgeWrapping;
    const p1 = new THREE.PlaneGeometry(1.5, 1.0);
    p1.translate(0, 0.5, 0);
    const p2 = p1.clone();
    p2.rotateY(Math.PI / 2);
    const grassGeo = mergeGeometries([p1, p2], false);
    const grassMat = new THREE.MeshStandardMaterial({
      map: grassTex, transparent: false, alphaTest: 0.45, side: THREE.DoubleSide,
      roughness: 1, color: this.snowy ? 0xaeb9a9 : 0xffffff
    });
    const grassCount = Math.round(this.quality.grass * (this.snowy ? 0.4 : 1));
    this.grass = new THREE.InstancedMesh(grassGeo, grassMat, grassCount);
    const grassHubs = [[20, 335], [62, -70], [-185, -165], [195, -110], [-272, 92]];
    for (let i = 0; i < grassCount; i++) {
      let x, z;
      if (rng() < 0.62) {
        const hub = grassHubs[Math.floor(rng() * grassHubs.length)];
        const a = rng() * Math.PI * 2;
        const rad = Math.sqrt(rng()) * 115;
        x = hub[0] + Math.cos(a) * rad;
        z = hub[1] + Math.sin(a) * rad;
      } else {
        const a = rng() * Math.PI * 2;
        const rad = Math.sqrt(rng()) * 445;
        x = Math.cos(a) * rad; z = Math.sin(a) * rad;
      }
      const h = terrainHeight(x, z);
      q.setFromEuler(new THREE.Euler(0, rng() * Math.PI, 0));
      const s = 0.34 + rng() * 0.45;
      mat4.compose(new THREE.Vector3(x, h, z), q, new THREE.Vector3(s, s * (0.85 + rng() * 0.4), s));
      this.grass.setMatrixAt(i, mat4);
      col.setHSL(0.22 + rng() * 0.06, 0.25 + rng() * 0.25, 0.6 + rng() * 0.25);
      this.grass.setColorAt(i, col);
    }
    this.grass.instanceMatrix.needsUpdate = true;
    if (this.grass.instanceColor) this.grass.instanceColor.needsUpdate = true;
    this.scene.add(this.grass);

    // bushes
    const bushGeo = new THREE.IcosahedronGeometry(1, 0);
    const bushMat = new THREE.MeshStandardMaterial({ color: this.snowy ? 0x83908b : 0x3f5130, roughness: 1, flatShading: true });
    const bushCount = Math.round(180 * this.quality.treeScale);
    this.bushes = new THREE.InstancedMesh(bushGeo, bushMat, bushCount);
    for (let i = 0; i < bushCount; i++) {
      const x = (rng() * 2 - 1) * 400, z = (rng() * 2 - 1) * 400;
      const h = terrainHeight(x, z);
      const s = 0.35 + rng() * 0.9;
      q.setFromEuler(new THREE.Euler(0, rng() * 3, 0));
      mat4.compose(new THREE.Vector3(x, h + s * 0.4, z), q, new THREE.Vector3(s * 1.4, s * 0.8, s * 1.4));
      this.bushes.setMatrixAt(i, mat4);
    }
    this.bushes.instanceMatrix.needsUpdate = true;
    this.scene.add(this.bushes);
  }

  /* ---------------------------------------------------------------- helpers */
  y(x, z) { return terrainHeight(x, z); }

  addCollider(cx, cy, cz, sx, sy, sz, opts = {}) {
    const box = new THREE.Box3(
      new THREE.Vector3(cx - sx / 2, cy - sy / 2, cz - sz / 2),
      new THREE.Vector3(cx + sx / 2, cy + sy / 2, cz + sz / 2)
    );
    const col = { box, alive: true, ...opts };
    this.colliders.push(col);
    return col;
  }

  addBox(batch, w, h, d, x, y, z, color, ry = 0, rx = 0, rz = 0) {
    const geo = new THREE.BoxGeometry(w, h, d);
    this.batches.add(batch, geo, matrixAt(x, y, z, rx, ry, rz), color);
    geo.dispose();
  }

  addCyl(batch, rt, rb, h, x, y, z, color, seg = 10, ry = 0, rx = 0) {
    const geo = new THREE.CylinderGeometry(rt, rb, h, seg);
    this.batches.add(batch, geo, matrixAt(x, y, z, rx, ry, 0), color);
    geo.dispose();
  }

  gableGeometry(w, d, h) {
    const hw = w / 2, hd = d / 2;
    const v = [
      -hw, 0, hd,  hw, 0, hd,  0, h, hd,     // front
      -hw, 0, -hd, hw, 0, -hd, 0, h, -hd,    // back
    ];
    const pos = [
      v[0], v[1], v[2], v[3], v[4], v[5], v[6], v[7], v[8],
      v[9], v[10], v[11], v[12], v[13], v[14], v[15], v[16], v[17],
      // slopes
      v[0], v[1], v[2], v[6], v[7], v[8], v[9], v[10], v[11],
      v[6], v[7], v[8], v[15], v[16], v[17], v[9], v[10], v[11],
      v[3], v[4], v[5], v[12], v[13], v[14], v[6], v[7], v[8],
      v[12], v[13], v[14], v[15], v[16], v[17], v[6], v[7], v[8]
    ];
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    return g;
  }

  addHouse(x, z, w, d, h, ry, wallColor, roofColor, opts = {}) {
    const gy = this.y(x, z);
    const base = matrixAt(x, gy, z, 0, ry, 0);
    const part = (b, geo, lx, ly, lz, color, lry = 0, lrx = 0, lrz = 0) => {
      const lm = matrixAt(lx, ly, lz, lrx, lry, lrz);
      lm.premultiply(base);
      this.batches.add(b, geo, lm, color);
    };
    part('static', new THREE.BoxGeometry(w, h, d), 0, h / 2, 0, wallColor);
    // stone foundation
    part('static', new THREE.BoxGeometry(w + 0.4, 1.1, d + 0.4), 0, 0.55, 0, 0x6a665c);
    // roof
    const roof = this.gableGeometry(w + 1.0, d + 1.0, 2.3 + h * 0.04);
    part('static', roof, 0, h, 0, roofColor);
    // door
    part('static', new THREE.BoxGeometry(1.4, 2.5, 0.18), 0, 1.25, d / 2 + 0.09, opts.door || 0x3a3027);
    // windows (warm glow at night, dark glass by day)
    const glass = this.night ? 0xffb45e : 0x2c3134;
    const win = (lx, lz, lry) => {
      const m = matrixAt(lx, h * 0.62, lz, 0, lry, 0);
      m.premultiply(base);
      const g = new THREE.BoxGeometry(1.15, 1.35, 0.12);
      this.batches.add('glow', g, m, glass);
      g.dispose();
      const fg = new THREE.BoxGeometry(1.45, 1.65, 0.1);
      const fm = matrixAt(lx, h * 0.62, lz + (lry ? 0 : 0.03), 0, lry, 0);
      fm.premultiply(base);
      this.batches.add('static', fg, fm, 0x514b40);
      fg.dispose();
    };
    for (let i = -1; i <= 1; i++) {
      if (i === 0) continue;
      win(i * w * 0.3, d / 2 + 0.1, 0);
      win(i * w * 0.3, -d / 2 - 0.1, Math.PI);
    }
    win(w / 2 + 0.1, 0, Math.PI / 2);
    win(-w / 2 - 0.1, 0, -Math.PI / 2);
    // chimney
    part('static', new THREE.BoxGeometry(0.9, 2.4, 0.9), w * 0.28, h + 1.4, -d * 0.2, 0x5c5147);

    const colW = Math.abs(Math.cos(ry)) * w + Math.abs(Math.sin(ry)) * d;
    const colD = Math.abs(Math.cos(ry)) * d + Math.abs(Math.sin(ry)) * w;
    this.addCollider(x, gy + h / 2, z, colW + 0.4, h + 3, colD + 0.4);
    roof.dispose();
  }

  /* ---------------------------------------------------------------- village */
  buildVillage() {
    const houses = [
      [28, -22, 13, 10, 4.2, 0.05, 0xd8cbb2, 0x6b4032],
      [88, -24, 14, 11, 4.6, -0.06, 0xcbbda4, 0x704234],
      [24, -58, 12, 10, 4.0, 0.1, 0xd7c7a8, 0x5c4034],
      [100, -60, 13, 9, 4.2, -0.12, 0xc6b697, 0x653c2f],
      [30, -98, 15, 11, 5.0, 0.04, 0xd2c4ad, 0x734435],
      [98, -102, 12, 10, 4.4, 0.08, 0xc4b596, 0x5e3c31],
      [150, -38, 11, 9, 3.9, 0.2, 0xd5c8b1, 0x664236],
      [8, -36, 10, 9, 3.8, -0.16, 0xc9b99e, 0x684136],
      [152, -100, 12, 10, 4.1, 0.14, 0xd0c2a8, 0x5d3e33],
      [6, -110, 11, 9, 3.7, -0.1, 0xbbae95, 0x664136],
      [112, -142, 14, 10, 4.6, 0.02, 0xcbbca3, 0x6e4435],
      [44, -148, 12, 9, 4.0, 0.12, 0xd8cab0, 0x5f3d31]
    ];
    for (const h of houses) this.addHouse(...h);

    // church + bell tower
    const gy = this.y(72, -128);
    const cm = matrixAt(72, gy, -128, 0, 0.02, 0);
    const part = (b, geo, lx, ly, lz, color, lry = 0) => {
      const lm = matrixAt(lx, ly, lz, 0, lry, 0).premultiply(cm);
      this.batches.add(b, geo, lm, color);
    };
    part('static', new THREE.BoxGeometry(15, 9, 20), 0, 4.5, 0, 0xd4c8b2);
    part('static', this.gableGeometry(16.5, 21.5, 3.8), 0, 9, 0, 0x5b3c33);
    part('static', new THREE.BoxGeometry(6, 20, 6), 9.8, 10, -6, 0xcabfa9);
    part('static', new THREE.ConeGeometry(5.2, 9, 4), 9.8, 24.5, -6, 0x4a3a33, Math.PI / 4);
    part('glow', new THREE.BoxGeometry(2.5, 3.5, 0.2), 9.8, 16, -2.9, this.night ? 0xffc06a : 0x343a3c);
    part('static', new THREE.BoxGeometry(0.35, 3.6, 0.35), 9.8, 31.5, -6, 0x2b2a26);
    part('static', new THREE.BoxGeometry(2.2, 0.35, 0.35), 9.8, 32.4, -6, 0x2b2a26);
    this.addCollider(72, gy + 5, -128, 16, 32, 21);
    this.addCollider(81.8, gy + 10, -134, 6.4, 34, 6.4);

    // village well and market
    const wy = this.y(60, -66);
    this.addCyl('static', 2.1, 2.3, 1.3, 60, wy + 0.65, -66, 0x777168, 12);
    this.addBox('static', 5.2, 0.3, 0.3, 60, wy + 3.3, -66, 0x4c3d2c);
    this.addBox('static', 0.25, 3.3, 0.25, 57.6, wy + 1.65, -66, 0x4c3d2c);
    this.addBox('static', 0.25, 3.3, 0.25, 62.4, wy + 1.65, -66, 0x4c3d2c);
    this.addCyl('static', 2.9, 2.9, 0.25, 60, wy + 3.6, -66, 0x5d4a35, 4);
    this.addCollider(60, wy + 0.8, -66, 4.8, 2.5, 4.8);

    // market stalls
    [[46, -56], [74, -52], [46, -84]].forEach(([x, z], i) => {
      const yy = this.y(x, z);
      this.addBox('static', 0.2, 2.6, 0.2, x - 2, yy + 1.3, z - 2, 0x5c4732);
      this.addBox('static', 0.2, 2.6, 0.2, x + 2, yy + 1.3, z - 2, 0x5c4732);
      this.addBox('static', 0.2, 2.6, 0.2, x - 2, yy + 1.3, z + 2, 0x5c4732);
      this.addBox('static', 0.2, 2.6, 0.2, x + 2, yy + 1.3, z + 2, 0x5c4732);
      this.addBox('static', 4.6, 0.16, 4.6, x, yy + 2.65, z, [0x8e3f32, 0x3e5a68, 0x6b6136][i], 0.1, 0.12, 0);
      this.addCollider(x, yy + 1.3, z, 4.3, 2.6, 4.3);
    });

    // sandbag checkpoint at village entrance
    this.sandbagWall(58, -150, 14, 0.05);
    this.sandbagWall(44, -154, 8, Math.PI / 2);
    // flags
    this.flag(64, -72, 9, 0x8b2b24);
    this.flag(72, -118, 10, 0x2a2e33);

    // field boundaries, hedgerows and haystacks give the village lived-in scale
    this.fenceLine(16, -142, 30, 0.03);
    this.fenceLine(114, -142, 24, -0.06);
    this.fenceLine(2, -82, 18, Math.PI / 2);
    this.fenceLine(140, -64, 20, Math.PI / 2);
    this.haystack(6, -78, 2.1, 2.6);
    this.haystack(112, -90, 1.8, 2.3);
    this.haystack(154, -118, 1.6, 2.1);

    // low stone field walls
    this.addBox('static', 22, 0.85, 0.55, 34, this.y(34, -126) + 0.43, -126, 0x807767, 0.04);
    this.addCollider(34, this.y(34, -126) + 0.4, -126, 22, 0.9, 0.8);
    this.addBox('static', 0.55, 0.85, 16, 126, this.y(126, -106) + 0.43, -106, 0x7b7464, 0);
    this.addCollider(126, this.y(126, -106) + 0.4, -106, 0.8, 0.9, 16);

    // village lamps (only at night, 2 lights max)
    if (this.night) {
      const lp = new THREE.PointLight(0xffb35e, 26, 35, 2);
      lp.position.set(60, this.y(60, -70) + 5, -70);
      this.scene.add(lp);
    }
  }

  sandbagWall(x, z, length, ry) {
    const y = this.y(x, z);
    const spacing = 0.82;
    const n = Math.max(2, Math.ceil(length / spacing));
    const cos = Math.cos(ry), sin = Math.sin(ry);
    // capsule laid on its side reads as a filled sandbag rather than a smooth rock
    const bagGeo = new THREE.CapsuleGeometry(0.205, 0.5, 3, 7);
    const colors = [0x8f8564, 0x837a5b, 0x9a8f6b, 0x776f53];
    for (let i = 0; i < n; i++) {
      const t = (i - (n - 1) / 2) * spacing;
      const sx = x + cos * t, sz = z + sin * t;
      const color = colors[i % colors.length];
      const jitter = (Math.sin(i * 12.9898) * 43758.5453) % 1;
      // bottom row then a staggered top row
      this.batches.add('static', bagGeo, matrixAt(
        sx, y + 0.2, sz,
        0, ry + (jitter - 0.5) * 0.14, Math.PI / 2,
        1.02, 1, 0.94
      ), color);
      if (i < n - 1) {
        this.batches.add('static', bagGeo, matrixAt(
          sx + cos * spacing * 0.5, y + 0.49, sz + sin * spacing * 0.5,
          0, ry + (jitter - 0.5) * 0.18, Math.PI / 2,
          0.92, 0.94, 0.9
        ), colors[(i + 2) % colors.length]);
      }
    }
    bagGeo.dispose();
    this.addCollider(x, y + 0.52, z, Math.abs(cos) * length + 1.0, 0.95, Math.abs(sin) * length + 1.0);
  }

  flag(x, z, h, color) {
    const y = this.y(x, z);
    this.addBox('static', 0.18, h, 0.18, x, y + h / 2, z, 0x6a6258);
    this.addBox('static', 3.4, 2.0, 0.08, x + 1.75, y + h - 1.2, z, color);
  }

  fenceLine(x, z, length, ry) {
    const y = this.y(x, z);
    const cos = Math.cos(ry), sin = Math.sin(ry);
    const n = Math.max(2, Math.round(length / 2.6));
    for (let i = 0; i <= n; i++) {
      const t = (i / n - 0.5) * length;
      this.addBox('static', 0.14, 1.25, 0.14, x + cos * t, this.y(x + cos * t, z + sin * t) + 0.62, z + sin * t, 0x5f513c, ry);
    }
    for (const h of [0.42, 0.88]) {
      this.addBox('static', length, 0.1, 0.09, x, y + h, z, 0x6c5a41, ry);
    }
  }

  haystack(x, z, radius, height) {
    const y = this.y(x, z);
    this.addCyl('static', radius, radius * 1.06, height, x, y + height * 0.5, z, 0x9a864f, 12);
    this.addCyl('static', 0.12, radius * 1.02, height * 0.62, x, y + height + height * 0.28, z, 0x88743f, 12);
    this.addCollider(x, y + height * 0.5, z, radius * 2.1, height, radius * 2.1);
  }

  /* ------------------------------------------------------------------- base */
  buildBase() {
    // fence posts around compound
    const corners = [[-290, -66], [-85, -66], [-85, -264], [-290, -264]];
    for (let i = 0; i < 4; i++) {
      const [x1, z1] = corners[i], [x2, z2] = corners[(i + 1) % 4];
      const len = Math.hypot(x2 - x1, z2 - z1);
      const n = Math.floor(len / 9);
      for (let j = 0; j < n; j++) {
        const t = j / n;
        const x = lerp(x1, x2, t), z = lerp(z1, z2, t);
        const y = this.y(x, z);
        this.addBox('static', 0.18, 2.6, 0.18, x, y + 1.3, z, 0x55544c);
      }
    }

    // hangars
    this.hangar(-218, -202, 34, 26, 12, 0x545b56);
    this.hangar(-146, -214, 26, 20, 10, 0x4e5550);

    // barracks
    this.addBox('static', 32, 4.5, 13, -232, this.y(-232, -128) + 2.25, -128, 0x6d6f60);
    this.addBox('static', 33, 1.4, 14, -232, this.y(-232, -128) + 4.9, -128, 0x494d45);
    for (let i = 0; i < 4; i++) this.addBox('glow', 1.0, 1.0, 0.1, -242 + i * 6.6, this.y(-232, -128) + 2.8, -121.4, this.night ? 0xffb45e : 0x2a3033);
    this.addCollider(-232, this.y(-232, -128) + 2.25, -128, 33, 7, 14);

    // HQ (two story)
    this.addBox('static', 19, 8.5, 15, -172, this.y(-172, -146) + 4.25, -146, 0x6b6b5c);
    this.addBox('static', 20, 1.6, 16, -172, this.y(-172, -146) + 9, -146, 0x4b4e46);
    for (let i = 0; i < 3; i++) {
      for (let f = 0; f < 2; f++) {
        this.addBox('glow', 1.5, 1.5, 0.12, -180 + i * 8, this.y(-172, -146) + 3 + f * 4, -138.4, this.night ? 0xffc06a : 0x30383b);
      }
    }
    this.addCollider(-172, this.y(-172, -146) + 4.25, -146, 20, 11, 16);

    // watchtowers
    this.watchtower(-100, -95);
    this.watchtower(-272, -238);

    // AA emplacements
    this.aaGun('aa1', -238, -196);
    this.aaGun('aa2', -132, -220);
    this.aaGun('aa3', -212, -104);

    // radar
    this.radar('radar', -148, -112);

    // sandbag positions
    this.sandbagWall(-206, -146, 12, 0.1);
    this.sandbagWall(-144, -170, 10, -0.2);
    this.sandbagWall(-120, -118, 9, Math.PI / 2);
    this.sandbagWall(-260, -170, 8, Math.PI / 2);

    // fuel depot
    for (let i = 0; i < 4; i++) this.barrel(-252 + (i % 2) * 3.2, -238 + Math.floor(i / 2) * 3.2, 'fuel' + i);
    for (let i = 0; i < 3; i++) this.crate(-246 + i * 3.4, -152, 'crate_b' + i);

    // containers
    this.container(-262, -186, 0.2, 0x4c5b4a);
    this.container(-190, -238, -0.4, 0x5f5344);
    this.container(-120, -200, 1.2, 0x3c4b52);

    // vehicles
    this.jeep(-150, -140, 0.5);
    this.jeep(-236, -94, 2.4);
    this.truck(-208, -170, 0.1);

    // tents
    this.tent(-262, -118, 0.2);
    this.tent(-112, -238, -0.3);
    this.tent(-238, -148, 1.0);

    // floodlights
    if (this.night || this.lighting === 'dusk') {
      const lightPos = [[-172, -146, 12], [-220, -200, 14]];
      lightPos.forEach(([x, z, h], i) => {
        this.addBox('static', 0.25, h, 0.25, x, this.y(x, z) + h / 2, z, 0x55554d);
        const lamp = new THREE.PointLight(0xfff0c9, this.night ? 40 : 18, 60, 2);
        lamp.position.set(x, this.y(x, z) + h, z);
        this.scene.add(lamp);
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.35, 8, 6), new THREE.MeshBasicMaterial({ color: 0xfff2cd }));
        bulb.position.copy(lamp.position);
        this.scene.add(bulb);
      });
    }
  }

  hangar(x, z, w, d, h, color) {
    const y = this.y(x, z);
    this.addBox('static', w, h, d, x, y + h / 2, z, color);
    this.addBox('static', w + 0.8, 1.2, d + 0.8, x, y + h + 0.6, z, 0x3c413d);
    // big door
    this.addBox('static', w * 0.72, h * 0.8, 0.3, x, y + h * 0.4, z + d / 2 + 0.1, 0x333a38);
    this.addBox('glow', w * 0.16, 0.5, 0.15, x - w * 0.22, y + h * 0.82, z + d / 2 + 0.2, this.night ? 0xffd9a0 : 0x252b2b);
    this.addCollider(x, y + h / 2, z, w + 1, h + 2, d + 1);
  }

  watchtower(x, z) {
    const y = this.y(x, z);
    const h = 9;
    for (const [sx, sz] of [[-2.2, -2.2], [2.2, -2.2], [-2.2, 2.2], [2.2, 2.2]]) {
      this.addBox('static', 0.35, h, 0.35, x + sx, y + h / 2, z + sz, 0x5a4b39);
    }
    this.addBox('static', 6.2, 0.4, 6.2, x, y + h, z, 0x514433);
    this.addBox('static', 6.8, 0.3, 6.8, x, y + h + 3.0, z, 0x3e352b);
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2;
      this.addBox('static', 0.25, 3.0, 6.7, x + Math.sin(a) * 3.2, y + h + 1.5, z + Math.cos(a) * 3.2, 0x5a4b39, a);
    }
    this.addCollider(x, y + h / 2, z, 5, h, 5);
  }

  aaGun(id, x, z) {
    const y = this.y(x, z);
    const group = new THREE.Group();
    group.position.set(x, y, z);
    this.scene.add(group);

    const baseMat = new THREE.MeshStandardMaterial({ color: 0x4d5347, roughness: 0.8, metalness: 0.35 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x35382f, roughness: 0.7, metalness: 0.4 });
    const accMat = new THREE.MeshStandardMaterial({ color: 0x8b2b24, roughness: 0.8 });
    const base = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.8, 1.0, 10), baseMat);
    base.position.y = 0.5; group.add(base);
    const turret = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 2.1, 1.5, 8), baseMat);
    turret.position.y = 1.6; group.add(turret);
    const shield = new THREE.Mesh(new THREE.BoxGeometry(4.0, 1.6, 0.25), darkMat);
    shield.position.set(0, 1.9, 1.2); shield.rotation.x = -0.18; group.add(shield);
    const rotor = new THREE.Group();
    rotor.position.y = 2.5;
    for (let i = -1; i <= 1; i++) {
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.18, 4.4, 6), darkMat);
      barrel.rotation.x = Math.PI / 2 - 0.42;
      barrel.position.set(i * 0.55, 0.6, 1.5);
      rotor.add(barrel);
    }
    const gen = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.2, 1.0), accMat);
    gen.position.set(-1.9, 1.0, -0.8); group.add(gen);
    group.add(rotor);
    group.traverse(o => { if (o.isMesh) { o.castShadow = this.quality.shadow; o.receiveShadow = true; } });
    this.aaRotors.push(rotor);

    // glow weak point
    const weak = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), new THREE.MeshBasicMaterial({ color: 0x6e1a14 }));
    weak.position.set(-1.9, 1.1, -0.28); group.add(weak);

    this.destructibles.set(id, {
      id, type: 'aa', mesh: group, hp: 160, maxHp: 160, alive: true,
      pos: new THREE.Vector3(x, y + 1.6, z), radius: 3.2, label: 'AA BATTERY',
      explosive: true, objective: true
    });
    this.addCollider(x, y + 1.5, z, 5.2, 3.4, 5.2, { destructibleId: id });
  }

  radar(id, x, z) {
    const y = this.y(x, z);
    const group = new THREE.Group();
    group.position.set(x, y, z);
    this.scene.add(group);
    const metal = new THREE.MeshStandardMaterial({ color: 0x555b58, roughness: 0.62, metalness: 0.5 });
    for (const [sx, sz] of [[-1.8, -1.8], [1.8, -1.8], [-1.8, 1.8], [1.8, 1.8]]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.3, 8, 0.3), metal);
      leg.position.set(sx, 4, sz); group.add(leg);
    }
    const platform = new THREE.Mesh(new THREE.BoxGeometry(6, 0.5, 6), metal);
    platform.position.y = 8; group.add(platform);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.45, 5, 8), metal);
    mast.position.y = 10.5; group.add(mast);
    const dish = new THREE.Mesh(new THREE.SphereGeometry(3.4, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2.8), new THREE.MeshStandardMaterial({ color: 0x9aa19c, roughness: 0.6, metalness: 0.35, side: THREE.DoubleSide }));
    dish.position.y = 12.6;
    dish.rotation.x = -1.0;
    dish.scale.set(1, 0.65, 1);
    group.add(dish);
    this.radarDish = dish;
    const gen = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.4, 1.3), new THREE.MeshStandardMaterial({ color: 0x7a2c22, roughness: 0.8 }));
    gen.position.set(3.6, 0.7, 3.2); group.add(gen);
    group.traverse(o => { if (o.isMesh) { o.castShadow = this.quality.shadow; o.receiveShadow = true; } });
    this.destructibles.set(id, {
      id, type: 'radar', mesh: group, hp: 140, maxHp: 140, alive: true,
      pos: new THREE.Vector3(x, y + 6, z), radius: 5, label: 'RADAR ARRAY', explosive: true, objective: true
    });
    this.addCollider(x, y + 5, z, 7.5, 10, 7.5, { destructibleId: id });
  }

  barrel(x, z, id = null) {
    const y = this.y(x, z);
    const geo = new THREE.CylinderGeometry(0.55, 0.55, 1.5, 10);
    const mat = new THREE.MeshStandardMaterial({ color: id?.startsWith('fuel') ? 0x8d3524 : 0x5f6448, roughness: 0.7, metalness: 0.25 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y + 0.75, z);
    mesh.castShadow = this.quality.shadow;
    mesh.receiveShadow = true;
    this.scene.add(mesh);
    const did = id || 'barrel_' + Math.random().toString(36).slice(2, 6);
    this.destructibles.set(did, {
      id: did, type: 'barrel', mesh, hp: 20, maxHp: 20, alive: true,
      pos: new THREE.Vector3(x, y + 0.75, z), radius: 0.9, explosive: true, label: 'FUEL BARREL'
    });
    return did;
  }

  crate(x, z, id = null) {
    const y = this.y(x, z);
    const geo = new THREE.BoxGeometry(1.6, 1.4, 1.6);
    const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0x7a6748, roughness: 0.9 }));
    mesh.position.set(x, y + 0.7, z);
    mesh.rotation.y = Math.random() * 0.8;
    mesh.castShadow = this.quality.shadow;
    mesh.receiveShadow = true;
    this.scene.add(mesh);
    const did = id || 'crate_' + Math.random().toString(36).slice(2, 6);
    this.destructibles.set(did, {
      id: did, type: 'crate', mesh, hp: 28, maxHp: 28, alive: true,
      pos: new THREE.Vector3(x, y + 0.7, z), radius: 1.2, explosive: false, label: 'SUPPLY CRATE'
    });
    return did;
  }

  container(x, z, ry, color) {
    const y = this.y(x, z);
    this.addBox('static', 13, 2.8, 3.2, x, y + 1.4, z, color, ry);
    this.addBox('static', 13.1, 0.12, 3.3, x, y + 2.85, z, 0x3f4340, ry);
    this.addBox('static', 0.12, 2.6, 3.2, x + Math.cos(ry) * 6.5, y + 1.4, z - Math.sin(ry) * 6.5, 0x3f4340, ry);
    this.addCollider(x, y + 1.4, z, 13.4, 3.2, 3.6);
  }

  jeep(x, z, ry) {
    const y = this.y(x, z);
    this.addBox('static', 2.0, 0.7, 4.2, x, y + 0.9, z, 0x4d5543, ry);
    this.addBox('static', 1.9, 1.0, 2.2, x, y + 1.6, z, 0x4d5543, ry);
    this.addBox('static', 1.8, 0.08, 2.0, x, y + 2.1, z, 0x2c302a, ry);
    for (const [ox, oz] of [[-1, -1.4], [1, -1.4], [-1, 1.4], [1, 1.4]]) {
      const wx = x + Math.cos(ry) * ox - Math.sin(ry) * oz;
      const wz = z + Math.sin(ry) * ox + Math.cos(ry) * oz;
      this.addCyl('static', 0.48, 0.48, 0.4, wx, y + 0.5, wz, 0x23241f, 8, ry, Math.PI / 2);
    }
    this.addCollider(x, y + 1, z, 2.4, 2.2, 4.5);
  }

  truck(x, z, ry) {
    const y = this.y(x, z);
    this.addBox('static', 2.4, 1.3, 7.4, x, y + 1.2, z, 0x5e624e, ry);
    this.addBox('static', 2.3, 1.2, 2.6, x - Math.sin(ry) * 2.2, y + 2.1, z - Math.cos(ry) * 2.2, 0x4c5141, ry);
    this.addBox('static', 2.5, 2.6, 4.6, x + Math.sin(ry) * 1.0, y + 2.6, z + Math.cos(ry) * 1.0, 0x4c5b4a, ry);
    this.addBox('static', 2.6, 0.1, 4.7, x + Math.sin(ry) * 1.0, y + 3.9, z + Math.cos(ry) * 1.0, 0x3a443a, ry);
    this.addCollider(x, y + 1.6, z, 3, 3.4, 8);
  }

  tent(x, z, ry) {
    const y = this.y(x, z);
    this.addBox('static', 4.2, 0.9, 5.4, x, y + 0.45, z, 0x5b6350, ry);
    this.addBox('static', 4.4, 0.12, 3.2, x, y + 2.05, z, 0x4a5344, ry, 0.5);
    this.addBox('static', 4.4, 0.12, 3.2, x, y + 2.05, z, 0x4a5344, ry, -0.5);
    this.addCollider(x, y + 1, z, 4.6, 2.4, 5.8);
  }

  /* -------------------------------------------------------------- checkpoint */
  buildCheckpoint() {
    const x = 195, z = -115;
    const y = this.y(x, z);
    this.addBox('static', 16, 4, 10, x - 10, y + 2, z + 8, 0x676755, 0.15);
    this.addBox('static', 17, 1.2, 11, x - 10, y + 4.5, z + 8, 0x474a40, 0.15);
    this.sandbagWall(x - 4, z - 4, 14, 0.15);
    this.sandbagWall(x + 16, z + 8, 10, Math.PI / 2);
    this.watchtower(x + 14, z - 16);
    this.crate(x + 4, z + 4);
    this.crate(x + 6, z + 6);
    this.barrel(x - 2, z + 10);
    this.jeep(x + 15, z + 16, 1.2);
    this.flag(x + 2, z - 2, 8, 0x8b2b24);
    this.addCollider(x - 10, y + 2, z + 8, 17, 5.5, 11);

    // gate barrier
    this.addBox('static', 0.3, 1.2, 8, x + 2, y + 1.1, z - 20, 0x8b2b24);
    this.addCollider(x + 2, y + 1, z - 20, 1, 2, 8);
  }

  /* ------------------------------------------------------------ forest outpost */
  buildForestOutpost() {
    const x = -270, z = 92;
    const y = this.y(x, z);
    // cabin
    this.addBox('static', 10, 4.2, 8, x + 6, y + 2.1, z + 4, 0x5b4a37, 0.1);
    this.addBox('static', 11, 2.0, 9, x + 6, y + 4.9, z + 4, 0x3c3028, 0.1);
    this.addBox('static', 1.3, 2.4, 0.12, x + 6, y + 1.2, z + 8.1, 0x2c241e, 0.1);
    this.addBox('glow', 1.0, 1.0, 0.1, x + 9, y + 2.6, z + 8.1, this.night ? 0xffbd66 : 0x30383a, 0.1);
    this.addCollider(x + 6, y + 2.1, z + 4, 10.5, 4.5, 8.5);

    // relay with tap point
    const ry = this.y(x - 4, z - 6);
    this.addCyl('static', 0.16, 0.22, 8, x - 4, ry + 4, z - 6, 0x5c6058, 8);
    const dish = new THREE.Mesh(new THREE.SphereGeometry(1.8, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2.8), new THREE.MeshStandardMaterial({ color: 0x929a95, roughness: 0.6, metalness: 0.4, side: THREE.DoubleSide }));
    dish.position.set(x - 4, ry + 8, z - 6);
    dish.rotation.x = -1.2;
    this.scene.add(dish);
    const box = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.2, 0.9), new THREE.MeshStandardMaterial({ color: 0x3e4a44, roughness: 0.7, metalness: 0.3 }));
    box.position.set(x - 2.5, ry + 0.7, z - 6);
    box.castShadow = this.quality.shadow;
    this.scene.add(box);
    // red blinking light
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.12, 6, 4), new THREE.MeshBasicMaterial({ color: 0xff3b22 }));
    led.position.set(x - 2.5, ry + 1.35, z - 6);
    this.scene.add(led);
    this.destructibles.set('relayTap', {
      id: 'relayTap', type: 'relay', mesh: box, hp: Infinity, maxHp: Infinity, alive: true,
      pos: new THREE.Vector3(x - 2.5, ry + 1.0, z - 6), radius: 1.4, label: 'FOREST RELAY', interact: true
    });
    this.addCollider(x - 2.5, ry + 0.7, z - 6, 1.6, 1.4, 1.2);

    this.tent(x + 16, z - 4, 0.4);
    this.sandbagWall(x + 1, z - 14, 10, 0.2);
    this.crate(x + 13, z + 8);

    // campfire
    const firePos = new THREE.Vector3(x + 2, ry + 0.3, z - 2);
    const logs = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 1.8, 5), new THREE.MeshStandardMaterial({ color: 0x3a2c1e }));
    logs.rotation.z = Math.PI / 2; logs.position.copy(firePos);
    this.scene.add(logs);
    if (this.night || this.lighting === 'dusk') {
      const fire = new THREE.PointLight(0xff7a2a, 12, 18, 2);
      fire.position.copy(firePos).add(new THREE.Vector3(0, 1, 0));
      this.scene.add(fire);
      this.fires.push(fire);
    }
  }

  buildSniperNest() {
    const [x, z] = this.mission.start || [20, 335];
    const y = this.y(x, z);
    const facing = this.mission.facing ?? 0;
    const fx = -Math.sin(facing), fz = -Math.cos(facing);
    const rx = Math.cos(facing), rz = -Math.sin(facing);
    const wallRy = Math.atan2(fx, -fz);

    // low parapet arcs around the firing position
    this.sandbagWall(x + fx * 7.2, z + fz * 7.2, 10.5, wallRy);
    this.sandbagWall(x + rx * 5.6 + fx * 3.4, z + rz * 5.6 + fz * 3.4, 4.2, Math.atan2(fz, fx));
    this.sandbagWall(x - rx * 5.6 + fx * 3.4, z - rz * 5.6 + fz * 3.4, 4.2, Math.atan2(fz, fx));

    // supply crate and a weathered field flag
    this.crate(x + rx * 4.6 - fx * 1.2, z + rz * 4.6 - fz * 1.2, 'nest_supply');
    this.flag(x + rx * 7.6 - fx * 2.0, z + rz * 7.6 - fz * 2.0, 4.2, 0x7b2b24);

    // outcrop boulders anchoring the position to the ridge
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x67685f, roughness: 0.96, flatShading: true });
    const rockDefs = [
      [x + rx * 7.2 + fx * 1.2, z + rz * 7.2 + fz * 1.2, 2.1],
      [x - rx * 8.0 - fx * 0.5, z - rz * 8.0 - fz * 0.5, 1.7],
      [x + rx * 1.5 - fx * 4.5, z + rz * 1.5 - fz * 4.5, 1.25]
    ];
    for (const [bx, bz, s] of rockDefs) {
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(1, 0), rockMat);
      rock.position.set(bx, this.y(bx, bz) + s * 0.35, bz);
      rock.scale.set(s, s * 0.7, s * 1.15);
      rock.rotation.set(Math.random() * 0.6, Math.random() * 3, Math.random() * 0.4);
      rock.castShadow = this.quality.shadow;
      rock.receiveShadow = true;
      this.scene.add(rock);
    }

    // windsock pole, gives the player a visual wind cue
    const px = x + rx * 8.4 - fx * 0.6, pz = z + rz * 8.4 - fz * 0.6;
    const py = this.y(px, pz);
    this.addBox('static', 0.12, 4.4, 0.12, px, py + 2.2, pz, 0x70685a);
    const sock = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.38, 2.1, 8, 1, true),
      new THREE.MeshStandardMaterial({ color: 0xc96435, roughness: 0.9, side: THREE.DoubleSide })
    );
    sock.position.set(px + 0.9, py + 4.15, pz);
    sock.rotation.z = Math.PI / 2;
    sock.rotation.y = 0.18;
    sock.castShadow = this.quality.shadow;
    this.scene.add(sock);
    this.windsock = sock;

    // loose range card / sandbag clutter in the nest
    this.crate(x - rx * 3.2 - fx * 1.7, z - rz * 3.2 - fz * 1.7, 'nest_ammo');
    this.addBox('static', 2.8, 0.18, 1.3, x - fx * 0.8, y + 0.1, z - fz * 0.8, 0x79684c, 0.12);
  }

  buildScatterProps() {
    // crates near village checkpoint
    this.crate(52, -152);
    this.crate(49, -155);
    this.crate(130, -70);
    this.barrel(47, -160);
    this.barrel(134, -74);
    // forest camp
    this.crate(-262, 78);
    this.barrel(-258, 82);
    // more base props
    for (let i = 0; i < 5; i++) {
      const x = -255 + i * 4.2, z = -90;
      this.crate(x, z);
    }
    // wrecked vehicle / cover
    this.addBox('static', 2.2, 1.5, 4.4, 148, this.y(148, 60) + 0.8, 60, 0x41453c, 0.9);
    this.addBox('static', 2.0, 0.8, 2.2, 148, this.y(148, 60) + 1.7, 61, 0x3a3f36, 0.9);
    this.addCollider(148, this.y(148, 60) + 1, 60, 3.5, 2.4, 4.5);
  }

  /* ---------------------------------------------------------------- weather */
  buildWeather() {
    const qualityScale = this.quality.particle;
    if (this.weather === 'rain') {
      const count = Math.floor(900 * qualityScale);
      const pos = new Float32Array(count * 6);
      this.rainSpeeds = new Float32Array(count);
      for (let i = 0; i < count; i++) {
        const x = (Math.random() - 0.5) * 90, y = Math.random() * 45, z = (Math.random() - 0.5) * 90;
        pos[i * 6] = x; pos[i * 6 + 1] = y; pos[i * 6 + 2] = z;
        pos[i * 6 + 3] = x + 0.06; pos[i * 6 + 4] = y - 1.4; pos[i * 6 + 5] = z + 0.02;
        this.rainSpeeds[i] = 26 + Math.random() * 16;
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      this.rain = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xa8bdcf, transparent: true, opacity: 0.34, depthWrite: false }));
      this.rain.frustumCulled = false;
      this.scene.add(this.rain);
    } else if (this.weather === 'snow') {
      const count = Math.floor(1300 * qualityScale);
      const pos = new Float32Array(count * 3);
      this.snowSpeeds = new Float32Array(count);
      this.snowDrift = new Float32Array(count);
      for (let i = 0; i < count; i++) {
        pos[i * 3] = (Math.random() - 0.5) * 80;
        pos[i * 3 + 1] = Math.random() * 40;
        pos[i * 3 + 2] = (Math.random() - 0.5) * 80;
        this.snowSpeeds[i] = 1.4 + Math.random() * 2.2;
        this.snowDrift[i] = Math.random() * 6;
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      this.snowTex = makeCanvasTexture(32, (ctx, s) => {
        const grad = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
        grad.addColorStop(0, 'rgba(255,255,255,1)');
        grad.addColorStop(0.5, 'rgba(255,255,255,0.7)');
        grad.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = grad; ctx.fillRect(0, 0, s, s);
      }, 1, 1, { srgb: false });
      this.snow = new THREE.Points(g, new THREE.PointsMaterial({ map: this.snowTex, size: 0.5, transparent: true, opacity: 0.85, depthWrite: false, color: 0xe7eff7 }));
      this.snow.frustumCulled = false;
      this.scene.add(this.snow);
    }
  }

  /* ------------------------------------------------------------ extraction */
  createBeacon(pos) {
    const group = new THREE.Group();
    const y = this.y(pos.x, pos.z);
    const beamGeo = new THREE.CylinderGeometry(0.4, 0.4, 70, 8, 1, true);
    const beamMat = new THREE.MeshBasicMaterial({ color: 0x52e08a, transparent: true, opacity: 0.26, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.position.set(pos.x, y + 35, pos.z);
    group.add(beam);
    const ring = new THREE.Mesh(new THREE.RingGeometry(3.5, 4.2, 28), new THREE.MeshBasicMaterial({ color: 0x7dffa8, transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(pos.x, y + 0.15, pos.z);
    group.add(ring);
    group.visible = false;
    this.scene.add(group);
    this.beacon = { group, beam, ring, y };
    return group;
  }

  setBeaconVisible(v) { if (this.beacon) this.beacon.group.visible = v; }

  /* ------------------------------------------------------------------ final */
  finalize() {
    this.glowMat = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
    this.staticMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0.05 });
    this.batchMeshes = this.batches.build(this.scene, { static: this.staticMat, glow: this.glowMat }, true);
    if (this.lighting === 'night' || this.lighting === 'dusk') {
      this.glowMat.color.setScalar(1.15);
    }
  }

  addBoundaryCliffs() {
    // invisible wall so the player can't leave the bowl
    const r = 445;
    for (let i = 0; i < 32; i++) {
      const a = i / 32 * Math.PI * 2;
      this.addCollider(Math.cos(a) * r, 40, Math.sin(a) * r, 40, 80, 40);
    }
  }

  /* ------------------------------------------------------------- raycasting */
  raycastStatic(origin, dir, maxDist) {
    let best = { dist: maxDist, hit: false, type: null, obj: null, point: null };
    for (const c of this.colliders) {
      if (!c.alive) continue;
      const t = lineAABB(origin, dir, maxDist, c.box);
      if (t >= 0 && t < best.dist) {
        best = { dist: t, hit: true, type: c.destructibleId ? 'destructible' : 'world', obj: c, point: origin.clone().addScaledVector(dir, t) };
      }
    }
    return best;
  }

  terrainHit(origin, dir, maxDist) {
    let prev = origin;
    let d = 0;
    let step = 1.5;
    while (d < maxDist) {
      d = Math.min(d + step, maxDist);
      const p = origin.clone().addScaledVector(dir, d);
      const h = terrainHeight(p.x, p.z);
      if (p.y <= h) {
        // refine
        let lo = Math.max(0, d - step), hi = d;
        for (let i = 0; i < 8; i++) {
          const mid = (lo + hi) / 2;
          const mp = origin.clone().addScaledVector(dir, mid);
          if (mp.y <= terrainHeight(mp.x, mp.z)) hi = mid; else lo = mid;
        }
        const fp = origin.clone().addScaledVector(dir, hi);
        return { hit: true, dist: hi, point: fp };
      }
      step = Math.min(12, 1.2 + d * 0.02);
    }
    return { hit: false, dist: maxDist };
  }

  hasLineOfSight(a, b) {
    const dir = b.clone().sub(a);
    const dist = dir.length();
    if (dist < 0.01) return true;
    dir.normalize();
    const worldHit = this.raycastStatic(a, dir, dist);
    if (worldHit.hit && worldHit.dist < dist - 0.4) return false;
    // sample terrain
    const steps = Math.min(60, Math.max(8, Math.floor(dist / 12)));
    for (let i = 1; i < steps; i++) {
      const t = (i / steps) * dist;
      const p = a.clone().addScaledVector(dir, t);
      if (p.y < terrainHeight(p.x, p.z) + 0.3) return false;
    }
    return true;
  }

  damageDestructible(id, dmg, point) {
    const d = this.destructibles.get(id);
    if (!d || !d.alive) return null;
    d.hp -= dmg;
    if (d.hp <= 0) {
      this.explodeDestructible(d, point);
      return { destroyed: true, obj: d };
    }
    return { destroyed: false, obj: d };
  }

  explodeDestructible(d, point) {
    d.alive = false;
    d.mesh.visible = false;
    this.colliders.forEach(c => { if (c.destructibleId === d.id) c.alive = false; });
    d.explosionPos = point ? point.clone() : d.pos.clone();
    d.exploded = true;
  }

  /* ----------------------------------------------------------------- update */
  update(dt, camera, playerPos) {
    this.time += dt;
    if (this.sun && playerPos) {
      const dir = this.lightPreset.sunDir;
      this.sun.position.set(playerPos.x + dir[0] * 280, Math.max(20, playerPos.y + dir[1] * 280), playerPos.z + dir[2] * 280);
      this.sun.target.position.set(playerPos.x, playerPos.y, playerPos.z);
      this.sun.target.updateMatrixWorld();
    }
    if (this.sky) this.sky.position.copy(camera.position);
    if (this.sky?.material?.uniforms?.time) this.sky.material.uniforms.time.value = this.time;
    if (this.stars) this.stars.position.copy(camera.position);

    if (this.rain) {
      const pos = this.rain.geometry.attributes.position;
      const arr = pos.array;
      const n = this.rainSpeeds.length;
      for (let i = 0; i < n; i++) {
        const speed = this.rainSpeeds[i] * dt;
        arr[i * 6 + 1] -= speed;
        arr[i * 6 + 4] -= speed;
        arr[i * 6] += dt * 5.2; arr[i * 6 + 3] += dt * 5.2;
        if (arr[i * 6 + 1] < -2) {
          const x = camera.position.x + (Math.random() - 0.5) * 80;
          const z = camera.position.z + (Math.random() - 0.5) * 80;
          const y = camera.position.y + 30 + Math.random() * 15;
          arr[i * 6] = x; arr[i * 6 + 1] = y; arr[i * 6 + 2] = z;
          arr[i * 6 + 3] = x + 0.05; arr[i * 6 + 4] = y - 1.3; arr[i * 6 + 5] = z;
        }
      }
      pos.needsUpdate = true;
    }
    if (this.snow) {
      const pos = this.snow.geometry.attributes.position;
      const arr = pos.array;
      for (let i = 0; i < this.snowSpeeds.length; i++) {
        arr[i * 3 + 1] -= this.snowSpeeds[i] * dt;
        arr[i * 3] += Math.sin(this.time * 0.8 + this.snowDrift[i]) * dt * 0.5 + dt * 0.8;
        if (arr[i * 3 + 1] < camera.position.y - 15) {
          arr[i * 3] = camera.position.x + (Math.random() - 0.5) * 70;
          arr[i * 3 + 1] = camera.position.y + 20 + Math.random() * 20;
          arr[i * 3 + 2] = camera.position.z + (Math.random() - 0.5) * 70;
        }
      }
      pos.needsUpdate = true;
    }
    if (this.radarDish) this.radarDish.rotation.z += dt * 0.25;
    this.aaRotors.forEach((r, i) => { r.rotation.y = Math.sin(this.time * 0.14 + i * 2) * 1.6; });
    if (this.beacon) {
      const p = 0.75 + Math.sin(this.time * 2.4) * 0.25;
      this.beacon.beam.material.opacity = 0.16 + p * 0.14;
      this.beacon.ring.scale.setScalar(0.9 + p * 0.2);
    }
    if (this.fires.length) {
      this.fires.forEach((f, i) => { f.intensity = 9 + Math.sin(this.time * 9 + i) * 3 + Math.random() * 2; });
    }
  }

  dispose() {
    this.scene.traverse(o => {
      if (o.isMesh || o.isPoints || o.isLineSegments) {
        o.geometry?.dispose?.();
        if (Array.isArray(o.material)) o.material.forEach(m => m.dispose?.());
        else o.material?.dispose?.();
      }
    });
  }
}
