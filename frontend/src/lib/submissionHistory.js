/**
 * حالة سجل التسليمات — دالة نقيّة عشان تتختبر من غير متصفح.
 *
 * المشكلة اللي بتحلها: الصفحة كانت بتجيب آخر ١٠٠ تسليم بس وبتكتب في الهيدر
 * «{n} تسليم — {a} مقبول ({p}%)» وكأنه السجل كله. طالب عنده ٢٣٤ تسليم كان
 * بيشوف «١٠٠ تسليم» ونسبة قبول محسوبة على آخر ١٠٠ بس، من غير أي إشارة إن
 * فيه أقدم منهم. الأرقام كانت غلط، مش ناقصة.
 */

/** عدد التسليمات في الصفحة الواحدة (نفس سقف الـAPI: limit ≤ 100). */
export const HISTORY_PAGE = 100;

/**
 * @param {{shown?:number, accepted?:number, total?:number|null, pageSize?:number}} state
 *   shown: اللي محمّل دلوقتي، accepted: المقبول فيهم، total: الإجمالي من السيرفر
 * @returns {{shown:number,total:number,hasMore:boolean,nextOffset:number,
 *            acceptanceOfShown:number,pageSize:number,truncated:boolean}}
 */
export function historyState({ shown = 0, accepted = 0, total = null, pageSize = HISTORY_PAGE } = {}) {
  const shownCount = Math.max(0, Number(shown) || 0);
  const acceptedCount = Math.max(0, Math.min(Number(accepted) || 0, shownCount));
  const totalCount = Number.isFinite(total) && Number(total) >= shownCount ? Number(total) : shownCount;
  return {
    shown: shownCount,
    total: totalCount,
    // truncated = لسه فيه تسليمات أقدم ما نزلتش
    truncated: totalCount > shownCount,
    hasMore: totalCount > shownCount,
    nextOffset: shownCount,
    acceptanceOfShown: shownCount ? Math.round((acceptedCount / shownCount) * 100) : 0,
    pageSize: Math.max(1, Number(pageSize) || HISTORY_PAGE),
  };
}

/**
 * تصنيف التسليمة عشان فلتر السجل: مقبول / مرفوض / لسه من غير حكم.
 *
 * الفلتر قبل كده كان `!accepted` يعني «مرفوض»، فالتسليمات اللي لسه بتتصحح
 * (pending) والتسليمات اللي التصحيح ماكانش متاح فيها (internal_error) كانت
 * بتظهر تحت «مرفوض» — الطالب يفتكر إن حله غلط ويعيد الإرسال من غير داعي،
 * والعداد اللي جانب الفلتر يقول أرقام مش حقيقية.
 */
export function submissionBucket(verdict) {
  if (verdict === 'accepted') return 'accepted';
  if (verdict === 'pending' || verdict === 'internal_error') return 'unjudged';
  return 'failed';
}

// UUID بسيط (v1-v5) — نفس الشكل اللي الـAPI بيرجّعه للمسائل.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * فلتر «تسليمات مسألة واحدة» من رابط الصفحة: /submissions?problem=<uuid>.
 * أي قيمة مش UUID بتتطنّش (بدل ما تتبعت للـAPI وترجع 400).
 */
export function problemParamFromSearch(search) {
  try {
    const value = new URLSearchParams(typeof search === 'string' ? search : '').get('problem');
    return value && UUID.test(value) ? value.toLowerCase() : null;
  } catch {
    return null;
  }
}

/**
 * الحالة الفاضية في سجل التسليمات: «مفيش حاجة» مش دايمًا نفس الرسالة.
 *
 * الطالب اللي عنده ١٤ تسليم بس فاتح تاب «مقبول» ومش لاقي حاجة، محتاج يعرف إن
 * المشكلة في التاب مش في إنه لسه ماسلّمش. واللي جاي من صفحة مسألة بفلتر
 * ?problem= محتاج يعرف إن الفلتر ده اللي مخبّي الباقي.
 *
 * kind: fresh (مفيش تسليمات خالص) | other-tabs (فيه تسليمات في تاب تاني)
 *       | problem (الفلتر على مسألة واحدة مخبّي الباقي).
 */
export function emptyHistoryHint({ total = 0, filter = 'all', problemFiltered = false } = {}) {
  if (total > 0 && filter !== 'all') return { kind: 'other-tabs', total };
  if (problemFiltered) return { kind: 'problem', total };
  return { kind: 'fresh', total };
}

/** عدد التسليمات اللي لسه بيتصحح في الصفحة الحالية من السجل. */
export function pendingCount(rows = []) {
  return rows.filter((row) => row && row.verdict === 'pending').length;
}

/**
 * السجل مش بيتحدّث لوحده: الطالب اللي ساب صفحة المسألة وهو مستني النتيجة
 * بيفضل شايف «Pending» للأبد ويحسب التسليم ضاع. بنسأل السيرفر كل شوية لحد ما
 * النتيجة تبان، وبعد حد معقول بنسيبها للزرار اليدوي بدل ما نضرب السيرفر.
 */
export function refreshDelayMs({ pending = 0, ticks = 0, maxTicks = 12 } = {}) {
  if (pending <= 0 || ticks >= maxTicks) return null;
  return ticks < 5 ? 3000 : 6000;
}

/**
 * تسليمات تستاهل نطلب من السيرفر ياخدها تاني.
 *
 * على Vercel العملية بتتجمّد بعد الرد، فالتسليم اللي عدّى ميزانية الوقت بيفضل
 * pending لحد ما حد ياخده. السيرفر عنده shouldRecheck (عمر أدنى + حجز قديم)،
 * والعميل هنا بيسأل مرة واحدة عن كل تسليم في الزيارة دي — مش كل بولينج.
 */
export function recheckCandidates(rows = [], { asked = new Set() } = {}) {
  const out = [];
  for (const row of rows) {
    if (!row || row.verdict !== 'pending') continue;
    if (!row.id || asked.has(row.id)) continue;
    out.push(row.id);
  }
  return out;
}

/**
 * اللي الطالب محتاجه من حكم التصحيح: رسالة المترجم، والتستات اللي فشلت.
 *
 * السجل كان بيعرض اسم الحكم وبس، فطالب جاله Compilation Error بعد ما قفل
 * الصفحة ماكانش عنده أي طريقة يشوف رسالة المترجم غير إنه يسلّم تاني.
 * الدالة دي بتختار اللي يتعرض من صف التسليم (بترتيب الحكم) عشان تتختبر.
 */
export function judgeOutput(row) {
  const compile =
    typeof row?.compile_output === 'string' && row.compile_output.trim() ? row.compile_output.trim() : null;
  const summary = Array.isArray(row?.test_summary) ? row.test_summary : [];
  const failures = summary
    .filter((item) => item && item.status && item.status !== 'pass')
    .map((item) => ({
      index: item.index,
      status: item.status,
      sample: Boolean(item.is_sample),
      expected: item.expected_preview ?? null,
      actual: item.actual_preview ?? null,
      diffIndex: Number.isInteger(item.diff_index) ? item.diff_index : null,
    }))
    .slice(0, 5);
  return { compile, failures, hasOutput: Boolean(compile) || failures.length > 0 };
}

/**
 * فلتر «تسليمات مسابقة واحدة» من الرابط: /submissions?contest=<uuid>.
 * بعد ما المسابقة تخلص الطالب عايز يشوف اللي هو سلّمه فيها بس. أي قيمة مش
 * UUID بتتطنّش بدل ما تتبعت للـAPI وترجع 400.
 */
export function contestParamFromSearch(search) {
  try {
    const value = new URLSearchParams(typeof search === 'string' ? search : '').get('contest');
    return value && UUID.test(value) ? value.toLowerCase() : null;
  } catch {
    return null;
  }
}

/**
 * بحث نصّي في سجل التسليمات.
 *
 * السجل بيطول بسرعة (١٠٠ تسليمة في الصفحة الأولى)، والطالب بيدوّر على تسليم
 * مسألة معيّنة أو على كل المحاولات المرفوضة. الفلترة الحالية بالتواب
 * (الكل/مقبول/مرفوض) بس، ومفيش أي بحث بالاسم.
 *
 * البحث على اللي محمّل في الصفحة (مش على السيرفر) — بيدوّر في عنوان المسألة،
 * الـslug، والحكم. الدوال نقيّة عشان تتختبر من غير متصفح.
 */
export function normalizeSubmissionQuery(query) {
  return String(query ?? '')
    .trim()
    .toLowerCase();
}

/** الشرطة السفلية بتتحوّل مسافة عشان «wrong answer» تلاقي «wrong_answer». */
function searchable(value) {
  return String(value).toLowerCase().replace(/_/g, ' ');
}

export function matchesSubmissionQuery(row, query) {
  const q = searchable(normalizeSubmissionQuery(query)).replace(/\s+/g, ' ');
  if (!q) return true;
  if (!row) return false;
  // بنبحث في الحكم بكوده الخام كمان مش في الترجمة العربية بس: الطالب اللي
  // شايف «Wrong answer» في الواجهة الإنجليزية مش هيلاقي حاجة لو بحثنا في
  // النص العربي بس.
  const haystack = [row.title, row.slug, row.verdict, row.verdictCode, row.lang]
    .filter(Boolean)
    .map((part) => searchable(part));
  return haystack.some((part) => part.includes(q));
}

export function searchSubmissions(rows = [], query = '') {
  const q = normalizeSubmissionQuery(query);
  if (!q) return rows ?? [];
  return (rows ?? []).filter((row) => matchesSubmissionQuery(row, q));
}
