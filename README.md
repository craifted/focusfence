# FocusFence (prototype)

A Chrome extension for people with ADHD. It builds your block list from your browsing
history, so you don't have to type in sites one by one. It keeps you on work sites during
focus sessions, and shows where your browsing goes by day, week and month. In English and
Simplified Chinese (简体中文).

<img src="docs/screenshots/overview-week.png" alt="The Overview page: the last 13 weeks, the week at a glance, and a chart of each day" width="880">

## Install (about 2 minutes)

1. Download this repository: the green **Code** button → **Download ZIP** (then unzip it),
   or `git clone https://github.com/yuxuanliii/focusfence.git`.
2. Open `chrome://extensions` in Chrome (Edge, Brave and Arc also work).
3. Turn on **Developer mode** (top right).
4. Click **Load unpacked** and choose the `focusfence` folder.
5. The setup page opens on its own. Fix any wrong guesses and click **Save my lists**.
6. Pin FocusFence from the puzzle-piece menu, then click it to start a session.

To use AI sorting, also do the one-time setup in [Sort with AI](#2-sort-with-ai-optional).

Keep the folder where it is: Chrome runs the extension from it. After changing the code,
click the reload ↻ icon on FocusFence's card in `chrome://extensions`.

## How it works

### 1. Setup: your lists, sorted for you

Right after you install it, FocusFence offers to scan your browsing history. You can also
start this from the toolbar icon.

<img src="docs/screenshots/welcome.png" alt="The first-run popup with a Scan my browsing history button" width="322">

It reads the last 90 days of your history and groups it by site. Your 60 most-visited
sites are sorted into three lists, and you only fix the mistakes, by dragging a card or
using its switch:

<img src="docs/screenshots/setup.png" alt="The setup screen: your most-visited sites sorted into Work, Distractions and Not sure yet" width="880">

- **Work**: always allowed.
- **Distractions**: blocked during focus sessions.
- **Not sure yet**: allowed. You'll be asked about these after a session.

You don't need to sort sites you rarely visit. They come up later, when you open them.
Lists can also hold page rules, such as `youtube.com/shorts` = Distraction while
`youtube.com` stays allowed. The most specific rule wins.

### 2. Sort with AI (optional)

FocusFence knows about 480 sites. For the rest, it can ask an AI, with your own account. The
AI gives each site one of 31 categories (Academic papers, Banking & money,
Brand stores and so on) and puts it on one of your lists.

<img src="docs/screenshots/lists.png" alt="The My lists page, after sorting with AI" width="880">

Pick whichever AI you have in **Settings**:

| AI | What you need |
| --- | --- |
| Claude | [Claude Code](https://claude.com/claude-code) on this computer, signed in, plus the one-time setup below |
| Codex | Codex on this computer, signed in, plus the one-time setup below |
| DeepSeek | [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) (`dsh`) on this computer, signed in with `dsh web` or `DEEPSEEK_API_KEY`, plus the setup below. Or just paste a DeepSeek API key in Settings |
| Qwen | [Qwen Code](https://github.com/QwenLM/qwen-code) (`qwen`) on this computer, signed in, plus the setup below. Or just paste a Qwen API key in Settings, and pick the region it was made in |

If a key is saved in Settings, FocusFence uses it instead of the command-line tool.

<img src="docs/screenshots/settings.png" alt="The Settings page: language, and a choice of Claude, Codex, DeepSeek or Qwen" width="720">

**One-time setup for command-line tools** (needs Python 3.9 or later):

1. Open the `bridge` folder and double-click `install.command` (Mac). If macOS blocks it, or
   on Linux, run `python3 install.py` in that folder instead.
2. In FocusFence, open **Settings** and click **Check again**.
3. On **My lists**, click **Sort … sites**.

Sites go straight onto your lists. If one is in the wrong place, move it there with its
switch or by dragging it. Sites already on Work or Distractions aren't touched. The AI
also sorts what's in Not sure yet, and only leaves a site there when its name gives no clue. The categories show up in the charts on the Overview page.

**What is sent:** only the names of sites that are new or in Not sure yet, like `example.com`, to the
company behind the AI you chose (Anthropic, OpenAI, DeepSeek or Alibaba Cloud), and only when
you click the button. Page
addresses, titles, visit times and private network names are never sent.

**API keys** are saved, unencrypted, in this browser on your computer, and each is only sent to
the company it belongs to. Use one you can cancel. The provider bills you for what you use.

To remove the helper, run `python3 install.py --uninstall` in the `bridge` folder.

### 3. Start a focus session

Click the toolbar icon and pick 25, 50 or 90 minutes, or type your own length. While the
session runs, the popup shows the time left and how many distracting visits were stopped.
Below that is today's browsing time, split by list.

<img src="docs/screenshots/popup.png" alt="The toolbar popup, before and during a focus session" width="668">

### 4. Blocked sites: one click back, a pause to unblock

Sites on the Distractions list are blocked during a session, including tabs that are
already open and single-page apps such as YouTube Shorts.

- **Back to work** takes one click. It returns you to the last page in that tab that isn't
  blocked, or a new tab page if there is none.
- **Unblocking** takes a typed reason and a 10-second wait, so it's a decision rather than
  a reflex. Then pick: just this page, 10 minutes, or the rest of the session.

<img src="docs/screenshots/blocked.png" alt="The blocked page, with the unblock form open" width="586">

### 5. New sites: one question, then it's sorted

Every time you open a site that isn't on a list, in a session or not, a small card in the
corner asks which list it belongs on. Its best guess is highlighted.

- If you pick **Block** while a session is running, the page (and any other open tab of
  that site) is blocked right away. With no session running, it's saved for the next one.
- **×** means "ask me later" and waits an hour before asking about that site again.

<img src="docs/screenshots/site-question.png" alt="The corner card asking which list a new site belongs on" width="386">

### 6. Session review

When the session ends, a review opens with your focus time and where it went. You decide
on new sites, on "not sure" sites you spent time on, and on anything you unblocked:
one tap each. Past sessions, and the reasons you gave for unblocking, are listed below it.

<img src="docs/screenshots/review.png" alt="The session review page" width="762">

### 7. Overview: your day, week and month

The **Overview** page has one block per question:

- **The last 13 weeks:** every day at once. Click a day or a week to open it.
- **At a glance:** totals, your work and distraction shares next to the period before, and
  what stands out, such as the hours when you drift most.
- **Hour by hour / Day by day:** work, distractions and not-sure sites over time.
- **Your rhythm:** which hours of which weekdays you browse most (week and month).
- **What it was for:** detailed categories.
- **Top sites:** with a switch to fix any that are on the wrong list.

Switch between **Visits** (from Chrome's history, so it works right away for the past 90
days) and **Time** (recorded from when you install this version, while a site is in front
and you're active). Every chart over time has a table with the same numbers.

<img src="docs/screenshots/overview-day.png" alt="One day, hour by hour" width="720">

<img src="docs/screenshots/overview-month.png" alt="One month: glance, day by day, rhythm, categories and top sites" width="720">

### 8. Language

**Settings → Language** switches every screen between English and 简体中文, including the popup,
the blocked page and the new-site card. **Automatic** follows Chrome's language.

<img src="docs/screenshots/overview-zh.png" alt="The Overview page in Simplified Chinese" width="720">

## Default lists

First guesses come from a built-in list of about 480 sites, plus keyword hints for
everything else. You can change any of them.

- **Work:** developer tools, docs and office apps, email (Gmail, Outlook, Proton and more),
  LinkedIn, Wikipedia, AI assistants, and academic paper sites (arXiv, Google Scholar,
  PubMed, IEEE, ACM, publishers and conference proceedings).
- **Distractions:** social media, video and streaming, news, games, shopping (marketplaces
  and brand stores), travel booking (airlines, hotels, booking sites) and event tickets
  (Ticketmaster, StubHub and others).
- **Not sure yet:** YouTube, Discord, Spotify, Medium and similar sites that can go either way.

## Files

- `classify.js`: built-in sites, matching, first guesses (pure functions)
- `categories.js`: detailed categories, and what may be sent to an AI (pure functions)
- `stats.js`: day, week and month summaries (pure functions)
- `background.js`: sessions, blocking, time recording, the new-site question
- `ai.js`, `ai-panel.js`: AI sorting in the extension
- `cloud-ai.js`: DeepSeek and Qwen, with your own API key
- `i18n.js`, `zh.js`: languages. English text is the key, `zh.js` holds the Chinese
- `bridge/`: the helper Chrome starts to run Claude or Codex, its installer, and the AI's instructions (`prompt.txt`)
- `dashboard.*`, `charts.js`, `visits.js`: the Overview page
- `lists.*`, `review.*`, `settings.*`, `popup.*`, `blocked.*`: the other screens
- `shell.js`, `ui.js`, `styles.css`: shared page frame, parts and look

Your lists, times and reasons are kept in `chrome.storage` on your computer. Clearing all of
Chrome's history also deletes the recorded time.

## How the AI helper is locked down

An extension can't start programs, so Chrome starts a small Python program for it ([native
messaging](https://developer.chrome.com/docs/extensions/develop/concepts/native-messaging)).
Only this extension's id is allowed to use it. It does two things: report which tools are
signed in, and sort site names. The AI runs in an empty temporary folder, and answers that don't
fit the expected form are dropped. Each tool's own abilities are switched off:

- **Claude Code:** no tools, no settings or plugins loaded, nothing saved.
- **Codex:** read-only, with its shell, apps, plugins, browser and web search turned off.
- **DeepSeek Harness:** started with [`dsh-no-tools.yml`](bridge/dsh-no-tools.yml), which removes
  every tool (shell, files, web, skills, sub-agents), and with its own logging and run history off.
- **Qwen Code:** safe mode, plan (look-only) mode, every tool excluded except the answer form, and
  a limit of zero tool calls.

Each tool keeps its own sign-in; FocusFence never sees those passwords or keys.

## Tests

From this folder, run `python3 -m http.server 8765`, then open:

- http://127.0.0.1:8765/tests/classify-tests.html (should say "65/65 passed")
- http://127.0.0.1:8765/tests/stats-tests.html (should say "58/58 passed")

## Known gaps (prototype)

- **Easy to get around:** incognito mode (unless you allow the extension there), another
  browser, or turning the extension off. Closing these needs a small native Mac app.
- AI sorting works on whole sites. It can't tell a YouTube lecture from a YouTube rabbit hole.
- The AI helper installs on Mac and Linux, not Windows.
- DeepSeek, Qwen and the DeepSeek and Qwen command-line tools were tested against a stand-in
  service, not with real accounts. DeepSeek Harness is a developer preview and may change.
- "Just this page" allows that exact address. On sites that change the address as you
  scroll (for example the Shorts feed), the next page is blocked again.
- Time recording stops after 5 minutes without mouse or keyboard, unless the tab is playing
  sound. Time spent away before that still counts.

*Screenshots use sample browsing data.*
