//! Milliseconds per subsystem: `cargo run --release --example bench -- [width]`
use std::time::Instant;
use tellurion_core::{chem, civ, climate, create, geo, life, world::World};
fn main() {
    let width = std::env::args().nth(1).and_then(|x| x.parse().ok()).unwrap_or(256);
    let mut w = create(1, 7, width);
    w.tick();
    w.dt = 0.25;
    let mut t = |name: &str, f: fn(&mut World)| {
        let t = Instant::now();
        for _ in 0..10 { f(&mut w) }
        println!("{name:<10} {:.2} ms", t.elapsed().as_secs_f64() * 100.0);
    };
    t("climate", climate::step_cpu);
    t(" inputs", |w| { let mut v = vec![]; climate::inputs(w, &mut v); });
    t(" rows", |w| { let mut v = vec![]; climate::inputs(w, &mut v); let u = climate::uniforms(w); climate::rows(w, &v, &u); });
    t("reservoirs", climate::reservoirs);
    t("chem", |w| chem::step(w, 0.25));
    t("weathering", |w| { chem::weathering(w); });
    t("geo", |w| geo::step(w, 0.25));
    t("sea", geo::solve_sea);
    t("civ", civ::step);
    t("measure", World::measure);
    t("life", life::step);
}
