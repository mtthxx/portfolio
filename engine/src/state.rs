use bytemuck::{Pod, Zeroable};
use glam::{Mat4, Vec2, Vec3};

use crate::manifold::{build_manifold, ManifoldGeometry, CLUSTER_COUNT, SCENE_COUNT};

#[repr(C)]
#[derive(Clone, Copy, Pod, Zeroable)]
pub struct GlobalsUniform {
    pub view_proj: [[f32; 4]; 4],
    /// x: time, y: theme_mix (0=dark, 1=light), z: aspect, w: scroll_scene (0..6)
    pub params0: [f32; 4],
    /// x: pointer_x, y: pointer_y, z: viewport_w, w: viewport_h
    pub params1: [f32; 4],
    /// x: accent_r, y: accent_g, z: accent_b, w: scroll_velocity
    pub accent: [f32; 4],
    /// x: audio_bass (0..1), y: audio_energy (0..1), z: beat_pulse (0..1), w: reactivity (0..1.5)
    pub audio: [f32; 4],
}

#[repr(C)]
#[derive(Clone, Copy, Pod, Zeroable)]
pub struct ParticleInstance {
    /// world xyz + logical pixel radius
    pub pos_size: [f32; 4],
    /// rgb + alpha
    pub color_alpha: [f32; 4],
}

#[repr(C)]
#[derive(Clone, Copy, Pod, Zeroable)]
pub struct EdgeVertex {
    pub pos: [f32; 3],
    pub _pad: f32,
    pub color_alpha: [f32; 4],
}

#[inline]
fn smoothstep(edge0: f32, edge1: f32, x: f32) -> f32 {
    let t = ((x - edge0) / (edge1 - edge0)).clamp(0.0, 1.0);
    t * t * (3.0 - 2.0 * t)
}

#[inline]
fn lerp_vec3(a: Vec3, b: Vec3, t: f32) -> Vec3 {
    a + (b - a) * t
}

/// Convert HSL (hue in degrees 0..360, sat 0..1, light 0..1) to linear-ish sRGB
fn hsl_to_rgb(h_deg: f32, s: f32, l: f32) -> Vec3 {
    let h = ((h_deg % 360.0) + 360.0) % 360.0 / 60.0;
    let c = (1.0 - (2.0 * l - 1.0).abs()) * s;
    let x = c * (1.0 - (h % 2.0 - 1.0).abs());
    let (r1, g1, b1) = match h as i32 {
        0 => (c, x, 0.0),
        1 => (x, c, 0.0),
        2 => (0.0, c, x),
        3 => (0.0, x, c),
        4 => (x, 0.0, c),
        _ => (c, 0.0, x),
    };
    let m = l - c * 0.5;
    Vec3::new(r1 + m, g1 + m, b1 + m)
}

pub struct SimulationState {
    pub geometry: ManifoldGeometry,
    pub instances: Vec<ParticleInstance>,
    pub edge_vertices: Vec<EdgeVertex>,
    pub active_edge_vertices: usize,
    pub world_positions: Vec<Vec3>,
    pub globals: GlobalsUniform,

    pub time: f32,
    pub width: u32,
    pub height: u32,
    pub scroll_target: f32,
    pub scroll_smooth: f32,
    pub scroll_vel_target: f32,
    pub scroll_vel_smooth: f32,
    pub theme_target: f32,
    pub theme_smooth: f32,
    pub pointer_target: Vec2,
    pub pointer_smooth: Vec2,
    pub pointer_active_target: f32,
    pub pointer_active_smooth: f32,
    pub cluster_focus_target: i32,
    pub cluster_weights: [f32; CLUSTER_COUNT],
    pub audio_bass_target: f32,
    pub audio_bass_smooth: f32,
    pub audio_energy_target: f32,
    pub audio_energy_smooth: f32,
    pub audio_beat_target: f32,
    pub audio_beat_smooth: f32,
    pub audio_reactivity: f32,
    pub reduced_motion: bool,
}

impl SimulationState {
    pub fn new(particle_count: usize, width: u32, height: u32) -> Self {
        let geometry = build_manifold(particle_count);
        let n = geometry.particles.len();
        let max_edge_verts = geometry.edges.len() * 2;

        Self {
            instances: vec![
                ParticleInstance {
                    pos_size: [0.0; 4],
                    color_alpha: [0.0; 4],
                };
                n
            ],
            edge_vertices: vec![
                EdgeVertex {
                    pos: [0.0; 3],
                    _pad: 0.0,
                    color_alpha: [0.0; 4],
                };
                max_edge_verts
            ],
            active_edge_vertices: 0,
            world_positions: vec![Vec3::ZERO; n],
            globals: GlobalsUniform {
                view_proj: Mat4::IDENTITY.to_cols_array_2d(),
                params0: [0.0, 0.0, 1.0, 0.0],
                params1: [0.0, 0.0, width.max(1) as f32, height.max(1) as f32],
                accent: [0.20, 0.84, 0.60, 0.0],
                audio: [0.0, 0.0, 0.0, 0.85],
            },
            geometry,
            time: 0.0,
            width: width.max(1),
            height: height.max(1),
            scroll_target: 0.0,
            scroll_smooth: 0.0,
            scroll_vel_target: 0.0,
            scroll_vel_smooth: 0.0,
            theme_target: 0.0,
            theme_smooth: 0.0,
            pointer_target: Vec2::ZERO,
            pointer_smooth: Vec2::ZERO,
            pointer_active_target: 0.0,
            pointer_active_smooth: 0.0,
            cluster_focus_target: -1,
            cluster_weights: [0.0; CLUSTER_COUNT],
            audio_bass_target: 0.0,
            audio_bass_smooth: 0.0,
            audio_energy_target: 0.0,
            audio_energy_smooth: 0.0,
            audio_beat_target: 0.0,
            audio_beat_smooth: 0.0,
            audio_reactivity: 0.85,
            reduced_motion: false,
        }
    }

    pub fn update(&mut self, dt: f32) {
        let dt = dt.clamp(0.001, 0.05);
        let motion_scale = if self.reduced_motion { 0.12 } else { 1.0 };
        self.time += dt * motion_scale;

        // Critically smooth exponential damping
        let scroll_k = 1.0 - (-7.5 * dt).exp();
        let theme_k = 1.0 - (-6.5 * dt).exp();
        let ptr_k = 1.0 - (-10.0 * dt).exp();
        let cluster_k = 1.0 - (-8.0 * dt).exp();

        self.scroll_smooth += (self.scroll_target - self.scroll_smooth) * scroll_k;
        self.scroll_vel_smooth += (self.scroll_vel_target - self.scroll_vel_smooth) * (1.0 - (-9.0 * dt).exp());
        self.scroll_vel_target *= (-6.0 * dt).exp();
        self.theme_smooth += (self.theme_target - self.theme_smooth) * theme_k;
        self.pointer_smooth += (self.pointer_target - self.pointer_smooth) * ptr_k;
        self.pointer_active_smooth +=
            (self.pointer_active_target - self.pointer_active_smooth) * ptr_k;

        // Pro audio envelope: fast attack on beat kicks, silky exponential release
        let bass_rate = if self.audio_bass_target > self.audio_bass_smooth { 26.0 } else { 8.0 };
        let energy_rate = if self.audio_energy_target > self.audio_energy_smooth { 18.0 } else { 6.5 };
        let beat_rate = if self.audio_beat_target > self.audio_beat_smooth { 32.0 } else { 7.0 };

        self.audio_bass_smooth += (self.audio_bass_target - self.audio_bass_smooth) * (1.0 - (-bass_rate * dt).exp());
        self.audio_energy_smooth += (self.audio_energy_target - self.audio_energy_smooth) * (1.0 - (-energy_rate * dt).exp());
        self.audio_beat_smooth += (self.audio_beat_target - self.audio_beat_smooth) * (1.0 - (-beat_rate * dt).exp());
        self.audio_beat_target *= (-9.0 * dt).exp();

        let react = if self.reduced_motion { 0.0 } else { self.audio_reactivity };
        let bass_fx = self.audio_bass_smooth * react;
        let energy_fx = self.audio_energy_smooth * react;
        let beat_fx = self.audio_beat_smooth * react;

        let mut any_cluster_focus = 0.0_f32;
        for c in 0..CLUSTER_COUNT {
            let target = if self.cluster_focus_target == c as i32 {
                1.0
            } else {
                0.0
            };
            self.cluster_weights[c] += (target - self.cluster_weights[c]) * cluster_k;
            any_cluster_focus = any_cluster_focus.max(self.cluster_weights[c]);
        }

        let max_scene = (SCENE_COUNT - 1) as f32;
        let s = self.scroll_smooth.clamp(0.0, max_scene);
        let scene_a = (s.floor() as usize).min(SCENE_COUNT - 1);
        let scene_b = (scene_a + 1).min(SCENE_COUNT - 1);
        let raw_frac = s - (scene_a as f32);

        // How strongly we are in specific scenes (for subtle scene-specific motion)
        let in_hero = (1.0 - (s - 0.0).abs()).clamp(0.0, 1.0);
        let in_projects = (1.0 - (s - 2.0).abs()).clamp(0.0, 1.0);
        let in_skills = (1.0 - (s - 3.0).abs()).clamp(0.0, 1.0);
        let in_edu = (1.0 - (s - 4.0).abs()).clamp(0.0, 1.0);
        let in_contact = (1.0 - (s - 6.0).abs()).clamp(0.0, 1.0);

        let aspect = (self.width as f32) / (self.height.max(1) as f32);
        let t = self.time;
        let theme = self.theme_smooth;

        // Camera rig: gentle cinematic arc across scenes + mouse parallax + cluster focus
        let cam_yaw = (s * 0.24).sin() * 0.22 + self.pointer_smooth.x * 0.16 * self.pointer_active_smooth;
        let cam_pitch = (s * 0.31).cos() * 0.10 - self.pointer_smooth.y * 0.11 * self.pointer_active_smooth;
        let cam_dist = 4.35 - in_hero * 0.35 + in_edu * 0.35 - in_contact * 0.18;

        // Shift look target subtly toward hovered project cluster in Scene 2
        let mut look_target = Vec3::new(0.0, 0.0, 0.0);
        if in_projects > 0.05 {
            for c in 0..CLUSTER_COUNT {
                look_target += self.geometry.cluster_centers[c] * (self.cluster_weights[c] * 0.28 * in_projects);
            }
        }

        let cam_pos = Vec3::new(
            cam_yaw.sin() * cam_pitch.cos() * cam_dist + look_target.x * 0.35,
            cam_pitch.sin() * cam_dist + look_target.y * 0.35,
            cam_yaw.cos() * cam_pitch.cos() * cam_dist,
        );

        let view = Mat4::look_at_rh(cam_pos, look_target, Vec3::Y);
        let proj = Mat4::perspective_rh(44.0_f32.to_radians(), aspect.max(0.4), 0.1, 40.0);
        let view_proj = proj * view;

        // Approximate 3D cursor interaction point on z = 0 plane
        let ptr_world = Vec3::new(
            self.pointer_smooth.x * 2.4 * aspect.min(1.8),
            self.pointer_smooth.y * 1.9,
            0.35,
        );

        // Dual-theme color palettes (Obsidian Emerald/Gold vs Archival Forest Emerald)
        let dark_c0 = Vec3::new(0.20, 0.85, 0.60); // Bioluminescent emerald (#34D399)
        let dark_c1 = Vec3::new(0.18, 0.83, 0.75); // Glacial seafoam teal (#2DD4BF)
        let dark_c2 = Vec3::new(0.96, 0.82, 0.54); // Warm champagne gold (#F5D08A)

        let light_c0 = Vec3::new(0.02, 0.47, 0.34); // Deep botanical emerald (#047857)
        let light_c1 = Vec3::new(0.07, 0.12, 0.10); // Charcoal pine ink (#121F1A)
        let light_c2 = Vec3::new(0.08, 0.50, 0.24); // Rich forest green (#15803D)

        let cluster_hues: [f32; CLUSTER_COUNT] = [156.0, 174.0, 138.0, 42.0, 165.0];

        // Compute active accent hue for atmospheric backdrop glow
        let mut active_accent = lerp_vec3(dark_c0, light_c0, theme);
        if any_cluster_focus > 0.01 && in_projects > 0.1 {
            for c in 0..CLUSTER_COUNT {
                let w = self.cluster_weights[c] * in_projects;
                if w > 0.01 {
                    let c_rgb = hsl_to_rgb(cluster_hues[c], 0.85, 0.62);
                    active_accent = lerp_vec3(active_accent, c_rgb, w * 0.85);
                }
            }
        }

        // Slow global manifold rotation
        let rot_y = t * (0.14 + in_hero * 0.08 + in_contact * 0.06);
        let rot_x = (t * 0.09).sin() * 0.12;
        let global_rot = glam::Quat::from_euler(glam::EulerRot::YXZ, rot_y, rot_x, 0.0);

        // Compact mobile offset adjustment: keep hero centered on narrow portrait viewports
        let hero_x_recenter = if aspect < 0.95 { -0.96 * in_hero } else { 0.0 };

        let n = self.geometry.particles.len();
        for i in 0..n {
            let p = self.geometry.particles[i];

            // Staggered murmuration transition between adjacent scenes
            let stagger = p.seed * 0.24;
            let local_f = smoothstep(stagger * 0.5, 1.0 - (0.24 - stagger) * 0.5, raw_frac);

            let mut pos = lerp_vec3(p.targets[scene_a], p.targets[scene_b], local_f);

            // Recenter hero on portrait screens
            pos.x += hero_x_recenter;

            // Organic multi-frequency curl-like breathing motion
            let phase = p.seed * 6.2831 + p.seed2 * 3.1415;
            let drift_amp = if p.role == 2 { 0.14 } else { 0.055 };
            let drift = Vec3::new(
                (t * 0.72 + phase + pos.y * 1.1).sin(),
                (t * 0.61 + phase * 1.3 + pos.x * 0.9).cos(),
                (t * 0.54 + phase * 0.7 + pos.z * 1.1).sin(),
            ) * drift_amp;

            // Apply gentle rotation primarily to core/orbital scenes (less on lattice)
            let rot_blend = 1.0 - in_skills * 0.68;
            let rotated = global_rot * pos;
            pos = lerp_vec3(pos, rotated, rot_blend) + drift;

            // Music-reactive radial burst & rhythmic harmonic ripple
            if energy_fx > 0.005 || bass_fx > 0.005 || beat_fx > 0.005 {
                let radial_kick = 1.0 + bass_fx * 0.28 + beat_fx * 0.24;
                let music_wave = (t * 6.5 + p.seed * 16.0).sin() * (energy_fx * 0.11 + beat_fx * 0.10);
                pos = pos * radial_kick + Vec3::new(music_wave * 0.45, music_wave, music_wave * 0.55);
            }

            // Scene 2 (Projects): Hover cluster expansion & foreground lift
            let mut cluster_boost = 0.0_f32;
            let mut cluster_dim = 1.0_f32;
            if in_projects > 0.02 && p.role != 2 {
                let cw = self.cluster_weights[p.cluster];
                cluster_boost = cw * in_projects;
                if any_cluster_focus > 0.01 {
                    cluster_dim = 1.0 - (any_cluster_focus * 0.52 * (1.0 - cw)) * in_projects;
                }
                if cluster_boost > 0.005 {
                    let center = global_rot * self.geometry.cluster_centers[p.cluster];
                    let rel = pos - center;
                    pos = center + rel * (1.0 + cluster_boost * 0.34) + Vec3::new(0.0, 0.0, cluster_boost * 0.55);
                }
            }

            // Scene 3 (Skills): Real-time concentric wave ripple across tensor lattice
            if in_skills > 0.05 && p.role != 2 {
                let dist_ptr = (pos.truncate() - ptr_world.truncate()).length();
                let wave = (dist_ptr * 4.2 - t * 4.5).sin() * (-dist_ptr * 0.65).exp();
                pos.z += wave * 0.24 * in_skills * (0.35 + self.pointer_active_smooth * 0.65);
            }

            // Universal cursor gravitational lensing / liquid displacement
            let mut ptr_energy = 0.0_f32;
            if self.pointer_active_smooth > 0.01 {
                let to_p = pos - ptr_world;
                let d2 = to_p.length_squared();
                if d2 < 2.25 && d2 > 0.0001 {
                    let d = d2.sqrt();
                    let influence = (1.0 - d / 1.5).powi(2) * self.pointer_active_smooth;
                    pos += (to_p / d) * influence * 0.26;
                    ptr_energy = influence;
                }
            }

            self.world_positions[i] = pos;

            // Compute dual-theme color
            let base_dark = match p.palette_slot {
                0 => dark_c0,
                1 => dark_c1,
                _ => dark_c2,
            };
            let base_light = match p.palette_slot {
                0 => light_c0,
                1 => light_c1,
                _ => light_c2,
            };

            let mut col = lerp_vec3(base_dark, base_light, theme);

            // Tint clusters distinctly in Scene 2 (Projects)
            if in_projects > 0.05 && p.role != 2 {
                let cluster_col_dark = hsl_to_rgb(cluster_hues[p.cluster], 0.88, 0.68);
                let cluster_col_light = hsl_to_rgb(cluster_hues[p.cluster], 0.78, 0.36);
                let cluster_col = lerp_vec3(cluster_col_dark, cluster_col_light, theme);
                col = lerp_vec3(col, cluster_col, in_projects * (0.55 + cluster_boost * 0.45));
            }

            // Subtle shimmer pulse
            let pulse = 0.86 + 0.14 * (t * 2.1 + p.seed * 12.0).sin();

            // Keep education/publication scene gently calmer for text contrast
            let readability_calm = 1.0 - in_edu * 0.26;
            let role_alpha = match p.role {
                0 => 0.86,
                1 => 0.72,
                _ => 0.34,
            };

            let alpha = (role_alpha * pulse * readability_calm * cluster_dim + ptr_energy * 0.30 + cluster_boost * 0.24 + beat_fx * 0.28 + bass_fx * 0.18)
                .clamp(0.08, 0.98);
            let size = p.base_size * (1.0 + ptr_energy * 0.55 + cluster_boost * 0.42 + bass_fx * 0.95 + beat_fx * 0.85);

            self.instances[i] = ParticleInstance {
                pos_size: [pos.x, pos.y, pos.z, size],
                color_alpha: [col.x, col.y, col.z, alpha],
            };
        }

        // Update dynamic neural filament edges (fade out stretched edges during morphing!)
        let mut ev_count = 0usize;
        let max_len = 0.88 + in_hero * 0.22 + in_projects * 0.18;
        let base_edge_dark = Vec3::new(0.24, 0.84, 0.64);
        let base_edge_light = Vec3::new(0.04, 0.45, 0.32);
        let edge_col_base = lerp_vec3(base_edge_dark, base_edge_light, theme);

        for edge in &self.geometry.edges {
            // Selective affinity weighting so lattice edges appear strongly in Skills,
            // cluster edges shine in Projects, etc.
            let affinity_w = match edge.affinity {
                255 => 1.0,
                0 => 0.45 + in_hero * 0.55,
                2 => 0.25 + in_projects * 0.75,
                3 => 0.15 + in_skills * 0.85,
                _ => 0.5,
            };

            let pa = self.world_positions[edge.a];
            let pb = self.world_positions[edge.b];
            let dist = (pa - pb).length();
            if dist > max_len || dist < 0.001 {
                continue;
            }

            let dist_fade = 1.0 - (dist / max_len);
            let meta_a = self.geometry.particles[edge.a];
            let boost = if in_projects > 0.1 {
                self.cluster_weights[meta_a.cluster] * in_projects
            } else {
                0.0
            };

            let base_alpha = if theme < 0.5 { 0.34 } else { 0.36 };
            let alpha = (dist_fade * affinity_w * (base_alpha + boost * 0.26 + energy_fx * 0.24 + beat_fx * 0.26) * (1.0 - in_edu * 0.35))
                .clamp(0.0, 0.82);
            if alpha < 0.015 {
                continue;
            }

            let col = if boost > 0.05 {
                let c_rgb = hsl_to_rgb(cluster_hues[meta_a.cluster], 0.85, if theme < 0.5 { 0.68 } else { 0.38 });
                lerp_vec3(edge_col_base, c_rgb, boost * 0.8)
            } else {
                edge_col_base
            };

            if ev_count + 2 <= self.edge_vertices.len() {
                self.edge_vertices[ev_count] = EdgeVertex {
                    pos: [pa.x, pa.y, pa.z],
                    _pad: 0.0,
                    color_alpha: [col.x, col.y, col.z, alpha],
                };
                self.edge_vertices[ev_count + 1] = EdgeVertex {
                    pos: [pb.x, pb.y, pb.z],
                    _pad: 0.0,
                    color_alpha: [col.x, col.y, col.z, alpha],
                };
                ev_count += 2;
            }
        }
        self.active_edge_vertices = ev_count;

        self.globals = GlobalsUniform {
            view_proj: view_proj.to_cols_array_2d(),
            params0: [
                self.time,
                self.theme_smooth,
                aspect,
                self.scroll_smooth.clamp(0.0, max_scene),
            ],
            params1: [
                self.pointer_smooth.x,
                self.pointer_smooth.y,
                self.width.max(1) as f32,
                self.height.max(1) as f32,
            ],
            accent: [
                active_accent.x,
                active_accent.y,
                active_accent.z,
                self.scroll_vel_smooth.clamp(-1.0, 1.0),
            ],
            audio: [
                bass_fx.clamp(0.0, 1.5),
                energy_fx.clamp(0.0, 1.5),
                beat_fx.clamp(0.0, 1.5),
                react,
            ],
        };
    }
}
