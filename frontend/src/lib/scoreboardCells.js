/**
 * وصف خلية في لوحة ترتيب المسابقة.
 *
 * الخلية المكتوب فيها «−٢» أو «00:45» مش مفهومة لوحدها: قارئ الشاشة بيقرا
 * رقم من غير ما يقول أي مسألة ولا يعني إيه. الدالة دي بترجّع وصف منطقي
 * (كود المسألة + الحالة + المحاولات) والصفحة بتترجمه.
 */
export function cellState(code, cell) {
  const problem = String(code ?? '');
  if (!cell || cell.status === 'untried' || !cell.status) {
    // خلية مجمدة على مسألة ماتفتحتش قبل التجميد: المحاولات موجودة
    // بس أحكامها لسه ما اتكشفتش (ICPC بيرسمها ? (N)).
    const frozenAttempts = cell?.frozenAttempts ?? 0;
    if (frozenAttempts > 0) {
      return { code: problem, kind: 'frozen', attempts: cell.attempts ?? 0, frozenAttempts, time: null };
    }
    return { code: problem, kind: 'untried', attempts: 0, time: null };
  }
  if (cell.status === 'solved') {
    return { code: problem, kind: 'solved', attempts: cell.attempts ?? 0, time: cell.time ?? null };
  }
  // محاولات مجمدة فوق محاولات ظاهرة قبل التجميد: الخلايا بتترسم
  // مجمدة بس (الحكم النهائي لسه مستخبي).
  if (cell.frozenAttempts > 0) {
    return { code: problem, kind: 'frozen', attempts: cell.attempts ?? 0, frozenAttempts: cell.frozenAttempts, time: null };
  }
  return { code: problem, kind: 'tried', attempts: cell.attempts ?? 0, time: null };
}

/** نص الخلية المعروض: وقت الحل، أو عدد المحاولات الفاشلة، أو شرطة. */
export function cellText(state) {
  if (state.kind === 'solved') return state.time ?? '0';
  if (state.kind === 'frozen') return `? (${state.frozenAttempts ?? 0})`;
  if (state.kind === 'tried') return `−${state.attempts}`;
  return '—';
}
