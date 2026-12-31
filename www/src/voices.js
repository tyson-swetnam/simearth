// Wick and Cinder on the page: when each takes a turn, and the panel in which the player talks to them.
import { art } from './art.js';
import { h, short } from './dom.js';
import { CINDER, NAMES, NATURES, PEACE_NO, PEACE_YES, TAUNTS, WICK, advice, asked, deeds, facts, line, lost, moves, pick, toCinder, toWick, turnFor } from './minds.js';
import { MODEL, Tongue } from './tongue.js';

export const COMPANY = [['Nobody', 'you are alone with it'], ['Wick', 'a friend who lends a hand'], ['Cinder', 'a rival who stirs up trouble'], ['Both', 'and they do not get on']];
const FACES = ['play.wick', 'play.cinder'];
const clean = (say) => String(say ?? '').replace(/\s+/g, ' ').trim().slice(0, 240);
/** A model needs time to think and may share the graphics card with the planet, so turns are not taken more often than this. */
const REST = 12000;
/** How often to ask the browser again whether it has a model, while it says that it has none. */
const LOOK = 20000;

const written = (p) => `${p.asked}\n\n→ ${p.answered || '(nothing)'}\n${p.seconds.toFixed(1)} s${p.trouble ? `, ${p.trouble}` : ''}\n`;

export class Voices {
  tongue = new Tongue(() => this.#status());
  #cat; #send; #stats;
  #next = [0, 0];
  #sulk = 0;
  #busy = 0; // since when somebody has been thinking
  #own = null; // calls off a turn of their own, when the player has something to say
  #looked = 0;
  #testing = false;
  #from = null;
  #owed = null; // what Wick has said it will do
  #go; #read;
  #at = -REST;
  #who = WICK;
  #talk = []; // { who, text }, who 2 being the player
  #news = [];
  #tick = -1;
  #ui = {};

  constructor(cat, stats, send, choose, go, read) {
    [this.#cat, this.#stats, this.#send, this.#go, this.#read] = [cat, stats, send, go, read];
    const u = this.#ui;
    u.company = COMPANY.map(([n, says], i) => h('button.chip', { title: says, onclick: () => choose(i) }, n));
    u.status = h('div.tongue');
    u.faces = NAMES.map((n, i) => h('button.face', { onclick: () => { this.#who = i; this.#draw(); } }, art(FACES[i]), h('b', n), u[`purse${i}`] = h('small')));
    u.talk = h('ol.talk', { 'aria-live': 'polite' });
    u.quick = h('div.chips');
    u.input = h('input', { type: 'text', maxLength: 240, 'aria-label': 'Say something' });
    u.say = h('form.say', { onsubmit: (e) => { e.preventDefault(); const t = clean(u.input.value); if (t && this.#free()) { u.input.value = ''; this.#chat(t); } } }, u.input, h('button.primary', 'Say'));
    u.exam = h('div.exam');
    u.none = h('p.dim', 'Nobody else is here. Ask someone in: Wick helps, with Flux of its own, and does what you ask. Cinder has a purse too, and spends it against you.');
    u.some = h('div.with', h('div.faces', u.faces), u.talk, u.quick, u.say);
    this.root = h('div.voices', h('h3', 'Company'), h('div.chips', u.company), u.none, u.status, u.exam, u.some);
    this.tongue.check();
  }
  /** Another world: what was said about the last one does not matter here. */
  forget() {
    [this.#talk, this.#news, this.#next, this.#sulk, this.#tick, this.#owed] = [[], [], [0, 0], 0, -1, null];
    this.#ui.talk.replaceChildren();
  }
  heard(events) { for (const e of events) if (e.level >= 2) this.#news.push(e.text); this.#news = this.#news.slice(-6); }

  /** Called a few times a second while there is a world. */
  update(playing) {
    const s = this.#stats();
    if (s.tick < this.#tick) this.forget();
    if (this.#tick < 0) this.#next = [s.tick + 15, s.tick + 50];
    this.#tick = s.tick;
    this.#draw();
    // The browser may only find out some time after it starts that it has a model.
    if (['none', 'asleep'].includes(this.tongue.state) && this.root.isConnected && performance.now() - this.#looked > LOOK) { this.#looked = performance.now(); this.tongue.check(); }
    for (const i of [WICK, CINDER]) if (s.others[i].here) this.tongue.warm(NATURES[i]);
    if (this.#busy) { if (this.#ui.musing && !this.#ui.musing.dataset.says) this.#ui.musing.lastChild.textContent = `thinking, ${Math.round((performance.now() - this.#busy) / 1000)} s`; return; }
    const wick = s.others[WICK];
    if (this.#owed && wick.here && !wick.wait && wick.flux >= this.#owed.cost) { const m = this.#owed; this.#owed = null; this.#do(WICK, m, this.tongue.state === 'awake' ? '' : 'As promised.'); return; }
    if (!playing || this.#testing) return;
    if (this.tongue.state === 'awake' && performance.now() - this.#at < Math.max(REST, 2000 * this.tongue.seconds)) return;
    const who = [CINDER, WICK].find((i) => { const o = s.others[i]; return o.here && !o.wait && !o.peace && s.tick >= this.#next[i]; });
    if (who !== undefined) this.#turn(who);
  }

  async #turn(who) {
    const s = this.#stats();
    this.#next[who] = s.tick + (who === WICK ? (s.trials.kind ? 30 : 70) : 80 + 70 * Math.random());
    const options = moves(s, this.#cat, who);
    let move = pick(options, Math.random());
    let say = line(who, move, Math.random());
    let from = null;
    if (options.length > 1 && this.tongue.state === 'awake') {
      const ask = turnFor(s, this.#cat, who, this.#news, options);
      const off = this.#own = new AbortController();
      const r = await this.#think(who, ask.text, ask.more, off.signal);
      if (this.#own === off) this.#own = null;
      if (off.signal.aborted) { this.#next[who] = this.#stats().tick + 15; return; }
      const chosen = r && options.find((m) => m.label === r.move);
      if (chosen) [move, say, from] = [chosen, clean(r.say) || line(who, chosen, Math.random()), r.from];
    }
    // Waiting is a choice too. The script has nothing to say about it, but a mind may.
    if (!move.key && !move.stir && !move.label.startsWith('give')) { if (from) this.#add(who, say, from); return; }
    // The planet did not wait while they thought. If the moment has passed, the next best thing.
    const now = moves(this.#stats(), this.#cat, who);
    if (!now.some((m) => m.label === move.label)) { move = pick(now, Math.random()); [say, from] = [line(who, move, Math.random()), null]; }
    this.#do(who, move, say, from);
  }
  /** Ask the model. It writes in the order asked for, so what it says comes last, when it has chosen. The answer says how it came about, for the player to see. */
  async #think(who, text, more, off) {
    const since = this.#busy = performance.now();
    this.#muse(who);
    this.#draw();
    try {
      const r = await this.tongue.ask(NATURES[who], text, { type: 'object', properties: { ...more, say: { type: 'string' } }, required: [...Object.keys(more), 'say'], additionalProperties: false },
        (words) => { if (words && this.#busy === since) this.#hear(words); }, off);
      return r && { ...r, from: `${MODEL}, ${this.tongue.seconds.toFixed(1)} s` };
    } finally {
      // If it was called off, somebody else is thinking already.
      if (this.#busy === since) {
        this.#busy = 0;
        this.#at = performance.now();
        this.#ui.musing?.remove();
        this.#ui.musing = null;
      }
      this.#status();
    }
  }
  /** The player comes first: a turn of their own is called off, but an answer to the player is not. */
  #free() {
    if (!this.#busy) return true;
    if (!this.#own) return false;
    this.#own.abort();
    this.#own = null;
    this.#busy = 0;
    this.#ui.musing?.remove();
    this.#ui.musing = null;
    return true;
  }
  /** Hand a move to the simulation, which says whether it could be done: see `acted` and `balked`. */
  #do(who, move, say, from) {
    const o = this.#stats().others[who];
    if (!o.here || (who === CINDER && o.peace)) return;
    this.#from = from;
    if (move.stir) this.#send({ t: 'other', who, stir: true, say, label: move.label });
    else if (move.key) this.#send({ t: 'other', who, tool: this.#tool(move.key), lon: move.lon, lat: move.lat, say, label: move.label });
    else if (move.label.startsWith('give')) { this.#add(who, say, from); this.#send({ t: 'share' }); }
  }
  #tool(key) { return this.#cat.tools.findIndex((t) => t.key === key); }
  /** The simulation has done it. */
  acted({ who, say, label, tool, lon, lat, gift }) {
    if (say) this.#add(who, say, this.#from);
    this.#from = null;
    const t = this.#cat.tools[tool];
    if (gift) this.#deed(who, `Gave you ${gift} Flux`);
    else this.#deed(who, t ? `${t.label}, for ${t.cost} of ${who === WICK ? 'its own' : 'its'} Flux` : `Did it: ${label}`, t && !t.global ? [lon, lat] : null);
  }
  balked({ who, label, why }) { this.#from = null; this.#deed(who, `Could not ${label}: ${why.toLowerCase()}`); }

  /** `want` is a deed asked for with a button. */
  async #chat(text, want = null) {
    const who = this.#who;
    this.#add(2, text);
    const s = this.#stats();
    const before = this.#talk.slice(-7, -1).filter((t) => t.who === 2 || t.who === who).map((t) => `${t.who === 2 ? 'Player' : NAMES[who]}: ${t.text}`).join('\n');
    const live = this.tongue.state === 'awake';
    if (who === WICK) {
      const { order, may, ...ask } = toWick(s, this.#cat, text, this.#news, before, want);
      const r = live && await this.#think(who, ask.text, ask.more);
      // A plain order is taken at its word, whatever a small model made of it. Without a model, so is anything like one.
      const move = order ?? (r ? may.find((m) => m.label === r.do) : asked(text, deeds(s, this.#cat)));
      const say = clean(r?.say) || (move ? line(WICK, move, Math.random()) : advice(s, this.#cat));
      if (move) { this.#promise(move, say, r?.from); return; }
      this.#add(who, say, r?.from);
      if (lost(text)) this.#clue(!!r);
    } else {
      const { may, must, pay, deal, ...ask } = toCinder(s, this.#cat, text, this.#news, before);
      const r = live && await this.#think(who, ask.text, ask.more);
      const chosen = may.find((m) => m.label === r?.do);
      const move = chosen ?? (must ? pick(may, Math.random()) : null);
      // A move the model did not choose gets the script's words, not the model's.
      const say = (move && !chosen ? '' : clean(r?.say)) || (move ? line(CINDER, move, Math.random()) : pay && deal ? PEACE_NO : TAUNTS[Math.floor(Math.random() * TAUNTS.length)]);
      if (move) { this.#do(CINDER, move, say, chosen && r?.from); return; }
      this.#add(who, say, r?.from);
      // Only words about peace can bring it, whatever the model thinks it heard.
      if (r?.peace === true && deal) this.#send({ t: 'peace' });
    }
  }
  /** Wick does it now if it can; if not, as soon as it can, unless the player would rather pay. */
  #promise(move, say, from) {
    const o = this.#stats().others[WICK];
    const cost = move.cost ?? 0;
    if (!move.key && o.flux < 40) { this.#add(WICK, from ? say : 'I have hardly any left myself. Ask me again in a while.', from); return; }
    if (o.flux >= cost && !o.wait) { this.#do(WICK, move, say, from); return; }
    this.#add(WICK, say, from);
    this.#owed = move;
    const short = Math.max(0, Math.ceil(cost - o.flux));
    const t = this.#cat.tools[this.#tool(move.key)];
    this.#deed(WICK, short ? `Saving up: ${t.label} costs ${cost} Flux and I have ${Math.floor(o.flux)}` : 'In a moment: I have only just done something');
    if (short && this.#stats().flux >= cost) {
      const pay = h('button.chip', { onclick: () => { pay.remove(); this.#owed = null; this.#send({ t: 'apply', tool: this.#tool(move.key), lon: move.lon, lat: move.lat, radius: 0.08, arg: 0 }); this.#deed(WICK, `${t.label}, for ${cost} of your Flux`, [move.lon, move.lat]); } }, `Do it now with ${cost} of my Flux`);
      this.#ui.talk.append(h('li.deed', pay)); this.#down();
    }
  }
  #offer() {
    if (!this.#free()) return;
    const s = this.#stats();
    const text = 'I offer you a hundred Flux, and you leave us in peace for a while.';
    if (this.tongue.state === 'awake') { this.#chat(text); return; }
    this.#add(2, text);
    // A turned down offer is not worth repeating at once.
    if (s.tick < this.#sulk || Math.random() < 0.35) { this.#sulk = Math.max(this.#sulk, s.tick + 40); this.#add(CINDER, PEACE_NO); return; }
    this.#add(CINDER, PEACE_YES);
    this.#send({ t: 'peace' });
  }
  /** What the terraforming guide says about this world as it is now, and ways to do it at once. */
  #clue(told) {
    const s = this.#stats();
    const c = s.clue;
    if (!c || s.trials.kind) return false;
    const card = h('li.deed.wick.clue');
    // The model has put it in its own words, so here it is as written, too.
    if (told) card.append(h('p', c.say));
    const act = h('div.chips');
    const does = (label, act_) => { const b = h('button.chip', { onclick: () => { b.remove(); act_(); } }, label); act.append(b); };
    if (c.levers.length) does(`Set ${c.levers.length > 1 ? 'these levers' : 'this lever'} for ${short(c.cost)} Flux`, () => {
      const now = this.#stats().levers;
      for (const l of c.levers) this.#send({ t: 'lever', i: l.i, v: l.v, from: now[l.i] });
      this.#deed(WICK, `Asked for: ${c.levers.map((l) => `${this.#cat.levers[l.i].label} ${short(l.v, 2)}`).join(', ')}`);
    });
    if (c.tool) {
      const t = this.#cat.tools[this.#tool(c.tool)];
      const own = deeds(s, this.#cat).find((d) => d.key === c.tool);
      if (own) does(`Wick, ${own.label}`, () => this.#promise({ ...own, lon: c.lon, lat: c.lat }, line(WICK, own, Math.random())));
      const arg = c.tool === 'seed' ? 1 : 0;
      does(`${t.label} with ${t.cost} of my Flux`, () => { this.#send({ t: 'apply', tool: this.#tool(c.tool), lon: c.lon, lat: c.lat, radius: 0.12, arg }); this.#go(c.lon, c.lat); });
    }
    act.append(h('button.chip', { onclick: () => this.#read() }, 'Read the whole guide'));
    card.append(act);
    this.#ui.talk.append(card);
    this.#down();
    return true;
  }
  #help() {
    if (!this.#free()) return;
    const s = this.#stats();
    if (s.clue && !s.trials.kind) { this.#chat('Help me now.'); return; }
    // What the trouble needs, whether or not there is enough saved for it yet.
    const rich = { ...s, others: s.others.map((o) => ({ ...o, flux: 500 })) };
    const best = moves(rich, this.#cat, WICK).filter((m) => m.key || m.label.startsWith('give')).sort((a, b) => b.weight - a.weight)[0];
    this.#chat('Help me now.', { ...best, cost: best.key ? this.#cat.tools[this.#tool(best.key)].cost : 0 });
  }

  // ---------- drawing ----------
  #muse(who) {
    this.#ui.musing = h('li', { className: `${['wick', 'cinder'][who]} musing` }, h('b', NAMES[who]), h('span', 'thinking'));
    this.#ui.talk.append(this.#ui.musing);
    this.#down();
  }
  /** The words, as they are written. */
  #hear(words) {
    const m = this.#ui.musing;
    if (!m) return;
    m.dataset.says = 1;
    m.lastChild.textContent = clean(words);
    this.#down();
  }
  #down() { const l = this.#ui.talk; while (l.children.length > 60) l.firstChild.remove(); l.scrollTop = l.scrollHeight; }
  /** What one of them has done, and where. */
  #deed(who, text, at) {
    this.#ui.talk.append(h('li.deed', { className: `deed ${['wick', 'cinder'][who]}` }, at ? h('button', { title: 'Go there', onclick: () => this.#go(...at) }, text) : text));
    this.#down();
  }
  /** `from` is how a line came from the model; without it, it is from the script, and says so. */
  #add(who, text, from) {
    if (!text) return;
    this.#talk.push({ who, text });
    this.#talk = this.#talk.slice(-40);
    const list = this.#ui.talk;
    list.append(h('li', { className: ['wick', 'cinder', 'you'][who] }, who < 2 && h('b', NAMES[who], h('small', from ?? 'script')), h('span', text)));
    this.#down();
  }
  #draw() {
    const s = this.#stats();
    if (!s) return;
    const u = this.#ui;
    const here = s.others.map((o) => o.here);
    if (!here[this.#who] && here[1 - this.#who]) this.#who = 1 - this.#who;
    const who = this.#who;
    const any = here[0] || here[1];
    u.company.forEach((b, i) => b.setAttribute('aria-pressed', i === here[0] + 2 * here[1]));
    u.none.hidden = any;
    u.some.hidden = !any;
    u.faces.forEach((b, i) => {
      b.hidden = !here[i];
      b.setAttribute('aria-pressed', i === who);
      const o = s.others[i];
      u[`purse${i}`].textContent = o.peace ? 'At peace with you' : `${short(Math.floor(o.flux))} Flux`;
    });
    const want = `${who} ${here}`;
    if (u.quick.dataset.of !== want) {
      u.quick.dataset.of = want;
      u.quick.replaceChildren(...(who === WICK
        ? [h('button.chip', { onclick: () => { if (this.#free()) this.#chat('What should I do?'); } }, 'What should I do?'), h('button.chip', { onclick: () => this.#help() }, 'Help me now')]
        : [u.peace = h('button.chip', { onclick: () => this.#offer() }, 'Offer 100 Flux for peace')]));
      u.input.placeholder = who === WICK ? 'Ask Wick: cool the planet, plant trees' : 'Say something to Cinder';
    }
    if (u.peace) u.peace.disabled = s.flux < 100 || s.others[CINDER].peace > 0;
    const held = this.#busy && !this.#own;
    u.say.lastChild.disabled = !!held;
    u.say.lastChild.textContent = held ? 'Thinking' : 'Say';
  }
  /** The first thing said by a mind that has just woken, which is also the proof that it has. */
  async #greet() {
    const s = this.#stats();
    const who = this.#who;
    if (!s?.others[who].here || this.#busy) return;
    const r = await this.#think(who, `${facts(s, this.#cat, who, this.#news)}\n\nYou have just woken up here. Greet the player, and say one thing you notice about this planet.`, {});
    if (r) this.#add(who, clean(r.say), r.from);
  }
  /** Put a few questions to the model whose answers can be checked, and write down all there is to know about it, for the player to
      pass on if they like. Nothing is done to the planet and nothing is sent anywhere. */
  async #examine() {
    if (this.#testing) return;
    this.#testing = true;
    const t = this.tongue;
    const u = this.#ui;
    const s = this.#stats();
    const before = [...t.past];
    const rows = [];
    const list = h('ul');
    const show = (ok, name, more) => { rows.push(`${ok ? 'PASS' : 'FAIL'}  ${name}${more ? `\n${more}` : ''}`); list.append(h('li', `${ok ? '✓' : '✗'} ${name}`)); };
    u.exam.replaceChildren(h('b', `Testing ${MODEL}`), list);
    try {
      await t.check();
      show(t.state === 'awake', `The browser says: ${t.said}`);
      const trees = toWick(s, this.#cat, 'Please plant some trees.');
      const hello = toWick(s, this.#cat, 'Good morning, Wick.');
      const rain = toWick(s, this.#cat, 'What makes it rain?');
      const dare = toCinder({ ...s, others: s.others.map((o) => ({ ...o, flux: 100, peace: 0 })) }, this.#cat, 'I dare you to do your worst!');
      for (const [name, who, q, fits] of [
        ['Wick returns a greeting', WICK, hello, (r) => r.do === 'nothing'],
        ['Wick answers a question', WICK, rain, (r) => /rain|water|cloud|vapou?r|evaporat/i.test(r.say)],
        ['Wick takes an order', WICK, trees, (r) => r.do === trees.order.label && /tree|forest|plant|wood|grove|seed/i.test(r.say)],
        ['Cinder takes a dare', CINDER, dare, (r) => dare.may.some((m) => m.label === r.do)],
      ]) {
        if (t.state !== 'awake') break;
        const r = await t.ask(NATURES[who], q.text, { type: 'object', properties: { ...q.more, say: { type: 'string' } }, required: [...Object.keys(q.more), 'say'], additionalProperties: false });
        const p = t.past.at(-1);
        show(!!r && !!clean(r.say) && fits(r), `${name}, ${p.seconds.toFixed(1)} s`, r ? JSON.stringify(r) : `${p.trouble} ${p.answered}`);
      }
    } catch (e) { show(false, `The test itself failed: ${e}`); }
    const text = [
      `Tellurion, a test of ${MODEL}`, navigator.userAgent,
      `Model: ${t.said}, ${t.state}. Answers: ${t.answers}. Memory: ${navigator.deviceMemory ?? '?'} GB. Trouble: ${t.trouble || 'none'}`,
      '', ...rows, before.length ? '\nBefore the test, oldest first:' : '', ...before.map(written),
    ].join('\n');
    const pre = h('pre', text);
    const copy = h('button', { onclick: async () => {
      try { await navigator.clipboard.writeText(text); copy.textContent = 'Copied'; } catch { getSelection().selectAllChildren(pre); copy.textContent = 'Selected: now press copy'; }
    } }, 'Copy the report');
    u.exam.append(h('p.dim', 'The report holds your browser’s version and your last few questions. It goes nowhere unless you paste it somewhere.'),
      h('div.chips', copy, h('button', { onclick: () => u.exam.replaceChildren() }, 'Close')), h('details', h('summary', 'Read the report'), pre));
    this.#testing = false;
    this.#status();
  }
  #status() {
    const u = this.#ui;
    if (!u.status) return;
    const t = this.tongue;
    const wake = (label) => h('button', { onclick: async () => { if (await t.wake(NATURES[this.#who])) this.#greet(); } }, label);
    const test = (label) => h('button', { onclick: () => this.#examine() }, label);
    const open = !!u.status.querySelector('details')?.open;
    const again = h('button', { onclick: () => t.check() }, 'Look again');
    const lead = (cls, text) => h('p', { className: `lamp ${cls}` }, text);
    u.status.replaceChildren(...{
      none: () => (t.said === 'missing' || !t.said
        ? [lead('out', 'No language model: this browser does not offer one'), h('p.dim', 'They follow simple rules and speak from a short script. Chrome 148 or later on a desktop computer can offer Gemini Nano, and then they think and talk for themselves.'), again, test('Write a report')]
        : [lead('out', 'No language model: the browser says this computer cannot run it'), h('p.dim', `It answered “${t.said}”. Chrome wants 22 GB of free disk space, and more than 4 GB of graphics memory or 16 GB of memory. The page chrome://on-device-internals says what is missing. Until then they speak from a short script.`), again, test('Write a report')]),
      asleep: () => [lead('low', `${MODEL} is not here yet`), h('p.dim', 'They speak from a short script for now. This browser can fetch the model so that they can think and talk for themselves. It is a large download, once, and Chrome wants 22 GB of free disk space for it.'), wake('Give them minds')],
      waking: () => [lead('low', t.progress > 0 && t.progress < 1 ? `Fetching ${MODEL}: ${Math.round(t.progress * 100)}%` : `Waking ${MODEL}`), h('p.dim', 'This can take a while. You can go on playing.')],
      tired: () => [lead('out', `${MODEL} stopped answering`), h('p.dim', `They are back to the script. The browser said: ${t.trouble}`), wake('Try again'), test('Write a report')],
      awake: () => [lead('lit', t.answers ? `${MODEL} is running here: ${t.answers} ${t.answers > 1 ? 'answers' : 'answer'}, the last in ${t.seconds.toFixed(1)} s` : `${MODEL} is ready, and has not been asked anything yet`),
        t.trouble && h('p.dim', `The last question got no answer. ${t.trouble}`),
        h('details', { open }, h('summary', 'See for yourself'),
          h('p.dim', 'Each line says whether the model or the script wrote it. What you write stays on this computer. The model can get things wrong, so trust the Report for facts.'),
          test(`Test ${MODEL}`),
          t.past.length > 0 && h('p.dim', 'The last question and its answer, word for word:'),
          t.past.length > 0 && h('pre', written(t.past.at(-1))))].filter(Boolean),
    }[t.state]());
    this.#draw();
  }
}
