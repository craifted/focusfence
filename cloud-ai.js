// AI sorting with your own API key, straight from the extension: no helper program needed.
// Both services speak the same "chat completions" format.

// `cli`: the same company's command-line tool, used through the helper when no key is saved here.
export const CLOUD_AI = {
  deepseek: {
    name: 'DeepSeek',
    company: 'DeepSeek',
    cli: { id: 'dsh', command: 'dsh', signIn: 'dsh web' },
    url: () => 'https://api.deepseek.com/chat/completions',
    options: { model: 'deepseek-flash', thinking: { type: 'disabled' } },
  },
  qwen: {
    name: 'Qwen',
    company: 'Alibaba Cloud',
    cli: { id: 'qwen', command: 'qwen', signIn: 'qwen' },
    // A key only works in the region it was made in.
    regions: [['china', 'China'], ['intl', 'International']],
    url: (region) => `https://${region === 'intl' ? 'dashscope-intl' : 'dashscope'}.aliyuncs.com/compatible-mode/v1/chat/completions`,
    options: { model: 'qwen3.8-flash', enable_thinking: false },
  },
};

const TIMEOUT = 90000;

const FORMAT = `Answer with json only, in exactly this form:
{"sites":[{"host":"github.com","category":"coding","list":"work","reason":"Code hosting"}]}`;

function problem(code, error) {
  return { ok: false, code, error };
}

function problemFor(status, message) {
  if (status === 401 || status === 403) return problem('bad_key', message);
  if (status === 402 || /arrear|balance|quota/i.test(message)) return problem('no_credit', message);
  if (status === 429 || status === 503) return problem('rate_limit', message);
  return problem('failed', `${status}: ${message}`);
}

// Same reply shape as the helper: { ok, tool, sites } or { ok: false, code, error }.
export async function askCloudAi({ tool, key, region, sites, categories }) {
  const ai = CLOUD_AI[tool];
  const rules = await (await fetch(chrome.runtime.getURL('bridge/prompt.txt'))).text();
  const list = categories.map((c) => `- ${c.id}: ${c.label} (${c.hint})`).join('\n');
  const body = JSON.stringify({
    ...ai.options,
    response_format: { type: 'json_object' },
    messages: [
      { role: 'system', content: `${rules}\n${FORMAT}` },
      { role: 'user', content: `Categories:\n${list}\n\nSites to sort:\n${JSON.stringify(sites)}` },
    ],
  });
  // Now and then a service sends back an empty or broken answer. Try those once more.
  for (let attempt = 1; ; attempt++) {
    let res;
    let data;
    try {
      res = await fetch(ai.url(region), {
        method: 'POST', body, credentials: 'omit', signal: AbortSignal.timeout(TIMEOUT),
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
      });
      data = await res.json().catch(() => ({}));
    } catch (e) {
      return problem(e.name === 'TimeoutError' ? 'timeout' : 'network', String(e.message || e));
    }
    if (!res.ok) return problemFor(res.status, String(data.error?.message || data.message || res.statusText).slice(0, 200));
    try {
      const answer = JSON.parse(data.choices[0].message.content);
      if (Array.isArray(answer.sites)) return { ok: true, tool, sites: answer.sites };
    } catch {
      // fall through to the retry
    }
    if (attempt === 2) return problem('failed', 'The AI sent an answer FocusFence could not read.');
  }
}
