//! Small deterministic RNG (SplitMix64). Its whole state is one `u64`, so saves
//! resume on exactly the same random sequence.

#[derive(Clone, Debug, PartialEq)]
pub struct Rng(pub u64);

impl Rng {
    pub fn new(seed: u64) -> Self {
        Rng(seed ^ 0x9E37_79B9_7F4A_7C15)
    }
    pub fn next_u64(&mut self) -> u64 {
        self.0 = self.0.wrapping_add(0x9E37_79B9_7F4A_7C15);
        let mut z = self.0;
        z = (z ^ (z >> 30)).wrapping_mul(0xBF58_476D_1CE4_E5B9);
        z = (z ^ (z >> 27)).wrapping_mul(0x94D0_49BB_1331_11EB);
        z ^ (z >> 31)
    }
    /// Uniform in [0, 1).
    pub fn f(&mut self) -> f32 {
        (self.next_u64() >> 40) as f32 / (1u64 << 24) as f32
    }
    pub fn range(&mut self, a: f32, b: f32) -> f32 {
        a + (b - a) * self.f()
    }
    pub fn below(&mut self, n: usize) -> usize {
        ((self.next_u64() >> 32) * n as u64 >> 32) as usize
    }
    pub fn chance(&mut self, p: f32) -> bool {
        // A float has 24 good bits, so very long odds are drawn in two halves.
        if p < 1e-4 { self.f() < p * 1024.0 && self.f() < 1.0 / 1024.0 } else { self.f() < p }
    }
    /// Uniform direction on the unit sphere.
    pub fn dir(&mut self) -> [f32; 3] {
        let z = self.range(-1.0, 1.0);
        let a = self.range(0.0, std::f32::consts::TAU);
        let r = (1.0 - z * z).max(0.0).sqrt();
        [r * a.cos(), r * a.sin(), z]
    }
}

fn hash3(x: i32, y: i32, z: i32, seed: u32) -> f32 {
    let mut h = seed
        ^ (x as u32).wrapping_mul(0x8DA6_B343)
        ^ (y as u32).wrapping_mul(0xD816_3841)
        ^ (z as u32).wrapping_mul(0xCB1A_B31F);
    h = (h ^ (h >> 15)).wrapping_mul(0x2C1B_3C6D);
    h = (h ^ (h >> 12)).wrapping_mul(0x297A_2D39);
    (h ^ (h >> 15)) as f32 / u32::MAX as f32 * 2.0 - 1.0
}

/// Smooth value noise in roughly [-1, 1].
pub fn noise(p: [f32; 3], seed: u32) -> f32 {
    let fl = p.map(f32::floor);
    let [x, y, z] = fl.map(|v| v as i32);
    let s = |i: usize| {
        let t = p[i] - fl[i];
        t * t * (3.0 - 2.0 * t)
    };
    let (u, v, w) = (s(0), s(1), s(2));
    let l = |a: f32, b: f32, t: f32| a + (b - a) * t;
    let g = |dx, dy, dz| hash3(x + dx, y + dy, z + dz, seed);
    l(
        l(l(g(0, 0, 0), g(1, 0, 0), u), l(g(0, 1, 0), g(1, 1, 0), u), v),
        l(l(g(0, 0, 1), g(1, 0, 1), u), l(g(0, 1, 1), g(1, 1, 1), u), v),
        w,
    )
}

pub fn fbm(p: [f32; 3], freq: f32, octaves: u32, seed: u32) -> f32 {
    let (mut sum, mut amp, mut f, mut norm) = (0.0, 1.0, freq, 0.0);
    for o in 0..octaves {
        sum += amp * noise(p.map(|v| v * f + 17.3), seed.wrapping_add(o * 101));
        norm += amp;
        amp *= 0.5;
        f *= 2.03;
    }
    sum / norm
}
