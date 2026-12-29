//! Several nations, of two kinds, on one Earth, over and over: how do want, distance and ethics bear
//! on whether they come to terms, fight, or wipe each other out?
//! `cargo run --release --example strangers [clade]`
use tellurion_core::params::P;
use tellurion_core::{civ, create, life};

const RUNS: u64 = 8;
const STEPS: usize = 300;
type Table = [[f32; 5]; 9];

fn play(id: u8, seed: u64, ethics: f32) -> Table {
    let mut w = create(1, seed + 1, 256);
    w.p[P::EfEthics] = ethics;
    // Within reach of the first people, not across an ocean from them.
    let near = |c: usize| w.polities.iter().any(|p| w.grid.disc_distance(p.home as usize, c) < 0.3);
    let c = (0..w.grid.n()).filter(|&c| w.polity[c] == 0 && near(c))
        .max_by(|&a, &b| civ::capacity_for(&w, id, a, 2.0).total_cmp(&civ::capacity_for(&w, id, b, 2.0))).unwrap();
    civ::join(&mut w, id, c, 2.0);
    let mut r = [[0f32; 5]; 9];
    for _ in 0..STEPS {
        let was = w.polities.clone();
        w.tick();
        if w.departed || w.civ_clade == 0 {
            break;
        }
        let l = &w.polities;
        for (k, p) in l.iter().enumerate().take(was.len()) {
            for (o, q) in l.iter().enumerate().take(was.len()).filter(|x| x.0 != k && p.known >> x.0 & 1 == 1) {
                let who = if p.clade != q.clade { 2 } else { (w.apart[k][o] > 0.35) as usize };
                let row = &mut r[who * 3 + if p.want < 0.2 { 0 } else if p.want < 0.45 { 1 } else { 2 }];
                let foe = o as u8 + 1;
                row[0] += (p.alive && q.alive) as u8 as f32;
                row[1] += (p.war == foe && was[k].war != foe) as u8 as f32;
                row[2] += (p.pact & !was[k].pact) as f32 / f32::max(1.0, (1u32 << o) as f32) * ((p.pact & !was[k].pact) >> o & 1) as f32;
                row[3] += (p.war == foe && p.purge && !was[k].purge) as u8 as f32;
                row[4] += (was[k].purge && was[k].war == foe && was[o].alive && !q.alive) as u8 as f32;
            }
        }
        w.events.clear();
    }
    r
}

fn main() {
    let id: u8 = std::env::args().nth(1).and_then(|s| s.parse().ok()).unwrap_or(9);
    println!("{} beside Furbearers, {RUNS} Earths each, {STEPS} steps", life::CLADES[id as usize].name);
    println!("ethics  pair          want        pair-steps  wars/1000  pacts/1000   purges  silenced");
    let all: Vec<(f32, Vec<Table>)> = std::thread::scope(|s| {
        let jobs: Vec<_> = [1.5, 0.1].into_iter().map(|e| (e, (0..RUNS).map(|seed| s.spawn(move || play(id, seed, e))).collect::<Vec<_>>())).collect();
        jobs.into_iter().map(|(e, j)| (e, j.into_iter().map(|j| j.join().unwrap()).collect())).collect()
    });
    for (ethics, runs) in all {
        for i in 0..9 {
            let m = |k: usize| runs.iter().map(|r| r[i][k]).sum::<f32>();
            let per = |k: usize| m(k) / m(0).max(1.0) * 1000.0;
            println!("{ethics:5.1}   {:12} {:8} {:12.0} {:10.2} {:11.2} {:8.0} {:8.0}", ["near kin", "far kin", "other kind"][i / 3], ["little", "some", "a lot"][i % 3], m(0), per(1), per(2), m(3), m(4));
        }
    }
}
