/**
 * Chronicles of the Shattered Crown — Cloudflare Workers + Durable Objects PvP Relay
 * Protocol-compatible with server.js WebSocket lobby, PvP, Co-op Raid, and Hook Wars relay.
 */

const MAX_WS_CLIENTS = 200;
const MAX_CLIENTS_PER_IP = 12;
const MAX_ROOMS = 60;
const MAX_ROOMS_PER_IP = 4;
const CREATE_LOBBY_COOLDOWN_MS = 1200;
const WS_MSG_RATE_LIMIT = 80;
const MAX_PVP_HIT_DMG = 340;
const MAX_PVP_HIT_RATE = 14;
const MAX_WS_PAYLOAD_CHARS = 262144;
const STALE_CLIENT_MS = 60000;
const SWEEP_INTERVAL_MS = 15000;

const VALID_HERO_CLASSES = new Set(["mage", "gilded", "ranger", "reaver"]);
const VALID_COOP_BOSSES = new Set(["gauntlet", "royal_goblin", "foundry_executioner", "void_king", "mirror_self"]);
const VALID_HOOK_MAPS = new Set(["river", "lava", "void", "random"]);
const PASSTHROUGH_TYPES = new Set([
  "pvp_action",
  "pvp_prop",
  "coop_boss_sync",
  "coop_boss_action",
  "coop_boss_hit",
  "coop_revive_progress",
  "coop_revive_complete",
  "coop_next_boss",
]);

const CORS_HEADERS = {
  "Cache-Control": "no-store",
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

function sanitizeText(raw, fallback, maxLen = 24) {
  const cleaned = String(raw ?? "")
    .replace(/[\u0000-\u001F\u007F<>]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLen);
  return cleaned || fallback;
}

function sanitizeLoadout(raw) {
  if (!Array.isArray(raw)) return null;
  const list = raw
    .slice(0, 4)
    .map((id) => String(id ?? "").replace(/[^a-zA-Z0-9_]/g, "").slice(0, 32))
    .filter(Boolean);
  return list.length ? list : null;
}

function sanitizeRoomMode(raw) {
  if (raw === "coop") return "coop";
  if (raw === "hookwars") return "hookwars";
  return "pvp";
}

function sanitizeCoopBossId(raw) {
  return VALID_COOP_BOSSES.has(raw) ? raw : "gauntlet";
}

function sanitizeHookTimeLimit(raw) {
  if (raw === "kills5" || raw === "kills10") return raw;
  const n = Math.round(Number(raw));
  if (!Number.isFinite(n)) return 2;
  return Math.max(1, Math.min(5, n));
}

function sanitizeHookMapId(raw) {
  return VALID_HOOK_MAPS.has(raw) ? raw : "river";
}

function clampNum(val, min, max, fallback = 0) {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function normalizeIp(rawIp) {
  if (!rawIp) return "0.0.0.0";
  const first = String(rawIp).split(",")[0].trim();
  if (first === "::1") return "127.0.0.1";
  return first.startsWith("::ffff:") ? first.slice(7) : first;
}

function isPrivateOrLocalIp(ip) {
  return (
    ip === "127.0.0.1" ||
    ip.startsWith("10.") ||
    ip.startsWith("192.168.") ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(ip)
  );
}

function isSameNetwork(ipA, ipB) {
  if (ipA === ipB) return true;
  if (isPrivateOrLocalIp(ipA) && isPrivateOrLocalIp(ipB)) return true;
  return false;
}

/** Synchronous deterministic 64-bit FNV-1a salted digest for transient in-memory room passwords. */
function hashPassword(pw) {
  if (!pw) return "";
  const input = `sc_pvp_pw:${String(pw)}`;
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < input.length; i++) {
    const c = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193);
    h2 = Math.imul(h2 ^ (c + i), 0x85ebca6b);
  }
  return (h1 >>> 0).toString(16).padStart(8, "0") + (h2 >>> 0).toString(16).padStart(8, "0");
}

function normalizeAppVer(v) {
  return String(v || "").replace(/^v\.?/i, "").trim() || "unknown";
}

function hasVersionMismatch(room) {
  if (!room || room.players.length < 2) return false;
  return normalizeAppVer(room.players[0].appVersion) !== normalizeAppVer(room.players[1].appVersion);
}

function serializeRoomFor(room, viewerIp) {
  const host = room.players[0];
  return {
    id: room.id,
    name: room.name,
    mode: room.mode || "pvp",
    coopBossId: room.coopBossId || "gauntlet",
    hookTimeLimitMin: room.hookTimeLimitMin || 2,
    hookMapId: room.hookMapId || "river",
    mapId: room.mapId,
    hasPassword: Boolean(room.passwordHash),
    playerCount: room.players.length,
    maxPlayers: 2,
    status: room.status,
    hostName: host?.heroName || "Challenger",
    hostClass: host?.heroClass || "paladin",
    sameNetwork: isSameNetwork(viewerIp, room.hostIp),
  };
}

function serializeRoomDetail(room) {
  return {
    id: room.id,
    name: room.name,
    mode: room.mode || "pvp",
    coopBossId: room.coopBossId || "gauntlet",
    hookTimeLimitMin: room.hookTimeLimitMin || 2,
    hookMapId: room.hookMapId || "river",
    mapId: room.mapId,
    hasPassword: Boolean(room.passwordHash),
    status: room.status,
    round: room.round,
    versionMismatch: hasVersionMismatch(room),
    autoStartSec: room.autoStartAt ? Math.max(0, Math.ceil((room.autoStartAt - Date.now()) / 1000)) : 0,
    scores: [...room.scores],
    players: room.players.map((pl, idx) => ({
      id: pl.id,
      slot: idx,
      isHost: idx === 0,
      heroName: pl.heroName,
      heroClass: pl.heroClass,
      appVersion: pl.appVersion || "unknown",
      loadout: pl.loadout,
      ready: pl.ready,
    })),
  };
}

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      ...CORS_HEADERS,
      "Content-Type": "application/json; charset=utf-8",
    },
  });
}

export class PvpHub {
  constructor(state, env) {
    this.state = state;
    this.env = env;
    this.clients = new Map();
    this.rooms = new Map();
    this.quickMatchQueue = [];
    this.nextClientId = 1;
    this.nextRoomNum = 1;
    this.sweepTimer = null;
  }

  removeFromQuickMatch(clientId) {
    if (!clientId) return;
    this.quickMatchQueue = this.quickMatchQueue.filter((q) => q.client?.id !== clientId);
  }

  ensureSweepTimer() {
    if (this.sweepTimer || this.clients.size === 0) return;
    this.sweepTimer = setInterval(() => {
      const now = Date.now();
      let removedAny = false;
      for (const client of [...this.clients.values()]) {
        if (!this.isClientAlive(client) || now - (client.lastSeen || 0) > STALE_CLIENT_MS) {
          this.disconnectClient(client);
          removedAny = true;
        }
      }
      if (!removedAny && this.pruneRooms()) {
        this.broadcastLobbies();
      }
      if (this.clients.size === 0 && this.sweepTimer) {
        clearInterval(this.sweepTimer);
        this.sweepTimer = null;
      }
    }, SWEEP_INTERVAL_MS);
  }

  sendWsJson(client, payload) {
    if (!client?.socket || client.socket.readyState !== 1) return;
    try {
      client.socket.send(JSON.stringify(payload));
    } catch {}
  }

  isClientAlive(client) {
    return Boolean(client && this.clients.has(client.id) && client.socket && client.socket.readyState === 1);
  }

  clearRoomAutoStart(room) {
    if (room?.autoStartTimer) {
      clearTimeout(room.autoStartTimer);
      room.autoStartTimer = null;
    }
    if (room) room.autoStartAt = 0;
  }

  clearRoomTimers(room) {
    if (!room) return;
    if (room.roundTimer) {
      clearTimeout(room.roundTimer);
      room.roundTimer = null;
    }
    if (room.lethalVerifyTimer) {
      clearTimeout(room.lethalVerifyTimer);
      room.lethalVerifyTimer = null;
    }
  }

  broadcastRoomUpdate(room) {
    const detail = serializeRoomDetail(room);
    for (let i = 0; i < room.players.length; i++) {
      this.sendWsJson(room.players[i].client, { type: "lobby_update", slot: i, room: detail });
    }
  }

  pruneRooms() {
    let changed = false;
    for (const [id, room] of this.rooms.entries()) {
      const alive = room.players.filter((pl) => this.isClientAlive(pl.client));
      if (alive.length !== room.players.length) {
        const wasPlaying = room.status === "playing";
        room.players = alive;
        this.clearRoomAutoStart(room);
        this.clearRoomTimers(room);
        changed = true;
        if (room.players.length === 0) {
          this.rooms.delete(id);
          continue;
        }
        room.status = "lobby";
        room.hostIp = room.players[0].client.ip;
        room.players[0].ready = false;
        if (wasPlaying) {
          this.sendWsJson(room.players[0].client, {
            type: "opponent_left",
            room: serializeRoomDetail(room),
          });
        } else {
          this.broadcastRoomUpdate(room);
        }
      } else if (room.players.length === 0) {
        this.clearRoomAutoStart(room);
        this.clearRoomTimers(room);
        this.rooms.delete(id);
        changed = true;
      }
    }
    return changed;
  }

  broadcastLobbies() {
    this.pruneRooms();
    for (const client of this.clients.values()) {
      const list = [...this.rooms.values()]
        .filter((r) => r.status === "lobby" && r.players.length > 0 && r.players.length < 2)
        .map((r) => serializeRoomFor(r, client.ip))
        .sort((a, b) => Number(b.sameNetwork) - Number(a.sameNetwork));
      this.sendWsJson(client, { type: "lobbies", lobbies: list });
    }
  }

  removeClientFromRoom(client) {
    if (!client.roomId) return;
    const room = this.rooms.get(client.roomId);
    client.roomId = null;
    if (!room) return;

    const wasPlaying = room.status === "playing";
    this.clearRoomAutoStart(room);
    this.clearRoomTimers(room);
    room.players = room.players.filter((pl) => pl.id !== client.id);

    if (room.players.length === 0) {
      this.rooms.delete(room.id);
    } else {
      room.status = "lobby";
      room.hostIp = room.players[0].client.ip;
      room.players[0].ready = false;
      if (wasPlaying) {
        this.sendWsJson(room.players[0].client, {
          type: "opponent_left",
          room: serializeRoomDetail(room),
        });
      } else {
        this.broadcastRoomUpdate(room);
      }
    }
    this.broadcastLobbies();
  }

  disconnectClient(client) {
    if (!client || !this.clients.has(client.id)) return;
    this.clients.delete(client.id);
    this.removeFromQuickMatch(client.id);
    try {
      if (client.socket && client.socket.readyState === 1) {
        client.socket.close(1000, "Disconnected");
      }
    } catch {}
    this.removeClientFromRoom(client);
    if (this.clients.size === 0 && this.sweepTimer) {
      clearInterval(this.sweepTimer);
      this.sweepTimer = null;
    }
  }

  resetRoomToLobby(room) {
    room.status = "lobby";
    room.players.forEach((pl) => {
      pl.ready = false;
      pl.lastHp = 1000;
      pl.estHp = 1000;
      pl.isDowned = false;
      pl.lastX = null;
      pl.lastY = null;
    });
    room.roundTimer = setTimeout(() => {
      if (this.rooms.has(room.id)) this.broadcastRoomUpdate(room);
    }, 600);
    this.broadcastLobbies();
  }

  finishPvpRound(room, winnerIdx, reason = "ko") {
    if (!room || room.status !== "playing" || room.roundEnded || room.players.length < 2) return;
    room.roundEnded = true;
    if (room.lethalVerifyTimer) {
      clearTimeout(room.lethalVerifyTimer);
      room.lethalVerifyTimer = null;
    }
    if (winnerIdx === 0 || winnerIdx === 1) {
      room.scores[winnerIdx] += 1;
    }

    if (winnerIdx >= 0 && room.scores[winnerIdx] >= 2) {
      const matchOverPayload = {
        type: "match_over",
        winnerSlot: winnerIdx,
        scores: [...room.scores],
        round: room.round,
        reason,
      };
      room.lastMatchOver = matchOverPayload;
      for (const pl of room.players) {
        this.sendWsJson(pl.client, matchOverPayload);
      }
      this.resetRoomToLobby(room);
    } else {
      for (const pl of room.players) {
        this.sendWsJson(pl.client, {
          type: "round_over",
          winnerSlot: winnerIdx,
          isDraw: winnerIdx < 0,
          scores: [...room.scores],
          round: room.round,
          reason,
        });
      }
      room.round += 1;
      room.roundTimer = setTimeout(() => {
        if (!this.rooms.has(room.id) || room.players.length < 2) return;
        room.roundEnded = false;
        room.roundStartedAt = Date.now();
        room.players.forEach((pl) => {
          pl.lastHp = 1000;
          pl.estHp = 1000;
          pl.bgDmgApplied = false;
          pl.lastSyncAt = Date.now();
          pl.lastX = null;
          pl.lastY = null;
        });
        const detail = serializeRoomDetail(room);
        for (let i = 0; i < room.players.length; i++) {
          this.sendWsJson(room.players[i].client, {
            type: "next_round",
            slot: i,
            room: detail,
          });
        }
      }, 2400);
    }
  }

  finishCoopRaid(room, victory, summary = {}) {
    if (!room || room.status !== "playing" || room.roundEnded) return;
    room.roundEnded = true;
    this.clearRoomTimers(room);
    const payload = {
      type: "coop_raid_over",
      victory: Boolean(victory),
      coopBossId: room.coopBossId || "gauntlet",
      bossesCleared: Math.max(0, Number(summary.bossesCleared) || 0),
      totalBosses: Math.max(1, Number(summary.totalBosses) || 1),
      elapsedSec: Math.max(0, Number(summary.elapsedSec) || 0),
      reason: sanitizeText(summary.reason, victory ? "victory" : "wipe", 24),
    };
    room.lastMatchOver = payload;
    for (const pl of room.players) {
      this.sendWsJson(pl.client, payload);
    }
    this.resetRoomToLobby(room);
  }

  launchPvpRoomMatch(room) {
    this.clearRoomAutoStart(room);
    this.clearRoomTimers(room);
    if (room.mode === "hookwars" && room.hookMapId === "random") {
      const pool = ["river", "lava", "void"];
      room.hookMapId = pool[Math.floor(Math.random() * pool.length)];
    }
    room.lastMatchOver = null;
    room.status = "playing";
    room.round = 1;
    room.roundEnded = false;
    room.scores = [0, 0];
    room.roundStartedAt = Date.now();
    room.players.forEach((pl) => {
      pl.lastHp = 1000;
      pl.estHp = 1000;
      pl.isDowned = false;
      pl.bgDmgApplied = false;
      pl.lastSyncAt = Date.now();
      pl.lastX = null;
      pl.lastY = null;
    });
    const detail = serializeRoomDetail(room);
    for (let i = 0; i < room.players.length; i++) {
      this.sendWsJson(room.players[i].client, {
        type: "match_start",
        slot: i,
        room: detail,
      });
    }
    this.broadcastLobbies();
  }

  handleClientMessage(client, msg) {
    if (!msg || typeof msg.type !== "string") return;

    if (msg.type === "ping") {
      this.sendWsJson(client, { type: "pong", t: msg.t });
      return;
    }

    if (msg.type === "list_lobbies") {
      this.pruneRooms();
      const list = [...this.rooms.values()]
        .filter((r) => r.status === "lobby" && r.players.length > 0 && r.players.length < 2)
        .map((r) => serializeRoomFor(r, client.ip))
        .sort((a, b) => Number(b.sameNetwork) - Number(a.sameNetwork));
      this.sendWsJson(client, { type: "lobbies", lobbies: list });
      return;
    }

    if (msg.type === "create_lobby") {
      this.removeFromQuickMatch(client.id);
      this.pruneRooms();
      const now = Date.now();
      if (now - (client.lastLobbyCreatedAt || 0) < CREATE_LOBBY_COOLDOWN_MS) {
        this.sendWsJson(client, { type: "error", message: "Please wait a moment before creating another lobby." });
        return;
      }
      const existingOwn = client.roomId && this.rooms.has(client.roomId);
      if (!existingOwn && this.rooms.size >= MAX_ROOMS) {
        this.sendWsJson(client, { type: "error", message: "Arena lobbies are full right now. Please join an open lobby!" });
        return;
      }
      const hostedByIp = [...this.rooms.values()].filter((r) => r.hostIp === client.ip && r.id !== client.roomId).length;
      if (hostedByIp >= MAX_ROOMS_PER_IP) {
        this.sendWsJson(client, { type: "error", message: "Too many active lobbies from your network." });
        return;
      }
      this.removeClientFromRoom(client);
      client.lastLobbyCreatedAt = now;
      const randHex = Math.floor(Math.random() * 0xffff).toString(16).padStart(4, "0");
      const id = `arena_${this.nextRoomNum++}_${randHex}`;
      const safeHeroName = sanitizeText(msg.heroName, "Sir Aldric", 20);
      const cleanName = sanitizeText(msg.name, `${safeHeroName}'s Arena`, 28);
      const room = {
        id,
        name: cleanName,
        mode: sanitizeRoomMode(msg.mode),
        coopBossId: sanitizeCoopBossId(msg.coopBossId),
        hookTimeLimitMin: sanitizeHookTimeLimit(msg.hookTimeLimitMin),
        hookMapId: sanitizeHookMapId(msg.hookMapId),
        mapId: Math.max(0, Math.min(3, Number(msg.mapId) || 0)),
        passwordHash: hashPassword(String(msg.password || "").slice(0, 32)),
        hostIp: client.ip,
        status: "lobby",
        round: 1,
        roundEnded: false,
        roundTimer: null,
        lethalVerifyTimer: null,
        autoStartTimer: null,
        autoStartAt: 0,
        scores: [0, 0],
        players: [
          {
            id: client.id,
            client,
            heroName: safeHeroName,
            heroClass: VALID_HERO_CLASSES.has(msg.heroClass) ? msg.heroClass : "gilded",
            appVersion: sanitizeText(msg.appVersion, "unknown", 20),
            loadout: sanitizeLoadout(msg.loadout),
            ready: false,
          },
        ],
      };
      this.rooms.set(id, room);
      client.roomId = id;
      this.sendWsJson(client, { type: "lobby_joined", slot: 0, room: serializeRoomDetail(room) });
      this.broadcastLobbies();
      return;
    }

    if (msg.type === "join_lobby") {
      const room = this.rooms.get(msg.roomId);
      if (!room) {
        this.sendWsJson(client, { type: "error", message: "Lobby no longer exists." });
        return;
      }
      if (room.status !== "lobby" || room.players.length >= 2) {
        this.sendWsJson(client, { type: "error", message: "Lobby is already full or in a match." });
        return;
      }
      if (room.passwordHash && hashPassword(String(msg.password || "").slice(0, 32)) !== room.passwordHash) {
        this.sendWsJson(client, { type: "error", code: "bad_password", message: "Incorrect room password." });
        return;
      }
      this.removeFromQuickMatch(client.id);
      this.removeClientFromRoom(client);
      room.players.push({
        id: client.id,
        client,
        heroName: sanitizeText(msg.heroName, "Challenger", 20),
        heroClass: VALID_HERO_CLASSES.has(msg.heroClass) ? msg.heroClass : "gilded",
        appVersion: sanitizeText(msg.appVersion, "unknown", 20),
        loadout: sanitizeLoadout(msg.loadout),
        ready: false,
      });
      client.roomId = room.id;
      this.sendWsJson(client, { type: "lobby_joined", slot: 1, room: serializeRoomDetail(room) });
      this.broadcastRoomUpdate(room);
      this.broadcastLobbies();
      return;
    }

    if (msg.type === "leave_lobby") {
      this.removeFromQuickMatch(client.id);
      this.removeClientFromRoom(client);
      this.sendWsJson(client, { type: "lobby_left" });
      return;
    }

    if (msg.type === "cancel_quick_match") {
      this.removeFromQuickMatch(client.id);
      this.sendWsJson(client, { type: "quick_match_cancelled" });
      return;
    }

    if (msg.type === "quick_match") {
      this.pruneRooms();
      this.quickMatchQueue = this.quickMatchQueue.filter((q) => this.isClientAlive(q.client) && q.client.id !== client.id);
      this.removeClientFromRoom(client);

      const mode = sanitizeRoomMode(msg.mode);
      const entry = {
        client,
        mode,
        heroName: sanitizeText(msg.heroName, "Challenger", 20),
        heroClass: VALID_HERO_CLASSES.has(msg.heroClass) ? msg.heroClass : "gilded",
        appVersion: sanitizeText(msg.appVersion, "unknown", 20),
        loadout: sanitizeLoadout(msg.loadout),
        mapId: Math.max(0, Math.min(3, Number(msg.mapId) || 0)),
        coopBossId: sanitizeCoopBossId(msg.coopBossId),
        hookTimeLimitMin: sanitizeHookTimeLimit(msg.hookTimeLimitMin),
        hookMapId: sanitizeHookMapId(msg.hookMapId),
        queuedAt: Date.now(),
      };

      const peerIdx = this.quickMatchQueue.findIndex(
        (q) => q.mode === entry.mode && normalizeAppVer(q.appVersion) === normalizeAppVer(entry.appVersion)
      );
      if (peerIdx >= 0) {
        const [peerEntry] = this.quickMatchQueue.splice(peerIdx, 1);
        if (this.rooms.size >= MAX_ROOMS) {
          this.sendWsJson(client, { type: "error", message: "Arena lobbies are full right now. Please join an open lobby!" });
          this.sendWsJson(peerEntry.client, { type: "error", message: "Arena lobbies are full right now. Please join an open lobby!" });
          return;
        }
        const randHex = Math.floor(Math.random() * 0xffff).toString(16).padStart(4, "0");
        const id = `arena_${this.nextRoomNum++}_${randHex}`;
        const roomName = mode === "hookwars" ? "Quick Hook Wars" : mode === "coop" ? "Quick Co-op Raid" : "Quick Duel";
        const room = {
          id,
          name: roomName,
          mode,
          coopBossId: peerEntry.coopBossId,
          hookTimeLimitMin: peerEntry.hookTimeLimitMin,
          hookMapId: peerEntry.hookMapId,
          mapId: peerEntry.mapId,
          passwordHash: "",
          hostIp: peerEntry.client.ip,
          status: "lobby",
          round: 1,
          roundEnded: false,
          roundTimer: null,
          lethalVerifyTimer: null,
          autoStartTimer: null,
          autoStartAt: Date.now() + 3200,
          scores: [0, 0],
          players: [
            {
              id: peerEntry.client.id,
              client: peerEntry.client,
              heroName: peerEntry.heroName,
              heroClass: peerEntry.heroClass,
              appVersion: peerEntry.appVersion,
              loadout: peerEntry.loadout,
              ready: true,
            },
            {
              id: entry.client.id,
              client: entry.client,
              heroName: entry.heroName,
              heroClass: entry.heroClass,
              appVersion: entry.appVersion,
              loadout: entry.loadout,
              ready: true,
            },
          ],
        };
        this.rooms.set(id, room);
        peerEntry.client.roomId = id;
        entry.client.roomId = id;
        room.autoStartTimer = setTimeout(() => {
          if (
            this.rooms.has(room.id) &&
            room.status === "lobby" &&
            room.players.length === 2 &&
            room.players.every((x) => x.ready) &&
            !hasVersionMismatch(room)
          ) {
            this.launchPvpRoomMatch(room);
          } else {
            this.clearRoomAutoStart(room);
          }
        }, 3200);
        const detail = serializeRoomDetail(room);
        this.sendWsJson(peerEntry.client, { type: "lobby_joined", slot: 0, room: detail, quickMatch: true });
        this.sendWsJson(entry.client, { type: "lobby_joined", slot: 1, room: detail, quickMatch: true });
        this.broadcastLobbies();
        return;
      }

      this.quickMatchQueue.push(entry);
      this.sendWsJson(client, {
        type: "quick_match_queued",
        mode: entry.mode,
        position: this.quickMatchQueue.filter((q) => q.mode === entry.mode).length,
      });
      return;
    }

    const room = client.roomId ? this.rooms.get(client.roomId) : null;
    if (!room) return;
    const pIdx = room.players.findIndex((pl) => pl.id === client.id);
    if (pIdx < 0) return;

    if (msg.type === "update_player") {
      const pl = room.players[pIdx];
      if (typeof msg.heroName === "string") pl.heroName = sanitizeText(msg.heroName, pl.heroName, 20);
      if (VALID_HERO_CLASSES.has(msg.heroClass)) pl.heroClass = msg.heroClass;
      if (typeof msg.appVersion === "string" && msg.appVersion.trim()) {
        pl.appVersion = sanitizeText(msg.appVersion, pl.appVersion, 20);
      }
      if (Array.isArray(msg.loadout)) pl.loadout = sanitizeLoadout(msg.loadout) || pl.loadout;
      if (typeof msg.ready === "boolean") pl.ready = msg.ready;
      if (pIdx === 0 && msg.mapId !== undefined) room.mapId = Math.max(0, Math.min(3, Number(msg.mapId) || 0));
      if (pIdx === 0 && msg.mode !== undefined) room.mode = sanitizeRoomMode(msg.mode);
      if (pIdx === 0 && msg.coopBossId !== undefined) room.coopBossId = sanitizeCoopBossId(msg.coopBossId);
      if (pIdx === 0 && msg.hookTimeLimitMin !== undefined) room.hookTimeLimitMin = sanitizeHookTimeLimit(msg.hookTimeLimitMin);
      if (pIdx === 0 && msg.hookMapId !== undefined) room.hookMapId = sanitizeHookMapId(msg.hookMapId);

      const allReady =
        room.status === "lobby" &&
        room.players.length === 2 &&
        room.players.every((x) => x.ready) &&
        !hasVersionMismatch(room);
      if (allReady && !room.autoStartTimer) {
        room.autoStartAt = Date.now() + 3200;
        room.autoStartTimer = setTimeout(() => {
          if (
            this.rooms.has(room.id) &&
            room.status === "lobby" &&
            room.players.length === 2 &&
            room.players.every((x) => x.ready) &&
            !hasVersionMismatch(room)
          ) {
            this.launchPvpRoomMatch(room);
          } else {
            this.clearRoomAutoStart(room);
          }
        }, 3200);
      } else if (!allReady) {
        this.clearRoomAutoStart(room);
      }
      this.broadcastRoomUpdate(room);
      this.broadcastLobbies();
      return;
    }

    if (msg.type === "start_match" && pIdx === 0) {
      if (room.players.length < 2) {
        this.sendWsJson(client, { type: "error", message: "Waiting for a challenger to join!" });
        return;
      }
      if (hasVersionMismatch(room)) {
        this.sendWsJson(client, {
          type: "error",
          code: "version_mismatch",
          message: "Game version didn't match! Please update the game before starting.",
        });
        return;
      }
      if (!room.players.every((pl) => pl.ready)) {
        this.sendWsJson(client, { type: "error", message: "Both fighters must press Ready first!" });
        return;
      }
      this.launchPvpRoomMatch(room);
      return;
    }

    if (msg.type === "round_lost") {
      if (room.status === "lobby" && room.lastMatchOver) {
        this.sendWsJson(client, room.lastMatchOver);
        return;
      }
      if (typeof msg.round === "number" && msg.round < room.round) return;
      this.finishPvpRound(room, pIdx === 0 ? 1 : 0, "ko");
      return;
    }

    if (msg.type === "claim_round_win") {
      if (room.status === "lobby" && room.lastMatchOver) {
        this.sendWsJson(client, room.lastMatchOver);
        return;
      }
      if (room.status !== "playing" || room.roundEnded || room.players.length < 2) return;
      if (typeof msg.round === "number" && msg.round < room.round) return;
      const peer = room.players[pIdx === 0 ? 1 : 0];
      if (!peer) return;
      const peerSilentMs = Date.now() - (peer.lastSyncAt || room.roundStartedAt || 0);
      if ((peer.lastHp ?? 1000) <= 0 || (peer.estHp ?? 1000) <= 0 || peerSilentMs > 900) {
        this.finishPvpRound(room, pIdx, "ko");
      }
      return;
    }

    if (msg.type === "round_timeout") {
      if (typeof msg.round === "number" && msg.round < room.round) return;
      if (room.status !== "playing" || room.roundEnded || room.players.length < 2) return;
      const hp0 = Number.isFinite(room.players[0].lastHp) ? room.players[0].lastHp : 1000;
      const hp1 = Number.isFinite(room.players[1].lastHp) ? room.players[1].lastHp : 1000;
      const winnerIdx = hp0 === hp1 ? -1 : hp0 > hp1 ? 0 : 1;
      this.finishPvpRound(room, winnerIdx, "timeout");
      return;
    }

    if (msg.type === "pvp_sync" && typeof msg.hp === "number") {
      if (room.status !== "playing" || room.roundEnded) return;
      if (typeof msg.round === "number" && msg.round < room.round) return;
      const pl = room.players[pIdx];
      const now = Date.now();
      if (Number.isFinite(msg.x)) pl.lastX = clampNum(msg.x, 0, 40, pl.lastX ?? 0);
      if (Number.isFinite(msg.y)) pl.lastY = clampNum(msg.y, 0, 40, pl.lastY ?? 0);
      let clampedHp = clampNum(msg.hp, 0, 1000, pl.lastHp ?? 1000);
      if (pl.bgDmgApplied && Number.isFinite(pl.estHp)) {
        if (clampedHp > pl.estHp) {
          clampedHp = pl.estHp;
          this.sendWsJson(pl.client, { type: "pvp_server_hp", round: room.round, hp: clampedHp });
        }
        pl.bgDmgApplied = false;
      }
      pl.lastSyncAt = now;
      pl.lastHp = clampedHp;
      pl.estHp = clampedHp;
      if (room.mode === "coop") {
        pl.isDowned = Boolean(msg.isDowned) || clampedHp <= 0;
      } else if (room.mode !== "hookwars" && !room.roundEnded && pl.lastHp <= 0) {
        this.finishPvpRound(room, pIdx === 0 ? 1 : 0, "ko");
      }
      const peer = room.players[pIdx === 0 ? 1 : 0];
      if (peer) {
        this.sendWsJson(peer.client, { ...msg, hp: clampedHp, fromSlot: pIdx });
      }
      return;
    }

    if (msg.type === "pvp_hit") {
      if (room.status !== "playing" || room.roundEnded || room.players.length < 2) return;
      if (typeof msg.round === "number" && msg.round !== room.round) return;
      const now = Date.now();
      if (now - (client.hitWindowStart || 0) >= 1000) {
        client.hitWindowStart = now;
        client.hitCount = 0;
      }
      client.hitCount = (client.hitCount || 0) + 1;
      if (client.hitCount > MAX_PVP_HIT_RATE) return;

      const rawDmg = Number(msg.dmg);
      if (!Number.isFinite(rawDmg) || rawDmg <= 0) return;
      const pl = room.players[pIdx];
      const peerIdx = pIdx === 0 ? 1 : 0;
      const peer = room.players[peerIdx];
      if (!peer) return;

      if (
        Number.isFinite(pl.lastX) &&
        Number.isFinite(pl.lastY) &&
        Number.isFinite(peer.lastX) &&
        Number.isFinite(peer.lastY)
      ) {
        const dist = Math.hypot(pl.lastX - peer.lastX, pl.lastY - peer.lastY);
        const maxRange = msg.isSkill || msg.isRanged ? 15.5 : 5.5;
        if (dist > maxRange) return;
      }

      const validatedHit = {
        type: "pvp_hit",
        fromSlot: pIdx,
        round: room.round,
        dmg: Math.max(1, Math.min(MAX_PVP_HIT_DMG, Math.round(rawDmg))),
        isCrit: Boolean(msg.isCrit),
        source: sanitizeText(msg.source, "strike", 32),
        knockX: clampNum(msg.knockX, -8, 8, 0),
        knockY: clampNum(msg.knockY, -8, 8, 0),
        stunDur: clampNum(msg.stunDur, 0, 1.8, 0),
        freezeDur: clampNum(msg.freezeDur, 0, 2.2, 0),
        chillDur: clampNum(msg.chillDur, 0, 4.0, 0),
        sunderDur: clampNum(msg.sunderDur, 0, 4.0, 0),
        isSkill: Boolean(msg.isSkill),
        isRanged: Boolean(msg.isRanged),
      };

      const rivalSilentMs = now - (peer.lastSyncAt || room.roundStartedAt || now);
      const roundAgeMs = now - (room.roundStartedAt || now);
      if (roundAgeMs > 2500 && rivalSilentMs > 800) {
        const srvDmg = Math.max(1, Math.round(validatedHit.dmg * 0.72));
        const baseHp = Number.isFinite(peer.estHp) ? peer.estHp : (peer.lastHp ?? 1000);
        peer.estHp = Math.max(0, baseHp - srvDmg);
        peer.lastHp = peer.estHp;
        peer.bgDmgApplied = true;
        this.sendWsJson(pl.client, {
          type: "pvp_sync",
          fromSlot: peerIdx,
          round: room.round,
          hp: peer.estHp,
          maxHp: 1000,
        });
        this.sendWsJson(peer.client, {
          type: "pvp_server_hp",
          round: room.round,
          hp: peer.estHp,
        });
        if (peer.estHp <= 0) {
          this.finishPvpRound(room, pIdx, "ko");
          return;
        }
      } else if (!room.lethalVerifyTimer && (peer.lastHp ?? 1000) - Math.round(validatedHit.dmg * 0.55) <= 0) {
        const roundSnap = room.round;
        const hitAt = now;
        room.lethalVerifyTimer = setTimeout(() => {
          room.lethalVerifyTimer = null;
          if (!this.rooms.has(room.id) || room.status !== "playing" || room.roundEnded || room.round !== roundSnap) return;
          const curPeer = room.players[peerIdx];
          if (!curPeer) return;
          const confirmedAlive = (curPeer.lastSyncAt || 0) > hitAt + 150 && (curPeer.lastHp ?? 0) > 0;
          if (!confirmedAlive) {
            this.finishPvpRound(room, pIdx, "ko");
          }
        }, 1000);
      }

      this.sendWsJson(peer.client, validatedHit);
      return;
    }

    if (msg.type === "coop_raid_over" && room.mode === "coop") {
      if (pIdx === 0 || !msg.victory) {
        this.finishCoopRaid(room, msg.victory, msg);
      }
      return;
    }

    if (msg.type === "hook_match_over" && room.mode === "hookwars") {
      const winIdx = msg.winnerSlot === 0 || msg.winnerSlot === 1 ? msg.winnerSlot : -1;
      const matchOverPayload = {
        type: "match_over",
        winnerSlot: winIdx,
        scores: Array.isArray(msg.scores) ? msg.scores.slice(0, 2) : [...room.scores],
        round: 1,
        reason: "hook_wars",
      };
      room.lastMatchOver = matchOverPayload;
      room.roundEnded = true;
      for (const pl of room.players) this.sendWsJson(pl.client, matchOverPayload);
      this.resetRoomToLobby(room);
      return;
    }

    const peer = room.players[pIdx === 0 ? 1 : 0];
    if (peer && PASSTHROUGH_TYPES.has(msg.type)) {
      this.sendWsJson(peer.client, { ...msg, fromSlot: pIdx });
    }
  }

  async fetch(request) {
    const url = new URL(request.url);
    if (url.pathname === "/health") {
      this.pruneRooms();
      return jsonResponse({
        ok: true,
        clients: this.clients.size,
        lobbies: this.rooms.size,
        region: "apac",
      });
    }

    const upgradeHeader = (request.headers.get("Upgrade") || "").toLowerCase();
    if (url.pathname === "/" && upgradeHeader !== "websocket") {
      return jsonResponse({
        ok: true,
        service: "shattered-crown-pvp-relay",
        ws: "/ws",
        region: "apac",
      });
    }

    if (url.pathname !== "/ws" && url.pathname !== "/") {
      return new Response("Not Found", { status: 404, headers: CORS_HEADERS });
    }

    if (upgradeHeader !== "websocket") {
      return new Response("Expected Upgrade: websocket", { status: 426, headers: CORS_HEADERS });
    }

    const clientIp = normalizeIp(request.headers.get("CF-Connecting-IP") || request.headers.get("X-Forwarded-For"));
    if (this.clients.size >= MAX_WS_CLIENTS) {
      return new Response("Service Unavailable", { status: 503, headers: CORS_HEADERS });
    }
    const ipConnCount = [...this.clients.values()].filter((c) => c.ip === clientIp).length;
    if (ipConnCount >= MAX_CLIENTS_PER_IP) {
      return new Response("Too Many Requests", { status: 429, headers: CORS_HEADERS });
    }

    const pair = new WebSocketPair();
    const clientSocket = pair[0];
    const serverSocket = pair[1];
    serverSocket.accept();

    const now = Date.now();
    const client = {
      id: `c_${this.nextClientId++}`,
      ip: clientIp,
      socket: serverSocket,
      roomId: null,
      lastSeen: now,
      lastLobbyCreatedAt: 0,
      msgWindowStart: now,
      msgCount: 0,
      hitWindowStart: now,
      hitCount: 0,
    };

    this.clients.set(client.id, client);
    this.ensureSweepTimer();
    this.sendWsJson(client, { type: "welcome", id: client.id, ip: clientIp });

    serverSocket.addEventListener("message", (event) => {
      const msgNow = Date.now();
      client.lastSeen = msgNow;
      if (typeof event.data !== "string" || event.data.length > MAX_WS_PAYLOAD_CHARS) {
        return;
      }
      if (msgNow - (client.msgWindowStart || 0) >= 1000) {
        client.msgWindowStart = msgNow;
        client.msgCount = 0;
      }
      client.msgCount += 1;
      try {
        const parsed = JSON.parse(event.data);
        const isCriticalMsg =
          parsed &&
          (parsed.type === "round_lost" ||
            parsed.type === "round_timeout" ||
            parsed.type === "leave_lobby" ||
            (parsed.type === "pvp_sync" && Number(parsed.hp) <= 0));
        if (!isCriticalMsg && client.msgCount > WS_MSG_RATE_LIMIT) {
          return;
        }
        this.handleClientMessage(client, parsed);
      } catch {}
    });

    const onDisconnect = () => this.disconnectClient(client);
    serverSocket.addEventListener("close", onDisconnect);
    serverSocket.addEventListener("error", onDisconnect);

    return new Response(null, { status: 101, webSocket: clientSocket });
  }
}

export default {
  async fetch(request, env) {
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }
    const url = new URL(request.url);
    if (url.pathname !== "/" && url.pathname !== "/ws" && url.pathname !== "/health") {
      return new Response("Not Found", { status: 404, headers: CORS_HEADERS });
    }
    const id = env.PVP_HUB.idFromName("global-pvp-hub");
    const stub = env.PVP_HUB.get(id, { locationHint: "apac" });
    return stub.fetch(request);
  },
};
