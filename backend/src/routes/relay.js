/**
 * وضع 1-PC Team Relay (Wave 4) — انضباط كمبيوتر واحد في ICPC:
 * في كل لحظة عضو واحد من الفريق ماسك الكيبورد، الباقين بيتفرجوا
 * وبيطلبوا الكيبورد، والتنقل بينهم بيحصل بـ handoff ذرّي
 * (conditional UPDATE) عشان اتنين ما يمسكوش الكيبورد في نفس
 * الوقت أبدًا. الـ scratchpad المشترك بيتحمي بقفل تفاؤلي
 * بالـ version، ووقت كل عضو بيتحسب من أحداث relay_events
 * (PC Utilization).
 *
 * كل المسارات: جلسة إلزامية + عضوية فريق الجلسة. غير العضو
 * بياخد 404 (الجلسة «مش موجودة» من وجهة نظره) — مفيش تأكيد
 * لوجود جلسات فرق تانية.
 */
import { Router } from 'express';
import { db } from '../lib/db.js';
import { requireAuth } from '../lib/auth.js';
import { markNoStore } from '../lib/cache.js';
import { badRequest, notFound } from '../lib/errors.js';
import { canAccessContest } from '../lib/contestAccess.js';
import {
  parse,
  relayStartSchema,
  relayHandoffSchema,
  relayScratchpadSchema,
  cfEmptySchema,
} from '../lib/validate.js';

export const relayRouter = Router();
relayRouter.use(requireAuth);
relayRouter.use((_req, res, next) => { markNoStore(res); next(); });

const SESSION_NOT_FOUND = 'جلسة الريلاي مش موجودة';
const SCRATCHPAD_MAX = 20_000;

function isoOrNull(value) {
  if (!value) return null;
  const d = new Date(value);
  return Number.isFinite(d.getTime()) ? d.toISOString() : null;
}

function elapsedSeconds(since, nowMs = Date.now()) {
  const t = new Date(since).getTime();
  if (!Number.isFinite(t)) return 0;
  return Math.max(0, Math.floor((nowMs - t) / 1000));
}

async function membersOf(client, teamId) {
  const { data, error } = await client
    .from('team_members')
    .select('user_id, team_id')
    .eq('team_id', teamId);
  if (error) throw error;
  return data ?? [];
}

async function displayNames(client, userIds) {
  const byId = new Map();
  const ids = [...new Set(userIds.filter(Boolean))];
  if (!ids.length) return byId;
  const { data, error } = await client.from('users').select('id, name, handle').in('id', ids);
  if (error) throw error;
  for (const u of data ?? []) {
    byId.set(u.id, u.name || (u.handle ? `@${u.handle}` : 'عضو'));
  }
  return byId;
}

function isMember(members, userId) {
  return members.some((m) => m.user_id === userId);
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function loadSession(client, sessionId) {
  if (!UUID_RE.test(String(sessionId ?? ''))) return null;
  const { data, error } = await client
    .from('relay_sessions')
    .select('*')
    .eq('id', sessionId)
    .maybeSingle();
  if (error) throw error;
  return data;
}

/** جلسة + التحقق إن الطالب عضو في فريقها — غير كده 404 موحّد. */
async function loadSessionForUser(client, req, sessionId) {
  const session = await loadSession(client, sessionId);
  if (!session) throw notFound(SESSION_NOT_FOUND);
  const members = await membersOf(client, session.team_id);
  if (!isMember(members, req.user.id)) throw notFound(SESSION_NOT_FOUND);
  return { session, members };
}

function sessionView(row) {
  return {
    id: row.id,
    contestId: row.contest_id,
    teamId: row.team_id,
    status: row.status,
    activeHolderUserId: row.active_holder_user_id,
    holderSince: isoOrNull(row.holder_since),
    requestedByUserId: row.requested_by_user_id ?? null,
    requestedAt: isoOrNull(row.requested_at),
    scratchpad: row.scratchpad ?? '',
    version: row.version,
    createdAt: isoOrNull(row.created_at),
    endedAt: isoOrNull(row.ended_at),
  };
}

/**
 * PC Utilization: مجموع ثواني كل عضو من أحداث handoff/end
 * (المدة متسجلة على الحامل اللي كان ماسك)، زائد زمن الحيازة
 * الحالية الحي لو الجلسة شغالة — عشان الشريط بيتحرك وانت بتتفرج.
 */
function computeUtilization(session, members, names, allEvents, nowMs = Date.now()) {
  const totals = new Map(members.map((m) => [m.user_id, 0]));
  for (const e of allEvents ?? []) {
    if (e.event_type !== 'handoff' && e.event_type !== 'end') continue;
    if (!totals.has(e.user_id)) continue;
    totals.set(e.user_id, totals.get(e.user_id) + (Number(e.duration_seconds) || 0));
  }
  if (session.status === 'active' && totals.has(session.active_holder_user_id)) {
    totals.set(
      session.active_holder_user_id,
      totals.get(session.active_holder_user_id) + elapsedSeconds(session.holder_since, nowMs),
    );
  }
  const grand = [...totals.values()].reduce((a, b) => a + b, 0);
  return members.map((m) => ({
    userId: m.user_id,
    displayName: names.get(m.user_id) ?? 'عضو',
    totalSeconds: totals.get(m.user_id) ?? 0,
    sharePercent: grand > 0 ? Math.round(((totals.get(m.user_id) ?? 0) / grand) * 1000) / 10 : 0,
  }));
}

async function buildState(client, req, session, members) {
  const names = await displayNames(client, members.map((m) => m.user_id));
  const [{ data: recent, error: rErr }, { data: allEvents, error: aErr }] = await Promise.all([
    client
      .from('relay_events')
      .select('id, user_id, event_type, target_user_id, duration_seconds, created_at')
      .eq('session_id', session.id)
      .order('created_at', { ascending: false })
      .limit(50),
    client
      .from('relay_events')
      .select('user_id, event_type, duration_seconds')
      .eq('session_id', session.id),
  ]);
  if (rErr) throw rErr;
  if (aErr) throw aErr;

  const events = [...(recent ?? [])].reverse().map((e) => ({
    id: e.id,
    userId: e.user_id,
    eventType: e.event_type,
    targetUserId: e.target_user_id ?? null,
    durationSeconds: Number(e.duration_seconds) || 0,
    createdAt: isoOrNull(e.created_at),
  }));

  return {
    session: sessionView(session),
    members: members.map((m) => ({
      userId: m.user_id,
      displayName: names.get(m.user_id) ?? 'عضو',
    })),
    events,
    utilization: computeUtilization(session, members, names, allEvents ?? []),
    currentUserId: req.user.id,
    isHolder: session.active_holder_user_id === req.user.id,
  };
}

/* ============================ بدء / جلب ============================ */

relayRouter.post('/start', async (req, res, next) => {
  try {
    const { contestId, teamId } = parse(relayStartSchema, req.body ?? {});

    const members = await membersOf(db, teamId);
    if (!isMember(members, req.user.id)) throw notFound(SESSION_NOT_FOUND);

    const { data: contest, error: cErr } = await db
      .from('contests')
      .select('id, slug, name, start_time, end_time, freeze_minutes, is_public, created_by, team_id')
      .eq('id', contestId)
      .maybeSingle();
    if (cErr) throw cErr;
    if (!contest || !(await canAccessContest(db, req.user, contest))) throw notFound('المسابقة مش موجودة');

    const { data: existing, error: eErr } = await db
      .from('relay_sessions')
      .select('*')
      .eq('contest_id', contestId)
      .eq('team_id', teamId)
      .eq('status', 'active')
      .maybeSingle();
    if (eErr) throw eErr;
    if (existing) {
      return res.json(await buildState(db, req, existing, members));
    }

    const nowIso = new Date().toISOString();
    const { data: created, error: iErr } = await db
      .from('relay_sessions')
      .insert({
        contest_id: contestId,
        team_id: teamId,
        active_holder_user_id: req.user.id,
        holder_since: nowIso,
        scratchpad: '',
        version: 1,
        status: 'active',
      })
      .select('*')
      .single();
    if (iErr) {
      // سباق بدء متزامن: القيد الفريد الجزئي بيوقع واحد — نرجّع الموجود.
      if (String(iErr.code) === '23505') {
        const { data: raced } = await db
          .from('relay_sessions')
          .select('*')
          .eq('contest_id', contestId)
          .eq('team_id', teamId)
          .eq('status', 'active')
          .maybeSingle();
        if (raced) return res.json(await buildState(db, req, raced, members));
      }
      throw iErr;
    }

    const { error: evErr } = await db.from('relay_events').insert({
      session_id: created.id,
      user_id: req.user.id,
      event_type: 'start',
      target_user_id: null,
      duration_seconds: 0,
      created_at: nowIso,
    });
    if (evErr) throw evErr;

    res.status(201).json(await buildState(db, req, created, members));
  } catch (err) {
    next(err);
  }
});

relayRouter.get('/:sessionId', async (req, res, next) => {
  try {
    const { session, members } = await loadSessionForUser(db, req, req.params.sessionId);
    res.json(await buildState(db, req, session, members));
  } catch (err) {
    next(err);
  }
});

/* ============================ طلب الكيبورد ============================ */

relayRouter.post('/:sessionId/request', async (req, res, next) => {
  try {
    parse(cfEmptySchema, req.body ?? {});
    const { session, members } = await loadSessionForUser(db, req, req.params.sessionId);

    if (session.status !== 'active') throw badRequest('الجلسة خلصت — الكيبورد مبقاش له صاحب');
    if (session.active_holder_user_id === req.user.id) {
      throw badRequest('انت اللي ماسك الكيبورد دلوقتي');
    }

    const nowIso = new Date().toISOString();
    const { data: updated, error: uErr } = await db
      .from('relay_sessions')
      .update({ requested_by_user_id: req.user.id, requested_at: nowIso, version: session.version + 1 })
      .eq('id', session.id)
      .eq('status', 'active')
      .select('*')
      .maybeSingle();
    if (uErr) throw uErr;
    if (!updated) throw badRequest('الجلسة خلصت — الكيبورد مبقاش له صاحب');

    const { error: evErr } = await db.from('relay_events').insert({
      session_id: session.id,
      user_id: req.user.id,
      event_type: 'request_keyboard',
      target_user_id: session.active_holder_user_id,
      duration_seconds: 0,
      created_at: nowIso,
    });
    if (evErr) throw evErr;

    res.json(await buildState(db, req, updated, members));
  } catch (err) {
    next(err);
  }
});

/* ============================ تسليم الكيبورد ============================ */

relayRouter.post('/:sessionId/handoff', async (req, res, next) => {
  try {
    const { toUserId } = parse(relayHandoffSchema, req.body ?? {});
    const { session, members } = await loadSessionForUser(db, req, req.params.sessionId);

    if (toUserId === req.user.id) throw badRequest('ماتقدرش تسلّم لنفسك');
    if (!isMember(members, toUserId)) {
      throw badRequest('زميل التسليم لازم يكون عضو في نفس الفريق');
    }
    if (session.status !== 'active') {
      return res.status(409).json({ error: 'session_ended', code: 'session_ended' });
    }

    const durationSeconds = elapsedSeconds(session.holder_since);
    const nowIso = new Date().toISOString();

    // الـ UPDATE الذرّي الشرطي: بيكسب مرة واحدة بس حتى لو طلبات
    // متزامنة — الصف التاني هيشوف active_holder اتغير ويفشل (0 rows).
    const outcome = await db.transaction(async (tx) => {
      const { rows } = await tx.query(
        `UPDATE public.relay_sessions
            SET active_holder_user_id = $1,
                holder_since = NOW(),
                requested_by_user_id = NULL,
                requested_at = NULL,
                version = version + 1
          WHERE id = $2 AND status = 'active' AND active_holder_user_id = $3
          RETURNING *`,
        [toUserId, session.id, req.user.id],
      );
      if (!rows || !rows.length) return { ok: false };
      const { error: evErr } = await tx.from('relay_events').insert({
        session_id: session.id,
        user_id: req.user.id,
        event_type: 'handoff',
        target_user_id: toUserId,
        // مدة حيازة المسلّم محسوبة من holder_since قبل التبديل.
        duration_seconds: durationSeconds,
        created_at: nowIso,
      });
      if (evErr) throw evErr;
      return { ok: true, row: rows[0] };
    });

    if (!outcome.ok) {
      const latest = await loadSession(db, session.id);
      if (!latest || latest.status !== 'active') {
        return res.status(409).json({ error: 'session_ended', code: 'session_ended' });
      }
      return res.status(409).json({ error: 'not_keyboard_holder', code: 'not_keyboard_holder' });
    }

    res.json(await buildState(db, req, outcome.row, members));
  } catch (err) {
    next(err);
  }
});

/* ============================ الـ scratchpad المشترك ============================ */

relayRouter.patch('/:sessionId/scratchpad', async (req, res, next) => {
  try {
    const { scratchpad, expectedVersion } = parse(relayScratchpadSchema, req.body ?? {});
    if (scratchpad.length > SCRATCHPAD_MAX) {
      throw badRequest(`الـ scratchpad أطول من ${SCRATCHPAD_MAX} حرف`);
    }
    const { session, members } = await loadSessionForUser(db, req, req.params.sessionId);

    const { rows } = await db.query(
      `UPDATE public.relay_sessions
          SET scratchpad = $1, version = version + 1
        WHERE id = $2 AND status = 'active' AND version = $3
        RETURNING *`,
      [scratchpad, session.id, expectedVersion],
    );

    if (!rows || !rows.length) {
      const latest = await loadSession(db, session.id);
      return res.status(409).json({
        error: 'version_conflict',
        code: 'version_conflict',
        version: latest?.version ?? null,
        latestVersion: latest?.version ?? null,
        scratchpad: latest?.scratchpad ?? '',
        status: latest?.status ?? null,
      });
    }

    res.json(await buildState(db, req, rows[0], members));
  } catch (err) {
    next(err);
  }
});

/* ============================ إنهاء الجلسة ============================ */

relayRouter.post('/:sessionId/end', async (req, res, next) => {
  try {
    parse(cfEmptySchema, req.body ?? {});
    const { session, members } = await loadSessionForUser(db, req, req.params.sessionId);
    if (session.status !== 'active') throw badRequest('الجلسة خلصت خلاص');

    const durationSeconds = elapsedSeconds(session.holder_since);
    const nowIso = new Date().toISOString();

    const outcome = await db.transaction(async (tx) => {
      const { rows } = await tx.query(
        `UPDATE public.relay_sessions
            SET status = 'ended', ended_at = NOW(), version = version + 1
          WHERE id = $1 AND status = 'active'
          RETURNING *`,
        [session.id],
      );
      if (!rows || !rows.length) return { ok: false };
      const { error: evErr } = await tx.from('relay_events').insert({
        session_id: session.id,
        // مدة الحامل الحالي بتتكتب باسم الحامل نفسه حتى لو حد
        // تاني أنهى الجلسة — utilization بيتحاسب صح.
        user_id: session.active_holder_user_id,
        event_type: 'end',
        target_user_id: null,
        duration_seconds: durationSeconds,
        created_at: nowIso,
      });
      if (evErr) throw evErr;
      return { ok: true, row: rows[0] };
    });

    if (!outcome.ok) throw badRequest('الجلسة خلصت خلاص');
    res.json(await buildState(db, req, outcome.row, members));
  } catch (err) {
    next(err);
  }
});
