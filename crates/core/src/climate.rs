//! Energy balance, water vapour and rain.
//!
//! Two stages. `rows` solves meridional heat transport implicitly on zonal means
//! (a 1-D energy balance model). `cell` then relaxes every grid cell locally and
//! carries moisture on the prevailing winds. `cell` only reads the previous state,
//! so it runs unchanged as a compute shader (`crates/web/src/climate.wgsl`);
//! keep the two in step. `www/test/climate.mjs` compares them.

use crate::grid::Grid;
use crate::params::P;
use crate::world::World;

pub const SIGMA: f32 = 5.670_374e-8;
pub const STEPS: usize = 4;

/// Constants shared by all cells for one climate step.
#[derive(Clone, Copy, Default, Debug)]
#[repr(C)]
pub struct Uniforms {
    pub tau_g: f32,
    pub tau_w: f32,
    pub cloud_form: f32,
    pub cloud_alb: f32,
    pub rain: f32,
    pub sea_air: f32,
    pub heat: f32,
    pub lapse: f32,
    pub w: u32,
    pub h: u32,
    /// Share of evaporation the planet's water inventory can sustain.
    pub wet: f32,
    /// How many rows a storm carries vapour in one step.
    pub reach: u32,
}

/// Per-row inputs: insolation, zonal-mean temperature, eastward wind, northward
/// wind (cells per step), large-scale lift, and how many columns make one equatorial cell
/// width: heat mixes over distance, not over grid columns.
pub type Row = [f32; 8];

/// Saturation vapour pressure, mbar (Tetens), from a table: this is the hottest
/// function in the simulation.
pub fn qsat(t: f32) -> f32 {
    static TABLE: std::sync::LazyLock<[f32; 722]> = std::sync::LazyLock::new(|| {
        std::array::from_fn(|i| {
            let t = i as f32 * 0.25 - 80.0;
            6.11 * (17.27 * t / (t + 237.3)).exp()
        })
    });
    let x = (t.clamp(-80.0, 100.0) + 80.0) * 4.0;
    let i = x as usize;
    let table = &*TABLE;
    table[i] + (table[i + 1] - table[i]) * (x - i as f32)
}
pub fn cloud(t: f32, q: f32, lift: f32, form: f32) -> f32 {
    let rh = q / qsat(t);
    let x = ((rh - 0.38 + 0.10 * lift) / 0.62).clamp(0.0, 1.0);
    (x * x * (3.0 - 2.0 * x) * form).clamp(0.0, 0.97)
}

/// Fraction of surface emission that escapes to space: gas, vapour and cloud all trap heat.
/// The vapour term is shaped so clear-sky emission rises by 2 to 2.5 W/m² per °C, as observed.
pub fn emissivity(u: &Uniforms, q: f32, cloud: f32) -> f32 {
    1.0 / (1.0 + 0.75 * (u.tau_g + u.tau_w * (0.45 + 0.55 * (q / 10.0).max(0.0).sqrt().sqrt() + CLOUD_TRAP * cloud)))
}
pub const CLOUD_TRAP: f32 = 0.45;
pub const MONSOON: f32 = 0.05;
pub const STORM: f32 = 0.05;

pub fn uniforms(w: &World) -> Uniforms {
    let a = &w.air;
    let g = w.p[P::Greenhouse];
    let ppm = |bar: f32| bar.max(0.0) * 1.0e6;
    let co2 = 0.048 * (1.0 + ppm(a.co2)).ln() + 0.7 * a.co2;
    let ch4 = 0.022 * (1.0 + ppm(a.ch4) * 3.0).ln();
    // A thin atmosphere narrows the absorption bands and traps less heat.
    let broad = (a.pressure() / 1.0).clamp(0.02, 1.0).powf(0.25);
    Uniforms {
        tau_g: g * (broad * (co2 + ch4) + 2.2 * w.steam * (w.water / 500.0).min(1.0)),
        tau_w: g * broad * 0.66,
        cloud_form: w.p[P::CloudFormation],
        cloud_alb: 0.465 * w.p[P::CloudAlbedo],
        rain: w.p[P::Rainfall] * crate::trials::rainfall(w),
        sea_air: w.p[P::SeaAirExchange],
        heat: w.magma * 3000.0,
        lapse: 6.5 * a.pressure().clamp(0.0, 1.0),
        w: w.grid.w as u32,
        h: w.grid.h as u32,
        wet: (w.water * (1.0 - w.steam) / 25.0).clamp(0.0, 1.0),
        reach: (w.grid.h as u32 / 32).max(1),
    }
}

/// Main-sequence brightening: about 72% of today's output at the planet's birth.
pub fn star(year: f64) -> f32 {
    let t = (year / 4.6e9).min(2.0) as f32;
    1.0 / (1.0 + 0.4 * (1.0 - t))
}

/// Cell inputs: height above sea (km), surface albedo, ocean (0/1), vegetation.
pub fn inputs(w: &World, out: &mut Vec<[f32; 4]>) {
    out.clear();
    let k = w.p[P::SurfaceAlbedo];
    for c in 0..w.grid.n() {
        let h = (w.elev[c] - w.sea) / 1000.0;
        let t = w.cl[c][0] - w.lapse_drop(c);
        let ocean = h < 0.0;
        let frost = ((-2.0 - t) / 10.0).clamp(0.0, 1.0);
        if w.preset == crate::petal::PRESET && !ocean {
            out.push([h, (crate::petal::albedo(w.flora[c], w.pale[c]) * k).clamp(0.02, 0.92), 0.0, w.flora[c]]);
            continue;
        }
        let base = if ocean { 0.08 } else { 0.31 - 0.17 * w.flora[c].min(1.0) };
        let white = if ocean { frost * 0.9 } else { (w.ice[c] / 60.0).clamp(0.0, 1.0).max(frost * 0.7 * (w.cl[c][3] / 60.0).min(1.0)) };
        let alb = ((base + (0.52 - base) * white) * k).clamp(0.02, 0.92);
        out.push([h, alb, ocean as u32 as f32, w.flora[c]]);
    }
}

/// Yearly mean sunlight reaching each latitude, for the current tilt, star and dust.
pub fn sunlight(w: &mut World) {
    let p2 = |x: f32| 0.5 * (3.0 * x * x - 1.0);
    // Petalworld's star follows its lever alone.
    let star = if w.preset == crate::petal::PRESET { 1.0 } else { star(w.year) };
    // Dust settles within years, so averaged over a geological step it can only dim the sun a little.
    let veil = if w.dt > 0.01 { w.air.dust.min(0.25) } else { w.air.dust };
    let s0 = 1361.0 * star * w.p[P::Solar] * (1.0 + w.trials.sun) * (-veil - w.air.sulphur).exp();
    let tilt = p2(w.tilt().to_radians().cos());
    for j in 0..w.grid.h {
        w.insol[j] = 0.25 * s0 * (1.0 - 0.625 * tilt * p2(w.grid.lat[j].sin()));
    }
}

pub fn rows(w: &mut World, inp: &[[f32; 4]], u: &Uniforms) -> Vec<Row> {
    let g = &w.grid;
    let h = g.h;
    let spd = g.w as f32 / 256.0;
    let mut out = Vec::with_capacity(h);
    let (mut a, mut b, mut c, mut d) = (vec![0f32; h], vec![0f32; h], vec![0f32; h], vec![0f32; h]);
    let dphi = std::f32::consts::PI / h as f32;
    // Thicker air carries more heat poleward.
    let diff = 0.70 * w.air.pressure().clamp(0.02, 6.0).powf(0.6)
        // Slow spin weakens the eddies' trap and lets heat run to the poles.
        * (w.day_len / 24.0).clamp(0.2, 8.0).powf(0.4);
    for j in 0..h {
        let lat = g.lat[j];
        let insol = w.insol[j];
        let lift = (6.0 * lat).cos();
        out.push([
            insol,
            0.0,
            -(3.0 * lat).cos() * 1.7 * spd / g.cos[j].max(0.35),
            -0.45 * (6.0 * lat).sin() * spd,
            lift,
            (1.0 / g.cos[j]).round().clamp(1.0, 12.0),
            MONSOON * (1.0 - ((lat.abs().to_degrees() - 29.0) / 17.0).powi(2)).max(0.0),
            0.0,
        ]);
        let (mut abs, mut em) = (0.0, 0.0);
        for i in 0..g.w {
            let k = j * g.w + i;
            let s = w.cl[k];
            let cf = cloud(s[0], s[2], lift, u.cloud_form);
            abs += insol * (1.0 - (cf * u.cloud_alb).min(0.95)) * (1.0 - inp[k][1]);
            em += emissivity(u, s[2], cf);
        }
        let (abs, em) = (abs / g.w as f32, em / g.w as f32);
        let t0 = w.zonal[j];
        let k0 = (t0 + 273.15).max(20.0);
        let olr = SIGMA * k0.powi(4) * em;
        let slope = 4.0 * SIGMA * k0.powi(3) * em;
        const C: f32 = 6.0;
        let north = (lat + dphi * 0.5).cos().max(0.0) / g.cos[j] * diff / (dphi * dphi);
        let south = (lat - dphi * 0.5).cos().max(0.0) / g.cos[j] * diff / (dphi * dphi);
        a[j] = if j > 0 { -north } else { 0.0 };
        c[j] = if j + 1 < h { -south } else { 0.0 };
        b[j] = C + slope - a[j] - c[j];
        d[j] = C * t0 + abs + u.heat - olr + slope * t0;
    }
    for j in 1..h {
        let m = a[j] / b[j - 1];
        b[j] -= m * c[j - 1];
        d[j] -= m * d[j - 1];
    }
    for j in (0..h).rev() {
        let next = if j + 1 < h { c[j] * w.zonal[j + 1] } else { 0.0 };
        w.zonal[j] = ((d[j] - next) / b[j]).clamp(-250.0, 1800.0);
        out[j][1] = w.zonal[j];
    }
    out
}

/// Where the air over a row came from. Winds depend only on latitude, so the
/// offsets and bilinear weights are the same for the whole row.
struct Upwind {
    span: usize,
    di: usize,
    j0: usize,
    j1: usize,
    fx: f32,
    fy: f32,
}
fn upwind(g: &Grid, row: &Row, j: usize) -> Upwind {
    let y = (j as f32 + row[3]).clamp(0.0, (g.h - 1) as f32);
    let x = -row[2];
    let j0 = y as usize;
    let di = (x.floor() as i32).rem_euclid(g.w as i32) as usize;
    Upwind { span: row[5] as usize, di, j0: j0 * g.w, j1: (j0 + 1).min(g.h - 1) * g.w, fx: x - x.floor(), fy: y - y.floor() }
}

/// Advance one cell. State is [air temp at sea level °C, sea temp °C, vapour mbar, rain mm/yr].
fn cell(g: &Grid, u: &Uniforms, row: &Row, up: &Upwind, inp: &[[f32; 4]], src: &[[f32; 4]], c: usize) -> [f32; 4] {
    let (i, j) = (c % g.w, c / g.w);
    let wrap = |i: usize| if i >= g.w { i - g.w } else { i };
    let [t, to, q0, r0] = src[c];
    let [h, alb, ocean, veg] = inp[c];
    let e = j * g.w + wrap(i + 1);
    let wst = j * g.w + wrap(i + g.w - 1);
    let (far_e, far_w) = (j * g.w + wrap(i + up.span), j * g.w + wrap(i + g.w - up.span));
    let n = if j > 0 { c - g.w } else { c };
    let s = if j + 1 < g.h { c + g.w } else { c };

    let cf = cloud(t, q0, row[4], u.cloud_form);
    let absorbed = row[0] * (1.0 - (cf * u.cloud_alb).min(0.95)) * (1.0 - alb);
    let k0 = (t + 273.15).max(20.0);
    let em = emissivity(u, q0, cf);
    let olr = SIGMA * k0 * k0 * k0 * k0 * em;
    let slope = 4.0 * SIGMA * k0 * k0 * k0 * em;
    let mix = 5.0;
    let sea = 5.0 * u.sea_air * ocean;
    let k = 0.17;
    let net = absorbed + u.heat - olr + mix * (row[1] - t) + sea * (to - t);
    let mut t1 = t + k * net / (1.0 + k * (slope + mix + sea));
    t1 += 0.16 * (0.5 * (src[far_e][0] + src[far_w][0] + src[e][0] + src[wst][0]) + src[n][0] + src[s][0] - 4.0 * t);
    let to1 = to + (t1 - to) * if ocean > 0.5 { 0.10 * (0.2 + 0.8 * u.sea_air.min(2.0)) } else { 0.5 };

    // Moisture: upwind lookup, evaporation, rain.
    let i0 = wrap(i + up.di);
    let i1 = wrap(i0 + 1);
    let a = src[up.j0 + i0][2] * (1.0 - up.fx) + src[up.j0 + i1][2] * up.fx;
    let b = src[up.j1 + i0][2] * (1.0 - up.fx) + src[up.j1 + i1][2] * up.fx;
    let q = a + (b - a) * up.fy;
    // Storms stir the air: they carry vapour down its slope whichever way the mean wind blows,
    // which is what waters the eastern sides of continents.
    let (r, rx) = (u.reach as usize, u.reach as usize * up.span);
    let (sn, ss) = (j.saturating_sub(r) * g.w + i, (j + r).min(g.h - 1) * g.w + i);
    let (se, sw) = (j * g.w + (i + rx) % g.w, j * g.w + (i + g.w - rx % g.w) % g.w);
    let q = q + STORM * (0.25 * (src[sn][2] + src[ss][2] + src[se][2] + src[sw][2]) - q);
    // The highs over subtropical oceans turn sea air poleward along the shore to their west: the
    // summer rains of eastern continents. It arrives from the east and the equator's side.
    let (m, jm) = (2 * r, if j < g.h / 2 { (j + 2 * r).min(g.h / 2) } else { (j - 2 * r).max(g.h / 2) });
    let from = jm * g.w + (i + m) % g.w;
    let q = q + row[6] * (1.0 - ocean) * inp[from][2] * (src[from][2] - q).max(0.0);
    let ts = t1 - u.lapse * h.max(0.0);
    let sat = qsat(ts);
    let wetness = if ocean > 0.5 { 0.30 } else { (0.02 + 0.10 * veg) * (r0 / 800.0).min(1.3) };
    // Evaporation can use no more energy than the sun delivers.
    let mut evap = (u.wet * wetness * (0.82 * sat - q).max(0.0)).min(row[0] * 0.010);
    if ocean < 0.5 {
        // Land can only give back part of what has fallen on it.
        evap = evap.min(r0 * (0.62 / 1500.0));
    }
    let climb = {
        let hw = inp[if row[2] > 0.0 { wst } else { e }][0].max(0.0);
        (h.max(0.0) - hw).max(0.0)
    };
    let rh = q / sat;
    let wring = (0.030 * (1.0 + 0.75 * row[4]) + 0.22 * (rh - 0.75).max(0.0) + 0.10 * climb.min(0.8)) * u.rain;
    let excess = (q - sat).max(0.0) * 0.7;
    let fall = (q * wring.min(0.6)).max(excess).min(q);
    let q1 = (q + evap - fall).clamp(0.0, 1200.0);
    let r1 = r0 + 0.2 * ((fall * 1500.0).min(9000.0) - r0);
    [t1.clamp(-250.0, 1800.0), to1.clamp(-250.0, 1800.0), q1, r1]
}

pub fn step_cpu(w: &mut World) {
    sunlight(w);
    let u = uniforms(w);
    let mut inp = Vec::with_capacity(w.grid.n());
    inputs(w, &mut inp);
    let rows = rows(w, &inp, &u);
    let mut next = vec![[0f32; 4]; w.grid.n()];
    for _ in 0..STEPS {
        for j in 0..w.grid.h {
            let up = upwind(&w.grid, &rows[j], j);
            for c in j * w.grid.w..(j + 1) * w.grid.w {
                next[c] = cell(&w.grid, &u, &rows[j], &up, &inp, &w.cl, c);
            }
        }
        std::mem::swap(&mut w.cl, &mut next);
    }
}

/// Slow reservoirs that follow the weather: ice sheets and boiled-off oceans.
pub fn reservoirs(w: &mut World) {
    let cold_start = w.magma > 0.02;
    // Ice sheets starve when they have already locked up most of a dry planet's water.
    let spare = if w.ice_gel > 0.0 { (0.5 * w.water / w.ice_gel).min(1.0) } else { 1.0 };
    for c in 0..w.grid.n() {
        let t = w.cl[c][0] - w.lapse_drop(c);
        let land = w.elev[c] > w.sea;
        let target = if land && !cold_start && w.water > 1.0 {
            ((-9.0 - t) / 20.0).clamp(0.0, 1.0) * 2600.0 * spare * (0.12 + w.cl[c][3] / 500.0).min(1.0)
        } else {
            0.0
        };
        let rate = if target > w.ice[c] { 0.03 } else if t < -8.0 { 0.002 } else { 0.10 };
        w.ice[c] += (target - w.ice[c]) * rate;
        if w.ice[c] < 0.5 && target < 0.5 {
            w.ice[c] = 0.0;
        }
    }
    if w.permafrost > 0.0 && w.stats.temp > -25.0 {
        // Warmth reaches the buried ice.
        let melt = (w.permafrost * 0.01 * ((w.stats.temp + 25.0) / 25.0).min(2.0) + 0.05).min(w.permafrost);
        w.permafrost -= melt;
        w.water += melt;
    }
    let boil = ((w.stats.temp - 85.0) / 90.0).clamp(0.0, 1.0);
    w.steam += (boil - w.steam) * 0.12;
    if w.steam < 0.002 && boil == 0.0 {
        w.steam = 0.0;
    }
}
