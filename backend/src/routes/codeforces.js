import { Router } from 'express';
import { db } from '../lib/db.js';
import { requireAuth } from '../lib/auth.js';
import { markNoStore } from '../lib/cache.js';
import { badRequest } from '../lib/errors.js';
import { cfLimiter, teamActionLimiter } from '../lib/rateLimit.js';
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
  router.post('/auth-studio', cfLimiter, async (req, res, next) => {
    try {
      markNoStore(res);
      if (req.query?.apiKey !== undefined || req.query?.apiSecret !== undefined) {
        throw badRequest('مفاتيح Codeforces لازم تتبعت في JSON body مش في الرابط');
      }
      const { apiKey, apiSecret, action, contestId, handles, query } = req.body ?? {};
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
      const handle = parseSingleHandle(req.body?.handle);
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
      const parsed = verifyCfChallengeToken(req.body?.challengeToken, {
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
