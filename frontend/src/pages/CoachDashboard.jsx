import { useState } from 'react';
import { Link } from 'react-router-dom';
import AppShell from '../components/AppShell';
import Stat from '../components/Stat';
import Sparkline from '../components/Sparkline';
import { teamFromApi, cairoTimeLabel } from '../lib/adapters.js';
import { publicProfileUrl } from '../lib/profileShare.js';
import { createTeam, deleteTeam, joinTeam, myTeam } from '../lib/endpoints.js';
import {
  canDeleteTeamFromUi,
  createTeamBody,
  deleteTeamConfirmError,
  inviteCodeError,
  normaliseInviteCode,
  teamNameError,
} from '../lib/teams.js';
import { useResource } from '../lib/hooks.js';
import { TEAM_GATE, teamGate } from '../lib/teamGate.js';
import { IconAlert, IconUsers, IconCheck, IconClock, IconTarget } from '../components/Icons';
import { useLanguage, useT } from '../i18n/index.js';
import { currentUser, getSession } from '../lib/session.js';
import '../styles/coach-analytics.css';
import { motion, useReducedMotion } from 'motion/react';
import { OdometerDigits, SemiGauge } from '../components/MotionKit';
import { friendlyError } from '../lib/friendlyError.js';

const statusBadge = {
  active: { cls: 'badge--live', label: 'نشط' },
  idle: { cls: 'badge--warn', label: 'نشاط ضعيف' },
  stopped: { cls: 'badge--danger', label: 'متوقف' },
};

const heatStyle = (v) => {
  if (v >= 75) return { background: 'rgba(34,211,174,0.92)', color: 'var(--on-accent)' };
  if (v >= 60) return { background: 'rgba(34,211,174,0.62)', color: 'var(--on-accent)' };
  if (v >= 45) return { background: 'rgba(34,211,174,0.3)', color: 'var(--text)' };
  if (v >= 32) return { background: 'rgba(232,178,74,0.32)', color: 'var(--text)' };
  return { background: 'rgba(242,100,90,0.3)', color: 'var(--text)' };
};

/** لوحة المدرب: الفريق والأعضاء وإتقان المواضيع من /api/teams/mine. */
async function loadTeam() {
  try {
    return teamFromApi(await myTeam());
  } catch (err) {
    if (err?.status === 404) return { empty: true };
    throw err;
  }
}

/**
 * أول خطوة للمدرب/الطالب اللي لسه من غير فريق: إنشاء فريق أو الانضمام بكود.
 *
 * قبل كده الصفحة كانت بتقوله «إنت مش عضو في فريق» وتقف — مفيش واجهة تعمل
 * فريق ولا تعرض كود الدعوة، مع إن الاتنين موجودين في الـ API.
 */
function TeamOnboarding({ loading, error, canCreate, onDone }) {
  const t = useT();
  const [name, setName] = useState('');
  const [university, setUniversity] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(null);
  const [failure, setFailure] = useState(null);

  const create = async () => {
    const nameProblem = teamNameError(name);
    if (nameProblem) {
      setFailure(new Error(t('اكتب اسم الفريق (حرفين على الأقل).')));
      return;
    }
    setBusy('create');
    setFailure(null);
    try {
      await createTeam(createTeamBody({ name, university }));
      await onDone();
    } catch (err) {
      setFailure(err);
    } finally {
      setBusy(null);
    }
  };

  const join = async () => {
    if (inviteCodeError(code)) {
      setFailure(new Error(t('اكتب كود الدعوة.')));
      return;
    }
    setBusy('join');
    setFailure(null);
    try {
      await joinTeam(normaliseInviteCode(code));
      await onDone();
    } catch (err) {
      setFailure(err);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="card empty" style={{ textAlign: 'start' }}>
      <h2 style={{ margin: '0 0 6px', fontSize: 18 }}>{t('لسه مفيش فريق')}</h2>
      <p style={{ margin: '0 0 18px', lineHeight: 1.8 }}>
        {loading
          ? t('جاري تحميل بيانات الفريق…')
          : t('لو إنت مدرب ابدأ فريقك وابعت كود الدعوة لطلابك، ولو إنت طالب انضم بكود المدرب.')}
      </p>

      {error && !loading && (
        <p className="sb-empty sb-empty--error" style={{ margin: '0 0 14px' }}>
          {t('مش قادر أجيب بيانات الفريق')}: {t(error?.message)}
        </p>
      )}

      {canCreate && (
        <div style={{ marginBottom: 22 }}>
          <h3 style={{ margin: '0 0 10px', fontSize: 15 }}>{t('ابدأ فريقك')}</h3>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'flex-end' }}>
            <label style={{ display: 'grid', gap: 6, minWidth: 220 }}>
              <span className="muted" style={{ fontSize: 12.5 }}>{t('اسم الفريق')}</span>
              <input
                className="input"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={t('فريق الجامعة — الفرع الأول')}
                maxLength={80}
              />
            </label>
            <label style={{ display: 'grid', gap: 6, minWidth: 200 }}>
              <span className="muted" style={{ fontSize: 12.5 }}>{t('الجامعة')}</span>
              <input
                className="input"
                value={university}
                onChange={(e) => setUniversity(e.target.value)}
                placeholder={t('اختياري')}
                maxLength={120}
              />
            </label>
            <button
              className="btn btn--primary btn--sm"
              type="button"
              onClick={create}
              disabled={busy !== null}
            >
              {busy === 'create' ? t('بينشئ…') : t('إنشاء الفريق')}
            </button>
          </div>
        </div>
      )}

      <h3 style={{ margin: '0 0 10px', fontSize: 15 }}>{t('عندك كود دعوة؟')}</h3>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'flex-end' }}>
        <label style={{ display: 'grid', gap: 6, minWidth: 240 }}>
          <span className="muted" style={{ fontSize: 12.5 }}>{t('كود الدعوة')}</span>
          <input
            className="input"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="ab12cd34ef"
            dir="ltr"
            maxLength={64}
          />
        </label>
        <button className="btn btn--secondary btn--sm" type="button" onClick={join} disabled={busy !== null}>
          {busy === 'join' ? t('بينضم…') : t('انضم للفريق')}
        </button>
      </div>

      {!canCreate && (
        <p className="muted" style={{ margin: '14px 0 0', fontSize: 12.5 }}>
          {t('إنشاء الفريق للمدربين — لو إنت طالب، خد الكود من مدربك وانضم بيه.')}
        </p>
      )}

      {failure && (
        <p className="sb-empty sb-empty--error" style={{ margin: '14px 0 0' }}>
          {t(failure?.message) ?? t('حصل خطأ، جرّب تاني.')}
        </p>
      )}
    </div>
  );
}

/** كود دعوة الفريق — المدرب بس بيشوفه، وبيتنسخ بضغطة. */
function InviteCodeChip({ code }) {
  const t = useT();
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard?.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <span className="badge badge--muted" title={t('كود دعوة الفريق')}>
      {t('كود الدعوة')}: <b dir="ltr" style={{ marginInline: 4 }}>{code}</b>
      <button className="btn btn--ghost btn--sm" type="button" onClick={copy} style={{ padding: '0 6px' }}>
        {copied ? t('اتنسخ') : t('انسخ')}
      </button>
    </span>
  );
}

// أسماء الأيام بالإنجليزي أطول من الأعمدة الضيقة، فبناخد أول 3 حروف.
const shortDay = (label, lang) => (lang === 'en' ? label.slice(0, 3) : label);

function activityDaysFor(members, weeklyActivity) {  const byDate = new Map();
  for (const member of members) {
    for (const day of member.timeline ?? []) {
      if (!day.date) continue;
      const current = byDate.get(day.date) ?? { date: day.date, day: day.day, attempts: 0, accepted: 0, solved: 0 };
      current.attempts += Number(day.attempts) || 0;
      current.accepted += Number(day.accepted) || 0;
      current.day = day.day || current.day;
      byDate.set(day.date, current);
    }
  }
  if (byDate.size) {
    return [...byDate.values()]
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(-7)
      .map((day) => ({
        ...day,
        solved: weeklyActivity.find((item) => item.date === day.date)?.solved ?? day.accepted,
      }));
  }
  return weeklyActivity.map((day) => ({ ...day, attempts: null, accepted: null }));
}

function ActivityPillChart({ days }) {
  const t = useT();
  const lang = useLanguage();
  const dayLabel = (day) => shortDay(t(day.day), lang);
  const reduceMotion = useReducedMotion();
  const [active, setActive] = useState(null);
  const maxCount = Math.max(1, ...days.map((day) => day.attempts ?? day.solved ?? 0));

  return (
    <div className="activity-pills">
      {days.map((day, index) => {
        const count = day.attempts ?? day.solved ?? 0;
        return (
          <div
            className="activity-pill"
            key={day.date ?? `${day.day}-${index}`}
            onMouseEnter={() => setActive(index)}
            onMouseLeave={() => setActive(null)}
            onFocus={() => setActive(index)}
            onBlur={() => setActive(null)}
          >
            <button
              type="button"
              className="activity-pill__button"
              aria-label={`${t(day.day)} · ${count}`}
              onClick={() => setActive((current) => (current === index ? null : index))}
            >
              <span className="activity-pill__track" aria-hidden="true">
                <motion.span
                  className="activity-pill__bar"
                  initial={reduceMotion ? false : { scaleY: 0 }}
                  animate={{ scaleY: 1 }}
                  transition={{ duration: 0.5, delay: index * 0.045, ease: [0.22, 1, 0.36, 1] }}
                  style={{ height: `${Math.max(count > 0 ? 10 : 3, (count / maxCount) * 100)}%` }}
                />
              </span>
              <span className="activity-pill__label" title={t(day.day)}>{dayLabel(day)}</span>
            </button>
            {active === index && (
              <div className="activity-pill__tooltip" role="tooltip">
                <strong>{t(day.day)}</strong>
                {day.attempts == null ? (
                  <span><b className="num">{day.solved}</b> {t('محلولة')}</span>
                ) : (
                  <span>{t('محاولات: {n} · مقبول: {a}', { n: day.attempts, a: day.accepted })}</span>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

/**
 * مسح الفريق — الطريق الوحيد لصاحب الفريق يمسح فريقه.
 *
 * قبل كده الواجهة كانت بتقول في «حذف الحساب»: «احذف الفريق أو انقل ملكيته
 * الأول»، ومفيش أي زرار في المنصة بيعمل كده — فالفريق (والاسم اللي اتكتب
 * غلط) كان متعلّق مع صاحبه للأبد، وحذف الحساب بيرجع 409 team_owned.
 *
 * السيرفر هو الحكم: بيطلب اسم الفريق بالظبط في confirm، وبيرفض لو الفريق
 * عنده مسابقات مسجلة (الكاسكيد بيمسح المسابقات وتسليماتها).
 */
function TeamDangerZone({ team, onDeleted }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState('');

  const problem = deleteTeamConfirmError(confirm, team.name);

  const remove = async () => {
    if (problem || busy) return;
    setBusy(true);
    setFailure('');
    try {
      await deleteTeam(team.id, { confirm: confirm.trim() });
      onDeleted();
    } catch (err) {
      setFailure(t(friendlyError(err, 'مش عارفين نمسح الفريق دلوقتي. جرّب تاني.')));
      setBusy(false);
    }
  };

  return (
    <div className="card">
      <div className="card__head">
        <div>
          <div className="card__title">{t('مسح الفريق')}</div>
          <div className="card__hint">{t('بيمسح الفريق وعضويته نهائيًا — مفيش رجوع.')}</div>
        </div>
      </div>
      <div className="card__body">
        {!open ? (
          <button className="btn btn--secondary btn--sm" type="button" onClick={() => setOpen(true)}>
            {t('عايز تمسح الفريق')}
          </button>
        ) : (
          <form
            className="delete-account"
            onSubmit={(event) => {
              event.preventDefault();
              remove();
            }}
          >
            <div className="delete-account__warn">
              <IconAlert width={16} height={16} />
              <span>{t('اكتب اسم الفريق ({name}) بالظبط للتأكيد.', { name: team.name })}</span>
            </div>
            <label className="delete-account__field">
              <span>{t('اسم الفريق')}</span>
              <input
                className="input"
                type="text"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                aria-invalid={failure ? true : undefined}
                aria-describedby={failure ? 'team-delete-error' : undefined}
              />
            </label>
            {failure ? (
              <p className="delete-account__error" role="alert" id="team-delete-error">
                {t(failure)}
              </p>
            ) : null}
            <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
              <button className="btn btn--danger btn--sm" type="submit" disabled={Boolean(problem) || busy}>
                {busy ? t('بيتمسح…') : t('امسح الفريق')}
              </button>
              <button
                className="btn btn--secondary btn--sm"
                type="button"
                disabled={busy}
                onClick={() => {
                  setOpen(false);
                  setConfirm('');
                  setFailure('');
                }}
              >
                {t('إلغاء')}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

export default function CoachDashboard() {
  const t = useT();
  const lang = useLanguage();
  const { data, loading, error, reload } = useResource(loadTeam);

  const [memberId, setMemberId] = useState(null);
  const signedIn = Boolean(getSession()?.user);
  // أي مستخدم مسجّل بيعمل فريقه — كان مدرب/أدمن بس وده كان بيقفل الميزة على الطلبة.
  const isCoachRole = ['coach', 'admin'].includes(currentUser()?.role);
  const pageTitle = isCoachRole ? 'لوحة المدرب' : 'فريقي';

  // زائر مش مسجل: مفيش بيانات نجيبها، ورسالة الخطأ "محتاج تسجيل دخول" كانت
  // بتتقري كعطل. بنقوله المطلوب منه بدل كده.
  if (!signedIn) {
    return (
      <AppShell title={t(pageTitle)} crumb={t(pageTitle)}>
        <div className="card empty">
          <p style={{ margin: '0 0 12px', lineHeight: 1.8 }}>
            {t('لوحة المدرب بتبان بعد تسجيل الدخول — سجّل دخول بحساب المدرب وهتشوف تقدم كل عضو على حدة.')}
          </p>
          <Link to="/login" className="btn btn--primary btn--sm">
            {t('سجّل الدخول')}
          </Link>
        </div>
      </AppShell>
    );
  }


  // الحالة بتتقرر قبل العرض: تحميل / خطأ / مفيش فريق / فيه فريق. قبل كده
  // التلاتة الأولانيين كانوا بيطلعوا نفس شاشة «لسه مفيش فريق» ومعاها فورم
  // إنشاء فريق، فالمستخدم كان ممكن يعمل فريق تاني وهو لسه بيستنى بياناته.
  const gate = teamGate({ data, loading, error });

  if (gate === TEAM_GATE.loading) {
    return (
      <AppShell title={t(pageTitle)} crumb={t(pageTitle)}>
        <div className="card empty">
          <p style={{ margin: 0, lineHeight: 1.8 }}>{t('جاري تحميل بيانات الفريق…')}</p>
        </div>
      </AppShell>
    );
  }

  if (gate === TEAM_GATE.error) {
    return (
      <AppShell title={t(pageTitle)} crumb={t(pageTitle)}>
        <div className="card empty" style={{ textAlign: 'start' }}>
          <h2 style={{ margin: '0 0 8px', fontSize: 18 }}>{t('مش قادر أجيب بيانات الفريق')}</h2>
          <p style={{ margin: '0 0 16px', lineHeight: 1.8 }}>
            {t('الطلب ما وصلش للسيرفر. فريقك زي ما هو — مفيش حاجة اتغيرت، وده مش معناه إنك من غير فريق.')}
          </p>
          <button className="btn btn--primary btn--sm" type="button" onClick={reload}>
            {t('حاول تاني')}
          </button>
        </div>
      </AppShell>
    );
  }

  if (gate === TEAM_GATE.empty) {
    return (
      <AppShell title={t(pageTitle)} crumb={t(pageTitle)}>
        <TeamOnboarding loading={false} error={null} canCreate={signedIn} onDone={reload} />
      </AppShell>
    );
  }

  const { team, members, topics, mastery, alerts, weeklyActivity, stats, topicStats = [], viewerRole } = data;

  const exportReport = () => {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'team-report.json';
    a.click();
    URL.revokeObjectURL(url);
  };
  const activeMember = members.find((m) => m.id === memberId) ?? members[0] ?? null;
  const activeTimeline = activeMember?.timeline ?? [];
  const maxAttempts = Math.max(1, ...activeTimeline.map((d) => d.attempts));
  const timelineTotals = activeTimeline.reduce(
    (acc, d) => ({ attempts: acc.attempts + d.attempts, accepted: acc.accepted + d.accepted }),
    { attempts: 0, accepted: 0 },
  );
  // topicStats بتيجي من السيرفر لما يكون فيه محاولات مسجلة. لو لسه مفيش،
  // بنستنتج الأضعف من إتقان الأعضاء نفسه بدل ما الكارت يفضل فاضي بالغلط.
  const weakTopics = topicStats.length
    ? topicStats.slice(0, 5)
    : topics
        .map((topic) => {
          const masteryOf = (m) => Number(m.mastery?.[topic] ?? 0);
          const attempted = members.filter((m) => masteryOf(m) > 0);
          const mastery = Math.round(
            members.reduce((sum, m) => sum + masteryOf(m), 0) / Math.max(members.length, 1),
          );
          return {
            topic,
            mastery,
            membersUnder60: attempted.filter((m) => masteryOf(m) < 60).length,
            membersAttempted: attempted.length,
            attempts: null,
          };
        })
        .filter((tp) => tp.membersAttempted > 0)
        .sort((a, b) => a.mastery - b.mastery)
        .slice(0, 5);
  const averageAcceptance = members.length
    ? Math.round(members.reduce((sum, member) => sum + (Number(member.acceptance) || 0), 0) / members.length)
    : 0;
  const activeRatio = members.length
    ? Math.round((members.filter((member) => member.status === 'active').length / members.length) * 100)
    : 0;
  const activityDays = activityDaysFor(members, weeklyActivity);
  const weakestTopic = topics
    .map((topic) => ({
      topic,
      avg: Math.round(members.reduce((sum, m) => sum + (m.mastery?.[topic] ?? 0), 0) / Math.max(members.length, 1)),
    }))
    .sort((a, b) => a.avg - b.avg)[0];
  // «آخر تحديث» بتوقيت القاهرة زي باقي المنصة، مش بتوقيت جهاز المدرب.
  const updatedLabel = cairoTimeLabel(new Date().toISOString());

  return (
    <AppShell title={t(pageTitle)} crumb={t(pageTitle)}>
      <div className="page-head">
        <div className="page-head__text">
          <h1 className="page-title">{t('لوحة المدرب')}</h1>
          <p className="page-sub">
            {t(team.name)} · {t(team.university)} · {t('المدرب')} {t(team.coach)}
          </p>
        </div>
        <div className="page-head__actions">
          {team.inviteCode && <InviteCodeChip code={team.inviteCode} />}
          <span className="badge badge--muted">
            <IconClock width={13} height={13} />
            {t('آخر تحديث')}: {t(updatedLabel)}
          </span>
          <button className="btn btn--secondary btn--sm" type="button" onClick={exportReport}>
            {t('تصدير التقرير')}
          </button>
        </div>
      </div>

      {viewerRole === 'member' && (
        <div className="alert" role="status">
          <span className="alert__icon">
            <IconUsers width={16} height={16} />
          </span>
          <div style={{ minWidth: 0 }}>
            <div className="alert__title">{t('إنت عضو في الفريق')}</div>
            <div className="alert__text">{t('الأرقام المعروضة هنا تسليماتك وإتقانك إنت بس — لوحة الفريق الكاملة بتظهر للمدرب.')}</div>
          </div>
        </div>
      )}

      <div className="kpi-row">
        <Stat
          label={t('أعضاء نشطين')}
          value={t('{a} من {b}', { a: stats.active, b: members.length })}
          hint={<span>{t('{n} أعضاء محتاجين متابعة', { n: members.length - stats.active })}</span>}
          icon={<IconUsers width={14} height={14} />}
          hero
          to="/cf-postmortem"
        />
        <Stat
          label={t('مسائل الفريق')}
          value={stats.totalSolved.toLocaleString('en-US')}
          hint={
            <span>
              {t('هذا الأسبوع')} <b>+{stats.weekTotal}</b>
            </span>
          }
          icon={<IconCheck width={14} height={14} />}
        />
        <Stat
          label={t('متوسط نسبة القبول')}
          value={`${stats.avgAcceptance}%`}
          hint={<span>{t('محسوب من تسليمات الأعضاء')}</span>}
          icon={<IconTarget width={14} height={14} />}
        />
        <Stat
          label={t('ترتيب الفريق')}
          value={team.rank ? `#${team.rank}` : '—'}
          hint={
            team.rankTotal ? (
              <span>{t('من {n} فريق في الدوري', { n: team.rankTotal })}</span>
            ) : (
              <span>{t('بيظهر بعد أول محاكاة')}</span>
            )
          }
          icon={<IconAlert width={14} height={14} />}
        />
      </div>

      {members.length > 0 && (
        <div className="card coach-gauge-card">
          <div className="card__head">
            <div>
              <div className="card__title">{t('متوسط نسبة القبول')}</div>
              <div className="card__hint">{t('أعضاء نشطين ومتوسط نسبة قبول الفريق')}</div>
            </div>
          </div>
          <div className="card__body">
            <SemiGauge
              value={averageAcceptance}
              label={t('متوسط نسبة القبول')}
              sublabel={`${activeRatio}% ${t('أعضاء نشطين')}`}
            />
          </div>
        </div>
      )}

      {/* فريق موجود بس مفيش أعضاء: الجدول والخريطة والتايم لاين بيطلعوا فاضيين من
          غير أي كلمة، فالمدرب مش عارف إذا ده عطل ولا لسه محدش انضم. */}
      {members.length === 0 && (
        <div className="card" style={{ marginBottom: 14 }}>
          <div className="card__head">
            <div>
              <div className="card__title">{t('لسه مفيش أعضاء في الفريق')}</div>
              <div className="card__hint">{t('الفريق موجود، بس محدش انضم لسه — مفيش بيانات تقدم نعرضها.')}</div>
            </div>
            {team.inviteCode && <InviteCodeChip code={team.inviteCode} />}
          </div>
          <div className="card__body">
            <p style={{ margin: 0, lineHeight: 1.8 }}>
              {t('ابعت كود الدعوة للطلبة، وأول ما ينضموا هتلاقي أداء كل واحد وخريطة إتقانه هنا.')}
            </p>
          </div>
        </div>
      )}

      <div className="two-col">
        <div className="card">
          <div className="card__head">
            <div>
              <div className="card__title">{t('أداء أعضاء الفريق')}</div>
              <div className="card__hint">{t('نسبة الحل وآخر نشاط لكل عضو — البيانات جاية من تسليماتهم')}</div>
            </div>
          </div>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>{t('العضو')}</th>
                  <th>{t('مسائل محلولة')}</th>
                  <th>{t('نسبة القبول')}</th>
                  <th>{t('آخر نشاط')}</th>
                  <th>{t('الحالة')}</th>
                  <th>{t('آخر 7 أيام')}</th>
                </tr>
              </thead>
              <tbody>
                {members.map((m) => {
                  const st = statusBadge[m.status] ?? statusBadge.active;
                  return (
                    <tr key={m.id}>
                      <td>
                        <span className="table__person">
                          <span className="avatar avatar--sm">{m.initials}</span>
                          <span className="table__person-name">{t(m.name)}</span>
                        </span>
                      </td>
                      <td className="num">{m.solved}</td>
                      <td>
                        <div className="row" style={{ gap: 8, flexWrap: 'nowrap' }}>
                          <span className="num" style={{ fontSize: 12.5, minWidth: 30 }}>
                            {m.acceptance}%
                          </span>
                          <div className="bar" style={{ width: 62 }}>
                            <div className="bar__fill" style={{ width: `${m.acceptance}%` }} />
                          </div>
                        </div>
                      </td>
                      <td style={{ color: 'var(--muted)', whiteSpace: 'nowrap' }}>{t(m.lastActive)}</td>
                      <td>
                        <span className={`badge ${st.cls}`}>{t(st.label)}</span>
                      </td>
                      <td>
                        <Sparkline
                          values={m.trend?.length ? m.trend : [0, 0, 0, 0, 0, 0, 0]}
                          color={m.status === 'stopped' ? 'var(--hard)' : 'var(--accent)'}
                        />
                      </td>
                    </tr>
                  );
                })}
                {members.length === 0 && (
                  <tr>
                    <td colSpan={6} style={{ color: 'var(--muted)', textAlign: 'center' }}>
                      {t('لسه مفيش أعضاء — ابعت كود الدعوة وهتلاقيهم هنا.')}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card">
          <div className="card__head">
            <div>
              <div className="card__title">{t('تنبيهات المدرب')}</div>
              <div className="card__hint">{t('مولّدة من بيانات التدريب نفسها')}</div>
            </div>
          </div>
          <div className="card__body">
            <div className="alert-list">
              {alerts.length === 0 && (
                <div className="alert__text">{t('مفيش تنبيهات دلوقتي — الفريق ماشي كويس.')}</div>
              )}
              {alerts.map((a) => (
                <div key={a.title} className={`alert ${a.level === 'danger' ? 'alert--danger' : ''}`}>
                  <span className="alert__icon">
                    <IconAlert width={16} height={16} />
                  </span>
                  <div style={{ minWidth: 0 }}>
                    <div className="alert__title">{t(a.title)}</div>
                    <div className="alert__text">{t(a.text)}</div>
                    {/* مفيش إجراء خلف التنبيهات الحالية (مفيش endpoint إرسال/حجز) —
                        التنبيه معلومة للمدرب، مش زرار وهمي. */}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="two-col">
        <div className="card">
          <div className="card__head">
            <div>
              <div className="card__title">{t('خريطة إتقان المواضيع')}</div>
              <div className="card__hint">{t('نسبة الإتقان لكل عضو في كل موضوع (0–100)')}</div>
            </div>
            {weakestTopic && <span className="card__link">{t('{topic} أضعف موضوع', { topic: t(weakestTopic.topic) })}</span>}
          </div>
          <div className="card__body">
            {members.length === 0 && (
              <p style={{ margin: '0 0 10px', color: 'var(--muted)' }}>
                {t('لسه مفيش أعضاء — الخريطة بتتعبأ أول ما ينضموا للفريق.')}
              </p>
            )}
            <div className="heat-scroll">
            <div className="heat" style={{ gridTemplateColumns: `132px repeat(${topics.length}, minmax(0, 1fr))` }}>
              <div className="heat__row-label" />
              {topics.map((topic) => (
                <div key={topic} className="heat__col-label">
                  {t(topic)}
                </div>
              ))}

              {members.map((m) => (
                <div key={m.id} style={{ display: 'contents' }}>
                  <div className="heat__row-label">{t(m.name)}</div>
                  {(mastery[m.id] ?? topics.map(() => 0)).map((v, i) => (
                    <div key={i} className="heat__cell" style={heatStyle(v)}>
                      {v}
                    </div>
                  ))}
                </div>
              ))}
            </div>
            </div>
            <div className="activity__legend" style={{ gap: 10 }}>
              <span>{t('ضعيف')}</span>
              <span className="activity__day" style={{ background: 'rgba(242,100,90,0.35)' }} />
              <span className="activity__day" style={{ background: 'rgba(232,178,74,0.35)' }} />
              <span className="activity__day" style={{ background: 'rgba(34,211,174,0.32)' }} />
              <span className="activity__day" style={{ background: 'rgba(34,211,174,0.62)' }} />
              <span className="activity__day" style={{ background: 'rgba(34,211,174,0.92)' }} />
              <span>{t('قوي')}</span>
            </div>
          </div>
        </div>

        <div className="card">
          <div className="card__head">
            <div>
              <div className="card__title">{t('نشاط الأسبوع')}</div>
              <div className="card__hint">{t('عدد المسائل المحلولة يوميًا')}</div>
            </div>
            <span className="badge badge--live" style={{ marginInlineStart: 'auto' }}>
              +<OdometerDigits value={stats.weekTotal} />
            </span>
          </div>
          <div className="card__body">
            <ActivityPillChart days={activityDays} />
            <div className="hints__foot" style={{ paddingTop: 12 }}>
              <IconClock width={13} height={13} />
              {t('محسوب من تسليمات أعضاء الفريق في آخر 7 أيام.')}
            </div>
          </div>
        </div>
      </div>
      <div className="two-col">
        <div className="card">
          <div className="card__head">
            <div>
              <div className="card__title">{t('خط زمني للتسليمات')}</div>
              <div className="card__hint">{t('محاولات ومقبول لكل عضو في آخر 14 يوم')}</div>
            </div>
          </div>
          <div className="card__body">
            <div className="ct-picker" role="tablist" aria-label={t('اختر عضو')}>
              {members.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  role="tab"
                  aria-selected={activeMember?.id === m.id}
                  className={`ct-pick ${activeMember?.id === m.id ? 'ct-pick--on' : ''}`}
                  onClick={() => setMemberId(m.id)}
                >
                  {t(m.name)}
                </button>
              ))}
            </div>

            {activeMember && (
              <>
                {activeMember.handle && (
                  <p className="ct-member-link">
                    <Link to={publicProfileUrl(activeMember.handle)} className="btn btn--ghost btn--sm">
                      {t('افتح بروفايل {name} العام', { name: t(activeMember.name) })}
                    </Link>
                  </p>
                )}
                <div className="ct-strip">
                  {activeTimeline.map((d) => {
                    const h = Math.round((d.attempts / maxAttempts) * 100);
                    const ok = d.attempts ? Math.round((d.accepted / d.attempts) * 100) : 0;
                    return (
                      <div className="ct-col" key={d.date} title={`${d.date} · ${d.attempts}`}>
                        <div className="ct-bar" style={{ height: `${d.attempts ? Math.max(h, 8) : 3}%` }}>
                          <div className="ct-bar__ok" style={{ height: `${ok}%` }} />
                        </div>
                        <span className="ct-col__num num">{d.attempts || ''}</span>
                        <span className="ct-col__label">{shortDay(t(d.day), lang)}</span>
                      </div>
                    );
                  })}
                </div>
                <div className="ct-legend">
                  <span className="ct-legend__dot ct-legend__dot--ok" />
                  {t('مقبول')}
                  <span className="ct-legend__dot ct-legend__dot--try" />
                  {t('محاولات')}
                  <span className="ct-total">
                    {t('محاولات: {n} · مقبول: {a}', { n: timelineTotals.attempts, a: timelineTotals.accepted })}
                  </span>
                </div>
                {timelineTotals.attempts === 0 && (
                  <p className="ct-empty">{t('مفيش تسليمات من العضو ده في آخر 14 يوم.')}</p>
                )}
              </>
            )}
          </div>
        </div>

        <div className="card">
          <div className="card__head">
            <div>
              <div className="card__title">{t('أضعف المواضيع')}</div>
              <div className="card__hint">{t('مواضيع الفريق مرتبة من الأضعف إتقانًا')}</div>
            </div>
          </div>
          <div className="card__body">
            {weakTopics.length === 0 && (
              <p className="ct-empty">{t('مفيش مواضيع عليها محاولات لسه.')}</p>
            )}
            <div className="wt-list">
              {weakTopics.map((tp) => (
                <div className="wt-row" key={tp.topic}>
                  <div className="wt-row__top">
                    <span className="wt-row__name">{t(tp.topic)}</span>
                    <span className="num wt-row__pct">{tp.mastery}%</span>
                  </div>
                  <div className="bar">
                    <div
                      className="bar__fill"
                      style={{
                        width: `${tp.mastery}%`,
                        background:
                          tp.mastery < 45
                            ? 'var(--danger)'
                            : tp.mastery < 60
                              ? 'rgba(232,178,74,0.9)'
                              : 'var(--accent)',
                      }}
                    />
                  </div>
                  <div className="wt-row__meta">
                    {t('{n} من {m} أعضاء تحت 60%', { n: tp.membersUnder60, m: tp.membersAttempted })}
                    {tp.attempts != null && (
                      <>
                        {' · '}
                        {t('محاولات: {n}', { n: tp.attempts })}
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {canDeleteTeamFromUi(viewerRole) && <TeamDangerZone team={team} onDeleted={reload} />}

    </AppShell>
  );
}
