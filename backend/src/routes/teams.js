/**
 * الفرق: لوحة المدرب + الانضمام بكود الدعوة.
 *
 * الانضمام بيتم بمفتاح السيرفر بعد التحقق من كود الدعوة، لأن RLS بتمنع
 * أي مستخدم يضيف نفسه لفريق من غير دعوة (وده مقصود).
 *
 * GET /api/teams/mine هو اللي الواجهة بتستعمله: بيجيب الفريق اللي المستخدم
 * عضو فيه (أو بيدرّبه)، وبيرجّع معاه أرقام الأعضاء محسوبة من تسليماتهم
 * الفعلية (lib/teamStats.js) + ترتيب الفريق (lib/ranking.js).
 * الأرقام كلها مجمّعة: مفيش أي كود أو بيانات مسألة مخفية.
 */
import { teamSummary } from '../lib/teamView.js';
import { Router } from 'express';
import { checkId } from '../lib/ids.js';
import { config } from '../config.js';
import { db } from '../lib/db.js';
import { UUID_RE, createTeamSchema, joinTeamSchema, parse } from '../lib/validate.js';
import { badRequest, forbidden, notFound, conflict } from '../lib/errors.js';
import { canDeleteTeam, confirmMatches, teamDeleteBlockReason } from '../lib/teamDeletion.js';
import { teamActionLimiter } from '../lib/rateLimit.js';
import { requireAuth, isAdmin } from '../lib/auth.js';
import { captainBoard } from '../lib/contestLive.js';
import { log } from '../lib/logger.js';
import { clientIp } from '../lib/sanitize.js';
import { buildTeamDashboard } from '../lib/teamStats.js';
import { teamLeaderboard } from '../lib/ranking.js';
import { forget, remember } from '../lib/microCache.js';

export const teamsRouter = Router();

// كل مسار في الراوتر ده بياخد `:id` فريق. نص مش uuid كان بيوصل للداتابيز
// ويرجع 500 (أو 403 مضلّلة من canViewTeam اللي بيبلع الخطأ)، فبيتفحص هنا.
const teamIdParam = (req) => checkId(req.params.id, 'معرّف الفريق');

export const TEAM_RANK_CACHE_KEY = 'teams:global-rank-inputs';
const TEAM_RANK_CACHE_TTL_MS = config.NODE_ENV === 'test' ? 0 : 20_000;

/**
 * Shared read-only inputs for global team leaderboard ranking + problem topic catalog.
 * Deduplicates concurrent stampedes and caches for 20s in non-test environments so
 * 100x contest polling does not execute 4 full-table reads per team dashboard view.
 */
export async function loadGlobalTeamRankInputs({
  dbClient = db,
  ttlMs = TEAM_RANK_CACHE_TTL_MS,
} = {}) {
  const loader = async () => {
    const [{ data: problems }, { data: allTeams }, { data: allMembers }, { data: accepted }] =
      await Promise.all([
        dbClient.from('problems').select('id, topic'),
        dbClient.from('teams').select('id'),
        dbClient.from('team_members').select('team_id, user_id'),
        dbClient
          .from('submissions')
          .select('user_id, problem_id, verdict')
          .eq('verdict', 'accepted')
          .limit(5000),
      ]);
    return {
      problems: problems ?? [],
      allTeams: allTeams ?? [],
      allMembers: allMembers ?? [],
      accepted: accepted ?? [],
    };
  };
  if (!ttlMs || ttlMs <= 0) return loader();
  return remember(TEAM_RANK_CACHE_KEY, loader, { ttlMs });
}

/** سطر في audit_log لكل مسح فريق. الفشل هنا مايوقفش العملية. */
async function audit(req, action, target, meta) {
  try {
    await db.from('audit_log').insert({
      user_id: req.user.id,
      action,
      target: target ? String(target).slice(0, 200) : null,
      client_ip: clientIp(req) ?? null,
      ...(meta ? { meta } : {}),
    });
  } catch (err) {
    log.warn('team.audit_failed', { action, error: String(err?.message ?? err) });
  }
}

async function canViewTeam(user, teamId) {
  if (isAdmin(user)) return true;
  const { data: team } = await db
    .from('teams')
    .select('coach_id')
    .eq('id', teamId)
    .maybeSingle();
  if (!team) return false;
  if (team.coach_id === user.id) return true;
  const { data: member } = await db
    .from('team_members')
    .select('user_id')
    .eq('team_id', teamId)
    .eq('user_id', user.id)
    .maybeSingle();
  return Boolean(member);
}

/** دور المشاهد للفريق: مدرب الفريق وأدمن يشوفوا الكل، العضو العادي (طالب) يشوف نفسه بس. */
function viewerRoleFor(team, user) {
  if (isAdmin(user)) return 'admin';
  return team.coach_id === user.id ? 'coach' : 'member';
}

/** كل الأرقام اللي لوحة المدرب محتاجاها لفريق واحد. */
async function loadDashboard(team, viewer) {
  const viewerRole = viewerRoleFor(team, viewer);
  const [{ data: memberRows }, { data: coach }, globalInputs] = await Promise.all([
    db
      .from('team_members')
      .select('user_id, role, joined_at, user:users(id, name, handle)')
      .eq('team_id', team.id),
    db.from('users').select('name').eq('id', team.coach_id).maybeSingle(),
    loadGlobalTeamRankInputs(),
  ]);

  const mappedMembers = (memberRows ?? []).map((row) => ({
    user_id: row.user_id,
    name: row.user?.name ?? 'عضو',
    handle: row.user?.handle ?? null,
    role: row.role,
    joined_at: row.joined_at,
  }));
  // الطالب العضو بياخد صفه هو بس: تسليمات وأداء زمايله بياناتهم الخاصة،
  // والمدرب/الأدمن بس اللي بيشوف الفريق كله. الفلترة هنا في السيرفر.
  const members = viewerRole === 'member' ? mappedMembers.filter((m) => m.user_id === viewer.id) : mappedMembers;
  const memberIds = members.map((m) => m.user_id);

  const { data: submissions } = memberIds.length
    ? await db
        .from('submissions')
        .select('user_id, problem_id, verdict, created_at')
        .in('user_id', memberIds)
    : { data: [] };

  const dashboard = buildTeamDashboard({
    members,
    submissions: submissions ?? [],
    problems: globalInputs.problems,
  });

  const rank = teamLeaderboard({
    submissions: globalInputs.accepted,
    members: globalInputs.allMembers,
    teams: globalInputs.allTeams,
    teamId: team.id,
  });

  return {
    viewer_role: viewerRole,
    team: teamSummary({ team, coachName: coach?.name ?? null, viewerRole }),
    ...dashboard,
    totals: { ...dashboard.totals, rank: rank.rank, rank_total: rank.rank_total, team_solved: rank.solved },
  };
}

/** الفريق بتاعي — لازم يتسجل قبل /:id عشان مايتفسّرش كـ id. */
teamsRouter.get('/mine', requireAuth, async (req, res, next) => {
  try {
    // فريق بيدرّبه هو الأول (لو مدرب وعضو في فريق تاني، لوحته هي فريقه هو)،
    // وبعدها الفريق اللي هو عضو فيه كطالب.
    let team = null;
    const { data: owned } = await db
      .from('teams')
      .select('id, name, university, coach_id, created_at, invite_code')
      .eq('coach_id', req.user.id)
      .limit(1)
      .maybeSingle();
    team = owned ?? null;

    if (!team) {
      const { data: membership } = await db
        .from('team_members')
        .select('team_id')
        .eq('user_id', req.user.id)
        .limit(1)
        .maybeSingle();
      if (membership?.team_id) {
        const { data } = await db
          .from('teams')
          .select('id, name, university, coach_id, created_at')
          .eq('id', membership.team_id)
          .maybeSingle();
        team = data;
      }
    }

    // 200 بقايمة فاضية بدل 404: «مفيش فريق» مش خطأ، والواجهة بتبني منه
    // شاشة الإنشاء بدل ما تعرض رسالة عطل.
    if (!team) {
      return res.json({
        empty: true,
        viewer_role: 'member',
        team: null,
        members: [],
        topics: [],
        mastery: {},
        alerts: [],
        weeklyActivity: [],
        stats: { solved: 0, total: 0, acceptance: 0, attempts: 0, streak: 0, rank: null },
        topicStats: [],
        totals: { solved: 0, total: 0, acceptance: 0, attempts: 0, streak: 0, rank: null, rank_total: null, team_solved: 0 },
      });
    }

    res.json(await loadDashboard(team, req.user));
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/teams/:id/live?contest=<id> — لوحة قائد الفريق أثناء المسابقة:
 * مين واقف على إيه، المسألة المصيدة، واقتراح إعادة توزيع. أعضاء الفريق بس.
 */
teamsRouter.get('/:id/live', requireAuth, async (req, res, next) => {
  try {
    if (!UUID_RE.test(req.params.id)) throw forbidden('مش عضو في الفريق ده');
    if (!(await canViewTeam(req.user, req.params.id))) throw forbidden('مش عضو في الفريق ده');
    const contestId = String(req.query.contest ?? '').trim();
    if (!contestId || !UUID_RE.test(contestId)) throw badRequest('محتاج رقم المسابقة');

    const { data: memberRows, error: membersError } = await db
      .from('team_members')
      .select('user_id, users (id, name)')
      .eq('team_id', teamIdParam(req));
    if (membersError) throw membersError;

    const ids = (memberRows ?? []).map((m) => m.user_id);
    if (!ids.length) return res.json({ members: [], trap: null, coverage: [], advice: ['الفريق لسه من غير أعضاء.'] });

    const { data: subs, error: subsError } = await db
      .from('submissions')
      .select('id, user_id, problem_id, verdict, created_at')
      .eq('contest_id', contestId)
      .in('user_id', ids)
      .order('created_at', { ascending: false })
      .limit(400);
    if (subsError) throw subsError;

    const board = captainBoard(subs ?? [], {
      members: (memberRows ?? []).map((m) => ({ id: m.user_id, name: m.users?.name ?? m.user_id })),
    });
    res.json({ contest_id: contestId, ...board });
  } catch (err) {
    next(err);
  }
});

teamsRouter.get('/:id', requireAuth, async (req, res, next) => {
  try {
    if (!UUID_RE.test(req.params.id)) throw forbidden('مش عضو في الفريق ده');
    if (!(await canViewTeam(req.user, req.params.id))) throw forbidden('مش عضو في الفريق ده');

    const { data: team, error } = await db
      .from('teams')
      .select('id, name, university, coach_id, created_at')
      .eq('id', teamIdParam(req))
      .maybeSingle();
    if (error) throw error;
    if (!team) throw notFound('الفريق مش موجود');

    res.json(await loadDashboard(team, req.user));
  } catch (err) {
    next(err);
  }
});

/**
 * الخروج من الفريق.
 *
 * ليه مسار سيرفر بدل ما العميل يمسح الصف بنفسه؟ لأن الـ authenticated مالوش
 * INSERT/UPDATE/DELETE على team_members خلاص (شوف 0002_rls.sql بند 6): لو
 * سيبنا DELETE للعميل، لازم نسيب سياسة عليها، وأي سياسة على الجدول ده بتفتح
 * باب تصعيد. كل الكتابة بقت من هنا بمفتاح السيرفر، وكل واحد بيشيل نفسه بس.
 */
/**
 * إنشاء فريق — أي مستخدم مسجّل (طالب أو مدرب أو أدمن).
 *
 * كان مدرب/أدمن بس، فأي طالب بيحاول يعمل فريق بياخد 403 — وده ميزة أساسية
 * في الهاكاثون: الطالب هو اللي بيعمل فريقه وبيوزّع كود الدعوة على زمايله.
 *
 * اللي بيفضل زي ما هو:
 *   • coach_id = المستخدم نفسه دايمًا (مفيش فريق باسم حد تاني).
 *   • فريق واحد للفرد: مالك فريق أو عضو فيه، مش الاتنين. التاني بيرجع 409
 *     عشان /teams/mine يفضل بيرجّع فريق واحد واضح.
 *   • لو اللي أنشأ مش مدرب/أدمن، بيتسجل في team_members كـ captain، وإلا
 *     الفريق يبقى من غير أعضاء ولوحة القائد تبقى فاضية.
 */
teamsRouter.post('/', requireAuth, teamActionLimiter, async (req, res, next) => {
  try {
    const body = parse(createTeamSchema, req.body);

    const { data: existing } = await db
      .from('teams')
      .select('id, name')
      .eq('coach_id', req.user.id)
      .limit(1)
      .maybeSingle();
    if (existing) throw conflict('عندك فريق بالفعل');

    // عضو في فريق تاني؟ ما ينفعش يبقى مالك فريق وعضو في واحد تاني في نفس الوقت.
    const { data: membership } = await db
      .from('team_members')
      .select('team_id')
      .eq('user_id', req.user.id)
      .limit(1)
      .maybeSingle();
    if (membership) throw conflict('إنت عضو في فريق بالفعل — سيب فريقك الحالي الأول');

    const { data, error } = await db
      .from('teams')
      .insert({
        name: body.name,
        university: body.university ?? req.user.university ?? null,
        coach_id: req.user.id,
      })
      .select('id, name, university, invite_code, created_at')
      .maybeSingle();
    if (error) throw error;

    // الطالب اللي عمل الفريق بيبقى قائده. المدرب/الأدمن مش بينضم كعضو —
    // هو مدير الفريق من teams.coach_id، وعضويته كانت هتخلي الدور ملخبط.
    if (!['coach', 'admin'].includes(req.user.role)) {
      const { error: memberError } = await db
        .from('team_members')
        .insert({ team_id: data.id, user_id: req.user.id, role: 'captain' });
      if (memberError) throw memberError;
    }

    forget(TEAM_RANK_CACHE_KEY);
    log.info('team.created', { user_id: req.user.id, team_id: data.id, role: req.user.role });
    res.status(201).json({ team: data });
  } catch (err) {
    next(err);
  }
});

teamsRouter.post('/leave', requireAuth, teamActionLimiter, async (req, res, next) => {
  try {
    const { data, error } = await db
      .from('team_members')
      .delete()
      .eq('user_id', req.user.id)
      .select('team_id');
    if (error) throw error;
    if (!data?.length) throw notFound('إنت مش عضو في أي فريق');

    forget(TEAM_RANK_CACHE_KEY);
    log.info('team.left', { user_id: req.user.id, team_id: data[0].team_id });
    res.json({ left: true, team_id: data[0].team_id });
  } catch (err) {
    next(err);
  }
});

/**
 * DELETE /api/teams/:id — صاحب الفريق يمسح فريقه (أو الأدمن).
 *
 * محتاج تأكيد باسم الفريق في الجسم: {confirm: "<اسم الفريق>"}.
 * ممنوع لو الفريق عنده مسابقات مسجلة (cascade بيمسح المسابقات وتسليماتها).
 */
teamsRouter.delete('/:id', requireAuth, teamActionLimiter, async (req, res, next) => {
  try {
    if (!UUID_RE.test(req.params.id)) throw notFound('الفريق مش موجود');
    const { data: team, error } = await db
      .from('teams')
      .select('id, name, coach_id')
      .eq('id', teamIdParam(req))
      .maybeSingle();
    if (error) throw error;
    if (!team) throw notFound('الفريق مش موجود');

    const role = canDeleteTeam(req.user, team);
    if (!role) throw forbidden('مسح الفريق لصاحب الفريق أو الأدمن بس');
    if (!confirmMatches(req.body?.confirm, team.name)) {
      throw badRequest('اكتب اسم الفريق في confirm عشان نتأكد إنك قاصد');
    }

    const { count: contestCount, error: countError } = await db
      .from('contests')
      .select('id', { count: 'exact', head: true })
      .eq('team_id', team.id);
    if (countError) throw countError;

    const isAdmin = role === 'admin';
    const block = teamDeleteBlockReason(contestCount, { isAdmin, force: req.body?.force === true });
    if (block) throw conflict(block);

    const { error: deleteError } = await db.from('teams').delete().eq('id', team.id);
    if (deleteError) throw deleteError;

    forget(TEAM_RANK_CACHE_KEY);
    await audit(req, 'team.deleted', team.id, { by: role, contests_removed: Number(contestCount ?? 0) });
    log.info('team.deleted', { user_id: req.user.id, team_id: team.id, by: role });

    res.json({ deleted: true, team_id: team.id });
  } catch (err) {
    next(err);
  }
});

teamsRouter.post('/join', requireAuth, teamActionLimiter, async (req, res, next) => {
  try {
    const { invite_code } = parse(joinTeamSchema, req.body);

    const { data: team } = await db
      .from('teams')
      .select('id, name, coach_id')
      .eq('invite_code', invite_code)
      .maybeSingle();
    if (!team) throw notFound('كود الدعوة غلط');

    // مدرب الفريق مش بينضم له كعضو (هو مديره من teams.coach_id)
    if (team.coach_id === req.user.id) throw conflict('إنت مدرب الفريق ده بالفعل');

    const { data: existing } = await db
      .from('team_members')
      .select('team_id')
      .eq('team_id', team.id)
      .eq('user_id', req.user.id)
      .maybeSingle();
    if (existing) throw conflict('إنت عضو في الفريق ده بالفعل');

    // عضوية واحدة بس: /mine بيرجّع فريق واحد، فالانضمام التاني بيبقى غامض.
    // الطالب يسيب فريقه الحالي الأول (POST /leave) وبعدها ينضم.
    const { data: otherMembership } = await db
      .from('team_members')
      .select('team_id')
      .eq('user_id', req.user.id)
      .limit(1)
      .maybeSingle();
    if (otherMembership) {
      throw conflict('إنت عضو في فريق بالفعل — سيب فريقك الحالي الأول وبعدها انضم');
    }

    const { error } = await db
      .from('team_members')
      .insert({ team_id: team.id, user_id: req.user.id, role: 'member' });
    if (error) throw error;

    forget(TEAM_RANK_CACHE_KEY);
    log.info('team.joined', { user_id: req.user.id, team_id: team.id });
    res.status(201).json({ team_id: team.id, team: team.name });
  } catch (err) {
    next(err);
  }
});
