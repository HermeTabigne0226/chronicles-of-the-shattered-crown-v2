import Phaser from "phaser";
import { bgm, sfx } from "../audio/sound";
import { HERO_CLASS_ORDER, HERO_CLASSES } from "../data/classes";
import type { HeroClassId } from "../types";

interface ClassCardRefs {
  bg: Phaser.GameObjects.Rectangle;
  accentBar: Phaser.GameObjects.Rectangle;
  id: HeroClassId;
}

export class MenuScene extends Phaser.Scene {
  private selectedClass: HeroClassId = "gilded";
  private cards: ClassCardRefs[] = [];
  private detailTitle!: Phaser.GameObjects.Text;
  private detailStats!: Phaser.GameObjects.Text;
  private detailKit!: Phaser.GameObjects.Text;
  private started = false;

  constructor() {
    super({ key: "MenuScene" });
  }

  create(): void {
    this.started = false;
    this.cards = [];
    const { width, height } = this.scale;
    const cx = width / 2;

    this.cameras.main.setBackgroundColor("#06080d");

    const bg = this.add.graphics();
    bg.fillGradientStyle(0x111524, 0x111524, 0x06080d, 0x06080d, 1);
    bg.fillRect(0, 0, width, height);
    bg.lineStyle(2, 0x614c2c, 0.8);
    bg.strokeRect(18, 18, width - 36, height - 36);

    // Ambient embers
    this.add.particles(cx, height - 16, "vfx_spark", {
      x: { min: -width * 0.45, max: width * 0.45 },
      y: { min: -30, max: 10 },
      lifespan: { min: 2600, max: 4400 },
      speedY: { min: -40, max: -18 },
      speedX: { min: -12, max: 12 },
      scale: { start: 0.65, end: 0 },
      alpha: { start: 0.65, end: 0 },
      tint: [0xf4cf7c, 0xff7b47, 0x9c7eff],
      frequency: 140,
      blendMode: "ADD",
    });

    this.add
      .text(cx, 54, "CHRONICLES OF THE SHATTERED CROWN - v2 prototype", {
        fontFamily: "Georgia, serif",
        fontSize: "22px",
        fontStyle: "bold",
        color: "#f4cf7c",
        stroke: "#120c06",
        strokeThickness: 5,
      })
      .setOrigin(0.5);

    this.add
      .text(cx, 82, "CHOOSE YOUR HERO CLASS", {
        fontSize: "12px",
        color: "#9fa8c4",
        letterSpacing: 3,
      })
      .setOrigin(0.5);

    // 4 Hero Class Cards
    const cardW = 200;
    const cardH = 192;
    const gap = 18;
    const totalW = cardW * 4 + gap * 3;
    const startX = cx - totalW / 2 + cardW / 2;
    const cardY = 200;

    HERO_CLASS_ORDER.forEach((id, idx) => {
      const def = HERO_CLASSES[id];
      const x = startX + idx * (cardW + gap);

      const cardBg = this.add
        .rectangle(x, cardY, cardW, cardH, 0x111524, 0.92)
        .setStrokeStyle(2, 0x2f374f)
        .setInteractive({ useHandCursor: true });

      const accentBar = this.add.rectangle(x, cardY - cardH / 2 + 3, cardW - 4, 4, def.accentHex);

      const sprite = this.add.sprite(x, cardY - 22, `${id}_idle`);
      sprite.setScale(id === "gilded" ? 0.56 : 0.88);
      sprite.play(`${id}-idle`);

      this.add
        .text(x, cardY + 46, def.name, {
          fontFamily: "Georgia, serif",
          fontSize: "14px",
          fontStyle: "bold",
          color: "#f5efe6",
        })
        .setOrigin(0.5);

      this.add
        .text(x, cardY + 66, def.role, {
          fontSize: "11px",
          color: def.accentColor,
        })
        .setOrigin(0.5);

      cardBg.on("pointerdown", () => this.selectHero(id));
      cardBg.on("pointerover", () => {
        if (this.selectedClass !== id) cardBg.setFillStyle(0x192036, 0.96);
      });
      cardBg.on("pointerout", () => {
        if (this.selectedClass !== id) cardBg.setFillStyle(0x111524, 0.92);
      });

      this.cards.push({ bg: cardBg, accentBar, id });
    });

    // Selected hero detail panel
    this.add
      .rectangle(cx, 368, totalW, 108, 0x0d101b, 0.92)
      .setStrokeStyle(1, 0x353f59);

    this.detailTitle = this.add
      .text(cx - totalW / 2 + 16, 326, "", {
        fontFamily: "Georgia, serif",
        fontSize: "15px",
        fontStyle: "bold",
        color: "#f4cf7c",
      });

    this.detailStats = this.add
      .text(cx + totalW / 2 - 16, 327, "", {
        fontSize: "12px",
        color: "#b8c4de",
      })
      .setOrigin(1, 0);

    this.detailKit = this.add.text(cx - totalW / 2 + 16, 352, "", {
      fontSize: "12px",
      color: "#d9deed",
      lineSpacing: 5,
      wordWrap: { width: totalW - 32 },
    });

    // Enter Dungeon CTA
    const btnY = 468;
    const btnBg = this.add
      .rectangle(cx, btnY, 244, 46, 0x251b38)
      .setStrokeStyle(2, 0xe0b254)
      .setInteractive({ useHandCursor: true });

    const btnText = this.add
      .text(cx, btnY, "ENTER DUNGEON", {
        fontFamily: "Georgia, serif",
        fontSize: "17px",
        fontStyle: "bold",
        color: "#fbe6b2",
        letterSpacing: 2,
      })
      .setOrigin(0.5);

    btnBg.on("pointerover", () => {
      btnBg.setFillStyle(0x362852);
      btnText.setScale(1.04);
    });
    btnBg.on("pointerout", () => {
      btnBg.setFillStyle(0x251b38);
      btnText.setScale(1);
    });
    btnBg.on("pointerdown", () => this.startGame());

    this.add
      .text(cx, 506, "WASD/Arrows: Move  •  Click/Space: Attack  •  Shift: Dash  •  Q: Class Skill  •  H: Potion  •  E: Interact", {
        fontSize: "11px",
        color: "#7f8aa8",
      })
      .setOrigin(0.5);

    this.selectHero(this.selectedClass);

    this.input.on("pointerdown", () => {
      sfx.unlock();
      bgm.play("menu");
    });
    this.input.keyboard?.on("keydown-LEFT", () => {
      sfx.unlock();
      bgm.play("menu");
      this.cycleHero(-1);
    });
    this.input.keyboard?.on("keydown-RIGHT", () => {
      sfx.unlock();
      bgm.play("menu");
      this.cycleHero(1);
    });
    this.input.keyboard?.once("keydown-ENTER", () => this.startGame());
    this.input.keyboard?.once("keydown-SPACE", () => this.startGame());
  }

  private cycleHero(dir: number): void {
    const idx = HERO_CLASS_ORDER.indexOf(this.selectedClass);
    const next = (idx + dir + HERO_CLASS_ORDER.length) % HERO_CLASS_ORDER.length;
    this.selectHero(HERO_CLASS_ORDER[next]);
  }

  private selectHero(id: HeroClassId): void {
    this.selectedClass = id;
    const def = HERO_CLASSES[id];

    for (const card of this.cards) {
      const active = card.id === id;
      const cDef = HERO_CLASSES[card.id];
      card.bg.setStrokeStyle(active ? 2 : 1, active ? cDef.accentHex : 0x2f374f);
      card.bg.setFillStyle(active ? 0x1a2033 : 0x111524, 0.96);
      card.accentBar.setAlpha(active ? 1 : 0.35);
    }

    this.detailTitle.setText(`${def.name} — ${def.role}`).setColor(def.accentColor);
    this.detailStats.setText(
      `HP ${def.baseHp}   MP ${def.baseMp}   ATK ${def.baseAtk}   DEF ${def.baseDef}   CRIT ${def.baseCrit}%`
    );
    this.detailKit.setText(
      `Passive (${def.passiveName}): ${def.passiveDesc}\n` +
        `Dash (${def.dashName}): ${def.dashDesc}\n` +
        `Skill (${def.skillName} — ${def.skillCost} MP): ${def.skillDesc}`
    );
  }

  private startGame(): void {
    if (this.started) return;
    sfx.unlock();
    this.started = true;
    this.scene.start("WorldScene", { heroClass: this.selectedClass });
    this.scene.launch("HudScene");
  }
}
