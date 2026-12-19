// FocusFence service worker: focus sessions, blocking, time tracking, list updates, AI sorting.
import { hostFromUrl, matchRule, guessCategory, lookupHost, stripHash } from './classify.js';
import { placeAiSites } from './categories.js';
import { activityKey, addActivity, summarizeSession } from './stats.js';
import { loadLang, t } from './i18n.js';
import { checkAi, runAiJob, clearStaleJob } from './ai.js';

const DEFAULTS = {
  rules: {}, setupDone: false, session: null, lastSession: null, reasonLog: [], snoozed: {},
  sessionLog: [], siteInfo: {}, trackTime: true,
};
const TEN_MIN = 10 * 60 * 1000;
const SNOOZE = 60 * 60 * 1000; // "Not now" on the site question waits an hour before asking again
const BLOCKED_PAGE = chrome.runtime.getURL('blocked.html');

// Every state change goes through this queue so concurrent events can't overwrite each other.
let queue = Promise.resolve();
function locked(fn) {
  const run = queue.then(fn);
  queue = run.catch((e) => console.error('[FocusFence]', e));
  return run;
}

async function load() {
  return chrome.storage.local.get(DEFAULTS);
}

// ---------- Decisions ----------

function decide(state, url) {
  const s = state.session;
  if (!s || Date.now() >= s.endsAt) return { action: 'allow' };
  const host = hostFromUrl(url);
  if (!host) return { action: 'allow' };
  if (s.pageAllows.includes(stripHash(url))) return { action: 'allow', host };

  const match = matchRule(state.rules, url);
  if (match) {
    const allowedUntil = s.tempAllows[match.pattern];
    if (allowedUntil && allowedUntil > Date.now()) return { action: 'allow', host };
    if (match.list === 'distraction') return { action: 'block', host, pattern: match.pattern };
  }
  // Sites that aren't on any list are allowed; askAboutSite() asks which list they belong on.
  return { action: 'allow', host };
}

// A site that isn't on any list yet (and wasn't snoozed with "Not now") gets asked about,
// whether or not a focus session is running.
function siteToAsk(state, url) {
  const host = hostFromUrl(url);
  if (!host || matchRule(state.rules, url)) return null;
  const until = state.snoozed[host];
  if (until && until > Date.now()) return null;
  return host;
}

function blockedUrl(url, pattern, backTo) {
  let out = `${BLOCKED_PAGE}?u=${encodeURIComponent(url)}&p=${encodeURIComponent(pattern)}`;
  if (backTo) out += `&r=${encodeURIComponent(backTo)}`;
  return out;
}

// ---------- Where "Back to work" goes ----------
// The tab's own history can't be used: the blocked site often lands in it just before the
// redirect, so "back" would hit the blocked site and bounce straight back. Instead we keep the
// last few allowed pages per tab (in memory-only session storage) and return to the newest one.

const TRAIL_LENGTH = 10;

function rememberPage(tabId, url) {
  if (!hostFromUrl(url)) return;
  return locked(async () => {
    const state = await load();
    if (decide(state, url).action === 'block') return;
    const { trail = {} } = await chrome.storage.session.get('trail');
    const pages = (trail[tabId] || []).filter((u) => u !== url);
    pages.push(url);
    trail[tabId] = pages.slice(-TRAIL_LENGTH);
    await chrome.storage.session.set({ trail });
  });
}

async function backTarget(tabId, state, blockedHost) {
  const { trail = {} } = await chrome.storage.session.get('trail');
  const pages = trail[tabId] || [];
  for (let i = pages.length - 1; i >= 0; i--) {
    const u = pages[i];
    if (hostFromUrl(u) !== blockedHost && decide(state, u).action !== 'block') return u;
  }
  return null;
}

chrome.webNavigation.onCommitted.addListener((d) => {
  if (d.frameId === 0) rememberPage(d.tabId, d.url);
});
chrome.tabs.onRemoved.addListener((tabId) =>
  locked(async () => {
    const { trail = {} } = await chrome.storage.session.get('trail');
    if (!(tabId in trail)) return;
    delete trail[tabId];
    await chrome.storage.session.set({ trail });
  }),
);

async function checkNavigation(tabId, url) {
  if (url.startsWith(BLOCKED_PAGE)) return;
  const state = await load();
  const d = decide(state, url);
  if (d.action !== 'block') return;
  const backTo = await backTarget(tabId, state, d.host);
  try {
    await chrome.tabs.update(tabId, { url: blockedUrl(url, d.pattern, backTo) });
  } catch {
    return; // tab went away, or it was a prerender tab
  }
  await locked(async () => {
    const { session } = await load();
    if (!session) return;
    session.blocked.push({ host: d.host, url, at: Date.now() });
    await chrome.storage.local.set({ session });
  });
}

function cardText(guess) {
  const hint = { distraction: 'Looks like a distraction. ', work: 'Looks like work. ' }[guess];
  return {
    label: t('FocusFence: new site'),
    question: (hint ? t(hint) : '') + t('Which list should it go on?'),
    later: t('Ask me later'),
    work: t('Work'),
    distraction: t('Block'),
    unsure: t('Not sure'),
    note: t('Block = blocked whenever a focus session is on.'),
    done: {
      work: t('Saved to Work. It will always be allowed.'),
      distraction: t('Saved. It will be blocked when you start a focus session.'),
      distractionNow: t('Blocked now, and in every focus session.'),
      unsure: t("Saved to Not sure. You'll be asked again after a session."),
    },
  };
}

async function askAboutSite(tabId, url) {
  const state = await load();
  if (!state.setupDone) return; // don't ask before the first-run setup has built the lists
  const host = siteToAsk(state, url);
  if (!host) return;
  await loadLang();
  const guess = lookupHost(state.siteInfo, host)?.list || guessCategory(host);
  try {
    await chrome.scripting.executeScript({
      target: { tabId },
      func: showSiteQuestion,
      args: [host, guess, cardText(guess)],
    });
  } catch {
    // Some pages (Chrome Web Store, PDFs) don't allow scripts. Skip the question there.
  }
}

chrome.webNavigation.onBeforeNavigate.addListener((d) => {
  if (d.frameId === 0) checkNavigation(d.tabId, d.url);
});
// Single-page apps (YouTube, Reddit) change URL without a full navigation.
chrome.webNavigation.onHistoryStateUpdated.addListener(async (d) => {
  if (d.frameId !== 0) return;
  await checkNavigation(d.tabId, d.url);
  rememberPage(d.tabId, d.url);
});
chrome.webNavigation.onCompleted.addListener((d) => {
  if (d.frameId === 0) askAboutSite(d.tabId, d.url);
});

// ---------- Time tracking (which site has your attention) ----------
// Runs all the time, so the Overview page can chart your day, and feeds the running session.
// Records hold site names and minutes only, and stay in this browser.

const IDLE_AFTER = 5 * 60; // seconds without mouse or keyboard before we stop counting
const MAX_STEP = 2 * 60 * 1000; // the minute alarm settles often; a longer gap means the laptop slept

async function activeHost() {
  try {
    const win = await chrome.windows.getLastFocused({ populate: true });
    if (!win || !win.focused) return null;
    const tab = win.tabs.find((t) => t.active);
    if (!tab || !tab.url || tab.incognito) return null;
    const idle = await chrome.idle.queryState(IDLE_AFTER);
    if (idle === 'locked' || (idle === 'idle' && !tab.audible)) return null;
    return hostFromUrl(tab.url);
  } catch {
    return null;
  }
}

// Credits the time since the last check to the site that had focus. Call inside locked().
async function settleTime(now) {
  const { focus } = await chrome.storage.session.get('focus');
  if (!focus || !focus.host) return;
  const until = Math.min(now, focus.since + MAX_STEP);
  if (until <= focus.since) return;
  const { session, trackTime } = await load();
  if (trackTime) {
    const key = activityKey(focus.since);
    const day = (await chrome.storage.local.get({ [key]: {} }))[key];
    addActivity(day, focus.host, focus.since, until - focus.since);
    await chrome.storage.local.set({ [key]: day });
  }
  if (session) {
    const ms = Math.min(until, session.endsAt) - Math.max(focus.since, session.startedAt);
    if (ms > 0) {
      session.time[focus.host] = (session.time[focus.host] || 0) + ms;
      await chrome.storage.local.set({ session });
    }
  }
}

function refreshActive() {
  return locked(async () => {
    const now = Date.now();
    await settleTime(now);
    const host = await activeHost();
    await chrome.storage.session.set({ focus: host ? { host, since: now } : null });
  });
}

chrome.tabs.onActivated.addListener(() => refreshActive());
chrome.tabs.onUpdated.addListener((_id, info, tab) => {
  if (info.url && tab.active) refreshActive();
});
chrome.windows.onFocusChanged.addListener(() => refreshActive());
chrome.idle.setDetectionInterval(IDLE_AFTER);
chrome.idle.onStateChanged.addListener(() => refreshActive());

// Clearing Chrome's history clears our copies too.
chrome.history.onVisitRemoved.addListener(async (removed) => {
  await chrome.storage.session.remove('visits');
  if (removed.allHistory) await deleteActivity();
});

function deleteActivity() {
  return locked(async () => {
    const all = await chrome.storage.local.get(null);
    await chrome.storage.local.remove(Object.keys(all).filter((k) => k.startsWith('act:')));
    await chrome.storage.session.remove('focus');
    return { ok: true };
  });
}

// ---------- Sessions ----------

async function updateBadge() {
  const { session } = await load();
  if (!session) {
    await chrome.action.setBadgeText({ text: '' });
    return;
  }
  const mins = Math.max(0, Math.ceil((session.endsAt - Date.now()) / 60000));
  await chrome.action.setBadgeBackgroundColor({ color: '#2f7d5b' });
  await chrome.action.setBadgeText({ text: `${mins}m` });
}

async function startSession(minutes) {
  const started = await locked(async () => {
    const { session } = await load();
    if (session) return false;
    const now = Date.now();
    await chrome.storage.local.set({
      session: {
        startedAt: now,
        endsAt: now + minutes * 60000,
        minutes,
        tempAllows: {},
        pageAllows: [],
        blocked: [],
        unblocks: [],
        pendingAlways: [],
        time: {},
      },
    });
    return true;
  });
  if (!started) return;
  const { session } = await load();
  await chrome.alarms.create('session-end', { when: session.endsAt });
  await updateBadge();
  // Close the door on distractions that are already open.
  const tabs = await chrome.tabs.query({});
  for (const t of tabs) if (t.url) await checkNavigation(t.id, t.url);
  await refreshActive();
}

async function endSession(early) {
  const ended = await locked(async () => {
    const now = Date.now();
    await settleTime(now);
    const { session, sessionLog } = await load();
    if (!session) return false;
    const { focus } = await chrome.storage.session.get('focus');
    if (focus) await chrome.storage.session.set({ focus: { ...focus, since: now } });
    const lastSession = { ...session, endedAt: Math.min(now, session.endsAt), early: !!early, reviewed: false };
    sessionLog.push(summarizeSession(lastSession));
    await chrome.storage.local.set({ session: null, lastSession, sessionLog: sessionLog.slice(-500) });
    return true;
  });
  await chrome.alarms.clear('session-end');
  await updateBadge();
  if (ended) await chrome.tabs.create({ url: 'review.html' });
}

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name === 'session-end') return endSession(false);
  if (alarm.name === 'tick') {
    const { session } = await load();
    if (session && Date.now() >= session.endsAt) return endSession(false);
    await refreshActive();
    await updateBadge();
  }
});

// After a browser restart, finish or resume whatever session was running.
async function resume() {
  await chrome.alarms.create('tick', { periodInMinutes: 1 });
  const { session } = await load();
  if (!session) return updateBadge();
  if (Date.now() >= session.endsAt) return endSession(false);
  await chrome.alarms.create('session-end', { when: session.endsAt });
  await updateBadge();
}
chrome.runtime.onStartup.addListener(resume);
chrome.runtime.onInstalled.addListener(async (details) => {
  await resume();
  if (details.reason === 'install') chrome.tabs.create({ url: 'lists.html?setup=1' });
});

// ---------- Messages from the extension's pages ----------

async function unblock({ url, pattern, reason, scope }) {
  return locked(async () => {
    const { session, reasonLog } = await load();
    if (!session) return { ok: true };
    const now = Date.now();
    if (scope === 'page') session.pageAllows.push(stripHash(url));
    if (scope === '10min') session.tempAllows[pattern] = now + TEN_MIN;
    if (scope === 'always') {
      session.tempAllows[pattern] = session.endsAt;
      if (!session.pendingAlways.includes(pattern)) session.pendingAlways.push(pattern);
    }
    const entry = { host: hostFromUrl(url), pattern, url, reason, scope, at: now };
    session.unblocks.push(entry);
    reasonLog.unshift(entry);
    await chrome.storage.local.set({ session, reasonLog: reasonLog.slice(0, 200) });
    return { ok: true };
  });
}

// New AI answers go straight onto your lists. (Before first-run setup is saved there are no
// lists yet, so the setup page places them itself.)
async function saveAiResults(results) {
  return locked(async () => {
    const { siteInfo, rules, setupDone } = await load();
    for (const site of Object.keys(results)) if (siteInfo[site]?.by === 'you') delete results[site];
    Object.assign(siteInfo, results);
    const patch = { siteInfo };
    if (setupDone) patch.rules = { ...rules, ...placeAiSites(rules, results) };
    await chrome.storage.local.set(patch);
  });
}

// Earlier versions kept AI answers as suggestions to accept. Put any still waiting on the lists, once.
function placeWaitingSuggestions() {
  return locked(async () => {
    const { aiPlaced } = await chrome.storage.local.get({ aiPlaced: false });
    const { siteInfo, rules, setupDone } = await load();
    if (aiPlaced || !setupDone) return;
    await chrome.storage.local.set({ rules: { ...rules, ...placeAiSites(rules, siteInfo) }, aiPlaced: true });
  });
}

async function setRules({ rules = {}, remove = [], replace = false, setupDone }) {
  return locked(async () => {
    const state = await load();
    const next = replace ? {} : { ...state.rules };
    for (const p of remove) delete next[p];
    Object.assign(next, rules);
    const patch = { rules: next };
    if (setupDone !== undefined) patch.setupDone = setupDone;
    await chrome.storage.local.set(patch);
    return { ok: true };
  });
}

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  const handle = async () => {
    switch (msg.type) {
      case 'start': await startSession(msg.minutes); return { ok: true };
      case 'end': await endSession(true); return { ok: true };
      case 'unblock': return unblock(msg);
      case 'setRules': return setRules(msg);
      case 'deleteActivity': return deleteActivity();
      case 'aiCheck': return checkAi();
      case 'aiSort': return runAiJob({ hosts: msg.hosts, unsure: msg.unsure, tool: msg.tool, save: saveAiResults });
      case 'markReviewed':
        return locked(async () => {
          const { lastSession } = await load();
          if (lastSession) await chrome.storage.local.set({ lastSession: { ...lastSession, reviewed: true } });
          return { ok: true };
        });
      case 'siteAnswer': {
        await setRules({ rules: { [msg.host]: msg.list } });
        if (msg.list !== 'distraction') return { ok: true, blocked: false };
        // If a focus session is running, block it right away, in every open tab of that site.
        const { session } = await load();
        if (!session || Date.now() >= session.endsAt) return { ok: true, blocked: false };
        setTimeout(async () => {
          const tabs = await chrome.tabs.query({});
          for (const t of tabs) {
            if (t.url && hostFromUrl(t.url) === msg.host) await checkNavigation(t.id, t.url);
          }
        }, 1200); // a moment for the card to show its "Blocked" message first
        return { ok: true, blocked: true };
      }
      case 'siteSnooze':
        return locked(async () => {
          const { snoozed } = await load();
          const now = Date.now();
          for (const [h, until] of Object.entries(snoozed)) if (until <= now) delete snoozed[h];
          snoozed[msg.host] = now + SNOOZE;
          await chrome.storage.local.set({ snoozed });
          return { ok: true };
        });
      default: return { ok: false, error: 'unknown message' };
    }
  };
  handle().then(reply, (e) => reply({ ok: false, error: String(e) }));
  return true; // reply asynchronously
});

// Saved data, which can include an API key, is for FocusFence's own pages only.
chrome.storage.local.setAccessLevel?.({ accessLevel: 'TRUSTED_CONTEXTS' });
clearStaleJob();
placeWaitingSuggestions();

// ---------- Site question (injected into the page; must be self-contained) ----------

function showSiteQuestion(host, guess, words) {
  if (document.getElementById('focusfence-ask')) return;
  const box = document.createElement('div');
  box.id = 'focusfence-ask';
  const root = box.attachShadow({ mode: 'closed' });
  root.innerHTML = `
    <style>
      .t { position: fixed; right: 20px; bottom: 20px; z-index: 2147483647; width: 300px;
           font: 14px/1.45 system-ui, -apple-system, sans-serif; color: #1f2a24; background: #fff;
           border: 1px solid #d9e2dc; border-radius: 14px; padding: 14px 16px 12px;
           box-shadow: 0 10px 30px rgba(0,0,0,.16); text-align: left; }
      .head { display: flex; align-items: flex-start; gap: 8px; margin-bottom: 4px; }
      .host { font-weight: 650; word-break: break-all; flex: 1; }
      .sub { color: #5f6e66; margin: 0 0 12px; }
      .row { display: flex; gap: 6px; }
      button { font: inherit; border-radius: 9px; padding: 7px 0; cursor: pointer; flex: 1;
               border: 1px solid #c9d4cd; background: #fff; color: inherit; }
      button:hover { border-color: #5f6e66; }
      button.guess { background: #2f7d5b; border-color: #2f7d5b; color: #fff; font-weight: 600; }
      button.x { flex: none; border: none; background: none; font-size: 18px; line-height: 1;
                 padding: 0 2px; color: #6b7a71; }
      .note { color: #5f6e66; font-size: 12px; margin: 10px 0 0; }
      .done { color: #2f7d5b; font-weight: 600; margin: 0; }
      @media (prefers-color-scheme: dark) {
        .t { background: #1f2522; color: #e6ece8; border-color: #313a35; }
        .sub, .note { color: #9aa8a0; }
        button { background: #1f2522; border-color: #3b4540; }
        button.guess { background: #4fae84; border-color: #4fae84; color: #0e1411; }
        .done { color: #5cc093; }
      }
    </style>
    <div class="t" role="dialog">
      <div class="head">
        <span class="host"></span>
        <button class="x" data-a="later">×</button>
      </div>
      <div class="body">
        <p class="sub"></p>
        <div class="row">
          <button data-a="work"></button>
          <button data-a="distraction"></button>
          <button data-a="unsure"></button>
        </div>
        <p class="note"></p>
      </div>
    </div>`;
  root.querySelector('.host').textContent = host;
  root.querySelector('.t').setAttribute('aria-label', words.label);
  root.querySelector('.sub').textContent = words.question;
  root.querySelector('.note').textContent = words.note;
  root.querySelector('.x').title = words.later;
  root.querySelector('.x').setAttribute('aria-label', words.later);
  for (const list of ['work', 'distraction', 'unsure']) root.querySelector(`button[data-a="${list}"]`).textContent = words[list];
  if (guess) root.querySelector(`button[data-a="${guess}"]`).classList.add('guess');

  root.addEventListener('click', (e) => {
    const a = e.target.closest('button')?.dataset.a;
    if (!a) return;
    if (a === 'later') {
      box.remove();
      chrome.runtime.sendMessage({ type: 'siteSnooze', host });
      return;
    }
    root.querySelectorAll('button').forEach((b) => { b.disabled = true; });
    const show = (text) => {
      root.querySelector('.body').replaceChildren(
        Object.assign(document.createElement('p'), { className: 'done', textContent: text }));
      root.querySelector('.x')?.remove();
      setTimeout(() => box.remove(), 3000);
    };
    chrome.runtime.sendMessage({ type: 'siteAnswer', host, list: a }).then(
      (res) => show(res && res.blocked ? words.done.distractionNow : words.done[a]),
      () => show(words.done[a]),
    );
  });
  document.documentElement.appendChild(box);
}
