//! Petalworld: the Watson and Lovelock (1983) daisy model on a sphere. Dark blooms
//! warm the ground around them and pale blooms cool it, and between them they hold
//! a planet at a comfortable temperature while its star brightens.

use crate::params::P;
use crate::world::{Kind, World};

pub const PRESET: u8 = 6;
pub const GROUND: f32 = 0.50;
pub const DARK: f32 = 0.25;
pub const PALE: f32 = 0.75;
/// Local warming per unit of albedo difference, °C.
const LOCAL: f32 = 18.0;
const DEATH: f32 = 0.3;
pub const BRIGHTEST: f32 = 1.35;

/// Bloom growth rate at a temperature: best at 22.5 °C, none beyond 17.5 °C either side.
pub fn growth(t: f32) -> f32 {
    (1.0 - 0.003265 * (22.5 - t).powi(2)).max(0.0)
}
pub fn albedo(all: f32, pale: f32) -> f32 {
    GROUND + (DARK - GROUND) * (all - pale).max(0.0) + (PALE - GROUND) * pale
}

/// What the ground of Petalworld looks like, with a colour for maps. It has no forests or steppes, only flowers.
pub const MEADOWS: [(&str, [u8; 3]); 4] =
    [("Bare grey ground", [118, 116, 122]), ("Dark meadow", [82, 40, 88]), ("Pale meadow", [238, 226, 208]), ("Mixed meadow", [168, 128, 156])];
/// Which of them a place is, if it is on Petalworld, above the sea and free of ice.
pub fn meadow(w: &World, c: usize) -> Option<usize> {
    if w.preset != PRESET || w.elev[c] < w.sea || w.ice[c] > 40.0 {
        return None;
    }
    let pale = w.pale[c] / w.flora[c].max(1e-6);
    Some(if w.flora[c] < 0.06 { 0 } else if pale < 0.35 { 1 } else if pale > 0.65 { 2 } else { 3 })
}
/// How the dark and then the pale blooms are faring at a place: cover, the warmth each makes for itself, and whether
/// they are gaining (above 0) or dying back.
pub fn blooms(w: &World, c: usize) -> [(f32, f32, f32); 2] {
    let light = w.pale[c].min(w.flora[c]);
    let dark = w.flora[c] - light;
    let here = albedo(light + dark, light);
    [(dark, DARK), (light, PALE)].map(|(cover, own)| {
        let t = LOCAL * (here - own) + w.temp(c);
        (cover, t, (1.0 - light - dark).max(0.0) * growth(t) * w.p[P::Reproduction] - DEATH)
    })
}

/// The dark blooms' share of all blooms.
pub fn dark_share(w: &World) -> f32 {
    let (mut dark, mut all) = (0.0, 1e-9);
    for c in 0..w.grid.n() {
        let a = w.grid.area[c / w.grid.w];
        all += a * w.flora[c];
        dark += a * (w.flora[c] - w.pale[c]).max(0.0);
    }
    dark / all
}

pub fn step(w: &mut World) {
    let was = w.stats.flora;
    let sun = w.p[P::Solar];
    if sun < 1.6 {
        w.p.set(P::Solar as usize, sun + 0.0005);
    }
    let repro = w.p[P::Reproduction];
    for c in 0..w.grid.n() {
        if w.elev[c] < w.sea {
            (w.flora[c], w.pale[c]) = (0.0, 0.0);
            continue;
        }
        let t = w.temp(c);
        let mut light = w.pale[c].min(w.flora[c]);
        let mut dark = w.flora[c] - light;
        let bare = (1.0 - light - dark).max(0.0);
        let here = albedo(light + dark, light);
        let spread = |cover: f32, own: f32| {
            let k = growth(LOCAL * (here - own) + t);
            cover * 0.25 * (bare * k * repro - DEATH)
        };
        let (dl, dd) = (spread(light, PALE), spread(dark, DARK));
        // Seeds blow in from one neighbour at a time.
        let k = w.rng.below(8);
        let nb = w.grid.nb(c, k);
        light = (light + dl + 0.01 * w.pale[nb]).max(0.0);
        dark = (dark + dd + 0.01 * (w.flora[nb] - w.pale[nb]).max(0.0)).max(0.0);
        // A few seeds always lie dormant while anything on the planet still blooms.
        if was > 0.002 {
            light = light.max(0.002);
            dark = dark.max(0.002);
        }
        let over = (light + dark).max(1.0);
        w.pale[c] = light / over;
        w.flora[c] = (light + dark) / over;
        w.npp[c] = 0.4 * w.flora[c];
        w.height[c] = 0.3 * w.flora[c];
    }
    if was >= 0.01 && w.grid_flora() < 0.01 {
        w.event(Kind::Life, 3, None, "life.petals-lost", "The last petals have fallen. Nothing holds the temperature now.".into());
    }
}

impl World {
    fn grid_flora(&self) -> f32 {
        (0..self.grid.n()).map(|c| self.flora[c] * self.grid.area[c / self.grid.w]).sum()
    }
}
