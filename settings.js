// Settings: the AI helper, time recording, and what is kept where.
import { el, send, block, pageHead, picker } from './ui.js';
import { mountShell } from './shell.js';
import { activeTool, installSteps } from './ai-panel.js';

const main = el('main', { class: 'page narrow' });
let state = {};
let checking = false;
let deleted = false;

const line = (title, sub, control) => el('div', { class: 'line' }, el('div', {}, el('p', {}, title), el('p', {}, sub)), control);

async function check() {
  checking = true;
  render();
  await send({ type: 'aiCheck' }).catch(() => {});
  checking = false;
  await read();
}

async function save(patch) {
  await chrome.storage.local.set(patch);
  await read();
}

function aiBlock() {
  const { aiStatus, aiTool } = state;
  const body = checking
    ? el('p', { class: 'muted' }, 'Looking for AI tools on this computer…')
    : !aiStatus?.ok
      ? installSteps(check, aiStatus?.code === 'wrong_id')
      : el('div', {},
          ['claude', 'codex'].map((id) => {
            const t = aiStatus.tools.find((x) => x.id === id);
            const name = id === 'claude' ? 'Claude' : 'Codex';
            const text = !t ? 'Not installed' : t.signedIn === false ? `Signed out. ${t.signInHelp}` : t.signedIn ? 'Ready' : 'Installed';
            const good = t && t.signedIn !== false;
            return line(name, text, el('span', { class: `tag ${good ? 'work' : ''}` }, good ? 'Available' : 'Not available'));
          }),
          line('Which one to use', activeTool(aiStatus, aiTool) ? `Right now: ${activeTool(aiStatus, aiTool).name}` : 'None is ready yet.',
            picker([['auto', 'Automatic'], ['claude', 'Claude'], ['codex', 'Codex']], aiTool, (v) => save({ aiTool: v }), 'AI tool')),
          el('button', { style: 'margin-top:14px', onclick: check }, 'Check again'));
  return block({ title: 'AI sorting', sub: 'Uses the Claude or Codex command-line tool already on this computer, with your own account.' }, body);
}

function render() {
  main.replaceChildren(
    pageHead('Settings'),
    el('div', { class: 'blocks' },
      aiBlock(),
      block({ title: 'Time recording', sub: 'Feeds the Time charts on the Overview page.' },
        line('Record time per site', "Counts the site in front while you're active. Site names and minutes only, kept on this computer. Incognito windows are never recorded.",
          picker([[true, 'On'], [false, 'Off']], state.trackTime, (v) => save({ trackTime: v }), 'Record time')),
        line('Delete recorded time', deleted ? 'Deleted.' : 'Removes every time record. Your lists stay.',
          el('button', {
            onclick: async () => {
              if (!confirm('Delete all recorded time? This cannot be undone.')) return;
              await send({ type: 'deleteActivity' });
              deleted = true;
              render();
            },
          }, 'Delete'))),
      block({ title: 'What leaves this computer' },
        el('ul', { class: 'facts' },
          el('li', {}, 'Your history, times, lists and reasons stay in this browser.'),
          el('li', {}, 'AI sorting is the one exception, and only when you click the button. It sends the names of sites that are new or in Not sure yet (like “example.com”) to the company behind the tool: Anthropic for Claude, OpenAI for Codex.'),
          el('li', {}, 'Page addresses, titles, visit times and private network names are never sent.'))),
      block({ title: 'Start over' },
        line('Scan my history again', 'Goes through first-time setup. Sites you already sorted keep their list.',
          el('a', { href: 'lists.html?setup=1' }, 'Open setup')))));
}

async function read() {
  state = await chrome.storage.local.get({ aiStatus: null, aiTool: 'auto', trackTime: true });
  render();
}

mountShell('settings', main);
read().then(check);
