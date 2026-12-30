//! Kinds: the branching below the clades. A clade says what a body is built like, a form how it makes its living, and a
//! kind is one population with a history: when it parted from its parent, where, why, and what became of it.
//!
//! Kinds part when something comes between their halves (sea, ice, mountains, desert), when one end of a wide range lives in
//! another climate, or when a way of life lies open. They die when the last place holding them is taken or spoiled.
//! All chance here is drawn from `World::kin_rng`, so that naming the animals does not change the weather.

use crate::chem::guild;
use crate::earth;
use crate::forms::{self, FORMS, Form, Nook};
use crate::grid::normalize;
use crate::life::{self, CLADES, Dispersal, NCLADES, Realm, Way};
use crate::params::P;
use crate::rng::Rng;
use crate::world::{Kind, World};

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Kin {
    pub parent: u16,
    /// 0 for lines that are not animals: microbes and plants. Their `form` is then one of `plain`.
    pub clade: u8,
    pub form: u8,
    pub how: u8,
    /// Which words set its name apart: see `name`.
    pub tag: u16,
    pub born: f64,
    /// The year it died out, or infinity.
    pub gone: f64,
    pub fate: u8,
    /// Who holds its last ground, when `fate` is `OUSTED`.
    pub heir: u16,
    /// Where it lives thickest, or lived last.
    pub place: u32,
    /// The climate it is used to, °C and mm a year, and its weight, log10 kg.
    pub t: f32,
    pub wet: f32,
    pub mass: f32,
    /// Share of the globe it holds, and the most it ever held.
    pub now: f32,
    pub peak: f32,
    pub grade: u8,
    /// On Earth, the real animal it is or came from: see `earth::mark`.
    pub real: u32,
}

/// Lines that are not animals, by `form`. Below `PLANTS` are the microbe guilds as in `chem::guild`, and from there the plants.
pub mod plain {
    pub const PLANTS: u8 = 9;
    pub const NESTED: u8 = 20;
    pub const MIRROR: u8 = 21;
    pub const FIRST: u8 = 22;
}

/// Why a kind parted from its parent. The page has words for each, in the same order.
pub mod how {
    pub const ROOT: u8 = 0;
    pub const SEA: u8 = 1;
    pub const LAND: u8 = 2;
    pub const HIGH: u8 = 3;
    pub const ICE: u8 = 4;
    pub const DESERT: u8 = 5;
    pub const RIVALS: u8 = 6;
    pub const COLD: u8 = 7;
    pub const HEAT: u8 = 8;
    pub const DRY: u8 = 9;
    pub const WET: u8 = 10;
    pub const TRADE: u8 = 11;
    pub const BODY: u8 = 12;
    pub const BUILT: u8 = 13;
    pub const GROWN: u8 = 14;
    pub const WOKEN: u8 = 15;
    pub const MIRROR: u8 = 16;
}
/// What finished a kind.
pub mod fate {
    pub const LIVING: u8 = 0;
    pub const OUSTED: u8 = 1;
    pub const DROWNED: u8 = 2;
    pub const STRANDED: u8 = 3;
    pub const ICE: u8 = 4;
    pub const HEAT: u8 = 5;
    pub const COLD: u8 = 6;
    pub const DROUGHT: u8 = 7;
    pub const HUNGER: u8 = 8;
    pub const AIR: u8 = 9;
    pub const PEOPLE: u8 = 10;
    pub const LONG_AGO: u8 = 11;
}

/// The one world with real animals on it.
pub const EARTH: u8 = 1;
/// More than this and the least of the long dead are forgotten, as they are in real rock.
const MOST: usize = 2400;

/// Words that set a kind's name apart, in blocks of six for each reason to part, then ones that suit any.
const WORDS: [&str; 72] = [
    "Island", "Castaway", "Outer", "Far", "Lonely", "Strait",
    "Highland", "Ridge", "Cloud", "Crag", "Upland", "Summit",
    "Frost", "Snow", "Winter", "Rime", "Polar", "Boreal",
    "Sun", "Ember", "Noon", "Blaze", "Summer", "Torrid",
    "Dust", "Dune", "Salt", "Thirst", "Sand", "Parched",
    "Rain", "Marsh", "Mist", "Dew", "Moss", "Flood",
    "Great", "Giant", "Lordly", "Little", "Dwarf", "Pocket",
    "Lesser", "Greater", "Striped", "Dusky", "Speckled", "Banded",
    "Ringed", "Golden", "Silver", "Crested", "Hooded", "Slender",
    "Stout", "Painted", "Barred", "Masked", "Shy", "Swift",
    "Quiet", "Hoarse", "Blue", "Red", "Black", "Pale",
    "Dappled", "Ragged", "Bright", "Grey", "Whiskered", "Spotted",
];
const ANY: usize = 42;
const WOOLLY: u16 = 9999;

/// Kinds are called after their form, with a word or two before it. The first of a form is its elder.
pub fn name(w: &World, k: &Kin) -> String {
    if k.clade == 0 {
        return match k.form {
            plain::FIRST => "First cells".into(),
            plain::NESTED => "Cells within cells".into(),
            plain::MIRROR => "Mirror cells".into(),
            f if f >= plain::PLANTS => life::FLORA_STAGES[(f - plain::PLANTS + 1) as usize].into(),
            f => crate::chem::GUILDS[f as usize].0.into(),
        };
    }
    let form = forms::get(k.clade, k.form);
    let (mut f, mut first) = (form.name.to_lowercase(), None);
    if let Some(n) = earth::find(k.real) {
        (f, first) = (earth::inside(n.name), Some(n.name.to_string()));
    } else if w.preset == EARTH && !form.like.is_empty() {
        f = earth::inside(form.like);
        first = Some(if form.like.starts_with("Early") { form.like.into() } else { format!("Early {f}") });
    }
    match k.tag {
        0 if first.is_some() => first.unwrap(),
        0 => format!("Elder {f}"),
        WOOLLY => format!("Woolly {f}"),
        t => {
            let (a, b) = (WORDS[(t % 100) as usize - 1], t / 100);
            if b == 0 { format!("{a} {f}") } else { format!("{} {} {f}", WORDS[b as usize - 1], a.to_lowercase()) }
        }
    }
}

/// How well a form's favourite ground is met here, 0..1.
fn nook(w: &World, n: Nook, c: usize) -> f32 {
    let h = w.elev[c] - w.sea;
    let ok = match n {
        Nook::Any => return 0.85,
        Nook::Plain => w.height[c] < 7.0,
        Nook::Wood => w.height[c] >= 7.0,
        Nook::High => h > 1300.0,
        Nook::Coast => life::edge(w, c),
        Nook::Shelf => h > -700.0,
        Nook::Deep => h < -2600.0,
        Nook::Cold => w.temp(c) < -2.0,
    };
    if ok { 1.0 } else { 0.42 }
}
/// How well a way of life goes in a place, for something used to this climate, 0..1.
fn fit(w: &World, f: &Form, t: f32, wet: f32, c: usize) -> f32 {
    let x = (w.temp(c) - t) / 13.0;
    let y = if wet > 0.0 { ((w.cl[c][3] + 120.0) / (wet + 120.0)).ln() } else { 0.0 };
    (-0.5 * x * x - 0.35 * y * y).exp() * nook(w, f.nook, c)
}
fn suits(w: &World, k: u16, c: usize) -> f32 {
    let q = &w.kins[k as usize];
    // What is rare is spared by the plagues and hunters that follow the common.
    fit(w, forms::get(q.clade, q.form), q.t, q.wet, c) * (1.0 + 0.35 * (-q.now / 0.004).exp())
}
/// Two kinds of one clade meet: whether the one in `c` takes `nb` from the other.
pub fn ousts(w: &mut World, c: usize, nb: usize) -> bool {
    let (a, b) = (w.kin[c], w.kin[nb]);
    let known = |k: u16| (k as usize) < w.kins.len() && w.kins[k as usize].clade == w.clade[c];
    if a == b || !known(a) || !known(b) || w.polity[nb] != 0 {
        return false;
    }
    // Ranges shift over thousands of years. Next to that, the years of peoples stand still.
    if w.dt < 0.01 && !w.kin_rng.chance(0.003) {
        return false;
    }
    let (x, y) = (suits(w, a, nb), suits(w, b, nb));
    x * w.kin_rng.range(0.8, 1.25) > y * 1.05
}
/// Weight the animals of a place are drawn toward. Where people live, `kin` is not theirs.
pub fn build(w: &World, c: usize) -> Option<f32> {
    if w.polity[c] != 0 { return None }
    let k = w.kins.get(w.kin[c] as usize)?;
    (k.clade == w.clade[c] && k.clade != 0).then_some(k.mass)
}

fn word(w: &mut World, clade: u8, form: u8, real: u32, why: u8, dm: f32) -> u16 {
    let block = match why {
        how::SEA | how::LAND => 0,
        how::HIGH => 1,
        how::COLD | how::ICE => 2,
        how::HEAT => 3,
        how::DRY | how::DESERT => 4,
        how::WET => 5,
        how::BODY => 6,
        _ => 99,
    } * 6;
    let used: Vec<u16> = w.kins.iter().filter(|k| k.clade == clade && k.real == real && (real != 0 || k.form == form)).map(|k| k.tag).collect();
    if used.is_empty() {
        return 0;
    }
    if block == 12 && CLADES[clade as usize].endotherm && CLADES[clade as usize].realm == Realm::Land && real == 0 && !used.contains(&WOOLLY) {
        return WOOLLY;
    }
    let any = w.kin_rng.below(WORDS.len() - ANY);
    let rest = (0..WORDS.len() - ANY).map(|i| ANY + (any + i) % (WORDS.len() - ANY));
    // A word for its size comes first when it is much larger or smaller than what it came from.
    let size = if dm > 0.35 { 36..39 } else if dm < -0.35 { 39..42 } else { 0..0 };
    let own = if block < ANY { block..block + 6 } else { 0..0 };
    let own = if block == 36 { 0..0 } else { own };
    let list: Vec<u16> = size.chain(own).chain(rest).map(|i| i as u16 + 1).collect();
    if let Some(&t) = list.iter().find(|t| !used.contains(t)) {
        return t;
    }
    for _ in 0..60 {
        let (a, b) = (list[w.kin_rng.below(list.len())], (ANY + w.kin_rng.below(WORDS.len() - ANY)) as u16 + 1);
        if a != b && !used.contains(&(a + 100 * b)) {
            return a + 100 * b;
        }
    }
    list[0]
}

/// Least and greatest weight for a kind.
fn limits(clade: u8, form: u8, real: u32) -> (f32, f32) {
    match earth::find(real) {
        Some(n) if n.form == Some((clade, form)) => n.home.as_ref().map(|h| h.kg.log10()).map_or(forms::get(clade, form).mass, |m| (m - 0.4, m + 0.4)),
        _ => forms::get(clade, form).mass,
    }
}
/// Weight a new kind settles at: near its parent's if it lives the same way, else somewhere in what its form allows.
fn heft(w: &mut World, clade: u8, form: u8, real: u32, from: Option<f32>, why: u8, c: usize) -> f32 {
    let (lo, hi) = limits(clade, form, real);
    let m = match from {
        Some(m) => {
            // Foster's rule: on islands the large shrink and the small grow. Bergmann's: the cold favours bulk.
            let mid = 0.5 * (lo + hi);
            m + w.kin_rng.range(-0.25, 0.25)
                + match why {
                    how::SEA => (mid - m) * w.kin_rng.range(0.2, 0.9),
                    how::COLD | how::ICE => 0.2,
                    how::HEAT => -0.12,
                    _ => 0.0,
                }
        }
        None => lo + (hi - lo) * w.kin_rng.range(0.15, 0.6),
    };
    let cap = if real != 0 { hi } else { life::mass_ceiling(w, clade, c) };
    m.min(hi).min(cap).max(lo + 0.12 * (hi - lo) * w.kin_rng.f())
}

fn add(w: &mut World, parent: u16, clade: u8, form: u8, why: u8, c: usize, same_way: bool) -> u16 {
    if w.kins.len() >= MOST + 400 {
        return parent;
    }
    let real = if clade != 0 && w.kins[parent as usize].clade == clade { w.kins[parent as usize].real } else { 0 };
    let (tag, mass, t, wet);
    if clade == 0 {
        (tag, mass, t, wet) = (0, 0.0, 0.0, 0.0);
    } else {
        let f = forms::get(clade, form);
        let was = w.kins[parent as usize];
        mass = heft(w, clade, form, real, same_way.then_some(was.mass), why, c);
        tag = word(w, clade, form, real, why, if same_way { mass - was.mass } else { 0.0 });
        (t, wet) = if same_way { (was.t, was.wet) } else { (f.t, f.wet) };
    }
    let year = w.year;
    w.kins.push(Kin { parent, clade, form, how: why, tag, born: year, gone: f64::INFINITY, fate: 0, heir: 0, place: c as u32, t, wet, mass, now: 0.0, peak: 0.0, grade: 0, real });
    w.kins.len() as u16 - 1
}

fn line(w: &World, form: u8) -> Option<u16> {
    w.kins.iter().rposition(|k| k.clade == 0 && k.form == form).map(|i| i as u16)
}
/// Note when each microbe and each stage of plants first turned up.
fn date_lines(w: &mut World) {
    if w.guilds == 0 && w.flora_stage == 0 && w.stats.micro <= 0.0 && w.kins.is_empty() {
        return;
    }
    if w.kins.is_empty() {
        let k = Kin { parent: 0, clade: 0, form: plain::FIRST, how: 0, tag: 0, born: w.year, gone: f64::INFINITY, fate: 0, heir: 0, place: 0, t: 0.0, wet: 0.0, mass: 0.0, now: 0.0, peak: 0.0, grade: 0, real: 0 };
        w.kins.push(k);
    }
    for g in 0..crate::chem::GUILDS.len() {
        let has = w.guilds & (1 << g) != 0;
        let had = line(w, g as u8);
        if has && had.is_none() {
            let nested = g >= guild::ALGAE;
            if nested && line(w, plain::NESTED).is_none() {
                add(w, 0, 0, plain::NESTED, how::ROOT, 0, false);
            }
            let from = match g {
                guild::WOODROT => line(w, guild::FUNGI as u8),
                guild::NFIX => line(w, guild::CYANO as u8),
                _ if nested => line(w, plain::NESTED),
                _ => None,
            };
            add(w, from.unwrap_or(0), 0, g as u8, how::ROOT, 0, false);
        }
        if let Some(k) = had {
            let q = &mut w.kins[k as usize];
            if has { (q.gone, q.fate) = (f64::INFINITY, 0) } else if q.gone.is_infinite() { (q.gone, q.fate) = (w.year, fate::HUNGER) }
        }
    }
    for s in 0..w.flora_stage {
        if line(w, plain::PLANTS + s).is_none() {
            let from = if s == 0 { line(w, guild::ALGAE as u8) } else { line(w, plain::PLANTS + s - 1) };
            add(w, from.unwrap_or(0), 0, plain::PLANTS + s, how::ROOT, 0, false);
        }
    }
    if w.mirror_tale != 0 {
        match line(w, plain::MIRROR) {
            None => { add(w, 0, 0, plain::MIRROR, how::MIRROR, 0, false); }
            Some(k) => {
                let (over, year) = (w.mirror_tale == crate::mirror::GONE, w.year);
                let q = &mut w.kins[k as usize];
                if over && q.gone.is_infinite() { (q.gone, q.fate) = (year, fate::OUSTED) }
                if !over { (q.gone, q.fate) = (f64::INFINITY, 0) }
            }
        }
    }
}

/// The first kind of a clade that has just appeared at `c`: from whom, and how.
fn arise(w: &mut World, c: usize, clade: u8) -> u16 {
    let d = &CLADES[clade as usize];
    let common = |w: &World, test: &dyn Fn(u8) -> bool| {
        let score = |k: &Kin| if k.gone.is_infinite() { 1.0 + k.now as f64 } else { k.gone / 1e12 };
        (1..w.kins.len()).filter(|&i| w.kins[i].clade != 0 && test(w.kins[i].clade)).max_by(|&a, &b| score(&w.kins[a]).total_cmp(&score(&w.kins[b]))).map(|i| i as u16)
    };
    let (from, why) = match d.way {
        Way::Machine | Way::Grown => {
            let makers = if w.civ_clade != 0 { w.civ_clade } else { w.polities.iter().map(|p| p.clade).find(|&k| k != 0 && k != clade).unwrap_or(0) };
            let folk = peoples(w);
            // Machines are often let loose as their makers leave: then they are from whoever was last here.
            let last = |&k: &u16| { let q = &w.kins[k as usize]; if q.gone.is_infinite() { 1e12 + q.now as f64 } else { q.gone } };
            let own = if makers != 0 { folk[makers as usize] } else { folk.into_iter().filter(|&k| k != 0).max_by(|a, b| last(a).total_cmp(&last(b))).unwrap_or(0) };
            ((own != 0).then_some(own).or_else(|| common(w, &|k| k == makers)), if d.way == Way::Machine { how::BUILT } else { how::GROWN })
        }
        Way::Green => (if d.realm == Realm::Sea { line(w, guild::ALGAE as u8) } else { line(w, plain::PLANTS + w.flora_stage.max(1) - 1) }, how::WOKEN),
        Way::Mirror if d.parents.is_empty() => (line(w, plain::MIRROR), how::ROOT),
        _ if d.parents.is_empty() => (line(w, plain::NESTED), how::ROOT),
        _ => {
            let s = (w.grid.w / 256) as isize;
            let beside = (0..49isize).map(|i| w.grid.off(c, (i % 7 - 3) * s, (i / 7 - 3) * s))
                .find(|&k| d.parents.contains(&w.clade[k]) && w.kins.get(w.kin[k] as usize).is_some_and(|q| q.clade == w.clade[k]));
            (beside.map(|k| w.kin[k]).or_else(|| common(w, &|k| d.parents.contains(&k))), how::TRADE)
        }
    };
    let k = add(w, from.unwrap_or(0), clade, 0, why, c, false);
    w.kins[k as usize].t = 0.5 * (w.kins[k as usize].t + w.temp(c));
    k
}

/// The kind each clade's peoples are of, where it has any.
pub fn peoples(w: &World) -> [u16; NCLADES] {
    let mut folk = [0u16; NCLADES];
    for (i, k) in w.kins.iter().enumerate().filter(|(_, k)| k.clade != 0 && k.grade == life::SAPIENT) {
        let had = &mut folk[k.clade as usize];
        if *had == 0 || (k.gone.is_infinite(), k.now) > (w.kins[*had as usize].gone.is_infinite(), w.kins[*had as usize].now) { *had = i as u16 }
    }
    folk
}
/// Give every animal a kind that fits its clade. Other parts of the model move clades about without a thought for this one.
fn mend(w: &mut World) {
    let mut last = [0u16; NCLADES];
    let mut folk = peoples(w);
    let years = w.dt * 1e6;
    for c in 0..w.grid.n() {
        let id = w.clade[c];
        let k = w.kin[c];
        if w.polity[c] != 0 && id != 0 {
            if folk[id as usize] == 0 {
                // A people is known for the first time.
                let own = if w.kins.get(k as usize).is_some_and(|q| q.clade == id) { k } else { arise(w, c, id) };
                w.kins[own as usize].grade = life::SAPIENT;
                folk[id as usize] = own;
            }
            // Here `kin` is the wild animal that shares the place. Hunting and the plough take the largest first.
            let wild = w.kins.get(k as usize).filter(|q| k != 0 && q.clade != 0).map(|q| q.mass);
            if let Some(m) = wild {
                let sought = 10f32.powf(0.35 * m).clamp(0.2, 12.0) * (0.12 + w.worked[c]);
                if w.kin_rng.chance(1.0 - (-1.3e-4 * years * sought).exp()) { w.kin[c] = 0 }
            } else if w.worked[c] < 0.35 && w.kin_rng.chance(0.004) {
                let nb = w.grid.nb(c, w.kin_rng.below(8));
                if (w.elev[nb] < w.sea) == (w.elev[c] < w.sea) { w.kin[c] = w.kin[nb] }
            }
            continue;
        }
        if id == 0 {
            w.kin[c] = 0;
            continue;
        }
        if k != 0 && w.kins.get(k as usize).is_some_and(|q| q.clade == id) {
            continue;
        }
        let mut found = 0;
        for i in 0..8 {
            let nb = w.grid.nb(c, i);
            let q = w.kin[nb];
            if w.clade[nb] == id && q != 0 && w.kins.get(q as usize).is_some_and(|q| q.clade == id) {
                found = q;
                if w.polity[nb] == w.polity[c] {
                    break;
                }
            }
        }
        if found == 0 {
            let kept = last[id as usize];
            found = if kept != 0 && suits(w, kept, c) > 0.5 {
                kept
            } else {
                (1..w.kins.len()).filter(|&i| w.kins[i].clade == id && w.kins[i].gone.is_infinite()).max_by(|&a, &b| suits(w, a as u16, c).total_cmp(&suits(w, b as u16, c))).unwrap_or(0) as u16
            };
        }
        if found == 0 {
            found = arise(w, c, id);
        }
        last[id as usize] = found;
        w.kin[c] = found;
    }
}

/// One stretch of ground held by one kind.
struct Patch {
    kin: u16,
    area: f32,
    cells: u32,
    heart: [f32; 3],
}
/// Which patch each cell is in, counting from 1.
fn patches(w: &World) -> (Vec<u32>, Vec<Patch>) {
    let g = &w.grid;
    let far = 3 * (g.w / 256) as isize;
    let mut label = vec![0u32; g.n()];
    let mut out: Vec<Patch> = vec![];
    let mut stack = vec![];
    for start in 0..g.n() {
        let k = w.kin[start];
        if k == 0 || label[start] != 0 {
            continue;
        }
        let id = out.len() as u32 + 1;
        let mut p = Patch { kin: k, area: 0.0, cells: 0, heart: [0.0; 3] };
        label[start] = id;
        stack.push(start);
        while let Some(c) = stack.pop() {
            let a = g.area[c / g.w];
            p.area += a;
            p.cells += 1;
            let d = g.dir[c];
            (0..3).for_each(|i| p.heart[i] += d[i] * a);
            for step in [1, far] {
                for (x, y) in [(1, 0), (-1, 0), (0, 1), (0, -1), (1, 1), (-1, 1), (1, -1), (-1, -1)] {
                    let nb = g.off(c, x * step, y * step);
                    if label[nb] == 0 && w.kin[nb] == k {
                        label[nb] = id;
                        stack.push(nb);
                    }
                }
            }
        }
        p.heart = normalize(p.heart);
        out.push(p);
    }
    (label, out)
}

/// What mostly lies between two stretches of ground, for a clade.
fn between(w: &World, clade: u8, a: [f32; 3], b: [f32; 3]) -> u8 {
    let d = &CLADES[clade as usize];
    let mut n = [0u32; 6];
    for i in 1..30 {
        let f = i as f32 / 30.0;
        let c = w.grid.cell_of(normalize([0, 1, 2].map(|k| a[k] * (1.0 - f) + b[k] * f)));
        let h = w.elev[c] - w.sea;
        if d.realm == Realm::Land && h < 0.0 { n[0] += 1 }
        if d.realm != Realm::Land && h >= 0.0 { n[1] += 1 }
        if d.realm == Realm::Land && h > 2200.0 { n[2] += 2 }
        if w.ice[c] > 40.0 || (h < 0.0 && w.temp(c) < -5.0) { n[3] += 1 }
        if d.realm == Realm::Land && h >= 0.0 && w.cl[c][3] < 0.6 * d.rain_min { n[4] += 1 }
    }
    let most = (0..5).max_by_key(|&i| (n[i], 9 - i)).unwrap();
    if n[most] < 3 { how::RIVALS } else { most as u8 + how::SEA }
}

/// What a kind's last ground has come to.
fn fate_of(w: &World, k: &Kin) -> (u8, u16) {
    let c = k.place as usize;
    let d = &CLADES[k.clade as usize];
    let sea = w.elev[c] < w.sea;
    if w.polity[c] != 0 { return (fate::PEOPLE, 0) }
    if w.kin[c] != 0 { return (fate::OUSTED, w.kin[c]) }
    let why = if w.air.o2 < d.o2_min && d.way != Way::Machine { fate::AIR }
        else if d.realm == Realm::Land && sea { fate::DROWNED }
        else if d.realm == Realm::Sea && !sea { fate::STRANDED }
        else if w.ice[c] > 40.0 { fate::ICE }
        else if w.temp(c) > d.t_opt + 0.8 * d.t_range { fate::HEAT }
        else if w.temp(c) < d.t_opt - 0.8 * d.t_range { fate::COLD }
        else if !sea && w.cl[c][3] < 0.8 * d.rain_min { fate::DROUGHT }
        else if w.worked[c] > 0.2 { fate::PEOPLE }
        else { fate::HUNGER };
    (why, 0)
}

/// Count every kind, bury the dead, and let the living part.
fn census(w: &mut World) {
    let n = w.grid.n();
    let len = w.kins.len();
    let mut sum = vec![[0f32; 4]; len];
    let mut best = vec![(0f32, 0u32, 0u8); len];
    // One place of each kind, any as likely as another.
    let mut any = vec![(0u32, 0u32); len];
    let folk = peoples(w);
    for c in 0..n {
        let k = w.kin[c] as usize;
        let a = w.grid.area[c / w.grid.w];
        let own = folk[w.clade[c] as usize] as usize;
        if own != 0 && (w.polity[c] != 0 || w.clade[c] != 0 && w.kins[own].now > 0.0 && w.grade[c] == 4 && sum[own][0] == 0.0) {
            sum[own][0] += a;
            sum[own][1] += a * w.temp(c);
            sum[own][2] += a * w.cl[c][3];
            if w.pop[c] > best[own].0 { best[own] = (w.pop[c], c as u32, life::SAPIENT) }
        }
        if k == 0 || w.polity[c] != 0 && k == own {
            continue;
        }
        let s = &mut sum[k];
        s[0] += a;
        s[1] += a * w.temp(c);
        s[2] += a * w.cl[c][3];
        let b = &mut best[k];
        if w.pop[c] > b.0 { (b.0, b.1) = (w.pop[c], c as u32) }
        if w.polity[c] == 0 { b.2 = b.2.max(w.grade[c].min(5)) }
        any[k].0 += 1;
        if w.kin_rng.below(any[k].0 as usize) == 0 { any[k].1 = c as u32 }
    }
    let pace = w.evolution();
    let mut kinds = [0u32; NCLADES];
    for i in 1..len {
        if w.kins[i].clade == 0 {
            continue;
        }
        let [area, t, wet, _] = sum[i];
        if area <= 0.0 {
            if w.kins[i].gone.is_infinite() {
                let (why, heir) = fate_of(w, &w.kins[i]);
                let k = &mut w.kins[i];
                (k.gone, k.fate, k.heir, k.now) = (w.year, why, heir, 0.0);
                let k = *k;
                let last = !w.kins.iter().any(|q| q.clade == k.clade && q.form == k.form && q.gone.is_infinite());
                if last && k.peak > 0.001 {
                    let f = forms::get(k.clade, k.form);
                    let f = if w.preset == EARTH && !f.like.is_empty() { f.like } else { f.name };
                    w.event(Kind::Life, 1, Some(k.place as usize), format!("clade.{}", k.clade), format!("The last {} are gone.", earth::inside(f)));
                } else if w.preset == EARTH && k.real != 0 && k.tag == 0 && k.peak > 0.0005 {
                    let msg = format!("Gone from Earth: {}.", earth::inside(&name(w, &k)));
                    w.event(Kind::Life, 1, Some(k.place as usize), format!("clade.{}", k.clade), msg);
                }
            }
            continue;
        }
        kinds[w.kins[i].clade as usize] += 1;
        let drift = w.kin_rng.range(-0.05, 0.055) * pace;
        let cap = if w.kins[i].real != 0 { 9.0 } else { life::mass_ceiling(w, w.kins[i].clade, best[i].1 as usize) };
        let k = &mut w.kins[i];
        let (lo, hi) = limits(k.clade, k.form, k.real);
        (k.gone, k.fate, k.now, k.place) = (f64::INFINITY, 0, area, best[i].1);
        k.peak = k.peak.max(area);
        k.grade = k.grade.max(best[i].2);
        k.t += (t / area - k.t) * 0.12 * pace;
        if k.wet > 0.0 { k.wet += (wet / area - k.wet) * 0.12 * pace }
        k.mass = (k.mass + drift).min(hi).min(cap).max(lo);
    }
    if pace < 0.02 {
        return;
    }
    let (label, list) = patches(w);
    // Four steps go by between one census and the next.
    let myr = 4.0 * w.dt * w.p[P::Mutation];
    let mut main = vec![0usize; len];
    for (i, p) in list.iter().enumerate() {
        let m = &mut main[p.kin as usize];
        if *m == 0 || list[*m - 1].area < p.area { *m = i + 1 }
    }
    for i in 1..len {
        let k = w.kins[i];
        if k.clade == 0 || k.now <= 0.0 {
            continue;
        }
        let d = &CLADES[k.clade as usize];
        let room = 4.0 + 55.0 * w.stats.clades[k.clade as usize].max(0.0).sqrt();
        let brake = (1.0 - kinds[k.clade as usize] as f32 / room).max(0.0);
        let reach = match d.dispersal { Dispersal::Levy => 0.45, Dispersal::Diffuse => 0.7, Dispersal::Walk => 1.0, Dispersal::Eden => 1.2 };
        // Apart for long enough, two halves of a kind can no longer breed.
        if w.kin_rng.chance(1.0 - (-0.11 * myr * reach * brake).exp()) {
            let home = &list[main[i] - 1];
            let apart: Vec<usize> = (0..list.len()).filter(|&j| list[j].kin as usize == i && j + 1 != main[i] && list[j].cells >= 5 && list[j].area > (0.05 * k.now).max(1.2e-4)).collect();
            if !apart.is_empty() {
                let j = apart[w.kin_rng.below(apart.len())];
                let why = between(w, k.clade, home.heart, list[j].heart);
                let cells: Vec<usize> = (0..n).filter(|&c| label[c] == j as u32 + 1).collect();
                part(w, i as u16, k.form, why, &cells);
                kinds[k.clade as usize] += 1;
                continue;
            }
        }
        let c = any[i].1 as usize;
        if any[i].0 < 14 || w.polity[c] != 0 {
            continue;
        }
        // A living nobody is making yet draws somebody to it, most of all when a clade is young or has just been thinned out.
        if w.kin_rng.chance(1.0 - (-0.08 * myr * brake * (1.0 + 2.0 * (-(kinds[k.clade as usize] as f32) / 4.0).exp())).exp()) {
            let own = fit(w, forms::get(k.clade, k.form), k.t, k.wet, c).max(0.05);
            let mut pick = (0.55, None);
            for (j, f) in FORMS[forms::of(k.clade)].iter().enumerate() {
                if j as u8 == k.form || !f.from.contains(&k.form) {
                    continue;
                }
                let held = w.kins.iter().filter(|q| q.clade == k.clade && q.form == j as u8 && q.gone.is_infinite()).count() as f32;
                let s = fit(w, f, f.t, f.wet, c) / own / (1.0 + 1.6 * held) * w.kin_rng.range(0.5, 1.5);
                if s > pick.0 { pick = (s, Some(j as u8)) }
            }
            if let Some(form) = pick.1 {
                let f = forms::get(k.clade, form);
                let r = w.kin_rng.range(0.08, 0.3);
                let cells: Vec<usize> = w.grid.disc(c, r).into_iter().map(|x| x.0)
                    .filter(|&q| w.kin[q] as usize == i && w.polity[q] == 0 && fit(w, f, f.t, f.wet, q) > 0.7 * fit(w, forms::get(k.clade, k.form), k.t, k.wet, q)).collect();
                if cells.len() >= 4 {
                    let first = !w.kins.iter().any(|q| q.clade == k.clade && q.form == form);
                    part(w, i as u16, form, how::TRADE, &cells);
                    kinds[k.clade as usize] += 1;
                    if first {
                        let of = life::called(w.preset == EARTH, k.clade).0;
                        w.event(Kind::Life, 1, Some(c), format!("clade.{}", k.clade), format!("A new order of {of}: the {}. {}.", f.name, f.blurb));
                    }
                    continue;
                }
            }
        }
        // One end of a wide range lives in another climate, and is shaped by it.
        if w.kin_rng.chance(1.0 - (-0.07 * myr * brake).exp()) {
            let (dt, dw) = (w.temp(c) - k.t, if k.wet > 0.0 { ((w.cl[c][3] + 120.0) / (k.wet + 120.0)).ln() } else { 0.0 });
            let (why, odd): (u8, Box<dyn Fn(&World, usize) -> bool>) = if dt < -6.5 {
                (how::COLD, Box::new(move |w, q| w.temp(q) < k.t - 5.0))
            } else if dt > 6.5 {
                (how::HEAT, Box::new(move |w, q| w.temp(q) > k.t + 5.0))
            } else if dw < -0.6 {
                (how::DRY, Box::new(move |w, q| w.cl[q][3] < 0.65 * k.wet))
            } else if dw > 0.6 {
                (how::WET, Box::new(move |w, q| w.cl[q][3] > 1.5 * k.wet))
            } else if w.elev[c] - w.sea > 1700.0 {
                (how::HIGH, Box::new(|w, q| w.elev[q] - w.sea > 1100.0))
            } else {
                continue;
            };
            let r = w.kin_rng.range(0.1, 0.35);
            let cells: Vec<usize> = w.grid.disc(c, r).into_iter().map(|x| x.0).filter(|&q| w.kin[q] as usize == i && w.polity[q] == 0 && odd(w, q)).collect();
            if cells.len() >= 4 {
                part(w, i as u16, k.form, why, &cells);
                kinds[k.clade as usize] += 1;
            }
        }
    }
    if w.kins.len() > MOST {
        forget(w);
    }
}

/// Make these cells of a kind into a kind of their own.
fn part(w: &mut World, from: u16, form: u8, why: u8, cells: &[usize]) -> u16 {
    let old = w.kins[from as usize];
    let c = cells[w.kin_rng.below(cells.len())];
    let k = add(w, from, old.clade, form, why, c, form == old.form);
    if k == from {
        return k;
    }
    let (mut area, mut t, mut wet) = (0.0, 0.0, 0.0);
    for &q in cells {
        w.kin[q] = k;
        let a = w.grid.area[q / w.grid.w];
        area += a;
        t += a * w.temp(q);
        wet += a * w.cl[q][3];
    }
    let q = &mut w.kins[k as usize];
    q.t += 0.6 * (t / area - q.t);
    if q.wet > 0.0 { q.wet += 0.6 * (wet / area - q.wet) }
    (q.now, q.peak, q.grade) = (area, area, w.grade[c]);
    k
}

/// Drop the least of the long dead that left nobody behind, and count the rest again.
fn forget(w: &mut World) {
    let len = w.kins.len();
    let mut parent = vec![false; len];
    w.kins.iter().skip(1).for_each(|k| parent[k.parent as usize] = true);
    let mut dead: Vec<usize> = (1..len).filter(|&i| w.kins[i].gone.is_finite() && !parent[i]).collect();
    dead.sort_by(|&a, &b| w.kins[a].peak.total_cmp(&w.kins[b].peak));
    dead.truncate(len - MOST * 4 / 5);
    let mut keep = vec![true; len];
    dead.iter().for_each(|&i| keep[i] = false);
    let mut to = vec![0u16; len];
    let mut next = 0;
    for i in 0..len {
        if keep[i] {
            to[i] = next;
            next += 1;
        }
    }
    let mut i = 0;
    w.kins.retain(|_| { i += 1; keep[i - 1] });
    for k in &mut w.kins {
        k.parent = to[k.parent as usize];
        k.heir = to[k.heir as usize];
    }
    w.kin.iter_mut().for_each(|k| *k = to[*k as usize]);
}

pub fn step(w: &mut World) {
    date_lines(w);
    if w.kins.is_empty() {
        return;
    }
    mend(w);
    if w.tick % if w.evolution() < 0.02 { 12 } else { 4 } == 0 {
        census(w);
    }
}

/// Ages in millions of years, for worlds that begin with their history behind them.
const LINES: [(u8, f64); 13] = [
    (plain::FIRST, 4000.0), (guild::METHANOGEN as u8, 3500.0), (guild::PHOTOFERRO as u8, 3400.0), (guild::SULPHATE as u8, 3400.0), (guild::CYANO as u8, 2900.0),
    (guild::NFIX as u8, 2600.0), (plain::NESTED, 1800.0), (guild::ALGAE as u8, 1600.0), (guild::FUNGI as u8, 1000.0), (plain::PLANTS, 470.0),
    (plain::PLANTS + 1, 400.0), (plain::PLANTS + 2, 365.0), (guild::WOODROT as u8, 295.0),
];
/// Clade, age, and the clade and form it came from.
const CLASSES: [(u8, f64, u8, u8); 17] = [
    (1, 650.0, 0, 0), (2, 600.0, 1, 0), (3, 530.0, 1, 0), (4, 520.0, 3, 0), (5, 500.0, 3, 0), (6, 420.0, 3, 0), (19, 385.0, 4, 4), (7, 370.0, 4, 4),
    (8, 400.0, 6, 0), (9, 318.0, 7, 0), (17, 260.0, 6, 0), (15, 248.0, 9, 0), (11, 205.0, 9, 8), (10, 155.0, 9, 5), (12, 150.0, 6, 0), (16, 62.0, 10, 6), (14, 50.0, 11, 9),
];
/// Write the past of a world that starts in the middle, so that its living things have ancestors. A new world may be
/// arranged to suit them. One from an old save is left as it was.
pub fn stock(w: &mut World, new: bool) {
    w.kins.clear();
    w.kin.fill(0);
    let now = w.year;
    let scale = (now / 4.54e9).min(1.0) * 1e6;
    let mut rng = Rng::new(w.seed ^ 0x6b69_6e73);
    w.kin_rng = rng.clone();
    date_lines(w);
    for k in &mut w.kins {
        let age = LINES.iter().find(|l| l.0 == k.form).map_or(135.0, |l| l.1);
        k.born = now - age * scale;
    }
    let peopled = w.clade.iter().any(|&c| c != 0);
    if !peopled || w.stats.fauna <= 0.0 && w.pop.iter().all(|&p| p <= 0.0) {
        return;
    }
    // Only what lives here, and what that came from.
    let mut known = [false; NCLADES];
    w.clade.iter().for_each(|&c| known[c as usize] = true);
    for (id, _, from, _) in CLASSES.iter().rev() {
        known[*from as usize] |= known[*id as usize];
    }
    if w.preset == EARTH {
        real_animals(w, &mut rng, new);
        w.kin_rng = rng;
        settle_in(w, new);
        return;
    }
    let mut firsts = [[0u16; 24]; NCLADES];
    let bury = |k: &mut Kin, after: f64, rng: &mut Rng| {
        k.gone = after + (now - after) * rng.range(0.15, 0.9) as f64;
        k.fate = fate::LONG_AGO;
    };
    for (id, age, from, form) in CLASSES.into_iter().filter(|c| known[c.0 as usize]) {
        let parent = if from == 0 { line(w, plain::NESTED).unwrap_or(0) } else { firsts[from as usize][form as usize] };
        for (j, f) in FORMS[forms::of(id)].iter().enumerate() {
            // Later forms spring from earlier ones, so that a table read in order finds every parent already there.
            let p = f.from.iter().map(|&q| firsts[id as usize][q as usize]).find(|&q| q != 0).unwrap_or(parent);
            let k = add(w, p, id, j as u8, if j == 0 && from == 0 { how::ROOT } else { how::TRADE }, 0, false);
            firsts[id as usize][j] = k;
            let since = now - w.kins[p as usize].born;
            let born = if j == 0 { (now - age * scale).max(w.kins[p as usize].born + 1e6) } else { now - since * rng.range(0.42, 0.88) as f64 };
            w.kins[k as usize].born = born;
        }
    }
    // Who lives where: whoever is best at it, with a helping of regional luck.
    for c in 0..w.grid.n() {
        let id = w.clade[c];
        if id == 0 {
            continue;
        }
        let d = w.grid.dir[c];
        let thinks = w.grade[c] == life::SAPIENT;
        let mut best = (0.0, 0);
        for (j, f) in FORMS[forms::of(id)].iter().enumerate() {
            let k = firsts[id as usize][j];
            // Hands first.
            let head = if thinks && f.name == "Graspers" { 50.0 } else { 1.0 };
            let s = fit(w, f, f.t, f.wet, c) * head * (1.0 + 0.9 * crate::rng::fbm(d, 3.0, 3, w.seed as u32 ^ (k as u32 * 7919)));
            if s > best.0 { best = (s, k) }
        }
        w.kin[c] = best.1.max(firsts[id as usize][0]);
    }
    // Kinds within each form, most of them lately parted.
    for round in 0..3 {
        let (label, list) = patches(w);
        let len = w.kins.len();
        for i in 1..len {
            let own: Vec<usize> = (0..list.len()).filter(|&j| list[j].kin as usize == i && list[j].cells >= 14).collect();
            let Some(&home) = own.iter().max_by(|&&a, &&b| list[a].area.total_cmp(&list[b].area)) else { continue };
            for &j in &own {
                if j == home || !rng.chance(if list[j].cells > 60 { 0.6 } else { 0.25 }) {
                    continue;
                }
                let k = w.kins[i];
                let cells: Vec<usize> = (0..w.grid.n()).filter(|&c| label[c] == j as u32 + 1).collect();
                let why = between(w, k.clade, list[home].heart, list[j].heart);
                let to = part(w, i as u16, k.form, why, &cells);
                w.kins[to as usize].born = now - (now - k.born) * rng.range(0.03, 0.55) as f64;
            }
            // And here and there an end that went its own way in the heat or the cold.
            let k = w.kins[i];
            if round > 0 && k.clade != 0 && rng.chance(0.4) {
                let spots: Vec<usize> = (0..w.grid.n()).filter(|&c| w.kin[c] as usize == i).collect();
                if spots.len() > 60 {
                    let c = spots[rng.below(spots.len())];
                    let mean = spots.iter().map(|&q| w.temp(q)).sum::<f32>() / spots.len() as f32;
                    let cold = w.temp(c) < mean;
                    let cells: Vec<usize> = spots.into_iter().filter(|&q| (w.temp(q) < mean) == cold && w.grid.disc_distance(q, c) < 0.22 && w.polity[q] == 0).collect();
                    if cells.len() > 12 {
                        let to = part(w, i as u16, k.form, if cold { how::COLD } else { how::HEAT }, &cells);
                        w.kins[to as usize].born = now - (now - k.born) * rng.range(0.02, 0.4) as f64;
                    }
                }
            }
        }
    }
    // Branches that ended: every form with a past has a few.
    for i in 1..w.kins.len() {
        let k = w.kins[i];
        if k.clade == 0 || k.how != how::TRADE && k.how != how::ROOT {
            continue;
        }
        for _ in 0..1 + rng.below(3) {
            // Dry and wet are nothing to a fish.
            let why = [how::SEA, how::COLD, how::HEAT, how::BODY, how::RIVALS, how::DRY, how::WET][rng.below(if CLADES[k.clade as usize].realm == Realm::Land { 7 } else { 5 })];
            let to = add(w, i as u16, k.clade, k.form, why, 0, true);
            let q = &mut w.kins[to as usize];
            q.born = now - (now - k.born) * rng.range(0.25, 0.95) as f64;
            bury(q, q.born, &mut rng);
            q.peak = rng.range(0.0005, 0.01);
        }
    }
    let mut held = vec![false; w.kins.len()];
    w.kin.iter().for_each(|&k| held[k as usize] = true);
    for i in (1..w.kins.len()).rev() {
        if w.kins[i].clade == 0 || held[i] || w.kins[i].gone.is_finite() {
            continue;
        }
        // It lasted at least until its last child parted from it.
        let after = w.kins.iter().filter(|q| q.parent as usize == i).map(|q| q.born).fold(w.kins[i].born, f64::max);
        bury(&mut w.kins[i], after, &mut rng);
        w.kins[i].peak = rng.range(0.001, 0.02);
    }
    w.kin_rng = rng;
    settle_in(w, new);
}

/// Count the kinds of a world that has just been stocked, and give the animals bodies to match.
fn settle_in(w: &mut World, new: bool) {
    for (c, &k) in w.kin.iter().enumerate() {
        let q = &mut w.kins[k as usize];
        if w.polity[c] == 0 { q.grade = q.grade.max(w.grade[c].min(5)) }
        if q.place == 0 || w.pop[c] > w.pop[q.place as usize] { q.place = c as u32 }
        if k != 0 { q.now += w.grid.area[c / w.grid.w] }
    }
    let folk = peoples(w);
    for c in 0..w.grid.n() {
        let own = folk[w.clade[c] as usize] as usize;
        if own != 0 && w.polity[c] != 0 { (w.kins[own].now, w.kins[own].place) = (w.kins[own].now + w.grid.area[c / w.grid.w], c as u32) }
    }
    for k in w.kins.iter_mut().filter(|k| k.gone.is_infinite()) {
        k.peak = k.peak.max(k.now);
    }
    // Bodies to match.
    for c in 0..if new { w.grid.n() } else { 0 } {
        let own = folk[w.clade[c] as usize] as usize;
        if let Some(m) = if w.polity[c] != 0 && own != 0 { Some(w.kins[own].mass) } else { build(w, c) } {
            let id = w.clade[c];
            w.mass[c] = m.clamp(CLADES[id as usize].mass0 - 1.0, life::mass_ceiling(w, id, c));
        }
    }
}

/// Earth as it was twelve thousand years ago: real animals where they lived, on the branches they grew from.
fn real_animals(w: &mut World, rng: &mut Rng, new: bool) {
    let now = w.year;
    let all = earth::nodes();
    // The kind that stands for each branch: the stem of a form, or an animal.
    let mut kin = vec![0u16; all.len()];
    let mut homes: Vec<Vec<(u16, &earth::Home, bool)>> = (0..NCLADES).map(|_| vec![]).collect();
    let nested = line(w, plain::NESTED).unwrap_or(0);
    for (i, n) in all.iter().enumerate() {
        kin[i] = if i == 0 { nested } else { kin[n.parent] };
        let Some((clade, form)) = n.form else { continue };
        if !life::commonplace(clade as usize) || !n.heads && n.home.is_none() {
            continue;
        }
        let k = add(w, kin[i], clade, form, if kin[i] == nested { how::ROOT } else { how::TRADE }, 0, false);
        let q = &mut w.kins[k as usize];
        (q.born, q.tag, q.real) = (now - n.from * 1e6, 0, 0);
        if let Some(h) = &n.home {
            (q.real, q.mass, q.t, q.wet) = (earth::mark(n.name), h.kg.log10(), h.t, h.wet);
            homes[clade as usize].push((k, h, n.name == "Humans"));
            if n.name == "Humans" { q.grade = life::SAPIENT }
        } else {
            (q.gone, q.fate) = (now - n.to * 1e6, fate::LONG_AGO);
        }
        kin[i] = k;
    }
    // A stem ends where the last of its branches begins.
    for i in 1..w.kins.len() {
        let k = w.kins[i];
        if k.clade != 0 && k.real == 0 {
            let last = w.kins.iter().filter(|q| q.parent as usize == i).map(|q| q.born).fold(k.born, f64::max);
            if k.gone >= now { w.kins[i].gone = last.max(k.born + 1e5) }
            w.kins[i].peak = 0.01;
        }
    }
    for c in 0..w.grid.n() {
        let list = &homes[w.clade[c] as usize];
        if list.is_empty() {
            continue;
        }
        let d = w.grid.dir[c];
        let mut best = (0.0, 0);
        for &(k, h, human) in list {
            if human {
                continue;
            }
            let q = &w.kins[k as usize];
            // At home within some two thousand kilometres of where it is marked, and rarer the farther off.
            let near = h.places.iter().map(|&p| crate::grid::dot(p, d)).fold(-1.0, f32::max).clamp(-1.0, 1.0).acos();
            let luck = 1.0 + 0.5 * crate::rng::fbm(d, 5.0, 3, k as u32 * 7919);
            let s = fit(w, forms::get(q.clade, q.form), h.t, h.wet, c).max(0.02) * luck * ((-(near / 0.3).powi(2)).exp() + 1e-3 / (1.0 + 4.0 * near).powi(3));
            if s > best.0 { best = (s, k) }
        }
        w.kin[c] = best.1;
    }
    // One place holds one animal here, so some are crowded out of every spot. Each of those gets a corner of its own home.
    let mut held = vec![0u32; w.kins.len()];
    w.kin.iter().for_each(|&k| held[k as usize] += 1);
    let wise = w.best_grade;
    for (clade, list) in homes.iter().enumerate() {
        for &(k, h, human) in list {
            if human || held[k as usize] >= 6 {
                continue;
            }
            for &p in &h.places {
                let c = w.grid.cell_of(p);
                // Farther afield, and in less good ground, for those who live at the edge of what this rough a map can feed.
                let mut near = vec![];
                for (reach, good) in [(0.11, 0.2), (0.2, 0.15), (0.36, 0.12), (0.5, 0.03)] {
                    near = w.grid.disc(c, reach).into_iter().filter(|&(q, _)| w.polity[q] == 0 && held[w.kin[q] as usize] > 4 && (new && life::suitability(w, clade as u8, q) > good || w.clade[q] as usize == clade)).collect();
                    if near.len() > 3 { break }
                }
                near.sort_by(|a, b| b.1.total_cmp(&a.1));
                for (q, _) in near.into_iter().take(6 + rng.below(9)) {
                    if held[w.kin[q] as usize] <= 4 {
                        continue;
                    }
                    held[w.kin[q] as usize] -= 1;
                    held[k as usize] += 1;
                    w.kin[q] = k;
                    if new { (w.clade[q], w.pop[q], w.grade[q]) = (clade as u8, 0.6, wise[clade].clamp(1, 4)) }
                }
            }
            if held[k as usize] == 0 {
                // No ground for it on this map: gone before the game began.
                let q = &mut w.kins[k as usize];
                (q.gone, q.fate) = (now, fate::HUNGER);
            }
        }
    }
}

/// Whether a kind read from a file, the `i`th of its list, can be trusted.
pub fn sound(k: &Kin, i: usize, cells: usize) -> bool {
    let form = if k.clade == 0 { k.form <= plain::FIRST && (k.form < plain::PLANTS + 4 || k.form >= plain::NESTED) && k.form != 8 } else { (k.clade as usize) < NCLADES && (k.form as usize) < forms::of(k.clade).len() };
    let word = |t: u16| (1..=WORDS.len() as u16).contains(&t);
    let tag = k.tag == 0 || k.tag == WOOLLY || word(k.tag % 100) && (k.tag < 100 || word(k.tag / 100));
    form && tag && ((k.parent as usize) < i || i == 0 && k.parent == 0) && (k.place as usize) < cells
}

/// The kinds alive now, of animals and of what was made.
pub fn living(w: &World) -> usize {
    w.kins.iter().filter(|k| k.clade != 0 && k.gone.is_infinite()).count()
}
