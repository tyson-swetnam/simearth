// History and saves. Everything goes through SQL into a DuckLake kept in the browser's
// private file system. If the DuckLake extension cannot be loaded the same tables live in
// a plain DuckDB file, and if even that is refused, in memory for this visit only.
// The worlds themselves, a few megabytes each, are files of their own that the checkpoints table lists: putting one
// through SQL takes some eighty times its size in memory, and a database in WebAssembly never gives memory back.
import * as duckdb from '@duckdb/duckdb-wasm';
import wasmUrl from '@duckdb/duckdb-wasm/dist/duckdb-base.wasm?url';
import workerUrl from '@duckdb/duckdb-wasm/dist/duckdb-browser-base.worker.js?url';

const LAKE = 'opfs://tellurion.ducklake';
const FILE = 'opfs://tellurion.duckdb';
const KEEP_AUTO = 6; // autosaves kept for each world
const KEEP_DAYS = 7; // saves with a name are thrown away after this; autosaves when the browser is closed
const KEEP_ROWS = 60000; // records in the lake, some 50 MB; past this the older half is thinned
const KEEP_SNAPSHOTS = 40;
const KEEP_LIVE = 2400; // records of this visit kept at hand, so charts never wait for the database
const SAVES = 'tellurion-saves'; // the folder of saved worlds
const PACE = 200; // milliseconds between records written down when time runs fast
const FULL = /out of memory|bad_alloc|allocation fail|has been invalidated|memory access|unreachable/i; // only a fresh start helps
const BACKLOG = 20000; // records held back when a write fails

/** Telemetry columns: SQL name, key in the simulation's stats. */
export const SERIES = [
  ['temp', 'temp'], ['rain', 'rain'], ['cloud', 'cloud'], ['land', 'land'], ['ice', 'ice'], ['sea_temp', 'seaTemp'],
  ['n2', 'n2'], ['o2', 'o2'], ['co2', 'co2'], ['ch4', 'ch4'], ['dust', 'dust'], ['pressure', 'pressure'],
  ['ph', 'ph'], ['omega', 'omega'], ['anoxia', 'anoxia'], ['dic', 'dic'], ['alk', 'alk'], ['ca', 'ca'], ['so4', 'so4'],
  ['po4', 'po4'], ['no3', 'no3'], ['fe', 'fe'], ['corg', 'corg'], ['ccarb', 'ccarb'],
  ['micro', 'micro'], ['flora', 'flora'], ['fauna', 'fauna'], ['fungi', 'fungi'], ['mirror', 'mirror'], ['mirror_land', 'mirrorLand'], ['npp_land', 'nppLand'], ['npp_sea', 'nppSea'],
  ['haze', 'haze'], ['fossil', 'fossil'], ['peat', 'peat'], ['coal', 'coal'], ['oil', 'oil'], ['worked', 'worked'], ['people', 'people'], ['tech', 'tech'], ['nations', 'nations'],
  ['demand', 'demand'], ['met', 'met'], ['emissions', 'emissions'],
  ['core_heat', 'coreHeat'], ['volcanic', 'volcanic'], ['water', 'water'], ['star', 'star'], ['day_len', 'dayLen'], ['tide', 'tide'], ['flux', 'flux'],
];

const TABLES = {
  worlds: 'id VARCHAR, name VARCHAR, preset UTINYINT, seed DOUBLE, width USMALLINT, parent VARCHAR, fork_tick BIGINT, created TIMESTAMP',
  telemetry: `world VARCHAR, tick BIGINT, year DOUBLE, phase UTINYINT, ${SERIES.map(([c]) => `${c} DOUBLE`).join(', ')}, clades FLOAT[], supply FLOAT[]`,
  events: 'world VARCHAR, tick BIGINT, year DOUBLE, phase UTINYINT, kind UTINYINT, level UTINYINT, lon FLOAT, lat FLOAT, text VARCHAR, cue VARCHAR',
  levers: 'world VARCHAR, tick BIGINT, lever VARCHAR, value FLOAT',
  checkpoints: 'id VARCHAR, world VARCHAR, tick BIGINT, year DOUBLE, kind VARCHAR, label VARCHAR, created TIMESTAMP, summary VARCHAR, bytes BIGINT, data BLOB',
};

const columns = (cols) => cols.split(', ').map((c) => c.split(' '));
const lit = (v) => {
  if (v === null || v === undefined) return 'NULL';
  if (typeof v === 'number') return Number.isFinite(v) ? String(v) : 'NULL';
  if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE';
  if (Array.isArray(v)) return `[${v.map(lit).join(',')}]`;
  return `'${String(v).replaceAll("'", "''")}'`;
};
/** Has this tab been here before? Survives a reload, but not closing. */
const visited = () => {
  try {
    const was = sessionStorage.getItem('tellurion');
    sessionStorage.setItem('tellurion', 'here');
    return !!was;
  } catch {
    return false;
  }
};
const row = (vals) => `(${vals.map(lit).join(',')})`;
/** The chart expressions that need no database: a column, or a column times or over a number or another column. */
const reckon = (e) => {
  const [a, op, b] = e.split(' ');
  const val = (x) => (/^[\d.]/.test(x) ? () => +x : (r) => r[x]);
  if (!op) return val(a);
  const [f, g] = [val(a), val(b)];
  return op === '*' ? (r) => f(r) * g(r) : (r) => f(r) / g(r);
};
const within = (ms, job, why) => new Promise((ok, no) => {
  const t = setTimeout(() => no(new Error(why)), ms);
  job.then((v) => { clearTimeout(t); ok(v); }, (e) => { clearTimeout(t); no(e); });
});
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const squeeze = async (bytes, S, kind) =>
  new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new S(kind))).arrayBuffer());
const plain = (v) => {
  if (typeof v === 'bigint') return Number(v);
  if (v && typeof v === 'object' && typeof v.toArray === 'function') return Array.from(v.toArray(), Number);
  return v;
};

/** Saved worlds, by id. Without private file storage they last as long as the page. */
const shelf = {
  kept: new Map(),
  root: () => navigator.storage?.getDirectory?.().catch(() => null),
  async put(id, bytes) {
    if (!await this.root()) { this.kept.set(id, bytes); return; }
    const w = new Worker(new URL('./file.worker.js', import.meta.url), { type: 'module' });
    try {
      const wrong = await new Promise((ok, no) => {
        w.onmessage = (e) => ok(e.data);
        w.onerror = (e) => no(new Error(e.message || 'the save could not be written'));
        w.postMessage({ folder: SAVES, name: `${id}.bin`, bytes });
      });
      if (wrong) throw new Error(`The save could not be written: ${wrong}`);
    } finally {
      w.terminate();
    }
  },
  async get(id) {
    if (this.kept.has(id)) return this.kept.get(id);
    try {
      const file = await (await (await (await this.root()).getDirectoryHandle(SAVES)).getFileHandle(`${id}.bin`)).getFile();
      return new Uint8Array(await file.arrayBuffer());
    } catch {
      return null;
    }
  },
  /** Bytes in saved worlds, and those files that nothing lists any more. */
  async survey(known) {
    const dir = await (await this.root())?.getDirectoryHandle(SAVES).catch(() => null);
    const stray = [];
    let bytes = [...this.kept.values()].reduce((a, b) => a + b.length, 0);
    if (dir) for await (const [name, handle] of dir) {
      const [id, file] = [name.replace(/\.bin$/, ''), await handle.getFile()];
      // A new one may belong to another tab, or be on its way into the list.
      if (known.has(id) || Date.now() - file.lastModified < 3600e3) bytes += file.size;
      else stray.push(id);
    }
    return { bytes, stray };
  },
  async drop(ids) {
    const dir = await (await this.root())?.getDirectoryHandle(SAVES).catch(() => null);
    for (const id of ids) { this.kept.delete(id); await dir?.removeEntry(`${id}.bin`).catch(() => {}); }
  },
};

/** DuckDB-WASM keeps what it calls opfs://name in this folder. */
const files = async (root) => (await root.getDirectoryHandle('duckdb', { create: true })).getDirectoryHandle('fs', { create: true });

export class Store {
  mode = 'opening'; // 'lake' | 'file' | 'memory' | 'none'
  note = '';
  limit = 250e6; // bytes for saves and history together
  world = null;
  #db = null;
  #con = null;
  #worker = null;
  #tail = Promise.resolve();
  #rows = [];
  #events = [];
  #levers = [];
  #lastTick = -1;
  #lastAt = 0;
  #lastRow = 0;
  #live = [];
  #timer = 0;
  #autos = 0;

  /** Run jobs one after another; a failure is passed on but never blocks the next. */
  #do(job) {
    const run = this.#tail.then(job).catch(async (e) => {
      // Once memory has run out the database refuses everything, so start it afresh and ask again.
      if (!FULL.test(String(e?.message ?? e)) || !(this.mode === 'lake' || this.mode === 'file')) throw e;
      console.warn('Starting the database again:', e);
      await this.#again();
      return job();
    });
    this.#tail = run.catch(() => {});
    return run;
  }
  async #again() {
    const was = this.mode;
    clearInterval(this.#timer);
    this.#worker?.terminate();
    this.#db = this.#con = null;
    this.mode = 'opening';
    await this.#open(was);
  }
  async #q(sql) {
    if (!this.#con) return [];
    const t = await this.#con.query(sql);
    const names = t.schema.fields.map((f) => f.name);
    return t.toArray().map((r) => Object.fromEntries(names.map((n) => [n, plain(r[n])])));
  }

  /** Anything asked of the store meanwhile waits in line behind this. */
  open() { return this.#do(() => this.#open()); }
  async #open(was = null) {
    try {
      const worker = this.#worker = new Worker(workerUrl);
      const broken = new Promise((_, no) => { worker.onerror = (e) => no(new Error(e.message || 'its worker did not load')); });
      const db = new duckdb.AsyncDuckDB(new duckdb.VoidLogger(), worker);
      await within(90000, Promise.race([db.instantiate(wasmUrl), broken]), 'it took too long to load');
      await db.open({ path: ':memory:', opfs: { fileHandling: 'manual' }, query: { castBigIntToDouble: true } });
      this.#db = db;
      this.#con = await db.connect();
      await this.#q("SET memory_limit = '1GB'"); // past this it lets go of what it has read, where it would have kept growing
    } catch (e) {
      this.mode = 'none';
      this.note = `The database could not start, so nothing is being recorded. (${e.message ?? e})`;
      return;
    }
    const root = await navigator.storage?.getDirectory?.().catch(() => null);
    const own = root && await files(root);
    const had = async (name) => !!own && !!(await own.getFileHandle(name).catch(() => null));
    const [hadLake, hadFile] = [await had('tellurion.ducklake'), await had('tellurion.duckdb')];
    let why = '';
    let ext = false;
    try {
      await this.#extension();
      ext = true;
    } catch (e) {
      why = 'the DuckLake extension could not be downloaded';
      console.warn('DuckLake extension:', e);
    }
    if (ext && root) {
      try {
        // After a restart it can take a moment before the files are let go of.
        for (let i = 0; ; i++) {
          try { await this.#db.registerOPFSFileName(LAKE); break; } catch (e) { if (!was || i > 20) throw e; await new Promise((ok) => setTimeout(ok, 250)); }
        }
        await this.#db.registerOPFSFileName(`${LAKE}.wal`);
        await this.#q(`ATTACH 'ducklake:${LAKE}' AS lake (DATA_PATH 'opfs://tellurion-data/', DATA_INLINING_ROW_LIMIT 1000000000)`);
        await this.#settle('lake');
        await this.#prepare();
        this.mode = 'lake';
      } catch (e) {
        await this.#letGo();
        why = /lock|handle|access|modif/i.test(String(e)) ? 'another tab is using it' : 'the browser would not open it';
        console.warn('DuckLake file:', e);
      }
    } else if (!root) why ||= 'this browser has no private file storage';
    if (this.mode === 'opening' && root) {
      try {
        await this.#db.registerOPFSFileName(FILE);
        await this.#db.registerOPFSFileName(`${FILE}.wal`);
        await this.#q(`ATTACH '${FILE}' AS lake`);
        await this.#settle('file');
        await this.#prepare();
        this.mode = 'file';
        this.note = `Saves are going to a plain DuckDB file because ${why}.${hadLake ? ' Your DuckLake saves are safe and will be back when it opens again.' : ''}`;
      } catch (e) {
        await this.#letGo();
        why = 'another tab is using it, or the browser refused storage';
        console.warn('DuckDB file:', e);
      }
    }
    if (this.mode === 'opening') {
      await this.#q(ext ? "ATTACH 'ducklake:memory.ducklake' AS lake (DATA_PATH 'mem/', DATA_INLINING_ROW_LIMIT 1000000000)" : "ATTACH ':memory:' AS lake");
      await this.#prepare();
      this.mode = 'memory';
      this.note = `Saves will be lost when this page closes, because ${why}. Use Export to keep them.`;
    }
    if (this.mode === 'lake' && hadFile) await this.#adoptFile(own);
    if (!was) await this.#sweep(!visited()).catch((e) => console.warn('Could not clear out old saves:', e));
    navigator.storage?.persist?.().catch(() => {});
    clearInterval(this.#timer);
    this.#timer = setInterval(() => this.flush().catch((e) => console.warn(e)), 8000);
  }
  /**
   * Fold the write-ahead log into the database file. This must happen on opening, before anything is written: DuckDB-WASM
   * reads an old log back but then writes over its beginning, and the next visit would find it broken and start empty.
   */
  async #settle(mode = this.mode) {
    if (mode === 'lake') await this.#q('CHECKPOINT __ducklake_metadata_lake');
    if (mode === 'file') await this.#q('CHECKPOINT lake');
  }
  async #letGo() {
    await this.#q('USE memory').catch(() => {});
    await this.#q('DETACH lake').catch(() => {});
  }
  /** Make sure every table and column is there. If this fails the storage is no use, whatever it said on opening. */
  async #prepare() {
    await this.#q('USE lake');
    for (const [name, cols] of Object.entries(TABLES)) await this.#q(`CREATE TABLE IF NOT EXISTS ${name}(${cols})`);
    // Lakes made by earlier versions lack the newer columns.
    for (const [name, cols] of Object.entries(TABLES)) {
      const have = new Set((await this.#q(`DESCRIBE ${name}`)).map((r) => r.column_name));
      for (const [c, type] of columns(cols)) if (!have.has(c)) await this.#q(`ALTER TABLE ${name} ADD COLUMN ${c} ${type}`);
    }
  }

  /** The extension is served beside the game when it was bundled, or else from DuckDB. */
  async #extension() {
    const own = new URL(`${import.meta.env.BASE_URL}duckdb`, location.href).href;
    const bundled = await fetch(`${own}/index.json`).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    if (bundled) await this.#q(`SET custom_extension_repository = '${own}'`);
    for (const x of ['parquet', 'json', 'ducklake']) await this.#q(`INSTALL ${x}`).then(() => this.#q(`LOAD ${x}`));
  }
  /** Bring saves made while the extension was unavailable into the lake. */
  async #adoptFile(dir) {
    try {
      await this.#db.registerOPFSFileName(FILE);
      await this.#db.registerOPFSFileName(`${FILE}.wal`);
      await this.#q(`ATTACH '${FILE}' AS old (READ_ONLY)`);
      await this.#commit('Moved earlier saves into the lake', Object.keys(TABLES).map((t) => `INSERT INTO ${t} BY NAME SELECT * FROM old.${t}`));
      await this.#q('DETACH old');
      await this.#db.dropFiles([FILE, `${FILE}.wal`]);
      for (const n of ['tellurion.duckdb', 'tellurion.duckdb.wal']) await dir.removeEntry(n).catch(() => {});
    } catch (e) {
      console.warn('Could not bring in earlier saves:', e);
    }
  }

  /** Several statements as one transaction, which in a DuckLake is one named snapshot. */
  async #commit(message, statements) {
    if (this.mode === 'none') throw new Error(this.note);
    try {
      // Sent as one: each answer has to wait its turn behind the drawing of the planet.
      await this.#q(['BEGIN', ...(this.mode === 'lake' ? [`CALL lake.set_commit_message('Tellurion', ${lit(message)})`] : []), ...statements, 'COMMIT'].join(';\n'));
    } catch (e) {
      await this.#q('ROLLBACK').catch(() => {});
      throw e;
    }
  }

  get ready() { return this.mode !== 'none'; }

  startWorld({ name, preset, seed, width }, from = null) {
    const id = uid();
    this.#rows = [];
    this.#events = [];
    this.#levers = [];
    this.#live = [];
    this.#lastAt = this.#lastRow = 0;
    this.#lastTick = from ? from.tick : -1;
    this.#autos = 0;
    this.world = id;
    if (!this.ready) return id;
    this.#do(() => this.#commit(from ? `${name}: branched at tick ${from.tick}` : `New world: ${name}`, [
      `INSERT INTO worlds VALUES (${[id, name, preset, seed, width, from?.world ?? null, from?.tick ?? null].map(lit).join(',')}, now()::TIMESTAMP)`,
    ])).catch((e) => console.warn(e));
    return id;
  }

  record(s) {
    // Every tick once history moves by years; every fourth while it moves by ages.
    const gap = s.phase >= 3 ? 1 : 4;
    if (!this.world || (s.tick < this.#lastTick + gap && this.#lastTick >= 0)) return;
    // Flat out, a record of every step would be far more than any chart can show and slow to write.
    const now = performance.now();
    if (now - this.#lastAt < 40) return;
    this.#lastAt = now;
    this.#lastTick = s.tick;
    this.#live.push({ tick: s.tick, year: s.year, phase: s.phase, ...Object.fromEntries(SERIES.map(([c, k]) => [c, s[k]])) });
    if (this.#live.length > KEEP_LIVE) this.#live = this.#live.filter((_, i, a) => i % 2 === 0 || i === a.length - 1);
    if (now - this.#lastRow < PACE) return;
    this.#lastRow = now;
    this.#rows.push(row([this.world, s.tick, s.year, s.phase, ...SERIES.map(([, k]) => s[k]), s.clades, s.supply]));
  }
  event(e, phase) { this.#events.push(row([this.world, e.tick, e.year, phase, e.kind, e.level, e.lon, e.lat, e.text, e.cue])); }
  lever(tick, key, v) { this.#levers.push(row([this.world, tick, key, v])); }

  async flush() {
    if (!this.ready) return;
    const jobs = [['telemetry', this.#rows], ['events', this.#events], ['levers', this.#levers]].filter(([, r]) => r.length);
    if (!jobs.length) return;
    [this.#rows, this.#events, this.#levers] = [[], [], []];
    const world = this.world;
    const n = jobs.reduce((a, [, r]) => a + r.length, 0);
    await this.#do(() => this.#commit(`History up to tick ${this.#lastTick} (${n} rows)`, jobs.map(([t, r]) => `INSERT INTO ${t}(${columns(TABLES[t]).map(([c]) => c)}) VALUES ${r.join(',')}`))).catch((e) => {
      // Nothing was written, so keep it for the next try.
      const back = Object.fromEntries(jobs);
      if (world === this.world) {
        this.#rows = [...(back.telemetry ?? []), ...this.#rows].slice(-BACKLOG);
        this.#events = [...(back.events ?? []), ...this.#events].slice(-BACKLOG);
        this.#levers = [...(back.levers ?? []), ...this.#levers].slice(-BACKLOG);
      }
      throw e;
    });
  }

  /** Store a full copy of the simulation. `kind` is 'auto' or 'manual'. */
  async checkpoint(kind, label, bytes, s) {
    if (!this.ready) throw new Error(this.note);
    await this.flush();
    const world = this.world;
    const data = await squeeze(bytes, CompressionStream, 'deflate-raw');
    const size = data.length; // the buffer is handed over to the database below
    const id = uid();
    const summary = JSON.stringify({ name: s.name, preset: s.preset, phase: s.phase, era: s.era, temp: s.temp, people: s.people, tech: s.tech, flora: s.flora, land: s.land, width: s.width });
    await shelf.put(id, data);
    let old = [];
    try {
      await this.#do(async () => {
        if (kind === 'auto') old = (await this.#q(`SELECT id FROM checkpoints WHERE kind = 'auto' AND world = ${lit(world)} ORDER BY created DESC, tick DESC OFFSET ${KEEP_AUTO - 1}`)).map((r) => r.id);
        await this.#commit(`${kind === 'auto' ? 'Autosave' : 'Save'}: ${s.name}, tick ${s.tick}`, [
          `INSERT INTO checkpoints SELECT ${[id, world, s.tick, s.year, kind, label].map(lit).join(',')}, now()::TIMESTAMP, ${lit(summary)}, ${size}, NULL`,
          ...(old.length ? [`DELETE FROM checkpoints WHERE id IN (${old.map(lit).join(',')})`] : []),
        ]);
        if (kind === 'auto' && ++this.#autos % 5 === 0) await this.#tidy();
        await this.#fit().catch((e) => console.warn(e));
        await this.#settle().catch((e) => console.warn(e));
      });
    } catch (e) {
      await shelf.drop([id]);
      throw e;
    }
    await shelf.drop(old);
    return id;
  }
  /** On opening: throw out what is too old, and after the browser was closed everything that was not saved by name. */
  async #sweep(anew) {
    const old = (await this.#q(`SELECT id FROM checkpoints WHERE created < now()::TIMESTAMP - INTERVAL ${KEEP_DAYS} DAY ${anew ? "OR kind = 'auto'" : ''}`)).map((r) => r.id);
    const out = [];
    if (old.length) out.push(`DELETE FROM checkpoints WHERE id IN (${old.map(lit).join(',')})`);
    if (anew) {
      // The history of a world is kept for as long as a save of it, or of a branch of it, is.
      const gone = (await this.#q(`WITH RECURSIVE keep(id) AS (
          SELECT world FROM checkpoints ${old.length ? `WHERE id NOT IN (${old.map(lit).join(',')})` : ''}
          UNION SELECT w.parent FROM worlds w JOIN keep ON keep.id = w.id WHERE w.parent IS NOT NULL)
        SELECT id FROM worlds WHERE id NOT IN (SELECT id FROM keep)`)).map((r) => r.id);
      if (gone.length) {
        const these = `(${gone.map(lit).join(',')})`;
        out.push(...['telemetry', 'events', 'levers'].map((t) => `DELETE FROM ${t} WHERE world IN ${these}`), `DELETE FROM worlds WHERE id IN ${these}`);
      }
    }
    if (out.length) {
      await this.#commit('Cleared out old games', out);
      await shelf.drop(old);
      await this.#tidy(1);
    }
    if (anew && this.mode === 'lake') {
      const known = new Set((await this.#q('SELECT id FROM checkpoints')).map((r) => r.id));
      await shelf.drop((await shelf.survey(known)).stray);
    }
    await this.#fit();
    await this.#settle();
  }
  /** Bytes in use by the saved worlds and by the database. */
  async #used() {
    let base = 0;
    const root = await shelf.root();
    if (root) for (const name of this.mode === 'lake' ? ['tellurion.ducklake', 'tellurion.ducklake.wal'] : ['tellurion.duckdb', 'tellurion.duckdb.wal']) {
      base += await files(root).then((d) => d.getFileHandle(name)).then((f) => f.getFile()).then((f) => f.size, () => 0);
    }
    return { base, saves: (await shelf.survey(new Set())).bytes };
  }
  /** Stay within the limit: thin a long history, then give up the oldest autosaves and at last the oldest saves, but never the newest. */
  async #fit() {
    if ((await this.#q('SELECT count(*) AS n FROM telemetry'))[0].n > KEEP_ROWS) {
      await this.#commit('Thinned the older history', [`DELETE FROM telemetry t USING (SELECT world, tick, row_number() OVER (PARTITION BY world ORDER BY tick) AS i, row_number() OVER (ORDER BY tick) AS n FROM telemetry) o
        WHERE t.world = o.world AND t.tick = o.tick AND o.i % 2 = 0 AND o.n < ${KEEP_ROWS / 2}`]);
      await this.#tidy(1);
      await this.#settle();
    }
    const rows = await this.#q("SELECT id, bytes FROM checkpoints ORDER BY kind = 'manual', created, tick");
    const newest = (await this.#q('SELECT id FROM checkpoints ORDER BY created DESC, tick DESC LIMIT 1'))[0]?.id;
    let over = (await this.#used()).base + rows.reduce((a, r) => a + r.bytes, 0) - this.limit;
    const out = [];
    for (const r of rows) {
      if (over <= 0) break;
      if (r.id === newest) continue;
      out.push(r.id);
      over -= r.bytes;
    }
    if (!out.length) return;
    await this.#commit('Made room', [`DELETE FROM checkpoints WHERE id IN (${out.map(lit).join(',')})`]);
    await shelf.drop(out);
  }
  /** How much is in use, for show; and a new limit, which holds at once. */
  usage() { return this.#do(async () => { const u = await this.#used(); return u.base + u.saves; }); }
  setLimit(bytes) { this.limit = bytes; return this.ready ? this.#do(() => this.#fit()) : Promise.resolve(); }
  /** Let go of old snapshots so the space of pruned saves is used again. */
  async #tidy(keep = KEEP_SNAPSHOTS) {
    if (this.mode !== 'lake') return;
    const old = await this.#q(`SELECT snapshot_id AS i FROM ducklake_snapshots('lake') ORDER BY 1 DESC OFFSET ${keep}`);
    if (old.length) await this.#q(`CALL ducklake_expire_snapshots('lake', versions => [${old.map((r) => r.i).join(',')}])`).catch((e) => console.warn(e));
  }

  saves() {
    return this.#do(() => this.#q(`SELECT c.id, c.world, c.tick, c.year, c.kind, c.label, epoch_ms(c.created) AS created, c.summary, c.bytes, w.parent, w.fork_tick
      FROM checkpoints c JOIN worlds w ON w.id = c.world ORDER BY c.created DESC, c.tick DESC`));
  }
  async restore(id) {
    const [r] = await this.#do(async () => {
      const t = await this.#con.query(`SELECT world, tick, data FROM checkpoints WHERE id = ${lit(id)}`);
      return t.toArray().map((x) => ({ world: x.world, tick: Number(x.tick), data: x.data?.slice() ?? null }));
    });
    // Saves from earlier versions are inside the lake itself.
    const data = r && (r.data ?? await shelf.get(id));
    if (!data) throw new Error('That save is no longer there');
    return { world: r.world, tick: r.tick, bytes: await squeeze(data, DecompressionStream, 'deflate-raw') };
  }
  async remove(id) {
    await this.#do(() => this.#commit('Deleted a save', [`DELETE FROM checkpoints WHERE id = ${lit(id)}`]));
    await shelf.drop([id]);
  }

  /** This world and its ancestors, each up to the tick where the next one branched off. */
  #line() {
    return `WITH RECURSIVE up(id, parent, fork_tick, until) AS (
        SELECT id, parent, fork_tick, 9e15::DOUBLE FROM worlds WHERE id = ${lit(this.world)}
        UNION ALL SELECT w.id, w.parent, w.fork_tick, least(up.until, up.fork_tick)::DOUBLE FROM up JOIN worlds w ON w.id = up.parent)`;
  }
  /** The same rows as `history` from this visit's own records, at once and without the database. */
  recent(exprs, { from = 0, points = 320 } = {}) {
    const rows = this.#live.filter((r) => r.tick >= from);
    const every = Math.max(1, Math.ceil(rows.length / points));
    const fs = exprs.map(reckon);
    return rows.filter((_, i) => i % every === 0 || i === rows.length - 1)
      .map((r) => ({ tick: r.tick, year: r.year, phase: r.phase, ...Object.fromEntries(fs.map((f, i) => [`v${i}`, f(r)])) }));
  }
  /** Averages in at most `points` even steps of ticks; expressions are SQL over telemetry. */
  async history(exprs, { from = 0, points = 320 } = {}) {
    if (!this.ready) return [];
    await this.flush().catch((e) => console.warn(e));
    const cols = exprs.map((e, i) => `avg(${e}) AS v${i}`).join(', ');
    const need = SERIES.map(([c]) => c).filter((c) => exprs.some((e) => new RegExp(`\\b${c}\\b`).test(e)));
    return this.#do(() => this.#q(`${this.#line()}, t AS (SELECT ${['tick', 'year', 'phase', ...need].map((c) => `t.${c}`).join(', ')} FROM telemetry t JOIN up ON up.id = t.world AND t.tick <= up.until WHERE t.tick >= ${from}),
      b AS (SELECT min(tick) AS lo, greatest((max(tick) - min(tick)) / ${points}, 1) AS w FROM t)
      SELECT min(tick) AS tick, min(year) AS year, any_value(phase) AS phase, ${cols} FROM t, b GROUP BY floor((tick - lo) / w) ORDER BY 1`));
  }
  async log({ level = 1, kind = null, limit = 300 } = {}) {
    if (!this.ready) return [];
    await this.flush().catch((e) => console.warn(e));
    return this.#do(() => this.#q(`${this.#line()} SELECT e.* FROM events e JOIN up ON up.id = e.world AND e.tick <= up.until
      WHERE level >= ${level} ${kind === null ? '' : `AND kind = ${kind}`} ORDER BY tick DESC LIMIT ${limit}`));
  }
  snapshots() {
    return this.mode === 'lake' ? this.#do(() => this.#q(`SELECT snapshot_id, epoch_ms(snapshot_time::TIMESTAMP) AS at, commit_message FROM ducklake_snapshots('lake') ORDER BY 1 DESC LIMIT 12`)) : Promise.resolve([]);
  }
  /** Free-form SQL for the curious. */
  async sql(text) {
    if (this.ready) await this.flush().catch((e) => console.warn(e));
    return this.#do(async () => {
      if (!this.ready) throw new Error(this.note);
      const t = await this.#con.query(text);
      const names = t.schema.fields.map((f) => f.name);
      return { names, rows: t.toArray().slice(0, 500).map((r) => names.map((n) => plain(r[n]))), total: t.numRows };
    });
  }
  /** Everything except the bulky saves, as one ordinary DuckDB file. */
  async export() {
    await this.flush();
    return this.#do(async () => {
      const root = await navigator.storage?.getDirectory?.().catch(() => null);
      if (!root) throw new Error('This browser has no private file storage to build the file in');
      const dir = await files(root);
      const name = 'tellurion-export.duckdb';
      const paths = [`opfs://${name}`, `opfs://${name}.wal`];
      const clear = async () => {
        await this.#db.dropFiles(paths).catch(() => {});
        for (const n of [name, `${name}.wal`]) await dir.removeEntry(n).catch(() => {});
      };
      await clear();
      try {
        for (const f of paths) await this.#db.registerOPFSFileName(f);
        await this.#q(`ATTACH '${paths[0]}' AS out`);
        try {
          for (const t of Object.keys(TABLES)) await this.#q(`CREATE TABLE out.${t} AS SELECT * ${t === 'checkpoints' ? 'EXCLUDE (data)' : ''} FROM lake.${t}`);
          await this.#q('CHECKPOINT out');
        } finally {
          await this.#q('DETACH out');
        }
        await this.#db.flushFiles();
        await this.#db.dropFiles(paths);
        const file = await (await dir.getFileHandle(name)).getFile();
        return new Uint8Array(await file.arrayBuffer());
      } finally {
        await clear();
      }
    });
  }
}
