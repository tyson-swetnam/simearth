//! Life of the opposite hand.
//!
//! Every living thing here is built from molecules that twist one way. Nothing in chemistry says
//! which, only that mixing the two does not work, so a stone from elsewhere may one day bring life
//! that twists the other. It would breathe the same gases, catch the same light and want the same
//! phosphate, none of which has a hand; but its sugars and proteins would be useless to anything
//! that tried to eat it, and ours to it.
//!
//! `World::mirror` is the share of a cell's microbes and plants that are mirror-handed. Each kind
//! fouls the ground for the other, so mixtures sort themselves into one hand or the other (Frank
//! 1953), and small islands are swallowed. What tips the balance is appetite: ordinary animals
//! graze ordinary life and leave the mirror kind alone, until it grows grazers of its own.

use crate::life::{self, Way};
use crate::world::{Kind, World};

/// Chance that a rock from space carries mirror life, while the world is young enough to take it.
/// About one new world in twenty-five is visited before its first animals; the Impacts lever raises that.
pub const ODDS: f32 = 0.003;
/// Strength of mutual fouling, and of being left alone by the grazers.
const FOUL: f32 = 0.35;
const GRAZE: f32 = 0.40;
const RATE: f32 = 0.12;
const MIX: f32 = 0.10;

/// How far a story has been told: nothing, arrived, once the greater part, gone.
pub const ARRIVED: u8 = 1;
pub const TIDE: u8 = 2;
pub const GONE: u8 = 3;

/// The part of the food in a cell that suits a way of life.
pub fn edible(w: &World, way: Way, c: usize) -> f32 {
    match way {
        Way::Mirror => w.mirror[c],
        Way::Grown | Way::Machine => 1.0,
        Way::Animal | Way::Green => 1.0 - w.mirror[c],
    }
}

/// Wake mirror life in the sea around a cell. False if there is no open water that will have it.
pub fn seed(w: &mut World, at: usize) -> bool {
    let spots: Vec<usize> = w.grid.disc(at, 0.12).into_iter().map(|x| x.0)
        .filter(|&c| w.elev[c] < w.sea && (0.0..70.0).contains(&w.temp(c))).collect();
    if spots.is_empty() || w.steam > 0.3 {
        return false;
    }
    for c in spots {
        w.micro[c] = w.micro[c].max(0.3);
        w.mirror[c] = 1.0;
    }
    w.mirror_tale = ARRIVED;
    // Not measured yet, but not gone either.
    w.stats.mirror = w.stats.mirror.max(1e-6);
    w.event(Kind::Life, 3, Some(at), "life.mirror", "A stone has fallen into the sea with something alive inside. Every molecule of it twists the wrong way. Nothing here can eat it.".into());
    true
}

/// A rock has struck. Very rarely, on a world with no animals yet, it was carrying something.
pub fn stowaway(w: &mut World) {
    let young = w.water > 100.0 && w.magma < 0.01 && w.flora_stage == 0 && w.best_grade.iter().all(|&g| g == 0);
    if !young || w.preset == crate::petal::PRESET || !w.rng.chance(ODDS) {
        return;
    }
    // Splinters travel: any warm sea will do.
    for _ in 0..200 {
        let c = w.rng.below(w.grid.n());
        if w.elev[c] < w.sea && (5.0..60.0).contains(&w.temp(c)) && seed(w, c) {
            return;
        }
    }
}

/// Mix with one neighbour and sort toward one hand.
pub fn sort(w: &mut World, c: usize, pace: f32) {
    let k = w.rng.below(4);
    let nb = w.grid.nb(c, k);
    let s = w.mirror[c];
    if s == 0.0 && w.mirror[nb] == 0.0 {
        return;
    }
    let sea = w.elev[c] < w.sea;
    if (w.elev[nb] < w.sea) == sea {
        let life = |w: &World, c: usize| w.micro[c] + if sea { 0.0 } else { w.flora[c] };
        let (a, b) = (life(w, c), life(w, nb));
        if a > 0.0 && b > 0.0 {
            let swap = MIX * pace * (s - w.mirror[nb]);
            w.mirror[c] -= swap * (2.0 * b / (a + b)).min(1.0);
            w.mirror[nb] += swap * (2.0 * a / (a + b)).min(1.0);
        }
    }
    let s = w.mirror[c];
    let appetite = match life::CLADES[w.clade[c] as usize].way {
        Way::Animal if w.clade[c] != 0 => w.pop[c],
        Way::Mirror => -w.pop[c],
        _ => 0.0,
    };
    let s = s + RATE * pace * s * (1.0 - s) * (FOUL * (2.0 * s - 1.0) + GRAZE * appetite) * 4.0;
    w.mirror[c] = if s < 0.002 { 0.0 } else if s > 0.998 { 1.0 } else { s };
}

/// Landfall, and the turning points worth telling.
pub fn step(w: &mut World) {
    if w.mirror_tale == 0 || w.mirror_tale == GONE {
        return;
    }
    let share = w.stats.mirror;
    if share <= 0.0 {
        w.mirror_tale = GONE;
        w.event(Kind::Life, 2, None, "life.mirror-gone", "The last of the mirror-handed life is gone. One hand holds the planet again.".into());
        return;
    }
    if w.mirror_tale == ARRIVED && share > 0.5 {
        w.mirror_tale = TIDE;
        w.event(Kind::Life, 3, None, "life.mirror-tide", "More than half of all that grows is now mirror-handed. Whatever eats the old life is going hungry.".into());
    }
    if w.flora_stage >= 1 && w.stats.mirror_land <= 0.0 && w.rng.chance(0.02 * w.evolution()) {
        for _ in 0..400 {
            let c = w.rng.below(w.grid.n());
            let beside = w.elev[c] >= w.sea && w.grid.nb4(c).iter().any(|&n| w.elev[n] < w.sea && w.mirror[n] > 0.7);
            if beside && life::flora_potential(w, c) > 0.05 {
                for (k, _) in w.grid.disc(c, 0.05) {
                    if w.elev[k] >= w.sea {
                        w.mirror[k] = 1.0;
                        w.flora[k] = w.flora[k].max(0.03);
                    }
                }
                w.event(Kind::Life, 2, Some(c), "life.mirror-land", "Mirror-handed plants have come ashore. Leaf for leaf they look like the others, and nothing grazes them.".into());
                break;
            }
        }
    }
}
