//! Peoples, energy, effort, war, plague and the way out.

use crate::life::{self, CLADES, NCLADES, Realm, SAPIENT, Way};
use crate::params::P;
use crate::world::{Kind, World};

pub const AGES: [&str; 9] =
    ["Wild", "Ember", "Furrow", "Bronze", "Sail", "Steam", "Atom", "Current", "Starward"];
pub const MAX_POLITIES: usize = 12;

#[derive(Clone, Debug, PartialEq, Default)]
pub struct Polity {
    pub name: String,
    /// Age index plus progress toward the next.
    pub tech: f32,
    pub pop: f32,
    pub cells: u32,
    pub home: u32,
    /// 0 calm .. 1 revolt.
    pub unrest: f32,
    /// Index + 1 of the enemy, or 0.
    pub war: u8,
    pub alive: bool,
}

#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Economy {
    pub demand: f32,
    /// Output by source: biomass, sun & wind, water & geothermal, fossil, nuclear.
    pub supply: [f32; 5],
    pub met: f32,
    pub emissions_ppm: f32,
    /// How far wood, peat, coal and oil within reach would cover the need, 0..1.
    pub fuel: [f32; 4],
}

const NAMES_A: [&str; 16] = ["Va", "Tor", "Ily", "Kesh", "Mar", "Oru", "Sen", "Bal", "Dra", "Eth", "Quo", "Lum", "Hae", "Nor", "Zi", "Pel"];
const NAMES_B: [&str; 12] = ["ra", "en", "min", "dor", "ani", "ush", "or", "ela", "ik", "oma", "yn", "ast"];
const NAMES_C: [&str; 8] = ["", "ia", "gar", "n", "is", "u", "eth", "mar"];

pub fn new_polity(w: &mut World, home: usize, tech: f32) -> Polity {
    let name = format!("{}{}{}", NAMES_A[w.rng.below(16)], NAMES_B[w.rng.below(12)], NAMES_C[w.rng.below(8)]);
    Polity { name, tech, home: home as u32, alive: true, ..Default::default() }
}

/// People (millions) one cell can feed.
pub fn capacity(w: &World, c: usize, tech: f32) -> f32 {
    let k = &CLADES[w.civ_clade as usize % NCLADES];
    let sea = w.elev[c] < w.sea;
    let t = w.temp(c);
    // Tools widen the range a people can live in.
    let range = (k.t_range + 2.2 * tech) * (0.4 + 0.6 * w.p[P::ThermalTolerance]);
    let x = (t - k.t_opt) / range;
    let comfort = (1.0 - x * x).max(0.0);
    // Those who live by the water's edge farm the shallows as well, and learn to live inland.
    let shoal = k.realm == Realm::Shore && sea && w.elev[c] - w.sea > -400.0;
    let land = if k.realm == Realm::Sea || shoal {
        if !sea { return 0.0 }
        w.micro[c] * (1.0 + (w.elev[c] - w.sea) / 4000.0).max(0.02) * crate::mirror::edible(w, k.way, c)
    } else {
        if sea || (k.realm == Realm::Shore && tech < 2.0 && !life::edge(w, c)) { return 0.0 }
        let wet = (w.cl[c][3] / 700.0).min(1.0) + 0.04 * tech / 8.0;
        // Fresh grass after a fire feeds more game than the forest it replaced.
        let wet = wet * if tech < 2.2 { 1.0 + 0.8 * w.worked[c] } else { 1.0 };
        let fish = if k.realm == Realm::Shore { 0.6 * life::fishing(w, k.way, c) } else { 0.0 };
        if k.way == Way::Machine { 0.5 } else { (wet * (0.15 + 0.85 * w.flora[c].min(1.0)).min(1.0) * crate::mirror::edible(w, k.way, c)).max(fish) }
    };
    let i = tech as usize;
    let by_age = [0.0, 0.004, 0.05, 0.12, 0.22, 0.6, 1.4, 2.0, 2.2, 2.2];
    let yield_ = by_age[i] + (by_age[i + 1] - by_age[i]) * tech.fract();
    let farm = 0.5 + 0.5 * w.p.effort(P::EfFarming).min(2.5);
    let j = c / w.grid.w;
    let size = w.grid.area[j] * 32768.0;
    comfort * land * yield_ * farm * size * (1.0 - 0.5 * w.haze[c].min(1.0))
}

/// Awaken a people at a sapient population.
pub fn found(w: &mut World, c: usize, tech: f32) {
    w.civ_clade = w.clade[c];
    if w.dawn_clade == 0 {
        w.era = w.year;
    }
    (w.dawn_clade, w.dawn) = (0, 0.0);
    let p = new_polity(w, c, tech);
    let k = &CLADES[w.civ_clade as usize];
    let feat = match Voice::of(w) {
        Voice::Sea => "have learned to work the heat of the vents",
        Voice::Green => "has learned to call fire, and to turn it aside",
        Voice::Machine => "have found the libraries, and can read them",
        Voice::Land => "have tamed fire",
    };
    let first = if w.departed { "heirs of an empty world" } else { "first people of this world" };
    let msg = format!("{} {feat}. The {} are the {first}.", k.name, p.name);
    w.polities = vec![p];
    w.polity[c] = 1;
    w.civ[c] = 0.01;
    let cue = match Voice::of(w) { Voice::Sea => "sea.fire", Voice::Machine => "civ.heirs", _ => "civ.fire" };
    w.event(Kind::Civ, 3, Some(c), cue, msg);
}

/// Who is telling the story decides how it is told.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
enum Voice {
    Land,
    Sea,
    Green,
    Machine,
}
impl Voice {
    fn of(w: &World) -> Voice {
        let k = &CLADES[w.civ_clade as usize];
        match (k.way, k.realm) {
            (_, Realm::Sea) => Voice::Sea,
            (Way::Green, _) => Voice::Green,
            (Way::Machine, _) => Voice::Machine,
            _ => Voice::Land,
        }
    }
    /// Entering each age.
    fn age(self, n: usize) -> &'static str {
        let land = ["", "", "have planted the first fields.", "are casting bronze and raising walls.",
            "have put to sea in search of the edge of the world.", "have built engines. Smoke is climbing over the cities.",
            "have split the atom.", "have learned to run a world on light and wind.", "are building arks in orbit."];
        let sea = ["", "", "have planted the first kelp fields.", "", "have mapped every current of the ocean.", "have harnessed the vents to engines.", "", "", ""];
        let green = ["", "", "have taught beasts to carry their seed where they want it.", "are drawing copper up through their roots and laying it down as wire.",
            "have set seed upon every wind, and learned what lies across the sea.", "have grown engines that run on sap and sun.",
            "", "", "are ripening seeds that can cross the dark between worlds."];
        let own = match self { Voice::Sea => sea[n], Voice::Green => green[n], _ => "" };
        if own.is_empty() { land[n] } else { own }
    }
    fn milestones(self) -> [(f32, &'static str); 13] {
        match self {
            Voice::Sea => SEA_MILESTONES,
            Voice::Green => GREEN_MILESTONES,
            _ => MILESTONES,
        }
    }
}

/// From clever to sapient, about a quarter of a million years, then some tens of thousands
/// more until somebody keeps a fire.
fn dawn(w: &mut World) {
    let id = w.dawn_clade;
    if id == 0 {
        return;
    }
    // The tick that lit the first spark was still a geological one.
    if w.dt > 0.02 {
        return;
    }
    let years = w.dt * 1e6;
    let way = CLADES[id as usize].way;
    let haste = w.p[P::Advancement].max(0.1) * if w.sparks.is_empty() { 1.0 } else { 4.0 }
        // Machines need no generations.
        * if way == Way::Machine { 20.0 } else { 1.0 };
    let need = if w.dawn < 1.0 { SAPIENT - 1 } else { SAPIENT };
    // The best-fed land of the most able.
    w.civ_clade = id;
    let best = (0..w.grid.n())
        .filter(|&c| w.clade[c] == id && w.grade[c] >= need && w.pop[c] > 0.1)
        .max_by(|&a, &b| capacity(w, a, 1.0).total_cmp(&capacity(w, b, 1.0)));
    w.civ_clade = 0;
    let name = CLADES[id as usize].name;
    let Some(c) = best else {
        (w.dawn_clade, w.dawn) = (0, 0.0);
        w.event(Kind::Life, 2, None, "life.dawn-lost", format!("The last of the toolmaking {name} have died. The stones they shaped lie where they fell."));
        return;
    };
    if w.dawn < 1.0 {
        w.dawn += years / 250_000.0 * haste;
        if w.dawn >= 1.0 {
            for (k, _) in w.grid.disc(c, 0.05) {
                if w.clade[k] == id {
                    w.grade[k] = SAPIENT;
                }
            }
            w.best_grade[id as usize] = SAPIENT;
            w.event(Kind::Life, 3, Some(c), "life.sapience", format!("{name} are looking back at the stars. Sapience has arrived."));
        }
    } else {
        // No flame without air to feed it and something dry to burn. Sea peoples use hot vents,
        // and machines were made by somebody who had already been through all that.
        let sea = CLADES[id as usize].realm == Realm::Sea;
        let spark = if sea || way == Way::Machine { 1.0 } else { crate::fuel::flame(w) * (w.stats.flora_land * 10.0).min(1.0) };
        if w.rng.chance(years / 40_000.0 * haste * spark) {
            found(w, c, if way == Way::Machine { 6.0 } else { 1.0 });
        } else if spark < 0.05 {
            w.dawn += years / 400_000.0;
            if w.dawn > 2.0 {
                for c in 0..w.grid.n() {
                    w.grade[c] = w.grade[c].min(SAPIENT - 1);
                }
                w.best_grade[id as usize] = SAPIENT - 1;
                (w.dawn_clade, w.dawn) = (0, 0.0);
                w.event(Kind::Life, 2, Some(c), "life.no-flame", format!("The {name} had the wit for it, but nothing on this world will hold a flame. Without fire, big brains cost too much to feed."));
            }
        }
    }
}

pub fn step(w: &mut World) {
    let n = w.grid.n();
    if w.civ_clade == 0 {
        for c in 0..n {
            crate::fuel::rest(w, c, w.dt * 1e6);
        }
        dawn(w);
        return;
    }
    economy(w);
    let met = w.econ.met;
    let years = (w.dt * 1e6).max(0.01);
    let growth = (0.10 * w.p[P::Reproduction] * (years / 20.0).sqrt().min(2.0)).min(0.4);
    // Nations can be born while this loop runs.
    let (mut pop, mut cells) = ([0f32; MAX_POLITIES], [0u32; MAX_POLITIES]);
    let green = CLADES[w.civ_clade as usize].way == Way::Green;
    let sea_people = CLADES[w.civ_clade as usize].realm == Realm::Sea;
    let clean = w.p.effort(P::EfStewardship);
    let dirty = w.econ.supply[3] + 0.3 * w.econ.supply[0];
    let dirt = dirty / w.econ.supply.iter().sum::<f32>().max(1e-6);
    let flame = crate::fuel::flame(w);
    let mut cleared = 0f32;

    for c in 0..n {
        let hz = w.haze[c];
        if hz > 0.0 {
            w.haze[c] = if hz < 0.004 { 0.0 } else { hz * (1.0 - 0.03 * (0.5 + clean)) };
        }
        let id = w.polity[c];
        if id == 0 {
            crate::fuel::rest(w, c, years);
            continue;
        }
        let k = id as usize - 1;
        let tech = w.polities[k].tech;
        let cap = capacity(w, c, tech) * (0.45 + 0.55 * met) * (1.0 - 0.35 * w.polities[k].unrest);
        let p = w.civ[c];
        let p1 = if cap > p { p + growth * p * (1.0 - p / cap) + 1e-5 } else { p + (cap - p) * 0.12 };
        if p1 < 2e-4 {
            w.civ[c] = 0.0;
            w.polity[c] = 0;
            continue;
        }
        w.civ[c] = p1;
        pop[k] += p1;
        cells[k] += 1;
        // Fields and towns replace the wild; smoke follows.
        let density = p1 / (w.grid.area[c / w.grid.w] * 32768.0);
        // A forest does not clear itself.
        if w.elev[c] >= w.sea && w.civ_clade != life::MACHINES && !green {
            cleared += w.grid.area[c / w.grid.w] * crate::fuel::work_land(w, c, tech, p1 / cap.max(1e-6), years, flame);
        }
        if tech >= 5.0 {
            w.haze[c] = (w.haze[c] + density * 0.018 * dirt * (1.5 - 0.5 * clean).max(0.1)).min(1.0);
        }
        if p1 > 0.25 * cap && w.rng.chance(0.25) {
            spread(w, c, id, tech, sea_people);
        }
    }

    // Forest turned to smoke: kg/m² over the globe to ppm, less the half that sea and regrowth take back.
    w.air.co2 += cleared * 5.1e14 * 1e-12 * 0.47 * 0.5 * 1e-6;
    for k in 0..w.polities.len() {
        w.polities[k].pop = pop[k];
        w.polities[k].cells = cells[k];
        if w.polities[k].alive && cells[k] == 0 {
            w.polities[k].alive = false;
            w.polities[k].war = 0;
            let msg = format!("The {} are gone. Only ruins keep their name.", w.polities[k].name);
            let home = w.polities[k].home as usize;
            w.event(Kind::Civ, 2, Some(home), "civ.gone", msg);
        }
    }
    if w.polities.iter().all(|p| !p.alive) {
        w.event(Kind::Civ, 3, None, "civ.fallen", "Civilization has ended. The wild is moving back in.".into());
        collapse(w);
        return;
    }
    progress(w);
    loose(w);
    politics(w);
    plague(w);
    launch(w);
}

fn collapse(w: &mut World) {
    let id = w.civ_clade as usize;
    w.civ_clade = 0;
    w.polities.clear();
    w.polity.fill(0);
    w.civ.fill(0.0);
    w.econ = Economy::default();
    // The survivors' descendants start again from cleverness, not from fire.
    for c in 0..w.grid.n() {
        if w.grade[c] == SAPIENT {
            w.grade[c] = 4;
        }
    }
    w.best_grade[id] = w.best_grade[id].min(4);
}

fn spread(w: &mut World, c: usize, id: u8, tech: f32, sea_people: bool) {
    let mut nb = {
        let k = w.rng.below(8);
        w.grid.nb(c, k)
    };
    // Sailors cross water and settle whatever they find.
    if !sea_people && tech >= 4.0 && w.rng.chance(0.08) {
        let reach = (w.grid.w / 9) as f32;
        let (di, dj) = (w.rng.range(-reach, reach) as isize, w.rng.range(-reach, reach) as isize);
        nb = w.grid.off(c, di, dj);
    } else if !sea_people && w.elev[nb] < w.sea && tech >= 2.0 {
        let k = w.rng.below(8);
        nb = w.grid.nb(w.grid.nb(nb, k), k);
    }
    let other = w.polity[nb];
    if other == id {
        return;
    }
    if other == 0 {
        if capacity(w, nb, tech) > 1e-3 {
            let far = w.grid.disc_distance(c, nb) > 0.25;
            w.polity[nb] = id;
            w.civ[nb] = w.civ[c] * 0.1 + 1e-3;
            w.clade[nb] = w.civ_clade;
            w.grade[nb] = SAPIENT;
            w.pop[nb] = 0.5;
            // Distant colonies sometimes go their own way.
            // A shared mind seldom changes itself into two.
            let odds = if far { 0.05 } else { 0.0009 } * if CLADES[w.civ_clade as usize].hive { 0.3 } else { 1.0 };
            if w.polities.len() < MAX_POLITIES && w.rng.chance(odds) {
                let p = new_polity(w, nb, tech);
                let msg = format!("The {} have broken away to found a nation of their own.", p.name);
                w.polities.push(p);
                w.polity[nb] = w.polities.len() as u8;
                w.event(Kind::Civ, 1, Some(nb), "civ.colony", msg);
            }
        }
        return;
    }
    let (me, them) = (&w.polities[id as usize - 1], &w.polities[other as usize - 1]);
    if me.war == other {
        let edge = me.tech.powi(2) * (w.civ[c] + 0.01) / (them.tech.powi(2) * (w.civ[nb] + 0.01));
        if w.rng.chance((0.35 * edge).min(0.8)) {
            w.civ[nb] *= 0.6;
            w.polity[nb] = id;
            w.haze[nb] = (w.haze[nb] + 0.15).min(1.0);
        }
    }
}

fn economy(w: &mut World) {
    let tech = w.polities.iter().filter(|p| p.alive).map(|p| p.tech).fold(0.0, f32::max);
    let pop = w.stats.people.max(1e-4);
    let demand = pop * (0.25 * tech).powi(3).max(0.02);
    let ramp = |from: f32, to: f32| ((tech - from) / (to - from)).clamp(0.0, 1.0);
    // Output per unit of investment for each source at this level of know-how.
    let near = crate::fuel::reach(w, tech);
    let fuel = [
        (near.wood * 9000.0 / demand).min(1.0),
        (near.peat * 400.0).min(1.0) * ramp(1.2, 2.5),
        (near.coal * 120.0).min(1.0),
        (near.oil * 120.0).min(1.0),
    ];
    // Under water nothing burns, but kelp feeds and hot vents work for whoever tends them.
    let sea = CLADES[w.civ_clade as usize].realm == Realm::Sea;
    let had = std::mem::replace(&mut w.econ.fuel, fuel);
    if tech > 5.0 {
        for (i, what) in [(2, "The coal is giving out. Seams that took an age to form are gone in a few lifetimes."), (3, "The oil is giving out. The easy wells are dry.")] {
            if had[i] >= 0.15 && fuel[i] < 0.15 {
                w.event(Kind::Civ, 2, None, if i == 2 { "civ.coal-out" } else { "civ.oil-out" }, what.into());
            }
        }
    }
    // Peat for hearths, coal once shafts can be drained, oil once wells can be drilled.
    let dug = [0.10 * fuel[1], 0.85 * ramp(4.2, 5.3) * fuel[2], 0.65 * ramp(5.4, 6.2) * fuel[3]];
    let k = demand * 5.0;
    // Leaves and solar skins: some peoples have run on sunlight all along.
    let own_light = if matches!(CLADES[w.civ_clade as usize].way, Way::Green | Way::Machine) { 0.6 } else { 0.0 };
    let eff = [
        0.9 * fuel[0] * (1.0 - 0.75 * ramp(4.5, 7.0)),
        own_light + 0.10 + 0.15 * ramp(3.5, 5.0) + 0.95 * ramp(6.2, 7.6),
        0.15 * ramp(2.0, 4.0) + 0.65 * ramp(5.0, 6.5) + if sea { 0.5 } else { 0.0 },
        1.7 * dug.iter().sum::<f32>().min(1.0),
        1.7 * ramp(6.0, 6.8),
    ];
    let src = [P::EnBiomass, P::EnSunWind, P::EnWaterGeo, P::EnFossil, P::EnNuclear];
    let mut supply = [0f32; 5];
    for i in 0..5 {
        supply[i] = k * eff[i] * w.p.share(src[i], P::EnBiomass, P::EnNuclear);
    }
    let total: f32 = supply.iter().sum();
    let use_ = (demand * 1.4 / total.max(1e-9)).min(1.0);
    supply.iter_mut().for_each(|s| *s *= use_);
    w.econ.demand = demand;
    w.econ.supply = supply;
    w.econ.met = (total / demand).min(1.0);

    let years = w.dt * 1e6;
    let ppm_yr = supply[3] * 0.00042 + supply[0] * 0.00005;
    w.econ.emissions_ppm = ppm_yr;
    w.air.co2 += ppm_yr * years * 1e-6;
    let mix: f32 = dug.iter().sum();
    if supply[3] > 0.0 && mix > 0.0 {
        let burn = |part: f32, near: f32| if near > 0.0 { (supply[3] * part / mix * years * BURN / near).min(0.05) } else { 0.0 };
        let share = [burn(dug[0], near.peat), burn(dug[1], near.coal), burn(dug[2], near.oil)];
        crate::fuel::dig(w, tech, share);
        // What goes into the air came out of the rock.
        w.chem.corg = (w.chem.corg - ppm_yr as f64 * years as f64 * 1e-6 * crate::chem::MOL_PER_BAR).max(1e17);
    }
}
/// Fields used up by one unit of fossil power in a year.
const BURN: f32 = 3.0e-9;

fn progress(w: &mut World) {
    let research = w.p.effort(P::EfResearch);
    let years = w.dt * 1e6;
    let mut lead = w.polities.iter().filter(|p| p.alive).map(|p| p.tech).fold(0.0, f32::max);
    // Typical length of each age, in years, after our own: tens of thousands from fire to
    // farming, thousands to ships, centuries to engines, then decades.
    let span = [1.0, 45_000.0, 4200.0, 2900.0, 250.0, 130.0, 32.0, 22.0, 1e9];
    for k in 0..w.polities.len() {
        let p = &w.polities[k];
        if !p.alive || p.tech >= 8.0 {
            continue;
        }
        let size = (p.pop / 20.0 + 0.3).min(1.0).sqrt();
        // Engines are made of heat. Without buried fuel, falling water and firewood must do.
        let gate = match p.tech as usize {
            4 | 5 if CLADES[w.civ_clade as usize].realm == Realm::Sea => 0.7,
            4 => 0.3 + 0.7 * w.econ.fuel[2].max(0.5 * w.econ.fuel[3]),
            5 => 0.35 + 0.65 * w.econ.fuel[2].max(w.econ.fuel[3]),
            _ => 1.0,
        };
        let v = years / span[p.tech as usize]
            * (0.15 + 0.85 * research)
            * (0.35 + 0.65 * w.econ.met)
            * (1.0 - 0.7 * p.unrest)
            * size
            * gate
            // Whoever is behind learns from whoever is ahead.
            + (lead - p.tech) * years / span[lead as usize] * (0.15 + 0.85 * research);
        let voice = Voice::of(w);
        let root = if voice == Voice::Sea { "sea" } else { "civ" };
        let old = p.tech as usize;
        // A tick can carry a people into the next age but never past it.
        let new = (p.tech + v).min(old as f32 + 1.0);
        w.polities[k].tech = new;
        if new as usize > old && new > lead {
            let what = voice.age(new as usize);
            let msg = format!("The {} {what}", w.polities[k].name);
            let home = w.polities[k].home as usize;
            w.event(Kind::Civ, 3, Some(home), format!("{root}.age.{}", new as usize), msg);
        }
        if new > lead {
            let sea = voice == Voice::Sea;
            for (n, (at, what)) in voice.milestones().into_iter().enumerate() {
                if lead < at && new >= at {
                    let msg = format!("The {} {what}", w.polities[k].name);
                    let home = w.polities[k].home as usize;
                    w.event(Kind::Civ, 2, Some(home), format!("{root}.mark.{}", n + 1), msg);
                }
            }
            for (at, cue) in STRIDES {
                if lead < at && new >= at {
                    stride(w, k, voice, cue);
                }
            }
            let p_ = k;
            for (at, k) in [(4.3, 0), (5.6, 1)] {
                if (!sea || k == 1) && lead < at && new >= at {
                    let (who, home) = (w.polities[p_].name.clone(), w.polities[p_].home as usize);
                    let found = w.econ.fuel[2 + k] > 0.08;
                    crate::fuel::strike(w, &who, home, k, found);
                }
            }
        }
        lead = lead.max(new);
    }
}
/// Steps that change what a people looks like from above: the first town, wheels, roads, cities, and the way off the planet.
const STRIDES: [(f32, &str); 6] =
    [(2.3, "civ.town"), (2.65, "civ.wheel"), (3.15, "civ.roads"), (3.85, "civ.city"), (6.2, "civ.liftoff"), (7.6, "civ.moonbase")];
fn stride(w: &mut World, k: usize, voice: Voice, cue: &'static str) {
    let what = match (cue, voice) {
        ("civ.town", Voice::Sea) => "have built their first town, in the lee of a reef.",
        ("civ.town", Voice::Green) => "have woven a hall that a thousand small lives call home: the first town.",
        ("civ.town", _) => "have built a wall round their houses. It is the first town.",
        ("civ.wheel", Voice::Sea) => "have set a wheel in the current, and it turns by itself.",
        ("civ.wheel", Voice::Green) => "are rolling their seed downhill in round husks. It is the first wheel.",
        ("civ.wheel", _) => "have made a wheel. What ten could carry, one now pulls.",
        ("civ.roads", Voice::Sea) => "have marked lanes across the sea floor with lamps, from town to town.",
        ("civ.roads", Voice::Green) => "have grown one long root from grove to grove, broad enough to walk on. It is the first road.",
        ("civ.roads", _) => "are laying roads of fitted stone from town to town.",
        ("civ.city", _) => "have a city so large that nobody in it knows everybody.",
        ("civ.liftoff", _) => "have thrown a machine clear of the sky. It is falling round the world and will not come down.",
        _ => {
            let Some(big) = w.moons.iter().max_by(|a, b| a.mass.total_cmp(&b.mass)) else { return };
            &format!("have lit a lamp on {}. Look up at its dark side.", big.name)
        }
    };
    let msg = format!("The {} {what}", w.polities[k].name);
    let home = w.polities[k].home as usize;
    let level = if matches!(cue, "civ.wheel" | "civ.liftoff" | "civ.moonbase") { 3 } else { 2 };
    w.event(Kind::Civ, level, Some(home), cue, msg);
}

/// Turning points inside the ages.
const SEA_MILESTONES: [(f32, &str); 13] = [
    (1.12, "are cooking over hot vents. The same catch feeds more mouths."),
    (1.35, "sing across whole basins, and carve the soft rock with what they have seen."),
    (1.55, "are herding shoals, and the great beasts of the deep are growing scarce."),
    (1.75, "are weaving kelp into nets and slings."),
    (2.5, "are building terraces of living reef."),
    (2.8, "are casting copper in the throats of vents."),
    (3.35, "have learned to write, in knots."),
    (3.7, "are working iron from the black smokers."),
    (4.5, "are copying their books by the thousand."),
    (5.5, "have strung wires along the sea floor."),
    (6.35, "have etched circuits into silicon."),
    (6.7, "have joined their computers into one web."),
    (7.4, "have built machines that think."),
];
const GREEN_MILESTONES: [(f32, &str); 13] = [
    (1.12, "are burning off their rivals and rooting in the ash."),
    (1.35, "remember every winter since the first, and tell them root to root."),
    (1.55, "are feeding the beasts that keep them clear of vines, and starving the ones that bite."),
    (1.75, "are growing thorns to order."),
    (2.5, "are bending their branches into halls."),
    (2.8, "can taste one metal from another in the ground."),
    (3.35, "have learned to write, in rings."),
    (3.7, "are fruiting iron."),
    (4.5, "are sending their memories abroad in seeds."),
    (5.5, "have strung wires from crown to crown. Thoughts that took a summer now take a second."),
    (6.35, "have etched circuits into silicon."),
    (6.7, "have joined every grove into one web."),
    (7.4, "have built machines that think."),
];
const MILESTONES: [(f32, &str); 13] = [
    (1.12, "are cooking. The same hunt feeds more mouths, and the evenings are longer."),
    (1.35, "sing, and paint animals on the walls of caves."),
    (1.55, "are burning the woods to make pasture for game. The great beasts are growing scarce."),
    (1.75, "are sewing clothes and carving needles from bone."),
    (2.5, "are firing clay and weaving cloth."),
    (2.8, "are baking wood into charcoal, hot enough to melt copper."),
    (3.35, "have learned to write."),
    (3.7, "are smelting iron, and whole forests are going into the furnaces."),
    (4.5, "are printing books."),
    (5.5, "have strung wires. Their cities are lit at night."),
    (6.35, "have etched circuits into silicon."),
    (6.7, "have joined their computers into one web."),
    (7.4, "have built machines that think."),
];

/// What a people makes sooner or later gets out. Philosophy decides how soon.
fn loose(w: &mut World) {
    let lead = w.lead_tech();
    if lead < 6.7 || CLADES[w.civ_clade as usize].way == Way::Machine {
        return;
    }
    let years = w.dt * 1e6;
    let careless = (1.4 - 0.5 * w.p.effort(P::EfEthics)).clamp(0.1, 1.4);
    for (id, from, span) in [(life::VATKIN, 6.7, 20.0), (life::MACHINES, 7.4, 10.0)] {
        if lead < from || w.best_grade[id as usize] > 0 || w.civ_clade == id || !w.rng.chance(years / span * careless) {
            continue;
        }
        let Some(p) = w.polities.iter().find(|p| p.alive && p.tech >= from) else { continue };
        let (who, home) = (p.name.clone(), p.home as usize);
        // The nearest wild ground that will have them.
        let mut wild: Vec<(usize, f32)> = w.grid.disc(home, 0.6).into_iter()
            .filter(|x| w.civ[x.0] == 0.0 && life::suitability(w, id, x.0) > 0.3).collect();
        wild.sort_by(|a, b| b.1.total_cmp(&a.1).then(a.0.cmp(&b.0)));
        let Some(&(c, _)) = wild.first() else { continue };
        // They turn up in several places at once, and one herd in the wrong valley is not the end of them.
        life::settle(w, id, c, 0.04, 3);
        for _ in 0..5 {
            let at = wild[w.rng.below(wild.len())].0;
            life::settle(w, id, at, 0.03, 3);
        }
        let (cue, msg) = if id == life::VATKIN {
            ("civ.vatkin", format!("Something the {who} grew in their vats has got out, and it is doing well. They call it the Vatkin."))
        } else {
            ("civ.wardens", format!("The {who} have sent machines to mind the wild places. They mend themselves, and one another. They are called Wrights."))
        };
        w.event(Kind::Life, 2, Some(c), cue, msg);
    }
}

fn politics(w: &mut World) {
    let arts = w.p.effort(P::EfArts);
    let ethics = w.p.effort(P::EfEthics);
    let years = w.dt * 1e6;
    let pace = (years / 20.0).clamp(0.04, 1.0);
    let hunger = 1.0 - w.econ.met;
    for k in 0..w.polities.len() {
        if !w.polities[k].alive {
            continue;
        }
        let war = (w.polities[k].war != 0) as u32 as f32;
        let sprawl = (w.polities[k].cells as f32 / (w.grid.n() as f32 * 0.12)).min(1.0);
        let want = (0.12 + 0.7 * hunger + 0.25 * war + 0.35 * sprawl - 0.28 * arts).clamp(0.0, 1.0)
            * if CLADES[w.civ_clade as usize].hive { 0.6 } else { 1.0 };
        let u = &mut w.polities[k].unrest;
        *u += (want - *u) * 0.06;
        let unrest = *u;

        let foe = w.polities[k].war;
        if foe != 0 {
            let f = foe as usize - 1;
            let done = !w.polities[f].alive || w.rng.chance(0.04 * (0.4 + ethics));
            if done {
                w.polities[k].war = 0;
                w.polities[f].war = 0;
                let msg = format!("The {} and the {} have made peace.", w.polities[k].name, w.polities[f].name);
                w.event(Kind::Civ, 1, None, "civ.peace", msg);
            } else if w.polities[k].tech >= 6.0
                && w.polities[f].tech >= 6.0
                && w.rng.chance(0.03 * pace * w.p.share(P::EnNuclear, P::EnBiomass, P::EnNuclear) * 5.0 * (1.6 - ethics).max(0.02))
            {
                nuclear_war(w, k, f);
            }
        } else if w.rng.chance(0.004 * pace * (0.3 + 2.0 * unrest + hunger) * (1.7 - 0.7 * ethics).max(0.05)) {
            // Pick a quarrel with a real neighbour.
            for _ in 0..400 {
                let c = w.rng.below(w.grid.n());
                if w.polity[c] as usize != k + 1 {
                    continue;
                }
                let dir = w.rng.below(8);
                let o = w.polity[w.grid.nb(c, dir)] as usize;
                if o != 0 && o != k + 1 && w.polities[o - 1].war == 0 {
                    w.polities[k].war = o as u8;
                    w.polities[o - 1].war = k as u8 + 1;
                    let msg = format!("The {} have gone to war with the {}.", w.polities[k].name, w.polities[o - 1].name);
                    w.event(Kind::Civ, 2, Some(c), "civ.war", msg);
                    break;
                }
            }
        }
        if unrest > 0.55 && w.polities.len() < MAX_POLITIES && w.polities[k].cells > 60 && w.rng.chance(0.03 * pace) {
            secede(w, k);
        }
    }
}

fn secede(w: &mut World, k: usize) {
    let home = w.grid.dir[w.polities[k].home as usize];
    let far = (0..w.grid.n())
        .filter(|&c| w.polity[c] as usize == k + 1)
        .min_by(|&a, &b| crate::grid::dot(home, w.grid.dir[a]).total_cmp(&crate::grid::dot(home, w.grid.dir[b])));
    let Some(c) = far else { return };
    let p = new_polity(w, c, w.polities[k].tech);
    let msg = format!("Revolution: the {} have thrown off the {}.", p.name, w.polities[k].name);
    w.polities.push(p);
    let id = w.polities.len() as u8;
    for (x, _) in w.grid.disc(c, 0.35) {
        if w.polity[x] as usize == k + 1 {
            w.polity[x] = id;
        }
    }
    w.polities[k].unrest *= 0.4;
    w.event(Kind::Civ, 2, Some(c), "civ.revolt", msg);
}

/// One warhead's worth of damage around a cell.
pub fn blast(w: &mut World, c: usize) {
    for (x, f) in w.grid.disc(c, 0.03) {
        w.civ[x] *= 1.0 - 0.95 * f.sqrt();
        w.pop[x] *= 1.0 - 0.7 * f;
        w.flora[x] *= 1.0 - 0.7 * f;
        w.haze[x] = 1.0;
    }
}

fn nuclear_war(w: &mut World, a: usize, b: usize) {
    let mut hits = 0;
    for _ in 0..4000 {
        let c = w.rng.below(w.grid.n());
        let p = w.polity[c] as usize;
        if (p == a + 1 || p == b + 1) && w.civ[c] > 0.05 {
            blast(w, c);
            hits += 1;
            if hits > 24 {
                break;
            }
        }
    }
    w.air.dust += 0.02 * hits as f32;
    w.polities[a].war = 0;
    w.polities[b].war = 0;
    let msg = format!("The {} and the {} have used their worst weapons. Soot is shutting out the sun.", w.polities[a].name, w.polities[b].name);
    w.event(Kind::Civ, 3, None, "civ.nuclear", msg);
}

fn plague(w: &mut World) {
    let med = w.p.effort(P::EfMedicine);
    let pace = ((w.dt * 1e6) / 20.0).clamp(0.05, 1.0);
    if !w.rng.chance(0.004 * pace * (1.5 - 0.6 * med).max(0.05)) {
        return;
    }
    for _ in 0..300 {
        let c = w.rng.below(w.grid.n());
        if w.civ[c] > 0.03 {
            let toll = (0.55 * (1.35 - 0.4 * med)).clamp(0.08, 0.8);
            for (x, f) in w.grid.disc(c, 0.3) {
                w.civ[x] *= 1.0 - toll * f.sqrt();
            }
            let who = w.polities[w.polity[c] as usize - 1].name.clone();
            w.event(Kind::Civ, 2, Some(c), "civ.plague", format!("Plague has broken out among the {who}."));
            return;
        }
    }
}

fn launch(w: &mut World) {
    let ready = w.polities.iter().any(|p| p.alive && p.tech >= 8.0);
    if !ready {
        return;
    }
    let before = w.ark;
    w.ark = (w.ark + 0.004 * w.econ.met).min(1.0);
    if before < 0.85 && w.ark >= 0.85 {
        let home = w.polities.iter().filter(|p| p.alive).max_by(|a, b| a.tech.total_cmp(&b.tech)).map(|p| p.home as usize);
        w.event(Kind::Civ, 3, home, "civ.boarding", "The arks are lit from end to end. Boats are going up from every city, and few of them come back.".into());
    }
    if w.ark >= 1.0 && w.departed {
        // The caretakers' turn.
        w.event(Kind::Civ, 3, None, "civ.departure", "The Wrights have lifted after their makers. Nobody is left to sweep the leaves.".into());
        collapse(w);
        for c in 0..w.grid.n() {
            if w.clade[c] == life::MACHINES {
                (w.clade[c], w.grade[c], w.pop[c]) = (0, 0, 0.0);
            }
        }
        w.ark = 0.0;
        w.flux += 2000.0;
    } else if w.ark >= 1.0 {
        w.ark = 0.0;
        w.departed = true;
        w.event(Kind::Civ, 3, None, "civ.departure", "The arks have lifted. They leave the planet as a garden, and take its memory with them.".into());
        // The caretaker machines are left running, and nobody told them to stop.
        let cities: Vec<usize> = (0..w.grid.n()).filter(|&c| w.civ[c] > 0.0 && w.elev[c] >= w.sea).collect();
        collapse(w);
        if !cities.is_empty() {
            for _ in 0..6 {
                let c = cities[w.rng.below(cities.len())];
                life::seed_clade(w, life::MACHINES, c, 0.03);
            }
            w.best_grade[life::MACHINES as usize] = 1;
            w.event(Kind::Life, 2, None, "civ.wrights", "Among the empty cities something still moves. The Wrights are mending themselves.".into());
        }
        w.flux += 2000.0;
    }
}
