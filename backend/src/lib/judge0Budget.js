import { createCallBudget } from '../judge/policy.js';
import * as durable from './durableStore.js';

/**
 * ميزانية Judge0 مشتركة بين كل نسخ serverless.
 * rate_limit_hit بيعمل INSERT ... ON CONFLICT ذري، فطلبين متزامنين مينفعش
 * ياخدوا نفس آخر مكان في الميزانية. لو قاعدة البيانات غير متاحة بننزل لعدّاد
 * الذاكرة الحالي (fail open) من غير ما نوقف التصحيح.
 */
export function createDurableJudge0Budget({
  maxCalls = 600,
  windowMs = 60 * 60 * 1000,
  bucket = 'judge0-budget',
  key = 'global',
  durableEnabled = durable.durableLimitsEnabled,
  hitImpl = durable.hit,
  peekImpl = durable.peek,
  fallback = createCallBudget({ maxCalls, windowMs }),
} = {}) {
  return {
    limit: maxCalls,
    windowMs,

    async tryConsume() {
      if (!durableEnabled()) return fallback.tryConsume();
      const result = await hitImpl(bucket, key, windowMs);
      if (!result) return fallback.tryConsume();
      return Number(result.hits) <= maxCalls;
    },

    async remaining() {
      if (!durableEnabled()) return fallback.remaining();
      const hits = await peekImpl(bucket, key, windowMs);
      if (hits === null || hits === undefined) return fallback.remaining();
      return Math.max(0, maxCalls - Number(hits));
    },

    reset() {
      fallback.reset();
    },
  };
}
