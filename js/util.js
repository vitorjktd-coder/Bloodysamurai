/* Bloody Samurai - tiny utility layer (no deps) */
(function () {
  'use strict';
  const BS = (window.BS = window.BS || {});

  const U = (BS.util = {});

  U.TAU = Math.PI * 2;
  U.clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  U.lerp = (a, b, t) => a + (b - a) * t;
  U.invLerp = (a, b, v) => (b - a === 0 ? 0 : U.clamp((v - a) / (b - a), 0, 1));
  U.smooth = (t) => t * t * (3 - 2 * t);
  U.easeOut = (t) => 1 - (1 - t) * (1 - t);
  U.easeIn = (t) => t * t;
  U.easeInOut = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
  U.easeOutBack = (t) => 1 + 2.2 * Math.pow(t - 1, 3) + 1.2 * Math.pow(t - 1, 2);

  U.rand = (a, b) => a + Math.random() * (b - a);
  U.randInt = (a, b) => Math.floor(a + Math.random() * (b - a + 1));
  U.chance = (p) => Math.random() < p;
  U.pick = (arr) => arr[(Math.random() * arr.length) | 0];

  // deterministic PRNG for environment art
  U.mulberry32 = function (seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  U.angLerp = function (a, b, t) {
    let d = ((b - a + Math.PI) % U.TAU) - Math.PI;
    if (d < -Math.PI) d += U.TAU;
    return a + d * t;
  };

  U.rectsOverlap = function (a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  };

  U.makeCanvas = function (w, h) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    return { canvas: c, ctx };
  };

  // Draws each pixel of a w*h canvas from fn(x,y)->cssColor|falsy.
  U.paint = function (w, h, fn) {
    const out = U.makeCanvas(w, h);
    const img = out.ctx.createImageData(w, h);
    const data = img.data;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const col = fn(x, y);
        if (!col) continue;
        const i = (y * w + x) * 4;
        // accept #rgb / #rrggbb (we only use hex in this project)
        let r, g, b;
        if (col.length === 4) {
          r = parseInt(col[1] + col[1], 16);
          g = parseInt(col[2] + col[2], 16);
          b = parseInt(col[3] + col[3], 16);
        } else {
          r = parseInt(col.slice(1, 3), 16);
          g = parseInt(col.slice(3, 5), 16);
          b = parseInt(col.slice(5, 7), 16);
        }
        data[i] = r;
        data[i + 1] = g;
        data[i + 2] = b;
        data[i + 3] = 255;
      }
    }
    out.ctx.putImageData(img, 0, 0);
    return out.canvas;
  };

  // Adds a 1px dark silhouette outline around opaque pixels.
  U.outline = function (canvas, color) {
    const ctx = canvas.getContext('2d');
    const w = canvas.width,
      h = canvas.height;
    const src = ctx.getImageData(0, 0, w, h);
    const d = src.data;
    const mask = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) mask[i] = d[i * 4 + 3] > 24 ? 1 : 0;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const cx = c.getContext('2d');
    const out = cx.createImageData(w, h);
    const o = out.data;
    const rgb = [
      parseInt(color.slice(1, 3), 16),
      parseInt(color.slice(3, 5), 16),
      parseInt(color.slice(5, 7), 16),
    ];
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        if (mask[i]) {
          o[i * 4] = d[i * 4];
          o[i * 4 + 1] = d[i * 4 + 1];
          o[i * 4 + 2] = d[i * 4 + 2];
          o[i * 4 + 3] = d[i * 4 + 3];
        } else {
          let near = false;
          if (x > 0 && mask[i - 1]) near = true;
          else if (x < w - 1 && mask[i + 1]) near = true;
          else if (y > 0 && mask[i - w]) near = true;
          else if (y < h - 1 && mask[i + w]) near = true;
          if (near) {
            o[i * 4] = rgb[0];
            o[i * 4 + 1] = rgb[1];
            o[i * 4 + 2] = rgb[2];
            o[i * 4 + 3] = 255;
          }
        }
      }
    }
    cx.putImageData(out, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(c, 0, 0);
    return canvas;
  };

  U.roundRectPx = function (ctx, x, y, w, h, color) {
    ctx.fillStyle = color;
    ctx.fillRect(x + 1, y, Math.max(0, w - 2), 1);
    ctx.fillRect(x, y + 1, w, Math.max(0, h - 2));
    ctx.fillRect(x + 1, y + h - 1, Math.max(0, w - 2), 1);
  };

  // tiny seeded noise for texture
  U.hash2 = function (x, y, seed) {
    let h = x * 374761393 + y * 668265263 + seed * 1442695040;
    h = (h ^ (h >>> 13)) * 1274126177;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
})();
