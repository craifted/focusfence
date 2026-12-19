// Settings: language, which AI to use, time recording, and what is kept where.
import { el, send, block, pageHead, picker } from './ui.js';
import { mountShell } from './shell.js';
import { AI_STATE, AI_TOOLS, activeTool, installSteps, localTool, signInHelp } from './ai-panel.js';
import { CLOUD_AI } from './cloud-ai.js';
import { LANGUAGES, t } from './i18n.js';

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

function languageBlock() {
  return block({ title: 'Language', sub: 'Applies to every screen, including the popup and the blocked page.' },
    line('Display language', "Automatic follows Chrome's language.",
      picker(LANGUAGES, state.lang, (v) => save({ lang: v }), 'Display language'))); // pages reload themselves
}

// true: ready to use. null: installed, but the tool can't tell us whether it's signed in.
const tag = (ready) => el('span', { class: `tag ${ready ? 'work' : ''}` },
  ready ? 'Available' : ready === null ? 'Installed' : 'Not available');

// Claude and Codex: command-line tools found by the helper.
function commandLineTool(id) {
  const found = localTool(state.aiStatus, id);
  const text = !found ? 'Not installed' : found.signedIn === false ? signInHelp(id) : found.signedIn ? 'Ready' : 'Installed';
  return line(AI_TOOLS[id].name, text, tag(found ? found.signedIn : false));
}

// DeepSeek and Qwen: their command-line tool, or your own API key. A saved key is never shown
// again, only its last characters, and is used instead of the command-line tool.
function cliStatus(id) {
  const { cli } = CLOUD_AI[id];
  const found = localTool(state.aiStatus, id);
  if (!found) return null;
  const text = found.signedIn === false ? signInHelp(id)
    : found.signedIn ? t('Found {x} on this computer, signed in.', { x: cli.command })
      : t('Found {x} on this computer. If it isn\u2019t signed in yet, run {y} in Terminal.', { x: cli.command, y: cli.signIn });
  return el('p', {}, text);
}

function keyTool(id) {
  const { name, regions } = CLOUD_AI[id];
  const key = state.aiKeys[id];
  const cli = cliStatus(id);
  if (key) {
    const region = regions?.find(([v]) => v === state.qwenRegion)?.[1];
    return line(region ? `${name} (${t(region)})` : name,
      cli ? t('Key saved, ending in {x}. Used instead of the command-line tool.', { x: key.slice(-4) }) : t('Key saved, ending in {x}.', { x: key.slice(-4) }),
      el('div', { class: 'actions' }, tag(true), el('button', {
        'aria-label': t('Remove {x}', { x: name }),
        onclick: () => { const { [id]: _, ...rest } = state.aiKeys; save({ aiKeys: rest }); },
      }, 'Remove')));
  }
  const input = el('input', { type: 'password', autocomplete: 'off', spellcheck: 'false', placeholder: 'Paste your API key', 'aria-label': t('API key for {x}', { x: name }) });
  return el('div', { class: 'line' }, el('div', { style: 'flex:1' },
    el('div', { class: 'tool-head' },
      el('div', {},
        el('p', {}, name),
        cli || el('p', {}, t('Not set up. Install {x}, or paste your own API key.', { x: CLOUD_AI[id].cli.command })),
        cli ? el('p', {}, 'Or paste your own API key:') : null),
      tag(cli ? localTool(state.aiStatus, id).signedIn : false)),
    el('form', {
      class: 'key',
      onsubmit: (e) => {
        e.preventDefault();
        const value = input.value.trim();
        if (value) save({ aiKeys: { ...state.aiKeys, [id]: value } });
      },
    },
    regions ? picker(regions, state.qwenRegion, (v) => save({ qwenRegion: v }), 'Region your key was made in') : null,
    input, el('button', { type: 'submit' }, 'Save'))));
}

function aiBlock() {
  const { aiStatus, aiTool } = state;
  const active = activeTool(state);
  return block({ title: 'AI sorting', sub: 'Use a command-line tool already on this computer, or your own API key.' },
    el('div', {},
      checking
        ? el('p', { class: 'muted', style: 'padding-bottom:12px' }, 'Looking for AI tools on this computer…')
        : aiStatus?.ok
          ? ['claude', 'codex'].map(commandLineTool)
          : el('div', { style: 'padding-bottom:14px' }, el('p', {}, 'Command-line tools'), installSteps(check, aiStatus?.code === 'wrong_id')),
      Object.keys(CLOUD_AI).map(keyTool),
      line('Which one to use', active ? t('Right now: {x}', { x: AI_TOOLS[active].name }) : 'None is ready yet.',
        picker([['auto', 'Automatic'], ...Object.entries(AI_TOOLS).map(([id, x]) => [id, x.name])], aiTool, (v) => save({ aiTool: v }), 'AI tool'))),
    el('p', { class: 'small muted', style: 'margin-top:12px' },
      'Keys are saved, unencrypted, in this browser on this computer. Each one is only sent to the company it belongs to.'),
    !checking && aiStatus?.ok ? el('button', { style: 'margin-top:14px', onclick: check }, 'Check again') : null);
}

function render() {
  main.replaceChildren(
    pageHead('Settings'),
    el('div', { class: 'blocks' },
      languageBlock(),
      aiBlock(),
      block({ title: 'Time recording', sub: 'Feeds the Time charts on the Overview page.' },
        line('Record time per site', "Counts the site in front while you're active. Site names and minutes only, kept on this computer. Incognito windows are never recorded.",
          picker([[true, 'On'], [false, 'Off']], state.trackTime, (v) => save({ trackTime: v }), 'Record time')),
        line('Delete recorded time', deleted ? 'Deleted.' : 'Removes every time record. Your lists stay.',
          el('button', {
            onclick: async () => {
              if (!confirm(t('Delete all recorded time? This cannot be undone.'))) return;
              await send({ type: 'deleteActivity' });
              deleted = true;
              render();
            },
          }, 'Delete'))),
      block({ title: 'What leaves this computer' },
        el('ul', { class: 'facts' },
          el('li', {}, 'Your history, times, lists and reasons stay in this browser.'),
          el('li', {}, 'AI sorting is the one exception, and only when you click the button. It sends the names of sites that are new or in Not sure yet (like “example.com”) to the company behind the AI you chose: Anthropic, OpenAI, DeepSeek or Alibaba Cloud (Qwen).'),
          el('li', {}, 'Page addresses, titles, visit times and private network names are never sent.'))),
      block({ title: 'Start over' },
        line('Scan my history again', 'Goes through first-time setup. Sites you already sorted keep their list.',
          el('a', { href: 'lists.html?setup=1' }, 'Open setup')))));
}

async function read() {
  state = await chrome.storage.local.get({ ...AI_STATE, trackTime: true, lang: 'auto' });
  render();
}

mountShell('settings', main);
read().then(check);
