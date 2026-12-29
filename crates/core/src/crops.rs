//! What people grow. Where fields have taken over, the ground is known by its crop and not by what grew there before.
//! It only describes the world; nothing reads it back.

use crate::World;

/// Name, what is grown, and a colour for the map.
pub const FARMS: [(&str, &str, [u8; 3]); 16] = [
    ("Oil palms", "oil palm, cassava, bananas and cocoa", [52, 120, 40]),
    ("Rice paddies", "rice and sugar cane", [112, 190, 150]),
    ("Sorghum fields", "sorghum, maize and cassava", [206, 150, 60]),
    ("Date gardens", "dates, and cotton where a river can water it", [226, 164, 96]),
    ("Watered cotton", "cotton, melons and lucerne, all watered from rivers and wells", [232, 214, 200]),
    ("Millet fields", "millet, groundnuts and sesame", [214, 184, 84]),
    ("Wheat plains", "spring wheat and sunflowers, with cattle on the driest ground", [236, 200, 72]),
    ("Olives and vines", "olives, grapes and winter wheat", [150, 150, 84]),
    ("Terraces", "maize, tea, coffee and beans, on steps up the hillsides", [96, 150, 70]),
    ("Potato fields", "potatoes, quinoa and barley", [160, 126, 92]),
    ("Maize fields", "maize, soya and cotton", [186, 196, 48]),
    ("Wheat and barley", "winter wheat, barley and rapeseed", [240, 218, 110]),
    ("Rye and roots", "rye, potatoes and sugar beet", [190, 160, 104]),
    ("Oats and hay", "oats, turnips and hay", [176, 200, 110]),
    ("Orchards and wheat", "wheat, apricots, almonds and walnuts", [220, 170, 130]),
    ("Herding ground", "hay and hardy herds; the summer is too short for grain", [156, 170, 140]),
];

/// The crop for each of `koppen::CLASSES`, as an index into `FARMS`. Nothing grows on ice.
const BY_CLASS: [Option<u8>; 30] = [
    Some(0), Some(1), Some(2), // Af Am Aw
    Some(3), Some(4), Some(5), Some(6), // BWh BWk BSh BSk
    Some(7), Some(7), Some(13), // Cs
    Some(1), Some(8), Some(9), // Cw
    Some(10), Some(11), Some(13), // Cf
    Some(14), Some(14), Some(13), Some(15), // Ds
    Some(10), Some(12), Some(13), Some(15), // Dw
    Some(10), Some(12), Some(13), Some(15), // Df
    Some(15), None, // E
];
/// The share of a place under fields that makes it farmland. Hunters keep land open too, so somebody must be farming.
const MOSTLY: f32 = 0.3;

fn suited(class: usize, rain: f32) -> Option<usize> {
    let f = BY_CLASS[class]? as usize;
    // Rice wants standing water; where the rain will not give it, maize does with less.
    Some(if f == 1 && rain < 900.0 { 10 } else { f })
}
/// What is grown at a place, if its people farm.
pub fn grown(w: &World, c: usize) -> Option<usize> {
    let farmers = w.polity[c] > 0 && w.polities[w.polity[c] as usize - 1].tech >= 2.0;
    if !farmers || w.elev[c] < w.sea || w.worked[c] < 0.05 || w.ice[c] > 40.0 {
        return None;
    }
    suited(crate::koppen::at(w, c), w.cl[c][3])
}
/// The same, where fields are most of what there is to see.
pub fn farm(w: &World, c: usize) -> Option<usize> {
    if w.worked[c] < MOSTLY { None } else { grown(w, c) }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn every_climate_but_ice_has_its_crop() {
        for (i, k) in crate::koppen::CLASSES.iter().enumerate() {
            assert_eq!(suited(i, 1500.0).is_none(), k.0 == "EF", "{}", k.0);
        }
        let of = |code: &str, rain| FARMS[suited(crate::koppen::CLASSES.iter().position(|k| k.0 == code).unwrap(), rain).unwrap()].0;
        assert_eq!((of("BSk", 400.0), of("Csa", 500.0), of("Dfa", 800.0)), ("Wheat plains", "Olives and vines", "Maize fields"));
        assert_eq!((of("Cwa", 1600.0), of("Cwa", 600.0)), ("Rice paddies", "Maize fields"));
    }
    #[test]
    fn hunters_keep_grassland_and_farmers_do_not() {
        let mut w = crate::create(1, 7, 256);
        for _ in 0..40 {
            w.tick();
        }
        let c = (0..w.grid.n()).find(|&c| w.polity[c] > 0 && w.elev[c] > w.sea && w.ice[c] < 1.0 && w.cl[c][3] > 500.0 && w.temp(c) > 10.0).expect("somebody lives here");
        let p = w.polity[c] as usize - 1;
        w.worked[c] = 0.4;
        w.polities[p].tech = 1.8;
        assert_eq!(farm(&w, c), None);
        w.polities[p].tech = 3.0;
        assert!(farm(&w, c).is_some());
        w.worked[c] = 0.1;
        assert!(farm(&w, c).is_none() && grown(&w, c).is_some());
    }
}
