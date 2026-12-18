import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import Brand from '../components/Brand';
import { IconCheck } from '../components/Icons';
import { confirmEmail } from '../lib/endpoints.js';
import { useT } from '../i18n/index.js';

/**
 * تأكيد البريد الإلكتروني: يقرأ التوكن من `?token=` في الرابط ويبعته
 * للسيرفر (`POST /api/auth/confirm-email`) مرة واحدة.
 */
export default function ConfirmEmail() {
  const t = useT();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const token = (searchParams.get('token') ?? '').trim();
  const ranRef = useRef(false);

  const [status, setStatus] = useState(() => (token ? 'verifying' : 'error'));
  const [error, setError] = useState(() =>
    token ? null : t('رابط التأكيد ناقص أو مش صالح. سجّل من جديد أو اطلب رابطًا جديدًا.'),
  );

  useEffect(() => {
    if (!token || ranRef.current) return undefined;
    ranRef.current = true;
    let alive = true;
    let timer = null;

    confirmEmail(token)
      .then(() => {
        if (!alive) return;
        setStatus('done');
        timer = setTimeout(() => {
          navigate('/login?confirmed=1', { replace: true });
        }, 1200);
      })
      .catch((err) => {
        if (!alive) return;
        setStatus('error');
        setError(err?.message || t('رابط التأكيد انتهى أو مش صالح. سجّل من جديد أو اطلب رابطًا جديدًا.'));
      });

    return () => {
      alive = false;
      if (timer) clearTimeout(timer);
    };
  }, [token, navigate, t]);

  return (
    <div className="auth">
      <section className="auth__brand">
        <div className="auth__wordmark">
          <Link to="/" className="auth__brand-link" aria-label={t('العودة للرئيسية')}>
            <Brand variant="stacked" />
          </Link>
          <div className="auth__tagline">{t('منصة تدريب وإدارة مسابقات ICPC')}</div>
        </div>
        <h1 className="auth__headline">
          {t('تأكيد البريد الإلكتروني')} <em>{t('خطوة واحدة')}</em>{' '}
          {t('وبعدها حسابك جاهز للتدريب والمسابقات.')}
        </h1>
      </section>

      <section className="auth__panel">
        <div className="auth-mobile-brand">
          <Link to="/" className="auth__brand-link" aria-label={t('العودة للرئيسية')}>
            <Brand variant="lockup" />
          </Link>
        </div>
        <div className="auth-card">
          <div>
            <h2 className="auth-card__title">{t('تفعيل الحساب')}</h2>
            <p className="auth-card__sub">
              {status === 'verifying' && t('جاري تأكيد بريدك الإلكتروني…')}
              {status === 'done' && t('الإيميل اتأكد. تقدر تدخل دلوقتي.')}
              {status === 'error' && t('تعذر تأكيد البريد الإلكتروني.')}
            </p>
          </div>

          {status === 'done' && (
            <div className="auth-note" role="status">
              <span style={{ color: 'var(--accent)' }}>●</span>
              <span>{t('تم تفعيل حسابك بنجاح، جاري تحويلك لصفحة الدخول…')}</span>
            </div>
          )}

          {status === 'error' && error && (
            <div className="auth-note" role="alert">
              <span style={{ color: 'var(--hard)' }}>●</span>
              <span>{t(error)}</span>
            </div>
          )}

          <Link to={status === 'done' ? '/login?confirmed=1' : '/login'} className="btn btn--primary btn--block">
            {t('الانتقال لتسجيل الدخول')}
            <IconCheck width={16} height={16} />
          </Link>
        </div>
      </section>
    </div>
  );
}
