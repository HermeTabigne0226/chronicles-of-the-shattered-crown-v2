// Thin re-export barrel — all data definitions live in typed src/data/*.ts modules
export { GAME_VERSION, HERO_PATCH_NOTES, PATCH_NOTES } from "./patchNotes.ts";
export { DIFFICULTIES, HERO_CLASSES, CLASS_DEFAULT_LOADOUTS, DEFAULT_LOADOUT } from "./classes.ts";
export {
  ACTS,
  META_UPGRADES,
  SOUL_FORGE_UPGRADES,
  LORE_CODEX,
  NPC_ENCOUNTERS,
  SHRINE_ENCOUNTERS,
} from "./acts.ts";
export { SPELLS } from "./spells.ts";
export { RELICS, ELITE_AFFIXES } from "./relics.ts";
export {
  RARITIES,
  RARITY_PRICES,
  SCROLL_IDS,
  createScaledScroll,
  getItemPrice,
  ITEMS,
  rollEquipmentByFloor,
  EQUIPMENT_SETS,
} from "./items.ts";
export { ENEMIES } from "./enemies.ts";
