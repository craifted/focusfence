// Talks to the AI helper (bridge/), which runs the Claude or Codex command-line tool.
// Used by the service worker. Progress is written to storage ('aiJob') so any page can show it.
import { CATEGORIES, cleanAiResults, sitesForAi } from './categories.js';

const HELPER = 'com.focusfence.ai';
const BATCH = 40;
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

export async function runAiJob({ hosts = [], unsure = [], tool, save }) {
  if (running) return { ok: false, code: 'busy', error: 'Already sorting.' };
  running = true;
  const { siteInfo, rules } = await chrome.storage.local.get({ siteInfo: {}, rules: {} });
  // `unsure`: during first-run setup the lists aren't saved yet, so the page passes what's on Not sure.
  const current = { ...rules, ...Object.fromEntries(unsure.map((h) => [h, 'unsure'])) };
  const todo = sitesForAi([...new Set(hosts)], siteInfo, current).slice(0, MAX_SITES);
  const job = { state: 'running', total: todo.length, done: 0, sorted: 0, startedAt: Date.now() };
  const update = (patch) => chrome.storage.local.set({ aiJob: Object.assign(job, patch) });
  await update({});
  const helper = connect();
  try {
    const categories = Object.entries(CATEGORIES).map(([id, c]) => ({ id, label: c.label, hint: c.hint }));
    for (let i = 0; i < todo.length; i += BATCH) {
      const sites = todo.slice(i, i + BATCH);
      const reply = await helper.ask({ type: 'classify', tool, sites, categories });
      if (!reply.ok) {
        await update({ state: 'error', code: reply.code, error: reply.error, finishedAt: Date.now() });
        return reply;
      }
      const results = cleanAiResults(sites, reply.sites);
      await save(results);
      await update({ done: i + sites.length, sorted: job.sorted + Object.keys(results).length, tool: reply.tool });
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
