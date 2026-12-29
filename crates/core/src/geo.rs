//! Crust: plates that really move, collide and rift; isostasy; erosion;
//! volcanoes; impacts; and the sea level that falls out of it all.

use crate::chem::Rock;
use crate::grid::{cross, dot, normalize, rotate};
use crate::params::P;
use crate::rng::{Rng, fbm};
use crate::world::{Kind, PlateMove, World};

#[derive(Clone, Debug, PartialEq)]
pub struct Plate {
    pub axis: [f32; 3],
    /// Degrees per million years at nominal core heat.
    pub rate: f32,
    /// Rotation (radians) not yet applied to the crust raster.
    pub acc: f32,
}

pub const OCEAN_CRUST: f32 = 7.0;
/// Crust thicker than this (km) behaves as buoyant continent.
pub const CONT: f32 = 20.0;
/// Metres of surface height per km of crust (isostatic balance).
pub const ISO: f32 = 175.0;
/// Height datum: ordinary 38 km continent floats about 400 m above present seas.
const BASE: f32 = 6225.0;
const MAX_PLATES: usize = 12;

pub fn elevation(thick: f32, age: f32) -> f32 {
    let oceanic = 1.0 - ((thick - OCEAN_CRUST) / (CONT - OCEAN_CRUST)).clamp(0.0, 1.0);
    let ridge = (2500.0 - 300.0 * age.max(0.0).sqrt()).max(0.0);
    ISO * thick - BASE + ridge * oceanic
}

/// Crust (thickness, age) that floats at a given height; inverse of `elevation`.
pub fn crust_for(e: f32) -> (f32, f32) {
    let above_floor = e + BASE - ISO * OCEAN_CRUST;
    if (0.0..2200.0).contains(&above_floor) {
        (OCEAN_CRUST, ((2500.0 - above_floor) / 300.0).powi(2))
    } else {
        // Old, cold crust has no thermal lift, so height is thickness alone.
        (((e + BASE) / ISO).max(1.0), 120.0)
    }
}

fn random_plate(rng: &mut Rng) -> Plate {
    Plate { axis: rng.dir(), rate: rng.range(0.25, 0.8), acc: 0.0 }
}

pub fn init(w: &mut World, land: f32) {
    let seed = w.rng.next_u64() as u32;
    let n = w.grid.n();
    // Continental nuclei: threshold smooth noise at the wanted land fraction.
    let raw: Vec<f32> = w.grid.dir.iter().map(|d| fbm(*d, 1.25, 5, seed)).collect();
    let mut sorted = raw.clone();
    sorted.sort_by(f32::total_cmp);
    let cut = sorted[((1.0 - land) * (n - 1) as f32) as usize];
    for c in 0..n {
        let x = raw[c] - cut;
        let rough = fbm(w.grid.dir[c], 6.0, 4, seed ^ 77);
        w.thick[c] = if x > 0.0 {
            35.0 + (x * 22.0).min(7.0) + rough * 6.0 * (x * 8.0).min(1.0)
        } else {
            (35.0 + x * 190.0).max(OCEAN_CRUST + rough.max(0.0) * 2.0)
        };
        w.age[c] = 40.0 + 50.0 * (1.0 + rough);
        let strata = fbm(w.grid.dir[c], 4.0, 4, seed ^ 191);
        w.rock[c] = if w.thick[c] < CONT {
            Rock::Basalt
        } else if strata > 0.22 {
            Rock::Carbonate
        } else if strata > -0.05 {
            Rock::Shale
        } else {
            Rock::Granite
        } as u8;
    }
    // Plates: noisy Voronoi regions.
    w.plates = (0..10).map(|_| random_plate(&mut w.rng)).collect();
    let seeds: Vec<[f32; 3]> = (0..10).map(|_| w.rng.dir()).collect();
    for c in 0..n {
        let d = w.grid.dir[c];
        let q = [0, 1, 2].map(|k| d[k] + 0.28 * fbm(d, 3.0, 3, seed ^ (k as u32 + 5)));
        let best = (0..seeds.len()).max_by(|&a, &b| dot(seeds[a], q).total_cmp(&dot(seeds[b], q)));
        w.plate[c] = best.unwrap() as u8;
    }
    w.plumes = (0..7).map(|_| w.rng.dir()).collect();
    refresh_elevation(w);
}

pub fn refresh_elevation(w: &mut World) {
    for c in 0..w.grid.n() {
        w.elev[c] = elevation(w.thick[c], w.age[c]);
    }
}

pub fn step(w: &mut World, dt: f32) {
    let heat = (w.core_heat + w.tidal_heat()) * w.p[P::CoreHeat];
    // A hot mantle is runny and sheds heat fast; as it stiffens the loss slows down.
    let life = if w.core_heat > 0.95 { 2600.0 } else { 9000.0 };
    w.core_heat = (w.core_heat * (-dt * w.p[P::CoreCooling] / life).exp()).max(0.02);
    for a in w.age.iter_mut() {
        *a += dt;
    }
    let cell = std::f32::consts::TAU / w.grid.w as f32;
    let mut furthest = 0f32;
    let speed = heat.sqrt() * w.p[P::PlateDrift] * dt;
    for p in w.plates.iter_mut() {
        p.acc = (p.acc + (p.rate * speed).to_radians()).min(2.6 * cell);
        furthest = furthest.max(p.acc);
    }
    if furthest > 2.0 * cell {
        move_plates(w);
        reorganise(w);
        // Erosion must see the crust where it now is.
        refresh_elevation(w);
    }
    volcanoes(w, dt, heat);
    // Overthick crust cannot hold itself up: ranges spread sideways and their dense
    // roots drip into the mantle, so high plateaus last tens of millions of years.
    let sag = (dt / 70.0).min(0.2);
    for t in w.thick.iter_mut() {
        if *t > 39.0 {
            *t -= (*t - 39.0) * sag;
        }
    }
    if dt > 0.01 {
        freeboard(w, dt, heat);
    }
    erode(w, dt);
    random_impacts(w, dt);
    refresh_elevation(w);
}

/// Resample the crust raster under each plate's accumulated rotation. Values are
/// copied, never blended, so coastlines do not blur away over a billion years.
fn move_plates(w: &mut World) {
    let g = &w.grid;
    let n = g.n();
    let cont_frac: f32 =
        (0..n).filter(|&c| w.thick[c] > CONT).map(|c| g.area[c / g.w]).sum();
    // Arc growth is throttled so continents neither vanish nor swallow the sea.
    let accretion = ((0.52 - cont_frac) / 0.05).clamp(0.05, 4.0);
    // Rounding to whole cells always the same way would shear a continent apart row
    // by row. One low-discrepancy offset for the whole globe makes the errors cancel.
    let dither = [0.754_877_67_f64, 0.569_840_3].map(|a| (w.tick as f64 * a).fract() as f32 - 0.5);
    let source = |d: [f32; 3]| {
        let lat = d[2].clamp(-1.0, 1.0).asin();
        let x = (d[1].atan2(d[0]) / std::f32::consts::TAU + 0.5) * g.w as f32 + dither[0];
        let y = (0.5 - lat / std::f32::consts::PI) * g.h as f32 + dither[1];
        g.at(x.floor() as isize, y.floor() as isize)
    };
    const GAP: u8 = 255;
    let mut plate = vec![GAP; n];
    let (mut thick, mut age) = (vec![0f32; n], vec![0f32; n]);
    let mut from = vec![u32::MAX; n];
    let mut spill: Vec<(usize, f32)> = vec![];
    for c in 0..n {
        let cos = g.cos[c / g.w];
        let mut cand: u16 = 1 << w.plate[c];
        if cos < 0.12 {
            cand = (1u32 << w.plates.len()).wrapping_sub(1) as u16;
        } else {
            let wide = (1.0 / cos).ceil() as isize;
            for r in 1..=3isize {
                for (i, j) in [(1, 0), (-1, 0), (0, 1), (0, -1), (1, 1), (-1, 1), (1, -1), (-1, -1)] {
                    cand |= 1 << w.plate[g.off(c, i * r * wide, j * r)];
                }
            }
        }
        // (plate, thickness, age, source cell) of the plate that ends up on top.
        let mut top: Option<(u8, f32, f32, usize)> = None;
        for p in 0..w.plates.len() {
            if cand & (1 << p) == 0 {
                continue;
            }
            let pl = &w.plates[p];
            let s = source(rotate(g.dir[c], pl.axis, -pl.acc));
            if w.plate[s] as usize != p {
                continue;
            }
            let me = (p as u8, w.thick[s], w.age[s], s);
            top = Some(match top {
                None => me,
                Some(o) => {
                    // Continents ride over sea floor. Between equals the same plate wins
                    // all along the boundary, or the two would shuffle like cards.
                    let me_wins = match (me.1 > CONT, o.1 > CONT) {
                        (true, false) => true,
                        (false, true) => false,
                        _ => w.plates[p].rate < w.plates[o.0 as usize].rate,
                    };
                    let (mut win, lose) = if me_wins { (me, o) } else { (o, me) };
                    if lose.1 > CONT {
                        // Continents collide: crust is stacked into mountains.
                        win.1 += lose.1.min(58.0) * 0.55;
                        w.lava[c] = w.lava[c].max(0.05);
                    } else {
                        // Subduction: a volcanic arc grows on the overriding plate. Arcs
                        // mature toward ordinary continental thickness, then stop.
                        let room = ((44.0 - win.1) / 12.0).clamp(0.0, 1.0);
                        win.1 += (if win.1 > CONT { 1.8 } else { 3.6 }) * accretion * room;
                        w.lava[c] = w.lava[c].max(0.45);
                    }
                    if win.1 > 58.0 {
                        spill.push((c, win.1 - 58.0));
                        win.1 = 58.0;
                    }
                    win
                }
            });
        }
        if let Some((p, t, a, s)) = top {
            (plate[c], thick[c], age[c], from[c]) = (p, t, a, s as u32);
        }
    }
    // Gaps. A lone hole is only rounding, so its neighbours close over it; anything
    // wider is a rift where the sea floor tears open and new crust wells up.
    let mut fresh = vec![0u8; if w.track_moves { n } else { 0 }];
    let holes: Vec<usize> = (0..n).filter(|&c| plate[c] == GAP).collect();
    let fills: Vec<(u8, f32, f32, u32)> = holes.iter().map(|&c| {
        let nb: Vec<usize> = (0..8).map(|k| g.nb(c, k)).filter(|&k| plate[k] != GAP).collect();
        let near = nb.iter().copied().max_by(|&a, &b| thick[a].total_cmp(&thick[b]));
        match near {
            Some(k) if nb.len() >= 6 => {
                let mean = |v: &[f32]| nb.iter().map(|&k| v[k]).sum::<f32>() / nb.len() as f32;
                (plate[k], mean(&thick), mean(&age), from[k])
            }
            _ => (w.plate[c], OCEAN_CRUST, 0.0, u32::MAX),
        }
    }).collect();
    for (&c, f) in holes.iter().zip(fills) {
        (plate[c], thick[c], age[c], from[c]) = f;
        if f.3 == u32::MAX {
            w.lava[c] = w.lava[c].max(0.25);
            if let Some(f) = fresh.get_mut(c) {
                *f = 255;
            }
        }
    }
    // Excess from collisions spreads into plateaus behind the range.
    for (c, extra) in spill {
        for k in 0..8 {
            let nb = g.nb(c, k);
            if plate[nb] == plate[c] && thick[nb] < 58.0 {
                // What will not fit founders into the mantle.
                thick[nb] = (thick[nb] + extra / 8.0).min(58.0);
            }
        }
    }
    // Fragments stranded on another plate are welded to it.
    for _ in 0..2 {
        let old = plate.clone();
        for c in 0..n {
            let mut votes = [0u8; MAX_PLATES + 1];
            (0..8).for_each(|k| votes[old[g.nb(c, k)] as usize] += 1);
            if votes[old[c] as usize] <= 3 {
                let best = (0..votes.len()).max_by_key(|&p| votes[p]).unwrap();
                if votes[best] >= 5 {
                    plate[c] = best as u8;
                }
            }
        }
    }
    if w.track_moves {
        let rot = w.plates.iter().map(|p| [p.axis[0], p.axis[1], p.axis[2], p.acc]).collect();
        w.moves.push(PlateMove { plate: plate.clone(), fresh, rot });
    }
    let kept = |s: u32| s != u32::MAX;
    w.rock = from.iter().map(|&s| if kept(s) { w.rock[s as usize] } else { Rock::Basalt as u8 }).collect();
    for field in [&mut w.peat, &mut w.ooze, &mut w.coal, &mut w.oil] {
        *field = from.iter().map(|&s| if kept(s) { field[s as usize] } else { 0.0 }).collect();
    }
    w.thick = thick;
    w.age = age;
    w.plate = plate;
    for p in w.plates.iter_mut() {
        p.acc = 0.0;
    }
}

/// Merge slivers, split super-plates, and let headings wander.
fn reorganise(w: &mut World) {
    let g = &w.grid;
    let np = w.plates.len();
    let mut area = vec![0f32; np];
    for c in 0..g.n() {
        area[w.plate[c] as usize] += g.area[c / g.w];
    }
    if let Some(small) = (0..np).find(|&p| area[p] < 0.008) {
        if np > 6 {
            for c in 0..g.n() {
                if w.plate[c] as usize == small {
                    let nb = (0..8).map(|k| w.plate[g.nb(c, k)]).find(|&q| q as usize != small);
                    let big = (0..np).max_by(|&a, &b| area[a].total_cmp(&area[b])).unwrap();
                    w.plate[c] = nb.unwrap_or(big as u8);
                }
            }
            for q in w.plate.iter_mut() {
                if *q as usize == np - 1 {
                    *q = small.min(np - 1) as u8;
                }
            }
            w.plates.swap_remove(small);
            return;
        }
    }
    let big = (0..np).max_by(|&a, &b| area[a].total_cmp(&area[b])).unwrap();
    if np < MAX_PLATES && area[big] > 0.24 && w.rng.chance(0.08 * w.evolution()) {
        // A rift opens along a wobbly great circle through the plate's middle.
        let mut mid = [0f32; 3];
        for c in 0..g.n() {
            if w.plate[c] as usize == big {
                for k in 0..3 {
                    mid[k] += g.dir[c][k] * g.cos[c / g.w];
                }
            }
        }
        let normal = normalize(cross(normalize(mid), w.rng.dir()));
        let seed = w.rng.next_u64() as u32;
        for c in 0..g.n() {
            if w.plate[c] as usize == big && dot(g.dir[c], normal) + 0.14 * fbm(g.dir[c], 3.0, 3, seed) > 0.0 {
                w.plate[c] = np as u8;
            }
        }
        let rate = w.plates[big].rate;
        // The halves separate: rotate about axes that carry them apart.
        let away = normalize(cross(normalize(mid), normal));
        w.plates[big] = Plate { axis: away.map(|v| -v), rate, acc: 0.0 };
        w.plates.push(Plate { axis: away, rate, acc: 0.0 });
    }
    let k = w.rng.below(w.plates.len());
    let nudge = w.rng.dir();
    let p = &mut w.plates[k];
    p.axis = normalize([0, 1, 2].map(|i| p.axis[i] + 0.12 * nudge[i]));
    p.rate = (p.rate * w.rng.range(0.9, 1.11)).clamp(0.15, 0.95);
}

fn volcanoes(w: &mut World, dt: f32, heat: f32) {
    let cool = (-dt.max(0.02) * 1.2).exp();
    for l in w.lava.iter_mut() {
        *l *= cool;
    }
    let act = heat * w.p[P::Volcanism];
    w.volcanic = act;
    // Mantle plumes stay put while plates slide over them, leaving island chains.
    for k in 0..w.plumes.len() {
        if w.rng.chance((act * dt * 0.8).min(0.9)) {
            let c = w.grid.cell_of(w.plumes[k]);
            w.lava[c] = 1.0;
            if w.thick[c] < 42.0 {
                w.thick[c] += 3.0;
            }
        }
    }
    // Rare great eruptions, on any crust that is already active.
    if w.rng.chance((act * (0.0012 * dt + 0.00005)).min(0.3)) {
        for _ in 0..60 {
            let c = w.rng.below(w.grid.n());
            if w.lava[c] > 0.03 || w.rng.chance(0.03) {
                erupt(w, c, 1.0);
                break;
            }
        }
    }
}

pub fn erupt(w: &mut World, c: usize, size: f32) {
    for (k, f) in w.grid.disc(c, 0.055 * size.sqrt()) {
        w.thick[k] = (w.thick[k] + 9.0 * f * size).min(w.thick[k].max(62.0));
        w.lava[k] = w.lava[k].max(f.sqrt());
        if f > 0.2 {
            w.rock[k] = Rock::Basalt as u8;
        }
        w.flora[k] *= 1.0 - f;
        w.pop[k] *= 1.0 - f;
        w.civ[k] *= 1.0 - f;
    }
    w.air.dust += 0.10 * size;
    w.air.sulphur = (w.air.sulphur + 0.022 * size).min(0.4);
    w.air.co2 += 0.00004 * size;
    w.event(Kind::Geology, 1, Some(c), "event.volcano", "A great volcano has erupted. Its sulphur haze will dim the sun for years.".into());
}

/// Where a continent wants to float. Its stretched margins lie awash as shelves, rivers build
/// plains behind them, and the interior stands a few hundred metres up: lower over basins
/// full of mud, higher over old granite. Worn crust is rebuilt from below by magma that
/// stalls at its base; high ground near the sea is planed off.
fn freeboard(w: &mut World, dt: f32, heat: f32) {
    let n = w.grid.n();
    // Steps from the edge of the continent, by a flood from the ocean floor.
    let mut far = vec![u16::MAX; n];
    let mut front: Vec<u32> = (0..n as u32).filter(|&c| w.thick[c as usize] <= CONT).collect();
    front.iter().for_each(|&c| far[c as usize] = 0);
    let mut d = 0;
    while !front.is_empty() {
        d += 1;
        let mut next = vec![];
        for c in front {
            for nb in w.grid.nb4(c as usize) {
                if far[nb] == u16::MAX {
                    far[nb] = d;
                    next.push(nb as u32);
                }
            }
        }
        front = next;
    }
    let deg = 360.0 / w.grid.w as f32;
    let sea = w.sea.clamp(-900.0, 500.0);
    let rise = (dt / 130.0 * heat.sqrt()).min(0.2);
    for c in 0..n {
        let t = w.thick[c];
        if t <= CONT || t > 40.0 {
            continue;
        }
        let x = far[c] as f32 * deg;
        let ground = [0.0, 160.0, -130.0, 0.0, 0.0][w.rock[c].min(4) as usize];
        let plain = -300.0 + 75.0 * x.min(5.0) + 34.0 * (x - 5.0).clamp(0.0, 13.0);
        let want = (sea + plain + ground * (x / 6.0).min(1.0) + BASE) / ISO;
        let planed = (dt / if x < 5.0 { 70.0 } else { 260.0 } * w.p[P::Erosion]).min(0.2);
        w.thick[c] += (want - t) * if want > t { rise } else { planed };
    }
}

fn erode(w: &mut World, dt: f32) {
    let rate = 0.0045 * w.p[P::Erosion] * dt;
    if rate < 1e-6 {
        return;
    }
    for c in 0..w.grid.n() {
        let e = w.elev[c];
        if e < w.sea {
            continue;
        }
        let low = w.grid.nb4(c).into_iter().min_by(|&a, &b| w.elev[a].total_cmp(&w.elev[b])).unwrap();
        let drop = e - w.elev[low].max(w.sea - 600.0);
        if drop > 0.0 {
            let wet = 0.25 + (w.cl[c][3] / 1000.0).min(2.5);
            let dm = drop * (rate * wet).min(0.2) / ISO;
            w.thick[c] -= dm;
            w.thick[low] += dm;
            // Deep erosion unroofs granite; what it carried off settles as shale.
            if w.rng.chance(dm * 0.35) {
                w.rock[low] = Rock::Shale as u8;
                if w.thick[c] > 38.0 {
                    w.rock[c] = Rock::Granite as u8;
                }
            }
        }
    }
}

fn random_impacts(w: &mut World, dt: f32) {
    // Bombardment fades as the young system clears its debris.
    let young = 1.0 + 14.0 * (-(w.year as f32) / 3.0e8).exp();
    if w.rng.chance((0.0022 * dt * young * w.p[P::Impacts]).min(0.5)) {
        let c = w.rng.below(w.grid.n());
        let size = 0.35 + w.rng.f().powi(6) * 2.2;
        let icy = w.rng.chance(0.3);
        impact(w, c, size, icy);
        if !icy {
            crate::mirror::stowaway(w);
        }
    }
}

pub fn impact(w: &mut World, c: usize, size: f32, icy: bool) {
    crater(w, c, size, icy);
    let what = match (icy, size > 1.1) {
        (true, _) => "A comet has struck, bringing fresh water.",
        (false, true) => "A huge asteroid has struck. Dust is choking the sky.",
        (false, false) => "An asteroid has struck.",
    };
    w.event(Kind::Geology, if size > 1.1 { 3 } else { 1 }, Some(c), if icy { "event.comet" } else if size > 1.1 { "event.impact" } else { "event.asteroid" }, what.into());
}
/// What an impact does, without telling anybody.
pub fn crater(w: &mut World, c: usize, size: f32, icy: bool) {
    let r = 0.05 * size;
    for (k, f) in w.grid.disc(c, r * 2.2) {
        // Raised rim, excavated bowl.
        let x = 1.0 - f;
        let bowl = if x < 0.45 { -(1.0 - x / 0.45) * 9.0 } else { (1.0 - (x - 0.45) / 0.55) * 2.2 };
        w.thick[k] = (w.thick[k] + bowl * size.min(1.6)).max(2.0);
        if !icy {
            w.lava[k] = w.lava[k].max(f * 0.8);
        }
        let kill = 1.0 - (f * 1.8).min(1.0);
        w.pop[k] *= kill;
        w.flora[k] *= kill;
        w.micro[k] *= kill;
        w.civ[k] *= kill;
    }
    if icy {
        w.water += 45.0 * size;
        w.air.dust += 0.05 * size;
    } else {
        w.air.dust += 0.45 * size * size;
        w.air.co2 += 0.0001 * size;
    }
    w.impacts += 1;
}

/// Find the sea level that holds the planet's liquid water.
pub fn solve_sea(w: &mut World) {
    let g = &w.grid;
    let mut ice = 0.0;
    for c in 0..g.n() {
        if w.elev[c] > w.sea {
            ice += w.ice[c] * 0.9 * g.area[c / g.w];
        }
    }
    w.ice_gel = ice;
    let liquid = ((w.water - ice) * (1.0 - w.steam)).max(0.0);
    let (lo0, hi0) = w.elev.iter().fold((f32::MAX, f32::MIN), |(a, b), &e| (a.min(e), b.max(e)));
    if liquid < 1.0 {
        w.sea = lo0 - 1.0;
        return;
    }
    let (mut lo, mut hi) = (lo0, hi0 + liquid);
    for _ in 0..18 {
        let mid = 0.5 * (lo + hi);
        let mut vol = 0.0;
        for j in 0..g.h {
            let row: f32 = w.elev[j * g.w..(j + 1) * g.w].iter().map(|e| (mid - e).max(0.0)).sum();
            vol += row * g.area[j];
        }
        if vol > liquid { hi = mid } else { lo = mid }
    }
    w.sea = 0.5 * (lo + hi);
}
