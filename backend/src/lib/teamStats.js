/**
 * حساب أرقام لوحة المدرب — دالة نقية (بدون I/O) عشان تتختبر لوحدها.
 *
 * المدخلات: أعضاء الفريق، وتسليماتهم، ومواضيع المسائل.
 * المخرجات: لكل عضو (محلولة/محاولات/نسبة قبول/آخر نشاط/حالته/نشاط 7 أيام/
 * إتقان لكل موضوع)، + نشاط الفريق الأسبوعي + المواضيع اللي تتحسب عليها الخريطة.
 *
 * "الإتقان" = مسائل مختلفة محلولة ÷ محاولات في نفس الموضوع. مش رقم مُخترع.
 */

const DAY_MS = 86400000;
export const AR_DAYS = ['الأحد', 'الاتنين', 'التلات', 'الأربع', 'الخميس', 'الجمعة', 'السبت'];

/**
 * أيام اللوحة بتتحسب بتوقيت القاهرة، مش بتوقيت سيرفر (UTC عادةً) ولا جهاز
 * المدرب. تسليم الساعة ١٢:٣٠ بالليل بتوقيت القاهرة = ٢٢:٣٠ UTC من اليوم اللي
 * قبله، فالسيرفر على UTC كان بيحسبه «إمبارح»: عمود «النهاردة» يبقى ناقص،
 * وأسماء الأيام في نشاط الأسبوع تتزحزح يوم، والمدرب يفتكر الفريق سايب.
 */
const CAIRO_TZ = 'Africa/Cairo';
const cairoDayFmt = new Intl.DateTimeFormat('en-CA', {
  timeZone: CAIRO_TZ,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** مفتاح اليوم بتوقيت القاهرة (YYYY-MM-DD)، أو null لتاريخ غير صالح. */
export function cairoDayKey(value) {
  const date = value instanceof Date ? value : new Date(value ?? '');
  if (Number.isNaN(date.getTime())) return null;
  return cairoDayFmt.format(date);
}

/** نص اليوم UTC لظهر اليوم ده — آمن مع أي فرق توقيت أو توقيت صيفي. */
const keyToUtcNoon = (key) => {
  const [year, month, day] = key.split('-').map(Number);
  return Date.UTC(year, month - 1, day, 12);
};

/** يوم مفتاح مزحزح بمقدار أيام (سالب = قبل). */
const shiftDayKey = (key, days) => cairoDayKey(new Date(keyToUtcNoon(key) + days * DAY_MS));

/** عدد الأيام من مفتاح لمفتاح (to - from). */
const dayGap = (fromKey, toKey) => Math.round((keyToUtcNoon(toKey) - keyToUtcNoon(fromKey)) / DAY_MS);

/** اسم اليوم العربي لمفتاح يوم. */
const weekdayOf = (key) => AR_DAYS[new Date(keyToUtcNoon(key)).getUTCDay()];

export function memberStatus(lastActiveAt, now = new Date()) {
  if (!lastActiveAt) return 'stopped';
  const days = (now - new Date(lastActiveAt)) / DAY_MS;
  if (days <= 2) return 'active';
  if (days <= 7) return 'idle';
  return 'stopped';
}

export function buildTeamDashboard({ members = [], submissions = [], problems = [], now = new Date() }) {
  const topicOf = new Map((problems ?? []).map((p) => [p.id, p.topic]));
  const today = cairoDayKey(now);

  const rows = new Map(
    members.map((member) => [
      member.user_id,
      {
        attempts: 0,
        accepted: new Set(),
        lastActive: null,
        daily: Array(7).fill(0),
        topicAttempts: new Map(),
        topicAccepted: new Map(),
        timelineAttempts: Array(14).fill(0),
        timelineAccepted: Array(14).fill(0),
      },
    ]),
  );

  for (const sub of submissions ?? []) {
    const row = rows.get(sub.user_id);
    if (!row) continue;
    const at = new Date(sub.created_at);
    row.attempts += 1;
    if (!row.lastActive || at > row.lastActive) row.lastActive = at;

    const dayKey = cairoDayKey(at);
    const dayIndex = dayKey && today ? dayGap(dayKey, today) : -1;
    if (dayIndex >= 0 && dayIndex < 14) {
      row.timelineAttempts[13 - dayIndex] += 1;
      if (sub.verdict === 'accepted') row.timelineAccepted[13 - dayIndex] += 1;
    }

    const topic = topicOf.get(sub.problem_id) ?? 'أخرى';
    row.topicAttempts.set(topic, (row.topicAttempts.get(topic) ?? 0) + 1);

    if (sub.verdict === 'accepted') {
      row.accepted.add(sub.problem_id);
      row.topicAccepted.set(topic, (row.topicAccepted.get(topic) ?? 0) + 1);
      const daysAgo = dayKey && today ? dayGap(dayKey, today) : -1;
      if (daysAgo >= 0 && daysAgo < 7) row.daily[6 - daysAgo] += 1;
    }
  }

  // المواضيع: اللي الفريق اشتغل عليها أكتر (بحد أقصى 6 أعمدة في الخريطة)
  const topicVolume = new Map();
  for (const row of rows.values()) {
    for (const [topic, count] of row.topicAttempts) {
      topicVolume.set(topic, (topicVolume.get(topic) ?? 0) + count);
    }
  }
  const topics = [...topicVolume.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([topic]) => topic);

  const days14 = [];
  for (let daysAgo = 13; daysAgo >= 0; daysAgo -= 1) {
    const key = shiftDayKey(today, -daysAgo);
    days14.push({ date: key, day: weekdayOf(key) });
  }

  const membersOut = members.map((member) => {
    const row = rows.get(member.user_id);
    const mastery = {};
    for (const topic of topics) {
      const attempts = row.topicAttempts.get(topic) ?? 0;
      const solved = row.topicAccepted.get(topic) ?? 0;
      mastery[topic] = attempts ? Math.round((solved / attempts) * 100) : 0;
    }
    return {
      id: member.user_id,
      name: member.name,
      handle: member.handle,
      role: member.role,
      joined_at: member.joined_at,
      solved: row.accepted.size,
      attempts: row.attempts,
      acceptance: row.attempts ? Math.round((row.accepted.size / row.attempts) * 100) : 0,
      last_active_at: row.lastActive ? row.lastActive.toISOString() : null,
      status: memberStatus(row.lastActive, now),
      daily: row.daily,
      timeline: row.timelineAttempts.map((attempts, i) => ({
        date: days14[i].date,
        day: days14[i].day,
        attempts,
        accepted: row.timelineAccepted[i],
      })),
      mastery,
    };
  });

  // نشاط آخر 7 أيام (بالأيام العربية، من أقدم يوم لليوم)
  const weekly = [];
  for (let daysAgo = 6; daysAgo >= 0; daysAgo -= 1) {
    const solved = membersOut.reduce((sum, m) => sum + m.daily[6 - daysAgo], 0);
    weekly.push({ day: weekdayOf(shiftDayKey(today, -daysAgo)), solved });
  }

  // إتقان كل موضوع على مستوى الفريق، مرتب من الأضعف — دي اللي المدرب بيبدأ منها.
  const topicStats = [...topicVolume.keys()]
    .map((topic) => {
      let attempts = 0;
      let accepted = 0;
      let attempted = 0;
      let under60 = 0;
      for (const row of rows.values()) {
        const a = row.topicAttempts.get(topic) ?? 0;
        if (!a) continue;
        const s2 = row.topicAccepted.get(topic) ?? 0;
        attempts += a;
        accepted += s2;
        attempted += 1;
        if (Math.round((s2 / a) * 100) < 60) under60 += 1;
      }
      return {
        topic,
        attempts,
        accepted,
        mastery: attempts ? Math.round((accepted / attempts) * 100) : 0,
        members_attempted: attempted,
        members_under_60: under60,
      };
    })
    .sort((a, b) => a.mastery - b.mastery || b.attempts - a.attempts);

  return {
    members: membersOut,
    topics,
    topic_stats: topicStats,
    weekly_activity: weekly,
    totals: {
      members: membersOut.length,
      solved: membersOut.reduce((sum, m) => sum + m.solved, 0),
      attempts: membersOut.reduce((sum, m) => sum + m.attempts, 0),
      active: membersOut.filter((m) => m.status === 'active').length,
    },
  };
}
