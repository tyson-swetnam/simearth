//! Walk a world's road and print when each step is done.
//!   road <world 0-6> <steps> <seed> [idle]
//! Unless told to be idle, a simple player with an honest purse does what each step suggests.
use tellurion_core::tools::TOOLS;
use tellurion_core::{World, aims, create, guide, trials};
fn main() {
    let a: Vec<String> = std::env::args().collect();
    let n = |i: usize, d: u64| a.get(i).and_then(|x| x.parse().ok()).unwrap_or(d);
    let mut w = create(n(1, 1) as u8, n(3, 7), 256);
    w.trials.care = 1;
    let busy = a.last().unwrap() != "idle";
    let mut was = w.aim;
    let head = |w: &World| format!("{:5} {:2}/{} {:<62} {:3.0}%", w.tick, w.aim, aims::count(w.preset), aims::now(w).0.text, 100.0 * aims::now(w).1);
    println!("{}", head(&w));
    for _ in 0..n(2, 1500) {
        w.tick();
        if w.aim != was {
            let s = &w.stats;
            println!("{}   {:.0} °C, {:.2} bar, O2 {:.2}, ice {:.2}, sea {:.2}, green {:.2}, tech {:.1}{}", head(&w), s.temp, w.air.pressure(), w.air.o2, s.ice, 1.0 - s.land, s.flora_land, w.lead_tech(), if w.won { ", goal reached" } else { "" });
            was = w.aim;
        }
        if w.tick % 40 == 0 && std::env::var("SAY").is_ok() {
            let s = &w.stats;
            println!("  {:5} {:.0} °C, {:.2} bar, CO2 {:.4}, O2 {:.3}, ice {:.2}, open {:.2}, microbes {:.3}, green {:.3}, animals {:.4}, Flux {:.0}, {} works: {}", w.tick, s.temp, w.air.pressure(), w.air.co2, w.air.o2, s.ice, s.open, s.micro, s.flora_land, s.fauna, w.flux, w.works.len(), guide::next(&w).map_or("", |c| c.say).chars().take(46).collect::<String>());
        }
        if busy && w.tick % 10 == 0 {
            play(&mut w);
        }
    }
    println!("{}", head(&w));
}
/// Do what the guide says, where it says it, for as long as the money lasts. On other worlds, what the step suggests.
fn play(w: &mut World) {
    let c = guide::next(w).unwrap_or_else(|| guide::Clue { say: "", levers: &[], tool: match aims::now(w).0.text {
        t if t.contains("oxygen") => "o2",
        t if t.contains("first animals") => "seed",
        t if t.contains("green") || t.contains("life") => "spores",
        _ => "",
    } });
    if std::env::var("SAY").is_ok() && !c.levers.is_empty() {
        println!("  {:5} {}", w.tick, c.say);
    }
    for &(k, v) in c.levers {
        let cost = trials::lever_cost(w, k as usize, w.p[k], v);
        if cost <= w.flux {
            w.flux -= cost;
            w.p[k] = v;
        }
    }
    let Some(tool) = TOOLS.iter().position(|t| t.key == c.tool) else { return };
    let at = guide::place(w, &c);
    let _ = w.apply(tool, at, 0.2, 1);
}
