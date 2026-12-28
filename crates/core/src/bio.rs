//! The physics living things cannot argue with: diffusion, laminar flow, and the
//! quarter-power scaling of metabolism with body mass.

use crate::chem::{budyko, pet};
use crate::climate::cloud;
use crate::params::P;
use crate::world::World;

/// Boltzmann's constant, eV/K.
const KB: f32 = 8.617e-5;

/// Temperature dependence of a biological rate relative to 20 °C, activation energy in eV.
pub fn arrhenius(t: f32, e: f32) -> f32 {
    (-e / KB * (1.0 / (t + 273.15).max(200.0) - 1.0 / 293.15)).exp()
}

/// Resting metabolic rate in watts: Kleiber's law, B = B0 · M^(3/4) · exp(-E/kT).
/// Warm-blooded animals pay a high fixed price; the rest pay by the weather.
pub fn metabolic_rate(kg: f32, t: f32, endotherm: bool) -> f32 {
    let b0 = if endotherm { 3.4 } else { 0.14 * arrhenius(t, 0.65) };
    b0 * kg.powf(0.75)
}
/// Generation time in years; times scale as M^(1/4).
pub fn generation_years(kg: f32, t: f32, endotherm: bool) -> f32 {
    let pace = if endotherm { 1.0 } else { arrhenius(t, 0.65).max(0.05) };
    1.9 * kg.powf(0.25) / pace
}
/// Animals per km² that a yearly NPP (kg C/m²) can feed: Damuth's rule, N ∝ M^(-3/4).
pub fn density(npp: f32, kg: f32, t: f32, endotherm: bool) -> f32 {
    // 39 MJ per kg of plant carbon; about 1.5% ends up in any one guild of animals.
    let watts = npp * 39.0e6 / 3.156e7 * 1.0e6 * 0.015;
    // Living costs roughly three times resting.
    watts / (3.0 * metabolic_rate(kg, t, endotherm)).max(1e-9)
}

const D_WATER: f32 = 2.1e-9;
/// Thickest flat tissue (m) that diffusion alone can supply from both faces with
/// oxygen at a partial pressure `p` (bar): L = sqrt(8 D C / R).
pub fn diffusion_thickness(p: f32) -> f32 {
    let c = 1.25 * p; // mol/m³ dissolved at ~20 °C
    (8.0 * D_WATER * c / 5.0e-3).sqrt()
}
/// Largest phytoplankton radius (m) that diffusive phosphate supply can feed at one
/// doubling per day: 4πDrC = μQ·(4/3)πr³.
pub fn cell_radius(po4_mol_m3: f32) -> f32 {
    let (d, mu, q) = (0.9e-9, 8.0e-6, 140.0);
    (3.0 * d * po4_mol_m3.max(0.0) / (mu * q)).sqrt()
}

#[derive(Clone, Copy, Default, Debug, PartialEq)]
pub struct Canopy {
    /// kg C per m² per year.
    pub gpp: f32,
    pub npp: f32,
    /// Metres.
    pub height: f32,
    /// Dry mass of a typical full-grown plant, kg, and standing carbon, kg C/m².
    pub plant: f32,
    pub biomass: f32,
    /// 0 nothing, 1 cold or heat, 2 light, 3 water, 4 CO₂.
    pub limit: u8,
}

/// Dynamic viscosity of water, Pa·s.
pub fn viscosity(t: f32) -> f32 {
    2.414e-5 * 10f32.powf(247.8 / (t.clamp(0.0, 80.0) + 273.15 - 140.0))
}

/// Tallest column (m) that xylem of conduit radius `r` can keep wet. The pull from
/// the leaves must beat gravity and the Hagen–Poiseuille loss along the way:
/// dP/dh = ρg + 8μv/(r²f).
pub fn hydraulic_height(pull: f32, sap: f32, r: f32, lumen: f32, t: f32) -> f32 {
    pull.max(0.0) / (9810.0 + 8.0 * viscosity(t) * sap / (r * r * lumen))
}

/// What a full stand of the planet's best plants would do in this cell.
pub fn canopy(w: &World, c: usize) -> Canopy {
    let s = w.flora_stage as usize;
    let t = w.temp(c);
    if s == 0 || w.elev[c] < w.sea || w.ice[c] > 20.0 || !(-14.0..60.0).contains(&t) {
        return Canopy::default();
    }
    let sun = w.sunlight(c);
    let tol = w.p[P::ThermalTolerance].max(0.05);
    // Growing season, then heat damage.
    let warm = ((t + 9.0 * tol) / 21.0).clamp(0.0, 1.0) * (1.0 - ((t - 27.0).max(0.0) / (21.0 * tol)).powi(2)).max(0.0);
    // Leaves stop responding to extra CO₂ beyond about four times the modern level.
    let ca = (w.air.co2 * 1.0e6).min(1200.0); // µbar
    let rh = (w.cl[c][2] / qs(w.cl[c][0])).clamp(0.1, 0.97);
    let vpd = (qs(t) / 10.0 * (1.0 - rh) * 1.15).max(0.15); // kPa, daytime
    // Stomata balance carbon gained by diffusion against water lost by it.
    let ci = ca * 3.6 / (3.6 + vpd.sqrt());
    let photoresp = 42.75 * (w.air.o2 / 0.21) * (37830.0 * (t - 25.0) / (8.314 * 298.15 * (t + 273.15))).exp();
    let m = ((ci - photoresp) / (ci + 2.0 * photoresp)).max(0.0);
    let par = 0.5 * sun * 4.6; // µmol/m²/s
    let light = 0.075 * par * m * warm * 0.3787; // kg C/m²/yr
    let rain = w.cl[c][3];
    let pe = pet(t, sun);
    let et = budyko(rain, pe);
    let root = [0.0, 0.25, 0.7, 0.9, 1.0][s];
    let water = 0.85 * et * root;
    // Fick's law for both gases through the same pores; CO₂ moves 1.6 times slower.
    let carbon = water / 0.018 * (ca - ci).max(0.0) * 0.1 / (1.6 * vpd * 1000.0) * 0.012;
    let gross = light * carbon / (light.powf(3.0) + carbon.powf(3.0)).powf(1.0 / 3.0).max(1e-6);
    let feed = 0.78 + 0.22 * w.fungi[c];
    let gpp = gross * [0.0, 0.24, 0.65, 0.88, 1.0][s] * feed;
    let npp = 0.47 * gpp;
    let limit = if npp < 1e-4 || warm < 0.35 { 1 } else if m < 0.35 { 4 } else if carbon < light { 3 } else { 2 };

    let height = if s == 1 {
        // No vessels: a mat only a few diffusion lengths thick.
        12.0 * diffusion_thickness(w.air.o2.max(ca * 1e-6))
    } else {
        let (r, lumen) = [(1e-5, 0.3), (1e-5, 0.3), (1.2e-5, 0.3), (1.7e-5, 0.3), (3.8e-5, 0.14)][s];
        let dry = 1.0 - et / pe.max(1.0);
        let pull = 2.6e6 - 0.05e6 - 1.6e6 * dry * dry;
        // Midday sap velocity in sapwood that is 0.08% of ground area.
        let sap = water * 1e-3 / 3.156e7 * 4.0 / 8.0e-4;
        0.62 * hydraulic_height(pull, sap, r, lumen, t) * npp / (npp + 0.45)
    };
    // Allometry: H ∝ D^(2/3), M ∝ D^(8/3). A stand's turnover slows as M^(1/4).
    let d = (height / 35.0).powf(1.5);
    let plant = 9000.0 * d.powf(8.0 / 3.0);
    let biomass = npp * 0.85 * plant.max(1e-4).powf(0.25);
    Canopy { gpp, npp, height, plant, biomass, limit }
}
fn qs(t: f32) -> f32 {
    crate::climate::qsat(t)
}

impl World {
    /// Mean sunlight at the ground, W/m².
    pub fn sunlight(&self, c: usize) -> f32 {
        let j = c / self.grid.w;
        let v = self.cl[c];
        let cf = cloud(v[0], v[2], (6.0 * self.grid.lat[j]).cos(), self.p[P::CloudFormation]);
        self.insol[j] * 0.78 * (1.0 - 0.55 * cf)
    }
}
