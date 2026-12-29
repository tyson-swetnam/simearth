//! What goes wrong with a planet, and that the player's tools put it right.
use tellurion_core::{create, tools::TOOLS, trials::*, world::World};

fn tool(key: &str) -> usize {
    TOOLS.iter().position(|t| t.key == key).unwrap()
}
/// An early farming world with a trouble of one kind just begun.
fn troubled(kind: u8) -> World {
    let mut w = create(1, 7, 256);
    for _ in 0..40 {
        w.tick();
    }
    w.trials.care = 1;
    w.trials.rest = 1e9;
    let green = (0..w.grid.n()).max_by(|&a, &b| w.flora[a].total_cmp(&w.flora[b])).unwrap();
    strike(&mut w, kind, green);
    w.events.clear();
    w
}
/// Run until the trouble is over, using `cure` as a tool whenever `wanted` says so. Returns the cue that ended it.
fn play(w: &mut World, cure: Option<(&str, u32)>) -> (String, f32) {
    let mut spent = 0.0;
    for n in 0..300 {
        if let Some((key, every)) = cure {
            let (now, (lo, hi)) = (reading(w), range(w));
            let far = match w.trials.now.kind { COOLING | DROUGHT | CHOKING => now < lo, _ => now > hi };
            if n % every == 0 && far && w.works.len() < 2 {
                let c = if w.trials.now.kind == BLIGHT { w.trials.now.cell as usize } else { 0 };
                let before = w.flux;
                w.apply(tool(key), c, 0.1, 0).unwrap();
                spent += before - w.flux;
            }
        }
        w.tick();
        if let Some(e) = w.events.iter().find(|e| e.cue == "event.weathered" || e.cue == "event.toll") {
            return (e.cue.to_string(), spent);
        }
        w.events.clear();
    }
    panic!("it never ended");
}
fn both(kind: u8, cure: &str, every: u32) {
    let mut w = troubled(kind);
    let (people, tech) = (w.stats.people, w.lead_tech());
    assert_eq!(play(&mut w, None).0, "event.toll", "kind {kind} went away by itself");
    assert!(w.lead_tech() < tech.max(1.31) - 0.0 || w.stats.people < people, "nothing was lost");
    let mut w = troubled(kind);
    w.flux = 600.0;
    let (end, spent) = play(&mut w, Some((cure, every)));
    assert_eq!(end, "event.weathered", "{cure} did not put kind {kind} right");
    assert!(spent > 0.0);
    assert_eq!(w.trials.stood, 1);
}

#[test]
fn carbon_answers_the_cold() {
    both(COOLING, "co2", 20);
}
#[test]
fn volcanoes_answer_the_heat() {
    both(WARMING, "volcano", 25);
}
#[test]
fn deep_water_answers_drought() {
    both(DROUGHT, "mist", 10);
}
#[test]
fn oxygen_and_fire_answer_the_rest() {
    both(CHOKING, "o2", 10);
    both(BLIGHT, "fire", 10);
}
/// Sulphur haze, and not the ash, is what cools: it has to outlast the ash by a long way.
#[test]
fn eruptions_cool_the_planet() {
    let mut quiet = create(1, 5, 256);
    let mut w = create(1, 5, 256);
    w.flux = 1000.0;
    for _ in 0..4 {
        w.apply(tool("volcano"), 0, 0.0, 0).unwrap();
    }
    for _ in 0..50 {
        quiet.tick();
        w.tick();
    }
    assert!(w.air.sulphur > 0.04 && w.air.dust < 0.01, "haze {} ash {}", w.air.sulphur, w.air.dust);
    assert!(w.stats.temp < quiet.stats.temp - 1.5, "{} against {}", w.stats.temp, quiet.stats.temp);
}
/// Nobody gets to the stars by watching, but on a calm world nothing goes wrong.
#[test]
fn a_world_left_alone_stands_still() {
    let mut w = create(1, 7, 256);
    w.trials.care = 1;
    w.trials.rest = 60.0;
    for _ in 0..1000 {
        w.tick();
        assert!(w.lead_tech() < 5.0, "steam at step {} with nobody helping", w.tick);
    }
    assert!(w.trials.fell > 0);
    let r = World::load(&w.save()).unwrap();
    assert!(r.trials == w.trials && r.air.sulphur == w.air.sulphur);
    let mut calm = create(1, 7, 256);
    for _ in 0..200 {
        calm.tick();
    }
    assert!(calm.trials.now.kind == 0 && calm.trials.fell == 0 && lever_cost(&calm, 8, 1.0, 1.1) == 0.0);
}
