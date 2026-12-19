/**
 * المسابقات والـ scoreboard.
 * الـ scoreboard بيتحسب في السيرفر (service role) لأن الطالب مالوش صلاحية
 * يقرا تسليمات غيره — والـ RLS بتمنع ده عمدًا. النتيجة اللي بترجع للعميل
 * أرقام مجمّعة بس (عدد محلول + عقوبة + حالة كل مسألة)، مفيش أي كود.
 */
import { Router } from 'express';
import { db } from '../lib/db.js';
import { notFound } from '../lib/errors.js';
import { optionalAuth, requireAuth, isAdmin } from '../lib/auth.js';
import { computeScoreboard, formatMinutes, freezeActive, contestFreezeAt } from '../lib/scoreboard.js';
import { buildResolverPayload } from '../lib/contestResolver.js';
import { remember } from '../lib/microCache.js';
import { canAccessContest, onlyParticipatingTeams } from '../lib/contestAccess.js';
import { SEALED_MESSAGE, isContestSealed } from '../lib/contestSeal.js';

export const contestsRouter = Router();

contestsRouter.get('/', optionalAuth, async (req, res, next) => {
  try {
    let builder = db
      .from('contests')
      .select('id, slug, name, start_time, end_time, freeze_minutes, is_public')
      // مسابقات الفريق ليها صفحتها (/team-mode)، مش بتظهر في القايمة العامة.
      .is('team_id', null)
      .order('start_time', { ascending: false })
      .limit(50);
    // العامة للكل، والخاصة لصاحبها (المدرب) والأدمن — عشان صاحب المسابقة
    // الخاصة يشوفها في القايمة بدل ما تختفي عنه.
    if (!isAdmin(req.user) && req.user) builder = builder.or(`is_public.eq.true,created_by.eq.${req.user.id}`);
    else if (!isAdmin(req.user)) builder = builder.eq('is_public', true);

    const { data, error } = await builder;
    if (error) throw error;
    res.json({ items: data ?? [] });
  } catch (err) {
    next(err);
  }
});

async function loadContest(slug) {
  const { data: contest, error } = await db
    .from('contests')
    .select('id, slug, name, start_time, end_time, freeze_minutes, is_public, created_by, team_id')
    .eq('slug', slug)
    .maybeSingle();
  if (error) throw error;
  return contest;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * تحميل مسابقة بالـ id أو الـ slug — الـ Resolver بيتنادى بالاتنين
 * (الواجهة عندها الـ slug، والروابط القديمة عندها الـ id). استعلام
 * الـ id على قيمة مش UUID هيبعت خطأ Postgres، فمش بنجرّبه إلا لو
 * القيمة شكلها UUID فعلًا.
 */
async function loadContestByRef(ref) {
  const select = () =>
    db.from('contests').select('id, slug, name, start_time, end_time, freeze_minutes, is_public, created_by, team_id');
  if (UUID_RE.test(ref)) {
    const { data, error } = await select().eq('id', ref).maybeSingle();
    if (error) throw error;
    if (data) return data;
  }
  const { data, error } = await select().eq('slug', ref).maybeSingle();
  if (error) throw error;
  return data;
}

/**
 * هل فيه تسليمات مجمّدة أصلًا (من لحظة التجميد على مسائل محلولتش
 * قبلها)؟ ده اللي بيقرّر زرار «Launch ICPC Resolver» في المسابقات
 * اللي خلصت — من غيره الزرار هيظهر على كل مسابقة ليها freeze.
 */
function computeHasFrozenEvents({ contest, members, submissions }) {
  const freezeAt = contestFreezeAt(contest);
  if (!freezeAt) return false;
  const freezeMs = freezeAt.getTime();
  const teamOf = new Map((members ?? []).map((m) => [m.user_id, m.team_id]));
  const solvedBefore = new Set();
  const sorted = [...(submissions ?? [])].sort(
    (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
  );
  for (const s of sorted) {
    if (s.verdict === 'pending' || s.verdict === 'internal_error') continue;
    const t = new Date(s.created_at).getTime();
    if (!Number.isFinite(t)) continue;
    const key = teamOf.get(s.user_id) ?? `solo:${s.user_id}`;
    const id = `${key}|${s.problem_id}`;
    if (t < freezeMs) {
      if (s.verdict === 'accepted') solvedBefore.add(id);
    } else if (!solvedBefore.has(id)) {
      return true;
    }
  }
  return false;
}

contestsRouter.get('/:slug', optionalAuth, async (req, res, next) => {
  try {
    const contest = await loadContest(req.params.slug);
    if (!(await canAccessContest(db, req.user, contest))) throw notFound('المسابقة مش موجودة');

    const { data: links, error } = await db
      .from('contest_problems')
      .select('code, ordinal, problem:problems(id, slug, title, title_en, topic, difficulty, points)')
      .eq('contest_id', contest.id)
      .order('ordinal');
    if (error) throw error;

    let mine = [];
    if (req.user) {
      const { data } = await db
        .from('submissions')
        .select('id, problem_id, verdict, points, created_at')
        .eq('contest_id', contest.id)
        .eq('user_id', req.user.id)
        .order('created_at', { ascending: false });
      mine = data ?? [];
    }

    // مسابقة لسه مابدأتش: صفحة المسابقة بتفتح، لكن قايمة المسائل ما بتخرجش
    // لحد غير الأدمن — وده المسار المجهول اللي كان بيسرّب المسائل قبل البداية.
    const sealed = isContestSealed(contest) && !isAdmin(req.user);

    // team_id معرّف داخلي للفريق، ومش محتاج يطلع في رد المسابقة — الأعضاء
    // بيعرفوا فريقهم من /api/teams، والـ id نفسه مالوش لازمة هنا.
    const { team_id: _teamId, ...contestView } = contest;

    res.json({
      contest: contestView,
      problems: sealed ? [] : (links ?? []).map((l) => ({ code: l.code, ...l.problem })),
      my_submissions: sealed ? [] : mine,
      sealed,
      sealed_message: sealed ? SEALED_MESSAGE : null,
    });
  } catch (err) {
    next(err);
  }
});

// الترتيب لمسابقة عامة متاح للزوار كمان (بيانات مجمّعة بس، زي الترتيب العام)،
// والمسابقة الخاصة بتفضل مقفولة: canAccessContest بيرفض الزائر عليها بـ 404.
contestsRouter.get('/:slug/scoreboard', optionalAuth, async (req, res, next) => {
  try {
    const contest = await loadContest(req.params.slug);
    if (!(await canAccessContest(db, req.user, contest))) throw notFound('المسابقة مش موجودة');

    const viewerIsAdmin = isAdmin(req.user);
    const live = Date.now() < new Date(contest.end_time).getTime();
    // مين صف المستخدم؟ فريق لو معاه فريق، أو صفه الفردي (solo:<id>). الحساب
    // على السيرفر لأن صفوف الأفراد مفيهاش أي معرّف للعميل. الاستعلام هنا برّه
    // الكاش المشترك: الفريق بتاع المشاهد حاجة خاصة بكل مستخدم، والكاش بين
    // كل المسجلين. (كانت محسوبة جوّه دالة الكاش — الاسم مش موجود في النطاق
    // اللي تحت، فأي مستخدم مسجّل بياخد 500 "myTeamId is not defined".)
    const myTeamId = req.user
      ? (
          await db
            .from('team_members')
            .select('team_id')
            .eq('user_id', req.user.id)
            .limit(1)
            .maybeSingle()
        )?.data?.team_id ?? null
      : null;
    // كاش قصير + dedupe: كل الطلبات المتزامنة لنفس المسابقة ونفس نوع المشاهد
    // بتتحسب مرة واحدة بدل ٤٠ مرة. الصلاحية بتتفحص فوق قبل الكاش كل مرة.
    // نوع المشاهد في مفتاح الكاش: الزائر بياخد نسخة من غير team_id، فلازم
    // تبقى منفصلة عن نسخة المسجّل — وإلا الكاش يسرّب له المعرّفات.
    const viewerKind = viewerIsAdmin ? 'admin' : req.user ? 'team' : 'guest';
    const payload = await remember(`scoreboard:${contest.id}:${viewerKind}:${live ? 'live' : 'ended'}`, async () => {
      const [{ data: links }, { data: teams }, { data: members }, { data: submissions }] = await Promise.all([
        db
          .from('contest_problems')
          .select('code, problem_id')
          .eq('contest_id', contest.id)
          .order('ordinal'),
        db.from('teams').select('id, name, university'),
        db.from('team_members').select('team_id, user_id'),
        db
          .from('submissions')
          .select('user_id, problem_id, verdict, created_at')
          .eq('contest_id', contest.id),
      ]);

      // الفرق اللي عندها تسليم في المسابقة دي بس — مش كل فرق المنصة.
      const contestTeams = onlyParticipatingTeams({
        teams: teams ?? [],
        members: members ?? [],
        submissions: submissions ?? [],
      });

      // أسماء المشاركين الأفراد — صفوف الـ scoreboard بتحتاجهم.
      const memberIds = new Set((members ?? []).map((m) => m.user_id));
      const soloIds = [...new Set((submissions ?? []).map((s) => s.user_id))].filter((id) => !memberIds.has(id));
      const { data: soloUsers } = soloIds.length
        ? await db.from('users').select('id, name, handle').in('id', soloIds)
        : { data: [] };

      const rows = computeScoreboard({
        contest,
        problems: (links ?? []).map((l) => ({ code: l.code, problem_id: l.problem_id })),
        teams: contestTeams,
        members: members ?? [],
        submissions: submissions ?? [],
        users: soloUsers ?? [],
        isAdmin: viewerIsAdmin,
      });

      // تسليمات على مسائل المسابقة اتعملت من بنك المسائل (contest_id فاضي)
      // جوّه نافذة المسابقة. القرار: **مش** بتتحسب في الترتيب — بس بنقول
      // للزائر إن فيه تسليمات كده، عشان محدش يفتكر اللوحة فيها باج.
      const problemIds = (links ?? []).map((l) => l.problem_id);
      let unattributed = 0;
      if (problemIds.length) {
        const { count } = await db
          .from('submissions')
          .select('id', { head: true, count: 'exact' })
          .in('problem_id', problemIds)
          .is('contest_id', null)
          .gte('created_at', contest.start_time)
          .lte('created_at', contest.end_time);
        unattributed = count ?? 0;
      }

      return {
        contest: {
          id: contest.id, name: contest.name, start_time: contest.start_time,
          end_time: contest.end_time, freeze_minutes: contest.freeze_minutes ?? 0,
        },
        columns: (links ?? []).map((l) => l.code),
        unattributed,
        freeze_at: contestFreezeAt(contest)?.toISOString() ?? null,
        has_frozen_events: computeHasFrozenEvents({ contest, members: members ?? [], submissions: submissions ?? [] }),
        // الكاش مشترك بين كل المسجلين، فصف المستخدم (me) مايتحسبش هنا: بنسيب
        // team_id وkey في نسخة المسجّل، ونحسب me بعد الكاش لكل مستخدم لوحده.
        rows: rows.map((row) => {
          const cells = Object.fromEntries(
            Object.entries(row.cells).map(([code, cell]) => [
              code,
              {
                ...cell,
                display: cell.frozenAttempts > 0
                  ? `? (${cell.frozenAttempts})`
                  : cell.status === 'solved' ? formatMinutes(cell.time) : cell.attempts || '',
              },
            ]),
          );
          if (req.user) return { ...row, cells };
          // الزائر ماياخدش team_id ولا key (معرّفات داخلية)
          const { team_id, key, ...base } = row;
          return { ...base, cells };
        }),
        frozen: freezeActive({ contest }),
      };
    });

    // مين صف المستخدم؟ فريق لو معاه فريق، أو صفه الفردي (solo:<id>). الحساب
    // على السيرفر لأن صفوف الأفراد مفيهاش أي معرّف للعميل.
    const mySoloKey = req.user ? `solo:${req.user.id}` : null;
    const decorated = {
      ...payload,
      // الـ frozen والـ freeze_at بيتعاد حسابهم كل طلب (الكاش بيبني
      // الصفوف بس): نافذة التجميد بتبدأ عند لحظة معينة، ونسخة الكاش
      // اللي اتبنت قبلها مافيهاش خلايا مجمّدة لسه — بس TTL قصير، وده
      // بيضمن إن الشارة واللحظة مظبوطين في اللحظة دي بالذات.
      frozen: freezeActive({ contest }),
      freeze_at: contestFreezeAt(contest)?.toISOString() ?? null,
      rows: (payload.rows ?? []).map((row) => {
        const { key, team_id, ...rest } = row;
        const me = Boolean(req.user && ((team_id && team_id === myTeamId) || (key && key === mySoloKey)));
        return { ...rest, me };
      }),
    };
    res.json(decorated);
  } catch (err) {
    next(err);
  }
});

/**
 * حسم الترتيب ICPC Resolver: بيكشف تسليمات التجميد واحدة واحدة
 * من آخر صف لفوق بعد ما المسابقة تخلص. أثناء المسابقة، الطلب
 * مرفوض إلا لصاحب المسابقة (المنظّم) والأدمن — عشان مفيش حد
 * يكشف النتايج المجمدة قبل وقتها بلفّة على الـ API.
 */
contestsRouter.get('/:ref/resolver', optionalAuth, async (req, res, next) => {
  try {
    const contest = await loadContestByRef(req.params.ref);
    if (!(await canAccessContest(db, req.user, contest))) throw notFound('المسابقة مش موجودة');

    const finished = Date.now() >= new Date(contest.end_time).getTime();
    const isOrganizer = isAdmin(req.user) || Boolean(req.user) && contest.created_by === req.user.id;
    if (!finished && !isOrganizer) {
      return res.status(403).json({ error: 'contest_not_finished' });
    }

    const [{ data: links }, { data: teams }, { data: members }, { data: submissions }] = await Promise.all([
      db
        .from('contest_problems')
        .select('code, problem_id')
        .eq('contest_id', contest.id)
        .order('ordinal'),
      db.from('teams').select('id, name, university'),
      db.from('team_members').select('team_id, user_id'),
      db
        .from('submissions')
        .select('user_id, problem_id, verdict, created_at')
        .eq('contest_id', contest.id),
    ]);

    // نفس تنسيق أسماء الـ scoreboard بالظبط: فرق مشاركة فعلًا،
    // وأفراد من غير فريق باسمهم (أو @handle).
    const contestTeams = onlyParticipatingTeams({
      teams: teams ?? [],
      members: members ?? [],
      submissions: submissions ?? [],
    });
    const teamOf = new Map((members ?? []).map((m) => [m.user_id, m.team_id]));
    const soloIds = [...new Set((submissions ?? []).map((s) => s.user_id))].filter((id) => !teamOf.has(id));
    const { data: soloUsers } = soloIds.length
      ? await db.from('users').select('id, name, handle').in('id', soloIds)
      : { data: [] };
    const userById = new Map((soloUsers ?? []).map((u) => [u.id, u]));
    const soloName = (u) => u?.name || (u?.handle ? `@${u.handle}` : 'مشارك فردي');

    const participants = [
      ...contestTeams.map((t) => ({ key: t.id, displayName: t.name })),
      ...soloIds.map((id) => ({ key: `solo:${id}`, displayName: soloName(userById.get(id)) })),
    ];
    const codeByProblem = new Map((links ?? []).map((l) => [l.problem_id, l.code]));

    const payload = buildResolverPayload({
      contest: {
        id: contest.id,
        title: contest.name,
        startsAt: contest.start_time,
        endsAt: contest.end_time,
        freezeMinutes: contest.freeze_minutes ?? 0,
        problems: (links ?? []).map((l) => ({ code: l.code, problem_id: l.problem_id })),
      },
      participants,
      submissions: (submissions ?? [])
        .filter((s) => codeByProblem.has(s.problem_id))
        .map((s) => ({
          participantKey: teamOf.get(s.user_id) ?? `solo:${s.user_id}`,
          problemIndex: codeByProblem.get(s.problem_id),
          verdict: s.verdict,
          createdAt: s.created_at,
        })),
    });

    res.json(payload);
  } catch (err) {
    next(err);
  }
});
