//! Where buried fuel forms: `fuel <preset> <ticks> <every> [seed]`, shares of the globe.
use tellurion_core::scenario;
fn main() {
    let a: Vec<usize> = std::env::args().skip(1).filter_map(|x| x.parse().ok()).collect();
    let mut w = scenario::create(a[0] as u8, *a.get(3).unwrap_or(&7) as u64, 256);
    for t in 0..=a[1] {
        if t % a[2] == 0 {
            let share = |f: &dyn Fn(usize) -> bool| (0..w.grid.n()).filter(|&c| f(c)).map(|c| w.grid.area[c / w.grid.w]).sum::<f32>();
            let h = |c: usize| w.elev[c] - w.sea;
            println!("{:5} {:6.0}My T{:5.1} stage {} anox {:.2} land {:.3} low {:.3} wet {:.3} green {:.3} | shelf {:.3} | peat {:.4} coal {:.4} (>.3: {:.4}) ooze {:.4} oil {:.4} (>.3: {:.4})",
                w.tick, w.year / 1e6, w.stats.temp, w.flora_stage, w.chem.anoxia, w.stats.land, share(&|c| h(c) >= 0.0 && h(c) < 250.0),
                share(&|c| h(c) >= 0.0 && h(c) < 250.0 && w.cl[c][3] > 850.0), share(&|c| h(c) >= 0.0 && w.flora[c] > 0.25),
                share(&|c| h(c) < 0.0 && h(c) > -600.0), w.stats.peat, w.stats.coal, share(&|c| w.coal[c] > 0.3), share(&|c| w.ooze[c] > 0.0) * 0.0 + w.ooze.iter().sum::<f32>() / w.grid.n() as f32, w.stats.oil, share(&|c| w.oil[c] > 0.3));
        }
        w.tick();
    }
}
