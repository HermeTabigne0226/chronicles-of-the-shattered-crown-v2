import { drawSheetFrame } from "../core/assets.js";
import { getAimAngle } from "../gameplay/combat.js";
import { NPC_ENCOUNTERS } from "../data/data.js";
import { MAP_H, MAP_W, TILE } from "../gameplay/dungeon.js";
import {
  camera,
  canvas,
  ctx,
  getRarityInfo,
  getWeaponCategory,
  hookTouchAim,
  isMobileLayout,
  mobilePortraitCtx,
  mouse,
  portraitCtx,
  runtime,
  TILE_SIZE,
  touchAim,
} from "../core/state.js";
import { syncPvpIntroTimer } from "../pvp/pvp.js";
import { updateSimulation } from "../gameplay/world.js";
import { PROJ_SHEET_MAP, VFX_SHEET_META } from "./vfxMeta.js";

export const renderHooks = {
  updateCooldownUI: null,
  updateUI: null,
};

let cachedTorchGlow = null;
function getTorchGlowCanvas() {
  if (cachedTorchGlow) return cachedTorchGlow;
  const c = document.createElement("canvas");
  c.width = 92;
  c.height = 92;
  const gctx = c.getContext("2d");
  const grad = gctx.createRadialGradient(46, 46, 2, 46, 46, 46);
  grad.addColorStop(0, "rgba(251, 146, 60, 1)");
  grad.addColorStop(1, "rgba(251, 146, 60, 0)");
  gctx.fillStyle = grad;
  gctx.fillRect(0, 0, 92, 92);
  cachedTorchGlow = c;
  return c;
}

let cachedBossArenaTile = null;
function getBossArenaTileCanvas() {
  if (cachedBossArenaTile) return cachedBossArenaTile;
  const c = document.createElement("canvas");
  c.width = 16;
  c.height = 16;
  const g = c.getContext("2d");
  g.fillStyle = "#262e40";
  g.fillRect(0, 0, 16, 16);
  g.fillStyle = "#2c364b";
  g.fillRect(2, 2, 12, 12);
  g.fillStyle = "#242c3d";
  g.fillRect(4, 4, 8, 8);
  g.fillStyle = "#36425c";
  g.fillRect(1, 1, 14, 1);
  g.fillRect(1, 1, 1, 14);
  g.fillStyle = "#181e2b";
  g.fillRect(1, 14, 14, 1);
  g.fillRect(14, 1, 1, 14);
  g.fillStyle = "#10141f";
  g.fillRect(0, 0, 16, 1);
  g.fillRect(0, 0, 1, 16);
  g.fillStyle = "#4b5875";
  g.fillRect(2, 2, 1, 1);
  g.fillRect(13, 2, 1, 1);
  g.fillRect(2, 13, 1, 1);
  g.fillRect(13, 13, 1, 1);
  cachedBossArenaTile = c;
  return c;
}

let cachedStormGlow = null;
function getStormGlowCanvas() {
  if (cachedStormGlow) return cachedStormGlow;
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 128;
  const gctx = c.getContext("2d");
  const grad = gctx.createRadialGradient(64, 64, 6, 64, 64, 64);
  grad.addColorStop(0, "rgba(250, 204, 21, 0.16)");
  grad.addColorStop(0.75, "rgba(250, 204, 21, 0.08)");
  grad.addColorStop(1, "rgba(250, 204, 21, 0.02)");
  gctx.fillStyle = grad;
  gctx.fillRect(0, 0, 128, 128);
  cachedStormGlow = c;
  return c;
}

function drawGridVfxFrame(targetCtx, sheet, meta, frameIdx, dx, dy, dw, dh) {
  if (!sheet || !meta) return;
  const f = ((frameIdx % meta.frames) + meta.frames) % meta.frames;
  const col = f % meta.cols;
  const row = Math.floor(f / meta.cols);
  targetCtx.drawImage(sheet, col * meta.fw, row * meta.fh, meta.fw, meta.fh, dx, dy, dw, dh);
}

export function render(ts) {
  requestAnimationFrame(render);
  if (document.hidden) {
    runtime.lastFrameTime = 0;
    return;
  }
  if (!runtime.state || !runtime.state.level || !runtime.state.player) return;
  try {
    renderFrame(ts);
  } catch (err) {
    console.error("Frame error:", err);
  }
}

let camLookX = 0;
let camLookY = 0;
let perfFrames = 0;
let perfAccum = 0;
let lastCooldownUiTs = 0;
let lastMenuBgRenderTs = 0;

export function renderFrame(ts) {
  const s = runtime.state;
  const lvl = s.level;
  const assets = runtime.assets;
  const lowOrMobileGfx = isMobileLayout() || runtime.meta.settings?.graphicsQuality === "low";
  if (!runtime.lastFrameTime) runtime.lastFrameTime = ts;
  const rawDt = (ts - runtime.lastFrameTime) / 1000;
  runtime.lastFrameTime = ts;
  const dt = Math.min(0.05, Math.max(0, rawDt));

  if (rawDt > 0 && rawDt < 0.5) {
    perfFrames += 1;
    perfAccum += rawDt;
    if (perfAccum >= 0.45) {
      runtime.perfFps = Math.round(perfFrames / perfAccum);
      perfFrames = 0;
      perfAccum = 0;
      if (renderHooks.updatePerfHUD) renderHooks.updatePerfHUD();
    }
  }

  if (s.isPvp && (s.pvpIntroTimer || 0) > 0) {
    syncPvpIntroTimer(s);
  }
  const menuOpen = !document.getElementById("main-menu").hidden || !document.getElementById("loading-screen").hidden;
  const modalOpen = Boolean(document.querySelector("dialog[open]")) || menuOpen;
  const canSimulate = s.isPvp ? (!menuOpen && (!s.runEnded || s.pvpRoundEnded)) : (!modalOpen && runtime.isCanvasVisible && !document.hidden);
  if (canSimulate) {
    runtime.animTimer += dt;
    if (runtime.animTimer >= 0.095) {
      runtime.animFrame = (runtime.animFrame + 1) % 24;
      runtime.animTimer -= 0.095;
    }
    updateSimulation(dt);
    if (renderHooks.updateCooldownUI && (runtime.uiDirty || ts - lastCooldownUiTs >= 75)) {
      lastCooldownUiTs = ts;
      renderHooks.updateCooldownUI();
    }
    if (runtime.uiDirty && renderHooks.updateUI) renderHooks.updateUI();
  }

  // Skip heavy 60fps canvas redraws while Main Menu or Loading Screen covers the viewport
  if (menuOpen && !s.isPvp) {
    if (ts - lastMenuBgRenderTs < 500) return;
    lastMenuBgRenderTs = ts;
  }

  const getBossIntroBlend = () => {
    if (s.bossIntroTimer <= 0.65) {
      const t = Math.max(0, Math.min(1, s.bossIntroTimer / 0.65));
      return t * t * (3 - 2 * t); // Smooth ease-in-out return to Hero
    }
    return 1; // Center immediately on Boss when entering the Boss Chamber
  };

  let bossIntroBlend = 0;
  let viewW = MAP_W * TILE_SIZE;
  let viewH = MAP_H * TILE_SIZE;
  const resKey = runtime.meta?.settings?.resScale || (isTouchOnlyDevice() ? "balanced" : "native");
  const resScale = isMobileLayout() ? (resKey === "performance" ? 0.78 : resKey === "balanced" ? 0.9 : 1.0) : 1.0;
  if (isMobileLayout()) {
    const vw = window.innerWidth || 800;
    const vh = window.innerHeight || 360;
    viewH = 340;
    viewW = Math.max(420, Math.round(viewH * (vw / vh)));
    const physW = Math.max(1, Math.round(viewW * resScale));
    const physH = Math.max(1, Math.round(viewH * resScale));
    if (canvas.width !== physW || canvas.height !== physH) {
      canvas.width = physW;
      canvas.height = physH;
    }
    let focusX = s.player.x * TILE_SIZE;
    let focusY = s.player.y * TILE_SIZE;
    if (s.bossIntroTimer > 0) {
      const introBoss = (lvl.enemies || []).find((e) => e.isBoss && e.hp > 0);
      if (introBoss) {
        bossIntroBlend = getBossIntroBlend();
        focusX = focusX + (introBoss.x * TILE_SIZE - focusX) * bossIntroBlend;
        focusY = focusY + ((introBoss.y * TILE_SIZE + 28) - focusY) * bossIntroBlend;
      }
    } else if (s.camReveal) {
      const cr = s.camReveal;
      const elapsed = cr.duration - cr.timer;
      let blend = 1;
      if (elapsed < 0.5) blend = elapsed / 0.5;
      else if (cr.timer < 0.5) blend = Math.max(0, cr.timer / 0.5);
      focusX = focusX + (cr.targetX * TILE_SIZE - focusX) * blend;
      focusY = focusY + (cr.targetY * TILE_SIZE - focusY) * blend;
    } else if (!s.isPvp) {
      const targetLookX = s.player.vx ? Math.sign(s.player.vx) * 14 : (s.player.facingLeft ? -10 : 10);
      const targetLookY = s.player.vy ? Math.sign(s.player.vy) * 9 : 0;
      const lerpAmt = Math.min(1, dt * 4.5);
      camLookX += (targetLookX - camLookX) * lerpAmt;
      camLookY += (targetLookY - camLookY) * lerpAmt;
      focusX += camLookX;
      focusY += camLookY;
    }
    camera.x = focusX - viewW / 2;
    camera.y = focusY - viewH / 2;
  } else {
    const fullW = MAP_W * TILE_SIZE;
    const fullH = MAP_H * TILE_SIZE;
    viewW = fullW;
    viewH = fullH;
    if (canvas.width !== fullW || canvas.height !== fullH) {
      canvas.width = fullW;
      canvas.height = fullH;
    }
    let focusX = fullW / 2;
    let focusY = fullH / 2;
    if (s.bossIntroTimer > 0) {
      const introBoss = (lvl.enemies || []).find((e) => e.isBoss && e.hp > 0);
      if (introBoss) {
        bossIntroBlend = getBossIntroBlend();
        focusX = focusX + (introBoss.x * TILE_SIZE - focusX) * bossIntroBlend;
        focusY = focusY + ((introBoss.y * TILE_SIZE + 44) - focusY) * bossIntroBlend;
      }
    }
    camera.x = focusX - fullW / 2;
    camera.y = focusY - fullH / 2;
  }

  ctx.setTransform(resScale, 0, 0, resScale, 0, 0);
  ctx.imageSmoothingEnabled = false;
  const phaserWorld = Boolean(window.__phaserWorldActive);
  if (phaserWorld) {
    ctx.clearRect(0, 0, viewW, viewH);
  } else {
    ctx.fillStyle = "#06080d";
    ctx.fillRect(0, 0, viewW, viewH);
  }

  ctx.save();
  const baseZoom = runtime.cameraZoom || 1;
  const entryFrac = (s.floorEntryTimer || 0) > 0 ? Math.min(1, s.floorEntryTimer / (s.floorEntryMax || 0.85)) : 0;
  const fallbackBossZoom = !phaserWorld && bossIntroBlend > 0 ? (1 + (isMobileLayout() ? 0.16 : 0.36) * bossIntroBlend) : 1;
  const zoom = baseZoom * fallbackBossZoom * (1 + 0.13 * entryFrac * entryFrac);
  if (zoom !== 1) {
    ctx.translate(viewW / 2, viewH / 2);
    ctx.scale(zoom, zoom);
    ctx.translate(-viewW / 2, -viewH / 2);
  }
  ctx.translate(-Math.round(camera.x), -Math.round(camera.y));
  const shakeSetting = runtime.meta.settings?.screenShake;
  const shakeScale = (shakeSetting === false || shakeSetting === "off") ? 0 : shakeSetting === "low" ? 0.28 : 0.55;
  if (shakeScale > 0 && s.shake > 0.2) {
    const cappedShake = Math.min(7.5, s.shake);
    const sx = (Math.random() - 0.5) * cappedShake * 1.6 * shakeScale;
    const sy = (Math.random() - 0.5) * cappedShake * 1.6 * shakeScale;
    runtime.shakeOffset.x = sx;
    runtime.shakeOffset.y = sy;
    ctx.translate(sx, sy);
  } else {
    runtime.shakeOffset.x = 0;
    runtime.shakeOffset.y = 0;
  }

  let actTileKey = lvl.act?.tileSheet;
  if (lvl.act?.id === 4 || actTileKey === "act4_tiles") {
    const hc = s.player?.heroClass;
    actTileKey = hc === "mage" ? "act4_purple_arcane" : hc === "ranger" ? "act4_green_sylvan" : "act4_fire_knight";
  }
  const tilesImg = (actTileKey && assets[actTileKey]) || (lvl.act?.tileSheet && assets[lvl.act.tileSheet]) || assets.dungeon_tiles;
  const animFrame = runtime.animFrame;

  const minTX = Math.max(0, Math.floor(camera.x / TILE_SIZE) - 1);
  const maxTX = Math.min(MAP_W - 1, Math.ceil((camera.x + viewW) / TILE_SIZE) + 1);
  const minTY = Math.max(0, Math.floor(camera.y / TILE_SIZE) - 1);
  const maxTY = Math.min(MAP_H - 1, Math.ceil((camera.y + viewH) / TILE_SIZE) + 1);
  const viewMinX = camera.x - 64;
  const viewMaxX = camera.x + viewW + 64;
  const viewMinY = camera.y - 64;
  const viewMaxY = camera.y + viewH + 64;

  const pvpMapId = lvl.isPvp ? (lvl.pvpMap?.id ?? 0) : -1;

  // Distant void outposts (isolated ruined tiles with flickering torches outside walls for abyssal depth)
  if (!lvl.isPvp && Array.isArray(lvl.voidOutposts) && lvl.voidOutposts.length) {
    const outQuad = lvl.mirrorFloorTileIdx ?? lvl.act?.floorTileIdx ?? 0;
    const osX = (outQuad % 2) * 128;
    const osY = Math.floor(outQuad / 2) * 128;
    for (const vo of lvl.voidOutposts) {
      if (vo.x < minTX - 1 || vo.x > maxTX + 1 || vo.y < minTY - 1 || vo.y > maxTY + 1) continue;
      if (lvl.explored[vo.y]?.[vo.x]) continue;
      const pDist = Math.hypot(vo.x + 0.5 - s.player.x, vo.y + 0.5 - s.player.y);
      if (pDist > 12.5) continue;
      const dx = vo.x * TILE_SIZE;
      const dy = vo.y * TILE_SIZE;
      const distAlpha = pDist <= 8 ? 0.58 : Math.max(0.18, 0.58 * (1 - (pDist - 8) / 4.5));
      ctx.save();
      ctx.globalAlpha = distAlpha;
      // 3D Stone Pillar Shaft dropping down into the abyss beneath the platform
      const shaftX = dx + 3;
      const shaftW = TILE_SIZE - 6;
      const shaftY = dy + TILE_SIZE - 2;
      ctx.fillStyle = "#141926";
      ctx.fillRect(shaftX, shaftY, shaftW, 18);
      // Left lit 3D stone facet & right shaded facet
      ctx.fillStyle = "#222a3d";
      ctx.fillRect(shaftX, shaftY, Math.floor(shaftW * 0.62), 14);
      ctx.fillStyle = "#0d111a";
      ctx.fillRect(shaftX + Math.floor(shaftW * 0.62), shaftY, Math.ceil(shaftW * 0.38), 18);
      // Pixel mortar courses on the 3D pillar shaft
      ctx.fillStyle = "#090c12";
      ctx.fillRect(shaftX, shaftY + 5, shaftW, 2);
      ctx.fillRect(shaftX, shaftY + 11, shaftW, 2);
      ctx.fillRect(shaftX + 10, shaftY, 2, 5);
      ctx.fillRect(shaftX + 18, shaftY + 7, 2, 4);
      // Abyssal fade at the base of the pillar
      ctx.fillStyle = "rgba(6, 8, 13, 0.72)";
      ctx.fillRect(shaftX, shaftY + 12, shaftW, 4);
      ctx.fillStyle = "rgba(6, 8, 13, 0.94)";
      ctx.fillRect(shaftX, shaftY + 16, shaftW, 4);

      // Top 3D Platform Slab
      if (tilesImg) {
        ctx.drawImage(tilesImg, osX, osY, 128, 128, dx, dy, TILE_SIZE, TILE_SIZE);
      } else {
        ctx.fillStyle = "#1e2432";
        ctx.fillRect(dx, dy, TILE_SIZE, TILE_SIZE);
      }
      ctx.fillStyle = "rgba(6, 8, 13, 0.46)";
      ctx.fillRect(dx, dy, TILE_SIZE, TILE_SIZE);
      // Beveled 3D top rim & front lip on the stone slab
      ctx.fillStyle = "rgba(226, 232, 240, 0.16)";
      ctx.fillRect(dx, dy, TILE_SIZE, 2);
      ctx.fillRect(dx, dy, 2, TILE_SIZE);
      ctx.fillStyle = "rgba(0, 0, 0, 0.55)";
      ctx.fillRect(dx, dy + TILE_SIZE - 3, TILE_SIZE, 3);
      ctx.fillRect(dx + TILE_SIZE - 2, dy, 2, TILE_SIZE);

      // Torch shadow + sprite on the 3D pedestal
      ctx.fillStyle = "rgba(0, 0, 0, 0.5)";
      ctx.beginPath();
      ctx.ellipse(dx + TILE_SIZE * 0.5, dy + TILE_SIZE * 0.68, 6, 3, 0, 0, Math.PI * 2);
      ctx.fill();
      if (assets.torch_stand) {
        ctx.drawImage(assets.torch_stand, dx + 4, dy, TILE_SIZE - 8, TILE_SIZE - 8);
      }
      const glowAlpha = (0.18 + Math.sin(ts * 0.01 + (vo.phase || 0)) * 0.05) * (distAlpha / 0.58);
      ctx.globalAlpha = glowAlpha;
      ctx.drawImage(getTorchGlowCanvas(), dx - 30, dy - 34);
      ctx.restore();
    }
  }
  const PVP_TILE_THEMES = [
    { floorTint: "rgba(22, 101, 52, 0.34)", wallTint: "rgba(20, 83, 45, 0.44)", detailA: "rgba(74, 222, 128, 0.38)", detailB: "rgba(21, 128, 61, 0.52)", wallEdge: "rgba(74, 222, 128, 0.28)", ambient: "rgba(16, 185, 129, 0.07)" },
    { floorTint: "rgba(154, 52, 18, 0.36)", wallTint: "rgba(124, 45, 18, 0.48)", detailA: "rgba(251, 146, 60, 0.42)", detailB: "rgba(250, 204, 21, 0.32)", wallEdge: "rgba(251, 146, 60, 0.32)", ambient: "rgba(249, 115, 22, 0.08)" },
    { floorTint: "rgba(29, 78, 216, 0.32)", wallTint: "rgba(30, 58, 138, 0.48)", detailA: "rgba(56, 189, 248, 0.42)", detailB: "rgba(129, 140, 248, 0.38)", wallEdge: "rgba(56, 189, 248, 0.34)", ambient: "rgba(56, 189, 248, 0.08)" },
    { floorTint: "rgba(127, 29, 29, 0.36)", wallTint: "rgba(127, 29, 29, 0.5)", detailA: "rgba(248, 113, 113, 0.36)", detailB: "rgba(185, 28, 28, 0.5)", wallEdge: "rgba(248, 113, 113, 0.3)", ambient: "rgba(220, 38, 38, 0.08)" },
  ];
  const pvpTheme = pvpMapId >= 0 ? (PVP_TILE_THEMES[pvpMapId] || PVP_TILE_THEMES[0]) : null;

  for (let y = minTY; y <= maxTY; y++) {
    for (let x = minTX; x <= maxTX; x++) {
      if (!lvl.explored[y]?.[x]) continue;
      const isVis = lvl.visible[y][x];
      const tile = lvl.grid[y][x];
      const dx = x * TILE_SIZE;
      const dy = y * TILE_SIZE;

      if (!phaserWorld) {
        const bossRoom = lvl.isBossFloor && lvl.rooms?.length ? lvl.rooms[lvl.rooms.length - 1] : null;
        const isBossArenaFloor =
          Boolean(bossRoom) &&
          tile !== TILE.WALL &&
          x >= bossRoom.x &&
          x < bossRoom.x + bossRoom.w &&
          y >= bossRoom.y &&
          y < bossRoom.y + bossRoom.h;
        if (isBossArenaFloor) {
          ctx.drawImage(getBossArenaTileCanvas(), 0, 0, 16, 16, dx, dy, TILE_SIZE, TILE_SIZE);
        } else if (tilesImg) {
          const quad = tile === TILE.WALL ? 2 : (lvl.mirrorFloorTileIdx ?? lvl.act.floorTileIdx);
          const sx = (quad % 2) * 128;
          const sy = Math.floor(quad / 2) * 128;
          ctx.drawImage(tilesImg, sx, sy, 128, 128, dx, dy, TILE_SIZE, TILE_SIZE);
          if (tile === TILE.WALL) {
            ctx.fillStyle = lvl.act?.id === 4 ? "rgba(4, 6, 12, 0.45)" : "rgba(4, 6, 12, 0.34)";
            ctx.fillRect(dx, dy, TILE_SIZE, TILE_SIZE);
            ctx.fillStyle = "rgba(0, 0, 0, 0.42)";
            ctx.fillRect(dx, dy + TILE_SIZE - 3, TILE_SIZE, 3);
          } else if (lvl.act?.id === 4) {
            ctx.fillStyle = "rgba(8, 10, 18, 0.56)";
            ctx.fillRect(dx, dy, TILE_SIZE, TILE_SIZE);
          } else if (quad === 3) {
            ctx.fillStyle = "rgba(8, 10, 18, 0.16)";
            ctx.fillRect(dx, dy, TILE_SIZE, TILE_SIZE);
          }
        } else {
          ctx.fillStyle = tile === TILE.WALL ? "#121622" : "#2e3548";
          ctx.fillRect(dx, dy, TILE_SIZE, TILE_SIZE);
        }
      }

      if (pvpTheme) {
        ctx.fillStyle = tile === TILE.WALL ? pvpTheme.wallTint : pvpTheme.floorTint;
        ctx.fillRect(dx, dy, TILE_SIZE, TILE_SIZE);
        const h = (x * 37 + y * 73) & 15;
        if (tile === TILE.WALL) {
          ctx.fillStyle = pvpTheme.wallEdge;
          ctx.fillRect(dx + 1, dy + 1, TILE_SIZE - 2, 2);
          if (h < 5) {
            ctx.fillStyle = pvpTheme.detailA;
            ctx.fillRect(dx + 6 + h * 3, dy + 8, 3, 2);
          }
        } else {
          if (pvpMapId === 0) {
            // Goblin Catacombs: mossy stone specks & acid-green cracks
            if (h < 6) {
              ctx.fillStyle = pvpTheme.detailB;
              ctx.fillRect(dx + 4 + (h * 4) % 20, dy + 6 + (h * 5) % 18, 4, 3);
            }
            if (h === 1 || h === 7 || h === 12) {
              ctx.fillStyle = pvpTheme.detailA;
              ctx.fillRect(dx + 8 + h, dy + 14, 2, 2);
              ctx.fillRect(dx + 14, dy + 22, 3, 2);
            }
          } else if (pvpMapId === 1) {
            // Sunken Foundry: iron grate rivets & warm ember seams
            if (h % 3 === 0) {
              ctx.fillStyle = pvpTheme.detailA;
              ctx.fillRect(dx + 3, dy + 3, 2, 2);
              ctx.fillRect(dx + TILE_SIZE - 5, dy + TILE_SIZE - 5, 2, 2);
            }
            if (h === 2 || h === 9) {
              ctx.fillStyle = pvpTheme.detailB;
              ctx.fillRect(dx + 7, dy + 15, 10, 2);
            }
          } else if (pvpMapId === 2) {
            // Abyssal Sanctum: blueish arcane runes & starlight flecks
            if (h === 0 || h === 5 || h === 11) {
              ctx.fillStyle = pvpTheme.detailA;
              ctx.fillRect(dx + 12, dy + 12, 8, 1);
              ctx.fillRect(dx + 15, dy + 9, 2, 7);
            } else if (h < 8) {
              ctx.fillStyle = pvpTheme.detailB;
              ctx.fillRect(dx + 5 + h * 3, dy + 7 + (h * 3) % 16, 2, 2);
            }
          } else {
            // Crimson Courtyard: blood-stone cracks & crimson tile trim
            if (h % 4 === 0) {
              ctx.fillStyle = pvpTheme.detailB;
              ctx.fillRect(dx + 2, dy + TILE_SIZE - 2, TILE_SIZE - 4, 1);
            }
            if (h === 3 || h === 8 || h === 14) {
              ctx.fillStyle = pvpTheme.detailA;
              ctx.fillRect(dx + 9, dy + 10, 3, 2);
              ctx.fillRect(dx + 18, dy + 20, 2, 3);
            }
          }
        }
      }

      if (tile === TILE.WALL) {
        const floorN = y > 0 && lvl.grid[y - 1]?.[x] !== TILE.WALL;
        const floorS = y < MAP_H - 1 && lvl.grid[y + 1]?.[x] !== TILE.WALL;
        const floorW = x > 0 && lvl.grid[y]?.[x - 1] !== TILE.WALL;
        const floorE = x < MAP_W - 1 && lvl.grid[y]?.[x + 1] !== TILE.WALL;

        // Subtle tile-blended wall-to-floor outline & soft ambient occlusion
        if (floorS) {
          ctx.fillStyle = "rgba(0, 0, 0, 0.42)";
          ctx.fillRect(dx, dy + TILE_SIZE - 2, TILE_SIZE, 2);
          ctx.fillStyle = "rgba(0, 0, 0, 0.28)";
          ctx.fillRect(dx, dy + TILE_SIZE, TILE_SIZE, 4);
          ctx.fillStyle = "rgba(0, 0, 0, 0.12)";
          ctx.fillRect(dx, dy + TILE_SIZE + 4, TILE_SIZE, 4);
        }
        if (floorN) {
          ctx.fillStyle = "rgba(0, 0, 0, 0.34)";
          ctx.fillRect(dx, dy, TILE_SIZE, 2);
        }
        if (floorW) {
          ctx.fillStyle = "rgba(0, 0, 0, 0.28)";
          ctx.fillRect(dx - 2, dy, 3, TILE_SIZE);
        }
        if (floorE) {
          ctx.fillStyle = "rgba(0, 0, 0, 0.28)";
          ctx.fillRect(dx + TILE_SIZE - 1, dy, 3, TILE_SIZE);
        }
      }

      if (tile === TILE.STAIRS) {
        const stairsImg = lvl.act?.id === 4 ? (assets.exit_stairs_act4 || assets.exit_stairs) : (assets.exit_stairs || assets.exit_stairs_act4);
        if (stairsImg) {
          ctx.drawImage(stairsImg, dx, dy, TILE_SIZE, TILE_SIZE);
        } else {
          ctx.fillStyle = "#11151e";
          ctx.fillRect(dx + 2, dy + 2, TILE_SIZE - 4, TILE_SIZE - 4);
          ctx.strokeStyle = "#475569";
          ctx.lineWidth = 2;
          ctx.strokeRect(dx + 2, dy + 2, TILE_SIZE - 4, TILE_SIZE - 4);
          for (let st = 0; st < 5; st++) {
            const sy = dy + 4 + st * 5;
            const v = 148 - st * 22;
            ctx.fillStyle = `rgb(${v}, ${v + 4}, ${v + 10})`;
            ctx.fillRect(dx + 4, sy, TILE_SIZE - 8, 4);
            ctx.fillStyle = `rgb(${v + 24}, ${v + 28}, ${v + 34})`;
            ctx.fillRect(dx + 4, sy, TILE_SIZE - 8, 1);
          }
        }
        const stPulse = 0.55 + 0.45 * Math.sin(ts * 0.005);
        ctx.save();
        ctx.strokeStyle = `rgba(56, 189, 248, ${0.5 + 0.45 * stPulse})`;
        ctx.lineWidth = 2;
        ctx.strokeRect(dx + 1.5, dy + 1.5, TILE_SIZE - 3, TILE_SIZE - 3);
        ctx.restore();
      }

      if (!isVis) {
        ctx.fillStyle = "rgba(6, 8, 13, 0.65)";
        ctx.fillRect(dx, dy, TILE_SIZE, TILE_SIZE);
      }
    }
  }

  // PvP Arena Hazard Tiles (e.g., Sunken Foundry molten lava grates)
  if (Array.isArray(lvl.pvpHazards) && lvl.pvpHazards.length) {
    const pulse = 0.65 + 0.35 * Math.sin(ts * 0.005);
    for (const hz of lvl.pvpHazards) {
      if (!lvl.explored[hz.y]?.[hz.x]) continue;
      const hx = hz.x * TILE_SIZE;
      const hy = hz.y * TILE_SIZE;
      ctx.save();
      if (hz.kind === "lava_tile") {
        ctx.fillStyle = `rgba(194, 65, 12, ${0.42 + 0.18 * pulse})`;
        ctx.fillRect(hx + 2, hy + 2, TILE_SIZE - 4, TILE_SIZE - 4);
        ctx.fillStyle = `rgba(251, 146, 60, ${0.55 * pulse})`;
        ctx.fillRect(hx + 6, hy + 6, TILE_SIZE - 12, TILE_SIZE - 12);
        ctx.fillStyle = `rgba(253, 224, 71, ${0.55 * pulse})`;
        ctx.fillRect(hx + 9, hy + 12, 5, 3);
        ctx.fillRect(hx + 18, hy + 19, 6, 3);
        ctx.strokeStyle = "rgba(249, 115, 22, 0.78)";
        ctx.lineWidth = 1.5;
        ctx.strokeRect(hx + 2.5, hy + 2.5, TILE_SIZE - 5, TILE_SIZE - 5);
      }
      ctx.restore();
    }
  }

  // Floor Traps (invisible until stepped on; reveals on contact then fades away)
  if (Array.isArray(lvl.traps)) {
    for (const tr of lvl.traps) {
      if (!lvl.explored[tr.y]?.[tr.x]) continue;
      if ((tr.animTimer || 0) <= 0) continue;
      const tx = tr.x * TILE_SIZE;
      const ty = tr.y * TILE_SIZE;
      const dur = tr.animDur || 1.15;
      const prog = Math.max(0, Math.min(1, 1 - tr.animTimer / dur));
      const warning = prog < 0.14;
      const extended = prog >= 0.14 && prog < 0.80;
      const retracting = prog >= 0.80;
      ctx.save();
      if (tr.isPvpTrap) {
        ctx.globalAlpha = Math.max(0, Math.min(1, tr.animTimer / 0.4));
      }
      if (tr.kind === "poison_trap" || tr.kind === "fire_trap" || tr.kind === "lightning_trap") {
        const baseBg = tr.kind === "poison_trap" ? "#14532d" : tr.kind === "fire_trap" ? "#7c2d12" : "#1e1b4b";
        const glowCol = tr.kind === "poison_trap" ? "#4ade80" : tr.kind === "fire_trap" ? "#fb923c" : "#38bdf8";
        ctx.fillStyle = baseBg;
        ctx.fillRect(tx + 4, ty + 4, TILE_SIZE - 8, TILE_SIZE - 8);
        ctx.strokeStyle = glowCol;
        ctx.lineWidth = extended ? 2 : 1.2;
        ctx.strokeRect(tx + 4, ty + 4, TILE_SIZE - 8, TILE_SIZE - 8);
        if (tr.kind === "lightning_trap" && !warning) {
          ctx.beginPath();
          ctx.moveTo(tx + 8, ty + 7);
          ctx.lineTo(tx + 17, ty + 14);
          ctx.lineTo(tx + 13, ty + 17);
          ctx.lineTo(tx + 24, ty + 25);
          ctx.stroke();
        } else if (!warning) {
          ctx.fillStyle = glowCol;
          ctx.globalAlpha = extended ? 0.88 : 0.42;
          for (const [ox, oy] of [[10, 10], [21, 11], [11, 21], [20, 20]]) {
            ctx.beginPath();
            ctx.arc(tx + ox, ty + oy, extended ? 3.2 : 1.8, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      } else if (tr.kind === "void_vent") {
        ctx.fillStyle = "#2e1065";
        ctx.fillRect(tx + 4, ty + 4, TILE_SIZE - 8, TILE_SIZE - 8);
        if (warning) {
          ctx.strokeStyle = "#c084fc";
          ctx.lineWidth = 1.5;
          ctx.strokeRect(tx + 4, ty + 4, TILE_SIZE - 8, TILE_SIZE - 8);
        } else {
          ctx.fillStyle = extended ? "rgba(192, 132, 252, 0.9)" : "rgba(192, 132, 252, 0.45)";
          const tipH = extended ? 5 : 2;
          for (const [ox, oy] of [[9, 9], [20, 9], [9, 20], [20, 20]]) {
            ctx.beginPath();
            ctx.moveTo(tx + ox, ty + oy - tipH);
            ctx.lineTo(tx + ox + 3, ty + oy + 3);
            ctx.lineTo(tx + ox - 3, ty + oy + 3);
            ctx.closePath();
            ctx.fill();
          }
        }
      } else {
        const spriteKey = extended
          ? "spike_trap_extended"
          : retracting
            ? "spike_trap_retracting"
            : "spike_trap_warning";
        const trapImg = assets[spriteKey];
        if (trapImg) {
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(trapImg, tx, ty, TILE_SIZE, TILE_SIZE);
          if (extended && tr.bloodied) {
            ctx.globalAlpha = 0.85;
            ctx.fillStyle = "#dc2626";
            for (const [bx, by] of [[10, 4], [21, 4], [10, 15], [21, 15]]) {
              ctx.fillRect(tx + bx - 1, ty + by, 2, 3);
            }
          }
        } else {
          ctx.fillStyle = "#1e293b";
          ctx.fillRect(tx + 4, ty + 4, TILE_SIZE - 8, TILE_SIZE - 8);
        }
      }
      ctx.restore();
    }
  }

  // Props (Chests, Trial Chests, Shrines, Anvils, Doors, Breakables, Torches, Wells)
  const gfxQuality = runtime.meta.settings?.graphicsQuality || "high";
  if (gfxQuality !== "low" && Array.isArray(lvl.ambientProps) && lvl.ambientProps.length) {
    for (const ap of lvl.ambientProps) {
      const apx = ap.x * TILE_SIZE;
      const apy = ap.y * TILE_SIZE;
      if (apx < viewMinX || apx > viewMaxX || apy < viewMinY || apy > viewMaxY) continue;
      const tx = Math.floor(ap.x);
      const ty = Math.floor(ap.y);
      if (!lvl.visible[ty]?.[tx]) continue;
      const sheet = assets[ap.sheetKey];
      const meta = VFX_SHEET_META[ap.sheetKey];
      if (!sheet || !meta) continue;
      const frameIdx = (Math.floor(ts * (ap.fps || 12) / 1000) + (ap.offset || 0)) % meta.frames;
      const dw = ap.sizePx || 44;
      const dh = dw * (meta.fh / meta.fw);
      ctx.save();
      ctx.globalAlpha = ap.alpha ?? 0.65;
      drawGridVfxFrame(ctx, sheet, meta, frameIdx, ap.x * TILE_SIZE - dw / 2, ap.y * TILE_SIZE - dh * 0.72, dw, dh);
      ctx.restore();
    }
  }

  const phaserProps = Boolean(window.__phaserPropsActive);
  for (const pr of lvl.props) {
    if (!lvl.explored[pr.y]?.[pr.x]) continue;
    const px = pr.x * TILE_SIZE;
    const py = pr.y * TILE_SIZE;

    if (pr.kind === "shrine") {
      const col = pr.shrineId === "blood" ? "#ef4444" : pr.shrineId === "aegis" ? "#facc15" : "#38bdf8";
      const spriteKey = pr.used
        ? "shrine_depleted"
        : pr.shrineId === "blood"
          ? "shrine_blood"
          : pr.shrineId === "aegis"
            ? "shrine_aegis"
            : "shrine_magic";
      const img = assets[spriteKey];
      ctx.save();
      if (!pr.used) {
        ctx.fillStyle = col;
        ctx.globalAlpha = 0.24 + Math.sin(ts * 0.006) * 0.1;
        ctx.beginPath();
        ctx.arc(px + 16, py + 16, 17, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = pr.used ? 0.88 : 1;
      if (!phaserProps) {
        if (img) {
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(img, px - 2, py - 5, 36, 36);
        } else {
          ctx.fillStyle = "#475569";
          ctx.fillRect(px + 8, py + 12, 16, 14);
          ctx.fillStyle = pr.used ? "#64748b" : col;
          ctx.beginPath();
          ctx.arc(px + 16, py + 10, 5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      if (!pr.used) {
        ctx.globalAlpha = 1;
        ctx.font = "bold 8px sans-serif";
        ctx.textAlign = "center";
        ctx.fillStyle = col;
        ctx.fillText("SHRINE", px + 16, py - 4);
      }
      ctx.restore();
      continue;
    }

    if (pr.kind === "anvil") {
      ctx.save();
      const pulse = 0.18 + Math.sin(ts * 0.005) * 0.07;
      ctx.fillStyle = `rgba(251, 146, 60, ${pulse})`;
      ctx.beginPath();
      ctx.arc(px + 16, py + 18, 16, 0, Math.PI * 2);
      ctx.fill();
      if (!phaserProps) {
        if (assets.anvil_forge) {
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(assets.anvil_forge, px - 2, py - 4, 36, 36);
        } else {
          ctx.fillStyle = "#334155";
          ctx.fillRect(px + 7, py + 16, 18, 9);
          ctx.fillStyle = "#94a3b8";
          ctx.fillRect(px + 4, py + 11, 24, 6);
        }
      }
      ctx.fillStyle = "#fb923c";
      ctx.font = "bold 8px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("FORGE", px + 16, py - 4);
      ctx.restore();
      continue;
    }

    let img = null;
    if (pr.kind === "chest" || pr.kind === "trial_chest") img = pr.opened ? assets.chest_open : assets.chest_closed;
    else if (pr.kind === "door") img = pr.locked ? assets.door_locked : pr.opened ? assets.door_open : assets.door_closed;
    else if (pr.kind === "crate") img = pr.broken ? assets.crate_damaged : assets.crate_intact;
    else if (pr.kind === "barrel") img = pr.broken ? null : assets.barrel;
    else if (pr.kind === "urn") img = pr.broken ? null : assets.urn;
    else if (pr.kind === "torch") img = assets.torch_stand;
    else if (pr.kind === "well") img = assets.stone_well;

    if (img) {
      if (pr.kind === "well") {
        ctx.save();
        if (!pr.used) {
          const pulse = 0.22 + Math.sin(ts * 0.006 + pr.x) * 0.1;
          ctx.fillStyle = `rgba(56, 189, 248, ${pulse})`;
          ctx.beginPath();
          ctx.arc(px + 16, py + 18, 15, 0, Math.PI * 2);
          ctx.fill();
          ctx.drawImage(img, px + 2, py + 2, TILE_SIZE - 4, TILE_SIZE - 4);
          ctx.fillStyle = "#7dd3fc";
          ctx.font = "bold 8px sans-serif";
          ctx.textAlign = "center";
          ctx.fillText("WELL", px + 16, py - 2 + Math.sin(ts * 0.005) * 1.2);
        } else {
          ctx.globalAlpha = 0.52;
          ctx.drawImage(img, px + 2, py + 2, TILE_SIZE - 4, TILE_SIZE - 4);
        }
        ctx.restore();
      } else if (pr.kind === "door") ctx.drawImage(img, px, py, TILE_SIZE, TILE_SIZE);
      else if (pr.kind === "torch") {
        const wallN = lvl.grid[pr.y - 1]?.[pr.x] === TILE.WALL;
        const wallS = lvl.grid[pr.y + 1]?.[pr.x] === TILE.WALL;
        const wallW = lvl.grid[pr.y]?.[pr.x - 1] === TILE.WALL;
        const wallE = lvl.grid[pr.y]?.[pr.x + 1] === TILE.WALL;
        let tx = px + 2;
        let ty = py + 2;
        if (wallN) ty -= 17;
        else if (wallS) ty += 4;
        if (wallW) tx -= 9;
        else if (wallE) tx += 9;

        const cxTorch = tx + (TILE_SIZE - 4) * 0.5;
        const cyTorch = ty + (TILE_SIZE - 4) * 0.5;
        // Draw wall-mount iron bracket & depth shadow when mounted on/above a wall
        if (wallN || wallW || wallE) {
          ctx.save();
          // Cast depth shadow down the wall face
          ctx.fillStyle = "rgba(0, 0, 0, 0.48)";
          ctx.beginPath();
          ctx.ellipse(cxTorch, cyTorch + 12, 5.5, 3, 0, 0, Math.PI * 2);
          ctx.fill();
          // Iron mounting plate & sconce arm
          ctx.fillStyle = "#1e293b";
          ctx.fillRect(Math.round(cxTorch - 4), Math.round(cyTorch + 3), 8, 7);
          ctx.fillStyle = "#64748b";
          ctx.fillRect(Math.round(cxTorch - 3), Math.round(cyTorch + 4), 6, 2);
          ctx.fillStyle = "#334155";
          ctx.fillRect(Math.round(cxTorch - 1.5), Math.round(cyTorch + 1), 3, 6);
          ctx.restore();
        }
        if (!phaserProps) {
          ctx.drawImage(img, tx, ty, TILE_SIZE - 4, TILE_SIZE - 4);
        }
        if (lvl.visible[pr.y][pr.x]) {
          const flicker = 0.16 + Math.sin(ts * 0.012 + pr.x) * 0.045;
          ctx.save();
          ctx.globalAlpha = flicker;
          ctx.drawImage(getTorchGlowCanvas(), tx - 32, ty - 38);
          ctx.restore();
        }
      } else if (!phaserProps || (pr.kind !== "chest" && pr.kind !== "trial_chest")) {
        ctx.drawImage(img, px + 2, py + 2, TILE_SIZE - 4, TILE_SIZE - 4);
      }
    }
  }

  // Co-op Sanctum Shrines & Twin Rune Overload Seals
  if (s.isCoopRaid && Array.isArray(lvl.coopShrines)) {
    for (const sh of lvl.coopShrines) {
      const sx = sh.x * TILE_SIZE;
      const sy = sh.y * TILE_SIZE;
      const ready = (sh.cd || 0) <= 0;
      const pulse = ready ? 0.65 + 0.35 * Math.sin(ts * 0.006) : 0.25;
      ctx.save();
      ctx.fillStyle = ready ? (sh.side === "west" ? `rgba(74, 222, 128, ${0.22 * pulse})` : `rgba(251, 191, 36, ${0.22 * pulse})`) : "rgba(71, 85, 105, 0.22)";
      ctx.beginPath();
      ctx.arc(sx, sy, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = ready ? (sh.color || "#fbbf24") : "#64748b";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(sx, sy, 13, 0, Math.PI * 2);
      ctx.stroke();
      ctx.font = "bold 8px sans-serif";
      ctx.textAlign = "center";
      ctx.fillStyle = ready ? "#f8fafc" : "#94a3b8";
      ctx.fillText(ready ? (sh.side === "west" ? "HEAL" : "FURY") : `${Math.ceil(sh.cd)}s`, sx, sy - 18);
      ctx.restore();
    }
  }
  if (s.isCoopRaid && s.coopSeals?.active && Array.isArray(s.coopSeals.spots)) {
    const pulse = 0.65 + 0.35 * Math.sin(ts * 0.01);
    for (const spot of s.coopSeals.spots) {
      const rx = spot.x * TILE_SIZE;
      const ry = spot.y * TILE_SIZE;
      ctx.save();
      ctx.strokeStyle = `rgba(56, 189, 248, ${pulse})`;
      ctx.lineWidth = 2.5;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.arc(rx, ry, 24, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = "rgba(56, 189, 248, 0.18)";
      ctx.beginPath();
      ctx.arc(rx, ry, 20, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = "bold 8px sans-serif";
      ctx.textAlign = "center";
      ctx.fillStyle = "#bae6fd";
      ctx.fillText("RUNE SEAL", rx, ry - 26);
      ctx.restore();
    }
  }

  // Hook Wars 2.5D Warcraft-Style Elevated Grass Banks, Cliff Shore, Sunken River & Meat Hook Sprites
  if (s.isHookWars && Array.isArray(lvl.hookRiverX)) {
    const r0 = lvl.rooms?.[0];
    const hmCfg = lvl.hookMapCfg || {};
    const riverColors = hmCfg.riverColors || ["rgba(12, 74, 110, 0.94)", "rgba(2, 132, 199, 0.88)", "rgba(12, 74, 110, 0.94)"];
    const rippleColor = hmCfg.rippleColor || "rgba(224, 242, 254, 0.42)";
    const bankColor = hmCfg.bankColor || "#334155";
    const pillarTop = hmCfg.pillarTop || "#475569";
    const pillarSide = hmCfg.pillarSide || "#1e293b";
    const pillarStroke = hmCfg.pillarStroke || "#94a3b8";

    if (r0) {
      const riverLeft = lvl.hookRiverX[0];
      const riverRight = lvl.hookRiverX[lvl.hookRiverX.length - 1];
      const padTop = 12;
      const padBottom = 14;
      const originPxX = r0.x * TILE_SIZE;
      const originPxY = r0.y * TILE_SIZE - padTop;
      const cacheKey = `${r0.x},${r0.y},${r0.w},${r0.h},${hmCfg.id || "river"}`;
      if (typeof document !== "undefined" && (!lvl._hwStaticCanvas || lvl._hwStaticKey !== cacheKey)) {
        const off = document.createElement("canvas");
        off.width = r0.w * TILE_SIZE;
        off.height = r0.h * TILE_SIZE + padTop + padBottom;
        const octx = off.getContext("2d");
        if (octx) {
          for (let ty = r0.y; ty < r0.y + r0.h; ty++) {
            for (let tx = r0.x; tx < r0.x + r0.w; tx++) {
              const tile = lvl.grid[ty]?.[tx];
              const px = (tx - r0.x) * TILE_SIZE;
              const py = (ty - r0.y) * TILE_SIZE + padTop;
              if (tile === TILE.FLOOR) {
                const isShore = tx === riverLeft - 1 || tx === riverRight + 1;
                octx.fillStyle = isShore
                  ? ((tx + ty) % 2 === 0 ? "rgba(168, 108, 48, 0.84)" : "rgba(146, 90, 38, 0.84)")
                  : hmCfg.id === "lava"
                    ? ((tx + ty) % 2 === 0 ? "rgba(68, 64, 60, 0.72)" : "rgba(41, 37, 36, 0.72)")
                    : hmCfg.id === "void"
                      ? ((tx + ty) % 2 === 0 ? "rgba(49, 46, 129, 0.62)" : "rgba(30, 27, 75, 0.62)")
                      : ((tx + ty) % 2 === 0 ? "rgba(38, 152, 42, 0.68)" : "rgba(29, 128, 34, 0.68)");
                octx.fillRect(px, py, TILE_SIZE, TILE_SIZE);
                if (!isShore && ((tx * 17 + ty * 31) % 4 === 0)) {
                  octx.fillStyle = hmCfg.id === "lava" ? "rgba(251, 146, 60, 0.22)" : hmCfg.id === "void" ? "rgba(192, 132, 252, 0.22)" : "rgba(134, 239, 172, 0.28)";
                  octx.fillRect(px + 6, py + 7, 4, 2);
                  octx.fillRect(px + 20, py + 21, 3, 2);
                }
                if (tx === riverLeft - 1) {
                  octx.fillStyle = "rgba(253, 230, 138, 0.28)";
                  octx.fillRect(px + TILE_SIZE - 4, py, 4, TILE_SIZE);
                } else if (tx === riverRight + 1) {
                  octx.fillStyle = "rgba(253, 230, 138, 0.28)";
                  octx.fillRect(px, py, 4, TILE_SIZE);
                }
              } else if (tile === TILE.WALL && tx !== riverLeft && tx !== riverRight) {
                octx.fillStyle = "rgba(0, 0, 0, 0.36)";
                octx.fillRect(px + 4, py + 6, TILE_SIZE, TILE_SIZE);
                octx.fillStyle = pillarSide;
                octx.fillRect(px, py + 8, TILE_SIZE, TILE_SIZE - 8);
                octx.fillStyle = pillarTop;
                octx.fillRect(px, py - 6, TILE_SIZE, TILE_SIZE - 4);
                octx.strokeStyle = pillarStroke;
                octx.lineWidth = 1.5;
                octx.strokeRect(px + 1, py - 5, TILE_SIZE - 2, TILE_SIZE - 6);
              }
            }
          }
          const orx = (riverLeft - r0.x) * TILE_SIZE;
          const orw = lvl.hookRiverX.length * TILE_SIZE;
          const ory = padTop;
          const orh = r0.h * TILE_SIZE;
          const grad = octx.createLinearGradient(orx, ory, orx + orw, ory);
          grad.addColorStop(0, riverColors[0]);
          grad.addColorStop(0.5, riverColors[1]);
          grad.addColorStop(1, riverColors[2]);
          octx.fillStyle = grad;
          octx.fillRect(orx, ory, orw, orh);
          octx.fillStyle = bankColor;
          octx.fillRect(orx, ory, 7, orh);
          octx.fillRect(orx + orw - 7, ory, 7, orh);
          octx.fillStyle = "rgba(2, 6, 23, 0.42)";
          octx.fillRect(orx + 7, ory, 10, orh);
          octx.fillRect(orx + orw - 17, ory, 10, orh);
          octx.fillStyle = bankColor;
          octx.fillRect(0, padTop - 10, r0.w * TILE_SIZE, 10);
          octx.fillStyle = pillarSide;
          octx.fillRect(0, padTop + orh, r0.w * TILE_SIZE, 12);
          octx.fillStyle = "rgba(0, 0, 0, 0.35)";
          octx.fillRect(0, padTop, r0.w * TILE_SIZE, 6);
          lvl._hwStaticCanvas = off;
          lvl._hwStaticKey = cacheKey;
        }
      }

      if (lvl._hwStaticCanvas) {
        ctx.drawImage(lvl._hwStaticCanvas, originPxX, originPxY);
      }

      // 2. Flowing water/lava/void ripples (single batched path stroke)
      const rx = riverLeft * TILE_SIZE;
      const rw = lvl.hookRiverX.length * TILE_SIZE;
      const ry = r0.y * TILE_SIZE;
      const rh = r0.h * TILE_SIZE;
      const rippleStep = lowOrMobileGfx ? 46 : 34;
      const flowY = (ts * 0.045) % rippleStep;
      ctx.save();
      ctx.strokeStyle = rippleColor;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      for (let wy = ry + flowY; wy < ry + rh - 8; wy += rippleStep) {
        ctx.moveTo(rx + 12, wy);
        ctx.quadraticCurveTo(rx + rw * 0.5, wy + 6, rx + rw - 12, wy);
      }
      ctx.stroke();
      ctx.restore();
    }

    // Crystal Ricochet Bumpers (Abyssal Void Rift)
    if (Array.isArray(lvl.hookBumpers) && lvl.hookBumpers.length > 0) {
      const pulse = 0.5 + 0.5 * Math.sin(ts * 0.006);
      for (const bmp of lvl.hookBumpers) {
        const bx = (bmp.x + 0.5) * TILE_SIZE;
        const by = (bmp.y + 0.5) * TILE_SIZE;
        ctx.save();
        ctx.fillStyle = "rgba(0, 0, 0, 0.4)";
        ctx.beginPath();
        ctx.ellipse(bx, by + 10, 14, 7, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = `rgba(192, 132, 252, ${(0.55 + pulse * 0.35).toFixed(2)})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(bx, by, 14 + pulse * 2.5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = "#7e22ce";
        ctx.beginPath();
        ctx.moveTo(bx, by - 13);
        ctx.lineTo(bx + 11, by);
        ctx.lineTo(bx, by + 13);
        ctx.lineTo(bx - 11, by);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = "#e9d5ff";
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.restore();
      }
    }

    // Destructible Cover Crates
    if (Array.isArray(lvl.hookCrates)) {
      for (const c of lvl.hookCrates) {
        if (c.broken) continue;
        const cxPx = c.x * TILE_SIZE + 4;
        const cyPx = c.y * TILE_SIZE + 4;
        const cw = TILE_SIZE - 8;
        ctx.save();
        ctx.fillStyle = "rgba(0,0,0,0.34)";
        ctx.fillRect(cxPx + 2, cyPx + cw - 2, cw, 6);
        ctx.fillStyle = "#92400e";
        ctx.fillRect(cxPx, cyPx - 4, cw, cw);
        ctx.fillStyle = "#b45309";
        ctx.fillRect(cxPx + 2, cyPx - 2, cw - 4, cw - 8);
        ctx.strokeStyle = "#451a03";
        ctx.lineWidth = 2;
        ctx.strokeRect(cxPx, cyPx - 4, cw, cw);
        ctx.beginPath();
        ctx.moveTo(cxPx + 3, cyPx - 1);
        ctx.lineTo(cxPx + cw - 3, cyPx + cw - 7);
        ctx.moveTo(cxPx + cw - 3, cyPx - 1);
        ctx.lineTo(cxPx + 3, cyPx + cw - 7);
        ctx.stroke();
        ctx.restore();
      }
    }

    // Center River Runes (spawned or being reeled in)
    const renderRunes = [
      ...(Array.isArray(s.hookWarsRunes) && s.hookWarsRunes.length ? s.hookWarsRunes : s.hookWarsRune ? [s.hookWarsRune] : []),
      ...(s.hookWarsHooks || []).map((h) => h.latchedRune).filter(Boolean),
    ];
    for (const activeRune of renderRunes) {
      const rx = activeRune.x * TILE_SIZE;
      const ry = activeRune.y * TILE_SIZE - 4 + Math.sin(ts * 0.006) * 3;
      const rc = activeRune.color || "#38bdf8";
      const runeImg = activeRune.assetKey ? assets[activeRune.assetKey] : null;
      ctx.save();
      ctx.fillStyle = "rgba(15, 23, 42, 0.72)";
      ctx.beginPath();
      ctx.ellipse(rx, activeRune.y * TILE_SIZE + 6, 13, 6, 0, 0, Math.PI * 2);
      ctx.fill();
      if (runeImg && (runeImg.naturalWidth || runeImg.width)) {
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(runeImg, rx - 15, ry - 15, 30, 30);
      } else {
        ctx.fillStyle = rc;
        if (!lowOrMobileGfx) {
          ctx.shadowColor = rc;
          ctx.shadowBlur = 12;
        }
        ctx.beginPath();
        ctx.arc(rx, ry, 8, 0, Math.PI * 2);
        ctx.fill();
        if (!lowOrMobileGfx) ctx.shadowBlur = 0;
      }
      ctx.fillStyle = "#f8fafc";
      ctx.font = "bold 9px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(activeRune.name || "RUNE", rx, ry - 16);
      ctx.restore();
    }

    // Hook Aim Trajectory & Landing Highlight Indicator (Hold-to-Aim on Mobile, Subtle Guide on Desktop)
    const isHoldAiming = Boolean(hookTouchAim.active);
    const showAimGuide = !s.hookWarsInFlight && s.player && s.player.hp > 0 && (isHoldAiming || (!isMobileLayout() && Number.isFinite(s.player.aimAngle)));
    if (showAimGuide) {
      const p = s.player;
      const baseAng = isHoldAiming ? hookTouchAim.angle : p.aimAngle;
      const maxDistTiles = s.hookWarsBuff === "long" ? 21.5 : 16.5;
      const guideAngles = s.hookWarsBuff === "double" ? [baseAng - 0.12, baseAng + 0.12] : [baseAng];
      const buffColorRgb =
        s.hookWarsBuff === "crimson"
          ? "244, 63, 94"
          : s.hookWarsBuff === "haste"
            ? "56, 189, 248"
            : s.hookWarsBuff === "long"
              ? "168, 85, 247"
              : s.hookWarsBuff === "double"
                ? "250, 204, 21"
                : s.hookWarsBuff === "frost"
                  ? "103, 232, 249"
                  : "250, 204, 21";

      const traceHookRay = (startAngle) => {
        const pts = [{ x: p.x, y: p.y }];
        let segStartX = p.x;
        let segStartY = p.y;
        let curAng = startAngle;
        let segDist = 0;
        let segMax = maxDistTiles;
        let bounced = false;
        let hitKind = "max";
        let endX = p.x;
        let endY = p.y;
        const step = 0.25;
        for (let iter = 0; iter < 160; iter++) {
          segDist += step;
          const hx = segStartX + Math.cos(curAng) * segDist;
          const hy = segStartY + Math.sin(curAng) * segDist;
          endX = hx;
          endY = hy;

          const aimRunes = Array.isArray(s.hookWarsRunes) && s.hookWarsRunes.length ? s.hookWarsRunes : s.hookWarsRune ? [s.hookWarsRune] : [];
          const hitRune = aimRunes.find((r) => Math.hypot(hx - r.x, hy - r.y) <= 0.85);
          if (hitRune) {
            hitKind = "rune";
            endX = hitRune.x;
            endY = hitRune.y;
            break;
          }
          let hitCrate = false;
          if (Array.isArray(lvl.hookCrates) && segDist > 1.1) {
            for (const c of lvl.hookCrates) {
              if (!c.broken && Math.hypot(hx - (c.x + 0.5), hy - (c.y + 0.5)) <= 0.72) {
                hitCrate = true;
                endX = c.x + 0.5;
                endY = c.y + 0.5;
                break;
              }
            }
          }
          if (hitCrate) {
            hitKind = "crate";
            break;
          }
          let bouncedNow = false;
          if (!bounced && segDist > 1.0 && Array.isArray(lvl.hookBumpers)) {
            for (const bmp of lvl.hookBumpers) {
              const bx = bmp.x + 0.5;
              const by = bmp.y + 0.5;
              if (Math.hypot(hx - bx, hy - by) <= (bmp.r || 0.72)) {
                const nx = hx - bx;
                const ny = hy - by;
                const nLen = Math.hypot(nx, ny) || 1;
                const ux = nx / nLen;
                const uy = ny / nLen;
                const vx = Math.cos(curAng);
                const vy = Math.sin(curAng);
                const dot = vx * ux + vy * uy;
                pts.push({ x: hx, y: hy });
                curAng = Math.atan2(vy - 2 * dot * uy, vx - 2 * dot * ux);
                segStartX = hx;
                segStartY = hy;
                segDist = 0;
                segMax = Math.max(6, segMax * 0.65);
                bounced = true;
                bouncedNow = true;
                break;
              }
            }
          }
          if (bouncedNow) continue;
          const opp = s.pvpOpponent;
          if (opp && opp.hp > 0 && Math.hypot(hx - opp.x, hy - opp.y) <= 0.85) {
            hitKind = "enemy";
            endX = opp.x;
            endY = opp.y;
            break;
          }
          if (segDist >= segMax) break;
        }
        pts.push({ x: endX, y: endY });
        return { pts, endX, endY, hitKind };
      };

      ctx.save();
      if (isHoldAiming) {
        const pulse = 0.5 + 0.5 * Math.sin(ts * 0.012);
        const isCancelAim = Boolean(hookTouchAim.cancelled);
        for (const ga of guideAngles) {
          const ray = traceHookRay(ga);
          const hitRgb = isCancelAim
            ? "239, 68, 68"
            : ray.hitKind === "enemy"
              ? "244, 63, 94"
              : ray.hitKind === "rune"
                ? "56, 189, 248"
                : ray.hitKind === "crate"
                  ? "251, 191, 36"
                  : buffColorRgb;

          // 1. Translucent Skillshot Corridor
          ctx.strokeStyle = `rgba(${hitRgb}, ${(0.18 + pulse * 0.08).toFixed(2)})`;
          ctx.lineWidth = 18;
          ctx.lineCap = "round";
          ctx.lineJoin = "round";
          ctx.setLineDash([]);
          ctx.beginPath();
          ctx.moveTo(ray.pts[0].x * TILE_SIZE, ray.pts[0].y * TILE_SIZE - 4);
          for (let pi = 1; pi < ray.pts.length; pi++) {
            ctx.lineTo(ray.pts[pi].x * TILE_SIZE, ray.pts[pi].y * TILE_SIZE - 4);
          }
          ctx.stroke();

          // 2. Crisp Center Trajectory Line
          ctx.strokeStyle = `rgba(${hitRgb}, 0.92)`;
          ctx.lineWidth = 2.4;
          ctx.setLineDash([7, 6]);
          ctx.lineDashOffset = -(ts * 0.04) % 13;
          ctx.beginPath();
          ctx.moveTo(ray.pts[0].x * TILE_SIZE, ray.pts[0].y * TILE_SIZE - 4);
          for (let pi = 1; pi < ray.pts.length; pi++) {
            ctx.lineTo(ray.pts[pi].x * TILE_SIZE, ray.pts[pi].y * TILE_SIZE - 4);
          }
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.lineDashOffset = 0;

          // 3. Landing Point Highlight Reticle
          const lx = ray.endX * TILE_SIZE;
          const ly = ray.endY * TILE_SIZE - 4;
          const reticleRad = (ray.hitKind === "enemy" ? 18 : 14) + pulse * 3;
          ctx.fillStyle = `rgba(${hitRgb}, ${(0.22 + pulse * 0.14).toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(lx, ly, reticleRad, 0, Math.PI * 2);
          ctx.fill();

          ctx.strokeStyle = `rgba(${hitRgb}, 0.98)`;
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.arc(lx, ly, reticleRad, 0, Math.PI * 2);
          ctx.stroke();

          // Crosshair ticks
          const tickIn = reticleRad - 5;
          const tickOut = reticleRad + 5;
          ctx.beginPath();
          ctx.moveTo(lx - tickOut, ly); ctx.lineTo(lx - tickIn, ly);
          ctx.moveTo(lx + tickIn, ly); ctx.lineTo(lx + tickOut, ly);
          ctx.moveTo(lx, ly - tickOut); ctx.lineTo(lx, ly - tickIn);
          ctx.moveTo(lx, ly + tickIn); ctx.lineTo(lx, ly + tickOut);
          ctx.stroke();

          if (isCancelAim || ray.hitKind !== "max") {
            const tag = isCancelAim ? "CANCEL" : ray.hitKind === "enemy" ? "LOCKED!" : ray.hitKind === "rune" ? "RUNE" : "BLOCKED";
            ctx.fillStyle = isCancelAim ? "#fecdd3" : "#ffffff";
            ctx.font = "bold 9px sans-serif";
            ctx.textAlign = "center";
            ctx.fillText(tag, lx, ly - reticleRad - 7);
          }
        }
      } else {
        const guideLen = maxDistTiles * TILE_SIZE;
        const gx0 = p.x * TILE_SIZE;
        const gy0 = p.y * TILE_SIZE - 4;
        ctx.strokeStyle = `rgba(${buffColorRgb}, ${s.hookWarsBuff ? "0.36" : "0.22"})`;
        ctx.lineWidth = 1.6;
        ctx.setLineDash([6, 8]);
        for (const ga of guideAngles) {
          ctx.beginPath();
          ctx.moveTo(gx0, gy0);
          ctx.lineTo(gx0 + Math.cos(ga) * guideLen, gy0 + Math.sin(ga) * guideLen);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    const drawHookStrip = (img, px, py, sizeW, sizeH, rot, frameIdx = 0) => {
      if (!img) return false;
      const iw = img.naturalWidth || img.width || 0;
      const ih = img.naturalHeight || img.height || 0;
      if (!iw || !ih) return false;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(rot);
      if (iw >= ih * 2) {
        const frames = Math.max(1, Math.floor(iw / ih));
        const f = ((frameIdx % frames) + frames) % frames;
        ctx.drawImage(img, f * ih, 0, ih, ih, -sizeW * 0.5, -sizeH * 0.5, sizeW, sizeH);
      } else {
        ctx.drawImage(img, -sizeW * 0.5, -sizeH * 0.5, sizeW, sizeH);
      }
      ctx.restore();
      return true;
    };

    const hookAnimIdx = Math.floor(ts * 0.016);
    for (const hk of s.hookWarsHooks || []) {
      const ox = (Number.isFinite(hk.originX) ? hk.originX : hk.startX) * TILE_SIZE;
      const oy = (Number.isFinite(hk.originY) ? hk.originY : hk.startY) * TILE_SIZE - 8;
      const sx = hk.startX * TILE_SIZE;
      const sy = hk.startY * TILE_SIZE - 8;
      const ex = hk.x * TILE_SIZE;
      const ey = hk.y * TILE_SIZE - 8;
      const chainPts = hk.bouncePoint
        ? [
            { x: ox, y: oy },
            { x: hk.bouncePoint.x * TILE_SIZE, y: hk.bouncePoint.y * TILE_SIZE - 8 },
            { x: ex, y: ey },
          ]
        : [
            { x: sx, y: sy },
            { x: ex, y: ey },
          ];

      // 2.5D aerial shadow cast onto grass/water below the flying hook
      ctx.save();
      ctx.strokeStyle = "rgba(0, 0, 0, 0.34)";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(chainPts[0].x, chainPts[0].y + 14);
      for (let pi = 1; pi < chainPts.length; pi++) {
        ctx.lineTo(chainPts[pi].x, chainPts[pi].y + 14);
      }
      ctx.stroke();
      ctx.restore();

      const chainImg = assets.reaver_hook_chain;
      if (chainImg && (chainImg.naturalWidth || chainImg.width)) {
        const segStep = 13;
        for (let pi = 0; pi < chainPts.length - 1; pi++) {
          const p0 = chainPts[pi];
          const p1 = chainPts[pi + 1];
          const segLen = Math.hypot(p1.x - p0.x, p1.y - p0.y);
          const segAng = Math.atan2(p1.y - p0.y, p1.x - p0.x);
          const steps = Math.max(1, Math.floor(segLen / segStep));
          for (let st = 1; st < steps; st++) {
            const t = st / steps;
            drawHookStrip(chainImg, p0.x + (p1.x - p0.x) * t, p0.y + (p1.y - p0.y) * t, 16, 9, segAng, 0);
          }
        }
      } else {
        ctx.save();
        ctx.strokeStyle = hk.latched ? "#f43f5e" : hk.frost ? "#67e8f9" : "#cbd5e1";
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.moveTo(chainPts[0].x, chainPts[0].y);
        for (let pi = 1; pi < chainPts.length; pi++) {
          ctx.lineTo(chainPts[pi].x, chainPts[pi].y);
        }
        ctx.stroke();
        ctx.restore();
      }
      if (!hk.travelSprite) {
        hk.travelSprite = Math.random() < 0.5 ? "reaver_hook_spin" : "reaver_hook_clamp";
      }
      const headImg = hk.latched
        ? (assets.reaver_hook_clamp || assets.reaver_hook_head)
        : (assets[hk.travelSprite] || assets.reaver_hook_spin || assets.reaver_hook_clamp || assets.reaver_hook_head);
      if (hk.latched && assets.reaver_hook_latch) {
        drawHookStrip(assets.reaver_hook_latch, ex, ey, 34, 34, hk.angle, hookAnimIdx);
      }
      if (!drawHookStrip(headImg, ex, ey, 28, 28, hk.angle, hookAnimIdx)) {
        ctx.save();
        ctx.fillStyle = hk.latched ? "#f43f5e" : "#facc15";
        ctx.beginPath();
        ctx.arc(ex, ey, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
  }

  // PvP Arena Power-Up Vials (color-coded glass flasks with floating buff label)
  if (s.isPvp && Array.isArray(s.pvpPowerups)) {
    for (const pu of s.pvpPowerups) {
      const vx = (pu.x + 0.5) * TILE_SIZE;
      const vy = (pu.y + 0.5) * TILE_SIZE;
      const bob = Math.sin(ts * 0.0055 + pu.id) * 2.5;
      const inSight = Boolean(lvl.visible[pu.y]?.[pu.x]);
      ctx.save();
      ctx.globalAlpha = inSight ? 1 : 0.58;
      ctx.fillStyle = pu.glow || "rgba(250, 204, 21, 0.32)";
      ctx.beginPath();
      ctx.ellipse(vx, vy + 8, 13, 6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = pu.color;
      ctx.lineWidth = 1.5;
      ctx.globalAlpha = (inSight ? 1 : 0.58) * (0.65 + Math.sin(ts * 0.008 + pu.id) * 0.25);
      ctx.beginPath();
      ctx.arc(vx, vy + bob, 14, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = inSight ? 1 : 0.58;

      // Pixel-style potion vial silhouette with dynamic color
      const fy = vy + bob;
      ctx.fillStyle = "#b45309";
      ctx.fillRect(vx - 2.5, fy - 11, 5, 3);
      ctx.fillStyle = "rgba(226, 232, 240, 0.9)";
      ctx.fillRect(vx - 3.5, fy - 8, 7, 3);
      ctx.fillStyle = "rgba(15, 23, 42, 0.85)";
      ctx.strokeStyle = "#cbd5e1";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(vx, fy + 2, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = pu.color;
      ctx.beginPath();
      ctx.arc(vx, fy + 2.5, 5.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(vx - 2, fy - 5, 4, 4);

      ctx.fillStyle = "rgba(255, 255, 255, 0.72)";
      ctx.fillRect(vx - 4, fy - 1, 2, 4);

      ctx.font = "bold 9px sans-serif";
      ctx.textAlign = "center";
      ctx.lineWidth = 3;
      ctx.strokeStyle = "#090b10";
      const lbl = pu.label || pu.name || "BUFF";
      ctx.strokeText(lbl, vx, fy - 15);
      ctx.fillStyle = pu.color;
      ctx.fillText(lbl, vx, fy - 15);
      ctx.restore();
    }
  }

  // Shops
  if (Array.isArray(lvl.shops)) {
    const nonBossLeft = lvl.enemies.filter((e) => !e.isBoss && !e.isClone).length;
    const isShopOpen = nonBossLeft === 0;
    for (const shop of lvl.shops) {
      if (!lvl.explored[shop.y]?.[shop.x]) continue;
      const isVis = Boolean(lvl.visible[shop.y]?.[shop.x]);
      const sx = shop.x * TILE_SIZE;
      const sy = shop.y * TILE_SIZE;
      ctx.save();
      ctx.globalAlpha = isVis ? 1 : 0.6;
      ctx.fillStyle = "rgba(250, 204, 21, 0.18)";
      ctx.beginPath();
      ctx.arc(sx + TILE_SIZE / 2, sy + TILE_SIZE / 2, 16, 0, Math.PI * 2);
      ctx.fill();
      if (assets.pirate_idle) drawSheetFrame(ctx, assets.pirate_idle, animFrame, sx - 2, sy - 6, TILE_SIZE + 4, TILE_SIZE + 4);
      ctx.fillStyle = "#78350f";
      ctx.fillRect(sx + 3, sy + TILE_SIZE - 8, TILE_SIZE - 6, 6);
      ctx.strokeStyle = "#facc15";
      ctx.lineWidth = 1;
      ctx.strokeRect(sx + 3, sy + TILE_SIZE - 8, TILE_SIZE - 6, 6);
      const bob = Math.sin(ts * 0.005) * 1.5;
      ctx.fillStyle = isShopOpen ? "#facc15" : "#fca5a5";
      ctx.font = "bold 9px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(isShopOpen ? "SHOP" : "LOCKED", sx + TILE_SIZE / 2, sy - 3 + bob);
      ctx.restore();
    }
  }

  // NPCs
  for (const npc of lvl.npcs) {
    if (!lvl.visible[npc.y][npc.x]) continue;
    const tpl = NPC_ENCOUNTERS[npc.id];
    drawSheetFrame(ctx, assets[tpl.sprite], animFrame, npc.x * TILE_SIZE - 2, npc.y * TILE_SIZE - 4, TILE_SIZE + 4, TILE_SIZE + 4);
    const bob = Math.sin(ts * 0.006) * 2;
    ctx.fillStyle = "#c4b5fd";
    ctx.font = "bold 11px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("!", npc.x * TILE_SIZE + TILE_SIZE / 2, npc.y * TILE_SIZE - 3 + bob);
  }

  // Shockwave rings
  for (const rg of s.rings) {
    if ((rg.delay || 0) > 0) continue;
    ctx.save();
    ctx.globalAlpha = Math.max(0, rg.life / rg.maxLife);
    ctx.strokeStyle = rg.color;
    ctx.lineWidth = rg.lineWidth || 2.5;
    ctx.beginPath();
    ctx.arc(rg.x, rg.y, rg.radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Pixel-art Ground Impact Decals & Timed Shockwave Sprites
  if (Array.isArray(s.groundDecals)) {
    for (const dc of s.groundDecals) {
      const img = assets[dc.spriteKey];
      if (!img) continue;
      const frac = Math.max(0, dc.life / (dc.maxLife || 0.6));
      const prog = 1 - frac;
      const scale = (dc.scaleStart ?? 1) + ((dc.scaleEnd ?? 1) - (dc.scaleStart ?? 1)) * prog;
      const drawSize = dc.sizePx * scale;
      ctx.save();
      ctx.globalAlpha = Math.min(1, frac * 1.25);
      ctx.imageSmoothingEnabled = false;
      ctx.translate(dc.x, dc.y);
      if (dc.angle) ctx.rotate(dc.angle);
      ctx.drawImage(img, -drawSize / 2, -drawSize / 2, drawSize, drawSize);
      ctx.restore();
    }
  }

  // Enemy Delayed Hazards (Void Acolyte sigils, Boss Phase 2 hazards)
  if (Array.isArray(s.enemyHazards)) {
    for (const hz of s.enemyHazards) {
      if (hz.hideCircle) continue;
      const maxT = Math.max(0.01, hz.maxTimer || 0.55);
      const prog = Math.max(0, Math.min(1, 1 - Math.max(0, hz.timer) / maxT));
      const hx = hz.x * TILE_SIZE;
      const hy = hz.y * TILE_SIZE;
      const radPx = Math.max(0, (hz.radius || 0) * TILE_SIZE);
      if (radPx <= 0) continue;
      ctx.save();
      ctx.strokeStyle = hz.color;
      ctx.lineWidth = 2;
      ctx.globalAlpha = 0.8;
      ctx.beginPath();
      ctx.arc(hx, hy, radPx, 0, Math.PI * 2);
      ctx.stroke();
      if (prog > 0) {
        ctx.fillStyle = hz.color;
        ctx.globalAlpha = 0.14 + prog * 0.25;
        ctx.beginPath();
        ctx.arc(hx, hy, radPx * prog, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  // Boss telegraphs
  for (const e of lvl.enemies) {
    if (!e.isBoss || !e.bossAction || !s.bossFightStarted) continue;
    const act = e.bossAction;
    const maxDur = Math.max(0.01, act.duration || 0.55);
    const progress = Math.max(0, Math.min(1, 1 - Math.max(0, act.timer) / maxDur));
    const ax = act.tx * TILE_SIZE;
    const ay = act.ty * TILE_SIZE;
    const radPx = Math.max(0, (act.radius || 0) * TILE_SIZE);
    if (radPx <= 0) continue;
    ctx.save();
    ctx.strokeStyle = act.color;
    ctx.lineWidth = 2;
    ctx.globalAlpha = 0.75;
    ctx.beginPath();
    ctx.arc(ax, ay, radPx, 0, Math.PI * 2);
    ctx.stroke();
    if (progress > 0) {
      ctx.fillStyle = act.color;
      ctx.globalAlpha = 0.14 + progress * 0.24;
      ctx.beginPath();
      ctx.arc(ax, ay, radPx * progress, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Ground items
  if (Array.isArray(lvl.groundItems)) {
    for (const gItem of lvl.groundItems) {
      const gx = Math.floor(gItem.x);
      const gy = Math.floor(gItem.y);
      if (!lvl.explored[gy]?.[gx]) continue;
      const isVis = Boolean(lvl.visible[gy]?.[gx]);
      const px = gItem.x * TILE_SIZE;
      const py = gItem.y * TILE_SIZE + Math.sin(ts * 0.006 + (gItem.bobPhase || 0)) * 2.5;
      const rInfo = getRarityInfo(gItem.item);
      ctx.save();
      ctx.globalAlpha = isVis ? 1 : 0.55;
      ctx.fillStyle = rInfo.bg;
      ctx.beginPath();
      ctx.arc(px, py, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = rInfo.color;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      let iconImg = assets[gItem.item?.icon];
      if (!iconImg && gItem.item?.icon) {
        if (!assets._pendingIcons) assets._pendingIcons = new Set();
        if (!assets._pendingIcons.has(gItem.item.icon)) {
          assets._pendingIcons.add(gItem.item.icon);
          const lazyImg = new Image();
          lazyImg.onload = () => {
            assets[gItem.item.icon] = lazyImg;
          };
          lazyImg.src = gItem.item.icon;
        }
      }
      if (iconImg) {
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(iconImg, px - 10, py - 10, 20, 20);
      }
      ctx.restore();
    }
  }

  // Boss Key drop (uses Bronze Key icon with golden floor glow)
  if (s.bossKeyDrop) {
    const kx = s.bossKeyDrop.x * TILE_SIZE;
    const ky = s.bossKeyDrop.y * TILE_SIZE + Math.sin(ts * 0.007) * 3;
    ctx.save();
    ctx.fillStyle = "rgba(250, 204, 21, 0.26)";
    ctx.beginPath();
    ctx.arc(kx, ky, 13, 0, Math.PI * 2);
    ctx.fill();
    if (assets.boss_key) {
      ctx.drawImage(assets.boss_key, kx - 11, ky - 11, 22, 22);
    } else {
      ctx.strokeStyle = "#facc15";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(kx - 4, ky, 4, 0, Math.PI * 2);
      ctx.moveTo(kx, ky);
      ctx.lineTo(kx + 8, ky);
      ctx.moveTo(kx + 5, ky);
      ctx.lineTo(kx + 5, ky + 4);
      ctx.moveTo(kx + 8, ky);
      ctx.lineTo(kx + 8, ky + 4);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Tempest Field lingering electric ground marks (thunderclap VFX)
  if (s.electricMarks?.length) {
    const tcSheet = assets.vfx_thunderclap;
    const tcMeta = VFX_SHEET_META.vfx_thunderclap;
    for (const em of s.electricMarks) {
      const maxL = em.maxLife || 2.4;
      const alpha = Math.max(0, Math.min(1, em.life / maxL));
      const ex = em.x * TILE_SIZE;
      const ey = em.y * TILE_SIZE;
      const rPx = (em.radius || 0.45) * TILE_SIZE;
      ctx.save();
      if (tcSheet && tcMeta) {
        const age = Math.max(0, maxL - em.life);
        const frameIdx = Math.floor((age * 14 + (em.seed || 0) * 3) % tcMeta.frames);
        const dw = Math.max(52, rPx * 3.1);
        const dh = dw * (tcMeta.fh / tcMeta.fw);
        ctx.globalAlpha = Math.min(1, alpha * 1.15);
        drawGridVfxFrame(ctx, tcSheet, tcMeta, frameIdx, ex - dw * 0.5, ey - dh * (72 / 112), dw, dh);
      } else {
        ctx.globalAlpha = alpha * 0.72;
        ctx.strokeStyle = "#38bdf8";
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(ex, ey, rPx, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  // Skill VFX animations (drawn behind enemies and characters)
  if (s.vfxAnims?.length) {
    for (const va of s.vfxAnims) {
      const sheet = assets[va.sheetKey];
      const meta = VFX_SHEET_META[va.sheetKey];
      if (!sheet || !meta) continue;
      const maxL = Math.max(0.01, va.maxLife || 0.5);
      const t = Math.max(0, Math.min(0.999, 1 - va.life / maxL));
      const tLoop = (va.loops && va.loops > 1) ? ((t * va.loops) % 1) : t;
      const frameIdx = Math.min(meta.frames - 1, Math.floor(tLoop * meta.frames));
      const sc = (va.scaleStart || 1) + ((va.scaleEnd || 1) - (va.scaleStart || 1)) * t;
      const dw = (va.sizePx || 64) * sc;
      const dh = meta.fw === meta.fh ? dw : dw * (meta.fh / meta.fw);
      const fade = va.life < 0.08 ? va.life / 0.08 : 1;
      const liveAng = va.followAim && va.followTarget
        ? (va.followTarget === s.player ? getAimAngle() : (va.followTarget.aimAngle || 0))
        : va.angle;
      const vx = va.followTarget
        ? va.followTarget.x * TILE_SIZE + (va.followAim ? Math.cos(liveAng) * 0.3 * TILE_SIZE : (va.offsetX || 0))
        : va.x;
      const vy = va.followTarget
        ? va.followTarget.y * TILE_SIZE + (va.followAim ? Math.sin(liveAng) * 0.3 * TILE_SIZE - 10 : (va.offsetY || 0))
        : va.y;
      if (vx < viewMinX - 120 || vx > viewMaxX + 120 || vy < viewMinY - 120 || vy > viewMaxY + 120) continue;
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, (va.alpha ?? 1) * fade));
      const vfxFilter = va.filter || ((va.sheetKey === "vfx_reaver_crimson_vortex" || va.sheetKey === "vfx_reaver_pact_chalice" || va.sheetKey === "vfx_doom_mark" || va.sheetKey === "vfx_reaver_chain_lash" || va.sheetKey === "vfx_reaver_chain_bind") ? "sepia(1) saturate(8) hue-rotate(-48deg) brightness(0.95) contrast(1.25)" : null);
      if (vfxFilter && !lowOrMobileGfx) ctx.filter = vfxFilter;
      ctx.translate(vx, vy);
      if (liveAng) ctx.rotate(liveAng);
      if (va.flipX) ctx.scale(-1, 1);
      drawGridVfxFrame(
        ctx,
        sheet,
        meta,
        frameIdx,
        -dw * (va.anchorX ?? 0.5),
        -dh * (va.anchorY ?? 0.5),
        dw,
        dh
      );
      ctx.restore();
    }
  }

  // Enemies
  for (const e of lvl.enemies) {
    if (e.isBoss && !s.bossFightStarted) continue;
    const ex = Math.floor(e.x);
    const ey = Math.floor(e.y);
    if (!lvl.visible[ey]?.[ex] && !e.falling) continue;

    const cx = e.x * TILE_SIZE + (s.hitstop > 0 && (e.hurtTimer || 0) > 0 ? (Math.floor(performance.now() / 16) % 2 ? 2 : -2) : 0);
    const cy = e.y * TILE_SIZE;
    if (!e.isBoss && (cx < viewMinX || cx > viewMaxX || cy < viewMinY || cy > viewMaxY)) continue;
    const ez = e.z || 0;
    const size = e.isPvpPlayer ? 40 : e.isBoss ? TILE_SIZE + 22 : e.isElite ? TILE_SIZE + 5 : TILE_SIZE;
    const speedAnim = e.id === "bat" ? 0.014 : 0.008;
    const bob = e.isSheet || ez > 0 ? 0 : Math.sin(ts * speedAnim + e.bobPhase) * (e.id === "bat" ? 4 : 2.2);
    const squash = e.id === "slime" ? 1 + Math.sin(ts * 0.01 + e.bobPhase) * 0.1 : 1;

    if (e.isPvpPlayer) {
      ctx.save();
      ctx.strokeStyle = "rgba(239, 68, 68, 0.78)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(cx, cy + 12, 13, 6, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    if (e.isElite && e.eliteColor) {
      ctx.save();
      ctx.strokeStyle = e.eliteColor;
      ctx.globalAlpha = 0.6 + Math.sin(ts * 0.01) * 0.25;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, size * 0.56, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    if (ez > 0) {
      ctx.save();
      ctx.fillStyle = "rgba(0, 0, 0, 0.45)";
      const sc = Math.max(0.4, 1 - ez / 150);
      ctx.beginPath();
      ctx.ellipse(cx, cy + 14, 15 * sc, 6 * sc, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    const sheetAspect = e.sheetFw && e.sheetFh ? e.sheetFw / e.sheetFh : 1;
    const drawW = size * sheetAspect * squash * (e.drawScale || 1);
    const drawH = (size / squash) * (e.drawScale || 1);
    const dx = cx - drawW / 2;
    const dy = cy - drawH / 2 + bob - ez - (e.isBoss ? 3 : 0) - (e.sheetYOffset || 0);

    if (e.isBoss) {
      ctx.save();
      ctx.fillStyle = "rgba(0, 0, 0, 0.62)";
      ctx.beginPath();
      ctx.ellipse(cx, cy + 12, size * 0.42, size * 0.18, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = e.bossAccent || "#facc15";
      ctx.globalAlpha = 0.55 + 0.2 * Math.sin(ts * 0.008);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(cx, cy + 12, size * 0.45, size * 0.2, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    if (e.isBoss && !lowOrMobileGfx) {
      ctx.shadowColor = "rgba(0, 0, 0, 0.96)";
      ctx.shadowBlur = 6;
    }
    if (e.isClone) ctx.globalAlpha = 0.72;
    else if (e.isPvpPlayer && (e.iFrames || 0) > 0 && !e.leap && Math.floor(ts / 60) % 2 === 0) ctx.globalAlpha = 0.55;
    if (e.isMirrorBoss) {
      ctx.fillStyle = "rgba(168, 85, 247, 0.22)";
      ctx.beginPath();
      ctx.ellipse(cx, cy + 8, size * 0.52, size * 0.24, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    if (e.isSheet) {
      let spriteKey = e.sprite;
      if (e.anim === "combo" && e.comboSprite) spriteKey = e.comboSprite;
      else if (e.anim === "cast" && e.castSprite) spriteKey = e.castSprite;
      else if (e.anim === "channel" && e.channelSprite) spriteKey = e.channelSprite;
      else if (e.anim === "dash" && e.dashSprite) spriteKey = e.dashSprite;
      else if (e.anim === "attack" && e.attackSprite) spriteKey = e.attackSprite;
      else if (e.anim === "walk" && e.walkSprite) spriteKey = e.walkSprite;
      const spr = assets[spriteKey] || assets[e.sprite];
      if (spr && (spr.naturalWidth || spr.width || 0) <= (spr.naturalHeight || spr.height || 0) * 1.25 && !e.sheetFw) {
        if (e.facingLeft) {
          ctx.translate(dx + drawW, dy);
          ctx.scale(-1, 1);
          ctx.drawImage(spr, 0, 0, drawW, drawH);
        } else {
          ctx.drawImage(spr, dx, dy, drawW, drawH);
        }
      } else {
        drawSheetFrame(ctx, spr, animFrame, dx, dy, drawW, drawH, e.facingLeft, e.sheetFw || null);
      }
    } else if (assets[e.sprite]) {
      if (e.facingLeft && e.id !== "slime") {
        ctx.translate(dx + drawW, dy);
        ctx.scale(-1, 1);
        ctx.drawImage(assets[e.sprite], 0, 0, drawW, drawH);
      } else {
        ctx.drawImage(assets[e.sprite], dx, dy, drawW, drawH);
      }
    }
    ctx.restore();

    if (e.role === "shielded" && (e.stunTimer || 0) <= 0 && (e.frozenTimer || 0) <= 0 && (e.sunderTimer || 0) <= 0) {
      ctx.save();
      ctx.strokeStyle = "#38bdf8";
      ctx.lineWidth = 2.5;
      const startA = e.facingLeft ? Math.PI * 0.65 : -Math.PI * 0.35;
      ctx.beginPath();
      ctx.arc(cx, cy, size * 0.52, startA, startA + Math.PI * 0.7);
      ctx.stroke();
      ctx.restore();
    }

    if ((e.reflectTimer || 0) > 0) {
      ctx.save();
      ctx.strokeStyle = `rgba(253, 224, 71, ${0.65 + Math.sin(ts * 0.014) * 0.25})`;
      ctx.fillStyle = "rgba(250, 204, 21, 0.14)";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(cx, cy, size * 0.62, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    if (e.isPvpPlayer && (e.manaShieldTimer || 0) > 0) {
      drawManaShieldVisual(ctx, assets, ts, e.x, e.y, ez, e.manaShieldTimer);
    }
    if (e.isPvpPlayer) {
      drawEntityChargesAndAuras(ctx, assets, ts, e);
    }

    if ((e.frozenTimer || 0) > 0) {
      ctx.save();
      if (assets.vfx_freeze_encase) {
        const fMeta = VFX_SHEET_META.vfx_freeze_encase;
        const fMax = Math.max(e.frozenMaxTimer || e.frozenTimer || 1.6, e.frozenTimer);
        const fProg = Math.max(0, Math.min(0.999, 1 - e.frozenTimer / fMax));
        let fIdx = 8;
        if (fProg < 0.18) {
          fIdx = Math.min(5, Math.floor((fProg / 0.18) * 6));
        } else if (fProg < 0.72) {
          fIdx = 6 + (Math.floor(ts * 0.008) % 6);
        } else {
          fIdx = Math.min(fMeta.frames - 1, 12 + Math.floor(((fProg - 0.72) / 0.28) * 8));
        }
        ctx.imageSmoothingEnabled = false;
        ctx.globalAlpha = e.frozenTimer < 0.18 ? Math.max(0.5, e.frozenTimer / 0.18) : 0.94;
        const fW = size * 1.25;
        const fH = fW * (fMeta.fh / fMeta.fw);
        drawGridVfxFrame(ctx, assets.vfx_freeze_encase, fMeta, fIdx, cx - fW / 2, cy - fH * 0.62 - ez, fW, fH);
      } else if (assets.vfx_frozen_crystal) {
        ctx.imageSmoothingEnabled = false;
        ctx.globalAlpha = e.frozenTimer < 0.3 ? Math.max(0.45, e.frozenTimer / 0.3) : 0.92;
        const fz = size * 1.18;
        ctx.drawImage(assets.vfx_frozen_crystal, cx - fz / 2, cy - fz / 2 - ez, fz, fz);
      } else {
        ctx.fillStyle = "rgba(125, 211, 252, 0.42)";
        ctx.strokeStyle = "#e0f2fe";
        ctx.lineWidth = 2;
        const r = size * 0.44;
        ctx.beginPath();
        ctx.moveTo(cx, cy - r * 1.15);
        ctx.lineTo(cx + r * 0.85, cy - r * 0.25);
        ctx.lineTo(cx + r * 0.65, cy + r * 0.9);
        ctx.lineTo(cx - r * 0.65, cy + r * 0.9);
        ctx.lineTo(cx - r * 0.85, cy - r * 0.25);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    } else if (e.hurtTimer > 0) {
      ctx.save();
      ctx.fillStyle = "rgba(255, 255, 255, 0.36)";
      ctx.beginPath();
      ctx.ellipse(cx, cy - ez, size * 0.32, size * 0.38, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (e.chilled > 0) {
      ctx.save();
      ctx.strokeStyle = "rgba(125, 211, 252, 0.85)";
      ctx.fillStyle = "rgba(56, 189, 248, 0.18)";
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.ellipse(cx, cy + size * 0.36, size * 0.38, size * 0.16, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      for (let k = 0; k < 3; k++) {
        const a = ts * 0.005 + (k * Math.PI * 2) / 3;
        ctx.fillStyle = "#e0f2fe";
        ctx.beginPath();
        ctx.arc(cx + Math.cos(a) * size * 0.34, cy - ez + Math.sin(a) * size * 0.16, 2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    if (e.poisonTimer > 0 && assets.vfx_poisoned_aura) {
      const pMeta = VFX_SHEET_META.vfx_poisoned_aura;
      const pFrame = Math.floor((ts * 0.015) % pMeta.frames);
      const pdw = size * 1.15;
      const pdh = pdw * (pMeta.fh / pMeta.fw);
      ctx.save();
      ctx.globalAlpha = 0.82;
      drawGridVfxFrame(ctx, assets.vfx_poisoned_aura, pMeta, pFrame, cx - pdw * 0.5, cy + 10 - ez - pdh * 0.88, pdw, pdh);
      ctx.restore();
    }

    if (e.windupTimer > 0) {
      ctx.strokeStyle = "#ef4444";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, size * 0.45, 0, Math.PI * 2);
      ctx.stroke();
    }

    if (e.stunTimer > 0) {
      const spin = ts * 0.008;
      ctx.save();
      ctx.strokeStyle = "#facc15";
      ctx.fillStyle = "#fef08a";
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.ellipse(cx, cy - size * 0.52, 10, 4, 0, 0, Math.PI * 2);
      ctx.stroke();
      for (let st = 0; st < 3; st++) {
        const a = spin + (st * Math.PI * 2) / 3;
        ctx.beginPath();
        ctx.arc(cx + Math.cos(a) * 10, cy - size * 0.52 + Math.sin(a) * 4, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    if (!e.isBoss || e.isPvpPlayer) {
      const hpPct = Math.max(0, e.hp / e.maxHp);
      const barW = e.isPvpPlayer ? 36 : e.isElite ? 30 : 26;
      ctx.fillStyle = "#111";
      ctx.fillRect(cx - barW / 2, cy - size / 2 - 6, barW, 4);
      ctx.fillStyle = e.isCoopAlly ? "#4ade80" : e.isPvpPlayer ? "#f87171" : e.isElite ? e.eliteColor : "#ef4444";
      ctx.fillRect(cx - barW / 2, cy - size / 2 - 6, barW * hpPct, 4);
    }
    if (e.isPvpPlayer) {
      ctx.save();
      ctx.font = "bold 9px sans-serif";
      ctx.textAlign = "center";
      ctx.fillStyle = "#000";
      ctx.fillText(e.name || (e.isCoopAlly ? "Ally" : "Rival"), cx + 1, cy - size / 2 - 9);
      ctx.fillStyle = e.isCoopAlly ? "#86efac" : "#fca5a5";
      ctx.fillText(e.name || (e.isCoopAlly ? "Ally" : "Rival"), cx, cy - size / 2 - 10);
      if (e.isDowned) {
        const pulse = 0.65 + 0.35 * Math.sin(ts * 0.008);
        ctx.strokeStyle = `rgba(74, 222, 128, ${pulse})`;
        ctx.lineWidth = 2.5;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.arc(cx, cy, 34, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        if ((e.reviveProgress || 0) > 0) {
          ctx.strokeStyle = "#fde047";
          ctx.lineWidth = 3.5;
          ctx.beginPath();
          ctx.arc(cx, cy, 34, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, e.reviveProgress));
          ctx.stroke();
        }
        ctx.fillStyle = "#fde047";
        ctx.fillText(e.reviveProgress > 0 ? `REVIVING ${Math.round(e.reviveProgress * 100)}%` : "DOWNED (STAND NEAR)", cx, cy + 28);
      }
      ctx.restore();
    }
  }

  // Hero Rendering (Arcane Archmage, Gilded Knight, and Sylvan Ranger all matched at heroDrawSize = 40)
  const p = s.player;
  const heroPrefix = s.isHookWars
    ? "reaver_hook"
    : p.heroClass === "mage"
      ? "mage"
      : p.heroClass === "ranger" || p.heroClass === "soldier"
        ? "ranger"
        : p.heroClass === "reaver"
          ? "reaver"
          : "gilded";
  const heroDrawSize = 40;

  for (const aft of s.afterimages) {
    const aftPrefix = aft.heroClass
      ? (aft.heroClass === "mage" ? "mage" : aft.heroClass === "ranger" || aft.heroClass === "soldier" ? "ranger" : aft.heroClass === "reaver" ? "reaver" : "gilded")
      : heroPrefix;
    ctx.save();
    ctx.globalAlpha = (aft.life / aft.maxLife) * 0.45;
    drawSheetFrame(
      ctx,
      assets[`${aftPrefix}_walk`] || assets[`${aftPrefix}_idle`] || assets.gilded_idle,
      aft.frame,
      aft.x * TILE_SIZE - heroDrawSize / 2,
      aft.y * TILE_SIZE - heroDrawSize / 2 - 2,
      heroDrawSize,
      heroDrawSize,
      aft.facingLeft
    );
    ctx.restore();
  }

  const pz = p.z || 0;
  const classRimColor =
    heroPrefix === "mage"
      ? "rgba(165, 180, 252, 0.34)"
      : heroPrefix === "ranger"
        ? "rgba(110, 231, 183, 0.34)"
        : heroPrefix === "reaver"
          ? "rgba(251, 113, 133, 0.34)"
          : "rgba(253, 224, 71, 0.34)";
  ctx.save();
  const shadowScale = Math.max(0.45, 1 - pz / 90);
  const footX = p.x * TILE_SIZE;
  const footY = p.y * TILE_SIZE + 12;
  ctx.fillStyle = "rgba(0, 0, 0, 0.58)";
  ctx.beginPath();
  ctx.ellipse(footX, footY, 12.5 * shadowScale, 5.6 * shadowScale, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = classRimColor;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.ellipse(footX, footY, 13 * shadowScale, 6 * shadowScale, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  if ((p.tempAtkTimer || 0) > 0) {
    drawPowerUpAura(ctx, assets, ts, p, pz);
  }
  if ((p.hasteTimer || 0) > 0) {
    drawHasteRegenAura(ctx, assets, ts, p, pz);
  }
  if (p.heroClass === "reaver" && (p.retributionTimer || 0) > 0) {
    const sMeta = VFX_SHEET_META.vfx_reaver_shroud_behind;
    if (sMeta && (assets.vfx_reaver_shroud_ground || assets.vfx_reaver_shroud_behind)) {
      const fIdx = Math.floor((ts * 0.022) % sMeta.frames);
      const dw = 92;
      const dh = 92;
      const sx = p.x * TILE_SIZE - dw * 0.5;
      const sy = p.y * TILE_SIZE + 14 - pz * 0.5 - dh * 0.82;
      ctx.save();
      ctx.globalAlpha = 0.92;
      if (assets.vfx_reaver_shroud_ground) drawGridVfxFrame(ctx, assets.vfx_reaver_shroud_ground, sMeta, fIdx, sx, sy, dw, dh);
      if (assets.vfx_reaver_shroud_behind) drawGridVfxFrame(ctx, assets.vfx_reaver_shroud_behind, sMeta, fIdx, sx, sy, dw, dh);
      ctx.restore();
    }
  }
  if (p.ultCharge?.isEclipse) {
    const uc = p.ultCharge;
    const prog = Math.min(1, 1 - uc.timer / uc.duration);
    const radTiles = uc.radius ?? uc.spell?.radii?.[uc.rankIdx] ?? 3.6;
    const radPx = radTiles * TILE_SIZE;
    const pxCenter = p.x * TILE_SIZE;
    const pyCenter = p.y * TILE_SIZE;
    // Circling Blood Ritual Star centered directly under the character's feet (behind hero)
    const rcSheet = assets.vfx_blood_ritual_circle;
    const rcMeta = VFX_SHEET_META.vfx_blood_ritual_circle;
    if (rcSheet && rcMeta) {
      const rcFrame = Math.floor((ts * 0.022) % rcMeta.frames);
      const rcSz = radPx * 2.15;
      ctx.save();
      ctx.globalAlpha = 0.92;
      drawGridVfxFrame(ctx, rcSheet, rcMeta, rcFrame, pxCenter - rcSz * 0.5, pyCenter + 14 - rcSz * 0.84, rcSz, rcSz);
      ctx.restore();
    }
    // Blood Moon Eclipse rising behind the character so the hero stays fully visible
    const ecSheet = assets.vfx_reaver_crimson_eclipse;
    const ecMeta = VFX_SHEET_META.vfx_reaver_crimson_eclipse;
    if (ecSheet && ecMeta) {
      const ecFrame = Math.min(ecMeta.frames - 1, Math.floor(prog * ecMeta.frames));
      const ecSz = Math.min(220, radPx * 1.4);
      ctx.save();
      ctx.globalAlpha = 0.96;
      drawGridVfxFrame(ctx, ecSheet, ecMeta, ecFrame, pxCenter - ecSz * 0.5, pyCenter - 28 - ecSz * 0.86 - pz, ecSz, ecSz);
      ctx.restore();
    }
  }

  const pSheet = assets[`${heroPrefix}_${p.anim}`] || assets[`${heroPrefix}_idle`] || assets.gilded_idle;
  ctx.save();
  if (p.iFrames > 0 && !p.leap && Math.floor(ts / 60) % 2 === 0) ctx.globalAlpha = 0.55;
  if (p.heroClass === "reaver" && ((p.tempAtkTimer || 0) > 0 || (p.retributionTimer || 0) > 0 || (p.crimsonFlashTimer || 0) > 0 || Boolean(p.ultCharge?.isEclipse))) {
    const glowPulse = 0.5 + 0.5 * Math.sin(ts * 0.01);
    if (lowOrMobileGfx) {
      ctx.save();
      ctx.fillStyle =
        (p.tempAtkTimer || 0) > 0
          ? `rgba(255, 42, 85, ${(0.24 + glowPulse * 0.16).toFixed(2)})`
          : `rgba(244, 63, 94, ${(0.22 + glowPulse * 0.15).toFixed(2)})`;
      ctx.beginPath();
      ctx.ellipse(p.x * TILE_SIZE, p.y * TILE_SIZE - pz + 4, heroDrawSize * 0.36, heroDrawSize * 0.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else {
      const cf = (p.crimsonFlashTimer || 0) > 0 ? Math.min(1, p.crimsonFlashTimer / (p.crimsonFlashMax || 0.65)) : 0;
      const outlineAlpha = (0.75 + glowPulse * 0.25).toFixed(2);
      const glowBlur = (6 + glowPulse * 7 + cf * 8).toFixed(1);
      const outlineRgb = (p.tempAtkTimer || 0) > 0 ? "255,42,85" : "244,63,94";
      const flashFilter = cf > 0
        ? ` sepia(${cf.toFixed(2)}) saturate(${(1 + cf * 9).toFixed(2)}) hue-rotate(${(-48 * cf).toFixed(1)}deg) brightness(${(1.06 + glowPulse * 0.1 + cf * 0.32).toFixed(2)})`
        : ` brightness(${(1.06 + glowPulse * 0.1).toFixed(2)})`;
      ctx.filter = `drop-shadow(1px 0 0 rgba(${outlineRgb},${outlineAlpha})) drop-shadow(-1px 0 0 rgba(${outlineRgb},${outlineAlpha})) drop-shadow(0 1px 0 rgba(${outlineRgb},${outlineAlpha})) drop-shadow(0 -1px 0 rgba(${outlineRgb},${outlineAlpha})) drop-shadow(0 0 ${glowBlur}px rgba(255,20,60,0.95))${flashFilter}`;
    }
  } else if (!lowOrMobileGfx) {
    ctx.shadowColor = "rgba(0, 0, 0, 0.92)";
    ctx.shadowBlur = 5;
  }
  drawSheetFrame(
    ctx,
    pSheet,
    animFrame,
    p.x * TILE_SIZE - heroDrawSize / 2,
    p.y * TILE_SIZE - heroDrawSize / 2 - 2 - pz,
    heroDrawSize,
    heroDrawSize,
    p.facingLeft
  );
  ctx.restore();

  if ((p.manaShieldTimer || 0) > 0) {
    drawManaShieldVisual(ctx, assets, ts, p.x, p.y, pz * 0.5, p.manaShieldTimer);
  }
  if (s.isHookWars && s.hookWarsBuff === "aegis") {
    const awPulse = 0.5 + 0.5 * Math.sin(ts * 0.009);
    ctx.save();
    ctx.strokeStyle = `rgba(74, 222, 128, ${(0.58 + awPulse * 0.32).toFixed(2)})`;
    ctx.fillStyle = `rgba(74, 222, 128, ${(0.1 + awPulse * 0.08).toFixed(2)})`;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(p.x * TILE_SIZE, p.y * TILE_SIZE - pz * 0.5, 22 + awPulse * 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  if ((p.frozenTimer || 0) > 0 && (assets.vfx_freeze_encase || assets.vfx_frozen_crystal)) {
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.globalAlpha = 0.92;
    if (assets.vfx_freeze_encase) {
      const fMeta = VFX_SHEET_META.vfx_freeze_encase;
      const fMax = Math.max(p.frozenMaxTimer || p.frozenTimer || 1.6, p.frozenTimer);
      const fProg = Math.max(0, Math.min(0.999, 1 - p.frozenTimer / fMax));
      const fIdx = fProg < 0.18
        ? Math.min(5, Math.floor((fProg / 0.18) * 6))
        : fProg < 0.72
          ? 6 + (Math.floor(ts * 0.008) % 6)
          : Math.min(fMeta.frames - 1, 12 + Math.floor(((fProg - 0.72) / 0.28) * 8));
      drawGridVfxFrame(ctx, assets.vfx_freeze_encase, fMeta, fIdx, p.x * TILE_SIZE - 22, p.y * TILE_SIZE - 30 - pz, 44, 50);
    } else {
      ctx.drawImage(assets.vfx_frozen_crystal, p.x * TILE_SIZE - 22, p.y * TILE_SIZE - 22 - pz, 44, 44);
    }
    ctx.restore();
  }

  if ((p.stunTimer || 0) > 0) {
    const spin = ts * 0.01;
    const pcx = p.x * TILE_SIZE;
    const pcy = p.y * TILE_SIZE - 22 - pz;
    ctx.save();
    ctx.strokeStyle = "#facc15";
    ctx.fillStyle = "#fef08a";
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.ellipse(pcx, pcy, 10, 4, 0, 0, Math.PI * 2);
    ctx.stroke();
    for (let st = 0; st < 3; st++) {
      const a = spin + (st * Math.PI * 2) / 3;
      ctx.beginPath();
      ctx.arc(pcx + Math.cos(a) * 10, pcy + Math.sin(a) * 4, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  if (!s.runEnded && s.dyingTimer <= 0) {
    const ang = getAimAngle();
    const orbit = 21;
    const ax = p.x * TILE_SIZE + Math.cos(ang) * orbit;
    const ay = p.y * TILE_SIZE + Math.sin(ang) * orbit - pz * 0.5;
    if (touchAim.active) {
      const wCat = getWeaponCategory(p.equipment?.weapon);
      const sightTiles = wCat === "melee" ? 1.7 : 5.5;
      const sightColor = wCat === "wand" ? "rgba(96, 165, 250, 0.55)" : wCat === "bow" ? "rgba(74, 222, 128, 0.55)" : "rgba(248, 113, 113, 0.55)";
      ctx.save();
      ctx.strokeStyle = sightColor;
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.moveTo(p.x * TILE_SIZE, p.y * TILE_SIZE);
      ctx.lineTo((p.x + Math.cos(ang) * sightTiles) * TILE_SIZE, (p.y + Math.sin(ang) * sightTiles) * TILE_SIZE);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.arc((p.x + Math.cos(ang) * sightTiles) * TILE_SIZE, (p.y + Math.sin(ang) * sightTiles) * TILE_SIZE, 5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    ctx.save();
    ctx.translate(ax, ay);
    ctx.rotate(ang);
    ctx.fillStyle = heroPrefix === "mage" ? "#c084fc" : heroPrefix === "ranger" ? "#4ade80" : heroPrefix === "reaver" ? "#ef4444" : "#38bdf8";
    ctx.strokeStyle = "#0c0e14";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(7, 0);
    ctx.lineTo(-4, -5);
    ctx.lineTo(-2, 0);
    ctx.lineTo(-4, 5);
    ctx.closePath();
    ctx.stroke();
    ctx.fill();
    ctx.restore();

    if (!lvl.isPvp && lvl.enemies.length === 0 && lvl.stairsPos) {
      const ex = lvl.stairsPos.x + 0.5;
      const ey = lvl.stairsPos.y + 0.5;
      const distToExit = Math.hypot(ex - p.x, ey - p.y);
      if (distToExit > 1.2) {
        const eAng = Math.atan2(ey - p.y, ex - p.x);
        const pulse = 0.5 + 0.5 * Math.sin(ts * 0.007);
        const eOrbit = 34 + pulse * 4;
        const eax = p.x * TILE_SIZE + Math.cos(eAng) * eOrbit;
        const eay = p.y * TILE_SIZE + Math.sin(eAng) * eOrbit - pz * 0.5;
        ctx.save();
        ctx.translate(eax, eay);
        ctx.rotate(eAng);
        ctx.fillStyle = pulse > 0.45 ? "#fde047" : "#38bdf8";
        ctx.strokeStyle = "#090d16";
        ctx.lineWidth = 2.4;
        if (!isMobileLayout()) {
          ctx.shadowColor = "rgba(250, 204, 21, 0.85)";
          ctx.shadowBlur = 8;
        }
        ctx.beginPath();
        ctx.moveTo(12, 0);
        ctx.lineTo(-6, -8);
        ctx.lineTo(-2, 0);
        ctx.lineTo(-6, 8);
        ctx.closePath();
        ctx.stroke();
        ctx.fill();
        ctx.restore();
      }
    }
  }

  // Slashes (Animated VFX Sheets + 3-Frame Holy Gold & Steel/Cyan Pixel-Art Sprites)
  for (const sl of s.slashes) {
    const maxL = Math.max(0.01, sl.maxLife || 0.21);
    const t = Math.max(0, Math.min(1, 1 - sl.life / maxL));
    if (sl.sheetKey && assets[sl.sheetKey] && VFX_SHEET_META[sl.sheetKey]) {
      const meta = VFX_SHEET_META[sl.sheetKey];
      const frameIdx = Math.min(meta.frames - 1, Math.floor(t * meta.frames));
      const dw = (sl.radius || 38) * 2.55;
      const dh = dw * (meta.fh / meta.fw);
      ctx.save();
      ctx.translate(sl.x + Math.cos(sl.angle) * 14, sl.y + Math.sin(sl.angle) * 14);
      ctx.rotate(sl.angle);
      if (sl.flipY) ctx.scale(1, -1);
      ctx.globalAlpha = t > 0.8 ? Math.max(0.15, (1 - t) / 0.2) : 1;
      const slashFilter = sl.filter || (sl.sheetKey.startsWith("vfx_reaver_slash_") ? "sepia(1) saturate(8) hue-rotate(-48deg) brightness(0.95) contrast(1.25)" : null);
      if (slashFilter && !lowOrMobileGfx) ctx.filter = slashFilter;
      drawGridVfxFrame(ctx, assets[sl.sheetKey], meta, frameIdx, -dw * 0.45, -dh * 0.5, dw, dh);
      ctx.restore();
      continue;
    }
    const variant = sl.variant || (sl.color === "#38bdf8" ? "steel_cyan" : "gold");
    const baseSize = (sl.radius || 38) * 2.55;
    let img = null;
    let scale = 1;
    let alpha = 1;
    let angOffset = 0;

    if (variant === "steel_cyan") {
      img = assets.melee_slash_steel_cyan;
      if (t < 0.22) {
        scale = 0.88 + (t / 0.22) * 0.14;
        angOffset = -0.16 * (1 - t / 0.22);
        alpha = 0.95;
      } else if (t < 0.72) {
        scale = 1.04;
        alpha = 1;
      } else {
        const ft = (t - 0.72) / 0.28;
        scale = 1.04 + ft * 0.08;
        angOffset = ft * 0.1;
        alpha = Math.max(0.08, 1 - ft * 0.9);
      }
    } else {
      if (t < 0.26) {
        img = assets.melee_slash_frame1;
        scale = 0.95 + (t / 0.26) * 0.08;
        angOffset = -0.14 * (1 - t / 0.26);
        alpha = 0.96;
      } else if (t < 0.72) {
        img = assets.melee_slash_gold;
        scale = 1.05;
        alpha = 1;
      } else {
        img = assets.melee_slash_frame3;
        const ft = (t - 0.72) / 0.28;
        scale = 1.05 + ft * 0.06;
        angOffset = ft * 0.08;
        alpha = Math.max(0.12, 1 - ft * 0.85);
      }
    }

    ctx.save();
    if (img) {
      ctx.translate(sl.x, sl.y);
      ctx.rotate(sl.angle + angOffset);
      if (sl.flipY) ctx.scale(1, -1);
      ctx.globalAlpha = alpha;
      ctx.imageSmoothingEnabled = false;
      const sz = baseSize * scale;
      ctx.drawImage(img, -sz / 2, -sz / 2, sz, sz);
    } else {
      const sweepStart = sl.angle - 1.15 + t * 0.75;
      const sweepEnd = sl.angle - 0.35 + t * 1.55;
      const rad = 26 + t * 14;
      ctx.globalAlpha = Math.max(0, (1 - t) * 0.95);
      ctx.strokeStyle = sl.color;
      ctx.lineWidth = 7 * (1 - t * 0.45);
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.arc(sl.x, sl.y, rad, sweepStart, sweepEnd);
      ctx.stroke();
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 2.5 * (1 - t * 0.5);
      ctx.beginPath();
      ctx.arc(sl.x, sl.y, rad + 2, sweepStart + 0.15, sweepEnd);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Projectiles
  for (const pr of s.projectiles) {
    ctx.save();
    ctx.translate(pr.x * TILE_SIZE, pr.y * TILE_SIZE);
    if (!pr.isEnemy || pr.isPvpVisual || (s.isPvpBot && (pr.projKind || pr.isArrow || pr.isSlashWave || pr.isMagicOrb))) {
      const ang = Math.atan2(pr.vy, pr.vx);
      ctx.rotate(ang);
      const sheetSpec = pr.projKind ? PROJ_SHEET_MAP[pr.projKind] : null;
      const sheetImg = sheetSpec ? assets[sheetSpec.key] : null;
      const sheetMeta = sheetSpec ? VFX_SHEET_META[sheetSpec.key] : null;
      if (sheetImg && sheetMeta) {
        const elapsed = Math.max(0, (pr.maxLife || pr.life || 0.7) - pr.life);
        const startF = sheetSpec.flightStart || 0;
        const countF = sheetSpec.flightCount || sheetMeta.frames;
        const fIdx = Math.min(sheetMeta.frames - 1, startF + (Math.floor(elapsed * 24) % countF));
        const boost = pr.projKind === "arcane_orb" && pr.pierce ? 1.2 : 1;
        const dw = sheetSpec.dw * boost;
        const dh = sheetSpec.dh * boost;
        if (sheetSpec.filter && !lowOrMobileGfx) ctx.filter = sheetSpec.filter;
        drawGridVfxFrame(ctx, sheetImg, sheetMeta, fIdx, -dw * 0.55, -dh / 2, dw, dh);
      } else if (pr.isArrow && assets.arrow_proj) {
        if (pr.fireTrail || pr.pierce) {
          ctx.fillStyle = pr.pierce ? "rgba(74, 222, 128, 0.35)" : "rgba(250, 204, 21, 0.35)";
          ctx.beginPath();
          ctx.arc(0, 0, 9, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.drawImage(assets.arrow_proj, -12, -12, 24, 24);
      } else if (pr.isSlashWave) {
        const lifeFrac = Math.max(0.25, pr.life / (pr.maxLife || 0.6));
        const rad = Math.max(24, pr.radius * TILE_SIZE);
        ctx.globalAlpha = Math.min(1, lifeFrac + 0.25);
        if (assets.vfx_radiant_wave) {
          ctx.imageSmoothingEnabled = false;
          ctx.scale(-1, 1);
          const sz = rad * 2.2;
          ctx.drawImage(assets.vfx_radiant_wave, -sz * 0.45, -sz / 2, sz, sz);
        } else {
          ctx.strokeStyle = "#f97316";
          ctx.lineWidth = 11;
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.arc(-10, 0, rad, -1.08, 1.08);
          ctx.stroke();
          ctx.strokeStyle = "#facc15";
          ctx.lineWidth = 6;
          ctx.beginPath();
          ctx.arc(-6, 0, rad, -1.0, 1.0);
          ctx.stroke();
          ctx.strokeStyle = "#ffffff";
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(-3, 0, rad, -0.92, 0.92);
          ctx.stroke();
        }
      } else if (pr.isMagicOrb) {
        const rad = pr.radius * TILE_SIZE;
        ctx.globalAlpha = 0.32;
        ctx.fillStyle = pr.color;
        ctx.beginPath();
        ctx.arc(0, 0, rad * 1.65, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.fillStyle = pr.color;
        ctx.beginPath();
        ctx.arc(0, 0, rad, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(1.5, -1, rad * 0.45, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = pr.color;
        ctx.beginPath();
        ctx.moveTo(12, 0);
        ctx.lineTo(-8, -4);
        ctx.lineTo(-4, 0);
        ctx.lineTo(-8, 4);
        ctx.closePath();
        ctx.fill();
      }
    } else {
      ctx.fillStyle = pr.color;
      ctx.beginPath();
      ctx.arc(0, 0, pr.radius * TILE_SIZE, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Frost zones
  if (s.frostZones?.length) {
    for (const z of s.frostZones) {
      const fade = Math.min(1, z.timer / 0.6);
      const zx = z.x * TILE_SIZE;
      const zy = z.y * TILE_SIZE;
      const radPx = z.radius * TILE_SIZE;
      ctx.save();
      ctx.globalAlpha = fade * 0.92;
      ctx.fillStyle = "rgba(56, 189, 248, 0.14)";
      ctx.beginPath();
      ctx.arc(zx, zy, radPx, 0, Math.PI * 2);
      ctx.fill();
      if (assets.vfx_frost_zone) {
        ctx.imageSmoothingEnabled = false;
        ctx.translate(zx, zy);
        ctx.rotate(ts * 0.00055);
        const sz = radPx * 2.08;
        ctx.drawImage(assets.vfx_frost_zone, -sz / 2, -sz / 2, sz, sz);
      } else {
        ctx.strokeStyle = `rgba(186, 230, 253, ${0.55 + Math.sin(ts * 0.012) * 0.2})`;
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  // Siege Barrage (Rain Storm) zones & falling volley
  if (s.arrowStorms?.length) {
    for (const st of s.arrowStorms) {
      const sx = st.x * TILE_SIZE;
      const sy = st.y * TILE_SIZE;
      const radPx = st.radius * TILE_SIZE;
      const fadeIn = Math.min(1, ((st.duration || 3) - st.timer) / 0.15);
      const fadeOut = Math.min(1, Math.max(0, st.timer / 0.25));
      const zoneAlpha = Math.min(fadeIn, fadeOut);
      ctx.save();
      ctx.globalAlpha = zoneAlpha;

      ctx.drawImage(getStormGlowCanvas(), sx - radPx, sy - radPx, radPx * 2, radPx * 2);

      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(ts * 0.0005);
      ctx.strokeStyle = `rgba(250, 204, 21, ${0.55 + Math.sin(ts * 0.01) * 0.15})`;
      ctx.lineWidth = 1.6;
      ctx.setLineDash([7, 5]);
      ctx.beginPath();
      ctx.arc(0, 0, radPx, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      ctx.strokeStyle = "rgba(253, 224, 71, 0.28)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(sx, sy, radPx * 0.55, 0, Math.PI * 2);
      ctx.stroke();

      ctx.restore();
    }
  }
  if (s.fallingArrows?.length) {
    for (const fa of s.fallingArrows) {
      const t = 1 - Math.max(0, fa.life / fa.maxLife);
      const cx = fa.x + (fa.targetX - fa.x) * t;
      const cy = fa.y + (fa.targetY - fa.y) * t;
      const ang = Math.atan2(fa.targetY - fa.y, fa.targetX - fa.x);

      // Ground target shadow growing as the arrow approaches
      ctx.save();
      ctx.globalAlpha = 0.15 + t * 0.3;
      ctx.fillStyle = "#000000";
      ctx.beginPath();
      ctx.ellipse(fa.targetX, fa.targetY, 3 + t * 4, 1.8 + t * 2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Clean falling arrow + subtle wind trail
      ctx.save();
      ctx.globalAlpha = Math.min(1, 0.35 + t * 0.65);
      ctx.strokeStyle = "rgba(253, 224, 71, 0.55)";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(cx - Math.cos(ang) * 20, cy - Math.sin(ang) * 20);
      ctx.lineTo(cx, cy);
      ctx.stroke();

      if (assets.vfx_arrow_flight) {
        const meta = VFX_SHEET_META.vfx_arrow_flight;
        const frameIdx = Math.floor((ts * 0.024 + fa.targetX) % meta.frames);
        const dw = 38;
        const dh = dw * (meta.fh / meta.fw);
        ctx.translate(cx, cy);
        ctx.rotate(ang);
        drawGridVfxFrame(ctx, assets.vfx_arrow_flight, meta, frameIdx, -dw * 0.85, -dh * 0.5, dw, dh);
      } else if (assets.arrow_proj) {
        ctx.imageSmoothingEnabled = false;
        const sz = fa.sizePx || 24;
        ctx.translate(cx, cy);
        ctx.rotate(ang);
        ctx.drawImage(assets.arrow_proj, -sz / 2, -sz / 2, sz, sz);
      }
      ctx.restore();
    }
  }

  for (const bm of s.beams) {
    const alpha = Math.max(0, bm.life / bm.maxLife);
    ctx.save();
    ctx.globalAlpha = Math.min(1, alpha * 1.15);
    if (assets.vfx_holy_beam) {
      ctx.imageSmoothingEnabled = false;
      const bw = 42 * alpha + 18;
      const bh = 176;
      ctx.drawImage(assets.vfx_holy_beam, bm.x - bw / 2, bm.y - bh + 6, bw, bh);
    } else {
      const w = 18 * alpha + 6;
      const grad = ctx.createLinearGradient(bm.x - w / 2, bm.y - 160, bm.x + w / 2, bm.y);
      grad.addColorStop(0, "rgba(253, 224, 71, 0)");
      grad.addColorStop(0.5, bm.color);
      grad.addColorStop(1, "#ffffff");
      ctx.fillStyle = grad;
      ctx.fillRect(bm.x - w / 2, bm.y - 160, w, 160);
    }
    ctx.restore();
  }

  if (s.pendingMeteors?.length) {
    for (const pm of s.pendingMeteors) {
      const prog = Math.max(0, Math.min(1, 1 - pm.timer / (pm.maxTimer || 0.26)));
      const radPx = pm.rad * TILE_SIZE;
      const mx = pm.x * TILE_SIZE;
      const my = pm.y * TILE_SIZE;
      ctx.save();
      ctx.strokeStyle = `rgba(251, 146, 60, ${0.45 + prog * 0.5})`;
      ctx.fillStyle = `rgba(249, 115, 22, ${0.1 + prog * 0.18})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(mx, my, radPx, radPx * 0.65, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = "#fde047";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(mx, my, radPx * Math.max(0.12, 1 - prog), radPx * 0.65 * Math.max(0.12, 1 - prog), 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  drawEntityChargesAndAuras(ctx, assets, ts, p);

  let lastPtColor = "";
  for (const pt of s.particles) {
    if (pt.x < viewMinX || pt.x > viewMaxX || pt.y < viewMinY || pt.y > viewMaxY) continue;
    if (pt.color !== lastPtColor) {
      lastPtColor = pt.color;
      ctx.fillStyle = lastPtColor;
    }
    ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
    ctx.fillRect(pt.x, pt.y, pt.size, pt.size);
  }
  ctx.globalAlpha = 1;

  ctx.save();
  ctx.textAlign = "center";
  ctx.lineJoin = "round";
  ctx.lineWidth = 3;
  ctx.strokeStyle = "rgba(6, 8, 14, 0.92)";
  let lastFtFont = "";
  for (const ft of s.floatingTexts) {
    if (ft.x < viewMinX || ft.x > viewMaxX || ft.y < viewMinY || ft.y > viewMaxY) continue;
    const fnt = ft.kind === "skill" ? "800 11px sans-serif" : "bold 12px sans-serif";
    if (fnt !== lastFtFont) {
      lastFtFont = fnt;
      ctx.font = fnt;
    }
    ctx.globalAlpha = Math.min(1, (ft.life / ft.maxLife) * 1.45);
    ctx.strokeText(ft.text, ft.x, ft.y);
    ctx.fillStyle = ft.color;
    ctx.fillText(ft.text, ft.x, ft.y);
  }
  ctx.restore();

  const ni = runtime.nearbyInteractable;
  if (ni && !modalOpen && !s.runEnded) {
    ctx.save();
    ctx.strokeStyle = ni.color || "#facc15";
    ctx.globalAlpha = 0.65 + Math.sin(ts * 0.009) * 0.25;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(ni.x * TILE_SIZE, ni.y * TILE_SIZE, 16 + Math.sin(ts * 0.009) * 2, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  if (mouse.inside && mouse.x !== null && !modalOpen && !s.runEnded) {
    ctx.save();
    ctx.strokeStyle = "rgba(250, 204, 21, 0.7)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(mouse.x * TILE_SIZE, mouse.y * TILE_SIZE, 7, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  ctx.restore();

  if (s.isHookWars && !s.pvpRoundEnded) {
    const drawEdgePointer = (wx, wy, color, label) => {
      const relX = wx * TILE_SIZE - Math.round(camera.x);
      const relY = wy * TILE_SIZE - Math.round(camera.y);
      const sx = (relX - viewW / 2) * zoom + viewW / 2;
      const sy = (relY - viewH / 2) * zoom + viewH / 2;
      const padX = 18;
      const padTop = 58;
      const padBot = 28;
      if (sx >= padX && sx <= viewW - padX && sy >= padTop && sy <= viewH - padBot) return;
      const cx = viewW / 2;
      const cy = (padTop + viewH - padBot) / 2;
      const ang = Math.atan2(sy - cy, sx - cx);
      const px = Math.max(padX, Math.min(viewW - padX, sx));
      const py = Math.max(padTop, Math.min(viewH - padBot, sy));
      ctx.save();
      ctx.translate(px, py);
      ctx.save();
      ctx.rotate(ang);
      ctx.fillStyle = color;
      ctx.strokeStyle = "#090b10";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(9, 0);
      ctx.lineTo(-6, -6);
      ctx.lineTo(-3, 0);
      ctx.lineTo(-6, 6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      if (label) {
        ctx.font = "900 9px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        const ty = py > viewH * 0.5 ? -13 : 13;
        ctx.strokeStyle = "#090b10";
        ctx.lineWidth = 3;
        ctx.strokeText(label, 0, ty);
        ctx.fillStyle = color;
        ctx.fillText(label, 0, ty);
      }
      ctx.restore();
    };
    const opp = s.pvpOpponent;
    if (opp && opp.hp > 0) {
      const dist = Math.hypot(opp.x - s.player.x, opp.y - s.player.y);
      drawEdgePointer(opp.x, opp.y, "#fb7185", `${dist.toFixed(1)}m`);
    }
    const ptrRunes = Array.isArray(s.hookWarsRunes) && s.hookWarsRunes.length ? s.hookWarsRunes : s.hookWarsRune ? [s.hookWarsRune] : [];
    for (const r of ptrRunes) {
      const shortName = String(r.name || "RUNE").split(" ")[0];
      drawEdgePointer(r.x, r.y, r.color || "#38bdf8", shortName);
    }
  }

  if (pvpTheme) {
    ctx.save();
    ctx.fillStyle = pvpTheme.ambient;
    ctx.fillRect(0, 0, viewW, viewH);
    ctx.restore();
  }

  if (s.isPvp && (s.pvpIntroTimer || 0) > 0) {
    const showThreshold = (s.pvpRound || 1) > 1 ? 3.05 : 1.55;
    if (s.pvpIntroTimer <= showThreshold) {
      const num = (s.pvpRound || 1) > 1
        ? Math.max(1, Math.min(3, Math.ceil(s.pvpIntroTimer)))
        : Math.max(1, Math.min(3, Math.ceil(s.pvpIntroTimer * 2)));
      const label = String(num);
      ctx.save();
      ctx.fillStyle = "rgba(6, 8, 15, 0.35)";
      ctx.fillRect(0, 0, viewW, viewH);
      const pulse = 1 + Math.sin(ts * 0.02) * 0.08;
      ctx.translate(viewW / 2, viewH / 2);
      ctx.scale(pulse, pulse);
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.strokeStyle = "#090b10";
      ctx.lineWidth = 8;
      ctx.font = "900 18px system-ui, sans-serif";
      const roundHeader = `ROUND ${s.pvpRound || 1}`;
      ctx.strokeText(roundHeader, 0, -56);
      ctx.fillStyle = "#38bdf8";
      ctx.fillText(roundHeader, 0, -56);

      ctx.font = "900 72px system-ui, sans-serif";
      ctx.strokeText(label, 0, -4);
      ctx.fillStyle = "#fde047";
      ctx.fillText(label, 0, -4);

      ctx.font = "800 18px system-ui, sans-serif";
      ctx.strokeText("GET READY!", 0, 48);
      ctx.fillStyle = "#e2e8f0";
      ctx.fillText("GET READY!", 0, 48);
      ctx.restore();
    }
  } else if (s.isPvp && s.pvpRoundEnded && s.pvpRoundBanner) {
    ctx.save();
    ctx.fillStyle = "rgba(6, 8, 15, 0.45)";
    ctx.fillRect(0, 0, viewW, viewH);
    ctx.translate(viewW / 2, viewH / 2);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.strokeStyle = "#090b10";
    ctx.lineWidth = 8;
    ctx.font = "900 34px system-ui, sans-serif";
    ctx.strokeText(s.pvpRoundBanner.title, 0, -14);
    ctx.fillStyle = s.pvpRoundBanner.color || "#fde047";
    ctx.fillText(s.pvpRoundBanner.title, 0, -14);

    ctx.font = "700 16px system-ui, sans-serif";
    ctx.lineWidth = 4;
    ctx.strokeText(s.pvpRoundBanner.sub, 0, 24);
    ctx.fillStyle = "#e2e8f0";
    ctx.fillText(s.pvpRoundBanner.sub, 0, 24);
    ctx.restore();
  }

  // Rectangular Skill Icon Buff & Charging Indicators below the Bag button (border progress + small secs below)
  const hudSkillsEl = document.getElementById("hud-active-skills");
  if (hudSkillsEl) {
    const skillBuffs = [];
    if (p.ultCharge) {
      const dur = Math.max(0.05, p.ultCharge.duration || 1.0);
      const rem = Math.max(0, p.ultCharge.timer);
      const isEc = Boolean(p.ultCharge.isEclipse);
      skillBuffs.push({
        id: isEc ? "charge_eclipse" : "charge_skyfall",
        icon: p.ultCharge.spell?.icon || (isEc ? "assets/generated/reaver/reaver-skill-icons/128x128/reaver_ult_a_crimson_eclipse.png" : "assets/generated/skill_skyfall_judgment.jpg"),
        rem,
        pct: Math.max(0, Math.min(1, 1 - rem / dur)),
        color: isEc ? "#f43f5e" : "#facc15",
        glow: isEc ? "rgba(244, 63, 94, 0.65)" : "rgba(250, 204, 21, 0.65)",
        isCharge: true,
      });
    }
    if (p.radiantCharge) {
      const dur = Math.max(0.05, p.radiantCharge.duration || 0.55);
      const rem = Math.max(0, p.radiantCharge.timer);
      skillBuffs.push({
        id: "charge_radiant",
        icon: p.radiantCharge.spell?.icon || "assets/generated/skill_radiant_cleave.png",
        rem,
        pct: Math.max(0, Math.min(1, 1 - rem / dur)),
        color: "#facc15",
        glow: "rgba(250, 204, 21, 0.65)",
        isCharge: true,
      });
    }
    if (p.valiantCharge && p.valiantCharge.phase === "charge") {
      const dur = Math.max(0.05, p.valiantCharge.duration || 0.45);
      const rem = Math.max(0, p.valiantCharge.timer);
      skillBuffs.push({
        id: "charge_valiant",
        icon: p.valiantCharge.spell?.icon || "assets/generated/skill_valiant_charge.png",
        rem,
        pct: Math.max(0, Math.min(1, 1 - rem / dur)),
        color: "#fbbf24",
        glow: "rgba(251, 191, 36, 0.65)",
        isCharge: true,
      });
    }
    if (p.feastWarlock && p.feastWarlock.timer > 0) {
      const dur = Math.max(0.05, p.feastWarlock.spell?.duration || 2.0);
      skillBuffs.push({
        id: "buff_feast",
        icon: p.feastWarlock.spell?.icon || "assets/generated/reaver/reaver-skill-icons/128x128/reaver_ult_b_feast_of_the_warlock.png",
        rem: p.feastWarlock.timer,
        pct: Math.min(1, p.feastWarlock.timer / dur),
        color: "#f43f5e",
        glow: "rgba(244, 63, 94, 0.55)",
      });
    }
    if (p.pyroBeam && p.pyroBeam.timer > 0) {
      const dur = Math.max(0.05, p.pyroBeam.duration || 2.0);
      skillBuffs.push({
        id: "buff_pyro",
        icon: "assets/generated/skill_pyro_beam.png",
        rem: p.pyroBeam.timer,
        pct: Math.min(1, p.pyroBeam.timer / dur),
        color: "#f97316",
        glow: "rgba(249, 115, 22, 0.55)",
      });
    }
    if (p.rapidSlash && p.rapidSlash.timer > 0) {
      const dur = Math.max(0.05, p.rapidSlash.duration || 1.6);
      skillBuffs.push({
        id: "buff_tempest",
        icon: "assets/generated/skill_radiant_cleave.png",
        rem: p.rapidSlash.timer,
        pct: Math.min(1, p.rapidSlash.timer / dur),
        color: "#fde047",
        glow: "rgba(253, 224, 71, 0.55)",
      });
    }
    if (p.leafTempest && p.leafTempest.timer > 0) {
      const dur = Math.max(0.05, p.leafTempest.duration || 3.5);
      skillBuffs.push({
        id: "buff_leaf",
        icon: "assets/generated/skill_leaf_tempest.png",
        rem: p.leafTempest.timer,
        pct: Math.min(1, p.leafTempest.timer / dur),
        color: "#4ade80",
        glow: "rgba(74, 222, 128, 0.55)",
      });
    }
    if (p.stormField && p.stormField.timer > 0) {
      const dur = Math.max(0.05, p.stormField.duration || 4.0);
      skillBuffs.push({
        id: "buff_storm",
        icon: "assets/generated/skill_tempest_field.png",
        rem: p.stormField.timer,
        pct: Math.min(1, p.stormField.timer / dur),
        color: "#38bdf8",
        glow: "rgba(56, 189, 248, 0.55)",
      });
    }
    if ((p.manaShieldTimer || 0) > 0) {
      skillBuffs.push({
        id: "buff_manashield",
        icon: "assets/generated/skill_mana_shield.png",
        rem: p.manaShieldTimer,
        pct: Math.min(1, p.manaShieldTimer / 5.0),
        color: "#38bdf8",
        glow: "rgba(56, 189, 248, 0.55)",
      });
    }
    if ((p.retributionTimer || 0) > 0) {
      const isReaver = p.heroClass === "reaver";
      skillBuffs.push({
        id: "buff_retribution",
        icon: isReaver ? "assets/generated/reaver/reaver-skill-icons/128x128/reaver_3b_hematic_shroud.png" : "assets/generated/skill_seal_retribution.png",
        rem: p.retributionTimer,
        pct: Math.min(1, p.retributionTimer / (isReaver ? 4.5 : 5.0)),
        color: isReaver ? "#e11d48" : "#facc15",
        glow: isReaver ? "rgba(225, 29, 72, 0.55)" : "rgba(250, 204, 21, 0.55)",
      });
    }
    if ((p.tempAtkTimer || 0) > 0) {
      const isReaver = p.heroClass === "reaver";
      skillBuffs.push({
        id: "buff_tempatk",
        icon: isReaver ? "assets/generated/reaver/reaver-skill-icons/128x128/reaver_3a_pact_of_the_chalice.png" : "assets/generated/skill_battle_rally.jpg",
        rem: p.tempAtkTimer,
        pct: Math.min(1, p.tempAtkTimer / 5.0),
        color: isReaver ? "#fb7185" : "#fb923c",
        glow: isReaver ? "rgba(251, 113, 133, 0.55)" : "rgba(251, 146, 60, 0.55)",
      });
    } else if ((p.hasteTimer || 0) > 0 && !p.feastWarlock && !p.stormField) {
      skillBuffs.push({
        id: "buff_haste",
        icon: "assets/generated/skill_sovereign_grace.png",
        rem: p.hasteTimer,
        pct: Math.min(1, p.hasteTimer / 4.0),
        color: "#34d399",
        glow: "rgba(52, 211, 153, 0.55)",
      });
    }

    const activeIds = new Set(skillBuffs.map((b) => b.id));
    for (const child of [...hudSkillsEl.children]) {
      if (!activeIds.has(child.dataset.buffId)) child.remove();
    }
    for (const sb of skillBuffs) {
      let wrap = hudSkillsEl.querySelector(`[data-buff-id="${sb.id}"]`);
      if (!wrap) {
        wrap = document.createElement("div");
        wrap.className = "hud-skill-buff-wrap";
        wrap.dataset.buffId = sb.id;
        const tile = document.createElement("div");
        tile.className = "hud-skill-buff" + (sb.isCharge ? " is-charge" : "");
        const img = document.createElement("img");
        img.className = "hud-skill-buff-icon";
        img.src = sb.icon;
        img.alt = "";
        tile.appendChild(img);
        const timeEl = document.createElement("span");
        timeEl.className = "hud-skill-buff-time";
        wrap.appendChild(tile);
        wrap.appendChild(timeEl);
        hudSkillsEl.appendChild(wrap);
      }
      const tile = wrap.firstElementChild;
      const timeEl = wrap.lastElementChild;
      if (tile) {
        tile.style.setProperty("--buff-pct", sb.pct.toFixed(3));
        tile.style.setProperty("--buff-color", sb.color);
        tile.style.setProperty("--buff-glow", sb.glow);
      }
      if (timeEl) {
        timeEl.textContent = `${sb.rem.toFixed(1)}s`;
      }
    }
  }

  const pAnimSheet = assets[`${heroPrefix}_${p.anim}`] || assets[`${heroPrefix}_idle`] || assets.gilded_idle;
  portraitCtx.clearRect(0, 0, 64, 64);
  portraitCtx.imageSmoothingEnabled = false;
  drawSheetFrame(portraitCtx, pAnimSheet, animFrame, 4, 4, 56, 56);
  if (mobilePortraitCtx) {
    mobilePortraitCtx.clearRect(0, 0, 44, 44);
    mobilePortraitCtx.imageSmoothingEnabled = false;
    drawSheetFrame(mobilePortraitCtx, pAnimSheet, animFrame, 2, 2, 40, 40);
  }
  const bagHeroCvs = document.getElementById("bag-hero-canvas");
  if (bagHeroCvs && document.getElementById("panel-bag")?.classList.contains("mobile-open")) {
    const bCtx = bagHeroCvs.getContext("2d");
    bCtx.clearRect(0, 0, 144, 144);
    bCtx.imageSmoothingEnabled = false;
    drawSheetFrame(bCtx, pAnimSheet, animFrame, 4, 4, 136, 136);
  }
  if (s.isPvp) {
    const p1HudCvs = document.getElementById("pvp-hud-p1-portrait");
    const p2HudCvs = document.getElementById("pvp-hud-p2-portrait");
    const opp = s.pvpOpponent;
    const oppPrefix = opp?.heroClass === "mage" ? "mage" : opp?.heroClass === "ranger" ? "ranger" : opp?.heroClass === "reaver" ? "reaver" : "gilded";
    const oppSheet = opp ? (assets[`${oppPrefix}_${opp.anim || "idle"}`] || assets[`${oppPrefix}_idle`] || assets.gilded_idle) : null;
    const leftSheet = s.pvpMySlot === 1 ? oppSheet : pAnimSheet;
    const rightSheet = s.pvpMySlot === 1 ? pAnimSheet : oppSheet;
    if (p1HudCvs && leftSheet) {
      const c1 = p1HudCvs.getContext("2d");
      c1.clearRect(0, 0, 44, 44);
      c1.imageSmoothingEnabled = false;
      drawSheetFrame(c1, leftSheet, animFrame, 2, 2, 40, 40, false);
    }
    if (p2HudCvs && rightSheet) {
      const c2 = p2HudCvs.getContext("2d");
      c2.clearRect(0, 0, 44, 44);
      c2.imageSmoothingEnabled = false;
      drawSheetFrame(c2, rightSheet, animFrame, 2, 2, 40, 40, true);
    }
  }
  if ((s.floorEntryTimer || 0) > 0) {
    const fadeDur = 0.48;
    const elapsedEntry = (s.floorEntryMax || 0.85) - s.floorEntryTimer;
    if (elapsedEntry < fadeDur) {
      const darkAlpha = Math.pow(1 - elapsedEntry / fadeDur, 1.5) * 0.78;
      ctx.save();
      const vig = ctx.createRadialGradient(
        viewW * 0.5,
        viewH * 0.5,
        Math.max(20, (1 - darkAlpha) * viewH * 0.45),
        viewW * 0.5,
        viewH * 0.5,
        Math.max(viewW, viewH) * 0.75
      );
      vig.addColorStop(0, `rgba(6, 8, 13, ${(darkAlpha * 0.35).toFixed(3)})`);
      vig.addColorStop(1, `rgba(6, 8, 13, ${darkAlpha.toFixed(3)})`);
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, viewW, viewH);
      ctx.restore();
    }
  }
  if ((s.screenFlash || 0) > 0.01) {
    ctx.save();
    ctx.fillStyle = `rgba(248, 244, 255, ${Math.min(0.95, s.screenFlash)})`;
    ctx.fillRect(0, 0, viewW, viewH);
    ctx.restore();
  }
  if (!renderMinimap._lastTs || ts - renderMinimap._lastTs >= 150) {
    renderMinimap._lastTs = ts;
    renderMinimap();
  }
}

/** Render active skill charges, telegraphs, and buffs for either the local hero or a PvP rival. */
function drawPowerUpAura(ctx, assets, ts, entity, ez = 0) {
  ctx.save();
  const isReaver = entity.heroClass === "reaver";
  if (isReaver) {
    const pulse = 0.5 + 0.5 * Math.sin(ts * 0.01);
    const gx = entity.x * TILE_SIZE;
    const gy = entity.y * TILE_SIZE - 2 - ez * 0.5;
    const grad = ctx.createRadialGradient(gx, gy, 4, gx, gy, 24 + pulse * 8);
    grad.addColorStop(0, `rgba(244, 63, 94, ${0.32 + pulse * 0.16})`);
    grad.addColorStop(0.6, `rgba(190, 18, 60, ${0.18 + pulse * 0.1})`);
    grad.addColorStop(1, "rgba(190, 18, 60, 0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(gx, gy, 24 + pulse * 8, 0, Math.PI * 2);
    ctx.fill();
  }
  const sheet = isReaver ? (assets.vfx_reaver_pact_chalice || assets.vfx_power_up_aura) : assets.vfx_power_up_aura;
  const meta = isReaver && assets.vfx_reaver_pact_chalice ? VFX_SHEET_META.vfx_reaver_pact_chalice : VFX_SHEET_META.vfx_power_up_aura;
  if (sheet && meta) {
    const prog = isReaver ? ((ts * 0.0014) % 1) : 0;
    const frameIdx = isReaver
      ? 2 + Math.min(9, Math.floor(prog * 10))
      : Math.floor((ts * 0.015) % meta.frames);
    const dw = isReaver ? 44 : 64;
    const dh = dw * (meta.fh / meta.fw);
    const riseY = isReaver ? prog * 12 : 0;
    ctx.globalAlpha = isReaver ? Math.sin(prog * Math.PI) * 0.92 : 0.88;
    if (isReaver && !isMobileLayout() && runtime.meta.settings?.graphicsQuality !== "low") ctx.filter = "sepia(1) saturate(8) hue-rotate(-48deg) brightness(1.05) contrast(1.2)";
    drawGridVfxFrame(
      ctx,
      sheet,
      meta,
      frameIdx,
      entity.x * TILE_SIZE - dw * 0.5,
      entity.y * TILE_SIZE + (isReaver ? -4 - riseY : 14) - ez * 0.5 - dh * (isReaver ? 0.85 : 0.89),
      dw,
      dh
    );
  } else {
    ctx.strokeStyle = isReaver
      ? `rgba(239, 68, 68, ${0.55 + Math.sin(ts * 0.014) * 0.25})`
      : `rgba(251, 146, 60, ${0.55 + Math.sin(ts * 0.014) * 0.25})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(entity.x * TILE_SIZE, entity.y * TILE_SIZE - ez * 0.5, 22, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawHasteRegenAura(ctx, assets, ts, entity, ez = 0) {
  const isReaver = entity.heroClass === "reaver";
  const useElectric = Boolean(entity.stormField);
  if (isReaver && !useElectric && (entity.tempAtkTimer || 0) > 0) return;
  ctx.save();
  const sheet = useElectric ? assets.vfx_electrified_aura : assets.vfx_regen_aura;
  const meta = useElectric ? VFX_SHEET_META.vfx_electrified_aura : VFX_SHEET_META.vfx_regen_aura;
  if (sheet && meta) {
    const frameIdx = Math.floor((ts * 0.016) % meta.frames);
    const dw = 64;
    const dh = dw * (meta.fh / meta.fw);
    ctx.globalAlpha = 0.88;
    if (isReaver && !useElectric && !isMobileLayout() && runtime.meta.settings?.graphicsQuality !== "low") ctx.filter = "sepia(1) saturate(8) hue-rotate(-48deg) brightness(0.95) contrast(1.25)";
    drawGridVfxFrame(
      ctx,
      sheet,
      meta,
      frameIdx,
      entity.x * TILE_SIZE - dw * 0.5,
      entity.y * TILE_SIZE + 14 - ez * 0.5 - dh * (useElectric ? 0.84 : 0.89),
      dw,
      dh
    );
  } else {
    ctx.strokeStyle = isReaver
      ? `rgba(244, 63, 94, ${0.55 + Math.sin(ts * 0.014) * 0.25})`
      : `rgba(52, 211, 153, ${0.55 + Math.sin(ts * 0.014) * 0.25})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(entity.x * TILE_SIZE, entity.y * TILE_SIZE - ez * 0.5, 22, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawEntityChargesAndAuras(ctx, assets, ts, entity) {
  const ez = entity.z || 0;
  if (entity.radiantCharge) {
    const rc = entity.radiantCharge;
    const prog = Math.min(1, 1 - rc.timer / rc.duration);
    const pxCenter = entity.x * TILE_SIZE;
    const pyCenter = entity.y * TILE_SIZE;
    ctx.save();
    ctx.strokeStyle = `rgba(251, 146, 60, ${0.4 + prog * 0.45})`;
    ctx.fillStyle = `rgba(250, 204, 21, ${0.08 + prog * 0.14})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(pxCenter, pyCenter, 28 - prog * 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.translate(pxCenter, pyCenter);
    if (assets.vfx_ground_slam_shockwave) {
      ctx.imageSmoothingEnabled = false;
      ctx.rotate(rc.angle - Math.PI / 2);
      const sz = 44 + prog * 36;
      ctx.globalAlpha = 0.55 + prog * 0.45;
      ctx.drawImage(assets.vfx_ground_slam_shockwave, -sz / 2, -sz * 0.15, sz, sz);
    } else {
      const arcRad = 22 + prog * 14;
      ctx.rotate(rc.angle);
      ctx.strokeStyle = `rgba(249, 115, 22, ${0.5 + prog * 0.5})`;
      ctx.lineWidth = 5 + prog * 5;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.arc(6, 0, arcRad, -1.05, 1.05);
      ctx.stroke();
    }
    ctx.restore();
  }

  if (entity.ultCharge) {
    const uc = entity.ultCharge;
    const prog = Math.min(1, 1 - uc.timer / uc.duration);
    const radTiles = uc.radius ?? uc.spell?.radii?.[uc.rankIdx] ?? 2.8;
    const radPx = radTiles * TILE_SIZE;
    const pxCenter = entity.x * TILE_SIZE;
    const pyCenter = entity.y * TILE_SIZE;
    ctx.save();
    if (uc.isEclipse) {
      // For PvP rival, also draw ground star & eclipse since rival doesn't run the local pre-sprite pass
      if (entity !== runtime.state?.player) {
        const rcSheet = assets.vfx_blood_ritual_circle;
        const rcMeta = VFX_SHEET_META.vfx_blood_ritual_circle;
        if (rcSheet && rcMeta) {
          const rcFrame = Math.floor((ts * 0.022) % rcMeta.frames);
          const rcSz = radPx * 2.15;
          ctx.save();
          ctx.globalAlpha = 0.92;
          drawGridVfxFrame(ctx, rcSheet, rcMeta, rcFrame, pxCenter - rcSz * 0.5, pyCenter + 14 - rcSz * 0.84, rcSz, rcSz);
          ctx.restore();
        }
        const ecSheet = assets.vfx_reaver_crimson_eclipse;
        const ecMeta = VFX_SHEET_META.vfx_reaver_crimson_eclipse;
        if (ecSheet && ecMeta) {
          const ecFrame = Math.min(ecMeta.frames - 1, Math.floor(prog * ecMeta.frames));
          const ecSz = Math.min(220, radPx * 1.4);
          ctx.save();
          ctx.globalAlpha = 0.96;
          drawGridVfxFrame(ctx, ecSheet, ecMeta, ecFrame, pxCenter - ecSz * 0.5, pyCenter - 28 - ecSz * 0.86 - ez, ecSz, ecSz);
          ctx.restore();
        }
      }
      // Subtle crimson expanding charge ring
      ctx.strokeStyle = `rgba(244, 63, 94, ${0.55 + prog * 0.4})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(pxCenter, pyCenter, radPx * prog, 0, Math.PI * 2);
      ctx.stroke();

      // Bats swirling in front around the ritual circle
      const batSheet = assets.vfx_bat_swarm;
      const batMeta = VFX_SHEET_META.vfx_bat_swarm;
      if (batSheet && batMeta) {
        const batFrame = Math.floor((ts * 0.024) % batMeta.frames);
        const batSz = radPx * 1.55;
        ctx.save();
        ctx.globalAlpha = 0.92;
        drawGridVfxFrame(ctx, batSheet, batMeta, batFrame, pxCenter - batSz * 0.5, pyCenter + 10 - batSz * 0.8 - ez, batSz, batSz);
        ctx.restore();
      }
      ctx.restore();
    } else {
    const grad = ctx.createRadialGradient(pxCenter, pyCenter, 6, pxCenter, pyCenter, radPx);
    grad.addColorStop(0, `rgba(250, 204, 21, ${0.06 + prog * 0.08})`);
    grad.addColorStop(0.65, `rgba(245, 158, 11, ${0.04 + prog * 0.06})`);
    grad.addColorStop(1, "rgba(245, 158, 11, 0.01)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(pxCenter, pyCenter, radPx, 0, Math.PI * 2);
    ctx.fill();

    const sigilImg = assets.charging_ground_sigil || assets.vfx_skyfall_reticle;
    if (sigilImg) {
      ctx.save();
      ctx.translate(pxCenter, pyCenter);
      ctx.rotate(ts * 0.0011);
      ctx.globalAlpha = 0.28 + prog * 0.28;
      const sigSz = radPx * 1.85;
      ctx.drawImage(sigilImg, -sigSz / 2, -sigSz / 2, sigSz, sigSz);
      ctx.restore();
    }

    ctx.save();
    ctx.translate(pxCenter, pyCenter);
    ctx.rotate(ts * 0.0006);
    ctx.strokeStyle = `rgba(251, 191, 36, ${0.48 + Math.sin(ts * 0.015) * 0.18})`;
    ctx.lineWidth = 1.6;
    ctx.setLineDash([7, 5]);
    ctx.beginPath();
    ctx.arc(0, 0, radPx, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    ctx.strokeStyle = `rgba(254, 240, 138, ${0.65 + prog * 0.3})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(pxCenter, pyCenter, radPx * prog, 0, Math.PI * 2);
    ctx.stroke();

    // Inner 135% center-scaled sweet-spot ring
    ctx.strokeStyle = `rgba(253, 224, 71, ${0.3 + prog * 0.35})`;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(pxCenter, pyCenter, radPx * 0.45, 0, Math.PI * 2);
    ctx.stroke();

    // 4 inward-converging pull ticks around the outer radius
    ctx.save();
    ctx.translate(pxCenter, pyCenter);
    ctx.rotate(-ts * 0.0014);
    ctx.strokeStyle = `rgba(250, 204, 21, ${0.45 + prog * 0.35})`;
    ctx.lineWidth = 1.8;
    const pullTickR = radPx * (0.94 - ((ts * 0.0012) % 0.45));
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(radPx * 0.25, pullTickR), a - 0.18, a + 0.18);
      ctx.stroke();
    }
    ctx.restore();

    const lift = 28 + Math.sin(prog * Math.PI * 0.5) * 10;
    const sy = pyCenter - lift - ez;
    const swordKey = prog < 0.4 ? "charging_sword_stage1" : prog < 0.8 ? "charging_sword_stage2" : "charging_sword_max";
    const swordImg = assets[swordKey];
    if (swordImg) {
      ctx.imageSmoothingEnabled = false;
      const pulse = prog >= 0.8 ? 1 + Math.sin(ts * 0.025) * 0.08 : 1;
      const sz = 52 * pulse;
      ctx.drawImage(swordImg, pxCenter + (entity.facingLeft ? -4 : 4) - sz / 2, sy - sz * 0.62, sz, sz);
    } else {
      ctx.translate(pxCenter + (entity.facingLeft ? -4 : 4), sy);
      ctx.fillStyle = "#fef9c3";
      ctx.strokeStyle = "#f59e0b";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, -28);
      ctx.lineTo(4, -6);
      ctx.lineTo(-4, -6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
    }
  }

  if (entity.valiantCharge) {
    const vc = entity.valiantCharge;
    const ang = Math.atan2(vc.dirY, vc.dirX);
    const sx = vc.startX * TILE_SIZE;
    const sy = vc.startY * TILE_SIZE;
    const spearMaxPx = (vc.spearDistMax || 1.65) * TILE_SIZE;
    const spearEx = sx + Math.cos(ang) * spearMaxPx;
    const spearEy = sy + Math.sin(ang) * spearMaxPx;
    const markX = vc.travelDist > 0.5 ? vc.targetX * TILE_SIZE : spearEx;
    const markY = vc.travelDist > 0.5 ? vc.targetY * TILE_SIZE : spearEy;

    if (vc.phase === "windup") {
      const prog = Math.min(1, 1 - vc.timer / vc.windupDur);
      const eased = 1 - Math.pow(1 - prog, 2.2);
      const spearLen = (0.65 + ((vc.spearDistMax || 1.65) - 0.65) * eased) * TILE_SIZE;
      const tipX = sx + Math.cos(ang) * spearLen;
      const tipY = sy + Math.sin(ang) * spearLen;

      ctx.save();
      ctx.strokeStyle = `rgba(56, 189, 248, ${0.35 + prog * 0.3})`;
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(markX, markY);
      ctx.stroke();

      ctx.setLineDash([]);
      ctx.strokeStyle = `rgba(56, 189, 248, ${0.45 + prog * 0.45})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(markX, markY, 10 + (1 - eased) * 10, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = `rgba(250, 204, 21, ${0.35 + prog * 0.45})`;
      ctx.beginPath();
      ctx.arc(markX, markY, 3.5, 0, Math.PI * 2);
      ctx.fill();

      if (assets.vfx_spear_thrust) {
        const meta = VFX_SHEET_META.vfx_spear_thrust;
        const frameIdx = Math.min(meta.frames - 1, Math.floor(prog * meta.frames));
        const dw = Math.max(48, spearLen + 14);
        const dh = dw * (meta.fh / meta.fw);
        ctx.translate(sx, sy);
        ctx.rotate(ang);
        drawGridVfxFrame(ctx, assets.vfx_spear_thrust, meta, frameIdx, -dw * 0.15, -dh * 0.5, dw, dh);
      } else {
        const grad = ctx.createLinearGradient(sx, sy, tipX, tipY);
        grad.addColorStop(0, "rgba(56, 189, 248, 0.25)");
        grad.addColorStop(0.55, "rgba(250, 204, 21, 0.85)");
        grad.addColorStop(1, "#ffffff");
        ctx.strokeStyle = grad;
        ctx.lineWidth = 7;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(tipX, tipY);
        ctx.stroke();
      }
      ctx.restore();
    } else {
      const hx = entity.x * TILE_SIZE;
      const hy = entity.y * TILE_SIZE;
      const wakeGrad = ctx.createLinearGradient(sx, sy, hx, hy);
      wakeGrad.addColorStop(0, "rgba(56, 189, 248, 0.15)");
      wakeGrad.addColorStop(0.5, "rgba(56, 189, 248, 0.65)");
      wakeGrad.addColorStop(1, "rgba(250, 204, 21, 0.95)");

      ctx.save();
      ctx.strokeStyle = "rgba(56, 189, 248, 0.55)";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(markX, markY, 12, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = wakeGrad;
      ctx.lineWidth = 12;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(hx, hy);
      ctx.stroke();

      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(hx, hy);
      ctx.stroke();

      if (assets.vfx_spear_thrust) {
        const meta = VFX_SHEET_META.vfx_spear_thrust;
        const frameIdx = Math.floor((ts * 0.03) % meta.frames);
        const dw = 68;
        const dh = dw * (meta.fh / meta.fw);
        ctx.translate(hx, hy - ez * 0.5);
        ctx.rotate(ang);
        drawGridVfxFrame(ctx, assets.vfx_spear_thrust, meta, frameIdx, -dw * 0.25, -dh * 0.5, dw, dh);
      } else {
        ctx.translate(hx, hy - ez * 0.5);
        ctx.rotate(ang);
        ctx.fillStyle = "#fde047";
        ctx.beginPath();
        ctx.moveTo(28, 0);
        ctx.lineTo(4, -9);
        ctx.lineTo(4, 9);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }
  }

  if (entity.leap) {
    const radTiles = entity.leap.radius ?? entity.leap.spell?.radii?.[entity.leap.rankIdx] ?? 2.8;
    const radPx = radTiles * TILE_SIZE;
    const lx = entity.x * TILE_SIZE;
    const ly = entity.y * TILE_SIZE;
    const prog = Math.min(1, entity.leap.progress || 0);
    const eased = 1 - Math.pow(1 - prog, 1.75);
    const curRadPx = Math.max(10, radPx * eased);
    ctx.save();
    const grad = ctx.createRadialGradient(lx, ly, 4, lx, ly, curRadPx);
    grad.addColorStop(0, `rgba(254, 249, 195, ${0.18 + eased * 0.14})`);
    grad.addColorStop(0.65, `rgba(250, 204, 21, ${0.08 + eased * 0.1})`);
    grad.addColorStop(1, "rgba(249, 115, 22, 0.02)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(lx, ly, curRadPx, 0, Math.PI * 2);
    ctx.fill();

    // Outer max-radius target ring
    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(ts * 0.0007);
    ctx.strokeStyle = "rgba(250, 204, 21, 0.52)";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([7, 5]);
    ctx.beginPath();
    ctx.arc(0, 0, radPx, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Expanding inner charge ring
    ctx.strokeStyle = `rgba(254, 240, 138, ${0.65 + eased * 0.3})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(lx, ly, curRadPx, 0, Math.PI * 2);
    ctx.stroke();

    // Center focal point for the incoming beam
    ctx.fillStyle = `rgba(255, 255, 255, ${0.45 + eased * 0.45})`;
    ctx.beginPath();
    ctx.arc(lx, ly, 3 + eased * 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  if (entity.retributionTimer > 0) {
    if (entity.heroClass === "reaver") {
      const shroudMeta = VFX_SHEET_META.vfx_reaver_shroud_front;
      if (shroudMeta && (assets.vfx_reaver_shroud_front || assets.vfx_reaver_shroud_glow)) {
        const frameIdx = Math.floor((ts * 0.022) % shroudMeta.frames);
        const dw = 92;
        const dh = 92;
        const sx = entity.x * TILE_SIZE - dw * 0.5;
        const sy = entity.y * TILE_SIZE + 14 - ez * 0.5 - dh * 0.82;
        ctx.save();
        if (entity !== runtime.state?.player) {
          ctx.globalAlpha = 0.92;
          if (assets.vfx_reaver_shroud_ground) drawGridVfxFrame(ctx, assets.vfx_reaver_shroud_ground, shroudMeta, frameIdx, sx, sy, dw, dh);
          if (assets.vfx_reaver_shroud_behind) drawGridVfxFrame(ctx, assets.vfx_reaver_shroud_behind, shroudMeta, frameIdx, sx, sy, dw, dh);
        }
        ctx.globalAlpha = 0.95;
        if (assets.vfx_reaver_shroud_front) drawGridVfxFrame(ctx, assets.vfx_reaver_shroud_front, shroudMeta, frameIdx, sx, sy, dw, dh);
        if (assets.vfx_reaver_shroud_glow) {
          ctx.globalCompositeOperation = "lighter";
          ctx.globalAlpha = 0.85;
          drawGridVfxFrame(ctx, assets.vfx_reaver_shroud_glow, shroudMeta, frameIdx, sx, sy, dw, dh);
        }
        ctx.restore();
      }
    } else {
      const radPx = (entity.retributionRadius || 2.1) * TILE_SIZE;
      ctx.save();
      if (assets.vfx_damage_aoe_field) {
        ctx.imageSmoothingEnabled = false;
        ctx.globalAlpha = 0.72 + Math.sin(ts * 0.01) * 0.15;
        ctx.translate(entity.x * TILE_SIZE, entity.y * TILE_SIZE);
        ctx.rotate(ts * 0.001);
        const sz = radPx * 2.12;
        ctx.drawImage(assets.vfx_damage_aoe_field, -sz / 2, -sz / 2, sz, sz);
      } else {
        ctx.strokeStyle = `rgba(239, 68, 68, ${0.55 + Math.sin(ts * 0.012) * 0.25})`;
        ctx.lineWidth = 2.2;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.arc(entity.x * TILE_SIZE, entity.y * TILE_SIZE, radPx, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  if (entity.tempAtkTimer > 0 && entity !== runtime.state?.player) {
    drawPowerUpAura(ctx, assets, ts, entity, ez);
  }
  if (entity.hasteTimer > 0 && entity !== runtime.state?.player) {
    drawHasteRegenAura(ctx, assets, ts, entity, ez);
  }

  if (entity.tempDefTimer > 0 && !(entity.manaShieldTimer > 0) && entity.heroClass !== "reaver") {
    ctx.save();
    if (assets.vfx_aegis_guard) {
      ctx.imageSmoothingEnabled = false;
      ctx.globalAlpha = 0.85 + Math.sin(ts * 0.01) * 0.12;
      ctx.translate(entity.x * TILE_SIZE, entity.y * TILE_SIZE - ez * 0.5);
      ctx.rotate(ts * 0.0022);
      ctx.drawImage(assets.vfx_aegis_guard, -32, -32, 64, 64);
    } else {
      ctx.strokeStyle = `rgba(250, 204, 21, ${0.55 + Math.sin(ts * 0.01) * 0.25})`;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(entity.x * TILE_SIZE, entity.y * TILE_SIZE - ez * 0.5, 19, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  if ((entity.pvpDmgTimer || 0) > 0) {
    ctx.save();
    ctx.strokeStyle = `rgba(250, 204, 21, ${0.65 + Math.sin(ts * 0.014) * 0.25})`;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(entity.x * TILE_SIZE, entity.y * TILE_SIZE - ez * 0.5, 22, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  if ((entity.regenTimer || 0) > 0) {
    ctx.save();
    ctx.strokeStyle = `rgba(34, 197, 94, ${0.65 + Math.sin(ts * 0.012) * 0.25})`;
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.arc(entity.x * TILE_SIZE, entity.y * TILE_SIZE - ez * 0.5, 20, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

function drawManaShieldVisual(ctx, assets, ts, x, y, zOffset, timer) {
  const fade = timer < 0.8 ? Math.max(0, timer / 0.8) : 1;
  const sx = x * TILE_SIZE;
  const sy = y * TILE_SIZE - zOffset;
  ctx.save();
  ctx.globalAlpha = fade * (0.7 + Math.sin(ts * 0.012) * 0.15);
  ctx.strokeStyle = "#818cf8";
  ctx.fillStyle = "rgba(99, 102, 241, 0.12)";
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.ellipse(sx, sy + 14, 21, 8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  if (assets.vfx_magic_motes) {
    const mMeta = VFX_SHEET_META.vfx_magic_motes;
    const mFrame = Math.floor((ts * 0.016) % mMeta.frames);
    ctx.globalAlpha = fade * 0.85;
    drawGridVfxFrame(ctx, assets.vfx_magic_motes, mMeta, mFrame, sx - 32, sy - 38, 64, 64);
  }
  ctx.restore();
}

export function renderMinimap() {
  const mmCanvas = document.getElementById("minimap-canvas");
  const s = runtime.state;
  if (!mmCanvas || !s) return;
  const mCtx = mmCanvas.getContext("2d");
  const mw = mmCanvas.width;
  const mh = mmCanvas.height;
  const sx = mw / MAP_W;
  const sy = mh / MAP_H;

  mCtx.fillStyle = "#06080d";
  mCtx.fillRect(0, 0, mw, mh);

  const lvl = s.level;
  const floorCleared = !lvl.isPvp && (lvl.enemies?.length || 0) === 0;
  for (let y = 0; y < MAP_H; y++) {
    for (let x = 0; x < MAP_W; x++) {
      if (!lvl.explored[y][x]) continue;
      const tile = lvl.grid[y][x];
      if (tile === TILE.WALL) mCtx.fillStyle = "#1a2030";
      else if (tile === TILE.STAIRS) {
        if (floorCleared) {
          const blink = Math.sin(performance.now() * 0.009) > 0;
          mCtx.fillStyle = blink ? "#fde047" : "#38bdf8";
        } else {
          mCtx.fillStyle = "#38bdf8";
        }
      }
      else mCtx.fillStyle = lvl.visible[y][x] ? "#4b5b7c" : "#1e2638";
      mCtx.fillRect(Math.floor(x * sx), Math.floor(y * sy), Math.ceil(sx), Math.ceil(sy));
    }
  }

  if (floorCleared && lvl.stairsPos && lvl.explored[lvl.stairsPos.y]?.[lvl.stairsPos.x]) {
    const blink = Math.sin(performance.now() * 0.009) > 0;
    mCtx.save();
    mCtx.strokeStyle = blink ? "#fde047" : "#38bdf8";
    mCtx.lineWidth = 1.4;
    mCtx.strokeRect(
      (lvl.stairsPos.x + 0.5) * sx - (blink ? 3.5 : 2.5),
      (lvl.stairsPos.y + 0.5) * sy - (blink ? 3.5 : 2.5),
      blink ? 7 : 5,
      blink ? 7 : 5
    );
    mCtx.restore();
  }

  if (lvl.isBossFloor && lvl.rooms?.length) {
    const br = lvl.rooms[lvl.rooms.length - 1];
    if (lvl.explored[br.cy]?.[br.cx]) {
      mCtx.strokeStyle = "#ef4444";
      mCtx.lineWidth = 1;
      mCtx.strokeRect(br.x * sx, br.y * sy, br.w * sx, br.h * sy);
    }
  }

  if (Array.isArray(lvl.shops)) {
    for (const shop of lvl.shops) {
      if (!lvl.explored[shop.y]?.[shop.x]) continue;
      mCtx.fillStyle = "#fb923c";
      mCtx.fillRect((shop.x + 0.5) * sx - 2, (shop.y + 0.5) * sy - 2, 4, 4);
    }
  }

  for (const pr of lvl.props || []) {
    if (!lvl.explored[pr.y]?.[pr.x]) continue;
    if (pr.kind === "shrine" && !pr.used) {
      mCtx.fillStyle = "#c084fc";
      mCtx.fillRect((pr.x + 0.5) * sx - 1.5, (pr.y + 0.5) * sy - 1.5, 3, 3);
    } else if (pr.kind === "anvil") {
      mCtx.fillStyle = "#f97316";
      mCtx.fillRect((pr.x + 0.5) * sx - 1.5, (pr.y + 0.5) * sy - 1.5, 3, 3);
    }
  }

  if (Array.isArray(lvl.groundItems)) {
    for (const gItem of lvl.groundItems) {
      const gx = Math.floor(gItem.x);
      const gy = Math.floor(gItem.y);
      if (!lvl.explored[gy]?.[gx]) continue;
      mCtx.fillStyle = getRarityInfo(gItem.item).color;
      mCtx.fillRect(gItem.x * sx - 1.5, gItem.y * sy - 1.5, 3, 3);
    }
  }

  if (!s.isPvp && Array.isArray(lvl.enemies)) {
    const remaining = lvl.enemies.filter((e) => !e.isBoss && !e.isClone && e.hp > 0);
    if (remaining.length > 0 && remaining.length <= 3) {
      const pulse = Math.sin(performance.now() * 0.01) > 0;
      mCtx.fillStyle = pulse ? "#ef4444" : "#fca5a5";
      for (const e of remaining) {
        mCtx.fillRect(e.x * sx - 2, e.y * sy - 2, 4, 4);
      }
    }
  }

  if (s.bossKeyDrop) {
    mCtx.fillStyle = "#facc15";
    mCtx.fillRect(s.bossKeyDrop.x * sx - 1.5, s.bossKeyDrop.y * sy - 1.5, 3, 3);
  }

  mCtx.fillStyle = "#22d3ee";
  mCtx.fillRect(s.player.x * sx - 2, s.player.y * sy - 2, 4, 4);
}
