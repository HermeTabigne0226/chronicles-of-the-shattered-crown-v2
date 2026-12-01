import Phaser from "phaser";

export class BootScene extends Phaser.Scene {
  constructor() {
    super({ key: "BootScene" });
  }

  preload(): void {
    const { width, height } = this.scale;
    const cx = width / 2;
    const cy = height / 2;

    this.cameras.main.setBackgroundColor("#06080d");

    this.add
      .text(cx, cy - 42, "CHRONICLES OF THE SHATTERED CROWN - v2 prototype", {
        fontFamily: "Georgia, serif",
        fontSize: "18px",
        color: "#f4cf7c",
        letterSpacing: 2,
      })
      .setOrigin(0.5);

    const barBg = this.add.rectangle(cx, cy + 8, 340, 14, 0x161221).setStrokeStyle(1, 0x6b5332);
    const barFill = this.add.rectangle(cx - 166, cy + 8, 0, 8, 0xe0a943).setOrigin(0, 0.5);
    const pctText = this.add
      .text(cx, cy + 34, "Loading dungeon assets... 0%", {
        fontSize: "12px",
        color: "#b7aec8",
      })
      .setOrigin(0.5);

    this.load.on("progress", (value: number) => {
      barFill.width = 332 * value;
      pctText.setText(`Loading dungeon assets... ${Math.round(value * 100)}%`);
    });

    this.load.on("complete", () => {
      barBg.setStrokeStyle(1, 0xe0a943);
    });

    // Dungeon tile atlas (256x256 -> 2x2 grid of 128x128 tiles)
    this.load.spritesheet("dungeon_tiles", "assets/sprites/dungeon_tiles.png", {
      frameWidth: 128,
      frameHeight: 128,
    });

    // Gilded Knight (202x202 x8, dash 128x128 x8)
    this.load.spritesheet("gilded_idle", "assets/sprites/gilded_idle.png", {
      frameWidth: 202,
      frameHeight: 202,
    });
    this.load.spritesheet("gilded_walk", "assets/sprites/gilded_walk.png", {
      frameWidth: 202,
      frameHeight: 202,
    });
    this.load.spritesheet("gilded_attack", "assets/sprites/gilded_attack.png", {
      frameWidth: 202,
      frameHeight: 202,
    });
    this.load.spritesheet("gilded_dash", "assets/sprites/gilded_dash.png", {
      frameWidth: 128,
      frameHeight: 128,
    });

    // Arcane Archmage, Sylvan Ranger, Crimson Reaver (128x128 x4)
    for (const id of ["mage", "ranger", "reaver"] as const) {
      this.load.spritesheet(`${id}_idle`, `assets/sprites/${id}_idle.png`, { frameWidth: 128, frameHeight: 128 });
      this.load.spritesheet(`${id}_walk`, `assets/sprites/${id}_walk.png`, { frameWidth: 128, frameHeight: 128 });
      this.load.spritesheet(`${id}_attack`, `assets/sprites/${id}_attack.png`, { frameWidth: 128, frameHeight: 128 });
    }

    // Royal Goblin (80x80 x8)
    this.load.spritesheet("goblin_idle", "assets/sprites/goblin_idle.png", { frameWidth: 80, frameHeight: 80 });
    this.load.spritesheet("goblin_walk", "assets/sprites/goblin_walk.png", { frameWidth: 80, frameHeight: 80 });
    this.load.spritesheet("goblin_attack", "assets/sprites/goblin_attack.png", { frameWidth: 80, frameHeight: 80 });

    // Static enemies, projectiles & props
    this.load.image("slime", "assets/sprites/slime.png");
    this.load.image("bat", "assets/sprites/bat.png");
    this.load.image("skeleton", "assets/sprites/skeleton.png");
    this.load.image("arrow_proj", "assets/sprites/arrow_proj.png");
    this.load.image("chest_closed", "assets/sprites/chest_closed.png");
    this.load.image("chest_open", "assets/sprites/chest_open.png");
    this.load.image("door_closed", "assets/sprites/door_closed.png");
    this.load.image("door_open", "assets/sprites/door_open.png");
    this.load.image("torch_stand", "assets/sprites/torch_stand.png");
    this.load.image("stone_well", "assets/sprites/stone_well.png");
    this.load.image("barrel", "assets/sprites/barrel.png");

    // v1 real VFX & dungeon prop sprites
    this.load.image("exit_stairs", "assets/vfx/exit_stairs.png");
    this.load.image("shrine_magic", "assets/vfx/shrine_magic.png");
    this.load.image("shrine_depleted", "assets/vfx/shrine_depleted.png");
    this.load.image("melee_slash_gold", "assets/vfx/melee_slash_gold.png");
    this.load.image("vfx_aegis_guard", "assets/vfx/vfx_aegis_guard.png");
    this.load.image("vfx_radiant_wave", "assets/vfx/vfx_radiant_wave.png");

    // v1 animated VFX sprite sheets
    this.load.spritesheet("vfx_fire_explosion", "assets/vfx/vfx_fire_explosion.png", {
      frameWidth: 64,
      frameHeight: 64,
    });
    this.load.spritesheet("vfx_chain_lightning", "assets/vfx/vfx_chain_lightning.png", {
      frameWidth: 144,
      frameHeight: 144,
    });
    this.load.spritesheet("vfx_power_aura", "assets/vfx/vfx_power_aura.png", {
      frameWidth: 112,
      frameHeight: 112,
    });
    this.load.spritesheet("vfx_sanguine_reap", "assets/vfx/vfx_sanguine_reap.png", {
      frameWidth: 128,
      frameHeight: 128,
    });
    this.load.spritesheet("vfx_crimson_slash", "assets/vfx/vfx_crimson_slash.png", {
      frameWidth: 128,
      frameHeight: 128,
    });
  }

  create(): void {
    this.createProceduralTextures();
    this.registerAnimations();
    this.scene.start("MenuScene");
  }

  private createProceduralTextures(): void {
    const spark = this.make.graphics({ x: 0, y: 0 }, false);
    spark.fillStyle(0xffffff, 0.25);
    spark.fillCircle(8, 8, 7);
    spark.fillStyle(0xffffff, 0.7);
    spark.fillCircle(8, 8, 4);
    spark.fillStyle(0xffffff, 1);
    spark.fillCircle(8, 8, 2);
    spark.generateTexture("vfx_spark", 16, 16);
    spark.destroy();

    const orb = this.make.graphics({ x: 0, y: 0 }, false);
    orb.fillStyle(0xffffff, 0.22);
    orb.fillCircle(12, 12, 11);
    orb.fillStyle(0xffffff, 0.6);
    orb.fillCircle(12, 12, 7);
    orb.fillStyle(0xffffff, 1);
    orb.fillCircle(12, 12, 4);
    orb.generateTexture("vfx_orb", 24, 24);
    orb.destroy();

    const ring = this.make.graphics({ x: 0, y: 0 }, false);
    ring.lineStyle(6, 0xffffff, 0.95);
    ring.strokeCircle(64, 64, 54);
    ring.lineStyle(2, 0xffffff, 0.8);
    ring.strokeCircle(64, 64, 46);
    ring.generateTexture("vfx_slash_ring", 128, 128);
    ring.destroy();
  }

  private registerAnimations(): void {
    const ensureAnim = (
      key: string,
      texture: string,
      endFrame: number,
      frameRate: number,
      repeat: number
    ): void => {
      if (this.anims.exists(key)) return;
      this.anims.create({
        key,
        frames: this.anims.generateFrameNumbers(texture, { start: 0, end: endFrame }),
        frameRate,
        repeat,
      });
    };

    ensureAnim("gilded-idle", "gilded_idle", 7, 8, -1);
    ensureAnim("gilded-walk", "gilded_walk", 7, 12, -1);
    ensureAnim("gilded-attack", "gilded_attack", 7, 18, 0);
    ensureAnim("gilded-dash", "gilded_dash", 7, 18, 0);

    for (const id of ["mage", "ranger", "reaver"] as const) {
      ensureAnim(`${id}-idle`, `${id}_idle`, 3, 6, -1);
      ensureAnim(`${id}-walk`, `${id}_walk`, 3, 9, -1);
      ensureAnim(`${id}-attack`, `${id}_attack`, 3, 14, 0);
    }

    ensureAnim("goblin-idle", "goblin_idle", 7, 7, -1);
    ensureAnim("goblin-walk", "goblin_walk", 7, 11, -1);
    ensureAnim("goblin-attack", "goblin_attack", 7, 14, 0);

    // VFX animations
    ensureAnim("vfx-fire-explosion", "vfx_fire_explosion", 15, 24, 0);
    ensureAnim("vfx-chain-lightning", "vfx_chain_lightning", 9, 22, 0);
    ensureAnim("vfx-power-aura", "vfx_power_aura", 3, 12, 0);
    ensureAnim("vfx-sanguine-reap", "vfx_sanguine_reap", 3, 16, 0);
    ensureAnim("vfx-crimson-slash", "vfx_crimson_slash", 9, 24, 0);
  }
}
