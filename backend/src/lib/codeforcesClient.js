/**
 * عميل Codeforces API الرسمي — Wave 1.
 *
 * قواعد صارمة:
 *   • الـbase URL مقفول على https://codeforces.com/api/ (منع SSRF — أي
 *     محاولة تمرير base تاني بتترفض).
 *   • كل النداءات بتعدي على طابور متسلسل بحد أدنى للفاصل بين النداءات
 *     (2100ms افتراضيًا احترامًا لحد CF: طلب كل ثانيتين كحد أقصى)، وعمق
 *     طابور محدود — التجاوز بيرجع 503 cf_busy بدل ما يتراكم.
 *   • Fetch آمن: AbortSignal.timeout + سقف لحجم الرد (10MB) + تصنيف
 *     أخطاء موحّد (cf_handle_not_found / cf_rate_limited / cf_upstream_error).
 * المفتاح (لو موجود) بيتحط في X-Auth-Token من إعدادات السيرفر بس.
 */
import { badRequest } from './errors.js';

export const CF_API_BASE = 'https://codeforces.com/api/';
export const CF_HANDLE_RE = /^[a-zA-Z0-9_.-]{3,24}$/;

export class CfClientError extends Error {
  constructor(code, status, message) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

export function validateCfHandle(handle) {
  const h = String(handle ?? '').trim();
  if (!CF_HANDLE_RE.test(h)) {
    throw badRequest('الـ handle لازم يكون من 3 لـ 24 حرف إنجليزي أو رقم أو _ . -');
  }
  return h;
}

const cfNotFound = () => new CfClientError('cf_handle_not_found', 404, 'Codeforces handle مش موجود');
const cfRateLimited = () =>
  new CfClientError('cf_rate_limited', 429, 'Codeforces وقفت الطلبات مؤقتًا (rate limit) — استنى شوية وجرّب تاني');
const cfUpstream = (detail = '') =>
  new CfClientError('cf_upstream_error', 502, detail ? `مش قادر أوصل Codeforces: ${detail}` : 'Codeforces رد بشكل مش مفهوم');

async function readCappedBody(res, maxBytes) {
  if (res.body && typeof res.body.getReader === 'function') {
    const reader = res.body.getReader();
    const chunks = [];
    let total = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.length;
      if (total > maxBytes) {
        try { await reader.cancel(); } catch { /* ignore */ }
        throw cfUpstream('رد Codeforces أكبر من الحد المسموح');
      }
      chunks.push(value);
    }
    return Buffer.concat(chunks).toString('utf8');
  }
  const text = await res.text();
  if (Buffer.byteLength(text, 'utf8') > maxBytes) {
    throw cfUpstream('رد Codeforces أكبر من الحد المسموح');
  }
  return text;
}

export function createCodeforcesClient(options = {}) {
  const {
    fetchImpl = globalThis.fetch,
    minIntervalMs = 2100,
    maxQueue = 20,
    timeoutMs = 8000,
    maxBytes = 10 * 1024 * 1024,
    baseUrl = CF_API_BASE,
    now = () => Date.now(),
    sleep = (ms) => new Promise((r) => setTimeout(r, ms)),
    apiKey = '',
  } = options;

  if (baseUrl !== CF_API_BASE) {
    throw new Error(`Codeforces base URL is locked to ${CF_API_BASE}`);
  }
  if (typeof fetchImpl !== 'function') throw new Error('createCodeforcesClient needs a fetch implementation');

  let lastStartedAt = Number.NEGATIVE_INFINITY;
  let pending = 0;
  let queueTail = Promise.resolve();

  function enqueue(task) {
    if (pending >= maxQueue) {
      const err = new CfClientError('cf_busy', 503, 'Codeforces busy دلوقتي — الطابور ممتلئ، جرّب تاني بعد شوية');
      return Promise.reject(err);
    }
    pending += 1;
    const run = async () => {
      try {
        const waitMs = lastStartedAt + minIntervalMs - now();
        if (waitMs > 0) await sleep(waitMs);
        lastStartedAt = now();
        return await task();
      } finally {
        pending -= 1;
      }
    };
    const result = queueTail.then(run, run);
    queueTail = result.then(
      () => {},
      () => {},
    );
    return result;
  }

  async function request(method, params = {}) {
    return enqueue(async () => {
      const url = new URL(method, CF_API_BASE);
      for (const [k, v] of Object.entries(params)) {
        if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, String(v));
      }
      const headers = { accept: 'application/json' };
      if (apiKey) headers['X-Auth-Token'] = apiKey;

      let res;
      try {
        res = await fetchImpl(url.toString(), {
          headers,
          signal: AbortSignal.timeout(timeoutMs),
        });
      } catch (err) {
        if (err?.name === 'TimeoutError' || err?.name === 'AbortError') {
          throw cfUpstream('انتهى الوقت');
        }
        throw cfUpstream(String(err?.message ?? err).slice(0, 120));
      }

      let text;
      try {
        text = await readCappedBody(res, maxBytes);
      } catch (err) {
        if (err instanceof CfClientError) throw err;
        throw cfUpstream(String(err?.message ?? err).slice(0, 120));
      }

      let data;
      try {
        data = JSON.parse(text);
      } catch {
        throw cfUpstream('رد مش JSON');
      }

      const comment = String(data?.comment ?? '');
      if (res.status === 429 || (data?.status === 'FAILED' && /rate|limit|too many/i.test(comment))) {
        throw cfRateLimited();
      }
      if (data?.status === 'FAILED') {
        if (/handle[^\n]*(?:not found|does not exist)/i.test(comment)) throw cfNotFound();
        if (/user[^\n]*(?:not found|does not exist)/i.test(comment)) throw cfNotFound();
        throw cfUpstream(comment.slice(0, 160));
      }
      if (!res.ok) throw cfUpstream(`HTTP ${res.status}`);
      return data?.result ?? null;
    });
  }

  async function getUserInfo(handle) {
    const h = validateCfHandle(handle);
    const result = await request('user.info', { handles: h });
    const user = Array.isArray(result) ? result[0] : null;
    if (!user) throw cfNotFound();
    return user;
  }

  async function getUserStatus(handle, { from = 1, count = 200 } = {}) {
    const h = validateCfHandle(handle);
    const safeFrom = Math.max(1, Math.floor(Number(from) || 1));
    const safeCount = Math.min(10000, Math.max(1, Math.floor(Number(count) || 200)));
    const result = await request('user.status', { handles: h, from: safeFrom, count: safeCount });
    return Array.isArray(result) ? result : [];
  }

  async function getUserRating(handle) {
    const h = validateCfHandle(handle);
    const result = await request('user.rating', { handles: h });
    return Array.isArray(result) ? result : [];
  }

  async function getContestStandings(contestId, { handles, from = 1, count = 50, showUnofficial = false } = {}) {
    const id = Number(contestId);
    if (!Number.isInteger(id) || id <= 0) throw badRequest('رقم مسابقة Codeforces مش سليم');
    const params = {
      contestId: id,
      from: Math.max(1, Math.floor(Number(from) || 1)),
      count: Math.min(10000, Math.max(1, Math.floor(Number(count) || 50))),
      showUnofficial: showUnofficial ? 'true' : 'false',
    };
    if (handles) {
      const list = (Array.isArray(handles) ? handles : String(handles).split(/[;,\s]+/))
        .map((x) => validateCfHandle(x))
        .filter(Boolean);
      if (list.length) params.handles = list.join(';');
    }
    return request('contest.standings', params);
  }

  return { getUserInfo, getUserStatus, getUserRating, getContestStandings };
}

export const codeforcesOfficialClient = createCodeforcesClient();
