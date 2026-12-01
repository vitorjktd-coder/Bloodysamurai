/* Bloody Samurai - procedural pixel art. Everything is generated at boot; no assets. */
(function () {
  'use strict';
  const BS = window.BS;
  const U = BS.util;
  const A = (BS.art = {});

  // ---------------------------------------------------------------- palette
  const P = (A.PAL = {
    ink: '#07070c',
    out: '#0b0a10',
    night: '#101019',
    steelD: '#252a36',
    steel: '#454e61',
    steelHi: '#7d899f',
    steelW: '#c3ccd9',
    goldD: '#5b3f13',
    gold: '#a87c28',
    goldHi: '#e8c463',
    bloodD: '#340409',
    blood: '#7d0c14',
    bloodHi: '#b81c25',
    bloodWet: '#d63a3a',
    skinD: '#5f3a2b',
    skin: '#a87253',
    skinHi: '#d6a17a',
    white: '#d9d2c0',
    bone: '#b9ad91',
    strawD: '#5e4c28',
    straw: '#8f7943',
    strawHi: '#b9a061',
  });

  const PLAYER = {
    armorD: '#2a0b11',
    armor: '#571522',
    armorHi: '#842836',
    rim: '#c05a52',
    clothD: '#121019',
    cloth: '#211d2b',
    clothHi: '#39344a',
    steelD: '#242935',
    steel: '#4a5267',
    steelHi: '#8b97ad',
    goldD: '#5b3f13',
    gold: '#a87c28',
    goldHi: '#e8c463',
    skinD: '#5f3a2b',
    skin: '#a87253',
    skinHi: '#d6a17a',
    eye: '#ff3b36',
    crest: '#d9d2c0',
    crestCore: '#8c1a20',
    trim: '#8f6a2a',
    scarf: '#8f1620',
    scarfHi: '#c33a34',
  };

  const RONIN = {
    armorD: '#1d1b1e',
    armor: '#3a3433',
    armorHi: '#5d534b',
    rim: '#8c6a4e',
    clothD: '#17130f',
    cloth: '#2b241c',
    clothHi: '#453728',
    steelD: '#26272d',
    steel: '#4c4d54',
    steelHi: '#8a8a8e',
    goldD: '#4f3a18',
    gold: '#8a6a2e',
    goldHi: '#c9a459',
    skinD: '#4c2f24',
    skin: '#8a5c43',
    skinHi: '#b98463',
    eye: '#e8b04a',
    crest: '#a99a7c',
    crestCore: '#5b2e1d',
    trim: '#6b512a',
    scarf: '#5a3520',
    scarfHi: '#8a5a34',
  };

  const NINJA = {
    armorD: '#0d1017',
    armor: '#181f2a',
    armorHi: '#2d3748',
    rim: '#4d6a8a',
    clothD: '#080a0e',
    cloth: '#11151c',
    clothHi: '#232c3a',
    steelD: '#2a2f3a',
    steel: '#545d6e',
    steelHi: '#9aa6b8',
    goldD: '#3e3a2e',
    gold: '#6f6752',
    goldHi: '#a89a76',
    skinD: '#4c2f24',
    skin: '#8a5c43',
    skinHi: '#b98463',
    eye: '#ff3b36',
    crest: '#cfc9b8',
    crestCore: '#7d0c14',
    trim: '#49556b',
    scarf: '#5e0f16',
    scarfHi: '#a3222a',
  };

  const ARCHER = {
    armorD: '#141713',
    armor: '#2b3128',
    armorHi: '#454e3c',
    rim: '#7a6a42',
    clothD: '#12140f',
    cloth: '#242a1e',
    clothHi: '#3a4432',
    steelD: '#262a24',
    steel: '#4c5346',
    steelHi: '#8e9782',
    goldD: '#473819',
    gold: '#7f652c',
    goldHi: '#bda055',
    skinD: '#4c2f24',
    skin: '#8a5c43',
    skinHi: '#b98463',
    eye: '#e8b04a',
    crest: '#a99a7c',
    crestCore: '#5b2e1d',
    trim: '#5e5227',
    scarf: '#3f3c22',
    scarfHi: '#6b6434',
  };

  const BRUTE = {
    armorD: '#241715',
    armor: '#4a2b22',
    armorHi: '#74452f',
    rim: '#b06a45',
    clothD: '#15100d',
    cloth: '#2a1f18',
    clothHi: '#46352a',
    steelD: '#26272c',
    steel: '#4b4c53',
    steelHi: '#8a8b90',
    goldD: '#4f3a18',
    gold: '#8a6a2e',
    goldHi: '#c9a459',
    skinD: '#5a3325',
    skin: '#9c6344',
    skinHi: '#cb9066',
    eye: '#ffcf5a',
    crest: '#b6a98a',
    crestCore: '#5b2e1d',
    trim: '#6b512a',
    scarf: '#4a2418',
    scarfHi: '#7a4028',
  };

  const BOSS = {
    armorD: '#120e12',
    armor: '#26181c',
    armorHi: '#3e2825',
    rim: '#b0603c',
    clothD: '#090809',
    cloth: '#171114',
    clothHi: '#2c2024',
    steelD: '#23222a',
    steel: '#4a4650',
    steelHi: '#948a96',
    goldD: '#5b3f13',
    gold: '#b0862e',
    goldHi: '#f0d076',
    skinD: '#5d1714',
    skin: '#9c2820',
    skinHi: '#d1503a',
    eye: '#ffd34a',
    crest: '#e8c463',
    crestCore: '#8c1a20',
    trim: '#b0862e',
    scarf: '#5e0f16',
    scarfHi: '#a3222a',
  };

  // ---------------------------------------------------------------- raster helpers
  function polyPx(ctx, pts, col) {
    let minY = 1e9,
      maxY = -1e9;
    for (let i = 0; i < pts.length; i += 2) {
      minY = Math.min(minY, pts[i + 1]);
      maxY = Math.max(maxY, pts[i + 1]);
    }
    ctx.fillStyle = col;
    for (let y = Math.floor(minY); y <= Math.ceil(maxY); y++) {
      const xs = [];
      for (let i = 0; i < pts.length; i += 2) {
        const x1 = pts[i],
          y1 = pts[i + 1];
        const j = (i + 2) % pts.length;
        const x2 = pts[j],
          y2 = pts[j + 1];
        if (y1 === y2) continue;
        if ((y >= y1 && y < y2) || (y >= y2 && y < y1)) {
          xs.push(x1 + ((y - y1) / (y2 - y1)) * (x2 - x1));
        }
      }
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const x0 = Math.round(xs[k]);
        const x1 = Math.round(xs[k + 1]);
        if (x1 > x0) ctx.fillRect(x0, y, x1 - x0, 1);
      }
    }
  }

  function ellipsePx(ctx, cx, cy, rx, ry, col) {
    ctx.fillStyle = col;
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
      const dy = (y - cy) / ry;
      if (Math.abs(dy) > 1) continue;
      const w = Math.sqrt(1 - dy * dy) * rx;
      const x0 = Math.round(cx - w);
      const x1 = Math.round(cx + w);
      if (x1 > x0) ctx.fillRect(x0, y, x1 - x0, 1);
    }
  }

  function linePx(ctx, x0, y0, x1, y1, col, th) {
    th = th || 1;
    x0 = Math.round(x0);
    y0 = Math.round(y0);
    x1 = Math.round(x1);
    y1 = Math.round(y1);
    ctx.fillStyle = col;
    const dx = Math.abs(x1 - x0),
      dy = Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1,
      sy = y0 < y1 ? 1 : -1;
    let err = dx - dy;
    const o = Math.floor(th / 2);
    for (;;) {
      ctx.fillRect(x0 - o, y0 - o, th, th);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 > -dy) {
        err -= dy;
        x0 += sx;
      }
      if (e2 < dx) {
        err += dx;
        y0 += sy;
      }
    }
  }

  function shade(c, f) {
    const r = Math.round(parseInt(c.slice(1, 3), 16) * f);
    const g = Math.round(parseInt(c.slice(3, 5), 16) * f);
    const b = Math.round(parseInt(c.slice(5, 7), 16) * f);
    return '#' + [r, g, b].map((v) => U.clamp(v, 0, 255).toString(16).padStart(2, '0')).join('');
  }

  A.shade = shade;

  // ---------------------------------------------------------------- pixel font (5x7)
  const FONT = {
    A: '01110 10001 10001 11111 10001 10001 10001',
    B: '11110 10001 10001 11110 10001 10001 11110',
    C: '01110 10001 10000 10000 10000 10001 01110',
    D: '11110 10001 10001 10001 10001 10001 11110',
    E: '11111 10000 10000 11110 10000 10000 11111',
    F: '11111 10000 10000 11110 10000 10000 10000',
    G: '01110 10001 10000 10111 10001 10001 01111',
    H: '10001 10001 10001 11111 10001 10001 10001',
    I: '11111 00100 00100 00100 00100 00100 11111',
    J: '00111 00010 00010 00010 00010 10010 01100',
    K: '10001 10010 10100 11000 10100 10010 10001',
    L: '10000 10000 10000 10000 10000 10000 11111',
    M: '10001 11011 10101 10101 10001 10001 10001',
    N: '10001 11001 10101 10011 10001 10001 10001',
    O: '01110 10001 10001 10001 10001 10001 01110',
    P: '11110 10001 10001 11110 10000 10000 10000',
    Q: '01110 10001 10001 10001 10101 10010 01101',
    R: '11110 10001 10001 11110 10100 10010 10001',
    S: '01111 10000 10000 01110 00001 00001 11110',
    T: '11111 00100 00100 00100 00100 00100 00100',
    U: '10001 10001 10001 10001 10001 10001 01110',
    V: '10001 10001 10001 10001 10001 01010 00100',
    W: '10001 10001 10001 10101 10101 11011 10001',
    X: '10001 10001 01010 00100 01010 10001 10001',
    Y: '10001 10001 01010 00100 00100 00100 00100',
    Z: '11111 00001 00010 00100 01000 10000 11111',
    '0': '01110 10001 10011 10101 11001 10001 01110',
    '1': '00100 01100 00100 00100 00100 00100 01110',
    '2': '01110 10001 00001 00010 00100 01000 11111',
    '3': '11110 00001 00001 01110 00001 00001 11110',
    '4': '00010 00110 01010 10010 11111 00010 00010',
    '5': '11111 10000 11110 00001 00001 10001 01110',
    '6': '01110 10000 10000 11110 10001 10001 01110',
    '7': '11111 00001 00010 00100 01000 01000 01000',
    '8': '01110 10001 10001 01110 10001 10001 01110',
    '9': '01110 10001 10001 01111 00001 00001 01110',
    '.': '00000 00000 00000 00000 00000 01100 01100',
    ',': '00000 00000 00000 00000 00110 00110 01100',
    ':': '00000 01100 01100 00000 01100 01100 00000',
    '!': '00100 00100 00100 00100 00100 00000 00100',
    '?': '01110 10001 00001 00010 00100 00000 00100',
    "'": '00100 00100 00000 00000 00000 00000 00000',
    '-': '00000 00000 00000 11111 00000 00000 00000',
    '+': '00000 00100 00100 11111 00100 00100 00000',
    '/': '00001 00010 00010 00100 01000 01000 10000',
    '%': '11001 11010 00010 00100 01000 01011 10011',
    '(': '00010 00100 01000 01000 01000 00100 00010',
    ')': '01000 00100 00010 00010 00010 00100 01000',
    '[': '01110 01000 01000 01000 01000 01000 01110',
    ']': '01110 00010 00010 00010 00010 00010 01110',
    '<': '00010 00100 01000 10000 01000 00100 00010',
    '>': '01000 00100 00010 00001 00010 00100 01000',
    '=': '00000 00000 11111 00000 11111 00000 00000',
    ' ': '00000 00000 00000 00000 00000 00000 00000',
    '|': '00100 00100 00100 00100 00100 00100 00100',
    '*': '00000 10101 01110 11111 01110 10101 00000',
  };

  const GLYPH_ORDER = Object.keys(FONT);
  const atlasCache = new Map();

  function getAtlas(color) {
    let c = atlasCache.get(color);
    if (c) return c;
    const cell = 6;
    const canvas = document.createElement('canvas');
    canvas.width = cell * GLYPH_ORDER.length;
    canvas.height = 8;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = color;
    GLYPH_ORDER.forEach((ch, gi) => {
      const rows = FONT[ch].split(' ');
      for (let y = 0; y < 7; y++) {
        for (let x = 0; x < 5; x++) {
          if (rows[y][x] === '1') ctx.fillRect(gi * cell + x, y, 1, 1);
        }
      }
    });
    atlasCache.set(color, canvas);
    return canvas;
  }

  A.textWidth = function (str, scale) {
    return str.length * 6 * (scale || 1) - (scale || 1);
  };

  A.drawText = function (ctx, str, x, y, scale, color, align, shadow) {
    scale = scale || 1;
    str = String(str).toUpperCase();
    const w = A.textWidth(str, scale);
    if (align === 'center') x -= Math.round(w / 2);
    else if (align === 'right') x -= w;
    x = Math.round(x);
    y = Math.round(y);
    if (shadow !== false) {
      const sc = shadow || '#07070c';
      drawAtlas(ctx, str, x + scale, y + scale, scale, sc);
    }
    drawAtlas(ctx, str, x, y, scale, color);
    return w;
  };

  function drawAtlas(ctx, str, x, y, scale, color) {
    const atlas = getAtlas(color);
    for (let i = 0; i < str.length; i++) {
      const gi = GLYPH_ORDER.indexOf(str[i]);
      if (gi < 0 || str[i] === ' ') continue;
      ctx.drawImage(atlas, gi * 6, 0, 5, 7, x + i * 6 * scale, y, 5 * scale, 7 * scale);
    }
  }

  A.drawTextOutlined = function (ctx, str, x, y, scale, color, align, outline) {
    outline = outline || '#07070c';
    str = String(str).toUpperCase();
    const w = A.textWidth(str, scale);
    if (align === 'center') x -= Math.round(w / 2);
    else if (align === 'right') x -= w;
    const atlas = getAtlas(outline);
    const off = scale;
    for (let ox = -off; ox <= off; ox += off) {
      for (let oy = -off; oy <= off; oy += off) {
        if (!ox && !oy) continue;
        for (let i = 0; i < str.length; i++) {
          const gi = GLYPH_ORDER.indexOf(str[i]);
          if (gi < 0 || str[i] === ' ') continue;
          ctx.drawImage(atlas, gi * 6, 0, 5, 7, x + i * 6 * scale + ox, y + oy, 5 * scale, 7 * scale);
        }
      }
    }
    drawAtlas(ctx, str, x, y, scale, color);
    return w;
  };

  // ---------------------------------------------------------------- character parts
  function makeHead(o, kind) {
    const w = 64,
      h = 42,
      cx = 32;
    const strawD = o.strawD || P.strawD;
    const straw = o.straw || P.straw;
    const strawHi = o.strawHi || P.strawHi;
    const ivory = o.crest || P.white;
    const canvas = U.paint(w, h, (x, y) => {
      // ================= ONI (boss) =================
      if (kind === 'oni') {
        if (y >= 10 && y <= 34) {
          const half = y < 24 ? 8.8 : 8.8 - (y - 24) * 0.35;
          if (Math.abs(x - cx) <= half) {
            if (y <= 12) return o.steelD;
            if (y >= 15 && y <= 18) {
              if (x >= cx + 2 && x <= cx + 7) {
                if (y === 16) return '#fff3c0';
                return o.eye;
              }
              if (x >= cx - 7 && x <= cx - 2) {
                if (y === 16) return o.eye;
                return '#2a0a08';
              }
            }
            if (y >= 21 && y <= 28) {
              const mw = y < 24 ? 7 : 6;
              if (Math.abs(x - cx) <= mw) {
                if (y === 21) return '#330d0c';
                if (y === 22 || y === 23) {
                  if (x % 3 === 0) return '#e8d9b0';
                  return '#521010';
                }
                if (y === 24) return '#2a0807';
                return '#1e0605';
              }
            }
            if (y === 14) return '#7a1a14';
            if (x > cx + 5) return o.skinHi;
            if (x < cx - 6) return o.skinD;
            if (y > 30) return o.skinD;
            if ((x * 3 + y) % 19 === 0) return o.skinD;
            return o.skin;
          }
        }
        if (y >= 9 && y <= 12 && Math.abs(x - cx) <= 9.5) {
          if (y === 9) return o.steelHi;
          if (y === 12) return o.goldD;
          return o.steel;
        }
        return null;
      }

      // ================= BARE (brute) =================
      if (kind === 'bare') {
        if (y >= 2 && y <= 33) {
          let hw = 8.8;
          if (y < 8) hw = 6 + (y - 2) * 0.5;
          if (y > 28) hw = 8.8 - (y - 28) * 0.7;
          if (Math.abs(x - cx) <= hw) {
            if (y >= 6 && y <= 9) {
              if (y === 6) return o.trim;
              if (y === 9) return o.clothD;
              return o.armorD;
            }
            if (y >= 15 && y <= 18) {
              if (x >= cx + 2 && x <= cx + 7) return y === 16 ? '#ffe9b0' : '#1a0e0a';
              if (x >= cx - 7 && x <= cx - 2) return '#1a0e0a';
            }
            if (y >= 22 && y <= 30) {
              if (Math.abs(x - cx) <= 6 + (y - 22) * 0.4) {
                if (y === 22) return o.skinD;
                if ((x + y) % 3 === 0) return '#2a1a14';
                return '#1c1210';
              }
            }
            if (y === 12) return o.skinD;
            if (x === cx - 5 && y >= 10 && y <= 22) return '#5b231c';
            if (x > cx + 4) return o.skinHi;
            if (x < cx - 5) return o.skinD;
            return o.skin;
          }
        }
        if (y >= 0 && y <= 6 && Math.abs(x - (cx + 1)) <= 2.2) {
          if (y <= 2) return '#17100d';
          return o.clothD;
        }
        return null;
      }

      // ================= STRAW HAT =================
      if (kind === 'straw') {
        if (y >= 13 && y <= 33) {
          const half = y < 20 ? 7.3 : 7.3 - (y - 20) * 0.1;
          if (Math.abs(x - cx) <= half) {
            if (y <= 15) return o.clothD;
            if (y >= 16 && y <= 18) {
              if (x >= cx + 1 && x <= cx + 7) return y === 17 ? '#ffe8b0' : o.eye;
              if (x >= cx - 7 && x <= cx - 2) return '#1d130e';
            }
            if (y >= 20 && y <= 26) {
              if (Math.abs(x - cx) <= 5.5) {
                if (y <= 21) return o.skinD;
                if (y === 22 || y === 23) {
                  return x === cx - 3 || x === cx + 1 ? ivory : '#3a1e16';
                }
                return '#241713';
              }
            }
            if (y >= 30) return o.clothD;
            if (x > cx + 3) return '#c9ad86';
            if (x < cx - 4) return '#8d7458';
            return '#b39673';
          }
        }
        if (y <= 15) {
          const hw = 3.5 + y * 1.9;
          if (Math.abs(x - cx) <= hw) {
            if (y >= 14) return y === 14 ? strawD : x % 4 === 0 ? strawD : straw;
            if (y >= 11) {
              if (Math.abs(x - cx) > hw - 2) return strawD;
              return x % 3 === 0 ? strawHi : straw;
            }
            if ((y + Math.floor(Math.abs(x - cx) / 3)) % 3 === 0) return strawD;
            if (x > cx + 2) return strawHi;
            if (x < cx - 3) return strawD;
            return straw;
          }
        }
        return null;
      }

      // ================= NINJA HOOD =================
      if (kind === 'hood') {
        if (y >= 1 && y <= 35) {
          let hw = 8.6;
          if (y < 8) hw = 5.5 + (y - 1) * 0.6;
          if (y > 26) hw = 8.6 - (y - 26) * 0.35;
          if (Math.abs(x - cx) <= hw) {
            if (y >= 14 && y <= 25 && Math.abs(x - cx) <= 7.2) {
              if (y <= 15) return o.clothD;
              if (y === 16 || y === 17) {
                if (x >= cx + 1 && x <= cx + 7) {
                  if (x === cx + 5) return '#fff2e2';
                  return o.eye;
                }
                if (x >= cx - 7 && x <= cx - 3) return '#171d26';
                return '#c9c2b0';
              }
              if (y >= 18 && y <= 20 && x >= cx + 1 && x <= cx + 7) return '#a79f8e';
              if (y >= 22 && y <= 24) return '#8f8778';
              return '#c9c2b0';
            }
            if (y >= 7 && y <= 10) {
              if (y === 10) return o.clothD;
              return o.scarf;
            }
            if (y === 8 && x > cx + 4) return o.scarfHi;
            const fold = (x * 2 + y * 3) % 9 === 0;
            if (fold) return o.clothHi;
            if (x > cx + 5) return o.clothHi;
            if (x < cx - 6) return o.clothD;
            return o.cloth;
          }
        }
        if (y >= 9 && y <= 32 && x >= cx - 28 && x <= cx - 21) {
          return x < cx - 24 ? o.clothD : o.scarf;
        }
        return null;
      }

      // ================= KABUTO + MENPO =================
      if (y >= 1 && y <= 14) {
        let hw = 9.4;
        if (y < 5) hw = 6.2 + (y - 1) * 0.8;
        if (y === 14) hw = 8.8;
        if (Math.abs(x - cx) <= hw) {
          if (y <= 2) return o.steelHi;
          if (y === 5 || y === 9) return o.steelD;
          if (y === 6) return o.steelHi;
          if (x === cx - 6 || x === cx + 6) return o.steelD;
          if (x > cx + 5) return o.steelHi;
          if (x < cx - 6) return o.steelD;
          if ((x === cx - 3 || x === cx + 3) && (y === 7 || y === 11)) return o.goldHi;
          return o.steel;
        }
      }
      if (y >= 13 && y <= 16) {
        const right = cx + 2 + (y - 13) * 7;
        if (x >= cx - 13 && x <= Math.min(w - 1, right)) {
          if (y === 13) return o.steelHi;
          if (y === 16) return o.steelD;
          return x > cx + 6 ? o.steelHi : o.steel;
        }
      }
      if (y >= 9 && y <= 21 && x >= cx - 18 && x <= cx - 11) {
        if (y % 4 === 0) return o.trim;
        if (x <= cx - 17) return o.steelD;
        return y < 15 ? o.armor : o.armorD;
      }
      if (y >= 15 && y <= 34) {
        const half = 8.6 - (y - 15) * 0.12;
        if (Math.abs(x - cx) <= half) {
          if (y === 15) return o.steelHi;
          if (y >= 16 && y <= 19) {
            if (x >= cx + 1 && x <= cx + 8) {
              if (y === 17) return o.eye;
              if (y === 18) return x === cx + 6 ? '#fff4e6' : '#b81414';
              return '#2a1010';
            }
            if (x >= cx - 8 && x <= cx - 2) {
              if (y === 18) return '#1a0c0a';
              return '#241b16';
            }
            return '#2b211b';
          }
          if (y >= 20 && y <= 23 && x >= cx + 1 && x <= cx + 3) return o.steelHi;
          if (y >= 20 && y <= 23) {
            if (x === cx - 5 || x === cx + 5) return '#8f8676';
            return x > cx + 2 ? ivory : '#b8ae97';
          }
          if (y >= 24 && y <= 29) {
            if (Math.abs(x - cx) <= 5.5) {
              if (y <= 26) {
                if (x === cx - 4 || x === cx || x === cx + 4) return ivory;
                return '#2b0c0e';
              }
              if (y === 27) return '#4a1112';
              if (y === 28) return ivory;
              return '#1c1412';
            }
          }
          if (y === 30) return o.steelD;
          if (y === 31) return o.steel;
          if (x > cx + 5) return ivory;
          if (x < cx - 6) return '#9c927e';
          return ivory;
        }
      }
      if (y >= 31 && y <= 40 && Math.abs(x - cx) <= 5) return o.steelD;
      // ---- neck guard / mane behind the head
      if (kind !== 'bare') {
        const top = kind === 'oni' ? 8 : 24;
        if (y >= top && y <= 38) {
          const span = kind === 'oni' ? 13.5 - (y - 8) * 0.12 : 6 + (y - 24) * 0.5;
          if (Math.abs(x - cx) <= span) {
            if (kind === 'oni') {
              if ((x * 5 + y * 7) % 13 === 0) return o.armorHi;
              if (y < 14) return o.clothD;
              return o.cloth;
            }
            if (y >= 36) return o.clothD;
            const lame = (y - 24) % 3;
            if (lame === 0) return o.armorD;
            if (lame === 1) return o.steelD;
            if (x > cx + 8) return o.rim;
            return o.armorD;
          }
        }
      }

      return null;
    });

    if (kind === 'kabuto') {
      const ctx = canvas.getContext('2d');
      // kuwagata (golden V crest)
      const horns = [
        [cx - 3, 9, cx - 10, 2, cx - 12, -1],
        [cx + 3, 9, cx + 10, 2, cx + 12, -1],
      ];
      for (const hn of horns) {
        ctx.strokeStyle = '#5b3f13';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(hn[0], hn[1]);
        ctx.quadraticCurveTo(hn[2], hn[3], hn[4], hn[5]);
        ctx.stroke();
        ctx.strokeStyle = '#e8c463';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(hn[0], hn[1] + 1);
        ctx.quadraticCurveTo(hn[2], hn[3] + 1, hn[4], hn[5]);
        ctx.stroke();
      }
      ctx.fillStyle = '#e8c463';
      ctx.fillRect(cx - 3, 8, 6, 2);
      ctx.fillStyle = '#8c1a20';
      ctx.fillRect(cx - 1, 8, 2, 2);
    }

    if (kind === 'oni') {
      const ctx = canvas.getContext('2d');
      const horns = [
        [cx - 9, 15, cx - 15, 6, cx - 10, 0],
        [cx + 9, 15, cx + 15, 6, cx + 10, 0],
      ];
      for (const hn of horns) {
        ctx.strokeStyle = '#d8c8a4';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(hn[0], hn[1]);
        ctx.quadraticCurveTo(hn[2], hn[3], hn[4], hn[5]);
        ctx.stroke();
        ctx.strokeStyle = '#f0e3c4';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(hn[0] - 1, hn[1]);
        ctx.quadraticCurveTo(hn[2] - 1, hn[3], hn[4] - 1, hn[5]);
        ctx.stroke();
      }
    }
    U.outline(canvas, P.out);
    return { c: canvas, ax: cx, ay: 34 };
  }

  function makeTorso(o, variant) {
    const w = 34,
      h = 44,
      cx = 17;
    const canvas = U.paint(w, h, (x, y) => {
      let hw;
      if (y < 6) hw = 13.6 - Math.abs(y - 3) * 0.5;
      else if (y < 17) hw = 13 - (y - 6) * 0.14;
      else if (y < 30) hw = 11.5 - (y - 17) * 0.22;
      else if (y < 36) hw = 9;
      else if (y < 42) hw = 10.4;
      else hw = 8;
      if (Math.abs(x - cx) > hw) return null;

      if (variant === 'bare') {
        if (y < 4) return o.clothD;
        if (y >= 36) {
          if (y === 36 || y === 40) return o.goldD;
          if (y > 41) return o.clothD;
          return (x + y) % 7 === 0 ? o.clothHi : o.cloth;
        }
        if (y >= 5 && y <= 15) {
          // pectorals
          if (y === 5) return o.skinHi;
          if (y >= 12 && y <= 14 && Math.abs(x - cx) <= 9) {
            if (y === 14) return o.skinD;
            if (Math.abs(x - cx) < 2) return o.skinD;
          }
          if (x > cx + 6) return o.skinHi;
          if (x < cx - 6) return o.skinD;
          if ((x + y) % 11 === 0) return o.skinD;
          return o.skin;
        }
        if (y >= 16 && y <= 33) {
          if ((y - 16) % 4 === 0) return o.skinD;
          if (x === cx || x === cx - 1) return o.skinD;
          if (x > cx + 6) return o.skinHi;
          if (x < cx - 7) return o.skinD;
          return o.skin;
        }
        // tattoo + scar
        if (x >= cx - 10 && x <= cx - 4 && y >= 16 && y <= 30) {
          if ((x + y) % 4 === 0 && (x * y) % 3 === 0) return '#2a2c3a';
        }
        if (x === cx - 7 && y >= 8 && y <= 20) return '#6b2a22';
        return o.skin;
      }

      if (y < 4) return o.clothD;
      // under-robe shoulder yoke
      if (y >= 4 && y < 8) {
        if (y === 4) return o.clothHi;
        if (x === 6 || x === 27) return o.trim;
        return o.cloth;
      }
      // belt / obi
      if (y >= 36) {
        if (y === 36) return o.goldD;
        if (y >= 37 && y <= 41) {
          if (x > cx - 2 && x < cx + 3) return y === 39 ? o.goldHi : o.gold;
          if (y === 40) return o.clothHi;
          return (x + y) % 6 === 0 ? o.clothHi : o.cloth;
        }
        return o.clothD;
      }
      // breastplate
      if (y >= 6 && y <= 18 && Math.abs(x - cx) <= 10) {
        const crestX = cx - 5,
          crestY = 11;
        const dcx = x - crestX,
          dcy = y - crestY;
        if (dcx * dcx + dcy * dcy < 12) {
          if (dcx * dcx + dcy * dcy < 4) return o.crestCore;
          return o.crest;
        }
        if (y === 6) return o.armorHi;
        if (y === 18) return o.armorD;
        if (x === cx - 10 || x === cx + 10) return o.armorD;
        if (x === cx + 9) return o.armorHi;
        if (x === cx) return o.armorD;
        if (x > cx + 3) return o.armorHi;
        if (x < cx - 4) return shade(o.armor, 0.82);
        return o.armor;
      }
      // lamellar skirt plates
      const plate = Math.floor((y - 19) / 3);
      const inPlate = (y - 19) % 3;
      if (y >= 19 && y <= 34) {
        if (inPlate === 0) return o.armorD;
        if (inPlate === 1) return x > cx + 4 ? o.armorHi : o.armor;
        if ((x + plate * 4) % 9 === 0) return o.trim;
        if (x > cx + hw - 2) return o.rim;
        return x < cx - 4 ? shade(o.armor, 0.85) : o.armor;
      }
      // side straps
      if ((x === cx - 9 || x === cx + 8) && y >= 6 && y <= 35) return o.clothD;
      // subtle blood
      if (y > 24 && (x * 7 + y * 3) % 61 === 0) return o.bloodD;
      return o.armor;
    });
    U.outline(canvas, P.out);
    return { c: canvas, ax: cx, ay: 41 };
  }

  function makeSkirt(o) {
    const w = 32,
      h = 28,
      cx = 16;
    const canvas = U.paint(w, h, (x, y) => {
      if (y < 1) return null;
      const bands = [
        { x0: 1, x1: 8, len: 23 },
        { x0: 9, x1: 16, len: 19 },
        { x0: 17, x1: 24, len: 25 },
        { x0: 25, x1: 31, len: 21 },
      ];
      let band = null;
      for (const b of bands) if (x >= b.x0 && x <= b.x1) band = b;
      if (!band) return null;
      const len = band.len;
      if (y > len) return null;
      if (y < 3) return o.armorD;
      if (y > len - 2) return o.armorD;
      if (y % 5 === 2) return o.armorD;
      if (x === band.x0 + 1) return o.armorD;
      if (x === band.x1 - 1) return o.armorHi;
      if (y < 8 && (x === band.x0 + 3 || x === band.x1 - 3)) return o.trim;
      if ((x + y * 3) % 31 === 0) return o.bloodD;
      if (x > cx + 7) return shade(o.armor, 1.08);
      return o.armor;
    });
    U.outline(canvas, P.out);
    return { c: canvas, ax: cx, ay: 3 };
  }

  function makeShoulder(o) {
    const w = 20,
      h = 17,
      cx = 10;
    const canvas = U.paint(w, h, (x, y) => {
      if (y < 0 || y > 16) return null;
      const hw = y < 5 ? 5 + y * 0.7 : y < 13 ? 8.5 : 8.5 - (y - 13) * 1.4;
      if (Math.abs(x - cx) > hw) return null;
      if (y === 0) return o.steelHi;
      if (y === 3) return o.armorD;
      if (y === 7 || y === 11) return o.armorD;
      if (y === 15) return o.goldD;
      if (y === 16) return o.armorD;
      if (x > cx + 4) return o.rim;
      if (x < cx - 5) return o.armorD;
      if (y % 4 === 1 && (x === cx - 3 || x === cx + 3)) return o.trim;
      return y < 4 ? o.steel : o.armor;
    });
    U.outline(canvas, P.out);
    return { c: canvas, ax: cx, ay: 3 };
  }

  function makeArm(o, upper) {
    const w = 12,
      h = upper ? 20 : 19,
      cx = 6;
    const canvas = U.paint(w, h, (x, y) => {
      let hw = upper ? 4.1 - y * 0.02 : 3.7 - y * 0.01;
      if (upper && y < 3) hw = 4.6;
      if (!upper && y > h - 8) hw = 3;
      if (Math.abs(x - cx) > hw) return null;
      if (upper) {
        if (y === 0) return o.clothD;
        if (y >= 1 && y <= 6) {
          if ((x + y) % 4 === 0) return o.clothHi;
          return x > cx ? o.clothHi : o.cloth;
        }
        if (x === cx + 2) return o.clothHi;
        if (x === cx - 2) return o.clothD;
        if (y === 8 || y === 15) return o.clothD;
        return o.cloth;
      }
      // forearm bracer
      if (y < 4) return o.cloth;
      if (y >= 4 && y < 14) {
        if (y === 4) return o.steelHi;
        if (y === 13) return o.steelD;
        if (x === cx + 2) return o.steelHi;
        if (x === cx - 2) return o.steelD;
        if (y === 9) return o.steelD;
        if (x === cx && y % 5 === 2) return o.trim;
        return o.steel;
      }
      if (y === 14) return o.clothD;
      // glove/hand
      if (y >= 15) {
        if (y === 15) return o.armorD;
        if (y > h - 4) return o.clothD;
        if (x > cx) return o.clothHi;
        return o.cloth;
      }
      return o.cloth;
    });
    U.outline(canvas, P.out);
    return { c: canvas, ax: cx, ay: 1.5 };
  }

  function makeLeg(o, upper) {
    const w = 16,
      h = upper ? 26 : 25,
      cx = 8;
    const canvas = U.paint(w, h, (x, y) => {
      let hw = upper ? 5 - y * 0.02 : 4.3 - y * 0.015;
      if (upper && y < 4) hw = 5.2;
      if (Math.abs(x - cx) > hw) return null;
      if (upper) {
        if (y < 3) return o.clothD;
        if (y >= 3 && y <= 13) {
          if (y === 3) return o.armorHi;
          if (y === 13) return o.armorD;
          if (x === cx + 2) return o.armorHi;
          if (x === cx - 2) return o.armorD;
          if (x === cx && y % 4 === 1) return o.trim;
          return o.armor;
        }
        if (y >= 14 && y <= 17) return o.clothD;
        if ((x + y) % 5 === 0) return o.clothHi;
        if (x > cx + 1) return o.clothHi;
        return o.cloth;
      }
      // knee cop + greave
      if (y < 2) return o.clothD;
      if (y >= 2 && y <= 5) {
        if (y === 2) return o.armorHi;
        if (y === 5) return o.armorD;
        if (x === cx + 2) return o.armorHi;
        return o.armor;
      }
      if (y >= 6 && y <= 15) {
        if (y === 6) return o.steelHi;
        if (y === 15) return o.steelD;
        if (x === cx + 2) return o.steel;
        if (x === cx - 2) return o.steelD;
        if (y === 10) return o.steelD;
        return o.steelD;
      }
      if (y === 16) return o.armorD;
      if ((x + y) % 4 === 0) return o.clothHi;
      if (x > cx + 1) return o.clothHi;
      return o.cloth;
    });
    U.outline(canvas, P.out);
    return { c: canvas, ax: cx, ay: 1.5 };
  }

  function makeFoot(o) {
    const w = 17,
      h = 8,
      cx = 7;
    const canvas = U.paint(w, h, (x, y) => {
      if (y < 1 || y > 7 || x > 15) return null;
      if (y === 1) return x > 8 ? o.steelHi : o.steelD;
      if (y === 7) return o.clothD;
      if (y === 6) return o.cloth;
      if (y >= 2 && y <= 4) {
        if (x > 12) return o.steel;
        return x > 6 ? o.clothHi : o.cloth;
      }
      return o.clothD;
    });
    U.outline(canvas, P.out);
    return { c: canvas, ax: cx, ay: 3 };
  }

  function makeKatana(o, length, heavy) {
    const hilt = 20;
    const w = hilt + (length || 62) + 8;
    const h = heavy ? 22 : 18;
    const cy = h / 2;
    const canvas = U.paint(w, h, (x, y) => {
      // hilt
      if (x < hilt - 2) {
        if (y >= cy - 3 && y <= cy + 3) {
          const wrap = (x + y) % 4 === 0;
          if (x < 2) return o.goldHi;
          if (wrap) return o.goldD;
          if (y === cy - 3 || y === cy + 3) return o.clothD;
          return o.cloth;
        }
        if (x === hilt - 4 && y >= cy - 3 && y <= cy + 3) return o.gold;
        return null;
      }
      // tsuba
      if (x >= hilt - 2 && x <= hilt + 1) {
        const half = heavy ? 7 : 5.5;
        if (Math.abs(y - cy) <= half) {
          if (x === hilt - 2) return o.goldHi;
          return y < cy ? o.gold : o.goldD;
        }
        return null;
      }
      // blade
      const bx = x - (hilt + 2);
      const t = bx / (w - hilt - 10);
      if (t < 0 || t > 1) return null;
      const curve = heavy ? 0 : 2.2 * t * t;
      const yc = cy - curve;
      let halfw = (heavy ? 3.4 : 2.2) * (1 - Math.pow(t, 6));
      if (t > 0.965) halfw *= 0.35;
      const dy = Math.abs(y - yc);
      if (dy <= halfw) {
        if (dy < 0.7) return o.steelHi;
        if (dy > halfw - 0.8) return o.steelW; // cutting edge
        // hamon wave
        if (Math.abs(y - (yc + halfw * 0.35)) < 0.55 && Math.sin(t * 40) > -0.2) return o.steelHi;
        return o.steel;
      }
      return null;
    });
    U.outline(canvas, P.out);
    return { c: canvas, ax: hilt / 2, ay: cy };
  }

  function makeKanabo(o) {
    const w = 66,
      h = 24;
    const canvas = U.paint(w, h, (x, y) => {
      const cy = h / 2;
      if (x < 16) {
        if (Math.abs(y - cy) < 3) return (x + y) % 4 === 0 ? o.goldD : o.cloth;
        return null;
      }
      const t = (x - 16) / 50;
      const halfw = 4 + t * 6;
      if (Math.abs(y - cy) > halfw) return null;
      if (Math.abs(y - cy) > halfw - 1) return o.steelHi;
      if (y % 5 === 0 && x % 6 === 0) return o.steelHi;
      if (x % 7 === 0 && y % 7 === 1) return o.trim;
      return y < cy ? o.steel : o.steelD;
    });
    U.outline(canvas, P.out);
    return { c: canvas, ax: 6, ay: h / 2 };
  }

  function makeShortBlade(o) {
    return makeKatana(o, 30, false);
  }

  function makeBow(o) {
    const w = 44,
      h = 78;
    const canvas = U.paint(w, h, (x, y) => {
      const t = (y - 4) / 70;
      const cx = 8 + Math.sin(t * Math.PI) * 6;
      if (Math.abs(x - cx) < 1.8 && y > 3 && y < 74) {
        if (Math.abs(x - cx) < 0.8) return o.goldHi;
        return o.goldD;
      }
      if (x === 8 && y >= 4 && y <= 74) return '#6c5a3c';
      if (y === 3 || y === 74) return o.trim;
      return null;
    });
    return { c: canvas, ax: 8, ay: 40 };
  }

  function makeKunai() {
    const canvas = U.paint(20, 8, (x, y) => {
      if (y < 1 || y > 6) return null;
      if (x < 5) {
        if (x === 1 && (y === 3 || y === 4)) return null;
        return (x === 0 || x === 4) ? '#3a3d46' : '#6a6f7c';
      }
      if (x > 15) {
        const hw = 1 + (19 - x) * 0.3;
        return Math.abs(y - 4) <= hw ? '#b9c2ce' : null;
      }
      return y === 4 ? '#7c828e' : null;
    });
    U.outline(canvas, P.out);
    return { c: canvas, ax: 8, ay: 4 };
  }

  function makeShuriken() {
    const canvas = U.paint(13, 13, (x, y) => {
      const dx = Math.abs(x - 6),
        dy = Math.abs(y - 6);
      if (dx + dy < 2.5) return '#5a6270';
      if ((dx === 6 && dy < 2) || (dy === 6 && dx < 2)) return '#cdd5e0';
      if (dx + dy >= 5 && dx + dy <= 6.2) return '#9aa4b4';
      return null;
    });
    U.outline(canvas, P.out);
    return { c: canvas, ax: 6, ay: 6 };
  }

  function makeScabbard(o) {
    const canvas = U.paint(52, 9, (x, y) => {
      if (y < 1 || y > 8 || x > 48) return null;
      if (y === 4) return o.goldD;
      if (y === 3 || y === 5) return '#2c2a24';
      if (y < 3) return '#0e0c12';
      if (x === 7 || x === 8) return o.goldD;
      if (x > 45) return o.steelHi;
      return x % 9 === 0 ? '#221f28' : '#151219';
    });
    U.outline(canvas, P.out);
    return { c: canvas, ax: 4, ay: 4 };
  }

  // ---------------------------------------------------------------- character assembly
  function buildCharacter(kind, o) {
    const headKind =
      kind === 'player'
        ? 'kabuto'
        : kind === 'ronin'
          ? 'ronin'
          : kind === 'ninja'
            ? 'hood'
            : kind === 'archer'
              ? 'straw'
              : kind === 'brute'
                ? 'bare'
                : 'oni';
    let weapon;
    if (kind === 'brute') weapon = makeKanabo(o);
    else if (kind === 'archer') weapon = makeBow(o);
    else if (kind === 'ninja') weapon = makeShortBlade(o);
    else if (kind === 'boss') weapon = makeKatana(o, 92, false);
    else weapon = makeKatana(o, kind === 'player' ? 66 : 58, false);

    const parts = {
      kind,
      head: makeHead(o, headKind),
      torso: makeTorso(o, kind === 'brute' ? 'bare' : 'armor'),
      shoulder: makeShoulder(o),
      skirt: makeSkirt(o),
      armU: makeArm(o, true),
      armF: makeArm(o, false),
      thigh: makeLeg(o, true),
      shin: makeLeg(o, false),
      foot: makeFoot(o),
      weapon,
      scabbard: kind === 'player' || kind === 'ronin' ? makeScabbard(o) : null,
      scale: kind === 'brute' ? 1.3 : kind === 'boss' ? 1.42 : kind === 'ninja' ? 0.94 : 1,
      scarf: o.scarf,
      scarfHi: o.scarfHi,
      eye: o.eye,
    };
    return parts;
  }

  // ---------------------------------------------------------------- background
  const GROUND_Y = 234;
  const WORLD_W = 1560;
  const MID_Y = 236;

  function buildSky() {
    const { canvas, ctx } = U.makeCanvas(512, 288);
    // vertical gradient, banded for a pixel feel
    const bands = [
      ['#06060d', 0],
      ['#090a13', 40],
      ['#0d0e1a', 80],
      ['#131120', 118],
      ['#1c1421', 150],
      ['#2a1720', 176],
      ['#3a1b1c', 196],
      ['#241318', 214],
      ['#140e14', 232],
      ['#0b090e', 260],
      ['#08070b', 288],
    ];
    for (let i = 0; i < bands.length - 1; i++) {
      ctx.fillStyle = bands[i][0];
      ctx.fillRect(0, bands[i][1], 512, bands[i + 1][1] - bands[i][1]);
    }
    // subtle dither between bands
    for (let i = 0; i < bands.length - 1; i++) {
      const y = bands[i + 1][1] - 2;
      ctx.fillStyle = bands[i][0];
      for (let x = (i % 2) * 2; x < 512; x += 4) ctx.fillRect(x, y, 2, 2);
    }
    // blood moon
    const mx = 392,
      my = 64,
      mr = 26;
    ctx.save();
    ctx.globalAlpha = 0.16;
    ctx.fillStyle = '#ff9a7a';
    ctx.beginPath();
    ctx.arc(mx, my, mr + 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ellipsePx(ctx, mx, my, mr, mr, '#b98a76');
    ellipsePx(ctx, mx, my, mr - 3, mr - 2, '#d9b195');
    ellipsePx(ctx, mx - 4, my + 2, mr - 7, mr - 6, '#e6c7a6');
    // moon craters / stains
    const crat = [
      [mx - 9, my - 8, 5, 4],
      [mx + 7, my + 3, 6, 5],
      [mx - 4, my + 12, 4, 3],
      [mx + 10, my - 11, 3, 2],
    ];
    ctx.fillStyle = '#a67b68';
    for (const c of crat) ellipsePx(ctx, c[0], c[1], c[2], c[3], '#ad7f6b');
    // thin dark clouds across the moon
    ctx.fillStyle = 'rgba(10,9,16,0.82)';
    ctx.fillRect(mx - 34, my - 2, 30, 3);
    ctx.fillRect(mx + 2, my + 8, 34, 4);
    ctx.fillRect(mx - 10, my - 13, 44, 2);
    // stars
    const rng = U.mulberry32(7734);
    for (let i = 0; i < 90; i++) {
      const x = Math.floor(rng() * 512);
      const y = Math.floor(rng() * 170);
      const a = 0.15 + rng() * 0.55;
      ctx.fillStyle = `rgba(198,205,228,${a})`;
      ctx.fillRect(x, y, rng() > 0.85 ? 2 : 1, 1);
    }
    // thin high clouds
    for (let i = 0; i < 26; i++) {
      const x = Math.floor(rng() * 512);
      const y = 30 + Math.floor(rng() * 120);
      const len = 20 + Math.floor(rng() * 90);
      ctx.fillStyle = 'rgba(16,15,26,0.5)';
      ctx.fillRect(x, y, len, 2 + Math.round(rng() * 2));
      ctx.fillStyle = 'rgba(35,28,46,0.25)';
      ctx.fillRect(x + 4, y - 1, Math.max(4, len - 18), 1);
    }
    // horizon smoke glow
    const grd = ctx.createLinearGradient(0, 150, 0, 236);
    grd.addColorStop(0, 'rgba(80,28,26,0)');
    grd.addColorStop(0.75, 'rgba(118,38,26,0.24)');
    grd.addColorStop(1, 'rgba(160,56,26,0.38)');
    ctx.fillStyle = grd;
    ctx.fillRect(0, 150, 512, 86);
    return canvas;
  }

  function buildFar() {
    const W = 1100;
    const { canvas, ctx } = U.makeCanvas(W, 288);
    const rng = U.mulberry32(4821);
    // far mountain ridge
    const ridge = [];
    for (let x = 0; x <= W; x += 40) ridge.push(148 + Math.sin(x * 0.011) * 16 + rng() * 10);
    ctx.fillStyle = '#0b0c16';
    for (let x = 0; x < W; x++) {
      const y = ridge[Math.floor(x / 40)] || 150;
      ctx.fillRect(x, y, 1, 240 - y);
    }
    // second ridge lighter
    for (let x = 0; x < W; x++) {
      const y = 168 + Math.sin(x * 0.017 + 2) * 9 + Math.sin(x * 0.051) * 3;
      ctx.fillStyle = '#0e101c';
      ctx.fillRect(x, y, 1, 240 - y);
    }
    // ruined skyline cluster
    function ruinTower(x, base, w, h, col) {
      polyPx(
        ctx,
        [x, base, x, base - h, x + w * 0.15, base - h - 6, x + w * 0.5, base - h - 2, x + w * 0.85, base - h - 8, x + w, base - h, x + w, base],
        col,
      );
      ctx.fillStyle = shade(col, 0.7);
      ctx.fillRect(x + w * 0.2, base - h * 0.55, 2, 8);
      ctx.fillRect(x + w * 0.6, base - h * 0.7, 2, 6);
      // lit windows
      ctx.fillStyle = '#b06a2c';
      if (rng() > 0.35) ctx.fillRect(x + Math.floor(w * 0.4), base - Math.floor(h * 0.35), 2, 2);
      if (rng() > 0.5) ctx.fillRect(x + Math.floor(w * 0.65), base - Math.floor(h * 0.6), 1, 2);
    }
    for (let i = 0; i < 16; i++) {
      const x = 80 + i * 62 + (rng() * 24 - 12);
      ruinTower(x, 196, 20 + rng() * 18, 20 + rng() * 55, i % 3 ? '#0c0d18' : '#0d0e1a');
    }
    // pagoda silhouette
    const px = 760,
      py = 198;
    ctx.fillStyle = '#0a0b14';
    ctx.fillRect(px + 14, py - 102, 24, 104);
    for (let i = 0; i < 5; i++) {
      const yy = py - 22 - i * 18;
      polyPx(ctx, [px - 10, yy, px + 6, yy - 7, px + 47, yy - 7, px + 63, yy, px + 47, yy + 3, px + 6, yy + 3], '#11121d');
      polyPx(ctx, [px + 8, yy + 3, px + 45, yy + 3, px + 43, yy + 8, px + 10, yy + 8], '#0a0b13');
      ctx.fillStyle = 'rgba(190,110,50,0.65)';
      ctx.fillRect(px + 24, yy + 12, 2, 2);
    }
    // broken upper tier
    polyPx(ctx, [px + 12, py - 118, px + 20, py - 136, px + 24, py - 122, px + 32, py - 130, px + 36, py - 114], '#0b0c15');
    // destroyed castle far right
    polyPx(ctx, [930, 200, 930, 150, 955, 132, 985, 138, 1010, 126, 1035, 150, 1035, 200], '#0b0b15');
    polyPx(ctx, [950, 132, 971, 118, 990, 126, 1002, 121, 1018, 136], '#12131f');
    // distant fires
    for (let i = 0; i < 7; i++) {
      const fx = 120 + rng() * 900;
      const fy = 190 + rng() * 20;
      const r = 10 + rng() * 18;
      const g = ctx.createRadialGradient(fx, fy, 0, fx, fy, r);
      g.addColorStop(0, 'rgba(220,110,45,0.32)');
      g.addColorStop(1, 'rgba(220,90,40,0)');
      ctx.fillStyle = g;
      ctx.fillRect(fx - r, fy - r, r * 2, r * 2);
      ctx.fillStyle = '#c96a2f';
      ctx.fillRect(fx - 1, fy - 2, 2, 2);
    }
    // dead trees on ridge
    for (let i = 0; i < 12; i++) {
      const tx = 40 + rng() * 1040;
      const ty = 188 + rng() * 8;
      ctx.strokeStyle = '#080810';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(tx + rng() * 8 - 4, ty - 18 - rng() * 14);
      ctx.stroke();
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(tx + 2, ty - 12);
      ctx.lineTo(tx + 8, ty - 20);
      ctx.stroke();
    }
    // atmospheric haze
    const g = ctx.createLinearGradient(0, 160, 0, 236);
    g.addColorStop(0, 'rgba(52,24,32,0)');
    g.addColorStop(1, 'rgba(58,26,28,0.5)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 160, W, 80);
    return canvas;
  }

  function buildMid() {
    const W = 1300;
    const { canvas, ctx } = U.makeCanvas(W, 288);
    const rng = U.mulberry32(99117);
    const base = 234;

    // ground haze background
    const hz = ctx.createLinearGradient(0, 170, 0, 236);
    hz.addColorStop(0, 'rgba(38,19,24,0.1)');
    hz.addColorStop(1, 'rgba(30,16,19,0.85)');
    ctx.fillStyle = hz;
    ctx.fillRect(0, 170, W, 66);

    // helper: ruined house
    function house(x, y, w, h, collapsed) {
      const col = '#0f0e16';
      const colHi = '#17141d';
      polyPx(ctx, [x, y, x, y - h, x + w * 0.1, y - h - 12, x + w, y - h - 6, x + w - 3, y, x + w - 4, y], col);
      // roof
      polyPx(
        ctx,
        [x - 8, y - h + 2, x + 4, y - h - 18, x + w - 6, y - h - 12, x + w + 10, y - h + 6, x + w - 2, y - h + 3, x + 4, y - h - 8, x - 4, y - h + 2],
        '#141220',
      );
      if (collapsed) {
        polyPx(ctx, [x + w * 0.4, y - h - 8, x + w * 0.62, y - h + 4, x + w * 0.52, y - h + 12, x + w * 0.36, y - h + 4], '#0a0910');
      }
      // wall beams
      ctx.fillStyle = '#1b1620';
      ctx.fillRect(x + 3, y - h + 4, 2, h);
      ctx.fillRect(x + w - 8, y - h + 2, 2, h);
      ctx.fillRect(x + w * 0.45, y - h + 6, 2, h - 6);
      // doorway dark
      ctx.fillStyle = '#07070c';
      ctx.fillRect(x + w * 0.5, y - h * 0.55, 13, h * 0.55);
      // broken shoji glow
      ctx.fillStyle = 'rgba(196,110,48,0.5)';
      ctx.fillRect(x + w * 0.24, y - h * 0.5, 7, 2);
      ctx.fillRect(x + w * 0.7, y - h * 0.34, 5, 1);
      // hanging beam / debris
      ctx.fillStyle = colHi;
      ctx.fillRect(x + w * 0.2, y - h - 4, 14, 2);
    }

    house(110, 232, 110, 52, false);
    house(390, 234, 86, 38, true);
    house(560, 232, 120, 44, false);
    house(1050, 234, 96, 40, true);

    // large torii gate, broken right leg
    const tx = 800;
    polyPx(ctx, [tx - 46, 232, tx - 40, 104, tx - 32, 104, tx - 34, 232], '#170f18');
    polyPx(ctx, [tx + 34, 232, tx + 30, 126, tx + 39, 122, tx + 45, 232], '#140d15');
    // fallen right top beam
    polyPx(ctx, [tx - 56, 96, tx + 58, 92, tx + 58, 100, tx - 54, 105], '#1b111d');
    polyPx(ctx, [tx - 48, 82, tx + 52, 78, tx + 52, 83, tx - 47, 87], '#1b111d');
    polyPx(ctx, [tx - 62, 104, tx - 30, 101, tx - 28, 90, tx - 56, 94], '#221523');
    // hanging broken banners
    polyPx(ctx, [tx - 12, 100, tx + 2, 100, tx + 8, 134, tx + 4, 150, tx - 4, 128], 'rgba(96,22,26,0.75)');
    polyPx(ctx, [tx + 16, 98, tx + 26, 98, tx + 24, 120, tx + 18, 116], 'rgba(60,18,20,0.7)');

    // giant dead tree left
    function deadTree(x, y, h, col) {
      ctx.strokeStyle = col;
      let lw = 7;
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x - 6, y - h * 0.5, x + 4, y - h);
      ctx.stroke();
      const branches = [
        [x - 2, y - h * 0.55, x - 30, y - h * 0.8],
        [x + 2, y - h * 0.66, x + 34, y - h * 0.88],
        [x - 20, y - h * 0.75, x - 40, y - h * 0.92],
        [x + 20, y - h * 0.82, x + 44, y - h * 0.95],
        [x + 8, y - h * 0.72, x + 12, y - h * 0.98],
      ];
      for (const b of branches) {
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(b[0], b[1]);
        ctx.quadraticCurveTo((b[0] + b[2]) / 2, b[1] - 8, b[2], b[3]);
        ctx.stroke();
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(b[2], b[3]);
        ctx.lineTo(b[2] + (b[2] < x ? -9 : 9), b[3] - 8);
        ctx.stroke();
      }
      // noose + hanging body
      ctx.strokeStyle = '#2a2420';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x + 22, y - h * 0.85);
      ctx.lineTo(x + 24, y - h * 0.85 + 16);
      ctx.stroke();
      ctx.fillStyle = '#0c0a0e';
      ctx.fillRect(x + 22, y - h * 0.85 + 15, 4, 12);
      ctx.fillRect(x + 23, y - h * 0.85 + 27, 2, 8);
    }
    deadTree(66, 232, 96, '#121016');
    deadTree(520, 233, 70, '#100e15');

    // bamboo cluster right
    for (let i = 0; i < 14; i++) {
      const bx = 1170 + rng() * 90;
      const bh = 70 + rng() * 60;
      ctx.strokeStyle = i % 3 ? '#0e1310' : '#131a14';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(bx, 234);
      ctx.lineTo(bx + Math.sin(i) * 6, 234 - bh);
      ctx.stroke();
      ctx.fillStyle = '#141c16';
      for (let j = 0; j < 4; j++) {
        const ly = 234 - bh + j * 12;
        ctx.fillRect(bx + Math.sin(i) * 4, ly, 7, 1);
      }
    }

    // statue of a broken buddha
    const sx = 990;
    ellipsePx(ctx, sx, 206, 16, 22, '#121017');
    ellipsePx(ctx, sx, 186, 8, 9, '#151219');
    polyPx(ctx, [sx - 30, 232, sx - 15, 216, sx, 232], '#0e0c13');
    // cracked head
    ctx.fillStyle = '#08070b';
    ctx.fillRect(sx - 1, 180, 2, 14);

    // lanterns (static warm dots + dynamic object list)
    const lanterns = [];
    const lanternSpots = [
      [250, 86],
      [330, 104],
      [620, 92],
      [700, 120],
      [900, 108],
      [1120, 96],
    ];
    for (const [lx, ly] of lanternSpots) {
      ctx.fillStyle = '#221c1a';
      ctx.fillRect(lx + 1, ly - 12, 1, 12);
      ctx.fillStyle = '#3a2a1a';
      ctx.fillRect(lx - 3, ly, 8, 2);
      ctx.fillStyle = '#a85a24';
      ctx.fillRect(lx - 2, ly + 2, 6, 8);
      ctx.fillStyle = '#e8a955';
      ctx.fillRect(lx - 1, ly + 4, 3, 4);
      ctx.fillStyle = '#2a1f18';
      ctx.fillRect(lx - 2, ly + 10, 6, 1);
      lanterns.push({ x: lx, y: ly + 6, seed: Math.random() * 10 });
    }

    // scattered fallen banners / spears in mid
    for (let i = 0; i < 10; i++) {
      const fx = 120 + rng() * 1150;
      ctx.fillStyle = rng() > 0.5 ? '#221318' : '#191720';
      ctx.fillRect(fx, 226 + rng() * 6, 10 + rng() * 16, 1);
    }

    // vignette-ish dark base
    const fg = ctx.createLinearGradient(0, 196, 0, 236);
    fg.addColorStop(0, 'rgba(8,7,12,0)');
    fg.addColorStop(1, 'rgba(8,7,12,0.7)');
    ctx.fillStyle = fg;
    ctx.fillRect(0, 196, W, 40);

    return { canvas, lanterns, width: W };
  }

  function buildGround() {
    const W = WORLD_W;
    const { canvas, ctx } = U.makeCanvas(W, 288);
    const rng = U.mulberry32(1337);
    const gy = GROUND_Y;

    // mud base
    ctx.fillStyle = '#151017';
    ctx.fillRect(0, gy - 2, W, 288 - gy + 2);
    // mud texture bands
    for (let i = 0; i < 5000; i++) {
      const x = Math.floor(rng() * W);
      const y = gy + Math.floor(rng() * (288 - gy));
      const shadeCol = rng() > 0.5 ? '#100c12' : '#1b141c';
      ctx.fillStyle = shadeCol;
      ctx.fillRect(x, y, 1 + Math.floor(rng() * 3), 1);
    }

    // stone path
    const pathTop = gy + 2;
    ctx.fillStyle = '#1d1a22';
    ctx.fillRect(0, pathTop, W, 20);
    // individual stones
    for (let x = 0; x < W; ) {
      const sw = 14 + Math.floor(rng() * 16);
      const sh = 7 + Math.floor(rng() * 5);
      const y = pathTop + (rng() > 0.5 ? 0 : 10) + 2;
      polyPx(
        ctx,
        [x + 2, y, x + sw - 2, y + 1, x + sw, y + sh - 2, x + sw - 4, y + sh, x + 3, y + sh - 1, x, y + 3],
        rng() > 0.5 ? '#29242c' : '#242029',
      );
      ctx.fillStyle = '#37313a';
      ctx.fillRect(x + 4, y + 1, sw - 9, 1);
      ctx.fillStyle = '#100d13';
      ctx.fillRect(x + 4, y + sh - 2, sw - 8, 1);
      // cracks
      if (rng() > 0.6) {
        ctx.fillStyle = '#100d13';
        ctx.fillRect(x + 5 + rng() * 8, y + 2, 1, 4);
      }
      x += sw + 1;
    }
    // edge mud over path
    for (let x = 0; x < W; x += 3) {
      const h = 1 + Math.floor(rng() * 3);
      ctx.fillStyle = '#151017';
      ctx.fillRect(x, pathTop - 1, 2, h);
      ctx.fillRect(x, pathTop + 18, 2, 2 + h);
    }

    // puddles with reflection
    const puddles = [];
    const spots = [
      [90, 252, 34],
      [210, 248, 22],
      [330, 258, 40],
      [500, 249, 26],
      [660, 256, 30],
      [790, 250, 18],
      [900, 259, 38],
      [1080, 251, 24],
      [1200, 258, 44],
      [1360, 248, 26],
      [1470, 256, 32],
    ];
    for (const [px, py, pw] of spots) {
      const ph = 4 + rng() * 3;
      ctx.fillStyle = '#080c14';
      ellipsePx(ctx, px, py, pw, ph + 1, '#0a0a12');
      ellipsePx(ctx, px, py, pw - 1, ph, '#0d1926');
      ctx.fillStyle = 'rgba(72,104,132,0.32)';
      ctx.fillRect(px - pw * 0.6, py - 1, pw * 0.7, 1);
      ctx.fillStyle = 'rgba(158,120,96,0.2)';
      ctx.fillRect(px + pw * 0.15, py + 1, pw * 0.5, 1);
      puddles.push({ x: px, y: py, w: pw, h: ph });
    }

    // debris: corpses, helmets, weapons, planks, bones
    function corpse(x, y, flip) {
      ctx.save();
      ctx.translate(x, y);
      if (flip) ctx.scale(-1, 1);
      ctx.fillStyle = '#0c0a0f';
      ctx.fillRect(-20, 0, 26, 6);
      ctx.fillRect(-26, -2, 8, 4);
      ctx.fillRect(20, 1, 6, 4);
      ctx.fillStyle = '#1a1216';
      ctx.fillRect(-18, -1, 18, 3);
      ctx.fillStyle = '#2a1418';
      ctx.fillRect(-8, -2, 6, 2);
      // head
      ctx.fillStyle = '#0a080d';
      ctx.fillRect(28, -4, 6, 6);
      ctx.fillStyle = '#2a2022';
      ctx.fillRect(29, -3, 4, 2);
      ctx.restore();
    }
    corpse(150, 262, false);
    corpse(470, 268, true);
    corpse(1110, 264, false);
    corpse(1420, 270, true);

    // scattered skulls/bones
    for (let i = 0; i < 26; i++) {
      const x = 20 + rng() * (W - 40);
      const y = 248 + rng() * 34;
      ctx.fillStyle = '#241e20';
      ctx.fillRect(x, y, 2, 1);
      ctx.fillRect(x + 3, y + 1, 1, 1);
      if (rng() > 0.7) {
        ctx.fillStyle = '#3a3230';
        ctx.fillRect(x - 1, y - 2, 3, 2);
        ctx.fillStyle = '#111';
        ctx.fillRect(x, y - 1, 1, 1);
      }
    }
    // broken katana in ground
    function stuckSword(x, y, lean) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(lean);
      ctx.fillStyle = '#111018';
      ctx.fillRect(-1, -20, 3, 14);
      ctx.fillStyle = '#454b58';
      ctx.fillRect(-1, -34, 2, 14);
      ctx.fillStyle = '#737d8c';
      ctx.fillRect(0, -34, 1, 12);
      ctx.fillStyle = '#5a3f13';
      ctx.fillRect(-3, -22, 7, 2);
      ctx.restore();
    }
    stuckSword(250, 262, -0.25);
    stuckSword(860, 266, 0.18);
    stuckSword(1300, 260, -0.4);
    // broken planks / wheel
    ellipsePx(ctx, 620, 264, 12, 12, '#17121a');
    ellipsePx(ctx, 620, 264, 9, 9, '#0e0b11');
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      linePx(ctx, 620, 264, 620 + Math.cos(a) * 12, 264 + Math.sin(a) * 12, '#1c171e', 2);
    }
    // grass tufts
    for (let i = 0; i < 180; i++) {
      const x = rng() * W;
      const y = 250 + rng() * 32;
      const h = 2 + rng() * 5;
      ctx.fillStyle = rng() > 0.4 ? '#171a14' : '#1f2419';
      ctx.fillRect(x, y - h, 1, h);
      if (rng() > 0.6) ctx.fillRect(x + 2, y - h + 1, 1, h - 1);
    }
    // blood stains baked
    for (let i = 0; i < 20; i++) {
      const x = 80 + rng() * (W - 160);
      const y = 250 + rng() * 26;
      ctx.fillStyle = 'rgba(45,5,9,' + (0.2 + rng() * 0.3) + ')';
      ellipsePx(ctx, x, y, 4 + rng() * 9, 1 + rng() * 2.5, '#2d0509');
    }
    // distant torii shadow cast on ground
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.fillRect(770, 244, 90, 8);

    return { canvas, puddles, width: W };
  }

  function buildForegroundTile() {
    const W = 512;
    const { canvas, ctx } = U.makeCanvas(W, 288);
    const rng = U.mulberry32(8080);
    // bottom grass & reeds silhouettes
    for (let i = 0; i < 90; i++) {
      const x = rng() * W;
      const h = 3 + rng() * 12;
      const lean = rng() * 5 - 2.5;
      ctx.strokeStyle = rng() > 0.45 ? '#070609' : '#0a0810';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, 288);
      ctx.quadraticCurveTo(x + lean, 288 - h * 0.6, x + lean * 2, 288 - h);
      ctx.stroke();
    }
    // a few thick reeds
    for (let i = 0; i < 10; i++) {
      const x = rng() * W;
      const h = 10 + rng() * 20;
      ctx.strokeStyle = '#060508';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x, 288);
      ctx.quadraticCurveTo(x + 8, 288 - h * 0.5, x + 14, 288 - h);
      ctx.stroke();
    }
    // foreground rock/debris silhouettes
    for (let i = 0; i < 4; i++) {
      const x = rng() * W;
      ellipsePx(ctx, x, 286, 14 + rng() * 20, 5 + rng() * 4, '#08070b');
    }
    return canvas;
  }

  function buildVignette() {
    const { canvas, ctx } = U.makeCanvas(512, 288);
    const g = ctx.createRadialGradient(256, 144, 70, 256, 144, 300);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(0.6, 'rgba(0,0,0,0.25)');
    g.addColorStop(1, 'rgba(0,0,0,0.82)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 512, 288);
    const top = ctx.createLinearGradient(0, 0, 0, 34);
    top.addColorStop(0, 'rgba(0,0,0,0.65)');
    top.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = top;
    ctx.fillRect(0, 0, 512, 34);
    return canvas;
  }

  function buildBloodOverlay() {
    const { canvas, ctx } = U.makeCanvas(512, 288);
    const rng = U.mulberry32(4040);
    // red edge wash
    const g = ctx.createRadialGradient(256, 144, 100, 256, 144, 320);
    g.addColorStop(0, 'rgba(80,0,4,0)');
    g.addColorStop(1, 'rgba(110,4,8,0.6)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 512, 288);
    // splatters in corners
    for (let i = 0; i < 70; i++) {
      const corner = Math.floor(rng() * 4);
      let x, y;
      if (corner === 0) {
        x = rng() * 120;
        y = rng() * 90;
      } else if (corner === 1) {
        x = 512 - rng() * 120;
        y = rng() * 90;
      } else if (corner === 2) {
        x = rng() * 140;
        y = 288 - rng() * 90;
      } else {
        x = 512 - rng() * 140;
        y = 288 - rng() * 90;
      }
      ellipsePx(ctx, x, y, 2 + rng() * 8, 1 + rng() * 5, 'rgba(90,3,6,' + (0.25 + rng() * 0.5) + ')');
    }
    return canvas;
  }

  function buildFog() {
    const { canvas, ctx } = U.makeCanvas(512, 90);
    const g = ctx.createLinearGradient(0, 0, 0, 90);
    g.addColorStop(0, 'rgba(90,96,120,0)');
    g.addColorStop(0.5, 'rgba(90,96,120,0.16)');
    g.addColorStop(1, 'rgba(90,96,120,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 20, 512, 50);
    for (let i = 0; i < 60; i++) {
      const x = Math.random() * 512;
      const y = 25 + Math.random() * 40;
      const r = 20 + Math.random() * 60;
      const rg = ctx.createRadialGradient(x, y, 0, x, y, r);
      rg.addColorStop(0, 'rgba(120,128,150,0.05)');
      rg.addColorStop(1, 'rgba(120,128,150,0)');
      ctx.fillStyle = rg;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    return canvas;
  }

  A.buildBackground = function () {
    const sky = buildSky();
    const far = buildFar();
    const mid = buildMid();
    const ground = buildGround();
    const fg = buildForegroundTile();
    const vignette = buildVignette();
    const bloodOverlay = buildBloodOverlay();
    const fog = buildFog();
    return {
      sky,
      far,
      mid: mid.canvas,
      lanterns: mid.lanterns,
      midW: mid.width,
      ground: ground.canvas,
      puddles: ground.puddles,
      fore: fg,
      vignette,
      bloodOverlay,
      fog,
      groundY: GROUND_Y,
      worldW: WORLD_W,
    };
  };

  // ---------------------------------------------------------------- ready-made characters
  A.buildAll = function () {
    A.chars = {
      player: buildCharacter('player', PLAYER),
      ronin: buildCharacter('ronin', RONIN),
      ninja: buildCharacter('ninja', NINJA),
      archer: buildCharacter('archer', ARCHER),
      brute: buildCharacter('brute', BRUTE),
      boss: buildCharacter('boss', BOSS),
    };
    A.kunai = makeKunai();
    A.shuriken = makeShuriken();
    A.arrowSprite = (function () {
      const { canvas, ctx } = U.makeCanvas(22, 5);
      ctx.fillStyle = '#5d4a2c';
      ctx.fillRect(2, 2, 16, 1);
      ctx.fillStyle = '#b9c2ce';
      ctx.fillRect(17, 1, 2, 1);
      ctx.fillRect(19, 2, 2, 1);
      ctx.fillRect(17, 3, 2, 1);
      ctx.fillStyle = '#3a3428';
      ctx.fillRect(0, 1, 4, 3);
      return { c: canvas, ax: 12, ay: 2 };
    })();
    A.swordTrailStyle = ['#e8f0ff', '#c9d6ee', '#93a6c9', '#697a9c'];
  };
})();
