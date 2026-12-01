export type HeroClassId = "mage" | "gilded" | "ranger" | "reaver";

export type RarityId = "common" | "uncommon" | "rare" | "unique" | "legendary";

export interface PatchNoteIcon {
  src: string;
  label: string;
}

export interface PatchNoteEntry {
  version: string;
  title: string;
  icons?: PatchNoteIcon[];
  notes: string[];
}

export interface DifficultyConfig {
  id: string;
  name: string;
  hpMult: number;
  atkMult: number;
  shardBonus: number;
}

export interface HeroClassConfig {
  id: HeroClassId;
  name: string;
  role: string;
  passiveName: string;
  passiveDesc: string;
  growthDesc: string;
  dashName: string;
  dashDesc: string;
  bonusHp: number;
  bonusMp: number;
  bonusAtk: number;
  bonusDef: number;
  bonusCrit: number;
  bonusSpeed: number;
  startWeapon: string;
  startSubweapon: string;
}

export interface ActConfig {
  id: number;
  name: string;
  floors: number[];
  tileSheet?: string;
  floorTileIdx: number;
  accentTileIdx: number;
  bossFloor: number;
  bossId: string;
  shardIndex: number;
}

export interface SpellConfig {
  id: string;
  name: string;
  heroClass: HeroClassId;
  slot: number;
  hotkey: string;
  isUltimate?: boolean;
  legacy?: boolean;
  maxRank: number;
  reqLevels: number[];
  icon: string;
  type: string;
  mpCost: number;
  hpCostPct?: number;
  cooldowns: number[];
  mults?: number[];
  flats?: number[];
  radii?: number[];
  stuns?: number[];
  durations?: number[];
  duration?: number;
  range?: number;
  radius?: number;
  speed?: number;
  color: string;
  desc: string;
  [key: string]: unknown;
}

export interface RelicConfig {
  id: string;
  name: string;
  color: string;
  classes?: HeroClassId[];
  desc: string;
}

export interface EliteAffixConfig {
  id: string;
  label: string;
  color: string;
  hpMult?: number;
  atkMult?: number;
  defBonus?: number;
  speedMult?: number;
  desc: string;
}

export interface RarityConfig {
  id: RarityId;
  label: string;
  color: string;
  bg: string;
}

export interface ItemConfig {
  id: string;
  name: string;
  type: string;
  slot?: string;
  rarity?: RarityId;
  tier?: number;
  subType?: string;
  weaponType?: string;
  heroClass?: HeroClassId;
  setId?: string;
  icon: string;
  atk?: number;
  def?: number;
  crit?: number;
  maxHp?: number;
  maxMp?: number;
  speed?: number;
  healHp?: number;
  healMp?: number;
  buffAtk?: number;
  buffDef?: number;
  buffHpRegen?: number;
  buffMpRegen?: number;
  buffSpeed?: number;
  buffCrit?: number;
  price?: number;
  upgradeLv?: number;
  desc: string;
  [key: string]: unknown;
}

export interface EquipmentSetBonus {
  count: number;
  atk?: number;
  def?: number;
  crit?: number;
  maxHp?: number;
  maxMp?: number;
  speed?: number;
  passiveId?: string;
  label: string;
}

export interface EquipmentSetConfig {
  name: string;
  color: string;
  bonuses: EquipmentSetBonus[];
}

export interface EnemyConfig {
  id: string;
  name: string;
  bossTitle?: string;
  bossAccent?: string;
  bossQuote?: string;
  bossTraits?: string[];
  sprite: string;
  walkSprite?: string;
  attackSprite?: string;
  comboSprite?: string;
  channelSprite?: string;
  dashSprite?: string;
  sheetFw?: number;
  sheetFh?: number;
  drawScale?: number;
  sheetYOffset?: number;
  hp: number;
  atk: number;
  def: number;
  xp: number;
  gold: number;
  speed: number;
  attackCd: number;
  rangedCd?: number;
  skillCd?: number;
  bossSkillDesc?: string;
  isSheet?: boolean;
  isBoss?: boolean;
  isMirrorBoss?: boolean;
  ranged?: boolean;
  shardIndex?: number;
  lore?: string;
  [key: string]: unknown;
}

export interface MetaUpgradeConfig {
  id: string;
  name: string;
  desc: string;
  baseCost: number;
  maxRank: number;
}

export interface SoulForgeUpgradeConfig {
  id: string;
  name: string;
  desc: string;
  baseCost: number;
  stepCost: number;
  maxRank: number;
}

export interface LoreCodexEntry {
  id: string;
  title: string;
  text: string;
}

export interface EncounterChoice {
  label: string;
  desc: string;
  icon: string;
  effect: string;
  cost?: number;
}

export interface NpcEncounterConfig {
  speaker: string;
  role: string;
  sprite: string;
  codexId: string;
  lines: string[];
  choices: EncounterChoice[];
}

export interface ShrineEncounterConfig {
  id: string;
  title: string;
  role: string;
  desc: string;
  choices: EncounterChoice[];
}
