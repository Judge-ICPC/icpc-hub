/**
 * هوك تحميل البيانات: بينادي الـ API وبيرجّع:
 *   data    → الشكل اللي الصفحة بتعرضه
 *   source  → 'api' بعد أول تحميل ناجح
 *   error   → آخر خطأ (لو فيه) عشان الصفحة تقدر تقول السبب
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { setDataSource } from './mode.js';
import { shouldPollNow } from './polling.js';
import { createLatestGuard } from './latestRequest.js';

export function useResource(load, { deps = [], enabled = true, pollMs = 0 } = {}) {
  const [state, setState] = useState({
    data: null,
    source: 'loading',
    loading: true,
    error: null,
  });

  const loadRef = useRef(load);
  loadRef.current = load;
  const mounted = useRef(true);
  // لو الـdeps اتغيّرت قبل ما الرد القديم يوصل، الرد القديم مايكتبش فوق الجديد.
  const latest = useRef(null);
  if (!latest.current) latest.current = createLatestGuard();

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const run = useCallback(async ({ silent = false } = {}) => {
    const token = latest.current.begin();
    if (!silent) setState((prev) => ({ ...prev, loading: prev.data == null }));
    try {
      const data = await loadRef.current();
      if (!mounted.current || !latest.current.isCurrent(token)) return;
      setState({ data, source: 'api', loading: false, error: null });
      setDataSource('api');
    } catch (error) {
      if (!mounted.current || !latest.current.isCurrent(token)) return;
      setState((prev) => ({ data: prev.data, source: 'api', loading: false, error }));
    }
  }, []);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const stableRun = useCallback(() => run(), [run]);

  useEffect(() => {
    if (!enabled) return undefined;
    run();
    return undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, ...deps]);

  useEffect(() => {
    if (!pollMs || !enabled) return undefined;
    // التحديث التلقائي بيقف والتاب في الخلفية (شوف lib/polling.js)، وبيرجع
    // يحدّث مرة واحدة أول ما الطالب يرجّع التاب — من غير ما يشوف بيانات قديمة.
    const timer = setInterval(() => {
      if (shouldPollNow()) run({ silent: true });
    }, pollMs);
    const onVisible = () => {
      if (shouldPollNow()) run({ silent: true });
    };
    const doc = typeof document === 'undefined' ? null : document;
    doc?.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(timer);
      doc?.removeEventListener('visibilitychange', onVisible);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pollMs, enabled, ...deps]);

  return { ...state, reload: stableRun };
}

/** حالة تسجيل الدخول: توكن موجود؟ ولا إحنا في وضع الديمو؟ */
export function useAuthState() {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const onChange = () => setTick((v) => v + 1);
    window.addEventListener('icpc:session', onChange);
    return () => window.removeEventListener('icpc:session', onChange);
  }, []);
  return tick;
}

/** polling قصير لانتظار نتيجة الـ judge */
export async function pollUntil(fn, { intervalMs = 1000, timeoutMs = 90000, shouldStop = () => false } = {}) {
  const startedAt = Date.now();
  // eslint-disable-next-line no-constant-condition
  while (true) {
    const value = await fn();
    if (shouldStop(value)) return value;
    if (Date.now() - startedAt > timeoutMs) return value;
    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }
}
