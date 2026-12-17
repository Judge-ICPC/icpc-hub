/**
 * تسليمات واقفة في طابور التصحيح.
 *
 * ليه؟ على السيرفرلس العملية بتتجمّد بعد الرد، فالتسليم اللي عدّى ميزانية
 * الوقت بيفضل pending لحد ما حد ياخده تاني. الطالب عنده recheck من صفحته،
 * بس لو حصل في مسابقة حيّة الأدمن لازم يشوف الحالة قبل ما الطلبة يشتكوا.
 *
 * الدالة دي نقيّة: بتاخد صفوف التسليمات وبترجّع ملخص — عشان تتختبر من غير
 * داتابيز ولا وقت حقيقي.
 */

// بعد دقيقتين التسليم يعتبر واقف: ده نفس حد الحجز القديم في recheck.js.
export const STUCK_AFTER_MS = 120000;

export function stuckSummary(rows = [], { now = Date.now(), stuckMs = STUCK_AFTER_MS, limit = 20 } = {}) {
  const items = [];
  let pending = 0;
  let oldestMinutes = 0;
  for (const row of rows) {
    if (!row || row.verdict !== 'pending') continue;
    pending += 1;
    const created = Date.parse(row.created_at ?? '');
    const ageMs = Number.isFinite(created) ? Math.max(0, now - created) : 0;
    const minutes = Math.floor(ageMs / 60000);
    if (minutes > oldestMinutes) oldestMinutes = minutes;
    if (ageMs < stuckMs) continue;
    items.push({
      id: row.id,
      user_id: row.user_id ?? null,
      problem_id: row.problem_id ?? null,
      minutes,
      claimed: Boolean(row.judged_at),
    });
  }
  items.sort((a, b) => b.minutes - a.minutes);
  return { pending, stuck: items.length, oldestMinutes, items: items.slice(0, limit) };
}
