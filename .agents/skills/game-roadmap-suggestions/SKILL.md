---
name: game-roadmap-suggestions
description: >-
  Persistent feature roadmap and saved improvement suggestions for Chronicles of the Shattered Crown.
  Activate whenever the user asks for game suggestions, next feature ideas, roadmap items,
  or wants to recall previous suggestions and add new ones.
---

# Chronicles of the Shattered Crown — Saved Game Suggestions

When the user asks for suggestions for the game:
1. Present the **Pending Saved Suggestions** below (noting what is already completed).
2. Check `GAME_VERSION` and recent `PATCH_NOTES` in `src/data/patchNotes.ts` so you don't suggest anything already implemented.
3. Add **fresh, new suggestions** tailored to the current state of the game, and update this file whenever the user asks to save new ones or marks items done.

---

## Pending Saved Suggestions (from v.1.5.0)

### 1. Gameplay & Replayability
- **Boss Rush Mode:**
  Since there are already 4 Act bosses with 2-phase cinematics (`royal_goblin`, `foundry_executioner`, `void_king`, `mirror_self`) and arena building in `src/pvp/pvp.js`, a **Boss Rush** mode (fight all 4 bosses back-to-back with preset or carried-over gear) would be relatively lightweight to build and great for testing builds.
- **Daily / Seeded Runs or Challenge Modifiers:**
  Adding optional run modifiers (e.g., *Glass Cannon*, *Double Elites*, *No Potions / High Lifesteal*) or a **Daily Seeded Dungeon** with a local/PvP-server leaderboard would give players a strong reason to replay after clearing Act IV.

### 2. 1v1 PvP & Multiplayer
- **2v2 or Co-op Boss Raid (Longer-term):**
  Since `server.js` already handles WebSocket rooms and state sync, a 2-player co-op dungeon or co-op Boss Rush would be a strong draw for LAN/mobile play.

### 3. UX & Loadouts
- **Build Loadout Presets / Favorite Skills:**
  Players who switch between PvE and PvP (or different acts) could save 2–3 skill/equipment presets per class instead of re-equipping manually.

---

## Completed Suggestions
- **4th Hero Class — Crimson Reaver (Blood Warlock)** *(Completed in v.1.4.0–v.1.4.1)*:
  Added Crimson Reaver with Blood Magic HP-cost mechanics, 3 class sets, and class-based relics.
- **Phaser 3 WebGL Combat Juice, Light2D & Cinematic Boss Intros** *(Completed in v.1.4.2)*:
  Added Phaser 3 Light2D biome moods, hit-stop frames, directional impact streaks, and cinematic boss introductions.
- **Combat Feel & Accessibility Options** *(Completed in v.1.4.2)*:
  Added Screen Shake Intensity (`Full` / `Low` / `Off`), Compact Damage Numbers (`1.3k`), and magnetic Auto-Pickup Potions toggles.
- **Bot / AI Sparring Opponent in PvP + Instant Rematch & Match Stats** *(Completed in v.1.4.2–v.1.5.0)*:
  Added Solo vs AI sparring in Arena, instant rematch flow, and post-match stats.
- **Skill Tester Sandbox / Practice Dummy Room** *(Completed in v.1.5.0)*:
  Added solo Skill Tester Sandbox in Arena -> Solo vs AI with live Class & 3+1 Skill swapping, No Cooldown toggle, Idle Dummy / Active AI toggle, and live DPS readout.
- **Hook Wars Multiplayer Mode & Mode Carousel** *(Completed in v.1.5.0)*:
  Added split-river 2.5D Hook Wars (Online, Wi-Fi LAN, Solo vs Hook Bot) and interactive Mode Carousel.
- **Mobile FPS & WebGL/Canvas Performance Optimization** *(Completed in v.1.5.0+)*:
  Disabled heavy mobile PostFX FBO passes (bloom / non-urgent vignette / inactive color matrix), added camera-frustum tile/prop culling, cached DOM geometry & torch sorting, capped mobile Light2D lights, removed mobile 2D `ctx.filter` / `shadowBlur` chains, and defaulted fresh mobile profiles to `"medium"` graphics quality.
- **Automated Logic Tests Beyond Syntax Checks** *(Completed in v.1.3.2.8 Beta)*:
  Added `node:test` suites in `tests/state.test.mjs`, `tests/combat.test.mjs`, and `tests/pvp-server.test.mjs` wired into `npm test`.
