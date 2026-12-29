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

/// Building styles, by the shape everything is laid out on. Fixed when a town is founded.
const STRETCH: [f32; 4] = [1.25, 1.55, 1.8, 2.1];
const MOST: usize = 170;
/// Path searches in one update, so that a new continent of towns never stalls the simulation.
const SEARCHES: usize = 60;
/// What a road is for: over ground, by ship, by airship.
const BY_LAND: u8 = 0;
const BY_SEA: u8 = 1;
const BY_AIR: u8 = 2;

struct Town {
    id: u32,
    cell: usize,
    style: u8,
    polity: u8,
    capital: bool,
    tech: f32,
    size: f32,
    realm: Realm,
    /// A cell of open water beside it, for ships.
    port: Option<usize>,
}
struct Road {
    a: usize,
    b: usize,
    key: Key,
    by: u8,
}
type Key = (u32, u32, u8);
#[derive(Default)]
pub struct Atlas {
    towns: Vec<Town>,
    /// Way of each road tried so far as degrees, or `None` where there is no way through.
    ways: HashMap<Key, Option<Vec<[f32; 2]>>>,
    next: u32,
    last: String,
}

pub fn style(clade: u8, polity: usize) -> u8 {
    ((clade as usize + polity) % 4) as u8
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
        let out = self.write(w, &roads);
        (out != self.last).then(|| {
            self.last = out.clone();
            out
        })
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
            towns.push(Town { id: self.next, cell, style: style(clade, polity as usize - 1), polity, capital, tech: tech(cell), size, realm, port });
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
            // A little chance, the same every time, keeps towns off a grid.
            let luck = (c as u32).wrapping_mul(2_654_435_761) >> 24;
            (v > 0.03).then_some((v * (0.8 + luck as f32 / 640.0), c))
        }).collect();
        free.sort_unstable_by(|a, b| b.0.total_cmp(&a.0));
        for (_, c) in free {
            if self.towns.len() >= MOST {
                break;
            }
            let limit = spacing(tech(c)).cos();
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
            if round(&joined, a, b, d * STRETCH[t[a].style as usize]) {
                continue;
            }
            let key = (t[a].id.min(t[b].id), t[a].id.max(t[b].id), BY_LAND);
            if !self.ways.contains_key(&key) {
                if budget == 0 {
                    continue;
                }
                budget -= 1;
                let boss = if t[b].size > t[a].size { b } else { a };
                self.ways.insert(key, way(w, t[boss].realm, t[a].cell, t[b].cell, t[boss].style));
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
                    let line = if by == BY_AIR { Some(leg(&[w.grid.dir[t[a].cell], w.grid.dir[t[b].cell]])) } else { sail(w, &t[a], &t[b]) };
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

    fn write(&self, w: &World, roads: &[Road]) -> String {
        let fine = |v: f32| num((v * 100.0).round() as f64 / 100.0);
        // A people short of power sits in the dark.
        let power = (0.35 + 0.65 * w.econ.met).min(1.0);
        let towns = self.towns.iter().map(|t| {
            let (lon, lat) = w.grid.lonlat(t.cell);
            let full = t.size.max(0.0).sqrt().min(1.0);
            let size = if t.tech < 2.3 { 0.35 * full } else { 1.0 + 1.1 * ((t.tech - 2.3) / 4.0).min(1.0) + 1.2 * full + 0.7 * t.capital as u8 as f32 };
            let size = if t.tech < 3.85 { size.min(2.4) } else { size.min(4.0) };
            let lit = if t.tech >= 5.5 { power } else { 1.0 };
            // Steps coarse enough that the map is not sent again for every birth.
            list([fine(lon), fine(lat), num(t.style), num((size * 4.0).round() as f64 / 4.0), num(t.polity - 1), num(t.capital as u8),
                num((t.tech * 5.0).floor() as f64 / 5.0), num((lit * 5.0).round() as f64 / 5.0)])
        });
        let roads = roads.iter().map(|r| {
            let (a, b) = (&self.towns[r.a], &self.towns[r.b]);
            let tech = a.tech.min(b.tech);
            // Path, cart track, paved road, railway, lit railway, fast line.
            let grade = [2.65, 3.15, 5.25, 5.75, 7.15].iter().filter(|x| tech >= **x).count() as u8;
            let way = self.ways[&r.key].as_ref().unwrap();
            Obj::new().num("by", r.by).num("t", (tech * 5.0).floor() as f64 / 5.0).num("n", b.polity - 1).num("g", grade).num("s", if b.size > a.size { b.style } else { a.style })
                .raw("p", list(way.iter().flatten().map(|v| fine(*v)))).end()
        });
        Obj::new().raw("towns", list(towns)).raw("roads", list(roads)).end()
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
fn sail(w: &World, a: &Town, b: &Town) -> Option<Vec<[f32; 2]>> {
    let (p, q) = (a.port?, b.port?);
    let (from, to) = (w.grid.lonlat(a.cell), w.grid.lonlat(b.cell));
    let mut line = way(w, Realm::Sea, p, q, 3)?;
    line.insert(0, [from.0, from.1]);
    line.push([to.0, to.1]);
    Some(line)
}

/// The easiest way from one cell to another, laid out in a style's manner, in degrees.
fn way(w: &World, realm: Realm, from: usize, to: usize, style: u8) -> Option<Vec<[f32; 2]>> {
    let g = &w.grid;
    let open = |c: usize| match realm {
        Realm::Sea => w.elev[c] < w.sea,
        Realm::Land => w.elev[c] >= w.sea && w.ice[c] < 300.0,
        Realm::Shore => w.elev[c] >= w.sea - 250.0 && w.ice[c] < 300.0,
    };
    let square = style == 1;
    let straight = angle(w, from, to);
    let limit = straight * if square { 3.4 } else { 2.8 } + 0.04;
    // Squares carry the heading in the state, so that turning can cost something.
    let turn = if square { 0.6 * std::f32::consts::PI / g.h as f32 } else { 0.0 };
    let dirs = if square { 4 } else { 8 };
    let mut best: HashMap<(usize, u8), (f32, (usize, u8))> = HashMap::new();
    let mut heap = BinaryHeap::new();
    // Millionths of a radian, negated, make an ordered key for the heap.
    let rank = |x: f32| -((x * 1e6) as i64);
    best.insert((from, 9), (0.0, (from, 9)));
    heap.push((rank(straight), from, 9u8));
    let mut end = None;
    let mut seen = 0;
    while let Some((_, c, h)) = heap.pop() {
        seen += 1;
        if seen > 24_000 {
            break;
        }
        if c == to {
            end = Some((c, h));
            break;
        }
        let d = best[&(c, h)].0;
        for k in 0..dirs {
            let n = g.nb(c, k);
            if !open(n) && n != to {
                continue;
            }
            let step = angle(w, c, n);
            let climb = if realm == Realm::Sea { 0.0 } else { (w.elev[n] - w.elev[c]).abs() / (step * 6.371e6).max(1.0) };
            let rough = if realm != Realm::Sea && w.flora[n] > 0.8 { 0.25 } else { 0.0 };
            let hk = if square { k as u8 } else { 9 };
            let nd = d + step * (1.0 + 60.0 * climb.min(0.05) + rough) + if h != 9 && hk != h { turn } else { 0.0 };
            if nd < limit && nd < best.get(&(n, hk)).map_or(f32::MAX, |b| b.0) {
                best.insert((n, hk), (nd, (c, h)));
                heap.push((rank(nd + angle(w, n, to)), n, hk));
            }
        }
    }
    let mut at = end?;
    let mut cells = vec![at.0];
    while at.0 != from {
        at = best[&at].1;
        cells.push(at.0);
    }
    cells.reverse();
    let mut line: Vec<[f32; 3]> = cells.iter().map(|&c| g.dir[c]).collect();
    if square {
        // Only the corners matter; along a parallel or a meridian the way between them is plain.
        let ll: Vec<[f32; 2]> = cells.iter().map(|&c| { let p = g.lonlat(c); [p.0, p.1] }).collect();
        return Some(ll.iter().enumerate().filter(|(i, p)| {
            if *i == 0 || i + 1 == ll.len() {
                return true;
            }
            let (a, b) = (ll[i - 1], ll[i + 1]);
            let bend = (a[0] - p[0]).abs() > 1e-3 && (b[1] - p[1]).abs() > 1e-3 || (a[1] - p[1]).abs() > 1e-3 && (b[0] - p[0]).abs() > 1e-3;
            bend || i % 4 == 0
        }).map(|x| *x.1).collect());
    }
    line = simplify(&line, 0.75 * std::f32::consts::PI / g.h as f32);
    if style == 3 {
        for _ in 0..2 {
            line = soften(&line);
        }
    }
    Some(leg(&line))
}
/// A line as degrees, with points close enough together to bend with the globe.
fn leg(line: &[[f32; 3]]) -> Vec<[f32; 2]> {
    let mut out = vec![];
    for p in line.windows(2) {
        let n = (dot(p[0], p[1]).clamp(-1.0, 1.0).acos() / 0.03).ceil().max(1.0) as usize;
        out.extend((0..n).map(|i| degrees(between(p[0], p[1], i as f32 / n as f32))));
    }
    out.extend(line.last().map(|p| degrees(*p)));
    out
}
fn between(a: [f32; 3], b: [f32; 3], t: f32) -> [f32; 3] {
    normalize([0, 1, 2].map(|i| a[i] + (b[i] - a[i]) * t))
}
fn degrees(d: [f32; 3]) -> [f32; 2] {
    [d[1].atan2(d[0]).to_degrees(), d[2].clamp(-1.0, 1.0).asin().to_degrees()]
}
/// Drop the points a straight leg passes close by (Douglas and Peucker).
fn simplify(p: &[[f32; 3]], tol: f32) -> Vec<[f32; 3]> {
    if p.len() < 3 {
        return p.to_vec();
    }
    let (a, b) = (p[0], p[p.len() - 1]);
    let ab = [0, 1, 2].map(|i| b[i] - a[i]);
    let len2 = dot(ab, ab).max(1e-12);
    let off = |q: &[f32; 3]| {
        let aq = [0, 1, 2].map(|i| q[i] - a[i]);
        let t = (dot(aq, ab) / len2).clamp(0.0, 1.0);
        let r = [0, 1, 2].map(|i| aq[i] - ab[i] * t);
        dot(r, r).sqrt()
    };
    let (i, far) = p.iter().enumerate().map(|(i, q)| (i, off(q))).max_by(|x, y| x.1.total_cmp(&y.1)).unwrap();
    if far <= tol || i == 0 || i == p.len() - 1 {
        return vec![a, b];
    }
    let mut out = simplify(&p[..=i], tol);
    out.pop();
    out.extend(simplify(&p[i..], tol));
    out
}
/// Cut the corners (Chaikin), keeping the ends.
fn soften(p: &[[f32; 3]]) -> Vec<[f32; 3]> {
    let mut out = vec![p[0]];
    for q in p.windows(2) {
        out.extend([between(q[0], q[1], 0.25), between(q[0], q[1], 0.75)]);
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
            for p in a.ways[&r.key].as_ref().unwrap() {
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
            assert!(a.towns[r.a].port.is_some() && a.ways[&r.key].as_ref().unwrap().len() > 3);
        }
        w.civ_clade = 0;
        w.polities.clear();
        w.polity.fill(0);
        a.update(&w);
        assert!(a.towns.is_empty());
    }
    #[test]
    fn every_style_finds_its_own_way() {
        let w = peopled(4.0);
        let from = w.polities[0].home as usize;
        let to = (0..w.grid.n()).filter(|&c| w.polity[c] == 1).min_by(|&a, &b| (angle(&w, from, a) - 0.2).abs().total_cmp(&(angle(&w, from, b) - 0.2).abs())).unwrap();
        let ways: Vec<_> = (0..4).map(|s| way(&w, Realm::Land, from, to, s)).collect();
        for p in ways.iter().flatten() {
            assert!(p.len() >= 2 && p.iter().flatten().all(|v| v.is_finite()));
        }
        assert!(ways.iter().flatten().count() == 4 && ways[1] != ways[0] && ways[3] != ways[0]);
    }
}
