import type { EquipItem, EquipSlot, RarityId } from "../types";

export const RARITIES: Record<RarityId, { label: string; color: string; hex: number; mult: number }> = {
  common: { label: "Common", color: "#9ca3af", hex: 0x9ca3af, mult: 1.0 },
  uncommon: { label: "Uncommon", color: "#38bdf8", hex: 0x38bdf8, mult: 1.3 },
  rare: { label: "Rare", color: "#3b82f6", hex: 0x3b82f6, mult: 1.65 },
  unique: { label: "Unique", color: "#a855f7", hex: 0xa855f7, mult: 2.05 },
  legendary: { label: "Legendary", color: "#facc15", hex: 0xfacc15, mult: 2.6 },
};

const SLOT_NAMES: Record<EquipSlot, string[]> = {
  weapon: ["Runed Blade", "Astral Wand", "Briar Bow", "Blood Scythe", "Shattered Claymore"],
  armor: ["Templar Plate", "Woven Robe", "Sylvan Coat", "Dread Mail", "Aegis Brigandine"],
  ring: ["Signet of Embers", "Astral Band", "Gale Ring", "Crimson Loop", "Crown Shard Ring"],
};

let nextItemId = 1;

function rollRarity(floor: number, source: "enemy" | "chest" | "boss" | "shop"): RarityId {
  const roll = Math.random() * 100 + floor * 2.5;
  if (source === "boss") {
    if (roll > 102) return "legendary";
    if (roll > 75) return "unique";
    return "rare";
  }
  if (source === "chest" || source === "shop") {
    if (roll > 98) return "legendary";
    if (roll > 78) return "unique";
    if (roll > 50) return "rare";
    return "uncommon";
  }
  if (roll > 105) return "legendary";
  if (roll > 90) return "unique";
  if (roll > 68) return "rare";
  if (roll > 38) return "uncommon";
  return "common";
}

export function rollEquipment(floor: number, source: "enemy" | "chest" | "boss" | "shop"): EquipItem {
  const slots: EquipSlot[] = ["weapon", "armor", "ring"];
  const slot = slots[Math.floor(Math.random() * slots.length)];
  const rarity = rollRarity(floor, source);
  const rMeta = RARITIES[rarity];
  const power = (1 + (floor - 1) * 0.28) * rMeta.mult;

  const baseName = SLOT_NAMES[slot][Math.floor(Math.random() * SLOT_NAMES[slot].length)];
  const name = `${rMeta.label} ${baseName}`;

  let atk = 0;
  let def = 0;
  let maxHp = 0;
  let crit = 0;

  if (slot === "weapon") {
    atk = Math.max(2, Math.round(3.5 * power));
    crit = rarity === "rare" || rarity === "unique" || rarity === "legendary" ? Math.round(2 * rMeta.mult) : 0;
  } else if (slot === "armor") {
    def = Math.max(1, Math.round(1.8 * power));
    maxHp = Math.max(8, Math.round(12 * power));
  } else {
    atk = Math.max(1, Math.round(1.6 * power));
    crit = Math.max(2, Math.round(2.5 * rMeta.mult));
    maxHp = Math.max(4, Math.round(6 * power));
  }

  const sellValue = Math.round((15 + floor * 6) * rMeta.mult);

  return {
    uid: `item_${nextItemId++}`,
    name,
    slot,
    rarity,
    atk,
    def,
    maxHp,
    crit,
    sellValue,
  };
}
