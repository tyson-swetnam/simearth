# Developing Tellurion

How the pieces fit, how to work on them, and the rules that keep them honest. For rules of play see
[PLAYING.md](PLAYING.md). Pictures have their own guide in [`www/art/ART.md`](../www/art/ART.md), sound in
[`www/audio/AUDIO.md`](../www/audio/AUDIO.md).

## Setting up

You need Rust with the wasm target, Node 20 or newer, and a browser with WebGPU.

```sh
rustup target add wasm32-unknown-unknown
cargo install wasm-bindgen-cli --version 0.2.131   # must match crates/web/Cargo.toml exactly
cd www && npm install
npm run dev
```

`npm run dev` runs `scripts/build-wasm.sh` (Rust to `www/pkg`), `scripts/fetch-duckdb.sh` (the DuckLake extension to
`www/public/duckdb`) and then Vite. Neither output is in git. After changing Rust, run `npm run wasm` again; Vite reloads the page.
`npm run build` writes a static site to `www/dist`. It uses relative paths, so it can be served from any folder. Nothing on
the server side is needed.

## The shape of it

```
 crates/core            crates/web                         www/src
 the planet             bridge and drawing                 the page
┌───────────┐   ┌──────────────────────────┐   ┌────────────────────────────────┐
│ World     │──▶│ sim.rs   Sim ────────────┼──▶│ sim.worker.js  (a web worker)  │
│ tick()    │   │ climate_gpu.rs           │   │      │ frames, events, stats   │
│ save/load │   │ layers.rs, flow.rs       │   │      ▼                         │
└───────────┘   │ view.rs, proj.rs, *.wgsl ┼──▶│ main.js ─ panels, art, sound   │
                └──────────────────────────┘   │      └── store.js ─▶ DuckLake  │
                                               └────────────────────────────────┘
```

The same wasm module is loaded twice: in the worker as `Sim`, and on the page as `View`. The simulation never waits for drawing.

### `crates/core`: the planet

Plain Rust, no dependencies, no browser. **The same seed and the same actions give the same history**, so
use only `World::rng` for chance, never the clock, and never let results depend on the order of threads or hashing. That promise
holds for the CPU climate; a graphics card may round differently and send a long history down another path.

| File | Owns |
|---|---|
| `world.rs` | `World`, all its fields, and the order of a tick |
| `grid.rs` | Equirectangular cells on the sphere, neighbours, discs, area weights |
| `geo.rs` | Plates, isostasy, erosion, volcanoes, impacts, sea level |
| `climate.rs` | Energy balance, vapour, rain; the per-cell step also exists as `crates/web/src/climate.wgsl` |
| `chem.rs` | Carbon, ocean chemistry, oxygen, microbe guilds |
| `bio.rs`, `life.rs` | Plant physics and metabolic scaling; clades, dispersal, evolution, biomes |
| `kin.rs` | Kinds within each clade: how they part, compete and end; the tree of life |
| `forms.rs` | The forms each clade can take on worlds other than Earth: size, climate, where it lives, its look |
| `earth.rs`, `data/earth.txt` | The real tree of life, for Earth alone: names, dates, looks, home ranges |
| `mirror.rs` | Life of the opposite hand: arrival, sorting, landfall |
| `fuel.rs` | Peat, coal and oil; fire and what people do to land |
| `rivers.rs` | Where rain runs to, upwelling coasts, and how good each place is to settle |
| `wildfire.rs` | Fires by lightning and by farmers |
| `koppen.rs` | The year's twelve months at a place, and its climate class |
| `crops.rs` | What farmed land grows, by climate class; only for show |
| `civ.rs` | Peoples, energy, progress, trade, war, pacts, plague, arks |
| `hoops.rs` | Quantum computing; rings round planet, moon and sun; who builds them, how they fail and fall |
| `trials.rs` | Troubles: what goes wrong, how it is measured, what failing costs, what levers cost |
| `aims.rs`, `guide.rs` | The road of goals for each world; the next thing to do on a world that is being terraformed |
| `others.rs` | Wick and Cinder: their purses, which tools each may use, stirring, gifts and peace |
| `moon.rs`, `petal.rs` | Orbits and tides; Petalworld |
| `params.rs`, `tools.rs` | The 32 levers; the 27 tools and their costs |
| `scenario.rs`, `save.rs` | Starting worlds; exact binary snapshots |

A tick is `begin()` (clock, starlight, moons, geology, sea level), one climate step on the CPU or GPU, then `finish()`
(reservoirs, chemistry, life, fuel, peoples, works, statistics, income, goal). `World::pace()` sets how many years it covers:

| Phase | Years a tick |
|---|---|
| Forge, Broth | 2,000,000 |
| Bloom | 500,000 |
| Dawn | 5,000, then 1,500 once sapient |
| Hearth, Engine | 400 falling to 80 before the first harvest, 16 for Furrow and Bronze, 1 for Sail, a half for Steam, a month after |

Every rate must therefore be **per year, multiplied by `dt`** (which is in millions of years), and must stay stable at both ends.

### `crates/web`: the bridge

`sim.rs` packs textures and JSON for the page. `pack_skin` holds two maps end to end: cloud, ice, city and lava, then ploughed
land, sprawl, river water and how mechanised the farmers are. `farmland` in `shader.wgsl` draws the second as fields sized to
the zoom, so a patch is a county from orbit and a farm from near by. `view.rs` draws one mesh through any projection; `orbit.rs` glides the moons round between steps; `proj.rs` holds the
projections for picking and labels, and **the shader has the same formulas**, so change both. `layers.rs` lists map overlays.
`climate_gpu.rs` runs the climate as a compute shader. `climate.wgsl` is a hand-kept copy of the cell step in `climate.rs`, so
change both together; `www/test/climate.mjs` runs the two side by side and fails if they part. By default the graphics card is used for grids of 512 and up.

### `www/src`: the page

No framework. `dom.js` has `h()` for making elements.

| File | Owns |
|---|---|
| `main.js` | Start-up, input, tools, dialogs, the frame loop |
| `sim.worker.js` | Runs ticks and answers messages, strictly one at a time |
| `panels.js`, `charts.js` | Levers, report, history, log |
| `atlas.js` | Towns, roads, and what moves on them |
| `wild.js` | Rivers, volcanoes, lava and fires |
| `culture.js` | How each kind builds: shapes and colours shared by the next four |
| `cities.js`, `hulls.js` | Towns from above; arks, stations and rockets |
| `rings.js` | Rings by stage and by kind, whole and ruined |
| `space.js` | What is in orbit: satellites, rockets, arks, rings, and the fall of one |
| `sunview.js`, `homeworld.js` | The ring round the sun, with a camera and canvas of its own; the home planet in it, with rings and moons |
| `notices.js`, `guides.js` | The column of notices and their emojis; the road and the terraforming guide as dialogs |
| `pins.js` | Pins for kinds and nations |
| `store.js`, `file.worker.js` | DuckDB, DuckLake, saves, branches, export; writing the files of saved worlds |
| `art.js` | Finds a picture for a cue |
| `tree/data.js`, `tree/view.js` | Builds the tree of life from the simulation's kinds and, on Earth, `earth.txt`; the page that shows it |
| `tree/beast.js` | Draws any creature from its look, a few words such as `cat big stripes @sand` |
| `audio/` | Everything heard (below) |

Messages to the worker are `{ t: name, … }`, handled by the function of that name in `handlers`: `new`, `load`, `ack`, `rate`,
`step`, `apply`, `relocate`, `lever`, `layer`, `flow`, `inspect`, `listen`, `save` and others. Replies are handled by `on` in
`main.js`. A `frame` is sent only after the last was acknowledged, so a slow page slows drawing and not the simulation.

`towns.rs` in `crates/web` works out where the towns are and which roads, sea lanes and air routes join them. Its `spread` marks where great towns have run together. Its `scene` names and pictures the square a player clicks: town, homes, ruins, and any trouble. It is only for show: nothing
in the simulation reads it. The worker sends it at most about once a second, and `atlas.js` draws it on a canvas over the planet.
Each road is a cheapest path over the grid, pulled taut into great-circle legs so that the grid does not show. `wild.rs` and `wild.js` do the same
job for rivers, volcanoes and fires.

`rivers::survey` fills `w.fresh` and `w.site` every twelve steps once there are minds; `civ::capacity_for` multiplies by them. That is what draws
people to rivers, river mouths, bays, fishing coasts and plains, and the towns follow the people. Both are saved, as they change what happens next.

### Kinds

A clade is how life moves and competes, and there are 24. A *kind* (`Kin`) is one species or group within it. `w.kins` is the whole tree, in order of birth, so a
parent always comes before its children, and `w.kin` says which kind holds each cell. `life.rs` decides which clade wins a cell; `kin.rs` decides which kind.
They are never removed: `gone` is when a kind ended, `fate` why, and `heir` who took its place.

- `kin.rs` draws from `kin_rng`, its own dice, so that adding to it does not change the history of anything else.
- Where people live, `w.clade` is the people and `w.kin` is the wild animal that shares the land with them.
- On Earth `Kin.real` is a mark made from a node's name in `earth.txt`. It does not depend on the line, so entries can be added and moved without spoiling saves. Renaming one does.
- Only preset 1 uses real names. `life::called` and `kin::name` choose; do not put an Earth name in a message without them.
- `cargo run --release --example kinds -- 1 1000` counts kinds, and on Earth lists what was lost and to what.

### Peoples and strangers

A `Polity` has its own `clade`, a `want` from 0 to 1 and what it lacks. `w.apart` holds how estranged each pair is and `w.trade` how much they
exchange. The chances are in three places in `civ.rs`: `temper` (whom to fight), `hatred` (whether a war becomes a purge) and `accord`
(pacts). After touching them run `cargo run --release --example strangers`, which plays many Earths and prints wars, pacts and purges by
want, kinship and ethics. Wars should rise with want on every row, pacts should fall, and purges should be rare and need low ethics.

How much war there is over a whole history is a separate question: `cargo run --release --example wars` counts it age by age. `crowding` holds it down. It is the
share of all the food a kind could grow on this planet that is already spoken for, and full fields count as a lack of land only as that nears one. With
it an Earth sees a handful of wars before the arks, most of them when bronze-age peoples first run out of room. Try it with troubles as well: unanswered ones throw peoples
back and starve them, and that is where wars once bred without end.

### Roads and guides

`aims::ROADS` lists the steps of each world. A step is a text, a hint and a function from the world to how far along it is, 0 to 1; `crown` is the step that
wins. `World::aim` is the present step. It moves on by itself, and back again if what was won is lost and the step is marked `keep`.

`guide::next` looks at a world that is being made over and returns one `Clue`: what to say, which levers to set and which tool to use. Wick's help card, Wick's own
moves and the tests all use it. `cargo run --release --example road -- <world> <seed>` plays by it alone, on an ordinary purse, and has to win. When you change it,
change `docs/TERRAFORMING.md` as well: the game shows that file as its guide.

### Troubles

`trials.rs` keeps one trouble at a time in `w.trials.now`. Each is a real push on the model, not a number on a card: `trials.sun` scales sunlight in
`climate::sunlight`, `trials::rainfall` scales rain in `climate::uniforms` (so the GPU gets it too), oxygen is taken from the air, a blight kills plants.
`reading` is what is measured and `range` where it has to be held for `HOLD` steps. `create` makes a calm world (`care` 0), so tests and
examples are not disturbed; the page sets `care` when a world begins. To add one: a kind and its cases in `trials.rs`, a line in `KINDS` in `trouble.js`,
a picture and a sound for its cue.

Works that change the air act more gently when a step is short (`brief` in `works_step`). After touching any of this, or `pace`, or the speed of progress, play it
both ways: `cargo run --release --example trials -- 1 3300 7 1 idle` should get nowhere, and `busy`, which answers every trouble, should reach the arks.

### Wick and Cinder

Three layers, so that no language model can break a game:

- `others.rs` decides what is **possible**: purse, tools, pauses, peace. It refuses everything else, whoever asks.
- `minds.js` lists what is **sensible** now (`moves`), chooses by weight when there is no model (`pick`), and puts the world into a few lines of words (`facts`). It has
  no page and no browser in it.
- `tongue.js` is the browser's own model through the [Prompt API](https://developer.chrome.com/docs/ai/prompt-api). Each question goes to a fresh copy of a session that knows only
  its nature, with the facts of the moment, so the context never fills up. `responseConstraint` holds the answer to a JSON shape in which the move is one of the listed ones.
  Answers can be slow, wrong or missing: `voices.js` checks that the move is still possible, and after three failures the script takes over.

Everything a model says is shown as text, never as HTML, and cut to length in `tidy`. The API exists only in a window, not in a worker, and may need a click before it
downloads anything. Test browsers have no model, so `browser.mjs voices` puts a stand-in in its place (`browser.mjs company` is the same panel without one). Try changes to the words in a real Chrome, with *Test Gemini Nano* under *See for yourself* in the panel; its questions are in `#examine` in `voices.js`.

`node www/test/minds.mjs` plays without a page and checks that every move can be made. With `3400 7 2 busy` it plays one game against Cinder: a player who answers
every trouble should finish some hundreds of steps later than with `0`, and `1 idle` should get nowhere.

### Rings

`w.hoops` holds three: planet, moon, sun. `done` runs from 0 to `hoops::FULL`, `ruin` from 0 to 1, where 1 is rubble. `ODDS` and `SUN_ODDS` are the chances of
building one by `reach`, which is sparks given plus three for made minds, and `ASKS` is the reach a player needs to ask. `standing` is the scale shown in the report.
`scenario::family` lists each world's sister planets and the share of the sun ring at which each is used up; `sunview.js` gets them from the catalogue.

`www/test/looks.html?show=towns` (or `nations`, `night`, `space`) draws every style on one sheet.

### History

Five tables: `worlds`, `telemetry`, `events`, `levers`, `checkpoints`. Inserts name their columns, and on opening, columns missing from
an older file are added. If DuckLake cannot load, the same tables go into a plain DuckDB file, then into memory. Each commit
is a DuckLake snapshot with a message. Saved worlds are files in the `tellurion-saves` folder of the browser's private storage and
`checkpoints` lists them; its `data` column is only filled in lakes made by earlier versions. Do not put them back: a blob
goes into a lake as SQL text and takes some eighty times its size in memory.

Two things about DuckDB-WASM matter here. An old write-ahead log is read back on opening and then written over from the start, so `#settle` must
checkpoint before anything is written, or the visit after finds the lake empty. And memory once taken is never given back, so when it runs out `#do` starts
the worker again and repeats the job.

On opening, `#sweep` deletes saves older than `KEEP_DAYS` and, on a new visit (one without its mark in `sessionStorage`), autosaves and the history of worlds no save needs.
`#fit` runs after every save: it thins telemetry beyond `KEEP_ROWS` and deletes saves until files and database are within `limit`. Loading a save makes a new world whose `parent` and `fork_tick` point to where it left.

### Cues

Every event, tool, animal, biome and climate state has a stable key such as `civ.age.3` or `tool.comet`. Rust sends it with the
event; `www/art/manifest.json` and `www/audio/manifest.json` say what to show and play. Do not rename one: saved
histories hold them.

### Sound

Nothing is recorded; it is all made in the browser with Web Audio.

| File in `www/src/audio` | Owns |
|---|---|
| `sound.js` | Buses, what plays when, what gives way to what |
| `voices.js` | Instruments |
| `score.js` | Reads written music and performs it a little ahead of time |
| `themes.js`, `ages.js` | The scores |
| `kit.js`, `effects.js`, `calls.js` | Parts for making effects; landmarks, tools and buttons; animals |
| `nature.js` | Weather and landscapes around the view |
| `levels.js` | Measured trims |

## Checking your work

```sh
cargo test --release                       # planet and bridge, a few minutes with the build
node www/audio/check.mjs                   # every cue has a picture and a sound, and every score adds up
node www/art/check.mjs                     # every picture is there and follows the style rules
node www/test/climate.mjs                  # the climate on the graphics card against the processor; needs www/pkg
cd www && npm test                         # that, then the game in a real browser; use xvfb-run without a screen
```

The browser test needs Playwright with Chromium, and is slow on a machine with no graphics card. In development builds
`window.game` exposes `view`, `store`, `sound`, `stats` and `send`; setting `window.calm` to milliseconds limits how often it draws.

To look at the planet without a browser, from the top folder:

| `cargo run --release --example …` | Shows |
|---|---|
| `ages -- <world> <ticks> [seed]` | Each turning point with its year |
| `run -- <world> <ticks> [seed] [width]` | A full run |
| `sum -- <world> <ticks> <seed> <samples>` | One line per sample |
| `deep`, `drift`, `fuel -- <world> <ticks> <every> [seed]` | Ocean chemistry, climate drift, buried fuel |
| `trials -- <world> <ticks> <seed> <care> <idle\|busy>` | Troubles, and how a player fares who ignores or answers them |
| `wars -- [steps] [seeds] [troubles 0 or 1]` | How much war there is in each age of an Earth left alone |
| `where -- [world] [steps] [seeds] [least level]` | Which part of Earth the notices come from, beside where the people are |
| `road -- <world> <seed>` | A world played by the terraforming guide alone (`SAY=1` for detail) |
| `strangers -- [clade]` | How want, distance and ethics bear on war and peace between two kinds |
| `kinds -- <world> <ticks> <seeds> [mirror tick]` | Which kinds arise and who gets to think, over many seeds; can drop a mirror stone |
| `calib`, `bench -- [width]` | Calibration against modern Earth, milliseconds per subsystem |

Worlds are numbered 0 to 6 in the order of the opening screen.

To hear or measure sound: `node www/audio/render.mjs age-sail out.wav 60`, or `node www/audio/render.mjs stings some-folder` for a
whole group (`stings`, `actions`, `touches`, `calls`, `places`).

## Publishing

`www/dist` is a static site that works from any folder on any host; it needs no special headers. Every push to `main` runs
`.github/workflows/pages.yml`, which tests, builds and publishes it to GitHub Pages. In the repository settings, Pages must have
**GitHub Actions** as its source. Saves live in each visitor's own browser, so nothing is shared or sent.

## Recipes

**A new lever.** Add it to `P` and the list in `params.rs`, in the same position, and use `w.p[P::Yours]`. The panel builds itself.
Saves hold the list, so raise `save::VERSION`.

**A new tool.** Add a line to the tools in `tools.rs` and a branch in its `match`; return `Err("why")` when it cannot be used. Append it at
the end, as tools are addressed by number. It needs a picture, a manifest entry in both lists, and an entry in `ACTIONS`.

**A new event.** Call `w.event(kind, level, cell, "group.key", text)`. Every level goes to the log; 2 also shows a notice (except
for kind `Ground`) and 3 a large one. Louder levels win when landmark sounds compete. Then add the cue to both manifests; the checks fail until you do.

**A new kind of creature.** Append it to `CLADES` in `life.rs` (its number is in saves and cues) and raise `NCLADES`; `..ANIMAL` fills in
the usual way of life. Give it a colour in `layers.rs`, a picture and a call with the cue `clade.<number>`, a usual body mass in `USUAL` and a
rest between calls in `EVERY` in `calls.js`, and a level in `levels.js`. Then run `kinds` over a dozen seeds: a kind that
wins everywhere, or never lasts, needs its `vigour` changed. Saves must learn to read the shorter list, as `CLADES_V2` does.

**A new real animal.** Add a line to `data/earth.txt` under its parent, indented by one more space: `name|scientific name|from-to in millions of years|look|note|@kg °C rain places`.
The head of the file explains each part. Dates must fall inside the parent's; `the_tree_hangs_together` checks that, and that no name is used twice.

**A new form for other worlds.** Add it to `forms.rs` under its clade. Keep its name free of any animal on Earth. Look at the picture its look gives before you settle on it.

**A new field on every cell.** Add it to `World`, size it in the constructor, and write and read it in `save.rs` **in the same order**. Raise `VERSION`,
and keep reading the version before it: `older_saves_still_open` shows how.

**A new statistic.** Compute it in `World::measure`, name it in `Sim::stats`, and add it to `SERIES` in `store.js` to keep its history.

**A new map layer.** Add it to the end of the list in `layers.rs` with its range, colours and help.

**A new theme or effect.** See `AUDIO.md`. Render it, measure it, and add its level. Do not guess at loudness.

## House rules

- Prefer a mechanism to a script. If something should happen, find what would cause it.
- Numbers with a real-world value use it, and say where it is from. Tuned ones say they are tuned.
- All names, art, music and text are original. Nothing from *SimEarth* or from films and books goes in.
- Write for the player in plain words: what happened, and what they can do.
- Nothing may carry meaning by colour or by sound alone.
