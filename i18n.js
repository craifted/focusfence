// Languages. English text is the key, so code stays readable and a missing translation shows
// English instead of nothing. Chinese lives in zh.js.
import { ZH } from './zh.js';

export const LANGUAGES = [['auto', 'Automatic'], ['en', 'English'], ['zh', '简体中文']];
let lang = 'en';

// Reads the saved choice. 'auto' follows Chrome's own language. Call once before showing text.
export async function loadLang() {
  const area = globalThis.chrome?.storage?.local;
  if (!area) return; // test pages run outside the extension, in English
  const { lang: saved } = await area.get({ lang: 'auto' });
  const wanted = saved === 'auto' ? chrome.i18n.getUILanguage() : saved;
  lang = /^zh\b/i.test(wanted) ? 'zh' : 'en';
}

export const setLang = (value) => { lang = value; };
export const isZh = () => lang === 'zh';
export const locale = () => (isZh() ? 'zh-CN' : 'en-US');

// t('Sort {n} sites', { n: 5 })
export function t(text, values) {
  const out = isZh() && Object.hasOwn(ZH, text) ? ZH[text] : text;
  return values ? out.replace(/\{(\w+)\}/g, (all, k) => (k in values ? values[k] : all)) : out;
}

// One or many: tn(3, '{n} site', '{n} sites')
export const tn = (n, one, many, values) => t(n === 1 ? one : many, { n, ...values });

// Text written straight into an HTML file.
export function translatePage() {
  document.documentElement.lang = isZh() ? 'zh-CN' : 'en';
  document.title = t(document.title);
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) {
    const node = walk.currentNode;
    const text = node.data.trim();
    if (text) node.data = node.data.replace(text, () => t(text));
  }
  for (const n of document.querySelectorAll('[placeholder]')) n.placeholder = t(n.placeholder);
}
