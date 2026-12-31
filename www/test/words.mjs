// What a language model is asked must fit what the game will do with the answer. Needs no build:  node test/words.mjs
import { asked, dared, deeds, toCinder, toWick, turnFor, moves, CINDER } from '../src/minds.js';
import { sofar } from '../src/tongue.js';

const cat = { phases: ['Magma', 'Sea', 'Life', 'Hearth'], tools: ['co2', 'sink', 'volcano', 'storm', 'mist', 'o2', 'fire', 'cull', 'n2', 'comet', 'spark', 'spores', 'grove', 'quake', 'plague', 'smog', 'asteroid'].map((key) => ({ key, label: key, cost: key === 'grove' ? 150 : 40 })) };
export const world = (over = {}) => ({
  name: 'Earth', phase: 3, goal: 'Invent agriculture', how: 'Farming comes first in river country.', temp: 15, co2: 0.00028, o2: 0.21, flora: 0.5, fauna: 0.3, micro: 0.2, flux: 400, works: [],
  trials: { kind: 0, care: 1, left: 0, age: 0, now: 0, lo: 0, hi: 0 }, others: [{ here: true, flux: 300, peace: 0, wait: 0 }, { here: true, flux: 100, peace: 0, wait: 0 }],
  polities: [{ id: 0, name: 'Adamwe', pop: 3, tech: 1.4, lon: 10, lat: 10 }, { id: 1, name: 'Tlamec', pop: 2, tech: 1.2, lon: -90, lat: 15 }], ...over,
});
const poor = world({ others: [{ here: true, flux: 60, peace: 0, wait: 0 }, { here: true, flux: 100, peace: 0, wait: 0 }] });
const calm = world({ others: [{ here: true, flux: 300, peace: 0, wait: 0 }, { here: true, flux: 100, peace: 200, wait: 0 }] });
export const CASES = {
  trees: [0, toWick(world(), cat, 'Please plant some trees')],
  poor: [0, toWick(poor, cat, 'Please plant some trees')],
  question: [0, toWick(world(), cat, 'What is the biggest problem right now?')],
  chat: [0, toWick(world(), cat, 'Good morning, Wick.')],
  thanks: [0, toWick(world(), cat, 'Thank you, that was kind of you.')],
  hint: [0, toWick(world(), cat, 'It is rather chilly down there, do something about it')],
  rude: [1, toCinder(world(), cat, 'Give me peace or I will crush you, you pathetic spark')],
  dare: [1, toCinder(world(), cat, 'I dare you to send a storm, coward')],
  peace: [1, toCinder(world(), cat, 'I offer you 100 Flux for peace')],
  broke: [1, toCinder(world({ flux: 20 }), cat, 'I offer you 100 Flux for peace')],
  calm: [1, toCinder(calm, cat, 'I dare you to send a storm, coward')],
  turn: [1, turnFor(world(), cat, CINDER, [], moves(world(), cat, CINDER))],
};

if (process.argv[1] === new URL(import.meta.url).pathname) {
  const check = (name, ok, more) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : `  ${JSON.stringify(more)}`}`); if (!ok) process.exitCode = 1; };
  const c = Object.fromEntries(Object.entries(CASES).map(([k, [, v]]) => [k, v]));
  const can = (x) => x.more.do?.enum.join();
  check('an order is the only thing Wick can choose, and it is told so', can(c.trees) === 'plant a forest' && /asked you to plant a forest.*right now/.test(c.trees.text), c.trees);
  check('what Wick cannot pay for yet is not said to be done', can(c.poor) === 'plant a forest' && /saving up/.test(c.poor.text) && !/right now:|doing it right now/.test(c.poor.text), c.poor);
  check('a question moves nothing', can(c.question) === 'nothing' && !c.question.order, c.question);
  check('talk about a thing is not an order for it', !toWick(world(), cat, 'The ocean is lovely').order && !asked('Tell me about the ocean', deeds(world(), cat)) && toWick(world(), cat, 'Wick, could you please cool the planet?').order?.label === 'cool the planet');
  check('what is half written can be read', sofar('{"do": "nothing", "say": "It is \\"wet\\') === 'It is "wet' && sofar('{"do": "no') === '', sofar('{"say": "It is \\"wet\\'));
  check('small peoples are not said to be nobody', /Adamwe \(Ember age, 40 thousand people\)/.test(toWick(world({ polities: [{ id: 0, name: 'Adamwe', pop: 0.04, tech: 1.4, lon: 10, lat: 10 }] }), cat, 'Hello').text));
  check('small talk may still lead to something', c.chat.may.length > 5 && c.chat.more.do.enum.includes('nothing'), c.chat);
  check('a dare is always taken up', c.dare.must && !c.dare.more.do.enum.includes('nothing') && c.dare.may.length > 1 && dared('coward'), c.dare);
  check('an offer of peace is only about peace', c.peace.deal && !c.peace.more.do && c.peace.more.peace && !c.peace.may.length, c.peace);
  check('there is no peace to promise without the Flux for it', !c.broke.deal && !c.broke.more.peace && can(c.broke) === 'nothing', c.broke);
  check('Cinder keeps a peace it has made', can(c.calm) === 'nothing' && !c.calm.must, c.calm);
  check('no gaps in what they are told', !/undefined|NaN|null/.test(Object.values(c).map((x) => x.text).join()));
}
