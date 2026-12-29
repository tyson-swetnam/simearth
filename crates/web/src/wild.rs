//! Rivers, volcanoes with their lava, and forest fires, as shapes for the page to draw.
//!
//! Like the towns this is only for show. Rivers come from `tellurion_core::rivers`; volcanoes are
//! picked from the places where one plate melts beneath another or a plume breaks through, and
//! kept while the ground stays put; fires are the cells alight this step.

use crate::json::{Obj, list, num};
use crate::towns::{degrees, spot, unit};
use tellurion_core::geo::CONT;
use tellurion_core::grid::{dot, normalize};
use tellurion_core::{World, rivers};

const PEAKS: usize = 64;

#[derive(Default)]
pub struct Wild {
    peaks: Vec<usize>,
    last: [String; 3],
}
struct Peak {
    cell: usize,
    /// Steep and grey over a sinking plate, or broad and dark over a plume.
    broad: bool,
    heat: u8,
}

impl Wild {
    /// What has changed since last time, as JSON. Rivers take the longest, so they are asked for less often.
    pub fn update(&mut self, w: &World, water: bool) -> Option<String> {
        let mut out = Obj::new();
        let mut any = false;
        let mut say = |i: usize, key: &str, now: String, out: Obj| {
            if self.last[i] == now {
                return out;
            }
            any = true;
            self.last[i] = now.clone();
            out.raw(key, now)
        };
        let peaks = if w.magma > 0.15 { vec![] } else { peaks(w, &mut self.peaks) };
        out = say(0, "volcanoes", volcanoes(w, &peaks), out);
        out = say(1, "fires", fires(w), out);
        if water {
            out = say(2, "rivers", if w.magma > 0.05 { "[]".into() } else { courses(w) }, out);
        }
        any.then(|| out.end())
    }
}
fn fine(v: f32) -> String {
    num((v * 100.0).round() as f64 / 100.0)
}

fn fires(w: &World) -> String {
    let lit: std::collections::HashSet<u32> = w.fires.iter().map(|f| f.cell).collect();
    list(w.fires.iter().map(|f| {
        let c = f.cell as usize;
        let [lon, lat] = degrees(spot(w, c));
        let near = (0..8).filter(|&k| lit.contains(&(w.grid.nb(c, k) as u32))).count();
        list([fine(lon), fine(lat), num(near as u32)])
    }))
}

/// Rivers as lines of longitude, latitude and size (0 to 10).
fn courses(w: &World) -> String {
    const LEAST: f32 = 0.24;
    let r = rivers::drain(w);
    let n = w.grid.n();
    let runs = |c: usize| w.elev[c] >= w.sea && rivers::strength(r.flow[c]) > LEAST && w.ice[c] < 40.0 && w.temp(c) > -12.0;
    let mut fed = vec![false; n];
    for c in 0..n {
        if runs(c) && r.down[c] != rivers::SEA {
            fed[r.down[c] as usize] = true;
        }
    }
    let mut heads: Vec<usize> = (0..n).filter(|&c| runs(c) && !fed[c]).collect();
    // The biggest springs first, so that they keep the main course and the rest join them.
    heads.sort_unstable_by(|&a, &b| r.flow[b].total_cmp(&r.flow[a]).then(a.cmp(&b)));
    let mut seen = vec![false; n];
    let mut room = 5000usize;
    let mut out = vec![];
    for h in heads {
        let mut line: Vec<([f32; 3], f32)> = vec![];
        let mut at = h;
        loop {
            line.push((spot(w, at), rivers::strength(r.flow[at])));
            if seen[at] || r.down[at] == rivers::SEA {
                break;
            }
            seen[at] = true;
            let to = r.down[at] as usize;
            if w.elev[to] < w.sea {
                let (a, b) = (spot(w, at), spot(w, to));
                line.push((normalize([0, 1, 2].map(|i| a[i] + 0.55 * (b[i] - a[i]))), line[line.len() - 1].1));
                break;
            }
            at = to;
        }
        if line.len() < 3 {
            continue;
        }
        if room < line.len() {
            break;
        }
        room -= line.len();
        for _ in 0..2 {
            let mut soft = vec![line[0]];
            for q in line.windows(2) {
                for t in [0.25, 0.75] {
                    soft.push((normalize([0, 1, 2].map(|i| q[0].0[i] + t * (q[1].0[i] - q[0].0[i]))), q[0].1 + t * (q[1].1 - q[0].1)));
                }
            }
            soft.push(line[line.len() - 1]);
            line = soft;
        }
        out.push(list(line.iter().flat_map(|(p, s)| {
            let [lon, lat] = degrees(*p);
            [fine(lon), fine(lat), num((s * 10.0).round() as u32)]
        })));
    }
    list(out)
}

/// Whether land here stands over a plate that is going down.
fn arc(w: &World, c: usize) -> bool {
    let far = 4 * (w.grid.w / 256) as isize;
    const D: [(isize, isize); 8] = [(1, 0), (-1, 0), (0, -1), (0, 1), (1, 1), (-1, 1), (1, -1), (-1, -1)];
    D.iter().any(|d| (1..=far).any(|i| {
        let k = w.grid.off(c, d.0 * i, d.1 * i);
        w.plate[k] != w.plate[c] && w.thick[k] <= CONT
    }))
}
fn peaks(w: &World, kept: &mut Vec<usize>) -> Vec<Peak> {
    let g = &w.grid;
    let high = |c: usize| w.elev[c] - w.sea;
    kept.retain(|&c| high(c) > 150.0 && (w.lava[c] > 0.02 || arc(w, c)));
    let mut free: Vec<(f32, usize)> = (0..g.n()).filter(|&c| high(c) > if w.lava[c] > 0.2 { 100.0 } else { 500.0 } && (w.lava[c] > 0.2 || arc(w, c)))
        .map(|c| (1.5 * w.lava[c] + high(c) / 5000.0, c)).collect();
    free.sort_unstable_by(|a, b| b.0.total_cmp(&a.0).then(a.1.cmp(&b.1)));
    for (_, c) in free {
        // A new eruption takes the place of the sleeper beside it.
        if w.lava[c] > 0.8 && !kept.iter().any(|&k| w.lava[k] > 0.8 && dot(g.dir[k], g.dir[c]) > 0.09f32.cos()) {
            kept.retain(|&k| dot(g.dir[k], g.dir[c]) < 0.06f32.cos());
            kept.insert(0, c);
            kept.truncate(PEAKS);
            continue;
        }
        if kept.len() >= PEAKS {
            break;
        }
        // Chains of them, not evenly spaced.
        let gap = 0.055 + 0.05 * ((c as u32).wrapping_mul(2_654_435_761) >> 24) as f32 / 255.0;
        if kept.iter().all(|&k| dot(g.dir[k], g.dir[c]) < gap.cos()) {
            kept.push(c);
        }
    }
    kept.iter().map(|&cell| {
        let lava = (0..8).map(|k| w.lava[g.nb(cell, k)]).fold(w.lava[cell], f32::max);
        // The quiet ones smoke now and then.
        let stir = ((cell as u64).wrapping_mul(0x9E37_79B9_7F4A_7C15) >> 40).wrapping_add(w.tick / 30).wrapping_mul(0x2545_F491_4F6C_DD1D) >> 56;
        let heat = if lava > 0.75 { 4 } else if lava > 0.5 { 3 } else if lava > 0.3 { 2 } else if stir < 20 { 1 } else { 0 };
        Peak { cell, broad: !arc(w, cell), heat }
    }).collect()
}
fn volcanoes(w: &World, peaks: &[Peak]) -> String {
    list(peaks.iter().map(|p| {
        let at = spot(w, p.cell);
        let [lon, lat] = degrees(at);
        let h = w.elev[p.cell] - w.sea;
        let snow = !p.broad && w.temp(p.cell) - 0.0065 * 1800.0 < 0.0;
        let flows = if p.heat == 1 && !p.broad { vec![] } else { lava(w, p, at) };
        Obj::new().num("lon", (lon * 100.0).round() / 100.0).num("lat", (lat * 100.0).round() / 100.0).num("broad", p.broad as u8).num("heat", p.heat)
            .num("snow", snow as u8).num("size", ((h / 4000.0).clamp(0.2, 1.0) * 5.0).round() / 5.0)
            .raw("flows", list(flows.iter().map(|l| list(l.iter().flatten().map(|v| fine(*v)))))).end()
    }))
}
/// Height between cell centres, metres.
fn height(w: &World, d: [f32; 3]) -> f32 {
    let g = &w.grid;
    let [lon, lat] = degrees(d);
    let (x, y) = ((lon + 180.0) / 360.0 * g.w as f32 - 0.5, (90.0 - lat) / 180.0 * g.h as f32 - 0.5);
    let (i, j) = (x.floor(), y.floor());
    let (u, v) = (x - i, y - j);
    let at = |a: isize, b: isize| w.elev[g.at(i as isize + a, j as isize + b)];
    (at(0, 0) * (1.0 - u) + at(1, 0) * u) * (1.0 - v) + (at(0, 1) * (1.0 - u) + at(1, 1) * u) * v
}
/// Lava finds its way down: a few streams from the crater, each following the slope until it cools or meets the sea.
fn lava(w: &World, p: &Peak, from: [f32; 3]) -> Vec<Vec<[f32; 2]>> {
    let [lon, lat] = degrees(from);
    let grain = 180.0 / w.grid.h as f32;
    let step = 0.2 * grain;
    let wide = 1.0 / lat.to_radians().cos().max(0.15);
    let most = 0.75 * (1.0 + 0.55 * p.heat as f32 + p.broad as u8 as f32) / step;
    let turn = (p.cell % 628) as f32 / 100.0;
    let mut out: Vec<Vec<[f32; 2]>> = vec![];
    for k in 0..if p.heat > 1 { 4 } else { 2 } {
        let a = turn + k as f32 * std::f32::consts::TAU / if p.heat > 1 { 4.0 } else { 2.0 };
        let (mut x, mut y) = (lon, lat);
        let mut way = [a.cos(), a.sin()];
        let mut line = vec![[x, y]];
        let mut was = height(w, from);
        for i in 0..most as usize {
            let e = 0.35 * grain;
            let h = |dx: f32, dy: f32| height(w, unit(x + dx * wide, (y + dy).clamp(-89.0, 89.0)));
            let slope = [h(-e, 0.0) - h(e, 0.0), h(0.0, -e) - h(0.0, e)];
            let steep = slope[0].hypot(slope[1]).max(1.0);
            // Steep ground leads it; on gentle ground it keeps its heading and wanders a little.
            let pull = (steep / 250.0).min(1.0) * 0.8;
            let sway = 0.5 * ((i as f32 * 0.9 + a * 5.0).sin());
            way = [way[0] * (1.0 - pull) + slope[0] / steep * pull - way[1] * sway * 0.4, way[1] * (1.0 - pull) + slope[1] / steep * pull + way[0] * sway * 0.4];
            let l = way[0].hypot(way[1]).max(1e-3);
            way = [way[0] / l, way[1] / l];
            (x, y) = (x + way[0] * step * wide, (y + way[1] * step).clamp(-89.0, 89.0));
            let now = height(w, unit(x, y));
            if now > was + 60.0 && i > 2 {
                break;
            }
            was = now.min(was);
            line.push([x, y]);
            if now < w.sea {
                break;
            }
        }
        if line.len() > 3 {
            out.push(line);
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn lava_runs_downhill_and_rivers_reach_the_shore() {
        let mut w = tellurion_core::create(1, 5, 256);
        for _ in 0..3 {
            w.tick();
        }
        let high = (0..w.grid.n()).filter(|&c| w.elev[c] > w.sea + 1500.0).nth(40).unwrap();
        tellurion_core::geo::erupt(&mut w, high, 1.0);
        let mut kept = vec![];
        let p = peaks(&w, &mut kept);
        assert!(p.len() > 12 && p.len() <= PEAKS, "{}", p.len());
        assert!(p.iter().any(|p| p.heat == 4));
        let mut fell = 0.0;
        for p in &p {
            for l in lava(&w, p, spot(&w, p.cell)) {
                let h = |q: [f32; 2]| height(&w, unit(q[0], q[1]));
                fell += h(l[0]) - h(l[l.len() - 1]);
            }
        }
        assert!(fell > 0.0, "{fell}");
        let text = courses(&w);
        let lines = text.matches('[').count() - 1;
        assert!((30..1500).contains(&lines), "{lines} rivers, {} bytes", text.len());
        let mut wild = Wild::default();
        assert!(wild.update(&w, true).is_some_and(|t| t.contains("rivers") && t.contains("volcanoes")));
        assert!(wild.update(&w, true).is_none());
    }
}
