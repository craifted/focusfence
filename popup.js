// Toolbar popup: start a focus session, see time left, end early.
import { send, el } from './ui.js';

const app = document.getElementById('app');
let timer = null;
let confirmingEnd = false;

function openPage(path) {
  chrome.tabs.create({ url: path });
  window.close();
}

function brand() {
  return el('div', { class: 'brand' }, el('img', { src: 'icons/icon32.png', alt: '' }), 'FocusFence');
}

function links(showReview) {
  return el('div', { class: 'links' },
    el('button', { class: 'link', onclick: () => openPage('lists.html') }, 'Edit my lists'),
    showReview ? el('button', { class: 'link', onclick: () => openPage('review.html') }, 'Last session') : null,
  );
}

function clock(ms) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(total / 60);
  const s = String(total % 60).padStart(2, '0');
  return `${m}:${s}`;
}

async function render() {
  clearInterval(timer);
  const { setupDone, rules, session, lastSession } = await chrome.storage.local.get({
    setupDone: false, rules: {}, session: null, lastSession: null,
  });
  const blockedCount = Object.values(rules).filter((l) => l === 'distraction').length;

  if (!setupDone) {
    app.replaceChildren(
      brand(),
      el('h2', {}, "Let's set up your lists"),
      el('p', { class: 'muted' },
        "FocusFence looks at the sites you've visited and makes a first guess at which ones are work and which are distractions. You just fix the mistakes."),
      el('button', { class: 'primary wide', onclick: () => openPage('lists.html?setup=1') }, 'Scan my browsing history'),
    );
    return;
  }

  if (!session) {
    const start = async (minutes) => {
      await send({ type: 'start', minutes });
      render();
    };
    const custom = el('input', { type: 'number', min: '5', max: '240', value: '30', 'aria-label': 'Custom minutes' });
    app.replaceChildren(
      brand(),
      el('h2', {}, 'Start a focus session'),
      el('div', { class: 'chips' },
        [[25, 'quick'], [50, 'deep work'], [90, 'long']].map(([m, label]) =>
          el('button', { onclick: () => start(m) }, `${m} min`, el('small', {}, label)))),
      el('form', {
        class: 'custom',
        onsubmit: (e) => {
          e.preventDefault();
          const m = Math.min(240, Math.max(5, Number(custom.value) || 30));
          start(m);
        },
      }, 'Or', custom, 'minutes', el('button', { type: 'submit' }, 'Start')),
      el('p', { class: 'stats' }, `${blockedCount} sites will be blocked.`),
      links(!!lastSession),
    );
    return;
  }

  const timerEl = el('div', { class: 'timer', 'aria-live': 'off' }, clock(session.endsAt - Date.now()));
  const tick = () => {
    const left = session.endsAt - Date.now();
    timerEl.textContent = clock(left);
    if (left <= 0) render();
  };
  timer = setInterval(tick, 1000);

  const endArea = confirmingEnd
    ? el('div', { class: 'confirm' },
        el('p', { class: 'muted' }, `End now? You have ${Math.ceil((session.endsAt - Date.now()) / 60000)} minutes left.`),
        el('div', { class: 'row' },
          el('button', { class: 'primary', onclick: () => { confirmingEnd = false; render(); } }, 'Keep going'),
          el('button', { onclick: async () => { confirmingEnd = false; await send({ type: 'end' }); window.close(); } }, 'End session')))
    : el('button', { class: 'wide', onclick: () => { confirmingEnd = true; render(); } }, 'End early');

  app.replaceChildren(
    brand(),
    el('p', { class: 'stats' }, 'Focus session running'),
    timerEl,
    el('p', { class: 'stats' },
      `${blockedCount} sites blocked · ${session.blocked.length} ${session.blocked.length === 1 ? 'visit' : 'visits'} stopped`),
    endArea,
    links(!!lastSession),
  );
}

render();
