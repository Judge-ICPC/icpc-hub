import { useEffect, useRef, useState } from 'react';
import { Navigate, useLocation, useSearchParams } from 'react-router-dom';
import { getSession, subscribeSession } from '../lib/session.js';
import { HYDRATING, SIGNED_IN, freshLandingPath, redirectForAuthenticated, sessionPhase } from '../lib/authRouting.js';
import { me } from '../lib/endpoints.js';
import { useT } from '../i18n/index.js';

/**
 * حالة الجلسة الحية للحرّاس: الجلسة بتتقرأ متزامنة من التخزين في أول رندر
 * (فمفيش وميض لاندنج أو فورم دخول بعد الريلود)، وبتتحدّث مع أي تغيير
 * جلسة. لو فيه توكنات من غير بيانات مستخدم (جلسة جزئية في حالة
 * hydrating)، بنحاول نكملها بـ /api/auth/me مرة واحدة؛ نجاحها بيحدّث
 * الجلسة عبر الاشتراك، وفشلها (شبكة وقعت مثلًا) بيخلّي الحارس يعامل
 * الزائر كغير مسجّل بدل ما يعلّق على شاشة تحميل.
 */
export function useSessionState() {
  const [session, setSession] = useState(() => getSession());
  const [hydrationFailed, setHydrationFailed] = useState(false);
  const triedHydrationRef = useRef(false);
  const phase = sessionPhase(session);

  useEffect(() => subscribeSession(() => setSession(getSession())), []);

  useEffect(() => {
    if (phase !== HYDRATING || triedHydrationRef.current) return undefined;
    triedHydrationRef.current = true;
    let alive = true;
    me().catch(() => {
      if (alive) setHydrationFailed(true);
    });
    return () => {
      alive = false;
    };
  }, [phase]);

  return { session, phase, hydrating: phase === HYDRATING && !hydrationFailed };
}

function HydratingPlaceholder() {
  const t = useT();
  return (
    <div className="route-loading" role="status">
      {t('جاري التحميل…')}
    </div>
  );
}

/**
 * حارس المسارات الخاصة في الواجهة: أي زائر غير مسجّل يتوجّه إلى
 * صفحة تسجيل الدخول مع حفظ وجهته الأصلية في ?next=...
 */
export default function RequireAuth({ children }) {
  const { pathname, search } = useLocation();
  const { phase, hydrating } = useSessionState();

  if (hydrating) return <HydratingPlaceholder />;

  if (phase !== SIGNED_IN) {
    const target = `${pathname}${search || ''}`;
    return <Navigate to={`/login?next=${encodeURIComponent(target)}`} replace />;
  }

  return children;
}

/**
 * حارس صفحات الضيوف ('/' و'/login' والإنشاء اللي جواه): المستخدم
 * المسجّل أصلًا بيتحوّل فورًا لصفحته الرئيسية للعمل بدل ما يعيد
 * تسجيل الدخول أو يشوف اللاندنج. رجوع OAuth (`?oauth_code`) مستثنى:
 * صفحة الدخول لازم تكمّل استبدال الكود وتحفظ الجلسة الجديدة بنفسها.
 */
export function RequireGuest({ children }) {
  const [searchParams] = useSearchParams();
  const { session, phase, hydrating } = useSessionState();

  if (hydrating) return <HydratingPlaceholder />;

  const hasOAuthReturn = searchParams.has('oauth_code') || searchParams.has('oauth_error');
  if (phase === SIGNED_IN && !hasOAuthReturn) {
    // حساب لسه اتعمل: صفحة الدخول سجّلت وجهته (ابدأ من هنا) قبل ما الجلسة
    // تتخزن، فالحارس بيكمّل عليها بدل ما يوديه البيت الرئيسي ويلغيها.
    const fresh = freshLandingPath(window.sessionStorage);
    const target = redirectForAuthenticated({ session, next: searchParams.get('next') ?? fresh });
    if (target) return <Navigate to={target} replace />;
  }

  return children;
}
