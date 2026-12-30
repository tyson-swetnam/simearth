//! The real tree of life, read from `data/earth.txt`. Only the Earth game uses it: every other world has animals of its own.

use crate::forms::FORMS;
use std::sync::OnceLock;

pub const TREE: &str = include_str!("../data/earth.txt");

/// An animal that lives in the game: its weight, the climate it is used to, and where to find it.
pub struct Home {
    pub kg: f32,
    pub t: f32,
    pub wet: f32,
    pub places: Vec<[f32; 3]>,
}
pub struct Node {
    pub name: &'static str,
    pub parent: usize,
    pub depth: usize,
    /// Millions of years before the game opens; the end is 0 for what is alive.
    pub from: f64,
    pub to: f64,
    pub home: Option<Home>,
    /// The clade and form it belongs to: its own, or its nearest ancestor's that has one.
    pub form: Option<(u8, u8)>,
    /// Whether it is that form, and not only part of it.
    pub heads: bool,
}

pub fn nodes() -> &'static [Node] {
    static NODES: OnceLock<Vec<Node>> = OnceLock::new();
    NODES.get_or_init(|| read(TREE))
}
fn read(text: &'static str) -> Vec<Node> {
    let mut out: Vec<Node> = vec![];
    // The last branch seen at each depth.
    let mut path: Vec<usize> = vec![];
    for line in text.lines().filter(|l| !l.starts_with('#') && !l.is_empty()) {
        let depth = line.len() - line.trim_start().len();
        let f: Vec<&str> = line.trim_start().split('|').collect();
        let mut dates = f[2].split('-').map(|x| x.parse::<f64>().unwrap_or(0.0));
        let (from, to) = (dates.next().unwrap_or(0.0), dates.next().unwrap_or(0.0));
        let home = f.last().and_then(|x| x.strip_prefix('@')).filter(|_| f.len() > 5).map(|x| {
            let mut v = x.split(' ');
            let mut n = || v.next().and_then(|x| x.parse::<f32>().ok()).unwrap_or(0.0);
            let (kg, t, wet) = (n(), n(), n());
            let places = v.filter_map(|p| p.split_once(',')).map(|(lon, lat)| {
                let (lo, la) = (lon.parse::<f32>().unwrap_or(0.0).to_radians(), lat.parse::<f32>().unwrap_or(0.0).to_radians());
                [la.cos() * lo.cos(), la.cos() * lo.sin(), la.sin()]
            }).collect();
            Home { kg, t, wet, places }
        });
        path.truncate(depth);
        let parent = path.last().copied().unwrap_or(0);
        let own = FORMS.iter().position(|x| x.like == f[0]).map(|i| (FORMS[i].clade, FORMS[..i].iter().filter(|x| x.clade == FORMS[i].clade).count() as u8));
        path.push(out.len());
        out.push(Node { name: f[0], parent, depth, from, to, home, form: own.or_else(|| out.get(parent).and_then(|p| p.form)), heads: own.is_some() });
    }
    out
}
/// A number that stands for a name in saves, so that the file can grow without upsetting them. Never 0.
pub fn mark(name: &str) -> u32 {
    name.bytes().fold(0x811c_9dc5u32, |h, b| (h ^ b as u32).wrapping_mul(0x0100_0193)).max(1)
}
/// Where in `nodes` a marked name is.
pub fn index(mark_: u32) -> Option<usize> {
    static INDEX: OnceLock<std::collections::BTreeMap<u32, usize>> = OnceLock::new();
    let map = INDEX.get_or_init(|| nodes().iter().enumerate().map(|(i, n)| (mark(n.name), i)).collect());
    map.get(&mark_).copied()
}
pub fn find(mark: u32) -> Option<&'static Node> {
    index(mark).map(|i| &nodes()[i])
}
/// The name in the middle of a sentence.
pub fn inside(name: &str) -> String {
    const PROPER: [&str; 24] = ["African", "American", "Antarctic", "Arctic", "Asian", "Atlantic", "Australian", "Barbary", "Columbian", "Darwin's", "European", "Galápagos", "Goliath", "Greenland",
        "Haast's", "Humboldt", "Irish", "Japanese", "Komodo", "Nile", "Old", "Pacific", "Portuguese", "South"];
    let first = name.split(' ').next().unwrap_or("");
    if PROPER.contains(&first) || first == "Rocky" || first == "Shasta" || first == "Weddell" || first == "Tasmanian" { return name.into() }
    let mut c = name.chars();
    c.next().map(|x| x.to_lowercase().collect::<String>() + c.as_str()).unwrap_or_default()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::life;
    #[test]
    fn the_tree_hangs_together() {
        let all = nodes();
        assert!(all.len() > 600);
        let mut names = std::collections::BTreeSet::new();
        for (i, n) in all.iter().enumerate() {
            let p = &all[n.parent];
            assert!(names.insert(n.name), "{} is there twice", n.name);
            assert!(i == 0 || n.depth == p.depth + 1, "{} is set in too far", n.name);
            assert!(n.from <= p.from, "{} is older than {}", n.name, p.name);
            assert!(n.to < n.from && (p.to <= n.to), "{} outlives {}", n.name, p.name);
            assert!(TREE.lines().any(|l| l.trim_start().split('|').nth(3).is_some_and(|x| !x.is_empty()) && l.trim_start().starts_with(n.name)));
            if let Some(h) = &n.home {
                let (clade, _) = n.form.unwrap_or_else(|| panic!("{} has no form", n.name));
                assert!(life::commonplace(clade as usize), "{}", n.name);
                assert!(!h.places.is_empty() && h.kg > 0.0 && n.to < 0.0141, "{}", n.name);
                assert!(h.places.iter().all(|d| d.iter().all(|x| x.is_finite())));
            }
        }
        for f in FORMS.iter().filter(|f| !f.like.is_empty()) {
            assert!(names.contains(f.like), "no {} on Earth", f.like);
        }
        assert!(all.iter().filter(|n| n.home.is_some()).count() > 300);
    }
}
