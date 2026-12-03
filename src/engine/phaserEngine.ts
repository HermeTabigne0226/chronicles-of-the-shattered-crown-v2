import Phaser from "phaser";
import { DungeonLightScene } from "./DungeonLightScene";

let engineInstance: Phaser.Game | null = null;

export function mountPhaserEngine(): Phaser.Game | null {
  if (engineInstance) return engineInstance;
  const frame = document.querySelector(".canvas-frame") as HTMLElement | null;
  const gameCanvas = document.getElementById("game-canvas") as HTMLCanvasElement | null;
  if (!frame || !gameCanvas) return null;

  let host = document.getElementById("phaser-world-layer");
  if (!host) {
    host = document.createElement("div");
    host.id = "phaser-world-layer";
    host.style.position = "absolute";
    host.style.left = "0";
    host.style.top = "0";
    host.style.pointerEvents = "none";
    host.style.zIndex = "0";
    frame.prepend(host);
  }

  gameCanvas.style.position = "relative";
  gameCanvas.style.zIndex = "1";
  gameCanvas.style.background = "transparent";

  engineInstance = new Phaser.Game({
    type: Phaser.AUTO,
    parent: host,
    width: Math.max(320, gameCanvas.width || 768),
    height: Math.max(240, gameCanvas.height || 528),
    backgroundColor: "#06080d",
    pixelArt: true,
    roundPixels: true,
    render: {
      antialias: false,
      powerPreference: "high-performance",
    },
    banner: false,
    input: {
      mouse: false,
      touch: false,
      keyboard: false,
    },
    scale: {
      mode: Phaser.Scale.NONE,
      autoCenter: Phaser.Scale.NO_CENTER,
    },
    scene: [DungeonLightScene],
  });

  const phaserCanvas = host.querySelector("canvas");
  if (phaserCanvas) {
    phaserCanvas.style.width = "100%";
    phaserCanvas.style.height = "100%";
    phaserCanvas.style.display = "block";
    phaserCanvas.style.imageRendering = "pixelated";
  }

  return engineInstance;
}
