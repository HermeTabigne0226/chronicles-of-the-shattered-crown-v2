import Phaser from "phaser";
import "./style.css";
import { BootScene } from "./scenes/BootScene";
import { MenuScene } from "./scenes/MenuScene";
import { WorldScene } from "./scenes/WorldScene";
import { HudOverlay } from "./ui/hudOverlay";

const config: Phaser.Types.Core.GameConfig = {
  type: Phaser.AUTO,
  parent: "game-root",
  width: window.innerWidth || 960,
  height: window.innerHeight || 540,
  backgroundColor: "#06080d",
  pixelArt: true,
  roundPixels: true,
  input: {
    activePointers: 4,
  },
  scale: {
    mode: Phaser.Scale.RESIZE,
    autoCenter: Phaser.Scale.NO_CENTER,
  },
  physics: {
    default: "arcade",
    arcade: {
      gravity: { x: 0, y: 0 },
      debug: false,
    },
  },
  scene: [BootScene, MenuScene, WorldScene],
};

const game = new Phaser.Game(config);
new HudOverlay(game);
