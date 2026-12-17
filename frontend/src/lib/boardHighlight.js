/**
 * الصف بتاع المستخدم في الترتيب العام.
 *
 * الطالب اللي بيدور على اسمه في لوحة فيها مئات الصفوف محتاج يلاقيه في لمحة،
 * زي ما بيحصل في ترتيب المسابقة الحيّة (scoreboard__me). المنطق هنا نقي
 * عشان يتختبر: بنقارن بمعرّف المستخدم، ومش بالاسم — الأسماء بتتكرر.
 */
export function isMyBoardRow(row, { userId = null } = {}) {
  if (!row || !userId) return false;
  return row.user_id === userId;
}

/** صفوف اللوحة بعد ما نعلّم صف المستخدم بـ isMe. */
export function markMyRow(rows = [], { userId = null } = {}) {
  return rows.map((row) => ({ ...row, isMe: isMyBoardRow(row, { userId }) }));
}
