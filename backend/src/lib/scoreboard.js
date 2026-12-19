/**
 * حساب الـ scoreboard بنمط ICPC — دالة نقية (بدون أي I/O) عشان تتختبر لوحدها.
 *
 * القواعد:
 *   • المسألة تتحسب "محلولة" لو فيه تسليم accepted.
 *   • وقت المسألة = دقايق من بداية المسابقة لأول قبول.
 *   • كل محاولة غلط قبل القبول = +20 دقيقة عقوبة.
 *   • الـ freeze: أثناء المسابقة، أي تسليم بعد (النهاية - freeze_minutes) مايظهرش
 *     في الترتيب — بيظهر للأدمن بس. بعد ما المسابقة تخلص، كله بيظهر.
 *   • الترتيب: عدد المسائل المحلولة تنازليًا، وبعدها العقوبة تصاعديًا.
 */
/**
 * آخر لحظة مسموح تظهر في الترتيب أو في الـ feed.
 *
 * الـ freeze: آخر `freeze_minutes` من المسابقة نتايجها مخفية عن غير الأدمن
 * لحد ما المسابقة تخلص. الدالة دي هي المرجع الوحيد — الـ scoreboard والـ feed
 * بيسألوها، عشان مايحصلش تعارض (الـ feed كان بيوري كل حاجة أثناء الـ freeze).
 */
export function freezeCutoff({ contest, isAdmin = false, now = new Date() }) {
  const end = new Date(contest.end_time).getTime();
  const freezeAt = end - (contest.freeze_minutes ?? 0) * 60 * 1000;
  const contestEnded = new Date(now).getTime() >= end;
  return isAdmin || contestEnded ? Number.POSITIVE_INFINITY : freezeAt;
}

/**
 * هل نافذة التجميد شغالة دلوقتي؟
 *
 * الـ freeze بيبدأ في آخر freeze_minutes من المسابقة، مش من أول ثانية فيها.
 */
export function freezeActive({ contest, now = new Date() }) {
  const freezeMinutes = contest.freeze_minutes ?? 0;
  if (freezeMinutes <= 0) return false;
  const end = new Date(contest.end_time).getTime();
  const nowMs = new Date(now).getTime();
  return nowMs >= end - freezeMinutes * 60 * 1000 && nowMs < end;
}

/**
 * لحظة بداية التجميد (النهاية − freeze_minutes) كـ Date، أو null
 * لو المسابقة من غير تجميد. التسليمات اللي عند اللحظة دي أو بعدها
 * بتتحسب «مجمّدة» أثناء النافذة.
 */
export function contestFreezeAt(contest) {
  const freezeMinutes = Number(contest?.freeze_minutes ?? 0);
  if (!(freezeMinutes > 0)) return null;
  const end = new Date(contest.end_time).getTime();
  if (!Number.isFinite(end)) return null;
  return new Date(end - freezeMinutes * 60 * 1000);
}

export function computeScoreboard({
  contest,
  problems,
  teams,
  members,
  submissions,
  // المستخدمين اللي سلّموا من غير فريق. من غيرهم الصفوف بتطلع فاضية تمامًا
  // لأي مسابقة سلّم فيها أفراد (وده اللي بيحصل في الديمو).
  users = [],
  isAdmin = false,
  now = new Date(),
}) {
  const start = new Date(contest.start_time).getTime();
  const cutoff = freezeCutoff({ contest, isAdmin, now });

  const userTeam = new Map();
  for (const m of members) userTeam.set(m.user_id, m.team_id);

  // «أصغر من» مش «أصغر من أو يساوي»: تسليم في لحظة التجميد بالظبط
  // (created_at == freezeAt) بيتحسب مجمّد، مش ظاهر — الترتيب المعروض
  // بييجي من التسليمات اللي قبل اللحظة دي بصرامة.
  const visible = submissions
    .filter((s) => new Date(s.created_at).getTime() < cutoff)
    .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());

  const perTeam = new Map();
  for (const team of teams) {
    perTeam.set(team.id, {
      key: team.id,
      team_id: team.id,
      team: team.name,
      university: team.university,
      solo: false,
      solved: 0,
      penalty: 0,
      cells: {},
    });
  }

  // الأفراد (من غير فريق) بياخدوا صف باسمهم — وإلا مسابقة كلها أفراد تطلع
  // scoreboard فاضي رغم إن فيه تسليمات.
  const userById = new Map(users.map((u) => [u.id, u]));
  const soloKey = (userId) => `solo:${userId}`;
  for (const sub of visible) {
    if (userTeam.has(sub.user_id)) continue;
    const key = soloKey(sub.user_id);
    if (perTeam.has(key)) continue;
    const user = userById.get(sub.user_id);
    perTeam.set(key, {
      key,
      team_id: null,
      team: user?.name || (user?.handle ? `@${user.handle}` : 'مشارك فردي'),
      university: null,
      solo: true,
      solved: 0,
      penalty: 0,
      cells: {},
    });
  }

  for (const sub of visible) {
    const teamId = userTeam.get(sub.user_id) ?? soloKey(sub.user_id);
    if (!perTeam.has(teamId)) continue;
    const row = perTeam.get(teamId);
    const cell = row.cells[sub.problem_id] ?? { status: 'tried', attempts: 0 };
    if (cell.status === 'solved') continue; // بعد القبول مفيش محاولات بتتحسب

    if (sub.verdict === 'accepted') {
      const minutes = Math.max(0, Math.round((new Date(sub.created_at).getTime() - start) / 60000));
      row.cells[sub.problem_id] = { status: 'solved', attempts: cell.attempts + 1, time: minutes };
      row.solved += 1;
      row.penalty += minutes + 20 * cell.attempts;
    } else if (sub.verdict !== 'pending' && sub.verdict !== 'internal_error') {
      row.cells[sub.problem_id] = { status: 'tried', attempts: cell.attempts + 1 };
    }
  }

  // خلايا التجميد المعلّقة: تسليمات من لحظة التجميد فصاعدًا على
  // مسائل لسه محلولتش بتظهر «? (N)» من غير ما الحكم يبان. العدّ
  // بيقف عند أول قبول مجمّد (اللي بعده الترتيب بيتجاهله أصلًا بعد
  // الحسم)، والتسليمات pending/internal_error مالهاش عدّ — زي ما
  // الترتيب بيتجاهلها فوق.
  const frozenCounts = new Map(); // participantKey -> Map(problem_id -> { count, done })
  if (Number.isFinite(cutoff) && (contest.freeze_minutes ?? 0) > 0) {
    const frozenSubs = submissions
      .filter((s) => {
        if (s.verdict === 'pending' || s.verdict === 'internal_error') return false;
        const t = new Date(s.created_at).getTime();
        return Number.isFinite(t) && t >= cutoff;
      })
      .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
    for (const sub of frozenSubs) {
      const key = userTeam.get(sub.user_id) ?? soloKey(sub.user_id);
      if (!frozenCounts.has(key)) frozenCounts.set(key, new Map());
      const cells = frozenCounts.get(key);
      const entry = cells.get(sub.problem_id) ?? { count: 0, done: false };
      if (entry.done) continue;
      entry.count += 1;
      if (sub.verdict === 'accepted') entry.done = true;
      cells.set(sub.problem_id, entry);
    }
  }

  const rows = [...perTeam.values()].sort((a, b) => b.solved - a.solved || a.penalty - b.penalty);
  return rows.map((row, index) => ({
    rank: index + 1,
    ...row,
    cells: Object.fromEntries(
      problems.map((p) => {
        const cell = row.cells[p.problem_id] ?? { status: 'untried', attempts: 0 };
        const frozenAttempts = cell.status === 'solved'
          ? 0
          : frozenCounts.get(row.key)?.get(p.problem_id)?.count ?? 0;
        return [p.code, frozenAttempts > 0 ? { ...cell, frozen: true, frozenAttempts } : cell];
      }),
    ),
  }));
}

/** تنسيق الدقايق لشكل 01:23 زي الواجهة */
export function formatMinutes(minutes) {
  if (minutes === null || minutes === undefined) return null;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}
