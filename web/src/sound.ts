/**
 * Audio & Beat-Reactive Engine:
 * - Direct audio URLs (.mp3/.wav/.ogg/.m4a) & local files -> real Web Audio FFT AnalyserNode
 * - Spotify / YouTube / SoundCloud song & playlist links -> embedded player + Tap-BPM beat sync
 * - Built-in Ambient Synth Groove -> real FFT-analyzed procedural beat (zero external files)
 */

export type AudioSourceMode = 'off' | 'synth' | 'direct' | 'embed';

export interface ParsedAudioLink {
  kind: 'spotify' | 'youtube' | 'soundcloud' | 'direct';
  embedUrl?: string;
  directUrl?: string;
  label: string;
  rawUrl: string;
}

export interface AudioFrame {
  bass: number;
  energy: number;
  beat: number;
  bars: number[];
  active: boolean;
}

const PENTATONIC = [329.63, 392.0, 440.0, 523.25, 587.33, 659.25];

export function parseMusicLink(raw: string): ParsedAudioLink | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  let url: URL;
  try {
    url = new URL(trimmed.startsWith('http') ? trimmed : `https://${trimmed}`);
  } catch {
    return null;
  }

  const host = url.hostname.replace(/^www\./, '').toLowerCase();

  // 1. Spotify track / playlist / album / episode
  if (host === 'open.spotify.com' || host === 'play.spotify.com') {
    const match = url.pathname.match(/\/(track|playlist|album|episode)\/([a-zA-Z0-9]+)/);
    if (match) {
      const [, type, id] = match;
      return {
        kind: 'spotify',
        embedUrl: `https://open.spotify.com/embed/${type}/${id}?utm_source=generator&theme=0`,
        label: `Spotify ${type[0].toUpperCase() + type.slice(1)}`,
        rawUrl: url.toString(),
      };
    }
  }

  // 2. YouTube video / playlist / shorts / music.youtube.com
  if (
    host === 'youtube.com' ||
    host === 'm.youtube.com' ||
    host === 'music.youtube.com' ||
    host === 'youtu.be'
  ) {
    const listId = url.searchParams.get('list');
    let videoId = url.searchParams.get('v');
    if (host === 'youtu.be') {
      videoId = url.pathname.slice(1).split('/')[0] || null;
    } else if (url.pathname.startsWith('/shorts/')) {
      videoId = url.pathname.split('/')[2] || null;
    } else if (url.pathname.startsWith('/embed/')) {
      videoId = url.pathname.split('/')[2] || null;
    }

    if (videoId && listId) {
      return {
        kind: 'youtube',
        embedUrl: `https://www.youtube.com/embed/${videoId}?list=${encodeURIComponent(listId)}&autoplay=1&rel=0`,
        label: 'YouTube Playlist',
        rawUrl: url.toString(),
      };
    }
    if (listId) {
      return {
        kind: 'youtube',
        embedUrl: `https://www.youtube.com/embed/videoseries?list=${encodeURIComponent(listId)}&autoplay=1&rel=0`,
        label: 'YouTube Playlist',
        rawUrl: url.toString(),
      };
    }
    if (videoId) {
      return {
        kind: 'youtube',
        embedUrl: `https://www.youtube.com/embed/${videoId}?autoplay=1&rel=0`,
        label: 'YouTube Track',
        rawUrl: url.toString(),
      };
    }
  }

  // 3. SoundCloud track / playlist
  if (host === 'soundcloud.com' || host === 'm.soundcloud.com') {
    return {
      kind: 'soundcloud',
      embedUrl: `https://w.soundcloud.com/player/?url=${encodeURIComponent(url.toString())}&color=%2334d399&auto_play=true&hide_related=true&show_comments=false&show_user=true&show_reposts=false&show_teaser=false`,
      label: 'SoundCloud',
      rawUrl: url.toString(),
    };
  }

  // 4. Direct audio URL (.mp3, .wav, .ogg, .m4a, stream, etc.)
  const fileName = decodeURIComponent(url.pathname.split('/').pop() || host).slice(0, 32);
  return {
    kind: 'direct',
    directUrl: url.toString(),
    label: fileName || 'Audio Stream',
    rawUrl: url.toString(),
  };
}

export class Soundscape {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private freqBins: Uint8Array<ArrayBuffer> = new Uint8Array(128);

  // Built-in ambient synth groove
  private synthGain: GainNode | null = null;
  private synthTimer: number | null = null;
  private synthStep = 0;

  // Direct <audio> playback
  private audioEl: HTMLAudioElement | null = null;
  private mediaSrc: MediaElementAudioSourceNode | null = null;
  private objectUrl: string | null = null;
  private directFftActive = false;

  // Mode & beat state
  private mode: AudioSourceMode = 'off';
  private playing = false;
  private volume = 0.65;
  private reactivity = 0.9;
  private bpm = 104;
  private tapTimes: number[] = [];
  private embedStartTime = 0;
  private lastBeatIndex = -1;
  private rollingBass = 0.15;

  private noteIdx = 0;
  private lastTick = 0;
  private currentLabel = 'Off';

  isEnabled(): boolean {
    return this.mode !== 'off' && this.playing;
  }

  getMode(): AudioSourceMode {
    return this.mode;
  }

  getLabel(): string {
    return this.currentLabel;
  }

  getBpm(): number {
    return this.bpm;
  }

  getReactivity(): number {
    return this.reactivity;
  }

  setReactivity(val: number): void {
    this.reactivity = Math.max(0, Math.min(1.5, val));
  }

  setVolume(val: number): void {
    this.volume = Math.max(0, Math.min(1, val));
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.04);
    }
    if (this.audioEl) {
      this.audioEl.volume = this.volume;
    }
  }

  tapTempo(): number {
    const now = performance.now();
    this.tapTimes = this.tapTimes.filter((t) => now - t < 2600);
    this.tapTimes.push(now);
    if (this.tapTimes.length >= 2) {
      let sum = 0;
      for (let i = 1; i < this.tapTimes.length; i++) {
        sum += this.tapTimes[i] - this.tapTimes[i - 1];
      }
      const avgMs = sum / (this.tapTimes.length - 1);
      this.bpm = Math.round(Math.max(60, Math.min(180, 60000 / avgMs)));
    }
    this.embedStartTime = now;
    this.lastBeatIndex = -1;
    return this.bpm;
  }

  private ensureContext(): void {
    if (this.ctx) return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const master = ctx.createGain();
    master.gain.value = this.volume;

    const analyser = ctx.createAnalyser();
    analyser.fftSize = 256;
    analyser.smoothingTimeConstant = 0.78;

    master.connect(analyser);
    analyser.connect(ctx.destination);

    // Warm subtle ambient pad layer for synth mode
    const synthGain = ctx.createGain();
    synthGain.gain.value = 0.0;
    const padFilter = ctx.createBiquadFilter();
    padFilter.type = 'lowpass';
    padFilter.frequency.value = 260;

    const padA = ctx.createOscillator();
    padA.type = 'sine';
    padA.frequency.value = 55.0; // A1

    const padB = ctx.createOscillator();
    padB.type = 'triangle';
    padB.frequency.value = 82.41; // E2

    padA.connect(padFilter);
    padB.connect(padFilter);
    padFilter.connect(synthGain);
    synthGain.connect(master);

    padA.start();
    padB.start();

    this.ctx = ctx;
    this.master = master;
    this.analyser = analyser;
    this.synthGain = synthGain;
    this.freqBins = new Uint8Array(analyser.frequencyBinCount);
  }

  private stopSynthSequencer(): void {
    if (this.synthTimer !== null) {
      window.clearInterval(this.synthTimer);
      this.synthTimer = null;
    }
    if (this.synthGain && this.ctx) {
      this.synthGain.gain.setTargetAtTime(0.0, this.ctx.currentTime, 0.08);
    }
  }

  private startSynthSequencer(): void {
    this.ensureContext();
    this.ctx?.resume().catch(() => {});
    if (this.synthGain && this.ctx) {
      this.synthGain.gain.setTargetAtTime(0.16, this.ctx.currentTime, 0.25);
    }
    this.stopSynthTimerOnly();
    const stepMs = (60 / this.bpm / 2) * 1000; // 8th notes
    this.synthStep = 0;

    const triggerStep = () => {
      if (!this.ctx || !this.master || this.mode !== 'synth' || !this.playing) return;
      const now = this.ctx.currentTime;
      const step = this.synthStep % 8;
      this.synthStep++;

      // Deep warm sub-kick on beats 0 and 4 (and subtle syncopated ghost on 6)
      if (step === 0 || step === 4 || step === 6) {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        const amp = step === 6 ? 0.16 : 0.34;
        osc.type = 'sine';
        osc.frequency.setValueAtTime(118, now);
        osc.frequency.exponentialRampToValueAtTime(42, now + 0.14);
        g.gain.setValueAtTime(amp, now);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
        osc.connect(g);
        g.connect(this.master);
        osc.start(now);
        osc.stop(now + 0.26);
      }

      // Soft pentatonic glass arpeggio sparkle on off-beats
      if (step === 2 || step === 5 || step === 7) {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        const note = PENTATONIC[(this.synthStep + step) % PENTATONIC.length];
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(note, now);
        g.gain.setValueAtTime(0.0001, now);
        g.gain.exponentialRampToValueAtTime(0.065, now + 0.015);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
        osc.connect(g);
        g.connect(this.master);
        osc.start(now);
        osc.stop(now + 0.24);
      }
    };

    triggerStep();
    this.synthTimer = window.setInterval(triggerStep, stepMs);
  }

  private stopSynthTimerOnly(): void {
    if (this.synthTimer !== null) {
      window.clearInterval(this.synthTimer);
      this.synthTimer = null;
    }
  }

  private stopDirectAudio(): void {
    if (this.audioEl) {
      this.audioEl.pause();
    }
    this.directFftActive = false;
  }

  toggle(): boolean {
    if (this.mode === 'off') {
      this.startSynth();
      return true;
    }
    if (this.playing) {
      this.pause();
      return false;
    } else {
      this.resume();
      return true;
    }
  }

  startSynth(): void {
    this.stopDirectAudio();
    this.mode = 'synth';
    this.playing = true;
    this.currentLabel = 'Ambient Synth';
    this.startSynthSequencer();
  }

  async playDirectUrl(url: string, label: string, isBlob = false): Promise<{ fft: boolean }> {
    this.stopSynthSequencer();
    this.ensureContext();
    await this.ctx?.resume().catch(() => {});

    if (this.objectUrl && !isBlob) {
      URL.revokeObjectURL(this.objectUrl);
      this.objectUrl = null;
    }
    if (isBlob) {
      if (this.objectUrl) URL.revokeObjectURL(this.objectUrl);
      this.objectUrl = url;
    }

    // Create fresh audio element when switching CORS modes cleanly
    this.stopDirectAudio();
    const el = new Audio();
    el.loop = true;
    el.volume = this.volume;
    el.crossOrigin = 'anonymous';
    el.src = url;
    this.audioEl = el;
    this.mode = 'direct';
    this.currentLabel = label;

    try {
      if (this.ctx && this.master) {
        this.mediaSrc?.disconnect();
        this.mediaSrc = this.ctx.createMediaElementSource(el);
        this.mediaSrc.connect(this.master);
      }
      await el.play();
      this.playing = true;
      this.directFftActive = true;
      return { fft: true };
    } catch {
      // Fallback without CORS if remote host omits Access-Control-Allow-Origin
      const plain = new Audio();
      plain.loop = true;
      plain.volume = this.volume;
      plain.src = url;
      this.audioEl = plain;
      this.mediaSrc?.disconnect();
      this.mediaSrc = null;
      this.directFftActive = false;
      this.embedStartTime = performance.now();
      await plain.play();
      this.playing = true;
      return { fft: false };
    }
  }

  activateEmbedMode(label: string): void {
    this.stopSynthSequencer();
    this.stopDirectAudio();
    this.mode = 'embed';
    this.playing = true;
    this.currentLabel = label;
    this.embedStartTime = performance.now();
    this.lastBeatIndex = -1;
  }

  pause(): void {
    this.playing = false;
    this.stopSynthSequencer();
    if (this.audioEl) this.audioEl.pause();
  }

  resume(): void {
    if (this.mode === 'off') {
      this.startSynth();
      return;
    }
    this.playing = true;
    if (this.mode === 'synth') {
      this.startSynthSequencer();
    } else if (this.mode === 'direct' && this.audioEl) {
      this.ctx?.resume().catch(() => {});
      void this.audioEl.play().catch(() => {});
    } else if (this.mode === 'embed') {
      this.embedStartTime = performance.now();
    }
  }

  stopAll(): void {
    this.playing = false;
    this.mode = 'off';
    this.currentLabel = 'Off';
    this.stopSynthSequencer();
    this.stopDirectAudio();
  }

  /**
   * Sample live audio telemetry every animation frame for Rust/WASM shaders + spectrum canvas.
   */
  sample(): AudioFrame {
    const emptyBars = new Array<number>(16).fill(0);
    if (!this.playing || this.mode === 'off') {
      return { bass: 0, energy: 0, beat: 0, bars: emptyBars, active: false };
    }

    // Real FFT path (Direct audio / Local file with CORS or Built-in Synth)
    if (this.analyser && (this.mode === 'synth' || (this.mode === 'direct' && this.directFftActive))) {
      this.analyser.getByteFrequencyData(this.freqBins);
      const n = this.freqBins.length;

      // Bass: bins 0..10 (~0 - 1.7kHz low end weighted heavily on 0..5)
      let bassSum = 0;
      for (let i = 0; i < 8; i++) bassSum += this.freqBins[i] / 255;
      const bass = Math.min(1, (bassSum / 8) * 1.35);

      // Overall energy: bins 0..48
      let totalSum = 0;
      const span = Math.min(48, n);
      for (let i = 0; i < span; i++) totalSum += this.freqBins[i] / 255;
      const energy = Math.min(1, (totalSum / span) * 1.4);

      // Beat onset spike detection against rolling bass average
      this.rollingBass = this.rollingBass * 0.92 + bass * 0.08;
      const beat = bass > this.rollingBass * 1.24 && bass > 0.2 ? Math.min(1, (bass - this.rollingBass) * 3.2 + 0.35) : 0;

      // 16 spectrum bars for compact visualizer
      const bars: number[] = [];
      for (let b = 0; b < 16; b++) {
        const start = Math.floor((b / 16) * 44);
        const end = Math.max(start + 1, Math.floor(((b + 1) / 16) * 44));
        let avg = 0;
        for (let k = start; k < end; k++) avg += this.freqBins[k] / 255;
        bars.push(Math.min(1, (avg / (end - start)) * 1.25));
      }

      return { bass, energy, beat, bars, active: true };
    }

    // Smooth BPM-synced visual rhythm pulse for Spotify / YouTube / SoundCloud embeds
    const elapsedSec = (performance.now() - this.embedStartTime) / 1000;
    const beatsPerSec = this.bpm / 60;
    const beatPos = elapsedSec * beatsPerSec;
    const beatIdx = Math.floor(beatPos);
    const phase = beatPos - beatIdx;

    const env = Math.exp(-phase * 5.2);
    const subWave = 0.5 + 0.5 * Math.sin(elapsedSec * beatsPerSec * Math.PI);
    const bass = Math.min(1, env * 0.72 + subWave * 0.16);
    const energy = Math.min(1, env * 0.45 + 0.24 + 0.12 * Math.sin(elapsedSec * 2.1));
    const beat = beatIdx !== this.lastBeatIndex ? 0.85 : 0;
    this.lastBeatIndex = beatIdx;

    const bars: number[] = [];
    for (let b = 0; b < 16; b++) {
      const f = b / 15;
      const harmonic = 0.5 + 0.5 * Math.sin(elapsedSec * (3.5 + b * 0.7) + b * 0.9);
      const val = (1 - f * 0.55) * env * 0.75 + harmonic * 0.28;
      bars.push(Math.max(0.06, Math.min(1, val)));
    }

    return { bass, energy, beat, bars, active: true };
  }

  // Subtle UI micro-SFX (only active when synth/direct Web Audio is running)
  playHover(): void {
    if (!this.playing || this.mode !== 'synth' || !this.ctx || !this.master) return;
    const now = this.ctx.currentTime;
    if (now - this.lastTick < 0.065) return;
    this.lastTick = now;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    const freq = PENTATONIC[this.noteIdx % PENTATONIC.length];
    this.noteIdx++;

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.045, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);

    osc.connect(gain);
    gain.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  playSceneTick(): void {
    if (!this.playing || this.mode !== 'synth' || !this.ctx || !this.master) return;
    const now = this.ctx.currentTime;
    if (now - this.lastTick < 0.16) return;
    this.lastTick = now;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(210, now);
    osc.frequency.exponentialRampToValueAtTime(132, now + 0.08);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.07, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);

    osc.connect(gain);
    gain.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  playChord(): void {
    if (!this.playing || this.mode !== 'synth' || !this.ctx || !this.master) return;
    const now = this.ctx.currentTime;
    [261.63, 329.63, 392.0].forEach((f, idx) => {
      if (!this.ctx || !this.master) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now + idx * 0.025);
      gain.gain.setValueAtTime(0.0001, now + idx * 0.025);
      gain.gain.exponentialRampToValueAtTime(0.04, now + idx * 0.025 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.025 + 0.3);
      osc.connect(gain);
      gain.connect(this.master);
      osc.start(now + idx * 0.025);
      osc.stop(now + idx * 0.025 + 0.32);
    });
  }
}
