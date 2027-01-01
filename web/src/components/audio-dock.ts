import { parseMusicLink, type Soundscape } from '../sound';
import { showToast } from './overlays';

const STORAGE_KEY = 'latent-cv-audio-link';

export interface AudioDockOptions {
  defaultUrl?: string;
  onStateChange: () => void;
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
      playPauseBtn.textContent = active ? 'Pause' : 'Play';
    }
    if (synthBtn) {
      synthBtn.classList.toggle('is-active', mode === 'synth' && active);
    }
    if (bpmBadge) {
      bpmBadge.textContent = `${sound.getBpm()} BPM`;
    }
    opts.onStateChange();
  };

  const loadLink = async (raw: string, persist = true) => {
    const parsed = parseMusicLink(raw);
    if (!parsed) {
      showToast('Paste a Spotify, YouTube, SoundCloud, or direct .mp3/.wav URL');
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
            : `Playing (${parsed.label}) · Rhythm Pulse (host blocked CORS FFT)`
        );
        showToast(res.fft ? `Beat-reactive audio active: ${parsed.label}` : `Playing ${parsed.label}`);
      } catch {
        setStatus('Could not stream that URL. Try a direct .mp3 or drop a local audio file.');
        showToast('Could not play that direct URL');
      }
      syncButtons();
      return;
    }

    // Spotify / YouTube / SoundCloud embed player
    if (parsed.embedUrl && embedSlot) {
      const height = parsed.kind === 'spotify' ? '152' : parsed.kind === 'youtube' ? '180' : '120';
      embedSlot.innerHTML = `<iframe
        src="${parsed.embedUrl}"
        width="100%"
        height="${height}"
        frameborder="0"
        allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
        loading="lazy"
        style="border-radius: 10px; display: block;"
        title="${parsed.label} player"
      ></iframe>`;
      embedSlot.hidden = false;
      sound.activateEmbedMode(parsed.label);
      setStatus(`${parsed.label} · Rhythm Pulse (${sound.getBpm()} BPM — tap to sync beat)`);
      showToast(`${parsed.label} loaded — tap BPM to match the beat`);
      syncButtons();
    }
  };

  // Pre-fill saved link or cv.toml default link without auto-playing (respects browser autoplay policy)
  try {
    const saved = localStorage.getItem(STORAGE_KEY) || opts.defaultUrl || '';
    if (saved && urlInput) {
      urlInput.value = saved;
    }
  } catch {}

  form?.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!urlInput) return;
    void loadLink(urlInput.value, true);
  });

  // Local audio file picker (.mp3 / .wav / .m4a / .ogg) -> guaranteed real-time FFT!
  fileInput?.addEventListener('change', async () => {
    const file = fileInput.files?.[0];
    if (!file) return;
    clearEmbed();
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
        void loadLink(urlInput.value, true);
        return;
      }
      sound.startSynth();
      setStatus('Live FFT Beat Sync · Ambient Synth Groove');
    } else if (sound.isEnabled()) {
      sound.pause();
      setStatus('Audio paused');
    } else {
      sound.resume();
      setStatus(`Playing · ${sound.getLabel()}`);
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
    dock.hidden = false;
    toggleBtn?.setAttribute('aria-expanded', 'true');
  };

  const close = () => {
    if (!dock) return;
    dock.hidden = true;
    toggleBtn?.setAttribute('aria-expanded', 'false');
  };

  const toggleOpen = () => {
    if (!dock) return;
    if (dock.hidden) open();
    else close();
  };

  toggleBtn?.addEventListener('click', toggleOpen);
  closeBtn?.addEventListener('click', close);

  // Close dock when clicking outside (except on toggle button)
  document.addEventListener('click', (e) => {
    if (!dock || dock.hidden) return;
    const t = e.target as Node;
    if (!dock.contains(t) && !toggleBtn?.contains(t)) {
      close();
    }
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && dock && !dock.hidden) close();
  });

  // Render live 16-bar spectrum inside dock whenever open
  const drawSpectrum = (bars: number[]) => {
    if (!spectrumCanvas || !spectrumCtx || !dock || dock.hidden) return;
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
    isOpen: () => Boolean(dock && !dock.hidden),
  };
}
