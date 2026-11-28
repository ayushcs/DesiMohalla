export type SoundKey =
  | "cow"
  | "cat"
  | "dog"
  | "goat"
  | "monkey"
  | "rooster"
  | "sabji_wala"
  | "fart"
  | "yeah_boy"
  | "police_beat"
  | "couple_run"
  | "animal_hit";

const SOUND_URLS: Record<SoundKey, string> = {
  cow: "./sounds/cow.ogg",
  cat: "./sounds/cat.ogg",
  dog: "./sounds/dog.ogg",
  goat: "./sounds/goat.ogg",
  monkey: "./sounds/monkey.ogg",
  rooster: "./sounds/rooster.ogg",
  sabji_wala: "./sounds/sabji_wala.mpeg",
  fart: "./sounds/fart.mp3",
  yeah_boy: "./sounds/yeah_boy.mp3",
  police_beat: "./sounds/police_beat.mp3",
  couple_run: "./sounds/couple_run.mp3",
  animal_hit: "./sounds/animal_hit.mp3"
};
const AMBIENCE_URL = "./sounds/ambience.mp3";
const AMBIENCE_GAIN = 0.14;

interface ActiveSound {
  source: AudioBufferSourceNode;
  gain: GainNode;
  stopping: boolean;
}

/**
 * Proximity-gated Web Audio buffer player for Mohalla animal & vendor sounds.
 * Preloads audio files once and smoothly fades out when the player walks away.
 */
export class AmbientAudio {
  private ctx: AudioContext | null = null;
  private enabled = true;
  private buffers = new Map<SoundKey, AudioBuffer>();
  private loading = new Set<SoundKey>();
  private active = new Map<SoundKey, ActiveSound>();
  private cooldownUntil = new Map<SoundKey, number>();
  private ambienceBuffer: AudioBuffer | null = null;
  private ambienceLoading = false;
  private ambienceSource: AudioBufferSourceNode | null = null;
  private ambienceGain: GainNode | null = null;

  unlock(): void {
    if (!this.ctx) {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new Ctx();
    }
    if (this.ctx.state === "suspended") {
      this.ctx.resume().then(() => {
        if (this.enabled) this.startAmbience();
      }).catch(() => {});
    } else if (this.enabled) {
      this.startAmbience();
    }
    this.preloadAll();
  }

  private preloadAll(): void {
    if (!this.ctx) return;
    (Object.keys(SOUND_URLS) as SoundKey[]).forEach((key) => {
      if (this.buffers.has(key) || this.loading.has(key)) return;
      this.loading.add(key);
      fetch(SOUND_URLS[key])
        .then((res) => (res.ok ? res.arrayBuffer() : Promise.reject(new Error("fetch failed"))))
        .then((arr) => this.ctx!.decodeAudioData(arr))
        .then((buf) => {
          this.buffers.set(key, buf);
        })
        .catch(() => {})
        .finally(() => {
          this.loading.delete(key);
        });
    });

    if (!this.ambienceBuffer && !this.ambienceLoading) {
      this.ambienceLoading = true;
      fetch(AMBIENCE_URL)
        .then((res) => (res.ok ? res.arrayBuffer() : Promise.reject(new Error("fetch failed"))))
        .then((arr) => this.ctx!.decodeAudioData(arr))
        .then((buf) => {
          this.ambienceBuffer = buf;
          if (this.enabled) this.startAmbience();
        })
        .catch(() => {})
        .finally(() => {
          this.ambienceLoading = false;
        });
    }
  }

  private startAmbience(): void {
    if (!this.enabled || !this.ctx || this.ctx.state !== "running") return;
    if (!this.ambienceBuffer || this.ambienceSource) return;

    const source = this.ctx.createBufferSource();
    source.buffer = this.ambienceBuffer;
    source.loop = true;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, this.ctx.currentTime);
    gain.gain.linearRampToValueAtTime(AMBIENCE_GAIN, this.ctx.currentTime + 1.2);

    source.connect(gain);
    gain.connect(this.ctx.destination);

    source.onended = () => {
      if (this.ambienceSource === source) {
        this.ambienceSource = null;
        this.ambienceGain = null;
      }
    };

    this.ambienceSource = source;
    this.ambienceGain = gain;
    source.start();
  }

  private stopAmbience(): void {
    if (!this.ambienceSource || !this.ctx) return;
    const src = this.ambienceSource;
    const gain = this.ambienceGain;
    this.ambienceSource = null;
    this.ambienceGain = null;
    try {
      if (gain) {
        const now = this.ctx.currentTime;
        gain.gain.cancelScheduledValues(now);
        gain.gain.setValueAtTime(gain.gain.value, now);
        gain.gain.linearRampToValueAtTime(0.0001, now + 0.25);
        src.stop(now + 0.28);
      } else {
        src.stop();
      }
    } catch {
      // ignore
    }
  }

  setEnabled(on: boolean): void {
    this.enabled = on;
    if (!on) {
      this.stopAll();
      this.stopAmbience();
    } else {
      this.startAmbience();
    }
  }

  private stopAll(): void {
    for (const [key, entry] of this.active.entries()) {
      this.stopEntry(key, entry);
    }
  }

  private stopEntry(key: SoundKey, entry: ActiveSound): void {
    if (entry.stopping || !this.ctx) return;
    entry.stopping = true;
    const now = this.ctx.currentTime;
    try {
      entry.gain.gain.cancelScheduledValues(now);
      entry.gain.gain.setValueAtTime(entry.gain.gain.value, now);
      entry.gain.gain.linearRampToValueAtTime(0.0001, now + 0.12);
      entry.source.stop(now + 0.14);
    } catch {
      this.active.delete(key);
    }
  }

  /**
   * Called each frame with the highest proximity volume [0..1] for a sound key.
   * Starts playback when near (volume > 0.03) and fades out immediately when out of range.
   */
  updateSound(key: SoundKey, volume: number, cooldownMs = 3200): void {
    if (!this.enabled || volume <= 0.03) {
      const existing = this.active.get(key);
      if (existing) {
        this.stopEntry(key, existing);
      }
      return;
    }

    if (!this.ctx || this.ctx.state !== "running") return;

    const maxGain = key === "sabji_wala" ? 0.55 : 0.65;
    const targetGain = Math.min(1, Math.max(0, volume)) * maxGain;

    const existing = this.active.get(key);
    if (existing && !existing.stopping) {
      existing.gain.gain.setTargetAtTime(targetGain, this.ctx.currentTime, 0.08);
      return;
    }

    const nowMs = performance.now();
    if (nowMs < (this.cooldownUntil.get(key) ?? 0)) return;

    const buffer = this.buffers.get(key);
    if (!buffer) return;

    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(targetGain, this.ctx.currentTime);

    source.connect(gain);
    gain.connect(this.ctx.destination);

    const entry: ActiveSound = { source, gain, stopping: false };
    this.active.set(key, entry);

    source.onended = () => {
      if (this.active.get(key) === entry) {
        this.active.delete(key);
        this.cooldownUntil.set(key, performance.now() + cooldownMs);
      }
    };

    source.start();
  }

  /** Plays a one-shot sound on animal collision/charge if not already playing. */
  playBurst(key: SoundKey, volume = 0.85): void {
    if (!this.enabled || !this.ctx || this.ctx.state !== "running") return;
    if (this.active.has(key)) return;
    this.cooldownUntil.set(key, 0);
    this.updateSound(key, volume, 2500);
  }
}
