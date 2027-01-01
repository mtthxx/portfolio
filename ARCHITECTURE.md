# Architecture Deep-Dive

This document explains how the Rust/WebAssembly GPU engine, single-source `cv.toml` pipeline, and zero-reflow scroll choreographer work together.

---

## 1. Single-Source CV Compiler (`web/scripts/build-cv.mjs`)

All personal details, experience, projects, skills, education, certifications, and feed snapshots live exclusively in `cv.toml`.

Running `npm run build:cv`:
1. Parses and validates `cv.toml` using `smol-toml`.
2. Emits `web/src/generated/cv-data.ts` so the web shell bundles typed data inline with zero extra fetch latency.
3. Emits `web/public/cv.json` for machine-readable / ATS consumers.
4. Writes `resume/cv-generated.json` and invokes `typst compile resume/resume.typ web/public/resume.pdf` to keep the downloadable 1-page PDF mathematically synchronized with the website.

---

## 2. Rust → WebAssembly `wgpu` Engine (`engine/`)

### Render Pipeline (`engine/src/renderer.rs`)
Every frame executes a single `wgpu::RenderPass` containing three pipelines sharing one 16-byte-aligned `GlobalsUniform` bind group (`@group(0) @binding(0)`):

1. **`backdrop_pipeline` (`shaders/backdrop.wgsl`)**:
   - Fullscreen quad running a 28-step analytical-bounding-sphere raymarcher (`radius = 1.68`) with early ray rejection for background pixels.
   - Smoothly blends 5 SDF topologies across scroll scenes `0.0 → 6.0` using smoothstep weights and polynomial smooth-minimum (`smin`).
   - Computes 4-tap tetrahedral surface normals, procedural studio softbox reflections, scroll-velocity RGB chromatic dispersion, and thin-film iridescent Fresnel shading that adapts between dark obsidian chrome and light celadon-jade ceramic via `theme_mix`.
2. **`edges_pipeline` (`shaders/edges.wgsl`)**:
   - Draws ~1,900 structural `LineList` filaments connecting curated neighbor pairs.
   - Edges dynamically fade out when stretched beyond `max_len` during scene morphs, creating a dissolving and re-knitting neural web transition.
3. **`particles_pipeline` (`shaders/manifold.wgsl`)**:
   - Renders 2,800 particles (auto-scaled by viewport & CPU cores) using a 6-vertex static quad buffer + instanced `ParticleInstance` buffer (`VertexStepMode::Instance`).
   - Instanced quads work identically across WebGPU and WebGL2 (avoiding the WebGPU 1px point-primitive restriction) and render resolution-normalized bokeh spheres with dual-theme appearance.

### WebGL2 Compatibility Rules
To ensure the exact same Rust crate runs on browsers without WebGPU (e.g., Firefox/Safari):
- Requests `wgpu::Limits::downlevel_webgl2_defaults().using_resolution(adapter.limits())`.
- Avoids vertex-stage storage buffers in favor of instanced vertex buffers uploaded via `queue.write_buffer()`.
- Packs all uniform fields strictly into `mat4x4<f32>` and `vec4<f32>` slots (`bytemuck::Pod`).

### Simulation Physics (`engine/src/state.rs` & `engine/src/manifold.rs`)
- `manifold.rs` precomputes deterministic 3D target coordinates for all 7 scroll scenes once at initialization.
- `state.rs` updates all particle positions, cursor lensing, cluster hover emphasis, and edge vertices in pre-allocated `Vec` buffers (**zero per-frame heap allocations**), taking `< 0.5 ms` per frame in release WASM (`opt-level = "z"`, LTO, `wasm-opt -Oz`).

---

## 3. Lazy-Loading & Progressive Enhancement (`web/src/wasm-bridge.ts`)

1. The semantic HTML, CSS, and CV content render on **frame 0** before WASM begins downloading.
2. After first paint (`requestAnimationFrame`), `LatentEngineBridge.boot()` dynamically imports `./wasm-pkg/latent_engine.js`.
3. Canvas backing resolution is capped at `dpr <= 1.25` to keep GPU fill-rate locked at 60 FPS on HiDPI Retina screens.
4. Animation automatically pauses on `document.hidden` to conserve battery.
5. If both WebGPU and WebGL2 fail, a lightweight 2D Canvas fallback renders seamlessly so the page never errors.

---

## 4. Zero-Reflow Scroll Choreography (`web/src/scroll-engine.ts`)

To preserve native macOS/Windows 120Hz trackpad momentum without wheel-hijack lag:
- **No `wheel` interception**: The browser compositor owns scrolling natively.
- **Cached Layout Metrics**: Section offsets, heights, and horizontal track widths are measured once at boot, after `document.fonts.ready`, and inside a `ResizeObserver`.
- **Zero Per-Frame Reflows**: The `requestAnimationFrame` loop performs pure arithmetic on `window.scrollY` and updates GPU-composited properties (`transform`, `--hero-scrub`, `--stack-scale`) only when scroll position or velocity changes.

---

## 5. Interactive Layers

- **Dual-Theme Synchronization (`web/src/main.ts`)**: Uses `document.startViewTransition` with a circular `clipPath` animation radiating from the toggle button's click coordinates while easing `engine.setTheme(0.0 | 1.0)`.
- **Procedural Audio (`web/src/sound.ts`)**: Pure Web Audio API synthesis (pentatonic sine hover pings, triangle scene ticks, soft chord on modals/themes, low-pass filtered dual-oscillator ambient pad). Muted by default and zero external media downloads.
- **Ask-CV Terminal (`web/src/components/terminal.ts`)**: Deterministic command parser + token search over `CV_DATA` supporting both CLI commands (`whoami`, `ls projects`, `open rupeesleuth`, `theme light`, `pdf`) and natural-language queries.
