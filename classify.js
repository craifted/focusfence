// Site matching and first-guess classification. Pure functions, no chrome.* calls,
// so they can be unit-tested in any browser.

export const LISTS = ['work', 'distraction', 'unsure'];

// Built-in first guesses. Subdomains inherit from their parent unless listed themselves.
const KNOWN = {
  // Work
  'github.com': 'work', 'gitlab.com': 'work', 'bitbucket.org': 'work',
  'stackoverflow.com': 'work', 'stackexchange.com': 'work', 'superuser.com': 'work',
  'developer.mozilla.org': 'work', 'developer.apple.com': 'work', 'developer.android.com': 'work',
  'google.com': 'work', 'docs.google.com': 'work', 'drive.google.com': 'work',
  'sheets.google.com': 'work', 'slides.google.com': 'work', 'calendar.google.com': 'work',
  'meet.google.com': 'work', 'scholar.google.com': 'work', 'console.cloud.google.com': 'work',
  'gemini.google.com': 'work', 'bing.com': 'work', 'duckduckgo.com': 'work',
  'notion.so': 'work', 'notion.site': 'work', 'figma.com': 'work', 'miro.com': 'work',
  'slack.com': 'work', 'linear.app': 'work', 'atlassian.net': 'work', 'atlassian.com': 'work',
  'trello.com': 'work', 'asana.com': 'work', 'clickup.com': 'work', 'monday.com': 'work',
  'zoom.us': 'work', 'teams.microsoft.com': 'work', 'office.com': 'work',
  'sharepoint.com': 'work', 'dropbox.com': 'work', 'box.com': 'work',
  'chatgpt.com': 'work', 'claude.ai': 'work', 'perplexity.ai': 'work',
  'vercel.com': 'work', 'netlify.com': 'work', 'aws.amazon.com': 'work',
  'portal.azure.com': 'work', 'npmjs.com': 'work', 'pypi.org': 'work',
  'readthedocs.io': 'work', 'overleaf.com': 'work', 'canva.com': 'work',
  'coursera.org': 'work', 'udemy.com': 'work', 'khanacademy.org': 'work',
  // Email
  'mail.google.com': 'work', 'inbox.google.com': 'work', 'outlook.live.com': 'work',
  'outlook.office.com': 'work', 'outlook.office365.com': 'work', 'outlook.com': 'work',
  'mail.yahoo.com': 'work', 'mail.aol.com': 'work', 'proton.me': 'work', 'mail.proton.me': 'work',
  'fastmail.com': 'work', 'hey.com': 'work', 'superhuman.com': 'work', 'mail.zoho.com': 'work',
  'mail.qq.com': 'work', 'mail.163.com': 'work', 'mail.126.com': 'work',
  // Reference and professional
  'wikipedia.org': 'work', 'wikimedia.org': 'work', 'linkedin.com': 'work',
  // Academic papers: preprints, publishers, databases and paper tools
  'arxiv.org': 'work', 'alphaxiv.org': 'work', 'biorxiv.org': 'work', 'medrxiv.org': 'work',
  'chemrxiv.org': 'work', 'ssrn.com': 'work', 'osf.io': 'work', 'hal.science': 'work',
  'openreview.net': 'work', 'semanticscholar.org': 'work', 'researchgate.net': 'work',
  'academia.edu': 'work', 'core.ac.uk': 'work', 'doi.org': 'work', 'crossref.org': 'work',
  'unpaywall.org': 'work', 'ncbi.nlm.nih.gov': 'work', 'europepmc.org': 'work',
  'scopus.com': 'work', 'webofscience.com': 'work', 'jstor.org': 'work', 'muse.jhu.edu': 'work',
  'sciencedirect.com': 'work', 'elsevier.com': 'work', 'springer.com': 'work',
  'springernature.com': 'work', 'nature.com': 'work', 'science.org': 'work', 'cell.com': 'work',
  'wiley.com': 'work', 'tandfonline.com': 'work', 'sagepub.com': 'work', 'cambridge.org': 'work',
  'academic.oup.com': 'work', 'pnas.org': 'work', 'plos.org': 'work', 'frontiersin.org': 'work',
  'mdpi.com': 'work', 'thelancet.com': 'work', 'nejm.org': 'work', 'bmj.com': 'work',
  'jamanetwork.com': 'work', 'annualreviews.org': 'work', 'psycnet.apa.org': 'work',
  'ieee.org': 'work', 'acm.org': 'work', 'aclanthology.org': 'work', 'neurips.cc': 'work',
  'icml.cc': 'work', 'iclr.cc': 'work', 'cvf.com': 'work', 'thecvf.com': 'work',
  'mlr.press': 'work', 'jmlr.org': 'work', 'aaai.org': 'work', 'ijcai.org': 'work',
  'iop.org': 'work', 'aps.org': 'work', 'acs.org': 'work', 'rsc.org': 'work', 'ams.org': 'work',
  'siam.org': 'work', 'nber.org': 'work', 'emerald.com': 'work', 'cnki.net': 'work',
  'paperswithcode.com': 'work', 'huggingface.co': 'work', 'connectedpapers.com': 'work',
  'researchrabbit.ai': 'work', 'elicit.com': 'work', 'consensus.app': 'work',
  'zotero.org': 'work', 'mendeley.com': 'work',
  'grammarly.com': 'work', 'airtable.com': 'work', 'localhost': 'work', '127.0.0.1': 'work',

  // Could go either way: allowed, but you'll be asked about them in the session review
  'youtube.com': 'unsure',
  'discord.com': 'unsure', 'spotify.com': 'unsure', 'open.spotify.com': 'unsure',
  'medium.com': 'unsure', 'substack.com': 'unsure', 'web.whatsapp.com': 'unsure',
  'messenger.com': 'unsure', 'zhihu.com': 'unsure',

  // Distractions
  'reddit.com': 'distraction', 'x.com': 'distraction', 'twitter.com': 'distraction',
  'facebook.com': 'distraction', 'instagram.com': 'distraction', 'tiktok.com': 'distraction',
  'threads.net': 'distraction', 'bsky.app': 'distraction', 'snapchat.com': 'distraction',
  'pinterest.com': 'distraction', 'tumblr.com': 'distraction', '9gag.com': 'distraction',
  'imgur.com': 'distraction', 'buzzfeed.com': 'distraction',
  'netflix.com': 'distraction', 'twitch.tv': 'distraction', 'hulu.com': 'distraction',
  'disneyplus.com': 'distraction', 'primevideo.com': 'distraction', 'max.com': 'distraction',
  'crunchyroll.com': 'distraction', 'bilibili.com': 'distraction', 'douyin.com': 'distraction',
  'weibo.com': 'distraction', 'xiaohongshu.com': 'distraction',
  'news.google.com': 'distraction', 'news.ycombinator.com': 'distraction',
  'dailymail.co.uk': 'distraction', 'cnn.com': 'distraction', 'foxnews.com': 'distraction', 'nytimes.com': 'distraction',
  'bbc.com': 'distraction', 'bbc.co.uk': 'distraction', 'theguardian.com': 'distraction',
  'espn.com': 'distraction',

  // Shopping (blocked by default)
  'amazon.com': 'distraction', 'amazon.ca': 'distraction', 'amazon.co.uk': 'distraction',
  'amazon.de': 'distraction', 'amazon.fr': 'distraction', 'amazon.it': 'distraction',
  'amazon.es': 'distraction', 'amazon.co.jp': 'distraction', 'amazon.in': 'distraction',
  'amazon.com.au': 'distraction', 'amazon.com.mx': 'distraction', 'amazon.com.br': 'distraction',
  'ebay.com': 'distraction', 'ebay.co.uk': 'distraction', 'ebay.de': 'distraction',
  'etsy.com': 'distraction', 'aliexpress.com': 'distraction', 'alibaba.com': 'distraction',
  'temu.com': 'distraction', 'shein.com': 'distraction', 'wish.com': 'distraction',
  'walmart.com': 'distraction', 'target.com': 'distraction', 'costco.com': 'distraction',
  'bestbuy.com': 'distraction', 'newegg.com': 'distraction', 'bhphotovideo.com': 'distraction',
  'wayfair.com': 'distraction', 'ikea.com': 'distraction', 'overstock.com': 'distraction',
  'homedepot.com': 'distraction', 'lowes.com': 'distraction', 'kohls.com': 'distraction',
  'macys.com': 'distraction', 'nordstrom.com': 'distraction', 'gap.com': 'distraction',
  'zara.com': 'distraction', 'hm.com': 'distraction', 'uniqlo.com': 'distraction',
  'asos.com': 'distraction', 'zalando.com': 'distraction', 'nike.com': 'distraction',
  'adidas.com': 'distraction', 'sephora.com': 'distraction', 'ulta.com': 'distraction',
  'mercari.com': 'distraction', 'poshmark.com': 'distraction', 'depop.com': 'distraction',
  'vinted.com': 'distraction', 'craigslist.org': 'distraction', 'rakuten.com': 'distraction',
  'flipkart.com': 'distraction', 'shopee.com': 'distraction', 'lazada.com': 'distraction',
  'mercadolibre.com': 'distraction', 'taobao.com': 'distraction', 'tmall.com': 'distraction',
  'jd.com': 'distraction', 'pinduoduo.com': 'distraction', 'vip.com': 'distraction',
  'shop.app': 'distraction', 'myshopify.com': 'distraction',

  // Brand stores (blocked by default)
  // Fashion, shoes and sportswear
  'puma.com': 'distraction', 'newbalance.com': 'distraction', 'underarmour.com': 'distraction',
  'reebok.com': 'distraction', 'asics.com': 'distraction', 'hoka.com': 'distraction',
  'on.com': 'distraction', 'converse.com': 'distraction', 'vans.com': 'distraction',
  'skechers.com': 'distraction', 'crocs.com': 'distraction', 'ugg.com': 'distraction',
  'drmartens.com': 'distraction', 'birkenstock.com': 'distraction', 'allbirds.com': 'distraction',
  'lululemon.com': 'distraction', 'gymshark.com': 'distraction', 'aloyoga.com': 'distraction',
  'patagonia.com': 'distraction', 'thenorthface.com': 'distraction', 'columbia.com': 'distraction',
  'arcteryx.com': 'distraction', 'levi.com': 'distraction', 'ralphlauren.com': 'distraction',
  'tommy.com': 'distraction', 'calvinklein.us': 'distraction', 'abercrombie.com': 'distraction',
  'hollisterco.com': 'distraction', 'ae.com': 'distraction', 'jcrew.com': 'distraction',
  'oldnavy.com': 'distraction', 'bananarepublic.com': 'distraction', 'everlane.com': 'distraction',
  'mango.com': 'distraction', 'cos.com': 'distraction', 'aritzia.com': 'distraction',
  'urbanoutfitters.com': 'distraction', 'anthropologie.com': 'distraction',
  'freepeople.com': 'distraction', 'forever21.com': 'distraction', 'primark.com': 'distraction',
  'muji.com': 'distraction', 'skims.com': 'distraction', 'victoriassecret.com': 'distraction',
  'revolve.com': 'distraction', 'fashionnova.com': 'distraction', 'boohoo.com': 'distraction',
  // Luxury
  'gucci.com': 'distraction', 'louisvuitton.com': 'distraction', 'chanel.com': 'distraction',
  'dior.com': 'distraction', 'hermes.com': 'distraction', 'prada.com': 'distraction',
  'burberry.com': 'distraction', 'balenciaga.com': 'distraction', 'ysl.com': 'distraction',
  'versace.com': 'distraction', 'coach.com': 'distraction', 'michaelkors.com': 'distraction',
  'katespade.com': 'distraction', 'tiffany.com': 'distraction', 'cartier.com': 'distraction',
  'pandora.net': 'distraction', 'farfetch.com': 'distraction', 'ssense.com': 'distraction',
  'net-a-porter.com': 'distraction', 'mytheresa.com': 'distraction', 'stockx.com': 'distraction',
  'goat.com': 'distraction',
  // Beauty
  'glossier.com': 'distraction', 'fentybeauty.com': 'distraction', 'rarebeauty.com': 'distraction',
  'maccosmetics.com': 'distraction', 'esteelauder.com': 'distraction', 'clinique.com': 'distraction',
  'lancome-usa.com': 'distraction', 'charlottetilbury.com': 'distraction',
  'theordinary.com': 'distraction', 'kiehls.com': 'distraction', 'nyxcosmetics.com': 'distraction',
  'bathandbodyworks.com': 'distraction', 'lushusa.com': 'distraction', 'lush.com': 'distraction',
  // Electronics and gadgets (developer and support sites stay usable)
  'apple.com': 'distraction', 'support.apple.com': 'unsure',
  'music.apple.com': 'unsure', 'appleid.apple.com': 'unsure',
  'samsung.com': 'distraction', 'developer.samsung.com': 'work', 'sony.com': 'distraction',
  'bose.com': 'distraction', 'sonos.com': 'distraction', 'beatsbydre.com': 'distraction',
  'gopro.com': 'distraction', 'dji.com': 'distraction', 'razer.com': 'distraction',
  'oneplus.com': 'distraction', 'mi.com': 'distraction', 'store.google.com': 'distraction',
  'nintendo.com': 'distraction', 'playstation.com': 'distraction', 'xbox.com': 'distraction',
  // Home and lifestyle
  'dyson.com': 'distraction', 'williams-sonoma.com': 'distraction', 'potterybarn.com': 'distraction',
  'westelm.com': 'distraction', 'crateandbarrel.com': 'distraction', 'cb2.com': 'distraction',
  'rh.com': 'distraction', 'article.com': 'distraction', 'brooklinen.com': 'distraction',
  'casper.com': 'distraction', 'lego.com': 'distraction', 'stanley1913.com': 'distraction',
  'yeti.com': 'distraction', 'hydroflask.com': 'distraction', 'lovesac.com': 'distraction',

  // Travel (blocked by default)
  // Booking sites and search
  'booking.com': 'distraction', 'expedia.com': 'distraction', 'airbnb.com': 'distraction',
  'vrbo.com': 'distraction', 'hotels.com': 'distraction', 'kayak.com': 'distraction',
  'skyscanner.com': 'distraction', 'skyscanner.net': 'distraction', 'tripadvisor.com': 'distraction',
  'trivago.com': 'distraction', 'priceline.com': 'distraction', 'agoda.com': 'distraction',
  'orbitz.com': 'distraction', 'travelocity.com': 'distraction', 'hopper.com': 'distraction',
  'momondo.com': 'distraction', 'kiwi.com': 'distraction', 'trip.com': 'distraction',
  'ctrip.com': 'distraction', 'hostelworld.com': 'distraction',
  // Hotels
  'marriott.com': 'distraction', 'hilton.com': 'distraction', 'hyatt.com': 'distraction',
  'ihg.com': 'distraction', 'accor.com': 'distraction', 'all.accor.com': 'distraction',
  'wyndhamhotels.com': 'distraction', 'choicehotels.com': 'distraction',
  // Airlines
  'delta.com': 'distraction', 'united.com': 'distraction', 'aa.com': 'distraction',
  'southwest.com': 'distraction', 'jetblue.com': 'distraction', 'alaskaair.com': 'distraction',
  'flyfrontier.com': 'distraction', 'spirit.com': 'distraction', 'aircanada.com': 'distraction',
  'britishairways.com': 'distraction', 'virginatlantic.com': 'distraction', 'lufthansa.com': 'distraction',
  'airfrance.com': 'distraction', 'klm.com': 'distraction', 'emirates.com': 'distraction',
  'qatarairways.com': 'distraction', 'etihad.com': 'distraction', 'turkishairlines.com': 'distraction',
  'singaporeair.com': 'distraction', 'cathaypacific.com': 'distraction', 'ana.co.jp': 'distraction',
  'jal.co.jp': 'distraction', 'koreanair.com': 'distraction', 'qantas.com': 'distraction',
  'ryanair.com': 'distraction', 'easyjet.com': 'distraction', 'wizzair.com': 'distraction',
  // Cruises, trains and car rental
  'carnival.com': 'distraction', 'royalcaribbean.com': 'distraction', 'ncl.com': 'distraction',
  'amtrak.com': 'distraction', 'trainline.com': 'distraction', 'eurostar.com': 'distraction',
  'hertz.com': 'distraction', 'enterprise.com': 'distraction', 'avis.com': 'distraction',
  'budget.com': 'distraction', 'sixt.com': 'distraction', 'turo.com': 'distraction',
  // Travel reading and points
  'lonelyplanet.com': 'distraction', 'cntraveler.com': 'distraction',
  'travelandleisure.com': 'distraction', 'timeout.com': 'distraction',
  'thepointsguy.com': 'distraction', 'nomadicmatt.com': 'distraction',

  // Tickets for events, concerts, sports and movies (blocked by default)
  'ticketmaster.com': 'distraction', 'ticketmaster.ca': 'distraction',
  'ticketmaster.co.uk': 'distraction', 'livenation.com': 'distraction',
  'stubhub.com': 'distraction', 'seatgeek.com': 'distraction', 'vividseats.com': 'distraction',
  'axs.com': 'distraction', 'eventbrite.com': 'distraction', 'dice.fm': 'distraction',
  'gametime.co': 'distraction', 'tickpick.com': 'distraction', 'viagogo.com': 'distraction',
  'seetickets.com': 'distraction', 'todaytix.com': 'distraction', 'telecharge.com': 'distraction',
  'broadway.com': 'distraction', 'fandango.com': 'distraction', 'atomtickets.com': 'distraction',
  'amctheatres.com': 'distraction', 'regmovies.com': 'distraction', 'cinemark.com': 'distraction',
  'damai.cn': 'distraction', 'maoyan.com': 'distraction',

  'store.steampowered.com': 'distraction',
  'steampowered.com': 'distraction', 'epicgames.com': 'distraction', 'roblox.com': 'distraction',
  'chess.com': 'distraction', 'lichess.org': 'distraction',
};

// Extra page-level rules suggested when the parent site shows up in history.
export const DEFAULT_PATH_RULES = {
  'youtube.com': { 'youtube.com/shorts': 'distraction' },
  'google.com': { 'google.com/travel': 'distraction' }, // Google Flights and Hotels
  'icloud.com': { 'icloud.com/mail': 'work' },
};

const DISTRACTION_WORDS = /(game|news|movie|anime|manga|shop|deals|coupon|outlet|boutique|fashion|apparel|beauty|cosmetic|jewel|travel|flight|hotel|vacation|cruise|resort|ticket|tix|casino|meme|sport|celeb|gossip|stream|comic)/;
const WORK_WORDS = /(docs|api|developer|console|dashboard|admin|jira|confluence|learn|course|cloud|portal|webmail|journal|scholar|academ|research|preprint|proceedings)/;

export function normalizeHost(hostname) {
  return hostname.toLowerCase().replace(/^(www\d*|m|mobile)\./, '');
}

export function hostFromUrl(url) {
  try {
    const u = new URL(url);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
    return normalizeHost(u.hostname);
  } catch {
    return null;
  }
}

export function stripHash(url) {
  const i = url.indexOf('#');
  return i < 0 ? url : url.slice(0, i);
}

// Walks "a.b.example.com" -> "b.example.com" -> "example.com" looking for a known entry.
export function knownCategory(host) {
  let h = host;
  while (h) {
    if (KNOWN[h]) return KNOWN[h];
    const dot = h.indexOf('.');
    if (dot < 0) return null;
    h = h.slice(dot + 1);
  }
  return null;
}

// Best first guess for a site, or null when there's no signal at all.
export function guessCategory(host) {
  const known = knownCategory(host);
  if (known) return known;
  if (/^\d+\.\d+\.\d+\.\d+$/.test(host) || host.endsWith('.localhost') || host.endsWith('.test')) return 'work';
  if (/\.(edu|gov)$/.test(host) || /\.(edu|gov|ac)\.[a-z]{2}$/.test(host)) return 'work';
  if (host.endsWith('.tv')) return 'distraction';
  const name = host.replace(/\.[a-z]{2,}$/, '');
  if (DISTRACTION_WORDS.test(name)) return 'distraction';
  if (WORK_WORDS.test(name)) return 'work';
  return null;
}

// Turns what a person types ("https://www.YouTube.com/shorts/?x=1") into a rule
// pattern ("youtube.com/shorts"). Returns null for anything unusable.
export function normalizePattern(input) {
  let s = String(input || '').trim();
  if (!s) return null;
  if (!/^[a-z]+:\/\//i.test(s)) s = 'https://' + s;
  let u;
  try { u = new URL(s); } catch { return null; }
  if (!u.hostname || !u.hostname.includes('.') && u.hostname !== 'localhost') return null;
  const host = normalizeHost(u.hostname);
  const path = u.pathname.replace(/\/+$/, '');
  return path ? host + path.toLowerCase() : host;
}

function splitPattern(pattern) {
  const i = pattern.indexOf('/');
  return i < 0 ? [pattern, ''] : [pattern.slice(0, i), pattern.slice(i)];
}

// Finds the most specific rule for a URL. A page rule ("youtube.com/shorts") beats a
// site rule ("youtube.com"); a subdomain rule ("docs.google.com") beats its parent.
export function matchRule(rules, url) {
  let u;
  try { u = new URL(url); } catch { return null; }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
  const host = normalizeHost(u.hostname);
  const path = u.pathname.toLowerCase();
  let best = null;
  let bestScore = -1;
  for (const [pattern, list] of Object.entries(rules)) {
    const [pHost, pPath] = splitPattern(pattern);
    if (host !== pHost && !host.endsWith('.' + pHost)) continue;
    if (pPath && path !== pPath && !path.startsWith(pPath + '/')) continue;
    const score = pHost.length + pPath.length * 1000;
    if (score > bestScore) {
      bestScore = score;
      best = { pattern, list };
    }
  }
  return best;
}

// Groups chrome.history items by site, most visited first.
export function groupHistory(items) {
  const bySite = new Map();
  for (const item of items) {
    const host = hostFromUrl(item.url || '');
    if (!host) continue;
    let g = bySite.get(host);
    if (!g) {
      g = { host, visits: 0, lastVisit: 0, sampleUrl: item.url };
      bySite.set(host, g);
    }
    g.visits += item.visitCount || 1;
    g.lastVisit = Math.max(g.lastVisit, item.lastVisitTime || 0);
  }
  return [...bySite.values()].sort((a, b) => b.visits - a.visits || a.host.localeCompare(b.host));
}

// First-guess rules for the sites a person actually visits.
export function suggestRules(groups) {
  const rules = {};
  for (const g of groups) {
    rules[g.host] = guessCategory(g.host) || 'unsure';
    const extra = DEFAULT_PATH_RULES[g.host];
    if (extra) Object.assign(rules, extra);
  }
  return rules;
}
