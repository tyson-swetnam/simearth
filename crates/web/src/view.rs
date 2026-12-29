//! The WebGPU view: one mesh drawn through any projection, fine relief carried by the
//! plates, sky, moons and animated streamlines.

use crate::flow::{FH, FW};
use crate::orbit;
use crate::proj::{self, Camera, GLOBE, V3, dir, from_view, lonlat, to_view, wrap};
use std::f32::consts::{FRAC_PI_2, PI, TAU};
use wasm_bindgen::prelude::*;
use wgpu::BufferUsages as B;
use wgpu::TextureUsages as T;

const MESH_W: u32 = 448;
const MESH_H: u32 = 256;
const PARTICLES: usize = 5000;
const POINTS: usize = 18;
const SAMPLES: u32 = 4;
const UNIFORMS: usize = 104;
const DEPTH: wgpu::TextureFormat = wgpu::TextureFormat::Depth24Plus;

struct Planet {
    w: u32,
    h: u32,
    dw: u32,
    dh: u32,
    ground: wgpu::Texture,
    skin: wgpu::Texture,
    works: wgpu::Texture,
    overlay: wgpu::Texture,
    map: wgpu::Texture,
    detail: [wgpu::Texture; 2],
    groups: [wgpu::BindGroup; 2],
    /// Which of the pair of detail textures is current.
    cur: usize,
    mips: u32,
    seed: u32,
    measured: bool,
    petal: bool,
    nearest: bool,
    moves: u32,
    /// Heights as the shader reads them, relative to the sea.
    elev: Vec<f32>,
}

struct Rng(u32);
impl Rng {
    fn f(&mut self) -> f32 {
        self.0 ^= self.0 << 13;
        self.0 ^= self.0 >> 17;
        self.0 ^= self.0 << 5;
        (self.0 >> 8) as f32 / 16_777_216.0
    }
}

#[wasm_bindgen]
pub struct View {
    surface: wgpu::Surface<'static>,
    config: wgpu::SurfaceConfiguration,
    device: wgpu::Device,
    queue: wgpu::Queue,
    adapter_name: String,
    layout: wgpu::BindGroupLayout,
    uniform: wgpu::Buffer,
    sampler: wgpu::Sampler,
    planet_pipe: wgpu::RenderPipeline,
    sky_pipe: wgpu::RenderPipeline,
    front_pipe: wgpu::RenderPipeline,
    line_pipe: wgpu::RenderPipeline,
    verts: wgpu::Buffer,
    index: wgpu::Buffer,
    index_n: u32,
    trail_buf: wgpu::Buffer,
    trail_group: wgpu::BindGroup,
    make_pipe: wgpu::ComputePipeline,
    carry_pipe: wgpu::ComputePipeline,
    shrink_pipe: wgpu::ComputePipeline,
    targets: (wgpu::TextureView, wgpu::TextureView),
    planet: Option<Planet>,
    cam: Camera,
    env: Vec<f32>,
    moons: Vec<orbit::Orbit>,
    flow: Vec<f32>,
    flow_scale: f32,
    trail: Vec<[f32; 4]>,
    age: Vec<f32>,
    rng: Rng,
    ratio: f32,
    last: f64,
    spin: f32,
    // Options
    overlay_on: f32,
    graticule: f32,
    clouds: f32,
    night: bool,
    turning: bool,
    sel: [f32; 4],
    fly: Option<(f32, f32, f32)>,
}

fn px_texture(d: &wgpu::Device, w: u32, h: u32, format: wgpu::TextureFormat, mips: u32, samples: u32, usage: T) -> wgpu::Texture {
    d.create_texture(&wgpu::TextureDescriptor {
        label: None,
        size: wgpu::Extent3d { width: w, height: h, depth_or_array_layers: 1 },
        mip_level_count: mips,
        sample_count: samples,
        dimension: wgpu::TextureDimension::D2,
        format,
        usage,
        view_formats: &[],
        texture_binding_view_dimension: None,
    })
}
fn targets(d: &wgpu::Device, c: &wgpu::SurfaceConfiguration) -> (wgpu::TextureView, wgpu::TextureView) {
    let t = |f| px_texture(d, c.width, c.height, f, 1, SAMPLES, T::RENDER_ATTACHMENT).create_view(&Default::default());
    (t(c.format), t(DEPTH))
}
fn whole(t: &wgpu::Texture) -> wgpu::TextureView {
    t.create_view(&Default::default())
}
fn level(t: &wgpu::Texture, i: u32) -> wgpu::TextureView {
    t.create_view(&wgpu::TextureViewDescriptor { base_mip_level: i, mip_level_count: Some(1), ..Default::default() })
}

#[wasm_bindgen]
impl View {
    pub async fn create(canvas: web_sys::HtmlCanvasElement) -> Result<View, String> {
        let (width, height) = (canvas.width().max(1), canvas.height().max(1));
        let instance = wgpu::Instance::new(wgpu::InstanceDescriptor::new_without_display_handle());
        let surface = instance.create_surface(wgpu::SurfaceTarget::Canvas(canvas)).map_err(|e| e.to_string())?;
        let (adapter, device, queue) =
            crate::climate_gpu::device("view", |_| wgpu::Limits::default(), Some((&instance, &surface))).await?;
        let info = adapter.get_info();
        let mut config = surface.get_default_config(&adapter, width, height).ok_or("This canvas cannot be drawn to")?;
        // The shader writes display-ready colours itself.
        config.format = config.format.remove_srgb_suffix();
        surface.configure(&device, &config);

        let uniform = device.create_buffer(&wgpu::BufferDescriptor { label: None, size: UNIFORMS as u64 * 4, usage: B::UNIFORM | B::COPY_DST, mapped_at_creation: false });
        let sampler = device.create_sampler(&wgpu::SamplerDescriptor {
            address_mode_u: wgpu::AddressMode::Repeat,
            mag_filter: wgpu::FilterMode::Linear,
            min_filter: wgpu::FilterMode::Linear,
            ..Default::default()
        });
        let both = wgpu::ShaderStages::VERTEX_FRAGMENT;
        let tex = |binding, filterable| wgpu::BindGroupLayoutEntry {
            binding, visibility: both, count: None,
            ty: wgpu::BindingType::Texture { sample_type: wgpu::TextureSampleType::Float { filterable }, view_dimension: wgpu::TextureViewDimension::D2, multisampled: false },
        };
        let layout = device.create_bind_group_layout(&wgpu::BindGroupLayoutDescriptor {
            label: None,
            entries: &[
                wgpu::BindGroupLayoutEntry { binding: 0, visibility: both, count: None,
                    ty: wgpu::BindingType::Buffer { ty: wgpu::BufferBindingType::Uniform, has_dynamic_offset: false, min_binding_size: None } },
                wgpu::BindGroupLayoutEntry { binding: 1, visibility: both, count: None, ty: wgpu::BindingType::Sampler(wgpu::SamplerBindingType::Filtering) },
                tex(2, true), tex(3, true), tex(4, true), tex(5, false), tex(6, true),
            ],
        });
        let trail_layout = device.create_bind_group_layout(&wgpu::BindGroupLayoutDescriptor {
            label: None,
            entries: &[wgpu::BindGroupLayoutEntry { binding: 0, visibility: wgpu::ShaderStages::VERTEX, count: None,
                ty: wgpu::BindingType::Buffer { ty: wgpu::BufferBindingType::Storage { read_only: true }, has_dynamic_offset: false, min_binding_size: None } }],
        });
        let module = device.create_shader_module(wgpu::include_wgsl!("shader.wgsl"));
        let pipe = |label: &str, vs: &str, fs: &str, mesh: bool, blend: bool, depth: bool, lines: bool| {
            let groups: &[Option<&wgpu::BindGroupLayout>] = if lines { &[Some(&layout), Some(&trail_layout)] } else { &[Some(&layout)] };
            let pl = device.create_pipeline_layout(&wgpu::PipelineLayoutDescriptor { label: None, bind_group_layouts: groups, immediate_size: 0 });
            let vb = Some(wgpu::VertexBufferLayout { array_stride: 8, step_mode: wgpu::VertexStepMode::Vertex, attributes: &wgpu::vertex_attr_array![0 => Float32x2] });
            device.create_render_pipeline(&wgpu::RenderPipelineDescriptor {
                label: Some(label),
                layout: Some(&pl),
                vertex: wgpu::VertexState { module: &module, entry_point: Some(vs), compilation_options: Default::default(), buffers: if mesh { std::slice::from_ref(&vb) } else { &[] } },
                primitive: Default::default(),
                depth_stencil: Some(wgpu::DepthStencilState {
                    format: DEPTH,
                    depth_write_enabled: Some(mesh),
                    depth_compare: Some(if depth { wgpu::CompareFunction::LessEqual } else { wgpu::CompareFunction::Always }),
                    stencil: Default::default(), bias: Default::default(),
                }),
                multisample: wgpu::MultisampleState { count: SAMPLES, ..Default::default() },
                fragment: Some(wgpu::FragmentState {
                    module: &module, entry_point: Some(fs), compilation_options: Default::default(),
                    targets: &[Some(wgpu::ColorTargetState { format: config.format, blend: blend.then_some(wgpu::BlendState::ALPHA_BLENDING), write_mask: wgpu::ColorWrites::ALL })],
                }),
                multiview_mask: None,
                cache: None,
            })
        };
        let planet_pipe = pipe("planet", "vs", "fs", true, false, true, false);
        let sky_pipe = pipe("sky", "sky_vs", "sky_fs", false, false, false, false);
        let front_pipe = pipe("front", "sky_vs", "front_fs", false, true, false, false);
        let line_pipe = pipe("lines", "line_vs", "line_fs", false, true, true, true);
        let dm = device.create_shader_module(wgpu::include_wgsl!("detail.wgsl"));
        let comp = |e: &str| device.create_compute_pipeline(&wgpu::ComputePipelineDescriptor {
            label: Some(e), layout: None, module: &dm, entry_point: Some(e), compilation_options: Default::default(), cache: None,
        });

        let mut verts: Vec<[f32; 2]> = vec![];
        for j in 0..=MESH_H {
            for i in 0..=MESH_W {
                verts.push([i as f32 / MESH_W as f32, j as f32 / MESH_H as f32]);
            }
        }
        let mut index: Vec<u32> = vec![];
        for j in 0..MESH_H {
            for i in 0..MESH_W {
                let a = j * (MESH_W + 1) + i;
                let b = a + MESH_W + 1;
                index.extend([a, a + 1, b, b, a + 1, b + 1]);
            }
        }
        let filled = |data: &[u8], usage| {
            let b = device.create_buffer(&wgpu::BufferDescriptor { label: None, size: data.len() as u64, usage: usage | B::COPY_DST, mapped_at_creation: false });
            queue.write_buffer(&b, 0, data);
            b
        };
        let verts_b = filled(bytemuck::cast_slice(&verts), B::VERTEX);
        let index_b = filled(bytemuck::cast_slice(&index), B::INDEX);
        let trail = vec![[0f32; 4]; PARTICLES * POINTS];
        let trail_buf = filled(bytemuck::cast_slice(&trail), B::STORAGE);
        let trail_group = device.create_bind_group(&wgpu::BindGroupDescriptor {
            label: None, layout: &trail_layout,
            entries: &[wgpu::BindGroupEntry { binding: 0, resource: trail_buf.as_entire_binding() }],
        });
        Ok(View {
            adapter_name: format!("{} {}", info.name, info.device).trim().to_string(),
            targets: targets(&device, &config),
            make_pipe: comp("make"),
            carry_pipe: comp("carry"),
            shrink_pipe: comp("shrink"),
            surface, layout, uniform, sampler, planet_pipe, sky_pipe, front_pipe, line_pipe,
            verts: verts_b, index: index_b, index_n: index.len() as u32, trail_buf, trail_group,
            planet: None,
            cam: Camera { lon: 0.2, lat: 0.25, zoom: 1.0, tilt: 0.0, size: (width as f32, height as f32), from: GLOBE, to: GLOBE, t: 1.0 },
            config, device, queue,
            env: vec![0.0; 13], moons: vec![],
            flow: vec![], flow_scale: 0.0, trail, age: vec![0.0; PARTICLES], rng: Rng(0x9e37_79b9),
            ratio: 1.0, last: 0.0, spin: 0.0,
            overlay_on: 0.0, graticule: 1.0, clouds: 1.0, night: false, turning: false, sel: [0.0; 4], fly: None,
        })
    }

    pub fn adapter(&self) -> String { self.adapter_name.clone() }
    pub fn max_detail(&self) -> u32 { self.device.limits().max_texture_dimension_2d.min(4096) }

    pub fn resize(&mut self, w: u32, h: u32, ratio: f32) {
        let max = self.device.limits().max_texture_dimension_2d;
        (self.config.width, self.config.height) = (w.clamp(1, max), h.clamp(1, max));
        self.surface.configure(&self.device, &self.config);
        self.targets = targets(&self.device, &self.config);
        self.cam.size = (self.config.width as f32, self.config.height as f32);
        self.ratio = ratio;
    }

    /// Start showing a new planet. Fine relief is noise until `set_topography`.
    pub fn set_planet(&mut self, w: u32, h: u32, detail: u32, seed: u32, petal: bool) {
        let d = &self.device;
        let dw = detail.clamp(w, self.max_detail());
        let dh = dw / 2;
        let mips = (dh / 64).max(1).ilog2() + 1;
        let use_ = T::TEXTURE_BINDING | T::COPY_DST;
        let ground = px_texture(d, w, h, wgpu::TextureFormat::Rgba16Float, 1, 1, use_);
        let skin = px_texture(d, w, h, wgpu::TextureFormat::Rgba8Unorm, 1, 1, use_);
        let works = px_texture(d, w, h, wgpu::TextureFormat::Rgba8Unorm, 1, 1, use_);
        let overlay = px_texture(d, w, h, wgpu::TextureFormat::Rgba8Unorm, 1, 1, use_);
        let map = px_texture(d, w, h, wgpu::TextureFormat::R8Uint, 1, 1, use_);
        let detail = [0, 1].map(|_| px_texture(d, dw, dh, wgpu::TextureFormat::R32Float, mips, 1, use_ | T::STORAGE_BINDING));
        let groups = [0, 1].map(|i| {
            let views = [whole(&ground), whole(&skin), whole(&overlay), whole(&detail[i]), whole(&works)];
            let mut e = vec![
                wgpu::BindGroupEntry { binding: 0, resource: self.uniform.as_entire_binding() },
                wgpu::BindGroupEntry { binding: 1, resource: wgpu::BindingResource::Sampler(&self.sampler) },
            ];
            e.extend(views.iter().enumerate().map(|(b, v)| wgpu::BindGroupEntry { binding: b as u32 + 2, resource: wgpu::BindingResource::TextureView(v) }));
            d.create_bind_group(&wgpu::BindGroupDescriptor { label: None, layout: &self.layout, entries: &e })
        });
        self.moons.clear();
        self.planet = Some(Planet {
            w, h, dw, dh, ground, skin, works, overlay, map, detail, groups, cur: 0, mips, seed, petal,
            measured: false, nearest: false, moves: 0, elev: vec![0.0; (w * h) as usize],
        });
        self.compute_detail(None);
        self.trail.fill([0.0; 4]);
        self.age.fill(0.0);
    }

    fn write(&self, t: &wgpu::Texture, data: &[u8], w: u32, h: u32, bytes: u32) {
        self.queue.write_texture(
            wgpu::TexelCopyTextureInfo { texture: t, mip_level: 0, origin: wgpu::Origin3d::ZERO, aspect: wgpu::TextureAspect::All },
            data,
            wgpu::TexelCopyBufferLayout { offset: 0, bytes_per_row: Some(w * bytes), rows_per_image: Some(h) },
            wgpu::Extent3d { width: w, height: h, depth_or_array_layers: 1 },
        );
    }

    pub fn upload(&mut self, ground: &[u16], skin: &[u8], env: Vec<f32>) -> Result<(), String> {
        let Some(p) = &self.planet else { return Ok(()) };
        let n = (p.w * p.h) as usize;
        if ground.len() != n * 4 || skin.len() != n * 8 || env.len() < 13 {
            return Err("Frame does not match the planet".into());
        }
        self.write(&p.ground, bytemuck::cast_slice(ground), p.w, p.h, 8);
        self.write(&p.skin, &skin[..n * 4], p.w, p.h, 4);
        self.write(&p.works, &skin[n * 4..], p.w, p.h, 4);
        let p = self.planet.as_mut().unwrap();
        for (e, g) in p.elev.iter_mut().zip(ground.chunks_exact(4)) {
            *e = unhalf(g[0]);
        }
        let n = env[12] as usize * 4;
        orbit::heard(&mut self.moons, env.get(13..13 + n).unwrap_or(&[]));
        self.env = env;
        Ok(())
    }
    pub fn upload_overlay(&mut self, data: &[u8], nearest: bool, opacity: f32) {
        let Some(p) = &mut self.planet else { return };
        p.nearest = nearest;
        self.overlay_on = opacity;
        let p = self.planet.as_ref().unwrap();
        if data.len() == (p.w * p.h * 4) as usize {
            self.write(&p.overlay, data, p.w, p.h, 4);
        }
    }

    /// Measured heights (4096×2048, metres/8, delta coded; see tools/bake_topography.py).
    /// What the simulation's own grid misses becomes the fine relief.
    /// `fresh` compares against the simulated ground; otherwise only against the survey's own
    /// broad shape, so that land a player has moved stays moved.
    pub fn set_topography(&mut self, raw: &[u8], fresh: bool) -> Result<(), String> {
        const W: usize = 4096;
        const H: usize = 2048;
        if raw.len() != W * H * 2 {
            return Err("Unexpected topography size".into());
        }
        let Some(p) = &mut self.planet else { return Ok(()) };
        let (lo, hi) = raw.split_at(W * H);
        let (dw, dh) = (p.dw as usize, p.dh as usize);
        let k = W / dw;
        let mut out = vec![0f32; dw * dh];
        for j in 0..H {
            let mut v = 0i16;
            for i in 0..W {
                let n = j * W + i;
                v = v.wrapping_add(i16::from_le_bytes([lo[n], hi[n]]));
                out[j / k * dw + i / k] += v as f32 * 8.0 / (k * k) as f32;
            }
        }
        let (w, h) = (p.w as usize, p.h as usize);
        let mut sea = self.env[0];
        let mut broad = vec![];
        if !fresh {
            sea = 0.0;
            broad = vec![0f32; w * h];
            let f = dw / w;
            for (i, v) in out.iter().enumerate() {
                broad[i / dw / f * w + i % dw / f] += v / (f * f) as f32;
            }
        }
        let base = if fresh { &p.elev } else { &broad };
        for j in 0..dh {
            let y = (j as f32 + 0.5) / dh as f32 * h as f32 - 0.5;
            let (wy, jy) = (spline(y.rem_euclid(1.0)), y.floor() as i32);
            for i in 0..dw {
                let x = (i as f32 + 0.5) / dw as f32 * w as f32 - 0.5;
                let (wx, ix) = (spline(x.rem_euclid(1.0)), x.floor() as i32);
                let mut s = 0.0;
                for (b, wb) in wy.iter().enumerate() {
                    let r = (jy - 1 + b as i32).clamp(0, h as i32 - 1) as usize * w;
                    for (a, wa) in wx.iter().enumerate() {
                        s += wa * wb * base[r + (ix - 1 + a as i32).rem_euclid(w as i32) as usize];
                    }
                }
                out[j * dw + i] -= s + sea;
            }
        }
        p.measured = true;
        let p = self.planet.as_ref().unwrap();
        self.write(&p.detail[p.cur], bytemuck::cast_slice(&out), p.dw, p.dh, 4);
        self.shrink();
        Ok(())
    }

    /// Carry the fine relief along with one step of plate motion.
    pub fn apply_move(&mut self, rot: &[f32], map: &[u8]) {
        let Some(p) = &self.planet else { return };
        if map.len() == (p.w * p.h) as usize {
            self.write(&p.map, map, p.w, p.h, 1);
            self.compute_detail(Some(rot));
        }
    }

    fn compute_detail(&mut self, rot: Option<&[f32]>) {
        let p = self.planet.as_mut().unwrap();
        let mut u = [0f32; 56];
        u[..4].copy_from_slice(&[p.dw as f32, p.dh as f32, p.w as f32, p.h as f32]);
        u[6] = (p.seed % 65_521) as f32;
        if let Some(r) = rot {
            p.moves += 1;
            // The same rounding trick the simulation uses, on the finer grid.
            u[4] = (p.moves as f32 * 0.754_877_7).fract() - 0.5;
            u[5] = (p.moves as f32 * 0.569_840_3).fract() - 0.5;
            let n = r.len().min(48);
            u[8..8 + n].copy_from_slice(&r[..n]);
        }
        let next = if rot.is_some() { 1 - p.cur } else { p.cur };
        let d = &self.device;
        let ub = d.create_buffer(&wgpu::BufferDescriptor { label: None, size: 224, usage: B::UNIFORM | B::COPY_DST, mapped_at_creation: false });
        self.queue.write_buffer(&ub, 0, bytemuck::cast_slice(&u));
        let (src, dst, map) = (level(&p.detail[1 - next], 0), level(&p.detail[next], 0), whole(&p.map));
        let bind = |binding, v| wgpu::BindGroupEntry { binding, resource: wgpu::BindingResource::TextureView(v) };
        let mut entries = vec![wgpu::BindGroupEntry { binding: 0, resource: ub.as_entire_binding() }, bind(2, &dst)];
        let pipe = if rot.is_some() {
            entries.extend([bind(1, &src), bind(3, &map)]);
            &self.carry_pipe
        } else {
            &self.make_pipe
        };
        let group = d.create_bind_group(&wgpu::BindGroupDescriptor { label: None, layout: &pipe.get_bind_group_layout(0), entries: &entries });
        let mut enc = d.create_command_encoder(&Default::default());
        {
            let mut pass = enc.begin_compute_pass(&Default::default());
            pass.set_pipeline(pipe);
            pass.set_bind_group(0, &group, &[]);
            pass.dispatch_workgroups(p.dw.div_ceil(8), p.dh.div_ceil(8), 1);
        }
        self.queue.submit([enc.finish()]);
        p.cur = next;
        self.shrink();
    }
    fn shrink(&self) {
        let p = self.planet.as_ref().unwrap();
        let t = &p.detail[p.cur];
        let mut enc = self.device.create_command_encoder(&Default::default());
        for m in 1..p.mips {
            let (a, b) = (level(t, m - 1), level(t, m));
            let group = self.device.create_bind_group(&wgpu::BindGroupDescriptor {
                label: None,
                layout: &self.shrink_pipe.get_bind_group_layout(0),
                entries: &[
                    wgpu::BindGroupEntry { binding: 1, resource: wgpu::BindingResource::TextureView(&a) },
                    wgpu::BindGroupEntry { binding: 2, resource: wgpu::BindingResource::TextureView(&b) },
                ],
            });
            let mut pass = enc.begin_compute_pass(&Default::default());
            pass.set_pipeline(&self.shrink_pipe);
            pass.set_bind_group(0, &group, &[]);
            pass.dispatch_workgroups((p.dw >> m).div_ceil(8), (p.dh >> m).div_ceil(8), 1);
        }
        self.queue.submit([enc.finish()]);
    }

    /// Motion field for the streamlines; `scale` turns its units into radians per second on screen.
    pub fn set_flow(&mut self, data: Vec<f32>, scale: f32) {
        if self.flow_scale != scale {
            self.trail.fill([0.0; 4]);
            self.age.fill(0.0);
        }
        self.flow = if data.len() == FW * FH * 2 { data } else { vec![] };
        // Draw slow water visibly beside fast jets: screen speed goes as the root of real speed.
        for v in self.flow.chunks_exact_mut(2) {
            let s = v[0].hypot(v[1]).sqrt().max(1e-3);
            (v[0], v[1]) = (v[0] / s, v[1] / s);
        }
        self.flow_scale = scale;
    }

    // ----- options -----
    pub fn set_options(&mut self, graticule: bool, clouds: bool, night: bool, turning: bool) {
        (self.graticule, self.clouds) = (graticule as u8 as f32, clouds as u8 as f32);
        (self.night, self.turning) = (night, turning);
    }
    pub fn set_brush(&mut self, lon: f32, lat: f32, radius: f32) {
        let d = dir(lon.to_radians(), lat.to_radians());
        self.sel = [d[0], d[1], d[2], radius];
    }

    // ----- camera -----
    pub fn projection(&self) -> usize { self.cam.to }
    pub fn set_projection(&mut self, kind: usize) {
        if kind < proj::NAMES.len() && kind != self.cam.to {
            self.cam.from = self.cam.to;
            self.cam.to = kind;
            self.cam.t = 0.0;
            // Seen whole, a flat map sits a little high to clear the controls below it.
            let whole = if (1..5).contains(&kind) { (-0.13, 0.88) } else { (0.25, 1.0) };
            if self.planet.is_none() {
                // Nothing on show yet, so there is nothing to morph.
                self.cam.from = kind;
                self.cam.t = 1.0;
                (self.cam.lat, self.cam.zoom) = whole;
            } else if self.cam.zoom < 1.3 {
                self.fly = Some((self.cam.lon, whole.0, whole.1));
            }
        }
    }
    pub fn zoom(&self) -> f32 { self.cam.zoom }
    pub fn center(&self) -> Vec<f32> { vec![self.cam.lon.to_degrees(), self.cam.lat.to_degrees()] }
    pub fn tilt(&mut self, by: f32) { self.cam.tilt = (self.cam.tilt + by).clamp(0.0, 1.05) }
    pub fn tilt_now(&self) -> f32 { self.cam.tilt }

    /// Drag the map so the point under the first pixel moves to the second.
    pub fn drag(&mut self, x0: f32, y0: f32, x1: f32, y1: f32) {
        self.fly = None;
        let k = self.cam.pixel();
        let cos = self.cam.lat.cos().max(0.12);
        let (dx, dy) = ((x1 - x0) * k, (y1 - y0) * k / self.cam.tilt.cos().max(0.35));
        let (sx, sy) = match self.cam.to {
            GLOBE => (1.0 / cos, 1.0),
            1 => (1.0, 1.0),
            5 | 6 => (1.0 / cos, 1.0),
            k => { let e = proj::extent(k); (PI / e.0, FRAC_PI_2 / e.1) }
        };
        self.cam.lon = wrap(self.cam.lon - dx * sx);
        self.cam.lat = (self.cam.lat + dy * sy).clamp(-1.5, 1.5);
    }
    /// Zoom by a factor, holding the place under the pointer still.
    pub fn zoom_at(&mut self, by: f32, x: f32, y: f32) {
        self.fly = None;
        let before = self.cam.pick(x, y);
        self.cam.zoom = (self.cam.zoom * by).clamp(0.6, 80.0);
        if let (Some(a), true) = (before, by > 1.0 || self.cam.zoom > 1.2) {
            for _ in 0..3 {
                let Some(b) = self.cam.pick(x, y) else { break };
                let (a, b) = (lonlat(a), lonlat(b));
                self.cam.lon = wrap(self.cam.lon + wrap(a.0 - b.0).clamp(-0.5, 0.5));
                self.cam.lat = (self.cam.lat + a.1 - b.1).clamp(-1.5, 1.5);
            }
        }
    }
    pub fn fly_to(&mut self, lon: f32, lat: f32, zoom: f32) {
        self.fly = Some((lon.to_radians(), lat.to_radians().clamp(-1.5, 1.5), zoom.clamp(0.6, 80.0)));
    }
    /// [longitude, latitude] in degrees under a pixel, or nothing if that is sky.
    pub fn pick(&self, x: f32, y: f32) -> Option<Vec<f32>> {
        let (lon, lat) = lonlat(self.cam.pick(x, y)?);
        (lon.is_finite() && lat.is_finite()).then(|| vec![lon.to_degrees(), lat.to_degrees()])
    }
    /// Pixels for pairs of degrees. Hidden points come back as NaN.
    pub fn place(&self, lonlat: &[f32]) -> Vec<f32> {
        lonlat.chunks_exact(2).flat_map(|p| {
            let s = self.cam.screen(dir(p[0].to_radians(), p[1].to_radians()));
            s.map_or([f32::NAN; 2], |s| [s.0, s.1])
        }).collect()
    }

    /// Pixels for triples of longitude, latitude and height in planet radii. Behind the planet is NaN.
    pub fn aloft(&self, at: &[f32]) -> Vec<f32> {
        at.chunks_exact(3).flat_map(|p| {
            self.cam.aloft(dir(p[0].to_radians(), p[1].to_radians()), p[2]).map_or([f32::NAN; 2], |s| [s.0, s.1])
        }).collect()
    }
    /// A band round the planet, `high` radii up and `wide` across, on a tilted orbit. For each of `n` steps from
    /// `from` radians on: the pixels of its two edges and how near they are, 0 to 1. Behind the planet is NaN.
    pub fn hoop(&self, n: usize, from: f32, step: f32, lean: f32, node: f32, high: f32, wide: f32) -> Vec<f32> {
        let (sl, cl) = lean.sin_cos();
        let (sn, cn) = node.sin_cos();
        let turn = |p: V3| {
            let q = [p[0], p[1] * cl - p[2] * sl, p[1] * sl + p[2] * cl];
            [q[0] * cn - q[1] * sn, q[0] * sn + q[1] * cn, q[2]]
        };
        (0..n).flat_map(|i| {
            let (s, c) = (from + step * i as f32).sin_cos();
            let r = 1.0 + high;
            let mut near = 0.0;
            let mut out = [f32::NAN; 5];
            for (k, e) in [-0.5, 0.5].into_iter().enumerate() {
                let p = turn([c * r, s * r, e * wide]);
                let long = p.iter().map(|x| x * x).sum::<f32>().sqrt();
                let d = p.map(|x| x / long);
                if let Some((x, y)) = self.cam.aloft(d, long - 1.0) {
                    (out[k * 2], out[k * 2 + 1]) = (x, y);
                }
                near += if self.cam.to == GLOBE { 0.25 + 0.25 * to_view(d, self.cam.lon, self.cam.lat)[2] } else { 0.5 };
            }
            out[4] = near;
            out
        }).collect()
    }
    /// Pixel and radius in pixels of each moon, then 1 if the planet is in front of it. Only the globe has a sky.
    pub fn moons(&self) -> Vec<f32> {
        if self.cam.to != GLOBE || self.cam.t < 1.0 {
            return vec![];
        }
        (0..4).filter_map(|i| self.moon_at(i)).flat_map(|m| {
            let at = [m[0], m[1], m[2]];
            match self.cam.project(at) {
                Some((x, y, depth)) => [x, y, m[3] * self.cam.pixels_per_unit(depth), self.cam.behind(at) as u8 as f32],
                None => [f32::NAN; 4],
            }
        }).collect()
    }
    /// How dark it is, 0 to 1, for pairs of degrees.
    pub fn dark(&self, lonlat: &[f32]) -> Vec<f32> {
        if !self.night {
            return vec![0.0; lonlat.len() / 2];
        }
        let s = self.sun(self.env.get(10).copied().unwrap_or(0.0).to_radians());
        lonlat.chunks_exact(2).map(|p| {
            let d = dir(p[0].to_radians(), p[1].to_radians());
            let x = ((s[0] * d[0] + s[1] * d[1] + s[2] * d[2] + 0.12) / 0.34).clamp(0.0, 1.0);
            1.0 - x * x * (3.0 - 2.0 * x)
        }).collect()
    }
    /// Radii per pixel at the ground in focus.
    pub fn scale(&self) -> f32 { self.cam.pixel() }

    fn air(&self) -> [f32; 4] {
        let e = &self.env;
        let (p, co2, o2, ch4, dust) = (e[1], e[2], e[3], e[4], e[5]);
        let mix = |a: [f32; 3], b: [f32; 3], t: f32| [0, 1, 2].map(|i| a[i] + (b[i] - a[i]) * t.clamp(0.0, 1.0));
        let blue = [0.30, 0.56, 1.0];
        let mut c = mix([0.62, 0.66, 0.78], blue, o2 / 0.08);
        // Methane haze is orange; thick carbon dioxide cloud is cream; dust is tan.
        c = mix(c, [0.86, 0.60, 0.36], ch4 * 900.0 * (1.0 - o2 * 20.0).max(0.0));
        c = mix(c, [0.90, 0.80, 0.56], (co2 - 3.0) / 30.0);
        c = mix(c, [0.80, 0.56, 0.38], (0.06 - p) / 0.05 + dust * 0.4);
        [c[0], c[1], c[2], p.max(0.0).powf(0.35).clamp(0.12, 5.0)]
    }

    fn uniforms(&self, p: &Planet, time: f32) -> Vec<f32> {
        let c = &self.cam;
        let e = &self.env;
        let g = c.eased_globe();
        let (vp, inv) = c.matrices();
        let mut u = Vec::with_capacity(UNIFORMS);
        u.extend(vp);
        u.extend(inv);
        let eye = c.eye();
        u.extend([eye[0], eye[1], eye[2], time]);
        u.extend([c.lon, c.lat, c.lat.sin(), c.lat.cos()]);
        u.extend([c.from as f32, c.to as f32, if c.t >= 1.0 { 1.0 } else { c.ease() }, g]);
        let (span, lo, hi) = c.window();
        // Heights are exaggerated less the closer you look.
        let exag = (26.0 / c.zoom.powf(0.62)).max(2.0) / 6.371e6 * (0.35 + 0.65 * g.max((c.tilt * 2.0).min(1.0)));
        // Negative: ring mesh of that angular radius, for projections symmetric about the centre.
        let round = |k| matches!(k, GLOBE | 5 | 6);
        let span = if round(c.from) && round(c.to) { -c.reach().min(PI - 0.004) } else { span };
        u.extend([span, lo, hi, exag]);
        // On the globe the sun hangs over the viewer's shoulder; with night on, it circles.
        let tilt = e[10].to_radians();
        let sun: V3 = if self.night {
            self.sun(tilt)
        } else {
            from_view([-0.52, 0.34, 0.78], c.lon, c.lat)
        };
        u.extend([sun[0], sun[1], sun[2], if self.night { 0.94 } else { 0.62 * g }]);
        u.extend([p.w as f32, p.h as f32, p.dw as f32, p.dh as f32]);
        u.extend([self.overlay_on, p.nearest as u8 as f32, self.graticule, self.clouds]);
        u.extend([p.measured as u8 as f32, p.petal as u8 as f32, c.pixel(), p.mips as f32]);
        u.extend(self.air());
        u.extend([e[5], e[6], e[8], e[9]]);
        let axis = to_view(proj_axis(0.12), c.lon, c.lat);
        u.extend([axis[0], axis[1], axis[2], e[7]]);
        u.extend(self.sel);
        let moons = (e[12] as usize).min(4);
        u.extend([self.config.width as f32, self.config.height as f32, self.ratio, moons as f32]);
        u.extend([POINTS as f32, ((0.4 - e[1]) / 0.35).clamp(0.0, 1.0), self.told(0), self.told(1)]);
        for i in 0..4 {
            let Some(v) = self.moon_at(i) else {
                u.extend([0.0; 4]);
                continue;
            };
            u.extend(v);
        }
        debug_assert_eq!(u.len(), UNIFORMS);
        u
    }
    /// What `Sim::env` says after its moons: the leading age, and how lit the moons are.
    fn told(&self, i: usize) -> f32 {
        self.env.get(13 + self.env.get(12).map_or(0, |n| *n as usize) * 4 + i).copied().unwrap_or(0.0)
    }
    fn sun(&self, tilt: f32) -> V3 {
        dir(self.spin * 0.9, 0.5 * tilt.min(1.0))
    }
    /// A moon's middle in world space and its radius as drawn.
    fn moon_at(&self, i: usize) -> Option<[f32; 4]> {
        let c = &self.cam;
        let &orbit::Orbit { dist, radius: r, incl, phase, .. } = self.moons.get(i)?;
        // True distances would leave the screen, so far moons are drawn in closer.
        let d = 1.25 + 0.42 * (dist / 2.5).max(1.0).ln();
        let (s, co) = (phase + self.spin * 0.6).sin_cos();
        let inc = incl.to_radians() + 0.14;
        let v = to_view([d * co, d * s * inc.cos(), d * s * inc.sin()], c.lon, c.lat);
        Some([v[0], v[1], v[2] - 1.0, (r * 0.42).clamp(0.012, 0.3)])
    }

    fn sample_flow(&self, d: V3) -> [f32; 2] {
        let (lon, lat) = lonlat(d);
        let x = (lon / TAU + 0.5) * FW as f32 - 0.5;
        let y = ((0.5 - lat / PI) * FH as f32 - 0.5).clamp(0.0, (FH - 1) as f32);
        let (i, j) = (x.floor(), y.floor());
        let (fx, fy) = (x - i, y - j);
        let at = |a: i32, b: i32, k: usize| {
            self.flow[((j as i32 + b).min(FH as i32 - 1) * FW as i32 + (i as i32 + a).rem_euclid(FW as i32)) as usize * 2 + k]
        };
        [0, 1].map(|k| (at(0, 0, k) * (1.0 - fx) + at(1, 0, k) * fx) * (1.0 - fy) + (at(0, 1, k) * (1.0 - fx) + at(1, 1, k) * fx) * fy)
    }
    fn move_particles(&mut self, dt: f32) {
        // Closer in, particles are born only around the view and move more slowly.
        let (_, lo, hi) = self.cam.window();
        let span = self.cam.window().0;
        let slow = 1.0 / self.cam.zoom.max(1.0).powf(0.8);
        for p in 0..PARTICLES {
            let base = p * POINTS;
            self.age[p] -= dt;
            let head = self.trail[base];
            let mut d = [head[0], head[1], head[2]];
            let mut life = 1.0;
            if self.age[p] <= 0.0 {
                let (a, b, c) = (self.rng.f(), self.rng.f(), self.rng.f());
                let z = lo.sin() + (hi.sin() - lo.sin()) * b;
                d = dir(self.cam.lon + (a * 2.0 - 1.0) * span, z.clamp(-1.0, 1.0).asin());
                self.age[p] = 1.2 + 3.2 * c;
                self.trail[base..base + POINTS].fill([d[0], d[1], d[2], 0.0]);
            } else {
                let v = self.sample_flow(d);
                let speed = v[0].hypot(v[1]) * self.flow_scale;
                if speed < 0.004 {
                    // Still water and land show nothing.
                    life = 0.0;
                    self.age[p] = self.age[p].min(0.3);
                }
                let k = self.flow_scale * slow * dt;
                let l = d[0].hypot(d[1]).max(1e-4);
                let east = [-d[1] / l, d[0] / l, 0.0];
                let north = [-d[2] * d[0] / l, -d[2] * d[1] / l, l];
                for i in 0..3 {
                    d[i] += (east[i] * v[0] + north[i] * v[1]) * k;
                }
                let n = (d[0] * d[0] + d[1] * d[1] + d[2] * d[2]).sqrt();
                d = d.map(|x| x / n);
                life *= (self.age[p] * 2.0).min(1.0) * (0.35 + 7.0 * speed).min(1.0);
            }
            self.trail.copy_within(base..base + POINTS - 1, base + 1);
            self.trail[base] = [d[0], d[1], d[2], life];
        }
    }

    /// Move the camera, the sky and the streamlines on by some seconds.
    pub fn advance(&mut self, dt: f32) {
        orbit::glide(&mut self.moons, dt);
        if self.cam.t < 1.0 {
            self.cam.t = (self.cam.t + dt / 0.9).min(1.0);
            if self.cam.t >= 1.0 {
                self.cam.from = self.cam.to;
            }
        }
        if let Some((lon, lat, zoom)) = self.fly {
            let k = 1.0 - (-dt * 5.0).exp();
            let (a, b) = (wrap(lon - self.cam.lon), lat - self.cam.lat);
            self.cam.lon = wrap(self.cam.lon + a * k);
            self.cam.lat += b * k;
            self.cam.zoom *= (zoom / self.cam.zoom).powf(k);
            if a.abs() + b.abs() < 1e-3 && (zoom / self.cam.zoom - 1.0).abs() < 0.01 {
                self.fly = None;
            }
        }
        self.spin += dt * 0.05;
        if self.turning && self.fly.is_none() {
            self.cam.lon = wrap(self.cam.lon - dt * 0.05 / self.cam.zoom);
        }
        if self.flowing() && dt > 0.0 {
            self.move_particles(dt.min(0.05));
        }
    }
    fn flowing(&self) -> bool {
        self.flow_scale > 0.0 && !self.flow.is_empty()
    }

    /// Draw one frame. `now` is in milliseconds. Returns false if the surface was not ready.
    pub fn render(&mut self, now: f64) -> bool {
        self.advance(((now - self.last) / 1000.0).clamp(0.0, 0.1) as f32);
        self.last = now;
        let flowing = self.flowing();
        if flowing {
            self.queue.write_buffer(&self.trail_buf, 0, bytemuck::cast_slice(&self.trail));
        }
        let Some(p) = &self.planet else { return false };
        let u = self.uniforms(p, (now / 1000.0 % 100_000.0) as f32);
        self.queue.write_buffer(&self.uniform, 0, bytemuck::cast_slice(&u));
        use wgpu::CurrentSurfaceTexture as S;
        let frame = match self.surface.get_current_texture() {
            S::Success(f) | S::Suboptimal(f) => f,
            S::Outdated | S::Lost => {
                self.surface.configure(&self.device, &self.config);
                return false;
            }
            _ => return false,
        };
        let out = whole(&frame.texture);
        let mut enc = self.device.create_command_encoder(&Default::default());
        {
            let mut pass = enc.begin_render_pass(&wgpu::RenderPassDescriptor {
                label: None,
                color_attachments: &[Some(wgpu::RenderPassColorAttachment {
                    view: &self.targets.0,
                    depth_slice: None,
                    resolve_target: Some(&out),
                    ops: wgpu::Operations { load: wgpu::LoadOp::Clear(wgpu::Color::BLACK), store: wgpu::StoreOp::Discard },
                })],
                depth_stencil_attachment: Some(wgpu::RenderPassDepthStencilAttachment {
                    view: &self.targets.1,
                    depth_ops: Some(wgpu::Operations { load: wgpu::LoadOp::Clear(1.0), store: wgpu::StoreOp::Discard }),
                    stencil_ops: None,
                }),
                ..Default::default()
            });
            pass.set_bind_group(0, &p.groups[p.cur], &[]);
            pass.set_pipeline(&self.sky_pipe);
            pass.draw(0..3, 0..1);
            pass.set_pipeline(&self.planet_pipe);
            pass.set_vertex_buffer(0, self.verts.slice(..));
            pass.set_index_buffer(self.index.slice(..), wgpu::IndexFormat::Uint32);
            pass.draw_indexed(0..self.index_n, 0, 0..1);
            if flowing {
                pass.set_pipeline(&self.line_pipe);
                pass.set_bind_group(1, &self.trail_group, &[]);
                pass.draw(0..6, 0..(PARTICLES * (POINTS - 1)) as u32);
            }
            if self.cam.eased_globe() > 0.5 {
                pass.set_pipeline(&self.front_pipe);
                pass.draw(0..3, 0..1);
            }
        }
        self.queue.submit([enc.finish()]);
        self.queue.present(frame);
        true
    }
}

#[wasm_bindgen]
pub fn projections() -> Vec<String> {
    proj::NAMES.map(String::from).to_vec()
}

/// The pole, leaning a little so rings are never seen exactly edge-on.
fn proj_axis(lean: f32) -> V3 {
    [lean.sin(), 0.0, lean.cos()]
}
/// Cubic B-spline weights, as in the shader's `smooth_ground`.
fn spline(f: f32) -> [f32; 4] {
    let g = 1.0 - f;
    let (a, b, d) = (g * g * g / 6.0, (4.0 - 6.0 * f * f + 3.0 * f * f * f) / 6.0, f * f * f / 6.0);
    [a, b, 1.0 - a - b - d, d]
}
fn unhalf(h: u16) -> f32 {
    let (e, m) = ((h >> 10) & 31, (h & 1023) as f32);
    let v = if e == 0 { 0.0 } else { (1.0 + m / 1024.0) * 2f32.powi(e as i32 - 15) };
    if h & 0x8000 != 0 { -v } else { v }
}
