// The page shown instead of a blocked site. Going back is one click; unblocking takes
// a reason and a 10-second pause, so it's a decision rather than a reflex.
import { send, favicon } from './ui.js';
import { t, tn } from './i18n.js';

const WAIT_SECONDS = 10;
const params = new URLSearchParams(location.search);
const url = params.get('u') || '';
const pattern = params.get('p') || '';

const $ = (id) => document.getElementById(id);
$('pattern').textContent = pattern;
$('icon').src = favicon(pattern || 'example.com');

let endsAt = null;
let waitLeft = WAIT_SECONDS;
let countdown = null;

function leftText() {
  if (!endsAt) return '';
  const mins = Math.max(0, Math.ceil((endsAt - Date.now()) / 60000));
  return tn(mins, '{n} minute left in this session.', '{n} minutes left in this session.');
}

async function refresh() {
  const { session } = await chrome.storage.local.get({ session: null });
  if (!session || Date.now() >= session.endsAt) {
    // Session ended while this page was open: just let them through.
    document.querySelector('h1').textContent = t('Your focus session is over');
    $('left').textContent = t('Nice work.');
    $('need').hidden = true;
    $('back').textContent = t('Continue to {x}', { x: pattern || t('the site') });
    $('back').onclick = () => location.replace(url);
    return false;
  }
  endsAt = session.endsAt;
  $('left').textContent = leftText();
  return true;
}

// Back to the last page in this tab that isn't blocked (the background worker passes it as
// ?r=). With no such page (say, a fresh tab), open a new tab page instead.
const backTo = /^https?:\/\//i.test(params.get('r') || '') ? params.get('r') : null;
$('back').onclick = async () => {
  if (backTo) {
    location.replace(backTo);
    return;
  }
  const tab = await chrome.tabs.getCurrent();
  chrome.tabs.update(tab.id, { url: 'chrome://newtab/' });
};

function updateButton() {
  const reasonOk = $('reason').value.trim().length >= 3;
  const go = $('go');
  if (waitLeft > 0) {
    go.disabled = true;
    go.textContent = t('Unblock (wait {n}s)', { n: waitLeft });
    $('hint').textContent = t('Take a breath. Is this really the next step of your task?');
  } else {
    go.disabled = !reasonOk;
    go.textContent = t('Unblock');
    $('hint').textContent = reasonOk ? '' : t('Write a few words about why you need it.');
  }
}

$('need').addEventListener('toggle', () => {
  if (!$('need').open || countdown) return;
  $('reason').focus();
  countdown = setInterval(() => {
    waitLeft -= 1;
    if (waitLeft <= 0) clearInterval(countdown);
    updateButton();
  }, 1000);
});
$('reason').addEventListener('input', updateButton);

$('form').addEventListener('submit', async (e) => {
  e.preventDefault();
  if ($('go').disabled) return;
  const scope = new FormData($('form')).get('scope');
  $('go').disabled = true;
  await send({ type: 'unblock', url, pattern, reason: $('reason').value.trim(), scope });
  location.replace(url);
});

updateButton();
refresh().then((active) => {
  if (active) setInterval(refresh, 15000);
});
