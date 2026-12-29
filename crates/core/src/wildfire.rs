//! Fires that nobody lit, and the ones farmers did.
//!
//! Lightning finds dry forest somewhere every step. Most fires stay in one cell and a few run across
//! a region. `World::fires` is what is alight at the moment, for the map; it is never saved and nothing reads it back.

use crate::rng::Rng;
use crate::world::{Fire, Kind, World};

const MOST: usize = 500;

/// How readily a cell burns, 0..1.
pub fn tinder(w: &World, c: usize) -> f32 {
    if w.elev[c] < w.sea || w.flora[c] < 0.12 || w.ice[c] > 1.0 {
        return 0.0;
    }
    let dry = (1.0 - w.cl[c][3] / 1600.0).clamp(0.02, 1.0);
    let warm = ((w.temp(c) - 2.0) / 16.0).clamp(0.0, 1.0);
    let air = ((w.air.o2 / w.air.pressure().max(0.1) - 0.14) / 0.07).clamp(0.0, 1.4);
    (w.flora[c].min(1.0).sqrt() * dry * warm * air).min(1.0)
}

/// Note that a cell is alight, for `left` steps.
pub fn light(w: &mut World, c: usize, left: u8) {
    if w.fires.len() < MOST && !w.fires.iter().any(|f| f.cell as usize == c) {
        w.fires.push(Fire { cell: c as u32, left });
    }
}

pub fn step(w: &mut World) {
    w.fires.retain_mut(|f| {
        f.left = f.left.saturating_sub(1);
        f.left > 0
    });
    if w.flora_stage < 2 {
        return;
    }
    // Chance of its own, so that fires leave the rest of history as it was.
    let mut rng = Rng::new(w.seed ^ w.tick.wrapping_mul(0xA24B_AED4_963E_E407) ^ 0xF1AE);
    let n = w.grid.n();
    let fine = (w.grid.w / 256).pow(2);
    // Over an age the forest has long since grown back; within a lifetime the scar shows.
    let scar = 0.75 * (5.0e-5 / w.dt.max(1e-9)).min(1.0);
    for _ in 0..28 {
        let c = rng.below(n);
        if !rng.chance(0.32 * tinder(w, c)) {
            continue;
        }
        // Few fires are large, and a dry year makes them larger.
        let most = ((1.0 / (1.0 - rng.f()).max(0.004)).powf(0.85) as usize).clamp(1, 60) * fine;
        let mut front = std::collections::VecDeque::from([c]);
        let mut burnt = vec![];
        while let Some(k) = front.pop_front() {
            if burnt.len() >= most {
                break;
            }
            if burnt.contains(&k) || tinder(w, k) < 0.08 {
                continue;
            }
            burnt.push(k);
            for i in 0..8 {
                let nb = w.grid.nb(k, i);
                if rng.chance((1.1 * tinder(w, nb)).min(0.7)) {
                    front.push_back(nb);
                }
            }
        }
        let mut people = None;
        for &k in &burnt {
            light(w, k, 2 + (burnt.len() > 8 * fine) as u8);
            w.haze[k] = (w.haze[k] + 0.12 * scar * w.flora[k]).min(1.0);
            w.flora[k] *= 1.0 - scar;
            if w.polity[k] != 0 {
                people = Some(w.polity[k] as usize - 1);
            }
        }
        if let Some(p) = people.filter(|_| burnt.len() >= 22 * fine) {
            let who = w.polities[p].name.clone();
            w.event(Kind::Life, 2, Some(c), "event.wildfire", format!("A dry season, a spark, and the forests of the {who} are burning."));
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn dry_forests_burn_and_wet_ones_mostly_do_not() {
        let mut w = crate::create(1, 5, 256);
        let (mut lit, mut most, mut rain) = (0, 0, 0.0);
        for _ in 0..60 {
            w.tick();
            lit += w.fires.len();
            most = most.max(w.fires.len());
            rain += w.fires.iter().map(|f| w.cl[f.cell as usize][3]).sum::<f32>();
            assert!(w.fires.iter().all(|f| w.elev[f.cell as usize] >= w.sea));
        }
        assert!(lit > 60 && most < MOST, "{lit} {most}");
        assert!(rain / (lit as f32) < 1200.0, "{}", rain / lit as f32);
        // No oxygen, no fire.
        w.air.o2 = 0.05;
        w.fires.clear();
        step(&mut w);
        assert!(w.fires.is_empty());
    }
}
