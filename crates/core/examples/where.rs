//! Where on the planet do the notices come from, next to where the people and the land are?
//!   where [world] [steps] [seeds] [least level: 1 is what only the Log tells]
use tellurion_core::create;
use std::collections::BTreeMap;

const PLACES: [&str; 7] = ["North America", "South America", "Europe", "Africa, Middle East", "Asia", "Australia, Pacific", "poles"];
fn place(lon: f32, lat: f32) -> usize {
    if lat.abs() > 66.0 { 6 }
    else if lon < -30.0 && lon > -170.0 { if lat > 12.0 { 0 } else { 1 } }
    else if lon <= -170.0 || (lon > 110.0 && lat < -10.0) || lon > 160.0 { 5 }
    else if lat > 36.0 && lon < 45.0 { 2 }
    else if lon < 60.0 { 3 }
    else { 4 }
}
type Tally = (BTreeMap<String, [u32; 7]>, [f32; 7], u32);
fn play(world: u8, seed: u64, steps: usize, least: u8) -> Tally {
    let mut w = create(world, seed, 256);
    w.trials.care = 1;
    let (mut t, mut folk, mut nowhere) = (BTreeMap::new(), [0f32; 7], 0);
    for i in 0..steps {
        w.tick();
        if w.departed { break; }
        for e in w.events.drain(..).filter(|e| e.level >= least) {
            match e.cell {
                Some(c) => { let (lon, lat) = w.grid.lonlat(c as usize); t.entry(e.cue.to_string()).or_insert([0; 7])[place(lon, lat)] += 1; }
                None => nowhere += 1,
            }
        }
        if i % 20 == 0 {
            for c in 0..w.grid.n() { if w.civ[c] > 0.0 { let (lon, lat) = w.grid.lonlat(c); folk[place(lon, lat)] += w.civ[c]; } }
        }
    }
    (t, folk, nowhere)
}
fn main() {
    let n = |i: usize, d: usize| std::env::args().nth(i).and_then(|s| s.parse().ok()).unwrap_or(d);
    let (world, steps, seeds) = (n(1, 1) as u8, n(2, 1500), n(3, 4));
    let all: Vec<Tally> = std::thread::scope(|s| (0..seeds as u64).map(|k| s.spawn(move || play(world, k + 1, steps, n(4, 2) as u8))).collect::<Vec<_>>().into_iter().map(|j| j.join().unwrap()).collect());
    println!("{:<20}{}", "", PLACES.map(|p| format!("{p:>20}")).concat());
    let mut sum: BTreeMap<String, [u32; 7]> = BTreeMap::new();
    for (t, ..) in &all { for (k, v) in t { let x = sum.entry(k.clone()).or_insert([0; 7]); for i in 0..7 { x[i] += v[i]; } } }
    for (k, v) in &sum { println!("{k:<20}{}", v.map(|x| format!("{x:>20}")).concat()); }
    let tot: [u32; 7] = std::array::from_fn(|i| sum.values().map(|v| v[i]).sum());
    println!("{:<20}{}", "ALL", tot.map(|x| format!("{x:>20}")).concat());
    let folk: [f32; 7] = std::array::from_fn(|i| all.iter().map(|a| a.1[i]).sum());
    let f: f32 = folk.iter().sum();
    println!("{:<20}{}", "share of people", folk.map(|x| format!("{:>19.0}%", 100.0 * x / f)).concat());
    println!("without a place: {}", all.iter().map(|a| a.2).sum::<u32>());
}
