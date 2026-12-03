import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");

function makeWsClient(url) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    const queue = [];
    const waiters = [];

    ws.addEventListener("message", (ev) => {
      const msg = JSON.parse(String(ev.data));
      const idx = waiters.findIndex((w) => w.pred(msg));
      if (idx >= 0) {
        const [w] = waiters.splice(idx, 1);
        clearTimeout(w.timer);
        w.resolve(msg);
      } else {
        queue.push(msg);
      }
    });

    ws.addEventListener("open", () => {
      resolve({
        ws,
        send(obj) {
          ws.send(JSON.stringify(obj));
        },
        waitFor(pred, timeoutMs = 3000) {
          const qIdx = queue.findIndex(pred);
          if (qIdx >= 0) {
            return Promise.resolve(queue.splice(qIdx, 1)[0]);
          }
          return new Promise((res, rej) => {
            const timer = setTimeout(() => {
              const i = waiters.findIndex((w) => w.resolve === res);
              if (i >= 0) waiters.splice(i, 1);
              rej(new Error(`Timed out waiting for WS message (${timeoutMs}ms)`));
            }, timeoutMs);
            waiters.push({ pred, resolve: res, timer });
          });
        },
        drain() {
          queue.length = 0;
        },
        close() {
          try {
            ws.close();
          } catch {}
        },
      });
    });

    ws.addEventListener("error", (err) => reject(err));
  });
}

describe("server.js — PvP Room Lifecycle & Hit Validation", () => {
  const port = 18100 + Math.floor(Math.random() * 400);
  const wsUrl = `ws://127.0.0.1:${port}/ws`;
  let serverProc;

  before(async () => {
    serverProc = spawn(process.execPath, ["server.js", String(port)], {
      cwd: ROOT_DIR,
      env: { ...process.env, PVP_RELAY_ONLY: "0" },
      stdio: ["ignore", "pipe", "pipe"],
    });

    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("server.js startup timed out")), 5000);
      serverProc.stdout.on("data", (chunk) => {
        if (String(chunk).includes("Serving Chronicles of the Shattered Crown")) {
          clearTimeout(timer);
          resolve();
        }
      });
      serverProc.on("exit", (code) => {
        clearTimeout(timer);
        reject(new Error(`server.js exited early with code ${code}`));
      });
    });
  });

  after(() => {
    if (serverProc && !serverProc.killed) {
      serverProc.kill();
    }
  });

  it("handles lobby creation, password rejection, joining, match start, and hit clamping/range checks", async () => {
    const p1 = await makeWsClient(wsUrl);
    const p2 = await makeWsClient(wsUrl);

    try {
      // 1. Create password-protected lobby
      p1.send({
        type: "create_lobby",
        name: "Test Arena",
        heroName: "Aldric",
        heroClass: "gilded",
        appVersion: "v.1.3.2.8 Beta",
        password: "secret",
      });
      const joined1 = await p1.waitFor((m) => m.type === "lobby_joined");
      assert.equal(joined1.slot, 0);
      const roomId = joined1.room.id;
      assert.equal(joined1.room.hasPassword, true);

      // 2. Wrong password rejected
      p2.send({
        type: "join_lobby",
        roomId,
        heroName: "Lyra",
        heroClass: "ranger",
        appVersion: "v.1.3.2.8 Beta",
        password: "wrong",
      });
      const badPw = await p2.waitFor((m) => m.type === "error");
      assert.equal(badPw.code, "bad_password");

      // 3. Correct password joins slot 1
      p2.send({
        type: "join_lobby",
        roomId,
        heroName: "Lyra",
        heroClass: "ranger",
        appVersion: "v.1.3.2.8 Beta",
        password: "secret",
      });
      const joined2 = await p2.waitFor((m) => m.type === "lobby_joined");
      assert.equal(joined2.slot, 1);

      // 4. Both players ready -> host starts match
      p1.send({ type: "update_player", ready: true });
      p2.send({ type: "update_player", ready: true });
      await p1.waitFor((m) => m.type === "lobby_update" && m.room.players.every((p) => p.ready));

      p1.send({ type: "start_match" });
      const start1 = await p1.waitFor((m) => m.type === "match_start");
      const start2 = await p2.waitFor((m) => m.type === "match_start");
      assert.equal(start1.room.round, 1);
      assert.equal(start2.room.round, 1);

      // 5. Sync positions far apart (dist = 10 tiles)
      p1.send({ type: "pvp_sync", round: 1, x: 2, y: 2, hp: 1000 });
      p2.send({ type: "pvp_sync", round: 1, x: 12, y: 2, hp: 1000 });
      await p1.waitFor((m) => m.type === "pvp_sync");
      await p2.waitFor((m) => m.type === "pvp_sync");
      p2.drain();

      // 6. Out-of-range melee hit (dist 10 > 5.5) must be dropped, while ranged hit (dist 10 <= 15.5) is forwarded & clamped
      p1.send({
        type: "pvp_hit",
        round: 1,
        dmg: 9999, // should be clamped to MAX_PVP_HIT_DMG (340)
        isSkill: false,
        isRanged: false,
        source: "melee",
      });
      p1.send({
        type: "pvp_hit",
        round: 1,
        dmg: 9999,
        stunDur: 99,
        isSkill: true,
        isRanged: true,
        source: "Arcane Bolt",
      });

      const hit = await p2.waitFor((m) => m.type === "pvp_hit");
      assert.equal(hit.source, "Arcane Bolt", "Out-of-range melee hit should have been dropped");
      assert.equal(hit.dmg, 340, "Damage should be clamped to MAX_PVP_HIT_DMG (340)");
      assert.equal(hit.stunDur, 1.8, "stunDur should be clamped to 1.8s");

      // 7. Round lost triggers round_over
      p2.send({ type: "round_lost", round: 1 });
      const roundOver = await p1.waitFor((m) => m.type === "round_over");
      assert.equal(roundOver.winnerSlot, 0);
      assert.equal(roundOver.reason, "ko");
    } finally {
      p1.close();
      p2.close();
    }
  });

  it("supports Co-op Boss Raid lobbies, downed sync without KO, boss relay, and raid victory", async () => {
    const p1 = await makeWsClient(wsUrl);
    const p2 = await makeWsClient(wsUrl);
    try {

      p1.send({
        type: "create_lobby",
        name: "Boss Raid Test",
        mode: "coop",
        coopBossId: "gauntlet",
        mapId: 1,
        heroName: "Aldric",
        heroClass: "gilded",
        appVersion: "v.1.5.0",
        loadout: ["radiant_cleave", "bastion_aegis", "valiant_charge", "divine_cataclysm"],
      });
      const joined1 = await p1.waitFor((m) => m.type === "lobby_joined");
      assert.equal(joined1.room.mode, "coop");
      assert.equal(joined1.room.coopBossId, "gauntlet");

      p2.send({
        type: "join_lobby",
        roomId: joined1.room.id,
        heroName: "Lyra",
        heroClass: "mage",
        appVersion: "v.1.5.0",
        loadout: ["arcane_bolt", "frost_nova", "mana_shield", "meteor_strike"],
      });
      await p2.waitFor((m) => m.type === "lobby_joined");

      p1.send({ type: "update_player", ready: true });
      p2.send({ type: "update_player", ready: true });
      await p1.waitFor((m) => m.type === "lobby_update" && m.room.players.every((p) => p.ready));

      p1.send({ type: "start_match" });
      const start1 = await p1.waitFor((m) => m.type === "match_start");
      const start2 = await p2.waitFor((m) => m.type === "match_start");
      assert.equal(start1.room.mode, "coop");
      assert.equal(start2.room.coopBossId, "gauntlet");

      // Downed player hp:0 in coop must NOT trigger round_over/match_over
      p2.send({ type: "pvp_sync", round: 1, x: 5, y: 5, hp: 0, isDowned: true });
      const downedSync = await p1.waitFor((m) => m.type === "pvp_sync" && m.isDowned === true);
      assert.equal(downedSync.hp, 0);

      // Boss sync & Guest hit relay
      p1.send({ type: "coop_boss_sync", bossId: "royal_goblin", bossIndex: 0, x: 10, y: 6, hp: 1800, maxHp: 1898 });
      const bossSync = await p2.waitFor((m) => m.type === "coop_boss_sync");
      assert.equal(bossSync.bossId, "royal_goblin");

      p2.send({ type: "coop_boss_hit", dmg: 120, isCrit: true, source: "Arcane Bolt" });
      const bossHit = await p1.waitFor((m) => m.type === "coop_boss_hit");
      assert.equal(bossHit.dmg, 120);

      // Revive relay & Raid victory
      p1.send({ type: "coop_revive_complete" });
      await p2.waitFor((m) => m.type === "coop_revive_complete");

      p1.send({ type: "coop_raid_over", victory: true, bossesCleared: 4, totalBosses: 4, elapsedSec: 95 });
      const over2 = await p2.waitFor((m) => m.type === "coop_raid_over");
      assert.equal(over2.victory, true);
      assert.equal(over2.bossesCleared, 4);
    } finally {
      p1.close();
      p2.close();
    }
  });

  it("pairs two searching players via quick_match and supports cancel_quick_match", async () => {
    const p1 = await makeWsClient(wsUrl);
    const p2 = await makeWsClient(wsUrl);
    try {
      p1.send({ type: "quick_match", mode: "hookwars", heroName: "HookerA", appVersion: "v.1.5.0.5" });
      const queued = await p1.waitFor((m) => m.type === "quick_match_queued");
      assert.equal(queued.mode, "hookwars");

      p1.send({ type: "cancel_quick_match" });
      const cancelled = await p1.waitFor((m) => m.type === "quick_match_cancelled");
      assert.equal(cancelled.type, "quick_match_cancelled");

      p1.send({ type: "quick_match", mode: "hookwars", heroName: "HookerA", hookTimeLimitMin: "kills5", appVersion: "v.1.5.0.5" });
      await p1.waitFor((m) => m.type === "quick_match_queued");

      p2.send({ type: "quick_match", mode: "hookwars", heroName: "HookerB", hookTimeLimitMin: "kills5", appVersion: "v.1.5.0.5" });
      const j1 = await p1.waitFor((m) => m.type === "lobby_joined");
      const j2 = await p2.waitFor((m) => m.type === "lobby_joined");
      assert.equal(j1.quickMatch, true);
      assert.equal(j2.quickMatch, true);
      assert.equal(j1.room.mode, "hookwars");
      assert.equal(j1.room.players.every((p) => p.ready), true);
      assert.ok(j1.room.autoStartSec > 0);
    } finally {
      p1.close();
      p2.close();
    }
  });
});
