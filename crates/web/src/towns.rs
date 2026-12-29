//! Towns and the roads between them, worked out from where people live.
//!
//! The simulation knows how many live in each cell and who holds it, not where the houses stand.
//! This picks the places, remembers them while people stay, and finds each road its way over the
//! ground. It is only for show: nothing here is saved or feeds back into the world.

use crate::json::{Obj, list, num};
use std::collections::{BinaryHeap, HashMap};
use tellurion_core::grid::{dot, normalize};
use tellurion_core::life::{CLADES, Realm};
use tellurion_core::World;

/// How much longer a way round by other roads may be before a road of its own is built.
const STRETCH: f32 = 1.45;
const MOST: usize = 170;
/// Path searches in one update, so that a new continent of towns never stalls the simulation.
const SEARCHES: usize = 60;
/// What a road is for: over ground, by ship, by airship.
const BY_LAND: u8 = 0;
const BY_SEA: u8 = 1;
const BY_AIR: u8 = 2;
/// A land route surveyed again for rails, which may go under a range instead of round it.
const BY_RAIL: u8 = 3;
const RAILS: f32 = 5.25;

struct Town {
    id: u32,
    cell: usize,
    clade: u8,
    polity: u8,
    capital: bool,
    tech: f32,
    size: f32,
    realm: Realm,
    /// A cell of open water beside it, for ships.
    port: Option<usize>,
}
/// A surveyed route in degrees, and which stretches of it, by index of point, are tunnels.
#[derive(Clone, PartialEq, Debug)]
struct Way {
    line: Vec<[f32; 2]>,
    under: Vec<[usize; 2]>,
}
struct Road {
    a: usize,
    b: usize,
    key: Key,
    by: u8,
}
type Key = (u32, u32, u8);

/// What stands where people live, by age, on land and in the sea. The first is for places between towns.
const STANDS: [[&str; 9]; 2] = [
    ["Homesteads", "Camp", "Village", "Walled town", "Market town", "Mill town", "City", "Metropolis", "Starward city"],
    ["Scattered burrows", "Kelp camp", "Reef village", "Walled reef", "Current market", "Vent works", "Deep city", "Sea metropolis", "Starward deep"],
];
/// What a square of peopled land looks like: for its card.
pub struct Scene {
    pub name: String,
    /// Which picture shows it.
    pub cue: String,
    pub town: Option<usize>,
}
#[derive(Default)]
pub struct Atlas {
    towns: Vec<Town>,
    /// Way of each road tried so far as degrees, or `None` where there is no way through.
    ways: HashMap<Key, Option<Way>>,
    next: u32,
    last: String,
    /// How built-up each cell is, 0 to 1, where great cities have run together. Empty before there are any.
    sprawl: Vec<f32>,
}

fn angle(w: &World, a: usize, b: usize) -> f32 {
    dot(w.grid.dir[a], w.grid.dir[b]).clamp(-1.0, 1.0).acos()
}
/// How far apart towns stand, closing up as the ages pass.
fn spacing(tech: f32) -> f32 {
    let at = [(1.0, 0.17), (2.3, 0.125), (3.5, 0.095), (5.0, 0.072), (7.0, 0.056)];
    let i = at.iter().rposition(|p| tech >= p.0).unwrap_or(0).min(at.len() - 2);
    let f = ((tech - at[i].0) / (at[i + 1].0 - at[i].0)).clamp(0.0, 1.0);
    at[i].1 + (at[i + 1].1 - at[i].1) * f
}

impl Atlas {
    /// Bring the map up to date. Returns it as JSON if it changed.
    pub fn update(&mut self, w: &World) -> Option<String> {
        self.settle(w);
        let roads = self.link(w);
        self.spread(w, &roads);
        let out = self.write(w, &roads);
        (out != self.last).then(|| {
            self.last = out.clone();
            out
        })
    }

    /// What people have made of a place, if any live there or have left something behind.
    pub fn scene(&self, w: &World, c: usize) -> Option<Scene> {
        if w.polity[c] == 0 {
            // Fields that nobody holds any more, not yet grown over.
            let left = w.worked[c] > 0.03 && w.elev[c] >= w.sea && w.ice[c] < 1.0;
            return left.then(|| Scene { name: "Ruins".into(), cue: "town.ruins".into(), town: None });
        }
        let p = &w.polities[w.polity[c] as usize - 1];
        if p.tech < 1.0 || w.civ[c] <= 0.0 {
            return None;
        }
        let sea = (CLADES[p.clade as usize].realm == Realm::Sea) as usize;
        let set = ["town", "deep"][sea];
        // A town is drawn larger than the square it stands on, and a click on any of it means the town.
        let reach = (0.3 * spacing(p.tech)).max(0.75 * std::f32::consts::PI / w.grid.h as f32);
        let town = (0..self.towns.len()).filter(|&i| self.towns[i].polity == w.polity[c]).map(|i| (angle(w, self.towns[i].cell, c), i))
            .filter(|t| t.0 < reach).min_by(|a, b| a.0.total_cmp(&b.0)).map(|t| t.1);
        let Some(i) = town else {
            return Some(Scene { name: STANDS[sea][0].into(), cue: format!("{set}.0"), town });
        };
        let t = &self.towns[i];
        let stage = (p.tech as usize).min(8);
        let name = if stage >= 6 && t.size < 0.2 && !t.capital { ["Town", "Sea town"][sea] } else { STANDS[sea][stage] };
        // Trouble shows before anything else does. War shows in the capital and wherever the enemy is near.
        let front = |t: &Town| t.capital || self.towns.iter().any(|o| o.polity == p.war && angle(w, o.cell, t.cell) < 0.3);
        let trouble = if p.war > 0 && front(t) {
            Some(("war", "at war"))
        } else if p.unrest > 0.55 {
            Some(("revolt", "in revolt"))
        } else if p.want > 0.35 && p.lack == 1 {
            Some(("hunger", "going hungry"))
        } else if p.want > 0.35 && p.lack == 3 {
            // Before there are lamps to go out, a town short of fuel looks much as it did.
            Some(if p.tech < 6.0 { ("", "without fuel") } else { ("dark", "without power") })
        } else {
            None
        };
        Some(match trouble {
            Some(("", how)) => Scene { name: format!("{name} {how}"), cue: format!("{set}.{stage}"), town },
            Some((cue, how)) => Scene { name: format!("{name} {how}"), cue: format!("{set}.{cue}"), town },
            None => Scene { name: name.into(), cue: format!("{set}.{stage}"), town },
        })
    }
    pub fn sprawl(&self, c: usize) -> f32 {
        self.sprawl.get(c).copied().unwrap_or(0.0)
    }
    /// Suburbs: round every large town once there are engines, and along the road to the next one
    /// when both are large and near, until a whole coast is one city.
    fn spread(&mut self, w: &World, roads: &[Road]) {
        self.sprawl.clear();
        let bulk = |t: &Town| {
            let grown = ((t.tech - 5.3) / 1.9).clamp(0.0, 1.0);
            grown * ((t.size - 0.25) / 1.1 + 0.3 * t.capital as u8 as f32).clamp(0.0, 1.0)
        };
        if self.towns.iter().all(|t| bulk(t) <= 0.0) {
            return;
        }
        let mut map = vec![0f32; w.grid.n()];
        for t in &self.towns {
            let b = bulk(t);
            if b > 0.0 {
                daub(w, &mut map, spot(w, t.cell), 0.013 + 0.022 * b, 0.45 + 0.55 * b);
            }
        }
        // The fullest neighbours run together, few at first and more as the ages pass.
        let mut near: Vec<(f32, f32, &Road)> = roads.iter().filter(|r| r.by == BY_LAND).filter_map(|r| {
            let (a, b) = (&self.towns[r.a], &self.towns[r.b]);
            let grown = ((a.tech.min(b.tech) - 5.6) / 1.6).clamp(0.0, 1.0);
            let far = angle(w, a.cell, b.cell);
            (grown > 0.0 && far < 0.11).then(|| ((a.size * b.size).sqrt() * (1.0 + a.capital as u8 as f32 * 0.15) / (0.04 + far), grown, r))
        }).collect();
        near.sort_by(|a, b| b.0.total_cmp(&a.0));
        let all = near.len() as f32;
        for (i, (_, grown, r)) in near.iter().enumerate() {
            let pull = grown.sqrt() * ((0.08 + 0.16 * grown - i as f32 / all) / 0.08).clamp(0.0, 1.0);
            if pull > 0.0 {
                for p in self.ways[&r.key].iter().flat_map(|w| &w.line) {
                    daub(w, &mut map, unit(p[0], p[1]), 0.016 + 0.016 * pull, 0.35 + 0.6 * pull);
                }
            }
        }
        self.sprawl = map;
    }

    fn settle(&mut self, w: &World) {
        let g = &w.grid;
        let tech = |c: usize| if w.polity[c] == 0 { 0.0 } else { w.polities[w.polity[c] as usize - 1].tech };
        // People per cell of a 256 by 128 map, over the cell and its neighbours.
        let dense = |c: usize| {
            let near: f32 = (0..8).map(|k| g.nb(c, k)).map(|n| w.civ[n] / g.area[n / g.w]).sum();
            (0.5 * w.civ[c] / g.area[c / g.w] + 0.0625 * near) / 32768.0
        };
        if w.civ_clade == 0 {
            self.towns.clear();
            self.ways.clear();
            return;
        }
        // Places empty out only when most people have gone.
        self.towns.retain_mut(|t| {
            t.capital = false;
            t.polity = w.polity[t.cell];
            // A town taken by another kind is rebuilt in their way.
            if t.polity != 0 {
                t.clade = w.polities[t.polity as usize - 1].clade;
            }
            t.tech = tech(t.cell);
            t.size = dense(t.cell);
            t.polity != 0 && t.tech >= 1.0 && t.size > 0.012
        });
        let mut add = |towns: &mut Vec<Town>, cell: usize, capital: bool, size: f32| {
            self.next += 1;
            let polity = w.polity[cell];
            let clade = w.polities[polity as usize - 1].clade;
            let realm = CLADES[clade as usize].realm;
            let port = if realm == Realm::Sea { None } else { harbour(w, cell) };
            towns.push(Town { id: self.next, cell, clade, polity, capital, tech: tech(cell), size, realm, port });
        };
        for (i, p) in w.polities.iter().enumerate().filter(|p| p.1.alive && p.1.tech >= 1.0) {
            let home = p.home as usize;
            if w.polity[home] as usize != i + 1 {
                continue;
            }
            let reach = 0.45 * spacing(p.tech);
            match self.towns.iter_mut().filter(|t| t.polity as usize == i + 1).find(|t| angle(w, t.cell, home) < reach) {
                Some(t) => t.capital = true,
                None => add(&mut self.towns, home, true, dense(home)),
            }
        }
        // Then the fullest places that are not too near another town.
        let mut free: Vec<(f32, usize)> = (0..g.n()).filter(|&c| w.civ[c] > 0.0 && tech(c) >= 1.0).filter_map(|c| {
            let v = dense(c);
            // Rivers, bays and good fields draw a town; a little chance, the same every time, does the rest.
            let luck = (c as u32).wrapping_mul(2_654_435_761) >> 24;
            (v > 0.03).then_some((v * w.site.get(c).copied().unwrap_or(1.0) * (0.85 + luck as f32 / 850.0), c))
        }).collect();
        free.sort_unstable_by(|a, b| b.0.total_cmp(&a.0));
        for (_, c) in free {
            if self.towns.len() >= MOST {
                break;
            }
            // Rich country carries towns close together, poor country few and far.
            let site = w.site.get(c).copied().unwrap_or(1.0);
            let limit = (spacing(tech(c)) * (1.75 - 0.65 * site).clamp(0.6, 1.5)).cos();
            if self.towns.iter().all(|t| dot(g.dir[t.cell], g.dir[c]) < limit) {
                add(&mut self.towns, c, false, dense(c));
            }
        }
        if self.towns.len() > MOST {
            self.towns.sort_by(|a, b| (b.capital, b.size).partial_cmp(&(a.capital, a.size)).unwrap());
            self.towns.truncate(MOST);
        }
    }

    /// Which towns are joined: short links first, and a longer one only where going round is far worse.
    fn link(&mut self, w: &World) -> Vec<Road> {
        let t = &self.towns;
        let peace = |a: &Town, b: &Town| {
            a.realm == b.realm && a.polity == b.polity || a.realm == b.realm && (a.tech.min(b.tech) >= 3.0 && w.polities[a.polity as usize - 1].war != b.polity && w.polities[b.polity as usize - 1].war != a.polity)
        };
        let mut pairs = vec![];
        for i in 0..t.len() {
            if t[i].tech < 2.0 {
                continue;
            }
            let far = 3.2 * spacing(t[i].tech);
            let mut near: Vec<(f32, usize)> = (0..t.len()).filter(|&k| k != i && t[k].tech >= 2.0 && peace(&t[i], &t[k]))
                .map(|k| (angle(w, t[i].cell, t[k].cell), k)).filter(|x| x.0 < far).collect();
            near.sort_unstable_by(|a, b| a.0.total_cmp(&b.0));
            pairs.extend(near.into_iter().take(7).map(|(d, k)| (d, i.min(k), i.max(k))));
        }
        pairs.sort_unstable_by(|a, b| a.0.total_cmp(&b.0).then((a.1, a.2).cmp(&(b.1, b.2))));
        pairs.dedup_by(|a, b| (a.1, a.2) == (b.1, b.2));
        let mut joined: Vec<Vec<(usize, f32)>> = vec![vec![]; t.len()];
        let mut roads = vec![];
        let mut budget = SEARCHES;
        for (d, a, b) in pairs {
            if round(&joined, a, b, d * STRETCH) {
                continue;
            }
            let rail = t[a].tech.min(t[b].tech) >= RAILS && t[a].realm != Realm::Sea;
            let pair = (t[a].id.min(t[b].id), t[a].id.max(t[b].id));
            let mut key = (pair.0, pair.1, if rail { BY_RAIL } else { BY_LAND });
            if !self.ways.contains_key(&key) {
                if budget > 0 {
                    budget -= 1;
                    let boss = if t[b].size > t[a].size { b } else { a };
                    self.ways.insert(key, way(w, t[boss].realm, t[a].cell, t[b].cell, rail));
                } else {
                    // The old road serves until the surveyors come.
                    key.2 = BY_LAND;
                    if !self.ways.contains_key(&key) {
                        continue;
                    }
                }
            }
            if self.ways[&key].is_some() {
                joined[a].push((b, d));
                joined[b].push((a, d));
                roads.push(Road { a, b, key, by: BY_LAND });
            }
        }
        // Ships and airships between places the roads do not join well: each great town to a few others.
        for (by, from, most, far) in [(BY_SEA, 4.0, 34, [0.35, 0.8, 1.5, 2.6]), (BY_AIR, 5.75, 14, [0.0, 0.9, 1.2, 1.6])] {
            let mut great: Vec<usize> = (0..t.len()).filter(|&i| t[i].tech >= from && (by == BY_AIR || t[i].port.is_some())).collect();
            great.sort_by(|&a, &b| (t[b].capital, t[b].size, t[b].id).partial_cmp(&(t[a].capital, t[a].size, t[a].id)).unwrap());
            great.truncate(most);
            let mut lines: Vec<(usize, usize)> = vec![];
            for &a in &great {
                let far = far[((t[a].tech - 4.0) as usize).min(3)];
                let mut to: Vec<(f32, usize)> = great.iter().filter(|&&b| b != a && trading(w, &t[a], &t[b]))
                    .map(|&b| (angle(w, t[a].cell, t[b].cell), b))
                    // A road already does what a ship along the same coast would.
                    .filter(|&(d, b)| d < far && if by == BY_AIR { d > 0.25 } else { d > 0.12 && !(d < 0.35 && round(&joined, a, b, d * 1.6)) }).collect();
                to.sort_unstable_by(|x, y| x.0.total_cmp(&y.0));
                // The nearest two, and one a long way off.
                let long = to.get(to.len() * 2 / 3).copied();
                lines.extend(to.iter().take(2).copied().chain(long).map(|x| (a.min(x.1), a.max(x.1))));
            }
            lines.sort_unstable();
            lines.dedup();
            for (a, b) in lines {
                let key = (t[a].id.min(t[b].id), t[a].id.max(t[b].id), by);
                if !self.ways.contains_key(&key) {
                    if budget == 0 {
                        break;
                    }
                    budget -= if by == BY_AIR { 0 } else { budget.min(3) };
                    let line = if by == BY_AIR { Some(Way { line: leg(&[spot(w, t[a].cell), spot(w, t[b].cell)]), under: vec![] }) } else { sail(w, &t[a], &t[b]) };
                    self.ways.insert(key, line);
                }
                if self.ways[&key].is_some() {
                    roads.push(Road { a, b, key, by });
                }
            }
        }
        // Forget the ways to places that are gone.
        if self.ways.len() > 1500 {
            let here: std::collections::HashSet<u32> = t.iter().map(|t| t.id).collect();
            self.ways.retain(|k, _| here.contains(&k.0) && here.contains(&k.1));
        }
        roads
    }

    /// One town, as the map is told of it.
    pub fn town(&self, w: &World, i: usize) -> String {
        let fine = |v: f32| num((v * 100.0).round() as f64 / 100.0);
        // A people short of power sits in the dark.
        let power = (0.35 + 0.65 * w.econ.met).min(1.0);
        {
            let t = &self.towns[i];
            let [lon, lat] = degrees(spot(w, t.cell));
            let full = t.size.max(0.0).sqrt().min(1.0);
            let size = if t.tech < 2.3 { 0.35 * full } else { 1.0 + 1.1 * ((t.tech - 2.3) / 4.0).min(1.0) + 1.2 * full + 0.7 * t.capital as u8 as f32 };
            let size = if t.tech < 3.85 { size.min(2.4) } else { size.min(4.0) };
            let lit = if t.tech >= 5.5 { power } else { 1.0 };
            // Steps coarse enough that the map is not sent again for every birth.
            list([fine(lon), fine(lat), num(t.clade), num((size * 4.0).round() as f64 / 4.0), num(t.polity - 1), num(t.capital as u8),
                num((t.tech * 5.0).floor() as f64 / 5.0), num((lit * 5.0).round() as f64 / 5.0)])
        }
    }
    fn write(&self, w: &World, roads: &[Road]) -> String {
        let fine = |v: f32| num((v * 100.0).round() as f64 / 100.0);
        let towns = (0..self.towns.len()).map(|i| self.town(w, i));
        let roads = roads.iter().map(|r| {
            let (a, b) = (&self.towns[r.a], &self.towns[r.b]);
            let tech = a.tech.min(b.tech);
            // Path, cart track, paved road, railway, lit railway, fast line.
            let grade = [2.65, 3.15, 5.25, 5.75, 7.15].iter().filter(|x| tech >= **x).count() as u8;
            let way = self.ways[&r.key].as_ref().unwrap();
            Obj::new().num("by", r.by).num("t", (tech * 5.0).floor() as f64 / 5.0).num("n", b.polity - 1).num("g", grade).raw("p", list(way.line.iter().flatten().map(|v| fine(*v)))).raw("u", list(way.under.iter().flatten().map(|v| num(*v as u32)))).end()
        });
        Obj::new().raw("towns", list(towns)).raw("roads", list(roads)).end()
    }
}

/// Raise the map to `most` at a point, falling to nothing `reach` radians away. Land only.
fn daub(w: &World, map: &mut [f32], at: [f32; 3], reach: f32, most: f32) {
    let g = &w.grid;
    let c = g.cell_of(at);
    let grain = std::f32::consts::PI / g.h as f32;
    let up = (reach / grain).ceil() as isize + 1;
    let across = ((reach / grain / g.cos[c / g.w].max(0.1)).ceil() as isize + 1).min(g.w as isize / 4);
    for dj in -up..=up {
        for di in -across..=across {
            let k = g.off(c, di, dj);
            let far = dot(at, g.dir[k]).clamp(-1.0, 1.0).acos();
            if w.elev[k] >= w.sea {
                // On a coarse map even a small place marks the cell it stands in.
                map[k] = map[k].max(most * (1.25 - far / reach.max(0.8 * grain)).clamp(0.0, 1.0));
            }
        }
    }
}
/// Whether `b` can already be reached from `a` within `limit`.
fn round(joined: &[Vec<(usize, f32)>], a: usize, b: usize, limit: f32) -> bool {
    let mut best: HashMap<usize, f32> = HashMap::from([(a, 0.0)]);
    let mut open = vec![(a, 0.0f32)];
    while let Some((i, d)) = open.pop() {
        if d > best[&i] {
            continue;
        }
        for &(k, l) in &joined[i] {
            let n = d + l;
            if n <= limit && n < *best.get(&k).unwrap_or(&f32::MAX) {
                if k == b {
                    return true;
                }
                best.insert(k, n);
                open.push((k, n));
            }
        }
    }
    false
}

/// Whether goods may pass: one nation, or two that are not at war and do trade.
fn trading(w: &World, a: &Town, b: &Town) -> bool {
    let (p, q) = (a.polity as usize - 1, b.polity as usize - 1);
    p == q || (w.trade[p][q] > 0.05 && w.polities[p].war as usize != q + 1 && w.polities[q].war as usize != p + 1)
}
/// Open water within a few cells of a town.
fn harbour(w: &World, c: usize) -> Option<usize> {
    let r = (w.grid.w / 128).max(2) as isize;
    (-r..=r).flat_map(|dj| (-r..=r).map(move |di| (di, dj))).map(|(di, dj)| w.grid.off(c, di, dj))
        .filter(|&x| w.elev[x] < w.sea - 20.0 && w.ice[x] < 5.0)
        // Somewhere a ship can get out of.
        .filter(|&x| (0..8).filter(|&k| w.elev[w.grid.nb(x, k)] < w.sea).count() >= 4)
        .min_by(|&a, &b| angle(w, a, c).total_cmp(&angle(w, b, c)))
}
/// Where in its cell a thing stands: off the middle, always the same way, so that nothing lines up with the map's rows.
pub fn spot(w: &World, c: usize) -> [f32; 3] {
    let h = (c as u32).wrapping_mul(2_654_435_761);
    let part = |n: u32| ((h >> n & 255) as f32 / 255.0 - 0.5) * 0.56;
    let (lon, lat) = w.grid.lonlat(c);
    unit(lon + part(8) * 360.0 / w.grid.w as f32, (lat + part(20) * 180.0 / w.grid.h as f32).clamp(-89.9, 89.9))
}
pub fn unit(lon: f32, lat: f32) -> [f32; 3] {
    let (lo, la) = (lon.to_radians(), lat.to_radians());
    [la.cos() * lo.cos(), la.cos() * lo.sin(), la.sin()]
}
fn sail(w: &World, a: &Town, b: &Town) -> Option<Way> {
    let mut way = way(w, Realm::Sea, a.port?, b.port?, false)?;
    way.line.insert(0, degrees(spot(w, a.cell)));
    way.line.push(degrees(spot(w, b.cell)));
    Some(way)
}

/// Gradient the road builders put up with, metres of climb to a metre along, on a map of this grain.
fn grade_limit(w: &World) -> f32 {
    0.0045 * (w.grid.w as f32 / 256.0).sqrt()
}
/// How much worse each stretch over ground is than the level, 1 for easy going.
fn toil(w: &World, from: f32, to: f32, step: f32, wild: bool) -> f32 {
    let slope = (to - from).abs() / (step * 6.371e6).max(1.0);
    1.0 + 1.6 * (slope / grade_limit(w)).min(4.0).powf(1.5) + 1.4 * ((to.max(from) - w.sea - 1800.0) / 2500.0).clamp(0.0, 1.0) + if wild { 0.15 } else { 0.0 }
}

/// The easiest way from one cell to another. The cells are only a sieve: the way itself is made of
/// straight lines (great circles) between the few places where it has to turn, for a mountain or a coast.
fn way(w: &World, realm: Realm, from: usize, to: usize, rail: bool) -> Option<Way> {
    let g = &w.grid;
    let sea = realm == Realm::Sea;
    let open = |c: usize| match realm {
        Realm::Sea => w.elev[c] < w.sea,
        Realm::Land => w.elev[c] >= w.sea && w.ice[c] < 300.0,
        Realm::Shore => w.elev[c] >= w.sea - 250.0 && w.ice[c] < 300.0,
    };
    // An engineer's step through rock costs the same however high the mountain, but dear.
    let bore = |x: f32| if rail { x.min(2.6) } else { x };
    let straight = angle(w, from, to);
    let limit = straight * if sea { 2.8 } else { 6.0 } + 0.06;
    let mut best: HashMap<usize, (f32, usize)> = HashMap::from([(from, (0.0, from))]);
    let mut heap = BinaryHeap::new();
    // Millionths of a radian, negated, make an ordered key for the heap.
    let rank = |x: f32| -((x * 1e6) as i64);
    heap.push((rank(straight), from));
    let mut seen = 0;
    let mut there = false;
    while let Some((_, c)) = heap.pop() {
        seen += 1;
        if seen > 24_000 {
            break;
        }
        if c == to {
            there = true;
            break;
        }
        let d = best[&c].0;
        for k in 0..8 {
            let n = g.nb(c, k);
            if !open(n) && n != to {
                continue;
            }
            let step = angle(w, c, n);
            let nd = d + step * if sea { 1.0 } else { bore(toil(w, w.elev[c], w.elev[n], step, w.flora[n] > 0.8)) };
            if nd < limit && nd < best.get(&n).map_or(f32::MAX, |b| b.0) {
                best.insert(n, (nd, c));
                heap.push((rank(nd + angle(w, n, to)), n));
            }
        }
    }
    if !there {
        return None;
    }
    let mut cells = vec![to];
    while *cells.last().unwrap() != from {
        cells.push(best[cells.last().unwrap()].1);
    }
    cells.reverse();
    // Now pull it taut: of the places passed, keep the few that the shortest chain of straight legs needs.
    let every = cells.len().div_ceil(44);
    let last = cells.len() - 1;
    let posts: Vec<usize> = cells.iter().enumerate().filter(|(i, _)| i % every == 0 || *i == last).map(|x| *x.1).collect();
    let at: Vec<[f32; 3]> = posts.iter().map(|&c| spot(w, c)).collect();
    let grain = std::f32::consts::PI / g.h as f32;
    let cost = |i: usize, j: usize| -> f32 {
        let far = dot(at[i], at[j]).clamp(-1.0, 1.0).acos();
        let n = (far / (0.6 * grain)).ceil().max(1.0) as usize;
        let mut sum = 0.0;
        let mut was = w.elev[posts[i]];
        for k in 1..=n {
            let c = g.cell_of(between(at[i], at[j], k as f32 / n as f32));
            // Neighbouring posts are joined already, so only a longer leg can be refused.
            if j > i + 1 && k < n && !open(c) {
                return f32::MAX;
            }
            let h = w.elev[c];
            sum += far / n as f32 * if sea { 1.0 } else { bore(toil(w, was, h, far / n as f32, w.flora[c] > 0.8)) };
            was = h;
        }
        sum
    };
    let mut done = vec![(f32::MAX, 0usize); posts.len()];
    done[0].0 = 0.0;
    for j in 1..posts.len() {
        for i in 0..j {
            // Every bend counts for a little, so that small gains do not make a road wander.
            let c = cost(i, j);
            if c < f32::MAX && done[i].0 + c + 0.12 * grain < done[j].0 {
                done[j] = (done[i].0 + c + 0.12 * grain, i);
            }
        }
    }
    let mut keep = vec![posts.len() - 1];
    while *keep.last().unwrap() != 0 {
        keep.push(done[*keep.last().unwrap()].1);
    }
    let mut line: Vec<[f32; 3]> = keep.iter().rev().map(|&i| at[i]).collect();
    if line.len() > 2 {
        line = soften(&soften(&line, 0.22), 0.25);
    }
    let line = leg(&line);
    let under = if rail && !sea { tunnels(w, &line) } else { vec![] };
    Some(Way { line, under })
}
/// The stretches of a line that lie well below ground if it never climbs faster than a train can.
fn tunnels(w: &World, line: &[[f32; 2]]) -> Vec<[usize; 2]> {
    let at: Vec<[f32; 3]> = line.iter().map(|p| unit(p[0], p[1])).collect();
    let mut bed: Vec<f32> = at.iter().map(|p| w.elev[w.grid.cell_of(*p)]).collect();
    let top = bed.clone();
    let rise = |i: usize| 1.3 * grade_limit(w) * 6.371e6 * dot(at[i - 1], at[i]).clamp(-1.0, 1.0).acos();
    for i in 1..bed.len() {
        bed[i] = bed[i].min(bed[i - 1] + rise(i));
    }
    for i in (1..bed.len()).rev() {
        bed[i - 1] = bed[i - 1].min(bed[i] + rise(i));
    }
    let mut out: Vec<[usize; 2]> = vec![];
    for i in 1..bed.len().saturating_sub(1) {
        if top[i] - bed[i] > 550.0 && top[i] - w.sea > 900.0 {
            match out.last_mut().filter(|x| x[1] == i) {
                Some(x) => x[1] = i + 1,
                None => out.push([i - 1, i + 1]),
            }
        }
    }
    out
}
/// A line as degrees, with points close enough together to bend with the globe.
pub fn leg(line: &[[f32; 3]]) -> Vec<[f32; 2]> {
    let mut out = vec![];
    for p in line.windows(2) {
        let n = (dot(p[0], p[1]).clamp(-1.0, 1.0).acos() / 0.012).ceil().max(1.0) as usize;
        out.extend((0..n).map(|i| degrees(between(p[0], p[1], i as f32 / n as f32))));
    }
    out.extend(line.last().map(|p| degrees(*p)));
    out
}
pub fn between(a: [f32; 3], b: [f32; 3], t: f32) -> [f32; 3] {
    normalize([0, 1, 2].map(|i| a[i] + (b[i] - a[i]) * t))
}
pub fn degrees(d: [f32; 3]) -> [f32; 2] {
    [d[1].atan2(d[0]).to_degrees(), d[2].clamp(-1.0, 1.0).asin().to_degrees()]
}
/// Cut the corners (Chaikin), keeping the ends.
pub fn soften(p: &[[f32; 3]], cut: f32) -> Vec<[f32; 3]> {
    let mut out = vec![p[0]];
    for q in p.windows(2) {
        // Long legs stay straight: only the last stretch before a bend is rounded.
        let t = cut.min(0.03 / dot(q[0], q[1]).clamp(-1.0, 1.0).acos().max(1e-4));
        out.extend([between(q[0], q[1], t), between(q[0], q[1], 1.0 - t)]);
    }
    out.push(p[p.len() - 1]);
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    /// A world with one people spread over its land, `tech` ages along.
    fn peopled(tech: f32) -> World {
        let mut w = tellurion_core::create(1, 7, 256);
        w.civ_clade = 11;
        let home = (0..w.grid.n()).filter(|&c| w.elev[c] > w.sea).max_by(|&a, &b| w.flora[a].total_cmp(&w.flora[b])).unwrap();
        w.polities.push(tellurion_core::civ::Polity { name: "Test".into(), tech, pop: 1.0, cells: 1, home: home as u32, alive: true, clade: 11, ..Default::default() });
        for c in 0..w.grid.n() {
            if w.elev[c] > w.sea && w.ice[c] < 1.0 {
                w.polity[c] = 1;
                w.civ[c] = 0.3 * w.flora[c] * w.grid.area[c / w.grid.w] * 32768.0;
            }
        }
        w
    }
    #[test]
    fn a_peopled_square_shows_the_state_it_is_in() {
        let mut w = peopled(3.4);
        w.polities[0].tech = 3.4;
        let mut a = Atlas::default();
        a.update(&w);
        let home = w.polities[0].home as usize;
        let cue = |a: &Atlas, w: &World, c| a.scene(w, c).map(|s| (s.name, s.cue, s.town.is_some()));
        assert_eq!(cue(&a, &w, home), Some(("Walled town".into(), "town.3".into(), true)));
        let far = (0..w.grid.n()).find(|&c| w.civ[c] > 0.0 && a.towns.iter().all(|t| angle(&w, t.cell, c) > 0.06)).unwrap();
        assert_eq!(cue(&a, &w, far), Some(("Homesteads".into(), "town.0".into(), false)));
        (w.polities[0].want, w.polities[0].lack) = (0.6, 1);
        assert_eq!(cue(&a, &w, home).unwrap().0, "Walled town going hungry");
        w.polities[0].lack = 3;
        assert_eq!(cue(&a, &w, home).unwrap(), ("Walled town without fuel".into(), "town.3".into(), true));
        w.polities[0].unrest = 0.8;
        assert_eq!(cue(&a, &w, home).unwrap().1, "town.revolt");
        w.polities[0].war = 2;
        assert_eq!(cue(&a, &w, home).unwrap().1, "town.war");
        // Nobody lives in the open sea, and what a lost people farmed is a ruin.
        let sea = (0..w.grid.n()).find(|&c| w.polity[c] == 0 && w.elev[c] < w.sea).unwrap();
        assert!(a.scene(&w, sea).is_none());
        (w.polity[home], w.worked[home]) = (0, 0.4);
        assert_eq!(cue(&a, &w, home).unwrap().1, "town.ruins");
    }
    #[test]
    fn towns_stand_apart_and_roads_keep_to_the_land() {
        let mut w = peopled(2.0);
        let mut a = Atlas::default();
        assert!(a.update(&w).is_some());
        let few = a.towns.len();
        for tech in [3.2, 4.0, 6.0] {
            w.polities[0].tech = tech;
            for _ in 0..60 {
                a.update(&w);
            }
        }
        assert!(few > 5 && a.towns.len() > few && a.towns.len() <= MOST, "{few} {}", a.towns.len());
        assert_eq!(a.towns.iter().filter(|t| t.capital).count(), 1);
        // Settled: nothing new to say about a world that has not changed.
        assert!(a.update(&w).is_none());
        let roads = a.link(&w);
        assert!(roads.len() * 3 > a.towns.len() * 2, "{} roads for {} towns", roads.len(), a.towns.len());
        // Straight legs may clip a bay, but not cross a sea.
        let (mut wet, mut all) = (0, 0);
        for r in roads.iter().filter(|r| r.by == BY_LAND) {
            for p in &a.ways[&r.key].as_ref().unwrap().line {
                let (lo, la) = (p[0].to_radians(), p[1].to_radians());
                let c = w.grid.cell_of([la.cos() * lo.cos(), la.cos() * lo.sin(), la.sin()]);
                all += 1;
                wet += (w.elev[c] < w.sea) as usize;
            }
        }
        assert!(wet * 10 < all, "{wet} of {all}");
        // Ships go by water, and airships straight there.
        let ships: Vec<_> = roads.iter().filter(|r| r.by == BY_SEA).collect();
        assert!(ships.len() > 3 && roads.iter().any(|r| r.by == BY_AIR), "{} lanes", ships.len());
        for r in ships {
            assert!(a.towns[r.a].port.is_some() && a.ways[&r.key].as_ref().unwrap().line.len() > 3);
        }
        w.civ_clade = 0;
        w.polities.clear();
        w.polity.fill(0);
        a.update(&w);
        assert!(a.towns.is_empty());
    }
    #[test]
    fn roads_go_straight_or_round_and_rails_go_under() {
        let mut w = peopled(4.0);
        w.elev.fill(200.0);
        w.sea = 0.0;
        w.ice.fill(0.0);
        w.flora.fill(0.3);
        let at = |lon: f32, lat: f32| w.grid.cell_of(unit(lon, lat));
        let long = |p: &Way| p.line.windows(2).map(|x| dot(unit(x[0][0], x[0][1]), unit(x[1][0], x[1][1])).clamp(-1.0, 1.0).acos()).sum::<f32>();
        // Over a plain, in any direction, nobody walks the rows and columns of a map.
        for to in [(30.0, 11.0), (17.0, 27.0), (40.0, 3.0)] {
            let (a, b) = (at(0.0, 0.0), at(to.0, to.1));
            let p = way(&w, Realm::Land, a, b, false).unwrap();
            assert!(long(&p) < 1.02 * angle(&w, a, b) + 0.02, "{} for {}", long(&p), angle(&w, a, b));
        }
        // A wall of mountains with a gap in the north.
        let (a, b) = (at(0.0, 0.0), at(16.0, 0.0));
        for lat in -40..14 {
            for lon in [7.5, 8.9] {
                let c = at(lon, lat as f32);
                w.elev[c] = 4500.0;
            }
        }
        let round = way(&w, Realm::Land, a, b, false).unwrap();
        assert!(long(&round) > 1.3 * angle(&w, a, b), "{round:?}");
        // Rounding the bend may shave the last crag, no more.
        assert!(round.line.iter().filter(|p| w.elev[w.grid.cell_of(unit(p[0], p[1]))] > 4000.0).count() < 4, "{round:?}");
        let under = way(&w, Realm::Land, a, b, true).unwrap();
        assert!(long(&under) < 1.1 * angle(&w, a, b) && under.under.len() == 1 && round.under.is_empty(), "{under:?}");
        // A ship takes the great circle where nothing is in the way.
        w.elev.fill(-3000.0);
        let (a, b) = (at(-60.0, 40.0), at(10.0, 45.0));
        assert!(long(&way(&w, Realm::Sea, a, b, false).unwrap()) < 1.01 * angle(&w, a, b) + 0.02);
    }

    #[test]
    fn great_cities_run_together_once_there_are_engines() {
        let mut w = peopled(4.0);
        let mut a = Atlas::default();
        for c in 0..w.grid.n() {
            w.civ[c] *= 4.0;
        }
        let mut built = |tech: f32| {
            w.polities[0].tech = tech;
            for _ in 0..60 {
                a.update(&w);
            }
            assert!((0..w.grid.n()).all(|c| a.sprawl(c) == 0.0 || w.elev[c] >= w.sea), "suburbs in the sea");
            (0..w.grid.n()).filter(|&c| a.sprawl(c) > 0.6).count()
        };
        let (sail, atom, star) = (built(4.0), built(6.4), built(7.8));
        assert_eq!(sail, 0);
        assert!(atom > 0 && star > atom, "{atom} then {star}");
        let land = (0..w.grid.n()).filter(|&c| w.elev[c] >= w.sea).count();
        assert!(star * 6 < land, "{star} of {land} cells are city");
    }
}
