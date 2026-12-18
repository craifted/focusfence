# FocusFence (prototype)

A Chrome extension for people with ADHD. It builds your block list from your browsing
history, so you don't have to type in sites one by one, and it keeps you on work sites
during focus sessions.

## Install (about 2 minutes)

1. Download this repository: the green **Code** button → **Download ZIP** (then unzip it),
   or `git clone https://github.com/yuxuanliii/focusfence.git`.
2. Open `chrome://extensions` in Chrome (Edge, Brave and Arc also work).
3. Turn on **Developer mode** (top right).
4. Click **Load unpacked** and choose the `focusfence` folder.
5. The setup page opens on its own. Fix any wrong guesses and click **Save my lists**.
6. Pin FocusFence from the puzzle-piece menu, then click it to start a session.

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

### 2. Start a focus session

Click the toolbar icon and pick 25, 50 or 90 minutes, or type your own length. While the
session runs, the popup shows the time left and how many distracting visits were stopped.

<img src="docs/screenshots/popup.png" alt="The toolbar popup, before and during a focus session" width="668">

### 3. Blocked sites: one click back, a pause to unblock

Sites on the Distractions list are blocked during a session, including tabs that are
already open and single-page apps such as YouTube Shorts.

- **Back to work** takes one click. It returns you to the last page in that tab that isn't
  blocked, or a new tab page if there is none.
- **Unblocking** takes a typed reason and a 10-second wait, so it's a decision rather than
  a reflex. Then pick: just this page, 10 minutes, or the rest of the session.

<img src="docs/screenshots/blocked.png" alt="The blocked page, with the unblock form open" width="586">

### 4. New sites: one question, then it's sorted

Every time you open a site that isn't on a list, in a session or not, a small card in the
corner asks which list it belongs on. Its best guess is highlighted.

- If you pick **Block** while a session is running, the page (and any other open tab of
  that site) is blocked right away. With no session running, it's saved for the next one.
- **×** means "ask me later" and waits an hour before asking about that site again.

<img src="docs/screenshots/site-question.png" alt="The corner card asking which list a new site belongs on" width="386">

### 5. Session review

When the session ends, a review opens with your focus time and where it went. You decide
on new sites, on "not sure" sites you spent time on, and on anything you unblocked:
one tap each.

<img src="docs/screenshots/review.png" alt="The session review page" width="762">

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

- `classify.js`: site matching, first guesses, and history grouping (pure functions)
- `background.js`: sessions, blocking, time tracking, the new-site question
- `lists.*`: setup screen and list editor (also the extension's Options page)
- `popup.*`, `blocked.*`, `review.*`: the other screens
- Everything is stored in `chrome.storage.local`. Nothing is sent anywhere.

## Tests

The site-matching and classification logic has a browser test page. From this folder, run
`python3 -m http.server 8765`, then open http://127.0.0.1:8765/tests/classify-tests.html.
It should say "65/65 passed".

## Known gaps (prototype)

- **Easy to get around:** incognito mode (unless you allow the extension there), another
  browser, or turning the extension off. Closing these needs a small native Mac app.
- Keyword guesses for unknown sites are simple. An LLM could classify the long tail better.
- "Just this page" allows that exact address. On sites that change the address as you
  scroll (for example the Shorts feed), the next page is blocked again.
- Time tracking counts the active tab while Chrome is focused. It doesn't detect when
  you've stepped away.

*Screenshots use sample browsing data.*
