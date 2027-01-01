# Amit Upadhyay — Interactive AI / ML Portfolio & CV

An interactive, single-source curriculum vitae and portfolio engineered with a **Rust → WebAssembly (`wgpu` + WGSL)** real-time 3D raymarching & particle engine, a zero-framework TypeScript/CSS web shell, and an auto-compiled **Typst** 1-page PDF resume.

Built to balance **editorial spatial aesthetics** with **sub-second recruiter usability** (34.6 KB gzipped first-paint web shell, locked 60 FPS WebGPU/WebGL2 rendering, Quick-Scan executive mode, and 1-click PDF export).

---

## Key Features

- **Single Source of Truth (`cv.toml`)**: Edit one human-readable TOML file to update the entire website, machine-readable `/cv.json`, JSON-LD `Person` schema, and an auto-compiled 1-page PDF resume (`/resume.pdf` via Rust-based [Typst](https://typst.app)).
- **Real-Time Rust → WASM `wgpu` Graphics Engine (`engine/`)**:
  - **Raymarched Liquid-Chrome SDF Sculpture (`backdrop.wgsl`)**: A 3D signed-distance-field solid rendered directly in WGSL that morphs topology as you scroll (Liquid Metaball Core → Twisted Ribbed Torus → Faceted Crystal + Gyroscope Ring → Mathematical Gyroid Tensor Core → Event-Horizon Torus), with cursor lensing and scroll-velocity chromatic dispersion.
  - **2,800 Interactive Latent-Space Nodes + ~1,900 Neural Filaments (`manifold.wgsl`, `edges.wgsl`)**: Physics simulation compiled to WebAssembly with zero per-frame heap allocations.
  - **Automatic Progressive Enhancement**: Runs native **WebGPU** when supported, falls back seamlessly to **WebGL2** inside `wgpu`, and degrades cleanly to a lightweight **Canvas 2D / reduced-motion** mode on constrained devices.
- **Zero-Lag Scroll Choreography (`web/src/scroll-engine.ts`)**:
  - Preserves 100% native OS/trackpad momentum scrolling with cached layout metrics (zero per-frame DOM reflows).
  - Includes kinetic split-line Hero drift, a scrubbed word-by-word Engineering Philosophy manifesto, sticky 3D depth-stacking Experience cards, and a pinned horizontal Project Showcase filmstrip with velocity skew and 3D mouse-tilt.
- **Coordinated Dual Theme**:
  - **Obsidian Emerald** (dark: `#050807` + bioluminescent mint `#34D399` + warm champagne gold `#F5D08A`) ↔ **Archival Botanical Paper** (light: `#F5F3EE` + deep forest emerald `#047857`).
  - Smooth circular radial clip-path reveal (`View Transition API`) synchronized in real time with the WGSL shader's `theme_mix` uniform.
- **Recruiter-First Interactive Tools**:
  - **Quick-Scan Mode (`Q`)**: Collapses spatial animations into a high-density scannable executive sheet.
  - **Interactive `zsh` Ask-CV Terminal (`/`)**: Query projects, stack, experience, and contact info locally from `cv.toml` with zero API keys.
  - **Command Palette (`⌘K` / `Ctrl+K`)**: Instant keyboard navigation across sections, project deep-dives, theme, audio, and PDF download.
  - **Music & Beat-Reactive Audio Dock (`M` / Top Bar `Music`)**: Drop any **Spotify** track/playlist, **YouTube** video/playlist, **SoundCloud** URL, direct `.mp3`/`.wav` URL, or local audio file—or use the built-in **Ambient Synth Groove**. Direct audio & synth run through a real Web Audio `AnalyserNode` (FFT bass/energy/beat onset detection) driving the 3D raymarched sculpture & 2,800 particles in real time; embeds pair with a live **`Tap BPM`** tempo lock and reactivity slider. Optional default URL can be set in `cv.toml` under `[audio]`.
  - **Live GitHub Sync**: Displays verified repository snapshots immediately and refreshes live non-fork repositories from the GitHub API on demand.

---

## System Architecture

```mermaid
flowchart LR
    CV["cv.toml\n(Single Source of Truth)"] --> Compiler["web/scripts/build-cv.mjs"]
    Compiler --> TS["web/src/generated/cv-data.ts"]
    Compiler --> JSON["web/public/cv.json"]
    Compiler --> Typst["resume/resume.typ -> Typst"]
    Typst --> PDF["web/public/resume.pdf\n(1-Page Resume)"]

    subgraph Engine["Rust -> WASM Engine (engine/)"]
        Manifold["manifold.rs\n7 Scene Morph Targets"]
        State["state.rs\nSpring Physics & Camera Rig"]
        WGPU["renderer.rs\nwgpu (WebGPU + WebGL2)"]
        Shaders["WGSL Shaders\nbackdrop · manifold · edges"]
        Manifold --> State --> WGPU --> Shaders
    end

    subgraph Shell["Razor-Thin Web Shell (web/)"]
        DOM["Semantic HTML + Swiss CSS"]
        Scroll["scroll-engine.ts\nZero-Reflow Choreographer"]
        UI["Overlays · Terminal · Audio"]
    end

    TS --> Shell
    PDF --> Shell
    JSON --> Shell
    Shell <-->|"wasm-bindgen\n(lazy-loaded post-FCP)"| Engine
    Shell --> Dist["web/dist/ (Static Edge Bundle)"]
```

For a deeper technical walkthrough of the shaders, memory layout, and performance optimizations, see [ARCHITECTURE.md](./ARCHITECTURE.md).

---

## Repository Structure

```text
.
├── cv.toml                         # Single source of truth for site + PDF
├── package.json                    # Root workspace build/dev scripts
├── ARCHITECTURE.md                 # Technical deep-dive into Rust/WGSL & frontend
├── resume/
│   └── resume.typ                  # Typst 1-page resume template
├── engine/                         # Rust -> WebAssembly wgpu renderer
│   ├── Cargo.toml                  # opt-level="z", LTO, wasm-opt -Oz
│   └── src/
│       ├── lib.rs                  # wasm-bindgen JS API (LatentEngine)
│       ├── manifold.rs             # 7 mathematical 3D scene formations + edges
│       ├── state.rs                # Critically damped physics, colors, camera
│       ├── renderer.rs             # wgpu device/surface + 3 render pipelines
│       └── shaders/
│           ├── backdrop.wgsl       # Raymarched liquid-chrome SDF shader
│           ├── manifold.wgsl       # Instanced HiDPI bokeh particle shader
│           └── edges.wgsl          # Depth-faded neural filament line shader
├── web/                            # Zero-framework Vite + TypeScript shell
│   ├── index.html                  # Zero-FOUC theme bootstrap + semantic layout
│   ├── vite.config.ts              # Static bundle configuration
│   ├── scripts/
│   │   └── build-cv.mjs            # Compiles cv.toml -> TS, JSON, & Typst PDF
│   └── src/
│       ├── main.ts                 # App entry, theme transitions, shortcuts
│       ├── wasm-bridge.ts          # Lazy WASM loader + Canvas 2D fallback
│       ├── scroll-engine.ts        # Native cached-geometry scroll choreographer
│       ├── interactions.ts         # Magnetic cursor, 3D tilt, glyph scramble
│       ├── boot.ts                 # Split-curtain calibration intro
│       ├── sound.ts                # Procedural Web Audio API soundscape
│       ├── feeds-client.ts         # Live GitHub API sync + graceful fallback
│       ├── components/
│       │   ├── sections.ts         # DOM renderers for all 7 CV sections
│       │   ├── overlays.ts         # Project deep-dive drawer & ⌘K palette
│       │   └── terminal.ts         # Interactive zsh-style Ask-CV terminal
│       └── styles/
│           ├── tokens.css          # Obsidian Emerald & Archival Paper tokens
│           ├── layout.css          # Swiss grid, sticky stack, horizontal track
│           └── print.css           # Clean browser Cmd+P print stylesheet
└── .github/workflows/
    └── deploy.yml                  # Automated Rust + Typst + Vite Pages CI
```

---

## Performance Footprint

| Asset | Gzipped Size | Loading Strategy |
| --- | --- | --- |
| `index.html` | ~3.9 KB | Immediate first paint |
| `index.css` | ~8.4 KB | Immediate first paint |
| `index.js` (full CV shell + scroll + UI) | ~22.3 KB | Immediate first paint |
| **Total First-Paint Web Shell** | **~34.6 KB** | Zero dependency on WASM for FCP |
| `latent_engine_bg.wasm` + glue | ~650 KB | Lazy-loaded asynchronously post-FCP |
| `resume.pdf` (auto-compiled) | ~53.8 KB | Static download asset |

---

## Keyboard Shortcuts

| Key | Action |
| --- | --- |
| `⌘K` / `Ctrl+K` | Open Command Palette |
| `/` | Open interactive `>_ Ask CV` terminal |
| `T` | Toggle Obsidian Emerald (dark) / Archival Paper (light) theme |
| `Q` | Toggle Quick-Scan executive recruiter view |
| `M` | Toggle procedural Web Audio soundscape |
| `D` | Download 1-page Typst PDF resume |
| `1` – `6` | Jump directly to sections |

---

## Local Development & Customization

### Prerequisites
- **Node.js** `>= 20` & `npm`
- **Rust** (`rustup` + `wasm32-unknown-unknown` target)
- **[wasm-pack](https://rustwasm.github.io/wasm-pack/)** & **binaryen** (`wasm-opt`)
- **[Typst](https://typst.app)** (for compiling `resume.pdf` from `cv.toml`)

```bash
# macOS (Homebrew)
brew install rustup wasm-pack binaryen typst
/opt/homebrew/opt/rustup/bin/rustup toolchain install stable --target wasm32-unknown-unknown
/opt/homebrew/opt/rustup/bin/rustup default stable
```

### Install & Run

```bash
# 1. Install frontend dependencies
npm --prefix web install

# 2. Generate CV data + Typst PDF, compile Rust/WASM, and build web/dist/
npm run build

# 3. Preview production build locally
npm run preview
```

### Updating CV Content Only

Whenever you edit `cv.toml` (without changing Rust shaders):

```bash
npm run build:cv && npm run build:web
```

Or run live development mode:

```bash
npm run dev
```

---

## Deployment

`npm run build` outputs a pure static site to `web/dist/` ready for:
- **GitHub Pages**: Push to `main` and enable **Settings → Pages → Source: GitHub Actions** — the included `.github/workflows/deploy.yml` builds Rust/WASM, Typst PDF, and Vite automatically.
- **Cloudflare Pages / Vercel**: Set build command to `npm run build` and publish directory to `web/dist`.

---

## License

MIT © [Amit Upadhyay](https://github.com/mtthxx)
