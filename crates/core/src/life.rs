//! Microbes, plants, the animal clades that descend from them, and the stranger ones: forests that
//! think, things that were built, and life of the other hand.

use crate::bio;
use crate::chem::guild;
use crate::kin;
use crate::mirror;
use crate::params::P;
use crate::world::{Kind, World};

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Realm {
    Sea,
    Land,
    /// The water's edge: coasts, shelves, and lowlands full of rivers.
    Shore,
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
    pub way: Way,
    /// Thinks together: the wider and better joined the colony, the quicker it learns.
    pub hive: bool,
}

/// What a clade runs on.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Way {
    Animal,
    /// Lives on light. See `Clade::hive`.
    Green,
    /// Built, not born.
    Machine,
    /// Designed by a people, and able to eat anything.
    Grown,
    /// Built of opposite-handed molecules; see `mirror`.
    Mirror,
}

/// Defaults for the ordinary kind of clade.
const ANIMAL: Clade = Clade { name: "", blurb: "", realm: Realm::Sea, t_opt: 0.0, t_range: 0.0, rain_min: 0.0, o2_min: 9.0, parents: &[], parent_grade: 9, vigour: 0.0, wit: 0.0,
    dispersal: Dispersal::Walk, endotherm: false, mass0: 0.0, mass_max: 0.0, o2_slope: 0.0, way: Way::Animal, hive: false };

/// Numbers are kept in saves and cues, so new clades go at the end.
pub const NCLADES: usize = 25;
/// Not born but built, late in the story of their makers.
pub const MACHINES: u8 = 13;
pub const COMMONROOT: u8 = 20;
pub const BLOOMWEAVE: u8 = 21;
pub const VATKIN: u8 = 22;
pub const WIDDERSHELLS: u8 = 23;
/// What the clades are called on Earth, where the animals are the real ones. What was never born there keeps its own name.
const ON_EARTH: [(u8, &str, &str); 17] = [
    (1, "Sponges", "Vases that strain the sea, the first bodies"), (2, "Jellyfish and corals", "Two layers of cells and a sting"),
    (3, "Crustaceans", "Jointed legs and hard shells"), (4, "Fishes", "Quick swimmers with a spine"), (5, "Cephalopods", "Many-armed, curious and clever"),
    (6, "Insects and spiders", "More kinds than all the rest together"), (7, "Amphibians", "Soft-skinned, tied to wet ground"),
    (8, "Slime moulds", "Crawling colonies that can solve a maze"), (9, "Reptiles", "Scaled sun-baskers"), (10, "Birds", "Feathered, and at home anywhere"),
    (11, "Mammals", "Warm-blooded, furred, and good with cold"), (12, "Ants, bees and termites", "Hive-builders that think together"),
    (14, "Whales", "Warm-blooded giants gone back to the sea"), (15, "Sea turtles and sea snakes", "Reptiles gone back to the sea"),
    (16, "Penguins and auks", "Birds that traded the air for cold water"), (17, "Water insects", "Six legs, gone back to still water"),
    (19, "Mudskippers and lungfishes", "Fish that can do without the water for a while"),
];
/// A clade's name and what it is, on this world.
pub fn called(earth: bool, id: u8) -> (&'static str, &'static str) {
    let k = &CLADES[id as usize];
    ON_EARTH.iter().find(|e| earth && e.0 == id).map_or((k.name, k.blurb), |e| (e.1, e.2))
}
/// What its peoples are called.
pub fn folk(earth: bool, id: u8) -> &'static str {
    if earth && id == 11 { "Humans" } else { called(earth, id).0 }
}
/// Clades a world like Earth may hold today.
pub fn commonplace(id: usize) -> bool {
    CLADES[id].way == Way::Animal && id != 0 && id != 18
}
#[rustfmt::skip]
pub const CLADES: [Clade; NCLADES] = [
    Clade { name: "None", blurb: "", realm: Realm::Sea, t_opt: 0.0, t_range: 0.0, rain_min: 0.0, o2_min: 9.0, parents: &[], parent_grade: 9, vigour: 0.0, wit: 0.0,
        dispersal: Dispersal::Walk, endotherm: false, mass0: 0.0, mass_max: 0.0, o2_slope: 0.0, ..ANIMAL },
    Clade { name: "Siphonids", blurb: "Rooted filter-feeders, the first bodies", realm: Realm::Sea, t_opt: 18.0, t_range: 22.0, rain_min: 0.0, o2_min: 0.004, parents: &[], parent_grade: 0, vigour: 0.7, wit: 0.25,
        dispersal: Dispersal::Diffuse, endotherm: false, mass0: -3.5, mass_max: 0.5, o2_slope: 1.5, ..ANIMAL },
    Clade { name: "Medusids", blurb: "Drifting bells with a sting", realm: Realm::Sea, t_opt: 20.0, t_range: 22.0, rain_min: 0.0, o2_min: 0.008, parents: &[1], parent_grade: 2, vigour: 0.8, wit: 0.35,
        dispersal: Dispersal::Diffuse, endotherm: false, mass0: -2.5, mass_max: 1.5, o2_slope: 1.0, ..ANIMAL },
    Clade { name: "Carapids", blurb: "Jointed crawlers in hard shells", realm: Realm::Sea, t_opt: 16.0, t_range: 24.0, rain_min: 0.0, o2_min: 0.02, parents: &[1], parent_grade: 3, vigour: 0.9, wit: 0.55,
        dispersal: Dispersal::Walk, endotherm: false, mass0: -3.0, mass_max: 0.7, o2_slope: 2.0, ..ANIMAL },
    Clade { name: "Finbacks", blurb: "Quick swimmers with a spine", realm: Realm::Sea, t_opt: 14.0, t_range: 24.0, rain_min: 0.0, o2_min: 0.04, parents: &[2, 3], parent_grade: 3, vigour: 1.05, wit: 0.7,
        dispersal: Dispersal::Levy, endotherm: false, mass0: -2.0, mass_max: 4.0, o2_slope: 1.5, ..ANIMAL },
    Clade { name: "Inkwits", blurb: "Many-armed, curious and clever", realm: Realm::Sea, t_opt: 17.0, t_range: 20.0, rain_min: 0.0, o2_min: 0.05, parents: &[3], parent_grade: 4, vigour: 1.05, wit: 1.15,
        dispersal: Dispersal::Walk, endotherm: false, mass0: -1.5, mass_max: 2.5, o2_slope: 1.5, ..ANIMAL },
    Clade { name: "Skitterlings", blurb: "Six-legged swarms, first ashore", realm: Realm::Land, t_opt: 23.0, t_range: 20.0, rain_min: 180.0, o2_min: 0.06, parents: &[3], parent_grade: 3, vigour: 0.75, wit: 0.5,
        dispersal: Dispersal::Levy, endotherm: false, mass0: -5.5, mass_max: -1.2, o2_slope: 3.5, ..ANIMAL },
    Clade { name: "Mudwalkers", blurb: "Soft-skinned, tied to wet ground", realm: Realm::Land, t_opt: 22.0, t_range: 15.0, rain_min: 600.0, o2_min: 0.07, parents: &[4, 19], parent_grade: 3, vigour: 0.9, wit: 0.6,
        dispersal: Dispersal::Walk, endotherm: false, mass0: -2.0, mass_max: 2.4, o2_slope: 1.0, ..ANIMAL },
    Clade { name: "Mycelids", blurb: "Wandering fungal colonies", realm: Realm::Land, t_opt: 16.0, t_range: 18.0, rain_min: 700.0, o2_min: 0.05, parents: &[6], parent_grade: 3, vigour: 0.85, wit: 0.9,
        dispersal: Dispersal::Eden, endotherm: false, mass0: -1.0, mass_max: 3.0, o2_slope: 0.5, hive: true, ..ANIMAL },
    Clade { name: "Scalebacks", blurb: "Armoured sun-baskers of the dry lands", realm: Realm::Land, t_opt: 27.0, t_range: 17.0, rain_min: 100.0, o2_min: 0.08, parents: &[7], parent_grade: 3, vigour: 1.05, wit: 0.75,
        dispersal: Dispersal::Walk, endotherm: false, mass0: -1.5, mass_max: 4.8, o2_slope: 1.0, ..ANIMAL },
    Clade { name: "Plumewings", blurb: "Feathered flyers, at home anywhere", realm: Realm::Land, t_opt: 17.0, t_range: 26.0, rain_min: 200.0, o2_min: 0.11, parents: &[9], parent_grade: 3, vigour: 0.98, wit: 1.0,
        dispersal: Dispersal::Levy, endotherm: true, mass0: -1.8, mass_max: 1.8, o2_slope: 1.0, ..ANIMAL },
    Clade { name: "Furbearers", blurb: "Warm-blooded and good with cold", realm: Realm::Land, t_opt: 13.0, t_range: 26.0, rain_min: 180.0, o2_min: 0.1, parents: &[7, 9], parent_grade: 3, vigour: 1.02, wit: 1.1,
        dispersal: Dispersal::Walk, endotherm: true, mass0: -2.0, mass_max: 4.0, o2_slope: 0.8, ..ANIMAL },
    Clade { name: "Loomkin", blurb: "Hive-builders that think together", realm: Realm::Land, t_opt: 24.0, t_range: 18.0, rain_min: 300.0, o2_min: 0.09, parents: &[6], parent_grade: 5, vigour: 1.0, wit: 1.1,
        dispersal: Dispersal::Eden, endotherm: false, mass0: -4.0, mass_max: 0.5, o2_slope: 3.0, hive: true, ..ANIMAL },
    Clade { name: "Wrights", blurb: "Self-mending machines, left behind and still building", realm: Realm::Land, t_opt: 10.0, t_range: 110.0, rain_min: 0.0, o2_min: 9.0, parents: &[], parent_grade: 9, vigour: 0.92, wit: 0.9,
        dispersal: Dispersal::Walk, endotherm: false, mass0: 1.0, mass_max: 2.0, o2_slope: 0.0, way: Way::Machine, ..ANIMAL },
    // Back to the water.
    Clade { name: "Deepsingers", blurb: "Warm-blooded giants gone back to the sea", realm: Realm::Sea, t_opt: 8.0, t_range: 30.0, rain_min: 0.0, o2_min: 0.1, parents: &[11], parent_grade: 3, vigour: 1.0, wit: 1.1,
        dispersal: Dispersal::Levy, endotherm: true, mass0: 1.5, mass_max: 5.1, o2_slope: 0.5, ..ANIMAL },
    Clade { name: "Tidebacks", blurb: "Armoured swimmers that still nest on warm beaches", realm: Realm::Shore, t_opt: 26.0, t_range: 14.0, rain_min: 0.0, o2_min: 0.07, parents: &[9], parent_grade: 3, vigour: 0.95, wit: 0.5,
        dispersal: Dispersal::Diffuse, endotherm: false, mass0: 0.0, mass_max: 2.9, o2_slope: 0.8, ..ANIMAL },
    Clade { name: "Floewings", blurb: "Flyers that traded the air for cold water", realm: Realm::Shore, t_opt: -2.0, t_range: 18.0, rain_min: 0.0, o2_min: 0.11, parents: &[10], parent_grade: 3, vigour: 1.0, wit: 0.85,
        dispersal: Dispersal::Levy, endotherm: true, mass0: 0.0, mass_max: 1.7, o2_slope: 0.8, ..ANIMAL },
    Clade { name: "Pondstriders", blurb: "Six-legged swarms gone back to still water", realm: Realm::Shore, t_opt: 21.0, t_range: 17.0, rain_min: 0.0, o2_min: 0.07, parents: &[6], parent_grade: 2, vigour: 0.7, wit: 0.5,
        dispersal: Dispersal::Levy, endotherm: false, mass0: -5.0, mass_max: -1.6, o2_slope: 3.5, ..ANIMAL },
    // Out of it.
    Clade { name: "Mantlewalkers", blurb: "Many-armed climbers of the wet forests", realm: Realm::Land, t_opt: 22.0, t_range: 13.0, rain_min: 900.0, o2_min: 0.08, parents: &[5], parent_grade: 4, vigour: 1.0, wit: 1.1,
        dispersal: Dispersal::Walk, endotherm: false, mass0: -1.0, mass_max: 2.6, o2_slope: 1.2, ..ANIMAL },
    Clade { name: "Mudfins", blurb: "Fish that walk on their elbows between the tides", realm: Realm::Shore, t_opt: 23.0, t_range: 16.0, rain_min: 0.0, o2_min: 0.05, parents: &[4], parent_grade: 2, vigour: 0.75, wit: 0.35,
        dispersal: Dispersal::Walk, endotherm: false, mass0: -2.0, mass_max: 1.5, o2_slope: 1.0, ..ANIMAL },
    // Green minds. Each is one body, and thinks as well as it is joined up.
    Clade { name: "Commonroot", blurb: "One tree that is a whole forest, thinking through its roots", realm: Realm::Land, t_opt: 12.0, t_range: 17.0, rain_min: 450.0, o2_min: 0.1, parents: &[], parent_grade: 0, vigour: 0.95, wit: 1.0,
        dispersal: Dispersal::Walk, endotherm: false, mass0: 3.0, mass_max: 6.8, o2_slope: 0.0, way: Way::Green, hive: true },
    Clade { name: "Bloomweave", blurb: "A mat of algae with signals running through it", realm: Realm::Sea, t_opt: 19.0, t_range: 20.0, rain_min: 0.0, o2_min: 0.02, parents: &[], parent_grade: 0, vigour: 0.8, wit: 0.8,
        dispersal: Dispersal::Levy, endotherm: false, mass0: 1.0, mass_max: 5.5, o2_slope: 0.0, way: Way::Green, hive: true },
    // Grown to order.
    Clade { name: "Vatkin", blurb: "Designed life, escaped from its designers", realm: Realm::Land, t_opt: 20.0, t_range: 30.0, rain_min: 120.0, o2_min: 0.04, parents: &[], parent_grade: 0, vigour: 0.97, wit: 0.95,
        dispersal: Dispersal::Levy, endotherm: true, mass0: 0.0, mass_max: 2.5, o2_slope: 0.5, way: Way::Grown, hive: false },
    // The other hand.
    Clade { name: "Widdershells", blurb: "Mirror-handed grazers of mirror seas", realm: Realm::Sea, t_opt: 18.0, t_range: 24.0, rain_min: 0.0, o2_min: 0.006, parents: &[], parent_grade: 0, vigour: 1.0, wit: 0.55,
        dispersal: Dispersal::Walk, endotherm: false, mass0: -2.5, mass_max: 2.5, o2_slope: 1.5, way: Way::Mirror, hive: false },
    Clade { name: "Widderkin", blurb: "Mirror-handed browsers of mirror woods", realm: Realm::Land, t_opt: 20.0, t_range: 24.0, rain_min: 250.0, o2_min: 0.08, parents: &[23], parent_grade: 3, vigour: 1.0, wit: 1.0,
        dispersal: Dispersal::Walk, endotherm: false, mass0: -1.5, mass_max: 3.5, o2_slope: 1.0, way: Way::Mirror, hive: false },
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
    ColdDesert, Steppe, DrySummer, Monsoon, MistForest, Alpine,
}
pub const NBIOMES: usize = 22;
pub const BIOMES: [(&str, [u8; 3]); NBIOMES] = [
    ("Magma", [226, 82, 30]), ("Deep sea", [22, 50, 92]), ("Shelf sea", [48, 112, 140]),
    ("Sea ice", [196, 220, 230]), ("Ice sheet", [240, 245, 250]), ("Bare rock", [128, 112, 100]),
    ("Polar barrens", [160, 164, 160]), ("Desert", [218, 186, 122]), ("Tundra", [150, 158, 120]),
    ("Boreal forest", [54, 96, 80]), ("Woodland", [84, 134, 66]), ("Grassland", [164, 182, 88]),
    ("Scrub", [180, 158, 96]), ("Savanna", [196, 176, 74]), ("Rainforest", [24, 96, 48]),
    ("Wetland", [72, 124, 104]), ("Cold desert", [196, 172, 156]), ("Steppe", [200, 190, 120]),
    ("Dry-summer woodland", [142, 148, 70]), ("Monsoon forest", [52, 124, 60]), ("Mist forest", [40, 104, 92]),
    ("Alpine meadow", [140, 176, 140]),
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
    let class = crate::koppen::at(w, c);
    if v < 0.06 {
        return if class == 29 || t < -8.0 { Biome::PolarBarrens } else if class == 4 { Biome::ColdDesert } else if r < 250.0 { Biome::Desert } else { Biome::Rock };
    }
    crate::koppen::zone(class, h, r)
}

/// Whether a cell is at the water's edge.
pub fn edge(w: &World, c: usize) -> bool {
    let h = w.elev[c] - w.sea;
    let beside = |sea: bool| (0..8).any(|k| (w.elev[w.grid.nb(c, k)] < w.sea) == sea);
    if h < 0.0 { h > -300.0 || beside(false) } else { (h < 120.0 && w.cl[c][3] > 1100.0) || beside(true) }
}
/// Whether a clade of this realm can stand (or float) in a cell at all.
pub fn at_home(w: &World, realm: Realm, c: usize) -> bool {
    match realm {
        Realm::Sea => w.elev[c] < w.sea,
        Realm::Land => w.elev[c] >= w.sea,
        Realm::Shore => edge(w, c),
    }
}
/// Living things of the sea that a clade could eat here, 0..1.
pub fn catch(w: &World, way: Way, c: usize) -> f32 {
    if w.elev[c] >= w.sea {
        return 0.0;
    }
    (w.micro[c] * 1.3 * (1.0 + (w.elev[c] - w.sea) / 9000.0) * mirror::edible(w, way, c)).clamp(0.0, 1.0)
}
/// The best fishing within reach of the shore.
pub fn fishing(w: &World, way: Way, c: usize) -> f32 {
    (0..8).map(|k| catch(w, way, w.grid.nb(c, k))).fold(0.0, f32::max)
}
/// Primary production that feeds a clade in this cell, kg C/m²/yr.
pub fn larder(w: &World, id: u8, c: usize) -> f32 {
    if CLADES[id as usize].realm != Realm::Shore || w.elev[c] < w.sea {
        return w.npp[c];
    }
    (0..8).map(|k| w.grid.nb(c, k)).filter(|&n| w.elev[n] < w.sea).map(|n| w.npp[n]).fold(w.npp[c], f32::max)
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
    if w.air.o2 < k.o2_min || !at_home(w, k.realm, c) {
        return 0.0;
    }
    let range = k.t_range * w.p[P::ThermalTolerance].max(0.05);
    let x = (w.temp(c) - k.t_opt) / range;
    let heat = (1.0 - x * x).max(0.0);
    if heat == 0.0 {
        return 0.0;
    }
    let wet = || ((w.cl[c][3] - 0.5 * k.rain_min) / (0.5 * k.rain_min + 100.0)).clamp(0.0, 1.0);
    let browse = || wet() * (w.flora[c] * 1.8).min(1.0) * mirror::edible(w, k.way, c);
    let food = match (k.way, k.realm) {
        // A forest that can hold hands: tall, close and wired together by fungi.
        (Way::Green, Realm::Land) => browse() * (w.height[c] / 12.0).min(1.0) * (0.4 + 0.6 * w.fungi[c].min(1.0)),
        // Mats need light, and hold together best over shallow ground.
        (Way::Green, _) => (catch(w, k.way, c) * 1.6).min(1.0) * (1.0 + h / 2500.0).clamp(0.5, 1.0),
        (_, Realm::Sea) => catch(w, k.way, c),
        (_, Realm::Land) => browse(),
        (_, Realm::Shore) if h < 0.0 => catch(w, k.way, c),
        (_, Realm::Shore) => browse().max(0.9 * fishing(w, k.way, c)),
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
    let tainted = w.mirror_tale != 0 && w.mirror_tale != mirror::GONE;
    let pace = w.evolution();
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
            if w.mirror[c] != w.mirror[nb] && flow > 0.0 {
                // Settlers bring their handedness with them.
                let there = w.micro[nb] + if sea { 0.0 } else { w.flora[nb] };
                w.mirror[nb] += (w.mirror[c] - w.mirror[nb]) * flow / (there + flow);
            }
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
        if tainted {
            mirror::sort(w, c, pace);
        }
        fauna(w, c, repro);
    }
    mirror::step(w);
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
            w.mirror[nb] = w.mirror[c];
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
    let open = |w: &World, k: usize| at_home(w, realm, k);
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
    // A clone lives on its own light and grows for as long as it is let.
    let food = if k.way == Way::Green { 0.0 } else { 0.75 * (larder(w, id, c).max(1e-4) / 0.35).log10() };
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
    // A clone is as heavy as a forest but lives at the pace of its stems.
    let quick = if k.way == Way::Green { 1.0 } else { kg.powf(-0.25).clamp(0.25, 2.2) };
    let s = suitability(w, id, c);
    let grade = w.grade[c];
    // Damuth: big animals are few. Below about fifty in a cell, chance finishes them.
    let heads = bio::density(larder(w, id, c), kg, w.temp(c), k.endotherm) * w.grid.area[c / w.grid.w] * 5.1e8;
    let viable = if matches!(k.way, Way::Machine | Way::Green) { 1.0 } else { (heads / 50.0).min(1.0) };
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
        // Each kind has a weight of its own that its bodies come back to.
        let pull = kin::build(w, c).map_or(0.0, |m| 0.12 * (m - w.mass[c]) * w.evolution());
        w.mass[c] = (w.mass[c] + step + 0.004 + pull).clamp(k.mass0 - 1.0, mass_ceiling(w, id, c));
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
        if grade == SAPIENT - 1 && (k.wit < 0.5 || w.civ_clade != 0 || w.dawn_clade != 0 || (w.departed && k.way != Way::Machine)) {
            return;
        }
        let near = |s: u32| crate::grid::dot(w.grid.dir[s as usize], w.grid.dir[c]) > 0.985;
        let spark = if w.sparks.iter().any(|s| near(s.0)) { 30.0 } else { 1.0 };
        let scale = 32768.0 / w.grid.n() as f32;
        // One mind in many bodies needs the bodies to touch.
        let joined = if k.hive {
            let kin = (0..8).filter(|&i| w.clade[w.grid.nb(c, i)] == id).count() as f32 / 8.0;
            // A grove lives for ten thousand years and forgets nothing.
            let memory = if k.way == Way::Green { 4.0 } else { 1.0 };
            memory * (0.2 + 0.9 * kin * kin) * (w.stats.clades[id as usize] / 0.02).sqrt().clamp(0.3, 2.0)
        } else {
            1.0
        };
        // Many kinds get clever. For the last step, wit counts far more than numbers.
        let leap = if grade == SAPIENT - 1 { 1.2 * k.wit * k.wit } else { 1.0 };
        let odds = 1.6e-5 * joined * leap * w.evolution() * scale * spark * k.wit * quick.sqrt() * w.p[P::Advancement] * (0.4 + 0.6 * w.p[P::Mutation])
            / (0.4 + 0.35 * grade as f32);
        if w.rng.chance(odds) {
            if grade + 1 == SAPIENT {
                // Not in one leap: the clock slows to watch it happen, in `civ::dawn`.
                w.dawn_clade = id;
                w.dawn = 0.0;
                w.era = w.year;
                w.event(Kind::Life, 2, Some(c), "life.dawn", match k.way {
                    Way::Green => format!("Something is running through the {}, root to root and thread to thread. It has begun to remember.", called(w.preset == 1, id).0),
                    Way::Machine => "The Wrights have begun to rewrite themselves.".into(),
                    _ => format!("Some {} have begun to shape stones. Their brains are growing.", called(w.preset == 1, id).0),
                });
                return;
            }
            w.grade[c] = grade + 1;
            if grade + 1 > w.best_grade[id as usize] {
                w.best_grade[id as usize] = grade + 1;
                let msg = format!("{} have become {}.", called(w.preset == 1, id).0, GRADES[grade as usize + 1].to_lowercase());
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
    // Plagues and hunters follow whatever is common, so the rare always have a little room.
    let luck = |id: u8| 1.0 + 0.3 * (-w.stats.clades[id as usize] / 0.02).exp();
    // Whole ranges shift over thousands of years. In the years of peoples, others stay where they are unless they are failing.
    let held = w.clade[nb];
    if held != 0 && held != id && w.dt < 0.01 && w.pop[nb] > 0.12 && !w.kin_rng.chance(0.004) {
        return;
    }
    let me = fit * k.vigour * luck(id) * (1.0 + 0.07 * grade as f32);
    let other = w.clade[nb];
    let win = if other == 0 {
        true
    } else if other == id {
        if w.kin[c] == w.kin[nb] {
            // Interbreeding pulls neighbouring body sizes together.
            w.mass[nb] += 0.3 * (w.mass[c] - w.mass[nb]);
        } else if kin::ousts(w, c, nb) {
            w.kin[nb] = w.kin[c];
        }
        grade > w.grade[nb]
    } else if k.way == Way::Green && CLADES[other as usize].way != Way::Green {
        // Roots and mats do not fight animals for a place. They take whatever ground suits them...
        fit * w.rng.range(0.5, 1.3) > 0.5
    } else if CLADES[other as usize].way == Way::Green && k.way != Way::Green {
        // ...and lose it when it no longer does.
        suitability(w, other, nb) < 0.25 && w.rng.chance(0.5)
    } else {
        let o = suitability(w, other, nb) * CLADES[other as usize].vigour * luck(other) * (1.0 + 0.07 * w.grade[nb] as f32);
        me * w.rng.range(0.7, 1.3) > o * 1.05
    };
    if win {
        if other != id {
            w.kin[nb] = w.kin[c];
        }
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
        // Crusts and mosses never cover much, least of all where carbon is scarce.
        1 => w.air.o2 > 0.03 && w.stats.flora_land > 0.012,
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
    let crosses = |d: &Clade| match d.parents.first() {
        Some(&p) => (CLADES[p as usize].realm == Realm::Sea) != (d.realm == Realm::Sea),
        None => false,
    };
    for id in 1..NCLADES as u8 {
        if w.stats.clades[id as usize] > 0.0 || w.civ_clade == id || !w.rng.chance(match &CLADES[id as usize] {
            d if d.realm != Realm::Sea || crosses(d) => rate * shore,
            // Wiring a whole meadow of cells into one mind is a rare trick.
            d if d.way == Way::Green => rate * 0.3,
            _ => rate,
        }) {
            continue;
        }
        let d = &CLADES[id as usize];
        if w.air.o2 < d.o2_min {
            continue;
        }
        for _ in 0..200 {
            let c = w.rng.below(w.grid.n());
            let rooted = cradle(w, id, c)
                || (d.parents.contains(&w.clade[c]) && w.grade[c] >= d.parent_grade && w.pop[c] > 0.3);
            if !rooted {
                continue;
            }
            // Coming ashore, or going back, means stepping into a neighbouring cell.
            let mut spot = None;
            for (di, dj) in [(0, 0), (1, 0), (-1, 0), (0, 1), (0, -1), (3, 0), (-3, 0), (0, 3), (0, -3)] {
                let nb = w.grid.off(c, di, dj);
                if w.civ[nb] == 0.0 && suitability(w, id, nb) > 0.3 {
                    spot = Some(nb);
                    break;
                }
            }
            if let Some(nb) = spot {
                // Children start a little behind their parents, not back at the beginning.
                let grade = if d.parents.is_empty() { 1 } else { w.grade[c].clamp(2, 4) - 1 };
                let seen = w.best_grade[id as usize] > 0;
                settle(w, id, nb, 0.03, grade);
                let msg = if seen { format!("{} have evolved a second time.", called(w.preset == 1, id).0) } else { let (n, b) = called(w.preset == 1, id); format!("A new clade: {n}. {b}.") };
                w.event(Kind::Life, if seen { 1 } else { 2 }, Some(nb), if seen { "life.again".to_string() } else { format!("clade.{id}") }, msg);
                break;
            }
        }
    }
}

/// Where a clade with no parents among the animals can begin.
fn cradle(w: &World, id: u8, c: usize) -> bool {
    let sea = w.elev[c] < w.sea;
    match id {
        1 => w.micro[c] * (1.0 - w.mirror[c]) > 0.3,
        COMMONROOT => !sea && w.flora_stage >= 3 && w.flora[c] > 0.5 && w.fungi[c] > 0.4 && w.height[c] > 12.0,
        BLOOMWEAVE => sea && w.guilds & (1 << guild::ALGAE) != 0 && w.micro[c] > 0.5 && w.elev[c] - w.sea > -400.0,
        WIDDERSHELLS => sea && w.mirror[c] > 0.6 && w.micro[c] > 0.2,
        _ => false,
    }
}

pub fn seed_clade(w: &mut World, id: u8, c: usize, radius: f32) {
    settle(w, id, c, radius, 1);
}
/// Put a clade down where it can live, already as clever as `grade`.
pub fn settle(w: &mut World, id: u8, c: usize, radius: f32, grade: u8) {
    w.best_grade[id as usize] = w.best_grade[id as usize].max(grade);
    for (k, _) in w.grid.disc(c, radius) {
        if suitability(w, id, k) > 0.12 && w.civ[k] == 0.0 {
            w.clade[k] = id;
            w.grade[k] = grade;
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
            w.mirror[c] = w.grid.nb4(c).iter().filter(|&&n| w.elev[n] < w.sea).map(|&n| w.mirror[n].round()).fold(0.0, f32::max);
            left -= 1;
            if left == 0 {
                break;
            }
        }
    }
}
