//! Peoples, energy, effort, war, plague and the way out.

use crate::life::{self, CLADES, NCLADES, Realm, SAPIENT};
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
    let land = if k.realm == Realm::Sea {
        if !sea { return 0.0 }
        w.micro[c] * (1.0 + (w.elev[c] - w.sea) / 4000.0).max(0.02)
    } else {
        if sea { return 0.0 }
        let wet = (w.cl[c][3] / 700.0).min(1.0) + 0.04 * tech / 8.0;
        if w.civ_clade == life::MACHINES { 0.5 } else { wet * (0.15 + 0.85 * w.flora[c].min(1.0)).min(1.0) }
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
    let p = new_polity(w, c, tech);
    let who = CLADES[w.civ_clade as usize].name;
    let msg = format!("{who} have tamed fire. The {} are the first people of this world.", p.name);
    w.polities = vec![p];
    w.polity[c] = 1;
    w.civ[c] = 0.01;
    w.event(Kind::Civ, 3, Some(c), msg);
}

pub fn step(w: &mut World) {
    let n = w.grid.n();
    if w.civ_clade == 0 {
        if w.departed {
            return;
        }
        for _ in 0..(n / 64) {
            let c = w.rng.below(n);
            if w.grade[c] == SAPIENT && w.pop[c] > 0.4 {
                found(w, c, 1.0);
                break;
            }
        }
        return;
    }
    economy(w);
    let met = w.econ.met;
    let years = (w.dt * 1e6).max(0.01);
    let growth = (0.10 * w.p[P::Reproduction] * (years / 20.0).sqrt().min(2.0)).min(0.4);
    // Nations can be born while this loop runs.
    let (mut pop, mut cells) = ([0f32; MAX_POLITIES], [0u32; MAX_POLITIES]);
    let sea_people = CLADES[w.civ_clade as usize].realm == Realm::Sea;
    let clean = w.p.effort(P::EfStewardship);
    let dirty = w.econ.supply[3] + 0.3 * w.econ.supply[0];
    let dirt = dirty / w.econ.supply.iter().sum::<f32>().max(1e-6);

    for c in 0..n {
        let hz = w.haze[c];
        if hz > 0.0 {
            w.haze[c] = if hz < 0.004 { 0.0 } else { hz * (1.0 - 0.03 * (0.5 + clean)) };
        }
        let id = w.polity[c];
        if id == 0 {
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
        let clear = (density * 0.05).min(0.03) * (1.4 - 0.4 * clean.min(2.0));
        w.flora[c] *= 1.0 - clear.max(0.0);
        if tech >= 5.0 {
            w.haze[c] = (w.haze[c] + density * 0.018 * dirt * (1.5 - 0.5 * clean).max(0.1)).min(1.0);
        }
        if p1 > 0.25 * cap && w.rng.chance(0.25) {
            spread(w, c, id, tech, sea_people);
        }
    }

    for k in 0..w.polities.len() {
        w.polities[k].pop = pop[k];
        w.polities[k].cells = cells[k];
        if w.polities[k].alive && cells[k] == 0 {
            w.polities[k].alive = false;
            w.polities[k].war = 0;
            let msg = format!("The {} are gone. Only ruins keep their name.", w.polities[k].name);
            let home = w.polities[k].home as usize;
            w.event(Kind::Civ, 2, Some(home), msg);
        }
    }
    if w.polities.iter().all(|p| !p.alive) {
        w.event(Kind::Civ, 3, None, "Civilization has ended. The wild is moving back in.".into());
        collapse(w);
        return;
    }
    progress(w);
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
            let odds = if far { 0.05 } else { 0.0009 };
            if w.polities.len() < MAX_POLITIES && w.rng.chance(odds) {
                let p = new_polity(w, nb, tech);
                let msg = format!("The {} have broken away to found a nation of their own.", p.name);
                w.polities.push(p);
                w.polity[nb] = w.polities.len() as u8;
                w.event(Kind::Civ, 1, Some(nb), msg);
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
    let wild = (w.stats.flora * 4.0).min(1.0);
    let reserve = (w.stats.fossil * 25.0).min(1.0);
    let k = demand * 5.0;
    let eff = [
        0.9 * wild * (1.0 - 0.75 * ramp(4.5, 7.0)),
        0.10 + 0.15 * ramp(3.5, 5.0) + 0.95 * ramp(6.2, 7.6),
        0.15 * ramp(2.0, 4.0) + 0.65 * ramp(5.0, 6.5),
        1.7 * ramp(4.6, 5.6) * reserve,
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
    if supply[3] > 0.0 && w.stats.fossil > 0.0 {
        let burn = (supply[3] * years * 1.1e-8 / w.stats.fossil).min(0.05);
        w.fossil.iter_mut().for_each(|f| *f *= 1.0 - burn);
    }
}

fn progress(w: &mut World) {
    let research = w.p.effort(P::EfResearch);
    let years = w.dt * 1e6;
    let lead = w.polities.iter().filter(|p| p.alive).map(|p| p.tech).fold(0.0, f32::max);
    // Typical length of each age, in years.
    let span = [1.0, 5200.0, 3600.0, 2200.0, 420.0, 150.0, 75.0, 90.0, 1e9];
    for k in 0..w.polities.len() {
        let p = &w.polities[k];
        if !p.alive || p.tech >= 8.0 {
            continue;
        }
        let size = (p.pop / 20.0 + 0.3).min(1.0).sqrt();
        let borrow = if p.tech + 0.3 < lead { 2.0 } else { 1.0 };
        let v = years / span[p.tech as usize]
            * (0.15 + 0.85 * research)
            * (0.35 + 0.65 * w.econ.met)
            * (1.0 - 0.7 * p.unrest)
            * size
            * borrow;
        let old = p.tech as usize;
        // A tick can carry a people into the next age but never past it.
        let new = (p.tech + v).min(old as f32 + 1.0);
        w.polities[k].tech = new;
        if new as usize > old && new > lead {
            let what = [
                "", "", "have planted the first fields.", "are casting bronze and raising walls.",
                "have put to sea in search of the edge of the world.",
                "have built engines. Smoke is climbing over the cities.",
                "have split the atom.", "have learned to run a world on light and wind.",
                "are building arks in orbit.",
            ][new as usize];
            let msg = format!("The {} {what}", w.polities[k].name);
            let home = w.polities[k].home as usize;
            w.event(Kind::Civ, 3, Some(home), msg);
        }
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
        let want = (0.12 + 0.7 * hunger + 0.25 * war + 0.35 * sprawl - 0.28 * arts).clamp(0.0, 1.0);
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
                w.event(Kind::Civ, 1, None, msg);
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
                    w.event(Kind::Civ, 2, Some(c), msg);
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
    w.event(Kind::Civ, 2, Some(c), msg);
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
    w.event(Kind::Civ, 3, None, msg);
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
            w.event(Kind::Civ, 2, Some(c), format!("Plague has broken out among the {who}."));
            return;
        }
    }
}

fn launch(w: &mut World) {
    let ready = w.polities.iter().any(|p| p.alive && p.tech >= 8.0);
    if !ready {
        return;
    }
    w.ark = (w.ark + 0.008 * w.econ.met).min(1.0);
    if w.ark >= 1.0 {
        w.departed = true;
        w.event(Kind::Civ, 3, None, "The arks have lifted. They leave the planet as a garden, and take its memory with them.".into());
        // The caretaker machines are left running, and nobody told them to stop.
        let cities: Vec<usize> = (0..w.grid.n()).filter(|&c| w.civ[c] > 0.0 && w.elev[c] >= w.sea).collect();
        collapse(w);
        if !cities.is_empty() {
            for _ in 0..6 {
                let c = cities[w.rng.below(cities.len())];
                life::seed_clade(w, life::MACHINES, c, 0.03);
            }
            w.best_grade[life::MACHINES as usize] = 1;
            w.event(Kind::Life, 2, None, "Among the empty cities something still moves. The Wrights are mending themselves.".into());
        }
        w.flux += 2000.0;
    }
}
