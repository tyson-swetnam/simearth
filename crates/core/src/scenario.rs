//! Starting planets.

use crate::chem::Chem;
use crate::civ;
use crate::climate;
use crate::geo::{self, Plate, crust_for};
use crate::grid::Grid;
use crate::life::{self, CLADES, NCLADES};
use crate::moon::Moon;
use crate::params::P;
use crate::world::{Air, Kind, World};

/// The other worlds of a sun. `sort` is one of rock, ice, belt, ringed and giant. A ring round the sun is made of all
/// that are not `spared`, between two points of its building.
pub struct Sister {
    pub name: &'static str,
    pub sort: &'static str,
    /// Distance from the sun, in the distance from the Earth to its own.
    pub au: f32,
    /// How large to draw it, 1 for the Earth.
    pub size: f32,
    pub color: &'static str,
}
const fn sis(name: &'static str, sort: &'static str, au: f32, size: f32, color: &'static str) -> Sister {
    Sister { name, sort, au, size, color }
}
const SOLAR: [Sister; 9] = [
    sis("Mercury", "rock", 0.39, 0.45, "#a89a8c"), sis("Venus", "rock", 0.72, 0.95, "#e3c27a"), sis("Earth", "rock", 1.0, 1.0, "#4f86b8"),
    sis("Mars", "rock", 1.52, 0.6, "#c4673f"), sis("the asteroid belt", "belt", 2.7, 0.2, "#a89c8a"), sis("Jupiter", "giant", 5.2, 3.4, "#d6a878"),
    sis("Saturn", "ringed", 9.5, 2.8, "#e2cc93"), sis("Uranus", "ice", 19.2, 1.8, "#9fd6d8"), sis("Neptune", "ice", 30.0, 1.75, "#5b7fd6"),
];
/// Suns of the invented worlds, nearest first. The home world is the second or third.
const FAMILIES: [&[Sister]; 4] = [
    &[sis("Cinder", "rock", 0.5, 0.5, "#b06a4a"), sis("First Light", "rock", 1.0, 1.0, "#6f9fc0"), sis("the Crumbs", "belt", 2.4, 0.2, "#a89c8a"), sis("Old Marrow", "giant", 5.6, 3.3, "#c98d6a"), sis("Hoopla", "ringed", 10.0, 2.7, "#d9c79a"), sis("Hush", "ice", 21.0, 1.7, "#8fb8d8")],
    &[sis("Anvil", "rock", 0.35, 0.55, "#8f6a58"), sis("Sirocco", "rock", 0.9, 0.9, "#d9a860"), sis("the Gravel Road", "belt", 2.0, 0.2, "#b09a7a"), sis("Tallow", "giant", 4.4, 3.5, "#e0b070"), sis("Broadbrim", "ringed", 8.2, 2.9, "#cfae86"), sis("Far Well", "ice", 17.0, 1.7, "#7fc8c8")],
    &[sis("Ember", "rock", 0.6, 0.6, "#c0725a"), sis("Rime", "rock", 1.3, 0.9, "#d5e6ef"), sis("the Hail", "belt", 2.9, 0.2, "#b8c6d0"), sis("Great Loaf", "giant", 6.0, 3.2, "#c7b8a0"), sis("Skater", "ringed", 11.0, 2.8, "#b9d0dc"), sis("Lantern", "ice", 20.0, 1.8, "#8f9fe0")],
    &[sis("Thorn", "rock", 0.5, 0.5, "#a06a70"), sis("Petalworld", "rock", 1.0, 1.0, "#e6e2d8"), sis("the Pollen", "belt", 2.5, 0.2, "#d0c090"), sis("Bumble", "giant", 5.0, 3.4, "#d8b45a"), sis("Ruffle", "ringed", 9.0, 2.8, "#d8a8b8"), sis("Bluebell", "ice", 19.0, 1.7, "#8088d8")],
];
/// The worlds round the sun of a preset, and which of them is home.
pub fn family(preset: u8) -> (&'static [Sister], usize) {
    match preset {
        0 => (FAMILIES[0], 1),
        1 => (&SOLAR, 2),
        2 => (&SOLAR, 3),
        3 => (&SOLAR, 1),
        p => (FAMILIES[(p as usize - 3).min(3)], 1),
    }
}
/// When a world is taken apart for the ring round the sun: rubble first, giants last. The inner worlds are left alone.
pub fn taken(sort: &str) -> Option<(f32, f32)> {
    match sort {
        "belt" => Some((0.02, 0.25)),
        "ice" => Some((0.2, 0.45)),
        "ringed" => Some((0.4, 0.7)),
        "giant" => Some((0.6, 0.97)),
        _ => None,
    }
}

pub struct Preset {
    pub key: &'static str,
    pub name: &'static str,
    pub tag: &'static str,
    pub blurb: &'static str,
    pub goal: &'static str,
    /// Has a measured 4096-wide elevation file.
    pub real: bool,
}
pub const PRESETS: [Preset; 7] = [
    Preset { key: "first-light", name: "First Light", tag: "New world", real: false,
        blurb: "A ball of magma with everything still to come. Every seed is a different planet.",
        goal: "Raise a people who can leave" },
    Preset { key: "earth", name: "Earth", tag: "Real terrain", real: true,
        blurb: "Today's continents, twelve thousand years ago. The first fields are being planted.",
        goal: "Reach the Starward age, then launch arks or build a ring" },
    Preset { key: "mars", name: "Mars", tag: "Real terrain", real: true,
        blurb: "Thin air, buried ice, a dead core. Phobos is slowly falling.",
        goal: "Open water, mean above 5 °C, plants on a tenth of the land" },
    Preset { key: "venus", name: "Venus", tag: "Real terrain", real: true,
        blurb: "Ninety bars of carbon dioxide over ground hot enough to melt lead.",
        goal: "Cool the mean below 40 °C and give it seas" },
    Preset { key: "sirocco", name: "Sirocco", tag: "Desert world", real: false,
        blurb: "Endless ergs under a fierce sun. A few salt lakes, and life clinging to the poles.",
        goal: "Plants on a third of the land" },
    Preset { key: "rime", name: "Rime", tag: "Frozen world", real: false,
        blurb: "An ocean locked under ice, far from its star, kneaded by a heavy moon.",
        goal: "Thaw it: ice on less than a quarter of the globe, with animals alive" },
    Preset { key: "petalworld", name: "Petalworld", tag: "Thought experiment", real: false,
        blurb: "Only two flowers live here, one dark and one pale. The star is brightening. Watch them hold the temperature.",
        goal: "Keep the blooms alive until the star shines a third brighter" },
];

const EARTH: &[u8] = include_bytes!("../data/earth.i16");
const MARS: &[u8] = include_bytes!("../data/mars.i16");
const VENUS: &[u8] = include_bytes!("../data/venus.i16");
const DW: usize = 512;
const DH: usize = 256;

/// Measured elevation (metres) averaged or interpolated onto a grid.
fn terrain(data: &[u8], g: &Grid) -> Vec<f32> {
    let at = |i: usize, j: usize| {
        let k = 2 * (j.min(DH - 1) * DW + i % DW);
        i16::from_le_bytes([data[k], data[k + 1]]) as f32
    };
    let mut out = Vec::with_capacity(g.n());
    for j in 0..g.h {
        for i in 0..g.w {
            if g.w < DW {
                let s = DW / g.w;
                let sum: f32 = (0..s * s).map(|k| at(i * s + k % s, j * s + k / s)).sum();
                out.push(sum / (s * s) as f32);
            } else {
                let x = (i as f32 + 0.5) * DW as f32 / g.w as f32 - 0.5 + DW as f32;
                let y = ((j as f32 + 0.5) * DH as f32 / g.h as f32 - 0.5).max(0.0);
                let (i0, j0, fx, fy) = (x as usize, y as usize, x.fract(), y.fract());
                let a = at(i0, j0) * (1.0 - fx) + at(i0 + 1, j0) * fx;
                let b = at(i0, j0 + 1) * (1.0 - fx) + at(i0 + 1, j0 + 1) * fx;
                out.push(a * (1.0 - fy) + b * fy);
            }
        }
    }
    out
}

fn real_crust(w: &mut World, data: &[u8]) {
    // Plates first (they are not in the elevation data), then measured heights.
    geo::init(w, 0.3);
    for (c, e) in terrain(data, &w.grid).into_iter().enumerate() {
        (w.thick[c], w.age[c]) = crust_for(e);
    }
    geo::refresh_elevation(w);
}

/// Approximate modern plates: (longitude, latitude of a seed point, drift bearing, deg/Myr).
#[rustfmt::skip]
const EARTH_PLATES: [(f32, f32, f32, f32); 12] = [
    (-150.0, 0.0, 300.0, 0.75), (-100.0, 48.0, 250.0, 0.25), (-55.0, -18.0, 285.0, 0.30),
    (18.0, 5.0, 45.0, 0.25), (85.0, 55.0, 95.0, 0.22), (128.0, -25.0, 15.0, 0.62),
    (20.0, -78.0, 180.0, 0.15), (-92.0, -15.0, 85.0, 0.60), (77.0, 15.0, 25.0, 0.50),
    (-35.0, 62.0, 280.0, 0.20), (138.0, 15.0, 300.0, 0.60), (-165.0, -35.0, 300.0, 0.70),
];

pub fn create(preset: u8, seed: u64, w: usize) -> World {
    let preset = (preset as usize).min(PRESETS.len() - 1);
    let w = [256, 512, 1024].into_iter().find(|&x| x >= w).unwrap_or(1024);
    let mut world = ground(preset, seed, w);
    if preset != 0 {
        if w > 256 {
            // Settle the climate and seed life cheaply, then carry it over.
            let small = create(preset as u8, seed, 256);
            world.adopt(&small);
            geo::solve_sea(&mut world);
            settle(&mut world, 12);
        } else {
            settle(&mut world, 160);
            populate(&mut world);
            crate::kin::stock(&mut world, true);
        }
    }
    world.measure();
    crate::aims::settle(&mut world);
    let opening = match preset {
        0 => "Dust and rock have gathered into a glowing sphere.",
        1 => "The ice is retreating. In a river valley, someone saves seed for next year.",
        2 => "Wind scours a rust-red plain. Under it, ice.",
        3 => "Lightning flickers in sulphur cloud. The ground glows faintly at night.",
        4 => "Dunes march from pole to pole.",
        6 => "On a grey plain, two flowers have opened: one dark, one pale.",
        _ => "The ice groans as the moon passes over.",
    };
    world.event(Kind::Player, 2, None, format!("world.{preset}"), opening.into());
    world
}

/// Crust, air, water, sky and levers for a preset, before any climate or life.
pub fn ground(preset: usize, seed: u64, width: usize) -> World {
    let mut w = World::blank(PRESETS[preset].name, seed, width);
    w.preset = preset as u8;
    match preset {
        1 => {
            real_crust(&mut w, EARTH);
            let pts: Vec<[f32; 3]> = EARTH_PLATES.iter().map(|p| unit(p.0, p.1)).collect();
            for c in 0..w.grid.n() {
                let d = w.grid.dir[c];
                let k = (0..12).max_by(|&a, &b| crate::grid::dot(pts[a], d).total_cmp(&crate::grid::dot(pts[b], d)));
                w.plate[c] = k.unwrap() as u8;
            }
            w.plates = EARTH_PLATES.iter().map(|&(lon, lat, brg, rate)| {
                let (p, b) = (unit(lon, lat), brg.to_radians());
                let lo = lon.to_radians();
                let la = lat.to_radians();
                let east = [-lo.sin(), lo.cos(), 0.0];
                let north = [-la.sin() * lo.cos(), -la.sin() * lo.sin(), la.cos()];
                let go = [0, 1, 2].map(|i| east[i] * b.sin() + north[i] * b.cos());
                Plate { axis: crate::grid::cross(p, go), rate, acc: 0.0 }
            }).collect();
            w.plumes = [(-155.5, 19.5), (-18.0, 64.5), (55.5, -21.0), (-110.5, 44.5), (-91.0, -0.5)]
                .iter().map(|p| unit(p.0, p.1)).collect();
            w.year = 4.54e9;
            w.air = Air { n2: 0.78, o2: 0.21, co2: 0.00027, ch4: 7e-7, dust: 0.0, sulphur: 0.0 };
            w.guilds = 0xff;
            w.oxidised = 21;
            w.moons = vec![Moon::new("Luna", 1.0, 60.3, 5.1)];
            crate::fuel::earth(&mut w, unit);
        }
        2 => {
            real_crust(&mut w, MARS);
            w.year = 4.5e9;
            w.air = Air { n2: 0.0002, o2: 0.00001, co2: 0.006, ch4: 0.0, dust: 0.0, sulphur: 0.0 };
            w.p[P::Solar] = 0.43;
            w.p[P::AxialTilt] = 25.2;
            w.chem = dry_chem();
            w.rock.fill(0);
            w.core_heat = 0.05;
            w.water = 0.5;
            w.permafrost = 600.0;
            w.day_len = 24.6;
            // Moon masses in the game's units, distances in radii of Mars. Both are tiny.
            w.moons = vec![Moon::new("Phobos", 1.5e-7, 2.77, 1.1), Moon::new("Deimos", 2.0e-8, 6.92, 0.9)];
            for c in 0..w.grid.n() {
                if w.grid.lat[c / width].abs() > 1.41 {
                    w.ice[c] = 900.0;
                }
            }
        }
        3 => {
            real_crust(&mut w, VENUS);
            w.year = 4.5e9;
            w.air = Air { n2: 3.2, o2: 0.0, co2: 88.0, ch4: 0.0, dust: 0.0, sulphur: 0.0 };
            w.chem = dry_chem();
            w.rock.fill(0);
            w.p[P::Solar] = 1.91;
            w.p[P::SurfaceAlbedo] = 2.4;
            w.p[P::Greenhouse] = 2.0;
            w.p[P::AxialTilt] = 2.6;
            w.p[P::PlateDrift] = 0.1;
            w.water = 0.05;
            w.permafrost = 0.0;
            w.day_len = 2000.0;
            w.zonal.fill(460.0);
            w.cl.fill([460.0, 460.0, 0.01, 0.0]);
        }
        4 => {
            geo::init(&mut w, 0.9);
            w.year = 3.6e9;
            w.air = Air { n2: 0.7, o2: 0.17, co2: 0.003, ch4: 1e-6, dust: 0.0, sulphur: 0.0 };
            w.guilds = 0xff;
            w.oxidised = 21;
            w.p[P::Solar] = 1.7;
            w.cl.fill([38.0, 38.0, 12.0, 60.0]);
            w.zonal.fill(38.0);
            w.p[P::AxialTilt] = 9.0;
            w.p[P::PlateDrift] = 0.4;
            w.core_heat = 0.4;
            w.water = 9.0;
            w.permafrost = 40.0;
            w.day_len = 31.0;
            // A desert buries little shale, so little rots to spend the oxygen.
            w.chem.corg = 1.5e20;
            w.chem.pyr = 2.0e19;
            w.moons = vec![Moon::new("Khamsin", 0.3, 38.0, 12.0)];
        }
        5 => {
            geo::init(&mut w, 0.24);
            w.year = 2.9e9;
            w.air = Air { n2: 0.9, o2: 0.06, co2: 0.0009, ch4: 0.0, dust: 0.0, sulphur: 0.0 };
            w.guilds = 0x1f;
            w.p[P::Solar] = 0.66;
            w.core_heat = 0.30;
            w.p[P::Volcanism] = 0.3;
            w.p[P::AxialTilt] = 17.0;
            w.water = 2900.0;
            w.day_len = 41.0;
            w.moons = vec![Moon::new("Anvil", 2.4, 31.0, 4.0)];
            w.zonal.fill(-40.0);
            w.cl.fill([-40.0, -10.0, 0.1, 20.0]);
        }
        6 => {
            geo::init(&mut w, 0.85);
            w.year = 4.6e9;
            w.air = Air { n2: 0.8, o2: 0.2, co2: 0.03, ch4: 0.0, dust: 0.0, sulphur: 0.0 };
            w.chem = dry_chem();
            w.p[P::Solar] = 0.82;
            w.p[P::CloudFormation] = 0.0;
            w.p[P::Greenhouse] = 2.5;
            w.p[P::Impacts] = 0.0;
            w.p[P::Volcanism] = 0.2;
            w.p[P::PlateDrift] = 0.2;
            w.p[P::AxialTilt] = 45.0;
            w.water = 0.0;
            w.cl.fill([5.0, 5.0, 0.0, 0.0]);
            w.zonal.fill(5.0);
        }
        _ => {
            geo::init(&mut w, 0.31);
            w.chem = Chem::young();
            w.magma = 1.0;
            w.core_heat = 2.0;
            w.steam = 1.0;
            w.day_len = 7.0;
            w.water = w.rng.range(2000.0, 2700.0);
            w.air = Air { n2: 0.7, o2: 0.0, co2: 1.4, ch4: 0.0, dust: 0.0, sulphur: 0.0 };
            w.zonal.fill(1300.0);
            w.cl.fill([1300.0, 1300.0, 5.0, 0.0]);
            w.lava.fill(1.0);
        }
    }
    if w.guilds != 0 {
        fill_sea(&mut w);
    }
    geo::solve_sea(&mut w);
    w.measure();
    w
}

/// Rock-bound inventories of a world with no sea.
fn dry_chem() -> Chem {
    Chem { dic: 1e15, alk: 1e15, ca: 1e16, po4: 1e12, no3: 1e12, so4: 1e14, fe: 0.0, corg: 1e17, ..Chem::young() }
}
/// Scale dissolved inventories so a small or large sea starts at modern salinity.
fn fill_sea(w: &mut World) {
    let k = (w.water / 2690.0) as f64;
    let c = &mut w.chem;
    for x in [&mut c.dic, &mut c.alk, &mut c.ca, &mut c.po4, &mut c.no3, &mut c.so4] {
        *x *= k;
    }
}

fn unit(lon: f32, lat: f32) -> [f32; 3] {
    let (lo, la) = (lon.to_radians(), lat.to_radians());
    [la.cos() * lo.cos(), la.cos() * lo.sin(), la.sin()]
}

fn settle(w: &mut World, steps: usize) {
    for _ in 0..steps {
        climate::step_cpu(w);
        w.measure();
        climate::reservoirs(w);
        if w.preset == 1 {
            // Just enough water for the sea to stand at today's shoreline.
            let g = &w.grid;
            let held: f32 = (0..g.n()).map(|c| (-w.elev[c]).max(0.0) * g.area[c / g.w]).sum();
            w.water = held + w.ice_gel;
        }
        geo::solve_sea(w);
    }
}

/// Choose the ocean's alkalinity so its CO₂ starts in balance with the air.
fn equilibrate(w: &mut World) {
    let kg = (w.water - w.ice_gel).max(1.0) as f64 * 5.1e14 * 1027.0;
    let (mut lo, mut hi) = (0.5 * w.chem.dic / kg, 3.0 * w.chem.dic / kg);
    for _ in 0..40 {
        let alk = 0.5 * (lo + hi);
        let s = crate::chem::carbonate(w.chem.dic / kg, alk, w.chem.ca / kg, w.sea_temp as f64);
        if s.pco2 > w.air.co2 as f64 { lo = alk } else { hi = alk }
    }
    w.chem.alk = 0.5 * (lo + hi) * kg;
}

fn populate(w: &mut World) {
    let n = w.grid.n();
    if w.preset == crate::petal::PRESET {
        for c in 0..n {
            if w.elev[c] >= w.sea {
                (w.flora[c], w.pale[c]) = (0.10, 0.05);
            }
        }
        return;
    }
    let (stage, grade) = match w.preset {
        1 => (4, 4),
        4 => (3, 3),
        5 => (0, 0),
        _ => return,
    };
    w.flora_stage = stage;
    for c in 0..n {
        if w.elev[c] < w.sea {
            w.micro[c] = 0.3;
        }
        w.flora[c] = life::flora_potential(w, c);
        w.fungi[c] = 0.8 * w.flora[c];
    }
    for _ in 0..5 {
        for _ in 0..6 {
            life::step(w);
            w.measure();
        }
        // Plants darken the land and water the air, so the climate must settle with them.
        settle(w, 30);
    }
    equilibrate(w);
    if grade == 0 {
        return;
    }
    // Patchwork of clades: suitability plus regional luck.
    let luck: Vec<u32> = (0..NCLADES).map(|_| w.rng.next_u64() as u32).collect();
    for c in 0..n {
        let d = w.grid.dir[c];
        let score = |id: usize| {
            let s = life::suitability(w, id as u8, c);
            if s < 0.12 { 0.0 } else { s * CLADES[id].vigour * (1.0 + 0.8 * crate::rng::fbm(d, 2.5, 3, luck[id])) }
        };
        let best = (1..NCLADES).filter(|&id| life::commonplace(id)).max_by(|&a, &b| score(a).total_cmp(&score(b))).unwrap();
        if score(best) > 0.0 {
            w.clade[c] = best as u8;
            w.pop[c] = 0.6;
            w.mass[c] = CLADES[best].mass0 + 0.55 * (life::mass_ceiling(w, best as u8, c) - CLADES[best].mass0).max(0.0);
            w.grade[c] = grade - (best % 2) as u8;
            w.best_grade[best] = w.best_grade[best].max(w.grade[c]);
        }
    }
    if w.preset == 1 {
        // Farming peoples in several river lands at once.
        let homes = [(44.0, 33.0), (31.0, 28.0), (110.0, 34.0), (74.0, 28.0), (-98.0, 19.0), (-75.0, -10.0), (6.0, 12.0)];
        crate::rivers::survey(w);
        let fur = 11;
        for (k, h) in homes.iter().enumerate() {
            let start = w.grid.cell_of(unit(h.0, h.1));
            let near = w.grid.disc(start, 0.2);
            w.civ_clade = fur;
            let c = near.iter().map(|x| x.0).max_by(|&a, &b| {
                civ::capacity(w, a, 2.0).total_cmp(&civ::capacity(w, b, 2.0))
            }).unwrap();
            w.clade[c] = fur;
            w.grade[c] = life::SAPIENT;
            w.pop[c] = 0.8;
            if k == 0 {
                civ::found(w, c, 1.985);
                w.events.clear();
            } else {
                let name = ["", "Sennor", "Kethuan", "Harava", "Tlamec", "Quenda", "Adamwe"][k].to_string();
                w.polities.push(civ::Polity { name, tech: 1.94, home: c as u32, alive: true, clade: w.civ_clade, ..Default::default() });
                w.polity[c] = k as u8 + 1;
            }
            w.civ[c] = 0.05;
        }
        w.best_grade[fur as usize] = life::SAPIENT;
    }
}

impl World {
    /// Copy climate, life and people from a coarser copy of the same planet.
    fn adopt(&mut self, s: &World) {
        let (g, k) = (&self.grid, self.grid.w / s.grid.w);
        let from = |c: usize| (c / g.w / k) * s.grid.w + (c % g.w) / k;
        for c in 0..g.n() {
            let f = from(c);
            self.cl[c] = s.cl[f];
            self.ice[c] = s.ice[f];
            self.micro[c] = s.micro[f];
            self.flora[c] = s.flora[f];
            self.pale[c] = s.pale[f];
            self.mirror[c] = s.mirror[f];
            self.fungi[c] = s.fungi[f];
            self.npp[c] = s.npp[f];
            self.height[c] = s.height[f];
            self.mass[c] = s.mass[f];
            if (s.elev[f] < s.sea) == (self.elev[c] < self.sea) {
                self.clade[c] = s.clade[f];
                self.grade[c] = s.grade[f];
                self.kin[c] = s.kin[f];
                self.pop[c] = s.pop[f];
                self.polity[c] = s.polity[f];
                self.civ[c] = s.civ[f] / (k * k) as f32;
            }
        }
        for j in 0..g.h {
            self.zonal[j] = s.zonal[j / k];
        }
        self.flora_stage = s.flora_stage;
        self.mirror_tale = s.mirror_tale;
        self.best_grade = s.best_grade;
        self.civ_clade = s.civ_clade;
        (self.kins, self.kin_rng) = (s.kins.clone(), s.kin_rng.clone());
        for q in &mut self.kins {
            let h = q.place as usize;
            q.place = ((h / s.grid.w * k) * g.w + (h % s.grid.w) * k) as u32;
        }
        self.era = s.era;
        self.polities = s.polities.clone();
        for p in &mut self.polities {
            let h = p.home as usize;
            p.home = ((h / s.grid.w * k) * g.w + (h % s.grid.w) * k) as u32;
        }
        self.chem = s.chem;
        self.sea_temp = s.sea_temp;
        self.water = s.water;
        self.permafrost = s.permafrost;
        self.steam = s.steam;
        self.sea = s.sea;
        self.rng = s.rng.clone();
    }

    /// Goal text and progress 0..1.
    pub fn goal(&self) -> Option<(&'static str, f32)> {
        let s = &self.stats;
        let ocean = 1.0 - s.land;
        let done = match self.preset {
            0 | 1 => {
                let built = self.hoops.iter().fold(self.ark, |a, h| a.max(h.whole()));
                if self.departed || self.hoops.iter().any(|h| h.whole() >= 1.0) { 1.0 } else { (self.lead_tech() / 8.0 * 0.9 + built * 0.1).min(0.99) }
            }
            2 => ((ocean / 0.05).min(1.0) + ((s.temp + 60.0) / 65.0).clamp(0.0, 1.0) + (s.flora_land / 0.1).min(1.0)) / 3.0,
            3 => (((460.0 - s.temp) / 420.0).clamp(0.0, 1.0) + (crate::aims::seas(self) / 0.1).min(1.0)) / 2.0,
            4 => (s.flora_land / 0.333).min(1.0),
            6 => if s.flora < 0.02 { 0.0 } else { ((self.p[P::Solar] - 0.82) / (crate::petal::BRIGHTEST - 0.82)).clamp(0.0, 1.0) },
            _ => (((1.0 - s.ice) / 0.75).clamp(0.0, 1.0) + (s.fauna / 0.01).min(1.0)) / 2.0,
        };
        Some((PRESETS[self.preset as usize].goal, done))
    }
}
