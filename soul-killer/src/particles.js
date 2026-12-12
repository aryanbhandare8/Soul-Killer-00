(function (Umbra) {
  'use strict';

  class ParticleSystem {
    constructor() {
      this.sparks = [];
      this.rings = [];
      this.slashArcs = [];
      this.afterimages = [];
      this.texts = [];
      this.ambient = [];
      this.quality = 'high'; // 'high' | 'medium'
      this.screenFlash = { color: '#ffffff', alpha: 0, decay: 3.5 };
    }

    setQuality(q) {
      this.quality = q === 'medium' ? 'medium' : 'high';
    }

    clear() {
      this.sparks.length = 0;
      this.rings.length = 0;
      this.slashArcs.length = 0;
      this.afterimages.length = 0;
      this.texts.length = 0;
      this.screenFlash.alpha = 0;
    }

    seedAmbient(cameraX, cameraY, viewW, viewH, biome) {
      const targetCount = this.quality === 'high' ? 46 : 24;
      while (this.ambient.length < targetCount) {
        this.ambient.push({
          x: cameraX + Math.random() * (viewW + 200) - 100,
          y: cameraY + Math.random() * (viewH + 120) - 60,
          vx: (Math.random() - 0.5) * 22,
          vy: biome.ambientRise ? -(18 + Math.random() * 35) : (Math.random() - 0.5) * 16,
          size: 1.4 + Math.random() * 2.8,
          phase: Math.random() * Math.PI * 2,
          alpha: 0.25 + Math.random() * 0.6,
          color: Math.random() > 0.35 ? biome.particleColor : biome.accentColor
        });
      }
    }

    updateAmbient(dt, cameraX, cameraY, viewW, viewH, biome) {
      this.seedAmbient(cameraX, cameraY, viewW, viewH, biome);
      for (let i = 0; i < this.ambient.length; i++) {
        const p = this.ambient[i];
        p.phase += dt * 2.4;
        p.x += (p.vx + Math.sin(p.phase) * 12) * dt;
        p.y += (p.vy + Math.cos(p.phase * 0.8) * 8) * dt;

        // Wrap around camera viewport
        if (p.x < cameraX - 120) p.x += viewW + 240;
        if (p.x > cameraX + viewW + 120) p.x -= viewW + 240;
        if (p.y < cameraY - 90) p.y += viewH + 180;
        if (p.y > cameraY + viewH + 90) p.y -= viewH + 180;
      }
    }

    emitSparks(x, y, count, opts = {}) {
      const mult = this.quality === 'high' ? 1 : 0.55;
      const n = Math.max(1, Math.round(count * mult));
      const color = opts.color || '#ffd166';
      const coreColor = opts.coreColor || '#ffffff';
      const speedMin = opts.speedMin || 90;
      const speedMax = opts.speedMax || 380;
      const angleBase = opts.angle !== undefined ? opts.angle : 0;
      const spread = opts.spread !== undefined ? opts.spread : Math.PI * 2;
      const gravity = opts.gravity !== undefined ? opts.gravity : 650;
      const lifeMin = opts.lifeMin || 0.22;
      const lifeMax = opts.lifeMax || 0.55;
      const size = opts.size || 3.2;

      for (let i = 0; i < n; i++) {
        const a = angleBase + (Math.random() - 0.5) * spread;
        const spd = speedMin + Math.random() * (speedMax - speedMin);
        const maxLife = lifeMin + Math.random() * (lifeMax - lifeMin);
        this.sparks.push({
          x,
          y,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd,
          gravity,
          life: maxLife,
          maxLife,
          size: size * (0.65 + Math.random() * 0.7),
          color,
          coreColor,
          drag: opts.drag || 0.96,
          glow: opts.glow !== false
        });
      }
    }

    emitSlashArc(x, y, facing, radius, startAngle, endAngle, color, coreColor, thickness = 18, duration = 0.2) {
      this.slashArcs.push({
        x,
        y,
        facing,
        radius,
        startAngle,
        endAngle,
        color,
        coreColor,
        thickness,
        life: duration,
        maxLife: duration
      });
    }

    emitRing(x, y, maxRadius, color, lineWidth = 4, duration = 0.34, fillAlpha = 0) {
      this.rings.push({
        x,
        y,
        radius: 8,
        maxRadius,
        color,
        lineWidth,
        fillAlpha,
        life: duration,
        maxLife: duration
      });
    }

    emitAfterimage(snapshot) {
      this.afterimages.push({
        ...snapshot,
        life: 0.24,
        maxLife: 0.24
      });
    }

    emitText(x, y, text, color = '#ffffff', size = 18, vy = -75, duration = 0.85) {
      this.texts.push({
        x,
        y,
        text,
        color,
        size,
        vy,
        life: duration,
        maxLife: duration
      });
    }

    flash(color = '#ffffff', alpha = 0.28, decay = 3.8) {
      this.screenFlash.color = color;
      this.screenFlash.alpha = Math.max(this.screenFlash.alpha, alpha);
      this.screenFlash.decay = decay;
    }

    update(dt) {
      for (let i = this.sparks.length - 1; i >= 0; i--) {
        const s = this.sparks[i];
        s.life -= dt;
        if (s.life <= 0) {
          this.sparks.splice(i, 1);
          continue;
        }
        s.vx *= Math.pow(s.drag, dt * 60);
        s.vy = s.vy * Math.pow(s.drag, dt * 60) + s.gravity * dt;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
      }

      for (let i = this.rings.length - 1; i >= 0; i--) {
        const r = this.rings[i];
        r.life -= dt;
        if (r.life <= 0) {
          this.rings.splice(i, 1);
          continue;
        }
        const t = 1 - r.life / r.maxLife;
        r.radius = 8 + (r.maxRadius - 8) * (1 - Math.pow(1 - t, 3));
      }

      for (let i = this.slashArcs.length - 1; i >= 0; i--) {
        this.slashArcs[i].life -= dt;
        if (this.slashArcs[i].life <= 0) this.slashArcs.splice(i, 1);
      }

      for (let i = this.afterimages.length - 1; i >= 0; i--) {
        this.afterimages[i].life -= dt;
        if (this.afterimages[i].life <= 0) this.afterimages.splice(i, 1);
      }

      for (let i = this.texts.length - 1; i >= 0; i--) {
        const tx = this.texts[i];
        tx.life -= dt;
        if (tx.life <= 0) {
          this.texts.splice(i, 1);
          continue;
        }
        tx.y += tx.vy * dt;
        tx.vy *= 0.94;
      }

      if (this.screenFlash.alpha > 0) {
        this.screenFlash.alpha = Math.max(0, this.screenFlash.alpha - this.screenFlash.decay * dt);
      }
    }

    renderAmbient(ctx) {
      ctx.save();
      for (let i = 0; i < this.ambient.length; i++) {
        const p = this.ambient[i];
        const pulse = 0.55 + 0.45 * Math.sin(p.phase * 1.5);
        ctx.globalAlpha = p.alpha * pulse;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();

        if (this.quality === 'high') {
          ctx.globalAlpha = p.alpha * pulse * 0.28;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * 2.8, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }

    renderWorldFX(ctx) {
      ctx.save();
      // Shockwave rings
      for (let i = 0; i < this.rings.length; i++) {
        const r = this.rings[i];
        const t = r.life / r.maxLife;
        ctx.globalAlpha = t * 0.9;
        ctx.strokeStyle = r.color;
        ctx.lineWidth = Math.max(1, r.lineWidth * t);
        ctx.beginPath();
        ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
        ctx.stroke();

        if (r.fillAlpha > 0) {
          ctx.globalAlpha = t * r.fillAlpha;
          ctx.fillStyle = r.color;
          ctx.fill();
        }
      }

      // Tapered Crescent Slash Arcs
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < this.slashArcs.length; i++) {
        const s = this.slashArcs[i];
        const alpha = Math.pow(s.life / s.maxLife, 0.75);
        ctx.save();
        ctx.translate(s.x, s.y);
        ctx.scale(s.facing, 1);

        const steps = 16;
        const innerPts = [];
        const outerPts = [];
        for (let k = 0; k <= steps; k++) {
          const u = k / steps;
          const ang = s.startAngle + (s.endAngle - s.startAngle) * u;
          const taper = Math.sin(u * Math.PI);
          const halfW = s.thickness * taper * alpha;
          const rOut = s.radius + halfW * 0.55;
          const rIn = s.radius - halfW * 0.7;
          outerPts.push({ x: Math.cos(ang) * rOut, y: Math.sin(ang) * rOut });
          innerPts.push({ x: Math.cos(ang) * rIn, y: Math.sin(ang) * rIn });
        }

        ctx.globalAlpha = alpha * 0.78;
        ctx.fillStyle = s.color;
        ctx.beginPath();
        ctx.moveTo(outerPts[0].x, outerPts[0].y);
        for (let k = 1; k < outerPts.length; k++) ctx.lineTo(outerPts[k].x, outerPts[k].y);
        for (let k = innerPts.length - 1; k >= 0; k--) ctx.lineTo(innerPts[k].x, innerPts[k].y);
        ctx.closePath();
        ctx.fill();

        // White-hot inner edge
        ctx.globalAlpha = alpha * 0.92;
        ctx.strokeStyle = s.coreColor;
        ctx.lineWidth = Math.max(1.5, 4 * alpha);
        ctx.beginPath();
        for (let k = 0; k < outerPts.length; k++) {
          const mx = (outerPts[k].x + innerPts[k].x) * 0.5;
          const my = (outerPts[k].y + innerPts[k].y) * 0.5;
          if (k === 0) ctx.moveTo(mx, my);
          else ctx.lineTo(mx, my);
        }
        ctx.stroke();

        ctx.restore();
      }

      // Sparks with velocity streak
      for (let i = 0; i < this.sparks.length; i++) {
        const sp = this.sparks[i];
        const t = sp.life / sp.maxLife;
        ctx.globalAlpha = Math.min(1, t * 1.2);
        const tailX = sp.x - sp.vx * 0.025;
        const tailY = sp.y - sp.vy * 0.025;

        ctx.strokeStyle = sp.color;
        ctx.lineWidth = sp.size * t;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(tailX, tailY);
        ctx.lineTo(sp.x, sp.y);
        ctx.stroke();

        if (sp.glow) {
          ctx.fillStyle = sp.coreColor;
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, sp.size * 0.48 * t, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      ctx.globalCompositeOperation = 'source-over';

      // Floating damage & style text
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let i = 0; i < this.texts.length; i++) {
        const tx = this.texts[i];
        const t = tx.life / tx.maxLife;
        const popScale = t > 0.8 ? 1 + (1 - t) * 1.4 : 1;
        ctx.save();
        ctx.translate(tx.x, tx.y);
        ctx.scale(popScale, popScale);
        ctx.globalAlpha = Math.min(1, t * 1.6);
        ctx.font = `700 ${tx.size}px "Cinzel", Georgia, serif`;
        ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgba(10, 12, 22, 0.9)';
        ctx.strokeText(tx.text, 0, 0);
        ctx.fillStyle = tx.color;
        ctx.fillText(tx.text, 0, 0);
        ctx.restore();
      }

      ctx.restore();
    }
  }

  Umbra.Particles = new ParticleSystem();
})(window.Umbra = window.Umbra || {});
