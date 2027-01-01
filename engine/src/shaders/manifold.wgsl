// Instanced Latent-Space Neural Particle Shader
// Renders soft anti-aliased depth-attenuated bokeh nodes with dual-theme appearance

struct Globals {
    view_proj: mat4x4<f32>,
    // x: time, y: theme_mix (0=dark, 1=light), z: aspect, w: scroll_norm
    params0: vec4<f32>,
    // x: pointer_x, y: pointer_y, z: viewport_w, w: viewport_h
    params1: vec4<f32>,
    // x: accent_r, y: accent_g, z: accent_b, w: intensity
    accent: vec4<f32>,
    // x: bass, y: energy, z: beat_pulse, w: reactivity
    audio: vec4<f32>,
};

@group(0) @binding(0)
var<uniform> globals: Globals;

struct VsIn {
    // Slot 0: static quad corner (-1..1, -1..1)
    @location(0) corner: vec2<f32>,
    // Slot 1 (instance): world xyz + base pixel radius
    @location(1) pos_size: vec4<f32>,
    // Slot 1 (instance): rgb color + alpha/energy
    @location(2) color_alpha: vec4<f32>,
};

struct VsOut {
    @builtin(position) clip_pos: vec4<f32>,
    @location(0) local_uv: vec2<f32>,
    @location(1) color: vec3<f32>,
    @location(2) alpha: f32,
    @location(3) energy: f32,
};

@vertex
fn vs_main(in: VsIn) -> VsOut {
    var out: VsOut;

    let clip_center = globals.view_proj * vec4<f32>(in.pos_size.xyz, 1.0);
    let w = max(clip_center.w, 0.25);

    // Resolution-normalized perspective point size (finer, more delicate dots in light mode)
    let vp_w = max(globals.params1.z, 1.0);
    let vp_h = max(globals.params1.w, 1.0);
    let theme = globals.params0.y;
    let hi_dpi_scale = clamp(min(vp_w, vp_h) / 860.0, 0.85, 2.0);
    let depth_scale = clamp(2.9 / w, 0.34, 2.2);
    let theme_size_scale = mix(0.92, 0.56, theme);
    let px_radius = in.pos_size.w * depth_scale * hi_dpi_scale * theme_size_scale;

    // Convert pixel offset into clip-space delta
    let ndc_offset = vec2<f32>(
        in.corner.x * (px_radius * 2.0) / vp_w,
        in.corner.y * (px_radius * 2.0) / vp_h
    );

    out.clip_pos = vec4<f32>(
        clip_center.xy + ndc_offset * clip_center.w,
        clip_center.z,
        clip_center.w
    );
    out.local_uv = in.corner;
    out.color = in.color_alpha.rgb;

    // Gentle distance fog attenuation
    let depth_fade = clamp(1.18 - w * 0.105, 0.15, 1.0);
    out.alpha = in.color_alpha.a * depth_fade;
    out.energy = clamp(in.pos_size.w / 10.0, 0.0, 1.0);

    return out;
}

@fragment
fn fs_main(in: VsOut) -> @location(0) vec4<f32> {
    let r2 = dot(in.local_uv, in.local_uv);
    if (r2 > 1.0) {
        discard;
    }

    let r = sqrt(r2);
    let theme = globals.params0.y;

    // Dark mode: crisp glowing star core + soft atmospheric bloom halo
    let core_dark = smoothstep(0.42, 0.0, r);
    let halo_dark = exp(-r2 * 4.2) * 0.65;
    let alpha_dark = clamp((core_dark * 0.95 + halo_dark) * in.alpha, 0.0, 1.0);
    let col_dark = mix(in.color, vec3<f32>(0.96, 0.99, 1.0), core_dark * (0.48 + in.energy * 0.25));

    // Light mode: delicate, fine architectural sage/emerald dust that never competes with typography
    let core_light = smoothstep(0.58, 0.16, r);
    let ring_light = exp(-r2 * 5.2) * 0.18;
    let alpha_light = clamp((core_light * 0.56 + ring_light) * in.alpha * 0.72, 0.0, 0.52);
    let col_light = mix(in.color, vec3<f32>(0.08, 0.44, 0.32), 0.38);

    let final_col = mix(col_dark, col_light, theme);
    let final_alpha = mix(alpha_dark, alpha_light, theme);

    return vec4<f32>(final_col, final_alpha);
}
