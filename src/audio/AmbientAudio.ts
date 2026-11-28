/**
 * Natural Web Audio formant synthesis for animal voices.
 * Respects Speaker toggle and proximity distance.
 */
export class AmbientAudio {
  private ctx: AudioContext | null = null;
  private enabled = true;
  private lastPlayed = new Map<string, number>();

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
  }

  setEnabled(on: boolean): void {
    this.enabled = on;
  }

  private canPlay(key: string, cooldownMs: number): boolean {
    if (!this.enabled) return false;
    const now = performance.now();
    const prev = this.lastPlayed.get(key) ?? 0;
    if (now - prev < cooldownMs) return false;
    this.lastPlayed.set(key, now);
    return true;
  }

  /** Warm dual-formant cow/buffalo moo with natural breath envelope */
  playCowMoo(volume: number): void {
    if (volume <= 0.05 || !this.canPlay("cow", 6500)) return;
    this.unlock();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    osc1.type = "sawtooth";
    osc2.type = "triangle";

    osc1.frequency.setValueAtTime(118, now);
    osc1.frequency.linearRampToValueAtTime(132, now + 0.25);
    osc1.frequency.linearRampToValueAtTime(98, now + 1.05);

    osc2.frequency.setValueAtTime(236, now);
    osc2.frequency.linearRampToValueAtTime(196, now + 1.05);

    const formant = this.ctx.createBiquadFilter();
    formant.type = "bandpass";
    formant.frequency.setValueAtTime(340, now);
    formant.frequency.linearRampToValueAtTime(260, now + 1.0);
    formant.Q.value = 2.2;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.18 * volume, now + 0.18);
    gain.gain.linearRampToValueAtTime(0.14 * volume, now + 0.65);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 1.12);

    osc1.connect(formant);
    osc2.connect(formant);
    formant.connect(gain);
    gain.connect(this.ctx.destination);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 1.15);
    osc2.stop(now + 1.15);
  }

  /** Short percussive dog bark with chesty low-pass burst */
  playDogBark(volume: number): void {
    if (volume <= 0.05 || !this.canPlay("dog", 4200)) return;
    this.unlock();
    if (!this.ctx) return;

    [0, 0.24].forEach((offset) => {
      if (!this.ctx) return;
      const now = this.ctx.currentTime + offset;
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();

      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(290, now);
      osc.frequency.exponentialRampToValueAtTime(135, now + 0.13);

      filter.type = "lowpass";
      filter.frequency.setValueAtTime(900, now);
      filter.frequency.exponentialRampToValueAtTime(320, now + 0.14);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.2 * volume, now + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.17);
    });
  }

  /** Nasal vibrato goat bleat */
  playGoatBleat(volume: number): void {
    if (volume <= 0.05 || !this.canPlay("goat", 6500)) return;
    this.unlock();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(310, now);
    lfo.frequency.value = 22;
    lfoGain.gain.value = 32;
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);

    filter.type = "bandpass";
    filter.frequency.value = 720;
    filter.Q.value = 3.0;

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.11 * volume, now + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.52);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    lfo.start(now);
    osc.stop(now + 0.55);
    lfo.stop(now + 0.55);
  }

  playMonkeyChatter(volume: number): void {
    if (volume <= 0.05 || !this.canPlay("monkey", 5000)) return;
    this.unlock();
    if (!this.ctx) return;

    [0, 0.13, 0.27].forEach((offset, i) => {
      if (!this.ctx) return;
      const now = this.ctx.currentTime + offset;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(580 + i * 80, now);
      osc.frequency.exponentialRampToValueAtTime(920, now + 0.07);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.09 * volume, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.11);
    });
  }

  playRoosterCrow(volume: number): void {
    if (volume <= 0.05 || !this.canPlay("rooster", 8000)) return;
    this.unlock();
    if (!this.ctx) return;

    const notes = [
      { t: 0, f1: 520, f2: 640, dur: 0.14 },
      { t: 0.17, f1: 600, f2: 740, dur: 0.14 },
      { t: 0.34, f1: 720, f2: 490, dur: 0.36 }
    ];
    notes.forEach((n) => {
      if (!this.ctx) return;
      const now = this.ctx.currentTime + n.t;
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(n.f1, now);
      osc.frequency.linearRampToValueAtTime(n.f2, now + n.dur);
      filter.type = "bandpass";
      filter.frequency.value = 1100;
      filter.Q.value = 1.8;
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.1 * volume, now + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + n.dur);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + n.dur + 0.02);
    });
  }
}
