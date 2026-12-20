/**
 * Auth routes — مصادقة خاصة بينا على Neon (authService) بعد النقل من
 * Supabase Auth. قفل المحاولات وتسجيلها في audit_log زي ما هما، والردود
 * ما بتكشفش إن كان الإيميل مسجلًا ولا لأ.
 */
import { Router } from 'express';
import { randomBytes } from 'node:crypto';
import { db } from '../lib/db.js';
import {
  OAUTH_COOKIE_NAME,
  OAUTH_STATE_TTL_SECONDS,
  buildAuthorizeUrl,
  callbackUrlFor,
  configuredOAuthProviders,
  consumeOAuthState,
  fetchOAuthProfile,
  persistOAuthState,
  parseCookie,
  resolveOAuthUser,
  signOAuthState,
  verifyOAuthState,
} from '../lib/oauth.js';
import {
  consumeAuthToken, createAuthToken, hashPassword, issueSession,
  refreshSession, revokeAllSessions, revokeRefreshToken, verifyPassword,
} from '../lib/authService.js';
import { createMailer } from '../lib/mailer.js';
import { forgotPasswordSchema, loginSchema, parse, profileUpdateSchema, refreshSchema, registerSchema, resetPasswordSchema } from '../lib/validate.js';
import { validateAvatarInput } from '../lib/avatar.js';
import { badRequest, conflict, forbidden, tooMany, unauthorized, unavailable } from '../lib/errors.js';
import { cleanText, clientIp } from '../lib/sanitize.js';
import { log, securityEvent } from '../lib/logger.js';
import { credentialsCheckFor, sessionIssuerFor } from '../lib/passwordCheck.js';
import { failureStatus, LOCKED_MESSAGE, preCheckDelayMs } from '../lib/loginPolicy.js';
import {
  forgotEmailLimiter,
  loginAccountLimiter,
  loginEmailThrottle,
  loginIpLimiter,
  loginThrottle,
  refreshLimiter,
  registerLimiter,
  teamActionLimiter,
} from '../lib/rateLimit.js';
import { registerResponseBody } from '../lib/registration.js';
import { validateDeleteRequest, teamBlockMessage } from '../lib/accountDeletion.js';
import { profileRoleDecision } from '../lib/profileRole.js';
import { optionalAuth, requireAuth } from '../lib/auth.js';
import { profileRoleDecision } from '../lib/profileRole.js';
import { config, emailProviderReady } from '../config.js';

// مصدر واحد للحقيقة: provider=resend + مفتاح + from. نفس الدالة اللي
// /api/features بيستخدمها، فالواجهة بتقول للمستخدم الحقيقة بالظبط.
const mailerConfigured = emailProviderReady();
const mailer = createMailer({
  provider: mailerConfigured ? 'resend' : 'none',
  apiKey: config.RESEND_API_KEY ?? '',
  from: config.EMAIL_FROM ?? '',
});

// رد واحد للحالتين: الإيميل موجود أو لأ. مفيش أي فرق في الحالة ولا النص.
const RESET_REQUEST_MESSAGE =
  'لو الإيميل ده عليه حساب، هيوصلك رابط لإعادة تعيين كلمة المرور. افتح الرابط وحدد كلمة مرور جديدة.';

export const authRouter = Router();

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function audit(action, { userId, ip, meta }) {
  try {
    await db.from('audit_log').insert({
      user_id: userId ?? null,
      action,
      client_ip: ip ?? null,
      meta: meta ?? {},
    });
  } catch (err) {
    log.warn('audit.write_failed', { action, error: String(err?.message ?? err) });
  }
}

async function findUserByEmail(email) {
  const { data, error } = await db
    .from('users')
    .select('id, email, handle, name, role, password_hash, email_confirmed_at')
    .eq('email', String(email).toLowerCase())
    .maybeSingle();
  if (error) throw error;
  return data;
}

/**
 * التحقق الافتراضي من بيانات الدخول: مستخدم بالإيميل + مقارنة الباسورد بالهاش.
 * بره الـ route عشان الاختبارات تحقن نسخة وهمية (شوف lib/passwordCheck.js).
 *
 * @returns {Promise<{ok: boolean, user: object|null}>}
 */
async function defaultVerifyCredentials(email, password) {
  const user = await findUserByEmail(email);
  const ok = user ? await verifyPassword(password, user.password_hash) : false;
  return { ok, user: ok ? user : null };
}

authRouter.post('/register', registerLimiter, async (req, res, next) => {
  try {
    const body = parse(registerSchema, req.body);
    const ip = clientIp(req);
    const email = body.email.toLowerCase();
    const emailDomain = email.split('@')[1];

    const existing = await findUserByEmail(email);
    if (existing) {
      // نفس الرد بالحرف: ما نكشفش إن الإيميل مسجل.
      log.warn('auth.register_rejected', { ip, email_domain: emailDomain });
      await audit('auth.register_rejected', { ip, meta: { email_domain: emailDomain } });
      return res.status(202).json(registerResponseBody());
    }

    const handle = body.handle ?? null;
    const { data: created, error } = await db.from('users').insert({
      email,
      password_hash: await hashPassword(body.password),
      handle: handle ?? `u${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`.slice(0, 32),
      name: cleanText(body.name, { max: 80, multiline: false }),
      role: body.role,
      university: body.university ? cleanText(body.university, { max: 120, multiline: false }) : null,
      email_confirmed_at: mailerConfigured ? null : new Date().toISOString(),
    }).select('id').single();

    if (error) {
      log.warn('auth.register_rejected', { ip, email_domain: emailDomain });
      await audit('auth.register_rejected', { ip, meta: { email_domain: emailDomain } });
      return res.status(202).json(registerResponseBody());
    }

    await audit('auth.registered', { userId: created.id, ip, meta: { role: body.role } });
    log.info('auth.registered', { user_id: created.id });

    if (mailerConfigured) {
      const token = await createAuthToken(created.id, 'confirm_email', 24 * 60 * 60 * 1000);
      const sent = await mailer.send({
        to: email,
        subject: 'تأكيد حسابك في ICPC Hub',
        text: `أهلًا بيك في ICPC Hub. أكّد حسابك من الرابط ده:\n${config.PUBLIC_SITE_URL}/confirm-email?token=${token}`,
      });
      if (sent.status !== 'sent') {
        log.warn('auth.confirm_email_failed', { email_domain: emailDomain, reason: sent.status });
      }
    }
    return res.status(202).json(registerResponseBody());
  } catch (err) {
    next(err);
  }
});

authRouter.post('/confirm-email', registerLimiter, async (req, res, next) => {
  try {
    const userId = await consumeAuthToken(String(req.body?.token ?? ''), 'confirm_email');
    if (!userId) throw badRequest('رابط التأكيد انتهى أو مش صالح. سجّل من جديد أو اطلب رابطًا جديدًا.');
    const { error } = await db.from('users')
      .update({ email_confirmed_at: new Date().toISOString() })
      .eq('id', userId);
    if (error) throw error;
    await audit('auth.email_confirmed', { userId, ip: clientIp(req) });
    return res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/resend-confirmation', loginIpLimiter, optionalAuth, async (req, res, next) => {
  try {
    const signedInEmail = String(req.user?.email ?? '').trim().toLowerCase();
    const email = signedInEmail || String(req.body?.email ?? '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      throw badRequest('الإيميل مش صالح');
    }

    const user = await findUserByEmail(email);
    if (user && !user.email_confirmed_at) {
      const token = await createAuthToken(user.id, 'confirm_email', 24 * 60 * 60 * 1000);
      const sent = await mailer.send({
        to: email,
        subject: 'تأكيد حسابك في ICPC Hub',
        text: `أهلًا بيك في ICPC Hub. أكّد حسابك من الرابط ده:\n${config.PUBLIC_SITE_URL}/confirm-email?token=${token}`,
      });
      if (sent.status === 'error') {
        log.warn('auth.resend_confirmation_failed', {
          email_domain: email.split('@')[1],
          reason: String(sent.error ?? sent.status),
        });
        if (!signedInEmail) {
          return res.status(202).json({ message: 'لو الإيميل ده محتاج تأكيد، رسالة جديدة في الطريق.' });
        }
        throw unavailable(
          'email_delivery_failed',
          'الإيميل اتبعت للمزوّد بس الإرسال فشل — غالبًا عنوان البريد نفسه مش موجود أو النطاق غلط. راجع الإيميل أو كلّم الأدمن يفعّل حسابك يدويًا.',
        );
      }
    }

    if (!signedInEmail) {
      return res.status(202).json({ message: 'لو الإيميل ده محتاج تأكيد، رسالة جديدة في الطريق.' });
    }
    res.json({ sent: true, email, message: 'بعتنالك رسالة تأكيد جديدة. بص على البريد (وكمان الـspam).' });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/login', loginIpLimiter, async (req, res, next) => {
  try {
    const body = parse(loginSchema, req.body);
    const ip = clientIp(req);
    const email = body.email.toLowerCase();

    // F-02: عدّاد محاولات فاشلة على الحساب نفسه (مش الـ IP) — مهاجم بيوزّع
    // محاولاته على IPs كتير ماياخدش حصة جديدة من كل عنوان.
    //
    // مقصود إنه **مايرفضش قبل التحقق من الباسورد**: لو رفضنا قبلها، أي حد
    // يعرف إيميل الضحية يقفل حسابها بلا ما يحتاج باسورد (نفس السبب اللي
    // خلّى قفل (إيميل+IP) ما يرفضش الباسورد الصح). التطبيق هنا:
    //   • الباسورد الصح بيعدي دايمًا وبيصفّر العدادات.
    //   • الفشل بعد السقف بيرد 429 فورًا — يعني التخمين بيقف عند السقف
    //     مهما بدّل المهاجم عنوانه.
    const lock = await loginThrottle.check(email, ip);

    // عدّاد الإيميل لوحده: بيبطّئ المحاولات الموزّعة على IPs مختلفة (من غير قفل).
    const emailDelay = (await loginEmailThrottle.check(email)).delayMs;

    // القفل مش بيرفض الباسورد الصح.
    // قبل كده كان أي قفل (إيميل+IP) بيرد 429 قبل ما يبص على الباسورد أصلًا،
    // فصاحب الحساب على شبكة مشتركة (قاعة/كامبس) يقدر يتقفل بره حسابه بـ 5
    // محاولات غلط من حد تاني على نفس الـIP. دلوقتي بنتحقق دايمًا، بتأخير
    // قصير محدود لو القفل شغال — والباسورد الصح بيعدي.
    const delay = preCheckDelayMs({ lock, emailDelayMs: emailDelay });
    if (delay) await sleep(delay);

    const checkCredentials = credentialsCheckFor(req, defaultVerifyCredentials);
    const { user, ok: passwordOk } = await checkCredentials(email, body.password);

    if (!passwordOk) {
      const state = await loginThrottle.fail(email, ip);
      await loginEmailThrottle.fail(email);
      const accountState = await loginAccountLimiter.fail(email);
      await audit('auth.login_failed', { ip, meta: { email_domain: email.split('@')[1] } });
      log.warn('auth.login_failed', { ip, email_domain: email.split('@')[1] });
      // كان مقفول أصلًا أو القفل اشتغل دلوقتي: الرد 429 في الحالتين.
      // عدّاد الحساب كمان بيرد 429 فورًا لما يوصل سقفه.
      const status = failureStatus({ wasLocked: lock.locked, nowLocked: state.locked });
      if (status === 429 || accountState.limited) {
        await securityEvent(lock.locked ? 'auth.login_locked' : 'auth.bruteforce_suspected', {
          email_domain: email.split('@')[1],
          ip,
          lockout_ms: state.retryAfterMs || lock.retryAfterMs,
          account_limited: accountState.limited,
          account_failures: accountState.hits,
        });
        throw tooMany(LOCKED_MESSAGE, {
          retry_after_ms: state.retryAfterMs || lock.retryAfterMs || accountState.retryAfterMs,
        });
      }
      throw unauthorized('الإيميل أو الباسورد غلط');
    }

    // دخل بكلمة صح وهو مقفول = صاحب الحساب مش مهاجم: بنفك القفل ونسجل الحدث.
    if (lock.locked) {
      await securityEvent('auth.login_locked_owner_ok', {
        email_domain: email.split('@')[1], ip, lockout_ms: lock.retryAfterMs,
      });
    }

    if (!user.email_confirmed_at) {
      await audit('auth.login_unconfirmed', { userId: user.id, ip, meta: { email_domain: email.split('@')[1] } });
      return res.status(403).json({
        error: {
          code: 'email_not_confirmed',
          message: 'لازم تأكد إيميلك الأول. افتح الرسالة اللي بعتناها على بريدك، أو اطلب واحدة جديدة.',
          resend: '/api/auth/resend-confirmation',
        },
      });
    }

    await loginThrottle.reset(email, ip);
    await loginEmailThrottle.reset(email);
    await loginAccountLimiter.reset(email);
    await audit('auth.login', { userId: user.id, ip });
    log.info('auth.login', { user_id: user.id, ip });

    const issue = sessionIssuerFor(req, issueSession);
    res.json({
      user: { id: user.id, email: user.email, role: user.role },
      session: await issue(user),
    });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/forgot-password', loginIpLimiter, forgotEmailLimiter, async (req, res, next) => {
  try {
    const body = parse(forgotPasswordSchema, req.body);
    const ip = clientIp(req);
    const email = body.email.toLowerCase();
    const user = await findUserByEmail(email);
    if (user) {
      const token = await createAuthToken(user.id, 'reset_password', 60 * 60 * 1000);
      // نفس شكل رابط الواجهة الحالي: التوكن في هاش صفحة reset-password.
      const link = `${config.PUBLIC_SITE_URL}/reset-password#access_token=${token}&refresh_token=reset`;
      const sent = await mailer.send({
        to: email,
        subject: 'إعادة تعيين كلمة المرور في ICPC Hub',
        text: `طلبت إعادة تعيين كلمة المرور. افتح الرابط ده وحدد كلمة مرور جديدة:\n${link}`,
      });
      if (sent.status !== 'sent') {
        log.warn('auth.reset_request_failed', { ip, email_domain: email.split('@')[1], reason: sent.status });
      }
    }
    await audit('auth.password_reset_requested', { ip, meta: { email_domain: email.split('@')[1] } });
    return res.status(202).json({ message: RESET_REQUEST_MESSAGE });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/reset-password', registerLimiter, async (req, res, next) => {
  try {
    const body = parse(resetPasswordSchema, req.body);
    const ip = clientIp(req);
    const userId = await consumeAuthToken(body.access_token, 'reset_password');
    if (!userId) {
      throw badRequest('الرابط انتهى أو مش صالح. اطلب رابط جديد من صفحة نسيت كلمة المرور.');
    }
    const { data: user, error } = await db.from('users')
      .update({ password_hash: await hashPassword(body.password) })
      .eq('id', userId)
      .select('id, email')
      .single();
    if (error) throw error;
    await revokeAllSessions(userId);
    await audit('auth.password_reset', { userId, ip });
    return res.json({ ok: true, email: user?.email ?? null });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/refresh', refreshLimiter, async (req, res, next) => {
  try {
    const body = parse(refreshSchema, req.body);
    const refreshed = await refreshSession(body.refresh_token);
    if (!refreshed) throw unauthorized('الجلسة انتهت، سجل دخول تاني');
    res.json({ session: refreshed.session });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/logout', requireAuth, async (req, res, next) => {
  try {
    await revokeRefreshToken(req.body?.refresh_token);
    await audit('auth.logout', { userId: req.user.id, ip: clientIp(req) });
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

authRouter.post('/coach-request', requireAuth, teamActionLimiter, async (req, res, next) => {
  try {
    if (req.user.role !== 'student') {
      throw conflict('حسابك دوره مش طالب — دور المدرب مفعّل عندك بالفعل أو أعلى');
    }

    const { data: existing, error } = await db
      .from('audit_log')
      .select('id')
      .eq('user_id', req.user.id)
      .eq('action', 'coach.requested')
      .limit(1);
    if (error) throw error;
    if (existing?.length) {
      throw conflict('طلب دور المدرب اتبعت قبل كده — الأدمن بيراجعه من لوحة الإدارة');
    }

    await audit('coach.requested', {
      userId: req.user.id,
      ip: clientIp(req),
      meta: { current_role: req.user.role },
    });
    res.status(201).json({ requested: true });
  } catch (err) {
    next(err);
  }
});

function publicMeUser(user) {
  return {
    id: user.id,
    email: user.email,
    handle: user.handle,
    name: user.name,
    role: user.role,
    university: user.university,
    faculty: user.faculty,
    avatar_url: user.avatar_url ?? null,
    created_at: user.created_at,
  };
}

authRouter.get('/me', requireAuth, (req, res) => {
  res.json({ user: publicMeUser(req.user) });
});

authRouter.patch('/me', requireAuth, teamActionLimiter, async (req, res, next) => {
  try {
    const body = parse(profileUpdateSchema, req.body);
    const updates = {};

    if (body.name !== undefined) {
      const cleaned = cleanText(body.name, { max: 80, multiline: false });
      if (!cleaned) throw badRequest('الاسم مطلوب');
      updates.name = cleaned;
    }

    if (body.handle !== undefined) {
      const existingHandle = await db.query(
        'select id from public.users where lower(handle) = lower($1) and id <> $2 limit 1',
        [body.handle, req.user.id],
      );
      if (existingHandle.rows?.length) {
        throw conflict('اسم المستخدم ده محجوز، اختار اسم تاني');
      }
      updates.handle = body.handle;
    }

    if (body.university !== undefined) {
      updates.university = body.university
        ? cleanText(body.university, { max: 120, multiline: false }) || null
        : null;
    }

    if (body.faculty !== undefined) {
      updates.faculty = body.faculty
        ? cleanText(body.faculty, { max: 120, multiline: false }) || null
        : null;
    }

    if (body.avatar_url !== undefined) {
      const check = validateAvatarInput(body.avatar_url);
      if (!check.ok) throw badRequest(check.message);
      updates.avatar_url = check.value;
    }

    // الدور مايتغيّرش من الملف الشخصي: القرار في profileRole.js، ولو الطلب
    // بيغيّر الدور فعلاً بنرفضه بدل ما نعدّله. المسار المسموح: coach-request
    // (طلب) + PATCH /api/admin/users/:id/role (موافقة أدمن).
    if (body.role !== undefined) {
      const decision = profileRoleDecision({
        currentRole: req.user.role,
        requestedRole: body.role,
        isAdmin: req.user.role === 'admin',
      });
      if (!decision.ok) throw forbidden(decision.message);
      if (decision.apply) updates.role = body.role;
    }

    if (Object.keys(updates).length === 0) {
      return res.json({ user: publicMeUser(req.user) });
    }

    const { data: updated, error } = await db
      .from('users')
      .update(updates)
      .eq('id', req.user.id)
      .select('id, email, handle, name, role, university, faculty, avatar_url, created_at')
      .single();

    if (error) {
      if (error.code === '23505') {
        throw conflict('اسم المستخدم ده محجوز، اختار اسم تاني');
      }
      throw error;
    }

    await audit('profile.updated', {
      userId: req.user.id,
      ip: clientIp(req),
      meta: { fields: Object.keys(updates) },
    });

    res.json({ user: updated });
  } catch (err) {
    next(err);
  }
});

/**
 * حذف الحساب نهائيًا — من صاحب الحساب نفسه وبس.
 *
 * الحذف بيتطلب 3 حاجات مع بعض:
 *   1. كلمة المرور الحالية، عشان جهاز مفتوح مش يبقى كفاية لحذف حساب.
 *   2. كلمة تأكيد (DELETE) مكتوبة بإيد المستخدم.
 *   3. مفيش فريق باسمه كمدرب — teams.coach_id عنده ON DELETE RESTRICT،
 *      فالسيرفر بيرفض برسالة واضحة بدل ما يفشل بخطأ قاعدة بيانات.
 *
 * الباقي كله بيتشال مع الحساب بالـ cascade: التسليمات، عضوية الفرق،
 * المنشورات، والمراجعات.
 */
authRouter.post('/delete-account', loginIpLimiter, requireAuth, async (req, res, next) => {
  try {
    const password = String(req.body?.password ?? '');
    const confirm = String(req.body?.confirm ?? '').trim();
    const ip = clientIp(req);

    const check = validateDeleteRequest({ password, confirm });
    if (!check.ok) {
      return res.status(400).json({ error: { code: 'validation_error', message: check.message } });
    }
    if (!req.user?.email) {
      return res.status(400).json({
        error: { code: 'validation_error', message: 'مش قادرين نتأكد من الإيميل، سجّل الدخول تاني وجرّب.' },
      });
    }

    const account = await findUserByEmail(req.user.email);
    if (account && !account.password_hash) {
      return res.status(400).json({
        error: {
          code: 'password_not_set',
          message: 'الحساب ده مسجّل بحساب خارجي ومالوش كلمة مرور بعد — استخدم "نسيت كلمة المرور" لتعيين كلمة مرور أولًا ثم احذف الحساب.',
        },
      });
    }
    const passwordOk = account ? await verifyPassword(password, account.password_hash) : false;
    if (!passwordOk) {
      await audit('auth.delete_account_wrong_password', { userId: req.user.id, ip });
      return res.status(400).json({
        error: { code: 'invalid_credentials', message: 'كلمة المرور غلط.' },
      });
    }

    const { data: teams, error: teamsError } = await db
      .from('teams')
      .select('id, name')
      .eq('coach_id', req.user.id);
    if (teamsError) throw teamsError;
    const blocked = teamBlockMessage(teams);
    if (blocked) {
      return res.status(409).json({ error: { code: 'team_owned', message: blocked } });
    }

    await revokeAllSessions(req.user.id);
    const { error: deleteError } = await db.from('users').delete().eq('id', req.user.id);
    if (deleteError) throw deleteError;

    await audit('auth.account_deleted', { userId: req.user.id, ip });
    securityEvent('auth.account_deleted', { user_id: req.user.id, ip });
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

// ---- OAuth 2.0 (Google / GitHub) --------------------------------------------

const SUPPORTED_OAUTH_PROVIDERS = new Set(['google', 'github']);

function oauthSiteUrl() {
  return String(config.PUBLIC_SITE_URL || 'https://icpc-hub.vercel.app').replace(/\/+$/, '');
}

function clearOAuthCookieHeader() {
  const secure = config.NODE_ENV === 'production' ? '; Secure' : '';
  return `${OAUTH_COOKIE_NAME}=; HttpOnly; SameSite=Lax; Path=/api/auth/oauth; Max-Age=0${secure}`;
}

authRouter.get('/oauth/providers', (_req, res) => {
  res.json(configuredOAuthProviders());
});

authRouter.get('/oauth/:provider', loginIpLimiter, async (req, res, next) => {
  try {
    const provider = String(req.params.provider || '').toLowerCase();
    const available = configuredOAuthProviders();
    if (!SUPPORTED_OAUTH_PROVIDERS.has(provider) || available[provider] !== true) {
      throw badRequest('مزوّد الدخول ده مش مفعّل حاليًا');
    }

    const nonce = randomBytes(16).toString('base64url');
    const state = signOAuthState({ provider, nonce, ttlSeconds: OAUTH_STATE_TTL_SECONDS });
    // F-03: نحسب الـ redirect_uri قبل أي كتابة/كوكي — لو الإعداد ناقص في
    // الإنتاج، callbackUrlFor بيرمي، والطلب بيرفض بدل ما يبدأ تدفق OAuth
    // بـ redirect_uri مبني على Host هيدر العميل.
    const redirectUri = callbackUrlFor(req, provider);
    await persistOAuthState(provider, nonce);
    const secure = config.NODE_ENV === 'production' ? '; Secure' : '';

    res.setHeader(
      'Set-Cookie',
      `${OAUTH_COOKIE_NAME}=${nonce}; HttpOnly; SameSite=Lax; Path=/api/auth/oauth; Max-Age=600${secure}`,
    );
    res.redirect(302, buildAuthorizeUrl(provider, { redirectUri, state }));
  } catch (err) {
    next(err);
  }
});

authRouter.get('/oauth/:provider/callback', async (req, res) => {
  const provider = String(req.params.provider || '').toLowerCase();
  const failRedirect = (code) => {
    res.setHeader('Set-Cookie', clearOAuthCookieHeader());
    return res.redirect(302, `${oauthSiteUrl()}/login?oauth_error=${encodeURIComponent(code)}`);
  };

  try {
    const available = configuredOAuthProviders();
    if (!SUPPORTED_OAUTH_PROVIDERS.has(provider) || available[provider] !== true) {
      return failRedirect('unavailable');
    }

    const code = String(req.query.code ?? '');
    const state = String(req.query.state ?? '');
    const cookieNonce = parseCookie(req.headers.cookie, OAUTH_COOKIE_NAME);
    res.setHeader('Set-Cookie', clearOAuthCookieHeader());

    if (!verifyOAuthState(state, { expectedProvider: provider, expectedNonce: cookieNonce })) {
      return failRedirect('invalid_state');
    }
    if (!await consumeOAuthState(provider, cookieNonce)) {
      return failRedirect('invalid_state');
    }
    if (req.query.error) {
      return failRedirect(String(req.query.error) === 'access_denied' ? 'cancelled' : 'failed');
    }
    if (!code) return failRedirect('failed');

    const profile = await fetchOAuthProfile(provider, {
      code,
      redirectUri: callbackUrlFor(req, provider),
    });
    const user = await resolveOAuthUser(profile);
    const exchangeCode = await createAuthToken(user.id, 'oauth_exchange', 60 * 1000);

    await audit('auth.oauth_login', { userId: user.id, ip: clientIp(req), meta: { provider } });
    log.info('auth.oauth_login', { user_id: user.id, provider });

    return res.redirect(302, `${oauthSiteUrl()}/login?oauth_code=${encodeURIComponent(exchangeCode)}`);
  } catch (err) {
    log.warn('auth.oauth_callback_failed', { provider, error: String(err?.message ?? err) });
    return failRedirect(err?.code === 'oauth_account_link_required' ? 'account_exists_password' : 'failed');
  }
});

authRouter.post('/oauth/exchange', loginIpLimiter, async (req, res, next) => {
  try {
    const code = String(req.body?.code ?? '').trim();
    if (code.length < 10 || code.length > 200) {
      throw unauthorized('رمز الدخول انتهى أو مش صالح، جرّب تاني');
    }

    const userId = await consumeAuthToken(code, 'oauth_exchange');
    if (!userId) {
      throw unauthorized('رمز الدخول انتهى أو مش صالح، جرّب تاني');
    }

    const { data: user, error } = await db
      .from('users')
      .select('id, email, role')
      .eq('id', userId)
      .maybeSingle();
    if (error) throw error;
    if (!user) throw unauthorized('الحساب مش موجود');

    res.json({
      user: { id: user.id, email: user.email, role: user.role },
      session: await issueSession(user),
    });
  } catch (err) {
    next(err);
  }
});
