(function (Umbra) {
  'use strict';

  const cfg = Umbra.CONFIG;

  class Player {
    constructor(x, y, saveData) {
      this.x = x;
      this.y = y;
      this.vx = 0;
      this.vy = 0;
      this.hw = 17;
      this.h = 64;
      this.facing = 1;

      this.saveData = saveData;
      this.upgrades = { ...saveData.upgrades };
      this.playerLevel = saveData.playerLevel || 1;
      this.equippedRelic = saveData.equippedRelic || null;

      this.maxHp = this.computeMaxHp();
      this.hp = this.maxHp;
      this.displayHp = this.maxHp; // delayed damage trail bar
      this.shadow = 30;
      this.maxShadow = cfg.COMBAT.SHADOW_MAX;

      const flaskTier = cfg.UPGRADES.flask[this.upgrades.flask - 1];
      this.maxFlasks = flaskTier ? flaskTier.maxCharges : 2;
      this.flasks = this.maxFlasks;

      this.grounded = false;
      this.standingPlatform = null;
      this.coyoteTimer = 0;
      this.jumpBufferTimer = 0;
      this.jumpsLeft = 2;
      this.dropThroughTimer = 0;

      this.state = 'idle'; // idle, run, jump, fall, dash, guard, attack, plunge, hurt, dead, victory
      this.animTime = 0;
      this.stateTimer = 0;
      this.stepSoundTimer = 0;

      this.dashTimer = 0;
      this.dashCooldown = 0;
      this.afterimageTimer = 0;

      this.parryTimer = 0;
      this.parrySuccessTimer = 0;
      this.invulnTimer = 0;
      this.barrierTimer = 0;

      // Combat combo state
      this.currentMove = null;
      this.movePhase = 'none'; // windup, active, recovery
      this.moveTimer = 0;
      this.comboStep = 0; // 0, 1, 2
      this.comboResetTimer = 0;
      this.queuedCombo = false;
      this.queuedHeavy = false;
      this.hitIdsThisSwing = new Set();
      this.slashEmitted = false;

      this.lastSafeX = x;
      this.lastSafeY = y;
      this.checkpointX = x;
      this.checkpointY = y;
      this.dead = false;

      // Physics-simulated flowing scarf (7 nodes)
      this.scarf = [];
      for (let i = 0; i < 7; i++) {
        this.scarf.push({ x: x - i * 8, y: y - 48 + i * 2 });
      }
    }

    computeMaxHp() {
      const armor = cfg.UPGRADES.armor[this.upgrades.armor - 1];
      const levelBonus = (this.playerLevel - 1) * 15;
      return 115 + levelBonus + (armor ? armor.bonusHp : 0);
    }

    getAttackDamage() {
      const blade = cfg.UPGRADES.blade[this.upgrades.blade - 1];
      const levelBonus = (this.playerLevel - 1) * 2.5;
      return 18 + levelBonus + (blade ? blade.bonusDamage : 0);
    }

    refreshStatsFromSave(saveData) {
      const prevMax = this.maxHp;
      this.saveData = saveData;
      this.upgrades = { ...saveData.upgrades };
      this.playerLevel = saveData.playerLevel || 1;
      this.equippedRelic = saveData.equippedRelic || null;
      this.maxHp = this.computeMaxHp();
      const diff = this.maxHp - prevMax;
      if (diff > 0) this.hp = Math.min(this.maxHp, this.hp + diff);

      const flaskTier = cfg.UPGRADES.flask[this.upgrades.flask - 1];
      const prevMaxFlask = this.maxFlasks;
      this.maxFlasks = flaskTier ? flaskTier.maxCharges : 2;
      if (this.maxFlasks > prevMaxFlask) {
        this.flasks += (this.maxFlasks - prevMaxFlask);
      }
    }

    gainShadow(amount) {
      this.shadow = Math.min(this.maxShadow, this.shadow + amount);
    }

    heal(amount) {
      if (this.dead) return;
      this.hp = Math.min(this.maxHp, this.hp + amount);
      Umbra.Particles.emitSparks(this.x, this.y - 36, 12, {
        color: '#4ade80',
        coreColor: '#ffffff',
        gravity: -160,
        speedMin: 40,
        speedMax: 150
      });
    }

    useFlask() {
      if (this.dead || this.flasks <= 0 || this.hp >= this.maxHp) return false;
      const tier = cfg.UPGRADES.flask[this.upgrades.flask - 1];
      const amt = Math.round(this.maxHp * (tier ? tier.healFraction : 0.45));
      this.flasks--;
      this.heal(amt);
      if (this.upgrades.flask >= 3) {
        this.barrierTimer = 3.0;
      }
      Umbra.Audio.playSfx('heal');
      Umbra.Particles.emitRing(this.x, this.y - 36, 70, '#4ade80', 4, 0.35);
      Umbra.Particles.emitText(this.x, this.y - 82, `+${amt} HP`, '#4ade80', 18, -70, 0.85);
      return true;
    }

    takeChipDamage(amount, knockVx) {
      this.hp = Math.max(1, this.hp - amount);
      this.vx = knockVx;
      this.invulnTimer = 0.14;
    }

    takeDamage(amount, knockVx, knockVy) {
      if (this.dead) return;
      if (this.barrierTimer > 0) {
        amount = Math.max(1, Math.round(amount * 0.5));
      }
      this.hp = Math.max(0, this.hp - amount);
      this.vx = knockVx;
      this.vy = knockVy;
      this.invulnTimer = cfg.COMBAT.BASE_INVULN_HURT;
      this.currentMove = null;
      this.movePhase = 'none';
      this.queuedCombo = false;
      this.queuedHeavy = false;

      if (this.hp <= 0) {
        this.dead = true;
        this.state = 'dead';
        this.stateTimer = 0;
      } else {
        this.state = 'hurt';
        this.stateTimer = 0.24;
      }
    }

    respawnAtCheckpoint() {
      this.dead = false;
      this.x = this.checkpointX;
      this.y = this.checkpointY;
      this.vx = 0;
      this.vy = 0;
      this.hp = this.maxHp;
      this.displayHp = this.maxHp;
      this.flasks = this.maxFlasks;
      this.shadow = Math.max(35, this.shadow);
      this.state = 'idle';
      this.invulnTimer = 1.0;
      this.currentMove = null;
      this.movePhase = 'none';
    }

    update(dt, input, level, game) {
      this.animTime += dt;
      this.displayHp += (this.hp - this.displayHp) * Math.min(1, dt * 6);

      if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);
      if (this.barrierTimer > 0) this.barrierTimer = Math.max(0, this.barrierTimer - dt);
      if (this.dashCooldown > 0) this.dashCooldown = Math.max(0, this.dashCooldown - dt);
      if (this.parryTimer > 0) this.parryTimer = Math.max(0, this.parryTimer - dt);
      if (this.parrySuccessTimer > 0) this.parrySuccessTimer = Math.max(0, this.parrySuccessTimer - dt);
      if (this.dropThroughTimer > 0) this.dropThroughTimer = Math.max(0, this.dropThroughTimer - dt);
      if (this.comboResetTimer > 0) {
        this.comboResetTimer -= dt;
        if (this.comboResetTimer <= 0) this.comboStep = 0;
      }

      if (this.dead || this.state === 'victory') {
        this.vx *= Math.pow(0.85, dt * 60);
        this.vy = Math.min(cfg.PHYSICS.MAX_FALL_SPEED, this.vy + cfg.PHYSICS.GRAVITY * dt);
        Umbra.Physics.moveAndCollide(this, dt, level, false);
        this._updateScarf(dt);
        return;
      }

      // Track safe ground for pit fallback
      if (this.grounded && this.standingPlatform && !this.standingPlatform.crumble && !this.standingPlatform.moveX) {
        this.lastSafeX = this.x;
        this.lastSafeY = this.y;
      }

      // Jump buffering & coyote time
      if (input.jumpPressed) {
        this.jumpBufferTimer = cfg.PHYSICS.JUMP_BUFFER_TIME;
      } else if (this.jumpBufferTimer > 0) {
        this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
      }

      if (this.grounded) {
        this.coyoteTimer = cfg.PHYSICS.COYOTE_TIME;
        this.jumpsLeft = 2;
      } else if (this.coyoteTimer > 0) {
        this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
      }

      // Trigger Flask
      if (input.healPressed) {
        this.useFlask();
      }

      // Trigger Shadow Surge (Eclipse Wave)
      if (input.surgePressed && this.state !== 'hurt') {
        this._tryShadowSurge(game);
      }

      // Trigger Dash
      if (input.dashPressed && this.dashCooldown <= 0 && this.state !== 'hurt' && this.state !== 'dash') {
        this._startDash(input);
      }

      // Handle Hurt stun
      if (this.state === 'hurt') {
        this.stateTimer -= dt;
        this.vx *= Math.pow(0.9, dt * 60);
        this.vy = Math.min(cfg.PHYSICS.MAX_FALL_SPEED, this.vy + cfg.PHYSICS.GRAVITY * dt);
        Umbra.Physics.moveAndCollide(this, dt, level, false);
        if (this.stateTimer <= 0) {
          this.state = this.grounded ? 'idle' : 'fall';
        }
        this._updateScarf(dt);
        return;
      }

      // Handle Dash state
      if (this.state === 'dash') {
        this.dashTimer -= dt;
        this.afterimageTimer -= dt;
        if (this.afterimageTimer <= 0) {
          this.afterimageTimer = 0.036;
          Umbra.Particles.emitAfterimage({
            x: this.x,
            y: this.y,
            facing: this.facing,
            state: 'dash',
            color: '#67e8f9'
          });
        }
        this.vy = 0;
        Umbra.Physics.moveAndCollide(this, dt, level, false);
        if (this.dashTimer <= 0) {
          this.vx *= 0.48;
          this.state = this.grounded ? 'idle' : 'fall';
        }
        this._updateScarf(dt);
        return;
      }

      // Handle Attack & Plunge states
      if (this.state === 'attack' || this.state === 'plunge') {
        if (input.lightPressed) this.queuedCombo = true;
        if (input.heavyPressed) this.queuedHeavy = true;
        this._updateAttack(dt, input, level, game);
        this._updateScarf(dt);
        return;
      }

      // Guard / Parry input (holding S / Down on ground, or dedicated Guard key F/B)
      const wantsGuard = (input.guardHeld || (input.downHeld && this.grounded)) && this.grounded;
      if (wantsGuard) {
        if (this.state !== 'guard') {
          this.state = 'guard';
          this.parryTimer = cfg.COMBAT.PARRY_WINDOW;
        }
        // Allow facing flip while guarding
        if (input.moveX !== 0) this.facing = input.moveX > 0 ? 1 : -1;
        this.vx *= Math.pow(0.75, dt * 60);
        this.vy = Math.min(cfg.PHYSICS.MAX_FALL_SPEED, this.vy + cfg.PHYSICS.GRAVITY * dt);
        Umbra.Physics.moveAndCollide(this, dt, level, false);

        // Allow dropping through one-way platforms with Down + Jump
        if (this.jumpBufferTimer > 0 && input.downHeld && this.standingPlatform && this.standingPlatform.oneWay) {
          this.dropThroughTimer = cfg.PHYSICS.DROP_THROUGH_TIME;
          this.grounded = false;
          this.state = 'fall';
          this.jumpBufferTimer = 0;
          this.parryTimer = 0;
        } else if (input.lightPressed) {
          this._startAttack('light', input);
        } else if (input.heavyPressed) {
          this._startAttack('heavy', input);
        }
        this._updateScarf(dt);
        return;
      }

      // Initiate Attacks from Idle/Run/Air
      if (input.lightPressed) {
        if (!this.grounded && input.downHeld) {
          this._startAttack('plunge', input);
        } else if (input.upHeld) {
          this._startAttack('uppercut', input);
        } else {
          this._startAttack('light', input);
        }
        this._updateScarf(dt);
        return;
      }
      if (input.heavyPressed) {
        if (!this.grounded && input.downHeld) {
          this._startAttack('plunge', input);
        } else {
          this._startAttack('heavy', input);
        }
        this._updateScarf(dt);
        return;
      }

      // Standard Swordigo Horizontal Movement
      const moveDir = input.moveX;
      if (moveDir !== 0) {
        this.facing = moveDir > 0 ? 1 : -1;
        const accel = this.grounded ? cfg.PHYSICS.PLAYER_ACCEL : cfg.PHYSICS.PLAYER_AIR_ACCEL;
        this.vx += moveDir * accel * dt;
        const maxSpd = cfg.PHYSICS.PLAYER_MAX_SPEED * (this.equippedRelic === 'windwalker' ? 1.07 : 1);
        if (Math.abs(this.vx) > maxSpd) this.vx = moveDir * maxSpd;
      } else {
        const friction = this.grounded ? cfg.PHYSICS.PLAYER_FRICTION : cfg.PHYSICS.PLAYER_AIR_DRAG;
        if (Math.abs(this.vx) <= friction * dt) this.vx = 0;
        else this.vx -= Math.sign(this.vx) * friction * dt;
      }

      // Jump & Double Jump
      const jumpMult = this.equippedRelic === 'windwalker' ? 1.06 : 1.0;
      if (this.jumpBufferTimer > 0) {
        if (this.coyoteTimer > 0) {
          this.vy = cfg.PHYSICS.JUMP_VELOCITY * jumpMult;
          this.grounded = false;
          this.coyoteTimer = 0;
          this.jumpBufferTimer = 0;
          this.jumpsLeft = 1;
          Umbra.Audio.playSfx('jump');
          Umbra.Particles.emitSparks(this.x, this.y, 7, {
            color: '#cbd5e1',
            angle: -Math.PI / 2,
            spread: 1.4,
            speedMin: 40,
            speedMax: 140,
            gravity: 200
          });
        } else if (this.jumpsLeft > 0) {
          this.vy = cfg.PHYSICS.DOUBLE_JUMP_VELOCITY * jumpMult;
          this.jumpsLeft--;
          this.jumpBufferTimer = 0;
          Umbra.Audio.playSfx('doubleJump');
          Umbra.Particles.emitRing(this.x, this.y - 8, 44, '#67e8f9', 3, 0.25);
          Umbra.Particles.emitSparks(this.x, this.y - 6, 10, {
            color: '#67e8f9',
            angle: Math.PI / 2,
            spread: 1.6,
            speedMin: 60,
            speedMax: 180,
            gravity: 120
          });
        }
      }

      // Variable jump height cut on release
      if (!input.jumpHeld && this.vy < -180) {
        this.vy *= Math.pow(cfg.PHYSICS.JUMP_CUT_MULTIPLIER, dt * 20);
      }

      // Gravity & Collision
      const wasGrounded = this.grounded;
      this.vy = Math.min(cfg.PHYSICS.MAX_FALL_SPEED, this.vy + cfg.PHYSICS.GRAVITY * dt);
      Umbra.Physics.moveAndCollide(this, dt, level, false);

      if (!wasGrounded && this.grounded) {
        Umbra.Audio.playSfx('land');
        Umbra.Particles.emitSparks(this.x, this.y, 6, {
          color: '#94a3b8',
          angle: -Math.PI / 2,
          spread: 2.2,
          speedMin: 30,
          speedMax: 110,
          gravity: 300
        });
      }

      // State visual determination
      if (this.grounded) {
        if (Math.abs(this.vx) > 25) {
          this.state = 'run';
          this.stepSoundTimer -= dt;
          if (this.stepSoundTimer <= 0) {
            this.stepSoundTimer = 0.26;
            Umbra.Audio.playSfx('footstep');
          }
        } else {
          this.state = 'idle';
        }
      } else {
        this.state = this.vy < 0 ? 'jump' : 'fall';
      }

      // Bottomless Pit Safety Respawn
      if (this.y > level.height + 90) {
        this.takeDamage(18, 0, -100);
        if (!this.dead) {
          this.x = this.lastSafeX;
          this.y = this.lastSafeY - 12;
          this.vx = 0;
          this.vy = 0;
          Umbra.Particles.emitRing(this.x, this.y - 30, 56, '#67e8f9', 3, 0.3);
        }
      }

      this._updateScarf(dt);
    }

    _startDash(input) {
      if (input.moveX !== 0) this.facing = input.moveX > 0 ? 1 : -1;
      const relicMult = this.equippedRelic === 'windwalker' ? 0.75 : 1.0;
      const arcaneMult = 1 - (this.upgrades.arcane - 1) * 0.08;
      this.state = 'dash';
      this.dashTimer = cfg.PHYSICS.DASH_DURATION;
      this.dashCooldown = cfg.PHYSICS.DASH_COOLDOWN * relicMult * arcaneMult;
      this.vx = this.facing * cfg.PHYSICS.DASH_SPEED;
      this.vy = 0;
      this.invulnTimer = Math.max(this.invulnTimer, cfg.PHYSICS.DASH_DURATION + 0.06);
      this.currentMove = null;
      this.movePhase = 'none';
      this.afterimageTimer = 0;
      Umbra.Audio.playSfx('dash');
      Umbra.Particles.emitSparks(this.x, this.y - 34, 10, {
        color: '#67e8f9',
        angle: this.facing > 0 ? Math.PI : 0,
        spread: 0.9,
        speedMin: 120,
        speedMax: 300,
        gravity: 40
      });
    }

    _startAttack(kind, input) {
      if (input.moveX !== 0) this.facing = input.moveX > 0 ? 1 : -1;
      this.queuedCombo = false;
      this.queuedHeavy = false;
      this.hitIdsThisSwing.clear();
      this.slashEmitted = false;

      if (kind === 'plunge') {
        this.currentMove = cfg.MOVES.plunge;
        this.state = 'plunge';
        this.movePhase = 'windup';
        this.moveTimer = this.currentMove.windup;
        this.vx *= 0.25;
        this.vy = -120;
        return;
      }

      if (kind === 'uppercut') {
        this.currentMove = cfg.MOVES.uppercut;
        this.state = 'attack';
        this.movePhase = 'windup';
        this.moveTimer = this.currentMove.windup;
        if (this.grounded) this.vy = -210;
        return;
      }

      if (kind === 'heavy') {
        this.currentMove = cfg.MOVES.heavy;
        this.state = 'attack';
        this.movePhase = 'windup';
        this.moveTimer = this.currentMove.windup;
        this.comboStep = 0;
        return;
      }

      // 3-hit light chain
      const moveKey = this.comboStep === 0 ? 'light1' : (this.comboStep === 1 ? 'light2' : 'light3');
      this.currentMove = cfg.MOVES[moveKey];
      this.state = 'attack';
      this.movePhase = 'windup';
      this.moveTimer = this.currentMove.windup;
      this.comboStep = (this.comboStep + 1) % 3;
      this.comboResetTimer = cfg.COMBAT.COMBO_CHAIN_WINDOW + this.currentMove.windup + this.currentMove.active;
    }

    _updateAttack(dt, input, level, game) {
      const m = this.currentMove;
      if (!m) {
        this.state = this.grounded ? 'idle' : 'fall';
        return;
      }

      this.moveTimer -= dt;

      if (this.state === 'plunge') {
        if (this.movePhase === 'windup') {
          this.vy = Math.min(200, this.vy + 1400 * dt);
          if (this.moveTimer <= 0) {
            this.movePhase = 'active';
            this.moveTimer = m.active;
            this.vy = 940;
            Umbra.Audio.playSfx('slashHeavy');
          }
        } else if (this.movePhase === 'active') {
          this.vy = 980;
          Umbra.Physics.moveAndCollide(this, dt, level, false);
          const box = Umbra.Combat.getPlayerHitbox(this, m);
          game.applyPlayerAttackBox(box, m, this.hitIdsThisSwing);
          if (this.grounded || this.moveTimer <= 0) {
            this.movePhase = 'recovery';
            this.moveTimer = m.recovery;
            if (this.grounded) {
              Umbra.Audio.playSfx('hitHeavy');
              Umbra.Particles.emitRing(this.x, this.y - 6, 110, '#67e8f9', 5, 0.34, 0.15);
              Umbra.Particles.emitSparks(this.x, this.y - 4, 18, {
                color: '#7dd3fc',
                angle: -Math.PI / 2,
                spread: 2.5,
                speedMin: 120,
                speedMax: 360
              });
              game.addShake(8);
              // Ground shockwave bonus hit!
              const shockBox = { x: this.x - 85, y: this.y - 54, w: 170, h: 58 };
              game.applyPlayerAttackBox(shockBox, m, this.hitIdsThisSwing);
            }
          }
          return;
        } else {
          this.vx *= Math.pow(0.8, dt * 60);
          this.vy = Math.min(cfg.PHYSICS.MAX_FALL_SPEED, this.vy + cfg.PHYSICS.GRAVITY * dt);
          Umbra.Physics.moveAndCollide(this, dt, level, false);
          if (this.moveTimer <= 0) {
            this.currentMove = null;
            this.movePhase = 'none';
            this.state = this.grounded ? 'idle' : 'fall';
          }
          return;
        }
      }

      // Standard grounded/air melee attack phases
      if (this.movePhase === 'windup') {
        this.vx *= Math.pow(0.84, dt * 60);
        if (this.moveTimer <= 0) {
          this.movePhase = 'active';
          this.moveTimer = m.active;
          this.vx = this.facing * m.stepVelX;

          const bladeTier = cfg.UPGRADES.blade[this.upgrades.blade - 1];
          const color = m.guardBreak ? '#fbbf24' : bladeTier.trailColor;
          const core = bladeTier.coreColor;
          const rad = 64 + (bladeTier.reachBonus || 0);
          Umbra.Particles.emitSlashArc(
            this.x + this.facing * 12,
            this.y - 40,
            this.facing,
            rad,
            m.arcStart,
            m.arcEnd,
            color,
            core,
            m.guardBreak ? 24 : 18,
            0.22
          );
          if (m.guardBreak) Umbra.Audio.playSfx('slashHeavy');
          else if (m === cfg.MOVES.light3) Umbra.Audio.playSfx('slashFinisher');
          else Umbra.Audio.playSfx('slashLight');
        }
      } else if (this.movePhase === 'active') {
        this.vx *= Math.pow(0.88, dt * 60);
        const box = Umbra.Combat.getPlayerHitbox(this, m);
        game.applyPlayerAttackBox(box, m, this.hitIdsThisSwing);
        if (this.moveTimer <= 0) {
          this.movePhase = 'recovery';
          this.moveTimer = m.recovery;
        }
      } else if (this.movePhase === 'recovery') {
        this.vx *= Math.pow(0.82, dt * 60);
        // Allow canceling late recovery into next queued combo or dash
        if (this.moveTimer <= m.recovery * 0.55) {
          if (this.queuedHeavy) {
            this._startAttack('heavy', input);
            return;
          }
          if (this.queuedCombo) {
            this._startAttack('light', input);
            return;
          }
        }
        if (this.moveTimer <= 0) {
          this.currentMove = null;
          this.movePhase = 'none';
          this.state = this.grounded ? 'idle' : 'fall';
        }
      }

      this.vy = Math.min(cfg.PHYSICS.MAX_FALL_SPEED, this.vy + cfg.PHYSICS.GRAVITY * dt);
      Umbra.Physics.moveAndCollide(this, dt, level, false);
    }

    _tryShadowSurge(game) {
      const arcane = cfg.UPGRADES.arcane[this.upgrades.arcane - 1];
      if (this.shadow >= cfg.COMBAT.SHADOW_SURGE_COST) {
        // Full Eclipse Wave + Radiant Explosion
        this.shadow = 0;
        this.invulnTimer = Math.max(this.invulnTimer, 0.45);
        Umbra.Audio.playSfx('shadowSurge');
        Umbra.Particles.emitRing(this.x, this.y - 36, 175, '#c084fc', 7, 0.42, 0.22);
        Umbra.Particles.emitSparks(this.x, this.y - 36, 36, {
          color: '#c084fc',
          coreColor: '#ffffff',
          speedMin: 180,
          speedMax: 520,
          gravity: 100
        });
        Umbra.Particles.flash('#a855f7', 0.28, 3.2);
        Umbra.Particles.emitText(this.x, this.y - 95, 'ECLIPSE SURGE!', '#e879f9', 22, -70, 0.95);
        game.addShake(11);
        game.addHitstop(0.08);

        // Immediate AoE + fast piercing wave projectile
        const surgeDmg = (arcane ? arcane.surgeDamage : 65) + this.getAttackDamage() * 1.4;
        game.triggerPlayerSurgeWave(this.x, this.y - 38, this.facing, surgeDmg);
        return true;
      } else if (this.shadow >= cfg.COMBAT.SHADOW_BOLT_COST) {
        // Quick Shadow Blade Bolt
        this.shadow -= cfg.COMBAT.SHADOW_BOLT_COST;
        Umbra.Audio.playSfx('arcaneCast');
        const boltDmg = Math.round((arcane ? arcane.surgeDamage : 65) * 0.55 + this.getAttackDamage() * 0.7);
        game.spawnProjectile({
          x: this.x + this.facing * 28,
          y: this.y - 40,
          vx: this.facing * 680,
          vy: 0,
          radius: 14,
          damage: boltDmg,
          fromPlayer: true,
          pierce: false,
          color: '#c084fc',
          kind: 'crescent'
        });
        Umbra.Particles.emitSparks(this.x + this.facing * 24, this.y - 40, 10, {
          color: '#c084fc',
          speedMax: 240,
          gravity: 40
        });
        return true;
      }
      return false;
    }

    _updateScarf(dt) {
      const anchorX = this.x - this.facing * 6;
      const anchorY = this.y - 48;
      this.scarf[0].x = anchorX;
      this.scarf[0].y = anchorY;

      const windX = -this.facing * 55 - this.vx * 0.25;
      const segLen = 8.5;
      for (let i = 1; i < this.scarf.length; i++) {
        const prev = this.scarf[i - 1];
        const curr = this.scarf[i];
        curr.x += (windX + Math.sin(this.animTime * 7 + i * 0.9) * 28) * dt;
        curr.y += (32 + Math.cos(this.animTime * 6 + i * 0.7) * 18) * dt;

        const dx = curr.x - prev.x;
        const dy = curr.y - prev.y;
        const dist = Math.hypot(dx, dy) || 0.001;
        if (dist > segLen) {
          curr.x = prev.x + (dx / dist) * segLen;
          curr.y = prev.y + (dy / dist) * segLen;
        }
      }
    }
  }

  // Enemy Archetype Definitions
  const ENEMY_SPECS = {
    stalker: {
      name: 'Gloom Stalker',
      hp: 48,
      poise: 28,
      hw: 16,
      h: 62,
      speed: 175,
      damage: 13,
      xp: 22,
      shards: 10,
      score: 120,
      color: '#475569',
      trim: '#38bdf8',
      weapon: 'sword',
      windup: 0.36,
      active: 0.14,
      recovery: 0.55,
      reachX: 74,
      aggroRange: 440,
      attackRange: 68
    },
    shielder: {
      name: 'Bark Shielder',
      hp: 75,
      poise: 50,
      hw: 18,
      h: 64,
      speed: 125,
      damage: 16,
      xp: 32,
      shards: 15,
      score: 180,
      color: '#3f5241',
      trim: '#4ade80',
      weapon: 'shieldSword',
      hasShield: true,
      windup: 0.44,
      active: 0.14,
      recovery: 0.65,
      reachX: 74,
      aggroRange: 420,
      attackRange: 66
    },
    weaver: {
      name: 'Dusk Weaver',
      hp: 46,
      poise: 20,
      hw: 16,
      h: 64,
      speed: 140,
      damage: 15,
      xp: 28,
      shards: 14,
      score: 160,
      color: '#3b2c59',
      trim: '#c084fc',
      weapon: 'staff',
      ranged: true,
      windup: 0.56,
      active: 0.12,
      recovery: 1.15,
      aggroRange: 560,
      attackRange: 400
    },
    assassin: {
      name: 'Shadow Assassin',
      hp: 64,
      poise: 24,
      hw: 15,
      h: 60,
      speed: 245,
      damage: 17,
      xp: 38,
      shards: 18,
      score: 210,
      color: '#1e1b2e',
      trim: '#f472b6',
      weapon: 'daggers',
      windup: 0.29,
      active: 0.13,
      recovery: 0.45,
      reachX: 72,
      aggroRange: 490,
      attackRange: 76,
      lungeSpeed: 360
    },
    spearman: {
      name: 'Obsidian Spearman',
      hp: 84,
      poise: 42,
      hw: 17,
      h: 66,
      speed: 155,
      damage: 19,
      xp: 42,
      shards: 20,
      score: 230,
      color: '#362222',
      trim: '#fb923c',
      weapon: 'spear',
      windup: 0.38,
      active: 0.14,
      recovery: 0.6,
      reachX: 112,
      aggroRange: 480,
      attackRange: 102
    },
    brute: {
      name: 'Cinder Brute',
      hp: 135,
      poise: 85,
      hw: 24,
      h: 78,
      speed: 105,
      damage: 28,
      xp: 56,
      shards: 28,
      score: 300,
      color: '#451a1a',
      trim: '#f97316',
      weapon: 'hammer',
      unblockable: true,
      windup: 0.65,
      active: 0.16,
      recovery: 0.85,
      reachX: 98,
      aggroRange: 440,
      attackRange: 84
    },
    templar: {
      name: 'Astral Templar',
      hp: 120,
      poise: 65,
      hw: 18,
      h: 68,
      speed: 165,
      damage: 22,
      xp: 60,
      shards: 30,
      score: 340,
      color: '#2e1d52',
      trim: '#e879f9',
      weapon: 'shieldSword',
      hasShield: true,
      canRiposte: true,
      windup: 0.35,
      active: 0.14,
      recovery: 0.52,
      reachX: 84,
      aggroRange: 480,
      attackRange: 78
    },
    voidCaster: {
      name: 'Void Archmage',
      hp: 82,
      poise: 26,
      hw: 16,
      h: 66,
      speed: 150,
      damage: 21,
      xp: 52,
      shards: 26,
      score: 280,
      color: '#1b1035',
      trim: '#a855f7',
      weapon: 'staff',
      ranged: true,
      canTeleport: true,
      windup: 0.52,
      active: 0.12,
      recovery: 1.0,
      aggroRange: 590,
      attackRange: 440
    }
  };

  let nextEnemyId = 1;

  class Enemy {
    constructor(specKey, x, y, levelIndex = 0) {
      const spec = ENEMY_SPECS[specKey] || ENEMY_SPECS.stalker;
      this.id = nextEnemyId++;
      this.specKey = specKey;
      this.spec = spec;
      this.name = spec.name;
      this.isBoss = false;

      const scale = 1 + levelIndex * 0.14;
      this.x = x;
      this.y = y;
      this.spawnX = x;
      this.vx = 0;
      this.vy = 0;
      this.hw = spec.hw;
      this.h = spec.h;
      this.facing = -1;
      this.grounded = false;

      this.maxHp = Math.round(spec.hp * scale);
      this.hp = this.maxHp;
      this.displayHp = this.maxHp;
      this.maxPoise = spec.poise;
      this.poise = this.maxPoise;

      this.state = 'idle'; // idle, patrol, chase, guard, windup, active, recovery, stagger, hurt, dead
      this.animTime = Math.random() * 5;
      this.stateTimer = 0;
      this.attackCooldown = 0.4 + Math.random() * 0.5;
      this.hitPlayerThisSwing = false;
      this.isGuarding = false;
      this.blockedHitsCount = 0;

      this.staggerTimer = 0;
      this.parryVulnMult = 1.5;
      this.invulnTimer = 0;
      this.chillTimer = 0;
      this.burnTimer = 0;
      this.burnTick = 0;
      this.burnDmg = 0;
      this.dead = false;
      this.deathTimer = 0;
      this.patrolDir = Math.random() > 0.5 ? 1 : -1;
      this.teleportCooldown = 2.0;
    }

    applyBurn(duration, dmgPerTick) {
      this.burnTimer = duration;
      this.burnDmg = dmgPerTick;
    }

    onParried(duration, vulnMult) {
      this.staggerTimer = duration;
      this.parryVulnMult = vulnMult;
      this.state = 'stagger';
      this.isGuarding = false;
      this.vx = -this.facing * 160;
      this.attackCooldown = 0.7;
    }

    breakGuard() {
      this.isGuarding = false;
      this.staggerTimer = 0.85;
      this.parryVulnMult = 1.35;
      this.state = 'stagger';
      this.blockedHitsCount = 0;
    }

    onBlockedHit(player) {
      this.blockedHitsCount++;
      this.vx = Math.sign(this.x - player.x) * 80;
      if (this.spec.canRiposte && this.blockedHitsCount >= 2) {
        this.blockedHitsCount = 0;
        this.isGuarding = false;
        this.facing = player.x >= this.x ? 1 : -1;
        this.state = 'windup';
        this.stateTimer = 0.25;
        this.hitPlayerThisSwing = false;
        Umbra.Particles.emitText(this.x, this.y - this.h - 20, 'RIPOSTE!', '#e879f9', 15, -60, 0.7);
      }
    }

    takeHit(dmg, poiseDmg, knockVx, knockVy, game) {
      if (this.dead) return;
      this.hp = Math.max(0, this.hp - dmg);
      this.poise -= poiseDmg;
      this.isGuarding = false;

      if (this.hp <= 0) {
        this.dead = true;
        this.state = 'dead';
        this.deathTimer = 0.45;
        this.vx = knockVx * 0.75;
        this.vy = Math.min(-120, knockVy);
        game.onEnemyKilled(this);
        return;
      }

      if (this.staggerTimer > 0) {
        this.vx = knockVx * 0.6;
        return;
      }

      if (this.poise <= 0 || this.state === 'idle' || this.state === 'chase' || this.state === 'recovery') {
        this.poise = this.maxPoise;
        this.state = 'hurt';
        this.stateTimer = 0.24;
        this.vx = knockVx;
        this.vy = this.grounded ? knockVy : Math.min(this.vy, knockVy * 0.6);
      }
    }

    update(dt, player, level, game) {
      this.animTime += dt;
      this.displayHp += (this.hp - this.displayHp) * Math.min(1, dt * 7);

      if (this.dead) {
        this.deathTimer -= dt;
        this.vx *= Math.pow(0.88, dt * 60);
        this.vy = Math.min(cfg.PHYSICS.MAX_FALL_SPEED, this.vy + cfg.PHYSICS.GRAVITY * dt);
        Umbra.Physics.moveAndCollide(this, dt, level, false);
        return;
      }

      if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);
      if (this.chillTimer > 0) this.chillTimer = Math.max(0, this.chillTimer - dt);
      if (this.attackCooldown > 0) this.attackCooldown = Math.max(0, this.attackCooldown - dt);
      if (this.teleportCooldown > 0) this.teleportCooldown = Math.max(0, this.teleportCooldown - dt);

      // Sunfire Burn DoT
      if (this.burnTimer > 0) {
        this.burnTimer -= dt;
        this.burnTick -= dt;
        if (this.burnTick <= 0) {
          this.burnTick = 0.65;
          this.hp = Math.max(0, this.hp - this.burnDmg);
          Umbra.Particles.emitSparks(this.x, this.y - this.h * 0.5, 5, { color: '#fb923c', gravity: -150, speedMax: 120 });
          Umbra.Particles.emitText(this.x, this.y - this.h - 6, `${this.burnDmg}`, '#fb923c', 13, -45, 0.55);
          if (this.hp <= 0) {
            this.dead = true;
            this.state = 'dead';
            this.deathTimer = 0.4;
            game.onEnemyKilled(this);
            return;
          }
        }
      }

      const speedFactor = this.chillTimer > 0 ? 0.58 : 1.0;
      const dx = player.x - this.x;
      const dy = player.y - this.y;
      const dist = Math.hypot(dx, dy);

      if (this.state === 'stagger') {
        this.staggerTimer -= dt;
        this.vx *= Math.pow(0.84, dt * 60);
        if (this.staggerTimer <= 0) {
          this.state = 'idle';
          this.parryVulnMult = 1.5;
        }
      } else if (this.state === 'hurt') {
        this.stateTimer -= dt;
        this.vx *= Math.pow(0.85, dt * 60);
        if (this.stateTimer <= 0) {
          this.state = 'chase';
        }
      } else if (this.state === 'windup') {
        this.stateTimer -= dt * speedFactor;
        this.vx *= Math.pow(0.8, dt * 60);
        if (this.stateTimer <= 0) {
          this.state = 'active';
          this.stateTimer = this.spec.active;
          this.hitPlayerThisSwing = false;
          if (this.spec.ranged) {
            this._fireRanged(player, game);
          } else {
            if (this.spec.lungeSpeed) this.vx = this.facing * this.spec.lungeSpeed * speedFactor;
            else this.vx = this.facing * 120;
            Umbra.Particles.emitSlashArc(
              this.x + this.facing * 10,
              this.y - 38,
              this.facing,
              this.spec.reachX * 0.72,
              -1.3,
              1.1,
              this.spec.unblockable ? '#fb7185' : this.spec.trim,
              '#ffffff',
              16,
              0.2
            );
            Umbra.Audio.playSfx(this.spec.unblockable ? 'slashHeavy' : 'slashLight');
          }
        }
      } else if (this.state === 'active') {
        this.stateTimer -= dt * speedFactor;
        this.vx *= Math.pow(0.88, dt * 60);
        if (!this.spec.ranged && !this.hitPlayerThisSwing) {
          const atkBox = Umbra.Combat.getEnemyHitbox(this, this.spec);
          if (Umbra.Physics.rectOverlap(atkBox, Umbra.Physics.entityBox(player))) {
            const resolved = Umbra.Combat.resolveEnemyHitOnPlayer(this, this.spec, player, game);
            if (resolved) this.hitPlayerThisSwing = true;
          }
        }
        if (this.stateTimer <= 0) {
          this.state = 'recovery';
          this.stateTimer = this.spec.recovery;
        }
      } else if (this.state === 'recovery') {
        this.stateTimer -= dt * speedFactor;
        this.vx *= Math.pow(0.82, dt * 60);
        if (this.stateTimer <= 0) {
          this.state = 'chase';
          this.attackCooldown = 0.35 + Math.random() * 0.4;
        }
      } else {
        // AI decision: Patrol or Chase/Attack
        if (dist < this.spec.aggroRange && Math.abs(dy) < 200 && !player.dead) {
          this.facing = dx >= 0 ? 1 : -1;

          // Ranged kiting & teleport
          if (this.spec.ranged) {
            this.isGuarding = false;
            if (this.spec.canTeleport && dist < 130 && this.teleportCooldown <= 0) {
              this.teleportCooldown = 4.5;
              const targetX = this.x - this.facing * 200;
              if (targetX > 80 && targetX < level.width - 80) {
                Umbra.Particles.emitRing(this.x, this.y - 34, 48, '#c084fc', 3, 0.25);
                this.x = targetX;
                Umbra.Particles.emitRing(this.x, this.y - 34, 48, '#c084fc', 3, 0.25);
              }
            } else if (dist < 160 && Umbra.Physics.hasGroundAhead(this, -this.facing, level)) {
              this.vx = -this.facing * this.spec.speed * 0.85 * speedFactor;
            } else if (dist > this.spec.attackRange * 0.9 && Umbra.Physics.hasGroundAhead(this, this.facing, level)) {
              this.vx = this.facing * this.spec.speed * 0.75 * speedFactor;
            } else {
              this.vx *= 0.8;
            }

            if (dist <= this.spec.attackRange && this.attackCooldown <= 0) {
              this._beginWindup();
            }
          } else {
            // Melee AI
            if (dist <= this.spec.attackRange && Math.abs(dy) < 75) {
              this.vx *= 0.75;
              if (this.attackCooldown <= 0) {
                this.isGuarding = false;
                this._beginWindup();
              } else if (this.spec.hasShield) {
                this.isGuarding = true;
              }
            } else {
              // Advance if safe ledge ahead
              if (this.spec.hasShield && dist < 210 && player.state === 'attack') {
                this.isGuarding = true;
                this.vx = 0;
              } else {
                this.isGuarding = this.spec.hasShield && Math.random() < 0.02 ? true : (this.spec.hasShield && dist < 165 ? this.isGuarding : false);
                if (Umbra.Physics.hasGroundAhead(this, this.facing, level) && !Umbra.Physics.hasWallAhead(this, this.facing, level)) {
                  this.vx = this.facing * this.spec.speed * speedFactor;
                } else {
                  this.vx = 0;
                }
              }
            }
          }
        } else {
          // Gentle patrol around spawn
          this.isGuarding = false;
          this.state = 'patrol';
          if (Math.abs(this.x - this.spawnX) > 110 || !Umbra.Physics.hasGroundAhead(this, this.patrolDir, level) || Umbra.Physics.hasWallAhead(this, this.patrolDir, level)) {
            this.patrolDir *= -1;
          }
          this.facing = this.patrolDir;
          this.vx = this.patrolDir * this.spec.speed * 0.42 * speedFactor;
        }
      }

      this.vy = Math.min(cfg.PHYSICS.MAX_FALL_SPEED, this.vy + cfg.PHYSICS.GRAVITY * dt);
      Umbra.Physics.moveAndCollide(this, dt, level, false);
    }

    _beginWindup() {
      this.state = 'windup';
      this.stateTimer = this.spec.windup;
      this.attackCooldown = 0.75 + Math.random() * 0.45;
      if (this.spec.unblockable) {
        Umbra.Audio.playSfx('telegraph');
      }
    }

    _fireRanged(player, game) {
      Umbra.Audio.playSfx('arcaneCast');
      const ang = Math.atan2((player.y - 36) - (this.y - 42), player.x - this.x);
      const speed = this.spec.canTeleport ? 410 : 350;
      game.spawnProjectile({
        x: this.x + this.facing * 20,
        y: this.y - 42,
        vx: Math.cos(ang) * speed,
        vy: Math.sin(ang) * speed * 0.65,
        radius: 11,
        damage: this.spec.damage,
        fromPlayer: false,
        color: this.spec.trim,
        kind: 'orb'
      });
      if (this.spec.canTeleport) {
        // Void Archmage fires an angled twin bolt
        game.spawnProjectile({
          x: this.x + this.facing * 20,
          y: this.y - 46,
          vx: Math.cos(ang - 0.16) * speed * 0.92,
          vy: Math.sin(ang - 0.16) * speed * 0.65,
          radius: 9,
          damage: Math.round(this.spec.damage * 0.8),
          fromPlayer: false,
          color: '#e879f9',
          kind: 'orb'
        });
      }
    }
  }

  // Boss Entity — Multi-Pattern Tactical Duelists
  class Boss extends Enemy {
    constructor(bossDef, levelIndex) {
      super('templar', bossDef.x, bossDef.y, levelIndex);
      this.isBoss = true;
      this.bossType = bossDef.type;
      this.name = bossDef.name;
      this.title = bossDef.title;

      const bossConfigs = {
        thornSentinel: { hp: 320, poise: 90, hw: 24, h: 86, speed: 145, damage: 22, color: '#243b30', trim: '#5eead4', weapon: 'greatsword', score: 1200, shards: 90, xp: 140 },
        tideDuelist: { hp: 420, poise: 65, hw: 18, h: 74, speed: 230, damage: 24, color: '#14334a', trim: '#38bdf8', weapon: 'rapier', score: 1700, shards: 125, xp: 190 },
        forgeWarden: { hp: 560, poise: 130, hw: 28, h: 94, speed: 135, damage: 30, color: '#451614', trim: '#fb923c', weapon: 'hammer', score: 2300, shards: 165, xp: 250 },
        vespera: { hp: 650, poise: 75, hw: 19, h: 78, speed: 210, damage: 26, color: '#2d1554', trim: '#e879f9', weapon: 'astralSword', score: 3000, shards: 210, xp: 320 },
        malakor: { hp: 860, poise: 95, hw: 20, h: 82, speed: 235, damage: 32, color: '#260818', trim: '#fbbf24', weapon: 'eclipseKatana', score: 5000, shards: 350, xp: 500 }
      };

      const bc = bossConfigs[this.bossType] || bossConfigs.thornSentinel;
      this.maxHp = bc.hp;
      this.hp = bc.hp;
      this.displayHp = bc.hp;
      this.maxPoise = bc.poise;
      this.poise = bc.poise;
      this.hw = bc.hw;
      this.h = bc.h;
      this.spec = {
        ...this.spec,
        ...bc,
        reachX: 105,
        aggroRange: 950
      };

      this.engaged = false;
      this.phase2 = false;
      this.currentPattern = null;
      this.patternStep = 0;
      this.hasShield = this.bossType === 'thornSentinel' || this.bossType === 'malakor';
    }

    onParried(duration, vulnMult) {
      this.staggerTimer = Math.max(0.95, duration * 0.8);
      this.parryVulnMult = vulnMult;
      this.state = 'stagger';
      this.isGuarding = false;
      this.vx = -this.facing * 180;
      this.attackCooldown = 0.9;
    }

    takeHit(dmg, poiseDmg, knockVx, knockVy, game) {
      if (this.dead) return;
      this.hp = Math.max(0, this.hp - dmg);
      this.poise -= poiseDmg;
      this.isGuarding = false;

      if (!this.phase2 && this.hp > 0 && this.hp <= this.maxHp * 0.55) {
        this.phase2 = true;
        this.invulnTimer = 0.55;
        this.state = 'phaseShift';
        this.stateTimer = 0.65;
        this.vx = 0;
        Umbra.Audio.playSfx('shadowSurge');
        Umbra.Particles.emitRing(this.x, this.y - 45, 190, this.spec.trim, 6, 0.45, 0.2);
        Umbra.Particles.emitText(this.x, this.y - this.h - 32, 'PHASE II AWAKENED!', '#fbbf24', 22, -65, 1.2);
        game.addShake(10);
      }

      if (this.hp <= 0) {
        this.dead = true;
        this.state = 'dead';
        this.deathTimer = 1.2;
        this.vx = knockVx * 0.4;
        this.vy = -180;
        game.onBossDefeated(this);
        return;
      }

      // Bosses only flinch briefly when poise breaks!
      if (this.poise <= 0 && this.state !== 'phaseShift') {
        this.poise = this.maxPoise;
        this.state = 'stagger';
        this.staggerTimer = 0.55;
        this.vx = knockVx * 0.45;
      }
    }

    update(dt, player, level, game) {
      this.animTime += dt;
      this.displayHp += (this.hp - this.displayHp) * Math.min(1, dt * 6);

      if (this.dead) {
        this.deathTimer -= dt;
        this.vx *= 0.9;
        this.vy = Math.min(cfg.PHYSICS.MAX_FALL_SPEED, this.vy + cfg.PHYSICS.GRAVITY * dt);
        Umbra.Physics.moveAndCollide(this, dt, level, false);
        return;
      }

      if (!this.engaged) {
        this.vy = Math.min(cfg.PHYSICS.MAX_FALL_SPEED, this.vy + cfg.PHYSICS.GRAVITY * dt);
        Umbra.Physics.moveAndCollide(this, dt, level, false);
        return;
      }

      if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);
      if (this.chillTimer > 0) this.chillTimer = Math.max(0, this.chillTimer - dt);
      if (this.attackCooldown > 0) this.attackCooldown = Math.max(0, this.attackCooldown - dt);

      if (this.burnTimer > 0) {
        this.burnTimer -= dt;
        this.burnTick -= dt;
        if (this.burnTick <= 0) {
          this.burnTick = 0.65;
          this.hp = Math.max(1, this.hp - this.burnDmg);
          Umbra.Particles.emitSparks(this.x, this.y - this.h * 0.5, 5, { color: '#fb923c', gravity: -120 });
        }
      }

      const speedFactor = (this.chillTimer > 0 ? 0.65 : 1.0) * (this.phase2 ? 1.2 : 1.0);
      const dx = player.x - this.x;
      const dist = Math.abs(dx);

      if (this.state === 'phaseShift') {
        this.stateTimer -= dt;
        if (this.stateTimer <= 0) this.state = 'chase';
      } else if (this.state === 'stagger') {
        this.staggerTimer -= dt;
        this.vx *= 0.85;
        if (this.staggerTimer <= 0) {
          this.state = 'chase';
          this.parryVulnMult = 1.5;
        }
      } else if (this.state === 'windup') {
        this.stateTimer -= dt * speedFactor;
        this.vx *= 0.82;
        if (this.stateTimer <= 0) {
          this._executeBossActive(player, game);
        }
      } else if (this.state === 'active') {
        this.stateTimer -= dt * speedFactor;
        if (this.currentPattern && this.currentPattern.dashVel) {
          this.vx = this.facing * this.currentPattern.dashVel * speedFactor;
        } else {
          this.vx *= 0.9;
        }
        if (this.currentPattern && !this.currentPattern.rangedOnly && !this.hitPlayerThisSwing) {
          const box = Umbra.Combat.getEnemyHitbox(this, this.currentPattern);
          if (Umbra.Physics.rectOverlap(box, Umbra.Physics.entityBox(player))) {
            if (Umbra.Combat.resolveEnemyHitOnPlayer(this, this.currentPattern, player, game)) {
              this.hitPlayerThisSwing = true;
            }
          }
        }
        if (this.stateTimer <= 0) {
          if (this.currentPattern && this.currentPattern.followUp) {
            this._startPattern(this.currentPattern.followUp, player);
          } else {
            this.state = 'recovery';
            this.stateTimer = (this.currentPattern ? this.currentPattern.recovery : 0.55) / (this.phase2 ? 1.15 : 1);
          }
        }
      } else if (this.state === 'recovery') {
        this.stateTimer -= dt;
        this.vx *= 0.84;
        if (this.stateTimer <= 0) {
          this.state = 'chase';
          this.attackCooldown = this.phase2 ? 0.35 : 0.65;
        }
      } else {
        // Boss Tactical Movement & Pattern Selection
        this.facing = dx >= 0 ? 1 : -1;
        this.isGuarding = this.hasShield && dist < 170 && player.state === 'attack' && this.attackCooldown > 0.15;

        if (this.attackCooldown <= 0 && !player.dead) {
          this._chooseBossPattern(dist, player, level);
        } else {
          if (dist > 85) {
            this.vx = this.facing * this.spec.speed * speedFactor;
          } else {
            this.vx *= 0.78;
          }
        }
      }

      this.vy = Math.min(cfg.PHYSICS.MAX_FALL_SPEED, this.vy + cfg.PHYSICS.GRAVITY * dt);
      Umbra.Physics.moveAndCollide(this, dt, level, false);
    }

    _chooseBossPattern(dist, player, level) {
      this.isGuarding = false;
      const r = Math.random();

      if (this.bossType === 'thornSentinel') {
        if (dist > 180) {
          this._startPattern({
            name: 'Leap Slam', windup: 0.48, active: 0.24, recovery: 0.65,
            damage: 25, reachX: 115, reachY: 75, unblockable: true, dashVel: 410,
            jumpVy: -420, shockwave: true
          }, player);
        } else if (r < 0.6) {
          this._startPattern({
            name: 'Broad Cleave', windup: 0.38, active: 0.16, recovery: 0.52,
            damage: 21, reachX: 110, reachY: 72, unblockable: false, dashVel: 140
          }, player);
        } else {
          this._startPattern({
            name: 'Crushing Overhead', windup: 0.56, active: 0.16, recovery: 0.7,
            damage: 28, reachX: 108, reachY: 85, unblockable: true, shockwave: true
          }, player);
        }
        return;
      }

      if (this.bossType === 'tideDuelist') {
        if (r < 0.35 && dist > 160) {
          // Tidal crescent projectile
          this._startPattern({
            name: 'Tidal Crescent', windup: 0.42, active: 0.14, recovery: 0.48,
            damage: 22, rangedOnly: true, fireWave: true
          }, player);
        } else if (r < 0.7) {
          // 2-hit rapier flurry
          this._startPattern({
            name: 'Rapier Thrust', windup: 0.30, active: 0.14, recovery: 0.25,
            damage: 18, reachX: 118, reachY: 54, dashVel: 390,
            followUp: {
              name: 'Tidal Spin', windup: 0.22, active: 0.15, recovery: 0.55,
              damage: 24, reachX: 105, reachY: 70, dashVel: 200
            }
          }, player);
        } else {
          // Shadow-step behind player
          const behindX = player.x + (player.facing > 0 ? -95 : 95);
          if (level.arenaLock && behindX > level.arenaLock.minX + 30 && behindX < level.arenaLock.maxX - 30) {
            Umbra.Particles.emitRing(this.x, this.y - 36, 48, '#38bdf8', 3, 0.25);
            this.x = behindX;
            this.facing = player.x >= this.x ? 1 : -1;
          }
          this._startPattern({
            name: 'Ambush Lunge', windup: 0.32, active: 0.15, recovery: 0.55,
            damage: 25, reachX: 105, reachY: 60, unblockable: true, dashVel: 330
          }, player);
        }
        return;
      }

      if (this.bossType === 'forgeWarden') {
        if (dist > 200 && r < 0.5) {
          this._startPattern({
            name: 'Molten Bull Charge', windup: 0.55, active: 0.38, recovery: 0.72,
            damage: 32, reachX: 98, reachY: 82, unblockable: true, dashVel: 470
          }, player);
        } else if (r < 0.65) {
          this._startPattern({
            name: 'Anvil Quake', windup: 0.58, active: 0.18, recovery: 0.68,
            damage: 34, reachX: 125, reachY: 84, unblockable: true, shockwave: true, doubleWave: this.phase2
          }, player);
        } else {
          this._startPattern({
            name: 'Iron Sweep', windup: 0.40, active: 0.16, recovery: 0.5,
            damage: 26, reachX: 118, reachY: 70, unblockable: false, dashVel: 140
          }, player);
        }
        return;
      }

      if (this.bossType === 'vespera') {
        if (r < 0.42) {
          this._startPattern({
            name: 'Choir Volley', windup: 0.46, active: 0.15, recovery: 0.55,
            damage: 22, rangedOnly: true, fireFan: true
          }, player);
        } else if (r < 0.75) {
          this._startPattern({
            name: 'Mirror Dash', windup: 0.34, active: 0.24, recovery: 0.48,
            damage: 27, reachX: 104, reachY: 68, unblockable: true, dashVel: 540
          }, player);
        } else {
          this._startPattern({
            name: 'Astral Slash', windup: 0.32, active: 0.15, recovery: 0.45,
            damage: 24, reachX: 112, reachY: 72, dashVel: 220,
            followUp: this.phase2 ? {
              name: 'Prism Burst', windup: 0.26, active: 0.14, recovery: 0.5,
              damage: 22, rangedOnly: true, fireWave: true
            } : null
          }, player);
        }
        return;
      }

      // Lord Malakor — Sovereign of the Eclipse (Final Boss)
      if (r < 0.28 && dist > 170) {
        this._startPattern({
          name: 'Eclipse Crescent', windup: 0.38, active: 0.15, recovery: 0.45,
          damage: 28, rangedOnly: true, fireWave: true, doubleWave: this.phase2
        }, player);
      } else if (r < 0.62) {
        // Master 3-hit combo!
        this._startPattern({
          name: 'Sovereign Cut', windup: 0.28, active: 0.13, recovery: 0.18,
          damage: 22, reachX: 108, reachY: 66, dashVel: 210,
          followUp: {
            name: 'Dusk Crescent', windup: 0.22, active: 0.13, recovery: 0.20,
            damage: 25, reachX: 114, reachY: 74, dashVel: 250,
            followUp: this.phase2 ? {
              name: 'Eclipse Finisher', windup: 0.34, active: 0.16, recovery: 0.6,
              damage: 34, reachX: 124, reachY: 82, unblockable: true, dashVel: 340, shockwave: true
            } : null
          }
        }, player);
      } else {
        // Shadow Step + Crimson Sever
        if (dist > 150 && level.arenaLock) {
          const destX = player.x + (player.facing > 0 ? -110 : 110);
          if (destX > level.arenaLock.minX + 35 && destX < level.arenaLock.maxX - 35) {
            Umbra.Particles.emitRing(this.x, this.y - 40, 56, '#fbbf24', 3, 0.25);
            this.x = destX;
            this.facing = player.x >= this.x ? 1 : -1;
          }
        }
        this._startPattern({
          name: 'Shadow Sever', windup: 0.42, active: 0.20, recovery: 0.56,
          damage: 35, reachX: 120, reachY: 74, unblockable: true, dashVel: 490
        }, player);
      }
    }

    _startPattern(pat, player) {
      this.currentPattern = pat;
      this.facing = player.x >= this.x ? 1 : -1;
      this.state = 'windup';
      this.stateTimer = pat.windup;
      this.hitPlayerThisSwing = false;
      if (pat.jumpVy) this.vy = pat.jumpVy;
      if (pat.unblockable) Umbra.Audio.playSfx('telegraph');
    }

    _executeBossActive(player, game) {
      const p = this.currentPattern;
      this.state = 'active';
      this.stateTimer = p.active;

      if (p.fireWave) {
        Umbra.Audio.playSfx('arcaneCast');
        game.spawnProjectile({
          x: this.x + this.facing * 28,
          y: this.y - 40,
          vx: this.facing * 450,
          vy: 0,
          radius: 17,
          damage: p.damage,
          fromPlayer: false,
          color: this.spec.trim,
          kind: 'crescent'
        });
        if (p.doubleWave) {
          game.spawnProjectile({
            x: this.x - this.facing * 18,
            y: this.y - 42,
            vx: -this.facing * 390,
            vy: 0,
            radius: 15,
            damage: p.damage,
            fromPlayer: false,
            color: '#fb7185',
            kind: 'crescent'
          });
        }
        return;
      }

      if (p.fireFan) {
        Umbra.Audio.playSfx('arcaneCast');
        const baseAng = Math.atan2((player.y - 36) - (this.y - 46), player.x - this.x);
        const count = this.phase2 ? 4 : 3;
        for (let i = 0; i < count; i++) {
          const offset = (i - (count - 1) / 2) * 0.22;
          game.spawnProjectile({
            x: this.x + this.facing * 20,
            y: this.y - 46,
            vx: Math.cos(baseAng + offset) * 390,
            vy: Math.sin(baseAng + offset) * 390,
            radius: 11,
            damage: p.damage,
            fromPlayer: false,
            color: this.spec.trim,
            kind: 'orb'
          });
        }
        return;
      }

      Umbra.Audio.playSfx(p.unblockable ? 'slashHeavy' : 'slashFinisher');
      Umbra.Particles.emitSlashArc(
        this.x + this.facing * 14,
        this.y - 42,
        this.facing,
        (p.reachX || 105) * 0.85,
        -1.6,
        1.3,
        p.unblockable ? '#fb7185' : this.spec.trim,
        '#ffffff',
        22,
        0.24
      );

      if (p.shockwave) {
        Umbra.Particles.emitRing(this.x + this.facing * 36, this.y - 8, 125, p.unblockable ? '#fb7185' : this.spec.trim, 5, 0.35);
        game.addShake(7);
        if (p.doubleWave) {
          game.spawnProjectile({
            x: this.x + this.facing * 25,
            y: this.y - 24,
            vx: this.facing * 370,
            vy: 0,
            radius: 14,
            damage: Math.round(p.damage * 0.75),
            fromPlayer: false,
            color: '#fb923c',
            kind: 'crescent'
          });
        }
      }
    }
  }

  Umbra.Entities = {
    Player,
    Enemy,
    Boss,
    ENEMY_SPECS
  };
})(window.Umbra = window.Umbra || {});
