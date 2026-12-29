// The same equations as `cell` in crates/core/src/climate.rs. Keep the two in step;
// www/test/climate.mjs compares them.
struct Uniforms {
    tau_g: f32, tau_w: f32, cloud_form: f32, cloud_alb: f32,
    rain: f32, sea_air: f32, heat: f32, lapse: f32,
    w: u32, h: u32, wet: f32, reach: u32,
}
struct Row { sun: f32, zonal: f32, u: f32, v: f32, lift: f32, span: f32, monsoon: f32, c: f32 }

@group(0) @binding(0) var<uniform> k: Uniforms;
@group(0) @binding(1) var<storage, read> rows: array<Row>;
@group(0) @binding(2) var<storage, read> inp: array<vec4f>;
@group(0) @binding(3) var<storage, read> src: array<vec4f>;
@group(0) @binding(4) var<storage, read_write> dst: array<vec4f>;

const SIGMA = 5.670374e-8;
const STORM = 0.05;

fn qsat(t0: f32) -> f32 {
    let t = clamp(t0, -80.0, 100.0);
    return 6.11 * exp(17.27 * t / (t + 237.3));
}
fn cloud(t: f32, q: f32, lift: f32) -> f32 {
    let x = clamp((q / qsat(t) - 0.38 + 0.10 * lift) / 0.62, 0.0, 1.0);
    return clamp(x * x * (3.0 - 2.0 * x) * k.cloud_form, 0.0, 0.97);
}
fn wrap(i: i32) -> u32 {
    let w = i32(k.w);
    return u32(((i % w) + w) % w);
}

@compute @workgroup_size(8, 8)
fn main(@builtin(global_invocation_id) id: vec3u) {
    if (id.x >= k.w || id.y >= k.h) { return; }
    let i = i32(id.x);
    let j = id.y;
    let c = j * k.w + id.x;
    let row = rows[j];
    let s = src[c];
    let t = s.x; let sea_t = s.y; let q0 = s.z; let r0 = s.w;
    let here = inp[c];
    let h = here.x; let alb = here.y; let ocean = here.z; let veg = here.w;
    let e = j * k.w + wrap(i + 1);
    let wst = j * k.w + wrap(i - 1);
    let span = i32(row.span);
    let far_e = j * k.w + wrap(i + span);
    let far_w = j * k.w + wrap(i - span);
    let n = select(c, c - k.w, j > 0u);
    let so = select(c, c + k.w, j + 1u < k.h);

    let cf = cloud(t, q0, row.lift);
    let absorbed = row.sun * (1.0 - min(cf * k.cloud_alb, 0.95)) * (1.0 - alb);
    let k0 = max(t + 273.15, 20.0);
    let em = 1.0 / (1.0 + 0.75 * (k.tau_g + k.tau_w * (0.45 + 0.55 * sqrt(sqrt(max(q0 / 10.0, 0.0))) + 0.45 * cf)));
    let olr = SIGMA * k0 * k0 * k0 * k0 * em;
    let slope = 4.0 * SIGMA * k0 * k0 * k0 * em;
    let mix_ = 5.0;
    let sea = 5.0 * k.sea_air * ocean;
    let kk = 0.17;
    let net = absorbed + k.heat - olr + mix_ * (row.zonal - t) + sea * (sea_t - t);
    var t1 = t + kk * net / (1.0 + kk * (slope + mix_ + sea));
    t1 += 0.16 * (0.5 * (src[far_e].x + src[far_w].x + src[e].x + src[wst].x) + src[n].x + src[so].x - 4.0 * t);
    let to1 = sea_t + (t1 - sea_t) * select(0.5, 0.10 * (0.2 + 0.8 * min(k.sea_air, 2.0)), ocean > 0.5);

    let y = clamp(f32(j) + row.v, 0.0, f32(k.h - 1u));
    let j0 = u32(y);
    let j1 = min(j0 + 1u, k.h - 1u);
    let di = i32(floor(-row.u));
    let fx = -row.u - floor(-row.u);
    let i0 = wrap(i + di);
    let i1 = wrap(i + di + 1);
    let a = mix(src[j0 * k.w + i0].z, src[j0 * k.w + i1].z, fx);
    let b = mix(src[j1 * k.w + i0].z, src[j1 * k.w + i1].z, fx);
    var q = mix(a, b, y - floor(y));
    let r = i32(k.reach); let rx = r * span; let jj = i32(j); let hh = i32(k.h);
    let sn = u32(max(jj - r, 0)) * k.w + id.x; let ss = u32(min(jj + r, hh - 1)) * k.w + id.x;
    q += STORM * (0.25 * (src[sn].z + src[ss].z + src[j * k.w + wrap(i + rx)].z + src[j * k.w + wrap(i - rx)].z) - q);
    let jm = select(max(jj - 2 * r, hh / 2), min(jj + 2 * r, hh / 2), jj < hh / 2);
    let sea_air = u32(jm) * k.w + wrap(i + 2 * r);
    q += row.monsoon * (1.0 - ocean) * inp[sea_air].z * max(src[sea_air].z - q, 0.0);
    let ts = t1 - k.lapse * max(h, 0.0);
    let sat = qsat(ts);
    let wetness = select((0.02 + 0.10 * veg) * min(r0 / 800.0, 1.3), 0.30, ocean > 0.5);
    var evap = min(k.wet * wetness * max(0.82 * sat - q, 0.0), row.sun * 0.010);
    if (ocean < 0.5) { evap = min(evap, r0 * (0.62 / 1500.0)); }
    let hw = max(inp[select(e, wst, row.u > 0.0)].x, 0.0);
    let climb = max(max(h, 0.0) - hw, 0.0);
    let rh = q / sat;
    let wring = (0.030 * (1.0 + 0.75 * row.lift) + 0.22 * max(rh - 0.75, 0.0) + 0.10 * min(climb, 0.8)) * k.rain;
    let excess = max(q - sat, 0.0) * 0.7;
    let fall = min(max(q * min(wring, 0.6), excess), q);
    let q1 = clamp(q + evap - fall, 0.0, 1200.0);
    let r1 = r0 + 0.2 * (min(fall * 1500.0, 9000.0) - r0);
    dst[c] = vec4f(clamp(t1, -250.0, 1800.0), clamp(to1, -250.0, 1800.0), q1, r1);
}
