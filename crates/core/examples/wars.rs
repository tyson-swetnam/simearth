//! How much war is there on an Earth left to itself, and what are people short of when they start one?
//!   wars [steps] [seeds] [troubles 0 or 1]
use tellurion_core::create;

/// Wars begun, nation-steps, nation-steps at war, then sums of want, hunger for land and food, unrest, shortage of power
/// and wars meant to leave nobody, for each age.
type Row = [f32; 8];
fn play(seed: u64, steps: usize, care: u8) -> [Row; 10] {
    let mut w = create(1, seed + 1, 256);
    w.trials.care = care;
    let mut r = [[0f32; 8]; 10];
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
            x[6] += 1.0 - w.econ.met;
        }
        let age = w.lead_tech() as usize % 10;
        r[age][0] += w.events.iter().filter(|e| e.cue == "civ.war").count() as f32;
        r[age][7] += w.events.iter().filter(|e| e.cue == "civ.purge").count() as f32;
        w.events.clear();
    }
    r
}
fn main() {
    let n = |i: usize, d: usize| std::env::args().nth(i).and_then(|s| s.parse().ok()).unwrap_or(d);
    let (steps, seeds) = (n(1, 900), n(2, 4));
    let all: Vec<_> = std::thread::scope(|s| (0..seeds as u64).map(|k| s.spawn(move || play(k, steps, n(3, 1) as u8))).collect::<Vec<_>>().into_iter().map(|j| j.join().unwrap()).collect());
    println!("age  wars  nation-steps  at war  want  short of food or land  unrest  no power  purges");
    for a in 1..9 {
        let t: Row = std::array::from_fn(|i| all.iter().map(|r: &[Row; 10]| r[a][i]).sum());
        let m = t[1].max(1.0);
        println!("{a:3} {:5} {:13} {:6.1}% {:5.2} {:10.0}% {:21.2} {:9.2} {:7}", t[0], t[1], 100.0 * t[2] / m, t[3] / m, 100.0 * t[4] / m, t[5] / m, t[6] / m, t[7]);
    }
}
