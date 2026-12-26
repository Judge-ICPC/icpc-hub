import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import AppShell from '../components/AppShell';
import { listContests, getContest, getScoreboard, getContestFeed, getContestResolver, myTeam } from '../lib/endpoints.js';
import ContestResolver from '../components/ContestResolver';
import { myRowSummary } from '../lib/scoreboardSummary.js';
import { boardState } from '../lib/boardState.js';
import { freshnessLabel } from '../lib/freshness.js';
import { cellState, cellText } from '../lib/scoreboardCells.js';
import { getSession } from '../lib/session.js';
import { contestFromApi, contestClock, freezeClock, minutesToClock } from '../lib/adapters.js';
import { boardLegendSamples } from '../lib/teamMode.js';
import { contestBoardHref } from '../lib/contestContext.js';
import { absoluteUrl } from '../lib/shareLink.js';
import { copyText } from '../lib/clipboard.js';
import { emptyContestView } from '../lib/contestEmpty.js';
import { boardEmptyView } from '../lib/boardEmpty.js';
import { useResource } from '../lib/hooks.js';
import { problemLinkInContest } from '../lib/contestContext.js';
import { pickContest, contestSlugFromSearch } from '../lib/contestPick.js';
import { langProps } from '../lib/langTag.js';
import { feedState } from '../lib/contestFeed.js';
import { problemSolvedLine } from '../lib/contestProblemLine.js';
import { buildContestIcs, downloadIcs, icsFilename } from '../lib/ics.js';
import { IconCalendar, IconClock, IconUsers, IconTrophy, IconBolt } from '../components/Icons';
import { useLanguage, useT } from '../i18n/index.js';
import { motion, useReducedMotion } from 'motion/react';
import { NumberTicker, OdometerDigits } from '../components/MotionKit';

const pad = (n) => String(n).padStart(2, '0');

/**
 * المحاكاة الحية: التايمر من start_time/end_time الحقيقيين، والـ scoreboard من
 * /scoreboard (بيتحسب في السيرفر من التسليمات الفعلية)، والتغذية من /feed.
 * التحديث كل 10 ثواني — مفيش refresh من المستخدم.
 */
async function loadContest(slugOverride) {
  const list = await listContests();
  const items = list.items ?? [];
  if (!items.length) return null;

  // اختيار المسابقة (المختارة ← الجارية ← أقرب جاية) في contestPick عشان
  // يبقى مُختبَر: الترتيب القديم كان بيفتح أقدم مسابقة خلصت لو مفيش جارية.
  const chosen = pickContest(items, Date.now(), slugOverride);
  if (!chosen) return null;

  // تفاصيل المسابقة (قايمة المسائل) أساسية، لكن فشلها لوحده مايوقعش الصفحة:
  // بنرجع لبيانات القايمة (الاسم والوقت) وأعمدة اللوحة من الـ scoreboard.
  // القايمة نفسها لو فشلت دي الحالة اللي بتظهر كخطأ — من غير تخمين.
  // فشل لوحة النتائج مش زي إنها فاضية: بنمسك الخطأ عشان الصفحة تقول السبب
  // الحقيقي بدل «سجّل الدخول» أو «مفيش فرق مسجّلة».
  let boardError = null;
  const [detail, board, feed, team] = await Promise.all([
    getContest(chosen.slug).catch(() => null),
    getScoreboard(chosen.slug).catch((err) => {
      boardError = err ?? new Error('board failed');
      return null;
    }),
    getContestFeed(chosen.slug).catch(() => null),
    // فريق المستخدم للتمييز في اللوحة — للزائر مفيش نداء أصلًا (404 متوقع)
    (getSession()?.user ? myTeam() : Promise.resolve(null)).catch(() => null),
  ]);

  const meta = detail?.contest ?? chosen;
  const contest = contestFromApi({
    detail: { ...(detail ?? {}), contest: meta, problems: detail?.problems ?? [] },
    board,
    feed,
    myTeamId: team?.team?.id ?? null,
  });
  return {
    ...contest,
    boardState: boardState({
      hasBoard: Boolean(board),
      errorStatus: boardError?.status ?? null,
      signedIn: Boolean(getSession()?.user),
    }),
  };
}

export default function LiveContest() {
  const t = useT();
  const lang = useLanguage();
  const reduceMotion = useReducedMotion();
  // المسابقة اللي في اللينك (?contest=<slug>) هي اللي تتفتح — اللينك اللي
  // الطالب بيبعته لازم يوصل لنفس المسابقة، مش للجارية.
  // لينك المسابقة المطلق — يتنسخ ويتشيّر (اللينك بيفتح نفس المسابقة بعد #136).
  const [copiedContest, setCopiedContest] = useState(false);
  const [copyContestFailed, setCopyContestFailed] = useState(false);
  const [params, setParams] = useSearchParams();
  const urlSlug = contestSlugFromSearch(params);
  const [chosenSlug, setChosenSlug] = useState(urlSlug);

  // اختيار مسابقة بيحدّث اللينك كمان، فاللينك اللي في الشريط يتنسخ ويتشارك.
  const selectContest = useCallback(
    (slug) => {
      setChosenSlug(slug ?? null);
      setParams((prev) => {
        const next = new URLSearchParams(prev);
        if (slug) next.set('contest', slug);
        else next.delete('contest');
        return next;
      }, { replace: true });
    },
    [setParams],
  );

  // المستخدم رجع/تقدّم في المتصفح: نتبع اللينك.
  useEffect(() => {
    setChosenSlug((prev) => (prev === urlSlug ? prev : urlSlug));
  }, [urlSlug]);
  const { data: contestList } = useResource(() => listContests().catch(() => ({ items: [] })), {
    pollMs: 60000,
  });

  const { data: contest, source, loading, error, reload } = useResource(() => loadContest(chosenSlug), {
    deps: [chosenSlug],
    pollMs: 10000,
  });
  // مفيش مسابقة تتعرض؟ القرار في contestEmpty.js عشان يتختبر برّه الـ JSX.
  const emptyView = useMemo(
    () => emptyContestView({ loading, error, contests: contestList?.items ?? [] }),
    [loading, error, contestList],
  );

  // اللوحة بتتحدّث كل ١٠ ثواني، والطالب لازم يعرف البيانات دي من إمتى — نفس
  // السطر اللي في الترتيب العام. بنسجّل وقت آخر وصول لبيانات المسابقة.
  const loadedAt = useRef(null);
  useEffect(() => {
    if (contest) loadedAt.current = Date.now();
  }, [contest]);

  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  // حسم الترتيب ICPC Resolver: الـ payload بييجي مرة واحدة من
  // السيرفر (خطوات كشف التسليمات المجمدة)، والعرض بيتم في
  // ContestResolver. الزرار بيظهر بس في المسابقات اللي خلصت
  // وعندها تسليمات مجمدة فعلًا (hasFrozenEvents من الـ scoreboard).
  const [resolverPayload, setResolverPayload] = useState(null);
  const [resolverBusy, setResolverBusy] = useState(false);
  const openResolver = useCallback(async (ref) => {
    if (!ref || resolverBusy) return;
    setResolverBusy(true);
    try {
      setResolverPayload(await getContestResolver(ref));
    } catch {
      setResolverPayload(null);
    } finally {
      setResolverBusy(false);
    }
  }, [resolverBusy]);
  useEffect(() => { setResolverPayload(null); }, [chosenSlug]);

  if (!contest) {
    return (
      <AppShell title={t('المحاكاة الحية')} crumb="المحاكاة الحية">
        <h1 className="sr-only">{t('المحاكاة الحية')}</h1>
        <div className="card empty">
          {emptyView.kind === 'loading' ? (
            t('جاري تحميل المحاكاة…')
          ) : emptyView.kind === 'error' ? (
            <>
              <p style={{ margin: '0 0 12px', lineHeight: 1.8 }}>
                {t('مش قادر أحمّل المسابقة دلوقتي. جرّب تاني بعد لحظة.')}
              </p>
              <div className="chips" style={{ justifyContent: 'center' }}>
                <button className="btn btn--primary btn--sm" type="button" onClick={() => reload()}>
                  {t('جرّب تاني')}
                </button>
                <Link to="/problems" className="btn btn--secondary btn--sm">
                  {t('تصفح المسائل')}
                </Link>
              </div>
            </>
          ) : emptyView.kind === 'last' ? (
            <>
              <p style={{ margin: '0 0 12px', lineHeight: 1.9 }}>
                {t('مفيش محاكاة شغالة دلوقتي. آخر واحدة خلصت:')}{' '}
                <strong>{emptyView.contest.title || emptyView.contest.id}</strong>
              </p>
              <div className="chips" style={{ justifyContent: 'center' }}>
                <button
                  type="button"
                  className="btn btn--primary btn--sm"
                  onClick={() => selectContest(emptyView.contest.id)}
                >
                  {t('شوف لوحة نتايجها')}
                </button>
                <Link to="/practice" className="btn btn--secondary btn--sm">
                  {t('أو ابدأ محاكاة تدريبية دلوقتي')}
                </Link>
              </div>
            </>
          ) : (
            <>
              <p style={{ margin: '0 0 12px', lineHeight: 1.9 }}>
                {t('مفيش محاكاة منشورة دلوقتي — بس تقدر تتدرب على طول.')}
              </p>
              <div className="chips" style={{ justifyContent: 'center' }}>
                <Link to="/practice" className="btn btn--primary btn--sm">
                  {t('ابدأ محاكاة تدريبية دلوقتي')}
                </Link>
                <Link to="/problems" className="btn btn--secondary btn--sm">
                  {t('تصفح بنك المسائل')}
                </Link>
              </div>
            </>
          )}
        </div>
      </AppShell>
    );
  }

  const startMs = new Date(contest.startAt).getTime();
  const endMs = new Date(contest.endAt).getTime();
  const notStarted = now < startMs;
  const finished = now >= endMs;
  const left = Math.max(0, Math.floor(((notStarted ? startMs : endMs) - now) / 1000));

  const h = Math.floor(left / 3600);
  const m = Math.floor((left % 3600) / 60);
  const s = left % 60;

  const freezeMinutes = Math.max(0, Math.round(contest.durationMinutes - contest.freezeAfterMinutes));
  const legend = boardLegendSamples();
  // ساعة الحيط اللي التجميد بيبدأ عندها (مش المدة من بداية المسابقة).
  const freezeAt = freezeClock({ endAt: contest.endAt, freezeMinutes });
  // حالة الـfeed: «لحظي» وقت المسابقة، «مجمّد» أثناء التجميد (السيرفر بيخفي
  // التسليمات الجديدة)، و«خلصت» بعد النهاية.
  const feed = feedState({
    frozen: contest.frozen,
    ended: Date.now() > new Date(contest.endAt).getTime(),
    available: contest.feedAvailable,
    count: contest.feed.length,
  });
  // الوقت بيتحوّل لوحده قبل ما يدخل جوه الجملة: t() بتبدّل النص العربي بالترجمة
  // قبل تعويض {start}، فـ«٦:٠٠ م» كانت بتفضل عربي في واجهة إنجليزي.
  const startLabel = t(contestClock(contest.startAt));
  const myRow = contest.rows.find((r) => r.me);
  const first = Object.fromEntries(
    contest.problemList.filter((p) => p.first).map((p) => [p.code, p.first]),
  );

  const contestItems = contestList?.items ?? [];
  const activeSlug = chosenSlug ?? contest?.slug;

  // قبل البداية بس: ملف تقويم بيفكّر الطالب بربع ساعة قبل المسابقة، بدل ما
  // يقفل التاب وينساها. بعد البداية الزرار مش بيضيف أي حاجة.
  const addToCalendar = () => {
    const ics = buildContestIcs({
      slug: contest.slug,
      // اسم المسابقة بيتترجم في الملف زي ما بيتترجم في عنوان الصفحة.
      name: t(contest.name),
      startAt: contest.startAt,
      endAt: contest.endAt,
      url: `${window.location.origin}/contest`,
      description: t('مسابقة {name} على ICPC Hub — {n} مسائل، {m} دقيقة.', {
        name: contest.name,
        n: contest.problemList.length,
        m: contest.durationMinutes,
      }),
    });
    downloadIcs(ics, icsFilename(contest.slug));
  };

  return (
    <AppShell title={t('المحاكاة الحية')} crumb="المحاكاة الحية">
      {contestItems.length > 1 && (
        <div className="chips" role="tablist" aria-label={t('المسابقات')} style={{ marginBottom: 14 }}>
          {contestItems.map((c) => {
            const cStart = new Date(c.start_time).getTime();
            const cEnd = new Date(c.end_time).getTime();
            const label = now < cStart ? t('لسه مابدأتش') : now > cEnd ? t('خلصت') : t('جارية الآن');
            return (
              <motion.button
                key={c.slug}
                type="button"
                role="tab"
                aria-selected={c.slug === activeSlug}
                className={`chip${c.slug === activeSlug ? ' chip--active' : ''}`}
                onClick={() => selectContest(c.slug)}
                layout={!reduceMotion}
                transition={{ layout: { type: 'spring', stiffness: 420, damping: 34 } }}
              >
                {c.slug === activeSlug && (
                  <motion.span
                    className="chip__active-pill"
                    layoutId="contest-active-tab"
                    transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                    aria-hidden="true"
                  />
                )}
                <span className="chip__label" {...langProps(t(c.name))}>{t(c.name)}</span>
                <span className="chip__count">{label}</span>
              </motion.button>
            );
          })}
        </div>
      )}
      <div className="contest-head">
        <div>
          <div className="row" style={{ gap: 8 }}>
            <span className={`badge ${notStarted ? 'badge--muted' : finished ? 'badge--muted' : 'badge--live'}`}>
              {!notStarted && !finished && <span className="dot dot--live" />}
              {notStarted ? t('لسه مابدأتش') : finished ? t('خلصت') : t('جارية الآن')}
            </span>
            <span className="badge badge--muted">{t('{n} مسائل', { n: contest.problems.length })}</span>
            {contest.teams > 0 && (
              <span className="badge badge--muted">{t('{n} فرق', { n: contest.teams })}</span>
            )}
          </div>
          <h1 className="page-title" style={{ marginTop: 10 }} {...langProps(t(contest.name))}>
            {t(contest.name)}
          </h1>
          <div className="contest-head__meta">
            <span>
              <IconClock width={14} height={14} /> {notStarted
                ? t('تبدأ {start} بتوقيت القاهرة · مدة {h} ساعات', { start: startLabel, h: Math.round(contest.durationMinutes / 60) })
                : t('بدأت {start} بتوقيت القاهرة · مدة {h} ساعات', { start: startLabel, h: Math.round(contest.durationMinutes / 60) })}
            </span>
            <span>
              <IconUsers width={14} height={14} /> {t('فريقك')}: {myRow?.team ?? t('من غير فريق')}
            </span>
            <span>
              <IconTrophy width={14} height={14} /> {t('المركز الحالي')}: {myRow ? `#${myRow.rank}` : '—'}
            </span>
            {notStarted && (
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={addToCalendar}
                title={t('ينزّل ملف تقويم بيفكّرك قبل البداية بربع ساعة')}
              >
                <IconCalendar width={14} height={14} /> {t('أضف للتقويم')}
              </button>
            )}
          </div>
        </div>

        <div className="timer timer--swirl">
          <span className="timer__label">
            {notStarted ? t('البداية بعد') : finished ? t('المسابقة خلصت') : t('الوقت المتبقي')}
          </span>
          <span className="timer__value">
            <OdometerDigits value={`${pad(h)}:${pad(m)}:${pad(s)}`} />
          </span>
          <span className="timer__label">{t('من {n} دقيقة', { n: contest.durationMinutes })}</span>
        </div>
      </div>

      {finished && (
        <div className="card pr-cta">
          <div>
            <strong>{t('المسابقة خلصت — راجع أداءك')}</strong>
            <p className="pr-note">
              {t('حليت إيه، ضيّعت وقتك فين، وأنهي مواضيع تذاكرها بعدين — كله في صفحة تحليل بعد المسابقة.')}
            </p>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <Link to={`/post-mortem?contest=${encodeURIComponent(contest.slug ?? '')}`} className="btn btn--primary btn--sm">
              {t('افتح تحليل المسابقة')}
            </Link>
            {contest.id && (
              <Link to={`/submissions?contest=${contest.id}`} className="btn btn--secondary btn--sm">
                {t('تسليماتي في المسابقة دي')}
              </Link>
            )}
            {contest.hasFrozenEvents && (
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                onClick={() => openResolver(contest.slug ?? contest.id)}
                disabled={resolverBusy}
              >
                {resolverBusy ? t('بنحمّل الحسم…') : t('شغّل حسم ICPC')}
              </button>
            )}
          </div>
        </div>
      )}

      <div className="card pr-cta">
        <div>
          <strong>{t('عايز جولة بتايمر من غير ما تستنى مسابقة؟')}</strong>
          <p className="pr-note">{t('محاكاة تدريبية على مسائل من البنك، بنفس ترتيب ICPC.')}</p>
        </div>
        <Link to="/practice" className="btn btn--secondary btn--sm">
          {t('ابدأ محاكاة تدريبية')}
        </Link>
      </div>

      <div className="card">
        <div className="card__head">
          <div>
            <div className="card__title">{t('لوحة النتائج')}</div>
            <div className="card__hint">
              {freezeMinutes > 0
                ? t('الترتيب بعدد المسائل المحلولة ثم مجموع الجزاء · الـ scoreboard بيتجمّد في آخر {n} دقيقة', { n: freezeMinutes })
                : t('الترتيب بعدد المسائل المحلولة ثم مجموع الجزاء · مفيش تجميد في المسابقة دي')}
            </div>
            <div className="card__hint board-legend">
              <span className="num" dir="ltr">{legend.solved}</span>
              <span>{t('= اتحلت في الوقت ده')}</span>
              <span className="num" dir="ltr">{legend.tried}</span>
              <span>{t('= محاولات غلط من غير حل')}</span>
              <span>{t('· الخلية الفاضية = لسه مااتحلتش')}</span>
            </div>
          </div>
          {(() => {
            const fresh = freshnessLabel(loadedAt.current, now);
            if (!fresh) return null;
            return (
              <span className="card__hint" style={{ marginInlineStart: 'auto', marginInlineEnd: 10 }}>
                {t(fresh.key, fresh.vars)}
              </span>
            );
          })()}
          <span className={`badge ${contest.frozen ? 'badge--warn' : 'badge--muted'}`}>
            {contest.frozen
              ? t('لوحة النتائج مجمّدة')
              : freezeAt
                ? t('يتجمّد عند {time}', { time: t(freezeAt) })
                : t('من غير تجميد')}
          </span>
          {contest.slug && (
            <button
              className="btn btn--ghost btn--sm"
              type="button"
              onClick={async () => {
                const url = absoluteUrl(
                  contestBoardHref(contest.slug),
                  typeof window !== 'undefined' ? window.location.origin : '',
                );
                const result = await copyText(url);
                setCopiedContest(result === 'copied');
                setCopyContestFailed(result === 'failed');
              }}
            >
              {copiedContest ? t('اتنسخ ✓') : t('انسخ لينك المسابقة')}
            </button>
          )}
          {copyContestFailed && (
            <span className="card__hint">{t('مقدرتش أنسخ — اللينك في شريط العنوان، انسخه بإيدك.')}</span>
          )}
        </div>
        {(() => {
          const mine = myRowSummary(contest.rows ?? []);
          if (!mine) return null;
          return (
            <p className="scoreboard__mine" role="status">
              {t('صفك: المركز {rank} من {total} · {solved} مسألة · {penalty} جزاء', {
                rank: mine.rank,
                total: mine.total,
                solved: mine.solved,
                penalty: mine.penalty,
              })}
            </p>
          );
        })()}
        <div className="table-wrap">
          <table className="table scoreboard">
            <thead>
              <tr>
                <th scope="col">#</th>
                <th scope="col">{t('الفريق')}</th>
                <th scope="col">{t('محلولة')}</th>
                <th scope="col">{t('جزاء')}</th>
                {contest.problems.map((c, i) => (
                  <th key={`${c}-${i}`} scope="col" style={{ fontFamily: 'var(--font-display)' }}>
                    {t('مسألة {c}', { c })}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {contest.unattributed > 0 && (
                <tr>
                  <td colSpan={contest.problems.length + 4} className="scoreboard__note">
                    {t('فيه {n} تسليم على مسائل المسابقة اتعمل من بنك المسائل ومش محسوب في الترتيب — الترتيب بيحسب التسليمات اللي جوه المسابقة بس.', { n: contest.unattributed })}
                  </td>
                </tr>
              )}
              {contest.rows.length === 0 && (() => {
                // القرار في boardEmpty.js عشان يتختبر برّه الـ JSX: مين اللي يشوف
                // إيه، وهل فيه زرار يوديه على أول مسألة ولا لأ.
                const empty = boardEmptyView({
                  boardState: contest.boardState,
                  notStarted,
                  firstSlug: contest.problemList.find((p) => p.slug)?.slug ?? null,
                  contestSlug: contest.slug,
                });
                return (
                  <tr>
                    <td colSpan={contest.problems.length + 4} style={{ color: 'var(--muted)', textAlign: 'center' }}>
                      {t(empty.message)}
                      {empty.cta && (
                        <Link className="btn btn--secondary btn--sm" to={empty.cta.to} style={{ marginInlineStart: 10 }}>
                          {t(empty.cta.label)}
                        </Link>
                      )}
                    </td>
                  </tr>
                );
              })()}
              {contest.rows.map((r) => (
                <tr key={r.team} className={r.me ? 'scoreboard__me' : ''}>
                  <td className={`scoreboard__rank ${r.rank <= 3 ? 'scoreboard__rank--top' : ''}`}>{r.rank}</td>
                  <td>
                    <span className="scoreboard__team">
                      <span className="avatar avatar--sm">{r.team.slice(0, 2)}</span>
                      <span>
                        <span className="scoreboard__team-name">{r.team}</span>
                        <span className="scoreboard__team-uni">{t(r.university)}</span>
                      </span>
                    </span>
                  </td>
                  <td className="num" style={{ fontWeight: 700, color: 'var(--text)' }}>
                    <NumberTicker value={r.solved} startAtValue />
                  </td>
                  <td className="num" style={{ color: 'var(--muted)' }}>
                    <NumberTicker value={r.penalty} startAtValue />
                  </td>
                  {contest.problems.map((c, i) => {
                    const state = cellState(c, r.cells[c]);
                    const label =
                      state.kind === 'solved'
                        ? t('مسألة {c}: محلولة عند {time}', { c, time: state.time ?? '' })
                        : state.kind === 'frozen'
                          ? t('مسألة {c}: {n} محاولات مجمّدة لسه ما اتحسمتش', { c, n: state.frozenAttempts })
                          : state.kind === 'tried'
                            ? t('مسألة {c}: {n} محاولات من غير حل', { c, n: state.attempts })
                            : t('مسألة {c}: ماتفتحتش', { c });
                    if (state.kind === 'frozen') {
                      return (
                        <td key={c}>
                          <span className="cell cell--frozen" aria-label={label} title={label}>
                            {cellText(state)}
                          </span>
                        </td>
                      );
                    }
                    if (state.kind === 'untried') {
                      return (
                        <td key={`${c}-${i}`}>
                          <span className="cell" aria-label={label} title={label}>
                            {cellText(state)}
                          </span>
                        </td>
                      );
                    }
                    const isFirst = state.kind === 'solved' && first[c]?.team === r.team;
                    const cls =
                      state.kind === 'solved'
                        ? isFirst
                          ? 'cell cell--first'
                          : 'cell cell--solved'
                        : 'cell cell--tried';
                    return (
                      <td key={`${c}-${i}`}>
                        <span className={cls} aria-label={label} title={label}>
                          {cellText(state)}
                        </span>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {resolverPayload && (
        <ContestResolver payload={resolverPayload} onClose={() => setResolverPayload(null)} />
      )}

      <div className="two-col">
        <div className="card">
          <div className="card__head">
            <div className="card__title">{t('آخر التسليمات')}</div>
            <span
              className={`badge ${feed.live ? 'badge--live' : 'badge--warn'}`}
              style={{ marginInlineStart: 'auto' }}
            >
              {feed.live && <span className="dot dot--live" />}
              {t(feed.badgeKey)}
            </span>
          </div>
          <div className="card__body">
            {feed.noteKey && (
              <p className="card__hint" style={{ margin: '0 0 8px' }}>
                {t(feed.noteKey)}
              </p>
            )}
            <div className="feed">
              {contest.feed.length === 0 && (
                <div className="feed__row">
                  <span className="feed__text">{t(feed.emptyKey)}</span>
                </div>
              )}
              {contest.feed.map((f, index) => (
                <div className="feed__row" key={`${f.time}-${index}`}>
                  <span className="feed__time">{f.time}</span>
                  <span
                    className={`badge ${
                      f.kind === 'first' ? 'badge--easy' : f.kind === 'ok' ? 'badge--muted' : 'badge--danger'
                    }`}
                  >
                    {f.kind === 'first' ? t('أول حل') : f.kind === 'ok' ? t('مقبول') : t('خطأ')}
                  </span>
                  <span className="feed__text">{t(f.text)}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="card">
          <div className="card__head">
            <div className="card__title">{t('حالة المسائل')}</div>
          </div>
          <div className="card__body">
            <div className="feed">
              {contest.problemList.map((p, i) => {
                const body = (
                  <>
                    <span className="cell cell--solved" style={{ minWidth: 28, width: 28, height: 24, fontSize: 11 }}>
                      {p.code}
                    </span>
                    <div style={{ minWidth: 0 }}>
                      <div className="feed__text" style={{ fontWeight: 600, color: 'var(--text)' }}>
                        {lang === 'en' && p.titleEn ? p.titleEn : p.title}
                        {p.mine && (
                          <span
                            className={`badge ${p.mine === 'solved' ? 'badge--easy' : p.mine === 'tried' ? 'badge--danger' : 'badge--muted'}`}
                            style={{ marginInlineStart: 8 }}
                          >
                            {p.mine === 'solved' ? t('حلّيتها') : p.mine === 'tried' ? t('جرّبتها') : t('لسه')}
                          </span>
                        )}
                      </div>
                      <div className="feed__text" style={{ fontSize: 11.5, color: 'var(--muted-2)' }}>
                        {(() => {
                          const line = problemSolvedLine({ solvedBy: p.solvedBy, teams: contest.teams });
                          return t(
                            line.key,
                            line.needsFirst
                              ? {
                                  ...line.vars,
                                  who: p.first
                                    ? t('{team} عند {time}', { team: p.first.team, time: p.first.time })
                                    : t('لسه مفيش'),
                                }
                              : line.vars,
                          );
                        })()}
                      </div>
                    </div>
                  </>
                );
                // مسألة من غير slug (بيانات قديمة) تفضل نص زي ما هي.
                return p.slug ? (
                  <Link
                    key={`${p.code}-${i}`}
                    className="feed__row"
                    style={{ alignItems: 'flex-start' }}
                    to={problemLinkInContest(p.slug, contest.slug)}
                  >
                    {body}
                  </Link>
                ) : (
                  <div className="feed__row" key={`${p.code}-${i}`} style={{ alignItems: 'flex-start' }}>
                    {body}
                  </div>
                );
              })}
            </div>
            <div className="hints__foot" style={{ paddingTop: 12 }}>
              <IconBolt width={13} height={13} />
              {t('الأرقام دي محسوبة في السيرفر من التسليمات الفعلية، والواجهة بتحدّث نفسها كل 10 ثواني.')}
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
