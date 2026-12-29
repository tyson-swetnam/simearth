//! Runs the climate's cell step as a compute shader and reads the result back.

use tellurion_core::{World, climate};

pub struct ClimateGpu {
    device: wgpu::Device,
    queue: wgpu::Queue,
    pipeline: wgpu::ComputePipeline,
    uniform: wgpu::Buffer,
    rows: wgpu::Buffer,
    inputs: wgpu::Buffer,
    state: [wgpu::Buffer; 2],
    read: wgpu::Buffer,
    groups: [wgpu::BindGroup; 2],
    n: usize,
}

pub async fn device(label: &str, limits: impl Fn(&wgpu::Adapter) -> wgpu::Limits, surface: Option<(&wgpu::Instance, &wgpu::Surface<'static>)>)
    -> Result<(wgpu::Adapter, wgpu::Device, wgpu::Queue), String> {
    let own;
    let instance = match surface {
        Some((i, _)) => i,
        None => {
            own = wgpu::Instance::new(wgpu::InstanceDescriptor::new_without_display_handle());
            &own
        }
    };
    let adapter = instance.request_adapter(&wgpu::RequestAdapterOptions {
        power_preference: wgpu::PowerPreference::HighPerformance,
        compatible_surface: surface.map(|s| s.1),
        ..Default::default()
    }).await.map_err(|e| format!("No WebGPU adapter: {e}"))?;
    let (device, queue) = adapter.request_device(&wgpu::DeviceDescriptor {
        label: Some(label),
        required_limits: limits(&adapter),
        ..Default::default()
    }).await.map_err(|e| format!("No WebGPU device: {e}"))?;
    let what = label.to_string();
    device.on_uncaptured_error(std::sync::Arc::new(move |e: wgpu::Error| crate::console_error(&format!("WebGPU ({what}): {e}"))));
    Ok((adapter, device, queue))
}

impl ClimateGpu {
    pub async fn new(w: usize, h: usize) -> Result<ClimateGpu, String> {
        let (_, device, queue) = device("climate", |_| wgpu::Limits::downlevel_defaults(), None).await?;
        let n = w * h;
        let bytes = (n * 16) as u64;
        use wgpu::BufferUsages as U;
        let buf = |size: u64, usage| device.create_buffer(&wgpu::BufferDescriptor { label: None, size, usage, mapped_at_creation: false });
        let uniform = buf(48, U::UNIFORM | U::COPY_DST);
        let rows = buf((h * 32) as u64, U::STORAGE | U::COPY_DST);
        let inputs = buf(bytes, U::STORAGE | U::COPY_DST);
        let state = [0, 1].map(|_| buf(bytes, U::STORAGE | U::COPY_DST | U::COPY_SRC));
        let read = buf(bytes, U::MAP_READ | U::COPY_DST);
        let module = device.create_shader_module(wgpu::include_wgsl!("climate.wgsl"));
        let pipeline = device.create_compute_pipeline(&wgpu::ComputePipelineDescriptor {
            label: Some("climate"), layout: None, module: &module, entry_point: Some("main"),
            compilation_options: Default::default(), cache: None,
        });
        let groups = [0, 1].map(|i| {
            let all = [&uniform, &rows, &inputs, &state[i], &state[1 - i]];
            let entries: Vec<_> = all.iter().enumerate()
                .map(|(b, x)| wgpu::BindGroupEntry { binding: b as u32, resource: x.as_entire_binding() }).collect();
            device.create_bind_group(&wgpu::BindGroupDescriptor { label: None, layout: &pipeline.get_bind_group_layout(0), entries: &entries })
        });
        Ok(ClimateGpu { device, queue, pipeline, uniform, rows, inputs, state, read, groups, n })
    }

    /// One climate step in place of `climate::step_cpu`.
    pub async fn step(&self, w: &mut World) -> Result<(), String> {
        if w.grid.n() != self.n {
            return Err("grid size changed".into());
        }
        climate::sunlight(w);
        let u = climate::uniforms(w);
        let mut inp = Vec::with_capacity(self.n);
        climate::inputs(w, &mut inp);
        let rows = climate::rows(w, &inp, &u);
        // Taken apart by name, so that a new setting cannot be left out here.
        let climate::Uniforms { tau_g, tau_w, cloud_form, cloud_alb, rain, sea_air, heat, lapse, w: wide, h: high, wet, reach } = u;
        let raw: [u32; 12] = [
            tau_g.to_bits(), tau_w.to_bits(), cloud_form.to_bits(), cloud_alb.to_bits(),
            rain.to_bits(), sea_air.to_bits(), heat.to_bits(), lapse.to_bits(),
            wide, high, wet.to_bits(), reach,
        ];
        self.queue.write_buffer(&self.uniform, 0, bytemuck::cast_slice(&raw));
        self.queue.write_buffer(&self.rows, 0, bytemuck::cast_slice(&rows));
        self.queue.write_buffer(&self.inputs, 0, bytemuck::cast_slice(&inp));
        self.queue.write_buffer(&self.state[0], 0, bytemuck::cast_slice(&w.cl));
        let mut enc = self.device.create_command_encoder(&Default::default());
        for k in 0..climate::STEPS {
            let mut pass = enc.begin_compute_pass(&Default::default());
            pass.set_pipeline(&self.pipeline);
            pass.set_bind_group(0, &self.groups[k % 2], &[]);
            pass.dispatch_workgroups(u.w.div_ceil(8), u.h.div_ceil(8), 1);
        }
        enc.copy_buffer_to_buffer(&self.state[climate::STEPS % 2], 0, &self.read, 0, None);
        self.queue.submit([enc.finish()]);
        let done = js_sys::Promise::new(&mut |ok, fail| {
            self.read.map_async(wgpu::MapMode::Read, .., move |r| {
                let f = if r.is_ok() { ok } else { fail };
                let _ = f.call0(&wasm_bindgen::JsValue::NULL);
            });
        });
        wasm_bindgen_futures::JsFuture::from(done).await.map_err(|_| "GPU readback failed".to_string())?;
        {
            let view = self.read.get_mapped_range(..).map_err(|e| format!("{e:?}"))?;
            let out: &[f32] = bytemuck::cast_slice(&view);
            w.cl.as_flattened_mut().copy_from_slice(out);
        }
        self.read.unmap();
        Ok(())
    }
}
