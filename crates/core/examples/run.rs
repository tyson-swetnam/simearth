//! Headless run: `cargo run --release --example run -- <preset 0-5> <ticks> [seed] [width]`
use std::time::Instant;
use tellurion_core::{create, world::Phase};

fn main() {
    let a: Vec<u64> = std::env::args().skip(1).filter_map(|x| x.parse().ok()).collect();
    let get = |i: usize, d: u64| a.get(i).copied().unwrap_or(d);
    let (preset, ticks) = (get(0, 0), get(1, 3000));
    let t0 = Instant::now();
    let mut w = create(preset as u8, get(2, 7), get(3, 256) as usize);
    println!("{} created in {:?}", w.name, t0.elapsed());
    let t1 = Instant::now();
    for k in 0..=ticks {
        for e in w.events.drain(..).filter(|e| e.level >= 2) {
            println!("      * {:>9.1} Myr  {}", e.year / 1e6, e.text);
        }
        if k % (ticks / 24).max(1) == 0 {
            let s = &w.stats;
            println!(
                "{:>5} {:<6} {:>8.1}My T{:>6.1} rain{:>5.0} cld{:.2} land{:.2} ice{:.2} | co2 {:>8.0}ppm o2 {:.4} ch4 {:.0}ppm | mic{:.2} flo{:.2} fun{:.2} fau{:.2} npp {:.0}/{:.0} | pH{:.1} Om{:.1} nP{:.2} S{:.2} C{:.2} Fe{:.0e} | {:.0}M tech{:.1} met{:.2} | day{:.0} tide{:.1} pl{} fx{:.0}",
                w.tick, Phase::NAMES[w.phase() as usize], w.year / 1e6, s.temp, s.rain, s.cloud, s.land, s.ice,
                w.air.co2 * 1e6, w.air.o2, w.air.ch4 * 1e6, s.micro, s.flora_land, s.fungi, s.fauna, s.npp_land, s.npp_sea,
                w.chem.ph, w.chem.omega, w.chem.newp, w.chem.flux[0] / 6.65e18, w.chem.flux[1] / 13.35e18, w.chem.fe,
                s.people, w.lead_tech(), w.econ.met, w.day_len, w.tide(), w.plates.len(), w.flux
            );
        }
        w.tick();
    }
    println!("{:.2} ms/tick", t1.elapsed().as_secs_f64() * 1000.0 / ticks as f64);
    println!("fluxes 1e18 mol/Myr {:?}", w.chem.flux.map(|f| (f / 1e16).round() / 100.0));
    println!("chem {:?} land {} volc {}", w.chem, w.stats.npp_land / 56.0, w.volcanic);
    println!("clades {:?}\nbest {:?}", w.stats.clades, w.best_grade);
}
