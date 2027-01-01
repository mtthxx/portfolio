import { parseMusicLink, type Soundscape } from '../sound';
import { showToast } from './overlays';

const STORAGE_KEY = 'latent-cv-audio-link';

export interface AudioDockOptions {
  defaultUrl?: string;
  onStateChange: () => void;
}

async function fetchSpotifyTitle(rawUrl: string): Promise<string | null> {
  try {
    const res = await fetch(
      `https://open.spotify.com/oembed?url=${encodeURIComponent(rawUrl)}`
    );
    if (!res.ok) return null;
    const data = (await res.json()) as { title?: string };
    return data.title?.trim() || null;
  } catch {
    return null;
  }
}

export function setupAudioDock(sound: Soundscape, opts: AudioDockOptions) {
  const dock = document.getElementById('audio-dock') as HTMLElement | null;
  const toggleBtn = document.getElementById('sound-toggle') as HTMLButtonElement | null;
  const closeBtn = document.getElementById('audio-dock-close') as HTMLButtonElement | null;
  const form = document.getElementById('audio-link-form') as HTMLFormElement | null;
  const urlInput = document.getElementById('audio-url-input') as HTMLInputElement | null;
  const fileInput = document.getElementById('audio-file-input') as HTMLInputElement | null;
  const synthBtn = document.getElementById('audio-synth-btn') as HTMLButtonElement | null;
  const playPauseBtn = document.getElementById('audio-playpause-btn') as HTMLButtonElement | null;
  const stopBtn = document.getElementById('audio-stop-btn') as HTMLButtonElement | null;
  const tapBtn = document.getElementById('audio-tap-btn') as HTMLButtonElement | null;
  const bpmBadge = document.getElementById('audio-bpm-val') as HTMLElement | null;
  const reactSlider = document.getElementById('audio-react-slider') as HTMLInputElement | null;
  const statusEl = document.getElementById('audio-dock-status') as HTMLElement | null;
  const embedSlot = document.getElementById('audio-embed-slot') as HTMLElement | null;
  const spectrumCanvas = document.getElementById('audio-spectrum') as HTMLCanvasElement | null;
  const spectrumCtx = spectrumCanvas?.getContext('2d') ?? null;

  let isDockOpen = false;
  let hasAutoLoadedEmbed = false;

  const setStatus = (text: string) => {
    if (statusEl) statusEl.textContent = text;
  };

  const clearEmbed = () => {
    if (embedSlot) {
      embedSlot.innerHTML = '';
      embedSlot.hidden = true;
    }
  };

  const syncButtons = () => {
    const active = sound.isEnabled();
    const mode = sound.getMode();
    if (playPauseBtn) {
      playPauseBtn.textContent = mode === 'embed' ? (active ? 'Pause Pulse' : 'Resume Pulse') : active ? 'Pause' : 'Play';
    }
    if (synthBtn) {
      synthBtn.classList.toggle('is-active', mode === 'synth' && active);
    }
    if (bpmBadge) {
      bpmBadge.textContent = `${sound.getBpm()} BPM`;
    }
    opts.onStateChange();
  };

  const loadLink = async (raw: string, persist = true, silent = false) => {
    const parsed = parseMusicLink(raw);
    if (!parsed) {
      if (!silent) showToast('Paste a Spotify, YouTube, SoundCloud, or direct .mp3/.wav URL');
      return;
    }

    if (persist) {
      try {
        localStorage.setItem(STORAGE_KEY, parsed.rawUrl);
      } catch {}
    }

    if (parsed.kind === 'direct' && parsed.directUrl) {
      clearEmbed();
      setStatus(`Loading ${parsed.label}…`);
      try {
        const res = await sound.playDirectUrl(parsed.directUrl, parsed.label, false);
        setStatus(
          res.fft
            ? `Live FFT Beat Sync · ${parsed.label}`
            : `Playing (${parsed.label}) · Rhythm Pulse (CORS restricted FFT)`
        );
        if (!silent) {
          showToast(res.fft ? `Beat-reactive audio active: ${parsed.label}` : `Playing ${parsed.label}`);
        }
      } catch {
        setStatus('Could not stream that URL. Try a direct .mp3 or drop a local audio file.');
        if (!silent) showToast('Could not play that direct URL');
      }
      syncButtons();
      return;
    }

    // Spotify / YouTube / SoundCloud embed player
    if (parsed.embedUrl && embedSlot) {
      const height = parsed.kind === 'spotify' ? 152 : parsed.kind === 'youtube' ? 190 : 120;
      embedSlot.innerHTML = '';

      const iframe = document.createElement('iframe');
      iframe.src = parsed.embedUrl;
      iframe.width = '100%';
      iframe.height = String(height);
      iframe.setAttribute('frameborder', '0');
      iframe.setAttribute('allowfullscreen', '');
      iframe.allow = 'autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture';
      iframe.style.border = '0';
      iframe.style.borderRadius = '10px';
      iframe.style.display = 'block';
      iframe.style.width = '100%';
      iframe.title = `${parsed.label} player`;
      embedSlot.appendChild(iframe);

      embedSlot.hidden = false;
      sound.activateEmbedMode(parsed.label);
      setStatus(
        `${parsed.label} loaded — press ▶ inside player below · Tap BPM (${sound.getBpm()})`
      );
      if (!silent) {
        showToast(`${parsed.label} ready — press ▶ inside the player`);
      }
      syncButtons();

      // Enrich status with real Spotify track/playlist title asynchronously
      if (parsed.kind === 'spotify') {
        const title = await fetchSpotifyTitle(parsed.rawUrl);
        if (title && sound.getMode() === 'embed') {
          setStatus(`♪ ${title} — press ▶ below · Tap BPM (${sound.getBpm()})`);
        }
      }
    }
  };

  // Pre-fill saved link or cv.toml default link
  const initialUrl = (() => {
    try {
      return localStorage.getItem(STORAGE_KEY) || opts.defaultUrl || '';
    } catch {
      return opts.defaultUrl || '';
    }
  })();

  if (initialUrl && urlInput) {
    urlInput.value = initialUrl;
  }

  form?.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!urlInput) return;
    hasAutoLoadedEmbed = true;
    void loadLink(urlInput.value, true, false);
  });

  // Local audio file picker (.mp3 / .wav / .m4a / .ogg) -> guaranteed real-time FFT!
  fileInput?.addEventListener('change', async () => {
    const file = fileInput.files?.[0];
    if (!file) return;
    clearEmbed();
    hasAutoLoadedEmbed = true;
    const blobUrl = URL.createObjectURL(file);
    try {
      await sound.playDirectUrl(blobUrl, file.name, true);
      setStatus(`Live FFT Beat Sync · ${file.name}`);
      showToast(`Live FFT beat sync active: ${file.name}`);
    } catch {
      setStatus('Could not decode that audio file.');
    }
    syncButtons();
  });

  synthBtn?.addEventListener('click', () => {
    clearEmbed();
    hasAutoLoadedEmbed = true;
    if (sound.getMode() === 'synth' && sound.isEnabled()) {
      sound.pause();
      setStatus('Ambient synth paused');
    } else {
      sound.startSynth();
      setStatus('Live FFT Beat Sync · Ambient Synth Groove');
      showToast('Ambient Synth beat reactivity active');
    }
    syncButtons();
  });

  playPauseBtn?.addEventListener('click', () => {
    if (sound.getMode() === 'off') {
      if (urlInput && urlInput.value.trim()) {
        hasAutoLoadedEmbed = true;
        void loadLink(urlInput.value, true, false);
        return;
      }
      sound.startSynth();
      setStatus('Live FFT Beat Sync · Ambient Synth Groove');
    } else if (sound.isEnabled()) {
      sound.pause();
      setStatus(sound.getMode() === 'embed' ? 'Visual beat pulse paused' : 'Audio paused');
    } else {
      sound.resume();
      setStatus(`Active · ${sound.getLabel()}`);
    }
    syncButtons();
  });

  stopBtn?.addEventListener('click', () => {
    clearEmbed();
    sound.stopAll();
    setStatus('Off — drop a Spotify, YouTube, SoundCloud, or .mp3 link');
    syncButtons();
  });

  tapBtn?.addEventListener('click', () => {
    const bpm = sound.tapTempo();
    if (bpmBadge) bpmBadge.textContent = `${bpm} BPM`;
    if (sound.getMode() === 'embed') {
      setStatus(`${sound.getLabel()} · Synced at ${bpm} BPM`);
    }
  });

  reactSlider?.addEventListener('input', () => {
    sound.setReactivity(Number(reactSlider.value));
  });

  const open = () => {
    if (!dock) return;
    isDockOpen = true;
    dock.classList.add('is-open');
    dock.setAttribute('aria-hidden', 'false');
    toggleBtn?.setAttribute('aria-expanded', 'true');

    // Auto-mount default/saved Spotify/YouTube embed the first time user opens Music dock
    if (!hasAutoLoadedEmbed && sound.getMode() === 'off' && urlInput?.value.trim()) {
      const parsed = parseMusicLink(urlInput.value);
      if (parsed && parsed.kind !== 'direct') {
        hasAutoLoadedEmbed = true;
        void loadLink(urlInput.value, false, true);
      }
    }
  };

  const close = () => {
    if (!dock) return;
    isDockOpen = false;
    // Keep dock mounted (visibility/opacity only) so Spotify/YouTube keeps playing in background!
    dock.classList.remove('is-open');
    dock.setAttribute('aria-hidden', 'true');
    toggleBtn?.setAttribute('aria-expanded', 'false');
  };

  const toggleOpen = () => {
    if (isDockOpen) close();
    else open();
  };

  toggleBtn?.addEventListener('click', toggleOpen);
  closeBtn?.addEventListener('click', close);

  document.addEventListener('click', (e) => {
    if (!isDockOpen || !dock) return;
    const t = e.target as Node;
    if (!dock.contains(t) && !toggleBtn?.contains(t)) {
      close();
    }
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && isDockOpen) close();
  });

  const drawSpectrum = (bars: number[]) => {
    if (!spectrumCanvas || !spectrumCtx || !isDockOpen) return;
    const w = spectrumCanvas.width;
    const h = spectrumCanvas.height;
    spectrumCtx.clearRect(0, 0, w, h);

    const isLight = document.documentElement.getAttribute('data-theme') === 'light';
    const gap = 3;
    const barW = (w - gap * (bars.length - 1)) / bars.length;

    for (let i = 0; i < bars.length; i++) {
      const v = Math.max(0.06, bars[i] ?? 0);
      const bh = v * (h - 4);
      const x = i * (barW + gap);
      const y = h - bh;
      spectrumCtx.fillStyle = isLight
        ? i % 3 === 0
          ? '#047857'
          : '#15803d'
        : i % 4 === 0
          ? '#f5d08a'
          : '#34d399';
      spectrumCtx.beginPath();
      spectrumCtx.roundRect(x, y, barW, bh, 2);
      spectrumCtx.fill();
    }
  };

  syncButtons();

  return {
    open,
    close,
    toggleOpen,
    drawSpectrum,
    isOpen: () => isDockOpen,
  };
}
