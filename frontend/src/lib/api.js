/**
 * عميل الـ API — كل اتصال بالباك إند بيمر من هنا.
 *
 *   • العنوان من متغير بيئة: VITE_API_URL (مفيش أي مفتاح مكتوب في الكود).
 *   • التوكن بيتقرأ من الجلسة وبيتبعت في Authorization: Bearer.
 *   • 401 مرة واحدة بتحاول تجديد الجلسة بـ refresh_token، وبعدها بتخرج.
 *   • أي فشل شبكة أو سيرفر واقع = ApiUnavailable، والصفحات بتفهمها على إنها
 *     "الـ API مش متاح" وبتحوّل لوضع الديمو بدل ما تعرض شاشة فاضية.
 */

import {
  getAccessToken,
  getRefreshToken,
  saveSession,
  clearSession,
  getSession,
  isRememberedSession,
} from './session.js';

const ENV = import.meta.env ?? {};

const FALLBACK_BASE = 'http://localhost:8787';

// عنوان الـ API جاي من متغير بيئة وقت البناء. لو المتغير مش موجود (زي النشرة
// على Vercel من غير env vars) بنستخدم العنوان المحلي للتطوير بس، وعمرنا ما
// بنعرضه للمستخدم — الواجهة بتقول كلام عام بدل ما توري localhost.
export function apiTarget(env = ENV) {
  const raw = typeof env.VITE_API_URL === 'string' ? env.VITE_API_URL.trim() : '';
  const configured = raw !== '';
  const base = String(configured ? raw : FALLBACK_BASE).replace(/\/+$/, '');
  let host = '';
  if (configured) {
    try {
      host = new URL(base).host || base;
    } catch {
      host = base;
    }
  }
  return { configured, base, host };
}

const API_TARGET = apiTarget();

export const API_BASE = API_TARGET.base;
export const API_CONFIGURED = API_TARGET.configured;

// في نشر الإنتاج من غير VITE_API_URL كل النداءات هتروح لـ localhost وتفشل
// بصمت من منظور الزائر — بنحذّر في الكونسول بدل ما نسكت.
if (import.meta.env?.PROD && !API_TARGET.configured) {
  console.warn(
    '[icpc-hub] VITE_API_URL is not set for this build — API calls fall back to http://localhost:8787. Set VITE_API_URL in the deployment environment.',
  );
}
export const API_HOST = API_TARGET.host;

const DEFAULT_TIMEOUT_MS = 15000;

export class ApiError extends Error {
  constructor(message, { status = 0, code = 'error', details = null } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

/** الـ API نفسه مش متاح (شبكة، مهلة، أو السيرفر واقع). */
export class ApiUnavailable extends Error {
  constructor(message = 'الـ API مش متاح دلوقتي') {
    super(message);
    this.name = 'ApiUnavailable';
  }
}

function timeoutSignal(ms) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  return { signal: controller.signal, done: () => clearTimeout(timer) };
}

async function parseBody(res) {
  if (res.status === 204) return null;
  const text = await res.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return { raw: text };
  }
}

async function once(path, { method = 'GET', body, auth = true, token, timeout = DEFAULT_TIMEOUT_MS }) {
  const headers = { 'content-type': 'application/json' };
  if (token) {
    headers.authorization = `Bearer ${token}`;
  } else if (auth) {
    const stored = getAccessToken();
    if (stored) headers.authorization = `Bearer ${stored}`;
  }

  const { signal, done } = timeoutSignal(timeout);
  let res;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal,
    });
  } catch (err) {
    // AbortError أو فشل شبكة — الحالتين معناهم إن الـ API مش في المتناول
    throw new ApiUnavailable(
      err?.name === 'AbortError' ? 'الـ API اتأخر في الرد' : 'مش قادر أوصل للـ API',
    );
  } finally {
    done();
  }

  const payload = await parseBody(res);

  // 200 بجسم مش JSON = الرد مش من الـ API (صفحة HTML من بوابة/بروكسي، أو
  // كاش قديم). قبل كده كان الجسم ده بيرجع للصفحة كـ {raw: '...'} فالصفحة
  // بتفكّكه كأنه بيانات وتقع أو تعرض أصفار كاذبة. الأصح: «السيرفر مش متاح».
  if (res.ok && payload && typeof payload === 'object' && typeof payload.raw === 'string' && payload.raw.trim()) {
    throw new ApiUnavailable('الـ API رجّع رد مش JSON');
  }

  if (!res.ok) {
    const error = payload?.error ?? {};
    // 502/503/504 = البوابة مش لاقية السيرفر: ده "مش متاح" مش خطأ في الطلب
    if ([502, 503, 504].includes(res.status)) {
      throw new ApiUnavailable(error.message || 'السيرفر مش متاح دلوقتي');
    }
    throw new ApiError(error.message || `الطلب فشل (${res.status})`, {
      status: res.status,
      code: error.code || 'error',
      details: error.details ?? null,
    });
  }

  return payload;
}

let refreshing = null;

async function refreshSession(failedAccessToken = null) {
  const latest = getSession();
  if (latest?.access_token && failedAccessToken && latest.access_token !== failedAccessToken) {
    return latest;
  }

  const refreshToken = latest?.refresh_token ?? getRefreshToken();
  if (!refreshToken) throw new ApiError('محتاج تسجيل دخول', { status: 401, code: 'unauthorized' });

  if (!refreshing) {
    refreshing = (async () => {
      const remember = isRememberedSession();
      const data = await once('/api/auth/refresh', {
        method: 'POST',
        body: { refresh_token: refreshToken },
        auth: false,
      });
      const current = getSession() ?? {};
      const next = { ...current, ...data.session };
      saveSession(next, { remember });
      return next;
    })().finally(() => {
      refreshing = null;
    });
  }
  return refreshing;
}

/**
 * request: الطبقة اللي كل النداءات بتستعملها.
 * لو رجع 401 بنجدد الجلسة مرة واحدة ونعيد الطلب، ومن غير مسح الجلسة في أعطال الشبكة المؤقتة.
 */
// انتهاء الجلسة النهائي (التجديد فشل بـ 401/403): بنبلّغ التطبيق مرة واحدة عشان
// يحوّل لصفحة الدخول برسالة واضحة بدل ما الصفحات تعرض أخطاء توكن مبهمة.
function notifySessionExpired(hadSession) {
  if (!hadSession) return;
  try {
    window.dispatchEvent(new CustomEvent('icpc:session-expired'));
  } catch {
    /* ignore */
  }
}

export async function request(path, options = {}) {
  if (options.auth !== false && !options.token) {
    const current = getSession();
    if (
      current?.refresh_token &&
      Number.isFinite(current?.expires_at) &&
      current.expires_at * 1000 - Date.now() < 5 * 60 * 1000
    ) {
      try {
        await refreshSession(current.access_token);
      } catch (refreshErr) {
        if (refreshErr instanceof ApiError && (refreshErr.status === 401 || refreshErr.status === 403)) {
          const hadSession = Boolean(getRefreshToken() || getAccessToken());
          clearSession();
          notifySessionExpired(hadSession);
          throw refreshErr;
        }
      }
    }
  }

  const sentToken = options.token ?? getAccessToken();
  try {
    return await once(path, options);
  } catch (err) {
    if (err instanceof ApiError && err.status === 401 && options.auth !== false && !options.token) {
      const refreshToken = getRefreshToken();
      if (refreshToken) {
        try {
          await refreshSession(sentToken);
          return await once(path, options);
        } catch (refreshErr) {
          if (refreshErr instanceof ApiError && (refreshErr.status === 401 || refreshErr.status === 403)) {
            const hadSession = Boolean(getRefreshToken() || getAccessToken());
            clearSession();
            notifySessionExpired(hadSession);
          }
          throw refreshErr instanceof ApiUnavailable ? refreshErr : err;
        }
      }
      const hadSession = Boolean(getRefreshToken() || getAccessToken());
      clearSession();
      notifySessionExpired(hadSession);
    }
    throw err;
  }
}

export const api = {
  get: (path, options) => request(path, { ...options, method: 'GET' }),
  post: (path, body, options) => request(path, { ...options, method: 'POST', body }),
  patch: (path, body, options) => request(path, { ...options, method: 'PATCH', body }),
  put: (path, body, options) => request(path, { ...options, method: 'PUT', body }),
  del: (path, options) => request(path, { ...options, method: 'DELETE' }),
};
