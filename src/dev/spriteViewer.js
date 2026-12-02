import { ASSET_MANIFEST, drawSheetFrame } from "../core/assets.js";
import {
  PROJ_SHEET_MAP,
  REAVER_CRIMSON_FILTER,
  REAVER_TINTED_VFX_KEYS,
  VFX_SHEET_META,
} from "../render/vfxMeta.js";

const TILE_SIZE = 32;
const HERO_DRAW_SIZE = 40;
const BOSS_DRAW_SIZE = TILE_SIZE + 22; // 54

const imageCache = new Map();
const pendingLoads = new Map();

function loadAssetByKey(key) {
  const src = ASSET_MANIFEST[key];
  if (!src) return Promise.resolve(null);
  if (imageCache.has(key)) return Promise.resolve(imageCache.get(key));
  if (pendingLoads.has(key)) return pendingLoads.get(key);

  const p = new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      imageCache.set(key, img);
      pendingLoads.delete(key);
      resolve(img);
    };
    img.onerror = () => {
      imageCache.delete(key);
      pendingLoads.delete(key);
      resolve(null);
    };
    img.src = src;
  });
  pendingLoads.set(key, p);
  return p;
}

function drawGridVfxFrame(ctx, sheet, meta, frameIdx, dx, dy, dw, dh) {
  if (!sheet || !meta) return;
  const f = ((frameIdx % meta.frames) + meta.frames) % meta.frames;
  const col = f % meta.cols;
  const row = Math.floor(f / meta.cols);
  ctx.drawImage(sheet, col * meta.fw, row * meta.fh, meta.fw, meta.fh, dx, dy, dw, dh);
}

function buildCatalog() {
  const coveredKeys = new Set();
  const entries = [];

  const addEntry = (entry) => {
    for (const st of entry.states || []) {
      if (st.key) coveredKeys.add(st.key);
    }
    if (entry.key) coveredKeys.add(entry.key);
    entries.push(entry);
  };

  // 1. Heroes & NPCs
  addEntry({
    id: "hero_gilded",
    name: "Gilded Knight",
    category: "heroes",
    subtitle: "Hero · 40px",
    kind: "entity",
    drawSize: HERO_DRAW_SIZE,
    defaultFps: 10,
    states: [
      { label: "Idle", key: "gilded_idle" },
      { label: "Walk", key: "gilded_walk" },
      { label: "Attack", key: "gilded_attack" },
      { label: "Dash", key: "gilded_dash" },
    ],
  });

  addEntry({
    id: "hero_mage",
    name: "Arcane Archmage",
    category: "heroes",
    subtitle: "Hero · 40px",
    kind: "entity",
    drawSize: HERO_DRAW_SIZE,
    defaultFps: 10,
    states: [
      { label: "Idle", key: "mage_idle" },
      { label: "Walk", key: "mage_walk" },
      { label: "Attack", key: "mage_attack" },
      { label: "Cast", key: "mage_cast" },
      { label: "Dash", key: "mage_dash" },
    ],
  });

  addEntry({
    id: "hero_ranger",
    name: "Sylvan Ranger",
    category: "heroes",
    subtitle: "Hero · 40px",
    kind: "entity",
    drawSize: HERO_DRAW_SIZE,
    defaultFps: 10,
    states: [
      { label: "Idle", key: "ranger_idle" },
      { label: "Walk", key: "ranger_walk" },
      { label: "Attack", key: "ranger_attack" },
    ],
  });

  addEntry({
    id: "hero_reaver",
    name: "Crimson Reaver",
    category: "heroes",
    subtitle: "Hero · 40px · Composite Overlays",
    kind: "entity",
    isReaver: true,
    drawSize: HERO_DRAW_SIZE,
    defaultFps: 10,
    states: [
      { label: "Idle", key: "reaver_idle" },
      { label: "Walk", key: "reaver_walk" },
      { label: "Attack", key: "reaver_attack" },
      { label: "Dash", key: "reaver_dash" },
    ],
  });

  addEntry({
    id: "hero_paladin",
    name: "Paladin Knight",
    category: "heroes",
    subtitle: "Character Sheet · 40px",
    kind: "entity",
    drawSize: HERO_DRAW_SIZE,
    defaultFps: 10,
    states: [
      { label: "Idle", key: "paladin_idle" },
      { label: "Walk", key: "paladin_walk" },
      { label: "Attack", key: "paladin_attack" },
      { label: "Hurt", key: "paladin_hurt" },
      { label: "Death", key: "paladin_death" },
    ],
  });

  for (const npc of [
    { id: "npc_monk", name: "Happy Monk", key: "monk_idle" },
    { id: "npc_rogue", name: "Red-Cloaked Rogue", key: "rogue_idle" },
    { id: "npc_robot", name: "Clockwork Automaton NPC", key: "robot_idle" },
    { id: "npc_pirate", name: "Tiny Pirate NPC", key: "pirate_idle" },
  ]) {
    addEntry({
      id: npc.id,
      name: npc.name,
      category: "heroes",
      subtitle: "NPC · 40px",
      kind: "entity",
      drawSize: HERO_DRAW_SIZE,
      defaultFps: 8,
      states: [{ label: "Idle", key: npc.key }],
    });
  }

  // 2. Enemies & Bosses (matching src/data/enemies.ts & renderer.js)
  addEntry({
    id: "enemy_slime",
    name: "Mire Slime",
    category: "enemies",
    subtitle: "Enemy · Static Squash",
    kind: "static_enemy",
    drawSize: TILE_SIZE,
    animMode: "slime",
    defaultFps: 10,
    states: [{ label: "Idle", key: "slime" }],
  });

  addEntry({
    id: "enemy_bat",
    name: "Crypt Bat",
    category: "enemies",
    subtitle: "Enemy · Static Hover",
    kind: "static_enemy",
    drawSize: TILE_SIZE,
    animMode: "bat",
    defaultFps: 10,
    states: [{ label: "Fly", key: "bat" }],
  });

  addEntry({
    id: "enemy_skeleton",
    name: "Risen Guard (Skeleton)",
    category: "enemies",
    subtitle: "Enemy · Static Bob",
    kind: "static_enemy",
    drawSize: TILE_SIZE,
    animMode: "bob",
    defaultFps: 10,
    states: [{ label: "Idle", key: "skeleton" }],
  });

  addEntry({
    id: "enemy_goblin_slinger",
    name: "Goblin Slinger",
    category: "enemies",
    subtitle: "Act I Ranged · 32px",
    kind: "entity",
    drawSize: TILE_SIZE,
    defaultFps: 10,
    states: [
      { label: "Idle", key: "goblin_slinger" },
      { label: "Walk", key: "goblin_slinger_walk" },
      { label: "Attack", key: "goblin_slinger_attack" },
    ],
  });

  addEntry({
    id: "enemy_orc",
    name: "Orc Marauder",
    category: "enemies",
    subtitle: "Enemy · drawScale 1.55",
    kind: "entity",
    drawSize: TILE_SIZE,
    drawScale: 1.55,
    defaultFps: 10,
    states: [
      { label: "Idle", key: "orc_idle" },
      { label: "Walk", key: "orc_walk" },
      { label: "Attack", key: "orc_attack" },
      { label: "Hurt", key: "orc_hurt" },
    ],
  });

  addEntry({
    id: "enemy_clockwork_sentinel",
    name: "Clockwork Sentinel",
    category: "enemies",
    subtitle: "Act II Shielded · 32px",
    kind: "entity",
    drawSize: TILE_SIZE,
    hasShieldArc: true,
    defaultFps: 10,
    states: [
      { label: "Idle", key: "clockwork_sentinel" },
      { label: "Walk", key: "clockwork_sentinel_walk" },
      { label: "Attack", key: "clockwork_sentinel_attack" },
    ],
  });

  addEntry({
    id: "enemy_void_acolyte",
    name: "Void Acolyte",
    category: "enemies",
    subtitle: "Act III Cultist · 32px",
    kind: "entity",
    drawSize: TILE_SIZE,
    defaultFps: 10,
    states: [
      { label: "Idle", key: "void_acolyte" },
      { label: "Walk", key: "void_acolyte_walk" },
      { label: "Attack", key: "void_acolyte_attack" },
    ],
  });

  addEntry({
    id: "boss_royal_goblin",
    name: "King Grak, Goblin Usurper",
    category: "enemies",
    subtitle: "Act I Boss · 54px",
    kind: "entity",
    drawSize: BOSS_DRAW_SIZE,
    isBoss: true,
    defaultFps: 10,
    states: [
      { label: "Idle", key: "goblin_idle" },
      { label: "Walk", key: "goblin_walk" },
      { label: "Attack", key: "goblin_attack" },
    ],
  });

  addEntry({
    id: "boss_foundry_executioner",
    name: "Kaelen, Foundry Executioner",
    category: "enemies",
    subtitle: "Act II Boss · 120×80 · 2.15x",
    kind: "entity",
    drawSize: BOSS_DRAW_SIZE,
    sheetFw: 120,
    sheetFh: 80,
    drawScale: 2.15,
    sheetYOffset: 16,
    isBoss: true,
    defaultFps: 10,
    states: [
      { label: "Idle", key: "boss_act2_idle" },
      { label: "Walk", key: "boss_act2_walk" },
      { label: "Attack", key: "boss_act2_attack" },
      { label: "Combo", key: "boss_act2_combo" },
      { label: "Dash", key: "boss_act2_dash" },
    ],
  });

  addEntry({
    id: "boss_void_king",
    name: "Malakor, the Hollow King",
    category: "enemies",
    subtitle: "Act III Boss · 54px",
    kind: "entity",
    drawSize: BOSS_DRAW_SIZE,
    isBoss: true,
    defaultFps: 10,
    states: [
      { label: "Idle", key: "void_king" },
      { label: "Walk", key: "void_king_walk" },
      { label: "Attack", key: "void_king_attack" },
      { label: "Channel", key: "void_king_channel" },
      { label: "Dash", key: "void_king_dash" },
    ],
  });

  // 3. Spell & Combat VFX (VFX_SHEET_META + PROJ_SHEET_MAP + single-frame/sequence VFX)
  for (const [key, meta] of Object.entries(VFX_SHEET_META)) {
    if (!ASSET_MANIFEST[key]) continue;
    addEntry({
      id: `vfx_${key}`,
      name: key,
      category: "vfx",
      subtitle: `${meta.fw}×${meta.fh} · ${meta.frames}f`,
      kind: "vfx_grid",
      meta,
      defaultTint: REAVER_TINTED_VFX_KEYS.has(key) ? REAVER_CRIMSON_FILTER : null,
      defaultFps: 16,
      states: [{ label: "Play", key }],
    });
  }

  for (const [projId, proj] of Object.entries(PROJ_SHEET_MAP)) {
    const meta = VFX_SHEET_META[proj.key];
    if (!meta || !ASSET_MANIFEST[proj.key]) continue;
    entries.push({
      id: `proj_${projId}`,
      name: `Projectile: ${projId}`,
      category: "vfx",
      subtitle: `In-Game ${proj.dw}×${proj.dh} · ${proj.key}`,
      kind: "vfx_grid",
      meta,
      drawW: proj.dw,
      drawH: proj.dh,
      defaultTint: proj.filter || null,
      defaultFps: 16,
      states: [{ label: "Flight", key: proj.key }],
    });
  }

  // Multi-stage sequence & static VFX in ASSET_MANIFEST
  addEntry({
    id: "vfx_seq_spike_trap",
    name: "Spike Trap (4-Stage)",
    category: "vfx",
    subtitle: "Prop Trap Sequence",
    kind: "static_sprite",
    drawSize: 32,
    defaultFps: 4,
    states: [
      { label: "Retracted", key: "spike_trap_retracted" },
      { label: "Warning", key: "spike_trap_warning" },
      { label: "Extended", key: "spike_trap_extended" },
      { label: "Retracting", key: "spike_trap_retracting" },
    ],
  });

  addEntry({
    id: "vfx_seq_charging_sword",
    name: "Charging Sword Aura",
    category: "vfx",
    subtitle: "Knight Charge Stages",
    kind: "static_sprite",
    drawSize: 48,
    defaultFps: 6,
    states: [
      { label: "Stage 1", key: "charging_sword_stage1" },
      { label: "Stage 2", key: "charging_sword_stage2" },
      { label: "Max", key: "charging_sword_max" },
      { label: "Ground Sigil", key: "charging_ground_sigil" },
    ],
  });

  addEntry({
    id: "vfx_seq_skyfall",
    name: "Skyfall Judgment Stages",
    category: "vfx",
    subtitle: "Knight Ultimate",
    kind: "static_sprite",
    drawSize: 72,
    defaultFps: 6,
    states: [
      { label: "Reticle", key: "vfx_skyfall_reticle" },
      { label: "Stage 1", key: "vfx_skyfall_stage1" },
      { label: "Stage 2", key: "vfx_skyfall_stage2" },
      { label: "Stage 3", key: "vfx_skyfall_stage3" },
      { label: "Impact", key: "vfx_skyfall_impact" },
    ],
  });

  addEntry({
    id: "vfx_seq_arrow_storm",
    name: "Arrow Storm Stages",
    category: "vfx",
    subtitle: "Ranger Ultimate",
    kind: "static_sprite",
    drawSize: 72,
    defaultFps: 6,
    states: [
      { label: "Reticle", key: "vfx_arrow_storm_reticle" },
      { label: "Volley", key: "vfx_arrow_storm_volley" },
      { label: "Impact", key: "vfx_arrow_storm_impact" },
    ],
  });

  addEntry({
    id: "vfx_seq_melee_slash",
    name: "Melee Slash Frames",
    category: "vfx",
    subtitle: "Weapon Arcs",
    kind: "static_sprite",
    drawSize: 56,
    defaultFps: 8,
    states: [
      { label: "Frame 1", key: "melee_slash_frame1" },
      { label: "Gold", key: "melee_slash_gold" },
      { label: "Frame 3", key: "melee_slash_frame3" },
      { label: "Steel Cyan", key: "melee_slash_steel_cyan" },
    ],
  });

  // 4. Tiles & Props
  const propDefs = [
    { id: "prop_chest", name: "Treasure Chest", states: [{ label: "Closed", key: "chest_closed" }, { label: "Open", key: "chest_open" }] },
    { id: "prop_door", name: "Dungeon Door", states: [{ label: "Closed", key: "door_closed" }, { label: "Open", key: "door_open" }, { label: "Boss Locked", key: "door_locked" }] },
    { id: "prop_crate", name: "Wooden Crate", states: [{ label: "Intact", key: "crate_intact" }, { label: "Damaged", key: "crate_damaged" }] },
    { id: "prop_barrel", name: "Barrel", states: [{ label: "Barrel", key: "barrel" }] },
    { id: "prop_torch", name: "Torch Stand", hasTorchGlow: true, states: [{ label: "Lit", key: "torch_stand" }] },
    { id: "prop_well", name: "Stone Well", states: [{ label: "Well", key: "stone_well" }] },
    { id: "prop_urn", name: "Ancient Urn", states: [{ label: "Urn", key: "urn" }] },
    { id: "prop_shrine", name: "Dungeon Shrines", states: [{ label: "Magic", key: "shrine_magic" }, { label: "Aegis", key: "shrine_aegis" }, { label: "Blood", key: "shrine_blood" }, { label: "Depleted", key: "shrine_depleted" }] },
    { id: "prop_anvil", name: "Anvil Forge", states: [{ label: "Anvil", key: "anvil_forge" }] },
    { id: "prop_stairs", name: "Exit Stairs", states: [{ label: "Dungeon", key: "exit_stairs" }, { label: "Act IV", key: "exit_stairs_act4" }] },
    { id: "tile_dungeon", name: "Tileset: Dungeon Catacombs", isTileset: true, states: [{ label: "Sheet", key: "dungeon_tiles" }] },
    { id: "tile_act4", name: "Tileset: Act IV Mirror", isTileset: true, states: [{ label: "Mirror", key: "act4_tiles" }, { label: "Fire Knight", key: "act4_fire_knight" }, { label: "Green Sylvan", key: "act4_green_sylvan" }, { label: "Purple Arcane", key: "act4_purple_arcane" }] },
  ];

  for (const p of propDefs) {
    addEntry({
      id: p.id,
      name: p.name,
      category: "props",
      subtitle: p.isTileset ? "Tileset Sheet" : "Prop · 32px",
      kind: "static_sprite",
      drawSize: p.isTileset ? 192 : TILE_SIZE,
      hasTorchGlow: Boolean(p.hasTorchGlow),
      defaultFps: 8,
      states: p.states,
    });
  }

  // 5. Remaining raw manifest keys -> items or vfx
  for (const [key, src] of Object.entries(ASSET_MANIFEST)) {
    if (coveredKeys.has(key)) continue;
    const isVfx = key.startsWith("vfx_") || src.includes("/vfx");
    const shortName = key.includes("/") ? key.split("/").pop() : key;
    addEntry({
      id: `raw_${key}`,
      name: shortName,
      category: isVfx ? "vfx" : "items",
      subtitle: key.includes("/") ? src.split("/").slice(-2, -1)[0] : "Asset",
      kind: "static_sprite",
      drawSize: isVfx ? 48 : 32,
      defaultFps: 10,
      states: [{ label: "Sprite", key }],
    });
  }

  return entries;
}

const CATALOG = buildCatalog();

const state = {
  category: "all",
  search: "",
  selectedEntry: CATALOG[0],
  stateIndex: 0,
  bgMode: "dungeon",
  zoom: 3,
  panX: 0,
  panY: 0,
  playing: true,
  loop: true,
  fps: 10,
  frameIdx: 0,
  frameAccum: 0,
  flipX: false,
  aimDeg: 0,
  showShadow: true,
  showTorch: true,
  showGrid: true,
  applyCrimsonTint: true,
  reaverShroud: false,
  reaverEclipse: false,
  reaverGlow: false,
  sentinelShield: false,
  lastTs: 0,
};

const els = {
  list: document.getElementById("asset-list"),
  search: document.getElementById("search-input"),
  tabs: document.getElementById("category-tabs"),
  canvas: document.getElementById("preview-canvas"),
  sheetCanvas: document.getElementById("sheet-canvas"),
  title: document.getElementById("selected-title"),
  subtitle: document.getElementById("selected-subtitle"),
  statePills: document.getElementById("state-pills"),
  contextToggles: document.getElementById("context-toggles"),
  playBtn: document.getElementById("btn-play"),
  prevBtn: document.getElementById("btn-prev"),
  nextBtn: document.getElementById("btn-next"),
  scrubber: document.getElementById("frame-scrubber"),
  frameLabel: document.getElementById("frame-label"),
  fpsRange: document.getElementById("fps-range"),
  fpsLabel: document.getElementById("fps-label"),
  loopChk: document.getElementById("chk-loop"),
  bgSelect: document.getElementById("bg-select"),
  zoomSelect: document.getElementById("zoom-select"),
  resetPanBtn: document.getElementById("btn-reset-pan"),
  shadowChk: document.getElementById("chk-shadow"),
  torchChk: document.getElementById("chk-torch"),
  gridChk: document.getElementById("chk-grid"),
  flipChk: document.getElementById("chk-flip"),
  aimRange: document.getElementById("aim-range"),
  aimLabel: document.getElementById("aim-label"),
  metaKey: document.getElementById("meta-key"),
  metaPath: document.getElementById("meta-path"),
  metaImgSize: document.getElementById("meta-img-size"),
  metaFrameSize: document.getElementById("meta-frame-size"),
  metaGrid: document.getElementById("meta-grid"),
  metaFrames: document.getElementById("meta-frames"),
  copyPathBtn: document.getElementById("btn-copy-path"),
  sheetWrap: document.getElementById("sheet-wrap"),
};

const previewCtx = els.canvas.getContext("2d");
const sheetCtx = els.sheetCanvas.getContext("2d");

let cachedTorchGlow = null;
function getTorchGlowCanvas() {
  if (cachedTorchGlow) return cachedTorchGlow;
  const c = document.createElement("canvas");
  c.width = 160;
  c.height = 160;
  const gctx = c.getContext("2d");
  const grad = gctx.createRadialGradient(80, 80, 4, 80, 80, 80);
  grad.addColorStop(0, "rgba(251, 146, 60, 0.36)");
  grad.addColorStop(0.55, "rgba(251, 146, 60, 0.12)");
  grad.addColorStop(1, "rgba(251, 146, 60, 0)");
  gctx.fillStyle = grad;
  gctx.fillRect(0, 0, 160, 160);
  cachedTorchGlow = c;
  return c;
}

function getActiveState() {
  const entry = state.selectedEntry;
  return entry.states[state.stateIndex] || entry.states[0];
}

function getFrameInfo(entry, img) {
  if (!img) {
    return { fw: 0, fh: 0, cols: 1, rows: 1, frames: 1 };
  }
  if (entry.kind === "vfx_grid" && entry.meta) {
    const m = entry.meta;
    const rows = Math.max(1, Math.ceil(m.frames / m.cols));
    return { fw: m.fw, fh: m.fh, cols: m.cols, rows, frames: m.frames };
  }
  if (entry.kind === "entity") {
    const fw = entry.sheetFw || img.height;
    const fh = entry.sheetFh || img.height;
    const cols = Math.max(1, Math.floor(img.width / fw));
    return { fw, fh, cols, rows: 1, frames: cols };
  }
  return { fw: img.width, fh: img.height, cols: 1, rows: 1, frames: 1 };
}

function renderSidebarList() {
  const q = state.search.trim().toLowerCase();
  const filtered = CATALOG.filter((entry) => {
    if (state.category !== "all" && entry.category !== state.category) return false;
    if (!q) return true;
    if (entry.name.toLowerCase().includes(q) || entry.subtitle.toLowerCase().includes(q)) return true;
    return entry.states.some((st) => st.key.toLowerCase().includes(q));
  });

  els.list.innerHTML = "";
  const frag = document.createDocumentFragment();
  for (const entry of filtered) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "asset-item" + (entry.id === state.selectedEntry.id ? " active" : "");
    btn.innerHTML = `<span class="asset-name"></span><span class="asset-sub"></span>`;
    btn.querySelector(".asset-name").textContent = entry.name;
    btn.querySelector(".asset-sub").textContent = entry.subtitle;
    btn.addEventListener("click", () => selectEntry(entry));
    frag.appendChild(btn);
  }
  if (!filtered.length) {
    const empty = document.createElement("div");
    empty.className = "empty-state";
    empty.textContent = "No matching assets.";
    frag.appendChild(empty);
  }
  els.list.appendChild(frag);
}

function renderContextToggles() {
  const entry = state.selectedEntry;
  els.contextToggles.innerHTML = "";

  const addToggle = (label, checked, onChange) => {
    const lbl = document.createElement("label");
    lbl.className = "chk-pill";
    const input = document.createElement("input");
    input.type = "checkbox";
    input.checked = checked;
    input.addEventListener("change", () => onChange(input.checked));
    lbl.appendChild(input);
    lbl.appendChild(document.createTextNode(label));
    els.contextToggles.appendChild(lbl);
  };

  if (entry.isReaver) {
    addToggle("Hematic Shroud (4-Layer)", state.reaverShroud, (v) => {
      state.reaverShroud = v;
      if (v) {
        loadAssetByKey("vfx_reaver_shroud_ground");
        loadAssetByKey("vfx_reaver_shroud_behind");
        loadAssetByKey("vfx_reaver_shroud_front");
        loadAssetByKey("vfx_reaver_shroud_glow");
      }
    });
    addToggle("Crimson Eclipse Ult", state.reaverEclipse, (v) => {
      state.reaverEclipse = v;
      if (v) {
        loadAssetByKey("vfx_blood_ritual_circle");
        loadAssetByKey("vfx_reaver_crimson_eclipse");
      }
    });
    addToggle("Crimson Outline Glow", state.reaverGlow, (v) => {
      state.reaverGlow = v;
    });
  }

  if (entry.hasShieldArc) {
    addToggle("Frontal Shield Arc", state.sentinelShield, (v) => {
      state.sentinelShield = v;
    });
  }

  if (entry.defaultTint) {
    addToggle("In-Game Crimson Tint", state.applyCrimsonTint, (v) => {
      state.applyCrimsonTint = v;
    });
  }
}

function renderStatePills() {
  const entry = state.selectedEntry;
  els.statePills.innerHTML = "";
  entry.states.forEach((st, idx) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "pill-btn" + (idx === state.stateIndex ? " active" : "");
    btn.textContent = st.label;
    btn.addEventListener("click", () => {
      state.stateIndex = idx;
      state.frameIdx = 0;
      state.frameAccum = 0;
      loadAssetByKey(st.key).then(() => updateMetadata());
      renderStatePills();
    });
    els.statePills.appendChild(btn);
  });
}

function selectEntry(entry) {
  state.selectedEntry = entry;
  state.stateIndex = 0;
  state.frameIdx = 0;
  state.frameAccum = 0;
  state.fps = entry.defaultFps || 10;
  els.fpsRange.value = String(state.fps);
  els.fpsLabel.textContent = `${state.fps} FPS`;
  els.title.textContent = entry.name;
  els.subtitle.textContent = entry.subtitle;

  const active = getActiveState();
  loadAssetByKey(active.key).then(() => updateMetadata());
  renderSidebarList();
  renderStatePills();
  renderContextToggles();
  updateMetadata();
}

function updateMetadata() {
  const entry = state.selectedEntry;
  const active = getActiveState();
  const key = active.key;
  const src = ASSET_MANIFEST[key] || "";
  const img = imageCache.get(key);
  const info = getFrameInfo(entry, img);

  els.metaKey.textContent = key;
  els.metaPath.textContent = src;
  els.metaImgSize.textContent = img ? `${img.width}×${img.height}` : "Loading...";
  els.metaFrameSize.textContent = img ? `${info.fw}×${info.fh}` : "—";
  els.metaGrid.textContent = img ? `${info.cols}×${info.rows}` : "—";
  els.metaFrames.textContent = img ? `${info.frames}` : "—";

  const maxFrame = Math.max(0, info.frames - 1);
  els.scrubber.max = String(maxFrame);
  if (state.frameIdx > maxFrame) state.frameIdx = 0;
  els.scrubber.value = String(state.frameIdx);
  els.frameLabel.textContent = `${state.frameIdx + 1} / ${info.frames}`;

  drawRawSheet(img, info);
}

function drawRawSheet(img, info) {
  const sc = els.sheetCanvas;
  const wrapW = Math.max(240, (els.sheetWrap?.clientWidth || 640) - 24);
  if (!img) {
    sc.width = wrapW;
    sc.height = 80;
    sheetCtx.clearRect(0, 0, sc.width, sc.height);
    return;
  }

  const maxH = 170;
  const scale = Math.min(wrapW / img.width, maxH / img.height, 4);
  const drawW = Math.max(1, Math.round(img.width * scale));
  const drawH = Math.max(1, Math.round(img.height * scale));
  sc.width = drawW;
  sc.height = drawH;
  sc.dataset.scale = String(scale);
  sc.dataset.cols = String(info.cols);
  sc.dataset.rows = String(info.rows);
  sc.dataset.frames = String(info.frames);
  sc.dataset.fw = String(info.fw);
  sc.dataset.fh = String(info.fh);

  sheetCtx.imageSmoothingEnabled = false;
  sheetCtx.clearRect(0, 0, drawW, drawH);
  sheetCtx.drawImage(img, 0, 0, drawW, drawH);

  // Subtle cell grid
  if (info.frames > 1) {
    sheetCtx.strokeStyle = "rgba(148, 163, 184, 0.25)";
    sheetCtx.lineWidth = 1;
    for (let c = 1; c < info.cols; c++) {
      const x = Math.round(c * info.fw * scale) + 0.5;
      sheetCtx.beginPath();
      sheetCtx.moveTo(x, 0);
      sheetCtx.lineTo(x, drawH);
      sheetCtx.stroke();
    }
    for (let r = 1; r < info.rows; r++) {
      const y = Math.round(r * info.fh * scale) + 0.5;
      sheetCtx.beginPath();
      sheetCtx.moveTo(0, y);
      sheetCtx.lineTo(drawW, y);
      sheetCtx.stroke();
    }

    const f = state.frameIdx % info.frames;
    const col = f % info.cols;
    const row = Math.floor(f / info.cols);
    sheetCtx.strokeStyle = "#facc15";
    sheetCtx.lineWidth = 2;
    sheetCtx.strokeRect(
      Math.round(col * info.fw * scale) + 1,
      Math.round(row * info.fh * scale) + 1,
      Math.max(2, Math.round(info.fw * scale) - 2),
      Math.max(2, Math.round(info.fh * scale) - 2)
    );
  }
}

function drawBackground(ctx, w, h) {
  if (state.bgMode === "void") {
    ctx.fillStyle = "#06080d";
    ctx.fillRect(0, 0, w, h);
    return;
  }

  if (state.bgMode === "checker") {
    const cell = 16;
    for (let y = 0; y < h; y += cell) {
      for (let x = 0; x < w; x += cell) {
        const odd = ((x / cell) + (y / cell)) % 2 === 1;
        ctx.fillStyle = odd ? "#181d29" : "#222938";
        ctx.fillRect(x, y, cell, cell);
      }
    }
    return;
  }

  ctx.fillStyle = "#06080d";
  ctx.fillRect(0, 0, w, h);

  const tileKey = state.bgMode === "act4" ? "act4_purple_arcane" : "dungeon_tiles";
  const tileImg = imageCache.get(tileKey);
  if (!tileImg) return;

  const zoom = state.zoom;
  const tilePx = TILE_SIZE * zoom;
  const cx = w / 2 + state.panX;
  const cy = h / 2 + state.panY;
  const cols = 9;
  const rows = 7;
  const startX = cx - (cols * tilePx) / 2;
  const startY = cy - (rows * tilePx) / 2;
  const srcTile = 16;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const isBorder = r === 0 || r === rows - 1 || c === 0 || c === cols - 1;
      const sx = isBorder ? 0 : ((c + r) % 3) * srcTile;
      const sy = isBorder ? srcTile : 0;
      ctx.drawImage(
        tileImg,
        sx,
        sy,
        srcTile,
        srcTile,
        Math.round(startX + c * tilePx),
        Math.round(startY + r * tilePx),
        Math.ceil(tilePx),
        Math.ceil(tilePx)
      );
    }
  }
}

function drawPreviewFrame(ts) {
  const rect = els.canvas.parentElement.getBoundingClientRect();
  const cw = Math.max(320, Math.floor(rect.width));
  const ch = Math.max(260, Math.floor(rect.height));
  if (els.canvas.width !== cw || els.canvas.height !== ch) {
    els.canvas.width = cw;
    els.canvas.height = ch;
  }

  previewCtx.imageSmoothingEnabled = false;
  drawBackground(previewCtx, cw, ch);

  const entry = state.selectedEntry;
  const active = getActiveState();
  const img = imageCache.get(active.key);
  const info = getFrameInfo(entry, img);

  const cx = Math.round(cw / 2 + state.panX);
  const cy = Math.round(ch / 2 + state.panY);
  const zoom = state.zoom;

  previewCtx.save();
  previewCtx.translate(cx, cy);
  previewCtx.scale(zoom, zoom);

  if (state.showTorch || entry.hasTorchGlow) {
    const glow = getTorchGlowCanvas();
    previewCtx.save();
    previewCtx.globalCompositeOperation = "lighter";
    previewCtx.drawImage(glow, -80, -80, 160, 160);
    previewCtx.restore();
  }

  if (state.showGrid) {
    previewCtx.save();
    previewCtx.strokeStyle = "rgba(56, 189, 248, 0.45)";
    previewCtx.lineWidth = 1 / zoom;
    previewCtx.strokeRect(-TILE_SIZE / 2, -TILE_SIZE / 2, TILE_SIZE, TILE_SIZE);
    previewCtx.strokeStyle = "rgba(250, 204, 21, 0.45)";
    previewCtx.beginPath();
    previewCtx.moveTo(-6, 0);
    previewCtx.lineTo(6, 0);
    previewCtx.moveTo(0, -6);
    previewCtx.lineTo(0, 6);
    previewCtx.stroke();
    previewCtx.restore();
  }

  if (state.showShadow && (entry.kind === "entity" || entry.kind === "static_enemy")) {
    previewCtx.save();
    previewCtx.fillStyle = "rgba(0, 0, 0, 0.42)";
    previewCtx.beginPath();
    previewCtx.ellipse(0, 12, entry.isBoss ? 15 : 11, entry.isBoss ? 6 : 5, 0, 0, Math.PI * 2);
    previewCtx.fill();
    previewCtx.restore();
  }

  if (entry.isReaver && state.reaverEclipse) {
    const rcImg = imageCache.get("vfx_blood_ritual_circle");
    const rcMeta = VFX_SHEET_META.vfx_blood_ritual_circle;
    if (rcImg && rcMeta) {
      const fIdx = Math.floor((ts * 0.022) % rcMeta.frames);
      const rcSz = 115;
      previewCtx.save();
      previewCtx.globalAlpha = 0.92;
      drawGridVfxFrame(previewCtx, rcImg, rcMeta, fIdx, -rcSz * 0.5, 14 - rcSz * 0.84, rcSz, rcSz);
      previewCtx.restore();
    }
    const ecImg = imageCache.get("vfx_reaver_crimson_eclipse");
    const ecMeta = VFX_SHEET_META.vfx_reaver_crimson_eclipse;
    if (ecImg && ecMeta) {
      const fIdx = Math.floor((ts * 0.014) % ecMeta.frames);
      const ecSz = 150;
      previewCtx.save();
      previewCtx.globalAlpha = 0.96;
      drawGridVfxFrame(previewCtx, ecImg, ecMeta, fIdx, -ecSz * 0.5, -28 - ecSz * 0.86, ecSz, ecSz);
      previewCtx.restore();
    }
  }

  if (entry.isReaver && state.reaverShroud) {
    const sMeta = VFX_SHEET_META.vfx_reaver_shroud_behind;
    const fIdx = Math.floor((ts * 0.022) % sMeta.frames);
    const dw = 92;
    const dh = 92;
    const sx = -dw * 0.5;
    const sy = 14 - dh * 0.82;
    previewCtx.save();
    previewCtx.globalAlpha = 0.92;
    if (imageCache.get("vfx_reaver_shroud_ground")) {
      drawGridVfxFrame(previewCtx, imageCache.get("vfx_reaver_shroud_ground"), sMeta, fIdx, sx, sy, dw, dh);
    }
    if (imageCache.get("vfx_reaver_shroud_behind")) {
      drawGridVfxFrame(previewCtx, imageCache.get("vfx_reaver_shroud_behind"), sMeta, fIdx, sx, sy, dw, dh);
    }
    previewCtx.restore();
  }

  if (img) {
    previewCtx.save();
    const rad = (state.aimDeg * Math.PI) / 180;
    if (rad) previewCtx.rotate(rad);

    if (entry.kind === "vfx_grid" && entry.meta) {
      const meta = entry.meta;
      const dw = entry.drawW || Math.max(24, Math.min(128, meta.fw));
      const dh = entry.drawH || (meta.fw === meta.fh ? dw : dw * (meta.fh / meta.fw));
      if (entry.defaultTint && state.applyCrimsonTint) {
        previewCtx.filter = entry.defaultTint;
      }
      if (state.flipX) previewCtx.scale(-1, 1);
      drawGridVfxFrame(previewCtx, img, meta, state.frameIdx, -dw * 0.5, -dh * 0.5, dw, dh);
    } else if (entry.kind === "entity") {
      const size = entry.drawSize || HERO_DRAW_SIZE;
      const aspect = entry.sheetFw && entry.sheetFh ? entry.sheetFw / entry.sheetFh : 1;
      const drawW = size * aspect * (entry.drawScale || 1);
      const drawH = size * (entry.drawScale || 1);
      const dyOffset = (entry.isBoss ? 3 : 0) + (entry.sheetYOffset || 0);
      if (entry.isReaver && state.reaverGlow) {
        const glowPulse = 0.5 + 0.5 * Math.sin(ts * 0.01);
        const outlineAlpha = (0.75 + glowPulse * 0.25).toFixed(2);
        const glowBlur = (6 + glowPulse * 7).toFixed(1);
        previewCtx.filter = `drop-shadow(1px 0 0 rgba(255,42,85,${outlineAlpha})) drop-shadow(-1px 0 0 rgba(255,42,85,${outlineAlpha})) drop-shadow(0 1px 0 rgba(255,42,85,${outlineAlpha})) drop-shadow(0 -1px 0 rgba(255,42,85,${outlineAlpha})) drop-shadow(0 0 ${glowBlur}px rgba(255,20,60,0.95))`;
      }
      drawSheetFrame(
        previewCtx,
        img,
        state.frameIdx,
        -drawW / 2,
        -drawH / 2 - dyOffset,
        drawW,
        drawH,
        state.flipX,
        entry.sheetFw || null
      );
    } else if (entry.kind === "static_enemy") {
      const size = entry.drawSize || TILE_SIZE;
      const bob =
        entry.animMode === "slime"
          ? 0
          : Math.sin(ts * (entry.animMode === "bat" ? 0.014 : 0.008)) * (entry.animMode === "bat" ? 4 : 2.2);
      const squash = entry.animMode === "slime" ? 1 + Math.sin(ts * 0.01) * 0.1 : 1;
      const drawW = size * squash;
      const drawH = size / squash;
      if (state.flipX) previewCtx.scale(-1, 1);
      previewCtx.drawImage(img, -drawW / 2, -drawH / 2 + bob, drawW, drawH);
    } else {
      const maxDim = Math.max(img.width, img.height);
      const target = entry.drawSize || TILE_SIZE;
      const scale = maxDim > target && target <= 96 ? target / maxDim : Math.min(1, target / maxDim);
      const drawW = Math.round(img.width * scale) || img.width;
      const drawH = Math.round(img.height * scale) || img.height;
      if (state.flipX) previewCtx.scale(-1, 1);
      previewCtx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
    }
    previewCtx.restore();
  }

  if (entry.hasShieldArc && state.sentinelShield) {
    previewCtx.save();
    previewCtx.strokeStyle = "#38bdf8";
    previewCtx.lineWidth = 2.5;
    const startA = state.flipX ? Math.PI * 0.65 : -Math.PI * 0.35;
    previewCtx.beginPath();
    previewCtx.arc(0, 0, (entry.drawSize || TILE_SIZE) * 0.52, startA, startA + Math.PI * 0.7);
    previewCtx.stroke();
    previewCtx.restore();
  }

  if (entry.isReaver && state.reaverShroud) {
    const sMeta = VFX_SHEET_META.vfx_reaver_shroud_front;
    const fIdx = Math.floor((ts * 0.022) % sMeta.frames);
    const dw = 92;
    const dh = 92;
    const sx = -dw * 0.5;
    const sy = 14 - dh * 0.82;
    previewCtx.save();
    if (imageCache.get("vfx_reaver_shroud_front")) {
      previewCtx.globalAlpha = 0.88;
      drawGridVfxFrame(previewCtx, imageCache.get("vfx_reaver_shroud_front"), sMeta, fIdx, sx, sy, dw, dh);
    }
    if (imageCache.get("vfx_reaver_shroud_glow")) {
      previewCtx.globalCompositeOperation = "lighter";
      previewCtx.globalAlpha = 0.42;
      drawGridVfxFrame(previewCtx, imageCache.get("vfx_reaver_shroud_glow"), sMeta, fIdx, sx, sy, dw, dh);
    }
    previewCtx.restore();
  }

  previewCtx.restore();
}

function tick(ts) {
  requestAnimationFrame(tick);
  if (!state.lastTs) state.lastTs = ts;
  const dt = Math.min(0.1, Math.max(0, (ts - state.lastTs) / 1000));
  state.lastTs = ts;

  const entry = state.selectedEntry;
  const active = getActiveState();
  const img = imageCache.get(active.key);
  const info = getFrameInfo(entry, img);

  if (state.playing && info.frames > 1) {
    state.frameAccum += dt;
    const step = 1 / Math.max(1, state.fps);
    if (state.frameAccum >= step) {
      state.frameAccum %= step;
      if (state.frameIdx + 1 < info.frames) {
        state.frameIdx += 1;
      } else if (state.loop) {
        state.frameIdx = 0;
      } else {
        state.playing = false;
        els.playBtn.textContent = "Play";
      }
      els.scrubber.value = String(state.frameIdx);
      els.frameLabel.textContent = `${state.frameIdx + 1} / ${info.frames}`;
      drawRawSheet(img, info);
    }
  }

  drawPreviewFrame(ts);
}

function wireEvents() {
  els.search.addEventListener("input", () => {
    state.search = els.search.value;
    renderSidebarList();
  });

  els.tabs.addEventListener("click", (ev) => {
    const btn = ev.target.closest("button[data-cat]");
    if (!btn) return;
    state.category = btn.dataset.cat;
    for (const b of els.tabs.querySelectorAll("button[data-cat]")) {
      b.classList.toggle("active", b === btn);
    }
    renderSidebarList();
  });

  const stepFrame = (delta) => {
    const img = imageCache.get(getActiveState().key);
    const info = getFrameInfo(state.selectedEntry, img);
    if (info.frames <= 1) return;
    state.playing = false;
    els.playBtn.textContent = "Play";
    state.frameIdx = (state.frameIdx + delta + info.frames) % info.frames;
    els.scrubber.value = String(state.frameIdx);
    els.frameLabel.textContent = `${state.frameIdx + 1} / ${info.frames}`;
    drawRawSheet(img, info);
  };

  els.playBtn.addEventListener("click", () => {
    state.playing = !state.playing;
    els.playBtn.textContent = state.playing ? "Pause" : "Play";
  });
  els.prevBtn.addEventListener("click", () => stepFrame(-1));
  els.nextBtn.addEventListener("click", () => stepFrame(1));

  els.scrubber.addEventListener("input", () => {
    state.playing = false;
    els.playBtn.textContent = "Play";
    state.frameIdx = Number(els.scrubber.value) || 0;
    const img = imageCache.get(getActiveState().key);
    const info = getFrameInfo(state.selectedEntry, img);
    els.frameLabel.textContent = `${state.frameIdx + 1} / ${info.frames}`;
    drawRawSheet(img, info);
  });

  els.fpsRange.addEventListener("input", () => {
    state.fps = Number(els.fpsRange.value) || 10;
    els.fpsLabel.textContent = `${state.fps} FPS`;
  });

  els.loopChk.addEventListener("change", () => {
    state.loop = els.loopChk.checked;
  });

  els.bgSelect.addEventListener("change", () => {
    state.bgMode = els.bgSelect.value;
    if (state.bgMode === "act4") loadAssetByKey("act4_purple_arcane");
    if (state.bgMode === "dungeon") loadAssetByKey("dungeon_tiles");
  });

  els.zoomSelect.addEventListener("change", () => {
    state.zoom = Number(els.zoomSelect.value) || 3;
  });

  els.resetPanBtn.addEventListener("click", () => {
    state.panX = 0;
    state.panY = 0;
  });

  els.shadowChk.addEventListener("change", () => (state.showShadow = els.shadowChk.checked));
  els.torchChk.addEventListener("change", () => (state.showTorch = els.torchChk.checked));
  els.gridChk.addEventListener("change", () => (state.showGrid = els.gridChk.checked));
  els.flipChk.addEventListener("change", () => (state.flipX = els.flipChk.checked));

  els.aimRange.addEventListener("input", () => {
    state.aimDeg = Number(els.aimRange.value) || 0;
    els.aimLabel.textContent = `${state.aimDeg}°`;
  });

  els.copyPathBtn.addEventListener("click", async () => {
    const text = els.metaPath.textContent;
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      els.copyPathBtn.textContent = "Copied!";
      setTimeout(() => (els.copyPathBtn.textContent = "Copy Path"), 1200);
    } catch {
      els.copyPathBtn.textContent = "Copy Failed";
    }
  });

  // Click a frame cell in raw sprite sheet strip
  els.sheetCanvas.addEventListener("click", (ev) => {
    const sc = els.sheetCanvas;
    const frames = Number(sc.dataset.frames || 1);
    if (frames <= 1) return;
    const rect = sc.getBoundingClientRect();
    const scale = Number(sc.dataset.scale || 1);
    const fw = Number(sc.dataset.fw || 1);
    const fh = Number(sc.dataset.fh || 1);
    const cols = Number(sc.dataset.cols || 1);
    const x = (ev.clientX - rect.left) * (sc.width / rect.width);
    const y = (ev.clientY - rect.top) * (sc.height / rect.height);
    const col = Math.floor(x / (fw * scale));
    const row = Math.floor(y / (fh * scale));
    const idx = Math.max(0, Math.min(frames - 1, row * cols + col));
    state.playing = false;
    els.playBtn.textContent = "Play";
    state.frameIdx = idx;
    const img = imageCache.get(getActiveState().key);
    const info = getFrameInfo(state.selectedEntry, img);
    els.scrubber.value = String(idx);
    els.frameLabel.textContent = `${idx + 1} / ${info.frames}`;
    drawRawSheet(img, info);
  });

  // Canvas drag-pan & wheel zoom
  let dragging = false;
  let lastX = 0;
  let lastY = 0;
  els.canvas.addEventListener("pointerdown", (ev) => {
    dragging = true;
    lastX = ev.clientX;
    lastY = ev.clientY;
    els.canvas.setPointerCapture(ev.pointerId);
  });
  els.canvas.addEventListener("pointermove", (ev) => {
    if (!dragging) return;
    state.panX += ev.clientX - lastX;
    state.panY += ev.clientY - lastY;
    lastX = ev.clientX;
    lastY = ev.clientY;
  });
  const endDrag = () => {
    dragging = false;
  };
  els.canvas.addEventListener("pointerup", endDrag);
  els.canvas.addEventListener("pointercancel", endDrag);

  els.canvas.addEventListener(
    "wheel",
    (ev) => {
      ev.preventDefault();
      const levels = [1, 2, 3, 4, 6, 8];
      const curIdx = levels.indexOf(state.zoom);
      const nextIdx =
        ev.deltaY < 0
          ? Math.min(levels.length - 1, (curIdx === -1 ? 2 : curIdx) + 1)
          : Math.max(0, (curIdx === -1 ? 2 : curIdx) - 1);
      state.zoom = levels[nextIdx];
      els.zoomSelect.value = String(state.zoom);
    },
    { passive: false }
  );

  // Keyboard shortcuts
  window.addEventListener("keydown", (ev) => {
    if (document.activeElement === els.search) return;
    if (ev.code === "Space") {
      ev.preventDefault();
      els.playBtn.click();
    } else if (ev.code === "ArrowLeft") {
      ev.preventDefault();
      stepFrame(-1);
    } else if (ev.code === "ArrowRight") {
      ev.preventDefault();
      stepFrame(1);
    } else if (ev.key === "f" || ev.key === "F") {
      state.flipX = !state.flipX;
      els.flipChk.checked = state.flipX;
    }
  });
}

// Bootstrap
loadAssetByKey("dungeon_tiles");
loadAssetByKey("act4_purple_arcane");
wireEvents();
selectEntry(CATALOG[0]);
requestAnimationFrame(tick);
