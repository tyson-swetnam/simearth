//! The whole planet and the order in which its parts take turns.

use crate::civ::{self, Economy, Polity};
use crate::chem::{self, Chem};
use crate::climate;
use crate::geo::{self, Plate};
use crate::grid::Grid;
use crate::life::{self, NCLADES};
use crate::moon::{self, Moon};
use crate::params::{P, Params};
use crate::rng::Rng;

#[derive(Clone, Copy, Debug, PartialEq)]
#[repr(u8)]
pub enum Kind {
    Geology = 0,
    Life = 1,
    Civ = 2,
    Player = 3,
}

#[derive(Clone, Debug)]
pub struct Event {
    pub tick: u64,
    pub year: f64,
    pub kind: Kind,
    /// 1 note, 2 notable, 3 landmark.
    pub level: u8,
    pub cell: Option<u32>,
    /// What happened, for pictures and sound: see `www/art/manifest.json` and `www/audio/manifest.json`.
    pub cue: String,
    pub text: String,
}

/// Partial pressures in bar.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Air {
    pub n2: f32,
    pub o2: f32,
    pub co2: f32,
    pub ch4: f32,
    /// Optical depth of airborne dust and soot.
    pub dust: f32,
    /// Optical depth of sulphur dioxide haze high up. It dims the sun as dust does, and stays much longer.
    pub sulphur: f32,
}
impl Air {
    pub fn pressure(&self) -> f32 {
        self.n2 + self.o2 + self.co2 + self.ch4
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
#[repr(u8)]
pub enum Phase {
    Forge = 0,
    Broth = 1,
    Bloom = 2,
    Dawn = 3,
    Hearth = 4,
    Engine = 5,
}
impl Phase {
    pub const NAMES: [&str; 6] = ["Forge", "Broth", "Bloom", "Dawn", "Hearth", "Engine"];
}

#[derive(Clone, Debug, Default, PartialEq)]
pub struct Stats {
    pub temp: f32,
    pub rain: f32,
    pub cloud: f32,
    pub land: f32,
    pub ice: f32,
    /// Water with no ice on it.
    pub open: f32,
    pub micro: f32,
    /// Mean plant cover over the whole planet, and over land alone.
    pub flora: f32,
    pub flora_land: f32,
    pub fauna: f32,
    pub fossil: f32,
    pub peat: f32,
    pub coal: f32,
    pub oil: f32,
    /// Share of the land under people's hands.
    pub worked: f32,
    pub fungi: f32,
    /// Net primary production, Pg C per year.
    pub npp_land: f32,
    pub npp_sea: f32,
    pub haze: f32,
    /// Millions.
    pub people: f32,
    /// Share of all microbes and plants, and of land plants alone, that are mirror-handed.
    pub mirror: f32,
    pub mirror_land: f32,
    pub clades: [f32; NCLADES],
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Work {
    pub kind: u8,
    pub cell: u32,
    pub left: f32,
}

/// A cell alight, and for how many steps more.
#[derive(Clone, Copy, Debug)]
pub struct Fire {
    pub cell: u32,
    pub left: u8,
}

/// A ring built to live on, and the kind and nation that built it. Up to 1 it is being closed. The one round the
/// planet goes on to 2 as it is given ground and air, and to 3 as cities rise on it.
#[derive(Clone, Copy, Default, Debug, PartialEq)]
pub struct Hoop {
    pub done: f32,
    pub clade: u8,
    pub nation: u8,
    /// How far it has gone to pieces, 0 to 1.
    pub ruin: f32,
}
impl Hoop {
    /// How far it has been taken, or nothing while it is out of order.
    pub fn whole(&self) -> f32 {
        if self.ruin > 0.0 { 0.0 } else { self.done }
    }
}

#[derive(Clone)]
pub struct World {
    pub name: String,
    pub preset: u8,
    pub seed: u64,
    pub grid: Grid,
    pub p: Params,
    pub rng: Rng,
    pub tick: u64,
    pub year: f64,
    pub dt: f32,
    // Interior and crust
    pub core_heat: f32,
    pub magma: f32,
    pub volcanic: f32,
    pub thick: Vec<f32>,
    pub age: Vec<f32>,
    pub plate: Vec<u8>,
    pub plates: Vec<Plate>,
    pub plumes: Vec<[f32; 3]>,
    pub lava: Vec<f32>,
    pub elev: Vec<f32>,
    pub impacts: u32,
    // Moons
    pub moons: Vec<Moon>,
    pub ring: f32,
    pub day_len: f32,
    pub wander: f32,
    // Water and air
    /// Water inventories in metres spread over the whole globe.
    pub water: f32,
    pub permafrost: f32,
    pub ice_gel: f32,
    pub sea: f32,
    pub steam: f32,
    pub air: Air,
    /// Climate state: [air temp at sea level, sea temp, vapour mbar, rain mm/yr].
    pub cl: Vec<[f32; 4]>,
    pub zonal: Vec<f32>,
    pub ice: Vec<f32>,
    // Geochemistry
    pub chem: Chem,
    pub rock: Vec<u8>,
    /// Silicate weathering as a multiple of the mean over Earth's land, for display.
    pub weath: Vec<f32>,
    pub guilds: u16,
    pub oxidised: u8,
    pub sea_temp: f32,
    // Life
    pub micro: Vec<f32>,
    pub flora: Vec<f32>,
    /// Petalworld only: the part of the cover that is pale blooms.
    pub pale: Vec<f32>,
    /// Share of a cell's microbes and plants that are mirror-handed, and how far that story has been told; see `mirror`.
    pub mirror: Vec<f32>,
    pub mirror_tale: u8,
    pub flora_stage: u8,
    pub flora_progress: f32,
    /// Fuel in the making and made, 0..1; see `fuel`.
    pub peat: Vec<f32>,
    pub ooze: Vec<f32>,
    pub coal: Vec<f32>,
    pub oil: Vec<f32>,
    /// Mean year in which today's coal and oil were laid down.
    pub laid: [f64; 2],
    /// Share of each cell that people keep burned, grazed or ploughed.
    pub worked: Vec<f32>,
    pub clade: Vec<u8>,
    pub grade: Vec<u8>,
    pub pop: Vec<f32>,
    /// Typical body mass of the local animals, log10 kg.
    pub mass: Vec<f32>,
    /// Which kind of its clade lives in each cell, and all the kinds there have been; see `kin`.
    pub kin: Vec<u16>,
    pub kins: Vec<crate::kin::Kin>,
    pub kin_rng: Rng,
    pub fungi: Vec<f32>,
    /// Net primary production, kg C/m²/yr, and canopy height, m.
    pub npp: Vec<f32>,
    pub height: Vec<f32>,
    pub best_grade: [u8; NCLADES],
    pub sparks: Vec<(u32, f32)>,
    // People
    /// The clade on its way to sapience, or 0, and how far along it is; past 1 it only lacks fire.
    pub dawn_clade: u8,
    pub dawn: f32,
    /// How near other clever kinds are to the same step, 0 to 1.
    pub minds: [f32; crate::life::NCLADES],
    /// How far each pair of nations has grown apart, 0 one people to 1 utter strangers.
    pub apart: [[f32; civ::MAX_POLITIES]; civ::MAX_POLITIES],
    /// How much goes back and forth between each pair, 0 to 1.
    pub trade: [[f32; civ::MAX_POLITIES]; civ::MAX_POLITIES],
    /// The year from which human time is counted.
    pub era: f64,
    pub civ_clade: u8,
    pub civ: Vec<f32>,
    pub polity: Vec<u8>,
    pub polities: Vec<Polity>,
    pub econ: Economy,
    pub haze: Vec<f32>,
    pub ark: f32,
    pub departed: bool,
    /// What the player would have people at the last age build, and what they are building: see `civ::BUILDS`.
    pub wish: u8,
    pub build: u8,
    /// The ring round the planet, the rings round its moons, and the ring round the sun.
    pub hoops: [Hoop; 3],
    /// How far quantum computing has come, 0 to 1. Rings cannot be flown without it.
    pub qubits: f32,
    /// Sparks set among the peoples of this civilization: see `hoops::reach`.
    pub kindled: u8,
    // Player
    pub flux: f32,
    /// What has gone wrong with the planet and how the player is coping: see `trials`.
    pub trials: crate::trials::Trials,
    /// Wick and Cinder, if they are here: see `others`.
    pub others: [crate::others::Other; 2],
    pub works: Vec<Work>,
    pub won: bool,
    /// How many steps of this world's road are behind it: see `aims`.
    pub aim: u8,
    // Derived
    /// Yearly mean sunlight at the top of the air for each row, W/m².
    pub insol: Vec<f32>,
    /// Distance from the sea's influence, 0..1; see `koppen`. Read only to describe the world.
    pub inland: Vec<f32>,
    /// River water to hand, and how good a place is to settle; see `rivers`. Surveyed now and then once there are minds.
    pub fresh: Vec<f32>,
    pub site: Vec<f32>,
    /// What is burning now, for the map only.
    pub fires: Vec<Fire>,
    pub canopy_npp: f32,
    pub canopy_height: f32,
    pub stats: Stats,
    pub events: Vec<Event>,
    /// Plate rotations applied since the renderer last asked, one entry per move.
    pub moves: Vec<PlateMove>,
    pub track_moves: bool,
}

/// Enough to replay one crust move on a finer grid.
#[derive(Clone, Debug)]
pub struct PlateMove {
    /// Plate owning each cell after the move.
    pub plate: Vec<u8>,
    /// Cells where new sea floor formed.
    pub fresh: Vec<u8>,
    /// Axis and angle for each plate.
    pub rot: Vec<[f32; 4]>,
}

pub const MAX_FLUX: f32 = 2000.0;

impl World {
    pub fn blank(name: &str, seed: u64, w: usize) -> World {
        let grid = Grid::new(w, w / 2);
        let n = grid.n();
        let h = grid.h;
        World {
            name: name.into(),
            preset: 0,
            seed,
            p: Params::default(),
            rng: Rng::new(seed),
            tick: 0,
            year: 0.0,
            dt: 2.0,
            core_heat: 1.0,
            magma: 0.0,
            volcanic: 1.0,
            thick: vec![7.0; n],
            age: vec![100.0; n],
            plate: vec![0; n],
            plates: vec![],
            plumes: vec![],
            lava: vec![0.0; n],
            elev: vec![0.0; n],
            impacts: 0,
            moons: vec![],
            ring: 0.0,
            day_len: 24.0,
            wander: 0.0,
            water: 2690.0,
            permafrost: 0.0,
            ice_gel: 0.0,
            sea: 0.0,
            steam: 0.0,
            air: Air { n2: 0.78, o2: 0.0, co2: 0.0003, ch4: 0.0, dust: 0.0, sulphur: 0.0 },
            cl: vec![[14.0, 14.0, 8.0, 700.0]; n],
            zonal: vec![14.0; h],
            ice: vec![0.0; n],
            micro: vec![0.0; n],
            flora: vec![0.0; n],
            pale: vec![0.0; n],
            mirror: vec![0.0; n],
            mirror_tale: 0,
            flora_stage: 0,
            flora_progress: 0.0,
            peat: vec![0.0; n],
            ooze: vec![0.0; n],
            coal: vec![0.0; n],
            oil: vec![0.0; n],
            laid: [0.0; 2],
            worked: vec![0.0; n],
            clade: vec![0; n],
            grade: vec![0; n],
            pop: vec![0.0; n],
            mass: vec![0.0; n],
            kin: vec![0; n],
            kins: vec![],
            kin_rng: Rng::new(seed ^ 0x6b69_6e73),
            fungi: vec![0.0; n],
            npp: vec![0.0; n],
            height: vec![0.0; n],
            canopy_npp: 0.0,
            canopy_height: 0.0,
            insol: vec![340.0; h],
            inland: vec![],
            fresh: vec![],
            site: vec![],
            fires: vec![],
            chem: Chem::modern(),
            rock: vec![0; n],
            weath: vec![0.0; n],
            guilds: 0,
            oxidised: 0,
            sea_temp: 15.0,
            best_grade: [0; NCLADES],
            sparks: vec![],
            dawn_clade: 0,
            dawn: 0.0,
            minds: [0.0; crate::life::NCLADES],
            apart: Default::default(),
            trade: Default::default(),
            era: 0.0,
            civ_clade: 0,
            civ: vec![0.0; n],
            polity: vec![0; n],
            polities: vec![],
            econ: Economy::default(),
            haze: vec![0.0; n],
            ark: 0.0,
            departed: false,
            wish: 0,
            build: 0,
            hoops: [Hoop::default(); 3],
            qubits: 0.0,
            kindled: 0,
            flux: 400.0,
            trials: Default::default(),
            others: Default::default(),
            works: vec![],
            won: false,
            aim: 0,
            stats: Stats::default(),
            events: vec![],
            moves: vec![],
            track_moves: false,
            grid,
        }
    }

    pub fn event(&mut self, kind: Kind, level: u8, cell: Option<usize>, cue: impl Into<String>, text: String) {
        let cell = cell.map(|c| c as u32);
        self.events.push(Event { tick: self.tick, year: self.year, kind, level, cell, cue: cue.into(), text });
    }
    /// Cooling with height above the sea, °C.
    pub fn lapse_drop(&self, c: usize) -> f32 {
        6.5 * self.air.pressure().clamp(0.0, 1.0) * ((self.elev[c] - self.sea) / 1000.0).max(0.0)
    }
    /// Surface temperature, °C.
    pub fn temp(&self, c: usize) -> f32 {
        self.cl[c][0] - self.lapse_drop(c)
    }
    pub fn lead_tech(&self) -> f32 {
        self.polities.iter().filter(|p| p.alive).map(|p| p.tech).fold(0.0, f32::max)
    }
    pub fn phase(&self) -> Phase {
        if self.civ_clade != 0 {
            if self.lead_tech() >= 5.0 { Phase::Engine } else { Phase::Hearth }
        } else if self.dawn_clade != 0 {
            Phase::Dawn
        } else if self.stats.fauna > 0.0 {
            Phase::Bloom
        } else if self.stats.micro > 0.0 {
            Phase::Broth
        } else {
            Phase::Forge
        }
    }

    /// Millions of years in the next tick. Mountains, then bodies, then brains, then tools:
    /// each moves faster than the last, and the clock slows to keep them all in view.
    pub fn pace(&self) -> f32 {
        let years = match self.phase() {
            Phase::Forge | Phase::Broth => return 2.0,
            Phase::Bloom => return 0.5,
            Phase::Dawn => if self.dawn < 1.0 { 5_000.0 } else { 1_500.0 },
            Phase::Hearth | Phase::Engine => {
                let lead = self.lead_tech();
                match lead as usize {
                    // Slowing into the first harvest.
                    0 | 1 => (600.0 * (2.0 - lead)).clamp(80.0, 400.0),
                    2 | 3 => 16.0,
                    4 => 1.0,
                    5 => 0.5,
                    // A month.
                    _ => 1.0 / 12.0,
                }
            }
        };
        years * 1e-6
    }
    /// Share of a full evolutionary step in this tick. Bodies change over millions of years,
    /// so while peoples come and go the rest of life all but stands still.
    pub fn evolution(&self) -> f32 {
        (self.dt / 0.5).min(1.0)
    }

    /// One tick with the climate solved on the CPU.
    pub fn tick(&mut self) {
        self.begin();
        climate::step_cpu(self);
        self.finish();
    }

    /// The part of a tick before the climate: time, sky and crust. Callers who solve
    /// the climate elsewhere (the GPU) update `cl` between this and `finish`.
    pub fn begin(&mut self) {
        self.dt = self.pace();
        let dt = self.dt;
        self.tick += 1;
        self.year += dt as f64 * 1e6;
        self.magma *= (-dt / 26.0).exp();
        if self.magma < 0.002 {
            self.magma = 0.0;
        }
        climate::sunlight(self);
        moon::step(self, dt);
        geo::step(self, dt);
        geo::solve_sea(self);
    }

    /// The part of a tick after the climate: ice, chemistry, life and people.
    pub fn finish(&mut self) {
        let dt = self.dt;
        climate::reservoirs(self);
        if self.preset == crate::petal::PRESET {
            crate::petal::step(self);
            self.works_step();
        } else {
            chem::step(self, dt);
            // Before life has its turn. On a dead world the rocks can take in all the carbon dioxide there is within one
            // geological step, and the plants beside a burning stack would never see any of it.
            self.works_step();
            life::step(self);
            crate::fuel::bury(self);
            crate::wildfire::step(self);
            if (self.civ_clade != 0 || self.dawn_clade != 0) && (self.site.is_empty() || self.tick % 12 == 0) {
                crate::rivers::survey(self);
            }
            civ::step(self);
            crate::kin::step(self);
        }
        self.measure();
        crate::trials::step(self);
        crate::others::step(self);
        self.income();
        if !self.won {
            if let Some((goal, done)) = self.goal() {
                if done >= 1.0 {
                    self.won = true;
                    self.event(Kind::Player, 3, None, "play.goal", format!("Goal reached: {goal}"));
                }
            }
        }
        crate::aims::step(self);
    }

    fn works_step(&mut self) {
        let brief = self.dt < 0.01;
        for k in 0..self.works.len() {
            let w = self.works[k];
            match w.kind {
                // Over a geological step the sea takes most of this back. In a lifetime it does not, so far less will do.
                0 if brief => self.air.co2 += 4.0e-6 + self.air.co2 * 0.006,
                0 => self.air.co2 += 0.0006 + self.air.co2 * 0.004,
                1 => self.air.o2 += 0.0006,
                2 => self.air.n2 += 0.004,
                3 => self.water += if brief { 0.01 } else { 2.5 },
                5 => crate::tools::grove(self, w.cell as usize),
                _ => self.air.co2 *= if brief { 0.993 } else { 0.965 },
            }
            self.works[k].left -= 1.0;
        }
        self.works.retain(|w| w.left > 0.0);
        self.sparks.iter_mut().for_each(|s| s.1 -= 1.0);
        self.sparks.retain(|s| s.1 > 0.0);
    }

    pub fn measure(&mut self) {
        if self.inland.is_empty() || self.tick % 6 == 0 {
            self.inland = crate::koppen::inland(self);
        }
        let mut s = Stats::default();
        let (mut wet, mut warmth, mut green) = (0f32, 0f32, 0f32);
        let g = &self.grid;
        for j in 0..g.h {
            let a = g.area[j];
            let lift = (6.0 * g.lat[j]).cos();
            let form = self.p[P::CloudFormation];
            for c in j * g.w..(j + 1) * g.w {
                let v = self.cl[c];
                s.temp += a * self.temp(c);
                s.rain += a * v[3];
                s.cloud += a * climate::cloud(v[0], v[2], lift, form);
                let land = self.elev[c] >= self.sea;
                if land {
                    s.land += a;
                } else if self.temp(c) >= -5.0 {
                    s.open += a;
                }
                if (land && self.ice[c] > 40.0) || (!land && self.temp(c) < -5.0) {
                    s.ice += a;
                }
                s.micro += a * self.micro[c];
                s.flora += a * self.flora[c];
                green += a * (self.micro[c] + self.flora[c]);
                s.mirror += a * (self.micro[c] + self.flora[c]) * self.mirror[c];
                if land { s.mirror_land += a * self.flora[c] * self.mirror[c] }
                s.peat += a * self.peat[c];
                s.coal += a * self.coal[c];
                s.oil += a * self.oil[c];
                s.worked += a * self.worked[c];
                s.fungi += a * self.fungi[c];
                // 510 million km² turns kg/m² into petagrams.
                if land { s.npp_land += 510.0 * a * self.npp[c] } else { s.npp_sea += 510.0 * a * self.npp[c] }
                if !land {
                    wet += a;
                    warmth += a * v[1].max(-2.0);
                }
                s.haze += a * self.haze[c];
                s.people += self.civ[c];
                if self.clade[c] != 0 {
                    s.fauna += a * self.pop[c];
                    s.clades[self.clade[c] as usize] += a * self.pop[c];
                }
            }
        }
        s.fossil = s.coal + s.oil;
        s.worked = if s.land > 0.0 { s.worked / s.land } else { 0.0 };
        s.mirror = if green > 0.0 { s.mirror / green } else { 0.0 };
        s.mirror_land = if s.flora > 0.0 { s.mirror_land / s.flora } else { 0.0 };
        s.flora_land = if s.land > 0.0 { s.flora / s.land } else { 0.0 };
        self.sea_temp = if wet > 0.0 { warmth / wet } else { s.temp };
        self.stats = s;
    }

    /// A world that has still to be made fit to live on.
    pub fn makeover(&self) -> bool {
        matches!(self.preset, 2..=5) && !self.won
    }
    /// Flux gained per tick: the planet's own restlessness and its living mass.
    pub fn income_rate(&self) -> f32 {
        let s = &self.stats;
        // A world that has to be made over gets twice the means until it has peoples of its own: works are dear, and
        // several have to run at once.
        let charter = if matches!(self.preset, 2..=5) && self.stats.people == 0.0 { 1.0 } else { 0.0 };
        1.0 + charter + 0.06 * (0.5 * self.volcanic.min(3.0) + 2.0 * s.micro + 6.0 * s.flora + 4.0 * s.fauna + 0.5 * self.lead_tech())
    }
    fn income(&mut self) {
        self.flux = (self.flux + self.income_rate()).min(MAX_FLUX.max(self.flux));
    }
}
