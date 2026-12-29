//! Compare the climate classes of a fresh Earth with the real ones, by share of land and at known places.
use tellurion_core::{create, koppen};
fn main() {
    let width = std::env::args().nth(1).and_then(|a| a.parse().ok()).unwrap_or(256);
    let mut w = create(1, 1, width);
    for _ in 0..12 { w.tick(); }
    w.measure();
    let (mut share, mut land) = ([0f32; 5], 0f32);
    let mut all = [0f32; 30];
    for c in 0..w.grid.n() {
        if w.elev[c] < w.sea { continue; }
        let a = w.grid.area[c / w.grid.w];
        let k = koppen::at(&w, c);
        land += a;
        share[koppen::group(k)] += a;
        all[k] += a;
    }
    println!("share of land  A {:.0} B {:.0} C {:.0} D {:.0} E {:.0}   (Earth: about 20 30 14 25 13)", share[0] / land * 100., share[1] / land * 100., share[2] / land * 100., share[3] / land * 100., share[4] / land * 100.);
    println!("{}", all.iter().enumerate().map(|(i, a)| format!("{} {:.1}", koppen::CLASSES[i].0, a / land * 100.)).collect::<Vec<_>>().join("  "));
    println!("lat   mean (Earth)   land   sea   rain");
    for (lat, real) in [(80, -17.), (70, -10.), (60, -1.), (50, 6.), (40, 14.), (30, 20.), (20, 25.), (10, 26.5), (0, 26.), (-10, 25.), (-20, 23.), (-30, 18.), (-40, 12.), (-50, 5.), (-60, -3.), (-70, -20.), (-80, -39.)] {
        let j = ((0.5 - lat as f32 / 180.) * w.grid.h as f32) as usize;
        let (mut t, mut l, mut s, mut r) = (0f32, (0f32, 1e-6f32), (0f32, 1e-6f32), 0f32);
        for c in j * w.grid.w..(j + 1) * w.grid.w {
            let v = w.temp(c);
            (t, r) = (t + v, r + w.cl[c][3]);
            if w.elev[c] >= w.sea { l = (l.0 + v, l.1 + 1.) } else { s = (s.0 + v, s.1 + 1.) }
        }
        let n = w.grid.w as f32;
        println!("{lat:4} {:6.1} ({real:5.1}) {:7.1} {:6.1} {:6.0}", t / n, l.0 / l.1, s.0 / s.1, r / n);
    }
    println!("mean {:.1} rain {:.0}", w.stats.temp, w.stats.rain);
    let places = [("Manaus", -3., -60., "Af"), ("Kinshasa", -4., 16., "Aw"), ("Sahara", 24., 10., "BWh"), ("Riyadh", 24.5, 46.5, "BWh"), ("Alice Springs", -24., 134., "BWh"), ("Gobi", 43., 104., "BWk"),
        ("Denver", 39.7, -104., "BSk"), ("Rome", 42., 13., "Csa"), ("Sacramento", 38.5, -121., "Csa"), ("Perth", -32., 117., "Csa"), ("Delhi", 28.5, 77., "Cwa/BSh"), ("Shanghai", 31., 120., "Cfa"), ("Atlanta", 33.7, -84., "Cfa"),
        ("Paris", 48.8, 2.3, "Cfb"), ("London", 51.5, -0.5, "Cfb"), ("Moscow", 55.7, 37.6, "Dfb"), ("Chicago", 41.8, -88., "Dfa"), ("Winnipeg", 50., -97., "Dfb"), ("Beijing", 40., 116., "Dwa"), ("Yakutsk", 62., 129.7, "Dfd"),
        ("Novosibirsk", 55., 83., "Dfb"), ("Fairbanks", 64.8, -147., "Dfc"), ("Tibet", 33., 88., "ET"), ("Greenland", 72., -40., "EF"), ("South Pole", -85., 0., "EF"), ("Nairobi", -1., 37., "Cfb/Aw"), ("Mumbai", 19., 74., "Aw")];
    let mut hit = 0;
    for (n, lat, lon, want) in places {
        let (la, lo) = (f32::to_radians(lat), f32::to_radians(lon));
        let c = w.grid.cell_of([la.cos() * lo.cos(), la.cos() * lo.sin(), la.sin()]);
        let y = koppen::year(&w, c);
        let got = koppen::CLASSES[koppen::classify(&y)].0;
        hit += want.split('/').any(|x| x[..1] == got[..1]) as u32;
        println!("{n:14} {got:4} real {want:8} mean {:5.1} hot {:5.1} cold {:6.1} rain {:5.0} driest {:4.0} inland {:.2}{}", w.temp(c), y.temp[0], y.temp[6], w.cl[c][3], y.rain.iter().copied().fold(f32::MAX, f32::min), w.inland[c], if w.elev[c] < w.sea { " (sea)" } else { "" });
    }
    println!("right great group: {hit} of {}", places.len());
}
