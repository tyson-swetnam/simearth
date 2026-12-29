// Fine relief: made from noise, carried along by the plates, and averaged into mips.
struct D {
    size: vec4f,              // detail width and height, map width and height
    dither: vec4f,            // xy offset, z seed, w plate count
    rot: array<vec4f, 12>,    // axis and angle
}
@group(0) @binding(0) var<uniform> k: D;
@group(0) @binding(1) var src: texture_2d<f32>;
@group(0) @binding(2) var dst: texture_storage_2d<r32float, write>;
@group(0) @binding(3) var map: texture_2d<u32>;

const PI = 3.14159265;
fn dir_at(p: vec2f) -> vec3f {
    let lon = p.x / k.size.x * 2.0 * PI - PI; let lat = PI * (0.5 - p.y / k.size.y);
    return vec3f(cos(lat) * cos(lon), cos(lat) * sin(lon), sin(lat));
}
fn hash(p: vec3i) -> f32 {
    var n = u32(p.x) * 374761393u + u32(p.y) * 668265263u + u32(p.z) * 2147483647u + u32(k.dither.z) * 3266489917u;
    n = (n ^ (n >> 13u)) * 1274126177u;
    n = (n ^ (n >> 16u)) * 2246822519u;
    return f32((n ^ (n >> 15u)) & 0xffffffu) / 16777215.0;
}
fn noise(p: vec3f) -> f32 {
    let i = vec3i(floor(p)); let f = fract(p);
    let u = f * f * (3.0 - 2.0 * f);
    let a = mix(mix(hash(i), hash(i + vec3i(1, 0, 0)), u.x), mix(hash(i + vec3i(0, 1, 0)), hash(i + vec3i(1, 1, 0)), u.x), u.y);
    let b = mix(mix(hash(i + vec3i(0, 0, 1)), hash(i + vec3i(1, 0, 1)), u.x), mix(hash(i + vec3i(0, 1, 1)), hash(i + vec3i(1, 1, 1)), u.x), u.y);
    return mix(a, b, u.z) * 2.0 - 1.0;
}
// Ridged noise: sharp crests and branching valleys, roughly zero on average.
fn ridges(d: vec3f) -> f32 {
    var p = d * 17.0 + 3.0 * vec3f(noise(d * 5.0), noise(d * 5.0 + 9.0), noise(d * 5.0 + 23.0)) * 0.35;
    var a = 0.62; var s = 0.0; var last = 1.0;
    for (var i = 0; i < 7; i++) {
        let r = 1.0 - abs(noise(p));
        s += (r * r - 0.42) * a * last;
        last = clamp(r * 1.4, 0.2, 1.0);
        p = p * 2.07 + 5.3; a *= 0.56;
    }
    return s;
}

@compute @workgroup_size(8, 8)
fn make(@builtin(global_invocation_id) id: vec3u) {
    if (f32(id.x) >= k.size.x || f32(id.y) >= k.size.y) { return; }
    textureStore(dst, id.xy, vec4f(ridges(dir_at(vec2f(id.xy) + 0.5)), 0.0, 0.0, 0.0));
}

@compute @workgroup_size(8, 8)
fn carry(@builtin(global_invocation_id) id: vec3u) {
    if (f32(id.x) >= k.size.x || f32(id.y) >= k.size.y) { return; }
    let cell = vec2u(vec2f(id.xy) / k.size.xy * k.size.zw);
    let m = textureLoad(map, cell, 0).x;
    let d = dir_at(vec2f(id.xy) + 0.5);
    if ((m & 128u) != 0u) {
        // New sea floor starts almost smooth.
        textureStore(dst, id.xy, vec4f(ridges(d) * 0.35, 0.0, 0.0, 0.0));
        return;
    }
    let r = k.rot[min(m & 127u, 11u)];
    let s = sin(-r.w); let c = cos(-r.w);
    let q = d * c + cross(r.xyz, d) * s + r.xyz * dot(r.xyz, d) * (1.0 - c);
    let p = vec2f(atan2(q.y, q.x) / (2.0 * PI) + 0.5, 0.5 - asin(clamp(q.z, -1.0, 1.0)) / PI) * k.size.xy + k.dither.xy;
    let w = i32(k.size.x); let x = i32(floor(p.x));
    let at = vec2i(((x % w) + w) % w, clamp(i32(floor(p.y)), 0, i32(k.size.y) - 1));
    textureStore(dst, id.xy, vec4f(textureLoad(src, at, 0).x, 0.0, 0.0, 0.0));
}

@compute @workgroup_size(8, 8)
fn shrink(@builtin(global_invocation_id) id: vec3u) {
    let size = textureDimensions(dst);
    if (id.x >= size.x || id.y >= size.y) { return; }
    let p = id.xy * 2u;
    let v = textureLoad(src, p, 0).x + textureLoad(src, p + vec2u(1, 0), 0).x + textureLoad(src, p + vec2u(0, 1), 0).x + textureLoad(src, p + vec2u(1, 1), 0).x;
    textureStore(dst, id.xy, vec4f(v * 0.25, 0.0, 0.0, 0.0));
}
