// What the game has to tell the player, in a column on the right: the card for a trouble, and under it the latest news.
// All of it can be folded down to one emoji each, which say the rest when pointed at.
import { art } from './art.js';
import { h, icon, spot } from './dom.js';

/** The longest beginning of a cue that is in this list gives its emoji. */
const FACES = {
  'event.volcano': '🌋', 'event.quake': '🪨', 'event.wave': '🌊', 'event.asteroid': '☄️', 'event.impact': '💥', 'event.comet': '🧊', 'event.moon': '🌙', 'event.moonlow': '🌗', 'event.moonfall': '🪐',
  'event.storm': '🌀', 'event.wildfire': '🔥', 'event.cooling': '🥶', 'event.warming': '🥵', 'event.drought': '🏜️', 'event.choking': '😮‍💨', 'event.blight': '🥀', 'event.weathered': '🌈', 'event.toll': '💀',
  'life.': '🧬', 'life.origin': '🦠', 'life.guild': '🦠', 'life.oxygen': '💨', 'life.flora': '🌿', 'life.flora.4': '🌸', 'life.mirror': '🪞', 'life.dawn': '💡', 'life.sapience': '🧠', 'life.no-flame': '🕯️', 'life.petals-lost': '🥀', 'clade.': '💡',
  'civ.': '🏘️', 'sea.': '🐚', 'civ.fire': '🔥', 'sea.fire': '🌋', 'civ.age.2': '🌾', 'civ.age.3': '⚒️', 'civ.age.4': '⛵', 'civ.age.5': '🏭', 'civ.age.6': '⚛️', 'civ.age.7': '💻', 'civ.age.8': '🚀',
  'sea.age.3': '⚒️', 'sea.age.5': '🏭', 'sea.age.6': '⚛️', 'sea.age.7': '💻', 'sea.age.8': '🚀', 'civ.mark': '📜', 'sea.mark': '📜',
  'civ.wheel': '🛒', 'civ.roads': '🛤️', 'civ.rails': '🚂', 'civ.fast-rail': '🚄', 'civ.airships': '✈️', 'civ.containers': '🚢', 'civ.trade': '🤝', 'civ.harvesters': '🚜', 'civ.town': '🏘️', 'civ.city': '🏙️', 'civ.megalopolis': '🌃',
  'civ.coal': '⛏️', 'civ.no-coal': '⛏️', 'civ.oil': '🛢️', 'civ.dry-well': '🛢️', 'civ.colony': '🚩', 'civ.gone': '🏚️', 'civ.fallen': '🏚️', 'civ.war': '⚔️', 'civ.peace': '🕊️', 'civ.compact': '🕊️', 'civ.revolt': '✊', 'civ.nuclear': '☢️', 'civ.plague': '🤒', 'civ.purge': '🕯️', 'civ.silence': '🕯️',
  'civ.liftoff': '🚀', 'civ.moonbase': '🌙', 'civ.quantum': '🔮', 'civ.ring': '💫', 'civ.moon-ring': '🌙', 'civ.sun': '☀️', 'civ.boarding': '🛸', 'civ.departure': '🛸', 'civ.wrights': '🤖', 'civ.vatkin': '🧪', 'civ.wardens': '🌲',
  'play.': '✨', 'play.aim': '✅', 'play.goal': '🏆', 'play.wick': '🪔', 'play.cinder': '🔥', 'play.peace': '🕊️', 'play.moon': '🌙', 'play.seed': '🌱', 'play.settle': '⛺', 'play.test': '☢️', 'play.plague': '🤒',
};
export function emoji(cue, cls = '') {
  const best = cue && Object.keys(FACES).filter((k) => cue.startsWith(k)).sort((a, b) => b.length - a.length)[0];
  return best ? FACES[best] : cls.includes('bad') ? '⚠️' : '💬';
}

export class Notices {
  #box; #trial; #list; #fold; #small; #keep;
  /** `small`: folded or not to begin with, and `keep` to remember it. */
  constructor(box, trial, list, small, keep) {
    [this.#box, this.#trial, this.#list, this.#keep] = [box, trial, list, keep];
    this.#fold = h('button.fold', { onclick: () => this.fold(!this.#small) });
    box.prepend(this.#fold);
    // Pointing at a folded trouble is not enough to answer it. A click opens everything.
    this.fold(small, false);
  }
  fold(on, keep = true) {
    this.#small = on;
    this.#box.classList.toggle('small', on);
    const says = on ? 'Show notices in full' : 'Shrink notices';
    this.#fold.replaceChildren(on ? '🔔' : icon('fold'), on ? '' : h('span', 'Shrink'));
    this.#fold.setAttribute('aria-label', says);
    this.#fold.setAttribute('aria-expanded', !on);
    this.#fold.title = says;
    if (keep) this.#keep(on);
    this.update();
  }
  /** There is nothing to fold when there is nothing to tell. The bell stays, so that a player can find the way back. */
  update() { this.#fold.hidden = !this.#small && this.#trial.hidden && !this.#list.children.length; }
  add(text, { cls = '', ms = cls === 'big' ? 7000 : 4500, cue = null, act = null, where = null } = {}) {
    const list = this.#list;
    if ([...list.children].some((c) => c.dataset.text === text)) return;
    const inside = [h('i.emoji', { 'aria-hidden': true }, emoji(cue, cls)), art(cue), h('span', text, where && h('small', spot(...where)))];
    const t = act
      ? h('button', { className: `toast ${cls} goes`, onclick: () => { act(); gone(); } }, inside, icon('look'))
      : h('div', { className: `toast ${cls}`, tabIndex: 0 }, inside);
    t.dataset.text = text;
    const gone = () => { t.remove(); this.update(); };
    list.append(t);
    // Small ones take up little room, so they can stay for longer and there can be more of them.
    const born = performance.now();
    const wait = () => {
      const lived = performance.now() - born;
      const over = lived > (this.#small ? Math.max(20000, ms) : ms);
      // Nothing goes while it is being read.
      if (over && !t.matches(':hover, :focus')) gone(); else if (t.isConnected) setTimeout(wait, 500);
    };
    setTimeout(wait, 1000);
    while (list.children.length > (this.#small ? 7 : 3)) list.firstChild.remove();
    this.update();
  }
}
