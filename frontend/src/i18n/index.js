import { useCallback, useSyncExternalStore } from 'react';
import { AR_EG_DICT } from './arEg.js';
import PATTERNS from './dict/patterns.js';
import { GROUP_LOADERS, ROUTE_GROUPS, groupsMissing } from './dict/layers.js';
import { shouldRequestFullDict } from '../lib/dictFallback.js';
import { arabicTopic } from '../lib/topicLabels.js';

// قاموس الإنجليزي بيتحمّل عند الطلب: الواجهة اللي لغتها عربي مابتقراهوش خالص،
// فمش من العدل تدفع ~٥٠ كيلوبايت (مضغوطة) على كل صفحة عشان لغة مش بتستخدمها.
// الإنجليزي هو الافتراضي، فبنبدأ تحميله فورًا مع باقي حزم التطبيق ونستناه قبل
// أول رسم — يعني مفيش نص عربي بيلمع لحد ما الترجمة توصل.
let EN_DICT = {};
let dictPromise = null;
// كل تحميل قاموس بيزوّد النسخة. useT بيتابعها، فالنصوص اللي وصلت متأخر
// (قاموس أساسي أو قاموس صفحة) بتظهر من غير ما المستخدم يعمل أي حاجة.
let dictVersion = 0;

export function dictionaryVersion() {
  return dictVersion;
}

function dictChanged() {
  dictVersion += 1;
  listeners.forEach((fn) => fn());
}

export function needsEnglishDict(lang) {
  return (lang ?? current) === 'en';
}

export function loadDictionary() {
  if (dictPromise) return dictPromise;
  dictPromise = import('./dict/index.js')
    .then((mod) => {
      Object.assign(EN_DICT, mod.EN_DICT ?? {});
      dictChanged();
      return EN_DICT;
    })
    .catch(() => EN_DICT);
  return dictPromise;
}

export function dictionaryLoaded() {
  return Object.keys(EN_DICT).length > 0;
}

const loadedGroups = new Set();
const wantedGroups = new Set();

/**
 * قاموس صفحة معيّنة: بيتحمّل قبل ما الصفحة ترسم، فالمستخدم الإنجليزي مابيشوفش
 * نص عربي لمح البصر. الصفحات اللي مالهاش مدخل في layers.js بترجع فورًا.
 */
export function loadRouteDict(page) {
  const groups = ROUTE_GROUPS[page] ?? [];
  // الواجهة عربي؟ مفيش قاموس إنجليزي محتاجينه — بنفتكر الطلب بس، لو المستخدم
  // حوّل للإنجليزي بعدين بنجيب اللي اتطلب.
  if (!needsEnglishDict()) {
    groups.forEach((g) => wantedGroups.add(g));
    return Promise.resolve();
  }
  const pending = groups
    .filter((g) => !loadedGroups.has(g))
    .map(async (g) => {
      const loader = GROUP_LOADERS[g];
      if (!loader) return;
      const mod = await loader();
      Object.assign(EN_DICT, mod.default ?? {});
      loadedGroups.add(g);
    });
  if (!pending.length) return Promise.resolve();
  return Promise.all(pending).then(() => dictChanged());
}

// Arabic is the source key and the default interface language (colloquial Egyptian via AR_EG_DICT).
// Users can switch to English at any time and the choice persists in localStorage.
export const LANG_KEY = 'icpc.lang';
export const LANGS = ['en', 'ar'];

const TITLES = {
  ar: 'ICPC Hub — مكانك تتمرّن وتكسب مسابقات ICPC',
  en: 'ICPC Hub — Competitive Programming Training & Contests',
};

function readStored() {
  try {
    const v = globalThis.localStorage?.getItem(LANG_KEY);
    // العربي هو الافتراضي: الإنجليزي بيظهر بس لو المستخدم اختاره بنفسه.
    return v === 'en' ? 'en' : 'ar';
  } catch {
    return 'ar';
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
  // التحويل للإنجليزي بعد ما بدأنا بالعربي: القاموس الأساسي + مجموعات
  // الصفحات اللي اتفتحت بالعربي (اللي اتفتكرت في wantedGroups وما اتنزّلتش).
  // الشرط مش «القاموس مش محمّل» بس: ممكن يكون محمّل من زيارة إنجليزي قديمة،
  // والمجموعات لسه ناقصة — وقتها الصفحة تفضل عربي في واجهة إنجليزي.
  if (lang === 'en') {
    const pending = groupsMissing({ wanted: [...wantedGroups], loaded: [...loadedGroups] });
    if (!dictionaryLoaded() || pending.length) {
      loadDictionary()
        .then(() =>
          Promise.all(
            pending.map(async (group) => {
              const mod = await GROUP_LOADERS[group]();
              Object.assign(EN_DICT, mod.default ?? {});
              loadedGroups.add(group);
            }),
          ),
        )
        .then(() => dictChanged())
        .catch(() => {
          /* القاموس مش حرج: الصفحة بتكمل بالعربي بدل ما تقف */
        });
    }
  }
  listeners.forEach((fn) => fn());
}

export function setLanguage(next, { animate = false } = {}) {
  const lang = next === 'ar' ? 'ar' : 'en';
  if (lang === current) return;

  // التحويل للإنجليزي والقاموس لسه مش محمّل: بنستناه الأول بدل ما نحوّل
  // والواجهة عربي، لأن اللمعة دي بتخلي المستخدم يشك إن الزرار مش شغال.
  if (lang === 'en' && !dictionaryLoaded()) {
    loadDictionary().finally(() => commitWithAnimation(lang, animate));
    return;
  }

  commitWithAnimation(lang, animate);
}

function commitWithAnimation(lang, animate) {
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
// شبكة أمان: مفتاح مش موجود في الطبقات المحمّلة → بنجيب القاموس كله مرة
// واحدة، والنص بيتحدّث إنجليزي أول ما يوصل بدل ما يفضل عربي.
let fullDictRequested = false;
function requestFullDict() {
  if (fullDictRequested) return;
  fullDictRequested = true;
  Promise.all(
    Object.values(GROUP_LOADERS).map(async (load) => {
      const mod = await load();
      Object.assign(EN_DICT, mod.default ?? {});
    }),
  )
    .then(() => listeners.forEach((fn) => fn()))
    .catch(() => {
      /* فشل تحميل طبقة زيادة مابيكسرش الصفحة: النص بيفضل زي ما هو */
    });
}

function lookup(text) {
  if (EN_DICT[text] !== undefined) return EN_DICT[text];
  // فيه نمط بيتغطّى؟ ساعتها مش محتاجين القاموس كله.
  const covered = PATTERNS.some(([re]) => re.test(text));
  if (shouldRequestFullDict({ lang: current, found: covered, requested: fullDictRequested })) {
    requestFullDict();
  }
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
  solutions: 'solution',
  contestants: 'contestant',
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
  // أسماء المواضيع بتيجي من الـAPI إنجليزي، ومالهاش مدخل في الـdict (اللي
  // بيحوّل عربي → إنجليزي)، فبنحوّلها هنا عشان تظهر عربي في واجهة عربي.
  let out = current === 'en' ? lookup(text) : (AR_EG_DICT[text] ?? arabicTopic(text) ?? text);
  if (vars) {
    out = out.replace(/\{(\w+)\}/g, (m, key) => (vars[key] !== undefined ? String(vars[key]) : m));
  }
  return current === 'en' ? singularizeEnglish(out) : out;
}

/**
 * ليبل والرقم بتاعه في مكانين (كروت أرقام المنصة: الرقم كبير والليبل تحته).
 *
 * الإصلاح في translate بيشتغل على «1 X» ملزوقين، والكروت بتفصلهم — فكانت
 * بتطلع «1 contests on the platform». الدالة دي بتفرد أول اسم جمع نعرفه في
 * الليبل الإنجليزي لما الرقم ١.
 */
export function countedLabel(text, count) {
  if (current !== 'en' || typeof text !== 'string') return text;
  if (Number(count) !== 1) return text;
  // أول اسم جمع في النص، مش أول مفتاح في القايمة: «tests on the problems»
  // لازم يبقى «test on the problems» مش العكس.
  let first = null;
  for (const [plural, singular] of Object.entries(SINGULAR)) {
    const match = new RegExp(`\\b${plural}\\b`).exec(text);
    if (match && (first === null || match.index < first.index)) first = { index: match.index, plural, singular };
  }
  if (!first) return text;
  return text.slice(0, first.index) + first.singular + text.slice(first.index + first.plural.length);
}

export function useLanguage() {
  return useSyncExternalStore(subscribe, getLanguage, getLanguage);
}

// Returns t(arabicText, vars). Its identity changes with the language so
// memoised values that depend on it recompute after a switch.
const dictSnapshot = () => `${current}:${dictVersion}`;

export function useT() {
  // بنتابع (اللغة + نسخة القاموس): قاموس صفحة بيوصل بعد الرسم لازم يعمل رندر،
  // وإلا الصفحة تفضل عربي في واجهة إنجليزي لحد ما المستخدم يعمل حاجة.
  const snapshot = useSyncExternalStore(subscribe, dictSnapshot, dictSnapshot);
  return useCallback((text, vars) => translate(text, vars), [snapshot]);
}
