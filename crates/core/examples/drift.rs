//! How far a world drifts from its opening climate: `drift <preset> <ticks> <every> [seed]`.
use tellurion_core::{scenario, world::World};

fn line(w: &World) {
    let s = &w.stats;
    println!(
        "{:5} T {:5.2} sea {:5.2} cloud {:.3} ice {:.3} rain {:4.0} co2 {:4.0} ch4 {:.2} dust {:.3} flora {:.3} haze {:.3} people {:6.1} npp {:.1}/{:.1}",
        w.tick, s.temp, w.sea_temp, s.cloud, s.ice, s.rain, w.air.co2 * 1e6, w.air.ch4 * 1e6, w.air.dust, s.flora_land, s.haze, s.people, s.npp_land, s.npp_sea
    );
}
fn main() {
    let a: Vec<usize> = std::env::args().skip(1).filter_map(|x| x.parse().ok()).collect();
    let mut w = scenario::create(a[0] as u8, *a.get(3).unwrap_or(&7) as u64, 256);
    line(&w);
    for t in 1..=a[1] {
        w.tick();
        if t % a[2] == 0 {
            line(&w);
        }
    }
}
