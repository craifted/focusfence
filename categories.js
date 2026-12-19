// Detailed categories: what a site is for, separate from which list (Work / Block) it is on.
// Pure functions, no chrome.* calls.
import { guessCategory, knownDetail, lookupHost, matchRule } from './classify.js';

// Order matters: this is the order groups appear in on every page.
export const GROUPS = {
  build: 'Coding & design',
  docs: 'Docs & planning',
  comms: 'Email & chat',
  research: 'Research & learning',
  social: 'Social & community',
  media: 'Entertainment & news',
  shopping: 'Shopping & travel',
  life: 'Life admin',
  other: 'Not categorized',
};

// `hint` is only used to explain the category to the AI.
export const CATEGORIES = {
  coding: { group: 'build', label: 'Coding', hint: 'code hosting, programming docs and Q&A, packages' },
  cloud: { group: 'build', label: 'Cloud & hosting', hint: 'cloud consoles, deployment, domains, monitoring' },
  design: { group: 'build', label: 'Design & creative', hint: 'design, photo, video and audio creation tools' },
  docs: { group: 'docs', label: 'Docs & files', hint: 'documents, notes, file storage, writing tools' },
  planning: { group: 'docs', label: 'Planning & projects', hint: 'calendars, to-dos, project and issue trackers, CRM' },
  email: { group: 'comms', label: 'Email', hint: 'webmail' },
  meetings: { group: 'comms', label: 'Work chat & meetings', hint: 'team chat, video meetings' },
  messaging: { group: 'comms', label: 'Personal messaging', hint: 'chat with friends and family' },
  papers: { group: 'research', label: 'Academic papers', hint: 'papers, preprints, journals, citation tools' },
  search: { group: 'research', label: 'Search & reference', hint: 'search engines, encyclopedias, dictionaries, translation' },
  courses: { group: 'research', label: 'Courses & school', hint: 'online courses, universities, learning platforms' },
  ai: { group: 'research', label: 'AI tools', hint: 'AI assistants and model sites' },
  career: { group: 'research', label: 'Jobs & networking', hint: 'job boards, professional networks' },
  social: { group: 'social', label: 'Social media', hint: 'social feeds' },
  forums: { group: 'social', label: 'Forums & communities', hint: 'discussion boards, fan communities, memes' },
  dating: { group: 'social', label: 'Dating & adult', hint: 'dating and adult sites' },
  video: { group: 'media', label: 'Video & streaming', hint: 'watching video, film and TV, live streams' },
  music: { group: 'media', label: 'Music & podcasts', hint: 'listening' },
  games: { group: 'media', label: 'Games & gambling', hint: 'games, game stores, betting' },
  news: { group: 'media', label: 'News', hint: 'newspapers, broadcasters, celebrity news' },
  sports: { group: 'media', label: 'Sports', hint: 'scores, leagues, sports news' },
  reading: { group: 'media', label: 'Blogs & reading', hint: 'blogs, newsletters, magazines, fiction, comics' },
  shopping: { group: 'shopping', label: 'Shops & marketplaces', hint: 'stores that sell many brands, resale, deals' },
  brands: { group: 'shopping', label: 'Brand stores', hint: "one brand's own site or store" },
  travel: { group: 'shopping', label: 'Travel', hint: 'flights, hotels, trains, car rental, travel guides' },
  tickets: { group: 'shopping', label: 'Tickets & events', hint: 'concerts, sports, cinema and event tickets' },
  food: { group: 'shopping', label: 'Food & recipes', hint: 'delivery, restaurants, groceries, recipes' },
  money: { group: 'life', label: 'Banking & money', hint: 'banks, payments, tax, investing, insurance' },
  health: { group: 'life', label: 'Health & fitness', hint: 'clinics, medical information, fitness' },
  services: { group: 'life', label: 'Accounts & services', hint: 'government, utilities, delivery tracking, support, sign-in pages' },
  home: { group: 'life', label: 'Home & family', hint: 'housing, property, childcare, hobbies' },
  other: { group: 'other', label: 'Not categorized', hint: 'use only when the site is not recognized' },
};

// siteInfo: { [site]: { cat, by: 'you' | 'ai', list?, why? } }, as saved in storage.
export function detailFor(host, siteInfo = {}) {
  const own = lookupHost(siteInfo, host);
  if (own && own.by === 'you' && CATEGORIES[own.cat]) return own.cat;
  const known = knownDetail(host);
  if (known) return known;
  if (own && CATEGORIES[own.cat]) return own.cat;
  if (/\.edu$/.test(host) || /\.(edu|ac)\.[a-z]{2}$/.test(host)) return 'courses';
  if (/\.gov$/.test(host) || /\.gov\.[a-z]{2}$/.test(host)) return 'services';
  return 'other';
}

// Everything the charts need to know about one site.
export function describeSite(host, rules, siteInfo) {
  const rule = matchRule(rules, `https://${host}/`);
  const cat = detailFor(host, siteInfo);
  return { list: rule ? rule.list : guessCategory(host) || 'unsure', cat, group: CATEGORIES[cat].group };
}

// Only public site names may be sent to an AI: no IP addresses, no intranet or local names.
export function isPublicSite(host) {
  if (!/^[a-z0-9.-]{4,253}$/.test(host) || !host.includes('.')) return false;
  if (/^[\d.]+$/.test(host)) return false;
  if (/(^|\.)(intranet|corp|internal|vpn)\./.test(host)) return false;
  return !/\.(local|localhost|internal|intranet|lan|home|corp|private|test|invalid|example|arpa|onion)$/.test(host);
}

// Raise this when the AI's instructions change enough that undecided sites deserve another try.
const AI_ROUND = 2;

// Sites to sort: ones the built-in list can't place and that are new, plus everything on
// "Not sure yet" that the AI hasn't had a go at with its current instructions.
export function sitesForAi(hosts, siteInfo = {}, rules = {}) {
  return hosts.filter((h) => {
    if (!isPublicSite(h)) return false;
    const own = siteInfo[h];
    if (rules[h] === 'unsure') return !own || (own.by === 'ai' && own.round !== AI_ROUND);
    return !knownDetail(h) && !lookupHost(siteInfo, h);
  });
}

// Keeps only well-formed answers about sites we actually asked about.
export function cleanAiResults(asked, results) {
  const want = new Set(asked);
  const out = {};
  for (const r of Array.isArray(results) ? results : []) {
    if (!r || !want.has(r.host) || !CATEGORIES[r.category]) continue;
    out[r.host] = {
      cat: r.category,
      by: 'ai',
      list: ['work', 'distraction'].includes(r.list) ? r.list : null,
      why: String(r.reason || '').slice(0, 120),
      round: AI_ROUND,
    };
  }
  return out;
}

// Where AI-sorted sites go on your lists: { site: list } for every site you haven't decided on.
// A site counts as decided once it, or the site it belongs to, is on Work or Distractions.
export function placeAiSites(rules, siteInfo) {
  const changes = {};
  for (const [site, info] of Object.entries(siteInfo)) {
    if (info.by !== 'ai') continue;
    const rule = matchRule(rules, `https://${site}/`);
    if (rule && !(rule.list === 'unsure' && rule.pattern === site)) continue;
    const list = info.list || 'unsure';
    if (rules[site] !== list) changes[site] = list;
  }
  return changes;
}
