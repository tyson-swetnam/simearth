use tellurion_core::chem;
use tellurion_core::params::{DEFS, P};
use tellurion_core::scenario::PRESETS;
use tellurion_core::tools::TOOLS;
use tellurion_core::{World, aims, bio, civ, create, geo, guide, hoops, kin, life, mirror, moon, petal, trials};

fn run(w: &mut World, n: usize) {
    for _ in 0..n {
        w.tick();
        w.events.clear();
    }
}
fn check(w: &World, what: &str) {
    let s = &w.stats;
    for (v, name) in [(s.temp, "temp"), (s.rain, "rain"), (w.air.co2, "co2"), (w.air.o2, "o2"), (w.sea, "sea"), (w.water, "water"), (s.npp_land, "npp"), (w.day_len, "day")] {
        assert!(v.is_finite(), "{what}: {name} is {v}");
    }
    assert!(w.air.co2 >= 0.0 && w.air.o2 >= 0.0, "{what}: negative gas");
    assert!((0.0..=1.0001).contains(&s.land), "{what}: land {}", s.land);
    for c in 0..w.grid.n() {
        assert!(w.elev[c].is_finite() && w.cl[c].iter().all(|x| x.is_finite()), "{what}: cell {c}");
        assert!((0.0..=1.001).contains(&w.flora[c]), "{what}: flora {}", w.flora[c]);
        assert!(w.pop[c] >= 0.0 && w.civ[c] >= 0.0 && w.ice[c] >= 0.0);
    }
}
fn tool(key: &str) -> usize {
    TOOLS.iter().position(|t| t.key == key).unwrap_or_else(|| panic!("no tool {key}"))
}

macro_rules! preset_tests {
    ($($name:ident $i:expr),*) => {$(
        #[test]
        fn $name() {
            let mut w = create($i, 5, 256);
            run(&mut w, 260);
            check(&w, PRESETS[$i].name);
            // A snapshot is exact, and the copy goes on to live the same life.
            let bytes = w.save();
            let mut copy = World::load(&bytes).expect("loads");
            assert!(copy.save() == bytes, "round trip changed something");
            run(&mut w, 40);
            run(&mut copy, 40);
            assert!(copy.save() == w.save(), "histories diverged after loading");
        }
    )*};
}
preset_tests!(first_light 0, earth 1, mars 2, venus 3, sirocco 4, rime 5, petalworld 6);

#[test]
fn same_seed_same_world() {
    let (mut a, mut b, mut c) = (create(0, 42, 256), create(0, 42, 256), create(0, 43, 256));
    run(&mut a, 60);
    run(&mut b, 60);
    run(&mut c, 60);
    assert!(a.save() == b.save());
    assert!(a.save() != c.save());
}

#[test]
fn earth_starts_like_earth() {
    let w = create(1, 1, 256);
    let s = &w.stats;
    assert!((14.0..18.0).contains(&s.temp), "temp {}", s.temp);
    assert!((850.0..1150.0).contains(&s.rain), "rain {}", s.rain);
    assert!((0.25..0.31).contains(&s.land), "land {}", s.land);
    assert!((35.0..65.0).contains(&s.npp_land), "npp {}", s.npp_land);
    assert!((35.0..60.0).contains(&s.npp_sea), "npp sea {}", s.npp_sea);
}

#[test]
fn damaged_saves_are_refused() {
    let mut w = create(5, 1, 256);
    let good = w.save();
    assert!(World::load(b"nonsense").is_err());
    assert!(World::load(&good[..good.len() / 2]).is_err());
    assert!(World::load(&good[..good.len() - 1]).is_err());
    let mut bad = good.clone();
    let n = bad.len();
    bad[n - 3 * w.grid.n()..].fill(250);
    assert!(World::load(&bad).is_err(), "bad indices accepted");
}

/// Continents must stay continents: most land has land all round it.
#[test]
fn continents_hold_together() {
    let mut w = create(0, 7, 256);
    for _ in 0..450 {
        w.begin();
        w.finish();
        w.events.clear();
    }
    let cont: Vec<usize> = (0..w.grid.n()).filter(|&c| w.thick[c] > geo::CONT && w.grid.cos[c / 256] > 0.3).collect();
    let near = |c: usize| (0..8).filter(|&k| w.thick[w.grid.nb(c, k)] > geo::CONT).count();
    let whole = cont.iter().filter(|&&c| near(c) >= 5).count() as f32 / cont.len() as f32;
    assert!(whole > 0.7, "only {whole} of the crust is in one piece");
    let share: f32 = (0..w.grid.n()).filter(|&c| w.thick[c] > geo::CONT).map(|c| w.grid.area[c / 256]).sum();
    assert!((0.12..0.65).contains(&share), "continental share {share}");
}

#[test]
fn sea_level_holds_the_water() {
    let w = create(1, 1, 256);
    let vol: f32 = (0..w.grid.n()).map(|c| (w.sea - w.elev[c]).max(0.0) * w.grid.area[c / 256]).sum();
    let want = w.water - w.ice_gel;
    assert!((vol - want).abs() < 0.01 * want, "{vol} m held, {want} m present");
    assert!(w.sea.abs() < 120.0, "sea level {}", w.sea);
}

#[test]
fn seawater_chemistry_matches_the_textbook() {
    // Modern surface water: DIC 2.05, alkalinity 2.35 mmol/kg, calcium 10.3, 15 °C.
    let s = chem::carbonate(2.05e-3, 2.35e-3, 10.3e-3, 15.0);
    assert!((8.0..8.35).contains(&s.ph), "pH {}", s.ph);
    assert!((200e-6..420e-6).contains(&s.pco2), "pCO2 {}", s.pco2);
    assert!((3.0..7.5).contains(&s.omega), "omega {}", s.omega);
    // Adding CO₂ acidifies.
    assert!(chem::carbonate(2.25e-3, 2.35e-3, 10.3e-3, 15.0).ph < s.ph - 0.2);
}

#[test]
fn bodies_follow_quarter_power_scaling() {
    let ratio = |f: &dyn Fn(f32) -> f32| (f(1000.0) / f(1.0)).log10() / 3.0;
    let b = ratio(&|m| bio::metabolic_rate(m, 20.0, false));
    let g = ratio(&|m| bio::generation_years(m, 20.0, false));
    let d = ratio(&|m| bio::density(0.5, m, 20.0, false));
    assert!((b - 0.75).abs() < 0.01, "metabolism exponent {b}");
    assert!((g - 0.25).abs() < 0.01, "generation exponent {g}");
    assert!((d + 0.75).abs() < 0.01, "density exponent {d}");
    // Endotherms burn far more than ectotherms of the same size.
    assert!(bio::metabolic_rate(1.0, 20.0, true) > 4.0 * bio::metabolic_rate(1.0, 20.0, false));
}

#[test]
fn sap_obeys_pipe_flow() {
    let h = |r| bio::hydraulic_height(2.0e6, 1e-3, r, 0.2, 20.0);
    assert!(h(4e-5) > h(1e-5), "wider vessels should lift sap higher");
    assert!(h(1.0) < 2.0e6 / (998.0 * 9.7), "nothing beats gravity");
}

#[test]
fn petals_hold_the_temperature() {
    let mut w = create(petal::PRESET, 3, 256);
    let mut t = vec![];
    for k in 0..900 {
        w.tick();
        if k > 250 && w.p[P::Solar] < 1.2 {
            t.push(w.stats.temp);
        }
    }
    let (lo, hi) = t.iter().fold((f32::MAX, f32::MIN), |a, &x| (a.0.min(x), a.1.max(x)));
    assert!(w.stats.flora > 0.2, "blooms {}", w.stats.flora);
    assert!(hi - lo < 14.0 && lo > 0.0 && hi < 32.0, "range {lo}..{hi}");
}

#[test]
fn every_tool_works_and_costs() {
    let mut w = create(1, 2, 256);
    run(&mut w, 40);
    let sea = (0..w.grid.n()).min_by(|&a, &b| w.elev[a].total_cmp(&w.elev[b])).unwrap();
    for (i, t) in TOOLS.iter().enumerate() {
        let green = (0..w.grid.n()).max_by(|&a, &b| w.flora[a].total_cmp(&w.flora[b])).unwrap();
        let c = match t.key {
            "wave" => sea,
            "mirror" => (0..w.grid.n()).find(|&c| w.elev[c] < w.sea && w.temp(c) > 15.0).unwrap(),
            "fire" | "spores" => green,
            "seed" => (0..w.grid.n()).find(|&c| w.civ[c] == 0.0 && life::suitability(&w, 11, c) > 0.3).unwrap(),
            "settle" => (0..w.grid.n()).find(|&c| w.civ[c] == 0.0 && w.elev[c] > w.sea && civ::capacity(&w, c, 2.0) > 0.02).unwrap(),
            _ => green,
        };
        w.flux = 1000.0;
        let done = w.apply(i, c, 0.08, 11);
        if t.key == "move" {
            assert!(done.is_err());
            continue;
        }
        assert!(done.is_ok(), "{}: {done:?}", t.key);
        assert_eq!(w.flux, 1000.0 - t.cost, "{}", t.key);
        run(&mut w, 3);
        check(&w, t.key);
        w.flux = 0.0;
        assert!(t.cost == 0.0 || w.apply(i, c, 0.08, 11).is_err());
    }
    assert!(w.apply(999, 0, 0.1, 0).is_err() && w.apply(tool("raise"), usize::MAX, 0.1, 0).is_err());
}

#[test]
fn an_ice_comet_brings_water() {
    let mut w = create(2, 2, 256);
    let before = w.water;
    w.flux = 500.0;
    w.apply(tool("comet"), 9000, 0.1, 0).unwrap();
    assert!(w.water > before + 30.0);
}

#[test]
fn life_can_be_moved() {
    let mut w = create(1, 2, 256);
    let from = (0..w.grid.n()).find(|&c| w.clade[c] == 11 && w.civ[c] == 0.0).unwrap();
    let to = (0..w.grid.n()).rev().find(|&c| w.clade[c] != 11 && w.civ[c] == 0.0 && life::suitability(&w, 11, c) > 0.3).unwrap();
    w.relocate(from, to).unwrap();
    assert_eq!((w.clade[from], w.clade[to]), (0, 11));
}

#[test]
fn levers_at_their_limits_do_not_break_the_world() {
    std::thread::scope(|s| {
        for hi in [false, true] {
            s.spawn(move || {
                let mut w = create(1, 9, 256);
                for (i, d) in DEFS.iter().enumerate() {
                    w.p.set(i, if hi { d.max } else { d.min });
                }
                run(&mut w, 150);
                check(&w, if hi { "all high" } else { "all low" });
            });
        }
    });
}

#[test]
fn makers_leave_machines_behind() {
    let mut w = create(1, 2, 256);
    run(&mut w, 30);
    w.ark = 0.9999;
    for _ in 0..60 {
        // Hold one people at the last age until the arks are done, however hungry for power it is.
        if let Some(p) = w.polities.iter_mut().find(|p| p.alive) {
            p.tech = 8.0;
        }
        if w.departed {
            break;
        }
        run(&mut w, 1);
    }
    run(&mut w, 2);
    assert!(w.departed && w.civ_clade == 0);
    assert!(w.clade.contains(&life::MACHINES));
    let built = w.kins.iter().find(|k| k.clade == life::MACHINES).expect("machines have no place in the tree");
    assert!(built.how == kin::how::BUILT && kin::name(&w, &w.kins[built.parent as usize]) == "Humans");
}

/// Those who build a ring instead of arks stay, reach the goal, and it is all kept in a save.
#[test]
fn a_ring_is_a_way_to_stay() {
    for (wish, k, last) in [(civ::RING, 0, 1.0), (civ::RING, 0, 2.0), (civ::MOON_RING, 1, 1.0), (civ::SUN_RING, 2, 1.0)] {
        let mut w = create(1, 2, 256);
        run(&mut w, 30);
        w.wish = wish;
        // One round the sun waits for the planet's.
        w.hoops[0].done = if k == 2 { 3.0 } else { 0.0 };
        w.hoops[k].done = last - 0.01;
        for _ in 0..90 {
            (w.qubits, w.kindled) = (1.0, 5);
            if let Some(p) = w.polities.iter_mut().find(|p| p.alive) {
                p.tech = 8.0;
            }
            run(&mut w, 1);
            if w.hoops[k].done >= last {
                break;
            }
        }
        let h = w.hoops[k];
        assert!(h.done >= last && h.clade != 0, "{h:?}");
        assert!(!w.departed && w.ark == 0.0 && w.civ_clade != 0, "they left all the same");
        assert_eq!(w.goal().unwrap().1, 1.0);
        let r = tellurion_core::World::load(&w.save()).unwrap();
        assert_eq!((r.hoops, r.wish, r.build, r.qubits), (w.hoops, w.wish, w.build, w.qubits));
    }
}
/// No quantum computing, no ring. With it, one that is left alone goes from stations to gardens to cities to the sun.
#[test]
fn quantum_computing_leads_to_the_sun() {
    let mut w = create(1, 2, 256);
    run(&mut w, 30);
    (w.wish, w.build, w.kindled) = (0, civ::RING, 5);
    let mut cues = vec![];
    for i in 0..4000 {
        if let Some(p) = w.polities.iter_mut().find(|p| p.alive) {
            p.tech = 8.0;
        }
        w.tick();
        if w.qubits < 0.3 {
            assert_eq!(w.hoops[0].done, 0.0, "a ring without quantum computing");
        }
        cues.extend(w.events.drain(..).map(|e| e.cue).filter(|c| c.contains("ring") || c.contains("sun")));
        if w.hoops[2].done >= 1.0 {
            println!("closed after {i} steps");
            break;
        }
    }
    assert_eq!(cues, ["civ.ring-gather", "civ.ring", "civ.ring-garden", "civ.ring-crown", "civ.sun-begin", "civ.sun-giants", "civ.sun-ring"]);
}
/// With nobody to fly it a ring goes dark, sheds pieces and ends as rubble. Caught in time it can be mended.
#[test]
fn a_ring_left_alone_falls_to_rubble() {
    let mut w = create(1, 2, 256);
    run(&mut w, 30);
    w.hoops[0] = tellurion_core::world::Hoop { done: 2.0, clade: w.civ_clade, nation: 0, ruin: 0.0 };
    let mut cues = vec![];
    let mut mended = w.save();
    for i in 0..500 {
        w.tick();
        cues.extend(w.events.drain(..).map(|e| e.cue).filter(|c| c.starts_with("civ.ring")));
        if i == 40 {
            mended = w.save();
        }
        if w.hoops[0].ruin >= 1.0 {
            break;
        }
    }
    assert_eq!(cues, ["civ.ring-dark", "civ.ring-rubble"]);
    assert_eq!((w.hoops[0].ruin, w.hoops[0].whole()), (1.0, 0.0));
    let mut w = World::load(&mended).unwrap();
    assert!(w.hoops[0].ruin > 0.0 && w.hoops[0].ruin < 1.0);
    for _ in 0..120 {
        w.polities.iter_mut().find(|p| p.alive).unwrap().tech = 7.5;
        run(&mut w, 1);
    }
    assert_eq!(w.hoops[0].whole(), 2.0);
}
/// Brought down in a war it ends every people near the equator and sets life back a very long way.
#[test]
fn a_falling_ring_burns_the_equator() {
    let mut w = create(1, 2, 256);
    run(&mut w, 60);
    let living = |w: &World| w.pop.iter().zip(&w.grid.area.iter().flat_map(|&a| vec![a; w.grid.w]).collect::<Vec<_>>()).map(|(p, a)| p * a).sum::<f32>();
    let (was, stage, peaks) = (living(&w), w.flora_stage, w.best_grade.iter().filter(|&&g| g >= 4).count());
    let other = w.polities.iter().skip(1).position(|p| p.alive).map_or(0, |i| i + 1);
    w.hoops[0] = tellurion_core::world::Hoop { done: 3.0, clade: w.civ_clade, nation: 0, ruin: 0.0 };
    hoops::fall(&mut w, 0, other);
    let gw = w.grid.w;
    let tropics = |c: usize| (((c / gw) as f32 + 0.5) / w.grid.h as f32 * 180.0 - 90.0).abs() < 20.0;
    assert!((0..w.grid.n()).filter(|&c| tropics(c)).all(|c| w.civ[c] == 0.0), "somebody is still there");
    assert!(living(&w) < was * 0.45, "{} of {was} left", living(&w));
    assert!(w.flora_stage < stage && w.best_grade.iter().filter(|&&g| g >= 4).count() < peaks);
    assert!(w.air.dust > 2.0 && w.hoops[0].whole() == 0.0 && w.hoops[0].ruin == 1.0);
    run(&mut w, 200);
    check(&w, "after the ring fell");
    assert!(w.stats.micro > 0.0, "a dead planet");
}
/// Left to themselves nearly all peoples leave. Sparks change that, and so does having been made.
#[test]
fn rings_are_rare_unless_kindled() {
    let base = { let mut w = create(1, 2, 256); run(&mut w, 30); w.save() };
    let stay = |sparks: u8, clade: Option<u8>| (0..16).filter(|&s| {
        let mut w = World::load(&base).unwrap();
        w.rng = tellurion_core::rng::Rng::new(s);
        (w.qubits, w.kindled) = (1.0, sparks);
        let k = w.polities.iter().position(|p| p.alive).unwrap();
        w.polities[k].tech = 8.0;
        if let Some(c) = clade {
            w.polities[k].clade = c;
        }
        run(&mut w, 1);
        assert!(w.build != 0 || clade.is_some());
        w.build > civ::ARKS
    }).count();
    let (alone, kindled, made) = (stay(0, None), stay(5, None), stay(0, Some(life::MACHINES)));
    assert!(alone <= 1 && kindled >= 5 && made >= 4, "{alone} {kindled} {made} of 16");
    // Asking is not enough.
    let mut w = World::load(&base).unwrap();
    w.wish = civ::SUN_RING;
    w.polities.iter_mut().find(|p| p.alive).unwrap().tech = 8.0;
    run(&mut w, 1);
    assert_ne!(w.build, civ::SUN_RING);
    // A spark set among them counts.
    let c = (0..w.grid.n()).max_by(|&a, &b| w.civ[a].total_cmp(&w.civ[b])).unwrap();
    w.flux = 1e6;
    let t = TOOLS.iter().position(|t| t.key == "spark").unwrap();
    w.apply(t, c, 0.05, 0).unwrap();
    assert_eq!(w.kindled, 1);
}

/// Hundreds of millions of years of weathering, burial and brightening sun must leave a
/// living ocean near neutral, not a bath of soda or acid.
#[test]
fn oceans_stay_buffered_through_deep_time() {
    let mut w = create(1, 7, 256);
    w.civ.fill(0.0);
    w.polity.fill(0);
    w.polities.clear();
    w.civ_clade = 0;
    for g in w.grade.iter_mut() {
        *g = (*g).min(3);
    }
    // Impacts and great eruptions may sour the sea for a step or two; drift may not.
    let mut odd = 0;
    for _ in 0..500 {
        w.tick();
        odd += !(7.4..8.8).contains(&w.chem.ph) as u32;
        assert!((6.5..9.5).contains(&w.chem.ph), "tick {}: pH {}", w.tick, w.chem.ph);
    }
    assert!(odd < 20, "pH was out of range for {odd} of 500 steps");
    assert!(w.air.o2 > 0.04 && w.air.co2 > 2e-5, "O2 {} CO2 {}", w.air.o2, w.air.co2);
}

/// Coal needs wet lowland forest; oil needs shallow sea and plankton; both need time.
#[test]
fn fuel_forms_only_where_life_was_buried() {
    let mut w = create(0, 12, 256);
    run(&mut w, 300);
    assert!(w.flora_stage == 0 && w.stats.coal == 0.0, "coal before plants: {}", w.stats.coal);
    let mut dead = create(2, 5, 256);
    run(&mut dead, 200);
    assert!(dead.stats.coal < 1e-6 && dead.stats.oil < 1e-6, "fuel on a lifeless world");
    let earth = create(1, 1, 256);
    assert!(earth.stats.coal > 0.003 && earth.stats.oil > 0.002);
    assert!(earth.laid[0] < earth.laid[1], "Earth's coal is older than its oil");
}

/// Ages come in the order and at about the speed they did here.
#[test]
fn tools_quicken() {
    let mut w = create(1, 7, 256);
    let mut at = [0f64; 9];
    let (coal, start) = (w.stats.coal, w.year);
    let mut worked = 0f32;
    for _ in 0..4000 {
        let years = w.year - start;
        let lead = w.lead_tech();
        for (k, t) in at.iter_mut().enumerate() {
            if *t == 0.0 && lead >= k as f32 {
                *t = years.max(1.0);
            }
        }
        worked = worked.max(w.stats.worked);
        w.tick();
        w.events.clear();
        if at[7] > 0.0 {
            break;
        }
    }
    assert!(at[7] > 0.0, "never got past the atom: {at:?}");
    let (farm, engine, chip) = (at[4] - at[2], at[5] - at[4], at[7] - at[6]);
    assert!((2_000.0..20_000.0).contains(&farm), "farm to sail took {farm}");
    assert!((60.0..1_500.0).contains(&engine), "sail to steam took {engine}");
    assert!((10.0..200.0).contains(&chip), "atom to the next age took {chip}");
    assert!(worked > 0.05, "people changed only {worked} of the land");
    assert!(w.stats.coal < coal, "nobody burned the coal");
}

/// Fire needs air that will feed it.
#[test]
fn thin_air_holds_no_flame() {
    let mut w = create(1, 1, 256);
    assert!(tellurion_core::fuel::flame(&w) > 0.9);
    w.air.o2 = 0.08;
    assert!(tellurion_core::fuel::flame(&w) == 0.0);
}

/// Version 2 knew fourteen kinds, no mirror life, and one kind of people to a world; its saves are
/// the same bytes without what came later. Version 3 lacked only the last.
#[test]
fn older_saves_still_open() {
    let mut w = create(1, 3, 256);
    run(&mut w, 5);
    w.best_grade.fill(0);
    let known = [1, 2, 3, 4, 5, 6, 1, 2, 3, 4, 5, 6, 1, 2];
    for p in &mut w.polities {
        (p.want, p.lack, p.pact, p.known, p.purge) = (0.0, 0, 0, 0, false);
    }
    (w.minds, w.apart, w.trade) = Default::default();
    w.best_grade[..14].copy_from_slice(&known);
    (w.fresh, w.site) = Default::default();
    w.air.sulphur = 0.0;
    // Version 8 added what goes wrong with the planet, at the very end.
    let bare = |w: &mut World| { w.kins.clear(); w.kin.fill(0); w.kin_rng.0 = 0; w.save() };
    let late = bare(&mut w);
    // Version 11 told the kinds of animal apart, and an older world is given a past for them.
    let whole = late[..late.len() - 12 - 2 * w.grid.n()].to_vec();
    let again = |old: &[u8]| {
        let mut w = World::load(old).unwrap();
        assert!(w.kins.len() > 300 && w.kin.iter().any(|&k| k != 0));
        bare(&mut w)
    };
    let mut tenth = whole.clone();
    tenth[4..8].copy_from_slice(&10u32.to_le_bytes());
    assert!(again(&tenth) == late, "a game from version 10 saved again is a new save");
    // and version 9 who else is here, after that.
    // and version 10 how far along its road the world is, which can be worked out again.
    let mut ninth = whole[..whole.len() - 1].to_vec();
    ninth[4..8].copy_from_slice(&9u32.to_le_bytes());
    assert!(again(&ninth) == late, "a game from version 9 saved again is a new save");
    let mut eighth = whole[..whole.len() - 35].to_vec();
    eighth[4..8].copy_from_slice(&8u32.to_le_bytes());
    assert!(again(&eighth) == late, "a game from version 8 saved again is a new save");
    let new = whole[..whole.len() - 35 - 56].to_vec();
    let n = w.grid.n();
    let mut seventh = new.clone();
    seventh[4..8].copy_from_slice(&7u32.to_le_bytes());
    assert!(again(&seventh) == late, "a game from version 7 saved again is a new save");
    // The mirror block sits just before the byte-wide fields at the end.
    // Two bytes for what is being built and two rings of six came with version 6, a third ring, quantum computing and
    // the ruin of each with 7.
    let rings = new.len() - 37;
    let mut sixth = new[..new.len() - 23].to_vec();
    sixth[4..8].copy_from_slice(&6u32.to_le_bytes());
    assert!(again(&sixth) == late, "a game from version 6 saved again is a new save");
    let tail = rings - 1;
    let bytes = tail - 5 * n;
    let mirror = bytes - 4 * n - 1;
    let grades = new.windows(25).position(|x| x[..14] == known && x[14..].iter().all(|&b| b == 0)).unwrap();
    // Eleven bytes at the end of each nation, then how nations stand with each other.
    let name = w.polities.last().unwrap().name.as_bytes();
    let last = new.windows(name.len()).rposition(|x| x == name).unwrap();
    let each: Vec<usize> = w.polities.iter().map(|p| {
        let n = p.name.as_bytes();
        new.windows(n.len()).position(|x| x == n).unwrap() + n.len() + 22
    }).collect();
    let end = last + name.len() + 22 + 11 + 4 * (w.minds.len() + 2 * w.apart.as_flattened().len());
    let mut cut = vec![false; new.len()];
    // One byte says whether the rivers were surveyed.
    cut[tail..].fill(true);
    let mut fifth = new[..rings].to_vec();
    fifth[4..8].copy_from_slice(&5u32.to_le_bytes());
    assert!(again(&fifth) == late, "a game from version 5 saved again is a new save");
    let mut fourth = new[..tail].to_vec();
    fourth[4..8].copy_from_slice(&4u32.to_le_bytes());
    assert!(again(&fourth) == late, "a game from version 4 saved again is a new save");
    each.iter().for_each(|&e| cut[e..e + 11].fill(true));
    cut[each[each.len() - 1]..end].fill(true);
    let keep = |cut: &[bool]| new.iter().zip(cut).filter(|x| !x.1).map(|x| *x.0).collect::<Vec<u8>>();
    let mut third = keep(&cut);
    third[4..8].copy_from_slice(&3u32.to_le_bytes());
    let mut back = World::load(&third).unwrap();
    assert!(back.polities.iter().all(|p| p.clade == w.civ_clade));
    assert!(bare(&mut back) == late, "a game from version 3 saved again is a new save");
    cut[grades + 14..grades + 25].fill(true);
    cut[mirror..bytes].fill(true);
    let mut old = keep(&cut);
    old[4..8].copy_from_slice(&2u32.to_le_bytes());
    let mut back = World::load(&old).unwrap();
    assert_eq!(back.best_grade, w.best_grade);
    assert_eq!((&back.clade, &back.elev, back.mirror_tale), (&w.clade, &w.elev, 0));
    assert!(back.mirror.iter().all(|&m| m == 0.0));
    assert!(bare(&mut back) == late, "an old game saved again is a new save");
}

/// A world like Earth with its animals but nobody thinking yet.
fn wild(seed: u64) -> World {
    let mut w = create(1, seed, 256);
    w.civ.fill(0.0);
    w.polity.fill(0);
    w.polities.clear();
    w.civ_clade = 0;
    for g in w.grade.iter_mut().chain(w.best_grade.iter_mut()) {
        *g = (*g).min(3);
    }
    w
}

/// Every way in and out of the water: the parents must live next to where the children can.
#[test]
fn animals_leave_the_sea_and_go_back() {
    let crowd = |w: &mut World, id: u8| for c in 0..w.grid.n() {
        if life::suitability(w, id, c) > 0.3 {
            (w.clade[c], w.grade[c], w.pop[c]) = (id, 4, 0.8);
        }
    };
    std::thread::scope(|s| for (child, parent) in [(14, 11), (15, 9), (16, 10), (17, 6), (18, 5), (19, 4), (7, 19)] { s.spawn(move || {
        assert!(life::CLADES[child].parents.contains(&parent));
        let mut w = wild(4);
        for c in 0..w.grid.n() {
            if w.clade[c] as usize == child {
                (w.clade[c], w.grade[c], w.pop[c]) = (0, 0, 0.0);
            }
        }
        (w.stats.clades[child], w.best_grade[child]) = (0.0, 0);
        // Hurry it along.
        w.p[P::Mutation] = 10.0;
        let born = (0..150).any(|_| {
            crowd(&mut w, parent);
            w.tick();
            w.events.iter().any(|e| e.cue == format!("clade.{child}"))
        });
        assert!(born, "{} never came of {}", life::CLADES[child].name, life::CLADES[parent as usize].name);
    }); });
    // Coasts move under them, so some are always caught inland; they do not last. Single worlds run
    // from 7 to 13 in a hundred by luck, so several are counted together.
    let count = |seed: u64| {
        let mut w = wild(seed);
        run(&mut w, 60);
        let shore = |c: &usize| w.clade[*c] != 0 && w.pop[*c] > 0.1 && life::CLADES[w.clade[*c] as usize].realm == life::Realm::Shore;
        (0..w.grid.n()).filter(shore).fold((0, 0), |a, c| (a.0 + 1, a.1 + !life::edge(&w, c) as usize))
    };
    let (all, lost) = std::thread::scope(|s| {
        let jobs: Vec<_> = (4..8).map(|seed| s.spawn(move || count(seed))).collect();
        jobs.into_iter().map(|j| j.join().unwrap()).fold((0, 0), |a, x| (a.0 + x.0, a.1 + x.1))
    });
    assert!(all > 400 && lost * 8 < all, "{lost} of {all} shore animals are far from water");
}

#[test]
fn a_forest_can_think_without_felling_itself() {
    let mut w = wild(2);
    w.civ_clade = life::COMMONROOT;
    let worth = |w: &World, c: usize| life::suitability(w, life::COMMONROOT, c) * civ::capacity(w, c, 1.0);
    let c = (0..w.grid.n()).max_by(|&a, &b| worth(&w, a).total_cmp(&worth(&w, b))).unwrap();
    w.civ_clade = 0;
    life::seed_clade(&mut w, life::COMMONROOT, c, 0.12);
    civ::found(&mut w, c, 3.0);
    let before = w.stats.flora;
    run(&mut w, 260);
    assert_eq!(w.civ_clade, life::COMMONROOT);
    assert!(w.lead_tech() > 4.0 && w.stats.people > 5.0, "tech {} people {}", w.lead_tech(), w.stats.people);
    assert!(w.stats.flora > 0.8 * before, "forests {} from {before}", w.stats.flora);
}

#[test]
fn makers_let_things_loose() {
    let mut w = create(1, 2, 256);
    w.p[P::EfEthics] = 0.0;
    w.polities.iter_mut().for_each(|p| p.tech = p.tech.max(7.45));
    let mut seen = Vec::new();
    for _ in 0..500 {
        w.tick();
        seen.extend(std::mem::take(&mut w.events).into_iter().map(|e| e.cue));
        if w.departed {
            break;
        }
    }
    for cue in ["civ.vatkin", "civ.wardens"] {
        assert!(seen.iter().any(|x| x == cue), "no {cue} in {seen:?}");
    }
    assert!(w.stats.clades[life::VATKIN as usize] > 0.001, "the Vatkin died out");
}

/// Mirror life takes hold, feeds its own animals and nobody else's, and leaves the chemistry alone.
#[test]
fn mirror_life_keeps_to_itself() {
    let mut w = wild(3);
    let c = (0..w.grid.n()).filter(|&c| w.elev[c] < w.sea).max_by(|&a, &b| w.micro[a].total_cmp(&w.micro[b])).unwrap();
    let (fish, green) = (life::suitability(&w, 4, c), w.micro[c]);
    assert!(fish > 0.0 && mirror::seed(&mut w, c));
    assert_eq!(life::suitability(&w, 4, c), 0.0, "fish can eat mirror plankton");
    assert!(life::suitability(&w, life::WIDDERSHELLS, c) > 0.0);
    assert!(life::suitability(&w, life::VATKIN, c) >= 0.0 && w.micro[c] >= green);
    // Give it half a planet.
    for c in 0..w.grid.n() / 2 {
        w.mirror[c] = 1.0;
    }
    run(&mut w, 120);
    assert!(w.mirror.iter().all(|m| (0.0..=1.0).contains(m)));
    assert!((0.2..0.95).contains(&w.stats.mirror), "share {}", w.stats.mirror);
    let mixed = (0..w.grid.n()).filter(|&c| (0.2..0.8).contains(&w.mirror[c])).count();
    assert!(mixed * 5 < w.grid.n(), "{mixed} cells still mixed");
    // Its animals come by chance, sooner or later.
    for _ in 0..300 {
        if w.kins.iter().any(|k| k.clade == life::WIDDERSHELLS) { break }
        run(&mut w, 1);
    }
    // Its line has a beginning of its own.
    let turned = w.kins.iter().find(|k| k.clade == life::WIDDERSHELLS).expect("no mirror animals");
    assert!(w.kins[turned.parent as usize].form == kin::plain::MIRROR && w.kins[turned.parent as usize].how == kin::how::MIRROR);
    // And when it is gone, it is gone.
    w.mirror.fill(0.0);
    run(&mut w, 2);
    assert_eq!(w.mirror_tale, mirror::GONE);
}

/// Two kinds of people within reach of each other. Returns the world and the newcomers' index.
fn two_kinds(seed: u64) -> (World, usize) {
    let mut w = create(1, seed, 256);
    let near = |c: usize| w.polities.iter().any(|p| w.grid.disc_distance(p.home as usize, c) < 0.3);
    let worth = |c: usize| civ::capacity_for(&w, 9, c, 2.0);
    let c = (0..w.grid.n()).filter(|&c| w.polity[c] == 0 && near(c)).max_by(|&a, &b| worth(a).total_cmp(&worth(b))).unwrap();
    civ::join(&mut w, 9, c, 2.0);
    let k = w.polities.len() - 1;
    (w, k)
}

#[test]
fn two_kinds_of_people_share_a_world_and_a_save() {
    let (mut w, k) = two_kinds(3);
    run(&mut w, 420);
    let kinds = |w: &World| w.polities.iter().filter(|p| p.alive).map(|p| p.clade).collect::<std::collections::BTreeSet<_>>();
    assert_eq!(kinds(&w).len(), 2, "{:?}", w.polities);
    assert!(w.polities[k].pop > 0.1 && w.polities[k].tech > 2.2);
    // Every cell a nation holds is lived in by its own kind.
    let odd = (0..w.grid.n()).filter(|&c| w.polity[c] != 0 && w.clade[c] != w.polities[w.polity[c] as usize - 1].clade).count();
    assert!(odd * 20 < w.polities.iter().map(|p| p.cells as usize).sum(), "{odd} strays");
    // Goods move once there are carts, and an old quarrel is the same after loading.
    assert!(w.trade.as_flattened().iter().any(|t| *t > 0.02), "nobody trades");
    let mut back = World::load(&w.save()).unwrap();
    run(&mut w, 25);
    run(&mut back, 25);
    assert_eq!(w.polities, back.polities);
    assert_eq!((w.apart, w.trade), (back.apart, back.trade));
}

#[test]
fn want_and_distance_make_war_likelier() {
    let (mut w, k) = two_kinds(5);
    let o = 0;
    let mut odds = |want: f32, apart: f32, trade: f32| {
        w.polities[k].want = want;
        (w.apart[k][o], w.trade[k][o]) = (apart, trade);
        civ::temper(&w, k, o)
    };
    assert!(odds(0.8, 0.6, 0.0) > 2.0 * odds(0.1, 0.6, 0.0));
    assert!(odds(0.5, 0.8, 0.0) > 2.0 * odds(0.5, 0.1, 0.0));
    assert!(odds(0.5, 0.6, 1.0) < 0.5 * odds(0.5, 0.6, 0.0));
    w.polities[k].pact |= 1 << o;
    assert!(civ::temper(&w, k, o) < 0.05);
    assert_eq!(civ::hatred(0.1, 1.0, 0.0), 0.0);
    assert_eq!(civ::hatred(1.0, 1.0, 2.0), 0.0);
    assert!(civ::hatred(0.8, 0.8, 0.2) > 4.0 * civ::hatred(0.8, 0.3, 0.2));
    // Mountains, water and distance part peoples of one kind; the same valley does not.
    run(&mut w, 120);
    let kin: Vec<f32> = (0..k).flat_map(|a| (0..a).map(move |b| (a, b))).filter(|&(a, b)| w.polities[a].alive && w.polities[b].alive).map(|(a, b)| w.apart[a][b]).collect();
    let (lo, hi) = kin.iter().fold((1f32, 0f32), |m, x| (m.0.min(*x), m.1.max(*x)));
    assert!(lo < 0.3 && hi > lo + 0.2, "{lo} to {hi}");
}

#[test]
fn a_war_to_the_end_leaves_nobody() {
    let (mut w, k) = two_kinds(7);
    run(&mut w, 60);
    w.p[P::EfEthics] = 0.0;
    let foe = (0..k).filter(|&i| w.polities[i].alive).min_by(|&a, &b| {
        let d = |i: usize| w.grid.disc_distance(w.polities[i].home as usize, w.polities[k].home as usize);
        d(a).total_cmp(&d(b))
    }).unwrap();
    w.polities[foe].tech = 6.0;
    let mut told = false;
    for t in 0..600 {
        assert!(!w.polities.is_empty(), "all gone at {t}");
        if t % 40 == 0 { println!("{t} {:?}", (w.polities[k].cells, w.polities[foe].cells)); }
        if w.polities[k].alive {
            (w.polities[foe].war, w.polities[foe].purge, w.polities[k].war) = (k as u8 + 1, true, foe as u8 + 1);
        }
        w.tick();
        told |= std::mem::take(&mut w.events).iter().any(|e| e.cue == "civ.silence");
        if told {
            break;
        }
    }
    assert!(told && !w.polities[k].alive && w.civ_clade != 9);
    assert!((0..w.grid.n()).all(|c| w.clade[c] != 9 || w.polity[c] == 0));
    assert!(w.polities[foe].war == 0 && !w.polities[foe].purge && w.polities[foe].unrest > 0.3);
}

#[test]
fn every_world_has_a_road_of_its_own() {
    let first: Vec<&str> = (0..PRESETS.len() as u8).map(|p| aims::now(&create(p, 3, 256)).0.text).collect();
    for (p, text) in first.iter().enumerate() {
        assert!(first.iter().filter(|t| *t == text).count() == 1, "world {p} begins like another: {text}");
        assert!(!text.contains(" ring") && !text.contains("arks"), "world {p} begins at the end: {text}");
        assert!(aims::crown(p as u8) < aims::count(p as u8));
    }
    // A step that is done says so, pays, and makes way for the next.
    let mut w = create(1, 3, 256);
    assert_eq!(first[1], "Invent agriculture");
    let (flux, at) = (w.flux, w.aim);
    w.polities.iter_mut().for_each(|p| p.tech = p.tech.max(2.1));
    aims::step(&mut w);
    assert_eq!((w.aim, w.flux), (at + 1, flux + aims::PRIZE));
    assert!(w.events.iter().any(|e| e.cue == "play.aim" && e.text.starts_with("Done: Invent agriculture. Next: ")));
    // What is lost has to be won again.
    w.polities.iter_mut().for_each(|p| p.tech = 1.2);
    aims::step(&mut w);
    assert_eq!(w.aim, at);
}

/// Play by the guide alone, on an ordinary purse, until the goal is reached.
fn by_the_book(preset: u8, seed: u64, most: usize) {
    let mut w = create(preset, seed, 256);
    w.trials.care = 1;
    for _ in 0..most {
        w.tick();
        if w.won {
            return;
        }
        if w.tick % 10 != 0 {
            continue;
        }
        let c = guide::next(&w).expect("a world that needs work has a guide");
        for &(k, v) in c.levers {
            let cost = trials::lever_cost(&w, k as usize, w.p[k], v);
            if cost <= w.flux {
                w.flux -= cost;
                w.p[k] = v;
            }
        }
        if let Some(tool) = TOOLS.iter().position(|t| t.key == c.tool) {
            let at = guide::place(&w, &c);
            let _ = w.apply(tool, at, 0.2, 1);
        }
    }
    panic!("{} was not won in {most} steps: {} °C, green {}", PRESETS[preset as usize].name, w.stats.temp, w.stats.flora_land);
}
#[test]
fn the_guide_wins_mars() { by_the_book(2, 7, 560) }
#[test]
fn the_guide_wins_venus() { by_the_book(3, 7, 260) }
#[test]
fn the_guide_wins_sirocco() { by_the_book(4, 7, 160) }
#[test]
fn the_guide_wins_rime() { by_the_book(5, 7, 330) }

/// Peoples who still have good empty ground to spread into have little to fight over.
#[test]
fn a_roomy_planet_is_mostly_at_peace() {
    let (mut all, mut war) = (0, 0);
    // Once in quiet years, and once with every trouble left to run its course.
    for (seed, care, steps) in [(1, 0, 420), (2, 1, 900)] {
        let mut w = create(1, seed, 256);
        w.trials.care = care;
        for _ in 0..steps {
            w.tick();
            for p in w.polities.iter().filter(|p| p.alive) {
                all += 1;
                war += (p.war != 0) as u32;
            }
            w.events.clear();
        }
    }
    assert!(all > 3000 && war * 20 < all, "{war} of {all} nation-steps at war");
}

/// News is of the whole planet, not of the leading nation alone.
#[test]
fn those_who_follow_are_news_too() {
    let mut w = create(1, 2, 256);
    let mut homes = std::collections::BTreeSet::new();
    for _ in 0..500 {
        w.tick();
        homes.extend(w.events.iter().filter(|e| e.level >= 2 && e.cue.starts_with("civ.age.2")).filter_map(|e| e.cell));
        w.events.clear();
    }
    let far = homes.iter().any(|&a| homes.iter().any(|&b| w.grid.disc_distance(a as usize, b as usize) > 1.0));
    assert!(homes.len() > 2 && far, "only {} peoples were heard of", homes.len());
}

#[test]
fn phobos_takes_its_time() {
    let mut w = create(2, 1, 256);
    let mut warned = None;
    for t in 0..2000 {
        moon::step(&mut w, 2.0);
        if warned.is_none() && w.events.iter().any(|e| e.cue == "event.moonlow") {
            warned = Some(t);
        }
        if w.moons.len() < 2 {
            assert!((600..1200).contains(&t), "Phobos fell after {t} steps");
            assert!(t - warned.expect("no warning") > 150, "too late to do anything");
            assert_eq!(w.moons[0].name, "Deimos");
            return;
        }
        w.events.retain(|e| e.cue == "event.moonlow");
    }
    panic!("Phobos never fell");
}

#[test]
fn petalworld_is_made_of_meadows() {
    let mut w = create(petal::PRESET, 3, 256);
    run(&mut w, 200);
    let mut seen = [0; petal::MEADOWS.len()];
    for c in 0..w.grid.n() {
        if let Some(m) = petal::meadow(&w, c) {
            seen[m] += 1;
            let [(dark, warm, _), (pale, cool, _)] = petal::blooms(&w, c);
            assert!((dark + pale - w.flora[c]).abs() < 1e-4 && warm > cool);
        }
    }
    assert!(seen[0] > 0 && seen[1] > 0, "{seen:?}");
    let earth = create(1, 3, 256);
    assert!((0..earth.grid.n()).all(|c| petal::meadow(&earth, c).is_none()));
}

/// Whether a kind has any ground within so many radians of a place.
fn near(w: &World, name: &str, lon: f32, lat: f32, reach: f32) -> bool {
    let k = w.kins.iter().position(|k| kin::name(w, k) == name).unwrap_or_else(|| panic!("no {name}"));
    let (lo, la) = (lon.to_radians(), lat.to_radians());
    let c = w.grid.cell_of([la.cos() * lo.cos(), la.cos() * lo.sin(), la.sin()]);
    w.grid.disc(c, reach).iter().any(|x| w.kin[x.0] as usize == k)
}
/// Real animals live on Earth, where they really lived, and nowhere else.
#[test]
fn earth_opens_with_its_own_animals() {
    let w = create(1, 4, 256);
    for (name, lon, lat) in [("Red kangaroo", 134.0, -24.0), ("Woolly mammoth", 110.0, 68.0), ("African bush elephant", 32.0, -8.0), ("Platypus", 147.0, -35.0), ("Emperor penguin", 0.0, -70.0), ("Megatherium", -62.0, -34.0)] {
        assert!(near(&w, name, lon, lat, 0.45), "{name} is not at home");
    }
    assert!(!near(&w, "Red kangaroo", 10.0, 50.0, 0.6), "a kangaroo in Europe");
    let living: Vec<_> = w.kins.iter().filter(|k| k.clade != 0 && k.gone.is_infinite()).collect();
    assert!(living.len() > 320, "only {} kinds live", living.len());
    assert!(living.iter().all(|k| k.real != 0), "something invented lives on Earth");
    let folk = kin::peoples(&w)[w.civ_clade as usize];
    assert_eq!(kin::name(&w, &w.kins[folk as usize]), "Humans");
    for preset in [0, 2, 4, 5] {
        let w = create(preset, 4, 256);
        assert!(w.kins.iter().all(|k| k.real == 0), "a real animal on world {preset}");
    }
}
/// Kinds part, and die, and every one of them has a parent that was there before it.
#[test]
fn kinds_branch_and_end() {
    let mut w = create(4, 6, 256);
    let before = w.kins.len();
    run(&mut w, 300);
    let gone = w.kins.iter().filter(|k| k.gone.is_finite() && k.fate != kin::fate::LONG_AGO).count();
    assert!(w.kins.len() > before + 10 && gone > 10, "{} new, {gone} gone", w.kins.len() - before);
    for (i, k) in w.kins.iter().enumerate().skip(1) {
        assert!((k.parent as usize) < i && w.kins[k.parent as usize].born <= k.born && k.gone >= k.born, "{} is out of order", kin::name(&w, k));
    }
    for c in 0..w.grid.n() {
        assert!(w.clade[c] == 0 || w.polity[c] != 0 || w.kins[w.kin[c] as usize].clade == w.clade[c], "an animal of no kind");
    }
    let mut again = World::load(&w.save()).unwrap();
    assert!(again.kins == w.kins && again.kin == w.kin);
    run(&mut w, 12);
    run(&mut again, 12);
    assert!(again.save() == w.save(), "kinds took another road after a save");
}
