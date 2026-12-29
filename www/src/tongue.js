// The language model that some browsers carry inside them (Gemini Nano in Chrome), through the Prompt API. It runs on this
// computer: nothing said to it is sent anywhere. Many browsers have none, and the game must do without it at any moment.
const WANTS = { expectedInputs: [{ type: 'text', languages: ['en'] }], expectedOutputs: [{ type: 'text', languages: ['en'] }] };
const PATIENCE = 60000;
const FIRST = 150000; // the first answer has to wait for the model to be read from the disk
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
  last = null;
  #change;
  #minds = new Map(); // a session for each nature, never spoken to: every question goes to a copy
  #last = Promise.resolve();
  #misses = 0;
  constructor(change = () => {}) { this.#change = change; }
  #be(state) { this.state = state; this.#change(); }

  async check() {
    try {
      const a = 'LanguageModel' in globalThis ? await LanguageModel.availability(WANTS) : 'unavailable';
      this.said = 'LanguageModel' in globalThis ? a : 'missing';
      this.#be(a === 'available' ? 'awake' : a === 'downloadable' || a === 'downloading' ? 'asleep' : 'none');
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
  /** One question at a time. Answers an object of the shape asked for, or null if the model cannot or will not. */
  ask(nature, text, shape) {
    const answer = this.#last.then(async () => {
      if (this.state !== 'awake') return null;
      let copy;
      const from = performance.now();
      try {
        copy = await (await this.#mind(nature)).clone();
        const raw = await copy.prompt(text, { responseConstraint: shape, signal: AbortSignal.timeout(this.answers ? PATIENCE : FIRST) });
        this.seconds = (performance.now() - from) / 1000;
        this.last = { asked: text, answered: raw };
        // Some wrap what they were asked for in other words.
        const said = JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1));
        this.answers++;
        this.trouble = '';
        this.#misses = 0;
        return said && typeof said === 'object' ? said : null;
      } catch (e) {
        console.warn('The language model did not answer.', e);
        // Three in a row, and the script takes over until someone wakes it again.
        this.trouble = `${e.name}: ${e.message}`;
        if (++this.#misses >= 3) { this.rest(); this.#be('tired'); } else this.#change();
        return null;
      } finally { copy?.destroy(); }
    });
    this.#last = answer;
    return answer;
  }
  /** Have it ready before it is needed. */
  warm(nature) { if (this.state === 'awake') this.#mind(nature).catch(() => {}); }
  /** Give the memory back. */
  rest() {
    for (const m of this.#minds.values()) m.then((s) => s.destroy()).catch(() => {});
    this.#minds.clear();
  }
}
