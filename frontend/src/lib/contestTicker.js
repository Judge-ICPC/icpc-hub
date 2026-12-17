/**
 * مؤقت المسابقة في الشريط العلوي.
 *
 * المسابقة الجارية هي أهم معلومة وقتية في المنصة، ودلوقتي الطالب لازم يفتح
 * صفحة المسابقات عشان يعرف فاضل كام — أو ينسى إن فيه مسابقة شغالة وهو بيحل.
 * الشريط بيقول الوقت المتبقي، وقبل البداية بيعدّ للمسابقة الجاية (لو قربت).
 *
 * الدالة نقيّة عشان الاختبار يغطي الحالات: مسابقتين شغالين في نفس الوقت،
 * مسابقة جاية بعد يوم، وبيانات تواريخ بايظة.
 */

const DAY_MS = 24 * 60 * 60 * 1000;

function timeOf(value) {
  if (value === null || value === undefined || value === '') return null;
  const ms = new Date(value).getTime();
  return Number.isFinite(ms) ? ms : null;
}

export function contestTicker({ contests = [], now = Date.now(), upcomingWindowMs = DAY_MS } = {}) {
  const normalized = (contests ?? [])
    .filter(Boolean)
    .map((contest) => ({
      id: contest.slug ?? contest.id ?? null,
      title: contest.title ?? '',
      start: timeOf(contest.start_time ?? contest.starts_at),
      end: timeOf(contest.end_time ?? contest.ends_at),
    }))
    .filter((contest) => contest.id && contest.start !== null && contest.end !== null && contest.end > contest.start);

  // الجارية الأول — لو فيه أكتر من واحدة، اللي هتخلص الأول هي الأهم.
  const running = normalized
    .filter((contest) => contest.start <= now && now < contest.end)
    .sort((a, b) => a.end - b.end)[0];
  if (running) {
    return {
      state: 'running',
      id: running.id,
      title: running.title,
      secondsLeft: Math.max(0, Math.floor((running.end - now) / 1000)),
      at: running.end,
    };
  }

  // القادمة القريبة بس (خلال ٢٤ ساعة) — مؤقت لمسابقة بعد أسبوع بيبقى ضوضاء.
  const upcoming = normalized
    .filter((contest) => contest.start > now && contest.start - now <= upcomingWindowMs)
    .sort((a, b) => a.start - b.start)[0];
  if (upcoming) {
    return {
      state: 'upcoming',
      id: upcoming.id,
      title: upcoming.title,
      secondsLeft: Math.max(0, Math.floor((upcoming.start - now) / 1000)),
      at: upcoming.start,
    };
  }

  return null;
}

/** H:MM:SS للساعات الطويلة (مسابقة ٥ ساعات)، وMM:SS لو أقل من ساعة. */
export function tickerClock(totalSeconds) {
  const seconds = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const rest = seconds % 60;
  const pad = (n) => String(n).padStart(2, '0');
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(rest)}` : `${pad(minutes)}:${pad(rest)}`;
}

/** أقل من ١٠ دقايق على النهاية = تنبيه بصري. */
export function tickerIsLow(ticker, thresholdSeconds = 600) {
  return Boolean(ticker) && ticker.secondsLeft <= thresholdSeconds;
}
