/**
 * قائمة مسائل محفوظة — «أرجع للمسألة دي بعدين».
 *
 * المتسابق بيعدّي على البنك كله قبل المسابقة وبيجمّع مسائل عايز يرجع لها؛
 * قبل كده كان لازم يفتكرها أو يفتح تاب لكل واحدة. القائمة بتتخزن على جهاز
 * الطالب (localStorage) — مفيش حالة على السيرفر ولا حساب مطلوب، فبتشتغل حتى
 * لو الـ API واقع.
 *
 * بنحفظ بيانات كفاية لعرض المسألة في القائمة (العنوان، الموضوع، المستوى)
 * لأن البنك نفسه ممكن يكون مش محمّل وقت ما الطالب يفتح القائمة.
 */

export const SAVED_KEY = 'icpc.saved.v1';
// سقف واقعي: القائمة أداة تدريب، مش أرشيف. أكتر من كده بيبقى حشو وبيتقّل التخزين.
export const SAVED_MAX = 300;

/** مفتاح المسألة الثابت: الـslug، وبعده المعرّف، وبعده الكود. */
export function problemKey(problem) {
  if (!problem) return '';
  const raw = problem.slug ?? problem.id ?? problem.code;
  if (raw === null || raw === undefined) return '';
  return String(raw).trim();
}

/** بنشيل التكرار والمدخلات الباظة، والأحدث الأول. */
export function normalizeSaved(list) {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  const out = [];
  for (const item of list) {
    // بنقبل مفتاح جاهز ({key}) أو مسألة كاملة — القراءة من التخزين بترجّع
    // مدخلات فيها key، فمينفعش نعيد حساب المفتاح من slug/id بس.
    const key =
      typeof item === 'string'
        ? item.trim()
        : item && typeof item === 'object' && typeof item.key === 'string'
          ? item.key.trim()
          : problemKey(item);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(typeof item === 'string' ? { key } : { ...item, key });
    if (out.length >= SAVED_MAX) break;
  }
  return out;
}

export function readSaved(storage) {
  try {
    const raw = storage?.getItem(SAVED_KEY);
    if (!raw) return [];
    return normalizeSaved(JSON.parse(raw));
  } catch {
    return [];
  }
}

export function writeSaved(storage, list) {
  try {
    storage?.setItem(SAVED_KEY, JSON.stringify(normalizeSaved(list)));
    return true;
  } catch {
    return false;
  }
}

export function isSaved(list, key) {
  if (!key) return false;
  return normalizeSaved(list).some((item) => item.key === key);
}

/**
 * إضافة/إزالة. بترجّع القائمة الجديدة + هل المسألة بقت محفوظة، عشان الشاشة
 * تعرض الحالة الصح من غير ما تعيد الحساب.
 */
export function toggleSaved(list, problem, now = Date.now()) {
  const key = problemKey(problem);
  const current = normalizeSaved(list);
  if (!key) return { list: current, saved: false, changed: false };
  const existing = current.find((item) => item.key === key);
  if (existing) {
    return { list: current.filter((item) => item.key !== key), saved: false, changed: true };
  }
  const entry = {
    key,
    title: problem.title ?? '',
    slug: problem.slug ?? null,
    topic: problem.topic ?? null,
    difficulty: problem.difficulty ?? null,
    at: now,
  };
  return { list: [entry, ...current].slice(0, SAVED_MAX), saved: true, changed: true };
}

/** مجموعة المفاتيح — للفلترة السريعة في البنك. */
export function savedKeys(list) {
  return new Set(normalizeSaved(list).map((item) => item.key));
}

/** المسائل المحفوظة من قائمة البنك، بنفس ترتيب البنك. */
export function filterSavedProblems(problems, list) {
  const keys = savedKeys(list);
  if (!keys.size) return [];
  return (problems ?? []).filter((problem) => keys.has(problemKey(problem)));
}

/** ملخّص للعنوان: كام مسألة وكام موضوع مختلف — بيتعرض في رأس صفحة المحفوظة. */
export function savedListSummary(list) {
  const items = normalizeSaved(list);
  const topics = new Set(items.map((item) => item.topic).filter(Boolean));
  return { count: items.length, topics: topics.size };
}
