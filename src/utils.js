import * as THREE from 'three';

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
export const damp = (a, b, lambda, dt) => lerp(a, b, 1 - Math.exp(-lambda * dt));
export const TAU = Math.PI * 2;

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* Deterministic 2D value noise */
function hash2(x, y) {
  let h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return h - Math.floor(h);
}
export function noise2(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi), b = hash2(xi + 1, yi), c = hash2(xi, yi + 1), d = hash2(xi + 1, yi + 1);
  return lerp(lerp(a, b, u), lerp(c, d, u), v) * 2 - 1;
}
export function fbm(x, y, oct = 4) {
  let sum = 0, amp = 0.5, freq = 1;
  for (let i = 0; i < oct; i++) {
    sum += noise2(x * freq, y * freq) * amp;
    freq *= 2.03; amp *= 0.5;
  }
  return sum;
}

function plateau(h, x, z, cx, cz, radius, target, blend = 48) {
  const d = Math.hypot(x - cx, z - cz);
  const w = 1 - smoothstep(radius, radius + blend, d);
  return lerp(h, target, w * 0.92);
}

export function terrainHeight(x, z) {
  let h = fbm(x * 0.0042 + 11.3, z * 0.0042 + 4.7, 4) * 10;
  h += fbm(x * 0.014 + 2.2, z * 0.014 + 8.8, 3) * 2.0;
  h += noise2(x * 0.05, z * 0.05) * 0.35;

  const edge = Math.max(0, Math.max(Math.abs(x), Math.abs(z)) - 285);
  const ridge = Math.pow(edge / 165, 1.7);
  if (ridge > 0) {
    const n = 0.55 + 0.55 * fbm(x * 0.008 + 7, z * 0.008 + 3, 3);
    h += ridge * 105 * n;
  }
  h = plateau(h, x, z, 65, -70, 105, 2.2, 40);
  h = plateau(h, x, z, -185, -165, 125, 4.2, 55);
  h = plateau(h, x, z, -270, 95, 65, 5.4, 30);
  h = plateau(h, x, z, 195, -110, 45, 3.8, 25);
  h = plateau(h, x, z, 0, 355, 60, 10.5, 40);
  return h;
}

export function terrainNormal(x, z) {
  const e = 1.2;
  const hL = terrainHeight(x - e, z), hR = terrainHeight(x + e, z);
  const hD = terrainHeight(x, z - e), hU = terrainHeight(x, z + e);
  return new THREE.Vector3(hL - hR, 2 * e, hD - hU).normalize();
}

export function makeCanvasTexture(size, draw, repeatX = 1, repeatY = 1, { srgb = true, aniso = 4 } = {}) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  draw(ctx, size);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = aniso;
  return tex;
}

export function lineAABB(p0, dir, len, box) {
  // returns t in [0,len] or -1
  let tmin = 0, tmax = len;
  for (const axis of ['x', 'y', 'z']) {
    const d = dir[axis];
    const o = p0[axis];
    if (Math.abs(d) < 1e-8) {
      if (o < box.min[axis] || o > box.max[axis]) return -1;
    } else {
      let t1 = (box.min[axis] - o) / d;
      let t2 = (box.max[axis] - o) / d;
      if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
      tmin = Math.max(tmin, t1);
      tmax = Math.min(tmax, t2);
      if (tmin > tmax) return -1;
    }
  }
  return tmin;
}

export function segmentSphere(p0, p1, center, radius) {
  const dx = p1.x - p0.x, dy = p1.y - p0.y, dz = p1.z - p0.z;
  const fx = p0.x - center.x, fy = p0.y - center.y, fz = p0.z - center.z;
  const a = dx * dx + dy * dy + dz * dz;
  const b = 2 * (fx * dx + fy * dy + fz * dz);
  const c = fx * fx + fy * fy + fz * fz - radius * radius;
  let disc = b * b - 4 * a * c;
  if (disc < 0) return -1;
  disc = Math.sqrt(disc);
  const t1 = (-b - disc) / (2 * a);
  const t2 = (-b + disc) / (2 * a);
  if (t1 >= 0 && t1 <= 1) return t1;
  if (t2 >= 0 && t2 <= 1) return t2;
  return -1;
}

export function formatDistance(m) {
  if (m >= 1000) return (m / 1000).toFixed(2) + ' km';
  return Math.round(m) + ' m';
}

export function fmtTime(sec) {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function bearingDeg(dx, dz) {
  // North = -Z, East = +X
  let deg = Math.atan2(dx, -dz) * 180 / Math.PI;
  return (deg + 360) % 360;
}
export function compassLetter(deg) {
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return dirs[Math.round(((deg % 360) + 360) % 360 / 45) % 8];
}

export function loadSave() {
  try {
    return JSON.parse(localStorage.getItem('ironveil_save_v1') || 'null');
  } catch { return null; }
}
export function writeSave(data) {
  try { localStorage.setItem('ironveil_save_v1', JSON.stringify(data)); } catch { /* ignore */ }
}

export function xpForLevel(level) {
  return Math.round(700 * Math.pow(level, 1.28));
}
export function levelFromXp(xp) {
  let lvl = 1;
  while (xp >= xpForLevel(lvl) && lvl < 60) { xp -= xpForLevel(lvl); lvl++; }
  return { level: lvl, into: xp, need: xpForLevel(lvl) };
}

export function disposeObject(obj) {
  obj.traverse?.(o => {
    if (o.geometry) o.geometry.dispose();
    if (o.material) {
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      mats.forEach(m => { if (m.map) m.map.dispose(); m.dispose(); });
    }
  });
}
