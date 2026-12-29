#!/usr/bin/env bash
# Put the DuckLake extension (and the two it needs) beside the game, so that saving
# works without asking another server. DuckDB checks each file's signature on loading.
# VERSION must match the engine inside @duckdb/duckdb-wasm: SELECT version().
set -euo pipefail
cd "$(dirname "$0")/.."
VERSION=v2.0.1
PLATFORM=wasm_eh
to="www/public/duckdb/$VERSION/$PLATFORM"
mkdir -p "$to"
for x in parquet json ducklake; do
  f="$x.duckdb_extension.wasm"
  [ -s "$to/$f" ] && continue
  curl -fsS --retry 3 -o "$to/$f.part" "https://extensions.duckdb.org/$VERSION/$PLATFORM/$f"
  mv "$to/$f.part" "$to/$f"
done
echo "{\"version\":\"$VERSION\",\"platform\":\"$PLATFORM\"}" > www/public/duckdb/index.json
