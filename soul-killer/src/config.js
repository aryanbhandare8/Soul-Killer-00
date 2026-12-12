(function (Umbra) {
  'use strict';

  const CONFIG = {
    VIRTUAL_WIDTH: 1280,
    VIRTUAL_HEIGHT: 720,
    FIXED_DT: 1 / 60,
    MAX_FRAME_DT: 0.05,

    // Swordigo-inspired snappy movement physics
    PHYSICS: {
      GRAVITY: 2150,
      MAX_FALL_SPEED: 1050,
      PLAYER_ACCEL: 2900,
      PLAYER_AIR_ACCEL: 2100,
      PLAYER_FRICTION: 2600,
      PLAYER_AIR_DRAG: 450,
      PLAYER_MAX_SPEED: 375,
      JUMP_VELOCITY: -735,
      DOUBLE_JUMP_VELOCITY: -665,
      JUMP_CUT_MULTIPLIER: 0.48,
      COYOTE_TIME: 0.115,
      JUMP_BUFFER_TIME: 0.125,
      DASH_SPEED: 880,
      DASH_DURATION: 0.18,
      DASH_COOLDOWN: 0.85,
      DROP_THROUGH_TIME: 0.22
    },

    // Shadow-Fight-inspired frame-accurate combat parameters
    COMBAT: {
      PARRY_WINDOW: 0.21,
      BLOCK_REDUCTION: 0.78,
      COMBO_CHAIN_WINDOW: 0.42,
      HITSTOP_LIGHT: 0.042,
      HITSTOP_HEAVY: 0.088,
      HITSTOP_PARRY: 0.11,
      HITSTOP_KILL: 0.095,
      STAGGER_PARRY_DURATION: 1.35,
      SHADOW_MAX: 100,
      SHADOW_SURGE_COST: 100,
      SHADOW_BOLT_COST: 35,
      BASE_INVULN_HURT: 0.55
    },

    MOVES: {
      light1: {
        name: 'Swift Cut',
        windup: 0.08,
        active: 0.11,
        recovery: 0.14,
        damageMult: 1.0,
        poiseDamage: 18,
        reachX: 84,
        reachY: 56,
        offsetY: -36,
        knockbackX: 160,
        knockbackY: -60,
        stepVelX: 170,
        arcStart: -1.1,
        arcEnd: 0.9,
        guardBreak: false
      },
      light2: {
        name: 'Rising Crescent',
        windup: 0.09,
        active: 0.12,
        recovery: 0.15,
        damageMult: 1.2,
        poiseDamage: 24,
        reachX: 90,
        reachY: 66,
        offsetY: -44,
        knockbackX: 210,
        knockbackY: -180,
        stepVelX: 210,
        arcStart: 1.1,
        arcEnd: -1.45,
        guardBreak: false
      },
      light3: {
        name: 'Tempest Finisher',
        windup: 0.13,
        active: 0.14,
        recovery: 0.24,
        damageMult: 1.65,
        poiseDamage: 42,
        reachX: 108,
        reachY: 70,
        offsetY: -40,
        knockbackX: 410,
        knockbackY: -220,
        stepVelX: 280,
        arcStart: -1.7,
        arcEnd: 1.5,
        guardBreak: false
      },
      heavy: {
        name: 'Guard-Breaker Cleave',
        windup: 0.25,
        active: 0.15,
        recovery: 0.30,
        damageMult: 2.15,
        poiseDamage: 85,
        reachX: 112,
        reachY: 78,
        offsetY: -42,
        knockbackX: 480,
        knockbackY: -250,
        stepVelX: 230,
        arcStart: -2.2,
        arcEnd: 1.2,
        guardBreak: true
      },
      uppercut: {
        name: 'Skyward Fang',
        windup: 0.10,
        active: 0.15,
        recovery: 0.22,
        damageMult: 1.45,
        poiseDamage: 38,
        reachX: 78,
        reachY: 102,
        offsetY: -68,
        knockbackX: 120,
        knockbackY: -480,
        stepVelX: 95,
        arcStart: 1.4,
        arcEnd: -1.8,
        guardBreak: false
      },
      plunge: {
        name: 'Meteor Plunge',
        windup: 0.08,
        active: 0.55,
        recovery: 0.24,
        damageMult: 1.9,
        poiseDamage: 65,
        reachX: 118,
        reachY: 66,
        offsetY: -22,
        knockbackX: 340,
        knockbackY: -280,
        stepVelX: 0,
        arcStart: -2.0,
        arcEnd: 1.6,
        guardBreak: true
      }
    },

    UPGRADES: {
      blade: [
        {
          tier: 1,
          name: 'Initiate Ironblade',
          desc: 'Tempered twilight steel. Reliable edge and balance.',
          cost: 0,
          bonusDamage: 0,
          reachBonus: 0,
          trailColor: '#9ce7ff',
          coreColor: '#ffffff',
          bladeColor: '#cad8e6',
          glowColor: 'rgba(130, 215, 255, 0.35)'
        },
        {
          tier: 2,
          name: 'Moonsteel Sabre',
          desc: 'Forged in silver moonlight. +35% Blade Damage & wider arcs.',
          cost: 90,
          bonusDamage: 9,
          reachBonus: 8,
          trailColor: '#5cf2d6',
          coreColor: '#ebfffc',
          bladeColor: '#b8f7ef',
          glowColor: 'rgba(92, 242, 214, 0.55)'
        },
        {
          tier: 3,
          name: 'Astral Runeblade',
          desc: 'Etched with star-sigils. +75% Blade Damage & extended reach.',
          cost: 220,
          bonusDamage: 20,
          reachBonus: 16,
          trailColor: '#c77dff',
          coreColor: '#f8ebff',
          bladeColor: '#e0b8ff',
          glowColor: 'rgba(199, 125, 255, 0.65)'
        },
        {
          tier: 4,
          name: 'Eclipse Sovereign',
          desc: 'Mythic dusk katana. +130% Blade Damage & devastating poise break.',
          cost: 420,
          bonusDamage: 36,
          reachBonus: 24,
          trailColor: '#ffaa3b',
          coreColor: '#fff8db',
          bladeColor: '#ffe082',
          glowColor: 'rgba(255, 162, 59, 0.78)'
        }
      ],
      armor: [
        {
          tier: 1,
          name: 'Duskcloak Mail',
          desc: 'Light woven mantle for agile duelists.',
          cost: 0,
          bonusHp: 0,
          guardBonus: 0,
          trimColor: '#5b8fb9'
        },
        {
          tier: 2,
          name: 'Sentinel Plates',
          desc: '+40 Max Health & stronger guard stability.',
          cost: 80,
          bonusHp: 40,
          guardBonus: 0.06,
          trimColor: '#4fd1c5'
        },
        {
          tier: 3,
          name: 'Obsidian Ward',
          desc: '+90 Max Health & +12% guard mitigation.',
          cost: 190,
          bonusHp: 90,
          guardBonus: 0.12,
          trimColor: '#b794f4'
        },
        {
          tier: 4,
          name: 'Crownplate of Dawn',
          desc: '+160 Max Health & near-impenetrable guard.',
          cost: 370,
          bonusHp: 160,
          guardBonus: 0.18,
          trimColor: '#f6ad55'
        }
      ],
      arcane: [
        {
          tier: 1,
          name: 'Spark of Dusk',
          desc: 'Channel shadow energy from strikes & parries.',
          cost: 0,
          surgeDamage: 65,
          shadowGainMult: 1.0,
          parryBonus: 1.5
        },
        {
          tier: 2,
          name: 'Veil Resonance',
          desc: '+30% Shadow gain, stronger Eclipse Wave & faster Dash.',
          cost: 100,
          surgeDamage: 92,
          shadowGainMult: 1.3,
          parryBonus: 1.7
        },
        {
          tier: 3,
          name: 'Astral Conduit',
          desc: '+60% Shadow gain & massive Eclipse Wave shockwaves.',
          cost: 240,
          surgeDamage: 125,
          shadowGainMult: 1.6,
          parryBonus: 1.9
        },
        {
          tier: 4,
          name: 'Sovereign Tempest',
          desc: 'Double Shadow mastery & lethal 2.2x parry counters.',
          cost: 430,
          surgeDamage: 170,
          shadowGainMult: 2.0,
          parryBonus: 2.2
        }
      ],
      flask: [
        {
          tier: 1,
          name: 'Dewdrop Vial',
          desc: '2 charges. Restores 45% HP.',
          cost: 0,
          maxCharges: 2,
          healFraction: 0.45
        },
        {
          tier: 2,
          name: 'Moonwell Flask',
          desc: '3 charges. Restores 55% HP.',
          cost: 110,
          maxCharges: 3,
          healFraction: 0.55
        },
        {
          tier: 3,
          name: 'Elixir of Eternity',
          desc: '4 charges. Restores 65% HP & grants brief barrier.',
          cost: 260,
          maxCharges: 4,
          healFraction: 0.65
        }
      ]
    },

    RELICS: {
      sunfire: {
        id: 'sunfire',
        name: 'Sunfire Ember',
        desc: 'Heavy strikes & finishers sear foes for burning damage over time.',
        icon: 'flame',
        color: '#ff7b3b',
        cost: 140
      },
      frostmoon: {
        id: 'frostmoon',
        name: 'Frostmoon Sigil',
        desc: 'Perfect Parries & Shadow Surge chill nearby enemies, slowing attacks.',
        icon: 'snowflake',
        color: '#67e8f9',
        cost: 160
      },
      vampire: {
        id: 'vampire',
        name: 'Crimson Fang',
        desc: 'Combo finishers and Parries restore 7% Max HP.',
        icon: 'fang',
        color: '#f43f5e',
        cost: 185
      },
      windwalker: {
        id: 'windwalker',
        name: 'Windwalker Plume',
        desc: '25% faster Shadow Dash cooldown & enhanced jump agility.',
        icon: 'feather',
        color: '#a7f3d0',
        cost: 130
      }
    },

    XP_TABLE: [0, 80, 180, 310, 470, 670, 910, 1200, 1550, 1980, 2500]
  };

  Umbra.CONFIG = CONFIG;
})(window.Umbra = window.Umbra || {});
