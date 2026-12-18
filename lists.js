// First-run setup (sorts your browsing history into lists) and the list editor afterwards.
import { groupHistory, suggestRules, normalizePattern, guessCategory } from './classify.js';
import { LIST_LABELS, send, favicon, el, segmented } from './ui.js';

const FIRST_PAGE = 60;
const MORE = 40;
const DAYS = 90;
const SCOPE_LABELS = { page: 'that page only', '10min': '10 minutes', always: 'always' };

let mode = 'setup'; // 'setup' (choices stay local until saved) or 'manage' (each change saves)
let rules = {}; // pattern -> 'work' | 'distraction' | 'unsure'
let visits = {}; // host -> visit count in history
let groups = []; // every site in history, most visited first
let shown = 0; // how many of `groups` the setup screen has offered

const $ = (id) => document.getElementById(id);

async function readHistory() {
  const items = await chrome.history.search({
    text: '',
    startTime: Date.now() - DAYS * 24 * 60 * 60 * 1000,
    maxResults: 20000,
  });
  return groupHistory(items);
}

function visitsFor(pattern) {
  return visits[pattern] ?? visits[pattern.split('/')[0]] ?? 0;
}

// ---------- Changing lists ----------

function setRule(pattern, list) {
  rules[pattern] = list;
  if (mode === 'manage') send({ type: 'setRules', rules: { [pattern]: list } });
  renderColumns();
}

function removeRule(pattern) {
  delete rules[pattern];
  if (mode === 'manage') send({ type: 'setRules', remove: [pattern] });
  renderColumns();
}

function addSuggestions(newGroups) {
  const suggested = suggestRules(newGroups);
  const added = {};
  for (const [p, list] of Object.entries(suggested)) {
    if (!(p in rules)) added[p] = list;
  }
  Object.assign(rules, added);
  if (mode === 'manage' && Object.keys(added).length) send({ type: 'setRules', rules: added });
  return Object.keys(added).length;
}

async function saveSetup() {
  await send({ type: 'setRules', rules, replace: true, setupDone: true });
  mode = 'manage';
  history.replaceState(null, '', 'lists.html');
  renderHeader();
  renderMore();
  $('banner').replaceChildren(
    el('div', { class: 'panel done-banner', role: 'status' },
      el('h2', {}, "You're set."),
      el('p', { style: 'margin-top:6px' },
        'Click the FocusFence icon in the toolbar to start a focus session. ',
        'Tip: pin it from the puzzle-piece menu so it\'s always one click away. ',
        'You can keep editing here; changes now save automatically.'),
    ),
  );
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

// ---------- Rendering ----------

function renderHeader() {
  const actions = $('actions');
  if (mode === 'setup') {
    $('title').textContent = "Here's where your browsing time goes";
    $('subtitle').textContent =
      `We sorted the ${shown} sites you visited most in the last ${DAYS} days. ` +
      'Fix anything that looks wrong (drag a card, or use its switch), then save. ' +
      'Your history never leaves this computer.';
    actions.replaceChildren(el('button', { class: 'primary', onclick: saveSetup }, 'Save my lists'));
  } else {
    $('title').textContent = 'Your lists';
    $('subtitle').textContent =
      'Changes save automatically. Sites are only blocked while a focus session is running.';
    actions.replaceChildren(
      el('button', {
        onclick: () => {
          const fresh = groups.filter((g) => !(g.host in rules)).slice(0, 30);
          const n = addSuggestions(fresh);
          renderColumns();
          $('status').textContent = n ? `Added ${n} sites from your recent history.` : 'No new sites found.';
        },
      }, 'Find new sites in my history'),
    );
  }
}

function card(pattern, list) {
  const [host, ...rest] = pattern.split('/');
  const path = rest.length ? '/' + rest.join('/') : '';
  const count = visitsFor(pattern);
  const node = el('div', { class: 'card', draggable: 'true', dataset: { pattern } },
    el('img', { src: favicon(pattern), alt: '' }),
    el('span', { class: 'name', title: pattern }, host, path ? el('strong', {}, path) : null),
    el('button', { class: 'remove', title: 'Remove', 'aria-label': `Remove ${pattern}`, onclick: () => removeRule(pattern) }, '×'),
    el('span', { class: 'meta' }, path ? 'page rule' : count ? `${count} visits` : 'added by you'),
    segmented(list, (to) => setRule(pattern, to), `List for ${pattern}`),
  );
  node.addEventListener('dragstart', (e) => {
    e.dataTransfer.setData('text/plain', pattern);
    node.classList.add('dragging');
  });
  node.addEventListener('dragend', () => node.classList.remove('dragging'));
  return node;
}

function column(list) {
  const entries = Object.entries(rules)
    .filter(([, l]) => l === list)
    .map(([p]) => p)
    .sort((a, b) => visitsFor(b) - visitsFor(a) || a.localeCompare(b));
  const col = el('section', { class: 'col', dataset: { list }, 'aria-label': LIST_LABELS[list].title },
    el('div', { class: 'col-head' },
      el('span', { class: 'dot' }), el('h2', {}, LIST_LABELS[list].title),
      el('span', { class: 'count' }, String(entries.length))),
    el('p', { class: 'col-sub' }, LIST_LABELS[list].sub),
    el('div', { class: 'cards' },
      entries.length ? entries.map((p) => card(p, list)) : el('p', { class: 'empty' }, 'Nothing here yet.')),
  );
  col.addEventListener('dragover', (e) => {
    e.preventDefault();
    col.classList.add('drop');
  });
  col.addEventListener('dragleave', (e) => {
    if (!col.contains(e.relatedTarget)) col.classList.remove('drop');
  });
  col.addEventListener('drop', (e) => {
    e.preventDefault();
    col.classList.remove('drop');
    const pattern = e.dataTransfer.getData('text/plain');
    if (pattern && rules[pattern] !== list) setRule(pattern, list);
  });
  return col;
}

function renderColumns() {
  $('columns').replaceChildren(column('work'), column('distraction'), column('unsure'));
}

function renderMore() {
  const more = $('more');
  const left = groups.length - shown;
  if (mode !== 'setup' || left <= 0) {
    more.replaceChildren();
    return;
  }
  more.replaceChildren(
    el('p', { class: 'muted' },
      `${left} other sites you rarely visit. No need to sort them now: you'll be asked when one comes up.`),
    el('button', {
      onclick: () => {
        const next = groups.slice(shown, shown + MORE);
        shown += next.length;
        addSuggestions(next);
        renderHeader();
        renderColumns();
        renderMore();
      },
    }, `Show ${Math.min(MORE, left)} more`),
  );
}

function renderBody() {
  const input = el('input', {
    id: 'add-input',
    type: 'text',
    placeholder: 'Add a site or page, e.g. reddit.com or youtube.com/shorts',
    'aria-label': 'Site or page to add',
  });
  const select = el('select', { 'aria-label': 'Which list' },
    ['distraction', 'work', 'unsure'].map((l) => el('option', { value: l }, LIST_LABELS[l].title)));
  input.addEventListener('input', () => {
    const p = normalizePattern(input.value);
    if (p) select.value = guessCategory(p.split('/')[0]) || select.value;
  });
  const add = (e) => {
    e.preventDefault();
    const p = normalizePattern(input.value);
    if (!p) {
      $('status').textContent = "That doesn't look like a web address.";
      return;
    }
    setRule(p, select.value);
    $('status').textContent = `Added ${p} to ${LIST_LABELS[select.value].title}.`;
    input.value = '';
    input.focus();
  };
  $('body').replaceChildren(
    el('form', { class: 'add', onsubmit: add }, input, select, el('button', { type: 'submit' }, 'Add')),
    el('p', { id: 'status', class: 'status', role: 'status' }),
    el('div', { id: 'columns', class: 'columns' }),
    el('div', { id: 'more', class: 'more' }),
  );
  renderColumns();
  renderMore();
}

function renderReasons(log) {
  if (!log.length) return;
  $('reasons').hidden = false;
  $('reason-list').replaceChildren(
    ...log.slice(0, 30).map((r) =>
      el('li', {},
        `“${r.reason}” `,
        el('span', { class: 'muted' }, `— ${r.pattern}, ${SCOPE_LABELS[r.scope] || r.scope}`),
        el('span', { class: 'when' }, new Date(r.at).toLocaleString()),
      ),
    ),
  );
}

async function init() {
  const saved = await chrome.storage.local.get({ setupDone: false, rules: {}, reasonLog: [] });
  const wantsSetup = new URLSearchParams(location.search).has('setup');
  mode = wantsSetup || !saved.setupDone ? 'setup' : 'manage';
  try {
    groups = await readHistory();
  } catch (e) {
    groups = [];
    console.error(e);
  }
  for (const g of groups) visits[g.host] = g.visits;

  if (mode === 'setup') {
    shown = Math.min(FIRST_PAGE, groups.length);
    rules = { ...suggestRules(groups.slice(0, shown)), ...saved.rules };
  } else {
    rules = { ...saved.rules };
  }
  renderHeader();
  renderBody();
  if (mode === 'setup' && groups.length === 0) {
    $('status').textContent = 'No browsing history found. Add a few sites by hand to get started.';
  }
  renderReasons(saved.reasonLog);
}

init();
