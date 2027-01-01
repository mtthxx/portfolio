mod manifold;
mod renderer;
mod state;

use glam::Vec2;
use wasm_bindgen::prelude::*;
use web_sys::HtmlCanvasElement;

use crate::renderer::Renderer;
use crate::state::SimulationState;

#[wasm_bindgen]
pub struct LatentEngine {
    sim: SimulationState,
    renderer: Renderer,
}

#[wasm_bindgen]
impl LatentEngine {
    /// Initialize the Rust/WASM wgpu latent-space engine on the given canvas.
    /// Automatically uses WebGPU when supported and falls back to WebGL2.
    pub async fn create(
        canvas: HtmlCanvasElement,
        particle_count: u32,
        initial_theme: f32,
    ) -> Result<LatentEngine, JsValue> {
        console_error_panic_hook::set_once();

        let width = canvas.width().max(1);
        let height = canvas.height().max(1);

        let mut sim = SimulationState::new(particle_count as usize, width, height);
        let clamped_theme = initial_theme.clamp(0.0, 1.0);
        sim.theme_target = clamped_theme;
        sim.theme_smooth = clamped_theme;
        sim.update(0.016);

        let renderer = Renderer::new(canvas, &sim)
            .await
            .map_err(|msg| JsValue::from_str(&msg))?;

        Ok(LatentEngine { sim, renderer })
    }

    pub fn backend_name(&self) -> String {
        self.renderer.backend_label().to_string()
    }

    pub fn particle_count(&self) -> u32 {
        self.sim.instances.len() as u32
    }

    pub fn edge_count(&self) -> u32 {
        (self.sim.active_edge_vertices / 2) as u32
    }

    pub fn resize(&mut self, width: u32, height: u32) {
        let w = width.max(1);
        let h = height.max(1);
        self.sim.width = w;
        self.sim.height = h;
        self.renderer.resize(w, h);
    }

    /// Continuous scene coordinate in [0.0, 6.0]
    pub fn set_scroll(&mut self, scene_progress: f32) {
        self.sim.scroll_target = scene_progress.clamp(0.0, 6.0);
    }

    /// Normalized scroll velocity (-1.0..1.0) for kinetic shader dispersion & warp
    pub fn set_scroll_velocity(&mut self, velocity: f32) {
        self.sim.scroll_vel_target = velocity.clamp(-1.0, 1.0);
    }

    /// 0.0 = Obsidian Dark, 1.0 = Archival Paper Light
    pub fn set_theme(&mut self, theme_mix: f32) {
        self.sim.theme_target = theme_mix.clamp(0.0, 1.0);
    }

    /// Normalized device coordinates (-1..1, -1..1)
    pub fn set_pointer(&mut self, ndc_x: f32, ndc_y: f32, active: bool) {
        self.sim.pointer_target = Vec2::new(ndc_x.clamp(-1.5, 1.5), ndc_y.clamp(-1.5, 1.5));
        self.sim.pointer_active_target = if active { 1.0 } else { 0.0 };
    }

    /// Highlight project embedding cluster (0..4) or -1 for neutral
    pub fn set_cluster_focus(&mut self, cluster_idx: i32) {
        self.sim.cluster_focus_target = cluster_idx;
    }

    pub fn set_reduced_motion(&mut self, reduced: bool) {
        self.sim.reduced_motion = reduced;
    }

    /// Real-time music beat telemetry (bass 0..1, overall energy 0..1, transient beat pulse 0..1, reactivity 0..1.8)
    pub fn set_audio_levels(&mut self, bass: f32, energy: f32, beat: f32, reactivity: f32) {
        self.sim.audio_bass_target = bass.clamp(0.0, 1.0);
        self.sim.audio_energy_target = energy.clamp(0.0, 1.0);
        if beat > self.sim.audio_beat_target {
            self.sim.audio_beat_target = beat.clamp(0.0, 1.0);
        }
        self.sim.audio_reactivity = reactivity.clamp(0.0, 1.8);
    }

    pub fn render_frame(&mut self, dt_seconds: f32) {
        self.sim.update(dt_seconds);
        self.renderer.render(&self.sim);
    }
}
