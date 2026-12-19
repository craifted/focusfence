// Turns raw records into what the charts show. Pure functions, no chrome.* calls.
//
// Both measures share one shape: { '2026-12-18': { 'github.com': { 9: 12, 10: 3 } } }
// (day -> site -> hour of day -> number). The number is visits, or milliseconds for time.

import { isZh, locale, t } from './i18n.js';

const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
export const LIST_ORDER = ['work', 'distraction', 'unsure'];

// ---------- Days ----------

const pad = (n) => String(n).padStart(2, '0');

export function dayKey(t) {
  const d = new Date(t);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function dayDate(key) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d); // local midnight
}

export function addDays(key, n) {
  const d = dayDate(key);
  d.setDate(d.getDate() + n);
  return dayKey(d);
}

export const weekday = (key) => (dayDate(key).getDay() + 6) % 7; // Monday = 0
export const weekdayName = (i) => t(DAY_NAMES[i]);
export const weekdayShort = (i) => t(DAY_NAMES[i].slice(0, 3));

function daysFrom(start, count) {
  return Array.from({ length: count }, (_, i) => addDays(start, i));
}

const fmt = (key, options) => dayDate(key).toLocaleDateString(locale(), options);
export const longDay = (key) => fmt(key, { weekday: 'long', month: 'long', day: 'numeric' });
export const shortDay = (key) => fmt(key, { month: 'short', day: 'numeric' });
export const monthShort = (key) => fmt(key, { month: 'short' });
export const clockTime = (at) => new Date(at).toLocaleTimeString(locale(), { hour: 'numeric', minute: '2-digit' });

// The day, week (Monday to Sunday) or month that contains `anchor`, and the one before it.
export function period(mode, anchor) {
  if (mode === 'day') {
    return { mode, days: [anchor], label: longDay(anchor), before: [addDays(anchor, -1)], beforeName: 'the day before' };
  }
  if (mode === 'week') {
    const start = addDays(anchor, -weekday(anchor));
    return {
      mode, days: daysFrom(start, 7), label: `${shortDay(start)} – ${shortDay(addDays(start, 6))}`,
      before: daysFrom(addDays(start, -7), 7), beforeName: 'the week before',
    };
  }
  const month = (d) => {
    const first = new Date(d.getFullYear(), d.getMonth(), 1);
    return daysFrom(dayKey(first), new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate());
  };
  const d = dayDate(anchor);
  return {
    mode, days: month(d), label: fmt(anchor, { month: 'long', year: 'numeric' }),
    before: month(new Date(d.getFullYear(), d.getMonth() - 1, 1)), beforeName: 'the month before',
  };
}

export function shiftPeriod(p, step) {
  return step < 0 ? p.before[p.before.length - 1] : addDays(p.days[p.days.length - 1], 1);
}

// ---------- Recording ----------

export const activityKey = (t) => `act:${dayKey(t)}`;

export function addActivity(day, host, at, ms) {
  const hour = new Date(at).getHours();
  day[host] = day[host] || {};
  day[host][hour] = (day[host][hour] || 0) + Math.round(ms);
}

export function summarizeSession(s) {
  return {
    startedAt: s.startedAt, endedAt: s.endedAt, minutes: s.minutes, early: s.early,
    blocked: s.blocked.length, unblocks: s.unblocks.length,
  };
}

// ---------- Summaries ----------

const emptySplit = () => ({ total: 0, work: 0, distraction: 0, unsure: 0 });

function add(split, list, n) {
  split.total += n;
  split[list] += n;
}

// Everything one period's charts need. `describe(host)` returns { list, cat, group }.
// While the period is still running, the one before it is only counted up to the same point,
// so "down 20%" never just means "the week isn't over".
export function summarize(data, p, describe, now = Date.now()) {
  const known = new Map();
  const about = (host) => {
    if (!known.has(host)) known.set(host, describe(host));
    return known.get(host);
  };
  const totals = emptySplit();
  const before = emptySplit();
  const buckets = p.mode === 'day'
    ? Array.from({ length: 24 }, (_, hour) => ({ key: String(hour), hour, ...emptySplit() }))
    : p.days.map((key) => ({ key, day: key, ...emptySplit() }));
  const rhythm = Array.from({ length: 7 }, () => Array.from({ length: 24 }, emptySplit));
  const hours = Array.from({ length: 24 }, emptySplit);
  const cats = new Map();
  const sites = new Map();

  p.days.forEach((key, i) => {
    for (const [host, byHour] of Object.entries(data[key] || {})) {
      const { list, cat, group } = about(host);
      for (const [h, n] of Object.entries(byHour)) {
        add(totals, list, n);
        add(buckets[p.mode === 'day' ? h : i], list, n);
        add(rhythm[weekday(key)][h], list, n);
        add(hours[h], list, n);
        if (!cats.has(cat)) cats.set(cat, { cat, group, ...emptySplit() });
        add(cats.get(cat), list, n);
        if (!sites.has(host)) sites.set(host, { host, list, cat, total: 0 });
        sites.get(host).total += n;
      }
    }
  });

  const today = dayKey(now);
  const at = p.days.indexOf(today);
  const hourNow = new Date(now).getHours();
  p.before.forEach((key, i) => {
    if (at >= 0 && i > at) return;
    for (const [host, byHour] of Object.entries(data[key] || {})) {
      for (const [h, n] of Object.entries(byHour)) {
        if (at >= 0 && i === at && Number(h) > hourNow) continue;
        add(before, about(host).list, n);
      }
    }
  });

  const byTotal = (a, b) => b.total - a.total;
  return {
    period: p, totals, before, running: at >= 0, buckets, rhythm, hours,
    cats: [...cats.values()].sort(byTotal),
    sites: [...sites.values()].sort(byTotal),
  };
}

export const share = (part, whole) => (whole ? Math.round((part / whole) * 100) : 0);

export function hourLabel(h) {
  if (isZh()) return `${pad(h)}:00`;
  const n = h % 24;
  return `${n % 12 || 12} ${n < 12 ? 'AM' : 'PM'}`;
}

// "at this point the week before" while the period is still running, else "the week before".
export const whenBefore = (s) => t(s.running ? `at this point ${s.period.beforeName}` : s.period.beforeName);

// The stretch of `size` hours in a row holding the most of one list.
function peak(hours, list, size) {
  let best = { start: 0, n: 0 };
  for (let start = 0; start + size <= 24; start++) {
    let n = 0;
    for (let h = start; h < start + size; h++) n += hours[h][list];
    if (n > best.n) best = { start, n };
  }
  return best;
}

// Short plain sentences about a summary. `unit` is 'visits' or 'time'.
export function findings(s, unit, enough) {
  if (s.totals.total < enough) return [];
  const out = [];
  const time = unit === 'time';
  const a = share(s.totals.distraction, s.totals.total);
  if (s.before.total >= enough) {
    const b = share(s.before.distraction, s.before.total);
    const values = { a, b, when: whenBefore(s) };
    if (Math.abs(a - b) < 3) {
      out.push({ kind: 'flat', text: t(time
        ? 'Distractions took {a}% of your time, about the same as {when}.'
        : 'Distractions took {a}% of your visits, about the same as {when}.', values) });
    } else if (a < b) {
      out.push({ kind: 'good', text: t(time
        ? 'Distractions took {a}% of your time, down from {b}% {when}.'
        : 'Distractions took {a}% of your visits, down from {b}% {when}.', values) });
    } else {
      out.push({ kind: 'watch', text: t(time
        ? 'Distractions took {a}% of your time, up from {b}% {when}.'
        : 'Distractions took {a}% of your visits, up from {b}% {when}.', values) });
    }
  }
  if (s.totals.distraction > 0) {
    const p = peak(s.hours, 'distraction', 2);
    const n = share(p.n, s.totals.distraction);
    if (n >= 20) {
      out.push({ kind: 'watch', text: t(time
        ? '{from} to {to} is when you drift most: {n}% of distracting time. Try a focus session then.'
        : '{from} to {to} is when you drift most: {n}% of distracting visits. Try a focus session then.',
      { from: hourLabel(p.start), to: hourLabel(p.start + 2), n }) });
    }
    const top = s.sites.find((x) => x.list === 'distraction');
    const topShare = share(top.total, s.totals.distraction);
    if (topShare >= 25) {
      out.push({ kind: 'watch', text: t(time
        ? '{site} alone was {n}% of your distracting time.'
        : '{site} alone was {n}% of your distracting visits.', { site: top.host, n: topShare }) });
    }
  }
  if (s.totals.work > 0) {
    const p = peak(s.hours, 'work', 3);
    out.push({ kind: 'good', text: t(time
      ? '{from} to {to} is your strongest work stretch: {n}% of work time.'
      : '{from} to {to} is your strongest work stretch: {n}% of work visits.',
    { from: hourLabel(p.start), to: hourLabel(p.start + 3), n: share(p.n, s.totals.work) }) });
  }
  return out.slice(0, 4);
}

// Daily totals for the panorama: whole weeks, oldest first, ending with the current week.
export function panorama(data, describe, weeks, now = Date.now()) {
  const today = dayKey(now);
  const start = addDays(today, -weekday(today) - 7 * (weeks - 1));
  const known = new Map();
  return daysFrom(start, weeks * 7).map((key) => {
    const cell = { key, future: key > today, ...emptySplit() };
    for (const [host, byHour] of Object.entries(data[key] || {})) {
      if (!known.has(host)) known.set(host, describe(host).list);
      for (const n of Object.values(byHour)) add(cell, known.get(host), n);
    }
    return cell;
  });
}

// Focus sessions that started inside the period.
export function sessionsIn(log, p) {
  const days = new Set(p.days);
  const list = log.filter((s) => days.has(dayKey(s.startedAt)));
  return {
    count: list.length,
    ms: list.reduce((n, s) => n + (s.endedAt - s.startedAt), 0),
    blocked: list.reduce((n, s) => n + s.blocked, 0),
  };
}

// ---------- Formatting ----------

export function duration(ms) {
  const m = Math.round(ms / 60000);
  if (m < 1) return ms > 0 ? t('<1 min') : t('{n} min', { n: 0 });
  if (m < 60) return t('{n} min', { n: m });
  const h = Math.floor(m / 60);
  return m % 60 ? t('{h} h {n} min', { h, n: m % 60 }) : t('{h} h', { h });
}

export const count = (n) => n.toLocaleString('en-US');
export const visitsText = (n) => t(n === 1 ? '{n} visit' : '{n} visits', { n: count(n) });
