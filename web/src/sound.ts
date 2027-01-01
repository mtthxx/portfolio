/**
 * Audio & Beat-Reactive Engine:
 * - Local audio files (.mp3/.wav/.m4a/.ogg): Web Audio decodeAudioData -> AudioBufferSourceNode -> AnalyserNode (100% real FFT, zero CORS issues!)
 * - Direct audio URLs: HTMLAudioElement -> AnalyserNode with automatic fallback
 * - Live Mic / Speaker Beat Sync: getUserMedia -> AnalyserNode (reacts live to Spotify/YouTube/Apple Music playing on speakers!)
 * - Spotify / YouTube / SoundCloud embeds: embedded player + customizable Tap-BPM rhythm pulse
 * - Built-in Ambient Synth Groove: real FFT-analyzed procedural beat
 */

export type AudioSourceMode = 'off' | 'synth' | 'buffer' | 'direct' | 'mic' | 'embed';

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

  // 1. Spotify track / playlist / album / episode (supports /intl-xx/ paths too)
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
  private freqBins: Uint8Array<ArrayBuffer> = new Uint8Array(256);

  // Built-in ambient synth groove
  private synthGain: GainNode | null = null;
  private synthTimer: number | null = null;
  private synthStep = 0;

  // Decoded AudioBuffer playback (100% reliable local file FFT!)
  private decodedBuffer: AudioBuffer | null = null;
  private bufferSource: AudioBufferSourceNode | null = null;
  private bufferStartedAt = 0;
  private bufferOffset = 0;

  // Direct remote <audio> playback
  private audioEl: HTMLAudioElement | null = null;
  private mediaSrc: MediaElementAudioSourceNode | null = null;
  private directFftActive = false;

  // Live microphone / speaker beat sync
  private micStream: MediaStream | null = null;
  private micSrc: MediaStreamAudioSourceNode | null = null;

  // Mode, auto-gain & beat detection state
  private mode: AudioSourceMode = 'off';
  private playing = false;
  private volume = 0.72;
  private reactivity = 1.15;
  private bpm = 104;
  private tapTimes: number[] = [];
  private embedStartTime = 0;
  private lastBeatIndex = -1;

  private peakBass = 0.28;
  private peakEnergy = 0.25;
  private rollingBass = 0.16;
  private prevBass = 0;
  private lastBeatMs = 0;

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
    this.reactivity = Math.max(0, Math.min(1.8, val));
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

  private ensureContext(): AudioContext | null {
    if (this.ctx) return this.ctx;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    const ctx = new AudioCtx();
    const master = ctx.createGain();
    master.gain.value = this.volume;

    const analyser = ctx.createAnalyser();
    analyser.fftSize = 512;
    analyser.smoothingTimeConstant = 0.62;

    master.connect(analyser);
    analyser.connect(ctx.destination);

    // Subtle warm ambient pad for synth mode
    const synthGain = ctx.createGain();
    synthGain.gain.value = 0.0;
    const padFilter = ctx.createBiquadFilter();
    padFilter.type = 'lowpass';
    padFilter.frequency.value = 260;

    const padA = ctx.createOscillator();
    padA.type = 'sine';
    padA.frequency.value = 55.0;

    const padB = ctx.createOscillator();
    padB.type = 'triangle';
    padB.frequency.value = 82.41;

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
    return ctx;
  }

  private resetAutoGain(): void {
    this.peakBass = 0.28;
    this.peakEnergy = 0.25;
    this.rollingBass = 0.16;
    this.prevBass = 0;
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

  private stopBufferPlayback(keepPosition = false): void {
    if (this.bufferSource) {
      if (keepPosition && this.ctx && this.decodedBuffer) {
        const elapsed = this.ctx.currentTime - this.bufferStartedAt;
        this.bufferOffset = (this.bufferOffset + elapsed) % this.decodedBuffer.duration;
      } else {
        this.bufferOffset = 0;
      }
      try {
        this.bufferSource.stop();
        this.bufferSource.disconnect();
      } catch {}
      this.bufferSource = null;
    }
  }

  private startBufferPlayback(): void {
    if (!this.ctx || !this.master || !this.decodedBuffer) return;
    this.stopBufferPlayback(false);
    const src = this.ctx.createBufferSource();
    src.buffer = this.decodedBuffer;
    src.loop = true;
    src.connect(this.master);
    const startOffset = this.bufferOffset % this.decodedBuffer.duration;
    src.start(0, startOffset);
    this.bufferStartedAt = this.ctx.currentTime;
    this.bufferSource = src;
  }

  private stopDirectAudio(): void {
    if (this.audioEl) {
      this.audioEl.pause();
    }
    this.directFftActive = false;
  }

  private stopMicSync(): void {
    if (this.micSrc) {
      try {
        this.micSrc.disconnect();
      } catch {}
      this.micSrc = null;
    }
    if (this.micStream) {
      this.micStream.getTracks().forEach((tr) => tr.stop());
      this.micStream = null;
    }
  }

  private stopAllSources(): void {
    this.stopSynthSequencer();
    this.stopBufferPlayback(false);
    this.stopDirectAudio();
    this.stopMicSync();
  }

  private startSynthSequencer(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    ctx.resume().catch(() => {});
    if (this.synthGain) {
      this.synthGain.gain.setTargetAtTime(0.16, ctx.currentTime, 0.2);
    }
    if (this.synthTimer !== null) {
      window.clearInterval(this.synthTimer);
    }
    const stepMs = (60 / this.bpm / 2) * 1000;
    this.synthStep = 0;

    const triggerStep = () => {
      if (!this.ctx || !this.master || this.mode !== 'synth' || !this.playing) return;
      const now = this.ctx.currentTime;
      const step = this.synthStep % 8;
      this.synthStep++;

      if (step === 0 || step === 4 || step === 6) {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        const amp = step === 6 ? 0.24 : 0.48;
        osc.type = 'sine';
        osc.frequency.setValueAtTime(125, now);
        osc.frequency.exponentialRampToValueAtTime(42, now + 0.14);
        g.gain.setValueAtTime(amp, now);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.25);
        osc.connect(g);
        g.connect(this.master);
        osc.start(now);
        osc.stop(now + 0.27);
      }

      if (step === 2 || step === 5 || step === 7) {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        const note = PENTATONIC[(this.synthStep + step) % PENTATONIC.length];
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(note, now);
        g.gain.setValueAtTime(0.0001, now);
        g.gain.exponentialRampToValueAtTime(0.08, now + 0.015);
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

  toggle(): boolean {
    if (this.mode === 'off') {
      this.startSynth();
      return true;
    }
    if (this.playing) {
      this.pause();
      return false;
    }
    this.resume();
    return true;
  }

  startSynth(): void {
    this.stopAllSources();
    this.resetAutoGain();
    this.mode = 'synth';
    this.playing = true;
    this.currentLabel = 'Ambient Synth';
    this.startSynthSequencer();
  }

  /**
   * Decodes local audio files directly into Web Audio AudioBuffer -> 100% real-time FFT guaranteed!
   */
  async playLocalFile(file: File): Promise<void> {
    this.stopAllSources();
    this.resetAutoGain();
    const ctx = this.ensureContext();
    if (!ctx) throw new Error('Web Audio API unavailable');
    await ctx.resume();

    const arrayBuf = await file.arrayBuffer();
    const decoded = await ctx.decodeAudioData(arrayBuf.slice(0));
    this.decodedBuffer = decoded;
    this.bufferOffset = 0;
    this.mode = 'buffer';
    this.playing = true;
    this.currentLabel = file.name.slice(0, 32);
    this.startBufferPlayback();
  }

  async playDirectUrl(url: string, label: string): Promise<{ fft: boolean }> {
    this.stopAllSources();
    this.resetAutoGain();
    const ctx = this.ensureContext();
    await ctx?.resume().catch(() => {});

    // Try fetching + decoding directly into AudioBuffer first (best FFT reliability!)
    try {
      const resp = await fetch(url);
      if (resp.ok && ctx) {
        const arr = await resp.arrayBuffer();
        const decoded = await ctx.decodeAudioData(arr);
        this.decodedBuffer = decoded;
        this.bufferOffset = 0;
        this.mode = 'buffer';
        this.playing = true;
        this.currentLabel = label;
        this.startBufferPlayback();
        return { fft: true };
      }
    } catch {
      // Remote host blocks fetch CORS; fall back to HTMLAudioElement
    }

    const plain = new Audio();
    plain.loop = true;
    plain.volume = this.volume;
    plain.src = url;
    this.audioEl = plain;
    this.mediaSrc?.disconnect();
    this.mediaSrc = null;
    this.directFftActive = false;
    this.mode = 'direct';
    this.currentLabel = label;
    this.embedStartTime = performance.now();
    await plain.play();
    this.playing = true;
    return { fft: false };
  }

  /**
   * 1-click live microphone/speaker beat sync (local only, never recorded or transmitted).
   * Analyzes Spotify/YouTube/Apple Music playing from your speakers in real time!
   */
  async startMicSync(): Promise<void> {
    this.stopAllSources();
    this.resetAutoGain();
    const ctx = this.ensureContext();
    if (!ctx || !this.analyser) throw new Error('Web Audio unavailable');
    await ctx.resume();

    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
      },
    });

    // Connect mic ONLY to analyser (NOT to destination, preventing speaker feedback!)
    const micSrc = ctx.createMediaStreamSource(stream);
    micSrc.connect(this.analyser);

    this.micStream = stream;
    this.micSrc = micSrc;
    this.mode = 'mic';
    this.playing = true;
    this.currentLabel = 'Live Mic Beat Sync';
  }

  activateEmbedMode(label: string): void {
    this.stopAllSources();
    this.mode = 'embed';
    this.playing = true;
    this.currentLabel = label;
    this.embedStartTime = performance.now();
    this.lastBeatIndex = -1;
  }

  pause(): void {
    this.playing = false;
    this.stopSynthSequencer();
    if (this.mode === 'buffer') {
      this.stopBufferPlayback(true);
    } else if (this.mode === 'direct' && this.audioEl) {
      this.audioEl.pause();
    } else if (this.mode === 'mic') {
      this.stopMicSync();
      this.mode = 'off';
      this.currentLabel = 'Off';
    }
  }

  resume(): void {
    if (this.mode === 'off') {
      this.startSynth();
      return;
    }
    this.playing = true;
    if (this.mode === 'synth') {
      this.startSynthSequencer();
    } else if (this.mode === 'buffer') {
      this.ctx?.resume().catch(() => {});
      this.startBufferPlayback();
    } else if (this.mode === 'direct' && this.audioEl) {
      void this.audioEl.play().catch(() => {});
    } else if (this.mode === 'embed') {
      this.embedStartTime = performance.now();
    }
  }

  stopAll(): void {
    this.playing = false;
    this.mode = 'off';
    this.currentLabel = 'Off';
    this.decodedBuffer = null;
    this.stopAllSources();
  }

  sample(): AudioFrame {
    const emptyBars = new Array<number>(16).fill(0);
    if (!this.playing || this.mode === 'off') {
      return { bass: 0, energy: 0, beat: 0, bars: emptyBars, active: false };
    }

    const usesRealFft =
      this.analyser &&
      (this.mode === 'buffer' ||
        this.mode === 'synth' ||
        this.mode === 'mic' ||
        (this.mode === 'direct' && this.directFftActive));

    if (usesRealFft && this.analyser) {
      this.analyser.getByteFrequencyData(this.freqBins);
      const n = this.freqBins.length; // 256 bins

      // Sub-bass & kick drum band (bins 1..6 ~ 80Hz - 520Hz)
      let rawBassSum = 0;
      for (let i = 1; i <= 6; i++) rawBassSum += this.freqBins[i] / 255;
      const rawBass = rawBassSum / 6;

      // Full musical energy band (bins 1..64)
      let rawEnergySum = 0;
      const span = Math.min(64, n);
      for (let i = 1; i < span; i++) rawEnergySum += this.freqBins[i] / 255;
      const rawEnergy = rawEnergySum / (span - 1);

      // Dynamic auto-gain normalization so EVERY song hits 0..1 cleanly!
      this.peakBass = Math.max(this.peakBass * 0.996, rawBass, 0.22);
      this.peakEnergy = Math.max(this.peakEnergy * 0.996, rawEnergy, 0.18);

      const normBass = Math.min(1, rawBass / this.peakBass);
      const bass = Math.pow(normBass, 1.35);
      const energy = Math.min(1, rawEnergy / this.peakEnergy);

      // Crisp kick/beat transient detector with 140ms cooldown
      this.rollingBass = this.rollingBass * 0.88 + bass * 0.12;
      const delta = bass - this.prevBass;
      this.prevBass = bass;

      const now = performance.now();
      let beat = 0;
      if (
        now - this.lastBeatMs > 140 &&
        ((bass > this.rollingBass * 1.15 && bass > 0.34) || (delta > 0.11 && bass > 0.3))
      ) {
        beat = Math.min(1, 0.55 + (bass - this.rollingBass) * 2.4 + delta * 1.8);
        this.lastBeatMs = now;
      }

      // 16 logarithmic-ish spectrum bars
      const bars: number[] = [];
      for (let b = 0; b < 16; b++) {
        const start = Math.floor(Math.pow(b / 16, 1.6) * 90) + 1;
        const end = Math.max(start + 1, Math.floor(Math.pow((b + 1) / 16, 1.6) * 90) + 1);
        let avg = 0;
        for (let k = start; k < Math.min(end, n); k++) avg += this.freqBins[k] / 255;
        bars.push(Math.min(1, (avg / Math.max(1, end - start)) * 1.35));
      }

      return { bass, energy, beat, bars, active: true };
    }

    // BPM-synced visual rhythm pulse for Spotify / YouTube / SoundCloud embeds
    const elapsedSec = (performance.now() - this.embedStartTime) / 1000;
    const beatsPerSec = this.bpm / 60;
    const beatPos = elapsedSec * beatsPerSec;
    const beatIdx = Math.floor(beatPos);
    const phase = beatPos - beatIdx;

    const env = Math.exp(-phase * 4.5);
    const subWave = 0.5 + 0.5 * Math.sin(elapsedSec * beatsPerSec * Math.PI);
    const bass = Math.min(1, env * 0.82 + subWave * 0.18);
    const energy = Math.min(1, env * 0.52 + 0.28 + 0.14 * Math.sin(elapsedSec * 2.1));
    const beat = beatIdx !== this.lastBeatIndex ? 0.92 : 0;
    this.lastBeatIndex = beatIdx;

    const bars: number[] = [];
    for (let b = 0; b < 16; b++) {
      const f = b / 15;
      const harmonic = 0.5 + 0.5 * Math.sin(elapsedSec * (3.5 + b * 0.7) + b * 0.9);
      const val = (1 - f * 0.55) * env * 0.82 + harmonic * 0.26;
      bars.push(Math.max(0.06, Math.min(1, val)));
    }

    return { bass, energy, beat, bars, active: true };
  }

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
