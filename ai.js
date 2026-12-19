// Runs AI sorting, with the helper (bridge/: Claude or Codex command-line tool) or with your own
// API key (cloud-ai.js: DeepSeek or Qwen).
// Used by the service worker. Progress is written to storage ('aiJob') so any page can show it.
import { CATEGORIES, cleanAiResults, sitesForAi } from './categories.js';
import { CLOUD_AI, askCloudAi } from './cloud-ai.js';

const HELPER = 'com.focusfence.ai';
const BATCH = 40;
const CLOUD_BATCH = 20; // smaller, so each answer arrives well before Chrome would stop waiting
const MAX_SITES = 400; // per run, most visited first

let running = false;

// Opens the helper and returns ask(message) -> reply. An open port also keeps the worker alive.
function connect() {
  const port = chrome.runtime.connectNative(HELPER);
  let waiting = null;
  port.onMessage.addListener((m) => { waiting?.resolve(m); waiting = null; });
  port.onDisconnect.addListener(() => {
    const text = chrome.runtime.lastError?.message || 'The AI helper stopped.';
    waiting?.resolve({ ok: false, error: text, code: helperProblem(text) });
    waiting = null;
  });
  return {
    ask: (msg) => new Promise((resolve) => {
      waiting = { resolve };
      try { port.postMessage(msg); } catch (e) { resolve({ ok: false, code: 'stopped', error: String(e) }); }
    }),
    close: () => port.disconnect(),
  };
}

function helperProblem(text) {
  if (/not found/i.test(text)) return 'not_installed';
  if (/forbidden/i.test(text)) return 'wrong_id';
  return 'stopped';
}

// { ok, tools: [{ id, name, signedIn, signInHelp }] } or { ok: false, code, error }
export async function checkAi() {
  const helper = connect();
  const reply = await helper.ask({ type: 'ping' });
  helper.close();
  const status = { ...reply, checkedAt: Date.now() };
  await chrome.storage.local.set({ aiStatus: status });
  return status;
}

// Same shape as connect(), for a service reached with an API key.
async function connectCloud(tool) {
  const { aiKeys, qwenRegion } = await chrome.storage.local.get({ aiKeys: {}, qwenRegion: 'china' });
  // Chrome stops an idle worker after 30 seconds; a small call now and then keeps it going.
  const awake = setInterval(() => chrome.runtime.getPlatformInfo(), 20000);
  return {
    ask: ({ sites, categories }) => (aiKeys[tool]
      ? askCloudAi({ tool, key: aiKeys[tool], region: qwenRegion, sites, categories })
      : { ok: false, code: 'no_key', error: 'No API key saved.' }),
    close: () => clearInterval(awake),
  };
}

// DeepSeek and Qwen: a key saved in FocusFence wins; otherwise their command-line tool runs.
async function route(tool) {
  if (!(tool in CLOUD_AI)) return { cloud: false, helperTool: tool };
  const { aiKeys } = await chrome.storage.local.get({ aiKeys: {} });
  return aiKeys[tool] ? { cloud: true } : { cloud: false, helperTool: CLOUD_AI[tool].cli.id };
}

export async function runAiJob({ hosts = [], unsure = [], tool, save }) {
  if (running) return { ok: false, code: 'busy', error: 'Already sorting.' };
  running = true;
  const { siteInfo, rules } = await chrome.storage.local.get({ siteInfo: {}, rules: {} });
  // `unsure`: during first-run setup the lists aren't saved yet, so the page passes what's on Not sure.
  const current = { ...rules, ...Object.fromEntries(unsure.map((h) => [h, 'unsure'])) };
  const todo = sitesForAi([...new Set(hosts)], siteInfo, current).slice(0, MAX_SITES);
  const job = { state: 'running', total: todo.length, done: 0, sorted: 0, tool, startedAt: Date.now() };
  const update = (patch) => chrome.storage.local.set({ aiJob: Object.assign(job, patch) });
  await update({});
  const { cloud, helperTool } = await route(tool);
  const helper = cloud ? await connectCloud(tool) : connect();
  const size = cloud ? CLOUD_BATCH : BATCH;
  try {
    const categories = Object.entries(CATEGORIES).map(([id, c]) => ({ id, label: c.label, hint: c.hint }));
    for (let i = 0; i < todo.length; i += size) {
      const sites = todo.slice(i, i + size);
      const reply = await helper.ask({ type: 'classify', tool: helperTool, sites, categories });
      if (!reply.ok) {
        await update({ state: 'error', code: reply.code, error: reply.error, finishedAt: Date.now() });
        return reply;
      }
      const results = cleanAiResults(sites, reply.sites);
      await save(results);
      await update({ done: i + sites.length, sorted: job.sorted + Object.keys(results).length });
    }
    await update({ state: 'done', finishedAt: Date.now() });
    return { ok: true, sorted: job.sorted };
  } catch (e) {
    await update({ state: 'error', code: 'failed', error: String(e), finishedAt: Date.now() });
    return { ok: false, code: 'failed', error: String(e) };
  } finally {
    helper.close();
    running = false;
  }
}

// If Chrome restarted mid-run, the job is gone: say so instead of showing "sorting" forever.
export async function clearStaleJob() {
  const { aiJob } = await chrome.storage.local.get({ aiJob: null });
  if (running || aiJob?.state !== 'running') return;
  await chrome.storage.local.set({
    aiJob: { ...aiJob, state: 'error', code: 'interrupted', error: 'Sorting was interrupted. Run it again to finish the rest.' },
  });
}
