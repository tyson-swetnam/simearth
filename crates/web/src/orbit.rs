//! Moons as they are shown. The simulation moves them by steps; here they glide round at the pace those steps keep.

/// The fastest a moon is shown going round, radians a second. Flat out, the true pace would be a blur.
const FASTEST: f32 = 0.5;

pub struct Orbit {
    pub dist: f32,
    pub radius: f32,
    pub incl: f32,
    pub phase: f32,
    /// What the simulation said last: distance, radius, phase.
    told: [f32; 3],
    pace: f32,
    speed: f32,
    /// Seconds since then, and seconds there usually are between.
    quiet: f32,
    usual: f32,
}

/// Take in `Sim::env`'s four numbers for each moon: distance, radius, inclination, phase.
pub fn heard(moons: &mut Vec<Orbit>, env: &[f32]) {
    let mut had = std::mem::take(moons);
    for m in env.chunks_exact(4) {
        // The inclination never changes, so it tells which moon this is when another has come or gone.
        let Some(k) = had.iter().position(|o| o.incl == m[2]) else {
            moons.push(Orbit { dist: m[0], radius: m[1], incl: m[2], phase: m[3], told: [m[0], m[1], m[3]], pace: 0.0, speed: 0.0, quiet: 0.0, usual: 0.2 });
            continue;
        };
        let mut o = had.swap_remove(k);
        (o.told[0], o.told[1]) = (m[0], m[1]);
        if o.quiet <= 0.0 {
            // Two at once, with nothing drawn between: the next will tell the pace of both.
            moons.push(o);
            continue;
        }
        let gap = o.quiet;
        let pace = ((m[3] - o.told[2]).rem_euclid(std::f32::consts::TAU) / gap).min(FASTEST);
        o.pace += (pace - o.pace) * (1.0 - (-gap / 0.8).exp());
        o.usual += (gap.min(3.0) - o.usual) * 0.2;
        o.told[2] = m[3];
        o.quiet = 0.0;
        moons.push(o);
    }
}

pub fn glide(moons: &mut [Orbit], dt: f32) {
    let k = 1.0 - (-dt / 0.7).exp();
    for o in moons {
        o.quiet += dt;
        if o.quiet > (3.0 * o.usual).max(0.5) {
            o.pace = 0.0; // time has been stopped
        }
        o.speed += (o.pace - o.speed) * k;
        o.phase = (o.phase + o.speed * dt) % std::f32::consts::TAU;
        o.dist += (o.told[0] - o.dist) * k;
        o.radius += (o.told[1] - o.radius) * k;
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn moons_glide_between_uneven_steps() {
        let mut moons = vec![];
        let (mut phase, mut wait) = (6.0f32, 0);
        let mut last = None;
        heard(&mut moons, &[60.0, 0.27, 5.0, phase]);
        for i in 0..1200 {
            // About eight steps a second, but never evenly, and stopped after fifteen seconds.
            if wait == 0 && i < 900 {
                phase = (phase + 0.012) % std::f32::consts::TAU;
                heard(&mut moons, &[60.0 + i as f32 * 0.001, 0.27, 5.0, phase]);
                wait = [5, 11, 7, 3, 12][i % 5];
            }
            wait = (wait - 1i32).max(0);
            let was = moons[0].phase;
            glide(&mut moons, 1.0 / 60.0);
            let step = (moons[0].phase - was).rem_euclid(std::f32::consts::TAU);
            if let Some(l) = last {
                let change: f32 = step - l;
                assert!(change.abs() < 0.0002, "frame {i}: {l} then {step}"); // a step of the simulation is 0.012
            }
            if i == 890 {
                assert!((0.0008..0.003).contains(&step), "{step}");
            }
            last = Some(step);
        }
        assert!(last.unwrap() < 1e-4, "still moving: {last:?}");
    }
    #[test]
    fn one_moon_leaving_does_not_move_another() {
        let mut moons = vec![];
        heard(&mut moons, &[60.0, 0.27, 5.0, 1.0, 20.0, 0.1, 9.0, 2.0]);
        heard(&mut moons, &[20.0, 0.1, 9.0, 2.0]);
        assert_eq!(moons.len(), 1);
        assert_eq!((moons[0].phase, moons[0].dist), (2.0, 20.0));
    }
}
