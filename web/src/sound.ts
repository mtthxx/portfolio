/**
 * Procedural Web Audio API Soundscape (Zero external audio files)
 * Muted by default; 1-click toggle unlocks subtle studio micro-feedback + warm sub-drone.
 */

const PENTATONIC = [329.63, 392.0, 440.0, 523.25, 587.33, 659.25];

export class Soundscape {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private droneGain: GainNode | null = null;
  private enabled = false;
  private noteIdx = 0;
  private lastTick = 0;

  isEnabled(): boolean {
    return this.enabled;
  }

  toggle(): boolean {
    this.enabled = !this.enabled;
    if (this.enabled) {
      this.ensureContext();
      this.ctx?.resume().catch(() => {});
      if (this.master && this.ctx) {
        this.master.gain.setTargetAtTime(0.32, this.ctx.currentTime, 0.08);
      }
      if (this.droneGain && this.ctx) {
        this.droneGain.gain.setTargetAtTime(0.055, this.ctx.currentTime, 0.45);
      }
      this.playChord();
    } else {
      if (this.master && this.ctx) {
        this.master.gain.setTargetAtTime(0.0, this.ctx.currentTime, 0.06);
      }
      if (this.droneGain && this.ctx) {
        this.droneGain.gain.setTargetAtTime(0.0, this.ctx.currentTime, 0.12);
      }
    }
    return this.enabled;
  }

  private ensureContext(): void {
    if (this.ctx) return;
    const AudioCtx =
      window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const master = ctx.createGain();
    master.gain.value = 0.0;
    master.connect(ctx.destination);

    // Subtle warm filtered sub-harmonic studio pad (55Hz + 82.4Hz)
    const droneGain = ctx.createGain();
    droneGain.gain.value = 0.0;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 210;

    const oscA = ctx.createOscillator();
    oscA.type = 'sine';
    oscA.frequency.value = 55.0;

    const oscB = ctx.createOscillator();
    oscB.type = 'triangle';
    oscB.frequency.value = 82.41;

    oscA.connect(filter);
    oscB.connect(filter);
    filter.connect(droneGain);
    droneGain.connect(master);

    oscA.start();
    oscB.start();

    this.ctx = ctx;
    this.master = master;
    this.droneGain = droneGain;
  }

  playHover(): void {
    if (!this.enabled || !this.ctx || !this.master) return;
    const now = this.ctx.currentTime;
    if (now - this.lastTick < 0.055) return;
    this.lastTick = now;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    const freq = PENTATONIC[this.noteIdx % PENTATONIC.length];
    this.noteIdx++;

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.06, now + 0.06);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.09, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);

    osc.connect(gain);
    gain.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  playSceneTick(): void {
    if (!this.enabled || !this.ctx || !this.master) return;
    const now = this.ctx.currentTime;
    if (now - this.lastTick < 0.14) return;
    this.lastTick = now;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(140, now + 0.08);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.12, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);

    osc.connect(gain);
    gain.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  playChord(): void {
    if (!this.enabled || !this.ctx || !this.master) return;
    const now = this.ctx.currentTime;
    const freqs = [261.63, 329.63, 392.0, 523.25];
    freqs.forEach((f, idx) => {
      if (!this.ctx || !this.master) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now + idx * 0.025);

      gain.gain.setValueAtTime(0.0001, now + idx * 0.025);
      gain.gain.exponentialRampToValueAtTime(0.075, now + idx * 0.025 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.025 + 0.36);

      osc.connect(gain);
      gain.connect(this.master);
      osc.start(now + idx * 0.025);
      osc.stop(now + idx * 0.025 + 0.38);
    });
  }
}
