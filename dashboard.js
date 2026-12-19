// Overview: where your browsing goes, by day, week and month.
import { CATEGORIES, GROUPS, describeSite, sitesForAi } from './categories.js';
import { block, el, favicon, pageHead, picker, segmented, send } from './ui.js';
import { mountShell } from './shell.js';
import { asTable, heatLegend, heatmap, listLegend, splitBar, splitRows, stackedColumns } from './charts.js';
import {
  addDays, count, dayKey, duration, findings, hourLabel, longDay, panorama, period, sessionsIn, share,
  monthShort, shiftPeriod, shortDay, summarize, visitsText, weekday, weekdayName, weekdayShort, whenBefore,
} from './stats.js';
import { t, tn } from './i18n.js';
import { DAYS, loadActivity, loadVisits } from './visits.js';

const WEEKS = 13;
const SITES_SHOWN = 14;
const ENOUGH = { visits: 20, time: 10 * 60000 }; // below this, patterns are mostly noise

const main = el('main', { class: 'page' });
let records = { visits: {}, time: {} };
let saved = {};
let unit = 'visits';
let mode = 'week';
let anchor = dayKey(Date.now());
let allSites = false;

const format = () => (unit === 'time' ? duration : visitsText);
const shortFormat = () => (unit === 'time' ? duration : count);

const describe = (host) => describeSite(host, saved.rules, saved.siteInfo);

function go(patch) {
  if (patch.unit) unit = patch.unit;
  if (patch.mode) mode = patch.mode;
  if (patch.anchor) anchor = patch.anchor;
  allSites = false;
  render();
}

// ---------- Blocks ----------

function controls(p) {
  const today = dayKey(Date.now());
  const isNow = p.days.includes(today);
  const oldest = addDays(today, -(WEEKS * 7));
  const step = (text, label, to, off) =>
    el('button', { 'aria-label': label, disabled: off, onclick: () => go({ anchor: to }) }, text);
  return el('div', { class: 'controls' },
    picker([['day', 'Day'], ['week', 'Week'], ['month', 'Month']], mode, (m) => go({ mode: m }), 'Period'),
    el('div', { class: 'stepper' },
      step('‹', 'Previous', shiftPeriod(p, -1), p.days[0] <= oldest),
      el('strong', {}, p.label),
      step('›', 'Next', shiftPeriod(p, 1), isNow)),
    isNow ? null : el('button', { onclick: () => go({ anchor: today }) }, { day: 'Today', week: 'This week', month: 'This month' }[mode]),
    picker([['visits', 'Visits'], ['time', 'Time']], unit, (u) => go({ unit: u }), 'Measure'));
}

function tile(label, value, detail) {
  return el('div', { class: 'tile' },
    el('div', { class: 'l' }, label), el('div', { class: 'n' }, value), el('div', { class: 'd' }, detail));
}

// "1,241 at this point the week before"
function versus(s, value) {
  return s.before.total
    ? t('{x} {when}', { x: value, when: whenBefore(s) })
    : t('nothing recorded {when}', { when: t(s.period.beforeName) });
}
const change = (s, list) => versus(s, `${share(s.before[list], s.before.total)}%`);

const MARKS = { good: '✓', watch: '!', flat: '=' };

function glance(s) {
  const f = shortFormat();
  const sessions = sessionsIn(saved.sessionLog, s.period);
  const found = findings(s, unit, ENOUGH[unit]);
  return block({ title: 'At a glance', sub: s.period.label },
    el('div', { class: 'tiles' },
      tile(unit === 'time' ? 'Browsing time' : 'Page visits', f(s.totals.total), versus(s, f(s.before.total))),
      tile('Work', `${share(s.totals.work, s.totals.total)}%`, change(s, 'work')),
      tile('Distractions', `${share(s.totals.distraction, s.totals.total)}%`, change(s, 'distraction')),
      tile('Focus sessions', duration(sessions.ms),
        sessions.count
          ? tn(sessions.count, '{n} session, {m} distracting visits stopped', '{n} sessions, {m} distracting visits stopped', { m: sessions.blocked })
          : 'none in this period')),
    found.length
      ? el('ul', { class: 'found' }, found.map((x) => el('li', { class: x.kind }, el('i', { 'aria-hidden': 'true' }, MARKS[x.kind]), x.text)))
      : el('p', { class: 'empty', style: 'margin-top:10px' }, 'Not enough recorded here yet to point out patterns.'));
}

function overTime(s) {
  const f = format();
  const day = mode === 'day';
  const buckets = s.buckets.map((b) => ({
    ...b,
    label: day ? hourLabel(b.hour) : mode === 'week' ? `${weekdayShort(weekday(b.day))} ${Number(b.day.slice(8))}` : String(Number(b.day.slice(8))),
    title: day ? t('{from} to {to}', { from: hourLabel(b.hour), to: hourLabel(b.hour + 1) }) : longDay(b.day),
    onPick: day || !b.total ? null : () => go({ mode: 'day', anchor: b.day }),
  }));
  return block({
    title: day ? 'Hour by hour' : 'Day by day',
    sub: day ? 'Each column is one hour.' : 'Each column is one day. Click one to open it.',
    end: listLegend(),
  },
  stackedColumns(buckets, { unit, format: f, labelEvery: day ? 3 : 1 }),
  asTable([day ? 'Hour' : 'Date', 'Work', 'Distractions', 'Not sure yet', 'Total'],
    buckets.filter((b) => b.total).map((b) => [b.title, ...[b.work, b.distraction, b.unsure, b.total].map(shortFormat())])));
}

function rhythm(s) {
  const f = format();
  const cells = [];
  for (let h = 0; h < 24; h++) {
    for (let d = 0; d < 7; d++) {
      const v = s.rhythm[d][h];
      cells.push({ col: h, row: d, value: v.total, title: `${weekdayName(d)} ${t('{from} to {to}', { from: hourLabel(h), to: hourLabel(h + 1) })}`, rows: splitRows(v, f) });
    }
  }
  const hours = Object.fromEntries([0, 3, 6, 9, 12, 15, 18, 21].map((h) => [h, hourLabel(h)]));
  const days = Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((d) => [d, weekdayShort(d)]));
  return block({ title: 'Your rhythm', sub: 'Which hours of which days you browse most.', end: heatLegend() },
    heatmap(cells, { cols: 24, rows: 7, colLabels: hours, rowLabels: days }),
    asTable(['Weekday', ...Array.from({ length: 24 }, (_, h) => hourLabel(h))],
      s.rhythm.map((row, d) => [weekdayName(d), ...row.map((v) => (v.total ? shortFormat()(v.total) : '·'))])));
}

function categories(s) {
  const f = format();
  const max = Math.max(...s.cats.map((c) => c.total), 1);
  const groups = Object.entries(GROUPS)
    .map(([id, name]) => {
      const cats = s.cats.filter((c) => c.group === id);
      return { id, name, cats, total: cats.reduce((n, c) => n + c.total, 0) };
    })
    .filter((g) => g.total)
    .sort((a, b) => (a.id === 'other') - (b.id === 'other') || b.total - a.total);
  const other = groups.find((g) => g.id === 'other');
  const waiting = other ? sitesForAi(s.sites.filter((x) => x.cat === 'other').map((x) => x.host), saved.siteInfo, saved.rules).length : 0;
  return block({ title: 'What it was for', sub: 'Categories, split by Work, Distractions and Not sure yet.', size: 'half' },
    groups.length ? null : el('p', { class: 'empty' }, 'Nothing recorded for this period.'),
    groups.map((g) => el('div', { class: 'group' },
      el('h3', {}, g.name, el('span', {}, `${share(g.total, s.totals.total)}%`)),
      g.cats.map((c) => el('div', { class: 'bar-row' },
        el('span', { title: CATEGORIES[c.cat].label }, g.id === 'other' ? 'Other sites' : CATEGORIES[c.cat].label),
        splitBar(c, max, t(CATEGORIES[c.cat].label), f),
        el('span', {}, shortFormat()(c.total)))))),
    waiting
      ? el('div', { class: 'foot' },
          el('span', { class: 'muted small' }, tn(waiting, '{n} site has no category yet.', '{n} sites have no category yet.', { n: count(waiting) })),
          el('a', { href: 'lists.html#ai' }, 'Sort them with AI'))
      : null);
}

function topSites(s) {
  const shown = allSites ? s.sites.slice(0, 50) : s.sites.slice(0, SITES_SHOWN);
  return block({ title: 'Top sites', sub: 'In the wrong list? Fix it here.', size: 'half' },
    shown.length ? null : el('p', { class: 'empty' }, 'Nothing recorded for this period.'),
    el('div', { class: 'rows' }, shown.map((x) =>
      el('div', { class: 'row site' },
        el('img', { src: favicon(x.host), alt: '' }),
        el('span', { class: 'name', title: `${x.host}: ${t(CATEGORIES[x.cat].label)}` }, x.host),
        el('span', { class: 'amount' }, shortFormat()(x.total)),
        segmented(x.list, async (to) => {
          saved.rules[x.host] = to;
          await send({ type: 'setRules', rules: { [x.host]: to } });
          render();
        }, t('List for {x}', { x: x.host }))))),
    s.sites.length > SITES_SHOWN
      ? el('div', { class: 'foot' },
          el('span', { class: 'muted small' }, t('{n} sites in all', { n: count(s.sites.length) })),
          el('button', { class: 'link', onclick: () => { allSites = !allSites; render(); } }, allSites ? 'Show fewer' : 'Show more'))
      : null);
}

function panoramaBlock(p) {
  const f = format();
  const days = panorama(records[unit], describe, WEEKS);
  const months = {};
  days.forEach((d, i) => {
    const firstWeek = i === 0 && Number(d.key.slice(8)) <= 21;
    if (Number(d.key.slice(8)) === 1 || firstWeek) months[Math.floor(i / 7)] = monthShort(d.key);
  });
  const cells = days.map((d, i) => ({
    col: Math.floor(i / 7), row: i % 7, value: d.total, skip: d.future, title: longDay(d.key),
    rows: splitRows(d, f), chosen: p.days.includes(d.key), onPick: () => go({ mode: 'day', anchor: d.key }),
  }));
  const past = days.filter((d) => !d.future);
  const weeks = Array.from({ length: WEEKS }, (_, w) => {
    const b = { label: shortDay(days[w * 7].key), title: t('Week of {x}', { x: shortDay(days[w * 7].key) }), total: 0, work: 0, distraction: 0, unsure: 0 };
    for (const d of days.slice(w * 7, w * 7 + 7)) for (const k of ['total', 'work', 'distraction', 'unsure']) b[k] += d[k];
    b.onPick = () => go({ mode: 'week', anchor: days[w * 7].key });
    return b;
  });
  return block({ title: t('The last {n} weeks', { n: WEEKS }), sub: 'Click a day or a week to open it. Outlined days are the period below.', end: heatLegend() },
    el('div', { class: 'wide' },
      el('div', {}, heatmap(cells, {
        cols: WEEKS, rows: 7, square: true, maxCell: 24, colLabels: months, rowLabels: Object.fromEntries([0, 2, 4, 6].map((d) => [d, weekdayShort(d)])),
      })),
      el('div', {}, stackedColumns(weeks, { unit, format: f, height: 186 }))),
    el('div', { class: 'foot' }, el('span'), listLegend()),
    asTable(['Date', 'Work', 'Distractions', 'Not sure yet', 'Total'],
      past.filter((d) => d.total).reverse().map((d) => [longDay(d.key), ...[d.work, d.distraction, d.unsure, d.total].map(shortFormat())])));
}

// ---------- Page ----------

function note() {
  if (unit === 'visits') return t("Visits come from Chrome's history on this computer, which goes back {n} days.", { n: DAYS });
  if (!saved.trackTime) return 'Time recording is off. You can turn it on in Settings.';
  const first = Object.keys(records.time).sort()[0];
  return first
    ? t("Time is recorded while a site is in front and you're active, since {x}.", { x: shortDay(first) })
    : 'FocusFence has just started recording time. Check back later today, or look at Visits.';
}

function render() {
  const p = period(mode, anchor);
  const s = summarize(records[unit], p, describe);
  main.replaceChildren(
    pageHead('Overview', note()),
    el('div', { class: 'blocks' }, panoramaBlock(p)),
    el('div', { style: 'height:24px' }),
    controls(p),
    el('div', { class: 'blocks' },
      glance(s), overTime(s), mode === 'day' ? null : rhythm(s), categories(s), topSites(s)));
}

async function init() {
  mountShell('dashboard', main);
  const fill = el('i', { style: 'width:0%' });
  main.replaceChildren(pageHead('Overview'),
    el('div', { class: 'loading' }, 'Reading your history…', el('div', { class: 'meter' }, fill)));
  saved = await chrome.storage.local.get({ rules: {}, siteInfo: {}, sessionLog: [], trackTime: true });
  const [visits, time] = await Promise.all([
    loadVisits((part) => { fill.style.width = `${Math.round(part * 100)}%`; }),
    loadActivity(),
  ]);
  records = { visits, time };
  render();
}

init();
