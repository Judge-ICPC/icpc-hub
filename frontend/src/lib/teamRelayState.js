/**
 * قرارات واجهة 1-PC Relay النقية: مين ماسك الكيبورد، المحرر
 * مقفول على مين، وعدّاد الحيازة الحي. الـ panel بيستخدمها
 * وبيبثّ حالة القفل لصفحة الحل (عشان المحرر والتسليم يتقفلّوا).
 */

/** ثواني انقضت من holderSince لحد اللحظة (٠ لو التاريخ مش صالح). */
export function holderElapsedSeconds(session, nowMs = Date.now()) {
  const since = new Date(session?.holderSince ?? '').getTime();
  if (!Number.isFinite(since)) return 0;
  return Math.max(0, Math.floor((nowMs - since) / 1000));
}

/** m:ss أو h:mm:ss زي عدادات مسابقات تانية. */
export function formatHoldClock(totalSeconds) {
  const s = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const pad = (n) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(sec)}` : `${m}:${pad(sec)}`;
}

/**
 * حالة قفل المحرر من رد الجلسة:
 *  - locked: الجلسة شغالة وأنا مش الحامل → المحرر والتسليم مقفولين.
 *  - isHolder: أنا اللي ماسك الكيبورد.
 *  - requesterName: اللي طلب الكيبورد (عشان إشعار الحامل).
 */
export function relayLockInfo(payload, userId) {
  const session = payload?.session ?? null;
  const me = userId ?? payload?.currentUserId ?? null;
  const isHolder = Boolean(session && me && session.activeHolderUserId === me);
  const active = session?.status === 'active';
  const nameOf = (id) => payload?.members?.find((m) => m.userId === id)?.displayName ?? null;

  const requestedByUserId = active ? (session.requestedByUserId ?? null) : null;
  return {
    sessionStatus: session?.status ?? null,
    active,
    isHolder,
    locked: active && !isHolder,
    holderUserId: session?.activeHolderUserId ?? null,
    holderName: nameOf(session?.activeHolderUserId),
    requestedByMe: Boolean(requestedByUserId && requestedByUserId === me),
    requesterUserId: requestedByUserId,
    requesterName: nameOf(requestedByUserId),
  };
}

/** زمايل ينفع يتسلّم لهم الكيبورد (الفريق كله ما عدا الحامل الحالي). */
export function handoffTargets(payload) {
  const holder = payload?.session?.activeHolderUserId;
  return (payload?.members ?? []).filter((m) => m.userId !== holder);
}
