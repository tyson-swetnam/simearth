//! What the player can do to the planet, and what each act costs in flux.

use crate::geo;
use crate::life::{self, CLADES, NCLADES};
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
pub const TOOLS: [Tool; 17] = [
    t("inspect", "Inspect", "look", 0.0, false, false, "Read the conditions at a point."),
    t("raise", "Raise land", "ground", 6.0, true, false, "Thicken the crust under the brush."),
    t("lower", "Lower land", "ground", 6.0, true, false, "Thin the crust under the brush."),
    t("volcano", "Volcano", "ground", 60.0, false, false, "New land, CO₂ and an ash winter."),
    t("asteroid", "Asteroid", "sky", 120.0, false, false, "A crater, dust, and extinction nearby."),
    t("comet", "Comet", "sky", 90.0, false, false, "An impact that delivers water."),
    t("moon", "Capture moon", "sky", 700.0, false, true, "Bring a wandering body into orbit. Tides follow."),
    t("seed", "Seed life", "life", 80.0, false, false, "Plant the chosen clade where it can survive."),
    t("spores", "Spread spores", "life", 40.0, true, false, "Scatter microbes and hardy plants."),
    t("spark", "Spark", "life", 220.0, false, false, "Life here advances thirty times faster for 150 ticks."),
    t("cull", "Cull", "life", 15.0, true, false, "Clear animals and settlements under the brush."),
    t("co2", "Carbon stack", "works", 150.0, false, false, "Vents CO₂ for 200 ticks."),
    t("sink", "Carbon sink", "works", 150.0, false, false, "Buries CO₂ for 200 ticks."),
    t("o2", "Oxygen loom", "works", 180.0, false, false, "Splits oxygen from rock for 200 ticks."),
    t("n2", "Nitrogen kiln", "works", 180.0, false, false, "Thickens the air for 200 ticks."),
    t("mist", "Mist engine", "works", 180.0, false, false, "Draws deep water to the surface for 200 ticks."),
    t("sling", "Sling moon away", "sky", 300.0, false, true, "Move the nearest moon a quarter farther out."),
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
            "comet" => geo::impact(self, c, 1.0, true),
            "moon" => {
                if self.moons.len() >= 4 {
                    return Err("The sky is full: four moons is the limit");
                }
                let name = moon_name(self);
                let (mass, dist, incl) = (self.rng.range(0.2, 1.4), self.rng.range(22.0, 70.0), self.rng.range(0.0, 25.0));
                self.event(Kind::Player, 3, None, format!("{name} has been caught and circles the planet."));
                self.moons.push(Moon { name, mass, dist, incl, phase: 0.0 });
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
                self.event(Kind::Player, 1, Some(c), format!("{} set loose.", CLADES[id as usize].name));
            }
            "spores" => {
                if self.flora_stage == 0 && self.air.o2 > 0.02 {
                    self.flora_stage = 1;
                }
                for (k, _) in self.grid.disc(c, radius) {
                    self.micro[k] = self.micro[k].max(0.12);
                    let pot = life::flora_potential(self, k);
                    self.flora[k] = self.flora[k].max(0.4 * pot);
                }
            }
            "spark" => {
                self.sparks.push((c as u32, 150.0));
                self.event(Kind::Player, 2, Some(c), "A spark has been set. Minds quicken around it.".into());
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
                let kind = match t.key { "co2" => 0, "o2" => 1, "n2" => 2, "mist" => 3, _ => 4 };
                if self.works.len() >= 24 {
                    return Err("No more than 24 works can run at once");
                }
                self.works.push(Work { kind, cell: c as u32, left: 200.0 });
            }
        }
        self.flux -= t.cost;
        Ok(())
    }
}
