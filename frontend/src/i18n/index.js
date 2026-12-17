import { useCallback, useSyncExternalStore } from 'react';
import PATTERNS from './dict/patterns.js';

// قاموس الإنجليزي بيتحمّل عند الطلب: الواجهة اللي لغتها عربي مابتقراهوش خالص،
// فمش من العدل تدفع ~٥٠ كيلوبايت (مضغوطة) على كل صفحة عشان لغة مش بتستخدمها.
// الإنجليزي هو الافتراضي، فبنبدأ تحميله فورًا مع باقي حزم التطبيق ونستناه قبل
// أول رسم — يعني مفيش نص عربي بيلمع لحد ما الترجمة توصل.
let EN_DICT = {};
let dictPromise = null;

export function needsEnglishDict(lang) {
  return (lang ?? current) === 'en';
}

export function loadDictionary() {
  if (dictPromise) return dictPromise;
  dictPromise = import('./dict/index.js')
    .then((mod) => {
      EN_DICT = mod.EN_DICT ?? {};
      listeners.forEach((fn) => fn());
      return EN_DICT;
    })
    .catch(() => EN_DICT);
  return dictPromise;
}

export function dictionaryLoaded() {
  return Object.keys(EN_DICT).length > 0;
}

// Arabic is the source key; English is the default interface language.
// Users can switch to Arabic at any time and the choice persists in localStorage.
export const LANG_KEY = 'icpc.lang';
export const LANGS = ['en', 'ar'];

const TITLES = {
  ar: 'ICPC Hub — منصة تدريب وإدارة مسابقات ICPC',
  en: 'ICPC Hub — Competitive Programming Training & Contests',
};

function readStored() {
  try {
    const v = globalThis.localStorage?.getItem(LANG_KEY);
    return v === 'ar' ? 'ar' : 'en';
  } catch {
    return 'en';
  }
}

let current = readStored();
const listeners = new Set();

function applyDocument(lang) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.lang = lang;
  root.dir = lang === 'en' ? 'ltr' : 'rtl';
  document.title = TITLES[lang];
}

applyDocument(current);

/** عنوان المنصة الأساسي باللغة الحالية (المسار اللي مش ليه اسم صفحة بيرجع له). */
export function baseTitle() {
  return TITLES[current];
}

export function getLanguage() {
  return current;
}

function commitLanguage(lang) {
  current = lang;
  try {
    globalThis.localStorage?.setItem(LANG_KEY, lang);
  } catch {
    /* storage may be blocked; the switch still works for this visit */
  }
  applyDocument(lang);
  listeners.forEach((fn) => fn());
}

export function setLanguage(next, { animate = false } = {}) {
  const lang = next === 'ar' ? 'ar' : 'en';
  if (lang === current) return;

  const canAnimate =
    animate &&
    typeof document !== 'undefined' &&
    typeof document.startViewTransition === 'function' &&
    !globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;

  if (!canAnimate) {
    commitLanguage(lang);
    return;
  }

  const root = document.documentElement;
  root.setAttribute('data-vt', 'lang');
  try {
    const vt = document.startViewTransition(() => {
      commitLanguage(lang);
    });
    vt.finished.finally(() => {
      if (root.getAttribute('data-vt') === 'lang') root.removeAttribute('data-vt');
    });
  } catch {
    if (root.getAttribute('data-vt') === 'lang') root.removeAttribute('data-vt');
    commitLanguage(lang);
  }
}

export function toggleLanguage(options) {
  setLanguage(current === 'en' ? 'ar' : 'en', options);
}

function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

// Plain translation (usable outside components, e.g. in adapters).
// Placeholders look like {name} and are filled from vars.
// Exact dictionary first, then pattern rules for strings built at runtime.
function lookup(text) {
  if (EN_DICT[text] !== undefined) return EN_DICT[text];
  for (const [re, fn] of PATTERNS) {
    const m = text.match(re);
    if (m) return fn(m, lookup);
  }
  return text;
}

// الإنجليزية: «1 days» غلط. القاموس والأنماط بترجّع الجمع دايمًا، فبنصلّح
// المفرد بعد التعويض في مكان واحد — بيغطي النصوص الجاهزة والأنماط معًا.
const SINGULAR = {
  days: 'day',
  problems: 'problem',
  attempts: 'attempt',
  teams: 'team',
  contests: 'contest',
  tests: 'test',
  hours: 'hour',
  minutes: 'minute',
  submissions: 'submission',
  members: 'member',
  users: 'user',
  weeks: 'week',
  items: 'item',
  rounds: 'round',
};

function singularizeEnglish(out) {
  return out.replace(/\b1 (days|problems|attempts|teams|contests|tests|hours|minutes|submissions|members|users|weeks|items|rounds)\b/g, (m, plural) => `1 ${SINGULAR[plural]}`);
}

export function translate(text, vars) {
  if (typeof text !== 'string') return text;
  let out = current === 'en' ? lookup(text) : text;
  if (vars) {
    out = out.replace(/\{(\w+)\}/g, (m, key) => (vars[key] !== undefined ? String(vars[key]) : m));
  }
  return current === 'en' ? singularizeEnglish(out) : out;
}

export function useLanguage() {
  return useSyncExternalStore(subscribe, getLanguage, getLanguage);
}

// Returns t(arabicText, vars). Its identity changes with the language so
// memoised values that depend on it recompute after a switch.
export function useT() {
  const lang = useLanguage();
  return useCallback((text, vars) => translate(text, vars), [lang]);
}
