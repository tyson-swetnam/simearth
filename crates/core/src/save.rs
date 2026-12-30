//! Exact binary snapshots. A loaded world continues tick for tick as the
//! original would have. All values little endian.

use crate::chem::Chem;
use crate::civ::{Economy, Polity};
use crate::geo::Plate;
use crate::kin::{self, Kin};
use crate::life::NCLADES;
use crate::moon::Moon;
use crate::params::COUNT;
use crate::world::{Hoop, Air, Work, World};

const MAGIC: &[u8; 4] = b"TLRN";
pub const VERSION: u32 = 11;
/// Version 2 knew fourteen clades and nothing of mirror life. It can still be read.
const CLADES_V2: usize = 14;

struct W(Vec<u8>);
impl W {
    fn u8(&mut self, v: u8) { self.0.push(v) }
    fn u32(&mut self, v: u32) { self.0.extend(v.to_le_bytes()) }
    fn u64(&mut self, v: u64) { self.0.extend(v.to_le_bytes()) }
    fn f(&mut self, v: f32) { self.0.extend(v.to_le_bytes()) }
    fn fs(&mut self, v: &[f32]) { v.iter().for_each(|x| self.f(*x)) }
    fn str(&mut self, s: &str) {
        self.u32(s.len() as u32);
        self.0.extend(s.as_bytes());
    }
}
struct R<'a>(&'a [u8]);
type Res<T> = Result<T, String>;
impl R<'_> {
    fn take(&mut self, n: usize) -> Res<&[u8]> {
        if self.0.len() < n {
            return Err("Save file is cut short".into());
        }
        let (a, b) = self.0.split_at(n);
        self.0 = b;
        Ok(a)
    }
    fn u8(&mut self) -> Res<u8> { Ok(self.take(1)?[0]) }
    fn u32(&mut self) -> Res<u32> { Ok(u32::from_le_bytes(self.take(4)?.try_into().unwrap())) }
    fn u64(&mut self) -> Res<u64> { Ok(u64::from_le_bytes(self.take(8)?.try_into().unwrap())) }
    fn f(&mut self) -> Res<f32> { Ok(f32::from_bits(self.u32()?)) }
    fn fs(&mut self, out: &mut [f32]) -> Res<()> {
        let b = self.take(out.len() * 4)?;
        for (o, x) in out.iter_mut().zip(b.chunks_exact(4)) {
            *o = f32::from_le_bytes(x.try_into().unwrap());
        }
        Ok(())
    }
    fn bytes(&mut self, out: &mut [u8]) -> Res<()> {
        out.copy_from_slice(self.take(out.len())?);
        Ok(())
    }
    fn count(&mut self, max: usize) -> Res<usize> {
        let n = self.u32()? as usize;
        if n > max { Err("Save file is damaged".into()) } else { Ok(n) }
    }
    fn str(&mut self) -> Res<String> {
        let n = self.count(256)?;
        String::from_utf8(self.take(n)?.to_vec()).map_err(|_| "Save file is damaged".into())
    }
}

/// Scalars in one place so writing and reading cannot drift apart.
macro_rules! scalars {
    ($w:expr) => {
        [
            &mut $w.dt, &mut $w.core_heat, &mut $w.magma, &mut $w.volcanic, &mut $w.ring, &mut $w.day_len,
            &mut $w.wander, &mut $w.water, &mut $w.permafrost, &mut $w.ice_gel, &mut $w.sea, &mut $w.steam,
            &mut $w.flora_progress, &mut $w.ark, &mut $w.flux,
        ]
    };
}
macro_rules! float_fields {
    ($w:expr) => {
        [
            &mut $w.thick, &mut $w.age, &mut $w.lava, &mut $w.elev, &mut $w.zonal, &mut $w.ice, &mut $w.micro,
            &mut $w.flora, &mut $w.peat, &mut $w.ooze, &mut $w.coal, &mut $w.oil, &mut $w.worked, &mut $w.pop, &mut $w.civ, &mut $w.haze,
            &mut $w.mass, &mut $w.fungi, &mut $w.npp, &mut $w.height, &mut $w.insol, &mut $w.pale,
        ]
    };
}
macro_rules! byte_fields {
    ($w:expr) => {
        [&mut $w.plate, &mut $w.clade, &mut $w.grade, &mut $w.polity, &mut $w.rock]
    };
}

impl World {
    pub fn save(&mut self) -> Vec<u8> {
        let mut o = W(Vec::with_capacity(self.grid.n() * 70));
        o.0.extend(MAGIC);
        o.u32(VERSION);
        o.u32(self.grid.w as u32);
        o.str(&self.name);
        o.u8(self.preset);
        o.u64(self.seed);
        o.u64(self.rng.0);
        o.u64(self.tick);
        o.u64(self.year.to_bits());
        o.u32(COUNT as u32);
        o.fs(&self.p.0);
        for s in scalars!(self) {
            o.f(*s);
        }
        let a = self.air;
        o.fs(&[a.n2, a.o2, a.co2, a.ch4, a.dust]);
        self.chem.to_array().iter().for_each(|x| o.u64(x.to_bits()));
        o.u32(self.guilds as u32);
        o.u8(self.oxidised);
        o.f(self.sea_temp);
        o.u32(self.impacts);
        o.u64(self.era.to_bits());
        self.laid.iter().for_each(|x| o.u64(x.to_bits()));
        o.f(self.dawn);
        o.u8(self.dawn_clade);
        for b in [self.flora_stage, self.civ_clade, self.departed as u8, self.won as u8] {
            o.u8(b);
        }
        o.0.extend(self.best_grade);
        o.u32(self.plates.len() as u32);
        for p in &self.plates {
            o.fs(&p.axis);
            o.fs(&[p.rate, p.acc]);
        }
        o.u32(self.plumes.len() as u32);
        self.plumes.iter().for_each(|p| o.fs(p));
        o.u32(self.moons.len() as u32);
        for m in &self.moons {
            o.str(&m.name);
            o.fs(&[m.mass, m.dist, m.incl, m.phase]);
        }
        o.u32(self.sparks.len() as u32);
        for s in &self.sparks {
            o.u32(s.0);
            o.f(s.1);
        }
        o.u32(self.works.len() as u32);
        for k in &self.works {
            o.u8(k.kind);
            o.u32(k.cell);
            o.f(k.left);
        }
        o.u32(self.polities.len() as u32);
        for p in &self.polities {
            o.str(&p.name);
            o.fs(&[p.tech, p.pop, p.unrest]);
            o.u32(p.cells);
            o.u32(p.home);
            o.u8(p.war);
            o.u8(p.alive as u8);
            o.u8(p.clade);
            o.f(p.want);
            o.u8(p.lack);
            o.u32(p.pact as u32 | (p.known as u32) << 16);
            o.u8(p.purge as u8);
        }
        o.fs(&self.minds);
        o.fs(self.apart.as_flattened());
        o.fs(self.trade.as_flattened());
        let e = self.econ;
        o.fs(&[e.demand, e.met, e.emissions_ppm]);
        o.fs(&e.supply);
        o.fs(&e.fuel);
        for v in float_fields!(self) {
            o.fs(v);
        }
        o.fs(self.cl.as_flattened());
        o.u8(self.mirror_tale);
        o.fs(&self.mirror);
        for v in byte_fields!(self) {
            o.0.extend(v.iter());
        }
        o.u8(!self.site.is_empty() as u8);
        o.fs(&self.fresh);
        o.fs(&self.site);
        o.u8(self.wish);
        o.u8(self.build);
        for h in self.hoops {
            o.f(h.done);
            o.u8(h.clade);
            o.u8(h.nation);
        }
        o.f(self.qubits);
        self.hoops.iter().for_each(|h| o.f(h.ruin));
        o.u8(self.kindled);
        let k = self.trials;
        let t = k.now;
        for b in [k.care, k.last, k.row, t.kind] {
            o.u8(b);
        }
        o.u32(k.stood as u32 | (k.fell as u32) << 16);
        o.u32(t.cell);
        o.fs(&[k.rest, k.sun, k.rain, k.aid, k.owed, t.age, t.left, t.size, t.from, t.held, self.air.sulphur]);
        for x in self.others {
            o.u8(x.here as u8);
            o.fs(&[x.flux, x.peace, x.wait]);
            o.u32(x.acts);
        }
        o.u8(self.aim);
        o.u64(self.kin_rng.0);
        o.u32(self.kins.len() as u32);
        for k in &self.kins {
            o.u32(k.parent as u32 | (k.heir as u32) << 16);
            for b in [k.clade, k.form, k.how, k.fate, k.grade] {
                o.u8(b);
            }
            o.u32(k.tag as u32);
            o.u32(k.real);
            o.u64(k.born.to_bits());
            o.u64(k.gone.to_bits());
            o.u32(k.place);
            o.fs(&[k.t, k.wet, k.mass, k.now, k.peak]);
        }
        self.kin.iter().for_each(|k| o.0.extend(k.to_le_bytes()));
        o.0
    }

    pub fn load(data: &[u8]) -> Result<World, String> {
        let mut r = R(data);
        if r.take(4)? != MAGIC {
            return Err("Not a Tellurion save".into());
        }
        let v = r.u32()?;
        if !(2..=VERSION).contains(&v) {
            return Err(format!("Save format {v} is not supported (this build reads 2 to {VERSION})"));
        }
        let width = r.u32()? as usize;
        if ![256, 512, 1024].contains(&width) {
            return Err("Save file is damaged".into());
        }
        let name = r.str()?;
        let mut w = World::blank(&name, 0, width);
        let n = w.grid.n();
        w.preset = r.u8()?.min(crate::scenario::PRESETS.len() as u8 - 1);
        w.seed = r.u64()?;
        w.rng.0 = r.u64()?;
        w.tick = r.u64()?;
        w.year = f64::from_bits(r.u64()?);
        if r.u32()? as usize != COUNT {
            return Err("Save file has a different set of levers".into());
        }
        r.fs(&mut w.p.0)?;
        for s in scalars!(w) {
            *s = r.f()?;
        }
        w.air = Air { n2: r.f()?, o2: r.f()?, co2: r.f()?, ch4: r.f()?, dust: r.f()?, sulphur: 0.0 };
        let mut chem = [0f64; Chem::N];
        for x in chem.iter_mut() {
            *x = f64::from_bits(r.u64()?);
        }
        w.chem = Chem::from_array(&chem);
        w.guilds = r.u32()? as u16;
        w.oxidised = r.u8()?;
        w.sea_temp = r.f()?;
        w.impacts = r.u32()?;
        w.era = f64::from_bits(r.u64()?);
        w.laid = [f64::from_bits(r.u64()?), f64::from_bits(r.u64()?)];
        w.dawn = r.f()?;
        w.dawn_clade = r.u8()?.min(NCLADES as u8 - 1);
        w.flora_stage = r.u8()?.min(4);
        w.civ_clade = r.u8()?.min(NCLADES as u8 - 1);
        w.departed = r.u8()? != 0;
        w.won = r.u8()? != 0;
        r.bytes(&mut w.best_grade[..if v == 2 { CLADES_V2 } else { NCLADES }])?;
        for _ in 0..r.count(16)? {
            w.plates.push(Plate { axis: [r.f()?, r.f()?, r.f()?], rate: r.f()?, acc: r.f()? });
        }
        for _ in 0..r.count(64)? {
            w.plumes.push([r.f()?, r.f()?, r.f()?]);
        }
        for _ in 0..r.count(16)? {
            w.moons.push(Moon { name: r.str()?, mass: r.f()?, dist: r.f()?, incl: r.f()?, phase: r.f()? });
        }
        for _ in 0..r.count(100_000)? {
            w.sparks.push((r.u32()?, r.f()?));
        }
        for _ in 0..r.count(64)? {
            w.works.push(Work { kind: r.u8()?, cell: r.u32()?, left: r.f()? });
        }
        for _ in 0..r.count(crate::civ::MAX_POLITIES)? {
            let mut p = Polity {
                name: r.str()?, tech: r.f()?.clamp(0.0, 8.0), pop: r.f()?, unrest: r.f()?,
                cells: r.u32()?, home: r.u32()?, war: r.u8()?, alive: r.u8()? != 0, ..Default::default()
            };
            // Before version 4 there was one kind of people on a world.
            if v > 3 {
                p.clade = r.u8()?.min(NCLADES as u8 - 1);
                p.want = r.f()?;
                p.lack = r.u8()?.min(3);
                let bits = r.u32()?;
                (p.pact, p.known) = (bits as u16, (bits >> 16) as u16);
                p.purge = r.u8()? != 0;
            } else {
                p.clade = w.civ_clade;
            }
            w.polities.push(p);
        }
        if v > 3 {
            r.fs(&mut w.minds)?;
            r.fs(w.apart.as_flattened_mut())?;
            r.fs(w.trade.as_flattened_mut())?;
        }
        w.econ = Economy { demand: r.f()?, met: r.f()?, emissions_ppm: r.f()?, supply: [0.0; 5], fuel: [0.0; 4] };
        r.fs(&mut w.econ.supply)?;
        r.fs(&mut w.econ.fuel)?;
        for v in float_fields!(w) {
            r.fs(v)?;
        }
        r.fs(w.cl.as_flattened_mut())?;
        if v > 2 {
            w.mirror_tale = r.u8()?.min(crate::mirror::GONE);
            r.fs(&mut w.mirror)?;
        }
        for v in byte_fields!(w) {
            r.bytes(v)?;
        }
        // Before version 5 nobody had looked at the rivers. The next step will.
        if v > 4 && r.u8()? != 0 {
            (w.fresh, w.site) = (vec![0.0; n], vec![0.0; n]);
            r.fs(&mut w.fresh)?;
            r.fs(&mut w.site)?;
        }
        if v > 5 {
            (w.wish, w.build) = (r.u8()?.min(crate::civ::SUN_RING), r.u8()?.min(crate::civ::SUN_RING));
            // The ring round the sun, and what it takes to fly one, came with version 7.
            let n = if v > 6 { 3 } else { 2 };
            for h in &mut w.hoops[..n] {
                *h = Hoop { ruin: 0.0, done: r.f()?.clamp(0.0, 3.0), clade: r.u8()?.min(NCLADES as u8 - 1), nation: r.u8()? };
            }
            if v > 6 {
                w.qubits = r.f()?.clamp(0.0, 1.0);
                for h in &mut w.hoops {
                    h.ruin = r.f()?.clamp(0.0, 1.0);
                }
                w.kindled = r.u8()?;
            }
        }
        // Before version 8 nothing went wrong unless the player saw to it.
        if v > 7 {
            let k = &mut w.trials;
            (k.care, k.last, k.row) = (r.u8()?.min(2), r.u8()?, r.u8()?);
            k.now.kind = r.u8()?.min(crate::trials::BLIGHT);
            let tally = r.u32()?;
            (k.stood, k.fell) = (tally as u16, (tally >> 16) as u16);
            k.now.cell = r.u32()?;
            let t = &mut k.now;
            for x in [&mut k.rest, &mut k.sun, &mut k.rain, &mut k.aid, &mut k.owed, &mut t.age, &mut t.left, &mut t.size, &mut t.from, &mut t.held, &mut w.air.sulphur] {
                *x = r.f()?;
            }
        }
        if v > 8 {
            for x in &mut w.others {
                *x = crate::others::Other { here: r.u8()? != 0, flux: r.f()?, peace: r.f()?, wait: r.f()?, acts: r.u32()? };
            }
        }
        if v > 9 {
            w.aim = r.u8()?.min(crate::aims::count(w.preset) as u8);
        }
        if v > 10 {
            w.kin_rng.0 = r.u64()?;
            for _ in 0..r.count(u16::MAX as usize)? {
                let both = r.u32()?;
                let mut k = Kin { parent: both as u16, heir: (both >> 16) as u16, clade: r.u8()?, form: r.u8()?, how: r.u8()?, fate: r.u8()?, grade: r.u8()?.min(6), tag: r.u32()? as u16, real: r.u32()?,
                    born: f64::from_bits(r.u64()?), gone: f64::from_bits(r.u64()?), place: r.u32()?, t: 0.0, wet: 0.0, mass: 0.0, now: 0.0, peak: 0.0 };
                for x in [&mut k.t, &mut k.wet, &mut k.mass, &mut k.now, &mut k.peak] {
                    *x = r.f()?;
                }
                if !kin::sound(&k, w.kins.len(), n) {
                    return Err("Save file is damaged".into());
                }
                w.kins.push(k);
            }
            for (k, b) in w.kin.iter_mut().zip(r.take(n * 2)?.chunks_exact(2)) {
                *k = u16::from_le_bytes([b[0], b[1]]);
            }
            if w.kin.iter().any(|&k| k != 0 && k as usize >= w.kins.len()) || w.kins.iter().any(|k| k.heir as usize >= w.kins.len()) {
                return Err("Save file is damaged".into());
            }
        }
        // Indices are used unchecked by the simulation, so vet them here.
        let (np, nq) = (w.plates.len() as u8, w.polities.len() as u8);
        let ok = np > 0
            && w.plate.iter().all(|&p| p < np)
            && w.polity.iter().all(|&p| p <= nq)
            && w.clade.iter().all(|&c| c < NCLADES as u8)
            && w.grade.iter().all(|&g| g <= 6)
            && w.mirror.iter().all(|m| (0.0..=1.0).contains(m))
            && w.rock.iter().all(|&g| g <= 4)
            && w.polities.iter().all(|p| p.war <= nq && (p.home as usize) < n)
            && (w.trials.now.cell as usize) < n
            && w.sparks.iter().all(|s| (s.0 as usize) < n)
            && w.works.iter().all(|s| (s.cell as usize) < n);
        if !ok {
            return Err("Save file is damaged".into());
        }
        w.measure();
        // Before version 11 nobody had told the kinds apart.
        if v < 11 {
            kin::stock(&mut w, false);
        }
        if v < 10 {
            crate::aims::settle(&mut w);
        }
        Ok(w)
    }
}
