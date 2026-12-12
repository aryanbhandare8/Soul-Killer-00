(function (Umbra) {
  'use strict';

  const SAVE_KEY = 'umbra_blade_save_v1';

  function defaultData() {
    return {
      version: 1,
      highScore: 0,
      totalKills: 0,
      totalParries: 0,
      shards: 45,
      xp: 0,
      playerLevel: 1,
      unlockedLevels: 1, // 1..5
      levelRecords: {
        // levelIndex: { bestScore, bestTime, stars }
      },
      upgrades: {
        blade: 1,
        armor: 1,
        arcane: 1,
        flask: 1
      },
      ownedRelics: [],
      equippedRelic: null,
      settings: {
        musicVolume: 0.55,
        sfxVolume: 0.78,
        muted: false,
        screenShake: true,
        particles: 'high', // 'high' | 'medium'
        touchControls: 'auto' // 'auto' | 'on' | 'off'
      }
    };
  }

  let memoryFallback = defaultData();

  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function mergeDefaults(parsed) {
    const def = defaultData();
    if (!parsed || typeof parsed !== 'object') return def;
    return {
      ...def,
      ...parsed,
      levelRecords: { ...def.levelRecords, ...(parsed.levelRecords || {}) },
      upgrades: { ...def.upgrades, ...(parsed.upgrades || {}) },
      ownedRelics: Array.isArray(parsed.ownedRelics) ? parsed.ownedRelics : [],
      settings: { ...def.settings, ...(parsed.settings || {}) }
    };
  }

  const Storage = {
    load() {
      try {
        const raw = window.localStorage.getItem(SAVE_KEY);
        if (!raw) {
          memoryFallback = defaultData();
          return clone(memoryFallback);
        }
        const parsed = mergeDefaults(JSON.parse(raw));
        memoryFallback = parsed;
        return clone(parsed);
      } catch (err) {
        return clone(memoryFallback);
      }
    },

    save(data) {
      const merged = mergeDefaults(data);
      memoryFallback = clone(merged);
      try {
        window.localStorage.setItem(SAVE_KEY, JSON.stringify(merged));
      } catch (err) {
        // Fallback already updated
      }
      return merged;
    },

    resetProgress(keepSettings = true) {
      const current = this.load();
      const fresh = defaultData();
      if (keepSettings) {
        fresh.settings = current.settings;
      }
      return this.save(fresh);
    }
  };

  Umbra.Storage = Storage;
})(window.Umbra = window.Umbra || {});
