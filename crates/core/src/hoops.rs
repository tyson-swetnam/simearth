//! Rings to live on: round the planet, round its moons, and round the sun. How they are built, what becomes of one
//! that nobody looks after, and what happens when one is brought down.

use crate::civ;
use crate::geo;
use crate::life::{MACHINES, SAPIENT, VATKIN};
use crate::params::P;
use crate::world::{Hoop, Kind, World};

/// How large a thing a people can imagine building, in sparks. Those born of breath start from nothing. Those who were
/// made, the Wrights and the Vatkin, are used to the thought that a world can be put together.
pub fn reach(w: &World, k: usize) -> usize {
    let made = matches!(w.polities[k].clade, MACHINES | VATKIN);
    w.kindled as usize + if made { 3 } else { 0 }
}
/// The chance that a people of each reach stays to build a ring, when it is left to choose.
pub const ODDS: [f32; 6] = [0.01, 0.05, 0.3, 0.65, 0.85, 0.95];
/// The chance, each step, that those who have finished the planet's ring turn to the sun.
pub const SUN_ODDS: [f32; 6] = [2e-6, 1e-5, 1e-4, 2e-3, 0.01, 0.05];
/// The reach it takes to be asked for each of `civ::BUILDS`.
pub const ASKS: [usize; 5] = [0, 0, 2, 2, 5];

/// How far a ring can be taken: the planet's gets ground and then cities, the others are done when they close.
pub const FULL: [f32; 3] = [3.0, 1.0, 1.0];
/// Closing a ring takes about as long as the arks do, and so does each stage after it. Those who build one stay, and
/// live better for it.
pub fn build(w: &mut World, lead: usize, k: usize) {
    // Hundreds of stations a hand's breadth apart: nothing slower than a quantum computer can fly them.
    if w.hoops[k].whole() >= FULL[k] || w.qubits < 0.3 {
        return;
    }
    // A ring gone to rubble is swept up and begun again. One that is only failing is mended first: see `tend`.
    if w.hoops[k].ruin >= 1.0 {
        w.hoops[k] = Hoop::default();
    }
    if w.hoops[k].ruin > 0.0 {
        return;
    }
    let (clade, home, name) = (w.polities[lead].clade, w.polities[lead].home as usize, w.polities[lead].name.clone());
    let was = w.hoops[k].done;
    let pace = [0.004, 0.004, 0.0022][k] * (0.4 + 0.6 * w.qubits) * w.econ.met;
    let done = (was + pace).min(FULL[k]);
    w.hoops[k] = Hoop { done, clade, nation: lead as u8, ruin: 0.0 };
    let (belt, ringed, giant) = {
        let of = |sort| crate::scenario::family(w.preset).0.iter().find(|s| s.sort == sort).map_or("", |s| s.name);
        (of("belt"), of("ringed"), of("giant"))
    };
    let far = || w.moons.iter().max_by(|a, b| a.mass.total_cmp(&b.mass)).map_or("the moon".into(), |m| m.name.clone());
    // What there is to tell, at which point, and the energy it brings.
    let told: [&[(f32, &'static str, String, f32)]; 3] = [
        &[
            (0.0, "civ.ring-gather", format!("Every station the {name} have is leaving its orbit. They are drawing together over the equator."), 0.0),
            (1.0, "civ.ring", format!("The last two stations of the {name} have touched. There is a ring round the planet, and you can walk all the way."), 2000.0),
            (2.0, "civ.ring-garden", format!("The {name} have let the air in. There is ground on the inside of the ring now, and rain, and somebody has planted beans."), 1500.0),
            (3.0, "civ.ring-crown", format!("Cities stand all the way round the ring of the {name}. More of them have been born up there than down here."), 3000.0),
        ],
        &[(1.0, "civ.moon-ring", format!("The {name} have closed a ring round {}. From the ground it is a bright line with a moon in the middle.", far()), 2000.0)],
        &[
            (0.0, "civ.sun-begin", format!("The {name} have sent their machines to {belt}. They mean to build a ring round the sun, and they will need all of it."), 0.0),
            (0.5, "civ.sun-giants", format!("The {name} are taking {ringed} apart, and {giant} is next. Two of the lights in the night sky are going out."), 1000.0),
            (1.0, "civ.sun-ring", format!("The ring round the sun is closed. Every scrap of its light falls on somebody. The {name} are a Type II civilization: a stellar civilization."), 10000.0),
        ],
    ];
    let news: Vec<_> = told[k].iter().filter(|t| was <= t.0 && done > t.0 || was < t.0 && done >= t.0).cloned().collect();
    for (at, cue, msg, flux) in news {
        w.event(Kind::Civ, if at == 0.0 { 2 } else { 3 }, Some(home), cue, msg);
        w.flux += flux;
    }
}
/// Where a people stands on the scale that counts civilizations by the energy they command: 1 for all that falls on a
/// planet, 2 for all that leaves a star. Fire is nought, and the Current age is a little past 0.7.
pub fn standing(w: &World) -> f32 {
    if w.polities.is_empty() {
        return 0.0;
    }
    let sun = w.hoops[2].whole();
    if sun > 0.0 { 1.0 + sun } else { 0.73 * (w.lead_tech() / 7.0).powf(1.5).min(1.12) + 0.18 * w.hoops[0].whole() / 3.0 }
}
/// Quantum computing grows wherever there are peoples far enough along, faster where research is paid for.
fn compute(w: &mut World) {
    let lead = w.polities.iter().filter(|p| p.alive).fold(0.0, |a: f32, p| a.max(p.tech));
    let step = if lead >= civ::QUANTUM { 0.003 * w.econ.met * (0.5 + 0.5 * w.p.effort(P::EfResearch)) } else { -0.02 };
    w.qubits = (w.qubits + step).clamp(0.0, 1.0);
}

/// Is a ring being raised now?
pub fn rising(w: &World) -> bool {
    w.build > civ::ARKS && (0..3).any(|k| w.hoops[k].ruin == 0.0 && w.hoops[k].done > 0.0 && w.hoops[k].done < FULL[k])
}

/// A ring has to be flown. With nobody left who can, it goes dark, sheds pieces, and at last is a band of rubble such as
/// Saturn has. Those who learn to fly it again before then can mend it.
pub fn tend(w: &mut World) {
    compute(w);
    let kept = w.polities.iter().any(|p| p.alive && p.tech >= 7.0);
    let years = w.dt * 1e6;
    for k in 0..3 {
        let h = w.hoops[k];
        if h.done <= 0.0 || h.ruin >= 1.0 {
            continue;
        }
        if kept {
            w.hoops[k].ruin = (h.ruin - 0.01).max(0.0);
            continue;
        }
        let ruin = (h.ruin + (years / 4000.0).clamp(0.003, 0.03)).min(1.0);
        w.hoops[k].ruin = ruin;
        if h.ruin == 0.0 && (k == 0 || w.hoops[0].done <= 0.0) {
            w.event(Kind::Civ, 3, None, "civ.ring-dark", "Nobody is flying the ring. The lamps on it are going out one street at a time, but it still goes round.".into());
        }
        // Pieces come down on the equator long before the end.
        if k == 0 && ruin > 0.2 && w.rng.chance(0.05) {
            let c = under(w, 6.0);
            geo::crater(w, c, 0.3, false);
            w.event(Kind::Geology, 1, Some(c), "event.asteroid", "A piece of the old ring has come down.".into());
        }
        if ruin >= 1.0 {
            let msg = match k {
                0 => "The old ring has come apart. What is left is a bright flat band of glass, ice and dust, and it will be there as long as the planet is.",
                1 => "The ring round the moon has come apart, and the moon wears its dust.",
                _ => "The ring round the sun has drifted, touched, and broken. Its pieces shine in a great circle, like a road with nobody on it.",
            };
            w.event(Kind::Civ, 3, None, "civ.ring-rubble", msg.into());
        }
    }
}
/// A cell within so many degrees of the equator.
fn under(w: &mut World, degrees: f32) -> usize {
    let rows = ((degrees / 180.0 * w.grid.h as f32) as usize).max(1);
    let j = w.grid.h / 2 - rows + w.rng.below(rows * 2);
    j * w.grid.w + w.rng.below(w.grid.w)
}

/// Brought down in a war, the ring falls along the whole equator. Nothing the planet has been through since it was young
/// compares with it, and the more of a ring it was the worse it is.
pub fn fall(w: &mut World, a: usize, b: usize) {
    let done = w.hoops[0].done;
    let heavy = 0.35 + 0.65 * (done / 3.0).min(1.0);
    let dust = w.air.dust;
    let n = 9 + (heavy * 15.0) as usize;
    let (gw, gh) = (w.grid.w, w.grid.h);
    for i in 0..n {
        let j = under(w, 7.0) / gw;
        let x = ((i as f32 + w.rng.f() * 0.8) / n as f32 * gw as f32) as usize % gw;
        let size = (0.5 + 0.9 * w.rng.f()) * (0.6 + 0.6 * heavy);
        geo::crater(w, j * gw + x, size, false);
    }
    w.air.dust = dust + 1.0 + 2.2 * heavy;
    // Fire under the ring, and a hot sky everywhere.
    let width = 14.0 + 14.0 * heavy;
    let back = 1 + (heavy * 2.4) as u8;
    for c in 0..w.grid.n() {
        let lat = ((c / gw) as f32 + 0.5) / gh as f32 * 180.0 - 90.0;
        let f = (1.0 - (lat / width).powi(2)).max(0.0).sqrt();
        let hit = f + (1.0 - f) * 0.55 * heavy;
        w.civ[c] *= if f > 0.2 { 0.0 } else { 1.0 - hit };
        w.pop[c] *= 1.0 - 0.97 * hit;
        w.flora[c] *= 1.0 - 0.97 * hit;
        w.micro[c] *= 1.0 - 0.5 * hit;
        w.haze[c] = w.haze[c].max(hit);
        // The large and the clever go first. What crawls out afterwards has it all to do again.
        if w.civ[c] <= 0.0 || w.grade[c] < SAPIENT {
            w.grade[c] = if f > 0.75 { w.grade[c].min(1) } else { w.grade[c].saturating_sub(back).max(w.grade[c].min(1)) };
        }
    }
    let mut best = vec![0u8; w.best_grade.len()];
    for c in 0..w.grid.n() {
        let k = w.clade[c] as usize;
        best[k] = best[k].max(w.grade[c]);
    }
    for (g, b) in w.best_grade.iter_mut().zip(best) {
        // Those who were never seen stay unseen, and those wiped out can come again.
        *g = (*g).min(b);
    }
    let stages = if heavy > 0.8 { 2 } else { 1 };
    w.flora_stage = w.flora_stage.saturating_sub(stages).max(w.flora_stage.min(1));
    w.flora_progress = 0.0;
    w.hoops[0].ruin = 1.0;
    w.hoops[0].done = done.min(1.0) * 0.4;
    for i in [a, b] {
        (w.polities[i].war, w.polities[i].purge) = (0, false);
    }
    let (who, whom) = (&w.polities[a].name, &w.polities[b].name);
    let age = if heavy > 0.8 { "two billion years" } else if heavy > 0.55 { "half a billion years" } else { "a hundred million years" };
    let msg = format!("The war between the {who} and the {whom} has reached the ring, and the ring is coming down. It is falling on the whole length of the equator. Life has lost {age}.");
    let c = under(w, 1.0);
    w.event(Kind::Civ, 3, Some(c), "civ.ring-fall", msg);
}
