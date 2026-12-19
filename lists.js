// First-run setup (sorts your browsing history into lists) and the list editor afterwards.
import { groupHistory, suggestRules, normalizePattern, guessCategory, knownCategory, lookupHost } from './classify.js';
import { placeAiSites, sitesForAi } from './categories.js';
import { LIST_LABELS, send, favicon, el, segmented, block, pageHead } from './ui.js';
import { mountShell } from './shell.js';
import { aiPanel } from './ai-panel.js';
import { count, visitsText } from './stats.js';
import { t, tn } from './i18n.js';

const FIRST_PAGE = 60;
const MORE = 40;
const DAYS = 90;

let mode = 'setup'; // 'setup' (choices stay local until saved) or 'manage' (each change saves)
let rules = {}; // pattern -> 'work' | 'distraction' | 'unsure'
let siteInfo = {}; // site -> { cat, by, list, why }
let visits = {}; // host -> visit count in history
let groups = []; // every site in history, most visited first
let shown = 0; // how many of `groups` the setup screen has offered
let filter = '';
const touched = new Set(); // sites you moved yourself during setup

const main = el('main', { class: 'page' });
const head = el('div');
const banner = el('div', { class: 'blocks' });
const aiSlot = el('div', { class: 'blocks' });
const columns = el('div', { class: 'columns' });
const more = el('div', { class: 'more' });
const status = el('p', { class: 'status', role: 'status' });

async function readHistory() {
  const items = await chrome.history.search({
    text: '', startTime: Date.now() - DAYS * 24 * 60 * 60 * 1000, maxResults: 20000,
  });
  return groupHistory(items);
}

const siteOf = (pattern) => pattern.split('/')[0];
const visitsFor = (pattern) => (pattern.includes('/') ? 0 : visits[pattern] || 0);

// ---------- Changing lists ----------

function setRules(changes) {
  Object.assign(rules, changes);
  if (mode === 'manage') send({ type: 'setRules', rules: changes });
  renderLists();
}

function setRule(pattern, list) {
  touched.add(pattern);
  setRules({ [pattern]: list });
}

function removeRule(pattern) {
  delete rules[pattern];
  if (mode === 'manage') send({ type: 'setRules', remove: [pattern] });
  renderLists();
}

function addSuggestions(newGroups) {
  const added = {};
  for (const [p, list] of Object.entries(suggestRules(newGroups))) if (!(p in rules)) added[p] = list;
  setRules(added);
  return Object.keys(added).length;
}

async function saveSetup() {
  await send({ type: 'setRules', rules, replace: true, setupDone: true });
  mode = 'manage';
  history.replaceState(null, '', 'lists.html');
  mountShell('lists', main);
  renderAll();
  banner.replaceChildren(block({ size: 'accent', title: "You're set.", sub: "Your lists are saved, and changes here now save on their own." },
    el('p', { class: 'small' },
      'Click the FocusFence icon in the toolbar to start a focus session. ',
      "Pin it from the puzzle-piece menu so it's always one click away.")));
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

// ---------- AI ----------

// Sites on your lists first, then the rest of your history, most visited first.
const mySites = () => [...new Set([...Object.keys(rules).map(siteOf), ...groups.slice(0, 400).map((g) => g.host)])];
const panel = aiPanel({
  getHosts: () => sitesForAi(mySites(), siteInfo, rules),
  getUnsure: () => Object.keys(rules).filter((p) => rules[p] === 'unsure' && !p.includes('/')),
  onDone: async () => {
    const saved = await chrome.storage.local.get({ siteInfo: {}, rules: {} });
    siteInfo = saved.siteInfo;
    if (mode === 'setup') applyAiToSetup();
    else rules = saved.rules; // the background worker has already added the new sites
    renderLists();
    panel.redraw();
  },
});

// During setup nothing is saved yet, so the page adds the AI's answers itself. They also replace
// our own weak guesses, but not sites you moved yourself or ones on the built-in list.
function applyAiToSetup() {
  for (const host of Object.keys(rules)) {
    const info = lookupHost(siteInfo, host);
    if (info?.by === 'ai' && info.list && !touched.has(host) && !['work', 'distraction'].includes(knownCategory(host))) rules[host] = info.list;
  }
  for (const [host, list] of Object.entries(placeAiSites(rules, siteInfo))) if (!touched.has(host)) rules[host] = list;
}

// Keep up with changes made elsewhere: the corner card, the Overview page, or the AI.
chrome.storage.onChanged.addListener((c) => {
  if (mode !== 'manage' || !c.rules || JSON.stringify(c.rules.newValue) === JSON.stringify(rules)) return;
  rules = c.rules.newValue || {};
  renderLists();
});

// ---------- The three lists ----------

function card(pattern, list) {
  const host = siteOf(pattern);
  const path = pattern.slice(host.length);
  const n = visitsFor(pattern);
  const node = el('div', { class: 'card', draggable: 'true', dataset: { pattern } },
    el('img', { src: favicon(pattern), alt: '' }),
    el('span', { class: 'name', title: pattern }, host, path ? el('strong', {}, path) : null),
    el('button', { class: 'remove', title: 'Remove', 'aria-label': t('Remove {x}', { x: pattern }), onclick: () => removeRule(pattern) }, '×'),
    el('span', { class: 'meta' }, path ? 'page rule' : n ? visitsText(n) : 'added by you'),
    segmented(list, (to) => setRule(pattern, to), t('List for {x}', { x: pattern })));
  node.addEventListener('dragstart', (e) => {
    e.dataTransfer.setData('text/plain', pattern);
    node.classList.add('dragging');
  });
  node.addEventListener('dragend', () => node.classList.remove('dragging'));
  return node;
}

function column(list) {
  const all = Object.keys(rules).filter((p) => rules[p] === list);
  const entries = all
    .filter((p) => p.includes(filter))
    .sort((a, b) => visitsFor(b) - visitsFor(a) || a.localeCompare(b));
  const col = el('section', { class: 'col', dataset: { list }, 'aria-label': LIST_LABELS[list].title },
    el('div', { class: 'col-head' }, el('span', { class: 'dot' }), el('h2', {}, LIST_LABELS[list].title), el('span', { class: 'count' }, String(all.length))),
    el('p', { class: 'col-sub' }, LIST_LABELS[list].sub),
    el('div', { class: 'cards' }, entries.length
      ? entries.map((p) => card(p, list))
      : el('p', { class: 'empty' }, filter ? 'No match here.' : 'Nothing here yet.')));
  col.addEventListener('dragover', (e) => { e.preventDefault(); col.classList.add('drop'); });
  col.addEventListener('dragleave', (e) => { if (!col.contains(e.relatedTarget)) col.classList.remove('drop'); });
  col.addEventListener('drop', (e) => {
    e.preventDefault();
    col.classList.remove('drop');
    const pattern = e.dataTransfer.getData('text/plain');
    if (pattern in rules && rules[pattern] !== list) setRule(pattern, list);
  });
  return col;
}

function renderLists() {
  panel.redraw(); // the number of sites left to sort may have changed
  columns.replaceChildren(column('work'), column('distraction'), column('unsure'));
}

// ---------- Page ----------

function renderHead() {
  head.replaceChildren(mode === 'setup'
    ? pageHead("Here are the sites you use most",
        t('Your {n} most-visited sites from the last {d} days, sorted into three lists. Fix anything that looks wrong (drag a card, or use its switch), then save.', { n: shown, d: DAYS }),
        el('button', { class: 'primary', onclick: saveSetup }, 'Save my lists'))
    : pageHead('My lists', 'Sites are only blocked while a focus session is running. Changes save on their own.'));
}

function addForm() {
  const input = el('input', { type: 'text', placeholder: 'reddit.com or youtube.com/shorts', 'aria-label': 'Site or page to add' });
  const select = el('select', { 'aria-label': 'Which list' },
    ['distraction', 'work', 'unsure'].map((l) => el('option', { value: l }, LIST_LABELS[l].title)));
  input.addEventListener('input', () => {
    const p = normalizePattern(input.value);
    if (p) select.value = guessCategory(siteOf(p)) || select.value;
  });
  const onsubmit = (e) => {
    e.preventDefault();
    const p = normalizePattern(input.value);
    if (!p) { status.textContent = t("That doesn't look like a web address."); return; }
    setRule(p, select.value);
    status.textContent = t('Added {x} to {list}.', { x: p, list: t(LIST_LABELS[select.value].title) });
    input.value = '';
    input.focus();
  };
  const find = el('button', {
    type: 'button',
    onclick: () => {
      const n = addSuggestions(groups.filter((g) => !(g.host in rules)).slice(0, 30));
      status.textContent = n ? tn(n, 'Added {n} site from your recent history.', 'Added {n} sites from your recent history.') : t('No new sites found.');
    },
  }, 'Add from my history');
  return el('div', {}, el('form', { class: 'add', onsubmit }, input, select, el('button', { type: 'submit', class: 'primary' }, 'Add'),
    mode === 'manage' ? find : null), status);
}

function renderMore() {
  const left = groups.length - shown;
  if (mode !== 'setup' || left <= 0) return more.replaceChildren();
  more.replaceChildren(
    el('p', { class: 'muted small' }, t("{n} other sites you rarely visit. No need to sort them now: you'll be asked when one comes up.", { n: count(left) })),
    el('button', {
      onclick: () => {
        const next = groups.slice(shown, shown + MORE);
        shown += next.length;
        addSuggestions(next);
        renderHead();
        renderMore();
      },
    }, t('Show {n} more', { n: Math.min(MORE, left) })));
}

function renderAll() {
  renderHead();
  const search = el('input', {
    type: 'search', class: 'filter', placeholder: 'Find a site', 'aria-label': 'Find a site', value: filter || null,
    oninput: (e) => { filter = e.target.value.trim().toLowerCase(); renderLists(); },
  });
  aiSlot.replaceChildren(...[
    block({ id: 'ai', title: 'Sort with AI', sub: "Sorts new sites, and ones in Not sure yet, into Work or Distractions.", size: mode === 'manage' ? 'half' : '' }, panel.node),
    mode === 'manage' ? block({ title: 'Add a site', sub: 'A whole site, or one part of it.', size: 'half' }, addForm()) : null].filter(Boolean));
  main.replaceChildren(head,
    el('div', { style: 'display:grid; gap:16px' }, banner, aiSlot,
      el('div', { class: 'blocks' },
        block({ title: 'The three lists', sub: 'Most visited first. Drag a card, or use its switch, to move it.', end: search }, columns, more),
        mode === 'setup' ? block({ title: 'Add a site', sub: 'A whole site, or one part of it.' }, addForm()) : null)));
  renderLists();
  renderMore();
}

async function init() {
  const saved = await chrome.storage.local.get({ setupDone: false, rules: {}, siteInfo: {} });
  const wantsSetup = new URLSearchParams(location.search).has('setup');
  mode = wantsSetup || !saved.setupDone ? 'setup' : 'manage';
  mountShell('lists', main, { menu: mode === 'manage' });
  main.replaceChildren(el('p', { class: 'scan' }, 'Reading your browsing history…'));
  siteInfo = saved.siteInfo;
  try {
    groups = await readHistory();
  } catch (e) {
    console.error(e);
  }
  for (const g of groups) visits[g.host] = g.visits;
  if (mode === 'setup') {
    shown = Math.min(FIRST_PAGE, groups.length);
    rules = { ...suggestRules(groups.slice(0, shown)) };
    applyAiToSetup();
    Object.assign(rules, saved.rules);
    Object.keys(saved.rules).forEach((p) => touched.add(p));
  } else {
    rules = { ...saved.rules };
  }
  renderAll();
  panel.redraw();
  if (mode === 'setup' && !groups.length) status.textContent = t('No browsing history found. Add a few sites by hand to get started.');
  if (location.hash === '#ai') document.getElementById('ai')?.scrollIntoView({ block: 'center' });
}

init();
