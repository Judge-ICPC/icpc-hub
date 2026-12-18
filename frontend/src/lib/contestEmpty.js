/**
 * صفحة المسابقات لما مفيش مسابقة تتعرض.
 *
 * المشكلة اللي الدالة دي بتحلها: «مفيش محاكاة منشورة دلوقتي» كانت شاشة ميتة —
 * لا بتقول للزائر يعمل إيه، ولا بتوريه مسابقة خلصت ونتايجها جاهزة. والقرار
 * نفسه (تحميل / خطأ / آخر مسابقة / مفيش خالص) كان متبعتر في تيرناري جوه JSX
 * وصعب يتختبر.
 */

function timeOf(value) {
  if (value === null || value === undefined || value === '') return null;
  const ms = new Date(value).getTime();
  return Number.isFinite(ms) ? ms : null;
}

/** آخر مسابقة خلصت فعلًا — الأحدث انتهاءً، والجارية والجاية بتتجاهل. */
export function lastFinishedContest(contests = [], now = Date.now()) {
  const finished = (contests ?? [])
    .filter(Boolean)
    .map((contest) => ({
      id: contest.slug ?? contest.id ?? null,
      title: contest.title ?? '',
      end: timeOf(contest.end_time ?? contest.ends_at),
    }))
    .filter((contest) => contest.id && contest.end !== null && contest.end <= now)
    .sort((a, b) => b.end - a.end)[0];
  if (!finished) return null;
  return {
    id: finished.id,
    title: finished.title,
    endedAt: finished.end,
    secondsAgo: Math.max(0, Math.floor((now - finished.end) / 1000)),
  };
}

/**
 * الحالة اللي تتفرض على الزائر: loading → error → آخر مسابقة خلصت → مفيش خالص.
 * الخطأ بياخد أولوية على «آخر مسابقة» لأن قايمة فشلت مش زي قايمة فاضية.
 */
export function emptyContestView({ loading = false, error = null, contests = [], now = Date.now() } = {}) {
  if (loading) return { kind: 'loading' };
  if (error) return { kind: 'error' };
  const last = lastFinishedContest(contests, now);
  if (last) return { kind: 'last', contest: last };
  return { kind: 'none' };
}
