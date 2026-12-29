// Wick and Cinder on the page: when each takes a turn, and the panel in which the player talks to them.
import { art } from './art.js';
import { h, short } from './dom.js';
import { CINDER, NAMES, NATURES, PEACE_NO, PEACE_YES, TAUNTS, WICK, advice, facts, line, moves, pick } from './minds.js';
import { Tongue } from './tongue.js';

export const COMPANY = [['Nobody', 'you are alone with it'], ['Wick', 'a friend who lends a hand'], ['Cinder', 'a rival who stirs up trouble'], ['Both', 'and they do not get on']];
const FACES = ['play.wick', 'play.cinder'];
const clean = (say) => String(say ?? '').replace(/\s+/g, ' ').trim().slice(0, 240);
/** A model needs time to think and may share the graphics card with the planet, so turns are not taken more often than this. */
const REST = 12000;

export class Voices {
  tongue = new Tongue(() => this.#status());
  #cat; #send; #stats;
  #next = [0, 0];
  #sulk = 0;
  #busy = false;
  #at = -REST;
  #who = WICK;
  #talk = []; // { who, text }, who 2 being the player
  #news = [];
  #tick = -1;
  #ui = {};

  constructor(cat, stats, send, choose) {
    [this.#cat, this.#stats, this.#send] = [cat, stats, send];
    const u = this.#ui;
    u.company = COMPANY.map(([n, says], i) => h('button.chip', { title: says, onclick: () => choose(i) }, n));
    u.status = h('div.tongue');
    u.faces = NAMES.map((n, i) => h('button.face', { onclick: () => { this.#who = i; this.#draw(); } }, art(FACES[i]), h('b', n), u[`purse${i}`] = h('small')));
    u.talk = h('ol.talk', { 'aria-live': 'polite' });
    u.quick = h('div.chips');
    u.input = h('input', { type: 'text', maxLength: 240, 'aria-label': 'Say something' });
    u.say = h('form.say', { onsubmit: (e) => { e.preventDefault(); const t = clean(u.input.value); if (t && !this.#busy) { u.input.value = ''; this.#chat(t); } } }, u.input, h('button.primary', 'Say'));
    u.none = h('p.dim', 'Nobody else is here. Ask someone in: Wick helps, with a small purse of Flux of its own. Cinder has one too, and spends it against you.');
    u.some = h('div.with', h('div.faces', u.faces), u.talk, u.quick, u.say);
    this.root = h('div.voices', h('h3', 'Company'), h('div.chips', u.company), u.none, u.some, u.status);
    this.tongue.check();
  }
  /** Another world: what was said about the last one does not matter here. */
  forget() {
    [this.#talk, this.#news, this.#next, this.#sulk, this.#tick] = [[], [], [0, 0], 0, -1];
    this.#ui.talk.replaceChildren();
  }
  heard(events) { for (const e of events) if (e.level >= 2) this.#news.push(e.text); this.#news = this.#news.slice(-6); }

  /** Called a few times a second while there is a world. */
  update(playing) {
    const s = this.#stats();
    if (s.tick < this.#tick) this.forget();
    if (this.#tick < 0) this.#next = [s.tick + 40, s.tick + 70];
    this.#tick = s.tick;
    this.#draw();
    if (!playing || this.#busy) return;
    if (this.tongue.state === 'awake' && performance.now() - this.#at < REST) return;
    const who = [CINDER, WICK].find((i) => { const o = s.others[i]; return o.here && !o.wait && !o.peace && s.tick >= this.#next[i]; });
    if (who !== undefined) this.#turn(who);
  }

  async #turn(who) {
    const s = this.#stats();
    this.#next[who] = s.tick + (who === WICK ? (s.trials.kind ? 35 : 110) : 80 + 70 * Math.random());
    const options = moves(s, this.#cat, who);
    if (options.length < 2) return;
    let move = pick(options, Math.random());
    let say = line(who, move, Math.random());
    if (this.tongue.state === 'awake') {
      const r = await this.#think(who, `${facts(s, this.#cat, who, this.#news)}\n\nIt is your turn. Choose one move from the list, and say something as you make it.\nMoves:\n${options.map((m) => `- ${m.label}`).join('\n')}`,
        { move: { type: 'string', enum: options.map((m) => m.label) } });
      const chosen = r && options.find((m) => m.label === r.move);
      if (chosen) [move, say] = [chosen, clean(r.say) || line(who, chosen, Math.random())];
    }
    this.#do(who, move, say);
  }
  async #think(who, text, more) {
    this.#busy = true;
    this.#draw();
    try {
      return await this.tongue.ask(NATURES[who], text, { type: 'object', properties: { say: { type: 'string' }, ...more }, required: ['say', ...Object.keys(more)], additionalProperties: false });
    } finally {
      this.#busy = false;
      this.#at = performance.now();
      this.#draw();
    }
  }
  /** Carry a move out, if it can still be done: the planet did not wait while they thought. */
  #do(who, move, say) {
    const s = this.#stats();
    const o = s.others[who];
    if (!o.here || o.wait || (who === CINDER && o.peace)) return false;
    if (move.stir) {
      if (!moves(s, this.#cat, who).some((m) => m.label === move.label)) return false;
      this.#send({ t: 'other', who, stir: true, say });
      return true;
    }
    if (!move.key) {
      if (!move.label.startsWith('give')) return false;
      this.#send({ t: 'share' });
      this.#add(who, say);
      return true;
    }
    if (!moves(s, this.#cat, who).some((m) => m.label === move.label)) return false;
    this.#send({ t: 'other', who, tool: this.#cat.tools.findIndex((t) => t.key === move.key), lon: move.lon, lat: move.lat, say });
    return true;
  }
  /** The simulation has done it. */
  acted(who, say) { this.#add(who, say); }

  async #chat(text) {
    const who = this.#who;
    this.#add(2, text);
    const s = this.#stats();
    const before = this.#talk.slice(-7, -1).filter((t) => t.who === 2 || t.who === who).map((t) => `${t.who === 2 ? 'Player' : NAMES[who]}: ${t.text}`).join('\n');
    const told = `${facts(s, this.#cat, who, this.#news)}\n${before ? `\nSo far:\n${before}\n` : ''}\nThe player says: "${text}"\n\nAnswer the player.`;
    if (who === WICK) {
      const options = moves(s, this.#cat, WICK).filter((m) => m.key || m.label.startsWith('give'));
      const may = s.others[WICK].wait ? [] : options;
      const r = await this.#think(who, `${told} What helps now, according to someone who knows: ${advice(s, this.#cat)}\nIf the player asks you to do something on this list, choose it; otherwise choose "nothing".\n${may.map((m) => `- ${m.label}`).join('\n')}\n- nothing`,
        { do: { type: 'string', enum: [...may.map((m) => m.label), 'nothing'] } });
      const move = r && may.find((m) => m.label === r.do);
      const say = clean(r?.say) || advice(s, this.#cat);
      if (!move || !this.#do(who, move, say)) this.#add(who, say);
    } else {
      const open = s.flux >= 100 && !s.others[CINDER].peace;
      const r = await this.#think(who, `${told}${open ? ' Set "peace" to true only if the player offers you Flux for peace and you are in a mood to take it. You are hard to please.' : ' You cannot make peace now. Set "peace" to false.'}`, { peace: { type: 'boolean' } });
      this.#add(who, clean(r?.say) || TAUNTS[Math.floor(Math.random() * TAUNTS.length)]);
      // Only words about peace can bring it, whatever the model thinks it heard.
      if (r?.peace === true && open && /peace|truce|flux|pay|offer|deal|stop/i.test(text)) this.#send({ t: 'peace' });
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
  #help() {
    const s = this.#stats();
    const best = moves(s, this.#cat, WICK).filter((m) => m.key || m.label.startsWith('give')).sort((a, b) => b.weight - a.weight)[0];
    this.#add(2, 'Help me now.');
    if (!best || s.others[WICK].wait || !this.#do(WICK, best, line(WICK, best, Math.random()))) this.#add(WICK, s.others[WICK].wait ? 'Give me a moment. I have only just done something.' : 'I have not the Flux for anything useful yet.');
  }

  // ---------- drawing ----------
  #add(who, text) {
    if (!text) return;
    this.#talk.push({ who, text });
    this.#talk = this.#talk.slice(-40);
    const list = this.#ui.talk;
    list.append(h('li', { className: ['wick', 'cinder', 'you'][who] }, who < 2 && h('b', NAMES[who]), h('span', text)));
    while (list.children.length > 40) list.firstChild.remove();
    list.scrollTop = list.scrollHeight;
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
        ? [h('button.chip', { onclick: () => { this.#add(2, 'What should I do?'); this.#add(WICK, advice(this.#stats(), this.#cat)); } }, 'What should I do?'), h('button.chip', { onclick: () => this.#help() }, 'Help me now')]
        : [u.peace = h('button.chip', { onclick: () => this.#offer() }, 'Offer 100 Flux for peace')]));
      u.input.placeholder = `Say something to ${NAMES[who]}`;
    }
    if (u.peace) u.peace.disabled = s.flux < 100 || s.others[CINDER].peace > 0;
    u.say.hidden = this.tongue.state !== 'awake';
    u.say.lastChild.disabled = this.#busy;
    u.say.lastChild.textContent = this.#busy ? 'Thinking' : 'Say';
  }
  #status() {
    const u = this.#ui;
    if (!u.status) return;
    const t = this.tongue;
    u.status.replaceChildren(...{
      none: () => [h('p.dim', 'They follow simple rules and speak from a short script, because this browser has no language model of its own. Chrome 148 or later has one on many desktop computers, and with it they think and talk for themselves.')],
      asleep: () => [h('p.dim', 'They speak from a short script for now. This browser can fetch a language model of its own (Gemini Nano, in Chrome) so that they can think and talk for themselves. It is a large download, once, and Chrome wants 22 GB of free disk space for it.'), h('button', { onclick: () => t.wake(NATURES[this.#who]) }, 'Give them minds')],
      waking: () => [h('p.dim', t.progress > 0 && t.progress < 1 ? `Fetching the model: ${Math.round(t.progress * 100)}%. You can go on playing.` : 'Waking the model. This can take a while.')],
      awake: () => [h('p.dim', 'Their words come from the language model inside this browser. What you write stays on this computer. They can get things wrong, so trust the Report for facts.')],
    }[t.state]());
    this.#draw();
  }
}
