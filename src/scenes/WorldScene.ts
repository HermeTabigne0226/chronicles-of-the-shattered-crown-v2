import Phaser from "phaser";
import { bgm, sfx } from "../audio/sound";
import { HERO_CLASSES } from "../data/classes";
import { RARITIES, rollEquipment } from "../data/items";
import { CLASS_SPELLS } from "../data/spells";
import { computeFOV, generateDungeonFloor, MAP_H, MAP_W, TILE, TILE_SIZE } from "../dungeon/generator";
import {
  GAME_EVENTS,
  type ActiveBuffs,
  type BossHudState,
  type DungeonEnemyKind,
  type DungeonFloorData,
  type EquipItem,
  type EquipmentState,
  type HeroClassDef,
  type HeroClassId,
  type HudModalMode,
  type HudSnapshot,
  type PlayerStats,
  type ShopOffer,
  type SpellCooldownState,
} from "../types";

interface EnemyData {
  kind: DungeonEnemyKind;
  name: string;
  isBoss: boolean;
  hp: number;
  maxHp: number;
  speed: number;
  damage: number;
  attackRange: number;
  aggroRange: number;
  xpReward: number;
  goldReward: number;
  attackCooldownUntil: number;
  knockbackUntil: number;
  stunnedUntil: number;
  wanderTarget: Phaser.Math.Vector2;
  nextWanderAt: number;
  hpBarBg: Phaser.GameObjects.Rectangle;
  hpBarFill: Phaser.GameObjects.Rectangle;
}

interface ChestEntity {
  tx: number;
  ty: number;
  sprite: Phaser.Physics.Arcade.Image;
  opened: boolean;
}

interface ShrineEntity {
  tx: number;
  ty: number;
  sprite: Phaser.Physics.Arcade.Image;
  glow: Phaser.GameObjects.Arc;
  used: boolean;
}

interface MerchantEntity {
  tx: number;
  ty: number;
  sprite: Phaser.Physics.Arcade.Image;
  glow: Phaser.GameObjects.Arc;
}

interface LootDropEntity {
  tx: number;
  ty: number;
  item: EquipItem;
  orb: Phaser.GameObjects.Arc;
  ring: Phaser.GameObjects.Arc;
}

interface PropEntity {
  tx: number;
  ty: number;
  sprite: Phaser.GameObjects.Image;
  glow?: Phaser.GameObjects.Arc;
}

interface ProjectileData {
  damage: number;
  piercing: boolean;
  bouncesLeft: number;
  leechPct: number;
  aoeRadius: number;
  tint: number;
  hitTargets: Set<Phaser.Physics.Arcade.Sprite>;
}

interface BaseHeroProgress {
  maxHp: number;
  maxMp: number;
  atk: number;
  def: number;
  crit: number;
  speed: number;
}

const WORLD_W = MAP_W * TILE_SIZE;
const WORLD_H = MAP_H * TILE_SIZE;

const DASH_COOLDOWN_MS = 2000;
const DASH_DURATION_MS = 180;
const ATTACK_COOLDOWN_MS = 330;
const MAX_BAG_SIZE = 12;

export class WorldScene extends Phaser.Scene {
  private heroClassId: HeroClassId = "gilded";
  private heroDef!: HeroClassDef;

  private floorData!: DungeonFloorData;
  private floorContainer!: Phaser.GameObjects.Container;
  private tileImages: Phaser.GameObjects.Image[][] = [];
  private stairsSprite: Phaser.GameObjects.Image | null = null;

  private player!: Phaser.Physics.Arcade.Sprite;
  private walls!: Phaser.Physics.Arcade.StaticGroup;
  private propColliders!: Phaser.Physics.Arcade.StaticGroup;
  private enemies!: Phaser.Physics.Arcade.Group;
  private playerProjectiles!: Phaser.Physics.Arcade.Group;
  private enemyProjectiles!: Phaser.Physics.Arcade.Group;

  private chests: ChestEntity[] = [];
  private shrines: ShrineEntity[] = [];
  private merchants: MerchantEntity[] = [];
  private lootDrops: LootDropEntity[] = [];
  private visibleProps: PropEntity[] = [];

  private baseProgress!: BaseHeroProgress;
  private stats!: PlayerStats;
  private equipment: EquipmentState = { weapon: null, armor: null, ring: null };
  private bag: EquipItem[] = [];
  private buffs: ActiveBuffs = {
    shieldHp: 0,
    defBonusUntil: 0,
    atkBuffUntil: 0,
    speedBuffUntil: 0,
  };
  private spellReadyAt: [number, number, number, number] = [0, 0, 0, 0];

  private modalMode: HudModalMode = "none";
  private shopOffers: ShopOffer[] = [];

  private attackComboCount = 0;
  private isDead = false;
  private isAttacking = false;
  private isDashing = false;
  private facing = new Phaser.Math.Vector2(1, 0);
  private touchMove = new Phaser.Math.Vector2(0, 0);
  private touchAttacking = false;
  private touchUiActive = false;
  private lastFovTile = { tx: -1, ty: -1 };

  private nextAttackAt = 0;
  private nextDashAt = 0;
  private dashEndsAt = 0;
  private invulnUntil = 0;
  private hurtUntil = 0;
  private nextHudEmitAt = 0;
  private interactHint: string | null = null;

  private cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
  private keys!: {
    up: Phaser.Input.Keyboard.Key;
    down: Phaser.Input.Keyboard.Key;
    left: Phaser.Input.Keyboard.Key;
    right: Phaser.Input.Keyboard.Key;
    attack: Phaser.Input.Keyboard.Key;
    dash: Phaser.Input.Keyboard.Key;
    spell1: Phaser.Input.Keyboard.Key;
    spell2: Phaser.Input.Keyboard.Key;
    spell3: Phaser.Input.Keyboard.Key;
    spell4: Phaser.Input.Keyboard.Key;
    spellQ: Phaser.Input.Keyboard.Key;
    hpPotion: Phaser.Input.Keyboard.Key;
    mpPotion: Phaser.Input.Keyboard.Key;
    interact: Phaser.Input.Keyboard.Key;
    inv: Phaser.Input.Keyboard.Key;
    tab: Phaser.Input.Keyboard.Key;
    mute: Phaser.Input.Keyboard.Key;
    respawn: Phaser.Input.Keyboard.Key;
    esc: Phaser.Input.Keyboard.Key;
  };

  constructor() {
    super({ key: "WorldScene" });
  }

  init(data?: { heroClass?: HeroClassId }): void {
    this.heroClassId = data?.heroClass ?? "gilded";
    this.heroDef = HERO_CLASSES[this.heroClassId];
  }

  create(): void {
    this.resetRunState();

    this.physics.world.setBounds(0, 0, WORLD_W, WORLD_H);
    this.cameras.main.setBounds(0, 0, WORLD_W, WORLD_H);
    this.cameras.main.setBackgroundColor("#06080d");
    this.updateCameraZoom();

    const onResize = () => this.updateCameraZoom();
    this.scale.on("resize", onResize);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", onResize);
      this.game.events.emit(GAME_EVENTS.HUD_VISIBILITY, false);
    });

    this.floorContainer = this.add.container(0, 0);
    this.walls = this.physics.add.staticGroup();
    this.propColliders = this.physics.add.staticGroup();
    this.enemies = this.physics.add.group();
    this.playerProjectiles = this.physics.add.group();
    this.enemyProjectiles = this.physics.add.group();

    this.createPlayer();
    this.setupInputs();
    this.setupCollisions();
    this.setupHudEventListeners();

    this.cameras.main.startFollow(this.player, true, 0.14, 0.14);
    this.game.events.emit(GAME_EVENTS.HUD_VISIBILITY, true);

    this.loadFloor(1);
  }

  private updateCameraZoom(): void {
    const w = this.scale.width;
    const h = this.scale.height;
    const zoom = Phaser.Math.Clamp(Math.min(w / 500, h / 280), 1.35, 2.25);
    this.cameras.main.setZoom(zoom);
  }

  update(time: number, delta: number): void {
    const dt = delta / 1000;

    if (Phaser.Input.Keyboard.JustDown(this.keys.mute)) {
      sfx.toggleMute();
      this.emitHud(true);
    }

    if (this.isDead) {
      if (Phaser.Input.Keyboard.JustDown(this.keys.respawn)) {
        this.restartRun();
      } else if (Phaser.Input.Keyboard.JustDown(this.keys.esc)) {
        bgm.play("menu");
        this.game.events.emit(GAME_EVENTS.HUD_VISIBILITY, false);
        this.scene.start("MenuScene");
        return;
      }
      if (time >= this.nextHudEmitAt) {
        this.emitHud(false);
        this.nextHudEmitAt = time + 120;
      }
      return;
    }

    if (Phaser.Input.Keyboard.JustDown(this.keys.inv) || Phaser.Input.Keyboard.JustDown(this.keys.tab)) {
      this.modalMode = this.modalMode === "inventory" ? "none" : "inventory";
      this.emitHud(true);
    }
    if (Phaser.Input.Keyboard.JustDown(this.keys.esc) && this.modalMode !== "none") {
      this.modalMode = "none";
      this.emitHud(true);
    }

    if (this.modalMode !== "none") {
      (this.player.body as Phaser.Physics.Arcade.Body).setVelocity(0, 0);
      return;
    }

    if (this.stats.mp < this.stats.maxMp) {
      this.stats.mp = Math.min(this.stats.maxMp, this.stats.mp + 3.8 * dt);
    }

    this.recomputeDerivedStats(time);
    this.handlePlayerMovement(time);
    this.handlePlayerActions(time);
    this.updateFovIfMoved();
    this.updateEnemies(time);
    this.updateInteractHint();

    if (time >= this.nextHudEmitAt) {
      this.emitHud(false);
      this.nextHudEmitAt = time + 90;
    }
  }

  private resetRunState(): void {
    const d = this.heroDef;
    this.baseProgress = {
      maxHp: d.baseHp,
      maxMp: d.baseMp,
      atk: d.baseAtk,
      def: d.baseDef,
      crit: d.baseCrit,
      speed: d.baseSpeed,
    };
    this.equipment = { weapon: null, armor: null, ring: null };
    this.bag = [];
    this.buffs = { shieldHp: 0, defBonusUntil: 0, atkBuffUntil: 0, speedBuffUntil: 0 };
    this.spellReadyAt = [0, 0, 0, 0];
    this.modalMode = "none";

    this.stats = {
      hp: d.baseHp,
      maxHp: d.baseHp,
      mp: d.baseMp,
      maxMp: d.baseMp,
      xp: 0,
      xpToNext: 100,
      level: 1,
      gold: 25,
      attackDamage: d.baseAtk,
      defense: d.baseDef,
      critChance: d.baseCrit,
      speed: d.baseSpeed,
      potions: 3,
      manaPotions: 2,
    };

    this.attackComboCount = 0;
    this.isDead = false;
    this.isAttacking = false;
    this.isDashing = false;
    this.facing.set(1, 0);
    this.nextAttackAt = 0;
    this.nextDashAt = 0;
    this.dashEndsAt = 0;
    this.invulnUntil = 0;
    this.hurtUntil = 0;
    this.interactHint = null;
  }

  private recomputeDerivedStats(time: number): void {
    const eq = [this.equipment.weapon, this.equipment.armor, this.equipment.ring];
    let bonusHp = 0;
    let bonusAtk = 0;
    let bonusDef = 0;
    let bonusCrit = 0;

    for (const item of eq) {
      if (!item) continue;
      bonusHp += item.maxHp;
      bonusAtk += item.atk;
      bonusDef += item.def;
      bonusCrit += item.crit;
    }

    const atkMult = time < this.buffs.atkBuffUntil ? 1.25 : 1;
    const speedMult = time < this.buffs.speedBuffUntil ? 1.3 : 1;
    const defBuff = time < this.buffs.defBonusUntil ? 10 : 0;

    this.stats.maxHp = this.baseProgress.maxHp + bonusHp;
    this.stats.maxMp = this.baseProgress.maxMp;
    this.stats.hp = Math.min(this.stats.hp, this.stats.maxHp);
    this.stats.attackDamage = Math.round((this.baseProgress.atk + bonusAtk) * atkMult);
    this.stats.defense = this.baseProgress.def + bonusDef + defBuff;
    this.stats.critChance = this.baseProgress.crit + bonusCrit;
    this.stats.speed = Math.round(this.baseProgress.speed * speedMult);
  }

  private createPlayer(): void {
    this.player = this.physics.add.sprite(0, 0, `${this.heroClassId}_idle`);
    this.player.setCollideWorldBounds(true);

    const body = this.player.body as Phaser.Physics.Arcade.Body;
    if (this.heroClassId === "gilded") {
      this.player.setScale(0.34);
      body.setSize(60, 60);
      body.setOffset(71, 86);
    } else {
      this.player.setScale(0.5);
      body.setSize(40, 44);
      body.setOffset(44, 52);
    }

    this.player.play(`${this.heroClassId}-idle`);
    this.player.on("animationcomplete", (anim: Phaser.Animations.Animation) => {
      if (anim.key.endsWith("-attack") || anim.key.endsWith("-dash")) {
        this.isAttacking = false;
      }
    });
  }

  private setupInputs(): void {
    const kb = this.input.keyboard;
    if (!kb) return;

    this.cursors = kb.createCursorKeys();
    this.keys = {
      up: kb.addKey(Phaser.Input.Keyboard.KeyCodes.W),
      down: kb.addKey(Phaser.Input.Keyboard.KeyCodes.S),
      left: kb.addKey(Phaser.Input.Keyboard.KeyCodes.A),
      right: kb.addKey(Phaser.Input.Keyboard.KeyCodes.D),
      attack: kb.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE),
      dash: kb.addKey(Phaser.Input.Keyboard.KeyCodes.SHIFT),
      spell1: kb.addKey(Phaser.Input.Keyboard.KeyCodes.ONE),
      spell2: kb.addKey(Phaser.Input.Keyboard.KeyCodes.TWO),
      spell3: kb.addKey(Phaser.Input.Keyboard.KeyCodes.THREE),
      spell4: kb.addKey(Phaser.Input.Keyboard.KeyCodes.FOUR),
      spellQ: kb.addKey(Phaser.Input.Keyboard.KeyCodes.Q),
      hpPotion: kb.addKey(Phaser.Input.Keyboard.KeyCodes.H),
      mpPotion: kb.addKey(Phaser.Input.Keyboard.KeyCodes.G),
      interact: kb.addKey(Phaser.Input.Keyboard.KeyCodes.E),
      inv: kb.addKey(Phaser.Input.Keyboard.KeyCodes.I),
      tab: kb.addKey(Phaser.Input.Keyboard.KeyCodes.TAB),
      mute: kb.addKey(Phaser.Input.Keyboard.KeyCodes.M),
      respawn: kb.addKey(Phaser.Input.Keyboard.KeyCodes.R),
      esc: kb.addKey(Phaser.Input.Keyboard.KeyCodes.ESC),
    };

    kb.addCapture([Phaser.Input.Keyboard.KeyCodes.TAB]);

    this.input.on("pointerdown", (pointer: Phaser.Input.Pointer) => {
      sfx.unlock();
      if (this.touchUiActive) return;
      if (pointer.leftButtonDown() && !this.isDead && this.modalMode === "none") {
        const worldPt = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
        const dir = new Phaser.Math.Vector2(worldPt.x - this.player.x, worldPt.y - this.player.y);
        if (dir.lengthSq() > 1) {
          this.facing.copy(dir.normalize());
          this.player.setFlipX(this.facing.x < 0);
        }
        this.performBasicAttack(this.time.now);
      }
    });
  }

  private setupHudEventListeners(): void {
    const onEquip = (uid: string) => this.equipFromBag(uid);
    const onSell = (uid: string) => this.sellFromBag(uid);
    const onBuy = (offerId: string) => this.buyShopOffer(offerId);
    const onOpenInv = () => {
      if (this.isDead) return;
      this.modalMode = this.modalMode === "inventory" ? "none" : "inventory";
      this.emitHud(true);
    };
    const onOpenMenu = () => {
      if (this.isDead) return;
      this.modalMode = this.modalMode === "menu" ? "none" : "menu";
      this.emitHud(true);
    };
    const onCloseModal = () => {
      this.modalMode = "none";
      this.emitHud(true);
    };
    const onToggleMute = () => {
      sfx.toggleMute();
      this.emitHud(true);
    };
    const onTouchMove = (vec: { x: number; y: number }) => {
      this.touchMove.set(vec.x, vec.y);
    };
    const onTouchAttackStart = () => {
      this.touchAttacking = true;
      if (this.modalMode === "none" && !this.isDead) {
        this.performBasicAttack(this.time.now);
      }
    };
    const onTouchAttackEnd = () => {
      this.touchAttacking = false;
    };
    const onTouchDash = () => {
      if (this.modalMode === "none" && !this.isDead) this.performClassDash(this.time.now);
    };
    const onTouchSpell = (slotIdx: number) => {
      if (this.modalMode === "none" && !this.isDead) this.castSpellSlot(slotIdx, this.time.now);
    };
    const onTouchHp = () => {
      if (this.modalMode === "none" && !this.isDead) this.useHpPotion();
    };
    const onTouchMp = () => {
      if (this.modalMode === "none" && !this.isDead) this.useMpPotion();
    };
    const onTouchInteract = () => {
      if (this.modalMode === "none" && !this.isDead) this.handleInteract();
    };
    const onTouchModeChanged = (active: boolean) => {
      this.touchUiActive = active;
      if (!active) {
        this.touchMove.set(0, 0);
        this.touchAttacking = false;
      }
    };
    const onRespawn = () => {
      this.restartRun();
    };
    const onReturnMenu = () => {
      bgm.play("menu");
      this.game.events.emit(GAME_EVENTS.HUD_VISIBILITY, false);
      this.scene.start("MenuScene");
    };

    this.game.events.on(GAME_EVENTS.EQUIP_ITEM, onEquip);
    this.game.events.on(GAME_EVENTS.SELL_ITEM, onSell);
    this.game.events.on(GAME_EVENTS.BUY_OFFER, onBuy);
    this.game.events.on(GAME_EVENTS.OPEN_INVENTORY, onOpenInv);
    this.game.events.on(GAME_EVENTS.OPEN_MENU, onOpenMenu);
    this.game.events.on(GAME_EVENTS.CLOSE_MODAL, onCloseModal);
    this.game.events.on(GAME_EVENTS.TOGGLE_MUTE, onToggleMute);
    this.game.events.on(GAME_EVENTS.TOUCH_MOVE, onTouchMove);
    this.game.events.on(GAME_EVENTS.TOUCH_ATTACK_START, onTouchAttackStart);
    this.game.events.on(GAME_EVENTS.TOUCH_ATTACK_END, onTouchAttackEnd);
    this.game.events.on(GAME_EVENTS.TOUCH_DASH, onTouchDash);
    this.game.events.on(GAME_EVENTS.TOUCH_SPELL, onTouchSpell);
    this.game.events.on(GAME_EVENTS.TOUCH_POTION_HP, onTouchHp);
    this.game.events.on(GAME_EVENTS.TOUCH_POTION_MP, onTouchMp);
    this.game.events.on(GAME_EVENTS.TOUCH_INTERACT, onTouchInteract);
    this.game.events.on(GAME_EVENTS.TOUCH_MODE_CHANGED, onTouchModeChanged);
    this.game.events.on(GAME_EVENTS.PLAYER_RESPAWN, onRespawn);
    this.game.events.on(GAME_EVENTS.RETURN_MENU, onReturnMenu);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.game.events.off(GAME_EVENTS.EQUIP_ITEM, onEquip);
      this.game.events.off(GAME_EVENTS.SELL_ITEM, onSell);
      this.game.events.off(GAME_EVENTS.BUY_OFFER, onBuy);
      this.game.events.off(GAME_EVENTS.OPEN_INVENTORY, onOpenInv);
      this.game.events.off(GAME_EVENTS.OPEN_MENU, onOpenMenu);
      this.game.events.off(GAME_EVENTS.CLOSE_MODAL, onCloseModal);
      this.game.events.off(GAME_EVENTS.TOGGLE_MUTE, onToggleMute);
      this.game.events.off(GAME_EVENTS.TOUCH_MOVE, onTouchMove);
      this.game.events.off(GAME_EVENTS.TOUCH_ATTACK_START, onTouchAttackStart);
      this.game.events.off(GAME_EVENTS.TOUCH_ATTACK_END, onTouchAttackEnd);
      this.game.events.off(GAME_EVENTS.TOUCH_DASH, onTouchDash);
      this.game.events.off(GAME_EVENTS.TOUCH_SPELL, onTouchSpell);
      this.game.events.off(GAME_EVENTS.TOUCH_POTION_HP, onTouchHp);
      this.game.events.off(GAME_EVENTS.TOUCH_POTION_MP, onTouchMp);
      this.game.events.off(GAME_EVENTS.TOUCH_INTERACT, onTouchInteract);
      this.game.events.off(GAME_EVENTS.TOUCH_MODE_CHANGED, onTouchModeChanged);
      this.game.events.off(GAME_EVENTS.PLAYER_RESPAWN, onRespawn);
      this.game.events.off(GAME_EVENTS.RETURN_MENU, onReturnMenu);
    });
  }

  private setupCollisions(): void {
    this.physics.add.collider(this.player, this.walls);
    this.physics.add.collider(this.player, this.propColliders);
    this.physics.add.collider(this.enemies, this.walls);
    this.physics.add.collider(this.enemies, this.propColliders);
    this.physics.add.collider(this.enemies, this.enemies);

    this.physics.add.collider(this.playerProjectiles, this.walls, (projObj) => {
      const proj = projObj as Phaser.Physics.Arcade.Image;
      const data = proj.getData("proj") as ProjectileData | undefined;
      if (!data) {
        proj.destroy();
        return;
      }
      if (data.bouncesLeft > 0) {
        data.bouncesLeft -= 1;
        this.spawnBurst(proj.x, proj.y, data.tint, 4);
      } else {
        this.spawnBurst(proj.x, proj.y, data.tint, 6);
        proj.destroy();
      }
    });

    this.physics.add.overlap(this.playerProjectiles, this.enemies, (projObj, enemyObj) => {
      const proj = projObj as Phaser.Physics.Arcade.Image;
      const enemy = enemyObj as Phaser.Physics.Arcade.Sprite;
      const data = proj.getData("proj") as ProjectileData | undefined;
      if (!data || !proj.active || !enemy.active) return;
      if (data.hitTargets.has(enemy)) return;
      data.hitTargets.add(enemy);

      this.damageEnemy(enemy, data.damage, 150, this.time.now);

      if (data.aoeRadius > 0) {
        this.triggerBloodSplash(proj.x, proj.y, data.aoeRadius, Math.round(data.damage * 0.65), data.leechPct);
      } else if (data.leechPct > 0) {
        this.healPlayer(Math.max(1, Math.round(this.stats.maxHp * data.leechPct)));
      }

      if (!data.piercing) {
        this.spawnBurst(proj.x, proj.y, data.tint, 6);
        proj.destroy();
      }
    });

    this.physics.add.collider(this.enemyProjectiles, this.walls, (projObj) => {
      const proj = projObj as Phaser.Physics.Arcade.Image;
      this.spawnBurst(proj.x, proj.y, 0xf87171, 5);
      proj.destroy();
    });

    this.physics.add.overlap(this.enemyProjectiles, this.player, (projObj) => {
      const proj = projObj as Phaser.Physics.Arcade.Image;
      const dmg = (proj.getData("dmg") as number) || 12;
      if (!proj.active) return;
      this.damagePlayer(dmg, proj.x, proj.y, this.time.now);
      proj.destroy();
    });
  }

  private clearFloorEntities(): void {
    this.floorContainer.removeAll(true);
    this.walls.clear(true, true);
    this.propColliders.clear(true, true);
    this.playerProjectiles.clear(true, true);
    this.enemyProjectiles.clear(true, true);

    const enemyList = this.enemies.getChildren() as Phaser.Physics.Arcade.Sprite[];
    for (const e of [...enemyList]) {
      const data = e.getData("enemy") as EnemyData | undefined;
      data?.hpBarBg.destroy();
      data?.hpBarFill.destroy();
      e.destroy();
    }

    for (const l of this.lootDrops) {
      l.orb.destroy();
      l.ring.destroy();
    }

    this.chests = [];
    this.shrines = [];
    this.merchants = [];
    this.lootDrops = [];
    this.visibleProps = [];
    this.tileImages = [];
    this.stairsSprite = null;
    this.lastFovTile = { tx: -1, ty: -1 };
  }

  private loadFloor(floorNum: number): void {
    this.clearFloorEntities();
    this.floorData = generateDungeonFloor(floorNum);
    this.refreshShopOffers(floorNum);

    const floorFrame = this.floorData.act.floorTileIdx;
    for (let y = 0; y < MAP_H; y++) {
      const row: Phaser.GameObjects.Image[] = [];
      for (let x = 0; x < MAP_W; x++) {
        const wx = x * TILE_SIZE + TILE_SIZE / 2;
        const wy = y * TILE_SIZE + TILE_SIZE / 2;
        const tile = this.floorData.grid[y][x];
        const frame = tile === TILE.WALL ? 2 : floorFrame;
        const img = this.add.image(wx, wy, "dungeon_tiles", frame).setDisplaySize(TILE_SIZE, TILE_SIZE);
        img.setDepth(0).setVisible(false);
        this.floorContainer.add(img);
        row.push(img);

        if (tile === TILE.WALL) {
          const wallBody = this.walls.create(wx, wy, "dungeon_tiles", 2) as Phaser.Physics.Arcade.Image;
          wallBody.setDisplaySize(TILE_SIZE, TILE_SIZE).setVisible(false).refreshBody();
        } else if (tile === TILE.STAIRS) {
          this.stairsSprite = this.add
            .image(wx, wy, "exit_stairs")
            .setDisplaySize(TILE_SIZE, TILE_SIZE)
            .setDepth(2)
            .setVisible(false);
          this.floorContainer.add(this.stairsSprite);
        }
      }
      this.tileImages.push(row);
    }

    for (const p of this.floorData.props) {
      const wx = p.tx * TILE_SIZE + TILE_SIZE / 2;
      const wy = p.ty * TILE_SIZE + TILE_SIZE / 2;

      if (p.kind === "chest") {
        const chestImg = this.propColliders.create(wx, wy, "chest_closed") as Phaser.Physics.Arcade.Image;
        chestImg.setScale(0.11).refreshBody();
        const b = chestImg.body as Phaser.Physics.Arcade.StaticBody;
        b.setSize(22, 18).setOffset(chestImg.displayWidth / 2 - 11, chestImg.displayHeight / 2 - 6);
        chestImg.setDepth(wy).setVisible(false);
        this.chests.push({ tx: p.tx, ty: p.ty, sprite: chestImg, opened: false });
      } else if (p.kind === "shrine") {
        const shrineImg = this.propColliders.create(wx, wy, "shrine_magic") as Phaser.Physics.Arcade.Image;
        shrineImg.setScale(0.24).refreshBody();
        const b = shrineImg.body as Phaser.Physics.Arcade.StaticBody;
        b.setSize(22, 20).setOffset(shrineImg.displayWidth / 2 - 11, shrineImg.displayHeight / 2 - 8);
        shrineImg.setDepth(wy).setVisible(false);
        const glow = this.add
          .circle(wx, wy, 26, 0x38bdf8, 0.2)
          .setDepth(2)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setVisible(false);
        this.floorContainer.add(glow);
        this.shrines.push({ tx: p.tx, ty: p.ty, sprite: shrineImg, glow, used: false });
      } else if (p.kind === "merchant") {
        const merchImg = this.propColliders.create(wx, wy, "barrel") as Phaser.Physics.Arcade.Image;
        merchImg.setScale(0.12).setTint(0xfde047).refreshBody();
        const b = merchImg.body as Phaser.Physics.Arcade.StaticBody;
        b.setSize(20, 20).setOffset(merchImg.displayWidth / 2 - 10, merchImg.displayHeight / 2 - 8);
        merchImg.setDepth(wy).setVisible(false);
        const glow = this.add
          .circle(wx, wy, 24, 0x4ade80, 0.22)
          .setDepth(2)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setVisible(false);
        this.floorContainer.add(glow);
        this.merchants.push({ tx: p.tx, ty: p.ty, sprite: merchImg, glow });
      } else if (p.kind === "barrel") {
        const barrelImg = this.propColliders.create(wx, wy, "barrel") as Phaser.Physics.Arcade.Image;
        barrelImg.setScale(0.1).refreshBody();
        const b = barrelImg.body as Phaser.Physics.Arcade.StaticBody;
        b.setSize(18, 18).setOffset(barrelImg.displayWidth / 2 - 9, barrelImg.displayHeight / 2 - 7);
        barrelImg.setDepth(wy).setVisible(false);
        this.visibleProps.push({ tx: p.tx, ty: p.ty, sprite: barrelImg });
      } else if (p.kind === "torch") {
        const torchImg = this.add.image(wx, wy - 4, "torch_stand").setScale(0.11).setDepth(wy).setVisible(false);
        const glow = this.add
          .circle(wx, wy - 10, 44, 0xffa438, 0.16)
          .setDepth(3)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setVisible(false);
        this.tweens.add({
          targets: glow,
          scale: { from: 0.9, to: 1.12 },
          alpha: { from: 0.12, to: 0.22 },
          duration: 420 + Math.floor(Math.random() * 200),
          yoyo: true,
          repeat: -1,
        });
        this.floorContainer.add([torchImg, glow]);
        this.visibleProps.push({ tx: p.tx, ty: p.ty, sprite: torchImg, glow });
      }
    }

    for (const sp of this.floorData.enemies) {
      this.spawnDungeonEnemy(sp.kind, sp.tx, sp.ty, floorNum, sp.isBoss);
    }

    const px = this.floorData.playerStart.tx * TILE_SIZE + TILE_SIZE / 2;
    const py = this.floorData.playerStart.ty * TILE_SIZE + TILE_SIZE / 2;
    this.player.setPosition(px, py);
    this.player.setDepth(py);
    (this.player.body as Phaser.Physics.Arcade.Body).setVelocity(0, 0);

    this.updateFovIfMoved(true);
    if (this.floorData.act.isBossFloor) {
      sfx.play("boss");
    }
    this.showBanner(`${this.floorData.act.name.toUpperCase()} — FLOOR ${floorNum}`);
    this.emitHud(true);
  }

  private refreshShopOffers(floorNum: number): void {
    this.shopOffers = [
      { id: "buy_hp", label: "Crimson Vial (+45% HP)", desc: "+1 Health Potion [H]", cost: 30, kind: "hp_potion" },
      { id: "buy_mp", label: "Astral Vial (+55% MP)", desc: "+1 Mana Potion [G]", cost: 25, kind: "mp_potion" },
      {
        id: "buy_gear",
        label: `Floor ${floorNum} Mystery Relic Gear`,
        desc: "Uncommon–Legendary Equipment",
        cost: 75 + floorNum * 15,
        kind: "mystery_gear",
      },
    ];
  }

  private spawnDungeonEnemy(
    kind: DungeonEnemyKind,
    tx: number,
    ty: number,
    floorNum: number,
    isBoss: boolean
  ): void {
    const wx = tx * TILE_SIZE + TILE_SIZE / 2;
    const wy = ty * TILE_SIZE + TILE_SIZE / 2;
    const isGoblinSheet = kind === "goblin" || kind === "goblin_king";

    const sprite = this.enemies.create(wx, wy, isGoblinSheet ? "goblin_idle" : kind) as Phaser.Physics.Arcade.Sprite;
    sprite.setCollideWorldBounds(true);

    const body = sprite.body as Phaser.Physics.Arcade.Body;
    if (isBoss) {
      sprite.setScale(0.84).setTint(0xffd27d);
      body.setSize(40, 42).setOffset(20, 22);
      sprite.play("goblin-idle");
    } else if (kind === "goblin") {
      sprite.setScale(0.54);
      body.setSize(34, 38).setOffset(23, 24);
      sprite.play("goblin-idle");
    } else {
      sprite.setScale(0.14);
      body.setSize(140, 140).setOffset(58, 70);
      this.tweens.add({
        targets: sprite,
        scaleY: 0.155,
        scaleX: 0.128,
        duration: 420,
        yoyo: true,
        repeat: -1,
      });
    }

    const scale = 1 + (floorNum - 1) * 0.24;
    const baseHp = isBoss ? 290 : kind === "skeleton" ? 68 : kind === "goblin" ? 56 : kind === "bat" ? 38 : 42;
    const baseDmg = isBoss ? 18 : kind === "skeleton" ? 13 : kind === "goblin" ? 11 : 8;
    const baseSpeed = isBoss ? 86 : kind === "bat" ? 108 : kind === "goblin" ? 96 : kind === "skeleton" ? 84 : 74;

    const maxHp = Math.round(baseHp * scale);
    const barW = isBoss ? 52 : 28;
    const hpBarBg = this.add
      .rectangle(wx, wy - (isBoss ? 34 : 20), barW + 2, 5, 0x100c18)
      .setStrokeStyle(1, 0x3b314d)
      .setVisible(false);
    const hpBarFill = this.add
      .rectangle(wx - barW / 2, wy - (isBoss ? 34 : 20), barW, 3, isBoss ? 0xf59e0b : 0xef4444)
      .setOrigin(0, 0.5)
      .setVisible(false);

    const names: Record<DungeonEnemyKind, string> = {
      slime: "Cave Slime",
      bat: "Crypt Bat",
      skeleton: "Risen Skeleton",
      goblin: "Royal Goblin",
      goblin_king: "Royal Goblin King",
    };

    const data: EnemyData = {
      kind,
      name: names[kind],
      isBoss,
      hp: maxHp,
      maxHp,
      speed: baseSpeed,
      damage: Math.round(baseDmg * (1 + (floorNum - 1) * 0.14)),
      attackRange: isBoss ? 44 : 28,
      aggroRange: isBoss ? 260 : 200,
      xpReward: isBoss ? 160 : kind === "skeleton" ? 36 : kind === "goblin" ? 30 : 22,
      goldReward: isBoss ? 95 : kind === "skeleton" ? 16 : 10,
      attackCooldownUntil: 0,
      knockbackUntil: 0,
      stunnedUntil: 0,
      wanderTarget: new Phaser.Math.Vector2(wx, wy),
      nextWanderAt: 0,
      hpBarBg,
      hpBarFill,
    };

    sprite.setData("enemy", data);
    sprite.setDepth(wy).setVisible(false);
  }

  private updateFovIfMoved(force = false): void {
    const tx = Phaser.Math.Clamp(Math.floor(this.player.x / TILE_SIZE), 0, MAP_W - 1);
    const ty = Phaser.Math.Clamp(Math.floor(this.player.y / TILE_SIZE), 0, MAP_H - 1);
    if (!force && tx === this.lastFovTile.tx && ty === this.lastFovTile.ty) return;
    this.lastFovTile = { tx, ty };

    computeFOV(this.floorData.grid, this.floorData.explored, this.floorData.visible, tx, ty, 7);

    for (let y = 0; y < MAP_H; y++) {
      for (let x = 0; x < MAP_W; x++) {
        const img = this.tileImages[y][x];
        if (!this.floorData.explored[y][x]) {
          img.setVisible(false);
          continue;
        }
        img.setVisible(true);
        const isWall = this.floorData.grid[y][x] === TILE.WALL;
        if (this.floorData.visible[y][x]) {
          img.setTint(isWall ? 0x6c7285 : 0xffffff).setAlpha(1);
        } else {
          img.setTint(isWall ? 0x262936 : 0x4b5163).setAlpha(0.55);
        }
      }
    }

    if (this.stairsSprite) {
      const { tx: sx, ty: sy } = this.floorData.stairsPos;
      this.stairsSprite
        .setVisible(this.floorData.explored[sy][sx])
        .setAlpha(this.floorData.visible[sy][sx] ? 1 : 0.45);
    }

    for (const c of this.chests) {
      const exp = this.floorData.explored[c.ty]?.[c.tx] ?? false;
      const vis = this.floorData.visible[c.ty]?.[c.tx] ?? false;
      c.sprite.setVisible(exp).setAlpha(vis ? 1 : 0.45);
    }
    for (const s of this.shrines) {
      const exp = this.floorData.explored[s.ty]?.[s.tx] ?? false;
      const vis = this.floorData.visible[s.ty]?.[s.tx] ?? false;
      s.sprite.setVisible(exp).setAlpha(vis ? 1 : 0.45);
      s.glow.setVisible(vis && !s.used);
    }
    for (const m of this.merchants) {
      const exp = this.floorData.explored[m.ty]?.[m.tx] ?? false;
      const vis = this.floorData.visible[m.ty]?.[m.tx] ?? false;
      m.sprite.setVisible(exp).setAlpha(vis ? 1 : 0.45);
      m.glow.setVisible(vis);
    }
    for (const l of this.lootDrops) {
      const exp = this.floorData.explored[l.ty]?.[l.tx] ?? false;
      l.orb.setVisible(exp);
      l.ring.setVisible(exp);
    }
    for (const p of this.visibleProps) {
      const exp = this.floorData.explored[p.ty]?.[p.tx] ?? false;
      const vis = this.floorData.visible[p.ty]?.[p.tx] ?? false;
      p.sprite.setVisible(exp).setAlpha(vis ? 1 : 0.45);
      p.glow?.setVisible(vis);
    }
  }

  private handlePlayerMovement(time: number): void {
    const body = this.player.body as Phaser.Physics.Arcade.Body;

    if (this.isDashing) {
      if (time >= this.dashEndsAt) {
        this.isDashing = false;
      } else {
        this.player.setDepth(this.player.y);
        return;
      }
    }

    let vx = 0;
    let vy = 0;
    if (this.cursors.left.isDown || this.keys.left.isDown) vx -= 1;
    if (this.cursors.right.isDown || this.keys.right.isDown) vx += 1;
    if (this.cursors.up.isDown || this.keys.up.isDown) vy -= 1;
    if (this.cursors.down.isDown || this.keys.down.isDown) vy += 1;

    if (vx === 0 && vy === 0 && this.touchMove.lengthSq() > 0.008) {
      vx = this.touchMove.x;
      vy = this.touchMove.y;
    }

    if (vx !== 0 || vy !== 0) {
      const move = new Phaser.Math.Vector2(vx, vy).normalize();
      this.facing.copy(move);
      const speedScale = this.touchMove.lengthSq() > 0.008 && !this.cursors.left.isDown && !this.cursors.right.isDown && !this.cursors.up.isDown && !this.cursors.down.isDown && !this.keys.left.isDown && !this.keys.right.isDown && !this.keys.up.isDown && !this.keys.down.isDown
        ? Math.min(1, this.touchMove.length())
        : 1;
      body.setVelocity(move.x * this.stats.speed * speedScale, move.y * this.stats.speed * speedScale);
      if (Math.abs(vx) > 0.08) this.player.setFlipX(vx < 0);

      if (!this.isAttacking && time >= this.hurtUntil) {
        const walkKey = `${this.heroClassId}-walk`;
        if (this.player.anims.currentAnim?.key !== walkKey) this.player.play(walkKey);
      }
    } else {
      body.setVelocity(0, 0);
      if (!this.isAttacking && time >= this.hurtUntil) {
        const idleKey = `${this.heroClassId}-idle`;
        if (this.player.anims.currentAnim?.key !== idleKey) this.player.play(idleKey);
      }
    }

    this.player.setDepth(this.player.y);
  }

  private handlePlayerActions(time: number): void {
    if (this.touchAttacking || Phaser.Input.Keyboard.JustDown(this.keys.attack)) {
      this.performBasicAttack(time);
    }
    if (Phaser.Input.Keyboard.JustDown(this.keys.dash)) this.performClassDash(time);
    if (Phaser.Input.Keyboard.JustDown(this.keys.spell1) || Phaser.Input.Keyboard.JustDown(this.keys.spellQ)) {
      this.castSpellSlot(0, time);
    }
    if (Phaser.Input.Keyboard.JustDown(this.keys.spell2)) this.castSpellSlot(1, time);
    if (Phaser.Input.Keyboard.JustDown(this.keys.spell3)) this.castSpellSlot(2, time);
    if (Phaser.Input.Keyboard.JustDown(this.keys.spell4)) this.castSpellSlot(3, time);
    if (Phaser.Input.Keyboard.JustDown(this.keys.hpPotion)) this.useHpPotion();
    if (Phaser.Input.Keyboard.JustDown(this.keys.mpPotion)) this.useMpPotion();
    if (Phaser.Input.Keyboard.JustDown(this.keys.interact)) this.handleInteract();
  }

  private rollDamage(multiplier = 1): { amount: number; isCrit: boolean } {
    const isCrit = Math.random() * 100 < this.stats.critChance;
    const base = this.stats.attackDamage * multiplier + Phaser.Math.Between(-2, 3);
    return { amount: Math.max(1, Math.round(isCrit ? base * 1.65 : base)), isCrit };
  }

  private performBasicAttack(time: number): void {
    if (time < this.nextAttackAt || this.isDead) return;
    sfx.unlock();
    this.nextAttackAt = time + ATTACK_COOLDOWN_MS;
    this.isAttacking = true;
    this.player.play(`${this.heroClassId}-attack`, true);
    this.attackComboCount = (this.attackComboCount + 1) % 3;
    const isThird = this.attackComboCount === 0;

    if (this.heroClassId === "gilded" || this.heroClassId === "reaver") {
      sfx.play("slash");
      const angle = Math.atan2(this.facing.y, this.facing.x);
      if (this.heroClassId === "gilded") {
        this.playVfxImage(
          "melee_slash_gold",
          this.player.x + this.facing.x * 22,
          this.player.y + this.facing.y * 22,
          0.32,
          angle,
          0xffffff,
          160
        );
      } else {
        this.playVfxAnim(
          "vfx-crimson-slash",
          this.player.x + this.facing.x * 22,
          this.player.y + this.facing.y * 22,
          0.55,
          angle,
          0xffffff
        );
      }

      const enemies = this.enemies.getChildren() as Phaser.Physics.Arcade.Sprite[];
      for (const enemy of enemies) {
        if (!enemy.active) continue;
        const dx = enemy.x - this.player.x;
        const dy = enemy.y - this.player.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 64) continue;
        if (dist > 26 && (dx / dist) * this.facing.x + (dy / dist) * this.facing.y < 0.1) continue;

        const { amount, isCrit } = this.rollDamage(1);
        this.damageEnemy(enemy, amount, 180, time, isCrit);
        if (isCrit && this.heroClassId === "gilded") {
          this.nextDashAt = Math.max(time, this.nextDashAt - 500);
          for (let s = 0; s < 4; s++) {
            this.spellReadyAt[s] = Math.max(time, this.spellReadyAt[s] - 500);
          }
        }
      }

      if (this.heroClassId === "reaver" && isThird) {
        const dmg = Math.round(this.stats.attackDamage * 1.15);
        this.fireProjectile(this.facing, 340, dmg, 0xef4444, true, 0, 0.06, 46, "vfx_orb", 1.15);
      }
    } else if (this.heroClassId === "mage") {
      sfx.play("magic");
      const { amount } = this.rollDamage(isThird ? 1.2 : 1);
      this.fireProjectile(
        this.facing,
        360,
        amount,
        isThird ? 0xc084fc : 0x7dd3fc,
        isThird,
        0,
        0,
        0,
        "vfx_orb",
        isThird ? 1.25 : 0.8
      );
      if (isThird) this.stats.mp = Math.min(this.stats.maxMp, this.stats.mp + 2);
    } else if (this.heroClassId === "ranger") {
      sfx.play("arrow");
      const { amount } = this.rollDamage(isThird ? 1.2 : 1);
      this.fireProjectile(
        this.facing,
        450,
        amount,
        isThird ? 0x4ade80 : 0xffffff,
        isThird,
        0,
        0,
        0,
        "arrow_proj",
        isThird ? 0.95 : 0.8
      );
    }
  }

  private fireProjectile(
    dir: Phaser.Math.Vector2,
    speed: number,
    damage: number,
    tint: number,
    piercing: boolean,
    bouncesLeft: number,
    leechPct: number,
    aoeRadius: number,
    texture: string,
    scale: number
  ): void {
    const proj = this.playerProjectiles.create(
      this.player.x + dir.x * 16,
      this.player.y + dir.y * 16,
      texture
    ) as Phaser.Physics.Arcade.Image;
    proj.setScale(scale).setTint(tint).setDepth(this.player.y + 30);
    if (texture === "arrow_proj") proj.setRotation(Math.atan2(dir.y, dir.x));

    const body = proj.body as Phaser.Physics.Arcade.Body;
    body.setVelocity(dir.x * speed, dir.y * speed);
    if (bouncesLeft > 0) body.setBounce(1, 1);

    const pData: ProjectileData = {
      damage,
      piercing,
      bouncesLeft,
      leechPct,
      aoeRadius,
      tint,
      hitTargets: new Set(),
    };
    proj.setData("proj", pData);

    this.time.delayedCall(1500, () => {
      if (proj.active) proj.destroy();
    });
  }

  private performClassDash(time: number): void {
    if (time < this.nextDashAt || this.isDead) return;
    sfx.play("dash");
    this.nextDashAt = time + DASH_COOLDOWN_MS;
    this.isDashing = true;
    this.dashEndsAt = time + DASH_DURATION_MS;
    this.invulnUntil = Math.max(this.invulnUntil, time + DASH_DURATION_MS + 100);

    const body = this.player.body as Phaser.Physics.Arcade.Body;
    body.setVelocity(this.facing.x * 480, this.facing.y * 480);

    if (this.heroClassId === "gilded") {
      this.player.play("gilded-dash", true);
      this.time.delayedCall(90, () => {
        const enemies = this.enemies.getChildren() as Phaser.Physics.Arcade.Sprite[];
        for (const enemy of enemies) {
          if (!enemy.active) continue;
          if (Phaser.Math.Distance.Between(this.player.x, this.player.y, enemy.x, enemy.y) <= 58) {
            const data = enemy.getData("enemy") as EnemyData | undefined;
            if (data) data.stunnedUntil = this.time.now + 550;
            this.damageEnemy(enemy, this.stats.attackDamage + this.stats.defense, 220, this.time.now);
          }
        }
      });
    } else if (this.heroClassId === "mage") {
      this.triggerAoeRing(this.player.x, this.player.y, 70, Math.round(this.stats.attackDamage * 0.7), 0xa855f7);
    } else if (this.heroClassId === "ranger") {
      for (const offset of [-0.25, 0, 0.25]) {
        const v = this.facing.clone().rotate(offset);
        this.fireProjectile(v, 420, Math.round(this.stats.attackDamage * 0.8), 0x4ade80, false, 3, 0, 0, "arrow_proj", 0.85);
      }
    } else if (this.heroClassId === "reaver") {
      this.time.delayedCall(80, () => {
        let hits = 0;
        const enemies = this.enemies.getChildren() as Phaser.Physics.Arcade.Sprite[];
        for (const enemy of enemies) {
          if (!enemy.active) continue;
          if (Phaser.Math.Distance.Between(this.player.x, this.player.y, enemy.x, enemy.y) <= 60) {
            this.damageEnemy(enemy, Math.round(this.stats.attackDamage * 0.9), 180, this.time.now);
            hits++;
          }
        }
        if (hits > 0) this.healPlayer(hits * 3);
      });
    }

    for (let i = 0; i < 3; i++) {
      this.time.delayedCall(i * 45, () => {
        if (!this.player.active) return;
        const ghost = this.add
          .sprite(this.player.x, this.player.y, `${this.heroClassId}_walk`, 0)
          .setScale(this.player.scaleX, this.player.scaleY)
          .setFlipX(this.player.flipX)
          .setTint(this.heroDef.accentHex)
          .setAlpha(0.5)
          .setDepth(this.player.depth - 1);
        this.tweens.add({ targets: ghost, alpha: 0, duration: 180, onComplete: () => ghost.destroy() });
      });
    }
    this.emitHud(true);
  }

  private castSpellSlot(slotIdx: number, time: number): void {
    if (this.isDead || time < this.spellReadyAt[slotIdx]) return;
    const spell = CLASS_SPELLS[this.heroClassId][slotIdx];

    if (this.stats.mp >= spell.mpCost) {
      this.stats.mp -= spell.mpCost;
    } else if (this.heroClassId === "reaver" && this.stats.hp > spell.mpCost + 5) {
      this.stats.hp -= spell.mpCost;
      this.spawnFloatingText(this.player.x, this.player.y - 24, `-${spell.mpCost} HP`, "#f87171");
    } else {
      this.spawnFloatingText(this.player.x, this.player.y - 24, "LOW MP", "#60a5fa");
      return;
    }

    sfx.play("skill");
    this.spellReadyAt[slotIdx] = time + spell.cooldownMs;
    this.isAttacking = true;
    this.player.play(`${this.heroClassId}-attack`, true);

    switch (spell.id) {
      case "iron_bastion":
        this.buffs.defBonusUntil = time + 6000;
        this.playVfxImage("vfx_aegis_guard", this.player.x, this.player.y, 0.28, 0, 0xfacc15, 420);
        this.triggerAoeRing(this.player.x, this.player.y, 70, Math.round(this.stats.attackDamage * 0.75), spell.colorHex);
        this.spawnFloatingText(this.player.x, this.player.y - 28, "+10 DEF", spell.color);
        break;
      case "valiant_charge": {
        const body = this.player.body as Phaser.Physics.Arcade.Body;
        this.isDashing = true;
        this.dashEndsAt = time + 170;
        body.setVelocity(this.facing.x * 460, this.facing.y * 460);
        this.time.delayedCall(120, () => {
          this.playVfxImage("melee_slash_gold", this.player.x, this.player.y, 0.52, Math.atan2(this.facing.y, this.facing.x), 0xfb923c, 240);
          this.triggerAoeRing(this.player.x, this.player.y, 82, Math.round(this.stats.attackDamage * 1.55), spell.colorHex);
        });
        break;
      }
      case "sovereign_grace":
        this.healPlayer(Math.round(this.stats.maxHp * 0.3));
        this.playVfxImage("vfx_radiant_wave", this.player.x, this.player.y, 0.42, 0, 0x86efac, 360);
        this.triggerAoeRing(this.player.x, this.player.y, 75, Math.round(this.stats.attackDamage * 0.6), spell.colorHex);
        break;
      case "sacred_tempest":
        sfx.play("smite");
        this.playVfxImage("vfx_radiant_wave", this.player.x, this.player.y, 0.68, 0, 0xfde047, 420);
        this.triggerAoeRing(this.player.x, this.player.y, 125, Math.round(this.stats.attackDamage * 1.85), spell.colorHex);
        break;
      case "arcane_beam":
        this.fireProjectile(this.facing, 480, Math.round(this.stats.attackDamage * 1.45), spell.colorHex, true, 0, 0, 0, "vfx_orb", 1.25);
        break;
      case "chain_lightning":
        this.castChainLightning(Math.round(this.stats.attackDamage * 1.3), time);
        break;
      case "mana_shield":
        this.buffs.shieldHp = Math.round(this.stats.maxHp * 0.45);
        this.playVfxImage("vfx_aegis_guard", this.player.x, this.player.y, 0.3, 0, 0x818cf8, 450);
        this.spawnBurst(this.player.x, this.player.y, spell.colorHex, 14);
        this.spawnFloatingText(this.player.x, this.player.y - 28, `SHIELD +${this.buffs.shieldHp}`, spell.color);
        break;
      case "meteor_strike": {
        sfx.play("smite");
        const tx = this.player.x + this.facing.x * 110;
        const ty = this.player.y + this.facing.y * 110;
        this.playVfxAnim("vfx-fire-explosion", tx, ty, 2.2, 0, 0xffffff);
        this.triggerAoeRing(tx, ty, 118, Math.round(this.stats.attackDamage * 2.0), spell.colorHex);
        break;
      }
      case "arrow_volley":
        sfx.play("arrow");
        for (const offset of [-0.36, -0.18, 0, 0.18, 0.36]) {
          this.fireProjectile(this.facing.clone().rotate(offset), 460, Math.round(this.stats.attackDamage * 1.0), spell.colorHex, false, 0, 0, 0, "arrow_proj", 0.9);
        }
        break;
      case "piercing_shot":
        sfx.play("arrow");
        this.fireProjectile(this.facing, 560, Math.round(this.stats.attackDamage * 1.7), spell.colorHex, true, 0, 0, 0, "arrow_proj", 1.05);
        break;
      case "battle_rally":
        sfx.play("rallyHorn");
        this.buffs.atkBuffUntil = time + 6000;
        this.buffs.speedBuffUntil = time + 6000;
        this.playVfxAnim("vfx-power-aura", this.player.x, this.player.y, 0.56, 0, 0xa3e635);
        this.spawnBurst(this.player.x, this.player.y, spell.colorHex, 14);
        this.spawnFloatingText(this.player.x, this.player.y - 28, "+25% ATK / +30% SPD", spell.color);
        break;
      case "siege_barrage":
        sfx.play("arrow");
        for (let wave = 0; wave < 2; wave++) {
          this.time.delayedCall(wave * 170, () => {
            if (this.isDead) return;
            for (let i = -2; i <= 3; i++) {
              const offset = (i - 0.5) * 0.14;
              this.fireProjectile(this.facing.clone().rotate(offset), 470, Math.round(this.stats.attackDamage * 0.9), spell.colorHex, false, 0, 0, 0, "arrow_proj", 0.85);
            }
          });
        }
        break;
      case "sanguine_reap":
        this.playVfxAnim(
          "vfx-sanguine-reap",
          this.player.x + this.facing.x * 26,
          this.player.y + this.facing.y * 26,
          0.75,
          Math.atan2(this.facing.y, this.facing.x),
          0xffffff
        );
        this.triggerBloodSplash(this.player.x + this.facing.x * 26, this.player.y + this.facing.y * 26, 86, Math.round(this.stats.attackDamage * 1.5), 0.08);
        break;
      case "crimson_vortex":
        this.playVfxAnim("vfx-sanguine-reap", this.player.x, this.player.y, 1.05, 0, 0xf87171);
        this.triggerBloodSplash(this.player.x, this.player.y, 115, Math.round(this.stats.attackDamage * 1.5), 0.06);
        break;
      case "pact_of_the_chalice":
        sfx.play("rallyHorn");
        this.buffs.atkBuffUntil = time + 6000;
        this.buffs.speedBuffUntil = time + 6000;
        this.healPlayer(Math.round(this.stats.maxHp * 0.15));
        this.playVfxAnim("vfx-power-aura", this.player.x, this.player.y, 0.56, 0, 0xfb7185);
        this.spawnBurst(this.player.x, this.player.y, spell.colorHex, 14);
        break;
      case "crimson_eclipse":
        sfx.play("smite");
        this.playVfxAnim("vfx-sanguine-reap", this.player.x, this.player.y, 1.2, 0, 0xe11d48);
        for (let i = 0; i < 8; i++) {
          const ang = (i / 8) * Math.PI * 2;
          const dir = new Phaser.Math.Vector2(Math.cos(ang), Math.sin(ang));
          this.fireProjectile(dir, 330, Math.round(this.stats.attackDamage * 1.35), spell.colorHex, true, 0, 0.04, 38, "vfx_orb", 1.05);
        }
        break;
    }

    this.cameras.main.shake(90, 0.004);
    this.emitHud(true);
  }

  private castChainLightning(damage: number, time: number): void {
    const candidates = (this.enemies.getChildren() as Phaser.Physics.Arcade.Sprite[])
      .filter((e) => e.active && Phaser.Math.Distance.Between(this.player.x, this.player.y, e.x, e.y) <= 220)
      .sort(
        (a, b) =>
          Phaser.Math.Distance.Between(this.player.x, this.player.y, a.x, a.y) -
          Phaser.Math.Distance.Between(this.player.x, this.player.y, b.x, b.y)
      )
      .slice(0, 4);

    if (candidates.length === 0) {
      this.spawnBurst(this.player.x + this.facing.x * 40, this.player.y + this.facing.y * 40, 0x38bdf8, 8);
      return;
    }

    const bolt = this.add.graphics().setDepth(WORLD_H + 350);
    bolt.lineStyle(3, 0x7dd3fc, 0.95);
    let prevX = this.player.x;
    let prevY = this.player.y;
    for (const target of candidates) {
      bolt.lineBetween(prevX, prevY, target.x, target.y);
      prevX = target.x;
      prevY = target.y;
      this.playVfxAnim("vfx-chain-lightning", target.x, target.y, 0.48, 0, 0x7dd3fc);
      this.damageEnemy(target, damage, 140, time);
    }
    this.tweens.add({ targets: bolt, alpha: 0, duration: 220, onComplete: () => bolt.destroy() });
  }

  private triggerAoeRing(x: number, y: number, radius: number, damage: number, tint: number): void {
    const ring = this.add
      .image(x, y, "vfx_slash_ring")
      .setScale(0.25)
      .setTint(tint)
      .setDepth(y + 50)
      .setBlendMode(Phaser.BlendModes.ADD);
    this.tweens.add({
      targets: ring,
      scale: (radius * 2) / 128,
      alpha: 0,
      duration: 320,
      onComplete: () => ring.destroy(),
    });
    this.spawnBurst(x, y, tint, 14);

    const enemies = this.enemies.getChildren() as Phaser.Physics.Arcade.Sprite[];
    for (const enemy of enemies) {
      if (!enemy.active) continue;
      if (Phaser.Math.Distance.Between(x, y, enemy.x, enemy.y) <= radius) {
        this.damageEnemy(enemy, damage, 250, this.time.now);
      }
    }
  }

  private triggerBloodSplash(x: number, y: number, radius: number, damage: number, leechPct: number): void {
    this.triggerAoeRing(x, y, radius, damage, 0xef4444);
    this.healPlayer(Math.max(2, Math.round(this.stats.maxHp * leechPct)));
  }

  private useHpPotion(): void {
    if (this.isDead || this.stats.potions <= 0 || this.stats.hp >= this.stats.maxHp) return;
    sfx.play("potion");
    this.stats.potions -= 1;
    this.healPlayer(Math.round(this.stats.maxHp * 0.45));
    this.spawnBurst(this.player.x, this.player.y, 0x4ade80, 10);
    this.emitHud(true);
  }

  private useMpPotion(): void {
    if (this.isDead || this.stats.manaPotions <= 0 || this.stats.mp >= this.stats.maxMp) return;
    sfx.play("potion");
    this.stats.manaPotions -= 1;
    const gain = Math.round(this.stats.maxMp * 0.55);
    this.stats.mp = Math.min(this.stats.maxMp, this.stats.mp + gain);
    this.spawnFloatingText(this.player.x, this.player.y - 24, `+${gain} MP`, "#60a5fa");
    this.spawnBurst(this.player.x, this.player.y, 0x60a5fa, 10);
    this.emitHud(true);
  }

  private healPlayer(amount: number): void {
    const prev = this.stats.hp;
    this.stats.hp = Math.min(this.stats.maxHp, this.stats.hp + amount);
    const gained = Math.round(this.stats.hp - prev);
    if (gained > 0) {
      this.spawnFloatingText(this.player.x, this.player.y - 24, `+${gained}`, "#4ade80");
    }
  }

  private updateEnemies(time: number): void {
    const list = this.enemies.getChildren() as Phaser.Physics.Arcade.Sprite[];
    for (const enemy of list) {
      if (!enemy.active) continue;
      const data = enemy.getData("enemy") as EnemyData | undefined;
      if (!data) continue;

      const etx = Phaser.Math.Clamp(Math.floor(enemy.x / TILE_SIZE), 0, MAP_W - 1);
      const ety = Phaser.Math.Clamp(Math.floor(enemy.y / TILE_SIZE), 0, MAP_H - 1);
      const visible = Boolean(this.floorData.visible[ety]?.[etx]);

      enemy.setVisible(visible).setDepth(enemy.y);
      const barY = enemy.y - (data.isBoss ? 34 : 20);
      const barW = data.isBoss ? 52 : 28;
      data.hpBarBg.setPosition(enemy.x, barY).setDepth(enemy.y + 100).setVisible(visible);
      data.hpBarFill
        .setPosition(enemy.x - barW / 2, barY)
        .setSize(Math.max(0, barW * (data.hp / data.maxHp)), 3)
        .setDepth(enemy.y + 101)
        .setVisible(visible);

      const body = enemy.body as Phaser.Physics.Arcade.Body;
      if (time < data.stunnedUntil) {
        body.setVelocity(0, 0);
        continue;
      }
      if (time < data.knockbackUntil) continue;

      const dist = Phaser.Math.Distance.Between(enemy.x, enemy.y, this.player.x, this.player.y);
      const isGoblinSheet = data.kind === "goblin" || data.kind === "goblin_king";

      if (dist <= data.attackRange) {
        body.setVelocity(0, 0);
        if (isGoblinSheet) enemy.setFlipX(this.player.x < enemy.x);
        if (time >= data.attackCooldownUntil) {
          data.attackCooldownUntil = time + (data.isBoss ? 1200 : 1150);
          if (isGoblinSheet) enemy.play("goblin-attack", true);
          this.damagePlayer(data.damage, enemy.x, enemy.y, time);
        }
      } else if (visible && dist <= data.aggroRange) {
        const dir = new Phaser.Math.Vector2(this.player.x - enemy.x, this.player.y - enemy.y).normalize();
        body.setVelocity(dir.x * data.speed, dir.y * data.speed);
        if (isGoblinSheet) {
          enemy.setFlipX(dir.x < 0);
          if (enemy.anims.currentAnim?.key !== "goblin-walk") enemy.play("goblin-walk");
        }
        if (data.isBoss && time >= data.attackCooldownUntil && dist > 72) {
          data.attackCooldownUntil = time + 1900;
          for (const spread of [-0.22, 0, 0.22]) {
            const shotDir = dir.clone().rotate(spread);
            const bolt = this.enemyProjectiles.create(enemy.x, enemy.y, "vfx_orb") as Phaser.Physics.Arcade.Image;
            bolt.setScale(0.75).setTint(0xf87171).setDepth(enemy.y + 20);
            bolt.setData("dmg", Math.round(data.damage * 0.85));
            (bolt.body as Phaser.Physics.Arcade.Body).setVelocity(shotDir.x * 220, shotDir.y * 220);
            this.time.delayedCall(1800, () => {
              if (bolt.active) bolt.destroy();
            });
          }
        }
      } else {
        if (time >= data.nextWanderAt) {
          data.nextWanderAt = time + Phaser.Math.Between(1800, 3200);
          data.wanderTarget.set(
            Phaser.Math.Clamp(enemy.x + Phaser.Math.Between(-96, 96), TILE_SIZE * 2, WORLD_W - TILE_SIZE * 2),
            Phaser.Math.Clamp(enemy.y + Phaser.Math.Between(-96, 96), TILE_SIZE * 2, WORLD_H - TILE_SIZE * 2)
          );
        }
        const wDist = Phaser.Math.Distance.Between(enemy.x, enemy.y, data.wanderTarget.x, data.wanderTarget.y);
        if (wDist > 12) {
          const dir = new Phaser.Math.Vector2(data.wanderTarget.x - enemy.x, data.wanderTarget.y - enemy.y).normalize();
          body.setVelocity(dir.x * data.speed * 0.4, dir.y * data.speed * 0.4);
          if (isGoblinSheet) {
            enemy.setFlipX(dir.x < 0);
            if (enemy.anims.currentAnim?.key !== "goblin-walk") enemy.play("goblin-walk");
          }
        } else {
          body.setVelocity(0, 0);
          if (isGoblinSheet && enemy.anims.currentAnim?.key !== "goblin-idle") enemy.play("goblin-idle");
        }
      }
    }
  }

  private damageEnemy(
    enemy: Phaser.Physics.Arcade.Sprite,
    amount: number,
    knockbackSpeed: number,
    time: number,
    isCrit = false
  ): void {
    const data = enemy.getData("enemy") as EnemyData | undefined;
    if (!data || !enemy.active) return;

    sfx.play(isCrit ? "crit" : "hit");
    data.hp -= amount;
    data.knockbackUntil = time + 130;

    const kb = new Phaser.Math.Vector2(enemy.x - this.player.x, enemy.y - this.player.y).normalize();
    (enemy.body as Phaser.Physics.Arcade.Body).setVelocity(kb.x * knockbackSpeed, kb.y * knockbackSpeed);

    enemy.setTintFill(0xffffff);
    this.time.delayedCall(80, () => {
      if (enemy.active) {
        if (data.isBoss) enemy.setTint(0xffd27d);
        else enemy.clearTint();
      }
    });

    this.spawnFloatingText(enemy.x, enemy.y - 18, isCrit ? `${amount}!` : `${amount}`, isCrit ? "#fde047" : "#f8fafc");

    if (data.hp <= 0) {
      this.spawnBurst(enemy.x, enemy.y, data.isBoss ? 0xf59e0b : 0xef4444, data.isBoss ? 22 : 10);
      data.hpBarBg.destroy();
      data.hpBarFill.destroy();
      const dropX = enemy.x;
      const dropY = enemy.y;
      const wasBoss = data.isBoss;
      enemy.destroy();

      this.stats.gold += data.goldReward;
      this.grantXp(data.xpReward);

      if (wasBoss || Math.random() < 0.28) {
        this.spawnGroundLoot(dropX, dropY, rollEquipment(this.floorData.floor, wasBoss ? "boss" : "enemy"));
      }
      if (wasBoss) {
        this.showBanner("BOSS DEFEATED — STAIRS UNLOCKED!");
      }
      this.emitHud(true);
    }
  }

  private spawnGroundLoot(x: number, y: number, item: EquipItem): void {
    const r = RARITIES[item.rarity];
    const tx = Phaser.Math.Clamp(Math.floor(x / TILE_SIZE), 0, MAP_W - 1);
    const ty = Phaser.Math.Clamp(Math.floor(y / TILE_SIZE), 0, MAP_H - 1);
    const ring = this.add.circle(x, y, 11, r.hex, 0.25).setStrokeStyle(1, r.hex).setDepth(y - 1);
    const orb = this.add.circle(x, y, 5, r.hex, 0.95).setDepth(y);
    this.tweens.add({ targets: ring, scale: { from: 0.9, to: 1.25 }, duration: 600, yoyo: true, repeat: -1 });
    this.lootDrops.push({ tx, ty, item, orb, ring });
  }

  private grantXp(amount: number): void {
    this.stats.xp += amount;
    while (this.stats.xp >= this.stats.xpToNext) {
      this.stats.xp -= this.stats.xpToNext;
      this.stats.level += 1;
      this.stats.xpToNext = Math.round(this.stats.xpToNext * 1.35);
      this.baseProgress.maxHp += 12;
      this.baseProgress.maxMp += 6;
      this.baseProgress.atk += 2;
      this.baseProgress.def += 1;
      this.recomputeDerivedStats(this.time.now);
      this.stats.hp = this.stats.maxHp;
      this.stats.mp = this.stats.maxMp;
      sfx.play("levelUp");
      this.spawnFloatingText(this.player.x, this.player.y - 30, `LEVEL ${this.stats.level}!`, "#4ade80");
    }
  }

  private damagePlayer(amount: number, fromX: number, fromY: number, time: number): void {
    if (this.isDead || time < this.invulnUntil) return;
    this.invulnUntil = time + 650;
    this.hurtUntil = time + 200;

    let remaining = Math.max(1, amount - Math.floor(this.stats.defense * 0.6));
    if (this.buffs.shieldHp > 0) {
      const absorbed = Math.min(this.buffs.shieldHp, remaining);
      this.buffs.shieldHp -= absorbed;
      remaining -= absorbed;
      if (absorbed > 0) {
        this.spawnFloatingText(this.player.x, this.player.y - 26, `ABSORB ${absorbed}`, "#818cf8");
      }
    }

    if (remaining > 0) {
      sfx.play("hurt");
      this.stats.hp = Math.max(0, this.stats.hp - remaining);
      this.spawnFloatingText(this.player.x, this.player.y - 20, `-${remaining}`, "#f87171");
      this.cameras.main.shake(100, 0.006);
      this.player.setTint(0xf87171);
      this.time.delayedCall(140, () => {
        if (this.player.active) this.player.clearTint();
      });
    }

    const kb = new Phaser.Math.Vector2(this.player.x - fromX, this.player.y - fromY).normalize();
    (this.player.body as Phaser.Physics.Arcade.Body).setVelocity(kb.x * 160, kb.y * 160);

    if (this.stats.hp <= 0) {
      this.isDead = true;
      (this.player.body as Phaser.Physics.Arcade.Body).setVelocity(0, 0);
    }
    this.emitHud(true);
  }

  private isBossAlive(): boolean {
    const list = this.enemies.getChildren() as Phaser.Physics.Arcade.Sprite[];
    return list.some((e) => e.active && (e.getData("enemy") as EnemyData | undefined)?.isBoss);
  }

  private updateInteractHint(): void {
    for (const l of this.lootDrops) {
      if (Phaser.Math.Distance.Between(this.player.x, this.player.y, l.orb.x, l.orb.y) <= 34) {
        this.interactHint = `[E] Pick up ${l.item.name}`;
        return;
      }
    }
    for (const c of this.chests) {
      if (!c.opened && Phaser.Math.Distance.Between(this.player.x, this.player.y, c.sprite.x, c.sprite.y) <= 44) {
        this.interactHint = "[E] Open Treasure Chest";
        return;
      }
    }
    for (const s of this.shrines) {
      if (!s.used && Phaser.Math.Distance.Between(this.player.x, this.player.y, s.sprite.x, s.sprite.y) <= 44) {
        this.interactHint = "[E] Pray at Ancient Shrine";
        return;
      }
    }
    for (const m of this.merchants) {
      if (Phaser.Math.Distance.Between(this.player.x, this.player.y, m.sprite.x, m.sprite.y) <= 44) {
        this.interactHint = "[E] Trade with Dungeon Merchant";
        return;
      }
    }

    const sx = this.floorData.stairsPos.tx * TILE_SIZE + TILE_SIZE / 2;
    const sy = this.floorData.stairsPos.ty * TILE_SIZE + TILE_SIZE / 2;
    if (Phaser.Math.Distance.Between(this.player.x, this.player.y, sx, sy) <= 38) {
      this.interactHint =
        this.floorData.act.isBossFloor && this.isBossAlive()
          ? "Defeat Royal Goblin King to unlock stairs"
          : `[E] Descend to Floor ${this.floorData.floor + 1}`;
      return;
    }

    this.interactHint = null;
  }

  private handleInteract(): void {
    for (let i = 0; i < this.lootDrops.length; i++) {
      const l = this.lootDrops[i];
      if (Phaser.Math.Distance.Between(this.player.x, this.player.y, l.orb.x, l.orb.y) <= 34) {
        this.giveItemToPlayer(l.item);
        l.orb.destroy();
        l.ring.destroy();
        this.lootDrops.splice(i, 1);
        sfx.play("coin");
        this.emitHud(true);
        return;
      }
    }

    for (const c of this.chests) {
      if (!c.opened && Phaser.Math.Distance.Between(this.player.x, this.player.y, c.sprite.x, c.sprite.y) <= 44) {
        c.opened = true;
        c.sprite.setTexture("chest_open");
        const goldFound = 25 + this.floorData.floor * 12;
        this.stats.gold += goldFound;
        this.stats.potions += 1;
        this.spawnGroundLoot(c.sprite.x, c.sprite.y + 18, rollEquipment(this.floorData.floor, "chest"));
        sfx.play("coin");
        this.spawnBurst(c.sprite.x, c.sprite.y - 6, 0xfde047, 14);
        this.spawnFloatingText(c.sprite.x, c.sprite.y - 20, `+${goldFound}g  +1 Potion`, "#fde047");
        this.emitHud(true);
        return;
      }
    }

    for (const s of this.shrines) {
      if (!s.used && Phaser.Math.Distance.Between(this.player.x, this.player.y, s.sprite.x, s.sprite.y) <= 44) {
        s.used = true;
        s.sprite.setTexture("shrine_depleted");
        s.glow.setVisible(false);
        sfx.play("shrine");
        const roll = Math.floor(Math.random() * 4);
        if (roll === 0) {
          this.baseProgress.atk += 3;
          this.spawnFloatingText(s.sprite.x, s.sprite.y - 22, "SHRINE: +3 ATK!", "#38bdf8");
        } else if (roll === 1) {
          this.baseProgress.maxHp += 18;
          this.recomputeDerivedStats(this.time.now);
          this.stats.hp = Math.min(this.stats.maxHp, this.stats.hp + 18);
          this.spawnFloatingText(s.sprite.x, s.sprite.y - 22, "SHRINE: +18 MAX HP!", "#4ade80");
        } else if (roll === 2) {
          this.baseProgress.crit += 4;
          this.spawnFloatingText(s.sprite.x, s.sprite.y - 22, "SHRINE: +4% CRIT!", "#fde047");
        } else {
          this.stats.hp = this.stats.maxHp;
          this.stats.mp = this.stats.maxMp;
          this.stats.potions += 1;
          this.spawnFloatingText(s.sprite.x, s.sprite.y - 22, "SHRINE: FULL RESTORE + POTION!", "#c084fc");
        }
        this.recomputeDerivedStats(this.time.now);
        this.spawnBurst(s.sprite.x, s.sprite.y, 0x38bdf8, 16);
        this.emitHud(true);
        return;
      }
    }

    for (const m of this.merchants) {
      if (Phaser.Math.Distance.Between(this.player.x, this.player.y, m.sprite.x, m.sprite.y) <= 44) {
        this.modalMode = "shop";
        this.emitHud(true);
        return;
      }
    }

    const sx = this.floorData.stairsPos.tx * TILE_SIZE + TILE_SIZE / 2;
    const sy = this.floorData.stairsPos.ty * TILE_SIZE + TILE_SIZE / 2;
    if (Phaser.Math.Distance.Between(this.player.x, this.player.y, sx, sy) <= 38) {
      if (this.floorData.act.isBossFloor && this.isBossAlive()) return;
      sfx.play("stairs");
      this.loadFloor(this.floorData.floor + 1);
    }
  }

  private giveItemToPlayer(item: EquipItem): void {
    if (!this.equipment[item.slot]) {
      this.equipment[item.slot] = item;
      this.recomputeDerivedStats(this.time.now);
      this.spawnFloatingText(this.player.x, this.player.y - 24, `Equipped ${item.name}`, RARITIES[item.rarity].color);
      return;
    }
    if (this.bag.length < MAX_BAG_SIZE) {
      this.bag.push(item);
      this.spawnFloatingText(this.player.x, this.player.y - 24, `+${item.name}`, RARITIES[item.rarity].color);
    } else {
      this.stats.gold += item.sellValue;
      this.spawnFloatingText(this.player.x, this.player.y - 24, `Bag full (+${item.sellValue}g)`, "#fde047");
    }
  }

  private equipFromBag(uid: string): void {
    const idx = this.bag.findIndex((i) => i.uid === uid);
    if (idx < 0) return;
    const item = this.bag[idx];
    const prev = this.equipment[item.slot];
    this.equipment[item.slot] = item;
    this.bag.splice(idx, 1);
    if (prev) this.bag.push(prev);
    this.recomputeDerivedStats(this.time.now);
    sfx.play("coin");
    this.emitHud(true);
  }

  private sellFromBag(uid: string): void {
    const idx = this.bag.findIndex((i) => i.uid === uid);
    if (idx < 0) return;
    const [item] = this.bag.splice(idx, 1);
    this.stats.gold += item.sellValue;
    sfx.play("coin");
    this.emitHud(true);
  }

  private buyShopOffer(offerId: string): void {
    const offer = this.shopOffers.find((o) => o.id === offerId);
    if (!offer || this.stats.gold < offer.cost) return;
    this.stats.gold -= offer.cost;
    sfx.play("coin");

    if (offer.kind === "hp_potion") {
      this.stats.potions += 1;
    } else if (offer.kind === "mp_potion") {
      this.stats.manaPotions += 1;
    } else {
      const gear = rollEquipment(this.floorData.floor, "shop");
      this.giveItemToPlayer(gear);
    }
    this.emitHud(true);
  }

  private restartRun(): void {
    this.resetRunState();
    this.player.clearTint();
    this.player.play(`${this.heroClassId}-idle`);
    this.loadFloor(1);
  }

  private playVfxAnim(
    animKey: string,
    x: number,
    y: number,
    scale: number,
    rotation: number,
    tint: number
  ): void {
    const fx = this.add
      .sprite(x, y, animKey.replace(/-/g, "_"))
      .setScale(scale)
      .setRotation(rotation)
      .setTint(tint)
      .setDepth(WORLD_H + 320)
      .setBlendMode(Phaser.BlendModes.ADD);
    fx.play(animKey);
    fx.once("animationcomplete", () => fx.destroy());
  }

  private playVfxImage(
    textureKey: string,
    x: number,
    y: number,
    scale: number,
    rotation: number,
    tint: number,
    duration: number
  ): void {
    const fx = this.add
      .image(x, y, textureKey)
      .setScale(scale)
      .setRotation(rotation)
      .setTint(tint)
      .setAlpha(0.95)
      .setDepth(WORLD_H + 320)
      .setBlendMode(Phaser.BlendModes.ADD);
    this.tweens.add({
      targets: fx,
      scale: scale * 1.18,
      alpha: 0,
      duration,
      ease: "Cubic.Out",
      onComplete: () => fx.destroy(),
    });
  }

  private spawnBurst(x: number, y: number, tint: number, count: number): void {
    const burst = this.add.particles(x, y, "vfx_spark", {
      speed: { min: 40, max: 140 },
      scale: { start: 0.75, end: 0 },
      alpha: { start: 1, end: 0 },
      lifespan: 280,
      tint,
      blendMode: "ADD",
      emitting: false,
    });
    burst.setDepth(WORLD_H + 300);
    burst.explode(count);
    this.time.delayedCall(340, () => burst.destroy());
  }

  private spawnFloatingText(x: number, y: number, message: string, color: string): void {
    const label = this.add
      .text(x, y, message, {
        fontFamily: "Segoe UI, sans-serif",
        fontSize: "11px",
        fontStyle: "bold",
        color,
        stroke: "#06080d",
        strokeThickness: 3,
      })
      .setOrigin(0.5)
      .setDepth(WORLD_H + 500);

    this.tweens.add({
      targets: label,
      y: y - 22,
      alpha: 0,
      duration: 680,
      ease: "Cubic.Out",
      onComplete: () => label.destroy(),
    });
  }

  private showBanner(text: string): void {
    const z = this.cameras.main.zoom || 1;
    const banner = this.add
      .text(this.scale.width / 2, this.scale.height / 2 - (this.scale.height * 0.24) / z, text, {
        fontFamily: "Georgia, serif",
        fontSize: "16px",
        fontStyle: "bold",
        color: "#f4cf7c",
        stroke: "#06080d",
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setScale(1 / z)
      .setScrollFactor(0)
      .setDepth(WORLD_H + 1000);

    this.tweens.add({
      targets: banner,
      alpha: 0,
      delay: 1400,
      duration: 600,
      onComplete: () => banner.destroy(),
    });
  }

  private emitHud(force: boolean): void {
    const now = this.time.now;
    if (!force && now < this.nextHudEmitAt) return;

    const spellDefs = CLASS_SPELLS[this.heroClassId];
    const spells: SpellCooldownState[] = spellDefs.map((s, idx) => ({
      id: s.id,
      name: s.name,
      mpCost: s.mpCost,
      color: s.color,
      icon: s.icon,
      remainingMs: Math.max(0, this.spellReadyAt[idx] - now),
      maxMs: s.cooldownMs,
    }));

    const activeBuffs: Array<{ label: string; remainingSec: number; color: string }> = [];
    if (this.buffs.shieldHp > 0) {
      activeBuffs.push({ label: `SHIELD ${this.buffs.shieldHp}`, remainingSec: 0, color: "#818cf8" });
    }
    if (now < this.buffs.defBonusUntil) {
      activeBuffs.push({ label: "+10 DEF", remainingSec: Math.ceil((this.buffs.defBonusUntil - now) / 1000), color: "#facc15" });
    }
    if (now < this.buffs.atkBuffUntil) {
      activeBuffs.push({ label: "+25% ATK", remainingSec: Math.ceil((this.buffs.atkBuffUntil - now) / 1000), color: "#4ade80" });
    }

    let boss: BossHudState | null = null;
    const minimapEnemies: Array<{ tx: number; ty: number; isBoss: boolean }> = [];
    const list = this.enemies.getChildren() as Phaser.Physics.Arcade.Sprite[];
    for (const enemy of list) {
      if (!enemy.active) continue;
      const d = enemy.getData("enemy") as EnemyData | undefined;
      if (!d) continue;
      const etx = Phaser.Math.Clamp(Math.floor(enemy.x / TILE_SIZE), 0, MAP_W - 1);
      const ety = Phaser.Math.Clamp(Math.floor(enemy.y / TILE_SIZE), 0, MAP_H - 1);
      const vis = Boolean(this.floorData.visible[ety]?.[etx]);
      if (d.isBoss && vis) boss = { name: d.name, hp: d.hp, maxHp: d.maxHp };
      if (vis) minimapEnemies.push({ tx: etx, ty: ety, isBoss: d.isBoss });
    }

    if (boss) {
      bgm.play("boss");
    } else if (minimapEnemies.length > 0) {
      bgm.play("battle");
    } else {
      bgm.play("explore");
    }

    const playerTx = Phaser.Math.Clamp(Math.floor(this.player.x / TILE_SIZE), 0, MAP_W - 1);
    const playerTy = Phaser.Math.Clamp(Math.floor(this.player.y / TILE_SIZE), 0, MAP_H - 1);

    const enemiesAlive = this.enemies.countActive(true);
    const snapshot: HudSnapshot = {
      heroClass: this.heroClassId,
      floor: this.floorData.floor,
      actName: this.floorData.act.name,
      floorCleared: enemiesAlive === 0,
      stats: { ...this.stats },
      cooldowns: {
        dashRemaining: Math.max(0, this.nextDashAt - now),
        dashMax: DASH_COOLDOWN_MS,
      },
      spells,
      equipment: { ...this.equipment },
      bag: [...this.bag],
      buffs: activeBuffs,
      enemiesAlive,
      interactHint: this.interactHint,
      boss,
      minimap: {
        width: MAP_W,
        height: MAP_H,
        grid: this.floorData.grid,
        explored: this.floorData.explored,
        visible: this.floorData.visible,
        playerTx,
        playerTy,
        stairsPos: this.floorData.stairsPos,
        chests: this.chests.filter((c) => !c.opened).map((c) => ({ tx: c.tx, ty: c.ty })),
        shrines: this.shrines.filter((s) => !s.used).map((s) => ({ tx: s.tx, ty: s.ty })),
        merchants: this.merchants.map((m) => ({ tx: m.tx, ty: m.ty })),
        enemies: minimapEnemies,
      },
      modalMode: this.modalMode,
      shopOffers: this.shopOffers,
      muted: sfx.isMuted(),
      isDead: this.isDead,
    };

    this.game.events.emit(GAME_EVENTS.HUD_UPDATE, snapshot);
  }
}
