/**
 * أدوات Codeforces العميقة:
 *   1) التوقيع الرسمي (SHA-512 apiSig) لطلبات API الخاصة (Gym/Mashups/Friends)
 *      — لا تخزين للمفاتيح ولا إرسال في URL الكاش.
 *   2) تحدّي التحقق بدون كلمة مرور (Zero-Trust Challenge-Response):
 *      كود قصير موقّع بـ HMAC-SHA256 يتحط مؤقتًا في First Name أو Organization.
 *   3) محلّل CF DNA: تشخيص أسباب الرفض، منحنى التقييم، المسائل اللي فاتت
 *      في الـ upsolve، وربط أضعف المواضيع بمسائل حقيقية من بنك المنصة.
 */
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { config } from '../config.js';
import { badRequest } from './errors.js';

export const CF_TOPICS = [
  'DP',
  'Graphs',
  'Data Structures',
  'Greedy',
  'Binary Search',
  'Math',
  'Strings',
  'Number Theory',
  'Bitmask',
];

export const CF_TAG_TO_TOPIC = {
  dp: 'DP',
  graphs: 'Graphs',
  'graph matchings': 'Graphs',
  'shortest paths': 'Graphs',
  'dfs and similar': 'Graphs',
  dsu: 'Graphs',
  trees: 'Graphs',
  'data structures': 'Data Structures',
  greedy: 'Greedy',
  'binary search': 'Binary Search',
  math: 'Math',
  combinatorics: 'Math',
  probabilities: 'Math',
  geometry: 'Math',
  strings: 'Strings',
  'string suffix structures': 'Strings',
  'number theory': 'Number Theory',
  bitmasks: 'Bitmask',
  bitmask: 'Bitmask',
};

export const CF_DIFFICULTY_ORDER = { Easy: 0, Medium: 1, Hard: 2 };

const ALLOWED_AUTH_METHODS = new Set([
  'contest.list',
  'contest.status',
  'contest.standings',
  'user.friends',
  'user.status',
]);

const API_KEY_RE = /^[A-Za-z0-9_-]{8,128}$/;
const API_SECRET_RE = /^\S{8,128}$/;
const RAND_RE = /^[a-z0-9]{6}$/;
const CHALLENGE_PREFIX = 'ICPCHUB-';

const b64url = (value) => Buffer.from(value).toString('base64url');

export function topicsForCfProblem(problem) {
  return [
    ...new Set(
      (Array.isArray(problem?.tags) ? problem.tags : [])
        .map((tag) => CF_TAG_TO_TOPIC[String(tag).toLowerCase().trim()])
        .filter(Boolean),
    ),
  ];
}

export function safeCfAvatarUrl(raw) {
  const s = String(raw ?? '').trim();
  if (!s) return null;
  const normalized = s.startsWith('//') ? `https:${s}` : s;
  try {
    const parsed = new URL(normalized);
    return parsed.protocol === 'https:' ? parsed.toString() : null;
  } catch {
    return null;
  }
}

/**
 * توقيع طلب Codeforces API الرسمي:
 * apiSig = <6-char rand> + sha512("<rand>/<method>?<sortedParams>#<apiSecret>")
 */
export function signCfApiRequest(
  methodName,
  params = {},
  { apiKey, apiSecret, rand, nowSec } = {},
) {
  if (!ALLOWED_AUTH_METHODS.has(methodName)) {
    throw badRequest('طريقة Codeforces API دي مش مدعومة');
  }
  const key = String(apiKey ?? '').trim();
  const secret = String(apiSecret ?? '').trim();
  if (!API_KEY_RE.test(key) || !API_SECRET_RE.test(secret)) {
    throw badRequest('بيانات مفتاح Codeforces API غير صالحة');
  }

  let randStr;
  if (rand !== undefined) {
    randStr = String(rand).trim();
    if (!RAND_RE.test(randStr)) {
      throw badRequest('قيمة التوقيع العشوائية غير صالحة');
    }
  } else {
    randStr = randomBytes(3).toString('hex');
  }

  const time = String(
    nowSec !== undefined && Number.isFinite(Number(nowSec))
      ? Math.floor(Number(nowSec))
      : Math.floor(Date.now() / 1000),
  );

  const pairs = [];
  for (const [k, v] of Object.entries({ ...params, apiKey: key, time })) {
    if (v === undefined || v === null || v === '') continue;
    if (!/^[A-Za-z0-9_]{1,40}$/.test(k)) {
      throw badRequest('معامل طلب Codeforces API غير صالح');
    }
    const strVal = String(v).trim();
    if (!/^[A-Za-z0-9_.-]{1,64}$/.test(strVal)) {
      throw badRequest('قيمة معامل Codeforces API غير صالحة');
    }
    pairs.push([k, strVal]);
  }

  // ترتيب معجمي حسب نقطة الكود (ASCII) كما تشترط مواصفة Codeforces API.
  pairs.sort((a, b) => {
    if (a[0] !== b[0]) return a[0] < b[0] ? -1 : 1;
    if (a[1] !== b[1]) return a[1] < b[1] ? -1 : 1;
    return 0;
  });

  const sortedQuery = pairs.map(([k, v]) => `${k}=${v}`).join('&');
  const sigHex = createHash('sha512')
    .update(`${randStr}/${methodName}?${sortedQuery}#${secret}`)
    .digest('hex');
  const apiSig = `${randStr}${sigHex}`;

  return {
    url: `https://codeforces.com/api/${methodName}?${sortedQuery}&apiSig=${apiSig}`,
    apiSig,
    methodName,
  };
}

/**
 * إنشاء كود تحدّي قصير وموقّع لربط حساب Codeforces بدون طلب كلمة مرور.
 */
export function createCfChallenge({
  userId,
  handle,
  secret = config.JWT_SECRET,
  nowMs = Date.now(),
  ttlMs = 15 * 60 * 1000,
}) {
  const code = `${CHALLENGE_PREFIX}${randomBytes(3).toString('hex').toUpperCase()}`;
  const exp = nowMs + ttlMs;
  const payload = b64url(JSON.stringify({
    u: String(userId),
    h: String(handle),
    c: code,
    exp,
  }));
  const mac = createHmac('sha256', String(secret)).update(`cf-verify:${payload}`).digest('base64url');
  return {
    code,
    challengeToken: `${payload}.${mac}`,
    handle: String(handle),
    expiresAt: new Date(exp).toISOString(),
  };
}

/** التحقق من توكن التحدّي وصلاحيته وملكية المستخدم. */
export function verifyCfChallengeToken(
  token,
  { expectedUserId, secret = config.JWT_SECRET, nowMs = Date.now() } = {},
) {
  try {
    const raw = String(token ?? '').trim();
    const dot = raw.indexOf('.');
    if (dot <= 0) return null;
    const payload = raw.slice(0, dot);
    const sig = raw.slice(dot + 1);
    if (!payload || !sig) return null;

    const expected = createHmac('sha256', String(secret)).update(`cf-verify:${payload}`).digest();
    const given = Buffer.from(sig, 'base64url');
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;

    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!data?.u || !data?.h || !data?.c || !Number.isFinite(Number(data.exp))) return null;
    if (Number(data.exp) <= nowMs) return null;
    if (expectedUserId !== undefined && String(data.u) !== String(expectedUserId)) return null;

    return {
      userId: String(data.u),
      handle: String(data.h),
      code: String(data.c),
      exp: Number(data.exp),
    };
  } catch {
    return null;
  }
}

export function matchesCfProfileChallenge(cfUser, code) {
  const target = String(code ?? '').trim().toUpperCase();
  if (!target) return false;
  const fields = [cfUser?.firstName, cfUser?.lastName, cfUser?.organization];
  return fields.some((field) => String(field ?? '').toUpperCase().includes(target));
}

function percent(numerator, denominator) {
  return denominator > 0 ? Math.round((numerator / denominator) * 1000) / 10 : 0;
}

function computeActiveStreak(submissions) {
  const daySet = new Set();
  for (const sub of submissions) {
    const ts = Number(sub?.creationTimeSeconds);
    if (Number.isFinite(ts) && ts > 0) {
      daySet.add(new Date(ts * 1000).toISOString().slice(0, 10));
    }
  }
  if (daySet.size === 0) return 0;
  const dates = [...daySet].sort().reverse();
  let streak = 1;
  let cursorMs = Date.parse(`${dates[0]}T00:00:00Z`);
  while (true) {
    cursorMs -= 86400 * 1000;
    const prev = new Date(cursorMs).toISOString().slice(0, 10);
    if (!daySet.has(prev)) break;
    streak += 1;
  }
  return streak;
}

function difficultyRankForRating(cfRating) {
  const rating = Number(cfRating);
  if (!Number.isFinite(rating) || rating < 1200) {
    return { Easy: 0, Medium: 1, Hard: 2 };
  }
  if (rating <= 1650) {
    return { Medium: 0, Easy: 1, Hard: 2 };
  }
  return { Hard: 0, Medium: 1, Easy: 2 };
}

function recommendBankProblems(bankProblems, weakTopics, cfRating) {
  const bank = Array.isArray(bankProblems) ? bankProblems : [];
  if (bank.length === 0) return [];

  const diffRank = difficultyRankForRating(cfRating);
  const weakOrder = weakTopics.map((w) => w.topic);
  const fallbackOrder = CF_TOPICS.filter((topic) => !weakOrder.includes(topic));
  const orderedTopics = [...weakOrder, ...fallbackOrder];

  const selected = [];
  const usedIds = new Set();

  for (const topic of orderedTopics) {
    const candidates = bank
      .filter((p) => String(p.topic || '').toLowerCase() === topic.toLowerCase() && !usedIds.has(p.id))
      .sort((a, b) =>
        (diffRank[a.difficulty] ?? CF_DIFFICULTY_ORDER[a.difficulty] ?? 9)
        - (diffRank[b.difficulty] ?? CF_DIFFICULTY_ORDER[b.difficulty] ?? 9)
        || (Number(a.points) || 0) - (Number(b.points) || 0)
        || String(a.title_en || a.title || '').localeCompare(String(b.title_en || b.title || '')),
      );

    for (const p of candidates.slice(0, 2)) {
      usedIds.add(p.id);
      selected.push({
        id: p.id,
        slug: p.slug,
        title: p.title,
        title_en: p.title_en ?? p.title,
        topic: p.topic,
        difficulty: p.difficulty,
        points: Number(p.points) || 0,
      });
      if (selected.length >= 6) return selected;
    }
  }

  return selected;
}

/**
 * تحليل بصمة حساب Codeforces (CF DNA) + بناء جسر تدريب مباشر مع بنك المنصة.
 */
export function analyzeCfDna({
  userInfo,
  ratingHistory = [],
  submissions = [],
  bankProblems = [],
}) {
  const userRating = Number.isFinite(Number(userInfo?.rating)) ? Number(userInfo.rating) : null;

  const counts = {
    OK: 0,
    WRONG_ANSWER: 0,
    TIME_LIMIT_EXCEEDED: 0,
    MEMORY_LIMIT_EXCEEDED: 0,
    RUNTIME_ERROR: 0,
    COMPILATION_ERROR: 0,
    OTHER: 0,
  };

  const solvedProblems = new Map();
  const problemAttempts = new Map();
  const topicSets = Object.fromEntries(
    CF_TOPICS.map((topic) => [topic, { attempted: new Set(), solved: new Set() }]),
  );

  for (const sub of submissions) {
    const v = String(sub?.verdict ?? 'OTHER');
    if (v === 'OK') counts.OK += 1;
    else if (v === 'WRONG_ANSWER') counts.WRONG_ANSWER += 1;
    else if (v === 'TIME_LIMIT_EXCEEDED') counts.TIME_LIMIT_EXCEEDED += 1;
    else if (v === 'MEMORY_LIMIT_EXCEEDED') counts.MEMORY_LIMIT_EXCEEDED += 1;
    else if (v === 'RUNTIME_ERROR') counts.RUNTIME_ERROR += 1;
    else if (v === 'COMPILATION_ERROR') counts.COMPILATION_ERROR += 1;
    else counts.OTHER += 1;

    const p = sub?.problem;
    if (!p?.index) continue;
    const key = `${p.contestId ?? 'x'}:${p.index}`;

    const entry = problemAttempts.get(key) ?? {
      problem: p,
      solved: false,
      attempts: 0,
      lastVerdict: v,
      lastTimeSeconds: Number(sub?.creationTimeSeconds) || 0,
    };
    entry.attempts += 1;
    if (v === 'OK') {
      entry.solved = true;
      solvedProblems.set(key, p);
    }
    const ts = Number(sub?.creationTimeSeconds) || 0;
    if (ts >= entry.lastTimeSeconds) {
      entry.lastTimeSeconds = ts;
      entry.lastVerdict = v;
    }
    problemAttempts.set(key, entry);

    for (const topic of topicsForCfProblem(p)) {
      topicSets[topic].attempted.add(key);
      if (v === 'OK') topicSets[topic].solved.add(key);
    }
  }

  const totalSubmissions = submissions.length;
  const failureKinds = [
    'WRONG_ANSWER',
    'TIME_LIMIT_EXCEEDED',
    'MEMORY_LIMIT_EXCEEDED',
    'RUNTIME_ERROR',
    'COMPILATION_ERROR',
    'OTHER',
  ];
  let dominantFailure = null;
  let dominantCount = 0;
  for (const kind of failureKinds) {
    if (counts[kind] > dominantCount) {
      dominantCount = counts[kind];
      dominantFailure = kind;
    }
  }

  const solvedRatings = [...solvedProblems.values()]
    .map((p) => Number(p.rating))
    .filter((r) => Number.isFinite(r) && r > 0);
  const avgSolvedRating = solvedRatings.length
    ? Math.round(solvedRatings.reduce((acc, r) => acc + r, 0) / solvedRatings.length)
    : null;
  const peakSolvedRating = solvedRatings.length ? Math.max(...solvedRatings) : null;

  const history = Array.isArray(ratingHistory) ? ratingHistory : [];
  let bestDelta = null;
  let worstDelta = null;
  for (const row of history) {
    const d = Number(row?.newRating) - Number(row?.oldRating);
    if (!Number.isFinite(d)) continue;
    if (bestDelta === null || d > bestDelta) bestDelta = d;
    if (worstDelta === null || d < worstDelta) worstDelta = d;
  }

  const ratingTrend = history.slice(-15).map((row) => ({
    contestId: Number(row.contestId),
    contestName: String(row.contestName || `Contest #${row.contestId}`),
    oldRating: Number(row.oldRating),
    newRating: Number(row.newRating),
    delta: Number(row.newRating) - Number(row.oldRating),
    rank: Number(row.rank) || null,
    timeSeconds: Number(row.ratingUpdateTimeSeconds) || null,
  }));

  const topicProfile = CF_TOPICS.map((topic) => {
    const attempted = topicSets[topic].attempted.size;
    const solved = topicSets[topic].solved.size;
    return {
      topic,
      solved,
      attempted,
      accuracy: percent(solved, attempted),
    };
  });

  const strongestTopics = topicProfile
    .filter((item) => item.solved > 0)
    .sort((a, b) => b.solved - a.solved || b.accuracy - a.accuracy)
    .slice(0, 3);

  const weakTopics = topicProfile
    .slice()
    .sort((a, b) => {
      const aUnresolved = a.attempted - a.solved;
      const bUnresolved = b.attempted - b.solved;
      const aStruggle = a.attempted > 0 && a.solved < a.attempted ? 0 : 1;
      const bStruggle = b.attempted > 0 && b.solved < b.attempted ? 0 : 1;
      return aStruggle - bStruggle
        || a.solved - b.solved
        || a.accuracy - b.accuracy
        || bUnresolved - aUnresolved;
    })
    .slice(0, 3);

  const missedUpsolves = [...problemAttempts.values()]
    .filter((entry) => !entry.solved && entry.problem?.contestId)
    .sort((a, b) => b.lastTimeSeconds - a.lastTimeSeconds)
    .slice(0, 8)
    .map((entry) => {
      const p = entry.problem;
      const cid = Number(p.contestId);
      const isGym = cid >= 100000;
      return {
        contestId: cid,
        index: String(p.index),
        name: String(p.name || `${cid}${p.index}`),
        rating: Number.isFinite(Number(p.rating)) ? Number(p.rating) : null,
        tags: Array.isArray(p.tags) ? p.tags.slice(0, 4) : [],
        attempts: entry.attempts,
        lastVerdict: entry.lastVerdict,
        lastTimeSeconds: entry.lastTimeSeconds,
        url: isGym
          ? `https://codeforces.com/gym/${cid}/problem/${p.index}`
          : `https://codeforces.com/contest/${cid}/problem/${p.index}`,
      };
    });

  return {
    user: {
      handle: String(userInfo?.handle || ''),
      rating: userRating,
      maxRating: Number.isFinite(Number(userInfo?.maxRating)) ? Number(userInfo.maxRating) : null,
      rank: String(userInfo?.rank || 'unrated'),
      maxRank: String(userInfo?.maxRank || 'unrated'),
      avatar: safeCfAvatarUrl(userInfo?.titlePhoto || userInfo?.avatar),
      organization: userInfo?.organization ? String(userInfo.organization) : null,
      contribution: Number(userInfo?.contribution) || 0,
      friendOfCount: Number(userInfo?.friendOfCount) || 0,
    },
    stats: {
      recentSubmissions: totalSubmissions,
      uniqueSolved: solvedProblems.size,
      acceptanceRate: percent(counts.OK, totalSubmissions),
      avgSolvedRating,
      peakSolvedRating,
      activeStreakDays: computeActiveStreak(submissions),
      contestsCount: history.length,
    },
    verdictPathology: {
      counts,
      total: totalSubmissions,
      acceptanceRate: percent(counts.OK, totalSubmissions),
      dominantFailure,
    },
    ratingTrend,
    bestDelta,
    worstDelta,
    topicProfile,
    strongestTopics,
    weakTopics,
    missedUpsolves,
    recommendedBankProblems: recommendBankProblems(bankProblems, weakTopics, userRating),
  };
}
