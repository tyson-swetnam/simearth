// Wick and Cinder on the page: when each takes a turn, and the panel in which the player talks to them.
import { art } from './art.js';
import { h, short } from './dom.js';
import { CINDER, NAMES, NATURES, PEACE_NO, PEACE_YES, TAUNTS, WICK, advice, asked, dared, deeds, facts, line, lost, moves, pick } from './minds.js';
import { MODEL, Tongue } from './tongue.js';

export const COMPANY = [['Nobody', 'you are alone with it'], ['Wick', 'a friend who lends a hand'], ['Cinder', 'a rival who stirs up trouble'], ['Both', 'and they do not get on']];
const PAYS = /peace|truce|flux|pay|offer|deal|stop/i;
const FACES = ['play.wick', 'play.cinder'];
const clean = (say) => String(say ?? '').replace(/\s+/g, ' ').trim().slice(0, 240);
/** A model needs time to think and may share the graphics card with the planet, so turns are not taken more often than this. */
const REST = 12000;

export class Voices {
  tongue = new Tongue(() => this.#status());
  #cat; #send; #stats;
  #next = [0, 0];
  #sulk = 0;
  #busy = 0; // since when somebody has been thinking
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
    u.say = h('form.say', { onsubmit: (e) => { e.preventDefault(); const t = clean(u.input.value); if (t && !this.#busy) { u.input.value = ''; this.#chat(t); } } }, u.input, h('button.primary', 'Say'));
    u.none = h('p.dim', 'Nobody else is here. Ask someone in: Wick helps, with Flux of its own, and does what you ask. Cinder has a purse too, and spends it against you.');
    u.some = h('div.with', h('div.faces', u.faces), u.talk, u.quick, u.say);
    this.root = h('div.voices', h('h3', 'Company'), h('div.chips', u.company), u.none, u.some, u.status);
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
    if (this.#busy) { if (this.#ui.musing) this.#ui.musing.lastChild.textContent = `thinking, ${Math.round((performance.now() - this.#busy) / 1000)} s`; return; }
    const wick = s.others[WICK];
    if (this.#owed && wick.here && !wick.wait && wick.flux >= this.#owed.cost) { const m = this.#owed; this.#owed = null; this.#do(WICK, m, 'As promised.'); return; }
    if (!playing) return;
    if (this.tongue.state === 'awake' && performance.now() - this.#at < REST) return;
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
      const r = await this.#think(who, `${facts(s, this.#cat, who, this.#news)}\n\nIt is your turn. Choose one move from the list, and say something as you make it.\nMoves:\n${options.map((m) => `- ${m.label}`).join('\n')}`,
        { move: { type: 'string', enum: options.map((m) => m.label) } });
      const chosen = r && options.find((m) => m.label === r.move);
      if (chosen) [move, say, from] = [chosen, clean(r.say) || line(who, chosen, Math.random()), r.from];
    }
    if (!move.key && !move.stir && !move.label.startsWith('give')) return;
    // The planet did not wait while they thought. If the moment has passed, the next best thing.
    const now = moves(this.#stats(), this.#cat, who);
    if (!now.some((m) => m.label === move.label)) { move = pick(now, Math.random()); [say, from] = [line(who, move, Math.random()), null]; }
    this.#do(who, move, say, from);
  }
  /** Ask the model. The answer says how it came about, for the player to see. */
  async #think(who, text, more) {
    this.#busy = performance.now();
    this.#muse(who);
    this.#draw();
    try {
      const r = await this.tongue.ask(NATURES[who], text, { type: 'object', properties: { say: { type: 'string' }, ...more }, required: ['say', ...Object.keys(more)], additionalProperties: false });
      return r && { ...r, from: `${MODEL}, ${this.tongue.seconds.toFixed(1)} s` };
    } finally {
      this.#busy = 0;
      this.#at = performance.now();
      this.#ui.musing?.remove();
      this.#ui.musing = null;
      this.#status();
    }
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

  async #chat(text) {
    const who = this.#who;
    this.#add(2, text);
    const s = this.#stats();
    const before = this.#talk.slice(-7, -1).filter((t) => t.who === 2 || t.who === who).map((t) => `${t.who === 2 ? 'Player' : NAMES[who]}: ${t.text}`).join('\n');
    const told = `${facts(s, this.#cat, who, this.#news)}\n${before ? `\nSo far:\n${before}\n` : ''}\nThe player says: "${text}"\n\nAnswer the player.`;
    const live = this.tongue.state === 'awake';
    if (who === WICK) {
      const may = deeds(s, this.#cat);
      const order = asked(text, may);
      const r = live && await this.#think(who, `${told} What helps now, according to someone who knows: ${advice(s, this.#cat)}\nIf the player asks you to do something on this list, choose it in "do" and say that you are doing it. Otherwise choose "nothing".\n${may.map((m) => `- ${m.label}`).join('\n')}\n- nothing`,
        { do: { type: 'string', enum: [...may.map((m) => m.label), 'nothing'] } });
      // Plain words are taken at their word, whatever a small model made of them.
      const move = order ?? (r && !/\?\s*$/.test(text) ? may.find((m) => m.label === r.do) : null);
      const say = clean(r?.say) || (move ? line(WICK, move, Math.random()) : advice(s, this.#cat));
      if (move) { this.#promise(move, say, r?.from); return; }
      this.#add(who, say, r?.from);
      if (lost(text)) this.#clue(!!r);
    } else {
      const open = s.flux >= 100 && !s.others[CINDER].peace;
      const options = s.others[CINDER].peace ? [] : moves(s, this.#cat, CINDER).filter((m) => m.key || m.stir);
      const r = live && await this.#think(who, `${told}${open ? ' Set "peace" to true only if the player offers you Flux for peace and you are in a mood to take it. You are hard to please.' : ' You cannot make peace now. Set "peace" to false.'}\nIf the player provokes you, you may answer with a move from this list in "do". Otherwise choose "nothing".\n${options.map((m) => `- ${m.label}`).join('\n')}\n- nothing`, { peace: { type: 'boolean' }, do: { type: 'string', enum: [...options.map((m) => m.label), 'nothing'] } });
      const pay = PAYS.test(text);
      const say = clean(r?.say) || (pay && open ? PEACE_NO : TAUNTS[Math.floor(Math.random() * TAUNTS.length)]);
      const move = pay ? null : options.find((m) => m.label === r?.do) ?? (dared(text) && options.length ? pick(options, Math.random()) : null);
      if (move) { this.#do(CINDER, move, say, r?.from); return; }
      this.#add(who, say, r?.from);
      // Only words about peace can bring it, whatever the model thinks it heard.
      if (r?.peace === true && open && pay) this.#send({ t: 'peace' });
    }
  }
  /** Wick does it now if it can; if not, as soon as it can, unless the player would rather pay. */
  #promise(move, say, from) {
    const o = this.#stats().others[WICK];
    const cost = move.cost ?? 0;
    if (!move.key && o.flux < 40) { this.#add(WICK, 'I have hardly any left myself. Ask me again in a while.'); return; }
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
    const s = this.#stats();
    this.#add(2, 'A hundred Flux, and you leave us in peace for a while.');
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
      const arg = c.tool === 'seed' ? this.#cat.clades.findIndex((k) => k.name === 'Siphonids') : 0;
      does(`${t.label} with ${t.cost} of my Flux`, () => { this.#send({ t: 'apply', tool: this.#tool(c.tool), lon: c.lon, lat: c.lat, radius: 0.12, arg }); this.#go(c.lon, c.lat); });
    }
    act.append(h('button.chip', { onclick: () => this.#read() }, 'Read the whole guide'));
    card.append(act);
    this.#ui.talk.append(card);
    this.#down();
    return true;
  }
  #help() {
    const s = this.#stats();
    this.#add(2, 'Help me now.');
    if (s.clue && !s.trials.kind) { this.#add(WICK, s.clue.say); this.#clue(false); return; }
    // What the trouble needs, whether or not there is enough saved for it yet.
    const rich = { ...s, others: s.others.map((o) => ({ ...o, flux: 500 })) };
    const best = moves(rich, this.#cat, WICK).filter((m) => m.key || m.label.startsWith('give')).sort((a, b) => b.weight - a.weight)[0];
    this.#promise({ ...best, cost: best.key ? this.#cat.tools[this.#tool(best.key)].cost : 0 }, line(WICK, best, Math.random()));
  }

  // ---------- drawing ----------
  #muse(who) {
    this.#ui.musing = h('li', { className: `${['wick', 'cinder'][who]} musing` }, h('b', NAMES[who]), h('span', 'thinking'));
    this.#ui.talk.append(this.#ui.musing);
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
        ? [h('button.chip', { onclick: () => { if (!this.#busy) this.#chat('What should I do?'); } }, 'What should I do?'), h('button.chip', { onclick: () => this.#help() }, 'Help me now')]
        : [u.peace = h('button.chip', { onclick: () => this.#offer() }, 'Offer 100 Flux for peace')]));
      u.input.placeholder = who === WICK ? 'Ask Wick: cool the planet, plant trees' : 'Say something to Cinder';
    }
    if (u.peace) u.peace.disabled = s.flux < 100 || s.others[CINDER].peace > 0;
    u.say.lastChild.disabled = !!this.#busy;
    u.say.lastChild.textContent = this.#busy ? 'Thinking' : 'Say';
  }
  /** The first thing said by a mind that has just woken, which is also the proof that it has. */
  async #greet() {
    const s = this.#stats();
    const who = this.#who;
    if (!s?.others[who].here || this.#busy) return;
    const r = await this.#think(who, `${facts(s, this.#cat, who, this.#news)}\n\nYou have just woken up here. Greet the player, and say one thing you notice about this planet.`, {});
    if (r) this.#add(who, clean(r.say), r.from);
  }
  #status() {
    const u = this.#ui;
    if (!u.status) return;
    const t = this.tongue;
    const wake = (label) => h('button', { onclick: async () => { if (await t.wake(NATURES[this.#who])) this.#greet(); } }, label);
    const again = h('button', { onclick: () => t.check() }, 'Look again');
    const lead = (cls, text) => h('p', { className: `lamp ${cls}` }, text);
    u.status.replaceChildren(...{
      none: () => (t.said === 'missing' || !t.said
        ? [lead('out', 'No language model: this browser does not offer one'), h('p.dim', 'They follow simple rules and speak from a short script. Chrome 148 or later on a desktop computer can offer Gemini Nano, and then they think and talk for themselves.'), again]
        : [lead('out', 'No language model: the browser says this computer cannot run it'), h('p.dim', `It answered “${t.said}”. Chrome wants 22 GB of free disk space, and more than 4 GB of graphics memory or 16 GB of memory. The page chrome://on-device-internals says what is missing. Until then they speak from a short script.`), again]),
      asleep: () => [lead('low', `${MODEL} is not here yet`), h('p.dim', 'They speak from a short script for now. This browser can fetch the model so that they can think and talk for themselves. It is a large download, once, and Chrome wants 22 GB of free disk space for it.'), wake('Give them minds')],
      waking: () => [lead('low', t.progress > 0 && t.progress < 1 ? `Fetching ${MODEL}: ${Math.round(t.progress * 100)}%` : `Waking ${MODEL}`), h('p.dim', 'This can take a while. You can go on playing.')],
      tired: () => [lead('out', `${MODEL} stopped answering`), h('p.dim', `They are back to the script. The browser said: ${t.trouble}`), wake('Try again')],
      awake: () => [lead('lit', t.answers ? `${MODEL} is running here: ${t.answers} ${t.answers > 1 ? 'answers' : 'answer'}, the last in ${t.seconds.toFixed(1)} s` : `${MODEL} is ready, and has not been asked anything yet`),
        t.trouble && h('p.dim', `The last question got no answer. ${t.trouble}`),
        h('p.dim', 'Each line says whether the model or the script wrote it. What you write stays on this computer. The model can get things wrong, so trust the Report for facts.'),
        t.last && h('details', h('summary', 'The last question and its answer, word for word'), h('pre', `${t.last.asked}\n\n→ ${t.last.answered}`))].filter(Boolean),
    }[t.state]());
    this.#draw();
  }
}
