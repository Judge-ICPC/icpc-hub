/**
 * منطق نقي لحالة كارت ربط Codeforces (Wave 1) — قابل للاختبار من غير DOM.
 * المزامنة على السيرفر بتتباعد 5 دقايق؛ العدّاد هنا بيعرض المتبقي بس،
 * والحسم النهائي دايمًا عند السيرفر (429 + retry_after_seconds).
 */
export const CF_SYNC_COOLDOWN_MS = 5 * 60 * 1000;

export function cooldownRemainingSeconds(lastSyncedAt, nowMs = Date.now(), cooldownMs = CF_SYNC_COOLDOWN_MS) {
  if (!lastSyncedAt) return 0;
  const remain = new Date(lastSyncedAt).getTime() + cooldownMs - nowMs;
  return remain > 0 ? Math.ceil(remain / 1000) : 0;
}

export function formatCountdown(ms) {
  const total = Math.max(0, Math.ceil(Number(ms || 0) / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

/** حالة العرض: مرتبط / تحدي شغال / تحدي انتهى / ما بدأش. */
export function cfViewState({ linked = false, pendingExpiresAt = null, nowMs = Date.now() } = {}) {
  if (linked) return 'linked';
  if (!pendingExpiresAt) return 'idle';
  return new Date(pendingExpiresAt).getTime() > nowMs ? 'pending' : 'expired';
}
