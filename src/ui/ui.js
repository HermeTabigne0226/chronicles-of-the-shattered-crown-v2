import { bgm, sfx } from "../core/audio.js";
import { markTutorialAction, renderTutorialCard } from "../core/tutorial.js";
import { castSpell, combatHooks, upgradeSkillById } from "../gameplay/combat.js";
import { CLASS_DEFAULT_LOADOUTS, DEFAULT_LOADOUT, HERO_CLASSES, RELICS, SPELLS } from "../data/data.js";
import { HOOK_WARS_UPGRADE_COSTS, pvpHooks } from "../pvp/pvp.js";
import { renderHooks } from "../render/renderer.js";
import {
  addLog,
  getActiveSetBonuses,
  getActiveSpells,
  getDashCooldown,
  getDashMpCost,
  getItemRarityEffect,
  getMaxInventory,
  getPlayerStats,
  getRarityInfo,
  getWeaponCategory,
  isBetterEquipmentItem,
  isMobileLayout,
  isTouchOnlyDevice,
  isWeaponSubPairValid,
  loadSavedRun,
  pruneEmptyShortcuts,
  runtime,
  saveRun,
} from "../core/state.js";
import { worldHooks } from "../gameplay/world.js";

export const uiHooks = {
  useShortcut: null,
  useInventoryItem: null,
  openItemActionDialog: null,
  openEquippedActionDialog: null,
  openConfirmDialog: null,
  updateUI: null,
};

let invPage = 0;
let batchSelectMode = false;
let trashMode = false;
let bagInfoTab = "sets";
const batchSelected = new Set();
let invToolbarWired = false;
let suppressBagClickUntil = 0;
let bagDrag = null;
let bagDragListenersWired = false;

function getBagDragGhostPos(clientX, clientY, pointerType) {
  return { x: clientX, y: clientY + (pointerType === "touch" ? -24 : 0) };
}

function setBagTargetHighlights(payload, on) {
  if (!payload) return;
  if (payload.kind === "equip" && payload.slot) {
    document.querySelectorAll(`.paperdoll-slot.slot-${payload.slot}`).forEach((el) => el.classList.toggle("drag-target", on));
  } else if (payload.kind === "inv") {
    document.querySelectorAll("#drawer-shortcuts .shortcut-slot").forEach((el) => el.classList.toggle("drag-target", on));
  } else if (payload.kind === "shortcut") {
    document.querySelectorAll("#drawer-shortcuts .shortcut-slot").forEach((el) => {
      if (Number(el.dataset.shortcutIdx) !== payload.fromSlot) el.classList.toggle("drag-target", on);
    });
    document.getElementById("inventory-grid")?.classList.toggle("drag-target", on);
  } else if (payload.kind === "unequip") {
    document.getElementById("inventory-grid")?.classList.toggle("drag-target", on);
  }
}

function findNearestSlot(x, y, selector, maxDist = 14) {
  let best = null;
  let bestDist = maxDist;
  for (const el of document.querySelectorAll(selector)) {
    const r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) continue;
    const dx = Math.max(r.left - x, 0, x - r.right);
    const dy = Math.max(r.top - y, 0, y - r.bottom);
    const dist = Math.hypot(dx, dy);
    if (dist <= bestDist) {
      bestDist = dist;
      best = el;
    }
  }
  return best;
}

function findBagDropTarget(payload, clientX, clientY, ghostX, ghostY) {
  const points = [
    [ghostX, ghostY],
    [clientX, clientY],
  ];
  const matchFromPoint = (selector) => {
    for (const [px, py] of points) {
      const hit = document.elementFromPoint(px, py)?.closest?.(selector);
      if (hit) return hit;
    }
    return null;
  };
  if (payload.kind === "equip") {
    return (
      matchFromPoint(".paperdoll-slot") ||
      findNearestSlot(ghostX, ghostY, `.paperdoll-slot.slot-${payload.slot}`, 14) ||
      findNearestSlot(clientX, clientY, `.paperdoll-slot.slot-${payload.slot}`, 14)
    );
  }
  if (payload.kind === "inv") {
    return (
      matchFromPoint("#drawer-shortcuts .shortcut-slot") ||
      findNearestSlot(ghostX, ghostY, "#drawer-shortcuts .shortcut-slot", 14) ||
      findNearestSlot(clientX, clientY, "#drawer-shortcuts .shortcut-slot", 14)
    );
  }
  if (payload.kind === "shortcut") {
    return (
      matchFromPoint("#drawer-shortcuts .shortcut-slot") ||
      findNearestSlot(ghostX, ghostY, "#drawer-shortcuts .shortcut-slot", 14) ||
      findNearestSlot(clientX, clientY, "#drawer-shortcuts .shortcut-slot", 14) ||
      matchFromPoint("#inventory-grid")
    );
  }
  if (payload.kind === "unequip") {
    return matchFromPoint("#inventory-grid");
  }
  return null;
}

function executeBagDrop(payload, targetEl) {
  const p = runtime.state?.player;
  if (!p || !payload || !targetEl) return;

  if (payload.kind === "equip" && targetEl.classList.contains("paperdoll-slot")) {
    const targetSlot = targetEl.dataset.slot;
    const invItem = p.inventory[payload.invIndex];
    if (!invItem || invItem.slot !== targetSlot) {
      sfx.hit();
      addLog(`That item belongs in the ${invItem?.slot || "other"} slot.`, "info");
      return;
    }
    if (uiHooks.useInventoryItem) {
      uiHooks.useInventoryItem(payload.invIndex);
      saveRun();
      updateUI();
      markTutorialAction("equip");
    }
    return;
  }

  if (targetEl.id === "inventory-grid") {
    if (payload.kind === "unequip" && payload.slot) {
      const eqItem = p.equipment?.[payload.slot];
      if (!eqItem) return;
      if (p.inventory.length >= getMaxInventory(p)) {
        sfx.hit();
        addLog("Inventory is full! Free a slot before unequipping.", "info");
        return;
      }
      p.equipment[payload.slot] = null;
      p.inventory.push(eqItem);
      sfx.step();
      addLog(`Unequipped ${eqItem.name} to inventory.`, "info");
      saveRun();
      runtime.uiDirty = true;
      updateUI();
      markTutorialAction("equip");
    } else if (payload.kind === "shortcut" && typeof payload.fromSlot === "number") {
      if (Array.isArray(p.shortcuts) && payload.fromSlot >= 0 && payload.fromSlot < p.shortcuts.length) {
        p.shortcuts[payload.fromSlot] = null;
        sfx.step();
        addLog(`Cleared Shortcut ${payload.fromSlot + 1}.`, "info");
        saveRun();
        runtime.uiDirty = true;
        updateUI();
      }
    }
    return;
  }

  if (targetEl.classList.contains("shortcut-slot") && targetEl.closest("#drawer-shortcuts")) {
    const idx = Number(targetEl.dataset.shortcutIdx);
    if (!Number.isInteger(idx) || idx < 0 || idx >= 5) return;
    const dropId = payload.itemId;
    if (!dropId) return;
    const invItem = p.inventory.find((it) => it && it.id === dropId && (it.qty || 1) > 0);
    if (!invItem || invItem.type !== "consumable") return;
    if (payload.kind === "shortcut" && typeof payload.fromSlot === "number") {
      const fromSlot = payload.fromSlot;
      if (fromSlot === idx) return;
      const targetPrev = p.shortcuts[idx] || null;
      p.shortcuts[idx] = dropId;
      p.shortcuts[fromSlot] = targetPrev;
      addLog(`Moved ${invItem.name} to Shortcut ${idx + 1}.`, "info");
    } else {
      const prevSlot = p.shortcuts.findIndex((id, sIdx) => sIdx !== idx && id === dropId);
      if (prevSlot >= 0) p.shortcuts[prevSlot] = null;
      p.shortcuts[idx] = dropId;
      addLog(
        prevSlot >= 0
          ? `Moved ${invItem.name} from Shortcut ${prevSlot + 1} to Shortcut ${idx + 1}.`
          : `Assigned ${invItem.name} to Shortcut ${idx + 1}.`,
        "info"
      );
    }
    sfx.loot();
    saveRun();
    runtime.uiDirty = true;
    updateUI();
    markTutorialAction("shortcut");
  }
}

function cleanupBagDrag() {
  if (!bagDrag) return;
  if (bagDrag.holdTimer) clearTimeout(bagDrag.holdTimer);
  if (bagDrag.ghostEl) bagDrag.ghostEl.remove();
  if (bagDrag.sourceEl) bagDrag.sourceEl.classList.remove("inv-drag-source");
  if (bagDrag.hoveredEl) bagDrag.hoveredEl.classList.remove("drag-over");
  setBagTargetHighlights(bagDrag.payload, false);
  bagDrag = null;
}

function activateBagDrag() {
  if (!bagDrag || bagDrag.active) return;
  bagDrag.active = true;
  if (bagDrag.holdTimer) {
    clearTimeout(bagDrag.holdTimer);
    bagDrag.holdTimer = null;
  }
  const ghost = document.createElement("div");
  ghost.className = "inv-drag-ghost";
  if (bagDrag.payload.color) ghost.style.borderColor = bagDrag.payload.color;
  const img = document.createElement("img");
  img.src = bagDrag.payload.icon;
  img.alt = "";
  ghost.appendChild(img);
  const pos = getBagDragGhostPos(bagDrag.lastX, bagDrag.lastY, bagDrag.pointerType);
  ghost.style.left = `${pos.x}px`;
  ghost.style.top = `${pos.y}px`;
  document.body.appendChild(ghost);
  bagDrag.ghostEl = ghost;
  bagDrag.sourceEl?.classList.add("inv-drag-source");
  setBagTargetHighlights(bagDrag.payload, true);
}

function ensureBagDragListeners() {
  if (bagDragListenersWired) return;
  bagDragListenersWired = true;
  document.addEventListener("pointermove", (e) => {
    if (!bagDrag || e.pointerId !== bagDrag.pointerId) return;
    bagDrag.lastX = e.clientX;
    bagDrag.lastY = e.clientY;
    if (!bagDrag.active) {
      if (Math.hypot(e.clientX - bagDrag.startX, e.clientY - bagDrag.startY) < 8) return;
      activateBagDrag();
    }
    const pos = getBagDragGhostPos(e.clientX, e.clientY, bagDrag.pointerType);
    if (bagDrag.ghostEl) {
      bagDrag.ghostEl.style.left = `${pos.x}px`;
      bagDrag.ghostEl.style.top = `${pos.y}px`;
    }
    const nextHover = findBagDropTarget(bagDrag.payload, e.clientX, e.clientY, pos.x, pos.y);
    if (bagDrag.hoveredEl && bagDrag.hoveredEl !== nextHover) {
      bagDrag.hoveredEl.classList.remove("drag-over");
    }
    if (nextHover) nextHover.classList.add("drag-over");
    bagDrag.hoveredEl = nextHover;
  });
  const finishDrag = (e, cancelled) => {
    if (!bagDrag || e.pointerId !== bagDrag.pointerId) return;
    const wasActive = bagDrag.active;
    const payload = bagDrag.payload;
    const pos = getBagDragGhostPos(e.clientX, e.clientY, bagDrag.pointerType);
    const targetEl = !cancelled && wasActive ? findBagDropTarget(payload, e.clientX, e.clientY, pos.x, pos.y) : null;
    cleanupBagDrag();
    if (wasActive) {
      suppressBagClickUntil = performance.now() + 350;
      if (targetEl) executeBagDrop(payload, targetEl);
    }
  };
  document.addEventListener("pointerup", (e) => finishDrag(e, false));
  document.addEventListener("pointercancel", (e) => finishDrag(e, true));
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && bagDrag) {
      suppressBagClickUntil = performance.now() + 200;
      cleanupBagDrag();
    }
  });
}

function attachBagDragSource(el, payload) {
  ensureBagDragListeners();
  el.addEventListener("pointerdown", (e) => {
    if (bagDrag) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    bagDrag = {
      pointerId: e.pointerId,
      pointerType: e.pointerType,
      startX: e.clientX,
      startY: e.clientY,
      lastX: e.clientX,
      lastY: e.clientY,
      payload,
      sourceEl: el,
      active: false,
      ghostEl: null,
      hoveredEl: null,
      holdTimer: setTimeout(() => {
        if (bagDrag && bagDrag.pointerId === e.pointerId && !bagDrag.active) activateBagDrag();
      }, 180),
    };
  });
}

function ensureInvToolbarWired() {
  if (invToolbarWired) return;
  invToolbarWired = true;
  document.getElementById("inv-prev-page")?.addEventListener("click", () => {
    if (invPage > 0) {
      invPage -= 1;
      runtime.uiDirty = true;
      updateUI();
    }
  });
  document.getElementById("inv-next-page")?.addEventListener("click", () => {
    const p = runtime.state?.player;
    const totalPages = Math.max(1, Math.ceil(getMaxInventory(p) / 20));
    if (invPage < totalPages - 1) {
      invPage += 1;
      runtime.uiDirty = true;
      updateUI();
    }
  });
  document.getElementById("inv-trash-toggle")?.addEventListener("click", () => {
    trashMode = !trashMode;
    if (trashMode) {
      batchSelectMode = false;
      batchSelected.clear();
    }
    updateUI();
  });
  document.getElementById("bag-tab-sets")?.addEventListener("click", () => {
    bagInfoTab = "sets";
    updateUI();
  });
  document.getElementById("bag-tab-relics")?.addEventListener("click", () => {
    bagInfoTab = "relics";
    updateUI();
  });
  document.getElementById("inv-batch-toggle")?.addEventListener("click", () => {
    trashMode = false;
    batchSelectMode = true;
    batchSelected.clear();
    updateUI();
  });
  document.getElementById("inv-batch-cancel")?.addEventListener("click", () => {
    batchSelectMode = false;
    batchSelected.clear();
    updateUI();
  });
  document.getElementById("inv-batch-delete")?.addEventListener("click", () => {
    const s = runtime.state;
    const p = s?.player;
    if (!p || batchSelected.size === 0) return;
    const indices = [...batchSelected].filter((idx) => idx >= 0 && idx < p.inventory.length).sort((a, b) => b - a);
    if (!indices.length) return;
    for (const idx of indices) {
      p.inventory.splice(idx, 1);
    }
    pruneEmptyShortcuts(p);
    sfx.hit();
    addLog(`Discarded ${indices.length} item${indices.length > 1 ? "s" : ""} from inventory.`, "story");
    batchSelected.clear();
    batchSelectMode = false;
    saveRun();
    runtime.uiDirty = true;
    updateUI();
    markTutorialAction("shortcut");
  });
  document.getElementById("inv-auto-equip")?.addEventListener("click", () => {
    const p = runtime.state?.player;
    if (!p) return;
    let equippedCount = 0;
    for (let pass = 0; pass < 8; pass++) {
      let bestIdx = -1;
      for (let i = 0; i < p.inventory.length; i++) {
        if (isBetterEquipmentItem(p.inventory[i], p)) {
          bestIdx = i;
          break;
        }
      }
      if (bestIdx < 0) break;
      const item = p.inventory[bestIdx];
      const prev = p.equipment[item.slot];
      p.equipment[item.slot] = item;
      p.inventory.splice(bestIdx, 1);
      if (prev) p.inventory.push(prev);
      if (item.slot === "weapon" && p.equipment.subweapon && !isWeaponSubPairValid(item, p.equipment.subweapon)) {
        p.inventory.push(p.equipment.subweapon);
        p.equipment.subweapon = null;
      } else if (item.slot === "subweapon" && p.equipment.weapon && !isWeaponSubPairValid(p.equipment.weapon, item)) {
        p.inventory.push(p.equipment.weapon);
        p.equipment.weapon = null;
      }
      equippedCount += 1;
    }
    if (equippedCount > 0) {
      sfx.loot();
      addLog(`Auto-equipped ${equippedCount} gear upgrade${equippedCount > 1 ? "s" : ""}!`, "loot");
      saveRun();
      runtime.uiDirty = true;
      updateUI();
      markTutorialAction("equip");
    }
  });
}

export function buildSpellButtons() {
  const s = runtime.state;
  const spellBar = document.getElementById("spell-bar");
  if (s?.isHookWars) {
    spellBar.innerHTML = "";
    const wrap = document.createElement("div");
    wrap.className = "spell-slot-wrap";
    wrap.dataset.spellId = "hook_wars_hook";
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "spell-btn";
    btn.dataset.spellId = "hook_wars_hook";
    btn.title = "Throw Meat Hook across the river (1s CD after return)";
    btn.innerHTML = `
      <div class="spell-cd-overlay" style="transform: scaleY(0)"></div>
      <img src="assets/reaver-hook-sprites/reaver_hook.png" alt="Meat Hook" />
      <div class="spell-meta">
        <strong>[1] Meat Hook</strong>
        <span>1s CD</span>
      </div>
    `;
    btn.addEventListener("click", () => castSpell("hook_wars_hook"));
    wrap.appendChild(btn);
    spellBar.appendChild(wrap);

    const dashTouchImg = document.querySelector("#touch-btn-dash .dash-icon");
    if (dashTouchImg) dashTouchImg.setAttribute("src", "assets/reaver-hook-sprites/reaver_dash.png");

    for (let i = 1; i <= 4; i++) {
      const tBtn = document.getElementById(`touch-skill-${i}`);
      if (!tBtn) continue;
      if (i === 1) {
        tBtn.hidden = false;
        tBtn.dataset.spellId = "hook_wars_hook";
        tBtn.classList.remove("locked", "can-upgrade", "on-cooldown", "out-of-mana");
        tBtn.disabled = false;
        tBtn.innerHTML = `<span class="hud-hotkey-badge">1</span><img src="assets/reaver-hook-sprites/reaver_hook.png" alt="Meat Hook" /><span class="ts-cd" hidden></span>`;
      } else {
        tBtn.hidden = true;
      }
    }
    if (s.player) updateCooldownUI();
    return;
  }

  const dashTouchImg = document.querySelector("#touch-btn-dash .dash-icon");
  if (dashTouchImg) dashTouchImg.setAttribute("src", "assets/dash_icon.png");

  for (let i = 1; i <= 4; i++) {
    const tBtn = document.getElementById(`touch-skill-${i}`);
    if (tBtn) tBtn.hidden = false;
  }
  const activeSpells = getActiveSpells(runtime.state?.player);
  spellBar.innerHTML = "";
  for (const sp of activeSpells) {
    const wrap = document.createElement("div");
    wrap.className = `spell-slot-wrap${sp.isUltimate ? " ult" : ""}`;
    wrap.dataset.spellId = sp.id;

    const mainRow = document.createElement("div");
    mainRow.className = "spell-slot-main";

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "spell-btn";
    btn.dataset.spellId = sp.id;
    btn.title = `${sp.desc} (Hotkey: ${sp.hotkey})`;
    const isPvpMode = Boolean(runtime.state?.isPvp);
    btn.innerHTML = `
      <div class="spell-cd-overlay" style="transform: scaleY(0)"></div>
      <img src="${sp.icon}" alt="" />
      <div class="spell-meta">
        <strong>[${sp.hotkey}] ${sp.name}</strong>
        <span>${isPvpMode ? "Free (PvP)" : `${sp.mpCost} MP`}</span>
      </div>
    `;
    btn.addEventListener("click", () => castSpell(sp.id));

    const plusBtn = document.createElement("button");
    plusBtn.type = "button";
    plusBtn.className = "spell-plus-btn";
    plusBtn.textContent = "+";
    plusBtn.title = "Unlock / Upgrade Skill (1 Skill Pt)";
    plusBtn.hidden = true;
    plusBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      upgradeSkillById(sp.id);
    });

    mainRow.appendChild(btn);
    mainRow.appendChild(plusBtn);

    const pipsEl = document.createElement("div");
    pipsEl.className = "spell-pips";
    pipsEl.setAttribute("aria-label", `${sp.name} level indicator`);
    for (let r = 0; r < sp.maxRank; r++) {
      const pip = document.createElement("span");
      pip.className = "spell-pip";
      pipsEl.appendChild(pip);
    }

    wrap.appendChild(mainRow);
    wrap.appendChild(pipsEl);
    spellBar.appendChild(wrap);
  }

  activeSpells.forEach((sp, idx) => {
    const tBtn = document.getElementById(`touch-skill-${idx + 1}`);
    if (!tBtn) return;
    tBtn.dataset.spellId = sp.id;
    tBtn.classList.remove("locked", "can-upgrade", "on-cooldown", "out-of-mana");
    tBtn.disabled = false;
    const pipsHtml = Array.from({ length: sp.maxRank }, () => `<span class="ts-pip"></span>`).join("");
    tBtn.innerHTML = `<span class="hud-hotkey-badge">${idx + 1}</span><span class="ts-plus" hidden>+</span><img src="${sp.icon}" alt="${sp.name}" /><span class="ts-cd" hidden></span><div class="ts-pips">${pipsHtml}</div>`;
    const plusEl = tBtn.querySelector(".ts-plus");
    if (plusEl) {
      plusEl.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        e.stopPropagation();
        upgradeSkillById(sp.id);
      });
    }
  });
  if (runtime.state?.player) {
    updateCooldownUI();
  }
}

export function updateCooldownUI() {
  const s = runtime.state;
  if (!s) return;
  const p = s.player;
  const isPvp = Boolean(s.isPvp);
  const stats = getPlayerStats();
  const mpDiscount = stats.setPassives.has("astral_efficiency") ? 0.75 : 1.0;

  for (const wrap of document.querySelectorAll(".spell-slot-wrap")) {
    const btn = wrap.querySelector(".spell-btn");
    if (wrap.dataset.spellId === "hook_wars_hook" && btn) {
      const inFlight = Boolean(s.hookWarsInFlight);
      const cd = s.hookWarsCd || 0;
      const ratio = inFlight ? 1 : Math.min(1, cd / 1.0);
      const overlay = btn.querySelector(".spell-cd-overlay");
      if (overlay) overlay.style.transform = `scaleY(${ratio})`;
      const costLabel = btn.querySelector(".spell-meta span");
      if (costLabel) {
        costLabel.textContent = inFlight ? "Hooking..." : cd > 0 ? `${cd.toFixed(1)}s CD` : "Ready (1s CD)";
      }
      btn.disabled = inFlight || cd > 0 || s.runEnded;
      continue;
    }
    const sp = SPELLS.find((x) => x.id === wrap.dataset.spellId);
    if (!sp || !btn) continue;
    const rank = p.skillRanks[sp.id] || 0;
    const locked = rank <= 0;
    const maxed = rank >= sp.maxRank;
    const reqHeroLv = !maxed && sp.reqLevels ? sp.reqLevels[rank] : null;
    const canUpgrade = !maxed && (p.skillPoints || 0) > 0 && (reqHeroLv === null || p.level >= reqHeroLv);
    const cd = s.spellCooldowns[sp.id] || 0;
    const maxCd = locked ? 1 : sp.cooldowns[Math.min(rank - 1, sp.cooldowns.length - 1)];
    const ratio = locked ? 0 : Math.min(1, cd / maxCd);
    const overlay = btn.querySelector(".spell-cd-overlay");
    if (overlay) overlay.style.transform = `scaleY(${ratio})`;
    const costLabel = btn.querySelector(".spell-meta span");
    const effectiveCost = isPvp ? 0 : Math.max(1, Math.round(sp.mpCost * mpDiscount));
    const isBloodMagic = !isPvp && !locked && p.heroClass === "reaver" && p.mp < effectiveCost;
    const bloodHpCost = isBloodMagic ? effectiveCost - Math.max(0, Math.floor(p.mp)) : 0;
    const canBloodCast = isBloodMagic && p.hp > bloodHpCost;
    const outOfMana = !isPvp && !locked && p.mp < effectiveCost && !canBloodCast;
    if (costLabel) {
      costLabel.textContent = locked
        ? canUpgrade
          ? "Ready to Unlock"
          : reqHeroLv !== null && p.level < reqHeroLv
            ? `Locked (Lv ${reqHeroLv})`
            : "Locked (Lv Up)"
        : outOfMana && cd <= 0
          ? "Out of Mana"
          : isPvp
            ? `Lv${rank}/${sp.maxRank} · Free`
            : canBloodCast
              ? `Lv${rank}/${sp.maxRank} · ${Math.max(0, Math.floor(p.mp))}MP+${bloodHpCost}HP`
              : `Lv${rank}/${sp.maxRank} · ${effectiveCost} MP`;
    }
    btn.classList.toggle("locked", locked);
    btn.classList.toggle("out-of-mana", outOfMana && cd <= 0);
    btn.disabled = locked || outOfMana || cd > 0 || Boolean(p.leap || p.ultCharge) || s.runEnded || s.dyingTimer > 0;

    const plusBtn = wrap.querySelector(".spell-plus-btn");
    if (plusBtn) {
      plusBtn.hidden = !canUpgrade;
      if (canUpgrade) {
        plusBtn.title = rank === 0 ? `Unlock ${sp.name} (1 Skill Pt)` : `Level up ${sp.name} to Lv ${rank + 1} (1 Skill Pt)`;
      }
    }

    const pipsEl = wrap.querySelector(".spell-pips");
    if (pipsEl) {
      pipsEl.title = `${sp.name}: Lv ${rank} / ${sp.maxRank}`;
      pipsEl.querySelectorAll(".spell-pip").forEach((pip, idx) => pip.classList.toggle("filled", idx < rank));
    }
  }

  for (const tBtn of document.querySelectorAll(".touch-skill-btn")) {
    if (tBtn.dataset.spellId === "hook_wars_hook") {
      const inFlight = Boolean(s.hookWarsInFlight);
      const cd = s.hookWarsCd || 0;
      tBtn.classList.toggle("on-cooldown", inFlight || cd > 0);
      tBtn.disabled = inFlight || cd > 0 || s.runEnded;
      const cdEl = tBtn.querySelector(".ts-cd");
      if (cdEl) {
        if (inFlight) {
          cdEl.hidden = false;
          cdEl.textContent = "...";
        } else if (cd > 0) {
          cdEl.hidden = false;
          cdEl.textContent = cd.toFixed(1);
        } else {
          cdEl.hidden = true;
        }
      }
      continue;
    }
    const sp = SPELLS.find((x) => x.id === tBtn.dataset.spellId);
    if (!sp) continue;
    const rank = p.skillRanks[sp.id] || 0;
    const locked = rank <= 0;
    const cd = s.spellCooldowns[sp.id] || 0;
    const effectiveCost = isPvp ? 0 : Math.max(1, Math.round(sp.mpCost * mpDiscount));
    const isBloodMagic = !isPvp && !locked && p.heroClass === "reaver" && p.mp < effectiveCost;
    const bloodHpCost = isBloodMagic ? effectiveCost - Math.max(0, Math.floor(p.mp)) : 0;
    const canBloodCast = isBloodMagic && p.hp > bloodHpCost;
    const outOfMana = !isPvp && !locked && p.mp < effectiveCost && !canBloodCast;
    const maxed = rank >= sp.maxRank;
    const reqHeroLv = !maxed && sp.reqLevels ? sp.reqLevels[rank] : null;
    const canUpgrade = !maxed && (p.skillPoints || 0) > 0 && (reqHeroLv === null || p.level >= reqHeroLv);

    tBtn.classList.toggle("locked", locked);
    tBtn.classList.toggle("can-upgrade", canUpgrade);
    tBtn.classList.toggle("on-cooldown", !locked && cd > 0);
    tBtn.classList.toggle("out-of-mana", outOfMana && cd <= 0);
    tBtn.disabled = locked || outOfMana || cd > 0 || Boolean(p.leap || p.ultCharge) || s.runEnded || s.dyingTimer > 0;
    const cdEl = tBtn.querySelector(".ts-cd");
    if (cdEl) {
      if (!locked && cd > 0) {
        cdEl.hidden = false;
        cdEl.classList.remove("oom");
        cdEl.textContent = String(Math.ceil(cd));
      } else if (outOfMana) {
        cdEl.hidden = false;
        cdEl.classList.add("oom");
        cdEl.textContent = "OUT OF MANA";
      } else {
        cdEl.hidden = true;
        cdEl.classList.remove("oom");
      }
    }
    const plusEl = tBtn.querySelector(".ts-plus");
    if (plusEl) plusEl.hidden = !canUpgrade;
    tBtn.querySelectorAll(".ts-pip").forEach((pip, idx) => pip.classList.toggle("filled", idx < rank));
  }

  const subType = p.equipment?.subweapon?.subType;
  const dashBaseLabel =
    subType === "shield"
      ? "Shield Dash"
      : subType === "arrows"
        ? "3x Arrow Dash"
        : subType === "book"
          ? "Blink Dash"
          : "Dash";
  const dashCdMax = s.isHookWars ? Math.max(1.25, 2.5 - (s.hookWarsUpgrades?.dash || 0) * 0.25) : isPvp ? 6.0 : getDashCooldown(p);
  const hookLockedDash = Boolean(s.isHookWars && s.hookWarsInFlight);
  const dashBtn = document.getElementById("btn-dash");
  if (dashBtn) {
    dashBtn.disabled = p.dashCd > 0 || hookLockedDash;
    dashBtn.classList.toggle("on-cooldown", p.dashCd > 0 || hookLockedDash);
    dashBtn.classList.remove("out-of-mana");
    dashBtn.textContent = hookLockedDash
      ? "Dash (Hook Active)"
      : p.dashCd > 0
        ? `${dashBaseLabel} (${p.dashCd.toFixed(1)}s)`
        : `${dashBaseLabel} (${dashCdMax.toFixed(1).replace(/\.0$/, "")}s CD)`;
    dashBtn.title = "Dash skill adapts to Sub-Weapon: Shield = Shield Bash · Arrows = 3 Ricochet Arrows · Tome/Book = Blink Teleport";
  }
  const tDash = document.getElementById("touch-btn-dash");
  const tDashCd = document.getElementById("touch-dash-cd");
  if (tDash && tDashCd) {
    tDash.disabled = p.dashCd > 0 || hookLockedDash;
    tDash.classList.toggle("on-cooldown", p.dashCd > 0 || hookLockedDash);
    tDash.classList.remove("out-of-mana");
    if (p.dashCd > 0) {
      tDashCd.hidden = false;
      tDashCd.classList.remove("oom");
      tDashCd.textContent = String(Math.ceil(p.dashCd));
    } else {
      tDashCd.hidden = true;
      tDashCd.classList.remove("oom");
    }
  }
  const runeBadge = document.getElementById("hook-rune-badge");
  const runeImg = document.getElementById("hook-rune-badge-img");
  const runeTimer = document.getElementById("hook-rune-badge-timer");
  if (runeBadge && runeImg && runeTimer) {
    const buffKind = s.isHookWars ? s.hookWarsBuff : null;
    const buffRem = s.hookWarsBuffTimer || 0;
    const meta = buffKind && buffRem > 0 ? HOOK_RUNE_UI_META[buffKind] : null;
    if (meta) {
      runeBadge.hidden = false;
      runeBadge.style.setProperty("--rune-color", meta.color);
      if (runeBadge.dataset.kind !== buffKind) {
        runeBadge.dataset.kind = buffKind;
        runeImg.src = meta.src;
      }
      runeTimer.textContent = `${Math.ceil(buffRem)}s`;
    } else {
      runeBadge.hidden = true;
      delete runeBadge.dataset.kind;
    }
  }
  const skillBtn = document.getElementById("btn-skills");
  const ptsEl = document.getElementById("skill-points-count");
  const mSkillBtn = document.getElementById("mhud-btn-skills");
  const mPtsEl = document.getElementById("mhud-skill-pts");
  const pts = p.skillPoints || 0;
  if (skillBtn && ptsEl) {
    ptsEl.textContent = pts;
    skillBtn.classList.toggle("has-points", pts > 0);
  }
  if (mSkillBtn && mPtsEl) {
    mPtsEl.textContent = pts;
    mSkillBtn.classList.toggle("has-points", pts > 0);
  }

  const promptBtn = document.getElementById("btn-interact-prompt");
  if (promptBtn) {
    const ni = runtime.nearbyInteractable;
    const modalOpen = Boolean(document.querySelector("dialog[open]"));
    if (ni && !s.runEnded && !modalOpen) {
      const useBrowserHud = document.body.classList.contains("browser-hud") || !isTouchOnlyDevice();
      const nextText = useBrowserHud ? `${ni.label} [F/E]` : `Tap: ${ni.label}`;
      if (promptBtn.hidden) promptBtn.hidden = false;
      if (promptBtn.textContent !== nextText) promptBtn.textContent = nextText;
      promptBtn.style.borderColor = ni.color || "#facc15";
    } else if (!promptBtn.hidden) {
      promptBtn.hidden = true;
    }
  }
}

const SHORTCUT_HOTKEYS = ["Z", "X", "C", "V", "B"];

export function renderShortcuts() {
  const s = runtime.state;
  if (!s) return;
  const p = s.player;
  pruneEmptyShortcuts(p);
  if (!Array.isArray(p.shortcuts)) p.shortcuts = [null, null, null, null, null];
  while (p.shortcuts.length < 5) p.shortcuts.push(null);
  const slots = p.shortcuts;
  const bagOpen = !isMobileLayout() || Boolean(document.getElementById("panel-bag")?.classList.contains("mobile-open"));
  for (const containerId of bagOpen ? ["mobile-shortcuts", "drawer-shortcuts"] : ["mobile-shortcuts"]) {
    const container = document.getElementById(containerId);
    if (!container) continue;
    container.innerHTML = "";
    for (let idx = 0; idx < 5; idx++) {
      const itemId = slots[idx];
      const item = itemId ? p.inventory.find((i) => i.id === itemId && (i.qty || 1) > 0) : null;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "shortcut-slot";
      btn.title = item ? `${item.name} (Shortcut ${idx + 1} · [${SHORTCUT_HOTKEYS[idx]}])` : `Empty Shortcut ${idx + 1} ([${SHORTCUT_HOTKEYS[idx]}])`;
      const badgeHtml = containerId === "mobile-shortcuts" ? `<span class="hud-hotkey-badge">${SHORTCUT_HOTKEYS[idx]}</span>` : "";
      if (item) {
        btn.innerHTML = `${badgeHtml}<img src="${item.icon}" alt="${item.name}" />${item.qty > 1 ? `<span class="inv-qty">${item.qty}</span>` : ""}`;
      } else {
        btn.innerHTML = `${badgeHtml}<span class="shortcut-empty-num">${idx + 1}</span>`;
      }
      if (containerId === "drawer-shortcuts") {
        btn.dataset.shortcutIdx = String(idx);
        if (item) {
          attachBagDragSource(btn, {
            kind: "shortcut",
            fromSlot: idx,
            itemId: item.id,
            icon: item.icon,
            name: item.name,
            color: "#facc15",
          });
        }
      }
      btn.addEventListener("click", () => {
        if (performance.now() < suppressBagClickUntil) return;
        if (containerId === "drawer-shortcuts") {
          if (item && uiHooks.openItemActionDialog) {
            const invIdx = p.inventory.indexOf(item);
            if (invIdx >= 0) uiHooks.openItemActionDialog(invIdx);
          } else {
            addLog(`Shortcut ${idx + 1} is empty. Drag a consumable here or tap an item in your bag to assign it.`, "info");
          }
        } else if (uiHooks.useShortcut) {
          uiHooks.useShortcut(idx);
        }
      });
      container.appendChild(btn);
    }
  }
}

export function updateUI() {
  const s = runtime.state;
  if (!s) return;
  runtime.uiDirty = false;
  const p = s.player;
  const stats = getPlayerStats();
  p.hp = Math.min(p.hp, stats.maxHp);
  p.mp = Math.min(p.mp, stats.maxMp);

  const cls = HERO_CLASSES[p.heroClass === "paladin" ? "gilded" : p.heroClass] || HERO_CLASSES.gilded;
  document.getElementById("hero-name").textContent = p.name || "Sir Aldric";
  const classEl = document.querySelector(".hero-class");
  if (classEl) {
    classEl.innerHTML = `${cls.name} &middot; Lv <span id="stat-level">${p.level}</span>`;
    classEl.title = `${cls.passiveName}: ${cls.passiveDesc} | ${cls.dashName}: ${cls.dashDesc}`;
  }
  const passiveCard = document.getElementById("hero-passive-card");
  if (passiveCard) {
    const clsKey = cls.id === "gilded" ? "gilded" : cls.id === "ranger" ? "ranger" : cls.id === "reaver" ? "reaver" : "mage";
    const passiveIcon = clsKey === "reaver"
      ? "assets/generated/reaver/reaver-skill-icons/128x128/reaver_1a_sanguine_reap.png"
      : `assets/generated/hero_icons/passive_${clsKey}.png`;
    const dashIcon = clsKey === "reaver"
      ? "assets/generated/reaver/reaver-skill-icons/128x128/reaver_2b_sanguine_chains.png"
      : `assets/generated/hero_icons/dash_${clsKey}.png`;
    passiveCard.innerHTML = `
      <div class="hero-passive-block">
        <div class="hero-passive-head">
          <img src="${passiveIcon}" alt="" class="hero-passive-icon" />
          <div class="hero-passive-title">Passive &middot; ${cls.passiveName}</div>
        </div>
        <div class="hero-passive-desc">${cls.passiveDesc}</div>
        ${cls.growthDesc ? `<div class="hero-passive-growth">${cls.growthDesc}</div>` : ""}
      </div>
      <div class="hero-passive-block hero-dash-block">
        <div class="hero-passive-head">
          <img src="${dashIcon}" alt="" class="hero-passive-icon" />
          <div class="hero-passive-title dash-title">Dash &middot; ${cls.dashName}</div>
        </div>
        <div class="hero-passive-desc">${cls.dashDesc}</div>
      </div>
    `;
  }
  document.getElementById("act-subtitle").textContent = `Floor ${s.floor} — ${s.level.act.name}`;
  document.getElementById("mhud-name").textContent = p.name || "Sir Aldric";
  document.getElementById("mhud-level").textContent = p.level;
  document.getElementById("mhud-hp").textContent = `${Math.ceil(p.hp)}/${stats.maxHp}`;
  document.getElementById("mhud-mp").textContent = `${Math.floor(p.mp)}/${stats.maxMp}`;
  document.getElementById("mhud-xp").textContent = `${p.xp}/${p.xpNext}`;
  document.getElementById("mhud-bar-hp").style.width = `${(p.hp / stats.maxHp) * 100}%`;
  document.getElementById("mhud-bar-mp").style.width = `${(p.mp / stats.maxMp) * 100}%`;
  document.getElementById("mhud-bar-xp").style.width = `${(p.xp / p.xpNext) * 100}%`;
  document.getElementById("soul-shards-count").textContent = runtime.meta.soulShards;
  document.getElementById("stat-hp").textContent = `${Math.ceil(p.hp)} / ${stats.maxHp}`;
  document.getElementById("stat-mp").textContent = `${Math.floor(p.mp)} / ${stats.maxMp}`;
  document.getElementById("stat-xp").textContent = `${p.xp} / ${p.xpNext}`;
  document.getElementById("bar-hp").style.width = `${(p.hp / stats.maxHp) * 100}%`;
  document.getElementById("bar-mp").style.width = `${(p.mp / stats.maxMp) * 100}%`;
  document.getElementById("bar-xp").style.width = `${(p.xp / p.xpNext) * 100}%`;

  document.getElementById("stat-atk").textContent = stats.atk;
  document.getElementById("stat-def").textContent = stats.def;
  document.getElementById("stat-crit").textContent = `${stats.crit}%`;
  document.getElementById("stat-gold").textContent = p.gold;
  const mhudGoldEl = document.getElementById("mhud-gold");
  if (mhudGoldEl) mhudGoldEl.textContent = p.gold;
  const bagHpEl = document.getElementById("bag-stat-hp");
  const bagMpEl = document.getElementById("bag-stat-mp");
  const bagXpEl = document.getElementById("bag-stat-xp");
  const bagAtkEl = document.getElementById("bag-stat-atk");
  const bagDefEl = document.getElementById("bag-stat-def");
  const bagCritEl = document.getElementById("bag-stat-crit");
  if (bagHpEl) bagHpEl.textContent = `${Math.ceil(p.hp)}/${stats.maxHp}`;
  if (bagMpEl) bagMpEl.textContent = `${Math.floor(p.mp)}/${stats.maxMp}`;
  if (bagXpEl) bagXpEl.textContent = `${p.xp}/${p.xpNext}`;
  if (bagAtkEl) bagAtkEl.textContent = stats.atk;
  if (bagDefEl) bagDefEl.textContent = stats.def;
  if (bagCritEl) bagCritEl.textContent = `${stats.crit}%`;
  const bagNameEl = document.getElementById("bag-char-name");
  if (bagNameEl) bagNameEl.textContent = `${p.name} · Lv ${p.level}`;

  const count = s.shardsCollected.filter(Boolean).length;
  document.getElementById("shards-collected").textContent = count;
  [1, 2, 3, 4].forEach((n, i) => {
    const el = document.getElementById(`crown-shard-${n}`);
    const claimed = Boolean(s.shardsCollected[i]);
    if (el) {
      el.classList.toggle("collected", claimed);
      const img = el.querySelector(".shard-img");
      if (img) {
        const nextSrc = claimed ? img.dataset.claimed : img.dataset.unclaimed;
        if (nextSrc && img.getAttribute("src") !== nextSrc) img.setAttribute("src", nextSrc);
      }
    }
  });

  // Sync Mobile Attack Wheel knob icon with currently equipped weapon (sword / wand / arrow)
  const atkWheel = document.getElementById("touch-atk-wheel");
  if (atkWheel) {
    const wCat = getWeaponCategory(p.equipment?.weapon);
    const knobKind = wCat === "bow" ? "arrow" : wCat === "wand" ? "wand" : "sword";
    atkWheel.dataset.weaponKind = knobKind;
  }

  // Relics panel
  const relicsCountEl = document.getElementById("relics-count");
  const relicsListEl = document.getElementById("relics-list");
  if (relicsCountEl && relicsListEl) {
    const owned = p.relics || [];
    relicsCountEl.textContent = owned.length;
    relicsListEl.innerHTML = "";
    if (owned.length === 0) {
      relicsListEl.innerHTML = `<span class="hint-text">Find Relics at Shrines &amp; Trial Chests</span>`;
    } else {
      for (const rId of owned) {
        const rel = RELICS[rId];
        if (!rel) continue;
        const badge = document.createElement("div");
        badge.className = "relic-pill";
        badge.style.borderColor = rel.color;
        badge.title = rel.desc;
        badge.innerHTML = `<strong style="color:${rel.color}">${rel.name}</strong><span>${rel.desc}</span>`;
        relicsListEl.appendChild(badge);
      }
    }
  }

  const eqEl = document.getElementById("equipment-slots");
  if (eqEl) {
    eqEl.innerHTML = "";
    const eqIsRanger = p.heroClass === "ranger";
    const eqIsMage = p.heroClass === "mage";
    const eqIsReaver = p.heroClass === "reaver";
    const eqSilMap = {
      helmet: "assets/generated/slot_silhouettes/helmet.png",
      necklace: "assets/generated/slot_silhouettes/necklace.png",
      armor: "assets/generated/slot_silhouettes/armor.png",
      ring: "assets/generated/slot_silhouettes/ring.png",
      boots: "assets/generated/slot_silhouettes/boots.png",
      weapon: eqIsReaver
        ? "assets/generated/icons_white/weapon_reaver_scythe.png"
        : `assets/generated/slot_silhouettes/${eqIsRanger ? "bow" : eqIsMage ? "staff" : "sword"}.png`,
      subweapon: eqIsReaver
        ? "assets/generated/icons_white/sub_reaver_chalice.png"
        : `assets/generated/slot_silhouettes/${eqIsRanger ? "quiver" : eqIsMage ? "tome" : "shield"}.png`,
    };
    const slotOrder = ["helmet", "necklace", "weapon", "armor", "subweapon", "ring", "boots"];
    for (const slot of slotOrder) {
      const item = p.equipment?.[slot] || null;
      const row = document.createElement("div");
      row.className = "equip-slot";
      const slotLabel = slot === "subweapon" ? "Sub-Weapon" : slot;
      row.innerHTML = `<span class="slot-name">${slotLabel}</span>`;
      if (item) {
        const rInfo = getRarityInfo(item);
        row.style.borderLeft = `3px solid ${rInfo.color}`;
        row.style.cursor = "pointer";
        row.innerHTML += `<span class="equip-item-wrap"><img src="${item.icon}" class="pixel-icon" alt="" /><span style="color:${rInfo.color}">${item.name}</span></span>`;
        row.title = `[${rInfo.label}] ${item.name} — Click to Unequip or Delete`;
        row.addEventListener("click", () => {
          if (uiHooks.openEquippedActionDialog) uiHooks.openEquippedActionDialog(slot);
        });
      } else {
        row.innerHTML += `<span class="equip-empty-text">Empty</span><img src="${eqSilMap[slot]}" class="equip-slot-sil" alt="" />`;
      }
      eqEl.appendChild(row);
    }
  }

  const statsOpen = !isMobileLayout() || Boolean(document.getElementById("panel-stats")?.classList.contains("mobile-open"));
  const bagOpen = !isMobileLayout() || Boolean(document.getElementById("panel-bag")?.classList.contains("mobile-open"));

  const statsSkillsEl = document.getElementById("stats-skills-list");
  if (statsSkillsEl && statsOpen) {
    statsSkillsEl.innerHTML = "";
    const activeSpells = getActiveSpells(p);
    activeSpells.forEach((sp, idx) => {
      const rank = p.skillRanks[sp.id] || 0;
      const locked = rank <= 0;
      const rIdx = Math.max(0, rank - 1);
      const cd = sp.cooldowns ? sp.cooldowns[Math.min(rIdx, sp.cooldowns.length - 1)] : 0;
      const reqLv = sp.reqLevels ? sp.reqLevels[rank] : null;
      const card = document.createElement("div");
      card.className = `stats-skill-card${locked ? " locked" : ""}${sp.isUltimate ? " ult" : ""}`;
      card.style.borderLeftColor = sp.color || "#38bdf8";
      const rankText = locked
        ? (reqLv ? `Locked (Lv ${reqLv})` : "Locked")
        : `Lv ${rank}/${sp.maxRank}`;
      card.innerHTML = `
        <img src="${sp.icon}" alt="${sp.name}" />
        <div class="stats-skill-meta">
          <div class="stats-skill-head">
            <strong>[${idx + 1}] ${sp.name}${sp.isUltimate ? " · ULT" : ""}</strong>
            <span class="stats-skill-rank">${rankText}</span>
          </div>
          <span class="stats-skill-sub"${p.heroClass === "reaver" ? ' style="color:#fb7185"' : ""}>${sp.hpCostPct ? `${Math.round(sp.hpCostPct * 100)}% HP` : `${sp.mpCost} MP`} · ${cd}s CD</span>
          <span class="stats-skill-desc">${sp.desc}</span>
        </div>
      `;
      statsSkillsEl.appendChild(card);
    });
  }

  const paperdollEl = document.getElementById("bag-equip-paperdoll");
  if (paperdollEl && bagOpen) {
    paperdollEl.innerHTML = "";
    const isRanger = p.heroClass === "ranger";
    const isMage = p.heroClass === "mage";
    const isReaver = p.heroClass === "reaver";
    const weaponSil = isReaver
      ? "assets/generated/icons_white/weapon_reaver_scythe.png"
      : `assets/generated/slot_silhouettes/${isRanger ? "bow" : isMage ? "staff" : "sword"}.png`;
    const subSil = isReaver
      ? "assets/generated/icons_white/sub_reaver_chalice.png"
      : `assets/generated/slot_silhouettes/${isRanger ? "quiver" : isMage ? "tome" : "shield"}.png`;
    const layout = [
      { slot: null },
      { slot: "helmet", label: "Head", sil: "assets/generated/slot_silhouettes/helmet.png" },
      { slot: "necklace", label: "Necklace", sil: "assets/generated/slot_silhouettes/necklace.png" },
      { slot: "weapon", label: "Weapon", sil: weaponSil },
      { slot: "armor", label: "Armor", sil: "assets/generated/slot_silhouettes/armor.png" },
      { slot: "subweapon", label: "Sub", sil: subSil },
      { slot: "ring", label: "Ring", sil: "assets/generated/slot_silhouettes/ring.png" },
      { slot: "boots", label: "Boots", sil: "assets/generated/slot_silhouettes/boots.png" },
      { slot: null },
    ];
    for (const cell of layout) {
      if (!cell.slot) {
        const spacer = document.createElement("div");
        spacer.className = "paperdoll-spacer";
        paperdollEl.appendChild(spacer);
        continue;
      }
      const item = p.equipment?.[cell.slot] || null;
      const box = document.createElement("button");
      box.type = "button";
      box.className = `paperdoll-slot slot-${cell.slot}`;
      box.dataset.slot = cell.slot;
      if (item) {
        const rInfo = getRarityInfo(item);
        const lv = item.upgradeLv || 0;
        if (lv > 0) box.classList.add(`temper-${Math.min(6, lv)}`);
        box.style.borderColor = rInfo.color;
        const forgeBadge = lv > 0 ? `<span class="forge-lv-badge forge-lv-${Math.min(6, lv)}">+${lv}</span>` : "";
        box.innerHTML = `${forgeBadge}<img src="${item.icon}" class="pixel-icon" alt="${item.name}" /><span class="pd-label" style="color:${rInfo.color}">${cell.label}</span>`;
        const rEff = getItemRarityEffect(item, p.heroClass);
        box.title = `[${rInfo.label}] ${item.name} — ${item.desc}${rEff ? ` · ✦ ${rEff.label}` : ""}`;
        attachBagDragSource(box, {
          kind: "unequip",
          slot: cell.slot,
          icon: item.icon,
          name: item.name,
          color: rInfo.color,
        });
        box.addEventListener("click", () => {
          if (performance.now() < suppressBagClickUntil) return;
          if (uiHooks.openEquippedActionDialog) uiHooks.openEquippedActionDialog(cell.slot);
        });
      } else {
        box.innerHTML = `<img src="${cell.sil}" class="pd-img-silhouette" alt="" /><span class="pd-empty">${cell.label}</span>`;
        box.title = `${cell.label} (Empty)`;
      }
      paperdollEl.appendChild(box);
    }
  }

  const setData = getActiveSetBonuses(p);
  const activeSets = setData.activeLabels;
  if (eqEl && activeSets.length > 0) {
    const setSummary = document.createElement("div");
    setSummary.className = "equip-set-bonuses";
    for (const st of activeSets) {
      const tag = document.createElement("div");
      tag.className = "equip-set-tag";
      tag.style.borderColor = st.color;
      tag.innerHTML = `<strong style="color:${st.color}">${st.name} (${st.count})</strong><span>${st.label}</span>`;
      setSummary.appendChild(tag);
    }
    eqEl.appendChild(setSummary);
  }
  const bagSetsEl = document.getElementById("bag-active-sets");
  const tabSetsBtn = document.getElementById("bag-tab-sets");
  const tabRelicsBtn = document.getElementById("bag-tab-relics");
  const relicsList = Array.isArray(p.relics) ? p.relics : [];
  if (tabSetsBtn) tabSetsBtn.classList.toggle("active", bagInfoTab === "sets");
  if (tabRelicsBtn) {
    tabRelicsBtn.classList.toggle("active", bagInfoTab === "relics");
    tabRelicsBtn.textContent = `Relics (${relicsList.length})`;
  }
  if (bagSetsEl) {
    bagSetsEl.innerHTML = "";
    if (bagInfoTab === "relics") {
      if (relicsList.length > 0) {
        for (const rId of relicsList) {
          const rel = RELICS[rId];
          if (!rel) continue;
          const row = document.createElement("div");
          row.className = "bag-set-item";
          row.style.borderColor = rel.color || "#38bdf8";
          row.innerHTML = `<strong style="color:${rel.color || "#38bdf8"}">${rel.name}</strong><span>${rel.desc}</span>`;
          bagSetsEl.appendChild(row);
        }
      } else {
        const emptyEl = document.createElement("div");
        emptyEl.className = "bag-sets-empty";
        emptyEl.textContent = "No relics collected";
        bagSetsEl.appendChild(emptyEl);
      }
    } else if (activeSets.length > 0) {
      for (const st of activeSets) {
        const row = document.createElement("div");
        row.className = "bag-set-item";
        row.style.borderColor = st.color;
        row.innerHTML = `<strong style="color:${st.color}">${st.name} (${st.count})</strong><span>${st.label}</span>`;
        bagSetsEl.appendChild(row);
      }
    } else {
      const emptyEl = document.createElement("div");
      emptyEl.className = "bag-sets-empty";
      emptyEl.textContent = "No active set bonuses";
      bagSetsEl.appendChild(emptyEl);
    }
  }

  const hpCount = p.inventory
    .filter((i) => i.id === "health_potion" || i.id === "medium_health_potion" || i.id === "small_health_potion")
    .reduce((sum, i) => sum + (i.qty || 1), 0);
  const mpCount = p.inventory
    .filter((i) => i.id === "mana_potion" || i.id === "medium_mana_potion" || i.id === "small_mana_potion")
    .reduce((sum, i) => sum + (i.qty || 1), 0);
  document.getElementById("quick-hp-count").textContent = hpCount;
  document.getElementById("quick-mp-count").textContent = mpCount;

  const maxInv = getMaxInventory(p);
  const totalItems = p.inventory.reduce((sum, it) => sum + (it?.qty || 1), 0);
  const invTotalEl = document.getElementById("inv-total");
  if (invTotalEl) invTotalEl.textContent = totalItems;
  document.getElementById("inv-count").textContent = p.inventory.length;
  const invMaxEl = document.getElementById("inv-max");
  if (invMaxEl) invMaxEl.textContent = maxInv;
  const mobBagCountEl = document.getElementById("mobile-bag-count");
  if (mobBagCountEl) mobBagCountEl.textContent = totalItems;

  ensureInvToolbarWired();
  let upgradeCount = 0;
  for (let i = 0; i < p.inventory.length; i++) {
    if (p.inventory[i] && isBetterEquipmentItem(p.inventory[i], p)) upgradeCount += 1;
  }

  const pageSize = 20;
  const totalPages = Math.max(1, Math.ceil(maxInv / pageSize));
  if (invPage >= totalPages) invPage = totalPages - 1;
  const startIdx = invPage * pageSize;
  const endIdx = Math.min(maxInv, startIdx + pageSize);

  const pagerEl = document.getElementById("inv-pager");
  const prevBtn = document.getElementById("inv-prev-page");
  const nextBtn = document.getElementById("inv-next-page");
  const pageLabel = document.getElementById("inv-page-label");
  if (pagerEl) pagerEl.hidden = totalPages <= 1;
  if (prevBtn) prevBtn.disabled = invPage <= 0;
  if (nextBtn) nextBtn.disabled = invPage >= totalPages - 1;
  if (pageLabel) pageLabel.textContent = `${invPage + 1} / ${totalPages}`;

  const trashBtn = document.getElementById("inv-trash-toggle");
  if (trashBtn) {
    trashBtn.classList.toggle("active", trashMode);
    trashBtn.setAttribute("aria-pressed", String(trashMode));
  }
  const toggleBtn = document.getElementById("inv-batch-toggle");
  const autoEquipBtn = document.getElementById("inv-auto-equip");
  const delBtn = document.getElementById("inv-batch-delete");
  const cancelBtn = document.getElementById("inv-batch-cancel");
  if (toggleBtn) toggleBtn.hidden = batchSelectMode || p.inventory.length === 0;
  if (autoEquipBtn) autoEquipBtn.hidden = batchSelectMode || upgradeCount === 0;
  if (delBtn) {
    delBtn.hidden = !batchSelectMode;
    delBtn.disabled = batchSelected.size === 0;
    delBtn.textContent = `Delete (${batchSelected.size})`;
  }
  if (cancelBtn) cancelBtn.hidden = !batchSelectMode;

  const invGrid = document.getElementById("inventory-grid");
  if (invGrid && bagOpen) {
  invGrid.innerHTML = "";
  for (let offset = 0; offset < pageSize; offset++) {
    const i = startIdx + offset;
    const btn = document.createElement("button");
    btn.type = "button";
    if (i >= maxInv) {
      btn.className = "inv-slot locked";
      btn.disabled = true;
      btn.title = "Locked Slot";
      btn.innerHTML = `<svg viewBox="0 0 24 24" class="inv-lock-icon" aria-hidden="true"><path d="M7 10V7a5 5 0 0 1 10 0v3h1a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h1zm2 0h6V7a3 3 0 0 0-6 0v3z" fill="currentColor"/></svg>`;
      invGrid.appendChild(btn);
      continue;
    }
    const item = p.inventory[i];
    const isUpgrade = item ? isBetterEquipmentItem(item, p) : false;
    const isSelected = batchSelectMode && batchSelected.has(i);
    const lv = item?.upgradeLv || 0;
    const temperCls = lv > 0 ? ` temper-${Math.min(6, lv)}` : "";
    btn.className = `inv-slot ${item ? "" : "empty"}${temperCls}${item?.scrollColor ? " scroll-outline" : ""}${isUpgrade ? " upgrade-ready" : ""}${isSelected ? " batch-selected" : ""}${item && trashMode ? " trash-target" : ""}`;
    if (item) {
      btn.dataset.invIndex = String(i);
      const rInfo = getRarityInfo(item);
      if (item.scrollColor) btn.style.setProperty("--scroll-glow", item.scrollColor);
      if (!isUpgrade && !isSelected && !trashMode) btn.style.borderColor = rInfo.color;
      btn.style.background = rInfo.bg;
      const rEff = getItemRarityEffect(item, p.heroClass);
      btn.title = trashMode
        ? `Trash ${item.name} (Click to confirm)`
        : batchSelectMode
          ? `Select ${item.name} for batch delete`
          : `[${rInfo.label}] ${item.name} — ${item.desc}${rEff ? ` · ✦ ${rEff.label}` : ""}${isUpgrade ? " [BETTER GEAR AVAILABLE!]" : ""}`;
      if (item.type === "consumable" && !trashMode && !batchSelectMode) {
        attachBagDragSource(btn, {
          kind: "inv",
          itemId: item.id,
          icon: item.icon,
          name: item.name,
          color: rInfo.color,
        });
      } else if (item.slot && !trashMode && !batchSelectMode) {
        attachBagDragSource(btn, {
          kind: "equip",
          invIndex: i,
          slot: item.slot,
          icon: item.icon,
          name: item.name,
          color: rInfo.color,
        });
      }
      const forgeBadge = lv > 0 ? `<span class="forge-lv-badge forge-lv-${Math.min(6, lv)}">+${lv}</span>` : "";
      btn.innerHTML = `<span class="inv-rarity-dot" style="background:${rInfo.color}"></span>${forgeBadge}${isUpgrade ? `<span class="inv-upgrade-badge" title="Better than equipped">▲</span>` : ""}${isSelected ? `<span class="inv-batch-check">✓</span>` : ""}<img src="${item.icon}" alt="${item.name}" />${item.qty > 1 ? `<span class="inv-qty">${item.qty}</span>` : ""}`;
      btn.addEventListener("click", async () => {
        if (performance.now() < suppressBagClickUntil) return;
        if (trashMode) {
          const qtyLabel = item.qty > 1 ? ` (x${item.qty})` : "";
          const choice = uiHooks.openConfirmDialog
            ? await uiHooks.openConfirmDialog({
                eyebrow: "Trash Item",
                title: `Trash ${item.name}${qtyLabel}?`,
                message: "This will permanently discard the item from your bag.",
                confirmLabel: "Trash",
                cancelLabel: "Keep",
              })
            : "confirm";
          if (choice === true || choice === "confirm") {
            const curIdx = p.inventory.indexOf(item);
            if (curIdx >= 0) p.inventory.splice(curIdx, 1);
            pruneEmptyShortcuts(p);
            sfx.hit();
            addLog(`Trashed ${item.name}${qtyLabel}.`, "info");
            saveRun();
            runtime.uiDirty = true;
            updateUI();
          }
        } else if (batchSelectMode) {
          if (batchSelected.has(i)) batchSelected.delete(i);
          else batchSelected.add(i);
          updateUI();
        } else if (uiHooks.openItemActionDialog) {
          uiHooks.openItemActionDialog(i);
        }
      });
    } else {
      btn.disabled = true;
    }
    invGrid.appendChild(btn);
  }
  }

  const invUpgradePill = document.getElementById("inv-upgrade-pill");
  if (invUpgradePill) {
    invUpgradePill.hidden = upgradeCount === 0;
    invUpgradePill.textContent = upgradeCount > 1 ? `▲ ${upgradeCount} Upgrades` : "▲ Better Gear";
  }
  const mobBagBtn = document.getElementById("btn-mobile-bag");
  const mobBagUpgrade = document.getElementById("mobile-bag-upgrade");
  if (mobBagBtn) mobBagBtn.classList.toggle("has-upgrade", upgradeCount > 0);
  if (mobBagUpgrade) {
    mobBagUpgrade.hidden = upgradeCount === 0;
    mobBagUpgrade.innerHTML = `<span class="gear-arrow-anim">▲</span> ${upgradeCount > 1 ? upgradeCount : "Gear"}`;
  }

  renderShortcuts();
}

const HOOK_RUNE_UI_META = {
  haste: { src: "assets/generated/hook_runes/rune_haste.png", color: "#38bdf8", short: "HASTE" },
  long: { src: "assets/generated/hook_runes/rune_long.png", color: "#a855f7", short: "LONG" },
  crimson: { src: "assets/generated/hook_runes/rune_crimson.png", color: "#f43f5e", short: "CRIMSON" },
  double: { src: "assets/generated/hook_runes/rune_double.png", color: "#facc15", short: "TWIN" },
  frost: { src: "assets/generated/hook_runes/rune_frost.png", color: "#67e8f9", short: "FROST" },
  aegis: { src: "assets/generated/hook_runes/rune_aegis.png", color: "#4ade80", short: "AEGIS" },
};
let hwCalloutTimer = null;
let hwFlashTimer = null;
let hwHudCache = null;
let hwHudPrev = Object.create(null);
let hwHudLastTs = 0;

function resetHwHudState() {
  hwHudPrev = Object.create(null);
  hwHudLastTs = 0;
}

function getHwHudRefs() {
  if (hwHudCache && hwHudCache.root?.isConnected) return hwHudCache;
  const root = document.getElementById("hookwars-hud");
  if (!root) return null;
  const sideRefs = (prefix) => ({
    side: document.getElementById(`hw-${prefix}-side`),
    name: document.getElementById(`hw-${prefix}-name`),
    tag: document.getElementById(`hw-${prefix}-tag`),
    streak: document.getElementById(`hw-${prefix}-streak`),
    fill: document.getElementById(`hw-${prefix}-hp-fill`),
    text: document.getElementById(`hw-${prefix}-hp-text`),
    hitState: document.getElementById(`hw-${prefix}-hit-state`),
    hookPill: document.getElementById(`hw-${prefix}-hook-cd`),
    dashPill: document.getElementById(`hw-${prefix}-dash-cd`),
    accPill: document.getElementById(`hw-${prefix}-acc`),
    buffPill: document.getElementById(`hw-${prefix}-buff`),
    buffImg: document.getElementById(`hw-${prefix}-buff-img`),
    buffTxt: document.getElementById(`hw-${prefix}-buff-text`),
  });
  hwHudCache = {
    root,
    sbBar: document.getElementById("pvp-sandbox-bar"),
    p1: sideRefs("p1"),
    p2: sideRefs("p2"),
    arena: document.getElementById("hw-arena-name"),
    sc0: document.getElementById("hw-score-0"),
    sc1: document.getElementById("hw-score-1"),
    timer: document.getElementById("hw-timer"),
    riverRune: document.getElementById("hw-river-rune"),
    riverImg: document.getElementById("hw-river-rune-img"),
    riverText: document.getElementById("hw-river-rune-text"),
    upgStrip: document.getElementById("hw-upgrade-strip"),
    goldVal: document.getElementById("hw-gold-val"),
    upgBtns: ["spd", "rng", "dmg", "dash"].map((kind) => {
      const btn = document.querySelector(`[data-hw-upg="${kind}"]`);
      return {
        kind,
        btn,
        nameEl: btn?.querySelector(".hw-upg-name") || null,
        costEl: btn?.querySelector(".hw-upg-cost") || null,
      };
    }),
  };
  return hwHudCache;
}

function hwSetText(el, key, val) {
  if (!el || hwHudPrev[key] === val) return;
  hwHudPrev[key] = val;
  el.textContent = val;
}

function hwSetClass(el, key, val) {
  if (!el || hwHudPrev[key] === val) return;
  hwHudPrev[key] = val;
  el.className = val;
}

function hwSetHidden(el, key, hidden) {
  if (!el || hwHudPrev[key] === hidden) return;
  hwHudPrev[key] = hidden;
  el.hidden = hidden;
}

function hwToggleClass(el, cls, key, active) {
  if (!el || hwHudPrev[key] === active) return;
  hwHudPrev[key] = active;
  el.classList.toggle(cls, active);
}

function hwSetWidth(el, key, val) {
  if (!el || hwHudPrev[key] === val) return;
  hwHudPrev[key] = val;
  el.style.width = val;
}

export function clearHookWarsCallout() {
  if (hwCalloutTimer) {
    clearTimeout(hwCalloutTimer);
    hwCalloutTimer = null;
  }
  if (hwFlashTimer) {
    clearTimeout(hwFlashTimer);
    hwFlashTimer = null;
  }
  const banner = document.getElementById("hw-hit-banner");
  const flash = document.getElementById("hw-screen-flash");
  const kf = document.getElementById("hw-killfeed");
  const upg = document.getElementById("hw-upgrade-strip");
  const emotePop = document.getElementById("hw-emote-pop");
  if (banner) banner.hidden = true;
  if (flash) flash.hidden = true;
  if (kf) {
    kf.innerHTML = "";
    kf.hidden = true;
  }
  if (upg) upg.hidden = true;
  if (emotePop) emotePop.hidden = true;
}

export function pushHookWarsKillFeed({ text = "", tone = "you" } = {}) {
  const kf = document.getElementById("hw-killfeed");
  if (!kf || !text) return;
  kf.hidden = false;
  const item = document.createElement("div");
  item.className = `hw-kf-item tone-${tone}`;
  item.textContent = text;
  kf.appendChild(item);
  while (kf.children.length > 2) {
    kf.firstElementChild?.remove();
  }
  setTimeout(() => {
    item.remove();
    if (kf.children.length === 0) kf.hidden = true;
  }, 4500);
}

export function triggerHookWarsCallout({ variant = "hit", badge = "", title = "", detail = "", durationMs = 1750 } = {}) {
  const banner = document.getElementById("hw-hit-banner");
  const badgeEl = document.getElementById("hw-hit-badge");
  const titleEl = document.getElementById("hw-hit-title");
  const detailEl = document.getElementById("hw-hit-detail");
  const flash = document.getElementById("hw-screen-flash");

  if (banner && titleEl) {
    if (hwCalloutTimer) clearTimeout(hwCalloutTimer);
    if (badgeEl) {
      badgeEl.textContent = badge;
      badgeEl.hidden = !badge;
    }
    titleEl.textContent = title;
    if (detailEl) {
      detailEl.textContent = detail;
      detailEl.hidden = !detail;
    }
    banner.hidden = true;
    banner.className = `hw-hit-banner v-${variant}`;
    void banner.offsetWidth;
    banner.hidden = false;
    hwCalloutTimer = setTimeout(() => {
      banner.hidden = true;
      hwCalloutTimer = null;
    }, Math.max(400, durationMs));
  }

  if (flash) {
    if (hwFlashTimer) clearTimeout(hwFlashTimer);
    flash.hidden = true;
    flash.className = `hw-screen-flash v-${variant}`;
    void flash.offsetWidth;
    flash.hidden = false;
    hwFlashTimer = setTimeout(() => {
      flash.hidden = true;
      hwFlashTimer = null;
    }, 460);
  }
}

export function updateRoomAndBossHUD() {
  const s = runtime.state;
  if (!s) return;

  const sfHud = document.getElementById("pvp-sf-hud");
  const coopHud = document.getElementById("coop-raid-hud");
  const hwHud = document.getElementById("hookwars-hud");
  if (s.isPvp) {
    document.body.classList.add("pvp-active");
    const opp = s.pvpOpponent;
    const p = s.player;
    const stats = getPlayerStats(p);
    const mySc = s.pvpScores?.[s.pvpMySlot] || 0;
    const oppSc = s.pvpScores?.[s.pvpMySlot === 0 ? 1 : 0] || 0;

    const badge = document.getElementById("room-enemy-badge");
    if (badge) badge.hidden = true;
    const bossBar = document.getElementById("boss-hud-bar");
    if (bossBar) bossBar.hidden = true;
    const mMenuBtn = document.getElementById("mhud-btn-menu");
    if (mMenuBtn && mMenuBtn.textContent !== "Lobby") mMenuBtn.textContent = "Lobby";
    const dMenuBtn = document.getElementById("btn-menu");
    if (dMenuBtn && dMenuBtn.textContent !== "Lobby") dMenuBtn.textContent = "Lobby";

    if (s.isCoopRaid && coopHud) {
      if (sfHud) sfHud.hidden = true;
      if (hwHud) hwHud.hidden = true;
      resetHwHudState();
      coopHud.hidden = false;
      const myCls = HERO_CLASSES[p.heroClass === "paladin" ? "gilded" : p.heroClass] || HERO_CLASSES.gilded;
      const oppCls = HERO_CLASSES[opp?.heroClass === "paladin" ? "gilded" : opp?.heroClass] || HERO_CLASSES.gilded;

      const updateCoopHeroRow = (prefix, name, clsName, hp, maxHp, isDowned, isYou) => {
        const rowEl = document.getElementById(`coop-${prefix}-row`);
        const nameEl = document.getElementById(`coop-${prefix}-name`);
        const clsEl = document.getElementById(`coop-${prefix}-class`);
        const fillEl = document.getElementById(`coop-${prefix}-hp-fill`);
        const textEl = document.getElementById(`coop-${prefix}-hp-text`);
        if (rowEl) rowEl.classList.toggle("is-downed", Boolean(isDowned));
        if (nameEl) nameEl.textContent = `${name}${isYou ? " (You)" : " (Ally)"}`;
        if (clsEl) clsEl.textContent = clsName;
        const pct = Math.max(0, Math.min(100, (hp / Math.max(1, maxHp)) * 100));
        if (fillEl) {
          fillEl.style.width = `${pct}%`;
          fillEl.classList.toggle("danger", pct <= 25 || Boolean(isDowned));
        }
        if (textEl) textEl.textContent = isDowned ? "DOWNED" : `${Math.max(0, Math.ceil(hp))} / ${Math.max(1, Math.ceil(maxHp))}`;
      };

      updateCoopHeroRow("p1", p.name || myCls.name, myCls.name, p.hp, stats.maxHp, p.isDowned, true);
      updateCoopHeroRow("p2", opp?.name || oppCls.name, oppCls.name, opp?.hp ?? 0, opp?.maxHp || 1000, opp?.isDowned, false);

      const coopBoss = (s.level?.enemies || []).find((e) => e.isBoss && !e.isPvpPlayer);
      const bIdx = (s.coopBossIndex || 0) + 1;
      const bTot = s.coopBossQueue?.length || 1;
      const sec = Math.max(0, Math.floor(s.coopElapsed || 0));
      const mm = String(Math.floor(sec / 60)).padStart(2, "0");
      const ss = String(sec % 60).padStart(2, "0");

      const waveEl = document.getElementById("coop-boss-wave");
      const bNameEl = document.getElementById("coop-boss-name");
      const phaseEl = document.getElementById("coop-boss-phase");
      const bTimerEl = document.getElementById("coop-boss-timer");
      const bFillEl = document.getElementById("coop-boss-hp-fill");
      const bTextEl = document.getElementById("coop-boss-hp-text");

      if (waveEl) waveEl.textContent = bTot > 1 ? `BOSS ${bIdx}/${bTot}` : "CO-OP RAID";
      if (bTimerEl) bTimerEl.textContent = `${mm}:${ss}`;
      if (coopBoss) {
        const bHp = Math.max(0, Math.ceil(coopBoss.hp));
        const bMax = Math.max(1, Math.ceil(coopBoss.maxHp));
        if (bNameEl) bNameEl.textContent = coopBoss.name || "Boss";
        if (phaseEl) phaseEl.hidden = !coopBoss.enraged;
        if (bFillEl) bFillEl.style.width = `${Math.max(0, Math.min(100, (bHp / bMax) * 100))}%`;
        if (bTextEl) bTextEl.textContent = `${bHp.toLocaleString()} / ${bMax.toLocaleString()}`;
      }
      bgm.play("boss");
      return;
    }

    if (s.isHookWars && hwHud) {
      if (sfHud && !sfHud.hidden) sfHud.hidden = true;
      if (coopHud && !coopHud.hidden) coopHud.hidden = true;
      if (hwHud.hidden) {
        hwHud.hidden = false;
        resetHwHudState();
      }
      const refs = getHwHudRefs();
      if (!refs) return;
      hwSetHidden(refs.sbBar, "sbHidden", true);

      const myHp = Math.max(0, Math.ceil(p.hp));
      const oppHp = Math.max(0, Math.ceil(opp?.hp ?? 1000));
      const sc0 = s.hookWarsScore?.[0] || 0;
      const sc1 = s.hookWarsScore?.[1] || 0;
      const myFrozen = (p.frozenTimer || 0) > 0;
      const oppFrozen = (opp?.frozenTimer || 0) > 0;
      const activeBuff = (s.hookWarsBuffTimer || 0) > 0 ? s.hookWarsBuff : null;
      const activeRuneKind = s.hookWarsRune?.kind || "";
      const arenaId = s.level?.hookMapCfg?.id || "river";
      const inFlight = Boolean(s.hookWarsInFlight);
      const gold = Math.floor(s.hookWarsGold || 0);
      const upgSig = `${s.hookWarsUpgrades?.spd || 0}${s.hookWarsUpgrades?.rng || 0}${s.hookWarsUpgrades?.dmg || 0}${s.hookWarsUpgrades?.dash || 0}`;
      const evKind = s.hookWarsEvent?.kind || "";
      const runeCount = Array.isArray(s.hookWarsRunes) ? s.hookWarsRunes.length : activeRuneKind ? 1 : 0;
      const stateSig = `${myHp}|${oppHp}|${sc0}|${sc1}|${s.hookWarsStreak || 0}|${activeBuff || ""}|${activeRuneKind}|${runeCount}|${evKind}|${myFrozen}|${oppFrozen}|${arenaId}|${inFlight}|${gold}|${upgSig}|${Boolean(s.hookWarsSuddenDeath)}`;
      const nowTs = performance.now();
      if (hwHudPrev._sig === stateSig && nowTs - hwHudLastTs < 80) {
        return;
      }
      hwHudPrev._sig = stateSig;
      hwHudLastTs = nowTs;

      const mySide = {
        isLocal: true,
        name: p.name || "Player 1",
        tag: "YOU",
        hp: myHp,
        maxHp: 1000,
        frozen: myFrozen,
        streak: s.hookWarsStreak || 0,
        buff: activeBuff,
        buffTimer: s.hookWarsBuffTimer || 0,
      };
      const oppSide = {
        isLocal: false,
        name: opp?.name || (s.isHookWarsBot ? "Hook Bot" : "Rival"),
        tag: s.isHookWarsBot ? "BOT" : "RIVAL",
        hp: oppHp,
        maxHp: 1000,
        frozen: oppFrozen,
        streak: 0,
        buff: null,
        buffTimer: 0,
      };
      const slot0Data = s.pvpMySlot === 1 ? oppSide : mySide;
      const slot1Data = s.pvpMySlot === 1 ? mySide : oppSide;

      const applyHwSide = (prefix, sideRefs, d) => {
        if (!sideRefs) return;
        hwToggleClass(sideRefs.side, "has-aegis", `${prefix}Aegis`, Boolean(d.isLocal && d.buff === "aegis"));
        hwSetText(sideRefs.name, `${prefix}Name`, d.name);
        hwSetText(sideRefs.tag, `${prefix}Tag`, d.tag);
        const hideStreak = !d.isLocal || d.streak < 2;
        hwSetHidden(sideRefs.streak, `${prefix}StreakH`, hideStreak);
        if (!hideStreak) hwSetText(sideRefs.streak, `${prefix}Streak`, `🔥 ${d.streak}x`);

        const pctStr = `${Math.max(0, Math.min(100, (d.hp / d.maxHp) * 100))}%`;
        const isOneHit = d.hp > 0 && d.hp <= 500;
        hwSetWidth(sideRefs.fill, `${prefix}FillW`, pctStr);
        hwToggleClass(sideRefs.fill, "one-hit", `${prefix}OneHit`, isOneHit);
        hwToggleClass(sideRefs.fill, "frozen", `${prefix}Frozen`, d.frozen);
        hwSetText(sideRefs.text, `${prefix}HpTxt`, `${d.hp} / ${d.maxHp}`);
        hwSetText(sideRefs.hitState, `${prefix}HitTxt`, isOneHit ? "1-HIT!" : "2 HITS");
        hwToggleClass(sideRefs.hitState, "is-onehit", `${prefix}HitCls`, isOneHit);

        if (d.isLocal) {
          hwSetHidden(sideRefs.hookPill, `${prefix}HookH`, false);
          const hCd = s.hookWarsCd || 0;
          hwSetClass(sideRefs.hookPill, `${prefix}HookC`, `hw-pill ${inFlight || hCd > 0 ? "on-cd" : "ready"}`);
          hwSetText(sideRefs.hookPill, `${prefix}HookT`, inFlight ? "HOOK FLYING" : hCd > 0 ? `HOOK ${hCd.toFixed(1)}s` : "HOOK READY");

          hwSetHidden(sideRefs.dashPill, `${prefix}DashH`, false);
          const dCd = p.dashCd || 0;
          hwSetClass(sideRefs.dashPill, `${prefix}DashC`, `hw-pill ${inFlight || dCd > 0 ? "on-cd" : "ready"}`);
          hwSetText(sideRefs.dashPill, `${prefix}DashT`, inFlight ? "DASH LOCKED" : dCd > 0 ? `DASH ${dCd.toFixed(1)}s` : "DASH READY");

          const st = s.hookWarsStats || {};
          const thrown = st.thrown || 0;
          const landed = st.landed || 0;
          const acc = thrown > 0 ? Math.round((landed / thrown) * 100) : 0;
          hwSetHidden(sideRefs.accPill, `${prefix}AccH`, false);
          hwSetText(sideRefs.accPill, `${prefix}AccT`, `${acc}% ACC`);

          const meta = d.buff ? HOOK_RUNE_UI_META[d.buff] : null;
          if (meta) {
            hwSetHidden(sideRefs.buffPill, `${prefix}BuffH`, false);
            if (hwHudPrev[`${prefix}BuffKind`] !== d.buff) {
              hwHudPrev[`${prefix}BuffKind`] = d.buff;
              sideRefs.buffPill?.style.setProperty("--hw-buff-color", meta.color);
              if (sideRefs.buffImg) sideRefs.buffImg.src = meta.src;
            }
            hwSetText(sideRefs.buffTxt, `${prefix}BuffT`, `${meta.short} ${Math.ceil(d.buffTimer)}s`);
          } else {
            hwSetHidden(sideRefs.buffPill, `${prefix}BuffH`, true);
            hwHudPrev[`${prefix}BuffKind`] = "";
          }
        } else {
          hwSetHidden(sideRefs.hookPill, `${prefix}HookH`, false);
          const oppHooking = (s.hookWarsHooks || []).some((hk) => hk.owner === "opp");
          hwSetClass(sideRefs.hookPill, `${prefix}HookC`, `hw-pill ${d.frozen ? "frozen" : oppHooking ? "on-cd" : "ready"}`);
          hwSetText(sideRefs.hookPill, `${prefix}HookT`, d.frozen ? "FROZEN" : oppHooking ? "HOOKING" : "READY");
          hwSetHidden(sideRefs.dashPill, `${prefix}DashH`, true);
          hwSetHidden(sideRefs.accPill, `${prefix}AccH`, true);
          hwSetHidden(sideRefs.buffPill, `${prefix}BuffH`, true);
        }
      };

      applyHwSide("p1", refs.p1, slot0Data);
      applyHwSide("p2", refs.p2, slot1Data);

      hwSetText(refs.arena, "arena", (s.level?.hookMapCfg?.name || "Emerald River Gorge").toUpperCase());

      const updateScoreEl = (el, key, val) => {
        if (!el || hwHudPrev[key] === val) return;
        const prev = hwHudPrev[key];
        hwHudPrev[key] = val;
        el.textContent = String(val);
        if (typeof prev === "number" && val > prev) {
          el.classList.remove("score-pop");
          void el.offsetWidth;
          el.classList.add("score-pop");
        }
      };
      updateScoreEl(refs.sc0, "sc0", sc0);
      updateScoreEl(refs.sc1, "sc1", sc1);

      if (s.hookWarsSuddenDeath) {
        hwSetText(refs.timer, "timer", "SD · 1-SHOT");
        hwToggleClass(refs.timer, "low", "timerLow", true);
      } else if ((s.hookWarsGoalKills || 0) > 0) {
        hwSetText(refs.timer, "timer", `FIRST TO ${s.hookWarsGoalKills}`);
        hwToggleClass(refs.timer, "low", "timerLow", false);
      } else {
        const remSec = Math.max(0, Math.ceil(s.pvpRoundTimer ?? 120));
        const mm = String(Math.floor(remSec / 60)).padStart(2, "0");
        const ss = String(remSec % 60).padStart(2, "0");
        hwSetText(refs.timer, "timer", `${mm}:${ss}`);
        hwToggleClass(refs.timer, "low", "timerLow", remSec <= 15);
      }

      hwSetHidden(refs.upgStrip, "upgStripH", false);
      hwSetText(refs.goldVal, "goldVal", String(gold));
      const upgLabels = { spd: "SPD", rng: "RNG", dmg: "DMG", dash: "DASH" };
      for (const u of refs.upgBtns || []) {
        if (!u.btn) continue;
        const lv = s.hookWarsUpgrades?.[u.kind] || 0;
        const maxed = lv >= HOOK_WARS_UPGRADE_COSTS.length;
        const cost = maxed ? 0 : HOOK_WARS_UPGRADE_COSTS[lv];
        const canAfford = !maxed && gold >= cost;
        hwSetText(u.nameEl, `upgN_${u.kind}`, `${upgLabels[u.kind]} ${lv}`);
        hwSetText(u.costEl, `upgC_${u.kind}`, maxed ? "MAX" : `${cost}g`);
        hwToggleClass(u.btn, "can-afford", `upgA_${u.kind}`, canAfford);
        hwToggleClass(u.btn, "maxed", `upgM_${u.kind}`, maxed);
        u.btn.disabled = !canAfford;
      }

      const activeRune = s.hookWarsRune;
      const runeMeta = activeRune ? HOOK_RUNE_UI_META[activeRune.kind] : null;
      if (s.hookWarsEvent?.kind === "frenzy") {
        hwToggleClass(refs.riverRune, "is-live", "riverLive", true);
        if (hwHudPrev.riverKind !== "frenzy") {
          hwHudPrev.riverKind = "frenzy";
          refs.riverRune?.style.setProperty("--hw-rune-color", "#fb923c");
        }
        hwSetHidden(refs.riverImg, "riverImgH", true);
        hwSetText(refs.riverText, "riverT", `🔥 FRENZY ${Math.max(1, Math.ceil(s.hookWarsEvent.timer || 0))}s`);
      } else if (activeRune && runeMeta) {
        hwToggleClass(refs.riverRune, "is-live", "riverLive", true);
        if (hwHudPrev.riverKind !== activeRune.kind) {
          hwHudPrev.riverKind = activeRune.kind;
          refs.riverRune?.style.setProperty("--hw-rune-color", activeRune.color || runeMeta.color);
          if (refs.riverImg) refs.riverImg.src = runeMeta.src;
        }
        hwSetHidden(refs.riverImg, "riverImgH", false);
        hwSetText(refs.riverText, "riverT", runeCount > 1 ? `IN RIVER: ${runeCount} RUNES` : `IN RIVER: ${runeMeta.short}`);
      } else {
        hwToggleClass(refs.riverRune, "is-live", "riverLive", false);
        hwHudPrev.riverKind = "";
        hwSetHidden(refs.riverImg, "riverImgH", true);
        hwSetText(refs.riverText, "riverT", `NEXT RUNE ${Math.max(1, Math.ceil(s.hookWarsRuneTimer || 0))}s`);
      }

      if (hwHudPrev.bgm !== "boss") {
        hwHudPrev.bgm = "boss";
        bgm.play("boss");
      }
      return;
    }

    if (coopHud) coopHud.hidden = true;
    if (hwHud) hwHud.hidden = true;
    const hwUpgHide = document.getElementById("hw-upgrade-strip");
    if (hwUpgHide) hwUpgHide.hidden = true;
    const hwEmoteHide = document.getElementById("hw-emote-pop");
    if (hwEmoteHide) hwEmoteHide.hidden = true;
    resetHwHudState();
    if (sfHud) {
      sfHud.hidden = false;
      const myCls = HERO_CLASSES[p.heroClass === "paladin" ? "gilded" : p.heroClass] || HERO_CLASSES.gilded;
      const oppCls = HERO_CLASSES[opp?.heroClass === "paladin" ? "gilded" : opp?.heroClass] || HERO_CLASSES.gilded;

      const mySideData = {
        isLocal: true,
        name: p.name || myCls.name,
        clsName: myCls.name,
        hp: Math.max(0, Math.ceil(p.hp)),
        maxHp: Math.max(1, stats.maxHp),
        isDowned: Boolean(p.isDowned),
        wins: mySc,
        spellObjs: getActiveSpells(p),
      };
      const oppIds = Array.isArray(s.pvpOppInfo?.loadout) && s.pvpOppInfo.loadout.length >= 4
        ? s.pvpOppInfo.loadout
        : (CLASS_DEFAULT_LOADOUTS[oppCls.id] || DEFAULT_LOADOUT);
      const oppSideData = {
        isLocal: false,
        name: opp?.name || oppCls.name,
        clsName: oppCls.name,
        hp: Math.max(0, Math.ceil(opp?.hp ?? 0)),
        maxHp: Math.max(1, opp?.maxHp || 1000),
        isDowned: Boolean(opp?.isDowned),
        wins: oppSc,
        spellObjs: oppIds.map((id) => SPELLS.find((sp) => sp.id === id)).filter(Boolean),
      };

      // Match HUD sides to arena spawn positions: Slot 0 = Left (p1), Slot 1 = Right (p2)
      const leftData = s.pvpMySlot === 1 ? oppSideData : mySideData;
      const rightData = s.pvpMySlot === 1 ? mySideData : oppSideData;

      const applyHudSide = (prefix, sideData) => {
        const nameEl = document.getElementById(`pvp-hud-${prefix}-name`);
        const clsEl = document.getElementById(`pvp-hud-${prefix}-class`);
        const fillEl = document.getElementById(`pvp-hud-${prefix}-hp-fill`);
        const textEl = document.getElementById(`pvp-hud-${prefix}-hp-text`);
        const winsEl = document.getElementById(`pvp-hud-${prefix}-wins`);
        const skillsEl = document.getElementById(`pvp-hud-${prefix}-skills`);

        if (nameEl) nameEl.textContent = sideData.name;
        if (clsEl) clsEl.textContent = sideData.clsName;
        const pct = Math.max(0, Math.min(100, (sideData.hp / sideData.maxHp) * 100));
        if (fillEl) {
          fillEl.style.width = `${pct}%`;
          fillEl.classList.toggle("danger", pct <= 25);
        }
        if (textEl) textEl.textContent = sideData.isDowned ? "DOWNED" : `${sideData.hp}`;
        if (winsEl) {
          winsEl.hidden = Boolean(s.isCoopRaid);
          const pips = winsEl.querySelectorAll(".pvp-win-pip");
          pips.forEach((pip, idx) => pip.classList.toggle("won", idx < sideData.wins));
          const cnt = winsEl.querySelector(".pvp-win-count");
          if (cnt) cnt.textContent = `${sideData.wins}W`;
        }
        const sigKey = `${prefix}Sig`;
        if (s.isHookWars) {
          const hookSig = `${sideData.isLocal ? "L" : "R"}:hook_wars`;
          if (skillsEl && sfHud.dataset[sigKey] !== hookSig) {
            sfHud.dataset[sigKey] = hookSig;
            skillsEl.innerHTML = `
              <div class="pvp-sf-skill" data-hook-skill="hook" title="Meat Hook"><img src="assets/reaver-hook-sprites/reaver_hook.png" alt="Meat Hook" />${sideData.isLocal ? `<span class="pvp-sf-skill-cd" hidden></span>` : ""}</div>
              <div class="pvp-sf-skill" data-hook-skill="dash" title="Dash"><img src="assets/reaver-hook-sprites/reaver_dash.png" alt="Dash" />${sideData.isLocal ? `<span class="pvp-sf-skill-cd" hidden></span>` : ""}</div>
            `;
          }
          if (skillsEl && sideData.isLocal) {
            const hEl = skillsEl.querySelector('[data-hook-skill="hook"]');
            const dEl = skillsEl.querySelector('[data-hook-skill="dash"]');
            const hCd = s.hookWarsInFlight ? 1 : (s.hookWarsCd || 0);
            if (hEl) {
              hEl.classList.toggle("on-cd", hCd > 0);
              const b = hEl.querySelector(".pvp-sf-skill-cd");
              if (b) {
                b.hidden = hCd <= 0;
                if (hCd > 0) b.textContent = s.hookWarsInFlight ? "..." : (s.hookWarsCd || 0).toFixed(1);
              }
            }
            if (dEl) {
              const dCd = s.hookWarsInFlight ? 1 : (p.dashCd || 0);
              dEl.classList.toggle("on-cd", dCd > 0);
              const b = dEl.querySelector(".pvp-sf-skill-cd");
              if (b) {
                b.hidden = dCd <= 0;
                if (dCd > 0) b.textContent = s.hookWarsInFlight ? "..." : (p.dashCd || 0).toFixed(1);
              }
            }
          }
          return;
        }
        const sig = `${sideData.isLocal ? "L" : "R"}:${sideData.spellObjs.map((sp) => sp.id).join(",")}`;
        if (skillsEl && sfHud.dataset[sigKey] !== sig) {
          sfHud.dataset[sigKey] = sig;
          skillsEl.innerHTML = sideData.spellObjs
            .map(
              (sp) =>
                `<div class="pvp-sf-skill${sp.isUltimate ? " ult" : ""}" data-spell-id="${sp.id}" title="${sp.name}"><img src="${sp.icon}" alt="${sp.name}" />${sideData.isLocal ? `<span class="pvp-sf-skill-cd" hidden></span>` : ""}</div>`
            )
            .join("");
        }
        if (skillsEl && sideData.isLocal) {
          for (const el of skillsEl.querySelectorAll(".pvp-sf-skill")) {
            const cd = s.spellCooldowns?.[el.dataset.spellId] || 0;
            const cdBadge = el.querySelector(".pvp-sf-skill-cd");
            el.classList.toggle("on-cd", cd > 0);
            if (cdBadge) {
              cdBadge.hidden = cd <= 0;
              if (cd > 0) cdBadge.textContent = String(Math.ceil(cd));
            }
          }
        }
      };

      applyHudSide("p1", leftData);
      applyHudSide("p2", rightData);

      const roundEl = document.getElementById("pvp-hud-round");
      const timerEl = document.getElementById("pvp-hud-timer");
      if (s.isHookWars) {
        const sc0 = s.hookWarsScore?.[0] || 0;
        const sc1 = s.hookWarsScore?.[1] || 0;
        const remSec = Math.max(0, Math.ceil(s.pvpRoundTimer ?? 120));
        const mm = String(Math.floor(remSec / 60)).padStart(2, "0");
        const ss = String(remSec % 60).padStart(2, "0");
        if (roundEl) roundEl.textContent = `HOOKS ${sc0} - ${sc1}`;
        if (timerEl) {
          timerEl.textContent = `${mm}:${ss}`;
          timerEl.classList.toggle("low", remSec <= 15);
        }
      } else if (s.isCoopRaid) {
        const bIdx = (s.coopBossIndex || 0) + 1;
        const bTot = s.coopBossQueue?.length || 1;
        const sec = Math.max(0, Math.floor(s.coopElapsed || 0));
        const mm = String(Math.floor(sec / 60)).padStart(2, "0");
        const ss = String(sec % 60).padStart(2, "0");
        if (roundEl) roundEl.textContent = bTot > 1 ? `BOSS ${bIdx}/${bTot}` : "CO-OP RAID";
        if (timerEl) {
          timerEl.textContent = `${mm}:${ss}`;
          timerEl.classList.remove("low");
        }
      } else {
        const remSec = Math.max(0, Math.ceil(s.pvpRoundTimer ?? 99));
        if (roundEl) roundEl.textContent = s.isPvpSandbox ? "SANDBOX" : `RND ${s.pvpRound || 1}`;
        if (timerEl) {
          timerEl.textContent = s.isPvpSandbox ? "∞" : String(remSec).padStart(2, "0");
          timerEl.classList.toggle("low", !s.isPvpSandbox && remSec <= 15);
        }
      }
      const sbBar = document.getElementById("pvp-sandbox-bar");
      if (sbBar) {
        sbBar.hidden = !s.isPvpSandbox;
        if (s.isPvpSandbox) {
          sbBar.querySelectorAll("[data-sb-hero]").forEach((btn) => {
            btn.classList.toggle("active", btn.dataset.sbHero === p.heroClass);
          });
          const noCdBtn = document.getElementById("btn-sb-nocd");
          if (noCdBtn) {
            noCdBtn.classList.toggle("active", Boolean(s.pvpSandboxNoCd));
            noCdBtn.textContent = s.pvpSandboxNoCd ? "⚡ No CD: ON" : "⚡ No CD: OFF";
          }
          const botBtn = document.getElementById("btn-sb-bot");
          if (botBtn) {
            botBtn.classList.toggle("active", Boolean(s.pvpSandboxBotActive));
            botBtn.textContent = s.pvpSandboxBotActive ? "🤖 AI: Active" : "🎯 Dummy: Idle";
          }
          const dpsEl = document.getElementById("sb-dps-readout");
          if (dpsEl && s.pvpSandboxDps) {
            const d = s.pvpSandboxDps;
            const elapsedSec = d.startAt > 0 && d.lastAt >= d.startAt ? Math.max(1, (d.lastAt - d.startAt) / 1000) : 0;
            const dpsVal = elapsedSec > 0 ? Math.round(d.total / elapsedSec) : 0;
            dpsEl.textContent = `DPS ${dpsVal} · Last ${d.lastHit || 0} · Total ${d.total || 0}`;
          }
        }
      }
    }
    bgm.play("boss");
    return;
  }

  document.body.classList.remove("pvp-active");
  if (sfHud) sfHud.hidden = true;
  if (coopHud) coopHud.hidden = true;
  if (hwHud) hwHud.hidden = true;
  resetHwHudState();
  clearHookWarsCallout();
  const sbBarRestore = document.getElementById("pvp-sandbox-bar");
  if (sbBarRestore) sbBarRestore.hidden = true;
  const badgeRestore = document.getElementById("room-enemy-badge");
  if (badgeRestore) badgeRestore.hidden = false;
  const mMenuBtn = document.getElementById("mhud-btn-menu");
  if (mMenuBtn && mMenuBtn.textContent !== "Menu") mMenuBtn.textContent = "Menu";
  const dMenuBtn = document.getElementById("btn-menu");
  if (dMenuBtn && dMenuBtn.textContent !== "Menu") dMenuBtn.textContent = "Menu";

  const nonBossLeft = s.level.enemies.filter((e) => !e.isBoss && !e.isClone).length;
  const boss = s.level.enemies.find((e) => e.isBoss);

  const badge = document.getElementById("room-enemy-badge");
  if (badge) {
    const fl = `Fl. ${s.floor || 1}`;
    if (s.level.isBossFloor) {
      if (boss && s.bossFightStarted) {
        badge.textContent = `${fl} · BOSS FIGHT!`;
        badge.className = "room-enemy-badge has-enemies";
      } else if (nonBossLeft > 0) {
        badge.textContent = `${fl} · Boss Floor · Enemies: ${nonBossLeft}`;
        badge.className = "room-enemy-badge has-enemies";
      } else if (!s.hasBossKey) {
        badge.textContent = `${fl} · Pick Up Boss Key!`;
        badge.className = "room-enemy-badge has-enemies";
      } else {
        badge.textContent = `${fl} · Enter Boss Room!`;
        badge.className = "room-enemy-badge clear";
      }
    } else if (nonBossLeft > 0) {
      badge.textContent = `${fl} · Enemies Left: ${nonBossLeft}`;
      badge.className = "room-enemy-badge has-enemies";
    } else {
      badge.textContent = `${fl} · Floor Clear!`;
      badge.className = "room-enemy-badge clear";
    }
  }

  const bossBar = document.getElementById("boss-hud-bar");
  if (bossBar) {
    if (boss && s.bossFightStarted) {
      bossBar.hidden = false;
      document.getElementById("boss-hud-name").textContent = boss.name;
      const phasePill = document.getElementById("boss-hud-phase-pill");
      if (phasePill) {
        phasePill.textContent = boss.enraged ? "PHASE 2" : "PHASE 1";
        phasePill.classList.toggle("phase2", Boolean(boss.enraged));
      }
      const multEl = document.getElementById("boss-hud-mult");
      if (multEl) multEl.textContent = boss.enraged ? "x1" : "x2";
      const curHp = Math.max(0, Math.ceil(boss.hp));
      document.getElementById("boss-hud-hp-text").textContent = `${curHp} / ${boss.maxHp}`;
      const totalHpEl = document.getElementById("boss-hud-total-hp");
      if (totalHpEl) {
        if (!boss.enraged && boss.phase2MaxHp) {
          const totalRem = curHp + boss.phase2MaxHp;
          const totalMax = boss.maxHp + boss.phase2MaxHp;
          totalHpEl.textContent = `${totalRem} / ${totalMax}`;
        } else {
          totalHpEl.textContent = `${curHp} / ${boss.maxHp}`;
        }
      }
      const fillEl = document.getElementById("boss-hud-fill");
      fillEl.style.width = `${Math.max(0, (boss.hp / boss.maxHp) * 100)}%`;
      fillEl.style.background = boss.enraged
        ? "linear-gradient(90deg, #ef4444, #f97316)"
        : "linear-gradient(90deg, #eab308, #facc15)";
    } else {
      bossBar.hidden = true;
    }
  }

  const menuOpen = !document.getElementById("main-menu").hidden || document.getElementById("title-dialog").open;
  if (menuOpen) bgm.play("town");
  else if (boss && s.bossFightStarted) bgm.play("boss");
  else if (nonBossLeft > 0) bgm.play("battle");
  else bgm.play("explore");
}

export const VOLUME_CYCLE = ["off", "low", "med", "high"];
export const VOLUME_LABELS = { off: "Off", low: "Low", med: "Med", high: "High" };

export function updatePerfHUD() {
  const hud = document.getElementById("perf-hud");
  if (!hud) return;
  const show = runtime.meta?.settings?.showPerf !== false;
  hud.hidden = !show;
  if (!show) return;

  const fpsEl = document.getElementById("perf-fps");
  const pingEl = document.getElementById("perf-ping");
  if (fpsEl) {
    const fps = runtime.perfFps ?? 60;
    fpsEl.textContent = `${fps} FPS`;
    fpsEl.className = fps >= 50 ? "perf-good" : fps >= 30 ? "perf-warn" : "perf-bad";
  }
  if (pingEl) {
    if (typeof runtime.netPingMs === "number") {
      const ms = Math.round(runtime.netPingMs);
      pingEl.textContent = `${ms} ms`;
      pingEl.className = ms <= 60 ? "perf-good" : ms <= 140 ? "perf-warn" : "perf-bad";
    } else if (window.location.protocol === "capacitor:" || window.location.protocol === "file:") {
      pingEl.textContent = navigator.onLine ? "Local" : "Offline";
      pingEl.className = navigator.onLine ? "perf-good" : "perf-warn";
    } else if (!navigator.onLine) {
      pingEl.textContent = "Offline";
      pingEl.className = "perf-warn";
    } else if (typeof runtime.httpPingMs === "number") {
      const ms = Math.round(runtime.httpPingMs);
      pingEl.textContent = `${ms} ms`;
      pingEl.className = ms <= 60 ? "perf-good" : ms <= 140 ? "perf-warn" : "perf-bad";
    } else {
      pingEl.textContent = "-- ms";
      pingEl.className = "";
    }
  }
}

const BTN_SIZE_LABELS = { small: "Small", medium: "Medium", big: "Big" };
const FLOAT_TEXT_LABELS = { all: "All", damage: "Damage Only", off: "Off" };
const HUD_LAYOUT_LABELS = { auto: "Auto", browser: "Browser HUD", mobile: "Mobile HUD" };

export function syncSettingsUI() {
  const m = runtime.meta;
  if (!m.settings) m.settings = { sfxLevel: "high", musicLevel: "low", screenShake: "full", showPerf: true, mobileButtonSize: "small", floatingText: "all", hudLayout: "auto", compactNumbers: true, autoPickupConsumables: true, autoPickupEquipment: false };
  if (!m.settings.sfxLevel) m.settings.sfxLevel = m.settings.sfx === false ? "off" : "high";
  if (!m.settings.musicLevel) m.settings.musicLevel = "low";
  if (m.settings.screenShake === true) m.settings.screenShake = "full";
  else if (m.settings.screenShake === false) m.settings.screenShake = "off";
  else if (!["full", "low", "off"].includes(m.settings.screenShake)) m.settings.screenShake = "full";
  if (typeof m.settings.compactNumbers !== "boolean") m.settings.compactNumbers = true;
  if (typeof m.settings.autoPickupConsumables !== "boolean") m.settings.autoPickupConsumables = true;
  if (typeof m.settings.autoPickupEquipment !== "boolean") m.settings.autoPickupEquipment = false;
  if (!BTN_SIZE_LABELS[m.settings.mobileButtonSize]) m.settings.mobileButtonSize = "small";
  if (!FLOAT_TEXT_LABELS[m.settings.floatingText]) m.settings.floatingText = "all";
  if (!HUD_LAYOUT_LABELS[m.settings.hudLayout]) m.settings.hudLayout = "auto";

  sfx.setLevel(m.settings.sfxLevel);
  bgm.setLevel(m.settings.musicLevel);
  document.body.dataset.btnSize = m.settings.mobileButtonSize;
  const hudMode = m.settings.hudLayout;
  const useBrowserHud = hudMode === "browser" || (hudMode === "auto" && !isTouchOnlyDevice());
  document.body.classList.toggle("browser-hud", useBrowserHud);

  const muteBtn = document.getElementById("btn-mute");
  if (muteBtn) {
    muteBtn.setAttribute("aria-pressed", String(sfx.muted));
    muteBtn.textContent = sfx.muted ? "SFX: Off" : "SFX: On";
  }
  const musicSettingBtn = document.getElementById("setting-music-btn");
  if (musicSettingBtn) musicSettingBtn.textContent = VOLUME_LABELS[m.settings.musicLevel] || "Low";
  const sfxSettingBtn = document.getElementById("setting-sfx-btn");
  if (sfxSettingBtn) sfxSettingBtn.textContent = VOLUME_LABELS[m.settings.sfxLevel] || "High";
  const shakeLabels = { full: "Full", low: "Low", off: "Off" };
  const shakeSettingBtn = document.getElementById("setting-shake-btn");
  if (shakeSettingBtn) shakeSettingBtn.textContent = shakeLabels[m.settings.screenShake] || "Full";
  const compactDmgBtn = document.getElementById("setting-compact-dmg-btn");
  if (compactDmgBtn) compactDmgBtn.textContent = m.settings.compactNumbers !== false ? "On" : "Off";
  const autoPickupBtn = document.getElementById("setting-autopickup-btn");
  if (autoPickupBtn) autoPickupBtn.textContent = m.settings.autoPickupConsumables !== false ? "On" : "Off";
  const autoPickupEquipBtn = document.getElementById("setting-autopickup-equip-btn");
  if (autoPickupEquipBtn) autoPickupEquipBtn.textContent = m.settings.autoPickupEquipment === true ? "On" : "Off";
  const tutorialBtn = document.getElementById("setting-tutorial-btn");
  if (tutorialBtn) tutorialBtn.textContent = m.tutorialCompleted ? "Off (Replay)" : "On";
  const perfSettingBtn = document.getElementById("setting-perf-btn");
  if (perfSettingBtn) perfSettingBtn.textContent = m.settings.showPerf !== false ? "On" : "Off";
  const btnSizeBtn = document.getElementById("setting-btn-size-btn");
  if (btnSizeBtn) btnSizeBtn.textContent = BTN_SIZE_LABELS[m.settings.mobileButtonSize] || "Small";
  const hudLayoutBtn = document.getElementById("setting-hud-layout-btn");
  if (hudLayoutBtn) hudLayoutBtn.textContent = HUD_LAYOUT_LABELS[m.settings.hudLayout] || "Auto";
  const floatBtn = document.getElementById("setting-float-btn");
  if (floatBtn) floatBtn.textContent = FLOAT_TEXT_LABELS[m.settings.floatingText] || "All";
  const gfxLabels = { high: "High", medium: "Medium", low: "Low" };
  const gfxBtn = document.getElementById("setting-graphics-btn");
  if (gfxBtn) gfxBtn.textContent = gfxLabels[m.settings.graphicsQuality || "high"] || "High";
  if (!m.settings.resScale) m.settings.resScale = isTouchOnlyDevice() ? "balanced" : "native";
  const resLabels = { performance: "Performance", balanced: "Balanced", native: "Native" };
  const resBtn = document.getElementById("setting-res-scale-btn");
  if (resBtn) resBtn.textContent = resLabels[m.settings.resScale] || "Balanced";
  if (!Number.isFinite(Number(m.settings.touchOpacity))) m.settings.touchOpacity = 92;
  const touchOp = Math.max(45, Math.min(100, Math.round(Number(m.settings.touchOpacity))));
  document.documentElement.style.setProperty("--touch-ctrl-opacity", String(touchOp / 100));
  const opSlider = document.getElementById("setting-touch-opacity");
  if (opSlider && Number(opSlider.value) !== touchOp) opSlider.value = String(touchOp);
  const opValEl = document.getElementById("setting-touch-opacity-val");
  if (opValEl) opValEl.textContent = `${touchOp}%`;
  if (!m.settings.touchSpacing) m.settings.touchSpacing = "default";
  document.body.dataset.touchSpacing = m.settings.touchSpacing;
  const spacingLabels = { default: "Default", compact: "Compact", wide: "Wide" };
  const spacingBtn = document.getElementById("setting-touch-spacing-btn");
  if (spacingBtn) spacingBtn.textContent = spacingLabels[m.settings.touchSpacing] || "Default";
  updatePerfHUD();
}

export function showMainMenu() {
  document.body.classList.remove("pvp-active");
  bgm.play("town");
  const menu = document.getElementById("main-menu");
  const resumeBtn = document.getElementById("menu-btn-resume");
  const playBtn = document.getElementById("menu-btn-play");
  const saved = loadSavedRun();
  const hasRealProgress = saved && (saved.floor > 1 || saved.kills > 0 || (saved.elapsed || 0) > 1);
  if (hasRealProgress) {
    resumeBtn.hidden = false;
    resumeBtn.disabled = false;
    resumeBtn.textContent = `Resume Quest · Fl. ${saved.floor}`;
    if (playBtn) {
      playBtn.classList.remove("btn-primary");
      playBtn.classList.add("btn-secondary", "new-quest-secondary");
    }
  } else {
    resumeBtn.hidden = true;
    resumeBtn.disabled = true;
    if (playBtn) {
      playBtn.classList.add("btn-primary");
      playBtn.classList.remove("btn-secondary", "new-quest-secondary");
    }
  }
  const checkUpdBtn = document.getElementById("menu-btn-check-update");
  if (checkUpdBtn) {
    const isNativeApk = Boolean(window.Capacitor || window.AndroidApp);
    const isOnline = navigator.onLine && (!window.AndroidApp?.isOnline || window.AndroidApp.isOnline());
    checkUpdBtn.hidden = !(isNativeApk && isOnline);
    if (!checkUpdBtn.hidden && typeof window.__checkUpdateHighlight === "function") {
      window.__checkUpdateHighlight();
    }
  }
  menu.hidden = false;
  renderTutorialCard();
}

export function hideMainMenu() {
  document.getElementById("main-menu").hidden = true;
  document.body.classList.toggle("pvp-active", Boolean(runtime.state?.isPvp));
  runtime.lastFrameTime = performance.now();
  renderTutorialCard();
}

// Wire hooks
combatHooks.updateUI = updateUI;
uiHooks.updateUI = updateUI;
combatHooks.buildSpellButtons = buildSpellButtons;
worldHooks.updateUI = updateUI;
worldHooks.buildSpellButtons = buildSpellButtons;
worldHooks.updateRoomAndBossHUD = updateRoomAndBossHUD;
renderHooks.updateCooldownUI = updateCooldownUI;
renderHooks.updateUI = updateUI;
renderHooks.updatePerfHUD = updatePerfHUD;
pvpHooks.buildSpellButtons = buildSpellButtons;
pvpHooks.updateUI = updateUI;
pvpHooks.updateRoomAndBossHUD = updateRoomAndBossHUD;
pvpHooks.hideMainMenu = hideMainMenu;
pvpHooks.showMainMenu = showMainMenu;
pvpHooks.triggerHookWarsCallout = triggerHookWarsCallout;
pvpHooks.clearHookWarsCallout = clearHookWarsCallout;
pvpHooks.pushHookWarsKillFeed = pushHookWarsKillFeed;
