import { sfx } from "./audio.js";
import { isTouchOnlyDevice, runtime, saveMeta } from "./state.js";

export const tutorialHooks = {
  setupTutorialStage: null,
  exitTutorialToRealRun: null,
  replayTutorialStage: null,
};

export const TUTORIAL_STEPS = [
  {
    id: "combat",
    title: "Move & Combat",
    desc: "Move with WASD / Joystick and use Basic Attack [J] (or Click) to defeat the Training Slime!",
    mobileDesc: "Use the Left Joystick to move and tap Attack to defeat the Training Slime!",
  },
  {
    id: "skills",
    title: "Skill Leveling",
    desc: "Skills reset & +1 Skill Point granted! Open Skills (or press Alt+1) to upgrade an ability.",
    mobileDesc: "Skills reset & +1 Skill Point granted! Tap Skills to upgrade an ability.",
  },
  {
    id: "loot",
    title: "Pick Up Loot",
    desc: "Walk near the dropped weapon and tap Interact [F / E] to pick it up.",
    mobileDesc: "Walk near the dropped weapon and tap the Interact button to pick it up.",
  },
  {
    id: "equip",
    title: "Equip Weapon",
    desc: "Open Bag & drag your weapon onto its glowing Silhouette (or tap Auto Equip)!",
    mobileDesc: "Tap Bag, then drag your weapon to its glowing Silhouette (or tap Auto Equip)!",
  },
  {
    id: "shortcut",
    title: "Shortcuts & Delete",
    desc: "Drag a potion onto Quick Shortcuts [Z–B], or tap Trash / Select to delete items.",
    mobileDesc: "Drag a potion onto Quick Shortcuts, or tap Trash / Select to delete items.",
  },
  {
    id: "forge",
    title: "Anvil Forge Upgrades",
    desc: "Approach the Anvil Forge and tap Interact [F / E] to temper and upgrade your gear.",
    mobileDesc: "Approach the Anvil Forge and tap Interact to temper and upgrade your gear.",
  },
  {
    id: "shop",
    title: "Merchant Shop (Buy & Sell)",
    desc: "Approach the Merchant and tap Interact [F / E] to buy potions or sell loot for Gold.",
    mobileDesc: "Approach the Merchant and tap Interact to buy potions or sell loot for Gold.",
  },
];

let tutorialTransitioning = false;

function runFullScreenFade(onBlack) {
  if (typeof document === "undefined") {
    onBlack?.();
    return;
  }
  const fadeEl = document.getElementById("tutorial-screen-fade");
  if (!fadeEl) {
    onBlack?.();
    return;
  }
  fadeEl.classList.add("active");
  setTimeout(() => {
    try {
      onBlack?.();
    } finally {
      setTimeout(() => {
        fadeEl.classList.remove("active");
        tutorialTransitioning = false;
      }, 80);
    }
  }, 290);
}

/** Complete the tutorial, fade out, and launch the real Floor 1 run. */
export function completeTutorial() {
  if (!runtime.meta) return;
  runtime.meta.tutorialCompleted = true;
  runtime.tutorialStep = 0;
  saveMeta();
  const btn = document.getElementById("setting-tutorial-btn");
  if (btn) btn.textContent = "Off (Replay)";

  if (typeof document === "undefined" || !runtime.state?.isTutorial) {
    renderTutorialCard();
    return;
  }
  if (tutorialTransitioning) return;
  tutorialTransitioning = true;
  const card = document.getElementById("tutorial-card");
  card?.classList.add("is-success");
  try { sfx.levelUp(); } catch {}
  setTimeout(() => {
    runFullScreenFade(() => {
      card?.classList.remove("is-success");
      if (runtime.state) runtime.state.isTutorial = false;
      renderTutorialCard();
      tutorialHooks.exitTutorialToRealRun?.();
    });
  }, 260);
}

/** Reset and start the dedicated square-arena tutorial from Step 1. */
export function replayTutorial() {
  if (!runtime.meta) return;
  runtime.meta.tutorialCompleted = false;
  runtime.tutorialStep = 0;
  saveMeta();
  const btn = document.getElementById("setting-tutorial-btn");
  if (btn) btn.textContent = "On";
  if (runtime.state && !runtime.state.isPvp && !runtime.state.runEnded) {
    runFullScreenFade(() => {
      tutorialHooks.replayTutorialStage?.();
      renderTutorialCard();
    });
  } else {
    renderTutorialCard();
  }
}

function transitionToTutorialStep(nextStep) {
  if (typeof document === "undefined" || !runtime.state?.isTutorial) {
    runtime.tutorialStep = nextStep;
    renderTutorialCard();
    return;
  }
  if (tutorialTransitioning) return;
  tutorialTransitioning = true;

  const card = document.getElementById("tutorial-card");
  card?.classList.add("is-success");
  try { sfx.levelUp(); } catch {}

  setTimeout(() => {
    runFullScreenFade(() => {
      card?.classList.remove("is-success");
      runtime.tutorialStep = nextStep;
      const step = TUTORIAL_STEPS[nextStep];
      if (step && tutorialHooks.setupTutorialStage) {
        tutorialHooks.setupTutorialStage(step.id);
      }
      renderTutorialCard();
    });
  }, 260);
}

/** Advance the tutorial when the player performs the matching action. */
export function markTutorialAction(actionId) {
  const s = runtime.state;
  if (!s || s.isPvp || !s.isTutorial || s.runEnded || runtime.meta?.tutorialCompleted) return;
  if (tutorialTransitioning) return;
  const idx = runtime.tutorialStep || 0;
  const step = TUTORIAL_STEPS[idx];
  if (!step || step.id !== actionId) return;
  if (idx + 1 >= TUTORIAL_STEPS.length) {
    completeTutorial();
  } else {
    transitionToTutorialStep(idx + 1);
  }
}

/** Sync the floating single-player tutorial card visibility and text. */
export function renderTutorialCard() {
  if (typeof document === "undefined") return;
  const card = document.getElementById("tutorial-card");
  if (!card) return;
  const s = runtime.state;
  const menu = document.getElementById("main-menu");
  const menuOpen = menu ? !menu.hidden : false;
  const shouldShow = Boolean(
    s &&
    s.isTutorial &&
    !s.isPvp &&
    !s.runEnded &&
    !menuOpen &&
    runtime.meta &&
    !runtime.meta.tutorialCompleted
  );
  card.hidden = !shouldShow;
  const bagGuideEl = document.getElementById("bag-tutorial-guide");
  const bagPanel = document.getElementById("panel-bag");
  const bagBtn = document.getElementById("btn-mobile-bag");
  const closeBagBtn = document.getElementById("btn-close-bag");
  const skillsBtn = document.getElementById("btn-skills");
  const weaponSlotEl = document.querySelector('#bag-equip-paperdoll .paperdoll-slot[data-slot="weapon"]');
  const shortcutsEl = document.getElementById("drawer-shortcuts");
  const autoEquipEl = document.getElementById("inv-auto-equip");
  const trashEl = document.getElementById("inv-trash-toggle");
  const dragHandEl = document.getElementById("tutorial-drag-hand");

  for (const el of document.querySelectorAll(".tutorial-pulse-dest")) {
    el.classList.remove("tutorial-pulse-dest");
  }

  const idx = Math.max(0, Math.min(TUTORIAL_STEPS.length - 1, runtime.tutorialStep || 0));
  const step = TUTORIAL_STEPS[idx];
  const isEquipStep = shouldShow && step.id === "equip";
  const isShortcutStep = shouldShow && step.id === "shortcut";
  const isAnyBagStep = isEquipStep || isShortcutStep;
  const isSkillsStep = shouldShow && step.id === "skills";
  const bagOpen = Boolean(bagPanel?.classList.contains("mobile-open"));

  if (bagGuideEl) bagGuideEl.hidden = !(shouldShow && isAnyBagStep);
  bagBtn?.classList.toggle("tutorial-pulse-target", isAnyBagStep && !bagOpen);
  closeBagBtn?.classList.remove("tutorial-pulse-target");
  skillsBtn?.classList.toggle("tutorial-pulse-target", isSkillsStep);
  autoEquipEl?.classList.toggle("tutorial-pulse-dest", isEquipStep && bagOpen && !autoEquipEl.hidden);
  trashEl?.classList.toggle("tutorial-pulse-dest", isShortcutStep && bagOpen);

  if (dragHandEl) {
    dragHandEl.hidden = true;
    if (bagOpen && (isEquipStep || isShortcutStep) && typeof requestAnimationFrame === "function") {
      requestAnimationFrame(() => {
        const p = runtime.state?.player;
        const invSlots = Array.from(document.querySelectorAll("#inventory-grid .inv-slot:not(.empty)"));
        let srcEl = null;
        if (p && Array.isArray(p.inventory)) {
          srcEl = invSlots.find((btn) => {
            const invIdx = Number(btn.dataset.invIndex);
            const item = p.inventory[invIdx];
            if (!item) return false;
            return isEquipStep ? item.slot === "weapon" : item.type === "consumable";
          }) || invSlots[0] || null;
        }
        const dstEl = isEquipStep
          ? weaponSlotEl
          : (shortcutsEl?.querySelector(".shortcut-slot:nth-child(3)") || shortcutsEl?.querySelector(".shortcut-slot"));
        if (srcEl && dstEl) {
          srcEl.classList.add("tutorial-pulse-dest");
          dstEl.classList.add("tutorial-pulse-dest");
          const sR = srcEl.getBoundingClientRect();
          const dR = dstEl.getBoundingClientRect();
          if (sR.width > 0 && dR.width > 0) {
            const sx = sR.left + sR.width * 0.5;
            const sy = sR.top + sR.height * 0.5;
            const dx = (dR.left + dR.width * 0.5) - sx;
            const dy = (dR.top + dR.height * 0.5) - sy;
            dragHandEl.style.left = `${Math.round(sx)}px`;
            dragHandEl.style.top = `${Math.round(sy)}px`;
            dragHandEl.style.setProperty("--drag-dx", `${Math.round(dx)}px`);
            dragHandEl.style.setProperty("--drag-dy", `${Math.round(dy)}px`);
            dragHandEl.hidden = false;
          }
        }
      });
    }
  }

  if (!shouldShow) return;

  const badgeEl = document.getElementById("tutorial-step-badge");
  const titleEl = document.getElementById("tutorial-title");
  const descEl = document.getElementById("tutorial-desc");
  const nextBtn = document.getElementById("btn-tutorial-next");

  const isTouchMode = isTouchOnlyDevice() && !document.body.classList.contains("browser-hud");
  if (badgeEl) badgeEl.textContent = `Tutorial · ${idx + 1}/${TUTORIAL_STEPS.length}`;
  if (titleEl) titleEl.textContent = step.title;
  if (descEl) descEl.textContent = isTouchMode && step.mobileDesc ? step.mobileDesc : step.desc;
  if (nextBtn) nextBtn.textContent = idx + 1 >= TUTORIAL_STEPS.length ? "Finish" : "Next";
}

/** Wire tutorial card Next and Don't Show Again buttons once at startup. */
export function bindTutorialUI() {
  if (typeof document === "undefined") return;
  const card = document.getElementById("tutorial-card");
  if (!card || card.dataset.bound) return;
  card.dataset.bound = "1";
  card.addEventListener("pointerdown", (e) => e.stopPropagation());

  document.getElementById("btn-tutorial-next")?.addEventListener("click", (e) => {
    e.stopPropagation();
    const idx = (runtime.tutorialStep || 0) + 1;
    if (idx >= TUTORIAL_STEPS.length) {
      completeTutorial();
    } else {
      transitionToTutorialStep(idx);
    }
  });

  document.getElementById("btn-tutorial-dismiss")?.addEventListener("click", (e) => {
    e.stopPropagation();
    completeTutorial();
  });
}
