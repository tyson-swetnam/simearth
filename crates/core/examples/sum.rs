//! One line per sample, no event log: `sum <preset> <ticks> <seed> <samples>`
use tellurion_core::{create, world::Phase};
fn main() {
    let a: Vec<u64> = std::env::args().skip(1).filter_map(|x| x.parse().ok()).collect();
    let mut w = create(a[0] as u8, a[2], 256);
    for k in 0..=a[1] {
        w.events.clear();
        if k % (a[1] / a[3]) == 0 {
            let s = &w.stats;
            println!("p{} s{} {:>4} {:<6}{:>5.0}My T{:>4.0} rn{:>4.0} ld{:.2} ice{:.2} co2 {:>6.0} o2 {:.3} st{} flo{:.2} fau{:.2} npp{:.0}/{:.0} pH{:.1} g{:?} {:.0}M t{:.1}",
                a[0], a[2], w.tick, Phase::NAMES[w.phase() as usize], w.year / 1e6, s.temp, s.rain, s.land, s.ice, w.air.co2 * 1e6, w.air.o2,
                w.flora_stage, s.flora_land, s.fauna, s.npp_land, s.npp_sea, w.chem.ph, w.best_grade.iter().max().unwrap(), s.people, w.lead_tech());
        }
        w.tick();
    }
}
