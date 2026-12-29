//! Microbes, plants and the animal clades that descend from them.

use crate::bio;
use crate::chem::guild;
use crate::params::P;
use crate::world::{Kind, World};

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Realm {
    Sea,
    Land,
}

/// How offspring find new ground.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Dispersal {
    /// Fickian drift: many tiny random steps, carried along by the current.
    Diffuse,
    /// Unbiased random walk over passable ground.
    Walk,
    /// Mostly short hops with a fat tail of very long ones; crosses barriers.
    Levy,
    /// Eden growth: a colony only ever adds cells at its own edge.
    Eden,
}

pub struct Clade {
    pub name: &'static str,
    pub blurb: &'static str,
    pub realm: Realm,
    pub t_opt: f32,
    pub t_range: f32,
    pub rain_min: f32,
    pub o2_min: f32,
    pub parents: &'static [u8],
    /// Grade a parent population needs before this clade can split from it.
    pub parent_grade: u8,
    /// Competitive strength, and how readily it climbs toward sapience.
    pub vigour: f32,
    pub wit: f32,
    pub dispersal: Dispersal,
    pub endotherm: bool,
    /// Body mass, log10 kg: at first, and the ceiling at 21% oxygen.
    pub mass0: f32,
    pub mass_max: f32,
    /// How strongly that ceiling follows oxygen (steep where breathing is by diffusion).
    pub o2_slope: f32,
}

pub const NCLADES: usize = 14;
/// The last clade is not born but built, and appears only when its makers leave.
pub const MACHINES: u8 = 13;
#[rustfmt::skip]
pub const CLADES: [Clade; NCLADES] = [
    Clade { name: "None", blurb: "", realm: Realm::Sea, t_opt: 0.0, t_range: 0.0, rain_min: 0.0, o2_min: 9.0, parents: &[], parent_grade: 9, vigour: 0.0, wit: 0.0,
        dispersal: Dispersal::Walk, endotherm: false, mass0: 0.0, mass_max: 0.0, o2_slope: 0.0 },
    Clade { name: "Siphonids", blurb: "Rooted filter-feeders, the first bodies", realm: Realm::Sea, t_opt: 18.0, t_range: 22.0, rain_min: 0.0, o2_min: 0.004, parents: &[], parent_grade: 0, vigour: 0.7, wit: 0.25,
        dispersal: Dispersal::Diffuse, endotherm: false, mass0: -3.5, mass_max: 0.5, o2_slope: 1.5 },
    Clade { name: "Medusids", blurb: "Drifting bells with a sting", realm: Realm::Sea, t_opt: 20.0, t_range: 22.0, rain_min: 0.0, o2_min: 0.008, parents: &[1], parent_grade: 2, vigour: 0.8, wit: 0.35,
        dispersal: Dispersal::Diffuse, endotherm: false, mass0: -2.5, mass_max: 1.5, o2_slope: 1.0 },
    Clade { name: "Carapids", blurb: "Jointed crawlers in hard shells", realm: Realm::Sea, t_opt: 16.0, t_range: 24.0, rain_min: 0.0, o2_min: 0.02, parents: &[1], parent_grade: 3, vigour: 0.9, wit: 0.55,
        dispersal: Dispersal::Walk, endotherm: false, mass0: -3.0, mass_max: 0.7, o2_slope: 2.0 },
    Clade { name: "Finbacks", blurb: "Quick swimmers with a spine", realm: Realm::Sea, t_opt: 14.0, t_range: 24.0, rain_min: 0.0, o2_min: 0.04, parents: &[2, 3], parent_grade: 3, vigour: 1.05, wit: 0.7,
        dispersal: Dispersal::Levy, endotherm: false, mass0: -2.0, mass_max: 4.0, o2_slope: 1.5 },
    Clade { name: "Inkwits", blurb: "Many-armed, curious and clever", realm: Realm::Sea, t_opt: 17.0, t_range: 20.0, rain_min: 0.0, o2_min: 0.05, parents: &[3], parent_grade: 4, vigour: 1.05, wit: 1.15,
        dispersal: Dispersal::Walk, endotherm: false, mass0: -1.5, mass_max: 2.5, o2_slope: 1.5 },
    Clade { name: "Skitterlings", blurb: "Six-legged swarms, first ashore", realm: Realm::Land, t_opt: 23.0, t_range: 20.0, rain_min: 180.0, o2_min: 0.06, parents: &[3], parent_grade: 3, vigour: 0.75, wit: 0.5,
        dispersal: Dispersal::Levy, endotherm: false, mass0: -5.5, mass_max: -1.2, o2_slope: 3.5 },
    Clade { name: "Mudwalkers", blurb: "Soft-skinned, tied to wet ground", realm: Realm::Land, t_opt: 22.0, t_range: 15.0, rain_min: 600.0, o2_min: 0.07, parents: &[4], parent_grade: 3, vigour: 0.9, wit: 0.6,
        dispersal: Dispersal::Walk, endotherm: false, mass0: -2.0, mass_max: 2.4, o2_slope: 1.0 },
    Clade { name: "Mycelids", blurb: "Wandering fungal colonies", realm: Realm::Land, t_opt: 16.0, t_range: 18.0, rain_min: 700.0, o2_min: 0.05, parents: &[6], parent_grade: 3, vigour: 0.85, wit: 0.9,
        dispersal: Dispersal::Eden, endotherm: false, mass0: -1.0, mass_max: 3.0, o2_slope: 0.5 },
    Clade { name: "Scalebacks", blurb: "Armoured sun-baskers of the dry lands", realm: Realm::Land, t_opt: 27.0, t_range: 17.0, rain_min: 100.0, o2_min: 0.08, parents: &[7], parent_grade: 3, vigour: 1.05, wit: 0.75,
        dispersal: Dispersal::Walk, endotherm: false, mass0: -1.5, mass_max: 4.8, o2_slope: 1.0 },
    Clade { name: "Plumewings", blurb: "Feathered flyers, at home anywhere", realm: Realm::Land, t_opt: 17.0, t_range: 26.0, rain_min: 200.0, o2_min: 0.11, parents: &[9], parent_grade: 3, vigour: 0.98, wit: 1.0,
        dispersal: Dispersal::Levy, endotherm: true, mass0: -1.8, mass_max: 1.8, o2_slope: 1.0 },
    Clade { name: "Furbearers", blurb: "Warm-blooded and good with cold", realm: Realm::Land, t_opt: 13.0, t_range: 26.0, rain_min: 180.0, o2_min: 0.1, parents: &[7, 9], parent_grade: 3, vigour: 1.02, wit: 1.1,
        dispersal: Dispersal::Walk, endotherm: true, mass0: -2.0, mass_max: 4.0, o2_slope: 0.8 },
    Clade { name: "Loomkin", blurb: "Hive-builders that think together", realm: Realm::Land, t_opt: 24.0, t_range: 18.0, rain_min: 300.0, o2_min: 0.09, parents: &[6], parent_grade: 5, vigour: 1.0, wit: 1.1,
        dispersal: Dispersal::Eden, endotherm: false, mass0: -4.0, mass_max: 0.5, o2_slope: 3.0 },
    Clade { name: "Wrights", blurb: "Self-mending machines, left behind and still building", realm: Realm::Land, t_opt: 10.0, t_range: 110.0, rain_min: 0.0, o2_min: 9.0, parents: &[], parent_grade: 9, vigour: 0.92, wit: 0.9,
        dispersal: Dispersal::Walk, endotherm: false, mass0: 1.0, mass_max: 2.0, o2_slope: 0.0 },
];
pub const GRADES: [&str; 7] = ["", "Nascent", "Settled", "Diverse", "Adept", "Clever", "Sapient"];
pub const SAPIENT: u8 = 6;
pub const FLORA_STAGES: [&str; 5] =
    ["Bare ground", "Crusts and mosses", "Fern forests", "Seed forests", "Flowering plants"];

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
#[repr(u8)]
pub enum Biome {
    Magma, DeepSea, Shelf, SeaIce, IceSheet, Rock, PolarBarrens, Desert, Tundra,
    BorealForest, Woodland, Grassland, Scrub, Savanna, Rainforest, Wetland,
}
pub const BIOMES: [(&str, [u8; 3]); 16] = [
    ("Magma", [226, 82, 30]), ("Deep sea", [22, 50, 92]), ("Shelf sea", [48, 112, 140]),
    ("Sea ice", [196, 220, 230]), ("Ice sheet", [240, 245, 250]), ("Bare rock", [128, 112, 100]),
    ("Polar barrens", [160, 164, 160]), ("Desert", [218, 186, 122]), ("Tundra", [150, 158, 120]),
    ("Boreal forest", [54, 96, 80]), ("Woodland", [84, 134, 66]), ("Grassland", [164, 182, 88]),
    ("Scrub", [180, 158, 96]), ("Savanna", [196, 176, 74]), ("Rainforest", [24, 96, 48]),
    ("Wetland", [72, 124, 104]),
];

pub fn biome(w: &World, c: usize) -> Biome {
    let h = w.elev[c] - w.sea;
    let t = w.temp(c);
    let r = w.cl[c][3];
    let v = w.flora[c];
    if t > 600.0 {
        return Biome::Magma;
    }
    if h < 0.0 {
        return if t < -5.0 { Biome::SeaIce } else if h > -300.0 { Biome::Shelf } else { Biome::DeepSea };
    }
    if w.ice[c] > 40.0 {
        return Biome::IceSheet;
    }
    if v < 0.06 {
        return if t < -8.0 { Biome::PolarBarrens } else if r < 250.0 { Biome::Desert } else { Biome::Rock };
    }
    match () {
        _ if t < -2.0 => Biome::Tundra,
        _ if h < 60.0 && r > 1100.0 => Biome::Wetland,
        _ if t < 6.0 => if r > 280.0 { Biome::BorealForest } else { Biome::Tundra },
        _ if r < 220.0 => Biome::Desert,
        _ if t < 19.0 => if r > 700.0 { Biome::Woodland } else if r > 380.0 { Biome::Grassland } else { Biome::Scrub },
        _ if r > 1500.0 => Biome::Rainforest,
        _ if r > 550.0 => Biome::Savanna,
        _ => Biome::Scrub,
    }
}

/// How well a clade fits a cell, 0..1.
pub fn suitability(w: &World, id: u8, c: usize) -> f32 {
    let k = &CLADES[id as usize];
    let h = w.elev[c] - w.sea;
    if id == MACHINES {
        // Sunlight and scrap are all they need.
        let x = (w.temp(c) - k.t_opt) / k.t_range;
        return if h < 0.0 { 0.0 } else { 0.8 * (1.0 - x * x).max(0.0) };
    }
    if (h < 0.0) != (k.realm == Realm::Sea) || w.air.o2 < k.o2_min {
        return 0.0;
    }
    let range = k.t_range * w.p[P::ThermalTolerance].max(0.05);
    let x = (w.temp(c) - k.t_opt) / range;
    let heat = (1.0 - x * x).max(0.0);
    let food = if k.realm == Realm::Sea {
        (w.micro[c] * 1.3 * (1.0 + h / 9000.0)).clamp(0.0, 1.0)
    } else {
        let wet = ((w.cl[c][3] - 0.5 * k.rain_min) / (0.5 * k.rain_min + 100.0)).clamp(0.0, 1.0);
        wet * (w.flora[c] * 1.8).min(1.0)
    };
    heat * food * (1.0 - 0.6 * w.haze[c].min(1.0))
}

/// Plant cover this cell can hold, as a fraction of ground shaded. Also records
/// the canopy's productivity and height.
pub fn flora_potential(w: &mut World, c: usize) -> f32 {
    let k = bio::canopy(w, c);
    w.canopy_npp = k.npp;
    w.canopy_height = k.height;
    (1.0 - (-k.npp / 0.32).exp()) * if w.flora_stage == 1 { 0.6 } else { 1.0 }
}

/// Relative output of the sea's best photosynthesisers.
fn marine_vigour(guilds: u16) -> f32 {
    if guilds & (1 << guild::ALGAE) != 0 {
        1.0
    } else if guilds & (1 << guild::CYANO) != 0 {
        0.6
    } else if guilds & (1 << guild::PHOTOFERRO) != 0 {
        0.12
    } else {
        0.02
    }
}

pub fn step(w: &mut World) {
    let n = w.grid.n();
    let repro = w.p[P::Reproduction];
    let tol = w.p[P::ThermalTolerance].max(0.05);
    let tide = w.tide();
    let tidal = w.tidal_heat().min(1.0);

    if w.stats.micro < 1e-6 {
        // Chemistry becomes biology in warm shallow water, given a little luck.
        if w.water > 100.0 && w.steam < 0.3 && w.magma < 0.01 && w.rng.chance((0.012 + 0.008 * tide).min(0.08)) {
            for _ in 0..40 {
                let c = w.rng.below(n);
                let h = w.elev[c] - w.sea;
                let t = w.temp(c);
                if (-2500.0..0.0).contains(&h) && (5.0..80.0).contains(&t) {
                    w.micro[c] = 0.3;
                    w.guilds |= 1;
                    w.event(Kind::Life, 3, Some(c), "life.origin", "Something in a warm shallow sea has begun to copy itself. The planet is alive.".into());
                    break;
                }
            }
        }
    }
    let food = (w.chem.newp as f32).clamp(0.02, 1.0).powf(0.5);
    let vigour = marine_vigour(w.guilds);
    let fungal = w.guilds & (1 << guild::FUNGI) != 0;
    if fungal && w.stats.fungi < 1e-6 {
        for _ in 0..400 {
            let c = w.rng.below(n);
            if w.flora[c] > 0.03 {
                w.fungi[c] = 0.3;
                break;
            }
        }
    }
    for c in 0..n {
        let t = w.temp(c);
        let sea = w.elev[c] < w.sea;
        let cap = if sea {
            // Microbes shrug at heat that would cook anything larger.
            let x = (t - 28.0) / (48.0 * tol);
            let depth = ((w.elev[c] - w.sea) / 6000.0).max(-0.7);
            // Tides stir nutrients over the shelves.
            let stir = if w.elev[c] - w.sea > -400.0 { 0.75 + 0.25 * tide.min(2.0) } else { 0.85 };
            let lit = (1.0 - x * x).max(0.0) * (1.0 + depth) * stir * food;
            // Under ice, only the chemistry of warm vents feeds anyone.
            if t < -5.0 { lit.min(0.08 + 0.10 * tidal) } else { lit.max(0.02) }
        } else if t > 0.0 && t < 60.0 {
            0.35 * (w.cl[c][3] / 600.0).min(1.0)
        } else {
            0.0
        };
        let m = w.micro[c];
        if cap < m {
            w.micro[c] = m + (cap - m) * 0.2;
        } else if m > 0.0 {
            w.micro[c] = (m + 0.25 * repro * m * (1.0 - m / cap)).min(cap);
        }
        if m > 0.0 {
            // Fickian exchange with one neighbour at a time: diffusion as a random walk.
            let k = w.rng.below(4);
            let nb = w.grid.nb(c, k);
            let flow = 0.12 * (w.micro[c] - w.micro[nb]).max(0.0);
            w.micro[c] -= flow;
            w.micro[nb] += flow;
        }
        if sea {
            w.npp[c] = SEA_NPP * w.micro[c] * vigour;
            w.height[c] = 0.0;
            w.fungi[c] = 0.0;
            w.flora[c] *= 0.5;
        } else {
            plants(w, c, repro);
            if fungal {
                fungi(w, c, repro);
            }
        }
        fauna(w, c, repro);
    }
    plants_advance(w);
    crate::chem::evolve_guilds(w);
    speciate(w);
}

/// Marine NPP (kg C/m²/yr) of a cell at full microbial cover; tuned to 48 Pg C/yr
/// for the modern ocean.
const SEA_NPP: f32 = 0.42;

fn plants(w: &mut World, c: usize, repro: f32) {
    // Burned, grazed and ploughed ground keeps its grass and loses its trees.
    let open = w.worked[c];
    let pot = flora_potential(w, c) * (1.0 - 0.7 * w.haze[c].min(1.0)) * (1.0 - 0.3 * open);
    let f = w.flora[c];
    let f1 = if pot < f { f + (pot - f) * 0.12 } else { f + repro * 0.16 * f * (1.0 - f / pot.max(1e-3)) };
    w.flora[c] = f1.min(f.max(pot));
    let cover = (w.flora[c] / pot.max(0.02)).min(1.0);
    w.npp[c] = w.canopy_npp * cover;
    w.height[c] = w.canopy_height * cover * (1.0 - 0.85 * open);
    // Seeds: a local reaction–diffusion front, plus the rare one that rides the wind.
    if f1 > (0.4 * pot).max(0.01) && w.rng.chance((0.45 * repro).min(0.95)) {
        let mode = if w.rng.chance(0.03) { Dispersal::Levy } else { Dispersal::Walk };
        let nb = disperse(w, c, mode, Realm::Land);
        if w.elev[nb] >= w.sea && w.flora[nb] < 0.02 {
            w.flora[nb] = 0.02;
        }
    }
}

fn fungi(w: &mut World, c: usize, repro: f32) {
    let f = w.fungi[c];
    if f <= 0.0 {
        return;
    }
    let cap = w.flora[c] * (w.cl[c][3] / 500.0).min(1.0);
    w.fungi[c] = if cap > f { f + 0.3 * repro * f * (1.0 - f / cap) } else { f + (cap - f) * 0.2 };
    if w.fungi[c] < 0.01 {
        w.fungi[c] = 0.0;
    } else {
        // The mycelium advances only from its own margin.
        let nb = disperse(w, c, Dispersal::Eden, Realm::Land);
        if w.fungi[nb] == 0.0 && w.flora[nb] > 0.02 {
            w.fungi[nb] = 0.03;
        }
    }
}

/// Where one propagule from `c` ends up.
pub fn disperse(w: &mut World, c: usize, mode: Dispersal, realm: Realm) -> usize {
    let scale = w.grid.w / 256;
    let open = |w: &World, k: usize| (w.elev[k] < w.sea) == (realm == Realm::Sea);
    match mode {
        Dispersal::Walk | Dispersal::Diffuse => {
            let steps = scale * if mode == Dispersal::Walk { 1 + w.rng.below(4) } else { 1 + w.rng.below(3) };
            let mut at = c;
            for _ in 0..steps {
                // Drifters go east in the westerlies and west in the trades.
                let k = if mode == Dispersal::Diffuse && w.rng.chance(0.25) {
                    if w.grid.lat[at / w.grid.w].abs() > 0.52 { 0 } else { 1 }
                } else {
                    w.rng.below(8)
                };
                let nb = w.grid.nb(at, k);
                if open(w, nb) {
                    at = nb;
                }
            }
            at
        }
        Dispersal::Levy => {
            // Pareto hop lengths with exponent 1.5: infinite variance, like real seed kernels.
            let u = w.rng.f().max(1e-4);
            let l = (u.powf(-1.0 / 1.5) * scale as f32).min(w.grid.w as f32 / 8.0);
            let a = w.rng.range(0.0, std::f32::consts::TAU);
            w.grid.off(c, (l * a.cos()).round() as isize, (l * a.sin()).round() as isize)
        }
        Dispersal::Eden => {
            let from = w.rng.below(8);
            for k in 0..8 {
                let nb = w.grid.nb(c, (from + k) % 8);
                if open(w, nb) && w.clade[nb] != w.clade[c] {
                    return nb;
                }
            }
            w.grid.nb(c, from)
        }
    }
}

/// Largest body (log10 kg) this clade can sustain here: oxygen supply and food both bind.
pub fn mass_ceiling(w: &World, id: u8, c: usize) -> f32 {
    let k = &CLADES[id as usize];
    let air = k.o2_slope * (w.air.o2.max(1e-4) / 0.21).log10();
    let food = 0.75 * (w.npp[c].max(1e-4) / 0.35).log10();
    (k.mass_max + air.min(0.8) + food.min(0.3)).max(k.mass0 - 1.0)
}

fn fauna(w: &mut World, c: usize, repro: f32) {
    let id = w.clade[c];
    if id == 0 {
        return;
    }
    let k = &CLADES[id as usize];
    let kg = 10f32.powf(w.mass[c]);
    // Every rate below runs on M^(-1/4) time.
    let quick = kg.powf(-0.25).clamp(0.25, 2.2);
    let s = suitability(w, id, c);
    let grade = w.grade[c];
    // Damuth: big animals are few. Below about fifty in a cell, chance finishes them.
    let heads = bio::density(w.npp[c], kg, w.temp(c), k.endotherm) * w.grid.area[c / w.grid.w] * 5.1e8;
    let viable = if id == MACHINES { 1.0 } else { (heads / 50.0).min(1.0) };
    let cap = (s * (1.0 + 0.05 * grade as f32)).min(1.0) * viable;
    let p = w.pop[c];
    w.pop[c] = if cap > p { p + 0.22 * repro * quick * p * (1.0 - p / cap) + 0.002 } else { p + (cap - p) * 0.25 };
    if w.pop[c] < 0.03 {
        w.clade[c] = 0;
        w.grade[c] = 0;
        w.pop[c] = 0.0;
        return;
    }
    if w.dt > 0.01 {
        // Body size wanders at random with a slight upward bias, under a physical ceiling.
        let step = (w.rng.f() + w.rng.f() + w.rng.f() - 1.5) * 0.13 * (w.dt / 0.25).sqrt().min(2.0);
        w.mass[c] = (w.mass[c] + step + 0.004).clamp(k.mass0 - 1.0, mass_ceiling(w, id, c));
    }
    // A mind that plans needs a brain, and the brain a body of a few tens of kilograms.
    if w.grade[c] == SAPIENT && id != MACHINES {
        w.mass[c] = w.mass[c].max(1.45);
    }
    if w.pop[c] > 0.3 && w.rng.chance((0.35 * repro * quick.sqrt()).min(0.9)) {
        invade(w, c, id, grade);
    }
    // Climbing a grade gets harder each time; the last step needs real wit.
    if grade < SAPIENT && w.pop[c] > 0.45 {
        if grade == SAPIENT - 1 && (k.wit < 0.5 || w.civ_clade != 0 || w.dawn_clade != 0 || w.departed) {
            return;
        }
        let near = |s: u32| crate::grid::dot(w.grid.dir[s as usize], w.grid.dir[c]) > 0.985;
        let spark = if w.sparks.iter().any(|s| near(s.0)) { 30.0 } else { 1.0 };
        let scale = 32768.0 / w.grid.n() as f32;
        let odds = 1.6e-5 * w.evolution() * scale * spark * k.wit * quick.sqrt() * w.p[P::Advancement] * (0.4 + 0.6 * w.p[P::Mutation])
            / (0.4 + 0.35 * grade as f32);
        if w.rng.chance(odds) {
            if grade + 1 == SAPIENT {
                // Not in one leap: the clock slows to watch it happen, in `civ::dawn`.
                w.dawn_clade = id;
                w.dawn = 0.0;
                w.era = w.year;
                w.event(Kind::Life, 2, Some(c), "life.dawn", format!("Some {} have begun to shape stones. Their brains are growing.", k.name));
                return;
            }
            w.grade[c] = grade + 1;
            if grade + 1 > w.best_grade[id as usize] {
                w.best_grade[id as usize] = grade + 1;
                let msg = format!("{} have become {}.", k.name, GRADES[grade as usize + 1].to_lowercase());
                w.event(Kind::Life, 1, Some(c), "life.grade", msg);
            }
        }
    }
}

fn invade(w: &mut World, c: usize, id: u8, grade: u8) {
    let k = &CLADES[id as usize];
    let nb = disperse(w, c, k.dispersal, k.realm);
    if nb == c || w.civ[nb] > 0.0 {
        return;
    }
    let fit = suitability(w, id, nb);
    if fit < 0.12 {
        return;
    }
    let me = fit * k.vigour * (1.0 + 0.07 * grade as f32);
    let other = w.clade[nb];
    let win = if other == 0 {
        true
    } else if other == id {
        // Interbreeding pulls neighbouring body sizes together.
        w.mass[nb] += 0.3 * (w.mass[c] - w.mass[nb]);
        grade > w.grade[nb]
    } else {
        let o = suitability(w, other, nb) * CLADES[other as usize].vigour * (1.0 + 0.07 * w.grade[nb] as f32);
        me * w.rng.range(0.7, 1.3) > o * 1.05
    };
    if win {
        w.clade[nb] = id;
        w.grade[nb] = grade;
        w.mass[nb] = w.mass[c];
        w.pop[nb] = w.pop[nb].max(0.15);
    }
}

fn plants_advance(w: &mut World) {
    // If the land was sterilised, the shore is colonised again sooner or later.
    if w.flora_stage > 0 && w.stats.flora < 1e-4 && w.stats.micro > 0.02 && w.rng.chance(0.05 * w.evolution()) {
        green_the_shore(w);
    }
    let ready = match w.flora_stage {
        0 => w.guilds & (1 << guild::ALGAE) != 0 && w.air.o2 > 0.01 && w.stats.micro > 0.1 && w.air.co2 > 6e-5,
        1 => w.air.o2 > 0.04 && w.stats.flora_land > 0.05,
        2 => w.air.o2 > 0.06 && w.stats.flora_land > 0.2,
        3 => w.air.o2 > 0.08 && w.stats.flora_land > 0.25,
        _ => false,
    };
    if ready {
        w.flora_progress += 0.0040 * w.evolution() * w.p[P::Mutation] * w.p[P::Advancement].max(0.1);
        if w.flora_progress >= 1.0 {
            w.flora_progress = 0.0;
            w.flora_stage += 1;
            if w.flora_stage == 1 {
                green_the_shore(w);
            }
            let msg = [
                "Green crusts are creeping out of the water and over the rock.",
                "Plants have learned to stand. Fern forests are rising.",
                "Seeds have freed the forests from the wet lowlands.",
                "The first flowers have opened.",
            ][w.flora_stage as usize - 1];
            w.event(Kind::Life, 2, None, format!("life.flora.{}", w.flora_stage), msg.into());
        }
    }
}

fn speciate(w: &mut World) {
    let k = &w.p;
    let rate = 0.02 * k[P::Mutation] * w.evolution();
    // Wide tidal flats are the nursery of everything that leaves the sea.
    let shore = 0.4 + 0.6 * w.tide().min(4.0);
    for id in 1..NCLADES as u8 {
        if w.stats.clades[id as usize] > 0.0 || w.civ_clade == id || !w.rng.chance(if CLADES[id as usize].realm == Realm::Land { rate * shore } else { rate }) {
            continue;
        }
        let d = &CLADES[id as usize];
        if w.air.o2 < d.o2_min {
            continue;
        }
        for _ in 0..200 {
            let c = w.rng.below(w.grid.n());
            let rooted = d.parents.is_empty() && w.micro[c] > 0.3
                || (d.parents.contains(&w.clade[c]) && w.grade[c] >= d.parent_grade && w.pop[c] > 0.3);
            if !rooted {
                continue;
            }
            // Coming ashore means stepping into a neighbouring cell.
            let mut spot = None;
            for (di, dj) in [(0, 0), (1, 0), (-1, 0), (0, 1), (0, -1), (3, 0), (-3, 0), (0, 3), (0, -3)] {
                let nb = w.grid.off(c, di, dj);
                if w.civ[nb] == 0.0 && suitability(w, id, nb) > 0.3 {
                    spot = Some(nb);
                    break;
                }
            }
            if let Some(nb) = spot {
                seed_clade(w, id, nb, 0.03);
                let seen = w.best_grade[id as usize] > 0;
                w.best_grade[id as usize] = w.best_grade[id as usize].max(1);
                let msg = if seen { format!("{} have evolved a second time.", d.name) } else { format!("A new clade: {}. {}.", d.name, d.blurb) };
                w.event(Kind::Life, if seen { 1 } else { 2 }, Some(nb), if seen { "life.again".to_string() } else { format!("clade.{id}") }, msg);
                break;
            }
        }
    }
}

pub fn seed_clade(w: &mut World, id: u8, c: usize, radius: f32) {
    for (k, _) in w.grid.disc(c, radius) {
        if suitability(w, id, k) > 0.12 && w.civ[k] == 0.0 {
            w.clade[k] = id;
            w.grade[k] = 1;
            w.pop[k] = 0.4;
            w.mass[k] = CLADES[id as usize].mass0;
        }
    }
}

/// The first land plants take hold at a few wet spots and must spread from there.
pub fn green_the_shore(w: &mut World) {
    let mut left = 12;
    for _ in 0..20_000 {
        let c = w.rng.below(w.grid.n());
        if w.elev[c] >= w.sea && w.flora[c] < 0.03 && flora_potential(w, c) > 0.05 {
            w.flora[c] = 0.05;
            left -= 1;
            if left == 0 {
                break;
            }
        }
    }
}
