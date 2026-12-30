//! Peoples, energy, effort, war, plague and the way out.

use crate::hoops;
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
    /// The kind of creature they are.
    pub clade: u8,
    /// How badly they lack what they need, 0 to 1, and which `WANTS` it is that they lack most.
    pub want: f32,
    pub lack: u8,
    /// One bit for each nation they have come up against.
    pub known: u16,
    /// One bit for each nation of another kind they have sworn to live beside.
    pub pact: u16,
    /// Their war is no longer for land or fuel. It is to leave nobody.
    pub purge: bool,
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

/// What peoples go short of.
pub const WANTS: [&str; 4] = ["", "food", "land", "fuel and power"];

const NAMES_A: [&str; 16] = ["Va", "Tor", "Ily", "Kesh", "Mar", "Oru", "Sen", "Bal", "Dra", "Eth", "Quo", "Lum", "Hae", "Nor", "Zi", "Pel"];
const NAMES_B: [&str; 12] = ["ra", "en", "min", "dor", "ani", "ush", "or", "ela", "ik", "oma", "yn", "ast"];
const NAMES_C: [&str; 8] = ["", "ia", "gar", "n", "is", "u", "eth", "mar"];

pub fn new_polity(w: &mut World, clade: u8, home: usize, tech: f32) -> Polity {
    let name = format!("{}{}{}", NAMES_A[w.rng.below(16)], NAMES_B[w.rng.below(12)], NAMES_C[w.rng.below(8)]);
    Polity { name, tech, home: home as u32, alive: true, clade, ..Default::default() }
}

/// People (millions) of the leading kind that one cell can feed.
pub fn capacity(w: &World, c: usize, tech: f32) -> f32 {
    capacity_for(w, w.civ_clade, c, tech)
}
pub fn capacity_for(w: &World, id: u8, c: usize, tech: f32) -> f32 {
    let k = &CLADES[id as usize % NCLADES];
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
        // Farmers lead a river over their fields where the rain fails.
        let canal = 0.9 * w.fresh.get(c).copied().unwrap_or(0.0).powf(0.6) * (tech - 1.8).clamp(0.0, 1.0);
        let wet = (w.cl[c][3] / 700.0).min(1.0).max(canal) + 0.04 * tech / 8.0;
        // Fresh grass after a fire feeds more game than the forest it replaced.
        let wet = wet * if tech < 2.2 { 1.0 + 0.8 * w.worked[c] } else { 1.0 };
        // Standing forest is no field. It has to be burned off first.
        let wood = 1.0 - 0.4 * ((w.flora[c] - 0.5) / 0.4).clamp(0.0, 1.0) * (tech - 1.9).clamp(0.0, 1.0) * (1.0 - w.worked[c] / 0.35).max(0.0);
        let fish = if k.realm == Realm::Shore { 0.6 * life::fishing(w, k.way, c) } else { 0.0 };
        if k.way == Way::Machine { 0.5 } else { (wet * (0.15 + 0.85 * w.flora[c].min(1.0).max(canal)).min(1.0) * wood * crate::mirror::edible(w, k.way, c)).max(fish) }
    };
    let i = tech as usize;
    let by_age = [0.0, 0.004, 0.05, 0.12, 0.22, 0.6, 1.4, 2.0, 2.2, 2.2];
    let yield_ = by_age[i] + (by_age[i + 1] - by_age[i]) * tech.fract();
    let farm = 0.5 + 0.5 * w.p.effort(P::EfFarming).min(2.5);
    let j = c / w.grid.w;
    let size = w.grid.area[j] * 32768.0;
    let site = w.site.get(c).copied().unwrap_or(1.0);
    // With a ring overhead there is room above and power below.
    let above = 1.0 + 0.1 * w.hoops[0].whole().floor() + 0.1 * w.hoops[1].whole().floor() + 0.4 * w.hoops[2].whole().floor();
    comfort * land * yield_ * farm * size * site * above * (1.0 - 0.5 * w.haze[c].min(1.0))
}

/// Awaken a people at a sapient population.
pub fn found(w: &mut World, c: usize, tech: f32) {
    w.civ_clade = w.clade[c];
    if w.dawn_clade == 0 {
        w.era = w.year;
    }
    (w.dawn_clade, w.dawn) = (0, 0.0);
    let p = new_polity(w, w.civ_clade, c, tech);
    let voice = Voice::of(w.civ_clade);
    let feat = match voice {
        Voice::Sea => "have learned to work the heat of the vents",
        Voice::Green => "has learned to call fire, and to turn it aside",
        Voice::Machine => "have found the libraries, and can read them",
        Voice::Land => "have tamed fire",
    };
    let first = if w.departed { "heirs of an empty world" } else { "first people of this world" };
    let msg = format!("{} {feat}. The {} are the {first}.", life::folk(w.preset == 1, w.civ_clade), p.name);
    w.polities = vec![p];
    w.polity[c] = 1;
    w.civ[c] = 0.01;
    let cue = match voice { Voice::Sea => "sea.fire", Voice::Machine => "civ.heirs", _ => "civ.fire" };
    w.event(Kind::Civ, 3, Some(c), cue, msg);
}

/// A people of another kind joins the ones already here.
pub fn join(w: &mut World, id: u8, c: usize, tech: f32) {
    let p = new_polity(w, id, c, tech);
    let kinds: Vec<u8> = { let mut v: Vec<u8> = w.polities.iter().filter(|p| p.alive).map(|p| p.clade).collect(); v.sort(); v.dedup(); v };
    let others = life::folk(w.preset == 1, w.civ_clade);
    let nth = ["second", "third", "fourth", "fifth"][kinds.len().clamp(1, 4) - 1];
    let what = if CLADES[id as usize].realm == Realm::Sea { "have learned to work the heat of the vents" } else { "have watched other fires across the valley, and lit their own" };
    let msg = format!("{} {what}. The {} are the {nth} kind of people on this world, beside the {others}.", life::folk(w.preset == 1, id), p.name);
    // There is room for twelve names; a nation long gone gives up its own.
    let slot = match w.polities.iter().position(|p| !p.alive) {
        Some(i) if w.polities.len() >= MAX_POLITIES => {
            w.polities.iter_mut().for_each(|p| (p.pact, p.known) = (p.pact & !(1 << i), p.known & !(1 << i)));
            w.polities[i] = p;
            i
        }
        _ => {
            w.polities.push(p);
            w.polities.len() - 1
        }
    };
    kin(w, slot, None);
    w.polity[c] = slot as u8 + 1;
    w.civ[c] = 0.01;
    (w.clade[c], w.grade[c], w.pop[c]) = (id, SAPIENT, w.pop[c].max(0.6));
    w.best_grade[id as usize] = SAPIENT;
    w.minds[id as usize] = 0.0;
    w.event(Kind::Civ, 3, Some(c), "civ.second", msg);
}

/// While one kind of creature crosses into thought, or after it has, others that are nearly
/// there go on toward it, and quicker with fires to watch.
fn others(w: &mut World) {
    if w.dt > 0.02 {
        return;
    }
    let years = w.dt * 1e6;
    let taught = if w.civ_clade != 0 { 4.0 } else { 0.8 };
    let haste = w.p[P::Advancement].max(0.1) * taught * if w.sparks.is_empty() { 1.0 } else { 4.0 };
    for id in 1..NCLADES as u8 {
        let k = &CLADES[id as usize];
        let settled = w.polities.iter().any(|p| p.alive && p.clade == id);
        if settled || id == w.dawn_clade || k.wit < 0.5 || k.way == Way::Machine || w.best_grade[id as usize] < SAPIENT - 1 || w.stats.clades[id as usize] <= 0.0 {
            w.minds[id as usize] = 0.0;
            continue;
        }
        let m = &mut w.minds[id as usize];
        *m = (*m + years / 250_000.0 * haste).min(1.0);
        let spark = if k.realm == Realm::Sea { 1.0 } else { crate::fuel::flame(w) * (w.stats.flora_land * 10.0).min(1.0) };
        if w.minds[id as usize] < 1.0 || w.civ_clade == 0 || w.polities.iter().filter(|p| p.alive).count() >= MAX_POLITIES || !w.rng.chance(years / 40_000.0 * haste * spark) {
            continue;
        }
        let best = (0..w.grid.n())
            .filter(|&c| w.clade[c] == id && w.grade[c] >= SAPIENT - 1 && w.pop[c] > 0.1 && w.polity[c] == 0)
            .map(|c| (capacity_for(w, id, c, 1.0), c)).filter(|x| x.0 > 1e-3)
            .max_by(|a, b| a.0.total_cmp(&b.0));
        match best {
            Some((_, c)) => join(w, id, c, 1.0),
            None => w.minds[id as usize] = 0.0,
        }
    }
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
    fn of(clade: u8) -> Voice {
        let k = &CLADES[clade as usize];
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
    let best = (0..w.grid.n())
        .filter(|&c| w.clade[c] == id && w.grade[c] >= need && w.pop[c] > 0.1)
        .max_by(|&a, &b| capacity_for(w, id, a, 1.0).total_cmp(&capacity_for(w, id, b, 1.0)));
    let name = life::folk(w.preset == 1, id);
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
    hoops::tend(w);
    if w.civ_clade == 0 {
        for c in 0..n {
            crate::fuel::rest(w, c, w.dt * 1e6);
        }
        dawn(w);
        others(w);
        return;
    }
    for p in &mut w.polities {
        if p.clade == 0 {
            p.clade = w.civ_clade;
        }
    }
    let aid = trade(w);
    economy(w);
    let met = w.econ.met;
    let years = (w.dt * 1e6).max(0.01);
    let growth = (0.10 * w.p[P::Reproduction] * (years / 20.0).sqrt().min(2.0)).min(0.4);
    // Nations can be born while this loop runs.
    let (mut pop, mut cells) = ([0f32; MAX_POLITIES], [0u32; MAX_POLITIES]);
    let (mut fed, mut own) = ([0f32; MAX_POLITIES], [0f32; MAX_POLITIES]);
    let kinds: Vec<(u8, bool, bool)> = w.polities.iter().map(|p| {
        let k = &CLADES[p.clade as usize];
        (p.clade, k.way == Way::Green, k.realm == Realm::Sea)
    }).collect();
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
        // Born this very step: their turn comes with the next.
        let Some(&(kind, green, sea_people)) = kinds.get(k) else {
            (pop[k], cells[k]) = (pop[k] + w.civ[c], cells[k] + 1);
            continue;
        };
        let tech = w.polities[k].tech;
        let cap = capacity_for(w, kind, c, tech) * (0.45 + 0.55 * met) * (1.0 - 0.35 * w.polities[k].unrest) * (1.0 + 0.15 * aid[k]);
        let p = w.civ[c];
        let p1 = if cap > p { p + growth * p * (1.0 - p / cap) + 1e-5 } else { p + (cap - p) * 0.12 };
        if p1 < 2e-4 {
            w.civ[c] = 0.0;
            w.polity[c] = 0;
            continue;
        }
        w.civ[c] = p1;
        // Fields and wells keep people where the wild would not.
        if w.clade[c] != kind || w.pop[c] < 0.3 {
            (w.clade[c], w.grade[c], w.pop[c]) = (kind, SAPIENT, 0.3);
        }
        pop[k] += p1;
        cells[k] += 1;
        fed[k] += cap;
        own[k] += w.grid.area[c / w.grid.w] * (w.coal[c] + w.oil[c]);
        // Fields and towns replace the wild; smoke follows.
        let density = p1 / (w.grid.area[c / w.grid.w] * 32768.0);
        // A forest does not clear itself.
        if w.elev[c] >= w.sea && kind != life::MACHINES && !green {
            let was = w.worked[c];
            cleared += w.grid.area[c / w.grid.w] * crate::fuel::work_land(w, c, tech, p1 / cap.max(1e-6), years, flame);
            // New fields are won from the forest with fire.
            if tech < 5.0 && flame > 0.0 && w.flora[c] > 0.45 && w.worked[c] - was > 0.012 && (c as u64 * 7 + w.tick) % 5 == 0 {
                crate::wildfire::light(w, c, 2);
            }
        }
        if tech >= 5.0 {
            w.haze[c] = (w.haze[c] + density * 0.018 * dirt * (1.5 - 0.5 * clean).max(0.1)).min(1.0);
        }
        // People move on when a place fills up. An army does not wait for that.
        if (p1 > 0.25 * cap || w.polities[k].war != 0) && w.rng.chance(0.25) {
            spread(w, c, id, kind, tech, sea_people);
        }
    }

    // Forest turned to smoke: kg/m² over the globe to ppm, less the half that sea and regrowth take back.
    w.air.co2 += cleared * 5.1e14 * 1e-12 * 0.47 * 0.5 * 1e-6;
    let mut crowd = [0f32; MAX_POLITIES];
    for k in 0..kinds.len() {
        // The same for all of a kind, so it is worked out once.
        crowd[k] = match (0..k).find(|&j| kinds[j].0 == kinds[k].0) {
            Some(j) => crowd[j],
            None => crowding(w, kinds[k].0, (0..kinds.len()).filter(|&j| kinds[j].0 == kinds[k].0).map(|j| fed[j]).sum()),
        };
    }
    for k in 0..w.polities.len() {
        w.polities[k].pop = pop[k];
        w.polities[k].cells = cells[k];
        if w.polities[k].alive && cells[k] == 0 && k < kinds.len() {
            w.polities[k].alive = false;
            w.polities[k].war = 0;
            w.polities[k].purge = false;
            silence(w, k);
        }
        if k < kinds.len() {
            need(w, k, pop[k], fed[k], own[k], aid[k], crowd[k]);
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
    others(w);
    lead(w);
}

/// The kind that stands for this world's peoples is the one furthest along, unless it is close.
fn lead(w: &mut World) {
    let far = |id: u8| w.polities.iter().filter(|p| p.alive && p.clade == id).map(|p| p.tech).fold(0.0, f32::max);
    let now = far(w.civ_clade);
    if let Some(p) = w.polities.iter().filter(|p| p.alive).max_by(|a, b| a.tech.total_cmp(&b.tech)) {
        if p.clade != w.civ_clade && (now == 0.0 || p.tech > now + 0.25) {
            w.civ_clade = p.clade;
        }
    }
}

/// How much goods can move at this level of know-how: carts, then sails, rails, airships,
/// container ships and fast trains. `wet` is how much of the way is water.
pub fn haulage(tech: f32, wet: f32) -> f32 {
    let at = |t: &[(f32, f32)]| {
        let i = t.iter().rposition(|p| tech >= p.0);
        match i {
            None => 0.0,
            Some(i) if i + 1 == t.len() => t[i].1,
            Some(i) => t[i].1 + (t[i + 1].1 - t[i].1) * (tech - t[i].0) / (t[i + 1].0 - t[i].0),
        }
    };
    let land = at(&[(2.4, 0.04), (2.65, 0.12), (3.15, 0.25), (5.0, 0.35), (5.4, 0.65), (7.1, 0.8), (7.4, 1.0)]);
    let sea = at(&[(3.8, 0.05), (4.2, 0.3), (5.2, 0.45), (6.3, 0.6), (6.7, 1.0)]);
    land + (sea - land) * wet
}
/// Goods between nations: they grow where there are ways to carry them and a little trust, and
/// stop at a war. Returns how much help each nation gets out of it, 0 to 1.
fn trade(w: &mut World) -> [f32; MAX_POLITIES] {
    let years = w.dt * 1e6;
    let mut aid = [0f32; MAX_POLITIES];
    for a in 0..w.polities.len() {
        for b in a + 1..w.polities.len() {
            let (p, q) = (&w.polities[a], &w.polities[b]);
            let goal = if !p.alive || !q.alive || p.war as usize == b + 1 || q.war as usize == a + 1 || p.known >> b & 1 == 0 {
                0.0
            } else {
                let (part, by) = barrier(w, p.home as usize, q.home as usize);
                let carry = haulage(p.tech.min(q.tech), (by == "water") as u8 as f32);
                carry * (1.0 - 0.35 * part) * (1.0 - 0.5 * w.apart[a][b]) * if p.pact >> b & 1 == 1 { 1.2 } else { 1.0 }
            };
            let now = w.trade[a][b];
            let new = if goal < now { goal } else { (now + (goal - now) * (years / 40.0).min(0.2)).min(1.0) };
            (w.trade[a][b], w.trade[b][a]) = (new, new);
            aid[a] += new * (1.0 - q.want);
            aid[b] += new * (1.0 - p.want);
        }
    }
    aid.map(|x| 1.0 - (-0.8 * x).exp())
}

/// How much of the food that this planet could grow with the tools of the day is already spoken for, 0 to 1. Every
/// people fills its own fields sooner or later. That is no reason to fight for somebody else's while there is good
/// ground that nobody farms.
fn crowding(w: &World, kind: u8, fed: f32) -> f32 {
    const EVERY: usize = 11;
    let tech = w.polities.iter().filter(|p| p.alive && p.clade == kind).fold(1.0, |m: f32, p| m.max(p.tech));
    let free: f32 = (w.tick as usize % EVERY..w.grid.n()).step_by(EVERY).filter(|&c| w.polity[c] == 0 && w.ice[c] < 20.0).map(|c| capacity_for(w, kind, c, tech)).sum();
    fed / (fed + free * EVERY as f32).max(1e-6)
}

/// How hard it is for a people to get what it needs: food when the land feeds fewer than there
/// are, land when every field is taken here and most of them are elsewhere, and fuel once engines depend on it.
fn need(w: &mut World, k: usize, pop: f32, fed: f32, own: f32, aid: f32, crowd: f32) {
    let ramp = |x: f32, a: f32, b: f32| ((x - a) / (b - a)).clamp(0.0, 1.0);
    let full = pop / fed.max(1e-6);
    let tech = w.polities[k].tech;
    let thirst = ramp(tech, 4.2, 5.2) * (1.0 - ramp(tech, 6.8, 7.6));
    // A field a tenth as rich as Earth's best over every part of what they hold is plenty.
    let bare = 1.0 - ramp(own / (w.polities[k].cells as f32 / w.grid.n() as f32).max(1e-6), 0.0, 0.03);
    // Hunters are everywhere and yet few. They follow the herds; it is fields that people have to have, and hold.
    let lacks = [0.0, ramp(full, 1.0, 1.25), 0.55 * ramp(full, 0.72, 0.98) * ramp(crowd, 0.55, 0.95) * ramp(tech, 1.8, 3.0), (0.55 * thirst * bare).max(ramp(1.0 - w.econ.met, 0.1, 0.7) * ramp(tech, 2.0, 5.0))];
    let p = &mut w.polities[k];
    // What is short here can come from where there is plenty.
    let want = (1.0 - lacks.iter().map(|x| 1.0 - x).product::<f32>()) * (1.0 - 0.6 * aid) + if p.war != 0 { 0.1 } else { 0.0 };
    let want = want.min(1.0);
    p.want += (want - p.want) * 0.15;
    p.lack = (1..4).max_by(|&a, &b| lacks[a].total_cmp(&lacks[b])).filter(|&i| lacks[i] > 0.05).unwrap_or(0) as u8;
}

/// A nation is gone while others live on.
fn silence(w: &mut World, dead: usize) {
    let killers: Vec<usize> = (0..w.polities.len()).filter(|&i| w.polities[i].alive && w.polities[i].purge && w.polities[i].war as usize == dead + 1).collect();
    let (id, home, nation) = (w.polities[dead].clade, w.polities[dead].home as usize, w.polities[dead].name.clone());
    let name = life::folk(w.preset == 1, id);
    let last = !w.polities.iter().any(|p| p.alive && p.clade == id);
    if killers.is_empty() {
        w.event(Kind::Civ, 2, Some(home), "civ.gone", format!("The {nation} are gone. Only ruins keep their name."));
    } else if !last {
        let msg = format!("The last town of the {nation} is empty. The {} did this. There is nobody left who speaks their language.", w.polities[killers[0]].name);
        w.event(Kind::Civ, 3, Some(home), "civ.silence", msg);
    } else {
        let k = killers[0];
        for c in 0..w.grid.n() {
            if w.clade[c] == id && w.polity[c] != 0 {
                (w.clade[c], w.grade[c], w.pop[c]) = (0, 0, 0.0);
            }
        }
        let left = { let mut v: Vec<u8> = w.polities.iter().filter(|p| p.alive).map(|p| p.clade).collect(); v.sort(); v.dedup(); v.len() };
        let tail = if left == 1 { "There was more than one kind of people on this world. Now there is one." } else { "One kind of people is missing from this world, and it will not come back." };
        let msg = format!("The last town of the {name} is empty. The {} did this. {tail}", w.polities[k].name);
        w.event(Kind::Civ, 3, Some(home), "civ.silence", msg);
    }
    // It does not leave those who did it whole, and the planet has less to give.
    for &i in &killers {
        w.polities[i].unrest = (w.polities[i].unrest + 0.4).min(1.0);
        (w.polities[i].purge, w.polities[i].war) = (false, 0);
        w.flux *= if last { 0.6 } else { 0.8 };
    }
    if !last {
        return;
    }
    for c in 0..w.grid.n() {
        if w.clade[c] == id && w.grade[c] == SAPIENT {
            w.grade[c] = 4;
        }
    }
    w.best_grade[id as usize] = w.best_grade[id as usize].min(4);
}

fn collapse(w: &mut World) {
    w.civ_clade = 0;
    w.minds = [0.0; NCLADES];
    w.apart = Default::default();
    w.trade = Default::default();
    w.polities.clear();
    w.polity.fill(0);
    w.civ.fill(0.0);
    w.econ = Economy::default();
    (w.kindled, w.build) = (0, 0);
    // The survivors' descendants start again from cleverness, not from fire.
    for c in 0..w.grid.n() {
        if w.grade[c] == SAPIENT {
            w.grade[c] = 4;
        }
    }
    w.best_grade.iter_mut().for_each(|g| if *g == SAPIENT { *g = 4 });
}

fn spread(w: &mut World, c: usize, id: u8, kind: u8, tech: f32, sea_people: bool) {
    let mut nb = {
        let k = w.rng.below(8);
        w.grid.nb(c, k)
    };
    // A war reaches as far as ships can carry it, and later anywhere.
    let foe = w.polities[id as usize - 1].war;
    let overseas = foe != 0 && tech >= 4.0 && w.polity[nb] != foe && w.rng.chance(0.15) && {
        let there = w.polities[foe as usize - 1].home as usize;
        let near = w.grid.disc_distance(c, there) < 0.7 + 0.8 * (tech - 4.0);
        let reach = (w.grid.w / 9) as f32;
        near && (0..6).any(|_| {
            let (di, dj) = (w.rng.range(-reach, reach) as isize, w.rng.range(-reach, reach) as isize);
            let at = w.grid.off(there, di, dj);
            let hit = w.polity[at] == foe;
            if hit {
                nb = at;
            }
            hit
        })
    };
    // Sailors cross water and settle whatever they find.
    if overseas {
    } else if !sea_people && tech >= 4.0 && w.rng.chance(0.08) {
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
        if capacity_for(w, kind, nb, tech) > 1e-3 {
            let far = w.grid.disc_distance(c, nb) > 0.25;
            w.polity[nb] = id;
            w.civ[nb] = w.civ[c] * 0.1 + 1e-3;
            w.clade[nb] = kind;
            w.grade[nb] = SAPIENT;
            w.pop[nb] = 0.5;
            // Distant colonies sometimes go their own way.
            // A shared mind seldom changes itself into two.
            let odds = if far { 0.05 } else { 0.0009 } * if CLADES[kind as usize].hive { 0.3 } else { 1.0 };
            if w.polities.len() < MAX_POLITIES && w.rng.chance(odds) {
                let p = new_polity(w, kind, nb, tech);
                let msg = format!("The {} have broken away to found a nation of their own.", p.name);
                w.polities.push(p);
                kin(w, w.polities.len() - 1, Some(id as usize - 1));
                w.polity[nb] = w.polities.len() as u8;
                w.event(Kind::Civ, 1, Some(nb), "civ.colony", msg);
            }
        }
        return;
    }
    w.polities[id as usize - 1].known |= 1 << (other - 1);
    w.polities[other as usize - 1].known |= 1 << (id - 1);
    let (me, them) = (&w.polities[id as usize - 1], &w.polities[other as usize - 1]);
    if me.war == other {
        let edge = me.tech.powi(2) * (w.civ[c] + 0.01) / (them.tech.powi(2) * (w.civ[nb] + 0.01));
        if them.clade != kind || me.purge {
            let purge = me.purge;
            // Land that is no use to the winners is only burned.
            let use_ = capacity_for(w, kind, nb, tech) > 1e-3;
            if !w.rng.chance((if purge { 0.6 } else { 0.35 } * edge).min(0.85)) {
                return;
            }
            if !purge {
                // Those who can get away do.
                let dir = w.rng.below(8);
                if let Some(to) = (0..8).map(|i| w.grid.nb(nb, (i + dir) % 8)).find(|&x| w.polity[x] == other) {
                    w.civ[to] += 0.5 * w.civ[nb];
                }
            }
            w.haze[nb] = (w.haze[nb] + 0.15).min(1.0);
            if use_ {
                w.polity[nb] = id;
                w.civ[nb] = w.civ[c] * 0.1 + 1e-3;
                (w.clade[nb], w.grade[nb], w.pop[nb]) = (kind, SAPIENT, 0.5);
            } else {
                w.civ[nb] *= if purge { 0.1 } else { 0.5 };
            }
        } else if w.rng.chance((0.35 * edge).min(0.8)) {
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
        own_light + 0.10 + 0.15 * ramp(3.5, 5.0) + 0.95 * ramp(6.2, 7.6) + 0.5 * w.hoops[0].whole() / 3.0 + 3.0 * w.hoops[2].whole(),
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
            4 | 5 if CLADES[p.clade as usize].realm == Realm::Sea => 0.7,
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
            * crate::trials::drag(w)
            // Whoever is behind learns from whoever is ahead.
            // Though not so easily across kinds, unless they have agreed to share the world.
            + (lead - p.tech) * years / span[lead as usize] * (0.15 + 0.85 * research) * if p.clade == w.civ_clade || p.pact != 0 || w.trade[k].iter().any(|t| *t > 0.3) { 1.0 } else { 0.5 };
        let voice = Voice::of(p.clade);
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
        } else if new as usize > old && new >= 2.0 {
            // Those who come to it later, wherever they are, are news as well.
            let msg = format!("The {} {}", w.polities[k].name, voice.age(new as usize).replace("the first", "their first"));
            let home = w.polities[k].home as usize;
            w.event(Kind::Civ, 2, Some(home), format!("{root}.age.{}", new as usize), msg);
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
const STRIDES: [(f32, &str); 14] = [
    (2.3, "civ.town"), (2.65, "civ.wheel"), (2.9, "civ.trade"), (3.15, "civ.roads"), (3.85, "civ.city"), (5.25, "civ.rails"),
    (5.4, "civ.harvesters"), (5.75, "civ.airships"), (6.2, "civ.liftoff"), (6.45, "civ.containers"), (6.75, "civ.megalopolis"), (7.15, "civ.fast-rail"), (QUANTUM, "civ.quantum"), (7.6, "civ.moonbase"),
];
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
        ("civ.trade", Voice::Sea) => "are bartering reef for reef: glass for copper, copper for salt sponge.",
        ("civ.trade", Voice::Green) => "are sending sugar down one root and getting copper back up another. It is the first trade.",
        ("civ.trade", _) => "have opened a market. Salt goes one way, copper comes the other.",
        ("civ.rails", Voice::Sea) => "have strung cables through the deep, and trains of barges run along them.",
        ("civ.rails", _) => "have laid iron rails. A town's whole harvest can be in the next town by morning.",
        ("civ.airships", Voice::Sea) => "have filled great bladders with vent gas and are hauling freight above the waves.",
        ("civ.airships", _) => "have launched airships. Freight now crosses mountains without climbing them.",
        ("civ.harvesters", Voice::Sea) => "are cropping their kelp with engines. One of them does the work of a whole reef.",
        ("civ.harvesters", Voice::Green) => "have grown tillers that crawl by themselves. The country is turning into squares.",
        ("civ.harvesters", _) => "have built engines that plough and reap. The country is turning into squares, and the farmhands are leaving for the cities.",
        ("civ.megalopolis", Voice::Sea) => "can no longer say where one town's lamps end and the next begin. The whole shelf is lit.",
        ("civ.megalopolis", _) => "can no longer say where one city ends and the next begins. From orbit it is a single light.",
        ("civ.containers", _) => "have put everything they make into boxes of one size, and built ships to carry ten thousand at a time.",
        ("civ.fast-rail", Voice::Sea) => "have emptied tubes of water and are sending trains through them faster than sound carries in air.",
        ("civ.fast-rail", _) => "have trains that ride on nothing, and cross a country between two meals.",
        ("civ.quantum", Voice::Sea) => "have built a computer that is every answer at once until it is asked. It is kept in the coldest water there is.",
        ("civ.quantum", Voice::Green) => "have grown a leaf that catches light in every way at once. It turns out that it can count.",
        ("civ.quantum", _) => "have built a computer that is every answer at once until it is asked. It is colder than anything in the sky.",
        ("civ.city", _) => "have a city so large that nobody in it knows everybody.",
        ("civ.liftoff", _) => "have thrown a machine clear of the sky. It is falling round the world and will not come down.",
        _ => {
            let Some(big) = w.moons.iter().max_by(|a, b| a.mass.total_cmp(&b.mass)) else { return };
            &format!("have lit a lamp on {}. Look up at its dark side.", big.name)
        }
    };
    let msg = format!("The {} {what}", w.polities[k].name);
    let home = w.polities[k].home as usize;
    let level = if matches!(cue, "civ.wheel" | "civ.liftoff" | "civ.quantum" | "civ.moonbase") { 3 } else { 2 };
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
    // A ring takes the best of everything, and not everybody is going to live on it.
    let strain = if hoops::rising(w) { 0.14 } else { 0.0 };
    for k in 0..w.polities.len() {
        if !w.polities[k].alive {
            continue;
        }
        let war = (w.polities[k].war != 0) as u32 as f32;
        let sprawl = (w.polities[k].cells as f32 / (w.grid.n() as f32 * 0.12)).min(1.0);
        let want = (0.12 + 0.7 * hunger + 0.25 * war + 0.35 * sprawl + strain - 0.28 * arts).clamp(0.0, 1.0)
            * if CLADES[w.polities[k].clade as usize].hive { 0.6 } else { 1.0 };
        let u = &mut w.polities[k].unrest;
        *u += (want - *u) * 0.06;
        let unrest = *u;

        let foe = w.polities[k].war;
        if foe != 0 {
            let f = foe as usize - 1;
            let purge = w.polities[k].purge || w.polities[f].purge;
            // A war to the end stops only when enough people on the winning side refuse to go on.
            let done = !w.polities[f].alive || w.rng.chance(if purge { 0.012 * ethics } else { 0.04 * (0.4 + ethics) });
            let (kin, apart) = (w.polities[k].clade == w.polities[f].clade, w.apart[k][f]);
            let (want, strong) = (w.polities[k].want, w.polities[k].tech + 0.1 >= w.polities[f].tech);
            if done {
                for (i, o) in [(k, f), (f, k)] {
                    (w.polities[i].war, w.polities[i].purge) = (0, false);
                    // Peace is a promise. It holds until the years are hard enough to break one: see `accord`.
                    w.polities[i].pact |= 1 << o;
                }
                let (a, b) = (w.polities[k].name.clone(), w.polities[f].name.clone());
                if purge {
                    let home = w.polities[f].home as usize;
                    w.event(Kind::Civ, 2, Some(home), "civ.peace", format!("The killing has stopped. Enough of the {a} and the {b} would not go on with it."));
                } else {
                    w.event(Kind::Civ, 1, None, "civ.peace", format!("The {a} and the {b} have made peace."));
                }
            } else if apart > 0.35 && !purge && strong && w.rng.chance(pace * years.min(4.0) / 4.0 * 0.25 * hatred(want, apart, ethics)) {
                w.polities[k].purge = true;
                let home = w.polities[f].home as usize;
                let (them, lack) = (if kin { w.polities[f].name.as_str() } else { life::folk(w.preset == 1, w.polities[f].clade) }, WANTS[w.polities[k].lack as usize]);
                let short = if lack.is_empty() { String::new() } else { format!(", short of {lack},") };
                let msg = format!("The {}{short} no longer mean to defeat the {them}. They mean to leave none of them alive.", w.polities[k].name);
                w.event(Kind::Civ, 3, Some(home), "civ.purge", msg);
            } else if w.polities[k].tech >= 6.0
                && w.polities[f].tech >= 6.0
                && w.rng.chance(0.03 * pace * w.p.share(P::EnNuclear, P::EnBiomass, P::EnNuclear) * 5.0 * (1.6 - ethics).max(0.02))
            {
                nuclear_war(w, k, f);
            } else if w.hoops[0].done > 0.3 && w.polities[k].tech >= 7.0 && w.rng.chance(pace * 0.012 * (1.7 - ethics) * (1.0 + want) * if purge { 3.0 } else { 1.0 }) {
                hoops::fall(w, k, f);
            }
        } else if w.rng.chance(0.08 * pace * (0.03 + 1.6 * unrest + hunger + 6.0 * w.polities[k].want.powi(2)) * (1.7 - 0.7 * ethics).max(0.05)) {
            // Pick a quarrel with somebody they have met.
            let met: Vec<usize> = (0..w.polities.len())
                .filter(|&o| o != k && w.polities[k].known >> o & 1 == 1 && w.polities[o].alive && w.polities[o].war == 0).collect();
            let Some(&o) = (!met.is_empty()).then(|| &met[w.rng.below(met.len())]) else { continue };
            let odds = temper(w, k, o);
            let (me, them, apart) = (&w.polities[k], &w.polities[o], w.apart[k][o]);
            let over = match WANTS[me.lack as usize] { x if x.is_empty() || me.want < 0.25 => String::new(), x => format!(" over {x}") };
            if w.rng.chance(odds) {
                let kin = if me.clade == them.clade && apart > 0.45 { " Their forebears were one people." } else { "" };
                let msg = format!("The {} have gone to war with the {}{over}.{kin}", me.name, them.name);
                let home = them.home as usize;
                (w.polities[k].war, w.polities[o].war) = (o as u8 + 1, k as u8 + 1);
                for (a, b) in [(k, o), (o, k)] {
                    w.polities[a].pact &= !(1 << b);
                }
                w.event(Kind::Civ, 2, Some(home), "civ.war", msg);
            }
        }
        if unrest > 0.55 && w.polities.len() < MAX_POLITIES && w.polities[k].cells > 60 && w.rng.chance(0.03 * pace) {
            secede(w, k);
        }
    }
    estrange(w, w.dt * 1e6);
    accord(w, ethics, pace);
}
/// How ready one nation is to take a quarrel with another to war. Want turns to war between peoples
/// who no longer know each other, be they two kinds of creature or one kind parted by an ocean.
/// Those with enough, or with goods or a promise between them, mostly let each other be.
pub fn temper(w: &World, k: usize, o: usize) -> f32 {
    let (me, them) = (&w.polities[k], &w.polities[o]);
    if me.pact >> o & 1 == 1 {
        return 0.04;
    }
    let same_ground = if rivals(me.clade, them.clade) { 1.0 } else { 0.4 };
    (0.06 + 1.5 * w.apart[k][o] * (0.15 + me.want)).min(1.0) * same_ground * (1.0 - 0.6 * w.trade[k][o])
}
/// The chance, each step of a war, that it turns into an attempt to leave nobody.
pub fn hatred(want: f32, apart: f32, ethics: f32) -> f32 {
    0.4 * apart * apart * (want - 0.12).max(0.0) * (1.25 - ethics).max(0.0)
}
/// What lies between two capitals, 0 for open ground to 1, and what most of it is.
fn barrier(w: &World, a: usize, b: usize) -> (f32, &'static str) {
    let (p, q) = (w.grid.dir[a], w.grid.dir[b]);
    let far = w.grid.disc_distance(a, b);
    let sea_people = w.elev[a] < w.sea && w.elev[b] < w.sea;
    const N: usize = 24;
    let (mut gulf, mut high) = (0f32, 0f32);
    for i in 1..N {
        let t = i as f32 / N as f32;
        let c = w.grid.cell_of(crate::grid::normalize([0, 1, 2].map(|n| p[n] + (q[n] - p[n]) * t + 1e-5)));
        let h = w.elev[c] - w.sea;
        gulf += ((h < 0.0) != sea_people) as u8 as f32;
        // One great range is enough to part two valleys.
        high = high.max(if sea_people { 0.0 } else { ((h - 1200.0) / 2200.0).clamp(0.0, 1.0) });
    }
    let gulf = (3.0 * gulf / N as f32).min(1.0);
    let away = (far / 1.8).min(1.0);
    let sum = 1.0 - (1.0 - 0.75 * gulf) * (1.0 - 0.6 * high) * (1.0 - 0.45 * away);
    (sum, if 0.75 * gulf >= 0.6 * high && gulf > 0.1 { if sea_people { "land" } else { "water" } } else if high > 0.2 { "mountains" } else { "distance" })
}
/// Peoples out of reach of each other drift apart over centuries: tongues, gods, faces. Ships,
/// then wires, bring them back within hearing; war drives them off again.
fn estrange(w: &mut World, years: f32) {
    for a in 0..w.polities.len() {
        for b in a + 1..w.polities.len() {
            let (p, q) = (&w.polities[a], &w.polities[b]);
            if !p.alive || !q.alive {
                continue;
            }
            let tech = p.tech.min(q.tech);
            let ramp = |a: f32, b: f32| ((tech - a) / (b - a)).clamp(0.0, 1.0);
            let reach = (1.0 - 0.35 * ramp(4.0, 5.0)) * (1.0 - 0.4 * ramp(5.4, 6.8));
            let between = barrier(w, p.home as usize, q.home as usize).0 * reach * (1.0 - 0.5 * w.trade[a][b]);
            let kinds = if p.clade == q.clade { 0.0 } else { 0.45 };
            let blood = if p.war as usize == b + 1 { 0.3 } else { 0.0 };
            let vow = if p.pact >> b & 1 == 1 { 0.4 } else { 1.0 };
            let goal = (1.0 - (1.0 - between) * (1.0 - kinds) * (1.0 - blood)) * vow;
            let now = w.apart[a][b];
            // Drifting apart is slow; news travels faster the better the ships.
            let span = if goal > now { 900.0 } else { 600.0 / (1.0 + tech) };
            let new = now + (goal - now) * (years / span).min(0.2);
            (w.apart[a][b], w.apart[b][a]) = (new, new);
        }
    }
}
/// A new nation begins as near to every other as the one it came out of.
fn kin(w: &mut World, new: usize, old: Option<usize>) {
    for i in 0..MAX_POLITIES {
        let v = match old {
            Some(o) if i == o => 0.05,
            Some(o) => w.apart[o][i],
            None => 0.6,
        };
        (w.apart[new][i], w.apart[i][new]) = (v, v);
        (w.trade[new][i], w.trade[i][new]) = (0.0, 0.0);
    }
    w.apart[new][new] = 0.0;
}
/// Whether two kinds need the same places.
fn rivals(a: u8, b: u8) -> bool {
    let (a, b) = (CLADES[a as usize].realm, CLADES[b as usize].realm);
    a == b || a == Realm::Shore || b == Realm::Shore
}
/// Peoples of different kinds who both have enough come to terms; want undoes them.
fn accord(w: &mut World, ethics: f32, pace: f32) {
    for a in 0..w.polities.len() {
        for b in a + 1..w.polities.len() {
            let (p, q) = (&w.polities[a], &w.polities[b]);
            if !p.alive || !q.alive || (p.clade == q.clade && w.apart[a][b] < 0.4) || p.war as usize == b + 1 || p.known >> b & 1 == 0 {
                continue;
            }
            let want = p.want.max(q.want);
            let sworn = p.pact >> b & 1 == 1;
            let (msg, level) = if !sworn && w.rng.chance(0.006 * pace * (0.5 - want).max(0.0) * (0.1 + ethics)) {
                let p = &w.polities[a];
                let q = &w.polities[b];
                if p.clade == q.clade {
                    (format!("The {} and the {}, kin parted by {}, have sworn to keep the peace.", p.name, q.name, barrier(w, p.home as usize, q.home as usize).1), 2)
                } else {
                    (format!("The {} and the {} have sworn to share this world: {} and {}, side by side.", p.name, q.name, life::folk(w.preset == 1, p.clade), life::folk(w.preset == 1, q.clade)), 2)
                }
            } else if sworn && want > 0.7 && w.rng.chance(0.02 * pace) {
                (format!("The promise between the {} and the {} has not outlived the hard years.", w.polities[a].name, w.polities[b].name), 1)
            } else {
                continue;
            };
            w.polities[a].pact ^= 1 << b;
            w.polities[b].pact ^= 1 << a;
            let home = w.polities[b].home as usize;
            w.event(Kind::Civ, level, Some(home), "civ.compact", msg);
        }
    }
}

fn secede(w: &mut World, k: usize) {
    let home = w.grid.dir[w.polities[k].home as usize];
    let far = (0..w.grid.n())
        .filter(|&c| w.polity[c] as usize == k + 1)
        .min_by(|&a, &b| crate::grid::dot(home, w.grid.dir[a]).total_cmp(&crate::grid::dot(home, w.grid.dir[b])));
    let Some(c) = far else { return };
    let p = new_polity(w, w.polities[k].clade, c, w.polities[k].tech);
    let msg = format!("Revolution: the {} have thrown off the {}.", p.name, w.polities[k].name);
    w.polities.push(p);
    kin(w, w.polities.len() - 1, Some(k));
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
    for i in [a, b] {
        (w.polities[i].war, w.polities[i].purge) = (0, false);
    }
    let msg = format!("The {} and the {} have used their worst weapons. Soot is shutting out the sun.", w.polities[a].name, w.polities[b].name);
    w.event(Kind::Civ, 3, None, "civ.nuclear", msg);
    if w.hoops[0].done > 0.3 && w.rng.chance(0.4) {
        hoops::fall(w, a, b);
    }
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

/// What a people at the last age may put its hands to.
pub const BUILDS: [&str; 5] = ["Whatever they choose", "Arks, and leave", "A ring round the planet", "A ring round each moon", "A ring round the sun"];
pub const ARKS: u8 = 1;
pub const RING: u8 = 2;
pub const MOON_RING: u8 = 3;
pub const SUN_RING: u8 = 4;
/// The level of technology that brings quantum computing.
pub const QUANTUM: f32 = 7.3;
/// Nearly everybody leaves. To stay and build a ring takes a people with the reach for it, at peace and well fed.
fn decide(w: &mut World, lead: usize) -> u8 {
    let (want, unrest) = (w.polities[lead].want, w.polities[lead].unrest);
    let calm = (0.3 + 0.7 * w.p.effort(P::EfEthics)).min(1.0) * (1.0 - 0.7 * want) * (1.0 - 0.5 * unrest);
    if !w.rng.chance(hoops::ODDS[hoops::reach(w, lead).min(5)] * calm) {
        return ARKS;
    }
    if w.moons.iter().any(|m| m.mass > 0.05) && w.rng.chance(0.35) { MOON_RING } else { RING }
}

fn launch(w: &mut World) {
    let lead = (0..w.polities.len()).filter(|&i| w.polities[i].alive && w.polities[i].tech >= 8.0).max_by(|&a, &b| w.polities[a].pop.total_cmp(&w.polities[b].pop));
    let Some(lead) = lead else { return };
    // They will not be told to build what they cannot imagine.
    let reach = hoops::reach(w, lead);
    let asked = if w.wish == MOON_RING && w.moons.is_empty() { RING } else { w.wish };
    let wish = if reach >= hoops::ASKS[asked as usize] { asked } else { 0 };
    if wish != 0 {
        w.build = wish;
    } else if w.build == 0 {
        w.build = if w.ark >= 0.5 { ARKS } else { decide(w, lead) };
    }
    if w.build != ARKS {
        // One ring leads to the next. The sun's is for those who have finished the planet's and can fly anything.
        if wish == 0 && w.build == MOON_RING && w.hoops[1].whole() >= 1.0 {
            w.build = RING;
        }
        let ready = w.hoops[0].whole() >= hoops::FULL[0] && w.qubits >= 1.0;
        if wish == 0 && ready && w.build != SUN_RING && w.rng.chance(hoops::SUN_ODDS[reach.min(5)]) {
            w.build = SUN_RING;
        }
        let k = match w.build {
            MOON_RING => 1,
            SUN_RING if ready => 2,
            _ => 0,
        };
        return hoops::build(w, lead, k);
    }
    let before = w.ark;
    w.ark = (w.ark + 0.002 * w.econ.met * crate::trials::drag(w)).min(1.0);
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
