/**
 * /healthz — بيتأكد إن السيرفر شغال، وإن الداتابيز والـ judge متاحين.
 *
 * الرد العام `{ok}` بس. تفاصيل الـ judge (backend، هل docker شغال، طول
 * الطابور) كانت مكشوفة لأي زائر، وده بيدّي المهاجم توقيت جاهز لهجوم تعطيل
 * الـ judge: يعرف إمتى الطابور فاضي وإمتى الـ docker واقع. التفاصيل بقت
 * خلف JUDGE_STATUS_TOKEN (header: x-judge-status-token).
 */
import { Router } from 'express';
import { timingSafeEqual } from 'node:crypto';
import { config } from '../config.js';
import { db } from '../lib/db.js';
import { durableStoreStatus } from '../lib/durableStore.js';
import { judgeStatus } from '../judge/worker.js';
import { withTimeout } from '../lib/upstreamTimeout.js';

const TIMED_OUT = Symbol('db-timeout');

export const healthRouter = Router();

function statusTokenOk(header) {
  const expected = config.JUDGE_STATUS_TOKEN;
  if (!expected) return false;
  const given = Buffer.from(String(header ?? ''));
  const want = Buffer.from(expected);
  if (given.length !== want.length) return false;
  return timingSafeEqual(given, want);
}

healthRouter.get('/', async (req, res) => {
  const started = Date.now();
  let dbOk = false;
  let dbTimedOut = false;
  try {
    // بمهلة قصيرة: فحص الصحة لازم يرد بسرعة حتى لو الداتابيز بطيت — وإلا
    // المراقبة بتشوف «الموقع واقع» وهي مش عارفة تفرّق بين بطء ووقوع.
    const ping = db.from('problems').select('id', { head: true, count: 'exact' }).limit(1);
    const result = await withTimeout(ping, config.HEALTH_DB_TIMEOUT_MS, () => TIMED_OUT);
    if (result === TIMED_OUT) {
      dbTimedOut = true;
      dbOk = false;
    } else {
      dbOk = !result?.error;
    }
  } catch {
    dbOk = false;
  }

  if (!statusTokenOk(req.get('x-judge-status-token'))) {
    return res.status(dbOk ? 200 : 503).json({ ok: dbOk });
  }

  let judge = null;
  try {
    judge = await judgeStatus();
  } catch {
    judge = null;
  }

  return res.status(dbOk ? 200 : 503).json({
    ok: dbOk,
    db: dbOk,
    db_timed_out: dbTimedOut,
    judge,
    // وين عدّادات حدود المعدل وقفل الدخول بتتخزن فعلًا: db = مشتركة بين كل
    // النسخ، memory = كل نسخة لوحدها (أضعف). لو mode=db وlast_error_at موجود
    // يبقى الـRPC بيفشل والتطبيق شغال على الاحتياطي في الذاكرة.
    limits: durableStoreStatus(),
    uptime_s: Math.round(process.uptime()),
    latency_ms: Date.now() - started,
    time: new Date().toISOString(),
  });
});
