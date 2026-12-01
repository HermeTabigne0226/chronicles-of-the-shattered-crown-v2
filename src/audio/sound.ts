export type SfxName =
  | "slash"
  | "arrow"
  | "magic"
  | "hit"
  | "crit"
  | "dash"
  | "skill"
  | "smite"
  | "rallyHorn"
  | "stairs"
  | "coin"
  | "potion"
  | "levelUp"
  | "hurt"
  | "shrine"
  | "boss";

export type BgmTrackKey = "menu" | "explore" | "battle" | "boss";

const BGM_TRACKS: Record<BgmTrackKey, string> = {
  menu: "assets/audio/bgm_menu.ogg",
  explore: "assets/audio/bgm_explore.ogg",
  battle: "assets/audio/bgm_battle.ogg",
  boss: "assets/audio/bgm_boss.ogg",
};

class MusicPlayer {
  private currentKey: BgmTrackKey | null = null;
  private audio: HTMLAudioElement | null = null;
  private muted = false;
  private volume = 0.22;

  play(key: BgmTrackKey): void {
    if (this.currentKey === key && this.audio) {
      if (!this.muted && this.audio.paused) {
        this.audio.play().catch(() => {});
      }
      return;
    }

    this.currentKey = key;
    const src = BGM_TRACKS[key];
    if (!this.audio) {
      this.audio = new Audio();
      this.audio.loop = true;
      this.audio.preload = "metadata";
    } else {
      this.audio.pause();
    }

    this.audio.src = src;
    this.audio.currentTime = 0;
    this.audio.volume = this.muted ? 0 : this.volume;
    if (!this.muted) {
      this.audio.play().catch(() => {});
    }
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (!this.audio) return;
    this.audio.volume = muted ? 0 : this.volume;
    if (muted) {
      this.audio.pause();
    } else {
      this.audio.play().catch(() => {});
    }
  }

  unlock(): void {
    if (this.audio && !this.muted && this.audio.paused) {
      this.audio.play().catch(() => {});
    }
  }
}

export const bgm = new MusicPlayer();

class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private noiseBuf: AudioBuffer | null = null;
  private activeVoices = 0;

  isMuted(): boolean {
    return this.muted;
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    bgm.setMuted(this.muted);
    return this.muted;
  }

  unlock(): void {
    bgm.unlock();
    if (this.ctx) {
      if (this.ctx.state === "suspended") {
        void this.ctx.resume();
      }
      return;
    }
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (AudioCtx) {
      this.ctx = new AudioCtx();
    }
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuf && this.noiseBuf.sampleRate === ctx.sampleRate) {
      return this.noiseBuf;
    }
    const len = ctx.sampleRate;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this.noiseBuf = buf;
    return buf;
  }

  play(name: SfxName): void {
    if (this.muted) return;
    this.unlock();
    const ctx = this.ctx;
    if (!ctx || this.activeVoices >= 16) return;

    const now = ctx.currentTime;
    switch (name) {
      case "slash":
        this.playNoiseSlice(ctx, now);
        this.tone(ctx, now, "sawtooth", 620, 170, 0.09, 0.06);
        break;
      case "arrow":
        this.tone(ctx, now, "triangle", 540, 220, 0.07, 0.09);
        this.tone(ctx, now, "sine", 920, 480, 0.05, 0.05);
        break;
      case "magic":
        this.tone(ctx, now, "sine", 680, 410, 0.11, 0.08);
        this.tone(ctx, now, "triangle", 1040, 620, 0.08, 0.05);
        break;
      case "hit":
        this.tone(ctx, now, "square", 140, 55, 0.11, 0.1);
        break;
      case "crit":
        this.tone(ctx, now, "sawtooth", 520, 880, 0.08, 0.11);
        this.tone(ctx, now + 0.04, "triangle", 760, 1120, 0.1, 0.1);
        break;
      case "dash":
        this.tone(ctx, now, "triangle", 260, 620, 0.14, 0.1);
        break;
      case "skill":
        this.tone(ctx, now, "sine", 520, 880, 0.22, 0.1);
        break;
      case "smite":
        this.tone(ctx, now, "sine", 660, 330, 0.18, 0.1);
        this.tone(ctx, now + 0.06, "triangle", 180, 70, 0.18, 0.11);
        break;
      case "rallyHorn":
        this.tone(ctx, now, "sawtooth", 220, 233, 0.18, 0.065);
        this.tone(ctx, now + 0.11, "sawtooth", 293.66, 293.66, 0.18, 0.07);
        this.tone(ctx, now + 0.22, "sawtooth", 392, 415, 0.32, 0.08);
        this.tone(ctx, now + 0.22, "triangle", 196, 196, 0.32, 0.06);
        break;
      case "stairs":
        this.tone(ctx, now, "sine", 220, 440, 0.24, 0.09);
        break;
      case "coin":
        this.tone(ctx, now, "triangle", 587, 587, 0.09, 0.09);
        this.tone(ctx, now + 0.07, "triangle", 880, 880, 0.15, 0.09);
        break;
      case "potion":
        this.tone(ctx, now, "sine", 440, 554, 0.12, 0.08);
        this.tone(ctx, now + 0.08, "sine", 659, 880, 0.18, 0.08);
        break;
      case "levelUp":
        [440, 554, 659, 880].forEach((freq, i) => {
          this.tone(ctx, now + i * 0.085, "triangle", freq, freq, 0.14, 0.1);
        });
        break;
      case "hurt":
        this.tone(ctx, now, "sawtooth", 170, 65, 0.14, 0.13);
        break;
      case "shrine":
        this.tone(ctx, now, "sine", 523, 784, 0.22, 0.1);
        this.tone(ctx, now + 0.1, "sine", 659, 1046, 0.28, 0.1);
        break;
      case "boss":
        this.tone(ctx, now, "sawtooth", 130, 82, 0.28, 0.14);
        this.tone(ctx, now + 0.16, "sawtooth", 110, 62, 0.34, 0.14);
        break;
    }
  }

  private playNoiseSlice(ctx: AudioContext, startTime: number): void {
    const dur = 0.13;
    this.activeVoices += 1;
    const noise = ctx.createBufferSource();
    noise.buffer = this.getNoiseBuffer(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(1800, startTime);
    filter.frequency.exponentialRampToValueAtTime(520, startTime + dur);
    filter.Q.value = 1.4;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.16, startTime);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + dur);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.onended = () => {
      this.activeVoices = Math.max(0, this.activeVoices - 1);
      try {
        noise.disconnect();
        filter.disconnect();
        gain.disconnect();
      } catch {}
    };
    noise.start(startTime, 0, dur);
  }

  private tone(
    ctx: AudioContext,
    startTime: number,
    type: OscillatorType,
    startFreq: number,
    endFreq: number,
    duration: number,
    volume: number
  ): void {
    this.activeVoices += 1;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, startTime);
    if (endFreq !== startFreq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), startTime + duration);
    }

    gain.gain.setValueAtTime(volume, startTime);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.onended = () => {
      this.activeVoices = Math.max(0, this.activeVoices - 1);
      try {
        osc.disconnect();
        gain.disconnect();
      } catch {}
    };
    osc.start(startTime);
    osc.stop(startTime + duration + 0.01);
  }
}

export const sfx = new SoundEngine();
