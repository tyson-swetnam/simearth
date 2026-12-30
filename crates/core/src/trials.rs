//! Troubles that come to a living world, one at a time, and have to be answered.
//!
//! Each one is a real push on the model: the star dims, the rains thin out, the air loses its oxygen. The player
//! has until the time runs out to bring one reading back to where it was, by whatever means. If nobody does,
//! life or civilization pays for it. How often they come and how hard they push is the player's choice: see `care`.

use crate::life::SAPIENT;
use crate::world::{Kind, Phase, World};

pub const COOLING: u8 = 1;
pub const WARMING: u8 = 2;
pub const DROUGHT: u8 = 3;
pub const CHOKING: u8 = 4;
pub const BLIGHT: u8 = 5;
/// How much can go wrong: nothing, the usual, or a great deal.
pub const CARES: [&str; 3] = ["Calm", "Steward", "Stern"];

#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Trial {
    /// One of the kinds above, or 0 for none.
    pub kind: u8,
    /// Steps since it began, and steps until it is too late.
    pub age: f32,
    pub left: f32,
    /// The hardest it pushes; for a blight, how far it has spread, in radians.
    pub size: f32,
    /// The reading when it began, which life here is used to.
    pub from: f32,
    /// Steps in a row that the reading has been near enough to that.
    pub held: f32,
    /// Where it is, for a trouble that is somewhere.
    pub cell: u32,
}
/// Everything about troubles that a world keeps.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Trials {
    /// Index into `CARES`.
    pub care: u8,
    pub now: Trial,
    /// Steps until the next may come, and which came last.
    pub rest: f32,
    pub last: u8,
    /// How many have been answered and how many have not, and how many of those in a row.
    pub stood: u16,
    pub fell: u16,
    pub row: u8,
    /// What the present or a passing trouble does to sunlight and rain, as a share of each.
    pub sun: f32,
    pub rain: f32,
    /// Rain brought by storms and comets, wearing off.
    pub aid: f32,
    /// Oxygen a trouble has drunk out of the air, in bar, that will come back.
    pub owed: f32,
}

/// Steps in a row that a reading has to hold, and how long a trouble takes to reach its full strength.
pub const HOLD: f32 = 25.0;
const ONSET: f32 = 60.0;
/// A blight smaller than this has burned itself out.
const SPENT: f32 = 0.035;

/// Rainfall as troubles and their remedies leave it, 1 for as it was.
pub fn rainfall(w: &World) -> f32 {
    let mist = w.works.iter().filter(|k| k.kind == 3).count() as f32;
    (1.0 + w.trials.rain + w.trials.aid + 0.20 * mist).clamp(0.15, 2.0)
}
/// What the trouble is measured by, now.
pub fn reading(w: &World) -> f32 {
    match w.trials.now.kind {
        COOLING | WARMING => w.stats.temp,
        DROUGHT => w.stats.rain,
        CHOKING => w.air.o2,
        _ => w.trials.now.size,
    }
}
/// The range the reading has to be brought back into.
pub fn range(w: &World) -> (f32, f32) {
    let t = &w.trials.now;
    let strict = if w.trials.care > 1 { 0.7 } else { 1.0 };
    match t.kind {
        COOLING | WARMING => (t.from - 1.6 * strict, t.from + 1.6 * strict),
        DROUGHT => (t.from * (1.0 - 0.07 * strict), t.from * 1.5),
        CHOKING => (t.from * (1.0 - 0.07 * strict), t.from * 1.6),
        _ => (0.0, SPENT),
    }
}

/// Something is spreading at a place, and the player has cleared or burned ground there.
pub fn clear(w: &mut World, c: usize, radius: f32) {
    let t = &w.trials.now;
    if t.kind == BLIGHT && w.grid.disc_distance(c, t.cell as usize) < t.size + radius {
        w.trials.now.size -= 0.02 + 0.35 * radius.min(0.12);
    }
}

pub fn step(w: &mut World) {
    let k = &mut w.trials;
    k.aid *= 0.985;
    // What is over passes off slowly, so that an answer given in haste can turn into the next problem.
    let (sun, rain) = match k.now.kind {
        COOLING => (-k.now.size, 0.0),
        WARMING => (k.now.size, 0.0),
        DROUGHT => (0.0, -k.now.size),
        _ => (0.0, 0.0),
    };
    for (v, to, most) in [(&mut k.sun, sun, 0.12), (&mut k.rain, rain, 0.8)] {
        let pace = if to == 0.0 { (0.012 * v.abs()).max(most * 1e-4) } else { k.now.size / ONSET };
        *v += (to - *v).clamp(-pace, pace);
    }
    if k.now.kind != CHOKING {
        let back = 0.012 * k.owed;
        w.air.o2 += back;
        k.owed -= back;
    }
    if k.care == 0 {
        k.now = Trial::default();
        return;
    }
    if k.now.kind == 0 {
        k.rest -= 1.0;
        if k.rest <= 0.0 {
            begin(w);
        }
        return;
    }
    k.now.age += 1.0;
    k.now.left -= 1.0;
    let (kind, stern) = (k.now.kind, k.care > 1);
    match kind {
        CHOKING => {
            let gone = w.air.o2 * k.now.size * (k.now.age / ONSET).min(1.0);
            w.air.o2 -= gone;
            k.owed += gone;
        }
        BLIGHT => {
            k.now.size = (k.now.size + if stern { 0.0022 } else { 0.0015 }).min(0.6);
            let (c, r) = (k.now.cell as usize, k.now.size.max(0.01));
            for (n, f) in w.grid.disc(c, r) {
                w.flora[n] *= 1.0 - 0.03 * f;
                w.civ[n] *= 1.0 - 0.02 * f;
            }
        }
        _ => {}
    }
    let (now, (lo, hi)) = (reading(w), range(w));
    let t = &mut w.trials.now;
    // For the first while there is nothing to see yet.
    t.held = if now >= lo && now <= hi && (t.age > ONSET || kind == BLIGHT) { t.held + 1.0 } else { 0.0 };
    if kind == BLIGHT && now <= hi || t.held >= HOLD {
        weathered(w);
    } else if t.left <= 0.0 {
        toll(w);
    }
}

fn begin(w: &mut World) {
    w.trials.rest = 40.0;
    let phase = w.phase();
    let people = w.stats.people > 0.0;
    let early = phase == Phase::Broth && w.stats.micro > 0.02;
    // Making a world over is trouble enough, and no climate there is one that anything is used to.
    if w.preset == crate::petal::PRESET || w.makeover() || !(people || early || matches!(phase, Phase::Bloom | Phase::Dawn) && w.stats.fauna > 0.02) {
        return;
    }
    let green = (0..60).map(|_| w.rng.below(w.grid.n())).find(|&c| w.elev[c] >= w.sea && w.flora[c] > 0.25 && (!people || w.civ[c] > 0.0));
    let mut may = vec![COOLING, WARMING];
    if !early && w.stats.flora_land > 0.08 {
        may.push(DROUGHT);
    }
    if !early && w.air.o2 > 0.05 {
        may.push(CHOKING);
    }
    if !early && green.is_some() {
        may.push(BLIGHT);
    }
    may.retain(|&k| k != w.trials.last);
    let kind = may[w.rng.below(may.len())];
    strike(w, kind, green.unwrap_or(0));
}
/// Start a trouble of a kind; `cell` is where, for a blight.
pub fn strike(w: &mut World, kind: u8, cell: usize) {
    let hard = if w.trials.care > 1 { 1.3 } else { 1.0 } * w.rng.range(0.9, 1.15);
    let (size, cue, msg) = match kind {
        COOLING => (0.032 * hard, "event.cooling", "The star is dimming. The planet has begun to cool, and what lives here is not made for it."),
        WARMING => (0.050 * hard, "event.warming", "The star is flaring. The planet has begun to warm, and what lives here is not made for it."),
        DROUGHT => (0.40 * hard, "event.drought", "The rains are failing. Rivers that never ran dry are running dry."),
        CHOKING => (0.0016 * hard, "event.choking", "The deep sea has turned over. Something in it is drinking the oxygen out of the air."),
        _ => (0.12 * hard, "event.blight", "A blight has taken hold. Everything green that it touches goes black, and it is spreading."),
    };
    let cell = if kind == BLIGHT { cell as u32 } else { 0 };
    let left = if w.trials.care > 1 { 200.0 } else { 260.0 };
    w.trials.now = Trial { kind, age: 0.0, left, size, from: 0.0, held: 0.0, cell };
    w.trials.now.from = reading(w);
    w.trials.last = kind;
    w.event(Kind::Geology, 3, (kind == BLIGHT).then_some(cell as usize), cue, msg.into());
}

fn rest(w: &mut World) {
    let long = if w.trials.care > 1 { (70.0, 140.0) } else { (110.0, 220.0) };
    w.trials.rest = w.rng.range(long.0, long.1);
    w.trials.now = Trial::default();
}
fn weathered(w: &mut World) {
    // Whoever lit the stacks puts them out. What they have already vented is still there to be dealt with.
    if matches!(w.trials.now.kind, COOLING | WARMING) {
        w.works.retain(|k| !matches!(k.kind, 0 | 4));
    }
    let k = &mut w.trials;
    (k.stood, k.row) = (k.stood + 1, 0);
    w.flux += 100.0;
    let msg = match w.trials.now.kind {
        COOLING => "The cold has been turned back. The first thaw smells of earth.",
        WARMING => "The heat has broken. Snow is lying on the hills again.",
        DROUGHT => "The rivers are full again.",
        CHOKING => "The air is good again. Fires burn as they should.",
        _ => "The blight is gone. New shoots are coming up through the black.",
    };
    w.event(Kind::Geology, 2, None, "event.weathered", msg.into());
    rest(w);
}
/// Nobody answered.
fn toll(w: &mut World) {
    let kind = w.trials.now.kind;
    let k = &mut w.trials;
    (k.fell, k.row) = (k.fell + 1, (k.row + 1).min(4));
    let hard = if k.care > 1 { 1.25 } else { 1.0 };
    // One bad century can be got over. One after another is how the great peoples ended.
    let hard = hard * (0.75 + 0.25 * k.row as f32);
    let what = ["", "The cold", "The heat", "The drought", "The bad air", "The blight"][kind as usize];
    let msg = if w.polities.iter().any(|p| p.alive) {
        // Harvests fail, cities empty, and what fewer people know is not much.
        for p in w.polities.iter_mut().filter(|p| p.alive) {
            p.tech = (p.tech - 0.7 * hard).max(1.0);
            p.unrest = (p.unrest + 0.35).min(1.0);
        }
        w.civ.iter_mut().for_each(|x| *x *= 1.0 - (0.35 * hard).min(0.7));
        (w.ark, w.qubits) = (w.ark * 0.5, w.qubits * 0.5);
        format!("{what} was left to run its course. Harvests have failed, cities stand empty, and much that was known has been forgotten.")
    } else {
        let mut best = [0u8; crate::life::NCLADES];
        for c in 0..w.grid.n() {
            if w.rng.chance(0.45 * hard) {
                w.pop[c] *= 0.3;
                w.flora[c] *= 0.6;
                w.micro[c] *= 0.4;
                if w.grade[c] < SAPIENT {
                    w.grade[c] = w.grade[c].saturating_sub(1).max(w.grade[c].min(1));
                }
            }
            best[w.clade[c] as usize] = best[w.clade[c] as usize].max(w.grade[c]);
        }
        for (g, b) in w.best_grade.iter_mut().zip(best) {
            *g = (*g).min(b.max(1));
        }
        w.dawn = (w.dawn - 0.4 * hard).max(0.0);
        format!("{what} was left to run its course. Half of what lived is gone, and the rest is starting again from further back.")
    };
    w.event(Kind::Geology, 3, None, "event.toll", msg);
    rest(w);
}
/// People who are fighting for their harvest have little time for anything else.
pub fn drag(w: &World) -> f32 {
    if w.trials.now.kind != 0 { 0.35 } else { 1.0 }
}

/// What it costs in flux to move a lever by one unit. How peoples share out their work and power is free; the planet
/// itself is not, and what sets its temperature costs the most, or nobody would ever need a volcano.
pub fn lever_each(i: usize) -> f32 {
    let d = &crate::params::DEFS[i.min(crate::params::COUNT - 1)];
    match d.key {
        _ if matches!(d.group, "energy" | "effort") => 0.0,
        "solar" => 3000.0,
        "greenhouse" => 2500.0,
        "cloud_albedo" | "surface_albedo" | "cloud_formation" => 1500.0,
        "rainfall" => 400.0,
        _ => 450.0 / (d.max - d.min),
    }
}
/// How many times that it costs now: nothing on a calm world, little on one that is being
/// made over, and far more while the planet is out of balance.
pub fn strain(w: &World) -> f32 {
    match (w.trials.care, w.trials.now.kind) {
        (0, _) => 0.0,
        _ if w.makeover() => 0.05,
        (_, 0) => 1.0,
        _ => 5.0,
    }
}
pub fn lever_cost(w: &World, i: usize, from: f32, to: f32) -> f32 {
    ((to - from).abs() * lever_each(i) * strain(w)).ceil()
}
