#!/usr/bin/env bash
# Compile the Rust crates to WebAssembly and generate the JavaScript glue in www/pkg.
set -euo pipefail
cd "$(dirname "$0")/.."
WB="${WASM_BINDGEN:-wasm-bindgen}"
want=$(sed -n 's/.*wasm-bindgen = "=\([^"]*\)".*/\1/p' crates/web/Cargo.toml)
if ! have=$("$WB" --version 2>/dev/null); then
  echo "wasm-bindgen is missing. Install it with:  cargo install wasm-bindgen-cli --version $want" >&2
  exit 1
fi
if [ "${have#* }" != "$want" ]; then
  echo "wasm-bindgen $want is needed, found ${have#* }. Run:  cargo install wasm-bindgen-cli --version $want" >&2
  exit 1
fi
RUSTFLAGS="-C target-feature=+simd128,+bulk-memory" cargo build --release -p tellurion-web --target wasm32-unknown-unknown
"$WB" --target web --out-dir www/pkg --no-typescript target/wasm32-unknown-unknown/release/tellurion_web.wasm
ls -la www/pkg/*.wasm
