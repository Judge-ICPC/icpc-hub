/**
 * «المواضيع اللي محتاجة شغل»: تقدم الطالب في كل موضوع من بيانات البنك.
 *
 * البنك فيه فلتر بالموضوع، بس الطالب مش عارف يبدأ بأنهي موضوع. الرقم اللي
 * بيفرق مش عدد المسائل في الموضوع، هو كام مسألة جرّبها ومسك فيها مقابل
 * المحلولة. البيانات كلها من صفوف البنك نفسها (solved/attempted) — مفيش أي
 * طلب إضافي ولا حساب على السيرفر.
 *
 * الدالة نقيّة عشان الاختبار يغطي الترتيب والحالات الحدّية.
 */
export function topicProgress(items = []) {
  const byTopic = new Map();
  for (const item of items ?? []) {
    if (!item || !item.topic) continue;
    const entry = byTopic.get(item.topic) ?? { topic: item.topic, total: 0, solved: 0, stuck: 0, tried: 0 };
    entry.total += 1;
    if (item.solved) entry.solved += 1;
    if (item.attempted || item.solved) entry.tried += 1;
    if (item.attempted && !item.solved) entry.stuck += 1;
    byTopic.set(item.topic, entry);
  }
  return [...byTopic.values()].map((entry) => ({
    ...entry,
    // نسبة الحل في الموضوع؛ صفر محاولات = مش معروف، مش «صفر٪».
    ratio: entry.tried ? Math.round((entry.solved / entry.tried) * 100) : null,
  }));
}

/**
 * أضعف المواضيع: اللي مسكت فيها أكتر الأول، وبعدها الأقل نسبة حل. المواضيع
 * اللي مسألتين أو أقل مش كفاية للحكم عليها، فبتتستبعد.
 */
export function weakTopics(items = [], { limit = 3, minProblems = 3 } = {}) {
  return topicProgress(items)
    .filter((entry) => entry.total >= minProblems && entry.solved < entry.total)
    .sort((a, b) => {
      if (b.stuck !== a.stuck) return b.stuck - a.stuck;
      const ra = a.ratio ?? 101;
      const rb = b.ratio ?? 101;
      if (ra !== rb) return ra - rb;
      return b.total - a.total;
    })
    .slice(0, Math.max(0, limit));
}
