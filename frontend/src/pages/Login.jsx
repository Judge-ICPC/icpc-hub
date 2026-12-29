import { useEffect, useRef, useState } from 'react';
import Brand from '../components/Brand';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import RolePicker from '../components/RolePicker';
import {
  IconCheck,
  IconBolt,
  IconEye,
  IconTarget,
  IconUsers,
  IconUser,
  IconLock,
  IconArrow,
  IconAlert,
  IconGraduationCap,
} from '../components/Icons';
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
import { EGYPT_UNIVERSITIES } from '../lib/universities.js';
import { useT } from '../i18n/index.js';
import { markFreshLanding, postLoginPath } from '../lib/authRouting.js';
import { afterRegisterPath } from '../lib/roles.js';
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
    text: 'تلميحات تدريجية بدل الحل الجاهز — كل تلميح بيفتح خطوة تفكير، مش بيحرق المسألة.',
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

const fieldIconBase = {
  width: 17,
  height: 17,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.8,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
};

function MailIcon() {
  return (
    <svg {...fieldIconBase}>
      <rect width="20" height="16" x="2" y="4" rx="2" />
      <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
    </svg>
  );
}

function AtIcon() {
  return (
    <svg {...fieldIconBase}>
      <circle cx="12" cy="12" r="4" />
      <path d="M16 8v5a3 3 0 0 0 6 0v-1a10 10 0 1 0-3.92 7.94" />
    </svg>
  );
}

/** قوة كلمة المرور (0–4) — مؤشر بصري بس، التحقق الحقيقي في validateRegisterForm. */
function passwordStrength(pw) {
  let s = 0;
  if (pw.length >= 10) s++;
  if (pw.length >= 14) s++;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) s++;
  if (/\d/.test(pw) && /[^A-Za-z0-9]/.test(pw)) s++;
  return Math.min(4, s);
}

const STRENGTH_LABELS = ['ضعيفة', 'متوسطة', 'قوية', 'قوية جدًا'];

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
  const [capsLock, setCapsLock] = useState(false);
  const emailRef = useRef(null);

  // تركيز تلقائي على الديسكتوب بس — في الموبايل بيفتح الكيبورد ويغطي الفورم
  useEffect(() => {
    if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
      emailRef.current?.focus({ preventScroll: true });
    }
  }, []);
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

  const goToApp = (user, { fresh = false } = {}) => {
    navigate(postLoginPath(user, searchParams.get('next'), { fresh }), { replace: true });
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

      // الوجهة بتتسجّل قبل ما الجلسة تتخزن، لأن حارس صفحة الضيوف بيعمل
      // ريدايركت للبيت الرئيسي أول ما يشوف جلسة — وده كان بيلغي «ابدأ من هنا».
      markFreshLanding(window.sessionStorage, afterRegisterPath(result.user?.role));
      goToApp(result.user, { fresh: true });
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

  const strength = Math.max(1, passwordStrength(password));

  // قائمة الجامعة المنسدلة: بحث فوري بالعربي أو الإنجليزي، والكتابة اليدوية
  // مسموحة دايمًا (القيمة بتتحفظ زي ما هي لو مش من القائمة).
  const [uniOpen, setUniOpen] = useState(false);
  const [uniHi, setUniHi] = useState(0);
  const uniQuery = university.trim().toLowerCase();
  const uniFiltered = uniQuery
    ? EGYPT_UNIVERSITIES.filter(
        (u) => u.value.includes(uniQuery) || u.label.toLowerCase().includes(uniQuery),
      )
    : EGYPT_UNIVERSITIES;
  const selectUni = (value) => {
    setUniversity(value);
    setUniOpen(false);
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
          <Link to="/" className="auth__brand-link" aria-label={t('العودة للرئيسية')}>
            <Brand variant="stacked" />
          </Link>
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
          <Link to="/" className="auth__brand-link" aria-label={t('العودة للرئيسية')}>
            <Brand variant="lockup" />
          </Link>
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

          {(oauthProviders.google || oauthProviders.github) && (
            <>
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
              <div className="auth-divider">{t('أو')}</div>
            </>
          )}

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
              {mode === 'login' &&
                (reduceMotion ? (
                  <span className="auth-tab__pill" />
                ) : (
                  <motion.span
                    className="auth-tab__pill"
                    layoutId="authTabPill"
                    initial={false}
                    transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                  />
                ))}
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
              {mode === 'register' &&
                (reduceMotion ? (
                  <span className="auth-tab__pill" />
                ) : (
                  <motion.span
                    className="auth-tab__pill"
                    layoutId="authTabPill"
                    initial={false}
                    transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                  />
                ))}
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
                <span className="field__control">
                  <span className="field__icon" aria-hidden="true">
                    <IconUser width={17} height={17} />
                  </span>
                  <input
                    className="input"
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={t('معتز محمد')}
                    autoComplete="name"
                    required
                  />
                </span>
              </label>

              <label className="field">
                <span className="field__label">
                  {t('اسم المستخدم (اللي بيظهر في لينك ملفك)')} · {t('اختياري')}
                </span>
                <span className="field__control">
                  <span className="field__icon" aria-hidden="true">
                    <AtIcon />
                  </span>
                  <input
                    className="input"
                    type="text"
                    value={handle}
                    onChange={(e) => setHandle(e.target.value.toLowerCase())}
                    placeholder="moataz"
                    pattern="[a-z0-9_]{3,32}"
                    title={t('حروف إنجليزي صغيرة وأرقام و _ (3-32 حرف)')}
                  />
                </span>
                <span className="field__hinttext">{t('حروف إنجليزي صغيرة وأرقام و _ (3-32 حرف) — لو سبتها فاضية هنولّدلك واحد تلقائيًا.')}</span>
              </label>

              <div className="field">
                <span className="field__label" id="uni-label">
                  {t('الجامعة / الكلية')} · {t('اختياري')}
                </span>
                <div
                  className="uni-combo"
                  onBlur={(e) => {
                    if (!e.currentTarget.contains(e.relatedTarget)) setUniOpen(false);
                  }}
                >
                  <span className="field__control">
                    <span className="field__icon" aria-hidden="true">
                      <IconGraduationCap width={17} height={17} />
                    </span>
                    <input
                      className="input"
                      type="text"
                      value={university}
                      onChange={(e) => {
                        setUniversity(e.target.value);
                        setUniOpen(true);
                        setUniHi(0);
                      }}
                      onFocus={() => {
                        setUniOpen(true);
                        const idx = uniFiltered.findIndex((u) => u.value === university);
                        setUniHi(idx >= 0 ? idx : 0);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'ArrowDown') {
                          e.preventDefault();
                          if (!uniOpen) {
                            setUniOpen(true);
                            return;
                          }
                          setUniHi((h) => (h + 1) % Math.max(1, uniFiltered.length));
                        } else if (e.key === 'ArrowUp') {
                          e.preventDefault();
                          if (!uniOpen) {
                            setUniOpen(true);
                            return;
                          }
                          setUniHi(
                            (h) =>
                              (h - 1 + Math.max(1, uniFiltered.length)) %
                              Math.max(1, uniFiltered.length),
                          );
                        } else if (e.key === 'Enter' && uniOpen && uniFiltered[uniHi]) {
                          e.preventDefault();
                          selectUni(uniFiltered[uniHi].value);
                        } else if (e.key === 'Escape') {
                          setUniOpen(false);
                        }
                      }}
                      placeholder={t('جامعة عين شمس — حاسبات ومعلومات')}
                      role="combobox"
                      aria-haspopup="listbox"
                      aria-expanded={uniOpen}
                      aria-controls="uni-listbox"
                      aria-activedescendant={
                        uniOpen && uniFiltered[uniHi] ? `uni-opt-${uniHi}` : undefined
                      }
                      aria-labelledby="uni-label"
                      autoComplete="off"
                    />
                  </span>
                  {uniOpen && (
                    <div className="uni-combo__menu" role="listbox" id="uni-listbox">
                      {uniFiltered.length ? (
                        uniFiltered.map((u, i) => (
                          <button
                            type="button"
                            role="option"
                            id={`uni-opt-${i}`}
                            aria-selected={i === uniHi}
                            key={u.value}
                            className={`uni-combo__opt${i === uniHi ? ' uni-combo__opt--active' : ''}`}
                            onMouseEnter={() => setUniHi(i)}
                            onMouseDown={(e) => {
                              e.preventDefault();
                              selectUni(u.value);
                            }}
                          >
                            <span>{u.value}</span>
                            <span className="uni-combo__en">{u.label}</span>
                            {university === u.value && (
                              <span className="uni-combo__check">
                                <IconCheck width={15} height={15} />
                              </span>
                            )}
                          </button>
                        ))
                      ) : (
                        <div className="uni-combo__empty">{t('هيتحفظ زي ما كتبته')}</div>
                      )}
                      <div className="uni-combo__foot">{t('↑↓ تنقّل · Enter اختيار · Esc إغلاق')}</div>
                    </div>
                  )}
                </div>
              </div>
            </>
          )}

          <label className="field">
            <span className="field__label">{t('البريد الإلكتروني')}</span>
            <span className="field__control">
              <span className="field__icon" aria-hidden="true">
                <MailIcon />
              </span>
              <input
                className="input"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@university.edu.eg"
                autoComplete="email"
                ref={emailRef}
                required
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? 'auth-form-error' : undefined}
              />
            </span>
          </label>

          <label className="field">
            <span className="field__label">{t('كلمة المرور')}</span>
            <span className="field__pass">
              <span className="field__icon" aria-hidden="true">
                <IconLock width={17} height={17} />
              </span>
              <input
                className="input"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                onKeyDown={(e) => setCapsLock(e.getModifierState?.('CapsLock') ?? false)}
                onKeyUp={(e) => setCapsLock(e.getModifierState?.('CapsLock') ?? false)}
                onBlur={() => setCapsLock(false)}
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

          {capsLock && <p className="field__hint">{t('Caps Lock مفعّل — تأكد إن كلمة المرور مكتوبة صح')}</p>}

          {mode === 'register' && password && (
            <div className="pass-meter" aria-hidden="true">
              {[0, 1, 2, 3].map((i) => (
                <span
                  key={i}
                  className={`pass-meter__seg${i < strength ? ` pass-meter__seg--${strength}` : ''}`}
                />
              ))}
              <span className="pass-meter__label">
                {t('قوة كلمة المرور')}: {t(STRENGTH_LABELS[strength - 1])}
              </span>
            </div>
          )}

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
              <IconArrow className="auth-submit__arrow" width={17} height={17} />
            </button>
          </Magnetic>

          {notice && (
            <div className="auth-note auth-note--ok" role="status">
              <span className="auth-note__icon">
                <IconCheck width={16} height={16} />
              </span>
              <span>{t(notice)}</span>
            </div>
          )}

          {error && (
            <div className="auth-note auth-note--error" role="alert" id="auth-form-error">
              <span className="auth-note__icon">
                <IconAlert width={16} height={16} />
              </span>
              <span>
                {t(error)}
              </span>
            </div>
          )}

          {needsConfirm && (
            <div className="auth-note auth-note--ok">
              <span className="auth-note__icon">
                <IconCheck width={16} height={16} />
              </span>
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
