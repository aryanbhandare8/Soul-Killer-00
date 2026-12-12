(function (Umbra) {
  'use strict';

  const cfg = Umbra.CONFIG;

  class Camera {
    constructor() {
      this.x = 0;
      this.y = 0;
      this.shake = 0;
      this.zoom = 1;
      this.targetZoom = 1;
    }

    reset(x, y) {
      this.x = x;
      this.y = y;
      this.shake = 0;
      this.zoom = 1;
      this.targetZoom = 1;
    }

    update(dt, targetX, targetY, facing, level, vw = cfg.VIRTUAL_WIDTH, vh = cfg.VIRTUAL_HEIGHT) {
      const desiredX = targetX + facing * 75 - vw * 0.45;
      const desiredY = targetY - vh * 0.58;

      this.x += (desiredX - this.x) * Math.min(1, dt * 6.5);
      this.y += (desiredY - this.y) * Math.min(1, dt * 5.5);

      let minX = 0;
      let maxX = Math.max(0, level.width - vw);
      if (level.arenaLock) {
        const arenaW = level.arenaLock.maxX - level.arenaLock.minX;
        if (vw >= arenaW) {
          const centerX = level.arenaLock.minX + arenaW * 0.5 - vw * 0.5;
          minX = centerX;
          maxX = centerX;
        } else {
          minX = Math.max(0, level.arenaLock.minX - 20);
          maxX = Math.min(level.width - vw, level.arenaLock.maxX - vw + 20);
        }
      }
      this.x = Math.max(minX, Math.min(maxX, this.x));
      this.y = Math.max(0, Math.min(Math.max(0, level.height - vh), this.y));

      if (this.shake > 0) {
        this.shake = Math.max(0, this.shake - dt * 28);
      }
      this.zoom += (this.targetZoom - this.zoom) * Math.min(1, dt * 8);
    }
  }

  class Renderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.camera = new Camera();
      this.time = 0;
      this.screenShakeEnabled = true;
      this.viewWidth = cfg.VIRTUAL_WIDTH;
      this.viewHeight = cfg.VIRTUAL_HEIGHT;
    }

    resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = this.canvas.clientWidth || window.innerWidth;
      const h = this.canvas.clientHeight || window.innerHeight;
      this.canvas.width = Math.round(w * dpr);
      this.canvas.height = Math.round(h * dpr);
      const scale = Math.min(this.canvas.height / cfg.VIRTUAL_HEIGHT, this.canvas.width / 680);
      this.viewWidth = this.canvas.width / Math.max(0.1, scale);
      this.viewHeight = this.canvas.height / Math.max(0.1, scale);
    }

    // Animated Menu Live Canvas Backdrop
    renderMenuBackdrop(dt, biomeIndex = 0) {
      this.time += dt;
      const ctx = this.ctx;
      const W = this.canvas.width;
      const H = this.canvas.height;
      const scaleX = W / cfg.VIRTUAL_WIDTH;
      const scaleY = H / cfg.VIRTUAL_HEIGHT;
      const scale = Math.max(scaleX, scaleY);

      ctx.save();
      ctx.scale(scale, scale);
      const vw = W / scale;
      const vh = H / scale;
      const biome = Umbra.Levels.BIOMES[biomeIndex % Umbra.Levels.BIOMES.length];

      this._drawSkyAndMoon(ctx, biome, vw, vh, 0);
      this._drawParallaxLayers(ctx, biome, vw, vh, this.time * 18);

      // Heroic Cliff Ledge on the right
      const cliffY = vh * 0.72;
      const cliffX = vw * 0.62;
      ctx.fillStyle = '#0b1322';
      ctx.beginPath();
      ctx.moveTo(cliffX - 70, vh);
      ctx.lineTo(cliffX - 10, cliffY + 28);
      ctx.lineTo(cliffX + 45, cliffY);
      ctx.lineTo(vw + 40, cliffY + 12);
      ctx.lineTo(vw + 40, vh);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = biome.rimLight;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(cliffX + 45, cliffY);
      ctx.lineTo(vw + 40, cliffY + 12);
      ctx.stroke();

      // Standing Hero Silhouette (Kael) on Cliff with swaying scarf & glowing blade
      const heroX = cliffX + 145;
      const heroY = cliffY + 5;
      const mockPlayer = {
        x: heroX,
        y: heroY,
        facing: -1,
        state: 'idle',
        animTime: this.time,
        upgrades: { blade: 3, armor: 2 },
        invulnTimer: 0,
        parrySuccessTimer: 0,
        barrierTimer: 0,
        scarf: []
      };
      for (let i = 0; i < 7; i++) {
        mockPlayer.scarf.push({
          x: heroX + i * 11 + Math.sin(this.time * 3.4 - i * 0.6) * (3 + i * 1.6),
          y: heroY - 48 + i * 1.5 + Math.cos(this.time * 2.8 - i * 0.5) * (2 + i)
        });
      }
      this._drawPlayer(ctx, mockPlayer);

      // Ambient fireflies
      Umbra.Particles.updateAmbient(dt, 0, 0, vw, vh, biome);
      Umbra.Particles.renderAmbient(ctx);

      this._drawVignette(ctx, vw, vh);
      ctx.restore();
    }

    renderGame(dt, game) {
      this.time += dt;
      const ctx = this.ctx;
      const W = this.canvas.width;
      const H = this.canvas.height;

      const scale = Math.min(H / cfg.VIRTUAL_HEIGHT, W / 680);
      const vw = W / Math.max(0.1, scale);
      const vh = H / Math.max(0.1, scale);
      this.viewWidth = vw;
      this.viewHeight = vh;

      ctx.save();
      ctx.scale(scale, scale);

      const level = game.level;
      const biome = level.biome;
      const cam = this.camera;

      // Shake offset
      let sx = 0, sy = 0;
      if (this.screenShakeEnabled && cam.shake > 0.1) {
        sx = (Math.random() - 0.5) * cam.shake * 2;
        sy = (Math.random() - 0.5) * cam.shake * 2;
      }

      // Sky & Parallax
      this._drawSkyAndMoon(ctx, biome, vw, vh, cam.x);
      this._drawParallaxLayers(ctx, biome, vw, vh, cam.x);

      // World Space Transform
      ctx.save();
      if (cam.zoom !== 1) {
        ctx.translate(vw * 0.5, vh * 0.5);
        ctx.scale(cam.zoom, cam.zoom);
        ctx.translate(-vw * 0.5, -vh * 0.5);
      }
      ctx.translate(-cam.x + sx, -cam.y + sy);

      // Ambient Biome Particles
      Umbra.Particles.renderAmbient(ctx);

      // Background Torches / Braziers
      this._drawTorches(ctx, level, biome);

      // Interactive Objects: Shrines, Switches, Gates, Chests, Destructibles
      this._drawShrines(ctx, game.shrines, biome);
      this._drawSwitchesAndGates(ctx, game.switches, level.gates);
      this._drawArenaBarrier(ctx, level);
      this._drawChests(ctx, game.chests);
      this._drawDestructibles(ctx, game.destructibles, biome);

      // Platforms & Hazards
      this._drawPlatforms(ctx, level.platforms, biome, vh);
      this._drawHazards(ctx, level.hazards, biome);

      // Tutorial Signs in world
      this._drawTutorials(ctx, level.tutorials, cam.x, cam.y, vw, game.player.x);

      // Pickups
      this._drawPickups(ctx, game.pickups);

      // Afterimages
      this._drawAfterimages(ctx, Umbra.Particles.afterimages);

      // Enemies & Boss
      for (let i = 0; i < game.enemies.length; i++) {
        const e = game.enemies[i];
        if (e.x + 120 < cam.x || e.x - 120 > cam.x + vw) continue;
        this._drawEnemy(ctx, e);
      }
      if (game.boss && (!game.boss.dead || game.boss.deathTimer > 0)) {
        this._drawEnemy(ctx, game.boss);
      }

      // Player
      this._drawPlayer(ctx, game.player);

      // Projectiles
      this._drawProjectiles(ctx, game.projectiles);

      // World Particles, Slash Arcs & Floating Texts
      Umbra.Particles.renderWorldFX(ctx);

      ctx.restore(); // exit world transform

      // Screen Flash (Parry / Damage / Surge)
      if (Umbra.Particles.screenFlash.alpha > 0.005) {
        ctx.save();
        ctx.globalAlpha = Umbra.Particles.screenFlash.alpha;
        ctx.fillStyle = Umbra.Particles.screenFlash.color;
        ctx.fillRect(0, 0, vw, vh);
        ctx.restore();
      }

      // Atmospheric Vignette
      this._drawVignette(ctx, vw, vh);

      ctx.restore();
    }

    _drawSkyAndMoon(ctx, biome, vw, vh, camX) {
      const grad = ctx.createLinearGradient(0, 0, 0, vh);
      grad.addColorStop(0, biome.skyTop);
      grad.addColorStop(0.55, biome.skyMid);
      grad.addColorStop(1, biome.skyBot);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, vw, vh);

      // Subtle Stars
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      for (let i = 0; i < 38; i++) {
        const px = ((i * 197 + 41) % vw - camX * 0.03 % vw + vw) % vw;
        const py = (i * 89 + 23) % (vh * 0.55);
        const twinkle = 0.3 + 0.7 * Math.abs(Math.sin(this.time * 1.4 + i));
        ctx.globalAlpha = twinkle * 0.65;
        ctx.fillRect(px, py, i % 3 === 0 ? 2 : 1.3, i % 3 === 0 ? 2 : 1.3);
      }
      ctx.globalAlpha = 1;

      // Aurora ribbons in Bastion
      if (biome.aurora) {
        ctx.save();
        ctx.globalAlpha = 0.22;
        const aGrad = ctx.createLinearGradient(0, 40, vw, 260);
        aGrad.addColorStop(0, '#a855f7');
        aGrad.addColorStop(0.5, '#38bdf8');
        aGrad.addColorStop(1, '#e879f9');
        ctx.fillStyle = aGrad;
        ctx.beginPath();
        ctx.moveTo(0, 140);
        for (let x = 0; x <= vw; x += 60) {
          ctx.lineTo(x, 120 + Math.sin(x * 0.008 + this.time * 0.9) * 35);
        }
        ctx.lineTo(vw, 240);
        ctx.lineTo(0, 240);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      // Moon / Eclipse Celestial Body
      const mx = vw * 0.74 - camX * 0.025;
      const my = vh * 0.22;
      const glow = ctx.createRadialGradient(mx, my, 20, mx, my, 175);
      glow.addColorStop(0, biome.moonGlow);
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(mx, my, 175, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = biome.moonColor;
      ctx.beginPath();
      ctx.arc(mx, my, biome.eclipse ? 54 : 46, 0, Math.PI * 2);
      ctx.fill();

      if (biome.eclipse) {
        ctx.fillStyle = '#0e030c';
        ctx.beginPath();
        ctx.arc(mx, my, 46, 0, Math.PI * 2);
        ctx.fill();
      }

      // Soft Atmospheric God Rays from Moon (feathered smoothly at both ends)
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let r = 0; r < 3; r++) {
        const rayX = mx - 40 + r * 65;
        const rayGrad = ctx.createLinearGradient(rayX, my - 30, rayX - 240, vh);
        rayGrad.addColorStop(0, 'rgba(0,0,0,0)');
        rayGrad.addColorStop(0.18, biome.moonGlow);
        rayGrad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.globalAlpha = 0.20 + Math.sin(this.time * 0.7 + r) * 0.05;
        ctx.fillStyle = rayGrad;
        ctx.beginPath();
        ctx.moveTo(rayX - 20, my - 20);
        ctx.lineTo(rayX + 35, my - 20);
        ctx.lineTo(rayX - 130, vh);
        ctx.lineTo(rayX - 310, vh);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    _drawParallaxLayers(ctx, biome, vw, vh, camX) {
      // Far Mountains (0.14x) with crisp lunar rim edge
      ctx.fillStyle = biome.farMountain;
      ctx.beginPath();
      ctx.moveTo(0, vh);
      const step1 = 150;
      const off1 = -(camX * 0.14) % step1;
      const ridgePts = [];
      for (let x = off1 - step1; x <= vw + step1; x += step1) {
        const idx = Math.round((x - off1 + camX * 0.14) / step1);
        const h = 230 + Math.sin(idx * 1.7) * 85 + Math.cos(idx * 0.8) * 50;
        ridgePts.push({ x, y: vh - h });
        ctx.lineTo(x, vh - h);
      }
      ctx.lineTo(vw, vh);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = biome.rimLight;
      ctx.globalAlpha = 0.22;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ridgePts.forEach((pt, idx) => (idx === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
      ctx.stroke();
      ctx.globalAlpha = 1;

      // Midground Biome Silhouettes (0.32x)
      ctx.fillStyle = biome.midLayer;
      const span = 260;
      const startIdx = Math.floor((camX * 0.32) / span) - 1;
      const endIdx = startIdx + Math.ceil(vw / span) + 3;
      for (let i = startIdx; i <= endIdx; i++) {
        const x = i * span - camX * 0.32;
        if (biome.trees) {
          // Gnarled Twilight Trees
          ctx.fillRect(x + 60, vh - 350, 26, 350);
          ctx.beginPath();
          ctx.arc(x + 73, vh - 355, 78, 0, Math.PI * 2);
          ctx.fill();
          ctx.beginPath();
          ctx.arc(x + 35, vh - 320, 48, 0, Math.PI * 2);
          ctx.fill();
          ctx.beginPath();
          ctx.arc(x + 115, vh - 325, 52, 0, Math.PI * 2);
          ctx.fill();
        } else if (biome.arches) {
          // Vaulted Aqueduct Arches
          ctx.fillRect(x, vh - 410, 34, 410);
          ctx.fillRect(x + 226, vh - 410, 34, 410);
          ctx.beginPath();
          ctx.moveTo(x, vh - 410);
          ctx.lineTo(x + 260, vh - 410);
          ctx.lineTo(x + 260, vh - 340);
          ctx.arc(x + 130, vh - 340, 96, 0, Math.PI, true);
          ctx.lineTo(x, vh - 340);
          ctx.closePath();
          ctx.fill();
        } else if (biome.chains) {
          // Forge Pillars & Hanging Chains
          ctx.fillRect(x + 40, 0, 42, vh);
          ctx.fillRect(x + 150, 0, 6, 260 + (i % 3) * 45);
          ctx.beginPath();
          ctx.arc(x + 153, 270 + (i % 3) * 45, 18, 0, Math.PI * 2);
          ctx.fill();
        } else {
          // Shattered Spires & Floating Obelisks
          const floatOff = Math.sin(this.time * 1.3 + i) * 16;
          ctx.beginPath();
          ctx.moveTo(x + 100, vh - 420 + floatOff);
          ctx.lineTo(x + 145, vh - 210 + floatOff);
          ctx.lineTo(x + 100, vh - 160 + floatOff);
          ctx.lineTo(x + 55, vh - 210 + floatOff);
          ctx.closePath();
          ctx.fill();
          ctx.fillRect(x + 185, vh - 300, 32, 300);
        }
      }

      // Soft Atmospheric Mist Band
      const mist = ctx.createLinearGradient(0, vh * 0.45, 0, vh);
      mist.addColorStop(0, 'rgba(0,0,0,0)');
      mist.addColorStop(1, biome.fogColor);
      ctx.fillStyle = mist;
      ctx.fillRect(0, vh * 0.45, vw, vh * 0.55);
    }

    _drawTorches(ctx, level, biome) {
      if (!level.torches) return;
      for (let i = 0; i < level.torches.length; i++) {
        const t = level.torches[i];
        const flicker = 0.88 + Math.sin(this.time * 11 + i * 3) * 0.12;

        // Sconce Pillar
        ctx.fillStyle = '#1f2937';
        ctx.fillRect(t.x - 4, t.y, 8, 82);
        ctx.fillStyle = '#374151';
        ctx.fillRect(t.x - 10, t.y - 4, 20, 8);

        // Warm Flame Glow
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const r = 115 * flicker;
        const g = ctx.createRadialGradient(t.x, t.y - 10, 4, t.x, t.y - 10, r);
        g.addColorStop(0, 'rgba(255, 224, 130, 0.52)');
        g.addColorStop(0.4, biome.id === 'aqueduct' || biome.id === 'bastion' ? 'rgba(103, 232, 249, 0.2)' : 'rgba(251, 146, 60, 0.22)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(t.x, t.y - 10, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // Flame Core
        ctx.fillStyle = biome.id === 'aqueduct' || biome.id === 'bastion' ? '#67e8f9' : '#fb923c';
        ctx.beginPath();
        ctx.ellipse(t.x, t.y - 11, 6 * flicker, 11 * flicker, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fef9c3';
        ctx.beginPath();
        ctx.ellipse(t.x, t.y - 9, 3 * flicker, 6 * flicker, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    _drawPlatforms(ctx, platforms, biome, vh = cfg.VIRTUAL_HEIGHT) {
      for (let i = 0; i < platforms.length; i++) {
        const p = platforms[i];
        if (p.broken) continue;

        ctx.save();
        if (p.crumble && p.crumbleTimer > 0) {
          ctx.translate((Math.random() - 0.5) * 3, 0);
        }

        if (p.oneWay) {
          // Floating Stone / Rune Ledge
          ctx.fillStyle = biome.platformBody;
          ctx.beginPath();
          ctx.roundRect(p.x, p.y, p.w, p.h, 6);
          ctx.fill();

          ctx.fillStyle = biome.platformTop;
          ctx.beginPath();
          ctx.roundRect(p.x, p.y, p.w, 8, [6, 6, 2, 2]);
          ctx.fill();

          // Luminous top rim line
          ctx.strokeStyle = biome.rimLight;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(p.x + 6, p.y + 1);
          ctx.lineTo(p.x + p.w - 6, p.y + 1);
          ctx.stroke();

          // Stone carved notches
          ctx.fillStyle = 'rgba(0,0,0,0.28)';
          for (let rx = p.x + 22; rx < p.x + p.w - 20; rx += 38) {
            ctx.fillRect(rx, p.y + 11, 14, 4);
          }
        } else {
          // Solid Ground Slab extending cleanly to bottom edge
          const slabH = Math.max(p.h, vh + 320);
          const bodyGrad = ctx.createLinearGradient(0, p.y, 0, p.y + slabH);
          bodyGrad.addColorStop(0, biome.groundBody);
          bodyGrad.addColorStop(0.5, '#09101f');
          bodyGrad.addColorStop(1, '#04070e');
          ctx.fillStyle = bodyGrad;
          ctx.fillRect(p.x, p.y, p.w, slabH);

          // Brick/stone texture lines
          ctx.strokeStyle = 'rgba(255,255,255,0.06)';
          ctx.lineWidth = 1.5;
          for (let by = p.y + 34; by < p.y + Math.min(slabH, 320); by += 36) {
            ctx.beginPath();
            ctx.moveTo(p.x, by);
            ctx.lineTo(p.x + p.w, by);
            ctx.stroke();
          }

          // Top Moss/Stone Cap
          ctx.fillStyle = biome.groundTop;
          ctx.fillRect(p.x, p.y, p.w, 14);

          // Crisp Rim Light
          ctx.fillStyle = biome.groundTrim;
          ctx.globalAlpha = 0.78;
          ctx.fillRect(p.x, p.y, p.w, 3);
          ctx.globalAlpha = 1;
        }
        ctx.restore();
      }
    }

    _drawHazards(ctx, hazards, biome) {
      if (!hazards) return;
      for (let i = 0; i < hazards.length; i++) {
        const h = hazards[i];
        if (h.type === 'thorns' || h.type === 'spikes') {
          const count = Math.max(3, Math.floor(h.w / 14));
          const step = h.w / count;
          ctx.fillStyle = h.type === 'thorns' ? '#3f1d2b' : '#475569';
          ctx.strokeStyle = h.type === 'thorns' ? '#fb7185' : '#94a3b8';
          ctx.lineWidth = 1.5;
          for (let k = 0; k < count; k++) {
            const sx = h.x + k * step;
            ctx.beginPath();
            ctx.moveTo(sx, h.y + h.h);
            ctx.lineTo(sx + step * 0.5, h.y - 3);
            ctx.lineTo(sx + step, h.y + h.h);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
          }
        } else if (h.type === 'flameVent') {
          // Metal grate base
          ctx.fillStyle = '#27272a';
          ctx.fillRect(h.x, h.y + 6, h.w, 10);
          if (h.warning) {
            ctx.fillStyle = 'rgba(251, 146, 60, 0.45)';
            ctx.fillRect(h.x + 4, h.y - 4, h.w - 8, 12);
          }
          if (h.active) {
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            const flameH = 82 + Math.sin(this.time * 24 + i) * 14;
            const g = ctx.createLinearGradient(0, h.y + 8, 0, h.y - flameH);
            g.addColorStop(0, '#fbbf24');
            g.addColorStop(0.45, '#f97316');
            g.addColorStop(1, 'rgba(239, 68, 68, 0)');
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.moveTo(h.x + 6, h.y + 8);
            ctx.lineTo(h.x + h.w * 0.5, h.y - flameH);
            ctx.lineTo(h.x + h.w - 6, h.y + 8);
            ctx.closePath();
            ctx.fill();
            ctx.restore();
          }
        }
      }
    }

    _drawShrines(ctx, shrines, biome) {
      for (let i = 0; i < shrines.length; i++) {
        const s = shrines[i];
        const col = s.activated ? '#4ade80' : '#67e8f9';
        // Stone Pedestal
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(s.x - 22, s.y - 14, 44, 14);
        ctx.fillRect(s.x - 12, s.y - 62, 24, 48);
        ctx.strokeStyle = col;
        ctx.lineWidth = 2;
        ctx.strokeRect(s.x - 12, s.y - 62, 24, 48);

        // Floating Sanctum Orb
        const bob = Math.sin(this.time * 3 + i) * 5;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const g = ctx.createRadialGradient(s.x, s.y - 84 + bob, 2, s.x, s.y - 84 + bob, 42);
        g.addColorStop(0, col);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(s.x, s.y - 84 + bob, 42, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(s.x, s.y - 84 + bob, 8, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    _drawSwitchesAndGates(ctx, switches, gates) {
      for (let i = 0; i < switches.length; i++) {
        const sw = switches[i];
        const col = sw.activated ? '#4ade80' : sw.color;
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(sw.x - 14, sw.y - 12, 28, 12);
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.moveTo(sw.x, sw.y - 50);
        ctx.lineTo(sw.x + 12, sw.y - 30);
        ctx.lineTo(sw.x, sw.y - 12);
        ctx.lineTo(sw.x - 12, sw.y - 30);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }

      if (!gates) return;
      for (let i = 0; i < gates.length; i++) {
        const g = gates[i];
        if (g.open) continue;
        ctx.save();
        ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
        ctx.fillRect(g.x, g.y, g.w, g.h);
        ctx.strokeStyle = g.color;
        ctx.lineWidth = 3;
        ctx.strokeRect(g.x, g.y, g.w, g.h);

        // Pulsing vertical energy bars
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.65 + Math.sin(this.time * 6) * 0.25;
        ctx.fillStyle = g.color;
        ctx.fillRect(g.x + g.w * 0.35, g.y + 4, g.w * 0.3, g.h - 8);
        ctx.restore();
      }
    }

    _drawArenaBarrier(ctx, level) {
      if (!level.arenaLock) return;
      const col = level.biome.accentColor || '#fbbf24';
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.45 + Math.sin(this.time * 7) * 0.15;
      ctx.strokeStyle = col;
      ctx.lineWidth = 4;
      [level.arenaLock.minX, level.arenaLock.maxX].forEach((bx) => {
        ctx.beginPath();
        ctx.moveTo(bx, 60);
        ctx.lineTo(bx, level.height);
        ctx.stroke();
      });
      ctx.restore();
    }

    _drawChests(ctx, chests) {
      for (let i = 0; i < chests.length; i++) {
        const c = chests[i];
        ctx.save();
        ctx.fillStyle = '#451a03';
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(c.x - 20, c.y - 26, 40, 26, 4);
        ctx.fill();
        ctx.stroke();

        // Lid
        ctx.fillStyle = c.opened ? '#78350f' : '#92400e';
        const lidOffset = c.opened ? -10 : 0;
        ctx.beginPath();
        ctx.roundRect(c.x - 22, c.y - 34 + lidOffset, 44, 12, [6, 6, 2, 2]);
        ctx.fill();
        ctx.stroke();

        // Golden lock
        ctx.fillStyle = '#fde047';
        ctx.fillRect(c.x - 4, c.y - 26, 8, 9);
        ctx.restore();
      }
    }

    _drawDestructibles(ctx, list, biome) {
      for (let i = 0; i < list.length; i++) {
        const d = list[i];
        if (d.broken) continue;
        if (d.kind === 'urn') {
          ctx.fillStyle = '#334155';
          ctx.strokeStyle = biome.rimLight;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.ellipse(d.x, d.y - 16, 13, 16, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#1e293b';
          ctx.fillRect(d.x - 7, d.y - 34, 14, 5);
        } else {
          // Glowing Mana Crystal
          ctx.save();
          ctx.fillStyle = '#38bdf8';
          ctx.strokeStyle = '#e0f2fe';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(d.x, d.y - 38);
          ctx.lineTo(d.x + 12, d.y - 18);
          ctx.lineTo(d.x + 8, d.y);
          ctx.lineTo(d.x - 8, d.y);
          ctx.lineTo(d.x - 12, d.y - 18);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
      }
    }

    _drawTutorials(ctx, tutorials, camX, camY, vw = cfg.VIRTUAL_WIDTH, playerX = 0) {
      if (!tutorials || tutorials.length === 0) return;
      let active = null;
      let bestDist = 260;
      for (let i = 0; i < tutorials.length; i++) {
        const d = Math.abs(playerX - tutorials[i].x);
        if (d < bestDist) {
          bestDist = d;
          active = tutorials[i];
        }
      }
      if (!active) return;

      ctx.save();
      ctx.textAlign = 'center';
      ctx.font = '600 14px "Inter", system-ui, sans-serif';
      const tw = ctx.measureText(active.text).width + 36;
      const bx = camX + vw * 0.5 - tw * 0.5;
      const by = camY + 148;
      ctx.fillStyle = 'rgba(10, 14, 28, 0.82)';
      ctx.strokeStyle = 'rgba(125, 211, 252, 0.45)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(bx, by, tw, 34, 17);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#e2e8f0';
      ctx.fillText(active.text, bx + tw * 0.5, by + 22);
      ctx.restore();
    }

    _drawPickups(ctx, pickups) {
      for (let i = 0; i < pickups.length; i++) {
        const p = pickups[i];
        const bob = Math.sin(this.time * 6 + i) * 3;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        if (p.type === 'shard') {
          ctx.fillStyle = '#38bdf8';
          ctx.beginPath();
          ctx.moveTo(p.x, p.y - 10 + bob);
          ctx.lineTo(p.x + 6, p.y + bob);
          ctx.lineTo(p.x, p.y + 10 + bob);
          ctx.lineTo(p.x - 6, p.y + bob);
          ctx.closePath();
          ctx.fill();
        } else if (p.type === 'xp') {
          ctx.fillStyle = '#fde047';
          ctx.beginPath();
          ctx.arc(p.x, p.y + bob, 5, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = '#4ade80';
          ctx.beginPath();
          ctx.arc(p.x, p.y + bob, 7, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    }

    _drawProjectiles(ctx, projectiles) {
      for (let i = 0; i < projectiles.length; i++) {
        const pr = projectiles[i];
        ctx.save();
        ctx.translate(pr.x, pr.y);
        ctx.globalCompositeOperation = 'lighter';
        const col = pr.reflected ? '#fde047' : pr.color;

        const g = ctx.createRadialGradient(0, 0, 2, 0, 0, pr.radius * 2.2);
        g.addColorStop(0, '#ffffff');
        g.addColorStop(0.35, col);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, pr.radius * 2.2, 0, Math.PI * 2);
        ctx.fill();

        if (pr.kind === 'crescent') {
          const dir = pr.vx >= 0 ? 1 : -1;
          ctx.scale(dir, 1);
          ctx.fillStyle = col;
          ctx.beginPath();
          ctx.arc(0, 0, pr.radius * 1.4, -1.2, 1.2);
          ctx.arc(-6, 0, pr.radius * 1.15, 1.1, -1.1, true);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      }
    }

    _drawAfterimages(ctx, list) {
      for (let i = 0; i < list.length; i++) {
        const a = list[i];
        ctx.save();
        ctx.globalAlpha = (a.life / a.maxLife) * 0.42;
        ctx.translate(a.x, a.y);
        ctx.scale(a.facing, 1);
        ctx.fillStyle = a.color || '#67e8f9';
        ctx.beginPath();
        ctx.ellipse(0, -34, 15, 28, 0.25, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    _drawPlayer(ctx, player) {
      const bladeTier = cfg.UPGRADES.blade[player.upgrades.blade - 1] || cfg.UPGRADES.blade[0];
      const armorTier = cfg.UPGRADES.armor[player.upgrades.armor - 1] || cfg.UPGRADES.armor[0];

      // Flowing Physics Scarf
      if (player.scarf && player.scarf.length > 1) {
        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        for (let i = 0; i < player.scarf.length - 1; i++) {
          const p1 = player.scarf[i];
          const p2 = player.scarf[i + 1];
          ctx.strokeStyle = i < 2 ? '#1e3a8a' : '#2563eb';
          ctx.lineWidth = Math.max(2, 9 - i * 1.1);
          ctx.beginPath();
          ctx.moveTo(p1.x, p1.y);
          ctx.lineTo(p2.x, p2.y);
          ctx.stroke();

          ctx.strokeStyle = '#60a5fa';
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }
        ctx.restore();
      }

      const blink = player.invulnTimer > 0 && Math.floor(this.time * 24) % 2 === 0;
      if (blink) ctx.save(), (ctx.globalAlpha = 0.55);

      const pose = this._computePose(player, true);
      this._drawArticulatedRig(ctx, {
        x: player.x,
        y: player.y,
        facing: player.facing,
        scale: 1.0,
        bodyColor: '#0f172a',
        armorColor: '#1e293b',
        trimColor: armorTier.trimColor,
        eyeColor: '#67e8f9',
        hooded: true,
        weaponType: 'katana',
        bladeColor: bladeTier.bladeColor,
        bladeGlow: bladeTier.glowColor,
        pose,
        isGuarding: player.state === 'guard',
        parryFlash: player.parrySuccessTimer > 0 || player.parryTimer > 0.08
      });

      if (player.barrierTimer > 0) {
        ctx.save();
        ctx.strokeStyle = 'rgba(74, 222, 128, 0.55)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.ellipse(player.x, player.y - 34, 28, 42, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      if (blink) ctx.restore();
    }

    _drawEnemy(ctx, enemy) {
      if (enemy.dead && enemy.deathTimer <= 0) return;
      ctx.save();
      if (enemy.dead) ctx.globalAlpha = Math.max(0, enemy.deathTimer / 0.45);

      const pose = this._computePose(enemy, false);
      const scale = enemy.isBoss ? (enemy.h / 66) : (enemy.h / 64);

      this._drawArticulatedRig(ctx, {
        x: enemy.x,
        y: enemy.y,
        facing: enemy.facing,
        scale,
        bodyColor: enemy.spec.color,
        armorColor: '#111827',
        trimColor: enemy.chillTimer > 0 ? '#67e8f9' : enemy.spec.trim,
        eyeColor: enemy.staggerTimer > 0 ? '#fde047' : (enemy.isBoss ? '#fbbf24' : '#f43f5e'),
        hooded: enemy.spec.ranged || enemy.specKey === 'assassin' || enemy.isBoss,
        horned: enemy.specKey === 'brute' || enemy.bossType === 'forgeWarden' || enemy.bossType === 'malakor',
        weaponType: enemy.spec.weapon,
        bladeColor: enemy.spec.trim,
        bladeGlow: enemy.spec.trim,
        pose,
        isGuarding: enemy.isGuarding,
        hasShield: enemy.spec.hasShield,
        staggered: enemy.staggerTimer > 0
      });

      // Windup Telegraph Glint (Shadow Fight / Sekiro warning flash!)
      if (enemy.state === 'windup') {
        const unblockable = (enemy.currentPattern && enemy.currentPattern.unblockable) || enemy.spec.unblockable;
        const glintColor = unblockable ? '#fb7185' : '#fde047';
        const gx = enemy.x + enemy.facing * 18 * scale;
        const gy = enemy.y - 54 * scale;
        const pulse = 1 + Math.sin(this.time * 40) * 0.25;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.translate(gx, gy);
        ctx.fillStyle = glintColor;
        ctx.beginPath();
        ctx.moveTo(0, -18 * pulse);
        ctx.lineTo(4 * pulse, -4 * pulse);
        ctx.lineTo(18 * pulse, 0);
        ctx.lineTo(4 * pulse, 4 * pulse);
        ctx.lineTo(0, 18 * pulse);
        ctx.lineTo(-4 * pulse, 4 * pulse);
        ctx.lineTo(-18 * pulse, 0);
        ctx.lineTo(-4 * pulse, -4 * pulse);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      // Stagger Stars / Vulnerability Ring
      if (enemy.staggerTimer > 0) {
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(enemy.x, enemy.y - enemy.h - 8, 16, 5, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Compact Enemy Health Bar (for non-bosses when injured)
      if (!enemy.isBoss && enemy.hp < enemy.maxHp && !enemy.dead) {
        const bw = 46;
        const bx = enemy.x - bw * 0.5;
        const by = enemy.y - enemy.h - 16;
        ctx.fillStyle = 'rgba(10, 14, 24, 0.85)';
        ctx.fillRect(bx - 1, by - 1, bw + 2, 7);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(bx, by, bw * (enemy.displayHp / enemy.maxHp), 5);
        ctx.fillStyle = '#f43f5e';
        ctx.fillRect(bx, by, bw * (enemy.hp / enemy.maxHp), 5);
      }

      ctx.restore();
    }

    _computePose(ent, isPlayer) {
      const t = ent.animTime || this.time;
      let lean = 0, bob = 0, backFootX = -10, frontFootX = 10, kneeLift = 0;
      let armAngle = -0.55, weaponAngle = 1.15, backArmAngle = 0.55;

      if (ent.state === 'idle' || ent.state === 'patrol') {
        bob = Math.sin(t * 3.2) * 1.6;
        armAngle = -0.52 + Math.sin(t * 3.2) * 0.05;
        weaponAngle = 1.18 + Math.cos(t * 3.2) * 0.04;
        backArmAngle = 0.5 + Math.sin(t * 3.2) * 0.05;
      } else if (ent.state === 'run' || ent.state === 'chase') {
        const spd = Math.sin(t * 13);
        lean = 0.22;
        bob = Math.abs(spd) * -3.5;
        backFootX = -spd * 15;
        frontFootX = spd * 15;
        kneeLift = Math.abs(spd) * 4;
        armAngle = 0.75 - spd * 0.2;
        weaponAngle = 0.95;
        backArmAngle = -0.7 + spd * 0.35;
      } else if (ent.state === 'jump') {
        lean = 0.1;
        backFootX = -9;
        frontFootX = 11;
        kneeLift = 7;
        armAngle = -0.75;
        weaponAngle = 0.85;
        backArmAngle = 0.8;
      } else if (ent.state === 'fall') {
        lean = -0.05;
        backFootX = -8;
        frontFootX = 9;
        kneeLift = 3;
        armAngle = -0.95;
        weaponAngle = 0.75;
        backArmAngle = -0.9;
      } else if (ent.state === 'dash') {
        lean = 0.45;
        backFootX = -17;
        frontFootX = 14;
        armAngle = 0.95;
        weaponAngle = 1.3;
        backArmAngle = 1.1;
      } else if (ent.state === 'guard' || ent.isGuarding) {
        lean = -0.06;
        backFootX = -11;
        frontFootX = 12;
        armAngle = -0.95;
        weaponAngle = -0.15;
        backArmAngle = -0.6;
      } else if (ent.state === 'windup' || (isPlayer && ent.movePhase === 'windup')) {
        lean = -0.22;
        backFootX = -12;
        frontFootX = 11;
        armAngle = -1.65;
        weaponAngle = -0.75;
        backArmAngle = 0.6;
      } else if (ent.state === 'active' || (isPlayer && ent.movePhase === 'active')) {
        lean = 0.3;
        backFootX = -12;
        frontFootX = 15;
        armAngle = -0.15;
        weaponAngle = 1.55;
        backArmAngle = 0.9;
      } else if (ent.state === 'plunge') {
        lean = 0.32;
        backFootX = -7;
        frontFootX = 9;
        armAngle = 0.35;
        weaponAngle = 2.4;
      } else if (ent.state === 'stagger' || ent.state === 'hurt') {
        lean = -0.34;
        backFootX = -12;
        frontFootX = 6;
        armAngle = -0.5;
        weaponAngle = 0.4;
      } else if (ent.state === 'dead') {
        lean = -1.15;
        bob = 22;
      }

      return { lean, bob, backFootX, frontFootX, kneeLift, armAngle, weaponAngle, backArmAngle };
    }

    _drawArticulatedRig(ctx, opt) {
      const p = opt.pose;
      ctx.save();
      ctx.translate(opt.x, opt.y);
      ctx.scale(opt.facing * opt.scale, opt.scale);

      // Ground contact shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
      ctx.beginPath();
      ctx.ellipse(0, 0, 20, 5.5, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.translate(0, p.bob);
      ctx.rotate(p.lean);

      // Back Arm
      ctx.save();
      ctx.translate(-3, -44);
      ctx.rotate(p.backArmAngle);
      this._drawLimb(ctx, 0, 0, 0, 16, 5.5, opt.armorColor, opt.trimColor);
      ctx.restore();

      // Back Leg (2-segment thigh -> knee -> foot)
      const bKneeX = p.backFootX * 0.48 - 2;
      const bKneeY = -12 - p.kneeLift * 0.4;
      this._drawLimb(ctx, -4, -24, bKneeX, bKneeY, 6.5, opt.armorColor, opt.trimColor);
      this._drawLimb(ctx, bKneeX, bKneeY, p.backFootX, 0, 5.5, opt.armorColor, opt.trimColor);

      // Flowing Tunic / Cloak Tail
      ctx.fillStyle = opt.armorColor;
      ctx.strokeStyle = opt.trimColor;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-8, -26);
      ctx.lineTo(-14, -9);
      ctx.lineTo(-4, -12);
      ctx.lineTo(2, -25);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Front Leg (2-segment thigh -> knee -> foot)
      const fKneeX = p.frontFootX * 0.55 + 3;
      const fKneeY = -12 - p.kneeLift;
      this._drawLimb(ctx, 4, -24, fKneeX, fKneeY, 7, opt.bodyColor, opt.trimColor);
      this._drawLimb(ctx, fKneeX, fKneeY, p.frontFootX, -p.kneeLift * 0.35, 6, opt.bodyColor, opt.trimColor);

      // Torso & Pauldron
      ctx.fillStyle = opt.bodyColor;
      ctx.strokeStyle = opt.trimColor;
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      ctx.moveTo(-10, -24);
      ctx.lineTo(-12, -48);
      ctx.lineTo(11, -49);
      ctx.lineTo(8, -24);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Shoulder Pauldron
      ctx.fillStyle = opt.armorColor;
      ctx.beginPath();
      ctx.arc(4, -46, 6.5, Math.PI, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Sash / Belt accent
      ctx.fillStyle = opt.trimColor;
      ctx.fillRect(-9, -27, 18, 4);

      // Head / Hood / Helm
      ctx.fillStyle = opt.armorColor;
      ctx.strokeStyle = opt.trimColor;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(1, -57, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      if (opt.hooded) {
        ctx.fillStyle = opt.bodyColor;
        ctx.beginPath();
        ctx.moveTo(-12, -54);
        ctx.quadraticCurveTo(-1, -73, 12, -57);
        ctx.lineTo(6, -49);
        ctx.lineTo(-10, -49);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      if (opt.horned) {
        ctx.fillStyle = opt.trimColor;
        ctx.beginPath();
        ctx.moveTo(-4, -65);
        ctx.lineTo(-12, -77);
        ctx.lineTo(0, -67);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(5, -65);
        ctx.lineTo(13, -76);
        ctx.lineTo(9, -62);
        ctx.fill();
      }

      // Glowing Eyes
      ctx.fillStyle = opt.eyeColor;
      ctx.beginPath();
      ctx.ellipse(6, -57, 3.2, 1.7, -0.15, 0, Math.PI * 2);
      ctx.fill();

      // Shield (if shielded enemy)
      if (opt.hasShield) {
        const sx = opt.isGuarding ? 16 : 11;
        const sy = opt.isGuarding ? -44 : -34;
        ctx.fillStyle = '#1f2937';
        ctx.strokeStyle = opt.trimColor;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.roundRect(sx - 5, sy - 14, 10, 28, 4);
        ctx.fill();
        ctx.stroke();
      }

      // Weapon Arm + Weapon
      ctx.save();
      ctx.translate(4, -44);
      ctx.rotate(p.armAngle);
      // Forearm
      ctx.fillStyle = opt.armorColor;
      ctx.strokeStyle = opt.trimColor;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(-3, 0, 7, 17, 3);
      ctx.fill();
      ctx.stroke();

      // Weapon anchored at hand
      ctx.translate(1, 15);
      ctx.rotate(p.weaponAngle);
      this._drawWeapon(ctx, opt.weaponType, opt.bladeColor, opt.bladeGlow);
      ctx.restore();

      // Guard Energy Arc when blocking/parrying
      if (opt.isGuarding) {
        ctx.save();
        ctx.strokeStyle = opt.parryFlash ? '#fde047' : 'rgba(103, 232, 249, 0.72)';
        ctx.lineWidth = opt.parryFlash ? 4 : 2.5;
        ctx.beginPath();
        ctx.arc(12, -40, 28, -1.05, 1.05);
        ctx.stroke();
        ctx.restore();
      }

      ctx.restore();
    }

    _drawLimb(ctx, x1, y1, x2, y2, width, fill, stroke) {
      ctx.strokeStyle = fill;
      ctx.lineWidth = width;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();

      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x1 + 2, y1);
      ctx.lineTo(x2 + 2, y2);
      ctx.stroke();
    }

    _drawWeapon(ctx, type, bladeColor, glowColor) {
      ctx.save();
      if (type === 'hammer') {
        ctx.fillStyle = '#57534e';
        ctx.fillRect(-2, -40, 4, 44);
        ctx.fillStyle = '#292524';
        ctx.strokeStyle = bladeColor;
        ctx.lineWidth = 2;
        ctx.fillRect(-12, -52, 24, 16);
        ctx.strokeRect(-12, -52, 24, 16);
      } else if (type === 'spear') {
        ctx.fillStyle = '#475569';
        ctx.fillRect(-1.5, -52, 3, 62);
        ctx.fillStyle = bladeColor;
        ctx.beginPath();
        ctx.moveTo(0, -68);
        ctx.lineTo(5, -50);
        ctx.lineTo(-5, -50);
        ctx.closePath();
        ctx.fill();
      } else if (type === 'staff') {
        ctx.fillStyle = '#4c1d95';
        ctx.fillRect(-2, -46, 4, 56);
        ctx.fillStyle = bladeColor;
        ctx.beginPath();
        ctx.arc(0, -52, 7, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Enchanted Katana / Sabre / Greatsword
        const len = type === 'greatsword' ? 54 : (type === 'daggers' ? 28 : 44);
        const w = type === 'greatsword' ? 6 : 4;
        // Hilt & crossguard
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(-2, 0, 4, 10);
        ctx.fillStyle = '#fbbf24';
        ctx.fillRect(-6, -2, 12, 3);

        // Luminous blade glow
        ctx.shadowColor = glowColor;
        ctx.shadowBlur = 10;
        ctx.fillStyle = bladeColor;
        ctx.beginPath();
        ctx.moveTo(-w * 0.5, -2);
        ctx.lineTo(-w * 0.4, -len + 7);
        ctx.lineTo(1.5, -len);
        ctx.lineTo(w * 0.55, -len + 9);
        ctx.lineTo(w * 0.5, -2);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    _drawVignette(ctx, vw, vh) {
      const g = ctx.createRadialGradient(vw * 0.5, vh * 0.5, vw * 0.3, vw * 0.5, vh * 0.5, vw * 0.72);
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(1, 'rgba(4, 6, 14, 0.52)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, vw, vh);
    }
  }

  Umbra.Camera = Camera;
  Umbra.Renderer = Renderer;
})(window.Umbra = window.Umbra || {});
