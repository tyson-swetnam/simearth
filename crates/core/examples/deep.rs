//! Ocean chemistry over deep time: `deep <preset> <ticks> <every> [seed]`. Peoples are removed.
use tellurion_core::{scenario, world::World};

fn line(w: &World) {
    let c = &w.chem;
    let kg = (w.water - w.ice_gel).max(1.0) as f64 * 5.1e14 * 1027.0;
    let f: Vec<String> = c.flux.iter().map(|x| format!("{:.1}", x * 1e-18)).collect();
    println!(
        "{:5} {:.0}My T{:4.1} volc{:.2} core{:.2} land{:.2} water{:4.0} co2 {:6.0} o2 {:.3} pH{:.2} om{:5.1} dic{:7.2} alk{:7.2} ca{:6.2} so4{:5.1} po4{:.2} ano{:.2} corg{:.1e} carb{:.1e} flux {}",
        w.tick, w.year / 1e6, w.stats.temp, w.volcanic, w.core_heat, w.stats.land, w.water, w.air.co2 * 1e6, w.air.o2, c.ph, c.omega,
        c.dic / kg * 1e3, c.alk / kg * 1e3, c.ca / kg * 1e3, c.so4 / kg * 1e3, c.po4 / kg * 1e6, c.anoxia, c.corg, c.ccarb, f.join(" ")
    );
}
fn main() {
    let a: Vec<usize> = std::env::args().skip(1).filter_map(|x| x.parse().ok()).collect();
    let mut w = scenario::create(a[0] as u8, *a.get(3).unwrap_or(&7) as u64, 256);
    w.civ.fill(0.0);
    w.polity.fill(0);
    w.polities.clear();
    w.civ_clade = 0;
    for g in w.grade.iter_mut() {
        *g = (*g).min(4);
    }
    line(&w);
    for t in 1..=a[1] {
        w.tick();
        if t % a[2] == 0 {
            line(&w);
        }
    }
}
