/* Bloody Samurai - fighters, pose animation, combat AI */
(function () {
  'use strict';
  const BS = window.BS;
  const U = BS.util;
  const A = BS.art;
  const GY = 234;
  const TAU = Math.PI * 2;

  const SEG = { thigh: 22, shin: 21, armU: 17, armF: 16, torso: 24, neck: 12, hip: 5, shoulder: 7 };

  function basePose() {
    return {
      lean: 0.02,
      head: 0,
      crouch: 0,
      hipShift: 0,
      armR: [0.3, 0.42],
      armL: [0.12, -0.3],
      wrist: 2.85,
      footR: [9, 0],
      footL: [-7, 0],
    };
  }

  function P(o) {
    const b = basePose();
    if (o) for (const k in o) b[k] = o[k];
    return b;
  }

  function lerpPose(a, b, t) {
    return {
      lean: U.lerp(a.lean, b.lean, t),
      head: U.lerp(a.head, b.head, t),
      crouch: U.lerp(a.crouch, b.crouch, t),
      hipShift: U.lerp(a.hipShift, b.hipShift, t),
      armR: [U.lerp(a.armR[0], b.armR[0], t), U.lerp(a.armR[1], b.armR[1], t)],
      armL: [U.lerp(a.armL[0], b.armL[0], t), U.lerp(a.armL[1], b.armL[1], t)],
      wrist: U.angLerp(a.wrist, b.wrist, t),
      footR: [U.lerp(a.footR[0], b.footR[0], t), U.lerp(a.footR[1], b.footR[1], t)],
      footL: [U.lerp(a.footL[0], b.footL[0], t), U.lerp(a.footL[1], b.footL[1], t)],
    };
  }

  function sampleKeys(keys, t, dur) {
    if (t <= 0) return keys[0].p;
    if (t >= dur) return keys[keys.length - 1].p;
    for (let i = 0; i < keys.length - 1; i++) {
      const a = keys[i],
        b = keys[i + 1];
      if (t >= a.t && t <= b.t) {
        const k = (t - a.t) / (b.t - a.t || 1);
        return lerpPose(a.p, b.p, U.easeInOut(k));
      }
    }
    return keys[keys.length - 1].p;
  }

  // ---------------------------------------------------------------- move library
  // Pose convention: arm angle 0 = straight down, +PI/2 = forward, +PI = up,
  // negative = behind. Wrist 0 = blade forward, +PI/2 = down, -PI/2 = up.
  const MOVES = (BS.moves = {});

  function m(name, def) {
    MOVES[name] = def;
    return def;
  }

  m('p1', {
    dur: 0.34,
    chain: 0.13,
    hits: [{ from: 0.1, to: 0.19, dmg: 9, reach: 60, knock: 90, hitstop: 0.05, lunge: 5 }],
    trail: [0.07, 0.24],
    pose: [
      { t: 0, p: P() },
      {
        t: 0.07,
        p: P({
          lean: -0.18,
          crouch: 2,
          armR: [-2.3, -0.35],
          armL: [0.5, -0.65],
          wrist: -1.6,
          footR: [10, 0],
          footL: [-8, 0],
          hipShift: -2,
        }),
      },
      {
        t: 0.14,
        p: P({
          lean: 0.36,
          crouch: 1,
          armR: [1.15, 0.45],
          armL: [-0.85, -0.3],
          wrist: -0.35,
          footR: [16, 0],
          footL: [-12, 0],
          hipShift: 4,
        }),
      },
      {
        t: 0.23,
        p: P({
          lean: 0.24,
          armR: [0.8, 0.4],
          armL: [-0.4, -0.4],
          wrist: 0.45,
          footR: [15, 0],
          footL: [-11, 0],
          hipShift: 3,
        }),
      },
      { t: 0.34, p: P() },
    ],
  });

  m('p2', {
    dur: 0.34,
    chain: 0.12,
    hits: [{ from: 0.09, to: 0.18, dmg: 11, reach: 62, knock: 120, hitstop: 0.055, lunge: 6 }],
    trail: [0.06, 0.23],
    pose: [
      { t: 0, p: P() },
      {
        t: 0.06,
        p: P({
          lean: -0.12,
          crouch: 2,
          armR: [-1.9, -0.2],
          armL: [0.45, -0.5],
          wrist: -2.25,
          footR: [10, 0],
        }),
      },
      {
        t: 0.14,
        p: P({
          lean: 0.4,
          hipShift: 5,
          armR: [1.6, 0.4],
          armL: [-0.9, -0.35],
          wrist: 1.0,
          footR: [17, 0],
          footL: [-12, 0],
        }),
      },
      {
        t: 0.22,
        p: P({
          lean: 0.3,
          hipShift: 4,
          armR: [1.1, 0.3],
          armL: [-0.35, -0.35],
          wrist: 1.55,
          footR: [16, 0],
        }),
      },
      { t: 0.34, p: P() },
    ],
  });

  m('p3', {
    dur: 0.46,
    chain: 0.2,
    hits: [{ from: 0.14, to: 0.25, dmg: 18, reach: 68, knock: 230, hitstop: 0.085, lunge: 9 }],
    trail: [0.1, 0.33],
    pose: [
      { t: 0, p: P() },
      {
        t: 0.09,
        p: P({
          lean: -0.3,
          crouch: 5,
          hipShift: -3,
          armR: [-1.25, -0.5],
          armL: [0.6, -0.7],
          wrist: 2.45,
          footR: [11, 0],
          footL: [-9, 0],
        }),
      },
      {
        t: 0.17,
        p: P({
          lean: 0.46,
          crouch: 1,
          hipShift: 6,
          armR: [1.7, 0.5],
          armL: [-0.95, -0.25],
          wrist: -0.15,
          footR: [18, 0],
          footL: [-13, 0],
        }),
      },
      {
        t: 0.26,
        p: P({
          lean: 0.36,
          hipShift: 5,
          armR: [1.15, 0.35],
          armL: [-0.3, -0.35],
          wrist: 0.5,
          footR: [18, 0],
          footL: [-12, 0],
        }),
      },
      { t: 0.46, p: P() },
    ],
  });

  m('heavy', {
    dur: 0.68,
    chain: 0.3,
    hits: [{ from: 0.36, to: 0.46, dmg: 27, reach: 78, knock: 280, hitstop: 0.1, lunge: 20, guardBreak: true }],
    trail: [0.31, 0.52],
    heavy: true,
    pose: [
      { t: 0, p: P() },
      {
        t: 0.17,
        p: P({
          lean: 0.3,
          crouch: 8,
          hipShift: -4,
          armR: [-0.65, -0.35],
          armL: [-0.3, -0.8],
          wrist: 2.95,
          footR: [10, 0],
          footL: [-12, 0],
        }),
      },
      {
        t: 0.31,
        p: P({
          lean: -0.08,
          crouch: 7,
          hipShift: -7,
          armR: [-0.9, -0.3],
          armL: [-0.5, -0.9],
          wrist: 2.8,
          footR: [8, 0],
          footL: [-14, 0],
        }),
      },
      {
        t: 0.39,
        p: P({
          lean: 0.56,
          crouch: 2,
          hipShift: 8,
          armR: [1.3, 0.25],
          armL: [-1.0, -0.1],
          wrist: -0.05,
          footR: [23, 0],
          footL: [-16, 0],
        }),
      },
      {
        t: 0.49,
        p: P({
          lean: 0.42,
          hipShift: 6,
          armR: [0.9, 0.4],
          wrist: 0.45,
          footR: [20, 0],
          footL: [-14, 0],
        }),
      },
      { t: 0.68, p: P() },
    ],
  });

  m('dashAtk', {
    dur: 0.4,
    chain: 0.18,
    hits: [{ from: 0.08, to: 0.2, dmg: 15, reach: 70, knock: 170, hitstop: 0.06, lunge: 12 }],
    trail: [0.03, 0.26],
    pose: [
      {
        t: 0,
        p: P({ lean: 0.4, crouch: 6, armR: [-0.8, -0.3], wrist: 2.2, hipShift: 3 }),
      },
      {
        t: 0.1,
        p: P({
          lean: 0.6,
          crouch: 4,
          hipShift: 9,
          armR: [1.5, 0.3],
          armL: [-0.9, -0.2],
          wrist: 0.1,
          footR: [24, 0],
          footL: [-18, 0],
        }),
      },
      {
        t: 0.24,
        p: P({
          lean: 0.35,
          hipShift: 6,
          armR: [1.0, 0.35],
          wrist: 0.6,
          footR: [20, 0],
          footL: [-15, 0],
        }),
      },
      { t: 0.4, p: P() },
    ],
  });

  m('eSlash', {
    dur: 0.98,
    hits: [{ from: 0.55, to: 0.64, dmg: 9, reach: 56, knock: 120, hitstop: 0.045, lunge: 4 }],
    trail: [0.5, 0.68],
    pose: [
      { t: 0, p: P() },
      {
        t: 0.2,
        p: P({
          lean: -0.2,
          crouch: 3,
          armR: [-1.8, -0.25],
          armL: [0.35, -0.5],
          wrist: -1.4,
          footR: [8, 0],
          footL: [-8, 0],
        }),
      },
      {
        t: 0.5,
        p: P({
          lean: -0.28,
          crouch: 4,
          armR: [-2.2, -0.2],
          armL: [0.5, -0.7],
          wrist: -1.85,
          footR: [9, 0],
          footL: [-10, 0],
        }),
      },
      {
        t: 0.58,
        p: P({
          lean: 0.44,
          crouch: 1,
          hipShift: 5,
          armR: [1.35, 0.4],
          armL: [-0.5, -0.3],
          wrist: 0.4,
          footR: [16, 0],
          footL: [-13, 0],
        }),
      },
      {
        t: 0.7,
        p: P({
          lean: 0.3,
          armR: [0.85, 0.35],
          wrist: 1.0,
          footR: [15, 0],
          footL: [-12, 0],
        }),
      },
      { t: 0.98, p: P() },
    ],
  });

  m('eFast', {
    dur: 0.62,
    hits: [{ from: 0.3, to: 0.38, dmg: 7, reach: 48, knock: 90, hitstop: 0.035, lunge: 6 }],
    trail: [0.26, 0.42],
    pose: [
      { t: 0, p: P() },
      {
        t: 0.12,
        p: P({ lean: -0.2, crouch: 5, armR: [-1.4, -0.2], wrist: -1.1, footR: [8, 0], footL: [-9, 0] }),
      },
      {
        t: 0.28,
        p: P({ lean: 0.3, crouch: 8, armR: [1.4, 0.35], wrist: 0.5, hipShift: 5, footR: [17, 0] }),
      },
      {
        t: 0.4,
        p: P({ lean: 0.45, crouch: 5, armR: [1.0, 0.35], wrist: 0.9, hipShift: 6, footR: [19, 0], footL: [-14, 0] }),
      },
      { t: 0.62, p: P() },
    ],
  });

  m('eSlam', {
    dur: 1.15,
    hits: [{ from: 0.62, to: 0.74, dmg: 18, reach: 68, knock: 240, hitstop: 0.09, lunge: 8, guardBreak: true, shock: true }],
    trail: [0.58, 0.8],
    pose: [
      { t: 0, p: P() },
      {
        t: 0.28,
        p: P({
          lean: -0.32,
          crouch: 4,
          armR: [-2.5, -0.3],
          armL: [-1.8, -0.4],
          wrist: -1.9,
          footR: [10, 0],
          footL: [-12, 0],
        }),
      },
      {
        t: 0.56,
        p: P({
          lean: -0.42,
          crouch: 8,
          armR: [-2.8, -0.2],
          armL: [-2.0, -0.3],
          wrist: -2.2,
          footR: [11, 0],
          footL: [-13, 0],
        }),
      },
      {
        t: 0.64,
        p: P({
          lean: 0.6,
          crouch: 12,
          hipShift: 7,
          armR: [1.1, 0.3],
          armL: [0.9, 0.2],
          wrist: 1.4,
          footR: [19, 0],
          footL: [-16, 0],
        }),
      },
      {
        t: 0.8,
        p: P({ lean: 0.5, crouch: 10, armR: [1.0, 0.35], wrist: 1.7, footR: [18, 0] }),
      },
      { t: 1.15, p: P() },
    ],
  });

  m('shoot', {
    dur: 1.1,
    ranged: true,
    shootAt: 0.76,
    hits: [],
    pose: [
      { t: 0, p: P() },
      {
        t: 0.3,
        p: P({ lean: -0.05, armR: [-1.2, -0.3], armL: [-1.6, -0.4], wrist: -1.2, footR: [8, 0], footL: [-9, 0] }),
      },
      {
        t: 0.85,
        p: P({ lean: -0.02, armR: [-1.45, -0.3], armL: [-1.7, -0.5], wrist: -1.5, footR: [8, 0], footL: [-9, 0] }),
      },
      { t: 1.1, p: P() },
    ],
  });

  m('bossCombo', {
    dur: 1.7,
    hits: [
      { from: 0.5, to: 0.58, dmg: 12, reach: 72, knock: 120, hitstop: 0.05, lunge: 8 },
      { from: 0.88, to: 0.96, dmg: 12, reach: 74, knock: 140, hitstop: 0.05, lunge: 8 },
      { from: 1.24, to: 1.36, dmg: 20, reach: 82, knock: 300, hitstop: 0.1, lunge: 12, guardBreak: true },
    ],
    trail: [0.44, 1.4],
    pose: [
      { t: 0, p: P() },
      {
        t: 0.18,
        p: P({
          lean: -0.26,
          crouch: 3,
          armR: [-2.1, -0.3],
          armL: [0.5, -0.4],
          wrist: -1.6,
          footR: [10, 0],
          footL: [-10, 0],
        }),
      },
      {
        t: 0.48,
        p: P({
          lean: -0.4,
          crouch: 4,
          armR: [-2.5, -0.2],
          armL: [0.7, -0.5],
          wrist: -1.95,
          footR: [11, 0],
          footL: [-12, 0],
        }),
      },
      {
        t: 0.56,
        p: P({ lean: 0.5, crouch: 2, hipShift: 7, armR: [1.6, 0.4], wrist: 0.35, footR: [20, 0], footL: [-14, 0] }),
      },
      {
        t: 0.72,
        p: P({ lean: 0.3, crouch: 2, armR: [1.0, 0.3], wrist: 1.2, footR: [17, 0], footL: [-12, 0] }),
      },
      {
        t: 0.86,
        p: P({ lean: -0.2, crouch: 4, armR: [-1.4, -0.4], wrist: -1.4, footR: [12, 0], footL: [-11, 0] }),
      },
      {
        t: 0.94,
        p: P({ lean: 0.55, crouch: 3, hipShift: 8, armR: [1.7, 0.4], wrist: 0.1, footR: [21, 0], footL: [-15, 0] }),
      },
      {
        t: 1.12,
        p: P({ lean: 0.1, crouch: 3, armR: [-1.9, -0.3], wrist: -1.0, footR: [14, 0], footL: [-12, 0] }),
      },
      {
        t: 1.22,
        p: P({ lean: -0.35, crouch: 6, armR: [-2.3, -0.2], wrist: -1.9, footR: [12, 0], footL: [-13, 0] }),
      },
      {
        t: 1.32,
        p: P({ lean: 0.6, crouch: 4, hipShift: 10, armR: [1.8, 0.45], wrist: 0.2, footR: [24, 0], footL: [-17, 0] }),
      },
      {
        t: 1.5,
        p: P({ lean: 0.35, armR: [1.0, 0.4], wrist: 0.8, footR: [19, 0], footL: [-14, 0] }),
      },
      { t: 1.7, p: P() },
    ],
  });

  m('bossSlam', {
    dur: 1.6,
    hits: [
      { from: 0.75, to: 0.88, dmg: 24, reach: 76, knock: 300, hitstop: 0.11, lunge: 10, guardBreak: true, shock: true },
    ],
    trail: [0.66, 0.95],
    pose: [
      { t: 0, p: P() },
      {
        t: 0.3,
        p: P({ lean: -0.4, crouch: 6, armR: [-2.6, -0.2], armL: [-2.2, -0.3], wrist: -2.0, footR: [12, 0], footL: [-14, 0] }),
      },
      {
        t: 0.65,
        p: P({ lean: -0.5, crouch: 10, armR: [-2.9, -0.2], armL: [-2.4, -0.2], wrist: -2.4, footR: [13, 0], footL: [-15, 0] }),
      },
      {
        t: 0.8,
        p: P({ lean: 0.65, crouch: 14, hipShift: 8, armR: [1.2, 0.25], armL: [1.0, 0.15], wrist: 1.4, footR: [22, 0], footL: [-18, 0] }),
      },
      {
        t: 1.1,
        p: P({ lean: 0.55, crouch: 12, armR: [1.1, 0.3], wrist: 1.75, footR: [20, 0] }),
      },
      { t: 1.6, p: P() },
    ],
  });

  m('bossCharge', {
    dur: 1.0,
    hits: [{ from: 0.32, to: 0.52, dmg: 18, reach: 50, knock: 260, hitstop: 0.08, lunge: 70, guardBreak: true }],
    trail: [0.25, 0.55],
    charge: true,
    pose: [
      { t: 0, p: P() },
      {
        t: 0.2,
        p: P({ lean: 0.2, crouch: 6, armR: [0.8, -0.6], wrist: 2.6, footR: [10, 0], footL: [-14, 0] }),
      },
      {
        t: 0.34,
        p: P({ lean: 0.7, crouch: 8, hipShift: 8, armR: [1.5, 0.3], wrist: 0.0, footR: [22, 0], footL: [-20, 0] }),
      },
      { t: 0.62, p: P({ lean: 0.55, crouch: 4, armR: [1.1, 0.2], wrist: -0.3, footR: [18, 0] }) },
      { t: 1.0, p: P() },
    ],
  });

  // ---------------------------------------------------------------- configs
  const CONFIG = {
    player: { hp: 100, speed: 98, scale: 1, mass: 1 },
    ronin: { hp: 34, speed: 52, scale: 1, mass: 1.1, attack: 'eSlash', range: 56, aggro: 0.75 },
    ninja: { hp: 27, speed: 82, scale: 0.94, mass: 0.8, attack: 'eFast', range: 46, aggro: 1 },
    archer: { hp: 24, speed: 42, scale: 1, mass: 0.9, attack: 'shoot', range: 230, aggro: 0.45 },
    brute: { hp: 92, speed: 35, scale: 1.3, mass: 2.2, attack: 'eSlam', range: 60, aggro: 0.6, poise: true },
    boss: {
      hp: 330,
      speed: 56,
      scale: 1.4,
      mass: 3,
      attack: 'bossCombo',
      range: 74,
      aggro: 1,
      poise: true,
      boss: true,
    },
  };
  BS.fighterConfig = CONFIG;

  function skeleton(pose) {
    const pelvis = { x: pose.hipShift, y: -44 + pose.crouch };
    const chest = { x: pelvis.x + Math.sin(pose.lean) * SEG.torso, y: pelvis.y - Math.cos(pose.lean) * SEG.torso };
    const head = {
      x: chest.x + Math.sin(pose.lean + pose.head) * SEG.neck,
      y: chest.y - Math.cos(pose.lean + pose.head) * SEG.neck,
    };
    const sideX = Math.cos(pose.lean) * SEG.shoulder;
    const sideY = Math.sin(pose.lean) * SEG.shoulder;
    const shF = { x: chest.x + sideX, y: chest.y + sideY };
    const shB = { x: chest.x - sideX, y: chest.y - sideY };
    const hipF = { x: pelvis.x + SEG.hip, y: pelvis.y + 1 };
    const hipB = { x: pelvis.x - SEG.hip, y: pelvis.y + 1 };

    function arm(sh, ang) {
      const elbow = { x: sh.x + Math.sin(ang[0]) * SEG.armU, y: sh.y + Math.cos(ang[0]) * SEG.armU };
      const hand = {
        x: elbow.x + Math.sin(ang[0] + ang[1]) * SEG.armF,
        y: elbow.y + Math.cos(ang[0] + ang[1]) * SEG.armF,
      };
      return { elbow, hand, ang };
    }

    function leg(hip, target) {
      const tx = target[0],
        ty = target[1];
      let dx = tx - hip.x,
        dy = ty - hip.y;
      let d = Math.hypot(dx, dy);
      d = U.clamp(d, 6, SEG.thigh + SEG.shin - 0.6);
      const base = Math.atan2(dx, dy);
      let cosA = (d * d + SEG.thigh * SEG.thigh - SEG.shin * SEG.shin) / (2 * d * SEG.thigh);
      cosA = U.clamp(cosA, -1, 1);
      const hipAng = base + Math.acos(cosA);
      const knee = { x: hip.x + Math.sin(hipAng) * SEG.thigh, y: hip.y + Math.cos(hipAng) * SEG.thigh };
      const shinAng = Math.atan2(tx - knee.x, ty - knee.y);
      return { hipAng, kneeAng: shinAng - hipAng, knee, ankle: { x: tx, y: ty } };
    }

    const legF = leg(hipF, pose.footR);
    const legB = leg(hipB, pose.footL);
    const armF = arm(shF, pose.armR);
    const armB = arm(shB, pose.armL);
    return { pelvis, chest, head, shF, shB, armF, armB, legF, legB };
  }

  function weaponTip(pose, skel, sprite) {
    const ax = sprite.ax,
      ay = sprite.ay;
    const w = sprite.c.width,
      h = sprite.c.height;
    const tipX = w - 8,
      tipY = h / 2 - 3;
    const baseX = ax + 10,
      baseY = ay;
    const hand = skel.armF.hand;
    const a = pose.wrist;
    const cos = Math.cos(a),
      sin = Math.sin(a);
    const tx = hand.x + (tipX - ax) * cos - (tipY - ay) * sin;
    const ty = hand.y + (tipX - ax) * sin + (tipY - ay) * cos;
    const bx = hand.x + (baseX - ax) * cos - (baseY - ay) * sin;
    const by = hand.y + (baseX - ax) * sin + (baseY - ay) * cos;
    return { bx, by, tx, ty, hand };
  }

  // ---------------------------------------------------------------- fighter
  class Fighter {
    constructor(type, x, game, opts) {
      opts = opts || {};
      this.game = game;
      this.type = type;
      this.cfg = CONFIG[type];
      this.parts = A.chars[type];
      this.scale = this.cfg.scale;
      this.maxHp = this.hp = opts.hp || this.cfg.hp;
      this.x = x;
      this.y = GY;
      this.vx = 0;
      this.facing = opts.facing || 1;
      this.state = opts.spawn ? 'spawn' : 'idle';
      this.stateT = 0;
      this.time = Math.random() * 10;
      this.animT = 0;
      this.attack = null;
      this.comboStage = 0;
      this.comboTimer = 0;
      this.buffered = false;
      this.moveX = 0;
      this.invulnT = 0;
      this.hurtT = 0;
      this.hitFlash = 0;
      this.staggerT = 0;
      this.spawnT = opts.spawn ? 0.9 : 0;
      this.deadT = 0;
      this.deathRot = 0;
      this.dashT = 0;
      this.dashCd = 0;
      this.throwCd = 0;
      this.parryT = 0;
      this.blockHeld = false;
      this.ki = 0;
      this.trail = [];
      this.afterimages = [];
      this.hitTrailT = 0;
      this.lastComboAt = 0;
      this.hpShowT = 0;
      this.isPlayer = type === 'player';
      this.isBoss = !!this.cfg.boss;
      this.aiTimer = U.rand(0.4, 1.1);
      this.aiState = 'approach';
      this.attackCd = U.rand(0.5, 1.5);
      this.shotFired = false;
      this.specialHitSet = new Set();
      this.poiseBroken = 0;
      this.spawnX = x;
      this.scarfPts = null;
      this.blade = null;
      this.alpha = 1;
      this.lastHitBy = null;
      this.url = null;
      this.pose = basePose();
      this.skel = skeleton(this.pose);
      if (this.isPlayer) {
        this.hp = this.maxHp;
        this.ki = 0;
      }
    }

    get alive() {
      return this.state !== 'dead';
    }

    get canAct() {
      return this.state !== 'dead' && this.state !== 'hurt' && this.state !== 'stagger' && this.state !== 'special';
    }

    faceTo(x) {
      if (this.x === x) return;
      this.facing = x > this.x ? 1 : -1;
    }

    // ------------------------------------------------------------ input/actions
    pressAttack() {
      if (this.state === 'dead' || this.state === 'hurt' || this.state === 'stagger' || this.state === 'spawn') return;
      if (this.state === 'attack') {
        if (this.attack.t >= this.attack.def.chain && !this.attack.def.heavy) {
          this.chainAttack();
        } else {
          this.buffered = true;
        }
        return;
      }
      if (this.state === 'throw') return;
      if (this.state === 'dash') {
        this.startAttack('dashAtk');
        return;
      }
      this.comboStage = 0;
      this.startAttack('p1');
    }

    chainAttack() {
      const next = this.comboStage === 0 ? 1 : this.comboStage === 1 ? 2 : this.comboStage === 2 ? 3 : 1;
      this.comboStage = next;
      this.startAttack('p' + next);
    }

    pressHeavy() {
      if (this.state === 'attack') {
        if (this.attack.t >= this.attack.def.chain * 0.7) this.startAttack('heavy');
        return;
      }
      if (!this.canAct || this.state === 'throw') return;
      this.comboStage = 0;
      this.startAttack('heavy');
    }

    pressThrow() {
      if (!this.canAct || this.state === 'throw' || this.state === 'attack' || this.throwCd > 0) return;
      this.state = 'throw';
      this.stateT = 0;
      this.throwCd = 0.4;
      this.throwFired = false;
      if (this.isPlayer && BS.audio) BS.audio.throwSound();
    }

    pressBlock(down) {
      if (this.state === 'dead' || this.state === 'hurt' || this.state === 'stagger') return;
      if (down) {
        if (this.state === 'attack') return;
        if (this.state !== 'block' && this.state !== 'parry') {
          this.state = 'parry';
          this.parryT = 0;
          this.parryWindow = 0.22;
        }
      } else if (this.state === 'block' || this.state === 'parry') {
        this.state = 'idle';
      }
    }

    pressDash() {
      if (!this.canAct || this.state === 'attack' || this.state === 'throw' || this.dashCd > 0) return;
      this.state = 'dash';
      this.dashT = 0;
      this.dashCd = 0.62;
      this.invulnT = Math.max(this.invulnT, 0.24);
      this.vx = this.facing * 330;
      this.afterimages.length = 0;
      if (BS.audio) BS.audio.noiseBurst(0.18, 1400, 0.06, 'highpass');
    }

    startSpecial() {
      if (this.ki < 100 || this.state === 'dead' || this.state === 'special') return false;
      this.ki = 0;
      this.state = 'special';
      this.stateT = 0;
      this.specialT = 0;
      this.invulnT = 3;
      this.specialHitSet = new Set();
      this.afterimages.length = 0;
      this.game.slowmo(0.5, 0.3);
      this.game.flashLevel = 1;
      if (BS.audio) BS.audio.special();
      return true;
    }

    startAttack(name) {
      const def = MOVES[name];
      if (!def) return;
      this.state = 'attack';
      this.attack = { def, t: 0, hits: new Set(), fired: false };
      this.buffered = false;
      this.vx = 0;
      this.hitFlash = 0;
      if (this.isPlayer && BS.audio) {
        if (def.heavy) BS.audio.heavySlash();
        else BS.audio.slash();
      }
    }

    stagger(game) {
      if (this.state === 'dead') return;
      this.state = 'stagger';
      this.staggerT = 0.9;
      this.attack = null;
      this.vx = 0;
      if (!this.isPlayer) {
        this.hpShowT = 2;
        game.spawnSparks(this.x, GY - 62, -this.facing, 8, ['#fff', '#ffd36a']);
      }
    }

    receiveHit(hit, from, game) {
      if (this.state === 'dead') return null;
      if (this.invulnT > 0 || this.state === 'spawn') return null;
      if (this.state === 'dash' && this.isPlayer) return null;

      const facingFrom = from.x > this.x ? 1 : -1;
      let blocked = false,
        parried = false;
      if (this.isPlayer && (this.state === 'parry' || this.state === 'block')) {
        if (!hit.guardBreak || this.state === 'parry') {
          if (this.state === 'parry' && this.parryT < (this.parryWindow || 0.22)) {
            parried = true;
          } else {
            blocked = true;
          }
        }
      }

      if (parried) {
        this.parryT = 0;
        this.ki = Math.min(100, this.ki + 26);
        this.state = 'block';
        game.onParry(this, from);
        from.stagger(game);
        return { parried: true };
      }

      let dmg = hit.dmg;
      if (blocked) {
        dmg = Math.ceil(dmg * 0.22);
        this.ki = Math.min(100, this.ki + 5);
        this.vx += facingFrom * 46;
        game.spawnSparks(this.x + this.facing * 12, GY - 58, -this.facing, 7);
        game.shake(2, 0.12);
        game.hitstop = Math.max(game.hitstop, 0.03);
        if (BS.audio) BS.audio.block();
      } else {
        this.ki = Math.min(100, this.ki + (this.isPlayer ? 3 : 0));
        game.bloodBurst(this.x, GY - 62, -this.facing, dmg > 16);
        game.spawnSparks(this.x, GY - 62, -this.facing, 5);
        this.vx += facingFrom * (hit.knock || 80) * (this.isBoss ? 0.16 : this.cfg.mass > 1.5 ? 0.45 : 1);
        game.shake(dmg > 14 ? 6 : 3, dmg > 14 ? 0.28 : 0.16);
        if (BS.audio) BS.audio.hit(dmg > 15);
        this.hitFlash = 0.12;
        if (this.isPlayer) {
          game.effects.screenRed = 0.4;
          game.hitstop = Math.max(game.hitstop, 0.045);
          if (BS.audio) BS.audio.playerHit();
        }
      }

      this.hp -= dmg;
      this.hpShowT = 2.4;
      if (this.hp <= 0) {
        this.die(game, from);
        return { killed: true };
      }

      if (!blocked) {
        if (!(this.cfg.poise && !hit.guardBreak) || this.isPlayer) {
          this.state = 'hurt';
          this.hurtT = this.isPlayer ? 0.34 : 0.26;
          this.attack = null;
        } else {
          this.poiseBroken++;
          if (this.poiseBroken > 3) {
            this.state = 'stagger';
            this.staggerT = 1.1;
            this.poiseBroken = 0;
            this.attack = null;
          }
        }
      }
      return { blocked, dmg };
    }

    die(game, killer) {
      if (this.state === 'dead') return;
      this.state = 'dead';
      this.deadT = 0;
      this.attack = null;
      this.vx = (killer ? Math.sign(this.x - killer.x) : 1) * 110;
      game.spawnSparks(this.x, GY - 58, 1, 10);
      game.bloodBurst(this.x, GY - 56, killer ? Math.sign(this.x - killer.x) || 1 : 1, true);
      game.hitstop = Math.max(game.hitstop, 0.09);
      game.shake(7, 0.4);
      if (this.isPlayer) {
        game.onPlayerDeath();
        return;
      }
      // dismemberment
      const d = Math.sign(this.x - (killer ? killer.x : this.x - 1)) || 1;
      const chance = this.isBoss ? 1 : U.chance(0.55);
      if (chance) {
        game.effects.gib(this.type, this.x, GY - 92, d, this.parts.head, 'head');
        game.effects.gib(this.type, this.x, GY - 16, d, this.parts.armU, 'arm');
        game.effects.bloodBurst(this.x, GY - 90, d, true);
        game.effects.stain(this.x, 250, 8, 0.6);
      }
      game.onKill(this, killer);
      if (this.isBoss) game.onBossKilled(this);
    }

    // ------------------------------------------------------------ update
    update(dt, game) {
      this.time += dt;
      this.animT += dt;
      this.invulnT = Math.max(0, this.invulnT - dt);
      this.hurtT = Math.max(0, this.hurtT - dt);
      this.staggerT = Math.max(0, this.staggerT - dt);
      this.dashCd = Math.max(0, this.dashCd - dt);
      this.throwCd = Math.max(0, this.throwCd - dt);
      this.hitFlash = Math.max(0, this.hitFlash - dt);
      this.hpShowT = Math.max(0, this.hpShowT - dt);
      this.comboTimer += dt;
      if (this.comboTimer > 0.95) this.comboStage = 0;
      if (this.stateT != null) this.stateT += dt;

      if (this.state === 'dead') {
        this.deadT += dt;
        this.deathRot = Math.min(1.5, this.deathRot + dt * 4);
        this.vx *= 0.9;
        this.x += this.vx * dt;
        return;
      }

      if (this.state === 'spawn') {
        this.spawnT -= dt;
        if (this.spawnT <= 0) this.state = 'idle';
        this.vx = 0;
        this.updateVisuals(dt, game);
        return;
      }

      if (this.state === 'stagger') {
        this.vx *= 0.92;
        this.x += this.vx * dt;
        if (this.staggerT <= 0) this.state = 'idle';
        this.pose = P({ lean: -0.35, crouch: 6, armR: [0.7, -0.9], armL: [0.5, -0.9], wrist: 2.6, head: 0.25 });
        this.clampX(game);
        this.updateVisuals(dt, game);
        return;
      }

      if (this.state === 'hurt') {
        this.x += this.vx * dt;
        this.vx *= 0.9;
        if (this.hurtT <= 0) this.state = 'idle';
        this.pose = P({
          lean: -0.38,
          crouch: 2,
          head: -0.2,
          armR: [0.85, -0.6],
          armL: [0.7, -0.8],
          wrist: 2.2,
          footR: [11, 0],
          footL: [-9, 0],
        });
        this.clampX(game);
        this.updateVisuals(dt, game);
        return;
      }

      if (this.state === 'special') {
        this.specialT += dt;
        this.x += this.facing * 300 * dt;
        this.clampX(game);
        for (const e of game.enemies) {
          if (e.state === 'dead') continue;
          if (!this.specialHitSet.has(e) && Math.abs(e.x - this.x) < 58) {
            this.specialHitSet.add(e);
            game.specialHit(this, e);
          }
        }
        if (this.specialT > 0.62) {
          this.state = 'idle';
          this.specialT = 0;
          this.invulnT = 0.5;
          game.shake(8, 0.4);
        }
        this.pose = P({
          lean: 0.45,
          crouch: 4,
          hipShift: 5,
          armR: [-0.2, 0.25],
          armL: [-0.5, -0.1],
          wrist: -0.15,
          footR: [22, 0],
          footL: [-18, 0],
        });
        this.updateVisuals(dt, game, true);
        return;
      }

      if (this.state === 'attack') {
        const atk = this.attack;
        const def = atk.def;
        const prevT = atk.t;
        atk.t += dt;
        const t = atk.t;
        // lunge on hit
        for (const h of def.hits) {
          if (prevT < h.from && t >= h.from && h.lunge) {
            this.x += this.facing * h.lunge;
            game.spawnDust(this.x - this.facing * 8, GY, 3, -this.facing);
          }
          if (h.shock && prevT < h.to && t >= h.to) {
            game.shockwave(this.x + this.facing * 30, h.dmg);
          }
        }
        // ranged shot
        if (def.ranged && !atk.fired && t >= def.shootAt) {
          atk.fired = true;
          game.spawnEnemyArrow(this, def.arrowSpeed || 235, def.dmg || 10);
        }
        // chain buffer
        if (this.buffered && t >= (def.chain || 0.15) && !def.heavy && this.isPlayer) {
          this.buffered = false;
          this.chainAttack();
          return;
        }
        if (t >= def.dur) {
          this.state = 'idle';
          this.attack = null;
          this.comboTimer = 0;
        }
        this.pose = sampleKeys(def.pose, Math.min(t, def.dur), def.dur);
        const skel = skeleton(this.pose);
        this.skel = skel;
        if (def.trail && t >= def.trail[0] && t <= def.trail[1]) {
          const tip = weaponTip(this.pose, skel, this.parts.weapon);
          const bx = this.x + this.facing * tip.bx,
            tx = this.x + this.facing * tip.tx;
          this.trail.unshift({ bx, by: GY + tip.by, tx, ty: GY + tip.ty, age: 0 });
          if (this.trail.length > 9) this.trail.pop();
        }
        this.updateVisuals(dt, game, def.trail && t >= def.trail[0] && t <= def.trail[1]);
        return;
      }

      if (this.state === 'throw') {
        this.stateT += 0;
        this.updateThrow(dt, game);
        this.updateVisuals(dt, game);
        return;
      }

      if (this.state === 'dash') {
        this.dashT += dt;
        this.x += this.vx * dt;
        this.vx *= 0.94;
        if (this.dashT > 0.2) {
          this.state = 'idle';
          this.vx *= 0.3;
        }
        this.pose = P({
          lean: 0.5,
          crouch: 7,
          hipShift: 6,
          armR: [0.7, -0.4],
          armL: [0.5, -0.7],
          wrist: 2.6,
          footR: [18, -3],
          footL: [-16, -2],
        });
        if (this.isPlayer && game.quality < 2 && Math.random() < 0.6) {
          this.afterimages.push({ x: this.x, pose: clonePose(this.pose), facing: this.facing, life: 0.22 });
        }
        this.clampX(game);
        this.updateVisuals(dt, game, true);
        return;
      }

      if (this.state === 'parry') {
        this.parryT += dt;
        if (this.parryT > (this.parryWindow || 0.22) && this.blockHeld) {
          this.state = 'block';
          this.parryT = 0.999;
        } else if (this.parryT > 0.36 && !this.blockHeld) {
          this.state = 'idle';
        }
        this.x += this.vx * dt;
        this.vx *= 0.9;
        this.pose = blockPose(this.parryT < 0.1);
        this.clampX(game);
        this.updateVisuals(dt, game);
        return;
      }

      if (this.state === 'block') {
        this.x += this.vx * dt;
        this.vx *= 0.9;
        if (!this.blockHeld) this.state = 'idle';
        this.pose = blockPose(false);
        this.clampX(game);
        this.updateVisuals(dt, game);
        return;
      }

      // player locomotion
      if (this.isPlayer) {
        const moving = this.moveX !== 0;
        if (moving) {
          this.facing = this.moveX > 0 ? 1 : -1;
          this.vx = this.moveX * this.cfg.speed;
          this.state = 'run';
        } else {
          this.vx *= 0.8;
          this.state = 'idle';
        }
        this.x += this.vx * dt;
        this.clampX(game);
        this.pose = moving ? runPose(this.animT, this.facing) : idlePose(this.animT);
        this.updateVisuals(dt, game);
        return;
      }

      // enemy AI
      this.updateAI(dt, game);
      this.updateVisuals(dt, game);
    }

    updateThrow(dt, game) {
      if (this.stateT < 0) this.stateT = 0;
      // stateT accumulates in update() before this call
      const t = this.stateT;
      if (this.isPlayer && !this.throwFired && t >= 0.11) {
        this.throwFired = true;
        game.spawnPlayerShuriken(this);
      }
      if (t >= 0.3) this.state = 'idle';
      this.pose = P({
        lean: 0.12,
        crouch: 2,
        armR: [-0.4, 0.3],
        armL: [-1.5, 0.4],
        wrist: 2.2,
        footR: [10, 0],
        footL: [-9, 0],
      });
    }

    updateAI(dt, game) {
      const player = game.player;
      if (!player || player.state === 'dead') {
        this.pose = idlePose(this.animT);
        return;
      }
      const dx = player.x - this.x;
      const dist = Math.abs(dx);
      const dir = Math.sign(dx) || 1;
      this.aiTimer -= dt;
      this.attackCd -= dt;

      if (this.aiTimer <= 0) {
        this.aiTimer = U.rand(0.4, 1.2);
        if (dist > (this.cfg.range || 60) + 30) this.aiState = 'approach';
        else if (U.chance(0.7)) this.aiState = 'hold';
        else this.aiState = 'strafe';
      }

      // archers keep distance and shoot
      if (this.type === 'archer') {
        this.facing = dir;
        if (dist < 90) {
          this.vx = -dir * this.cfg.speed;
          this.x += this.vx * dt;
          this.state = 'run';
          this.pose = runPose(this.animT, -this.facing);
        } else if (this.attackCd <= 0 && dist < 250) {
          this.attackCd = U.rand(1.8, 2.8);
          this.startAttack('shoot');
          this.vx = 0;
        } else {
          this.vx = 0;
          this.state = 'idle';
          this.pose = idlePose(this.animT);
        }
        this.clampX(game);
        return;
      }

      // face player unless attacking
      if (dist > 6) this.facing = dir;

      if (this.type === 'ninja' && dist < 55 && this.attackCd <= 0 && U.chance(0.45)) {
        // blink behind the player
        const behind = player.x - player.facing * 44;
        if (behind > 24 && behind < game.worldW - 24) {
          game.spawnSmoke(this.x, this);
          this.x = behind;
          this.facing = player.x > this.x ? 1 : -1;
          this.attackCd = U.rand(1.2, 2);
          game.spawnSmoke(this.x, this);
          this.afterimages.push({ x: this.x, pose: idlePose(this.animT), facing: this.facing, life: 0.3 });
        }
      }

      if (this.attackCd <= 0 && dist < (this.cfg.range || 60)) {
        if (this.isBoss) {
          const r = Math.random();
          const mv = r < 0.45 ? 'bossCombo' : r < 0.75 ? 'bossSlam' : 'bossCharge';
          this.startAttack(mv);
          this.attackCd = U.rand(1.0, 1.8);
        } else {
          this.startAttack(this.cfg.attack);
          this.attackCd = U.rand(1.5, 2.7) / (this.cfg.aggro || 1);
        }
        this.vx = 0;
        return;
      }

      // movement
      if (dist > (this.cfg.range || 60) * 0.85) {
        this.vx = dir * this.cfg.speed * (this.isBoss ? 1.1 : 1);
        this.state = 'run';
        this.pose = runPose(this.animT, dir);
      } else if (this.aiState === 'strafe') {
        this.vx = -dir * this.cfg.speed * 0.4;
        this.state = 'run';
        this.pose = runPose(this.animT, -dir);
      } else {
        this.vx *= 0.85;
        this.state = 'idle';
        this.pose = idlePose(this.animT);
      }
      this.x += this.vx * dt;
      this.clampX(game);
    }

    clampX(game) {
      this.x = U.clamp(this.x, 22, game.worldW - 22);
    }

    updateVisuals(dt, game, fast) {
      this.skel = skeleton(this.pose || basePose());
      // update trail fade
      if (this.trail.length) {
        for (const p of this.trail) p.age += dt;
        while (this.trail.length && this.trail[this.trail.length - 1].age > 0.24) this.trail.pop();
      }
      // afterimages
      for (let i = this.afterimages.length - 1; i >= 0; i--) {
        this.afterimages[i].life -= dt;
        if (this.afterimages[i].life <= 0) this.afterimages.splice(i, 1);
      }
      // scarf
      if (this.isPlayer || this.type === 'ninja' || this.isBoss) {
        this.updateScarf(dt);
      }
    }

    updateScarf(dt) {
      const skel = this.skel;
      const anchor = { x: skel.chest.x - 3, y: skel.chest.y - 8 };
      if (!this.scarfPts) {
        this.scarfPts = [];
        for (let i = 0; i < 8; i++) this.scarfPts.push({ x: anchor.x - i * 4, y: anchor.y + i * 2 });
      }
      const wind = Math.sin(this.time * 3.1) * 2.4 + 1.8;
      this.scarfPts[0].x = anchor.x;
      this.scarfPts[0].y = anchor.y;
      for (let i = 1; i < this.scarfPts.length; i++) {
        const p = this.scarfPts[i];
        const tx = anchor.x - i * 4 + Math.sin(this.time * 4 + i * 0.7) * (i * 0.5);
        const ty = anchor.y + i * 2.6 + wind * i * 0.5 + Math.cos(this.time * 3 + i) * i * 0.3;
        p.x = U.lerp(p.x, tx, Math.min(1, dt * 14));
        p.y = U.lerp(p.y, ty, Math.min(1, dt * 14));
      }
    }

    // ------------------------------------------------------------ render
    draw(ctx, camX, game) {
      const sx = this.x - camX;
      if (sx < -120 || sx > 632) return;
      if (this.state === 'dead' && this.deadT > 3.2) return;
      const fade = this.state === 'dead' ? Math.max(0, 1 - (this.deadT - 1.8) / 1.4) : 1;
      if (fade <= 0) return;
      const skel = this.skel || skeleton(this.pose);

      // ground shadow
      ctx.save();
      ctx.globalAlpha = 0.42 * fade;
      ctx.fillStyle = '#050408';
      ctx.beginPath();
      ctx.ellipse(sx, GY + 1, 24 * this.scale, 5.5 * this.scale, 0, 0, TAU);
      ctx.fill();
      ctx.restore();

      // ghosts
      for (const gh of this.afterimages) {
        this.drawBody(ctx, gh.x - camX, gh.pose, gh.facing, 0.16 * (gh.life / 0.24), this.state, true);
      }

      ctx.save();
      ctx.globalAlpha = fade;
      if (this.invulnT > 0 && this.state !== 'dead' && Math.floor(this.time * 24) % 2 === 0) ctx.globalAlpha *= 0.55;
      this.drawBody(ctx, sx, this.pose, this.facing, ctx.globalAlpha, this.state, false);
      ctx.restore();

      // attack telegraph
      if (this.state === 'attack' && !this.isPlayer) {
        const t = this.attack.t;
        const nextHit = this.attack.def.hits.find((h) => t < h.from);
        if (nextHit) {
          const pulse = 0.5 + Math.sin(this.time * 22) * 0.5;
          ctx.save();
          ctx.globalAlpha = 0.55 + pulse * 0.45;
          A.drawText(ctx, '!', sx, GY - 124 * this.scale, 2, '#ff3b30', 'center', '#2a0507');
          ctx.restore();
        }
      }

      // blade trail
      if (this.trail.length > 1) {
        game.effects.drawTrail(ctx, this.trail, camX, null);
      }

      // health bar (non-boss enemies)
      if (!this.isPlayer && !this.isBoss && this.hp < this.maxHp && this.state !== 'dead' && this.hpShowT > 0) {
        const w = 30;
        const x = sx - w / 2;
        const y = GY - 118 * this.scale;
        ctx.fillStyle = '#07060a';
        ctx.fillRect(x - 1, y - 1, w + 2, 4);
        ctx.fillStyle = '#2a0b0f';
        ctx.fillRect(x, y, w, 2);
        ctx.fillStyle = '#b81c25';
        ctx.fillRect(x, y, w * Math.max(0, this.hp / this.maxHp), 2);
      }
    }

    drawBody(ctx, sx, pose, facing, alpha, state, ghost) {
      const s = this.scale;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(sx, GY);
      if (state === 'dead' && !ghost) {
        ctx.translate(0, -2);
        ctx.rotate(-this.deathRot * 0.6);
        ctx.translate(0, this.deathRot * 14);
      }
      ctx.scale(facing * s, s);
      const skel = skeleton(pose || basePose());
      const parts = this.parts;

      // scarf / cape behind
      if ((this.isPlayer || this.type === 'ninja' || this.isBoss) && this.scarfPts && !ghost) {
        const pts = this.scarfPts;
        ctx.lineCap = 'butt';
        const tattered = this.isBoss ? 4 : 3;
        ctx.strokeStyle = this.isBoss ? '#1a0b10' : parts.scarf;
        ctx.lineWidth = tattered;
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
        ctx.stroke();
        ctx.strokeStyle = parts.scarfHi;
        ctx.lineWidth = this.isBoss ? 1.5 : 1.4;
        ctx.beginPath();
        for (let i = 1; i < pts.length; i++) {
          if (i === 1) ctx.moveTo(pts[i].x, pts[i].y);
          else ctx.lineTo(pts[i].x, pts[i].y);
        }
        ctx.stroke();
        // ragged tip
        ctx.fillStyle = parts.scarfHi;
        const tip = pts[pts.length - 1];
        ctx.fillRect(tip.x - 1, tip.y - 2, 3, 5);
      }

      // back leg
      this.drawLeg(ctx, skel, 'B', pose, parts, false);
      // back arm
      this.drawArm(ctx, skel.armB, parts, pose, false);
      // scabbard
      if (parts.scabbard) {
        ctx.save();
        ctx.translate(skel.pelvis.x - 2, skel.pelvis.y - 1);
        ctx.rotate(2.98);
        ctx.drawImage(parts.scabbard.c, -parts.scabbard.ax, -parts.scabbard.ay);
        ctx.restore();
      }
      // skirt
      ctx.save();
      ctx.translate(skel.pelvis.x, skel.pelvis.y + 2);
      ctx.drawImage(parts.skirt.c, -parts.skirt.ax, -parts.skirt.ay);
      ctx.restore();
      // torso
      ctx.save();
      ctx.translate(skel.pelvis.x, skel.pelvis.y);
      ctx.rotate(pose.lean);
      ctx.drawImage(parts.torso.c, -parts.torso.ax, -parts.torso.ay);
      ctx.restore();
      // shoulders
      this.drawShoulder(ctx, skel.shB, pose.lean - 0.15, parts, true);
      this.drawShoulder(ctx, skel.shF, pose.lean + 0.1, parts, false);
      // head
      ctx.save();
      ctx.translate(skel.head.x, skel.head.y + 2);
      ctx.rotate(pose.lean + pose.head);
      ctx.drawImage(parts.head.c, -parts.head.ax, -parts.head.ay);
      ctx.restore();
      // front leg
      this.drawLeg(ctx, skel, 'F', pose, parts, true);
      // front arm
      this.drawArm(ctx, skel.armF, parts, pose, true);
      // weapon
      const w = parts.weapon;
      ctx.save();
      ctx.translate(skel.armF.hand.x, skel.armF.hand.y);
      if (this.type === 'archer') {
        ctx.rotate(-0.1);
        ctx.drawImage(w.c, -w.ax, -w.ay);
      } else {
        ctx.rotate(pose.wrist);
        ctx.drawImage(w.c, -w.ax, -w.ay);
        // glint during windup
        if (this.state === 'attack' && this.attack) {
          const t = this.attack.t;
          const nh = this.attack.def.hits.find((h) => t < h.from);
          if (nh && Math.sin(this.time * 30) > 0) {
            ctx.fillStyle = 'rgba(230,240,255,0.85)';
            ctx.fillRect(w.c.width - 16, w.c.height / 2 - 3, 3, 2);
          }
        }
      }
      ctx.restore();

      // hit flash
      if (!ghost && this.hitFlash > 0) {
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = this.hitFlash * 2.2;
        ctx.fillStyle = '#ff5a4a';
        ctx.beginPath();
        ctx.ellipse(skel.chest.x, skel.chest.y, 18, 22, 0, 0, TAU);
        ctx.fill();
        ctx.globalCompositeOperation = 'source-over';
      }

      if (!ghost && this.state === 'spawn') {
        // smoke hides the body
      }
      ctx.restore();
    }

    drawLeg(ctx, skel, which, pose, parts, front) {
      const leg = which === 'F' ? skel.legF : skel.legB;
      const hip = which === 'F' ? { x: skel.pelvis.x + SEG.hip, y: skel.pelvis.y + 1 } : { x: skel.pelvis.x - SEG.hip, y: skel.pelvis.y + 1 };
      ctx.save();
      ctx.translate(hip.x, hip.y);
      ctx.rotate(leg.hipAng);
      ctx.drawImage(parts.thigh.c, -parts.thigh.ax, -parts.thigh.ay);
      ctx.restore();
      ctx.save();
      ctx.translate(leg.knee.x, leg.knee.y);
      ctx.rotate(leg.hipAng + leg.kneeAng);
      ctx.drawImage(parts.shin.c, -parts.shin.ax, -parts.shin.ay);
      ctx.restore();
      ctx.save();
      ctx.translate(leg.ankle.x, leg.ankle.y);
      ctx.rotate(0.04);
      ctx.drawImage(parts.foot.c, -parts.foot.ax, -parts.foot.ay + 1);
      ctx.restore();
    }

    drawArm(ctx, arm, parts, pose, front) {
      ctx.save();
      ctx.translate(arm.ang[0] === undefined ? 0 : 0, 0);
      ctx.restore();
      // shoulder joint is arm's parent: recompute from stored sh? use geometry
      ctx.save();
      // find shoulder from elbow/angle
      const sh = {
        x: arm.elbow.x - Math.sin(arm.ang[0]) * SEG.armU,
        y: arm.elbow.y - Math.cos(arm.ang[0]) * SEG.armU,
      };
      ctx.translate(sh.x, sh.y);
      ctx.rotate(arm.ang[0]);
      ctx.drawImage(parts.armU.c, -parts.armU.ax, -parts.armU.ay);
      ctx.restore();
      ctx.save();
      ctx.translate(arm.elbow.x, arm.elbow.y);
      ctx.rotate(arm.ang[0] + arm.ang[1]);
      ctx.drawImage(parts.armF.c, -parts.armF.ax, -parts.armF.ay);
      ctx.restore();
    }

    drawShoulder(ctx, sh, rot, parts, back) {
      ctx.save();
      ctx.translate(sh.x + (back ? -2 : 2), sh.y);
      ctx.rotate(rot + (back ? 0.4 : 0.2));
      ctx.drawImage(parts.shoulder.c, -parts.shoulder.ax, -parts.shoulder.ay);
      ctx.restore();
    }
  }

  function clonePose(p) {
    return {
      lean: p.lean,
      head: p.head,
      crouch: p.crouch,
      hipShift: p.hipShift,
      armR: [p.armR[0], p.armR[1]],
      armL: [p.armL[0], p.armL[1]],
      wrist: p.wrist,
      footR: [p.footR[0], p.footR[1]],
      footL: [p.footL[0], p.footL[1]],
    };
  }

  function idlePose(t) {
    const b = Math.sin(t * 2.1);
    const b2 = Math.sin(t * 2.1 + 0.5);
    return P({
      lean: 0.035 + b * 0.01,
      crouch: 0.7 + b * 0.5,
      armR: [0.3 + b2 * 0.02, 0.4],
      armL: [0.12 + b * 0.02, -0.3],
      wrist: 2.85 + b * 0.02,
      head: 0.03 + b * 0.01,
    });
  }

  function runPose(t, dir) {
    const ph = t * 12;
    const s = Math.sin(ph);
    const c = Math.cos(ph);
    return P({
      lean: 0.22,
      crouch: 2.4 + Math.abs(c) * 1.2,
      hipShift: 2,
      armR: [0.35 + s * 0.45, 0.55],
      armL: [-0.1 - s * 0.6, -0.5],
      wrist: 2.6,
      footR: [9 + s * 12, -Math.max(0, -s) * 11],
      footL: [-7 - s * 12, -Math.max(0, s) * 11],
      head: 0.06,
    });
  }

  function blockPose(parry) {
    return P({
      lean: 0.06,
      crouch: 5,
      hipShift: -2,
      armR: [-0.55, 1.35],
      armL: [-0.45, 1.15],
      wrist: parry ? -1.25 : -1.52,
      footR: [9, 0],
      footL: [-11, 0],
      head: 0.02,
    });
  }

  BS.Fighter = Fighter;
  BS.skeleton = skeleton;
  BS.sampleKeys = sampleKeys;
  BS.swordTip = weaponTip;
  BS.basePose = basePose;
})();
