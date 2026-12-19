/**
 * Team Chemistry & Complementarity Matcher (Wave 4).
 *
 * بيحوّل تسليمات Codeforces المقبولة (verdict = 'OK') من
 * cf_submissions لمتجه مهارات من 4 أعمدة (0..100)، وبيقارن
 * المستخدم الحالي بشركاء محتملين فتحوا نفسهم صراحة
 * (cf_accounts.open_for_team) عشان يقترح شركاء بيكملوا نقاط
 * ضعفه وثلاثيات متوازنة.
 *
 * الدوال هنا نقية: المدخلات صفوف cf_submissions والراوت
 * بيجيبها — مفيش أي I/O هنا عشان تتختبر لوحدها.
 */

export const PILLARS = {
  implementation: ['implementation', 'brute force', 'constructive algorithms', 'sortings', 'strings'],
  graphs_ds: ['graphs', 'trees', 'dfs and similar', 'shortest paths', 'dsu', 'data structures', 'binary search'],
  dp_greedy: ['dp', 'greedy', 'two pointers', 'divide and conquer'],
  math_geo: ['math', 'number theory', 'combinatorics', 'geometry', 'probabilities', 'bitmasks'],
};

export const PILLAR_KEYS = Object.keys(PILLARS);

// tag ممكن يتكرر بين الأعمدة؟ specs بتعدّ `trees` في graphs_ds
// مرتين — الـ Set بيجمعه مرة واحدة، والعدّ على الـ tags الفريدة
// لكل مسألة (distinct problems) فمفيش ازدواج أصلًا.
const TAG_TO_PILLAR = new Map();
for (const [pillar, tags] of Object.entries(PILLARS)) {
  for (const tag of tags) {
    if (!TAG_TO_PILLAR.has(tag)) TAG_TO_PILLAR.set(tag, []);
    TAG_TO_PILLAR.get(tag).push(pillar);
  }
}

function problemKey(row) {
  return `${row.contest_id ?? ''}:${row.problem_index ?? ''}`;
}

/**
 * متجه الأعمدة الأربعة من صفوف تسليمات مستخدم واحد.
 * بيعدّ المسائل المختلفة المقبولة في كل عمود، وبعدين بيحوّل
 * العدّ لدرجة 0..100 بمنحنى تشبع (أول حلول ليها وزن أكبر).
 */
export function computePillars(submissions = []) {
  const solvedByPillar = new Map(PILLAR_KEYS.map((p) => [p, new Set()]));
  for (const row of submissions) {
    if (!row || row.verdict !== 'OK') continue;
    const key = problemKey(row);
    if (!row.problem_index && !row.contest_id) continue;
    for (const tag of row.tags ?? []) {
      const pillars = TAG_TO_PILLAR.get(String(tag).toLowerCase().trim());
      if (!pillars) continue;
      for (const pillar of pillars) solvedByPillar.get(pillar).add(key);
    }
  }
  const pillars = {};
  for (const pillar of PILLAR_KEYS) {
    const distinct = solvedByPillar.get(pillar).size;
    pillars[pillar] = Math.min(100, Math.round(100 * (1 - Math.exp(-distinct / 5))));
  }
  return pillars;
}

/** أعلى عمودين عند المستخدم (بالاسم) — لعرض «نقاط القوة». */
export function topStrengths(pillars, limit = 2) {
  return PILLAR_KEYS
    .map((key) => ({ key, score: pillars?.[key] ?? 0 }))
    .filter((p) => p.score > 0)
    .sort((a, b) => b.score - a.score || a.key.localeCompare(b.key))
    .slice(0, limit)
    .map((p) => p.key);
}

/**
 * درجة التكامل (0..100) لمرشح واحد:
 *  - 80%: قد إيه المرشح بيغطي الأعمدة الضعيفة عندي
 *    (الفرق الموجب candidate-user مرجح بضعف العمود عندي).
 *  - 20%: قرب الريتنج (±400 نقطة على الأقل بونص صفري).
 */
export function complementarityScore(userPillars, candidatePillars, { userRating, candidateRating } = {}) {
  let weighted = 0;
  let weightSum = 0;
  for (const pillar of PILLAR_KEYS) {
    const mine = userPillars?.[pillar] ?? 0;
    const theirs = candidatePillars?.[pillar] ?? 0;
    const weight = 100 - mine;
    if (weight <= 0) continue;
    weighted += Math.max(theirs - mine, 0) * weight;
    weightSum += weight * 100;
  }
  const coverage = weightSum > 0 ? (weighted / weightSum) * 100 : 0;

  let ratingBonus = 0;
  const mine = Number(userRating);
  const theirs = Number(candidateRating);
  if (Number.isFinite(mine) && Number.isFinite(theirs)) {
    const diff = Math.abs(mine - theirs);
    if (diff <= 400) ratingBonus = Math.round(20 * (1 - diff / 400));
  }

  return Math.max(0, Math.min(100, Math.round(0.8 * coverage + ratingBonus)));
}

/** الأعمدة اللي المرشح أقوى فيها مني، مرتبة بالأثر الأكبر. */
export function coveredGaps(userPillars, candidatePillars) {
  return PILLAR_KEYS
    .map((key) => ({ key, gap: (candidatePillars?.[key] ?? 0) - (userPillars?.[key] ?? 0) }))
    .filter((g) => g.gap > 0)
    .sort((a, b) => b.gap - a.gap || a.key.localeCompare(b.key))
    .map((g) => g.key);
}

/**
 * أفضل ثلاثيات متوازنة: أنا + اتنين مرشحين. تغطية الفريق في كل
 * عمود = أعلى درجة عند أي عضو، ودرجة الثلاثي متوسط (أضعف عمود
 * مغطى + متوسط التغطية) عشان التوازن يهم مش بس القوة الخام.
 */
export function recommendTrios(userPillars, candidates = [], { limit = 3 } = {}) {
  if (!Array.isArray(candidates) || candidates.length < 2) return [];
  const trios = [];
  for (let i = 0; i < candidates.length; i += 1) {
    for (let j = i + 1; j < candidates.length; j += 1) {
      const members = [candidates[i], candidates[j]];
      const coverage = {};
      for (const pillar of PILLAR_KEYS) {
        coverage[pillar] = Math.max(
          userPillars?.[pillar] ?? 0,
          members[0].pillars?.[pillar] ?? 0,
          members[1].pillars?.[pillar] ?? 0,
        );
      }
      const values = PILLAR_KEYS.map((p) => coverage[p]);
      const min = Math.min(...values);
      const avg = values.reduce((a, b) => a + b, 0) / values.length;
      const score = Math.round((min + avg) / 2);
      trios.push({
        handles: members.map((m) => m.handle),
        coverage,
        score,
      });
    }
  }
  return trios
    .sort((a, b) => b.score - a.score
      || a.handles.join(',').localeCompare(b.handles.join(',')))
    .slice(0, Math.max(1, limit));
}

/**
 * بناء رد Team Chemistry من صفوف جاهزة (حسابات + تسليمات).
 * الإخراج عام فقط: handle/rating/rank/pillars — مفيش emails
 * ولا user_ids ولا أي حاجة من حقول الحساب الداخلية.
 */
export function buildChemistryReport({ me, candidateAccounts = [], submissionsByUser = new Map() }) {
  const pillarsOf = (userId, account) => computePillars(submissionsByUser.get(userId) ?? []);

  const myPillars = pillarsOf(me.user_id, me);
  const meView = {
    handle: me.handle,
    rating: me.rating ?? null,
    rank: me.rank ?? null,
    openForTeam: Boolean(me.open_for_team),
    pillars: myPillars,
    topStrengths: topStrengths(myPillars),
  };

  const internal = candidateAccounts
    .filter((a) => a && a.user_id !== me.user_id && a.verified_at)
    .map((a) => {
      const pillars = pillarsOf(a.user_id, a);
      return {
        user_id: a.user_id, // داخلي للتجميعات بس — بيتمسح قبل الرد
        handle: a.handle,
        rating: a.rating ?? null,
        rank: a.rank ?? null,
        pillars,
        topStrengths: topStrengths(pillars),
        complementarityScore: complementarityScore(myPillars, pillars, {
          userRating: me.rating,
          candidateRating: a.rating,
        }),
        coveredGaps: coveredGaps(myPillars, pillars),
      };
    })
    .sort((a, b) => b.complementarityScore - a.complementarityScore
      || String(a.handle).localeCompare(String(b.handle)));

  const trios = recommendTrios(myPillars, internal);

  const partners = internal.map(({ user_id: _internalId, ...publicFields }) => publicFields);
  return { me: meView, partners, candidates: partners, trios };
}
