// End-of-session review: the calm moment to sort new sites, instead of interrupting focus.
import { matchRule } from './classify.js';
import { send, favicon, el, segmented, minutes } from './ui.js';

const SCOPE_LABELS = { page: 'that page only', '10min': '10 minutes', always: 'rest of session' };
const app = document.getElementById('app');
let rules = {};
let last = null;

async function pick(pattern, list) {
  rules[pattern] = list;
  await send({ type: 'setRules', rules: { [pattern]: list } });
  render();
}

function row(item, ask) {
  return el('div', { class: 'row' + (ask ? ' ask' : '') },
    el('img', { src: favicon(item.pattern), alt: '' }),
    el('span', { class: 'name', title: item.pattern },
      item.pattern,
      item.note ? el('span', { class: 'tag' }, item.note) : null),
    item.ms !== undefined ? el('span', { class: 'time' }, minutes(item.ms)) : null,
    segmented(rules[item.pattern], (to) => pick(item.pattern, to), `List for ${item.pattern}`),
  );
}

function render() {
  if (!last) {
    app.replaceChildren(
      el('h1', {}, 'No finished sessions yet'),
      el('p', { class: 'muted', style: 'margin-top:8px' }, 'Start one from the FocusFence icon in the toolbar.'),
    );
    return;
  }

  const focused = last.endedAt - last.startedAt;
  // Sites that had your attention, credited to the rule that covers them (or the bare site if none).
  const byPattern = new Map();
  for (const [host, ms] of Object.entries(last.time)) {
    const m = matchRule(rules, 'https://' + host + '/');
    const pattern = m ? m.pattern : host;
    byPattern.set(pattern, (byPattern.get(pattern) || 0) + ms);
  }

  const asked = new Set();
  const ask = [];
  for (const p of last.pendingAlways) {
    ask.push({ pattern: p, ms: byPattern.get(p), note: 'You unblocked this' });
    asked.add(p);
  }
  for (const [p, ms] of byPattern) {
    if (asked.has(p)) continue;
    if (!(p in rules)) ask.push({ pattern: p, ms, note: 'New' });
    else if (rules[p] === 'unsure' && ms >= 60000) ask.push({ pattern: p, ms, note: 'Not sure yet' });
    else continue;
    asked.add(p);
  }

  const rest = [...byPattern]
    .filter(([p, ms]) => !asked.has(p) && ms >= 30000)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 15)
    .map(([pattern, ms]) => ({ pattern, ms }));

  app.replaceChildren(
    el('h1', {}, last.early ? 'Session ended early, and that still counts' : 'Session done. Nice work.'),
    el('p', { class: 'muted', style: 'margin-top:8px' },
      'Take a minute to sort anything new, so next session runs smoother.'),

    el('div', { class: 'summary' },
      el('div', { class: 'stat' }, el('div', { class: 'n' }, minutes(focused)), el('div', { class: 'l' }, 'focus time')),
      el('div', { class: 'stat' }, el('div', { class: 'n' }, String(last.blocked.length)), el('div', { class: 'l' }, 'distracting visits stopped')),
      el('div', { class: 'stat' }, el('div', { class: 'n' }, String(last.unblocks.length)), el('div', { class: 'l' }, 'times you unblocked something')),
    ),

    ask.length
      ? el('section', {},
          el('h2', {}, 'Decide on these'),
          el('p', { class: 'muted' }, 'Sites that are new, or that you unblocked. One tap each, or skip them.'),
          el('div', { class: 'rows' }, ask.map((i) => row(i, true))))
      : null,

    rest.length
      ? el('section', {},
          el('h2', {}, 'Where your time went'),
          el('p', { class: 'muted' }, 'Anything here in the wrong list? Fix it now.'),
          el('div', { class: 'rows' }, rest.map((i) => row(i, false))))
      : null,

    last.unblocks.length
      ? el('section', {},
          el('h2', {}, 'Your reasons this session'),
          el('ul', { class: 'reasons' },
            last.unblocks.map((u) =>
              el('li', {}, `“${u.reason}” `, el('span', { class: 'muted' }, `— ${u.pattern}, ${SCOPE_LABELS[u.scope] || u.scope}`)))))
      : null,

    el('div', { class: 'footer' },
      el('button', {
        class: 'primary',
        onclick: async () => {
          await send({ type: 'markReviewed' });
          const tab = await chrome.tabs.getCurrent();
          if (tab) chrome.tabs.remove(tab.id);
        },
      }, 'Done'),
      el('a', { href: 'lists.html' }, 'Edit all my lists'),
    ),
  );
}

async function init() {
  const s = await chrome.storage.local.get({ rules: {}, lastSession: null });
  rules = s.rules;
  last = s.lastSession;
  render();
}

init();
