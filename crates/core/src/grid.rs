//! Equirectangular grid on the unit sphere. Row 0 is the north-most row and
//! column 0 starts at longitude -180°.

use std::f32::consts::{PI, TAU};

#[derive(Clone)]
pub struct Grid {
    pub w: usize,
    pub h: usize,
    /// Unit vector to each cell centre.
    pub dir: Vec<[f32; 3]>,
    /// Latitude (radians) and its cosine for each row.
    pub lat: Vec<f32>,
    pub cos: Vec<f32>,
    /// Per-row area weight, normalised so the sum over all cells is 1.
    pub area: Vec<f32>,
}

pub fn dot(a: [f32; 3], b: [f32; 3]) -> f32 {
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}
pub fn cross(a: [f32; 3], b: [f32; 3]) -> [f32; 3] {
    [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
}
pub fn normalize(a: [f32; 3]) -> [f32; 3] {
    let l = dot(a, a).sqrt().max(1e-9);
    a.map(|v| v / l)
}
/// Rodrigues rotation of `v` about unit `axis`.
pub fn rotate(v: [f32; 3], axis: [f32; 3], angle: f32) -> [f32; 3] {
    let (s, c) = angle.sin_cos();
    let k = dot(axis, v) * (1.0 - c);
    let x = cross(axis, v);
    [0, 1, 2].map(|i| v[i] * c + x[i] * s + axis[i] * k)
}

impl Grid {
    pub fn new(w: usize, h: usize) -> Self {
        let lat: Vec<f32> = (0..h).map(|j| PI * (0.5 - (j as f32 + 0.5) / h as f32)).collect();
        let cos: Vec<f32> = lat.iter().map(|l| l.cos()).collect();
        let total: f32 = cos.iter().sum::<f32>() * w as f32;
        let area = cos.iter().map(|c| c / total).collect();
        let mut dir = Vec::with_capacity(w * h);
        for j in 0..h {
            for i in 0..w {
                let lon = ((i as f32 + 0.5) / w as f32) * TAU - PI;
                dir.push([cos[j] * lon.cos(), cos[j] * lon.sin(), lat[j].sin()]);
            }
        }
        Grid { w, h, dir, lat, cos, area }
    }
    pub fn n(&self) -> usize {
        self.w * self.h
    }
    /// Cell at a signed offset; wraps in longitude and folds over the poles.
    pub fn at(&self, i: isize, j: isize) -> usize {
        let (w, h) = (self.w as isize, self.h as isize);
        let (mut i, mut j) = (i, j);
        if j < 0 {
            j = -1 - j;
            i += w / 2;
        } else if j >= h {
            j = 2 * h - 1 - j;
            i += w / 2;
        }
        (j * w + i.rem_euclid(w)) as usize
    }
    pub fn off(&self, c: usize, di: isize, dj: isize) -> usize {
        self.at((c % self.w) as isize + di, (c / self.w) as isize + dj)
    }
    /// East, west, north, south neighbours.
    pub fn nb4(&self, c: usize) -> [usize; 4] {
        [self.off(c, 1, 0), self.off(c, -1, 0), self.off(c, 0, -1), self.off(c, 0, 1)]
    }
    pub fn nb(&self, c: usize, k: usize) -> usize {
        const D: [(isize, isize); 8] =
            [(1, 0), (-1, 0), (0, -1), (0, 1), (1, 1), (-1, 1), (1, -1), (-1, -1)];
        self.off(c, D[k].0, D[k].1)
    }
    pub fn cell_of(&self, d: [f32; 3]) -> usize {
        let lat = d[2].clamp(-1.0, 1.0).asin();
        let lon = d[1].atan2(d[0]);
        let i = ((lon + PI) / TAU * self.w as f32) as usize % self.w;
        let j = (((0.5 - lat / PI) * self.h as f32) as usize).min(self.h - 1);
        j * self.w + i
    }
    pub fn lonlat(&self, c: usize) -> (f32, f32) {
        let lon = ((c % self.w) as f32 + 0.5) / self.w as f32 * 360.0 - 180.0;
        (lon, self.lat[c / self.w].to_degrees())
    }
    /// Angle between two cells, radians.
    pub fn disc_distance(&self, a: usize, b: usize) -> f32 {
        dot(self.dir[a], self.dir[b]).clamp(-1.0, 1.0).acos()
    }
    /// Cells within `radius` radians of `c`, with their falloff (1 at centre, 0 at rim).
    pub fn disc(&self, c: usize, radius: f32) -> Vec<(usize, f32)> {
        let d = self.dir[c];
        let j = c / self.w;
        let rows = (radius / PI * self.h as f32).ceil() as usize + 1;
        let mut out = vec![];
        for jj in j.saturating_sub(rows)..(j + rows + 1).min(self.h) {
            for ii in 0..self.w {
                let k = jj * self.w + ii;
                let a = dot(d, self.dir[k]).clamp(-1.0, 1.0).acos();
                if a <= radius || k == c {
                    out.push((k, (1.0 - a / radius).max(0.0)));
                }
            }
        }
        out
    }
}
