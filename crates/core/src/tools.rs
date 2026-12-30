//! What the player can do to the planet, and what each act costs in flux.

use crate::civ;
use crate::geo;
use crate::life::{self, NCLADES};
use crate::moon::{Moon, moon_name};
use crate::world::{Kind, Work, World};

pub struct Tool {
    pub key: &'static str,
    pub label: &'static str,
    pub group: &'static str,
    pub cost: f32,
    /// Applied continuously while dragging.
    pub brush: bool,
    /// Acts on the whole planet, so it needs no target.
    pub global: bool,
    pub help: &'static str,
}
const fn t(key: &'static str, label: &'static str, group: &'static str, cost: f32, brush: bool, global: bool, help: &'static str) -> Tool {
    Tool { key, label, group, cost, brush, global, help }
}
pub const TOOLS: [Tool; 28] = [
    t("inspect", "Inspect", "look", 0.0, false, false, "Read the conditions at a point."),
    t("raise", "Raise land", "ground", 6.0, true, false, "Thicken the crust under the brush."),
    t("lower", "Lower land", "ground", 6.0, true, false, "Thin the crust under the brush."),
    t("volcano", "Volcano", "ground", 60.0, false, false, "New land, and a sulphur haze that cools the whole planet for a while."),
    t("quake", "Earthquake", "ground", 40.0, false, false, "Breaks ground and cities. Under the sea it raises a wave."),
    t("wave", "Tidal wave", "ground", 45.0, false, false, "Set it off at sea; it scours every low coast nearby."),
    t("storm", "Great storm", "sky", 30.0, false, false, "A cyclone: wrecks coasts, stirs the sea, brings rain to the whole planet for a while."),
    t("asteroid", "Asteroid", "sky", 120.0, false, false, "A crater, dust, and extinction nearby."),
    t("comet", "Ice comet", "sky", 90.0, false, false, "An impact that delivers water."),
    t("moon", "Capture moon", "sky", 700.0, false, true, "Bring a wandering body into orbit. Tides follow."),
    t("seed", "Seed life", "life", 80.0, false, false, "Plant the chosen clade where it can survive."),
    t("spores", "Spread spores", "life", 40.0, true, false, "Scatter microbes and hardy plants. New stock helps plants learn to stand, seed and flower."),
    t("spark", "Spark", "life", 220.0, false, false, "Life here advances thirty times faster for 150 ticks. Set it among people, again and again, and they begin to think of rings."),
    t("cull", "Cull", "life", 15.0, true, false, "Clear animals and settlements under the brush. Stops a blight."),
    t("fire", "Wildfire", "life", 25.0, false, false, "Runs through dry vegetation as far as it can. Stops a blight."),
    t("plague", "Plague", "life", 40.0, false, false, "Sickens animals and peoples in a wide circle."),
    t("move", "Relocate", "life", 20.0, false, false, "Pick up what lives in one place and set it down in another."),
    t("settle", "Found a people", "people", 350.0, false, false, "A tribe of the chosen clade, with the leading know-how of the day."),
    t("test", "Atomic test", "people", 90.0, false, false, "One warhead. Fallout lingers."),
    t("smog", "Smog", "people", 20.0, true, false, "Foul the air under the brush."),
    t("co2", "Carbon stack", "works", 150.0, false, false, "Vents CO₂ for 200 ticks. The planet warms."),
    t("sink", "Carbon sink", "works", 150.0, false, false, "Buries CO₂ for 200 ticks. The planet cools."),
    t("o2", "Oxygen loom", "works", 180.0, false, false, "Splits oxygen from rock for 200 ticks."),
    t("n2", "Nitrogen kiln", "works", 180.0, false, false, "Thickens the air for 200 ticks."),
    t("mist", "Mist engine", "works", 180.0, false, false, "Draws deep water to the surface for 200 ticks. More rain everywhere."),
    t("grove", "Grove engine", "works", 150.0, false, false, "Plants whatever can grow around it for 200 ticks."),
    t("sling", "Sling moon away", "sky", 300.0, false, true, "Move the nearest moon a quarter farther out."),
    t("mirror", "Mirror stone", "sky", 400.0, false, false, "A meteorite carrying life of the opposite hand. Nothing here can eat it. Drop it in the sea."),
];

impl World {
    pub fn can_afford(&self, tool: usize) -> bool {
        TOOLS.get(tool).is_some_and(|t| self.flux >= t.cost)
    }

    /// Use a tool at a cell. `arg` is the clade for "seed". Returns why not, if refused.
    pub fn apply(&mut self, tool: usize, c: usize, radius: f32, arg: u8) -> Result<(), &'static str> {
        let t = TOOLS.get(tool).ok_or("No such tool")?;
        if c >= self.grid.n() {
            return Err("Off the map");
        }
        if self.flux < t.cost {
            return Err("Not enough flux");
        }
        let radius = radius.clamp(0.01, 0.5);
        if self.preset == crate::petal::PRESET && matches!(t.key, "seed" | "spores" | "spark" | "grove") {
            return Err("Only flowers live on this world");
        }
        match t.key {
            "inspect" => return Ok(()),
            "raise" | "lower" => {
                let s = if t.key == "raise" { 1.6 } else { -1.6 };
                for (k, f) in self.grid.disc(c, radius) {
                    let f = f * f * (3.0 - 2.0 * f);
                    let max = self.thick[k].max(70.0);
                    self.thick[k] = (self.thick[k] + s * f).clamp(1.0, max);
                }
                geo::refresh_elevation(self);
                geo::solve_sea(self);
            }
            "volcano" => geo::erupt(self, c, 1.0),
            "asteroid" => geo::impact(self, c, 1.2, false),
            "comet" => {
                geo::impact(self, c, 1.0, true);
                self.trials.aid = (self.trials.aid + 0.15).min(0.6);
            }
            "moon" => {
                if self.moons.len() >= 4 {
                    return Err("The sky is full: four moons is the limit");
                }
                let name = moon_name(self);
                let (mass, dist, incl) = (self.rng.range(0.2, 1.4), self.rng.range(22.0, 70.0), self.rng.range(0.0, 25.0));
                self.event(Kind::Player, 3, None, "play.moon", format!("{name} has been caught and circles the planet."));
                // Each comes in on a side of its own, away from those already there.
                let phase = 2.4 * self.moons.len() as f32;
                self.moons.push(Moon { name, mass, dist, incl, phase });
            }
            "sling" => {
                let m = self.moons.iter_mut().min_by(|a, b| a.dist.total_cmp(&b.dist)).ok_or("There is no moon to move")?;
                m.dist = (m.dist * 1.25).min(200.0);
            }
            "seed" => {
                let id = arg.clamp(1, NCLADES as u8 - 1);
                if self.civ[c] > 0.0 {
                    return Err("People live here");
                }
                let s = life::suitability(self, id, c);
                if s < 0.12 {
                    return Err("This clade cannot survive here");
                }
                life::seed_clade(self, id, c, radius.max(0.04));
                self.best_grade[id as usize] = self.best_grade[id as usize].max(1);
                self.event(Kind::Player, 1, Some(c), "play.seed", format!("{} set loose.", life::called(self.preset == 1, id).0));
            }
            "spores" => {
                // What is brought to a dead world knows its trades already: living without oxygen, and making it.
                // On a young one it is only a beginning, and the rest has to be learned.
                use crate::chem::guild::*;
                self.guilds |= if matches!(self.preset, 2..=5) { 1 | 1 << PHOTOFERRO | 1 << CYANO | 1 << NFIX } else { 1 };
                if self.flora_stage == 0 && self.air.o2 > 0.02 {
                    self.flora_stage = 1;
                }
                // New stock hurries plants along to the next thing they learn.
                if (1..4).contains(&self.flora_stage) && self.air.o2 > 0.03 {
                    self.flora_progress += 0.06;
                }
                for (k, _) in self.grid.disc(c, radius) {
                    self.micro[k] = self.micro[k].max(0.12);
                    let pot = life::flora_potential(self, k);
                    self.flora[k] = self.flora[k].max(0.4 * pot);
                }
            }
            "spark" => {
                self.sparks.push((c as u32, 150.0));
                // Set among people it does more than quicken them: it is what makes a ring thinkable.
                let msg = if self.polity[c] != 0 && self.civ[c] > 0.0 {
                    self.kindled = self.kindled.saturating_add(1);
                    // Unless the arks are well along, they think again about what to build.
                    if self.build == civ::ARKS && self.ark < 0.5 {
                        self.build = 0;
                    }
                    self.qubits = if self.qubits > 0.0 { (self.qubits + 0.05).min(1.0) } else { 0.0 };
                    let name = &self.polities[self.polity[c] as usize - 1].name;
                    format!("A spark has been set among the {name}. Somebody is drawing circles.")
                } else {
                    "A spark has been set. Minds quicken around it.".into()
                };
                self.event(Kind::Player, 2, Some(c), "play.spark", msg);
            }
            "mirror" => {
                if self.preset == crate::petal::PRESET {
                    return Err("Only flowers live on this world");
                }
                if self.elev[c] >= self.sea || !crate::mirror::seed(self, c) {
                    return Err("It needs open water, neither frozen nor boiling, to wake in");
                }
            }
            "quake" => quake(self, c),
            "wave" => {
                if self.elev[c] >= self.sea {
                    return Err("A wave needs open water");
                }
                wave(self, c);
            }
            "storm" => {
                storm(self, c);
                self.trials.aid = (self.trials.aid + 0.07).min(0.6);
            }
            "fire" => {
                if self.flora[c] < 0.08 {
                    return Err("Nothing here will burn");
                }
                fire(self, c);
            }
            "plague" => {
                for (k, f) in self.grid.disc(c, 0.3) {
                    self.pop[k] *= 1.0 - 0.75 * f.sqrt();
                    self.civ[k] *= 1.0 - 0.55 * f.sqrt();
                }
                self.event(Kind::Player, 2, Some(c), "play.plague", "A sickness is spreading.".into());
            }
            "move" => return Err("Choose where to take it"),
            "settle" => {
                let id = arg.clamp(1, NCLADES as u8 - 1);
                // Whoever was asked for, if they have the wit to keep a fire; otherwise more of those already here.
                let who = if self.civ_clade != 0 && life::CLADES[id as usize].wit < 0.5 { self.civ_clade } else { id };
                if self.preset == crate::petal::PRESET {
                    return Err("Only flowers live on this world");
                }
                if self.polities.iter().filter(|p| p.alive).count() >= civ::MAX_POLITIES || (self.polities.len() >= civ::MAX_POLITIES && self.polities.iter().any(|p| p.alive && p.clade == who)) {
                    return Err("There are already twelve nations");
                }
                if self.civ[c] > 0.0 {
                    return Err("People live here already");
                }
                let tech = self.lead_tech().max(1.0);
                let room = civ::capacity_for(self, who, c, tech);
                if room < 1e-3 {
                    return Err("They could not feed themselves here");
                }
                (self.clade[c], self.grade[c], self.pop[c]) = (who, life::SAPIENT, 0.8);
                self.best_grade[who as usize] = life::SAPIENT;
                if self.civ_clade == 0 {
                    civ::found(self, c, tech);
                } else if !self.polities.iter().any(|p| p.alive && p.clade == who) {
                    civ::join(self, who, c, tech);
                    self.civ[c] = (0.5 * room).max(0.01);
                } else {
                    let p = civ::new_polity(self, who, c, tech);
                    let msg = format!("The {} have been set down in a new land.", p.name);
                    self.polities.push(p);
                    self.polity[c] = self.polities.len() as u8;
                    self.civ[c] = (0.5 * room).max(0.01);
                    self.event(Kind::Player, 2, Some(c), "play.settle", msg);
                }
            }
            "test" => {
                civ::blast(self, c);
                self.air.dust += 0.01;
                self.event(Kind::Player, 2, Some(c), "play.test", "A second sun has risen and gone out.".into());
            }
            "smog" => {
                for (k, f) in self.grid.disc(c, radius) {
                    self.haze[k] = (self.haze[k] + 0.4 * f).min(1.0);
                }
            }
            "cull" => {
                for (k, _) in self.grid.disc(c, radius) {
                    self.pop[k] = 0.0;
                    self.clade[k] = 0;
                    self.grade[k] = 0;
                    self.civ[k] = 0.0;
                    self.polity[k] = 0;
                }
            }
            _ => {
                let kind = match t.key { "co2" => 0, "o2" => 1, "n2" => 2, "mist" => 3, "grove" => 5, _ => 4 };
                if self.works.len() >= 24 {
                    return Err("No more than 24 works can run at once");
                }
                self.works.push(Work { kind, cell: c as u32, left: 200.0 });
            }
        }
        // Bare or burned ground stops a blight.
        if matches!(t.key, "cull" | "fire") {
            crate::trials::clear(self, c, if t.key == "fire" { 0.1 } else { radius });
        }
        self.flux -= t.cost;
        Ok(())
    }

    /// Carry the animals and plants of one cell to another.
    pub fn relocate(&mut self, from: usize, to: usize) -> Result<(), &'static str> {
        let cost = TOOLS.iter().find(|t| t.key == "move").unwrap().cost;
        if from >= self.grid.n() || to >= self.grid.n() || from == to {
            return Err("Off the map");
        }
        if self.flux < cost {
            return Err("Not enough flux");
        }
        if self.civ[from] > 0.0 || self.civ[to] > 0.0 {
            return Err("People live here");
        }
        let id = self.clade[from];
        let plants = self.flora[from] > 0.05 && self.elev[to] >= self.sea;
        if id == 0 && !plants {
            return Err("Nothing lives here to move");
        }
        if id != 0 {
            if life::suitability(self, id, to) < 0.12 {
                return Err("This clade cannot survive there");
            }
            (self.clade[to], self.grade[to], self.mass[to]) = (id, self.grade[from], self.mass[from]);
            self.kin[to] = self.kin[from];
            self.pop[to] = self.pop[from].max(0.3);
            (self.clade[from], self.grade[from], self.pop[from]) = (0, 0, 0.0);
        }
        if plants {
            self.flora[to] = self.flora[to].max(self.flora[from]);
        }
        self.flux -= cost;
        Ok(())
    }
}

fn quake(w: &mut World, c: usize) {
    for (k, f) in w.grid.disc(c, 0.06) {
        // Blocks jump up and down by a few hundred metres of crust.
        let jolt = w.rng.range(-1.6, 1.6) * f;
        w.thick[k] = (w.thick[k] + jolt).max(2.0);
        w.civ[k] *= 1.0 - 0.6 * f;
        w.pop[k] *= 1.0 - 0.15 * f;
    }
    geo::refresh_elevation(w);
    geo::solve_sea(w);
    w.event(Kind::Geology, 2, Some(c), "event.quake", "The ground has torn along a fault.".into());
    if w.elev[c] < w.sea {
        wave(w, c);
    }
}

fn wave(w: &mut World, c: usize) {
    for (k, f) in w.grid.disc(c, 0.35) {
        let h = w.elev[k] - w.sea;
        if (0.0..250.0).contains(&h) && w.grid.nb4(k).iter().any(|&n| w.elev[n] < w.sea) {
            let hit = (0.4 + f) * (1.0 - h / 250.0);
            w.civ[k] *= 1.0 - 0.7 * hit.min(1.0);
            w.pop[k] *= 1.0 - 0.6 * hit.min(1.0);
            w.flora[k] *= 1.0 - 0.4 * hit.min(1.0);
        }
    }
    w.event(Kind::Geology, 2, Some(c), "event.wave", "The sea has drawn back from the shore. The wave comes after.".into());
}

fn storm(w: &mut World, c: usize) {
    for (k, f) in w.grid.disc(c, 0.12) {
        w.cl[k][3] += 900.0 * f;
        if w.elev[k] < w.sea {
            // Churning brings up cold, rich water.
            w.cl[k][1] -= 2.5 * f;
            w.micro[k] = (w.micro[k] * (1.0 + 0.4 * f)).min(1.0);
        } else {
            w.flora[k] *= 1.0 - 0.15 * f;
            w.civ[k] *= 1.0 - 0.25 * f;
            w.haze[k] *= 1.0 - 0.8 * f;
        }
    }
    w.event(Kind::Geology, 1, Some(c), "event.storm", "A great storm is turning.".into());
}

/// Fire as percolation: each burning cell lights neighbours that are green and dry enough.
fn fire(w: &mut World, c: usize) {
    let most = w.grid.n() / 60;
    let mut front = vec![c];
    let mut burnt = 0;
    while let Some(k) = front.pop() {
        let fuel = w.flora[k];
        if fuel < 0.08 || burnt > most {
            continue;
        }
        w.flora[k] = 0.04;
        w.pop[k] *= 0.6;
        w.civ[k] *= 0.85;
        w.haze[k] = (w.haze[k] + 0.25 * fuel).min(1.0);
        burnt += 1;
        crate::wildfire::light(w, k, 4);
        let dry = (1.0 - w.cl[k][3] / 2600.0).clamp(0.05, 1.0);
        // Fires feed on oxygen: below about 15% they will not spread.
        let air = ((w.air.o2 - 0.13) / 0.08).clamp(0.0, 1.5);
        for i in 0..8 {
            if w.rng.chance((0.33 * dry * air * (0.4 + fuel)).min(0.5)) {
                front.push(w.grid.nb(k, i));
            }
        }
    }
    w.air.co2 += 2.0e-6 * burnt as f32 * 32768.0 / w.grid.n() as f32 / 50.0;
    w.event(Kind::Life, if burnt > 60 { 2 } else { 1 }, Some(c), "event.wildfire", format!("Fire has burned through {} of the land.",
        if burnt > 400 { "a continent" } else if burnt > 60 { "a wide stretch" } else { "a corner" }));
}

/// One tick of a grove engine.
pub fn grove(w: &mut World, c: usize) {
    if w.flora_stage == 0 && w.air.o2 > 0.02 {
        w.flora_stage = 1;
    }
    for (k, _) in w.grid.disc(c, 0.16) {
        if w.elev[k] >= w.sea {
            let pot = life::flora_potential(w, k);
            w.flora[k] += (pot - w.flora[k]).max(0.0) * 0.1;
        } else {
            w.micro[k] = w.micro[k].max(0.1);
        }
    }
}
