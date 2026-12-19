// The frame around every full page: menu on the left with the focus session under it.
import { send, el } from './ui.js';
import { t, tn } from './i18n.js';

const ICONS = {
  dashboard: 'M4 20V10m5.5 10V4M15 20v-7m5 7V8',
  lists: 'M4 6h3M4 12h3M4 18h3M11 6h9M11 12h9M11 18h9',
  review: 'M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0',
  settings: 'M4 7h9m5 0h2M4 17h2m5 0h9M15.5 4.5v5M8.5 14.5v5',
};
const MENU = [
  ['dashboard', 'Overview'],
  ['lists', 'My lists'],
  ['review', 'Sessions'],
  ['settings', 'Settings'],
];

function icon(path) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  for (const [k, v] of Object.entries({ d: path, fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' })) p.setAttribute(k, v);
  svg.append(p);
  return svg;
}

const START_MINUTES = 25;

function sessionBox() {
  const box = el('div', { class: 'session' });
  let timer;
  const draw = async () => {
    clearInterval(timer);
    const { session } = await chrome.storage.local.get({ session: null });
    if (!session || Date.now() >= session.endsAt) {
      box.replaceChildren(
        el('div', { class: 'muted' }, 'No focus session running'),
        el('button', {
          class: 'primary',
          onclick: async () => { await send({ type: 'start', minutes: START_MINUTES }); draw(); },
        }, t('Start {n} min', { n: START_MINUTES })));
      return;
    }
    const left = el('div', { class: 'big' });
    const tick = () => {
      const s = Math.max(0, Math.ceil((session.endsAt - Date.now()) / 1000));
      left.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
      if (!s) draw();
    };
    tick();
    timer = setInterval(tick, 1000);
    box.replaceChildren(el('div', { class: 'muted' }, 'Focus session'), left,
      el('div', { class: 'muted' }, tn(session.blocked.length, '{n} distracting visit stopped', '{n} distracting visits stopped')));
  };
  draw();
  chrome.storage.onChanged.addListener((c) => { if (c.session) draw(); });
  return box;
}

// Puts `main` inside the frame. During first-run setup there is no menu: one thing at a time.
export function mountShell(current, main, { menu = true } = {}) {
  if (!menu) {
    document.body.replaceChildren(main);
    return;
  }
  document.body.replaceChildren(
    el('div', { class: 'shell' },
      el('aside', { class: 'side' },
        el('div', { class: 'brand' }, el('img', { src: 'icons/icon32.png', alt: '' }), 'FocusFence'),
        el('nav', { 'aria-label': 'FocusFence pages' },
          MENU.map(([page, label]) =>
            el('a', { href: `${page}.html`, 'aria-current': page === current ? 'page' : null }, icon(ICONS[page]), label))),
        sessionBox()),
      main),
  );
}
