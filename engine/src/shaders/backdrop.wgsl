// Real-Time Raymarched Liquid-Chrome & Iridescent Emerald-Obsidian SDF Shader
// Optimized for locked 60 FPS across WebGPU and WebGL2, seamlessly transitioning
// between Obsidian Emerald (theme=0.0) and Archival Botanical Paper (theme=1.0).

struct Globals {
    view_proj: mat4x4<f32>,
    // x: time, y: theme_mix (0=dark, 1=light), z: aspect, w: scroll_scene (0..6)
    params0: vec4<f32>,
    // x: pointer_x (-1..1), y: pointer_y (-1..1), z: viewport_w, w: viewport_h
    params1: vec4<f32>,
    // x: accent_r, y: accent_g, z: accent_b, w: scroll_velocity (-1..1)
    accent: vec4<f32>,
    // x: bass, y: energy, z: beat_pulse, w: reactivity
    audio: vec4<f32>,
};

@group(0) @binding(0)
var<uniform> globals: Globals;

struct VsOut {
    @builtin(position) clip_pos: vec4<f32>,
    @location(0) uv: vec2<f32>,
};

@vertex
fn vs_main(@location(0) corner: vec2<f32>) -> VsOut {
    var out: VsOut;
    out.clip_pos = vec4<f32>(corner, 0.9999, 1.0);
    out.uv = corner * 0.5 + vec2<f32>(0.5, 0.5);
    return out;
}

fn hash21(p: vec2<f32>) -> f32 {
    let p3 = fract(vec3<f32>(p.xyx) * 0.1031);
    let d = dot(p3, p3.yzx + vec3<f32>(33.33));
    return fract((p3.x + p3.y) * d);
}

fn rot2(a: f32) -> mat2x2<f32> {
    let c = cos(a);
    let s = sin(a);
    return mat2x2<f32>(c, -s, s, c);
}

fn smin(a: f32, b: f32, k: f32) -> f32 {
    let h = max(k - abs(a - b), 0.0) / k;
    return min(a, b) - h * h * k * 0.25;
}

fn sd_torus(p: vec3<f32>, t: vec2<f32>) -> f32 {
    let q = vec2<f32>(length(p.xz) - t.x, p.y);
    return length(q) - t.y;
}

fn sd_octahedron(p: vec3<f32>, s: f32) -> f32 {
    let q = abs(p);
    return (q.x + q.y + q.z - s) * 0.57735027;
}

fn map_sdf(p_in: vec3<f32>, t: f32, scene: f32, ptr: vec2<f32>, vel: f32, bass: f32, energy: f32, beat: f32) -> f32 {
    var p = p_in;

    let rx = rot2(t * 0.24 + ptr.x * 0.38 + scene * 0.55 + bass * 0.32);
    let ry = rot2(t * 0.18 - ptr.y * 0.30 - beat * 0.18);
    let xz = rx * p.xz;
    p = vec3<f32>(xz.x, p.y, xz.y);
    let yz = ry * p.yz;
    p = vec3<f32>(p.x, yz.x, yz.y);

    // Scroll-velocity + unmistakable subwoofer bass pump & liquid distortion
    p.y += sin(p.x * 2.4 + t * 2.0) * clamp(vel, -1.0, 1.0) * 0.10;
    let music_scale = 1.0 + bass * 0.32 + beat * 0.20;
    p = p / music_scale;

    // Scene 0: Liquid-Obsidian Metaball Core (lobes pump outward on bass kicks)
    let wave_freq = 3.2 + energy * 1.4;
    let wave = sin(p.x * wave_freq + t * 1.15) * cos(p.y * wave_freq - t * 0.95) * sin(p.z * wave_freq + t * 0.85);
    var d_hero = length(p) - 0.78 + wave * (0.095 + bass * 0.22 + beat * 0.12);
    let lobe_push = bass * 0.34 + beat * 0.24;
    let lobe1 = length(p - vec3<f32>(sin(t * 0.9) * (0.64 + lobe_push), cos(t * 0.7) * (0.46 + lobe_push * 0.5), cos(t * 0.78) * 0.50)) - (0.33 + bass * 0.10);
    let lobe2 = length(p - vec3<f32>(-cos(t * 0.75) * (0.60 + lobe_push), sin(t * 0.84) * (0.48 + lobe_push * 0.5), sin(t * 0.65) * 0.46)) - (0.29 + bass * 0.09);
    let lobe3 = length(p - vec3<f32>(ptr.x * 0.62, ptr.y * 0.52, 0.34 + beat * 0.16)) - (0.25 + beat * 0.08);
    d_hero = smin(d_hero, lobe1, 0.46);
    d_hero = smin(d_hero, lobe2, 0.44);
    d_hero = smin(d_hero, lobe3, 0.50);

    // Scene 1: Twisted Ribbed Architectural Torus
    var pt = p;
    let twist = rot2(pt.y * (1.75 + bass * 1.1) + t * 0.50);
    let txz = twist * pt.xz;
    pt = vec3<f32>(txz.x, pt.y, txz.y);
    let ribs = sin(atan2(pt.z, pt.x) * 9.0 + pt.y * 4.5) * (0.03 + bass * 0.085 + beat * 0.05);
    let d_helix = sd_torus(pt, vec2<f32>(0.86, 0.27 + ribs));

    // Scene 2: Faceted Refractive Crystal + Gyroscope Ring
    let d_oct = sd_octahedron(p, 1.04 + beat * 0.18 + bass * 0.14) - 0.08;
    let gyro_rot = rot2(t * 0.60 + bass * 0.85);
    let gp = vec3<f32>((gyro_rot * p.xy).x, (gyro_rot * p.xy).y, p.z);
    let d_ring = sd_torus(gp, vec2<f32>(1.12 + bass * 0.20, 0.072 + beat * 0.035));
    let d_proj = smin(d_oct, d_ring, 0.16);

    // Scene 3: Mathematical Gyroid Core
    let g_field = abs(dot(sin(p * 4.0 + vec3<f32>(t * 0.38 + bass * 1.4)), cos(p.zxy * 4.0))) - (0.22 + bass * 0.14);
    let d_gyroid = max(length(p) - 1.02, g_field * 0.22);

    // Scene 4-6: Serene Event-Horizon Torus
    let d_horizon = sd_torus(vec3<f32>(p.x, p.z, p.y), vec2<f32>(1.00, 0.19 + wave * 0.05 + bass * 0.11));

    let w01 = smoothstep(0.0, 1.0, scene);
    let w12 = smoothstep(1.0, 2.0, scene);
    let w23 = smoothstep(2.0, 3.0, scene);
    let w34 = smoothstep(3.0, 4.5, scene);

    var d = mix(d_hero, d_helix, w01);
    d = mix(d, d_proj, w12);
    d = mix(d, d_gyroid, w23);
    d = mix(d, d_horizon, w34);
    return d * music_scale;
}

fn calc_normal(p: vec3<f32>, t: f32, scene: f32, ptr: vec2<f32>, vel: f32, bass: f32, energy: f32, beat: f32) -> vec3<f32> {
    let e = 0.0045;
    let k1 = vec3<f32>(1.0, -1.0, -1.0);
    let k2 = vec3<f32>(-1.0, -1.0, 1.0);
    let k3 = vec3<f32>(-1.0, 1.0, -1.0);
    let k4 = vec3<f32>(1.0, 1.0, 1.0);
    return normalize(
        k1 * map_sdf(p + k1 * e, t, scene, ptr, vel, bass, energy, beat) +
        k2 * map_sdf(p + k2 * e, t, scene, ptr, vel, bass, energy, beat) +
        k3 * map_sdf(p + k3 * e, t, scene, ptr, vel, bass, energy, beat) +
        k4 * map_sdf(p + k4 * e, t, scene, ptr, vel, bass, energy, beat)
    );
}

fn sample_studio_env(r: vec3<f32>, theme: f32, accent: vec3<f32>, t: f32) -> vec3<f32> {
    let y = r.y * 0.5 + 0.5;
    let strip1 = smoothstep(0.75, 0.97, dot(r, normalize(vec3<f32>(0.65, 0.72, 0.32))));
    let strip2 = smoothstep(0.76, 0.97, dot(r, normalize(vec3<f32>(-0.78, 0.25, 0.55))));
    let rim_band = smoothstep(0.26, 0.0, abs(r.y + sin(r.x * 2.4 + t * 0.28) * 0.16));

    // Dark Obsidian Emerald + Warm Champagne Gold Studio
    let champagne = vec3<f32>(0.96, 0.82, 0.54);
    let dark_env = mix(vec3<f32>(0.016, 0.030, 0.025), vec3<f32>(0.06, 0.14, 0.11), y)
        + vec3<f32>(0.82, 0.96, 0.90) * strip1 * 0.68
        + accent * strip2 * 0.96
        + mix(accent, champagne, 0.42) * rim_band * 0.44;

    // Light Archival Alabaster + Botanical Emerald Ceramic Studio
    let light_env = mix(vec3<f32>(0.78, 0.84, 0.81), vec3<f32>(0.97, 0.98, 0.97), y)
        + vec3<f32>(1.0, 1.0, 1.0) * strip1 * 0.85
        + accent * strip2 * 0.68
        - vec3<f32>(0.24, 0.36, 0.30) * rim_band * 0.48;

    return mix(dark_env, light_env, theme);
}

fn iridescence(fresnel: f32, t: f32, accent: vec3<f32>, theme: f32) -> vec3<f32> {
    let phase = fresnel * 3.8 + t * 0.26;
    // Emerald -> Seafoam Teal -> Champagne Gold harmonic spectrum
    let em = vec3<f32>(0.20, 0.84, 0.60);
    let teal = vec3<f32>(0.18, 0.83, 0.75);
    let gold = vec3<f32>(0.95, 0.80, 0.48);
    let mix1 = mix(em, teal, 0.5 + 0.5 * sin(phase));
    let spectrum = mix(mix1, gold, 0.5 + 0.5 * cos(phase * 0.75 + 1.1));
    let dark_irid = mix(spectrum, accent, 0.42);
    let light_irid = mix(vec3<f32>(0.04, 0.48, 0.34), vec3<f32>(0.12, 0.62, 0.44), 0.5 + 0.5 * sin(phase));
    return mix(dark_irid, light_irid, theme);
}

@fragment
fn fs_main(in: VsOut) -> @location(0) vec4<f32> {
    let t = globals.params0.x;
    let theme = globals.params0.y;
    let aspect = globals.params0.z;
    let scene = globals.params0.w;
    let ptr = globals.params1.xy;
    let vel = globals.accent.w;
    let accent = globals.accent.rgb;
    let bass = globals.audio.x;
    let energy = globals.audio.y;
    let beat = globals.audio.z;

    let p = vec2<f32>((in.uv.x - 0.5) * aspect, in.uv.y - 0.5);
    let ptr_uv = vec2<f32>(ptr.x * 0.5 * aspect, -ptr.y * 0.5);

    // 1. Atmospheric Dual-Theme Backdrop
    let drift1 = vec2<f32>(
        sin(t * 0.14 + scene * 0.7) * 0.28 * aspect + 0.16,
        cos(t * 0.11 - scene * 0.5) * 0.18
    );
    let drift2 = vec2<f32>(
        cos(t * 0.10 + scene * 0.9) * 0.34 * aspect - 0.20,
        sin(t * 0.12 + scene * 0.4) * 0.22 + 0.08
    );

    let glow1 = exp(-dot(p - drift1, p - drift1) * 2.5);
    let glow2 = exp(-dot(p - drift2, p - drift2) * 2.2);
    let ptr_glow = exp(-dot(p - ptr_uv, p - ptr_uv) * 5.0);

    // Deep Charcoal-Emerald Obsidian Void (dark)
    let dark_base = vec3<f32>(0.018, 0.028, 0.024);
    let dark_bg = dark_base
        + accent * glow1 * 0.17
        + vec3<f32>(0.10, 0.08, 0.03) * glow2 * 0.42
        + accent * ptr_glow * 0.12;

    // Warm Archival Paper with Whisper of Sage Mist (light)
    let light_base = vec3<f32>(0.957, 0.953, 0.933);
    let light_bg = mix(
        mix(light_base, vec3<f32>(0.885, 0.942, 0.916), glow1 * 0.42 + ptr_glow * 0.16),
        vec3<f32>(0.944, 0.928, 0.886),
        glow2 * 0.30
    );

    var col = mix(dark_bg, light_bg, theme);

    // 2. Optimized 28-Step Raymarched Liquid Sculpture
    let hero_weight = clamp(1.0 - scene, 0.0, 1.0);
    let proj_weight = clamp(1.0 - abs(scene - 2.0), 0.0, 1.0);
    let contact_weight = clamp(1.0 - abs(scene - 6.0), 0.0, 1.0);

    let x_offset = select(0.0, 0.44 * hero_weight - 0.14 * proj_weight, aspect > 1.05);
    let y_offset = 0.02 * hero_weight - 0.06 * contact_weight;

    let cam_z = 3.55 - hero_weight * 0.36 + proj_weight * 0.25;
    let ro = vec3<f32>(-x_offset + ptr.x * 0.18, -y_offset - ptr.y * 0.14, cam_z);
    let rd = normalize(vec3<f32>(p.x * 1.48, -p.y * 1.48, -1.65));

    let b = dot(ro, rd);
    let c = dot(ro, ro) - 2.25 * 2.25;
    let disc = b * b - c;

    let closest_d = length(ro - rd * max(-b, 0.0));
    let aura = exp(-closest_d * closest_d * 1.55);
    // Vivid beat shockwave ring expanding outward on kicks
    let shock_r = 0.95 + (1.0 - clamp(beat, 0.0, 1.0)) * 0.95;
    let shock_ring = exp(-pow((closest_d - shock_r) * 7.5, 2.0)) * beat * 0.45;
    col += mix(accent * (0.19 + bass * 0.34 + beat * 0.28), vec3<f32>(0.02, 0.42, 0.28) * (bass * 0.14 + beat * 0.12), theme) * aura * (0.58 + hero_weight * 0.42);
    col += mix(vec3<f32>(0.96, 0.82, 0.54), vec3<f32>(0.04, 0.52, 0.36), theme) * shock_ring;

    if (disc > 0.0) {
        let sqrt_d = sqrt(disc);
        var t_ray = max(-b - sqrt_d, 0.05);
        let t_max = min(-b + sqrt_d, 7.6);
        var hit = false;
        var min_d = 10.0;

        for (var i = 0; i < 30; i = i + 1) {
            let pos = ro + rd * t_ray;
            let dist = map_sdf(pos, t, scene, ptr, vel, bass, energy, beat);
            min_d = min(min_d, dist);
            if (dist < 0.0065) {
                hit = true;
                break;
            }
            t_ray += dist * 1.06;
            if (t_ray > t_max) {
                break;
            }
        }

        if (hit) {
            let hit_p = ro + rd * t_ray;
            let n = calc_normal(hit_p, t, scene, ptr, vel, bass, energy, beat);
            let v = -rd;
            let refl = reflect(rd, n);

            let ndotv = clamp(dot(n, v), 0.0, 1.0);
            let fresnel = pow(1.0 - ndotv, 2.45);

            let env_col = sample_studio_env(refl, theme, accent, t);
            let irid = iridescence(fresnel + bass * 0.45 + beat * 0.65, t, accent, theme);

            let disp = 0.022 + abs(vel) * 0.05 + bass * 0.07 + beat * 0.09;
            let env_r = sample_studio_env(normalize(refl + vec3<f32>(disp, 0.0, 0.0)), theme, accent, t).r;
            let env_b = sample_studio_env(normalize(refl - vec3<f32>(disp, 0.0, 0.0)), theme, accent, t).b;
            let disp_env = vec3<f32>(env_r, env_col.g, env_b);

            let ao = clamp(0.45 + 0.55 * ndotv, 0.35, 1.0);
            let key_dir = normalize(vec3<f32>(0.6, 0.8, 0.55));
            let spec = pow(max(dot(refl, key_dir), 0.0), 30.0);

            let dark_surf = mix(vec3<f32>(0.020, 0.036, 0.030), disp_env, 0.72) * ao
                + irid * fresnel * (1.06 + bass * 0.95 + beat * 0.85)
                + vec3<f32>(0.84, 0.98, 0.92) * spec * (0.44 + beat * 0.45);

            let light_surf = mix(vec3<f32>(0.82, 0.88, 0.85), disp_env, 0.70) * (0.68 + 0.32 * ao)
                + irid * fresnel * (0.62 + bass * 0.72 + beat * 0.62)
                - vec3<f32>(0.18, 0.30, 0.24) * pow(1.0 - ndotv, 1.4) * 0.30
                + vec3<f32>(1.0, 1.0, 1.0) * spec * (0.72 + beat * 0.35);

            let surf = mix(dark_surf, light_surf, theme);
            let presence = mix(0.66, 0.95, max(hero_weight, max(proj_weight * 0.85, contact_weight)));
            col = mix(col, surf, presence);
        } else {
            let edge_glow = exp(-min_d * 9.5) * 0.34;
            col += mix(accent, vec3<f32>(0.04, 0.47, 0.34), theme) * edge_glow * mix(0.75, 0.28, theme);
        }
    }

    let rad = length(p * vec2<f32>(0.72, 1.0));
    let vig = smoothstep(1.32, 0.18, rad);
    col = mix(col * mix(0.74, 0.955, theme), col, vig);

    let grain = (hash21(in.clip_pos.xy + fract(t) * 19.0) - 0.5) * mix(0.014, 0.016, theme);
    col = clamp(col + vec3<f32>(grain), vec3<f32>(0.0), vec3<f32>(1.0));

    return vec4<f32>(col, 1.0);
}
