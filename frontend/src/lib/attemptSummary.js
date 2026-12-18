/**
 * «محاولاتي» على صفحة المسألة: كام مرة سلّمت، آخر حكم، وآخر محاولة إمتى.
 *
 * الطالب بيرجع لمسألة بعد يومين ومش فاكر هو وقف فين: سلّم كام مرة، آخر حكم
 * كان إيه، ولا ده أول مرة. البيانات من سجل تسليماته المفلتر على المسألة —
 * مفيش حساب جديد على السيرفر.
 *
 * الدوال نقيّة عشان الاختبار يغطي الصفوف الناقصة والترتيب.
 */

/** آخر تسليمة (الأحدث بـcreated_at، وبعدها أول صف لو التواريخ ناقصة). */
export function latestSubmission(rows = []) {
  let latest = null;
  for (const row of rows ?? []) {
    if (!row) continue;
    const at = new Date(row.created_at ?? 0).getTime();
    if (!latest) {
      latest = { row, at };
      continue;
    }
    if (Number.isFinite(at) && at > latest.at) latest = { row, at };
  }
  return latest?.row ?? null;
}

/**
 * ملخّص المحاولات. `accepted` بيقول إن فيه حل مقبول بالفعل (وقتها الرسالة
 * بتفرق: «حليتها» مش «جرّبتها»).
 */
export function attemptSummary(rows = [], total = null) {
  const list = (rows ?? []).filter(Boolean);
  // `rows` صفحة (٢٠ صف في النداء)، و`total` هو العدد الحقيقي من السيرفر.
  // من غير كده الطالب اللي عنده ٥٠ محاولة بيشوف «٢٠».
  const totalCount = Number.isFinite(Number(total)) && Number(total) > list.length ? Number(total) : list.length;
  if (!list.length) {
    return { count: totalCount, accepted: false, lastVerdict: null, lastAt: null };
  }
  const last = latestSubmission(list);
  return {
    count: totalCount,
    accepted: list.some((row) => row.verdict === 'accepted'),
    lastVerdict: last?.verdict ?? null,
    lastAt: last?.created_at ?? null,
  };
}
