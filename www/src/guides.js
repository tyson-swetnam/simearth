// The terraforming guides, read from the same file as the documentation, and the road each world has to travel.
import text from '../../docs/TERRAFORMING.md?raw';
import { h } from './dom.js';

/** Bold, italics and nothing else. */
const words = (s) => s.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/).filter(Boolean).map((p) => (p.startsWith('**') ? h('b', p.slice(2, -2)) : p.startsWith('*') ? h('em', p.slice(1, -1)) : p));
const parts = text.split(/^## /m).slice(1).map((p) => [p.slice(0, p.indexOf('\n')).trim(), p.slice(p.indexOf('\n')).trim()]);

/** The guide to one world, or null for a world that needs none. */
export function guide(name) {
  const found = parts.find(([title]) => title === name)?.[1];
  if (!found) return null;
  return h('div.guide', found.split(/\n\n+/).map((b) => {
    const items = b.split(/\n(?=(?:\d+\.|-) )/);
    if (/^\d+\. /.test(b)) return h('ol', items.map((i) => h('li', words(i.replace(/^\d+\. /, '')))));
    if (b.startsWith('- ')) return h('ul', items.map((i) => h('li', words(i.slice(2)))));
    return h('p', words(b));
  }));
}
/** Every step of the road: what is done, what is next and how to go about it, and what is still to come. */
export const road = (steps, at, done, over) => h('ol.road', steps.map((s, i) => {
  const state = i < at || over ? 'done' : i === at ? 'now' : 'later';
  return h('li', { className: state, 'aria-current': state === 'now' ? 'step' : null }, h('b', s.text), state === 'now' && h('div.meter', h('div', { style: { width: `${Math.min(1, done) * 100}%` } })), state === 'now' && h('p', s.how));
}));
