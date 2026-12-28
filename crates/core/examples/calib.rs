//! Prints the modern-Earth numbers the model is calibrated against.
use tellurion_core::{chem, climate, create, scenario::PRESETS, world::World};
fn show(w: &mut World, tag: &str) {
    w.measure();
    let s = w.stats.clone();
    let z: Vec<String> = [2, 20, 42, 64, 86, 108, 125].iter().map(|&j| format!("{:.0}", w.zonal[j * w.grid.h / 128])).collect();
    let (sil, carb) = chem::weathering(w);
    let g = &w.grid;
    let (mut hmax, mut bio) = (0f32, 0f64);
    let mut rl = [0f32; 7];
    let mut nl = [0f32; 7];
    for c in 0..g.n() {
        if w.elev[c] >= w.sea { hmax = hmax.max(w.height[c]); bio += (g.area[c / g.w] * tellurion_core::bio::canopy(w, c).biomass) as f64 * 510.0;
            let b = (c / g.w) * 7 / g.h; rl[b] += w.cl[c][3]; nl[b] += 1.0; }
    }
    let rl: Vec<String> = rl.iter().zip(nl).map(|(a, n)| format!("{:.0}", a / n)).collect();
    println!("{tag}: T {:.1} rain {:.0} cloud {:.2} ice {:.2} land {:.2} sea {:.0} | zonal {} | land rain {} | npp {:.0}/{:.0} biomass {:.0}PgC hmax {:.0}m | sil {:.3} carb {:.3}",
        s.temp, s.rain, s.cloud, s.ice, s.land, w.sea, z.join(" "), rl.join(" "), s.npp_land, s.npp_sea, bio, hmax, sil, carb);
}
fn main() {
    // One planet per run so several can be measured side by side.
    let which: u8 = std::env::args().nth(1).and_then(|x| x.parse().ok()).unwrap_or(1);
    let mut w = create(which, 7, 256);
    show(&mut w, PRESETS[which as usize].name);
    if which != 1 {
        return;
    }
    for ppm in [540.0, 1080.0] {
        let mut x = w.clone();
        x.air.co2 = ppm * 1e-6;
        for _ in 0..120 { climate::step_cpu(&mut x); x.measure(); climate::reservoirs(&mut x); }
        show(&mut x, &format!("      {ppm}ppm"));
    }
}
