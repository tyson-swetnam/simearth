//! Two others who may take a hand in a world: Wick, who helps the player, and Cinder, who does not.
//!
//! What they say and which move they pick is decided outside, by the browser's own language model or by simple rules.
//! What they are able to do is decided here: each has a purse of its own, filled slowly, and may use only some tools.

use crate::tools::TOOLS;
use crate::world::{Kind, World};

pub const WICK: usize = 0;
pub const CINDER: usize = 1;
pub const NAMES: [&str; 2] = ["Wick", "Cinder"];
/// The tools each may use, by key.
pub const HANDS: [&[&str]; 2] = [
    &["co2", "sink", "volcano", "mist", "storm", "o2", "n2", "comet", "fire", "cull", "spores", "grove", "spark"],
    &["co2", "sink", "volcano", "storm", "quake", "plague", "smog", "fire", "asteroid"],
];
/// The most either can save up, and what the player pays for a while of peace and how long it lasts.
pub const PURSE: f32 = 500.0;
pub const PEACE_COST: f32 = 100.0;
pub const PEACE: f32 = 150.0;
/// What it costs Cinder to bring the next trouble on at once, or to take time away from the present one, and how much.
pub const STIR_COST: f32 = 120.0;
pub const HASTE_COST: f32 = 80.0;
pub const HASTE: f32 = 40.0;
/// Steps that have to pass between two moves by the same one, whatever is asked of it.
pub const PAUSE: f32 = 12.0;

#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Other {
    pub here: bool,
    pub flux: f32,
    /// Steps of agreed peace left. Only Cinder ever needs to agree to it.
    pub peace: f32,
    /// Steps until it can move again.
    pub wait: f32,
    pub acts: u32,
}

pub fn step(w: &mut World) {
    let quick = [1.0, [0.5, 0.7, 0.95][w.trials.care.min(2) as usize]];
    for (o, q) in w.others.iter_mut().zip(quick).filter(|x| x.0.here) {
        o.flux = (o.flux + q).min(PURSE);
        o.peace = (o.peace - 1.0).max(0.0);
        o.wait = (o.wait - 1.0).max(0.0);
    }
}

/// Who is here, one bit each. Someone who has only just come starts with enough for one real thing, and looks round first.
pub fn invite(w: &mut World, who: u8) {
    for (i, o) in w.others.iter_mut().enumerate() {
        let here = who >> i & 1 == 1 && w.preset != crate::petal::PRESET;
        if here && !o.here {
            *o = Other { flux: [200.0, 120.0][i], wait: [6.0, 40.0][i], ..*o };
        }
        o.here = here;
    }
}

/// Speech is shown to the player and kept in the log, so it is cut to one line of a fair length.
fn tidy(say: &str) -> String {
    let line = say.chars().map(|c| if c.is_control() { ' ' } else { c }).collect::<String>();
    let words = line.split_whitespace().collect::<Vec<_>>().join(" ");
    let mut out: String = words.trim_matches(['"', '“', '”']).chars().take(220).collect();
    if words.chars().count() > 222 {
        out.push('…');
    }
    out
}

/// One of them uses a tool, paid for from its own purse. `say` is what it says as it does so.
pub fn act(w: &mut World, who: usize, tool: usize, c: usize, radius: f32, say: &str) -> Result<(), &'static str> {
    let (Some(o), Some(t)) = (w.others.get(who).copied(), TOOLS.get(tool)) else { return Err("Nobody there") };
    if !o.here || o.wait > 0.0 || o.peace > 0.0 && who == CINDER {
        return Err("Not now");
    }
    if !HANDS[who].contains(&t.key) || o.flux < t.cost {
        return Err("That is beyond them");
    }
    let mine = std::mem::replace(&mut w.flux, o.flux);
    let hit = if who == CINDER { w.polity[c] } else { 0 };
    let done = w.apply(tool, c, radius.min(0.1), 0);
    let left = std::mem::replace(&mut w.flux, mine);
    done?;
    // A nation that is picked on loses heart, and some of what it knew.
    if hit != 0 && t.group != "works" {
        let p = &mut w.polities[hit as usize - 1];
        (p.tech, p.unrest) = ((p.tech - 0.08).max(1.0), (p.unrest + 0.2).min(1.0));
    }
    let o = &mut w.others[who];
    (o.flux, o.wait, o.acts) = (left, PAUSE, o.acts + 1);
    let said = tidy(say);
    let said = if said.is_empty() { String::new() } else { format!(" “{said}”") };
    let text = format!("{}: {}.{said}", NAMES[who], t.label);
    w.event(Kind::Player, 2, Some(c), ["play.wick", "play.cinder"][who], text);
    Ok(())
}
/// Cinder brings the next trouble on, or hurries the one there is. On a calm world there is nothing to stir.
pub fn stir(w: &mut World, say: &str) -> Result<(), &'static str> {
    let o = w.others[CINDER];
    let hurry = w.trials.now.kind != 0;
    let cost = if hurry { HASTE_COST } else { STIR_COST };
    if !o.here || o.wait > 0.0 || o.peace > 0.0 || o.flux < cost || w.trials.care == 0 {
        return Err("Not now");
    }
    let text = if hurry {
        if w.trials.now.left <= 2.0 * HASTE {
            return Err("There is little time left as it is");
        }
        w.trials.now.left -= HASTE;
        "Cinder has hurried it along. There is less time than there was."
    } else {
        w.trials.rest = w.trials.rest.min(8.0);
        "Cinder is stirring something up. It will not be long now."
    };
    let o = &mut w.others[CINDER];
    (o.flux, o.wait, o.acts) = (o.flux - cost, PAUSE, o.acts + 1);
    let said = tidy(say);
    w.event(Kind::Player, 2, None, "play.cinder", if said.is_empty() { text.into() } else { format!("{text} “{said}”") });
    Ok(())
}
/// Wick hands over half of what it has.
pub fn share(w: &mut World) -> Result<f32, &'static str> {
    let o = &mut w.others[WICK];
    if !o.here || o.wait > 0.0 || o.flux < 40.0 {
        return Err("Wick has little to give just now");
    }
    let gift = (o.flux * 0.5).floor();
    (o.flux, o.wait) = (o.flux - gift, PAUSE);
    w.flux += gift;
    Ok(gift)
}
/// The player pays for peace and Cinder has agreed to it. The Flux is burned: it does not go into Cinder's purse.
pub fn make_peace(w: &mut World) -> Result<(), &'static str> {
    let o = &mut w.others[CINDER];
    if !o.here || o.peace > 0.0 {
        return Err("There is nothing to make peace about");
    }
    if w.flux < PEACE_COST {
        return Err("Peace costs 100 flux");
    }
    w.flux -= PEACE_COST;
    o.peace = PEACE;
    w.event(Kind::Player, 2, None, "play.peace", "Cinder has taken your Flux and gone off to watch it burn. There will be peace for a while.".into());
    Ok(())
}
