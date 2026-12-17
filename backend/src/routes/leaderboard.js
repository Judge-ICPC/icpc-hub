/**
 * /api/leaderboard — ترتيب الطلاب على المنصة.
 *
 * محتاج تسجيل دخول عشان "ترتيبك" يبقى معروف. بيرجّع أرقام مجمّعة بس:
 * عدد المسائل المحلولة لكل طالب، مفيش أي كود ولا بيانات شخصية.
 *
 * حد معروف: بيقرأ التسليمات المقبولة بس (حد أقصى 5000 صف) — مناسب لحجم
 * الديمو، ولو المنصة كبرت يتحوّل لـ view أو materialized view في Postgres.
 */
import { Router } from 'express';
import { db } from '../lib/db.js';
import { requireAuth, optionalAuth } from '../lib/auth.js';
import { userLeaderboard, publicBoardRows, rankRows, filterBoardRows, BOARD_PERIODS, viewerRow } from '../lib/ranking.js';

export const leaderboardRouter = Router();

leaderboardRouter.get('/', requireAuth, async (req, res, next) => {
  try {
    const [{ data: submissions, error }, { count }] = await Promise.all([
      db
        .from('submissions')
        .select('user_id, problem_id, verdict')
        .eq('verdict', 'accepted')
        .limit(5000),
      db.from('users').select('id', { count: 'exact', head: true }),
    ]);
    if (error) throw error;

    res.json(userLeaderboard(submissions ?? [], { totalUsers: count ?? 0, userId: req.user.id }));
  } catch (err) {
    next(err);
  }
});

/**
 * /api/leaderboard/public — ترتيب عام من غير تسجيل دخول.
 *
 * المقياس مجموع نقاط المسائل المختلفة المحلولة (مش عدد التسليمات)، وكل مسألة
 * بتتحسب مرة واحدة. بيرجّع الاسم والـ handle بس — مفيش إيميل ولا أي بيانات
 * خاصة، والـ handle هو اللي بيتبني منه رابط البروفايل العام /u/<handle>.
 */
leaderboardRouter.get('/public', optionalAuth, async (req, res, next) => {
  try {
    const period = BOARD_PERIODS.includes(String(req.query.period)) ? String(req.query.period) : 'all';
    const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 100);
    // بحث بالاسم أو الـ handle — على كل الترتيب قبل القص (شوف filterBoardRows).
    const q = String(req.query.q ?? '').trim().slice(0, 60);

    const [{ data: accepted, error: subError }, { data: problems, error: probError }, { data: users, error: userError }] =
      await Promise.all([
        db
          .from('submissions')
          .select('user_id, problem_id, verdict, judged_at')
          .eq('verdict', 'accepted')
          .limit(20000),
        db.from('problems').select('id, points, difficulty').eq('is_published', true),
        db.from('users').select('id, handle, name'),
      ]);
    if (subError) throw subError;
    if (probError) throw probError;
    if (userError) throw userError;

    const rows = rankRows(
      publicBoardRows({
        accepted: accepted ?? [],
        problems: problems ?? [],
        users: users ?? [],
        period,
      }),
    );

    const matched = filterBoardRows(rows, q);

    res.json({
      period,
      q: q || null,
      total_ranked: rows.length,
      // صف المشاهد نفسه: بيفضل موجود حتى لو بره الصفحة المعروضة.
      me: viewerRow(rows, req.user?.id ?? null),
      matches: matched.length,
      updated_at: new Date().toISOString(),
      rows: matched.slice(0, limit),
    });
  } catch (err) {
    next(err);
  }
});
