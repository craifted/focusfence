// Site matching and first-guess classification. Pure functions, no chrome.* calls,
// so they can be unit-tested in any browser.

export const LISTS = ['work', 'distraction', 'unsure'];

// Built-in first guesses: list -> detailed category -> sites. Subdomains inherit from their
// parent unless listed themselves. Category ids are defined in categories.js.
const SITES = {
  work: {
    coding: `
      github.com gitlab.com bitbucket.org stackoverflow.com stackexchange.com superuser.com
      developer.mozilla.org developer.apple.com developer.android.com npmjs.com pypi.org
      readthedocs.io localhost 127.0.0.1 developer.samsung.com`,
    search: `
      google.com bing.com duckduckgo.com wikipedia.org wikimedia.org`,
    docs: `
      docs.google.com drive.google.com sheets.google.com slides.google.com notion.so
      notion.site office.com sharepoint.com dropbox.com box.com overleaf.com grammarly.com`,
    planning: `
      calendar.google.com linear.app atlassian.net atlassian.com trello.com asana.com
      clickup.com monday.com airtable.com`,
    meetings: `
      meet.google.com slack.com zoom.us teams.microsoft.com`,
    papers: `
      scholar.google.com arxiv.org alphaxiv.org biorxiv.org medrxiv.org chemrxiv.org ssrn.com
      osf.io hal.science openreview.net semanticscholar.org researchgate.net academia.edu
      core.ac.uk doi.org crossref.org unpaywall.org ncbi.nlm.nih.gov europepmc.org scopus.com
      webofscience.com jstor.org muse.jhu.edu sciencedirect.com elsevier.com springer.com
      springernature.com nature.com science.org cell.com wiley.com tandfonline.com sagepub.com
      cambridge.org academic.oup.com pnas.org plos.org frontiersin.org mdpi.com thelancet.com
      nejm.org bmj.com jamanetwork.com annualreviews.org psycnet.apa.org ieee.org acm.org
      aclanthology.org neurips.cc icml.cc iclr.cc cvf.com thecvf.com mlr.press jmlr.org
      aaai.org ijcai.org iop.org aps.org acs.org rsc.org ams.org siam.org nber.org emerald.com
      cnki.net paperswithcode.com connectedpapers.com researchrabbit.ai elicit.com
      consensus.app zotero.org mendeley.com`,
    cloud: `
      console.cloud.google.com vercel.com netlify.com aws.amazon.com portal.azure.com`,
    ai: `
      gemini.google.com chatgpt.com claude.ai perplexity.ai huggingface.co`,
    design: `
      figma.com miro.com canva.com`,
    courses: `
      coursera.org udemy.com khanacademy.org`,
    email: `
      mail.google.com inbox.google.com outlook.live.com outlook.office.com
      outlook.office365.com outlook.com mail.yahoo.com mail.aol.com proton.me mail.proton.me
      fastmail.com hey.com superhuman.com mail.zoho.com mail.qq.com mail.163.com mail.126.com`,
    career: `
      linkedin.com`,
  },
  unsure: {
    video: `
      youtube.com`,
    messaging: `
      discord.com web.whatsapp.com messenger.com`,
    music: `
      spotify.com open.spotify.com music.apple.com`,
    reading: `
      medium.com substack.com`,
    search: `
      zhihu.com`,
    services: `
      support.apple.com appleid.apple.com`,
  },
  distraction: {
    forums: `
      reddit.com 9gag.com imgur.com buzzfeed.com news.ycombinator.com`,
    social: `
      x.com twitter.com facebook.com instagram.com tiktok.com threads.net bsky.app
      snapchat.com pinterest.com tumblr.com weibo.com xiaohongshu.com`,
    video: `
      netflix.com twitch.tv hulu.com disneyplus.com primevideo.com max.com crunchyroll.com
      bilibili.com douyin.com`,
    news: `
      news.google.com dailymail.co.uk cnn.com foxnews.com nytimes.com bbc.com bbc.co.uk
      theguardian.com`,
    sports: `
      espn.com`,
    shopping: `
      amazon.com amazon.ca amazon.co.uk amazon.de amazon.fr amazon.it amazon.es amazon.co.jp
      amazon.in amazon.com.au amazon.com.mx amazon.com.br ebay.com ebay.co.uk ebay.de etsy.com
      aliexpress.com alibaba.com temu.com wish.com walmart.com target.com costco.com
      bestbuy.com newegg.com bhphotovideo.com wayfair.com overstock.com homedepot.com
      lowes.com kohls.com macys.com nordstrom.com asos.com
      zalando.com sephora.com ulta.com mercari.com poshmark.com depop.com
      vinted.com craigslist.org rakuten.com flipkart.com shopee.com lazada.com
      mercadolibre.com taobao.com tmall.com jd.com pinduoduo.com vip.com shop.app
      myshopify.com`,
    brands: `
      gap.com zara.com hm.com uniqlo.com nike.com adidas.com shein.com ikea.com
      puma.com newbalance.com underarmour.com reebok.com asics.com hoka.com on.com
      converse.com vans.com skechers.com crocs.com ugg.com drmartens.com birkenstock.com
      allbirds.com lululemon.com gymshark.com aloyoga.com patagonia.com thenorthface.com
      columbia.com arcteryx.com levi.com ralphlauren.com tommy.com calvinklein.us
      abercrombie.com hollisterco.com ae.com jcrew.com oldnavy.com bananarepublic.com
      everlane.com mango.com cos.com aritzia.com urbanoutfitters.com anthropologie.com
      freepeople.com forever21.com primark.com muji.com skims.com victoriassecret.com
      revolve.com fashionnova.com boohoo.com gucci.com louisvuitton.com chanel.com dior.com
      hermes.com prada.com burberry.com balenciaga.com ysl.com versace.com coach.com
      michaelkors.com katespade.com tiffany.com cartier.com pandora.net farfetch.com
      ssense.com net-a-porter.com mytheresa.com stockx.com goat.com glossier.com
      fentybeauty.com rarebeauty.com maccosmetics.com esteelauder.com clinique.com lancome-usa.com charlottetilbury.com theordinary.com kiehls.com nyxcosmetics.com
      bathandbodyworks.com lushusa.com lush.com apple.com samsung.com sony.com bose.com
      sonos.com beatsbydre.com gopro.com dji.com razer.com oneplus.com mi.com store.google.com
      dyson.com williams-sonoma.com potterybarn.com westelm.com crateandbarrel.com cb2.com
      rh.com article.com brooklinen.com casper.com lego.com stanley1913.com yeti.com
      hydroflask.com lovesac.com`,
    games: `
      nintendo.com playstation.com xbox.com store.steampowered.com steampowered.com
      epicgames.com roblox.com chess.com lichess.org`,
    travel: `
      booking.com expedia.com airbnb.com vrbo.com hotels.com kayak.com skyscanner.com
      skyscanner.net tripadvisor.com trivago.com priceline.com agoda.com orbitz.com
      travelocity.com hopper.com momondo.com kiwi.com trip.com ctrip.com hostelworld.com
      marriott.com hilton.com hyatt.com ihg.com accor.com all.accor.com wyndhamhotels.com
      choicehotels.com delta.com united.com aa.com southwest.com jetblue.com alaskaair.com
      flyfrontier.com spirit.com aircanada.com britishairways.com virginatlantic.com
      lufthansa.com airfrance.com klm.com emirates.com qatarairways.com etihad.com
      turkishairlines.com singaporeair.com cathaypacific.com ana.co.jp jal.co.jp koreanair.com
      qantas.com ryanair.com easyjet.com wizzair.com carnival.com royalcaribbean.com ncl.com
      amtrak.com trainline.com eurostar.com hertz.com enterprise.com avis.com budget.com
      sixt.com turo.com lonelyplanet.com cntraveler.com travelandleisure.com timeout.com
      thepointsguy.com nomadicmatt.com`,
    tickets: `
      ticketmaster.com ticketmaster.ca ticketmaster.co.uk livenation.com stubhub.com
      seatgeek.com vividseats.com axs.com eventbrite.com dice.fm gametime.co tickpick.com
      viagogo.com seetickets.com todaytix.com telecharge.com broadway.com fandango.com
      atomtickets.com amctheatres.com regmovies.com cinemark.com damai.cn maoyan.com`,
  },
};

const KNOWN = {}; // site -> list
const KNOWN_DETAIL = {}; // site -> detailed category
for (const [list, categories] of Object.entries(SITES)) {
  for (const [category, sites] of Object.entries(categories)) {
    for (const site of sites.trim().split(/\s+/)) {
      KNOWN[site] = list;
      KNOWN_DETAIL[site] = category;
    }
  }
}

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

// Walks "a.b.example.com" -> "b.example.com" -> "example.com" looking for an entry in `map`.
export function lookupHost(map, host) {
  let h = host;
  while (h) {
    if (Object.hasOwn(map, h)) return map[h];
    const dot = h.indexOf('.');
    if (dot < 0) return null;
    h = h.slice(dot + 1);
  }
  return null;
}

export const knownCategory = (host) => lookupHost(KNOWN, host); // 'work' | 'distraction' | 'unsure'
export const knownDetail = (host) => lookupHost(KNOWN_DETAIL, host); // e.g. 'papers'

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
