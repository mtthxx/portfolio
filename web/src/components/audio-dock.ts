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
  const micBtn = document.getElementById('audio-mic-btn') as HTMLButtonElement | null;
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
      playPauseBtn.textContent =
        mode === 'embed' ? (active ? 'Pause Pulse' : 'Resume Pulse') : active ? 'Pause' : 'Play';
    }
    if (synthBtn) {
      synthBtn.classList.toggle('is-active', mode === 'synth' && active);
    }
    if (micBtn) {
      micBtn.classList.toggle('is-active', mode === 'mic' && active);
    }
    if (bpmBadge) {
      bpmBadge.textContent = `${sound.getBpm()} BPM`;
    }
    opts.onStateChange();
  };

  const handleLocalFile = async (file: File) => {
    clearEmbed();
    hasAutoLoadedEmbed = true;
    setStatus(`Decoding ${file.name} for live FFT…`);
    try {
      await sound.playLocalFile(file);
      setStatus(`LIVE FFT BEAT SYNC · ${file.name}`);
      showToast(`Live FFT beat sync active: ${file.name}`);
    } catch {
      setStatus('Could not decode that audio file. Try .mp3, .wav, or .m4a.');
      showToast('Failed to decode audio file');
    }
    syncButtons();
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
        const res = await sound.playDirectUrl(parsed.directUrl, parsed.label);
        setStatus(
          res.fft
            ? `LIVE FFT BEAT SYNC · ${parsed.label}`
            : `Playing ${parsed.label} · Rhythm Pulse (CORS restricted FFT)`
        );
        if (!silent) {
          showToast(res.fft ? `Live FFT active: ${parsed.label}` : `Playing ${parsed.label}`);
        }
      } catch {
        setStatus('Could not stream that URL. Drop a local .mp3/.wav file for guaranteed FFT.');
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

      // Helpful fallback bar below embed for external open / mic sync tip
      const foot = document.createElement('div');
      foot.className = 'audio-embed-foot';
      foot.innerHTML = `<span>Embed blank? Use Chrome/Safari or Mic Beat Sync</span><a href="${parsed.rawUrl}" target="_blank" rel="noopener noreferrer">Open ↗</a>`;
      embedSlot.appendChild(foot);

      embedSlot.hidden = false;
      sound.activateEmbedMode(parsed.label);
      setStatus(`${parsed.label} — press ▶ below · Tap BPM or use Mic Sync`);
      if (!silent) {
        showToast(`${parsed.label} loaded — press ▶ inside the player`);
      }
      syncButtons();

      if (parsed.kind === 'spotify') {
        const title = await fetchSpotifyTitle(parsed.rawUrl);
        if (title && sound.getMode() === 'embed') {
          setStatus(`♪ ${title} — press ▶ below · Tap BPM (${sound.getBpm()})`);
        }
      }
    }
  };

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

  // File picker (.mp3 / .wav / .m4a / .ogg)
  fileInput?.addEventListener('change', () => {
    const file = fileInput.files?.[0];
    if (file) void handleLocalFile(file);
    fileInput.value = '';
  });

  // Drag & drop audio file directly onto the Audio Dock
  dock?.addEventListener('dragover', (e) => {
    e.preventDefault();
    dock.classList.add('is-dragover');
  });
  dock?.addEventListener('dragleave', () => {
    dock.classList.remove('is-dragover');
  });
  dock?.addEventListener('drop', (e) => {
    e.preventDefault();
    dock.classList.remove('is-dragover');
    const file = e.dataTransfer?.files?.[0];
    if (file) void handleLocalFile(file);
  });

  synthBtn?.addEventListener('click', () => {
    clearEmbed();
    hasAutoLoadedEmbed = true;
    if (sound.getMode() === 'synth' && sound.isEnabled()) {
      sound.pause();
      setStatus('Ambient synth paused');
    } else {
      sound.startSynth();
      setStatus('LIVE FFT BEAT SYNC · Ambient Synth Groove');
      showToast('Ambient Synth beat reactivity active');
    }
    syncButtons();
  });

  micBtn?.addEventListener('click', async () => {
    hasAutoLoadedEmbed = true;
    if (sound.getMode() === 'mic' && sound.isEnabled()) {
      sound.pause();
      setStatus('Mic beat sync stopped');
      syncButtons();
      return;
    }
    try {
      setStatus('Requesting local mic access for live beat sync…');
      await sound.startMicSync();
      setStatus('LIVE MIC BEAT SYNC · Play Spotify/YouTube on speakers!');
      showToast('Listening to live beats locally (never recorded)');
    } catch {
      setStatus('Mic permission denied. Upload an .mp3/.wav file for direct FFT sync.');
      showToast('Mic access unavailable');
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
      setStatus('LIVE FFT BEAT SYNC · Ambient Synth Groove');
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
    setStatus('Off — drop a local .mp3/.wav, Spotify/YouTube link, or use Mic Sync');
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
