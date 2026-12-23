import { Router } from 'express';
import { db } from '../lib/db.js';
import { requireAuth } from '../lib/auth.js';
import { markNoStore } from '../lib/cache.js';
import { badRequest, conflict, notFound, tooMany, unavailable } from '../lib/errors.js';
import { cfLimiter, cfAuthStudioLimiter, teamActionLimiter } from '../lib/rateLimit.js';
import {
  createCfChallenge,
  matchesCfProfileChallenge,
  safeCfAvatarUrl,
  verifyCfChallengeToken,
} from '../lib/cfAuth.js';
import {
  createCodeforcesClient,
  parseContestId,
  parseHandlesParam,
  parseSingleHandle,
} from '../lib/codeforcesProxy.js';
import {
  createCodeforcesClient as createOfficialCfClient,
  validateCfHandle,
} from '../lib/codeforcesClient.js';
import {
  parse,
  cfAuthStudioSchema,
  cfLegacyVerifyStartSchema,
  cfLegacyVerifyCompleteSchema,
  cfVerifyStartSchema,
  cfVerifyCompleteSchema,
  cfEmptySchema,
} from '../lib/validate.js';
import { createCodeforcesAnalyticsRouter, createTeamChemistryRouter } from './codeforcesAnalytics.js';

const defaultClient = createCodeforcesClient();

function publicEdgeCache(req, res) {
  if (!req.user) {
    res.set('Cache-Control', 'public, s-maxage=600, stale-while-revalidate=60');
  }
  res.set('Vary', 'Authorization, Origin');
}

export function createCodeforcesRouter({
  client = defaultClient,
  dbClient = db,
  authMiddleware = requireAuth,
} = {}) {
  const router = Router();

  router.get('/postmortem', cfLimiter, async (req, res, next) => {
    try {
      const contestId = parseContestId(req.query.contestId);
      const handles = parseHandlesParam(req.query.handles);
      const result = await client.getPostMortem({ contestId, handles });
      publicEdgeCache(req, res);
      res.json(result);
    } catch (error) {
      next(error);
    }
  });

  const teamRadar = async (req, res, next) => {
    try {
      const handles = parseHandlesParam(req.query.handles);
      const result = await client.getTeamRadar({ handles, db: dbClient });
      publicEdgeCache(req, res);
      res.json(result);
    } catch (error) {
      next(error);
    }
  };
  router.get('/team-radar', cfLimiter, teamRadar);
  // اسم مختصر للعميل، مع نفس منطق وحد الاستخدام وكاش الفريق الكامل.
  router.get('/radar', cfLimiter, teamRadar);

  router.get('/dna', cfLimiter, async (req, res, next) => {
    try {
      const handle = parseSingleHandle(req.query.handle);
      const result = await client.getAccountDna({ handle, db: dbClient });
      publicEdgeCache(req, res);
      res.json(result);
    } catch (error) {
      next(error);
    }
  });

  // طلبات Codeforces API الموقّعة: المفاتيح في body فقط وممنوع الكاش أو التخزين.
  router.post('/auth-studio', authMiddleware, cfAuthStudioLimiter, async (req, res, next) => {
    try {
      markNoStore(res);
      if (req.query?.apiKey !== undefined || req.query?.apiSecret !== undefined) {
        throw badRequest('مفاتيح Codeforces لازم تتبعت في JSON body مش في الرابط');
      }
      const { apiKey, apiSecret, action, contestId, handles, query } = parse(
        cfAuthStudioSchema,
        req.body ?? {},
      );
      const result = await client.runAuthenticatedStudio({
        apiKey,
        apiSecret,
        action,
        contestId,
        handles,
        query,
      });
      res.json(result);
    } catch (error) {
      next(error);
    }
  });

  router.get('/verify/status', authMiddleware, async (req, res, next) => {
    try {
      markNoStore(res);
      const { data, error } = await dbClient
        .from('user_cf_links')
        .select('cf_handle, cf_rating, cf_max_rating, cf_rank, cf_avatar, verified_at')
        .eq('user_id', req.user.id)
        .maybeSingle();
      if (error) throw error;
      res.json({ linked: Boolean(data), link: data ?? null });
    } catch (error) {
      next(error);
    }
  });

  router.post('/verify/start', authMiddleware, teamActionLimiter, async (req, res, next) => {
    try {
      markNoStore(res);
      const { handle: rawHandle } = parse(cfLegacyVerifyStartSchema, req.body ?? {});
      const handle = parseSingleHandle(rawHandle);
      const challenge = createCfChallenge({ userId: req.user.id, handle });
      res.json({
        ...challenge,
        instructionsUrl: 'https://codeforces.com/settings/social',
      });
    } catch (error) {
      next(error);
    }
  });

  router.post('/verify/complete', authMiddleware, teamActionLimiter, async (req, res, next) => {
    try {
      markNoStore(res);
      const { challengeToken } = parse(cfLegacyVerifyCompleteSchema, req.body ?? {});
      const parsed = verifyCfChallengeToken(challengeToken, {
        expectedUserId: req.user.id,
      });
      if (!parsed) {
        throw badRequest('كود التحقق انتهت صلاحيته أو مش سليم — اطلب كود جديد');
      }
      const cfUser = await client.getUserInfo(parsed.handle);
      if (!matchesCfProfileChallenge(cfUser, parsed.code)) {
        throw badRequest('كود التحقق مش موجود في بروفايل Codeforces لسه — حطّه في First Name أو Organization واضغط تحقق تاني');
      }
      const record = {
        user_id: req.user.id,
        cf_handle: String(cfUser.handle || parsed.handle),
        cf_rating: Number.isFinite(Number(cfUser.rating)) ? Number(cfUser.rating) : null,
        cf_max_rating: Number.isFinite(Number(cfUser.maxRating)) ? Number(cfUser.maxRating) : null,
        cf_rank: cfUser.rank ? String(cfUser.rank) : 'unrated',
        cf_avatar: safeCfAvatarUrl(cfUser.titlePhoto || cfUser.avatar),
        verified_at: new Date().toISOString(),
      };
      const { data, error } = await dbClient
        .from('user_cf_links')
        .upsert(record, { onConflict: 'user_id' })
        .select('cf_handle, cf_rating, cf_max_rating, cf_rank, cf_avatar, verified_at')
        .single();
      if (error) throw error;
      res.json({ verified: true, link: data });
    } catch (error) {
      next(error);
    }
  });

  router.delete('/verify', authMiddleware, teamActionLimiter, async (req, res, next) => {
    try {
      markNoStore(res);
      const { error } = await dbClient
        .from('user_cf_links')
        .delete()
        .eq('user_id', req.user.id);
      if (error) throw error;
      res.json({ unlinked: true });
    } catch (error) {
      next(error);
    }
  });

  return router;
}

export const codeforcesRouter = createCodeforcesRouter();

/* ==========================================================================
 * Codeforces الرسمي (Wave 1) — تحقق بالتسليم + مزامنة تراكمية
 * منفصل عن مسارات /api/cf القديمة (نفس الملف، راوتر تاني على /api/codeforces):
 * التحدي هنا تسليم CE فعلي على 4A، والاستهلاك ذري زي auth_tokens (F-01).
 * ========================================================================== */

export const CF_SYNC_COOLDOWN_MS = 5 * 60 * 1000;
const CF_SYNC_CAP = 2000;
const CF_CHALLENGE_TTL_MS = 3 * 60 * 1000;

const defaultOfficialClient = createOfficialCfClient();

function rethrowCf(err) {
  if (err?.code === 'cf_handle_not_found') throw notFound('الـ handle ده مش موجود على Codeforces');
  if (err?.code === 'cf_rate_limited') throw tooMany('Codeforces وقفت الطلبات مؤقتًا — استنى شوية وجرّب تاني');
  if (err?.code === 'cf_busy') throw unavailable('cf_busy', 'خدمة Codeforces مشغولة دلوقتي — جرّب تاني بعد لحظة');
  if (err?.code === 'cf_upstream_error') throw unavailable('cf_upstream_error', 'مش قادر أوصل Codeforces دلوقتي — جرّب تاني بعد شوية');
  throw err;
}

const numOrNull = (v) => (Number.isFinite(Number(v)) && v !== null && v !== '' ? Number(v) : null);

export function createCodeforcesOfficialRouter({
  client = defaultOfficialClient,
  dbClient = db,
  authMiddleware = requireAuth,
} = {}) {
  const router = Router();
  const auth = authMiddleware;
  router.use('/analytics', createCodeforcesAnalyticsRouter({ dbClient, authMiddleware: auth }));
  router.use('/team-chemistry', createTeamChemistryRouter({ dbClient, authMiddleware: auth }));

  router.post('/verify/start', auth, cfLimiter, async (req, res, next) => {
    try {
      markNoStore(res);
      const { handle } = parse(cfVerifyStartSchema, req.body ?? {});
      const validHandle = validateCfHandle(handle);

      let info;
      try {
        info = await client.getUserInfo(validHandle);
      } catch (err) {
        rethrowCf(err);
      }
      if (!info) throw notFound('الـ handle ده مش موجود على Codeforces');

      const handleLower = validHandle.toLowerCase();
      const { data: claimed, error: claimErr } = await dbClient
        .from('cf_accounts')
        .select('user_id')
        .eq('handle_lower', handleLower)
        .maybeSingle();
      if (claimErr) throw claimErr;
      if (claimed && claimed.user_id !== req.user.id) {
        throw conflict('الـ handle ده موثّق لحساب تاني بالفعل');
      }

      const now = new Date();
      const expiresAt = new Date(now.getTime() + CF_CHALLENGE_TTL_MS);

      // إبطال أي تحديات معلّقة سابقة لنفس المستخدم
      const { error: invErr } = await dbClient
        .from('cf_verifications')
        .update({ consumed_at: now.toISOString() })
        .eq('user_id', req.user.id)
        .is('consumed_at', null);
      if (invErr) throw invErr;

      const { data: created, error } = await dbClient
        .from('cf_verifications')
        .insert({
          user_id: req.user.id,
          handle: validHandle,
          challenge_contest_id: 4,
          challenge_index: 'A',
          expected_verdict: 'COMPILATION_ERROR',
          started_at: now.toISOString(),
          expires_at: expiresAt.toISOString(),
        })
        .select('id, expires_at')
        .single();
      if (error) throw error;

      res.json({
        challengeId: created.id,
        handle: validHandle,
        contestId: 4,
        index: 'A',
        expectedVerdict: 'COMPILATION_ERROR',
        problemUrl: 'https://codeforces.com/problemset/problem/4/A',
        expiresAt: created.expires_at,
      });
    } catch (error) {
      next(error);
    }
  });

  router.post('/verify/complete', auth, cfLimiter, async (req, res, next) => {
    try {
      markNoStore(res);
      const { challengeId } = parse(cfVerifyCompleteSchema, req.body ?? {});

      const { data: challenge, error: cErr } = await dbClient
        .from('cf_verifications')
        .select('*')
        .eq('id', challengeId)
        .eq('user_id', req.user.id)
        .is('consumed_at', null)
        .maybeSingle();
      if (cErr) throw cErr;
      if (!challenge) throw notFound('مفيش تحدي فعال بالرقم ده');
      if (new Date(challenge.expires_at).getTime() <= Date.now()) {
        throw badRequest('التحدي انتهى — ابدأ تحدي جديد');
      }

      const handleLower = String(challenge.handle).toLowerCase();
      const { data: claimed, error: claimErr } = await dbClient
        .from('cf_accounts')
        .select('user_id')
        .eq('handle_lower', handleLower)
        .maybeSingle();
      if (claimErr) throw claimErr;
      if (claimed && claimed.user_id !== req.user.id) {
        throw conflict('الـ handle ده موثّق لحساب تاني بالفعل');
      }

      let recent;
      try {
        recent = await client.getUserStatus(challenge.handle, { from: 1, count: 10 });
      } catch (err) {
        rethrowCf(err);
      }
      const startedSec = Math.floor(new Date(challenge.started_at).getTime() / 1000) - 30;
      const match = (recent ?? []).find(
        (s) =>
          s?.problem &&
          Number(s.problem.contestId) === Number(challenge.challenge_contest_id) &&
          String(s.problem.index) === String(challenge.challenge_index) &&
          s.verdict === challenge.expected_verdict &&
          Number(s.creationTimeSeconds) >= startedSec,
      );
      if (!match) {
        throw badRequest('لسه مفيش تسليم مطابق — سلّم الكود المطلوب على 4A الأول وبعدين جرّب تاني');
      }

      let info = null;
      try {
        info = await client.getUserInfo(challenge.handle);
      } catch {
        info = null; // المطابقة أثبتت الملكية؛ بيانات الأفاتار/الريتنج كماليات
      }

      let account = null;
      await dbClient.transaction(async (tx) => {
        const { rows } = await tx.query(
          `UPDATE public.cf_verifications
           SET consumed_at = NOW()
           WHERE id = $1 AND user_id = $2 AND consumed_at IS NULL
           RETURNING id`,
          [challengeId, req.user.id],
        );
        if (!rows || rows.length !== 1) {
          throw conflict('التحدي ده اتستهلك قبل كده — اطلب تحدي جديد');
        }
        const payload = {
          user_id: req.user.id,
          handle: String(info?.handle || challenge.handle),
          handle_lower: handleLower,
          verified_at: new Date().toISOString(),
        };
        if (info) {
          payload.rating = numOrNull(info.rating);
          payload.max_rating = numOrNull(info.maxRating);
          payload.rank = info.rank ? String(info.rank) : null;
          payload.max_rank = info.maxRank ? String(info.maxRank) : null;
          payload.avatar_url = safeCfAvatarUrl(info.titlePhoto || info.avatar);
        }
        const { data, error } = await tx
          .from('cf_accounts')
          .upsert(payload, { onConflict: 'user_id' })
          .select('*')
          .single();
        if (error?.code === '23505' && error.constraint === 'cf_accounts_handle_lower_key') {
          throw conflict('الـ handle ده مربوط بحساب تاني بالفعل');
        }
        if (error) throw error;
        account = data;
      });

      res.json({ verified: true, account });
    } catch (error) {
      next(error);
    }
  });

  router.post('/sync', auth, cfLimiter, async (req, res, next) => {
    try {
      markNoStore(res);
      parse(cfEmptySchema, req.body ?? {});

      const { data: account, error: aErr } = await dbClient
        .from('cf_accounts')
        .select('*')
        .eq('user_id', req.user.id)
        .maybeSingle();
      if (aErr) throw aErr;
      if (!account) throw notFound('اربط حساب Codeforces الأول');

      const lastSyncedMs = account.last_synced_at ? new Date(account.last_synced_at).getTime() : 0;
      const waitMs = lastSyncedMs + CF_SYNC_COOLDOWN_MS - Date.now();
      if (waitMs > 0) {
        throw tooMany('المزامنة لسه قريبة — استنى شوية', {
          retry_after_seconds: Math.ceil(waitMs / 1000),
        });
      }

      let info = null;
      try {
        info = await client.getUserInfo(account.handle);
      } catch (err) {
        rethrowCf(err);
      }

      const knownId = Number(account.last_submission_id || 0);
      const collected = [];
      let from = 1;
      let reachedKnown = false;
      let scannedWindow = false;
      while (collected.length < CF_SYNC_CAP) {
        let page;
        try {
          page = await client.getUserStatus(account.handle, { from, count: 200 });
        } catch (err) {
          rethrowCf(err);
        }
        if (!page?.length) {
          scannedWindow = true;
          break;
        }
        for (const s of page) {
          if (Number(s?.id) <= knownId) {
            reachedKnown = true;
            break;
          }
          collected.push(s);
          if (collected.length >= CF_SYNC_CAP) break;
        }
        if (reachedKnown || page.length < 200) {
          scannedWindow = true;
          break;
        }
        from += page.length;
      }

      if (!scannedWindow && collected.length >= CF_SYNC_CAP) {
        try {
          const nextPage = await client.getUserStatus(account.handle, { from, count: 1 });
          scannedWindow = !nextPage?.length || Number(nextPage[0]?.id) <= knownId;
        } catch (err) {
          rethrowCf(err);
        }
      }

      // A pending submission must be fetched again after Codeforces assigns a verdict.
      const pendingId = collected.reduce((min, s) => {
        const id = Number(s?.id);
        return Number.isFinite(id) && id > 0 && (!s?.verdict || s.verdict === 'TESTING')
          ? Math.min(min, id)
          : min;
      }, Infinity);
      const rows = collected
        .filter((s) => Number.isFinite(Number(s?.id)) && Number(s.id) > 0 && s?.problem?.index && s.verdict && s.verdict !== 'TESTING')
        .map((s) => ({
          user_id: req.user.id,
          cf_submission_id: Number(s.id),
          contest_id: Number.isFinite(Number(s.problem.contestId)) ? Number(s.problem.contestId) : null,
          problem_index: String(s.problem.index),
          problem_name: String(s.problem.name ?? ''),
          problem_rating: numOrNull(s.problem.rating),
          tags: Array.isArray(s.problem.tags) ? s.problem.tags.map((x) => String(x)) : [],
          verdict: String(s.verdict),
          passed_test_count: Number(s.passedTestCount ?? 0) || 0,
          programming_language: s.programmingLanguage ? String(s.programmingLanguage) : null,
          time_consumed_ms: numOrNull(s.timeConsumedMillis),
          memory_consumed_bytes: numOrNull(s.memoryConsumedBytes),
          participant_type: (s.author?.participantType ?? s.participantType) ? String(s.author?.participantType ?? s.participantType) : null,
          creation_time_seconds: Number(s.creationTimeSeconds ?? 0) || 0,
        }));

      if (rows.length) {
        const { error: upErr } = await dbClient
          .from('cf_submissions')
          .upsert(rows, { onConflict: 'user_id,cf_submission_id' });
        if (upErr) throw upErr;
      }

      const maxId = scannedWindow ? rows.reduce(
        (m, r) => r.cf_submission_id < pendingId ? Math.max(m, r.cf_submission_id) : m,
        knownId,
      ) : knownId;
      const updates = { last_synced_at: new Date().toISOString(), last_submission_id: maxId };
      if (info) {
        updates.rating = numOrNull(info.rating);
        updates.max_rating = numOrNull(info.maxRating);
        updates.rank = info.rank ? String(info.rank) : null;
        updates.max_rank = info.maxRank ? String(info.maxRank) : null;
        updates.avatar_url = safeCfAvatarUrl(info.titlePhoto || info.avatar);
      }
      const { error: updErr } = await dbClient
        .from('cf_accounts')
        .update(updates)
        .eq('user_id', req.user.id);
      if (updErr) throw updErr;

      res.json({ synced: rows.length, lastSubmissionId: maxId, lastSyncedAt: updates.last_synced_at,
        truncated: !scannedWindow });
    } catch (error) {
      next(error);
    }
  });

  router.get('/me', auth, cfLimiter, async (req, res, next) => {
    try {
      markNoStore(res);
      const { data: account, error } = await dbClient
        .from('cf_accounts')
        .select('*')
        .eq('user_id', req.user.id)
        .maybeSingle();
      if (error) throw error;
      if (!account) {
        res.json({ linked: false });
        return;
      }

      const { data: subs, error: sErr } = await dbClient
        .from('cf_submissions')
        .select('contest_id, problem_index, verdict')
        .eq('user_id', req.user.id);
      if (sErr) throw sErr;
      const all = subs ?? [];
      const solvedKeys = new Set(
        all.filter((r) => r.verdict === 'OK').map((r) => `${r.contest_id ?? ''}:${r.problem_index}`),
      );
      const lastMs = account.last_synced_at ? new Date(account.last_synced_at).getTime() : 0;
      const retryMs = lastMs + CF_SYNC_COOLDOWN_MS - Date.now();

      res.json({
        linked: true,
        handle: account.handle,
        verifiedAt: account.verified_at,
        rating: account.rating,
        maxRating: account.max_rating,
        rank: account.rank,
        maxRank: account.max_rank,
        avatarUrl: account.avatar_url,
        lastSyncedAt: account.last_synced_at,
        lastSubmissionId: Number(account.last_submission_id || 0),
        cooldownRetrySeconds: retryMs > 0 ? Math.ceil(retryMs / 1000) : 0,
        summary: { submissions: all.length, solved: solvedKeys.size },
      });
    } catch (error) {
      next(error);
    }
  });

  router.delete('/me', auth, cfLimiter, async (req, res, next) => {
    try {
      markNoStore(res);
      for (const table of ['cf_submissions', 'cf_verifications', 'cf_accounts']) {
        const { error } = await dbClient.from(table).delete().eq('user_id', req.user.id);
        if (error) throw error;
      }
      res.json({ linked: false });
    } catch (error) {
      next(error);
    }
  });

  return router;
}

export const codeforcesOfficialRouter = createCodeforcesOfficialRouter();
