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
import { judgeStatus } from '../judge/worker.js';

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
  try {
    const { error } = await db.from('problems').select('id', { head: true, count: 'exact' }).limit(1);
    dbOk = !error;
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
    judge,
    uptime_s: Math.round(process.uptime()),
    latency_ms: Date.now() - started,
    time: new Date().toISOString(),
  });
});
