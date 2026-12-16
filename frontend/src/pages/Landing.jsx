import { Fragment, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import HackathonSponsors, { SponsorMarquee } from '../components/HackathonSponsors';
import { PublicFooter, PublicNavbar } from '../components/PublicShell';
import IntroSequence, { shouldPlayIntro } from '../components/IntroSequence';
import {
  BlurText,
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

const BENTO_TOPICS = ['DP', 'Graphs', 'Greedy', 'Strings', 'Math', 'DS'];
const BENTO_HEAT = [
  { name: 'Omar K.', scores: [82, 64, 71, 58, 77, 69] },
  { name: 'Sara M.', scores: [55, 73, 48, 80, 62, 51] },
  { name: 'Youssef A.', scores: [31, 22, 45, 38, 27, 19] },
];

const EASE_OUT = [0.22, 1, 0.36, 1];
const BENTO_STAGGER = {
  hidden: {},
  show: { transition: { staggerChildren: 0.08, delayChildren: 0.06 } },
};
const BENTO_ITEM = {
  hidden: { opacity: 0, y: 26 },
  show: { opacity: 1, y: 0, transition: { duration: 0.65, ease: EASE_OUT } },
};
const PATH_STAGGER = {
  hidden: {},
  show: { transition: { staggerChildren: 0.08, delayChildren: 0.16 } },
};
const PATH_ITEM = {
  hidden: { opacity: 0, y: 12 },
  show: { opacity: 1, y: 0, transition: { duration: 0.45, ease: EASE_OUT } },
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
      initial={reduceMotion ? false : { opacity: 0, y: 26 }}
      whileInView={reduceMotion ? undefined : { opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.12 }}
      transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
    >
      {children}
    </motion.section>
  );
}

/** خطوات المسار (طالب/مدرب) — بتظهر متسلسلة مع رسم سكة الأرقام أول ما القسم يدخل الشاشة. */
function PathStepList({ steps, t }) {
  const reduceMotion = useReducedMotion();
  return (
    <div className="lp-path__steps-wrap">
      <motion.span
        className="lp-path__rail"
        aria-hidden="true"
        initial={reduceMotion ? false : { scaleY: 0 }}
        whileInView={reduceMotion ? undefined : { scaleY: 1 }}
        viewport={{ once: true, amount: 0.2 }}
        transition={{ duration: 0.75, ease: EASE_OUT, delay: 0.08 }}
      />
      <motion.ol
        className="lp-path__steps"
        variants={PATH_STAGGER}
        initial={reduceMotion ? false : 'hidden'}
        whileInView={reduceMotion ? undefined : 'show'}
        viewport={{ once: true, amount: 0.25 }}
      >
        {steps.map((step, i) => (
          <motion.li key={step.title} variants={PATH_ITEM}>
            <span className="num lp-path__num" dir="ltr">{String(i + 1).padStart(2, '0')}</span>
            <span>
              <strong>{t(step.title)}</strong>
              <span>{t(step.line)}</span>
            </span>
          </motion.li>
        ))}
      </motion.ol>
    </div>
  );
}

/** هالات ضوء بطيئة خلف الهيرو — حركة transform فقط على طبقات مفصولة، بتتوقف مع تقليل الحركة. */
function HeroAurora() {
  return (
    <div className="lp-hero__aurora" aria-hidden="true">
      <span className="lp-hero__aurora-a" />
      <span className="lp-hero__aurora-b" />
      <span className="lp-hero__aurora-c" />
    </div>
  );
}

/** قوس أفق هندسي خفيف خلف الهيرو — مرسوم بـ SVG صافي بدون أي blobs عشوائية. */
function HeroHorizon() {
  return (
    <svg
      className="lp-hero__horizon"
      viewBox="0 0 1440 480"
      fill="none"
      preserveAspectRatio="xMidYMax slice"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="lp-horizon-stroke" x1="0" y1="0" x2="1440" y2="0" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#22d3ae" stopOpacity="0" />
          <stop offset="22%" stopColor="#22d3ae" stopOpacity="0.5" />
          <stop offset="50%" stopColor="#6efce8" stopOpacity="1" />
          <stop offset="78%" stopColor="#06b6d4" stopOpacity="0.5" />
          <stop offset="100%" stopColor="#06b6d4" stopOpacity="0" />
        </linearGradient>
        <radialGradient id="lp-horizon-fill" cx="50%" cy="100%" r="65%">
          <stop offset="0%" stopColor="#06b6d4" stopOpacity="0.22" />
          <stop offset="48%" stopColor="#22d3ae" stopOpacity="0.07" />
          <stop offset="100%" stopColor="var(--bg)" stopOpacity="0" />
        </radialGradient>
        <filter id="lp-horizon-glow" x="-10%" y="-40%" width="120%" height="180%">
          <feGaussianBlur stdDeviation="12" />
        </filter>
      </defs>
      <ellipse className="lp-horizon__fill" cx="720" cy="460" rx="680" ry="260" fill="url(#lp-horizon-fill)" />
      <path
        className="lp-horizon__glow"
        d="M -60 440 Q 720 120 1500 440"
        stroke="url(#lp-horizon-stroke)"
        strokeWidth="7"
        filter="url(#lp-horizon-glow)"
        opacity="0.6"
      />
      <path
        className="lp-horizon__arc"
        d="M -60 440 Q 720 120 1500 440"
        stroke="url(#lp-horizon-stroke)"
        strokeWidth="1.5"
      />
      <path
        className="lp-horizon__comet"
        d="M -60 440 Q 720 120 1500 440"
        pathLength="100"
        stroke="#9ffcf0"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeDasharray="14 86"
      />
      <path
        className="lp-horizon__comet lp-horizon__comet--fast"
        d="M -60 440 Q 720 120 1500 440"
        pathLength="100"
        stroke="#22d3ae"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeDasharray="6 94"
      />
      <path
        className="lp-horizon__dots"
        d="M 120 455 Q 720 215 1320 455"
        stroke="url(#lp-horizon-stroke)"
        strokeWidth="1"
        strokeDasharray="4 8"
      />
      <path
        className="lp-horizon__comet lp-horizon__comet--late"
        d="M 120 455 Q 720 215 1320 455"
        pathLength="100"
        stroke="#67e8f9"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeDasharray="9 91"
      />
    </svg>
  );
}

/** رسم توضيحي تفاعلي مصغّر لتحليل جولة Codeforces داخل كارت البينتو الأول. */
function PostMortemMiniVisual({ t }) {
  const [activeIdx, setActiveIdx] = useState(null);
  const dots = [
    { x: 46, y: 26, kind: 'ok', label: 'A · 0:09' },
    { x: 108, y: 50, kind: 'bad', label: 'B · WA' },
    { x: 132, y: 50, kind: 'ok', label: 'B · 0:28' },
    { x: 196, y: 74, kind: 'bad', label: 'C · WA' },
    { x: 222, y: 74, kind: 'bad', label: 'C · WA' },
    { x: 256, y: 74, kind: 'ok', label: 'C · 1:08' },
    { x: 320, y: 98, kind: 'trap', label: 'D · Trap' },
    { x: 378, y: 98, kind: 'trap', label: 'D · WA' },
  ];
  const activeDot = activeIdx !== null ? dots[activeIdx] : null;
  return (
    <div className="lp-bento-pm">
      <div className="lp-bento-pm__pills">
        <span className="lp-mini-pill lp-mini-pill--accent" dir="ltr">Penalty −60m</span>
        <span className="lp-mini-pill">{t('فترة خمول 34د')}</span>
        <span className="lp-mini-pill lp-mini-pill--warn">{t('مصيدة 95د')}</span>
        <span
          className={`lp-mini-pill${activeDot ? ' lp-mini-pill--focus' : ''}`}
          dir={activeDot ? 'ltr' : undefined}
        >
          {activeDot ? activeDot.label : t('قف على أي نقطة')}
        </span>
      </div>
      <svg
        className="lp-bento-pm__svg"
        viewBox="0 0 430 122"
        fill="none"
        role="img"
        aria-label={t('تحليل جولة الفريق بعد Codeforces')}
      >
        {[26, 50, 74, 98].map((y, idx) => (
          <g key={y}>
            <line x1="28" x2="412" y1={y} y2={y} stroke="rgba(255,255,255,0.08)" strokeDasharray="3 4" />
            <text x="10" y={y + 4} fill="#8a98a6" fontSize="10" fontFamily="var(--font-mono)">
              {String.fromCharCode(65 + idx)}
            </text>
          </g>
        ))}
        <rect x="256" y="16" width="64" height="92" rx="6" fill="rgba(232,178,74,0.08)" stroke="rgba(232,178,74,0.28)" strokeDasharray="2 3" />
        {dots.map((d, i) => {
          const isActive = activeIdx === i;
          return (
            <circle
              key={d.label + '-' + i}
              cx={d.x}
              cy={d.y}
              r={isActive ? (d.kind === 'ok' ? 7.5 : 6.5) : (d.kind === 'ok' ? 5.5 : 4.5)}
              fill={d.kind === 'ok' ? '#22d3ae' : d.kind === 'trap' ? '#e8b24a' : '#f2645a'}
              stroke={isActive ? '#ffffff' : 'transparent'}
              strokeWidth={isActive ? 2 : 0}
              tabIndex={0}
              role="button"
              aria-label={d.label}
              onMouseEnter={() => setActiveIdx(i)}
              onMouseLeave={() => setActiveIdx((cur) => (cur === i ? null : cur))}
              onFocus={() => setActiveIdx(i)}
              onBlur={() => setActiveIdx((cur) => (cur === i ? null : cur))}
              onClick={() => setActiveIdx((cur) => (cur === i ? null : i))}
            >
              <title>{d.label}</title>
            </circle>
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
  const rx = ((py / Math.max(1, rect.height) - 0.5) * -4.4).toFixed(2);
  const ry = ((px / Math.max(1, rect.width) - 0.5) * 4.4).toFixed(2);
  e.currentTarget.style.setProperty('--rx', `${rx}deg`);
  e.currentTarget.style.setProperty('--ry', `${ry}deg`);
}

function onBentoPointerLeave(e) {
  e.currentTarget.style.setProperty('--rx', '0deg');
  e.currentTarget.style.setProperty('--ry', '0deg');
}

/** محرر مصغّر تفاعلي في البطاقة الثانية: يحاكي تجميع وتشغيل العينات والقبول. */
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
      <div className="lp-bento-ide__verdict">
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

/** ساعة عدّ تنازلي حية في البطاقة الثالثة تحاكي زمن مسابقة ICPC. */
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

/**
 * شريط تقدم القراءة — بديل خفيف لـ useScroll/useSpring بتاع Motion.
 * Motion كان بيعمل read phase لأبعاد الصفحة في أول frame بعد الرسم، فيفرض
 * style+layout على الـ DOM كله وقت المقدمة (stall ~0.7s). هنا مفيش أي قياس
 * وقت الـ mount: بنقرأ أبعاد الصفحة بس جوه rAF وقت السكرول الفعلي، وبنكتب
 * transform مباشرة على العنصر من غير إعادة رندر React.
 */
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

export default function Landing() {
  const t = useT();
  const reduceMotion = useReducedMotion();
  const heroRef = useRef(null);
  const heroRafRef = useRef(0);
  const heroPtrRef = useRef({ x: 0, y: 0 });
  const wbRafRef = useRef(0);
  const wbPtrRef = useRef({ el: null, x: 0, y: 0 });
  const [heroTab, setHeroTab] = useState('bank');
  const [tourStopped, setTourStopped] = useState(false);
  const [tourHovered, setTourHovered] = useState(false);
  const [tourFocused, setTourFocused] = useState(false);
  const [pageVisible, setPageVisible] = useState(
    () => (typeof document === 'undefined' ? true : !document.hidden),
  );
  const [stats, setStats] = useState(null);
  const [flags, setFlags] = useState(null);
  const [problems, setProblems] = useState([]);
  const [problemsLoading, setProblemsLoading] = useState(true);
  const [problemsFailed, setProblemsFailed] = useState(false);
  const [introActive, setIntroActive] = useState(shouldPlayIntro);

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

  useEffect(() => () => {
    if (heroRafRef.current) window.cancelAnimationFrame(heroRafRef.current);
    if (wbRafRef.current) window.cancelAnimationFrame(wbRafRef.current);
  }, []);

  // بارالاكس خفيف لطبقات الهيرو مع السكرول: بنقرأ scrollY جوه rAF وبنكتب متغير CSS واحد بس.
  useEffect(() => {
    const el = heroRef.current;
    if (!el || reduceMotion) return undefined;
    let raf = 0;
    const paint = () => {
      raf = 0;
      const y = Math.min(1, Math.max(0, window.scrollY / Math.max(420, window.innerHeight * 0.95)));
      el.style.setProperty('--lp-scroll', y.toFixed(3));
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
  }, [reduceMotion]);

  const tourHolding = tourHovered || tourFocused || !pageVisible;

  // جولة تلقائية على تبويبات مسرح العرض — بتقف أول ما المستخدم يhover أو يعمل focus أو يختار تبويب.
  useEffect(() => {
    if (reduceMotion || introActive || tourStopped || tourHolding) return undefined;
    const timer = window.setTimeout(() => {
      setHeroTab((current) => nextPreviewTab(current));
    }, PREVIEW_TOUR_MS);
    return () => window.clearTimeout(timer);
  }, [reduceMotion, introActive, tourStopped, tourHolding, heroTab]);

  function handleHeroPointerMove(e) {
    if (reduceMotion || e.pointerType === 'touch') return;
    heroPtrRef.current = { x: e.clientX, y: e.clientY };
    if (heroRafRef.current) return;
    heroRafRef.current = window.requestAnimationFrame(() => {
      heroRafRef.current = 0;
      const el = heroRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const { x, y } = heroPtrRef.current;
      const px = Math.max(-1, Math.min(1, ((x - rect.left) / Math.max(1, rect.width) - 0.5) * 2));
      const py = Math.max(-1, Math.min(1, ((y - rect.top) / Math.max(1, rect.height) - 0.5) * 2));
      el.style.setProperty('--lp-px', px.toFixed(3));
      el.style.setProperty('--lp-py', py.toFixed(3));
    });
  }

  function handleHeroPointerLeave() {
    const el = heroRef.current;
    if (!el) return;
    if (heroRafRef.current) {
      window.cancelAnimationFrame(heroRafRef.current);
      heroRafRef.current = 0;
    }
    el.style.setProperty('--lp-px', '0');
    el.style.setProperty('--lp-py', '0');
  }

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

  function heroItem(delay) {
    if (reduceMotion) return {};
    return {
      initial: { opacity: 0, y: 18 },
      animate: introActive ? { opacity: 0, y: 18 } : { opacity: 1, y: 0 },
      transition: { duration: 0.62, delay: introActive ? 0 : delay, ease: EASE_OUT },
    };
  }

  const judgingOn = flags ? flags.judging_enabled !== false : null;
  const problemsCount = formatNumber(stats?.problems);
  const testsCount = formatNumber(stats?.tests);
  const contestsCount = formatNumber(stats?.contests);

  return (
    <div className={`lp${introActive ? ' lp--intro' : ''}`}>
      <IntroSequence onActiveChange={setIntroActive} />
      <a className="lp__skip" href="#lp-main">{t('تخطي للمحتوى')}</a>
      {!reduceMotion && <ScrollProgress />}

      <PublicNavbar isLanding inert={introActive} />

      <main id="lp-main" inert={introActive}>
        {/* ============ Band 1: الهيرو التحريري المتمركز + مسرح العرض السينمائي ============ */}
        <section
          className="lp-hero"
          ref={heroRef}
          onPointerMove={handleHeroPointerMove}
          onPointerLeave={handleHeroPointerLeave}
        >
          <HeroAurora />
          <ConstellationCanvas />
          <HeroHorizon />

          <div className="lp__container lp-hero__stack">
            <div className="lp-hero__center">
              <motion.div className="lp-eyebrow" {...heroItem(0.02)}>
                <span className="lp-eyebrow__tag" dir="ltr">JudgeCraft 2026</span>
                <span>{t('منصة تدريب ومسابقات ICPC')}</span>
              </motion.div>

              <motion.div className="lp-title-wrap" {...heroItem(0.06)}>
                <span className="lp-sticker lp-sticker--a" aria-hidden="true">
                  {problemsCount ? (
                    <>
                      <span className="num" dir="ltr">{problemsCount}</span> {t('مسائل منشورة')}
                    </>
                  ) : (
                    t('بنك مسائل متدرج')
                  )}
                </span>
                <span className="lp-sticker lp-sticker--b" dir="ltr" aria-hidden="true">
                  C++17 · Python · Java
                </span>
                <h1 className="lp-title">
                  <span className="lp-title__muted">
                    <BlurText text={t('من أول مسألة')} ready={!introActive} />
                  </span>
                  <br />
                  <em>
                    <BlurText text={t('لحد لوحة النتائج النهائية')} delay={0.14} ready={!introActive} />
                  </em>
                </h1>
              </motion.div>

              <motion.p className="lp-lead" {...heroItem(0.34)}>
                {t('بنك مسائل مصنّف بالموضوع والمستوى، تلميحات تدريجية بخصم واضح، ومحرر كود — وبعدها لوحة مدرب ومحاكاة مسابقة. التسليم الواحد بيغذّي التدريب والترتيب وتقرير المدرب.')}
              </motion.p>

              <motion.div className="lp-cta" {...heroItem(0.46)}>
                <Magnetic>
                  <Link to="/login?mode=register&role=student" className="lp-btn-white lp-btn-white--lg">
                    {t('ابدأ التدريب')}
                    <span className="lp-arrow-swap" aria-hidden="true">
                      <IconArrow width={15} height={15} className="lp-icon-arrow lp-arrow-swap__a" />
                      <IconArrow width={15} height={15} className="lp-icon-arrow lp-arrow-swap__b" />
                    </span>
                  </Link>
                </Magnetic>
                <Link to="/tools" className="lp-btn-glass">
                  {t('استكشف الأدوات')}
                </Link>
                <Link to="/problems" className="lp-btn-link">
                  {t('تصفح المسائل')}
                  <IconArrow width={14} height={14} className="lp-icon-arrow" />
                </Link>
              </motion.div>

              {stats && (
                <motion.dl className="lp-metrics" {...heroItem(0.58)}>
                  {problemsCount && (
                    <div className="lp-metrics__item">
                      <dt className="num" dir="ltr">
                        <NumberTicker value={stats.problems} ready={!introActive} />
                      </dt>
                      <dd>{t('مسألة منشورة في البنك')}</dd>
                    </div>
                  )}
                  {testsCount && (
                    <div className="lp-metrics__item">
                      <dt className="num" dir="ltr">
                        <NumberTicker value={stats.tests} ready={!introActive} />
                      </dt>
                      <dd>{t('اختبار بيتحسب عليه الحل')}</dd>
                    </div>
                  )}
                  <div className="lp-metrics__item">
                    <dt className="num" dir="ltr">
                      <NumberTicker
                        value={Number(stats?.contests) > 0 ? Number(stats.contests) : 3}
                        ready={!introActive}
                      />
                    </dt>
                    <dd>
                      {Number(stats?.contests) === 1
                        ? t('مسابقة عامة واحدة')
                        : Number(stats?.contests) > 0
                          ? t('مسابقة عامة')
                          : t('لغات برمجة مدعومة')}
                    </dd>
                  </div>
                </motion.dl>
              )}

              {judgingOn === false && (
                <motion.p className="lp-hero__judging" {...heroItem(0.66)}>
                  <IconClock width={13} height={13} />
                  {t('التصحيح التلقائي على النسخة العامة متوقف مؤقتًا، والمسائل والتلميحات شغالة')}
                </motion.p>
              )}
            </div>

            {/* مسرح العرض السينمائي التفاعلي بعرض الصفحة */}
            <motion.div
              className="lp-workbench"
              initial={reduceMotion ? false : { opacity: 0, y: 26, scale: 0.985 }}
              animate={
                reduceMotion
                  ? undefined
                  : introActive
                    ? { opacity: 0, y: 26, scale: 0.985 }
                    : { opacity: 1, y: 0, scale: 1 }
              }
              transition={{ duration: 0.72, delay: introActive ? 0 : 0.2, ease: EASE_OUT }}
              onPointerEnter={handleWorkbenchPointerEnter}
              onPointerMove={handleWorkbenchPointerMove}
              onPointerLeave={handleWorkbenchPointerLeave}
              onFocusCapture={() => setTourFocused(true)}
              onBlurCapture={handleWorkbenchBlur}
            >
              <span className="lp-workbench__beam" aria-hidden="true" />
              <div className="lp-workbench__chrome">
                <div className="lp-dots" aria-hidden="true">
                  <span /><span /><span />
                </div>
                <div className="lp-stage__tabs" role="tablist" aria-label={t('معاينة المنصة')}>
                  {[
                    { id: 'bank', label: t('بنك المسائل') },
                    { id: 'ide', label: t('المحرر التفاعلي') },
                    { id: 'contest', label: t('محاكاة ICPC') },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={heroTab === tab.id}
                      className={`lp-stage__tab${heroTab === tab.id ? ' lp-stage__tab--active' : ''}`}
                      onClick={() => {
                        setHeroTab(tab.id);
                        setTourStopped(true);
                      }}
                    >
                      {heroTab === tab.id &&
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
                      <span>{tab.label}</span>
                    </button>
                  ))}
                </div>
                <span className="lp-workbench__meta num" dir="ltr">C++17 · Python 3 · Java 17</span>
                {!reduceMotion && !introActive && !tourStopped && (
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

              <div className="lp-stage__body" role="tabpanel">
                <AnimatePresence mode="wait">
                  <motion.div
                    key={heroTab}
                    initial={reduceMotion ? false : { opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={reduceMotion ? undefined : { opacity: 0, y: -6 }}
                    transition={{ duration: 0.2, ease: EASE_OUT }}
                  >
                    {heroTab === 'bank' && (
                      <ProblemBankPreview
                        problems={problems}
                        loading={problemsLoading}
                        failed={problemsFailed}
                        judgingOn={judgingOn}
                      />
                    )}
                    {heroTab === 'ide' && <SolvePreview judgingOn={judgingOn} />}
                    {heroTab === 'contest' && <ContestPreview />}
                  </motion.div>
                </AnimatePresence>
              </div>
            </motion.div>
          </div>
        </section>

        {/* شريط رعاة الهاكاثون المتحرك */}
        <SponsorMarquee />

        {/* ============ Band 2: شبكة Bento غير متماثلة (12 عمود) ============ */}
        <RevealSection className="lp-section" aria-labelledby="lp-bento-title">
          <div className="lp__container">
            <div className="lp-section__head">
              <SectionLabel num="01">{t('المنصة')}</SectionLabel>
              <h2 className="lp-section__title" id="lp-bento-title">
                {t('أدوات مصممة للسباق الحقيقي')}
              </h2>
              <p className="lp-section__note">
                {t('من تشخيص أخطاء Codeforces لحد الحل في المحرر ولوحة النتائج — بدون تشتيت.')}
                {' '}
                <Link to="/tools" className="lp-feature__cta" style={{ marginTop: 8 }}>
                  {t('كل الأدوات')}
                  <IconArrow width={14} height={14} className="lp-icon-arrow" />
                </Link>
              </p>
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
                <article
                  className="lp-bento__card"
                onPointerMove={onBentoPointerMove}
                onPointerLeave={onBentoPointerLeave}
              >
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
                <article
                  className="lp-bento__card"
                onPointerMove={onBentoPointerMove}
                onPointerLeave={onBentoPointerLeave}
              >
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
                <article
                  className="lp-bento__card"
                onPointerMove={onBentoPointerMove}
                onPointerLeave={onBentoPointerLeave}
              >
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
                <article
                  className="lp-bento__card"
                onPointerMove={onBentoPointerMove}
                onPointerLeave={onBentoPointerLeave}
              >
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
                          style={{ background: `rgba(34, 211, 174, ${(0.09 + (val / 100) * 0.44).toFixed(2)})` }}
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

        {/* ============ Band 3: طريقان — طالب ومدرب ============ */}
        <RevealSection className="lp-section lp-section--soft" aria-labelledby="lp-journey-title">
          <div className="lp__container">
            <div className="lp-section__head">
              <SectionLabel num="02">{t('إزاي تبدأ')}</SectionLabel>
              <h2 className="lp-section__title" id="lp-journey-title">{t('طريقان — طالب ومدرب')}</h2>
              <p className="lp-section__note">{t('نفس المنصة ونفس البيانات. الفرق في اللي بتعمله أول ما تدخل.')}</p>
            </div>

            <div className="lp-paths">
              <div className="lp-path">
                <div className="lp-path__head">
                  <IconCode width={17} height={17} />
                  <h3>{t('لو انت طالب')}</h3>
                </div>
                <PathStepList steps={studentSteps} t={t} />
                <Link to="/login?mode=register&role=student" className="btn btn--primary btn--sm lp-path__cta">
                  {t('سجل كطالب')}
                </Link>
              </div>

              <div className="lp-path">
                <div className="lp-path__head">
                  <IconUsers width={17} height={17} />
                  <h3>{t('لو انت مدرب')}</h3>
                </div>
                <PathStepList steps={coachSteps} t={t} />
                <Link to="/login?mode=register&role=coach" className="btn btn--secondary btn--sm lp-path__cta">
                  {t('سجل كمدرب')}
                </Link>
              </div>
            </div>
          </div>
        </RevealSection>

        {/* ============ Band 4: الهاكاثون والرعاة ============ */}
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
                <div className="lp-hack__pills">
                  <span className="lp-hack__pill">{t('16–20 ديسمبر 2026')}</span>
                  <span className="lp-hack__pill" dir="ltr">BATU ICPC · DevSec</span>
                  <span className="lp-hack__pill">{t('سبرينت 5 أيام')}</span>
                </div>
              </div>
              <dl className="lp-hack__rows">
                <div className="lp-hack__row">
                  <dt>{t('الفترة')}</dt>
                  <dd>{t('16–20 ديسمبر 2026')}</dd>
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

        {/* ============ أسئلة بتتكرر ============ */}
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
      </main>

      <PublicFooter inert={introActive} />
    </div>
  );
}
