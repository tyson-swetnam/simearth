//! Browser side of Tellurion: the simulation for a worker, and the WebGPU view.

mod climate_gpu;
mod flow;
mod json;
mod layers;
mod orbit;
pub mod proj;
pub mod sim;
mod towns;
#[cfg(target_arch = "wasm32")]
mod view;
mod wild;

use wasm_bindgen::prelude::*;

#[wasm_bindgen]
extern "C" {
    #[wasm_bindgen(js_namespace = console, js_name = error)]
    fn console_error(s: &str);
}

/// Make panics readable in the browser console.
#[wasm_bindgen(start)]
pub fn start() {
    std::panic::set_hook(Box::new(|p| console_error(&p.to_string())));
}
