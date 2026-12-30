//! The simulation as the worker sees it.

use crate::climate_gpu::ClimateGpu;
use crate::json::{Obj, list, num, string};
use crate::{flow, layers, towns, wild};
use tellurion_core::params::{DEFS, P};
use tellurion_core::scenario::{PRESETS, family, taken};
use tellurion_core::tools::TOOLS;
use tellurion_core::world::{MAX_FLUX, Phase};
use tellurion_core::{World, aims, bio, chem, civ, climate, create, crops, earth, forms, guide, hoops, kin, koppen, life, others, petal, trials};
use wasm_bindgen::prelude::*;

/// Everything about the game that never changes, for building the interface.
#[wasm_bindgen]
pub fn catalogue() -> String {
    let presets = PRESETS.iter().enumerate().map(|(i, p)| Obj::new().str("key", p.key).str("name", p.name).str("tag", p.tag)
        .str("blurb", p.blurb).str("goal", p.goal).bool("real", p.real)
        .num("crown", aims::crown(i as u8) as u32).raw("road", list(aims::road(i as u8).map(|a| Obj::new().str("text", a.text).str("how", a.how).end()))).end());
    let levers = DEFS.iter().enumerate().map(|(i, d)| Obj::new().str("key", d.key).str("label", d.label).str("group", d.group)
        .num("min", d.min).num("max", d.max).num("def", d.default).num("each", trials::lever_each(i)).str("unit", d.unit).str("help", d.help).end());
    let tools = TOOLS.iter().map(|t| Obj::new().str("key", t.key).str("label", t.label).str("group", t.group)
        .num("cost", t.cost).bool("brush", t.brush).bool("global", t.global).str("help", t.help).end());
    let clades = life::CLADES.iter().enumerate().map(|(i, k)| Obj::new().str("name", k.name).str("blurb", k.blurb)
        .str("home", match k.realm {
            life::Realm::Sea => "Sea",
            life::Realm::Land => "Land",
            life::Realm::Shore => "Water's edge",
        })
        .str("from", &origin(i, k, false)).raw("real", { let (n, b) = life::called(true, i as u8); list([string(n), string(b), string(&origin(i, k, true))]) }).num("topt", k.t_opt).num("trange", k.t_range).num("rain", k.rain_min)
        .num("o2", k.o2_min).str("dispersal", match k.dispersal {
            life::Dispersal::Diffuse => "Drift (diffusion)",
            life::Dispersal::Walk => "Random walk",
            life::Dispersal::Levy => "Long jumps (Lévy flight)",
            life::Dispersal::Eden => "Colony edge (Eden growth)",
        })
        .bool("warm", k.endotherm).raw("color", { let c = layers::CLADE_COLORS[i]; string(&format!("rgb({} {} {})", c[0], c[1], c[2])) }).end());
    let forms = forms::FORMS.iter().map(|f| Obj::new().num("clade", f.clade).str("name", f.name).str("blurb", f.blurb).str("look", f.look).end());
    let guilds = chem::GUILDS.iter().map(|g| list([string(g.0), string(g.1)]));
    let twelve = layers::TWELVE.iter().map(|c| string(&format!("rgb({} {} {})", c[0], c[1], c[2])));
    Obj::new()
        .raw("presets", list(presets)).raw("levers", list(levers)).raw("tools", list(tools)).raw("clades", list(clades))
        .raw("forms", list(forms)).raw("guilds", list(guilds)).raw("grades", list(life::GRADES.iter().map(|g| string(g))))
        .raw("ages", list(civ::AGES.iter().map(|g| string(g))))
        .raw("floraStages", list(life::FLORA_STAGES.iter().map(|g| string(g))))
        .raw("phases", list(Phase::NAMES.iter().map(|g| string(g))))
        .raw("layers", layers::legends()).raw("builds", list(civ::BUILDS.iter().map(|b| string(b)))).raw("asks", list(hoops::ASKS.iter().map(|&a| num(a as u32)))).raw("families", list((0..PRESETS.len()).map(|p| {
            let (all, home) = family(p as u8);
            Obj::new().num("home", home as u32).raw("worlds", list(all.iter().map(|s| {
                let (from, to) = taken(s.sort).unwrap_or((2.0, 2.0));
                Obj::new().str("name", s.name).str("sort", s.sort).num("au", s.au).num("size", s.size).str("color", s.color).num("from", from).num("to", to).end()
            }))).end()
        }))).raw("nations", list(twelve)).num("maxFlux", MAX_FLUX).end()
}

/// The real tree of life, as text: see the head of `crates/core/data/earth.txt`.
#[wasm_bindgen]
pub fn earth_tree() -> String { earth::TREE.into() }

/// Where a clade comes from, in a few words.
fn origin(id: usize, k: &life::Clade, real: bool) -> String {
    match (k.way, k.parents) {
        (life::Way::Machine, _) => "Built by a people of the last ages".into(),
        (life::Way::Grown, _) => "Escapes from the vats of a late people".into(),
        (life::Way::Green, _) if k.realm == life::Realm::Sea => "Wakes in thick algae over shallow ground".into(),
        (life::Way::Green, _) => "Wakes in tall forest wired by fungi".into(),
        (life::Way::Mirror, []) => "Arises in mirror seas".into(),
        (_, []) => if id == 0 { String::new() } else { "The first animals".into() },
        (_, p) => format!("Descends from {}", p.iter().map(|&i| life::called(real, i).0).collect::<Vec<_>>().join(" or ")),
    }
}

#[wasm_bindgen]
pub struct Sim {
    w: World,
    gpu: Option<ClimateGpu>,
    psi: Vec<f32>,
    seen_events: usize,
    atlas: towns::Atlas,
    wild: wild::Wild,
}

#[wasm_bindgen]
impl Sim {
    #[wasm_bindgen(constructor)]
    pub fn new(preset: u8, seed: f64, width: usize) -> Sim {
        Sim::wrap(create(preset, seed as u64, width))
    }
    fn wrap(mut w: World) -> Sim {
        w.track_moves = true;
        Sim { w, gpu: None, psi: vec![], seen_events: 0, atlas: towns::Atlas::default(), wild: wild::Wild::default() }
    }
    pub fn load(data: &[u8]) -> Result<Sim, String> {
        World::load(data).map(Sim::wrap)
    }
    pub fn save(&mut self) -> Vec<u8> {
        self.w.save()
    }

    /// Try to move the climate step onto the GPU. Fails harmlessly where there is none.
    pub async fn use_gpu(&mut self, on: bool) -> Result<(), String> {
        self.gpu = if on { Some(ClimateGpu::new(self.w.grid.w, self.w.grid.h).await?) } else { None };
        Ok(())
    }
    pub fn gpu_on(&self) -> bool {
        self.gpu.is_some()
    }
    /// Step two copies of this world's climate `steps` times, one on the CPU and one on the graphics
    /// card, and report how far apart they end. Only the climate runs, so nothing random gets in the
    /// way. For `www/test/climate.mjs`.
    pub async fn climate_gap(&mut self, steps: usize) -> Result<String, String> {
        let data = self.w.save();
        let (mut cpu, mut gpu) = (World::load(&data)?, World::load(&data)?);
        let card = ClimateGpu::new(cpu.grid.w, cpu.grid.h).await?;
        for _ in 0..steps {
            climate::step_cpu(&mut cpu);
            card.step(&mut gpu).await?;
        }
        let n = cpu.grid.n();
        Ok(list(["air", "sea", "vapour", "rain"].iter().enumerate().map(|(k, name)| {
            let gap = |c: usize| (cpu.cl[c][k] - gpu.cl[c][k]).abs();
            // A value that is not a number must not slip through as "no difference".
            let worst = (0..n).max_by(|&a, &b| gap(a).total_cmp(&gap(b))).unwrap_or(0);
            let moved = (0..n).map(|c| (cpu.cl[c][k] - self.w.cl[c][k]).abs()).fold(0.0, f32::max);
            Obj::new().str("name", name).num("max", gap(worst)).num("mean", (0..n).map(gap).sum::<f32>() / n as f32)
                .num("moved", moved).num("row", (worst / cpu.grid.w) as f32).num("cpu", cpu.cl[worst][k]).num("gpu", gpu.cl[worst][k]).end()
        })))
    }
    pub async fn tick(&mut self) -> Result<(), String> {
        self.w.begin();
        let mut done = false;
        if let Some(g) = &self.gpu {
            done = g.step(&mut self.w).await.is_ok();
            if !done {
                self.gpu = None;
            }
        }
        if !done {
            climate::step_cpu(&mut self.w);
        }
        self.w.finish();
        // The renderer replays plate moves; a long backlog is not worth keeping.
        let extra = self.w.moves.len().saturating_sub(24);
        self.w.moves.drain(..extra);
        Ok(())
    }

    pub fn width(&self) -> usize { self.w.grid.w }
    pub fn height(&self) -> usize { self.w.grid.h }
    pub fn preset(&self) -> u8 { self.w.preset }
    pub fn seed(&self) -> f64 { self.w.seed as f64 }
    /// Whether the crust is still where it was measured.
    pub fn surveyed(&self) -> bool {
        let start = match self.w.preset { 1 => 4.54e9, 2 | 3 => 4.5e9, _ => return false };
        self.w.year - start < 1.9e6
    }
    pub fn ticks(&self) -> f64 { self.w.tick as f64 }

    pub fn set_lever(&mut self, i: usize, v: f32) { self.w.p.set(i, v) }
    /// What people at the last age should build: 0 for whatever they like, then as in `civ::BUILDS`.
    pub fn set_wish(&mut self, i: u8) { self.w.wish = i.min(civ::SUN_RING) }
    /// How much can go wrong here, as in `trials::CARES`. A new world gets a while to look round first.
    pub fn set_care(&mut self, i: u8) {
        self.w.trials.care = i.min(2);
        if self.w.trials.rest <= 0.0 {
            self.w.trials.rest = 110.0;
        }
    }
    /// What it would cost to move a lever from one setting to another.
    pub fn lever_cost(&self, i: usize, from: f32, to: f32) -> f32 { trials::lever_cost(&self.w, i, from, to) }
    /// Move a lever and pay for it, or put it back where it was if that is too much.
    pub fn settle_lever(&mut self, i: usize, from: f32, to: f32) -> Result<(), String> {
        let cost = self.lever_cost(i, from, to);
        if cost > self.w.flux {
            self.w.p.set(i, from);
            return Err(format!("That takes {cost} flux"));
        }
        self.w.p.set(i, to);
        self.w.flux -= cost;
        Ok(())
    }
    /// What to do next about a world that has to be made fit to live on, or null.
    fn clue(&self) -> String {
        let w = &self.w;
        let Some(c) = guide::next(w) else { return "null".into() };
        let cost: f32 = c.levers.iter().map(|&(k, v)| trials::lever_cost(w, k as usize, w.p[k], v)).sum();
        let (lon, lat) = self.w.grid.lonlat(guide::place(w, &c));
        Obj::new().str("say", c.say).num("cost", cost).str("tool", c.tool).num("lon", lon).num("lat", lat)
            .raw("levers", list(c.levers.iter().map(|&(k, v)| Obj::new().num("i", k as u32).num("v", v).end()))).end()
    }
    pub fn set_name(&mut self, name: &str) { self.w.name = name.chars().take(60).collect() }
    pub fn apply(&mut self, tool: usize, cell: usize, radius: f32, arg: u8) -> Result<(), String> {
        self.w.apply(tool, cell, radius, arg).map_err(String::from)?;
        self.w.measure();
        Ok(())
    }
    /// Who else is here: 1 for Wick, 2 for Cinder, 3 for both. See `others`.
    pub fn invite(&mut self, who: u8) { others::invite(&mut self.w, who); }
    pub fn other_act(&mut self, who: usize, tool: usize, cell: usize, radius: f32, say: &str) -> Result<(), String> {
        others::act(&mut self.w, who, tool, cell, radius, say)?;
        self.w.measure();
        Ok(())
    }
    pub fn other_stir(&mut self, say: &str) -> Result<(), String> { others::stir(&mut self.w, say).map_err(String::from) }
    pub fn other_share(&mut self) -> Result<f32, String> { others::share(&mut self.w).map_err(String::from) }
    pub fn make_peace(&mut self) -> Result<(), String> { others::make_peace(&mut self.w).map_err(String::from) }
    pub fn relocate(&mut self, from: usize, to: usize) -> Result<(), String> {
        self.w.relocate(from, to).map_err(String::from)
    }

    /// Height above the sea (m), temperature, rain and plant cover (negative where mirror-handed), as half floats.
    pub fn pack_ground(&self) -> Vec<u16> {
        let w = &self.w;
        let petals = w.preset == petal::PRESET;
        let mut out = Vec::with_capacity(w.grid.n() * 4);
        for c in 0..w.grid.n() {
            let wet = if petals { w.pale[c] } else { w.cl[c][3] };
            // Below zero means mirror-handed: plants on land, plankton at sea.
            let m = w.mirror[c];
            let green = if w.elev[c] < w.sea { -w.micro[c] * m } else { w.flora[c] * (1.0 - 2.0 * m) };
            out.extend([w.elev[c] - w.sea, w.temp(c), wet, green].map(half));
        }
        out
    }
    /// Cloud, ice, city and lava, one byte each; then, after all of those, what people have made of the
    /// land: ploughed share, sprawl of great cities, river water led over it, and how mechanised its farmers are.
    pub fn pack_skin(&self) -> Vec<u8> {
        let w = &self.w;
        let byte = |v: f32| (v.clamp(0.0, 1.0) * 255.0) as u8;
        let mut out = Vec::with_capacity(w.grid.n() * 4);
        // Lights are judged against the fullest place, or a crowded planet would glow from shore to shore.
        let dense = |c: usize| w.civ[c] / (w.grid.area[c / w.grid.w] * 32768.0);
        let most = (0..w.grid.n()).map(dense).fold(0.8, f32::max);
        for c in 0..w.grid.n() {
            let lit = if w.polity[c] > 0 { (w.polities[w.polity[c] as usize - 1].tech - 4.5).clamp(0.3, 1.0) } else { 0.0 };
            out.extend([layers::cloud(w, c), w.ice[c] / 400.0, (dense(c).max(0.0) / most).powf(0.6) * lit, w.lava[c].max(w.magma)].map(byte));
        }
        for c in 0..w.grid.n() {
            let tech = if w.polity[c] > 0 && w.elev[c] >= w.sea { w.polities[w.polity[c] as usize - 1].tech } else { 0.0 };
            let ploughed = if tech >= 2.0 { w.worked[c] / 0.75 } else { 0.0 };
            out.extend([ploughed, self.atlas.sprawl(c), w.fresh.get(c).copied().unwrap_or(0.0), (tech - 4.8) / 1.2].map(byte));
        }
        out
    }
    pub fn pack_overlay(&self, layer: usize) -> Vec<u8> {
        let mut out = vec![0; self.w.grid.n() * 4];
        layers::paint(&self.w, layer, &mut out);
        out
    }
    /// A small picture of the planet by daylight, for views that draw it without the renderer: red, green and blue
    /// for each cell of a map `face_width` across, and how brightly it is lit at night.
    pub fn face(&self) -> Vec<u8> {
        let w = &self.w;
        let k = (w.grid.w / 512).max(1);
        let skin = self.pack_skin();
        let mut out = Vec::with_capacity(w.grid.n() / (k * k) * 4);
        for j in (0..w.grid.h).step_by(k) {
            for i in (0..w.grid.w).step_by(k) {
                let c = j * w.grid.w + i;
                let rgb = layers::face(w, c);
                out.extend(rgb.map(|v| (v.clamp(0.0, 1.0).sqrt() * 255.0) as u8));
                out.push(skin[c * 4 + 2]);
            }
        }
        out
    }
    pub fn face_width(&self) -> usize { self.w.grid.w / (self.w.grid.w / 512).max(1) }
    pub fn flow(&mut self, kind: u8) -> Vec<f32> {
        flow::field(&self.w, kind, &mut self.psi)
    }
    /// Towns and roads as JSON, or nothing if they are as they were.
    pub fn towns(&mut self) -> Option<String> {
        self.atlas.update(&self.w)
    }
    /// Volcanoes, fires and, when asked, rivers: only what has changed.
    pub fn wild(&mut self, water: bool) -> Option<String> {
        self.wild.update(&self.w, water)
    }
    /// Every kind there is or was. Each is a list, in the order `www/src/tree/data.js` reads them.
    pub fn kinds(&self) -> String {
        let w = &self.w;
        let round = |v: f32, k: f32| num((v * k).round() / k);
        list(w.kins.iter().map(|k| {
            let (lon, lat) = w.grid.lonlat(k.place as usize);
            // Its branch on the real tree, and whether it stands for that branch or only grew from it.
            let form = if k.clade == 0 { "" } else { forms::get(k.clade, k.form).like };
            let node = if k.real != 0 { k.real } else if w.preset == kin::EARTH && !form.is_empty() { earth::mark(form) } else { 0 };
            let node = earth::index(node).map_or(-1.0, |i| i as f32);
            list([num(k.parent), string(&kin::name(w, k)), num(k.clade), num(k.form), num(k.tag), format!("{:.0}", k.born), if k.gone.is_finite() { format!("{:.0}", k.gone) } else { "null".into() },
                round(lon, 10.0), round(lat, 10.0), round(k.t, 10.0), round(k.wet, 0.1), round(k.mass, 100.0), format!("{:.6}", k.now), format!("{:.6}", k.peak), num(k.how), num(k.fate), num(k.heir), num(k.grade), num(node), num((k.real != 0) as u8)])
        }))
    }
    fn kind_at(&self, c: usize) -> Option<usize> {
        let k = self.w.kin[c] as usize;
        self.w.kins.get(k).filter(|q| k != 0 && q.clade != 0).map(|_| k)
    }
    /// A kind in a few words, for the card of a place.
    fn kind(&self, i: usize) -> String {
        let w = &self.w;
        let k = &w.kins[i];
        let f = forms::get(k.clade, k.form);
        let mut line = vec![];
        let mut up = k.parent as usize;
        while up != 0 && line.len() < 3 && w.kins[up].clade != 0 {
            line.push(string(&kin::name(w, &w.kins[up])));
            up = w.kins[up].parent as usize;
        }
        let at = forms::of(k.clade).start + k.form as usize;
        Obj::new().num("id", i as u32).str("name", &kin::name(w, k)).num("form", at as u32).num("tag", k.tag).num("node", earth::index(k.real).map_or(-1.0, |n| n as f32)).str("blurb", f.blurb)
            .num("t", k.t).num("wet", k.wet).num("mass", 10f32.powf(k.mass)).raw("line", list(line)).end()
    }
    /// Where to pin each kind of animal: the fullest places, well apart, a few for each.
    pub fn pins(&self) -> String {
        let w = &self.w;
        let mut best: Vec<Vec<(f32, usize)>> = vec![vec![]; life::NCLADES];
        for c in 0..w.grid.n() {
            let id = w.clade[c] as usize;
            // Settled people have pins of their own.
            if id != 0 && w.pop[c] > 0.15 && w.polity[c] == 0 {
                let luck = ((c as u32).wrapping_mul(2_654_435_761) >> 24) as f32 / 255.0;
                best[id].push((w.pop[c] + 0.25 * luck + w.grade[c] as f32 * 0.5, c));
            }
        }
        list(best.iter_mut().enumerate().flat_map(|(id, v)| {
            v.sort_unstable_by(|a, b| b.0.total_cmp(&a.0));
            let mut spots: Vec<usize> = vec![];
            for &(_, c) in v.iter() {
                if spots.len() < 3 && spots.iter().all(|&s| w.grid.disc_distance(s, c) > 0.7) {
                    spots.push(c);
                }
            }
            spots.into_iter().map(move |c| {
                let (lon, lat) = w.grid.lonlat(c);
                Obj::new().num("clade", id as u8).num("grade", w.grade[c]).raw("kind", self.kind_at(c).map_or("null".into(), |k| self.kind(k))).num("lon", (lon * 10.0).round() / 10.0).num("lat", (lat * 10.0).round() / 10.0).end()
            }).collect::<Vec<_>>()
        }))
    }
    /// Sky and sea conditions the renderer needs, in the order `view::ENV` names them.
    pub fn env(&self) -> Vec<f32> {
        let w = &self.w;
        let mut v = vec![
            w.sea, w.air.pressure(), w.air.co2, w.air.o2, w.air.ch4, w.air.dust, w.magma, w.ring,
            (w.chem.fe / 4.0e18).min(1.0) as f32, w.steam, w.tilt(), (w.preset == petal::PRESET) as u32 as f32,
            w.moons.len() as f32,
        ];
        for m in &w.moons {
            v.extend([m.dist, m.radius(), m.incl, m.phase]);
        }
        // How far along its peoples are, and how much of a moon's dark side is lit.
        let tech = w.lead_tech();
        v.extend([tech, if w.civ_clade == 0 { 0.0 } else { ((tech - 7.6) / 1.2).clamp(0.0, 1.0) }]);
        v
    }

    pub fn move_count(&self) -> usize { self.w.moves.len() }
    pub fn move_rot(&self, i: usize) -> Vec<f32> { self.w.moves[i].rot.as_flattened().to_vec() }
    pub fn move_map(&self, i: usize) -> Vec<u8> {
        let m = &self.w.moves[i];
        m.plate.iter().zip(&m.fresh).map(|(p, f)| p | (f & 128)).collect()
    }
    pub fn clear_moves(&mut self) { self.w.moves.clear() }

    /// Headline numbers for the panels and the history tables.
    fn trials(&self) -> String {
        let k = &self.w.trials;
        let o = Obj::new().num("care", k.care).num("strain", trials::strain(&self.w)).num("stood", k.stood).num("fell", k.fell);
        if k.now.kind == 0 {
            return o.end();
        }
        let (lo, hi) = trials::range(&self.w);
        let t = &k.now;
        let o = if t.kind == trials::BLIGHT {
            let (lon, lat) = self.w.grid.lonlat(t.cell as usize);
            o.num("lon", lon).num("lat", lat)
        } else {
            o
        };
        o.num("kind", t.kind).num("now", trials::reading(&self.w)).num("lo", lo).num("hi", hi).num("from", t.from)
            .num("age", t.age).num("left", t.left).num("held", t.held / trials::HOLD).end()
    }
    pub fn stats(&self) -> String {
        let w = &self.w;
        let s = &w.stats;
        let phase = w.phase();
        let (aim, done) = aims::now(w);
        let a = &w.air;
        let c = &w.chem;
        let kg = ((w.water - w.ice_gel).max(0.0) as f64 * 5.1e14 * 1027.0 * (1.0 - w.steam as f64)).max(1e15);
        let nations = w.polities.iter().filter(|p| p.alive).count();
        Obj::new()
            .str("name", &w.name).num("preset", w.preset).num("seed", w.seed as f64).num("tick", w.tick as f64).num("year", w.year).num("era", w.era).num("dawn", w.dawn)
            .num("phase", phase as u8).num("dt", w.dt * 1e6).num("flux", w.flux).num("income", w.income_rate())
            .str("goal", aim.text).str("how", aim.how).num("done", done).num("aim", w.aim).bool("over", aims::over(w)).bool("won", w.won).num("width", w.grid.w as u32)
            .num("temp", s.temp).num("rain", s.rain).num("cloud", s.cloud).num("land", s.land).num("ice", s.ice)
            .num("micro", s.micro).num("flora", s.flora_land).num("fauna", s.fauna).num("fungi", s.fungi).num("fossil", s.fossil).num("peat", s.peat).num("coal", s.coal).num("oil", s.oil).num("worked", s.worked)
            .num("coalYear", w.laid[0]).num("oilYear", w.laid[1]).raw("fuel", list(w.econ.fuel.iter().map(|x| num(*x))))
            .num("nppLand", s.npp_land).num("nppSea", s.npp_sea).num("haze", s.haze).num("people", s.people).num("mirror", s.mirror).num("mirrorLand", s.mirror_land)
            .raw("clades", list(s.clades.iter().map(|x| num(*x))))
            .raw("best", list(w.best_grade.iter().map(|x| num(*x)))).num("floraStage", w.flora_stage).num("guilds", w.guilds)
            .num("n2", a.n2).num("o2", a.o2).num("co2", a.co2).num("ch4", a.ch4).num("dust", a.dust).num("steam", w.steam).num("pressure", a.pressure())
            .num("ph", c.ph).num("omega", c.omega).num("anoxia", c.anoxia).num("newp", c.newp)
            .num("dic", c.dic / kg * 1e3).num("alk", c.alk / kg * 1e3).num("ca", c.ca / kg * 1e3).num("so4", c.so4 / kg * 1e3)
            .num("po4", c.po4 / kg * 1e6).num("no3", c.no3 / kg * 1e6).num("fe", c.fe / kg * 1e6)
            .num("corg", c.corg * 12e-15).num("ccarb", c.ccarb * 12e-15)
            .raw("chemFlux", list(c.flux.iter().map(|x| num(*x * 1e-18))))
            .num("coreHeat", w.core_heat).num("volcanic", w.volcanic).num("plates", w.plates.len() as u32).num("magma", w.magma)
            .num("water", w.water).num("permafrost", w.permafrost).num("iceGel", w.ice_gel).num("sea", w.sea).num("seaTemp", w.sea_temp)
            .num("dayLen", w.day_len).num("tide", w.tide()).num("tidalHeat", w.tidal_heat()).num("tilt", w.tilt()).num("ring", w.ring)
            .num("star", climate::star(w.year) * w.p[P::Solar]).num("impacts", w.impacts)
            .raw("moons", list(w.moons.iter().map(|m| Obj::new().str("name", &m.name).num("mass", m.mass).num("dist", m.dist)
                .num("period", m.period()).num("tide", m.tide()).num("radius", m.radius()).end())))
            .num("darkShare", if w.preset == tellurion_core::petal::PRESET { tellurion_core::petal::dark_share(w) } else { 0.5 })
            .num("tech", w.lead_tech()).num("civClade", w.civ_clade).bool("civSea", w.civ_clade != 0 && life::CLADES[w.civ_clade as usize].realm == life::Realm::Sea).num("nations", nations as u32).num("ark", w.ark).num("wish", w.wish).num("build", w.build)
                .num("qubits", w.qubits).num("reach", (0..w.polities.len()).filter(|&i| w.polities[i].alive).map(|i| hoops::reach(w, i)).max().unwrap_or(0) as u32).num("standing", hoops::standing(w)).raw("hoops", list(w.hoops.iter().map(|h| list([num(h.done), num(h.clade), num(h.nation), num(h.ruin)])))).bool("departed", w.departed)
            .raw("others", list(w.others.iter().map(|o| Obj::new().bool("here", o.here).num("flux", o.flux).num("peace", o.peace).num("wait", o.wait).num("acts", o.acts).end())))
            .raw("trials", self.trials()).num("sulphur", a.sulphur)
            .num("demand", w.econ.demand).num("met", w.econ.met).num("emissions", w.econ.emissions_ppm)
            .raw("supply", list(w.econ.supply.iter().map(|x| num(*x))))
            .raw("polities", list(w.polities.iter().enumerate().filter(|p| p.1.alive).map(|(i, p)| {
                let (lon, lat) = w.grid.lonlat(p.home as usize);
                Obj::new().num("id", i as u32).str("name", &p.name).num("tech", p.tech).num("pop", p.pop).num("cells", p.cells)
                    .num("unrest", p.unrest).num("war", p.war).num("clade", p.clade).num("want", p.want).str("lack", civ::WANTS[p.lack as usize]).num("pact", p.pact).bool("purge", p.purge)
                    .num("trade", w.trade[i].iter().sum::<f32>()).num("lon", lon).num("lat", lat).end()
            })))
            .raw("works", list(w.works.iter().map(|k| {
                let (lon, lat) = w.grid.lonlat(k.cell as usize);
                Obj::new().num("kind", k.kind).num("left", k.left).num("lon", lon).num("lat", lat).end()
            })))
            .raw("clue", self.clue()).raw("levers", list(w.p.0.iter().map(|x| num(*x)))).end()
    }

    /// Events since the last call.
    pub fn events(&mut self) -> String {
        let w = &mut self.w;
        let out = list(w.events[self.seen_events.min(w.events.len())..].iter().map(|e| {
            let o = Obj::new().num("tick", e.tick as f64).num("year", e.year).num("kind", e.kind as u8).num("level", e.level).str("cue", &e.cue).str("text", &e.text);
            match e.cell {
                Some(c) => {
                    let (lon, lat) = w.grid.lonlat(c as usize);
                    o.num("lon", lon).num("lat", lat).num("clade", w.clade[c as usize])
                }
                None => o,
            }.end()
        }));
        w.events.clear();
        self.seen_events = 0;
        out
    }

    /// The share of the globe in each biome, and of the land in each climate class.
    pub fn biomes(&self) -> String {
        let w = &self.w;
        let mut a = [0f32; life::NBIOMES + crops::FARMS.len() + petal::MEADOWS.len()];
        let mut k = [0f32; koppen::CLASSES.len()];
        for c in 0..w.grid.n() {
            if w.elev[c] >= w.sea {
                k[koppen::at(w, c)] += w.grid.area[c / w.grid.w];
            }
            a[layers::ground(w, c)] += w.grid.area[c / w.grid.w];
        }
        let ground = k.iter().sum::<f32>().max(1e-9);
        let biomes = list(a.iter().enumerate().map(|(i, v)| {
            let (n, c) = life::BIOMES.get(i).copied().unwrap_or_else(|| crops::FARMS.get(i - life::NBIOMES).map_or_else(|| petal::MEADOWS[i - life::NBIOMES - crops::FARMS.len()], |f| (f.0, f.2)));
            Obj::new().str("name", n).str("color", &format!("rgb({} {} {})", c[0], c[1], c[2])).num("share", *v).end()
        }));
        Obj::new().raw("biomes", biomes).raw("zones", list(k.iter().map(|v| num(*v / ground)))).end()
    }

    pub fn cell_at(&self, lon: f32, lat: f32) -> usize {
        let (lo, la) = (lon.to_radians(), lat.to_radians());
        self.w.grid.cell_of([la.cos() * lo.cos(), la.cos() * lo.sin(), la.sin()])
    }

    /// Everything known about one place.
    /// What a microphone at this place would need to know, on top of `inspect`: the wind, how much of the
    /// land about is shore, and the animals living near, commonest first, as [clade, share, kg, grade].
    pub fn surroundings(&self, c: usize) -> String {
        let w = &self.w;
        let c = c.min(w.grid.n() - 1);
        let (gw, gh) = (w.grid.w as i32, w.grid.h as i32);
        let (x, y) = (c as i32 % gw, c as i32 / gw);
        let r = (gw / 64).max(2);
        let (mut cells, mut wet) = (0f32, 0f32);
        let mut near = [(0f32, 0f32, 0f32); life::NCLADES];
        for dy in -r..=r {
            for dx in -r..=r {
                if dx * dx + dy * dy > r * r || !(0..gh).contains(&(y + dy)) {
                    continue;
                }
                let k = ((y + dy) * gw + (x + dx).rem_euclid(gw)) as usize;
                cells += 1.0;
                wet += (w.elev[k] < w.sea) as u8 as f32;
                let n = &mut near[w.clade[k] as usize];
                *n = (n.0 + w.pop[k], n.1 + w.pop[k] * w.mass[k], n.2.max(w.grade[k] as f32));
            }
        }
        let shore = 1.0 - (2.0 * wet / cells - 1.0).abs();
        let mut ids: Vec<usize> = (1..life::NCLADES).filter(|&i| near[i].0 > 0.0).collect();
        ids.sort_by(|&a, &b| near[b].0.total_cmp(&near[a].0));
        let animals = ids.iter().take(3).map(|&i| {
            let (pop, mass, grade) = near[i];
            list([i as f32, pop / cells, 10f32.powf(mass / pop), grade].iter().map(|x| num(*x)))
        });
        Obj::new().num("wind", flow::wind_at(w, c)).num("shore", shore).num("lava", w.magma).raw("animals", list(animals)).end()
    }
    pub fn inspect(&self, c: usize) -> String {
        let w = &self.w;
        let c = c.min(w.grid.n() - 1);
        let (lon, lat) = w.grid.lonlat(c);
        let sea = w.elev[c] < w.sea;
        let t = w.temp(c);
        let k = bio::canopy(w, c);
        let limits = ["", "temperature", "light", "water", "CO₂"];
        let mut o = Obj::new()
            .num("cell", c as u32).num("lon", lon).num("lat", lat).bool("sea", sea).num("elev", w.elev[c] - w.sea).num("temp", t)
            .num("seaTemp", w.cl[c][1]).num("rain", w.cl[c][3]).num("cloud", layers::cloud(w, c)).num("sun", w.sunlight(c)).num("ice", w.ice[c])
            .str("biome", life::BIOMES[life::biome(w, c) as usize].0).num("biomeId", life::biome(w, c) as u8).str("rock", chem::ROCKS[w.rock[c].min(4) as usize].0)
            .num("plate", w.plate[c] + 1).num("age", w.age[c]).num("thick", w.thick[c]).num("weath", w.weath[c]).num("peat", w.peat[c]).num("ooze", w.ooze[c]).num("coal", w.coal[c]).num("oil", w.oil[c]).num("worked", w.worked[c])
            .num("micro", w.micro[c]).num("flora", w.flora[c]).num("fungi", w.fungi[c]).num("npp", w.npp[c]).num("haze", w.haze[c]).num("mirror", if w.micro[c] + w.flora[c] > 0.01 { w.mirror[c] } else { 0.0 });
        if w.preset == petal::PRESET && !sea {
            if let Some(m) = petal::meadow(w, c) {
                o = o.str("meadow", petal::MEADOWS[m].0).num("meadowId", m as u32);
            }
            o = o.raw("blooms", list(petal::blooms(w, c).iter().map(|b| list([num(b.0), num(b.1), num(b.2)]))));
        } else if !sea && w.flora_stage > 0 {
            o = o.num("canopy", w.height[c]).num("canopyMax", k.height).num("plant", k.plant).num("biomass", k.biomass).str("limit", limits[k.limit as usize]);
        }
        if !sea && w.magma < 0.5 {
            // A year here, from midwinter to midwinter.
            let y = koppen::year(w, c);
            let (code, name, _) = koppen::CLASSES[koppen::classify(&y)];
            let turned = |m: &[f32; 12]| list((0..12).map(|i| num(m[(i + 6) % 12])));
            o = o.str("zone", code).str("zoneName", name).raw("months", turned(&y.temp)).raw("rains", turned(&y.rain));
        }
        if let Some(f) = crops::grown(w, c) {
            o = o.str("crops", crops::FARMS[f].1);
            if crops::farm(w, c).is_some() {
                o = o.str("farm", crops::FARMS[f].0).num("farmId", f as u32);
            }
        }
        let id = w.clade[c];
        if id > 0 {
            let kd = &life::CLADES[id as usize];
            let kg = 10f32.powf(w.mass[c]);
            let real = w.preset == kin::EARTH;
            let settled = w.polity[c] > 0;
            let own = if settled { kin::peoples(w)[id as usize] as usize } else { self.kind_at(c).unwrap_or(0) };
            if own != 0 { o = o.raw("kind", self.kind(own)) }
            // Beside people, whatever wild animal still finds room there.
            if let Some(k) = self.kind_at(c).filter(|&k| settled && k != own) { o = o.raw("beside", self.kind(k)) }
            o = o.str("clade", if settled { life::folk(real, id) } else { life::called(real, id).0 }).num("cladeId", id).str("cladeBlurb", life::called(real, id).1).str("grade", life::GRADES[w.grade[c] as usize]).num("gradeId", w.grade[c]).num("pop", w.pop[c])
                .num("mass", kg).str("way", match kd.way { life::Way::Green => "green", life::Way::Machine => "machine", life::Way::Grown => "grown", life::Way::Mirror => "mirror", life::Way::Animal => "animal" });
            // The rules of body size hold for things that eat.
            if !matches!(kd.way, life::Way::Green | life::Way::Machine) {
                o = o.num("watts", bio::metabolic_rate(kg, t, kd.endotherm)).num("generation", bio::generation_years(kg, t, kd.endotherm))
                    .num("density", w.pop[c] * bio::density(life::larder(w, id, c), kg, t, kd.endotherm));
            }
        }
        if w.polity[c] > 0 {
            let p = &w.polities[w.polity[c] as usize - 1];
            o = o.str("nation", &p.name).num("tech", p.tech).str("age", civ::AGES[(p.tech as usize).min(8)]).num("people", w.civ[c]);
        }
        if let Some(s) = self.atlas.scene(w, c) {
            o = o.str("scene", &s.name).str("sceneCue", &s.cue);
            if let Some(i) = s.town {
                o = o.raw("town", self.atlas.town(w, i));
            }
        }
        o.end()
    }
}

/// IEEE half float, for texture upload.
fn half(v: f32) -> u16 {
    let b = v.to_bits();
    let sign = ((b >> 16) & 0x8000) as u16;
    let e = ((b >> 23) & 0xff) as i32 - 112;
    if e <= 0 {
        return sign;
    }
    if e >= 31 {
        return sign | 0x7bff;
    }
    // The carry from rounding may spill into the exponent, which is exactly right.
    sign | (((e as u32) << 10 | (b & 0x7f_ffff) >> 13) as u16).saturating_add(((b >> 12) & 1) as u16).min(0x7bff)
}

#[cfg(test)]
mod tests {
    use super::*;
    fn back(h: u16) -> f32 {
        let (s, e, m) = (h >> 15, (h >> 10) & 31, h & 1023);
        let v = if e == 0 { 0.0 } else { (1.0 + m as f32 / 1024.0) * 2f32.powi(e as i32 - 15) };
        if s == 1 { -v } else { v }
    }
    #[test]
    fn half_floats() {
        for v in [0.0, 1.0, -1.0, 0.5, 8848.0, -5333.3, 65000.0, 0.001, 1.9999] {
            assert!((back(half(v)) - v).abs() <= v.abs() * 0.0006 + 1e-4, "{v} -> {}", back(half(v)));
        }
        assert!(back(half(1e9)).is_finite());
    }
    #[test]
    fn every_layer_paints_and_every_report_is_json() {
        for preset in 0..PRESETS.len() as u8 {
            let mut s = Sim::new(preset, 3.0, 256);
            for _ in 0..3 {
                s.w.tick();
            }
            for l in 0..layers::LAYERS.len() {
                assert_eq!(s.pack_overlay(l).len(), 256 * 128 * 4);
            }
            for f in 1..4 {
                let v = s.flow(f);
                assert!(v.len() == flow::FW * flow::FH * 2 && v.iter().all(|x| x.is_finite()));
            }
            for t in [s.stats(), s.events(), s.biomes(), s.pins(), s.towns().unwrap_or_default(), s.wild(true).unwrap_or_default(), s.inspect(9000), s.kinds(), s.surroundings(9000), catalogue()] {
                let (o, c) = (t.matches(['{', '[']).count(), t.matches(['}', ']']).count());
                assert!(o == c && !t.contains("NaN") && !t.contains("inf,"), "{t}");
            }
        }
    }
}
