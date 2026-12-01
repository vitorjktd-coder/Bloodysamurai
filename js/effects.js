/* Bloody Samurai - rain, storm, blood, gibs, particles */
(function () {
  'use strict';
  const BS = window.BS;
  const U = BS.util;

  const TAU = Math.PI * 2;

  class Effects {
    constructor(bg, quality) {
      this.bg = bg;
      this.quality = quality || 0;
      this.reset();
    }

    setQuality(q) {
      this.quality = q;
      this.buildRain();
    }

    reset() {
      this.particles = [];
      this.gibs = [];
      this.flash = 0;
      this.bolt = null;
      this.boltLife = 0;
      this.nextStrike = U.rand(3.5, 7);
      this.thunderAt = 0;
      this.emberTimer = 0;
      this.splashTimer = 0;
      this.ash = [];
      this.trailFx = [];
      this.screenRed = 0;
      this.slowmo = 0;
      this.buildRain();
      this.buildAsh();
    }

    buildRain() {
      const n = this.quality >= 2 ? 80 : this.quality === 1 ? 130 : 190;
      this.rain = [];
      for (let i = 0; i < n; i++) {
        this.rain.push({
          x: Math.random() * 560 - 24,
          y: Math.random() * 288,
          len: 5 + Math.random() * 10,
          spd: 250 + Math.random() * 230,
          a: 0.1 + Math.random() * 0.3,
          near: Math.random() > 0.55,
        });
      }
      this.nearRain = this.rain.filter((r) => r.near);
    }

    buildAsh() {
      const n = this.quality >= 2 ? 14 : 32;
      this.ash = [];
      for (let i = 0; i < n; i++) {
        this.ash.push({
          x: Math.random() * 512,
          y: Math.random() * 288,
          vx: U.rand(-6, 4),
          vy: U.rand(3, 12),
          a: U.rand(0.05, 0.22),
          s: Math.random() > 0.7 ? 2 : 1,
          ph: Math.random() * TAU,
        });
      }
    }

    // ------------------------------------------------------------ particles
    getParticle() {
      const cap = this.quality >= 2 ? 110 : this.quality === 1 ? 180 : 320;
      if (this.particles.length >= cap) {
        // recycle oldest
        let oldest = this.particles[0];
        for (let i = 1; i < this.particles.length; i++) if (this.particles[i].life < oldest.life) oldest = this.particles[i];
        return oldest;
      }
      const p = { active: false };
      this.particles.push(p);
      return p;
    }

    spawnBlood(x, y, dir, count, power) {
      count = Math.min(count, this.quality >= 2 ? 6 : 14);
      for (let i = 0; i < count; i++) {
        const p = this.getParticle();
        p.active = true;
        p.type = 'blood';
        p.x = x + U.rand(-3, 3);
        p.y = y + U.rand(-3, 3);
        p.vx = dir * U.rand(30, 150) * power + U.rand(-30, 30);
        p.vy = U.rand(-150, -20) * power;
        p.life = p.maxLife = U.rand(0.5, 1.1);
        p.size = Math.random() > 0.65 ? 2 : 1;
        p.color = U.pick(['#7d0c14', '#9c141c', '#5e0910', '#b81c25']);
        p.grav = 620;
        p.drag = 0.985;
        p.blood = true;
        p.ground = false;
      }
    }

    spawnSparks(x, y, dir, count, palette) {
      count = Math.min(count, this.quality >= 2 ? 5 : 10);
      for (let i = 0; i < count; i++) {
        const p = this.getParticle();
        p.active = true;
        p.type = 'spark';
        p.x = x;
        p.y = y;
        const a = U.rand(-1.3, 1.3);
        const sp = U.rand(60, 240);
        p.vx = Math.cos(a) * sp + dir * 40;
        p.vy = Math.sin(a) * sp - 30;
        p.life = p.maxLife = U.rand(0.12, 0.4);
        p.size = Math.random() > 0.6 ? 2 : 1;
        p.color = palette ? U.pick(palette) : U.pick(['#fff6d8', '#ffd36a', '#e8f2ff', '#bfd1ea']);
        p.grav = 380;
        p.drag = 0.97;
        p.blood = false;
      }
    }

    spawnDust(x, y, count, dir) {
      for (let i = 0; i < count; i++) {
        const p = this.getParticle();
        p.active = true;
        p.type = 'dust';
        p.x = x + U.rand(-8, 8);
        p.y = y + U.rand(-2, 1);
        p.vx = U.rand(-20, 20) + (dir || 0) * 20;
        p.vy = U.rand(-34, -6);
        p.life = p.maxLife = U.rand(0.35, 0.8);
        p.size = U.rand(1, 3);
        p.color = U.pick(['#2a222b', '#352b31', '#191419']);
        p.grav = -12;
        p.drag = 0.94;
        p.blood = false;
        p.soft = true;
      }
    }

    spawnSplash(x, y, count) {
      for (let i = 0; i < count; i++) {
        const p = this.getParticle();
        p.active = true;
        p.type = 'splash';
        p.x = x;
        p.y = y;
        p.vx = U.rand(-40, 40);
        p.vy = U.rand(-60, -20);
        p.life = p.maxLife = U.rand(0.15, 0.35);
        p.size = 1;
        p.color = U.pick(['#7c95ad', '#a8bdd0', '#5e7288']);
        p.grav = 420;
        p.drag = 0.98;
        p.blood = false;
      }
    }

    spawnSoul(x, y) {
      const p = this.getParticle();
      p.active = true;
      p.type = 'soul';
      p.x = x;
      p.y = y;
      p.vx = U.rand(-8, 8);
      p.vy = U.rand(-50, -35);
      p.life = p.maxLife = U.rand(0.8, 1.2);
      p.size = 2;
      p.color = '#d85a4a';
      p.grav = -20;
      p.drag = 0.99;
      p.blood = false;
      p.glow = true;
    }

    spawnEmber(x, y) {
      const p = this.getParticle();
      p.active = true;
      p.type = 'ember';
      p.x = x;
      p.y = y;
      p.vx = U.rand(-10, 10);
      p.vy = U.rand(-30, -8);
      p.life = p.maxLife = U.rand(1.2, 2.8);
      p.size = 1;
      p.color = U.pick(['#e8a24a', '#c96a2f', '#f2c46a']);
      p.grav = -6;
      p.drag = 0.995;
      p.blood = false;
      p.glow = true;
    }

    bloodBurst(x, y, dir, big) {
      this.spawnBlood(x, y, dir, big ? 18 : 9, big ? 1.3 : 1);
      this.spawnBlood(x, y - 10, dir, big ? 5 : 2, 0.6);
    }

    gib(type, x, y, dir, sprite, kind) {
      if (this.gibs.length > (this.quality >= 2 ? 5 : 10)) return;
      const scale = kind === 'head' ? 0.62 : 0.7;
      this.gibs.push({
        sprite,
        ax: sprite.ax,
        ay: sprite.ay,
        x,
        y,
        vx: dir * U.rand(80, 190) + U.rand(-20, 20),
        vy: U.rand(-260, -130),
        rot: 0,
        vr: dir * U.rand(3, 9),
        scale,
        life: 4.5,
        maxLife: 4.5,
        kind,
        bounces: 0,
        air: true,
      });
    }

    stain(x, y, size, alpha, color) {
      const ctx = this.bg.ground.getContext('2d');
      const wx = U.clamp(x, 2, this.bg.worldW - 3);
      const wy = U.clamp(y, 236, 284);
      color = color || '#4d0509';
      ctx.save();
      ctx.globalAlpha = alpha == null ? 0.55 : alpha;
      ctx.fillStyle = color;
      const r = size;
      ctx.fillRect(wx - r, wy, r * 2, 1);
      ctx.fillRect(wx - r * 0.6, wy + 1, r * 1.4, 1);
      ctx.fillRect(wx - r * 0.3, wy + 2, r * 0.8, 1);
      if (r > 3) {
        ctx.fillRect(wx + r + 1, wy + 2, 1, 1);
        ctx.fillRect(wx - r - 2, wy + 3, 1, 1);
      }
      ctx.restore();
    }

    // ------------------------------------------------------------ update
    update(dt, camX, playerHp) {
      // storm timer
      this.nextStrike -= dt;
      if (this.nextStrike <= 0) {
        this.strike(camX);
        this.nextStrike = U.rand(5, 12);
      }
      this.flash = Math.max(0, this.flash - dt * 2.4);
      this.boltLife = Math.max(0, this.boltLife - dt);
      if (this.thunderAt > 0) {
        this.thunderAt -= dt;
        if (this.thunderAt <= 0) {
          if (BS.audio) BS.audio.thunder(0.7 + Math.random() * 0.5);
          this.flash = Math.max(this.flash, 0.34);
        }
      }
      this.screenRed = Math.max(0, this.screenRed - dt * 2);
      this.slowmo = Math.max(0, this.slowmo - dt);

      // rain
      const rdt = dt;
      for (let i = 0; i < this.rain.length; i++) {
        const r = this.rain[i];
        r.y += r.spd * rdt;
        r.x += r.spd * 0.18 * rdt;
        if (r.y > 292) {
          r.y = -12;
          r.x = Math.random() * 560 - 40;
          if (Math.random() < 0.1) {
            const sx = U.clamp(r.x + camX, 0, this.bg.worldW);
            this.spawnSplash(sx, 236 + Math.random() * 34, 1);
          }
        }
        if (r.x > 536) r.x = -24;
      }
      for (let i = 0; i < this.ash.length; i++) {
        const a = this.ash[i];
        a.x += (a.vx + Math.sin(a.ph) * 4) * dt;
        a.y += a.vy * dt;
        a.ph += dt * 0.8;
        if (a.y > 288) {
          a.y = -4;
          a.x = Math.random() * 512;
        }
        if (a.x > 514) a.x = -2;
        if (a.x < -2) a.x = 514;
      }

      // embers from burning ruins
      this.emberTimer -= dt;
      if (this.emberTimer <= 0) {
        this.emberTimer = U.rand(0.05, 0.25);
        const wx = camX + U.rand(0, 512);
        const gy = 160 + Math.random() * 70;
        this.spawnEmber(wx, gy + 60);
      }

      // particles
      const gy = 238;
      for (let i = 0; i < this.particles.length; i++) {
        const p = this.particles[i];
        if (!p.active) continue;
        p.life -= dt;
        if (p.life <= 0) {
          p.active = false;
          continue;
        }
        p.vy += p.grav * dt;
        p.vx *= p.drag;
        p.vy *= p.drag;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.type === 'blood' && p.y > gy && p.vy > 0) {
          if (Math.random() < 0.55) this.stain(p.x, gy + Math.random() * 10, p.size + 1, 0.45, '#3d0408');
          p.active = false;
          continue;
        }
        if (p.type === 'ember' && p.y < 90) p.active = false;
      }

      // gibs
      for (let i = this.gibs.length - 1; i >= 0; i--) {
        const g = this.gibs[i];
        g.life -= dt;
        if (g.life <= 0) {
          this.gibs.splice(i, 1);
          continue;
        }
        g.vy += 700 * dt;
        g.x += g.vx * dt;
        g.y += g.vy * dt;
        g.rot += g.vr * dt;
        if (g.y > 250 && g.vy > 0) {
          g.y = 250;
          g.vy *= -0.32;
          g.vx *= 0.55;
          g.vr *= 0.5;
          if (g.bounces === 0) {
            this.bloodBurst(g.x, 248, Math.sign(g.vx) || 1, false);
            this.stain(g.x, 252, 5, 0.5);
          }
          g.bounces++;
          if (Math.abs(g.vy) < 30) g.vy = 0;
        }
        if (g.life > 0.7 && Math.random() < 0.35) {
          const p = this.getParticle();
          p.active = true;
          p.type = 'blood';
          p.x = g.x;
          p.y = g.y + 4;
          p.vx = U.rand(-20, 20);
          p.vy = U.rand(-20, 30);
          p.life = p.maxLife = 0.4;
          p.size = 1;
          p.color = '#7d0c14';
          p.grav = 500;
          p.drag = 1;
          p.blood = true;
        }
      }
    }

    strike(camX) {
      // sometimes distant sheet lightning only
      const bx = 40 + Math.random() * 420;
      const by = 30 + Math.random() * 100;
      this.bolt = this.makeBolt(bx, by);
      this.boltLife = 0.32;
      this.flash = 1;
      this.thunderAt = 0.25 + Math.random() * 0.7;
      this.strikeX = camX + bx;
      this.spawnSparks(camX + bx, 250, 0, 6, ['#cfe0ff', '#fff']);
    }

    makeBolt(x, y) {
      const pts = [{ x, y }];
      let cx = x,
        cy = y;
      const end = 150 + Math.random() * 100;
      while (cy < end) {
        cx += U.rand(-16, 16);
        cy += U.rand(9, 26);
        pts.push({ x: cx, y: cy });
        if (Math.random() < 0.28) {
          // branch
          let bx = cx,
            by = cy;
          const branch = [];
          const n = 2 + Math.floor(Math.random() * 4);
          for (let i = 0; i < n; i++) {
            bx += U.rand(-24, 24);
            by += U.rand(6, 16);
            branch.push({ x: bx, y: by });
          }
          pts[pts.length - 1].branch = branch;
        }
      }
      return pts;
    }

    // ------------------------------------------------------------ draw
    drawRain(ctx, camX) {
      ctx.save();
      ctx.fillStyle = '#aab9cf';
      for (let i = 0; i < this.rain.length; i++) {
        const r = this.rain[i];
        if (r.y < -10) continue;
        ctx.globalAlpha = r.a * 0.55;
        ctx.fillRect(r.x | 0, r.y | 0, 1, r.len | 0);
        if (r.near) {
          ctx.globalAlpha = r.a * 0.85;
          ctx.fillRect((r.x + 1) | 0, (r.y + 2) | 0, 1, (r.len * 0.8) | 0);
        }
      }
      ctx.restore();
    }

    drawGroundSplashes(ctx, camX) {
      ctx.save();
      ctx.strokeStyle = 'rgba(170,190,210,0.25)';
      ctx.lineWidth = 1;
      for (let i = 0; i < this.rain.length; i += 9) {
        const r = this.rain[i];
        if (r.near && r.y > 200) {
          const x = (r.x | 0) + 6;
          const y = (r.y | 0) + 8;
          ctx.globalAlpha = 0.25;
          ctx.fillRect(x - 2, y, 5, 1);
          ctx.fillRect(x - 1, y - 1, 1, 1);
          ctx.fillRect(x + 2, y - 1, 1, 1);
        }
      }
      ctx.restore();
    }

    drawFog(ctx, camX, time) {
      if (this.quality >= 2) return;
      const fog = this.bg.fog;
      ctx.save();
      ctx.globalAlpha = 0.35;
      const off = (-(camX * 0.35 + time * 6) % 512 + 512) % 512;
      ctx.drawImage(fog, -off, 148);
      ctx.drawImage(fog, -off + 512, 148);
      ctx.globalAlpha = 0.22;
      const off2 = (-(camX * 0.55 + time * 11) % 512 + 512) % 512;
      ctx.drawImage(fog, -off2, 175);
      ctx.restore();
    }

    drawParticles(ctx, camX, layer) {
      // layer: 0 behind actors, 1 in front
      for (let i = 0; i < this.particles.length; i++) {
        const p = this.particles[i];
        if (!p.active) continue;
        const front = p.type === 'soul' || p.type === 'ember' || p.type === 'spark';
        if ((layer === 1) !== front) continue;
        const x = p.x - camX;
        if (x < -20 || x > 532) continue;
        const t = p.life / p.maxLife;
        ctx.globalAlpha = p.type === 'spark' ? Math.min(1, t * 1.8) : Math.min(0.9, t * 1.3);
        if (p.type === 'spark') {
          ctx.fillStyle = p.color;
          ctx.fillRect(x | 0, p.y | 0, p.size + 1, p.size + 1);
          const tail = Math.min(8, Math.abs(p.vx) * 0.03 + 2);
          ctx.globalAlpha *= 0.35;
          ctx.fillRect((x - Math.sign(p.vx) * tail) | 0, (p.y - Math.sign(p.vy) * tail) | 0, p.size, p.size);
        } else if (p.type === 'soul') {
          ctx.fillStyle = 'rgba(230,120,90,0.25)';
          ctx.fillRect((x - 3) | 0, (p.y - 3) | 0, 7, 7);
          ctx.fillStyle = p.color;
          ctx.fillRect(x | 0, p.y | 0, 2, 2);
          ctx.fillStyle = '#ffd9c9';
          ctx.fillRect(x | 0, p.y | 0, 1, 1);
        } else if (p.type === 'dust') {
          ctx.fillStyle = p.color;
          ctx.fillRect(x | 0, p.y | 0, p.size, p.size);
        } else {
          ctx.fillStyle = p.color;
          ctx.fillRect(x | 0, p.y | 0, p.size, p.size);
        }
      }
      ctx.globalAlpha = 1;
    }

    drawBackParticles(ctx, camX) {
      this.drawParticles(ctx, camX, 0);
    }

    drawFrontParticles(ctx, camX) {
      this.drawParticles(ctx, camX, 1);
    }

    drawGibs(ctx, camX) {
      for (let i = 0; i < this.gibs.length; i++) {
        const g = this.gibs[i];
        const x = g.x - camX;
        if (x < -40 || x > 552) continue;
        const fade = Math.min(1, g.life / 0.7);
        ctx.save();
        ctx.globalAlpha = fade;
        ctx.translate(x, g.y);
        ctx.rotate(g.rot);
        ctx.scale(g.scale, g.scale);
        ctx.drawImage(g.sprite.c, -g.sprite.ax, -g.sprite.ay);
        ctx.restore();
      }
      ctx.globalAlpha = 1;
    }

    drawLightning(ctx) {
      if (this.boltLife > 0 && this.bolt) {
        const a = Math.min(1, this.boltLife * 5);
        ctx.save();
        ctx.lineCap = 'butt';
        for (let pass = 0; pass < 2; pass++) {
          ctx.strokeStyle = pass === 0 ? `rgba(170,200,255,${0.22 * a})` : `rgba(225,236,255,${0.95 * a})`;
          ctx.lineWidth = pass === 0 ? 4 : 1.4;
          ctx.beginPath();
          for (let i = 0; i < this.bolt.length; i++) {
            const p = this.bolt[i];
            if (i === 0) ctx.moveTo(p.x, p.y);
            else ctx.lineTo(p.x, p.y);
            if (p.branch) {
              ctx.lineTo(p.branch[0].x, p.branch[0].y);
              for (let j = 1; j < p.branch.length; j++) ctx.lineTo(p.branch[j].x, p.branch[j].y);
              ctx.moveTo(p.x, p.y);
            }
          }
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    drawOverlay(ctx, playerHp, playerMaxHp) {
      if (this.flash > 0.01) {
        const fl = this.flash;
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        ctx.fillStyle = `rgba(150,176,230,${Math.min(0.55, fl * 0.5)})`;
        ctx.fillRect(0, 0, 512, 288);
        ctx.restore();
      }
      if (this.screenRed > 0.01) {
        ctx.save();
        ctx.globalAlpha = Math.min(0.45, this.screenRed);
        ctx.fillStyle = '#7d0c14';
        ctx.fillRect(0, 0, 512, 288);
        ctx.restore();
      }
      if (playerHp < playerMaxHp * 0.32) {
        const a = (1 - playerHp / (playerMaxHp * 0.32)) * 0.5;
        ctx.save();
        ctx.globalAlpha = a;
        ctx.drawImage(this.bg.bloodOverlay, 0, 0);
        ctx.restore();
      }
    }

    drawAsh(ctx) {
      ctx.save();
      ctx.fillStyle = '#c7c2b4';
      for (let i = 0; i < this.ash.length; i++) {
        const a = this.ash[i];
        ctx.globalAlpha = a.a;
        ctx.fillRect(a.x | 0, a.y | 0, a.s, a.s);
      }
      ctx.restore();
    }

    // blade trail: array of {bx,by,tx,ty,a}
    drawTrail(ctx, trail, camX, color) {
      if (!trail || trail.length < 2) return;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const passes = [
        { w: 1, col: 'rgba(220,60,48,0.10)' },
        { w: 0.55, col: 'rgba(255,120,80,0.16)' },
        { w: 0.25, col: 'rgba(255,230,200,0.55)' },
      ];
      for (const pass of passes) {
        ctx.fillStyle = pass.col;
        ctx.beginPath();
        for (let i = 0; i < trail.length; i++) {
          const p = trail[i];
          const x = p.bx - camX,
            y = p.by;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        for (let i = trail.length - 1; i >= 0; i--) {
          const p = trail[i];
          const x = p.tx - camX,
            y = p.ty;
          ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }
  }

  BS.Effects = Effects;
})();
