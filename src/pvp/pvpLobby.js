import { sfx } from "../core/audio.js";
import { drawSheetFrame } from "../core/assets.js";
import {
  CLASS_DEFAULT_LOADOUTS,
  DEFAULT_LOADOUT,
  GAME_VERSION,
  HERO_CLASSES,
  SPELLS,
} from "../data/data.js";
import { TILE } from "../gameplay/dungeon.js";
import {
  buildPvpArenaLevel,
  DEFAULT_PVP_SERVER_URL,
  getDefaultLanUrl,
  getHookWarsCareerStats,
  getHookWarsMatchHistory,
  getPvpMode,
  getSavedLanUrl,
  getSavedPvpServerUrl,
  normalizeWsUrl,
  PVP_MAPS,
  pvpHooks,
  pvpNet,
  resetPvpSandbox,
  setPvpMode,
  setSavedLanUrl,
  startPvpSandboxMatch,
  startSoloCoopBotRaid,
  startSoloHookWarsMatch,
  startSoloPvpBotMatch,
  switchPvpSandboxClass,
  togglePvpSandboxBot,
  togglePvpSandboxNoCd,
  updatePvpSandboxLoadout,
} from "./pvp.js";
import { runtime } from "../core/state.js";
import { mountLoadoutPresetStrip } from "../ui/dialogs.js";

function escapeHtml(val) {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatTimeAgo(ts) {
  if (!ts) return "";
  const sec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (sec < 60) return "Just now";
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  return `${Math.floor(hr / 24)}d ago`;
}

export function openMultiplayerHubDialog() {
  const dlg = document.getElementById("mp-hub-dialog");
  if (!dlg) {
    openPvpDialog();
    return;
  }
  if (!dlg._mpHubBound) {
    dlg._mpHubBound = true;
    const track = document.getElementById("mp-hub-track");
    const cards = Array.from(dlg.querySelectorAll("[data-mp-mode]"));
    const dots = Array.from(dlg.querySelectorAll("[data-mp-slide]"));
    const prevBtn = document.getElementById("mp-hub-prev");
    const nextBtn = document.getElementById("mp-hub-next");
    let activeIdx = 0;

    const syncActiveClasses = (idx) => {
      activeIdx = idx;
      cards.forEach((c, i) => c.classList.toggle("is-active", i === idx));
      dots.forEach((d, i) => d.classList.toggle("is-active", i === idx));
    };

    const selectSlide = (idx, smooth = true) => {
      if (!cards.length || !track) return;
      const wrapped = ((idx % cards.length) + cards.length) % cards.length;
      syncActiveClasses(wrapped);
      const card = cards[wrapped];
      const targetLeft = card.offsetLeft - (track.clientWidth - card.offsetWidth) / 2;
      track.scrollTo({ left: Math.max(0, targetLeft), behavior: smooth ? "smooth" : "auto" });
    };

    dlg._mpHubSelectSlide = selectSlide;

    prevBtn?.addEventListener("click", () => selectSlide(activeIdx - 1));
    nextBtn?.addEventListener("click", () => selectSlide(activeIdx + 1));
    dots.forEach((dot) => {
      dot.addEventListener("click", () => {
        const idx = Number(dot.getAttribute("data-mp-slide") || 0);
        selectSlide(idx);
      });
    });

    if (track) {
      let scrollRaf = 0;
      track.addEventListener("scroll", () => {
        if (scrollRaf) cancelAnimationFrame(scrollRaf);
        scrollRaf = requestAnimationFrame(() => {
          const center = track.scrollLeft + track.clientWidth / 2;
          let bestIdx = 0;
          let bestDist = Infinity;
          cards.forEach((c, i) => {
            const cCenter = c.offsetLeft + c.offsetWidth / 2;
            const d = Math.abs(cCenter - center);
            if (d < bestDist) {
              bestDist = d;
              bestIdx = i;
            }
          });
          syncActiveClasses(bestIdx);
        });
      }, { passive: true });
    }

    dlg.addEventListener("keydown", (event) => {
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        selectSlide(activeIdx - 1);
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        selectSlide(activeIdx + 1);
      }
    });

    cards.forEach((btn, idx) => {
      btn.addEventListener("click", () => {
        if (idx !== activeIdx) {
          selectSlide(idx);
          return;
        }
        const mode = btn.getAttribute("data-mp-mode") || "pvp";
        if (dlg.open) dlg.close(mode);
        if (mode === "solo") {
          openPvpDialog("solo", { hubMode: "solo" });
        } else if (mode === "coop") {
          openPvpDialog("join", { hubMode: "coop", roomMode: "coop" });
        } else if (mode === "hookwars") {
          openPvpDialog("join", { hubMode: "hookwars", roomMode: "hookwars" });
        } else {
          openPvpDialog("join", { hubMode: "pvp", roomMode: "pvp" });
        }
      });
    });
    // Fallback for browsers without native <dialog closedby="any"> support (e.g. Safari)
    if (!("closedBy" in HTMLDialogElement.prototype)) {
      dlg.addEventListener("click", (event) => {
        if (event.target !== dlg) return;
        const rect = dlg.getBoundingClientRect();
        const inside =
          rect.top <= event.clientY &&
          event.clientY <= rect.top + rect.height &&
          rect.left <= event.clientX &&
          event.clientX <= rect.left + rect.width;
        if (!inside) dlg.close("backdrop");
      });
    }
  }
  if (!dlg.open) dlg.showModal();
  requestAnimationFrame(() => dlg._mpHubSelectSlide?.(0, false));
}

export function openPvpDialog(initialView = null, opts = {}) {
  const dlg = document.getElementById("pvp-dialog");
  if (!dlg) return;

  if (opts?.hubMode) {
    openPvpDialog._hubMode = opts.hubMode;
  } else if (initialView === "solo") {
    openPvpDialog._hubMode = "solo";
  } else if (!openPvpDialog._hubMode) {
    openPvpDialog._hubMode = "pvp";
  }
  const hubMode = openPvpDialog._hubMode;

  const dialogEyebrowEl = document.getElementById("pvp-dialog-eyebrow");
  const dialogTitleEl = document.getElementById("pvp-dialog-title");
  const backModesBtn = document.getElementById("btn-pvp-back-modes");

  const modeNetBtn = document.getElementById("btn-pvp-mode-network");
  const modeLanBtn = document.getElementById("btn-pvp-mode-lan");
  const mpViewTabs = document.getElementById("pvp-mp-view-tabs");
  const viewJoinBtn = document.getElementById("btn-pvp-view-join");
  const viewCreateBtn = document.getElementById("btn-pvp-view-create");
  const viewSoloBtn = document.getElementById("btn-pvp-view-solo");
  const viewJoinSec = document.getElementById("pvp-view-join");
  const viewCreateSec = document.getElementById("pvp-view-create");
  const viewSoloSec = document.getElementById("pvp-view-solo");
  const connShell = document.getElementById("pvp-connection-shell");
  const netBar = document.getElementById("pvp-network-bar");
  const lanPanel = document.getElementById("pvp-lan-panel");
  const lanRoleJoinBtn = document.getElementById("btn-pvp-lan-role-join");
  const lanRoleHostBtn = document.getElementById("btn-pvp-lan-role-host");
  const lanJoinControls = document.getElementById("pvp-lan-join-controls");
  const lanHostControls = document.getElementById("pvp-lan-host-controls");

  const urlInput = document.getElementById("pvp-server-url");
  const connectBtn = document.getElementById("btn-pvp-connect");
  const cloudPresetBtn = document.getElementById("btn-pvp-cloud-preset");

  const lanUrlInput = document.getElementById("pvp-lan-url");
  const lanConnectBtn = document.getElementById("btn-pvp-lan-connect");
  const lanLocalBtn = document.getElementById("btn-pvp-lan-localhost");
  const lanScanBtn = document.getElementById("btn-pvp-lan-scan");
  const lanScanResults = document.getElementById("pvp-lan-scan-results");
  const lanHostBtn = document.getElementById("btn-pvp-host-lan");
  const lanCopyIpBtn = document.getElementById("btn-pvp-copy-ip");
  const lanHostTitle = document.getElementById("pvp-lan-host-title");
  const lanHostDesc = document.getElementById("pvp-lan-host-desc");

  const connPill = document.getElementById("pvp-conn-pill");
  const hwCareerBar = document.getElementById("hw-career-bar");
  const hwHistoryPanel = document.getElementById("hw-history-panel");
  let hwHistoryOpen = false;
  const statusEl = document.getElementById("pvp-status-msg");
  const browserView = document.getElementById("pvp-browser-view");
  const roomView = document.getElementById("pvp-room-view");

  const heroNameInput = document.getElementById("pvp-hero-name");
  const searchLobbyInput = document.getElementById("pvp-search-lobby");
  const lobbyListEl = document.getElementById("pvp-lobby-list");
  const roomNameInput = document.getElementById("pvp-room-name");
  const roomModeField = document.getElementById("pvp-room-mode-field");
  const roomModeSelect = document.getElementById("pvp-room-mode");
  const coopBossField = document.getElementById("pvp-coop-boss-field");
  const coopBossSelect = document.getElementById("pvp-coop-boss");
  const hookTimeField = document.getElementById("pvp-hook-time-field");
  const hookTimeSelect = document.getElementById("pvp-hook-time");
  const hookMapField = document.getElementById("pvp-hook-map-field");
  const hookMapSelect = document.getElementById("pvp-hook-map");
  const roomPassInput = document.getElementById("pvp-room-pass");
  const roomModeInRoomSelect = document.getElementById("pvp-room-mode-select");
  const hostCoopBossWrap = document.getElementById("pvp-host-coop-boss-wrap");
  const roomCoopBossSelect = document.getElementById("pvp-room-coop-boss");
  const hostHookTimeWrap = document.getElementById("pvp-host-hook-time-wrap");
  const roomHookTimeSelect = document.getElementById("pvp-room-hook-time");
  const hostHookMapWrap = document.getElementById("pvp-host-hook-map-wrap");
  const roomHookMapSelect = document.getElementById("pvp-room-hook-map");

  const COOP_BOSS_LABELS = {
    gauntlet: "4-Boss Gauntlet (Act I–IV)",
    royal_goblin: "Act I · Royal Goblin",
    foundry_executioner: "Act II · Foundry Executioner",
    void_king: "Act III · Void King",
    mirror_self: "Act IV · Mirror Self",
  };
  const syncCoopBossFieldVisibility = () => {
    if (coopBossField && roomModeSelect) {
      coopBossField.hidden = roomModeSelect.value !== "coop";
    }
  };
  if (roomModeSelect) {
    if (hubMode === "coop" || opts?.roomMode === "coop") {
      roomModeSelect.value = "coop";
    } else if (hubMode === "pvp" || opts?.roomMode === "pvp") {
      roomModeSelect.value = "pvp";
    }
  }
  if (roomModeField) {
    roomModeField.hidden = hubMode === "pvp" || hubMode === "coop" || hubMode === "hookwars";
  }
  if (roomModeSelect) {
    roomModeSelect.onchange = () => {
      syncCoopBossFieldVisibility();
      renderPvpUI();
    };
  }
  syncCoopBossFieldVisibility();
  if (roomModeInRoomSelect) {
    roomModeInRoomSelect.onchange = () => {
      pvpNet.send({
        type: "update_player",
        mode: roomModeInRoomSelect.value === "coop" ? "coop" : "pvp",
        coopBossId: roomCoopBossSelect?.value || "gauntlet",
      });
    };
  }
  if (roomCoopBossSelect) {
    roomCoopBossSelect.onchange = () => {
      pvpNet.send({ type: "update_player", coopBossId: roomCoopBossSelect.value });
    };
  }
  if (roomHookTimeSelect) {
    roomHookTimeSelect.onchange = () => {
      const v = roomHookTimeSelect.value;
      pvpNet.send({ type: "update_player", hookTimeLimitMin: v === "kills5" || v === "kills10" ? v : (Number(v) || 2) });
    };
  }
  if (roomHookMapSelect) {
    roomHookMapSelect.onchange = () => {
      pvpNet.send({ type: "update_player", hookMapId: roomHookMapSelect.value || "river" });
    };
  }
  if (hookTimeField) {
    hookTimeField.hidden = hubMode !== "hookwars";
  }
  if (hookMapField) {
    hookMapField.hidden = hubMode !== "hookwars";
  }
  const mapGridEl = document.getElementById("pvp-map-grid");
  const selectedMapTitleEl = document.getElementById("pvp-selected-map-title");
  const selectedMapDescEl = document.getElementById("pvp-selected-map-desc");
  const createBtn = document.getElementById("btn-pvp-create");
  const refreshBtn = document.getElementById("btn-pvp-refresh");
  const windowFooterEl = document.getElementById("pvp-window-footer");
  const footerHintEl = document.getElementById("pvp-footer-hint");
  const quickMatchBtn = document.getElementById("btn-pvp-quick-match");
  const quickMatchLabel = document.getElementById("pvp-quick-match-label");
  const footerCtaBtn = document.getElementById("btn-pvp-footer-cta");

  const roomNetBadgeEl = document.getElementById("pvp-room-network-badge");
  const roomTitleEl = document.getElementById("pvp-room-title");
  const roomMetaEl = document.getElementById("pvp-room-meta");
  const roomErrorEl = document.getElementById("pvp-room-error");
  const roomSkillsPreviewEl = document.getElementById("pvp-room-skills-preview");
  const vsRowEl = document.getElementById("pvp-vs-row");
  const hostMapBar = document.getElementById("pvp-host-map-bar");
  const hostMapGrid = document.getElementById("pvp-room-map-grid");
  const closeForm = document.getElementById("pvp-close-form");
  const leaveBtn = document.getElementById("btn-pvp-leave");
  const loadoutBtn = document.getElementById("btn-pvp-loadout");

  const PVP_PRESET_KEY = "shattered_crown_pvp_preset_v1";
  const VALID_HEROES = ["mage", "gilded", "ranger", "reaver"];
  const normalizeClassLoadout = (heroId, rawLoadout) => {
    const def = CLASS_DEFAULT_LOADOUTS[heroId] || DEFAULT_LOADOUT;
    if (!Array.isArray(rawLoadout) || rawLoadout.length < 4) return [...def];
    return [1, 2, 3, 4].map((slotNum, idx) => {
      const sp = SPELLS.find((s) => !s.legacy && s.heroClass === heroId && s.slot === slotNum && s.id === rawLoadout[idx]);
      return sp ? sp.id : def[idx];
    });
  };
  const loadSavedPvpPreset = () => {
    const fallback = {
      heroClass: "mage",
      loadouts: {
        mage: [...(CLASS_DEFAULT_LOADOUTS.mage || DEFAULT_LOADOUT)],
        gilded: [...(CLASS_DEFAULT_LOADOUTS.gilded || DEFAULT_LOADOUT)],
        ranger: [...(CLASS_DEFAULT_LOADOUTS.ranger || DEFAULT_LOADOUT)],
        reaver: [...(CLASS_DEFAULT_LOADOUTS.reaver || DEFAULT_LOADOUT)],
      },
    };
    try {
      const raw = JSON.parse(localStorage.getItem(PVP_PRESET_KEY) || "null");
      if (!raw || typeof raw !== "object") return fallback;
      const heroClass = VALID_HEROES.includes(raw.heroClass) ? raw.heroClass : "mage";
      const loadouts = {};
      for (const h of VALID_HEROES) {
        loadouts[h] = normalizeClassLoadout(h, raw.loadouts?.[h]);
      }
      return { heroClass, loadouts };
    } catch {
      return fallback;
    }
  };
  const savePvpPreset = () => {
    try {
      localStorage.setItem(PVP_PRESET_KEY, JSON.stringify({
        heroClass: prefs.heroClass,
        loadouts: prefs.loadouts,
      }));
    } catch {}
  };

  if (!openPvpDialog._prefs) {
    const saved = loadSavedPvpPreset();
    openPvpDialog._prefs = {
      heroClass: saved.heroClass,
      loadouts: saved.loadouts,
      loadout: [...saved.loadouts[saved.heroClass]],
    };
  }
  const prefs = openPvpDialog._prefs;
  let selectedMapId = 0;
  let soloMapId = Number(document.getElementById("pvp-bot-map")?.value || 0);
  let pvpHeroClass = prefs.heroClass;
  let pvpLoadout = [...prefs.loadout];
  let readyState = false;
  let activeMode = getPvpMode();
  if (
    (hubMode === "coop" || hubMode === "hookwars" || opts?.roomMode === "coop" || opts?.roomMode === "hookwars") &&
    !pvpNet.room &&
    (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1")
  ) {
    activeMode = "lan";
    setPvpMode("lan");
  }
  let activeView =
    hubMode === "solo"
      ? "solo"
      : initialView || (openPvpDialog._activeView === "solo" ? "join" : openPvpDialog._activeView) || "join";
  let lanRole = "join";
  let activeLanHostIp = "";
  let previewAnimFrame = 0;
  let previewLastTick = performance.now();
  let previewRafId = 0;

  const extractHostDisplay = (raw) =>
    String(raw || "")
      .trim()
      .replace(/^(wss?|https?):\/\//i, "")
      .replace(/\/ws$/i, "")
      .replace(/:8080$/i, "");

  const PVP_NAME_KEY = "shattered_crown_pvp_name_v1";
  if (heroNameInput && !heroNameInput.value) {
    try {
      const savedName = localStorage.getItem(PVP_NAME_KEY) || "";
      if (savedName) heroNameInput.value = savedName;
    } catch {}
  }
  if (urlInput && !urlInput.value) {
    urlInput.value = getSavedPvpServerUrl();
  }
  if (lanUrlInput && !lanUrlInput.value) {
    lanUrlInput.value = extractHostDisplay(getSavedLanUrl());
  }

  const getLanStatusObj = () => {
    try {
      if (window.AndroidApp?.getLanStatus) return JSON.parse(window.AndroidApp.getLanStatus());
    } catch {}
    return null;
  };

  if (getLanStatusObj()?.running) {
    lanRole = "host";
  }

  function syncModeAndLanHostUI() {
    const isSolo = activeView === "solo";
    const isLan = activeMode === "lan";
    if (modeNetBtn) {
      modeNetBtn.classList.toggle("active", !isSolo && !isLan);
      modeNetBtn.setAttribute("aria-selected", String(!isSolo && !isLan));
    }
    if (modeLanBtn) {
      modeLanBtn.classList.toggle("active", !isSolo && isLan);
      modeLanBtn.setAttribute("aria-selected", String(!isSolo && isLan));
    }
    if (mpViewTabs) mpViewTabs.hidden = isSolo;
    if (netBar) netBar.hidden = isSolo || isLan || pvpNet.connected || pvpNet.connecting || pvpNet.waking;
    if (lanPanel) lanPanel.hidden = isSolo || !isLan;

    const isLanJoin = lanRole === "join";
    if (lanRoleJoinBtn) {
      lanRoleJoinBtn.classList.toggle("active", isLanJoin);
      lanRoleJoinBtn.setAttribute("aria-selected", String(isLanJoin));
    }
    if (lanRoleHostBtn) {
      lanRoleHostBtn.classList.toggle("active", !isLanJoin);
      lanRoleHostBtn.setAttribute("aria-selected", String(!isLanJoin));
    }
    if (lanJoinControls) lanJoinControls.hidden = !isLanJoin;
    if (lanHostControls) lanHostControls.hidden = isLanJoin;

    const hasApkLan = Boolean(window.AndroidApp?.startLanServer);
    const lanSt = hasApkLan ? getLanStatusObj() : null;
    if (hasApkLan && lanHostBtn && lanHostTitle && lanHostDesc) {
      lanHostBtn.hidden = false;
      if (lanSt?.running) {
        activeLanHostIp = lanSt.ip || "127.0.0.1";
        lanHostBtn.textContent = "Stop LAN Server";
        lanHostBtn.className = "btn btn-secondary btn-sm";
        lanHostTitle.textContent = `Phone LAN Host Active: ${activeLanHostIp}`;
        lanHostDesc.innerHTML = `2nd Phone APK: type <code>${escapeHtml(activeLanHostIp)}</code> (or tap <b>Scan Wi-Fi</b>).`;
        if (lanCopyIpBtn) lanCopyIpBtn.hidden = false;
      } else {
        activeLanHostIp = "";
        lanHostBtn.textContent = "Host LAN on Phone";
        lanHostBtn.className = "btn btn-primary btn-sm";
        lanHostTitle.textContent = "Phone-to-Phone LAN Server";
        lanHostDesc.innerHTML = `Tap <b>Host LAN on Phone</b> so friends on your Wi-Fi or Hotspot can join without Internet.`;
        if (lanCopyIpBtn) lanCopyIpBtn.hidden = true;
      }
    } else if (lanHostBtn && lanHostTitle && lanHostDesc) {
      lanHostBtn.hidden = true;
      if (lanCopyIpBtn) lanCopyIpBtn.hidden = true;
      lanHostTitle.textContent = "Local LAN Server";
      lanHostDesc.innerHTML = `Share your LAN IP with a friend, or switch to <b>Join Friend's IP</b> to connect.`;
      if (window.location.protocol === "http:" && !syncModeAndLanHostUI._fetchedLan) {
        syncModeAndLanHostUI._fetchedLan = true;
        fetch("/api/lan-info")
          .then((r) => (r.ok ? r.json() : null))
          .then((info) => {
            if (info?.ips?.length) {
              activeLanHostIp = info.ips[0];
              lanHostTitle.textContent = `Your LAN IP: ${info.ips.join(" / ")}`;
              lanHostDesc.innerHTML = `On a friend's Phone, type <code>${escapeHtml(activeLanHostIp)}</code> (or tap <b>Scan Wi-Fi</b>).`;
              if (lanCopyIpBtn) lanCopyIpBtn.hidden = false;
            }
          })
          .catch(() => {});
      }
    }
    if (lanScanBtn) {
      lanScanBtn.hidden = !Boolean(window.AndroidApp?.discoverLanHosts);
    }
  }

  const getFighterName = () => heroNameInput?.value.trim() || "";

  function syncHeroNameHighlight() {
    if (!heroNameInput) return;
    const empty = !getFighterName();
    heroNameInput.classList.toggle("is-empty", empty);
    if (!empty) heroNameInput.classList.remove("is-invalid");
  }

  function requireFighterName() {
    const name = getFighterName();
    if (name) return name;
    if (heroNameInput) {
      heroNameInput.classList.add("is-empty", "is-invalid");
      heroNameInput.focus();
    }
    if (pvpNet.room && roomErrorEl) {
      roomErrorEl.hidden = false;
      roomErrorEl.textContent = "Please enter your Fighter Name at the top first.";
    } else if (statusEl) {
      statusEl.hidden = false;
      statusEl.textContent = "Please enter your Fighter Name at the top before joining or creating a match.";
      statusEl.className = "pvp-status-msg error";
    }
    return "";
  }

  syncHeroNameHighlight();

  const HOOK_WARS_SKILLS_HTML = `
    <div class="pvp-vs-skill-chip" title="Meat Hook: Launch a hook across the river (1s CD after return)"><img src="assets/reaver-hook-sprites/reaver_hook.png" alt="" /><span>Meat Hook</span></div>
    <div class="pvp-vs-skill-chip" title="Dash: Evade incoming hooks (locked while hooking)"><img src="assets/reaver-hook-sprites/reaver_dash.png" alt="" /><span>Dash</span></div>
  `;

  function renderCreateHeroPreset() {
    const isHook = hubMode === "hookwars";
    const cls = HERO_CLASSES[pvpHeroClass] || HERO_CLASSES.mage;
    const skillsHtml = isHook
      ? HOOK_WARS_SKILLS_HTML
      : pvpLoadout
          .map((id) => SPELLS.find((sp) => sp.id === id))
          .filter(Boolean)
          .map(
            (sp) =>
              `<div class="pvp-vs-skill-chip${sp.isUltimate ? " ult" : ""}" title="${escapeHtml(sp.name)}: ${escapeHtml(sp.desc)}"><img src="${sp.icon}" alt="" /><span>${escapeHtml(sp.name)}</span></div>`
          )
          .join("");
    for (const prefix of ["pvp-preset", "pvp-solo-preset"]) {
      const nameEl = document.getElementById(`${prefix}-hero-name`);
      const roleEl = document.getElementById(`${prefix}-hero-role`);
      const skillsEl = document.getElementById(`${prefix}-skills`);
      if (nameEl) nameEl.textContent = isHook ? "Hook Butcher" : cls.name;
      if (roleEl) roleEl.textContent = isHook ? "Blood Reaver · Hook Wars" : (cls.role || "PvP Fighter");
      if (skillsEl) skillsEl.innerHTML = skillsHtml;
    }
    const pHeroBtn = document.getElementById("btn-pvp-preset-hero");
    const pSkillsBtn = document.getElementById("btn-pvp-preset-skills");
    if (pHeroBtn) pHeroBtn.hidden = isHook;
    if (pSkillsBtn) pSkillsBtn.hidden = isHook;
  }

  function renderLobbyCharacterSetup() {
    for (const hBtn of document.querySelectorAll(".pvp-hero-card-btn")) {
      hBtn.classList.toggle("active", (hBtn.dataset.pvpHero || "mage") === pvpHeroClass);
    }
    if (roomSkillsPreviewEl) {
      roomSkillsPreviewEl.innerHTML = pvpLoadout
        .map((id) => SPELLS.find((sp) => sp.id === id))
        .filter(Boolean)
        .map(
          (sp) =>
            `<div class="pvp-room-skill-chip${sp.isUltimate ? " ult" : ""}" title="${sp.name}: ${sp.desc}"><img src="${sp.icon}" alt="" /><span>${sp.name}</span></div>`
        )
        .join("");
    }
    renderCreateHeroPreset();
  }

  function tickHeroPreviews(now) {
    if (!dlg.open) {
      previewRafId = 0;
      return;
    }
    if (now - previewLastTick >= 120) {
      previewLastTick = now;
      previewAnimFrame = (previewAnimFrame + 1) % 24;
    }
    if (pvpNet.room) {
      for (let slot = 0; slot < 2; slot++) {
        const cvs = document.getElementById(`pvp-vs-sprite-${slot}`);
        const ctx = cvs?.getContext("2d");
        if (!ctx) continue;
        const heroId = pvpNet.room?.mode === "hookwars" ? "reaver_hook" : (cvs.dataset.hero || "mage");
        ctx.clearRect(0, 0, cvs.width, cvs.height);
        ctx.imageSmoothingEnabled = false;
        const sheet = runtime.assets[`${heroId}_walk`] || runtime.assets[`${heroId}_idle`];
        if (sheet) {
          ctx.save();
          if (slot === 1) {
            ctx.translate(cvs.width, 0);
            ctx.scale(-1, 1);
          }
          drawSheetFrame(ctx, sheet, previewAnimFrame, 2, 2, cvs.width - 4, cvs.height - 4);
          ctx.restore();
        }
      }
    } else if (activeView === "create" || activeView === "solo") {
      const cvs = document.getElementById(activeView === "solo" ? "pvp-solo-preset-sprite" : "pvp-preset-sprite");
      const ctx = cvs?.getContext("2d");
      if (ctx) {
        ctx.clearRect(0, 0, cvs.width, cvs.height);
        ctx.imageSmoothingEnabled = false;
        const spritePrefix = hubMode === "hookwars" ? "reaver_hook" : pvpHeroClass;
        const sheet = runtime.assets[`${spritePrefix}_walk`] || runtime.assets[`${spritePrefix}_idle`];
        if (sheet) drawSheetFrame(ctx, sheet, previewAnimFrame, 2, 2, cvs.width - 4, cvs.height - 4);
      }
    }
    previewRafId = requestAnimationFrame(tickHeroPreviews);
  }

  const PVP_MAP_THEMES = [
    { wall: "#2f384d", floor: "#141a26", accent: "#334155", torch: "#fb923c" },
    { wall: "#523a28", floor: "#1c1614", accent: "#78350f", torch: "#facc15" },
    { wall: "#2d1f47", floor: "#110d1c", accent: "#4c1d95", torch: "#c084fc" },
    { wall: "#4c222a", floor: "#1b1116", accent: "#7f1d1d", torch: "#f87171" },
  ];

  function drawPvpMapThumbnail(cvs, mapId) {
    if (!cvs) return;
    const ctx = cvs.getContext("2d");
    if (!ctx) return;
    const lvl = buildPvpArenaLevel(mapId);
    const theme = PVP_MAP_THEMES[mapId] || PVP_MAP_THEMES[0];
    const grid = lvl.grid;
    const h = grid.length;
    const w = grid[0]?.length || 1;
    const cw = cvs.width;
    const ch = cvs.height;
    ctx.fillStyle = "#080a10";
    ctx.fillRect(0, 0, cw, ch);

    const tileW = cw / w;
    const tileH = ch / h;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const isWall = grid[y][x] === TILE.WALL;
        ctx.fillStyle = isWall ? theme.wall : ((x + y) % 2 === 0 ? theme.floor : theme.accent);
        ctx.fillRect(Math.floor(x * tileW), Math.floor(y * tileH), Math.ceil(tileW), Math.ceil(tileH));
      }
    }
    for (const pr of lvl.props || []) {
      if (pr.kind === "torch") {
        ctx.fillStyle = theme.torch;
        ctx.fillRect(Math.floor(pr.x * tileW), Math.floor(pr.y * tileH), Math.max(2, Math.ceil(tileW)), Math.max(2, Math.ceil(tileH)));
      }
    }
    for (const spot of lvl.pvpPowerupSpots || []) {
      ctx.fillStyle = "#facc15";
      ctx.beginPath();
      ctx.arc((spot.x + 0.5) * tileW, (spot.y + 0.5) * tileH, Math.max(2, tileW * 0.45), 0, Math.PI * 2);
      ctx.fill();
    }
    const sp0 = lvl.pvpSpawns?.[0];
    const sp1 = lvl.pvpSpawns?.[1];
    if (sp0) {
      ctx.fillStyle = "#38bdf8";
      ctx.beginPath();
      ctx.arc((sp0.x + 0.5) * tileW, (sp0.y + 0.5) * tileH, Math.max(2.4, tileW * 0.55), 0, Math.PI * 2);
      ctx.fill();
    }
    if (sp1) {
      ctx.fillStyle = "#ef4444";
      ctx.beginPath();
      ctx.arc((sp1.x + 0.5) * tileW, (sp1.y + 0.5) * tileH, Math.max(2.4, tileW * 0.55), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function createMapPreviewEl(mapCfg, width, height) {
    if (mapCfg.splash) {
      const img = document.createElement("img");
      img.src = mapCfg.splash;
      img.alt = mapCfg.name;
      img.className = "pvp-map-splash-img";
      img.loading = "lazy";
      img.onerror = () => {
        const fallback = document.createElement("canvas");
        fallback.width = width;
        fallback.height = height;
        fallback.className = "pvp-map-thumb";
        drawPvpMapThumbnail(fallback, mapCfg.id);
        img.replaceWith(fallback);
      };
      return img;
    }
    const thumb = document.createElement("canvas");
    thumb.width = width;
    thumb.height = height;
    thumb.className = "pvp-map-thumb";
    thumb.setAttribute("aria-hidden", "true");
    drawPvpMapThumbnail(thumb, mapCfg.id);
    return thumb;
  }

  function syncSelectedMapSummary() {
    const m = PVP_MAPS.find((x) => x.id === selectedMapId) || PVP_MAPS[0];
    if (selectedMapTitleEl) selectedMapTitleEl.textContent = m.name;
    if (selectedMapDescEl) selectedMapDescEl.textContent = `${m.subtitle} · ${m.desc}`;
  }

  function renderMapPicker() {
    if (mapGridEl) {
      mapGridEl.innerHTML = "";
      for (const m of PVP_MAPS) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = `pvp-map-card ${m.id === selectedMapId ? "selected" : ""}`;
        const preview = createMapPreviewEl(m, 88, 50);
        const meta = document.createElement("div");
        meta.className = "pvp-map-card-meta";
        const strong = document.createElement("strong");
        strong.textContent = m.name;
        const span = document.createElement("span");
        span.textContent = m.subtitle;
        meta.append(strong, span);
        btn.append(preview, meta);
        btn.addEventListener("click", () => {
          selectedMapId = m.id;
          renderMapPicker();
          renderPvpUI();
        });
        mapGridEl.appendChild(btn);
      }
    }
    syncSelectedMapSummary();
  }

  function renderSoloMapPicker() {
    const grid = document.getElementById("pvp-solo-map-grid");
    const hiddenMapInput = document.getElementById("pvp-bot-map");
    const subEl = document.getElementById("pvp-solo-map-subtitle");
    if (hiddenMapInput) hiddenMapInput.value = String(soloMapId);
    const activeMap = PVP_MAPS.find((x) => x.id === soloMapId) || PVP_MAPS[0];
    if (subEl && activeMap) subEl.textContent = `${activeMap.name} · ${activeMap.subtitle}`;
    if (!grid) return;
    grid.innerHTML = "";
    for (const m of PVP_MAPS) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `pvp-solo-map-card ${m.id === soloMapId ? "selected" : ""}`;
      btn.title = `${m.name} — ${m.desc}`;
      const preview = createMapPreviewEl(m, 88, 50);
      const meta = document.createElement("div");
      meta.className = "pvp-solo-map-meta";
      const strong = document.createElement("strong");
      strong.textContent = m.name;
      const span = document.createElement("span");
      span.textContent = m.subtitle;
      meta.append(strong, span);
      btn.append(preview, meta);
      btn.addEventListener("click", () => {
        soloMapId = m.id;
        renderSoloMapPicker();
      });
      grid.appendChild(btn);
    }
  }

  function renderHostRoomMapGrid(activeMapId) {
    if (!hostMapGrid) return;
    hostMapGrid.innerHTML = "";
    for (const m of PVP_MAPS) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `pvp-room-map-card ${m.id === Number(activeMapId) ? "selected" : ""}`;
      btn.title = `${m.name} — ${m.subtitle}`;
      const preview = createMapPreviewEl(m, 88, 50);
      const label = document.createElement("span");
      label.className = "pvp-room-map-name";
      label.textContent = m.name;
      btn.append(preview, label);
      btn.addEventListener("click", () => {
        pvpNet.send({ type: "update_player", mapId: m.id });
      });
      hostMapGrid.appendChild(btn);
    }
  }

  function renderPvpUI(evt) {
    const isSoloMode = activeView === "solo" || hubMode === "solo";
    const inRoom = Boolean(pvpNet.room);
    const showingCoopHeader = inRoom
      ? pvpNet.room?.mode === "coop"
      : hubMode === "coop" || (activeView === "create" && roomModeSelect?.value === "coop");
    const showingHookHeader = inRoom ? pvpNet.room?.mode === "hookwars" : hubMode === "hookwars";
    const renderHookHistoryPanel = () => {
      if (!hwHistoryPanel) return;
      hwHistoryPanel.hidden = !showingHookHeader || !hwHistoryOpen;
      if (hwHistoryPanel.hidden) return;
      const hist = getHookWarsMatchHistory();
      if (!hist.length) {
        hwHistoryPanel.innerHTML =
          `<div class="hw-hist-empty">No Online/LAN Hook Wars matches yet (AI bot matches are not counted).</div>`;
        return;
      }
      hwHistoryPanel.innerHTML = hist
        .map((m) => {
          const badgeCls = m.result === "W" ? "w" : m.result === "D" ? "d" : "l";
          const label = m.result === "W" ? "WIN" : m.result === "D" ? "DRAW" : "LOSS";
          const clashPart = m.clashes > 0 ? `<span>⚔ ${m.clashes}</span>` : "";
          return `<div class="hw-hist-row">
            <span class="hw-hist-badge ${badgeCls}">${label}</span>
            <span class="hw-hist-score"><strong>${m.myScore} - ${m.oppScore}</strong> vs ${escapeHtml(m.oppName)}</span>
            <span class="hw-hist-meta"><span>🎯 ${m.accPct}%</span>${clashPart}<span>${escapeHtml(m.arena)}</span><span>${formatTimeAgo(m.playedAt)}</span></span>
          </div>`;
        })
        .join("");
    };
    if (hwCareerBar) {
      hwCareerBar.hidden = !showingHookHeader;
      if (!showingHookHeader) {
        hwHistoryOpen = false;
        if (hwHistoryPanel) hwHistoryPanel.hidden = true;
      } else {
        const st = getHookWarsCareerStats();
        const hist = getHookWarsMatchHistory();
        const accPct = st.hooksThrown > 0 ? Math.min(100, Math.round((st.hooksLanded / st.hooksThrown) * 100)) : 0;
        const winChip = `${st.bestWinStreak}W${st.curWinStreak >= 2 ? ` · 🔥${st.curWinStreak}` : ""}`;
        hwCareerBar.innerHTML =
          `<div class="hw-career-head">` +
          `<span class="hw-career-title">🪝 PVP CAREER</span>` +
          `<button type="button" id="btn-hw-history" class="hw-history-toggle${hwHistoryOpen ? " active" : ""}" aria-expanded="${hwHistoryOpen}">📜 History (${hist.length})</button>` +
          `</div>` +
          `<div class="hw-career-grid">` +
          `<div class="hw-career-stat"><span>ACCURACY</span><strong>${accPct}%</strong></div>` +
          `<div class="hw-career-stat"><span>HOOKS LANDED</span><strong>${st.hooksLanded}</strong></div>` +
          `<div class="hw-career-stat"><span>CLASHES</span><strong>${st.clashes}</strong></div>` +
          `<div class="hw-career-stat"><span>BEST STREAK</span><strong>${winChip}</strong></div>` +
          `<div class="hw-career-stat hw-career-stat-wide"><span>RECORD (W - L)</span><strong>${st.wins}W - ${st.losses}L</strong></div>` +
          `</div>`;
        const histBtn = hwCareerBar.querySelector("#btn-hw-history");
        if (histBtn) {
          histBtn.onclick = () => {
            hwHistoryOpen = !hwHistoryOpen;
            histBtn.classList.toggle("active", hwHistoryOpen);
            histBtn.setAttribute("aria-expanded", String(hwHistoryOpen));
            renderHookHistoryPanel();
          };
        }
        renderHookHistoryPanel();
      }
    }
    if (dialogEyebrowEl) {
      dialogEyebrowEl.textContent = isSoloMode && !inRoom
        ? "Offline Sparring"
        : showingHookHeader
          ? "Hook Wars Arena"
          : showingCoopHeader
            ? "2P Co-op Raid"
            : "1v1 Arena";
    }
    if (dialogTitleEl) {
      dialogTitleEl.textContent = isSoloMode && !inRoom
        ? "Solo-AI PvP"
        : showingHookHeader
          ? "Hook Wars"
          : showingCoopHeader
            ? "Co-op Boss Raid"
            : "PvP Dungeon";
    }
    if (backModesBtn) backModesBtn.hidden = inRoom;
    if (viewSoloBtn) viewSoloBtn.hidden = hubMode === "pvp" || hubMode === "coop" || hubMode === "hookwars";
    if (connPill) {
      if (isSoloMode && !inRoom) {
        connPill.textContent = "Offline · AI Mode";
        connPill.className = "pvp-conn-pill solo";
      } else if (pvpNet.connected) {
        const pingTxt = typeof runtime.netPingMs === "number" ? ` · ${Math.round(runtime.netPingMs)} ms` : "";
        connPill.textContent = `Connected${pingTxt}`;
        connPill.className = "pvp-conn-pill online";
      } else if (pvpNet.waking) {
        connPill.textContent = `Waking... (${pvpNet.retryAttempt}/${pvpNet.maxRetries})`;
        connPill.className = "pvp-conn-pill pending";
      } else if (pvpNet.connecting) {
        connPill.textContent = "Connecting...";
        connPill.className = "pvp-conn-pill pending";
      } else {
        connPill.textContent = "Offline";
        connPill.className = "pvp-conn-pill offline";
      }
    }

    if (mpViewTabs) mpViewTabs.hidden = isSoloMode || inRoom;
    if (netBar) {
      netBar.hidden = isSoloMode || activeMode === "lan" || pvpNet.connected || pvpNet.connecting || pvpNet.waking;
    }
    if (lanPanel) {
      lanPanel.hidden = isSoloMode || activeMode !== "lan";
    }

    if (statusEl) {
      if (isSoloMode && !inRoom) {
        statusEl.hidden = true;
      } else if (pvpNet.lastError) {
        statusEl.hidden = false;
        statusEl.textContent = pvpNet.lastError;
        statusEl.className = "pvp-status-msg error";
      } else if (pvpNet.connected) {
        statusEl.hidden = true;
      } else if (pvpNet.waking) {
        statusEl.hidden = false;
        statusEl.textContent = `Waking PvP server, retrying automatically... (Attempt ${pvpNet.retryAttempt}/${pvpNet.maxRetries})`;
        statusEl.className = "pvp-status-msg waking";
      } else if (activeMode === "lan") {
        statusEl.hidden = false;
        statusEl.textContent = "Tap Host LAN on Phone, tap Scan Wi-Fi, or type your friend's IP (e.g. 192.168.1.5).";
        statusEl.className = "pvp-status-msg";
      } else {
        statusEl.hidden = true;
      }
    }

    if (createBtn) createBtn.disabled = !pvpNet.connected;
    if (refreshBtn) refreshBtn.disabled = !pvpNet.connected;

    const guideOpenBtn = document.getElementById("btn-pvp-guide-open");
    if (connPill && inRoom && pvpNet.room) {
      const pingTxt = typeof runtime.netPingMs === "number" ? ` · ${Math.round(runtime.netPingMs)} ms` : "";
      const modeLbl = activeMode === "lan" ? "📡 LAN (Wi-Fi)" : "🌐 Online";
      connPill.textContent = `${modeLbl}${pingTxt} · ${pvpNet.room.name}${pvpNet.room.hasPassword ? " 🔒" : ""}`;
      connPill.className = "pvp-conn-pill online";
    }
    if (closeForm) closeForm.hidden = inRoom;
    if (leaveBtn) leaveBtn.hidden = !inRoom;
    if (connShell) connShell.hidden = inRoom || hubMode === "solo";
    if (browserView) browserView.hidden = inRoom;
    if (roomView) roomView.hidden = !inRoom;
    const sideActionsEl = document.getElementById("pvp-side-actions");
    const sideSoloRowEl = document.getElementById("pvp-side-solo-row");
    if (sideActionsEl) sideActionsEl.hidden = inRoom || isSoloMode;
    if (sideSoloRowEl) sideSoloRowEl.hidden = hubMode !== "hookwars" && hubMode !== "coop";
    if (windowFooterEl) windowFooterEl.hidden = inRoom || activeView === "join";

    const isJoinView = activeView === "join";
    const isCreateView = activeView === "create";
    const isSoloView = activeView === "solo";
    if (viewJoinBtn) {
      viewJoinBtn.classList.toggle("active", isJoinView);
      viewJoinBtn.setAttribute("aria-selected", String(isJoinView));
    }
    if (viewCreateBtn) {
      viewCreateBtn.classList.toggle("active", isCreateView);
      viewCreateBtn.setAttribute("aria-selected", String(isCreateView));
    }
    if (viewSoloBtn) {
      viewSoloBtn.classList.toggle("active", isSoloView);
      viewSoloBtn.setAttribute("aria-selected", String(isSoloView));
    }
    if (viewJoinSec) viewJoinSec.hidden = !isJoinView;
    if (viewCreateSec) viewCreateSec.hidden = !isCreateView;
    if (viewSoloSec) viewSoloSec.hidden = !isSoloView;

    if (!inRoom && windowFooterEl) {
      const ctaIconEl = document.getElementById("pvp-footer-cta-icon");
      const ctaLabelEl = document.getElementById("pvp-footer-cta-label");
      const sandboxBtn = document.getElementById("btn-pvp-start-sandbox");
      if (sandboxBtn) sandboxBtn.hidden = !isSoloView;
      const footerBotDiffWrap = document.getElementById("pvp-footer-bot-diff-wrap");
      if (footerBotDiffWrap) footerBotDiffWrap.hidden = hubMode !== "hookwars" && hubMode !== "coop";
      const coopBotBtn = document.getElementById("btn-pvp-start-coop-bot");
      if (coopBotBtn) coopBotBtn.hidden = hubMode !== "coop";
      const hookBotBtn = document.getElementById("btn-pvp-start-hook-bot");
      if (hookBotBtn) hookBotBtn.hidden = hubMode !== "hookwars";
      if (quickMatchBtn) {
        quickMatchBtn.hidden = isSoloView;
        quickMatchBtn.disabled = !pvpNet.connected;
        quickMatchBtn.classList.toggle("searching", Boolean(pvpNet.quickMatching));
        if (quickMatchLabel) {
          quickMatchLabel.textContent = pvpNet.quickMatching ? "Searching... (Cancel)" : "Quick Match";
        }
      }
      if (statusEl && pvpNet.quickMatching) {
        statusEl.hidden = false;
        statusEl.textContent = "Searching for an opponent... match will auto-start when paired.";
        statusEl.className = "pvp-status-msg waking";
      }
      const setFooterCta = (icon, label, disabled) => {
        if (ctaIconEl) ctaIconEl.textContent = icon;
        if (ctaLabelEl) ctaLabelEl.textContent = label;
        else if (footerCtaBtn) footerCtaBtn.textContent = `${icon} ${label}`;
        if (footerCtaBtn) footerCtaBtn.disabled = Boolean(disabled);
      };
      if (isSoloView) {
        const clsName = HERO_CLASSES[pvpHeroClass]?.name || "Hero";
        if (footerHintEl) {
          footerHintEl.textContent = `Offline Solo Sparring as ${clsName} (works without server)`;
        }
        setFooterCta("⚔️", "Start Solo Duel", false);
      } else if (isCreateView) {
        const clsName = HERO_CLASSES[pvpHeroClass]?.name || "Hero";
        const isCoopCreate = roomModeSelect?.value === "coop";
        const isHookCreate = hubMode === "hookwars";
        if (footerHintEl) {
          footerHintEl.textContent = isHookCreate
            ? `Ready to host Hook Wars (${activeMode === "lan" ? "LAN" : "Online"})`
            : `Ready to host ${isCoopCreate ? "Co-op Boss Raid" : "1v1 Duel"} as ${clsName} (${activeMode === "lan" ? "LAN" : "Online"})`;
        }
        setFooterCta(
          isHookCreate ? "🪝" : isCoopCreate ? "🛡️" : "➕",
          isHookCreate ? "Create Hook Wars & Wait for Opponent" : isCoopCreate ? "Create Co-op Raid & Wait for Ally" : "Create Lobby & Wait for Opponent",
          !pvpNet.connected
        );
      } else {
        const isCoopHub = hubMode === "coop";
        const isHookHub = hubMode === "hookwars";
        if (footerHintEl) {
          footerHintEl.textContent = pvpNet.quickMatching
            ? "Searching for a Quick Match opponent... (auto-starts when found)"
            : pvpNet.connected
              ? isHookHub
                ? "Select a Hook Wars room above to join, or host your own match."
                : isCoopHub
                  ? "Select a Co-op Raid above to join an ally, or host your own boss raid."
                  : "Select a room above to join, or host your own match."
              : "Connect to a server above to browse or host lobbies.";
        }
        setFooterCta(
          isHookHub ? "🪝" : isCoopHub ? "🛡️" : "➕",
          isHookHub ? "Create Hook Wars" : isCoopHub ? "Create Co-op Raid" : "Create Lobby",
          false
        );
      }
    }

    if (roomErrorEl) {
      if (inRoom && evt === "error" && pvpNet.lastError) {
        roomErrorEl.textContent = pvpNet.lastError;
        roomErrorEl.hidden = false;
      } else if (!inRoom || evt === "lobby_joined" || evt === "lobby_update") {
        roomErrorEl.hidden = true;
      }
    }

    const searchQ = (searchLobbyInput?.value || "").trim().toLowerCase();
    const visibleLobbies = Array.isArray(pvpNet.lobbies)
      ? pvpNet.lobbies.filter((r) => {
          if ((r.playerCount || 0) <= 0 || (r.playerCount || 0) >= 2) return false;
          if (hubMode === "coop" && r.mode !== "coop") return false;
          if (hubMode === "hookwars" && r.mode !== "hookwars") return false;
          if (hubMode === "pvp" && (r.mode === "coop" || r.mode === "hookwars")) return false;
          if (!searchQ) return true;
          const m = PVP_MAPS[r.mapId] || PVP_MAPS[0];
          return (
            String(r.name || "").toLowerCase().includes(searchQ) ||
            String(r.hostName || "").toLowerCase().includes(searchQ) ||
            String(m.name || "").toLowerCase().includes(searchQ)
          );
        })
      : [];
    if (!inRoom && lobbyListEl) {
      if (!pvpNet.connected) {
        lobbyListEl.innerHTML = `
          <div class="pvp-empty-state">
            <strong>Not connected yet</strong>
            <p>Connect to the Online or LAN server above to view &amp; join open lobbies.</p>
          </div>`;
      } else if (!visibleLobbies.length) {
        const isCoopHub = hubMode === "coop";
        lobbyListEl.innerHTML = `
          <div class="pvp-empty-state">
            <strong>${searchQ ? "No matching lobbies found" : isCoopHub ? "No open Co-op Raids yet" : "No open rooms right now"}</strong>
            <p>${searchQ ? "Try clearing your search filter or host your own room." : isCoopHub ? "Use Quick Match on the left, create a Co-op Raid, or hit Refresh." : "Use Quick Match on the left, switch to Create Lobby above, or hit Refresh."}</p>
            <button type="button" id="btn-pvp-empty-create" class="btn btn-primary btn-sm">${isCoopHub ? "+ Create Co-op Raid" : "+ Create Lobby"}</button>
          </div>`;
        lobbyListEl.querySelector("#btn-pvp-empty-create")?.addEventListener("click", () => {
          activeView = "create";
          renderPvpUI();
        });
      } else {
        lobbyListEl.innerHTML = "";
        for (const r of visibleLobbies) {
          const card = document.createElement("div");
          card.className = `pvp-lobby-item ${r.sameNetwork ? "same-net" : ""}`;
          const m = PVP_MAPS[r.mapId] || PVP_MAPS[0];
          const isCoop = r.mode === "coop";
          const modeBadge = isCoop ? `<span class="pvp-coop-pill">🛡️ CO-OP RAID</span>` : "";
          const lockBadge = r.hasPassword ? `<span class="pvp-lock-pill">🔒 Locked</span>` : "";
          const netBadge = r.sameNetwork ? `<span class="pvp-net-pill">Same Network</span>` : "";
          const safeRoomName = escapeHtml(r.name || "Dungeon Arena");
          const safeHostName = escapeHtml(r.hostName || "Challenger");
          const safeHostRole = escapeHtml(HERO_CLASSES[r.hostClass]?.name || r.hostClass || "Hero");
          const safeMapName = escapeHtml(isCoop ? "Shattered Crown Sanctum" : m.name || "Arena");
          const bossTxt = isCoop ? ` · Boss: ${escapeHtml(COOP_BOSS_LABELS[r.coopBossId] || "4-Boss Gauntlet")}` : "";
          card.innerHTML = `
            <div class="pvp-lobby-meta">
              <strong>${safeRoomName} ${modeBadge} ${lockBadge} ${netBadge}</strong>
              <span>Host: ${safeHostName} (${safeHostRole}) · Map: ${safeMapName}${bossTxt}</span>
            </div>
            <div class="pvp-lobby-actions">
              <span class="pvp-lobby-slots">${r.playerCount || 1}/2</span>
              <button type="button" class="btn btn-primary btn-sm">Join</button>
            </div>
          `;
          card.querySelector("button").addEventListener("click", () => {
            const fighterName = requireFighterName();
            if (!fighterName) return;
            let pass = "";
            if (r.hasPassword) {
              pass = window.prompt(`Enter password for "${r.name}":`, "") || "";
            }
            pvpNet.lastError = "";
            pvpNet.send({
              type: "join_lobby",
              roomId: r.id,
              password: pass,
              heroName: fighterName,
              heroClass: pvpHeroClass,
              appVersion: GAME_VERSION,
              loadout: pvpLoadout,
            });
          });
          lobbyListEl.appendChild(card);
        }
      }
    }

    if (!inRoom) {
      readyState = false;
      if (guideOpenBtn) guideOpenBtn.disabled = false;
      if (leaveBtn) leaveBtn.disabled = false;
      if (loadoutBtn) loadoutBtn.disabled = false;
      if (heroNameInput) heroNameInput.disabled = false;
      for (const hBtn of document.querySelectorAll(".pvp-hero-card-btn")) hBtn.disabled = false;
    }

    if (inRoom && pvpNet.room) {
      const rm = pvpNet.room;
      const m = PVP_MAPS[rm.mapId] || PVP_MAPS[0];
      const myPl = rm.players[pvpNet.mySlot];
      if (myPl) {
        if (["mage", "gilded", "ranger", "reaver"].includes(myPl.heroClass)) {
          pvpHeroClass = myPl.heroClass;
          prefs.heroClass = pvpHeroClass;
        }
        if (Array.isArray(myPl.loadout) && myPl.loadout.length >= 4) {
          pvpLoadout = [...myPl.loadout];
          prefs.loadout = [...pvpLoadout];
        }
      }
      renderLobbyCharacterSetup();

      if (roomNetBadgeEl) {
        const pingTxt = typeof runtime.netPingMs === "number" ? ` · ${Math.round(runtime.netPingMs)} ms` : "";
        roomNetBadgeEl.textContent = `${activeMode === "lan" ? "📡 LAN (Wi-Fi)" : "🌐 Online"}${pingTxt}`;
      }
      const isCoopRoom = rm.mode === "coop";
      const isHookRoom = rm.mode === "hookwars";
      if (roomTitleEl) roomTitleEl.textContent = `${rm.name}${rm.hasPassword ? " 🔒" : ""}`;
      if (roomMetaEl) {
        const hookArenaNames = { river: "Emerald River Gorge", lava: "Molten Foundry Chasm", void: "Abyssal Void Rift", random: "Random Arena" };
        roomMetaEl.textContent = isHookRoom
          ? `Hook Wars: ${hookArenaNames[rm.hookMapId] || "Emerald River Gorge"} · ${rm.hookTimeLimitMin || 2} Min Match (Most Hooks Wins)`
          : isCoopRoom
            ? `Co-op Raid: ${COOP_BOSS_LABELS[rm.coopBossId] || "4-Boss Gauntlet"} · Arena: Shattered Crown Sanctum (Dynamic Phaser Sanctum)`
            : `Map: ${m.name} — ${m.desc}`;
      }

      if (hostMapBar) hostMapBar.hidden = pvpNet.mySlot !== 0;
      const hostModeRow = document.getElementById("pvp-host-mode-row");
      const modeLblEl = hostModeRow?.querySelector('label[for="pvp-room-mode-select"]');
      const arenaLblEl = hostMapBar?.querySelector('.pvp-host-map-label:not([for])');
      const lockRoomMode = hubMode === "pvp" || hubMode === "coop" || hubMode === "hookwars";
      if (roomModeInRoomSelect) {
        roomModeInRoomSelect.value = isCoopRoom ? "coop" : "pvp";
        roomModeInRoomSelect.hidden = lockRoomMode;
      }
      if (modeLblEl) modeLblEl.hidden = lockRoomMode;
      if (hostCoopBossWrap) hostCoopBossWrap.hidden = !isCoopRoom || pvpNet.mySlot !== 0;
      if (hostHookTimeWrap) hostHookTimeWrap.hidden = !isHookRoom || pvpNet.mySlot !== 0;
      if (roomHookTimeSelect && isHookRoom) {
        roomHookTimeSelect.value = String(rm.hookTimeLimitMin || 2);
        roomHookTimeSelect.disabled = readyState;
      }
      if (hostHookMapWrap) hostHookMapWrap.hidden = !isHookRoom || pvpNet.mySlot !== 0;
      if (roomHookMapSelect && isHookRoom) {
        roomHookMapSelect.value = rm.hookMapId || "river";
        roomHookMapSelect.disabled = readyState;
      }
      if (hostModeRow) hostModeRow.hidden = pvpNet.mySlot !== 0 || (lockRoomMode && !isCoopRoom && !isHookRoom);
      if (hostMapGrid) hostMapGrid.hidden = isCoopRoom || isHookRoom;
      if (arenaLblEl) arenaLblEl.hidden = isCoopRoom || isHookRoom;
      if (roomCoopBossSelect && isCoopRoom) {
        roomCoopBossSelect.value = rm.coopBossId || "gauntlet";
      }
      if (pvpNet.mySlot === 0 && !isCoopRoom) renderHostRoomMapGrid(rm.mapId);

      if (vsRowEl) {
        vsRowEl.innerHTML = "";
        for (let slot = 0; slot < 2; slot++) {
          if (slot === 1) {
            const vsDiv = document.createElement("div");
            vsDiv.className = "pvp-vs-divider";
            const isReadyNow = Boolean(myPl?.ready);
            const normVer = (v) => String(v || "").replace(/^v\.?/i, "").trim();
            const canAllStart =
              rm.players.length === 2 &&
              !rm.versionMismatch &&
              normVer(rm.players[0].appVersion) === normVer(rm.players[1].appVersion) &&
              rm.players.every((p) => p.ready);
            vsDiv.innerHTML = `
              <span class="pvp-vs-badge ${isCoopRoom ? "coop" : ""}">${isCoopRoom ? "CO-OP" : "VS"}</span>
              <div class="pvp-vs-center-actions">
                <button type="button" id="btn-pvp-start" class="btn btn-primary btn-sm"${pvpNet.mySlot === 0 && canAllStart ? "" : " hidden"}>⚔️ Start Now</button>
                <button type="button" id="btn-pvp-ready" class="btn ${isReadyNow ? "btn-secondary" : "btn-primary"} pvp-ready-center-btn">${isReadyNow ? "✕ Cancel" : "✔ Ready Up"}</button>
              </div>
            `;
            vsDiv.querySelector("#btn-pvp-ready")?.addEventListener("click", () => {
              const fighterName = requireFighterName();
              if (!fighterName) return;
              pvpNet.send({
                type: "update_player",
                heroName: fighterName,
                heroClass: pvpHeroClass,
                appVersion: GAME_VERSION,
                loadout: pvpLoadout,
                ready: !readyState,
              });
            });
            vsDiv.querySelector("#btn-pvp-start")?.addEventListener("click", () => {
              pvpNet.send({ type: "start_match" });
            });
            vsRowEl.appendChild(vsDiv);
          }
          const pl = rm.players[slot];
          const isMe = slot === pvpNet.mySlot;
          const box = document.createElement("div");
          box.className = `pvp-vs-card ${pl ? (pl.ready ? "ready" : "") : "waiting"}${isMe ? " is-me" : ""}`;
          if (pl) {
            const safeHeroId = ["mage", "gilded", "ranger", "reaver"].includes(pl.heroClass) ? pl.heroClass : "gilded";
            const cls = HERO_CLASSES[safeHeroId] || HERO_CLASSES.gilded;
            const youTag = isMe ? " (You)" : "";
            const verTag = pl.appVersion && pl.appVersion !== "unknown" ? ` · ${escapeHtml(pl.appVersion)}` : "";
            const loadoutIds = Array.isArray(pl.loadout) && pl.loadout.length >= 4
              ? pl.loadout
              : (CLASS_DEFAULT_LOADOUTS[safeHeroId] || DEFAULT_LOADOUT);
            const skillsHtml = isHookRoom
              ? HOOK_WARS_SKILLS_HTML
              : loadoutIds
                  .map((id) => SPELLS.find((sp) => sp.id === id))
                  .filter(Boolean)
                  .map(
                    (sp) =>
                      `<div class="pvp-vs-skill-chip${sp.isUltimate ? " ult" : ""}" title="${escapeHtml(sp.name)}: ${escapeHtml(sp.desc)}"><img src="${sp.icon}" alt="" /><span>${escapeHtml(sp.name)}</span></div>`
                  )
                  .join("");
            box.innerHTML = `
              <div class="pvp-vs-card-top">
                <span class="pvp-slot-tag">${slot === 0 ? "HOST" : isCoopRoom ? "ALLY" : "CHALLENGER"}${youTag}</span>
                <span class="pvp-ready-pill ${pl.ready ? "is-ready" : ""}">${pl.ready ? "READY" : "Not Ready"}</span>
              </div>
              <div class="pvp-room-fighter">
                <canvas id="pvp-vs-sprite-${slot}" class="pvp-vs-sprite" width="44" height="44" data-hero="${isHookRoom ? "reaver_hook" : safeHeroId}" aria-hidden="true"></canvas>
                <div class="pvp-vs-fighter-meta">
                  <strong>${escapeHtml(pl.heroName || (isHookRoom ? "Hook Butcher" : cls.name))}</strong>
                  <span class="pvp-hero-role">${isHookRoom ? "Hook Butcher" : escapeHtml(cls.name)}${verTag}</span>
                </div>
              </div>
              <div class="pvp-vs-skills">${skillsHtml}</div>
              ${isMe && !isHookRoom ? `
              <div class="pvp-vs-card-actions">
                <button type="button" class="btn btn-secondary btn-sm pvp-card-action-btn" data-pvp-action="hero"${pl.ready ? " disabled" : ""}>🛡️ Change Class</button>
                <button type="button" class="btn btn-secondary btn-sm pvp-card-action-btn" data-pvp-action="skills"${pl.ready ? " disabled" : ""}>✨ Change Skills (3+1)</button>
              </div>` : ""}
            `;
            if (isMe) {
              box.querySelector('[data-pvp-action="hero"]')?.addEventListener("click", openHeroPickerFromLobby);
              box.querySelector('[data-pvp-action="skills"]')?.addEventListener("click", openSkillPickerFromLobby);
            }
          } else {
            box.innerHTML = `
              <span class="pvp-slot-tag">${isCoopRoom ? "ALLY" : "CHALLENGER"}</span>
              <strong>${isCoopRoom ? "Waiting for Ally..." : "Waiting for Challenger..."}</strong>
              <span class="pvp-hero-role">${isCoopRoom ? "Share your room or wait for a partner to join" : "Share your room or wait for a rival to join"}</span>
            `;
          }
          vsRowEl.appendChild(box);
        }
      }

      readyState = Boolean(myPl?.ready);
      if (guideOpenBtn) guideOpenBtn.disabled = readyState;
      if (leaveBtn) leaveBtn.disabled = readyState;
      if (loadoutBtn) loadoutBtn.disabled = readyState;
      if (heroNameInput) heroNameInput.disabled = readyState;
      if (roomModeInRoomSelect) roomModeInRoomSelect.disabled = readyState;
      if (roomCoopBossSelect) roomCoopBossSelect.disabled = readyState;
      for (const hBtn of document.querySelectorAll(".pvp-hero-card-btn")) hBtn.disabled = readyState;
      for (const mBtn of document.querySelectorAll(".pvp-room-map-card")) mBtn.disabled = readyState;
      const normV = (v) => String(v || "").replace(/^v\.?/i, "").trim();
      const hasOpp = rm.players.length === 2;
      const versionMismatch = Boolean(
        rm.versionMismatch ||
        (hasOpp && normV(rm.players[0].appVersion) !== normV(rm.players[1].appVersion))
      );
      const allReady = hasOpp && !versionMismatch && rm.players.every((pl) => pl.ready);
      const cdEl = document.getElementById("pvp-lobby-countdown");
      const updGameBtn = document.getElementById("btn-pvp-update-game");
      if (renderPvpUI._cdInterval) {
        clearInterval(renderPvpUI._cdInterval);
        renderPvpUI._cdInterval = null;
      }
      if (updGameBtn) {
        updGameBtn.hidden = !versionMismatch;
        updGameBtn.onclick = () => {
          if (typeof window.__openCheckUpdateModal === "function") {
            window.__openCheckUpdateModal();
          } else {
            document.getElementById("update-dialog")?.showModal();
          }
        };
      }
      if (cdEl) {
        cdEl.style.borderColor = "";
        cdEl.style.color = "";
        cdEl.style.background = "";
        if (versionMismatch) {
          const v0 = rm.players[0]?.appVersion || "unknown";
          const v1 = rm.players[1]?.appVersion || "unknown";
          cdEl.hidden = false;
          cdEl.style.borderColor = "#ef4444";
          cdEl.style.color = "#fecaca";
          cdEl.style.background = "rgba(153, 27, 27, 0.35)";
          cdEl.textContent = `Version didn't match (${v0} vs ${v1}) — Please update the game to play PvP!`;
        } else if (allReady) {
          let sec = Math.max(1, rm.autoStartSec || 3);
          cdEl.hidden = false;
          cdEl.textContent = `All Fighters Ready! Match starting in ${sec}...`;
          renderPvpUI._cdInterval = setInterval(() => {
            if (!dlg.open || !pvpNet.room || pvpNet.room.status !== "lobby") {
              clearInterval(renderPvpUI._cdInterval);
              renderPvpUI._cdInterval = null;
              return;
            }
            sec = Math.max(1, sec - 1);
            cdEl.textContent = sec <= 1 ? "Launching Arena..." : `All Fighters Ready! Match starting in ${sec}...`;
          }, 950);
        } else if (rm.players.length === 2) {
          cdEl.hidden = false;
          cdEl.textContent = `Press Ready Up (${rm.players.filter((x) => x.ready).length}/2 Ready) — Match auto-starts when both are Ready!`;
        } else {
          cdEl.hidden = true;
        }
      }
    }

    if (evt === "error" && pvpNet.lastError && statusEl) {
      statusEl.textContent = pvpNet.lastError;
    }
  }

  const guideOpenBtn = document.getElementById("btn-pvp-guide-open");
  if (guideOpenBtn) {
    guideOpenBtn.onclick = () => document.getElementById("pvp-guide-dialog")?.showModal();
  }

  for (const hBtn of document.querySelectorAll(".pvp-hero-card-btn")) {
    hBtn.onclick = () => {
      pvpHeroClass = hBtn.dataset.pvpHero || "mage";
      pvpLoadout = [...(CLASS_DEFAULT_LOADOUTS[pvpHeroClass] || DEFAULT_LOADOUT)];
      prefs.heroClass = pvpHeroClass;
      prefs.loadout = [...pvpLoadout];
      if (pvpHeroClass === "mage") sfx.magicOrb();
      else if (pvpHeroClass === "ranger") sfx.arrow();
      else sfx.slash();
      renderLobbyCharacterSetup();
      if (pvpNet.room) {
        pvpNet.send({
          type: "update_player",
          heroName: getFighterName(),
          heroClass: pvpHeroClass,
          appVersion: GAME_VERSION,
          loadout: pvpLoadout,
          ready: false,
        });
      }
    };
  }
  if (heroNameInput) {
    heroNameInput.oninput = () => {
      const val = getFighterName();
      syncHeroNameHighlight();
      try { localStorage.setItem(PVP_NAME_KEY, val); } catch {}
      if (val && roomErrorEl && roomErrorEl.textContent.includes("Fighter Name")) {
        roomErrorEl.hidden = true;
      }
      if (val && statusEl && statusEl.textContent.includes("Fighter Name")) {
        statusEl.hidden = true;
      }
    };
    heroNameInput.onchange = () => {
      const val = getFighterName();
      if (pvpNet.room && val) {
        pvpNet.send({
          type: "update_player",
          heroName: val,
          heroClass: pvpHeroClass,
          appVersion: GAME_VERSION,
          loadout: pvpLoadout,
        });
      }
    };
  }

  const connectForMode = (mode, customUrl = null) => {
    if (mode === "lan") {
      const target = normalizeWsUrl(customUrl ?? (lanUrlInput?.value || getSavedLanUrl()), { defaultLan: true });
      if (lanUrlInput && target) lanUrlInput.value = extractHostDisplay(target);
      if (target) setSavedLanUrl(target);
      pvpNet.connect(target);
    } else {
      const target = normalizeWsUrl(customUrl ?? DEFAULT_PVP_SERVER_URL, { defaultLan: false });
      pvpNet.connect(target);
    }
  };

  if (viewJoinBtn) {
    viewJoinBtn.onclick = () => {
      if (activeView === "join") return;
      activeView = "join";
      openPvpDialog._activeView = activeView;
      renderPvpUI();
    };
  }
  if (viewCreateBtn) {
    viewCreateBtn.onclick = () => {
      if (activeView === "create") return;
      activeView = "create";
      openPvpDialog._activeView = activeView;
      renderPvpUI();
    };
  }
  if (viewSoloBtn) {
    viewSoloBtn.onclick = () => {
      if (activeView === "solo") return;
      activeView = "solo";
      openPvpDialog._activeView = activeView;
      syncModeAndLanHostUI();
      renderPvpUI();
    };
  }
  if (lanRoleJoinBtn) {
    lanRoleJoinBtn.onclick = () => {
      if (lanRole === "join") return;
      lanRole = "join";
      syncModeAndLanHostUI();
    };
  }
  if (lanRoleHostBtn) {
    lanRoleHostBtn.onclick = () => {
      if (lanRole === "host") return;
      lanRole = "host";
      syncModeAndLanHostUI();
    };
  }
  if (searchLobbyInput) {
    searchLobbyInput.oninput = () => renderPvpUI();
  }
  const launchSoloMode = (starterFn) => {
    const fighterName = getFighterName() || (HERO_CLASSES[pvpHeroClass]?.name || "Challenger");
    if (heroNameInput && !heroNameInput.value.trim()) heroNameInput.value = fighterName;
    try { localStorage.setItem(PVP_NAME_KEY, fighterName); } catch {}
    savePvpPreset();
    const botClass = document.getElementById("pvp-bot-class")?.value || "random";
    const botSkillMode = document.getElementById("pvp-bot-skill-mode")?.value || "random";
    const difficulty = document.getElementById("pvp-bot-difficulty")?.value || "hard";
    const mapId = Number(document.getElementById("pvp-bot-map")?.value || 0);
    starterFn({
      heroName: fighterName,
      heroClass: pvpHeroClass,
      loadout: pvpLoadout,
      botClass,
      botSkillMode,
      difficulty,
      mapId,
    });
  };
  const launchSoloDuel = () => launchSoloMode(startSoloPvpBotMatch);
  const launchSoloSandbox = () => {
    initPvpSandboxControls();
    launchSoloMode(startPvpSandboxMatch);
  };
  document.getElementById("btn-pvp-start-solo")?.addEventListener("click", launchSoloDuel);
  const startSandboxBtn = document.getElementById("btn-pvp-start-sandbox");
  if (startSandboxBtn) startSandboxBtn.onclick = launchSoloSandbox;
  const startHookBotBtn = document.getElementById("btn-pvp-start-hook-bot");
  if (startHookBotBtn) {
    startHookBotBtn.onclick = () => {
      const fighterName = (heroNameInput?.value || "").trim() || getFighterName() || "Hooker";
      try {
        localStorage.setItem(PVP_NAME_KEY, fighterName);
      } catch {}
      keepRoomOnClose = true;
      dlg.close("hook_bot");
      startSoloHookWarsMatch({
        heroName: fighterName,
        hookTimeLimitMin: hookTimeSelect?.value === "kills5" || hookTimeSelect?.value === "kills10" ? hookTimeSelect.value : (Number(hookTimeSelect?.value) || 2),
        hookMapId: hookMapSelect?.value || "random",
        difficulty: document.getElementById("pvp-footer-bot-difficulty")?.value || "hard",
      });
    };
  }
  const startCoopBotBtn = document.getElementById("btn-pvp-start-coop-bot");
  if (startCoopBotBtn) {
    startCoopBotBtn.onclick = () => {
      const fighterName = (heroNameInput?.value || "").trim() || getFighterName() || "Hero";
      try {
        localStorage.setItem(PVP_NAME_KEY, fighterName);
      } catch {}
      keepRoomOnClose = true;
      dlg.close("coop_bot");
      startSoloCoopBotRaid({
        heroName: fighterName,
        heroClass: pvpHeroClass,
        loadout: pvpLoadout,
        coopBossId: coopBossSelect?.value || "gauntlet",
        difficulty: document.getElementById("pvp-footer-bot-difficulty")?.value || "hard",
      });
    };
  }

  if (quickMatchBtn) {
    quickMatchBtn.onclick = () => {
      if (pvpNet.quickMatching) {
        pvpNet.cancelQuickMatch();
        return;
      }
      const fighterName = requireFighterName();
      if (!fighterName) return;
      pvpNet.lastError = "";
      pvpNet.quickMatch({
        mode: hubMode === "hookwars" ? "hookwars" : hubMode === "coop" ? "coop" : "pvp",
        coopBossId: coopBossSelect?.value || "gauntlet",
        hookTimeLimitMin: hookTimeSelect?.value === "kills5" || hookTimeSelect?.value === "kills10" ? hookTimeSelect.value : (Number(hookTimeSelect?.value) || 2),
        hookMapId: hookMapSelect?.value || "river",
        mapId: selectedMapId,
        heroName: fighterName,
        heroClass: pvpHeroClass,
        appVersion: GAME_VERSION,
        loadout: pvpLoadout,
      });
    };
  }
  if (footerCtaBtn) {
    footerCtaBtn.onclick = () => {
      if (activeView === "solo") {
        launchSoloDuel();
      } else if (activeView === "join") {
        activeView = "create";
        openPvpDialog._activeView = activeView;
        renderPvpUI();
      } else {
        createBtn?.click();
      }
    };
  }

  if (modeNetBtn) {
    modeNetBtn.onclick = () => {
      const wasSolo = activeView === "solo";
      if (wasSolo) {
        activeView = "join";
        openPvpDialog._activeView = activeView;
      } else if (activeMode === "network") {
        return;
      }
      const modeChanged = activeMode !== "network";
      activeMode = "network";
      setPvpMode("network");
      if (pvpNet.quickMatching) pvpNet.cancelQuickMatch();
      syncModeAndLanHostUI();
      if (modeChanged || !pvpNet.connected) {
        if (modeChanged) pvpNet.disconnect();
        connectForMode("network");
      }
      renderPvpUI();
    };
  }
  if (modeLanBtn) {
    modeLanBtn.onclick = () => {
      const wasSolo = activeView === "solo";
      if (wasSolo) {
        activeView = "join";
        openPvpDialog._activeView = activeView;
      } else if (activeMode === "lan") {
        return;
      }
      const modeChanged = activeMode !== "lan";
      activeMode = "lan";
      setPvpMode("lan");
      if (pvpNet.quickMatching) pvpNet.cancelQuickMatch();
      syncModeAndLanHostUI();
      if (modeChanged) {
        pvpNet.disconnect();
        if (window.location.protocol === "http:" || getLanStatusObj()?.running) {
          connectForMode("lan");
        }
      } else if (!pvpNet.connected && (window.location.protocol === "http:" || getLanStatusObj()?.running)) {
        connectForMode("lan");
      }
      renderPvpUI();
    };
  }

  connectBtn.onclick = () => connectForMode("network");
  if (cloudPresetBtn) {
    cloudPresetBtn.onclick = () => connectForMode("network", DEFAULT_PVP_SERVER_URL);
  }
  if (lanConnectBtn) {
    lanConnectBtn.onclick = () => connectForMode("lan");
  }
  if (lanLocalBtn) {
    lanLocalBtn.onclick = () => {
      const target = getDefaultLanUrl().startsWith("ws://127.0.0.1") ? "ws://127.0.0.1:8080/ws" : "ws://localhost:8080/ws";
      if (lanUrlInput) lanUrlInput.value = extractHostDisplay(target);
      connectForMode("lan", target);
    };
  }
  if (lanHostBtn) {
    lanHostBtn.onclick = () => {
      if (!window.AndroidApp?.startLanServer) return;
      const st = getLanStatusObj();
      if (st?.running) {
        window.AndroidApp.stopLanServer();
        pvpNet.disconnect();
        syncModeAndLanHostUI();
        renderPvpUI();
        return;
      }
      try {
        const res = JSON.parse(window.AndroidApp.startLanServer());
        if (res?.ok) {
          syncModeAndLanHostUI();
          const selfUrl = res.selfUrl || "ws://127.0.0.1:8080/ws";
          if (lanUrlInput) lanUrlInput.value = extractHostDisplay(res.url || selfUrl);
          setSavedLanUrl(res.url || selfUrl);
          pvpNet.connect(selfUrl);
        } else if (statusEl) {
          statusEl.textContent = res?.error || "Could not start Phone LAN server on port 8080.";
          statusEl.className = "pvp-status-msg error";
        }
      } catch (err) {
        if (statusEl) {
          statusEl.textContent = err?.message || "Failed to launch Phone LAN server.";
          statusEl.className = "pvp-status-msg error";
        }
      }
    };
  }
  if (lanCopyIpBtn) {
    lanCopyIpBtn.onclick = () => {
      const txt = activeLanHostIp || getLanStatusObj()?.ip || "";
      if (!txt) return;
      navigator.clipboard?.writeText(txt).catch(() => {});
      if (statusEl) {
        statusEl.textContent = `Copied LAN IP: ${txt}`;
        statusEl.className = "pvp-status-msg ok";
      }
    };
  }
  if (lanScanBtn) {
    lanScanBtn.onclick = () => {
      if (!window.AndroidApp?.discoverLanHosts || !lanScanResults) return;
      lanScanBtn.disabled = true;
      lanScanBtn.textContent = "Scanning...";
      setTimeout(() => {
        try {
          const found = JSON.parse(window.AndroidApp.discoverLanHosts() || "[]");
          lanScanResults.innerHTML = "";
          if (!found.length) {
            lanScanResults.hidden = false;
            lanScanResults.innerHTML = `<span class="hint-text">No LAN hosts found on Wi-Fi yet. Host on 1 Phone/PC or type their IP manually.</span>`;
          } else {
            lanScanResults.hidden = false;
            for (const h of found) {
              const chip = document.createElement("button");
              chip.type = "button";
              chip.className = "pvp-scan-chip";
              chip.textContent = `${h.name || h.ip} (${h.ip})`;
              chip.addEventListener("click", () => {
                if (lanUrlInput) lanUrlInput.value = extractHostDisplay(h.url || h.ip);
                connectForMode("lan", h.url);
              });
              lanScanResults.appendChild(chip);
            }
          }
        } catch {}
        lanScanBtn.disabled = false;
        lanScanBtn.textContent = "Scan Wi-Fi";
      }, 40);
    };
  }
  const roomNameErrorEl = document.getElementById("pvp-room-name-error");
  if (roomNameInput) {
    roomNameInput.oninput = () => {
      if (roomNameInput.value.trim()) {
        roomNameInput.classList.remove("is-invalid");
        if (roomNameErrorEl) roomNameErrorEl.hidden = true;
      }
    };
  }
  refreshBtn.onclick = () => pvpNet.send({ type: "list_lobbies" });
  createBtn.onclick = () => {
    const fighterName = requireFighterName();
    if (!fighterName) return;
    const roomName = roomNameInput?.value.trim() || "";
    if (!roomName) {
      roomNameInput?.classList.add("is-invalid");
      if (roomNameErrorEl) roomNameErrorEl.hidden = false;
      roomNameInput?.focus();
      return;
    }
    roomNameInput?.classList.remove("is-invalid");
    if (roomNameErrorEl) roomNameErrorEl.hidden = true;
    pvpNet.lastError = "";
    pvpNet.send({
      type: "create_lobby",
      name: roomName,
      mode: hubMode === "hookwars" ? "hookwars" : roomModeSelect?.value === "coop" ? "coop" : "pvp",
      coopBossId: coopBossSelect?.value || "gauntlet",
      hookTimeLimitMin: hookTimeSelect?.value === "kills5" || hookTimeSelect?.value === "kills10" ? hookTimeSelect.value : (Number(hookTimeSelect?.value) || 2),
      hookMapId: hookMapSelect?.value || "river",
      password: roomPassInput?.value || "",
      mapId: selectedMapId,
      heroName: fighterName,
      heroClass: pvpHeroClass,
      appVersion: GAME_VERSION,
      loadout: pvpLoadout,
    });
  };
  if (leaveBtn) leaveBtn.onclick = () => pvpNet.send({ type: "leave_lobby" });
  if (backModesBtn) {
    backModesBtn.onclick = () => {
      if (dlg.open) dlg.close("modes");
      openMultiplayerHubDialog();
    };
  }

  let keepRoomOnClose = false;
  function openHeroPickerFromLobby() {
    keepRoomOnClose = true;
    openPvpDialog._activeView = activeView;
    dlg.close("pick");
    const reopen = () => openPvpDialog();
    openPvpHeroDialog(
      (chosenHero) => {
        pvpHeroClass = chosenHero;
        pvpLoadout = normalizeClassLoadout(chosenHero, prefs.loadouts?.[chosenHero]);
        prefs.heroClass = pvpHeroClass;
        prefs.loadout = [...pvpLoadout];
        if (prefs.loadouts) prefs.loadouts[chosenHero] = [...pvpLoadout];
        savePvpPreset();
        if (pvpNet.room) {
          pvpNet.send({
            type: "update_player",
            heroName: getFighterName(),
            heroClass: pvpHeroClass,
            appVersion: GAME_VERSION,
            loadout: pvpLoadout,
            ready: false,
          });
        }
        reopen();
      },
      reopen,
      pvpHeroClass
    );
  }
  function openSkillPickerFromLobby() {
    keepRoomOnClose = true;
    openPvpDialog._activeView = activeView;
    dlg.close("pick");
    const reopen = () => openPvpDialog();
    openPvpLoadoutDialog(
      (chosenLoadout) => {
        pvpLoadout = normalizeClassLoadout(pvpHeroClass, chosenLoadout);
        prefs.loadout = [...pvpLoadout];
        if (prefs.loadouts) prefs.loadouts[pvpHeroClass] = [...pvpLoadout];
        savePvpPreset();
        if (pvpNet.room) {
          pvpNet.send({
            type: "update_player",
            heroName: getFighterName(),
            heroClass: pvpHeroClass,
            appVersion: GAME_VERSION,
            loadout: pvpLoadout,
            ready: false,
          });
        }
        reopen();
      },
      reopen,
      pvpLoadout,
      pvpHeroClass
    );
  }
  const presetHeroBtn = document.getElementById("btn-pvp-preset-hero");
  const presetSkillsBtn = document.getElementById("btn-pvp-preset-skills");
  const soloHeroBtn = document.getElementById("btn-pvp-solo-hero");
  const soloSkillsBtn = document.getElementById("btn-pvp-solo-skills");
  if (presetHeroBtn) presetHeroBtn.onclick = openHeroPickerFromLobby;
  if (presetSkillsBtn) presetSkillsBtn.onclick = openSkillPickerFromLobby;
  if (soloHeroBtn) soloHeroBtn.onclick = openHeroPickerFromLobby;
  if (soloSkillsBtn) soloSkillsBtn.onclick = openSkillPickerFromLobby;
  if (loadoutBtn) loadoutBtn.onclick = openSkillPickerFromLobby;

  pvpHooks.onLobbyStateChange = renderPvpUI;
  syncModeAndLanHostUI();
  renderMapPicker();
  renderSoloMapPicker();
  renderLobbyCharacterSetup();
  renderPvpUI();
  if (previewRafId) cancelAnimationFrame(previewRafId);
  previewRafId = requestAnimationFrame(tickHeroPreviews);
  if (dlg._pvpCloseHandler) {
    dlg.removeEventListener("close", dlg._pvpCloseHandler);
  }
  dlg._pvpCloseHandler = () => {
    if (previewRafId) {
      cancelAnimationFrame(previewRafId);
      previewRafId = 0;
    }
    if (!keepRoomOnClose && pvpNet.quickMatching) {
      pvpNet.cancelQuickMatch();
    }
    if (!keepRoomOnClose && !runtime.state?.isPvp && pvpNet.connected && pvpNet.room) {
      pvpNet.send({ type: "leave_lobby" });
    }
  };
  dlg.addEventListener("close", dlg._pvpCloseHandler, { once: true });

  if (activeView !== "solo" && hubMode !== "solo") {
    if (!pvpNet.connected && !pvpNet.connecting && !pvpNet.waking) {
      if (activeMode === "network") {
        connectForMode("network");
      } else if (activeMode === "lan" && (window.location.protocol === "http:" || getLanStatusObj()?.running)) {
        connectForMode("lan");
      }
    } else if (pvpNet.connected) {
      pvpNet.send({ type: "list_lobbies" });
    }
  }

  if (!dlg.open) dlg.showModal();
}


export function openPvpHeroDialog(onSelect, onBack, currentHeroClass = "mage") {
  const dlg = document.getElementById("pvp-hero-dialog");
  if (!dlg) return;

  const cancelBtn = document.getElementById("btn-pvp-hero-cancel");
  const confirmBtn = document.getElementById("btn-pvp-hero-confirm");
  const prevBtn = document.getElementById("btn-pvp-hero-prev");
  const nextBtn = document.getElementById("btn-pvp-hero-next");
  const cards = Array.from(dlg.querySelectorAll(".hero-class-card"));
  const heroOrder = ["mage", "gilded", "ranger", "reaver"];

  let selectedHero = heroOrder.includes(currentHeroClass) ? currentHeroClass : "mage";
  const attackFlash = { mage: 0, gilded: 0, ranger: 0, reaver: 0 };
  let frame = 0;
  let lastTick = performance.now();
  let rafId = 0;
  let handled = false;

  const stopAnim = () => {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  };

  const playHeroSfx = (heroId) => {
    if (heroId === "mage") sfx.magicOrb();
    else if (heroId === "ranger") sfx.arrow();
    else sfx.slash();
  };

  const confirmHero = (heroId) => {
    handled = true;
    stopAnim();
    playHeroSfx(heroId);
    dlg.close("select");
    onSelect(heroId);
  };

  const updateSelection = () => {
    const centerIdx = Math.max(0, heroOrder.indexOf(selectedHero));
    cards.forEach((btn) => {
      const id = btn.dataset.pvpHero || "mage";
      const idx = heroOrder.indexOf(id);
      btn.dataset.offset = String(idx - centerIdx);
      btn.classList.toggle("selected", selectedHero === id);
    });
  };

  const focusHero = (id) => {
    selectedHero = id;
    attackFlash[id] = 5;
    frame = 0;
    playHeroSfx(id);
    updateSelection();
  };

  cards.forEach((btn) => {
    const heroId = btn.dataset.pvpHero || "mage";
    btn.onclick = () => {
      if (selectedHero === heroId) {
        confirmHero(heroId);
      } else {
        focusHero(heroId);
      }
    };
  });

  if (prevBtn) {
    prevBtn.onclick = () => {
      const idx = heroOrder.indexOf(selectedHero);
      focusHero(heroOrder[(idx - 1 + heroOrder.length) % heroOrder.length]);
    };
  }
  if (nextBtn) {
    nextBtn.onclick = () => {
      const idx = heroOrder.indexOf(selectedHero);
      focusHero(heroOrder[(idx + 1) % heroOrder.length]);
    };
  }
  if (confirmBtn) confirmBtn.onclick = () => confirmHero(selectedHero);

  const tickModalPreviews = (now) => {
    if (!dlg.open) {
      rafId = 0;
      return;
    }
    if (now - lastTick >= 110) {
      lastTick = now;
      frame = (frame + 1) % 24;
      for (const key of heroOrder) {
        if (attackFlash[key] > 0) attackFlash[key] -= 1;
      }
    }
    for (const prefix of heroOrder) {
      const cvs = document.getElementById(`pvp-hero-preview-${prefix}`);
      const ctx = cvs?.getContext("2d");
      if (!ctx) continue;
      const isSel = selectedHero === prefix;
      ctx.clearRect(0, 0, cvs.width, cvs.height);
      ctx.imageSmoothingEnabled = false;
      if (isSel) {
        ctx.save();
        ctx.strokeStyle = `rgba(250, 204, 21, ${0.55 + Math.sin(now * 0.008) * 0.25})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(36, 40, 28, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      let sheet = runtime.assets[`${prefix}_idle`];
      if (attackFlash[prefix] > 0) sheet = runtime.assets[`${prefix}_attack`] || sheet;
      else if (isSel) sheet = runtime.assets[`${prefix}_walk`] || sheet;
      if (sheet) drawSheetFrame(ctx, sheet, frame, 4, 4, 64, 64);
    }
    rafId = requestAnimationFrame(tickModalPreviews);
  };

  if (cancelBtn) {
    cancelBtn.onclick = () => {
      handled = true;
      stopAnim();
      dlg.close("cancel");
      if (onBack) onBack();
    };
  }

  dlg.oncancel = (e) => {
    e.preventDefault();
    handled = true;
    stopAnim();
    dlg.close("cancel");
    if (onBack) onBack();
  };

  dlg.onclose = () => {
    stopAnim();
    if (!handled && onBack) onBack();
  };

  updateSelection();
  if (!dlg.open) dlg.showModal();
  rafId = requestAnimationFrame(tickModalPreviews);
}

export function openPvpLoadoutDialog(onConfirm, onBack, initialLoadout = null, heroClass = "mage") {
  const dlg = document.getElementById("pvp-loadout-dialog");
  if (!dlg) return;

  const colsEl = document.getElementById("pvp-loadout-columns");
  const heroPillEl = document.getElementById("pvp-loadout-hero-pill");
  const confirmBtn = document.getElementById("btn-pvp-loadout-confirm");
  const cancelBtn = document.getElementById("btn-pvp-loadout-cancel");

  const resolvedClass = heroClass === "paladin" ? "gilded" : (heroClass || "mage");
  const clsInfo = HERO_CLASSES[resolvedClass] || HERO_CLASSES.mage;
  if (heroPillEl) heroPillEl.textContent = clsInfo.name;

  const classSpells = SPELLS.filter((s) => !s.legacy && s.heroClass === resolvedClass);
  const slotPools = [1, 2, 3, 4].map((slotNum) => classSpells.filter((s) => s.slot === slotNum));
  const defaults = CLASS_DEFAULT_LOADOUTS[resolvedClass] || DEFAULT_LOADOUT;
  const slotLabels = ["1st Skill", "2nd Skill", "3rd Skill", "Ultimate"];

  const selectedSlots = slotPools.map((pool, idx) => {
    const fromInit = Array.isArray(initialLoadout)
      ? pool.find((sp) => sp.id === initialLoadout[idx] || initialLoadout.includes(sp.id))
      : null;
    if (fromInit) return fromInit.id;
    const fromDef = pool.find((sp) => sp.id === defaults[idx]);
    return (fromDef || pool[0])?.id || null;
  });

  let handled = false;

  const formatPvpSpellDesc = (raw) =>
    String(raw || "")
      .replace(/^ULTIMATE\s*\[[^\]]+\]\s*(?:\([^)]*\))?:\s*/i, "")
      .replace(/^\[[^\]]+\]\s*/i, "")
      .replace(/\s*\(Lv\s*[\d,\s]+\)/gi, "")
      .replace(/\s{2,}/g, " ")
      .replace(/\s+\./g, ".")
      .trim();

  function renderColumns() {
    if (!colsEl) return;
    colsEl.innerHTML = "";
    colsEl.className = "pvp-loadout-columns";
    const readyCount = selectedSlots.filter(Boolean).length;
    if (confirmBtn) {
      confirmBtn.disabled = readyCount !== 4;
      confirmBtn.textContent = `Save Skills (${readyCount}/4)`;
    }

    slotPools.forEach((pool, idx) => {
      const isUlt = idx === 3;
      const col = document.createElement("div");
      col.className = `pvp-skill-col${isUlt ? " is-ult" : ""}`;

      const pickedSpell = pool.find((sp) => sp.id === selectedSlots[idx]) || pool[0];
      const slotBox = document.createElement("div");
      slotBox.className = "pvp-skill-slot-box";
      slotBox.innerHTML = `
        <span class="pvp-skill-slot-tag">${slotLabels[idx]}</span>
        <div class="pvp-skill-slot-picked">
          ${pickedSpell ? `<img src="${pickedSpell.icon}" alt="" /><strong>${escapeHtml(pickedSpell.name)}</strong>` : "<strong>Select 1</strong>"}
        </div>
      `;

      const opts = document.createElement("div");
      opts.className = "pvp-skill-options";
      for (const sp of pool) {
        const isSel = selectedSlots[idx] === sp.id;
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = `pvp-skill-option-card${isSel ? " selected" : ""}`;
        btn.innerHTML = `
          <div class="pvp-skill-opt-head">
            <img src="${sp.icon}" alt="" />
            <div class="pvp-skill-opt-title">
              <strong>${escapeHtml(sp.name)}</strong>
              <span>${isUlt ? "ULTIMATE · " : ""}${sp.mpCost} MP</span>
            </div>
          </div>
          <div class="pvp-skill-opt-desc">${escapeHtml(formatPvpSpellDesc(sp.desc))}</div>
        `;
        btn.addEventListener("click", () => {
          selectedSlots[idx] = sp.id;
          sfx.uiClick?.();
          renderColumns();
        });
        opts.appendChild(btn);
      }

      col.append(slotBox, opts);
      colsEl.appendChild(col);
    });
  }

  if (confirmBtn) {
    confirmBtn.onclick = () => {
      if (selectedSlots.some((id) => !id)) return;
      handled = true;
      dlg.close("confirm");
      onConfirm([...selectedSlots]);
    };
  }
  if (cancelBtn) {
    cancelBtn.onclick = () => {
      handled = true;
      dlg.close("cancel");
      if (onBack) onBack();
    };
  }
  dlg.oncancel = (e) => {
    e.preventDefault();
    handled = true;
    dlg.close("cancel");
    if (onBack) onBack();
  };
  dlg.onclose = () => {
    if (!handled && onBack) onBack();
  };

  renderColumns();
  mountLoadoutPresetStrip(
    document.getElementById("pvp-loadout-preset-strip"),
    resolvedClass,
    () => selectedSlots,
    (loaded) => {
      slotPools.forEach((pool, idx) => {
        const match = pool.find((sp) => sp.id === loaded[idx] || loaded.includes(sp.id));
        if (match) selectedSlots[idx] = match.id;
      });
      renderColumns();
    }
  );
  if (!dlg.open) dlg.showModal();
}

function initPvpSandboxControls() {
  const bar = document.getElementById("pvp-sandbox-bar");
  if (!bar || bar.dataset.bound === "1") return;
  bar.dataset.bound = "1";
  bar.querySelectorAll("[data-sb-hero]").forEach((btn) => {
    btn.addEventListener("click", () => {
      sfx.uiClick?.();
      switchPvpSandboxClass(btn.dataset.sbHero);
    });
  });
  document.getElementById("btn-sb-skills")?.addEventListener("click", () => {
    const p = runtime.state?.player;
    if (!p) return;
    sfx.uiClick?.();
    openPvpLoadoutDialog(
      (nextLoadout) => updatePvpSandboxLoadout(nextLoadout),
      null,
      p.loadout,
      p.heroClass
    );
  });
  document.getElementById("btn-sb-nocd")?.addEventListener("click", () => {
    sfx.uiClick?.();
    togglePvpSandboxNoCd();
  });
  document.getElementById("btn-sb-bot")?.addEventListener("click", () => {
    sfx.uiClick?.();
    togglePvpSandboxBot();
  });
  document.getElementById("btn-sb-reset")?.addEventListener("click", () => {
    sfx.uiClick?.();
    resetPvpSandbox();
  });
}

pvpHooks.openPvpDialog = openPvpDialog;
pvpHooks.openLoadoutDialog = openPvpLoadoutDialog;
