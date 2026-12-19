// Charts for the Overview page: plain SVG, no libraries. Every chart has a hover and keyboard
// tooltip, and a table with the same numbers.
import { el, LIST_LABELS } from './ui.js';
import { LIST_ORDER } from './stats.js';
import { t } from './i18n.js';

const NS = 'http://www.w3.org/2000/svg';

function svg(tag, attrs = {}, ...children) {
  const node = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else node.setAttribute(k, v);
  }
  node.append(...children.flat(Infinity).filter((c) => c !== null && c !== undefined));
  return node;
}

// ---------- Tooltip (one, shared) ----------

const tip = el('div', { class: 'tip', role: 'status', hidden: true });

function showTip(target, title, rows) {
  if (!tip.isConnected) document.body.append(tip);
  tip.replaceChildren(
    el('div', { class: 't' }, title),
    ...rows.map(([value, label, list]) =>
      el('div', { class: 'r' }, list ? el('i', { 'data-mark': list }) : null, el('b', {}, value), label ? el('span', {}, label) : null)));
  tip.hidden = false;
  const a = target.getBoundingClientRect();
  const t = tip.getBoundingClientRect();
  const x = Math.min(Math.max(8, a.left + a.width / 2 - t.width / 2), innerWidth - t.width - 8);
  const y = a.top - t.height - 8;
  tip.style.left = `${x}px`;
  tip.style.top = `${y < 8 ? a.bottom + 8 : y}px`;
}

const hideTip = () => { tip.hidden = true; };

// Adds tooltip, click and arrow-key movement to a set of marks. Only one mark is a tab stop.
function interactive(marks, { columns = 1 } = {}) {
  marks.forEach(({ node, title, rows, onPick }, i) => {
    const show = () => showTip(node, title, rows);
    node.setAttribute('tabindex', i === 0 ? '0' : '-1');
    node.setAttribute('role', onPick ? 'button' : 'img');
    node.setAttribute('aria-label', `${title}: ${rows.map(([v, l]) => (l ? `${t(l)} ${v}` : v)).join(', ')}`);
    node.addEventListener('pointerenter', show);
    node.addEventListener('pointerleave', hideTip);
    node.addEventListener('focus', show);
    node.addEventListener('blur', hideTip);
    if (onPick) {
      node.classList.add('clickable');
      node.addEventListener('click', () => { hideTip(); onPick(); });
    }
    node.addEventListener('keydown', (e) => {
      const step = { ArrowRight: columns, ArrowLeft: -columns, ArrowDown: 1, ArrowUp: -1 }[e.key];
      if (onPick && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); hideTip(); onPick(); }
      const next = step && marks[i + step];
      if (!next) return;
      e.preventDefault();
      node.setAttribute('tabindex', '-1');
      next.node.setAttribute('tabindex', '0');
      next.node.focus();
    });
  });
}

// Redraws when the available width changes. draw(width) returns an <svg>.
function responsive(draw) {
  const box = el('div', { class: 'chart' });
  let last = 0;
  new ResizeObserver(([entry]) => {
    const width = Math.floor(entry.contentRect.width);
    if (!width || width === last) return;
    last = width;
    hideTip();
    box.replaceChildren(draw(width));
  }).observe(box);
  return box;
}

export function asTable(head, rows) {
  return el('details', { class: 'as-table' }, el('summary', {}, 'Show as a table'),
    el('div', { class: 'scroll' }, el('table', {},
      el('thead', {}, el('tr', {}, head.map((h) => el('th', { scope: 'col' }, h)))),
      el('tbody', {}, rows.map((r) => el('tr', {}, r.map((c) => el('td', {}, c))))))));
}

export function listLegend() {
  return el('div', { class: 'legend' },
    LIST_ORDER.map((l) => el('span', {}, el('i', { 'data-mark': l }), LIST_LABELS[l].title)));
}

export const splitRows = (split, format) => [
  [format(split.total), 'in total'],
  ...LIST_ORDER.filter((l) => split[l]).map((l) => [format(split[l]), LIST_LABELS[l].title, l]),
];

// ---------- Axis ----------

// Rough width of 11px text; Chinese characters are wider.
const textWidth = (s) => [...s].reduce((n, c) => n + (c > '\u2e80' ? 11.5 : 6.4), 0);

const HOUR = 3600000;
const MINUTE = 60000;

// Round steps for counts, and clock-friendly steps for time.
export function ticks(max, unit) {
  const steps = unit === 'time'
    ? [5, 10, 15, 30, 60, 120, 180, 240, 360, 480, 720].map((m) => m * MINUTE)
    : [1, 2, 5].flatMap((n) => [0, 1, 2, 3, 4, 5].map((p) => n * 10 ** p)).sort((a, b) => a - b);
  const step = steps.find((s) => max / s <= 4) || steps[steps.length - 1];
  const out = [0];
  while (out[out.length - 1] < max) out.push(out[out.length - 1] + step);
  return out.length > 1 ? out : [0, step];
}

const tickText = (v, unit) => {
  if (unit !== 'time') return v.toLocaleString('en-US');
  if (!v) return '0';
  return v < HOUR ? t('{n} min', { n: v / MINUTE }) : t('{h} h', { h: v / HOUR });
};

// ---------- Stacked columns ----------

// Top corners rounded, square where it stands on the axis.
function topRounded(x, y, w, h, r) {
  const q = Math.min(r, w / 2, h);
  return `M${x} ${y + h}V${y + q}Q${x} ${y} ${x + q} ${y}H${x + w - q}Q${x + w} ${y} ${x + w} ${y + q}V${y + h}Z`;
}

// buckets: [{ label, title, work, distraction, unsure, total, onPick? }]
export function stackedColumns(buckets, { unit, format, labelEvery = 1, height = 210 }) {
  return responsive((width) => {
    const scale = ticks(Math.max(...buckets.map((b) => b.total)), unit);
    const top = scale[scale.length - 1];
    const left = 46;
    const bottom = 24;
    const plot = height - bottom - 8;
    const y = (v) => 8 + plot - (v / top) * plot;
    const band = (width - left) / buckets.length;
    const bar = Math.max(3, Math.min(24, band * 0.66));
    const widest = Math.max(...buckets.map((b) => textWidth(b.label))) + 8; // px, at 11px type
    const every = Math.max(labelEvery, Math.ceil(widest / band));
    const marks = [];
    const root = svg('svg', { viewBox: `0 0 ${width} ${height}`, height, role: 'group', 'aria-label': t('Column chart') },
      scale.map((v) => [
        svg('line', { class: v ? 'grid' : 'base', x1: left, x2: width, y1: y(v), y2: y(v) }),
        svg('text', { x: left - 8, y: y(v) + 4, 'text-anchor': 'end' }, tickText(v, unit)),
      ]),
      buckets.map((b, i) => {
        const x = left + i * band + (band - bar) / 2;
        const parts = LIST_ORDER.filter((l) => b[l]);
        let base = 0;
        const shapes = parts.map((l, k) => {
          const gap = k ? 2 : 0; // surface showing between the parts of a stack
          const y0 = y(base) - gap;
          base += b[l];
          const h = Math.max(1, y0 - y(base));
          return svg('path', { class: l, d: topRounded(x, y0 - h, bar, h, k === parts.length - 1 ? 4 : 0) });
        });
        const node = svg('g', { class: 'stack' },
          svg('rect', { class: 'hit', x: left + i * band, y: 8, width: band, height: plot, rx: 4 }), shapes);
        marks.push({ node, title: b.title, rows: splitRows(b, format), onPick: b.onPick });
        return [node, i % every ? null
          : svg('text', { x: left + i * band + band / 2, y: height - 6, 'text-anchor': 'middle' }, b.label)];
      }));
    interactive(marks);
    return root;
  });
}

// ---------- Heatmaps ----------

// Five steps of one hue. A step covers an equal share of the non-empty cells, so a single
// huge day doesn't wash out the rest.
export function heatSteps(values) {
  const v = values.filter((n) => n > 0).sort((a, b) => a - b);
  const cuts = [0.2, 0.4, 0.6, 0.8].map((q) => v[Math.floor(q * v.length)] ?? Infinity);
  const [low, high] = [v[0], v[v.length - 1]];
  return (n) => {
    if (!(n > 0)) return 0;
    if (low === high) return 3;
    return n === high ? 5 : 1 + cuts.filter((c) => n >= c && c > low).length;
  };
}

export function heatLegend() {
  return el('div', { class: 'legend' }, el('span', { class: 'scale' }, t('Less'),
    [0, 1, 2, 3, 4, 5].map((i) => el('i', { style: `background:var(--heat-${i})` })), t('More')));
}

// Cells go column by column, so arrow keys move the way the eye does.
// cells: [{ col, row, value, title, rows, onPick?, chosen?, skip? }]
export function heatmap(cells, { cols, rows, colLabels = {}, rowLabels = {}, left = 40, maxCell = 26, minCell = 8, square = false }) {
  const step = heatSteps(cells.map((c) => c.value));
  return responsive((width) => {
    const w = Math.max(minCell, Math.min(square ? maxCell : 60, (width - left) / cols));
    const h = square ? w : Math.min(maxCell, 24);
    const height = 18 + rows * h;
    const marks = [];
    const root = svg('svg', { viewBox: `0 0 ${width} ${height}`, height, role: 'group', 'aria-label': t('Heatmap') },
      Object.entries(colLabels).map(([c, text]) => svg('text', { x: left + c * w, y: 11 }, text)),
      Object.entries(rowLabels).map(([r, text]) => svg('text', { x: left - 8, y: 18 + r * h + h / 2 + 4, 'text-anchor': 'end' }, text)),
      cells.filter((c) => !c.skip).map((c) => {
        const node = svg('rect', {
          class: `cell${c.chosen ? ' chosen' : ''}`, x: left + c.col * w + 1, y: 18 + c.row * h + 1,
          width: w - 2, height: h - 2, rx: 3, fill: `var(--heat-${step(c.value)})`,
        });
        marks.push({ node, title: c.title, rows: c.rows, onPick: c.onPick });
        return node;
      }));
    interactive(marks, { columns: rows });
    return root;
  });
}

// ---------- Bars with a name on the left (HTML) ----------

// One bar split by list, `size` is its share of the longest bar.
export function splitBar(split, max, title, format) {
  const bar = el('div', { class: 'split', style: `width:${Math.max(1, (split.total / max) * 100)}%` },
    LIST_ORDER.filter((l) => split[l]).map((l) => el('i', { 'data-mark': l, style: `flex:${split[l]}` })));
  const node = el('div', { class: 'bar-hit' }, bar);
  interactive([{ node, title, rows: splitRows(split, format) }]);
  return node;
}
