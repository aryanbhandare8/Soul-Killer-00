(function (Umbra) {
  'use strict';

  const Combat = {
    getPlayerHitbox(player, move) {
      const cfg = Umbra.CONFIG;
      const bladeTier = cfg.UPGRADES.blade[player.upgrades.blade - 1];
      const reachX = move.reachX + (bladeTier ? bladeTier.reachBonus : 0);
      const reachY = move.reachY;
      const centerX = player.x + player.facing * (reachX * 0.5 + 8);
      const centerY = player.y + move.offsetY;
      return {
        x: centerX - reachX * 0.5,
        y: centerY - reachY * 0.5,
        w: reachX,
        h: reachY
      };
    },

    getEnemyHitbox(enemy, atk) {
      const rx = atk.reachX || 78;
      const ry = atk.reachY || 56;
      const ox = atk.offsetX !== undefined ? atk.offsetX : rx * 0.48 + 10;
      const oy = atk.offsetY !== undefined ? atk.offsetY : -38;
      const cx = enemy.x + enemy.facing * ox;
      const cy = enemy.y + oy;
      return {
        x: cx - rx * 0.5,
        y: cy - ry * 0.5,
        w: rx,
        h: ry
      };
    },

    // Resolve an enemy attack hitting the player
    resolveEnemyHitOnPlayer(attacker, atk, player, game) {
      const cfg = Umbra.CONFIG;
      if (player.dead || player.invulnTimer > 0 || player.state === 'dash') {
        return false;
      }

      const unblockable = !!atk.unblockable;
      const attackDir = attacker.x <= player.x ? 1 : -1;
      const frontalGuard = player.state === 'guard' && player.facing === -attackDir;

      // Perfect Parry check (works even against fast strikes; crimson unblockables still require dash unless parried?
      // Let's keep crimson unblockables truly unblockable & unparryable like Shadow Fight / Sekiro red attacks!)
      if (frontalGuard && !unblockable && player.parryTimer > 0) {
        this._triggerPlayerParry(attacker, player, game);
        return true;
      }

      // Standard Guard Block (blocked if not unblockable)
      if (frontalGuard && !unblockable) {
        const armor = cfg.UPGRADES.armor[player.upgrades.armor - 1];
        const mitigation = Math.min(0.95, cfg.COMBAT.BLOCK_REDUCTION + (armor ? armor.guardBonus : 0));
        const chipDamage = Math.max(1, Math.round(atk.damage * (1 - mitigation)));

        player.takeChipDamage(chipDamage, attackDir * 190);
        Umbra.Audio.playSfx('guardBlock');
        const hitX = player.x + player.facing * 20;
        const hitY = player.y - 44;
        Umbra.Particles.emitSparks(hitX, hitY, 10, { color: '#93c5fd', speedMax: 240 });
        Umbra.Particles.emitText(player.x, player.y - 82, `BLOCKED -${chipDamage}`, '#93c5fd', 14, -55, 0.6);
        game.addHitstop(0.03);
        return true;
      }

      // Unblocked / Unblockable Hit!
      if (frontalGuard && unblockable) {
        Umbra.Particles.emitText(player.x, player.y - 96, 'UNBLOCKABLE!', '#fb7185', 16, -70, 0.8);
      }

      const dmg = Math.round(atk.damage);
      player.takeDamage(dmg, attackDir * (atk.knockbackX || 260), atk.knockbackY || -180);
      Umbra.Audio.playSfx('hurt');

      const hitX = player.x;
      const hitY = player.y - 42;
      Umbra.Particles.emitSparks(hitX, hitY, 16, { color: '#fb7185', speedMax: 340 });
      Umbra.Particles.emitText(player.x, player.y - 78, `-${dmg}`, '#f43f5e', 19, -80, 0.75);
      Umbra.Particles.flash('#ef4444', 0.24, 3.2);
      game.addShake(unblockable ? 11 : 7);
      game.addHitstop(unblockable ? 0.08 : 0.045);
      return true;
    },

    _triggerPlayerParry(attacker, player, game) {
      const cfg = Umbra.CONFIG;
      const arcane = cfg.UPGRADES.arcane[player.upgrades.arcane - 1];
      const parryMult = arcane ? arcane.parryBonus : 1.5;

      player.parrySuccessTimer = 0.28;
      player.invulnTimer = Math.max(player.invulnTimer, 0.35);
      player.gainShadow(28 * (arcane ? arcane.shadowGainMult : 1));
      game.onParrySuccess();

      // Stagger melee attacker wide open!
      if (attacker && !attacker.dead) {
        attacker.onParried(cfg.COMBAT.STAGGER_PARRY_DURATION, parryMult);
      }

      // Frostmoon Sigil relic chill aura
      if (player.equippedRelic === 'frostmoon') {
        game.chillNearbyEnemies(player.x, player.y, 260);
      }
      // Crimson Fang relic heal
      if (player.equippedRelic === 'vampire') {
        player.heal(Math.round(player.maxHp * 0.07));
      }

      Umbra.Audio.playSfx('parry');
      const px = player.x + player.facing * 26;
      const py = player.y - 46;
      Umbra.Particles.emitSparks(px, py, 28, {
        color: '#fde047',
        coreColor: '#ffffff',
        speedMin: 160,
        speedMax: 520,
        size: 4.2,
        gravity: 340
      });
      Umbra.Particles.emitRing(px, py, 95, '#fef08a', 5, 0.32, 0.14);
      Umbra.Particles.emitText(player.x, player.y - 94, 'PARRIED!', '#fde047', 22, -90, 0.95);
      Umbra.Particles.flash('#fef08a', 0.22, 4.5);
      game.addShake(8);
      game.addHitstop(cfg.COMBAT.HITSTOP_PARRY);
    },

    // Resolve player melee or surge hit onto an enemy/boss
    resolvePlayerHitOnEnemy(player, enemy, move, game, isSurge = false) {
      const cfg = Umbra.CONFIG;
      if (enemy.dead || enemy.invulnTimer > 0) return false;

      const attackDir = player.x <= enemy.x ? 1 : -1;
      const isFrontalGuard = enemy.isGuarding && enemy.facing === -attackDir;

      // Enemy blocked it unless guardBreak / isSurge / enemy staggered
      if (isFrontalGuard && !move.guardBreak && !isSurge && enemy.staggerTimer <= 0) {
        // Astral Templar counter-stance check if player spams light attacks on guard!
        enemy.onBlockedHit(player);
        Umbra.Audio.playSfx('guardBlock');
        const hx = enemy.x - attackDir * 16;
        const hy = enemy.y - 44;
        Umbra.Particles.emitSparks(hx, hy, 9, { color: '#94a3b8', speedMax: 220 });
        Umbra.Particles.emitText(enemy.x, enemy.y - enemy.h - 14, 'GUARD', '#cbd5e1', 14, -55, 0.55);
        game.addHitstop(0.025);
        return true;
      }

      const guardBroken = isFrontalGuard && (move.guardBreak || isSurge);
      if (guardBroken) {
        enemy.breakGuard();
        Umbra.Particles.emitText(enemy.x, enemy.y - enemy.h - 28, 'GUARD BREAK!', '#fbbf24', 18, -85, 0.85);
        Umbra.Particles.emitRing(enemy.x, enemy.y - 44, 72, '#fbbf24', 4, 0.28);
      }

      const baseDmg = isSurge ? move.surgeDamage : player.getAttackDamage() * move.damageMult;
      const vulnMult = enemy.staggerTimer > 0 ? enemy.parryVulnMult : 1;
      const comboBonus = 1 + Math.min(0.35, game.comboCount * 0.025);
      const totalDmg = Math.max(1, Math.round(baseDmg * vulnMult * comboBonus));
      const isCrit = vulnMult > 1 || guardBroken || move.damageMult >= 1.6 || isSurge;

      enemy.takeHit(totalDmg, move.poiseDamage || 25, attackDir * (move.knockbackX || 220), move.knockbackY || -80, game);

      // Sunfire Ember burn proc on heavy/finisher
      if (player.equippedRelic === 'sunfire' && (move.damageMult >= 1.5 || isSurge)) {
        enemy.applyBurn(3.0, Math.max(4, Math.round(player.getAttackDamage() * 0.25)));
      }
      // Crimson Fang heal on finisher/surge
      if (player.equippedRelic === 'vampire' && (move.damageMult >= 1.6 || isSurge)) {
        player.heal(Math.round(player.maxHp * 0.06));
      }

      // Shadow energy & combo increment
      const arcane = cfg.UPGRADES.arcane[player.upgrades.arcane - 1];
      if (!isSurge) {
        player.gainShadow((move.guardBreak ? 16 : 11) * (arcane ? arcane.shadowGainMult : 1));
      }
      game.registerHitCombo(enemy, totalDmg, isCrit);

      // Audio & Particles
      const bladeTier = cfg.UPGRADES.blade[player.upgrades.blade - 1];
      const sparkColor = isCrit ? '#fde047' : (bladeTier ? bladeTier.trailColor : '#9ce7ff');
      const hx = enemy.x - attackDir * 10;
      const hy = enemy.y - enemy.h * 0.55;

      Umbra.Particles.emitSparks(hx, hy, isCrit ? 22 : 12, {
        color: sparkColor,
        coreColor: '#ffffff',
        angle: attackDir > 0 ? 0 : Math.PI,
        spread: 1.5,
        speedMin: 120,
        speedMax: isCrit ? 480 : 310,
        size: isCrit ? 4 : 3
      });

      const txtColor = isCrit ? '#fde047' : '#ffffff';
      const txtSize = isCrit ? 21 : 17;
      Umbra.Particles.emitText(enemy.x, enemy.y - enemy.h - 10, `${totalDmg}${isCrit ? '!' : ''}`, txtColor, txtSize, -78, 0.72);

      if (enemy.dead) {
        Umbra.Audio.playSfx('hitHeavy');
        game.addHitstop(cfg.COMBAT.HITSTOP_KILL);
        game.addShake(9);
      } else if (isCrit) {
        Umbra.Audio.playSfx('hitHeavy');
        game.addHitstop(cfg.COMBAT.HITSTOP_HEAVY);
        game.addShake(6);
      } else {
        Umbra.Audio.playSfx('hitLight');
        game.addHitstop(cfg.COMBAT.HITSTOP_LIGHT);
        game.addShake(3);
      }
      return true;
    }
  };

  Umbra.Combat = Combat;
})(window.Umbra = window.Umbra || {});
