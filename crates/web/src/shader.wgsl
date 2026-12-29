// The planet, its sky and its streamlines. Projection formulas mirror proj.rs.

struct U {
    vp: mat4x4f,
    inv: mat4x4f,
    eye: vec4f,       // xyz, time in seconds
    center: vec4f,    // lon0, lat0, sin lat0, cos lat0
    proj: vec4f,      // from, to, eased t, globeness
    win: vec4f,       // half-span of longitude, south edge, north edge, height exaggeration
    sun: vec4f,       // direction in the planet's frame, how dark night gets
    grid: vec4f,      // sim width and height, detail width and height
    opts: vec4f,      // overlay opacity, overlay nearest, graticule, clouds
    opts2: vec4f,     // detail is metres (1) or unit noise (0), petal world, radians per pixel, mip count
    air: vec4f,       // sky colour, density
    env: vec4f,       // dust, magma, dissolved iron, steam
    ring: vec4f,      // normal in view space, amount
    sel: vec4f,       // brush centre direction, radius
    screen: vec4f,    // width, height, pixel ratio, moon count
    misc: vec4f,      // points per streamline, rusty dust, leading age, lamps on the moons
    moons: array<vec4f, 4>, // view space position, radius
}
@group(0) @binding(0) var<uniform> k: U;
@group(0) @binding(1) var smp: sampler;
@group(0) @binding(2) var ground: texture_2d<f32>;
@group(0) @binding(3) var skin: texture_2d<f32>;
@group(0) @binding(4) var overlay: texture_2d<f32>;
@group(0) @binding(5) var detail: texture_2d<f32>;
@group(0) @binding(6) var works: texture_2d<f32>;
@group(1) @binding(0) var<storage, read> trail: array<vec4f>;

const PI = 3.14159265;

// ---------- noise ----------
fn hash3(p: vec3f) -> f32 {
    var q = fract(p * vec3f(0.1031, 0.1030, 0.0973));
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
}
fn noise(p: vec3f) -> f32 {
    let i = floor(p);
    let f = fract(p);
    let u = f * f * (3.0 - 2.0 * f);
    let a = mix(mix(hash3(i), hash3(i + vec3f(1, 0, 0)), u.x), mix(hash3(i + vec3f(0, 1, 0)), hash3(i + vec3f(1, 1, 0)), u.x), u.y);
    let b = mix(mix(hash3(i + vec3f(0, 0, 1)), hash3(i + vec3f(1, 0, 1)), u.x), mix(hash3(i + vec3f(0, 1, 1)), hash3(i + vec3f(1, 1, 1)), u.x), u.y);
    return mix(a, b, u.z);
}
fn fbm(p0: vec3f, oct: i32) -> f32 {
    var p = p0; var a = 0.5; var s = 0.0;
    for (var i = 0; i < oct; i++) { s += a * noise(p); p = p * 2.03 + 11.7; a *= 0.5; }
    return s;
}

// ---------- farmland ----------
// One lattice of fields. `z` is the size of a field in radians.
fn fields(lat: f32, lon: f32, z: f32, wet: f32, seed: f32) -> vec4f {
    // Survey lines run true north, so each belt of ten rows is squared to its own latitude.
    let row = floor(lat / z);
    let belt = (floor(row / 10.0) + 0.5) * 10.0 * z;
    let q = vec2f(lon * cos(belt) / z, lat / z);
    // Holdings are of different widths: two or three fields in some, one in others.
    let big = floor(q / vec2f(2.0, 2.0));
    let whole = step(0.62, hash3(vec3f(big, seed + 5.0)));
    let wide = mix(vec2f(1.0), vec2f(2.0), whole);
    let id = floor(q / wide); let f = fract(q / wide) - 0.5;
    let h = hash3(vec3f(id, seed + whole * 17.0));
    var col = mix(vec3f(0.13, 0.26, 0.06), vec3f(0.24, 0.36, 0.09), fract(h * 7.0));
    col = select(col, vec3f(0.56, 0.45, 0.17), h > 0.45);   // ripe
    col = select(col, vec3f(0.36, 0.25, 0.15), h > 0.70);   // turned
    col = select(col, vec3f(0.62, 0.60, 0.16), h > 0.90);   // in flower
    // In dry country the water comes round on an arm, and the fields are circles.
    let ring = 1.0 - smoothstep(0.42, 0.46, length(f));
    let round_ = mix(vec3f(0.50, 0.40, 0.26), mix(vec3f(0.10, 0.27, 0.07), vec3f(0.33, 0.37, 0.12), fract(h * 5.0)), ring * step(0.18, fract(h * 11.0)));
    col = mix(round_, col, wet);
    let edge = max(abs(f.x), abs(f.y));
    return vec4f(mix(col, col * 0.55, smoothstep(0.455, 0.49, edge) * wet), 1.0);
}
// Hand-worked land is a warm bloom on the green. Machines square it off until it shows from orbit.
fn farmland(base: vec3f, d: vec3f, lat: f32, rel: f32, lon: f32, foot: f32, made: vec4f, rain: f32, t: f32, grain: f32) -> vec3f {
    if (made.x < 0.03) { return base; }
    let share = smoothstep(0.32, 0.72, made.x + (fbm(d * 42.0, 4) - 0.47) * 0.75) * smoothstep(-4.0, 4.0, t);
    if (share < 0.004) { return base; }
    let wet = smoothstep(330.0, 620.0, rain + (grain - 0.45) * 260.0);
    let hand = mix(base, mix(vec3f(0.46, 0.40, 0.22), vec3f(0.33, 0.38, 0.14), wet), 0.45);
    // Never finer than a few pixels: from far off a patch stands for a county, from near by for a farm.
    let want = log2(clamp(foot * 7.0, 0.0022, 0.03));
    let lo = floor(want); let mixing = smoothstep(0.25, 0.75, want - lo);
    let a = fields(lat, lon, exp2(lo), wet, 1.0).rgb;
    let b = fields(lat, lon, exp2(lo + 1.0), wet, 1.0).rgb;
    let plots = mix(a, b, mixing);
    return mix(base, mix(hand, plots, made.w * 0.92), share * mix(0.55, 0.88, made.w));
}

// ---------- projections ----------
fn mollweide_angle(lat: f32) -> f32 {
    let goal = PI * sin(lat);
    var t = lat * 0.85;
    if (abs(lat) > 1.3) { t = sign(lat) * (PI / 2.0 - min(pow(max(0.75 * PI * (1.0 - abs(sin(lat))), 0.0), 1.0 / 3.0), 0.6)); }
    for (var i = 0; i < 6; i++) {
        let d = 2.0 + 2.0 * cos(2.0 * t);
        if (d > 1e-4) { t -= clamp((2.0 * t + sin(2.0 * t) - goal) / d, -0.5, 0.5); }
    }
    return clamp(t, -PI / 2.0, PI / 2.0);
}
fn flat_map(kind: i32, x: f32, lat: f32) -> vec2f {
    switch kind {
        case 1: { return vec2f(x, lat); }
        case 2: {
            let m = sqrt(3.0) / 2.0;
            let l = asin(clamp(m * sin(lat), -1.0, 1.0));
            let l2 = l * l; let l6 = l2 * l2 * l2;
            return vec2f(x * cos(l) / (m * (1.340264 - 0.243318 * l2 + l6 * (0.006251 + 0.034164 * l2))),
                l * (1.340264 - 0.081106 * l2 + l6 * (0.000893 + 0.003796 * l2)));
        }
        case 3: {
            let t = mollweide_angle(lat);
            return vec2f(2.0 * sqrt(2.0) / PI * x * cos(t), sqrt(2.0) * sin(t));
        }
        default: {
            let a = acos(clamp(cos(lat) * cos(x / 2.0), -1.0, 1.0));
            let s = select(sin(a) / a, 1.0, a < 1e-4);
            return vec2f(0.5 * (x * 2.0 / PI + 2.0 * cos(lat) * sin(x / 2.0) / s), 0.5 * (lat + sin(lat) / s));
        }
    }
}
fn dir_of(lon: f32, lat: f32) -> vec3f { return vec3f(cos(lat) * cos(lon), cos(lat) * sin(lon), sin(lat)); }
fn to_view(d: vec3f) -> vec3f {
    let sl = sin(k.center.x); let cl = cos(k.center.x);
    let o = d.x * cl + d.y * sl;
    return vec3f(-d.x * sl + d.y * cl, k.center.w * d.z - k.center.z * o, k.center.z * d.z + k.center.w * o);
}
struct Placed { p: vec3f, n: vec3f, clip: f32 }
fn place(kind: i32, v: vec3f, x: f32, lat: f32) -> Placed {
    let up = vec3f(0.0, 0.0, 1.0);
    if (kind == 0) { return Placed(vec3f(v.xy, v.z - 1.0), v, 1.0); }
    if (kind == 5) {
        let l = length(v.xy);
        let c = atan2(l, v.z);
        return Placed(vec3f(v.xy * select(c / max(l, 1e-6), 1.0, l < 1e-5), 0.0), up, v.z + 0.9995);
    }
    if (kind == 6) { return Placed(vec3f(v.xy * 2.0 / max(1.0 + v.z, 0.2), 0.0), up, v.z + 0.55); }
    let o = flat_map(kind, 0.0, k.center.y);
    return Placed(vec3f(flat_map(kind, x, lat) - o, 0.0), up, 1.0);
}
fn project(d: vec3f, x: f32, lat: f32) -> Placed {
    let v = to_view(d);
    let b = place(i32(k.proj.y), v, x, lat);
    if (k.proj.z >= 1.0) { return b; }
    let a = place(i32(k.proj.x), v, x, lat);
    return Placed(mix(a.p, b.p, k.proj.z), normalize(mix(a.n, b.n, k.proj.z)), mix(a.clip, b.clip, k.proj.z));
}

// ---------- ground ----------
fn uv_of(d: vec3f) -> vec2f {
    return vec2f(atan2(d.y, d.x) / (2.0 * PI) + 0.5, 0.5 - asin(clamp(d.z, -1.0, 1.0)) / PI);
}
// Cubic B-spline from four bilinear taps: smooth slopes out of a coarse grid.
fn smooth_ground(uv: vec2f) -> vec4f {
    let size = k.grid.xy;
    let p = uv * size - 0.5;
    let f = fract(p); let i = floor(p);
    let w0 = (1.0 - f) * (1.0 - f) * (1.0 - f) / 6.0;
    let w1 = (4.0 - 6.0 * f * f + 3.0 * f * f * f) / 6.0;
    let w3 = f * f * f / 6.0;
    let w2 = 1.0 - w0 - w1 - w3;
    let g0 = w0 + w1; let g1 = w2 + w3;
    let h0 = (i - 0.5 + w1 / g0) / size;
    let h1 = (i + 1.5 + w3 / g1) / size;
    return g0.y * (g0.x * textureSampleLevel(ground, smp, vec2f(h0.x, h0.y), 0.0) + g1.x * textureSampleLevel(ground, smp, vec2f(h1.x, h0.y), 0.0))
        + g1.y * (g0.x * textureSampleLevel(ground, smp, vec2f(h0.x, h1.y), 0.0) + g1.x * textureSampleLevel(ground, smp, vec2f(h1.x, h1.y), 0.0));
}
fn detail_at(uv: vec2f, level: i32) -> f32 {
    let size = vec2i(textureDimensions(detail, level));
    let p = uv * vec2f(size) - 0.5;
    let i = vec2i(floor(p)); let f = fract(p);
    let x0 = (i.x + size.x) % size.x; let x1 = (i.x + 1 + size.x) % size.x;
    let y0 = clamp(i.y, 0, size.y - 1); let y1 = clamp(i.y + 1, 0, size.y - 1);
    return mix(mix(textureLoad(detail, vec2i(x0, y0), level).x, textureLoad(detail, vec2i(x1, y0), level).x, f.x),
        mix(textureLoad(detail, vec2i(x0, y1), level).x, textureLoad(detail, vec2i(x1, y1), level).x, f.x), f.y);
}
// Fine relief on top of the simulated height: measured metres, or noise scaled by how rugged the place is.
fn relief(uv: vec2f, h: f32, level: i32) -> f32 {
    let d = detail_at(uv, level);
    if (k.opts2.x > 0.5) { return h + d; }
    let rough = select(110.0 + 0.10 * min(-h, 4000.0) * 0.6, 130.0 + 0.42 * h, h > 0.0);
    return h + d * rough;
}

struct V { @builtin(position) pos: vec4f, @location(0) d: vec3f, @location(1) clip: f32, @location(2) n: vec3f, @location(3) p: vec3f }

@vertex
fn vs(@location(0) uv: vec2f) -> V {
    var x = (uv.x * 2.0 - 1.0) * k.win.x;
    var lat = mix(k.win.y, k.win.z, uv.y);
    var d = dir_of(k.center.x + x, lat);
    if (k.win.x < 0.0) {
        // Round maps use a mesh in rings about the centre, so no triangle spans the antipode.
        let r = -k.win.x * uv.y; let a = uv.x * 2.0 * PI;
        let q = vec3f(sin(r) * cos(a), sin(r) * sin(a), cos(r));
        let sl = sin(k.center.x); let cl = cos(k.center.x);
        d = vec3f(-sl, cl, 0.0) * q.x + vec3f(-cl * k.center.z, -sl * k.center.z, k.center.w) * q.y + vec3f(cl * k.center.w, sl * k.center.w, k.center.z) * q.z;
        lat = asin(clamp(d.z, -1.0, 1.0));
        x = atan2(dot(d.xy, vec2f(-sl, cl)), dot(d.xy, vec2f(cl, sl)));
    }
    let t = uv_of(d);
    let r = project(d, x, lat);
    let h = max(relief(t, textureSampleLevel(ground, smp, t, 0.0).x, i32(min(k.opts2.w - 1.0, 2.0))), 0.0);
    let p = r.p + r.n * h * k.win.w;
    return V(k.vp * vec4f(p, 1.0), d, r.clip, r.n, p);
}

fn bare_ground(t: f32, rain: f32, h: f32, n: f32) -> vec3f {
    let sand = mix(vec3f(0.74, 0.52, 0.28), vec3f(0.60, 0.35, 0.17), n);
    let rock = mix(vec3f(0.33, 0.28, 0.24), vec3f(0.43, 0.37, 0.31), n);
    let dry = 1.0 - smoothstep(120.0, 700.0, rain);
    var c = mix(rock, sand, dry * smoothstep(-4.0, 14.0, t));
    // Under a thin dry sky nothing washes the iron oxide dust away.
    c = mix(c, mix(vec3f(0.58, 0.27, 0.13), vec3f(0.36, 0.16, 0.09), n), k.misc.y * dry * 0.85);
    return mix(c, vec3f(0.46, 0.42, 0.39), (1.0 - k.misc.y) * smoothstep(1800.0, 4200.0, h) * 0.7);
}
fn plants(t: f32, rain: f32) -> vec3f {
    let cold = smoothstep(9.0, -4.0, t);
    let wet = smoothstep(350.0, 1700.0, rain);
    let grass = vec3f(0.50, 0.53, 0.24);
    let forest = mix(vec3f(0.20, 0.36, 0.14), vec3f(0.06, 0.24, 0.10), smoothstep(16.0, 25.0, t));
    let taiga = mix(vec3f(0.42, 0.44, 0.30), vec3f(0.13, 0.26, 0.19), smoothstep(250.0, 700.0, rain));
    return mix(mix(grass, forest, wet), taiga, cold);
}
// Leaves of the other hand, built around a violet pigment.
fn mirrored(c: vec3f) -> vec3f { return vec3f(0.03, 0.01, 0.04) + c.grb * vec3f(0.55, 0.40, 0.85); }
fn deep(h: f32) -> vec3f {
    let x = clamp(-h / 5500.0, 0.0, 1.0);
    let c = mix(vec3f(0.10, 0.36, 0.44), vec3f(0.035, 0.15, 0.30), smoothstep(0.0, 0.10, x));
    // Iron-rich, airless seas would have looked green.
    return mix(mix(c, vec3f(0.012, 0.05, 0.13), smoothstep(0.08, 1.0, x)), vec3f(0.07, 0.23, 0.17), k.env.z * 0.6);
}
fn line_at(v: f32, step_: f32, width: f32) -> f32 {
    let x = v / step_;
    let w = fwidth(x);
    let d = abs(fract(x - 0.5) - 0.5);
    // Where the derivative breaks (the seam, the poles) draw nothing.
    return (1.0 - smoothstep(width * w * 0.5, width * w * 0.5 + w, d)) * (1.0 - smoothstep(0.12, 0.3, w));
}

@fragment
fn fs(v: V) -> @location(0) vec4f {
    let d = normalize(v.d);
    let uv = uv_of(d);
    let lon = atan2(d.y, d.x); let lat = asin(clamp(d.z, -1.0, 1.0));
    // Measured from the centre meridian, so the wrap-around falls on the map's own edge.
    let rel = atan2(-d.x * sin(k.center.x) + d.y * cos(k.center.x), d.x * cos(k.center.x) + d.y * sin(k.center.x));
    let foot = max(length(fwidth(d)), 1e-6) * 0.7;
    let fine = k.opts2.z * 30.0;
    let step_ = select(select(select(PI / 6.0, PI / 12.0, fine < 0.16), PI / 36.0, fine < 0.06), PI / 180.0, fine < 0.012);
    let gx = line_at(rel + k.center.x, step_, k.screen.z) * smoothstep(0.02, 0.12, cos(lat));
    let gy = line_at(lat, step_, k.screen.z);
    let equator = 1.0 - smoothstep(0.6, 1.8, abs(lat) / max(fwidth(lat), 1e-6));
    if (v.clip < 0.0) { discard; }
    // While a round map unrolls, a triangle holding the antipode is smeared over the disc.
    if (k.win.x > 0.0 && max(k.proj.x, k.proj.y) > 4.5 && distance(project(d, rel, lat).p.xy, v.p.xy) > 0.1) { discard; }

    let level = i32(clamp(round(log2(foot * k.grid.z / (2.0 * PI))), 0.0, k.opts2.w - 1.0));
    let g = smooth_ground(uv);
    let s = textureSampleLevel(skin, smp, uv, 0.0);
    let h = relief(uv, g.x, level);
    // Slope from central differences on the full-detail height.
    let e = max(foot, 2.0 * PI / k.grid.z * f32(1 << u32(level)));
    let eu = e / (2.0 * PI) / max(cos(lat), 0.05); let ev = e / PI;
    let hx = relief(uv + vec2f(eu, 0.0), smooth_ground(uv + vec2f(eu, 0.0)).x, level) - relief(uv - vec2f(eu, 0.0), smooth_ground(uv - vec2f(eu, 0.0)).x, level);
    let hy = relief(uv - vec2f(0.0, ev), smooth_ground(uv - vec2f(0.0, ev)).x, level) - relief(uv + vec2f(0.0, ev), smooth_ground(uv + vec2f(0.0, ev)).x, level);
    let sea = h < 0.0;
    let steep = select(1.0, 0.35, sea) * 11.0 * pow(clamp(e / 0.012, 0.05, 1.6), 0.45) / 6.371e6 / (2.0 * e);
    let slope = vec2f(hx, hy) * steep;
    let n = normalize(vec3f(-slope, 1.0));

    let grain = fbm(d * 190.0, 3);
    let t = g.y - select(0.0, (h - max(g.x, 0.0)) * 0.0045, !sea);
    let rain = g.z; let green = clamp(abs(g.w), 0.0, 1.0);
    // Plant cover below zero is mirror-handed; at sea it is mirror plankton.
    var c: vec3f;
    var gloss = 0.0;
    let icy = smoothstep(0.12, 0.45, s.y + (grain - 0.45) * 0.25);
    if (sea) {
        c = deep(h);
        gloss = 1.0;
        let shore = smoothstep(-60.0, 0.0, h);
        c = mix(c, vec3f(0.22, 0.52, 0.54), shore * 0.35);
        c = mix(c, vec3f(0.30, 0.13, 0.36), green * (0.45 + 0.35 * grain) * f32(k.opts2.y < 0.5));
        let pack = smoothstep(-2.5, -6.5, g.y + (grain - 0.45) * 6.0);
        c = mix(c, vec3f(0.80, 0.87, 0.91), pack);
        gloss *= 1.0 - pack;
    } else {
        c = bare_ground(t, rain, h, grain);
        if (k.opts2.y > 0.5) {
            // Petalworld: rain carries the pale share of the blooms instead.
            let bloom = green * smoothstep(0.2, 0.55, green + (fbm(d * 420.0, 3) - 0.45) * 1.2);
            let pale = clamp(rain / max(green, 0.01), 0.0, 1.0);
            c = mix(vec3f(0.42, 0.42, 0.43), mix(vec3f(0.20, 0.05, 0.22), vec3f(0.95, 0.88, 0.80), smoothstep(0.3, 0.7, pale + (grain - 0.45) * 0.5)), bloom);
        } else {
            let leaf = plants(t, rain);
            c = mix(c, select(leaf, mirrored(leaf), g.w < 0.0) * (0.82 + 0.4 * grain), smoothstep(0.02, 0.75, green + (grain - 0.45) * 0.25));
            let snow = smoothstep(-3.0, -9.0, t + (grain - 0.45) * 5.0 + length(slope) * 2.0) * smoothstep(5.0, 60.0, rain);
            c = mix(c, vec3f(0.90, 0.93, 0.96), max(snow, icy));
        }
    }
    // What people have made of the land. Fields first, then the city spreading over them.
    let made = textureSampleLevel(works, smp, uv, 0.0);
    var sprawl = 0.0;
    var street = 0.0;
    if (!sea && k.opts2.y < 0.5) {
        c = farmland(c, d, lat, rel, uv.x * 2.0 * PI, foot, made, rain, t, grain);
    }
    if (!sea && made.y > 0.02) {
        let ragged = made.y + (fbm(d * 260.0, 4) - 0.47) * 0.75;
        sprawl = smoothstep(0.30, 0.62, ragged);
        // Blocks and arteries, coarser from farther off, and parks between.
        let z = exp2(floor(log2(max(foot * 5.0, 0.0006))));
        // Squared to the latitude of its own belt, or the avenues would lean.
        let q = vec2f(uv.x * 2.0 * PI * cos((floor(lat / z / 8.0) + 0.5) * 8.0 * z), lat) / z;
        let e2 = abs(fract(q) - 0.5);
        street = smoothstep(0.36, 0.47, max(e2.x, e2.y));
        let block = hash3(vec3f(floor(q), 3.0));
        var town = mix(vec3f(0.27, 0.26, 0.26), vec3f(0.46, 0.44, 0.42), block);
        town = mix(town, vec3f(0.14, 0.20, 0.11), step(0.88, block));
        town = mix(town, vec3f(0.17, 0.17, 0.18), street * 0.7);
        c = mix(c, town, sprawl * (0.72 + 0.2 * made.y));
    }
    let ground = c;

    // Light. Local axes: x east, y north, z up.
    let east = normalize(vec3f(-d.y, d.x, 0.0) + vec3f(1e-6, 0.0, 0.0));
    let north = cross(d, east);
    let ls = vec3f(dot(k.sun.xyz, east), dot(k.sun.xyz, north), dot(k.sun.xyz, d));
    let map_light = normalize(vec3f(-0.55, 0.55, 0.75));
    let day = smoothstep(-0.12, 0.22, ls.z);
    let relief_light = clamp(dot(n, map_light) / map_light.z, 0.25, 1.7);
    let sunlit = clamp(mix(ls.z, dot(n, ls), 0.85) * 1.35 + 0.10, 0.0, 1.6);
    let glare = k.sun.w;
    var light = mix(relief_light, sunlit * (0.55 + 0.45 * relief_light), glare);
    light = light * (1.0 - 0.55 * min(k.env.x, 1.0));

    let cat = select(vec4f(textureSampleLevel(overlay, smp, uv, 0.0)), textureLoad(overlay, vec2i(clamp(uv * k.grid.xy, vec2f(0.0), k.grid.xy - 1.0)), 0), k.opts.y > 0.5);
    let over = cat.a * k.opts.x;
    let shown = cat.rgb / max(cat.a, 0.01);
    c = mix(c, shown * shown, over); // overlay colours arrive in sRGB
    if (k.opts.y > 0.5 && k.opts.x > 0.0) {
        // Outline classes so neighbours that look alike stay apart.
        let px = 1.0 / k.grid.xy;
        let a = textureLoad(overlay, vec2i(clamp(fract(uv + vec2f(foot / (2.0 * PI) * 0.8, 0.0)) * k.grid.xy, vec2f(0.0), k.grid.xy - 1.0)), 0);
        let b = textureLoad(overlay, vec2i(clamp((uv + vec2f(0.0, foot / PI * 0.8)) * k.grid.xy, vec2f(0.0), k.grid.xy - 1.0)), 0);
        c *= 1.0 - 0.45 * k.opts.x * step(0.02, distance(a, cat) + distance(b, cat)) * step(0.001, px.x);
    }
    // Overlays must stay readable, so they are lit more evenly.
    c *= mix(light, 0.62 + 0.38 * light, over);
    // Enough moonlight to tell land from sea on the night side.
    c += ground * vec3f(0.13, 0.19, 0.34) * clamp(relief_light, 0.6, 1.3) * (1.0 - day) * glare * (1.0 - over);

    if (gloss > 0.0 && over < 0.5) {
        let to_eye = normalize(k.eye.xyz - v.p);
        let sv = normalize(to_view(k.sun.xyz));
        let half_ = normalize(sv + to_eye);
        c += vec3f(1.0, 0.9, 0.75) * pow(max(dot(half_, normalize(v.n)), 0.0), 90.0) * 0.45 * gloss * glare * day * (1.0 - s.x);
    }
    // Young lava is black. It glows only in its cracks while fresh, and all over when a world is molten.
    let crust = smoothstep(0.12, 0.6, s.w + (grain - 0.45) * 0.4) * (1.0 - k.env.y) * select(1.0, 0.25, sea);
    c = mix(c, vec3f(0.035, 0.030, 0.032) * (0.7 + grain) * light, crust * 0.8 * (1.0 - over));
    let hot = max(0.62 * max(s.w - 0.34, 0.0), k.env.y);
    if (hot > 0.01) {
        let crack = abs(fbm(d * 26.0 + k.eye.w * 0.004, 4) * 2.0 - 0.95);
        let fine_ = abs(fbm(d * 90.0 - k.eye.w * 0.006, 3) * 2.0 - 0.9);
        let glow = (smoothstep(mix(0.075, 0.24, step(0.02, k.env.y)) * hot + 0.012, 0.0, min(crack, fine_ + 0.05)) + 0.16 * hot * hot * step(0.02, k.env.y)) * smoothstep(0.02, 0.3, hot);
        c = mix(c, vec3f(0.07, 0.05, 0.05) * light, smoothstep(0.2, 0.7, k.env.y));
        c += vec3f(2.6, 0.62, 0.10) * glow * (1.0 - 0.7 * over);
    }
    // City lights after dark.
    let dark = (1.0 - day) * glare;
    // Hearths at first, dim and red; then villages of electric light between the towns, which are drawn
    // over this as shapes with lights of their own. Sea peoples glow through the water.
    let electric = smoothstep(4.8, 6.0, k.misc.z);
    let lamp = mix(vec3f(0.95, 0.40, 0.12) * 0.55, vec3f(1.0, 0.70, 0.36) * 1.5, electric);
    let speck = smoothstep(mix(0.64, 0.60, electric), 0.84, fbm(d * 760.0, 3) + s.z * 0.17);
    c += lamp * s.z * dark * speck * select(1.0, 0.45, sea) * smoothstep(0.9, 1.4, k.misc.z);
    // A megalopolis is one sheet of light, brightest along its streets and toward its heart.
    if (sprawl * electric * dark > 0.003) {
        c += vec3f(1.0, 0.74, 0.40) * sprawl * electric * dark * (0.16 + 0.75 * made.y * made.y) * (0.45 + 0.9 * street + 0.7 * smoothstep(0.5, 0.72, fbm(d * 1500.0, 2)));
    }
    c += vec3f(1.0, 0.60, 0.25) * 0.30 * smoothstep(0.15, 1.0, made.y) * electric * dark;

    // Clouds and their shadows, drawn from the simulated cover.
    if (k.opts.w > 0.0 && over < 0.99) {
        let drift = vec3f(k.eye.w * 0.0021, k.eye.w * 0.0012, 0.0);
        let wisp = fbm(d * 7.0 + drift + 2.2 * vec3f(fbm(d * 4.0 - drift, 3), fbm(d * 4.0 + 7.0, 3), 0.0), 5);
        let cover = clamp(s.x + k.env.w * 0.6, 0.0, 1.0);
        let cl = smoothstep(0.62 - 0.36 * cover, 0.92 - 0.34 * cover, wisp + (grain - 0.45) * 0.10) * k.opts.w * (1.0 - 0.8 * over) * (1.0 - 0.65 * min(k.env.y * 1.5, 1.0));
        c = mix(c, vec3f(0.94, 0.95, 0.97) * mix(1.0, clamp(ls.z * 1.5 + 0.12, 0.02, 1.1), glare), cl * 0.82);
    }
    // Air: haze builds toward the limb of the globe.
    let view_n = max(dot(normalize(v.n), normalize(k.eye.xyz - v.p)), 0.0);
    let rim = pow(1.0 - view_n, 2.6) * k.proj.w;
    c = mix(c, k.air.rgb * (0.25 + 0.9 * day), clamp(rim * k.air.w, 0.0, 0.92));
    c = mix(c, k.air.rgb * 0.8, clamp((k.air.w - 1.0) * 0.10, 0.0, 0.75) * (1.0 - over));

    if (k.opts.z > 0.0) {
        let grat = clamp(max(gx, gy) * 0.26 + equator * 0.25, 0.0, 0.5) * k.opts.z * (1.0 - 0.72 * dark);
        c = mix(c, vec3f(0.93, 0.90, 0.80), grat);
    }
    if (k.sel.w > 0.0) {
        let a = acos(clamp(dot(d, k.sel.xyz), -1.0, 1.0));
        c = mix(c, vec3f(1.0, 0.86, 0.45), (1.0 - smoothstep(foot * 0.9, foot * 2.2, abs(a - k.sel.w))) * 0.9);
    }
    c = c / (1.0 + max(max(c.r, max(c.g, c.b)) - 0.85, 0.0));
    return vec4f(sqrt(max(c, vec3f(0.0))), 1.0);
}

// ---------- sky ----------
struct S { @builtin(position) pos: vec4f, @location(0) ndc: vec2f }
@vertex
fn sky_vs(@builtin(vertex_index) i: u32) -> S {
    let p = vec2f(f32((i << 1u) & 2u), f32(i & 2u)) * 2.0 - 1.0;
    return S(vec4f(p, 1.0, 1.0), p);
}
fn ray(ndc: vec2f) -> vec3f {
    let a = k.inv * vec4f(ndc, 1.0, 1.0);
    return normalize(a.xyz / a.w - k.eye.xyz);
}
fn sphere(o: vec3f, r: vec3f, c: vec3f, rad: f32) -> f32 {
    let p = o - c; let b = dot(p, r); let q = b * b - dot(p, p) + rad * rad;
    if (q < 0.0) { return -1.0; }
    return -b - sqrt(q);
}
fn moon_color(i: i32, hit: vec3f) -> vec3f {
    let m = k.moons[i];
    let n = (hit - m.xyz) / m.w;
    let sv = normalize(to_view(k.sun.xyz));
    let seas = smoothstep(0.42, 0.58, fbm(n * 1.9 + f32(i) * 9.0, 4));
    let pits = fbm(n * 14.0 + f32(i), 3);
    let c = mix(vec3f(0.36, 0.35, 0.34), vec3f(0.70, 0.67, 0.62), seas) * (0.7 + 0.6 * pits);
    let day = max(dot(n, sv), 0.0);
    // Once there are lamps up there, they show on the dark side, in a few clusters.
    let spot = smoothstep(0.60, 0.72, fbm(n * 5.0 + f32(i) * 3.0, 3)) * smoothstep(0.5, 0.75, fbm(n * 34.0, 3) + 0.08);
    return c * (0.05 + 1.1 * day) + vec3f(1.0, 0.82, 0.5) * spot * 2.4 * k.misc.w * (1.0 - smoothstep(0.0, 0.12, day));
}
fn ring_at(r: vec3f, far: bool) -> vec4f {
    let amt = k.ring.w;
    let c = vec3f(0.0, 0.0, -1.0);
    let den = dot(r, k.ring.xyz);
    if (amt < 0.004 || abs(den) < 1e-4) { return vec4f(0.0); }
    let t = dot(c - k.eye.xyz, k.ring.xyz) / den;
    let p = k.eye.xyz + r * t;
    let q = length(p - c);
    if (t < 0.0 || q < 1.35 || q > 2.6) { return vec4f(0.0); }
    let hit = sphere(k.eye.xyz, r, c, 1.0);
    if ((hit > 0.0 && hit < t) != far && hit > 0.0) { return vec4f(0.0); }
    let bands = 0.35 + 0.65 * noise(vec3f(q * 46.0, 3.0, 1.0)) * (0.5 + 0.5 * noise(vec3f(q * 13.0, 8.0, 2.0)));
    return vec4f(vec3f(0.78, 0.68, 0.54), clamp(amt * 1.4, 0.0, 0.85) * bands * smoothstep(1.35, 1.45, q) * smoothstep(2.6, 2.3, q));
}

@fragment
fn sky_fs(v: S) -> @location(0) vec4f {
    let r = ray(v.ndc);
    // Stars are fixed to the sky the planet turns under.
    let sl = sin(k.center.x); let cl = cos(k.center.x);
    let q = vec3f(-r.x * sl, 0.0, 0.0) + vec3f(0.0, r.x * cl, 0.0) + vec3f(cl, sl, 0.0) * (r.z * k.center.w - r.y * k.center.z) + vec3f(0.0, 0.0, 1.0) * (r.y * k.center.w + r.z * k.center.z);
    var c = mix(vec3f(0.0040, 0.0055, 0.0095), vec3f(0.0060, 0.0070, 0.0120), v.ndc.y * 0.5 + 0.5);
    let g = k.proj.w;
    if (g > 0.01) {
        let cell = floor(q * 150.0);
        let star = hash3(cell + 7.0);
        let at = (vec3f(hash3(cell), hash3(cell + 31.0), hash3(cell + 57.0)) - 0.5) * 0.5 + 0.5;
        let near = length(fract(q * 150.0) - at);
        c += vec3f(1.0, 0.95, 0.88) * step(0.988, star) * smoothstep(0.22, 0.0, near) * (0.25 + 0.75 * hash3(cell + 91.0)) * g;
        c += vec3f(0.006, 0.006, 0.010) * smoothstep(0.45, 0.8, fbm(q * 3.0, 4)) * g;
        for (var i = 0; i < i32(k.screen.w); i++) {
            let t = sphere(k.eye.xyz, r, k.moons[i].xyz, k.moons[i].w);
            if (t > 0.0) { c = mix(c, moon_color(i, k.eye.xyz + r * t), g); }
        }
        let ring = ring_at(r, true);
        c = mix(c, ring.rgb * 0.8, ring.a * g);
    }
    return vec4f(sqrt(c), 1.0);
}

// Air glow, near moons and the near half of the ring, blended over the planet.
@fragment
fn front_fs(v: S) -> @location(0) vec4f {
    let g = k.proj.w;
    let r = ray(v.ndc);
    var out = vec4f(0.0);
    if (g < 0.5) { return out; }
    let c = vec3f(0.0, 0.0, -1.0);
    let hit = sphere(k.eye.xyz, r, c, 1.0);
    let b = dot(c - k.eye.xyz, r);
    let near = length(k.eye.xyz + r * b - c);
    if ((hit < 0.0 || near > 0.9985) && b > 0.0) {
        let n = normalize(k.eye.xyz + r * b - c);
        let lit = smoothstep(-0.35, 0.5, dot(n, normalize(to_view(k.sun.xyz))));
        let a = exp(-(near - 1.0) * 26.0 / clamp(k.air.w, 0.4, 3.0)) * clamp(k.air.w, 0.0, 1.0) * (0.12 + 0.88 * lit);
        out = vec4f(sqrt(k.air.rgb), clamp(a * 0.85, 0.0, 1.0));
    }
    let ring = ring_at(r, false);
    out = vec4f(mix(out.rgb, sqrt(ring.rgb), ring.a / max(ring.a + out.a, 1e-4)), max(out.a, ring.a));
    for (var i = 0; i < i32(k.screen.w); i++) {
        let t = sphere(k.eye.xyz, r, k.moons[i].xyz, k.moons[i].w);
        if (t > 0.0 && hit > 0.0 && t < hit) { out = vec4f(sqrt(moon_color(i, k.eye.xyz + r * t)), 1.0); }
    }
    out.a *= smoothstep(0.5, 1.0, g);
    return out;
}

// ---------- streamlines ----------
struct L { @builtin(position) pos: vec4f, @location(0) a: f32, @location(1) speed: f32, @location(2) side: f32 }
@vertex
fn line_vs(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> L {
    // Each particle owns `n` points, newest first, stored in one run.
    let n = u32(k.misc.x);
    let seg = ii % (n - 1u);
    let base = (ii / (n - 1u)) * n + seg;
    let a = trail[base]; let b = trail[base + 1u];
    let da = normalize(a.xyz); let db = normalize(b.xyz);
    let end = vi == 1u || vi == 3u || vi == 4u;
    let side = select(-1.0, 1.0, vi == 2u || vi == 3u || vi == 5u);
    let la = atan2(da.y, da.x) - k.center.x; let lb = atan2(db.y, db.x) - k.center.x;
    let xa = la - round(la / (2.0 * PI)) * 2.0 * PI; let xb = lb - round(lb / (2.0 * PI)) * 2.0 * PI;
    let pa = project(da, xa, asin(clamp(da.z, -1.0, 1.0))); let pb = project(db, xb, asin(clamp(db.z, -1.0, 1.0)));
    let lift = 0.004 + 3000.0 * k.win.w;
    let ca = k.vp * vec4f(pa.p + pa.n * lift, 1.0); let cb = k.vp * vec4f(pb.p + pb.n * lift, 1.0);
    var out = L(vec4f(2.0, 2.0, 2.0, 1.0), 0.0, 0.0, 0.0);
    let life = min(a.w, b.w);
    let behind = min(dot(pa.n, normalize(k.eye.xyz - pa.p)), dot(pb.n, normalize(k.eye.xyz - pb.p))) < 0.13 * k.proj.w;
    if (life <= 0.0 || abs(xa - xb) > 2.0 || distance(pa.p, pb.p) > 0.4 || pa.clip < 0.0 || pb.clip < 0.0 || behind || ca.w <= 0.0 || cb.w <= 0.0) { return out; }
    let sa = ca.xy / ca.w * k.screen.xy; let sb = cb.xy / cb.w * k.screen.xy;
    var dir = sb - sa;
    let len = length(dir);
    dir = select(vec2f(1.0, 0.0), dir / max(len, 1e-4), len > 1e-3);
    let head = 1.0 - (f32(seg) + select(0.0, 1.0, end)) / f32(n - 1u);
    let w = k.screen.z * (1.1 + 1.3 * head);
    let p = select(ca, cb, end);
    let off = vec2f(-dir.y, dir.x) * side * w / k.screen.xy;
    out.pos = vec4f(p.xy + off * p.w, p.z, p.w);
    out.a = head * head * min(life, 1.0);
    out.speed = fract(a.w) ;
    out.side = side;
    return out;
}
@fragment
fn line_fs(v: L) -> @location(0) vec4f {
    return vec4f(mix(vec3f(0.80, 0.93, 1.0), vec3f(1.0, 0.98, 0.88), v.a), min(v.a * 1.1, 0.62) * (1.0 - v.side * v.side * 0.35));
}
