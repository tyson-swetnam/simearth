//! When things happen: `ages <preset> <ticks> [seed]` prints each turning point with its year.
use tellurion_core::{scenario, world::{Kind, World}};

fn main() {
    let a: Vec<usize> = std::env::args().skip(1).filter_map(|x| x.parse().ok()).collect();
    let mut w: World = scenario::create(a[0] as u8, *a.get(2).unwrap_or(&7) as u64, 256);
    for _ in 0..a[1] {
        w.tick();
        let when = if w.era > 0.0 { format!("{:12.1} yr", w.year - w.era) } else { format!("{:9.1} Myr", w.year / 1e6) };
        for e in std::mem::take(&mut w.events).into_iter().filter(|e| e.level >= 2 || (e.kind == Kind::Life && e.level >= 1)) {
            println!("{:5} {when} dt {:9.1} tech {:.2} pop {:7.1}M T {:.1} fuel {} worked {:.2} land {:.3}/{:.3}/{:.3} | {}", w.tick, w.dt * 1e6, w.lead_tech(), w.stats.people, w.stats.temp, w.econ.fuel.map(|x| format!("{x:.2}")).join(" "), w.stats.worked, w.stats.peat, w.stats.coal, w.stats.oil, e.text);
        }
    }
}
