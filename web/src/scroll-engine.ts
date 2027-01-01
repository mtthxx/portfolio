/**
 * Zero-Lag Native Scroll Choreographer:
 * - Preserves 100% native OS/trackpad 120Hz momentum scrolling (zero wheel hijacking!)
 * - Caches all section geometry on resize -> ZERO per-frame DOM layout thrashing!
 * - Drives all 4 scroll setpieces cleanly using GPU-composited transforms only:
 *   1. Hero kinetic split typography scrub
 *   2. Word-by-word scrubbed manifesto lighting
 *   3. Sticky stacking 3D depth experience cards
 *   4. Pinned horizontal project showcase filmstrip + live 3D cluster focus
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
    const expTops = this.expCards.map((c) => c.offsetTop);
    const expHeights = this.expCards.map((c) => Math.max(c.offsetHeight, 1));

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

    // Re-measure after fonts settle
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
    if (Math.abs(this.smoothVel) < 0.002 && rawVel === 0) {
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
    if (quickScan) {
      this.heroEl.style.setProperty('--hero-scrub', '0');
      return;
    }
    const p = Math.max(0, Math.min(1, y / (this.cache.vh * 0.92)));
    this.heroEl.style.setProperty('--hero-scrub', p.toFixed(4));
  }

  private updateManifestoScrub(y: number, quickScan: boolean): void {
    const words = this.manifestoWords;
    if (words.length === 0) return;

    if (quickScan) {
      for (let i = 0; i < words.length; i++) words[i].classList.add('is-lit');
      if (this.manifestoPctEl) this.manifestoPctEl.textContent = '100%';
      return;
    }

    const progress = Math.max(
      0,
      Math.min(1, (y - this.cache.manifestoTop) / this.cache.manifestoSpan)
    );
    const litCount = Math.floor(progress * (words.length + 1));
    for (let i = 0; i < words.length; i++) {
      words[i].classList.toggle('is-lit', i < litCount);
    }
    if (this.manifestoPctEl) {
      this.manifestoPctEl.textContent = `${String(Math.round(progress * 100)).padStart(2, '0')}%`;
    }
  }

  private updateExperienceStack(y: number, quickScan: boolean): void {
    const cards = this.expCards;
    if (cards.length === 0) return;
    if (quickScan || this.cache.vw <= 900) {
      for (let i = 0; i < cards.length; i++) {
        cards[i].style.setProperty('--stack-scale', '1');
        cards[i].style.setProperty('--stack-dim', '0');
      }
      return;
    }

    for (let i = 0; i < cards.length; i++) {
      if (i === cards.length - 1) {
        cards[i].style.setProperty('--stack-scale', '1');
        cards[i].style.setProperty('--stack-dim', '0');
        continue;
      }
      const stickyY = 88 + i * 26;
      const nextStickyY = 88 + (i + 1) * 26;
      const cardBottom = Math.max(this.cache.expTops[i] - y, stickyY) + this.cache.expHeights[i];
      const nextTop = Math.max(this.cache.expTops[i + 1] - y, nextStickyY);
      const overlap = Math.max(
        0,
        Math.min(1, (cardBottom - nextTop) / Math.max(this.cache.expHeights[i] * 0.72, 1))
      );
      cards[i].style.setProperty('--stack-scale', (1 - overlap * 0.055).toFixed(4));
      cards[i].style.setProperty('--stack-dim', (overlap * 0.34).toFixed(4));
    }
  }

  private updateHorizontalProjects(y: number, quickScan: boolean): void {
    if (!this.projectsTrack) return;

    const isHorizontal = !quickScan && this.cache.vw > 960;
    if (!isHorizontal) {
      this.projectsTrack.style.transform = '';
      return;
    }

    const progress = Math.max(
      0,
      Math.min(1, (y - this.cache.projectsTop) / this.cache.projectsSpan)
    );
    const tx = -progress * this.cache.projectsMaxShift;
    const skew = Math.max(-3.6, Math.min(3.6, -this.smoothVel * 3.4));
    this.projectsTrack.style.transform = `translate3d(${tx.toFixed(1)}px, 0, 0) skewX(${skew.toFixed(2)}deg)`;

    if (this.projectsBarFill) {
      this.projectsBarFill.style.transform = `scaleX(${Math.max(0.08, progress).toFixed(4)})`;
    }

    const cards = this.projectCards;
    const count = Math.max(1, cards.length);
    const activeIdx = Math.min(count - 1, Math.floor(progress * count));

    if (this.projectsCounter) {
      this.projectsCounter.textContent = `${String(activeIdx + 1).padStart(2, '0')} / ${String(count).padStart(2, '0')}`;
    }

    for (let i = 0; i < cards.length; i++) {
      cards[i].classList.toggle('is-centered', i === activeIdx);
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
