// ============================================================
// i18n.js — الواجهة الإنجليزية (بند ٤٠١)
// بيترجم النص المعروض على الشاشة من قاموس عبارات (i18n-dict.js)،
// الأطول أولًا، مع احترام حدود الكلمة العربية عشان ما يتلخبطش نص.
// ============================================================

import { DICT } from './i18n-dict.js';

const STORAGE_KEY = 'wz_lang';
const AR = /[\u0600-\u06FF]/;
const AR_DIGITS = { '٠': '0', '١': '1', '٢': '2', '٣': '3', '٤': '4', '٥': '5', '٦': '6', '٧': '7', '٨': '8', '٩': '9' };

let current = 'ar';
let matcher = null;
let observer = null;

function escapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// الكلمات المفردة القصيرة (من، في، كل، وظيفة…) لو اترجمت جوه جملة عربية بتطلع
// جملة مخلوطة: «آخر jobs نُشرت from 8 days». فبنستخدم القاموس على النص الكامل
// أو على عبارات (٨ حروف أو أكتر / فيها مسافة)، مش على كلمة ساكتة وسط جملة.
function isPhraseKey(k) {
  return k.length >= 8 || k.indexOf(' ') !== -1 || k.indexOf('<') !== -1 || k.indexOf('>') !== -1;
}

function buildMatcher() {
  if (matcher) return matcher;
  const keys = Object.keys(DICT).filter(function (k) { return DICT[k] && isPhraseKey(k); })
    .sort(function (a, b) { return b.length - a.length; });
  const parts = keys.map(function (k) {
    const pre = AR.test(k.charAt(0)) ? '(?<![\\u0600-\\u06FF])' : '';
    const post = AR.test(k.charAt(k.length - 1)) ? '(?![\\u0600-\\u06FF])' : '';
    return pre + escapeRe(k) + post;
  });
  matcher = new RegExp(parts.join('|'), 'g');
  return matcher;
}

// بيترجم نص واحد (لو فيه عبارات معروفة)
export function translateText(text) {
  if (!text || !AR.test(text)) return text;
  const whole = String(text).trim();
  if (DICT[whole]) {
    const keepLead = text.slice(0, text.indexOf(whole));
    return keepLead + DICT[whole];
  }
  let out = String(text).replace(buildMatcher(), function (m) { return DICT[m] !== undefined ? DICT[m] : m; });
  out = out.replace(/[٠-٩]/g, function (d) { return AR_DIGITS[d] || d; });
  return out;
}

const ATTRS = ['placeholder', 'title', 'aria-label', 'alt'];

function translateNode(node) {
  if (node.nodeType === 3) {
    const parent = node.parentNode;
    if (parent && parent.nodeName && /^(SCRIPT|STYLE|TEXTAREA|CODE|PRE)$/.test(parent.nodeName)) return;
    const value = node.nodeValue;
    if (!value || !AR.test(value)) return;
    const next = translateText(value);
    if (next !== value) node.nodeValue = next;
    return;
  }
  if (node.nodeType !== 1) return;
  const tag = node.nodeName;
  if (/^(SCRIPT|STYLE)$/.test(tag)) return;
  ATTRS.forEach(function (attr) {
    const v = node.getAttribute && node.getAttribute(attr);
    if (v && AR.test(v)) {
      const next = translateText(v);
      if (next !== v) node.setAttribute(attr, next);
    }
  });
  if (tag === 'OPTION' && node.textContent && AR.test(node.textContent)) {
    const next = translateText(node.textContent);
    if (next !== node.textContent) node.textContent = next;
  }
  Array.prototype.forEach.call(node.childNodes, translateNode);
}

// بيمشي على الصفحة كلها ويترجم اللي فيها
export function applyI18n(root) {
  if (current !== 'en') return;
  const target = root || document.body;
  if (!target) return;
  if (observer) observer.disconnect();
  try { translateNode(target); } catch (e) { /* تجاهل عقدة غريبة */ }
  if (observer) observer.observe(document.body, { childList: true, subtree: true, characterData: true });
}

export function lang() { return current; }
export function isEnglish() { return current === 'en'; }

export function setLang(next) {
  current = next === 'en' ? 'en' : 'ar';
  try { localStorage.setItem(STORAGE_KEY, current); } catch (e) { /* تجاهل */ }
  const html = document.documentElement;
  html.setAttribute('lang', current === 'en' ? 'en' : 'ar');
  html.setAttribute('dir', current === 'en' ? 'ltr' : 'rtl');
  if (current === 'en') applyI18n();
}

// الترجمة الإنجليزية متوقفة مؤقتًا: نصوص الواجهة الثابتة عربية بنسبة ٩٢–١٠٠٪،
// والقاموس بالاستبدال بيسرّب خلطة عربي/إنجليزي. لحد ما النصوص تتنقل لمفاتيح i18n
// بنثبّت اللغة عربي مهما كان محفوظ في المتصفح.
const EN_UI_ENABLED = false;

export function initLang() {
  if (!EN_UI_ENABLED) {
    current = 'ar';
    try { localStorage.removeItem(STORAGE_KEY); } catch (e) { /* تجاهل */ }
    document.documentElement.lang = 'ar';
    document.documentElement.dir = 'rtl';
    return;
  }
  let saved = null;
  try { saved = localStorage.getItem(STORAGE_KEY); } catch (e) { saved = null; }
  setLang(saved === 'en' ? 'en' : 'ar');
  if (!observer && typeof MutationObserver !== 'undefined') {
    let timer = null;
    observer = new MutationObserver(function () {
      if (current !== 'en') return;
      if (timer) clearTimeout(timer);
      timer = setTimeout(function () { timer = null; applyI18n(); }, 30);
    });
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
  }
}

export function toggleLang() {
  if (!EN_UI_ENABLED) return 'ar';
  setLang(current === 'en' ? 'ar' : 'en');
  return current;
}
