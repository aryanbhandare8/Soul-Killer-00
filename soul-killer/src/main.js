(function (Umbra) {
  'use strict';

  const cfg = Umbra.CONFIG;

  class UmbraGame {
    constructor() {
      this.canvas = document.getElementById('game-canvas');
      this.renderer = new Umbra.Renderer(this.canvas);
      this.saveData = Umbra.Storage.load();

      this.state = 'MENU'; // MENU | PLAYING | PAUSED | FORGE | GAMEOVER | VICTORY
      this.currentLevelIndex = 0;
      this.level = null;
      this.player = null;
      this.enemies = [];
      this.boss = null;
      this.projectiles = [];
      this.pickups = [];
      this.destructibles = [];
      this.chests = [];
      this.shrines = [];
      this.switches = [];

      this.levelTime = 0;
      this.levelTimer = 0;
      this.score = 0;
      this.shardsEarnedThisRun = 0;
      this.levelKills = 0;
      this.levelParries = 0;
      this.hasCheckpoint = false;
      this.damageTakenThisRun = 0;

      this.comboCount = 0;
      this.comboTimer = 0;
      this.hitstopTimer = 0;
      this.victoryDelayTimer = 0;
      this.deathDelayTimer = 0;

      // Input states
      this.keys = new Set();
      this.justPressed = new Set();
      this.virtualHeld = new Set();
      this.virtualJustPressed = new Set();

      this.ui = new Umbra.UI(this);
      this.applySettings();

      this._bindGlobalEvents();
      this.renderer.resize();
      Umbra.Audio.setMusicState('menu', 0);

      this.lastFrameTime = performance.now();
      this.accumulator = 0;
      this._loop = this._loop.bind(this);
      requestAnimationFrame(this._loop);

      // Expose read-only/helper debug surface for automated testing verification
      window.__UMBRA_GAME__ = this;
    }

    applySettings() {
      const s = this.saveData.settings;
      Umbra.Audio.setSettings(s);
      Umbra.Particles.setQuality(s.particles || 'high');
      this.renderer.screenShakeEnabled = s.screenShake !== false;
      this.ui.syncSettingsUI();
    }

    _bindGlobalEvents() {
      window.addEventListener('resize', () => {
        this.renderer.resize();
        this.ui.updateTouchVisibility();
      });

      const unlockOnce = () => Umbra.Audio.unlock();
      window.addEventListener('pointerdown', unlockOnce, { passive: true });
      window.addEventListener('keydown', unlockOnce, { passive: true });

      window.addEventListener('keydown', (e) => {
        const code = e.code;
        if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(code)) {
          e.preventDefault();
        }

        if (!this.keys.has(code)) {
          this.justPressed.add(code);
          this._handleGlobalKey(code);
        }
        this.keys.add(code);
      });

      window.addEventListener('keyup', (e) => {
        this.keys.delete(e.code);
      });

      window.addEventListener('blur', () => {
        this.keys.clear();
        this.virtualHeld.clear();
      });

      this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
      this.canvas.addEventListener('mousedown', (e) => {
        if (this.state !== 'PLAYING') return;
        if (e.button === 0) this.justPressed.add('MouseLeft');
        else if (e.button === 2) this.justPressed.add('MouseRight');
      });
    }

    _handleGlobalKey(code) {
      if (code === 'Escape') {
        if (this.state === 'PLAYING' || this.state === 'PAUSED') {
          this.togglePause();
        } else if (this.state === 'FORGE') {
          this.ui.hideAllOverlays();
          this.resumeFromModal();
        }
      } else if (code === 'Tab') {
        if (this.state === 'PLAYING') {
          this.openInGameForge();
        } else if (this.state === 'FORGE') {
          this.ui.hideAllOverlays();
          this.resumeFromModal();
        }
      } else if (code === 'KeyM') {
        this.saveData.settings.muted = !this.saveData.settings.muted;
        Umbra.Storage.save(this.saveData);
        this.applySettings();
      }
    }

    setVirtualInput(action, isDown) {
      if (isDown) {
        if (!this.virtualHeld.has(action)) this.virtualJustPressed.add(action);
        this.virtualHeld.add(action);
      } else {
        this.virtualHeld.delete(action);
      }
    }

    _consumeInputSnapshot() {
      const has = (c) => this.keys.has(c);
      const just = (c) => this.justPressed.has(c);
      const vHas = (a) => this.virtualHeld.has(a);
      const vJust = (a) => this.virtualJustPressed.has(a);

      let moveX = 0;
      if (has('KeyA') || has('ArrowLeft') || vHas('left')) moveX -= 1;
      if (has('KeyD') || has('ArrowRight') || vHas('right')) moveX += 1;

      const snap = {
        moveX,
        upHeld: has('KeyW') || has('ArrowUp'),
        downHeld: has('KeyS') || has('ArrowDown') || vHas('down'),
        jumpPressed: just('Space') || just('KeyW') || just('ArrowUp') || vJust('jump'),
        jumpHeld: has('Space') || has('KeyW') || has('ArrowUp') || vHas('jump'),
        lightPressed: just('KeyJ') || just('KeyZ') || just('MouseLeft') || vJust('light'),
        heavyPressed: just('KeyK') || just('KeyX') || just('MouseRight') || vJust('heavy'),
        dashPressed: just('ShiftLeft') || just('ShiftRight') || just('KeyL') || just('KeyC') || vJust('dash'),
        guardHeld: has('KeyF') || has('KeyB') || vHas('guard'),
        surgePressed: just('KeyE') || just('KeyU') || vJust('surge'),
        healPressed: just('KeyQ') || just('KeyH') || vJust('heal')
      };

      this.justPressed.clear();
      this.virtualJustPressed.clear();
      return snap;
    }

    startLevel(levelIdx) {
      this.currentLevelIndex = Math.max(0, Math.min(Umbra.Levels.TOTAL_LEVELS - 1, levelIdx));
      this.level = Umbra.Levels.getLevelData(this.currentLevelIndex);
      this.level.arenaLock = null;

      this.saveData = Umbra.Storage.load();
      this.player = new Umbra.Entities.Player(this.level.spawn.x, this.level.spawn.y, this.saveData);

      this.enemies = (this.level.enemies || []).map(
        (ed) => new Umbra.Entities.Enemy(ed.type, ed.x, ed.y, this.currentLevelIndex)
      );
      this.boss = this.level.boss ? new Umbra.Entities.Boss(this.level.boss, this.currentLevelIndex) : null;

      this.destructibles = (this.level.destructibles || []).map((d, idx) => ({ ...d, id: `des_${idx}`, broken: false }));
      this.chests = (this.level.chests || []).map((c, idx) => ({ ...c, id: `chest_${idx}`, opened: false }));
      this.shrines = (this.level.shrines || []).map((s) => ({ ...s, activated: false }));
      this.switches = (this.level.switches || []).map((sw, idx) => ({ ...sw, id: `sw_${idx}`, activated: false }));

      this.projectiles = [];
      this.pickups = [];
      Umbra.Particles.clear();

      this.levelTime = 0;
      this.levelTimer = 0;
      this.score = 0;
      this.shardsEarnedThisRun = 0;
      this.levelKills = 0;
      this.levelParries = 0;
      this.hasCheckpoint = false;
      this.damageTakenThisRun = 0;
      this.comboCount = 0;
      this.comboTimer = 0;
      this.hitstopTimer = 0;
      this.victoryDelayTimer = 0;
      this.deathDelayTimer = 0;

      this.renderer.camera.reset(
        Math.max(0, this.player.x - cfg.VIRTUAL_WIDTH * 0.4),
        Math.max(0, this.player.y - cfg.VIRTUAL_HEIGHT * 0.6)
      );

      this.state = 'PLAYING';
      this.ui.hideAllOverlays();
      this.ui.setHudVisible(true);
      this.ui.updateTouchVisibility();
      this.ui.showBanner(`${this.level.biome.name}`, 2.8);
      Umbra.Audio.setMusicState('explore', this.currentLevelIndex);
    }

    respawnAtCheckpoint() {
      if (!this.player) return;
      this.player.respawnAtCheckpoint();
      // Reset boss engagement if player died inside boss fight
      if (this.boss && !this.boss.dead && this.player.checkpointX < this.level.bossTriggerX) {
        this.boss.engaged = false;
        this.boss.hp = this.boss.maxHp;
        this.boss.displayHp = this.boss.maxHp;
        this.boss.phase2 = false;
        this.boss.x = this.level.boss.x;
        this.boss.y = this.level.boss.y;
        this.level.arenaLock = null;
        Umbra.Audio.setMusicState('explore', this.currentLevelIndex);
      }
      this.projectiles = [];
      this.deathDelayTimer = 0;
      this.state = 'PLAYING';
      this.ui.hideAllOverlays();
      this.ui.setHudVisible(true);
      this.ui.showBanner('RISEN AT SANCTUM SHRINE', 2.0);
    }

    togglePause() {
      if (this.state === 'PLAYING') {
        this.state = 'PAUSED';
        this.ui.showOverlay('pause');
      } else if (this.state === 'PAUSED') {
        this.state = 'PLAYING';
        this.ui.hideAllOverlays();
      }
    }

    openInGameForge() {
      if (this.state !== 'PLAYING') return;
      this.state = 'FORGE';
      this.ui.openForge('playing');
    }

    resumeFromModal() {
      if (this.player && !this.player.dead) {
        this.state = 'PLAYING';
        this.ui.setHudVisible(true);
      }
    }

    returnToMainMenu() {
      this.state = 'MENU';
      this.ui.setHudVisible(false);
      this.ui.showOverlay('menu');
      Umbra.Particles.clear();
      Umbra.Audio.setMusicState('menu', this.currentLevelIndex);
    }

    addShake(amt) {
      this.renderer.camera.shake = Math.min(18, Math.max(this.renderer.camera.shake, amt));
    }

    addHitstop(dur) {
      this.hitstopTimer = Math.max(this.hitstopTimer, dur);
    }

    spawnProjectile(p) {
      this.projectiles.push({
        ...p,
        life: p.life || 3.2,
        reflected: false,
        hitIds: new Set()
      });
    }

    applyPlayerAttackBox(box, move, hitIds) {
      // Check Enemies
      for (let i = 0; i < this.enemies.length; i++) {
        const e = this.enemies[i];
        if (e.dead || hitIds.has(e.id)) continue;
        if (Umbra.Physics.rectOverlap(box, Umbra.Physics.entityBox(e))) {
          hitIds.add(e.id);
          Umbra.Combat.resolvePlayerHitOnEnemy(this.player, e, move, this, false);
        }
      }

      // Check Boss
      if (this.boss && !this.boss.dead && this.boss.engaged && !hitIds.has('boss')) {
        if (Umbra.Physics.rectOverlap(box, Umbra.Physics.entityBox(this.boss))) {
          hitIds.add('boss');
          Umbra.Combat.resolvePlayerHitOnEnemy(this.player, this.boss, move, this, false);
        }
      }

      // Check Destructibles
      for (let i = 0; i < this.destructibles.length; i++) {
        const d = this.destructibles[i];
        if (d.broken || hitIds.has(d.id)) continue;
        const dBox = { x: d.x - 16, y: d.y - 40, w: 32, h: 40 };
        if (Umbra.Physics.rectOverlap(box, dBox)) {
          hitIds.add(d.id);
          this._breakDestructible(d);
        }
      }

      // Check Chests
      for (let i = 0; i < this.chests.length; i++) {
        const c = this.chests[i];
        if (c.opened || hitIds.has(c.id)) continue;
        const cBox = { x: c.x - 22, y: c.y - 36, w: 44, h: 36 };
        if (Umbra.Physics.rectOverlap(box, cBox)) {
          hitIds.add(c.id);
          this._openChest(c);
        }
      }

      // Check Switches
      for (let i = 0; i < this.switches.length; i++) {
        const sw = this.switches[i];
        if (sw.activated || hitIds.has(sw.id)) continue;
        const swBox = { x: sw.x - 18, y: sw.y - 54, w: 36, h: 54 };
        if (Umbra.Physics.rectOverlap(box, swBox)) {
          hitIds.add(sw.id);
          this._activateSwitch(sw);
        }
      }
    }

    triggerPlayerSurgeWave(x, y, facing, surgeDamage) {
      const surgeMove = { surgeDamage, damageMult: 2.0, poiseDamage: 90, knockbackX: 440, knockbackY: -240, guardBreak: true };
      const aoeBox = { x: x - 140, y: y - 90, w: 280, h: 170 };
      for (let i = 0; i < this.enemies.length; i++) {
        const e = this.enemies[i];
        if (!e.dead && Umbra.Physics.rectOverlap(aoeBox, Umbra.Physics.entityBox(e))) {
          Umbra.Combat.resolvePlayerHitOnEnemy(this.player, e, surgeMove, this, true);
          if (this.player.equippedRelic === 'frostmoon') e.chillTimer = 3.5;
        }
      }
      if (this.boss && !this.boss.dead && this.boss.engaged) {
        if (Umbra.Physics.rectOverlap(aoeBox, Umbra.Physics.entityBox(this.boss))) {
          Umbra.Combat.resolvePlayerHitOnEnemy(this.player, this.boss, surgeMove, this, true);
          if (this.player.equippedRelic === 'frostmoon') this.boss.chillTimer = 3.0;
        }
      }
      // Also fire piercing Eclipse Blade Wave across arena
      this.spawnProjectile({
        x: x + facing * 24,
        y,
        vx: facing * 760,
        vy: 0,
        radius: 26,
        damage: Math.round(surgeDamage * 0.85),
        fromPlayer: true,
        pierce: true,
        color: '#e879f9',
        kind: 'crescent',
        life: 1.4
      });
    }

    chillNearbyEnemies(x, y, range) {
      for (let i = 0; i < this.enemies.length; i++) {
        const e = this.enemies[i];
        if (!e.dead && Math.hypot(e.x - x, e.y - y) <= range) {
          e.chillTimer = 3.5;
        }
      }
      if (this.boss && !this.boss.dead && Math.hypot(this.boss.x - x, this.boss.y - y) <= range) {
        this.boss.chillTimer = 2.6;
      }
    }

    registerHitCombo(enemy, dmg, isCrit) {
      this.comboCount++;
      this.comboTimer = 2.6;
      this.score += Math.round(dmg * (1 + this.comboCount * 0.1) * (isCrit ? 1.4 : 1));
    }

    onParrySuccess() {
      this.levelParries++;
      this.saveData.totalParries = (this.saveData.totalParries || 0) + 1;
      this.score += 150;
      this.comboCount++;
      this.comboTimer = 3.0;
    }

    onEnemyKilled(enemy) {
      this.levelKills++;
      this.saveData.totalKills = (this.saveData.totalKills || 0) + 1;
      const spec = enemy.spec;
      this.score += spec.score || 120;
      this._grantXp(spec.xp || 24);
      this._spawnRewards(enemy.x, enemy.y - 24, spec.shards || 12, 2);
      Umbra.Particles.emitSparks(enemy.x, enemy.y - 34, 20, { color: spec.trim, speedMax: 340 });
    }

    onBossDefeated(boss) {
      this.levelKills++;
      this.score += boss.spec.score || 1500;
      this._grantXp(boss.spec.xp || 200);
      this._spawnRewards(boss.x, boss.y - 36, boss.spec.shards || 100, 6);
      Umbra.Audio.playSfx('bossDefeat');
      Umbra.Audio.setMusicState('victory', this.currentLevelIndex);
      Umbra.Particles.emitRing(boss.x, boss.y - 44, 240, '#fde047', 8, 0.7, 0.25);
      Umbra.Particles.emitSparks(boss.x, boss.y - 44, 48, { color: '#fbbf24', coreColor: '#ffffff', speedMax: 520 });
      Umbra.Particles.flash('#fde047', 0.35, 2.2);
      this.addShake(14);
      this.addHitstop(0.14);
      this.projectiles = [];
      this.victoryDelayTimer = 1.45;
      this.ui.showBanner(`${boss.name} VANQUISHED!`, 2.6);
    }

    _grantXp(amount) {
      this.saveData.xp = (this.saveData.xp || 0) + amount;
      let lv = this.saveData.playerLevel || 1;
      while (lv < cfg.XP_TABLE.length && this.saveData.xp >= cfg.XP_TABLE[lv]) {
        lv++;
        this.saveData.playerLevel = lv;
        if (this.player) {
          this.player.refreshStatsFromSave(this.saveData);
          this.player.heal(this.player.maxHp);
        }
        Umbra.Audio.playSfx('levelUp');
        Umbra.Particles.emitRing(this.player.x, this.player.y - 38, 120, '#fde047', 5, 0.5);
        Umbra.Particles.emitText(this.player.x, this.player.y - 102, `LEVEL UP! LV.${lv}`, '#fde047', 22, -65, 1.3);
        this.ui.showBanner(`LEVEL UP — DUELIST LEVEL ${lv}!`, 2.4);
      }
      Umbra.Storage.save(this.saveData);
    }

    _spawnRewards(x, y, totalShards, orbCount) {
      const perShard = Math.max(1, Math.round(totalShards / Math.max(1, orbCount)));
      for (let i = 0; i < orbCount; i++) {
        this.pickups.push({
          type: 'shard',
          x,
          y,
          vx: (Math.random() - 0.5) * 240,
          vy: -180 - Math.random() * 140,
          value: perShard,
          life: 25
        });
      }
      if (Math.random() < 0.3) {
        this.pickups.push({
          type: 'health',
          x,
          y,
          vx: (Math.random() - 0.5) * 160,
          vy: -200,
          value: 18,
          life: 25
        });
      }
    }

    _breakDestructible(d) {
      d.broken = true;
      Umbra.Audio.playSfx('urnBreak');
      Umbra.Particles.emitSparks(d.x, d.y - 18, 14, {
        color: d.kind === 'crystal' ? '#38bdf8' : '#94a3b8',
        speedMax: 260
      });
      this._spawnRewards(d.x, d.y - 14, d.kind === 'crystal' ? 16 : 8, 2);
      this.score += 35;
    }

    _openChest(c) {
      c.opened = true;
      Umbra.Audio.playSfx('chestOpen');
      Umbra.Particles.emitRing(c.x, c.y - 20, 85, '#fde047', 4, 0.4);
      Umbra.Particles.emitSparks(c.x, c.y - 20, 26, { color: '#fbbf24', speedMax: 350 });
      this._spawnRewards(c.x, c.y - 24, c.shards || 60, 5);
      this.score += 250;

      if (c.relic && !this.saveData.ownedRelics.includes(c.relic)) {
        this.saveData.ownedRelics.push(c.relic);
        this.saveData.equippedRelic = c.relic;
        Umbra.Storage.save(this.saveData);
        this.player.refreshStatsFromSave(this.saveData);
        this.ui.showBanner(`RELIC EQUIPPED: ${cfg.RELICS[c.relic].name}!`, 3.2);
      } else {
        this.ui.showBanner(`${c.label || 'TREASURE'} FOUND!`, 2.2);
      }
    }

    _activateSwitch(sw) {
      sw.activated = true;
      Umbra.Audio.playSfx('gateOpen');
      Umbra.Particles.emitRing(sw.x, sw.y - 28, 95, sw.color, 4, 0.35);
      if (this.level.gates) {
        for (let i = 0; i < this.level.gates.length; i++) {
          const g = this.level.gates[i];
          if (g.id === sw.targetGateId) {
            g.open = true;
            Umbra.Particles.emitSparks(g.x + g.w * 0.5, g.y + g.h * 0.5, 24, { color: g.color, speedMax: 340 });
          }
        }
      }
      this.ui.showBanner('RUNE GATE UNLOCKED!', 2.2);
    }

    _loop(now) {
      const rawDt = (now - this.lastFrameTime) / 1000;
      this.lastFrameTime = now;
      const clampedDt = Math.min(cfg.MAX_FRAME_DT, Math.max(0, rawDt));

      if (this.state === 'MENU') {
        this.renderer.renderMenuBackdrop(clampedDt, Math.min(4, (this.saveData.unlockedLevels || 1) - 1));
      } else if (this.state === 'PLAYING') {
        this.accumulator += clampedDt;
        while (this.accumulator >= cfg.FIXED_DT) {
          this._stepSimulation(cfg.FIXED_DT);
          this.accumulator -= cfg.FIXED_DT;
        }
        this.renderer.renderGame(clampedDt, this);
        this.ui.updateHud(clampedDt, this);
      } else {
        // Paused / Forge / Victory / GameOver still renders underlying world cleanly
        if (this.level && this.player) {
          this.renderer.renderGame(0, this);
        }
      }

      requestAnimationFrame(this._loop);
    }

    _stepSimulation(dt) {
      if (this.hitstopTimer > 0) {
        this.hitstopTimer -= dt;
        Umbra.Particles.update(dt * 0.35);
        return;
      }

      this.levelTime += dt;
      if (!this.victoryDelayTimer && !this.player.dead) {
        this.levelTimer += dt;
      }

      if (this.comboTimer > 0) {
        this.comboTimer -= dt;
        if (this.comboTimer <= 0) this.comboCount = 0;
      }

      // Dynamic Moving & Crumbling Platforms
      this._updatePlatforms(dt);

      // Ambient biome particles
      const cam = this.renderer.camera;
      Umbra.Particles.updateAmbient(dt, cam.x, cam.y, this.renderer.viewWidth, this.renderer.viewHeight, this.level.biome);
      Umbra.Particles.update(dt);

      // Update Player
      const input = this._consumeInputSnapshot();
      const prevHp = this.player.hp;
      this.player.update(dt, input, this.level, this);
      if (this.player.hp < prevHp) {
        this.damageTakenThisRun += (prevHp - this.player.hp);
      }

      // Shrine proximity activation
      for (let i = 0; i < this.shrines.length; i++) {
        const s = this.shrines[i];
        if (Math.abs(this.player.x - s.x) < 42 && Math.abs(this.player.y - s.y) < 55) {
          if (!s.activated) {
            s.activated = true;
            this.hasCheckpoint = true;
            this.player.checkpointX = s.x;
            this.player.checkpointY = s.y;
            this.player.hp = this.player.maxHp;
            this.player.flasks = this.player.maxFlasks;
            Umbra.Audio.playSfx('shrineActivate');
            Umbra.Particles.emitRing(s.x, s.y - 40, 110, '#4ade80', 5, 0.45);
            this.ui.showBanner('SANCTUM SHRINE ACTIVATED — Vitality Restored', 2.4);
          }
        }
      }

      // Chest proximity auto-open when walking right onto chest
      for (let i = 0; i < this.chests.length; i++) {
        const c = this.chests[i];
        if (!c.opened && Math.abs(this.player.x - c.x) < 34 && Math.abs(this.player.y - c.y) < 42) {
          this._openChest(c);
        }
      }

      // Hazards
      this._updateHazards(dt);

      // Enemies
      for (let i = this.enemies.length - 1; i >= 0; i--) {
        const e = this.enemies[i];
        e.update(dt, this.player, this.level, this);
        if (e.dead && e.deathTimer <= 0) {
          this.enemies.splice(i, 1);
        }
      }

      // Boss trigger & update
      if (this.boss && !this.boss.dead) {
        if (!this.boss.engaged && this.player.x >= this.level.bossTriggerX) {
          this.boss.engaged = true;
          this.level.arenaLock = this.level.bossArena;
          Umbra.Audio.setMusicState('boss', this.currentLevelIndex);
          this.ui.showBanner(`⚔ ${this.boss.name}`, 2.6);
        }
        this.boss.update(dt, this.player, this.level, this);
      } else if (this.boss && this.boss.dead) {
        this.boss.update(dt, this.player, this.level, this);
      }

      // Projectiles
      this._updateProjectiles(dt);

      // Pickups
      this._updatePickups(dt);

      // Camera Update
      cam.update(dt, this.player.x, this.player.y, this.player.facing, this.level, this.renderer.viewWidth, this.renderer.viewHeight);

      // Victory / Game Over Delays
      if (this.victoryDelayTimer > 0) {
        this.victoryDelayTimer -= dt;
        if (this.victoryDelayTimer <= 0) {
          this._finishLevelVictory();
        }
      }

      if (this.player.dead) {
        this.deathDelayTimer += dt;
        if (this.deathDelayTimer >= 1.1) {
          this.state = 'GAMEOVER';
          this.saveData.highScore = Math.max(this.saveData.highScore || 0, this.score);
          Umbra.Storage.save(this.saveData);
          this.ui.showGameOver(this);
        }
      }
    }

    _updatePlatforms(dt) {
      const plats = this.level.platforms;
      for (let i = 0; i < plats.length; i++) {
        const p = plats[i];
        p.dx = 0;
        p.dy = 0;
        if (p.moveX) {
          const prevX = p.x;
          p.x = p.baseX + (Math.sin(this.levelTime * p.speed) * 0.5 + 0.5) * p.moveX;
          p.dx = p.x - prevX;
        }
        if (p.moveY) {
          const prevY = p.y;
          p.y = p.baseY + Math.sin(this.levelTime * p.speed) * (p.moveY * 0.5);
          p.dy = p.y - prevY;
        }
        if (p.crumble) {
          if (p.broken) {
            p.respawnTimer -= dt;
            if (p.respawnTimer <= 0) {
              p.broken = false;
              p.crumbleTimer = 0;
            }
          } else if (this.player.standingPlatform === p) {
            p.crumbleTimer = (p.crumbleTimer || 0) + dt;
            if (p.crumbleTimer >= 0.65) {
              p.broken = true;
              p.respawnTimer = 2.8;
              Umbra.Particles.emitSparks(p.x + p.w * 0.5, p.y + 10, 12, { color: '#94a3b8', speedMax: 180 });
            }
          } else if (p.crumbleTimer > 0) {
            p.crumbleTimer = Math.max(0, p.crumbleTimer - dt * 0.5);
          }
        }
      }
    }

    _updateHazards(dt) {
      const hazards = this.level.hazards;
      if (!hazards) return;
      const pBox = Umbra.Physics.entityBox(this.player);

      for (let i = 0; i < hazards.length; i++) {
        const h = hazards[i];
        if (h.type === 'flameVent') {
          const cycle = this.levelTime % h.period;
          h.active = cycle < h.activeDur;
          h.warning = !h.active && cycle > h.period - 0.55;
          if (h.active) {
            const flameBox = { x: h.x + 6, y: h.y - 76, w: h.w - 12, h: 86 };
            if (Umbra.Physics.rectOverlap(pBox, flameBox) && this.player.invulnTimer <= 0 && this.player.state !== 'dash') {
              this.player.takeDamage(h.damage, -this.player.facing * 200, -280);
              Umbra.Audio.playSfx('hurt');
              this.addShake(6);
            }
          }
        } else {
          // Thorns / Spikes
          if (Umbra.Physics.rectOverlap(pBox, h) && this.player.invulnTimer <= 0 && this.player.state !== 'dash') {
            this.player.takeDamage(h.damage, -this.player.facing * 180, -320);
            Umbra.Audio.playSfx('hurt');
            Umbra.Particles.emitSparks(this.player.x, this.player.y - 12, 10, { color: '#fb7185' });
            this.addShake(6);
          }
        }
      }
    }

    _updateProjectiles(dt) {
      const pBox = Umbra.Physics.entityBox(this.player);

      for (let i = this.projectiles.length - 1; i >= 0; i--) {
        const pr = this.projectiles[i];
        pr.life -= dt;
        pr.x += pr.vx * dt;
        pr.y += pr.vy * dt;

        if (pr.life <= 0 || pr.x < 0 || pr.x > this.level.width) {
          this.projectiles.splice(i, 1);
          continue;
        }

        const prBox = { x: pr.x - pr.radius, y: pr.y - pr.radius, w: pr.radius * 2, h: pr.radius * 2 };

        if (!pr.fromPlayer) {
          // Check player hit / parry deflection!
          if (Umbra.Physics.rectOverlap(prBox, pBox)) {
            if (this.player.state === 'dash' || this.player.invulnTimer > 0) {
              continue;
            }
            const atkDir = pr.vx >= 0 ? 1 : -1;
            const frontalGuard = this.player.state === 'guard' && this.player.facing === -atkDir;

            if (frontalGuard && this.player.parryTimer > 0) {
              // REFLECT PROJECTILE LIKE SWORDIGO!
              pr.fromPlayer = true;
              pr.reflected = true;
              pr.vx = -pr.vx * 1.95;
              pr.vy = -pr.vy * 1.4;
              pr.damage = Math.round(pr.damage * 1.85);
              pr.life = 2.0;
              this.player.parrySuccessTimer = 0.25;
              this.player.gainShadow(24);
              this.onParrySuccess();
              Umbra.Audio.playSfx('parry');
              Umbra.Particles.emitSparks(pr.x, pr.y, 18, { color: '#fde047', speedMax: 380 });
              Umbra.Particles.emitText(this.player.x, this.player.y - 88, 'DEFLECTED!', '#fde047', 19, -80, 0.85);
              this.addHitstop(0.05);
              continue;
            } else if (frontalGuard) {
              const chip = Math.max(2, Math.round(pr.damage * 0.25));
              this.player.takeChipDamage(chip, atkDir * 140);
              Umbra.Audio.playSfx('guardBlock');
              Umbra.Particles.emitSparks(pr.x, pr.y, 8, { color: '#93c5fd' });
              this.projectiles.splice(i, 1);
              continue;
            } else {
              this.player.takeDamage(pr.damage, atkDir * 220, -170);
              Umbra.Audio.playSfx('hurt');
              Umbra.Particles.emitSparks(pr.x, pr.y, 14, { color: '#fb7185' });
              this.addShake(6);
              this.projectiles.splice(i, 1);
              continue;
            }
          }
        } else {
          // Player or reflected projectile vs enemies/boss/switches
          let consumed = false;
          for (let j = 0; j < this.enemies.length; j++) {
            const e = this.enemies[j];
            if (e.dead || pr.hitIds.has(e.id)) continue;
            if (Umbra.Physics.rectOverlap(prBox, Umbra.Physics.entityBox(e))) {
              pr.hitIds.add(e.id);
              const dir = pr.vx >= 0 ? 1 : -1;
              e.takeHit(pr.damage, 30, dir * 210, -80, this);
              Umbra.Audio.playSfx('hitLight');
              Umbra.Particles.emitSparks(pr.x, pr.y, 12, { color: pr.reflected ? '#fde047' : pr.color });
              Umbra.Particles.emitText(e.x, e.y - e.h - 10, `${pr.damage}`, pr.reflected ? '#fde047' : '#e879f9', 18, -70, 0.7);
              if (!pr.pierce) {
                consumed = true;
                break;
              }
            }
          }
          if (!consumed && this.boss && !this.boss.dead && this.boss.engaged && !pr.hitIds.has('boss')) {
            if (Umbra.Physics.rectOverlap(prBox, Umbra.Physics.entityBox(this.boss))) {
              pr.hitIds.add('boss');
              const dir = pr.vx >= 0 ? 1 : -1;
              this.boss.takeHit(pr.damage, 35, dir * 160, -60, this);
              Umbra.Audio.playSfx('hitHeavy');
              Umbra.Particles.emitSparks(pr.x, pr.y, 14, { color: '#fde047' });
              Umbra.Particles.emitText(this.boss.x, this.boss.y - this.boss.h - 10, `${pr.damage}`, '#fde047', 19, -70, 0.75);
              if (!pr.pierce) consumed = true;
            }
          }
          for (let s = 0; s < this.switches.length; s++) {
            const sw = this.switches[s];
            if (!sw.activated && Umbra.Physics.rectOverlap(prBox, { x: sw.x - 16, y: sw.y - 50, w: 32, h: 50 })) {
              this._activateSwitch(sw);
            }
          }
          if (consumed) {
            this.projectiles.splice(i, 1);
            continue;
          }
        }
      }
    }

    _updatePickups(dt) {
      for (let i = this.pickups.length - 1; i >= 0; i--) {
        const pk = this.pickups[i];
        pk.life -= dt;
        if (pk.life <= 0) {
          this.pickups.splice(i, 1);
          continue;
        }
        pk.vy = Math.min(600, pk.vy + 900 * dt);
        pk.x += pk.vx * dt;
        pk.y += pk.vy * dt;
        pk.vx *= 0.94;

        // Ground bounce
        for (let j = 0; j < this.level.platforms.length; j++) {
          const pl = this.level.platforms[j];
          if (pl.broken) continue;
          if (pk.x >= pl.x && pk.x <= pl.x + pl.w && pk.y >= pl.y && pk.y <= pl.y + 24 && pk.vy > 0) {
            pk.y = pl.y;
            pk.vy = -pk.vy * 0.42;
            if (Math.abs(pk.vy) < 40) pk.vy = 0;
          }
        }

        // Magnet pull toward Kael
        const dx = this.player.x - pk.x;
        const dy = (this.player.y - 34) - pk.y;
        const dist = Math.hypot(dx, dy);
        if (dist < 135) {
          pk.x += (dx / Math.max(1, dist)) * 390 * dt;
          pk.y += (dy / Math.max(1, dist)) * 390 * dt;
        }
        if (dist < 28) {
          if (pk.type === 'shard') {
            this.saveData.shards = (this.saveData.shards || 0) + pk.value;
            this.shardsEarnedThisRun += pk.value;
            this.score += pk.value * 4;
            Umbra.Audio.playSfx('pickupShard');
          } else if (pk.type === 'health') {
            this.player.heal(pk.value);
            Umbra.Audio.playSfx('heal');
          }
          this.pickups.splice(i, 1);
        }
      }
    }

    _finishLevelVictory() {
      const par = this.level.biome.parTime || 160;
      const timeBonus = Math.max(0, Math.round((par - this.levelTimer) * 8));
      const parryBonus = this.levelParries * 100;
      this.score += timeBonus + parryBonus + 500;

      // 1-3 Star Calculation
      let stars = 1;
      if (this.levelTimer <= par * 1.25 || this.levelParries >= 2) stars = 2;
      if (this.levelTimer <= par && this.damageTakenThisRun <= 140) stars = 3;

      const clearRewardShards = 40 + this.currentLevelIndex * 20;
      this.saveData.shards = (this.saveData.shards || 0) + clearRewardShards;
      this.shardsEarnedThisRun += clearRewardShards;

      this.saveData.highScore = Math.max(this.saveData.highScore || 0, this.score);
      this.saveData.unlockedLevels = Math.max(
        this.saveData.unlockedLevels || 1,
        Math.min(Umbra.Levels.TOTAL_LEVELS, this.currentLevelIndex + 2)
      );

      const prevRec = this.saveData.levelRecords[this.currentLevelIndex];
      this.saveData.levelRecords[this.currentLevelIndex] = {
        bestScore: Math.max(prevRec ? prevRec.bestScore : 0, this.score),
        bestTime: prevRec ? Math.min(prevRec.bestTime, this.levelTimer) : this.levelTimer,
        stars: Math.max(prevRec ? prevRec.stars : 0, stars)
      };

      Umbra.Storage.save(this.saveData);
      this.state = 'VICTORY';
      const isCampaignComplete = this.currentLevelIndex === Umbra.Levels.TOTAL_LEVELS - 1;
      this.ui.showVictory(this, stars, this.shardsEarnedThisRun, isCampaignComplete);
    }
  }

  window.addEventListener('DOMContentLoaded', () => {
    new UmbraGame();
  });
})(window.Umbra = window.Umbra || {});
