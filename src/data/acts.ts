import type { ActConfig, LoreCodexEntry, MetaUpgradeConfig, NpcEncounterConfig, ShrineEncounterConfig, SoulForgeUpgradeConfig } from "./types.ts";

export const ACTS: ActConfig[] = [
  {
    id: 1,
    name: "Act I: The Goblin Catacombs",
    floors: [1, 2, 3, 4],
    floorTileIdx: 0, // top-left slate stone
    accentTileIdx: 1, // top-right mossy cobble
    bossFloor: 4,
    bossId: "royal_goblin",
    shardIndex: 0,
  },
  {
    id: 2,
    name: "Act II: The Sunken Foundry",
    floors: [5, 6, 7, 8],
    floorTileIdx: 1, // mossy cobble
    accentTileIdx: 0,
    bossFloor: 8,
    bossId: "foundry_executioner",
    shardIndex: 1,
  },
  {
    id: 3,
    name: "Act III: The Abyssal Sanctum",
    floors: [9, 10, 11, 12],
    floorTileIdx: 3, // ornate sanctum marble
    accentTileIdx: 0,
    bossFloor: 12,
    bossId: "void_king",
    shardIndex: 2,
  },
  {
    id: 4,
    name: "Act IV: The Mirror Sanctum",
    floors: [13, 14, 15, 16],
    tileSheet: "act4_tiles",
    floorTileIdx: 3, // ornate mirror sanctum obsidian
    accentTileIdx: 0,
    bossFloor: 16,
    bossId: "mirror_self",
    shardIndex: 3,
  },
];


export const META_UPGRADES: MetaUpgradeConfig[] = [
  {
    id: "vitality",
    name: "Sanctum Vigor",
    desc: "+8 Starting Max HP per rank",
    baseCost: 2,
    maxRank: 5,
  },
  {
    id: "might",
    name: "Templar Edge",
    desc: "+2 Starting ATK per rank",
    baseCost: 3,
    maxRank: 4,
  },
  {
    id: "arcane",
    name: "Astral Wellspring",
    desc: "+6 Starting Max MP per rank",
    baseCost: 2,
    maxRank: 4,
  },
  {
    id: "provisions",
    name: "Quartermaster Pack",
    desc: "+1 Starting Crimson Vial per rank",
    baseCost: 3,
    maxRank: 3,
  },
];

export const SOUL_FORGE_UPGRADES: SoulForgeUpgradeConfig[] = [
  {
    id: "relic_pouch",
    name: "Reliquary Pouch",
    desc: "Start each run with 1 random passive Relic.",
    baseCost: 6,
    stepCost: 0,
    maxRank: 1,
  },
  {
    id: "gold_reserve",
    name: "Merchant's Coffer",
    desc: "+35 Starting Gold per rank.",
    baseCost: 3,
    stepCost: 2,
    maxRank: 3,
  },
  {
    id: "forge_mastery",
    name: "Runic Hammer",
    desc: "-20% Anvil Temper cost per rank.",
    baseCost: 4,
    stepCost: 3,
    maxRank: 2,
  },
  {
    id: "scholar_tome",
    name: "Veteran's Oath",
    desc: "+12% XP gain per rank (+1 Skill Pt at Lv 1 at Rank 2).",
    baseCost: 5,
    stepCost: 4,
    maxRank: 2,
  },
];

export const LORE_CODEX: LoreCodexEntry[] = [
  {
    id: "crown",
    title: "The Shattered Crown",
    text: "Forged by the First Kings of Aethelgard, the Crown bound the Hollow King beneath the earth. When it broke into three shards, his shadow seeped upward into the Sunken Foundry.",
  },
  {
    id: "grak",
    title: "King Grak's Bargain",
    text: "Grak was once a mere tunnel-scavenger until he found the First Shard gleaming in the catacombs. Its warmth drove his tribe into a frenzy—and drew the Paladin Order's wrath.",
  },
  {
    id: "aurelius",
    title: "The Gilded Warden",
    text: "Sir Aurelius led the first expedition to reclaim the Crown. He recovered the Second Shard, only to hear Malakor's whispers in the dark. He sealed the Foundry from within.",
  },
  {
    id: "malakor",
    title: "Malakor, the Hollow King",
    text: "Neither living nor truly dead, Malakor feeds on broken oaths. Only a champion bearing all three shards can shatter his obsidian staff and end the long winter.",
  },
];

export const NPC_ENCOUNTERS: Record<string, NpcEncounterConfig> = {
  monk: {
    speaker: "Brother Galen",
    role: "Sanctum Monk",
    sprite: "monk_idle",
    codexId: "crown",
    lines: [
      "Peace be with you, traveler. The catacombs grow colder with each floor, yet the Sanctum's flame still answers a hero's oath.",
    ],
    choices: [
      { label: "Receive Blessing", desc: "Full HP & MP Restore", icon: "assets/generated/skill_sovereign_grace.png", effect: "full_heal" },
      { label: "Ask for Provisions", desc: "+1 Crimson Vial & +1 Azure Vial", icon: "assets/generated/npc_icons/provisions.png", effect: "gift_potions" },
      { label: "Expand Satchel", desc: "+1 Max Inventory Slot", icon: "assets/generated/npc_icons/expand_satchel.png", effect: "upgrade_inventory" },
    ],
  },
  rogue: {
    speaker: "Lyra of the Red Cloak",
    role: "Shadow Scout",
    sprite: "rogue_idle",
    codexId: "grak",
    lines: [
      "Keep your wits sharp. King Grak hoards the First Shard down below—and Goblin Slingers guard every junction. Need supplies?",
    ],
    choices: [
      { label: "Scroll of Valor", desc: "+2 Permanent ATK (25 Gold)", icon: "assets/generated/npc_icons/scroll_of_valor.png", effect: "buy_scroll", cost: 25 },
      { label: "Astral Meditation", desc: "+1 MP Regen / tick & +15 XP", icon: "assets/generated/npc_icons/shadow_step_training.png", effect: "mana_regen_boost" },
      { label: "Expand Satchel", desc: "+1 Max Inventory Slot", icon: "assets/generated/npc_icons/expand_satchel.png", effect: "upgrade_inventory" },
    ],
  },
  robot: {
    speaker: "Unit-09 'Chronicle'",
    role: "Foundry Automaton",
    sprite: "robot_idle",
    codexId: "aurelius",
    lines: [
      "CALIBRATING... Sir Aurelius ordered this foundry sealed 3,650 days ago. Clockwork Sentinels still patrol these halls, bound by the Second Shard.",
    ],
    choices: [
      { label: "Overclock Weapon", desc: "+3 Permanent ATK for this run (20 Gold)", icon: "assets/generated/npc_icons/overclock_weapon.png", effect: "buy_atk", cost: 20 },
      { label: "Thruster Calibration", desc: "-0.15s Dash Cooldown & +1 Azure Vial", icon: "assets/generated/npc_icons/thruster_calibration.png", effect: "dash_cd_discount" },
      { label: "Expand Satchel", desc: "+1 Max Inventory Slot", icon: "assets/generated/npc_icons/expand_satchel.png", effect: "upgrade_inventory" },
    ],
  },
  pirate: {
    speaker: "Captain Vane",
    role: "Abyssal Quartermaster",
    sprite: "pirate_idle",
    codexId: "malakor",
    lines: [
      "Even smuggler tunnels end at Malakor's door. If you're marching into the Abyssal Sanctum, take what steel you can carry.",
    ],
    choices: [
      { label: "Buy Gilded Aegis", desc: "+7 DEF, +12 Max HP Shield (40 Gold)", icon: "assets/spritecook-inventory-icons/shield.png", effect: "buy_aegis", cost: 40 },
      { label: "Share a Toast", desc: "Restore +18 HP & +10 MP", icon: "assets/spritecook-inventory-icons/bread.png", effect: "small_heal" },
      { label: "Expand Satchel", desc: "+1 Max Inventory Slot", icon: "assets/generated/npc_icons/expand_satchel.png", effect: "upgrade_inventory" },
    ],
  },
};

export const SHRINE_ENCOUNTERS: Record<string, ShrineEncounterConfig> = {
  blood: {
    id: "blood",
    title: "Shrine of Blood",
    role: "Ancient Shrine",
    desc: "A crimson orb burns atop the altar. Sacrifice vitality for brutal combat power?",
    choices: [
      { label: "Blood Offering", desc: "Offer 25% Current HP -> +3 ATK, +4% CRIT & Random Vial", icon: "assets/generated/npc_icons/blood_offering.png", effect: "shrine_blood_atk" },
      { label: "Claim Relic", desc: "Offer 35 Gold -> +1 Random Relic", icon: "assets/spritecook-inventory-icons/ring.png", effect: "shrine_relic", cost: 35 },
      { label: "Leave Untouched", desc: "Exit without altering the altar", icon: "assets/generated/npc_icons/shrine_leave.png", effect: "none" },
    ],
  },
  sanctum: {
    id: "sanctum",
    title: "Shrine of Magic",
    role: "Ancient Shrine",
    desc: "A radiant cyan orb hums with arcane resonance above this forgotten stone altar.",
    choices: [
      { label: "Pray for Wisdom", desc: "+1 Skill Point & +15 XP", icon: "assets/generated/skill_mana_shield.png", effect: "shrine_skill_pt" },
      { label: "Drink Arcane Light", desc: "Full HP/MP, +8 Max MP & Random Vial", icon: "assets/spritecook-inventory-icons/mana_potion.png", effect: "shrine_mp" },
      { label: "Swiftness & Mana Blessing", desc: "+1 MP Regen / tick & -0.45s Dash CD", icon: "assets/generated/skill_void_rift.png", effect: "shrine_mana_regen" },
      { label: "Claim Relic Blessing", desc: "+1 Random Relic (30 Gold)", icon: "assets/spritecook-inventory-icons/ring.png", effect: "shrine_relic", cost: 30 },
    ],
  },
  aegis: {
    id: "aegis",
    title: "Shrine of Aegis",
    role: "Ancient Shrine",
    desc: "A consecrated golden orb shields the sanctum, radiating bastion fortitude.",
    choices: [
      { label: "Claim Ward Blessing", desc: "+3 DEF, +12 Max HP & Random Vial", icon: "assets/generated/npc_icons/aegis_ward_blessing.png", effect: "shrine_aegis_def" },
      { label: "Sacred Protection", desc: "+1 Random Relic (30 Gold)", icon: "assets/generated/npc_icons/aegis_sacred_protection.png", effect: "shrine_relic", cost: 30 },
      { label: "Leave Untouched", desc: "Exit without altering the altar", icon: "assets/generated/npc_icons/shrine_leave.png", effect: "none" },
    ],
  },
};

