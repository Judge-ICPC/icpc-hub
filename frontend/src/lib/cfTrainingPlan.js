/**
 * خطة التدريب من بنك المنصة بعد تحليل جولة Codeforces.
 *
 * الفكرة: الجولة بتقولنا إيه اللي وقعنا فيه (مسألة اتجربت ومااتحلتش، أو
 * مااتلمستش خالص)، وبنكنا فيه مسائل بنفس المواضيع على تلات مستويات. الخطة
 * بتختار ٤–٦ مسائل من البنك بنفس الموضوع وبمستوى قريب من مستوى المسألة
 * الأصلية — مش نفس المسألة، ومش مسألة محلولة قبل كده.
 *
 * الدالة نقية: بتاخد تحليل الجولة + منشور البنك وترجّع اختيار حتمي. مفيش
 * أي رقم أو مسألة بتتولّد من عندنا — لو البنك مفيهوش مرشحين كفاية بنرجّع
 * اللي موجود بس ونعلّم `complete: false`.
 */
import { suggestedLevel, topicsForTags } from './cfTags.js';

const DIFFICULTY_RANK = { Easy: 0, Medium: 1, Hard: 2 };
const REASON_RANK = { missed: 0, untouched: 1, solved: 2 };

export const PLAN_MIN = 4;
export const PLAN_MAX = 6;
export const PLAN_PER_TOPIC = 2;

/**
 * analysis: ناتج analyseContest (بنستخدم problems: index/name/tags/solved/attempts).
 * bank: صفوف بنك المسائل `{ slug, title, title_en, topic, difficulty, points, solved, sealed }`.
 */
export function trainingPlan(analysis, bank = [], options = {}) {
  const min = Math.max(0, Number(options.min ?? PLAN_MIN));
  const max = Math.max(min, Number(options.max ?? PLAN_MAX));
  const perTopic = Math.max(1, Number(options.perTopic ?? PLAN_PER_TOPIC));

  const problems = Array.isArray(analysis?.problems) ? analysis.problems : [];
  const pool = (Array.isArray(bank) ? bank : [])
    .filter((problem) => problem && problem.slug && problem.topic && !problem.solved && !problem.sealed)
    .slice()
    .sort(
      (a, b) =>
        (DIFFICULTY_RANK[a.difficulty] ?? 9) - (DIFFICULTY_RANK[b.difficulty] ?? 9) ||
        String(a.slug).localeCompare(String(b.slug)),
    );

  const focus = problems
    .map((problem, order) => {
      const attempts = Number(problem?.attempts ?? 0);
      const reason = !problem?.solved && attempts > 0 ? 'missed' : attempts === 0 ? 'untouched' : 'solved';
      return {
        index: problem?.index ?? '',
        name: problem?.name ?? '',
        topics: topicsForTags(problem?.tags),
        level: suggestedLevel(problem?.index),
        reason,
        order,
      };
    })
    .filter((entry) => entry.topics.length > 0)
    .sort((a, b) => REASON_RANK[a.reason] - REASON_RANK[b.reason] || a.order - b.order);

  const items = [];
  const used = new Set();
  const perTopicCount = new Map();

  function pick(entry, topic, difficulty) {
    if (items.length >= max) return false;
    if ((perTopicCount.get(topic) ?? 0) >= perTopic) return false;
    const candidate = pool.find(
      (problem) =>
        problem.topic === topic &&
        !used.has(problem.slug) &&
        (!difficulty || problem.difficulty === difficulty),
    );
    if (!candidate) return false;
    used.add(candidate.slug);
    perTopicCount.set(topic, (perTopicCount.get(topic) ?? 0) + 1);
    items.push({
      slug: candidate.slug,
      title: candidate.title ?? candidate.slug,
      titleEn: candidate.title_en ?? null,
      topic: candidate.topic,
      difficulty: candidate.difficulty ?? null,
      points: candidate.points ?? null,
      reason: entry.reason,
      fromIndex: entry.index,
      fromName: entry.name,
      level: entry.level,
      order: items.length,
    });
    return true;
  }

  // المستوى المقترح الأول، وبعدها نفس الموضوع بأي مستوى لو مفيش مسألة مطابقة.
  for (const entry of focus) {
    for (const topic of entry.topics) pick(entry, topic, entry.level);
  }
  for (const entry of focus) {
    for (const topic of entry.topics) pick(entry, topic, null);
  }

  return {
    items,
    focus,
    min,
    max,
    complete: items.length >= min,
  };
}
