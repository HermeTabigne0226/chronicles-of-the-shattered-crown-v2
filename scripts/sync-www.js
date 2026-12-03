const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const ROOT = path.resolve(__dirname, "..");
const DIST = path.join(ROOT, "dist");
const WWW = path.join(ROOT, "www");

const ITEMS_TO_COPY = [
  "manifest.webmanifest",
  "sw.js",
  "styles",
  "assets/knob_sword.svg",
  "assets/knob_wand.svg",
  "assets/knob_arrow.svg",
  "assets/dash_icon.png",
  "assets/reaver-hook-sprites",
  "assets/generated/hook_runes",
  "assets/generated/game_logo.png",
  "assets/jan_gamedev_logo.jpg",
  "assets/generated/dungeon_tiles.png",
  "assets/generated/act4_mirror_tiles.png",
  "assets/generated/skill_skyfall_judgment.jpg",
  "assets/generated/skill_radiant_cleave.png",
  "assets/generated/skill_valiant_charge.png",
  "assets/generated/skill_seal_retribution.png",
  "assets/generated/skill_sovereign_grace.png",
  "assets/generated/skill_arcane_beam.jpg",
  "assets/generated/skill_chain_lightning.png",
  "assets/generated/skill_meteor_strike.png",
  "assets/generated/skill_mana_shield.png",
  "assets/generated/skill_void_rift.png",
  "assets/generated/skill_tempest_field.png",
  "assets/generated/skill_gravity_singularity.png",
  "assets/generated/skill_thorn_salvo.png",
  "assets/generated/skill_briar_snare.png",
  "assets/generated/skill_leaf_tempest.png",
  "assets/generated/skill_battle_rally.jpg",
  "assets/generated/skill_pyro_beam.png",
  "assets/generated/skill_inferno_pillar.png",
  "assets/generated/skill_glacial_blizzard.png",
  "assets/generated/vfx",
  "assets/generated/vfx_skills",
  "assets/effects/lightning/thunderclap/lit/grid/sprite-sheet.png",
  "assets/effects/status/soaked/lit/grid/sprite-sheet.png",
  "assets/effects/status/bleeding/lit/grid/sprite-sheet.png",
  "assets/effects/impacts/blood-splat/lit/grid/sprite-sheet.png",
  "assets/effects/ui/buff-arrow/lit/grid/sprite-sheet.png",
  "assets/effects/melee/scythe-reap/lit/grid/sprite-sheet.png",
  "assets/effects/melee/spin-slash/lit/grid/sprite-sheet.png",
  "assets/effects/melee/whip-crack/lit/grid/sprite-sheet.png",
  "assets/effects/shadow/doom-mark/lit/grid/sprite-sheet.png",
  "assets/effects/shadow/shadow-tendrils/lit/grid/sprite-sheet.png",
  "assets/bloodmoon/Bloodmoon Grimoire FX Pack/Effects/Blood Magic/Sanguine Vortex/strips/Sanguine Vortex - combined strip.png",
  "assets/bloodmoon/Bloodmoon Grimoire FX Pack/Effects/Blood Magic/Sanguine Vortex/strips/Sanguine Vortex - ground strip.png",
  "assets/bloodmoon/Bloodmoon Grimoire FX Pack/Effects/Blood Magic/Sanguine Vortex/strips/Sanguine Vortex - behind strip.png",
  "assets/bloodmoon/Bloodmoon Grimoire FX Pack/Effects/Blood Magic/Sanguine Vortex/strips/Sanguine Vortex - front strip.png",
  "assets/bloodmoon/Bloodmoon Grimoire FX Pack/Effects/Blood Magic/Sanguine Vortex/strips/Sanguine Vortex - glow strip.png",
  "assets/bloodmoon/Bloodmoon Grimoire FX Pack/Effects/Vampire/Crimson Eclipse/strips/Crimson Eclipse - combined strip.png",
  "assets/bloodmoon/Bloodmoon Grimoire FX Pack/Effects/Blood Magic/Blood Ritual Circle/strips/Blood Ritual Circle - combined strip.png",
  "assets/bloodmoon/Bloodmoon Grimoire FX Pack/Effects/Vampire/Bat Swarm Burst/strips/Bat Swarm Burst - combined strip.png",
  "assets/generated/boss",
  "assets/generated/boss_act2",
  "assets/generated/enemies",
  "assets/spritecook-game-asset-pack",
  "assets/spritecook-inventory-icons",
  "assets/spritecook-isometric-buildings",
  "assets/spritecook-pixel-art-characters",
  "assets/spritecook-spell-icon-set",
  "assets/generated/hero_icons",
  "assets/generated/slot_silhouettes",
  "assets/generated/npc_icons",
  "assets/16x16 RPG Item Pack",
  "assets/generated/maps",
  "assets/generated/vfx_mage",
  "assets/generated/mage_hero",
  "assets/generated/magic staff pack",
  "assets/generated/magic books",
  "assets/generated/Fire Effect 2",
  "assets/generated/ranger/ranger_idle.png",
  "assets/generated/ranger/ranger_walk.png",
  "assets/generated/ranger/ranger_attack.png",
  "assets/generated/reaver",
  "assets/generated/reaver-items",
  "assets/generated/reaver-vfx",
  "assets/generated/reaver-sfx",
  "assets/generated/icons_white",
  "assets/generated/Dark VFX 1",
  "assets/generated/Dark VFX 2",
  "assets/generated/slahes",
  "assets/reaver",
  "assets/generated/enemies/goblin_slinger.png",
  "assets/generated/enemies/clockwork_sentinel.png",
  "assets/generated/enemies/void_acolyte.png",
  "assets/generated/anvil_forge.png",
  "assets/generated/new_tiles_mirror",
  "assets/exit_stairs_256x256.png",
  "assets/generated/exit_stairs_256x256.png",
  "assets/generated/shards",
  "assets/audio/Shield Block Free Sound Effect.mp3",
  "assets/audio/headshot_1.ogg",
  "assets/audio/new audio/snes_shattered_crown_menu.ogg",
  "assets/audio/new audio/snes-no-enemy.ogg",
  "assets/audio/new audio/snes_shattered_crown_combat.ogg",
  "assets/audio/new audio/snes_shattered_crown_boss.ogg",
];

function copyRecursive(src, dest) {
  if (!fs.existsSync(src)) return;
  const stat = fs.statSync(src);
  if (stat.isDirectory()) {
    fs.mkdirSync(dest, { recursive: true });
    for (const entry of fs.readdirSync(src)) {
      copyRecursive(path.join(src, entry), path.join(dest, entry));
    }
  } else {
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(src, dest);
  }
}

fs.mkdirSync(WWW, { recursive: true });

if (fs.existsSync(path.join(DIST, "index.html"))) {
  const wwwSrc = path.join(WWW, "src");
  if (fs.existsSync(wwwSrc)) {
    fs.rmSync(wwwSrc, { recursive: true, force: true });
  }
  const wwwAssets = path.join(WWW, "assets");
  if (fs.existsSync(wwwAssets)) {
    for (const entry of fs.readdirSync(wwwAssets)) {
      if (/^(index|phaser)-[A-Za-z0-9_-]+\.(js|css)$/.test(entry)) {
        fs.unlinkSync(path.join(wwwAssets, entry));
      }
    }
  }
  copyRecursive(DIST, WWW);
} else {
  console.warn("Warning: dist/index.html not found — run `npm run build` first before `npm run sync`.");
}

for (const entry of fs.readdirSync(WWW)) {
  if (entry.startsWith("spritecook-")) {
    fs.rmSync(path.join(WWW, entry), { recursive: true, force: true });
  }
}

const wwwNewAudio = path.join(WWW, "assets/audio/new audio");
if (fs.existsSync(wwwNewAudio)) {
  for (const entry of fs.readdirSync(wwwNewAudio)) {
    if (entry.endsWith(".wav")) fs.unlinkSync(path.join(wwwNewAudio, entry));
  }
}

for (const rel of ITEMS_TO_COPY) {
  const srcPath = path.join(ROOT, rel);
  const destPath = path.join(WWW, rel);
  if (fs.existsSync(srcPath)) {
    copyRecursive(srcPath, destPath);
  }
}

// Inject Vite's hashed dist/assets/* into www/sw.js and tag CACHE_NAME with a build hash
const distAssetsDir = path.join(DIST, "assets");
const wwwSwPath = path.join(WWW, "sw.js");
if (fs.existsSync(distAssetsDir) && fs.existsSync(wwwSwPath)) {
  const distAssets = fs.readdirSync(distAssetsDir).sort();
  if (distAssets.length > 0) {
    const buildHash = crypto.createHash("sha256").update(distAssets.join(",")).digest("hex").slice(0, 8);
    let swContent = fs.readFileSync(wwwSwPath, "utf8");
    swContent = swContent.replace(
      /const CACHE_NAME = "([^"]+)";/,
      `const CACHE_NAME = "$1-${buildHash}";`
    );
    const assetLines = distAssets
      .map((name) => `  "./assets/${name}",`)
      .filter((line) => !swContent.includes(line.trim().replace(/,$/, "")));
    swContent = swContent.replace(
      "  // __VITE_BUILD_ASSETS__",
      assetLines.join("\n")
    );
    fs.writeFileSync(wwwSwPath, swContent, "utf8");
  }
}

console.log("Synced Vite build and runtime assets to www/");
