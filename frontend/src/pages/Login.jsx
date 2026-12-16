import { useEffect, useState } from 'react';
import Brand from '../components/Brand';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import RolePicker from '../components/RolePicker';
import { IconCheck, IconBolt, IconEye, IconTarget, IconUsers } from '../components/Icons';
import {
  adoptSession,
  exchangeOAuthCode,
  getOAuthProviders,
  login,
  oauthStartUrl,
  register,
  resendConfirmation,
} from '../lib/endpoints.js';
import { request } from '../lib/api.js';
import { registerIntro, registerNotice, showResendConfirmation } from '../lib/registerCopy.js';
import { validateLoginForm, validateRegisterForm } from '../lib/registerValidation.js';
import { useT } from '../i18n/index.js';
import { landingPathFor } from '../lib/roles.js';
import { safeNextPath } from '../lib/safeNext.js';
import { motion, useReducedMotion } from 'motion/react';
import { ConstellationCanvas, Magnetic } from '../components/MotionKit';

// نصوص القائمة بتتترجم وقت العرض (مش وقت تحميل الملف)
const points = [
  {
    icon: IconTarget,
    text: 'بنك مسائل مصنّف بالموضوع والمستوى، وكل مسألة بتوريك نسبة الحل قبل ما تبدأ.',
  },
  {
    icon: IconBolt,
    text: 'hints تدريجية بدل الحل الجاهز — كل تلميح بيفتح خطوة تفكير، مش بيحرق المسألة.',
  },
  {
    icon: IconUsers,
    text: 'المدرب بيشوف أداء الفريق كله من مكان واحد، والبيانات جاية من نفس تدريب الطلبة.',
  },
];

/** أرقام بفاصلة الآلاف زي اللاندنج (3,625 مش 3625). */
function fmt(value) {
  return Number.isFinite(value) ? value.toLocaleString('en-US') : '—';
}

function GoogleMark() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M12 10.2v3.9h5.5c-.24 1.25-.96 2.31-2.05 3.02l3.31 2.57c1.93-1.78 3.04-4.4 3.04-7.5 0-.72-.06-1.41-.19-2.09H12z"
      />
      <path
        fill="#34A853"
        d="M12 21c2.7 0 4.97-.9 6.63-2.43l-3.31-2.57c-.92.62-2.1.99-3.32.99-2.55 0-4.71-1.72-5.48-4.04H3.1v2.65A9.99 9.99 0 0 0 12 21z"
      />
      <path
        fill="#4A90E2"
        d="M6.52 12.95A5.99 5.99 0 0 1 6.2 11c0-.68.12-1.33.32-1.95V6.4H3.1A9.99 9.99 0 0 0 2 11c0 1.61.39 3.13 1.1 4.6l3.42-2.65z"
      />
      <path
        fill="#FBBC05"
        d="M12 5.01c1.47 0 2.79.51 3.83 1.5l2.87-2.87C16.96 2.02 14.7 1 12 1A9.99 9.99 0 0 0 3.1 6.4l3.42 2.65C7.29 6.73 9.45 5.01 12 5.01z"
      />
    </svg>
  );
}

function GitHubMark() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 2C6.48 2 2 6.59 2 12.25c0 4.53 2.87 8.37 6.84 9.73.5.09.68-.22.68-.49 0-.24-.01-.88-.01-1.73-2.78.62-3.37-1.37-3.37-1.37-.45-1.18-1.11-1.5-1.11-1.5-.91-.64.07-.63.07-.63 1 .07 1.53 1.06 1.53 1.06.89 1.57 2.34 1.12 2.91.85.09-.66.35-1.12.63-1.38-2.22-.26-4.56-1.14-4.56-5.08 0-1.12.39-2.04 1.03-2.76-.1-.26-.45-1.31.1-2.73 0 0 .84-.28 2.75 1.05A9.3 9.3 0 0 1 12 6.95c.85 0 1.71.12 2.51.35 1.91-1.33 2.75-1.05 2.75-1.05.55 1.42.2 2.47.1 2.73.64.72 1.03 1.64 1.03 2.76 0 3.95-2.34 4.82-4.57 5.07.36.32.68.94.68 1.9 0 1.37-.01 2.48-.01 2.82 0 .27.18.59.69.49A10.26 10.26 0 0 0 22 12.25C22 6.59 17.52 2 12 2z" />
    </svg>
  );
}

export default function Login() {
  const navigate = useNavigate();
  const t = useT();
  const reduceMotion = useReducedMotion();
  // أرقام المنصة بتتقرأ من الـ API وقت فتح الصفحة — مفيش رقم مكتوب في الكود،
  // وبتبقى «—» لو الـ API مش متاح بدل ما تعرض رقم قديم.
  const [stats, setStats] = useState(null);
  // إعدادات السيرفر: أهمها هل بيبعت رسائل تأكيد الإيميل فعلًا ولا لأ،
  // عشان نصوص التسجيل ماتوعدش المستخدم بحاجة مش جاية.
  const [flags, setFlags] = useState(null);
  useEffect(() => {
    let alive = true;
    request('/api/stats', { auth: false })
      .then((data) => {
        if (alive && data && Number.isFinite(data.problems)) setStats(data);
      })
      .catch(() => {});
    request('/api/features', { auth: false })
      .then((data) => {
        if (alive && data) setFlags(data);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);
  // الصفحة الرئيسية بتبعت `?mode=register&role=coach` على زرار "سجل كمدرب":
  // الاختيار بيتحدد فورًا هنا وممكن تغييره في أي وقت من الملف الشخصي.
  const [searchParams] = useSearchParams();
  const [mode, setMode] = useState(() => (searchParams.get('mode') === 'register' ? 'register' : 'login'));
  const [accountRole, setAccountRole] = useState(() => (searchParams.get('role') === 'coach' ? 'coach' : 'student'));
  const [remember, setRemember] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  // مفيش أي بيانات دخول مكتوبة في الكود: كل اللي بيوصل للمتصفح بيتشاف.
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [handle, setHandle] = useState('');
  const [university, setUniversity] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [needsConfirm, setNeedsConfirm] = useState(false);
  const [resendNote, setResendNote] = useState('');
  const [oauthProviders, setOauthProviders] = useState({ google: false, github: false });
  // لينك التأكيد في الإيميل بيرجع هنا بـ `?confirmed=1`، فنقول للطالب إن حسابه اتفتح.
  // وانتهاء الجلسة (تجديد التوكن فشل) بيرجع بـ `?expired=1` من App.jsx.
  const [notice, setNotice] = useState(() =>
    searchParams.get('confirmed') === '1'
      ? 'الإيميل اتأكد. تقدر تدخل دلوقتي.'
      : searchParams.get('expired') === '1'
        ? 'جلستك انتهت. سجّل دخول تاني عشان تكمل.'
        : null,
  );

  const goToApp = (user) => {
    const next = safeNextPath(searchParams.get('next'));
    navigate(next || landingPathFor(user?.role), { replace: true });
  };

  // رابط تأكيد الإيميل بيرجع بتوكنات جاهزة في الهاش (`type=signup`)، فبنستخدمها
  // على طول: اللي أكّد إيميله بيدخل من غير ما يكتب الإيميل والباسورد تاني.
  // روابط الاستعادة (`type=recovery`) مش بتتلمس هنا — صفحتها ليها.
  useEffect(() => {
    const raw = String(window.location.hash || '').replace(/^#/, '');
    if (!raw) return undefined;
    const params = new URLSearchParams(raw);
    const accessToken = params.get('access_token');
    if (!accessToken || params.get('type') === 'recovery') return undefined;

    let alive = true;
    setBusy(true);
    setNotice('بنجهّز حسابك…');
    adoptSession({
      access_token: accessToken,
      refresh_token: params.get('refresh_token'),
      expires_at: params.get('expires_at'),
    })
      .then((session) => {
        if (!alive) return;
        window.history.replaceState({}, '', window.location.pathname);
        goToApp(session.user);
      })
      .catch(() => {
        if (!alive) return;
        window.history.replaceState({}, '', window.location.pathname);
        setBusy(false);
        setNotice('الإيميل اتأكد. سجّل دخولك.');
      });

    return () => {
      alive = false;
    };
    // مرة واحدة عند فتح الصفحة
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    let alive = true;
    getOAuthProviders()
      .then((data) => {
        if (!alive || !data) return;
        setOauthProviders({
          google: Boolean(data.google),
          github: Boolean(data.github),
        });
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const oauthCode = params.get('oauth_code');
    const oauthError = params.get('oauth_error');
    if (!oauthCode && !oauthError) return undefined;

    if (oauthError) {
      window.history.replaceState({}, '', '/login');
      const msg =
        oauthError === 'cancelled'
          ? 'تم إلغاء تسجيل الدخول.'
          : oauthError === 'invalid_state'
            ? 'انتهت صلاحية محاولة الدخول، جرّب تاني.'
            : 'تعذر تسجيل الدخول بالحساب الخارجي، جرّب تاني.';
      setError(msg);
      return undefined;
    }

    let alive = true;
    setBusy(true);
    setNotice('جاري إكمال تسجيل الدخول…');
    exchangeOAuthCode(oauthCode, { remember: true })
      .then((session) => {
        window.history.replaceState({}, '', '/login');
        if (!alive) return;
        goToApp(session.user);
      })
      .catch((err) => {
        window.history.replaceState({}, '', '/login');
        if (!alive) return;
        setBusy(false);
        setNotice(null);
        setError(err?.message || 'تعذر تسجيل الدخول بالحساب الخارجي، جرّب تاني.');
      });

    return () => {
      alive = false;
    };
    // مرة واحدة عند الرجوع من OAuth callback
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      if (mode === 'login') {
        const missing = validateLoginForm({ email, password });
        if (missing) {
          setError(missing);
          return;
        }
        const session = await login({ email, password, remember });
        goToApp(session.user);
        return;
      }

      // تحقق محلي قبل أي نداء: نفس شروط السيرفر، بس برسالة عربية من قاموس
      // الموقع بدل رسالة المتصفح الإنجليزية.
      const invalid = validateRegisterForm({ name, handle, email, password });
      if (invalid) {
        setError(invalid);
        return;
      }

      const result = await register({
        email,
        password,
        name,
        handle: handle || undefined,
        university: university || undefined,
        role: accountRole,
        remember,
      });

      // الـ API بيرد 202 من غير جلسة: الحساب اتعمل. هل محتاج تأكيد إيميل؟
      // ده بيتحدد من إعداد السيرفر (flags.email_confirmation) — على سيرفر
      // مفيهوش مزوّد إيميل الحساب شغال فورًا ومفيش رسالة جاية.
      if (result?.needsEmailConfirmation) {
        setNotice(
          registerNotice({
            needsEmailConfirmation: true,
            emailConfirmation: flags?.email_confirmation,
            message: result.message,
          }),
        );
        setNeedsConfirm(showResendConfirmation({ emailConfirmation: flags?.email_confirmation }));
        setMode('login');
        setPassword('');
        return;
      }

      goToApp(result.user);
    } catch (err) {
      // إيميل مش متأكد: بنقول له يعمل إيه بدل «الإيميل أو الباسورد غلط».
      if (err?.code === 'email_not_confirmed') {
        setError(err.message || t('لازم تأكد إيميلك الأول'));
        setNeedsConfirm(true);
        return;
      }
      setError(
        err?.message ||
          t(mode === 'login' ? 'مش قادر أسجل دخول دلوقتي' : 'مش قادر أعمل الحساب دلوقتي'),
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth">
      <motion.section
        className="auth__brand"
        initial={reduceMotion ? false : { opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
      >
        <ConstellationCanvas className="auth__constellation" />
        <div className="auth__wordmark">
          <Brand variant="stacked" />
          <div className="auth__tagline">{t('منصة تدريب وإدارة مسابقات ICPC')}</div>
        </div>

        <h1 className="auth__headline">
          {t('من أول تدريب لحد')} <em>{t('المسابقة')}</em> {t('— رحلة واحدة، وبيانات واحدة بتنتقل معاك.')}
        </h1>

        <div className="auth__points">
          {points.map(({ icon: Icon, text }) => (
            <div className="auth__point" key={text}>
              <span className="auth__point-icon">
                <Icon width={15} height={15} />
              </span>
              <span>{t(text)}</span>
            </div>
          ))}
        </div>

        {stats && (
          <div className="auth__stats">
            <div className="auth__stat">
              <b className="num">{fmt(stats.problems)}</b>
              <span>{t('مسألة في البنك')}</span>
            </div>
            <div className="auth__stat">
              <b className="num">{fmt(stats.tests)}</b>
              <span>{t('اختبار بيتحسب عليه الحل')}</span>
            </div>
            {Number(stats.contests) > 0 ? (
              <div className="auth__stat">
                <b className="num">{fmt(stats.contests)}</b>
                <span>{t('مسابقة عامة')}</span>
              </div>
            ) : (
              <div className="auth__stat">
                <b className="num">3</b>
                <span>{t('لغات برمجة مدعومة')}</span>
              </div>
            )}
          </div>
        )}
      </motion.section>

      <section className="auth__panel">
        <div className="auth-mobile-brand">
          <Brand variant="lockup" />
        </div>
        <motion.form
          className="auth-card"
          onSubmit={submit}
          noValidate
          initial={reduceMotion ? false : { opacity: 0, y: 18, scale: 0.99 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.58, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
        >
          <div>
            <h2 className="auth-card__title">
              {mode === 'login' ? t('ادخل على حسابك') : t('اعمل حساب جديد')}
            </h2>
            <p className="auth-card__sub">
              {mode === 'login'
                ? t('سجّل دخولك وكمّل من المكان اللي وقفت عنده.')
                : t(registerIntro({ emailConfirmation: flags?.email_confirmation }))}
            </p>
          </div>

          <div className="auth-tabs" role="tablist" aria-label={t('الدخول أو إنشاء حساب')}>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'login'}
              className={`auth-tab ${mode === 'login' ? 'auth-tab--active' : ''}`}
              onClick={() => {
                setMode('login');
                setError(null);
              }}
            >
              {t('تسجيل الدخول')}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'register'}
              className={`auth-tab ${mode === 'register' ? 'auth-tab--active' : ''}`}
              onClick={() => {
                setMode('register');
                setError(null);
                setNotice(null);
              }}
            >
              {t('إنشاء حساب')}
            </button>
          </div>

          {mode === 'register' && (
            <>
              <div className="field">
                <span className="field__label">{t('نوع الحساب')}</span>
                <RolePicker value={accountRole} onChange={setAccountRole} />
              </div>

              <label className="field">
                <span className="field__label">{t('الاسم بالكامل')}</span>
                <input
                  className="input"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={t('معتز محمد')}
                  autoComplete="name"
                  required
                />
              </label>

              <label className="field">
                <span className="field__label">{t('اسم المستخدم (handle)')}</span>
                <input
                  className="input"
                  type="text"
                  value={handle}
                  onChange={(e) => setHandle(e.target.value.toLowerCase())}
                  placeholder="moataz"
                  pattern="[a-z0-9_]{3,32}"
                  title={t('حروف إنجليزي صغيرة وأرقام و _ (3-32 حرف)')}
                />
              </label>

              <label className="field">
                <span className="field__label">{t('الجامعة / الكلية')}</span>
                <input
                  className="input"
                  type="text"
                  value={university}
                  onChange={(e) => setUniversity(e.target.value)}
                  placeholder={t('جامعة عين شمس — حاسبات ومعلومات')}
                />
              </label>
            </>
          )}

          <label className="field">
            <span className="field__label">{t('البريد الإلكتروني')}</span>
            <input
              className="input"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@university.edu.eg"
              autoComplete="email"
              required
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? 'auth-form-error' : undefined}
            />
          </label>

          <label className="field">
            <span className="field__label">{t('كلمة المرور')}</span>
            <span className="field__pass">
              <input
                className="input"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                minLength={mode === 'register' ? 10 : 1}
                required
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? 'auth-form-error' : undefined}
              />
              <button
                type="button"
                className="field__pass-btn"
                aria-label={t(showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور')}
                aria-pressed={showPassword}
                onClick={(e) => {
                  e.preventDefault();
                  setShowPassword((v) => !v);
                }}
              >
                <IconEye width={17} height={17} />
              </button>
            </span>
          </label>

          <div className="auth-row">
            <label className="check">
              <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
              <span>{t('افتكرني على الجهاز ده')}</span>
            </label>
            {mode === 'login' && (
              <Link to="/forgot-password" className="auth-row__link">
                {t('نسيت كلمة المرور؟')}
              </Link>
            )}
          </div>

          <Magnetic className="auth-submit" strength={0.14} max={5}>
            <button className="btn btn--primary btn--block" type="submit" disabled={busy}>
              {busy ? t('لحظة…') : mode === 'login' ? t('تسجيل الدخول') : t('إنشاء الحساب')}
              <IconCheck width={16} height={16} />
            </button>
          </Magnetic>

          {(oauthProviders.google || oauthProviders.github) && (
            <>
              <div className="auth-divider">{t('أو')}</div>
              <div className="auth-oauth">
                {oauthProviders.google && (
                  <a
                    className={`auth-oauth__btn${busy ? ' auth-oauth__btn--disabled' : ''}`}
                    href={oauthStartUrl('google')}
                    aria-disabled={busy || undefined}
                    onClick={(e) => {
                      if (busy) e.preventDefault();
                    }}
                  >
                    <GoogleMark />
                    <span>{t('المتابعة بـ Google')}</span>
                  </a>
                )}
                {oauthProviders.github && (
                  <a
                    className={`auth-oauth__btn${busy ? ' auth-oauth__btn--disabled' : ''}`}
                    href={oauthStartUrl('github')}
                    aria-disabled={busy || undefined}
                    onClick={(e) => {
                      if (busy) e.preventDefault();
                    }}
                  >
                    <GitHubMark />
                    <span>{t('المتابعة بـ GitHub')}</span>
                  </a>
                )}
              </div>
            </>
          )}

          {notice && (
            <div className="auth-note" role="status">
              <span style={{ color: 'var(--accent)' }}>●</span>
              <span>{t(notice)}</span>
            </div>
          )}

          {error && (
            <div className="auth-note" role="alert" id="auth-form-error">
              <span style={{ color: 'var(--hard)' }}>●</span>
              <span>
                {t(error)}
              </span>
            </div>
          )}

          {needsConfirm && (
            <div className="auth-note">
              <span style={{ color: 'var(--accent)' }}>●</span>
              <span>
                {resendNote ? t(resendNote) : t('لسه مستلمتش الرسالة؟')}{' '}
                {!resendNote && (
                  <button
                    type="button"
                    style={{ background: 'none', border: 0, color: 'var(--accent)', cursor: 'pointer', textDecoration: 'underline', padding: 0, font: 'inherit' }}
                    disabled={busy}
                    onClick={async () => {
                      setBusy(true);
                      try {
                        await resendConfirmation(email);
                        setResendNote('بعتنالك رسالة تأكيد جديدة. بص على البريد (وكمان الـ spam).');
                      } catch {
                        setResendNote('مش قادر أبعت الرسالة دلوقتي. جرّب تاني بعد شوية.');
                      } finally {
                        setBusy(false);
                      }
                    }}
                  >
                    {t('ابعتلي رسالة تأكيد تانية')}
                  </button>
                )}
              </span>
            </div>
          )}

          <p className="auth-legal">
            {t('بالمتابعة أنت توافق على')}{' '}
            <Link to="/terms">{t('شروط الاستخدام')}</Link>{' '}
            {t('و')}{' '}
            <Link to="/privacy">{t('سياسة الخصوصية')}</Link>.
          </p>
        </motion.form>
      </section>
    </div>
  );
}
