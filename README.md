# Tellurion

A planet to grow, in the browser. Start from a ball of magma, or from Earth, Mars, Venus, a desert
world or a frozen one, and carry it from the first ocean to the first cell, the first fire and the
last ark. Built in the spirit of the 1990 classic *SimEarth*: the same planetary, living and
civilized variables to steer, with newer science underneath. All names, code, art and text here
are original, and the project has no connection with Maxis or Electronic Arts.

The simulation is Rust compiled to WebAssembly. WebGPU draws the planet and, where there is a
capable GPU, solves its climate. History and saves live in a [DuckLake](https://ducklake.select)
inside the browser, so you can ask your planet's past questions in SQL.

**[How to play](docs/PLAYING.md)** · **[Terraforming guides](docs/TERRAFORMING.md)** · **[Developing Tellurion](docs/DEVELOPING.md)**

![Earth in the Hearth age](docs/img/earth.jpg)

## Run it

You need Rust with the `wasm32-unknown-unknown` target, Node 20 or newer, and a browser with WebGPU.

```sh
rustup target add wasm32-unknown-unknown
cargo install wasm-bindgen-cli --version 0.2.131
cd www
npm install
npm run dev        # builds the wasm, fetches the DuckLake extension, serves the game
npm run build      # a static site in www/dist
```

| Key | |
|---|---|
| Drag, scroll, `+` `-` | Move and zoom |
| Right-drag | Tilt and turn |
| `P` | Next projection: globe, flat maps, polar views |
| `Space`, `1` to `4`, `.` | Pause, speed, one step |
| `S` | Saves, export, import |
| `M` | Sound on or off |
| `Esc` | Put the tool down |

## Starting worlds

First Light (a new world from any seed), Earth twelve thousand years ago, Mars, Venus, Sirocco (dunes from
pole to pole), Rime (an ocean under ice with a heavy moon), and Petalworld, a two-flower thought experiment
after Watson and Lovelock.

## What is being simulated

- **Ground.** Plates turn about their own poles, collide, rift and sink. Crust floats; continents grow shelves and
  plains; rivers wear mountains down; volcanoes, hotspots and impacts build and break.
- **Air and water.** A two-layer energy balance with moving heat, vapour, rain, cloud, ice sheets and sea level.
  Greenhouse warming from the actual CO₂, methane and vapour in the air; a star that brightens with age.
- **Chemistry.** Weathering, burial and volcanoes trade carbon between rock, sea and sky. Ocean pH, carbonate,
  calcium, sulphate, iron, phosphate and nitrate are solved, not scripted, and oxygen rises when burial outruns rust.
- **Life.** Eight microbe guilds, from methanogens to the fungi that learned to rot wood. Plants limited by light, water,
  CO₂ and how high sap can climb. Animal metabolism, density and lifespan follow three-quarter-power scaling.
  Clades spread by diffusion, random walks, Lévy flights or colony-edge (Eden) growth. Twenty-four kinds: some leave
  the sea, some go back to it, a forest can wake as one mind, and late peoples let designed life and robots loose.
- **A tree of life.** Kinds part, spread and die out inside every clade, and the whole tree can be read. Earth has its real one, some 690 branches from the first cells
  to mammoths and mastodons. Every other planet grows its own, robots, vat-grown animals and mirror life among them.
- **Mirror life.** Very rarely a stone brings life of the opposite hand. Neither kind can eat the other, and they compete.
- **Moons.** Tides, day length, axial tilt and tidal heat follow from real orbits. Moons drift away, or fall and become rings.
- **Troubles.** A living planet needs looking after. When it cools, put up carbon; when it warms, set off volcanoes and let their sulphur
  shade it. Drought, bad air and blight have answers too, and a time limit. Left alone, peoples slip back an age.
- **Company.** Wick helps and Cinder meddles, each with a purse of its own. In Chrome they can think and talk with the language model built into the
  browser, Gemini Nano, on your own computer; elsewhere they follow simple rules.
- **Rings.** With quantum computing, and rarely, a people stays and knits its stations into a ring round the planet. A ring can be lost,
  crumble into rubble or be brought down in a war. The last of them, round the sun, takes the outer planets to build and makes a Type II civilization.
- **Fire and fuel.** Fire needs oxygen and something to burn. Peoples who have it open the forest, thin the big animals,
  and farm. Swamp forests become peat and then coal; plankton in still, shallow seas becomes oil. Both take tens of
  millions of years, so a young world gives its engineers nothing to burn, and nobody gets to use a seam twice.
- **Rivers, volcanoes and fire.** Rain runs downhill to the sea, and people settle where the water, the fish and the flat land are.
  Volcanoes rise where plates sink, lava follows the slope, and dry forests burn.
- **Climate zones.** All thirty Köppen classes, from each place's own months of warmth and rain.
- **Peoples.** Most kinds can become clever, on land, under the sea or rooted in the ground, and pass through eight ages. Several kinds can
  share a world. Towns, roads, rails, ships and airships spread as they learn, fields
  square off under machines, and neighbouring cities merge until they show from orbit. Shortage, distance and philosophy decide whether
  neighbours trade, make peace, fight, or try to wipe each other out.

**Time slows down as things speed up.** A tick is two million years while the crust cools, half a million while bodies
evolve, five thousand while brains grow, centuries before the first harvest, sixteen for bronze and iron, then a year, and
a month once there are computers. On Earth's timetable: hundreds of thousands of years to become clever, tens of
thousands to master fire, centuries for technology, decades for electronics, years for thinking machines.

It is a game with honest mechanisms, not a research model. Rates are tuned so a planet's whole story fits in an evening.

## Where things are

| | |
|---|---|
| `crates/core` | The planet. Plain Rust with no dependencies; the same seed and actions always give the same history |
| `crates/web` | The bridge to the browser, map layers, WebGPU drawing and the GPU climate |
| `www/src` | Interface, history store and charts |
| `www/art` | Picture manifest, drawing guide and checker; the pictures are in `www/public/art` |
| `www/src/audio` | All music and sound, made live with Web Audio. Nothing is a recording |
| `docs` | The player's guide and the developer's guide |
| `www/audio` | Music and sound manifest, guide and checker |
| `tools` | Bakes real topography into the game's format |

```sh
cargo test --release                                      # the planet
node www/audio/render.mjs earth earth.wav 60            # perform a theme into a file
node www/audio/check.mjs && node www/art/check.mjs        # every event has a picture and a sound
node www/test/climate.mjs                                 # the climate shader against the Rust original
cd www && npm test                                        # that, then the whole game in a real browser
cargo run --release --example ages -- 1 900               # a history of Earth in the terminal
```

Simulation grids run up to 1,024 cells round the equator, and surface detail is drawn at 1,024, 2,048 or 4,096.

## Credits

- Earth elevation: [Terrain Tiles on AWS](https://registry.opendata.aws/terrain-tiles/), from ETOPO1 (NOAA), SRTM and
  GMTED2010 (USGS, NASA) and others.
- Mars elevation: Mars Orbiter Laser Altimeter, NASA / JPL / GSFC, through USGS Astrogeology.
- Venus elevation: Magellan radar altimetry, NASA / JPL, through USGS Astrogeology.
- Wind and current streamlines were inspired by Cameron Beccario's [earth](https://earth.nullschool.net); no code is shared.
- Type: [Archivo](https://github.com/Omnibus-Type/Archivo), SIL Open Font License.

BSD 3-Clause. See `LICENSE`.
