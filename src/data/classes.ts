import type { DifficultyConfig, HeroClassConfig, HeroClassId } from "./types.ts";

export const DIFFICULTIES: Record<string, DifficultyConfig> = {
  normal: { id: "normal", name: "Normal", hpMult: 1.0, atkMult: 1.0, shardBonus: 0 },
  hard: { id: "hard", name: "Hard", hpMult: 1.35, atkMult: 1.25, shardBonus: 1 },
  nightmare: { id: "nightmare", name: "Nightmare", hpMult: 1.75, atkMult: 1.5, shardBonus: 2 },
};

export const HERO_CLASSES: Record<HeroClassId, HeroClassConfig> = {
  mage: {
    id: "mage",
    name: "Arcane Archmage",
    role: "Astral Sorcerer",
    passiveName: "Arcane Resonance",
    passiveDesc: "Every 3rd spell or staff attack fires a piercing Arcane Orb (+20% PvE / +35% PvP DMG) and restores +2 MP.",
    growthDesc: "Level-Up: +1 ATK (+1 every 4th lv), +0–1 DEF, +7 HP, +6 MP.",
    dashName: "Blink Step",
    dashDesc: "Teleport forward in arcane light, detonating an Arcane Burst (70% ATK) at your wake.",
    bonusHp: 0,
    bonusMp: 10,
    bonusAtk: 1,
    bonusDef: 0,
    bonusCrit: 2,
    bonusSpeed: 0.15,
    startWeapon: "apprentice_staff",
    startSubweapon: "apprentice_tome",
  },
  gilded: {
    id: "gilded",
    name: "Gilded Knight",
    role: "Golden Champion",
    passiveName: "Templar Reflex",
    passiveDesc: "Critical hits reduce all active skill cooldowns by 0.5s.",
    growthDesc: "Level-Up: +1 ATK (+1 every 3rd lv), +1–2 DEF, +10 HP, +3 MP.",
    dashName: "Shield Bash",
    dashDesc: "Charge forward, slamming enemies in your path for ATK+DEF damage and a mini-stun (0.55s).",
    bonusHp: 4,
    bonusMp: 0,
    bonusAtk: 2,
    bonusDef: 2,
    bonusCrit: 3,
    bonusSpeed: 0,
    startWeapon: "iron_sword",
    startSubweapon: "wooden_buckler",
  },
  ranger: {
    id: "ranger",
    name: "Sylvan Ranger",
    role: "Emerald Marksman",
    passiveName: "Keen Quiver",
    passiveDesc: "Every 3rd basic attack fires a piercing emerald shot (+20% PvE / +35% PvP DMG).",
    growthDesc: "Level-Up: +1 ATK (+1 every 3rd lv), +1 DEF (2/3 lvs), +1% CRIT (every 3rd lv), +8 HP, +4 MP.",
    dashName: "Windstep Quiver",
    dashDesc: "Dash swiftly and fire 3 bouncing arrows (up to 3 ricochets across enemies & walls).",
    bonusHp: 0,
    bonusMp: 0,
    bonusAtk: 1,
    bonusDef: 1,
    bonusCrit: 4,
    bonusSpeed: 0.45,
    startWeapon: "oak_shortbow",
    startSubweapon: "hunter_arrows",
  },
  reaver: {
    id: "reaver",
    name: "Crimson Reaver",
    role: "Blood Warlock",
    passiveName: "Sanguine Thirst",
    passiveDesc: "Every 3rd melee strike unleashes a Sanguine Wave that bursts on impact into a Blood Splash AoE with Bleed, leeching 6% max HP (4% in PvP). Blood Magic: spends HP if out of MP.",
    growthDesc: "Level-Up: +14 HP, +1 ATK (2/3 lvs), +1 DEF (2/3 lvs), +0 MP, +0% CRIT.",
    dashName: "Bloodstep",
    dashDesc: "Phase-dash in crimson mist, slashing foes in your path (90% ATK) and healing 3 HP per hit.",
    bonusHp: 16,
    bonusMp: -5,
    bonusAtk: 1,
    bonusDef: 1,
    bonusCrit: 0,
    bonusSpeed: 0.25,
    startWeapon: "reaver_scythe",
    startSubweapon: "reaver_chalice_common",
  },
};


export const CLASS_DEFAULT_LOADOUTS: Record<HeroClassId, string[]> = {
  mage: ["arcane_beam", "chain_lightning", "mana_shield", "meteor_strike"],
  gilded: ["iron_bastion", "valiant_charge", "sovereign_grace", "sacred_tempest"],
  ranger: ["arrow_volley", "piercing_shot", "battle_rally", "siege_barrage"],
  reaver: ["sanguine_reap", "crimson_vortex", "pact_of_the_chalice", "crimson_eclipse"],
};

export const DEFAULT_LOADOUT: string[] = CLASS_DEFAULT_LOADOUTS.gilded;

