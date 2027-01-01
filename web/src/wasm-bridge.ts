/**
 * Bridge between the razor-thin web shell and the compiled Rust/WASM wgpu engine.
 * - Lazy-loads the WASM bundle AFTER first paint for sub-second FCP.
 * - Automatically uses WebGPU -> WebGL2 (inside Rust wgpu) -> Canvas 2D graceful fallback.
 * - Pauses automatically when the tab is hidden to save battery.
 */

export interface EngineTelemetry {
  backend: string;
  fps: number;
  particles: number;
  isFallback: boolean;
}

interface WasmLatentEngine {
  backend_name(): string;
  particle_count(): number;
  edge_count(): number;
  resize(width: number, height: number): void;
  set_scroll(scene_progress: number): void;
  set_scroll_velocity(velocity: number): void;
  set_theme(theme_mix: number): void;
  set_pointer(ndc_x: number, ndc_y: number, active: boolean): void;
  set_cluster_focus(cluster_idx: number): void;
  set_reduced_motion(reduced: boolean): void;
  set_audio_levels(bass: number, energy: number, beat: number, reactivity: number): void;
  render_frame(dt_seconds: number): void;
}

/**
 * Ultra-lightweight Canvas 2D fallback used ONLY if both WebGPU and WebGL2
 * are unavailable (e.g., GPU disabled or legacy environment).
 */
class Canvas2DFallback {
  private ctx: CanvasRenderingContext2D | null;
  private width = 1;
  private height = 1;
  private t = 0;
  private theme = 0;
  private scroll = 0;
  private nodes: Array<{ a: number; r: number; s: number; z: number }>;

  constructor(canvas: HTMLCanvasElement, initialTheme: number) {
    this.ctx = canvas.getContext('2d');
    this.theme = initialTheme;
    this.nodes = Array.from({ length: 140 }, (_, i) => ({
      a: i * 2.39996,
      r: 0.14 + Math.sqrt(i / 140) * 0.38,
      s: 1.4 + (i % 5) * 0.55,
      z: (i % 13) / 13,
    }));
    this.resize(canvas.width || window.innerWidth, canvas.height || window.innerHeight);
  }

  resize(w: number, h: number) {
    this.width = Math.max(1, w);
    this.height = Math.max(1, h);
  }

  setScroll(s: number) {
    this.scroll = s;
  }

  setTheme(v: number) {
    this.theme = v;
  }

  render(dt: number) {
    const ctx = this.ctx;
    if (!ctx) return;
    this.t += dt * 0.45;
    const isLight = this.theme > 0.5;
    ctx.fillStyle = isLight ? '#F5F3EE' : '#05060A';
    ctx.fillRect(0, 0, this.width, this.height);

    const cx = this.width * (0.64 - Math.min(this.scroll, 6) * 0.025);
    const cy = this.height * 0.5;
    const scale = Math.min(this.width, this.height) * 0.85;

    ctx.fillStyle = isLight ? 'rgba(29, 78, 216, 0.38)' : 'rgba(103, 232, 249, 0.55)';
    for (const n of this.nodes) {
      const ang = n.a + this.t * (0.35 + n.z * 0.4) + this.scroll * 0.45;
      const x = cx + Math.cos(ang) * n.r * scale;
      const y = cy + Math.sin(ang * 1.1) * n.r * scale * 0.72;
      ctx.beginPath();
      ctx.arc(x, y, n.s, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

export class LatentEngineBridge {
  private canvas: HTMLCanvasElement;
  private wasmEngine: WasmLatentEngine | null = null;
  private fallback2d: Canvas2DFallback | null = null;
  private rafId = 0;
  private lastTime = 0;
  private frameCounter = 0;
  private fpsAccum = 0;
  private currentFps = 60;
  private scrollProgress = 0;
  private themeMix = 0;
  private clusterFocus = -1;
  private reducedMotion = false;
  private onTelemetry: (t: EngineTelemetry) => void;
  private onBeforeRender?: () => void;

  constructor(
    canvas: HTMLCanvasElement,
    initialThemeMix: number,
    onTelemetry: (t: EngineTelemetry) => void,
    onBeforeRender?: () => void
  ) {
    this.canvas = canvas;
    this.themeMix = initialThemeMix;
    this.onTelemetry = onTelemetry;
    this.onBeforeRender = onBeforeRender;
    this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  private computeParticleCount(): number {
    if (this.reducedMotion) return 900;
    const w = window.innerWidth;
    const cores = navigator.hardwareConcurrency || 4;
    if (w < 640 || cores <= 2) return 1200;
    if (w < 1100 || cores <= 4) return 1900;
    return 2800;
  }

  private syncCanvasSize(): { width: number; height: number } {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.25);
    const width = Math.max(1, Math.floor(window.innerWidth * dpr));
    const height = Math.max(1, Math.floor(window.innerHeight * dpr));
    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width;
      this.canvas.height = height;
    }
    return { width, height };
  }

  async boot(): Promise<void> {
    const { width, height } = this.syncCanvasSize();
    const targetParticles = this.computeParticleCount();

    try {
      const wasmMod = await import('./wasm-pkg/latent_engine.js');
      await wasmMod.default();
      const engine = (await wasmMod.LatentEngine.create(
        this.canvas,
        targetParticles,
        this.themeMix
      )) as WasmLatentEngine;

      engine.set_reduced_motion(this.reducedMotion);
      engine.set_scroll(this.scrollProgress);
      engine.set_theme(this.themeMix);
      engine.set_cluster_focus(this.clusterFocus);

      this.wasmEngine = engine;
      document.body.classList.add('engine-ready');

      const backend = engine.backend_name().toUpperCase();
      this.onTelemetry({
        backend: `RUST/WASM · ${backend}`,
        fps: 60,
        particles: engine.particle_count(),
        isFallback: false,
      });
    } catch (err) {
      console.warn('[latent-engine] Falling back to lightweight Canvas 2D:', err);
      this.fallback2d = new Canvas2DFallback(this.canvas, this.themeMix);
      this.fallback2d.resize(width, height);
      document.body.classList.add('engine-ready');
      this.onTelemetry({
        backend: this.reducedMotion ? 'REDUCED MOTION · 2D' : 'CANVAS 2D FALLBACK',
        fps: 60,
        particles: 140,
        isFallback: true,
      });
    }

    window.addEventListener('resize', () => {
      const sz = this.syncCanvasSize();
      this.wasmEngine?.resize(sz.width, sz.height);
      this.fallback2d?.resize(sz.width, sz.height);
    });

    window.addEventListener(
      'pointermove',
      (e) => {
        if (!this.wasmEngine) return;
        const ndcX = (e.clientX / Math.max(window.innerWidth, 1)) * 2 - 1;
        const ndcY = -((e.clientY / Math.max(window.innerHeight, 1)) * 2 - 1);
        this.wasmEngine.set_pointer(ndcX, ndcY, true);
      },
      { passive: true }
    );

    window.addEventListener('pointerleave', () => {
      this.wasmEngine?.set_pointer(0, 0, false);
    });

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        cancelAnimationFrame(this.rafId);
      } else {
        this.lastTime = performance.now();
        this.rafId = requestAnimationFrame(this.loop);
      }
    });

    this.lastTime = performance.now();
    this.rafId = requestAnimationFrame(this.loop);
  }

  setScroll(sceneProgress: number): void {
    this.scrollProgress = sceneProgress;
    this.wasmEngine?.set_scroll(sceneProgress);
    this.fallback2d?.setScroll(sceneProgress);
  }

  setScrollVelocity(velocity: number): void {
    this.wasmEngine?.set_scroll_velocity(velocity);
  }

  setTheme(themeMix: number): void {
    this.themeMix = themeMix;
    this.wasmEngine?.set_theme(themeMix);
    this.fallback2d?.setTheme(themeMix);
  }

  setClusterFocus(clusterIdx: number): void {
    this.clusterFocus = clusterIdx;
    this.wasmEngine?.set_cluster_focus(clusterIdx);
  }

  setAudioLevels(bass: number, energy: number, beat: number, reactivity: number): void {
    this.wasmEngine?.set_audio_levels(bass, energy, beat, reactivity);
  }

  private loop = (now: number): void => {
    const dt = Math.min((now - this.lastTime) / 1000, 0.05);
    this.lastTime = now;

    this.onBeforeRender?.();

    if (this.wasmEngine) {
      this.wasmEngine.render_frame(dt);
    } else if (this.fallback2d) {
      this.fallback2d.render(dt);
    }

    this.frameCounter++;
    this.fpsAccum += dt;
    if (this.fpsAccum >= 0.65) {
      this.currentFps = Math.round(this.frameCounter / this.fpsAccum);
      this.frameCounter = 0;
      this.fpsAccum = 0;

      if (this.wasmEngine) {
        this.onTelemetry({
          backend: `RUST/WASM · ${this.wasmEngine.backend_name().toUpperCase()}`,
          fps: this.currentFps,
          particles: this.wasmEngine.particle_count(),
          isFallback: false,
        });
      } else {
        this.onTelemetry({
          backend: this.reducedMotion ? 'REDUCED MOTION · 2D' : 'CANVAS 2D FALLBACK',
          fps: this.currentFps,
          particles: 140,
          isFallback: true,
        });
      }
    }

    this.rafId = requestAnimationFrame(this.loop);
  };
}
