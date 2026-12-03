import type { PatchNoteEntry } from "./types.ts";

export const GAME_VERSION = "v.1.5.0.6";

export const HERO_PATCH_NOTES: PatchNoteEntry[] = [
  {
    version: "v.1.4.1 Beta",
    title: "Crimson Reaver Overhaul, Bloodmoon VFX & Class-Based Relics",
    notes: [
      "Crimson Reaver Resource Rework: Lowered starting MP (15 base MP), removed level-up MP growth (+0 MP/lv), and slowed MP regen (7.2s) so Reaver relies on HP via Blood Magic.",
      "Sanguine Thirst (3rd Hit): Unleashes a non-piercing Sanguine Wave that bursts on first impact (enemy, object, or wall) into a directional Blood Splash AoE with Bleed.",
      "Crimson Vortex: Reworked into a crimson vortex pillar with dripping blood overlay, dealing slow + sustained DPS + Bleed DoT (no instant impact burst).",
      "Hematic Shroud & Pact of the Chalice: Added layered Bloodmoon 3D blood-spiral aura (Hematic Shroud), rising crimson buff chevrons (Pact of the Chalice), full crimson cast flash, and pulsing neon crimson silhouette outline.",
      "Crimson Eclipse (ULT): Now costs 25% current HP (0 MP) and channels a 2.5s Blood Moon ritual circle with swirling bats that slows foes and inflicts movement rupture damage + Bleed before detonating and healing 25% of damage dealt.",
      "Sanguine Chains & Feast of the Warlock: Upgraded with crimson whip-lash & shadow-tendril VFX, Doom Mark skulls, and scythe/spin melee slashes.",
      "Class-Based Relics & Rarity Effects: Added Sanguine Bleed rarity effect for Reaver weapons/chalices, converted Royal Golden Chalice into an equippable Legendary Reaver chalice, filtered all relic rolls by hero class, and added 6 class relics (Blood Pact Sigil, Hemorrhage Crest, Crimson Chalice, Radiant Bulwark, Arcane Prism, Windrunner Feather) plus chain lightning VFX & floating text on relic procs.",
    ],
  },
  {
    version: "v.1.4.0 Beta",
    title: "New 4th Hero Class: Crimson Reaver (Blood Warlock)",
    notes: [
      "Base Stats & Growth: +6 HP, +4 MP, +2 ATK, +1 DEF, +3% CRIT, +0.25 Speed. Level-up: +9 HP, +4 MP, +1 ATK (+2 every 3rd lv), +1 DEF (2/3 lvs). Starter Gear: Crimson War-Scythe & Iron Blood Chalice.",
      "Passive — Sanguine Thirst: Every 3rd melee strike cleaves in a wider crimson arc (1.85 tile reach, +25% DMG) and leeches 6% Max HP (4% in PvP).",
      "Dash — Bloodstep (0 MP, 6.0s CD): Phase-dash in crimson mist, slashing enemies in your path for 90% ATK and healing +3 HP per hit.",
      "Skill 1a — Sanguine Reap (5 MP, 4.6–3.1s CD): Crimson scythe arc dealing 125%–180% ATK (+4–12) and healing 25% of damage dealt (up to 22% Max HP).",
      "Skill 1b — Blood Lance (5 MP, 5.0–3.5s CD): Piercing lance dealing 115%–168% ATK (+3–11), inflicting 3.0s Bleed, and restoring +2 MP per foe pierced.",
      "Skill 2a — Crimson Vortex (7 MP, 7.2–5.1s CD): 3.0s Blood Vortex (2.3 tile radius) that slows & pulls foes inward for 130%–195% ATK (+4–11) total DPS + 2 HP heal per pulse.",
      "Skill 2b — Sanguine Chains (6 MP, 7.8–5.4s CD): Lash blood chains dealing 105%–150% ATK (+3–10), stunning foes for 1.0–1.5s and yanking them into melee range.",
      "Skill 3a — Pact of the Chalice (6 MP, 11.0–7.5s CD): Sacrifice 10% current HP for +22%–42% ATK, +0.45–0.90 Speed, and +3 HP lifesteal per hit for 5.0s.",
      "Skill 3b — Hematic Shroud (7 MP, 10.5–7.2s CD): Blood barrier granting +8–18 DEF, 30%–50% damage reflection for 4.5s, and +8% Max HP heal.",
      "Ultimate 4a — Crimson Eclipse (13 MP, 15.0–11.0s CD): Detonate a 3.4–4.2 tile blood nova for 225%–340% ATK (+12–28) + 1.3–1.75s stun, healing 15% Max HP.",
      "Ultimate 4b — Feast of the Warlock (13 MP, 15.5–11.5s CD): 2.0s crimson soul-feast unleashing rapid AoE slashes (70%–102% ATK + 4–10 every 0.4s), +4 HP leech per hit & haste.",
      "Item Set 1 — Crimson Reaver Set (2pc: +5 ATK, +18 Max HP, +4% CRIT): Crimson War-Scythe -> Crimson Eclipse Scythe & Iron Blood Chalice -> Sovereign Blood Grail.",
      "Item Set 2 — Bloodmoon Set (2pc: +4 ATK, +7% CRIT, +0.25 Speed): Bloodmoon Sickle -> Lunar Executioner & Moonlit Vial -> Eclipse Urn.",
      "Item Set 3 — Abyssal Warlock Set (2pc: +5 ATK, +14 Max HP, +16 Max MP): Hexed Bone-Scythe -> Netherworld Reaper & Ashen Skull-Cup -> Grimoire of Crimson Feast.",
    ],
  },
  {
    version: "v.1.3.2.8 Beta",
    title: "Skill Channeling & Charge Attack Polish",
    notes: [
      "Channel & Charge Guard: Basic attacks are now disabled while channeling or charging skills (Pyroclast Beam, Valiant Charge, Radiant Cleave, Divine Cataclysm, Skyfall Judgment).",
      "Aim & Redirect Preserved: Attack wheel still aims Pyroclast Beam and redirects Valiant Charge during windup.",
      "Gale Force (Ranger): Still allows basic attacks while active.",
    ],
  },
  {
    version: "v.1.3.2.7 Beta",
    title: "Archmage — Pyroclast Beam & Inferno Vortex Reworks",
    notes: [
      "Pyroclast Beam (Archmage Skill 1): Sustained beam damage now ramps up over time (+22% per consecutive tick, up to 2.10x) while locked onto an enemy, and applies a lingering 2.5s Pyro Burn DoT.",
      "Inferno Vortex (Archmage Skill 2): Removed initial cast/impact burst damage. Now slows enemies inside the vortex, lasts longer (3.2s), deals balanced sustained vortex DPS + Inferno Burn DoT, and caps its visual/zone growth at a fixed max size.",
    ],
  },
  {
    version: "v.1.3.2.3 Beta",
    title: "Archmage — Tempest Field & Inferno Vortex Reworks",
    notes: [
      "Tempest Field (Archmage Skill 3): Now stays locked onto your hero while moving, smoothly expands from 2.1 to 3.6 tiles over 3.6s, and leaves crackling electric ground marks behind for 2.4s.",
      "Inferno Vortex (Archmage Skill 2): Reworked to land as a compact vortex that smoothly expands outward over 2.0s (0.55x → 1.25x radius), scorching enemies caught in its growing blast.",
      "Hero Level Cap: Heroes now cap cleanly at Level 30.",
    ],
  },
  {
    version: "v.1.3.2.0 Beta",
    title: "Gilded Knight — Divine Cataclysm Rework & Class Mobility",
    notes: [
      "Divine Cataclysm (Gilded Knight Ultimate): While charging, nearby enemies are slowed and gently pulled toward you. On impact, enemies closer to the center take higher damage (up to 135% DMG at center). PvP charge time reduced to 1.05s.",
      "Dash Rework (All Heroes): Dash no longer costs MP (0 MP) and uses a 6.0s base cooldown (reducible down to 3.6s via shrines and NPCs).",
      "Shrines & NPCs: Replaced Dash MP cost reductions with +1 MP Regen / tick bonuses.",
      "Accessories for All Classes: Rings and Necklaces (including set accessories) can now be equipped by any hero class.",
    ],
  },
];

export const PATCH_NOTES: PatchNoteEntry[] = [
  {
    version: "v.1.5.0.6",
    title: "Cloudflare APAC Relay, Quick Match, Lobby Redesign & Hook Wars Next-Tier",
    notes: [
      "Low-Latency Cloudflare APAC Online Relay: Migrated the default Online WebSocket relay to a Singapore-pinned Cloudflare Workers + Durable Objects hub (wss://shattered-crown-pvp.shatteredcrown-rpg.workers.dev/ws) with ~28Hz ping-aware velocity extrapolation and hook cast lag compensation.",
      "1-Tap Quick Match & 2-Column Lobby Redesign: Added ⚡ Quick Match automatic pairing for Online & LAN lobbies and rebuilt the PvP/Co-op/Hook Wars modal into a clean 2-column split dashboard.",
      "Hook Wars Upgrade Shop, Overtime & Events: Added Mid-Match Gold & SPD/RNG/DMG/DASH upgrades, AI Bot upgrade scaling (Hard/Nightmare), Sudden Death 1-Shot Overtime, First to 5/10 Kills mode, Mid-Air Hook Clash parries, Double Rune Surge & Frenzy arena events, and Quick Emotes.",
      "PvP-Only Hook Wars Career & Match History: Track Career Accuracy %, Hooks Landed, Clashes, Best Win Streak, W-L record, and last 10 Online/LAN matches (Solo AI excluded) plus slimmed Hook Wars HUD and offscreen enemy/rune edge pointers.",
      "Mobile FPS, Touch Controls & Build Trim: Added Resolution Scale, Touch Opacity slider, Thumb Spacing presets, offscreen river arena caching, and pruned 21.4 MB of unused raw asset files from sync builds.",
    ],
  },
  {
    version: "v.1.5.0.5",
    title: "Hook Wars HUD Redesign, 1-Shot Callouts, Freeze Fix & AI Difficulty",
    notes: [
      "Dedicated Hook Wars HUD: Redesigned the arena HUD with 2-hit segmented HP bars (2 HITS / 1-HIT!), a live center kill scoreboard, arena name, river rune spawn/live ticker, and Hook/Dash cooldown, accuracy, streak, and active rune pills.",
      "Hit & 1-Shot Callout Indicators: Added high-contrast callout banners, screen-edge flashes, and camera shake to distinguish 1-Shot Headshots, Crimson 1-Shots, Finishing Kills, Frost Hits, Normal 2-Hit Hooks, Aegis Blocks, and incoming hits.",
      "All-Maps Freeze Fix: Fixed a frame-loop ReferenceError that caused PvP, Co-op Boss Raid, and Hook Wars arenas (including Molten Foundry & Abyssal Void Rift) to freeze.",
      "4-Tier AI Bot Difficulty: Added Easy, Normal, Hard, and Nightmare difficulty selection across Solo 1v1 PvP, Solo Hook Wars vs AI Butcher, and Solo Co-op Raid + AI Ally, with Instant Rematch support.",
    ],
  },
  {
    version: "v.1.5.0.4",
    title: "Hook Wars Drag-to-Cancel, Rune Badge, Random Arena & Flowing Runes",
    notes: [
      "MOBA Drag-to-Cancel: Added a Drag-to-Cancel zone (`#touch-hook-cancel`) for mobile Hook Wars hold-to-aim controls.",
      "Active Rune Buff Badge: Added a live active rune sprite & countdown timer badge (`#hook-rune-badge`) during Hook Wars matches.",
      "Random Arena, Flowing Runes, Respawn Fix & Stats: Added a Random Arena option for Solo AI & Online Hook Wars, river runes that drift downstream with the current, immediate hook reset on death, post-match Hook Accuracy / Longest Hook / Best Streak / Runes Snatched stats, and Headshot SFX.",
    ],
  },
  {
    version: "v.1.5.0.3",
    title: "Mobile Hook Wars Hold-to-Aim Controls & Android Auto-Installer Fix",
    notes: [
      "Mobile Hook Wars Overhaul: Removed the mobile attack wheel and extra skill buttons in Hook Wars — now only Hook and Dash appear on the right.",
      "Hold-to-Aim & Landing Indicator: Hold and drag the Hook button to aim 360° with a live skillshot corridor and pulsing landing highlight reticle (with enemy lock-on, rune lock-on, crate block, Twin Hook V-spread, and Void Rift bounce previews), then release to cast.",
      "Android APK Auto-Installer Fix: Hardened in-app APK package installer launch with foreground Activity intent + fallback, automatic install resume after granting 'Install unknown apps', an 'Open Installer' retry button, and cache-busted APK downloads.",
    ],
  },
  {
    version: "v.1.5.0.2",
    title: "Hook Wars Map Pack (3 Arenas) & 6-Rune Pack",
    notes: [
      "Hook Wars Map Pack: Added 3 selectable Hook Wars arenas across Solo vs Bot, Online, and Wi-Fi LAN — Emerald River Gorge (Classic), Molten Foundry Chasm (Lava Divide & Heavy Cover), and Abyssal Void Rift (Crystal Ricochet Bumpers that bounce flying hooks off at reflection angles).",
      "Hook Wars 6-Rune Pack: Expanded center river runes to 6 powerups — Haste Hook, Long Hook, Crimson Hook, Twin Hook (fires 2 hooks in a V-spread), Frost Hook (650 DMG + 1.4s freeze), and Aegis Ward (emerald shield blocking the next incoming hook hit) — featuring custom neon rune sprite icons.",
    ],
  },
  {
    version: "v.1.5.0.1",
    title: "Mobile FPS Optimization, Boss Intro Camera Fix & Build Polish",
    notes: [
      "Mobile FPS & WebGL Optimization: Disabled heavy multi-pass Bloom and idle PostFX FBO passes on mobile, added camera-frustum tile & prop culling, cached canvas geometry & torch light sorting, capped mobile Light2D lights, and defaulted fresh mobile profiles to Medium graphics.",
      "2D Canvas Filter Optimization: Removed expensive mobile drop-shadow, shadowBlur, and per-frame VFX ctx.filter chains during combat and Crimson Reaver buffs.",
      "Boss Introduction Fix: Fixed a frame crash in renderFrame() during boss intros so the camera now smoothly centers on the boss for the drop-slam and intro banner before easing back to the hero.",
      "Faster Loading & Caching: Split Phaser 3 into a dedicated vendor bundle chunk for faster PWA and mobile reloads.",
    ],
  },
  {
    version: "v.1.5.0",
    title: "Hook Wars Mode, Astral & Imperial UI, Skill Tester Sandbox & PvP Polish",
    notes: [
      "New Multiplayer Mode — Hook Wars: Split-river 2.5D Hook Duel (Online, Wi-Fi LAN, and Solo vs Hook Bot) with selectable 1–5 min time limit (most hooks wins), 1.0s hook cooldown, 2.5s Dash cooldown, pull-along-chain physics, destructible cover crates, center River Runes (Haste, Long, Crimson), streak/distance callouts, and realistic hook & chain sprites.",
      "Multiplayer Mode Carousel & LAN Fixes: Converted the Choose Mode hub into a smooth interactive carousel with arrow/dot navigation and enabled full LAN (Wi-Fi) hosting & joining for Hook Wars.",
      "Boss Intro & Loading Screen Polish: Prevented bosses from acting during the loading screen and added cinematic boss introductions.",
      "All-New v1.5.0 Visual Refresh: Re-styled the Main Menu stage, crest halo, imperial buttons, frosted-glass HUD panels, skill bar glow, and PvP Arena cards in an Astral Obsidian & Imperial Gold palette.",
      "Skill Tester Sandbox: Added a solo sandbox in Arena -> Solo vs AI with instant entry, live Class & 3+1 Skill swapping, ⚡ No Cooldown mode, Idle Dummy / Active AI toggle, and live DPS readout.",
      "PvP & Visual Polish: Fixed Inferno Vortex multi-pulse hazard rendering, synced AI Meteor Strike landing & telegraph circle, updated Mana Shield to a crisp 0.72s cast hexagon flash, and updated Android APK download links to v2.",
    ],
  },
  {
    version: "v.1.4.2.0 Beta",
    title: "Phaser 3 WebGL Combat Juice, Boss Intro & Mobile UX Polish",
    notes: [
      "Phaser 3 Light2D & Biome Atmosphere: Added dynamic biome lighting moods (Act II furnace & Act III void pulses), Crimson Eclipse & Boss Phase 2 lighting shifts, and viewport-locked ambient particles.",
      "Hit-Stop & Directional Impact: Added 44–55ms hit-stop frames, directional slash streaks, heavy-crit knockback punch, and Ultimate camera zoom pulses.",
      "Cinematic Boss Intro: Reworked the Boss Encounter with animated letterbox bars, boss-centered camera framing & zoom, live aerial drop slam, and boss quotes/trait pills.",
      "Main Menu & Reaver Fix: Rebuilt the Main Menu around a dark-fantasy Citadel & Shattered Moon backdrop, and fixed Crimson Reaver starting MP (-5 -> 15 base MP).",
      "Mobile Settings Polish: Added Screen Shake Intensity (Full / Low / Off), Compact Damage Numbers (1.3k), and magnetic Auto-Pickup Potions toggles.",
    ],
  },
  {
    version: "v.1.4.1.1 Beta",
    title: "UI HUD Update — Skill Buff & Charging Icon Indicators",
    notes: [
      "Top-Left Active Skill HUD: Moved all active skill durations, buffs, and charging indicators below the Bag button so the center combat area stays completely clear.",
      "Rectangular Border-Progress Icons: Each active or charging skill now displays its skill icon inside a compact 34×34 rounded-rectangle tile with a glowing perimeter border progress ring and a small remaining-seconds countdown underneath.",
    ],
  },
  {
    version: "v.1.4.1 Beta",
    title: "Crimson Reaver VFX Overhaul, Class Relics, Charge Bar & EXP Balance",
    notes: [
      "Crimson Reaver Bloodmoon VFX & Kit Polish: Layered 3D Blood Spiral for Hematic Shroud, 2.5s charging Blood Moon Eclipse ritual (25% current HP cost, movement rupture + Bleed, heals 25% of damage dealt), crimson-flashing cast & neon silhouette glow, directional Blood Splash on 3rd-hit Sanguine Wave, and HP-focused Blood Magic MP tuning.",
      "Screen-Space Skill Charging Bar: Added a centered glowing charge progress indicator above the HUD for all charging skills (Crimson Eclipse, Skyfall Judgment, Radiant Cleave, Valiant Charge).",
      "Class-Based Relics & Relic VFX: Relics now roll per hero class with 6 new balanced class relics, animated chain lightning bolts for Stormcaller Sigil, and floating proc text across active relics.",
      "EXP Curve & Loot Polish: Smooth curved EXP scaling from lower to higher floors, Sanguine Bleed rarity bonus for Reaver gear, and Royal Golden Chalice converted into a balanced Legendary Reaver off-hand chalice.",
    ],
  },
  {
    version: "v.1.4.0.1 Beta",
    title: "UI Patches — Mobile PvP Lobby, 3D Hero Picker & Saved Presets",
    notes: [
      "PvP Room & Mobile Layout: Added safe-area inset support and smooth vertical scrolling for iPhone/small landscape & portrait screens, plus a compact 2x2 Arena map grid.",
      "Per-Card Class & Skill Buttons: Moved Change Class and Change Skills (3+1) directly onto your own Host/Challenger VS card to free up room space.",
      "3D Hero Carousel Modal: Clicking Change Class now opens a full-height 3D offset Hero Carousel (matching Singleplayer) with animated sprites, stat chips, and skill previews.",
      "Create Lobby Hero Presets: Replaced the Create Lobby map grid with your Saved Hero Preset card and persisted your hero & per-class skill loadouts in localStorage so they never reset between PvP sessions.",
    ],
  },
  {
    version: "v.1.4.0 Beta",
    title: "Crimson Reaver — 4th Playable Hero Class, 3D Hero Picker & Item Sets",
    icons: [
      { src: "assets/generated/reaver/reaver-skill-icons/128x128/reaver_1a_sanguine_reap.png", label: "Sanguine Reap" },
      { src: "assets/generated/reaver/reaver-skill-icons/128x128/reaver_1b_blood_lance.png", label: "Blood Lance" },
      { src: "assets/generated/reaver/reaver-skill-icons/128x128/reaver_2a_crimson_vortex.png", label: "Crimson Vortex" },
      { src: "assets/generated/reaver/reaver-skill-icons/128x128/reaver_2b_sanguine_chains.png", label: "Sanguine Chains" },
      { src: "assets/generated/reaver/reaver-skill-icons/128x128/reaver_3a_pact_of_the_chalice.png", label: "Pact of the Chalice" },
      { src: "assets/generated/reaver/reaver-skill-icons/128x128/reaver_3b_hematic_shroud.png", label: "Hematic Shroud" },
      { src: "assets/generated/reaver/reaver-skill-icons/128x128/reaver_ult_a_crimson_eclipse.png", label: "Crimson Eclipse" },
      { src: "assets/generated/reaver/reaver-skill-icons/128x128/reaver_ult_b_feast_of_the_warlock.png", label: "Feast of the Warlock" },
      { src: "assets/generated/reaver-items/128x128/reaver_weapon_legendary.png", label: "Reaver Scythes" },
      { src: "assets/generated/reaver-items/128x128/reaver_sub_legendary.png", label: "Blood Chalices" },
    ],
    notes: [
      "4th Hero Class — Crimson Reaver (Blood Warlock): +6 HP, +4 MP, +2 ATK, +1 DEF, +3% CRIT, +0.25 Speed (+9 HP, +4 MP, +1–2 ATK, +0–1 DEF per level). Playable in PvE, 1v1 PvP, and Act IV Mirror Boss with custom 4-frame idle/walk/attack/dash sprites.",
      "Passive — Sanguine Thirst: Every 3rd melee strike cleaves in a wider crimson arc (1.85 tile reach, +25% DMG) and leeches 6% Max HP (4% in PvP).",
      "Dash — Bloodstep (0 MP, 6.0s CD): Phase-dash in crimson mist, slashing enemies in your path for 90% ATK and healing +3 HP per hit.",
      "Skill 1a — Sanguine Reap (5 MP, 4.6–3.1s CD): Crimson scythe arc dealing 125%–180% ATK (+4–12) and healing 25% of damage dealt (up to 22% Max HP).",
      "Skill 1b — Blood Lance (5 MP, 5.0–3.5s CD): Piercing crimson lance dealing 115%–168% ATK (+3–11), inflicting 3.0s Bleed, and restoring +2 MP per foe pierced.",
      "Skill 2a — Crimson Vortex (7 MP, 7.2–5.1s CD): 3.0s Blood Vortex (2.3 tile radius) that slows & pulls foes inward for 130%–195% ATK (+4–11) total DPS + 2 HP heal per pulse hit.",
      "Skill 2b — Sanguine Chains (6 MP, 7.8–5.4s CD): Lash blood chains dealing 105%–150% ATK (+3–10), stunning foes for 1.0–1.5s and yanking them into melee range.",
      "Skill 3a — Pact of the Chalice (6 MP, 11.0–7.5s CD): Sacrifice 10% current HP for +22%–42% ATK, +0.45–0.90 Speed, and +3 HP lifesteal per hit for 5.0s.",
      "Skill 3b — Hematic Shroud (7 MP, 10.5–7.2s CD): Blood barrier granting +8–18 DEF, 30%–50% damage reflection for 4.5s, and +8% Max HP heal.",
      "Ultimate 4a — Crimson Eclipse (13 MP, 15.0–11.0s CD): Detonate a 3.4–4.2 tile blood nova for 225%–340% ATK (+12–28) + 1.3–1.75s stun, healing 15% Max HP.",
      "Ultimate 4b — Feast of the Warlock (13 MP, 15.5–11.5s CD): 2.0s crimson soul-feast unleashing rapid AoE slashes (70%–102% ATK + 4–10 every 0.4s), +4 HP leech per hit & haste.",
      "Item Set 1 — Crimson Reaver Set (2pc: +5 ATK, +18 Max HP, +4% CRIT): Crimson War-Scythe -> Blood-Edge Scythe -> Sanguine Harvester -> Crimson Eclipse Scythe & Iron Blood Chalice -> Vampiric Goblet -> Chalice of Crimson Pact -> Sovereign Blood Grail.",
      "Item Set 2 — Bloodmoon Set (2pc: +4 ATK, +7% CRIT, +0.25 Speed): Bloodmoon Sickle -> Duskfang Reaver -> Bloodmoon Crescent -> Lunar Executioner & Moonlit Vial -> Crimson Censer -> Bloodmoon Reliquary -> Eclipse Urn.",
      "Item Set 3 — Abyssal Warlock Set (2pc: +5 ATK, +14 Max HP, +16 Max MP): Hexed Bone-Scythe -> Soulrend Glaive -> Warlock's Dread-Scythe -> Netherworld Reaper & Ashen Skull-Cup -> Runed Blood-Vessel -> Abyssal Soul-Chalice -> Grimoire of Crimson Feast.",
      "3D Hero Picker Carousel, Silhouettes & Tests: Rebuilt Hero Selection into a 3D Coverflow carousel with Random Hero & NEW v1.4.0 spotlight, added Reaver scythe/chalice inventory silhouettes, custom 4-frame VFX + WAV SFX, and an automated Node test suite.",
    ],
  },
  {
    version: "v.1.3.2.8 Beta",
    title: "Mobile Optimization, Shop/Forge Polish & Skill Casting Update",
    icons: [
      { src: "assets/generated/skill_pyro_beam.png", label: "Skill Casting Polish" },
      { src: "assets/effects/lightning/thunderclap/lit/grid/sprite-sheet.png", label: "Thunderclap VFX" },
      { src: "assets/jan_gamedev_logo.jpg", label: "Updater & Stability" },
    ],
    notes: [
      "Mobile Stability & In-Game Performance: Pooled WebAudio SFX buffers/voices, skipped hidden-drawer DOM rebuilds during combat, paused background canvas rendering, and disabled mobile shadowBlur passes.",
      "Shop & Forge Mobile Polish: Removed the idle green Shop banner so 5x4 grids fill cleanly, added a red clickable Inventory Full button, and hid desktop [Space] hints on touchscreens.",
      "Updater & Skill Casting: Added Redownload APK and a cleaner Check for Updates modal; disabled basic attacks during channeled/charged skills while keeping aim/redirect and Gale Force attacks.",
    ],
  },
  {
    version: "v.1.3.2.7 Beta",
    title: "Mobile Touch Drag-to-Equip, Menu Polish & Lighter APK",
    icons: [
      { src: "assets/generated/slot_silhouettes/sword.png", label: "Touch Drag-to-Equip" },
      { src: "assets/generated/magic books/magic book _1.png", label: "Mobile Menu & Notes" },
      { src: "assets/generated/slot_silhouettes/shield.png", label: "Right-Click Guard" },
      { src: "assets/generated/game_logo.png", label: "Lighter OGG APK" },
    ],
    notes: [
      "Smooth Mobile Drag & Drop: Rebuilt inventory, equipment, and shortcut dragging for touchscreens with a floating item preview, glowing drop targets, and forgiving edge snapping so holding and dragging to equip or assign shortcuts works reliably.",
      "Mobile Main Menu & Patch Notes: Styled the mobile menu card to match the centered web layout with smooth vertical scrolling, moved Check Update & JAN GAMEDEV to the bottom-left, and added a tome icon to Patch Notes.",
      "Browser Context Menu Guard: Disabled right-click and long-press image-save menus on the game canvas and UI.",
      "Lighter Mobile Download: Converted background music tracks to OGG audio, cutting mobile app size in half.",
    ],
  },
  {
    version: "v.1.3.2.6 Beta",
    title: "Shop & Forge Bag Pages & HUD Alignment",
    notes: [
      "Shop & Forge Bag Pages: Added 20-slot pages with Back and Next arrows in Quartermaster Shop and Foundry Forge when your satchel holds more than 20 slots.",
      "Bag HUD Layout: Centered your Gold display and right-aligned the Gear Upgrade badge on the top-left Bag button.",
    ],
  },
  {
    version: "v.1.3.2.5 Beta",
    title: "Top-Left HUD Alignment Polish",
    notes: [
      "Top-Left HUD Alignment: Widened the Hero Profile row, HP/MP/EXP bars, and Bag + Gold + Gear Upgrade bar to a uniform width so every element lines up cleanly.",
    ],
  },
  {
    version: "v.1.3.2.4 Beta",
    title: "Boss HUD Polish, Shop/Forge Compare Toggle, Gold HUD & History Tracking",
    notes: [
      "Boss HUD Bar Overhaul: Moved Total Boss HP to top-right, Phase HP to bar center, x2/x1 inside the bar right, PHASE 1/2 badge outside upper-right, split Phase 1 (1/3 HP) & Phase 2 (full HP), and removed the redundant overhead boss HP bar.",
      "Shop & Forge Comparison + Toggle: Added Off-Class and Better Gear indicators in Quartermaster Shop, toggleable floating Equipped Comparison cards in both Shop and Foundry Forge, and [Space] hotkey for Consume / Use & Equip.",
      "Top-Left Gold HUD & Game History: Added Gold display to the top-left HUD bar, In Progress & Abandoned run tracking in Game History, and clean Sanctum Records summary cards.",
    ],
  },
  {
    version: "v.1.3.2.3 Beta",
    title: "2x Boss Phase 2 Cinematics, Scroll Set, Shop Compare & Game History",
    icons: [
      { src: "assets/spritecook-inventory-icons/scroll.png", label: "New Scrolls" },
      { src: "assets/exit_stairs_256x256.png", label: "Exit Stairs" },
      { src: "assets/generated/exit_stairs_256x256.png", label: "Act IV Stairs" },
      { src: "assets/generated/anvil_forge.png", label: "Runic Forge" },
    ],
    notes: [
      "2x Boss Health Bars & Phase 2 Cinematics: Bosses now display Phase 1 (x2) and Phase 2 bars; depleting Phase 1 freezes combat and triggers each boss's center transition (Goblin Jump, Knight Dash, Void King Teleport, Mirror Boss Flashbang + sound effects).",
      "New Floor-Scaled Scroll Set: Added Scroll of Vitality (HP Regen), Scroll of Mana Flow (MP Regen), Scroll of Swiftness (Move Speed), and Scroll of Precision (CRIT) alongside Scroll of Valor with colored scroll outlines and floor-scaled stats & costs.",
      "Shop & Forge Overhaul: Added a floating Equipped Item Comparison card to the left of selected Shop gear, click-anywhere pane focus with inactive pane dimming, off-class Forge indicators, and removed the Shop scrollbar.",
      "Mirror Boss, Boss 2 & Dungeons: Mirror Champion now matches your class & skills from Boss Intro with rapid smart combos; Kaelen (Boss 2) is centered and uses Iron Toss when pinned against a wall; Act IV uses class-themed Mirror tilesets.",
      "Game History, Quest Skill Select & Hero Patches: Added Main Menu Game History, 4-column Quest Skill Selection, Sanctum Well HP & MP regeneration callouts, and skill/item icons in Patch Notes.",
    ],
  },
  {
    version: "v.1.3.2.2 Beta",
    title: "Rarity Passive Effects, Malakor Fix, Lv 30 Cap & Audio/Dungeon Polish",
    notes: [
      "Higher-Rarity Gear Effects: Rare, Unique, and Legendary items now grant class- & slot-based passive bonuses — Weapons/Off-hands (Bleed or Arcane Burn on hit), Armor (-5/9/14% DMG taken), Helmet (+2/4/7 flat block), Boots (6/10/15% Dodge), Shields (12/20/30% Thorns), Rings (+1/2/4 HP regen), and Necklaces (+1/2/4 MP regen).",
      "Smooth Forge Glow (+1 to +6): Smoothed the radial aura and brightness progression from subtle (+1) up to radiant Celestial (+6).",
      "Malakor Boss Sprite & Intro Fix: Fixed Malakor, the Hollow King's appearance so he remains visible in combat and appears properly in the Boss Intro.",
      "Dungeon Readability & Level Cap: Darkened wall tiles for clearer floor contrast, added a pulsing exit compass arrow around the hero after clearing a floor + blinking exit beacon on the minimap, and capped Hero Level at 30.",
      "Audio Updates: Added custom Shield Block sound effects (with a 3s callout cooldown) and updated the peaceful exploration music.",
    ],
  },
  {
    version: "v.1.3.2.1 Beta",
    title: "Forge Glow Tiers (+1 to +6), Base Stat Compare & Escape Hotkey",
    notes: [
      "Forge Upgrade Badges & Animated Glow: Equipped Gear, Bag, Forge, and Shop slots now display +1 to +6 badges with progressively brighter animated item glow per level (Sky Blue +1, Emerald +2, Solar Gold +3, Arcane Violet +4, Mythic Crimson +5, Celestial Prismatic +6).",
      "Rarity-Scaled Forge Caps, Cost & Stats: Common & Uncommon cap at +3, Rare at +4, Unique at +5, and Legendary at +6, with both gold cost and stat bonuses scaling smoothly by rarity and forge level.",
      "Base vs. Forged Stat Comparison: Inspecting gear to equip now shows both the unforged Base stats and current Forged stats side-by-side.",
      "Escape Hotkey & Dungeon Visuals: Pressing Escape closes any open modal/drawer with a Close button; added custom Exit Stairs sprite and tuned Shielded enemy block SFX + 3s float cooldown.",
    ],
  },
  {
    version: "v.1.3.2.0 Beta",
    title: "Browser HUD, Bag & Forge Overhaul, PvP VFX Sync & Balance",
    notes: [
      "Browser HUD & 5 Quick Shortcuts: Fullscreen mobile-style HUD is now default on desktop browsers with a HUD Layout toggle in Settings (Auto / Browser HUD / Mobile HUD), 5 Quick Shortcut slots (Z/X/C/V/B) with browser-only hotkey badges above icons, and a persistent Floor indicator (Fl. N) next to the enemy tracker.",
      "Bag & Gear Overhaul: 20/20 base inventory slots, animated Hero + HP/MP/EXP/ATK/DEF/CRIT + tabbed Active Sets & Relics inside Bag, drag-to-equip/unequip/shortcut, Trash Mode with confirmation, and rarity-scaled Forge Tempering.",
      "Shop, Forge & Sanctum Well: Redesigned 2-column Shop & Foundry Forge modals with [Space] hotkey on focused items, dedicated Runic Anvil sprite, persistent Forge on boss floors, and interactive Sanctum Well with floor-scaled HP + MP restoration.",
      "Hero Info & Crown Shards: Reworked Hero Info modal with stats, passive, dash, skills, and custom Crown Shard artwork, plus separate Hero Patches in the Main Menu.",
      "Combat, Boss & PvP Polish: Hardened steel SFX/VFX on shielded enemy hits, centered Foundry Executioner boss sprite, balanced floor drop tables, and synced PvP enemy POV skill VFX + Frost/Blizzard freeze & shatter.",
    ],
  },
  {
    version: "v.1.3.1.8 Beta",
    title: "Exact Mouse Cursor Skill Targeting in Browser Mode",
    notes: [
      "Targeted Skills & Charges Follow Cursor: Valiant Charge, Radiant Cleave, and all targeted AoE/ground skills (Meteor Strike, Void Rift, Verdant Snare, Glacial Blizzard, etc.) now aim directly at the mouse cursor when playing in a browser (including mobile-width browser windows), while touch-only mobile targeting remains unchanged.",
    ],
  },
  {
    version: "v.1.3.1.7 Beta",
    title: "Browser Mouse Aiming in Mobile Mode",
    notes: [
      "Browser Mouse Aim & Facing: When playing in a narrow/mobile-sized browser window with a mouse, your aim arrow, character facing, and attacks/skills now follow the mouse cursor instead of movement direction, while touch-only mobile controls remain unchanged.",
    ],
  },
  {
    version: "v.1.3.1.6 Beta",
    title: "Mouse Attack Support in Mobile Browser Layout",
    notes: [
      "Browser Mouse Aim & Attack in Mobile Mode: Desktop/laptop browsers resized to mobile layout (<= 960px) now keep full mouse cursor aiming, left-click basic attacks, and target reticle active alongside the mobile HUD.",
    ],
  },
  {
    version: "v.1.3.1.5 Beta",
    title: "PvP Class Rebalance, Ready Lock & Uniform Skill Cards",
    notes: [
      "PvP Class & Skill Rebalance: Tuned base stats per class (Knight = 10 DEF bruiser, Mage = spell-caster, Ranger = fastest ATK SPD glass cannon) and rebalanced basic-attack vs skill multipliers.",
      "Ranger & Archmage Dash Polish: Ranger Quiver Dash grants +ATK SPD for 2s in PvP; Archmage Blink Step teleports with AoE damage; added direct Passive & Dash descriptions on hero cards.",
      "PvP Room & Loadout Polish: Locked room controls when Ready Up is active, randomized up to 10 single-use hidden traps per arena, and made 4-column PvP skill cards uniform size with per-column scrolling and clean PvP descriptions.",
    ],
  },
  {
    version: "v.1.3.1.4 Beta",
    title: "4-Column PvP Skill Select, Themed Arena Tiles & Match Flow Fixes",
    notes: [
      "4-Column PvP Skill Loadout: Replaced the PvE skill wizard in PvP with a dedicated 4-column skill selector (1st, 2nd, 3rd, Ultimate) showing all choices at a glance.",
      "Themed Arena Visuals & Hidden Traps: Added green moss (Goblin), orange forge (Sunken Foundry), blue arcane (Abyssal Sanctum), and crimson blood-stone (Crimson Courtyard) tile details + ambient tints; PvP traps are now invisible until stepped on and fade out.",
      "Random Power-Ups & Match Fixes: Power-up vials now spawn randomly away from the center with VFX, SFX, and spawn alerts; fixed Host-leave slot promotion, sprites facing each other, and post-match winner overlay reliability.",
    ],
  },
  {
    version: "v.1.3.1.3 Beta",
    title: "PvP Window Redesign, VS Matchup Cards & Themed Arena Hazards",
    notes: [
      "PvP Window Redesign: Replaced the cramped split browser with Join Match / + Create Lobby tabs, LAN Quick Setup strip, search filter, sticky footer CTA, and required Room Name validation.",
      "Non-Scrollable Room & VS Matchup Cards: Redesigned the in-game PvP room to fit on one screen with side-by-side Host vs Challenger matchup cards showing each fighter's animated sprite and 4-skill loadout.",
      "Themed PvP Arena Traps, Lava & Ambient: Added Poison Traps (Goblin Catacombs), Lava Tiles & Fire Traps (Sunken Foundry), Lightning Traps (Abyssal Sanctum), Stun-Bleed Traps (Crimson Courtyard), and ambient particles across all 4 arenas.",
    ],
  },
  {
    version: "v.1.3.1.2 Beta",
    title: "Mobile FPS Optimization, Graphics Quality Setting & Live Asset Sync",
    notes: [
      "Graphics Quality Setting (Default: High): Choose High (100% full skill VFX & particles), Medium, or Low in Settings to match your device.",
      "Zero-Downgrade Mobile Optimization: Cached torch & storm glow gradients, batched particle/text rendering, and off-screen viewport culling for smooth combo FPS.",
      "Live Asset Sync Fix: Synced all new pixel skill icons, Act IV Mirror Sanctum tiles, Knight dash, and enemy/boss animations to live builds.",
    ],
  },
  {
    version: "v.1.3.1.1 Beta",
    title: "Act IV Mirror Sanctum Overhaul, Freeze Combos & Visual/Audio Polish",
    icons: [
      { src: "assets/generated/skill_radiant_cleave.png", label: "Pixel Skill Icons" },
      { src: "assets/generated/skill_glacial_blizzard.png", label: "Blizzard Shatter" },
      { src: "assets/generated/skill_void_rift.png", label: "Void Sunder" },
    ],
    notes: [
      "Act IV Mirror Sanctum Overhaul: Brand-new obsidian sanctum tileset, random per-floor ambient room effects, tighter torchlight, faster mixed traps (including Mirror Curse), and tougher Void/Sentinel waves.",
      "Skill Reworks & Custom SFX: Frost Orb & Glacial Blizzard now combo cleanly (Slow → Freeze → Ice Shatter) with custom Blizzard, Frozen, and Shatter SFX; Void Rift applies Void Sunder + gravity stagger with its own SFX; Shield Bash mini-stuns on hit; and healing/mana buffs now regenerate smoothly over time.",
      "Visual & Animation Upgrades: Unified pixel-art style across all skill icons, new Knight slash combo & dash sprites, animated walk/attack sheets for Goblin Slinger, Clockwork Sentinel & Void Acolyte, and 4-state Lich animations for Malakor.",
      "Key Fixes: Fixed Pyroclast Beam mobile camera/visibility bug, cleared stale desktop aim reticle in mobile view, and fixed starting HP/MP to include starting gear bonuses.",
    ],
  },
  {
    version: "v.1.3.1.0 Beta",
    title: "New Mage Skills, Freeze-Encase & Item Pack Overhaul",
    icons: [
      { src: "assets/generated/skill_pyro_beam.png", label: "Pyroclast Beam" },
      { src: "assets/generated/skill_inferno_pillar.png", label: "Inferno Vortex" },
      { src: "assets/generated/skill_glacial_blizzard.png", label: "Glacial Blizzard" },
    ],
    notes: [
      "New Mage Elemental Skill Set & Freeze-Encase: Added Pyroclast Beam (Slot 1, sustained flame that follows your aim and burns 1.5% current HP), Inferno Vortex (Slot 2, burns 1.25% current HP for 3s), and Glacial Blizzard (Mage Ultimate: enemies staying over 1s are frozen, damaged, then slowed for 3s), plus directional AoE targeting when no enemy is in sight.",
      "Expanded Gear, Consumables & 3-Tier Vials: Added 4-tier rarity weapons, helmets, armor, boots, gauntlets, rings, necklaces, shields, and tomes; food drops & auto-gold keys/chalice; and Small/Medium/Large HP & MP vials (starting with Small Vials, with Shrines awarding random vial sizes).",
    ],
  },
  {
    version: "v.1.3.0.0 Beta",
    title: "Act IV Mirror Sanctum, Kaelen Boss & Stat Balance",
    notes: [
      "Act IV — The Mirror Sanctum (Floors 13–16): Extended the campaign from 12 to 16 floors with 4 Crown Shards, Endless Abyss at Floor 17+, and the new Mirror Champion boss that mirrors your class and 4 equipped skills.",
      "New Act II Boss — Kaelen, Foundry Executioner & Boss AI Overhaul: Replaces Sir Aurelius on Floor 8 with Executioner Dash, Judgment Bladefall, and Aegis Counter; bosses across all acts scale cooldowns, windups, and Phase 2 Enrage by difficulty.",
      "Single-Player ATK, CRIT & DEF Rebalance (PvP Unchanged): Differentiated class level-up growth, lowered PvE CRIT cap to 55% (1.40x basic-attack crits), and raised Boss HP/DEF with 18% basic-attack armor deflection.",
    ],
  },
  {
    version: "v.1.2.2.2 Beta",
    title: "Hold-to-Repeat Web Attack (Left Click & J)",
    notes: [
      "Hold-to-Repeat Basic Attack: Holding Left Click or the J key on desktop/web now continuously repeats basic attacks on cooldown toward your cursor or movement direction.",
    ],
  },
  {
    version: "v.1.2.2.1 Beta",
    title: "Gravity Pull SFX, Clean Skill Callouts & Floating Text Setting",
    notes: [
      "Gravity Pull SFX: Added sweeping gravity-pull sound effects for Void Rift and Gravity Singularity.",
      "Clean Anti-Overlap Skill Callouts: Every skill now shows a single crisp skill title (removing duplicate 'TEMPEST FIELD!' / 'GRAVITY WELL!' labels) with automatic vertical stacking so Resonance/damage text never overlaps.",
      "Floating Combat Text Setting: Added All / Damage Only / Off toggle in Settings to reduce visual clutter and boost performance.",
    ],
  },
  {
    version: "v.1.2.2.0 Beta",
    title: "Directional Void Rift & Strategic Gravity Singularity",
    icons: [
      { src: "assets/generated/skill_void_rift.png", label: "Void Rift" },
      { src: "assets/generated/skill_gravity_singularity.png", label: "Gravity Singularity" },
    ],
    notes: [
      "Gravity Singularity Rework: Light initial impact + 0.75s root, followed by 1.25s of continuous inward pull (escapable by walking/dashing) before collapsing for up to 345% ATK + stun based on proximity to center.",
      "Directional Void Rift: Void Rift now slashes vertically, horizontally, or diagonally matching your cast direction and applies a real inward gravity pull.",
    ],
  },
  {
    version: "v.1.2.1.1 Beta",
    title: "Frost Orb Rework, Updated Mage Icons & Crisp Choice Icons",
    icons: [
      { src: "assets/generated/skill_void_rift.png", label: "Void Rift" },
      { src: "assets/generated/skill_tempest_field.png", label: "Tempest Field" },
      { src: "assets/generated/skill_gravity_singularity.png", label: "Gravity Singularity" },
      { src: "assets/generated/skill_frost_lance.jpg", label: "Frost Orb" },
    ],
    notes: [
      "Updated Mage Row-1 Icons: Refreshed Void Rift, Tempest Field, Gravity Singularity, and Frost Orb icons.",
      "Frost Orb Rework: Renamed Frost Lance to Frost Orb with animated icy projectile flight and Frost Explosion impact VFX.",
      "Crisp NPC/Shrine Icons: Added pixelated rendering to NPC and Shrine choice icons so pixel-art sprites stay sharp.",
    ],
  },
  {
    version: "v.1.2.1.0 Beta",
    title: "Visual Shortcut Picker, Graphic NPC/Shrine Cards & Dash Upgrades",
    notes: [
      "Visual Quick-Shortcut Picker: Consumable modals now display the 4 actual shortcut slots with assigned item icons and counts, plus clean Drop & Delete actions.",
      "Graphic NPC & Shrine Cards: All NPC and Shrine choices now render with icons and clear effect descriptions.",
      "Dash MP & Cooldown Upgrades: Replaced floor-reveal options with Dash MP Cost (-1 MP, min 7 MP) and Dash Cooldown (-0.15s) blessings at Lyra, Unit-09, and Shrine of Magic.",
    ],
  },
  {
    version: "v.1.2.0.4 Beta",
    title: "Smart Ground Skill Targeting & Inventory Item Fixes",
    notes: [
      "Smart Non-Projectile Targeting: Ground/AoE skills (Holy Smite, Meteor Strike, Siege Barrage, Void Rift, Gravity Singularity, Briar Snare) now snap to the nearest visible enemy in range, or cast directionally if no enemy is visible.",
      "Inventory & Equipped Gear Controls: Fixed item click modal, added Unequip & Delete options for equipped gear, and restricted Quick Shortcuts to consumables only.",
      "Dash OOM Badge: Matched Dash's Out of Mana indicator to the basic skill buttons.",
    ],
  },
  {
    version: "v.1.2.0.3 Beta",
    title: "Class Equipment Restrictions, Starting Gear & Dash OOM Indicator",
    notes: [
      "Class-Restricted Equipment: Weapons, sub-weapons, and class sets can now only be equipped by their matching Hero Class, with a 'Class Not Match' warning in the item modal.",
      "Class Starting Weapon & Sub-Weapon: Added Oakhaven Buckler for Gilded Knight and fixed Sylvan Ranger's Iron-Tipped Arrows so every class starts with both weapon & sub-weapon equipped.",
      "Dash Out-of-Mana Indicator: Added clear 'OUT OF MANA' / 'Out of Mana (10 MP)' indicators on both mobile touch and desktop Dash buttons.",
    ],
  },
  {
    version: "v.1.2.0.2 Beta",
    title: "Upgraded Pixel-Art Skill Icons",
    notes: [
      "Refreshed Skill Icons: Upgraded Void Rift, Tempest Field, Gravity Singularity, Thorn Salvo, Briar Snare, and Emerald Tempest with framed pixel-art glow & shading.",
    ],
  },
  {
    version: "v.1.2.0.1 Beta",
    title: "Patch Notes Accordions & Projectile Impact VFX",
    notes: [
      "Patch Notes UI: Added collapsible accordions (current Beta open by default, Alpha Test builds archived in a closed accordion) plus graphic skill icon strips.",
      "Projectile Impact VFX: Wired PVFX Foundry flight and impact animations for Lightning Bolt, Holy Lance, Water Bolt, Thorn Shot, and Arcane/Void Orbs.",
    ],
  },
  {
    version: "v.1.2.0.0 Beta",
    title: "Class-Locked Skill Sets (Skill 1 / 2 / 3 / Ultimate) & 6 New Skills",
    notes: [
      "Slot-Based Class Skill Sets: Skill selection is now organized into Skill 1, Skill 2, Skill 3, and Ultimate sets—filtered exclusively to your chosen Hero Class (in Quest Setup, PvP Lobby, and Quartermaster Skill Swap).",
      "6 New Skills, Icons & VFX: Added Void Rift, Tempest Field, and Gravity Singularity (Mage); Thorn Salvo, Briar Snare, and Emerald Tempest (Ranger)—powered by new animated VFX sprite sheets and custom icons.",
      "Class Kit Balance: Gilded Knight keeps its dedicated 8-skill paladin/knight arsenal (Aegis Bulwark, Holy Smite, Valiant Charge, Radiant Cleave, Sovereign's Grace, Seal of Retribution, Divine Cataclysm, Skyfall Judgment).",
    ],
  },
  {
    version: "v.1.1.0.0 Beta",
    title: "Directional Skill Charging, Itemization Rebalance & Hidden Traps",
    notes: [
      "Movement-Wheel Aiming & Live Charge Redirect: Skills now aim with the movement wheel when the aim stick isn't held, and charging skills (like Valiant Charge and Radiant Cleave) can be redirected live while charging.",
      "Balanced Itemization & Floor-Scaled Drops: Rebalanced all equipment stats strictly by rarity (Common < Uncommon < Rare < Unique < Legendary) and added floor-scaled weighted drop rates for chests, enemies, elites, bosses, and shops.",
      "Hidden Traps & Mimic Chests: Spike Traps & Void Vents are now hidden until stepped on—dealing direct balanced damage, stunning for 1.5s, and animating up/down. Trial Chests now disguise as normal Mimic Chests.",
      "Tougher Balanced Elites: Increased Elite HP, ATK, and DEF scaling so elites feel like true mini-bosses without matching Act Boss tankiness.",
    ],
  },
  {
    version: "v.1.0.3.5 Beta",
    title: "Dungeon Floor Contrast & Readability",
    notes: [
      "Floor Tile Contrast: Added a dark background-recession tint on dungeon floor tiles (especially the bright ornate 4th tile) so heroes, enemies, projectiles, and telegraphs stand out clearly without eye strain.",
    ],
  },
  {
    version: "v.1.0.3.4 Beta",
    title: "Restructured RPG Main Menu",
    notes: [
      "Resume First & Compact Label: When a saved run exists, Resume Quest now appears at the very top as the primary gold action with a clean floor indicator (Resume Quest · Fl. X).",
      "Balanced Utility Grid: Paired Check Update and Exit side-by-side on mobile (and full-width Exit when Check Update is hidden) with refreshed RPG button accents.",
    ],
  },
  {
    version: "v.1.0.3.3 Beta",
    title: "In-Game Pause Menu & Mobile Name Input Fix",
    notes: [
      "In-Game Pause Menu: Clicking Menu during a run now opens an in-game pause menu with Resume, Settings, Patch Notes, and Main Menu instead of exiting straight to the Main Menu.",
      "Mobile Name Input Fix: Fixed reversed text typing on mobile WebViews and kept the Hero Name / Fighter Name textbox visible above the virtual keyboard in landscape.",
    ],
  },
  {
    version: "v.1.0.3.2 Beta",
    title: "Responsive Mobile HUD/Menus, Difficulty Cards & APK v1+v2 Signing",
    notes: [
      "All-Phone Responsive HUD: Added automatic viewport-height HUD scaling (--hud-auto-scale) so shorter phones no longer overlap the Minimap with the Ult button while keeping taller phones unchanged, synced 1:1 with joystick & attack wheel drag.",
      "Responsive Menu, Hero & Skill Selection: Enabled clean flex scrolling and compact spacing across Main Menu, Quest Details, Hero Selection, and Skill Loadout on all phone resolutions.",
      "Themed Difficulty Cards: Replaced the native Android dropdown popup with readable Normal, Hard, and Nightmare cards.",
      "APK Compatibility: Enabled explicit v1 + v2 APK signing for wider Android 7/8+ support.",
    ],
  },
  {
    version: "v.1.0.3.1 Beta",
    title: "PvP Arena Map Splash Art & VS Screen Backdrops",
    notes: [
      "Arena Map Splash Art Cards: Added custom pixel-art splash art previews for Goblin Catacombs Pit, Sunken Foundry Crucible, Abyssal Sanctum Arena, and Crimson Courtyard in both Create Lobby and Host Room selection.",
      "VS Matchup Backdrop: Displays the selected arena's splash art behind the 5-second pre-match VS matchup loading screen.",
    ],
  },
  {
    version: "v.1.0.3 Beta",
    title: "Visual Arena Map Picture Selection in PvP Lobby",
    notes: [
      "Arena Map Picture Cards: Replaced the Host Room map dropdown and text-only Create Lobby buttons with live pixel-art arena thumbnail previews showing each map's theme, pillars/lanes, spawn markers, and power-up spots.",
      "Compact Mobile Room Fit: Styled the 4-card map preview strip cleanly for mobile landscape screens without extra scrolling.",
    ],
  },
  {
    version: "v.1.0.2.1 Beta",
    title: "In-Modal Update Refresh, Menu Update Highlight & 4-Part Version Support",
    notes: [
      "Check for Updates Refresh & Menu Highlight: Added a Refresh button directly inside the Check for Updates modal and automatic golden highlight on the Main Menu Check Update button whenever a newer build is released.",
      "4-Part Version Parsing: Updated semver detection to support 4-segment versions (e.g. v.1.0.2.1 Beta) alongside upcoming 2.2+ builds.",
    ],
  },
  {
    version: "v.1.0.2 Beta",
    title: "5s VS Matchup Screen, Side-Accurate Badges & Compact Mobile PvP Lobby",
    notes: [
      "5-Second VS Matchup Screen & Side Badges: Fixed YOUR HERO / OPPONENT badges and blue/red card highlights to match each player's actual spawn side (including PC Guest vs Mobile Host) and extended the VS loading screen to 5 seconds.",
      "Compact Mobile PvP Lobby: Adjusted PvP room layout spacing, hero card previews, and breakpoints so the entire lobby (VS cards, hero picker, skills, and Ready Up) fits cleanly on mobile landscape screens without scrolling.",
    ],
  },
  {
    version: "v.1.0.1 Beta",
    title: "Mobile Touch Button Size, Centered PvP Winner Overlay & Side-Matched HUD",
    notes: [
      "Touch Button Size Setting (Mobile): Added Small (Default), Medium, and Big mobile control sizing in Settings with 1:1 scaled joystick & attack wheel thumbstick tracking across different phone resolutions.",
      "Centered PvP Winner Overlay & Lobby Button: Replaced modal-only match end popups with an in-arena Winner card, instant Go to PvP Lobby button, server 1.0s lethal verification, and disconnect/timeout recovery so PvP never stalls after Round 2+.",
      "Side-Matched HUD & Anti-AFK Damage: Bound Left/Right PvP healthbars, portraits, skills, and VS cards to each fighter's spawn side; fixed background/Alt+Tab/Home-screen invulnerability with wall-clock iFrames + server background HP tracking; replaced blocky chill squares with a frost aura and hid PvP Resonance MP popups.",
      "Streamlined PvP Dungeon UI: Cleaned up the PvP header and removed redundant connection banners & public IP display.",
    ],
  },
  {
    version: "v.1.0.0 Beta",
    title: "Beta Launch — Rebalanced 1,000 HP PvP, Power-Up Vials & Security Hardening",
    notes: [
      "1,000 HP PvP Rebalance & No Mana Limits: Standardized all 3 classes to 1,000 HP with balanced gear, scaled PvP damage & healing for longer tactical duels, removed PvP skill/dash MP restrictions, and set PvP Dodge/Dash cooldown to 6 seconds.",
      "PvP Power-Up Vials (15s Arena Spawns): Replaced static PvP shrines/wells with color-coded walk-over Vials spawning every 15s — Red (+5%–20% HP), Green (2.5%/s Regen for 5s), Yellow (+30% DMG for 7s), Purple (+30% Speed for 6s), and Cyan (+8 DEF & -1.5s CD).",
      "Full Skill VFX Sync & Round-Start Vision Fog: Synced all Gilded Knight & Sylvan Ranger skill animations/telegraphs to your rival's screen and enabled consistent 6-tile line-of-sight fog from frame 1.",
      "Security, Cold-Start Wake & Reliable Lobby Return: Escaped PvP lobby names, added relay rate limits/hit clamping and Render cold-start auto-retry banner, fixed Round 2+ KO sync & wall-clock 3s post-match return to PvP Lobby, pruned empty/stale lobbies, and fixed background loading screen stalls.",
    ],
  },
  {
    version: "v.1.3.13 (Alpha Test)",
    title: "Street Fighter PvP HUD, Lobby-First Flow, Round KO & Zero-HP Fix",
    notes: [
      "Zero-HP Defeat Fix: Fixed a hook bug where reaching 0 HP in dungeon runs failed to trigger the Game Over screen.",
      "Lobby-First PvP Flow & Medieval Theme: Pick your server and create or join a lobby first; once inside a room, IP/connection clutter is hidden and you customize your Fighter Name, animated Hero Class, and 4 Combat Skills directly in the themed lobby.",
      "PvP Round KO, Timer & Scoring: Added K.O. and 99s timeout round resolution, automatic winner points, arena resets, and crisp 3-2-1 round countdowns.",
      "Street Fighter Style PvP HUD: Added mirrored fighter portraits, names, classes, center-draining HP bars, round-win pips & score, skill icons, and a 99s center round timer.",
    ],
  },
  {
    version: "v.1.3.12 (Alpha Test)",
    title: "Mobile In-Menu Check Update, Download, Install & Restart",
    notes: [
      "Check Update Button (Mobile + Online): Added a dedicated Check Update button on the Main Menu whenever you are on Mobile / APK with an active Internet connection.",
      "1-Tap Download, Update & Restart: Fetches the latest GitHub APK release with live download progress, opens Android's in-app Update installer, and provides a 1-tap Restart Game button once complete.",
      "PvP Version Sync Check: PvP lobbies verify that both fighters are on the exact same game version before starting and show a direct Update Game button if versions don't match.",
    ],
  },
  {
    version: "v.1.3.11 (Alpha Test)",
    title: "PvP Auto-Start Countdown, VS Matchup Loading Screen & 5,000 HP",
    notes: [
      "PvP Auto-Start Timer: When both fighters press Ready Up, a live 3-second countdown automatically starts the duel (Hosts can also click Start Now anytime).",
      "VS Matchup Loading Screen + Arena Countdown: Before fighting begins, an animated VS matchup screen showcases the Arena Map, Your Hero & 4 Skills (left) vs Opponent & 4 Skills (right), followed by a crisp 3-2-1 countdown.",
      "Standard 5,000 HP PvP Balance: Both fighters start each duel at a balanced 5,000 HP with scaled PvP damage and healing.",
    ],
  },
  {
    version: "v.1.3.10 (Alpha Test)",
    title: "Simplified 1-Click Online & Clean IP-Only LAN PvP",
    notes: [
      "Cleaner Main Menu & PvP Guide: Moved How to Play PvP cleanly inside the PvP Arena header so the Main Menu stays crisp.",
      "Zero Network Jargon: Online mode now auto-connects with no ws:// URL box; LAN mode lets you type a plain IP (like 192.168.3.23) or Scan Wi-Fi cleanly.",
    ],
  },
  {
    version: "v.1.3.9 (Alpha Test)",
    title: "Directional & Realistic Meteor Strike Landing",
    notes: [
      "Directional Meteor Strike: Meteor Strike now targets where the hero faces/aims (never behind you) and dynamically mirrors its streak trajectory to fall left-to-right when facing right or right-to-left when facing left.",
      "Impact-Synced Detonation: Shows a glowing ground impact reticle while the meteor streaks down and triggers the explosion, shockwave, camera shake, and AoE stun at the exact moment it strikes the ground.",
    ],
  },
  {
    version: "v.1.3.8 (Alpha Test)",
    title: "Hotfix — Stop Ground Item Duplication When Satchel Is Full",
    notes: [
      "Ground Item Pickup Fix: Removed a leftover duplicate pickup loop in the simulation tick that respawned copies of ground drops every frame whenever your Satchel was full.",
    ],
  },
  {
    version: "v.1.3.7 (Alpha Test)",
    title: "Sub-Weapon Dash Skills, Menu Fix, APK In-Place Updates & PvP Guide",
    notes: [
      "Sub-Weapon Dash Overhaul: Dash now adapts to your equipped Sub-Weapon! Shield = Shield Bash Dash (slams & stuns enemies), Arrows/Quiver = Fires 3 Bouncing Arrows (ricochet 3 times across walls & enemies), Grimoire/Book = Blink Step Teleport.",
      "Main Menu & APK Updates: Fixed '← Menu' returning cleanly to the Main Menu, signed APK builds with a persistent keystore + auto WebView cache clear on upgrade so future APK updates apply cleanly without uninstalling.",
      "How to Play PvP & PC-Phone LAN Helper: Added a full 'How to Play PvP' guide right on the Main Menu & PvP Arena, fixed Archmage class sync on LAN servers, and auto-displayed PC LAN IPs inside the LAN tab.",
    ],
  },
  {
    version: "v.1.3.6 (Alpha Test)",
    title: "Arcane Archmage Class, Magic Staves, Grimoires & Animated Spell VFX",
    notes: [
      "New Hero Class — Arcane Archmage: Replaces Paladin alongside Gilded Knight and Sylvan Ranger! Features Blink Step teleport dash, Arcane Resonance passive (every 3rd cast launches a piercing Arcane Orb + restores 2 MP), and starter Apprentice Staff + Apprentice Tome.",
      "4 New Mage Spells: Arcane Beam (piercing cosmic laser), Chain Lightning (bouncing storm arcs), Mana Shield (protective barrier + heal), and Meteor Strike (celestial AoE detonation).",
      "Magic Staff & Grimoire Arsenal + Animated VFX: Added pixel-art Magic Staves (Apprentice, Frost, Trident, Pyro, Sun), 6 Grimoires/Spellbooks, and sprite-sheet flight/impact VFX across dungeon & PvP combat.",
    ],
  },
  {
    version: "v.1.3.5 (Alpha Test)",
    title: "Pixel-Art 1-Screen Quest Setup Wizard",
    notes: [
      "Pixel-Art Quest Setup Theme: Styled the Quest Details, Hero Select, and Skill Loadout screens with crisp pixel stone/gold borders, beveled pixel buttons, and a step-by-step progress bar (1. Details -> 2. Hero -> 3. Skills -> Play).",
      "One-Screen No-Scroll Sanctum Layout: Reorganized Quest Details, Hero Name/Difficulty, and tabbed Soul Blessings / Soul Forge side-by-side so Next: Select Hero is always visible without scrolling.",
    ],
  },
  {
    version: "v.1.3.4 (Alpha Test)",
    title: "Network vs LAN Mode Tabs & Phone-to-Phone LAN Hosting",
    notes: [
      "Network vs LAN Mode Switcher: Separated Online Network PvP (Render Cloud / Vercel) from Local LAN PvP (localhost / Wi-Fi IP).",
      "Phone-to-Phone & PC-to-Phone LAN Server: Built an embedded HTTP + WebSocket LAN host right into the Android APK (Host LAN on Phone + Scan Wi-Fi) alongside PC server.js UDP discovery — play 1v1 LAN matches over Wi-Fi or Mobile Hotspot even with zero Internet.",
      "Smart IP Normalization: Enter a bare IP like 192.168.1.5 or localhost and the PvP client automatically maps it to ws://<ip>:8080/ws.",
    ],
  },
  {
    version: "v.1.3.3 (Alpha Test)",
    title: "Built-In Cloud PvP Relay (1-Click Connect)",
    notes: [
      "1-Click Cloud PvP: Connected the live Render WebSocket relay (wss://game-development-v1fo.onrender.com/ws) as the automatic default for both Vercel Web and Android APK players.",
      "Cloud & LAN Presets: Added a 1-tap Cloud preset alongside LAN IP inside the PvP Arena lobby browser.",
    ],
  },
  {
    version: "v.1.3.2 (Alpha Test)",
    title: "Interact Prompt [F], Clear Doorways & Android LAN PvP Fix",
    notes: [
      "Manual [F] / Tap Interact Prompt: Forges, Shrines, Wells, Shops, and Buff NPCs no longer auto-pop while walking past — walk near and press [F] or tap the on-screen Interact pill anytime.",
      "Doorway-Free Room Spawning: Updated dungeon generator so Forges, Shrines, Chests, NPCs, Shops, and Traps avoid spawning inside or blocking corridor entrances.",
      "Android APK & Vercel PvP Fix: Enabled Android WebView cleartext/mixed-content WebSocket support for local Wi-Fi LAN PvP (ws://<PC-IP>:8080/ws) and added an interactive LAN IP helper & HTTPS security guidance inside the PvP lobby browser.",
    ],
  },
  {
    version: "v.1.3.1 (Alpha Test)",
    title: "Spike Trap & Slash Sprites, Non-Blocking Forge/Shrines",
    notes: [
      "Non-Blocking Forges, Shrines & Wells: Foundry Forges, Ancient Shrines, and Wells no longer block dungeon movement or doorways.",
      "Close Confirmation & Clean Removal: Closing an unclaimed Forge, Shrine, or Buff NPC now asks to confirm first and removes it from the floor once dismissed.",
      "4-State Spike Trap Sprites: Added custom Retracted, Warning (Amber Hazard), Extended (Faceted Steel), and Retracting pixel-art trap frames with bloodied tip marks on hit.",
      "3-Frame Holy Gold & Steel/Cyan Sword Slashes: Upgraded melee swings and Valiant Charge with tapered 3-frame Holy Gold slash sprites plus a Steel/Cyan blade-match variant.",
    ],
  },
  {
    version: "v.1.3.0 (Alpha Test)",
    title: "Multiplayer 1v1 PvP Dungeon Arena & 4 Arenas",
    notes: [
      "1v1 PvP Dungeon Arena: Real-time PvP combat with WebSocket sync across Hero classes, weapons, skills, dashes, freezes, stuns, and Best-of-3 rounds.",
      "4 Distinct PvP Maps: Goblin Catacombs Pit, Sunken Foundry Crucible, Abyssal Sanctum Arena, and Crimson Courtyard.",
      "Same-Network Lobby & Passwords: Create or browse rooms, auto-highlight lobbies on the same Wi-Fi network, lock rooms with optional passwords, and deploy server.js to Vercel/Render/LAN cleanly.",
    ],
  },
  {
    version: "v.1.2.4.4 (Alpha Test)",
    title: "Hotfix — Mobile FPS & Ping Alignment",
    notes: [
      "Mobile FPS & Ping Layout: Stacked the FPS and Ping readout vertically directly beneath the Menu button so it never overlaps the dungeon minimap.",
    ],
  },
  {
    version: "v.1.2.4.3 (Alpha Test)",
    title: "Hotfix — Shrine Removal, Smooth Skyfall & New Icon",
    notes: [
      "Claimed Shrines Unblock Path: Claiming an Ancient Shrine now cleanly removes the altar with a burst of shrine sparks so corridors never stay blocked.",
      "Smooth Skyfall Growth & New Icon: Replaced Skyfall Judgment's icon with the new celestial greatsword artwork and made its landing zone grow smoothly from center to max radius.",
    ],
  },
  {
    version: "v.1.2.4.2 (Alpha Test)",
    title: "Hotfix — Live FPS & Ping HUD Monitor",
    notes: [
      "FPS & Ping Overlay: Added a color-coded real-time FPS and network Ping indicator in the corner HUD (toggleable anytime inside Settings).",
    ],
  },
  {
    version: "v.1.2.4.1 (Alpha Test)",
    title: "Hotfix — Skyfall Judgment 4-Stage VFX",
    notes: [
      "Skyfall Judgment 4-Stage VFX: Upgraded leap telegraph into 3 progressive pixel-art expansion frames (Small -> Medium -> Full Max Radius) followed by a blazing fiery Skyfall Impact starburst decal on landing.",
    ],
  },
  {
    version: "v.1.2.4 (Alpha Test)",
    title: "Frozen Crystal, Rain Storm VFX, Skyfall & Menu Showcase",
    notes: [
      "Frozen Block Crystal: Enemies frozen by Frost Lance are now encased in a pixel-art Frozen Crystal block.",
      "Skyfall Judgment Circle: Inner charge ring now expands smoothly from small center outward up to full max landing radius right before impact.",
      "Rain Storm / Siege Barrage Overhaul: Added rotating golden Archery Target Reticle, 0.2s falling arrow volley waves, and stuck-arrow Ground Impact decals.",
      "Valiant Charge Precision Spear: Trimmed the dashing spearhead slightly smaller so it stays razor-sharp and visibly lands squarely on the marked puncture crater.",
      "Main Menu & Animated Patch Alert: Added Hero Classes & Realm Highlights showcase on the one-screen Main Menu plus an animated glowing NEW indicator on the dedicated Patch Notes button.",
    ],
  },
  {
    version: "v.1.2.3 (Alpha Test)",
    title: "Shrine Sprites, Divine Sword Charge & Smart Bag Indicators",
    notes: [
      "Ancient Shrines Overhaul: Added custom pixel-art Shrine of Magic (Cyan), Shrine of Aegis (Gold — grants +3 DEF/+12 Max HP & relic blessings), Shrine of Blood (Crimson), and Depleted Altar sprites.",
      "Divine Cataclysm 3-Stage Charge Sword: Added progressive Golden -> White-Gold -> Radiance Max sword sprites plus rotating Ground Energy Gathering Sigil.",
      "Bag Count & Upgrade Alerts: Inventory and Mobile Bag now display total item count across stacks plus glowing highlights & 'Better Gear' badges whenever an upgrade is ready to equip.",
    ],
  },
  {
    version: "v.1.2.2 (Alpha Test)",
    title: "Pixel-Art Skill VFX Upgrade & Valiant Charge Polish",
    notes: [
      "Custom Pixel-Art Skill VFX: Upgraded Frost Nova crystal glyphs, Radiant Cleave flame waves & chevrons, Holy Smite / Divine Cataclysm beams & sunburst ground sigils, Skyfall Judgment reticles & slam shockwaves, Heal/Haste emerald cross auras, Aegis guard rings, Seal of Retribution hazard fields, and Valiant Charge war-lance + puncture craters.",
      "Valiant Charge Showcase Timing: Extended charge windup (0.62s) and surge duration (0.38s) with full invulnerability throughout so the extending spear, spiral wind shockwaves, and landing crater are clearly visible.",
    ],
  },
  {
    version: "v.1.2.1 (Alpha Test)",
    title: "Hotfixes — Skill VFX, Mobile Controls & Menu Fit",
    notes: [
      "Restored Skill VFX & Telegraphs: Brought back Radiant Cleave solar charge & crisp blade edge, Valiant Charge extending spear & dash wake, Divine Cataclysm expanding radius & raised greatsword, Skyfall Judgment AOE reticle & 5-ring impact, and Frost Nova crystal rings.",
      "Mobile Attack Wheel & Skill Gaps: Enlarged the directional attack wheel (114px), moved right-hand controls inward from the screen edges for smoother 360° aiming, and widened spacing between Dash and all 4 skills.",
      "One-Screen Menu & APK v1.2.1: Redesigned the Main Menu into a compact two-column dashboard (no scrolling needed) and synced Android APK metadata to v1.2.1 (versionCode 10201).",
    ],
  },
  {
    version: "v.1.2.0 (Alpha Test)",
    title: "Sylvan Ranger, Relics, Elites & Endless Abyss",
    notes: [
      "New 3rd Hero: Replaced Oakhaven Soldier with Sylvan Ranger (full-sized pixel-art sprites & animations matching Paladin and Gilded Knight).",
      "Class Passives & Dash Perks: Paladin (+25% heals/shields & shockwave dash), Gilded Knight (crits trim skill CDs & slash dash), Sylvan Ranger (every 3rd shot pierces & parting arrow dash).",
      "New Act Enemies: Goblin Slinger (Act I ranged kiter), Clockwork Sentinel (Act II directional tower shield), and Void Acolyte (Act III delayed Void Sigils).",
      "Elite Affixes & Special Rooms: Blazing, Swift, Armored, and Vampiric elites; Ancient Shrines, Ambush Trial Chests, Foundry Forge Anvils (temper gear & salvage), and Floor Traps.",
      "8 Passive Relics & 4pc Set Passives: Stormcaller Sigil, Emberweave Spur, Astral Siphon, Twin-Fletch Charm, Crimson Fang, Heart of Bastion, Permafrost Core, and Gilded Idol.",
      "Boss Phase 2 & Endgame: Bosses unleash Phase 2 arena hazards at 50% HP, Malakor's Dark Mending can be interrupted, plus Endless Abyss (Floor 13+), Soul Forge unlocks, and Bestiary/Records.",
    ],
  },
  {
    version: "v.1.0.0 (Alpha Test)",
    title: "Initial Release — Chronicles of the Shattered Crown",
    notes: [
      "12-floor dungeon descent across 3 Acts with King Grak, Sir Aurelius, and Malakor.",
      "15 customizable combat skills, 7 equipment sets, Quartermaster Shop, and Android APK / PWA support.",
    ],
  },
];

