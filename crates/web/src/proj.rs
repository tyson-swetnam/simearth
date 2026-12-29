//! Map projections and the camera, on the CPU side. `shader.wgsl` has the same
//! forward formulas; `forward` here must match `project` there.
//!
//! World units are planet radii. The point the view is centred on always sits at the
//! origin, on the z = 0 plane, with north up (+y) and the viewer on +z.

use std::f32::consts::{FRAC_PI_2, PI};

pub type V3 = [f32; 3];
pub const GLOBE: usize = 0;
pub const NAMES: [&str; 7] = ["Globe", "Equirectangular", "Equal Earth", "Mollweide", "Winkel Tripel", "Azimuthal equidistant", "Stereographic"];
/// Cosine of the farthest angle from the centre each projection can show.
pub const CLIP: [f32; 7] = [-2.0, -2.0, -2.0, -2.0, -2.0, -0.9995, -0.55];

/// Half width and half height of the whole map.
pub fn extent(kind: usize) -> (f32, f32) {
    match kind {
        GLOBE => (1.0, 1.0),
        1 => (PI, FRAC_PI_2),
        2 => (2.7066, 1.3173),
        3 => (2.8284, 1.4142),
        4 => (2.5708, 1.5708),
        5 => (PI, PI),
        _ => (3.7, 3.7),
    }
}

/// Longitude from the centre meridian and latitude to the plane, for the flat world maps.
fn flat(kind: usize, x: f32, lat: f32) -> (f32, f32) {
    match kind {
        1 => (x, lat),
        2 => {
            // Equal Earth: Šavrič, Patterson & Jenny (2018).
            let (a1, a2, a3, a4) = (1.340264f32, -0.081106f32, 0.000893f32, 0.003796f32);
            let m = 3f32.sqrt() / 2.0;
            let l = (m * lat.sin()).asin();
            let (l2, l6) = (l * l, l.powi(6));
            (x * l.cos() / (m * (a1 + 3.0 * a2 * l2 + l6 * (7.0 * a3 + 9.0 * a4 * l2))), l * (a1 + a2 * l2 + l6 * (a3 + a4 * l2)))
        }
        3 => {
            let t = mollweide_angle(lat);
            (2.0 * 2f32.sqrt() / PI * x * t.cos(), 2f32.sqrt() * t.sin())
        }
        _ => {
            let a = (lat.cos() * (x / 2.0).cos()).clamp(-1.0, 1.0).acos();
            let s = if a < 1e-4 { 1.0 } else { a.sin() / a };
            (0.5 * (x * 2.0 / PI + 2.0 * lat.cos() * (x / 2.0).sin() / s), 0.5 * (lat + lat.sin() / s))
        }
    }
}
fn mollweide_angle(lat: f32) -> f32 {
    let goal = PI * lat.sin();
    // A start that is already good near the poles, where Newton struggles.
    let mut t = lat * 0.85;
    if lat.abs() > 1.3 {
        t = lat.signum() * (FRAC_PI_2 - (0.75 * PI * (1.0 - lat.sin().abs())).max(0.0).cbrt().min(0.6));
    }
    for _ in 0..6 {
        let d = 2.0 + 2.0 * (2.0 * t).cos();
        if d > 1e-4 {
            t -= ((2.0 * t + (2.0 * t).sin() - goal) / d).clamp(-0.5, 0.5);
        }
    }
    t.clamp(-FRAC_PI_2, FRAC_PI_2)
}

/// A direction in the planet's frame turned so the centre faces +z and north is up.
pub fn to_view(d: V3, lon0: f32, lat0: f32) -> V3 {
    let (sl, cl) = lon0.sin_cos();
    let (sp, cp) = lat0.sin_cos();
    let out = d[0] * cl + d[1] * sl;
    let east = -d[0] * sl + d[1] * cl;
    [east, cp * d[2] - sp * out, sp * d[2] + cp * out]
}
pub fn from_view(v: V3, lon0: f32, lat0: f32) -> V3 {
    let (sl, cl) = lon0.sin_cos();
    let (sp, cp) = lat0.sin_cos();
    let z = cp * v[1] + sp * v[2];
    let out = -sp * v[1] + cp * v[2];
    [out * cl - v[0] * sl, out * sl + v[0] * cl, z]
}
pub fn dir(lon: f32, lat: f32) -> V3 {
    [lat.cos() * lon.cos(), lat.cos() * lon.sin(), lat.sin()]
}
pub fn lonlat(d: V3) -> (f32, f32) {
    (d[1].atan2(d[0]), d[2].clamp(-1.0, 1.0).asin())
}
pub fn wrap(x: f32) -> f32 {
    (x + PI).rem_euclid(2.0 * PI) - PI
}

/// Where a direction lands in world space. `None` if this projection cannot show it.
pub fn forward(kind: usize, d: V3, lon0: f32, lat0: f32) -> Option<V3> {
    let v = to_view(d, lon0, lat0);
    if v[2] < CLIP[kind] {
        return None;
    }
    Some(match kind {
        GLOBE => [v[0], v[1], v[2] - 1.0],
        5 => {
            let c = v[2].clamp(-1.0, 1.0).acos();
            let k = if c < 1e-3 { 1.0 } else { c / c.sin().max(1e-6) };
            [v[0] * k, v[1] * k, 0.0]
        }
        6 => {
            let k = 2.0 / (1.0 + v[2]);
            [v[0] * k, v[1] * k, 0.0]
        }
        _ => {
            let (lon, lat) = lonlat(d);
            let (p, o) = (flat(kind, wrap(lon - lon0), lat), flat(kind, 0.0, lat0));
            [p.0 - o.0, p.1 - o.1, 0.0]
        }
    })
}

/// The direction shown at a point of the map plane.
pub fn inverse(kind: usize, x: f32, y: f32, lon0: f32, lat0: f32) -> Option<V3> {
    match kind {
        5 | 6 => {
            let r = x.hypot(y);
            let c = if kind == 5 { r } else { 2.0 * (r / 2.0).atan() };
            if c.cos() < CLIP[kind] || c > PI {
                return None;
            }
            let k = if r < 1e-6 { 1.0 } else { c.sin() / r };
            Some(from_view([x * k, y * k, c.cos()], lon0, lat0))
        }
        GLOBE => None,
        _ => {
            let o = flat(kind, 0.0, lat0);
            let (tx, ty) = (x + o.0, y + o.1);
            let (w, h) = extent(kind);
            let (mut lo, mut la) = ((tx / w * PI).clamp(-3.1, 3.1), (ty / h * FRAC_PI_2).clamp(-1.5, 1.5));
            for _ in 0..24 {
                let p = flat(kind, lo, la);
                let (ex, ey) = (p.0 - tx, p.1 - ty);
                let e = 1e-3;
                let (a, b) = (flat(kind, lo + e, la), flat(kind, lo, la + e));
                let (j11, j21) = ((a.0 - p.0) / e, (a.1 - p.1) / e);
                let (j12, j22) = ((b.0 - p.0) / e, (b.1 - p.1) / e);
                let det = j11 * j22 - j12 * j21;
                if det.abs() < 1e-9 {
                    break;
                }
                lo -= ((ex * j22 - ey * j12) / det).clamp(-0.5, 0.5);
                la = (la - ((ey * j11 - ex * j21) / det).clamp(-0.3, 0.3)).clamp(-FRAC_PI_2 + 1e-3, FRAC_PI_2 - 1e-3);
            }
            let p = flat(kind, lo, la);
            let miss = (p.0 - tx).hypot(p.1 - ty);
            (miss < 0.02 && lo.abs() <= PI + 0.01).then(|| dir(lo + lon0, la))
        }
    }
}

pub const FOV: f32 = 0.62;

/// The viewer: what they look at, how close, and from what slant.
#[derive(Clone, Debug)]
pub struct Camera {
    pub lon: f32,
    pub lat: f32,
    pub zoom: f32,
    pub tilt: f32,
    pub size: (f32, f32),
    pub from: usize,
    pub to: usize,
    /// Morph progress, 0 at `from`, 1 at `to`.
    pub t: f32,
}
impl Camera {
    fn fit(&self, kind: usize) -> f32 {
        let aspect = self.size.0 / self.size.1;
        let (w, h) = extent(kind);
        let k = (FOV / 2.0).tan();
        if kind == GLOBE {
            // The globe's silhouette is its tangent cone; leave a margin for air and moons.
            1.28 / (k * aspect.min(1.0)) - 0.4
        } else {
            1.04 * (h / k).max(w / (k * aspect))
        }
    }
    pub fn ease(&self) -> f32 {
        self.t * self.t * (3.0 - 2.0 * self.t)
    }
    pub fn dist(&self) -> f32 {
        let (a, b) = (self.fit(self.from), self.fit(self.to));
        (a + (b - a) * self.ease()) / self.zoom
    }
    pub fn eye(&self) -> V3 {
        let d = self.dist();
        [0.0, -d * self.tilt.sin(), d * self.tilt.cos()]
    }
    pub fn eased_globe(&self) -> f32 {
        let g = |k| (k == GLOBE) as u32 as f32;
        g(self.from) + (g(self.to) - g(self.from)) * self.ease()
    }
    /// Column-major view-projection matrix (depth 0..1) and its inverse.
    pub fn matrices(&self) -> ([f32; 16], [f32; 16]) {
        let d = self.dist();
        let (s, c) = self.tilt.sin_cos();
        let aspect = self.size.0 / self.size.1;
        let f = 1.0 / (FOV / 2.0).tan();
        let (near, far) = (d * 0.05, d + 40.0);
        let a = far / (near - far);
        let b = near * far / (near - far);
        // view: tilt about x, then step back by d.
        let view = [[1.0, 0.0, 0.0, 0.0], [0.0, c, s, 0.0], [0.0, -s, c, -d], [0.0, 0.0, 0.0, 1.0f32]];
        let p = [[f / aspect, 0.0, 0.0, 0.0], [0.0, f, 0.0, 0.0], [0.0, 0.0, a, b], [0.0, 0.0, -1.0, 0.0f32]];
        let mut m = [0f32; 16];
        for r in 0..4 {
            for k in 0..4 {
                m[k * 4 + r] = (0..4).map(|i| p[r][i] * view[i][k]).sum();
            }
        }
        // Analytic inverse: undo the projection, then the rigid view.
        let ip = [[aspect / f, 0.0, 0.0, 0.0], [0.0, 1.0 / f, 0.0, 0.0], [0.0, 0.0, 0.0, -1.0], [0.0, 0.0, 1.0 / b, a / b]];
        let iv = [[1.0, 0.0, 0.0, 0.0], [0.0, c, -s, -s * d], [0.0, s, c, c * d], [0.0, 0.0, 0.0, 1.0f32]];
        let mut n = [0f32; 16];
        for r in 0..4 {
            for k in 0..4 {
                n[k * 4 + r] = (0..4).map(|i| iv[r][i] * ip[i][k]).sum();
            }
        }
        (m, n)
    }
    fn ray(&self, x: f32, y: f32) -> V3 {
        let k = (FOV / 2.0).tan();
        let (a, b) = ((x / self.size.0 * 2.0 - 1.0) * k * self.size.0 / self.size.1, (1.0 - y / self.size.1 * 2.0) * k);
        let (s, c) = self.tilt.sin_cos();
        // Camera axes: right = x, up = (0, c, s), back = (0, -s, c).
        [a, b * c + s, b * s - c]
    }
    /// The planet direction under a pixel.
    pub fn pick(&self, x: f32, y: f32) -> Option<V3> {
        let (e, r) = (self.eye(), self.ray(x, y));
        if self.to == GLOBE {
            let o = [e[0], e[1], e[2] + 1.0];
            let a = r[0] * r[0] + r[1] * r[1] + r[2] * r[2];
            let b = o[0] * r[0] + o[1] * r[1] + o[2] * r[2];
            let c = o[0] * o[0] + o[1] * o[1] + o[2] * o[2] - 1.0;
            let q = b * b - a * c;
            if q < 0.0 {
                return None;
            }
            let t = (-b - q.sqrt()) / a;
            return Some(from_view([0, 1, 2].map(|i| o[i] + r[i] * t), self.lon, self.lat));
        }
        if r[2] >= -1e-5 {
            return None;
        }
        let t = -e[2] / r[2];
        inverse(self.to, e[0] + r[0] * t, e[1] + r[1] * t, self.lon, self.lat)
    }
    /// The pixel a direction is drawn at, if it can be seen.
    pub fn screen(&self, d: V3) -> Option<(f32, f32)> {
        let p = forward(self.to, d, self.lon, self.lat)?;
        let e = self.eye();
        if self.to == GLOBE {
            let v = [p[0], p[1], p[2] + 1.0];
            if v[0] * (e[0] - p[0]) + v[1] * (e[1] - p[1]) + v[2] * (e[2] - p[2]) < 0.0 {
                return None;
            }
        }
        self.project(p).map(|s| (s.0, s.1))
    }
    /// Pixel and distance from the eye of a point in world space, if it is ahead of the eye.
    pub fn project(&self, p: V3) -> Option<(f32, f32, f32)> {
        let (m, _) = self.matrices();
        let q: [f32; 4] = std::array::from_fn(|r| m[r] * p[0] + m[4 + r] * p[1] + m[8 + r] * p[2] + m[12 + r]);
        (q[3] > 0.02).then(|| ((q[0] / q[3] * 0.5 + 0.5) * self.size.0, (0.5 - q[1] / q[3] * 0.5) * self.size.1, q[3]))
    }
    pub fn pixels_per_unit(&self, depth: f32) -> f32 {
        self.size.1 / (2.0 * depth * (FOV / 2.0).tan())
    }
    /// Whether the globe stands between the eye and a point in world space.
    pub fn behind(&self, p: V3) -> bool {
        let e = self.eye();
        let o = [e[0], e[1], e[2] + 1.0];
        let r = [p[0] - e[0], p[1] - e[1], p[2] - e[2]];
        let (a, b) = (r[0] * r[0] + r[1] * r[1] + r[2] * r[2], o[0] * r[0] + o[1] * r[1] + o[2] * r[2]);
        let q = b * b - a * (o[0] * o[0] + o[1] * o[1] + o[2] * o[2] - 0.999);
        q > 0.0 && (-b - q.sqrt()) / a > 0.0 && (-b - q.sqrt()) / a < 1.0
    }
    /// The pixel of something `high` planet radii above the ground. Maps lean it toward the top of the screen.
    pub fn aloft(&self, d: V3, high: f32) -> Option<(f32, f32)> {
        if self.to == GLOBE {
            let v = to_view(d, self.lon, self.lat).map(|x| x * (1.0 + high));
            let p = [v[0], v[1], v[2] - 1.0];
            return if self.behind(p) { None } else { self.project(p).map(|s| (s.0, s.1)) };
        }
        let p = forward(self.to, d, self.lon, self.lat)?;
        self.project([p[0], p[1] + high * 0.55, p[2] + high * 0.2]).map(|s| (s.0, s.1))
    }
    /// World units per pixel at the point in focus.
    pub fn pixel(&self) -> f32 {
        2.0 * self.dist() * (FOV / 2.0).tan() / self.size.1
    }
    /// Angular radius about the centre that can be on screen.
    pub fn reach(&self) -> f32 {
        if self.t < 1.0 {
            return PI;
        }
        let d = self.dist();
        let half = d * (FOV / 2.0).tan() * (1.0f32.max(self.size.0 / self.size.1));
        let slant = 1.0 / (self.tilt.cos() - (FOV / 2.0).tan() * self.tilt.sin()).max(0.12);
        if self.to == GLOBE {
            let horizon = (1.0 / (1.0 + self.eye()[2])).acos() + 0.06 + self.tilt * 0.6;
            horizon.min(half * 1.6 * slant.powi(2) + 0.02)
        } else {
            half * 1.8 * slant.powi(2) + 0.02
        }
    }
    /// Half-width in longitude, then south and north limits, of what can be on screen.
    pub fn window(&self) -> (f32, f32, f32) {
        if self.t < 1.0 {
            return (PI, -FRAC_PI_2, FRAC_PI_2);
        }
        let r = self.reach();
        let (lo, hi) = (self.lat - r, self.lat + r);
        if r > 1.1 || (self.to > 4 && r > 0.6) || lo < -1.45 || hi > 1.45 {
            return (PI, lo.max(-FRAC_PI_2), hi.min(FRAC_PI_2));
        }
        let widest = lo.abs().max(hi.abs()).cos();
        ((r / widest * 1.1).min(PI), lo, hi)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn cam(kind: usize, lon: f32, lat: f32, zoom: f32, tilt: f32) -> Camera {
        Camera { lon, lat, zoom, tilt, size: (1200.0, 800.0), from: kind, to: kind, t: 1.0 }
    }
    #[test]
    fn projections_invert() {
        for kind in 1..7 {
            for lon in [-170.0f32, -60.0, 0.0, 45.0, 130.0] {
                for lat in [-80.0f32, -35.0, 0.0, 12.0, 60.0, 85.0] {
                    let d = dir(lon.to_radians(), lat.to_radians());
                    let Some(p) = forward(kind, d, 0.4, 0.3) else { continue };
                    let q = inverse(kind, p[0], p[1], 0.4, 0.3).unwrap_or_else(|| panic!("{} {lon} {lat}", NAMES[kind]));
                    let cos: f32 = (0..3).map(|i| d[i] * q[i]).sum();
                    assert!(cos > 0.9999, "{} {lon} {lat}: {cos}", NAMES[kind]);
                }
            }
        }
    }
    #[test]
    fn equal_area_maps_are_equal_area() {
        for kind in [2, 3] {
            let area = |lat: f32| {
                let e = 0.01;
                let (a, b, c) = (flat(kind, 0.5, lat), flat(kind, 0.5 + e, lat), flat(kind, 0.5, lat + e));
                ((b.0 - a.0) * (c.1 - a.1) - (b.1 - a.1) * (c.0 - a.0)).abs() / (lat + e / 2.0).cos()
            };
            assert!((area(0.1) / area(1.1) - 1.0).abs() < 0.02, "{}", NAMES[kind]);
        }
    }
    #[test]
    fn picking_undoes_drawing() {
        for kind in 0..7 {
            for (zoom, tilt) in [(1.0, 0.0), (5.0, 0.6)] {
                let c = cam(kind, 1.0, 0.5, zoom, tilt);
                for (dlon, dlat) in [(0.0, 0.0), (0.08, 0.05), (-0.1, 0.04)] {
                    let d = dir(1.0 + dlon, 0.5 + dlat);
                    let (x, y) = c.screen(d).unwrap();
                    let q = c.pick(x, y).unwrap();
                    let cos: f32 = (0..3).map(|i| d[i] * q[i]).sum();
                    assert!(cos > 0.99999, "{} zoom {zoom}: {cos}", NAMES[kind]);
                }
                let mid = c.screen(dir(1.0, 0.5)).unwrap();
                assert!((mid.0 - 600.0).abs() < 0.5 && (mid.1 - 400.0).abs() < 0.5);
            }
        }
    }
    #[test]
    fn matrix_inverse_is_right() {
        let (m, n) = cam(0, 0.3, 0.2, 2.0, 0.5).matrices();
        for r in 0..4 {
            for k in 0..4 {
                let v: f32 = (0..4).map(|i| m[i * 4 + r] * n[k * 4 + i]).sum();
                assert!((v - (r == k) as u32 as f32).abs() < 2e-3, "{r} {k} {v}");
            }
        }
    }
}
