import { Fragment, memo, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, useReducedMotion } from 'motion/react';
import HackathonSponsors, { SponsorMarquee } from '../components/HackathonSponsors';
import { PublicFooter, PublicNavbar } from '../components/PublicShell';
import VerdictBench from '../components/VerdictBench';
import {
  ConstellationCanvas,
  Magnetic,
  NumberTicker,
} from '../components/MotionKit';
import {
  IconArrow,
  IconCheck,
  IconClock,
  IconCode,
  IconUsers,
} from '../components/Icons';
import {
  ProblemBankPreview,
  SolvePreview,
  ContestPreview,
} from '../components/ProductPreview';
import { useT } from '../i18n/index.js';
import { request } from '../lib/api.js';
import { PREVIEW_TOUR_MS, nextPreviewTab } from '../lib/previewTour.js';
import { svgHitRadius } from '../lib/svgHitArea.js';
import '../styles/landing.css';

const FAQ_ITEMS = [
  {
    question: 'هل لازم أكون خبير برمجة عشان أبدأ؟',
    answer: 'لأ. بنك المسائل متقسم حسب الموضوع والمستوى، فاختار مسألة تناسبك وابدأ خطوة خطوة.',
  },
  {
    question: 'إيه لغات البرمجة الموجودة في المحرر؟',
    answer: 'تقدر تكتب وتسلم بـ C++17 أو Python 3 أو Java 17 من محرر المنصة.',
  },
  {
    question: 'التلميحات بتأثر على نقاط المسألة إزاي؟',
    answer: 'التلميحات بتتفتح على 3 مستويات: أول مستوى من غير خصم، وبعده خصم 10% ثم 20%. كل فتح بيتسجل مع التسليم.',
  },
  {
    question: 'المدرب يقدر يتابع إيه من لوحة الفريق؟',
    answer: 'اللوحة بتعرض الحلول ونسبة القبول وآخر نشاط وإتقان كل عضو للموضوعات، من التسليمات الفعلية.',
  },
  {
    question: 'المسابقة بتحسب الترتيب إزاي؟',
    answer: 'الترتيب بعدد المسائل المحلولة، ثم الجزاء الزمني؛ وكل محاولة خاطئة تضيف 20 دقيقة.',
  },
  {
    question: 'أقدر أقرأ وأشارك في المجتمع كزائر؟',
    answer: 'المجتمع للمسجلين: تقدر تتابع إعلانات الفريق وتشارك في نقاشات المسائل بعد تسجيل الدخول.',
  },
];

const studentSteps = [
  { title: 'اعمل حساب طالب', line: 'بإيميلك، وفعّل الحساب من رسالة التأكيد.' },
  { title: 'اختار مسألة', line: 'البنك مرتّب بالموضوع والمستوى، فتبدأ من اللي يناسبك.' },
  { title: 'حل وسلّم', line: 'اكتب الكود، وافتح تلميح لو وقفت، وسلّم على الاختبارات.' },
  { title: 'شوف تقدمك', line: 'النتيجة بتتسجل، وبعدها تدخل مسابقة محاكاة كاملة.' },
];

const coachSteps = [
  { title: 'اعمل حساب مدرب', line: 'اعمل حسابك وأكّد إيميلك، وبعدها اطلب دور المدرب من ملفك الشخصي — الأدمن بيفعّله.' },
  { title: 'جهّز فريقك', line: 'فريق واحد بيضم الأعضاء، وكل تسليم بيتسجل عليه.' },
  { title: 'تابع من اللوحة', line: 'مين حل إيه، وإتقان كل عضو لكل موضوع، من التسليمات نفسها.' },
  { title: 'شغّل محاكاة', line: 'اختار مسائل من البنك واعمل مسابقة بوقت ولوحة نتائج.' },
];

const WORKBENCH_TABS = [
  { id: 'bank', label: 'بنك المسائل' },
  { id: 'ide', label: 'المحرر التفاعلي' },
  { id: 'contest', label: 'محاكاة ICPC' },
];

const BENTO_TOPICS = ['DP', 'Graphs', 'Greedy', 'Strings', 'Math', 'DS'];
const BENTO_HEAT = [
  { name: 'Omar K.', scores: [82, 64, 71, 58, 77, 69] },
  { name: 'Sara M.', scores: [55, 73, 48, 80, 62, 51] },
  { name: 'Youssef A.', scores: [31, 22, 45, 38, 27, 19] },
];

const EASE_OUT = [0.22, 1, 0.36, 1];
const BENTO_STAGGER = {
  hidden: {},
  show: { transition: { staggerChildren: 0.07, delayChildren: 0.04 } },
};
const BENTO_ITEM = {
  hidden: { opacity: 0, y: 20 },
  show: { opacity: 1, y: 0, transition: { duration: 0.55, ease: EASE_OUT } },
};

function formatNumber(value) {
  return Number.isFinite(value) ? value.toLocaleString('en-US') : null;
}

function SectionLabel({ num, children }) {
  return (
    <span className="lp-label">
      {num && <span className="num" dir="ltr">{num}</span>}
      <span>{children}</span>
    </span>
  );
}

function RevealSection({ children, ...props }) {
  const reduceMotion = useReducedMotion();
  return (
    <motion.section
      {...props}
      initial={reduceMotion ? false : { opacity: 0, y: 22 }}
      whileInView={reduceMotion ? undefined : { opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.12 }}
      transition={{ duration: 0.58, ease: [0.16, 1, 0.3, 1] }}
    >
      {children}
    </motion.section>
  );
}

/** Interactive Codeforces Post-Mortem timeline inside Bento Card 01 (WCAG 2.2 AA 24px+ keyboard targets). */
function PostMortemMiniVisual({ t }) {
  const [activeIdx, setActiveIdx] = useState(null);
  const svgRef = useRef(null);
  const [svgCssW, setSvgCssW] = useState(0);
  // قياس عرض الـ SVG بالـ CSS px عشان منطقة لمس النقط تبقى ≥24px دايمًا
  // (نصف قطر ثابت بوحدات الـ viewBox بيصغر على الموبايل — شوف svgHitArea.js).
  useEffect(() => {
    const el = svgRef.current;
    if (!el) return undefined;
    const measure = () => setSvgCssW(el.getBoundingClientRect().width || 0);
    measure();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(measure);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, []);
  const hitR = svgHitRadius(svgCssW, 430);
  const dots = [
    { x: 46, y: 26, kind: 'ok', label: 'A · 0:09' },
    { x: 108, y: 50, kind: 'bad', label: 'B · WA' },
    { x: 136, y: 50, kind: 'ok', label: 'B · 0:28' },
    { x: 196, y: 74, kind: 'bad', label: 'C · WA' },
    { x: 224, y: 74, kind: 'bad', label: 'C · WA' },
    { x: 258, y: 74, kind: 'ok', label: 'C · 1:08' },
    { x: 320, y: 98, kind: 'trap', label: 'D · Trap' },
    { x: 378, y: 98, kind: 'trap', label: 'D · WA' },
  ];
  const activeDot = activeIdx !== null ? dots[activeIdx] : null;

  function handleDotKey(e, idx) {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      setActiveIdx((cur) => (cur === idx ? null : idx));
    }
  }

  return (
    <div className="lp-bento-pm">
      <div className="lp-bento-pm__pills">
        <span className="lp-mini-pill lp-mini-pill--accent" dir="ltr">Penalty −60m</span>
        <span className="lp-mini-pill">{t('فترة خمول 34د')}</span>
        <span className="lp-mini-pill lp-mini-pill--warn">{t('مصيدة 95د')}</span>
        <span
          className={`lp-mini-pill${activeDot ? ' lp-mini-pill--focus' : ''}`}
          dir={activeDot ? 'ltr' : undefined}
          role="status"
          aria-live="polite"
        >
          {activeDot ? activeDot.label : t('قف على أي نقطة')}
        </span>
      </div>
      <svg
        ref={svgRef}
        className="lp-bento-pm__svg"
        viewBox="0 0 430 124"
        fill="none"
        role="group"
        aria-label={t('تحليل جولة الفريق بعد Codeforces')}
      >
        {[26, 50, 74, 98].map((y, idx) => (
          <g key={y}>
            <line x1="28" x2="412" y1={y} y2={y} stroke="var(--border-strong)" strokeDasharray="3 4" />
            <text x="10" y={y + 4} fill="var(--muted-2)" fontSize="10.5" fontWeight="700" fontFamily="var(--font-mono)">
              {String.fromCharCode(65 + idx)}
            </text>
          </g>
        ))}
        <rect
          x="258"
          y="15"
          width="62"
          height="94"
          rx="6"
          fill="color-mix(in srgb, var(--warn) 10%, transparent)"
          stroke="color-mix(in srgb, var(--warn) 38%, transparent)"
          strokeDasharray="2 3"
        />
        {dots.map((d, i) => {
          const isActive = activeIdx === i;
          const color =
            d.kind === 'ok' ? 'var(--easy)' : d.kind === 'trap' ? 'var(--warn)' : 'var(--hard)';
          return (
            <g
              key={d.label + '-' + i}
              className="lp-bento-pm__node"
              tabIndex={0}
              role="button"
              aria-label={d.label}
              aria-pressed={isActive}
              onMouseEnter={() => setActiveIdx(i)}
              onMouseLeave={() => setActiveIdx((cur) => (cur === i ? null : cur))}
              onFocus={() => setActiveIdx(i)}
              onBlur={() => setActiveIdx((cur) => (cur === i ? null : cur))}
              onClick={() => setActiveIdx((cur) => (cur === i ? null : i))}
              onKeyDown={(e) => handleDotKey(e, i)}
            >
              {/* Hit area sized in CSS px via measured SVG width (>= 24px rendered, WCAG 2.2 AA 2.5.8) */}
              <circle cx={d.x} cy={d.y} r={hitR} fill="transparent" />
              <circle
                cx={d.x}
                cy={d.y}
                r={isActive ? 7.5 : d.kind === 'ok' ? 5.8 : 4.8}
                fill={color}
                stroke={isActive ? 'var(--text)' : 'var(--surface)'}
                strokeWidth={isActive ? 2.2 : 1.2}
              />
              <title>{d.label}</title>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function onBentoPointerMove(e) {
  if (e.pointerType === 'touch') return;
  const rect = e.currentTarget.getBoundingClientRect();
  const px = e.clientX - rect.left;
  const py = e.clientY - rect.top;
  e.currentTarget.style.setProperty('--mx', `${px}px`);
  e.currentTarget.style.setProperty('--my', `${py}px`);
}

/** Mini sample runner in Bento Card 02. */
function MiniIdeRunner({ t }) {
  const [phase, setPhase] = useState('accepted');
  const timersRef = useRef([]);

  useEffect(() => {
    const timers = timersRef.current;
    return () => timers.forEach((id) => window.clearTimeout(id));
  }, []);

  function runSample() {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
    setPhase('compiling');
    timersRef.current.push(window.setTimeout(() => setPhase('testing'), 420));
    timersRef.current.push(window.setTimeout(() => setPhase('accepted'), 960));
  }

  const busy = phase === 'compiling' || phase === 'testing';
  const progress = phase === 'compiling' ? '42%' : phase === 'testing' ? '78%' : '100%';

  return (
    <div className="lp-bento-ide">
      <div className="lp-bento-ide__bar" dir="ltr">
        <span>main.cpp</span>
        <button
          type="button"
          className="lp-mini-pill lp-mini-pill--accent lp-bento-ide__run"
          disabled={busy}
          onClick={runSample}
          aria-label={t('جرّب التشغيل')}
        >
          {busy ? t('جاري التشغيل…') : 'Run Ctrl↵'}
        </button>
      </div>
      <div className="lp-bento-ide__prog" aria-hidden="true">
        <span
          className={`lp-bento-ide__prog-fill${busy ? ' lp-bento-ide__prog-fill--busy' : ''}`}
          style={{ width: progress }}
        />
      </div>
      <div className="lp-bento-ide__verdict" role="status" aria-live="polite">
        <span className={`badge ${busy ? 'lp-mini-badge--busy' : 'badge--live'}`}>
          {busy ? <IconClock width={12} height={12} /> : <IconCheck width={12} height={12} />}
          {phase === 'compiling'
            ? t('جاري التجميع…')
            : phase === 'testing'
              ? t('فحص العينات 2/2…')
              : t('مقبول')}
        </span>
        <span className="num" dir="ltr">
          {phase === 'compiling'
            ? 'g++17 -O2'
            : phase === 'testing'
              ? 'sample 2/2'
              : '42ms · 3.1MB · +100'}
        </span>
      </div>
    </div>
  );
}

function formatContestClock(totalSec) {
  const safe = Math.max(0, totalSec);
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/** Live ICPC simulation countdown inside Bento Card 03. */
function MiniContestClock({ t }) {
  const reduceMotion = useReducedMotion();
  const [sec, setSec] = useState(2 * 3600 + 14 * 60 + 36);

  useEffect(() => {
    if (reduceMotion) return undefined;
    const id = window.setInterval(() => {
      setSec((prev) => (prev > 60 ? prev - 1 : 2 * 3600 + 14 * 60 + 36));
    }, 1000);
    return () => window.clearInterval(id);
  }, [reduceMotion]);

  return (
    <div className="lp-bento-contest">
      <div className="lp-bento-contest__head">
        <div className="lp-bento-contest__timer num" dir="ltr">
          {formatContestClock(sec)}
        </div>
        <span className="lp-live-pill">
          <span className="lp-live-dot" aria-hidden="true" />
          {t('مباشر')}
        </span>
      </div>
      <div className="lp-bento-contest__cells" dir="ltr">
        <span className="cell cell--first">A · 0:12</span>
        <span className="cell cell--solved">B · 0:31</span>
        <span className="cell cell--tried">C · −1</span>
      </div>
    </div>
  );
}

function ScrollProgress() {
  const ref = useRef(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    let raf = 0;

    const paint = () => {
      raf = 0;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const progress = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
      el.style.transform = `scaleX(${progress})`;
    };
    const schedule = () => {
      if (!raf) raf = window.requestAnimationFrame(paint);
    };

    paint();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule, { passive: true });
    return () => {
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      if (raf) window.cancelAnimationFrame(raf);
    };
  }, []);

  return <div ref={ref} className="lp-progress" style={{ transform: 'scaleX(0)' }} aria-hidden="true" />;
}

/** Asymmetric 4:8 "1-Keyboard Station Ledger" replacing symmetrical 2-card onboarding row. */
function StationLedger({ t }) {
  const [role, setRole] = useState('student');
  const roleRefs = useRef([]);
  const roles = [
    {
      id: 'student',
      label: 'مسار المتسابق',
      sub: 'حل فردي، تلميحات محسوبة، وتحديات 1v1 وRelay',
      icon: IconCode,
      steps: studentSteps,
      ctaLabel: 'سجل كطالب',
      ctaTo: '/login?mode=register&role=student',
      secondaryTo: '/problems',
      secondaryLabel: 'تصفح المسائل',
    },
    {
      id: 'coach',
      label: 'مسار المدرب وقائد الفريق',
      sub: 'كود دعوة، خريطة إتقان حية، ومحاكاة بتجميد اللوحة',
      icon: IconUsers,
      steps: coachSteps,
      ctaLabel: 'سجل كمدرب',
      ctaTo: '/login?mode=register&role=coach',
      secondaryTo: '/contest',
      secondaryLabel: 'افتح المحاكاة الحية',
    },
  ];

  const active = roles.find((r) => r.id === role) ?? roles[0];

  function onRoleKeyDown(e, idx) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      const nextIdx = (idx + 1) % roles.length;
      setRole(roles[nextIdx].id);
      roleRefs.current[nextIdx]?.focus();
    }
  }

  return (
    <div className="lp-ledger">
      <div className="lp-ledger__rail" role="tablist" aria-label={t('اختر دورك في المنصة')}>
        {roles.map((item, idx) => {
          const Icon = item.icon;
          const isSelected = item.id === active.id;
          return (
            <button
              key={item.id}
              ref={(el) => {
                roleRefs.current[idx] = el;
              }}
              id={`lp-role-tab-${item.id}`}
              type="button"
              role="tab"
              tabIndex={isSelected ? 0 : -1}
              aria-selected={isSelected}
              aria-controls="lp-role-panel"
              className={`lp-ledger__role${isSelected ? ' lp-ledger__role--active' : ''}`}
              onClick={() => setRole(item.id)}
              onKeyDown={(e) => onRoleKeyDown(e, idx)}
            >
              <span className="lp-ledger__role-head">
                <Icon width={17} height={17} />
                <strong>{t(item.label)}</strong>
              </span>
              <span className="lp-ledger__role-sub">{t(item.sub)}</span>
            </button>
          );
        })}

        <div className="lp-ledger__actions">
          <Link to={active.ctaTo} className="btn btn--primary lp-ledger__cta">
            {t(active.ctaLabel)}
            <IconArrow width={14} height={14} className="lp-icon-arrow" />
          </Link>
          <Link to={active.secondaryTo} className="btn btn--ghost lp-ledger__cta">
            {t(active.secondaryLabel)}
          </Link>
        </div>
      </div>

      <div
        id="lp-role-panel"
        role="tabpanel"
        aria-labelledby={`lp-role-tab-${active.id}`}
        className="lp-ledger__stations"
      >
        <ol className="lp-station-list">
          {active.steps.map((step, i) => (
            <li key={step.title} className="lp-station">
              <span className="lp-station__index num" dir="ltr">
                {String(i + 1).padStart(2, '0')}
              </span>
              <div className="lp-station__copy">
                <h3>{t(step.title)}</h3>
                <p>{t(step.line)}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

/**
 * أقسام ما تحت الهيرو (ماركي + المميزات + الرحلة + الهاكاثون + الأسئلة).
 * memo: تغيّر حالة الهيرو (تابات VerdictBench، جولة المعاينة) كان بيعيد
 * رندر الصفحة كلها — الكتلة دي ثابتة بالنسبة للحالات دي فبتتخطى الريندر.
 */
const LandingBelow = memo(function LandingBelow({ t, reduceMotion }) {
  return (
    <>
          {/* Sponsor Marquee */}
          <SponsorMarquee />
  
          {/* ============ Band 2: Asymmetric 12-Col Bento (7:5 / 5:7) ============ */}
          <RevealSection className="lp-section" aria-labelledby="lp-bento-title">
            <div className="lp__container">
              <div className="lp-section__head">
                <SectionLabel num="01">{t('المنصة')}</SectionLabel>
                <h2 className="lp-section__title" id="lp-bento-title">
                  {t('أدوات مصممة للسباق الحقيقي')}
                </h2>
                <p className="lp-section__note">
                  {t('من تشخيص أخطاء Codeforces لحد الحل في المحرر ولوحة النتائج — بدون تشتيت.')}
                </p>
                <Link to="/tools" className="lp-section__tools-link">
                  {t('كل الأدوات')}
                  <IconArrow width={14} height={14} className="lp-icon-arrow" />
                </Link>
              </div>
  
              <motion.div
                className="lp-bento"
                variants={BENTO_STAGGER}
                initial={reduceMotion ? false : 'hidden'}
                whileInView={reduceMotion ? undefined : 'show'}
                viewport={{ once: true, amount: 0.15 }}
              >
                {/* 01 · Flagship Codeforces Team Post-Mortem (7 cols) */}
                <motion.div className="lp-bento__cell lp-bento__cell--wide" variants={BENTO_ITEM}>
                  <article className="lp-bento__card" onPointerMove={onBentoPointerMove}>
                    <div className="lp-bento__meta" dir="ltr">01 · CODEFORCES</div>
                    <h3 className="lp-bento__title">{t('تحليل جولة الفريق بعد Codeforces')}</h3>
                    <p className="lp-bento__desc">
                      {t('كشف الفترات الميتة، المسألة المصيدة، وحساب الجزاء التقديري لـ ICPC من تسليمات فريقك.')}
                    </p>
                    <PostMortemMiniVisual t={t} />
                    <Link to="/cf-postmortem" className="lp-feature__cta">
                      {t('افتح محلّل Codeforces')}
                      <IconArrow width={15} height={15} className="lp-icon-arrow" />
                    </Link>
                  </article>
                </motion.div>
  
                {/* 02 · Interactive IDE (5 cols) */}
                <motion.div className="lp-bento__cell lp-bento__cell--narrow" variants={BENTO_ITEM}>
                  <article className="lp-bento__card" onPointerMove={onBentoPointerMove}>
                    <div className="lp-bento__meta" dir="ltr">02 · ONLINE IDE</div>
                    <h3 className="lp-bento__title">{t('محرر كود وتجربة فورية')}</h3>
                    <p className="lp-bento__desc">
                      {t('تشغيل الأمثلة أو مدخل مخصص قبل التسليم الرسمي مع حفظ تلقائي للمسودات.')}
                    </p>
                    <MiniIdeRunner t={t} />
                    <Link to="/problems" className="lp-feature__cta">
                      {t('افتح بنك المسائل')}
                      <IconArrow width={15} height={15} className="lp-icon-arrow" />
                    </Link>
                  </article>
                </motion.div>
  
                {/* 03 · Live ICPC Contest (5 cols) */}
                <motion.div className="lp-bento__cell lp-bento__cell--narrow" variants={BENTO_ITEM}>
                  <article className="lp-bento__card" onPointerMove={onBentoPointerMove}>
                    <div className="lp-bento__meta" dir="ltr">03 · LIVE CONTEST</div>
                    <h3 className="lp-bento__title">{t('محاكاة ICPC بوقت حقيقي')}</h3>
                    <p className="lp-bento__desc">
                      {t('تايمر فعلي وترتيب بالحلول والجزاء (+20) مع تجميد اللوحة قبل النهاية.')}
                    </p>
                    <MiniContestClock t={t} />
                    <Link to="/contest" className="lp-feature__cta">
                      {t('افتح المحاكاة الحية')}
                      <IconArrow width={15} height={15} className="lp-icon-arrow" />
                    </Link>
                  </article>
                </motion.div>
  
                {/* 04 · Coach & Mastery Heatmap (7 cols) */}
                <motion.div className="lp-bento__cell lp-bento__cell--wide" variants={BENTO_ITEM}>
                  <article className="lp-bento__card" onPointerMove={onBentoPointerMove}>
                    <div className="lp-bento__meta" dir="ltr">04 · TEAM ANALYTICS</div>
                    <h3 className="lp-bento__title">{t('لوحة المدرب وخريطة الإتقان')}</h3>
                    <p className="lp-bento__desc">
                      {t('إتقان كل عضو في المواضيع الأساسية من التسليمات الفعلية، من غير جداول يدوية.')}
                    </p>
                    <div className="lp-bento-heat" aria-hidden="true">
                      <span />
                      {BENTO_TOPICS.map((topic) => (
                        <span key={topic} className="lp-bento-heat__col" dir="ltr">{topic}</span>
                      ))}
                      {BENTO_HEAT.map((row) => (
                        <Fragment key={row.name}>
                          <span className="lp-bento-heat__name" dir="ltr">{row.name}</span>
                          {row.scores.map((val, idx) => (
                            <span
                              key={`${row.name}-${BENTO_TOPICS[idx]}`}
                              className="lp-bento-heat__cell num"
                              style={{
                                background: `color-mix(in srgb, var(--accent) ${Math.round(10 + (val / 100) * 34)}%, var(--surface-2))`,
                              }}
                            >
                              {val}
                            </span>
                          ))}
                        </Fragment>
                      ))}
                    </div>
                    <Link to="/coach" className="lp-feature__cta">
                      {t('افتح لوحة المدرب')}
                      <IconArrow width={15} height={15} className="lp-icon-arrow" />
                    </Link>
                  </article>
                </motion.div>
              </motion.div>
            </div>
          </RevealSection>
  
          {/* ============ Band 3: Asymmetric 4:8 Station Ledger (Contestant & Coach) ============ */}
          <RevealSection className="lp-section lp-section--soft" aria-labelledby="lp-journey-title">
            <div className="lp__container">
              <div className="lp-section__head">
                <SectionLabel num="02">{t('إزاي تبدأ')}</SectionLabel>
                <h2 className="lp-section__title" id="lp-journey-title">{t('طريقان — طالب ومدرب')}</h2>
                <p className="lp-section__note">{t('نفس المنصة ونفس البيانات. الفرق في اللي بتعمله أول ما تدخل.')}</p>
              </div>
  
              <StationLedger t={t} />
            </div>
          </RevealSection>
  
          {/* ============ Band 4: Judge Hackathon 2026 & Sponsors ============ */}
          <RevealSection className="lp-section lp-section--hack" aria-labelledby="lp-hack-title">
            <div className="lp__container">
              <div className="lp-hack">
                <div className="lp-hack__intro">
                  <SectionLabel num="03">{t('الهاكاثون')}</SectionLabel>
                  <h2 className="lp-hack__title" id="lp-hack-title">
                    {t('Judge Hackathon 2026 — منصة ICPC Hub كمشروع تقديم')}
                  </h2>
                  <p className="lp-hack__line">
                    {t('المنصة دي هي مشروع التقديم لهاكاثون Judge Hackathon 2026 (المعروف في إعلان المنظمين باسم JudgeCraft) اللي بينظّمه مجتمع BATU ICPC من 16 لـ 20 ديسمبر 2026.')}
                  </p>
                </div>
                <dl className="lp-hack__rows">
                  <div className="lp-hack__row">
                    <dt>{t('الفترة')}</dt>
                    <dd>{t('16–20 ديسمبر 2026')} · BATU ICPC DevSec</dd>
                  </div>
                  <div className="lp-hack__row">
                    <dt>{t('اللي بنقدّمه')}</dt>
                    <dd>{t('منصة شغالة: بنك مسائل، تلميحات، لوحة مدرب، ومسابقات — مع كود وتوثيق.')}</dd>
                  </div>
                  <div className="lp-hack__row">
                    <dt>{t('الحالة')}</dt>
                    <dd>{t('تطوير مستمر — البنك بيكبر على دفعات متحققة، والتصحيح بيتفعّل على سيرفر المسابقة.')}</dd>
                  </div>
                </dl>
              </div>
  
              <HackathonSponsors />
            </div>
          </RevealSection>
  
          {/* ============ Band 5: FAQ ============ */}
          <RevealSection className="lp-section lp-section--soft" aria-labelledby="lp-faq-title">
            <div className="lp__container">
              <div className="lp-section__head">
                <SectionLabel num="04">{t('أسئلة بتتكرر')}</SectionLabel>
                <h2 className="lp-section__title" id="lp-faq-title">{t('ابدأ وأنت عارف الخطوة الجاية')}</h2>
                <p className="lp-section__note">{t('إجابات سريعة عن المسائل والتلميحات والفرق والمسابقات.')}</p>
              </div>
  
              <div className="lp-faq">
                {FAQ_ITEMS.map(({ question, answer }) => (
                  <details className="lp-faq__item" key={question}>
                    <summary>{t(question)}</summary>
                    <p>{t(answer)}</p>
                  </details>
                ))}
              </div>
            </div>
          </RevealSection>
    </>
  );
});

export default function Landing() {
  const t = useT();
  const reduceMotion = useReducedMotion();
  const wbRef = useRef(null);
  const wbRafRef = useRef(0);
  const wbPtrRef = useRef({ el: null, x: 0, y: 0 });
  const wbTabRefs = useRef([]);
  const [heroTab, setHeroTab] = useState('bank');
  const [arenaPhase, setArenaPhase] = useState('practice');
  const [tourStopped, setTourStopped] = useState(false);
  const [tourHovered, setTourHovered] = useState(false);
  const [tourFocused, setTourFocused] = useState(false);
  const [wbInView, setWbInView] = useState(true);
  const [pageVisible, setPageVisible] = useState(
    () => (typeof document === 'undefined' ? true : !document.hidden),
  );
  const [stats, setStats] = useState(null);
  const [flags, setFlags] = useState(null);
  const [problems, setProblems] = useState([]);
  const [problemsLoading, setProblemsLoading] = useState(true);
  const [problemsFailed, setProblemsFailed] = useState(false);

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
    request('/api/problems?limit=6', { auth: false })
      .then((data) => {
        if (!alive) return;
        const items = Array.isArray(data?.items) ? data.items : [];
        setProblems(items);
        setProblemsFailed(items.length === 0);
      })
      .catch(() => {
        if (alive) setProblemsFailed(true);
      })
      .finally(() => {
        if (alive) setProblemsLoading(false);
      });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    const onVisibility = () => setPageVisible(!document.hidden);
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  useEffect(() => {
    const el = wbRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return undefined;
    const io = new IntersectionObserver(
      ([entry]) => setWbInView(entry.isIntersecting),
      { threshold: 0.1 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => () => {
    if (wbRafRef.current) window.cancelAnimationFrame(wbRafRef.current);
  }, []);

  const tourHolding = tourHovered || tourFocused || !pageVisible || !wbInView;

  useEffect(() => {
    if (reduceMotion || tourStopped || tourHolding) return undefined;
    const timer = window.setTimeout(() => {
      setHeroTab((current) => nextPreviewTab(current));
    }, PREVIEW_TOUR_MS);
    return () => window.clearTimeout(timer);
  }, [reduceMotion, tourStopped, tourHolding, heroTab]);

  function handleWorkbenchPointerEnter(e) {
    if (e.pointerType !== 'touch') setTourHovered(true);
  }

  function handleWorkbenchPointerMove(e) {
    if (reduceMotion || e.pointerType === 'touch') return;
    wbPtrRef.current = { el: e.currentTarget, x: e.clientX, y: e.clientY };
    if (wbRafRef.current) return;
    wbRafRef.current = window.requestAnimationFrame(() => {
      wbRafRef.current = 0;
      const { el, x, y } = wbPtrRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      el.style.setProperty('--wb-x', `${(((x - rect.left) / Math.max(1, rect.width)) * 100).toFixed(1)}%`);
      el.style.setProperty('--wb-y', `${(((y - rect.top) / Math.max(1, rect.height)) * 100).toFixed(1)}%`);
    });
  }

  function handleWorkbenchPointerLeave(e) {
    setTourHovered(false);
    if (wbRafRef.current) {
      window.cancelAnimationFrame(wbRafRef.current);
      wbRafRef.current = 0;
    }
    e.currentTarget.style.setProperty('--wb-x', '50%');
    e.currentTarget.style.setProperty('--wb-y', '0%');
  }

  function handleWorkbenchBlur(e) {
    if (!e.currentTarget.contains(e.relatedTarget)) setTourFocused(false);
  }

  function handleWorkbenchTabKeyDown(e, idx) {
    const isRtl = typeof document !== 'undefined' && document.documentElement.dir === 'rtl';
    const nextKey = isRtl ? 'ArrowLeft' : 'ArrowRight';
    const prevKey = isRtl ? 'ArrowRight' : 'ArrowLeft';
    let targetIdx = null;
    if (e.key === nextKey) targetIdx = (idx + 1) % WORKBENCH_TABS.length;
    else if (e.key === prevKey) targetIdx = (idx - 1 + WORKBENCH_TABS.length) % WORKBENCH_TABS.length;
    else if (e.key === 'Home') targetIdx = 0;
    else if (e.key === 'End') targetIdx = WORKBENCH_TABS.length - 1;
    if (targetIdx !== null) {
      e.preventDefault();
      const next = WORKBENCH_TABS[targetIdx];
      setHeroTab(next.id);
      setTourStopped(true);
      wbTabRefs.current[targetIdx]?.focus();
    }
  }

  const judgingOn = flags ? flags.judging_enabled !== false : null;
  const problemsCount = formatNumber(stats?.problems);
  const testsCount = formatNumber(stats?.tests);
  const hasPublicContests = Number(stats?.contests) > 0;

  return (
    <div className="lp" data-arena-phase={arenaPhase}>
      <a className="lp__skip" href="#lp-main">{t('تخطي للمحتوى')}</a>


      <PublicNavbar
        isLanding
        progressSlot={!reduceMotion ? <ScrollProgress /> : null}
      />

      <main id="lp-main">
        {/* ============ Band 1: Championship Daylight Press Asymmetric 7:5 Masthead ============ */}
        <section className="lp-hero">
          <ConstellationCanvas />

          <div className="lp__container lp-hero__stack">
            {/* Arena Telemetry Rule: typographic packet header, zero decorative pill badges */}
            <div className="lp-telemetry">
              <span className="lp-telemetry__code num" dir="ltr">
                ICPC HUB // JUDGECRAFT 2026
              </span>
              <span className="lp-telemetry__sep" aria-hidden="true" />
              <span className="lp-telemetry__spec">
                {arenaPhase === 'frozen'
                  ? t('طور التجميد: الساعة الأخيرة (? قبل حسم Resolver)')
                  : arenaPhase === 'live'
                    ? t('أول حل مقبول يرفع بالون المسألة في القاعة')
                    : t('حزمة مسائل أصلية · C++17 / Python 3 / Java 17 · جزاء +20 دقيقة')}
              </span>
            </div>

            <div className="lp-masthead">
              <div className="lp-masthead__lead">
                <h1 className="lp-title">
                  <span className="lp-title__muted">{t('من أول مسألة')}</span>
                  <br />
                  <em>{t('لحد لوحة النتائج النهائية')}</em>
                </h1>

                <p className="lp-lead">
                  {t('بنك مسائل مصنّف بالموضوع والمستوى، تلميحات تدريجية بخصم واضح، ومحرر كود — وبعدها لوحة مدرب ومحاكاة مسابقة. التسليم الواحد بيغذّي التدريب والترتيب وتقرير المدرب.')}
                </p>

                <div className="lp-cta">
                  <Magnetic>
                    <Link to="/login?mode=register&role=student" className="lp-btn-ink lp-btn-ink--lg">
                      {t('ابدأ التدريب')}
                      <span className="lp-arrow-swap" aria-hidden="true">
                        <IconArrow width={15} height={15} className="lp-icon-arrow lp-arrow-swap__a" />
                        <IconArrow width={15} height={15} className="lp-icon-arrow lp-arrow-swap__b" />
                      </span>
                    </Link>
                  </Magnetic>
                  <Link to="/problems" className="lp-btn-outline">
                    {t('تصفح المسائل')}
                  </Link>
                  <Link to="/tools" className="lp-btn-link">
                    {t('استكشف الأدوات')}
                    <IconArrow width={14} height={14} className="lp-icon-arrow" />
                  </Link>
                </div>

                {stats && (problemsCount || testsCount || hasPublicContests) && (
                  <dl className="lp-metrics">
                    {problemsCount && (
                      <div className="lp-metrics__item">
                        <dt className="num" dir="ltr">
                          <NumberTicker value={stats.problems} />
                        </dt>
                        <dd>{t('مسألة منشورة في البنك')}</dd>
                      </div>
                    )}
                    {testsCount && (
                      <div className="lp-metrics__item">
                        <dt className="num" dir="ltr">
                          <NumberTicker value={stats.tests} />
                        </dt>
                        <dd>{t('اختبار بيتحسب عليه الحل')}</dd>
                      </div>
                    )}
                    {hasPublicContests && (
                      <div className="lp-metrics__item">
                        <dt className="num" dir="ltr">
                          <NumberTicker value={Number(stats.contests)} />
                        </dt>
                        <dd>
                          {Number(stats.contests) === 1
                            ? t('مسابقة عامة واحدة')
                            : t('مسابقة عامة')}
                        </dd>
                      </div>
                    )}
                  </dl>
                )}

                {judgingOn === false && (
                  <p className="lp-hero__judging">
                    <IconClock width={13} height={13} />
                    {t('التصحيح التلقائي على النسخة العامة متوقف مؤقتًا، والمسائل والتلميحات شغالة')}
                  </p>
                )}
              </div>

              {/* Signature Interactive ICPC Verdict & Freeze Bench (5 cols) */}
              <VerdictBench onPhaseChange={setArenaPhase} />
            </div>

            {/* Full-width Live Platform Workbench */}
            <div
              ref={wbRef}
              className="lp-workbench"
              onPointerEnter={handleWorkbenchPointerEnter}
              onPointerMove={handleWorkbenchPointerMove}
              onPointerLeave={handleWorkbenchPointerLeave}
              onFocusCapture={() => setTourFocused(true)}
              onBlurCapture={handleWorkbenchBlur}
            >
              <div className="lp-workbench__chrome">
                <div className="lp-dots" aria-hidden="true">
                  <span /><span /><span />
                </div>
                <div className="lp-stage__tabs" role="tablist" aria-label={t('معاينة المنصة')}>
                  {WORKBENCH_TABS.map((tab, idx) => {
                    const active = heroTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        ref={(el) => {
                          wbTabRefs.current[idx] = el;
                        }}
                        id={`lp-wb-tab-${tab.id}`}
                        type="button"
                        role="tab"
                        tabIndex={active ? 0 : -1}
                        aria-selected={active}
                        aria-controls={`lp-wb-panel-${tab.id}`}
                        className={`lp-stage__tab${active ? ' lp-stage__tab--active' : ''}`}
                        onClick={() => {
                          setHeroTab(tab.id);
                          setTourStopped(true);
                        }}
                        onKeyDown={(e) => handleWorkbenchTabKeyDown(e, idx)}
                      >
                        {active &&
                          (reduceMotion ? (
                            <span className="lp-stage__tab-pill" aria-hidden="true" />
                          ) : (
                            <motion.span
                              layoutId="lp-workbench-tab"
                              className="lp-stage__tab-pill"
                              aria-hidden="true"
                              transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                            />
                          ))}
                        <span>{t(tab.label)}</span>
                      </button>
                    );
                  })}
                </div>
                <span className="lp-workbench__meta num" dir="ltr">C++17 · Python 3 · Java 17</span>
                {!reduceMotion && !tourStopped && (
                  <span
                    key={`${heroTab}-${tourHolding ? 'hold' : 'run'}`}
                    className={`lp-workbench__tour${tourHolding ? ' lp-workbench__tour--hold' : ''}`}
                    aria-hidden="true"
                  >
                    {!tourHolding && (
                      <span
                        className="lp-workbench__tour-fill"
                        style={{ animationDuration: `${PREVIEW_TOUR_MS}ms` }}
                      />
                    )}
                  </span>
                )}
              </div>

              <div className="lp-stage__body">
                {WORKBENCH_TABS.map((tab) => {
                  const active = heroTab === tab.id;
                  return (
                    <div
                      key={tab.id}
                      id={`lp-wb-panel-${tab.id}`}
                      className="lp-stage__panel"
                      role="tabpanel"
                      aria-labelledby={`lp-wb-tab-${tab.id}`}
                      aria-hidden={!active || undefined}
                      data-inactive={!active ? 'true' : undefined}
                      inert={!active || undefined}
                    >
                      {tab.id === 'bank' && (
                        <ProblemBankPreview
                          problems={problems}
                          loading={problemsLoading}
                          failed={problemsFailed}
                          judgingOn={judgingOn}
                        />
                      )}
                      {tab.id === 'ide' && <SolvePreview judgingOn={judgingOn} />}
                      {tab.id === 'contest' && <ContestPreview />}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        <LandingBelow t={t} reduceMotion={reduceMotion} />
      </main>

      <PublicFooter />
    </div>
  );
}
