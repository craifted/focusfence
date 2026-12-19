// The "Sort with AI" block, shared by the lists page and Settings.
import { el, send } from './ui.js';
import { count } from './stats.js';

const PROVIDER = { claude: 'Anthropic', codex: 'OpenAI' };

export function installSteps(onCheck, wrongId) {
  return el('div', { class: 'small' },
    el('p', {}, wrongId
      ? 'The helper is installed for a different copy of FocusFence. Connect this copy:'
      : 'A small helper lets FocusFence use the Claude or Codex command-line tool on this computer. Set it up once:'),
    el('ol', { style: 'margin:8px 0 10px; padding-left:20px' },
      el('li', {}, 'Open the ', el('strong', {}, 'focusfence'), ' folder, then ', el('strong', {}, 'bridge'), '.'),
      el('li', {}, 'On a Mac, double-click ', el('strong', {}, 'install.command'), '. If macOS blocks it, or on Linux, run this in that folder: ',
        el('code', {}, `python3 install.py ${chrome.runtime.id}`)),
      el('li', {}, 'Come back and click Check again.')),
    el('button', { onclick: onCheck }, 'Check again'));
}

// Which tool would be used: your choice, or the first one that is signed in.
export function activeTool(status, wanted) {
  const tools = (status?.ok && status.tools) || [];
  const pool = wanted && wanted !== 'auto' ? tools.filter((t) => t.id === wanted) : tools;
  return pool.find((t) => t.signedIn) || pool.find((t) => t.signedIn === null) || null;
}

// getHosts() returns the sites to sort, getUnsure() the ones now on Not sure yet; onDone() runs when new results are in.
export function aiPanel({ getHosts, getUnsure = () => [], onDone }) {
  const box = el('div');
  let state = {};
  let checking = false;

  const check = async () => {
    checking = true;
    draw();
    await send({ type: 'aiCheck' }).catch(() => {});
    checking = false;
    await read();
  };
  const start = async () => {
    const hosts = getHosts();
    const { aiTool } = state;
    state.aiJob = { state: 'running', total: hosts.length, done: 0 };
    draw();
    await send({ type: 'aiSort', hosts, unsure: getUnsure(), tool: aiTool === 'auto' ? undefined : aiTool }).catch(() => {});
    await read();
    onDone?.();
  };

  function draw() {
    const { aiStatus, aiJob, aiTool } = state;
    if (aiStatus === undefined) return; // saved status not read yet
    if (aiJob?.state === 'running') {
      const part = aiJob.total ? aiJob.done / aiJob.total : 0;
      box.replaceChildren(
        el('p', {}, `Sorting ${count(aiJob.total)} sites… ${count(aiJob.done)} done. You can leave this page.`),
        el('div', { class: 'meter', style: 'margin-top:10px' }, el('i', { style: `width:${Math.max(4, part * 100)}%` })));
      return;
    }
    if (checking) return box.replaceChildren(el('p', { class: 'muted' }, 'Looking for AI tools on this computer…'));
    if (!aiStatus || !aiStatus.ok) {
      return box.replaceChildren(installSteps(check, aiStatus?.code === 'wrong_id'));
    }
    const tool = activeTool(aiStatus, aiTool);
    if (!tool) {
      const out = aiStatus.tools.filter((t) => t.signedIn === false);
      return box.replaceChildren(
        el('p', {}, out.length ? `${out.map((t) => t.name).join(' and ')} found, but signed out.` : 'No AI tool found. Install Claude Code or Codex, then run the helper setup again.'),
        ...out.map((t) => el('p', { class: 'small muted' }, `${t.name}: ${t.signInHelp}`)),
        el('button', { style: 'margin-top:10px', onclick: check }, 'Check again'));
    }
    const n = getHosts().length;
    box.replaceChildren(...[
      n
        ? el('div', { class: 'actions' },
            el('button', { class: 'primary', onclick: start }, `Sort ${count(n)} ${n === 1 ? 'site' : 'sites'} with ${tool.name}`),
            el('span', { class: 'small muted', style: 'flex:1; min-width:260px' },
              `Sends only these site names (like “example.com”) to ${PROVIDER[tool.id]} through your ${tool.name} account. Never page addresses, titles or visit times.`))
        : el('p', { class: 'muted' }, `Nothing left to sort. ${tool.name} is ready for new sites.`),
      aiJob?.state === 'error' ? el('p', { class: 'status', role: 'alert' }, `Last run stopped: ${aiJob.error}`) : null,
      aiJob?.state === 'done' && aiJob.total ? el('p', { class: 'status' }, `Last run sorted ${count(aiJob.sorted)} of ${count(aiJob.total)} sites.`) : null].filter(Boolean));
  }

  async function read() {
    state = await chrome.storage.local.get({ aiStatus: null, aiJob: null, aiTool: 'auto' });
    draw();
  }

  chrome.storage.onChanged.addListener((c) => {
    if (c.aiJob || c.aiStatus || c.aiTool) read();
    if (c.aiJob?.newValue?.state !== 'running' && c.aiJob?.oldValue?.state === 'running') onDone?.();
  });
  read().then(() => { if (state.aiJob?.state !== 'running') check(); });
  return { node: box, redraw: draw };
}
