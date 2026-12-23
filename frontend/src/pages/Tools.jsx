import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import PublicShell from '../components/PublicShell';
import {
  IconArrow,
  IconChartDuo,
  IconCheck,
  IconCode,
  IconCompassDuo,
  IconEye,
  IconGraphDuo,
  IconLock,
  IconRepeatDuo,
  IconSearch,
  IconShield,
  IconSwordDuo,
  IconTarget,
  IconTrophyDuo,
  IconWrench,
} from '../components/Icons';
import { ConstellationCanvas, NumberTicker } from '../components/MotionKit';
import {
  completeCfVerify,
  getCfDna,
  getCfVerifyStatus,
  runCfAuthStudio,
  startCfVerify,
  unlinkCfVerify,
} from '../lib/endpoints.js';
import { buildBookmarkletHref, buildDnaSummaryText, cfRankTone } from '../lib/cfTools.js';
import { safeHref } from '../lib/safeHref.js';
import { currentUser, subscribeSession } from '../lib/session.js';
import { difficultyAr } from '../lib/uiMaps.js';
import { useLanguage, useT } from '../i18n/index.js';
import '../styles/tools.css';

const QUICK_HANDLES = ['tourist', 'Benq', 'jiangly'];

const DIRECTORY_TOOLS = [
  {
    to: '/cf-postmortem',
    icon: IconTrophyDuo,
    title: 'تحليل جولة Codeforces',
    desc: 'خريطة زمنية للتسليمات، جزاء ICPC (+20)، محاكي ماذا لو، ورادار كيمياء الفريق.',
  },
  {
    to: '/contest',
    icon: IconCompassDuo,
    title: 'المحاكاة الحية',
    desc: 'لوحة ترتيب ICPC حقيقية مع مؤقت الجولة وتجميد النتائج قبل النهاية.',
  },
  {
    to: '/duel',
    icon: IconSwordDuo,
    title: 'تحدي 1 ضد 1',
    desc: 'منافسة مباشرة بين متسابقين على نفس المسألة بأسرع وقت قبول.',
  },
  {
    to: '/skills',
    icon: IconChartDuo,
    title: 'خريطة المهارات',
    desc: 'حلقات إتقان تفاعلية عبر 9 موضوعات ICPC من تسليماتك الفعلية.',
  },
  {
    to: '/path',
    icon: IconGraphDuo,
    title: 'مسار التعلّم',
    desc: 'ترشيح ذكي لأضعف موضوع عندك مع مسائل متدرجة من البنك.',
  },
  {
    to: '/review',
    icon: IconRepeatDuo,
    title: 'المراجعة المتباعدة',
    desc: 'جدول مراجعة ذكي للمسائل اللي حليتها عشان تفضل في ذاكرتك.',
  },
];

function diagnosisMessage(dominantFailure, t) {
  switch (dominantFailure) {
    case 'WRONG_ANSWER':
      return t('أغلب الأخطاء Wrong Answer — جرّب كتابة اختبارات حدّية (n=1، قيم سالبة، overflow) قبل التسليم.');
    case 'TIME_LIMIT_EXCEEDED':
      return t('أغلب الأخطاء Time Limit — راجع التعقيد الزمني واستخدم fast I/O وتجنب النسخ غير الضروري.');
    case 'MEMORY_LIMIT_EXCEEDED':
      return t('أغلب الأخطاء Memory Limit — قلل أبعاد المصفوفات أو بدّل int64 بـ int32 عند الإمكان.');
    case 'RUNTIME_ERROR':
      return t('أغلب الأخطاء Runtime Error — افحص حدود المصفوفات والقسمة على صفر وعمق الـ recursion.');
    case 'COMPILATION_ERROR':
      return t('فيه أخطاء ترجمة متكررة — جرب التجميع محليًا على العينة الأول قبل الإرسال.');
    default:
      return t('نسبة القبول متوازنة — حافظ على مراجعة الحلول والأفكار الصعبة بعد كل جولة.');
  }
}

function RatingSparkline({ points, bestDelta, worstDelta, t }) {
  if (!Array.isArray(points) || points.length === 0) {
    return (
      <p className="tools-diagnosis">
        {t('الحساب ده غير مصنّف أو لسه مالوش جولات مقيمة على Codeforces.')}
      </p>
    );
  }

  const W = 460;
  const H = 140;
  const padX = 16;
  const padY = 18;
  const ratings = points.map((p) => Number(p.newRating));
  const minR = Math.min(...ratings);
  const maxR = Math.max(...ratings);
  const span = Math.max(100, maxR - minR);

  const coords = points.map((p, i) => {
    const x = points.length === 1
      ? W / 2
      : padX + (i / (points.length - 1)) * (W - padX * 2);
    const y = H - padY - ((Number(p.newRating) - minR) / span) * (H - padY * 2);
    return { x, y, ...p };
  });

  const polyline = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
  const formatDelta = (d) => (d === null || d === undefined ? '—' : `${d > 0 ? '+' : ''}${d}`);

  return (
    <>
      <svg viewBox={`0 0 ${W} ${H}`} className="tools-spark" role="img" aria-label={t('منحنى التقييم في آخر المسابقات')}>
        {[0.25, 0.5, 0.75].map((ratio) => (
          <line
            key={ratio}
            x1={padX}
            x2={W - padX}
            y1={padY + ratio * (H - padY * 2)}
            y2={padY + ratio * (H - padY * 2)}
            className="tools-spark__grid"
          />
        ))}
        <polyline points={polyline} className="tools-spark__line" />
        {coords.map((c) => (
          <circle key={`${c.contestId}-${c.timeSeconds}`} cx={c.x} cy={c.y} r="4" className="tools-spark__dot">
            <title>{`${c.contestName}: ${c.newRating} (${formatDelta(c.delta)})`}</title>
          </circle>
        ))}
      </svg>
      <div className="tools-spark__meta">
        <span>
          {t('أكبر قفزة')}: <b className="num" dir="ltr">{formatDelta(bestDelta)}</b>
        </span>
        <span>
          {t('أكبر هبوط')}: <b className="num" dir="ltr">{formatDelta(worstDelta)}</b>
        </span>
      </div>
    </>
  );
}

export default function Tools() {
  const t = useT();
  const lang = useLanguage();
  const reduceMotion = useReducedMotion();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = ['dna', 'api', 'verify'].includes(searchParams.get('tab'))
    ? searchParams.get('tab')
    : 'dna';
  const initialHandle = searchParams.get('handle') || '';

  const [tab, setTab] = useState(initialTab);
  const [user, setUser] = useState(() => currentUser());
  const [verifiedLink, setVerifiedLink] = useState(null);

  // CF DNA state
  const [handleInput, setHandleInput] = useState(initialHandle);
  const [dnaLoading, setDnaLoading] = useState(false);
  const [dnaError, setDnaError] = useState('');
  const [dna, setDna] = useState(null);
  const [copiedSummary, setCopiedSummary] = useState(false);

  // Official API Studio state (strictly volatile in-memory only)
  const [studioAction, setStudioAction] = useState('gym_contests');
  const [apiKey, setApiKey] = useState('');
  const [apiSecret, setApiSecret] = useState('');
  const [showSecret, setShowSecret] = useState(false);
  const [studioQuery, setStudioQuery] = useState('');
  const [studioContestId, setStudioContestId] = useState('');
  const [studioHandles, setStudioHandles] = useState('');
  const [studioLoading, setStudioLoading] = useState(false);
  const [studioError, setStudioError] = useState('');
  const [studioNote, setStudioNote] = useState('');
  const [studioData, setStudioData] = useState(null);

  // Verification Challenge state
  const [verifyHandle, setVerifyHandle] = useState('');
  const [challenge, setChallenge] = useState(null);
  const [verifyLoading, setVerifyLoading] = useState(false);
  const [verifyError, setVerifyError] = useState('');
  const [verifySuccess, setVerifySuccess] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedBookmarklet, setCopiedBookmarklet] = useState(false);

  const autoLoadedHandle = useRef('');
  const tabRefs = useRef([]);

  useEffect(() => subscribeSession(() => setUser(currentUser())), []);

  // مسح المفاتيح السرية تلقائيًا من الذاكرة عند الخروج من الصفحة.
  useEffect(() => () => {
    setApiKey('');
    setApiSecret('');
  }, []);

  useEffect(() => {
    if (!user) {
      setVerifiedLink(null);
      return undefined;
    }
    let alive = true;
    getCfVerifyStatus()
      .then((res) => {
        if (alive) setVerifiedLink(res?.linked ? res.link : null);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [user]);

  const loadDna = useCallback(async (rawHandle) => {
    const clean = String(rawHandle ?? '').trim();
    if (!clean) return;
    setHandleInput(clean);
    setDnaLoading(true);
    setDnaError('');
    setCopiedSummary(false);
    try {
      const res = await getCfDna(clean);
      setDna(res);
    } catch (err) {
      setDna(null);
      setDnaError(t(err?.message) || t('مش قادرين نكمّل'));
    } finally {
      setDnaLoading(false);
    }
  }, [t]);

  useEffect(() => {
    const paramHandle = String(searchParams.get('handle') || '').trim();
    if (paramHandle && autoLoadedHandle.current !== paramHandle) {
      autoLoadedHandle.current = paramHandle;
      setTab('dna');
      loadDna(paramHandle);
    }
  }, [searchParams, loadDna]);

  const switchTab = (next) => {
    setTab(next);
    const nextParams = new URLSearchParams(searchParams);
    nextParams.set('tab', next);
    setSearchParams(nextParams, { replace: true });
  };

  const handleDnaSubmit = (e) => {
    e.preventDefault();
    loadDna(handleInput);
  };

  const copyDnaSummary = async () => {
    const text = buildDnaSummaryText(dna);
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedSummary(true);
      setTimeout(() => setCopiedSummary(false), 2000);
    } catch {
      // ignore clipboard errors on restricted origins
    }
  };

  const runStudio = async (override = {}) => {
    const nextAction = override.action ?? studioAction;
    const nextContestId = override.contestId ?? studioContestId;
    setStudioLoading(true);
    setStudioError('');
    setStudioNote('');
    try {
      const res = await runCfAuthStudio({
        apiKey: apiKey.trim(),
        apiSecret: apiSecret.trim(),
        action: nextAction,
        query: studioQuery.trim() || undefined,
        contestId: nextContestId ? String(nextContestId).trim() : undefined,
        handles: studioHandles.trim() || undefined,
      });
      setStudioData(res);
    } catch (err) {
      setStudioData(null);
      setStudioError(t(err?.message) || t('مش قادرين نكمّل'));
    } finally {
      setStudioLoading(false);
    }
  };

  const wipeKeys = () => {
    setApiKey('');
    setApiSecret('');
    setStudioData(null);
    setStudioError('');
    setStudioNote(t('تم مسح المفاتيح من ذاكرة الجلسة.'));
  };

  const handleStartVerify = async (e) => {
    e.preventDefault();
    setVerifyLoading(true);
    setVerifyError('');
    setVerifySuccess('');
    try {
      const res = await startCfVerify(verifyHandle.trim());
      setChallenge(res);
    } catch (err) {
      setVerifyError(t(err?.message) || t('مش قادرين نكمّل'));
    } finally {
      setVerifyLoading(false);
    }
  };

  const handleCompleteVerify = async () => {
    if (!challenge?.challengeToken) return;
    setVerifyLoading(true);
    setVerifyError('');
    setVerifySuccess('');
    try {
      const res = await completeCfVerify(challenge.challengeToken);
      setVerifiedLink(res?.link ?? null);
      setChallenge(null);
      setVerifySuccess(t('تم توثيق الحساب بنجاح! تقدر تشيل الكود من بروفايل Codeforces الآن.'));
    } catch (err) {
      setVerifyError(t(err?.message) || t('مش قادرين نكمّل'));
    } finally {
      setVerifyLoading(false);
    }
  };

  const handleUnlinkVerify = async () => {
    setVerifyLoading(true);
    setVerifyError('');
    try {
      await unlinkCfVerify();
      setVerifiedLink(null);
      setVerifySuccess('');
    } catch (err) {
      setVerifyError(t(err?.message) || t('مش قادرين نكمّل'));
    } finally {
      setVerifyLoading(false);
    }
  };

  const bookmarkletHref = useMemo(() => {
    const origin = typeof window !== 'undefined' ? window.location.origin : 'https://icpc-hub.vercel.app';
    return buildBookmarkletHref(origin);
  }, []);

  const copyText = async (value, setter) => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setter(true);
      setTimeout(() => setter(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const TABS = [
    { key: 'dna', label: 'بصمة Codeforces وخطة التعلّم', icon: IconSearch },
    { key: 'api', label: 'ستوديو API الرسمي (مسابقات خاصة)', icon: IconLock },
    { key: 'verify', label: 'توثيق الحساب والمرافق السريع', icon: IconShield },
  ];

  // APG tablists: roving tabindex, RTL-flipped arrows, Home/End (mirrors VerdictBench).
  function handleToolsTabKeyDown(e, idx) {
    const isRtl = typeof document !== 'undefined' && document.documentElement.dir === 'rtl';
    const nextKey = isRtl ? 'ArrowLeft' : 'ArrowRight';
    const prevKey = isRtl ? 'ArrowRight' : 'ArrowLeft';
    let targetIdx = null;
    if (e.key === nextKey) targetIdx = (idx + 1) % TABS.length;
    else if (e.key === prevKey) targetIdx = (idx - 1 + TABS.length) % TABS.length;
    else if (e.key === 'Home') targetIdx = 0;
    else if (e.key === 'End') targetIdx = TABS.length - 1;
    if (targetIdx !== null) {
      e.preventDefault();
      switchTab(TABS[targetIdx].key);
      tabRefs.current[targetIdx]?.focus();
    }
  }

  const pathology = dna?.verdictPathology;
  const totalV = Math.max(1, Number(pathology?.total) || 0);
  const vCounts = pathology?.counts ?? {};
  const isVerifiedMatch =
    Boolean(verifiedLink?.cf_handle)
    && Boolean(dna?.user?.handle)
    && verifiedLink.cf_handle.toLowerCase() === dna.user.handle.toLowerCase();

  return (
    <PublicShell>
      <div className="tools-page">
        <header className="tools-hero">
          <ConstellationCanvas className="tools-hero__canvas" />
          <span className="tools-hero__eyebrow" dir="ltr">
            <IconWrench width={14} height={14} />
            ICPC HUB · TOOLS SUITE
          </span>
          <h1 className="tools-hero__title">{t('مركز أدوات التدريب وتكامل Codeforces')}</h1>
          <p className="tools-hero__sub">
            {t('حلل حسابك على Codeforces واربط نقط ضعفك بمسائل البنك، ادخل على مسابقاتك الخاصة بـ API الرسمي الموقّع، ووثّق حسابك من غير كلمة مرور.')}
          </p>
          <div className="tools-hero__badges">
            <span className="tools-pill tools-pill--accent">
              <IconShield width={14} height={14} />
              {t('من غير كلمة مرور ولا كوكيز')}
            </span>
            <span className="tools-pill">
              <IconLock width={14} height={14} />
              {t('توقيع SHA-512 رسمي')}
            </span>
            <span className="tools-pill">
              <IconTarget width={14} height={14} />
              {t('ربط تلقائي مع بنك المسائل')}
            </span>
          </div>
        </header>

        <section className="tools-studio" aria-label={t('الأدوات')}>
          <div className="tools-tabs" role="tablist">
            {TABS.map((item, idx) => {
              const Icon = item.icon;
              const active = tab === item.key;
              return (
                <button
                  key={item.key}
                  ref={(el) => {
                    tabRefs.current[idx] = el;
                  }}
                  id={`tools-tab-${item.key}`}
                  type="button"
                  role="tab"
                  tabIndex={active ? 0 : -1}
                  aria-selected={active}
                  aria-controls={`tools-panel-${item.key}`}
                  className={`tools-tab${active ? ' tools-tab--active' : ''}`}
                  onClick={() => switchTab(item.key)}
                  onKeyDown={(e) => handleToolsTabKeyDown(e, idx)}
                >
                  {active && (
                    reduceMotion ? (
                      <span className="tools-tab__pill" aria-hidden="true" />
                    ) : (
                      <motion.span
                        layoutId="tools-tab-pill"
                        className="tools-tab__pill"
                        aria-hidden="true"
                        transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                      />
                    )
                  )}
                  <span className="tools-tab__label">
                    <Icon width={15} height={15} />
                    {t(item.label)}
                  </span>
                </button>
              );
            })}
          </div>

          <AnimatePresence mode="wait">
            {tab === 'dna' && (
              <motion.div
                key="tab-dna"
                id="tools-panel-dna"
                role="tabpanel"
                aria-labelledby="tools-tab-dna"
                className="tools-panel"
                initial={reduceMotion ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reduceMotion ? undefined : { opacity: 0, y: -6 }}
                transition={{ duration: 0.18 }}
              >
                <form className="tools-search" onSubmit={handleDnaSubmit}>
                  <div className="tools-search__row">
                    <div className="tools-input-wrap">
                      <input
                        className="tools-input"
                        type="text"
                        dir="ltr"
                        aria-label={t('اسم المستخدم على Codeforces')}
                        placeholder={t('مثال: tourist أو الـ handle بتاعك')}
                        value={handleInput}
                        onChange={(e) => setHandleInput(e.target.value)}
                        required
                      />
                    </div>
                    <button type="submit" className="btn btn--primary" disabled={dnaLoading}>
                      <IconSearch width={15} height={15} />
                      {dnaLoading ? t('جاري التحليل…') : t('حلّل الحساب')}
                    </button>
                  </div>

                  <div className="tools-presets">
                    <span className="tools-presets__label">{t('جرّب سريع:')}</span>
                    {verifiedLink?.cf_handle && (
                      <button
                        type="button"
                        className="tools-preset tools-preset--verified"
                        onClick={() => loadDna(verifiedLink.cf_handle)}
                      >
                        ✓ {t('حسابي الموثّق')} (<span dir="ltr">@{verifiedLink.cf_handle}</span>)
                      </button>
                    )}
                    {QUICK_HANDLES.map((h) => (
                      <button
                        key={h}
                        type="button"
                        className="tools-preset"
                        dir="ltr"
                        onClick={() => loadDna(h)}
                      >
                        @{h}
                      </button>
                    ))}
                  </div>
                </form>

                {dnaError && <div className="tools-alert" role="alert">{dnaError}</div>}

                {dnaLoading && <div className="tools-skeleton" aria-busy="true" />}

                {!dnaLoading && !dna && !dnaError && (
                  <p className="tools-diagnosis">
                    {t('اكتب أي handle على Codeforces (مثل tourist أو Benq) وهتشوف تشخيص أخطائه، المسائل اللي وقفت قدامه، وخطة تدريب جاهزة من بنك المنصة.')}
                  </p>
                )}

                {!dnaLoading && dna && (
                  <>
                    <div className="tools-profile">
                      <div className="tools-profile__id">
                        {dna.user.avatar ? (
                          <img className="tools-avatar" src={dna.user.avatar} alt={dna.user.handle} />
                        ) : (
                          <span className="tools-avatar tools-avatar--fallback" aria-hidden="true">
                            {dna.user.handle.slice(0, 2).toUpperCase()}
                          </span>
                        )}
                        <div>
                          <a
                            href={`https://codeforces.com/profile/${encodeURIComponent(dna.user.handle)}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="tools-handle"
                            dir="ltr"
                          >
                            @{dna.user.handle} ↗
                          </a>
                          <div className="tools-rank-row">
                            <span className={`cf-rank cf-rank--${cfRankTone(dna.user.rank)}`} dir="ltr">
                              {dna.user.rank}
                            </span>
                            {isVerifiedMatch && (
                              <span className="tools-pill tools-pill--accent">
                                <IconCheck width={12} height={12} />
                                {t('موثّق')}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="tools-actions">
                        <button type="button" className="btn btn--secondary" onClick={copyDnaSummary}>
                          {copiedSummary ? t('اتنسخ') : t('نسخ ملخص الفريق')}
                        </button>
                        <Link
                          to={`/cf-postmortem?handles=${encodeURIComponent(dna.user.handle)}`}
                          className="btn btn--ghost"
                        >
                          {t('افتح في محلّل الجولات')}
                        </Link>
                      </div>
                    </div>

                    <div className="tools-kpis">
                      <div className="tools-kpi">
                        <div className="tools-kpi__label">{t('التقييم الحالي')}</div>
                        <div className="tools-kpi__val num" dir="ltr">
                          {dna.user.rating != null ? <NumberTicker value={dna.user.rating} /> : '—'}
                        </div>
                        <div className="tools-kpi__meta">
                          {t('أعلى تقييم')}: <span className="num" dir="ltr">{dna.user.maxRating ?? '—'}</span>
                        </div>
                      </div>
                      <div className="tools-kpi">
                        <div className="tools-kpi__label">{t('حلول فريدة')}</div>
                        <div className="tools-kpi__val num" dir="ltr">
                          <NumberTicker value={dna.stats.uniqueSolved} />
                        </div>
                        <div className="tools-kpi__meta">{t('من آخر 250 تسليم')}</div>
                      </div>
                      <div className="tools-kpi">
                        <div className="tools-kpi__label">{t('نسبة القبول')}</div>
                        <div className="tools-kpi__val num" dir="ltr">
                          {dna.stats.acceptanceRate}%
                        </div>
                        <div className="tools-kpi__meta">
                          {t('متوسط صعوبة الحل')}: <span className="num" dir="ltr">{dna.stats.avgSolvedRating ?? '—'}</span>
                        </div>
                      </div>
                      <div className="tools-kpi">
                        <div className="tools-kpi__label">{t('سلسلة النشاط')}</div>
                        <div className="tools-kpi__val num">
                          <span dir="ltr">{dna.stats.activeStreakDays}</span>{' '}
                          {dna.stats.activeStreakDays === 1 ? t('يوم') : t('أيام')}
                        </div>
                        <div className="tools-kpi__meta">
                          <span className="num">{dna.stats.contestsCount}</span> {t('مسابقة مصنفة')}
                        </div>
                      </div>
                    </div>

                    <div className="tools-grid-2">
                      <article className="tools-card">
                        <div className="tools-card__head">
                          <h2 className="tools-card__title">{t('تشخيص أسباب الرفض')}</h2>
                          <span className="num" dir="ltr">{pathology?.total ?? 0}</span>
                        </div>
                        <div className="tools-pathology-bar" aria-hidden="true">
                          {[
                            ['OK', 'ok'],
                            ['WRONG_ANSWER', 'wa'],
                            ['TIME_LIMIT_EXCEEDED', 'tle'],
                            ['MEMORY_LIMIT_EXCEEDED', 'mle'],
                            ['RUNTIME_ERROR', 're'],
                            ['COMPILATION_ERROR', 'ce'],
                          ].map(([key, cls]) => {
                            const count = Number(vCounts[key]) || 0;
                            if (!count) return null;
                            return (
                              <span
                                key={key}
                                className={`tools-seg tools-seg--${cls}`}
                                style={{ width: `${(count / totalV) * 100}%` }}
                              />
                            );
                          })}
                        </div>
                        <div className="tools-legend">
                          {[
                            ['OK', 'مقبول', '#22d3ae'],
                            ['WRONG_ANSWER', 'إجابة غلط', '#f2645a'],
                            ['TIME_LIMIT_EXCEEDED', 'تجاوز الوقت', '#e8b24a'],
                            ['MEMORY_LIMIT_EXCEEDED', 'تجاوز الذاكرة', '#60a5fa'],
                            ['RUNTIME_ERROR', 'خطأ تنفيذ', '#c084fc'],
                            ['COMPILATION_ERROR', 'خطأ ترجمة', '#94a3b8'],
                          ].map(([key, label, color]) => (
                            <div key={key} className="tools-legend__row">
                              <span className="tools-legend__key">
                                <span className="tools-dot" style={{ background: color }} />
                                {t(label)}
                              </span>
                              <b className="num" dir="ltr">{Number(vCounts[key]) || 0}</b>
                            </div>
                          ))}
                        </div>
                        <p className="tools-diagnosis">{diagnosisMessage(pathology?.dominantFailure, t)}</p>
                      </article>

                      <article className="tools-card">
                        <div className="tools-card__head">
                          <h2 className="tools-card__title">{t('منحنى التقييم في آخر المسابقات')}</h2>
                          <span className="num" dir="ltr">{dna.ratingTrend.length}</span>
                        </div>
                        <RatingSparkline
                          points={dna.ratingTrend}
                          bestDelta={dna.bestDelta}
                          worstDelta={dna.worstDelta}
                          t={t}
                        />
                      </article>
                    </div>

                    <article className="tools-card tools-bridge">
                      <div className="tools-card__head">
                        <h2 className="tools-card__title">{t('جسر التدريب مع بنك ICPC Hub')}</h2>
                        <div className="tools-presets">
                          {dna.weakTopics.map((w) => (
                            <span key={w.topic} className="tools-pill" dir="ltr">
                              {w.topic} ({w.solved}/{w.attempted})
                            </span>
                          ))}
                        </div>
                      </div>
                      <p className="tools-presets__label">
                        {t('أولويات التدريب حسب آخر تسليماتك على Codeforces — متربطة تلقائيًا بمسائل البنك:')}
                      </p>
                      {dna.recommendedBankProblems.length === 0 ? (
                        <p className="tools-diagnosis">{t('مفيش مسائل مقترحة حاليًا من البنك.')}</p>
                      ) : (
                        <div className="tools-bank-grid">
                          {dna.recommendedBankProblems.map((p) => {
                            const title = (lang === 'en' && p.title_en) || p.title || p.title_en || p.slug;
                            const diffLabel = lang === 'en'
                              ? p.difficulty
                              : t(difficultyAr[p.difficulty] ?? p.difficulty);
                            return (
                              <Link key={p.id} to={`/problem/${p.slug}`} className="tools-bank-item">
                                <div className="tools-bank-item__top">
                                  <span dir="ltr">{p.topic}</span>
                                  <span>{diffLabel} · <b className="num">{p.points}</b></span>
                                </div>
                                <div className="tools-bank-item__title">{title}</div>
                              </Link>
                            );
                          })}
                        </div>
                      )}
                    </article>

                    <article className="tools-card">
                      <div className="tools-card__head">
                        <h2 className="tools-card__title">{t('مسائل فاتتك في الـ Upsolve')}</h2>
                        <span className="num" dir="ltr">{dna.missedUpsolves.length}</span>
                      </div>
                      {dna.missedUpsolves.length === 0 ? (
                        <p className="tools-diagnosis">
                          {t('برافو — مفيش مسائل مفتوحة من غير حل في آخر تسليماتك!')}
                        </p>
                      ) : (
                        <div className="tools-upsolve-list">
                          {dna.missedUpsolves.map((m) => (
                            <div key={`${m.contestId}-${m.index}`} className="tools-upsolve-row">
                              <div className="tools-upsolve-row__main">
                                <span className="tools-pill" dir="ltr">{m.contestId}{m.index}</span>
                                <b>{m.name}</b>
                                {m.rating && <span className="tools-pill num" dir="ltr">{m.rating}</span>}
                                <span className="tools-presets__label">
                                  <span className="num">{m.attempts}</span> {t('محاولات')}
                                </span>
                              </div>
                              <a
                                href={safeHref(m.url)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="btn btn--ghost"
                              >
                                {t('حاول تاني ↗')}
                              </a>
                            </div>
                          ))}
                        </div>
                      )}
                    </article>
                  </>
                )}
              </motion.div>
            )}

            {tab === 'api' && (
              <motion.div
                key="tab-api"
                id="tools-panel-api"
                role="tabpanel"
                aria-labelledby="tools-tab-api"
                className="tools-panel"
                initial={reduceMotion ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reduceMotion ? undefined : { opacity: 0, y: -6 }}
                transition={{ duration: 0.18 }}
              >
                <div className="tools-notice">
                  <span>
                    {t('المفاتيح بتتوقّع في السيرفر بـ SHA-512 (مواصفة Codeforces الرسمية) لطلب واحد فقط من غير تخزين في قاعدة البيانات ولا المتصفح — وتقدر تمسحها في أي لحظة.')}
                  </span>
                  <a
                    href="https://codeforces.com/settings/api"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn--secondary"
                  >
                    {t('احصل على API Key من Codeforces ↗')}
                  </a>
                </div>

                <form
                  className="tools-search"
                  autoComplete="off"
                  onSubmit={(e) => {
                    e.preventDefault();
                    runStudio();
                  }}
                >
                  <div className="tools-field">
                    <span>{t('نوع الطلب')}</span>
                    <div className="tools-radio-row">
                      {[
                        ['gym_contests', 'مسابقات Gym و Mashups'],
                        ['private_contest', 'تحليل مسابقة خاصة'],
                        ['friends', 'الأصدقاء المتصلين'],
                      ].map(([key, label]) => (
                        <button
                          key={key}
                          type="button"
                          className={`tools-radio-btn${studioAction === key ? ' tools-radio-btn--active' : ''}`}
                          onClick={() => setStudioAction(key)}
                        >
                          {t(label)}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="tools-studio-fields">
                    <label className="tools-field">
                      <span dir="ltr">API Key</span>
                      <input
                        className="tools-input"
                        type="text"
                        dir="ltr"
                        autoComplete="off"
                        spellCheck={false}
                        value={apiKey}
                        onChange={(e) => setApiKey(e.target.value)}
                        required
                      />
                    </label>

                    <label className="tools-field">
                      <span dir="ltr">API Secret</span>
                      <div className="tools-input-wrap">
                        <input
                          className="tools-input tools-input--secret"
                          type={showSecret ? 'text' : 'password'}
                          dir="ltr"
                          autoComplete="off"
                          spellCheck={false}
                          value={apiSecret}
                          onChange={(e) => setApiSecret(e.target.value)}
                          required
                        />
                        <button
                          type="button"
                          className="tools-eye-btn"
                          aria-label={t('إظهار أو إخفاء الـ Secret')}
                          onClick={() => setShowSecret((v) => !v)}
                        >
                          <IconEye width={16} height={16} />
                        </button>
                      </div>
                    </label>
                  </div>

                  {studioAction === 'gym_contests' && (
                    <label className="tools-field">
                      <span>{t('بحث باسم المسابقة أو الرقم (اختياري)')}</span>
                      <input
                        className="tools-input"
                        type="text"
                        dir="ltr"
                        placeholder={t('مثال: Mashup أو 104')}
                        value={studioQuery}
                        onChange={(e) => setStudioQuery(e.target.value)}
                      />
                    </label>
                  )}

                  {studioAction === 'private_contest' && (
                    <div className="tools-studio-fields">
                      <label className="tools-field">
                        <span>{t('رقم المسابقة الخاصة / Mashup')}</span>
                        <input
                          className="tools-input"
                          type="text"
                          dir="ltr"
                          placeholder={t('مثال: 540123')}
                          value={studioContestId}
                          onChange={(e) => setStudioContestId(e.target.value)}
                          required
                        />
                      </label>
                      <label className="tools-field">
                        <span>{t('فلتر الـ handles (اختياري)')}</span>
                        <input
                          className="tools-input"
                          type="text"
                          dir="ltr"
                          placeholder={t('مثال: member1, member2')}
                          value={studioHandles}
                          onChange={(e) => setStudioHandles(e.target.value)}
                        />
                      </label>
                    </div>
                  )}

                  <div className="tools-actions">
                    <button type="submit" className="btn btn--primary" disabled={studioLoading}>
                      <IconLock width={15} height={15} />
                      {studioLoading ? t('جاري التنفيذ…') : t('تشغيل الطلب الموقّع')}
                    </button>
                    {(apiKey || apiSecret || studioData) && (
                      <button type="button" className="btn btn--ghost" onClick={wipeKeys}>
                        {t('مسح المفاتيح من الذاكرة')}
                      </button>
                    )}
                  </div>
                </form>

                {studioNote && <div className="tools-diagnosis">{studioNote}</div>}
                {studioError && <div className="tools-alert" role="alert">{studioError}</div>}
                {studioLoading && <div className="tools-skeleton" aria-busy="true" />}

                {!studioLoading && studioData?.action === 'gym_contests' && (
                  <div className="tools-card">
                    <div className="tools-card__head">
                      <h2 className="tools-card__title">{t('مسابقات Gym و Mashups')}</h2>
                      <span className="tools-pill">
                        {t('عدد النتائج')}: <b className="num">{studioData.totalMatching}</b>
                      </span>
                    </div>
                    <div className="tools-upsolve-list">
                      {studioData.contests.map((c) => (
                        <div key={c.id} className="tools-upsolve-row">
                          <div className="tools-upsolve-row__main">
                            <span className="tools-pill num" dir="ltr">#{c.id}</span>
                            <b>{c.name}</b>
                            <span className="tools-pill" dir="ltr">{c.phase}</span>
                          </div>
                          <button
                            type="button"
                            className="btn btn--secondary"
                            onClick={() => {
                              setStudioAction('private_contest');
                              setStudioContestId(String(c.id));
                              runStudio({ action: 'private_contest', contestId: String(c.id) });
                            }}
                          >
                            {t('افتح تسليماتها')}
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {!studioLoading && studioData?.action === 'private_contest' && (
                  <div className="tools-card">
                    <div className="tools-card__head">
                      <div>
                        <h2 className="tools-card__title">{studioData.contest.name}</h2>
                        <div className="tools-rank-row">
                          <span className="tools-pill">
                            {t('إجمالي التسليمات')}: <b className="num">{studioData.totalSubmissions}</b>
                          </span>
                          <span className="tools-pill tools-pill--accent">
                            {t('المقبولة')}: <b className="num">{studioData.acceptedCount}</b>
                          </span>
                          <span className="tools-pill" dir="ltr">{studioData.contest.phase}</span>
                        </div>
                      </div>
                      <Link
                        to={`/cf-postmortem?contestId=${encodeURIComponent(studioData.contest.id)}${studioHandles.trim() ? `&handles=${encodeURIComponent(studioHandles.trim())}` : ''}`}
                        className="btn btn--ghost"
                      >
                        {t('افتح في المحلّل الكامل')}
                      </Link>
                    </div>

                    {studioData.problems.length > 0 && (
                      <div className="tools-presets">
                        <span className="tools-presets__label">{t('مسائل الجولة')}:</span>
                        {studioData.problems.map((p) => (
                          <span key={p.index} className="tools-pill" dir="ltr">
                            {p.index}. {p.name}
                          </span>
                        ))}
                      </div>
                    )}

                    <div className="tools-table-wrap">
                      <table className="tools-table">
                        <thead>
                          <tr>
                            <th>{t('العضو')}</th>
                            <th>{t('المسألة')}</th>
                            <th>{t('الحكم')}</th>
                            <th>{t('الوقت')}</th>
                          </tr>
                        </thead>
                        <tbody>
                          {studioData.submissions.slice(0, 30).map((s) => (
                            <tr key={s.id}>
                              <td dir="ltr">{s.handle || '—'}</td>
                              <td dir="ltr">{s.problem?.index} · {s.problem?.name}</td>
                              <td dir="ltr">{s.verdict}</td>
                              <td className="num" dir="ltr">{Math.round((s.relativeTimeSeconds || 0) / 60)}m</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {!studioLoading && studioData?.action === 'friends' && (
                  <div className="tools-grid-2">
                    <div className="tools-card">
                      <div className="tools-card__head">
                        <h2 className="tools-card__title">{t('متصل الآن')}</h2>
                        <span className="tools-pill tools-pill--accent num">{studioData.onlineCount}</span>
                      </div>
                      <div className="tools-presets">
                        {studioData.online.map((h) => (
                          <button
                            key={h}
                            type="button"
                            className="tools-preset tools-preset--verified"
                            dir="ltr"
                            onClick={() => {
                              switchTab('dna');
                              loadDna(h);
                            }}
                          >
                            ● {h} · {t('تحليل DNA')}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="tools-card">
                      <div className="tools-card__head">
                        <h2 className="tools-card__title">{t('كل الأصدقاء')}</h2>
                        <span className="num">{studioData.total}</span>
                      </div>
                      <div className="tools-presets">
                        {studioData.all.map((h) => (
                          <button
                            key={h}
                            type="button"
                            className="tools-preset"
                            dir="ltr"
                            onClick={() => {
                              switchTab('dna');
                              loadDna(h);
                            }}
                          >
                            {h}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </motion.div>
            )}

            {tab === 'verify' && (
              <motion.div
                key="tab-verify"
                id="tools-panel-verify"
                role="tabpanel"
                aria-labelledby="tools-tab-verify"
                className="tools-panel"
                initial={reduceMotion ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reduceMotion ? undefined : { opacity: 0, y: -6 }}
                transition={{ duration: 0.18 }}
              >
                <div className="tools-grid-2">
                  <article className="tools-card">
                    <div className="tools-card__head">
                      <h2 className="tools-card__title">{t('توثيق حساب Codeforces بدون كلمة مرور')}</h2>
                      <span className="tools-pill tools-pill--accent">{t('ربط موثّق بالـ Challenge-Response')}</span>
                    </div>

                    {verifySuccess && <div className="tools-notice">{verifySuccess}</div>}
                    {verifyError && <div className="tools-alert" role="alert">{verifyError}</div>}

                    {!user && (
                      <>
                        <p className="tools-diagnosis">
                          {t('سجّل دخولك الأول على ICPC Hub عشان تربط شارة التوثيق بحسابك.')}
                        </p>
                        <Link to="/login" className="btn btn--primary" style={{ width: 'fit-content' }}>
                          {t('تسجيل الدخول')}
                        </Link>
                      </>
                    )}

                    {user && verifiedLink && (
                      <div className="tools-search">
                        <div className="tools-notice">
                          <div>
                            <strong>{t('حسابك على Codeforces موثّق ومربوط')}</strong>
                            <div className="tools-rank-row" dir="ltr">
                              <span>@{verifiedLink.cf_handle}</span>
                              {verifiedLink.cf_rank && <span className="tools-pill">{verifiedLink.cf_rank}</span>}
                              {verifiedLink.cf_rating != null && (
                                <span className="tools-pill num">{verifiedLink.cf_rating}</span>
                              )}
                            </div>
                          </div>
                        </div>
                        <div className="tools-actions">
                          <button
                            type="button"
                            className="btn btn--primary"
                            onClick={() => {
                              switchTab('dna');
                              loadDna(verifiedLink.cf_handle);
                            }}
                          >
                            {t('حلّل بصمتي دلوقتي')}
                          </button>
                          <button
                            type="button"
                            className="btn btn--ghost"
                            disabled={verifyLoading}
                            onClick={handleUnlinkVerify}
                          >
                            {t('فك ربط الحساب')}
                          </button>
                        </div>
                      </div>
                    )}

                    {user && !verifiedLink && (
                      <div className="tools-search">
                        <p className="tools-presets__label">
                          {t('أدخل اسم حسابك على Codeforces لتوليد كود تحقق مؤقت (15 دقيقة):')}
                        </p>
                        <form className="tools-search__row" onSubmit={handleStartVerify}>
                          <div className="tools-input-wrap">
                            <input
                              className="tools-input"
                              type="text"
                              dir="ltr"
                              placeholder="handle"
                              value={verifyHandle}
                              onChange={(e) => setVerifyHandle(e.target.value)}
                              required
                            />
                          </div>
                          <button type="submit" className="btn btn--primary" disabled={verifyLoading}>
                            {t('إنشاء كود التحقق')}
                          </button>
                        </form>

                        {challenge && (
                          <div className="tools-search">
                            <span className="tools-presets__label">{t('1. انسخ الكود ده:')}</span>
                            <div className="tools-challenge-code">
                              <code dir="ltr">{challenge.code}</code>
                              <button
                                type="button"
                                className="btn btn--secondary"
                                onClick={() => copyText(challenge.code, setCopiedCode)}
                              >
                                {copiedCode ? t('اتنسخ') : t('نسخ الكود')}
                              </button>
                            </div>
                            <p className="tools-presets__label">
                              {t('2. حطّه مؤقتًا في خانة First Name أو Organization في إعدادات Codeforces ثم احفظ:')}
                            </p>
                            <a
                              href={safeHref(challenge.instructionsUrl || 'https://codeforces.com/settings/social')}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="btn btn--ghost"
                              style={{ width: 'fit-content' }}
                            >
                              {t('فتح إعدادات Codeforces ↗')}
                            </a>
                            <span className="tools-presets__label">{t('3. بعد الحفظ على Codeforces اضغط تحقق:')}</span>
                            <button
                              type="button"
                              className="btn btn--primary"
                              disabled={verifyLoading}
                              onClick={handleCompleteVerify}
                            >
                              {t('تحقّق واربُط الحساب')}
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </article>

                  <article className="tools-card">
                    <div className="tools-card__head">
                      <h2 className="tools-card__title">{t('المرافق السريع (Codeforces Bookmarklet)')}</h2>
                    </div>
                    <p className="tools-diagnosis">
                      {t('افتح أي مسابقة أو بروفايل على Codeforces واضغط الاختصار ده في شريط المفضلة — بيتعرف على رقم المسابقة أو الـ handle من الرابط فقط ويفتحه فورًا في ICPC Hub.')}
                    </p>
                    <a
                      href={bookmarkletHref}
                      className="tools-bookmarklet-btn"
                      onClick={(e) => e.preventDefault()}
                      draggable
                      dir="ltr"
                    >
                      <IconCode width={16} height={16} />
                      ICPC Hub ↗
                    </a>
                    <span className="tools-presets__label">{t('اسحب الزر ده لشريط المفضلة')}</span>
                    <div className="tools-actions">
                      <button
                        type="button"
                        className="btn btn--secondary"
                        onClick={() => copyText(bookmarkletHref, setCopiedBookmarklet)}
                      >
                        {copiedBookmarklet ? t('اتنسخ') : t('نسخ كود الاختصار')}
                      </button>
                    </div>
                    <p className="tools-presets__label">
                      {t('مش بيقرأ أي كوكيز أو صفحات محمية — بيقرأ رابط الصفحة الحالية بس.')}
                    </p>
                  </article>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </section>

        <section className="tools-directory" aria-labelledby="tools-dir-heading">
          <h2 id="tools-dir-heading" className="tools-directory__title">
            {t('أدوات المنصة المتكاملة')}
          </h2>
          <div className="tools-dir-grid">
            {DIRECTORY_TOOLS.map((item) => {
              const Icon = item.icon;
              return (
                <Link key={item.to} to={item.to} className="tools-dir-card">
                  <span className="tools-dir-card__icon" aria-hidden="true">
                    <Icon width={20} height={20} />
                  </span>
                  <h3 className="tools-dir-card__name">{t(item.title)}</h3>
                  <p className="tools-dir-card__desc">{t(item.desc)}</p>
                  <span className="tools-dir-card__cta">
                    {t('افتح الأداة')}
                    <IconArrow width={14} height={14} className="lp-icon-arrow" />
                  </span>
                </Link>
              );
            })}
          </div>
        </section>
      </div>
    </PublicShell>
  );
}
