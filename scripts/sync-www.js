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
  "assets/bow_icon.svg",
  "assets/wand_icon.svg",
  "assets/crossbow_icon.svg",
  "assets/spellbook_icon.svg",
  "assets/door_double_closed.png",
  "assets/door_double_open.png",
  "assets/door_boss_locked.png",
  "assets/generated/tiny-rpg",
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
  "assets/generated/skill_divine_cataclysm.jpg",
  "assets/generated/skill_frost_lance.jpg",
  "assets/generated/skill_holy_smite.jpg",
  "assets/generated/skill_sanctum_nova.jpg",
  "assets/generated/skill_aegis_bulwark.jpg",
  "assets/generated/skill_rapid_slash.jpg",
  "assets/generated/skill_tempest_cleave.jpg",
  "assets/generated/skill_arrow_volley.jpg",
  "assets/generated/skill_piercing_shot.jpg",
  "assets/generated/skill_siege_barrage.jpg",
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
  "assets/spritecook-pixel-art-characters/paladin-knight/idle_sheet.png",
  "assets/spritecook-pixel-art-characters/paladin-knight/walk_sheet.png",
  "assets/spritecook-pixel-art-characters/paladin-knight/attack_sheet.png",
  "assets/spritecook-pixel-art-characters/paladin-knight/hurt_sheet.png",
  "assets/spritecook-pixel-art-characters/paladin-knight/death_sheet.png",
  "assets/spritecook-pixel-art-characters/royal-goblin/idle_sheet.png",
  "assets/spritecook-pixel-art-characters/royal-goblin/attack_sheet.png",
  "assets/spritecook-pixel-art-characters/royal-goblin/walk_sheet.png",
  "assets/spritecook-pixel-art-characters/gilded-knight/idle_sheet.png",
  "assets/spritecook-pixel-art-characters/gilded-knight/attack_sheet.png",
  "assets/spritecook-pixel-art-characters/gilded-knight/walk_sheet.png",
  "assets/spritecook-pixel-art-characters/gilded-knight/dash_sheet.png",
  "assets/spritecook-pixel-art-characters/happy-monk/idle_sheet.png",
  "assets/spritecook-pixel-art-characters/red-cloaked-rogue/idle_sheet.png",
  "assets/spritecook-pixel-art-characters/clockwork-robot/idle_sheet.png",
  "assets/spritecook-pixel-art-characters/tiny-pirate/idle_sheet.png",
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
  "assets/reaver/VFX1/sprite-sheet/sprite-sheet.png",
  "assets/reaver/VFX2/sprite-sheet.png",
  "assets/reaver/New folder/VFX3/sprite-sheet.png",
  "assets/reaver/VFX4/sprite-sheet/sprite-sheet.png",
  "assets/reaver/VFX1/part2(loop)/sprite-sheet.png",
  "assets/reaver/New folder/VFX1/part1(start)/sprite-sheet.png",
  "assets/reaver/New folder/VFX1/part3(end)/sprite-sheet.png",
  "assets/reaver/New folder (2)/VFX 1/sprite-sheet.png",
  "assets/reaver/New folder (2)/VFX 2/sprite-sheet.png",
  "assets/reaver/New folder (2)/VFX 3/sprite-sheet.png",
  "assets/reaver/New folder (2)/VFX 4/sprite-sheet.png",
  "assets/reaver/New folder (2)/VFX 5/sprite-sheet.png",
  "assets/reaver/New folder (2)/VFX 6/sprite-sheet.png",
  "assets/reaver/New folder (2)/VFX 7/sprite-sheet.png",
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

const hasRootAssets = fs.existsSync(path.join(ROOT, "assets"));

if (hasRootAssets) {
  if (fs.existsSync(WWW)) {
    fs.rmSync(WWW, { recursive: true, force: true });
  }
  fs.mkdirSync(WWW, { recursive: true });
} else {
  // CI / clean checkout: root assets/ is gitignored, so preserve committed www/assets/
  fs.mkdirSync(WWW, { recursive: true });
  console.log("Root assets/ not found — preserving committed www/assets/ while updating Vite bundle.");
}

if (fs.existsSync(path.join(DIST, "index.html"))) {
  copyRecursive(DIST, WWW);
} else {
  console.warn("Warning: dist/index.html not found — run `npm run build` first before `npm run sync`.");
}

for (const rel of ITEMS_TO_COPY) {
  if (!hasRootAssets && rel.startsWith("assets/")) continue;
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
