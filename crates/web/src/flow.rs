//! Motion fields for the animated streamlines: mean winds, ocean gyres and plates.
//! Each is a coarse grid of (east, north) speeds; the unit is given by `LABELS`.

use tellurion_core::World;
use tellurion_core::grid::cross;

pub const FW: usize = 128;
pub const FH: usize = 64;

/// Everything on the coarse grid.
struct Coarse {
    temp: Vec<f32>,
    sea: Vec<f32>,
}
fn coarse(w: &World) -> Coarse {
    let k = w.grid.w / FW;
    let (mut temp, mut sea) = (vec![0f32; FW * FH], vec![0f32; FW * FH]);
    for j in 0..FH {
        for i in 0..FW {
            for a in 0..k * k {
                let c = (j * k + a / k) * w.grid.w + i * k + a % k;
                temp[j * FW + i] += w.cl[c][0] / (k * k) as f32;
                sea[j * FW + i] += if w.elev[c] < w.sea { 1.0 / (k * k) as f32 } else { 0.0 };
            }
        }
    }
    Coarse { temp, sea }
}
fn lat(j: usize) -> f32 {
    std::f32::consts::PI * (0.5 - (j as f32 + 0.5) / FH as f32)
}

/// Mean winds, m/s: the three-cell belts the climate model carries moisture with, plus
/// geostrophic flow around ground warmer or colder than the rest of its latitude.
fn wind(co: &Coarse, day: f32) -> Vec<f32> {
    let mut anom = co.temp.clone();
    for row in anom.chunks_exact_mut(FW) {
        let mean = row.iter().sum::<f32>() / FW as f32;
        row.iter_mut().for_each(|t| *t -= mean);
    }
    // Smooth, so single hot cells do not spin up their own cyclones.
    for _ in 0..4 {
        let old = anom.clone();
        for j in 0..FH {
            for i in 0..FW {
                let at = |i: usize, j: usize| old[j.min(FH - 1) * FW + i % FW];
                anom[j * FW + i] = 0.4 * at(i, j) + 0.15 * (at(i + 1, j) + at(i + FW - 1, j) + at(i, j + 1) + at(i, j.saturating_sub(1)));
            }
        }
    }
    let spin = (24.0 / day).clamp(0.1, 3.0);
    let mut out = vec![0f32; FW * FH * 2];
    for j in 0..FH {
        let la = lat(j);
        let f = spin * la.sin();
        // Balance breaks down at the equator, so ease the vortices out there.
        let geo = f / (f * f + 0.10);
        for i in 0..FW {
            let at = |i: usize, j: usize| anom[j.min(FH - 1) * FW + i % FW];
            let dx = (at(i + 1, j) - at(i + FW - 1, j)) / la.cos().max(0.25);
            let dy = at(i, j.saturating_sub(1)) - at(i, j + 1);
            let o = (j * FW + i) * 2;
            out[o] = -(3.0 * la).cos() * 7.0 + (1.6 * geo * dy).clamp(-9.0, 9.0);
            out[o + 1] = -(6.0 * la).sin() * 1.9 - (1.6 * geo * dx).clamp(-9.0, 9.0);
        }
    }
    out
}

/// Mean wind speed over one cell, m/s.
pub fn wind_at(w: &World, c: usize) -> f32 {
    let k = w.grid.w / FW;
    let v = wind(&coarse(w), w.day_len);
    let o = ((c / w.grid.w / k).min(FH - 1) * FW + c % w.grid.w / k) * 2;
    v[o].hypot(v[o + 1])
}

/// Wind-driven gyres: Stommel's balance of friction, planetary vorticity and wind curl,
/// solved for a streamfunction that is flat on land. Western boundary currents
/// come out of the physics rather than being drawn in.
fn currents(co: &Coarse, psi: &mut Vec<f32>, day: f32) -> Vec<f32> {
    if psi.len() != FW * FH {
        *psi = vec![0.0; FW * FH];
    }
    let d = std::f32::consts::TAU / FW as f32;
    let r = 0.12;
    let beta0 = (24.0 / day).clamp(0.02, 2.0);
    for _ in 0..60 {
        for j in 1..FH - 1 {
            let la = lat(j);
            let cx = 1.0 / la.cos().max(0.2);
            let curl = 3.0 * (3.0 * la).sin(); // −d/dφ of −cos 3φ
            let b = beta0 * la.cos();
            for i in 0..FW {
                let c = j * FW + i;
                if co.sea[c] < 0.5 {
                    psi[c] = 0.0;
                    continue;
                }
                let (e, w) = (psi[j * FW + (i + 1) % FW], psi[j * FW + (i + FW - 1) % FW]);
                let (n, s) = (psi[c - FW], psi[c + FW]);
                let k = r / (d * d);
                let top = k * (cx * cx * (e + w) + n + s) + b * cx / d * e + curl;
                psi[c] = top / (k * (2.0 * cx * cx + 2.0) + b * cx / d);
            }
        }
    }
    let mut out = vec![0f32; FW * FH * 2];
    let mut most = 1e-6f32;
    for j in 1..FH - 1 {
        for i in 0..FW {
            let c = j * FW + i;
            if co.sea[c] < 0.5 {
                continue;
            }
            let u = -(psi[c - FW] - psi[c + FW]) / (2.0 * d);
            let v = (psi[j * FW + (i + 1) % FW] - psi[j * FW + (i + FW - 1) % FW]) / (2.0 * d * lat(j).cos().max(0.2));
            (out[c * 2], out[c * 2 + 1]) = (u, v);
            most = most.max(u * u + v * v);
        }
    }
    // The strongest jet is set to 1.5 m/s, about the Gulf Stream.
    let k = 1.5 / most.sqrt();
    out.iter_mut().for_each(|x| *x *= k);
    out
}

/// Plate motion in cm per year at the present core heat.
fn plates(w: &World) -> Vec<f32> {
    let k = w.grid.w / FW;
    let speed = ((w.core_heat + w.tidal_heat()) * w.p[tellurion_core::params::P::CoreHeat]).sqrt()
        * w.p[tellurion_core::params::P::PlateDrift];
    let mut out = vec![0f32; FW * FH * 2];
    for j in 0..FH {
        for i in 0..FW {
            let c = (j * k + k / 2) * w.grid.w + i * k + k / 2;
            let p = &w.plates[w.plate[c] as usize];
            let d = w.grid.dir[c];
            let v = cross(p.axis, d);
            let l = (d[0] * d[0] + d[1] * d[1]).sqrt().max(1e-6);
            let east = [-d[1] / l, d[0] / l, 0.0];
            let north = cross(d, east);
            // Degrees per Myr to cm per year on a 6371 km sphere.
            let s = p.rate * speed * 11.12;
            out[(j * FW + i) * 2] = (v[0] * east[0] + v[1] * east[1]) * s;
            out[(j * FW + i) * 2 + 1] = (v[0] * north[0] + v[1] * north[1] + v[2] * north[2]) * s;
        }
    }
    out
}

pub fn field(w: &World, kind: u8, psi: &mut Vec<f32>) -> Vec<f32> {
    match kind {
        1 => wind(&coarse(w), w.day_len),
        2 => currents(&coarse(w), psi, w.day_len),
        3 => plates(w),
        _ => vec![],
    }
}
