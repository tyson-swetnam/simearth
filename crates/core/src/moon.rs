//! Moons: tides, spin-down, recession, tilt stability, and break-up.

use crate::params::P;
use crate::world::{Kind, World};

#[derive(Clone, Debug, PartialEq)]
pub struct Moon {
    pub name: String,
    /// Mass in units of Earth's Moon.
    pub mass: f32,
    /// Orbital distance in planet radii (Earth's Moon: 60.3).
    pub dist: f32,
    /// Orbital inclination, degrees, and phase angle, radians (for display).
    pub incl: f32,
    pub phase: f32,
}

/// Inside this many planet radii a moon is torn apart.
pub const ROCHE: f32 = 2.9;
/// A captured rock is held together by more than its own weight, and lasts until it is closer than that.
const ROCK: f32 = 1e-3;
const ROCK_ROCHE: f32 = 2.0;
/// Phobos really has some fifty million years left, which is twenty-five steps of the slowest clock. Tides work on
/// moons as small as that more slowly here, so that there is a game's worth of time to do something about it.
const ROCK_TIDE: f32 = 0.022;
const LUNA: f32 = 60.3;

impl Moon {
    pub fn new(name: &str, mass: f32, dist: f32, incl: f32) -> Self {
        Moon { name: name.into(), mass, dist, incl, phase: 0.6 }
    }
    /// Radius in units of the planet's, from mass at lunar density.
    pub fn radius(&self) -> f32 {
        0.273 * self.mass.max(1e-6).cbrt()
    }
    pub fn roche(&self) -> f32 {
        if self.mass < ROCK { ROCK_ROCHE } else { ROCHE }
    }
    pub fn tide(&self) -> f32 {
        self.mass * (LUNA / self.dist).powi(3)
    }
    /// Orbital period in hours (Kepler, Earth-mass planet).
    pub fn period(&self) -> f32 {
        655.7 * (self.dist / LUNA).powf(1.5)
    }
}

impl World {
    /// Combined tidal forcing; 1.0 is what Earth's Moon exerts today.
    pub fn tide(&self) -> f32 {
        (self.moons.iter().map(Moon::tide).sum::<f32>() * self.p[P::TidalPull]).min(400.0)
    }
    /// Extra interior heat from tidal flexing.
    pub fn tidal_heat(&self) -> f32 {
        (0.02 * self.tide().powf(0.75)).min(1.5)
    }
    /// Axial tilt right now, including the wander of an unsteadied axis.
    pub fn tilt(&self) -> f32 {
        (self.p[P::AxialTilt] + self.wander).clamp(0.0, 90.0)
    }
}

pub fn step(w: &mut World, dt: f32) {
    let pull = w.p[P::TidalPull];
    // A big moon holds the axis steady; without one it staggers over millions of years.
    let grip = (w.tide() / 0.6).min(1.0);
    let reach = 26.0 * (1.0 - grip);
    if dt > 0.01 {
        let kick = w.rng.range(-1.0, 1.0) * reach * (dt / 12.0).sqrt().min(0.5);
        w.wander = (w.wander * (1.0 - (0.04 * dt).min(0.5)) + kick).clamp(-reach, reach);
    }
    let (mut lost, mut low) = (None, None);
    for k in 0..w.moons.len() {
        let m = &mut w.moons[k];
        m.phase = (m.phase + 0.012 * (LUNA / m.dist).powf(1.5).min(12.0)) % std::f32::consts::TAU;
        // Beyond the synchronous orbit a moon steals spin and climbs; inside, it falls.
        let push = if m.period() > w.day_len { 1.0 } else { -1.0 };
        let raise = m.mass.powf(0.5) * (LUNA / m.dist).powf(5.5).min(3.0e4) * pull * dt;
        let slow = if m.mass < ROCK { ROCK_TIDE } else { 1.0 };
        let was = m.dist;
        m.dist += push * (0.0019 * raise * slow).min(0.02 * m.dist);
        let near = m.roche() * 1.12;
        if was >= near && m.dist < near {
            low = Some(m.name.clone());
        }
        w.day_len = (w.day_len + push * 0.0009 * m.mass * (LUNA / m.dist).powi(4).min(2000.0) * pull * dt)
            .clamp(3.0, 2000.0);
        if m.dist < m.roche() {
            lost = Some(k);
        }
    }
    if let Some(name) = low {
        w.event(Kind::Geology, 3, None, "event.moonlow", format!("{name} is getting low, and the ground is pulling at it. Unless it is moved outward it will break up."));
    }
    if let Some(k) = lost {
        let m = w.moons.remove(k);
        w.ring = (w.ring + 0.3 + m.mass).min(1.0);
        let msg = format!("{} has crossed the Roche limit and torn apart. A ring circles the world, and pieces are falling.", m.name);
        w.event(Kind::Geology, 3, None, "event.moonfall", msg);
        for _ in 0..(2.0 + 5.0 * m.mass.min(1.0)) as usize {
            let c = w.rng.below(w.grid.n());
            crate::geo::impact(w, c, 0.5 + 0.7 * m.mass.min(1.0), false);
        }
    }
    w.ring *= (-dt / 180.0).exp();
    // A young molten world may be struck hard enough to throw off a moon.
    if w.magma > 0.05 && w.moons.is_empty() && w.rng.chance((0.05 * dt).min(0.5)) {
        let mass = w.rng.range(0.25, 1.8);
        let name = moon_name(w);
        let msg = format!("A world-sized body has struck a glancing blow. The debris is gathering into a moon, {name}.");
        w.moons.push(Moon { name, mass, dist: 14.0, incl: w.rng.range(0.0, 20.0), phase: 0.0 });
        w.day_len = 9.0;
        w.magma = (w.magma + 0.4).min(1.2);
        w.event(Kind::Geology, 3, None, "event.moonbirth", msg);
    }
}

pub fn moon_name(w: &mut World) -> String {
    const A: [&str; 8] = ["Se", "Cy", "Ae", "Ou", "Ni", "Tha", "Ery", "Ca"];
    const B: [&str; 8] = ["lith", "ndra", "phon", "mir", "ssa", "rune", "lo", "vane"];
    format!("{}{}", A[w.rng.below(8)], B[w.rng.below(8)])
}
