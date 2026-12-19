// Sessions: the review that opens when a focus session ends, then past sessions and reasons.
import { matchRule } from './classify.js';
import { send, favicon, el, segmented, block, pageHead } from './ui.js';
import { mountShell } from './shell.js';
import { duration, longDay, dayKey, shortDay } from './stats.js';

const SCOPE_LABELS = { page: 'that page only', '10min': '10 minutes', always: 'rest of session' };
const main = el('main', { class: 'page narrow' });
let rules = {};
let last = null;
let log = [];
let reasons = [];

async function pick(pattern, list) {
  rules[pattern] = list;
  await send({ type: 'setRules', rules: { [pattern]: list } });
  render();
}

function row(item) {
  return el('div', { class: 'row' },
    el('img', { src: favicon(item.pattern), alt: '' }),
    el('span', { class: 'name', title: item.pattern }, item.pattern, item.note ? el('span', { class: 'tag' }, item.note) : null),
    item.ms !== undefined ? el('span', { class: 'amount' }, duration(item.ms)) : null,
    segmented(rules[item.pattern], (to) => pick(item.pattern, to), `List for ${item.pattern}`));
}

const clockTime = (t) => new Date(t).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });

function stats(items) {
  return el('div', { class: 'stats' }, items.map(([n, l]) =>
    el('div', { class: 'stat' }, el('div', { class: 'l' }, l), el('div', { class: 'n' }, n))));
}

function lastSession() {
  // Sites that had your attention, credited to the rule that covers them (or the bare site if none).
  const byPattern = new Map();
  for (const [host, ms] of Object.entries(last.time)) {
    const pattern = matchRule(rules, `https://${host}/`)?.pattern || host;
    byPattern.set(pattern, (byPattern.get(pattern) || 0) + ms);
  }
  const asked = new Set();
  const ask = [];
  const addAsk = (pattern, note) => { ask.push({ pattern, ms: byPattern.get(pattern), note }); asked.add(pattern); };
  for (const p of last.pendingAlways) addAsk(p, 'You unblocked this');
  for (const [p, ms] of byPattern) {
    if (asked.has(p)) continue;
    if (!(p in rules)) addAsk(p, 'New');
    else if (rules[p] === 'unsure' && ms >= 60000) addAsk(p, 'Not sure yet');
  }
  const rest = [...byPattern]
    .filter(([p, ms]) => !asked.has(p) && ms >= 30000)
    .sort((a, b) => b[1] - a[1]).slice(0, 15)
    .map(([pattern, ms]) => ({ pattern, ms }));

  return [
    block({
      title: last.early ? 'Last session, ended early' : 'Last session',
      sub: `${longDay(dayKey(last.startedAt))}, ${clockTime(last.startedAt)} to ${clockTime(last.endedAt)}`,
    }, stats([
      [duration(last.endedAt - last.startedAt), 'Focus time'],
      [String(last.blocked.length), 'Distracting visits stopped'],
      [String(last.unblocks.length), 'Times you unblocked'],
    ])),
    ask.length ? block({ title: 'Decide on these', sub: 'New sites, or ones you unblocked. One tap each, or skip them.' },
      el('div', { class: 'rows' }, ask.map(row))) : null,
    rest.length ? block({ title: 'Where your time went', sub: 'In the wrong list? Fix it here.' },
      el('div', { class: 'rows' }, rest.map(row))) : null,
  ];
}

function pastSessions() {
  const past = log.slice().reverse().slice(0, 20);
  return block({ title: 'Past sessions', sub: 'Newest first.' },
    past.length
      ? el('div', { style: 'overflow:auto' }, el('table', {},
          el('thead', {}, el('tr', {}, ['When', 'Focus time', 'Visits stopped', 'Unblocked'].map((h) => el('th', { scope: 'col' }, h)))),
          el('tbody', {}, past.map((s) => el('tr', {},
            el('td', {}, `${shortDay(dayKey(s.startedAt))}, ${clockTime(s.startedAt)}`),
            el('td', {}, duration(s.endedAt - s.startedAt) + (s.early ? ' (ended early)' : '')),
            el('td', {}, String(s.blocked)), el('td', {}, String(s.unblocks)))))))
      : el('p', { class: 'empty' }, 'Sessions you finish from now on are listed here.'));
}

function reasonList() {
  if (!reasons.length) return null;
  return block({ title: 'Why you unblocked things', sub: 'Your own reasons. Handy for spotting sites that should be on the Work list.' },
    el('ul', { class: 'reasons' }, reasons.slice(0, 20).map((r) =>
      el('li', {}, `“${r.reason}” `, el('span', { class: 'muted' }, `${r.pattern}, ${SCOPE_LABELS[r.scope] || r.scope}`),
        el('span', { class: 'when' }, `${shortDay(dayKey(r.at))}, ${clockTime(r.at)}`)))));
}

function render() {
  const fresh = last && !last.reviewed;
  const done = el('button', {
    class: 'primary',
    onclick: async () => {
      await send({ type: 'markReviewed' });
      last.reviewed = true;
      render();
    },
  }, 'Done reviewing');
  main.replaceChildren(
    fresh
      ? pageHead(last.early ? 'Session ended early, and that still counts' : 'Session done. Nice work.',
          'Take a minute to sort anything new, so the next session runs smoother.', done)
      : pageHead('Sessions', 'Your focus sessions and what happened in them.'),
    el('div', { class: 'blocks' },
      last ? lastSession() : block({ title: 'No finished sessions yet' },
        el('p', { class: 'muted' }, 'Start one from the menu on the left, or from the FocusFence icon in the toolbar.')),
      pastSessions(), reasonList()));
}

async function init() {
  mountShell('review', main);
  const s = await chrome.storage.local.get({ rules: {}, lastSession: null, sessionLog: [], reasonLog: [] });
  rules = s.rules;
  last = s.lastSession;
  log = s.sessionLog;
  reasons = s.reasonLog;
  render();
}

init();
