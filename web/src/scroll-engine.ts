/**
 * Ultra-Smooth Native Scroll Choreographer:
 * - Zero wheel hijacking (native 120Hz OS/trackpad inertia preserved)
 * - Zero per-frame DOM layout reads (all geometry cached on resize)
 * - Dirty-checked DOM writes (skips mutations when values haven't changed)
 * - Pure translate3d on the horizontal project track (no skewX blur re-rasterization!)
 */

export interface ScrollSceneMeta {
  id: string;
  code: string;
  label: string;
}

export interface ScrollChoreographerHooks {
  scenes: ScrollSceneMeta[];
  onSceneProgress: (sceneFloat: number, activeIdx: number) => void;
  onVelocity: (normVel: number) => void;
  onActiveProjectCluster: (clusterIdx: number) => void;
  isModalOpen: () => boolean;
}

interface CachedLayout {
  vh: number;
  vw: number;
  manifestoTop: number;
  manifestoSpan: number;
  projectsTop: number;
  projectsSpan: number;
  projectsMaxShift: number;
  expTops: number[];
  expHeights: number[];
  sceneAnchors: number[];
}

export class ScrollChoreographer {
  private hooks: ScrollChoreographerHooks;
  private rafId = 0;
  private lastY = -1;
  private smoothVel = 0;
  private lastActiveCluster = -1;
  private userHoveringProject = false;
  private dirty = true;

  // Dirty-check caches to eliminate redundant style/class writes
  private lastHeroP = -1;
  private lastLitCount = -1;
  private lastManifestoPct = -1;
  private lastActiveProjIdx = -1;
  private lastProjTx = -99999;
  private lastProjProg = -1;
  private lastActiveExpIdx = -1;
  private lastStackScales: number[] = [];
  private lastStackDims: number[] = [];

  private cache: CachedLayout = {
    vh: 900,
    vw: 1440,
    manifestoTop: 0,
    manifestoSpan: 1,
    projectsTop: 0,
    projectsSpan: 1,
    projectsMaxShift: 0,
    expTops: [],
    expHeights: [],
    sceneAnchors: [],
  };

  private heroEl: HTMLElement | null = null;
  private manifestoWords: HTMLElement[] = [];
  private manifestoPctEl: HTMLElement | null = null;
  private expCards: HTMLElement[] = [];
  private projectsTrack: HTMLElement | null = null;
  private projectsCounter: HTMLElement | null = null;
  private projectsBarFill: HTMLElement | null = null;
  private projectCards: HTMLElement[] = [];

  constructor(hooks: ScrollChoreographerHooks) {
    this.hooks = hooks;
  }

  setUserHoveringProject(hovering: boolean): void {
    this.userHoveringProject = hovering;
  }

  scrollToElement(el: HTMLElement | null): void {
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth' });
  }

  refreshLayout = (): void => {
    const vh = Math.max(window.innerHeight, 1);
    const vw = Math.max(window.innerWidth, 1);

    this.heroEl = document.getElementById('hero');
    const manifesto = document.getElementById('manifesto');
    this.manifestoWords = manifesto
      ? Array.from(manifesto.querySelectorAll<HTMLElement>('.manifesto-word'))
      : [];
    this.manifestoPctEl = document.getElementById('manifesto-pct');

    this.expCards = Array.from(document.querySelectorAll<HTMLElement>('.stack-card'));
    const expHeights = this.expCards.map((c) => Math.max(c.offsetHeight, 1));
    // Measure natural document top of each card using the wrap container (immune to sticky offset drift)
    const expWrap = document.querySelector<HTMLElement>('.stack-cards-wrap');
    const wrapDocTop = expWrap ? expWrap.getBoundingClientRect().top + window.scrollY : 0;
    const expGap = 32;
    const expTops: number[] = [];
    let cursorTop = wrapDocTop;
    for (let i = 0; i < this.expCards.length; i++) {
      expTops.push(cursorTop);
      cursorTop += expHeights[i] + expGap;
    }
    this.lastStackScales = this.expCards.map(() => -1);
    this.lastStackDims = this.expCards.map(() => -1);
    this.lastActiveExpIdx = -1;

    const projects = document.getElementById('projects');
    this.projectsTrack = document.getElementById('projects-h-track');
    this.projectsCounter = document.getElementById('projects-counter');
    this.projectsBarFill = document.getElementById('projects-progress-fill');
    this.projectCards = this.projectsTrack
      ? Array.from(this.projectsTrack.querySelectorAll<HTMLElement>('.h-project-card'))
      : [];

    const trackViewportW = this.projectsTrack?.parentElement?.clientWidth ?? vw;
    const projectsMaxShift = this.projectsTrack
      ? Math.max(0, this.projectsTrack.scrollWidth - trackViewportW + 48)
      : 0;

    const sceneAnchors = this.hooks.scenes.map((m) => {
      const sec = document.getElementById(m.id);
      if (!sec) return 0;
      return sec.offsetTop + Math.min(sec.offsetHeight * 0.25, 220);
    });

    this.cache = {
      vh,
      vw,
      manifestoTop: manifesto?.offsetTop ?? 0,
      manifestoSpan: Math.max(1, (manifesto?.offsetHeight ?? vh) - vh),
      projectsTop: projects?.offsetTop ?? 0,
      projectsSpan: Math.max(1, (projects?.offsetHeight ?? vh) - vh),
      projectsMaxShift,
      expTops,
      expHeights,
      sceneAnchors,
    };

    // Reset dirty caches so the next tick paints fresh values
    this.lastHeroP = -1;
    this.lastLitCount = -1;
    this.lastManifestoPct = -1;
    this.lastActiveProjIdx = -1;
    this.lastProjTx = -99999;
    this.lastProjProg = -1;
    this.dirty = true;
  };

  start(): void {
    this.refreshLayout();

    window.addEventListener(
      'scroll',
      () => {
        this.dirty = true;
      },
      { passive: true }
    );

    window.addEventListener('resize', this.refreshLayout, { passive: true });
    if ('ResizeObserver' in window) {
      const ro = new ResizeObserver(() => this.refreshLayout());
      ro.observe(document.body);
    }

    document.fonts?.ready.then(() => this.refreshLayout());

    this.rafId = requestAnimationFrame(this.tick);
  }

  stop(): void {
    cancelAnimationFrame(this.rafId);
  }

  private tick = (): void => {
    const y = window.scrollY;
    const rawVel = this.lastY < 0 ? 0 : y - this.lastY;
    this.lastY = y;

    const normVel = Math.max(-1, Math.min(1, rawVel / 48));
    this.smoothVel += (normVel - this.smoothVel) * 0.22;
    if (Math.abs(this.smoothVel) < 0.005 && rawVel === 0) {
      this.smoothVel = 0;
    }

    if (this.dirty || this.smoothVel !== 0) {
      this.dirty = false;
      const quickScan = document.body.classList.contains('quick-scan');

      this.hooks.onVelocity(this.smoothVel);
      this.updateHeroScrub(y, quickScan);
      this.updateManifestoScrub(y, quickScan);
      this.updateExperienceStack(y, quickScan);
      this.updateHorizontalProjects(y, quickScan);
      this.updateSceneCoordinate(y);
    }

    this.rafId = requestAnimationFrame(this.tick);
  };

  private updateHeroScrub(y: number, quickScan: boolean): void {
    if (!this.heroEl) return;
    const p = quickScan ? 0 : Math.max(0, Math.min(1, y / (this.cache.vh * 0.92)));
    const rounded = Math.round(p * 500) / 500;
    if (rounded === this.lastHeroP) return;
    this.lastHeroP = rounded;
    this.heroEl.style.setProperty('--hero-scrub', rounded.toFixed(3));
  }

  private updateManifestoScrub(y: number, quickScan: boolean): void {
    const words = this.manifestoWords;
    if (words.length === 0) return;

    const progress = quickScan
      ? 1
      : Math.max(0, Math.min(1, (y - this.cache.manifestoTop) / this.cache.manifestoSpan));
    const litCount = quickScan ? words.length : Math.floor(progress * (words.length + 1));

    if (litCount !== this.lastLitCount) {
      this.lastLitCount = litCount;
      for (let i = 0; i < words.length; i++) {
        words[i].classList.toggle('is-lit', i < litCount);
      }
    }

    const pct = Math.round(progress * 100);
    if (pct !== this.lastManifestoPct && this.manifestoPctEl) {
      this.lastManifestoPct = pct;
      this.manifestoPctEl.textContent = `${String(pct).padStart(2, '0')}%`;
    }
  }

  private updateExperienceStack(y: number, quickScan: boolean): void {
    const cards = this.expCards;
    if (cards.length === 0) return;

    if (quickScan || this.cache.vw <= 900) {
      for (let i = 0; i < cards.length; i++) {
        if (this.lastStackScales[i] !== 1 || this.lastStackDims[i] !== 0) {
          this.lastStackScales[i] = 1;
          this.lastStackDims[i] = 0;
          cards[i].style.setProperty('--stack-scale', '1');
          cards[i].style.setProperty('--stack-dim', '0');
          cards[i].classList.remove('is-active');
        }
      }
      this.lastActiveExpIdx = -1;
      return;
    }

    // Highlight the card whose center is closest to the viewport reading focus line (~48% down)
    const focusLine = this.cache.vh * 0.48;
    let activeIdx = 0;
    let minDist = Infinity;

    for (let i = 0; i < cards.length; i++) {
      const stickyY = 88 + i * 26;
      const visualTop = Math.max(this.cache.expTops[i] - y, stickyY);
      const visualCenter = visualTop + this.cache.expHeights[i] * 0.5;
      const dist = Math.abs(visualCenter - focusLine);
      if (dist < minDist) {
        minDist = dist;
        activeIdx = i;
      }
    }

    if (activeIdx !== this.lastActiveExpIdx) {
      this.lastActiveExpIdx = activeIdx;
      for (let i = 0; i < cards.length; i++) {
        cards[i].classList.toggle('is-active', i === activeIdx);
      }
    }

    for (let i = 0; i < cards.length; i++) {
      const isFocused = i === activeIdx;
      const scale = isFocused ? 1 : 0.985;
      const dim = isFocused ? 0 : 0.34;

      if (this.lastStackScales[i] !== scale || this.lastStackDims[i] !== dim) {
        this.lastStackScales[i] = scale;
        this.lastStackDims[i] = dim;
        cards[i].style.setProperty('--stack-scale', scale.toFixed(3));
        cards[i].style.setProperty('--stack-dim', dim.toFixed(2));
      }
    }
  }

  private updateHorizontalProjects(y: number, quickScan: boolean): void {
    if (!this.projectsTrack) return;

    const isHorizontal = !quickScan && this.cache.vw > 960;
    if (!isHorizontal) {
      if (this.lastProjTx !== 0) {
        this.lastProjTx = 0;
        this.projectsTrack.style.transform = '';
      }
      return;
    }

    const progress = Math.max(
      0,
      Math.min(1, (y - this.cache.projectsTop) / this.cache.projectsSpan)
    );
    const tx = Math.round(-progress * this.cache.projectsMaxShift * 2) / 2;

    if (tx !== this.lastProjTx) {
      this.lastProjTx = tx;
      // Pure translate3d stays 100% on the GPU compositor thread — zero blur/skew stutter!
      this.projectsTrack.style.transform = `translate3d(${tx}px, 0, 0)`;
    }

    const barScale = Math.round(Math.max(0.08, progress) * 200) / 200;
    if (barScale !== this.lastProjProg && this.projectsBarFill) {
      this.lastProjProg = barScale;
      this.projectsBarFill.style.transform = `scaleX(${barScale})`;
    }

    const cards = this.projectCards;
    const count = Math.max(1, cards.length);
    const activeIdx = Math.min(count - 1, Math.floor(progress * count));

    if (activeIdx !== this.lastActiveProjIdx) {
      this.lastActiveProjIdx = activeIdx;
      if (this.projectsCounter) {
        this.projectsCounter.textContent = `${String(activeIdx + 1).padStart(2, '0')} / ${String(count).padStart(2, '0')}`;
      }
      for (let i = 0; i < cards.length; i++) {
        cards[i].classList.toggle('is-centered', i === activeIdx);
      }
    }

    const relTop = this.cache.projectsTop - y;
    const relBot = this.cache.projectsTop + this.cache.projectsSpan + this.cache.vh - y;
    const inStage = relTop <= this.cache.vh * 0.35 && relBot >= this.cache.vh * 0.35;

    if (inStage && !this.userHoveringProject) {
      const clusterAttr = Number(cards[activeIdx]?.dataset.clusterIdx ?? '-1');
      if (clusterAttr !== this.lastActiveCluster) {
        this.lastActiveCluster = clusterAttr;
        this.hooks.onActiveProjectCluster(clusterAttr);
      }
    } else if (!inStage && !this.userHoveringProject && this.lastActiveCluster !== -1) {
      this.lastActiveCluster = -1;
      this.hooks.onActiveProjectCluster(-1);
    }
  }

  private updateSceneCoordinate(y: number): void {
    const anchors = this.cache.sceneAnchors;
    if (anchors.length === 0) return;
    const viewportMid = y + this.cache.vh * 0.42;

    let continuousScene = 0;
    if (viewportMid <= anchors[0]) {
      continuousScene = 0;
    } else if (viewportMid >= anchors[anchors.length - 1]) {
      continuousScene = anchors.length - 1;
    } else {
      for (let i = 0; i < anchors.length - 1; i++) {
        if (viewportMid >= anchors[i] && viewportMid <= anchors[i + 1]) {
          const span = Math.max(1, anchors[i + 1] - anchors[i]);
          continuousScene = i + (viewportMid - anchors[i]) / span;
          break;
        }
      }
    }

    const activeIdx = Math.round(continuousScene);
    this.hooks.onSceneProgress(continuousScene, activeIdx);
  }
}
