// Small UI helpers shared by the extension's pages.
import { loadLang, t, translatePage } from './i18n.js';

// Every page imports this file, so the language is ready before anything is drawn.
await loadLang();
translatePage();
// Follow a language change made in Settings (but don't throw away unsaved first-run choices).
globalThis.chrome?.storage?.onChanged.addListener((c) => {
  if (c.lang && !new URLSearchParams(location.search).has('setup')) location.reload();
});

export const LIST_LABELS = {
  work: { short: 'Work', title: 'Work', sub: 'Always allowed.' },
  distraction: { short: 'Block', title: 'Distractions', sub: 'Blocked during focus sessions.' },
  unsure: { short: 'Not sure', title: 'Not sure yet', sub: "Allowed. You'll be asked about these after a session." },
};

export function send(msg) {
  return chrome.runtime.sendMessage(msg);
}

export function favicon(pattern) {
  const pageUrl = 'https://' + pattern.split('/')[0];
  return chrome.runtime.getURL(`/_favicon/?pageUrl=${encodeURIComponent(pageUrl)}&size=32`);
}

const TRANSLATED = new Set(['title', 'placeholder', 'aria-label']);

// Builds an element. Fixed text and labels are translated here; text with numbers or names in it
// goes through t() where it is written.
export function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') node.className = v;
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else if (k === 'dataset') Object.assign(node.dataset, v);
    else node.setAttribute(k, v === true ? '' : TRANSLATED.has(k) ? t(v) : v);
  }
  for (const c of children.flat(Infinity)) {
    if (c === null || c === undefined || c === false) continue;
    node.append(c instanceof Node ? c : document.createTextNode(t(String(c))));
  }
  return node;
}

// Work / Block / Not sure switch. onPick(list) runs when a different option is chosen.
export function segmented(current, onPick, label) {
  const group = el('div', { class: 'seg', role: 'group', 'aria-label': label || 'Choose list' });
  for (const list of ['work', 'distraction', 'unsure']) {
    group.append(
      el('button', {
        type: 'button',
        dataset: { list },
        'aria-pressed': String(list === current),
        onclick: (e) => {
          e.stopPropagation();
          if (list !== current) onPick(list);
        },
      }, LIST_LABELS[list].short),
    );
  }
  return group;
}

// A titled card. `end` goes in the top right corner.
export function block({ title, sub, end, size = '', id, label }, ...children) {
  return el('section', { class: `block ${size}`.trim(), id, 'aria-label': label || title },
    title ? el('div', { class: 'block-head' },
      el('div', {}, el('h2', {}, title), sub ? el('p', {}, sub) : null),
      end ? el('div', { class: 'end' }, end) : null) : null,
    ...children);
}

export function pageHead(title, sub, ...end) {
  return el('header', { class: 'page-head' },
    el('div', {}, el('h1', {}, title), sub ? el('p', { class: 'muted' }, sub) : null),
    end.length ? el('div', { class: 'actions' }, ...end) : null);
}

// Pick one of a few options: [[value, label], …]
export function picker(options, current, onPick, label) {
  return el('div', { class: 'pick', role: 'group', 'aria-label': label },
    options.map(([value, text]) =>
      el('button', { type: 'button', 'aria-pressed': String(value === current), onclick: () => onPick(value) }, text)));
}
