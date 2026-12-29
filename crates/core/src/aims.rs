//! What to do next. Every world has a road of its own: first whatever it needs before anything can live there, then the
//! ages of its peoples, one at a time. The world's own goal, in `PRESETS`, is one of the steps.

use crate::life::SAPIENT;
use crate::params::P;
use crate::world::{Kind, World};

pub struct Aim {
    pub text: &'static str,
    /// How a player might go about it.
    pub how: &'static str,
    /// How far it has come: 1 or more when it is done.
    pub far: fn(&World) -> f32,
    /// If it slips back below this it has to be done again.
    pub keep: f32,
}
const fn aim(text: &'static str, how: &'static str, far: fn(&World) -> f32) -> Aim {
    Aim { text, how, far, keep: 0.5 }
}
/// How far `now` has come from `from` to `to`, whichever way that is.
fn way(now: f32, from: f32, to: f32) -> f32 {
    (now - from) / (to - from)
}
/// Open water, as a share of the globe. Under ice it does not count.
pub fn seas(w: &World) -> f32 {
    if w.steam < 0.5 { w.stats.open } else { 0.0 }
}
fn dawn(w: &World) -> f32 {
    match (w.civ_clade, w.dawn_clade) {
        (0, 0) => 0.5 * w.best_grade.iter().fold(0, |a, &b| a.max(b)) as f32 / SAPIENT as f32,
        (0, _) => 0.5 + 0.49 * w.dawn.min(1.0),
        _ => 1.0,
    }
}
fn leave(w: &World) -> f32 {
    let built = w.hoops.iter().fold(w.ark, |a, h| a.max(h.whole()));
    if w.departed || w.hoops.iter().any(|h| h.whole() >= 1.0) { 1.0 } else { built.min(0.99) }
}

const FIRST_LIGHT: [Aim; 5] = [
    aim("Let the crust cool and the seas fall", "This happens by itself. If the world stays dry, ice comets bring water.",
        |w| if w.steam < 0.5 { (0.5 + seas(w)).min(1.0) } else { way(w.stats.temp, 1300.0, 100.0).clamp(0.0, 1.0) * 0.5 }),
    aim("Start life in warm, shallow water", "Life begins by itself in time. Spores hurry it along.", |w| w.stats.micro / 0.05),
    aim("Fill the air with oxygen", "Microbes make it, once the rocks have rusted and will take no more. An oxygen loom helps.", |w| w.air.o2 / 0.10),
    aim("Raise the first animals", "They need oxygen and mild seas. If none come, seed Siphonids in warm water.", |w| w.stats.fauna / 0.01),
    aim("Turn the land green", "Spores and grove engines spread plants where there is rain.", |w| w.stats.flora_land / 0.15),
];
const MARS: [Aim; 6] = [
    // The first seas drink much of this again. By then it has done its work.
    Aim { text: "Thicken the air to a fifth of Earth's", how: "Nitrogen kilns and a carbon stack. Nitrogen stays; carbon dioxide goes into the sea.", far: |w| way(w.air.pressure(), 0.006, 0.2), keep: f32::MIN },
    aim("Warm the planet to −15 °C", "Turn Solar input up to 0.85 and Greenhouse effect to 1.6 under Levers.", |w| way(w.stats.temp, -60.0, -15.0)),
    aim("Fill the first seas", "Buried ice melts as it warms. An ice comet or two brings more.", |w| seas(w) / 0.05),
    aim("Get something growing", "Spread spores in open water near the equator.", |w| (w.stats.micro + w.stats.flora) / 0.02),
    aim("Make the air fit for plants", "They need 0.03 bar of oxygen. Oxygen looms make it, and calm volcanoes let it last.", |w| w.air.o2 / 0.03),
    aim("Open water, a mean above 5 °C, plants on a tenth of the land", "Keep a carbon stack burning, or the plants starve, and spread spores on mild, wet land again and again.", won),
];
const VENUS: [Aim; 4] = [
    aim("Bury half of the carbon dioxide", "One carbon sink does it in time. Two are quicker, but they cannot be stopped.", |w| way(w.air.co2, 88.0, 44.0)),
    aim("Cool the ground below 200 °C", "Turn Solar input and Greenhouse effect down to 1 under Levers.", |w| way(w.stats.temp, 410.0, 200.0)),
    aim("Bring back water", "Ice comets, once the ground is below about 100 °C. Before that their water only makes steam.", |w| seas(w) / 0.03),
    aim("Seas, and a mean below 40 °C", "When the carbon dioxide has gone, turn Surface albedo down to 1, or the seas freeze. Ice does not count.", won),
];
const SIROCCO: [Aim; 4] = [
    aim("Bring water to the dunes", "Four or five ice comets fill the low ground. More would drown it.", |w| way(seas(w), 0.03, 0.07)),
    aim("Make it rain", "Rain follows open water. A mist engine adds to it.", |w| way(w.stats.rain, 400.0, 900.0)),
    aim("Plants on a quarter of the land", "Spread spores where rain falls. Less Solar input gives shade; more CO₂ generation and less CO₂ absorption feed them.", |w| way(w.stats.flora_land, 0.05, 0.25)),
    aim("Plants on a third of the land", "Grove engines keep planting where they stand. If the air runs short of carbon dioxide, light a carbon stack.", won),
];
const RIME: [Aim; 5] = [
    aim("Warm the air to −30 °C", "A carbon stack. Raise Greenhouse effect to 1.3 and Solar input to 0.95 under Levers.", |w| way(w.stats.temp, -58.0, -30.0)),
    aim("Break the ice", "Dark open water takes in more sun, so once it cracks it goes quickly. Half the globe is enough.", |w| way(w.stats.ice, 1.0, 0.5)),
    aim("Start life in the open sea", "Spread spores in the warmest water.", |w| w.stats.micro / 0.02),
    aim("Give the sea oxygen to breathe", "Microbes make it slowly. Oxygen looms are quicker, and calm volcanoes let it last.", |w| w.air.o2 / 0.01),
    aim("Animals alive, and ice on less than a quarter of the globe", "Seed Siphonids in warm shallow water, in several places. Keep a carbon stack burning until the ice has gone.", won),
];
const PETALWORLD: [Aim; 4] = [
    aim("Let the flowers take hold", "Mostly watch. The dark ones warm the ground they stand on.", |w| w.stats.flora_land / 0.15),
    aim("Keep them alive until the star matches our Sun", "Watch dark give way to pale as it grows warmer.", |w| star(w, 1.0)),
    aim("Keep them alive until the star is a seventh brighter", "The pale ones do the cooling now. Do not burn them.", |w| star(w, 1.15)),
    aim("Keep them alive until the star is a third brighter", "They can hold the temperature only while there are enough of them.", won),
];
const LIVING: [Aim; 3] = [
    aim("Give the air oxygen to breathe", "Plants and microbes make it slowly. Oxygen looms are quicker.", |w| w.air.o2 / 0.06),
    aim("Turn the land green", "Spread spores where there is rain, and let grove engines carry on.", |w| w.stats.flora_land / 0.15),
    aim("Raise the first animals", "Seed Siphonids in warm water.", |w| w.stats.fauna / 0.01),
];
const PEOPLES: [Aim; 10] = [
    Aim { text: "Raise a thinking people", how: "Clever animals get there in time. A spark among them hurries them along.", far: dawn, keep: 1.0 },
    aim("Invent agriculture", "Put effort into Farming under Levers. Mild, wet river country does best.", |w| w.lead_tech() - 1.0),
    aim("Smelt bronze and build the first cities", "Farming feeds cities and Research finds bronze. Keep the climate steady.", |w| w.lead_tech() - 2.0),
    aim("Cross the oceans under sail", "Trade spreads know-how, so keep the peace. Philosophy means fewer wars.", |w| w.lead_tech() - 3.0),
    aim("Begin the industrial revolution", "Peoples with coal in their ground get there soonest. Put effort into Research.", |w| w.lead_tech() - 4.0),
    aim("Split the atom", "More energy means faster work. Watch the carbon that comes with it.", |w| w.lead_tech() - 5.0),
    aim("Build thinking machines", "Nuclear power is strong, and so are the weapons. Philosophy keeps heads cool.", |w| w.lead_tech() - 6.0),
    aim("Reach for the stars", "Clean energy and Research. Keep the planet fit to live on until they are ready.", |w| w.lead_tech() - 7.0),
    aim("Launch arks or build a ring", "They need energy above all. Beside this you can ask for one or the other.", leave),
    aim("Close a ring round the sun", "Few ever do. It takes quantum computing, and many sparks among the people.", |w| w.hoops[2].whole()),
];
/// Before the peoples, and where the world's own goal comes on the whole road.
const ROADS: [(&[&[Aim]], usize); 7] = [
    (&[&FIRST_LIGHT, &PEOPLES], 13),
    (&[&PEOPLES], 8),
    (&[&MARS, &LIVING, &PEOPLES], 5),
    (&[&VENUS, &LIVING, &PEOPLES], 3),
    (&[&SIROCCO, &PEOPLES], 3),
    (&[&RIME, &PEOPLES], 4),
    (&[&PETALWORLD], 3),
];

fn star(w: &World, to: f32) -> f32 {
    if w.stats.flora < 0.02 { 0.0 } else { way(w.p[P::Solar], 0.82, to) }
}
fn won(w: &World) -> f32 {
    if w.won { 1.0 } else { w.goal().map_or(0.0, |g| g.1.min(0.99)) }
}

/// The whole road of a kind of world.
pub fn road(preset: u8) -> impl Iterator<Item = &'static Aim> {
    ROADS[preset as usize].0.iter().flat_map(|part| part.iter())
}
pub fn count(preset: u8) -> usize {
    road(preset).count()
}
/// The step at which the world's own goal is reached.
pub fn crown(preset: u8) -> usize {
    ROADS[preset as usize].1
}
/// There is nothing left to ask: the peoples have gone, or have done everything.
pub fn over(w: &World) -> bool {
    w.departed || w.aim as usize >= count(w.preset)
}
/// The step a world is at, and how far along it is.
pub fn now(w: &World) -> (&'static Aim, f32) {
    let last = count(w.preset) - 1;
    if over(w) {
        // Those who left did not stay to close a ring round the sun.
        let done = if w.departed { road(w.preset).position(|a| std::ptr::fn_addr_eq(a.far, leave as fn(&World) -> f32)) } else { None };
        return (road(w.preset).nth(done.unwrap_or(last)).unwrap(), 1.0);
    }
    let a = road(w.preset).nth(w.aim as usize).unwrap();
    (a, (a.far)(w).clamp(0.0, 1.0))
}

/// Move along the road, or back if something has been lost. Gives the last step that was finished.
pub fn settle(w: &mut World) -> Option<&'static Aim> {
    if w.departed {
        return None;
    }
    // What came before the goal does not matter once that has been reached.
    let least = if w.won { crown(w.preset) + 1 } else { 0 };
    let was = (w.aim as usize).max(least);
    if let Some(lost) = road(w.preset).take(was).skip(least).position(|a| (a.far)(w) < a.keep) {
        w.aim = (least + lost) as u8;
        return None;
    }
    let done = road(w.preset).skip(was).take_while(|a| (a.far)(w) >= 1.0).count();
    w.aim = (was + done) as u8;
    if done > 0 { road(w.preset).nth(was + done - 1) } else { None }
}
/// Flux for finishing a step.
pub const PRIZE: f32 = 75.0;

pub fn step(w: &mut World) {
    let Some(done) = settle(w) else { return };
    w.flux += PRIZE;
    // The goal itself has a fanfare of its own.
    if w.aim as usize == crown(w.preset) + 1 {
        return;
    }
    let next = if over(w) { String::new() } else { format!(" Next: {}.", now(w).0.text) };
    w.event(Kind::Player, 2, None, "play.aim", format!("Done: {}.{next}", done.text));
}
