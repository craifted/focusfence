# FocusFence (prototype)

A Chrome extension for people with ADHD. It builds your block list from your browsing
history, so you don't have to type in sites one by one, and it keeps you on work sites
during focus sessions.

## Install (about 2 minutes)

1. Open `chrome://extensions` in Chrome (Edge, Brave and Arc also work).
2. Turn on **Developer mode** (top right).
3. Click **Load unpacked** and choose this `focusfence` folder.
4. The setup page opens on its own. Fix any wrong guesses and click **Save my lists**.
5. Pin FocusFence from the puzzle-piece menu, then click it to start a session.

After changing the code, click the reload ↻ icon on FocusFence's card in `chrome://extensions`.

## How it works

| Step | What happens |
|---|---|
| **Setup** | Reads your last 90 days of history and groups it by site. Your 60 most-visited sites get sorted into **Work**, **Distractions** or **Not sure yet**; you only fix mistakes. You don't need to sort rarely visited sites. |
| **Focus session** | Pick 25, 50 or 90 minutes, or a custom length. Sites on the Distractions list are blocked, including tabs that are already open. Single-page apps such as YouTube Shorts are caught too. |
| **Blocked page** | "Back to work" takes one click and returns you to the last page in that tab that isn't blocked (or a new tab page if there is none). Unblocking takes a typed reason and a 10-second wait, then applies to just this page, 10 minutes, or the rest of the session. |
| **New sites** | Every time you open a site that isn't on a list (in a session or not), a small corner card asks which list it should go on: **Work**, **Block** or **Not sure**. Its best guess is highlighted. If you pick **Block** while a focus session is running, the page (and any other open tab of that site) is blocked right away; with no session running, it's saved for the next one. **×** means "ask me later" and waits an hour before asking about that site again. |
| **Session review** | Opens when the session ends. You decide on new sites, on "not sure" sites you spent time on, and on anything you unblocked. One tap each. |

Lists can also hold page rules, such as `youtube.com/shorts` = Distraction while
`youtube.com` stays allowed. The most specific rule wins.

## Files

- `classify.js`: site matching, first guesses, and history grouping (pure functions)
- `background.js`: sessions, blocking, time tracking, corner prompt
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
- First guesses come from a built-in list of about 150 sites plus keyword hints.
  An LLM could classify the long tail better.
- "Just this page" allows that exact address. On sites that change the address as you
  scroll (for example the Shorts feed), the next page is blocked again.
- Time tracking counts the active tab while Chrome is focused. It doesn't detect when
  you've stepped away.
