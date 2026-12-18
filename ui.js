// Small UI helpers shared by the extension's pages.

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

export function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') node.className = v;
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else if (k === 'dataset') Object.assign(node.dataset, v);
    else node.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) {
    if (c === null || c === undefined || c === false) continue;
    node.append(c instanceof Node ? c : document.createTextNode(String(c)));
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

export function minutes(ms) {
  const m = Math.round(ms / 60000);
  return m < 1 ? '<1 min' : `${m} min`;
}
