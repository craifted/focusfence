// Toolbar popup: start a focus session, see time left, end early, and a glance at today.
import { describeSite } from './categories.js';
import { send, el, LIST_LABELS } from './ui.js';
import { t, tn } from './i18n.js';
import { activityKey, dayKey, duration, LIST_ORDER, period, share, summarize } from './stats.js';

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

function links() {
  return el('div', { class: 'links' },
    [['Overview', 'dashboard.html'], ['My lists', 'lists.html'], ['Sessions', 'review.html']].map(([label, page]) =>
      el('button', { onclick: () => openPage(page) }, label)));
}

const part = (...children) => el('section', { class: 'part' }, ...children);

// Today's recorded time, split by list.
function today(day, rules, siteInfo, trackTime) {
  const key = dayKey(Date.now());
  const { totals } = summarize({ [key]: day }, period('day', key), (host) => describeSite(host, rules, siteInfo));
  if (!totals.total) {
    return part(el('h2', {}, 'Today'),
      el('p', { class: 'stats' }, trackTime ? 'No time recorded yet today.' : 'Time recording is off.'));
  }
  return part(
    el('div', { class: 'today' }, el('h2', {}, 'Today'), el('span', {}, t('{x} of browsing', { x: duration(totals.total) }))),
    el('div', { class: 'split' }, LIST_ORDER.filter((l) => totals[l]).map((l) => el('i', { 'data-mark': l, style: `flex:${totals[l]}` }))),
    el('div', { class: 'legend' }, LIST_ORDER.filter((l) => totals[l]).map((l) =>
      el('span', {}, el('i', { 'data-mark': l }), `${t(LIST_LABELS[l].title)} ${share(totals[l], totals.total)}%`))));
}

function clock(ms) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(total / 60);
  const s = String(total % 60).padStart(2, '0');
  return `${m}:${s}`;
}

async function render() {
  clearInterval(timer);
  const key = activityKey(Date.now());
  const { setupDone, rules, session, siteInfo, trackTime, [key]: day } = await chrome.storage.local.get({
    setupDone: false, rules: {}, session: null, siteInfo: {}, trackTime: true, [key]: {},
  });
  const blockedCount = Object.values(rules).filter((l) => l === 'distraction').length;

  if (!setupDone) {
    app.replaceChildren(
      brand(),
      part(
        el('h2', {}, "Let's set up your lists"),
        el('p', { class: 'muted' },
          "FocusFence looks at the sites you've visited and makes a first guess at which ones are work and which are distractions. You just fix the mistakes."),
        el('button', { class: 'primary wide', onclick: () => openPage('lists.html?setup=1') }, 'Scan my browsing history')),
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
      part(el('h2', {}, 'Start a focus session'),
      el('div', { class: 'chips' },
        [[25, 'quick'], [50, 'deep work'], [90, 'long']].map(([m, label]) =>
          el('button', { onclick: () => start(m) }, t('{n} min', { n: m }), el('small', {}, label)))),
      el('form', {
        class: 'custom',
        onsubmit: (e) => {
          e.preventDefault();
          const m = Math.min(240, Math.max(5, Number(custom.value) || 30));
          start(m);
        },
      }, 'Or', custom, 'minutes', el('button', { type: 'submit' }, 'Start')),
      el('p', { class: 'stats' }, tn(blockedCount, '{n} site will be blocked.', '{n} sites will be blocked.'))),
      today(day, rules, siteInfo, trackTime),
      links(),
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
        el('p', { class: 'muted' }, t('End now? You have {n} minutes left.', { n: Math.ceil((session.endsAt - Date.now()) / 60000) })),
        el('div', { class: 'two' },
          el('button', { class: 'primary', onclick: () => { confirmingEnd = false; render(); } }, 'Keep going'),
          el('button', { onclick: async () => { confirmingEnd = false; await send({ type: 'end' }); window.close(); } }, 'End session')))
    : el('button', { class: 'wide', onclick: () => { confirmingEnd = true; render(); } }, 'End early');

  app.replaceChildren(
    brand(),
    part(el('p', { class: 'stats center' }, 'Focus session running'),
    timerEl,
    el('p', { class: 'stats center' },
      tn(session.blocked.length, '{a} sites blocked · {n} visit stopped', '{a} sites blocked · {n} visits stopped', { a: blockedCount })),
    endArea),
    today(day, rules, siteInfo, trackTime),
    links(),
  );
}

render();
