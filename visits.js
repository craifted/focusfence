// Reads visit times from Chrome's history. Chrome itself keeps 90 days.
// The counts are cached in memory (storage.session) so the Overview opens fast the second time.
import { hostFromUrl } from './classify.js';
import { dayKey } from './stats.js';

export const DAYS = 90;
const SKIP = new Set(['reload', 'auto_subframe', 'manual_subframe']);
const AT_ONCE = 100;

export async function loadVisits(onProgress = () => {}) {
  const now = Date.now();
  const { visits } = await chrome.storage.session.get('visits');
  const data = visits?.data || {};
  const since = visits?.readAt ?? now - DAYS * 24 * 60 * 60 * 1000;

  const pages = (await chrome.history.search({ text: '', startTime: since, maxResults: 100000 }))
    .map((item) => ({ url: item.url, host: hostFromUrl(item.url || '') }))
    .filter((p) => p.host);
  for (let i = 0; i < pages.length; i += AT_ONCE) {
    await Promise.all(pages.slice(i, i + AT_ONCE).map(async ({ url, host }) => {
      for (const v of await chrome.history.getVisits({ url })) {
        // isLocal is false for visits synced from your other devices.
        if (v.visitTime <= since || v.visitTime > now || SKIP.has(v.transition) || v.isLocal === false) continue;
        const day = (data[dayKey(v.visitTime)] ||= {});
        const site = (day[host] ||= {});
        const hour = new Date(v.visitTime).getHours();
        site[hour] = (site[hour] || 0) + 1;
      }
    }));
    onProgress(Math.min(1, (i + AT_ONCE) / pages.length));
  }
  try {
    await chrome.storage.session.set({ visits: { data, readAt: now } });
  } catch {
    // Too big to cache: fine, it's read again next time.
  }
  return data;
}

export async function loadActivity() {
  const all = await chrome.storage.local.get(null);
  const data = {};
  for (const [k, v] of Object.entries(all)) if (k.startsWith('act:')) data[k.slice(4)] = v;
  return data;
}
