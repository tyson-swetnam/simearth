//! How much war is there on an Earth left to itself, and what are people short of when they start one?
//!   wars [steps] [seeds]
use tellurion_core::{civ, create};

/// Wars begun, nation-steps, nation-steps at war, then sums of want, hunger for land and food, and unrest, for each age.
type Row = [f32; 6];
fn play(seed: u64, steps: usize) -> [Row; 10] {
    let mut w = create(1, seed + 1, 256);
    let mut r = [[0f32; 6]; 10];
    for _ in 0..steps {
        w.tick();
        if w.departed || w.civ_clade == 0 {
            break;
        }
        for p in w.polities.iter().filter(|p| p.alive) {
            let x = &mut r[p.tech as usize % 10];
            x[1] += 1.0;
            x[2] += (p.war != 0) as u8 as f32;
            x[3] += p.want;
            x[4] += (p.lack == 2 || p.lack == 1) as u8 as f32;
            x[5] += p.unrest;
        }
        let age = w.lead_tech() as usize % 10;
        r[age][0] += w.events.iter().filter(|e| e.cue == "civ.war").count() as f32;
        w.events.clear();
    }
    r
}
fn main() {
    let n = |i: usize, d: usize| std::env::args().nth(i).and_then(|s| s.parse().ok()).unwrap_or(d);
    let (steps, seeds) = (n(1, 900), n(2, 4));
    let all: Vec<_> = std::thread::scope(|s| (0..seeds as u64).map(|k| s.spawn(move || play(k, steps))).collect::<Vec<_>>().into_iter().map(|j| j.join().unwrap()).collect());
    println!("age  wars  nation-steps  at war  want  short of food or land  unrest");
    for a in 1..9 {
        let t: Row = std::array::from_fn(|i| all.iter().map(|r: &[Row; 10]| r[a][i]).sum());
        let m = t[1].max(1.0);
        println!("{a:3} {:5} {:13} {:6.1}% {:5.2} {:10.0}% {:21.2}", t[0], t[1], 100.0 * t[2] / m, t[3] / m, 100.0 * t[4] / m, t[5] / m);
    }
    let _ = civ::WANTS;
}
