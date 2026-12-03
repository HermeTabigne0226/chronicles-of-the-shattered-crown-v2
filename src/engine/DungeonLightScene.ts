import Phaser from "phaser";
import { camera, runtime, TILE_SIZE } from "../core/state.js";
import { MAP_H, MAP_W, TILE } from "../gameplay/dungeon.js";
import type { PhaserFxBridge } from "./phaserBridge";

interface PropLike {
  kind?: string;
  used?: boolean;
  opened?: boolean;
  shrineId?: string;
  x: number;
  y: number;
}

interface MovingFxLike {
  x: number;
  y: number;
  color?: string;
}

interface BossLike {
  id?: string;
  x: number;
  y: number;
  hp: number;
  isBoss?: boolean;
  enraged?: boolean;
  bossAccent?: string;
  color?: string;
}

interface StateLike {
  floor?: number;
  isPvp?: boolean;
  isCoopRaid?: boolean;
  isHookWars?: boolean;
  pvpOpponent?: { x: number; y: number; isDowned?: boolean } | null;
  coopSeals?: { active?: boolean; spots?: Array<{ x: number; y: number }> } | null;
  bossFightStarted?: boolean;
  bossIntroTimer?: number;
  bossIntroDuration?: number;
  dyingTimer?: number;
  player?: {
    x: number;
    y: number;
    hp: number;
    maxHp?: number;
    level: number;
    heroClass?: string;
    dashTimer?: number;
    chilled?: number;
    facingLeft?: boolean;
    isDowned?: boolean;
    ultCharge?: { isEclipse?: boolean; timer?: number; duration?: number } | null;
  };
  projectiles?: MovingFxLike[];
  rings?: MovingFxLike[];
  level?: {
    act?: { id?: number; tileSheet?: string; floorTileIdx?: number };
    pvpMap?: { id?: number };
    isCoopSanctum?: boolean;
    coopShrines?: Array<{ x: number; y: number; color?: string; cd?: number }>;
    mirrorFloorTileIdx?: number;
    isBossFloor?: boolean;
    rooms?: Array<{ x: number; y: number; w: number; h: number; cx?: number; cy?: number }>;
    grid: number[][];
    explored: boolean[][];
    visible: boolean[][];
    stairsPos?: { x: number; y: number };
    props?: PropLike[];
    voidOutposts?: Array<{ x: number; y: number; phase?: number }>;
    enemies?: BossLike[];
  };
}

type FxParticleTexture =
  | "phaser_fx_spark"
  | "phaser_fx_ember"
  | "phaser_fx_wisp"
  | "phaser_fx_shard"
  | "phaser_fx_dust";

interface ActAtmosphere {
  texture: FxParticleTexture;
  tints: number[];
  speedY: { min: number; max: number };
  speedX: { min: number; max: number };
  scale: { start: number; end: number };
  alpha: { start: number; end: number };
  lifespan: { min: number; max: number };
  frequency: number;
  rotate?: { min: number; max: number };
  ambient: number;
  torchColor: number;
}

const MAX_TORCH_LIGHTS = 14;
const MAX_FX_LIGHTS = 8;

const CLASS_LIGHT_COLOR: Record<string, number> = {
  gilded: 0xfff0c8,
  mage: 0xc4b5fd,
  ranger: 0x99f6e4,
  reaver: 0xffb4b4,
};

const CLASS_DASH_TINT: Record<string, number> = {
  gilded: 0xfacc15,
  mage: 0xc084fc,
  ranger: 0x4ade80,
  reaver: 0xf43f5e,
};

const BOSS_ACCENT_COLOR: Record<string, number> = {
  royal_goblin: 0xf59e0b,
  foundry_executioner: 0xef4444,
  void_king: 0xa855f7,
  mirror_self: 0x38bdf8,
};

const BOSS_PHASE2_AMBIENT: Record<string, number> = {
  royal_goblin: 0x875642,
  foundry_executioner: 0x853f36,
  void_king: 0x5c4685,
  mirror_self: 0x4f6494,
};

const ACT_ATMOSPHERE: Record<number, ActAtmosphere> = {
  1: {
    texture: "phaser_fx_dust",
    tints: [0xf4cf7c, 0xd9a05b, 0xffe4b5],
    speedY: { min: -12, max: -3 },
    speedX: { min: -9, max: 9 },
    scale: { start: 0.95, end: 0.28 },
    alpha: { start: 0.42, end: 0 },
    lifespan: { min: 2600, max: 4600 },
    frequency: 240,
    ambient: 0xbab0a3,
    torchColor: 0xffa040,
  },
  2: {
    texture: "phaser_fx_ember",
    tints: [0xf97316, 0xfde047, 0xfb923c, 0xef4444],
    speedY: { min: -58, max: -24 },
    speedX: { min: -16, max: 16 },
    scale: { start: 1.0, end: 0.25 },
    alpha: { start: 0.62, end: 0 },
    lifespan: { min: 1400, max: 2800 },
    frequency: 140,
    ambient: 0x9ea5b3,
    torchColor: 0xff5a1f,
  },
  3: {
    texture: "phaser_fx_wisp",
    tints: [0xa855f7, 0x7c3aed, 0x38bdf8, 0xc084fc],
    speedY: { min: -20, max: 6 },
    speedX: { min: -18, max: 18 },
    scale: { start: 0.95, end: 0.25 },
    alpha: { start: 0.48, end: 0 },
    lifespan: { min: 2800, max: 5000 },
    frequency: 190,
    ambient: 0x918ac4,
    torchColor: 0xa855f7,
  },
  4: {
    texture: "phaser_fx_shard",
    tints: [0xe879f9, 0x38bdf8, 0xf43f5e, 0xf8fafc],
    speedY: { min: -24, max: -6 },
    speedX: { min: -12, max: 12 },
    scale: { start: 0.95, end: 0.25 },
    alpha: { start: 0.52, end: 0 },
    lifespan: { min: 2200, max: 4200 },
    frequency: 180,
    rotate: { min: 0, max: 360 },
    ambient: 0x99a8d6,
    torchColor: 0xc084fc,
  },
};

const PVP_MAP_ATMOSPHERE: Record<number, ActAtmosphere> = {
  0: {
    texture: "phaser_fx_spark",
    tints: [0x4ade80, 0x84cc16, 0xf4cf7c],
    speedY: { min: -16, max: -5 },
    speedX: { min: -10, max: 10 },
    scale: { start: 0.9, end: 0.25 },
    alpha: { start: 0.36, end: 0 },
    lifespan: { min: 2400, max: 4200 },
    frequency: 460,
    ambient: 0x96ad98,
    torchColor: 0x86efac,
  },
  1: {
    texture: "phaser_fx_ember",
    tints: [0xf97316, 0xfacc15, 0xef4444],
    speedY: { min: -50, max: -20 },
    speedX: { min: -14, max: 14 },
    scale: { start: 0.95, end: 0.25 },
    alpha: { start: 0.55, end: 0 },
    lifespan: { min: 1400, max: 2600 },
    frequency: 320,
    ambient: 0xb89686,
    torchColor: 0xff6b2b,
  },
  2: {
    texture: "phaser_fx_wisp",
    tints: [0x38bdf8, 0x818cf8, 0xa855f7],
    speedY: { min: -22, max: 8 },
    speedX: { min: -20, max: 20 },
    scale: { start: 0.9, end: 0.25 },
    alpha: { start: 0.44, end: 0 },
    lifespan: { min: 2400, max: 4400 },
    frequency: 400,
    ambient: 0x9096bd,
    torchColor: 0x60a5fa,
  },
  3: {
    texture: "phaser_fx_shard",
    tints: [0xf43f5e, 0xef4444, 0xfb7185, 0xfda4af],
    speedY: { min: 6, max: 22 },
    speedX: { min: -16, max: 16 },
    scale: { start: 0.9, end: 0.25 },
    alpha: { start: 0.45, end: 0 },
    lifespan: { min: 2200, max: 4000 },
    frequency: 380,
    rotate: { min: 0, max: 360 },
    ambient: 0xad8691,
    torchColor: 0xf43f5e,
  },
};

const CSS_COLOR_MAP: Record<string, number> = {
  gold: 0xfacc15,
  orange: 0xf97316,
  red: 0xef4444,
  cyan: 0x38bdf8,
  white: 0xffffff,
  lime: 0x84cc16,
};

function parseCssColorToHex(color?: string, fallback = 0x7dd3fc): number {
  if (!color) return fallback;
  const trimmed = color.trim().toLowerCase();
  if (trimmed.startsWith("#")) {
    const parsed = Number.parseInt(trimmed.slice(1, 7), 16);
    return Number.isFinite(parsed) ? parsed : fallback;
  }
  if (trimmed.startsWith("rgb")) {
    const nums = trimmed.match(/\d+/g);
    if (nums && nums.length >= 3) {
      const r = Phaser.Math.Clamp(Number(nums[0]), 0, 255);
      const g = Phaser.Math.Clamp(Number(nums[1]), 0, 255);
      const b = Phaser.Math.Clamp(Number(nums[2]), 0, 255);
      return (r << 16) | (g << 8) | b;
    }
  }
  return CSS_COLOR_MAP[trimmed] ?? fallback;
}

function brightenHex(hex: number, amount = 0.45): number {
  const r = Math.min(255, Math.round(((hex >> 16) & 255) + (255 - ((hex >> 16) & 255)) * amount));
  const g = Math.min(255, Math.round(((hex >> 8) & 255) + (255 - ((hex >> 8) & 255)) * amount));
  const b = Math.min(255, Math.round((hex & 255) + (255 - (hex & 255)) * amount));
  return (r << 16) | (g << 8) | b;
}

function lerpHexColor(fromHex: number, toHex: number, t: number): number {
  const k = Phaser.Math.Clamp(t, 0, 1);
  const fr = (fromHex >> 16) & 255;
  const fg = (fromHex >> 8) & 255;
  const fb = fromHex & 255;
  const tr = (toHex >> 16) & 255;
  const tg = (toHex >> 8) & 255;
  const tb = toHex & 255;
  const r = Math.round(fr + (tr - fr) * k);
  const g = Math.round(fg + (tg - fg) * k);
  const b = Math.round(fb + (tb - fb) * k);
  return (r << 16) | (g << 8) | b;
}

export class DungeonLightScene extends Phaser.Scene {
  private tileSprites: Phaser.GameObjects.Image[][] = [];
  private wallShadows: Phaser.GameObjects.Image[][] = [];
  private propSprites: Phaser.GameObjects.Image[] = [];
  private bossReliefSprite: Phaser.GameObjects.Image | null = null;
  private light2dEnabled = false;
  private bloomEffect: Phaser.FX.Bloom | null = null;
  private bloomTween: Phaser.Tweens.Tween | null = null;
  private baseBloomStrength = 0.36;
  private vignetteEffect: Phaser.FX.Vignette | null = null;
  private colorMatrixEffect: Phaser.FX.ColorMatrix | null = null;
  private activeBarrelEffect: Phaser.FX.Barrel | null = null;
  private lastColorMood = "normal";
  private nextProjTrailAt = 0;
  private currentAmbientColor = 0xbab0a3;
  private smoothedAmbientColor = 0xbab0a3;
  private currentTorchColor = 0xffa040;
  private lastQuality = "high";
  private lastSpellImpactAt = 0;
  private lastCritGlowAt = 0;
  private lastLevelUpFxAt = 0;
  private fxBridge: PhaserFxBridge | null = null;

  private playerLight: Phaser.GameObjects.Light | null = null;
  private stairsLight: Phaser.GameObjects.Light | null = null;
  private bossAuraLight: Phaser.GameObjects.Light | null = null;
  private eclipseLight: Phaser.GameObjects.Light | null = null;
  private torchLights: Phaser.GameObjects.Light[] = [];
  private fxLights: Phaser.GameObjects.Light[] = [];
  private pulseLight: Phaser.GameObjects.Light | null = null;
  private pulseLightExpiresAt = 0;

  private embers: Phaser.GameObjects.Particles.ParticleEmitter | null = null;
  private burstEmitter: Phaser.GameObjects.Particles.ParticleEmitter | null = null;
  private trailEmitter: Phaser.GameObjects.Particles.ParticleEmitter | null = null;
  private propSparkEmitter: Phaser.GameObjects.Particles.ParticleEmitter | null = null;
  private dustEmitter: Phaser.GameObjects.Particles.ParticleEmitter | null = null;
  private zoomTween: Phaser.Tweens.Tween | null = null;
  private lastEmberCamX = Number.NaN;
  private lastEmberCamY = Number.NaN;
  private nextPropSparkAt = 0;
  private lastPlayerX = 0;
  private lastPlayerY = 0;
  private hasLastPlayerPos = false;
  private stepDistAccum = 0;
  private nextDashGhostAt = 0;
  private lastActThemeId = -1;
  private lastLevel = 0;
  private lastFloorNum = 0;
  private lastIsPvp = false;
  private lastHp = -1;
  private lastResizeW = 0;
  private lastResizeH = 0;
  private lastHostLeft = -1;
  private lastHostTop = -1;
  private lastHostW = -1;
  private lastHostH = -1;
  private nextGeomSyncAt = 0;
  private tilesHidden = false;
  private lastTileBounds = { minX: 0, maxX: -1, minY: 0, maxY: -1 };
  private cachedVisibleTorches: PropLike[] = [];
  private nextTorchSortAt = 0;
  private lastTorchLevelRef: unknown = null;

  private isMobileDevice(): boolean {
    if (typeof window === "undefined") return false;
    const w = window as unknown as { Capacitor?: unknown; AndroidApp?: unknown };
    return Boolean(w.Capacitor || w.AndroidApp) || window.innerWidth <= 900 || window.innerHeight <= 540;
  }

  constructor() {
    super({ key: "DungeonLightScene" });
  }

  preload(): void {
    this.load.spritesheet("dungeon_tiles", "assets/generated/dungeon_tiles.png", {
      frameWidth: 128,
      frameHeight: 128,
    });
    this.load.spritesheet("act4_tiles", "assets/generated/act4_mirror_tiles.png", {
      frameWidth: 128,
      frameHeight: 128,
    });
    this.load.spritesheet("act4_fire_knight", "assets/generated/new_tiles_mirror/tileset_fire_knight.png", {
      frameWidth: 128,
      frameHeight: 128,
    });
    this.load.spritesheet("act4_green_sylvan", "assets/generated/new_tiles_mirror/tileset_green_sylvan.png", {
      frameWidth: 128,
      frameHeight: 128,
    });
    this.load.spritesheet("act4_purple_arcane", "assets/generated/new_tiles_mirror/tileset_purple_arcane.png", {
      frameWidth: 128,
      frameHeight: 128,
    });
    this.load.image("prop_anvil", "assets/generated/anvil_forge.png");
    this.load.image("prop_chest_closed", "assets/spritecook-game-asset-pack/chest_closed.png");
    this.load.image("prop_chest_open", "assets/spritecook-game-asset-pack/chest_open.png");
    this.load.image("prop_torch", "assets/spritecook-game-asset-pack/torch_stand.png");
    this.load.image("prop_shrine_magic", "assets/generated/vfx/shrine_magic.png");
    this.load.image("prop_shrine_aegis", "assets/generated/vfx/shrine_aegis.png");
    this.load.image("prop_shrine_blood", "assets/generated/vfx/shrine_blood.png");
    this.load.image("prop_shrine_depleted", "assets/generated/vfx/shrine_depleted.png");
  }

  create(): void {
    this.cameras.main.setBackgroundColor("#06080d");
    if (this.game.canvas) {
      this.game.canvas.style.width = "100%";
      this.game.canvas.style.height = "100%";
      this.game.canvas.style.display = "block";
      this.game.canvas.style.imageRendering = "pixelated";
    }
    this.createTextures();
    this.createCanvasTexture("boss_relief_sigil", 64, 64, (g, w, h) => {
      const cx = w / 2;
      const cy = h / 2;
      g.strokeStyle = "#52607a";
      g.lineWidth = 3;
      g.beginPath();
      g.arc(cx, cy, 24, 0, Math.PI * 2);
      g.stroke();
      g.strokeStyle = "#2b3447";
      g.lineWidth = 2;
      g.beginPath();
      g.arc(cx, cy, 18, 0, Math.PI * 2);
      g.stroke();
      g.strokeStyle = "#7c8db0";
      g.lineWidth = 1.5;
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        g.beginPath();
        g.moveTo(cx + Math.cos(a) * 16, cy + Math.sin(a) * 16);
        g.lineTo(cx + Math.cos(a) * 26, cy + Math.sin(a) * 26);
        g.stroke();
      }
    }, true);

    this.light2dEnabled = this.game.renderer.type === Phaser.WEBGL;
    if (this.light2dEnabled) {
      this.lights.enable().setAmbientColor(0xbab0a3);
      this.playerLight = this.lights.addLight(0, 0, 300, 0xffe4a0, 1.8);
      this.stairsLight = this.lights.addLight(0, 0, 115, 0x38bdf8, 0);
      this.bossAuraLight = this.lights.addLight(0, 0, 240, 0xc084fc, 0);
      this.eclipseLight = this.lights.addLight(0, 0, 290, 0xf43f5e, 0);
      this.pulseLight = this.lights.addLight(0, 0, 180, 0xffffff, 0);
      for (let i = 0; i < MAX_TORCH_LIGHTS; i++) {
        this.torchLights.push(this.lights.addLight(0, 0, 225, 0xff9d3b, 0));
      }
      for (let i = 0; i < MAX_FX_LIGHTS; i++) {
        this.fxLights.push(this.lights.addLight(0, 0, 95, 0x7dd3fc, 0));
      }
      this.bloomEffect = this.cameras.main.postFX.addBloom(0xffffff, 1, 1, 1.0, this.baseBloomStrength, 2);
      this.vignetteEffect = this.cameras.main.postFX.addVignette(0.5, 0.5, 0.92, 0.28);
      this.colorMatrixEffect = this.cameras.main.postFX.addColorMatrix();
      this.attachTileNormalMaps();
    }

    this.tileSprites = [];
    this.wallShadows = [];
    for (let y = 0; y < MAP_H; y++) {
      const row: Phaser.GameObjects.Image[] = [];
      const shadowRow: Phaser.GameObjects.Image[] = [];
      for (let x = 0; x < MAP_W; x++) {
        const img = this.add
          .image(x * TILE_SIZE + TILE_SIZE / 2, y * TILE_SIZE + TILE_SIZE / 2, "dungeon_tiles", 0)
          .setDisplaySize(TILE_SIZE, TILE_SIZE)
          .setDepth(0)
          .setVisible(false);
        if (this.light2dEnabled) {
          img.setPipeline("Light2D");
        }
        row.push(img);

        const shadow = this.add
          .image(x * TILE_SIZE + TILE_SIZE / 2, y * TILE_SIZE, "phaser_wall_shadow")
          .setOrigin(0.5, 0)
          .setDisplaySize(TILE_SIZE, 12)
          .setDepth(1)
          .setVisible(false);
        shadowRow.push(shadow);
      }
      this.tileSprites.push(row);
      this.wallShadows.push(shadowRow);
    }

    this.embers = this.add.particles(0, 0, "phaser_fx_dust", {
      x: { min: 0, max: MAP_W * TILE_SIZE },
      y: { min: 0, max: MAP_H * TILE_SIZE },
      lifespan: { min: 2200, max: 4200 },
      speedY: { min: -16, max: -5 },
      speedX: { min: -6, max: 6 },
      scale: { start: 0.9, end: 0.25 },
      alpha: { start: 0.34, end: 0 },
      tint: [0xf4cf7c, 0xff9d3b],
      frequency: 240,
      maxParticles: 68,
      blendMode: "ADD",
    });
    this.embers.setDepth(5);

    this.burstEmitter = this.add.particles(0, 0, "phaser_fx_hit_spark", {
      speed: { min: 14, max: 54 },
      gravityY: 32,
      scale: { start: 0.95, end: 0.2, ease: "Cubic.Out" },
      alpha: { start: 0.82, end: 0, ease: "Quad.Out" },
      lifespan: { min: 110, max: 210 },
      rotate: { min: 0, max: 360 },
      maxParticles: 120,
      blendMode: "ADD",
      emitting: false,
    });
    this.burstEmitter.setDepth(6);

    this.trailEmitter = this.add.particles(0, 0, "phaser_fx_spark", {
      speed: { min: 6, max: 26 },
      scale: { start: 0.9, end: 0.1 },
      alpha: { start: 0.78, end: 0, ease: "Quad.Out" },
      lifespan: { min: 140, max: 260 },
      maxParticles: 180,
      blendMode: "ADD",
      emitting: false,
    });
    this.trailEmitter.setDepth(6);

    this.propSparkEmitter = this.add.particles(0, 0, "phaser_fx_spark", {
      lifespan: { min: 450, max: 850 },
      speedY: { min: -22, max: -10 },
      speedX: { min: -5, max: 5 },
      scale: { start: 0.75, end: 0.2 },
      alpha: { start: 0.65, end: 0 },
      blendMode: "ADD",
      emitting: false,
    });
    this.propSparkEmitter.setDepth(6);

    this.dustEmitter = this.add.particles(0, 0, "phaser_fx_dust", {
      speed: { min: 6, max: 18 },
      speedY: { min: -12, max: 4 },
      lifespan: { min: 180, max: 280 },
      scale: { start: 0.9, end: 0.25 },
      alpha: { start: 0.45, end: 0 },
      tint: [0xcbd5e1, 0x94a3b8],
      emitting: false,
    });
    this.dustEmitter.setDepth(4);

    const bridge: PhaserFxBridge = {
      burst: (px, py, color, count, speedScale = 1) => {
        if (!this.burstEmitter || !this.scene.isActive()) return;
        const hex = parseCssColorToHex(color, 0xfde047);
        this.burstEmitter.setConfig({
          tint: [hex, brightenHex(hex, 0.45)],
          speed: { min: 14 * speedScale, max: 54 * speedScale },
        });
        this.burstEmitter.explode(Math.min(8, Math.max(3, Math.round(count * 0.4))), px, py);
        if (count >= 8) {
          this.spawnPixelFlash(px, py, brightenHex(hex, 0.55), 0.9, 1.6, 110, false);
        }
      },
      trail: (px, py, color, opts = {}) => {
        if (!this.trailEmitter || !this.scene.isActive()) return;
        const hex = parseCssColorToHex(color, 0xfde047);
        const vx = opts.vx ?? 0;
        const vy = opts.vy ?? 0;
        const startScale = Math.max(0.45, (opts.size ?? 3) / 3.2);
        this.trailEmitter.setConfig({
          tint: [hex, brightenHex(hex, 0.35)],
          lifespan: Math.max(90, opts.lifeMs ?? 220),
          speedX: { min: vx - 14, max: vx + 14 },
          speedY: { min: vy - 14, max: vy + 14 },
          scale: { start: startScale, end: 0.1 },
        });
        this.trailEmitter.explode(Math.min(4, Math.max(1, opts.count ?? 1)), px, py);
      },
      ring: (px, py, maxRadiusPx, color, durationSec = 0.35, delaySec = 0) => {
        if (!this.scene.isActive()) return;
        const hex = parseCssColorToHex(color, 0x7dd3fc);
        const delayMs = Math.max(0, Math.round((delaySec || 0) * 1000));
        const ring = this.add
          .image(px, py, "phaser_fx_ring")
          .setScale(0.15)
          .setTint(hex)
          .setAlpha(delayMs > 0 ? 0 : 0.32)
          .setDepth(6)
          .setBlendMode(Phaser.BlendModes.ADD);
        this.tweens.add({
          targets: ring,
          scale: Math.max(0.25, (maxRadiusPx * 2) / 128),
          alpha: 0,
          delay: delayMs,
          duration: Math.max(120, Math.round(durationSec * 1000)),
          ease: "Cubic.Out",
          onStart: () => {
            ring.setAlpha(0.36);
            this.setPulseLight(px, py, hex, Math.max(110, maxRadiusPx * 1.4), 1.45, Math.max(160, Math.round(durationSec * 900)));
            if (maxRadiusPx >= 36) {
              const bloomMs = Math.max(200, Math.round(durationSec * 800));
              this.pulseBloom(Math.min(1.05, 0.58 + maxRadiusPx / 320), bloomMs);
              this.spawnGlowHalo(px, py, hex, 0.25, Math.max(0.85, maxRadiusPx / 52), 0.16, Math.max(160, Math.round(durationSec * 750)));
            }
            if (maxRadiusPx >= 85) {
              this.triggerShockwaveWarp(1.055, 180);
            }
          },
          onComplete: () => ring.destroy(),
        });
      },
      flash: (color = 0xffffff, durationMs = 140, alpha = 0.25) => {
        if (!this.scene.isActive()) return;
        const r = (color >> 16) & 255;
        const g = (color >> 8) & 255;
        const b = color & 255;
        this.cameras.main.flash(durationMs, r, g, b, false, undefined, undefined);
        if (alpha < 0.2) {
          this.cameras.main.setAlpha(1);
        }
      },
      pulseBloom: (strength = 0.9, durationMs = 320) => {
        this.pulseBloom(strength, durationMs);
      },
      bossSpawn: (px, py, color = "#c084fc") => {
        if (!this.scene.isActive()) return;
        const hex = parseCssColorToHex(color, 0xc084fc);
        this.pulseBloom(1.45, 900);
        this.cameraZoomPulse(1.08, 350, 650);
        this.triggerShockwaveWarp(1.075, 220);
        this.spawnGlowHalo(px, py, hex, 0.6, 3.6, 0.85, 780);
        bridge.ring(px, py, 140, color, 0.65);
        bridge.burst(px, py, color, 14, 1.45);
        this.setPulseLight(px, py, hex, 300, 2.2, 850);
        const r = Math.round(((hex >> 16) & 255) * 0.22);
        const g = Math.round(((hex >> 8) & 255) * 0.22);
        const b = Math.round((hex & 255) * 0.22);
        this.cameras.main.flash(140, r, g, b, false);
      },
      critGlow: (px, py, color = "#fde047") => {
        if (!this.scene.isActive()) return;
        const now = this.time.now;
        if (now - this.lastCritGlowAt < 50) return;
        this.lastCritGlowAt = now;
        const hex = parseCssColorToHex(color, 0xfde047);
        this.pulseBloom(0.85, 240);
        this.spawnPixelFlash(px, py, 0xfffbeb, 1.2, 2.4, 150, true);
        this.spawnGlowHalo(px, py, hex, 0.35, 1.5, 0.22, 220);
        this.setPulseLight(px, py, hex, 155, 1.7, 180);
      },
      spellImpact: (px, py, color = "#7dd3fc", radiusPx = 72) => {
        if (!this.scene.isActive()) return;
        const now = this.time.now;
        if (now - this.lastSpellImpactAt < 60) return;
        this.lastSpellImpactAt = now;
        const hex = parseCssColorToHex(color, 0x7dd3fc);
        this.pulseBloom(Math.min(1.2, 0.65 + radiusPx / 260), 320);
        this.spawnPixelFlash(px, py, brightenHex(hex, 0.45), 1.1, 2.0, 130, false);
        this.spawnGlowHalo(px, py, hex, 0.35, Math.max(1.2, radiusPx / 38), 0.2, 300);
        this.setPulseLight(px, py, hex, Math.max(130, radiusPx * 1.5), 1.65, 280);
      },
      levelUpGlow: (px, py) => {
        if (!this.scene.isActive()) return;
        const now = this.time.now;
        if (now - this.lastLevelUpFxAt < 300) return;
        this.lastLevelUpFxAt = now;
        this.pulseBloom(1.35, 680);
        this.spawnGlowHalo(px, py, 0xfde047, 0.4, 2.8, 0.85, 620);
        this.burstEmitter?.setConfig({
          tint: [0x4ade80, 0xfde047],
          speed: { min: 26, max: 95 },
        });
        this.burstEmitter?.explode(12, px, py);
        bridge.ring(px, py, 110, "#facc15", 0.55);
        this.setPulseLight(px, py, 0xfde047, 280, 2.1, 650);
      },
      cameraZoomPulse: (peakZoom = 1.07, holdMs = 160, returnMs = 420) => {
        this.cameraZoomPulse(peakZoom, holdMs, returnMs);
      },
      impactStrike: (px, py, angleRad, color = "#fde047", heavy = false) => {
        if (!this.scene.isActive()) return;
        const hex = parseCssColorToHex(color, 0xfde047);
        const lineCount = heavy ? 3 : 2;
        for (let i = 0; i < lineCount; i++) {
          const offsetAngle = (i - (lineCount - 1) / 2) * 0.18;
          const a = angleRad + offsetAngle;
          const dist = heavy ? 26 : 16;
          const line = this.add
            .image(Math.round(px), Math.round(py), "phaser_fx_impact_line")
            .setRotation(a)
            .setScale(heavy ? 1.55 : 1.1, heavy ? 1.25 : 0.95)
            .setTint(i === 1 && heavy ? 0xffffff : brightenHex(hex, 0.35))
            .setAlpha(0.95)
            .setDepth(8)
            .setBlendMode(Phaser.BlendModes.ADD);
          this.tweens.add({
            targets: line,
            x: Math.round(px + Math.cos(a) * dist),
            y: Math.round(py + Math.sin(a) * dist),
            scaleX: heavy ? 2.1 : 1.5,
            alpha: 0,
            duration: heavy ? 175 : 135,
            ease: "Cubic.Out",
            onComplete: () => line.destroy(),
          });
        }
        if (this.burstEmitter) {
          const deg = Phaser.Math.RadToDeg(angleRad);
          this.burstEmitter.setConfig({
            tint: [hex, brightenHex(hex, 0.55)],
            speed: { min: heavy ? 55 : 32, max: heavy ? 145 : 92 },
            angle: { min: deg - 32, max: deg + 32 },
          });
          this.burstEmitter.explode(heavy ? 10 : 6, px, py);
          this.burstEmitter.setConfig({ angle: { min: 0, max: 360 } });
        }
        if (heavy) {
          this.pulseBloom(0.95, 240);
          this.setPulseLight(px, py, hex, 175, 1.85, 210);
        }
      },
      bossIntroCinematics: (px, py, color = "#c084fc") => {
        if (!this.scene.isActive()) return;
        const hex = parseCssColorToHex(color, 0xc084fc);
        if (this.zoomTween) {
          this.zoomTween.stop();
          this.zoomTween = null;
        }
        const isDesktop = this.cameras.main.width >= 900;
        this.zoomTween = this.tweens.add({
          targets: this.cameras.main,
          zoom: isDesktop ? 1.55 : 1.18,
          duration: 600,
          ease: "Sine.easeInOut",
          onComplete: () => {
            this.zoomTween = null;
          },
        });
        const convergeRing = this.add
          .image(px, py, "phaser_fx_ring")
          .setScale(2.6)
          .setTint(hex)
          .setAlpha(0.55)
          .setDepth(7)
          .setBlendMode(Phaser.BlendModes.ADD);
        this.tweens.add({
          targets: convergeRing,
          scale: 0.25,
          alpha: 0,
          duration: 580,
          ease: "Cubic.In",
          onComplete: () => convergeRing.destroy(),
        });
        this.spawnGlowHalo(px, py, hex, 1.8, 0.45, 0.5, 580);
        this.setPulseLight(px, py, hex, 260, 1.9, 650);
      },
      bossIntroSlam: (px, py, color = "#c084fc") => {
        if (!this.scene.isActive()) return;
        const hex = parseCssColorToHex(color, 0xc084fc);
        this.pulseBloom(1.55, 850);
        this.triggerShockwaveWarp(1.07, 210);
        this.spawnGlowHalo(px, py, hex, 0.7, 4.1, 0.9, 820);
        bridge.ring(px, py, 155, color, 0.55);
        bridge.ring(px, py, 210, "#ffffff", 0.72);
        this.burstEmitter?.setConfig({
          tint: [hex, brightenHex(hex, 0.5), 0xffffff],
          speed: { min: 45, max: 165 },
          angle: { min: 0, max: 360 },
        });
        this.burstEmitter?.explode(18, px, py);
        this.setPulseLight(px, py, hex, 320, 2.4, 900);
        const r = Math.round(((hex >> 16) & 255) * 0.24);
        const g = Math.round(((hex >> 8) & 255) * 0.24);
        const b = Math.round((hex & 255) * 0.24);
        this.cameras.main.flash(180, r, g, b, false);
        if (this.zoomTween) {
          this.zoomTween.stop();
          this.zoomTween = null;
        }
        this.zoomTween = this.tweens.add({
          targets: this.cameras.main,
          zoom: 1,
          delay: 500,
          duration: 600,
          ease: "Sine.InOut",
          onComplete: () => {
            this.zoomTween = null;
          },
        });
      },
    };

    this.fxBridge = bridge;
    window.__phaserWorldActive = true;
    window.__phaserFx = bridge;
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.bloomTween?.stop();
      this.bloomTween = null;
      this.zoomTween?.stop();
      this.zoomTween = null;
      this.cameras.main.setZoom(1);
      (runtime as { cameraZoom?: number }).cameraZoom = 1;
      this.fxBridge = null;
      window.__phaserWorldActive = false;
      window.__phaserFx = undefined;
    });
  }

  update(time: number): void {
    const gameCanvas = document.getElementById("game-canvas") as HTMLCanvasElement | null;
    const host = document.getElementById("phaser-world-layer");
    if (gameCanvas && host) {
      this.syncCanvasGeometry(gameCanvas, host, time);
    }

    const isMobile = this.isMobileDevice();
    const quality =
      (runtime.meta as { settings?: { graphicsQuality?: string } } | null)?.settings?.graphicsQuality ?? "high";
    this.baseBloomStrength = quality === "medium" ? 0.24 : 0.36;
    if (this.bloomEffect) {
      this.bloomEffect.active = !isMobile && quality !== "low";
      if (quality !== this.lastQuality && !this.bloomTween) {
        this.bloomEffect.strength = this.baseBloomStrength;
      }
    }

    const state = runtime.state as StateLike | null;
    const menuEl = document.getElementById("main-menu");
    const menuOpen = Boolean(menuEl && !menuEl.hidden);
    const active = Boolean(state?.level && state?.player && !menuOpen && runtime.isCanvasVisible);

    if (!active || !state?.level || !state.player) {
      this.setAllTilesHidden();
      this.embers?.setVisible(false);
      this.zoomTween?.stop();
      this.zoomTween = null;
      this.cameras.main.setZoom(1);
      (runtime as { cameraZoom?: number }).cameraZoom = 1;
      this.hasLastPlayerPos = false;
      this.lastQuality = quality;
      return;
    }

    if (!this.zoomTween) {
      const introRem = state.bossIntroTimer ?? 0;
      if (introRem > 0) {
        let blend = 1;
        if (introRem <= 0.65) {
          const t = Math.max(0, Math.min(1, introRem / 0.65));
          blend = t * t * (3 - 2 * t);
        }
        const isMob = typeof window !== "undefined" && window.innerWidth <= 900;
        this.cameras.main.setZoom(1 + (isMob ? 0.16 : 0.36) * blend);
      } else {
        const isSmallScreen = typeof window !== "undefined" && (window.innerWidth <= 1050 || window.innerHeight <= 620);
        const targetZoom = state.isHookWars ? (isSmallScreen ? 1 : 0.9) : 1;
        if (this.cameras.main.zoom !== targetZoom) {
          this.cameras.main.setZoom(targetZoom);
        }
      }
    }
    (runtime as { cameraZoom?: number }).cameraZoom = this.cameras.main.zoom;
    this.embers?.setVisible(quality !== "low");
    const shake = (runtime as { shakeOffset?: { x: number; y: number } }).shakeOffset;
    const sx = shake ? shake.x : 0;
    const sy = shake ? shake.y : 0;
    this.cameras.main.setScroll(Math.round(camera.x - sx), Math.round(camera.y - sy));

    const lvl = state.level;
    const actId = lvl.act?.id ?? 1;
    const usePvpAtm = Boolean(state.isPvp && !lvl.isCoopSanctum);
    const themeKey = usePvpAtm ? 10 + (lvl.pvpMap?.id ?? 0) : Math.min(4, Math.max(1, actId));
    const atm = usePvpAtm
      ? (PVP_MAP_ATMOSPHERE[lvl.pvpMap?.id ?? 0] ?? PVP_MAP_ATMOSPHERE[0])
      : (ACT_ATMOSPHERE[Math.min(4, Math.max(1, actId))] ?? ACT_ATMOSPHERE[1]);
    const hwLightHex = (lvl as { hookMapCfg?: { lightHex?: number } })?.hookMapCfg?.lightHex ?? 0x38bdf8;
    const hwAmbientHex = (lvl as { hookMapId?: string })?.hookMapId === "lava"
      ? 0xe2c8b8
      : (lvl as { hookMapId?: string })?.hookMapId === "void"
        ? 0xc8c2e8
        : 0xf1f5f9;
    this.currentAmbientColor = state.isHookWars ? hwAmbientHex : atm.ambient;
    this.currentTorchColor = state.isHookWars ? hwLightHex : atm.torchColor;

    const cam = this.cameras.main;
    const camMovedForEmbers =
      Number.isNaN(this.lastEmberCamX) ||
      Math.abs(cam.scrollX - this.lastEmberCamX) >= 32 ||
      Math.abs(cam.scrollY - this.lastEmberCamY) >= 32;

    if ((themeKey !== this.lastActThemeId || quality !== this.lastQuality || camMovedForEmbers) && this.embers) {
      this.lastActThemeId = themeKey;
      this.lastQuality = quality;
      this.lastEmberCamX = cam.scrollX;
      this.lastEmberCamY = cam.scrollY;
      const freq = quality === "medium" ? Math.round(atm.frequency * 1.6) : atm.frequency;
      if (this.embers.texture.key !== atm.texture) {
        this.embers.setTexture(atm.texture);
      }
      this.embers.setConfig({
        x: { min: cam.scrollX - 40, max: cam.scrollX + Math.max(320, cam.width) + 40 },
        y: { min: cam.scrollY - 40, max: cam.scrollY + Math.max(240, cam.height) + 40 },
        tint: atm.tints,
        speedY: atm.speedY,
        speedX: atm.speedX,
        scale: atm.scale,
        alpha: atm.alpha,
        lifespan: atm.lifespan,
        frequency: freq,
        rotate: atm.rotate ?? { min: 0, max: 0 },
      });
    } else {
      this.lastQuality = quality;
    }

    const sheetKey = this.resolveTileSheetKey(lvl, state.player.heroClass);
    const hasSheet = this.textures.exists(sheetKey);
    const isAct2 = actId === 2;
    const isAct4 = actId === 4;
    const floorQuad = lvl.mirrorFloorTileIdx ?? lvl.act?.floorTileIdx ?? 0;
    const bossRoom = lvl.isBossFloor && lvl.rooms?.length ? lvl.rooms[lvl.rooms.length - 1] : null;
    if (bossRoom && !this.textures.exists("boss_arena_tile")) {
      const c = document.createElement("canvas");
      c.width = 16;
      c.height = 16;
      const g = c.getContext("2d");
      if (g) {
        g.fillStyle = "#262e40";
        g.fillRect(0, 0, 16, 16);
        g.fillStyle = "#2c364b";
        g.fillRect(2, 2, 12, 12);
        g.fillStyle = "#242c3d";
        g.fillRect(4, 4, 8, 8);
        g.fillStyle = "#36425c";
        g.fillRect(1, 1, 14, 1);
        g.fillRect(1, 1, 1, 14);
        g.fillStyle = "#181e2b";
        g.fillRect(1, 14, 14, 1);
        g.fillRect(14, 1, 1, 14);
        g.fillStyle = "#10141f";
        g.fillRect(0, 0, 16, 1);
        g.fillRect(0, 0, 1, 16);
        g.fillStyle = "#4b5875";
        g.fillRect(2, 2, 1, 1);
        g.fillRect(13, 2, 1, 1);
        g.fillRect(2, 13, 1, 1);
        g.fillRect(13, 13, 1, 1);
      }
      this.textures.addCanvas("boss_arena_tile", c);
      this.textures.get("boss_arena_tile").setFilter(Phaser.Textures.FilterMode.NEAREST);
      this.attachNormalMapToTexture("boss_arena_tile");
    }

    this.tilesHidden = false;
    const zoom = Math.max(0.5, cam.zoom || 1);
    const viewW = cam.width / zoom;
    const viewH = cam.height / zoom;
    const centerX = cam.scrollX + cam.width * 0.5;
    const centerY = cam.scrollY + cam.height * 0.5;
    const minX = Math.max(0, Math.floor((centerX - viewW * 0.5) / TILE_SIZE) - 2);
    const maxX = Math.min(MAP_W - 1, Math.ceil((centerX + viewW * 0.5) / TILE_SIZE) + 2);
    const minY = Math.max(0, Math.floor((centerY - viewH * 0.5) / TILE_SIZE) - 2);
    const maxY = Math.min(MAP_H - 1, Math.ceil((centerY + viewH * 0.5) / TILE_SIZE) + 2);

    const prev = this.lastTileBounds;
    if (prev.maxX >= prev.minX && prev.maxY >= prev.minY) {
      const py0 = Math.max(0, prev.minY);
      const py1 = Math.min(MAP_H - 1, prev.maxY);
      const px0 = Math.max(0, prev.minX);
      const px1 = Math.min(MAP_W - 1, prev.maxX);
      for (let y = py0; y <= py1; y++) {
        for (let x = px0; x <= px1; x++) {
          if (x < minX || x > maxX || y < minY || y > maxY) {
            this.tileSprites[y]?.[x]?.setVisible(false);
            this.wallShadows[y]?.[x]?.setVisible(false);
          }
        }
      }
    }
    this.lastTileBounds = { minX, maxX, minY, maxY };

    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const sprite = this.tileSprites[y]?.[x];
        const shadow = this.wallShadows[y]?.[x];
        if (!sprite) continue;

        const explored = Boolean(lvl.explored?.[y]?.[x]);
        if (!explored || !hasSheet) {
          sprite.setVisible(false);
          shadow?.setVisible(false);
          continue;
        }

        const tile = lvl.grid[y][x];
        const isVis = Boolean(lvl.visible?.[y]?.[x]);
        const isBossArenaFloor =
          Boolean(bossRoom) &&
          tile !== TILE.WALL &&
          x >= bossRoom!.x &&
          x < bossRoom!.x + bossRoom!.w &&
          y >= bossRoom!.y &&
          y < bossRoom!.y + bossRoom!.h;

        if (isBossArenaFloor) {
          if (sprite.texture.key !== "boss_arena_tile") {
            sprite.setTexture("boss_arena_tile");
            sprite.setDisplaySize(TILE_SIZE, TILE_SIZE);
          }
          sprite.setVisible(true);
          sprite.setTint(0xe2e8f0);
        } else {
          const quad = tile === TILE.WALL ? 2 : floorQuad;
          if (sprite.texture.key !== sheetKey || Number(sprite.frame.name) !== quad) {
            sprite.setTexture(sheetKey, quad);
            sprite.setDisplaySize(TILE_SIZE, TILE_SIZE);
          }

          sprite.setVisible(true);
          if (tile === TILE.WALL) {
            sprite.setTint(isAct4 ? (sheetKey === "act4_fire_knight" ? 0x7c8db3 : 0x9ca4bd) : isAct2 ? 0x9aa3b2 : 0xaab2c4);
          } else if (isAct4) {
            sprite.setTint(sheetKey === "act4_fire_knight" ? 0x8ea4d2 : 0xcad3e8);
          } else if (isAct2) {
            sprite.setTint(0xd2d8e3);
          } else if (quad === 3) {
            sprite.setTint(0xdce2f0);
          } else {
            sprite.setTint(0xe8ecf5);
          }
        }
        sprite.setAlpha(isVis ? 1 : 0.58);

        if (shadow) {
          const hasNorthWall = tile !== TILE.WALL && y > 0 && lvl.grid[y - 1]?.[x] === TILE.WALL;
          shadow.setVisible(hasNorthWall);
          if (hasNorthWall) {
            shadow.setAlpha(isVis ? 1 : 0.45);
          }
        }
      }
    }

    this.updateDynamicLights(state, time);
    this.syncPropsAndBossLighting(state);
    this.updatePostFx(state, time, quality);
    this.emitLocalPropSparks(state, time, quality);
    this.emitProjectileTrails(state, time, quality);

    const p = state.player;
    this.updateMovementFx(p, time, quality);
    const curFloor = state.floor ?? 1;
    const curPvp = Boolean(state.isPvp);
    if (this.lastFloorNum !== curFloor || this.lastIsPvp !== curPvp) {
      this.lastFloorNum = curFloor;
      this.lastIsPvp = curPvp;
      cam.fadeIn(360, 6, 8, 13);
      if (this.light2dEnabled && quality !== "low") {
        const pxFx = cam.postFX.addPixelate(8);
        this.tweens.add({
          targets: pxFx,
          amount: 1,
          duration: 340,
          ease: "Cubic.Out",
          onComplete: () => {
            cam.postFX.remove(pxFx);
          },
        });
      }
      if (this.burstEmitter && quality !== "low") {
        this.burstEmitter.setConfig({ tint: [this.currentTorchColor, 0xfde047, 0xffffff] });
        this.burstEmitter.explode(8, p.x * TILE_SIZE, p.y * TILE_SIZE);
      }
    }
    if (this.lastLevel > 0 && p.level > this.lastLevel) {
      this.fxBridge?.levelUpGlow(p.x * TILE_SIZE, p.y * TILE_SIZE);
    }
    if (this.lastHp > 0 && p.hp < this.lastHp) {
      this.burstEmitter?.setConfig({ tint: [0xf87171, 0xfb923c] });
      this.burstEmitter?.explode(4, p.x * TILE_SIZE, p.y * TILE_SIZE);
    }
    this.lastLevel = p.level;
    this.lastHp = p.hp;
  }

  private triggerShockwaveWarp(peakAmount = 1.06, durationMs = 190): void {
    if (!this.light2dEnabled || !this.scene.isActive() || this.lastQuality === "low" || this.activeBarrelEffect) return;
    const cam = this.cameras.main;
    const barrel = cam.postFX.addBarrel(1.0);
    this.activeBarrelEffect = barrel;
    this.tweens.add({
      targets: barrel,
      amount: peakAmount,
      duration: Math.round(durationMs * 0.4),
      ease: "Quad.Out",
      yoyo: true,
      hold: 15,
      onComplete: () => {
        cam.postFX.remove(barrel);
        if (this.activeBarrelEffect === barrel) {
          this.activeBarrelEffect = null;
        }
      },
    });
  }

  private pulseBloom(targetStrength = 0.9, durationMs = 320): void {
    if (!this.bloomEffect || !this.bloomEffect.active || !this.scene.isActive()) return;
    if (this.bloomTween) {
      this.bloomTween.stop();
      this.bloomTween = null;
    }
    this.bloomEffect.strength = Math.max(this.bloomEffect.strength, Math.min(1.65, targetStrength));
    this.bloomTween = this.tweens.add({
      targets: this.bloomEffect,
      strength: this.baseBloomStrength,
      duration: Math.max(120, durationMs),
      ease: "Cubic.Out",
      onComplete: () => {
        this.bloomTween = null;
      },
    });
  }

  private spawnGlowHalo(
    px: number,
    py: number,
    hex: number,
    startScale: number,
    endScale: number,
    alpha: number,
    durationMs: number
  ): void {
    if (!this.scene.isActive()) return;
    const halo = this.add
      .image(px, py, "phaser_fx_glow")
      .setScale(startScale)
      .setTint(hex)
      .setAlpha(alpha)
      .setDepth(7)
      .setBlendMode(Phaser.BlendModes.ADD);
    this.tweens.add({
      targets: halo,
      scale: endScale,
      alpha: 0,
      duration: Math.max(100, durationMs),
      ease: "Cubic.Out",
      onComplete: () => halo.destroy(),
    });
  }

  private spawnPixelFlash(
    px: number,
    py: number,
    hex: number,
    startScale: number,
    endScale: number,
    durationMs: number,
    useCritStar = false
  ): void {
    if (!this.scene.isActive()) return;
    const tex = useCritStar ? "phaser_fx_crit_star" : "phaser_fx_hit_spark";
    const flash = this.add
      .image(Math.round(px), Math.round(py), tex)
      .setScale(startScale)
      .setTint(hex)
      .setAlpha(0.95)
      .setDepth(8)
      .setBlendMode(Phaser.BlendModes.ADD);
    this.tweens.add({
      targets: flash,
      scale: endScale,
      alpha: 0,
      duration: Math.max(80, durationMs),
      ease: "Cubic.Out",
      onComplete: () => flash.destroy(),
    });
  }

  private updatePostFx(state: StateLike, time: number, quality: string): void {
    const p = state.player;
    if (!p) return;
    const isMobile = this.isMobileDevice();
    if (this.vignetteEffect) {
      const hpRatio = (p.maxHp ?? 0) > 0 ? p.hp / (p.maxHp ?? 1) : 1;
      const lowHp = p.hp > 0 && hpRatio <= 0.3;
      const urgentVignette = lowHp || (state.bossIntroTimer ?? 0) > 0 || Boolean(p.ultCharge?.isEclipse);
      this.vignetteEffect.active = isMobile || quality === "low" ? urgentVignette : true;
      if (this.vignetteEffect.active) {
        if (lowHp) {
          const pulse = 0.5 + 0.5 * Math.sin(time * 0.0085);
          this.vignetteEffect.radius = 0.84;
          this.vignetteEffect.strength = 0.36 + pulse * 0.16;
        } else if ((state.bossIntroTimer ?? 0) > 0 || p.ultCharge?.isEclipse) {
          this.vignetteEffect.radius = 0.85;
          this.vignetteEffect.strength = 0.44;
        } else {
          this.vignetteEffect.radius = 0.92;
          this.vignetteEffect.strength = 0.28;
        }
      }
    }
    if (this.colorMatrixEffect) {
      const mood = (state.dyingTimer ?? 0) > 0 ? "dying" : (p.chilled ?? 0) > 0 ? "chilled" : "normal";
      this.colorMatrixEffect.active = mood !== "normal";
      if (mood !== this.lastColorMood) {
        this.lastColorMood = mood;
        this.colorMatrixEffect.reset();
        if (mood === "dying") {
          this.colorMatrixEffect.saturate(-0.78);
        } else if (mood === "chilled") {
          this.colorMatrixEffect.saturate(-0.22);
          this.colorMatrixEffect.brightness(1.04);
        }
      }
    }
  }

  private emitProjectileTrails(state: StateLike, time: number, quality: string): void {
    const isMobile = this.isMobileDevice();
    if (quality === "low" || (isMobile && quality !== "high") || !this.propSparkEmitter || time < this.nextProjTrailAt) return;
    this.nextProjTrailAt = time + (isMobile ? 100 : quality === "medium" ? 85 : 48);
    const projs = state.projectiles ?? [];
    const maxTrails = Math.min(isMobile ? 3 : 6, projs.length);
    for (let i = 0; i < maxTrails; i++) {
      const pr = projs[i];
      const hex = parseCssColorToHex(pr.color, 0x7dd3fc);
      this.propSparkEmitter.setConfig({ tint: [hex, 0xffffff] });
      this.propSparkEmitter.explode(1, pr.x * TILE_SIZE, pr.y * TILE_SIZE);
    }
  }

  private emitLocalPropSparks(state: StateLike, time: number, quality: string): void {
    const isMobile = this.isMobileDevice();
    if (quality === "low" || (isMobile && quality !== "high") || !this.propSparkEmitter || !state.level || time < this.nextPropSparkAt) return;
    this.nextPropSparkAt = time + (isMobile ? 520 : quality === "medium" ? 420 : 260);
    const props = state.level.props ?? [];
    for (const prop of props) {
      if (!state.level.visible?.[prop.y]?.[prop.x]) continue;
      if (prop.kind === "torch" && Math.random() < 0.35) {
        let px = prop.x * TILE_SIZE + TILE_SIZE / 2 + (Math.random() - 0.5) * 6;
        let py = prop.y * TILE_SIZE + TILE_SIZE * 0.25;
        if (state.level.grid[prop.y - 1]?.[prop.x] === TILE.WALL) py -= 16;
        if (state.level.grid[prop.y]?.[prop.x - 1] === TILE.WALL) px -= 8;
        else if (state.level.grid[prop.y]?.[prop.x + 1] === TILE.WALL) px += 8;
        this.propSparkEmitter.setConfig({ tint: [this.currentTorchColor, 0xfde047] });
        this.propSparkEmitter.explode(1, px, py);
      } else if (prop.kind === "well" && !prop.used && Math.random() < 0.35) {
        const px = prop.x * TILE_SIZE + TILE_SIZE / 2 + (Math.random() - 0.5) * 10;
        const py = prop.y * TILE_SIZE + TILE_SIZE * 0.4;
        this.propSparkEmitter.setConfig({ tint: [0x38bdf8, 0xa5f3fc] });
        this.propSparkEmitter.explode(1, px, py);
      } else if (prop.kind === "shrine" && !prop.used && Math.random() < 0.4) {
        const px = prop.x * TILE_SIZE + TILE_SIZE / 2 + (Math.random() - 0.5) * 10;
        const py = prop.y * TILE_SIZE + TILE_SIZE * 0.35;
        this.propSparkEmitter.setConfig({ tint: [0xfde047, 0xc084fc] });
        this.propSparkEmitter.explode(1, px, py);
      }
    }
  }

  private cameraZoomPulse(peakZoom = 1.07, holdMs = 160, returnMs = 420): void {
    if (!this.scene.isActive()) return;
    const peak = Phaser.Math.Clamp(peakZoom, 1.02, 1.1);
    if (this.zoomTween) {
      this.zoomTween.stop();
      this.zoomTween = null;
    }
    this.zoomTween = this.tweens.add({
      targets: this.cameras.main,
      zoom: peak,
      duration: 130,
      ease: "Cubic.Out",
      onComplete: () => {
        if (!this.scene.isActive()) {
          this.zoomTween = null;
          return;
        }
        this.zoomTween = this.tweens.add({
          targets: this.cameras.main,
          zoom: 1,
          delay: Math.max(0, holdMs),
          duration: Math.max(120, returnMs),
          ease: "Sine.Out",
          onComplete: () => {
            this.zoomTween = null;
          },
        });
      },
    });
  }

  private updateMovementFx(
    p: NonNullable<StateLike["player"]>,
    time: number,
    quality: string
  ): void {
    const dist = this.hasLastPlayerPos ? Math.hypot(p.x - this.lastPlayerX, p.y - this.lastPlayerY) : 0;
    this.lastPlayerX = p.x;
    this.lastPlayerY = p.y;
    this.hasLastPlayerPos = true;

    if (quality !== "low" && dist > 0.002 && dist < 1.5) {
      this.stepDistAccum += dist;
      if (this.stepDistAccum >= 0.62) {
        this.stepDistAccum = 0;
        this.dustEmitter?.explode(2, p.x * TILE_SIZE, p.y * TILE_SIZE + 10);
      }
    }

    if ((p.dashTimer ?? 0) > 0 && time >= this.nextDashGhostAt) {
      this.nextDashGhostAt = time + 36;
      const tint = CLASS_DASH_TINT[p.heroClass ?? "gilded"] ?? 0xfacc15;
      const ghost = this.add
        .image(Math.round(p.x * TILE_SIZE), Math.round(p.y * TILE_SIZE - 4), "phaser_fx_dash_ghost")
        .setFlipX(Boolean(p.facingLeft))
        .setTint(tint)
        .setAlpha(0.55)
        .setDepth(5)
        .setBlendMode(Phaser.BlendModes.ADD);
      this.tweens.add({
        targets: ghost,
        alpha: 0,
        scaleY: 0.9,
        duration: 200,
        ease: "Cubic.Out",
        onComplete: () => ghost.destroy(),
      });
      this.burstEmitter?.setConfig({
        tint: [tint, brightenHex(tint, 0.45)],
        speed: { min: 14, max: 42 },
      });
      this.burstEmitter?.explode(2, p.x * TILE_SIZE, p.y * TILE_SIZE + 8);
    }
  }

  private attachTileNormalMaps(): void {
    const keys = [
      "dungeon_tiles",
      "act4_tiles",
      "act4_fire_knight",
      "act4_green_sylvan",
      "act4_purple_arcane",
      "prop_anvil",
      "prop_chest_closed",
      "prop_chest_open",
      "prop_torch",
      "prop_shrine_magic",
      "prop_shrine_aegis",
      "prop_shrine_blood",
      "prop_shrine_depleted",
      "boss_relief_sigil",
    ];
    for (const key of keys) {
      this.attachNormalMapToTexture(key);
    }
  }

  private attachNormalMapToTexture(key: string): void {
    if (!this.textures.exists(key)) return;
    const tex = this.textures.get(key);
    if (tex.dataSource && tex.dataSource.length > 0) return;
    const srcImg = tex.getSourceImage();
    if (!(srcImg instanceof HTMLImageElement || srcImg instanceof HTMLCanvasElement)) return;
    const w = srcImg.width || (srcImg instanceof HTMLImageElement ? srcImg.naturalWidth : 0);
    const h = srcImg.height || (srcImg instanceof HTMLImageElement ? srcImg.naturalHeight : 0);
    if (w <= 0 || h <= 0) return;
    try {
      const srcCanvas = document.createElement("canvas");
      srcCanvas.width = w;
      srcCanvas.height = h;
      const srcCtx = srcCanvas.getContext("2d");
      if (!srcCtx) return;
      srcCtx.drawImage(srcImg, 0, 0);
      const pixels = srcCtx.getImageData(0, 0, w, h).data;

      const lum = new Float32Array(w * h);
      for (let i = 0, p = 0; i < lum.length; i++, p += 4) {
        lum[i] = pixels[p] * 0.299 + pixels[p + 1] * 0.587 + pixels[p + 2] * 0.114;
      }

      const normCanvas = document.createElement("canvas");
      normCanvas.width = w;
      normCanvas.height = h;
      const normCtx = normCanvas.getContext("2d");
      if (!normCtx) return;
      const out = normCtx.createImageData(w, h);
      const outData = out.data;

      for (let y = 0; y < h; y++) {
        const ym = y > 0 ? y - 1 : 0;
        const yp = y < h - 1 ? y + 1 : h - 1;
        for (let x = 0; x < w; x++) {
          const xm = x > 0 ? x - 1 : 0;
          const xp = x < w - 1 ? x + 1 : w - 1;

          const tl = lum[ym * w + xm];
          const tc = lum[ym * w + x];
          const tr = lum[ym * w + xp];
          const ml = lum[y * w + xm];
          const mr = lum[y * w + xp];
          const bl = lum[yp * w + xm];
          const bc = lum[yp * w + x];
          const br = lum[yp * w + xp];

          const dx = tr + 2 * mr + br - (tl + 2 * ml + bl);
          const dy = bl + 2 * bc + br - (tl + 2 * tc + tr);

          let nx = -dx * 0.012;
          let ny = dy * 0.012;
          let nz = 1.0;
          const invLen = 1 / Math.hypot(nx, ny, nz);
          nx *= invLen;
          ny *= invLen;
          nz *= invLen;

          const idx = (y * w + x) * 4;
          outData[idx] = Math.round((nx * 0.5 + 0.5) * 255);
          outData[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
          outData[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
          outData[idx + 3] = 255;
        }
      }

      normCtx.putImageData(out, 0, 0);
      tex.setDataSource(normCanvas);
    } catch {
      /* ignore tainted or unavailable source canvas */
    }
  }

  private syncPropsAndBossLighting(state: StateLike): void {
    const lvl = state.level;
    if (!lvl || !this.light2dEnabled) {
      (window as { __phaserPropsActive?: boolean }).__phaserPropsActive = false;
      return;
    }

    let propIdx = 0;
    let renderedAnyProp = false;
    const props = lvl.props ?? [];
    const b = this.lastTileBounds;
    const hasBounds = b.maxX >= b.minX && b.maxY >= b.minY;
    for (const pr of props) {
      if (hasBounds && (pr.x < b.minX - 1 || pr.x > b.maxX + 1 || pr.y < b.minY - 1 || pr.y > b.maxY + 1)) continue;
      if (!lvl.explored?.[pr.y]?.[pr.x]) continue;
      let texKey: string | null = null;
      let drawX = pr.x * TILE_SIZE + TILE_SIZE * 0.5;
      let drawY = pr.y * TILE_SIZE + TILE_SIZE * 0.5;
      let drawW = TILE_SIZE - 4;
      let drawH = TILE_SIZE - 4;
      let alpha = lvl.visible?.[pr.y]?.[pr.x] ? 1 : 0.58;

      if (pr.kind === "anvil") {
        texKey = "prop_anvil";
        drawW = 36;
        drawH = 36;
        drawY -= 2;
      } else if (pr.kind === "shrine") {
        texKey = pr.used
          ? "prop_shrine_depleted"
          : pr.shrineId === "blood"
            ? "prop_shrine_blood"
            : pr.shrineId === "aegis"
              ? "prop_shrine_aegis"
              : "prop_shrine_magic";
        drawW = 36;
        drawH = 36;
        drawY -= 3;
        if (pr.used) alpha *= 0.88;
      } else if (pr.kind === "chest" || pr.kind === "trial_chest") {
        texKey = pr.opened ? "prop_chest_open" : "prop_chest_closed";
      } else if (pr.kind === "torch") {
        texKey = "prop_torch";
        if (lvl.grid[pr.y - 1]?.[pr.x] === TILE.WALL) drawY -= 17;
        else if (lvl.grid[pr.y + 1]?.[pr.x] === TILE.WALL) drawY += 4;
        if (lvl.grid[pr.y]?.[pr.x - 1] === TILE.WALL) drawX -= 9;
        else if (lvl.grid[pr.y]?.[pr.x + 1] === TILE.WALL) drawX += 9;
      }

      if (!texKey || !this.textures.exists(texKey)) continue;
      renderedAnyProp = true;
      let sp = this.propSprites[propIdx];
      if (!sp) {
        sp = this.add.image(drawX, drawY, texKey).setDepth(2);
        sp.setPipeline("Light2D");
        this.propSprites.push(sp);
      } else if (sp.texture.key !== texKey) {
        sp.setTexture(texKey);
      }
      sp.setPosition(drawX, drawY);
      sp.setDisplaySize(drawW, drawH);
      sp.setAlpha(alpha);
      sp.setVisible(true);
      propIdx += 1;
    }

    while (propIdx < this.propSprites.length) {
      this.propSprites[propIdx++].setVisible(false);
    }
    (window as { __phaserPropsActive?: boolean }).__phaserPropsActive = renderedAnyProp;

    const aliveBoss = (lvl.enemies ?? []).find((e) => e.isBoss && e.hp > 0);
    if (aliveBoss && this.textures.exists("boss_relief_sigil") && lvl.visible?.[Math.floor(aliveBoss.y)]?.[Math.floor(aliveBoss.x)]) {
      if (!this.bossReliefSprite) {
        this.bossReliefSprite = this.add.image(0, 0, "boss_relief_sigil").setDepth(2);
        this.bossReliefSprite.setPipeline("Light2D");
      }
      const accentHex = parseCssColorToHex(aliveBoss.bossAccent || aliveBoss.color, 0xfacc15);
      this.bossReliefSprite
        .setPosition(aliveBoss.x * TILE_SIZE, aliveBoss.y * TILE_SIZE + 8)
        .setDisplaySize(54, 28)
        .setTint(accentHex)
        .setAlpha(0.75)
        .setVisible(true);
    } else if (this.bossReliefSprite) {
      this.bossReliefSprite.setVisible(false);
    }
  }

  private setPulseLight(px: number, py: number, hex: number, radius: number, intensity: number, durationMs: number): void {
    if (!this.pulseLight || !this.light2dEnabled) return;
    this.pulseLight.setPosition(px, py);
    this.pulseLight.setColor(hex);
    this.pulseLight.setRadius(radius);
    this.pulseLight.setIntensity(intensity);
    this.pulseLightExpiresAt = this.time.now + durationMs;
  }

  private syncCanvasGeometry(gameCanvas: HTMLCanvasElement, host: HTMLElement, time: number): void {
    const cw = Math.max(1, gameCanvas.width);
    const ch = Math.max(1, gameCanvas.height);
    const resized = cw !== this.lastResizeW || ch !== this.lastResizeH;
    if (resized) {
      this.lastResizeW = cw;
      this.lastResizeH = ch;
      this.scale.resize(cw, ch);
    }

    if (resized || time >= this.nextGeomSyncAt) {
      this.nextGeomSyncAt = time + 250;
      const left = gameCanvas.offsetLeft;
      const top = gameCanvas.offsetTop;
      const width = gameCanvas.clientWidth;
      const height = gameCanvas.clientHeight;
      if (left !== this.lastHostLeft) {
        this.lastHostLeft = left;
        host.style.left = `${left}px`;
      }
      if (top !== this.lastHostTop) {
        this.lastHostTop = top;
        host.style.top = `${top}px`;
      }
      if (width !== this.lastHostW) {
        this.lastHostW = width;
        host.style.width = `${width}px`;
      }
      if (height !== this.lastHostH) {
        this.lastHostH = height;
        host.style.height = `${height}px`;
      }
    }
  }

  private resolveTileSheetKey(lvl: NonNullable<StateLike["level"]>, heroClass?: string): string {
    let key = lvl.act?.tileSheet;
    if (lvl.act?.id === 4 || key === "act4_tiles") {
      key = heroClass === "mage" ? "act4_purple_arcane" : heroClass === "ranger" ? "act4_green_sylvan" : "act4_fire_knight";
    }
    if (key && this.textures.exists(key)) return key;
    return "dungeon_tiles";
  }

  private updateDynamicLights(state: StateLike, time: number): void {
    if (!this.light2dEnabled || !state.player || !state.level) return;

    const p = state.player;
    const actId = state.level.act?.id ?? 1;
    let targetAmbient = this.currentAmbientColor;
    if (!state.isPvp) {
      if (actId === 2) {
        const forgePulse = (Math.sin(time * 0.0022) + 1) * 0.5;
        targetAmbient = lerpHexColor(this.currentAmbientColor, 0xb87456, forgePulse * 0.16);
      } else if (actId === 3) {
        const voidPulse = (Math.sin(time * 0.0018) + 1) * 0.5;
        targetAmbient = lerpHexColor(this.currentAmbientColor, 0x5c4b8a, voidPulse * 0.3);
      }
    }

    const aliveBoss = (state.level.enemies ?? []).find((e) => e.isBoss && e.hp > 0);
    const bossAccentHex = aliveBoss
      ? parseCssColorToHex(aliveBoss.bossAccent ?? aliveBoss.color, BOSS_ACCENT_COLOR[aliveBoss.id ?? ""] ?? 0xc084fc)
      : 0xc084fc;

    let showBossLight = false;
    let showEclipseLight = false;

    if ((state.bossIntroTimer ?? 0) > 0 && aliveBoss) {
      targetAmbient = 0x685f7a;
      if (this.bossAuraLight) {
        this.bossAuraLight.setPosition(aliveBoss.x * TILE_SIZE, aliveBoss.y * TILE_SIZE);
        this.bossAuraLight.setColor(bossAccentHex);
        this.bossAuraLight.setRadius(340);
        this.bossAuraLight.setIntensity(2.45 + Math.sin(time * 0.012) * 0.22);
        showBossLight = true;
      }
    } else if (state.player.ultCharge?.isEclipse) {
      targetAmbient = 0x7c2d42;
      if (this.eclipseLight) {
        this.eclipseLight.setPosition(p.x * TILE_SIZE, p.y * TILE_SIZE);
        this.eclipseLight.setColor(0xf43f5e);
        this.eclipseLight.setRadius(290);
        this.eclipseLight.setIntensity(1.95 + Math.sin(time * 0.015) * 0.25);
        showEclipseLight = true;
      }
    } else if (state.player.ultCharge) {
      const uc = state.player.ultCharge as { timer?: number; duration?: number; radius?: number; rankIdx?: number; spell?: { radii?: number[] } };
      const prog = Math.max(0, Math.min(1, 1 - (uc.timer ?? 0) / Math.max(0.1, uc.duration ?? 2.0)));
      const radTiles = uc.radius ?? uc.spell?.radii?.[uc.rankIdx ?? 0] ?? 2.8;
      const radPx = radTiles * TILE_SIZE;
      targetAmbient = 0x463a1e;
      if (this.eclipseLight) {
        this.eclipseLight.setPosition(p.x * TILE_SIZE, p.y * TILE_SIZE);
        this.eclipseLight.setColor(0xfacc15);
        this.eclipseLight.setRadius(radPx * (0.9 + prog * 0.3));
        this.eclipseLight.setIntensity(0.85 + prog * 0.65 + Math.sin(time * 0.015) * 0.1);
        showEclipseLight = true;
      }
    } else if (aliveBoss?.enraged) {
      targetAmbient = BOSS_PHASE2_AMBIENT[aliveBoss.id ?? ""] ?? 0x853f36;
      if (this.bossAuraLight) {
        this.bossAuraLight.setPosition(aliveBoss.x * TILE_SIZE, aliveBoss.y * TILE_SIZE);
        this.bossAuraLight.setColor(bossAccentHex);
        this.bossAuraLight.setRadius(215);
        this.bossAuraLight.setIntensity(1.5 + Math.sin(time * 0.008) * 0.22);
        showBossLight = true;
      }
    }

    if (this.bossAuraLight && !showBossLight) {
      this.bossAuraLight.setIntensity(0);
    }
    if (this.eclipseLight && !showEclipseLight) {
      this.eclipseLight.setIntensity(0);
    }

    this.smoothedAmbientColor = lerpHexColor(this.smoothedAmbientColor, targetAmbient, 0.08);
    this.lights.setAmbientColor(this.smoothedAmbientColor);

    if (this.playerLight) {
      this.playerLight.setPosition(p.x * TILE_SIZE, p.y * TILE_SIZE);
      this.playerLight.setColor(CLASS_LIGHT_COLOR[p.heroClass ?? "gilded"] ?? 0xffe4a0);
      this.playerLight.setIntensity(1.8 + Math.sin(time * 0.005) * 0.06);
    }

    if (this.stairsLight) {
      const sp = state.level.stairsPos;
      const exp = sp ? Boolean(state.level.explored?.[sp.y]?.[sp.x]) : false;
      if (sp && exp) {
        this.stairsLight.setPosition(sp.x * TILE_SIZE + TILE_SIZE / 2, sp.y * TILE_SIZE + TILE_SIZE / 2);
        this.stairsLight.setIntensity(0.95 + Math.sin(time * 0.006) * 0.2);
      } else {
        this.stairsLight.setIntensity(0);
      }
    }

    if (this.pulseLight && time >= this.pulseLightExpiresAt) {
      this.pulseLight.setIntensity(0);
    }

    const isMobile = this.isMobileDevice();
    const quality =
      (runtime.meta as { settings?: { graphicsQuality?: string } } | null)?.settings?.graphicsQuality ?? "high";
    const maxTorches = isMobile
      ? quality === "low"
        ? 3
        : 5
      : quality === "low"
        ? 6
        : quality === "medium"
          ? 10
          : this.torchLights.length;
    const maxFxLights = isMobile
      ? quality === "low"
        ? 2
        : 3
      : quality === "low"
        ? 3
        : quality === "medium"
          ? 5
          : this.fxLights.length;

    let torchIdx = 0;
    const props = state.level.props ?? [];
    if (this.lastTorchLevelRef !== state.level || time >= this.nextTorchSortAt) {
      this.lastTorchLevelRef = state.level;
      this.nextTorchSortAt = time + 160;
      this.cachedVisibleTorches = props
        .filter((prop) => prop.kind === "torch" && Boolean(state.level?.visible?.[prop.y]?.[prop.x]))
        .sort((a, b) => {
          const da = (a.x - p.x) * (a.x - p.x) + (a.y - p.y) * (a.y - p.y);
          const db = (b.x - p.x) * (b.x - p.x) + (b.y - p.y) * (b.y - p.y);
          return da - db;
        });
    }
    for (const prop of this.cachedVisibleTorches) {
      if (torchIdx >= maxTorches || torchIdx >= this.torchLights.length) break;
      const light = this.torchLights[torchIdx++];
      let lx = prop.x * TILE_SIZE + TILE_SIZE / 2;
      let ly = prop.y * TILE_SIZE + TILE_SIZE / 2;
      if (state.level.grid[prop.y - 1]?.[prop.x] === TILE.WALL) ly -= 16;
      else if (state.level.grid[prop.y + 1]?.[prop.x] === TILE.WALL) ly += 4;
      if (state.level.grid[prop.y]?.[prop.x - 1] === TILE.WALL) lx -= 9;
      else if (state.level.grid[prop.y]?.[prop.x + 1] === TILE.WALL) lx += 9;
      light.setPosition(lx, ly);
      light.setRadius(225);
      light.setColor(this.currentTorchColor);
      light.setIntensity(1.6 + Math.sin(time * 0.011 + prop.x * 1.7 + prop.y) * 0.18);
    }
    if (!state.isPvp && Array.isArray(state.level?.voidOutposts)) {
      for (const vo of state.level.voidOutposts) {
        if (torchIdx >= maxTorches || torchIdx >= this.torchLights.length) break;
        if (state.level.explored?.[vo.y]?.[vo.x]) continue;
        const d = Math.hypot(vo.x + 0.5 - p.x, vo.y + 0.5 - p.y);
        if (d > 12.5) continue;
        const light = this.torchLights[torchIdx++];
        light.setPosition(vo.x * TILE_SIZE + TILE_SIZE / 2, vo.y * TILE_SIZE + TILE_SIZE / 2);
        light.setRadius(135);
        light.setColor(this.currentTorchColor);
        light.setIntensity(0.85 + Math.sin(time * 0.01 + (vo.phase ?? 0)) * 0.14);
      }
    }
    while (torchIdx < this.torchLights.length) {
      this.torchLights[torchIdx++].setIntensity(0);
    }

    let fxIdx = 0;
    if (state.isHookWars) {
      const r0 = state.level?.rooms?.[0];
      const hwHex = (state.level as { hookMapCfg?: { lightHex?: number } })?.hookMapCfg?.lightHex ?? 0x38bdf8;
      if (r0) {
        const rx = ((r0.x + r0.w / 2) * TILE_SIZE);
        for (const ryTile of [r0.y + 3, r0.y + Math.floor(r0.h / 2), r0.y + r0.h - 3]) {
          if (fxIdx >= maxFxLights || fxIdx >= this.fxLights.length) break;
          const light = this.fxLights[fxIdx++];
          light.setPosition(rx, ryTile * TILE_SIZE);
          light.setColor(hwHex);
          light.setRadius(210);
          light.setIntensity(1.35 + Math.sin(time * 0.005 + ryTile) * 0.2);
        }
      }
    }
    if (state.isCoopRaid) {
      for (const hero of [p, state.pvpOpponent]) {
        if (!hero?.isDowned || fxIdx >= maxFxLights || fxIdx >= this.fxLights.length) continue;
        const light = this.fxLights[fxIdx++];
        light.setPosition(hero.x * TILE_SIZE, hero.y * TILE_SIZE);
        light.setColor(0x4ade80);
        light.setRadius(185);
        light.setIntensity(2.1 + Math.sin(time * 0.014) * 0.55);
      }
      for (const sh of state.level?.coopShrines ?? []) {
        if ((sh.cd ?? 0) > 0 || fxIdx >= maxFxLights || fxIdx >= this.fxLights.length) continue;
        const light = this.fxLights[fxIdx++];
        light.setPosition(sh.x * TILE_SIZE, sh.y * TILE_SIZE);
        light.setColor(parseCssColorToHex(sh.color, 0xfbbf24));
        light.setRadius(135);
        light.setIntensity(1.25 + Math.sin(time * 0.008) * 0.25);
      }
      if (state.coopSeals?.active) {
        for (const seal of state.coopSeals.spots ?? []) {
          if (fxIdx >= maxFxLights || fxIdx >= this.fxLights.length) break;
          const light = this.fxLights[fxIdx++];
          light.setPosition(seal.x * TILE_SIZE, seal.y * TILE_SIZE);
          light.setColor(0x38bdf8);
          light.setRadius(150);
          light.setIntensity(1.75 + Math.sin(time * 0.015) * 0.4);
        }
      }
    }
    for (const proj of state.projectiles ?? []) {
      if (fxIdx >= maxFxLights || fxIdx >= this.fxLights.length) break;
      const light = this.fxLights[fxIdx++];
      light.setPosition(proj.x * TILE_SIZE, proj.y * TILE_SIZE);
      light.setColor(parseCssColorToHex(proj.color, 0x7dd3fc));
      light.setIntensity(1.1);
    }
    for (const ring of state.rings ?? []) {
      if (fxIdx >= maxFxLights || fxIdx >= this.fxLights.length) break;
      const light = this.fxLights[fxIdx++];
      light.setPosition(ring.x, ring.y);
      light.setColor(parseCssColorToHex(ring.color, 0xfde047));
      light.setIntensity(1.15);
    }
    while (fxIdx < this.fxLights.length) {
      this.fxLights[fxIdx++].setIntensity(0);
    }
  }

  private setAllTilesHidden(): void {
    if (this.tilesHidden) return;
    this.tilesHidden = true;
    this.lastTileBounds = { minX: 0, maxX: -1, minY: 0, maxY: -1 };
    for (let y = 0; y < this.tileSprites.length; y++) {
      for (let x = 0; x < this.tileSprites[y].length; x++) {
        this.tileSprites[y][x].setVisible(false);
        this.wallShadows[y]?.[x]?.setVisible(false);
      }
    }
    for (const sp of this.propSprites) sp.setVisible(false);
    this.bossReliefSprite?.setVisible(false);
    (window as { __phaserPropsActive?: boolean }).__phaserPropsActive = false;
  }

  private createCanvasTexture(
    key: string,
    width: number,
    height: number,
    draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
    nearest = false
  ): void {
    if (this.textures.exists(key)) return;
    const canvasTex = this.textures.createCanvas(key, width, height);
    const ctx = canvasTex?.getContext();
    if (!canvasTex || !ctx) return;
    draw(ctx, width, height);
    if (nearest) {
      canvasTex.setFilter(Phaser.Textures.FilterMode.NEAREST);
    }
    canvasTex.refresh();
  }

  private createTextures(): void {
    this.createCanvasTexture(
      "phaser_fx_hit_spark",
      6,
      6,
      (ctx) => {
        ctx.fillStyle = "rgba(255,255,255,1)";
        ctx.fillRect(2, 2, 2, 2);
        ctx.fillStyle = "rgba(255,255,255,0.75)";
        ctx.fillRect(2, 0, 2, 1);
        ctx.fillRect(2, 5, 2, 1);
        ctx.fillRect(0, 2, 1, 2);
        ctx.fillRect(5, 2, 1, 2);
      },
      true
    );

    this.createCanvasTexture(
      "phaser_fx_crit_star",
      12,
      12,
      (ctx) => {
        ctx.fillStyle = "rgba(255,255,255,1)";
        ctx.fillRect(5, 5, 2, 2);
        ctx.fillRect(5, 0, 1, 12);
        ctx.fillRect(6, 1, 1, 10);
        ctx.fillRect(0, 5, 12, 1);
        ctx.fillRect(1, 6, 10, 1);
        ctx.fillStyle = "rgba(255,255,255,0.55)";
        ctx.fillRect(3, 3, 1, 1);
        ctx.fillRect(8, 3, 1, 1);
        ctx.fillRect(3, 8, 1, 1);
        ctx.fillRect(8, 8, 1, 1);
      },
      true
    );

    this.createCanvasTexture(
      "phaser_wall_shadow",
      32,
      12,
      (ctx) => {
        ctx.fillStyle = "rgba(4,6,12,0.52)";
        ctx.fillRect(0, 0, 32, 4);
        ctx.fillStyle = "rgba(4,6,12,0.28)";
        ctx.fillRect(0, 4, 32, 4);
        ctx.fillStyle = "rgba(4,6,12,0.1)";
        ctx.fillRect(0, 8, 32, 4);
      },
      true
    );

    this.createCanvasTexture(
      "phaser_fx_spark",
      4,
      4,
      (ctx) => {
        ctx.fillStyle = "rgba(255,255,255,0.35)";
        ctx.fillRect(1, 0, 2, 1);
        ctx.fillRect(1, 3, 2, 1);
        ctx.fillRect(0, 1, 1, 2);
        ctx.fillRect(3, 1, 1, 2);
        ctx.fillStyle = "rgba(255,255,255,1)";
        ctx.fillRect(1, 1, 2, 2);
      },
      true
    );

    this.createCanvasTexture("phaser_fx_ring", 128, 128, (ctx, w) => {
      const c = w / 2;
      const grad = ctx.createRadialGradient(c, c, 36, c, c, 60);
      grad.addColorStop(0, "rgba(255,255,255,0)");
      grad.addColorStop(0.35, "rgba(255,255,255,0.18)");
      grad.addColorStop(0.62, "rgba(255,255,255,0.85)");
      grad.addColorStop(0.76, "rgba(255,255,255,0.95)");
      grad.addColorStop(0.9, "rgba(255,255,255,0.22)");
      grad.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, w);
    });

    this.createCanvasTexture(
      "phaser_fx_ember",
      4,
      6,
      (ctx) => {
        ctx.fillStyle = "rgba(255,255,255,1)";
        ctx.fillRect(1, 0, 2, 2);
        ctx.fillStyle = "rgba(255,255,255,0.65)";
        ctx.fillRect(1, 2, 2, 2);
        ctx.fillStyle = "rgba(255,255,255,0.3)";
        ctx.fillRect(1, 4, 2, 1);
      },
      true
    );

    this.createCanvasTexture(
      "phaser_fx_wisp",
      6,
      6,
      (ctx) => {
        ctx.fillStyle = "rgba(255,255,255,0.45)";
        ctx.fillRect(2, 1, 2, 1);
        ctx.fillRect(2, 4, 2, 1);
        ctx.fillRect(1, 2, 1, 2);
        ctx.fillRect(4, 2, 1, 2);
        ctx.fillStyle = "rgba(255,255,255,1)";
        ctx.fillRect(2, 2, 2, 2);
      },
      true
    );

    this.createCanvasTexture(
      "phaser_fx_shard",
      6,
      6,
      (ctx) => {
        ctx.fillStyle = "rgba(255,255,255,0.55)";
        ctx.fillRect(2, 0, 2, 1);
        ctx.fillRect(2, 5, 2, 1);
        ctx.fillRect(1, 1, 4, 4);
        ctx.fillStyle = "rgba(255,255,255,1)";
        ctx.fillRect(2, 1, 2, 4);
      },
      true
    );

    this.createCanvasTexture(
      "phaser_fx_dust",
      4,
      4,
      (ctx) => {
        ctx.fillStyle = "rgba(255,255,255,0.45)";
        ctx.fillRect(0, 0, 1, 1);
        ctx.fillRect(3, 3, 1, 1);
        ctx.fillStyle = "rgba(255,255,255,0.85)";
        ctx.fillRect(1, 1, 2, 2);
      },
      true
    );

    this.createCanvasTexture(
      "phaser_fx_dash_ghost",
      16,
      24,
      (ctx) => {
        ctx.fillStyle = "rgba(255,255,255,0.95)";
        // Pixel hero silhouette: hood/helm, shoulders, cloak torso, trailing hem
        ctx.fillRect(6, 2, 4, 4);
        ctx.fillRect(5, 6, 6, 2);
        ctx.fillRect(4, 8, 8, 6);
        ctx.fillRect(3, 14, 9, 4);
        ctx.fillStyle = "rgba(255,255,255,0.65)";
        ctx.fillRect(2, 16, 4, 4);
        ctx.fillRect(6, 18, 4, 3);
        ctx.fillStyle = "rgba(255,255,255,0.35)";
        ctx.fillRect(1, 19, 3, 2);
      },
      true
    );

    this.createCanvasTexture(
      "phaser_fx_impact_line",
      18,
      4,
      (ctx) => {
        ctx.fillStyle = "rgba(255,255,255,0.35)";
        ctx.fillRect(0, 1, 3, 2);
        ctx.fillRect(15, 1, 3, 2);
        ctx.fillStyle = "rgba(255,255,255,0.8)";
        ctx.fillRect(3, 1, 12, 2);
        ctx.fillStyle = "rgba(255,255,255,1)";
        ctx.fillRect(5, 0, 8, 4);
      },
      true
    );

    this.createCanvasTexture("phaser_fx_glow", 64, 64, (ctx, w) => {
      const c = w / 2;
      const grad = ctx.createRadialGradient(c, c, 0, c, c, c);
      grad.addColorStop(0, "rgba(255,255,255,0.9)");
      grad.addColorStop(0.25, "rgba(255,255,255,0.45)");
      grad.addColorStop(0.55, "rgba(255,255,255,0.14)");
      grad.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, w);
    });
  }
}
