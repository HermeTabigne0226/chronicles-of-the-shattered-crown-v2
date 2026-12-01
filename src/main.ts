import "./core/game.js";
import { mountPhaserEngine } from "./engine/phaserEngine";

if (document.readyState === "loading") {
  window.addEventListener("DOMContentLoaded", () => {
    mountPhaserEngine();
  });
} else {
  mountPhaserEngine();
}
