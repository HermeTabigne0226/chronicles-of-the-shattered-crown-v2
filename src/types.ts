export type HeroClassId = "gilded" | "mage" | "ranger" | "reaver";

export interface HeroClassDef {
  id: HeroClassId;
  name: string;
  role: string;
  attackType: "melee" | "ranged";
  passiveName: string;
  passiveDesc: string;
  dashName: string;
  dashDesc: string;
  skillName: string;
  skillDesc: string;
  skillCost: number;
  baseHp: number;
  baseMp: number;
  baseAtk: number;
  baseDef: number;
  baseCrit: number;
  baseSpeed: number;
  accentColor: string;
  accentHex: number;
}

export interface SpellSlotDef {
  id: string;
  name: string;
  mpCost: number;
  cooldownMs: number;
  color: string;
  colorHex: number;
  icon: string;
  desc: string;
}

export interface SpellCooldownState {
  id: string;
  name: string;
  mpCost: number;
  color: string;
  icon: string;
  remainingMs: number;
  maxMs: number;
}

export type RarityId = "common" | "uncommon" | "rare" | "unique" | "legendary";
export type EquipSlot = "weapon" | "armor" | "ring";

export interface EquipItem {
  uid: string;
  name: string;
  slot: EquipSlot;
  rarity: RarityId;
  atk: number;
  def: number;
  maxHp: number;
  crit: number;
  sellValue: number;
}

export interface EquipmentState {
  weapon: EquipItem | null;
  armor: EquipItem | null;
  ring: EquipItem | null;
}

export interface ActiveBuffs {
  shieldHp: number;
  defBonusUntil: number;
  atkBuffUntil: number;
  speedBuffUntil: number;
}

export interface ShopOffer {
  id: string;
  label: string;
  desc: string;
  cost: number;
  kind: "hp_potion" | "mp_potion" | "mystery_gear";
}

export type HudModalMode = "none" | "inventory" | "shop" | "menu";

export interface PlayerStats {
  hp: number;
  maxHp: number;
  mp: number;
  maxMp: number;
  xp: number;
  xpToNext: number;
  level: number;
  gold: number;
  attackDamage: number;
  defense: number;
  critChance: number;
  speed: number;
  potions: number;
  manaPotions: number;
}

export interface SkillCooldowns {
  dashRemaining: number;
  dashMax: number;
}

export interface DungeonRoom {
  id: number;
  x: number;
  y: number;
  w: number;
  h: number;
  cx: number;
  cy: number;
}

export interface DungeonPropSpawn {
  kind: "chest" | "torch" | "barrel" | "shrine" | "merchant";
  tx: number;
  ty: number;
}

export type DungeonEnemyKind = "slime" | "bat" | "skeleton" | "goblin" | "goblin_king";

export interface DungeonEnemySpawn {
  kind: DungeonEnemyKind;
  tx: number;
  ty: number;
  isBoss: boolean;
}

export interface ActInfo {
  id: number;
  name: string;
  floorTileIdx: number;
  isBossFloor: boolean;
}

export interface DungeonFloorData {
  floor: number;
  act: ActInfo;
  grid: number[][];
  explored: boolean[][];
  visible: boolean[][];
  rooms: DungeonRoom[];
  playerStart: { tx: number; ty: number };
  stairsPos: { tx: number; ty: number };
  props: DungeonPropSpawn[];
  enemies: DungeonEnemySpawn[];
}

export interface BossHudState {
  name: string;
  hp: number;
  maxHp: number;
}

export interface MinimapData {
  width: number;
  height: number;
  grid: number[][];
  explored: boolean[][];
  visible: boolean[][];
  playerTx: number;
  playerTy: number;
  stairsPos: { tx: number; ty: number };
  chests: Array<{ tx: number; ty: number }>;
  shrines: Array<{ tx: number; ty: number }>;
  merchants: Array<{ tx: number; ty: number }>;
  enemies: Array<{ tx: number; ty: number; isBoss: boolean }>;
}

export interface HudSnapshot {
  heroClass: HeroClassId;
  floor: number;
  actName: string;
  floorCleared: boolean;
  stats: PlayerStats;
  cooldowns: SkillCooldowns;
  spells: SpellCooldownState[];
  equipment: EquipmentState;
  bag: EquipItem[];
  buffs: Array<{ label: string; remainingSec: number; color: string }>;
  enemiesAlive: number;
  interactHint: string | null;
  boss: BossHudState | null;
  minimap: MinimapData;
  modalMode: HudModalMode;
  shopOffers: ShopOffer[];
  muted: boolean;
  isDead: boolean;
}

export const GAME_EVENTS = {
  HUD_UPDATE: "game:hud-update",
  HUD_VISIBILITY: "game:hud-visibility",
  EQUIP_ITEM: "game:equip-item",
  SELL_ITEM: "game:sell-item",
  BUY_OFFER: "game:buy-offer",
  OPEN_INVENTORY: "game:open-inventory",
  OPEN_MENU: "game:open-menu",
  CLOSE_MODAL: "game:close-modal",
  TOGGLE_MUTE: "game:toggle-mute",
  TOUCH_MOVE: "game:touch-move",
  TOUCH_ATTACK_START: "game:touch-attack-start",
  TOUCH_ATTACK_END: "game:touch-attack-end",
  TOUCH_DASH: "game:touch-dash",
  TOUCH_SPELL: "game:touch-spell",
  TOUCH_POTION_HP: "game:touch-potion-hp",
  TOUCH_POTION_MP: "game:touch-potion-mp",
  TOUCH_INTERACT: "game:touch-interact",
  TOUCH_MODE_CHANGED: "game:touch-mode-changed",
  PLAYER_RESPAWN: "game:player-respawn",
  RETURN_MENU: "game:return-menu",
} as const;
