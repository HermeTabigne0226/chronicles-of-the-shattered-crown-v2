import Phaser from "phaser";
import { HERO_CLASSES } from "../data/classes";
import { RARITIES } from "../data/items";
import { TILE } from "../dungeon/generator";
import { GAME_EVENTS, type EquipItem, type HeroClassId, type HudSnapshot, type MinimapData } from "../types";

const WEAPON_ICON: Record<HeroClassId, string> = {
  gilded: "assets/icons/sword.png",
  mage: "assets/icons/staff.png",
  ranger: "assets/icons/arrows.png",
  reaver: "assets/icons/axe.png",
};

const SLOT_ICON: Record<EquipItem["slot"], string> = {
  weapon: "assets/icons/sword.png",
  armor: "assets/icons/armour.png",
  ring: "assets/icons/ring.png",
};

export class HudOverlay {
  private root: HTMLElement;
  private game: Phaser.Game;
  private touchEnabled: boolean;
  private latestSnapshot: HudSnapshot | null = null;
  private lastModalKey = "";

  // DOM refs
  private avatarEl!: HTMLElement;
  private heroNameEl!: HTMLElement;
  private heroLevelEl!: HTMLElement;
  private heroGoldEl!: HTMLElement;
  private hpFillEl!: HTMLElement;
  private hpTextEl!: HTMLElement;
  private mpFillEl!: HTMLElement;
  private mpTextEl!: HTMLElement;
  private xpFillEl!: HTMLElement;
  private xpTextEl!: HTMLElement;
  private buffsRowEl!: HTMLElement;

  private floorPillEl!: HTMLElement;
  private bossWrapEl!: HTMLElement;
  private bossNameEl!: HTMLElement;
  private bossFillEl!: HTMLElement;

  private minimapCanvas!: HTMLCanvasElement;
  private minimapCtx!: CanvasRenderingContext2D;

  private interactBtnEl!: HTMLButtonElement;
  private desktopSkillBarEl!: HTMLElement;
  private touchActionsEl!: HTMLElement;
  private dpadEl!: HTMLElement;
  private dpadThumbEl!: HTMLElement;

  private touchAtkIconEl!: HTMLImageElement;
  private touchSkillEls: Array<{ btn: HTMLButtonElement; img: HTMLImageElement; mask: HTMLElement }> = [];
  private desktopSkillEls: Array<{ btn: HTMLButtonElement; img: HTMLImageElement; cost: HTMLElement; mask: HTMLElement }> = [];
  private touchDashMaskEl!: HTMLElement;
  private desktopDashMaskEl!: HTMLElement;

  private hpCountEl!: HTMLElement;
  private mpCountEl!: HTMLElement;
  private goldCountEl!: HTMLElement;

  private modalBackdropEl!: HTMLElement;
  private modalBoxEl!: HTMLElement;

  private joyPointerId: number | null = null;

  constructor(game: Phaser.Game) {
    this.game = game;
    const el = document.getElementById("hud-layer");
    if (!el) throw new Error("Missing #hud-layer element");
    this.root = el;

    this.touchEnabled =
      typeof window !== "undefined" &&
      ("ontouchstart" in window || window.matchMedia("(pointer: coarse)").matches);

    this.buildDom();
    this.bindEvents();
    this.syncTouchVisibility();
  }

  private buildDom(): void {
    this.root.innerHTML = `
      <div class="hud-top-left">
        <div class="hero-card">
          <div class="hero-header">
            <div class="hero-avatar" id="hud-avatar"></div>
            <div class="hero-meta">
              <div class="hero-name" id="hud-hero-name">Gilded Knight</div>
              <div class="hero-sub">
                <span id="hud-hero-lv">Lv 1</span>
                <span class="hero-gold" id="hud-hero-gold">25g</span>
              </div>
            </div>
          </div>
          <div class="stat-bar"><div class="stat-bar-fill hp" id="hud-hp-fill"></div><div class="stat-bar-text" id="hud-hp-text">120 / 120</div></div>
          <div class="stat-bar"><div class="stat-bar-fill mp" id="hud-mp-fill"></div><div class="stat-bar-text" id="hud-mp-text">55 / 55</div></div>
          <div class="stat-bar"><div class="stat-bar-fill xp" id="hud-xp-fill"></div><div class="stat-bar-text" id="hud-xp-text">0 / 100</div></div>
        </div>
        <button class="bag-pill" id="hud-bag-btn" type="button">
          <img src="assets/icons/bag_of_gold.png" alt="Bag" />
          <span>Bag</span>
        </button>
        <div class="buffs-row" id="hud-buffs"></div>
      </div>

      <div class="hud-top-center">
        <div class="floor-pill" id="hud-floor-pill">Floor 1</div>
        <div class="boss-bar-wrap" id="hud-boss-wrap" hidden>
          <div class="boss-bar-label" id="hud-boss-name">Boss</div>
          <div class="boss-bar-track"><div class="boss-bar-fill" id="hud-boss-fill"></div></div>
        </div>
      </div>

      <div class="hud-top-right">
        <div class="minimap-frame">
          <canvas id="minimap-canvas" width="144" height="96"></canvas>
        </div>
        <button class="menu-pill" id="hud-menu-btn" type="button">Menu</button>
      </div>

      <div class="hud-bottom-center">
        <button class="interact-pill" id="hud-interact-btn" type="button" hidden>[E] Interact</button>
        <div class="desktop-skill-bar" id="hud-desktop-skills"></div>
        <div class="shortcut-bar">
          <button class="shortcut-slot" id="hud-hp-pot" type="button" title="Health Potion [H]">
            <span class="shortcut-key">H</span>
            <img src="assets/icons/health_potion.png" alt="HP" />
            <span class="shortcut-count" id="hud-hp-count">3</span>
          </button>
          <button class="shortcut-slot" id="hud-mp-pot" type="button" title="Mana Potion [G]">
            <span class="shortcut-key">G</span>
            <img src="assets/icons/mana_potion.png" alt="MP" />
            <span class="shortcut-count" id="hud-mp-count">2</span>
          </button>
          <button class="shortcut-slot" id="hud-gold-slot" type="button" title="Gold">
            <img src="assets/icons/bag_of_gold.png" alt="Gold" />
            <span class="shortcut-count" id="hud-gold-count">25</span>
          </button>
          <button class="shortcut-slot" id="hud-eq-slot" type="button" title="Equipment [I]">
            <span class="shortcut-key">I</span>
            <img src="assets/icons/scroll.png" alt="Gear" />
          </button>
        </div>
      </div>

      <div class="dpad-zone" id="hud-dpad">
        <span class="dpad-arrow up">▲</span>
        <span class="dpad-arrow down">▼</span>
        <span class="dpad-arrow left">◀</span>
        <span class="dpad-arrow right">▶</span>
        <div class="dpad-thumb" id="hud-dpad-thumb"></div>
      </div>

      <div class="touch-actions" id="hud-touch-actions">
        <button class="touch-atk-btn" id="hud-touch-atk" type="button">
          <img id="hud-touch-atk-icon" src="assets/icons/sword.png" alt="Attack" />
        </button>
        <button class="touch-circle-btn dash" id="hud-touch-dash" type="button">
          <img src="assets/icons/shield.png" alt="Dash" />
          <div class="cd-mask" id="hud-touch-dash-cd" hidden></div>
        </button>
      </div>

      <div class="hud-modal-backdrop" id="hud-modal-backdrop" hidden>
        <div class="hud-modal" id="hud-modal-box"></div>
      </div>
    `;

    this.avatarEl = this.q("#hud-avatar");
    this.heroNameEl = this.q("#hud-hero-name");
    this.heroLevelEl = this.q("#hud-hero-lv");
    this.heroGoldEl = this.q("#hud-hero-gold");
    this.hpFillEl = this.q("#hud-hp-fill");
    this.hpTextEl = this.q("#hud-hp-text");
    this.mpFillEl = this.q("#hud-mp-fill");
    this.mpTextEl = this.q("#hud-mp-text");
    this.xpFillEl = this.q("#hud-xp-fill");
    this.xpTextEl = this.q("#hud-xp-text");
    this.buffsRowEl = this.q("#hud-buffs");

    this.floorPillEl = this.q("#hud-floor-pill");
    this.bossWrapEl = this.q("#hud-boss-wrap");
    this.bossNameEl = this.q("#hud-boss-name");
    this.bossFillEl = this.q("#hud-boss-fill");

    this.minimapCanvas = this.q("#minimap-canvas") as HTMLCanvasElement;
    const ctx = this.minimapCanvas.getContext("2d");
    if (!ctx) throw new Error("2D context unavailable for minimap");
    this.minimapCtx = ctx;

    this.interactBtnEl = this.q("#hud-interact-btn") as HTMLButtonElement;
    this.desktopSkillBarEl = this.q("#hud-desktop-skills");
    this.touchActionsEl = this.q("#hud-touch-actions");
    this.dpadEl = this.q("#hud-dpad");
    this.dpadThumbEl = this.q("#hud-dpad-thumb");

    this.touchAtkIconEl = this.q("#hud-touch-atk-icon") as HTMLImageElement;
    this.touchDashMaskEl = this.q("#hud-touch-dash-cd");
    this.hpCountEl = this.q("#hud-hp-count");
    this.mpCountEl = this.q("#hud-mp-count");
    this.goldCountEl = this.q("#hud-gold-count");

    this.modalBackdropEl = this.q("#hud-modal-backdrop");
    this.modalBoxEl = this.q("#hud-modal-box");

    // Build 4 desktop spell slots + dash slot
    const hotkeys = ["1/Q", "2", "3", "4"];
    for (let i = 0; i < 4; i++) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "desktop-skill-slot";
      btn.innerHTML = `<img alt="Skill" /><span class="slot-key">${hotkeys[i]}</span><span class="slot-cost"></span><div class="cd-mask" hidden></div>`;
      btn.addEventListener("click", () => this.game.events.emit(GAME_EVENTS.TOUCH_SPELL, i));
      this.desktopSkillBarEl.appendChild(btn);
      this.desktopSkillEls.push({
        btn,
        img: btn.querySelector("img")!,
        cost: btn.querySelector(".slot-cost")!,
        mask: btn.querySelector(".cd-mask")!,
      });
    }

    const dashDesktop = document.createElement("button");
    dashDesktop.type = "button";
    dashDesktop.className = "desktop-skill-slot";
    dashDesktop.innerHTML = `<img src="assets/icons/shield.png" alt="Dash" /><span class="slot-key">SHIFT</span><div class="cd-mask" hidden></div>`;
    dashDesktop.addEventListener("click", () => this.game.events.emit(GAME_EVENTS.TOUCH_DASH));
    this.desktopSkillBarEl.appendChild(dashDesktop);
    this.desktopDashMaskEl = dashDesktop.querySelector(".cd-mask")!;

    // Build 4 touch skill circles
    for (let i = 0; i < 4; i++) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `touch-circle-btn s${i}`;
      btn.innerHTML = `<img alt="Skill" /><div class="cd-mask" hidden></div>`;
      btn.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        this.game.events.emit(GAME_EVENTS.TOUCH_SPELL, i);
      });
      this.touchActionsEl.appendChild(btn);
      this.touchSkillEls.push({
        btn,
        img: btn.querySelector("img")!,
        mask: btn.querySelector(".cd-mask")!,
      });
    }
  }

  private bindEvents(): void {
    this.q("#hud-bag-btn").addEventListener("click", () => this.game.events.emit(GAME_EVENTS.OPEN_INVENTORY));
    this.q("#hud-eq-slot").addEventListener("click", () => this.game.events.emit(GAME_EVENTS.OPEN_INVENTORY));
    this.q("#hud-menu-btn").addEventListener("click", () => this.game.events.emit(GAME_EVENTS.OPEN_MENU));
    this.q("#hud-hp-pot").addEventListener("click", () => this.game.events.emit(GAME_EVENTS.TOUCH_POTION_HP));
    this.q("#hud-mp-pot").addEventListener("click", () => this.game.events.emit(GAME_EVENTS.TOUCH_POTION_MP));
    this.interactBtnEl.addEventListener("click", () => this.game.events.emit(GAME_EVENTS.TOUCH_INTERACT));

    const atkBtn = this.q("#hud-touch-atk");
    atkBtn.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      this.game.events.emit(GAME_EVENTS.TOUCH_ATTACK_START);
    });
    const endAtk = () => this.game.events.emit(GAME_EVENTS.TOUCH_ATTACK_END);
    atkBtn.addEventListener("pointerup", endAtk);
    atkBtn.addEventListener("pointercancel", endAtk);
    atkBtn.addEventListener("pointerleave", endAtk);

    this.q("#hud-touch-dash").addEventListener("pointerdown", (e) => {
      e.preventDefault();
      this.game.events.emit(GAME_EVENTS.TOUCH_DASH);
    });

    // Multi-touch D-pad joystick
    const updateStick = (clientX: number, clientY: number) => {
      const rect = this.dpadEl.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const dx = clientX - cx;
      const dy = clientY - cy;
      const maxR = 38;
      const dist = Math.hypot(dx, dy);
      const scale = dist > maxR && dist > 0 ? maxR / dist : 1;
      this.dpadThumbEl.style.transform = `translate(${dx * scale}px, ${dy * scale}px)`;
      const nx = dist > 5 ? dx / Math.max(dist, maxR) : 0;
      const ny = dist > 5 ? dy / Math.max(dist, maxR) : 0;
      this.game.events.emit(GAME_EVENTS.TOUCH_MOVE, { x: nx, y: ny });
    };

    this.dpadEl.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      this.joyPointerId = e.pointerId;
      try {
        this.dpadEl.setPointerCapture(e.pointerId);
      } catch {}
      updateStick(e.clientX, e.clientY);
    });
    this.dpadEl.addEventListener("pointermove", (e) => {
      if (this.joyPointerId === e.pointerId) {
        updateStick(e.clientX, e.clientY);
      }
    });
    const releaseStick = (e: PointerEvent) => {
      if (this.joyPointerId === e.pointerId) {
        this.joyPointerId = null;
        this.dpadThumbEl.style.transform = "translate(0px, 0px)";
        this.game.events.emit(GAME_EVENTS.TOUCH_MOVE, { x: 0, y: 0 });
      }
    };
    this.dpadEl.addEventListener("pointerup", releaseStick);
    this.dpadEl.addEventListener("pointercancel", releaseStick);

    this.modalBackdropEl.addEventListener("click", (e) => {
      if (e.target === this.modalBackdropEl && this.latestSnapshot && !this.latestSnapshot.isDead) {
        this.game.events.emit(GAME_EVENTS.CLOSE_MODAL);
      }
    });

    this.game.events.on(GAME_EVENTS.HUD_VISIBILITY, (visible: boolean) => {
      this.root.hidden = !visible;
      if (visible) {
        this.syncTouchVisibility();
      } else {
        this.joyPointerId = null;
        this.dpadThumbEl.style.transform = "translate(0px, 0px)";
        this.game.events.emit(GAME_EVENTS.TOUCH_MOVE, { x: 0, y: 0 });
        this.game.events.emit(GAME_EVENTS.TOUCH_ATTACK_END);
      }
    });

    this.game.events.on(GAME_EVENTS.HUD_UPDATE, (snapshot: HudSnapshot) => {
      this.latestSnapshot = snapshot;
      this.applySnapshot(snapshot);
    });
  }

  private syncTouchVisibility(): void {
    this.dpadEl.hidden = !this.touchEnabled;
    this.touchActionsEl.hidden = !this.touchEnabled;
    this.desktopSkillBarEl.hidden = this.touchEnabled;
    this.game.events.emit(GAME_EVENTS.TOUCH_MODE_CHANGED, this.touchEnabled);
  }

  private applySnapshot(s: HudSnapshot): void {
    const def = HERO_CLASSES[s.heroClass];
    const { stats, cooldowns } = s;

    this.avatarEl.style.backgroundImage = `url("assets/sprites/${s.heroClass}_idle.png")`;
    this.avatarEl.style.backgroundSize = s.heroClass === "gilded" ? "800% 100%" : "400% 100%";
    this.avatarEl.style.backgroundPosition = "0% 0%";
    this.avatarEl.style.borderColor = def.accentColor;

    this.heroNameEl.textContent = def.name;
    this.heroNameEl.style.color = def.accentColor;
    this.heroLevelEl.textContent = `Lv ${stats.level}`;
    this.heroGoldEl.textContent = `${stats.gold}g`;

    this.hpFillEl.style.width = `${Math.max(0, Math.min(100, (stats.hp / stats.maxHp) * 100))}%`;
    this.hpTextEl.textContent = `${Math.ceil(stats.hp)} / ${stats.maxHp}`;

    this.mpFillEl.style.width = `${Math.max(0, Math.min(100, (stats.mp / stats.maxMp) * 100))}%`;
    this.mpTextEl.textContent = `${Math.floor(stats.mp)} / ${stats.maxMp}`;

    this.xpFillEl.style.width = `${Math.max(0, Math.min(100, (stats.xp / stats.xpToNext) * 100))}%`;
    this.xpTextEl.textContent = `${stats.xp} / ${stats.xpToNext}`;

    this.hpCountEl.textContent = String(stats.potions);
    this.mpCountEl.textContent = String(stats.manaPotions);
    this.goldCountEl.textContent = String(stats.gold);

    this.buffsRowEl.innerHTML = s.buffs
      .map((b) => {
        const t = b.remainingSec > 0 ? `${b.label} (${b.remainingSec}s)` : b.label;
        return `<span class="buff-pill" style="color:${b.color};border-color:${b.color}">${t}</span>`;
      })
      .join("");

    if (s.floorCleared) {
      this.floorPillEl.textContent = "Floor Clear!";
      this.floorPillEl.classList.add("cleared");
    } else {
      this.floorPillEl.textContent = `${s.actName} — Floor ${s.floor}`;
      this.floorPillEl.classList.remove("cleared");
    }

    if (s.boss) {
      this.bossWrapEl.hidden = false;
      this.bossNameEl.textContent = `${s.boss.name} (${s.boss.hp}/${s.boss.maxHp})`;
      this.bossFillEl.style.width = `${Math.max(0, Math.min(100, (s.boss.hp / s.boss.maxHp) * 100))}%`;
    } else {
      this.bossWrapEl.hidden = true;
    }

    this.touchAtkIconEl.src = WEAPON_ICON[s.heroClass];

    s.spells.forEach((sp, idx) => {
      const dSlot = this.desktopSkillEls[idx];
      if (dSlot) {
        dSlot.img.src = sp.icon;
        dSlot.btn.style.borderColor = sp.color;
        dSlot.cost.textContent = String(sp.mpCost);
        this.applyCdMask(dSlot.mask, sp.remainingMs);
      }

      const tSlot = this.touchSkillEls[idx];
      if (tSlot) {
        tSlot.img.src = sp.icon;
        tSlot.btn.style.borderColor = sp.color;
        this.applyCdMask(tSlot.mask, sp.remainingMs);
      }
    });

    this.applyCdMask(this.touchDashMaskEl, cooldowns.dashRemaining);
    this.applyCdMask(this.desktopDashMaskEl, cooldowns.dashRemaining);

    if (s.interactHint && !s.isDead && s.modalMode === "none") {
      this.interactBtnEl.hidden = false;
      this.interactBtnEl.textContent = s.interactHint;
    } else {
      this.interactBtnEl.hidden = true;
    }

    this.drawMinimap(s.minimap, def.accentColor);
    this.syncModal(s);
  }

  private applyCdMask(mask: HTMLElement, remainingMs: number): void {
    if (remainingMs > 20) {
      mask.hidden = false;
      mask.textContent = (remainingMs / 1000).toFixed(1);
    } else {
      mask.hidden = true;
    }
  }

  private drawMinimap(m: MinimapData, playerColor: string): void {
    const cell = 4;
    const ctx = this.minimapCtx;
    ctx.clearRect(0, 0, this.minimapCanvas.width, this.minimapCanvas.height);

    for (let y = 0; y < m.height; y++) {
      for (let x = 0; x < m.width; x++) {
        if (!m.explored[y]?.[x]) continue;
        const tile = m.grid[y][x];
        const vis = m.visible[y][x];
        ctx.fillStyle =
          tile === TILE.WALL ? (vis ? "#475569" : "#1e293b") : vis ? "#94a3b8" : "#334155";
        ctx.fillRect(x * cell, y * cell, cell, cell);
      }
    }

    if (m.explored[m.stairsPos.ty]?.[m.stairsPos.tx]) {
      ctx.fillStyle = "#38bdf8";
      ctx.fillRect(m.stairsPos.tx * cell, m.stairsPos.ty * cell, cell, cell);
    }

    ctx.fillStyle = "#facc15";
    for (const c of m.chests) {
      if (m.explored[c.ty]?.[c.tx]) ctx.fillRect(c.tx * cell, c.ty * cell, cell, cell);
    }
    ctx.fillStyle = "#c084fc";
    for (const s of m.shrines) {
      if (m.explored[s.ty]?.[s.tx]) ctx.fillRect(s.tx * cell, s.ty * cell, cell, cell);
    }
    ctx.fillStyle = "#4ade80";
    for (const merch of m.merchants) {
      if (m.explored[merch.ty]?.[merch.tx]) ctx.fillRect(merch.tx * cell, merch.ty * cell, cell, cell);
    }
    for (const e of m.enemies) {
      ctx.fillStyle = e.isBoss ? "#f97316" : "#ef4444";
      ctx.fillRect(e.tx * cell, e.ty * cell, cell, cell);
    }

    ctx.fillStyle = playerColor;
    ctx.fillRect(m.playerTx * cell, m.playerTy * cell, cell, cell);
  }

  private syncModal(s: HudSnapshot): void {
    if (s.isDead) {
      if (this.lastModalKey === "dead") return;
      this.lastModalKey = "dead";
      this.modalBackdropEl.hidden = false;
      this.modalBoxEl.innerHTML = `
        <div class="modal-header">
          <div class="modal-title" style="color:#f87171">YOU FELL IN THE DUNGEON</div>
        </div>
        <p style="margin:0 0 14px;color:#cbd5e1;font-size:13px">Reached Floor ${s.floor} as ${HERO_CLASSES[s.heroClass].name}.</p>
        <div style="display:flex;gap:10px;flex-wrap:wrap">
          <button class="btn-pill green" id="m-respawn" type="button">New Run [R]</button>
          <button class="btn-pill gold" id="m-menu" type="button">Class Select [ESC]</button>
        </div>
      `;
      this.q("#m-respawn").addEventListener("click", () => this.game.events.emit(GAME_EVENTS.PLAYER_RESPAWN));
      this.q("#m-menu").addEventListener("click", () => this.game.events.emit(GAME_EVENTS.RETURN_MENU));
      return;
    }

    if (s.modalMode === "none") {
      this.modalBackdropEl.hidden = true;
      this.lastModalKey = "none";
      return;
    }

    const key = [
      s.modalMode,
      s.stats.gold,
      s.stats.attackDamage,
      s.stats.defense,
      s.muted,
      this.touchEnabled,
      s.bag.map((b) => b.uid).join(","),
      s.equipment.weapon?.uid ?? "",
      s.equipment.armor?.uid ?? "",
      s.equipment.ring?.uid ?? "",
    ].join(":");

    if (key === this.lastModalKey) return;
    this.lastModalKey = key;
    this.modalBackdropEl.hidden = false;

    if (s.modalMode === "inventory") {
      this.renderInventoryModal(s);
    } else if (s.modalMode === "shop") {
      this.renderShopModal(s);
    } else {
      this.renderMenuModal(s);
    }
  }

  private formatStats(item: EquipItem): string {
    const parts: string[] = [];
    if (item.atk) parts.push(`+${item.atk} ATK`);
    if (item.def) parts.push(`+${item.def} DEF`);
    if (item.maxHp) parts.push(`+${item.maxHp} HP`);
    if (item.crit) parts.push(`+${item.crit}% CRIT`);
    return parts.join(" ");
  }

  private renderInventoryModal(s: HudSnapshot): void {
    const slots: Array<{ label: string; slot: EquipItem["slot"]; item: EquipItem | null }> = [
      { label: "WEAPON", slot: "weapon", item: s.equipment.weapon },
      { label: "ARMOR", slot: "armor", item: s.equipment.armor },
      { label: "RING", slot: "ring", item: s.equipment.ring },
    ];

    this.modalBoxEl.innerHTML = `
      <div class="modal-header">
        <div class="modal-title">EQUIPMENT & BAG — ATK ${s.stats.attackDamage} • DEF ${s.stats.defense} • CRIT ${s.stats.critChance}%</div>
        <button class="modal-close" id="m-close" type="button">X</button>
      </div>
      <div class="equip-grid">
        ${slots
          .map(
            (sl) => `
          <div class="equip-card" style="border-color:${sl.item ? RARITIES[sl.item.rarity].color : "#334155"}">
            <div style="color:#94a3b8;font-size:9px;margin-bottom:3px">${sl.label}</div>
            <div style="display:flex;align-items:center;gap:6px">
              <img src="${SLOT_ICON[sl.slot]}" style="width:20px;height:20px;image-rendering:pixelated" />
              <div style="font-weight:700;color:${sl.item ? RARITIES[sl.item.rarity].color : "#64748b"}">${sl.item ? sl.item.name : "Empty"}</div>
            </div>
            <div style="color:#cbd5e1;margin-top:4px">${sl.item ? this.formatStats(sl.item) : "—"}</div>
          </div>`
          )
          .join("")}
      </div>
      <div style="font-size:11px;color:#cbd5e1;margin-bottom:6px">BAG (${s.bag.length}/12) — Tap item to Equip, or Sell</div>
      <div class="bag-grid" id="m-bag-grid">
        ${
          s.bag.length === 0
            ? `<div style="color:#64748b;font-size:12px">Your bag is empty. Defeat enemies or open chests!</div>`
            : s.bag
                .map(
                  (item) => `
          <div class="bag-row" style="border-color:${RARITIES[item.rarity].color}">
            <img src="${SLOT_ICON[item.slot]}" alt="${item.slot}" />
            <div class="bag-row-info" data-equip="${item.uid}">
              <div style="font-size:11px;font-weight:700;color:${RARITIES[item.rarity].color}">${item.name}</div>
              <div style="font-size:10px;color:#cbd5e1">${this.formatStats(item)}</div>
            </div>
            <button class="btn-pill gold" data-sell="${item.uid}" type="button">$${item.sellValue}</button>
          </div>`
                )
                .join("")
        }
      </div>
    `;

    this.q("#m-close").addEventListener("click", () => this.game.events.emit(GAME_EVENTS.CLOSE_MODAL));
    this.modalBoxEl.querySelectorAll("[data-equip]").forEach((el) => {
      el.addEventListener("click", () =>
        this.game.events.emit(GAME_EVENTS.EQUIP_ITEM, el.getAttribute("data-equip"))
      );
    });
    this.modalBoxEl.querySelectorAll("[data-sell]").forEach((el) => {
      el.addEventListener("click", () =>
        this.game.events.emit(GAME_EVENTS.SELL_ITEM, el.getAttribute("data-sell"))
      );
    });
  }

  private renderShopModal(s: HudSnapshot): void {
    this.modalBoxEl.innerHTML = `
      <div class="modal-header">
        <div class="modal-title">DUNGEON MERCHANT — Gold: ${s.stats.gold}g</div>
        <button class="modal-close" id="m-close" type="button">X</button>
      </div>
      <div style="display:grid;gap:10px">
        ${s.shopOffers
          .map((o) => {
            const ok = s.stats.gold >= o.cost;
            return `
          <div class="bag-row" style="justify-content:space-between">
            <div>
              <div style="font-size:13px;font-weight:700;color:#f8fafc">${o.label}</div>
              <div style="font-size:11px;color:#94a3b8">${o.desc}</div>
            </div>
            <button class="btn-pill ${ok ? "green" : ""}" data-buy="${o.id}" ${ok ? "" : "disabled"} type="button">BUY ${o.cost}g</button>
          </div>`;
          })
          .join("")}
      </div>
    `;

    this.q("#m-close").addEventListener("click", () => this.game.events.emit(GAME_EVENTS.CLOSE_MODAL));
    this.modalBoxEl.querySelectorAll("[data-buy]").forEach((el) => {
      el.addEventListener("click", () =>
        this.game.events.emit(GAME_EVENTS.BUY_OFFER, el.getAttribute("data-buy"))
      );
    });
  }

  private renderMenuModal(s: HudSnapshot): void {
    this.modalBoxEl.innerHTML = `
      <div class="modal-header">
        <div class="modal-title">GAME MENU</div>
        <button class="modal-close" id="m-close" type="button">X</button>
      </div>
      <div class="menu-btn-stack">
        <button class="btn-pill green" id="m-resume" type="button">Resume Dungeon</button>
        <button class="btn-pill" id="m-mute" type="button">Audio (SFX & BGM): ${s.muted ? "OFF" : "ON"}</button>
        <button class="btn-pill" id="m-touch" type="button">Touch Controls: ${this.touchEnabled ? "ON" : "OFF"}</button>
        <button class="btn-pill gold" id="m-restart" type="button">Restart Run (Floor 1)</button>
        <button class="btn-pill" id="m-class" type="button">Return to Class Select</button>
      </div>
    `;

    this.q("#m-close").addEventListener("click", () => this.game.events.emit(GAME_EVENTS.CLOSE_MODAL));
    this.q("#m-resume").addEventListener("click", () => this.game.events.emit(GAME_EVENTS.CLOSE_MODAL));
    this.q("#m-mute").addEventListener("click", () => this.game.events.emit(GAME_EVENTS.TOGGLE_MUTE));
    this.q("#m-touch").addEventListener("click", () => {
      this.touchEnabled = !this.touchEnabled;
      this.syncTouchVisibility();
      this.lastModalKey = "";
      this.renderMenuModal(s);
    });
    this.q("#m-restart").addEventListener("click", () => {
      this.game.events.emit(GAME_EVENTS.CLOSE_MODAL);
      this.game.events.emit(GAME_EVENTS.PLAYER_RESPAWN);
    });
    this.q("#m-class").addEventListener("click", () => this.game.events.emit(GAME_EVENTS.RETURN_MENU));
  }

  private q(selector: string): HTMLElement {
    const node = this.root.querySelector(selector) as HTMLElement | null;
    if (!node) throw new Error(`Missing HUD node: ${selector}`);
    return node;
  }
}
