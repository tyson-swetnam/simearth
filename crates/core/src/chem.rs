//! Ocean–atmosphere–crust geochemistry.
//!
//! A box model in moles, in the lineage of GEOCARB and COPSE: carbon, alkalinity,
//! calcium, phosphate, nitrate, sulphate, iron and oxygen, exchanging with the
//! rock reservoirs. Weathering is not a global constant; it is summed over the
//! map from each cell's rock type, runoff, temperature and living cover.
//! Rate constants are present-day Earth fluxes in mol per million years.

use crate::climate::qsat;
use crate::params::P;
use crate::world::{Kind, World};

/// Moles of gas per bar of partial pressure over an Earth-sized planet.
pub const MOL_PER_BAR: f64 = 1.78e20;
const O2_NOW: f64 = 0.21 * MOL_PER_BAR;
const CORG_NOW: f64 = 1.25e21;
const CCARB_NOW: f64 = 5.0e21;
const SO4_NOW: f64 = 4.0e19;
const CA_NOW: f64 = 1.4e19;
const PO4_NOW: f64 = 3.1e15;
const NO3_NOW: f64 = 4.35e16;
/// Kilograms of sea water per metre of globally spread ocean.
const KG_PER_M: f64 = 5.1e14 * 1027.0;

const F_DEGAS: f64 = 6.65e18;
const F_CARBW: f64 = 13.35e18;
const F_ORG_DEGAS: f64 = 1.25e18;
const F_OXIDW: f64 = 7.75e18;
const F_MOCB: f64 = 4.5e18;
const F_LOCB: f64 = 4.5e18;
const F_PHOS: f64 = 4.35e16;
const F_PYR: f64 = 0.53e18;
const F_GYP: f64 = 1.0e18;
/// Stoichiometric solubility product of gypsum in sea water, (mol/kg)²; today's ocean sits near a fifth of it.
const GYPSUM_KSP: f64 = 1.4e-3;

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
#[repr(u8)]
pub enum Rock {
    Basalt = 0,
    Granite = 1,
    Carbonate = 2,
    Shale = 3,
    Iron = 4,
}
pub const ROCKS: [(&str, [u8; 3]); 5] = [
    ("Basalt", [70, 74, 82]),
    ("Granite", [196, 152, 140]),
    ("Limestone", [222, 214, 186]),
    ("Shale & sandstone", [160, 128, 92]),
    ("Banded iron", [150, 52, 36]),
];
/// Relative silicate and carbonate weathering of each rock.
const LITH: [(f32, f32); 5] = [(1.9, 0.0), (1.0, 0.0), (0.15, 9.0), (0.8, 0.8), (0.4, 0.0)];

/// Microbial (and fungal) ways of making a living, in the order they can appear.
pub const GUILDS: [(&str, &str); 8] = [
    ("Methanogens", "live on hydrogen and CO₂, breathing out methane"),
    ("Photoferrotrophs", "harvest light using dissolved iron, laying down rust"),
    ("Cyanobacteria", "split water with sunlight and release oxygen"),
    ("Nitrogen fixers", "turn inert N₂ into food for the whole sea"),
    ("Sulphate reducers", "breathe sulphate and bury pyrite where oxygen is scarce"),
    ("Algae", "carry captured cyanobacteria as chloroplasts"),
    ("Fungi", "dissolve rock for nutrients and digest the dead"),
    ("Wood-rot fungi", "can finally digest lignin; coal swamps dwindle"),
];
pub mod guild {
    pub const METHANOGEN: usize = 0;
    pub const PHOTOFERRO: usize = 1;
    pub const CYANO: usize = 2;
    pub const NFIX: usize = 3;
    pub const SULPHATE: usize = 4;
    pub const ALGAE: usize = 5;
    pub const FUNGI: usize = 6;
    pub const WOODROT: usize = 7;
}

/// Reservoirs in moles; diagnostics after them.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Chem {
    /// Dissolved inorganic carbon and alkalinity in the sea.
    pub dic: f64,
    pub alk: f64,
    pub ca: f64,
    pub po4: f64,
    pub no3: f64,
    pub so4: f64,
    pub fe: f64,
    /// Organic carbon, carbonate, pyrite and gypsum in rock.
    pub corg: f64,
    pub ccarb: f64,
    pub pyr: f64,
    pub gyp: f64,
    // Diagnostics
    pub ph: f64,
    pub omega: f64,
    pub anoxia: f64,
    /// Marine new production relative to the modern ocean.
    pub newp: f64,
    /// Last fluxes, mol/Myr: silicate weathering, carbonate weathering, degassing,
    /// carbonate burial, marine and land organic burial, oxidative weathering,
    /// iron oxidised.
    pub flux: [f64; 8],
}

impl Chem {
    pub const N: usize = 23;
    pub fn modern() -> Chem {
        Chem {
            dic: 3.05e18, alk: 3.25e18, ca: CA_NOW, po4: PO4_NOW, no3: NO3_NOW, so4: SO4_NOW, fe: 0.0,
            corg: CORG_NOW, ccarb: CCARB_NOW, pyr: 1.8e20, gyp: 2.0e20,
            ph: 8.1, omega: 4.5, anoxia: 0.14, newp: 1.0, flux: [0.0; 8],
        }
    }
    /// A sea fresh from the sky: acid, iron-rich, nothing yet buried.
    pub fn young() -> Chem {
        Chem {
            dic: 1.0e18, alk: 1.0e17, ca: 1.3e19, po4: 4.0e14, no3: 2.0e14, so4: 5.0e16, fe: 4.0e18,
            corg: 2.0e20, ccarb: 3.6e21, pyr: 1.0e20, gyp: 1.0e18,
            ph: 6.0, omega: 0.0, anoxia: 1.0, newp: 0.1, flux: [0.0; 8],
        }
    }
    pub fn to_array(&self) -> [f64; Self::N] {
        let mut a = [0.0; Self::N];
        let head = [self.dic, self.alk, self.ca, self.po4, self.no3, self.so4, self.fe, self.corg,
            self.ccarb, self.pyr, self.gyp, self.ph, self.omega, self.anoxia, self.newp];
        a[..15].copy_from_slice(&head);
        a[15..].copy_from_slice(&self.flux);
        a
    }
    pub fn from_array(a: &[f64; Self::N]) -> Chem {
        Chem {
            dic: a[0], alk: a[1], ca: a[2], po4: a[3], no3: a[4], so4: a[5], fe: a[6], corg: a[7],
            ccarb: a[8], pyr: a[9], gyp: a[10], ph: a[11], omega: a[12], anoxia: a[13], newp: a[14],
            flux: a[15..].try_into().unwrap(),
        }
    }
}

/// Equilibrium state of sea water.
#[derive(Clone, Copy, Debug)]
pub struct Carbonate {
    pub ph: f64,
    /// Bar.
    pub pco2: f64,
    pub omega: f64,
}

/// K0, K1, K2, KB, total borate, KW at salinity 35.
fn constants(t: f64) -> (f64, f64, f64, f64, f64, f64) {
    let tk = t.clamp(0.0, 45.0) + 273.15;
    let s: f64 = 35.0;
    let k0 = (-60.2409 + 93.4517 * (100.0 / tk) + 23.3585 * (tk / 100.0).ln()
        + s * (0.023517 - 0.023656 * (tk / 100.0) + 0.0047036 * (tk / 100.0).powi(2))).exp();
    let k1 = 10f64.powf(-(3633.86 / tk - 61.2172 + 9.6777 * tk.ln() - 0.011555 * s + 0.0001152 * s * s));
    let k2 = 10f64.powf(-(471.78 / tk + 25.929 - 3.16967 * tk.ln() - 0.01781 * s + 0.0001122 * s * s));
    let (kb, bt) = (2.5e-9, 4.16e-4);
    let kw = 10f64.powf(-13.22 - 0.042 * (25.0 - (tk - 273.15)));
    (k0, k1, k2, kb, bt, kw)
}

/// Solve the carbonate system from DIC and alkalinity (mol/kg), calcium (mol/kg)
/// and temperature (°C) at salinity 35. K0 after Weiss (1974); K1 and K2 after
/// Lueker et al. (2000); borate after Dickson (1990) at 25 °C.
pub fn carbonate(dic: f64, alk: f64, ca: f64, t: f64) -> Carbonate {
    let (k0, k1, k2, kb, bt, kw) = constants(t);
    // Alkalinity implied by a pH rises monotonically with pH, so bisect.
    let (mut lo, mut hi) = (2.0f64, 12.0f64);
    for _ in 0..42 {
        let ph = 0.5 * (lo + hi);
        let h = 10f64.powf(-ph);
        let d = h * h + k1 * h + k1 * k2;
        let a = dic * (k1 * h + 2.0 * k1 * k2) / d + bt * kb / (kb + h) + kw / h - h;
        if a > alk { hi = ph } else { lo = ph }
    }
    let ph = 0.5 * (lo + hi);
    let h = 10f64.powf(-ph);
    let d = h * h + k1 * h + k1 * k2;
    let co2 = dic * h * h / d;
    let co3 = dic * k1 * k2 / d;
    Carbonate { ph, pco2: co2 / k0 * 1.013, omega: ca * co3 / 4.3e-7 }
}

/// Share a total carbon inventory (mol) between `kg` of sea water of the given
/// alkalinity and the air above it, at equilibrium. Returns the state and the
/// moles left in the air. Works from a trace atmosphere to one of many bars,
/// because pH is found for both reservoirs at once.
pub fn partition(total: f64, alk_mol: f64, ca: f64, kg: f64, t: f64) -> (Carbonate, f64) {
    let (k0, k1, k2, kb, bt, kw) = constants(t);
    let alk = alk_mol / kg;
    let (mut lo, mut hi) = (2.0f64, 12.0f64);
    let split = |ph: f64| {
        let h = 10f64.powf(-ph);
        let ac = (alk - bt * kb / (kb + h) - kw / h + h).max(0.0);
        // Speciation written in terms of carbonate alkalinity.
        let co2 = ac * h * h / (k1 * h + 2.0 * k1 * k2);
        let co3 = ac * k2 / (h + 2.0 * k2);
        let dic = co2 + ac - co3;
        (dic * kg, co2 / k0 * 1.013 * MOL_PER_BAR, co3)
    };
    for _ in 0..34 {
        let ph = 0.5 * (lo + hi);
        let (dic, atm, _) = split(ph);
        // More acid water holds less carbon as alkalinity but far more as gas.
        if dic + atm > total { lo = ph } else { hi = ph }
    }
    let ph = 0.5 * (lo + hi);
    let (_, atm, co3) = split(ph);
    let atm = atm.min(total);
    (Carbonate { ph, pco2: atm / MOL_PER_BAR, omega: ca * co3 / 4.3e-7 }, atm)
}

/// Actual evapotranspiration (mm/yr) from rain and potential evaporation: the
/// Budyko balance in Choudhury's form.
pub fn budyko(rain: f32, pet: f32) -> f32 {
    if rain < 1.0 || pet < 1.0 {
        return 0.0;
    }
    let n = 2.0f32;
    rain * pet / (rain.powf(n) + pet.powf(n)).powf(1.0 / n)
}

/// Priestley–Taylor potential evaporation, mm/yr.
pub fn pet(t: f32, sun: f32) -> f32 {
    let es = qsat(t) / 10.0;
    let s = 4098.0 * es / (t + 237.3).max(20.0).powi(2);
    let rn = (0.62 * sun - 45.0).max(4.0);
    1.26 * s / (s + 0.066) * rn * 12.9
}

/// Mean of the raw silicate rate over Earth's land, so maps can show multiples of it.
const LAND_MEAN: f32 = (SIL_REF / 0.29) as f32;
/// Map-wide weathering relative to modern Earth: (silicate, carbonate).
pub fn weathering(w: &mut World) -> (f64, f64) {
    let (mut sil, mut carb) = (0f64, 0f64);
    let uptake = w.p[P::Co2Uptake];
    // Carbonic acid does the work, so weathering starves as CO₂ runs out.
    let x = (w.air.co2 / 0.00028).clamp(1e-4, 1e5);
    let acid = x.powf(0.12) * x / (x + 0.25) * 1.25;
    for c in 0..w.grid.n() {
        let j = c / w.grid.w;
        let t = w.temp(c);
        if w.elev[c] < w.sea || w.ice[c] > 40.0 || t < -5.0 || t > 150.0 {
            w.weath[c] = 0.0;
            continue;
        }
        let rain = w.cl[c][3];
        let runoff = (rain - budyko(rain, pet(t, w.sunlight(c)))).max(0.0);
        // Arrhenius, about 60 kJ/mol for silicates.
        let arr = (-7216.0 * (1.0 / (t + 273.15) - 1.0 / 288.15)).exp();
        // Roots and hyphae pump acid into soil; steep ground keeps rock fresh.
        let life = 1.0 + uptake * (2.2 * w.flora[c] + 1.8 * w.fungi[c]);
        let bare = life / (1.0 + 0.15 * life);
        let relief = 0.75 + ((w.elev[c] - w.sea) / 2500.0).clamp(0.0, 1.0);
        let q = (runoff / 300.0).powf(0.65) * relief;
        let (ls, lc) = LITH[w.rock[c].min(4) as usize];
        let a = w.grid.area[j];
        let ws = ls * q * arr.min(12.0) * bare * acid;
        w.weath[c] = ws / LAND_MEAN;
        sil += (a * ws) as f64;
        // Calcite dissolves readily, and better in the cold.
        carb += (a * lc * q * (1.0 - 0.012 * (t - 14.0)).clamp(0.3, 1.5) * bare * acid) as f64;
    }
    // Fresh rock is only exposed so fast: weathering saturates at the supply limit.
    let cap = |x: f64, most: f64| x * (1.0 + 1.0 / most) / (1.0 + x / most);
    (cap(sil / SIL_REF, 9.0), cap(carb / CARB_REF, 5.0))
}
/// Calibrated so that the Earth preset, at its start, returns 1 for each.
const SIL_REF: f64 = 1.195;
const CARB_REF: f64 = 0.379;

pub fn step(w: &mut World, dt: f32) {
    let has = |g: usize| w.guilds & (1 << g) != 0;
    let (cyano, nfix, sulph, algae, ferro) =
        (has(guild::CYANO), has(guild::NFIX), has(guild::SULPHATE), has(guild::ALGAE), has(guild::PHOTOFERRO));
    let woodrot = has(guild::WOODROT);
    let (sil, carbw_rel) = weathering(w);
    let up = w.p[P::Co2Uptake] as f64;
    let rel = w.p[P::Co2Release] as f64;
    let volc = w.volcanic.max(0.0) as f64;
    let sea_t = w.sea_temp as f64;
    let kg = (w.water as f64 - w.ice_gel as f64).max(0.0) * (1.0 - w.steam as f64) * KG_PER_M;
    let wet = kg > 1.0e18;
    let mut c = w.chem;
    let mut atm = w.air.co2 as f64 * MOL_PER_BAR;
    let mut o2 = w.air.o2 as f64 * MOL_PER_BAR;
    let co2_0 = atm.max(1e14);
    // Productivity of the living sea and land relative to modern.
    let sea_life = (w.stats.npp_sea / 48.0) as f64;
    let land_life = (w.stats.npp_land / 46.0).min(2.0) as f64;
    // Plants slow as they draw CO₂ down toward the compensation point.
    let fert = |mol: f64| {
        let ppm = mol / MOL_PER_BAR * 1e6;
        ((ppm - 50.0) / (ppm + 200.0)).max(0.0)
    };
    // Ocean mass relative to today's.
    let size = kg / 1.37e21;
    let mut left = dt as f64;
    let mut sum = [0f64; 8];
    let mut guard = 0;
    while left > 0.0 && guard < 700 {
        guard += 1;
        // Weathering keeps pace with warming inside the step: a doubling of CO₂ roughly doubles it.
        let warm = (1.1 * (atm / co2_0).max(1e-6).ln()).clamp(-4.0, 3.0).exp();
        let silw = (F_DEGAS * sil * warm.min(20.0)).min(20.0 * (atm + c.dic));
        let carbw = F_CARBW * carbw_rel * (c.ccarb / CCARB_NOW).min(2.0) * warm.min(20.0).sqrt();
        let degas = F_DEGAS * volc.powf(1.4) * rel * (0.35 + 0.65 * (c.ccarb / CCARB_NOW).min(2.0));
        let org_degas = F_ORG_DEGAS * volc * rel * (c.corg / CORG_NOW).min(2.0);
        let o = o2 / O2_NOW;
        let oxidw = F_OXIDW * o.max(0.0).sqrt() * (c.corg / CORG_NOW).min(2.0) * (0.4 + 0.6 * sil.min(1.5));
        let (mut ph, mut omega, mut goal) = (7.0, 0.0, atm);
        if wet {
            let shift = 3.0 * (atm / co2_0).max(1e-6).ln().clamp(-3.0, 3.0);
            let (s, air) = partition(atm + c.dic, c.alk, c.ca / kg, kg, sea_t + shift);
            (ph, omega, goal) = (s.ph, s.omega, air);
        }
        // Marine production follows Redfield: whichever of N and P runs out first.
        let conc = |x: f64, now: f64| if wet { x / now * (1.37e21 / kg).min(4.0) } else { 0.0 };
        let p = conc(c.po4, PO4_NOW);
        let n = conc(c.no3, NO3_NOW);
        let newp = if wet { p.min(n).min(2.0) } else { 0.0 };
        let anox = (1.0 - 0.86 * o / newp.max(0.05)).clamp(0.0, 1.0);
        let mocb = F_MOCB * newp * sea_life.min(3.0).sqrt() * up * (0.8 + 0.6 * anox);
        // Until something can eat wood, dead forests pile up as coal.
        // Leaves work better in thinner oxygen (less photorespiration, fewer fires), and bury more.
        let locb = F_LOCB * land_life * (1.7 - 0.7 * o).clamp(0.6, 1.7) * (fert(atm) / fert(co2_0).max(0.03)).min(3.0) * up * if woodrot { 1.0 } else { 1.9 };
        let phosw = F_PHOS * (0.75 * sil.min(4.0) + 0.25 * carbw_rel.min(3.0)) * warm.min(6.0).sqrt();
        let pyrb = if sulph { F_PYR * (c.so4 / SO4_NOW) * mocb / F_MOCB * (0.3 + 5.0 * anox) } else { 0.0 };
        let gypb = F_GYP * (c.so4 / SO4_NOW) * (c.ca / CA_NOW).min(3.0);
        let pyrw = F_PYR * (c.pyr / 1.8e20) * o.max(0.0).sqrt().min(1.5) * (0.3 + 0.7 * sil.min(3.0));
        let gypw = F_GYP * (c.gyp / 2.0e20) * carbw_rel.min(3.0);
        // Vents pour out ferrous iron; a hotter mantle pours much more.
        let vent = 0.9e18 * volc * volc;
        let light_ox = if ferro { 0.5 * sea_life.min(1.0) * 1.0e19 } else { 0.0 };
        let fe_ox = ((light_ox + 4.0 * o2.min(1e18) / 0.02) * c.fe / 4.0e18).min(c.fe * 200.0);
        let carb_b = if wet && omega > 1.0 {
            20.0e18 * ((omega - 1.0) / 3.5).powf(1.7).min(40.0)
        } else {
            0.0
        };
        let nfixf = if nfix { 8.7e18 * (p - n).max(0.0).powi(2) + if p > n { 4.3e18 * p } else { 0.0 } } else { 2.0e16 };

        // Step length: nothing may move by more than a few percent.
        let lim = |x: f64, d: f64, floor: f64| 0.06 * (x.abs() + floor) / d.abs().max(1.0);
        // Oxidised sulphur arrives as sulphuric acid and eats alkalinity; sulphate
        // reduction gives it back. This keeps ALK = 2Ca - 2SO4 + const, charge balance.
        let volc_s = 0.15e18 * volc;
        let acid_s = pyrw + volc_s - pyrb;
        let d_alk = 2.0 * (silw + carbw - carb_b - acid_s);
        let d_c = degas + org_degas + carbw + oxidw - carb_b - mocb - locb;
        let mut h = left
            .min(lim(c.alk, d_alk, 2e17))
            .min(lim(atm + c.dic, d_c, 2e17))
            .min(lim(c.ca, d_alk * 0.5, 5e17));
        h = h.max(dt as f64 / 650.0).min(left);
        // Never spend more than is there.
        let carb_b = carb_b.min(0.3 * c.dic / h).min(0.3 * c.ca / h);
        let spend = ((mocb + locb) * h).min(0.3 * atm.max(0.0) + 0.3 * c.dic);
        let shrink = if mocb + locb > 0.0 { spend / ((mocb + locb) * h) } else { 0.0 };
        let (mocb, locb) = (mocb * shrink, locb * shrink);

        c.corg += (mocb + locb - oxidw - org_degas) * h;
        // With no sea to run to, dissolved rock dries out again as soil carbonate.
        let caliche = if wet { 0.0 } else { silw.min(0.3 * atm / h) };
        c.ccarb += if wet { carb_b - carbw - degas } else { caliche - degas } * h;
        atm += (degas + org_degas + oxidw - locb) * h;
        if wet {
            c.dic += (carbw - carb_b - mocb) * h;
            c.alk = (c.alk + 2.0 * (silw + carbw - carb_b - acid_s) * h).max(1e15);
            // Reverse weathering: clays that form in alkaline mud take alkalinity and hand back CO₂.
            c.alk /= 1.0 + 3.0 * (ph - 8.4).clamp(0.0, 3.0) * h;
            c.ca = (c.ca + (silw + carbw - carb_b + (gypw - gypb)) * h).max(1e14);
            // Sea water circulating through hot ridges trades magnesium and sodium for the
            // basalt's calcium, or gives calcium up when the sea has too much.
            let k = 0.29 * volc.max(0.05) * h;
            c.ca = (c.ca + k * CA_NOW * size) / (1.0 + k);
        } else {
            atm -= (caliche + mocb) * h;
        }
        // Air and sea trade CO₂; the deep ocean takes centuries to turn over.
        if wet {
            let k = 1.0 - (-h / 320.0e-6).exp();
            let give = ((goal - atm) * k).clamp(-0.9 * atm.max(0.0), 0.9 * c.dic.max(0.0));
            atm += give;
            c.dic -= give;
        }
        let made = if cyano { (mocb + locb) + 1.875 * pyrb } else { 0.0 };
        let reductant = org_degas + 0.5e18 * (volc * volc - 1.0).max(0.0) + 1.875 * pyrw + 0.25 * fe_ox;
        let lose = (oxidw + reductant * (o2 / (o2 + 2e15))) / o2.max(1e13);
        o2 = (o2 + made * h) / (1.0 + lose * h);
        // Fires and anoxic burial feedbacks cap oxygen.
        if o2 > 1.35 * O2_NOW {
            o2 -= (o2 - 1.35 * O2_NOW) * (h * 2.0).min(0.6);
        }
        // Without oxygen, iron still leaves as siderite and clays within a few hundred thousand years.
        c.fe = (c.fe + vent * h) / (1.0 + (fe_ox / c.fe.max(1e10) + 3.0) * h);
        let p_out = F_PHOS * (0.41 * mocb / F_MOCB + 0.35 * p.min(4.0) + 0.14 * o.min(1.5)
            + 0.10 * locb / F_LOCB + 0.6 * (fe_ox / 1e19).min(2.0));
        c.po4 = (c.po4 + phosw * h) / (1.0 + p_out / c.po4.max(1e10) * h);
        // Apatite drops out of water too rich in phosphate.
        if wet {
            c.po4 = c.po4.min(1.8e-5 * kg);
        }
        let n_out = 4.3e18 * 2.0 * n * (0.5 + 0.5 * anox + 0.25) + mocb / 37.5;
        c.no3 = (c.no3 + nfixf * h) / (1.0 + n_out / c.no3.max(1e10) * h);
        c.so4 = (c.so4 + (pyrw + gypw + volc_s) * h) / (1.0 + (pyrb + gypb) / c.so4.max(1e10) * h);
        c.pyr += (pyrb - pyrw) * h;
        c.gyp += (gypb - gypw) * h;
        // Brine past gypsum saturation drops the excess as an evaporite bed.
        if wet && c.ca * c.so4 > GYPSUM_KSP * kg * kg {
            let (sum, over) = (c.ca + c.so4, c.ca * c.so4 - GYPSUM_KSP * kg * kg);
            let x = 2.0 * over / (sum + (sum * sum - 4.0 * over).max(0.0).sqrt());
            c.ca -= x;
            c.so4 -= x;
            c.gyp += x;
        }
        c.ph = ph;
        c.omega = omega;
        c.anoxia = anox;
        c.newp = newp;
        for (s, f) in sum.iter_mut().zip([silw, carbw, degas + org_degas, carb_b, mocb, locb, oxidw, fe_ox]) {
            *s += f * h;
        }
        left -= h;
    }
    c.flux = sum.map(|s| s / (dt as f64 - left).max(1e-12));
    for r in [&mut c.corg, &mut c.ccarb, &mut c.pyr, &mut c.gyp] {
        *r = r.max(1e17);
    }
    w.chem = c;
    w.air.co2 = (atm / MOL_PER_BAR).max(1e-7) as f32;
    let was = w.air.o2;
    w.air.o2 = (o2 / MOL_PER_BAR).max(0.0) as f32;
    // Early whiffs of oxygen come and go; only a lasting rise is the great event.
    if w.oxidised < 20 && dt > 0.01 {
        w.oxidised = if was > 0.002 && w.guilds & (1 << guild::CYANO) != 0 { w.oxidised + 1 } else { 0 };
    }
    if w.oxidised == 20 {
        w.oxidised = 21;
        w.event(Kind::Life, 3, None, "life.oxygen", "Oxygen is outrunning the volcanoes. The sky is turning blue, and for most of the living it is poison.".into());
    }
    w.air.n2 += 1.0e-5 * w.volcanic * dt;

    // Methane is made without oxygen and destroyed quickly with it.
    let anoxic = 1.0 / (1.0 + w.air.o2 * 3000.0);
    let make = if w.guilds & 1 != 0 { w.stats.micro.max(0.05) * w.p[P::Co2Release] } else { 0.0 };
    let gas = make * (if algae { 0.0016 } else { 0.0022 } * anoxic + 2.4e-6);
    w.air.ch4 += (gas - w.air.ch4) * 0.1;
    // Sulphur washes out of the high air slowly, and one eruption is seldom the last.
    w.air.sulphur *= 0.992;
    w.air.dust *= if dt > 0.01 { 0.40 } else if dt > 5e-6 { 0.55 } else { 0.80 };
    lithify(w, dt);
}

/// Shelves collect the sediment the sea is making: limestone, or rust.
fn lithify(w: &mut World, dt: f32) {
    if dt < 0.01 {
        return;
    }
    let lime = (0.004 * dt * (w.chem.flux[3] / 20.0e18).min(3.0) as f32).min(0.3);
    let rust = (0.006 * dt * (w.chem.flux[7] / 4.0e18).min(2.0) as f32).min(0.3);
    for _ in 0..(w.grid.n() as f32 * (lime + rust)) as usize {
        let c = w.rng.below(w.grid.n());
        let depth = w.sea - w.elev[c];
        if depth > 0.0 && depth < 900.0 {
            let t = w.temp(c);
            if w.rng.f() * (lime + rust) < rust {
                w.rock[c] = Rock::Iron as u8;
            } else if t > 12.0 {
                w.rock[c] = Rock::Carbonate as u8;
            }
        }
    }
}

/// New ways of living appear when their chemistry becomes possible.
pub fn evolve_guilds(w: &mut World) {
    let g = w.guilds;
    if g == 0 || w.dt < 0.01 {
        return;
    }
    let has = |k: usize| g & (1 << k) != 0;
    let o2 = w.air.o2;
    use guild::*;
    let ready = [
        false,
        has(METHANOGEN),
        has(PHOTOFERRO),
        has(METHANOGEN),
        has(PHOTOFERRO) && w.chem.so4 > 1.0e17,
        has(CYANO) && has(NFIX) && o2 > 0.002,
        has(ALGAE) && o2 > 0.008,
        has(FUNGI) && w.flora_stage >= 3 && w.stats.flora_land > 0.2,
    ];
    // Generations set the pace of mutation, and warmth sets the pace of generations.
    let warm = crate::bio::arrhenius(w.sea_temp.clamp(0.0, 45.0), 0.65).clamp(0.3, 3.0);
    let odds = 0.0045 * w.p[P::Mutation] * warm * (w.dt / 2.0).sqrt() * w.evolution();
    for (k, r) in ready.into_iter().enumerate() {
        if r && !has(k) && w.rng.chance(odds) {
            w.guilds |= 1 << k;
            let (name, what) = GUILDS[k];
            w.event(Kind::Life, 3, None, format!("life.guild.{k}"), format!("{name} have evolved. They {what}."));
            return;
        }
    }
}
