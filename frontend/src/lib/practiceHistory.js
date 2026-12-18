/**
 * سجل جولات المحاكاة.
 *
 * قبل كده الجولة كانت بتتمسح أول ما الطالب يبدأ واحدة جديدة، فمفيش أي أثر
 * لتطوره: عايز يعرف إذا كان بيحسن محلول/جزاء ولا واقف مكانه. السجل ده
 * بيفضل على جهازه (localStorage) — مفيش حساب ولا حالة على السيرفر.
 *
 * كل الدوال نقيّة عشان الاختبار يغطي التكرار والسقف والحسابات من غير متصفح.
 */

export const HISTORY_KEY = 'icpc.practiceHistory.v1';
// ٢٠ جولة كفاية إنه يشوف تطوره، ومش بيخلّي التخزين يتضخم.
export const HISTORY_MAX = 20;

export function normalizeHistory(list) {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  const out = [];
  for (const item of list) {
    if (!item || typeof item.id !== 'string' || seen.has(item.id)) continue;
    seen.add(item.id);
    out.push(item);
    if (out.length >= HISTORY_MAX) break;
  }
  return out;
}

export function readHistory(storage) {
  try {
    const raw = storage?.getItem(HISTORY_KEY);
    if (!raw) return [];
    return normalizeHistory(JSON.parse(raw));
  } catch {
    return [];
  }
}

export function writeHistory(storage, list) {
  try {
    storage?.setItem(HISTORY_KEY, JSON.stringify(normalizeHistory(list)));
    return true;
  } catch {
    return false;
  }
}

/**
 * تسجيل جولة خلصت. نفس الجولة بتتسجل مرة واحدة (بالـid) — الجولة بتتقفل من
 * مكانين (الطالب بيدوس «أنهِ» أو الوقت بيخلص)، ومش عايزين صفين لنفس الجولة.
 */
export function recordRound(list, round) {
  const current = normalizeHistory(list);
  if (!round || typeof round.id !== 'string') return current;
  const entry = {
    id: round.id,
    mode: round.mode === 'rehearsal' ? 'rehearsal' : 'custom',
    solved: Math.max(0, Math.floor(Number(round.solved) || 0)),
    total: Math.max(0, Math.floor(Number(round.total) || 0)),
    penalty: Math.max(0, Math.floor(Number(round.penalty) || 0)),
    startedAt: Number(round.startedAt) || 0,
    finishedAt: Number(round.finishedAt) || Date.now(),
  };
  if (current.some((item) => item.id === entry.id)) return current;
  return [entry, ...current].slice(0, HISTORY_MAX);
}

/** أحسن جولة: أعلى محلول، ولو التساوي أقل جزاء. */
export function bestRound(list) {
  const rounds = normalizeHistory(list);
  if (!rounds.length) return null;
  return rounds.reduce((best, round) => {
    if (round.solved !== best.solved) return round.solved > best.solved ? round : best;
    return round.penalty < best.penalty ? round : best;
  });
}

export function historySummary(list) {
  const rounds = normalizeHistory(list);
  if (!rounds.length) return { rounds: 0, best: null, averageSolved: 0 };
  const solved = rounds.reduce((sum, round) => sum + round.solved, 0);
  return {
    rounds: rounds.length,
    best: bestRound(rounds),
    averageSolved: Math.round((solved / rounds.length) * 10) / 10,
  };
}

/**
 * تاريخ الجولة بصيغة ثابتة (يوم/شهر + ساعة:دقيقة) — مش معتمد على لغة الجهاز،
 * ولا على توقيت الجهاز.
 *
 * باقي المنصة كلها بتحسب اليوم بساعة القاهرة (شوف CAIRO_TZ في adapters.js).
 * هنا كان الحساب بتوقيت جهاز الطالب، فطالب مسافر أو جهاز متظبّط على UTC كان
 * بيشوف جولة اتعملت ١٢:٣٠ بالليل بتوقيت القاهرة على إنها يوم اللي قبله —
 * يعني سجل الجولات ماكانش متوافق مع سلسلة الأيام ولا مع ساعة المسابقة.
 */
const roundDateFormat = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Africa/Cairo',
  day: '2-digit',
  month: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

export function formatRoundDate(ts) {
  const value = Number(ts);
  if (!Number.isFinite(value) || value <= 0) return '—';
  const parts = Object.fromEntries(
    roundDateFormat.formatToParts(new Date(value)).map((part) => [part.type, part.value]),
  );
  return `${parts.day}/${parts.month} ${parts.hour}:${parts.minute}`;
}

/**
 * سلسلة القيم لرسم صغير: من الأقدم للأحدث (الرسم بيمشي من الشمال لليمين)،
 * والقيم اللي مش رقم بتتحول صفر بدل ما الرسم يقع.
 */
export function historySeries(list, key = 'solved') {
  return normalizeHistory(list)
    .slice()
    .reverse()
    .map((round) => {
      const value = Number(round[key]);
      return Number.isFinite(value) && value > 0 ? value : 0;
    });
}
