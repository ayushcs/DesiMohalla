export type SoundKey = "cow" | "cat" | "dog" | "goat" | "monkey" | "rooster" | "sabji_wala";

const SOUND_URLS: Record<SoundKey, string> = {
  cow: "./sounds/cow.ogg",
  cat: "./sounds/cat.ogg",
  dog: "./sounds/dog.ogg",
  goat: "./sounds/goat.ogg",
  monkey: "./sounds/monkey.ogg",
  rooster: "./sounds/rooster.ogg",
  sabji_wala: "./sounds/sabji_wala.mpeg"
};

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

  unlock(): void {
    if (!this.ctx) {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new Ctx();
    }
    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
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
  }

  setEnabled(on: boolean): void {
    this.enabled = on;
    if (!on) {
      this.stopAll();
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
