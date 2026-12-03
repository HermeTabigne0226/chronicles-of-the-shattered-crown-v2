import { sfx } from "../core/audio.js";
import { drawSheetFrame } from "../core/assets.js";
import { CLASS_DEFAULT_LOADOUTS, DEFAULT_LOADOUT, ENEMIES, HERO_CLASSES, ITEMS, SPELLS } from "../data/data.js";
import { MAP_H, MAP_W, TILE, computeFOV } from "../gameplay/dungeon.js";
import {
  addFloat,
  addLog,
  distPointToSegment,
  getActiveSpells,
  getPlayerStats,
  hookTouchAim,
  moveWithSlide,
  runtime,
  saveMeta,
  showFloorBanner,
  spawnBurst,
  spawnGroundDecal,
  spawnRing,
  spawnTrail,
  spawnVfxAnim,
  TILE_SIZE,
} from "../core/state.js";

export const PVP_SERVER_URL_KEY = "shattered_crown_pvp_server_v1";
export const PVP_LAN_URL_KEY = "shattered_crown_pvp_lan_url_v1";
export const PVP_MODE_KEY = "shattered_crown_pvp_mode_v1";
export const HOOK_WARS_CAREER_KEY = "shattered_crown_hookwars_career_v1";
export const HOOK_WARS_HISTORY_KEY = "shattered_crown_hookwars_history_v1";
const HOOK_WARS_HISTORY_MAX = 10;
export const DEFAULT_PVP_SERVER_URL = "wss://shattered-crown-pvp.shatteredcrown-rpg.workers.dev/ws";

export function getHookWarsCareerStats() {
  const empty = {
    matches: 0,
    wins: 0,
    losses: 0,
    draws: 0,
    hooksThrown: 0,
    hooksLanded: 0,
    clashes: 0,
    longestHook: 0,
    bestKillStreak: 0,
    curWinStreak: 0,
    bestWinStreak: 0,
  };
  try {
    const raw = localStorage.getItem(HOOK_WARS_CAREER_KEY);
    if (!raw) return empty;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return empty;
    const num = (v) => Math.max(0, Math.round(Number(v) || 0));
    return {
      matches: num(parsed.matches),
      wins: num(parsed.wins),
      losses: num(parsed.losses),
      draws: num(parsed.draws),
      hooksThrown: num(parsed.hooksThrown),
      hooksLanded: num(parsed.hooksLanded),
      clashes: num(parsed.clashes),
      longestHook: Math.max(0, Number(Number(parsed.longestHook || 0).toFixed(1))),
      bestKillStreak: num(parsed.bestKillStreak),
      curWinStreak: num(parsed.curWinStreak),
      bestWinStreak: num(parsed.bestWinStreak),
    };
  } catch {
    return empty;
  }
}

export function getHookWarsMatchHistory() {
  try {
    const raw = localStorage.getItem(HOOK_WARS_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .slice(0, HOOK_WARS_HISTORY_MAX)
      .filter((e) => e && typeof e === "object")
      .map((e) => ({
        result: e.result === "W" || e.result === "D" ? e.result : "L",
        myScore: Math.max(0, Math.round(Number(e.myScore) || 0)),
        oppScore: Math.max(0, Math.round(Number(e.oppScore) || 0)),
        oppName: String(e.oppName || "Rival").slice(0, 20),
        accPct: Math.max(0, Math.min(100, Math.round(Number(e.accPct) || 0))),
        landed: Math.max(0, Math.round(Number(e.landed) || 0)),
        thrown: Math.max(0, Math.round(Number(e.thrown) || 0)),
        clashes: Math.max(0, Math.round(Number(e.clashes) || 0)),
        arena: String(e.arena || "Hook Wars").slice(0, 28),
        playedAt: Math.max(0, Number(e.playedAt) || 0),
      }));
  } catch {
    return [];
  }
}

function recordHookWarsCareerMatch(s, { isWin = false, isDraw = false, myScore = 0, oppScore = 0 } = {}) {
  // Exclude Solo vs AI Bot matches from PvP Career Stats & Match History
  if (!s?.isHookWars || s.isHookWarsBot || s.hookWarsCareerRecorded) return null;
  s.hookWarsCareerRecorded = true;
  const prev = getHookWarsCareerStats();
  const st = s.hookWarsStats || {};
  const thrown = Math.max(0, Math.round(st.thrown || 0));
  const landed = Math.max(0, Math.round(st.landed || 0));
  const clashes = Math.max(0, Math.round(st.clashes || 0));
  const accPct = thrown > 0 ? Math.min(100, Math.round((landed / thrown) * 100)) : 0;
  const longestDist = Math.max(0, Number(Number(st.longestDist || 0).toFixed(1)));
  const bestStreak = Math.max(0, Math.round(st.bestStreak || 0));
  const nextCurWinStreak = isDraw ? prev.curWinStreak : isWin ? prev.curWinStreak + 1 : 0;
  const next = {
    matches: prev.matches + 1,
    wins: prev.wins + (isWin && !isDraw ? 1 : 0),
    losses: prev.losses + (!isWin && !isDraw ? 1 : 0),
    draws: prev.draws + (isDraw ? 1 : 0),
    hooksThrown: prev.hooksThrown + thrown,
    hooksLanded: prev.hooksLanded + landed,
    clashes: prev.clashes + clashes,
    longestHook: Math.max(prev.longestHook, longestDist),
    bestKillStreak: Math.max(prev.bestKillStreak, bestStreak),
    curWinStreak: nextCurWinStreak,
    bestWinStreak: Math.max(prev.bestWinStreak, nextCurWinStreak),
  };
  const entry = {
    result: isDraw ? "D" : isWin ? "W" : "L",
    myScore: Math.max(0, Math.round(myScore || 0)),
    oppScore: Math.max(0, Math.round(oppScore || 0)),
    oppName: String(s.pvpOpponent?.name || "Rival").slice(0, 20),
    accPct,
    landed,
    thrown,
    clashes,
    arena: String(s.level?.pvpMap?.name || "Hook Wars").slice(0, 28),
    playedAt: Date.now(),
  };
  try {
    localStorage.setItem(HOOK_WARS_CAREER_KEY, JSON.stringify(next));
    const hist = [entry, ...getHookWarsMatchHistory()].slice(0, HOOK_WARS_HISTORY_MAX);
    localStorage.setItem(HOOK_WARS_HISTORY_KEY, JSON.stringify(hist));
  } catch {}
  return {
    career: next,
    newBestWinStreak: next.bestWinStreak > prev.bestWinStreak && next.bestWinStreak >= 2,
    newLongestHook: longestDist > prev.longestHook && longestDist >= 5,
    newBestKillStreak: bestStreak > prev.bestKillStreak && bestStreak >= 2,
  };
}

function recordHookClashStat(s) {
  if (!s?.hookWarsStats) return;
  const now = Date.now();
  if (now - (s._lastHookClashAt || 0) <= 350) return;
  s._lastHookClashAt = now;
  s.hookWarsStats.clashes = (s.hookWarsStats.clashes || 0) + 1;
}

export const PVP_MAPS = [
  {
    id: 0,
    name: "Goblin Catacombs Pit",
    subtitle: "Poison Traps & Power Vials",
    splash: "assets/generated/maps/goblin_catacombs_pit_1795795312387.jpg",
    floorTileIdx: 0,
    accentTileIdx: 0,
    w: 22,
    h: 16,
    desc: "Green catacomb chamber with 4 stone pillars, toxic poison traps, and 15s arena power-up vials.",
  },
  {
    id: 1,
    name: "Sunken Foundry Crucible",
    subtitle: "Lava Tiles, Fire Traps & Vials",
    splash: "assets/generated/maps/sunken_foundry_crucible_1795795321692.jpg",
    floorTileIdx: 1,
    accentTileIdx: 0,
    w: 24,
    h: 16,
    desc: "Molten forge with burning lava grates, fire traps, and rotating 15s arena power-up vials.",
  },
  {
    id: 2,
    name: "Abyssal Sanctum Arena",
    subtitle: "Lightning Traps & Power Vials",
    splash: "assets/generated/maps/abyssal_sanctum_arena_1795795331171.jpg",
    floorTileIdx: 3,
    accentTileIdx: 0,
    w: 26,
    h: 18,
    desc: "Obsidian void sanctum with shock-stun lightning sigils, void obelisks, and 15s power-up vials.",
  },
  {
    id: 3,
    name: "Crimson Courtyard",
    subtitle: "Stun & Bleed Traps · 3 Lanes",
    splash: "assets/generated/maps/crimson_courtyard_1795795340338.jpg",
    floorTileIdx: 0,
    accentTileIdx: 0,
    w: 24,
    h: 16,
    desc: "Blood-moon bastion split into 3 lanes with iron stun-bleed traps and 15s power-up vials.",
  },
];

export const PVP_POWERUP_TYPES = [
  { kind: "hp", name: "Vitality Vial", color: "#ef4444", glow: "rgba(239, 68, 68, 0.36)" },
  { kind: "regen", name: "Regen Vial", color: "#22c55e", glow: "rgba(34, 197, 94, 0.36)", label: "2.5%/s REGEN · 5s" },
  { kind: "damage", name: "Fury Vial", color: "#facc15", glow: "rgba(250, 204, 21, 0.38)", label: "+30% DMG · 7s" },
  { kind: "haste", name: "Haste Vial", color: "#a855f7", glow: "rgba(168, 85, 247, 0.38)", label: "+30% SPEED · 6s" },
  { kind: "ward", name: "Aegis Vial", color: "#38bdf8", glow: "rgba(56, 189, 248, 0.36)", label: "+8 DEF · -1.5s CD" },
];

export function getPvpMode() {
  try {
    const saved = localStorage.getItem(PVP_MODE_KEY);
    if (saved === "lan" || saved === "network") return saved;
  } catch {}
  const host = window.location.hostname || "";
  const proto = window.location.protocol;
  const isLocalHttp = proto === "http:" && host;
  return isLocalHttp ? "lan" : "network";
}

export function setPvpMode(mode) {
  try {
    localStorage.setItem(PVP_MODE_KEY, mode === "lan" ? "lan" : "network");
  } catch {}
}

export function getDefaultLanUrl() {
  const host = window.location.hostname || "";
  const proto = window.location.protocol;
  if (proto === "http:" && window.location.host) {
    return `ws://${window.location.host}/ws`;
  }
  try {
    if (window.AndroidApp?.getLanStatus) {
      const st = JSON.parse(window.AndroidApp.getLanStatus());
      if (st?.running) return "ws://127.0.0.1:8080/ws";
    }
    if (window.AndroidApp?.getLanIp) {
      const ip = String(window.AndroidApp.getLanIp() || "").trim();
      if (ip && ip !== "127.0.0.1") return `ws://${ip}:8080/ws`;
    }
  } catch {}
  return "ws://localhost:8080/ws";
}

export function getSavedLanUrl() {
  try {
    const saved = localStorage.getItem(PVP_LAN_URL_KEY);
    if (saved) return saved;
  } catch {}
  return getDefaultLanUrl();
}

export function setSavedLanUrl(url) {
  try {
    localStorage.setItem(PVP_LAN_URL_KEY, String(url || "").trim());
  } catch {}
}

export function getSavedPvpServerUrl() {
  const host = window.location.hostname || "";
  const proto = window.location.protocol;
  const isNativeOrVercel =
    proto === "capacitor:" ||
    proto === "file:" ||
    Boolean(window.Capacitor || window.AndroidApp) ||
    host.endsWith("vercel.app") ||
    (proto === "https:" && host === "localhost");
  try {
    const saved = localStorage.getItem(PVP_SERVER_URL_KEY);
    if (saved) {
      if (/^wss?:\/\/game-development-v1fo\.onrender\.com(\/ws)?\/?$/i.test(saved)) {
        localStorage.setItem(PVP_SERVER_URL_KEY, DEFAULT_PVP_SERVER_URL);
        return DEFAULT_PVP_SERVER_URL;
      }
      const staleLocal = isNativeOrVercel && /^ws:\/\/(localhost|127\.0\.0\.1|[^/:]+\.vercel\.app)(:|\/|$)/i.test(saved);
      const blockedMixed = proto === "https:" && !window.Capacitor && !window.AndroidApp && host !== "localhost" && saved.startsWith("ws://");
      if (!staleLocal && !blockedMixed) return saved;
    }
  } catch {}
  if (!isNativeOrVercel && window.location.host) {
    const wsProto = proto === "https:" ? "wss:" : "ws:";
    return `${wsProto}//${window.location.host}/ws`;
  }
  return DEFAULT_PVP_SERVER_URL;
}

export function setSavedPvpServerUrl(url) {
  try {
    localStorage.setItem(PVP_SERVER_URL_KEY, String(url || "").trim());
  } catch {}
}

export function normalizeWsUrl(raw, { defaultLan = false } = {}) {
  let u = String(raw || "").trim();
  if (!u) return "";
  if (u.startsWith("https://")) u = `wss://${u.slice(8)}`;
  else if (u.startsWith("http://")) u = `ws://${u.slice(7)}`;
  else if (!u.startsWith("ws://") && !u.startsWith("wss://")) {
    const bareHost = u.split("/")[0];
    const looksLocal =
      defaultLan ||
      /^(localhost|127\.0\.0\.1|\d{1,3}(?:\.\d{1,3}){3})(:\d+)?$/i.test(bareHost);
    if (looksLocal) {
      const hasPort = /:\d+$/.test(bareHost);
      u = hasPort ? `ws://${u}` : `ws://${bareHost}:8080${u.slice(bareHost.length)}`;
    } else {
      u = `wss://${u}`;
    }
  }
  u = u.replace(/\/+$/, "");
  if (!u.endsWith("/ws")) u += "/ws";
  return u;
}

export function buildPvpArenaLevel(mapId = 0) {
  const cfg = PVP_MAPS[Math.max(0, Math.min(PVP_MAPS.length - 1, Number(mapId) || 0))];
  const grid = Array.from({ length: MAP_H }, () => Array(MAP_W).fill(TILE.WALL));
  const explored = Array.from({ length: MAP_H }, () => Array(MAP_W).fill(false));
  const visible = Array.from({ length: MAP_H }, () => Array(MAP_W).fill(false));

  const x0 = Math.floor((MAP_W - cfg.w) / 2);
  const y0 = Math.floor((MAP_H - cfg.h) / 2);
  const x1 = x0 + cfg.w - 1;
  const y1 = y0 + cfg.h - 1;
  const cx = Math.floor((x0 + x1) / 2);
  const cy = Math.floor((y0 + y1) / 2);

  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      grid[y][x] = TILE.FLOOR;
      explored[y][x] = true;
      visible[y][x] = false;
    }
  }
  // Reveal 1-tile outer wall perimeter around arena (dimmed until within vision radius)
  for (let y = Math.max(0, y0 - 1); y <= Math.min(MAP_H - 1, y1 + 1); y++) {
    for (let x = Math.max(0, x0 - 1); x <= Math.min(MAP_W - 1, x1 + 1); x++) {
      explored[y][x] = true;
      visible[y][x] = false;
    }
  }

  const setWall = (wx, wy) => {
    if (wx > x0 && wx < x1 && wy > y0 && wy < y1) {
      grid[wy][wx] = TILE.WALL;
    }
  };

  const props = [];
  const addProp = (prop) => {
    if (grid[prop.y]?.[prop.x] === TILE.FLOOR) props.push(prop);
  };

  // Perimeter corner torches
  addProp({ kind: "torch", x: x0, y: y0, solid: false });
  addProp({ kind: "torch", x: x1, y: y0, solid: false });
  addProp({ kind: "torch", x: x0, y: y1, solid: false });
  addProp({ kind: "torch", x: x1, y: y1, solid: false });

  let powerupSpots = [
    { x: cx, y: cy },
    { x: cx, y: y0 + 2 },
    { x: cx, y: y1 - 2 },
  ];

  const traps = [];
  const pvpHazards = [];
  const ambientProps = [];
  const addTrap = (tx, ty, kind) => {
    if (grid[ty]?.[tx] === TILE.FLOOR) {
      traps.push({ x: tx, y: ty, kind, hitCd: 0, animTimer: 0, animDur: 1.15, isPvpTrap: true });
    }
  };
  const addHazard = (hx, hy, kind) => {
    if (grid[hy]?.[hx] === TILE.FLOOR) {
      pvpHazards.push({ x: hx, y: hy, kind });
    }
  };
  const addAmbient = (ax, ay, sheetKey, sizePx = 44, alpha = 0.6, fps = 12) => {
    ambientProps.push({
      x: ax + 0.5,
      y: ay + 0.5,
      sheetKey,
      sizePx,
      alpha,
      fps,
      offset: Math.abs((ax * 7 + ay * 13) % 24),
    });
  };

  const spawns = [
    { x: x0 + 2, y: cy },
    { x: x1 - 2, y: cy },
  ];

  const placeRandomPvpTraps = (kind, maxCount = 10) => {
    const candidates = [];
    for (let y = y0 + 1; y <= y1 - 1; y++) {
      for (let x = x0 + 1; x <= x1 - 1; x++) {
        if (grid[y]?.[x] !== TILE.FLOOR) continue;
        if (spawns.some((sp) => Math.hypot(x - sp.x, y - sp.y) < 2.5)) continue;
        if (props.some((pr) => pr.solid && pr.x === x && pr.y === y)) continue;
        if (pvpHazards.some((hz) => hz.x === x && hz.y === y)) continue;
        candidates.push({ x, y });
      }
    }
    for (let i = candidates.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
    }
    const count = Math.min(maxCount, candidates.length);
    for (let i = 0; i < count; i++) {
      traps.push({ x: candidates[i].x, y: candidates[i].y, kind, hitCd: 0, animTimer: 0, animDur: 1.15, isPvpTrap: true, consumed: false });
    }
  };

  if (cfg.id === 0) {
    // Goblin Catacombs Pit: 4 symmetrical 2x2 stone pillars + random poison traps + catacomb spore ambient
    for (const [ox, oy] of [[-4, -3], [3, -3], [-4, 2], [3, 2]]) {
      setWall(cx + ox, cy + oy);
      setWall(cx + ox + 1, cy + oy);
      setWall(cx + ox, cy + oy + 1);
      setWall(cx + ox + 1, cy + oy + 1);
    }
    addProp({ kind: "crate", x: cx, y: y0 + 2, solid: true, broken: false });
    addProp({ kind: "barrel", x: cx, y: y1 - 2, solid: true, broken: false });
    powerupSpots = [
      { x: cx, y: cy },
      { x: cx, y: y0 + 3 },
      { x: cx, y: y1 - 3 },
    ];
    placeRandomPvpTraps("poison_trap", 10);
    for (const [ax, ay] of [[-5, -4], [5, -4], [-5, 4], [5, 4], [0, -2], [0, 2]]) {
      addAmbient(cx + ax, cy + ay, "ambient_dust_motes", 50, 0.52, 10);
    }
    for (const [ax, ay] of [[-2, 0], [2, 0]]) {
      addAmbient(cx + ax, cy + ay, "ambient_crystal_glow", 36, 0.45, 11);
    }
  } else if (cfg.id === 1) {
    // Sunken Foundry Crucible: staggered forge walls + molten lava tiles + random fire traps + rising embers
    for (const [ox, oy] of [[-5, -2], [-5, -1], [-5, 1], [-5, 2], [5, -2], [5, -1], [5, 1], [5, 2]]) {
      setWall(cx + ox, cy + oy);
    }
    setWall(cx - 1, cy - 4);
    setWall(cx + 1, cy + 4);
    addProp({ kind: "barrel", x: cx - 2, y: cy, solid: true, broken: false });
    addProp({ kind: "barrel", x: cx + 2, y: cy, solid: true, broken: false });
    for (const [hx, hy] of [
      [-3, -3], [-2, -3], [2, -3], [3, -3],
      [-3, 3], [-2, 3], [2, 3], [3, 3],
      [0, -1], [0, 1],
    ]) {
      addHazard(cx + hx, cy + hy, "lava_tile");
    }
    placeRandomPvpTraps("fire_trap", 10);
    for (const [ax, ay] of [[-4, -2], [4, -2], [-4, 2], [4, 2], [0, -3], [0, 3], [-7, 0], [7, 0]]) {
      addAmbient(cx + ax, cy + ay, "ambient_rising_embers", 52, 0.72, 14);
    }
  } else if (cfg.id === 2) {
    // Abyssal Sanctum Arena: void obelisks + random lightning traps + crystal glow & void dust ambient
    for (const [ox, oy] of [[-6, -4], [6, -4], [-6, 4], [6, 4], [-3, 0], [3, 0], [0, -4], [0, 4]]) {
      setWall(cx + ox, cy + oy);
    }
    addProp({ kind: "urn", x: cx - 5, y: cy, solid: true, broken: false });
    addProp({ kind: "urn", x: cx + 5, y: cy, solid: true, broken: false });
    placeRandomPvpTraps("lightning_trap", 10);
    for (const [ax, ay] of [[-6, -3], [6, -3], [-6, 3], [6, 3], [-3, -1], [3, 1]]) {
      addAmbient(cx + ax, cy + ay, "ambient_crystal_glow", 40, 0.68, 12);
    }
    for (const [ax, ay] of [[-2, -5], [2, 5], [0, 0]]) {
      addAmbient(cx + ax, cy + ay, "ambient_dust_motes", 54, 0.45, 9);
    }
  } else {
    // Crimson Courtyard: 3 lanes + random stun-bleed traps + crimson ash/ember ambient
    for (let dx = -4; dx <= -2; dx++) {
      setWall(cx + dx, cy - 3);
      setWall(cx + dx, cy + 3);
    }
    for (let dx = 2; dx <= 4; dx++) {
      setWall(cx + dx, cy - 3);
      setWall(cx + dx, cy + 3);
    }
    addProp({ kind: "crate", x: cx - 6, y: cy - 1, solid: true, broken: false });
    addProp({ kind: "crate", x: cx + 6, y: cy + 1, solid: true, broken: false });
    placeRandomPvpTraps("bleed_trap", 10);
    for (const [ax, ay] of [[-6, -4], [6, -4], [-6, 4], [6, 4], [-2, 0], [2, 0]]) {
      addAmbient(cx + ax, cy + ay, "ambient_rising_embers", 46, 0.58, 11);
    }
    for (const [ax, ay] of [[0, -5], [0, 5]]) {
      addAmbient(cx + ax, cy + ay, "ambient_dust_motes", 52, 0.45, 10);
    }
  }

  return {
    floor: 1,
    isPvp: true,
    pvpMap: cfg,
    act: { id: cfg.id + 1, name: `PvP Arena — ${cfg.name}`, floorTileIdx: cfg.floorTileIdx, accentTileIdx: cfg.accentTileIdx },
    isBossFloor: false,
    grid,
    explored,
    visible,
    rooms: [{ id: 0, x: x0, y: y0, w: cfg.w, h: cfg.h, cx, cy }],
    playerStart: spawns[0],
    pvpSpawns: spawns,
    pvpPowerupSpots: powerupSpots,
    pvpHazards,
    ambientProps,
    stairsPos: null,
    props,
    traps,
    enemies: [],
    npcs: [],
    shops: [],
    groundItems: [],
  };
}

export const COOP_BOSS_ACT_MAP = {
  royal_goblin: 1,
  foundry_executioner: 2,
  void_king: 3,
  mirror_self: 4,
};

export function applyCoopSanctumTheme(level, bossId) {
  if (!level) return;
  const actId = COOP_BOSS_ACT_MAP[bossId] || 1;
  const floorTileIdx = actId === 2 ? 1 : actId === 3 ? 3 : 0;
  level.act = {
    id: actId,
    name: "Shattered Crown Sanctum",
    floorTileIdx,
    accentTileIdx: 0,
  };
  level.pvpMap = {
    id: actId - 1,
    name: "Shattered Crown Sanctum",
    subtitle: "2P Co-op Boss Sanctum",
    floorTileIdx,
    accentTileIdx: 0,
  };
}

/**
 * Build a dedicated 28x20 octagonal Boss Sanctum map from scratch for 2-Player Co-op Raid.
 * Includes 4 diagonal Rune Pillars, 8 Light2D torches, 2 flanking Co-op Shrines,
 * and Twin Rune Overload Seal anchor coordinates for Phase 2 staggers.
 */
export function buildCoopSanctumLevel(bossId = "royal_goblin") {
  const w = 28;
  const h = 20;
  const grid = Array.from({ length: MAP_H }, () => Array(MAP_W).fill(TILE.WALL));
  const explored = Array.from({ length: MAP_H }, () => Array(MAP_W).fill(false));
  const visible = Array.from({ length: MAP_H }, () => Array(MAP_W).fill(false));

  const x0 = Math.floor((MAP_W - w) / 2);
  const y0 = Math.floor((MAP_H - h) / 2);
  const x1 = x0 + w - 1;
  const y1 = y0 + h - 1;
  const cx = Math.floor((x0 + x1) / 2);
  const cy = Math.floor((y0 + y1) / 2);

  // Octagonal citadel floor (3-tile chamfered corners)
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const dxCorner = Math.min(x - x0, x1 - x);
      const dyCorner = Math.min(y - y0, y1 - y);
      const isCornerCut = dxCorner + dyCorner < 3;
      grid[y][x] = isCornerCut ? TILE.WALL : TILE.FLOOR;
      explored[y][x] = true;
      visible[y][x] = false;
    }
  }
  for (let y = Math.max(0, y0 - 1); y <= Math.min(MAP_H - 1, y1 + 1); y++) {
    for (let x = Math.max(0, x0 - 1); x <= Math.min(MAP_W - 1, x1 + 1); x++) {
      explored[y][x] = true;
      visible[y][x] = false;
    }
  }

  const setWall = (wx, wy) => {
    if (wx > x0 && wx < x1 && wy > y0 && wy < y1) {
      grid[wy][wx] = TILE.WALL;
    }
  };

  // 4 diagonal Rune Pillars for kiting beams/projectiles while keeping the center Boss Dais open
  for (const [px, py] of [
    [cx - 5, cy - 3],
    [cx + 5, cy - 3],
    [cx - 5, cy + 3],
    [cx + 5, cy + 3],
  ]) {
    setWall(px, py);
  }

  const props = [];
  const addProp = (prop) => {
    if (grid[prop.y]?.[prop.x] === TILE.FLOOR) props.push(prop);
  };

  // 8 Cardinal & Alcove Light2D torches
  for (const [tx, ty] of [
    [cx - 4, y0],
    [cx + 4, y0],
    [cx - 4, y1],
    [cx + 4, y1],
    [x0, cy - 3],
    [x0, cy + 3],
    [x1, cy - 3],
    [x1, cy + 3],
  ]) {
    addProp({ kind: "torch", x: tx, y: ty, solid: false });
  }

  const spawns = [
    { x: cx - 3, y: y1 - 2 },
    { x: cx + 3, y: y1 - 2 },
  ];

  // 2 Flanking Co-op Sanctum Shrines (West = Team Heal Pulse, East = Team Fury)
  const coopShrines = [
    {
      side: "west",
      x: cx - 10 + 0.5,
      y: cy + 0.5,
      label: "Sanctum Mending Brazier",
      color: "#4ade80",
      cd: 0,
      maxCd: 25,
    },
    {
      side: "east",
      x: cx + 10 + 0.5,
      y: cy + 0.5,
      label: "Sanctum Fury Brazier",
      color: "#fbbf24",
      cd: 0,
      maxCd: 25,
    },
  ];

  // Twin Rune Overload Seal positions (activated during Phase 2)
  const coopSealSpots = [
    { side: "west", x: cx - 7 + 0.5, y: cy + 1 + 0.5 },
    { side: "east", x: cx + 7 + 0.5, y: cy + 1 + 0.5 },
  ];

  const level = {
    floor: 1,
    isPvp: true,
    isCoopSanctum: true,
    isBossFloor: true,
    grid,
    explored,
    visible,
    rooms: [{ id: 0, x: x0, y: y0, w, h, cx, cy }],
    playerStart: spawns[0],
    pvpSpawns: spawns,
    coopBossSpawn: { x: cx + 0.5, y: y0 + 4.5 },
    coopShrines,
    coopSealSpots,
    pvpPowerupSpots: [],
    pvpHazards: [],
    ambientProps: [],
    stairsPos: null,
    props,
    traps: [],
    enemies: [],
    npcs: [],
    shops: [],
    groundItems: [],
  };
  applyCoopSanctumTheme(level, bossId);
  return level;
}

export const HOOK_WARS_MAPS = [
  {
    id: "river",
    name: "Emerald River Gorge",
    subtitle: "Classic Split-River Arena",
    riverColors: ["rgba(12, 74, 110, 0.94)", "rgba(2, 132, 199, 0.88)", "rgba(12, 74, 110, 0.94)"],
    rippleColor: "rgba(224, 242, 254, 0.42)",
    bankColor: "#334155",
    pillarTop: "#475569",
    pillarSide: "#1e293b",
    pillarStroke: "#94a3b8",
    lightHex: 0x38bdf8,
    actId: 1,
  },
  {
    id: "lava",
    name: "Molten Foundry Chasm",
    subtitle: "Lava Divide · Heavy Cover",
    riverColors: ["rgba(124, 45, 18, 0.95)", "rgba(234, 88, 12, 0.9)", "rgba(124, 45, 18, 0.95)"],
    rippleColor: "rgba(253, 224, 71, 0.52)",
    bankColor: "#292524",
    pillarTop: "#44403c",
    pillarSide: "#1c1917",
    pillarStroke: "#f97316",
    lightHex: 0xf97316,
    actId: 2,
  },
  {
    id: "void",
    name: "Abyssal Void Rift",
    subtitle: "Void Chasm · Crystal Ricochet Bumpers",
    riverColors: ["rgba(59, 7, 100, 0.95)", "rgba(124, 58, 237, 0.88)", "rgba(59, 7, 100, 0.95)"],
    rippleColor: "rgba(216, 180, 254, 0.5)",
    bankColor: "#1e1b4b",
    pillarTop: "#312e81",
    pillarSide: "#0f172a",
    pillarStroke: "#a855f7",
    lightHex: 0xa855f7,
    actId: 3,
  },
];

export const HOOK_WARS_RUNES = [
  { kind: "haste", name: "HASTE HOOK", color: "#38bdf8", assetKey: "hook_rune_haste", duration: 10.0 },
  { kind: "long", name: "LONG HOOK", color: "#a855f7", assetKey: "hook_rune_long", duration: 10.0 },
  { kind: "crimson", name: "CRIMSON HOOK", color: "#f43f5e", assetKey: "hook_rune_crimson", duration: 15.0 },
  { kind: "double", name: "TWIN HOOK", color: "#facc15", assetKey: "hook_rune_double", duration: 15.0 },
  { kind: "frost", name: "FROST HOOK", color: "#67e8f9", assetKey: "hook_rune_frost", duration: 15.0 },
  { kind: "aegis", name: "AEGIS WARD", color: "#4ade80", assetKey: "hook_rune_aegis", duration: 12.0 },
];

export function buildHookWarsLevel(hookMapId = "river") {
  const resolvedId = hookMapId === "random"
    ? HOOK_WARS_MAPS[Math.floor(Math.random() * HOOK_WARS_MAPS.length)].id
    : hookMapId;
  const mapCfg = HOOK_WARS_MAPS.find((m) => m.id === resolvedId) || HOOK_WARS_MAPS[0];
  const w = 24;
  const h = 16;
  const grid = Array.from({ length: MAP_H }, () => Array(MAP_W).fill(TILE.WALL));
  const explored = Array.from({ length: MAP_H }, () => Array(MAP_W).fill(false));
  const visible = Array.from({ length: MAP_H }, () => Array(MAP_W).fill(false));

  const x0 = Math.floor((MAP_W - w) / 2);
  const y0 = Math.floor((MAP_H - h) / 2);
  const x1 = x0 + w - 1;
  const y1 = y0 + h - 1;
  const cx = Math.floor((x0 + x1) / 2);
  const cy = Math.floor((y0 + y1) / 2);

  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      // 2-tile uncrossable center divide (x === cx || x === cx + 1)
      const isRiver = x === cx || x === cx + 1;
      grid[y][x] = isRiver ? TILE.WALL : TILE.FLOOR;
      explored[y][x] = true;
      visible[y][x] = true;
    }
  }
  for (let y = Math.max(0, y0 - 1); y <= Math.min(MAP_H - 1, y1 + 1); y++) {
    for (let x = Math.max(0, x0 - 1); x <= Math.min(MAP_W - 1, x1 + 1); x++) {
      explored[y][x] = true;
      visible[y][x] = true;
    }
  }

  // Symmetric cover pillars per arena
  const pillarCoords = mapCfg.id === "lava"
    ? [
        [cx - 6, cy - 4],
        [cx - 6, cy + 4],
        [cx - 3, cy],
        [cx + 7, cy - 4],
        [cx + 7, cy + 4],
        [cx + 4, cy],
      ]
    : mapCfg.id === "void"
      ? [
          [cx - 5, cy - 4],
          [cx - 4, cy + 3],
          [cx + 6, cy + 4],
          [cx + 5, cy - 3],
        ]
      : [
          [cx - 5, cy - 3],
          [cx - 5, cy + 3],
          [cx + 6, cy - 3],
          [cx + 6, cy + 3],
        ];
  for (const [px, py] of pillarCoords) {
    if (grid[py]?.[px] === TILE.FLOOR) grid[py][px] = TILE.WALL;
  }

  const props = [];
  for (const [tx, ty] of [
    [x0 + 1, y0],
    [x1 - 1, y0],
    [x0 + 1, y1],
    [x1 - 1, y1],
  ]) {
    if (grid[ty]?.[tx] === TILE.FLOOR) props.push({ kind: "torch", x: tx, y: ty, solid: false });
  }

  const spawns = [
    { x: x0 + 3, y: cy },
    { x: x1 - 3, y: cy },
  ];

  const crateCoords = mapCfg.id === "lava"
    ? [
        [cx - 4, cy - 2],
        [cx - 4, cy + 2],
        [cx - 2, cy - 5],
        [cx + 5, cy - 2],
        [cx + 5, cy + 2],
        [cx + 3, cy + 5],
      ]
    : mapCfg.id === "void"
      ? [
          [cx - 3, cy - 1],
          [cx - 3, cy + 5],
          [cx + 4, cy + 1],
          [cx + 4, cy - 5],
        ]
      : [
          [cx - 3, cy - 4],
          [cx - 3, cy + 4],
          [cx + 4, cy - 4],
          [cx + 4, cy + 4],
        ];
  const hookCrates = crateCoords.map(([x, y], id) => ({ id, x, y, broken: false, respawnTimer: 0 }));

  const hookBumpers = mapCfg.id === "void"
    ? [
        { x: cx - 2, y: cy - 2, r: 0.72 },
        { x: cx + 3, y: cy + 2, r: 0.72 },
      ]
    : [];

  return {
    floor: 1,
    isPvp: true,
    isHookWars: true,
    hookMapId: mapCfg.id,
    hookMapCfg: mapCfg,
    hookRiverX: [cx, cx + 1],
    hookCrates,
    hookBumpers,
    pvpMap: { id: 0, name: mapCfg.name, subtitle: mapCfg.subtitle, floorTileIdx: 0, accentTileIdx: 0 },
    act: { id: mapCfg.actId, name: `Hook Wars — ${mapCfg.name}`, floorTileIdx: 0, accentTileIdx: 0 },
    isBossFloor: false,
    grid,
    explored,
    visible,
    rooms: [{ id: 0, x: x0, y: y0, w, h, cx, cy }],
    playerStart: spawns[0],
    pvpSpawns: spawns,
    pvpPowerupSpots: [],
    pvpHazards: [],
    ambientProps: [],
    stairsPos: null,
    props,
    traps: [],
    enemies: [],
    npcs: [],
    shops: [],
    groundItems: [],
  };
}

export function buildBalancedPvpPlayer(heroName, heroClassId, loadoutIds) {
  const safeId = heroClassId === "paladin" ? "gilded" : heroClassId;
  const cls = HERO_CLASSES[safeId] || HERO_CLASSES.gilded;
  const defaultSet = CLASS_DEFAULT_LOADOUTS[cls.id] || DEFAULT_LOADOUT;
  const chosen = Array.isArray(loadoutIds) && loadoutIds.length >= 4 ? [...loadoutIds] : [...defaultSet];
  const skillRanks = Object.fromEntries(SPELLS.map((sp) => [sp.id, 0]));
  for (const id of chosen) {
    const sp = SPELLS.find((x) => x.id === id);
    if (!sp) continue;
    skillRanks[id] = sp.isUltimate ? 1 : 2;
  }

  const clone = (it) => (it ? { ...it } : null);
  let equipment;
  let baseAtk;
  let baseDef;
  let baseCrit;
  if (cls.id === "ranger") {
    equipment = {
      weapon: clone(ITEMS.emerald_recurve),
      subweapon: clone(ITEMS.hunter_arrows),
      armor: clone(ITEMS.ranger_tunic),
      helmet: clone(ITEMS.ranger_hood),
      boots: clone(ITEMS.ranger_boots),
      ring: clone(ITEMS.ember_ring),
    };
    baseAtk = 4;
    baseDef = 3;
    baseCrit = 12;
  } else if (cls.id === "mage") {
    equipment = {
      weapon: clone(ITEMS.frost_wand),
      subweapon: clone(ITEMS.apprentice_tome),
      armor: clone(ITEMS.astral_robes),
      helmet: clone(ITEMS.steel_helm),
      boots: clone(ITEMS.swift_boots),
      ring: clone(ITEMS.astral_ring),
    };
    baseAtk = 5;
    baseDef = 4;
    baseCrit = 10;
  } else if (cls.id === "reaver") {
    equipment = {
      weapon: clone(ITEMS.reaver_scythe_rare || ITEMS.vanguard_blade),
      subweapon: clone(ITEMS.reaver_chalice_rare || ITEMS.oak_shield),
      armor: clone(ITEMS.plate_armor),
      helmet: clone(ITEMS.steel_helm),
      boots: clone(ITEMS.swift_boots),
      ring: clone(ITEMS.ember_ring),
    };
    baseAtk = 5;
    baseDef = 4;
    baseCrit = 12;
  } else {
    equipment = {
      weapon: clone(ITEMS.vanguard_blade),
      subweapon: clone(ITEMS.oak_shield),
      armor: clone(ITEMS.plate_armor),
      helmet: clone(ITEMS.steel_helm),
      boots: clone(ITEMS.swift_boots),
      ring: clone(ITEMS.ember_ring),
    };
    baseAtk = 9;
    baseDef = 10;
    baseCrit = 8;
  }

  const player = {
    name: heroName || cls.name,
    heroClass: cls.id,
    className: cls.name,
    x: 5.5,
    y: 5.5,
    z: 0,
    vx: 0,
    vy: 0,
    kbX: 0,
    kbY: 0,
    facingLeft: false,
    aimAngle: 0,
    anim: "idle",
    animTimer: 0,
    attackCd: 0,
    dashCd: 0,
    dashTimer: 0,
    dashDirX: 1,
    dashDirY: 0,
    iFrames: 0,
    stunTimer: 0,
    frozenTimer: 0,
    chilled: 0,
    tempDef: 0,
    tempDefTimer: 0,
    tempAtk: 0,
    tempAtkTimer: 0,
    hasteTimer: 0,
    retributionTimer: 0,
    sunderTimer: 0,
    level: 5,
    xp: 0,
    xpNext: 999,
    skillPoints: 0,
    loadout: chosen,
    skillRanks,
    maxHp: 1000,
    hp: 1000,
    maxMp: 38 + cls.bonusMp * 2,
    mp: 38 + cls.bonusMp * 2,
    baseAtk,
    baseDef,
    baseCrit,
    gold: 0,
    basicShotCount: 0,
    hitCounter: 0,
    relics: [],
    inventory: [
      { ...ITEMS.health_potion, qty: 2 },
      { ...ITEMS.mana_potion, qty: 2 },
    ],
    shortcuts: ["health_potion", "mana_potion", null, null, null],
    equipment,
    leap: null,
    valiantCharge: null,
    radiantCharge: null,
    ultCharge: null,
    rapidSlash: null,
    aegisBlast: null,
  };
  const gearBonusStats = getPlayerStats({ ...player, maxHp: 0 });
  player.maxHp = Math.max(100, 1000 - gearBonusStats.maxHp);
  const stats = getPlayerStats(player);
  player.hp = stats.maxHp;
  player.mp = stats.maxMp;
  return player;
}

export const pvpHooks = {
  buildSpellButtons: null,
  updateUI: null,
  updateRoomAndBossHUD: null,
  hideMainMenu: null,
  showMainMenu: null,
  openPvpDialog: null,
  openLoadoutDialog: null,
  onLobbyStateChange: null,
  startBossMatch: null,
  triggerHookWarsCallout: null,
  clearHookWarsCallout: null,
  pushHookWarsKillFeed: null,
};

let pvpEndCountdownTimer = null;
let pvpEndBackupTimer = null;
let pvpRoundLostRetryTimer = null;
let pvpBgHeartbeatTimer = null;
let pvpBotNextRoundTimer = null;
let lastBotMatchConfig = null;
let lastHookBotConfig = null;
let lastCoopBotConfig = null;
let lastRandomHookMapId = null;

function pickRandomHookMapId() {
  const pool = HOOK_WARS_MAPS.filter((m) => m.id !== lastRandomHookMapId);
  const list = pool.length ? pool : HOOK_WARS_MAPS;
  const picked = list[Math.floor(Math.random() * list.length)].id;
  lastRandomHookMapId = picked;
  return picked;
}
let lastPvpMatchStats = { damageDealt: 0, healingDone: 0, critsLanded: 0, hitsLanded: 0, skillsHit: 0 };

function clearPvpBotRoundTimer() {
  if (pvpBotNextRoundTimer) {
    clearTimeout(pvpBotNextRoundTimer);
    pvpBotNextRoundTimer = null;
  }
}

export function clearPvpBgHeartbeat() {
  if (pvpBgHeartbeatTimer) {
    clearInterval(pvpBgHeartbeatTimer);
    pvpBgHeartbeatTimer = null;
  }
}

export function startPvpBgHeartbeat() {
  clearPvpBgHeartbeat();
  let lastTick = Date.now();
  pvpBgHeartbeatTimer = setInterval(() => {
    const now = Date.now();
    const elapsed = Math.min(2.0, Math.max(0, (now - lastTick) / 1000));
    lastTick = now;
    const s = runtime.state;
    if (!s?.isPvp) {
      clearPvpBgHeartbeat();
      return;
    }
    if (s.runEnded || s.pvpRoundEnded) return;
    if ((s.pvpIntroTimer || 0) > 0) {
      syncPvpIntroTimer(s);
    }
    const p = s.player;
    if (p && (document.hidden || !document.hasFocus())) {
      if (p.iFrames > 0) {
        const wallNow = performance.now();
        const dtSec = p.pvpLastIFrameTs ? Math.max(0, (wallNow - p.pvpLastIFrameTs) / 1000) : elapsed;
        p.iFrames = Math.max(0, p.iFrames - dtSec);
        p.pvpLastIFrameTs = wallNow;
      }
      if ((s.pvpIntroTimer || 0) <= 0) {
        if (s.isHookWars && ((s.hookWarsGoalKills || 0) > 0 || s.hookWarsSuddenDeath)) {
          s.pvpRoundTimer = (s.pvpRoundTimer || 0) + elapsed;
        } else {
          s.pvpRoundTimer = Math.max(0, (s.pvpRoundTimer ?? 99) - elapsed);
          if (s.pvpRoundTimer <= 0 && !s.pvpTimeoutSent) {
            s.pvpTimeoutSent = true;
            if (s.isHookWars) finishHookWarsByTime();
            else notifyLocalPvpTimeout();
          }
        }
      }
      if (p.hp <= 0) {
        notifyLocalPvpDefeat();
        return;
      }
      if (pvpNet.connected) {
        const stats = getPlayerStats(p);
        pvpNet.send({
          type: "pvp_sync",
          round: s.pvpRound || 1,
          x: Math.round(p.x * 100) / 100,
          y: Math.round(p.y * 100) / 100,
          z: Math.round((p.z || 0) * 10) / 10,
          anim: p.anim,
          facingLeft: Boolean(p.facingLeft),
          aimAngle: Math.round((p.aimAngle || 0) * 1000) / 1000,
          hp: Math.max(0, Math.round(p.hp)),
          maxHp: Math.round(stats.maxHp),
        });
      }
    }
  }, 400);
}

export function clearPvpEndCountdown() {
  if (pvpEndCountdownTimer) {
    clearInterval(pvpEndCountdownTimer);
    pvpEndCountdownTimer = null;
  }
  if (pvpEndBackupTimer) {
    clearTimeout(pvpEndBackupTimer);
    pvpEndBackupTimer = null;
  }
}

export function clearPvpRoundLostRetry() {
  if (pvpRoundLostRetryTimer) {
    clearInterval(pvpRoundLostRetryTimer);
    pvpRoundLostRetryTimer = null;
  }
}

function closeModalIfOpen(id, reason = "pvp_cleanup") {
  const el = document.getElementById(id);
  if (el?.open) {
    try { el.close(reason); } catch {}
  }
}

export function returnToPvpLobbyFromMatch({ leaveRoom = false, openLobby = true } = {}) {
  clearPvpEndCountdown();
  clearPvpRoundLostRetry();
  clearPvpBgHeartbeat();
  clearPvpBotRoundTimer();
  closeModalIfOpen("confirm-dialog", "pvp_return");
  closeModalIfOpen("pvp-guide-dialog", "pvp_return");
  closeModalIfOpen("end-dialog", "pvp_return");
  const vsOverlay = document.getElementById("pvp-vs-screen");
  if (vsOverlay) vsOverlay.hidden = true;
  const matchOverlay = document.getElementById("pvp-match-overlay");
  if (matchOverlay) matchOverlay.hidden = true;
  const wasBotMatch = Boolean(runtime.state?.isPvpBot);
  const wasCoopRaid = Boolean(runtime.state?.isCoopRaid);
  const wasHookWars = Boolean(runtime.state?.isHookWars);
  if (leaveRoom && pvpNet.connected && pvpNet.room) {
    pvpNet.send({ type: "leave_lobby" });
  }
  if (runtime.state) {
    runtime.state.isPvp = false;
    runtime.state.isPvpBot = false;
    runtime.state.isPvpSandbox = false;
    runtime.state.isCoopRaid = false;
    runtime.state.isCoopBotRaid = false;
    runtime.state.isHookWars = false;
    runtime.state.isHookWarsBot = false;
    runtime.state.runEnded = true;
    runtime.state.pvpRoundEnded = true;
    runtime.state.pvpMatchOverShown = false;
  }
  document.body.classList.remove("pvp-active", "hookwars-active");
  const sfHud = document.getElementById("pvp-sf-hud");
  if (sfHud) sfHud.hidden = true;
  const hwHud = document.getElementById("hookwars-hud");
  if (hwHud) hwHud.hidden = true;
  pvpHooks.clearHookWarsCallout?.();
  const coopHud = document.getElementById("coop-raid-hud");
  if (coopHud) coopHud.hidden = true;
  const sbBar = document.getElementById("pvp-sandbox-bar");
  if (sbBar) sbBar.hidden = true;
  if (pvpHooks.updateRoomAndBossHUD) pvpHooks.updateRoomAndBossHUD();
  if (pvpHooks.showMainMenu) pvpHooks.showMainMenu();
  if (openLobby && pvpHooks.openPvpDialog) {
    const hubMode = wasHookWars ? "hookwars" : wasCoopRaid ? "coop" : wasBotMatch ? "solo" : "pvp";
    pvpHooks.openPvpDialog(hubMode === "solo" ? "solo" : "join", { hubMode, roomMode: wasHookWars ? "hookwars" : wasCoopRaid ? "coop" : "pvp" });
  }
}

const CLOUD_WAKE_BACKOFFS_MS = [2500, 4000, 5000, 6500, 8000];

class PvpNetworkClient {
  constructor() {
    this.ws = null;
    this.connected = false;
    this.connecting = false;
    this.waking = false;
    this.retryAttempt = 0;
    this.maxRetries = CLOUD_WAKE_BACKOFFS_MS.length;
    this.retryTimer = null;
    this.connectTimeoutTimer = null;
    this.targetUrl = "";
    this.manualDisconnect = false;
    this.clientId = null;
    this.clientIp = "";
    this.lobbies = [];
    this.room = null;
    this.mySlot = -1;
    this.lastError = "";
    this.syncAccum = 0;
    this.pingTimer = null;
    this.quickMatching = false;
    this.quickMatchMode = null;
    this._lastSyncX = null;
    this._lastSyncY = null;
    this._lastSyncAt = 0;
    this.handlers = new Set();
  }

  subscribe(fn) {
    this.handlers.add(fn);
    return () => this.handlers.delete(fn);
  }

  emitUI(event, data = {}) {
    for (const fn of this.handlers) {
      try { fn(event, data); } catch (err) { console.error(err); }
    }
    if (pvpHooks.onLobbyStateChange) pvpHooks.onLobbyStateChange(event, data);
  }

  clearRetryTimers() {
    if (this.retryTimer) {
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
    if (this.connectTimeoutTimer) {
      clearTimeout(this.connectTimeoutTimer);
      this.connectTimeoutTimer = null;
    }
  }

  pingCloudHealth(wsUrl) {
    if (!wsUrl || !wsUrl.startsWith("wss://")) return;
    const healthUrl = wsUrl.replace(/^wss:/i, "https:").replace(/\/ws$/i, "/health");
    try {
      fetch(healthUrl, { mode: "cors", cache: "no-store" }).catch(() => {});
    } catch {}
  }

  scheduleCloudRetry(wsUrl) {
    if (this.manualDisconnect || !wsUrl || !wsUrl.startsWith("wss://") || this.targetUrl !== wsUrl) {
      return false;
    }
    if (this.retryAttempt >= this.maxRetries) {
      this.waking = false;
      this.connecting = false;
      return false;
    }
    const delay = CLOUD_WAKE_BACKOFFS_MS[this.retryAttempt] || 6000;
    this.retryAttempt += 1;
    this.waking = true;
    this.connecting = true;
    this.lastError = "";
    this.emitUI("waking", { attempt: this.retryAttempt, maxRetries: this.maxRetries });
    this.pingCloudHealth(wsUrl);
    this.clearRetryTimers();
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      if (!this.manualDisconnect && this.targetUrl === wsUrl && !this.connected) {
        this.connect(wsUrl, { isRetry: true });
      }
    }, delay);
    return true;
  }

  connect(rawUrl, { isRetry = false } = {}) {
    const wsUrl = normalizeWsUrl(rawUrl);
    if (!wsUrl) {
      this.lastError = "Enter a Server URL first: use wss://your-worker.workers.dev/ws (Online) or ws://<PC-IP>:8080/ws (Same Wi-Fi).";
      this.emitUI("error", { message: this.lastError });
      return;
    }
    if (
      window.location.protocol === "https:" &&
      !window.Capacitor &&
      !window.AndroidApp &&
      wsUrl.startsWith("ws://") &&
      !/^ws:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/i.test(wsUrl)
    ) {
      this.lastError = "Browser security blocks ws:// from HTTPS pages (Vercel). Use a wss:// Render URL, OR open http://<PC-IP>:8080 directly on your browser.";
      this.emitUI("error", { message: this.lastError });
      return;
    }
    setSavedPvpServerUrl(wsUrl);
    this.disconnect({ preserveRetry: isRetry });
    this.manualDisconnect = false;
    this.targetUrl = wsUrl;
    if (!isRetry) {
      this.retryAttempt = 0;
      this.waking = false;
    }
    this.connecting = true;
    this.lastError = "";
    if (!isRetry && wsUrl.startsWith("wss://")) {
      this.pingCloudHealth(wsUrl);
    }
    this.emitUI(this.waking ? "waking" : "connecting", {
      attempt: this.retryAttempt,
      maxRetries: this.maxRetries,
    });

    try {
      const ws = new WebSocket(wsUrl);
      this.ws = ws;
      let opened = false;
      let retryQueuedForSocket = false;

      if (wsUrl.startsWith("wss://")) {
        this.connectTimeoutTimer = setTimeout(() => {
          if (this.ws === ws && !opened) {
            try { ws.close(); } catch {}
          }
        }, 12000);
      }

      ws.onopen = () => {
        if (this.ws !== ws) return;
        opened = true;
        this.clearRetryTimers();
        this.waking = false;
        this.retryAttempt = 0;
        this.connected = true;
        this.connecting = false;
        this.lastError = "";
        this.send({ type: "list_lobbies" });
        this.startPingLoop();
        this.emitUI("connected");
      };
      ws.onmessage = (ev) => {
        if (this.ws !== ws) return;
        try {
          const msg = JSON.parse(ev.data);
          this.handleMessage(msg);
        } catch {}
      };
      ws.onerror = () => {
        if (this.ws !== ws) return;
        if (!opened && !this.manualDisconnect && wsUrl.startsWith("wss://")) {
          if (!retryQueuedForSocket && this.scheduleCloudRetry(wsUrl)) {
            retryQueuedForSocket = true;
            return;
          }
        }
        const isNative = Boolean(window.Capacitor || window.AndroidApp);
        if (isNative && /^ws:\/\/(localhost|127\.0\.0\.1)(:|\/)/i.test(wsUrl)) {
          this.lastError = "Phone cannot join PC via localhost — enter PC's Wi-Fi IP (e.g. 192.168.x.x) or tap Scan Wi-Fi.";
        } else if (wsUrl.startsWith("ws://") && !wsUrl.includes("localhost") && !wsUrl.includes("127.0.0.1")) {
          this.lastError = "Cannot reach LAN Host — verify same Wi-Fi, allow port 8080 in Firewall, or Host LAN on Phone.";
        } else {
          this.lastError = "Connection failed — check Server URL and ensure host/relay is awake.";
        }
        this.emitUI("error", { message: this.lastError });
      };
      ws.onclose = () => {
        if (this.ws !== ws) return;
        this.clearRetryTimers();
        this.connected = false;
        this.stopPingLoop();
        runtime.netPingMs = null;
        this.room = null;
        this.mySlot = -1;
        if (!opened && !this.manualDisconnect && wsUrl.startsWith("wss://")) {
          if (retryQueuedForSocket || this.scheduleCloudRetry(wsUrl)) {
            retryQueuedForSocket = true;
            return;
          }
        }
        this.waking = false;
        this.connecting = false;
        this.quickMatching = false;
        this.quickMatchMode = null;
        this.emitUI("disconnected");
        if (opened && !this.manualDisconnect && runtime.state?.isPvp && !runtime.state.runEnded && !runtime.state.pvpMatchOverShown) {
          handlePvpConnectionLost();
        }
      };
    } catch (err) {
      this.connecting = false;
      this.waking = false;
      this.lastError = err?.message || "Invalid WebSocket URL.";
      this.emitUI("error", { message: this.lastError });
    }
  }

  disconnect({ preserveRetry = false } = {}) {
    if (!preserveRetry) {
      this.manualDisconnect = true;
      this.targetUrl = "";
      this.waking = false;
      this.retryAttempt = 0;
    }
    this.clearRetryTimers();
    this.stopPingLoop();
    runtime.netPingMs = null;
    if (this.ws) {
      const old = this.ws;
      this.ws = null;
      try { old.close(); } catch {}
    }
    this.connected = false;
    this.connecting = false;
    this.quickMatching = false;
    this.quickMatchMode = null;
    this._lastSyncX = null;
    this._lastSyncY = null;
    this._lastSyncAt = 0;
    this.room = null;
    this.mySlot = -1;
  }

  quickMatch(payload) {
    if (!this.connected) return false;
    this.quickMatching = true;
    this.quickMatchMode = payload?.mode || "pvp";
    this.lastError = "";
    this.send({ type: "quick_match", ...payload });
    this.emitUI("quick_match_queued", { mode: this.quickMatchMode });
    return true;
  }

  cancelQuickMatch() {
    this.quickMatching = false;
    this.quickMatchMode = null;
    if (this.connected) this.send({ type: "cancel_quick_match" });
    this.emitUI("quick_match_cancelled");
  }

  startPingLoop() {
    this.stopPingLoop();
    const doPing = () => {
      if (this.connected) this.send({ type: "ping", t: performance.now() });
    };
    doPing();
    this.pingTimer = setInterval(doPing, 2000);
  }

  stopPingLoop() {
    if (this.pingTimer) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  send(obj) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    try {
      this.ws.send(JSON.stringify(obj));
    } catch {}
  }

  handleMessage(msg) {
    switch (msg.type) {
      case "welcome":
        this.clientId = msg.id;
        this.clientIp = msg.ip || "";
        this.emitUI("welcome", msg);
        break;
      case "pong":
        if (typeof msg.t === "number") {
          runtime.netPingMs = Math.max(1, performance.now() - msg.t);
        }
        break;
      case "lobbies":
        this.lobbies = Array.isArray(msg.lobbies) ? msg.lobbies : [];
        this.emitUI("lobbies", { lobbies: this.lobbies });
        break;
      case "lobby_joined":
        this.quickMatching = false;
        this.quickMatchMode = null;
        this.room = msg.room;
        this.mySlot = msg.slot;
        this.emitUI("lobby_joined", msg);
        break;
      case "quick_match_queued":
        this.quickMatching = true;
        this.quickMatchMode = msg.mode || null;
        this.emitUI("quick_match_queued", msg);
        break;
      case "quick_match_cancelled":
        this.quickMatching = false;
        this.quickMatchMode = null;
        this.emitUI("quick_match_cancelled", msg);
        break;
      case "lobby_update":
        this.room = msg.room;
        if (typeof msg.slot === "number") this.mySlot = msg.slot;
        else if (Array.isArray(msg.room?.players) && msg.room.players.length === 1) this.mySlot = 0;
        if (msg.room?.status === "lobby" && runtime.state?.isPvp && !runtime.state.pvpMatchOverShown) {
          const sc = Array.isArray(msg.room.scores) ? msg.room.scores : (runtime.state.pvpScores || [0, 0]);
          const winSlot = (sc[0] || 0) >= (sc[1] || 0) ? 0 : 1;
          handleRemoteMatchOver({ winnerSlot: winSlot, scores: sc, round: runtime.state.pvpRound || 1, reason: "ko" });
        }
        this.emitUI("lobby_update", msg);
        break;
      case "lobby_left":
        this.room = null;
        this.mySlot = -1;
        this.send({ type: "list_lobbies" });
        this.emitUI("lobby_left");
        break;
      case "error":
        this.lastError = msg.message || "Multiplayer error.";
        this.emitUI("error", msg);
        break;
      case "match_start":
        this.room = msg.room;
        this.mySlot = msg.slot;
        startPvpMatchSession(this.room, this.mySlot);
        this.emitUI("match_start", msg);
        break;
      case "next_round":
        this.room = msg.room;
        this.mySlot = msg.slot;
        startPvpRound(this.room, this.mySlot);
        this.emitUI("next_round", msg);
        break;
      case "round_over":
        handleRemoteRoundOver(msg);
        break;
      case "match_over":
        handleRemoteMatchOver(msg);
        break;
      case "opponent_left":
        this.room = msg.room;
        handleOpponentDisconnected();
        this.emitUI("opponent_left", msg);
        break;
      case "pvp_sync":
        applyRemoteOpponentSync(msg);
        break;
      case "pvp_action":
        applyRemoteOpponentAction(msg);
        break;
      case "pvp_hit":
        applyIncomingPvpHit(msg);
        break;
      case "pvp_server_hp":
        applyServerHpSync(msg);
        break;
      case "coop_boss_sync":
        applyCoopBossSync(msg);
        break;
      case "coop_boss_action":
        applyCoopBossAction(msg);
        break;
      case "coop_boss_hit":
        applyIncomingCoopBossHit(msg);
        break;
      case "coop_revive_progress":
        applyCoopReviveProgress(msg);
        break;
      case "coop_revive_complete":
        applyCoopReviveComplete(msg);
        break;
      case "coop_next_boss":
        handleCoopNextBoss(msg);
        break;
      case "coop_raid_over":
        handleCoopRaidOver(msg);
        break;
    }
  }
}

export const pvpNet = new PvpNetworkClient();

export function createOpponentEntity(playerData, spawn) {
  const safeId = playerData.heroClass === "paladin" ? "gilded" : playerData.heroClass;
  const cls = HERO_CLASSES[safeId] || HERO_CLASSES.gilded;
  const maxHp = 1000;
  return {
    uid: `pvp_rival_${playerData.id || playerData.slot}`,
    id: `pvp_${cls.id}`,
    name: playerData.heroName || cls.name,
    role: "pvp_rival",
    isPvpPlayer: true,
    isSheet: true,
    sprite: `${cls.id}_idle`,
    walkSprite: `${cls.id}_walk`,
    attackSprite: `${cls.id}_attack`,
    heroClass: cls.id,
    x: spawn.x + 0.5,
    y: spawn.y + 0.5,
    targetX: spawn.x + 0.5,
    targetY: spawn.y + 0.5,
    z: 0,
    vx: 0,
    vy: 0,
    kbX: 0,
    kbY: 0,
    facingLeft: playerData.slot === 1,
    aimAngle: playerData.slot === 1 ? Math.PI : 0,
    anim: "idle",
    hp: maxHp,
    maxHp,
    def: 3 + cls.bonusDef,
    frozenTimer: 0,
    stunTimer: 0,
    chilled: 0,
    sunderTimer: 0,
    hurtTimer: 0,
    tempDefTimer: 0,
    manaShieldTimer: 0,
    hasteTimer: 0,
    retributionTimer: 0,
    pvpDmgTimer: 0,
    regenTimer: 0,
    stormField: null,
    leafTempest: null,
    feastWarlock: null,
    bobPhase: 0,
    loadout: Array.isArray(playerData.loadout) && playerData.loadout.length >= 4
      ? [...playerData.loadout]
      : [...(CLASS_DEFAULT_LOADOUTS[cls.id] || DEFAULT_LOADOUT)],
    botAi: { atkCd: 0.75, skillCd: 4.5, dashCd: 3.4, ultCd: 11.0, strafeDir: 1, strafeTimer: 1.4, animTimer: 0 },
  };
}

function pickRandomClassLoadout(heroClassId) {
  const safeId = heroClassId === "paladin" ? "gilded" : heroClassId;
  const fallback = [...(CLASS_DEFAULT_LOADOUTS[safeId] || DEFAULT_LOADOUT)];
  const pool = SPELLS.filter((sp) => sp.heroClass === safeId && !sp.legacy);
  return [1, 2, 3, 4].map((slotNum, idx) => {
    const candidates = pool.filter((sp) => (slotNum === 4 ? sp.isUltimate || sp.slot === 4 : sp.slot === slotNum && !sp.isUltimate));
    if (candidates.length === 0) return fallback[idx];
    return candidates[Math.floor(Math.random() * candidates.length)].id;
  });
}

function buildPvpInitialSpellCooldowns(player) {
  const cds = Object.fromEntries(SPELLS.map((sp) => [sp.id, 0]));
  for (const sp of getActiveSpells(player)) {
    const rank = player?.skillRanks?.[sp.id] || 0;
    if (rank <= 0 || !Array.isArray(sp.cooldowns) || sp.cooldowns.length === 0) continue;
    const rIdx = Math.min(rank - 1, sp.cooldowns.length - 1);
    cds[sp.id] = sp.cooldowns[rIdx];
  }
  return cds;
}

export const COOP_BOSS_ORDER = ["royal_goblin", "foundry_executioner", "void_king", "mirror_self"];

export function spawnCoopBossEntity(level, bossId, bossIndex = 0, totalBosses = 1) {
  const tmpl = ENEMIES[bossId] || ENEMIES.royal_goblin;
  const coopHp = Math.round((tmpl.hp || 1200) * 1.65);
  const bx = level?.coopBossSpawn?.x ?? Math.floor(MAP_W / 2) + 0.5;
  const by = level?.coopBossSpawn?.y ?? Math.floor(MAP_H / 2) - 3.0;
  return {
    ...tmpl,
    uid: `coop_boss_${bossId}_${bossIndex}_${Date.now()}`,
    id: bossId,
    x: bx,
    y: by,
    z: 0,
    hp: coopHp,
    maxHp: coopHp,
    phase2MaxHp: coopHp,
    kbX: 0,
    kbY: 0,
    hurtTimer: 0,
    chilled: 0,
    frozenTimer: 0,
    frozenMaxTimer: 0,
    stunTimer: 0,
    sunderTimer: 0,
    attackTimer: 0.9,
    rangedTimer: 1.5,
    skillTimer: 2.2,
    anim: "idle",
    animTimer: 0,
    facingLeft: false,
    enraged: false,
    isBoss: true,
    coopBossIndex: bossIndex,
    coopTotalBosses: totalBosses,
  };
}

function setupPvpMatchEntities(room, mySlot, isNextRound = false) {
  const isCoop = room.mode === "coop";
  const isHookWars = room.mode === "hookwars";
  const coopBossQueue = isCoop
    ? (room.coopBossId && room.coopBossId !== "gauntlet" ? [room.coopBossId] : [...COOP_BOSS_ORDER])
    : [];
  if (isHookWars && isNextRound && room.isBotMatch && room.isRandomHookMap) {
    room.hookMapId = pickRandomHookMapId();
  }
  const level = isHookWars
    ? buildHookWarsLevel(room.hookMapId || "river")
    : isCoop
      ? buildCoopSanctumLevel(coopBossQueue[0])
      : buildPvpArenaLevel(room.mapId);
  const myInfo = room.players[mySlot];
  const oppSlot = mySlot === 0 ? 1 : 0;
  const oppInfo = room.players[oppSlot];
  const mySpawn = level.pvpSpawns[mySlot];
  const oppSpawn = level.pvpSpawns[oppSlot];

  const player = buildBalancedPvpPlayer(myInfo.heroName, myInfo.heroClass, myInfo.loadout);
  player.x = mySpawn.x + 0.5;
  player.y = mySpawn.y + 0.5;
  player.facingLeft = isCoop ? false : mySlot === 1;
  player.aimAngle = isCoop ? -Math.PI / 2 : mySlot === 1 ? Math.PI : 0;

  const opp = createOpponentEntity(oppInfo, oppSpawn);
  if (isCoop) opp.isCoopAlly = true;
  if (isHookWars) {
    opp.sprite = "reaver_hook_idle";
    opp.walkSprite = "reaver_hook_walk";
    opp.attackSprite = "reaver_hook_cast";
    opp.castSprite = "reaver_hook_cast";
  }
  if (room.isSandbox) {
    opp.x = Math.round(MAP_W * 0.6) + 0.5;
    opp.y = mySpawn.y + 0.5;
    opp.targetX = opp.x;
    opp.targetY = opp.y;
  }
  const initialBoss = isCoop ? spawnCoopBossEntity(level, coopBossQueue[0], 0, coopBossQueue.length) : null;
  level.enemies = initialBoss ? [opp, initialBoss] : [opp];
  if (!isHookWars) {
    computeFOV(level, mySpawn.x, mySpawn.y, isCoop ? 12 : 8);
  }

  const hookMode = parseHookMode(room.hookTimeLimitMin);
  const isSandbox = Boolean(room.isSandbox);
  const introDur = isSandbox ? 0 : isCoop || isHookWars ? 3.8 : isNextRound ? 3.0 : 6.5;
  runtime.state = {
    startedByUser: true,
    isPvp: true,
    isCoopRaid: isCoop,
    isCoopBotRaid: Boolean(isCoop && room.isBotMatch),
    isHookWars,
    isHookWarsBot: Boolean(isHookWars && room.isBotMatch),
    hookWarsScore: [0, 0],
    hookWarsTargetKills: hookMode.goalKills || 5,
    hookWarsGoalKills: hookMode.goalKills,
    hookWarsSuddenDeath: false,
    hookWarsGold: 0,
    hookWarsGoldTimer: 5.0,
    hookWarsUpgrades: { spd: 0, rng: 0, dmg: 0, dash: 0 },
    hookWarsBotGold: 0,
    hookWarsBotUpgrades: { spd: 0, rng: 0, dmg: 0, dash: 0 },
    hookWarsFirstBlood: false,
    hookWarsOppStreak: 0,
    hookWarsHooks: [],
    hookWarsCd: 0,
    hookWarsInFlight: false,
    hookWarsBotCd: 1.4,
    hookWarsBuff: null,
    hookWarsBuffTimer: 0,
    hookWarsStreak: 0,
    hookWarsStats: { thrown: 0, landed: 0, longestDist: 0, bestStreak: 0, runesSnatched: 0, clashes: 0 },
    hookWarsRunes: [],
    hookWarsRune: null,
    hookWarsRuneTimer: 10.0,
    hookWarsEvent: null,
    hookWarsEventTimer: 36.0,
    coopBossId: room.coopBossId || "gauntlet",
    coopBossQueue,
    coopBossIndex: 0,
    coopElapsed: 0,
    coopBossSyncAccum: 0,
    coopReviveTargetProgress: 0,
    coopReviveSyncAccum: 0,
    coopWipeSent: false,
    coopSeals: isCoop
      ? { active: false, timer: 0, cooldown: 6.0, spots: level.coopSealSpots || [] }
      : null,
    isPvpBot: Boolean(!isCoop && !isHookWars && room.isBotMatch),
    isPvpSandbox: isSandbox,
    pvpSandboxNoCd: false,
    pvpSandboxBotActive: false,
    pvpSandboxSpawn: { myX: mySpawn.x + 0.5, myY: mySpawn.y + 0.5, oppX: opp.x, oppY: opp.y },
    pvpSandboxDps: { total: 0, lastHit: 0, startAt: 0, lastAt: 0 },
    pvpBotDifficulty: room.botDifficulty || "hard",
    pvpRoom: room,
    pvpStats: lastPvpMatchStats,
    pvpRoomId: room.id,
    pvpMySlot: mySlot,
    pvpRound: room.round || 1,
    pvpScores: [...(room.scores || [0, 0])],
    pvpRoundEnded: false,
    pvpMatchOverShown: false,
    pvpTimeoutSent: false,
    pvpRoundTimer: isSandbox ? 999 : isHookWars ? (hookMode.goalKills > 0 ? 0 : hookMode.timeSec) : 99,
    pvpRoundBanner: null,
    pvpIntroTimer: introDur,
    pvpIntroEndsAt: isSandbox ? 0 : performance.now() + introDur * 1000,
    pvpPowerups: [],
    pvpPowerupTimer: 0.25,
    pvpNextPowerupId: 1,
    pvpClaimedPowerupIds: new Set(),
    pvpOpponent: opp,
    pvpMyInfo: myInfo,
    pvpOppInfo: oppInfo,
    floor: 1,
    difficulty: "normal",
    isEndless: false,
    level,
    elapsed: 0,
    kills: 0,
    bossFightStarted: false,
    hasBossKey: false,
    bossKeyDrop: null,
    runEnded: false,
    dyingTimer: 0,
    camReveal: null,
    bossIntroTimer: 0,
    hitstop: 0,
    shake: 0,
    mpRegenTimer: 0,
    saveTimer: 0,
    npcCooldown: 0,
    shopCooldown: 0,
    forgeCooldown: 0,
    shrineCooldown: 0,
    stairsCooldown: 0,
    invFullMsgCd: 0,
    lastFovTile: { x: mySpawn.x, y: mySpawn.y },
    seenBosses: new Set(),
    shardsCollected: [false, false, false, false],
    spellCooldowns: buildPvpInitialSpellCooldowns(player),
    player,
    projectiles: [],
    slashes: [],
    rings: [],
    groundDecals: [],
    vfxAnims: [],
    beams: [],
    arrowStorms: [],
    frostZones: [],
    blizzardZones: [],
    electricMarks: [],
    fallingArrows: [],
    enemyHazards: [],
    afterimages: [],
    floatingTexts: [],
    particles: [],
  };
}

function showPvpVsLoadingScreen(room, mySlot, durationMs = 5000) {
  const overlay = document.getElementById("pvp-vs-screen");
  if (!overlay) return;
  const leftInfo = room.players[0] || {};
  const rightInfo = room.players[1] || {};
  const leftClsId = leftInfo.heroClass === "paladin" ? "gilded" : leftInfo.heroClass || "gilded";
  const rightClsId = rightInfo.heroClass === "paladin" ? "gilded" : rightInfo.heroClass || "gilded";
  const leftCls = HERO_CLASSES[leftClsId] || HERO_CLASSES.gilded;
  const rightCls = HERO_CLASSES[rightClsId] || HERO_CLASSES.gilded;
  const map = PVP_MAPS[room.mapId] || PVP_MAPS[0];

  const leftIds = Array.isArray(leftInfo.loadout) && leftInfo.loadout.length >= 4 ? leftInfo.loadout : (CLASS_DEFAULT_LOADOUTS[leftCls.id] || DEFAULT_LOADOUT);
  const rightIds = Array.isArray(rightInfo.loadout) && rightInfo.loadout.length >= 4 ? rightInfo.loadout : (CLASS_DEFAULT_LOADOUTS[rightCls.id] || DEFAULT_LOADOUT);

  const renderSkillsHtml = (ids) =>
    ids
      .map((id) => SPELLS.find((sp) => sp.id === id))
      .filter(Boolean)
      .map(
        (sp) =>
          `<div class="pvp-vs-skill-pill"><img src="${sp.icon}" alt="" /><span>${sp.name}</span></div>`
      )
      .join("");

  const isCoop = room.mode === "coop";
  const isHookWars = room.mode === "hookwars";
  const coopBossNames = {
    gauntlet: "4-Boss Gauntlet · Act I → IV",
    royal_goblin: "Act I · King Grak, Goblin Usurper",
    foundry_executioner: "Act II · Kaelen, Foundry Executioner",
    void_king: "Act III · Malakor, the Hollow King",
    mirror_self: "Act IV · Mirror Champion",
  };
  document.getElementById("pvp-vs-round").textContent = isHookWars
    ? "HOOK WARS — RIVER ARENA"
    : isCoop
      ? "CO-OP BOSS RAID"
      : `ROUND ${room.round || 1} — 1V1 ARENA`;
  const centerBadgeEl = document.getElementById("pvp-vs-center-badge");
  if (centerBadgeEl) {
    centerBadgeEl.textContent = isHookWars ? "HOOK" : isCoop ? "CO-OP" : "VS";
    centerBadgeEl.className = `pvp-vs-badge ${isCoop ? "coop" : ""}`;
  }
  const hookMapCfg = isHookWars
    ? (runtime.state?.level?.hookMapCfg || HOOK_WARS_MAPS.find((m) => m.id === room.hookMapId) || HOOK_WARS_MAPS[0])
    : null;
  document.getElementById("pvp-vs-map-name").textContent = isHookWars
    ? hookMapCfg.name
    : isCoop
      ? "Shattered Crown Sanctum"
      : map.name;
  document.getElementById("pvp-vs-map-sub").textContent = isHookWars
    ? `${hookMapCfg.subtitle} · ${room.hookTimeLimitMin || 2} Min Match`
    : isCoop
      ? (coopBossNames[room.coopBossId] || coopBossNames.gauntlet)
      : map.subtitle;
  const backdropEl = overlay.querySelector(".pvp-vs-backdrop");
  if (backdropEl) {
    backdropEl.style.backgroundImage = map.splash
      ? `linear-gradient(180deg, rgba(11, 15, 26, 0.68), rgba(11, 15, 26, 0.9)), url("${map.splash}")`
      : "";
    backdropEl.style.backgroundSize = "cover";
    backdropEl.style.backgroundPosition = "center";
  }

  const leftIsYou = mySlot === 0;
  const rightIsYou = mySlot === 1;
  const leftCard = document.getElementById("pvp-vs-card-left");
  const rightCard = document.getElementById("pvp-vs-card-right");
  const leftBadge = document.getElementById("pvp-vs-left-badge");
  const rightBadge = document.getElementById("pvp-vs-right-badge");

  if (leftCard) leftCard.className = `pvp-vs-fighter ${leftIsYou ? "you" : "rival"}`;
  if (rightCard) rightCard.className = `pvp-vs-fighter ${rightIsYou ? "you" : "rival"}`;
  if (leftBadge) {
    leftBadge.textContent = leftIsYou ? "YOUR HERO" : isCoop ? "ALLY" : "OPPONENT";
    leftBadge.className = `pvp-vs-side-badge ${leftIsYou || isCoop ? "you" : "rival"}`;
  }
  if (rightBadge) {
    rightBadge.textContent = rightIsYou ? "YOUR HERO" : isCoop ? "ALLY" : "OPPONENT";
    rightBadge.className = `pvp-vs-side-badge ${rightIsYou || isCoop ? "you" : "rival"}`;
  }

  const hookSkillsHtml = `
    <div class="pvp-vs-skill-pill"><img src="assets/reaver-hook-sprites/reaver_hook.png" alt="" /><span>Meat Hook</span></div>
    <div class="pvp-vs-skill-pill"><img src="assets/reaver-hook-sprites/reaver_dash.png" alt="" /><span>Dash</span></div>
  `;
  document.getElementById("pvp-vs-left-name").textContent = `${leftInfo.heroName || leftCls.name}${leftIsYou ? " (You)" : ""}`;
  document.getElementById("pvp-vs-left-class").textContent = isHookWars ? "Hook Butcher · 1,000 HP" : `${leftCls.name} · 1,000 HP`;
  document.getElementById("pvp-vs-left-skills").innerHTML = isHookWars ? hookSkillsHtml : renderSkillsHtml(leftIds);

  document.getElementById("pvp-vs-right-name").textContent = `${rightInfo.heroName || rightCls.name}${rightIsYou ? " (You)" : ""}`;
  document.getElementById("pvp-vs-right-class").textContent = isHookWars ? "Hook Butcher · 1,000 HP" : `${rightCls.name} · 1,000 HP`;
  document.getElementById("pvp-vs-right-skills").innerHTML = isHookWars ? hookSkillsHtml : renderSkillsHtml(rightIds);

  const barEl = document.getElementById("pvp-vs-bar-fill");
  const statusEl = document.getElementById("pvp-vs-status");
  if (barEl) barEl.style.width = "0%";
  if (statusEl) {
    statusEl.textContent = isHookWars
      ? "Entering Hook Wars River..."
      : isCoop
        ? "Entering Shattered Crown Sanctum..."
        : "Entering Arena...";
  }
  overlay.hidden = false;
  sfx.levelUp();

  const leftCtx = document.getElementById("pvp-vs-canvas-left")?.getContext("2d");
  const rightCtx = document.getElementById("pvp-vs-canvas-right")?.getContext("2d");
  const startTs = performance.now();
  let animIdx = 0;
  let lastSprTick = startTs;

  const tick = (now) => {
    const elapsed = now - startTs;
    const pct = Math.min(100, (elapsed / durationMs) * 100);
    if (barEl) barEl.style.width = `${pct.toFixed(1)}%`;
    const remSec = Math.max(1, Math.ceil((durationMs - elapsed) / 1000));
    if (statusEl) statusEl.textContent = pct >= 96 ? "Arena Ready!" : `Preparing Arena... ${remSec}s`;

    if (now - lastSprTick >= 120) {
      lastSprTick = now;
      animIdx = (animIdx + 1) % 24;
    }
    const drawSide = (c, clsId, flip) => {
      if (!c) return;
      c.clearRect(0, 0, 112, 112);
      c.imageSmoothingEnabled = false;
      const sheet = isHookWars
        ? (runtime.assets.reaver_hook_walk || runtime.assets.reaver_hook_idle)
        : (runtime.assets[`${clsId}_walk`] || runtime.assets[`${clsId}_idle`] || runtime.assets.gilded_idle);
      if (sheet) drawSheetFrame(c, sheet, animIdx, 8, 8, 96, 96, flip);
    };
    drawSide(leftCtx, leftCls.id, false);
    drawSide(rightCtx, rightCls.id, true);

    if (elapsed < durationMs && !overlay.hidden) {
      requestAnimationFrame(tick);
    } else {
      overlay.hidden = true;
    }
  };
  requestAnimationFrame(tick);
}

export function triggerCoopBossIntro(boss) {
  const s = runtime.state;
  if (!s?.isCoopRaid || !boss) return;
  boss.phase2MaxHp = boss.maxHp;
  if (pvpHooks.startBossMatch) {
    pvpHooks.startBossMatch(boss, false);
  } else {
    s.bossFightStarted = true;
  }
  const bIdx = (s.coopBossIndex || 0) + 1;
  const bTot = s.coopBossQueue?.length || 1;
  const introAct = document.getElementById("boss-intro-act");
  if (introAct) {
    introAct.textContent = bTot > 1
      ? `BOSS ${bIdx}/${bTot} · SHATTERED CROWN SANCTUM`
      : "CO-OP BOSS RAID · SHATTERED CROWN SANCTUM";
  }
}

export function syncPvpIntroTimer(s = runtime.state) {
  if (!s?.isPvp || !s.pvpIntroEndsAt) return s?.pvpIntroTimer || 0;
  const rem = Math.max(0, (s.pvpIntroEndsAt - performance.now()) / 1000);
  const prev = s.pvpIntroTimer || 0;
  s.pvpIntroTimer = rem;
  if (prev > 0 && rem <= 0) {
    s.pvpIntroEndsAt = 0;
    if (s.isCoopRaid) {
      triggerCoopBossIntro(getActiveCoopBoss(s));
    } else {
      sfx.nova();
      addFloat(s.player.x, s.player.y - 0.55, "FIGHT!", "#fde047");
    }
  }
  return rem;
}

export function startSoloPvpBotMatch({
  heroName,
  heroClass = "mage",
  loadout = null,
  botClass = "random",
  botSkillMode = "random",
  difficulty = "hard",
  mapId = 0,
} = {}) {
  const validHeroes = ["mage", "gilded", "ranger", "reaver"];
  const myClass = validHeroes.includes(heroClass) ? heroClass : "mage";
  const resolvedBotClass = validHeroes.includes(botClass)
    ? botClass
    : validHeroes[Math.floor(Math.random() * validHeroes.length)];
  const botNames = {
    mage: "AI Archmage",
    gilded: "AI Knight",
    ranger: "AI Ranger",
    reaver: "AI Reaver",
  };
  const myLoadout = Array.isArray(loadout) && loadout.length >= 4
    ? [...loadout]
    : [...(CLASS_DEFAULT_LOADOUTS[myClass] || DEFAULT_LOADOUT)];
  const safeSkillMode = botSkillMode === "default" ? "default" : "random";
  const botLoadout = safeSkillMode === "default"
    ? [...(CLASS_DEFAULT_LOADOUTS[resolvedBotClass] || DEFAULT_LOADOUT)]
    : pickRandomClassLoadout(resolvedBotClass);
  const safeMapId = Number.isInteger(Number(mapId)) ? Math.max(0, Math.min(PVP_MAPS.length - 1, Number(mapId))) : 0;
  const safeDiff = ["easy", "normal", "hard", "nightmare"].includes(difficulty) ? difficulty : "hard";

  lastBotMatchConfig = {
    heroName: (heroName || "").trim() || (HERO_CLASSES[myClass]?.name || "Challenger"),
    heroClass: myClass,
    loadout: myLoadout,
    botClass: validHeroes.includes(botClass) ? botClass : "random",
    botSkillMode: safeSkillMode,
    difficulty: safeDiff,
    mapId: safeMapId,
  };

  const room = {
    id: "solo_bot",
    name: `Solo Sparring (${safeDiff.toUpperCase()})`,
    mapId: safeMapId,
    round: 1,
    scores: [0, 0],
    isBotMatch: true,
    botDifficulty: safeDiff,
    players: [
      {
        slot: 0,
        heroName: lastBotMatchConfig.heroName,
        heroClass: myClass,
        loadout: myLoadout,
        ready: true,
      },
      {
        slot: 1,
        heroName: botNames[resolvedBotClass] || "AI Rival",
        heroClass: resolvedBotClass,
        loadout: botLoadout,
        ready: true,
      },
    ],
  };

  startPvpMatchSession(room, 0);
  const botSkillNames = botLoadout
    .map((id) => SPELLS.find((sp) => sp.id === id)?.name)
    .filter(Boolean)
    .join(" · ");
  if (botSkillNames) {
    addLog(`${botNames[resolvedBotClass] || "AI Rival"} skills: ${botSkillNames}`, "info");
  }
}

export function startSoloCoopBotRaid({
  heroName,
  heroClass = "mage",
  loadout = null,
  coopBossId = "gauntlet",
  difficulty = "hard",
} = {}) {
  const validHeroes = ["mage", "gilded", "ranger", "reaver"];
  const myClass = validHeroes.includes(heroClass) ? heroClass : "mage";
  const allyOptions = validHeroes.filter((id) => id !== myClass);
  const allyClass = allyOptions[Math.floor(Math.random() * allyOptions.length)] || "gilded";
  const allyNames = {
    mage: "AI Archmage",
    gilded: "AI Knight",
    ranger: "AI Ranger",
    reaver: "AI Reaver",
  };
  const myLoadout = Array.isArray(loadout) && loadout.length >= 4
    ? [...loadout]
    : [...(CLASS_DEFAULT_LOADOUTS[myClass] || DEFAULT_LOADOUT)];
  const allyLoadout = [...(CLASS_DEFAULT_LOADOUTS[allyClass] || DEFAULT_LOADOUT)];
  const safeBossId = ["gauntlet", "royal_goblin", "foundry_executioner", "void_king", "mirror_self"].includes(coopBossId)
    ? coopBossId
    : "gauntlet";
  const safeDiff = ["easy", "normal", "hard", "nightmare"].includes(difficulty) ? difficulty : "hard";
  const diffLabel = safeDiff[0].toUpperCase() + safeDiff.slice(1);
  const safeHeroName = (heroName || "").trim() || (HERO_CLASSES[myClass]?.name || "Hero");

  lastCoopBotConfig = {
    heroName: safeHeroName,
    heroClass: myClass,
    loadout: myLoadout,
    coopBossId: safeBossId,
    difficulty: safeDiff,
  };

  const room = {
    id: "solo_coop_bot",
    name: `Solo + AI Ally Raid (${safeDiff.toUpperCase()})`,
    mode: "coop",
    coopBossId: safeBossId,
    mapId: 0,
    round: 1,
    scores: [0, 0],
    isBotMatch: true,
    botDifficulty: safeDiff,
    players: [
      {
        slot: 0,
        heroName: safeHeroName,
        heroClass: myClass,
        loadout: myLoadout,
        ready: true,
      },
      {
        slot: 1,
        heroName: `${allyNames[allyClass] || "AI Ally"} (${diffLabel})`,
        heroClass: allyClass,
        loadout: allyLoadout,
        ready: true,
      },
    ],
  };

  startPvpMatchSession(room, 0);
}

export function startSoloHookWarsMatch({ heroName, hookTimeLimitMin = 2, hookMapId = "random", difficulty = "hard" } = {}) {
  const safeMode = hookTimeLimitMin === "kills5" || hookTimeLimitMin === "kills10"
    ? hookTimeLimitMin
    : Math.max(1, Math.min(5, Math.round(Number(hookTimeLimitMin) || 2)));
  const isRandom = !hookMapId || hookMapId === "random";
  const safeMap = isRandom
    ? pickRandomHookMapId()
    : (HOOK_WARS_MAPS.some((m) => m.id === hookMapId) ? hookMapId : "river");
  const safeDiff = ["easy", "normal", "hard", "nightmare"].includes(difficulty) ? difficulty : "hard";
  const diffLabel = safeDiff[0].toUpperCase() + safeDiff.slice(1);
  const safeHeroName = (heroName || "").trim() || "Hooker";

  lastHookBotConfig = {
    heroName: safeHeroName,
    hookTimeLimitMin: safeMode,
    hookMapId: isRandom ? "random" : safeMap,
    difficulty: safeDiff,
  };

  const room = {
    id: "solo_hook_wars",
    name: `Hook Wars vs AI Butcher (${safeDiff.toUpperCase()})`,
    mode: "hookwars",
    hookTimeLimitMin: safeMode,
    hookMapId: safeMap,
    isRandomHookMap: isRandom,
    mapId: 0,
    round: 1,
    scores: [0, 0],
    isBotMatch: true,
    botDifficulty: safeDiff,
    players: [
      {
        slot: 0,
        heroName: safeHeroName,
        heroClass: "reaver",
        loadout: [...(CLASS_DEFAULT_LOADOUTS.reaver || DEFAULT_LOADOUT)],
        ready: true,
      },
      {
        slot: 1,
        heroName: `AI Butcher (${diffLabel})`,
        heroClass: "reaver",
        loadout: [...(CLASS_DEFAULT_LOADOUTS.reaver || DEFAULT_LOADOUT)],
        ready: true,
      },
    ],
  };
  startPvpMatchSession(room, 0);
}

export function startPvpSandboxMatch({
  heroName,
  heroClass = "mage",
  loadout = null,
  botClass = "random",
  botSkillMode = "random",
  difficulty = "hard",
  mapId = 0,
} = {}) {
  const validHeroes = ["mage", "gilded", "ranger", "reaver"];
  const myClass = validHeroes.includes(heroClass) ? heroClass : "mage";
  const resolvedBotClass = validHeroes.includes(botClass)
    ? botClass
    : validHeroes[Math.floor(Math.random() * validHeroes.length)];
  const myLoadout = Array.isArray(loadout) && loadout.length >= 4
    ? [...loadout]
    : [...(CLASS_DEFAULT_LOADOUTS[myClass] || DEFAULT_LOADOUT)];
  const safeSkillMode = botSkillMode === "default" ? "default" : "random";
  const botLoadout = safeSkillMode === "default"
    ? [...(CLASS_DEFAULT_LOADOUTS[resolvedBotClass] || DEFAULT_LOADOUT)]
    : pickRandomClassLoadout(resolvedBotClass);
  const safeMapId = Number.isInteger(Number(mapId)) ? Math.max(0, Math.min(PVP_MAPS.length - 1, Number(mapId))) : 0;
  const safeDiff = ["easy", "normal", "hard", "nightmare"].includes(difficulty) ? difficulty : "hard";

  const room = {
    id: "solo_sandbox",
    name: "Skill Tester Sandbox",
    mapId: safeMapId,
    round: 1,
    scores: [0, 0],
    isBotMatch: true,
    isSandbox: true,
    botDifficulty: safeDiff,
    players: [
      {
        slot: 0,
        heroName: (heroName || "").trim() || (HERO_CLASSES[myClass]?.name || "Challenger"),
        heroClass: myClass,
        loadout: myLoadout,
        ready: true,
      },
      {
        slot: 1,
        heroName: `Target Dummy (${HERO_CLASSES[resolvedBotClass]?.name || "Hero"})`,
        heroClass: resolvedBotClass,
        loadout: botLoadout,
        ready: true,
      },
    ],
  };

  startPvpMatchSession(room, 0);
}

export function switchPvpSandboxClass(heroClassId) {
  const s = runtime.state;
  if (!s?.isPvpSandbox || !s.player) return;
  const valid = ["mage", "gilded", "ranger", "reaver"];
  if (!valid.includes(heroClassId)) return;
  const oldP = s.player;
  const nextLoadout = [...(CLASS_DEFAULT_LOADOUTS[heroClassId] || DEFAULT_LOADOUT)];
  const nextP = buildBalancedPvpPlayer(oldP.name, heroClassId, nextLoadout);
  nextP.x = oldP.x;
  nextP.y = oldP.y;
  nextP.facingLeft = oldP.facingLeft;
  nextP.aimAngle = oldP.aimAngle;
  s.player = nextP;
  if (s.pvpMyInfo) {
    s.pvpMyInfo.heroClass = heroClassId;
    s.pvpMyInfo.loadout = [...nextLoadout];
  }
  s.spellCooldowns = Object.fromEntries(SPELLS.map((sp) => [sp.id, 0]));
  s.projectiles = [];
  s.frostZones = [];
  s.blizzardZones = [];
  s.infernoZones = [];
  s.gravityWells = [];
  s.arrowStorms = [];
  s.fallingArrows = [];
  s.electricMarks = [];
  const sfHud = document.getElementById("pvp-sf-hud");
  if (sfHud?.dataset) delete sfHud.dataset.p1Sig;
  if (pvpHooks.buildSpellButtons) pvpHooks.buildSpellButtons();
  if (pvpHooks.updateUI) pvpHooks.updateUI();
  runtime.uiDirty = true;
  addFloat(nextP.x, nextP.y - 0.55, `${HERO_CLASSES[heroClassId]?.name || heroClassId}!`, "#38bdf8");
}

export function updatePvpSandboxLoadout(newLoadout) {
  const s = runtime.state;
  const p = s?.player;
  if (!s?.isPvpSandbox || !p || !Array.isArray(newLoadout) || newLoadout.length < 4) return;
  p.loadout = [...newLoadout];
  const ranks = {};
  for (const sp of SPELLS) ranks[sp.id] = 0;
  for (const spId of newLoadout) ranks[spId] = 2;
  p.skillRanks = ranks;
  if (s.pvpMyInfo) s.pvpMyInfo.loadout = [...newLoadout];
  if (s.pvpSandboxNoCd) {
    for (const k of Object.keys(s.spellCooldowns || {})) s.spellCooldowns[k] = 0;
  }
  const sfHud = document.getElementById("pvp-sf-hud");
  if (sfHud?.dataset) delete sfHud.dataset.p1Sig;
  if (pvpHooks.buildSpellButtons) pvpHooks.buildSpellButtons();
  if (pvpHooks.updateUI) pvpHooks.updateUI();
  runtime.uiDirty = true;
}

export function togglePvpSandboxNoCd() {
  const s = runtime.state;
  if (!s?.isPvpSandbox) return;
  s.pvpSandboxNoCd = !s.pvpSandboxNoCd;
  if (s.pvpSandboxNoCd && s.player) {
    s.player.dashCd = 0;
    for (const k of Object.keys(s.spellCooldowns || {})) s.spellCooldowns[k] = 0;
  }
  runtime.uiDirty = true;
  if (pvpHooks.updateUI) pvpHooks.updateUI();
}

export function togglePvpSandboxBot() {
  const s = runtime.state;
  if (!s?.isPvpSandbox) return;
  s.pvpSandboxBotActive = !s.pvpSandboxBotActive;
  if (s.pvpOpponent) {
    const clsName = HERO_CLASSES[s.pvpOpponent.heroClass]?.name || "Hero";
    s.pvpOpponent.name = s.pvpSandboxBotActive ? `AI ${clsName}` : `Target Dummy (${clsName})`;
    if (s.pvpOppInfo) s.pvpOppInfo.heroName = s.pvpOpponent.name;
  }
  const sfHud = document.getElementById("pvp-sf-hud");
  if (sfHud?.dataset) delete sfHud.dataset.p2Sig;
  runtime.uiDirty = true;
  if (pvpHooks.updateUI) pvpHooks.updateUI();
}

export function resetPvpSandbox() {
  const s = runtime.state;
  if (!s?.isPvpSandbox) return;
  const p = s.player;
  const opp = s.pvpOpponent;
  const sp = s.pvpSandboxSpawn;
  if (p) {
    const stats = getPlayerStats(p);
    p.hp = stats.maxHp;
    p.mp = stats.maxMp;
    p.dashCd = 0;
    p.stunTimer = 0;
    p.frozenTimer = 0;
    p.slowTimer = 0;
    p.sunderTimer = 0;
    p.pvpPoisonTimer = 0;
    p.pvpBleedTimer = 0;
    p.pvpBurnTimer = 0;
    p.stormField = null;
    p.leafTempest = null;
    p.pyroBeam = null;
    p.feastWarlock = null;
    if (sp) {
      p.x = sp.myX;
      p.y = sp.myY;
    }
  }
  if (opp) {
    opp.hp = opp.maxHp || 1000;
    opp.stunTimer = 0;
    opp.frozenTimer = 0;
    opp.chilled = 0;
    opp.sunderTimer = 0;
    opp.tempDefTimer = 0;
    opp.manaShieldTimer = 0;
    opp.hasteTimer = 0;
    opp.retributionTimer = 0;
    opp.stormField = null;
    opp.leafTempest = null;
    opp.feastWarlock = null;
    opp.ultCharge = null;
    opp.radiantCharge = null;
    opp.valiantCharge = null;
    if (sp) {
      opp.x = sp.oppX;
      opp.y = sp.oppY;
      opp.targetX = sp.oppX;
      opp.targetY = sp.oppY;
    }
  }
  for (const k of Object.keys(s.spellCooldowns || {})) s.spellCooldowns[k] = 0;
  s.projectiles = [];
  s.enemyHazards = [];
  s.frostZones = [];
  s.blizzardZones = [];
  s.infernoZones = [];
  s.gravityWells = [];
  s.arrowStorms = [];
  s.fallingArrows = [];
  s.electricMarks = [];
  s.pvpSandboxDps = { total: 0, lastHit: 0, startAt: 0, lastAt: 0 };
  runtime.uiDirty = true;
  if (pvpHooks.updateUI) pvpHooks.updateUI();
  if (opp) addFloat(opp.x, opp.y - 0.5, "RESET!", "#38bdf8");
}

export function startPvpMatchSession(room, mySlot) {
  clearPvpEndCountdown();
  clearPvpRoundLostRetry();
  clearPvpBotRoundTimer();
  lastPvpMatchStats = { damageDealt: 0, healingDone: 0, critsLanded: 0, hitsLanded: 0, skillsHit: 0 };
  closeModalIfOpen("confirm-dialog", "match_start");
  closeModalIfOpen("end-dialog", "match_start");
  const matchOverlay = document.getElementById("pvp-match-overlay");
  if (matchOverlay) matchOverlay.hidden = true;
  pvpHooks.clearHookWarsCallout?.();
  setupPvpMatchEntities(room, mySlot, false);
  startPvpBgHeartbeat();
  const st = runtime.state;
  const isCoop = room.mode === "coop";
  const isHookWars = room.mode === "hookwars";
  const loadMs = isCoop || isHookWars ? 3800 : 5000;
  if (!room.isSandbox) {
    setTimeout(() => { if (runtime.state === st) syncPvpIntroTimer(st); }, isCoop || isHookWars ? 3840 : 6560);
  }
  runtime.isCanvasVisible = true;
  runtime.lastFrameTime = performance.now();
  document.body.classList.add("pvp-active");
  document.body.classList.toggle("hookwars-active", isHookWars);
  const mpDlg = document.getElementById("pvp-dialog");
  if (mpDlg?.open) mpDlg.close("match_start");
  if (pvpHooks.hideMainMenu) pvpHooks.hideMainMenu();
  if (pvpHooks.buildSpellButtons) pvpHooks.buildSpellButtons();
  if (pvpHooks.updateUI) pvpHooks.updateUI();
  if (pvpHooks.updateRoomAndBossHUD) pvpHooks.updateRoomAndBossHUD();
  runtime.uiDirty = true;
  if (room.isSandbox) {
    const vsOverlay = document.getElementById("pvp-vs-screen");
    if (vsOverlay) vsOverlay.hidden = true;
    addLog("Skill Tester Sandbox ready! Swap classes, skills, or toggle No Cooldown anytime.", "story");
  } else {
    showPvpVsLoadingScreen(room, mySlot, loadMs);
    addLog(
      isCoop
        ? `Co-op Boss Raid started in Shattered Crown Sanctum!`
        : `${room.isBotMatch ? "Solo AI Sparring" : "PvP Duel"} started on ${runtime.state.level.pvpMap.name}! Best of 3 rounds (1,000 HP).`,
      "story"
    );
  }
}

export function startPvpRound(room, mySlot) {
  clearPvpEndCountdown();
  clearPvpRoundLostRetry();
  clearPvpBotRoundTimer();
  closeModalIfOpen("confirm-dialog", "next_round");
  closeModalIfOpen("end-dialog", "next_round");
  const matchOverlay = document.getElementById("pvp-match-overlay");
  if (matchOverlay) matchOverlay.hidden = true;
  pvpHooks.clearHookWarsCallout?.();
  const sfHud = document.getElementById("pvp-sf-hud");
  if (sfHud) {
    delete sfHud.dataset.p1Sig;
    delete sfHud.dataset.p2Sig;
  }
  setupPvpMatchEntities(room, mySlot, true);
  startPvpBgHeartbeat();
  const st = runtime.state;
  setTimeout(() => { if (runtime.state === st) syncPvpIntroTimer(st); }, 3060);
  runtime.isCanvasVisible = true;
  runtime.lastFrameTime = performance.now();
  document.body.classList.add("pvp-active");
  document.body.classList.toggle("hookwars-active", Boolean(runtime.state?.isHookWars || room?.mode === "hookwars"));
  const vsOverlay = document.getElementById("pvp-vs-screen");
  if (vsOverlay) vsOverlay.hidden = true;
  if (pvpHooks.hideMainMenu) pvpHooks.hideMainMenu();
  if (pvpHooks.buildSpellButtons) pvpHooks.buildSpellButtons();
  if (pvpHooks.updateUI) pvpHooks.updateUI();
  if (pvpHooks.updateRoomAndBossHUD) pvpHooks.updateRoomAndBossHUD();
  runtime.uiDirty = true;
  sfx.levelUp();
  addLog(`Round ${room.round || 1} — Get Ready!`, "story");
}

export function notifyLocalPvpDefeat() {
  const s = runtime.state;
  if (!s?.isPvp || s.pvpRoundEnded || s.runEnded) return;
  const p = s.player;
  const stats = getPlayerStats(p);
  const roundNum = s.pvpRound || 1;
  if (s.isPvpBot) {
    p.hp = 0;
    p.anim = "death";
    p.animTimer = 1.2;
    addFloat(p.x, p.y - 0.5, "K.O.!", "#ef4444");
    finishBotPvpRound(s.pvpMySlot === 0 ? 1 : 0, "ko");
    return;
  }
  s.pvpRoundEnded = true;
  p.hp = 0;
  p.anim = "death";
  p.animTimer = 1.2;
  addFloat(p.x, p.y - 0.5, "K.O.!", "#ef4444");
  if (typeof window !== "undefined" && window.__phaserFx?.cameraZoomPulse) {
    window.__phaserFx.cameraZoomPulse(1.08, 280, 560);
  }
  runtime.uiDirty = true;
  if (pvpHooks.updateRoomAndBossHUD) pvpHooks.updateRoomAndBossHUD();
  pvpNet.send({
    type: "pvp_sync",
    round: roundNum,
    x: Math.round(p.x * 100) / 100,
    y: Math.round(p.y * 100) / 100,
    z: Math.round((p.z || 0) * 10) / 10,
    anim: "death",
    facingLeft: Boolean(p.facingLeft),
    aimAngle: Math.round((p.aimAngle || 0) * 1000) / 1000,
    hp: 0,
    maxHp: Math.round(stats.maxHp),
  });
  pvpNet.send({ type: "round_lost", round: roundNum });
  clearPvpRoundLostRetry();
  let retries = 0;
  pvpRoundLostRetryTimer = setInterval(() => {
    const cur = runtime.state;
    if (!cur?.isPvp || cur.runEnded || (cur.pvpRound || 1) !== roundNum) {
      clearPvpRoundLostRetry();
      return;
    }
    if (!pvpNet.connected || retries >= 6) {
      clearPvpRoundLostRetry();
      if (!cur.pvpMatchOverShown && !cur.runEnded) {
        if (pvpNet.room?.status === "lobby") {
          handleRemoteMatchOver({
            winnerSlot: cur.pvpMySlot === 0 ? 1 : 0,
            scores: [...(pvpNet.room.scores || cur.pvpScores || [0, 0])],
            round: roundNum,
            reason: "ko",
          });
        } else {
          handlePvpConnectionLost("Match result timed out. Returning to PvP Lobby.");
        }
      }
      return;
    }
    retries += 1;
    pvpNet.send({ type: "pvp_sync", round: roundNum, hp: 0, maxHp: Math.round(stats.maxHp) });
    pvpNet.send({ type: "round_lost", round: roundNum });
  }, 750);
}

export function notifyLocalPvpTimeout() {
  const s = runtime.state;
  if (!s?.isPvp || s.pvpRoundEnded || s.runEnded) return;
  if (s.isPvpBot) {
    const myHp = Math.max(0, Math.round(s.player?.hp || 0));
    const oppHp = Math.max(0, Math.round(s.pvpOpponent?.hp || 0));
    const winnerSlot = myHp === oppHp ? -1 : myHp > oppHp ? s.pvpMySlot : (s.pvpMySlot === 0 ? 1 : 0);
    finishBotPvpRound(winnerSlot, "timeout");
    return;
  }
  pvpNet.send({
    type: "round_timeout",
    round: s.pvpRound || 1,
    myHp: Math.max(0, Math.round(s.player?.hp || 0)),
    oppHp: Math.max(0, Math.round(s.pvpOpponent?.hp || 0)),
  });
}

function finishBotPvpRound(winnerSlot, reason = "ko") {
  const s = runtime.state;
  if (!s?.isPvpBot || s.pvpRoundEnded || s.runEnded) return;
  s.pvpRoundEnded = true;
  clearPvpBotRoundTimer();
  const scores = [...(s.pvpScores || [0, 0])];
  if (winnerSlot === 0 || winnerSlot === 1) {
    scores[winnerSlot] = (scores[winnerSlot] || 0) + 1;
  }
  s.pvpScores = scores;
  if (s.pvpRoom) {
    s.pvpRoom.scores = [...scores];
  }
  const roundNum = s.pvpRound || 1;
  if (scores[0] >= 2 || scores[1] >= 2) {
    handleRemoteMatchOver({
      winnerSlot,
      scores,
      round: roundNum,
      reason,
    });
    return;
  }
  if (s.pvpRoom) {
    s.pvpRoom.round = roundNum + 1;
    const roomRef = s.pvpRoom;
    s.pvpBotNextRoundAt = performance.now() + 2500;
    pvpBotNextRoundTimer = setTimeout(() => {
      if (runtime.state?.isPvpBot && !runtime.state.runEnded && runtime.state.pvpRoundEnded) {
        runtime.state.pvpBotNextRoundAt = 0;
        startPvpRound(roomRef, 0);
      }
    }, 2600);
  }
  handleRemoteRoundOver({
    winnerSlot,
    isDraw: winnerSlot < 0,
    scores,
    round: roundNum,
    reason,
  });
}

function isPvpBotTileWalkable(level, tx, ty) {
  if (!level?.grid || tx < 1 || ty < 1 || tx >= MAP_W - 1 || ty >= MAP_H - 1) return false;
  if (level.grid[ty]?.[tx] === TILE.WALL) return false;
  if (Array.isArray(level.props) && level.props.some((pr) => pr.solid && !pr.broken && pr.x === tx && pr.y === ty)) {
    return false;
  }
  return true;
}

function tryMovePvpBot(opp, level, dx, dy) {
  const nx = opp.x + dx;
  const ny = opp.y + dy;
  if (isPvpBotTileWalkable(level, Math.floor(nx), Math.floor(opp.y))) opp.x = nx;
  if (isPvpBotTileWalkable(level, Math.floor(opp.x), Math.floor(ny))) opp.y = ny;
  opp.targetX = opp.x;
  opp.targetY = opp.y;
}

const BOT_BUFF_SPELLS = new Set([
  "mana_shield",
  "iron_bastion",
  "sovereign_grace",
  "seal_retribution",
  "battle_rally",
  "pact_of_the_chalice",
  "hematic_shroud",
]);

function castBotUltimateById(spellId, s, opp, p, ang, dmgScale) {
  const sp = SPELLS.find((x) => x.id === spellId);
  const label = sp?.name || "Ultimate";
  if (spellId === "meteor_strike") {
    const rad = 2.5;
    const delay = 0.48;
    const tx = p.x;
    const ty = p.y;
    const facingRight = Math.abs(Math.cos(ang)) > 0.12 ? Math.cos(ang) > 0 : !opp.facingLeft;
    sfx.magicOrb();
    spawnVfxAnim(tx, ty, "vfx_meteor_strike", rad * TILE_SIZE * 2.15, 1.5, {
      flipX: facingRight,
      anchorX: 0.5,
      anchorY: 0.78,
    });
    spawnRing(tx, ty, rad * TILE_SIZE, "rgba(251, 146, 60, 0.8)", delay);
    s.enemyHazards.push({
      x: tx, y: ty, radius: rad, timer: delay, maxTimer: delay,
      color: "#f97316", kind: "meteor",
      dmg: Math.round(135 * dmgScale), isCrit: true, stunDur: 0.9, label,
    });
    addFloat(opp.x, opp.y - 0.55, "METEOR STRIKE!", "#f97316");
    return;
  }
  if (spellId === "arcane_cataclysm") {
    const rad = 3.0;
    const delay = 0.95;
    const tx = p.x;
    const ty = p.y;
    sfx.magicOrb();
    sfx.gravityPull();
    spawnVfxAnim(tx, ty, "vfx_gravity_well", rad * TILE_SIZE * 2.05, delay);
    spawnRing(tx, ty, rad * TILE_SIZE, "#a855f7", delay);
    spawnBurst(tx, ty, "#c084fc", 16, 1.2);
    s.enemyHazards.push({
      x: tx, y: ty, radius: rad, timer: delay, maxTimer: delay,
      color: "#a855f7", kind: "gravity_well", hideCircle: true,
      dmg: Math.round(132 * dmgScale), isCrit: true, stunDur: 1.1, label,
    });
    addFloat(opp.x, opp.y - 0.55, "SINGULARITY!", "#c084fc");
    return;
  }
  if (spellId === "glacial_blizzard") {
    const rad = 3.0;
    const zoneDur = 3.5;
    const tx = p.x;
    const ty = p.y;
    const vfxSize = Math.round(rad * TILE_SIZE * 2.1);
    sfx.blizzard();
    spawnVfxAnim(tx, ty, "vfx_glacial_blizzard", vfxSize, zoneDur, { anchorX: 0.5, anchorY: 0.72, loops: 3 });
    spawnRing(tx, ty, rad * TILE_SIZE, "#38bdf8", 0.45);
    spawnBurst(tx, ty, "#bae6fd", 18, 1.25);
    if (!Array.isArray(s.blizzardZones)) s.blizzardZones = [];
    s.blizzardZones.push({
      x: tx,
      y: ty,
      rad,
      timer: zoneDur,
      dmg: Math.round(125 * dmgScale),
      dotDmg: Math.max(8, Math.round(16 * dmgScale)),
      dotTimer: 0.7,
      sfxTimer: 0.75,
      freezeDur: 2.0,
      chillDur: 3.0,
      freezeAfter: 1.0,
      name: label,
      isEnemy: true,
      exposure: new Map(),
      done: new Set(),
    });
    addFloat(opp.x, opp.y - 0.55, "GLACIAL BLIZZARD!", "#38bdf8");
    return;
  }
  if (spellId === "sacred_tempest") {
    const rad = 2.8;
    const chargeDur = 1.05;
    sfx.divineCharge(chargeDur);
    opp.ultCharge = {
      timer: chargeDur,
      duration: chargeDur,
      radius: rad,
      isBotAttack: true,
      dmg: Math.round(140 * dmgScale),
      stunDur: 1.0,
      label,
    };
    addFloat(opp.x, opp.y - 0.55, "CHARGING...", "#fde047");
    return;
  }
  if (spellId === "skyfall_slam") {
    const rad = 2.8;
    const delay = 0.8;
    const tx = p.x;
    const ty = p.y;
    sfx.ultLeap();
    opp.leap = { progress: 0, duration: delay, radius: rad };
    spawnBurst(opp.x, opp.y, "#fde047", 14, 1.1);
    s.enemyHazards.push({
      x: tx, y: ty, radius: rad, timer: delay, maxTimer: delay,
      color: "#f97316", kind: "skyfall_slam",
      dmg: Math.round(138 * dmgScale), isCrit: true, stunDur: 1.0, label,
    });
    addFloat(opp.x, opp.y - 0.55, "SKYFALL!", "#f97316");
    return;
  }
  if (spellId === "siege_barrage") {
    const rad = 2.6;
    const tx = p.x;
    const ty = p.y;
    sfx.pierceShot();
    sfx.windVolley();
    spawnVfxAnim(tx, ty, "vfx_shockwave_ring", rad * TILE_SIZE * 1.35, 0.38, { alpha: 0.65 });
    if (!s.arrowStorms) s.arrowStorms = [];
    if (!s.fallingArrows) s.fallingArrows = [];
    s.arrowStorms.push({
      x: tx,
      y: ty,
      radius: rad,
      duration: 3.0,
      timer: 3.0,
      tickInterval: 0.35,
      tickTimer: 0,
      spawnTimer: 0,
      isVisualOnly: true,
      onBotTick: (storm) => {
        if (s.pvpRoundEnded || s.runEnded || p.hp <= 0) return;
        if (Math.hypot(p.x - storm.x, p.y - storm.y) <= storm.radius + 0.35) {
          applyIncomingPvpHit({ dmg: Math.round(24 * dmgScale), isCrit: Math.random() < 0.2, source: label, chillDur: 1.4 });
        }
      },
    });
    addFloat(opp.x, opp.y - 0.55, "SIEGE BARRAGE!", "#fde047");
    return;
  }
  if (spellId === "leaf_tempest") {
    const rad = 2.8;
    sfx.windVolley();
    opp.hasteTimer = Math.max(opp.hasteTimer || 0, 2.6);
    opp.leafTempest = {
      timer: 2.6,
      tickInterval: 0.35,
      tickTimer: 0,
      radius: rad,
      dmg: Math.round(36 * dmgScale),
      label,
      isBotAttack: true,
    };
    addFloat(opp.x, opp.y - 0.55, "EMERALD TEMPEST!", "#34d399");
    return;
  }
  if (spellId === "feast_of_the_warlock") {
    const rad = 3.2;
    sfx.playClip("assets/generated/reaver-sfx/sfx_ult_b_feast_of_the_warlock.wav", 0.72);
    opp.hasteTimer = Math.max(opp.hasteTimer || 0, 2.4);
    opp.feastWarlock = {
      timer: 2.4,
      tickInterval: 0.45,
      tickTimer: 0.45,
      radius: rad,
      dmg: Math.round(38 * dmgScale),
      label,
      isBotAttack: true,
    };
    spawnVfxAnim(opp.x, opp.y, "vfx_reaver_slash_2", rad * TILE_SIZE * 1.65, 0.75, {
      loops: 2,
      filter: "sepia(1) saturate(8) hue-rotate(-48deg) brightness(0.98) contrast(1.25)",
      alpha: 0.92,
    });
    spawnVfxAnim(opp.x, opp.y - 0.35, "vfx_doom_mark", 62, 0.95, { followTarget: opp, offsetY: -22, alpha: 0.95 });
    spawnRing(opp.x, opp.y, rad * TILE_SIZE, "#f43f5e", 0.42);
    if (Math.hypot(p.x - opp.x, p.y - opp.y) <= rad + 0.4) {
      const dmg = Math.round(68 * dmgScale);
      applyIncomingPvpHit({ dmg, isCrit: true, source: label, knockX: Math.cos(ang) * 2.5, knockY: Math.sin(ang) * 2.5 });
      opp.hp = Math.min(opp.maxHp || 1000, opp.hp + Math.round(dmg * 0.3));
    }
    addFloat(opp.x, opp.y - 0.55, "WARLOCK FEAST!", "#fb7185");
    return;
  }
  // Default / crimson_eclipse
  const rad = 3.4;
  const chargeDur = 1.5;
  sfx.playClip("assets/generated/reaver-sfx/sfx_ult_a_crimson_eclipse.wav", 0.72);
  opp.ultCharge = {
    timer: chargeDur,
    duration: chargeDur,
    radius: rad,
    isEclipse: true,
    isBotAttack: true,
    dmg: Math.round(145 * dmgScale),
    stunDur: 0.9,
    label,
  };
  spawnRing(opp.x, opp.y, rad * TILE_SIZE, "#f43f5e", 0.35);
  addFloat(opp.x, opp.y - 0.55, "CRIMSON ECLIPSE!", "#fb7185");
}

function castBotSkillById(spellId, s, opp, p, dist, ang, dmgScale) {
  const sp = SPELLS.find((x) => x.id === spellId);
  const label = sp?.name || "Arena Skill";
  switch (spellId) {
    case "arcane_beam":
    case "pyro_beam": {
      sfx.smite();
      const isPyro = spellId === "pyro_beam";
      const maxRange = isPyro ? 6.8 : 6.5;
      const dirX = Math.cos(ang);
      const dirY = Math.sin(ang);
      let endDist = maxRange;
      for (let d = 0.25; d <= maxRange; d += 0.25) {
        const tx = Math.floor(opp.x + dirX * d);
        const ty = Math.floor(opp.y + dirY * d);
        if (tx < 0 || ty < 0 || tx >= MAP_W || ty >= MAP_H || s.level.grid[ty]?.[tx] === TILE.WALL) {
          endDist = Math.max(1.0, d - 0.1);
          break;
        }
      }
      const endX = opp.x + dirX * endDist;
      const endY = opp.y + dirY * endDist;
      const beamPx = Math.max(isPyro ? 128 : 96, Math.round(endDist * TILE_SIZE));
      spawnVfxAnim(
        opp.x + dirX * 0.35,
        opp.y + dirY * 0.35,
        isPyro ? "vfx_pyro_beam" : "vfx_arcane_beam",
        beamPx,
        isPyro ? 1.1 : 0.45,
        isPyro
          ? { angle: ang, anchorX: 0.05, anchorY: 0.67, loops: 2, followTarget: opp, followAim: true }
          : { angle: ang, anchorX: 0, anchorY: 0.5 }
      );
      spawnBurst(endX, endY, isPyro ? "#fb923c" : "#38bdf8", 14, 1.1);
      if (distPointToSegment(p.x, p.y, opp.x, opp.y, endX, endY) <= 0.72) {
        spawnBurst(p.x, p.y, isPyro ? "#fb923c" : "#c084fc", 10, 0.9);
        applyIncomingPvpHit({ dmg: Math.round((isPyro ? 84 : 78) * dmgScale), isCrit: Math.random() < 0.25, source: label, knockX: dirX * 2.8, knockY: dirY * 2.8 });
      }
      return true;
    }
    case "chain_lightning": {
      sfx.zap();
      const segPx = Math.max(64, Math.round(Math.min(7.0, Math.max(1.5, dist)) * TILE_SIZE));
      spawnVfxAnim(opp.x, opp.y, "vfx_chain_lightning", segPx, 0.42, { angle: ang, anchorX: 0, anchorY: 0.5 });
      if (dist <= 7.0) {
        spawnVfxAnim(p.x, p.y, "vfx_lightning_impact", 64, 0.34);
        applyIncomingPvpHit({ dmg: Math.round(72 * dmgScale), isCrit: Math.random() < 0.25, source: label, stunDur: 0.45 });
      }
      return true;
    }
    case "void_rift": {
      const rad = 2.6;
      const tx = p.x;
      const ty = p.y;
      sfx.voidRift();
      spawnVfxAnim(tx, ty, "vfx_void_rift", rad * TILE_SIZE * 1.9, 0.9, { angle: ang });
      spawnRing(tx, ty, rad * TILE_SIZE, "#c084fc", 0.45);
      spawnBurst(tx, ty, "#a855f7", 18, 1.3);
      if (Math.hypot(p.x - tx, p.y - ty) <= rad + 0.4) {
        applyIncomingPvpHit({ dmg: Math.round(76 * dmgScale), isCrit: Math.random() < 0.25, source: label, sunderDur: 3.0, stunDur: 0.45 });
      }
      return true;
    }
    case "inferno_pillar": {
      const rad = 2.3;
      const tx = p.x;
      const ty = p.y;
      sfx.nova();
      spawnVfxAnim(tx, ty + 0.25, "vfx_inferno_pillar", rad * TILE_SIZE * 1.35, 3.0, { anchorX: 0.5, anchorY: 0.88, loops: 3, scaleStart: 0.78, scaleEnd: 1.0 });
      spawnRing(tx, ty, rad * 0.72 * TILE_SIZE, "#ef4444", 0.35);
      spawnBurst(tx, ty, "#fb923c", 14, 1.1);
      s.enemyHazards.push({
        x: tx, y: ty, radius: rad, timer: 0.55, maxTimer: 0.55,
        pulsesLeft: 3, pulseInterval: 0.65, hideCircle: true,
        color: "#fb923c", kind: "inferno_pillar", dmg: Math.round(28 * dmgScale), isCrit: Math.random() < 0.22, label,
      });
      return true;
    }
    case "mana_shield": {
      opp.manaShieldTimer = Math.max(opp.manaShieldTimer || 0, 3.6);
      opp.tempDefTimer = Math.max(opp.tempDefTimer || 0, 3.6);
      sfx.heal();
      spawnVfxAnim(opp.x, opp.y, "vfx_mana_shield", 64, 0.72, { followTarget: opp, anchorX: 0.5, anchorY: 0.6, alpha: 0.88 });
      spawnBurst(opp.x, opp.y, "#818cf8", 14, 1.0);
      spawnRing(opp.x, opp.y, 40, "#818cf8", 0.38);
      addFloat(opp.x, opp.y - 0.4, "MANA SHIELD!", "#818cf8");
      return true;
    }
    case "thunder_storm": {
      const dur = 3.6;
      const baseRad = 2.1;
      const maxRad = 3.6;
      sfx.nova();
      opp.hasteTimer = Math.max(opp.hasteTimer || 0, 2.5);
      opp.stormField = {
        timer: dur,
        duration: dur,
        tickInterval: 0.6,
        tickTimer: 0,
        baseRadius: baseRad,
        maxRadius: maxRad,
        radius: baseRad,
        dmg: Math.round(36 * dmgScale),
        label,
        isBotAttack: true,
      };
      spawnVfxAnim(opp.x, opp.y, "vfx_storm_field", baseRad * TILE_SIZE * 1.9, 0.72, { followTarget: opp, anchorX: 0.5, anchorY: 0.54 });
      return true;
    }
    case "arcane_bolt": {
      sfx.frost();
      const speed = 11.5;
      s.projectiles.push({
        x: opp.x + Math.cos(ang) * 0.4, y: opp.y + Math.sin(ang) * 0.4,
        vx: Math.cos(ang) * speed, vy: Math.sin(ang) * speed,
        radius: 0.25, dmg: Math.round(72 * dmgScale), color: "#38bdf8",
        projKind: "frost_orb", isFrostLance: true, isMagicOrb: true,
        chill: 2.5,
        frostRadius: 2.0,
        frostDuration: 4.0,
        frostFreezeDur: 1.0,
        frostShatterDmg: Math.round(45 * dmgScale),
        life: 7.5 / speed, isEnemy: true, isPvpVisual: false,
        onPvpHit: () => {
          applyIncomingPvpHit({ dmg: Math.round(72 * dmgScale), isCrit: Math.random() < 0.25, source: label, chillDur: 2.0, knockX: Math.cos(ang) * 2.2, knockY: Math.sin(ang) * 2.2 });
        },
      });
      return true;
    }
    case "iron_bastion": {
      opp.tempDefTimer = 3.5;
      sfx.shieldClang();
      spawnVfxAnim(opp.x, opp.y, "vfx_shield_bubble", 86, 0.72);
      spawnBurst(opp.x, opp.y, "#38bdf8", 14, 1.1);
      spawnRing(opp.x, opp.y, 32, "#facc15", 0.35);
      addFloat(opp.x, opp.y - 0.35, "AEGIS BULWARK!", "#38bdf8");
      return true;
    }
    case "radiant_cleave": {
      sfx.heal();
      opp.radiantCharge = { timer: 0.65, duration: 0.65, angle: ang, isBotAttack: true, dmg: Math.round(78 * dmgScale) };
      spawnRing(opp.x, opp.y, 34, "#fb923c", 0.35);
      spawnBurst(opp.x, opp.y, "#fde047", 10, 0.9);
      return true;
    }
    case "valiant_charge": {
      sfx.dash();
      for (let step = 0; step < 6; step++) {
        tryMovePvpBot(opp, s.level, Math.cos(ang) * 0.42, Math.sin(ang) * 0.42);
      }
      sfx.smite();
      s.beams.push({ x: opp.x * TILE_SIZE, y: opp.y * TILE_SIZE, color: "#38bdf8", life: 0.28, maxLife: 0.28 });
      spawnBurst(opp.x, opp.y, "#facc15", 20, 1.4);
      spawnRing(opp.x, opp.y, 1.75 * TILE_SIZE, "#38bdf8", 0.3);
      spawnGroundDecal(opp.x, opp.y, "vfx_spear_impact_crater", 104, 0.95, { scaleStart: 0.55, scaleEnd: 1.05 });
      if (Math.hypot(p.x - opp.x, p.y - opp.y) <= 2.2) {
        applyIncomingPvpHit({ dmg: Math.round(74 * dmgScale), isCrit: Math.random() < 0.25, source: label, stunDur: 0.7, knockX: Math.cos(ang) * 3.8, knockY: Math.sin(ang) * 3.8 });
      }
      return true;
    }
    case "sovereign_grace":
    case "battle_rally": {
      const isRally = spellId === "battle_rally";
      if (isRally) sfx.rallyHorn();
      else sfx.heal();
      if (!isRally) opp.hasteTimer = Math.max(opp.hasteTimer || 0, 3.5);
      if (isRally) opp.pvpDmgTimer = Math.max(opp.pvpDmgTimer || 0, 4.5);
      const healAmt = Math.round((opp.maxHp || 1000) * (isRally ? 0.06 : 0.09));
      opp.hp = Math.min(opp.maxHp || 1000, opp.hp + healAmt);
      spawnVfxAnim(opp.x, opp.y, "vfx_holy_heal", 68, 0.75, { anchorX: 0.5, anchorY: 0.78 });
      spawnBurst(opp.x, opp.y, isRally ? "#fb923c" : "#34d399", 14, 1.0);
      addFloat(opp.x, opp.y - 0.4, isRally ? "BATTLE RALLY!" : `+${healAmt} HP`, isRally ? "#fb923c" : "#4ade80");
      return true;
    }
    case "pact_of_the_chalice": {
      sfx.playClip("assets/generated/reaver-sfx/sfx_3a_pact_of_the_chalice.wav", 0.65);
      const sacrifice = Math.max(1, Math.floor((opp.hp || 100) * 0.08));
      opp.hp = Math.max(1, opp.hp - sacrifice);
      opp.pvpDmgTimer = Math.max(opp.pvpDmgTimer || 0, 5.0);
      opp.hasteTimer = Math.max(opp.hasteTimer || 0, 4.5);
      spawnRing(opp.x, opp.y, 44, "#fb7185", 0.35);
      spawnBurst(opp.x, opp.y, "#ef4444", 12, 1.0);
      addFloat(opp.x, opp.y - 0.45, "BLOOD PACT!", "#fb7185");
      return true;
    }
    case "seal_retribution": {
      sfx.nova();
      opp.retributionTimer = 4.0;
      spawnVfxAnim(opp.x, opp.y, "vfx_shockwave_ring", 2.1 * TILE_SIZE * 1.9, 0.52);
      spawnRing(opp.x, opp.y, 2.1 * TILE_SIZE, "#ef4444", 0.4);
      spawnBurst(opp.x, opp.y, "#ef4444", 16, 1.2);
      if (dist <= 2.3) {
        applyIncomingPvpHit({ dmg: Math.round(62 * dmgScale), isCrit: false, source: label });
      }
      return true;
    }
    case "holy_smite": {
      s.enemyHazards.push({
        x: p.x, y: p.y, radius: 1.25, timer: 0.45, maxTimer: 0.45,
        color: "#facc15", kind: "smite", dmg: Math.round(74 * dmgScale), isCrit: Math.random() < 0.25, label,
      });
      return true;
    }
    case "arrow_volley": {
      sfx.windVolley();
      spawnVfxAnim(opp.x + Math.cos(ang) * 0.45, opp.y + Math.sin(ang) * 0.45, "vfx_air_burst", 76, 0.36, { angle: ang });
      const speed = 13.0;
      for (const offset of [-0.22, 0, 0.22]) {
        const a = ang + offset;
        s.projectiles.push({
          x: opp.x + Math.cos(a) * 0.4, y: opp.y + Math.sin(a) * 0.4,
          vx: Math.cos(a) * speed, vy: Math.sin(a) * speed,
          radius: 0.24, dmg: Math.round(52 * dmgScale), color: "#38bdf8",
          isArrow: true, projKind: "arrow_volley", bouncesLeft: 1,
          life: 0.72, isEnemy: true, isPvpVisual: false,
          onPvpHit: () => applyIncomingPvpHit({ dmg: Math.round(52 * dmgScale), isCrit: Math.random() < 0.22, source: label, knockX: Math.cos(a) * 2.2, knockY: Math.sin(a) * 2.2 }),
        });
      }
      return true;
    }
    case "thorn_burst": {
      sfx.windVolley();
      const speed = 13.8;
      for (const offset of [-0.34, -0.17, 0, 0.17, 0.34]) {
        const a = ang + offset;
        s.projectiles.push({
          x: opp.x + Math.cos(a) * 0.35, y: opp.y + Math.sin(a) * 0.35,
          vx: Math.cos(a) * speed, vy: Math.sin(a) * speed,
          radius: 0.22, dmg: Math.round(42 * dmgScale), color: "#4ade80",
          isArrow: true, projKind: "thorn_shot",
          life: 0.62, isEnemy: true, isPvpVisual: false,
          onPvpHit: () => applyIncomingPvpHit({ dmg: Math.round(42 * dmgScale), isCrit: Math.random() < 0.22, source: label, chillDur: 1.6 }),
        });
      }
      return true;
    }
    case "piercing_shot": {
      sfx.pierceShot();
      spawnVfxAnim(opp.x + Math.cos(ang) * 0.55, opp.y + Math.sin(ang) * 0.55, "vfx_sonic_boom", 88, 0.34, { angle: ang });
      const speed = 15.0;
      s.projectiles.push({
        x: opp.x + Math.cos(ang) * 0.4, y: opp.y + Math.sin(ang) * 0.4,
        vx: Math.cos(ang) * speed, vy: Math.sin(ang) * speed,
        radius: 0.28, dmg: Math.round(78 * dmgScale), color: "#facc15",
        isArrow: true, projKind: "piercing_shot",
        life: 0.8, isEnemy: true, isPvpVisual: false,
        onPvpHit: () => applyIncomingPvpHit({ dmg: Math.round(78 * dmgScale), isCrit: Math.random() < 0.35, source: label, sunderDur: 3.5 }),
      });
      return true;
    }
    case "rapid_slash": {
      sfx.slash();
      opp.hasteTimer = Math.max(opp.hasteTimer || 0, 1.8);
      spawnVfxAnim(opp.x, opp.y, "vfx_rapier_flurry", 88, 0.34, { angle: ang, anchorX: 0.12, anchorY: 0.5 });
      if (dist <= 2.6) {
        applyIncomingPvpHit({ dmg: Math.round(68 * dmgScale), isCrit: Math.random() < 0.25, source: label, chillDur: 1.2, knockX: Math.cos(ang) * 2.2, knockY: Math.sin(ang) * 2.2 });
      }
      return true;
    }
    case "vine_snare": {
      s.enemyHazards.push({
        x: p.x, y: p.y, radius: 2.2, timer: 0.55, maxTimer: 0.55,
        color: "#22c55e", kind: "vine_snare", dmg: Math.round(62 * dmgScale), isCrit: false, stunDur: 1.2, label,
      });
      return true;
    }
    case "sanguine_reap": {
      const vx = opp.x + Math.cos(ang) * 0.9;
      const vy = opp.y + Math.sin(ang) * 0.9;
      const rad = 2.4;
      sfx.playClip("assets/generated/reaver-sfx/sfx_1a_sanguine_reap.wav", 0.65);
      spawnVfxAnim(vx, vy, "vfx_reaver_sanguine_reap", rad * TILE_SIZE * 1.4, 0.42, { angle: ang });
      spawnVfxAnim(vx, vy, "vfx_reaver_blood_vfx1", rad * TILE_SIZE * 1.3, 0.46, { angle: ang, alpha: 0.9 });
      s.slashes.push({ x: opp.x * TILE_SIZE, y: opp.y * TILE_SIZE, angle: ang, radius: rad * TILE_SIZE * 0.9, sheetKey: "vfx_reaver_slash_3", color: "#ef4444", life: 0.28, maxLife: 0.28 });
      if (dist <= 2.5) {
        const reapDmg = Math.round(82 * dmgScale);
        applyIncomingPvpHit({ dmg: reapDmg, isCrit: Math.random() < 0.28, source: label, knockX: Math.cos(ang) * 2.8, knockY: Math.sin(ang) * 2.8 });
        opp.hp = Math.min(opp.maxHp || 1000, opp.hp + Math.round(reapDmg * 0.35));
      }
      return true;
    }
    case "blood_lance": {
      const sx = opp.x + Math.cos(ang) * 0.4;
      const sy = opp.y + Math.sin(ang) * 0.4;
      const speed = 13.0;
      sfx.playClip("assets/generated/reaver-sfx/sfx_1b_blood_lance.wav", 0.65);
      spawnVfxAnim(sx, sy, "vfx_reaver_blood_lance", 72, 0.36, { angle: ang });
      spawnVfxAnim(sx, sy, "vfx_reaver_blood_vfx2", 82, 0.44, { angle: ang, alpha: 0.9 });
      s.projectiles.push({
        x: sx, y: sy, vx: Math.cos(ang) * speed, vy: Math.sin(ang) * speed,
        radius: 0.3, dmg: Math.round(72 * dmgScale), color: "#ef4444",
        isArrow: true, projKind: "piercing_lance",
        life: 0.55, isEnemy: true, isPvpVisual: false,
        onPvpHit: () => applyIncomingPvpHit({ dmg: Math.round(72 * dmgScale), isCrit: false, source: label }),
      });
      return true;
    }
    case "crimson_vortex": {
      const rad = 2.3;
      const tx = p.x;
      const ty = p.y;
      sfx.playClip("assets/generated/reaver-sfx/sfx_2a_crimson_vortex.wav", 0.65);
      const vortexW = rad * TILE_SIZE * 0.95;
      spawnVfxAnim(tx, ty + 0.2, "vfx_bleeding", vortexW * 0.95, 3.0, { anchorX: 0.5, anchorY: 0.88, loops: 4, alpha: 0.92 });
      spawnVfxAnim(tx, ty + 0.25, "vfx_reaver_crimson_vortex", vortexW, 3.0, {
        anchorX: 0.5,
        anchorY: 0.88,
        loops: 4,
        filter: "sepia(1) saturate(8) hue-rotate(-48deg) brightness(1.08) contrast(1.25) drop-shadow(0 0 8px rgba(239,68,68,0.85))",
      });
      spawnRing(tx, ty, rad * TILE_SIZE, "#ef4444", 0.4);
      s.enemyHazards.push({
        x: tx, y: ty, radius: rad, timer: 0.5, maxTimer: 0.5,
        pulsesLeft: 4, pulseInterval: 0.55, hideCircle: true,
        color: "#f43f5e", kind: "crimson_vortex", dmg: Math.round(22 * dmgScale), isCrit: Math.random() < 0.2, label,
      });
      return true;
    }
    case "sanguine_chains": {
      const tx = p.x;
      const ty = p.y;
      const midX = (opp.x + tx) * 0.5;
      const midY = (opp.y + ty) * 0.5;
      const chainPx = Math.max(56, Math.round(Math.hypot(tx - opp.x, ty - opp.y) * TILE_SIZE));
      sfx.playClip("assets/generated/reaver-sfx/sfx_2b_sanguine_chains.wav", 0.65);
      spawnVfxAnim(midX, midY, "vfx_reaver_chain_lash", chainPx, 0.36, { angle: ang, alpha: 0.95 });
      spawnVfxAnim(tx, ty, "vfx_reaver_chain_bind", 2.2 * TILE_SIZE * 1.35, 0.65, { alpha: 0.94 });
      spawnVfxAnim(tx, ty, "vfx_reaver_sanguine_chains", 2.4 * TILE_SIZE * 1.5, 0.55, { alpha: 0.85 });
      if (dist <= 4.6) {
        applyIncomingPvpHit({ dmg: Math.round(68 * dmgScale), isCrit: false, source: label, stunDur: 0.9, knockX: -Math.cos(ang) * 3.0, knockY: -Math.sin(ang) * 3.0 });
      }
      return true;
    }
    case "hematic_shroud": {
      opp.tempDefTimer = Math.max(opp.tempDefTimer || 0, 3.6);
      opp.hasteTimer = Math.max(opp.hasteTimer || 0, 2.4);
      opp.retributionTimer = Math.max(opp.retributionTimer || 0, 4.0);
      sfx.playClip("assets/generated/reaver-sfx/sfx_3b_hematic_shroud.wav", 0.65);
      spawnVfxAnim(opp.x, opp.y, "vfx_reaver_hematic_shroud", 92, 1.1);
      spawnRing(opp.x, opp.y, 38, "#be123c", 0.36);
      addFloat(opp.x, opp.y - 0.4, "HEMATIC SHROUD!", "#fb7185");
      return true;
    }
    default:
      return false;
  }
}

function updatePvpBotAI(dt) {
  const s = runtime.state;
  const opp = s?.pvpOpponent;
  const p = s?.player;
  if (!s?.isPvpBot || !opp || !p || opp.hp <= 0 || p.hp <= 0 || s.pvpRoundEnded || s.runEnded) return;

  // Tick delayed bot AoE hazards in PvP
  if (Array.isArray(s.enemyHazards) && s.enemyHazards.length > 0) {
    for (let i = s.enemyHazards.length - 1; i >= 0; i--) {
      const hz = s.enemyHazards[i];
      hz.timer -= dt;
      if (hz.timer <= 0) {
        if (hz.kind === "meteor") {
          sfx.ultSlam();
          const expSize = hz.radius * TILE_SIZE * 1.85;
          spawnVfxAnim(hz.x, hz.y, "vfx_fire_explosion", expSize, 0.56);
          spawnGroundDecal(hz.x, hz.y, "vfx_ground_slam_shockwave", hz.radius * TILE_SIZE * 1.5, 0.28, { scaleStart: 0.2, scaleEnd: 1.7 });
          spawnRing(hz.x, hz.y, hz.radius * TILE_SIZE, "#f97316", 0.42);
          spawnBurst(hz.x, hz.y, "#facc15", 26, 1.5);
          s.shake = Math.max(s.shake, 11);
        } else if (hz.kind === "smite") {
          sfx.smite();
          spawnBurst(hz.x, hz.y, "#facc15", 18, 1.2);
          spawnRing(hz.x, hz.y, 38, "#facc15", 0.35);
          spawnVfxAnim(hz.x, hz.y, "vfx_divine_beam", 72, 0.58, { anchorX: 0.5, anchorY: 0.92 });
          spawnVfxAnim(hz.x, hz.y, "vfx_holy_nova", 112, 0.55);
          spawnGroundDecal(hz.x, hz.y, "vfx_holy_ground_impact", 84, 0.65, { scaleStart: 0.72, scaleEnd: 1.08, spin: 0.5 });
          s.beams.push({ x: hz.x * TILE_SIZE, y: hz.y * TILE_SIZE, color: "#facc15", life: 0.36, maxLife: 0.36 });
          s.shake = Math.max(s.shake, 4);
        } else if (hz.kind === "vine_snare") {
          sfx.nova();
          spawnVfxAnim(hz.x, hz.y, "vfx_vine_snare", hz.radius * TILE_SIZE * 1.9, 0.95);
          spawnRing(hz.x, hz.y, hz.radius * TILE_SIZE, "#22c55e", 0.4);
          spawnBurst(hz.x, hz.y, "#4ade80", 16, 1.2);
        } else if (hz.kind === "skyfall_slam") {
          opp.leap = null;
          sfx.ultSlam();
          sfx.nova();
          const radPx = hz.radius * TILE_SIZE;
          spawnRing(hz.x, hz.y, radPx * 0.88, "#ffffff", 0.36, { delay: 0, lineWidth: 3.5 });
          spawnRing(hz.x, hz.y, radPx * 1.0, "#fde047", 0.44, { delay: 0.07, lineWidth: 3 });
          spawnRing(hz.x, hz.y, radPx * 1.12, "#f97316", 0.52, { delay: 0.14, lineWidth: 2.8 });
          spawnGroundDecal(hz.x, hz.y, "vfx_ground_slam_shockwave", radPx * 1.45, 0.24, { scaleStart: 0.1, scaleEnd: 2.0 });
          spawnGroundDecal(hz.x, hz.y, "vfx_skyfall_impact", radPx * 2.25, 0.8, { scaleStart: 0.72, scaleEnd: 1.12, spin: 0.35 });
          s.beams.push({ x: hz.x * TILE_SIZE, y: hz.y * TILE_SIZE, color: "#fde047", life: 0.44, maxLife: 0.44 });
          spawnBurst(hz.x, hz.y, "#f97316", 28, 1.6);
          s.shake = Math.max(s.shake, 11);
        } else if (hz.kind === "gravity_well") {
          sfx.voidRift();
          spawnVfxAnim(hz.x, hz.y, "vfx_void_rift", hz.radius * TILE_SIZE * 1.9, 0.7);
          spawnRing(hz.x, hz.y, hz.radius * TILE_SIZE, "#c084fc", 0.42);
          spawnBurst(hz.x, hz.y, "#a855f7", 22, 1.35);
        } else if (hz.kind === "inferno_pillar") {
          sfx.nova();
          spawnVfxAnim(hz.x, hz.y, "vfx_fire_explosion", hz.radius * TILE_SIZE * 1.45, 0.46, { alpha: 0.9 });
          spawnBurst(hz.x, hz.y, "#fb923c", 14, 1.15);
          spawnRing(hz.x, hz.y, hz.radius * TILE_SIZE, "#ef4444", 0.35);
        } else if (hz.kind === "crimson_vortex") {
          spawnBurst(hz.x, hz.y, "#f43f5e", 10, 0.95);
          spawnRing(hz.x, hz.y, hz.radius * TILE_SIZE, "#ef4444", 0.3);
        } else {
          sfx.nova();
          spawnBurst(hz.x, hz.y, hz.color || "#c084fc", 18, 1.25);
          spawnRing(hz.x, hz.y, hz.radius * TILE_SIZE, hz.color || "#c084fc", 0.38);
        }
        if (Math.hypot(p.x - hz.x, p.y - hz.y) <= hz.radius + 0.35) {
          const knockAng = Math.atan2(p.y - hz.y, p.x - hz.x);
          const isDotPulse = hz.kind === "inferno_pillar" || hz.kind === "crimson_vortex";
          applyIncomingPvpHit({
            dmg: hz.dmg,
            isCrit: Boolean(hz.isCrit),
            source: hz.label || "Arena Skill",
            knockX: isDotPulse ? 0 : Math.cos(knockAng) * 3.2,
            knockY: isDotPulse ? 0 : Math.sin(knockAng) * 3.2,
            stunDur: hz.stunDur || 0,
            chillDur: hz.chillDur || 0,
            noIFrames: isDotPulse,
          });
        }
        if ((hz.pulsesLeft || 0) > 0) {
          hz.pulsesLeft -= 1;
          const nextTimer = hz.pulseInterval || 0.55;
          hz.timer = nextTimer;
          hz.maxTimer = nextTimer;
        } else {
          s.enemyHazards.splice(i, 1);
        }
      }
    }
  }

  const ai = opp.botAi || (opp.botAi = { atkCd: 0.75, skillCd: 2.2, dashCd: 3.4, ultCd: 9.0, strafeDir: 1, strafeTimer: 1.4, animTimer: 0 });
  opp.sunderTimer = Math.max(0, (opp.sunderTimer || 0) - dt);
  opp.tempDefTimer = Math.max(0, (opp.tempDefTimer || 0) - dt);
  opp.manaShieldTimer = Math.max(0, (opp.manaShieldTimer || 0) - dt);
  opp.hasteTimer = Math.max(0, (opp.hasteTimer || 0) - dt);
  opp.pvpDmgTimer = Math.max(0, (opp.pvpDmgTimer || 0) - dt);
  ai.animTimer = Math.max(0, (ai.animTimer || 0) - dt);
  if (ai.animTimer <= 0) opp.anim = "idle";

  // Apply knockback decay safely inside arena
  if (Math.abs(opp.kbX || 0) > 0.05 || Math.abs(opp.kbY || 0) > 0.05) {
    tryMovePvpBot(opp, s.level, (opp.kbX || 0) * dt * 2.4, (opp.kbY || 0) * dt * 2.4);
    opp.kbX *= Math.max(0, 1 - dt * 10);
    opp.kbY *= Math.max(0, 1 - dt * 10);
  }

  if (opp.stunTimer > 0 || opp.frozenTimer > 0) return;
  if (s.isPvpSandbox && !s.pvpSandboxBotActive) return;

  const diffKey = s.pvpBotDifficulty || "hard";
  const cfg = diffKey === "nightmare"
    ? { dmgMult: 1.15, cdMult: 0.8, speedMult: 1.08 }
    : diffKey === "easy"
      ? { dmgMult: 0.58, cdMult: 1.6, speedMult: 0.8 }
      : diffKey === "normal"
        ? { dmgMult: 0.78, cdMult: 1.28, speedMult: 0.9 }
        : { dmgMult: 0.96, cdMult: 1.0, speedMult: 1.0 };

  ai.atkCd = Math.max(0, ai.atkCd - dt);
  ai.skillCd = Math.max(0, ai.skillCd - dt);
  ai.dashCd = Math.max(0, ai.dashCd - dt);
  ai.ultCd = Math.max(0, ai.ultCd - dt);
  if (ai.spellCds) {
    for (const k of Object.keys(ai.spellCds)) {
      if (ai.spellCds[k] > 0) ai.spellCds[k] = Math.max(0, ai.spellCds[k] - dt);
    }
  }
  ai.strafeTimer -= dt;
  if (ai.strafeTimer <= 0) {
    ai.strafeTimer = 1.1 + Math.random() * 1.1;
    ai.strafeDir = Math.random() < 0.5 ? 1 : -1;
  }

  const dx = p.x - opp.x;
  const dy = p.y - opp.y;
  const dist = Math.hypot(dx, dy);
  const ang = Math.atan2(dy, dx);
  opp.aimAngle = ang;
  opp.facingLeft = Math.cos(ang) < 0;

  const clsId = opp.heroClass || "gilded";
  const isRanged = clsId === "mage" || clsId === "ranger";
  const speed = (4.2 + (opp.hasteTimer > 0 ? 1.1 : 0)) * (opp.chilled > 0 ? 0.65 : 1) * cfg.speedMult;

  // Check if a powerup vial is nearby to contest
  let targetPowerup = null;
  if (Array.isArray(s.pvpPowerups) && s.pvpPowerups.length > 0) {
    for (const pu of s.pvpPowerups) {
      const puDist = Math.hypot(pu.x + 0.5 - opp.x, pu.y + 0.5 - opp.y);
      if (puDist <= 4.8 && (!targetPowerup || puDist < targetPowerup.d)) {
        targetPowerup = { pu, d: puDist };
      }
    }
  }

  let moveX = 0;
  let moveY = 0;
  if (targetPowerup) {
    const pAng = Math.atan2(targetPowerup.pu.y + 0.5 - opp.y, targetPowerup.pu.x + 0.5 - opp.x);
    moveX = Math.cos(pAng);
    moveY = Math.sin(pAng);
    if (targetPowerup.d <= 0.85) {
      const idx = s.pvpPowerups.indexOf(targetPowerup.pu);
      if (idx >= 0) s.pvpPowerups.splice(idx, 1);
      const pu = targetPowerup.pu;
      spawnRing(pu.x + 0.5, pu.y + 0.5, 38, pu.color, 0.35);
      spawnBurst(pu.x + 0.5, pu.y + 0.5, pu.color, 14, 1.1);
      if (pu.kind === "hp") {
        const heal = Math.max(20, Math.round((opp.maxHp || 1000) * ((pu.hpPct || 12) / 100)));
        opp.hp = Math.min(opp.maxHp || 1000, opp.hp + heal);
        addFloat(opp.x, opp.y - 0.5, `+${heal} HP`, pu.color);
      } else if (pu.kind === "damage") {
        opp.pvpDmgTimer = 7.0;
      } else if (pu.kind === "haste") {
        opp.hasteTimer = 6.0;
      } else if (pu.kind === "ward") {
        opp.tempDefTimer = 6.0;
      } else if (pu.kind === "regen") {
        opp.hp = Math.min(opp.maxHp || 1000, opp.hp + 90);
      }
    }
  } else if (isRanged) {
    const desired = 4.9;
    const radial = dist < desired - 0.9 ? -0.85 : dist > desired + 1.0 ? 0.9 : 0;
    const perpX = -Math.sin(ang) * ai.strafeDir;
    const perpY = Math.cos(ang) * ai.strafeDir;
    moveX = Math.cos(ang) * radial + perpX * 0.65;
    moveY = Math.sin(ang) * radial + perpY * 0.65;
  } else {
    const desired = 1.45;
    const radial = dist > desired ? 1 : dist < 0.85 ? -0.5 : 0;
    const perpX = -Math.sin(ang) * ai.strafeDir;
    const perpY = Math.cos(ang) * ai.strafeDir;
    moveX = Math.cos(ang) * radial + perpX * 0.55;
    moveY = Math.sin(ang) * radial + perpY * 0.55;
  }

  const mLen = Math.hypot(moveX, moveY);
  if (mLen > 0.05) {
    tryMovePvpBot(opp, s.level, (moveX / mLen) * speed * dt, (moveY / mLen) * speed * dt);
    if (ai.animTimer <= 0) opp.anim = "walk";
  }

  const dmgScale = cfg.dmgMult * (opp.pvpDmgTimer > 0 ? 1.25 : 1);

  // Dash / Blink tactical repositioning (matching player dash VFX)
  if (ai.dashCd <= 0 && ((isRanged && dist < 2.6) || (!isRanged && dist > 4.2))) {
    ai.dashCd = (isRanged ? 5.2 : 4.8) * cfg.cdMult;
    const dashDir = isRanged ? -1 : 1;
    const dashAng = dashDir < 0 ? ang + Math.PI : ang;
    const startX = opp.x;
    const startY = opp.y;
    sfx.dash();
    if (clsId === "mage") {
      spawnVfxAnim(startX, startY, "vfx_blink_dash", 84, 0.48, { angle: dashAng });
    } else if (clsId === "reaver") {
      spawnVfxAnim(startX, startY, "vfx_reaver_new_vfx1_start", 72, 0.36, { alpha: 0.9 });
      spawnVfxAnim(startX, startY, "vfx_dark_1", 68, 0.42, {
        filter: "sepia(1) saturate(6) hue-rotate(-38deg) brightness(0.98) contrast(1.12)",
        alpha: 0.92,
      });
    } else if (clsId === "ranger") {
      spawnVfxAnim(startX, startY, "vfx_air_burst", 76, 0.36, { angle: dashAng });
    } else {
      spawnRing(startX, startY, 30, "#facc15", 0.28);
    }
    for (let step = 0; step < 6; step++) {
      s.afterimages.push({
        x: opp.x,
        y: opp.y,
        facingLeft: opp.facingLeft,
        frame: runtime.animFrame,
        heroClass: opp.heroClass,
        life: 0.2,
        maxLife: 0.2,
      });
      if (s.afterimages.length > 14) s.afterimages.shift();
      tryMovePvpBot(opp, s.level, Math.cos(ang) * dashDir * 0.42, Math.sin(ang) * dashDir * 0.42);
    }
    if (clsId === "mage") {
      spawnVfxAnim(opp.x, opp.y, "vfx_shockwave_ring", 96, 0.34, { alpha: 0.7 });
    } else if (clsId === "gilded") {
      spawnVfxAnim(opp.x, opp.y, "vfx_shield_bubble", 68, 0.42, { alpha: 0.7 });
      spawnBurst(opp.x, opp.y, "#facc15", 10, 1.0);
    }
    if (clsId === "reaver" && Math.hypot(p.x - opp.x, p.y - opp.y) <= 1.8) {
      applyIncomingPvpHit({ dmg: Math.round(36 * dmgScale), isCrit: false, source: "Bloodstep" });
      opp.hp = Math.min(opp.maxHp || 1000, opp.hp + 28);
    }
  }

  // Ultimate ability (uses AI's rolled slot-4 ultimate from opp.loadout)
  if (ai.ultCd <= 0 && dist <= 7.2 && !opp.ultCharge) {
    ai.ultCd = 11.5 * cfg.cdMult;
    opp.anim = "attack";
    ai.animTimer = 0.45;
    const defaultUlt = CLASS_DEFAULT_LOADOUTS[clsId]?.[3] || "sacred_tempest";
    const ultId = opp.loadout?.[3] || defaultUlt;
    castBotUltimateById(ultId, s, opp, p, ang, dmgScale);
    return;
  }

  // Signature Skill rotation (uses AI's rolled 3 active skills from opp.loadout with real per-skill cooldowns)
  if (ai.skillCd <= 0 && dist <= (isRanged ? 8.0 : 4.2) && !opp.radiantCharge && !opp.ultCharge) {
    if (!ai.spellCds) ai.spellCds = {};
    const kit = Array.isArray(opp.loadout) && opp.loadout.length >= 3
      ? opp.loadout.slice(0, 3)
      : (CLASS_DEFAULT_LOADOUTS[clsId] || DEFAULT_LOADOUT).slice(0, 3);
    const isSpellReady = (id) => (ai.spellCds[id] || 0) <= 0
      && !(id === "mana_shield" && opp.manaShieldTimer > 0)
      && !(id === "iron_bastion" && opp.tempDefTimer > 0);
    const lowHp = opp.hp < (opp.maxHp || 1000) * 0.6;
    let pickedId = lowHp ? kit.find((id) => BOT_BUFF_SPELLS.has(id) && isSpellReady(id)) : null;
    if (!pickedId) {
      for (let step = 1; step <= kit.length; step++) {
        const idx = ((ai.skillIdx || 0) + step) % Math.max(1, kit.length);
        const cand = kit[idx];
        if (!isSpellReady(cand)) continue;
        if (BOT_BUFF_SPELLS.has(cand) && opp.hp > (opp.maxHp || 1000) * 0.85) continue;
        ai.skillIdx = idx;
        pickedId = cand;
        break;
      }
    }
    if (pickedId) {
      const sp = SPELLS.find((x) => x.id === pickedId);
      const rankCd = sp?.cooldowns?.[Math.min(1, (sp.cooldowns?.length || 1) - 1)] || 7.0;
      ai.spellCds[pickedId] = rankCd * cfg.cdMult;
      ai.skillCd = 3.6 * cfg.cdMult;
      opp.anim = "attack";
      ai.animTimer = 0.28;
      castBotSkillById(pickedId, s, opp, p, dist, ang, dmgScale);
      return;
    }
  }

  // Basic Attack (matching hero weapon slashes & projectiles)
  if (ai.atkCd <= 0) {
    if (!isRanged && dist <= 2.05) {
      ai.atkCd = 0.72 * cfg.cdMult;
      opp.anim = "attack";
      ai.animTimer = 0.24;
      opp._slashFlip = !opp._slashFlip;
      opp._comboCount = ((opp._comboCount || 0) + 1) % 3;
      const slashVariant = clsId === "gilded" && opp._comboCount === 2 ? "steel_cyan" : "gold";
      const slashSheetKey = clsId === "reaver"
        ? (opp._comboCount === 0 ? "vfx_reaver_slash_3" : opp._comboCount === 1 ? "vfx_reaver_slash_2" : "vfx_reaver_slash_1")
        : (opp._comboCount === 2 ? "vfx_sword_combo" : "vfx_quickdraw_slash");
      const slashColor = clsId === "reaver"
        ? (opp._comboCount === 0 ? "#ef4444" : "#f43f5e")
        : (slashVariant === "steel_cyan" ? "#38bdf8" : "#fde047");
      const slashLife = slashSheetKey === "vfx_sword_combo" ? 0.25 : 0.21;
      sfx.slash();
      s.slashes.push({
        x: opp.x * TILE_SIZE,
        y: opp.y * TILE_SIZE,
        angle: ang,
        radius: clsId === "reaver" && opp._comboCount === 0 ? 46 : 38,
        variant: slashVariant,
        sheetKey: slashSheetKey,
        flipY: Boolean(opp._slashFlip),
        color: slashColor,
        life: slashLife,
        maxLife: slashLife,
      });
      const isCrit = Math.random() < 0.24;
      const base = Math.round((clsId === "reaver" ? 44 : 46) * (isCrit ? 1.45 : 1) * dmgScale);
      applyIncomingPvpHit({ dmg: base, isCrit, source: clsId === "reaver" ? "Blood Scythe" : "Gilded Blade", knockX: Math.cos(ang) * 2.6, knockY: Math.sin(ang) * 2.6 });
      if (clsId === "reaver" && opp._comboCount === 0) {
        const waveSpeed = 13.5;
        const wx = opp.x + Math.cos(ang) * 0.55;
        const wy = opp.y + Math.sin(ang) * 0.55;
        spawnVfxAnim(wx, wy, "vfx_reaver_slash_3", 84, 0.34, {
          angle: ang,
          filter: "sepia(1) saturate(8) hue-rotate(-48deg) brightness(0.95) contrast(1.25)",
        });
        spawnRing(wx, wy, 42, "#ef4444", 0.28);
        s.projectiles.push({
          x: wx, y: wy, vx: Math.cos(ang) * waveSpeed, vy: Math.sin(ang) * waveSpeed,
          radius: 0.45, color: "#ef4444", isArrow: true, projKind: "blood_wave",
          life: 0.42, isEnemy: true, isPvpVisual: false,
          onPvpHit: () => applyIncomingPvpHit({ dmg: Math.round(38 * dmgScale), isCrit: false, source: "Sanguine Wave" }),
        });
      }
    } else if (isRanged && dist <= 8.5) {
      ai.atkCd = 0.78 * cfg.cdMult;
      opp.anim = "attack";
      ai.animTimer = 0.22;
      opp._shotCount = (opp._shotCount || 0) + 1;
      const isThird = opp._shotCount % 3 === 0;
      const isCrit = Math.random() < 0.24;
      const base = Math.round((clsId === "mage" ? 38 : 36) * (isThird ? 1.2 : 1) * (isCrit ? 1.45 : 1) * dmgScale);
      const speed = clsId === "ranger" ? (isThird ? 14.5 : 13.0) : 12.0;
      if (clsId === "ranger") sfx.arrow();
      else sfx.magicOrb();
      s.projectiles.push({
        x: opp.x + Math.cos(ang) * 0.42, y: opp.y + Math.sin(ang) * 0.42,
        vx: Math.cos(ang) * speed, vy: Math.sin(ang) * speed,
        radius: clsId === "ranger" ? 0.22 : (isThird ? 0.32 : 0.26),
        dmg: base,
        color: clsId === "mage" ? (isThird ? "#c084fc" : "#38bdf8") : (isThird ? "#4ade80" : "#fde047"),
        isArrow: clsId === "ranger",
        isMagicOrb: clsId === "mage",
        projKind: clsId === "mage" ? (isThird ? "arcane_orb" : "magic_missile") : (isThird ? "piercing_shot" : "arrow"),
        pierce: isThird,
        hitIds: isThird ? new Set() : null,
        life: 0.92, isEnemy: true, isPvpVisual: false,
        onPvpHit: () => applyIncomingPvpHit({ dmg: base, isCrit, source: clsId === "mage" ? (isThird ? "Arcane Resonance" : "Frost Bolt") : (isThird ? "Keen Quiver" : "Sylvan Arrow") }),
      });
    }
  }
}

function detonateBotUltCharge(opp, uc, s) {
  const radius = uc.radius || 2.8;
  const radPx = radius * TILE_SIZE;
  const lp = s.player;
  if (uc.isEclipse) {
    s.shake = Math.max(s.shake || 0, 12);
    sfx.ultSlam();
    spawnRing(opp.x, opp.y, radPx, "#f43f5e", 0.45, { lineWidth: 2.4 });
    spawnRing(opp.x, opp.y, radPx * 1.15, "#be123c", 0.5, { delay: 0.06, lineWidth: 1.8 });
    spawnVfxAnim(opp.x, opp.y, "vfx_bat_swarm", radPx * 1.75, 0.65, { anchorX: 0.5, anchorY: 0.82, alpha: 0.95 });
    spawnBurst(opp.x, opp.y, "#f43f5e", 24, 1.35);
  } else {
    s.shake = Math.max(s.shake || 0, 14);
    sfx.divineSlam();
    spawnGroundDecal(opp.x, opp.y, "scorch", radPx * 0.85, 2.4);
    spawnRing(opp.x, opp.y, radPx * 0.95, "#ffffff", 0.34, { delay: 0, lineWidth: 2.0 });
    spawnRing(opp.x, opp.y, radPx * 1.12, "#fde047", 0.44, { delay: 0.08, lineWidth: 1.8 });
    spawnVfxAnim(opp.x, opp.y, "vfx_ground_slam_shockwave", radPx * 2.05, 0.56, { alpha: 0.88 });
    spawnVfxAnim(opp.x, opp.y, "vfx_holy_ground_impact", radPx * 1.85, 0.62, { alpha: 0.9 });
    spawnVfxAnim(opp.x, opp.y, "vfx_divine_beam", radPx * 1.35, 0.68, { anchorX: 0.5, anchorY: 0.92, alpha: 0.85 });
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
      spawnVfxAnim(opp.x + Math.cos(a) * radius * 0.62, opp.y + Math.sin(a) * radius * 0.62, "vfx_holy_impact", 64, 0.48, { alpha: 0.85 });
    }
    spawnBurst(opp.x, opp.y, "#fde047", 14, 1.25);
  }
  if (lp && lp.hp > 0 && !s.pvpRoundEnded) {
    const dx = lp.x - opp.x;
    const dy = lp.y - opp.y;
    const dist = Math.hypot(dx, dy);
    if (dist <= radius + 0.35) {
      const nx = dist > 0.01 ? dx / dist : 0;
      const ny = dist > 0.01 ? dy / dist : 0;
      applyIncomingPvpHit({
        dmg: uc.dmg || 135,
        isCrit: true,
        source: uc.label || (uc.isEclipse ? "Crimson Eclipse" : "Divine Cataclysm"),
        knockX: nx * 4.5,
        knockY: ny * 4.5,
        stunDur: uc.stunDur || 1.0,
      });
    }
  }
}

function detonateBotRadiantCharge(opp, rc, s) {
  const dirX = Math.cos(rc.angle || 0);
  const dirY = Math.sin(rc.angle || 0);
  const waveSpeed = 10.8;
  const waveRange = 6.5;
  sfx.slash();
  sfx.nova();
  s.shake = Math.max(s.shake || 0, 5.5);
  s.slashes.push({
    x: (opp.x + dirX * 0.45) * TILE_SIZE,
    y: (opp.y + dirY * 0.45) * TILE_SIZE,
    angle: rc.angle || 0,
    radius: 44,
    variant: "gold",
    color: "#fb923c",
    life: 0.24,
    maxLife: 0.24,
  });
  spawnBurst(opp.x + dirX * 0.5, opp.y + dirY * 0.5, "#fb923c", 16, 1.2);
  spawnRing(opp.x, opp.y, 38, "#fde047", 0.28);
  spawnVfxAnim(opp.x + dirX * 0.45, opp.y + dirY * 0.45, "vfx_greatsword_sweep", 104, 0.38, { angle: rc.angle || 0 });
  s.projectiles.push({
    x: opp.x + dirX * 0.65,
    y: opp.y + dirY * 0.65,
    vx: dirX * waveSpeed,
    vy: dirY * waveSpeed,
    dmg: rc.dmg || 74,
    color: "#fb923c",
    radius: 0.95,
    life: waveRange / waveSpeed,
    maxLife: waveRange / waveSpeed,
    isEnemy: true,
    isPvpVisual: false,
    isSlashWave: true,
    pierce: true,
    hitIds: new Set(),
    onPvpHit: () => applyIncomingPvpHit({
      dmg: rc.dmg || 74,
      isCrit: Math.random() < 0.25,
      source: "Radiant Cleave",
      knockX: dirX * 3.5,
      knockY: dirY * 3.5,
      sunderDur: 5.0,
    }),
  });
}

export function updatePvpFrame(dt) {
  const s = runtime.state;
  if (!s?.isPvp) return;

  if (s.isPvpSandbox) {
    s.pvpRoundTimer = 999;
    const now = performance.now();
    const dps = s.pvpSandboxDps;
    if (dps && dps.lastAt > 0 && now - dps.lastAt > 4500) {
      dps.total = 0;
      dps.startAt = 0;
      dps.lastAt = 0;
      runtime.uiDirty = true;
    }
    const oppRef = s.pvpOpponent;
    if (oppRef && oppRef.hp < (oppRef.maxHp || 1000) && (!dps?.lastAt || now - dps.lastAt > 2500)) {
      oppRef.hp = Math.min(oppRef.maxHp || 1000, oppRef.hp + (oppRef.maxHp || 1000) * dt * 0.9);
      runtime.uiDirty = true;
    }
  }

  if (s.isPvpBot && s.pvpRoundEnded && !s.runEnded && s.pvpBotNextRoundAt && performance.now() >= s.pvpBotNextRoundAt) {
    s.pvpBotNextRoundAt = 0;
    if (s.pvpRoom) {
      startPvpRound(s.pvpRoom, 0);
      return;
    }
  }

  if (!s.pvpRoundEnded && !s.runEnded && s.player && s.player.hp <= 0) {
    notifyLocalPvpDefeat();
  }
  if (!s.pvpRoundEnded && !s.runEnded && s.pvpOpponent && s.pvpOpponent.hp <= 0 && pvpNet.connected) {
    const now = performance.now();
    if (!s.pvpOppZeroSince) {
      s.pvpOppZeroSince = now;
    } else if (now - s.pvpOppZeroSince >= 1100 && (!s.pvpWinClaimAt || now - s.pvpWinClaimAt >= 900)) {
      s.pvpWinClaimAt = now;
      pvpNet.send({ type: "claim_round_win", round: s.pvpRound || 1 });
    }
  } else {
    s.pvpOppZeroSince = 0;
  }

  // Interpolate opponent hero smoothly (with ping-aware velocity extrapolation for online/LAN)
  const opp = s.pvpOpponent;
  if (opp) {
    const isNetOpp = !s.isPvpBot && !s.isHookWarsBot && !s.isCoopBotRaid;
    if (isNetOpp) {
      const sinceSync = opp.netLastSyncAt ? performance.now() - opp.netLastSyncAt : 9999;
      if (sinceSync < 100 && (opp.netVelX || opp.netVelY)) {
        const damp = Math.exp(-8 * dt);
        opp.netVelX *= damp;
        opp.netVelY *= damp;
        const maxW = (s.level?.w || 22) - 2;
        const maxH = (s.level?.h || 16) - 2;
        opp.targetX = Math.max(1, Math.min(maxW, opp.targetX + opp.netVelX * dt));
        opp.targetY = Math.max(1, Math.min(maxH, opp.targetY + opp.netVelY * dt));
      }
      const dist = Math.hypot((opp.targetX ?? opp.x) - opp.x, (opp.targetY ?? opp.y) - opp.y);
      if (dist > 4.5) {
        opp.x = opp.targetX;
        opp.y = opp.targetY;
      } else {
        const alpha = 1 - Math.exp(-22 * dt);
        opp.x += (opp.targetX - opp.x) * alpha;
        opp.y += (opp.targetY - opp.y) * alpha;
      }
    } else {
      opp.x += (opp.targetX - opp.x) * Math.min(1, dt * 16);
      opp.y += (opp.targetY - opp.y) * Math.min(1, dt * 16);
    }
    if (opp.hurtTimer > 0) opp.hurtTimer = Math.max(0, opp.hurtTimer - dt);
    if (opp.chilled > 0) opp.chilled = Math.max(0, opp.chilled - dt);
    // Pyroclast Beam burn DoT on the rival
    if ((opp.pyroBurnTimer || 0) > 0 && opp.hp > 0 && !s.pvpRoundEnded) {
      opp.pyroBurnTimer = Math.max(0, opp.pyroBurnTimer - dt);
      opp.pyroBurnTick = (opp.pyroBurnTick || 0) - dt;
      if (opp.pyroBurnTick <= 0) {
        opp.pyroBurnTick = 0.5;
        const burnDmg = Math.max(opp.pyroBurnDmg || 1, Math.ceil(Math.max(0, opp.hp) * 0.01));
        opp.hp = Math.max(0, opp.hp - burnDmg);
        spawnDamageText(opp.x, opp.y - 0.5, `-${burnDmg}`, "#fb923c");
        spawnBurst(opp.x, opp.y, "#fb923c", 3, 0.55);
        sendPvpHit({ dmg: burnDmg, isCrit: false, source: "Pyro Burn", knockX: 0, knockY: 0, stunDur: 0, freezeDur: 0, chillDur: 0, sunderDur: 0, hitId: `pb_${Date.now()}_${Math.random()}` });
      }
    }
    // Inferno Vortex burn on the rival: 1.25% current HP every 0.5s for 3s
    if ((opp.infernoBurnTimer || 0) > 0 && opp.hp > 0 && !s.pvpRoundEnded) {
      opp.infernoBurnTimer = Math.max(0, opp.infernoBurnTimer - dt);
      opp.infernoBurnTick = (opp.infernoBurnTick || 0) - dt;
      if (opp.infernoBurnTick <= 0) {
        opp.infernoBurnTick = 0.5;
        const burnDmg = Math.max(1, Math.ceil(opp.hp * 0.0125));
        spawnBurst(opp.x, opp.y, "#f97316", 3, 0.6);
        addFloat(opp.x, opp.y, `${burnDmg}`, "#fb923c");
        sendPvpHit({ dmg: burnDmg, isCrit: false, source: "Inferno Burn", knockX: 0, knockY: 0, stunDur: 0, freezeDur: 0, chillDur: 0, sunderDur: 0, isSkill: true, isRanged: true });
      }
    }
    if (opp.sunderTimer > 0) opp.sunderTimer = Math.max(0, opp.sunderTimer - dt);
    if (opp.frozenTimer > 0) opp.frozenTimer = Math.max(0, opp.frozenTimer - dt);
    if (opp.stunTimer > 0) opp.stunTimer = Math.max(0, opp.stunTimer - dt);
    if (s.isPvpBot && ((opp.stunTimer || 0) > 0 || (opp.frozenTimer || 0) > 0)) {
      if (opp.ultCharge || opp.radiantCharge || opp.valiantCharge) {
        opp.ultCharge = null;
        opp.radiantCharge = null;
        opp.valiantCharge = null;
        addFloat(opp.x, opp.y - 0.55, "INTERRUPTED!", "#fde047");
      }
    }
    if (opp.leafTempest && typeof opp.leafTempest === "object") {
      const lt = opp.leafTempest;
      lt.timer = Math.max(0, lt.timer - dt);
      lt.tickTimer -= dt;
      if (lt.tickTimer <= 0 && !s.pvpRoundEnded) {
        lt.tickTimer = lt.tickInterval || 0.35;
        sfx.slash();
        spawnVfxAnim(opp.x, opp.y, "vfx_leaf_storm", lt.radius * TILE_SIZE * 1.9, 0.42);
        spawnRing(opp.x, opp.y, lt.radius * TILE_SIZE, "rgba(52, 211, 153, 0.7)", 0.25);
        const lp = s.player;
        if (lt.isBotAttack && lp && lp.hp > 0 && Math.hypot(lp.x - opp.x, lp.y - opp.y) <= lt.radius + 0.35) {
          applyIncomingPvpHit({ dmg: lt.dmg || 36, isCrit: Math.random() < 0.2, source: lt.label || "Emerald Tempest", chillDur: 1.0, noIFrames: true });
        }
      }
      if (lt.timer <= 0) opp.leafTempest = null;
    }
    if (opp.feastWarlock && typeof opp.feastWarlock === "object") {
      const fw = opp.feastWarlock;
      fw.timer = Math.max(0, fw.timer - dt);
      fw.tickTimer -= dt;
      if (fw.tickTimer <= 0 && !s.pvpRoundEnded) {
        fw.tickTimer = fw.tickInterval || 0.45;
        sfx.slash();
        spawnVfxAnim(opp.x, opp.y, "vfx_reaver_hw_7", fw.radius * TILE_SIZE * 1.5, 0.45, { filter: "sepia(1) saturate(6) hue-rotate(-38deg) brightness(1.0) contrast(1.12)", alpha: 0.85 });
        spawnRing(opp.x, opp.y, fw.radius * TILE_SIZE, "rgba(244, 63, 94, 0.78)", 0.25);
        spawnBurst(opp.x, opp.y, "#ef4444", 10, 1.05);
        const lp = s.player;
        if (fw.isBotAttack && lp && lp.hp > 0 && Math.hypot(lp.x - opp.x, lp.y - opp.y) <= fw.radius + 0.35) {
          applyIncomingPvpHit({ dmg: fw.dmg || 34, isCrit: Math.random() < 0.2, source: fw.label || "Feast of the Warlock", noIFrames: true });
          opp.hp = Math.min(opp.maxHp || 1000, opp.hp + 14);
        }
      }
      if (fw.timer <= 0) opp.feastWarlock = null;
    }
    if (opp.stormField && typeof opp.stormField === "object") {
      const sf = opp.stormField;
      sf.timer = Math.max(0, sf.timer - dt);
      sf.tickTimer -= dt;
      const totalDur = Math.max(0.1, sf.duration || 3.6);
      const progress = Math.max(0, Math.min(1, 1 - sf.timer / totalDur));
      const baseR = sf.baseRadius || 2.1;
      const maxR = sf.maxRadius || 3.6;
      sf.radius = baseR + (maxR - baseR) * progress;
      if (sf.tickTimer <= 0 && !s.pvpRoundEnded) {
        sf.tickTimer = sf.tickInterval || 0.6;
        spawnStormFieldPulseVfx(s, opp, sf.radius, 0.62, true);
        const lp = s.player;
        if (sf.isBotAttack && lp && lp.hp > 0 && Math.hypot(lp.x - opp.x, lp.y - opp.y) <= sf.radius + 0.35) {
          applyIncomingPvpHit({ dmg: sf.dmg || 34, isCrit: Math.random() < 0.2, source: sf.label || "Tempest Field" });
        }
      }
      if (sf.timer <= 0) opp.stormField = null;
    }
    if (opp.ultCharge) {
      opp.ultCharge.timer = Math.max(0, opp.ultCharge.timer - dt);
      const lp = s.player;
      if (lp && lp.hp > 0 && !s.pvpRoundEnded && opp.ultCharge.timer > 0) {
        const dx = opp.x - lp.x;
        const dy = opp.y - lp.y;
        const d = Math.hypot(dx, dy);
        if (d <= (opp.ultCharge.radius || 2.8) + 0.8) {
          lp.slowTimer = Math.max(lp.slowTimer || 0, 0.25);
          if (d > 0.3) {
            const ang = Math.atan2(dy, dx);
            moveWithSlide(lp, Math.cos(ang) * 1.15 * dt, Math.sin(ang) * 1.15 * dt, 0.28);
          }
        }
      }
      if (opp.ultCharge.timer <= 0) {
        const uc = opp.ultCharge;
        opp.ultCharge = null;
        if (uc.isBotAttack && !s.pvpRoundEnded) detonateBotUltCharge(opp, uc, s);
      }
    }
    if (opp.radiantCharge) {
      const rc = opp.radiantCharge;
      rc.timer = Math.max(0, rc.timer - dt);
      if (rc.isBotAttack && s.player && rc.timer > 0) {
        rc.angle = Math.atan2(s.player.y - opp.y, s.player.x - opp.x);
        opp.aimAngle = rc.angle;
        opp.facingLeft = Math.cos(rc.angle) < 0;
        if (Math.random() < 0.7) {
          const ang = rc.angle + (Math.random() - 0.5) * 1.4;
          const distPx = 18 + Math.random() * 20;
          spawnTrail(
            opp.x * TILE_SIZE + Math.cos(ang) * distPx,
            opp.y * TILE_SIZE + Math.sin(ang) * distPx,
            Math.random() < 0.55 ? "#fb923c" : "#fde047",
            { vx: -Math.cos(ang) * 26, vy: -Math.sin(ang) * 26, size: 3, life: 0.22 }
          );
        }
      }
      if (rc.timer <= 0) {
        opp.radiantCharge = null;
        if (rc.isBotAttack && !s.pvpRoundEnded) detonateBotRadiantCharge(opp, rc, s);
      }
    }
    if (opp.valiantCharge) {
      opp.valiantCharge.timer = Math.max(0, opp.valiantCharge.timer - dt);
      if (opp.valiantCharge.phase === "dash") {
        s.afterimages.push({
          x: opp.x,
          y: opp.y,
          facingLeft: opp.facingLeft,
          frame: runtime.animFrame,
          heroClass: opp.heroClass,
          life: 0.2,
          maxLife: 0.2,
        });
        if (s.afterimages.length > 14) s.afterimages.shift();
      }
      if (opp.valiantCharge.timer <= 0) {
        if (opp.valiantCharge.phase === "windup") {
          opp.valiantCharge.phase = "dash";
          opp.valiantCharge.timer = opp.valiantCharge.dashDur || 0.38;
        } else {
          opp.valiantCharge = null;
        }
      }
    }
    if (opp.leap) {
      opp.leap.progress += dt / Math.max(0.2, opp.leap.duration || 1.25);
      if (opp.leap.progress >= 1.15) opp.leap = null;
    }
  }

  if (!s.pvpRoundEnded && !s.runEnded && (s.pvpIntroTimer || 0) <= 0) {
    if (!s.isCoopRaid && !s.isHookWars) updatePvpPowerups(dt);
    updatePvpArenaHazards(dt);
    if (s.isPvpBot) updatePvpBotAI(dt);
    if (s.isCoopRaid) {
      try {
        updateCoopRaidFrame(dt);
      } catch (err) {
        console.error("Co-op Raid frame error:", err);
      }
    }
    if (s.isHookWars) {
      try {
        updateHookWarsFrame(dt);
      } catch (err) {
        console.error("Hook Wars frame error:", err);
      }
    }
  }

  // Broadcast local player snapshot ~28Hz (skip once round has ended so stale hp:0 cannot leak into next round)
  pvpNet.syncAccum += dt;
  if (!s.pvpRoundEnded && !s.runEnded && pvpNet.syncAccum >= 0.036 && pvpNet.connected && s.player) {
    pvpNet.syncAccum = 0;
    const p = s.player;
    const stats = getPlayerStats(p);
    const nowPerf = performance.now();
    const dtSync = pvpNet._lastSyncAt ? (nowPerf - pvpNet._lastSyncAt) / 1000 : 0;
    let vx = 0;
    let vy = 0;
    if (pvpNet._lastSyncX !== null && dtSync > 0.005 && dtSync < 0.5) {
      vx = Math.max(-14, Math.min(14, (p.x - pvpNet._lastSyncX) / dtSync));
      vy = Math.max(-14, Math.min(14, (p.y - pvpNet._lastSyncY) / dtSync));
    }
    pvpNet._lastSyncX = p.x;
    pvpNet._lastSyncY = p.y;
    pvpNet._lastSyncAt = nowPerf;
    pvpNet.send({
      type: "pvp_sync",
      round: s.pvpRound || 1,
      x: Math.round(p.x * 100) / 100,
      y: Math.round(p.y * 100) / 100,
      vx: Math.round(vx * 100) / 100,
      vy: Math.round(vy * 100) / 100,
      z: Math.round((p.z || 0) * 10) / 10,
      anim: p.anim,
      facingLeft: Boolean(p.facingLeft),
      aimAngle: Math.round((p.aimAngle || 0) * 1000) / 1000,
      hp: Math.max(0, Math.round(p.hp)),
      maxHp: Math.round(stats.maxHp),
      tempDefTimer: p.tempDefTimer > 0 ? 1 : 0,
      tempAtkTimer: (p.tempAtkTimer || 0) > 0 ? 1 : 0,
      hasteTimer: p.hasteTimer > 0 ? 1 : 0,
      stormField: p.stormField ? 1 : 0,
      retributionTimer: p.retributionTimer > 0 ? 1 : 0,
      manaShieldTimer: p.manaShieldTimer > 0 ? 1 : 0,
      pvpDmgTimer: (p.pvpDmgTimer || 0) > 0 ? 1 : 0,
      regenTimer: (p.regenTimer || 0) > 0 ? 1 : 0,
      frozenTimer: Math.round((p.frozenTimer || 0) * 100) / 100,
      frozenMaxTimer: Math.round((p.frozenMaxTimer || 0) * 100) / 100,
      stunTimer: Math.round((p.stunTimer || 0) * 100) / 100,
      slowTimer: Math.round((p.slowTimer || 0) * 100) / 100,
      sunderTimer: Math.round((p.sunderTimer || 0) * 100) / 100,
      poisonTimer: (p.pvpPoisonTimer || 0) > 0 ? 1 : 0,
      iFrames: (p.iFrames || 0) > 0 ? 1 : 0,
      isDowned: Boolean(p.isDowned),
      reviveProgress: Math.round((p.reviveProgress || 0) * 100) / 100,
    });
  }
}

/** Tick PvP arena lava tiles and themed trap DoTs (Poison / Burn / Bleed) without granting iFrames. */
function updatePvpArenaHazards(dt) {
  const s = runtime.state;
  const p = s?.player;
  if (!s || !p || p.hp <= 0 || s.pvpRoundEnded) return;

  p.pvpLavaCd = Math.max(0, (p.pvpLavaCd || 0) - dt);
  if (Array.isArray(s.level?.pvpHazards) && (p.z || 0) <= 2) {
    const ptx = Math.floor(p.x);
    const pty = Math.floor(p.y);
    const onLava = s.level.pvpHazards.some((hz) => hz.kind === "lava_tile" && hz.x === ptx && hz.y === pty);
    if (onLava && p.pvpLavaCd <= 0) {
      p.pvpLavaCd = 0.55;
      const stepDmg = 8;
      p.hp = Math.max(0, p.hp - stepDmg);
      p.pvpBurnTimer = Math.max(p.pvpBurnTimer || 0, 2.5);
      p.pvpBurnDmg = 12;
      p.pvpBurnTick = p.pvpBurnTick ?? 0.5;
      spawnBurst(p.x, p.y, "#f97316", 6, 0.7);
      addFloat(p.x, p.y - 0.3, `-${stepDmg}`, "#fb923c");
    }
  }

  const dotDefs = [
    { timerKey: "pvpPoisonTimer", tickKey: "pvpPoisonTick", dmgKey: "pvpPoisonDmg", interval: 0.75, defaultDmg: 14, color: "#4ade80" },
    { timerKey: "pvpBurnTimer", tickKey: "pvpBurnTick", dmgKey: "pvpBurnDmg", interval: 0.5, defaultDmg: 12, color: "#fb923c" },
    { timerKey: "pvpBleedTimer", tickKey: "pvpBleedTick", dmgKey: "pvpBleedDmg", interval: 0.75, defaultDmg: 16, color: "#ef4444" },
  ];
  for (const d of dotDefs) {
    if ((p[d.timerKey] || 0) > 0 && p.hp > 0) {
      p[d.timerKey] = Math.max(0, p[d.timerKey] - dt);
      p[d.tickKey] = (p[d.tickKey] ?? d.interval) - dt;
      if (p[d.tickKey] <= 0) {
        p[d.tickKey] = d.interval;
        const dmg = d.defaultDmg && p[d.dmgKey] ? p[d.dmgKey] : d.defaultDmg;
        p.hp = Math.max(0, p.hp - dmg);
        spawnBurst(p.x, p.y, d.color, 4, 0.6);
        addFloat(p.x, p.y - 0.25, `-${dmg}`, d.color);
      }
    }
  }
}

function pickRandomPvpPowerupSpot(lvl, active = []) {
  const rm = lvl?.rooms?.[0];
  if (!rm || !lvl?.grid) return null;
  const candidates = [];
  for (let y = rm.y + 1; y < rm.y + rm.h - 1; y++) {
    for (let x = rm.x + 1; x < rm.x + rm.w - 1; x++) {
      if (lvl.grid[y]?.[x] !== TILE.FLOOR) continue;
      if (Math.hypot(x - rm.cx, y - rm.cy) < 2.5) continue;
      if ((lvl.pvpSpawns || []).some((sp) => Math.hypot(x - sp.x, y - sp.y) < 2.2)) continue;
      if ((lvl.props || []).some((pr) => pr.solid && !pr.broken && pr.x === x && pr.y === y)) continue;
      if ((lvl.pvpHazards || []).some((hz) => hz.x === x && hz.y === y)) continue;
      if (active.some((pu) => pu.x === x && pu.y === y)) continue;
      candidates.push({ x, y });
    }
  }
  if (!candidates.length) return null;
  return candidates[Math.floor(Math.random() * candidates.length)];
}

function triggerPvpPowerupSpawnEffects(pu) {
  const s = runtime.state;
  const p = s?.player;
  const px = pu.x + 0.5;
  const py = pu.y + 0.5;
  spawnRing(px, py, 44, pu.color, 0.55);
  spawnBurst(px, py, pu.color, 16, 1.15);
  addFloat(px, py - 0.45, `✨ ${pu.name}!`, pu.color);
  if (!p || Math.hypot(p.x - px, p.y - py) <= 16) {
    sfx.loot();
  }
  showFloorBanner(`✨ New Power-Up: ${pu.name} (${pu.label})!`);
  addLog(`✨ ${pu.name} (${pu.label}) spawned in the arena!`, "loot");
}

/** Spawn a random arena vial every 15s (host-authoritative, non-center) and handle walk-over claims. */
function updatePvpPowerups(dt) {
  const s = runtime.state;
  const p = s?.player;
  if (!s || !p) return;

  if (s.pvpMySlot === 0) {
    s.pvpPowerupTimer = (s.pvpPowerupTimer ?? 15) - dt;
    if (s.pvpPowerupTimer <= 0) {
      s.pvpPowerupTimer = 15.0;
      const active = s.pvpPowerups || [];
      if (active.length < 3) {
        const spot = pickRandomPvpPowerupSpot(s.level, active);
        if (spot) {
          const tpl = PVP_POWERUP_TYPES[Math.floor(Math.random() * PVP_POWERUP_TYPES.length)];
          const hpPct = tpl.kind === "hp" ? 5 + Math.floor(Math.random() * 16) : 0;
          const powerup = {
            id: s.pvpNextPowerupId++,
            kind: tpl.kind,
            name: tpl.name,
            color: tpl.color,
            glow: tpl.glow,
            hpPct,
            label: tpl.kind === "hp" ? `+${hpPct}% HP` : tpl.label,
            x: spot.x,
            y: spot.y,
          };
          s.pvpPowerups.push(powerup);
          triggerPvpPowerupSpawnEffects(powerup);
          broadcastPvpAction({ kind: "powerup_spawn", powerup });
        }
      }
    }
  }

  for (let i = (s.pvpPowerups || []).length - 1; i >= 0; i--) {
    const pu = s.pvpPowerups[i];
    if (Math.hypot(p.x - (pu.x + 0.5), p.y - (pu.y + 0.5)) <= 0.85) {
      s.pvpPowerups.splice(i, 1);
      s.pvpClaimedPowerupIds?.add(pu.id);
      applyPvpPowerupToPlayer(pu);
      broadcastPvpAction({
        kind: "powerup_claim",
        id: pu.id,
        x: pu.x + 0.5,
        y: pu.y + 0.5,
        color: pu.color,
        label: pu.label,
        byName: p.name,
      });
    }
  }
}

function applyPvpPowerupToPlayer(pu) {
  const s = runtime.state;
  const p = s?.player;
  if (!s || !p) return;
  const stats = getPlayerStats(p);
  sfx.heal();
  spawnRing(pu.x + 0.5, pu.y + 0.5, 38, pu.color, 0.35);
  spawnBurst(pu.x + 0.5, pu.y + 0.5, pu.color, 16, 1.15);

  if (pu.kind === "hp") {
    const pct = pu.hpPct || 12;
    const heal = Math.max(1, Math.round(stats.maxHp * (pct / 100)));
    const before = p.hp;
    p.hp = Math.min(stats.maxHp, p.hp + heal);
    const gained = Math.max(0, Math.round(p.hp - before));
    if (gained > 0 && s.pvpStats) {
      s.pvpStats.healingDone = (s.pvpStats.healingDone || 0) + gained;
    }
    addFloat(p.x, p.y - 0.5, `+${heal} HP (${pct}%)`, pu.color);
    addLog(`Picked up ${pu.name}: restored +${heal} HP (${pct}%).`, "heal");
  } else if (pu.kind === "regen") {
    p.regenTimer = 5.0;
    p.regenTickTimer = 0.5;
    p.regenPctPerSec = 0.025;
    addFloat(p.x, p.y - 0.5, "2.5%/s REGEN (5s)!", pu.color);
    addLog(`Picked up ${pu.name}: regenerating 2.5% HP/s for 5s.`, "heal");
  } else if (pu.kind === "damage") {
    p.pvpDmgTimer = 7.0;
    p.pvpDmgMult = 1.3;
    sfx.levelUp();
    addFloat(p.x, p.y - 0.5, "+30% DMG (7s)!", pu.color);
    addLog(`Picked up ${pu.name}: +30% damage dealt for 7s!`, "story");
  } else if (pu.kind === "haste") {
    p.hasteTimer = 6.0;
    p.hasteBonus = 1.35;
    addFloat(p.x, p.y - 0.5, "+30% SPEED (6s)!", pu.color);
    addLog(`Picked up ${pu.name}: +30% movement speed for 6s!`, "story");
  } else if (pu.kind === "ward") {
    p.tempDef = Math.max(p.tempDef || 0, 8);
    p.tempDefTimer = Math.max(p.tempDefTimer || 0, 6.0);
    for (const key of Object.keys(s.spellCooldowns || {})) {
      if (s.spellCooldowns[key] > 0) s.spellCooldowns[key] = Math.max(0, s.spellCooldowns[key] - 1.5);
    }
    addFloat(p.x, p.y - 0.5, "+8 DEF · -1.5s CD!", pu.color);
    addLog(`Picked up ${pu.name}: +8 DEF for 6s and -1.5s skill cooldowns!`, "story");
  }
  runtime.uiDirty = true;
}

export function broadcastPvpAction(action) {
  const s = runtime.state;
  if (!s?.isPvp || !pvpNet.connected) return;
  pvpNet.send({ type: "pvp_action", action });
}

export function sendPvpHit(payload) {
  const s = runtime.state;
  if (!s?.isPvp) return;
  if (s.pvpStats) {
    s.pvpStats.damageDealt = (s.pvpStats.damageDealt || 0) + Math.max(0, Math.round(payload?.dmg || 0));
    s.pvpStats.hitsLanded = (s.pvpStats.hitsLanded || 0) + 1;
    if (payload?.isCrit) s.pvpStats.critsLanded = (s.pvpStats.critsLanded || 0) + 1;
    if (payload?.isSkill) s.pvpStats.skillsHit = (s.pvpStats.skillsHit || 0) + 1;
  }
  if (s.isPvpBot) {
    const opp = s.pvpOpponent;
    if (!opp || opp.hp <= 0 || s.pvpRoundEnded || s.runEnded) return;
    let dmg = Math.max(1, Math.round(payload?.dmg || 0));
    if ((opp.tempDefTimer || 0) > 0) dmg = Math.max(1, Math.round(dmg * 0.72));
    if ((opp.manaShieldTimer || 0) > 0) dmg = Math.max(1, Math.round(dmg * 0.68));
    opp.hp = Math.max(0, opp.hp - dmg);
    if (s.isPvpSandbox && s.pvpSandboxDps) {
      const now = performance.now();
      if (!s.pvpSandboxDps.startAt) s.pvpSandboxDps.startAt = now;
      s.pvpSandboxDps.lastHit = dmg;
      s.pvpSandboxDps.total += dmg;
      s.pvpSandboxDps.lastAt = now;
      runtime.uiDirty = true;
    }
    opp.hurtTimer = 0.18;
    opp.kbX = (opp.kbX || 0) + (Number(payload?.knockX) || 0) * 0.55;
    opp.kbY = (opp.kbY || 0) + (Number(payload?.knockY) || 0) * 0.55;
    if (payload?.stunDur) opp.stunTimer = Math.max(opp.stunTimer || 0, Number(payload.stunDur));
    if (payload?.freezeDur) {
      opp.frozenTimer = Math.max(opp.frozenTimer || 0, Number(payload.freezeDur));
      opp.frozenMaxTimer = Math.max(opp.frozenMaxTimer || 0, opp.frozenTimer);
    }
    if (payload?.chillDur) opp.chilled = Math.max(opp.chilled || 0, Number(payload.chillDur));
    if (payload?.sunderDur) opp.sunderTimer = Math.max(opp.sunderTimer || 0, Number(payload.sunderDur));
    if (opp.hp <= 0 && !s.pvpRoundEnded) {
      if (s.isPvpSandbox) {
        opp.hp = opp.maxHp || 1000;
        addFloat(opp.x, opp.y - 0.55, "DUMMY RESET!", "#38bdf8");
      } else {
        finishBotPvpRound(s.pvpMySlot, "ko");
      }
    }
    return;
  }
  if (!pvpNet.connected) return;
  pvpNet.send({ type: "pvp_hit", round: s.pvpRound || 1, ...payload });
}

export function spawnStormFieldPulseVfx(s, entity, radius, duration = 0.62, playZapSfx = true) {
  if (!s || !entity) return;
  if (playZapSfx) sfx.zap?.() || sfx.slash();
  spawnVfxAnim(entity.x, entity.y, "vfx_storm_field", radius * TILE_SIZE * 1.9, duration, {
    followTarget: entity,
    anchorX: 0.5,
    anchorY: 0.54,
  });
  spawnRing(entity.x, entity.y, radius * TILE_SIZE, "rgba(56, 189, 248, 0.72)", 0.35);
  if (!s.electricMarks) s.electricMarks = [];
  if (s.electricMarks.length >= 16) s.electricMarks.splice(0, s.electricMarks.length - 14);
  for (let m = 0; m < 2; m++) {
    const ang = Math.random() * Math.PI * 2;
    const distOff = Math.random() * radius * 0.65;
    s.electricMarks.push({
      x: entity.x + Math.cos(ang) * distOff,
      y: entity.y + Math.sin(ang) * distOff,
      radius: 0.35 + Math.random() * 0.35,
      life: 2.4,
      maxLife: 2.4,
      seed: Math.random() * 100,
    });
  }
}

function applyRemoteOpponentSync(msg) {
  const s = runtime.state;
  const opp = s?.pvpOpponent;
  if (!s?.isPvp || !opp) return;
  const nx = Number.isFinite(Number(msg.x)) ? Number(msg.x) : opp.x;
  const ny = Number.isFinite(Number(msg.y)) ? Number(msg.y) : opp.y;
  const nowPerf = performance.now();
  const dtPrev = opp.netLastSyncAt ? (nowPerf - opp.netLastSyncAt) / 1000 : 0;
  let vx = Number(msg.vx);
  let vy = Number(msg.vy);
  if (!Number.isFinite(vx) || !Number.isFinite(vy)) {
    if (opp.netLastSyncAt && dtPrev > 0.008 && dtPrev < 0.35 && Number.isFinite(opp.netBaseX)) {
      vx = Math.max(-14, Math.min(14, (nx - opp.netBaseX) / dtPrev));
      vy = Math.max(-14, Math.min(14, (ny - opp.netBaseY) / dtPrev));
    } else {
      vx = 0;
      vy = 0;
    }
  } else {
    vx = Math.max(-14, Math.min(14, vx));
    vy = Math.max(-14, Math.min(14, vy));
  }
  opp.netBaseX = nx;
  opp.netBaseY = ny;
  opp.netVelX = vx;
  opp.netVelY = vy;
  opp.netLastSyncAt = nowPerf;
  const leadSec = Math.min(0.085, Math.max(0, (runtime.netPingMs || 0) * 0.00045));
  const maxW = (s.level?.w || 22) - 2;
  const maxH = (s.level?.h || 16) - 2;
  opp.targetX = Math.max(1, Math.min(maxW, nx + vx * leadSec));
  opp.targetY = Math.max(1, Math.min(maxH, ny + vy * leadSec));
  opp.z = Number(msg.z) || 0;
  opp.anim = msg.anim || "idle";
  opp.facingLeft = Boolean(msg.facingLeft);
  opp.aimAngle = Number(msg.aimAngle) || 0;
  if (typeof msg.hp === "number") opp.hp = msg.hp;
  if (typeof msg.maxHp === "number") opp.maxHp = msg.maxHp;
  opp.tempDefTimer = msg.tempDefTimer ? 1 : 0;
  opp.tempAtkTimer = msg.tempAtkTimer ? 1 : 0;
  opp.hasteTimer = msg.hasteTimer ? 1 : 0;
  opp.stormField = Boolean(msg.stormField);
  opp.retributionTimer = msg.retributionTimer ? 1 : 0;
  opp.manaShieldTimer = msg.manaShieldTimer ? 1 : 0;
  opp.pvpDmgTimer = msg.pvpDmgTimer ? 1 : 0;
  opp.regenTimer = msg.regenTimer ? 1 : 0;
  if (typeof msg.frozenTimer === "number") {
    opp.frozenTimer = msg.frozenTimer;
    opp.frozenMaxTimer = msg.frozenTimer > 0 ? Math.max(opp.frozenMaxTimer || 0, Number(msg.frozenMaxTimer) || msg.frozenTimer) : 0;
  }
  if (typeof msg.stunTimer === "number") opp.stunTimer = msg.stunTimer;
  if (typeof msg.slowTimer === "number") opp.chilled = msg.slowTimer;
  if (typeof msg.sunderTimer === "number") opp.sunderTimer = msg.sunderTimer;
  opp.poisonTimer = msg.poisonTimer ? 1 : 0;
  opp.iFrames = msg.iFrames ? 1 : 0;
  if (typeof msg.isDowned === "boolean") opp.isDowned = msg.isDowned;
  if (typeof msg.reviveProgress === "number") opp.reviveProgress = msg.reviveProgress;
}

function applyRemoteOpponentAction(msg) {
  const s = runtime.state;
  if (!s?.isPvp || !msg.action) return;
  const act = msg.action;
  const opp = s.pvpOpponent;
  if (s.isHookWars && typeof act.kind === "string" && act.kind.startsWith("hook_")) {
    handleRemoteHookAction(act);
    return;
  }
  if (act.kind === "slash") {
    s.slashes.push({
      x: act.x * TILE_SIZE,
      y: act.y * TILE_SIZE,
      angle: act.angle || 0,
      radius: act.radius || 38,
      variant: act.variant || (act.color === "#38bdf8" ? "steel_cyan" : "gold"),
      sheetKey: act.sheetKey || null,
      flipY: Boolean(act.flipY),
      color: act.color || "#f87171",
      life: act.life || 0.21,
      maxLife: act.life || 0.21,
    });
    sfx.slash();
  } else if (act.kind === "projectile") {
    s.projectiles.push({
      x: act.x,
      y: act.y,
      vx: act.vx,
      vy: act.vy,
      radius: act.radius || 0.25,
      color: act.color || "#ef4444",
      dmg: 0,
      isEnemy: true,
      isPvpVisual: true,
      isArrow: Boolean(act.isArrow),
      isMagicOrb: Boolean(act.isMagicOrb),
      isSlashWave: Boolean(act.isSlashWave),
      isFrostLance: Boolean(act.isFrostLance),
      projKind: act.projKind || null,
      bouncesLeft: Number(act.bouncesLeft) || 0,
      rehitCd: 0,
      lastHitUid: null,
      pierce: Boolean(act.pierce),
      hitIds: new Set(),
      life: act.life || 0.7,
      maxLife: act.life || 0.7,
    });
    if (act.isArrow) sfx.arrow();
    else if (act.isFrostLance) sfx.frost();
    else sfx.magicOrb();
  } else if (act.kind === "vfx" || act.kind === "vfx_anim") {
    const opts = act.opts || {
      angle: act.angle || 0,
      flipX: Boolean(act.flipX),
      anchorX: act.anchorX ?? 0.5,
      anchorY: act.anchorY ?? 0.5,
      loops: act.loops || 1,
      ...(act.scaleStart !== undefined ? { scaleStart: act.scaleStart } : {}),
      ...(act.scaleEnd !== undefined ? { scaleEnd: act.scaleEnd } : {}),
      ...(act.alpha !== undefined ? { alpha: act.alpha } : {}),
      ...(act.filter ? { filter: act.filter } : {}),
      ...(act.offsetX !== undefined ? { offsetX: act.offsetX } : {}),
      ...(act.offsetY !== undefined ? { offsetY: act.offsetY } : {}),
      ...(act.followOpp && opp ? { followTarget: opp } : {}),
    };
    spawnVfxAnim(act.x, act.y, act.sheetKey, act.sizePx || 88, act.duration ?? act.dur ?? 0.45, opts);
    if (act.retribution && opp) opp.retributionTimer = 1;
    if (act.clip) sfx.playClip(act.clip, act.clipVol ?? 0.65);
    else if (act.sfx && typeof sfx[act.sfx] === "function") sfx[act.sfx]();
  } else if (act.kind === "storm_pulse" && opp) {
    spawnStormFieldPulseVfx(s, opp, act.radius || 2.1, act.duration ?? 0.62, true);
  } else if (act.kind === "pyro_beam") {
    if (opp) {
      spawnVfxAnim(opp.x, opp.y, "vfx_pyro_beam", act.sizePx || 128, act.duration || 2.0, {
        anchorX: 0.05,
        anchorY: 0.67,
        loops: 2,
        followTarget: opp,
        followAim: true,
      });
      sfx.smite();
    }
  } else if (act.kind === "decal") {
    spawnGroundDecal(act.x, act.y, act.sheetKey, act.sizePx || 84, act.duration || 0.5, act.opts || {});
  } else if (act.kind === "ring") {
    spawnRing(act.x, act.y, act.radPx || 40, act.color || "#facc15", act.dur || 0.35, act.opts || {});
    spawnBurst(act.x, act.y, act.color || "#facc15", act.burstCount ?? 14, act.burstSpeed ?? 1.2);
    if (act.manaShield && opp) {
      opp.manaShieldTimer = 1;
      opp.tempDefTimer = 1;
    }
    if (act.clip) sfx.playClip(act.clip, act.clipVol ?? 0.65);
    else if (act.sfx && typeof sfx[act.sfx] === "function") sfx[act.sfx]();
    if (act.floatText) addFloat(act.x, act.y - 0.4, act.floatText, act.floatColor || act.color || "#fde047");
  } else if (act.kind === "beam") {
    s.beams.push({
      x: act.x * TILE_SIZE,
      y: act.y * TILE_SIZE,
      color: act.color || "#fde047",
      life: act.life || 0.36,
      maxLife: act.life || 0.36,
    });
    sfx.smite();
  } else if (act.kind === "frost_zone") {
    if (!s.frostZones) s.frostZones = [];
    sfx.frost();
    const rad = act.radius || 2.0;
    spawnRing(act.x, act.y, rad * TILE_SIZE, "#38bdf8", 0.38);
    spawnBurst(act.x, act.y, "#bae6fd", 16, 1.15);
    s.frostZones.push({
      x: act.x,
      y: act.y,
      radius: rad,
      timer: act.duration || 4.0,
      maxTimer: act.duration || 4.0,
      isVisualOnly: true,
      dwell: new Map(),
      frozenIds: new Set(),
      particleCd: 0,
    });
  } else if (act.kind === "gravity_well") {
    if (!s.gravityWells) s.gravityWells = [];
    s.gravityWells.push({
      x: act.x,
      y: act.y,
      radius: act.radius || 3.2,
      timer: act.duration || 2.0,
      pullSpeed: act.pullSpeed || 2.35,
      pulseCd: 0.45,
      isVisualOnly: true,
    });
  } else if (act.kind === "arrow_storm") {
    if (!s.arrowStorms) s.arrowStorms = [];
    if (!s.fallingArrows) s.fallingArrows = [];
    const rad = act.radius || 2.4;
    const dur = act.duration || 3.0;
    sfx.ultLeap();
    s.arrowStorms.push({
      x: act.x,
      y: act.y,
      radius: rad,
      duration: dur,
      timer: dur,
      tickInterval: act.tickInterval || 0.35,
      tickTimer: 0,
      spawnTimer: 0,
      isVisualOnly: true,
    });
    spawnRing(act.x, act.y, rad * TILE_SIZE, "#facc15", 0.4);
    addFloat(act.x, act.y - 0.5, "ARROW STORM!", "#fde047");
  } else if (act.kind === "ult_charge" && opp) {
    if (act.clip) sfx.playClip(act.clip, act.clipVol ?? 0.72);
    else if (act.sfx === "divineCharge") sfx.divineCharge(act.duration || 1.05);
    else sfx.ultLeap();
    opp.ultCharge = {
      timer: act.duration || 1.2,
      duration: act.duration || 1.2,
      radius: act.radius || 2.8,
      isEclipse: Boolean(act.isEclipse),
    };
    addFloat(
      opp.x,
      opp.y - 0.5,
      act.isEclipse ? "CRIMSON ECLIPSE!" : "CHARGING...",
      act.isEclipse ? "#fb7185" : "#fde047"
    );
  } else if (act.kind === "ult_slam") {
    if (opp) opp.ultCharge = null;
    sfx.divineSlam();
    const radTiles = act.radius || 2.8;
    const radPx = radTiles * TILE_SIZE;
    spawnBurst(act.x, act.y, "#fbbf24", 30, 1.55);
    spawnBurst(act.x, act.y, "#ffffff", 16, 1.25);
    spawnRing(act.x, act.y, radPx, "#fbbf24", 0.45);
    spawnRing(act.x, act.y, radPx * 0.6, "#ffffff", 0.3);
    spawnGroundDecal(act.x, act.y, "vfx_holy_ground_impact", radPx * 2.15, 0.9, { scaleStart: 0.72, scaleEnd: 1.08, spin: 0.35 });
    spawnGroundDecal(act.x, act.y, "vfx_ground_slam_shockwave", radPx * 1.45, 0.24, { scaleStart: 0.15, scaleEnd: 1.85 });
    spawnVfxAnim(act.x, act.y, "vfx_divine_beam", radPx * 1.35, 0.68, { anchorX: 0.5, anchorY: 0.92, alpha: 0.85 });
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2 + Math.PI * 0.25;
      spawnVfxAnim(act.x + Math.cos(a) * radTiles * 0.62, act.y + Math.sin(a) * radTiles * 0.62, "vfx_holy_impact", 64, 0.48, { alpha: 0.85 });
    }
    s.beams.push({ x: act.x * TILE_SIZE, y: act.y * TILE_SIZE, color: "#fde047", life: 0.42, maxLife: 0.42 });
  } else if (act.kind === "radiant_charge" && opp) {
    sfx.heal();
    opp.radiantCharge = { timer: act.duration || 0.65, duration: act.duration || 0.65, angle: act.angle || 0 };
    spawnRing(opp.x, opp.y, 34, "#fb923c", 0.35);
    spawnBurst(opp.x, opp.y, "#fde047", 10, 0.9);
  } else if (act.kind === "radiant_release") {
    if (opp) opp.radiantCharge = null;
    sfx.slash();
    sfx.nova();
    s.slashes.push({
      x: act.slashX * TILE_SIZE,
      y: act.slashY * TILE_SIZE,
      angle: act.angle || 0,
      radius: 44,
      variant: "gold",
      color: act.color || "#fb923c",
      life: 0.24,
      maxLife: 0.24,
    });
    spawnVfxAnim(act.slashX, act.slashY, "vfx_greatsword_sweep", 104, 0.38, { angle: act.angle || 0 });
    spawnBurst(act.slashX, act.slashY, "#fb923c", 16, 1.2);
    spawnRing(act.x, act.y, 38, "#fde047", 0.28);
  } else if (act.kind === "valiant_windup" && opp) {
    sfx.ultLeap();
    opp.valiantCharge = {
      phase: "windup",
      timer: act.windupDur || 0.62,
      windupDur: act.windupDur || 0.62,
      dashDur: act.dashDur || 0.38,
      startX: act.startX,
      startY: act.startY,
      targetX: act.targetX,
      targetY: act.targetY,
      travelDist: act.travelDist || 0,
      spearDistMax: act.spearDistMax || 1.65,
      dirX: act.dirX || 1,
      dirY: act.dirY || 0,
    };
    spawnRing(act.startX, act.startY, 26, "#38bdf8", 0.35);
  } else if (act.kind === "valiant_dash" && opp) {
    sfx.dash();
    if (opp.valiantCharge) {
      opp.valiantCharge.phase = "dash";
      opp.valiantCharge.timer = act.dashDur || 0.38;
    }
    spawnBurst(act.x, act.y, "#38bdf8", 14, 1.25);
    spawnRing(act.x, act.y, 34, "#facc15", 0.25);
  } else if (act.kind === "valiant_slam") {
    if (opp) opp.valiantCharge = null;
    sfx.smite();
    sfx.heavyImpact();
    const ang = act.angle || 0;
    s.beams.push({ x: act.x * TILE_SIZE, y: act.y * TILE_SIZE, color: "#38bdf8", life: 0.28, maxLife: 0.28 });
    s.slashes.push(
      { x: act.x * TILE_SIZE, y: act.y * TILE_SIZE, angle: ang + 0.6, radius: 42, variant: "steel_cyan", flipY: false, life: 0.22, maxLife: 0.22, color: "#38bdf8" },
      { x: act.x * TILE_SIZE, y: act.y * TILE_SIZE, angle: ang - 0.6, radius: 42, variant: "gold", flipY: true, life: 0.22, maxLife: 0.22, color: "#fde047" }
    );
    spawnBurst(act.x, act.y, "#facc15", 20, 1.45);
    spawnBurst(act.x, act.y, "#38bdf8", 14, 1.25);
    spawnRing(act.x, act.y, 1.75 * TILE_SIZE, "#38bdf8", 0.3, { delay: 0, lineWidth: 3 });
    spawnRing(act.x, act.y, 2.05 * TILE_SIZE, "#fde047", 0.38, { delay: 0.06, lineWidth: 2.5 });
    spawnVfxAnim(act.x, act.y, "vfx_spear_thrust", 112, 0.42, { angle: ang, anchorX: 0.25 });
    spawnGroundDecal(act.x, act.y, "vfx_spear_impact_crater", 104, 0.95, { scaleStart: 0.55, scaleEnd: 1.05 });
    spawnGroundDecal(act.x, act.y, "vfx_ground_slam_shockwave", 92, 0.25, { angle: ang - Math.PI / 2, scaleStart: 0.45, scaleEnd: 1.55 });
  } else if (act.kind === "leap_start" && opp) {
    sfx.ultLeap();
    opp.leap = { progress: 0, duration: act.duration || 1.25, radius: act.radius || 2.8 };
    spawnBurst(act.x, act.y, "#fde047", 14, 1.1);
    addFloat(act.x, act.y - 0.5, "SKYFALL!", "#f97316");
  } else if (act.kind === "leap_land") {
    if (opp) opp.leap = null;
    sfx.ultSlam();
    sfx.heavyImpact();
    sfx.nova();
    const radPx = (act.radius || 2.8) * TILE_SIZE;
    spawnRing(act.x, act.y, radPx * 0.88, "#ffffff", 0.36, { delay: 0, lineWidth: 3.5 });
    spawnRing(act.x, act.y, radPx * 1.0, "#fde047", 0.44, { delay: 0.07, lineWidth: 3 });
    spawnRing(act.x, act.y, radPx * 1.12, "#f97316", 0.52, { delay: 0.14, lineWidth: 2.8 });
    spawnRing(act.x, act.y, radPx * 0.72, "#38bdf8", 0.44, { delay: 0.21, lineWidth: 2.4 });
    spawnRing(act.x, act.y, radPx * 1.24, "#fef08a", 0.56, { delay: 0.28, lineWidth: 2 });
    spawnVfxAnim(act.x, act.y, "vfx_divine_beam", radPx * 1.45, 0.72, { anchorX: 0.5, anchorY: 0.92 });
    spawnVfxAnim(act.x, act.y, "vfx_holy_nova", radPx * 1.65, 0.62, { alpha: 0.85 });
    spawnVfxAnim(act.x, act.y, "vfx_shockwave_ring", radPx * 2.0, 0.48, { alpha: 0.75 });
    spawnGroundDecal(act.x, act.y, "vfx_ground_slam_shockwave", radPx * 1.45, 0.24, { scaleStart: 0.1, scaleEnd: 2.0 });
    spawnGroundDecal(act.x, act.y, "vfx_skyfall_impact", radPx * 2.25, 0.8, { scaleStart: 0.72, scaleEnd: 1.12, spin: 0.35 });
    s.beams.push({ x: act.x * TILE_SIZE, y: act.y * TILE_SIZE, color: "#fde047", life: 0.44, maxLife: 0.44 });
    spawnBurst(act.x, act.y, "#f97316", 32, 1.7);
    spawnBurst(act.x, act.y, "#fde047", 20, 1.35);
  } else if (act.kind === "powerup_spawn" && act.powerup) {
    const pu = act.powerup;
    if (!s.pvpPowerups) s.pvpPowerups = [];
    if (!s.pvpClaimedPowerupIds?.has(pu.id) && !s.pvpPowerups.some((x) => x.id === pu.id)) {
      s.pvpPowerups.push(pu);
      triggerPvpPowerupSpawnEffects(pu);
    }
  } else if (act.kind === "powerup_claim") {
    s.pvpClaimedPowerupIds?.add(act.id);
    if (Array.isArray(s.pvpPowerups)) {
      const idx = s.pvpPowerups.findIndex((x) => x.id === act.id);
      if (idx >= 0) s.pvpPowerups.splice(idx, 1);
    }
    spawnRing(act.x, act.y, 34, act.color || "#facc15", 0.32);
    spawnBurst(act.x, act.y, act.color || "#facc15", 12, 1.0);
    if (act.byName && act.label) {
      addFloat(act.x, act.y - 0.35, `${act.byName}: ${act.label}`, act.color || "#fde047");
    }
  } else if (act.kind === "clear_charges" && opp) {
    opp.ultCharge = null;
    opp.radiantCharge = null;
    opp.valiantCharge = null;
    opp.leap = null;
  }
}

function applyServerHpSync(msg) {
  const s = runtime.state;
  if (!s?.isPvp || s.pvpRoundEnded || s.runEnded) return;
  if (typeof msg.round === "number" && msg.round !== (s.pvpRound || 1)) return;
  const p = s.player;
  if (!p || typeof msg.hp !== "number") return;
  const targetHp = Math.max(0, Math.round(msg.hp));
  if (targetHp < p.hp) {
    p.hp = targetHp;
    runtime.uiDirty = true;
    if (p.hp <= 0) {
      notifyLocalPvpDefeat();
    }
  }
}

export function applyIncomingPvpHit(msg) {
  const s = runtime.state;
  if (!s?.isPvp || s.pvpRoundEnded || s.runEnded) return;
  const p = s.player;
  const wallNow = performance.now();
  if (p.iFrames > 0 && p.pvpLastIFrameTs) {
    p.iFrames = Math.max(0, p.iFrames - Math.max(0, (wallNow - p.pvpLastIFrameTs) / 1000));
  }
  p.pvpLastIFrameTs = wallNow;
  if (p.iFrames > 0) {
    addFloat(p.x, p.y - 0.35, "EVADED!", "#38bdf8");
    return;
  }

  const stats = getPlayerStats(p);
  const rawDmg = Number(msg.dmg) || 1;
  const effectiveDef = Math.max(0, stats.def - (p.sunderTimer > 0 ? 3 : 0));
  const flatBlock = Math.floor(effectiveDef * 0.25);
  const pctMult = 100 / (100 + effectiveDef * 1.8);
  const dmg = Math.max(1, Math.round(Math.max(1, rawDmg - flatBlock) * pctMult));

  p.hp = s.isPvpSandbox ? Math.max(1, p.hp - dmg) : Math.max(0, p.hp - dmg);
  if (!msg.noIFrames) {
    p.iFrames = Math.max(p.iFrames || 0, 0.14);
    p.pvpLastIFrameTs = wallNow;
  }
  if (msg.stunDur) p.stunTimer = Math.max(p.stunTimer || 0, Number(msg.stunDur));
  if (msg.freezeDur) {
    p.frozenTimer = Math.max(p.frozenTimer || 0, Number(msg.freezeDur));
    p.frozenMaxTimer = Math.max(p.frozenMaxTimer || 0, p.frozenTimer);
  }
  if (msg.chillDur) p.slowTimer = Math.max(p.slowTimer || 0, Number(msg.chillDur));
  if (msg.sunderDur) p.sunderTimer = Math.max(p.sunderTimer || 0, Number(msg.sunderDur));
  p.kbX += Number(msg.knockX) || 0;
  p.kbY += Number(msg.knockY) || 0;

  sfx.hurt();
  s.shake = Math.max(s.shake, msg.isCrit ? 8 : 5);
  addFloat(p.x, p.y - 0.35, `-${dmg}${msg.isCrit ? "!" : ""}`, "#ef4444");
  spawnBurst(p.x, p.y, "#ef4444", 10, 1.1);
  addLog(`${s.pvpOpponent?.name || "Rival"}'s ${msg.source || "strike"} hit you for ${dmg} damage!`, "combat");
  runtime.uiDirty = true;

  if (p.hp <= 0 && !s.isPvpSandbox) {
    notifyLocalPvpDefeat();
  }
}

function handleRemoteRoundOver(msg) {
  clearPvpRoundLostRetry();
  const s = runtime.state;
  if (!s?.isPvp) return;
  s.pvpRoundEnded = true;
  s.pvpScores = [...(msg.scores || [0, 0])];
  const mySc = s.pvpScores[s.pvpMySlot] || 0;
  const oppSc = s.pvpScores[s.pvpMySlot === 0 ? 1 : 0] || 0;
  const isDraw = Boolean(msg.isDraw) || msg.winnerSlot < 0;
  const wonRound = !isDraw && msg.winnerSlot === s.pvpMySlot;
  const isTimeout = msg.reason === "timeout";

  if (wonRound && !isTimeout && s.pvpOpponent) {
    s.pvpOpponent.hp = 0;
  }
  try {
    if (!isTimeout && typeof window !== "undefined" && window.__phaserFx?.cameraZoomPulse) {
      window.__phaserFx.cameraZoomPulse(1.08, 280, 560);
    }
    if (wonRound) {
      sfx.levelUp?.();
    } else if (typeof sfx.hurt === "function") {
      sfx.hurt();
    } else {
      sfx.hit?.();
    }
  } catch {}

  const title = isDraw
    ? "TIME OVER — DRAW!"
    : wonRound
      ? `${isTimeout ? "TIME OVER" : "K.O.!"} — ROUND ${msg.round} WON!`
      : `${isTimeout ? "TIME OVER" : "K.O.!"} — ROUND ${msg.round} LOST`;
  const sub = `Score: ${mySc} - ${oppSc} · Next round starting...`;
  s.pvpRoundBanner = {
    title,
    sub,
    color: isDraw ? "#38bdf8" : wonRound ? "#fde047" : "#f87171",
  };
  try {
    showFloorBanner(`${title} (${mySc} - ${oppSc})`);
    runtime.uiDirty = true;
    if (pvpHooks.updateUI) pvpHooks.updateUI();
    if (pvpHooks.updateRoomAndBossHUD) pvpHooks.updateRoomAndBossHUD();
  } catch {}
}

function startPvpEndLobbyCountdown() {
  clearPvpEndCountdown();
  const cdEl = document.getElementById("pvp-match-countdown");
  const lobbyBtn = document.getElementById("btn-pvp-match-lobby");
  const endsAt = Date.now() + 4000;
  const finishReturn = () => {
    if (!runtime.state?.isPvp) {
      clearPvpEndCountdown();
      return;
    }
    returnToPvpLobbyFromMatch({ leaveRoom: false, openLobby: true });
  };
  const syncText = () => {
    const rem = Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));
    if (cdEl) {
      cdEl.textContent = rem > 0 ? `Returning to PvP Lobby in ${rem}s...` : "Returning to PvP Lobby...";
    }
    if (lobbyBtn) {
      lobbyBtn.textContent = rem > 0 ? `Go to PvP Lobby (${rem}s)` : "Go to PvP Lobby";
    }
    if (rem <= 0) {
      finishReturn();
    }
  };
  syncText();
  pvpEndCountdownTimer = setInterval(() => {
    if (!runtime.state?.isPvp) {
      clearPvpEndCountdown();
      return;
    }
    syncText();
  }, 250);
  pvpEndBackupTimer = setTimeout(finishReturn, 4200);
}

function showPvpMatchOverlay({ isWin, eyebrow, title, summary, statsHtml = "", isBotMatch = false }) {
  closeModalIfOpen("confirm-dialog", "match_over");
  closeModalIfOpen("pvp-guide-dialog", "match_over");
  closeModalIfOpen("skill-dialog", "match_over");
  closeModalIfOpen("end-dialog", "match_over");
  const overlay = document.getElementById("pvp-match-overlay");
  const card = document.getElementById("pvp-match-card");
  const eyebrowEl = document.getElementById("pvp-match-eyebrow");
  const titleEl = document.getElementById("pvp-match-title");
  const summaryEl = document.getElementById("pvp-match-summary");
  const statsEl = document.getElementById("pvp-match-stats");
  const cdEl = document.getElementById("pvp-match-countdown");
  const rematchBtn = document.getElementById("btn-pvp-match-rematch");
  const lobbyBtn = document.getElementById("btn-pvp-match-lobby");
  const menuBtn = document.getElementById("btn-pvp-match-menu");

  if (card) {
    card.classList.toggle("lose", !isWin);
  }
  if (eyebrowEl) eyebrowEl.textContent = eyebrow || "PVP ARENA · MATCH COMPLETE";
  if (titleEl) titleEl.textContent = title || (isWin ? "VICTORY!" : "DEFEATED");
  if (summaryEl) summaryEl.textContent = summary || "";
  if (statsEl) statsEl.innerHTML = statsHtml || "";

  if (rematchBtn) {
    const canRematch = isBotMatch
      ? Boolean(
          (runtime.state?.isHookWarsBot && lastHookBotConfig) ||
          (runtime.state?.isCoopBotRaid && lastCoopBotConfig) ||
          lastBotMatchConfig
        )
      : Boolean(pvpNet.connected);
    rematchBtn.hidden = !canRematch;
    rematchBtn.textContent = isBotMatch ? "Instant Rematch" : "Rematch in Lobby";
    rematchBtn.onclick = () => {
      if (isBotMatch && runtime.state?.isHookWarsBot && lastHookBotConfig) {
        startSoloHookWarsMatch(lastHookBotConfig);
      } else if (isBotMatch && runtime.state?.isCoopBotRaid && lastCoopBotConfig) {
        startSoloCoopBotRaid(lastCoopBotConfig);
      } else if (isBotMatch && lastBotMatchConfig) {
        startSoloPvpBotMatch(lastBotMatchConfig);
      } else {
        returnToPvpLobbyFromMatch({ leaveRoom: false, openLobby: true });
      }
    };
  }
  if (lobbyBtn) {
    lobbyBtn.textContent = isBotMatch ? "Solo Arena Setup" : "Go to PvP Lobby";
    lobbyBtn.onclick = () => returnToPvpLobbyFromMatch({ leaveRoom: false, openLobby: true });
  }
  if (menuBtn) {
    menuBtn.onclick = () => returnToPvpLobbyFromMatch({ leaveRoom: true, openLobby: false });
  }
  if (overlay) {
    overlay.hidden = false;
  }
  if (isBotMatch) {
    clearPvpEndCountdown();
    if (cdEl) cdEl.textContent = "Sparring complete — tap Instant Rematch to fight again!";
  } else {
    startPvpEndLobbyCountdown();
  }
}

function handleRemoteMatchOver(msg) {
  clearPvpRoundLostRetry();
  clearPvpBgHeartbeat();
  clearPvpBotRoundTimer();
  const s = runtime.state;
  if (!s?.isPvp || s.pvpMatchOverShown) return;
  s.pvpMatchOverShown = true;
  s.pvpRoundEnded = true;
  s.runEnded = true;
  s.pvpScores = [...(msg.scores || [0, 0])];
  const won = msg.winnerSlot === s.pvpMySlot;
  if (won && s.pvpOpponent && msg.reason !== "timeout") {
    s.pvpOpponent.hp = 0;
  }
  const isBotMatch = Boolean(s.isPvpBot);
  try {
    if (won) {
      sfx.victory();
      if (!isBotMatch) {
        runtime.meta.soulShards = (runtime.meta.soulShards || 0) + 2;
        saveMeta();
      }
    } else {
      sfx.gameOver();
    }
    if (pvpHooks.updateUI) pvpHooks.updateUI();
    if (pvpHooks.updateRoomAndBossHUD) pvpHooks.updateRoomAndBossHUD();
  } catch {}

  const myName = s.player?.name || "You";
  const oppName = s.pvpOpponent?.name || "Rival";
  const winnerName = won ? myName : oppName;
  const mySc = s.pvpScores[s.pvpMySlot] ?? 0;
  const oppSc = s.pvpScores[s.pvpMySlot === 0 ? 1 : 0] ?? 0;
  const matchStats = s.pvpStats || lastPvpMatchStats || {};
  const dmgTotal = Math.max(0, Math.round(matchStats.damageDealt || 0));
  const healTotal = Math.max(0, Math.round(matchStats.healingDone || 0));
  const critsTotal = Math.max(0, Math.round(matchStats.critsLanded || 0));
  const skillsTotal = Math.max(0, Math.round(matchStats.skillsHit || 0));
  const hwHighlights = s.isHookWars ? recordHookWarsCareerMatch(s, { isWin: won, isDraw: mySc === oppSc, myScore: mySc, oppScore: oppSc }) : null;

  showPvpMatchOverlay({
    isWin: won,
    isBotMatch,
    eyebrow: s.isHookWars
      ? "HOOK WARS · MATCH COMPLETE"
      : isBotMatch
        ? "SOLO AI SPARRING · MATCH COMPLETE"
        : "PVP ARENA · MATCH COMPLETE",
    title: s.isHookWars
      ? mySc === oppSc
        ? "DRAW — TIED HOOKS!"
        : won
          ? "HOOK MASTER VICTORY!"
          : "HOOKED TO DEFEAT!"
      : won
        ? `VICTORY! ${winnerName} Wins!`
        : `DEFEATED — ${winnerName} Wins!`,
    summary: s.isHookWars
      ? `Final Hook Score: ${mySc} - ${oppSc}`
      : won
        ? isBotMatch
          ? `You defeated ${oppName} (${mySc} - ${oppSc}) in Solo Sparring!`
          : `You defeated ${oppName} (${mySc} - ${oppSc}) and earned +2 Soul Shards!`
        : `${oppName} claimed the arena (${mySc} - ${oppSc}).`,
    statsHtml: s.isHookWars
      ? buildHookWarsStatsHtml(s, mySc, oppSc, hwHighlights)
      : `
      <div class="stat-pill"><span>SCORE</span><strong>${mySc} - ${oppSc}</strong></div>
      <div class="stat-pill"><span>DAMAGE DEALT</span><strong>${dmgTotal.toLocaleString()}</strong></div>
      <div class="stat-pill"><span>CRITS LANDED</span><strong>${critsTotal.toLocaleString()}</strong></div>
      <div class="stat-pill"><span>SKILLS HIT</span><strong>${skillsTotal.toLocaleString()}</strong></div>
      <div class="stat-pill"><span>HEALING / LEECH</span><strong>${healTotal.toLocaleString()}</strong></div>
      <div class="stat-pill"><span>ARENA</span><strong>${s.level.pvpMap?.name || "PvP"}</strong></div>
      <div class="stat-pill"><span>${isBotMatch ? "DIFFICULTY" : "PING"}</span><strong>${isBotMatch ? (s.pvpBotDifficulty || "hard").toUpperCase() : (runtime.netPingMs ? Math.round(runtime.netPingMs) + " ms" : "--")}</strong></div>
    `,
  });
}

function handleOpponentDisconnected() {
  clearPvpBgHeartbeat();
  clearPvpRoundLostRetry();
  const s = runtime.state;
  if (!s?.isPvp || s.runEnded || s.pvpMatchOverShown) return;
  s.pvpMatchOverShown = true;
  s.pvpRoundEnded = true;
  s.runEnded = true;
  if (s.isCoopRaid) {
    addLog("Your ally disconnected from the Co-op Boss Raid.", "story");
    showPvpMatchOverlay({
      isWin: false,
      eyebrow: "CO-OP BOSS RAID · ALLY LEFT",
      title: "Raid Ended — Ally Disconnected",
      summary: "Your co-op partner left the arena.",
    });
    return;
  }
  addLog("Opponent disconnected from the PvP Arena.", "story");
  const myName = s.player?.name || "You";
  showPvpMatchOverlay({
    isWin: true,
    eyebrow: "PVP ARENA · FORFEIT VICTORY",
    title: `VICTORY! ${myName} Wins!`,
    summary: "Your opponent left the arena.",
  });
}

function handlePvpConnectionLost(reasonText = "Connection to the PvP server was lost.") {
  clearPvpBgHeartbeat();
  clearPvpRoundLostRetry();
  const s = runtime.state;
  if (!s?.isPvp || s.runEnded || s.pvpMatchOverShown) return;
  s.pvpMatchOverShown = true;
  s.pvpRoundEnded = true;
  s.runEnded = true;
  addLog(reasonText, "story");
  showPvpMatchOverlay({
    isWin: false,
    eyebrow: "PVP ARENA · MATCH ENDED",
    title: "Match Ended",
    summary: reasonText,
  });
}

// ============================================================================
// 2-Player Co-op Boss Raid Runtime & Sync
// ============================================================================

export function broadcastCoopBossAction(action) {
  const s = runtime.state;
  if (!s?.isCoopRaid || !pvpNet.connected) return;
  pvpNet.send({ type: "coop_boss_action", action });
}

export function sendCoopBossHit(payload) {
  const s = runtime.state;
  if (!s?.isCoopRaid || !pvpNet.connected) return;
  if (s.pvpStats) {
    s.pvpStats.damageDealt = (s.pvpStats.damageDealt || 0) + Math.max(0, Math.round(payload?.dmg || 0));
    s.pvpStats.hitsLanded = (s.pvpStats.hitsLanded || 0) + 1;
    if (payload?.isCrit) s.pvpStats.critsLanded = (s.pvpStats.critsLanded || 0) + 1;
  }
  pvpNet.send({ type: "coop_boss_hit", ...payload });
}

function getActiveCoopBoss(s) {
  return (s?.level?.enemies || []).find((e) => e.isBoss && !e.isPvpPlayer) || null;
}

function applyCoopShrineEffect(side, fromPeer = false) {
  const s = runtime.state;
  const p = s?.player;
  const shrine = (s?.level?.coopShrines || []).find((sh) => sh.side === side);
  if (!s?.isCoopRaid || !p || !sh) return;
  sh.cd = sh.maxCd || 25;
  const stats = getPlayerStats(p);
  if (side === "west") {
    if (!p.isDowned) {
      const healAmt = Math.max(20, Math.round(stats.maxHp * 0.25));
      p.hp = Math.min(stats.maxHp, p.hp + healAmt);
      addFloat(p.x, p.y - 0.55, `SANCTUM HEAL +${healAmt}`, "#4ade80");
    }
    sfx.levelUp?.();
    spawnRing(sh.x, sh.y, 46, "#4ade80", 0.42);
    spawnBurst(sh.x, sh.y, "#4ade80", 16, 1.2);
  } else {
    if (!p.isDowned) {
      p.tempAtkTimer = Math.max(p.tempAtkTimer || 0, 8.0);
      p.tempAtk = Math.max(p.tempAtk || 0, 12);
      p.hasteTimer = Math.max(p.hasteTimer || 0, 8.0);
      addFloat(p.x, p.y - 0.55, "SANCTUM FURY!", "#fbbf24");
    }
    sfx.levelUp?.();
    spawnRing(sh.x, sh.y, 46, "#fbbf24", 0.42);
    spawnBurst(sh.x, sh.y, "#fbbf24", 16, 1.2);
  }
  if (!fromPeer) {
    broadcastCoopBossAction({ kind: "coop_shrine", side });
  }
}

function triggerCrownOverload(boss) {
  const s = runtime.state;
  if (!s?.isCoopRaid || !s.coopSeals) return;
  s.coopSeals.active = false;
  s.coopSeals.timer = 0;
  s.coopSeals.cooldown = 22.0;
  if (boss && boss.hp > 0) {
    boss.stunTimer = Math.max(boss.stunTimer || 0, 2.5);
    boss.sunderTimer = Math.max(boss.sunderTimer || 0, 6.0);
    const overloadDmg = Math.max(80, Math.round((boss.maxHp || 1500) * 0.08));
    boss.hp = Math.max(1, boss.hp - overloadDmg);
    addFloat(boss.x, boss.y - 0.85, `CROWN OVERLOAD! -${overloadDmg}`, "#38bdf8");
    spawnRing(boss.x, boss.y, 72, "#38bdf8", 0.52);
    spawnRing(boss.x, boss.y, 98, "#fde047", 0.62, { delay: 0.05 });
    spawnBurst(boss.x, boss.y, "#38bdf8", 24, 1.45);
  }
  for (const spot of s.coopSeals.spots || []) {
    spawnRing(spot.x, spot.y, 42, "#fde047", 0.45);
  }
  sfx.ultSlam();
  s.shake = Math.max(s.shake || 0, 10);
  if (typeof window !== "undefined" && window.__phaserFx) {
    window.__phaserFx.pulseBloom?.(1.75, 420);
    window.__phaserFx.cameraZoomPulse?.(1.045, 110, 300);
  }
}

function updateCoopAllyBotAI(dt) {
  const s = runtime.state;
  const p = s?.player;
  const opp = s?.pvpOpponent;
  const lvl = s?.level;
  if (!s?.isCoopBotRaid || !opp || !lvl || s.pvpRoundEnded || s.runEnded) return;
  if (opp.isDowned || opp.hp <= 0) return;

  opp.hurtTimer = Math.max(0, (opp.hurtTimer || 0) - dt);
  opp.iFrames = Math.max(0, (opp.iFrames || 0) - dt);
  opp.animTimer = Math.max(0, (opp.animTimer || 0) - dt);
  opp.botAttackCd = Math.max(0, (opp.botAttackCd || 0) - dt);
  opp.botSkillCd = Math.max(0, (opp.botSkillCd || 0) - dt);

  const boss = getActiveCoopBoss(s);
  const diffKey = s.pvpBotDifficulty || "hard";
  const allyCfg = diffKey === "nightmare"
    ? { dmgMult: 1.25, cdMult: 0.78, speedMult: 1.1 }
    : diffKey === "easy"
      ? { dmgMult: 0.75, cdMult: 1.35, speedMult: 0.88 }
      : diffKey === "normal"
        ? { dmgMult: 0.9, cdMult: 1.15, speedMult: 0.95 }
        : { dmgMult: 1.0, cdMult: 1.0, speedMult: 1.0 };
  const spd = (opp.heroClass === "ranger" ? 3.85 : opp.heroClass === "reaver" ? 3.7 : 3.5) * allyCfg.speedMult;

  // Priority 1: Revive downed player
  if (p?.isDowned) {
    const dx = p.x - opp.x;
    const dy = p.y - opp.y;
    const dist = Math.hypot(dx, dy);
    if (dist > 1.35) {
      const ang = Math.atan2(dy, dx);
      opp.facingLeft = Math.cos(ang) < 0;
      tryMovePvpBot(opp, lvl, Math.cos(ang) * spd * dt, Math.sin(ang) * spd * dt);
      opp.targetX = opp.x;
      opp.targetY = opp.y;
      opp.anim = "walk";
    } else {
      opp.anim = "idle";
      p.reviveProgress = Math.min(1, (p.reviveProgress || 0) + dt / 2.0);
      if (p.reviveProgress >= 1) {
        applyCoopReviveComplete();
      }
    }
    return;
  }

  // Priority 2: Twin Rune Overload Seals
  if (s.coopSeals?.active && s.coopSeals.spots?.length >= 2 && p && !p.isDowned) {
    const spots = s.coopSeals.spots;
    const dP0 = Math.hypot(p.x - spots[0].x, p.y - spots[0].y);
    const dP1 = Math.hypot(p.x - spots[1].x, p.y - spots[1].y);
    const targetSeal = dP0 <= dP1 ? spots[1] : spots[0];
    const sdx = targetSeal.x - opp.x;
    const sdy = targetSeal.y - opp.y;
    if (Math.hypot(sdx, sdy) > 0.75) {
      const ang = Math.atan2(sdy, sdx);
      opp.facingLeft = Math.cos(ang) < 0;
      tryMovePvpBot(opp, lvl, Math.cos(ang) * spd * dt, Math.sin(ang) * spd * dt);
      opp.targetX = opp.x;
      opp.targetY = opp.y;
      opp.anim = "walk";
      return;
    }
  }

  if (!boss || boss.hp <= 0) {
    opp.anim = "idle";
    return;
  }

  const dx = boss.x - opp.x;
  const dy = boss.y - opp.y;
  const dist = Math.hypot(dx, dy);
  const ang = Math.atan2(dy, dx);
  opp.facingLeft = Math.cos(ang) < 0;
  opp.aimAngle = ang;

  const isRanged = opp.heroClass === "mage" || opp.heroClass === "ranger";
  const prefRange = isRanged ? 4.8 : 1.75;

  if (dist > prefRange + 0.45) {
    tryMovePvpBot(opp, lvl, Math.cos(ang) * spd * dt, Math.sin(ang) * spd * dt);
    opp.anim = "walk";
  } else if (isRanged && dist < 2.5) {
    tryMovePvpBot(opp, lvl, -Math.cos(ang) * spd * 0.85 * dt, -Math.sin(ang) * spd * 0.85 * dt);
    opp.anim = "walk";
  } else if (opp.animTimer <= 0) {
    opp.anim = "idle";
  }
  opp.targetX = opp.x;
  opp.targetY = opp.y;

  const dealBotBossDamage = (rawDmg, label, isCrit = false) => {
    const dmg = Math.max(4, Math.round(rawDmg));
    boss.hp -= dmg;
    boss.hurtTimer = 0.14;
    addFloat(boss.x, boss.y, `${dmg}${isCrit ? "!" : ""}`, isCrit ? "#fde047" : "#6ee7b7");
    spawnBurst(boss.x, boss.y, isCrit ? "#fde047" : "#34d399", 7);
    if (boss.hp <= 0 && !boss.enraged) {
      boss.enraged = true;
      boss.hp = boss.maxHp;
      addFloat(boss.x, boss.y - 0.65, "PHASE 2 — ENRAGED!", "#ef4444");
      spawnRing(boss.x, boss.y, 54, "#ef4444", 0.4);
    } else if (boss.hp <= 0) {
      boss.hp = 0;
    }
  };

  // Basic attack
  if (opp.botAttackCd <= 0 && dist <= (isRanged ? 8.5 : 2.3)) {
    opp.botAttackCd = (isRanged ? 0.55 : 0.62) * allyCfg.cdMult;
    opp.anim = "attack";
    opp.animTimer = 0.24;
    const isCrit = Math.random() < 0.22;
    const dmg = (isRanged ? 38 : 48) * allyCfg.dmgMult * (isCrit ? 1.5 : 1);
    if (isRanged) {
      spawnVfxAnim(opp.x + Math.cos(ang) * 0.4, opp.y + Math.sin(ang) * 0.4, "vfx_arcane_beam", Math.max(48, dist * TILE_SIZE), 0.25, { angle: ang, anchorX: 0, anchorY: 0.5 });
    } else {
      s.slashes.push({ x: opp.x * TILE_SIZE, y: opp.y * TILE_SIZE, angle: ang, radius: 36, color: "#6ee7b7", life: 0.2, maxLife: 0.2 });
    }
    dealBotBossDamage(dmg, "Ally Strike", isCrit);
  }

  // Signature skill burst every ~3.2s
  if (opp.botSkillCd <= 0 && dist <= 7.5) {
    opp.botSkillCd = 3.2 * allyCfg.cdMult;
    opp.anim = "attack";
    opp.animTimer = 0.3;
    spawnRing(boss.x, boss.y, 44, "#34d399", 0.36);
    dealBotBossDamage((95 + Math.random() * 35) * allyCfg.dmgMult, "Ally Skill", true);
  }
}

function updateCoopRaidFrame(dt) {
  const s = runtime.state;
  const p = s?.player;
  const opp = s?.pvpOpponent;
  if (!s?.isCoopRaid || !p || s.pvpRoundEnded || s.runEnded) return;

  if (s.isCoopBotRaid) {
    updateCoopAllyBotAI(dt);
  }

  // 0. Co-op Sanctum Shrines (West = Team Heal, East = Team Fury)
  for (const sh of s.level?.coopShrines || []) {
    if (sh.cd > 0) sh.cd = Math.max(0, sh.cd - dt);
    if (!p.isDowned && sh.cd <= 0 && Math.hypot(p.x - sh.x, p.y - sh.y) <= 1.25) {
      applyCoopShrineEffect(sh.side, false);
    }
  }

  // 1. Revive channel when standing near downed ally
  if (!p.isDowned && opp && opp.isDowned) {
    const dist = Math.hypot(p.x - opp.x, p.y - opp.y);
    if (dist <= 2.15) {
      s.coopReviveTargetProgress = Math.min(1, (s.coopReviveTargetProgress || 0) + dt / 2.0);
      opp.reviveProgress = s.coopReviveTargetProgress;
      s.coopReviveSyncAccum = (s.coopReviveSyncAccum || 0) + dt;
      if (s.coopReviveSyncAccum >= 0.1) {
        s.coopReviveSyncAccum = 0;
        pvpNet.send({ type: "coop_revive_progress", progress: Math.round(s.coopReviveTargetProgress * 100) / 100 });
      }
      if (s.coopReviveTargetProgress >= 1) {
        s.coopReviveTargetProgress = 0;
        opp.isDowned = false;
        opp.reviveProgress = 0;
        opp.hp = Math.round((opp.maxHp || 1000) * 0.45);
        addFloat(opp.x, opp.y - 0.65, "ALLY REVIVED!", "#4ade80");
        spawnRing(opp.x, opp.y, 44, "#4ade80", 0.4);
        sfx.levelUp();
        pvpNet.send({ type: "coop_revive_complete" });
      }
    } else if ((s.coopReviveTargetProgress || 0) > 0) {
      s.coopReviveTargetProgress = Math.max(0, s.coopReviveTargetProgress - dt * 0.35);
      opp.reviveProgress = s.coopReviveTargetProgress;
    }
  } else {
    s.coopReviveTargetProgress = 0;
  }

  // 2. Team Wipe check (both players downed)
  if (p.isDowned && opp && opp.isDowned && !s.coopWipeSent) {
    s.coopWipeSent = true;
    const wipePayload = {
      type: "coop_raid_over",
      victory: false,
      bossesCleared: s.coopBossIndex || 0,
      totalBosses: s.coopBossQueue?.length || 1,
      elapsedSec: Math.round(s.coopElapsed || 0),
      reason: "wipe",
    };
    if (s.isCoopBotRaid) {
      handleCoopRaidOver(wipePayload);
    } else {
      pvpNet.send(wipePayload);
    }
    return;
  }

  // 3. Host-authoritative Boss state sync & Gauntlet progression
  if (s.pvpMySlot === 0) {
    const boss = getActiveCoopBoss(s);
    if (boss && boss.hp <= 0 && boss.enraged) {
      const nextIdx = (s.coopBossIndex || 0) + 1;
      const queue = s.coopBossQueue || [];
      if (nextIdx < queue.length) {
        advanceToNextCoopBoss(nextIdx, queue[nextIdx]);
        if (!s.isCoopBotRaid) {
          pvpNet.send({ type: "coop_next_boss", bossIndex: nextIdx, bossId: queue[nextIdx] });
        }
      } else {
        const winPayload = {
          type: "coop_raid_over",
          victory: true,
          bossesCleared: queue.length,
          totalBosses: queue.length,
          elapsedSec: Math.round(s.coopElapsed || 0),
          reason: "victory",
        };
        if (s.isCoopBotRaid) {
          handleCoopRaidOver(winPayload);
        } else {
          pvpNet.send(winPayload);
        }
      }
      return;
    }

    if (boss) {
      // Twin Rune Overload Seals (Phase 2 Co-op Stagger)
      if (s.coopSeals && boss.enraged && boss.hp > 0) {
        if (!s.coopSeals.active) {
          s.coopSeals.cooldown = Math.max(0, (s.coopSeals.cooldown || 0) - dt);
          if (s.coopSeals.cooldown <= 0) {
            s.coopSeals.active = true;
            s.coopSeals.timer = 8.0;
            s.coopSeals.cooldown = 22.0;
            addFloat(boss.x, boss.y - 0.85, "TWIN SEALS ACTIVE! STEP ON BOTH!", "#38bdf8");
            broadcastCoopBossAction({ kind: "coop_seals", active: true, timer: 8.0 });
          }
        } else {
          s.coopSeals.timer = Math.max(0, (s.coopSeals.timer || 0) - dt);
          const spots = s.coopSeals.spots || [];
          const pAlive = !p.isDowned && p.hp > 0;
          const oppAlive = Boolean(opp && !opp.isDowned && opp.hp > 0);
          if (spots.length >= 2 && pAlive && oppAlive) {
            const pOn0 = Math.hypot(p.x - spots[0].x, p.y - spots[0].y) <= 1.45;
            const oppOn1 = Math.hypot(opp.x - spots[1].x, opp.y - spots[1].y) <= 1.45;
            const pOn1 = Math.hypot(p.x - spots[1].x, p.y - spots[1].y) <= 1.45;
            const oppOn0 = Math.hypot(opp.x - spots[0].x, opp.y - spots[0].y) <= 1.45;
            if ((pOn0 && oppOn1) || (pOn1 && oppOn0)) {
              triggerCrownOverload(boss);
              broadcastCoopBossAction({ kind: "coop_overload" });
            }
          }
          if (s.coopSeals.active && s.coopSeals.timer <= 0) {
            s.coopSeals.active = false;
            broadcastCoopBossAction({ kind: "coop_seals", active: false });
          }
        }
      }

      s.coopBossSyncAccum = (s.coopBossSyncAccum || 0) + dt;
      if (s.coopBossSyncAccum >= 0.055 && pvpNet.connected) {
        s.coopBossSyncAccum = 0;
        pvpNet.send({
          type: "coop_boss_sync",
          bossId: boss.id,
          bossIndex: s.coopBossIndex || 0,
          x: Math.round(boss.x * 100) / 100,
          y: Math.round(boss.y * 100) / 100,
          z: Math.round((boss.z || 0) * 10) / 10,
          hp: Math.max(0, Math.round(boss.hp)),
          maxHp: Math.max(1, Math.round(boss.maxHp)),
          facingLeft: Boolean(boss.facingLeft),
          anim: boss.anim || "idle",
          enraged: Boolean(boss.enraged),
          stunTimer: Math.round((boss.stunTimer || 0) * 100) / 100,
          frozenTimer: Math.round((boss.frozenTimer || 0) * 100) / 100,
        });
      }
    }
  }
}

function advanceToNextCoopBoss(nextIdx, nextBossId) {
  const s = runtime.state;
  const p = s?.player;
  if (!s?.isCoopRaid || !p) return;
  s.coopBossIndex = nextIdx;
  s.level.enemies = (s.level.enemies || []).filter((e) => e.isPvpPlayer);
  s.enemyHazards = [];
  if (s.coopSeals) {
    s.coopSeals.active = false;
    s.coopSeals.timer = 0;
    s.coopSeals.cooldown = 6.0;
  }
  applyCoopSanctumTheme(s.level, nextBossId);
  s.bossFightStarted = false;
  const nextBoss = spawnCoopBossEntity(s.level, nextBossId, nextIdx, s.coopBossQueue?.length || 1);
  s.level.enemies.push(nextBoss);

  // Restore +25% HP & revive downed hero between Gauntlet bosses
  const stats = getPlayerStats(p);
  if (p.isDowned) {
    p.isDowned = false;
    p.reviveProgress = 0;
    p.hp = Math.round(stats.maxHp * 0.45);
  } else {
    p.hp = Math.min(stats.maxHp, p.hp + Math.round(stats.maxHp * 0.25));
  }
  p.iFrames = Math.max(p.iFrames || 0, 1.5);
  triggerCoopBossIntro(nextBoss);
}

function applyCoopBossSync(msg) {
  const s = runtime.state;
  if (!s?.isCoopRaid || s.pvpMySlot === 0) return;
  const boss = getActiveCoopBoss(s);
  if (!boss || boss.id !== msg.bossId) return;
  boss.x = Number(msg.x) ?? boss.x;
  boss.y = Number(msg.y) ?? boss.y;
  boss.z = Number(msg.z) || 0;
  boss.hp = typeof msg.hp === "number" ? msg.hp : boss.hp;
  boss.maxHp = typeof msg.maxHp === "number" ? msg.maxHp : boss.maxHp;
  boss.facingLeft = Boolean(msg.facingLeft);
  boss.anim = msg.anim || "idle";
  if (msg.enraged && !boss.enraged) {
    boss.enraged = true;
    addFloat(boss.x, boss.y - 0.65, "PHASE 2 — ENRAGED!", "#ef4444");
    spawnRing(boss.x, boss.y, 54, "#ef4444", 0.4);
  }
  if (typeof msg.stunTimer === "number") boss.stunTimer = msg.stunTimer;
  if (typeof msg.frozenTimer === "number") boss.frozenTimer = msg.frozenTimer;
}

function applyCoopBossAction(msg) {
  const s = runtime.state;
  const p = s?.player;
  const act = msg?.action;
  if (!s?.isCoopRaid || !p || !act) return;
  if (act.kind === "coop_shrine") {
    applyCoopShrineEffect(act.side, true);
    return;
  }
  if (act.kind === "coop_seals" && s.coopSeals) {
    s.coopSeals.active = Boolean(act.active);
    s.coopSeals.timer = Number(act.timer) || 0;
    if (s.coopSeals.active) {
      const boss = getActiveCoopBoss(s);
      if (boss) addFloat(boss.x, boss.y - 0.85, "TWIN SEALS ACTIVE! STEP ON BOTH!", "#38bdf8");
    }
    return;
  }
  if (act.kind === "coop_overload") {
    triggerCrownOverload(getActiveCoopBoss(s));
    return;
  }
  if (act.kind === "boss_hit_ally" && s.pvpMySlot === 1) {
    if (p.iFrames > 0 || p.isDowned || s.runEnded) return;
    const stats = getPlayerStats(p);
    const flatBlock = Math.floor(stats.def * 0.35) + (stats.flatBlock || 0);
    const pctMult = 100 / (100 + stats.def * 2.2);
    const dmg = Math.max(1, Math.round(Math.max(1, (act.dmg || 20) - flatBlock) * pctMult));
    p.hp = Math.max(0, p.hp - dmg);
    p.iFrames = 0.45;
    p.anim = "hurt";
    p.animTimer = 0.25;
    p.kbX += act.knockX || 0;
    p.kbY += act.knockY || 0;
    s.shake = Math.max(s.shake || 0, 5);
    sfx.hit();
    addFloat(p.x, p.y, `-${dmg}`, "#ef4444");
    spawnBurst(p.x, p.y, "#ef4444", 10);
    runtime.uiDirty = true;
    if (p.hp <= 0) {
      p.hp = 0;
      p.isDowned = true;
      p.anim = "death";
      addFloat(p.x, p.y - 0.5, "DOWNED!", "#ef4444");
    }
  }
}

function applyIncomingCoopBossHit(msg) {
  const s = runtime.state;
  if (!s?.isCoopRaid || s.pvpMySlot !== 0) return;
  const boss = getActiveCoopBoss(s);
  if (!boss || boss.hp <= 0) return;
  const dmg = Math.max(1, Math.round(Number(msg.dmg) || 0));
  boss.hp -= dmg;
  boss.hurtTimer = 0.16;
  if (msg.stunDur) boss.stunTimer = Math.max(boss.stunTimer || 0, Number(msg.stunDur));
  if (msg.freezeDur) boss.frozenTimer = Math.max(boss.frozenTimer || 0, Number(msg.freezeDur));
  if (msg.chillDur) boss.chilled = Math.max(boss.chilled || 0, Number(msg.chillDur));
  if (msg.sunderDur) boss.sunderTimer = Math.max(boss.sunderTimer || 0, Number(msg.sunderDur));
  addFloat(boss.x, boss.y, `${dmg}${msg.isCrit ? "!" : ""}`, msg.isCrit ? "#fde047" : "#38bdf8");
  spawnBurst(boss.x, boss.y, msg.isCrit ? "#fde047" : "#38bdf8", 7);
  if (boss.hp <= 0 && !boss.enraged) {
    boss.enraged = true;
    boss.hp = boss.maxHp;
    addFloat(boss.x, boss.y - 0.65, "PHASE 2 — ENRAGED!", "#ef4444");
    spawnRing(boss.x, boss.y, 54, "#ef4444", 0.4);
  }
}

function applyCoopReviveProgress(msg) {
  const s = runtime.state;
  const p = s?.player;
  if (!s?.isCoopRaid || !p || !p.isDowned) return;
  p.reviveProgress = Math.max(0, Math.min(1, Number(msg.progress) || 0));
}

function applyCoopReviveComplete() {
  const s = runtime.state;
  const p = s?.player;
  if (!s?.isCoopRaid || !p || !p.isDowned) return;
  const stats = getPlayerStats(p);
  p.isDowned = false;
  p.reviveProgress = 0;
  p.hp = Math.round(stats.maxHp * 0.45);
  p.iFrames = 2.0;
  p.anim = "idle";
  addFloat(p.x, p.y - 0.65, "REVIVED!", "#4ade80");
  spawnRing(p.x, p.y, 44, "#4ade80", 0.4);
  sfx.levelUp();
  runtime.uiDirty = true;
}

function handleCoopNextBoss(msg) {
  const s = runtime.state;
  if (!s?.isCoopRaid || s.pvpMySlot === 0) return;
  advanceToNextCoopBoss(Number(msg.bossIndex) || 0, msg.bossId);
}

function handleCoopRaidOver(msg) {
  clearPvpBgHeartbeat();
  const s = runtime.state;
  if (!s?.isCoopRaid || s.pvpMatchOverShown) return;
  s.pvpMatchOverShown = true;
  s.pvpRoundEnded = true;
  s.runEnded = true;
  const won = Boolean(msg.victory);
  if (won) {
    runtime.meta.soulShards = (runtime.meta.soulShards || 0) + 4;
    saveMeta();
  }
  const cleared = Number(msg.bossesCleared) || 0;
  const total = Number(msg.totalBosses) || 1;
  const sec = Math.max(0, Number(msg.elapsedSec) || Math.round(s.coopElapsed || 0));
  const mm = String(Math.floor(sec / 60)).padStart(2, "0");
  const ss = String(sec % 60).padStart(2, "0");
  showPvpMatchOverlay({
    isWin: won,
    eyebrow: won ? "CO-OP BOSS RAID · VICTORY" : "CO-OP BOSS RAID · TEAM WIPE",
    title: won ? "RAID CLEARED!" : "RAID FAILED — ALL HEROES DOWN",
    summary: won
      ? `You and your ally defeated ${cleared}/${total} Boss${total > 1 ? "es" : ""} and earned +4 Soul Shards!`
      : `Your party fell after clearing ${cleared}/${total} Boss${total > 1 ? "es" : ""}.`,
    statsHtml: `
      <div class="stat-pill"><span>BOSSES CLEARED</span><strong>${cleared} / ${total}</strong></div>
      <div class="stat-pill"><span>RAID TIME</span><strong>${mm}:${ss}</strong></div>
      <div class="stat-pill"><span>DAMAGE DEALT</span><strong>${(s.pvpStats?.damageDealt || 0).toLocaleString()}</strong></div>
      <div class="stat-pill"><span>ARENA</span><strong>${s.level.pvpMap?.name || "Co-op"}</strong></div>
    `,
  });
}

// ============================================================================
// Hook Wars (Split-River Hook Duel) Runtime & Sync
// ============================================================================

export const HOOK_WARS_UPGRADE_COSTS = [100, 175, 250, 350, 450];

function parseHookMode(raw) {
  if (raw === "kills5") return { goalKills: 5, timeSec: 0 };
  if (raw === "kills10") return { goalKills: 10, timeSec: 0 };
  const mins = Math.max(1, Math.min(5, Math.round(Number(raw) || 2)));
  return { goalKills: 0, timeSec: mins * 60 };
}

export function buyHookWarsUpgrade(kind) {
  const s = runtime.state;
  const p = s?.player;
  if (!s?.isHookWars || !p || s.pvpRoundEnded || s.runEnded) return false;
  if (!s.hookWarsUpgrades) s.hookWarsUpgrades = { spd: 0, rng: 0, dmg: 0, dash: 0 };
  const lv = s.hookWarsUpgrades[kind] ?? -1;
  if (lv < 0 || lv >= HOOK_WARS_UPGRADE_COSTS.length) return false;
  const cost = HOOK_WARS_UPGRADE_COSTS[lv];
  if ((s.hookWarsGold || 0) < cost) return false;
  s.hookWarsGold -= cost;
  s.hookWarsUpgrades[kind] = lv + 1;
  sfx.levelUp?.();
  const labels = { spd: "HOOK SPEED", rng: "HOOK RANGE", dmg: "HOOK DMG", dash: "DASH HASTE" };
  addFloat(p.x, p.y - 0.65, `+${labels[kind] || "UPGRADE"} LV${lv + 1}!`, "#fde047");
  spawnRing(p.x, p.y, 44, "#fde047", 0.32);
  pvpHooks.updateRoomAndBossHUD?.();
  return true;
}

function syncPrimaryHookRune(s) {
  s.hookWarsRune = (s.hookWarsRunes && s.hookWarsRunes[0]) || null;
}

function tryBuyBotHookUpgrade(s, opp) {
  if (!s?.isHookWarsBot) return;
  const diff = s.pvpBotDifficulty || "hard";
  if (diff !== "hard" && diff !== "nightmare") return;
  if (!s.hookWarsBotUpgrades) s.hookWarsBotUpgrades = { spd: 0, rng: 0, dmg: 0, dash: 0 };
  const order = ["spd", "dmg", "rng", "dash"];
  let pick = null;
  let minLv = 99;
  for (const k of order) {
    const lv = s.hookWarsBotUpgrades[k] || 0;
    if (lv < HOOK_WARS_UPGRADE_COSTS.length && lv < minLv) {
      minLv = lv;
      pick = k;
    }
  }
  if (!pick) return;
  const cost = HOOK_WARS_UPGRADE_COSTS[minLv];
  if ((s.hookWarsBotGold || 0) < cost) return;
  s.hookWarsBotGold -= cost;
  s.hookWarsBotUpgrades[pick] = minLv + 1;
  if (opp) {
    addFloat(opp.x, opp.y - 0.72, `BOT +${pick.toUpperCase()} LV${minLv + 1}`, "#fda4af");
  }
}

export function sendHookWarsEmote(text) {
  const s = runtime.state;
  const p = s?.player;
  if (!s?.isHookWars || !p || s.pvpRoundEnded || s.runEnded || !text) return false;
  const now = performance.now();
  if (s._lastHwEmoteAt && now - s._lastHwEmoteAt < 2500) return false;
  s._lastHwEmoteAt = now;
  const safeText = String(text).slice(0, 32);
  addFloat(p.x, p.y - 1.05, safeText, "#fde047");
  sfx.pickup?.();
  pvpHooks.pushHookWarsKillFeed?.({ text: `${p.name || "You"}: ${safeText}`, tone: "you" });
  if (!s.isHookWarsBot && pvpNet.connected) {
    broadcastPvpAction({ kind: "hook_emote", text: safeText });
  }
  return true;
}

export function launchLocalHook(angle) {
  const s = runtime.state;
  const p = s?.player;
  if (!s?.isHookWars || !p || p.hp <= 0 || s.pvpRoundEnded || s.runEnded) return;
  if (s.hookWarsInFlight || (s.hookWarsCd || 0) > 0) return;
  s.hookWarsInFlight = true;
  if (!s.hookWarsStats) s.hookWarsStats = { thrown: 0, landed: 0, longestDist: 0, bestStreak: 0, runesSnatched: 0 };
  s.hookWarsStats.thrown += 1;
  p.anim = "cast";
  p.animTimer = 0.42;
  p.aimAngle = angle;
  p.facingLeft = Math.cos(angle) < 0;
  sfx.hookThrow?.();
  const isHaste = s.hookWarsBuff === "haste";
  const isLong = s.hookWarsBuff === "long";
  const isCrimson = s.hookWarsBuff === "crimson";
  const isDouble = s.hookWarsBuff === "double";
  const isFrost = s.hookWarsBuff === "frost";
  if (isCrimson || isDouble || isFrost) {
    s.hookWarsBuff = null;
    s.hookWarsBuffTimer = 0;
  }
  const spdBonus = (s.hookWarsUpgrades?.spd || 0) * 1.4 + (s.hookWarsEvent?.kind === "frenzy" ? 2.5 : 0);
  const rngBonus = (s.hookWarsUpgrades?.rng || 0) * 1.5;
  const speed = (isHaste ? 21.0 : 15.5) + spdBonus;
  const maxDist = (isLong ? 21.5 : 16.5) + rngBonus;
  const castAngles = isDouble ? [angle - 0.12, angle + 0.12] : [angle];
  for (const a of castAngles) {
    const hook = {
      owner: "local",
      slot: s.pvpMySlot || 0,
      originX: p.x,
      originY: p.y,
      startX: p.x,
      startY: p.y,
      x: p.x,
      y: p.y,
      angle: a,
      speed,
      maxDist,
      crimson: isCrimson,
      frost: isFrost,
      twin: isDouble,
      dist: 0,
      phase: "extend",
      latched: false,
      bounced: false,
      bouncePoint: null,
    };
    s.hookWarsHooks.push(hook);
    if (pvpNet.connected) {
      broadcastPvpAction({
        kind: "hook_cast",
        x: p.x,
        y: p.y,
        angle: a,
        speed,
        maxDist,
        crimson: isCrimson,
        frost: isFrost,
        twin: isDouble,
      });
    }
  }
}

function handleRemoteHookAction(act) {
  const s = runtime.state;
  const p = s?.player;
  const opp = s?.pvpOpponent;
  if (!s?.isHookWars || !p || !opp) return;
  if (act.kind === "hook_cast") {
    opp.anim = "cast";
    opp.animTimer = 0.35;
    opp.aimAngle = act.angle || 0;
    opp.facingLeft = Math.cos(act.angle || 0) < 0;
    sfx.hookThrow?.();
    const ox = Number(act.x) || opp.x;
    const oy = Number(act.y) || opp.y;
    const angle = Number(act.angle) || 0;
    const speed = Number(act.speed) || 15.5;
    const maxDist = Number(act.maxDist) || 16.5;
    const leadSec = Math.min(0.07, Math.max(0, (runtime.netPingMs || 0) * 0.0004));
    const initDist = Math.min(maxDist * 0.3, speed * leadSec);
    s.hookWarsHooks.push({
      owner: "opp",
      slot: s.pvpMySlot === 0 ? 1 : 0,
      originX: ox,
      originY: oy,
      startX: ox,
      startY: oy,
      x: ox + Math.cos(angle) * initDist,
      y: oy + Math.sin(angle) * initDist,
      angle,
      speed,
      maxDist,
      crimson: Boolean(act.crimson),
      frost: Boolean(act.frost),
      twin: Boolean(act.twin),
      dist: initDist,
      phase: "extend",
      latched: false,
      bounced: false,
      bouncePoint: null,
    });
  } else if (act.kind === "hook_rune_spawn" && act.rune) {
    if (!Array.isArray(s.hookWarsRunes)) s.hookWarsRunes = [];
    s.hookWarsRunes.push(act.rune);
    syncPrimaryHookRune(s);
    addFloat(act.rune.x, act.rune.y - 0.6, `${act.rune.name} SPAWNED!`, act.rune.color || "#38bdf8");
  } else if (act.kind === "hook_rune_grab") {
    if (Array.isArray(s.hookWarsRunes) && s.hookWarsRunes.length) {
      const idx = act.runeId ? s.hookWarsRunes.findIndex((r) => r.id === act.runeId) : 0;
      s.hookWarsRunes.splice(idx >= 0 ? idx : 0, 1);
    }
    syncPrimaryHookRune(s);
    s.hookWarsRuneTimer = 16.0;
  } else if (act.kind === "hook_event") {
    if (act.eventKind === "double_rune") {
      s.hookWarsEvent = { kind: "double_rune", name: "DOUBLE RUNE", timer: 10.0 };
      if (Array.isArray(act.runes)) {
        if (!Array.isArray(s.hookWarsRunes)) s.hookWarsRunes = [];
        s.hookWarsRunes.push(...act.runes);
        syncPrimaryHookRune(s);
      }
      sfx.nova?.();
      pvpHooks.triggerHookWarsCallout?.({
        variant: "frost",
        badge: "✨ ARENA EVENT!",
        title: "DOUBLE RUNE SURGE!",
        detail: "2 POWERUP RUNES DRIFTING IN THE RIVER!",
        durationMs: 2200,
      });
      pvpHooks.pushHookWarsKillFeed?.({ text: "✨ EVENT: DOUBLE RUNE SURGE!", tone: "sd" });
    } else if (act.eventKind === "frenzy") {
      s.hookWarsEvent = { kind: "frenzy", name: "FRENZY", timer: 10.0 };
      sfx.nova?.();
      pvpHooks.triggerHookWarsCallout?.({
        variant: "kill",
        badge: "🔥 ARENA EVENT!",
        title: "HOOK FRENZY (10s)!",
        detail: "FASTER HOOKS · 2x FASTER COOLDOWN!",
        durationMs: 2200,
      });
      pvpHooks.pushHookWarsKillFeed?.({ text: "🔥 EVENT: HOOK FRENZY (10s)!", tone: "sd" });
    }
  } else if (act.kind === "hook_clash") {
    recordHookClashStat(s);
    for (const hk of s.hookWarsHooks || []) {
      if (hk.phase === "extend" && !hk.clashed) {
        hk.phase = "retract";
        hk.clashed = true;
      }
    }
    const cx = Number(act.x) || (p.x + opp.x) * 0.5;
    const cy = Number(act.y) || (p.y + opp.y) * 0.5;
    sfx.block?.();
    sfx.hit?.();
    spawnBurst(cx, cy, "#fde047", 18, 1.35);
    spawnRing(cx, cy, 46, "#ffffff", 0.3);
    s.shake = Math.max(s.shake || 0, 8);
    addFloat(cx, cy - 0.5, "HOOK CLASH!", "#fde047");
    pvpHooks.triggerHookWarsCallout?.({
      variant: "oneshot",
      badge: "⚔ PARRY!",
      title: "HOOK CLASH!",
      detail: "BOTH HOOKS DEFLECTED MID-AIR!",
      durationMs: 1350,
    });
  } else if (act.kind === "hook_emote" && act.text) {
    const safeText = String(act.text).slice(0, 32);
    addFloat(opp.x, opp.y - 1.05, safeText, "#38bdf8");
    sfx.pickup?.();
    pvpHooks.pushHookWarsKillFeed?.({ text: `${opp.name || "Rival"}: ${safeText}`, tone: "opp" });
  } else if (act.kind === "hook_hit") {
    if (s.hookWarsBuff === "aegis") {
      s.hookWarsBuff = null;
      s.hookWarsBuffTimer = 0;
      sfx.block?.();
      addFloat(p.x, p.y - 0.6, "AEGIS BLOCKED!", "#4ade80");
      spawnBurst(p.x, p.y, "#4ade80", 16, 1.2);
      broadcastPvpAction({ kind: "hook_blocked" });
      pvpHooks.triggerHookWarsCallout?.({
        variant: "blocked",
        badge: "🛡 AEGIS WARD",
        title: "HOOK BLOCKED!",
        detail: "0 DMG · SHIELD ABSORBED HIT",
        durationMs: 1500,
      });
      return;
    }
    const dmg = Math.max(100, Number(act.dmg) || 500);
    p.hp = Math.max(0, p.hp - dmg);
    p.hurtTimer = 0.25;
    if (act.frost && p.hp > 0) {
      p.frozenTimer = Math.max(p.frozenTimer || 0, 1.4);
      p.chilled = Math.max(p.chilled || 0, 2.4);
    }
    sfx.hookLatch?.();
    if (act.headshot) sfx.hookHeadshot?.();
    const hitLabel = act.frost
      ? `FROST HOOK! -${dmg}`
      : act.headshot
        ? `HEADSHOT HOOK! -${dmg}`
        : `HOOKED! -${dmg}`;
    addFloat(p.x, p.y - 0.5, hitLabel, act.frost ? "#67e8f9" : "#f43f5e");
    spawnBurst(p.x, p.y, act.frost ? "#67e8f9" : "#f43f5e", 16, 1.3);
    s.shake = Math.max(s.shake || 0, act.headshot || dmg >= 1000 ? 13 : 7);
    if (act.headshot || dmg >= 1000) {
      pvpHooks.triggerHookWarsCallout?.({
        variant: "hurt-oneshot",
        badge: "☠ 1-SHOTTED!",
        title: "1-SHOT HOOK! -1000 DMG",
        detail: "RESPAWNING AT BASE...",
        durationMs: 1900,
      });
    } else if (p.hp <= 0) {
      pvpHooks.triggerHookWarsCallout?.({
        variant: "hurt",
        badge: "💀 ELIMINATED",
        title: `HOOKED! -${dmg} DMG`,
        detail: "RESPAWNING AT BASE...",
        durationMs: 1700,
      });
    } else {
      pvpHooks.triggerHookWarsCallout?.({
        variant: act.frost ? "frost" : "hurt",
        badge: act.frost ? "❄ FROZEN!" : "⚠ HOOKED!",
        title: `HIT BY HOOK! -${dmg} DMG`,
        detail: `${Math.ceil(p.hp)} HP LEFT · 1 HIT FROM DEATH!`,
        durationMs: 1500,
      });
    }
    if (p.hp <= 0) {
      const oppSlot = s.pvpMySlot === 0 ? 1 : 0;
      const mySpawn = s.level.pvpSpawns[s.pvpMySlot];
      p.x = mySpawn.x + 0.5;
      p.y = mySpawn.y + 0.5;
      p.hp = 1000;
      p.iFrames = 1.6;
      s.hookWarsHooks = (s.hookWarsHooks || []).filter((hk) => hk.owner !== "local");
      s.hookWarsInFlight = false;
      s.hookWarsCd = 0;
      hookTouchAim.active = false;
      hookTouchAim.x = 0;
      hookTouchAim.y = 0;
      addFloat(p.x, p.y - 0.5, "RESPAWNED!", "#38bdf8");
      s.hookWarsScore[oppSlot] = (s.hookWarsScore[oppSlot] || 0) + 1;
      s.hookWarsStreak = 0;
      s.hookWarsOppStreak = (s.hookWarsOppStreak || 0) + 1;
      const isFb = !s.hookWarsFirstBlood;
      s.hookWarsFirstBlood = true;
      const oppName = opp.name || "Rival";
      const myName = p.name || "You";
      pvpHooks.pushHookWarsKillFeed?.({
        text: `${isFb ? "FIRST BLOOD · " : ""}${oppName} hooked ${myName}${act.headshot ? " (1-SHOT)" : ""}`,
        tone: "opp",
      });
      broadcastPvpAction({ kind: "hook_clear" });
      broadcastPvpAction({ kind: "hook_score", scores: [...s.hookWarsScore] });
      checkHookWarsWinCondition();
    }
  } else if (act.kind === "hook_blocked") {
    sfx.block?.();
    pvpHooks.triggerHookWarsCallout?.({
      variant: "blocked",
      badge: "🛡 BLOCKED!",
      title: "AEGIS WARD BLOCKED!",
      detail: "0 DMG · ENEMY SHIELD BROKEN",
      durationMs: 1600,
    });
  } else if (act.kind === "hook_sudden_death") {
    if (!s.hookWarsSuddenDeath) {
      s.hookWarsSuddenDeath = true;
      s.pvpRoundTimer = 0;
      s.pvpTimeoutSent = false;
      sfx.nova?.();
      pvpHooks.triggerHookWarsCallout?.({
        variant: "oneshot",
        badge: "⚡ OVERTIME!",
        title: "SUDDEN DEATH!",
        detail: "ALL HOOKS 1-SHOT · NEXT KILL WINS!",
        durationMs: 2600,
      });
      pvpHooks.pushHookWarsKillFeed?.({ text: "⚡ SUDDEN DEATH — NEXT KILL WINS!", tone: "sd" });
    }
  } else if (act.kind === "hook_clear") {
    s.hookWarsHooks = (s.hookWarsHooks || []).filter((hk) => hk.owner !== "opp");
  } else if (act.kind === "hook_score" && Array.isArray(act.scores)) {
    const mySlot = s.pvpMySlot || 0;
    const prevMy = s.hookWarsScore?.[mySlot] || 0;
    s.hookWarsScore = [...act.scores];
    if ((s.hookWarsScore[mySlot] || 0) > prevMy) {
      s.hookWarsOppStreak = 0;
      s.hookWarsFirstBlood = true;
    }
    checkHookWarsWinCondition();
  }
}

function finishHookWarsByScore(winSlot, customEyebrow = null) {
  const s = runtime.state;
  if (!s?.isHookWars || s.pvpRoundEnded || s.pvpMatchOverShown) return;
  s.pvpRoundEnded = true;
  s.pvpMatchOverShown = true;
  s.runEnded = true;
  if (!s.isHookWarsBot && pvpNet.connected) {
    pvpNet.send({ type: "hook_match_over", winnerSlot: winSlot, scores: [...s.hookWarsScore] });
  }
  const won = winSlot === s.pvpMySlot;
  const mySc = s.hookWarsScore[s.pvpMySlot] || 0;
  const oppSc = s.hookWarsScore[s.pvpMySlot === 0 ? 1 : 0] || 0;
  const hwHighlights = recordHookWarsCareerMatch(s, { isWin: won, isDraw: false, myScore: mySc, oppScore: oppSc });
  showPvpMatchOverlay({
    isWin: won,
    eyebrow: customEyebrow || (s.hookWarsSuddenDeath ? "HOOK WARS · SUDDEN DEATH" : `HOOK WARS · FIRST TO ${s.hookWarsGoalKills || 5}`),
    title: won ? "HOOK MASTER VICTORY!" : "HOOKED TO DEFEAT!",
    summary: `Final Hook Score: ${mySc} - ${oppSc}`,
    statsHtml: buildHookWarsStatsHtml(s, mySc, oppSc, hwHighlights),
    isBotMatch: Boolean(s.isHookWarsBot),
  });
}

function checkHookWarsWinCondition() {
  const s = runtime.state;
  if (!s?.isHookWars || s.pvpRoundEnded || s.pvpMatchOverShown) return false;
  const sc0 = s.hookWarsScore?.[0] || 0;
  const sc1 = s.hookWarsScore?.[1] || 0;
  if (s.hookWarsSuddenDeath && sc0 !== sc1) {
    finishHookWarsByScore(sc0 > sc1 ? 0 : 1, "HOOK WARS · SUDDEN DEATH");
    return true;
  }
  const goal = s.hookWarsGoalKills || 0;
  if (goal > 0 && (sc0 >= goal || sc1 >= goal)) {
    finishHookWarsByScore(sc0 >= goal ? 0 : 1, `HOOK WARS · FIRST TO ${goal}`);
    return true;
  }
  return false;
}

function buildHookWarsStatsHtml(s, mySc, oppSc, highlights = null) {
  const st = s.hookWarsStats || {};
  const thrown = Math.max(0, Math.round(st.thrown || 0));
  const landed = Math.max(0, Math.round(st.landed || 0));
  const accPct = thrown > 0 ? Math.min(100, Math.round((landed / thrown) * 100)) : 0;
  const longest = Number(st.longestDist || 0).toFixed(1);
  const bestStreak = Math.max(0, Math.round(st.bestStreak || 0));
  const clashes = Math.max(0, Math.round(st.clashes || 0));
  const runes = Math.max(0, Math.round(st.runesSnatched || 0));
  const c = highlights?.career;
  return `
    <div class="stat-pill"><span>SCORE</span><strong>${mySc} - ${oppSc}</strong></div>
    <div class="stat-pill"><span>ACCURACY</span><strong>${accPct}% (${landed}/${thrown})</strong></div>
    <div class="stat-pill${highlights?.newLongestHook ? " is-record" : ""}"><span>LONGEST HOOK</span><strong>${longest}m${highlights?.newLongestHook ? ' <em class="hw-rec-tag">NEW BEST</em>' : ""}</strong></div>
    <div class="stat-pill${highlights?.newBestKillStreak ? " is-record" : ""}"><span>BEST STREAK</span><strong>${bestStreak}x${highlights?.newBestKillStreak ? ' <em class="hw-rec-tag">NEW BEST</em>' : ""}</strong></div>
    <div class="stat-pill"><span>HOOK CLASHES</span><strong>${clashes}</strong></div>
    <div class="stat-pill"><span>RUNES SNATCHED</span><strong>${runes}</strong></div>
    ${c ? `<div class="stat-pill${highlights?.newBestWinStreak ? " is-record" : ""}"><span>WIN STREAK</span><strong>${c.curWinStreak}W · BEST ${c.bestWinStreak}W${highlights?.newBestWinStreak ? ' <em class="hw-rec-tag">NEW BEST</em>' : ""}</strong></div>` : ""}
    <div class="stat-pill"><span>ARENA</span><strong>${s.level?.pvpMap?.name || "Hook Wars"}</strong></div>
    ${s.isHookWarsBot ? `<div class="stat-pill"><span>AI DIFFICULTY</span><strong>${(s.pvpBotDifficulty || "hard").toUpperCase()}</strong></div>` : ""}
  `;
}

export function finishHookWarsByTime() {
  const s = runtime.state;
  if (!s?.isHookWars || s.pvpRoundEnded || s.pvpMatchOverShown) return;
  if ((s.hookWarsGoalKills || 0) > 0) return;
  const sc0 = s.hookWarsScore?.[0] || 0;
  const sc1 = s.hookWarsScore?.[1] || 0;
  if (sc0 === sc1 && !s.hookWarsSuddenDeath) {
    s.hookWarsSuddenDeath = true;
    s.pvpRoundTimer = 0;
    s.pvpTimeoutSent = false;
    sfx.nova?.();
    pvpHooks.triggerHookWarsCallout?.({
      variant: "oneshot",
      badge: "⚡ OVERTIME!",
      title: "SUDDEN DEATH!",
      detail: "ALL HOOKS 1-SHOT · NEXT KILL WINS!",
      durationMs: 2600,
    });
    pvpHooks.pushHookWarsKillFeed?.({ text: "⚡ SUDDEN DEATH — NEXT KILL WINS!", tone: "sd" });
    if (!s.isHookWarsBot && pvpNet.connected && s.pvpMySlot === 0) {
      broadcastPvpAction({ kind: "hook_sudden_death" });
    }
    return;
  }
  const isDraw = sc0 === sc1;
  const winSlot = isDraw ? -1 : sc0 > sc1 ? 0 : 1;
  s.pvpRoundEnded = true;
  s.pvpMatchOverShown = true;
  s.runEnded = true;
  if (!s.isHookWarsBot && pvpNet.connected && s.pvpMySlot === 0) {
    pvpNet.send({ type: "hook_match_over", winnerSlot: winSlot, scores: [...s.hookWarsScore] });
  }
  const won = winSlot === s.pvpMySlot;
  const mySc = s.hookWarsScore[s.pvpMySlot] || 0;
  const oppSc = s.hookWarsScore[s.pvpMySlot === 0 ? 1 : 0] || 0;
  const hwHighlights = recordHookWarsCareerMatch(s, { isWin: won, isDraw, myScore: mySc, oppScore: oppSc });
  showPvpMatchOverlay({
    isWin: won,
    eyebrow: "HOOK WARS · TIME EXPIRED",
    title: isDraw ? "DRAW — TIED HOOKS!" : won ? "HOOK MASTER VICTORY!" : "HOOKED TO DEFEAT!",
    summary: `Final Hook Score: ${mySc} - ${oppSc}`,
    statsHtml: buildHookWarsStatsHtml(s, mySc, oppSc, hwHighlights),
    isBotMatch: Boolean(s.isHookWarsBot),
  });
}

function updateHookWarsFrame(dt) {
  const s = runtime.state;
  const p = s?.player;
  const opp = s?.pvpOpponent;
  const lvl = s?.level;
  if (!s?.isHookWars || !p || !opp || !lvl || s.pvpRoundEnded || s.runEnded) return;

  s.hookWarsCd = Math.max(0, (s.hookWarsCd || 0) - dt);
  if (s.hookWarsBuffTimer > 0) {
    s.hookWarsBuffTimer = Math.max(0, s.hookWarsBuffTimer - dt);
    if (s.hookWarsBuffTimer <= 0) s.hookWarsBuff = null;
  }
  s.hookWarsGoldTimer = (s.hookWarsGoldTimer ?? 5.0) - dt;
  if (s.hookWarsGoldTimer <= 0) {
    s.hookWarsGoldTimer += 5.0;
    s.hookWarsGold = (s.hookWarsGold || 0) + 10;
    if (s.isHookWarsBot && (s.pvpBotDifficulty === "hard" || s.pvpBotDifficulty === "nightmare")) {
      s.hookWarsBotGold = (s.hookWarsBotGold || 0) + (s.pvpBotDifficulty === "nightmare" ? 15 : 10);
      tryBuyBotHookUpgrade(s, opp);
    }
  }

  // Respawn destructible Hook Wars crates
  if (Array.isArray(lvl.hookCrates)) {
    for (const c of lvl.hookCrates) {
      if (c.broken) {
        c.respawnTimer = Math.max(0, (c.respawnTimer || 0) - dt);
        if (c.respawnTimer <= 0) c.broken = false;
      }
    }
  }

  // Mid-Match Arena Events (Double Rune Surge / Hook Frenzy every ~40s)
  const rmArena = lvl.rooms?.[0] || { x: 6, y: 4, w: 24, h: 16, cx: Math.floor(MAP_W / 2), cy: Math.floor(MAP_H / 2) };
  if (s.hookWarsEvent) {
    s.hookWarsEvent.timer = Math.max(0, (s.hookWarsEvent.timer || 0) - dt);
    if (s.hookWarsEvent.timer <= 0) s.hookWarsEvent = null;
  } else if (s.isHookWarsBot || s.pvpMySlot === 0) {
    s.hookWarsEventTimer = Math.max(0, (s.hookWarsEventTimer ?? 36.0) - dt);
    if (s.hookWarsEventTimer <= 0) {
      s.hookWarsEventTimer = 40.0;
      const evKind = Math.random() < 0.5 ? "double_rune" : "frenzy";
      if (evKind === "double_rune") {
        s.hookWarsEvent = { kind: "double_rune", name: "DOUBLE RUNE", timer: 10.0 };
        const riverLeftEv = Array.isArray(lvl.hookRiverX) ? lvl.hookRiverX[0] : rmArena.cx;
        const baseXEv = riverLeftEv + 1.0;
        const p1 = HOOK_WARS_RUNES[Math.floor(Math.random() * HOOK_WARS_RUNES.length)];
        const pool2 = HOOK_WARS_RUNES.filter((r) => r.kind !== p1.kind);
        const p2 = pool2[Math.floor(Math.random() * pool2.length)] || p1;
        const spawned = [
          { ...p1, id: `r_${Date.now()}_1`, baseX: baseXEv, x: baseXEv, y: rmArena.y + 1.1, flowVy: 1.35, swayPhase: 0 },
          { ...p2, id: `r_${Date.now()}_2`, baseX: baseXEv, x: baseXEv, y: rmArena.y + 3.4, flowVy: 1.35, swayPhase: Math.PI },
        ];
        if (!Array.isArray(s.hookWarsRunes)) s.hookWarsRunes = [];
        s.hookWarsRunes.push(...spawned);
        syncPrimaryHookRune(s);
        sfx.nova?.();
        pvpHooks.triggerHookWarsCallout?.({
          variant: "frost",
          badge: "✨ ARENA EVENT!",
          title: "DOUBLE RUNE SURGE!",
          detail: "2 POWERUP RUNES DRIFTING IN THE RIVER!",
          durationMs: 2200,
        });
        pvpHooks.pushHookWarsKillFeed?.({ text: "✨ EVENT: DOUBLE RUNE SURGE!", tone: "sd" });
        if (!s.isHookWarsBot && pvpNet.connected) {
          broadcastPvpAction({ kind: "hook_event", eventKind: "double_rune", runes: spawned });
        }
      } else {
        s.hookWarsEvent = { kind: "frenzy", name: "FRENZY", timer: 10.0 };
        sfx.nova?.();
        pvpHooks.triggerHookWarsCallout?.({
          variant: "kill",
          badge: "🔥 ARENA EVENT!",
          title: "HOOK FRENZY (10s)!",
          detail: "FASTER HOOKS · 2x FASTER COOLDOWN!",
          durationMs: 2200,
        });
        pvpHooks.pushHookWarsKillFeed?.({ text: "🔥 EVENT: HOOK FRENZY (10s)!", tone: "sd" });
        if (!s.isHookWarsBot && pvpNet.connected) {
          broadcastPvpAction({ kind: "hook_event", eventKind: "frenzy" });
        }
      }
    }
  }

  // Center River Rune spawner & current flow (host or solo bot spawns; all clients flow)
  if (!Array.isArray(s.hookWarsRunes)) s.hookWarsRunes = s.hookWarsRune ? [s.hookWarsRune] : [];
  if (s.hookWarsRunes.length === 0 && (s.isHookWarsBot || s.pvpMySlot === 0)) {
    s.hookWarsRuneTimer = Math.max(0, (s.hookWarsRuneTimer ?? 8.0) - dt);
    if (s.hookWarsRuneTimer <= 0) {
      s.hookWarsRuneTimer = 14.0;
      const pick = HOOK_WARS_RUNES[Math.floor(Math.random() * HOOK_WARS_RUNES.length)];
      const riverLeft = Array.isArray(lvl.hookRiverX) ? lvl.hookRiverX[0] : rmArena.cx;
      const baseX = riverLeft + 1.0;
      const rune = {
        ...pick,
        id: `r_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
        baseX,
        x: baseX,
        y: rmArena.y + 1.15,
        flowVy: 1.35,
        swayPhase: Math.random() * Math.PI * 2,
      };
      s.hookWarsRunes.push(rune);
      syncPrimaryHookRune(s);
      addFloat(rune.x, rune.y - 0.4, `${pick.name} SPAWNED!`, pick.color);
      if (!s.isHookWarsBot && pvpNet.connected) {
        broadcastPvpAction({ kind: "hook_rune_spawn", rune });
      }
    }
  }
  for (let ri = s.hookWarsRunes.length - 1; ri >= 0; ri--) {
    const r = s.hookWarsRunes[ri];
    r.y += (r.flowVy || 1.35) * dt;
    r.swayPhase = (r.swayPhase || 0) + dt * 2.8;
    const rxBase = Number.isFinite(r.baseX)
      ? r.baseX
      : (Array.isArray(lvl.hookRiverX) ? lvl.hookRiverX[0] + 1.0 : rmArena.cx + 1.0);
    r.x = rxBase + Math.sin(r.swayPhase) * 0.24;
    if (r.y > rmArena.y + rmArena.h - 0.85) {
      s.hookWarsRunes.splice(ri, 1);
      if (s.hookWarsRunes.length === 0) s.hookWarsRuneTimer = 8.0;
    }
  }
  syncPrimaryHookRune(s);

  // Bot Hook AI
  if (s.isHookWarsBot && opp.hp > 0) {
    const hwDiff = s.pvpBotDifficulty || "hard";
    const hwCfg = hwDiff === "nightmare"
      ? { moveSpd: 4.1, dodgeSpd: 5.2, dodgeChance: 1.0, dashCd: 1.75, cdMin: 0.85, cdRand: 0.45, leadMult: 0.95, jitter: 0.0, hookSpd: 16.4 }
      : hwDiff === "easy"
        ? { moveSpd: 2.65, dodgeSpd: 3.4, dodgeChance: 0.35, dashCd: 4.5, cdMin: 2.1, cdRand: 0.9, leadMult: 0.25, jitter: 0.26, hookSpd: 13.0 }
        : hwDiff === "normal"
          ? { moveSpd: 3.15, dodgeSpd: 4.1, dodgeChance: 0.65, dashCd: 3.2, cdMin: 1.55, cdRand: 0.7, leadMult: 0.5, jitter: 0.14, hookSpd: 14.2 }
          : { moveSpd: 3.55, dodgeSpd: 4.6, dodgeChance: 0.9, dashCd: 2.5, cdMin: 1.2, cdRand: 0.6, leadMult: 0.72, jitter: 0.05, hookSpd: 15.0 };

    opp.hurtTimer = Math.max(0, (opp.hurtTimer || 0) - dt);
    opp.animTimer = Math.max(0, (opp.animTimer || 0) - dt);
    opp.frozenTimer = Math.max(0, (opp.frozenTimer || 0) - dt);
    opp.chilled = Math.max(0, (opp.chilled || 0) - dt);
    s.hookWarsBotDashCd = Math.max(0, (s.hookWarsBotDashCd || 0) - dt);
    s.hookWarsBotMoveTimer = (s.hookWarsBotMoveTimer || 0) - dt;
    const botFrozen = (opp.frozenTimer || 0) > 0;
    const botHookActive = (s.hookWarsHooks || []).some((hk) => hk.owner === "opp");
    const rm = lvl.rooms?.[0] || { x: 0, y: 0, w: MAP_W, h: MAP_H, cx: Math.floor(MAP_W / 2), cy: Math.floor(MAP_H / 2) };
    const riverRight = Array.isArray(lvl.hookRiverX) ? lvl.hookRiverX[1] : rm.cx + 1;
    const minBotX = riverRight + 1.5;
    const maxBotX = Math.max(minBotX + 1.5, rm.x + rm.w - 1.5);
    const minBotY = rm.y + 1.5;
    const maxBotY = Math.max(minBotY + 1.5, rm.y + rm.h - 1.5);

    const botUpg = s.hookWarsBotUpgrades || {};
    const botHookSpd = hwCfg.hookSpd + (botUpg.spd || 0) * 1.1 + (s.hookWarsEvent?.kind === "frenzy" ? 2.0 : 0);
    const botMaxDist = 16.5 + (botUpg.rng || 0) * 1.2;
    const botDashCd = Math.max(1.1, hwCfg.dashCd - (botUpg.dash || 0) * 0.2);

    if (botFrozen) {
      opp.anim = "idle";
    } else if (botHookActive) {
      opp.anim = "cast";
    } else {
      let dodgeX = 0;
      let dodgeY = 0;
      let underThreat = false;
      for (const hk of s.hookWarsHooks || []) {
        if (hk.owner !== "local" || hk.phase !== "extend") continue;
        const rx = Math.cos(hk.angle);
        const ry = Math.sin(hk.angle);
        const toBotX = opp.x - hk.x;
        const toBotY = opp.y - hk.y;
        const proj = toBotX * rx + toBotY * ry;
        if (proj > -0.4 && proj < 11.5) {
          const perp = toBotX * -ry + toBotY * rx;
          if (Math.abs(perp) < 1.55) {
            underThreat = true;
            const side = perp >= 0 ? 1 : -1;
            dodgeX = -ry * side;
            dodgeY = rx * side;
            if (proj < 4.5 && s.hookWarsBotDashCd <= 0 && Math.random() < hwCfg.dodgeChance) {
              s.hookWarsBotDashCd = botDashCd;
              tryMovePvpBot(opp, lvl, dodgeX * 1.45, dodgeY * 1.45);
              spawnBurst(opp.x, opp.y, "#38bdf8", 8, 0.8);
            }
            break;
          }
        }
      }

      if (underThreat && hwCfg.dodgeChance >= 0.5) {
        tryMovePvpBot(opp, lvl, dodgeX * hwCfg.dodgeSpd * dt, dodgeY * hwCfg.dodgeSpd * dt);
        opp.anim = "walk";
      } else {
        if (
          s.hookWarsBotMoveTimer <= 0 ||
          !Number.isFinite(s.hookWarsBotGoalX) ||
          !Number.isFinite(s.hookWarsBotGoalY) ||
          Math.hypot(s.hookWarsBotGoalX - opp.x, s.hookWarsBotGoalY - opp.y) < 0.45
        ) {
          s.hookWarsBotMoveTimer = 1.0 + Math.random() * 0.7;
          const depthBias = Math.random() < 0.45 ? 0.25 : 0.75;
          let gxPick = minBotX + (maxBotX - minBotX) * Math.min(1, Math.max(0, depthBias + (Math.random() - 0.5) * 0.35));
          let gyPick = Math.max(minBotY, Math.min(maxBotY, p.y + (Math.random() - 0.5) * 5.2));
          if (!isPvpBotTileWalkable(lvl, Math.floor(gxPick), Math.floor(gyPick))) {
            gxPick = minBotX + (maxBotX - minBotX) * 0.5;
            gyPick = rm.cy + 0.5;
          }
          s.hookWarsBotGoalX = gxPick;
          s.hookWarsBotGoalY = gyPick;
        }
        const gx = s.hookWarsBotGoalX - opp.x;
        const gy = s.hookWarsBotGoalY - opp.y;
        const gDist = Math.hypot(gx, gy);
        if (gDist > 0.25) {
          tryMovePvpBot(opp, lvl, (gx / gDist) * hwCfg.moveSpd * dt, (gy / gDist) * hwCfg.moveSpd * dt);
          opp.anim = "walk";
        } else if (opp.animTimer <= 0) {
          opp.anim = "idle";
        }
      }
      // Keep bot strictly on its right side of the river
      if (opp.x < minBotX) opp.x = minBotX;
    }
    opp.targetX = opp.x;
    opp.targetY = opp.y;
    const rawDist = Math.hypot(p.x - opp.x, p.y - opp.y);
    const leadT = Math.min(0.45, rawDist / botHookSpd) * hwCfg.leadMult;
    const aimX = p.x + (p.vx || 0) * leadT;
    const aimY = p.y + (p.vy || 0) * leadT;
    const aimAng = Math.atan2(aimY - opp.y, aimX - opp.x);
    if (!botHookActive) {
      opp.facingLeft = Math.cos(aimAng) < 0;
      opp.aimAngle = aimAng;
    }
    s.hookWarsBotCd = Math.max(0, (s.hookWarsBotCd || 0) - dt);
    if (!botFrozen && !botHookActive && s.hookWarsBotCd <= 0) {
      const frenzyMult = s.hookWarsEvent?.kind === "frenzy" ? 0.65 : 1.0;
      s.hookWarsBotCd = (hwCfg.cdMin + Math.random() * hwCfg.cdRand) * frenzyMult;
      const castAng = aimAng + (hwCfg.jitter > 0 ? (Math.random() - 0.5) * 2 * hwCfg.jitter : 0);
      opp.facingLeft = Math.cos(castAng) < 0;
      opp.aimAngle = castAng;
      opp.anim = "cast";
      opp.animTimer = 0.35;
      sfx.hookThrow?.();
      s.hookWarsHooks.push({
        owner: "opp",
        slot: 1,
        originX: opp.x,
        originY: opp.y,
        startX: opp.x,
        startY: opp.y,
        x: opp.x,
        y: opp.y,
        angle: castAng,
        speed: botHookSpd,
        maxDist: botMaxDist,
        dist: 0,
        phase: "extend",
        latched: false,
        bounced: false,
        bouncePoint: null,
      });
    }
  }

  // Update flying/retracting hooks
  const riverLeft = Array.isArray(lvl.hookRiverX) ? lvl.hookRiverX[0] : rmArena.cx;
  const riverRight = Array.isArray(lvl.hookRiverX) ? lvl.hookRiverX[1] : rmArena.cx + 1;
  let clearLocalHooks = false;
  let clearOppHooks = false;
  for (let i = (s.hookWarsHooks || []).length - 1; i >= 0; i--) {
    const hk = s.hookWarsHooks[i];
    if (hk.phase === "extend") {
      const step = hk.speed * dt;
      hk.dist += step;
      hk.x = hk.startX + Math.cos(hk.angle) * hk.dist;
      hk.y = hk.startY + Math.sin(hk.angle) * hk.dist;

      // 0) Mid-Air Hook Clash (Parry)
      if (hk.owner === "local" && !hk.clashed) {
        const clashOther = (s.hookWarsHooks || []).find(
          (other) => other.owner === "opp" && other.phase === "extend" && !other.clashed && Math.hypot(hk.x - other.x, hk.y - other.y) <= 0.72
        );
        if (clashOther) {
          recordHookClashStat(s);
          hk.phase = "retract";
          clashOther.phase = "retract";
          hk.clashed = true;
          clashOther.clashed = true;
          const mx = (hk.x + clashOther.x) * 0.5;
          const my = (hk.y + clashOther.y) * 0.5;
          sfx.block?.();
          sfx.hit?.();
          spawnBurst(mx, my, "#fde047", 18, 1.35);
          spawnRing(mx, my, 46, "#ffffff", 0.3);
          s.shake = Math.max(s.shake || 0, 8);
          addFloat(mx, my - 0.5, "HOOK CLASH!", "#fde047");
          pvpHooks.triggerHookWarsCallout?.({
            variant: "oneshot",
            badge: "⚔ PARRY!",
            title: "HOOK CLASH!",
            detail: "BOTH HOOKS DEFLECTED MID-AIR!",
            durationMs: 1350,
          });
          if (!s.isHookWarsBot && pvpNet.connected) {
            broadcastPvpAction({ kind: "hook_clash", x: mx, y: my });
          }
          continue;
        }
      }

      // 1) Center River Rune grab (multi-rune support)
      let grabbedRuneIdx = -1;
      for (let ri = 0; ri < s.hookWarsRunes.length; ri++) {
        const r = s.hookWarsRunes[ri];
        if (Math.hypot(hk.x - r.x, hk.y - r.y) <= 0.85) {
          grabbedRuneIdx = ri;
          break;
        }
      }
      if (grabbedRuneIdx >= 0) {
        const grabbedRune = s.hookWarsRunes.splice(grabbedRuneIdx, 1)[0];
        syncPrimaryHookRune(s);
        hk.phase = "retract";
        hk.latchedRune = grabbedRune;
        if (s.hookWarsRunes.length === 0) s.hookWarsRuneTimer = 16.0;
        sfx.pickup?.();
        spawnBurst(hk.x, hk.y, grabbedRune.color || "#38bdf8", 14, 1.15);
        addFloat(hk.x, hk.y - 0.5, "RUNE SNATCHED!", grabbedRune.color || "#38bdf8");
        if (!s.isHookWarsBot && pvpNet.connected && hk.owner === "local") {
          broadcastPvpAction({ kind: "hook_rune_grab", runeId: grabbedRune.id });
        }
        if (hk.owner === "local") {
          if (!s.hookWarsStats) s.hookWarsStats = { thrown: 0, landed: 0, longestDist: 0, bestStreak: 0, runesSnatched: 0 };
          s.hookWarsStats.runesSnatched += 1;
          s.hookWarsGold = (s.hookWarsGold || 0) + 40;
          addFloat(p.x, p.y - 0.75, "+40g", "#facc15");
        }
        continue;
      }

      // 2) Destructible Crate block
      let hitCrate = false;
      if (Array.isArray(lvl.hookCrates) && hk.dist > 1.1) {
        for (const c of lvl.hookCrates) {
          if (!c.broken && Math.hypot(hk.x - (c.x + 0.5), hk.y - (c.y + 0.5)) <= 0.72) {
            c.broken = true;
            c.respawnTimer = 14.0;
            hk.phase = "retract";
            if (hk.owner === "local") s.hookWarsStreak = 0;
            sfx.hit?.();
            spawnBurst(c.x + 0.5, c.y + 0.5, "#d97706", 12, 1.0);
            addFloat(c.x + 0.5, c.y, "CRATE BLOCKED!", "#fbbf24");
            hitCrate = true;
            break;
          }
        }
      }
      if (hitCrate) continue;

      // 2.5) Crystal Ricochet Bumpers (Abyssal Void Rift)
      let bouncedNow = false;
      if (!hk.bounced && hk.dist > 1.0 && Array.isArray(lvl.hookBumpers)) {
        for (const bmp of lvl.hookBumpers) {
          const bx = bmp.x + 0.5;
          const by = bmp.y + 0.5;
          if (Math.hypot(hk.x - bx, hk.y - by) <= (bmp.r || 0.72)) {
            const nx = hk.x - bx;
            const ny = hk.y - by;
            const nLen = Math.hypot(nx, ny) || 1;
            const ux = nx / nLen;
            const uy = ny / nLen;
            const vx = Math.cos(hk.angle);
            const vy = Math.sin(hk.angle);
            const dot = vx * ux + vy * uy;
            hk.angle = Math.atan2(vy - 2 * dot * uy, vx - 2 * dot * ux);
            hk.bounced = true;
            hk.bouncePoint = { x: hk.x, y: hk.y };
            hk.startX = hk.x;
            hk.startY = hk.y;
            hk.dist = 0;
            hk.maxDist = Math.max(6, hk.maxDist * 0.65);
            sfx.hit?.();
            spawnBurst(bx, by, "#a855f7", 12, 1.1);
            addFloat(bx, by - 0.5, "RICOCHET!", "#d8b4fe");
            bouncedNow = true;
            break;
          }
        }
      }
      if (bouncedNow) continue;

      const target = hk.owner === "local" ? opp : p;
      if (target && target.hp > 0 && Math.hypot(hk.x - target.x, hk.y - target.y) <= 0.85) {
        if (hk.owner === "opp" && s.isHookWarsBot && s.hookWarsBuff === "aegis") {
          s.hookWarsBuff = null;
          s.hookWarsBuffTimer = 0;
          hk.phase = "retract";
          sfx.block?.();
          addFloat(p.x, p.y - 0.6, "AEGIS BLOCKED!", "#4ade80");
          spawnBurst(p.x, p.y, "#4ade80", 16, 1.2);
          pvpHooks.triggerHookWarsCallout?.({
            variant: "blocked",
            badge: "🛡 AEGIS WARD",
            title: "HOOK BLOCKED!",
            detail: "0 DMG · SHIELD ABSORBED HIT",
            durationMs: 1500,
          });
          continue;
        }
        hk.phase = "retract";
        hk.latched = true;
        const isHeadshot = hk.dist >= 9.5;
        const isGodlikeSnipe = hk.dist >= 12.0;
        const isCrimson = Boolean(hk.crimson);
        const dmgUpgrade = hk.owner === "local"
          ? (s.hookWarsUpgrades?.dmg || 0) * 100
          : (s.isHookWarsBot ? (s.hookWarsBotUpgrades?.dmg || 0) * 85 : 0);
        const dmg = s.hookWarsSuddenDeath || isHeadshot || isCrimson
          ? 1000
          : hk.frost
            ? Math.min(1000, 650 + dmgUpgrade)
            : Math.min(1000, 500 + dmgUpgrade);
        const isOneShot = s.hookWarsSuddenDeath || isHeadshot || isCrimson || dmg >= 1000;
        sfx.hookLatch?.();
        if (isHeadshot) sfx.hookHeadshot?.();
        spawnBurst(target.x, target.y, hk.frost ? "#67e8f9" : isCrimson ? "#fb7185" : "#f43f5e", 16, 1.3);
        if (hk.owner === "local") {
          s.hookWarsStreak = (s.hookWarsStreak || 0) + 1;
          if (!s.hookWarsStats) s.hookWarsStats = { thrown: 0, landed: 0, longestDist: 0, bestStreak: 0, runesSnatched: 0 };
          s.hookWarsStats.landed += 1;
          s.hookWarsStats.longestDist = Math.max(s.hookWarsStats.longestDist || 0, hk.dist || 0);
          s.hookWarsStats.bestStreak = Math.max(s.hookWarsStats.bestStreak || 0, s.hookWarsStreak);
          const distStr = `${hk.dist.toFixed(1)}m`;
          const streakStr =
            s.hookWarsStreak >= 4
              ? ` · ${s.hookWarsStreak}x GODLIKE!`
              : s.hookWarsStreak >= 2
                ? ` · ${s.hookWarsStreak}x STREAK!`
                : "";
          const prevOppHp = opp.hp || 1000;
          const remOppHp = Math.max(0, prevOppHp - dmg);
          const isKill = isOneShot || remOppHp <= 0;
          const isFirstBlood = isKill && !s.hookWarsFirstBlood;
          const isShutdown = isKill && (s.hookWarsOppStreak || 0) >= 2;
          if (isKill) {
            s.hookWarsFirstBlood = true;
            s.hookWarsOppStreak = 0;
          }
          const goldGain = isKill ? (isOneShot ? 150 : 100) : hk.frost ? 45 : 35;
          s.hookWarsGold = (s.hookWarsGold || 0) + goldGain;
          addFloat(p.x, p.y - 0.78, `+${goldGain}g`, "#facc15");
          s.shake = Math.max(s.shake || 0, isOneShot ? 13 : isKill ? 10 : 6);
          const label = isHeadshot
            ? `HEADSHOT ${distStr}! -${dmg}${streakStr}`
            : isCrimson
              ? `CRIMSON HOOK ${distStr}! -${dmg}${streakStr}`
              : hk.frost
                ? `FROST HOOK ${distStr}! -${dmg}${streakStr}`
                : `HOOKED ${distStr}! -${dmg}${streakStr}`;
          addFloat(
            target.x,
            target.y - 0.5,
            label,
            hk.frost ? "#67e8f9" : isHeadshot || isCrimson ? "#fde047" : "#fb923c"
          );
          if (isGodlikeSnipe && isKill) {
            pvpHooks.triggerHookWarsCallout?.({
              variant: "oneshot",
              badge: isFirstBlood ? "🎯 GODLIKE FIRST BLOOD!" : "🎯 GODLIKE SNIPE!",
              title: `SNIPED! ${distStr} · -${dmg} DMG`,
              detail: `${isShutdown ? "SHUTDOWN! · " : ""}LONG-RANGE 1-SHOT KILL${streakStr}`,
              durationMs: 2250,
            });
          } else if (isHeadshot) {
            pvpHooks.triggerHookWarsCallout?.({
              variant: "oneshot",
              badge: isFirstBlood ? "🩸 FIRST BLOOD 1-SHOT!" : isShutdown ? "💥 SHUTDOWN 1-SHOT!" : "☠ 1-SHOT HEADSHOT!",
              title: "HEADSHOT! -1000 DMG",
              detail: `${distStr} LONG-RANGE KILL${streakStr}`,
              durationMs: 2100,
            });
          } else if (isCrimson) {
            pvpHooks.triggerHookWarsCallout?.({
              variant: "crimson",
              badge: isFirstBlood ? "🩸 FIRST BLOOD!" : isShutdown ? "💥 SHUTDOWN!" : "🩸 CRIMSON 1-SHOT!",
              title: "1-SHOT KILL! -1000 DMG",
              detail: `${distStr} CRIMSON RUNE KILL${streakStr}`,
              durationMs: 2100,
            });
          } else if (isKill) {
            pvpHooks.triggerHookWarsCallout?.({
              variant: "kill",
              badge: isFirstBlood ? "🩸 FIRST BLOOD!" : isShutdown ? "💥 SHUTDOWN!" : "☠ HOOK KILL!",
              title: `ELIMINATED! -${dmg} DMG`,
              detail: `${distStr} FINISHING HOOK${streakStr}`,
              durationMs: 1900,
            });
          } else if (hk.frost) {
            pvpHooks.triggerHookWarsCallout?.({
              variant: "frost",
              badge: "❄ FROST HOOK HIT!",
              title: `FROZEN! -${dmg} DMG`,
              detail: `${distStr} · ${Math.ceil(remOppHp)} HP LEFT (1 MORE HIT!)${streakStr}`,
              durationMs: 1700,
            });
          } else {
            pvpHooks.triggerHookWarsCallout?.({
              variant: "hit",
              badge: "🎯 HOOK HIT!",
              title: `HOOK HIT! -${dmg} DMG`,
              detail: `${distStr} · ${Math.ceil(remOppHp)} HP LEFT (1 MORE HIT!)${streakStr}`,
              durationMs: 1650,
            });
          }
          if (isKill) {
            const myName = p.name || "You";
            const oppName = opp.name || "Rival";
            const tag = isGodlikeSnipe
              ? ` (${distStr} SNIPE)`
              : isHeadshot
                ? ` (${distStr} HEADSHOT)`
                : isCrimson
                  ? " (CRIMSON)"
                  : "";
            const prefix = isFirstBlood ? "FIRST BLOOD · " : isShutdown ? "SHUTDOWN · " : "";
            pvpHooks.pushHookWarsKillFeed?.({
              text: `${prefix}${myName} hooked ${oppName}${tag}`,
              tone: "you",
            });
          }
          if (s.isHookWarsBot) {
            opp.hp = remOppHp;
            if (hk.frost && opp.hp > 0) {
              opp.frozenTimer = Math.max(opp.frozenTimer || 0, 1.4);
              opp.chilled = Math.max(opp.chilled || 0, 2.4);
            }
            if (opp.hp > 0) {
              hk.pullTarget = opp;
              hk.pullMinX = riverRight + 1.1;
              hk.pullMaxX = rmArena.x + rmArena.w - 1.2;
            } else {
              sfx.hookKill?.();
              s.hookWarsScore[0] = (s.hookWarsScore[0] || 0) + 1;
              const oppSpawn = lvl.pvpSpawns[1];
              opp.x = oppSpawn.x + 0.5;
              opp.y = oppSpawn.y + 0.5;
              opp.targetX = opp.x;
              opp.targetY = opp.y;
              opp.hp = 1000;
              opp.frozenTimer = 0;
              clearOppHooks = true;
              s.hookWarsBotCd = 1.0;
              addFloat(opp.x, opp.y - 0.5, "RESPAWNED!", "#38bdf8");
              checkHookWarsWinCondition();
            }
          } else {
            broadcastPvpAction({ kind: "hook_hit", dmg, headshot: isHeadshot || isCrimson, frost: Boolean(hk.frost) });
          }
        } else if (s.isHookWarsBot) {
          p.hp = Math.max(0, p.hp - dmg);
          if (s.pvpBotDifficulty === "hard" || s.pvpBotDifficulty === "nightmare") {
            s.hookWarsBotGold = (s.hookWarsBotGold || 0) + (p.hp <= 0 ? (isOneShot ? 150 : 100) : 40);
            tryBuyBotHookUpgrade(s, opp);
          }
          s.shake = Math.max(s.shake || 0, isHeadshot || dmg >= 1000 ? 13 : 7);
          addFloat(p.x, p.y - 0.5, isHeadshot ? `HEADSHOT HOOK! -${dmg}` : `HOOKED! -${dmg}`, "#ef4444");
          if (isHeadshot || dmg >= 1000) {
            pvpHooks.triggerHookWarsCallout?.({
              variant: "hurt-oneshot",
              badge: "☠ 1-SHOTTED!",
              title: "1-SHOT HOOK! -1000 DMG",
              detail: "RESPAWNING AT BASE...",
              durationMs: 1900,
            });
          } else if (p.hp <= 0) {
            pvpHooks.triggerHookWarsCallout?.({
              variant: "hurt",
              badge: "💀 ELIMINATED",
              title: `HOOKED! -${dmg} DMG`,
              detail: "RESPAWNING AT BASE...",
              durationMs: 1700,
            });
          } else {
            pvpHooks.triggerHookWarsCallout?.({
              variant: "hurt",
              badge: "⚠ HOOKED!",
              title: `HIT BY HOOK! -${dmg} DMG`,
              detail: `${Math.ceil(p.hp)} HP LEFT · 1 HIT FROM DEATH!`,
              durationMs: 1500,
            });
          }
          if (p.hp > 0) {
            hk.pullTarget = p;
            hk.pullMinX = rmArena.x + 1.2;
            hk.pullMaxX = riverLeft - 0.5;
          } else {
            sfx.hookKill?.();
            s.hookWarsScore[1] = (s.hookWarsScore[1] || 0) + 1;
            s.hookWarsStreak = 0;
            s.hookWarsOppStreak = (s.hookWarsOppStreak || 0) + 1;
            const isFb = !s.hookWarsFirstBlood;
            s.hookWarsFirstBlood = true;
            pvpHooks.pushHookWarsKillFeed?.({
              text: `${isFb ? "FIRST BLOOD · " : ""}${opp.name || "AI Butcher"} hooked ${p.name || "You"}${isHeadshot ? " (1-SHOT)" : ""}`,
              tone: "opp",
            });
            const mySpawn = lvl.pvpSpawns[0];
            p.x = mySpawn.x + 0.5;
            p.y = mySpawn.y + 0.5;
            p.hp = 1000;
            p.iFrames = 1.6;
            clearLocalHooks = true;
            s.hookWarsInFlight = false;
            s.hookWarsCd = 0;
            hookTouchAim.active = false;
            hookTouchAim.x = 0;
            hookTouchAim.y = 0;
            addFloat(p.x, p.y - 0.5, "RESPAWNED!", "#38bdf8");
            checkHookWarsWinCondition();
          }
        }
      } else if (hk.dist >= hk.maxDist) {
        hk.phase = "retract";
        if (hk.owner === "local") s.hookWarsStreak = 0;
      }
    } else {
      hk.dist -= hk.speed * 1.15 * dt;
      hk.x = hk.startX + Math.cos(hk.angle) * Math.max(0, hk.dist);
      hk.y = hk.startY + Math.sin(hk.angle) * Math.max(0, hk.dist);
      if (hk.latchedRune) {
        hk.latchedRune.x = hk.x;
        hk.latchedRune.y = hk.y;
      }
      if (hk.pullTarget && hk.pullTarget.hp > 0) {
        const pt = hk.pullTarget;
        const nextX = Math.max(hk.pullMinX, Math.min(hk.pullMaxX, hk.x));
        const nextY = Math.max(rmArena.y + 1.2, Math.min(rmArena.y + rmArena.h - 1.2, hk.y));
        if (isPvpBotTileWalkable(lvl, Math.floor(nextX), Math.floor(pt.y))) pt.x = nextX;
        if (isPvpBotTileWalkable(lvl, Math.floor(pt.x), Math.floor(nextY))) pt.y = nextY;
        pt.targetX = pt.x;
        pt.targetY = pt.y;
      }
      if (hk.dist <= 0.25 && hk.bouncePoint) {
        const ox = Number.isFinite(hk.originX) ? hk.originX : hk.startX;
        const oy = Number.isFinite(hk.originY) ? hk.originY : hk.startY;
        hk.x = hk.bouncePoint.x;
        hk.y = hk.bouncePoint.y;
        hk.bouncePoint = null;
        hk.startX = ox;
        hk.startY = oy;
        hk.angle = Math.atan2(hk.y - oy, hk.x - ox);
        hk.dist = Math.hypot(hk.x - ox, hk.y - oy);
      } else if (hk.dist <= 0.25) {
        if (hk.latchedRune && hk.owner === "local") {
          s.hookWarsBuff = hk.latchedRune.kind;
          s.hookWarsBuffTimer = hk.latchedRune.duration || 12.0;
          addFloat(p.x, p.y - 0.7, `${hk.latchedRune.name} ACTIVE!`, hk.latchedRune.color || "#38bdf8");
        }
        const wasLocal = hk.owner === "local";
        s.hookWarsHooks.splice(i, 1);
        if (wasLocal) {
          s.hookWarsInFlight = s.hookWarsHooks.some((other) => other.owner === "local");
          if (!s.hookWarsInFlight) {
            const isFrenzy = s.hookWarsEvent?.kind === "frenzy";
            s.hookWarsCd = isFrenzy ? (s.hookWarsBuff === "haste" ? 0.35 : 0.45) : (s.hookWarsBuff === "haste" ? 0.5 : 1.0);
          }
        }
      }
    }
  }
  if (clearLocalHooks || clearOppHooks) {
    s.hookWarsHooks = (s.hookWarsHooks || []).filter(
      (hk) => !(clearLocalHooks && hk.owner === "local") && !(clearOppHooks && hk.owner === "opp")
    );
    if (clearLocalHooks) {
      s.hookWarsInFlight = false;
      s.hookWarsCd = 0;
    }
  }
}
