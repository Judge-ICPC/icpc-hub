import { Router } from 'express';
import { selectAllRows } from '../lib/db.js';
import { markNoStore } from '../lib/cache.js';
import { badRequest } from '../lib/errors.js';
import {
  abandonmentGraveyard, contestAutopsy, participatedContests, waPatternDna,
} from '../lib/cfAnalytics.js';
import { parse, teamChemistryOptInSchema } from '../lib/validate.js';
import { buildChemistryReport } from '../lib/teamChemistry.js';

const COLUMNS = 'cf_submission_id, contest_id, problem_index, problem_name, problem_rating, tags, verdict, passed_test_count, participant_type, creation_time_seconds';
const MODES = ['CONTESTANT', 'VIRTUAL'];

function onlyQueryKeys(query, keys) {
  if (Object.keys(query ?? {}).some((key) => !keys.includes(key))) throw badRequest('معاملات الطلب غير صالحة');
}

function parseInteger(value) {
  if (typeof value !== 'string' || !/^-?\d+$/.test(value)) throw badRequest('الرقم غير صالح');
  const n = Number(value);
  if (!Number.isSafeInteger(n)) throw badRequest('الرقم غير صالح');
  return n;
}

export function createCodeforcesAnalyticsRouter({ dbClient, authMiddleware }) {
  const router = Router();
  router.use(authMiddleware);
  router.use((_req, res, next) => { markNoStore(res); next(); });

  async function accountFor(userId) {
    const { data, error } = await dbClient.from('cf_accounts')
      .select('handle, rating, verified_at').eq('user_id', userId).maybeSingle();
    if (error) throw error;
    return data?.verified_at ? data : null;
  }

  async function rowsFor(userId, { contestId, contestsOnly = false, mode } = {}) {
    return selectAllRows(() => {
      const query = dbClient.from('cf_submissions').select(COLUMNS).eq('user_id', userId);
      if (contestId != null) query.eq('contest_id', contestId);
      if (mode) query.eq('participant_type', mode);
      else if (contestsOnly) query.in('participant_type', MODES);
      return query.order('creation_time_seconds').order('cf_submission_id');
    });
  }

  function endpoint(fn) {
    return async (req, res, next) => {
      try {
        const account = await accountFor(req.user.id);
        if (!account) return res.status(404).json({ error: 'cf_not_linked' });
        return await fn(req, res, account);
      } catch (error) {
        return next(error);
      }
    };
  }

  router.get('/dna', endpoint(async (req, res, account) => {
    onlyQueryKeys(req.query, []);
    res.json(waPatternDna(await rowsFor(req.user.id), account));
  }));

  router.get('/graveyard', endpoint(async (req, res, account) => {
    onlyQueryKeys(req.query, ['limit']);
    const limit = req.query.limit == null ? 20 : Math.min(50, Math.max(1, parseInteger(req.query.limit)));
    res.json(abandonmentGraveyard(await rowsFor(req.user.id), account, { limit }));
  }));

  router.get('/contests', endpoint(async (req, res) => {
    onlyQueryKeys(req.query, []);
    res.json(participatedContests(await rowsFor(req.user.id, { contestsOnly: true })));
  }));

  router.get('/autopsy/:contestId', endpoint(async (req, res) => {
    onlyQueryKeys(req.query, ['mode']);
    const contestId = parseInteger(req.params.contestId);
    if (contestId <= 0 || contestId > 2147483647) throw badRequest('رقم المسابقة غير صالح');
    const mode = req.query.mode;
    if (mode != null && !MODES.includes(mode)) throw badRequest('نوع المشاركة غير صالح');
    const report = contestAutopsy(contestId, await rowsFor(req.user.id, { contestId, contestsOnly: true }), { mode });
    if (!report) return res.status(404).json({ error: 'contest_not_found' });
    return res.json(report);
  }));

  return router;
}

/* ==========================================================================
 * Team Chemistry (Wave 4) — شركاء بيكملوا نقاط ضعفك، بالـ opt-in بس.
 * بيتركب على /api/codeforces/team-chemistry من codeforces.js.
 * نفس عقد التحليلات: حساب موثّق مطلوب، و404 cf_not_linked من غيره.
 * ========================================================================== */

export function createTeamChemistryRouter({ dbClient, authMiddleware }) {
  const router = Router();
  router.use(authMiddleware);
  router.use((_req, res, next) => { markNoStore(res); next(); });

  async function accountFor(userId) {
    const { data, error } = await dbClient.from('cf_accounts')
      .select('user_id, handle, rating, rank, verified_at, open_for_team').eq('user_id', userId).maybeSingle();
    if (error) throw error;
    return data?.verified_at ? data : null;
  }

  router.patch('/opt-in', async (req, res, next) => {
    try {
      const { openForTeam } = parse(teamChemistryOptInSchema, req.body ?? {});
      const account = await accountFor(req.user.id);
      if (!account) return res.status(404).json({ error: 'cf_not_linked' });

      const { error } = await dbClient
        .from('cf_accounts')
        .update({ open_for_team: openForTeam })
        .eq('user_id', req.user.id);
      if (error) throw error;

      return res.json({ openForTeam });
    } catch (error) {
      return next(error);
    }
  });

  router.get('/', async (req, res, next) => {
    try {
      const me = await accountFor(req.user.id);
      if (!me) return res.status(404).json({ error: 'cf_not_linked' });

      // المرشحون: موثّقين + فاتحين نفسهم صراحة + مش أنا. الحساب
      // بيعدي بـ eq على open_for_team، والتحقق من verified_at
      // بيحصل في JS (نفس فلتر buildChemistryReport الدفاعي).
      const { data: optIns, error: oErr } = await dbClient
        .from('cf_accounts')
        .select('user_id, handle, rating, rank, verified_at, open_for_team')
        .eq('open_for_team', true)
        .neq('user_id', req.user.id);
      if (oErr) throw oErr;
      const candidates = (optIns ?? []).filter((a) => a.verified_at);

      const userIds = [req.user.id, ...candidates.map((a) => a.user_id)];
      const { data: solved, error: sErr } = await dbClient
        .from('cf_submissions')
        .select('user_id, contest_id, problem_index, tags, verdict')
        .eq('verdict', 'OK')
        .in('user_id', userIds);
      if (sErr) throw sErr;

      const submissionsByUser = new Map(userIds.map((id) => [id, []]));
      for (const row of solved ?? []) {
        if (!submissionsByUser.has(row.user_id)) submissionsByUser.set(row.user_id, []);
        submissionsByUser.get(row.user_id).push(row);
      }

      return res.json(buildChemistryReport({ me, candidateAccounts: candidates, submissionsByUser }));
    } catch (error) {
      return next(error);
    }
  });

  return router;
}
