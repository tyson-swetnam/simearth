//! Map overlays: what each shows, its colours, and its legend.

use crate::json::{Obj, list, num, string};
use tellurion_core::{World, chem, climate, crops, koppen, life, petal};

pub enum Scale {
    /// Colour stops spread evenly from `lo` to `hi`; `log` spaces them by powers of ten.
    Ramp { stops: &'static [[u8; 3]], lo: f32, hi: f32, log: bool, unit: &'static str },
    Classes(fn() -> Vec<(String, [u8; 3])>),
}
pub struct Layer {
    pub key: &'static str,
    pub label: &'static str,
    pub group: &'static str,
    pub help: &'static str,
    pub scale: Scale,
    /// Value at a cell, or NaN for "nothing to show here". Classes return their index.
    pub value: fn(&World, usize) -> f32,
}

const BLUE: &[[u8; 3]] = &[[222, 235, 247], [158, 202, 225], [66, 146, 198], [8, 81, 156], [8, 40, 94]];
const GREEN: &[[u8; 3]] = &[[237, 243, 214], [184, 214, 140], [104, 170, 86], [38, 116, 62], [6, 62, 38]];
const AMBER: &[[u8; 3]] = &[[250, 238, 208], [246, 200, 120], [226, 140, 50], [168, 84, 22], [92, 40, 12]];
const VIOLET: &[[u8; 3]] = &[[240, 232, 246], [203, 180, 224], [152, 116, 192], [102, 58, 150], [54, 18, 92]];
const HEAT: &[[u8; 3]] = &[[38, 58, 138], [72, 120, 190], [150, 186, 216], [222, 222, 214], [238, 170, 120], [212, 88, 58], [130, 22, 34]];
const HYPSO: &[[u8; 3]] = &[
    [10, 22, 56], [18, 44, 96], [30, 74, 134], [62, 120, 170], [138, 184, 204],
    [92, 138, 84], [178, 174, 108], [172, 126, 76], [134, 94, 74], [236, 234, 232],
];
/// Twelve well-separated hues for nations and plates.
pub const TWELVE: [[u8; 3]; 12] = [
    [57, 135, 229], [230, 103, 103], [201, 133, 0], [0, 131, 0], [144, 133, 233], [217, 89, 38],
    [25, 158, 112], [213, 81, 129], [120, 170, 60], [96, 188, 205], [176, 120, 80], [150, 150, 160],
];
pub const CLADE_COLORS: [[u8; 3]; life::NCLADES] = [
    [0, 0, 0], [201, 133, 160], [160, 150, 230], [217, 89, 38], [57, 135, 229], [213, 81, 129], [201, 160, 0],
    [25, 158, 112], [170, 120, 200], [120, 140, 40], [96, 188, 205], [176, 110, 70], [235, 180, 90], [190, 196, 205],
    [28, 74, 140], [214, 160, 92], [232, 238, 240], [120, 98, 24], [240, 120, 70], [70, 150, 150],
    [190, 220, 130], [60, 160, 70], [90, 240, 220], [130, 50, 150], [90, 30, 110],
];

const NONE: f32 = f32::NAN;
fn land(w: &World, c: usize, v: f32) -> f32 {
    if w.elev[c] < w.sea { NONE } else { v }
}
/// A place's biome, or past the last of those its crop, or past those a meadow of Petalworld.
pub fn ground(w: &World, c: usize) -> usize {
    if let Some(m) = petal::meadow(w, c) {
        return life::NBIOMES + crops::FARMS.len() + m;
    }
    crops::farm(w, c).map_or_else(|| life::biome(w, c) as usize, |f| life::NBIOMES + f)
}
fn some(v: f32, floor: f32) -> f32 {
    if v > floor { v } else { NONE }
}
const fn ramp(stops: &'static [[u8; 3]], lo: f32, hi: f32, unit: &'static str) -> Scale {
    Scale::Ramp { stops, lo, hi, log: false, unit }
}
const fn logramp(stops: &'static [[u8; 3]], lo: f32, hi: f32, unit: &'static str) -> Scale {
    Scale::Ramp { stops, lo, hi, log: true, unit }
}
fn named(v: &[(&str, [u8; 3])]) -> Vec<(String, [u8; 3])> {
    v.iter().map(|x| (x.0.to_string(), x.1)).collect()
}
fn clades() -> Vec<(String, [u8; 3])> {
    (0..life::NCLADES).map(|i| (life::CLADES[i].name.to_string(), CLADE_COLORS[i])).collect()
}
fn numbered() -> Vec<(String, [u8; 3])> {
    (0..12).map(|i| (format!("{}", i + 1), TWELVE[i])).collect()
}

pub const LAYERS: [Layer; 31] = [
    Layer { key: "natural", label: "Natural", group: "World", help: "The planet as it would look from orbit.", scale: Scale::Classes(Vec::new), value: |_, _| NONE },
    Layer { key: "biome", label: "Biomes", group: "World", help: "Living zones set by heat, water and plant cover, and the main crop where fields have replaced them.",
        scale: Scale::Classes(|| [named(&life::BIOMES), crops::FARMS.iter().map(|f| (f.0.to_string(), f.2)).collect(), named(&petal::MEADOWS)].concat()), value: |w, c| ground(w, c) as f32 },
    Layer { key: "elev", label: "Elevation", group: "Crust", help: "Height above or below the present sea level.", scale: ramp(HYPSO, -6000.0, 6000.0, "m"), value: |w, c| w.elev[c] - w.sea },
    Layer { key: "plates", label: "Plates", group: "Crust", help: "Rigid pieces of crust, each turning about its own pole.", scale: Scale::Classes(numbered), value: |w, c| w.plate[c] as f32 },
    Layer { key: "age", label: "Sea-floor age", group: "Crust", help: "New floor wells up at ridges and is swallowed at trenches.", scale: ramp(AMBER, 0.0, 200.0, "Myr"), value: |w, c| if w.elev[c] < w.sea { w.age[c] } else { NONE } },
    Layer { key: "rock", label: "Rock", group: "Crust", help: "Bedrock at the surface. Each kind weathers differently.", scale: Scale::Classes(|| named(&chem::ROCKS)), value: |w, c| w.rock[c] as f32 },
    Layer { key: "weath", label: "Rock weathering", group: "Crust", help: "Silicate weathering: the planet's slow thermostat, drawing down CO₂.", scale: ramp(AMBER, 0.0, 4.0, "× mean"), value: |w, c| land(w, c, w.weath[c]) },
    Layer { key: "temp", label: "Temperature", group: "Air & water", help: "Mean yearly surface temperature.", scale: ramp(HEAT, -40.0, 45.0, "°C"), value: |w, c| w.temp(c) },
    Layer { key: "seatemp", label: "Sea temperature", group: "Air & water", help: "Surface water temperature.", scale: ramp(HEAT, -2.0, 34.0, "°C"), value: |w, c| if w.elev[c] < w.sea { w.cl[c][1] } else { NONE } },
    Layer { key: "rain", label: "Rainfall", group: "Air & water", help: "Mean yearly rain and snow.", scale: ramp(BLUE, 0.0, 3000.0, "mm/yr"), value: |w, c| w.cl[c][3] },
    Layer { key: "cloud", label: "Cloud", group: "Air & water", help: "Mean cloud cover.", scale: ramp(BLUE, 0.0, 1.0, ""), value: cloud },
    Layer { key: "ice", label: "Ice sheets", group: "Air & water", help: "Thickness of ice lying on land.", scale: ramp(BLUE, 0.0, 3000.0, "m"), value: |w, c| some(w.ice[c], 1.0) },
    Layer { key: "micro", label: "Microbes", group: "Life", help: "Cover of bacteria and algae.", scale: ramp(GREEN, 0.0, 1.0, ""), value: |w, c| some(w.micro[c], 0.005) },
    Layer { key: "flora", label: "Plant cover", group: "Life", help: "Share of the ground shaded by plants.", scale: ramp(GREEN, 0.0, 1.0, ""), value: |w, c| land(w, c, w.flora[c]) },
    Layer { key: "npp", label: "Productivity", group: "Life", help: "Net primary production: carbon fixed and kept, each year.", scale: ramp(GREEN, 0.0, 1.2, "kg C/m²/yr"), value: |w, c| w.npp[c] },
    Layer { key: "height", label: "Canopy height", group: "Life", help: "How high sap can be lifted here, against gravity and friction.", scale: ramp(GREEN, 0.0, 60.0, "m"), value: |w, c| land(w, c, w.height[c]) },
    Layer { key: "fungi", label: "Fungi", group: "Life", help: "Soil webs that trade minerals for sugar.", scale: ramp(VIOLET, 0.0, 1.0, ""), value: |w, c| some(w.fungi[c], 0.005) },
    Layer { key: "clade", label: "Creatures", group: "Life", help: "The kind that dominates each place.", scale: Scale::Classes(clades), value: |w, c| if w.clade[c] == 0 { NONE } else { w.clade[c] as f32 } },
    Layer { key: "mass", label: "Body mass", group: "Life", help: "Typical adult mass. Food and oxygen set the ceiling.", scale: logramp(VIOLET, 1e-6, 1e4, "kg"), value: |w, c| if w.clade[c] == 0 { NONE } else { 10f32.powf(w.mass[c]) } },
    Layer { key: "metab", label: "Metabolism", group: "Life", help: "Power per animal, by the three-quarter rule (Kleiber).", scale: logramp(AMBER, 1e-6, 1e4, "W"), value: |w, c| if w.clade[c] == 0 { NONE } else {
        tellurion_core::bio::metabolic_rate(10f32.powf(w.mass[c]), w.temp(c), life::CLADES[w.clade[c] as usize].endotherm) } },
    Layer { key: "grade", label: "Complexity", group: "Life", help: "How far each population has come toward sapience.", scale: Scale::Classes(|| {
        let c = [[0, 0, 0], [222, 235, 247], [158, 202, 225], [66, 146, 198], [8, 81, 156], [84, 39, 143], [230, 159, 0]];
        life::GRADES.iter().zip(c).map(|(n, c)| (n.to_string(), c)).collect() }), value: |w, c| if w.clade[c] == 0 { NONE } else { w.grade[c] as f32 } },
    Layer { key: "nations", label: "Nations", group: "People", help: "Who holds what.", scale: Scale::Classes(numbered), value: |w, c| if w.polity[c] == 0 { NONE } else { w.polity[c] as f32 - 1.0 } },
    Layer { key: "people", label: "Population", group: "People", help: "People per square kilometre.", scale: logramp(AMBER, 0.01, 300.0, "/km²"), value: |w, c| some(w.civ[c] / (w.grid.area[c / w.grid.w] * 510.0), 1e-5) },
    Layer { key: "haze", label: "Pollution", group: "People", help: "Smoke, soot and fallout.", scale: ramp(VIOLET, 0.0, 1.0, ""), value: |w, c| some(w.haze[c], 0.004) },
    Layer { key: "worked", label: "Worked land", group: "People", help: "Ground kept open by burning, grazing and the plough.", scale: ramp(AMBER, 0.0, 0.8, "of the ground"), value: |w, c| some(w.worked[c], 0.01) },
    Layer { key: "coal", label: "Peat and coal", group: "Crust", help: "Drowned forests, pressed by burial. Peat is the young stage.", scale: ramp(AMBER, 0.0, 1.0, ""), value: |w, c| some((w.coal[c] + 0.4 * w.peat[c]).min(1.0), 0.01) },
    Layer { key: "oil", label: "Oil and gas", group: "Crust", help: "Plankton from stagnant shallow seas, cooked underground.", scale: ramp(VIOLET, 0.0, 1.0, ""), value: |w, c| some((w.oil[c] + 0.4 * w.ooze[c]).min(1.0), 0.01) },
    Layer { key: "vapour", label: "Vapour", group: "Air & water", help: "Water vapour in the air.", scale: ramp(BLUE, 0.0, 35.0, "mbar"), value: |w, c| w.cl[c][2] },
    Layer { key: "pale", label: "Pale blooms", group: "Life", help: "Petalworld only: where the pale flowers outnumber the dark.", scale: ramp(VIOLET, 0.0, 1.0, "of cover"), value: |w, c| if w.flora[c] > 0.01 && w.preset == tellurion_core::petal::PRESET { w.pale[c] / w.flora[c] } else { NONE } },
    Layer { key: "mirror", label: "Mirror life", group: "Life", help: "Share of microbes and plants built the other way round. Nothing of one hand can eat the other.", scale: ramp(VIOLET, 0.0, 1.0, ""), value: |w, c| some(w.mirror[c], 0.01) },
    Layer { key: "koppen", label: "Climate zones", group: "World", help: "Köppen-Geiger classes: how warm the warmest month is, how cold the coldest, and when the rain falls.", scale: Scale::Classes(|| {
        koppen::CLASSES.iter().map(|k| (format!("{} {}", k.0, k.1), k.2)).collect() }), value: |w, c| land(w, c, koppen::at(w, c) as f32) },
];

pub fn cloud(w: &World, c: usize) -> f32 {
    let v = w.cl[c];
    climate::cloud(v[0], v[2], (6.0 * w.grid.lat[c / w.grid.w]).cos(), w.p[tellurion_core::params::P::CloudFormation])
}

/// RGBA for every cell. Returns whether neighbouring cells may be blended.
pub fn paint(w: &World, layer: usize, out: &mut [u8]) -> bool {
    let l = &LAYERS[layer.min(LAYERS.len() - 1)];
    match &l.scale {
        Scale::Classes(f) => {
            let classes = f();
            for (c, px) in out.chunks_exact_mut(4).enumerate() {
                let v = (l.value)(w, c);
                match classes.get(v as usize) {
                    Some((_, [r, g, b])) if v.is_finite() => px.copy_from_slice(&[*r, *g, *b, 255]),
                    _ => px.fill(0),
                }
            }
            false
        }
        Scale::Ramp { stops, lo, hi, log, .. } => {
            let (a, b) = if *log { (lo.log10(), hi.log10()) } else { (*lo, *hi) };
            let k = (stops.len() - 1) as f32;
            for (c, px) in out.chunks_exact_mut(4).enumerate() {
                let v = (l.value)(w, c);
                if !v.is_finite() {
                    px.fill(0);
                    continue;
                }
                let v = if *log { v.max(1e-30).log10() } else { v };
                let x = ((v - a) / (b - a)).clamp(0.0, 1.0) * k;
                let i = (x as usize).min(stops.len() - 2);
                let f = x - i as f32;
                for n in 0..3 {
                    px[n] = (stops[i][n] as f32 * (1.0 - f) + stops[i + 1][n] as f32 * f) as u8;
                }
                px[3] = 255;
            }
            true
        }
    }
}

pub fn legends() -> String {
    let rgb = |c: &[u8; 3]| string(&format!("rgb({} {} {})", c[0], c[1], c[2]));
    list(LAYERS.iter().map(|l| {
        let o = Obj::new().str("key", l.key).str("label", l.label).str("group", l.group).str("help", l.help);
        match &l.scale {
            Scale::Classes(f) => o.raw("classes", list(f().iter().map(|(n, c)| list([string(n), rgb(c)])))),
            Scale::Ramp { stops, lo, hi, log, unit } => o
                .raw("stops", list(stops.iter().map(rgb)))
                .raw("lo", num(*lo)).raw("hi", num(*hi)).bool("log", *log).str("unit", unit),
        }.end()
    }))
}

/// The colour of a place from space, near enough to what the shader makes of it (see `shader.wgsl`), without the grain.
pub fn face(w: &World, c: usize) -> [f32; 3] {
    let mix = |a: [f32; 3], b: [f32; 3], t: f32| std::array::from_fn(|i| a[i] + (b[i] - a[i]) * t.clamp(0.0, 1.0));
    let step = |a: f32, b: f32, x: f32| { let t = ((x - a) / (b - a)).clamp(0.0, 1.0); t * t * (3.0 - 2.0 * t) };
    let (h, t, rain) = (w.elev[c] - w.sea, w.temp(c), w.cl[c][3]);
    let icy = step(0.12, 0.45, w.ice[c] / 400.0);
    let mut col = if h < 0.0 {
        let x = -h / 5500.0;
        let sea = mix(mix([0.10, 0.36, 0.44], [0.035, 0.15, 0.30], x * 10.0), [0.012, 0.05, 0.13], step(0.08, 1.0, x));
        let iron = (w.chem.fe / 4.0e18).min(1.0) as f32;
        mix(mix(sea, [0.07, 0.23, 0.17], iron * 0.6), [0.80, 0.87, 0.91], step(-2.5, -6.5, t))
    } else if w.preset == tellurion_core::petal::PRESET {
        let pale = w.pale[c] / w.flora[c].max(0.01);
        mix([0.42, 0.42, 0.43], mix([0.20, 0.05, 0.22], [0.95, 0.88, 0.80], pale), step(0.1, 0.5, w.flora[c]))
    } else {
        let dry = 1.0 - step(120.0, 700.0, rain);
        let rust = 1.0 - step(0.0, 0.02, w.air.o2.max(w.air.pressure() * 0.05));
        let bare = mix(mix([0.38, 0.32, 0.27], [0.67, 0.43, 0.22], dry * step(-4.0, 14.0, t)), [0.47, 0.21, 0.11], rust * dry * 0.85);
        let forest = mix([0.20, 0.36, 0.14], [0.06, 0.24, 0.10], step(16.0, 25.0, t));
        let leaf = mix(mix([0.50, 0.53, 0.24], forest, step(350.0, 1700.0, rain)), [0.20, 0.31, 0.22], step(9.0, -4.0, t));
        let leaf = mix(leaf, [leaf[1] * 0.55, leaf[0] * 0.40, leaf[2] * 0.85], w.mirror[c]);
        let snow = step(-3.0, -9.0, t) * step(5.0, 60.0, rain);
        mix(mix(bare, leaf, step(0.02, 0.75, w.flora[c])), [0.90, 0.93, 0.96], snow.max(icy))
    };
    col = mix(col, [0.94, 0.95, 0.97], cloud(w, c) * 0.55);
    mix(col, [1.0, 0.32, 0.06], w.lava[c].max(w.magma))
}
