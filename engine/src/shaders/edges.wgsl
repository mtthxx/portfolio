// Neural Filament / Latent Manifold Connection Edge Shader

struct Globals {
    view_proj: mat4x4<f32>,
    params0: vec4<f32>,
    params1: vec4<f32>,
    accent: vec4<f32>,
    audio: vec4<f32>,
};

@group(0) @binding(0)
var<uniform> globals: Globals;

struct VsIn {
    @location(0) pos: vec3<f32>,
    @location(1) color_alpha: vec4<f32>,
};

struct VsOut {
    @builtin(position) clip_pos: vec4<f32>,
    @location(0) color: vec3<f32>,
    @location(1) alpha: f32,
};

@vertex
fn vs_main(in: VsIn) -> VsOut {
    var out: VsOut;
    let clip = globals.view_proj * vec4<f32>(in.pos, 1.0);
    out.clip_pos = clip;
    out.color = in.color_alpha.rgb;
    let depth_fade = clamp(1.12 - max(clip.w, 0.25) * 0.11, 0.08, 1.0);
    out.alpha = in.color_alpha.a * depth_fade;
    return out;
}

@fragment
fn fs_main(in: VsOut) -> @location(0) vec4<f32> {
    return vec4<f32>(in.color, in.alpha);
}
