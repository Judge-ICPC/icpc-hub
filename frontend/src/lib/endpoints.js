/**
 * «اللي بعدها» من جراف المعرفة: مسائل نفس الموضوع الأقرب صعوبةً، ومتطلبات
 * سابقة. مسار عام، من غير توكن.
 */
export async function getGraphNext(slug) {
  return api.get(`/api/graph/next?problem=${encodeURIComponent(slug)}`, { auth: false });
}

/** مسار التعلّم: تقدّمك لكل موضوع + أضعف موضوع + اللي بعده. محتاج تسجيل دخول. */
export const getLearningPath = () => api.get('/api/graph/path');

/**
 * نداءات الـ API بالاسم — الصفحات بتستعمل الدوال دي بدل ما تتعامل مع fetch.
 * كل دالة بترجع شكل الـ API زي ما هو؛ التحويل لشكل الصفحة في adapters.js.
 */

import { api, API_BASE } from './api.js';
import {
  saveSession,
  clearSession,
  getSession,
  getRefreshToken,
  updateSessionUser,
} from './session.js';

/* ============ المصادقة ============ */

/**
 * مصادر مذاكرة للموضوع — السيرفر بينادي SerpApi ويخزّن النتيجة في كاش.
 * مسار عام (مفيش بيانات مستخدمين)، فبيتبعت من غير توكن.
 */
export async function getStudyResources(topic, lang = 'en') {
  const query = `topic=${encodeURIComponent(topic)}&lang=${encodeURIComponent(lang)}`;
  return api.get(`/api/resources?${query}`, { auth: false });
}

/** إعادة إرسال رسالة تأكيد الإيميل (بعد رسالة «أكد إيميلك الأول»). */
export const resendConfirmation = (email) =>
  api.post('/api/auth/resend-confirmation', { email }, { auth: Boolean(getSession()?.user) });

export async function login({ email, password, remember = true }) {
  const data = await api.post('/api/auth/login', { email, password }, { auth: false });
  const profile = await api.get('/api/auth/me', { token: data.session.access_token });
  const session = { ...data.session, user: profile.user };
  saveSession(session, { remember });
  clearProblemsCache();
  return session;
}

/**
 * إنشاء حساب.
 *
 * السيرفر بيرد `202 { message }` من غير جلسة: الحساب بيتعمل لكنه مقفول لحد ما
 * الإيميل يتأكد. فالدالة بترجع `{ needsEmailConfirmation: true, message }`
 * بدل جلسة، والواجهة بتوري الرسالة وتحوّل لوضع الدخول.
 * لو البيئة رجعت جلسة مع الرد، بترجع `{ needsEmailConfirmation: false, session, user }`.
 *
 * الدور مسموح student أو coach بس — أي قيمة تانية بترجع student، والأدمن بأدمن بس.
 */
export async function register({ email, password, name, handle, university, role = 'student', remember = true }) {
  const body = { email, password, name, role: role === 'coach' ? 'coach' : 'student' };
  if (handle) body.handle = handle;
  if (university) body.university = university;

  const data = await api.post('/api/auth/register', body, { auth: false });

  if (!data?.session?.access_token) {
    return {
      needsEmailConfirmation: true,
      message:
        data?.message ||
        'لو الإيميل ده مش مستخدم قبل كده، اتعمل حسابك وهيوصلك إيميل تأكيد. فعّل الإيميل الأول وبعدها سجّل الدخول.',
    };
  }

  const profile = await api.get('/api/auth/me', { token: data.session.access_token });
  const session = { ...data.session, user: profile.user };
  saveSession(session, { remember });
  clearProblemsCache();
  return { needsEmailConfirmation: false, session, user: session.user };
}

/** تأكيد البريد الإلكتروني عبر التوكن القادم في رابط رسالة التفعيل. */
export const confirmEmail = (token) =>
  api.post('/api/auth/confirm-email', { token }, { auth: false });

/** طلب تفعيل دور مدرب: بيتسجل طلب عند السيرفر، والأدمن هو اللي يوافق. */
export const requestCoachRole = () => api.post('/api/auth/coach-request', {});

/**
 * تبنّي جلسة جاهزة جاية من رابط تأكيد الإيميل.
 */
export async function adoptSession({ access_token, refresh_token, expires_at }) {
  const profile = await api.get('/api/auth/me', { token: access_token });
  const session = {
    access_token,
    refresh_token: refresh_token ?? null,
    expires_at: expires_at ? Number(expires_at) : null,
    user: profile.user,
  };
  saveSession(session);
  clearProblemsCache();
  return session;
}

const oauthExchangeInFlight = new Map();

/** مزوّدو تسجيل الدخول الخارجي المتاحين في البيئة الحالية. */
export const getOAuthProviders = () =>
  api.get('/api/auth/oauth/providers', { auth: false });

/** رابط بدء تسجيل الدخول عبر Google أو GitHub. */
export const oauthStartUrl = (provider) =>
  `${API_BASE}/api/auth/oauth/${encodeURIComponent(provider)}`;

/** استبدال كود OAuth المؤقت بجلسة فعلية وحفظها. */
export function exchangeOAuthCode(code, { remember = true } = {}) {
  const key = String(code ?? '').trim();
  if (oauthExchangeInFlight.has(key)) return oauthExchangeInFlight.get(key);

  const run = (async () => {
    const data = await api.post('/api/auth/oauth/exchange', { code: key }, { auth: false });
    const profile = await api.get('/api/auth/me', { token: data.session.access_token });
    const session = { ...data.session, user: profile.user };
    saveSession(session, { remember });
    clearProblemsCache();
    return session;
  })().finally(() => {
    oauthExchangeInFlight.delete(key);
  });

  oauthExchangeInFlight.set(key, run);
  return run;
}

/** نسيت كلمة المرور: السيرفر يرسل رابط الاستعادة إلى البريد. */
export const requestPasswordReset = (email) =>
  api.post('/api/auth/forgot-password', { email }, { auth: false });

/** تعيين كلمة مرور جديدة بتوكن رابط الاستعادة. */
export const resetPassword = ({ access_token, refresh_token, password }) =>
  api.post('/api/auth/reset-password', { access_token, refresh_token, password }, { auth: false });

export async function logout() {
  try {
    const refreshToken = getRefreshToken();
    await api.post('/api/auth/logout', refreshToken ? { refresh_token: refreshToken } : {});
  } catch {
    // حتى لو السيرفر مش متاح، الجلسة المحلية بتتمسح
  }
  clearSession();
  clearProblemsCache();
}

export async function me() {
  const res = await api.get('/api/auth/me');
  if (res?.user) updateSessionUser(res.user);
  return res;
}

/** تعديل بيانات الحساب والصورة ونوع الحساب وتحديث الجلسة فورًا. */
export async function updateProfile(patch) {
  const res = await api.patch('/api/auth/me', patch);
  if (res?.user) updateSessionUser(res.user);
  return res;
}

/* ============ بنك المسائل ============ */

export const listProblems = (params = {}) => {
  const qs = new URLSearchParams({ limit: '100', ...params }).toString();
  return api.get(`/api/problems?${qs}`);
};

/**
 * حذف الحساب نهائيًا. السيرفر بيطلب كلمة المرور و`confirm: 'DELETE'`،
 * وبعد نجاح الحذف بنمسح الجلسة من المتصفح.
 */
export async function deleteAccount({ password, confirm }) {
  const data = await api.post('/api/auth/delete-account', { password, confirm });
  clearSession();
  return data;
}

const PROBLEMS_CACHE_TTL_MS = 60_000;
let problemsCache = null; // { userId, value, expiresAt }
let problemsInFlight = null; // { userId, promise }

export function clearProblemsCache() {
  problemsCache = null;
  problemsInFlight = null;
}

/**
 * كل مسائل البنك — الـ API بيرجّع 100 في الصفحة، فبنقرأ الباقي عشان أي
 * صفحة محتاجة أسماء المسائل تلاقيها كلها مش أول 100 بس.
 *
 * عند الاستدعاء بدون فلاتر: النتيجة بتتكاش 60 ثانية في الذاكرة وبتتشارك
 * بين الصفحات بدل إعادة تحميل أكثر من 1,000 مسألة مع كل تنقّل.
 */
export async function listAllProblems(params = {}) {
  const hasParams = Object.keys(params).length > 0;
  const userId = getSession()?.user?.id ?? 'guest';

  if (!hasParams) {
    if (problemsCache && problemsCache.userId === userId && problemsCache.expiresAt > Date.now()) {
      return problemsCache.value;
    }
    if (problemsInFlight && problemsInFlight.userId === userId) {
      return problemsInFlight.promise;
    }
  }

  const run = async () => {
    let result;
    if (!hasParams) {
      try {
        const data = await api.get('/api/problems/catalog');
        const items = data?.items ?? [];
        result = { items, total: Number(data?.total ?? items.length) };
      } catch (err) {
        if (err?.status !== 404) throw err;
      }
    }
    if (!result) {
      const first = await listProblems({ limit: 100, offset: 0, ...params });
      const items = [...(first.items ?? [])];
      const total = Number(first.total ?? items.length);
      const offsets = [];
      for (let offset = 100; offset < total; offset += 100) offsets.push(offset);
      const rest = await Promise.all(offsets.map((offset) => listProblems({ limit: 100, offset, ...params })));
      for (const page of rest) items.push(...(page.items ?? []));
      result = { items, total };
    }
    if (!hasParams) {
      problemsCache = { userId, value: result, expiresAt: Date.now() + PROBLEMS_CACHE_TTL_MS };
    }
    return result;
  };

  if (hasParams) return run();

  const promise = run().finally(() => {
    if (problemsInFlight?.promise === promise) problemsInFlight = null;
  });
  problemsInFlight = { userId, promise };
  return promise;
}

export const getProblem = (slug) => api.get(`/api/problems/${encodeURIComponent(slug)}`);

/**
 * فتح التلميح اللي بعده. السيرفر هو اللي بيحدد المستوى وبيسجّل الفتح،
 * والرد فيه نص التلميح ده بس — التلميحات المقفولة ما بتوصلش للمتصفح.
 */
export const openHint = (slug) => api.post(`/api/problems/${encodeURIComponent(slug)}/hints`, {});

/* ============ التسليمات ============ */

export const submitSolution = (payload) => api.post('/api/submissions', payload);

/** تجربة الكود على الأمثلة أو مدخل مخصص — مش تسليم رسمي ومفيش عقوبة وقت. */
export const runCode = (payload) => api.post('/api/submissions/run', payload);

export const getSubmission = (id) => api.get(`/api/submissions/${encodeURIComponent(id)}`);
// صاحب التسليم بس: يسمح لزمايله في الفريق يشوفوا الكود ويراجعوه، أو يقفلها تاني.
export const setSubmissionSharing = (id, shared) =>
  api.patch(`/api/submissions/${encodeURIComponent(id)}/sharing`, { shared });
// بتطلب من السيرفر ياخد التسليم المعلّق تاني (التصحيح اللي عدّى ميزانية وقته).
export const recheckSubmission = (id) => api.post(`/api/submissions/${encodeURIComponent(id)}/recheck`, {});

export const mySubmissions = (limit = 100, offset = 0, problemId = null, contestId = null) => {
  let url = `/api/submissions/mine?limit=${limit}&offset=${offset}`;
  // فلتر مسألة واحدة (من /submissions?problem=<uuid>) — الفلتر على السيرفر.
  if (problemId) url += `&problem_id=${encodeURIComponent(problemId)}`;
  // وفلتر مسابقة واحدة (من /submissions?contest=<uuid>).
  if (contestId) url += `&contest_id=${encodeURIComponent(contestId)}`;
  return api.get(url);
};

export const requestCodeReview = (submissionId) =>
  api.post(`/api/submissions/${encodeURIComponent(submissionId)}/review`, {});

/* ============ المسابقات ============ */

export const listContests = () => api.get('/api/contests');

export const getContest = (slug) => api.get(`/api/contests/${encodeURIComponent(slug)}`);

export const getScoreboard = (slug) => api.get(`/api/contests/${encodeURIComponent(slug)}/scoreboard`);

export const getContestFeed = (slug) => api.get(`/api/contests/${encodeURIComponent(slug)}/feed`);

/** حسم الترتيب بعد المسابقة: خطوات كشف التسليمات المجمدة واحدة واحدة. */
export const getContestResolver = (ref) => api.get(`/api/contests/${encodeURIComponent(ref)}/resolver`);

/* ============ الفرق والترتيب ============ */

export const myTeam = () => api.get('/api/teams/mine');

// إنشاء فريق (مدرب/أدمن) والانضمام بكود الدعوة (أي حساب مسجّل).
export const createTeam = (payload) => api.post('/api/teams', payload);
export const joinTeam = (inviteCode) => api.post('/api/teams/join', { invite_code: inviteCode });
/** مسح الفريق: السيرفر بيطلب اسم الفريق في confirm، وبيرفض لو عنده مسابقات مسجلة. */
export const deleteTeam = (teamId, { confirm } = {}) =>
  api.del(`/api/teams/${encodeURIComponent(teamId)}`, { body: { confirm } });

/* ============ وضع الفريق: مسابقات داخلية ============ */

// مسابقات فريقي (مدرب أو عضو). الترتيب والمواضيع بتيجي من getTeamContest.
export const myTeamContests = () => api.get('/api/teams/contests');
export const createTeamContest = (payload) => api.post('/api/teams/contests', payload);
export const getTeamContest = (id) => api.get(`/api/teams/contests/${encodeURIComponent(id)}`);
export const cancelTeamContest = (id) =>
  api.post(`/api/teams/contests/${encodeURIComponent(id)}/cancel`, {});

export const leaderboard = () => api.get('/api/leaderboard');

/* الترتيب العام والبروفايل العام — من غير تسجيل دخول. */
export const publicLeaderboard = ({ period = 'all', limit = 50, q = '' } = {}) => {
  const search = String(q ?? '').trim();
  const suffix = search ? `&q=${encodeURIComponent(search)}` : '';
  return api.get(`/api/leaderboard/public?period=${encodeURIComponent(period)}&limit=${limit}${suffix}`, {
    auth: false,
  });
};

export const publicUser = (handle) => api.get(`/api/users/${encodeURIComponent(handle)}`, { auth: false });

/* ============ لوحة الإدارة (أدمن بس) ============ */

export const adminListProblems = () => api.get('/api/admin/problems');

export const adminGetProblem = (id) => api.get(`/api/admin/problems/${encodeURIComponent(id)}`);

export const adminUpdateProblem = (id, patch) =>
  api.patch(`/api/admin/problems/${encodeURIComponent(id)}`, patch);

export const adminListContests = () => api.get('/api/admin/contests');

/** تقرير نزاهة المسابقة (كشف الغش) — أدمن بس. */
export const adminIntegrityReport = (contestId) =>
  api.get(`/api/admin/integrity/contests/${contestId}`);

/** بالونات المسابقة — أدمن. */
export const adminContestBalloons = (contestId) =>
  api.get(`/api/admin/contests/${contestId}/balloons`);

/** لوحة القائد الحية لفريق في مسابقة — أعضاء الفريق بس. */
export const teamLive = (teamId, contestId) =>
  api.get(`/api/teams/${teamId}/live?contest=${encodeURIComponent(contestId)}`);

export const adminCreateContest = (payload) => api.post('/api/admin/contests', payload);

export const adminUpdateContest = (id, patch) =>
  api.patch(`/api/admin/contests/${encodeURIComponent(id)}`, patch);

export const adminSetContestProblems = (id, problemIds) =>
  api.put(`/api/admin/contests/${encodeURIComponent(id)}/problems`, { problem_ids: problemIds });

export const adminListUsers = () => api.get('/api/admin/users');
export const adminJudgePending = () => api.get('/api/admin/judge/pending');

/** تأكيد إيميل مستخدم يدويًا — أدمن بس، ومسجّل في audit_log. */
export const adminVerifyUserEmail = (id) =>
  api.post(`/api/admin/users/${encodeURIComponent(id)}/verify-email`, {});
export const adminSetUserRole = (id, role) =>
  api.patch(`/api/admin/users/${encodeURIComponent(id)}/role`, { role });

/* ============ قدرات السيرفر ============ */

export const features = () => api.get('/api/features', { auth: false });

/* ============ المجتمع ============ */

export const communityAnnouncements = ({ limit = 20, offset = 0 } = {}) =>
  api.get(`/api/community/announcements?limit=${limit}&offset=${offset}`);

export const postAnnouncement = ({ title, body }) =>
  api.post('/api/community/announcements', { title, body });

/** أحدث الأسئلة عبر كل المسائل — فيد صفحة المجتمع. */
export const communityRecentPosts = ({ limit = 6, offset = 0 } = {}) =>
  api.get(`/api/community/posts?limit=${limit}&offset=${offset}`);

export const problemPosts = (problemId, { limit = 20, offset = 0 } = {}) =>
  api.get(`/api/community/problems/${encodeURIComponent(problemId)}/posts?limit=${limit}&offset=${offset}`);

export const createPost = ({ problemId, parentId, body }) => {
  const payload = { problem_id: problemId, body };
  if (parentId) payload.parent_id = parentId;
  return api.post('/api/community/posts', payload);
};

export const updatePost = (id, patch) => api.patch(`/api/community/posts/${encodeURIComponent(id)}`, patch);

export const deletePost = (id) => api.del(`/api/community/posts/${encodeURIComponent(id)}`);

/* ============ مراجعات التسليمات ============ */

export const listReviews = (submissionId, { limit = 20, offset = 0 } = {}) =>
  api.get(
    `/api/reviews?submission_id=${encodeURIComponent(submissionId)}&limit=${limit}&offset=${offset}`,
  );

export const createReview = ({ submissionId, rating, comment }) =>
  api.post('/api/reviews', { submission_id: submissionId, rating, comment });

/* 

==== خريطة المهارات ============ */

/** تحليل مسابقة كاملة: لكل متسابق خريطة مهارات وخطة من البنك. */
export const getContestAnalysis = (slug) => api.get(`/api/contests/${encodeURIComponent(slug)}/analysis`);

/** خريطتي من كل تسليماتي (مش مسابقة واحدة). */
export const mySkillMap = () => api.get('/api/me/skill-map');

/* ============ أرقام المنصة ============ */

/** أرقام المنصة العامة (مسائل/تسليمات/متوسط زمن التصحيح) — مسار عام. */
export const platformNumbers = () => api.get('/api/stats/platform', { auth: false });

/* ============ التحدي المباشر ============ */

/**
 * التحدي المباشر: اتنين على نفس المسألة، وأول قبول بيكسب.
 * `scope`: open (مفتوحة لأي حد) / active (شغالة) / mine (بتاعتي) / finished.
 */
export const listDuels = ({ scope = 'open', limit = 20 } = {}) =>
  api.get(`/api/duels?scope=${encodeURIComponent(scope)}&limit=${limit}`);

/** تحدي واحد بحالته اللحظية — نفس النداء اللي الصفحة بتـpoll عليه. */
export const getDuel = (id) => api.get(`/api/duels/${encodeURIComponent(id)}`);

export const createDuel = ({ problemId, durationSeconds, opponentHandle }) =>
  api.post('/api/duels', {
    problem_id: problemId,
    duration_seconds: durationSeconds,
    ...(opponentHandle ? { opponent_handle: opponentHandle } : {}),
  });

export const joinDuel = (id) => api.post(`/api/duels/${encodeURIComponent(id)}/join`, {});
export const cancelDuel = (id) => api.post(`/api/duels/${encodeURIComponent(id)}/cancel`, {});
export const forfeitDuel = (id) => api.post(`/api/duels/${encodeURIComponent(id)}/forfeit`, {});

/** ترتيب المتصدرين — محسوب من التحديات المخلّصة على السيرفر. */
export const duelLeaderboard = () => api.get('/api/duels/leaderboard');

/* ============ أدوات Codeforces العميقة ============ */

export const getCfDna = (handle) =>
  api.get(`/api/cf/dna?handle=${encodeURIComponent(handle)}`, { auth: false });

export const runCfAuthStudio = (payload) =>
  api.post('/api/cf/auth-studio', payload, { auth: false });

export const getCfVerifyStatus = () => api.get('/api/cf/verify/status');

export const startCfVerify = (handle) => api.post('/api/cf/verify/start', { handle });

export const completeCfVerify = (challengeToken) =>
  api.post('/api/cf/verify/complete', { challengeToken });

export const unlinkCfVerify = () => api.del('/api/cf/verify');

// Codeforces الرسمي (Wave 1) — تحقق بالتسليم ومزامنة تراكمية على /api/codeforces
export const getCodeforcesMe = () => api.get('/api/codeforces/me');
export const startCodeforcesVerify = (handle) => api.post('/api/codeforces/verify/start', { handle });
export const completeCodeforcesVerify = (challengeId) =>
  api.post('/api/codeforces/verify/complete', { challengeId });
export const syncCodeforces = () => api.post('/api/codeforces/sync', {});
export const unlinkCodeforces = () => api.del('/api/codeforces/me');
export const getCfLabDna = () => api.get('/api/codeforces/analytics/dna');
export const getCfLabGraveyard = () => api.get('/api/codeforces/analytics/graveyard');
export const getCfLabContests = () => api.get('/api/codeforces/analytics/contests');
export const getCfLabAutopsy = (contestId, mode = '') => api.get(
  '/api/codeforces/analytics/autopsy/' + encodeURIComponent(contestId) + (mode ? '?mode=' + encodeURIComponent(mode) : ''),
);

// Team Chemistry (Wave 4) — شركاء بيكملوا نقاط ضعفك (opt-in بس)
export const getTeamChemistry = () => api.get('/api/codeforces/team-chemistry');
export const setTeamChemistryOptIn = (openForTeam) =>
  api.patch('/api/codeforces/team-chemistry/opt-in', { openForTeam });

/* ============ وضع 1-PC Team Relay ============ */

export const startRelaySession = (contestId, teamId) => api.post('/api/relay/start', { contestId, teamId });
export const getRelaySession = (sessionId) => api.get(`/api/relay/${encodeURIComponent(sessionId)}`);
export const requestRelayKeyboard = (sessionId) => api.post(`/api/relay/${encodeURIComponent(sessionId)}/request`, {});
export const handoffRelayKeyboard = (sessionId, toUserId) =>
  api.post(`/api/relay/${encodeURIComponent(sessionId)}/handoff`, { toUserId });
export const updateRelayScratchpad = (sessionId, scratchpad, expectedVersion) =>
  api.patch(`/api/relay/${encodeURIComponent(sessionId)}/scratchpad`, { scratchpad, expectedVersion });
export const endRelaySession = (sessionId) => api.post(`/api/relay/${encodeURIComponent(sessionId)}/end`, {});
