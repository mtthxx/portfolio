import './styles/tokens.css';
import './styles/layout.css';
import './styles/print.css';

import { CV_DATA } from './generated/cv-data';
import {
  renderContactAndFooter,
  renderEducationAndAwards,
  renderExperience,
  renderFeeds,
  renderHero,
  renderManifesto,
  renderProjects,
  renderSkills,
} from './components/sections';
import {
  copyText,
  createProjectDrawer,
  setupCommandPalette,
  showToast,
} from './components/overlays';
import { setupAskCvTerminal } from './components/terminal';
import { setupAudioDock } from './components/audio-dock';
import { refreshLiveFeeds } from './feeds-client';
import { LatentEngineBridge } from './wasm-bridge';
import { Soundscape } from './sound';
import { setupAwwwardsInteractions } from './interactions';
import { runBootSequence } from './boot';
import { ScrollChoreographer } from './scroll-engine';

const SCENE_META = [
  { id: 'hero', code: '00', label: 'LIQUID CORE' },
  { id: 'experience', code: '01', label: 'TWISTED HELIX' },
  { id: 'projects', code: '02', label: 'CRYSTAL PRISM' },
  { id: 'skills', code: '03', label: 'GYROID LATTICE' },
  { id: 'education', code: '04', label: 'ASTROLABE RINGS' },
  { id: 'feeds', code: '05', label: 'SIGNAL STREAMS' },
  { id: 'contact', code: '06', label: 'FOCAL HORIZON' },
];

function injectPersonJsonLd(): void {
  const ld = {
    '@context': 'https://schema.org',
    '@type': 'Person',
    name: CV_DATA.profile.name,
    jobTitle: CV_DATA.profile.role,
    url: CV_DATA.profile.website,
    email: `mailto:${CV_DATA.profile.email}`,
    sameAs: [
      CV_DATA.profile.github_url,
      CV_DATA.profile.linkedin_url,
      CV_DATA.profile.x_url,
    ].filter(Boolean),
  };
  const script = document.createElement('script');
  script.type = 'application/ld+json';
  script.textContent = JSON.stringify(ld);
  document.head.appendChild(script);
}

function setupPointerSpotlights(): void {
  document.addEventListener(
    'pointermove',
    (e) => {
      const target = (e.target as HTMLElement | null)?.closest<HTMLElement>('.glass-card');
      if (!target) return;
      const rect = target.getBoundingClientRect();
      target.style.setProperty('--mx', `${e.clientX - rect.left}px`);
      target.style.setProperty('--my', `${e.clientY - rect.top}px`);
    },
    { passive: true }
  );
}

function setupRevealObserver(): void {
  const els = document.querySelectorAll<HTMLElement>('[data-reveal]');
  if (!('IntersectionObserver' in window)) {
    els.forEach((el) => el.classList.add('is-visible'));
    return;
  }

  const obs = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          obs.unobserve(entry.target);
        }
      }
    },
    { threshold: 0.08, rootMargin: '0px 0px -36px 0px' }
  );

  els.forEach((el) => obs.observe(el));
}

function bootstrap(): void {
  // 1. Metadata & JSON-LD
  document.title = `${CV_DATA.profile.name} — ${CV_DATA.profile.role}`;
  const brandMonogram = document.getElementById('brand-monogram');
  const brandName = document.getElementById('brand-name');
  const headerPdf = document.getElementById('header-pdf-btn') as HTMLAnchorElement | null;
  if (brandMonogram) brandMonogram.textContent = CV_DATA.profile.monogram;
  if (brandName) brandName.textContent = CV_DATA.profile.name;
  if (headerPdf) {
    headerPdf.download = `${CV_DATA.profile.name.replace(/\s+/g, '-')}-CV.pdf`;
  }
  injectPersonJsonLd();

  // 2. Audio & Beat-Reactive Music Dock
  const sound = new Soundscape();
  const soundBtn = document.getElementById('sound-toggle');
  const soundLabel = document.getElementById('sound-label');

  const syncAudioHud = () => {
    const active = sound.isEnabled();
    soundBtn?.classList.toggle('is-active', active);
    if (soundLabel) {
      soundLabel.textContent = active ? 'Live' : 'Music';
    }
  };

  const audioDock = setupAudioDock(sound, {
    defaultUrl: CV_DATA.audio?.default_url,
    onStateChange: syncAudioHud,
  });

  const toggleSound = (): boolean => {
    const on = sound.toggle();
    syncAudioHud();
    showToast(on ? `Beat-reactive audio: ${sound.getLabel()}` : 'Audio paused');
    return on;
  };

  // 3. Render semantic CV sections immediately (instant FCP)
  const drawer = createProjectDrawer();
  let engineBridge: LatentEngineBridge | null = null;
  let scrollChoreo: ScrollChoreographer | null = null;

  const heroEl = document.getElementById('hero')!;
  const manifestoEl = document.getElementById('manifesto')!;
  const expEl = document.getElementById('experience')!;
  const projEl = document.getElementById('projects')!;
  const skillsEl = document.getElementById('skills')!;
  const eduEl = document.getElementById('education')!;
  const feedsEl = document.getElementById('feeds')!;
  const contactEl = document.getElementById('contact')!;
  const footerEl = document.getElementById('site-footer')!;

  renderHero(heroEl, CV_DATA);
  renderManifesto(manifestoEl);
  renderExperience(expEl, CV_DATA);
  renderProjects(
    projEl,
    CV_DATA,
    (proj) => {
      sound.playChord();
      drawer.open(proj);
    },
    (clusterIdx, hovering) => {
      scrollChoreo?.setUserHoveringProject(hovering);
      engineBridge?.setClusterFocus(clusterIdx);
    }
  );
  renderSkills(skillsEl, CV_DATA);
  renderEducationAndAwards(eduEl, CV_DATA);

  const syncFeeds = async (announce = false) => {
    const statusEl = document.getElementById('feed-status-text');
    if (statusEl) statusEl.textContent = 'Syncing live GitHub repositories…';
    const result = await refreshLiveFeeds(CV_DATA);
    const statusNote = result.liveGithub
      ? 'GitHub: live · Releases: cv.toml snapshot'
      : 'Curated cv.toml snapshot · click Sync for live GitHub';
    renderFeeds(
      feedsEl,
      CV_DATA,
      result.githubRepos,
      result.releases,
      statusNote,
      () => void syncFeeds(true)
    );
    feedsEl.querySelectorAll('[data-reveal]').forEach((el) => el.classList.add('is-visible'));
    if (announce) {
      showToast(
        result.liveGithub ? 'Live GitHub repositories synced' : 'Showing verified cv.toml snapshot'
      );
    }
  };

  renderFeeds(
    feedsEl,
    CV_DATA,
    CV_DATA.feeds.github_repos,
    CV_DATA.feeds.releases,
    'Curated cv.toml snapshot · click Sync for live GitHub',
    () => void syncFeeds(true)
  );

  renderContactAndFooter(contactEl, footerEl, CV_DATA);

  // Build right-edge scene rail
  const railList = document.getElementById('scene-rail-list');
  if (railList) {
    railList.innerHTML = SCENE_META.map(
      (s, i) => `
      <li>
        <button type="button" class="scene-rail-btn ${i === 0 ? 'is-active' : ''}" data-rail-idx="${i}" title="${s.label}" data-cursor="JUMP">
          <span class="scene-rail-dot"></span>
          <span>${s.code}</span>
        </button>
      </li>
    `
    ).join('');

    railList.querySelectorAll<HTMLButtonElement>('.scene-rail-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.railIdx ?? '0');
        const target = document.getElementById(SCENE_META[idx].id);
        scrollChoreo?.scrollToElement(target);
      });
    });
  }

  // 4. Dual-Theme Radial Clip-Path Wipe + Shader Sync
  const getCurrentTheme = (): 'dark' | 'light' =>
    document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';

  const applyTheme = (next: 'dark' | 'light', originEvent?: MouseEvent) => {
    const commit = () => {
      document.documentElement.setAttribute('data-theme', next);
      try {
        localStorage.setItem('latent-cv-theme', next);
      } catch {}
      const meta = document.querySelector('meta[name="theme-color"]');
      if (meta) meta.setAttribute('content', next === 'light' ? '#F5F3EE' : '#050807');
      engineBridge?.setTheme(next === 'light' ? 1.0 : 0.0);
    };

    sound.playChord();
    const docAny = document as Document & {
      startViewTransition?: (cb: () => void) => { ready: Promise<void> };
    };
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!docAny.startViewTransition || reducedMotion) {
      commit();
      return;
    }

    const x = originEvent?.clientX ?? window.innerWidth - 76;
    const y = originEvent?.clientY ?? 36;
    const maxR = Math.hypot(
      Math.max(x, window.innerWidth - x),
      Math.max(y, window.innerHeight - y)
    );

    const transition = docAny.startViewTransition(commit);
    transition.ready
      .then(() => {
        document.documentElement.animate(
          {
            clipPath: [
              `circle(0px at ${x}px ${y}px)`,
              `circle(${maxR}px at ${x}px ${y}px)`,
            ],
          },
          {
            duration: 580,
            easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
            pseudoElement: '::view-transition-new(root)',
          }
        );
      })
      .catch(() => {});
  };

  const toggleTheme = (ev?: MouseEvent) => {
    const next = getCurrentTheme() === 'dark' ? 'light' : 'dark';
    applyTheme(next, ev);
    showToast(next === 'light' ? 'Archival Paper theme active' : 'Obsidian Lab theme active');
  };

  document.getElementById('theme-toggle')?.addEventListener('click', (e) => toggleTheme(e));

  // 5. Quick-Scan Mode
  const quickScanBtn = document.getElementById('quickscan-toggle');
  const toggleQuickScan = () => {
    const active = document.body.classList.toggle('quick-scan');
    quickScanBtn?.setAttribute('aria-pressed', String(active));
    document.querySelectorAll('[data-reveal]').forEach((el) => el.classList.add('is-visible'));
    scrollChoreo?.refreshLayout();
    showToast(active ? 'Quick-Scan executive view enabled' : 'Cinematic spatial view restored');
  };
  quickScanBtn?.addEventListener('click', toggleQuickScan);

  // 6. Ask My CV Interactive Terminal
  const downloadPdf = () => {
    const a = document.getElementById('header-pdf-btn') as HTMLAnchorElement | null;
    a?.click();
    showToast('Downloading 1-page Typst PDF Resume');
  };

  const copyPrimaryContact = () => {
    if (CV_DATA.profile.email) {
      void copyText(CV_DATA.profile.email, 'Email address');
    } else if (CV_DATA.profile.phone) {
      void copyText(CV_DATA.profile.phone, 'Phone number');
    } else {
      void copyText(CV_DATA.profile.linkedin_url, 'LinkedIn URL');
    }
  };

  const terminal = setupAskCvTerminal(CV_DATA, {
    openProject: (p) => drawer.open(p),
    setTheme: (mode) => applyTheme(mode),
    toggleSound,
    downloadPdf,
    copyEmail: copyPrimaryContact,
  });

  // Delegated section actions
  document.addEventListener('click', (e) => {
    const actionBtn = (e.target as HTMLElement | null)?.closest<HTMLElement>('[data-action]');
    if (!actionBtn) return;
    const action = actionBtn.dataset.action;
    if (action === 'copy-email' || action === 'copy-phone') {
      sound.playHover();
      copyPrimaryContact();
    } else if (action === 'toggle-quickscan') {
      toggleQuickScan();
    } else if (action === 'open-terminal') {
      sound.playChord();
      terminal.open();
    }
  });

  // 7. Command Palette (⌘K)
  const palette = setupCommandPalette(CV_DATA, {
    toggleTheme: () => toggleTheme(),
    toggleQuickScan,
    copyEmail: copyPrimaryContact,
    downloadPdf,
    openProject: (p) => drawer.open(p),
  });

  const isAnyModalOpen = () => {
    const drawerBack = document.getElementById('project-drawer-backdrop');
    return (
      palette.isOpen() ||
      terminal.isOpen() ||
      Boolean(drawerBack && !drawerBack.hidden)
    );
  };

  // Global keyboard shortcuts
  window.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if (palette.isOpen()) palette.close();
      else palette.open();
      return;
    }

    const activeTag = (document.activeElement?.tagName ?? '').toLowerCase();
    if (activeTag === 'input' || activeTag === 'textarea' || isAnyModalOpen()) return;

    const k = e.key.toLowerCase();
    if (k === '/') {
      e.preventDefault();
      terminal.open();
    } else if (k === 't') {
      toggleTheme();
    } else if (k === 'q') {
      toggleQuickScan();
    } else if (k === 'm') {
      toggleSound();
    } else if (k === 'd') {
      downloadPdf();
    } else if (/^[1-6]$/.test(k)) {
      const target = SCENE_META[Number(k)];
      if (target) {
        scrollChoreo?.scrollToElement(document.getElementById(target.id));
      }
    }
  });

  // 8. Start Spring-Inertia Scroll Choreographer
  const navLinks = Array.from(document.querySelectorAll<HTMLElement>('[data-scene-link]'));
  const railBtns = Array.from(document.querySelectorAll<HTMLElement>('[data-rail-idx]'));
  const railProgress = document.getElementById('scene-rail-progress');
  const hudSceneEl = document.getElementById('engine-scene');
  let lastNotifiedScene = 0;

  scrollChoreo = new ScrollChoreographer({
    scenes: SCENE_META,
    isModalOpen: isAnyModalOpen,
    onVelocity: (v) => engineBridge?.setScrollVelocity(v),
    onActiveProjectCluster: (clusterIdx) => engineBridge?.setClusterFocus(clusterIdx),
    onSceneProgress: (sceneFloat, activeIdx) => {
      engineBridge?.setScroll(sceneFloat);
      const meta = SCENE_META[activeIdx] ?? SCENE_META[0];
      if (hudSceneEl) hudSceneEl.textContent = `${meta.code} // ${meta.label}`;
      if (railProgress) {
        const pct = Math.max(8, (sceneFloat / (SCENE_META.length - 1)) * 100);
        railProgress.style.height = `${pct}%`;
      }
      if (activeIdx !== lastNotifiedScene) {
        lastNotifiedScene = activeIdx;
        sound.playSceneTick();
      }
      navLinks.forEach((link) => {
        link.classList.toggle('is-active', Number(link.dataset.sceneLink) === activeIdx);
      });
      railBtns.forEach((btn) => {
        btn.classList.toggle('is-active', Number(btn.dataset.railIdx) === activeIdx);
      });
    },
  });
  scrollChoreo.start();

  // 9. Micro-Interactions, Reveal Observer & Card Spotlights
  setupRevealObserver();
  setupPointerSpotlights();
  setupAwwwardsInteractions(sound);

  // 10. Boot Rust/WASM Raymarched Engine + Cinematic Calibration Curtain
  const canvas = document.getElementById('latent-canvas') as HTMLCanvasElement | null;
  const hudBackend = document.getElementById('engine-backend');
  const hudFps = document.getElementById('engine-fps');
  const hudDot = document.getElementById('engine-dot');

  let wasmBootPromise = Promise.resolve();
  if (canvas) {
    const initialThemeMix = getCurrentTheme() === 'light' ? 1.0 : 0.0;
    engineBridge = new LatentEngineBridge(
      canvas,
      initialThemeMix,
      (tel) => {
        if (hudBackend) hudBackend.textContent = tel.backend;
        if (hudFps) {
          hudFps.textContent = `${tel.fps} FPS · ${(tel.particles / 1000).toFixed(1)}k`;
        }
        if (hudDot) hudDot.classList.toggle('is-fallback', tel.isFallback);
      },
      () => {
        const frame = sound.sample();
        engineBridge?.setAudioLevels(
          frame.bass,
          frame.energy,
          frame.beat,
          sound.getReactivity()
        );
        audioDock.drawSpectrum(frame.bars);
      }
    );

    wasmBootPromise = new Promise<void>((resolve) => {
      requestAnimationFrame(() => {
        void engineBridge?.boot().finally(resolve);
      });
    });
  }

  runBootSequence(wasmBootPromise);
}

bootstrap();
