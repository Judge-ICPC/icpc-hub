import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { motion, useReducedMotion } from 'motion/react';
import AppShell from '../components/AppShell';
import {
  analyseContest,
  computeTeamChemistry,
  nextContestPlan,
  perMember,
  performanceTrend,
  simulateWhatIf,
} from '../lib/cfPostMortem.js';
import { bankLink, suggestedLevel, topicsForTags } from '../lib/cfTags.js';
import { trainingPlan } from '../lib/cfTrainingPlan.js';
import { listAllProblems } from '../lib/endpoints.js';
import { difficultyAr } from '../lib/uiMaps.js';
import {
  CfError,
  fetchContest,
  fetchContestSubmissions,
  parseHandles,
  validateContestId,
  validateHandle,
} from '../lib/codeforces.js';
import { IconAlert, IconBolt, IconCheck, IconClock, IconTarget, IconTrophy, IconUsers } from '../components/Icons';
import { NumberTicker } from '../components/MotionKit';
import { useLanguage, useT } from '../i18n/index.js';
import '../styles/cfpostmortem.css';

const QUICK_PRESETS = [
  {
    id: 'wq-team',
    label: 'WorldQuant #2261 · ثنائي',
    handles: 'tourist, jiangly',
    contestId: '2261',
    members: 'tourist, jiangly',
  },
  {
    id: 'wq-solo',
    label: 'WorldQuant #2261 · فردي',
    handles: 'tourist',
    contestId: '2261',
    members: '',
  },
  {
    id: 'di-team',
    label: 'DeepInfra #2271 · ثنائي',
    handles: 'tourist, jiangly',
    contestId: '2271',
    members: 'tourist, jiangly',
  },
];

const VERDICT_AR = {
  accepted: 'Accepted',
  wrong: 'Wrong Answer',
  tle: 'Time Limit',
  mle: 'Memory Limit',
  runtime: 'Runtime Error',
  compile: 'Compile Error',
  other: 'Rejected',
  pending: 'Testing',
};

function clockOf(sec) {
  const safe = Math.max(0, Math.round(Number(sec) || 0));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function cairoDate(seconds) {
  if (!Number.isFinite(Number(seconds))) return '—';
  try {
    return new Intl.DateTimeFormat('ar-EG', {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: 'Africa/Cairo',
    }).format(new Date(Number(seconds) * 1000));
  } catch {
    return '—';
  }
}

/** سبب اختيار مسألة البنك في خطة التدريب — من حالة المسألة في الجولة نفسها. */
function trainingReason(item, t) {
  if (item.reason === 'missed') {
    return t('بعد مسألة {i} ({topic}) اللي اتجربت ومااتحلتش.', { i: item.fromIndex, topic: item.topic });
  }
  if (item.reason === 'untouched') {
    return t('بعد مسألة {i} ({topic}) اللي ماتلمستش خالص في الجولة.', { i: item.fromIndex, topic: item.topic });
  }
  return t('تثبيت على {topic} بعد مسألة {i} اللي اتحلت في الجولة.', { i: item.fromIndex, topic: item.topic });
}

/** خريطة المسائل: صف لكل مسألة، نقطة لكل محاولة، وتفصيل عند الوقوف على أي لحظة. */
function Timeline({ analysis, t }) {
  const [hover, setHover] = useState(null);
  const W = 900;
  const rowH = 34;
  const padTop = 26;
  const padBottom = 30;
  const problems = analysis.problems;
  const H = padTop + padBottom + Math.max(1, problems.length) * rowH;
  const duration = analysis.contest.durationSec || 1;
  const x = (sec) => 40 + (Math.min(Math.max(sec, 0), duration) / duration) * (W - 60);
  const rowIndex = new Map(problems.map((problem, i) => [problem.index, i]));
  const y = (index) => padTop + (rowIndex.get(index) ?? 0) * rowH + rowH / 2;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((ratio) => Math.round(duration * ratio));

  return (
    <div className="cf-timeline-wrap">
      <svg
        className="cf-timeline"
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={t('خط زمني لكل محاولة في المسابقة')}
      >
        {ticks.map((sec) => (
          <g key={'tick-' + sec}>
            <line x1={x(sec)} x2={x(sec)} y1={padTop - 8} y2={H - padBottom + 6} className="cf-grid" />
            <text x={x(sec)} y={H - 8} textAnchor="middle" className="cf-axis">
              {Math.round(sec / 60)}′
            </text>
          </g>
        ))}
        {problems.map((problem, i) => (
          <g key={'row-' + problem.index}>
            <line x1={40} x2={W - 20} y1={y(problem.index)} y2={y(problem.index)} className="cf-row-line" />
            <text x={W - 14} y={y(problem.index) + 4} textAnchor="end" className="cf-row-label">
              {problem.index}
            </text>
            {i === 0 && null}
          </g>
        ))}
        {analysis.timeline.map((event, i) => (
          <g key={'ev-' + event.id + '-' + i}>
            <circle
              cx={x(event.atSec)}
              cy={y(event.problemIndex)}
              r={event.group === 'accepted' ? 7 : 5.5}
              className={'cf-dot cf-dot--' + event.group}
              tabIndex={0}
              role="button"
              aria-label={`${event.problemIndex} ${VERDICT_AR[event.group] ?? event.group} ${clockOf(event.atSec)}`}
              onMouseEnter={() => setHover({ ...event, cx: x(event.atSec), cy: y(event.problemIndex) })}
              onFocus={() => setHover({ ...event, cx: x(event.atSec), cy: y(event.problemIndex) })}
              onMouseLeave={() => setHover(null)}
              onBlur={() => setHover(null)}
            >
              <title>{`${event.problemIndex} · ${VERDICT_AR[event.group] ?? event.group} · ${clockOf(event.atSec)}`}</title>
            </circle>
          </g>
        ))}
      </svg>
      {hover && (
        <div
          className="cf-tip"
          style={{
            left: `${(hover.cx / W) * 100}%`,
            top: `${(hover.cy / H) * 100}%`,
          }}
        >
          <strong>
            {hover.problemIndex} · {VERDICT_AR[hover.group] ?? hover.group}
          </strong>
          <span>{t('عند الدقيقة {m} من الجولة', { m: hover.minute })}</span>
          {hover.handle ? <span>@{hover.handle}</span> : null}
        </div>
      )}
    </div>
  );
}

/** محاكي What-If: تجنب محاولات الغلط وفتح المسألة المصيدة لحظيًا بقواعد ICPC. */
function WhatIfSimulator({ analysis, dropWrong, setDropWrong, crackTrap, setCrackTrap, t }) {
  const sim = useMemo(
    () => simulateWhatIf(analysis, { dropWrong, crackTrap }),
    [analysis, dropWrong, crackTrap],
  );
  const retryProblems = useMemo(
    () => (analysis?.problems ?? []).filter((p) => p.solved && (p.wrongBeforeAc ?? 0) > 0),
    [analysis],
  );
  const trapProblem = analysis?.unsolvedWithTime?.[0] ?? null;
  const durationMin = Math.max(10, Math.round((Number(analysis?.contest?.durationSec) || 0) / 60));
  const defaultTrapMin = Math.min(
    durationMin,
    Math.max(10, trapProblem?.lastAttemptMin || Math.round(durationMin * 0.72)),
  );
  const hasOverrides = Object.values(dropWrong).some((v) => v > 0) || Boolean(crackTrap);

  function bumpWrong(index, delta, maxWrong) {
    setDropWrong((prev) => {
      const nextVal = Math.max(0, Math.min(maxWrong, (prev[index] ?? 0) + delta));
      if (nextVal === 0) {
        const rest = { ...prev };
        delete rest[index];
        return rest;
      }
      return { ...prev, [index]: nextVal };
    });
  }

  return (
    <section className="cf-card cf-whatif" aria-labelledby="cf-whatif-title">
      <div className="cf-split-head">
        <div>
          <h3 className="cf-h3" id="cf-whatif-title">
            <IconBolt width={16} height={16} />
            {t('محاكي What-If للجزاء والترتيب')}
          </h3>
          <p className="cf-note">
            {t('اختبر لو كنت تفاديت محاولة غلط أو قفلت مسألة الفخ — الأرقام بتتحدث لحظيًا بنفس قاعدة ICPC.')}
          </p>
        </div>
        {hasOverrides && (
          <button
            type="button"
            className="btn btn--ghost btn--sm"
            onClick={() => {
              setDropWrong({});
              setCrackTrap(null);
            }}
          >
            {t('إعادة ضبط')}
          </button>
        )}
      </div>

      <div className="cf-whatif__compare">
        <div className="cf-whatif__stat">
          <span>{t('النتيجة الفعلية')}</span>
          <strong className="num" dir="ltr">
            {sim.actualSolved}/{analysis.problemsCount} · {sim.actualPenalty}′
          </strong>
        </div>
        <div className="cf-whatif__arrow" aria-hidden="true">→</div>
        <div className="cf-whatif__stat cf-whatif__stat--sim">
          <span>{t('بعد المحاكاة')}</span>
          <strong className="num" dir="ltr">
            {sim.simulatedSolved}/{analysis.problemsCount} · {sim.simulatedPenalty}′
          </strong>
        </div>
        <div className="cf-whatif__badges">
          {sim.solvedDelta > 0 && (
            <span className="cf-delta cf-delta--up num" dir="ltr">+{sim.solvedDelta} solved</span>
          )}
          {sim.wrongPenaltySaved > 0 && (
            <span className="cf-delta cf-delta--ok num">
              {t('توفير من الأخطاء: −{m} د', { m: sim.wrongPenaltySaved })}
            </span>
          )}
        </div>
      </div>

      <div className="cf-whatif__controls">
        {retryProblems.map((problem) => {
          const removed = dropWrong[problem.index] ?? 0;
          return (
            <div className="cf-whatif__row" key={'wi-' + problem.index}>
              <div className="cf-whatif__info">
                <strong>{t('مسألة {i}', { i: problem.index })}</strong>
                <span>{t('غلط قبل الحل ({c})', { c: problem.wrongBeforeAc })}</span>
              </div>
              <div className="cf-stepper">
                <button
                  type="button"
                  className="btn btn--secondary btn--sm"
                  aria-label={t('نقص المحاولات الغلط لمسألة {i}', { i: problem.index })}
                  disabled={removed <= 0}
                  onClick={() => bumpWrong(problem.index, -1, problem.wrongBeforeAc)}
                >
                  −
                </button>
                <span className="cf-stepper__val num">
                  {t('تجنّب {r} من {c}', { r: removed, c: problem.wrongBeforeAc })}
                </span>
                <button
                  type="button"
                  className="btn btn--secondary btn--sm"
                  aria-label={t('زود المحاولات الغلط المتجنبة لمسألة {i}', { i: problem.index })}
                  disabled={removed >= problem.wrongBeforeAc}
                  onClick={() => bumpWrong(problem.index, 1, problem.wrongBeforeAc)}
                >
                  +
                </button>
              </div>
            </div>
          );
        })}

        {trapProblem && (
          <div className="cf-whatif__row cf-whatif__row--trap">
            <label className="cf-trap-toggle">
              <input
                type="checkbox"
                checked={crackTrap?.index === trapProblem.index}
                onChange={(e) =>
                  setCrackTrap(e.target.checked ? { index: trapProblem.index, atMin: defaultTrapMin } : null)
                }
              />
              <span>
                <strong>{t('لو قفلنا مسألة {i}', { i: trapProblem.index })}</strong>
                <small>{t('محاولات عالقة: {a}', { a: trapProblem.attempts })}</small>
              </span>
            </label>
            {crackTrap?.index === trapProblem.index && (
              <div className="cf-trap-slider">
                <input
                  type="range"
                  min={1}
                  max={durationMin}
                  value={crackTrap.atMin}
                  aria-label={t('في الدقيقة {m} من {total}', { m: crackTrap.atMin, total: durationMin })}
                  onChange={(e) =>
                    setCrackTrap({ index: trapProblem.index, atMin: Number(e.target.value) })
                  }
                />
                <span className="num">{t('في الدقيقة {m} من {total}', { m: crackTrap.atMin, total: durationMin })}</span>
              </div>
            )}
          </div>
        )}

        {retryProblems.length === 0 && !trapProblem && (
          <p className="cf-note">
            {t('الجولة دي نضيفة من غير محاولات غلط أو مسائل عالقة — مفيش جزاء يتوفر.')}
          </p>
        )}
      </div>
    </section>
  );
}

const ARCHETYPE_LABELS = {
  surgical: 'أداء جراحي دقيق',
  sprinter: 'إيقاع سريع وحسم مبكر',
  grinder: 'نَفَس طويل واستكشاف واسع',
  balanced: 'توازن مستقر',
  rebuilding: 'بناء وتجريب',
};

/** رادار كيمياء الفريق: 5 محاور من 0 إلى 100 من التسليمات الحقيقية. */
function TeamChemistryRadar({ analysis, members, t }) {
  const reduceMotion = useReducedMotion();
  const [hoverIdx, setHoverIdx] = useState(null);
  const chem = useMemo(() => computeTeamChemistry(analysis, members), [analysis, members]);

  const axisLabel = (key) => {
    if (key === 'speed') return t('السرعة');
    if (key === 'accuracy') return t('الدقة');
    if (key === 'coverage') return t('التغطية');
    if (key === 'tempo') return t('الإيقاع');
    return chem.isTeam ? t('توازن الفريق') : t('نسبة الحسم');
  };

  const cx = 190;
  const cy = 144;
  const R = 80;
  const n = chem.axes.length;

  const pointAt = (idx, ratio) => {
    const angle = -Math.PI / 2 + (idx * 2 * Math.PI) / n;
    return [
      Number((cx + R * ratio * Math.cos(angle)).toFixed(1)),
      Number((cy + R * ratio * Math.sin(angle)).toFixed(1)),
    ];
  };

  const ringPoints = (ratio) =>
    Array.from({ length: n }, (_, idx) => pointAt(idx, ratio).join(',')).join(' ');
  const valuePoints = chem.axes.map((axis, idx) => pointAt(idx, Math.max(0.08, axis.score / 100)));
  const polygonStr = valuePoints.map((pt) => pt.join(',')).join(' ');

  return (
    <section className="cf-card cf-radar" aria-labelledby="cf-radar-title">
      <div className="cf-split-head">
        <div>
          <h3 className="cf-h3" id="cf-radar-title">
            <IconTarget width={16} height={16} />
            {t('رادار كيمياء الفريق')}
          </h3>
          <p className="cf-note">
            {t('تقييم 5 محاور من 0 لـ 100 مبني بالكامل على تسليماتكم الحقيقية.')}
          </p>
        </div>
        <div className="cf-radar__summary">
          <span className="cf-pill cf-pill--ok num">
            {t('النتيجة الكلية')} <NumberTicker value={chem.overall} />/100
          </span>
          <span className="cf-pill">{t(ARCHETYPE_LABELS[chem.archetype] ?? 'توازن مستقر')}</span>
        </div>
      </div>

      <div className="cf-radar__grid">
        <svg
          className="cf-radar__svg"
          viewBox="0 0 380 288"
          role="img"
          aria-label={t('مخطط رادار أداء الفريق عبر 5 محاور')}
        >
          {[0.25, 0.5, 0.75, 1].map((r) => (
            <polygon key={r} points={ringPoints(r)} className="cf-radar__ring" />
          ))}
          {chem.axes.map((axis, idx) => {
            const [vx, vy] = pointAt(idx, 1);
            const [lx, ly] = pointAt(idx, 1.22);
            const dx = lx - cx;
            const anchor = Math.abs(dx) < 12 ? 'middle' : dx > 0 ? 'start' : 'end';
            const xNudge = Math.abs(dx) < 12 ? 0 : dx > 0 ? 5 : -5;
            return (
              <g key={axis.key}>
                <line x1={cx} y1={cy} x2={vx} y2={vy} className="cf-radar__spoke" />
                <text
                  x={lx + xNudge}
                  y={ly + 4}
                  textAnchor={anchor}
                  className={`cf-radar__axis-lbl${hoverIdx === idx ? ' cf-radar__axis-lbl--on' : ''}`}
                >
                  {axisLabel(axis.key)}
                </text>
              </g>
            );
          })}
          {reduceMotion ? (
            <polygon points={polygonStr} className="cf-radar__poly" />
          ) : (
            <motion.polygon
              points={polygonStr}
              initial={{ opacity: 0, scale: 0.6 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
              style={{ transformOrigin: `${cx}px ${cy}px` }}
              className="cf-radar__poly"
            />
          )}
          {valuePoints.map(([px, py], idx) => (
            <circle
              key={chem.axes[idx].key}
              cx={px}
              cy={py}
              r={hoverIdx === idx ? 6.5 : 4.5}
              className="cf-radar__node"
              tabIndex={0}
              role="button"
              aria-label={`${axisLabel(chem.axes[idx].key)}: ${chem.axes[idx].score}/100`}
              onMouseEnter={() => setHoverIdx(idx)}
              onMouseLeave={() => setHoverIdx((cur) => (cur === idx ? null : cur))}
              onFocus={() => setHoverIdx(idx)}
              onBlur={() => setHoverIdx((cur) => (cur === idx ? null : cur))}
            />
          ))}
        </svg>

        <div className="cf-radar__bars">
          {chem.axes.map((axis, idx) => (
            <div
              key={axis.key}
              className={`cf-radar__bar-row${hoverIdx === idx ? ' cf-radar__bar-row--on' : ''}`}
              onMouseEnter={() => setHoverIdx(idx)}
              onMouseLeave={() => setHoverIdx((cur) => (cur === idx ? null : cur))}
            >
              <div className="cf-radar__bar-meta">
                <span>{axisLabel(axis.key)}</span>
                <strong className="num" dir="ltr">{axis.score}/100</strong>
              </div>
              <div className="cf-radar__track">
                <span className="cf-radar__fill" style={{ width: `${axis.score}%` }} />
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

export default function CfPostMortem() {
  const t = useT();
  const lang = useLanguage();
  const [handles, setHandles] = useState('');
  const [contestId, setContestId] = useState('');
  const [members, setMembers] = useState('');
  const [status, setStatus] = useState('idle');
  const [error, setError] = useState(null);
  const [formError, setFormError] = useState(null);
  const [progress, setProgress] = useState(null);
  const [report, setReport] = useState(null);
  const [copied, setCopied] = useState(false);
  const [shared, setShared] = useState(false);
  const [dropWrong, setDropWrong] = useState({});
  const [crackTrap, setCrackTrap] = useState(null);
  const [bank, setBank] = useState({ status: 'idle', items: [] });
  const [bankToken, setBankToken] = useState(0);
  const formRef = useRef(null);
  const [params, setParams] = useSearchParams();

  const analysis = useMemo(() => report?.analysis ?? null, [report]);
  const plan = useMemo(() => trainingPlan(analysis, bank.items), [analysis, bank.items]);

  // خطة التدريب بتيجي من بنك المنصة (بيانات حقيقية)، فبنحمّله بعد ما التقرير
  // يظهر — مش بنأخّر التحليل نفسه عشان بنك المسائل أكبر من طلب Codeforces.
  useEffect(() => {
    if (status !== 'done' || !analysis || analysis.empty) return undefined;
    let alive = true;
    setBank({ status: 'loading', items: [] });
    listAllProblems()
      .then(({ items }) => {
        if (alive) setBank({ status: 'ready', items });
      })
      .catch(() => {
        if (alive) setBank({ status: 'error', items: [] });
      });
    return () => {
      alive = false;
    };
  }, [status, analysis, bankToken]);

  // لينك مشاركة: التقرير بيتبني تاني من نفس المدخلات (بيانات Codeforces عامة)،
  // فمفيش تخزين ولا حساب ولا بيانات محفوظة على السيرفر.
  useEffect(() => {
    const sharedHandles = params.get('handles');
    const sharedContest = params.get('contest');
    if (!sharedHandles || !sharedContest) return;
    setHandles(sharedHandles);
    setContestId(sharedContest);
    const sharedMembers = params.get('members');
    if (sharedMembers) setMembers(sharedMembers);
    const timer = setTimeout(() => formRef.current?.requestSubmit?.(), 60);
    return () => clearTimeout(timer);
    // مرة واحدة عند الفتح من لينك مشترك
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function run(event, presetOverride = null) {
    event?.preventDefault?.();
    const rawHandles = presetOverride ? presetOverride.handles : handles;
    const rawContest = presetOverride ? presetOverride.contestId : contestId;
    const rawMembers = presetOverride ? presetOverride.members : members;
    const list = parseHandles(rawHandles);
    setFormError(null);
    if (list.length === 0) {
      setFormError(t('اكتب اسم مستخدم واحد على الأقل.'));
      return;
    }
    for (const handle of list) {
      const message = validateHandle(handle);
      if (message) {
        setFormError(t(message));
        return;
      }
    }
    const contestError = validateContestId(rawContest);
    if (contestError) {
      setFormError(t(contestError));
      return;
    }

    setStatus('loading');
    setError(null);
    setReport(null);
    setProgress(null);
    setDropWrong({});
    setCrackTrap(null);
    try {
      const { contest, problems } = await fetchContest(rawContest.trim());
      const { submissions, missingHandles, historyByHandle } = await fetchContestSubmissions(list, rawContest.trim(), {
        onProgress: (p) => setProgress(p),
      });
      if (missingHandles.length === list.length) {
        throw new CfError('handle-not-found', 'كل الأسماء اللي كتبتها مش موجودة على Codeforces.');
      }
      const analysisResult = analyseContest({
        contest: { ...contest, problems },
        submissions,
        handles: list,
        memberNames: Object.fromEntries(
          String(rawMembers ?? '')
            .split(/[\n,،]+/)
            .map((item) => item.trim())
            .filter(Boolean)
            .map((name, index) => [list[index] ?? name, name]),
        ),
      });
      if (analysisResult.empty) {
        setStatus('empty');
        setReport({ analysis: analysisResult, missingHandles, contest });
        return;
      }
      const memberRows = perMember({
        problems: analysisResult.problems,
        rows: analysisResult.rows,
        handles: list,
      });
      const trend = performanceTrend(historyByHandle ?? {}, { excludeContestId: rawContest.trim() });
      const plan = nextContestPlan(analysisResult, memberRows);
      setReport({ analysis: analysisResult, missingHandles, contest, members: memberRows, trend, plan });
      setStatus('done');
    } catch (err) {
      const kind = err instanceof CfError ? err.kind : 'api';
      setError(t(messageForKind(kind)));
      setStatus('error');
    } finally {
      setProgress(null);
    }
  }

  function messageForKind(kind) {
    if (kind === 'handle-not-found') return 'اسم المستخدم ده مش موجود على Codeforces. راجع الحروف بالظبط.';
    if (kind === 'contest-not-found') return 'رقم المسابقة ده مش موجود على Codeforces.';
    if (kind === 'rate-limited') return 'Codeforces وقفت الطلبات مؤقتًا. استنى دقيقة وجرّب تاني.';
    if (kind === 'network') return 'مش قادرين نوصل لـCodeforces دلوقتي. جرّب بعد شوية.';
    return 'حصلت مشكلة وإحنا بنجيب البيانات من Codeforces. جرّب تاني.';
  }

  async function copySummary() {
    if (!analysis) return;
    const lines = [
      `${analysis.contest.name} (#${analysis.contest.id})`,
      t('حليت {s} من {n} مسألة', { s: analysis.solvedCount, n: analysis.problemsCount }),
      t('الجزاء التقديري: {p} دقيقة', { p: analysis.penaltyTotal }),
      t('عدد المحاولات: {a}', { a: analysis.attemptsTotal }),
      ...analysis.reasons.map((reason) => `${reasonTitle(reason, t)}: ${reasonEvidence(reason, analysis, t)}`),
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  }

  async function shareReport() {
    const list = parseHandles(handles).join(',');
    const next = new URLSearchParams({ handles: list, contest: contestId.trim() });
    if (members.trim()) next.set('members', members.trim());
    setParams(next, { replace: true });
    const url = `${window.location.origin}/cf-postmortem?${next.toString()}`;
    try {
      await navigator.clipboard.writeText(url);
      setShared(true);
      setTimeout(() => setShared(false), 2500);
    } catch {
      setShared(false);
    }
  }

  return (
    <AppShell title={t('تحليل مسابقة Codeforces')} crumb="تحليل Codeforces">
      <div className="page-head">
        <div className="page-head__text">
          <h1 className="page-title">{t('تحليل مسابقة Codeforces')}</h1>
          <p className="page-sub">
            {t('حط اسم المستخدم ورقم المسابقة، وطلع تقرير كامل: إيه اللي حصل، فين ضاع الوقت، وإيه اللي تعمله المرة الجاية.')}
          </p>
        </div>
      </div>

      <form className="cf-form" onSubmit={run} ref={formRef}>
        <label className="cf-field">
          <span>{t('أسماء المستخدمين (handle)')}</span>
          <input
            value={handles}
            onChange={(event) => setHandles(event.target.value)}
            placeholder={t('مثال: tourist, Benq')}
            dir="ltr"
            autoComplete="off"
          />
          <small>{t('واحد أو أكتر، مفصولين بمسافة أو فاصلة. اختياري: أسماء الأعضاء بالترتيب.')}</small>
        </label>
        <label className="cf-field cf-field--sm">
          <span>{t('رقم المسابقة')}</span>
          <input
            value={contestId}
            onChange={(event) => setContestId(event.target.value)}
            placeholder="1900"
            dir="ltr"
            inputMode="numeric"
            autoComplete="off"
          />
        </label>
        <label className="cf-field">
          <span>{t('أسماء الأعضاء (اختياري)')}</span>
          <input value={members} onChange={(event) => setMembers(event.target.value)} placeholder={t('مريم، معتز')} />
        </label>
        <button type="submit" className="btn btn--primary btn--sm" disabled={status === 'loading'}>
          <IconBolt width={15} height={15} />
          {status === 'loading' ? t('بنجيب البيانات…') : t('اعمل التحليل')}
        </button>
      </form>

      <div className="cf-presets">
        <span className="cf-presets__label">{t('جرّب جولة حقيقية بضغطة واحدة:')}</span>
        {QUICK_PRESETS.map((preset) => (
          <button
            key={preset.id}
            type="button"
            className="chip"
            disabled={status === 'loading'}
            onClick={() => {
              setHandles(preset.handles);
              setContestId(preset.contestId);
              setMembers(preset.members);
              run(null, preset);
            }}
          >
            {t(preset.label)}
          </button>
        ))}
      </div>

      {formError && (
        <p className="cf-formerror" role="alert">
          {formError}
        </p>
      )}

      {status === 'loading' && (
        <div className="cf-skeleton" role="status" aria-live="polite">
          <div className="cf-skeleton__bar" />
          <div className="cf-skeleton__cards">
            <span /><span /><span /><span />
          </div>
          <p className="cf-note">
            {progress
              ? t('بنجيب تسليمات @{h} ({i} من {n})…', { h: progress.handle, i: progress.index + 1, n: progress.total })
              : t('بنجيب بيانات المسابقة…')}
          </p>
        </div>
      )}

      {status === 'error' && error && (
        <div className="cf-error" role="alert">
          <IconAlert width={18} height={18} />
          <div>
            <strong>{t('مش قادرين نكمّل')}</strong>
            <p>{error}</p>
            <button type="button" className="btn btn--secondary btn--sm" onClick={run}>
              {t('جرّب تاني')}
            </button>
          </div>
        </div>
      )}

      {report && report.missingHandles?.length > 0 && (
        <p className="cf-note">
          {t('اتجاهلنا أسماء مش موجودة: {list}', { list: report.missingHandles.join('، ') })}
        </p>
      )}

      {status === 'empty' && analysis && (
        <div className="cf-empty">
          <h2>{t('مفيش تسليمات في المسابقة دي')}</h2>
          <p>
            {t('مفيش أي تسليم من {h} في «{c}» (#{id}). راجع رقم المسابقة أو اسم المستخدم.', {
              h: analysis.handles.join('، '),
              c: analysis.contest.name,
              id: analysis.contest.id,
            })}
          </p>
        </div>
      )}

      {analysis && !analysis.empty && (
        <>
          <section className="cf-head">
            <div>
              <h2 className="cf-title">{analysis.contest.name}</h2>
              <p className="cf-sub">
                #{analysis.contest.id} · {cairoDate(analysis.contest.startTimeSeconds)} ·{' '}
                {t('مدة {m} دقيقة', { m: Math.round(analysis.contest.durationSec / 60) })} ·{' '}
                {analysis.handles.map((handle) => '@' + handle).join(' · ')}
              </p>
            </div>
            <div className="cf-actions">
              <button type="button" className="btn btn--secondary btn--sm" onClick={copySummary}>
                {copied ? t('اتنسخ') : t('انسخ الملخص')}
              </button>
              <button type="button" className="btn btn--secondary btn--sm" onClick={shareReport}>
                {shared ? t('اتنسخ لينك المشاركة') : t('شارك التقرير')}
              </button>
              <button type="button" className="btn btn--secondary btn--sm" onClick={() => window.print()}>
                {t('طباعة / PDF')}
              </button>
            </div>
          </section>

          <section className="cf-summary" aria-labelledby="cf-summary-title">
            <h3 className="cf-h3" id="cf-summary-title">
              <IconCheck width={16} height={16} />
              {t('الملخص التنفيذي')}
            </h3>
            <p className="cf-summary__text">{executiveSummary(analysis, t)}</p>
          </section>

          <section className="cf-kpis" aria-label={t('مؤشرات')}>
            <div className="cf-kpi">
              <span className="cf-kpi__label">{t('مسائل محلولة')}</span>
              <strong className="cf-kpi__num">
                {analysis.solvedCount}/{analysis.problemsCount}
              </strong>
            </div>
            <div className="cf-kpi">
              <span className="cf-kpi__label">{t('الجزاء التقديري')}</span>
              <strong className="cf-kpi__num">
                <NumberTicker value={analysis.penaltyTotal} />′
              </strong>
              <small>{t('دقايق الحل + ٢٠ لكل محاولة مرفوضة قبل الحل')}</small>
            </div>
            <div className="cf-kpi">
              <span className="cf-kpi__label">{t('عدد المحاولات')}</span>
              <strong className="cf-kpi__num">
                <NumberTicker value={analysis.attemptsTotal} />
              </strong>
              <small>{t('{w} مرفوضة', { w: analysis.attemptsTotal - analysis.solvedCount })}</small>
            </div>
            <div className="cf-kpi">
              <span className="cf-kpi__label">{t('وقت نشاط')}</span>
              <strong className="cf-kpi__num">
                <NumberTicker value={Math.round(analysis.activeSec / 60)} />′
              </strong>
              <small>{t('من أول محاولة لآخرها')}</small>
            </div>
          </section>

          <div className="cf-lab-grid">
            <WhatIfSimulator
              analysis={analysis}
              dropWrong={dropWrong}
              setDropWrong={setDropWrong}
              crackTrap={crackTrap}
              setCrackTrap={setCrackTrap}
              t={t}
            />
            <TeamChemistryRadar analysis={analysis} members={report?.members ?? []} t={t} />
          </div>

          <section className="cf-card" aria-labelledby="cf-timeline-title">
            <h3 className="cf-h3" id="cf-timeline-title">
              <IconClock width={16} height={16} />
              {t('الخط الزمني')}
            </h3>
            <p className="cf-note">{t('كل نقطة محاولة. قف على أي نقطة تشوف المسألة والنتيجة والدقيقة.')}</p>
            <Timeline analysis={analysis} t={t} />
            <div className="cf-legend">
              {['accepted', 'wrong', 'tle', 'compile', 'runtime'].map((group) => (
                <span key={group} className="cf-legend__item">
                  <i className={'cf-dot cf-dot--' + group} />
                  {VERDICT_AR[group]}
                </span>
              ))}
            </div>
          </section>

          <section className="cf-card" aria-labelledby="cf-dist-title">
            <h3 className="cf-h3" id="cf-dist-title">
              <IconBolt width={16} height={16} />
              {t('توزيع الوقت')}
            </h3>
            <div className="cf-bars">
              {analysis.distribution.map((bucket) => {
                const max = Math.max(1, ...analysis.distribution.map((b) => b.attempts));
                return (
                  <div className="cf-bar" key={'b-' + bucket.startSec}>
                    <div
                      className={'cf-bar__stack' + (bucket.attempts ? '' : ' cf-bar__stack--empty')}
                      style={{ height: bucket.attempts ? `${(bucket.attempts / max) * 100}%` : '0%' }}
                    >
                      <span className="cf-bar__solves" style={{ height: `${bucket.attempts ? (bucket.solves / bucket.attempts) * 100 : 0}%` }} />
                    </div>
                    <span className="cf-bar__label">{Math.round(bucket.startSec / 60)}′</span>
                  </div>
                );
              })}
            </div>
            <p className="cf-note">
              {t('الجزء الأخضر = مسائل اتحلت في الفترة دي. أطول عمود = أكتر وقت محاولات.')}
            </p>
          </section>

          <section className="cf-card" aria-labelledby="cf-reasons-title">
            <h3 className="cf-h3" id="cf-reasons-title">
              <IconAlert width={16} height={16} />
              {t('أهم أسباب ضياع الوقت')}
            </h3>
            <ol className="cf-reasons">
              {analysis.reasons.map((reason, index) => (
                <li key={reason.key + index}>
                  <strong>{reasonTitle(reason, t)}</strong>
                  <span>{reasonEvidence(reason, analysis, t)}</span>
                </li>
              ))}
              {analysis.reasons.length === 0 && <li>{t('مفيش نمط سلبي واضح في التسليمات دي.')}</li>}
            </ol>
          </section>

          {report.members?.length > 0 && (
            <section className="cf-card" aria-labelledby="cf-members-title">
              <h3 className="cf-h3" id="cf-members-title">
                <IconUsers width={16} height={16} />
                {t('تفصيل كل عضو')}
              </h3>
              <div className="cf-table" role="table" aria-label={t('تفصيل كل عضو')}>
                <div className="cf-tr cf-tr--head" role="row">
                  <span role="columnheader">{t('العضو')}</span>
                  <span role="columnheader">{t('محلولة')}</span>
                  <span role="columnheader">{t('محاولات')}</span>
                  <span role="columnheader">{t('غلط')}</span>
                  <span role="columnheader">{t('الجزاء')}</span>
                  <span role="columnheader">{t('وقت النشاط')}</span>
                  <span role="columnheader">{t('المسائل')}</span>
                </div>
                {report.members.map((member) => (
                  <div className="cf-tr" role="row" key={member.handle}>
                    <span role="cell" className="cf-td-name">
                      {analysis.memberNames?.[member.handle] ?? '@' + member.handle}
                    </span>
                    <span role="cell">{member.solved}</span>
                    <span role="cell">{member.attempts}</span>
                    <span role="cell">{member.wrong}</span>
                    <span role="cell">{member.penalty}′</span>
                    <span role="cell">{member.investedMin}′</span>
                    <span role="cell" className="cf-td-probs">
                      {member.solvedIndexes.length ? member.solvedIndexes.join(' · ') : t('مفيش')}
                    </span>
                  </div>
                ))}
              </div>
              <p className="cf-note">{t('كل رقم هنا محسوب من تسليمات العضو نفسه، والجزاء بنفس قاعدة ICPC.')}</p>
            </section>
          )}

          {report.trend?.length > 1 && (
            <section className="cf-card" aria-labelledby="cf-trend-title">
              <h3 className="cf-h3" id="cf-trend-title">
                <IconBolt width={16} height={16} />
                {t('اتجاه الأداء في المسابقات اللي فاتت')}
              </h3>
              <div className="cf-trend">
                {report.trend.map((row) => (
                  <div className="cf-trend__col" key={'trend-' + row.contestId}>
                    <div className="cf-trend__bar" style={{ height: `${Math.max(4, row.solveRate)}%` }} />
                    <span className="cf-trend__val">{row.solved}</span>
                    <span className="cf-trend__id">#{row.contestId}</span>
                  </div>
                ))}
              </div>
              <p className="cf-note">
                {t('كل عمود مسابقة ظهرت في آخر تسليمات لكم: الرقم فوقه عدد المسائل اللي اتحلت فيها. آخر مسابقة على اليمين.')}
              </p>
            </section>
          )}

          <section className="cf-card" aria-labelledby="cf-table-title">
            <h3 className="cf-h3" id="cf-table-title">
              <IconTrophy width={16} height={16} />
              {t('مسألة بمسألة')}
            </h3>
            <div className="cf-table" role="table" aria-label={t('مسألة بمسألة')}>
              <div className="cf-tr cf-tr--head" role="row">
                <span role="columnheader">#</span>
                <span role="columnheader">{t('المسألة')}</span>
                <span role="columnheader">{t('الحالة')}</span>
                <span role="columnheader">{t('محاولات')}</span>
                <span role="columnheader">{t('غلط قبل الحل')}</span>
                <span role="columnheader">{t('وقت أول حل')}</span>
                <span role="columnheader">{t('الجزاء')}</span>
                <span role="columnheader">{t('تدريب')}</span>
              </div>
              {analysis.problems.map((problem) => (
                <div className="cf-tr" role="row" key={problem.index}>
                  <span role="cell" className="cf-td-code">{problem.index}</span>
                  <span role="cell" className="cf-td-name">{problem.name}</span>
                  <span role="cell">
                    <span className={'cf-pill cf-pill--' + (problem.solved ? 'ok' : problem.attempts ? 'bad' : 'none')}>
                      {problem.solved ? t('محلولة') : problem.attempts ? t('مااتحلتش') : t('ماتلمستش')}
                    </span>
                  </span>
                  <span role="cell">{problem.attempts}</span>
                  <span role="cell">{problem.wrongBeforeAc}</span>
                  <span role="cell">{problem.solved ? clockOf(problem.firstSolveSec) : '—'}</span>
                  <span role="cell">{problem.penaltyMin ?? '—'}</span>
                  <span role="cell" className="cf-td-link">
                    {!problem.solved && problem.attempts > 0 && topicsForTags(problem.tags)[0] ? (
                      <Link to={bankLink(topicsForTags(problem.tags)[0], suggestedLevel(problem.index))}>
                        {t('تدرّب على {topic}', { topic: topicsForTags(problem.tags)[0] })}
                      </Link>
                    ) : null}
                  </span>
                </div>
              ))}
            </div>
          </section>

          <section className="cf-card" aria-labelledby="cf-rec-title">
            <h3 className="cf-h3" id="cf-rec-title">
              <IconTarget width={16} height={16} />
              {t('توصيات للكونتست الجاي')}
            </h3>
            <ul className="cf-recs">
              {analysis.recommendations.map((rec, index) => (
                <li key={rec.key + index}>{recommendationText(rec, analysis, t)}</li>
              ))}
            </ul>
          </section>

          {report.plan && (
            <section className="cf-card" aria-labelledby="cf-plan-title">
              <h3 className="cf-h3" id="cf-plan-title">
                <IconTarget width={16} height={16} />
                {t('خطة الكونتست الجاي')}
              </h3>
              <ul className="cf-recs">
                <li>
                  {t('حد أقصى {m} دقيقة للمسألة الواحدة (متوسط حلولكم كان {a} دقيقة) — بعد كده سيبوها وارجعلها في الآخر.', {
                    m: report.plan.capMinutes,
                    a: report.plan.averageSolveMinutes ?? '—',
                  })}
                </li>
                {report.plan.roles.map((role) => (
                  <li key={'role-' + role.handle}>
                    {role.role === 'solver' &&
                      t('{h}: يبدأ بالمسألة الأولى ويقود الحل (حل {s} في الجولة دي).', {
                        h: analysis.memberNames?.[role.handle] ?? '@' + role.handle,
                        s: role.evidence.solved,
                      })}
                    {role.role === 'explorer' &&
                      t('{h}: يقرا المسائل الباقية ويجرب الأفكار (عمل {a} محاولة).', {
                        h: analysis.memberNames?.[role.handle] ?? '@' + role.handle,
                        a: role.evidence.attempts,
                      })}
                    {role.role === 'reviewer' &&
                      t('{h}: يراجع الكود والحالات الحدّية قبل كل إرسال (عنده {w} محاولة غلط).', {
                        h: analysis.memberNames?.[role.handle] ?? '@' + role.handle,
                        w: role.evidence.wrong,
                      })}
                  </li>
                ))}
                <li>
                  {report.plan.checkpoint === 'compile' &&
                    t('نقطة مراجعة قبل الإرسال: جرّبوا الكود على العينة الأول — كان فيه {c} خطأ ترجمة في الجولة دي.', {
                      c: report.plan.checkpointCount,
                    })}
                  {report.plan.checkpoint === 'sample' &&
                    t('نقطة مراجعة قبل الإرسال: الشرط والحالات الحدّية على ورقة قبل الكود — كان فيه {c} إجابة غلط.', {
                      c: report.plan.checkpointCount,
                    })}
                  {report.plan.checkpoint === 'review' &&
                    t('نقطة مراجعة قبل الإرسال: زميل يقرا الكود قبل التسليم — الجولة دي كانت نضيفة، خلّوها عادة.')}
                </li>
              </ul>
            </section>
          )}

          <section className="cf-card cf-training" aria-labelledby="cf-training-title">
            <h3 className="cf-h3" id="cf-training-title">
              <IconTarget width={16} height={16} />
              {t('خطة تدريب من بنك المسائل')}
            </h3>
            <p className="cf-note">
              {t('مسائل من بنك المنصة بنفس مواضيع الجولة دي، ومش محلولة عندك — ابدأ بالمسألة اللي اتجربت ومااتحلتش.')}
            </p>

            {bank.status === 'loading' && (
              <p className="cf-note cf-training__state" role="status">
                {t('بنجهز الخطة من بنك المسائل…')}
              </p>
            )}

            {bank.status === 'error' && (
              <div className="cf-training__state">
                <p className="cf-note">{t('مش قادرين نحمّل بنك المسائل دلوقتي.')}</p>
                <button type="button" className="btn btn--secondary btn--sm" onClick={() => setBankToken((value) => value + 1)}>
                  {t('جرّب تاني')}
                </button>
              </div>
            )}

            {bank.status === 'ready' && plan.items.length === 0 && (
              <p className="cf-note">
                {t('مفيش مسائل مناسبة في البنك للمواضيع دي لسه.')}{' '}
                <Link to="/problems">{t('اتصفح البنك بنفسك')}</Link>
              </p>
            )}

            {bank.status === 'ready' && plan.items.length > 0 && (
              <>
                <ol className="cf-training__list">
                  {plan.items.map((item) => (
                    <li className="cf-training__item" key={item.slug}>
                      <div className="cf-training__head">
                        <Link className="cf-training__title" to={'/problem/' + encodeURIComponent(item.slug)}>
                          {lang === 'en' ? item.titleEn || item.title : item.title}
                        </Link>
                        <span className="cf-training__tags">
                          <span className="cf-training__topic">{item.topic}</span>
                          <span className={'cf-pill cf-pill--diff-' + String(item.difficulty ?? '').toLowerCase()}>
                            {t(difficultyAr[item.difficulty] ?? 'متوسط')}
                          </span>
                        </span>
                      </div>
                      <p className="cf-training__why">{trainingReason(item, t)}</p>
                    </li>
                  ))}
                </ol>
                <p className="cf-note">
                  {plan.complete
                    ? t('الخطة {n} مسائل مرتّبة بالأولوية — مسألة واحدة كل جلسة تدريب.', { n: plan.items.length })
                    : t('لقينا {n} مسائل مناسبة بس في البنك للمواضيع دي.', { n: plan.items.length })}
                </p>
              </>
            )}
          </section>

          <p className="cf-note cf-note--foot">
            {t('الأرقام كلها محسوبة من تسليمات المسابقة على Codeforces. الجزاء تقديري بقواعد ICPC ومش بيحسب أخطاء الترجمة ({ce} في الجولة دي).', {
              ce: analysis.penaltyRule.compileErrorsExcluded,
            })}
          </p>
        </>
      )}
    </AppShell>
  );
}

/* ====== نصوص التقرير ====== */

export function executiveSummary(analysis, t) {
  return t(
    'حليت {s} من أصل {n} مسائل في {m} دقيقة من المحاولات. الجزاء التقديري {p} دقيقة، وعدد المحاولات {a}. {fast} {slow}',
    {
      s: analysis.solvedCount,
      n: analysis.problemsCount,
      m: Math.round(analysis.activeSec / 60),
      p: analysis.penaltyTotal,
      a: analysis.attemptsTotal,
      fast: analysis.fastest
        ? t('أسرع حل: مسألة {i} في الدقيقة {m}.', { i: analysis.fastest.index, m: analysis.fastest.minutes })
        : '',
      slow: analysis.slowest
        ? t('أبطأ حل: مسألة {i} في الدقيقة {m}.', { i: analysis.slowest.index, m: analysis.slowest.minutes })
        : '',
    },
  );
}

export function reasonTitle(reason, t) {
  if (reason.key === 'stuck') return t('وقت مستثمر في مسألة مااتحلتش');
  if (reason.key === 'retries') return t('محاولات مرفوضة متكررة على مسألة واحدة');
  if (reason.key === 'idle') return t('فترة بدون أي محاولة');
  if (reason.key === 'untried') return t('مسائل ماتلمستش خالص');
  return t('سبب تاني');
}

export function reasonEvidence(reason, analysis, t) {
  if (reason.key === 'stuck') {
    return t('مسألة {i}: {a} محاولة على مدى {m} دقيقة من غير حل. دي المسألة اللي خدت أكبر وقت من غير مقابل.', {
      i: reason.index,
      a: reason.attempts,
      m: reason.minutes,
    });
  }
  if (reason.key === 'retries') {
    return t('مسألة {i}: {a} محاولة مرفوضة قبل الحل. كل واحدة منهم بتضيف ٢٠ دقيقة على الجزاء.', {
      i: reason.index,
      a: reason.attempts,
    });
  }
  if (reason.key === 'idle') {
    const kindText =
      reason.kind === 'start'
        ? t('من بداية الجولة لحد أول محاولة')
        : reason.kind === 'end'
          ? t('من آخر محاولة لآخر الجولة')
          : t('بين محاولتين');
    return t('{m} دقيقة من غير أي محاولة ({k}).', { m: reason.minutes, k: kindText });
  }
  if (reason.key === 'untried') {
    return t('{c} مسألة من مسائل الجولة ماتفتحتش أصلًا. لو حليت واحدة منهم كانت النتيجة اتغيرت.', {
      c: reason.count,
    });
  }
  return '';
}

export function recommendationText(rec, analysis, t) {
  if (rec.key === 'compile') {
    return t('فيه {c} خطأ ترجمة — جرّب الكود على العينة قبل التسليم، وده وقته ضايع ببلاش.', { c: rec.count });
  }
  if (rec.key === 'read-statement') {
    return t('{c} إجابة غلط — خد دقيقتين زيادة في قراءة الشرط والحالات الحدّية قبل أول تسليم.', { c: rec.count });
  }
  if (rec.key === 'swap') {
    return t('لو مسألة {i} خدت أكتر من ٣ محاولات من غير حل، سيبها وارجعلها في الآخر.', { i: rec.index });
  }
  if (rec.key === 'plan') {
    return t('كان فيه {m} دقيقة بدون محاولة — اتفقوا على ترتيب المسائل قبل بداية الجولة.', { m: rec.minutes });
  }
  if (rec.key === 'first-pass') {
    return t('{c} مسألة ماتلمستش — اقراها كلها في أول ١٠ دقايق وحددوا الأنسب لفريقكم.', { c: rec.count });
  }
  return t('الأداء متوازن في الجولة دي — كرروا نفس الخطة وحاولوا مسألة أصعب في المرة الجاية.');
}
