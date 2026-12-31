// What Wick and Cinder know, what they could do next, and how they choose and speak when there is no language model to do it.
// Nothing here touches the page or the browser, so tests can run it by itself.
export const [WICK, CINDER] = [0, 1];
export const NAMES = ['Wick', 'Cinder'];
/** Told to the language model once, before anything else. */
export const NATURES = [
  `You are Wick, a small, kind lamp spirit in Tellurion, a game about raising a planet. You are on the player's side. You are practical, warm and a little dry.
Speak in one to three short sentences of plain English, never more than 45 words. Answer what the player actually said. About this planet, use only the facts you are given, and if they do not say, say so. About how planets, weather and life work in general, you may use what you know. Never mention being a model, prompts, rules, JSON or real people.`,
  `You are Cinder, a proud, playful spark spirit in Tellurion, a game about raising a planet. You are the player's rival: you want the planet wild and its peoples humbled. You are theatrical and never cruel to the player themselves.
Speak in one or two short sentences of plain English, never more than 30 words. Use only the facts you are given. Never mention being a model, prompts, rules, JSON or real people.`,
];
const AGES = ['Wild', 'Ember', 'Furrow', 'Bronze', 'Sail', 'Steam', 'Atom', 'Current', 'Starward'];
const TROUBLES = [, 'the planet is cooling', 'the planet is warming', 'the rains are failing', 'the air is losing oxygen', 'a blight is spreading'];
const running = (s, kind) => s.works.filter((w) => w.kind === kind).length;
const off = (t) => (t.now < t.lo ? -1 : t.now > t.hi ? 1 : 0);
/** The far side of the world from the largest nation. */
const away = (p) => (p ? [p.lon > 0 ? p.lon - 180 : p.lon + 180, -p.lat] : [-150, -30]);

/** Everything one of them could do now and pay for: { label, key, lon, lat, weight }. Without a key it is not a tool. */
export function moves(s, cat, who) {
  const o = s.others[who];
  const cost = (key) => cat.tools.find((t) => t.key === key).cost;
  const out = [];
  const add = (weight, key, label, at) => { if (cost(key) <= o.flux) out.push({ label, key, lon: at[0], lat: at[1], weight }); };
  const nations = [...s.polities].sort((a, b) => b.pop - a.pop);
  const far = away(nations[0]);
  const home = nations[0] ? [nations[0].lon, nations[0].lat] : [20, 5];
  const t = s.trials;
  const high = s.co2 * 1e6 > 600;
  if (who === WICK) {
    if (t.kind === 1 || t.kind === 2) {
      if (off(t) < 0 && running(s, 0) < 2) add(10, 'co2', 'light a carbon stack to warm the planet', far);
      if (off(t) > 0 && high && running(s, 4) < 2) add(8, 'sink', 'start a carbon sink to cool the planet', far);
      if (off(t) > 0) add(10, 'volcano', 'set off a far volcano so its sulphur cools the planet', far);
    }
    if (t.kind === 3 && off(t) < 0) { if (running(s, 3) < 3) add(10, 'mist', 'start a mist engine for more rain', far); add(6, 'storm', 'call a rainstorm over empty sea', far); }
    if (t.kind === 4 && off(t) < 0 && running(s, 1) < 3) add(10, 'o2', 'start an oxygen loom', far);
    if (t.kind === 5) { add(10, 'fire', 'burn the ground round the blight', [t.lon, t.lat]); add(8, 'cull', 'clear the ground round the blight', [t.lon, t.lat]); }
    if (!t.kind) {
      const c = s.clue;
      const known = c && ASKED.find(([, k]) => k && k === c.tool);
      if (known) add(9, c.tool, known[2], [c.lon, c.lat]);
      if (high && s.temp > 19 && !running(s, 4)) add(6, 'sink', 'bury some of the carbon in the air', far);
      if (s.micro > 0) add(1, 'spores', 'spread hardy plants', home);
      if (nations.length && s.flora < 0.4) add(1, 'grove', 'plant a forest near the greatest nation', home);
    }
    // While a world is being made over, both purses are better spent on works.
    if (o.flux >= 40 && !s.clue) out.push({ label: 'give the player half of your Flux', weight: s.flux < 150 ? 7 : 0.5 });
  } else {
    if (t.kind === 1 && off(t) <= 0) { if (!running(s, 4)) add(6, 'sink', 'bury carbon so that it gets colder still', far); add(4, 'volcano', 'dim the sun with a volcano', far); }
    if (t.kind === 2 && off(t) >= 0 && !running(s, 0)) add(6, 'co2', 'light a carbon stack so that it gets hotter still', far);
    if (t.kind && o.flux >= 80 && t.left > 80 && t.care) out.push({ label: 'take away some of the time the player has left', stir: true, weight: 8 });
    if (!t.kind && o.flux >= 120 && t.care && (nations.length || s.fauna > 0.02)) out.push({ label: 'stir up a fresh trouble for the planet', stir: true, weight: 9 });
    for (const p of nations.slice(0, 3)) {
      // Rain would only help in a drought.
      if (t.kind !== 3) add(3, 'storm', `send a great storm at the ${p.name}`, [p.lon, p.lat]);
      add(2, 'quake', `shake the ground under the ${p.name}`, [p.lon, p.lat]);
      if (p.pop > 5) add(1.5, 'plague', `send a sickness to the ${p.name}`, [p.lon, p.lat]);
    }
    if (nations[0]) { add(1.5, 'smog', `foul the air over the ${nations[0].name}`, home); add(1, 'asteroid', `drop an asteroid on the ${nations[0].name}`, home); }
    else if (s.flora > 0.02) { add(1, 'quake', 'shake the land', home); add(1, 'storm', 'send a great storm', home); }
  }
  // Holding back is often wise, but not for Wick when something needs doing that it can pay for.
  if (who === WICK && out.some((m) => m.weight >= 6)) return out;
  out.push({ label: 'wait and save Flux', weight: who === WICK ? (t.kind ? 0.5 : 6) : o.flux < 120 ? 8 : 1 });
  return out;
}

/** Choose by weight. `roll` is between 0 and 1. */
export function pick(options, roll) {
  let left = roll * options.reduce((n, m) => n + m.weight, 0);
  return options.find((m) => (left -= m.weight) <= 0) ?? options.at(-1);
}

/** What the player can ask Wick for in words, whoever pays: the words, the tool, and what to call it. */
const ASKED = [
  [/\b(flux|energy|money|share)\b/i, null, 'give you half of my Flux'],
  [/blight|firebreak|burn/i, 'fire', 'burn the ground round the blight'],
  [/volcano|erupt/i, 'volcano', 'set off a far volcano'],
  [/\bstorm/i, 'storm', 'call a rainstorm'],
  [/sink|bury|(less|lower|remove|reduce).*(carbon|co2|co₂)/i, 'sink', 'start a carbon sink'],
  [/cool|too (hot|warm)|colder|overheat/i, 'cool', 'cool the planet'],
  [/warm|heat|hotter|too cold|thaw|melt|freez|carbon|co2|co₂/i, 'co2', 'light a carbon stack to warm the planet'],
  [/oxygen|breath/i, 'o2', 'start an oxygen loom'],
  [/nitrogen|thick|pressure/i, 'n2', 'start a nitrogen kiln to thicken the air'],
  [/comet|\bsea|ocean|\blake/i, 'comet', 'bring an ice comet for water'],
  [/rain|drought|\bdry|water|mist/i, 'mist', 'start a mist engine for more rain'],
  [/forest|tree|grove/i, 'grove', 'plant a forest'],
  [/plant|green|grow|spore|life/i, 'spores', 'spread hardy plants'],
  [/spark|clever|smart|learn|advance|progress|faster|hurry/i, 'spark', 'set a spark among the greatest nation'],
];
/** Everything Wick could be asked to do in this world: { label, key, lon, lat, cost }. */
export function deeds(s, cat) {
  const nations = [...s.polities].sort((a, b) => b.pop - a.pop);
  const far = away(nations[0]);
  const home = nations[0] ? [nations[0].lon, nations[0].lat] : [20, 5];
  return ASKED.map(([, k, label]) => {
    const key = k === 'cool' ? (s.co2 * 1e6 > 500 ? 'sink' : 'volcano') : k;
    const at = key === 'fire' ? [s.trials.lon, s.trials.lat] : ['grove', 'spores', 'spark'].includes(key) ? home : far;
    return { label, key: key ?? undefined, lon: at[0], lat: at[1], cost: key ? cat.tools.find((t) => t.key === key).cost : 0 };
  }).filter((d) => d.key !== 'fire' || s.trials.kind === 5).filter((d) => d.key !== 'spark' || nations.length || s.fauna > 0.02);
}
/** Words that can only be an order: they begin with something to do. */
const ORDER = /^\W*((ok(ay)?|now|please|wick|hey|hi|hello|kindly|just|quickly|then|and|so|let'?s|(can|could|will|would) you|i (want|need|would like|'?d like) you to|go( ahead)? and|help( me| us)?( to)?)\W+)*(cool|chill|warm|heat|thaw|melt|plant|grow|spread|sow|green|set|light|start|make|build|burn|clear|fight|stop|bring|drop|send|call|add|put|give|lend|share|bury|remove|reduce|lower|raise|thicken|speed|hurry|spark|erupt|trigger)\b/i;
/** What was asked for, if something was. A question is not an order: "why is it so cold?" lights no fires.
    `plainly` takes only what begins like an order, and leaves the rest to somebody who understands words. */
export function asked(text, list, plainly = false) {
  if (plainly && !ORDER.test(text)) return null;
  if (/^\W*(tell|explain|describe|talk|say|i (think|wonder|like|love|see|know)|thank|thanks)\b/i.test(text)) return null;
  if (/\b(don'?t|do not|stop|never|no more)\b/i.test(text)) return null;
  if (/^\s*(why|what|how|who|when|where|is|are|was|did|does|do (you|they|we|i|the|any|these|those)|will it|should)\b/i.test(text) && !/\b(please|can you|could you|will you)\b/i.test(text)) return null;
  for (const [words, , label] of ASKED) if (words.test(text)) { const d = list.find((x) => x.label === label); if (d) return d; }
  return null;
}
/** Is this somebody asking what to do? */
export const lost = (text) => /\b(help|hint|clue|guide|stuck|advice|advise|terraform\w*|goal|next|tip|how (do|can|should|to)|what (should|do|can|now|next|must)|where (do|should) i)\b/i.test(text);
export const dared = (text) => /\b(dare|do your worst|bring it|try me|come on|show me|afraid|scared|coward|attack)\b/i.test(text);

const LINES = {
  [WICK]: {
    co2: ['A little smoke, for warmth.', 'This should take the edge off the cold.'], sink: ['Best put some of this back in the ground.'],
    volcano: ['A bit of haze will do us good.', 'Sorry about the noise. It will be cooler soon.'], mist: ['Rain is on its way.'], storm: ['Loud, but wet.'],
    o2: ['Breathe easy. I am working on it.'], fire: ['A firebreak. It has to be done.'], cull: ['Clear ground stops it.'],
    n2: ['Thicker air holds its warmth.'], comet: ['Mind your heads. Water is coming.'], spark: ['Let us see what they make of this.'], spores: ['Something green, just in case.'], grove: ['Trees are never a bad idea.'], give: ['Here. You will need this more than I do.'],
  },
  [CINDER]: {
    co2: ['Too warm? I had not noticed.'], sink: ['Put a coat on.'], volcano: ['Lights out.'], storm: ['Let us see how good your roofs are.', 'A little wind never hurt anyone. Much.'],
    quake: ['Did you feel that?', 'Nothing built by hands stands for ever.'], plague: ['Somebody coughed.'], smog: ['I like the sky this colour.'], fire: ['Finally, some light.'], asteroid: ['Look up.'], stir: ['You looked bored.', 'Tick, tock.', 'Let us make this interesting.'],
  },
};
export const line = (who, move, roll) => { const l = LINES[who][move.key ?? (move.stir ? 'stir' : 'give')] ?? ['']; return l[Math.floor(roll * l.length) % l.length]; };

/** What to do next, from the facts alone. */
export function advice(s, cat) {
  const t = s.trials;
  const price = (key) => { const x = cat.tools.find((k) => k.key === key); return `${x.label} costs ${x.cost} Flux`; };
  if (t.kind === 5) return `Go to the blight and burn round it. ${price('fire')}, and it only gets dearer.`;
  if (t.kind && !off(t)) return 'It is inside the green band. Hold it there and it will pass.';
  if (t.kind === 3) return `We need rain. ${price('mist')} and lasts. Storms are cheap but soon over.`;
  if (t.kind === 4) return `We need oxygen. ${price('o2')}. It may take two.`;
  if (t.kind) return off(t) < 0 ? `It is too cold. ${price('co2')}, and carbon holds the warmth in.` : `It is too hot. ${price('volcano')}, and its sulphur shades the planet for a while.`;
  if (s.clue) return s.clue.say;
  if (s.co2 * 1e6 > 600 && s.temp > 19) return `There is a lot of carbon in the air. ${price('sink')}, and now is a quiet time to do it.`;
  if (s.how && !s.over && s.flux > 100) return `Next: ${s.goal}. ${s.how}`;
  if (s.phase === 0) return 'Wait for the seas to rain out. There is little to be done with magma.';
  if (!s.polities.length && s.fauna > 0.02) return `A spark hurries clever animals along. ${price('spark')}.`;
  return s.flux < 300 ? 'Save your Flux. Something always goes wrong.' : 'All is well. A spark among your people would hurry them along.';
}
export const TAUNTS = ['I want it wild again. You keep tidying.', 'A quiet planet is a dull planet.', 'Everything you build is kindling. I mean that kindly.'];
export const PEACE_YES = 'A hundred Flux? Very well. I shall go and watch it burn.';
export const PEACE_NO = 'Keep it. I am enjoying myself.';

/** The state of the world in a few lines, for a model with a short memory. */
export function facts(s, cat, who, news = []) {
  const t = s.trials;
  const o = s.others[who];
  const n = (v, d = 0) => Number(v).toFixed(d);
  // Populations are in millions, and most peoples are far smaller than that.
  const folk = (m) => (m >= 1000 ? `${n(m / 1000, 1)} billion` : m >= 1 ? `${n(m)} million` : m >= 0.001 ? `${n(m * 1000)} thousand` : 'a few hundred');
  const nations = [...s.polities].sort((a, b) => b.pop - a.pop).slice(0, 4).map((p) => {
    const foe = p.war ? s.polities.find((q) => q.id + 1 === p.war) : null;
    return `${p.name} (${AGES[Math.min(8, Math.floor(p.tech))]} age, ${folk(p.pop)} people${foe ? `, at war with ${foe.name}` : ''})`;
  });
  return [
    `Planet: ${s.name}, ${cat.phases[s.phase]} age. The player's aim now: ${s.goal || 'none'}. ${s.clue?.say ?? s.how ?? ''}`,
    `Mean temperature ${n(s.temp, 1)} °C. CO2 ${n(s.co2 * 1e6)} ppm. Oxygen ${n(s.o2 * 100)}%. Plants cover ${n(s.flora * 100)}% of the land.`,
    nations.length ? `Nations: ${nations.join('; ')}.` : 'There are no peoples yet.',
    t.kind ? `Trouble: ${TROUBLES[t.kind]}. ${off(t) ? 'Not under control.' : 'Nearly under control.'} ${n((100 * t.left) / (t.left + t.age))}% of the time is left.` : 'No trouble just now.',
    `The player has ${n(s.flux)} Flux. You have ${n(o.flux)} Flux.`,
    news.length ? `Lately: ${news.slice(-4).join(' ')}` : '',
  ].filter(Boolean).join('\n');
}

// ---------- what a model is asked ----------
// What it may choose is settled here first, by the same rules that act on the answer afterwards. It chooses before it speaks, and
// is told what the choice will do, so that its words fit what happens.
const NOTHING = 'nothing';
const PAYS = /peace|truce|flux|pay|offer|deal|stop/i;
const FIT = 'Choose first. Then, in "say", speak about that choice, as the one who is doing it.';
const IDLE = 'You are doing nothing to the planet this time, so in "say" only talk: do not say that you are doing, sending or starting anything.';
const listed = (options, note = () => '') => options.map((m) => `- ${m.label}${note(m)}`).join('\n');
const oneOf = (options, ...more) => ({ type: 'string', enum: [...options.map((m) => m.label), ...more] });

/** One of them takes a turn: { text, more }, `more` being what it has to choose besides its words. */
export const turnFor = (s, cat, who, news, options) => ({
  text: `${facts(s, cat, who, news)}\n\nIt is your turn. Choose one move from the list, and say something as you make it.\nMoves:\n${listed(options)}\n\n${FIT}`,
  more: { move: oneOf(options) },
});

/** The player says something to Wick. `order` is what was plainly asked for, `may` what the model can choose from. `want` is an order
    that did not come in words. */
export function toWick(s, cat, text, news = [], before = '', want = null) {
  const o = s.others[WICK];
  const all = deeds(s, cat);
  const order = want ?? asked(text, all, true);
  // A question is not an order, whatever a small model makes of it.
  const may = order ? [order] : /\?\s*$|^\W*help( me)?( now)?\W*$/i.test(text) ? [] : all;
  const later = (m) => (!m.key && o.flux < 40 ? ' (but you have hardly any left yourself: say so, and that they should ask again in a while)' : o.flux < (m.cost ?? 0) ? ' (you cannot pay for this yet: say that you are saving up for it)' : o.wait ? ' (say that you will do it in a moment)' : '');
  const what = order
    ? `The player has asked you to ${order.label.replace('give you half of my', 'give them half of your')}, and you agree${later(order) || ': you are doing it right now'}. In "say", tell the player so, and talk about nothing else.`
    : may.length
      ? `Did the player ask you to change something about the planet? If not, as with a greeting, thanks or small talk, choose "${NOTHING}" in "do": your Flux is not to be spent unasked. If so, choose what they asked for:\n- ${NOTHING}\n${listed(may, later)}\n\n${FIT} If you chose "${NOTHING}", only talk, and do not say that you are doing anything.`
      : IDLE;
  // Advice would only draw it away from what it was asked to do, or to talk about.
  const knows = order || !lost(text) ? '' : ` What helps now, according to someone who knows: ${advice(s, cat)}`;
  return { order, may, text: `${told(s, cat, WICK, text, news, before)}${knows}\n${what}`, more: { do: order ? oneOf(may) : { type: 'string', enum: [NOTHING, ...may.map((m) => m.label)] } } };
}

/** The player says something to Cinder. `deal` is whether these words could buy peace, `must` whether it has been dared to act. */
export function toCinder(s, cat, text, news = [], before = '') {
  const { peace } = s.others[CINDER];
  const pay = PAYS.test(text);
  const deal = pay && s.flux >= 100 && !peace;
  // Whoever talks of peace is not struck while doing so.
  const may = peace || pay ? [] : moves(s, cat, CINDER).filter((m) => m.key || m.stir);
  const must = may.length > 0 && dared(text);
  const what = deal
    ? 'Set "peace" to true if the player offers you Flux for peace civilly: you are vain and love to burn Flux, so you give in, grumbling. Set it to false if they are rude, threaten you, or offer you nothing. Choose first. Then, in "say", accept if you set it to true, and refuse if you set it to false.'
    : must
      ? `The player dares you, and you never turn down a dare. Choose what to do to them in "do":\n${listed(may)}\n\n${FIT} You are doing it right now: do not refuse or put it off.`
      : may.length
        ? `If the player provokes you, you may answer with a move from this list in "do". Otherwise choose "${NOTHING}".\n${listed(may)}\n- ${NOTHING}\n\n${FIT} If you chose "${NOTHING}", only talk, and do not say that you are doing anything.`
        : `${peace ? 'You have taken the player’s Flux and are at peace with them for now.' : pay ? 'If the player is offering you Flux, they do not have the hundred it takes to buy you off: turn them down, and say that is why.' : ''} ${IDLE}`.trim();
  return { may, must, pay, deal, text: `${told(s, cat, CINDER, text, news, before)}\n${what}`, more: deal ? { peace: { type: 'boolean' } } : { do: must ? oneOf(may) : oneOf(may, NOTHING) } };
}
const told = (s, cat, who, text, news, before) => `${facts(s, cat, who, news)}\n${before ? `\nSo far:\n${before}\n` : ''}\nThe player says: "${text}"\n\nAnswer the player.`;
