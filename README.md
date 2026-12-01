# Chronicles of the Shattered Crown — v2 Prototype

Phaser 3 + Vite + TypeScript + Capacitor Android reboot of **Chronicles of the Shattered Crown**.

## Features
- **4 Hero Classes:** Gilded Knight, Arcane Archmage, Sylvan Ranger, Crimson Reaver (with full 4-spell kits, passives, and class dashes)
- **Procedural Dungeons & Fog of War:** Room-and-corridor floors across Act I–III + Endless Abyss, raycast FOV, minimap, chests, shrines, merchants, and floor bosses
- **Loot & Equipment:** Common–Legendary Weapons, Armor, and Rings with interactive Bag/Equipment & Shop modals
- **VFX & Audio:** Real pixel-art VFX sprite sheets, WebAudio SFX, and looping SNES BGM (`explore`, `battle`, `boss`, `menu`)
- **Mobile & Android Ready:** Multi-touch virtual joystick, action cluster, and Capacitor Android project (`com.shatteredcrown.rpg.v2`)

## Development

```bash
npm install
npm run dev
```

## Production Build

```bash
npm run build
```

## Android APK

```bash
npm run build
npx cap sync android
cd android && ./gradlew assembleDebug
```
