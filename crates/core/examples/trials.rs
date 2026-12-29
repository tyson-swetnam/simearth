//! How a world fares with a player who never touches it and with one who answers every trouble:
//! `trials <preset> <ticks> <seed> <care> <idle|busy>`.
use tellurion_core::{scenario, tools::TOOLS, trials::*, world::World};

fn main() {
    let a: Vec<String> = std::env::args().skip(1).collect();
    let n = |i: usize| a[i].parse::<u64>().unwrap();
    let mut w = scenario::create(n(0) as u8, n(2), 256);
    w.trials.care = n(3) as u8;
    w.trials.rest = 120.0;
    let busy = a[4] == "busy";
    let (mut top, mut wait, mut spent, mut last) = (0, 0, 0.0, 0.0);
    for _ in 0..n(1) {
        w.tick();
        wait -= 1;
        if busy && w.trials.now.kind != 0 && wait <= 0 {
            // Wait and see while it is getting better by itself.
            let now = reading(&w);
            let (lo, hi) = range(&w);
            let better = if now > hi { last - now } else { now - last };
            if w.trials.now.kind == BLIGHT || better < 0.1 * (hi - lo) {
                spent += answer(&mut w);
            }
            last = now;
            wait = 10;
        }
        // Between troubles, bury what the last one left behind.
        if busy && w.trials.now.kind == 0 && w.stats.people > 0.0 && w.stats.temp > 19.0 && w.air.co2 > 500e-6 && !w.works.iter().any(|k| k.kind == 4) {
            let i = TOOLS.iter().position(|t| t.key == "sink").unwrap();
            if w.apply(i, 0, 0.1, 0).is_ok() { spent += TOOLS[i].cost; }
        }
        let t = w.trials.now;
        if t.kind != 0 && t.age as u32 % 40 == 0 {
            let (lo, hi) = range(&w);
            println!("{:5}   kind {} {:4.0} now {:.4} of {lo:.4}..{hi:.4} co2 {:.0} so2 {:.3} sun {:.3} rain {:.2}", w.tick, t.kind, t.age, reading(&w), w.air.co2 * 1e6, w.air.sulphur, w.trials.sun, rainfall(&w));
        }
        let lead = w.lead_tech() as i32;
        for e in std::mem::take(&mut w.events) {
            if (e.level >= 3 && e.cue != "civ.purge") || e.cue == "event.weathered" {
                println!("{:5} {:.2} pop {:.0} T {:.1} flux {:.0} {} | {}", w.tick, w.lead_tech(), w.stats.people, w.stats.temp, w.flux, e.cue, e.text.chars().take(70).collect::<String>());
            }
        }
        top = top.max(lead);
    }
    println!("END {} tick {} tech {:.2} top {top} stood {} fell {} won {} flux {:.0} spent {spent:.0} T {:.1}", a.join(" "), w.tick, w.lead_tech(), w.trials.stood, w.trials.fell, w.won, w.flux, w.stats.temp);
}

/// What a sensible player would do next. Returns what it cost.
fn answer(w: &mut World) -> f32 {
    let (now, (lo, hi)) = (reading(w), range(w));
    let running = |w: &World, kind: u8| w.works.iter().filter(|k| k.kind == kind).count();
    let key = match w.trials.now.kind {
        COOLING | WARMING if now < lo && running(w, 0) < 2 => "co2",
        COOLING | WARMING if now > hi && w.air.co2 > 600e-6 && running(w, 4) < 2 => "sink",
        COOLING | WARMING if now > hi => "volcano",
        DROUGHT if now < lo && running(w, 3) < 3 => "mist",
        CHOKING if now < lo && running(w, 1) < 2 => "o2",
        BLIGHT => "fire",
        _ => return 0.0,
    };
    let quiet = (0..w.grid.n()).find(|&c| w.civ[c] == 0.0 && w.elev[c] > w.sea).unwrap_or(0);
    let c = if key == "fire" { w.trials.now.cell as usize } else { quiet };
    let i = TOOLS.iter().position(|t| t.key == key).unwrap();
    if w.apply(i, c, 0.1, 0).is_ok() { TOOLS[i].cost } else { 0.0 }
}
