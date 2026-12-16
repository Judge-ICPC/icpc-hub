import { Router } from 'express';
import { db } from '../lib/db.js';
import { cfLimiter } from '../lib/rateLimit.js';
import {
  createCodeforcesClient,
  parseContestId,
  parseHandlesParam,
} from '../lib/codeforcesProxy.js';

const defaultClient = createCodeforcesClient();

function publicEdgeCache(req, res) {
  if (!req.user) {
    res.set('Cache-Control', 'public, s-maxage=600, stale-while-revalidate=60');
  }
  res.set('Vary', 'Authorization, Origin');
}

export function createCodeforcesRouter({ client = defaultClient, dbClient = db } = {}) {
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

  return router;
}

export const codeforcesRouter = createCodeforcesRouter();
