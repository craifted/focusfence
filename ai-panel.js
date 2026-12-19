// The "Sort with AI" block, shared by the lists page and Settings.
import { el, send } from './ui.js';
import { count } from './stats.js';
import { CLOUD_AI } from './cloud-ai.js';
import { t, tn } from './i18n.js';

// Every AI FocusFence can use. Automatic tries them in this order.
export const AI_TOOLS = {
  claude: { name: 'Claude', company: 'Anthropic', signIn: 'claude auth login' },
  codex: { name: 'Codex', company: 'OpenAI', signIn: 'codex login' },
  ...CLOUD_AI,
};
const helperId = (id) => CLOUD_AI[id]?.cli.id || id;
const signInCommand = (id) => (CLOUD_AI[id] ? CLOUD_AI[id].cli.signIn : AI_TOOLS[id].signIn);
export const signInHelp = (id) => t('Signed out. Open Terminal, run: {x}', { x: signInCommand(id) });

// What the helper found for this AI's command-line tool, if anything.
export function localTool(aiStatus, id) {
  return ((aiStatus?.ok && aiStatus.tools) || []).find((x) => x.id === helperId(id)) || null;
}

export function installSteps(onCheck, wrongId) {
  return el('div', { class: 'small' },
    el('p', {}, wrongId
      ? 'The helper is installed for a different copy of FocusFence. Connect this copy:'
      : 'A small helper lets FocusFence use AI command-line tools on this computer (Claude, Codex, DeepSeek or Qwen). Set it up once:'),
    el('ol', { style: 'margin:8px 0 10px; padding-left:20px' },
      el('li', {}, 'Open the ', el('strong', {}, 'focusfence'), ' folder, then ', el('strong', {}, 'bridge'), '.'),
      el('li', {}, 'On a Mac, double-click ', el('strong', {}, 'install.command'), '. If macOS blocks it, or on Linux, run this in that folder: ',
        el('code', {}, `python3 install.py ${chrome.runtime.id}`)),
      el('li', {}, 'Come back and click Check again.')),
    el('button', { onclick: onCheck }, 'Check again'));
}

// What each AI needs is in storage: the helper's last answer, and any saved API keys.
export const AI_STATE = { aiStatus: null, aiJob: null, aiTool: 'auto', aiKeys: {}, qwenRegion: 'china' };

// Which AI would be used: your choice, or the first one that's ready. One that is known to be
// signed in comes before one that only might be. Returns its id, or null.
export function activeTool({ aiStatus, aiTool, aiKeys }) {
  const signedIn = (id) => (id in CLOUD_AI && aiKeys[id] ? true : localTool(aiStatus, id)?.signedIn);
  const ids = aiTool === 'auto' ? Object.keys(AI_TOOLS) : [aiTool];
  return ids.find((id) => signedIn(id)) || ids.find((id) => signedIn(id) === null) || null;
}

function whatWentWrong(job) {
  const x = AI_TOOLS[job.tool]?.name || 'AI';
  return {
    bad_key: t("{x} didn't accept your API key. Check it in Settings.", { x }),
    no_key: t('No API key saved for {x}. Add one in Settings.', { x }),
    no_credit: t('Your {x} account is out of credit.', { x }),
    rate_limit: t('{x} is busy right now. Try again in a minute.', { x }),
    network: t("Couldn't reach {x}. Check your internet connection.", { x }),
    timeout: t('{x} took too long to answer. Try again.', { x }),
    signed_out: `${t('{x} is signed out.', { x })} ${signInHelp(job.tool)}`,
    interrupted: t('Sorting was interrupted. Run it again to finish the rest.'),
  }[job.code] || job.error;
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
    const tool = activeTool(state);
    state.aiJob = { state: 'running', total: hosts.length, done: 0 };
    draw();
    await send({ type: 'aiSort', hosts, unsure: getUnsure(), tool }).catch(() => {});
    await read();
    onDone?.();
  };

  function draw() {
    const { aiStatus, aiJob } = state;
    if (aiStatus === undefined) return; // saved status not read yet
    if (aiJob?.state === 'running') {
      const part = aiJob.total ? aiJob.done / aiJob.total : 0;
      box.replaceChildren(
        el('p', {}, t('Sorting {n} sites… {d} done. You can leave this page.', { n: count(aiJob.total), d: count(aiJob.done) })),
        el('div', { class: 'meter', style: 'margin-top:10px' }, el('i', { style: `width:${Math.max(4, part * 100)}%` })));
      return;
    }
    const tool = activeTool(state);
    if (!tool && checking) return box.replaceChildren(el('p', { class: 'muted' }, 'Looking for AI tools on this computer…'));
    if (!tool) {
      const out = (aiStatus?.tools || []).filter((x) => x.signedIn === false);
      box.replaceChildren(
        aiStatus?.ok
          ? el('div', {},
              out.length
                ? out.map((x) => el('p', { class: 'small' }, `${x.name}: ${signInHelp(x.id === 'dsh' ? 'deepseek' : x.id)}`))
                : el('p', {}, 'No AI tool found. Install Claude Code, Codex, DeepSeek Harness (dsh) or Qwen Code, then run the helper setup again.'),
              el('button', { style: 'margin-top:10px', onclick: check }, 'Check again'))
          : installSteps(check, aiStatus?.code === 'wrong_id'),
        el('p', { class: 'small', style: 'margin-top:12px' },
          'No command-line tool? Use DeepSeek or Qwen with your own API key. ', el('a', { href: 'settings.html' }, 'Open Settings')));
      return;
    }
    const { name, company } = AI_TOOLS[tool];
    const n = getHosts().length;
    box.replaceChildren(...[
      n
        ? el('div', { class: 'actions' },
            el('button', { class: 'primary', onclick: start }, tn(n, 'Sort {n} site with {x}', 'Sort {n} sites with {x}', { n: count(n), x: name })),
            el('span', { class: 'small muted', style: 'flex:1; min-width:260px' },
              t('Sends only these site names (like “example.com”) to {x} through your {y} account. Never page addresses, titles or visit times.', { x: t(company), y: name })))
        : el('p', { class: 'muted' }, t('Nothing left to sort. {x} is ready for new sites.', { x: name })),
      aiJob?.state === 'error' ? el('p', { class: 'status', role: 'alert' }, t('Last run stopped: {x}', { x: whatWentWrong(aiJob) })) : null,
      aiJob?.state === 'done' && aiJob.total ? el('p', { class: 'status' }, t('Last run sorted {a} of {b} sites.', { a: count(aiJob.sorted), b: count(aiJob.total) })) : null].filter(Boolean));
  }

  async function read() {
    state = await chrome.storage.local.get(AI_STATE);
    draw();
  }

  chrome.storage.onChanged.addListener((c) => {
    if (Object.keys(AI_STATE).some((k) => c[k])) read();
    if (c.aiJob?.newValue?.state !== 'running' && c.aiJob?.oldValue?.state === 'running') onDone?.();
  });
  read().then(() => { if (state.aiJob?.state !== 'running') check(); });
  return { node: box, redraw: draw };
}
