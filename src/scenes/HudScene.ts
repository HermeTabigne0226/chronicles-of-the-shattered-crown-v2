import Phaser from "phaser";
import { HERO_CLASSES } from "../data/classes";
import { RARITIES } from "../data/items";
import { TILE } from "../dungeon/generator";
import { GAME_EVENTS, type EquipItem, type HudSnapshot, type MinimapData } from "../types";

interface SlotRefs {
  labelText: Phaser.GameObjects.Text;
  costText: Phaser.GameObjects.Text;
  cdOverlay: Phaser.GameObjects.Rectangle;
  cdText: Phaser.GameObjects.Text;
}

interface CircleSkillRefs {
  bg: Phaser.GameObjects.Arc;
  labelText: Phaser.GameObjects.Text;
  cdOverlay: Phaser.GameObjects.Arc;
  cdText: Phaser.GameObjects.Text;
}

export class HudScene extends Phaser.Scene {
  private classText!: Phaser.GameObjects.Text;
  private hpFill!: Phaser.GameObjects.Rectangle;
  private hpText!: Phaser.GameObjects.Text;
  private mpFill!: Phaser.GameObjects.Rectangle;
  private mpText!: Phaser.GameObjects.Text;
  private xpFill!: Phaser.GameObjects.Rectangle;
  private goldText!: Phaser.GameObjects.Text;
  private potionText!: Phaser.GameObjects.Text;
  private buffsText!: Phaser.GameObjects.Text;

  private floorText!: Phaser.GameObjects.Text;
  private bossContainer!: Phaser.GameObjects.Container;
  private bossNameText!: Phaser.GameObjects.Text;
  private bossFill!: Phaser.GameObjects.Rectangle;

  private minimapGfx!: Phaser.GameObjects.Graphics;

  private desktopBarContainer!: Phaser.GameObjects.Container;
  private spellSlots: SlotRefs[] = [];
  private dashSlot!: SlotRefs;
  private muteText!: Phaser.GameObjects.Text;
  private touchToggleText!: Phaser.GameObjects.Text;

  private touchEnabled = false;
  private touchContainer!: Phaser.GameObjects.Container;
  private joyPointerId: number | null = null;
  private joyBaseX = 94;
  private joyBaseY = 442;
  private joyThumb!: Phaser.GameObjects.Arc;
  private touchSpellBtns: CircleSkillRefs[] = [];
  private touchDashBtn!: CircleSkillRefs;
  private touchHpLabel!: Phaser.GameObjects.Text;
  private touchMpLabel!: Phaser.GameObjects.Text;
  private touchUseContainer!: Phaser.GameObjects.Container;
  private touchUseText!: Phaser.GameObjects.Text;

  private interactText!: Phaser.GameObjects.Text;
  private deathOverlay!: Phaser.GameObjects.Container;

  private modalContainer!: Phaser.GameObjects.Container;
  private lastModalKey = "";

  constructor() {
    super({ key: "HudScene" });
  }

  create(): void {
    const { width, height } = this.scale;
    const cx = width / 2;

    this.spellSlots = [];
    this.touchSpellBtns = [];
    this.lastModalKey = "";
    this.joyPointerId = null;

    // Top-left hero stats panel
    this.add.rectangle(12, 12, 236, 102, 0x090c14, 0.86).setOrigin(0).setStrokeStyle(1, 0x5c4a2b);

    this.classText = this.add.text(22, 19, "LV 1  Gilded Knight", {
      fontFamily: "Georgia, serif",
      fontSize: "12px",
      fontStyle: "bold",
      color: "#f4cf7c",
    });

    this.goldText = this.add
      .text(238, 19, "25g", { fontSize: "12px", fontStyle: "bold", color: "#fde047" })
      .setOrigin(1, 0);

    // HP
    this.add.rectangle(22, 40, 216, 13, 0x261218).setOrigin(0).setStrokeStyle(1, 0x4b242c);
    this.hpFill = this.add.rectangle(23, 41, 214, 11, 0xd94343).setOrigin(0);
    this.hpText = this.add
      .text(130, 46, "120 / 120", { fontSize: "9px", fontStyle: "bold", color: "#ffffff" })
      .setOrigin(0.5);

    // MP
    this.add.rectangle(22, 57, 216, 11, 0x101c2d).setOrigin(0).setStrokeStyle(1, 0x243b59);
    this.mpFill = this.add.rectangle(23, 58, 214, 9, 0x3b82f6).setOrigin(0);
    this.mpText = this.add
      .text(130, 62, "60 / 60", { fontSize: "9px", fontStyle: "bold", color: "#e8f2ff" })
      .setOrigin(0.5);

    // XP
    this.add.rectangle(22, 73, 216, 5, 0x1a1d2b).setOrigin(0);
    this.xpFill = this.add.rectangle(22, 73, 0, 5, 0x4ade80).setOrigin(0);

    this.potionText = this.add.text(22, 85, "[H] HP x3   [G] MP x2", {
      fontSize: "11px",
      color: "#a7f3d0",
    });

    this.buffsText = this.add.text(14, 120, "", {
      fontSize: "11px",
      fontStyle: "bold",
      color: "#fde047",
      stroke: "#06080d",
      strokeThickness: 3,
    });

    // Top-center Floor & Boss bar
    this.floorText = this.add
      .text(cx, 18, "Act I: The Goblin Catacombs — Floor 1", {
        fontFamily: "Georgia, serif",
        fontSize: "13px",
        fontStyle: "bold",
        color: "#f4cf7c",
        stroke: "#06080d",
        strokeThickness: 3,
      })
      .setOrigin(0.5, 0);

    const bossBg = this.add.rectangle(cx, 54, 260, 16, 0x1a0d14, 0.92).setStrokeStyle(1, 0x991b1b);
    this.bossFill = this.add.rectangle(cx - 128, 54, 256, 12, 0xeab308).setOrigin(0, 0.5);
    this.bossNameText = this.add
      .text(cx, 39, "Royal Goblin King", {
        fontSize: "11px",
        fontStyle: "bold",
        color: "#fca5a5",
        stroke: "#06080d",
        strokeThickness: 3,
      })
      .setOrigin(0.5, 1);
    this.bossContainer = this.add.container(0, 0, [bossBg, this.bossFill, this.bossNameText]).setVisible(false);

    // Top-right Minimap + Touch, Bag & Mute buttons
    const mapCell = 4;
    const mapW = 36 * mapCell;
    const mapH = 24 * mapCell;
    this.add
      .rectangle(width - 12, 12, mapW + 8, mapH + 8, 0x090c14, 0.88)
      .setOrigin(1, 0)
      .setStrokeStyle(1, 0x5c4a2b);
    this.minimapGfx = this.add.graphics({ x: width - 16 - mapW, y: 16 });

    const btnY = mapH + 34;
    const touchBtn = this.add
      .rectangle(width - 148, btnY, 50, 22, 0x161c2e, 0.92)
      .setStrokeStyle(1, 0x5c4a2b)
      .setInteractive({ useHandCursor: true });
    this.touchToggleText = this.add
      .text(width - 148, btnY, "TOUCH", { fontSize: "9px", fontStyle: "bold", color: "#94a3b8" })
      .setOrigin(0.5);
    touchBtn.on("pointerdown", () => this.setTouchMode(!this.touchEnabled));

    const bagBtn = this.add
      .rectangle(width - 90, btnY, 54, 22, 0x161c2e, 0.92)
      .setStrokeStyle(1, 0x5c4a2b)
      .setInteractive({ useHandCursor: true });
    this.add.text(width - 90, btnY, "[I] Bag", { fontSize: "10px", color: "#f4cf7c" }).setOrigin(0.5);
    bagBtn.on("pointerdown", () => this.game.events.emit(GAME_EVENTS.OPEN_INVENTORY));

    const muteBtn = this.add
      .rectangle(width - 35, btnY, 44, 22, 0x161c2e, 0.92)
      .setStrokeStyle(1, 0x5c4a2b)
      .setInteractive({ useHandCursor: true });
    this.muteText = this.add.text(width - 35, btnY, "SFX", { fontSize: "10px", color: "#86efac" }).setOrigin(0.5);
    muteBtn.on("pointerdown", () => this.game.events.emit(GAME_EVENTS.TOGGLE_MUTE));

    // Desktop 5-slot action bar
    this.desktopBarContainer = this.add.container(0, 0);
    const slotY = height - 34;
    const slotGap = 98;
    const startX = cx - slotGap * 2;
    const keyLabels = ["1 / Q", "2", "3", "4"];
    for (let i = 0; i < 4; i++) {
      this.spellSlots.push(this.createSkillSlot(startX + i * slotGap, slotY, keyLabels[i], `Spell ${i + 1}`));
    }
    this.dashSlot = this.createSkillSlot(startX + 4 * slotGap, slotY, "SHIFT", "Dash");

    // Mobile Touch Controls
    this.buildTouchControls(width, height);

    // Interact hint (desktop)
    this.interactText = this.add
      .text(cx, height - 78, "", {
        fontSize: "12px",
        fontStyle: "bold",
        color: "#fde68a",
        backgroundColor: "#0f1320",
        padding: { x: 10, y: 5 },
      })
      .setOrigin(0.5)
      .setVisible(false);

    // Modal container (Inventory & Shop)
    this.modalContainer = this.add.container(0, 0).setDepth(200).setVisible(false);

    // Tappable Death overlay
    const backdrop = this.add.rectangle(cx, height / 2, width, height, 0x05030a, 0.78).setInteractive();
    const title = this.add
      .text(cx, height / 2 - 42, "YOU FELL IN THE DUNGEON", {
        fontFamily: "Georgia, serif",
        fontSize: "28px",
        fontStyle: "bold",
        color: "#f87171",
      })
      .setOrigin(0.5);
    const sub = this.add
      .text(cx, height / 2 - 8, "Tap a button below or press R / ESC", {
        fontSize: "13px",
        color: "#cbd5e1",
      })
      .setOrigin(0.5);

    const respawnBtn = this.add
      .rectangle(cx - 102, height / 2 + 40, 176, 42, 0x1b3324)
      .setStrokeStyle(2, 0x4ade80)
      .setInteractive({ useHandCursor: true });
    const respawnTxt = this.add
      .text(cx - 102, height / 2 + 40, "NEW RUN [R]", { fontSize: "13px", fontStyle: "bold", color: "#86efac" })
      .setOrigin(0.5);
    respawnBtn.on("pointerdown", () => this.game.events.emit(GAME_EVENTS.PLAYER_RESPAWN));

    const menuBtn = this.add
      .rectangle(cx + 102, height / 2 + 40, 176, 42, 0x251b38)
      .setStrokeStyle(2, 0xe0b254)
      .setInteractive({ useHandCursor: true });
    const menuTxt = this.add
      .text(cx + 102, height / 2 + 40, "CLASS SELECT [ESC]", { fontSize: "13px", fontStyle: "bold", color: "#fbe6b2" })
      .setOrigin(0.5);
    menuBtn.on("pointerdown", () => this.game.events.emit(GAME_EVENTS.RETURN_MENU));

    this.deathOverlay = this.add
      .container(0, 0, [backdrop, title, sub, respawnBtn, respawnTxt, menuBtn, menuTxt])
      .setDepth(300)
      .setVisible(false);

    // Auto-enable touch controls on touch / coarse-pointer devices
    const hasTouch =
      this.sys.game.device.input.touch ||
      (typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches);
    this.setTouchMode(hasTouch);

    const onUpdate = (snapshot: HudSnapshot) => this.applySnapshot(snapshot);
    this.game.events.on(GAME_EVENTS.HUD_UPDATE, onUpdate);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.game.events.off(GAME_EVENTS.HUD_UPDATE, onUpdate);
    });
  }

  private setTouchMode(enabled: boolean): void {
    this.touchEnabled = enabled;
    this.touchToggleText.setColor(enabled ? "#4ade80" : "#94a3b8");
    this.desktopBarContainer.setVisible(!enabled);
    this.touchContainer.setVisible(enabled);
    this.game.events.emit(GAME_EVENTS.TOUCH_MODE_CHANGED, enabled);
    if (!enabled) {
      this.joyPointerId = null;
      this.joyThumb.setPosition(this.joyBaseX, this.joyBaseY);
      this.game.events.emit(GAME_EVENTS.TOUCH_MOVE, { x: 0, y: 0 });
      this.game.events.emit(GAME_EVENTS.TOUCH_ATTACK_END);
    }
  }

  private buildTouchControls(width: number, height: number): void {
    this.touchContainer = this.add.container(0, 0).setDepth(120);

    // Virtual Joystick (bottom-left)
    this.joyBaseX = 94;
    this.joyBaseY = height - 98;
    const joyRing = this.add
      .circle(this.joyBaseX, this.joyBaseY, 52, 0x090c14, 0.55)
      .setStrokeStyle(2, 0x82673d, 0.85);
    const joyHit = this.add
      .circle(this.joyBaseX, this.joyBaseY, 68, 0xffffff, 0.001)
      .setInteractive();
    this.joyThumb = this.add
      .circle(this.joyBaseX, this.joyBaseY, 22, 0xf4cf7c, 0.72)
      .setStrokeStyle(2, 0xfef08a, 0.9);

    this.touchContainer.add([joyRing, joyHit, this.joyThumb]);

    const updateStick = (pointer: Phaser.Input.Pointer) => {
      const dx = pointer.x - this.joyBaseX;
      const dy = pointer.y - this.joyBaseY;
      const dist = Math.hypot(dx, dy);
      const maxR = 44;
      const clamped = dist > maxR && dist > 0 ? maxR / dist : 1;
      this.joyThumb.setPosition(this.joyBaseX + dx * clamped, this.joyBaseY + dy * clamped);
      const nx = dist > 4 ? (dx / Math.max(dist, maxR)) : 0;
      const ny = dist > 4 ? (dy / Math.max(dist, maxR)) : 0;
      this.game.events.emit(GAME_EVENTS.TOUCH_MOVE, { x: nx, y: ny });
    };

    joyHit.on("pointerdown", (pointer: Phaser.Input.Pointer) => {
      this.joyPointerId = pointer.id;
      updateStick(pointer);
    });

    const onPointerMove = (pointer: Phaser.Input.Pointer) => {
      if (this.joyPointerId === pointer.id) {
        updateStick(pointer);
      }
    };
    const onPointerUp = (pointer: Phaser.Input.Pointer) => {
      if (this.joyPointerId === pointer.id) {
        this.joyPointerId = null;
        this.joyThumb.setPosition(this.joyBaseX, this.joyBaseY);
        this.game.events.emit(GAME_EVENTS.TOUCH_MOVE, { x: 0, y: 0 });
      }
    };

    this.input.on("pointermove", onPointerMove);
    this.input.on("pointerup", onPointerUp);
    this.input.on("pointerupoutside", onPointerUp);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.input.off("pointermove", onPointerMove);
      this.input.off("pointerup", onPointerUp);
      this.input.off("pointerupoutside", onPointerUp);
    });

    // Right Action Cluster
    const atkX = width - 82;
    const atkY = height - 82;
    const atkBg = this.add
      .circle(atkX, atkY, 34, 0x2c1b1d, 0.85)
      .setStrokeStyle(2, 0xf4cf7c)
      .setInteractive();
    const atkTxt = this.add
      .text(atkX, atkY, "ATK", { fontSize: "13px", fontStyle: "bold", color: "#fbe6b2" })
      .setOrigin(0.5);
    atkBg.on("pointerdown", () => {
      atkBg.setScale(0.93);
      this.game.events.emit(GAME_EVENTS.TOUCH_ATTACK_START);
    });
    const endAtk = () => {
      atkBg.setScale(1);
      this.game.events.emit(GAME_EVENTS.TOUCH_ATTACK_END);
    };
    atkBg.on("pointerup", endAtk);
    atkBg.on("pointerout", endAtk);
    this.touchContainer.add([atkBg, atkTxt]);

    // Dash + 4 Spells arc
    this.touchDashBtn = this.createCircleButton(width - 164, height - 50, 22, "DASH", 0x38bdf8, () => {
      this.game.events.emit(GAME_EVENTS.TOUCH_DASH);
    });

    const spellCoords = [
      { x: width - 168, y: height - 104 },
      { x: width - 142, y: height - 154 },
      { x: width - 92, y: height - 176 },
      { x: width - 42, y: height - 152 },
    ];
    spellCoords.forEach((pt, idx) => {
      this.touchSpellBtns.push(
        this.createCircleButton(pt.x, pt.y, 21, `S${idx + 1}`, 0xa855f7, () => {
          this.game.events.emit(GAME_EVENTS.TOUCH_SPELL, idx);
        })
      );
    });

    // HP & MP quick potions
    const hpBg = this.add
      .rectangle(width - 224, height - 44, 50, 28, 0x261218, 0.88)
      .setStrokeStyle(1, 0xef4444)
      .setInteractive();
    this.touchHpLabel = this.add
      .text(width - 224, height - 44, "HP 3", { fontSize: "10px", fontStyle: "bold", color: "#fca5a5" })
      .setOrigin(0.5);
    hpBg.on("pointerdown", () => this.game.events.emit(GAME_EVENTS.TOUCH_POTION_HP));

    const mpBg = this.add
      .rectangle(width - 224, height - 80, 50, 28, 0x101c2d, 0.88)
      .setStrokeStyle(1, 0x3b82f6)
      .setInteractive();
    this.touchMpLabel = this.add
      .text(width - 224, height - 80, "MP 2", { fontSize: "10px", fontStyle: "bold", color: "#93c5fd" })
      .setOrigin(0.5);
    mpBg.on("pointerdown", () => this.game.events.emit(GAME_EVENTS.TOUCH_POTION_MP));

    this.touchContainer.add([hpBg, this.touchHpLabel, mpBg, this.touchMpLabel]);

    // Contextual USE button
    const useX = width - 224;
    const useY = height - 134;
    const useBg = this.add
      .circle(useX, useY, 24, 0x251e10, 0.92)
      .setStrokeStyle(2, 0xfacc15)
      .setInteractive();
    this.touchUseText = this.add
      .text(useX, useY, "USE", { fontSize: "11px", fontStyle: "bold", color: "#fde047" })
      .setOrigin(0.5);
    useBg.on("pointerdown", () => this.game.events.emit(GAME_EVENTS.TOUCH_INTERACT));
    this.touchUseContainer = this.add.container(0, 0, [useBg, this.touchUseText]).setVisible(false);
    this.touchContainer.add(this.touchUseContainer);
  }

  private createCircleButton(
    x: number,
    y: number,
    radius: number,
    label: string,
    strokeHex: number,
    onPress: () => void
  ): CircleSkillRefs {
    const bg = this.add
      .circle(x, y, radius, 0x0d101b, 0.88)
      .setStrokeStyle(2, strokeHex)
      .setInteractive();
    const labelText = this.add
      .text(x, y, label, { fontSize: "10px", fontStyle: "bold", color: "#f8fafc" })
      .setOrigin(0.5);
    const cdOverlay = this.add.circle(x, y, radius, 0x05070c, 0.78).setVisible(false);
    const cdText = this.add
      .text(x, y, "", { fontSize: "11px", fontStyle: "bold", color: "#ffffff" })
      .setOrigin(0.5)
      .setVisible(false);

    bg.on("pointerdown", () => {
      bg.setScale(0.92);
      onPress();
    });
    bg.on("pointerup", () => bg.setScale(1));
    bg.on("pointerout", () => bg.setScale(1));

    this.touchContainer.add([bg, labelText, cdOverlay, cdText]);
    return { bg, labelText, cdOverlay, cdText };
  }

  private createSkillSlot(x: number, y: number, keyHint: string, label: string): SlotRefs {
    const bg = this.add.rectangle(x, y, 92, 46, 0x0d101b, 0.92).setStrokeStyle(1, 0x5c4a2b);
    const keyTxt = this.add.text(x - 40, y - 16, keyHint, { fontSize: "9px", fontStyle: "bold", color: "#f4cf7c" });
    const costText = this.add
      .text(x + 40, y - 16, "", { fontSize: "9px", color: "#60a5fa" })
      .setOrigin(1, 0);
    const labelText = this.add
      .text(x, y + 6, label, { fontSize: "10px", color: "#e2e8f0", align: "center" })
      .setOrigin(0.5);

    const cdOverlay = this.add.rectangle(x, y, 92, 46, 0x05070c, 0.78).setVisible(false);
    const cdText = this.add
      .text(x, y, "", { fontSize: "13px", fontStyle: "bold", color: "#ffffff" })
      .setOrigin(0.5)
      .setVisible(false);

    this.desktopBarContainer.add([bg, keyTxt, costText, labelText, cdOverlay, cdText]);
    return { labelText, costText, cdOverlay, cdText };
  }

  private applySnapshot(s: HudSnapshot): void {
    const def = HERO_CLASSES[s.heroClass];
    const { stats, cooldowns } = s;

    this.classText.setText(`LV ${stats.level}  ${def.name}`).setColor(def.accentColor);
    this.goldText.setText(`${stats.gold}g`);
    this.potionText.setText(`[H] HP x${stats.potions}   [G] MP x${stats.manaPotions}`);

    this.hpFill.width = 214 * Phaser.Math.Clamp(stats.hp / stats.maxHp, 0, 1);
    this.hpText.setText(`${Math.ceil(stats.hp)} / ${stats.maxHp}`);

    this.mpFill.width = 214 * Phaser.Math.Clamp(stats.mp / stats.maxMp, 0, 1);
    this.mpText.setText(`${Math.floor(stats.mp)} / ${stats.maxMp}`);

    this.xpFill.width = 216 * Phaser.Math.Clamp(stats.xp / stats.xpToNext, 0, 1);

    this.buffsText.setText(
      s.buffs.map((b) => (b.remainingSec > 0 ? `${b.label} (${b.remainingSec}s)` : b.label)).join("  •  ")
    );

    this.floorText.setText(`${s.actName} — Floor ${s.floor}`);
    this.muteText.setText(s.muted ? "MUTE" : "SFX").setColor(s.muted ? "#f87171" : "#86efac");

    s.spells.forEach((sp, i) => {
      const slot = this.spellSlots[i];
      if (slot) {
        slot.labelText.setText(sp.name).setColor(sp.color);
        slot.costText.setText(`${sp.mpCost}`);
        this.updateCooldownSlot(slot.cdOverlay, slot.cdText, sp.remainingMs);
      }

      const tBtn = this.touchSpellBtns[i];
      if (tBtn) {
        const shortName = sp.name.split(" ")[0].slice(0, 5).toUpperCase();
        tBtn.labelText.setText(shortName).setColor(sp.color);
        tBtn.bg.setStrokeStyle(2, Phaser.Display.Color.HexStringToColor(sp.color).color);
        this.updateCircleCooldown(tBtn.cdOverlay, tBtn.cdText, sp.remainingMs);
      }
    });

    this.dashSlot.labelText.setText(def.dashName);
    this.updateCooldownSlot(this.dashSlot.cdOverlay, this.dashSlot.cdText, cooldowns.dashRemaining);
    this.updateCircleCooldown(this.touchDashBtn.cdOverlay, this.touchDashBtn.cdText, cooldowns.dashRemaining);

    this.touchHpLabel.setText(`HP ${stats.potions}`);
    this.touchMpLabel.setText(`MP ${stats.manaPotions}`);

    if (s.boss) {
      this.bossContainer.setVisible(true);
      this.bossNameText.setText(`${s.boss.name} (${s.boss.hp}/${s.boss.maxHp})`);
      this.bossFill.width = 256 * Phaser.Math.Clamp(s.boss.hp / s.boss.maxHp, 0, 1);
    } else {
      this.bossContainer.setVisible(false);
    }

    const showTouch = this.touchEnabled && s.modalMode === "none" && !s.isDead;
    this.touchContainer.setVisible(showTouch);
    this.desktopBarContainer.setVisible(!this.touchEnabled);

    if (s.interactHint && !s.isDead && s.modalMode === "none") {
      this.interactText.setText(s.interactHint).setVisible(!this.touchEnabled);
      this.touchUseContainer.setVisible(this.touchEnabled);
      this.touchUseText.setText(s.interactHint.includes("Descend") ? "STAIRS" : "USE");
    } else {
      this.interactText.setVisible(false);
      this.touchUseContainer.setVisible(false);
    }

    this.deathOverlay.setVisible(s.isDead);
    this.drawMinimap(s.minimap, def.accentHex);
    this.syncModal(s);
  }

  private updateCooldownSlot(
    overlay: Phaser.GameObjects.Rectangle,
    label: Phaser.GameObjects.Text,
    remainingMs: number
  ): void {
    if (remainingMs > 20) {
      overlay.setVisible(true);
      label.setText((remainingMs / 1000).toFixed(1)).setVisible(true);
    } else {
      overlay.setVisible(false);
      label.setVisible(false);
    }
  }

  private updateCircleCooldown(
    overlay: Phaser.GameObjects.Arc,
    label: Phaser.GameObjects.Text,
    remainingMs: number
  ): void {
    if (remainingMs > 20) {
      overlay.setVisible(true);
      label.setText((remainingMs / 1000).toFixed(1)).setVisible(true);
    } else {
      overlay.setVisible(false);
      label.setVisible(false);
    }
  }

  private syncModal(s: HudSnapshot): void {
    if (s.modalMode === "none" || s.isDead) {
      this.modalContainer.setVisible(false);
      this.lastModalKey = "none";
      return;
    }

    const key =
      s.modalMode +
      ":" +
      s.stats.gold +
      ":" +
      s.stats.attackDamage +
      ":" +
      s.stats.defense +
      ":" +
      s.bag.map((b) => b.uid).join(",") +
      ":" +
      [s.equipment.weapon?.uid, s.equipment.armor?.uid, s.equipment.ring?.uid].join(",");

    if (key === this.lastModalKey) return;
    this.lastModalKey = key;

    this.modalContainer.removeAll(true);
    this.modalContainer.setVisible(true);

    const { width, height } = this.scale;
    const cx = width / 2;
    const cy = height / 2;

    const blocker = this.add.rectangle(cx, cy, width, height, 0x05070c, 0.72).setInteractive();
    const panel = this.add.rectangle(cx, cy, 620, 380, 0x0f1422, 0.96).setStrokeStyle(2, 0x82673d);
    const closeBtn = this.add
      .rectangle(cx + 286, cy - 168, 28, 24, 0x2b1720)
      .setStrokeStyle(1, 0xf87171)
      .setInteractive({ useHandCursor: true });
    const closeTxt = this.add.text(cx + 286, cy - 168, "X", { fontSize: "12px", color: "#fca5a5" }).setOrigin(0.5);
    closeBtn.on("pointerdown", () => this.game.events.emit(GAME_EVENTS.CLOSE_MODAL));

    this.modalContainer.add([blocker, panel, closeBtn, closeTxt]);

    if (s.modalMode === "inventory") {
      this.renderInventoryModal(s, cx, cy);
    } else {
      this.renderShopModal(s, cx, cy);
    }
  }

  private formatItemStats(item: EquipItem): string {
    const parts: string[] = [];
    if (item.atk) parts.push(`+${item.atk} ATK`);
    if (item.def) parts.push(`+${item.def} DEF`);
    if (item.maxHp) parts.push(`+${item.maxHp} HP`);
    if (item.crit) parts.push(`+${item.crit}% CRIT`);
    return parts.join(" ");
  }

  private renderInventoryModal(s: HudSnapshot, cx: number, cy: number): void {
    const title = this.add.text(
      cx - 290,
      cy - 172,
      `EQUIPMENT & BAG  —  ATK ${s.stats.attackDamage}  DEF ${s.stats.defense}  CRIT ${s.stats.critChance}%`,
      {
        fontFamily: "Georgia, serif",
        fontSize: "14px",
        fontStyle: "bold",
        color: "#f4cf7c",
      }
    );
    this.modalContainer.add(title);

    const slots: Array<{ label: string; item: EquipItem | null; x: number }> = [
      { label: "WEAPON", item: s.equipment.weapon, x: cx - 196 },
      { label: "ARMOR", item: s.equipment.armor, x: cx },
      { label: "RING", item: s.equipment.ring, x: cx + 196 },
    ];

    for (const sl of slots) {
      const box = this.add.rectangle(sl.x, cy - 110, 182, 62, 0x151c2e).setStrokeStyle(1, 0x3b4866);
      const lbl = this.add.text(sl.x - 82, cy - 134, sl.label, { fontSize: "9px", color: "#94a3b8" });
      const name = this.add.text(sl.x - 82, cy - 119, sl.item ? sl.item.name : "Empty", {
        fontSize: "11px",
        fontStyle: "bold",
        color: sl.item ? RARITIES[sl.item.rarity].color : "#64748b",
      });
      const stat = this.add.text(sl.x - 82, cy - 101, sl.item ? this.formatItemStats(sl.item) : "—", {
        fontSize: "10px",
        color: "#cbd5e1",
      });
      this.modalContainer.add([box, lbl, name, stat]);
    }

    const bagHeader = this.add.text(cx - 290, cy - 66, `BAG (${s.bag.length}/12) — Tap item to Equip, or $ to Sell`, {
      fontSize: "11px",
      color: "#cbd5e1",
    });
    this.modalContainer.add(bagHeader);

    s.bag.forEach((item, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const bx = cx - 148 + col * 296;
      const by = cy - 26 + row * 38;
      const rColor = RARITIES[item.rarity];

      const rowBg = this.add
        .rectangle(bx, by, 240, 32, 0x141a2b)
        .setStrokeStyle(1, rColor.hex)
        .setInteractive({ useHandCursor: true });
      rowBg.on("pointerdown", () => this.game.events.emit(GAME_EVENTS.EQUIP_ITEM, item.uid));

      const iName = this.add.text(bx - 112, by - 11, item.name, {
        fontSize: "11px",
        fontStyle: "bold",
        color: rColor.color,
      });
      const iStats = this.add.text(bx - 112, by + 2, this.formatItemStats(item), {
        fontSize: "9px",
        color: "#cbd5e1",
      });

      const sellBtn = this.add
        .rectangle(bx + 136, by, 34, 32, 0x261f12)
        .setStrokeStyle(1, 0xeab308)
        .setInteractive({ useHandCursor: true });
      const sellTxt = this.add
        .text(bx + 136, by, `$${item.sellValue}`, { fontSize: "10px", fontStyle: "bold", color: "#fde047" })
        .setOrigin(0.5);
      sellBtn.on("pointerdown", () => this.game.events.emit(GAME_EVENTS.SELL_ITEM, item.uid));

      this.modalContainer.add([rowBg, iName, iStats, sellBtn, sellTxt]);
    });
  }

  private renderShopModal(s: HudSnapshot, cx: number, cy: number): void {
    const title = this.add.text(cx - 290, cy - 172, `DUNGEON MERCHANT  —  Your Gold: ${s.stats.gold}g`, {
      fontFamily: "Georgia, serif",
      fontSize: "16px",
      fontStyle: "bold",
      color: "#fde047",
    });
    this.modalContainer.add(title);

    s.shopOffers.forEach((offer, idx) => {
      const oy = cy - 78 + idx * 82;
      const canAfford = s.stats.gold >= offer.cost;

      const card = this.add.rectangle(cx, oy, 560, 66, 0x151c2e).setStrokeStyle(1, 0x3b4866);
      const lbl = this.add.text(cx - 262, oy - 18, offer.label, {
        fontSize: "14px",
        fontStyle: "bold",
        color: "#f8fafc",
      });
      const desc = this.add.text(cx - 262, oy + 4, offer.desc, {
        fontSize: "11px",
        color: "#94a3b8",
      });

      const buyBtn = this.add
        .rectangle(cx + 210, oy, 110, 38, canAfford ? 0x1b3324 : 0x1e222e)
        .setStrokeStyle(1, canAfford ? 0x4ade80 : 0x475569)
        .setInteractive({ useHandCursor: canAfford });
      const buyTxt = this.add
        .text(cx + 210, oy, `BUY ${offer.cost}g`, {
          fontSize: "12px",
          fontStyle: "bold",
          color: canAfford ? "#86efac" : "#64748b",
        })
        .setOrigin(0.5);

      if (canAfford) {
        buyBtn.on("pointerdown", () => this.game.events.emit(GAME_EVENTS.BUY_OFFER, offer.id));
      }

      this.modalContainer.add([card, lbl, desc, buyBtn, buyTxt]);
    });
  }

  private drawMinimap(m: MinimapData, playerColor: number): void {
    const cell = 4;
    this.minimapGfx.clear();

    for (let y = 0; y < m.height; y++) {
      for (let x = 0; x < m.width; x++) {
        if (!m.explored[y]?.[x]) continue;
        const tile = m.grid[y][x];
        const vis = m.visible[y][x];
        if (tile === TILE.WALL) {
          this.minimapGfx.fillStyle(vis ? 0x475569 : 0x1e293b, 1);
        } else {
          this.minimapGfx.fillStyle(vis ? 0x94a3b8 : 0x334155, 1);
        }
        this.minimapGfx.fillRect(x * cell, y * cell, cell, cell);
      }
    }

    if (m.explored[m.stairsPos.ty]?.[m.stairsPos.tx]) {
      this.minimapGfx.fillStyle(0x38bdf8, 1);
      this.minimapGfx.fillRect(m.stairsPos.tx * cell, m.stairsPos.ty * cell, cell, cell);
    }

    this.minimapGfx.fillStyle(0xfacc15, 1);
    for (const c of m.chests) {
      if (m.explored[c.ty]?.[c.tx]) this.minimapGfx.fillRect(c.tx * cell, c.ty * cell, cell, cell);
    }

    this.minimapGfx.fillStyle(0xc084fc, 1);
    for (const s of m.shrines) {
      if (m.explored[s.ty]?.[s.tx]) this.minimapGfx.fillRect(s.tx * cell, s.ty * cell, cell, cell);
    }

    this.minimapGfx.fillStyle(0x4ade80, 1);
    for (const merch of m.merchants) {
      if (m.explored[merch.ty]?.[merch.tx]) this.minimapGfx.fillRect(merch.tx * cell, merch.ty * cell, cell, cell);
    }

    for (const e of m.enemies) {
      this.minimapGfx.fillStyle(e.isBoss ? 0xf97316 : 0xef4444, 1);
      this.minimapGfx.fillRect(e.tx * cell, e.ty * cell, cell, cell);
    }

    this.minimapGfx.fillStyle(playerColor, 1);
    this.minimapGfx.fillRect(m.playerTx * cell, m.playerTy * cell, cell, cell);
  }
}
