//! Who evolves and who gets to think: `kinds <world> <ticks> <seeds> [mirror tick]`. One block per seed; with a
//! mirror tick, a mirror stone is dropped in the sea then. World 9 is Earth with nobody on it.
use tellurion_core::{create, life, tools::TOOLS};

fn main() {
    let a: Vec<usize> = std::env::args().skip(1).filter_map(|x| x.parse().ok()).collect();
    let (preset, ticks, seeds, stone) = (a[0] as u8, a[1], a[2] as u64, a.get(3).copied());
    let next = std::sync::atomic::AtomicU64::new(1);
    std::thread::scope(|s| for _ in 0..4 { s.spawn(|| loop {
        let seed = next.fetch_add(1, std::sync::atomic::Ordering::Relaxed);
        if seed > seeds { break }
        let mut w = create(if preset == 9 { 1 } else { preset }, seed, 256);
        if preset == 9 {
            w.civ.fill(0.0);
            w.polity.fill(0);
            w.polities.clear();
            w.civ_clade = 0;
            w.best_grade = w.best_grade.map(|g| g.min(3));
            w.grade.iter_mut().for_each(|g| *g = (*g).min(3));
        }
        let mut peak = [0f32; life::NCLADES];
        let mut born = [0u64; life::NCLADES];
        let mut thinkers = vec![];
        let mut mirror = String::new();
        for t in 0..ticks {
            if stone == Some(t) {
                w.flux = 5000.0;
                let tool = TOOLS.iter().position(|t| t.key == "mirror").unwrap();
                let at = (0..w.grid.n()).filter(|&c| w.elev[c] < w.sea).max_by(|&a, &b| w.cl[a][0].total_cmp(&w.cl[b][0])).unwrap();
                mirror += &format!("stone {:?}", w.apply(tool, at, 0.1, 0));
            }
            w.tick();
            for i in 1..life::NCLADES {
                peak[i] = peak[i].max(w.stats.clades[i]);
                if born[i] == 0 && w.stats.clades[i] > 0.0 { born[i] = w.tick }
            }
            for e in std::mem::take(&mut w.events) {
                if e.cue.starts_with("life.mirror") || ["life.dawn", "life.sapience", "civ.fire", "sea.fire", "civ.heirs", "civ.departure", "civ.fallen", "life.no-flame", "life.dawn-lost", "civ.vatkin", "civ.wardens"].contains(&e.cue.as_str()) {
                    thinkers.push(format!("{} {}", w.tick, e.text.split_whitespace().take(9).collect::<Vec<_>>().join(" ")));
                }
            }
            if w.stats.mirror > 0.0 && t % (ticks / 10) == 0 { mirror += &format!(" {t}:{:.2}/{:.2}", w.stats.mirror, w.stats.mirror_land) }
        }
        let kinds: Vec<String> = (1..life::NCLADES).filter(|&i| born[i] > 0)
            .map(|i| format!("{} {}@{:.1}/{:.1}%", life::CLADES[i].name, born[i], peak[i] * 100.0, w.stats.clades[i] * 100.0)).collect();
        println!("== seed {seed} tick {} {:.0} Myr T {:.0} o2 {:.2} flora {} fauna {:.2}\n   {}\n   {}\n   mirror {mirror}", w.tick, w.year / 1e6, w.stats.temp, w.air.o2, w.flora_stage, w.stats.fauna, kinds.join(", "), thinkers.join(" | "));
    }); });
}
