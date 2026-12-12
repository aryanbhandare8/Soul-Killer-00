(function (Umbra) {
  'use strict';

  const BIOMES = [
    {
      id: 'glade',
      name: 'Whispering Twilight Glade',
      subtitle: 'Act I — Fractured Edge of the Veil',
      skyTop: '#081026',
      skyMid: '#162852',
      skyBot: '#294e73',
      moonColor: '#e0f2fe',
      moonGlow: 'rgba(125, 211, 252, 0.36)',
      farMountain: '#142347',
      midLayer: '#0f1f38',
      nearSilhouettes: '#091526',
      groundTop: '#2d5a4c',
      groundBody: '#162230',
      groundTrim: '#5eead4',
      platformTop: '#356b58',
      platformBody: '#1b2c3d',
      rimLight: '#7dd3fc',
      particleColor: '#a7f3d0',
      accentColor: '#fef08a',
      ambientRise: false,
      fogColor: 'rgba(28, 52, 78, 0.28)',
      floorHazardColor: '#1e293b',
      floorHazardGlow: '#38bdf8',
      parTime: 135,
      trees: true
    },
    {
      id: 'aqueduct',
      name: 'Sunken Moonlit Aqueduct',
      subtitle: 'Act II — Echoes Beneath Silver Arches',
      skyTop: '#061322',
      skyMid: '#0d263d',
      skyBot: '#15445e',
      moonColor: '#ccfbf1',
      moonGlow: 'rgba(45, 212, 191, 0.28)',
      farMountain: '#091a2b',
      midLayer: '#0f2b42',
      nearSilhouettes: '#081826',
      groundTop: '#2a5772',
      groundBody: '#102030',
      groundTrim: '#38bdf8',
      platformTop: '#366f8c',
      platformBody: '#142c40',
      rimLight: '#67e8f9',
      particleColor: '#67e8f9',
      accentColor: '#c4b5fd',
      ambientRise: false,
      fogColor: 'rgba(14, 58, 82, 0.3)',
      floorHazardColor: '#0e7490',
      floorHazardGlow: '#22d3ee',
      parTime: 165,
      arches: true
    },
    {
      id: 'emberforge',
      name: 'Emberforge Catacombs',
      subtitle: 'Act III — Heart of Molten Obsidian',
      skyTop: '#16080d',
      skyMid: '#2e1116',
      skyBot: '#591c17',
      moonColor: '#fdba74',
      moonGlow: 'rgba(251, 146, 60, 0.25)',
      farMountain: '#1f0b0f',
      midLayer: '#331215',
      nearSilhouettes: '#1a090b',
      groundTop: '#6b3629',
      groundBody: '#1c1012',
      groundTrim: '#fb923c',
      platformTop: '#7d3e2e',
      platformBody: '#291518',
      rimLight: '#fdba74',
      particleColor: '#fb923c',
      accentColor: '#fde047',
      ambientRise: true,
      fogColor: 'rgba(92, 26, 18, 0.26)',
      floorHazardColor: '#ea580c',
      floorHazardGlow: '#facc15',
      parTime: 185,
      chains: true
    },
    {
      id: 'bastion',
      name: 'Shattered Astral Bastion',
      subtitle: 'Act IV — Spires of Cosmic Glass',
      skyTop: '#0d0721',
      skyMid: '#211145',
      skyBot: '#3b1d6e',
      moonColor: '#e9d5ff',
      moonGlow: 'rgba(192, 132, 252, 0.34)',
      farMountain: '#140b30',
      midLayer: '#23134a',
      nearSilhouettes: '#120829',
      groundTop: '#4c3575',
      groundBody: '#170f2e',
      groundTrim: '#c084fc',
      platformTop: '#604194',
      platformBody: '#201540',
      rimLight: '#e879f9',
      particleColor: '#d8b4fe',
      accentColor: '#67e8f9',
      ambientRise: true,
      fogColor: 'rgba(59, 25, 112, 0.28)',
      floorHazardColor: '#7e22ce',
      floorHazardGlow: '#e879f9',
      parTime: 205,
      aurora: true
    },
    {
      id: 'sanctum',
      name: 'Sanctum of the Eclipse',
      subtitle: 'Final Act — Throne of Lord Malakor',
      skyTop: '#0a040c',
      skyMid: '#26081a',
      skyBot: '#570e20',
      moonColor: '#fbbf24',
      moonGlow: 'rgba(245, 158, 11, 0.35)',
      farMountain: '#170511',
      midLayer: '#2e0a1a',
      nearSilhouettes: '#12030b',
      groundTop: '#5c2135',
      groundBody: '#17070e',
      groundTrim: '#fbbf24',
      platformTop: '#732942',
      platformBody: '#240b16',
      rimLight: '#fcd34d',
      particleColor: '#fb7185',
      accentColor: '#fbbf24',
      ambientRise: true,
      fogColor: 'rgba(74, 12, 29, 0.28)',
      floorHazardColor: '#be123c',
      floorHazardGlow: '#fbbf24',
      parTime: 225,
      eclipse: true
    }
  ];

  function makeLevel(idx) {
    switch (idx) {
      case 0: return buildLevel1();
      case 1: return buildLevel2();
      case 2: return buildLevel3();
      case 3: return buildLevel4();
      case 4: return buildLevel5();
      default: return buildLevel1();
    }
  }

  function buildLevel1() {
    // Whispering Twilight Glade — smooth onboarding, platforming, urns, first shield foe, secret chest, boss
    return {
      index: 0,
      biome: BIOMES[0],
      width: 3900,
      height: 820,
      spawn: { x: 140, y: 560 },
      platforms: [
        // Starting terrace
        { x: 0, y: 580, w: 740, h: 260, oneWay: false },
        { x: 350, y: 470, w: 160, h: 22, oneWay: true },
        // Gap 1 (130px)
        { x: 870, y: 560, w: 560, h: 280, oneWay: false },
        { x: 960, y: 445, w: 170, h: 22, oneWay: true },
        { x: 1180, y: 345, w: 170, h: 22, oneWay: true }, // Secret high perch
        // Gap 2 (140px) over shallow thorn trench
        { x: 1570, y: 580, w: 720, h: 260, oneWay: false },
        { x: 1770, y: 465, w: 200, h: 22, oneWay: true },
        // Gatekeeper courtyard -> Switch opens Rune Gate at x=2240
        // Post-gate bridge & shrine ridge
        { x: 2410, y: 540, w: 460, h: 300, oneWay: false },
        { x: 2560, y: 430, w: 160, h: 22, oneWay: true },
        // Boss approach bridge -> Boss arena
        { x: 2990, y: 580, w: 910, h: 260, oneWay: false },
        { x: 3250, y: 455, w: 150, h: 22, oneWay: true },
        { x: 3560, y: 455, w: 150, h: 22, oneWay: true }
      ],
      hazards: [
        { type: 'thorns', x: 1940, y: 564, w: 110, h: 16, damage: 14 }
      ],
      destructibles: [
        { kind: 'urn', x: 290, y: 580 },
        { kind: 'urn', x: 430, y: 470 },
        { kind: 'crystal', x: 1035, y: 445 },
        { kind: 'urn', x: 1660, y: 580 },
        { kind: 'urn', x: 1850, y: 465 },
        { kind: 'crystal', x: 2640, y: 430 }
      ],
      chests: [
        { x: 1265, y: 345, shards: 65, relic: null, label: 'Moonlit Cache' }
      ],
      shrines: [
        { x: 2520, y: 540, id: 'shrine_1_1' }
      ],
      switches: [
        { x: 2130, y: 580, targetGateId: 'gate_1', color: '#5eead4' }
      ],
      gates: [
        { id: 'gate_1', x: 2235, y: 60, w: 32, h: 520, open: false, color: '#5eead4' }
      ],
      torches: [
        { x: 180, y: 500 }, { x: 650, y: 500 }, { x: 930, y: 480 },
        { x: 1620, y: 500 }, { x: 2520, y: 460 }, { x: 3080, y: 500 }, { x: 3760, y: 500 }
      ],
      tutorials: [
        { x: 255, w: 320, text: 'A / D to Move  •  SPACE to Jump & Double-Jump' },
        { x: 560, w: 340, text: 'J / Click for 3-Hit Combo  •  SHIFT to Shadow Dash' },
        { x: 1050, w: 350, text: 'K / Right-Click: Heavy Strike breaks Shields!' },
        { x: 1640, w: 360, text: 'Hold S to Guard  •  Tap S just before impact to PARRY!' },
        { x: 2060, w: 230, text: 'Strike the Resonance Crystal to unlock the Rune Gate' }
      ],
      enemies: [
        { type: 'stalker', x: 640, y: 580 },
        { type: 'stalker', x: 1090, y: 560 },
        { type: 'shielder', x: 1320, y: 560 },
        { type: 'stalker', x: 1730, y: 580 },
        { type: 'shielder', x: 2090, y: 580 },
        { type: 'weaver', x: 2740, y: 540 }
      ],
      bossTriggerX: 3210,
      bossArena: { minX: 3000, maxX: 3870 },
      boss: {
        type: 'thornSentinel',
        name: 'Thornbound Sentinel',
        title: 'Guardian of the Twilight Glade',
        x: 3660,
        y: 580
      }
    };
  }

  function buildLevel2() {
    // Sunken Moonlit Aqueduct — moving platforms, ranged parries, twin-dagger assassins, Sunfire Relic chest
    return {
      index: 1,
      biome: BIOMES[1],
      width: 4450,
      height: 850,
      spawn: { x: 120, y: 540 },
      platforms: [
        { x: 0, y: 560, w: 580, h: 290, oneWay: false },
        { x: 290, y: 450, w: 160, h: 22, oneWay: true },
        // Moving Ferry 1
        { x: 660, y: 540, w: 150, h: 22, oneWay: true, moveX: 190, speed: 1.5, baseX: 660, baseY: 540 },
        { x: 1010, y: 520, w: 660, h: 330, oneWay: false },
        { x: 1120, y: 405, w: 180, h: 22, oneWay: true },
        { x: 1360, y: 310, w: 190, h: 22, oneWay: true },
        // Upper relic balcony
        { x: 1590, y: 230, w: 180, h: 22, oneWay: true },
        // Gap with pillar islands
        { x: 1800, y: 540, w: 220, h: 310, oneWay: false },
        { x: 2150, y: 500, w: 230, h: 350, oneWay: false },
        // Crumbling bridge & duel courtyard
        { x: 2510, y: 520, w: 720, h: 330, oneWay: false },
        { x: 2680, y: 405, w: 180, h: 22, oneWay: true },
        { x: 2940, y: 405, w: 180, h: 22, oneWay: true },
        // Checkpoint & Vertical Rise
        { x: 3350, y: 500, w: 320, h: 350, oneWay: false },
        // Boss Arena — Sunken Rotunda
        { x: 3770, y: 540, w: 680, h: 310, oneWay: false },
        { x: 3890, y: 420, w: 140, h: 22, oneWay: true },
        { x: 4210, y: 420, w: 140, h: 22, oneWay: true }
      ],
      hazards: [
        { type: 'spikes', x: 1250, y: 502, w: 110, h: 18, damage: 18 },
        { type: 'spikes', x: 2810, y: 502, w: 90, h: 18, damage: 18 }
      ],
      destructibles: [
        { kind: 'urn', x: 360, y: 560 },
        { kind: 'crystal', x: 1200, y: 405 },
        { kind: 'urn', x: 1450, y: 520 },
        { kind: 'urn', x: 1880, y: 540 },
        { kind: 'crystal', x: 2760, y: 405 },
        { kind: 'urn', x: 3030, y: 405 }
      ],
      chests: [
        { x: 1680, y: 230, shards: 85, relic: 'sunfire', label: 'Relic: Sunfire Ember' }
      ],
      shrines: [
        { x: 3440, y: 500, id: 'shrine_2_1' }
      ],
      switches: [
        { x: 3140, y: 520, targetGateId: 'gate_2', color: '#38bdf8' }
      ],
      gates: [
        { id: 'gate_2', x: 3200, y: 40, w: 32, h: 480, open: false, color: '#38bdf8' }
      ],
      torches: [
        { x: 160, y: 480 }, { x: 1060, y: 440 }, { x: 1620, y: 440 },
        { x: 2560, y: 440 }, { x: 3440, y: 420 }, { x: 3830, y: 460 }, { x: 4380, y: 460 }
      ],
      tutorials: [
        { x: 1100, w: 360, text: 'TIP: Parry glowing arcane bolts with S to reflect them back!' }
      ],
      enemies: [
        { type: 'weaver', x: 480, y: 560 },
        { type: 'assassin', x: 1180, y: 520 },
        { type: 'weaver', x: 1450, y: 310 },
        { type: 'shielder', x: 1540, y: 520 },
        { type: 'assassin', x: 1910, y: 540 },
        { type: 'weaver', x: 2260, y: 500 },
        { type: 'assassin', x: 2740, y: 520 },
        { type: 'shielder', x: 2990, y: 520 },
        { type: 'assassin', x: 3070, y: 520 }
      ],
      bossTriggerX: 3880,
      bossArena: { minX: 3775, maxX: 4430 },
      boss: {
        type: 'tideDuelist',
        name: 'Lyra, Tide-Weaving Duelist',
        title: 'Mistress of the Sunken Arches',
        x: 4280,
        y: 540
      }
    };
  }

  function buildLevel3() {
    // Emberforge Catacombs — flame vents, vertical climb, brutes, spearmen, Frostmoon Relic
    return {
      index: 2,
      biome: BIOMES[2],
      width: 4750,
      height: 860,
      spawn: { x: 110, y: 560 },
      platforms: [
        { x: 0, y: 580, w: 620, h: 280, oneWay: false },
        { x: 300, y: 465, w: 160, h: 22, oneWay: true },
        // Lava Crossing 1 with alternating platforms
        { x: 740, y: 540, w: 190, h: 24, oneWay: true, crumble: true },
        { x: 1050, y: 495, w: 180, h: 24, oneWay: true },
        { x: 1340, y: 560, w: 680, h: 300, oneWay: false },
        { x: 1490, y: 440, w: 170, h: 22, oneWay: true },
        { x: 1740, y: 335, w: 170, h: 22, oneWay: true },
        // Forge Elevator & High Alcove
        { x: 2130, y: 520, w: 150, h: 22, oneWay: true, moveY: 130, speed: 1.7, baseX: 2130, baseY: 450 },
        { x: 2380, y: 350, w: 220, h: 24, oneWay: true }, // Secret upper alcove
        { x: 2370, y: 580, w: 800, h: 280, oneWay: false },
        { x: 2600, y: 460, w: 190, h: 22, oneWay: true },
        { x: 2890, y: 460, w: 190, h: 22, oneWay: true },
        // Shrine Platform
        { x: 3300, y: 540, w: 420, h: 320, oneWay: false },
        // Moving bridge into Boss Anvil Hall
        { x: 3810, y: 540, w: 140, h: 22, oneWay: true, moveX: 110, speed: 1.8, baseX: 3810, baseY: 540 },
        // Boss Arena
        { x: 4050, y: 560, w: 700, h: 300, oneWay: false },
        { x: 4180, y: 430, w: 150, h: 22, oneWay: true },
        { x: 4490, y: 430, w: 150, h: 22, oneWay: true }
      ],
      hazards: [
        { type: 'flameVent', x: 1530, y: 544, w: 64, h: 16, damage: 22, period: 2.6, activeDur: 1.1 },
        { type: 'spikes', x: 2560, y: 562, w: 100, h: 18, damage: 22 },
        { type: 'flameVent', x: 2880, y: 564, w: 64, h: 16, damage: 22, period: 2.4, activeDur: 1.0 }
      ],
      destructibles: [
        { kind: 'urn', x: 260, y: 580 },
        { kind: 'crystal', x: 1575, y: 440 },
        { kind: 'urn', x: 1820, y: 335 },
        { kind: 'urn', x: 2440, y: 580 },
        { kind: 'crystal', x: 2690, y: 460 },
        { kind: 'urn', x: 3560, y: 540 }
      ],
      chests: [
        { x: 2490, y: 350, shards: 110, relic: 'frostmoon', label: 'Relic: Frostmoon Sigil' }
      ],
      shrines: [
        { x: 3420, y: 540, id: 'shrine_3_1' }
      ],
      switches: [
        { x: 3080, y: 580, targetGateId: 'gate_3', color: '#fb923c' }
      ],
      gates: [
        { id: 'gate_3', x: 3140, y: 60, w: 34, h: 520, open: false, color: '#fb923c' }
      ],
      torches: [
        { x: 150, y: 500 }, { x: 520, y: 500 }, { x: 1400, y: 480 },
        { x: 1940, y: 480 }, { x: 2420, y: 500 }, { x: 3420, y: 460 },
        { x: 4120, y: 480 }, { x: 4680, y: 480 }
      ],
      tutorials: [
        { x: 410, w: 320, text: 'WARNING: Crimson glints are UNBLOCKABLE — Shadow Dash through!' }
      ],
      enemies: [
        { type: 'spearman', x: 490, y: 580 },
        { type: 'brute', x: 1580, y: 560 },
        { type: 'weaver', x: 1825, y: 335 },
        { type: 'spearman', x: 1900, y: 560 },
        { type: 'assassin', x: 2490, y: 580 },
        { type: 'brute', x: 2760, y: 580 },
        { type: 'spearman', x: 2990, y: 460 },
        { type: 'weaver', x: 3620, y: 540 }
      ],
      bossTriggerX: 4160,
      bossArena: { minX: 4055, maxX: 4730 },
      boss: {
        type: 'forgeWarden',
        name: 'Kragor, the Forge Warden',
        title: 'Colossus of Molten Iron',
        x: 4560,
        y: 560
      }
    };
  }

  function buildLevel4() {
    // Shattered Astral Bastion — sky islands, moving prism lifts, Astral Templars, Void Casters, Crimson Fang
    return {
      index: 3,
      biome: BIOMES[3],
      width: 5050,
      height: 880,
      spawn: { x: 120, y: 540 },
      platforms: [
        { x: 0, y: 560, w: 540, h: 320, oneWay: false },
        { x: 260, y: 440, w: 150, h: 22, oneWay: true },
        // Floating prism chain
        { x: 660, y: 500, w: 150, h: 22, oneWay: true },
        { x: 920, y: 430, w: 160, h: 22, oneWay: true, moveY: 95, speed: 1.9, baseX: 920, baseY: 430 },
        { x: 1210, y: 490, w: 620, h: 390, oneWay: false },
        { x: 1360, y: 375, w: 170, h: 22, oneWay: true },
        { x: 1590, y: 280, w: 180, h: 22, oneWay: true },
        // Aerial dash gap
        { x: 1960, y: 470, w: 230, h: 410, oneWay: false },
        { x: 2310, y: 440, w: 170, h: 22, oneWay: true, moveX: 160, speed: 1.75, baseX: 2310, baseY: 440 },
        // Astral Courtyard
        { x: 2630, y: 520, w: 840, h: 360, oneWay: false },
        { x: 2800, y: 400, w: 180, h: 22, oneWay: true },
        { x: 3080, y: 300, w: 190, h: 22, oneWay: true },
        { x: 3320, y: 215, w: 170, h: 22, oneWay: true }, // Relic pedestal
        // Shrine Sanctuary
        { x: 3610, y: 500, w: 410, h: 380, oneWay: false },
        // Final Floating Mirror Arena
        { x: 4140, y: 520, w: 910, h: 360, oneWay: false },
        { x: 4280, y: 395, w: 160, h: 22, oneWay: true },
        { x: 4540, y: 330, w: 160, h: 22, oneWay: true },
        { x: 4800, y: 395, w: 160, h: 22, oneWay: true }
      ],
      hazards: [
        { type: 'spikes', x: 1470, y: 472, w: 110, h: 18, damage: 24 },
        { type: 'flameVent', x: 2920, y: 504, w: 72, h: 16, damage: 24, period: 2.2, activeDur: 1.0 }
      ],
      destructibles: [
        { kind: 'crystal', x: 335, y: 440 },
        { kind: 'urn', x: 1290, y: 490 },
        { kind: 'crystal', x: 1670, y: 280 },
        { kind: 'urn', x: 2050, y: 470 },
        { kind: 'crystal', x: 2890, y: 400 },
        { kind: 'urn', x: 3850, y: 500 }
      ],
      chests: [
        { x: 3405, y: 215, shards: 135, relic: 'vampire', label: 'Relic: Crimson Fang' }
      ],
      shrines: [
        { x: 3720, y: 500, id: 'shrine_4_1' }
      ],
      switches: [
        { x: 3370, y: 520, targetGateId: 'gate_4', color: '#c084fc' }
      ],
      gates: [
        { id: 'gate_4', x: 3435, y: 40, w: 34, h: 480, open: false, color: '#c084fc' }
      ],
      torches: [
        { x: 180, y: 480 }, { x: 1260, y: 410 }, { x: 1760, y: 410 },
        { x: 2690, y: 440 }, { x: 3720, y: 420 }, { x: 4210, y: 440 }, { x: 4970, y: 440 }
      ],
      tutorials: [],
      enemies: [
        { type: 'templar', x: 420, y: 560 },
        { type: 'voidCaster', x: 735, y: 500 },
        { type: 'assassin', x: 1340, y: 490 },
        { type: 'templar', x: 1660, y: 490 },
        { type: 'voidCaster', x: 2080, y: 470 },
        { type: 'brute', x: 2770, y: 520 },
        { type: 'templar', x: 3060, y: 520 },
        { type: 'voidCaster', x: 3175, y: 300 },
        { type: 'assassin', x: 3290, y: 520 },
        { type: 'spearman', x: 3910, y: 500 }
      ],
      bossTriggerX: 4280,
      bossArena: { minX: 4145, maxX: 5025 },
      boss: {
        type: 'vespera',
        name: 'Vespera, Choir of Mirrors',
        title: 'Archon of the Astral Bastion',
        x: 4790,
        y: 520
      }
    };
  }

  function buildLevel5() {
    // Sanctum of the Eclipse — Grand Finale Gauntlet + Windwalker Plume + Lord Malakor Two-Phase Duel
    return {
      index: 4,
      biome: BIOMES[4],
      width: 4900,
      height: 880,
      spawn: { x: 120, y: 560 },
      platforms: [
        { x: 0, y: 580, w: 680, h: 300, oneWay: false },
        { x: 360, y: 460, w: 180, h: 22, oneWay: true },
        // Crimson Bridge Gauntlet
        { x: 800, y: 540, w: 170, h: 22, oneWay: true, crumble: true },
        { x: 1090, y: 500, w: 170, h: 22, oneWay: true, crumble: true },
        { x: 1380, y: 540, w: 820, h: 340, oneWay: false },
        { x: 1550, y: 420, w: 190, h: 22, oneWay: true },
        { x: 1840, y: 320, w: 190, h: 22, oneWay: true },
        { x: 2050, y: 230, w: 170, h: 22, oneWay: true }, // Windwalker Plume alcove
        // Royal Processional Steps
        { x: 2340, y: 510, w: 160, h: 22, oneWay: true, moveX: 160, speed: 2.0, baseX: 2340, baseY: 510 },
        { x: 2660, y: 540, w: 800, h: 340, oneWay: false },
        { x: 2840, y: 420, w: 180, h: 22, oneWay: true },
        { x: 3120, y: 420, w: 180, h: 22, oneWay: true },
        // Final Shrine before Throne Dais
        { x: 3580, y: 520, w: 330, h: 360, oneWay: false },
        // Grand Eclipse Throne Dais (wide heroic dueling arena)
        { x: 4000, y: 560, w: 900, h: 320, oneWay: false },
        { x: 4160, y: 430, w: 150, h: 22, oneWay: true },
        { x: 4600, y: 430, w: 150, h: 22, oneWay: true }
      ],
      hazards: [
        { type: 'flameVent', x: 1680, y: 524, w: 68, h: 16, damage: 26, period: 2.1, activeDur: 1.0 },
        { type: 'spikes', x: 2950, y: 522, w: 110, h: 18, damage: 26 }
      ],
      destructibles: [
        { kind: 'urn', x: 250, y: 580 },
        { kind: 'crystal', x: 450, y: 460 },
        { kind: 'urn', x: 1470, y: 540 },
        { kind: 'crystal', x: 1935, y: 320 },
        { kind: 'urn', x: 2760, y: 540 },
        { kind: 'crystal', x: 3210, y: 420 },
        { kind: 'crystal', x: 3790, y: 520 }
      ],
      chests: [
        { x: 2135, y: 230, shards: 180, relic: 'windwalker', label: 'Relic: Windwalker Plume' }
      ],
      shrines: [
        { x: 3690, y: 520, id: 'shrine_5_1' }
      ],
      switches: [
        { x: 3370, y: 540, targetGateId: 'gate_5', color: '#fbbf24' }
      ],
      gates: [
        { id: 'gate_5', x: 3425, y: 40, w: 34, h: 500, open: false, color: '#fbbf24' }
      ],
      torches: [
        { x: 180, y: 500 }, { x: 600, y: 500 }, { x: 1430, y: 460 },
        { x: 2130, y: 460 }, { x: 2720, y: 460 }, { x: 3690, y: 440 },
        { x: 4070, y: 480 }, { x: 4450, y: 460 }, { x: 4820, y: 480 }
      ],
      tutorials: [],
      enemies: [
        { type: 'templar', x: 520, y: 580 },
        { type: 'voidCaster', x: 1560, y: 420 },
        { type: 'brute', x: 1580, y: 540 },
        { type: 'assassin', x: 1920, y: 540 },
        { type: 'templar', x: 2080, y: 540 },
        { type: 'spearman', x: 2790, y: 540 },
        { type: 'voidCaster', x: 2930, y: 420 },
        { type: 'brute', x: 3140, y: 540 },
        { type: 'templar', x: 3290, y: 540 }
      ],
      bossTriggerX: 4130,
      bossArena: { minX: 4005, maxX: 4880 },
      boss: {
        type: 'malakor',
        name: 'Lord Malakor, Sovereign of the Eclipse',
        title: 'Master of the Shattered Spire',
        x: 4690,
        y: 560
      }
    };
  }

  Umbra.Levels = {
    BIOMES,
    TOTAL_LEVELS: 5,
    getLevelData: makeLevel
  };
})(window.Umbra = window.Umbra || {});
