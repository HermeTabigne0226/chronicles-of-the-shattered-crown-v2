export interface PhaserFxBridge {
  burst: (px: number, py: number, color: string, count: number, speedScale?: number) => void;
  trail: (
    px: number,
    py: number,
    color: string,
    opts?: { vx?: number; vy?: number; size?: number; lifeMs?: number; count?: number }
  ) => void;
  ring: (px: number, py: number, maxRadiusPx: number, color: string, durationSec?: number, delaySec?: number) => void;
  flash: (color?: number, durationMs?: number, alpha?: number) => void;
  pulseBloom: (strength?: number, durationMs?: number) => void;
  bossSpawn: (px: number, py: number, color?: string) => void;
  critGlow: (px: number, py: number, color?: string) => void;
  spellImpact: (px: number, py: number, color?: string, radiusPx?: number) => void;
  levelUpGlow: (px: number, py: number) => void;
  cameraZoomPulse: (peakZoom?: number, holdMs?: number, returnMs?: number) => void;
  impactStrike: (px: number, py: number, angleRad: number, color?: string, heavy?: boolean) => void;
  bossIntroCinematics: (px: number, py: number, color?: string) => void;
  bossIntroSlam: (px: number, py: number, color?: string) => void;
}

declare global {
  interface Window {
    __phaserWorldActive?: boolean;
    __phaserFx?: PhaserFxBridge;
  }
}
