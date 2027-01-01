use glam::Vec3;
use std::f32::consts::{PI, TAU};

pub const SCENE_COUNT: usize = 7;
pub const CLUSTER_COUNT: usize = 5;

#[derive(Clone, Copy)]
pub struct ParticleMeta {
    /// Precomputed base positions for each of the 7 scroll scenes
    pub targets: [Vec3; SCENE_COUNT],
    /// Random phase / stagger seed in [0, 1)
    pub seed: f32,
    /// Secondary seed in [0, 1)
    pub seed2: f32,
    /// Base visual radius in logical pixels
    pub base_size: f32,
    /// Cluster assignment (0..5) used in Scene 2 (Projects) and palette variety
    pub cluster: usize,
    /// Color channel weight (0 = primary accent, 1 = secondary, 2 = tertiary/highlight)
    pub palette_slot: u8,
    /// Structural role (0 = core manifold, 1 = orbital/accent, 2 = ambient dust)
    pub role: u8,
}

#[derive(Clone, Copy)]
pub struct EdgePair {
    pub a: usize,
    pub b: usize,
    /// Which scene affinity this edge belongs to (255 = global)
    pub affinity: u8,
}

pub struct ManifoldGeometry {
    pub particles: Vec<ParticleMeta>,
    pub edges: Vec<EdgePair>,
    pub cluster_centers: [Vec3; CLUSTER_COUNT],
}

/// Deterministic fast hash in [0, 1)
#[inline]
fn hash_u32(mut x: u32) -> f32 {
    x = x.wrapping_mul(747796405).wrapping_add(2891336453);
    let word = ((x >> ((x >> 28).wrapping_add(4))) ^ x).wrapping_mul(277803737);
    let res = (word >> 22) ^ word;
    (res as f32) / (u32::MAX as f32)
}

pub fn build_manifold(count: usize) -> ManifoldGeometry {
    let count = count.clamp(600, 5000);

    // 5 semantic cluster centers for Scene 2 (Selected Projects & Papers)
    let cluster_centers = [
        Vec3::new(-1.35, 0.55, 0.25),  // LatentSpec (Inference)
        Vec3::new(0.85, 0.72, -0.15),  // Manifold Attention (Core Arch)
        Vec3::new(-0.18, -0.12, 0.45), // VeriForge (RLVR)
        Vec3::new(1.42, -0.58, 0.10),  // manifold-rs (WebGPU)
        Vec3::new(-1.15, -0.78, -0.25),// CircuitAtlas (Interpretability)
    ];

    let golden_angle = PI * (3.0 - 5.0_f32.sqrt());
    let mut particles = Vec::with_capacity(count);

    // Lattice dimensions for Scene 3 (Skills tensor grid)
    let gx = 16usize;
    let gy = 10usize;
    let gz = ((count as f32) / ((gx * gy) as f32)).ceil().max(4.0) as usize;

    for i in 0..count {
        let fi = i as f32;
        let nf = count as f32;
        let t = fi / nf;

        let s1 = hash_u32(i as u32 * 3 + 11);
        let s2 = hash_u32(i as u32 * 7 + 97);
        let s3 = hash_u32(i as u32 * 13 + 251);
        let s4 = hash_u32(i as u32 * 19 + 523);

        let cluster = i % CLUSTER_COUNT;
        let role = if t < 0.72 {
            0 // core manifold
        } else if t < 0.90 {
            1 // orbital / structural filament
        } else {
            2 // ambient depth stardust
        };

        let palette_slot = if s3 > 0.91 {
            2 // bright highlight / amber accent
        } else if s3 > 0.44 {
            1 // secondary indigo/violet
        } else {
            0 // primary ice-cyan / cobalt
        };

        // ---------------------------------------------------------------------
        // SCENE 0: Hero — Multi-Shell Harmonic Latent Sphere + Hopf Rings
        // Positioned slightly right (+0.62) so left hero headline reads cleanly
        // ---------------------------------------------------------------------
        let hero_pos = if role == 0 {
            let local_t = t / 0.72;
            let y = 1.0 - 2.0 * local_t;
            let r_slice = (1.0 - y * y).max(0.0).sqrt();
            let theta = golden_angle * fi;

            // Harmonic Riemannian orbital shell framing the raymarched liquid-chrome core
            let shell = if i % 3 == 0 { 1.62 } else { 1.32 };
            let ripple = 1.0 + 0.14 * (3.0 * theta).sin() * (2.0 * y.acos()).cos();
            let rad = shell * ripple;

            Vec3::new(
                theta.cos() * r_slice * rad + 0.82,
                y * rad + 0.04,
                theta.sin() * r_slice * rad,
            )
        } else if role == 1 {
            // Sweeping tilted Hopf orbital rings intersecting the sphere
            let ring_idx = i % 3;
            let angle = (fi * 0.097) % TAU;
            let ring_r = 1.88 + (ring_idx as f32) * 0.22 + (s2 - 0.5) * 0.06;
            let base = Vec3::new(angle.cos() * ring_r, (s1 - 0.5) * 0.06, angle.sin() * ring_r);
            let rot = match ring_idx {
                0 => glam::Quat::from_euler(glam::EulerRot::XYZ, 0.58, 0.22, 0.35),
                1 => glam::Quat::from_euler(glam::EulerRot::XYZ, -0.72, 0.45, -0.40),
                _ => glam::Quat::from_euler(glam::EulerRot::XYZ, 0.25, -0.65, 1.05),
            };
            (rot * base) + Vec3::new(0.82, 0.04, 0.0)
        } else {
            // Wide atmospheric stardust
            Vec3::new(
                (s1 - 0.5) * 6.8,
                (s2 - 0.5) * 4.2,
                (s3 - 0.5) * 3.8 - 0.6,
            )
        };

        // ---------------------------------------------------------------------
        // SCENE 1: Experience & Research — 3D Double-Helix Timeline Ribbon
        // ---------------------------------------------------------------------
        let exp_pos = if role == 2 {
            Vec3::new(
                (s1 - 0.5) * 6.5,
                (s2 - 0.5) * 4.2,
                (s3 - 0.5) * 3.2 - 0.8,
            )
        } else if role == 1 && i % 4 == 0 {
            // 3 luminous milestone halo rings along the timeline spine
            let milestone = (i / 4) % 3;
            let m_u = -1.45 + (milestone as f32) * 1.45;
            let ang = s1 * TAU;
            let mr = 0.78 + (s2 - 0.5) * 0.12;
            Vec3::new(
                m_u * 1.15 + ang.cos() * mr * 0.32,
                m_u * 0.52 + ang.sin() * mr,
                ang.cos() * mr * 0.85,
            )
        } else {
            let strand = if i % 2 == 0 { 0.0 } else { PI };
            let u = (t / 0.90) * 2.0 - 1.0; // -1..1
            let turns = u * PI * 3.2 + strand;
            let radius = 0.68 + 0.12 * (u * 5.0).sin() + (s1 - 0.5) * 0.14;
            let local = Vec3::new(
                u * 2.55,
                turns.sin() * radius + u * 0.55,
                turns.cos() * radius,
            );
            // Cross-rung bridge particles connecting the two strands
            if i % 9 == 0 {
                let bridge = (s2 - 0.5) * 1.6;
                Vec3::new(
                    u * 2.55,
                    turns.sin() * radius * bridge * 0.5 + u * 0.55,
                    turns.cos() * radius * bridge * 0.5,
                )
            } else {
                local
            }
        };

        // ---------------------------------------------------------------------
        // SCENE 2: Selected Projects & Papers — 5 Semantic Embedding Clusters
        // ---------------------------------------------------------------------
        let proj_pos = if role == 2 {
            Vec3::new(
                (s1 - 0.5) * 6.8,
                (s2 - 0.5) * 4.4,
                (s3 - 0.5) * 3.5 - 0.9,
            )
        } else {
            let center = cluster_centers[cluster];
            let local_i = (i / CLUSTER_COUNT) as f32;
            let local_n = (count / CLUSTER_COUNT).max(1) as f32;
            let cy = 1.0 - 2.0 * ((local_i + 0.5) / local_n);
            let cr_slice = (1.0 - cy * cy).max(0.0).sqrt();
            let ctheta = golden_angle * local_i;
            // Tight dense core + soft outer manifold halo
            let radial = if role == 0 {
                0.24 + 0.34 * s1.powf(0.65)
            } else {
                0.56 + 0.14 * s2
            };
            let offset = Vec3::new(
                ctheta.cos() * cr_slice * radial,
                cy * radial * 0.92,
                ctheta.sin() * cr_slice * radial,
            );
            center + offset
        };

        // ---------------------------------------------------------------------
        // SCENE 3: Skills & Stack — Crystalline Isometric 3D Tensor Lattice
        // ---------------------------------------------------------------------
        let ix = i % gx;
        let iy = (i / gx) % gy;
        let iz = (i / (gx * gy)) % gz;
        let lx = (ix as f32 / (gx - 1) as f32 - 0.5) * 4.4;
        let ly = (iy as f32 / (gy - 1) as f32 - 0.5) * 2.25;
        let lz = (iz as f32 / (gz.saturating_sub(1).max(1)) as f32 - 0.5) * 2.6;
        let lattice_rot = glam::Quat::from_euler(glam::EulerRot::XYZ, 0.42, 0.52, -0.14);
        let skills_pos = if role == 2 {
            Vec3::new((s1 - 0.5) * 6.8, (s2 - 0.5) * 4.4, (s3 - 0.5) * 3.0 - 1.0)
        } else {
            lattice_rot * Vec3::new(lx, ly, lz)
        };

        // ---------------------------------------------------------------------
        // SCENE 4: Education, Awards & Publications — Open-Center Astrolabe Rings
        // Keeps the middle corridor calm & legible for dense editorial tables
        // ---------------------------------------------------------------------
        let edu_pos = {
            let ring = i % 5;
            let ring_r = 1.65 + (ring as f32) * 0.34 + (s1 - 0.5) * 0.11;
            let ang = (t * TAU * 7.0 + s2 * TAU) % TAU;
            let tilt = match ring {
                0 => glam::Quat::from_euler(glam::EulerRot::XYZ, 0.35, 0.18, 0.25),
                1 => glam::Quat::from_euler(glam::EulerRot::XYZ, -0.45, 0.30, -0.20),
                2 => glam::Quat::from_euler(glam::EulerRot::XYZ, 0.62, -0.40, 0.15),
                3 => glam::Quat::from_euler(glam::EulerRot::XYZ, -0.25, -0.55, 0.48),
                _ => glam::Quat::from_euler(glam::EulerRot::XYZ, 0.18, 0.24, -0.36),
            };
            let p = Vec3::new(ang.cos() * ring_r * 1.25, ang.sin() * ring_r * 0.88, (s3 - 0.5) * 0.25);
            tilt * p + Vec3::new(0.0, 0.0, -0.55)
        };

        // ---------------------------------------------------------------------
        // SCENE 5: Live Feeds — Curved Geodesic Data-Stream Arcs between 4 Hubs
        // ---------------------------------------------------------------------
        let hubs = [
            Vec3::new(-1.85, 0.68, -0.2),
            Vec3::new(1.82, 0.78, 0.15),
            Vec3::new(1.55, -0.82, -0.15),
            Vec3::new(-1.62, -0.74, 0.25),
        ];
        let feeds_pos = if role == 2 {
            Vec3::new((s1 - 0.5) * 6.5, (s2 - 0.5) * 4.2, (s3 - 0.5) * 2.8 - 0.8)
        } else {
            let arc_idx = i % 6;
            let (ha, hb) = match arc_idx {
                0 => (0, 1),
                1 => (1, 2),
                2 => (2, 3),
                3 => (3, 0),
                4 => (0, 2),
                _ => (1, 3),
            };
            let u = s1;
            let p0 = hubs[ha];
            let p2 = hubs[hb];
            let mid = (p0 + p2) * 0.5 + Vec3::new(0.0, 0.72 * (if arc_idx % 2 == 0 { 1.0 } else { -1.0 }), 0.65);
            // Quadratic Bezier arc with gentle tube spread
            let inv = 1.0 - u;
            let on_arc = p0 * (inv * inv) + mid * (2.0 * inv * u) + p2 * (u * u);
            let spread = Vec3::new(s2 - 0.5, s3 - 0.5, s4 - 0.5) * 0.18;
            on_arc + spread
        };

        // ---------------------------------------------------------------------
        // SCENE 6: Contact — Serene Luminous Horizon Torus / Focal Ring
        // ---------------------------------------------------------------------
        let contact_pos = if role == 2 {
            Vec3::new((s1 - 0.5) * 6.2, (s2 - 0.5) * 4.0, (s3 - 0.5) * 2.6 - 0.9)
        } else {
            let major_r = 1.52;
            let minor_r = 0.28 + 0.12 * s1;
            let u = (fi * 0.041 + s2 * 0.4) % TAU;
            let v = s3 * TAU;
            let torus = Vec3::new(
                (major_r + minor_r * v.cos()) * u.cos(),
                (major_r + minor_r * v.cos()) * u.sin(),
                minor_r * v.sin(),
            );
            let tilt = glam::Quat::from_euler(glam::EulerRot::XYZ, 0.88, 0.15, -0.22);
            tilt * torus + Vec3::new(0.0, -0.06, -0.25)
        };

        let base_size = match role {
            0 => 3.8 + s4.powf(2.1) * 8.2,
            1 => 3.2 + s4.powf(1.9) * 6.0,
            _ => 2.2 + s4 * 3.4,
        };

        particles.push(ParticleMeta {
            targets: [
                hero_pos,
                exp_pos,
                proj_pos,
                skills_pos,
                edu_pos,
                feeds_pos,
                contact_pos,
            ],
            seed: s1,
            seed2: s2,
            base_size,
            cluster,
            palette_slot,
            role,
        });
    }

    // Build rich structural neural filament edges (~1,900 curated pairs)
    let mut edges = Vec::with_capacity(2200);
    let core_limit = ((count as f32) * 0.72) as usize;

    // 1. Hero + Experience backbone filaments (local sequential & Fibonacci geodesic neighbors)
    for i in (0..core_limit.saturating_sub(36)).step_by(3) {
        edges.push(EdgePair {
            a: i,
            b: i + 1,
            affinity: 255,
        });
        if i % 6 == 0 && i + 21 < core_limit {
            edges.push(EdgePair {
                a: i,
                b: i + 21,
                affinity: 0,
            });
        }
        if i % 9 == 0 && i + 34 < core_limit {
            edges.push(EdgePair {
                a: i,
                b: i + 34,
                affinity: 0,
            });
        }
    }

    // 2. Project intra-cluster neural filaments (same cluster neighbors)
    for i in (0..core_limit.saturating_sub(CLUSTER_COUNT * 4)).step_by(4) {
        let b = i + CLUSTER_COUNT;
        if b < core_limit {
            edges.push(EdgePair {
                a: i,
                b,
                affinity: 2,
            });
        }
    }

    // 3. Tensor lattice structural grid edges for Scene 3
    for i in (0..core_limit.saturating_sub(gx)).step_by(5) {
        if (i % gx) + 1 < gx {
            edges.push(EdgePair {
                a: i,
                b: i + 1,
                affinity: 3,
            });
        }
        if i + gx < core_limit {
            edges.push(EdgePair {
                a: i,
                b: i + gx,
                affinity: 3,
            });
        }
    }

    ManifoldGeometry {
        particles,
        edges,
        cluster_centers,
    }
}
