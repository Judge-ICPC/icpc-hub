import { badRequest, notFound, tooMany, unavailable } from './errors.js';
import { remember } from './microCache.js';
import {
  CF_DIFFICULTY_ORDER as DIFFICULTY_ORDER,
  CF_TAG_TO_TOPIC as TAG_TO_TOPIC,
  CF_TOPICS as TOPICS,
  analyzeCfDna,
  signCfApiRequest,
  topicsForCfProblem as topicsForProblem,
} from './cfAuth.js';

export { DIFFICULTY_ORDER, TAG_TO_TOPIC, TOPICS };

const CF_BASE = 'https://codeforces.com/api';
const CF_LONG_TTL_MS = 6 * 3600 * 1000;
const BANK_TTL_MS = 10 * 60 * 1000;
const HANDLE_RE = /^[A-Za-z0-9_.-]{3,24}$/;
let clientSequence = 0;

export function parseContestId(raw) {
  const value = String(raw ?? '').trim();
  if (!/^\d{1,9}$/.test(value)) throw badRequest('رقم مسابقة Codeforces لازم يكون من 1 لـ 9 أرقام');
  return value;
}

export function parseSingleHandle(raw) {
  const handle = String(raw ?? '').trim();
  if (!HANDLE_RE.test(handle)) {
    throw badRequest('كل handle لازم يكون من 3 لـ 24 حرف إنجليزي أو رقم أو _ . -');
  }
  return handle;
}

export function parseHandlesParam(raw) {
  const handles = [
    ...new Set(
      String(Array.isArray(raw) ? raw.join(',') : raw ?? '')
        .split(/[\s,،]+/)
        .map((handle) => handle.trim())
        .filter(Boolean),
    ),
  ];
  if (handles.length < 1 || handles.length > 3) {
    throw badRequest('اكتب من handle واحد لحد 3 handles');
  }
  if (handles.some((handle) => !HANDLE_RE.test(handle))) {
    throw badRequest('كل handle لازم يكون من 3 لـ 24 حرف إنجليزي أو رقم أو _ . -');
  }
  return handles;
}

class CfUpstreamError extends Error {
  constructor(kind, message) {
    super(message);
    this.kind = kind;
  }
}

function cfUnavailable() {
  return unavailable('cf_unavailable', 'Codeforces مش متاح دلوقتي، جرّب تاني بعد شوية');
}

function mapCfFailure(comment, httpStatus = 0) {
  const message = String(comment ?? '');
  if (/handle[^\n]*(?:not found|does not exist)/i.test(message)) {
    return new CfUpstreamError('missing-handle', message);
  }
  if (/contest(?:Id)?[^\n]*(?:not found|does not exist)/i.test(message)) {
    return new CfUpstreamError('contest-not-found', message);
  }
  if (/(?:apiKey|apiSig|incorrect signature|time:)/i.test(message)) {
    return badRequest('فشل التحقق من مفاتيح Codeforces API — تأكد من Key و Secret وتوقيت الجهاز');
  }
  if (httpStatus === 429 || /(?:rate.?limit|call limit|too many|limit exceeded)/i.test(message)) {
    return tooMany('Codeforces وقفت الطلبات مؤقتًا، استنى شوية وجرّب تاني');
  }
  if (httpStatus >= 500) return cfUnavailable();
  return badRequest('Codeforces رفض الطلب، راجع رقم المسابقة والـ handles');
}

function problemKey(problem) {
  return `${problem?.contestId ?? 'unknown'}:${problem?.index ?? ''}`;
}

function percent(numerator, denominator) {
  return denominator > 0 ? Math.round((numerator / denominator) * 1000) / 10 : 0;
}

function memberStats(handle, submissions) {
  const attempted = new Map();
  const solved = new Map();
  let acceptedSubmissions = 0;

  for (const submission of submissions) {
    const problem = submission?.problem;
    if (!problem?.index) continue;
    const key = problemKey(problem);
    attempted.set(key, problem);
    if (submission.verdict === 'OK') {
      acceptedSubmissions += 1;
      solved.set(key, problem);
    }
  }

  const topicScores = Object.fromEntries(
    TOPICS.map((topic) => [topic, { solved: 0, attempts: 0, rate: 0 }]),
  );
  for (const topic of TOPICS) {
    const attempts = [...attempted.values()].filter((problem) => topicsForProblem(problem).includes(topic)).length;
    const solvedCount = [...solved.values()].filter((problem) => topicsForProblem(problem).includes(topic)).length;
    topicScores[topic] = { solved: solvedCount, attempts, rate: percent(solvedCount, attempts) };
  }

  const ratings = [...solved.values()]
    .map((problem) => Number(problem.rating))
    .filter((rating) => Number.isFinite(rating) && rating > 0);
  const avgRating = ratings.length
    ? Math.round(ratings.reduce((sum, rating) => sum + rating, 0) / ratings.length)
    : 0;
  const strongestTopics = TOPICS
    .filter((topic) => topicScores[topic].solved > 0)
    .sort((a, b) =>
      topicScores[b].solved - topicScores[a].solved
      || topicScores[b].rate - topicScores[a].rate
      || TOPICS.indexOf(a) - TOPICS.indexOf(b),
    )
    .slice(0, 3);

  return {
    handle,
    solvedCount: solved.size,
    recentAttempts: submissions.length,
    acceptanceRate: percent(acceptedSubmissions, submissions.length),
    avgRating,
    topicScores,
    strongestTopics,
  };
}

function buildPcStrategy(members) {
  const ranked = members.slice().sort((a, b) =>
    b.acceptanceRate - a.acceptanceRate || b.solvedCount - a.solvedCount,
  );
  const [implementer, ...specialists] = ranked;
  if (!implementer) return [];

  const strategy = [{
    role: 'A/B implementer',
    handle: implementer.handle,
    topic: null,
    reason: `Highest acceptance rate (${implementer.acceptanceRate}%)`,
  }];
  const usedTopics = new Set();
  for (const member of specialists.slice(0, 2)) {
    const topic = member.strongestTopics.find((candidate) => !usedTopics.has(candidate))
      ?? member.strongestTopics[0]
      ?? null;
    if (topic) usedTopics.add(topic);
    strategy.push({
      role: `Specialist ${strategy.length}`,
      handle: member.handle,
      topic,
      reason: topic ? `Strong recent ${topic} record` : 'Support on unfamiliar topics',
    });
  }
  return strategy;
}

function choosePrescribedProblems(bank, members, blindSpots) {
  const topics = blindSpots.length
    ? blindSpots
    : TOPICS.slice().sort((a, b) => {
        const aSolved = members.reduce((sum, member) => sum + member.topicScores[a].solved, 0);
        const bSolved = members.reduce((sum, member) => sum + member.topicScores[b].solved, 0);
        return aSolved - bSolved || TOPICS.indexOf(a) - TOPICS.indexOf(b);
      });
  const selected = [];
  const usedIds = new Set();

  for (const topic of topics) {
    const candidates = bank
      .filter((problem) => String(problem.topic).toLowerCase() === topic.toLowerCase() && !usedIds.has(problem.id))
      .sort((a, b) =>
        (DIFFICULTY_ORDER[a.difficulty] ?? 9) - (DIFFICULTY_ORDER[b.difficulty] ?? 9)
        || (Number(a.points) || 0) - (Number(b.points) || 0)
        || String(a.title).localeCompare(String(b.title)),
      );
    for (const problem of candidates.slice(0, 2)) {
      usedIds.add(problem.id);
      selected.push(problem);
    }
    if (selected.length >= 6) break;
  }
  return selected.slice(0, 6);
}

export function createCodeforcesClient({
  fetchImpl = globalThis.fetch,
  timeoutMs = 10000,
  gapMs = 400,
  sleepImpl = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
} = {}) {
  const cacheScope = `cf:${++clientSequence}`;

  async function fetchCfJson(url) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let response;
    try {
      response = await fetchImpl(url, { signal: controller.signal });
    } catch {
      throw cfUnavailable();
    } finally {
      clearTimeout(timer);
    }

    const httpStatus = Number(response?.status ?? 200);
    let payload;
    try {
      payload = await response.json();
    } catch {
      throw cfUnavailable();
    }
    if (httpStatus >= 500) throw cfUnavailable();
    if (httpStatus === 429) throw mapCfFailure(payload?.comment, httpStatus);
    if (httpStatus < 200 || httpStatus >= 300 || payload?.status !== 'OK') {
      throw mapCfFailure(payload?.comment, httpStatus);
    }
    return payload.result;
  }

  function request(endpoint, params = {}) {
    const query = new URLSearchParams(params).toString();
    const url = `${CF_BASE}/${endpoint}${query ? `?${query}` : ''}`;
    return fetchCfJson(url);
  }

  const loadContestList = () => remember(
    `${cacheScope}:contest.list`,
    () => request('contest.list', { gym: 'false' }),
    { ttlMs: CF_LONG_TTL_MS },
  );
  const loadProblemset = () => remember(
    `${cacheScope}:problemset.problems`,
    () => request('problemset.problems'),
    { ttlMs: CF_LONG_TTL_MS },
  );
  const loadPublishedBank = (db) => {
    if (!db) return Promise.resolve([]);
    return remember(`${cacheScope}:published-bank`, async () => {
      const { data, error } = await db
        .from('problems')
        .select('id, slug, title, title_en, topic, difficulty, points')
        .eq('is_published', true);
      if (error) throw error;
      return data ?? [];
    }, { ttlMs: BANK_TTL_MS });
  };

  async function fetchStatuses(handles, endpoint, paramsFor) {
    const submissions = [];
    const missingHandles = [];
    const byHandle = {};

    for (let index = 0; index < handles.length; index += 1) {
      const handle = handles[index];
      try {
        const rows = await request(endpoint, paramsFor(handle));
        const withHandle = (Array.isArray(rows) ? rows : []).map((row) => ({ ...row, handle }));
        byHandle[handle] = withHandle;
        submissions.push(...withHandle);
      } catch (error) {
        if (error instanceof CfUpstreamError && error.kind === 'missing-handle') {
          missingHandles.push(handle);
          byHandle[handle] = [];
        } else if (error instanceof CfUpstreamError && error.kind === 'contest-not-found') {
          throw notFound('مسابقة Codeforces مش موجودة');
        } else {
          throw error;
        }
      }
      if (index < handles.length - 1) await sleepImpl(gapMs);
    }
    if (missingHandles.length === handles.length) {
      throw notFound('كل الـ handles دي مش موجودة على Codeforces');
    }
    return { submissions, missingHandles, byHandle };
  }

  async function getPostMortem({ contestId: rawContestId, handles: rawHandles }) {
    const contestId = parseContestId(rawContestId);
    const handles = parseHandlesParam(rawHandles);
    const [contests, problemset] = await Promise.all([loadContestList(), loadProblemset()]);
    const contest = (Array.isArray(contests) ? contests : []).find((item) => Number(item.id) === Number(contestId)) ?? {
      id: Number(contestId),
      name: `Contest #${contestId}`,
      startTimeSeconds: null,
      durationSeconds: 18000,
    };

    const fetched = await fetchStatuses(handles, 'contest.status', (handle) => ({
      contestId,
      handle,
      from: 1,
      count: 200,
    }));
    let problems = (Array.isArray(problemset?.problems) ? problemset.problems : [])
      .filter((problem) => Number(problem.contestId) === Number(contestId));

    if (problems.length === 0) {
      const unique = new Map();
      for (const submission of fetched.submissions) {
        const problem = submission.problem;
        if (problem?.index && !unique.has(problem.index)) unique.set(problem.index, problem);
      }
      problems = [...unique.values()];
    }
    problems.sort((a, b) => String(a.index).localeCompare(String(b.index), undefined, { numeric: true }));

    return {
      contest,
      problems,
      submissions: fetched.submissions,
      missingHandles: fetched.missingHandles,
    };
  }

  async function getTeamRadar({ handles: rawHandles, db }) {
    const handles = parseHandlesParam(rawHandles);
    const fetched = await fetchStatuses(handles, 'user.status', (handle) => ({
      handle,
      from: 1,
      count: 100,
    }));
    const members = handles
      .filter((handle) => !fetched.missingHandles.includes(handle))
      .map((handle) => memberStats(handle, fetched.byHandle[handle] ?? []));
    const owners = Object.fromEntries(TOPICS.map((topic) => {
      const owner = members.reduce((best, member) =>
        !best || member.topicScores[topic].solved > best.topicScores[topic].solved ? member : best,
      null);
      return [topic, owner && owner.topicScores[topic].solved > 0 ? owner.handle : null];
    }));
    const blindSpots = TOPICS.filter((topic) =>
      members.every((member) => member.topicScores[topic].solved < 2),
    );

    const bank = await loadPublishedBank(db);

    return {
      members,
      missingHandles: fetched.missingHandles,
      topics: [...TOPICS],
      owners,
      blindSpots,
      pcStrategy: buildPcStrategy(members),
      prescribedProblems: choosePrescribedProblems(bank, members, blindSpots),
    };
  }

  async function getUserInfo(rawHandle) {
    const handle = parseSingleHandle(rawHandle);
    try {
      const users = await request('user.info', { handles: handle });
      const user = Array.isArray(users) ? users[0] : null;
      if (!user) throw notFound('الـ handle ده مش موجود على Codeforces');
      return user;
    } catch (error) {
      if (error instanceof CfUpstreamError && error.kind === 'missing-handle') {
        throw notFound('الـ handle ده مش موجود على Codeforces');
      }
      throw error;
    }
  }

  async function getAccountDna({ handle: rawHandle, db }) {
    const handle = parseSingleHandle(rawHandle);
    const userInfo = await getUserInfo(handle);
    if (gapMs > 0) await sleepImpl(gapMs);
    const canonicalHandle = userInfo.handle || handle;
    const submissions = await request('user.status', {
      handle: canonicalHandle,
      from: 1,
      count: 250,
    });
    if (gapMs > 0) await sleepImpl(gapMs);
    let ratingHistory = [];
    try {
      const rows = await request('user.rating', { handle: canonicalHandle });
      if (Array.isArray(rows)) ratingHistory = rows;
    } catch (error) {
      if (error?.status === 429 || error?.status >= 500) throw error;
    }
    const bankProblems = await loadPublishedBank(db);
    return analyzeCfDna({
      userInfo,
      ratingHistory,
      submissions: Array.isArray(submissions) ? submissions : [],
      bankProblems,
    });
  }

  async function runAuthenticatedStudio({
    apiKey,
    apiSecret,
    action,
    contestId,
    handles,
    query,
  }) {
    const cleanAction = String(action ?? '').trim();
    if (!['friends', 'gym_contests', 'private_contest'].includes(cleanAction)) {
      throw badRequest('اختر عملية صالحة في ستوديو Codeforces API');
    }

    if (cleanAction === 'friends') {
      const onlineSigned = signCfApiRequest('user.friends', { onlyOnline: 'true' }, { apiKey, apiSecret });
      const online = await fetchCfJson(onlineSigned.url);
      if (gapMs > 0) await sleepImpl(gapMs);
      const allSigned = signCfApiRequest('user.friends', { onlyOnline: 'false' }, { apiKey, apiSecret });
      const all = await fetchCfJson(allSigned.url);
      const onlineList = Array.isArray(online) ? online : [];
      const allList = Array.isArray(all) ? all : [];
      return {
        action: 'friends',
        online: onlineList,
        all: allList.slice(0, 200),
        onlineCount: onlineList.length,
        total: allList.length,
      };
    }

    if (cleanAction === 'gym_contests') {
      const signed = signCfApiRequest('contest.list', { gym: 'true' }, { apiKey, apiSecret });
      const rawContests = await fetchCfJson(signed.url);
      const needle = String(query ?? '').trim().toLowerCase();
      const filtered = (Array.isArray(rawContests) ? rawContests : [])
        .filter((c) => !needle
          || String(c?.name ?? '').toLowerCase().includes(needle)
          || String(c?.id ?? '').includes(needle))
        .sort((a, b) => Number(b?.id || 0) - Number(a?.id || 0));
      return {
        action: 'gym_contests',
        totalMatching: filtered.length,
        contests: filtered.slice(0, 40).map((c) => ({
          id: Number(c.id),
          name: String(c.name || `Gym #${c.id}`),
          type: String(c.type || 'ICPC'),
          phase: String(c.phase || 'FINISHED'),
          durationSeconds: Number(c.durationSeconds) || 0,
          startTimeSeconds: Number(c.startTimeSeconds) || null,
          kind: c.kind ? String(c.kind) : null,
          difficulty: Number.isFinite(Number(c.difficulty)) ? Number(c.difficulty) : null,
        })),
      };
    }

    const cleanId = parseContestId(contestId);
    const hasHandles = String(handles ?? '').trim().length > 0;
    const handleList = hasHandles ? parseHandlesParam(handles) : [];

    const standingsSigned = signCfApiRequest(
      'contest.standings',
      { contestId: cleanId, from: 1, count: 5, showUnofficial: 'true' },
      { apiKey, apiSecret },
    );
    let standings;
    try {
      standings = await fetchCfJson(standingsSigned.url);
    } catch (error) {
      if (error instanceof CfUpstreamError && error.kind === 'contest-not-found') {
        throw notFound('مسابقة Codeforces مش موجودة أو الحساب مالوش صلاحية ليها');
      }
      throw error;
    }

    if (gapMs > 0) await sleepImpl(gapMs);
    const statusParams = { contestId: cleanId, from: 1, count: 200 };
    if (handleList.length === 1) statusParams.handle = handleList[0];
    const statusSigned = signCfApiRequest('contest.status', statusParams, { apiKey, apiSecret });
    let rawSubmissions;
    try {
      rawSubmissions = await fetchCfJson(statusSigned.url);
    } catch (error) {
      if (error instanceof CfUpstreamError && error.kind === 'contest-not-found') {
        throw notFound('مسابقة Codeforces مش موجودة أو الحساب مالوش صلاحية ليها');
      }
      throw error;
    }

    const wantedSet = new Set(handleList.map((h) => h.toLowerCase()));
    const normalizedSubs = (Array.isArray(rawSubmissions) ? rawSubmissions : [])
      .map((s) => {
        const subHandle = s?.author?.members?.[0]?.handle ?? null;
        return {
          id: Number(s.id),
          handle: subHandle,
          members: (s?.author?.members ?? []).map((m) => m.handle).filter(Boolean),
          creationTimeSeconds: Number(s.creationTimeSeconds) || 0,
          relativeTimeSeconds: Number(s.relativeTimeSeconds) || 0,
          verdict: String(s.verdict || 'TESTING'),
          problem: {
            contestId: Number(s?.problem?.contestId ?? cleanId),
            index: String(s?.problem?.index ?? ''),
            name: String(s?.problem?.name ?? ''),
            rating: Number.isFinite(Number(s?.problem?.rating)) ? Number(s.problem.rating) : null,
            tags: Array.isArray(s?.problem?.tags) ? s.problem.tags : [],
          },
        };
      })
      .filter((s) => {
        if (wantedSet.size === 0) return true;
        return s.members.some((m) => wantedSet.has(String(m).toLowerCase()));
      });

    const contest = standings?.contest ?? {
      id: Number(cleanId),
      name: `Contest #${cleanId}`,
      type: 'ICPC',
      phase: 'FINISHED',
      startTimeSeconds: null,
      durationSeconds: 18000,
    };
    const problems = (Array.isArray(standings?.problems) ? standings.problems : [])
      .map((p) => ({
        contestId: Number(p.contestId ?? cleanId),
        index: String(p.index ?? ''),
        name: String(p.name ?? ''),
        rating: Number.isFinite(Number(p.rating)) ? Number(p.rating) : null,
        tags: Array.isArray(p.tags) ? p.tags : [],
      }));

    return {
      action: 'private_contest',
      contest: {
        id: Number(contest.id ?? cleanId),
        name: String(contest.name || `Contest #${cleanId}`),
        type: String(contest.type || 'ICPC'),
        phase: String(contest.phase || 'FINISHED'),
        startTimeSeconds: Number(contest.startTimeSeconds) || null,
        durationSeconds: Number(contest.durationSeconds) || 18000,
      },
      problems,
      submissions: normalizedSubs.slice(0, 120),
      totalSubmissions: normalizedSubs.length,
      acceptedCount: normalizedSubs.filter((s) => s.verdict === 'OK').length,
    };
  }

  return {
    getPostMortem,
    getTeamRadar,
    getUserInfo,
    getAccountDna,
    runAuthenticatedStudio,
  };
}
