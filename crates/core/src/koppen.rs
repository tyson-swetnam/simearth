//! Köppen-Geiger climate classes, thirty of them, by the criteria of Beck et al. (2018).
//!
//! The simulation keeps yearly means, so a year is drawn from them here: how far summer and
//! winter part follows from the tilt of the axis, the latitude and the distance from the sea
//! upwind; when the rain falls follows from the rain belts moving with the sun, the dry
//! subtropical highs behind them, and summer storms far inland. Nothing here feeds back into
//! the climate: it reads the world and names what it finds.

use crate::life::Biome;
use crate::world::World;
use std::f32::consts::{PI, TAU};

/// Code, name, colour on the map.
pub const CLASSES: [(&str, &str, [u8; 3]); 30] = [
    ("Af", "Tropical, rainforest", [0, 0, 255]), ("Am", "Tropical, monsoon", [0, 120, 255]), ("Aw", "Tropical, savanna", [70, 170, 250]),
    ("BWh", "Arid, desert, hot", [255, 0, 0]), ("BWk", "Arid, desert, cold", [255, 150, 150]),
    ("BSh", "Arid, steppe, hot", [245, 165, 0]), ("BSk", "Arid, steppe, cold", [255, 220, 100]),
    ("Csa", "Temperate, dry and hot summer", [255, 255, 0]), ("Csb", "Temperate, dry and warm summer", [200, 200, 0]), ("Csc", "Temperate, dry and cold summer", [150, 150, 0]),
    ("Cwa", "Temperate, dry winter, hot summer", [150, 255, 150]), ("Cwb", "Temperate, dry winter, warm summer", [100, 200, 100]), ("Cwc", "Temperate, dry winter, cold summer", [50, 150, 50]),
    ("Cfa", "Temperate, no dry season, hot summer", [200, 255, 80]), ("Cfb", "Temperate, no dry season, warm summer", [100, 255, 80]), ("Cfc", "Temperate, no dry season, cold summer", [50, 200, 0]),
    ("Dsa", "Cold, dry and hot summer", [255, 0, 255]), ("Dsb", "Cold, dry and warm summer", [200, 0, 200]), ("Dsc", "Cold, dry and cold summer", [150, 50, 150]), ("Dsd", "Cold, dry summer, very cold winter", [150, 100, 150]),
    ("Dwa", "Cold, dry winter, hot summer", [170, 175, 255]), ("Dwb", "Cold, dry winter, warm summer", [90, 120, 220]), ("Dwc", "Cold, dry winter, cold summer", [75, 80, 180]), ("Dwd", "Cold, dry winter, very cold winter", [50, 0, 135]),
    ("Dfa", "Cold, no dry season, hot summer", [0, 255, 255]), ("Dfb", "Cold, no dry season, warm summer", [55, 200, 255]), ("Dfc", "Cold, no dry season, cold summer", [0, 125, 125]), ("Dfd", "Cold, no dry season, very cold winter", [0, 70, 95]),
    ("ET", "Polar, tundra", [178, 178, 178]), ("EF", "Polar, frost", [102, 102, 102]),
];
/// The five great groups and the first class of each.
pub const GROUPS: [(&str, usize); 5] = [("Tropical", 0), ("Arid", 3), ("Temperate", 7), ("Cold", 16), ("Polar", 28)];
pub fn group(class: usize) -> usize {
    GROUPS.iter().rposition(|g| class >= g.1).unwrap_or(0)
}

/// One year at one place: twelve months of temperature (°C) and rain (mm), midsummer in month 0.
#[derive(Clone, Copy, Debug, Default)]
pub struct Year {
    pub temp: [f32; 12],
    pub rain: [f32; 12],
}

fn smooth(a: f32, b: f32, x: f32) -> f32 {
    let t = ((x - a) / (b - a)).clamp(0.0, 1.0);
    t * t * (3.0 - 2.0 * t)
}
/// Daily mean sunlight as a share of the solar constant, for a latitude and the sun's declination.
fn daily(lat: f32, dec: f32) -> f32 {
    let h = (-lat.tan() * dec.tan()).clamp(-1.0, 1.0).acos();
    (h * lat.sin() * dec.sin() + lat.cos() * dec.cos() * h.sin()) / PI
}

/// How far each cell lies from the sea's influence, 0 at sea to about 1 deep inland: land nearby,
/// and land upwind along the prevailing winds, which carry the sea's mildness ashore.
pub fn inland(w: &World) -> Vec<f32> {
    let (gw, gh) = (w.grid.w, w.grid.h);
    let land = |c: usize| (w.elev[c] >= w.sea) as u8 as f32;
    let mut out = vec![0f32; gw * gh];
    let mut near: Vec<f32> = (0..gw * gh).map(land).collect();
    // About 700 km each way, by three passes along the rows and three across them.
    let ry = (gh as f32 * 0.02).round().max(1.0) as usize;
    let mut tmp = near.clone();
    for _ in 0..3 {
        for j in 0..gh {
            let r = ((ry as f32 / w.grid.cos[j].max(0.1)) as usize).min(gw / 3);
            let mut sum: f32 = (0..2 * r + 1).map(|k| near[j * gw + (k + gw - r) % gw]).sum();
            for i in 0..gw {
                tmp[j * gw + i] = sum / (2 * r + 1) as f32;
                sum += near[j * gw + (i + r + 1) % gw] - near[j * gw + (i + gw - r) % gw];
            }
        }
        for i in 0..gw {
            let at = |j: isize| tmp[j.clamp(0, gh as isize - 1) as usize * gw + i];
            let r = ry as isize;
            let mut sum: f32 = (-r..=r).map(at).sum();
            for j in 0..gh as isize {
                near[j as usize * gw + i] = sum / (2 * r + 1) as f32;
                sum += at(j + r + 1) - at(j - r);
            }
        }
    }
    for j in 0..gh {
        // Trade winds blow from the east, the mid-latitude winds from the west.
        let west = (3.0 * w.grid.lat[j]).cos() < 0.0;
        let km = 40_030.0 / gw as f32 * w.grid.cos[j].max(0.05);
        let keep = (-km / 1500.0).exp();
        let mut m = 0.5;
        for k in 0..2 * gw {
            let i = if west { k % gw } else { gw - 1 - k % gw };
            let c = j * gw + i;
            m = m * keep + land(c) * (1.0 - keep);
            out[c] = land(c) * (0.45 * m + 0.55 * near[c]);
        }
    }
    out
}

/// The year at a cell.
pub fn year(w: &World, c: usize) -> Year {
    let j = c / w.grid.w;
    let lat = w.grid.lat[j].abs();
    let deg = lat.to_degrees();
    let deep = w.inland.get(c).copied().unwrap_or(0.5);
    let tilt = w.tilt().to_radians().min(1.2);
    // Four times the row's yearly mean at zero tilt would be the solar constant times cos(lat) / π.
    let s0 = w.insol.get(j).copied().unwrap_or(300.0) / (0.25 * (1.0 - 0.625 * p2(tilt.cos()) * p2(lat.sin())));
    let swing = 0.5 * s0 * (daily(lat, tilt) - daily(lat, -tilt));
    // Water stores summer for the winter; bare continents do not. Thick air evens things out too.
    let air = w.air.pressure().clamp(0.05, 50.0).powf(-0.2);
    let amp = swing.max(0.0) * (0.022 + 0.098 * deep.powf(1.2)) * air;

    // Rain belts follow the sun about a third of the way.
    let shift = 0.35 * tilt;
    let wet = |x: f32| 1.0 + 0.9 * (6.0 * x).cos();
    let (summer, winter) = (wet((lat - shift).abs()), wet(lat + shift));
    let belts = (summer - winter) / (summer + winter) * smooth(52.0, 40.0, deg);
    let storms = 0.75 * deep * smooth(8.0, 25.0, deg) * (1.0 - 0.55 * smooth(42.0, 58.0, deg));
    let tilt_share = (tilt / 0.41).min(1.0);
    let s = (1.9 * (belts * (1.0 - 0.9 * deep) + storms)).tanh() * tilt_share;

    let (mean, rain) = (w.temp(c), w.cl[c][3].max(0.0) / 12.0);
    let wave = |m: usize| ((m as f32 + 0.5) * TAU / 12.0).cos();
    Year { temp: std::array::from_fn(|m| mean + amp * wave(m) * 1.035), rain: std::array::from_fn(|m| rain * (1.0 + s * wave(m)).max(0.0)) }
}
fn p2(x: f32) -> f32 {
    0.5 * (3.0 * x * x - 1.0)
}

/// The class of a year, as an index into `CLASSES`.
pub fn classify(y: &Year) -> usize {
    let summer = |m: usize| !(3..9).contains(&m);
    let least = |f: &dyn Fn(usize) -> bool| (0..12).filter(|&m| f(m)).map(|m| y.rain[m]).fold(f32::MAX, f32::min);
    let most = |f: &dyn Fn(usize) -> bool| (0..12).filter(|&m| f(m)).map(|m| y.rain[m]).fold(0.0, f32::max);
    let winter = |m: usize| !summer(m);
    let (mat, map) = (y.temp.iter().sum::<f32>() / 12.0, y.rain.iter().sum::<f32>());
    let hot = y.temp.iter().copied().fold(f32::MIN, f32::max);
    let cold = y.temp.iter().copied().fold(f32::MAX, f32::min);
    let warm_months = y.temp.iter().filter(|t| **t >= 10.0).count();
    let in_summer = (0..12).filter(|&m| summer(m)).map(|m| y.rain[m]).sum::<f32>() / map.max(1e-6);
    // Dry comes first: rain is judged against what the warmth can evaporate.
    let need = 10.0 * (2.0 * mat + if in_summer > 0.7 { 28.0 } else if in_summer < 0.3 { 0.0 } else { 14.0 });
    if hot > 10.0 && map < need {
        return if map < 0.5 * need { 3 } else { 5 } + (mat < 18.0) as usize;
    }
    if hot <= 10.0 {
        return if hot > 0.0 { 28 } else { 29 };
    }
    if cold >= 18.0 {
        let dry = y.rain.iter().copied().fold(f32::MAX, f32::min);
        return if dry >= 60.0 { 0 } else if dry >= 100.0 - map / 25.0 { 1 } else { 2 };
    }
    let (sd, sw, wd, ww) = (least(&summer), most(&summer), least(&winter), most(&winter));
    let when = if sd < 40.0 && sd < ww / 3.0 { 0 } else if wd < sw / 10.0 { 1 } else { 2 };
    let heat = if hot >= 22.0 { 0 } else if warm_months >= 4 { 1 } else { 2 };
    if cold > 0.0 { 7 + 3 * when + heat } else { 16 + 4 * when + if heat == 2 && cold < -38.0 { 3 } else { heat } }
}
pub fn at(w: &World, c: usize) -> usize {
    classify(&year(w, c))
}

/// What grows under a class, where something does. `h` is height above the sea, `rain` the year's total.
pub fn zone(class: usize, h: f32, rain: f32) -> Biome {
    match class {
        28 | 29 => if h > 1800.0 { Biome::Alpine } else { Biome::Tundra },
        3 => Biome::Desert,
        4 => Biome::ColdDesert,
        5 => Biome::Scrub,
        6 => Biome::Steppe,
        _ if h < 60.0 && rain > 1100.0 => Biome::Wetland,
        0 => Biome::Rainforest,
        1 | 10 => Biome::Monsoon,
        2 => Biome::Savanna,
        7..=9 | 16 | 17 => Biome::DrySummer,
        14 | 15 if rain > 1300.0 => Biome::MistForest,
        18 | 19 | 22 | 23 | 26 | 27 => Biome::BorealForest,
        _ => if rain > 620.0 { Biome::Woodland } else { Biome::Grassland },
    }
}
