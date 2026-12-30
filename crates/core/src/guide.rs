//! What to do about a world that has to be made fit to live on, worked out from how it stands. Wick says these things
//! when asked, `docs/TERRAFORMING.md` tells the same story at length, and the `road` example plays by them, which is how
//! we know that they work.

use crate::aims::seas;
use crate::params::P;
use crate::world::World;

pub struct Clue {
    pub say: &'static str,
    /// Levers to set first, and where.
    pub levers: &'static [(P, f32)],
    /// The tool to use next, by key, or nothing if it is time to wait.
    pub tool: &'static str,
}
const fn clue(say: &'static str, levers: &'static [(P, f32)], tool: &'static str) -> Clue {
    Clue { say, levers, tool }
}
/// Works of a kind still running: see `works_step`.
fn running(w: &World, kind: u8) -> usize {
    w.works.iter().filter(|k| k.kind == kind && k.left > 12.0).count()
}
const STACK: u8 = 0;
const LOOM: u8 = 1;
const KILN: u8 = 2;
const SINK: u8 = 4;

/// The next thing to do here. Nothing for worlds that need no terraforming, or have had it.
pub fn next(w: &World) -> Option<Clue> {
    if w.won {
        return after(w);
    }
    match w.preset {
        2 => Some(mars(w)),
        3 => Some(venus(w)),
        4 => Some(sirocco(w)),
        5 => Some(rime(w)),
        _ => None,
    }
}

/// A world that has been made over does not look after itself at once.
fn after(w: &World) -> Option<Clue> {
    if !matches!(w.preset, 2..=5) || w.stats.people > 0.0 {
        return None;
    }
    if w.air.co2 < 2.5e-4 && running(w, STACK) == 0 {
        return Some(clue("The rocks and the sea are using up the carbon dioxide, and without it the plants starve and the cold comes back. Light another carbon stack.", &[], "co2"));
    }
    if w.stats.micro < 0.03 {
        return Some(clue("The sea is still empty. Spread spores in open water. What grows there makes oxygen.", &[], "spores"));
    }
    if w.air.o2 < 0.07 && running(w, LOOM) == 0 {
        return Some(clue("There is too little oxygen for large animals. Light an oxygen loom.", &[], "o2"));
    }
    if w.stats.flora_land < 0.15 && w.air.o2 > 0.03 {
        return Some(clue("There is bare ground that could be green. Spread spores on mild land where rain falls.", &[], "spores"));
    }
    if w.stats.fauna < 0.01 && w.air.o2 > 0.012 {
        return Some(clue("Seed Siphonids in warm shallow water, in more than one place.", &[], "seed"));
    }
    None
}

/// Where to use the tool a clue names: the mildest sea for what lives there, the mildest wet ground for plants, and for
/// comets somewhere new every fifty steps.
pub fn place(w: &World, c: &Clue) -> usize {
    let n = w.grid.n();
    if c.tool == "comet" {
        return (w.tick as usize / 50 * 7919 + 1201) % n;
    }
    let sea = c.tool == "seed" || c.say.contains("water") || c.say.contains("in the open sea");
    let score = |k: usize| (w.temp(k) - 18.0).abs() - 0.01 * w.cl[k][3].min(1500.0) + 40.0 * w.flora[k] + if sea { 20.0 * w.pop[k] } else { 0.0 };
    // One cell in twenty-three is plenty, and a different one each time.
    (w.tick as usize % 23..n).step_by(23).filter(|&k| (w.elev[k] < w.sea) == sea).min_by(|&a, &b| score(a).total_cmp(&score(b))).unwrap_or(0)
}

fn mars(w: &World) -> Clue {
    let (t, solar) = (w.stats.temp, w.p[P::Solar]);
    if solar < 0.7 || w.p[P::Greenhouse] < 1.3 || w.p[P::Volcanism] > 0.6 || w.p[P::Co2Uptake] > 0.6 || w.p[P::Co2Release] < 1.5 {
        return clue("Mars gets less than half of Earth's sunlight, so begin with the levers. Turn Solar input up to 0.85 and Greenhouse effect to 1.6. Calm Volcanic activity to 0.3, because volcanic gas eats oxygen. Turn CO₂ absorption down to 0.2 and CO₂ generation up to 2.",
            &[(P::Solar, 0.85), (P::Greenhouse, 1.6), (P::Volcanism, 0.3), (P::Co2Uptake, 0.2), (P::Co2Release, 2.0)], "");
    }
    if w.air.n2 < 0.6 && running(w, KILN) == 0 {
        return clue("Give Mars air that lasts. The sea and the rocks take carbon dioxide back, but nitrogen stays. Light a nitrogen kiln, and another when it goes out.", &[], "n2");
    }
    if running(w, STACK) == 0 {
        return clue("Light a carbon stack, and always keep one burning. It warms the air now, and later the plants live on it: Mars has no volcanoes left to feed them.", &[], "co2");
    }
    if t > 34.0 && solar > 0.75 {
        return clue("It is getting too hot for plants. Turn Solar input down to 0.75.", &[(P::Solar, 0.75)], "");
    }
    if t < 5.0 && w.tick > 260 && solar < 0.95 {
        return clue("The air is thick enough and it is still cold. Turn Solar input up to 0.95.", &[(P::Solar, 0.95)], "");
    }
    if t > -20.0 && seas(w) < 0.05 && w.tick > 120 {
        return clue("Buried ice is melting into the northern lowlands. An ice comet or two brings the first sea sooner.", &[], "comet");
    }
    if w.stats.micro > 0.1 && w.air.o2 < 0.08 && running(w, LOOM) == 0 {
        return clue("Plants need a little oxygen before they can live on land, and the rocks take most of what the sea makes. Light an oxygen loom.", &[], "o2");
    }
    if t < -8.0 {
        return clue("Now wait. The kilns and stacks need time, and the ice needs warmth. When the mean passes −8 °C, start spreading spores.", &[], "");
    }
    if w.stats.micro < 0.03 {
        return clue("Spread spores in the open sea near the equator. What grows there makes oxygen.", &[], "spores");
    }
    if w.air.o2 < 0.03 {
        return if running(w, LOOM) < 3 && w.stats.micro > 0.1 {
            clue("The rocks and the old gases are still taking the oxygen as fast as it comes. Light another loom beside the first, up to three, until it gets ahead of them.", &[], "o2")
        } else {
            clue("Wait for oxygen. At about 0.03 bar the first crusts can live on land.", &[], "")
        };
    }
    clue("Spread spores on land, again and again, where it is mild and rain falls: the low country round the new sea. Each time also hurries plants along to the next thing they learn, and once they can stand up they cover a tenth of the land quickly.", &[], "spores")
}

fn venus(w: &World) -> Clue {
    let (t, co2, solar) = (w.stats.temp, w.air.co2, w.p[P::Solar]);
    if co2 < 12.0 && w.p[P::SurfaceAlbedo] > 1.5 {
        return clue("Most of the carbon dioxide has gone, and the bright haze that shaded Venus with it. Turn Surface albedo down to 1 now, or the planet will freeze.", &[(P::SurfaceAlbedo, 1.0)], "");
    }
    if solar > 1.3 || w.p[P::Greenhouse] > 1.4 {
        return clue("Give Venus some shade before anything else. Turn Solar input down to 1.0 and Greenhouse effect to 1.", &[(P::Solar, 1.0), (P::Greenhouse, 1.0)], "");
    }
    if co2 > 0.5 && running(w, SINK) == 0 {
        return clue("Light a carbon sink. One is enough: it buries a thirtieth of what is left at every step, which is nearly all of it by the time it goes out. A second is quicker, but a sink cannot be stopped, and too many leave the planet frozen.", &[], "sink");
    }
    if t > 100.0 {
        return clue("Now wait. The ground cools as the carbon dioxide goes. Save your Flux for comets: above about 100 °C their water only makes steam, and steam holds heat.", &[], "");
    }
    if t < 3.0 {
        return if solar < 1.25 {
            clue("It has grown too cold, and frozen seas do not count. Turn Solar input up to 1.3.", &[(P::Solar, 1.3)], "")
        } else if co2 < 0.05 && running(w, STACK) == 0 {
            clue("There is too little carbon dioxide left to hold the warmth. A carbon stack puts some back.", &[], "co2")
        } else {
            clue("Wait for the ice to melt. It takes a while.", &[], "")
        };
    }
    if t > 39.0 && w.steam < 0.3 && co2 < 0.5 {
        return clue("Nearly. Turn Solar input down to 0.8 to lose the last few degrees.", &[(P::Solar, 0.8)], "");
    }
    if seas(w) < 0.1 {
        return clue("Cool enough for rain. Drop ice comets, one after another, until a tenth of the planet is sea.", &[], "comet");
    }
    clue("There are seas. Wait for the ground to cool below 40 °C.", &[], "")
}

fn sirocco(w: &World) -> Clue {
    let (sea, t) = (seas(w), w.stats.temp);
    if w.p[P::Solar] > 1.55 || w.p[P::Co2Release] < 1.5 || w.p[P::Co2Uptake] > 0.6 {
        return clue("Give Sirocco a little shade and keep its plants fed. Turn Solar input down to 1.4. Turn CO₂ absorption down to 0.2 and CO₂ generation up to 2, because once it rains the rocks take carbon dioxide out of the air and the plants starve.",
            &[(P::Solar, 1.4), (P::Co2Uptake, 0.2), (P::Co2Release, 2.0)], "");
    }
    if sea < 0.09 {
        return clue("Bring water. Four or five ice comets fill the low ground, and rain follows open water. Then stop: too many drown the land you want to plant, and wet air holds heat.", &[], "comet");
    }
    if t > 42.0 && w.p[P::Solar] > 1.25 {
        return clue("Wet air has made it hotter. Turn Solar input down to 1.2.", &[(P::Solar, 1.2)], "");
    }
    if w.air.co2 < 6e-4 && running(w, STACK) == 0 {
        return clue("The air is short of carbon dioxide, and plants are made of it. Light a carbon stack.", &[], "co2");
    }
    clue("Spread spores where the rain now falls, from the shores and the poles inward. A grove engine keeps planting where it stands.", &[], "spores")
}

fn rime(w: &World) -> Clue {
    let (t, ice) = (w.stats.temp, w.stats.ice);
    if w.p[P::Solar] < 0.85 || w.p[P::Greenhouse] < 1.2 {
        return clue("Ice throws the sunlight back, so Rime needs a push before it can warm itself. Turn Solar input up to 0.95 and Greenhouse effect to 1.3. Leave Volcanic activity at 0.3: volcanic gas eats oxygen.", &[(P::Solar, 0.95), (P::Greenhouse, 1.3)], "");
    }
    if t > 32.0 && w.p[P::Solar] > 0.85 {
        return clue("It is warm enough and more. Turn Solar input down to 0.85.", &[(P::Solar, 0.85)], "");
    }
    if running(w, STACK) == 0 && t < 15.0 {
        return clue("Light a carbon stack, and another whenever one goes out until the ice has broken. Open water is dark and takes in the sun, so once the ice cracks it goes quickly.", &[], "co2");
    }
    if ice > 0.6 {
        return clue("Wait for the ice to crack at the equator. Save your Flux: oxygen is next, and it is dear.", &[], "");
    }
    if w.stats.micro < 0.03 {
        return clue("Spread spores in the warmest open water.", &[], "spores");
    }
    if w.air.o2 < 0.03 && running(w, LOOM) < 2 {
        return clue("Animals need oxygen, and the sea makes it slowly. Light an oxygen loom, or two.", &[], "o2");
    }
    if w.air.o2 < 0.012 {
        return clue("Wait for oxygen. At about 0.01 bar the hardiest animals can breathe.", &[], "");
    }
    if w.stats.fauna < 0.01 {
        return clue("Seed Siphonids in warm shallow water, in more than one place. Leave them time to spread.", &[], "seed");
    }
    clue("The animals have a hold. Keep the climate as it is until the last of the ice goes.", &[], "")
}
