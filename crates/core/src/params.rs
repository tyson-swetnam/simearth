//! Every model lever the player can move. Most are multipliers where 1.0 is
//! "as nature runs it"; the energy and effort groups are shares that are
//! normalised against each other.

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
#[repr(usize)]
pub enum P {
    Volcanism,
    Erosion,
    PlateDrift,
    CoreHeat,
    CoreCooling,
    Impacts,
    AxialTilt,
    TidalPull,
    Solar,
    CloudAlbedo,
    Greenhouse,
    CloudFormation,
    Rainfall,
    SurfaceAlbedo,
    SeaAirExchange,
    Reproduction,
    Mutation,
    Advancement,
    ThermalTolerance,
    Co2Uptake,
    Co2Release,
    EnBiomass,
    EnSunWind,
    EnWaterGeo,
    EnFossil,
    EnNuclear,
    EfFarming,
    EfResearch,
    EfMedicine,
    EfArts,
    EfEthics,
    EfStewardship,
}

pub struct Def {
    pub key: &'static str,
    pub label: &'static str,
    pub group: &'static str,
    pub min: f32,
    pub max: f32,
    pub default: f32,
    pub unit: &'static str,
    pub help: &'static str,
}

const fn d(
    key: &'static str,
    label: &'static str,
    group: &'static str,
    (min, max, default): (f32, f32, f32),
    unit: &'static str,
    help: &'static str,
) -> Def {
    Def { key, label, group, min, max, default, unit, help }
}
const M: (f32, f32, f32) = (0.0, 3.0, 1.0);
const S: (f32, f32, f32) = (0.0, 1.0, 0.2);

pub const COUNT: usize = 32;
pub const DEFS: [Def; COUNT] = [
    d("volcanism", "Volcanic activity", "geosphere", M, "×", "Eruption rate, and with it CO₂, steam and new crust."),
    d("erosion", "Erosion rate", "geosphere", M, "×", "How fast rain grinds mountains into the sea."),
    d("plate_drift", "Continental drift", "geosphere", M, "×", "Plate speed. Faster plates mean more ranges and rifts."),
    d("core_heat", "Core heat", "geosphere", M, "×", "Heat escaping the interior. Drives plates and volcanoes."),
    d("core_cooling", "Core cooling", "geosphere", M, "×", "How quickly the interior loses its heat for good."),
    d("impacts", "Impact frequency", "geosphere", M, "×", "Arrival rate of asteroids and comets."),
    d("axial_tilt", "Axial tilt", "geosphere", (0.0, 90.0, 23.5), "°", "Past 54° the poles get more yearly sun than the equator."),
    d("tidal_pull", "Tidal pull", "geosphere", M, "×", "Strength of the moons' grip: tides, inner heating, slower days."),
    d("solar", "Solar input", "atmosphere", (0.3, 2.0, 1.0), "×", "Starlight, on top of the star's own slow brightening."),
    d("cloud_albedo", "Cloud albedo", "atmosphere", M, "×", "How much sunlight clouds bounce back to space."),
    d("greenhouse", "Greenhouse effect", "atmosphere", M, "×", "Heat-trapping strength of CO₂, methane and vapour."),
    d("cloud_formation", "Cloud formation", "atmosphere", M, "×", "How readily humid air condenses into cloud."),
    d("rainfall", "Rainfall", "atmosphere", M, "×", "How readily cloud becomes rain."),
    d("surface_albedo", "Surface albedo", "atmosphere", M, "×", "Reflectivity of ground, water and ice."),
    d("sea_air", "Sea–air heat exchange", "atmosphere", M, "×", "Coupling between the oceans and the air above."),
    d("reproduction", "Reproduction rate", "biosphere", M, "×", "How fast populations recover and spread."),
    d("mutation", "Mutation rate", "biosphere", M, "×", "Chance of a new clade splitting from an old one."),
    d("advancement", "Rate of advance", "biosphere", M, "×", "Speed at which a clade climbs toward sapience."),
    d("thermal_tolerance", "Thermal tolerance", "biosphere", M, "×", "Temperature range living things can bear."),
    d("co2_uptake", "CO₂ absorption", "biosphere", M, "×", "Carbon drawn down by plants and living soils."),
    d("co2_release", "CO₂ generation", "biosphere", M, "×", "Carbon returned by breath, rot and vents."),
    d("en_biomass", "Biomass", "energy", S, "", "Wood and dung. Available from the start; costs forest."),
    d("en_sunwind", "Sun & wind", "energy", S, "", "Weak until the Current age, clean always."),
    d("en_watergeo", "Water & geothermal", "energy", S, "", "Steady, clean, limited by rivers and volcanoes."),
    d("en_fossil", "Fossil fuel", "energy", S, "", "Dense and easy. Burns ancient carbon into the air."),
    d("en_nuclear", "Nuclear", "energy", S, "", "Needs the Atom age. Powerful, and so are the weapons."),
    d("ef_farming", "Farming", "effort", S, "", "Raises the number of people each region can feed."),
    d("ef_research", "Research", "effort", S, "", "Speeds progress to the next age."),
    d("ef_medicine", "Medicine", "effort", S, "", "Fewer and smaller plagues."),
    d("ef_arts", "Arts & media", "effort", S, "", "Holds societies together; calms unrest."),
    d("ef_ethics", "Philosophy", "effort", S, "", "Fewer wars, and cooler heads in the ones that start."),
    d("ef_stewardship", "Stewardship", "effort", S, "", "Cleans pollution and shields wild land."),
];

#[derive(Clone, Debug, PartialEq)]
pub struct Params(pub [f32; COUNT]);

impl Default for Params {
    fn default() -> Self {
        let mut p = [0.0; COUNT];
        for (v, d) in p.iter_mut().zip(&DEFS) {
            *v = d.default;
        }
        Params(p)
    }
}
impl std::ops::Index<P> for Params {
    type Output = f32;
    fn index(&self, p: P) -> &f32 {
        &self.0[p as usize]
    }
}
impl std::ops::IndexMut<P> for Params {
    fn index_mut(&mut self, p: P) -> &mut f32 {
        &mut self.0[p as usize]
    }
}
impl Params {
    pub fn set(&mut self, i: usize, v: f32) {
        if i < COUNT && v.is_finite() {
            self.0[i] = v.clamp(DEFS[i].min, DEFS[i].max);
        }
    }
    /// This lever's share of the consecutive group `from..=to`.
    pub fn share(&self, p: P, from: P, to: P) -> f32 {
        let sum: f32 = self.0[from as usize..=to as usize].iter().sum();
        if sum <= 1e-6 { 0.0 } else { self[p] / sum }
    }
    /// Effort relative to an even split: 1.0 means "one sixth of all effort".
    pub fn effort(&self, p: P) -> f32 {
        self.share(p, P::EfFarming, P::EfStewardship) * 6.0
    }
}
