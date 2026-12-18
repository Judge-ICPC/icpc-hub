/**
 * آخر المسائل اللي فتحتها — قائمة صغيرة على الجهاز.
 *
 * الطالب بيروح وييجي بين مسألتين أو تلاتة وهو بيحل أو بيراجع، وكل مرة يفتح
 * البنك ويدوّر على نفس المسألة. القائمة دي بتخلي لوحة البحث السريع (Ctrl+K)
 * تفتح على آخر اللي كان شغال عليه.
 *
 * مفيش حالة على السيرفر ولا طلب شبكة: كله من التخزين المحلي.
 */
export const RECENT_KEY = 'icpc.recentProblems.v1';
export const RECENT_MAX = 8;

export function normalizeRecent(list) {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  const out = [];
  for (const item of list) {
    const slug = typeof item === 'string' ? item.trim() : String(item?.slug ?? '').trim();
    if (!slug || seen.has(slug)) continue;
    seen.add(slug);
    out.push(typeof item === 'string' ? { slug } : { ...item, slug });
    if (out.length >= RECENT_MAX) break;
  }
  return out;
}

export function readRecent(storage) {
  try {
    const raw = storage?.getItem(RECENT_KEY);
    if (!raw) return [];
    return normalizeRecent(JSON.parse(raw));
  } catch {
    return [];
  }
}

/** بيسجّل مسألة كآخر واحدة اتفتحت. نفس المسألة بتتنقل للأول مش بتتكرر. */
export function recordRecent(storage, problem, now = Date.now()) {
  const slug = String(problem?.slug ?? '').trim();
  if (!slug) return readRecent(storage);
  const entry = {
    slug,
    title: problem.title ?? '',
    title_en: problem.title_en ?? '',
    topic: problem.topic ?? null,
    difficulty: problem.difficulty ?? null,
    at: now,
  };
  const next = normalizeRecent([entry, ...readRecent(storage)]).slice(0, RECENT_MAX);
  try {
    storage?.setItem(RECENT_KEY, JSON.stringify(next));
  } catch {
    /* التخزين مقفول: القائمة مش مهمة لدرجة إنها توقف الصفحة */
  }
  return next;
}
