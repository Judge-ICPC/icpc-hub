/**
 * اختيار المسابقة اللي صفحة المحاكاة بتفتحها.
 *
 * الترتيب: المسابقة اللي الطالب اختارها بنفسه ← الجارية الآن ← أقرب مسابقة
 * جاية ← أول مسابقة في القايمة. قبل كده كان الترتيب «الجارية ← أول واحدة في
 * القايمة»، فلو مفيش مسابقة جارية والصفحة فيها مسابقة قديمة خلصت ومسابقة
 * بتبدأ بعد ساعة، الصفحة كانت بتفتح القديمة — يعني الطالب اللي داخل يشوف
 * الجاية كان بيشوف جولة خلصت.
 */

/** وقت صالح بالمللي، أو null — التواريخ الغلط ما تشاركش في المقارنة. */
function timeOf(value) {
  if (value === null || value === undefined || value === '') return null;
  const ms = new Date(value).getTime();
  return Number.isFinite(ms) ? ms : null;
}

const startOf = (contest) => timeOf(contest?.start_time ?? contest?.startAt);
const endOf = (contest) => timeOf(contest?.end_time ?? contest?.endAt);

export function pickContest(items, now = Date.now(), slugOverride = null) {
  const list = Array.isArray(items) ? items.filter((c) => c && typeof c === 'object') : [];
  if (!list.length) return null;

  if (slugOverride) {
    const chosen = list.find((c) => c.slug === slugOverride);
    if (chosen) return chosen;
  }

  const active = list.find((c) => {
    const start = startOf(c);
    const end = endOf(c);
    return start !== null && end !== null && start <= now && now <= end;
  });
  if (active) return active;

  const upcoming = list
    .filter((c) => {
      const start = startOf(c);
      return start !== null && start > now;
    })
    .sort((a, b) => startOf(a) - startOf(b))[0];
  if (upcoming) return upcoming;

  return list[0];
}

/**
 * المسابقة المطلوبة من اللينك: /contest?contest=<slug>.
 *
 * اللينك اللي الطالب بيبعته لزميله لازم يفتح نفس المسابقة. قبل كده الصفحة
 * كانت بتتجاهل الـquery وبتفتح الجارية (أو الجاية)، فاللينك كان بيودّي لمكان
 * تاني. بنقبل string أو URLSearchParams، وبنتجاهل أي قيمة فاضية.
 */
export function contestSlugFromSearch(search) {
  const params = typeof search === 'string' || search === null || search === undefined
    ? new URLSearchParams(search ?? '')
    : search;
  const raw = params.get ? params.get('contest') : null;
  const slug = typeof raw === 'string' ? raw.trim() : '';
  return slug || null;
}
