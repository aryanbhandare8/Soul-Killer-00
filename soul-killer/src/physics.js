(function (Umbra) {
  'use strict';

  const Physics = {
    rectOverlap(a, b) {
      return (
        a.x < b.x + b.w &&
        a.x + a.w > b.x &&
        a.y < b.y + b.h &&
        a.y + a.h > b.y
      );
    },

    entityBox(e) {
      return {
        x: e.x - e.hw,
        y: e.y - e.h,
        w: e.hw * 2,
        h: e.h
      };
    },

    // Move & collide entity against solid platforms, one-way platforms, and closed gates
    moveAndCollide(entity, dt, level, canDropThrough = false) {
      const prevBottom = entity.y;
      entity.grounded = false;
      entity.standingPlatform = null;

      // Apply horizontal movement first
      entity.x += entity.vx * dt;

      // Clamp to level horizontal bounds (and active arena lock if set)
      const minX = level.arenaLock ? level.arenaLock.minX : 20;
      const maxX = level.arenaLock ? level.arenaLock.maxX : level.width - 20;
      if (entity.x - entity.hw < minX) {
        entity.x = minX + entity.hw;
        if (entity.vx < 0) entity.vx = 0;
      }
      if (entity.x + entity.hw > maxX) {
        entity.x = maxX - entity.hw;
        if (entity.vx > 0) entity.vx = 0;
      }

      // Resolve horizontal collisions against solid platforms & closed gates
      const solids = this._getSolidRects(level);
      let box = this.entityBox(entity);

      for (let i = 0; i < solids.length; i++) {
        const s = solids[i];
        if (s.oneWay || s.broken) continue;
        if (this.rectOverlap(box, s)) {
          if (entity.vx > 0) {
            entity.x = s.x - entity.hw;
            entity.vx = 0;
          } else if (entity.vx < 0) {
            entity.x = s.x + s.w + entity.hw;
            entity.vx = 0;
          }
          box.x = entity.x - entity.hw;
        }
      }

      // Apply vertical movement
      entity.y += entity.vy * dt;
      box = this.entityBox(entity);

      for (let i = 0; i < solids.length; i++) {
        const s = solids[i];
        if (s.broken) continue;

        if (s.oneWay) {
          if (canDropThrough || entity.dropThroughTimer > 0) continue;
          if (entity.vy >= 0) {
            const horizontallyAligned = box.x + box.w > s.x + 2 && box.x < s.x + s.w - 2;
            const crossedTop = prevBottom <= s.y + 8 && entity.y >= s.y;
            if (horizontallyAligned && crossedTop) {
              entity.y = s.y;
              entity.vy = 0;
              entity.grounded = true;
              entity.standingPlatform = s;
              box.y = entity.y - entity.h;
            }
          }
          continue;
        }

        if (this.rectOverlap(box, s)) {
          if (entity.vy >= 0) {
            entity.y = s.y;
            entity.vy = 0;
            entity.grounded = true;
            entity.standingPlatform = s;
          } else if (entity.vy < 0) {
            entity.y = s.y + s.h + entity.h;
            entity.vy = 0;
          }
          box.y = entity.y - entity.h;
        }
      }

      // Carry entity with moving platform
      if (entity.grounded && entity.standingPlatform && entity.standingPlatform.dx) {
        entity.x += entity.standingPlatform.dx;
      }
      if (entity.grounded && entity.standingPlatform && entity.standingPlatform.dy) {
        entity.y += entity.standingPlatform.dy;
      }
    },

    _getSolidRects(level) {
      const list = level.platforms.slice();
      if (level.gates) {
        for (let i = 0; i < level.gates.length; i++) {
          const g = level.gates[i];
          if (!g.open) {
            list.push({ x: g.x, y: g.y, w: g.w, h: g.h, oneWay: false, isGate: true });
          }
        }
      }
      return list;
    },

    // Check if an AI unit has solid ground just ahead of its feet
    hasGroundAhead(entity, dir, level, lookAhead = 22) {
      const probeX = entity.x + dir * (entity.hw + lookAhead);
      const probeY = entity.y + 10;
      const solids = this._getSolidRects(level);
      for (let i = 0; i < solids.length; i++) {
        const s = solids[i];
        if (s.broken) continue;
        if (probeX >= s.x && probeX <= s.x + s.w && probeY >= s.y && probeY <= s.y + s.h + 18) {
          return true;
        }
      }
      return false;
    },

    hasWallAhead(entity, dir, level, dist = 16) {
      const probe = {
        x: dir > 0 ? entity.x + entity.hw : entity.x - entity.hw - dist,
        y: entity.y - entity.h + 8,
        w: dist,
        h: entity.h - 16
      };
      const solids = this._getSolidRects(level);
      for (let i = 0; i < solids.length; i++) {
        const s = solids[i];
        if (s.oneWay || s.broken) continue;
        if (this.rectOverlap(probe, s)) return true;
      }
      return false;
    }
  };

  Umbra.Physics = Physics;
})(window.Umbra = window.Umbra || {});
