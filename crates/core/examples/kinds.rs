//! How kinds branch and die over a long history: `cargo run --release --example kinds -- [world] [steps] [seed]`.
use tellurion_core::{create, forms, kin, life::CLADES};

fn main() {
    let a: Vec<u64> = std::env::args().skip(1).filter_map(|x| x.parse().ok()).collect();
    let (preset, steps, seed) = (*a.first().unwrap_or(&1), *a.get(1).unwrap_or(&400), *a.get(2).unwrap_or(&7));
    let mut w = create(preset as u8, seed, 256);
    let show = |w: &tellurion_core::World| {
        let alive = kin::living(w);
        let forms: std::collections::BTreeSet<_> = w.kins.iter().filter(|k| k.clade != 0 && k.gone.is_infinite()).map(|k| (k.clade, k.form)).collect();
        println!("step {:5}  year {:.4e}  kinds {:4} living {:4} ways of life {:3} clades {:2}", w.tick, w.year, w.kins.len(), alive, forms.len(), w.stats.clades.iter().filter(|&&c| c > 0.0).count());
    };
    show(&w);
    let t0 = std::time::Instant::now();
    for i in 0..steps {
        w.tick();
        if (i + 1) % (steps / 10).max(1) == 0 { show(&w) }
        for e in w.events.drain(..).filter(|e| e.text.starts_with("A new order") || e.text.starts_with("The last")) {
            if steps <= 400 { println!("        {}", e.text) }
        }
    }
    println!("{:.1} ms a step", t0.elapsed().as_secs_f64() * 1e3 / steps.max(1) as f64);
    let mut why = std::collections::BTreeMap::new();
    let mut end = std::collections::BTreeMap::new();
    for k in w.kins.iter().filter(|k| k.clade != 0) {
        *why.entry(k.how).or_insert(0) += 1;
        if k.gone.is_finite() { *end.entry(k.fate).or_insert(0) += 1 }
    }
    println!("why they parted {why:?}\nhow they ended {end:?}");
    // On Earth, what was lost and to what.
    if preset == 1 {
        for (f, why) in [(10, "peoples"), (1, "rivals"), (2, "the sea"), (6, "cold"), (7, "drought"), (8, "hunger, or no ground on this map")] {
            println!("lost to {why}: {}", w.kins.iter().filter(|k| k.real != 0 && k.fate == f).map(|k| kin::name(&w, k)).collect::<Vec<_>>().join(", "));
        }
    }
    // The tree of the clade with most kinds alive.
    let best = (1..CLADES.len() as u8).max_by_key(|&c| w.kins.iter().filter(|k| k.clade == c && k.gone.is_infinite()).count()).unwrap();
    println!("{} ({} forms possible)", CLADES[best as usize].name, forms::of(best).len());
    fn tree(w: &tellurion_core::World, i: usize, depth: usize, clade: u8) {
        let k = &w.kins[i];
        println!("{}{} ({:.1}-{}) {:.0} °C {:.0} mm {:.2} kg", "  ".repeat(depth), kin::name(w, k), (w.year - k.born) / 1e6, if k.gone.is_finite() { format!("{:.1}", (w.year - k.gone) / 1e6) } else { "now".into() }, k.t, k.wet, 10f32.powf(k.mass));
        for j in i + 1..w.kins.len() {
            if w.kins[j].parent as usize == i && w.kins[j].clade == clade { tree(w, j, depth + 1, clade) }
        }
    }
    for i in 1..w.kins.len() {
        if w.kins[i].clade == best && w.kins[w.kins[i].parent as usize].clade != best { tree(&w, i, 0, best) }
    }
}
