//! Where the rain goes, and what that makes of a place to live.
//!
//! Every land cell is given one lower neighbour to drain to, by flooding inward from the sea with
//! the lowest ground first (Barnes and others, 2014), so every river reaches the coast. Rain less
//! what the sun takes back is then added up on the way down.

use crate::grid::Grid;
use crate::world::World;

pub const SEA: u32 = u32::MAX;

pub struct Rivers {
    /// The cell each land cell drains to, or `SEA` for open water.
    pub down: Vec<u32>,
    /// Water passing through, km³ a year. The Nile carries about 90, the Amazon about 6600.
    pub flow: Vec<f32>,
}

pub fn drain(w: &World) -> Rivers {
    let g = &w.grid;
    let n = g.n();
    let mut down = vec![SEA; n];
    let mut seen = vec![false; n];
    // Buckets ten metres deep do for a heap, and keep the work in proportion to the map.
    const STEP: f32 = 10.0;
    let level = |c: usize| (((w.elev[c] - w.sea) / STEP) as usize).min(1499);
    let mut deck: Vec<Vec<u32>> = vec![vec![]; 1500];
    for c in 0..n {
        if w.elev[c] < w.sea {
            seen[c] = true;
        }
    }
    for c in 0..n {
        if seen[c] && (0..8).any(|k| !seen[g.nb(c, k)]) {
            deck[0].push(c as u32);
        }
    }
    if deck[0].is_empty() {
        // A world with no sea drains to its lowest hollow.
        let c = (0..n).min_by(|&a, &b| w.elev[a].total_cmp(&w.elev[b])).unwrap();
        if !seen[c] {
            seen[c] = true;
            deck[0].push(c as u32);
        }
    }
    let mut order = Vec::with_capacity(n);
    for i in 0..deck.len() {
        let mut k = 0;
        while k < deck[i].len() {
            let c = deck[i][k] as usize;
            k += 1;
            order.push(c as u32);
            for d in 0..8 {
                let nb = g.nb(c, d);
                if !seen[nb] {
                    seen[nb] = true;
                    down[nb] = c as u32;
                    deck[level(nb).max(i)].push(nb as u32);
                }
            }
        }
        deck[i] = vec![];
    }
    // Where there is a choice of lower neighbours, water takes the steepest. That can only point
    // to ground flooded earlier, so no river ever runs in a ring.
    let mut rank = vec![0u32; n];
    order.iter().enumerate().for_each(|(i, &c)| rank[c as usize] = i as u32 + 1);
    for &c in &order {
        let c = c as usize;
        if down[c] == SEA || w.elev[down[c] as usize] < w.sea {
            continue;
        }
        let fall = |k: usize| (w.elev[c] - w.elev[k]) / g.disc_distance(c, k).max(1e-5);
        let best = (0..8).map(|k| g.nb(c, k)).filter(|&k| rank[k] < rank[c] && w.elev[k] >= w.sea).max_by(|&a, &b| fall(a).total_cmp(&fall(b)));
        if let Some(k) = best.filter(|&k| fall(k) > fall(down[c] as usize)) {
            down[c] = k as u32;
        }
    }
    let mut flow = vec![0f32; n];
    for &c in order.iter().rev() {
        let c = c as usize;
        if w.elev[c] < w.sea {
            continue;
        }
        // Dry country gives most of its rain straight back to the air.
        let rain = w.cl[c][3].max(0.0);
        let thirst = 450.0 + 28.0 * w.temp(c).clamp(0.0, 35.0);
        flow[c] += rain * rain / (rain + thirst) * g.area[c / g.w] * 510.0;
        if down[c] != SEA {
            flow[down[c] as usize] += flow[c];
        }
    }
    Rivers { down, flow }
}
/// A river's size on a scale people would use, 0 for a brook to 1 for the Amazon.
pub fn strength(flow: f32) -> f32 {
    ((flow.max(1e-3).log10() - 0.9) / 2.7).clamp(0.0, 1.0)
}

/// How strongly deep cold water, full of food, wells up along a coast: strongest where a sea lies
/// west of land under the trade winds, as off Peru and Namibia, and again under the westerlies.
pub fn upwelling(w: &World, c: usize) -> f32 {
    if w.elev[c] >= w.sea {
        return 0.0;
    }
    let g = &w.grid;
    let lat = g.lat[c / g.w].abs().to_degrees();
    let band = |at: f32, wide: f32| (1.0 - ((lat - at) / wide).powi(2)).max(0.0);
    let pull = band(22.0, 18.0) + 0.35 * band(52.0, 14.0);
    if pull <= 0.0 {
        return 0.0;
    }
    let reach = 2 * (g.w / 256) as isize;
    let land = (1..=reach).any(|i| w.elev[g.off(c, i, 0)] >= w.sea);
    if land { pull.min(1.0) } else { 0.0 }
}

/// Spread each value to its neighbours, `far` cells out, so that a finer map gives the same reach.
fn spill(g: &Grid, v: &mut Vec<f32>, far: usize, keep: f32) {
    let fade = keep.powf(1.0 / far as f32);
    for _ in 0..far {
        let was = v.clone();
        for c in 0..v.len() {
            let near = (0..8).map(|k| was[g.nb(c, k)]).fold(0.0, f32::max);
            v[c] = v[c].max(near * fade);
        }
    }
}

/// Fill in `w.fresh`, how much river water is to hand (0 to 1), and `w.site`, how good a place is
/// for a town for its lie alone: about 1 for ordinary country, up to 2.6 at the mouth of a great river.
pub fn survey(w: &mut World) {
    let r = drain(w);
    let g = &w.grid;
    let n = g.n();
    let far = (g.w / 256).max(1);
    let dry = |c: usize| w.elev[c] >= w.sea;
    let mut fresh: Vec<f32> = (0..n).map(|c| if dry(c) { strength(r.flow[c]) } else { 0.0 }).collect();
    let mut mouth: Vec<f32> = (0..n).map(|c| if dry(c) && r.down[c] != SEA && !dry(r.down[c] as usize) { fresh[c] } else { 0.0 }).collect();
    let coast = |c: usize| !dry(c) && (0..8).any(|k| dry(g.nb(c, k)));
    let mut fish: Vec<f32> = (0..n).map(|c| if coast(c) { (0.45 * w.micro[c] + 0.8 * upwelling(w, c)).min(1.0) } else { 0.0 }).collect();
    // A bay is water with land most of the way round.
    let mut bay: Vec<f32> = (0..n).map(|c| {
        if !coast(c) {
            return 0.0;
        }
        const D: [(isize, isize); 8] = [(1, 0), (-1, 0), (0, -1), (0, 1), (1, 1), (-1, 1), (1, -1), (-1, -1)];
        let shut = D.iter().filter(|d| (1..=3 * far as isize).any(|i| dry(g.off(c, d.0 * i, d.1 * i)))).count();
        ((shut as f32 - 4.0) / 3.0).clamp(0.0, 1.0)
    }).collect();
    spill(g, &mut fresh, far, 0.6);
    spill(g, &mut mouth, far, 0.5);
    spill(g, &mut fish, far, 0.9);
    spill(g, &mut bay, far, 0.9);
    let site = (0..n).map(|c| {
        if !dry(c) {
            return 1.0 + 0.8 * upwelling(w, c);
        }
        let f = far as isize;
        let rough = [(f, 0), (-f, 0), (0, f), (0, -f)].iter().map(|d| (w.elev[g.off(c, d.0, d.1)].max(w.sea) - w.elev[c]).abs()).sum::<f32>() / 4.0;
        let flat = (1.0 - rough / 900.0).clamp(0.0, 1.0);
        (0.35 + 0.40 * flat + 0.85 * fresh[c] * (0.4 + 0.6 * flat) + 0.6 * mouth[c] + 0.45 * fish[c] + 0.2 * bay[c]).min(2.6)
    }).collect();
    (w.fresh, w.site) = (fresh, site);
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn rivers_run_down_to_the_sea() {
        let mut w = crate::create(1, 5, 256);
        for _ in 0..3 {
            w.tick();
        }
        let r = drain(&w);
        let n = w.grid.n();
        let mut out = 0.0;
        for c in (0..n).filter(|&c| w.elev[c] >= w.sea) {
            let (mut at, mut left) = (c, n);
            while w.elev[at] >= w.sea {
                assert!(r.down[at] != SEA && left > 0, "stuck at {at}");
                (at, left) = (r.down[at] as usize, left - 1);
            }
            if w.elev[r.down[c] as usize] < w.sea {
                out += r.flow[c];
            }
        }
        // All the world's rivers together bring down about 40,000 km³ a year.
        assert!((12_000.0..90_000.0).contains(&out), "{out}");
        survey(&mut w);
        let (mut sum, mut land) = (0.0, 0.0);
        for c in (0..n).filter(|&c| w.elev[c] >= w.sea) {
            sum += w.site[c] * w.grid.area[c / w.grid.w];
            land += w.grid.area[c / w.grid.w];
        }
        assert!((0.7..1.25).contains(&(sum / land)), "mean site {}", sum / land);
        let biggest = (0..n).filter(|&c| w.elev[c] >= w.sea).max_by(|&a, &b| r.flow[a].total_cmp(&r.flow[b])).unwrap();
        assert!(w.site[biggest] > 1.3, "{}", w.site[biggest]);
    }
    #[test]
    fn cold_water_wells_up_west_of_land() {
        let w = crate::create(1, 5, 256);
        let at = |lon: f32, lat: f32| {
            let (lo, la) = (lon.to_radians(), lat.to_radians());
            w.grid.cell_of([la.cos() * lo.cos(), la.cos() * lo.sin(), la.sin()])
        };
        // The best within two cells: real coasts do not run along a map's rows.
        let best = |lon: f32, lat: f32| (-2..=2).map(|i| upwelling(&w, w.grid.off(at(lon, lat), i, 0))).fold(0.0, f32::max);
        assert!(best(-78.0, -12.0) > 0.4 && best(12.0, -22.0) > 0.4);
        assert_eq!(best(-150.0, 20.0), 0.0);
    }
}
