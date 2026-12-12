(function (Umbra) {
  'use strict';

  const cfg = Umbra.CONFIG;

  class UIController {
    constructor(game) {
      this.game = game;
      this.returnScreen = 'menu'; // 'menu' | 'pause' | 'victory' | 'gameover'
      this.bannerTimer = 0;
      this.resetArmed = false;

      this.el = {
        hud: document.getElementById('hud'),
        hpText: document.getElementById('hud-hp-text'),
        hpTrail: document.getElementById('hud-hp-trail'),
        hpFill: document.getElementById('hud-hp-fill'),
        shadowHint: document.getElementById('hud-shadow-hint'),
        shadowFill: document.getElementById('hud-shadow-fill'),
        level: document.getElementById('hud-level'),
        xpFill: document.getElementById('hud-xp-fill'),
        dashPill: document.getElementById('hud-dash-pill'),
        dashText: document.getElementById('hud-dash-text'),
        healBtn: document.getElementById('hud-heal-btn'),
        flasks: document.getElementById('hud-flasks'),
        realmName: document.getElementById('hud-realm-name'),
        timer: document.getElementById('hud-timer'),
        bossHud: document.getElementById('boss-hud'),
        bossName: document.getElementById('boss-name'),
        bossSub: document.getElementById('boss-subtitle'),
        bossTrail: document.getElementById('boss-hp-trail'),
        bossFill: document.getElementById('boss-hp-fill'),
        score: document.getElementById('hud-score'),
        combo: document.getElementById('hud-combo'),
        shards: document.getElementById('hud-shards'),
        banner: document.getElementById('hud-banner'),
        touchControls: document.getElementById('touch-controls'),

        screens: {
          menu: document.getElementById('screen-menu'),
          levels: document.getElementById('screen-levels'),
          forge: document.getElementById('screen-forge'),
          codex: document.getElementById('screen-codex'),
          settings: document.getElementById('screen-settings'),
          pause: document.getElementById('screen-pause'),
          gameover: document.getElementById('screen-gameover'),
          victory: document.getElementById('screen-victory')
        },

        menuHighscore: document.getElementById('menu-highscore'),
        menuLevel: document.getElementById('menu-level'),
        menuShards: document.getElementById('menu-shards'),
        levelsGrid: document.getElementById('levels-grid'),
        forgeShards: document.getElementById('forge-shards'),
        forgeUpgradesList: document.getElementById('forge-upgrades-list'),
        forgeRelicsList: document.getElementById('forge-relics-list'),

        setMusicVol: document.getElementById('set-music-vol'),
        setSfxVol: document.getElementById('set-sfx-vol'),
        setMuted: document.getElementById('set-muted'),
        setShake: document.getElementById('set-shake'),
        setParticles: document.getElementById('set-particles'),
        setTouch: document.getElementById('set-touch'),
        btnResetSave: document.getElementById('btn-reset-save'),
        resetConfirmMsg: document.getElementById('reset-confirm-msg'),

        btnHudMute: document.getElementById('btn-hud-mute'),

        goScore: document.getElementById('go-score'),
        goKills: document.getElementById('go-kills'),
        goParries: document.getElementById('go-parries'),
        btnRetryCheckpoint: document.getElementById('btn-retry-checkpoint'),

        vicKicker: document.getElementById('vic-kicker'),
        vicTitle: document.getElementById('vic-title'),
        vicStars: document.getElementById('vic-stars'),
        vicSub: document.getElementById('vic-sub'),
        vicScore: document.getElementById('vic-score'),
        vicTime: document.getElementById('vic-time'),
        vicParries: document.getElementById('vic-parries'),
        vicShards: document.getElementById('vic-shards'),
        btnVicNext: document.getElementById('btn-vic-next')
      };

      this._bindButtons();
      this._bindSettings();
      this._bindTouchControls();
      this.syncSettingsUI();
      this.refreshMenuSummary();
    }

    _clickSound(back = false) {
      Umbra.Audio.unlock();
      Umbra.Audio.playSfx(back ? 'uiBack' : 'uiClick');
    }

    _bindButtons() {
      // Hover chimes on all static and dynamic buttons
      document.addEventListener('mouseover', (e) => {
        if (e.target && e.target.closest && e.target.closest('button:not(:disabled)')) {
          if (!e.relatedTarget || !e.relatedTarget.closest || e.relatedTarget.closest('button') !== e.target.closest('button')) {
            Umbra.Audio.playSfx('uiHover');
          }
        }
      });

      document.getElementById('btn-play').addEventListener('click', () => {
        this._clickSound();
        const nextIdx = Math.min(Umbra.Levels.TOTAL_LEVELS - 1, (this.game.saveData.unlockedLevels || 1) - 1);
        this.game.startLevel(nextIdx);
      });

      document.getElementById('btn-levels').addEventListener('click', () => {
        this._clickSound();
        this.renderLevelsGrid();
        this.showOverlay('levels');
      });

      document.getElementById('btn-levels-back').addEventListener('click', () => {
        this._clickSound(true);
        this.showOverlay('menu');
      });

      document.getElementById('btn-forge-menu').addEventListener('click', () => {
        this._clickSound();
        this.openForge('menu');
      });

      document.getElementById('btn-controls-menu').addEventListener('click', () => {
        this._clickSound();
        this.showOverlay('codex');
      });

      document.getElementById('btn-codex-back').addEventListener('click', () => {
        this._clickSound(true);
        this.showOverlay('menu');
      });

      document.getElementById('btn-settings-menu').addEventListener('click', () => {
        this._clickSound();
        this.returnScreen = 'menu';
        this.syncSettingsUI();
        this.showOverlay('settings');
      });

      document.getElementById('btn-settings-back').addEventListener('click', () => {
        this._clickSound(true);
        this.resetArmed = false;
        this.el.resetConfirmMsg.classList.add('hidden');
        this.showOverlay(this.returnScreen);
      });

      document.getElementById('btn-forge-close').addEventListener('click', () => {
        this._clickSound(true);
        if (this.returnScreen === 'playing') {
          this.hideAllOverlays();
          this.game.resumeFromModal();
        } else {
          this.showOverlay(this.returnScreen);
        }
      });

      // HUD buttons
      document.getElementById('btn-hud-pause').addEventListener('click', () => {
        this._clickSound();
        this.game.togglePause();
      });

      document.getElementById('btn-hud-forge').addEventListener('click', () => {
        this._clickSound();
        this.game.openInGameForge();
      });

      this.el.btnHudMute.addEventListener('click', () => {
        Umbra.Audio.unlock();
        this.game.saveData.settings.muted = !this.game.saveData.settings.muted;
        Umbra.Storage.save(this.game.saveData);
        this.syncSettingsUI();
        Umbra.Audio.setSettings(this.game.saveData.settings);
        if (!this.game.saveData.settings.muted) Umbra.Audio.playSfx('uiClick');
      });

      this.el.healBtn.addEventListener('click', () => {
        if (this.game.state === 'PLAYING' && this.game.player) {
          this.game.player.useFlask();
        }
      });

      // Pause buttons
      document.getElementById('btn-resume').addEventListener('click', () => {
        this._clickSound();
        this.game.togglePause();
      });

      document.getElementById('btn-pause-forge').addEventListener('click', () => {
        this._clickSound();
        this.openForge('pause');
      });

      document.getElementById('btn-pause-settings').addEventListener('click', () => {
        this._clickSound();
        this.returnScreen = 'pause';
        this.syncSettingsUI();
        this.showOverlay('settings');
      });

      document.getElementById('btn-pause-restart').addEventListener('click', () => {
        this._clickSound();
        this.game.startLevel(this.game.currentLevelIndex);
      });

      document.getElementById('btn-pause-menu').addEventListener('click', () => {
        this._clickSound(true);
        this.game.returnToMainMenu();
      });

      // Game Over buttons
      this.el.btnRetryCheckpoint.addEventListener('click', () => {
        this._clickSound();
        this.game.respawnAtCheckpoint();
      });

      document.getElementById('btn-go-restart').addEventListener('click', () => {
        this._clickSound();
        this.game.startLevel(this.game.currentLevelIndex);
      });

      document.getElementById('btn-go-forge').addEventListener('click', () => {
        this._clickSound();
        this.openForge('gameover');
      });

      document.getElementById('btn-go-menu').addEventListener('click', () => {
        this._clickSound(true);
        this.game.returnToMainMenu();
      });

      // Victory buttons
      this.el.btnVicNext.addEventListener('click', () => {
        this._clickSound();
        const next = this.game.currentLevelIndex + 1;
        if (next < Umbra.Levels.TOTAL_LEVELS) {
          this.game.startLevel(next);
        } else {
          this.renderLevelsGrid();
          this.showOverlay('levels');
        }
      });

      document.getElementById('btn-vic-forge').addEventListener('click', () => {
        this._clickSound();
        this.openForge('victory');
      });

      document.getElementById('btn-vic-replay').addEventListener('click', () => {
        this._clickSound();
        this.game.startLevel(this.game.currentLevelIndex);
      });

      document.getElementById('btn-vic-menu').addEventListener('click', () => {
        this._clickSound(true);
        this.game.returnToMainMenu();
      });
    }

    _bindSettings() {
      const saveApply = () => {
        const s = this.game.saveData.settings;
        s.musicVolume = Number(this.el.setMusicVol.value) / 100;
        s.sfxVolume = Number(this.el.setSfxVol.value) / 100;
        s.muted = !!this.el.setMuted.checked;
        s.screenShake = !!this.el.setShake.checked;
        s.particles = this.el.setParticles.value;
        s.touchControls = this.el.setTouch.value;
        Umbra.Storage.save(this.game.saveData);
        this.game.applySettings();
      };

      this.el.setMusicVol.addEventListener('input', saveApply);
      this.el.setSfxVol.addEventListener('input', saveApply);
      this.el.setMuted.addEventListener('change', saveApply);
      this.el.setShake.addEventListener('change', saveApply);
      this.el.setParticles.addEventListener('change', saveApply);
      this.el.setTouch.addEventListener('change', saveApply);

      this.el.btnResetSave.addEventListener('click', () => {
        if (!this.resetArmed) {
          this.resetArmed = true;
          this.el.resetConfirmMsg.classList.remove('hidden');
          return;
        }
        this.resetArmed = false;
        this.el.resetConfirmMsg.classList.add('hidden');
        this.game.saveData = Umbra.Storage.resetProgress(true);
        Umbra.Audio.playSfx('uiUpgrade');
        this.refreshMenuSummary();
        this.renderLevelsGrid();
        this.showBanner('Campaign Progress Reset');
      });
    }

    _bindTouchControls() {
      const buttons = this.el.touchControls.querySelectorAll('.touch-btn');
      buttons.forEach((btn) => {
        const act = btn.dataset.action;
        const press = (e) => {
          e.preventDefault();
          Umbra.Audio.unlock();
          btn.classList.add('active');
          this.game.setVirtualInput(act, true);
        };
        const release = (e) => {
          e.preventDefault();
          btn.classList.remove('active');
          this.game.setVirtualInput(act, false);
        };
        btn.addEventListener('touchstart', press, { passive: false });
        btn.addEventListener('touchend', release, { passive: false });
        btn.addEventListener('touchcancel', release, { passive: false });
        btn.addEventListener('mousedown', press);
        btn.addEventListener('mouseup', release);
        btn.addEventListener('mouseleave', release);
      });
    }

    syncSettingsUI() {
      const s = this.game.saveData.settings;
      this.el.setMusicVol.value = Math.round((s.musicVolume ?? 0.55) * 100);
      this.el.setSfxVol.value = Math.round((s.sfxVolume ?? 0.78) * 100);
      this.el.setMuted.checked = !!s.muted;
      this.el.setShake.checked = s.screenShake !== false;
      this.el.setParticles.value = s.particles || 'high';
      this.el.setTouch.value = s.touchControls || 'auto';
      this.el.btnHudMute.textContent = s.muted ? 'Muted' : 'Sound';
      this.updateTouchVisibility();
    }

    updateTouchVisibility() {
      const mode = this.game.saveData.settings.touchControls || 'auto';
      const hasTouch = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;
      const show = mode === 'on' || (mode === 'auto' && hasTouch);
      this.el.touchControls.classList.toggle('hidden', !show);
    }

    showOverlay(name) {
      Object.keys(this.el.screens).forEach((k) => {
        this.el.screens[k].classList.toggle('hidden', k !== name);
      });
      if (name === 'menu') {
        this.refreshMenuSummary();
        this.el.hud.classList.add('hidden');
      }
    }

    hideAllOverlays() {
      Object.keys(this.el.screens).forEach((k) => {
        this.el.screens[k].classList.add('hidden');
      });
    }

    setHudVisible(visible) {
      this.el.hud.classList.toggle('hidden', !visible);
      this.el.hud.setAttribute('aria-hidden', visible ? 'false' : 'true');
    }

    refreshMenuSummary() {
      const d = this.game.saveData;
      this.el.menuHighscore.textContent = (d.highScore || 0).toLocaleString();
      this.el.menuLevel.textContent = String(d.playerLevel || 1);
      this.el.menuShards.textContent = String(d.shards || 0);
    }

    renderLevelsGrid() {
      const grid = this.el.levelsGrid;
      grid.innerHTML = '';
      const d = this.game.saveData;
      const unlocked = d.unlockedLevels || 1;

      Umbra.Levels.BIOMES.forEach((b, idx) => {
        const isUnlocked = idx + 1 <= unlocked;
        const rec = d.levelRecords[idx];
        const stars = rec ? rec.stars : 0;
        const starStr = '★'.repeat(stars) + '☆'.repeat(3 - stars);

        const card = document.createElement('div');
        card.className = `level-card ${isUnlocked ? 'unlocked' : 'locked'}`;
        card.innerHTML = `
          <div>
            <div class="level-num">REALM ${idx + 1}</div>
            <div class="level-name">${b.name}</div>
            <p class="outcome-sub" style="margin:4px 0 6px;font-size:0.77rem;">${b.subtitle}</p>
          </div>
          <div class="level-meta">
            <span class="level-stars">${starStr}</span>
            <span>${rec ? `Best: ${rec.bestScore.toLocaleString()}` : (isUnlocked ? 'Unexplored' : 'Locked')}</span>
          </div>
        `;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `btn ${isUnlocked ? 'btn-primary' : 'btn-ghost'} small`;
        btn.textContent = isUnlocked ? 'ENTER REALM' : 'LOCKED';
        btn.disabled = !isUnlocked;
        if (isUnlocked) {
          btn.addEventListener('click', () => {
            this._clickSound();
            this.game.startLevel(idx);
          });
        }
        card.appendChild(btn);
        grid.appendChild(card);
      });
    }

    openForge(returnTo) {
      this.returnScreen = returnTo;
      this.renderForge();
      this.showOverlay('forge');
    }

    renderForge() {
      const d = this.game.saveData;
      this.el.forgeShards.textContent = String(d.shards || 0);

      const upList = this.el.forgeUpgradesList;
      upList.innerHTML = '';

      const categories = [
        { key: 'blade', label: 'Weapon Mastery' },
        { key: 'armor', label: 'Armor & Guard' },
        { key: 'arcane', label: 'Shadow Arts' },
        { key: 'flask', label: 'Sanctum Flask' }
      ];

      categories.forEach((cat) => {
        const tiers = cfg.UPGRADES[cat.key];
        const curTier = d.upgrades[cat.key] || 1;
        const curObj = tiers[curTier - 1];
        const nextObj = tiers[curTier] || null;

        const row = document.createElement('div');
        row.className = 'forge-item';
        row.innerHTML = `
          <div class="forge-info">
            <h4>${curObj.name} <span style="color:#38bdf8;font-size:0.78rem;">(Tier ${curTier}/${tiers.length})</span></h4>
            <p>${nextObj ? `Next: ${nextObj.name} — ${nextObj.desc}` : 'MAX MASTERY REACHED — ' + curObj.desc}</p>
          </div>
        `;

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn btn-primary small';
        if (!nextObj) {
          btn.textContent = 'MAXED';
          btn.disabled = true;
        } else {
          const canAfford = (d.shards || 0) >= nextObj.cost;
          btn.textContent = `FORGE ◆${nextObj.cost}`;
          btn.disabled = !canAfford;
          btn.addEventListener('click', () => {
            if ((this.game.saveData.shards || 0) < nextObj.cost) return;
            this.game.saveData.shards -= nextObj.cost;
            this.game.saveData.upgrades[cat.key] = curTier + 1;
            Umbra.Storage.save(this.game.saveData);
            if (this.game.player) this.game.player.refreshStatsFromSave(this.game.saveData);
            Umbra.Audio.playSfx('uiUpgrade');
            this.renderForge();
            this.refreshMenuSummary();
          });
        }
        row.appendChild(btn);
        upList.appendChild(row);
      });

      const relList = this.el.forgeRelicsList;
      relList.innerHTML = '';
      Object.values(cfg.RELICS).forEach((rel) => {
        const owned = d.ownedRelics.includes(rel.id);
        const equipped = d.equippedRelic === rel.id;

        const row = document.createElement('div');
        row.className = `forge-item ${equipped ? 'equipped' : ''}`;
        row.innerHTML = `
          <div class="forge-info">
            <h4 style="color:${rel.color};">${rel.name}</h4>
            <p>${rel.desc}</p>
          </div>
        `;

        const btn = document.createElement('button');
        btn.type = 'button';
        if (equipped) {
          btn.className = 'btn btn-ghost small';
          btn.textContent = 'EQUIPPED';
          btn.addEventListener('click', () => {
            this.game.saveData.equippedRelic = null;
            Umbra.Storage.save(this.game.saveData);
            if (this.game.player) this.game.player.refreshStatsFromSave(this.game.saveData);
            this._clickSound(true);
            this.renderForge();
          });
        } else if (owned) {
          btn.className = 'btn btn-secondary small';
          btn.textContent = 'EQUIP';
          btn.addEventListener('click', () => {
            this.game.saveData.equippedRelic = rel.id;
            Umbra.Storage.save(this.game.saveData);
            if (this.game.player) this.game.player.refreshStatsFromSave(this.game.saveData);
            this._clickSound();
            this.renderForge();
          });
        } else {
          const canBuy = (d.shards || 0) >= rel.cost;
          btn.className = 'btn btn-primary small';
          btn.textContent = `CRAFT ◆${rel.cost}`;
          btn.disabled = !canBuy;
          btn.addEventListener('click', () => {
            if ((this.game.saveData.shards || 0) < rel.cost) return;
            this.game.saveData.shards -= rel.cost;
            this.game.saveData.ownedRelics.push(rel.id);
            this.game.saveData.equippedRelic = rel.id;
            Umbra.Storage.save(this.game.saveData);
            if (this.game.player) this.game.player.refreshStatsFromSave(this.game.saveData);
            Umbra.Audio.playSfx('uiUpgrade');
            this.renderForge();
          });
        }
        row.appendChild(btn);
        relList.appendChild(row);
      });
    }

    showBanner(text, duration = 2.6) {
      this.el.banner.textContent = text;
      this.el.banner.classList.remove('hidden');
      this.bannerTimer = duration;
    }

    updateHud(dt, game) {
      if (this.bannerTimer > 0) {
        this.bannerTimer -= dt;
        if (this.bannerTimer <= 0) this.el.banner.classList.add('hidden');
      }

      const p = game.player;
      if (!p) return;

      const hpPct = Math.max(0, Math.min(100, (p.hp / p.maxHp) * 100));
      const trailPct = Math.max(hpPct, Math.min(100, (p.displayHp / p.maxHp) * 100));
      this.el.hpText.textContent = `${Math.ceil(p.hp)} / ${p.maxHp}`;
      this.el.hpFill.style.width = `${hpPct}%`;
      this.el.hpTrail.style.width = `${trailPct}%`;

      const shPct = Math.max(0, Math.min(100, (p.shadow / p.maxShadow) * 100));
      this.el.shadowFill.style.width = `${shPct}%`;
      this.el.shadowFill.classList.toggle('surge-ready', p.shadow >= cfg.COMBAT.SHADOW_SURGE_COST);
      if (p.shadow >= cfg.COMBAT.SHADOW_SURGE_COST) {
        this.el.shadowHint.textContent = 'E: ECLIPSE SURGE READY!';
      } else if (p.shadow >= cfg.COMBAT.SHADOW_BOLT_COST) {
        this.el.shadowHint.textContent = 'E: Shadow Bolt Ready';
      } else {
        this.el.shadowHint.textContent = 'Hit/Parry to charge';
      }

      // Level & XP
      const lv = game.saveData.playerLevel || 1;
      const curBase = cfg.XP_TABLE[lv - 1] || 0;
      const nextXp = cfg.XP_TABLE[lv] || (curBase + 500);
      const xpRatio = Math.max(0, Math.min(100, ((game.saveData.xp - curBase) / Math.max(1, nextXp - curBase)) * 100));
      this.el.level.textContent = String(lv);
      this.el.xpFill.style.width = `${xpRatio}%`;

      // Dash & Flasks
      if (p.dashCooldown <= 0.01) {
        this.el.dashPill.classList.add('ready');
        this.el.dashText.textContent = 'READY';
      } else {
        this.el.dashPill.classList.remove('ready');
        this.el.dashText.textContent = `${p.dashCooldown.toFixed(1)}s`;
      }
      this.el.flasks.textContent = `${p.flasks}/${p.maxFlasks}`;

      // Realm & Timer
      this.el.realmName.textContent = game.level.biome.name;
      this.el.timer.textContent = this._formatTime(game.levelTimer);

      // Score, Combo & Shards
      this.el.score.textContent = game.score.toLocaleString();
      this.el.shards.textContent = String(game.saveData.shards || 0);
      if (game.comboCount >= 2) {
        this.el.combo.textContent = `${game.comboCount} HIT`;
        this.el.combo.classList.remove('hidden');
      } else {
        this.el.combo.classList.add('hidden');
      }

      // Boss HUD
      if (game.boss && game.boss.engaged && !game.boss.dead) {
        this.el.bossHud.classList.remove('hidden');
        this.el.bossName.textContent = game.boss.name;
        this.el.bossSub.textContent = game.boss.phase2 ? `${game.boss.title} [ENRAGED]` : game.boss.title;
        const bp = Math.max(0, (game.boss.hp / game.boss.maxHp) * 100);
        const bt = Math.max(bp, (game.boss.displayHp / game.boss.maxHp) * 100);
        this.el.bossFill.style.width = `${bp}%`;
        this.el.bossTrail.style.width = `${bt}%`;
      } else {
        this.el.bossHud.classList.add('hidden');
      }
    }

    showGameOver(game) {
      this.el.goScore.textContent = game.score.toLocaleString();
      this.el.goKills.textContent = String(game.levelKills);
      this.el.goParries.textContent = String(game.levelParries);
      this.el.btnRetryCheckpoint.classList.toggle('hidden', !game.hasCheckpoint);
      this.showOverlay('gameover');
    }

    showVictory(game, stars, shardsEarned, isCampaignComplete) {
      this.el.vicKicker.textContent = isCampaignComplete ? 'THE SHATTERED SPIRE IS RESTORED' : 'WARDEN VANQUISHED';
      this.el.vicTitle.textContent = isCampaignComplete ? 'SOVEREIGN VICTORY!' : 'REALM LIBERATED';
      this.el.vicStars.textContent = '★'.repeat(stars) + '☆'.repeat(3 - stars);
      this.el.vicSub.textContent = isCampaignComplete
        ? 'Lord Malakor has fallen and the Dusk Crown shines anew across every realm.'
        : `${game.level.biome.name} has been cleansed of the Shadow Veil.`;
      this.el.vicScore.textContent = game.score.toLocaleString();
      this.el.vicTime.textContent = this._formatTime(game.levelTimer);
      this.el.vicParries.textContent = String(game.levelParries);
      this.el.vicShards.textContent = `+${shardsEarned}`;
      this.el.btnVicNext.textContent = isCampaignComplete ? 'SELECT REALM' : 'NEXT REALM';
      this.showOverlay('victory');
    }

    _formatTime(sec) {
      const s = Math.max(0, Math.floor(sec));
      const m = Math.floor(s / 60);
      const r = s % 60;
      return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
    }
  }

  Umbra.UI = UIController;
})(window.Umbra = window.Umbra || {});
