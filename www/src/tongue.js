// The language model that some browsers carry inside them (Gemini Nano in Chrome), through the Prompt API. It runs on this
// computer: nothing said to it is sent anywhere. Many browsers have none, and the game must do without it at any moment.
const WANTS = { expectedInputs: [{ type: 'text', languages: ['en'] }], expectedOutputs: [{ type: 'text', languages: ['en'] }] };
const PATIENCE = 60000;
const FIRST = 150000; // the first answer has to wait for the model to be read from the disk
/** Some steps cannot be called off, and a browser that never answers must not leave the player waiting for ever. */
const within = (promise, signal) => new Promise((ok, no) => {
  if (signal.aborted) { no(signal.reason); return; }
  signal.addEventListener('abort', () => no(signal.reason), { once: true });
  promise.then(ok, no);
});
/** The words in "say" so far, from an answer that is still being written. */
export function sofar(raw) {
  const m = raw.match(/"say"\s*:\s*"((?:[^"\\]|\\.)*)/s);
  if (!m) return '';
  try { return JSON.parse(`"${m[1].replace(/\\u[0-9a-f]{0,3}$/i, '').replace(/[\n\r\t]/g, ' ')}"`); } catch { return ''; }
}
/** What to call it. Edge has the same door with another model behind it. */
export const MODEL = /Edg\//.test(navigator.userAgent) ? 'Edge’s own model' : 'Gemini Nano';

export class Tongue {
  /** none: no model here. asleep: the browser could fetch one, if asked by a click. waking, awake. tired: it was awake, and stopped answering. */
  state = 'none';
  progress = 0;
  /** For the player to see for themselves: what the browser said, how many answers there have been, and the last of them. */
  said = '';
  trouble = '';
  answers = 0;
  seconds = 0;
  /** The last few questions, newest last: { asked, answered, seconds, trouble }. */
  past = [];
  #change;
  #minds = new Map(); // a session for each nature, never spoken to: every question goes to a copy
  #last = Promise.resolve();
  #misses = 0;
  #warmed = new Set(); // tried once each: a browser that will not is not to be pestered
  constructor(change = () => {}) { this.#change = change; }
  #be(state) { this.state = state; this.#change(); }

  async check() {
    if (this.state === 'waking') return;
    try {
      const a = 'LanguageModel' in globalThis ? await LanguageModel.availability(WANTS) : 'unavailable';
      this.said = 'LanguageModel' in globalThis ? a : 'missing';
      // One that is talking to us is here, whatever the browser says about fetching it.
      this.#be(a === 'available' || (this.state === 'awake' && this.answers) ? 'awake' : a === 'downloadable' || a === 'downloading' ? 'asleep' : 'none');
    } catch (e) { this.said = String(e); this.#be('none'); }
  }
  /** Fetch the model if need be. Has to be called from a click, or the browser may refuse. */
  async wake(nature) {
    this.progress = 0;
    this.#misses = 0;
    this.#be('waking');
    try {
      await this.#mind(nature);
      this.#be('awake');
      return true;
    } catch (e) {
      console.warn('The language model would not start.', e);
      this.trouble = `${e.name}: ${e.message}`;
      this.#be('tired');
      return false;
    }
  }
  #mind(nature) {
    if (!this.#minds.has(nature)) {
      const made = LanguageModel.create({
        ...WANTS,
        initialPrompts: [{ role: 'system', content: nature }],
        monitor: (m) => m.addEventListener('downloadprogress', (e) => { this.progress = e.total > 1 ? e.loaded / e.total : e.loaded; this.#change(); }),
      });
      this.#minds.set(nature, made);
      made.catch(() => this.#minds.delete(nature));
    }
    return this.#minds.get(nature);
  }
  /** One question at a time. Answers an object of the shape asked for, or null if the model cannot or will not.
      `hear` is given the words as they come, and `off` calls the question off, which is not the model's fault. */
  ask(nature, text, shape, hear, off) {
    const answer = this.#last.then(async () => {
      if (this.state !== 'awake' || off?.aborted) return null;
      let copy;
      let raw = '';
      const late = AbortSignal.timeout(this.answers ? PATIENCE : FIRST);
      const signal = off ? AbortSignal.any([late, off]) : late;
      const noted = (trouble) => { this.past = [...this.past, { asked: text, answered: raw, seconds: (performance.now() - from) / 1000, trouble }].slice(-6); };
      const from = performance.now();
      try {
        const mind = await within(this.#mind(nature), signal);
        const made = mind.clone({ signal });
        copy = await within(made, signal).catch((e) => { made.then((c) => c.destroy()).catch(() => {}); throw e; });
        const how = { responseConstraint: shape, signal };
        if (copy.promptStreaming) {
          const words = copy.promptStreaming(text, how).getReader();
          for (;;) {
            const { done, value } = await within(words.read(), signal);
            if (done) break;
            raw += value;
            hear?.(sofar(raw));
          }
        } else raw = await within(copy.prompt(text, how), signal);
        // Some wrap what they were asked for in other words.
        const said = JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1));
        this.seconds = (performance.now() - from) / 1000;
        noted('');
        this.answers++;
        this.trouble = '';
        this.#misses = 0;
        return said && typeof said === 'object' ? said : null;
      } catch (e) {
        if (off?.aborted) return null;
        console.warn('The language model did not answer.', e);
        // Three in a row, and the script takes over until someone wakes it again.
        this.trouble = `${e.name}: ${e.message}`;
        noted(this.trouble);
        // Whatever went wrong may have been the session, so the next question gets a new one.
        if (!(e instanceof SyntaxError)) { this.#minds.get(nature)?.then((m) => m.destroy()).catch(() => {}); this.#minds.delete(nature); }
        if (++this.#misses >= 3) { this.rest(); this.#be('tired'); } else this.#change();
        return null;
      } finally { copy?.destroy?.(); }
    });
    this.#last = answer;
    return answer;
  }
  /** Have it ready before it is needed. */
  warm(nature) { if (this.state === 'awake' && !this.#warmed.has(nature)) { this.#warmed.add(nature); this.#mind(nature).catch(() => {}); } }
  /** Give the memory back. */
  rest() {
    for (const m of this.#minds.values()) m.then((s) => s.destroy()).catch(() => {});
    this.#minds.clear();
    this.#warmed.clear();
  }
}
