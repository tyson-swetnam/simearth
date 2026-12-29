//! Buried sunlight, and what people do with fire.
//!
//! Two roads lead underground. Plants that fall in waterlogged lowlands rot slowly and pile
//! up as peat, which burial presses into coal. Plankton that sink onto shallow, stagnant sea
//! floor make a black ooze, which a buried basin cooks into oil and gas. Both take tens of
//! millions of years, both need the right sort of place, and neither exists on a young or
//! lifeless world. A richness of 1 stands for a great field: about ten metres of coal.

use crate::chem::guild;
use crate::life;
use crate::world::{Kind, World};

/// Coal needs this long to form from peat, and oil from ooze, in millions of years.
const PRESS: f32 = 25.0;
const COOK: f32 = 45.0;

/// Lay down, bury, cook and lose fuel. Only geological steps do anything.
pub fn bury(w: &mut World) {
    if w.dt < 0.01 {
        return;
    }
    let dt = w.dt;
    // Until fungi learned to eat wood, fallen trunks hardly rotted.
    let rot = if w.guilds & (1 << guild::WOODROT) != 0 { 1.0 } else { 2.2 };
    let still = 0.25 + 1.5 * w.chem.anoxia as f32;
    let heat = w.core_heat.clamp(0.3, 2.0);
    let mut laid = [(0f64, 0f64); 2];
    for c in 0..w.grid.n() {
        let area = w.grid.area[c / w.grid.w] as f64;
        let h = w.elev[c] - w.sea;
        let sea = h < 0.0;
        if !sea && h < 250.0 && w.flora_stage >= 1 && w.flora[c] > 0.25 && w.cl[c][3] > 850.0 && w.temp(c) > -4.0 {
            w.peat[c] = (w.peat[c] + 0.012 * rot * (w.npp[c] / 0.5).min(2.0) * dt).min(1.0);
        } else if !sea {
            // Peat left high and dry is eaten or burned.
            w.peat[c] *= (-0.05 * dt).exp();
        }
        if sea && h > -600.0 {
            w.ooze[c] = (w.ooze[c] + 0.012 * still * w.micro[c] * dt).min(1.0);
        }
        let pressed = w.peat[c] * (1.0 - (-dt / PRESS).exp());
        w.peat[c] -= pressed;
        w.coal[c] = (w.coal[c] + pressed).min(1.0);
        let cooked = w.ooze[c] * (1.0 - (-dt * heat / COOK).exp());
        w.ooze[c] -= cooked;
        w.oil[c] = (w.oil[c] + 0.6 * cooked).min(1.0);
        laid[0].0 += area * pressed as f64;
        laid[1].0 += area * 0.6 * cooked as f64;
        // Mountains shed their coal; oil finds its way out in the end; magma ruins both.
        w.coal[c] *= (-dt * if h > 1800.0 { 0.012 } else { 0.0006 }).exp();
        w.oil[c] *= (-dt * if h > 1800.0 { 0.02 } else { 0.004 }).exp();
        if w.lava[c] > 0.2 {
            w.coal[c] *= 0.7;
            w.oil[c] *= 0.3;
        }
        laid[0].1 += area * w.coal[c] as f64;
        laid[1].1 += area * w.oil[c] as f64;
    }
    // Keep the mean year each fuel was laid down.
    for (k, (new, all)) in laid.into_iter().enumerate() {
        if all > 1e-9 {
            let share = (new / all).min(1.0);
            w.laid[k] += (w.year - w.laid[k]) * share;
        }
    }
}

/// What a people can reach.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Reach {
    /// Fields in reach as a share of the whole planet's area times richness.
    pub peat: f32,
    pub coal: f32,
    pub oil: f32,
    /// Standing forest in reach.
    pub wood: f32,
}
pub fn reach(w: &World, tech: f32) -> Reach {
    let mut r = Reach::default();
    let ocean = CROSS_SEA_WELLS < tech;
    let kelp = life::CLADES[w.civ_clade as usize].realm == life::Realm::Sea;
    for c in 0..w.grid.n() {
        let a = w.grid.area[c / w.grid.w];
        if w.polity[c] != 0 {
            r.peat += a * w.peat[c];
            r.coal += a * w.coal[c];
            r.oil += a * w.oil[c];
            r.wood += a * if kelp { w.micro[c] } else { w.flora[c] * (w.height[c] / 20.0).min(1.5) };
        } else if ocean && w.elev[c] < w.sea && w.elev[c] > w.sea - 400.0 {
            r.oil += a * w.oil[c];
        }
    }
    r
}
/// Platforms at sea need this much know-how.
const CROSS_SEA_WELLS: f32 = 6.0;

/// Take a share of what is in reach out of the ground: peat, coal, oil.
pub fn dig(w: &mut World, tech: f32, share: [f32; 3]) {
    if share.iter().all(|&s| s <= 0.0) {
        return;
    }
    let ocean = CROSS_SEA_WELLS < tech;
    for c in 0..w.grid.n() {
        if w.polity[c] != 0 {
            w.peat[c] *= 1.0 - share[0];
            w.coal[c] *= 1.0 - share[1];
            w.oil[c] *= 1.0 - share[2];
        } else if ocean && w.elev[c] < w.sea && w.elev[c] > w.sea - 400.0 {
            w.oil[c] *= 1.0 - share[2];
        }
    }
}

/// How well a hearth or a grass fire burns, 0..1. Flames die below about 15% oxygen.
pub fn flame(w: &World) -> f32 {
    ((w.air.o2 / w.air.pressure().max(0.1) - 0.14) / 0.04).clamp(0.0, 1.0)
}

/// Burn, clear, plough: move the worked share of one inhabited cell toward what its people
/// want, given how full of people it is (0..1). Returns carbon released, kg/m² of cell.
pub fn work_land(w: &mut World, c: usize, tech: f32, full: f32, years: f32, flame: f32) -> f32 {
    let clean = w.p.effort(crate::params::P::EfStewardship);
    // Foragers with torches keep glades and grassland open for game; farmers need the ground.
    let torch = 0.35 * ((tech - 1.1) / 0.5).clamp(0.0, 1.0) * flame;
    let plough = 0.75 * (tech - 1.9).clamp(0.0, 1.0);
    let want = torch.max(plough) * full.min(1.0).sqrt() * (1.2 - 0.2 * clean).clamp(0.5, 1.3);
    let before = w.worked[c];
    w.worked[c] += (want - before) * (1.0 - (-years / 120.0).exp());
    // The big, slow breeders go first, in the country next to the camps.
    if tech > 1.5 {
        let k = w.rng.below(8);
        let nb = w.grid.nb(c, k);
        if w.civ[nb] <= 0.0 && w.clade[nb] != 0 && w.mass[nb] > 1.6 && w.clade[nb] != life::MACHINES {
            w.pop[nb] *= 1.0 - (0.25 * full * (years / 100.0).min(1.0)).min(0.25);
        }
    }
    let wood = 9.0 * w.flora[c] * (w.height[c] / 25.0).min(1.5);
    (w.worked[c] - before).max(0.0) * wood
}

/// Empty land grows back within centuries.
pub fn rest(w: &mut World, c: usize, years: f32) {
    if w.worked[c] > 0.0 {
        w.worked[c] *= (-years / 150.0).exp();
        if w.worked[c] < 0.003 {
            w.worked[c] = 0.0;
        }
    }
}

/// Tell the story of a fuel the first time it matters. `k` is 0 for coal and 1 for oil.
pub fn strike(w: &mut World, who: &str, home: usize, k: usize, found: bool) {
    let ago = ((w.year - w.laid[k]) / 1e6).max(1.0);
    let msg = match (k, found) {
        (0, true) => format!("The {who} have begun to burn coal: swamp forests that died {ago:.0} million years ago."),
        (0, false) => format!("The {who} are running short of wood, and there is no coal within their reach. Engines will come slowly."),
        (_, true) => format!("The {who} have struck oil: a sea's worth of plankton, {ago:.0} million years in the ground."),
        (_, false) => format!("The {who} have drilled deep and found no oil."),
    };
    w.event(Kind::Civ, 2, Some(home), ["civ.coal", "civ.no-coal", "civ.oil", "civ.dry-well"][2 * k + !found as usize], msg);
}

/// The great fields of the real Earth: longitude, latitude, radius in degrees, richness.
pub const EARTH_COAL: [(f32, f32, f32, f32); 16] = [
    (-81.0, 38.5, 5.0, 0.9), (-89.0, 39.0, 4.0, 0.7), (-106.0, 44.0, 5.0, 0.9), (-113.0, 51.0, 4.0, 0.5),
    (-2.0, 53.5, 3.0, 0.7), (7.0, 51.5, 3.0, 0.9), (18.8, 50.3, 2.5, 0.8), (38.5, 48.3, 3.0, 0.8),
    (87.0, 54.5, 4.0, 1.0), (100.0, 63.0, 9.0, 0.7), (111.0, 38.0, 6.0, 1.0), (86.0, 23.5, 4.0, 0.8),
    (29.5, -26.2, 4.0, 0.8), (149.0, -23.5, 5.0, 0.9), (150.5, -32.5, 3.0, 0.7), (-73.0, 10.5, 2.5, 0.4),
];
pub const EARTH_OIL: [(f32, f32, f32, f32); 16] = [
    (49.5, 27.5, 6.0, 1.0), (47.0, 31.5, 4.0, 0.9), (73.0, 61.5, 7.0, 0.8), (51.0, 41.0, 5.0, 0.6),
    (-91.0, 27.5, 5.0, 0.7), (-102.0, 32.0, 4.0, 0.7), (-119.0, 35.3, 2.5, 0.5), (-70.0, 9.5, 4.0, 0.8),
    (-112.0, 56.5, 3.0, 0.7), (-149.0, 70.0, 3.0, 0.5), (3.0, 58.5, 4.0, 0.6), (6.0, 4.5, 3.0, 0.6),
    (18.0, 28.5, 4.0, 0.6), (125.0, 46.5, 2.5, 0.4), (102.0, 1.0, 3.0, 0.4), (-40.5, -23.0, 3.0, 0.5),
];
/// Living and lately living peatlands, and shelves gathering ooze.
pub const EARTH_PEAT: [(f32, f32, f32, f32); 7] = [
    (75.0, 60.0, 8.0, 0.35), (-85.0, 53.0, 6.0, 0.3), (113.0, -1.0, 4.0, 0.3), (104.0, -1.0, 3.0, 0.3),
    (18.0, 0.0, 3.0, 0.3), (26.0, 62.0, 5.0, 0.2), (-8.0, 53.3, 2.0, 0.2),
];

pub fn earth(w: &mut World, unit: impl Fn(f32, f32) -> [f32; 3]) {
    let mut lay = |list: &[(f32, f32, f32, f32)], pick: fn(&mut World) -> &mut Vec<f32>| {
        for &(lon, lat, r, rich) in list {
            let at = w.grid.cell_of(unit(lon, lat));
            for (c, f) in w.grid.disc(at, r.to_radians()) {
                let v = &mut pick(w)[c];
                *v = v.max(rich * (1.6 * f).min(1.0));
            }
        }
    };
    lay(&EARTH_COAL, |w| &mut w.coal);
    lay(&EARTH_OIL, |w| &mut w.oil);
    lay(&EARTH_PEAT, |w| &mut w.peat);
    for c in 0..w.grid.n() {
        if w.elev[c] < w.sea && w.elev[c] > w.sea - 300.0 {
            w.ooze[c] = 0.08;
        }
    }
    w.laid = [w.year - 3.0e8, w.year - 1.1e8];
}
