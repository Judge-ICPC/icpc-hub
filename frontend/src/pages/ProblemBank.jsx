import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import AppShell from '../components/AppShell';
import ProblemCard from '../components/ProblemCard';
import Stat from '../components/Stat';
import { difficultyAr } from '../lib/uiMaps.js';
import { listAllProblems, mySubmissions, publicLeaderboard } from '../lib/endpoints.js';
import { ApiUnavailable } from '../lib/api.js';

import { problemListFromApi } from '../lib/adapters.js';
import { fmtNum } from '../lib/num.js';
import { attemptedProblemIds, filterAttemptedUnsolved, withAttemptedFlag } from '../lib/attemptedProblems.js';
import { weakTopics } from '../lib/topicProgress.js';
import { useResource } from '../lib/hooks.js';
import {
  activeFilterCount,
  clearFilters,
  countStatuses,
  countsBy,
  filterProblems,
  PAGE_SIZES,
  readFilters,
  visibleRange,
  shouldShowPager,
  writeFilters,
} from '../lib/bankFilter.js';
import { getSession } from '../lib/session.js';
import { filterSavedProblems, isSaved, problemKey, readSaved, toggleSaved, writeSaved } from '../lib/savedProblems.js';
import { IconSearch, IconGrid, IconCheck, IconFlame, IconTrophy, IconBolt, IconClose, IconStar } from '../components/Icons';
import { useT, useLanguage } from '../i18n/index.js';
import { matchSummary } from '../lib/bankFilters.js';
import { pickRandomProblem } from '../lib/randomPick.js';
import { motion, useReducedMotion } from 'motion/react';
import { NumberTicker } from '../components/MotionKit';
import { topicLabel } from '../lib/topicLabels.js';

/**
 * نداء واحد، وبإعادة محاولة واحدة لو الـ API وقع أو الشبكة قطعت.
 * من غير كده أول تحميل فاشل بيسيب الصفحة على أصفار وسبينر ما بيخلصش.
 */
async function fetchWithRetry(fn, delayMs = 700) {
  try {
    return await fn();
  } catch (err) {
    if (!(err instanceof ApiUnavailable)) throw err;
    await new Promise((resolve) => setTimeout(resolve, delayMs));
    return fn();
  }
}

/** بنك المسائل: كل حاجة من /api/problems — ونسبة الحل محسوبة من التسليمات الفعلية. */
async function loadBank() {
  // الزائر مش مسجّل: مش بنبعت نداءات محتاجة توكن (401) من غير داعي.
  const signedIn = Boolean(getSession()?.user);
  const [list, mine, board] = await Promise.all([
    fetchWithRetry(() => listAllProblems()),
    signedIn ? mySubmissions(100).catch(() => ({ items: [] })) : Promise.resolve({ items: [] }),
    publicLeaderboard().catch(() => null),
  ]);
  const data = problemListFromApi({ list, mine, board });
  // «حاولت ومحلتش»: من نفس سجل التسليمات المحمّل — مفيش طلب زيادة.
  return { ...data, items: withAttemptedFlag(data.items, attemptedProblemIds(mine?.items)) };
}

function AnimatedProblemCard({ problem, index, saved, onToggleSave }) {
  const t = useT();
  const reduceMotion = useReducedMotion();

  function moveSpotlight(event) {
    if (event.pointerType === 'touch') return;
    const card = event.currentTarget;
    const rect = card.getBoundingClientRect();
    card.style.setProperty('--spot-x', `${event.clientX - rect.left}px`);
    card.style.setProperty('--spot-y', `${event.clientY - rect.top}px`);
  }

  return (
    <motion.div
      className="problem-grid__item"
      initial={reduceMotion || index >= 12 ? false : { opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.42, delay: Math.min(index, 11) * 0.03, ease: [0.22, 1, 0.36, 1] }}
      onPointerMove={moveSpotlight}
    >
      <ProblemCard problem={problem} />
      {/* النجمة برة اللينك: زرار جوه <a> بيبلع الضغطة ويفتح المسألة بالغلط. */}
      <button
        type="button"
        className={'problem-save' + (saved ? ' is-saved' : '')}
        aria-pressed={saved}
        aria-label={saved ? t('شيلها من المحفوظة') : t('حفظ المسألة')}
        title={saved ? t('شيلها من المحفوظة') : t('حفظ المسألة')}
        onClick={() => onToggleSave(problem)}
      >
        <IconStar width={15} height={15} />
      </button>
    </motion.div>
  );
}

export default function ProblemBank() {
  const t = useT();
  const lang = useLanguage();
  const navigate = useNavigate();

  // مفيش fallback لبيانات تجريبية هنا: بنك المسائل لازم يوري الحقيقة، ولو الـ API
  // وقع بنطلع خطأ واضح بزر «حاول تاني» بدل ما نعرض مسائل ديمو كأنها حقيقية.
  const { data, source, loading, error, reload } = useResource(loadBank);


  // الفلاتر بتتقرأ من الرابط الأول (?topic=&level=&status=&q=&sort=) عشان
  // الطالب يبعت رابط الفلتر لزميله، وبعدها بتتزامن مع الرابط مع كل تغيير.
  const [searchParams, setSearchParams] = useSearchParams();
  const [filters, setFilters] = useState(() => readFilters(searchParams));
  // قائمة المحفوظة على جهاز الطالب: بتتقرأ مرة عند الفتح وبتتكتب مع كل تغيير.
  const storage = typeof window === 'undefined' ? null : window.localStorage;
  const [savedList, setSavedList] = useState(() => readSaved(storage));
  const [savedOnly, setSavedOnly] = useState(false);
  // «رجّع لمحاولاتي»: المسائل اللي جرّبتها ومسكت فيها — عشان يقفلها قبل الجديد.
  const [retryOnly, setRetryOnly] = useState(false);

  function toggleSave(problem) {
    setSavedList((prev) => {
      const next = toggleSaved(prev, problem);
      writeSaved(storage, next.list);
      return next.list;
    });
  }
  const { topic, difficulty: diff, status, query, sort } = filters;
  const setTopic = (value) => setFilters((f) => ({ ...f, topic: value }));
  const setDiff = (value) => setFilters((f) => ({ ...f, difficulty: value }));
  const setStatus = (value) => setFilters((f) => ({ ...f, status: value }));
  const setQuery = (value) => setFilters((f) => ({ ...f, query: value }));
  const setSort = (value) => setFilters((f) => ({ ...f, sort: value }));

  useEffect(() => {
    setSearchParams(writeFilters(filters), { replace: true });
  }, [filters, setSearchParams]);

  // تصفّح عملي: البنك بيوصل لمئات المسائل، وتصييرهم كلهم مرة واحدة تقيل
  // وبيطوّل الصفحة بلا نهاية. 24 في الصفحة، والصفحة بترجع للأولى مع أي فلتر.
  const PAGE_SIZE = filters.per;
  const [page, setPage] = useState(1);
  useEffect(() => {
    setPage(1);
  }, [topic, diff, status, query, sort, savedOnly, retryOnly]);

  const items = data?.items ?? [];
  const topics = useMemo(() => [...new Set(items.map((p) => p.topic))], [items]);
  const difficulties = ['Easy', 'Medium', 'Hard'];

  const retryItems = useMemo(() => filterAttemptedUnsolved(items), [items]);

  const filtered = useMemo(() => {
    const matched = filterProblems(items, filters);
    if (retryOnly) return filterAttemptedUnsolved(matched);
    if (!savedOnly) return matched;
    const keys = new Set(savedList.map((item) => item.key));
    return matched.filter((problem) => keys.has(problemKey(problem)));
  }, [items, filters, savedOnly, savedList, retryOnly]);
  const diffCounts = useMemo(() => countsBy(items, 'difficulty'), [items]);
  const statusCounts = useMemo(() => countStatuses(items), [items]);
  const activeCount = activeFilterCount(filters);
  const canFilterStatus = Boolean(getSession()?.user) || items.some((p) => p.solved);

  const stats = data?.stats ?? { solved: 0, total: 0, acceptance: 0, attempts: 0, streak: 0, rank: null };

  // المواضيع اللي الطالب مسك فيها — من نفس صفوف البنك، من غير طلب زيادة.
  const weak = useMemo(() => weakTopics(items), [items]);

  const summary = matchSummary({ count: filtered.length, total: items.length });
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount);
  const visible = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);
  // العدّاد بيعدّ المطابق للفلتر/البحث، مش كل البنك (شوف visibleRange).
  const range = visibleRange({ filteredCount: filtered.length, page: safePage, pageSize: PAGE_SIZE });
  const showPager = shouldShowPager({ loading, filteredCount: filtered.length });
  const pageNumbers = useMemo(() => {
    if (pageCount <= 7) return Array.from({ length: pageCount }, (_, i) => i + 1);
    const near = [safePage - 1, safePage, safePage + 1].filter((n) => n >= 1 && n <= pageCount);
    return [...new Set([1, pageCount, ...near])].sort((a, b) => a - b);
  }, [pageCount, safePage]);

  const goToPage = (next) => {
    const target = Math.min(Math.max(1, next), pageCount);
    setPage(target);
    const grid = document.querySelector('.problem-grid');
    if (grid) {
      const y = grid.getBoundingClientRect().top + window.scrollY - 86;
      window.scrollTo({ top: Math.max(0, y) });
    }
  };

  return (
    <AppShell title={t('بنك المسائل')} crumb="بنك المسائل">
      <div className="page-head">
        <div className="page-head__text">
          <h1 className="page-title">{t('بنك المسائل')}</h1>
          <p className="page-sub">
            {loading && !items.length
              ? t('جاري تحميل المسائل من الـ API…')
              : error && !items.length
                ? t('مش قادر أجيب المسائل دلوقتي — جرّب تحاول تاني.')
                : t('{n} مسألة مصنّفة بالموضوع والمستوى — كلها تأليف أصلي لفريق ICPC Hub.', { n: items.length })}
          </p>
        </div>
        <div className="page-head__actions">
          <button
            className="btn btn--secondary btn--sm"
            type="button"
            disabled={!filtered.length}
            title={t('من المسائل الظاهرة بعد الفلترة، ويفضّل اللي لسه ماتحلتش')}
            onClick={() => {
              const pick = pickRandomProblem(filtered);
              if (pick) navigate(`/problem/${pick.slug}`);
            }}
          >
            <IconBolt width={15} height={15} />
            {t('مسألة عشوائية')}
          </button>
          <select
            className="select"
            style={{ width: 178, height: 33 }}
            value={sort}
            onChange={(e) => setSort(e.target.value)}
            aria-label={t('ترتيب المسائل')}
          >
            <option value="default">{t('الترتيب الافتراضي')}</option>
            <option value="rate">{t('الأعلى نسبة حل')}</option>
            <option value="rate-asc">{t('الأقل نسبة حل')}</option>
            <option value="hard">{t('الأصعب أولًا')}</option>
          </select>
        </div>
      </div>

      {/* أرقام شخصية: للزائر بتظهر أصفار مضللة، فبنخفي الصف كله */}
      {Boolean(getSession()?.user) && (
      <div className="stat-row">
        <Stat
          hero
          to="/skills"
          actionLabel={t('خريطة المهارات')}
          label={t('مسائل محلولة')}
          value={
            <span className="stat__ticker" aria-label={t('{a} من {b}', { a: stats.solved, b: stats.total })}>
              <span aria-hidden="true">
                <NumberTicker value={stats.solved} /> / <NumberTicker value={stats.total} />
              </span>
            </span>
          }
          hint={<span>{t('{n} تسليم على حسابك', { n: stats.attempts || 0 })}</span>}
          icon={<IconCheck width={14} height={14} />}
        />
        <Stat
          label={t('نسبة القبول')}
          value={<span className="stat__ticker"><NumberTicker value={stats.acceptance} />%</span>}
          hint={<span>{t('محسوبة من تسليماتك الفعلية')}</span>}
          icon={<IconGrid width={14} height={14} />}
        />
        <Stat
          label={t('سلسلة التدريب')}
          value={
            <span className="stat__ticker" aria-label={t('{n} يوم', { n: stats.streak })}>
              <span aria-hidden="true">
                <NumberTicker value={stats.streak} />{' '}
                <span className="stat__unit">{stats.streak === 1 ? t('يوم') : t('أيام')}</span>
              </span>
            </span>
          }
          hint={<span>{t('أيام متتالية فيها حل مقبول')}</span>}
          icon={<IconFlame width={14} height={14} />}
        />
        <Stat
          label={t('ترتيبك')}
          value={stats.rank ? <span className="stat__ticker">#<NumberTicker value={stats.rank} /></span> : '—'}
          hint={
            stats.rankTotal ? (
              <span>
                {t('من')} <b>{stats.rankTotal}</b>
              </span>
            ) : (
              <span>{t('بيظهر بعد أول حل')}</span>
            )
          }
          icon={<IconTrophy width={14} height={14} />}
        />
      </div>
      )}

      {weak.length > 0 && (
        <section className="card bank-weak" aria-labelledby="bank-weak-title">
          <h2 className="bank-weak__title" id="bank-weak-title">
            {t('مواضيع محتاجة شغل')}
          </h2>
          <p className="bank-weak__sub">
            {t('مسائل جرّبتها ومسكت فيها. اضغط على الموضوع عشان تبدأ منه.')}
          </p>
          <div className="chips">
            {weak.map((entry) => (
              // زرار مش Link: إحنا على نفس صفحة البنك، والفلاتر بتتقرا من الرابط
              // مرة واحدة عند الفتح — فلينك لنفس المسار هيغيّر الـURL والقايمة
              // ما تتغيّرش. الزرار بيحدّث الحالة والـeffect بيكتب الرابط.
              <button
                key={entry.topic}
                type="button"
                className="chip"
                onClick={() => setFilters((f) => ({ ...f, topic: entry.topic, status: 'unsolved' }))}
              >
                {topicLabel(entry.topic, lang)}
                <span className="chip__count">
                  {t('{s} من {n}', { s: fmtNum(entry.solved), n: fmtNum(entry.total) })}
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      <div className="filters">
        <div className="filters__row">
          <div className="search">
            <span className="search__icon">
              <IconSearch width={16} height={16} />
            </span>
            <input
              className="input"
              type="search"
              name="q"
              aria-label={t('ابحث في بنك المسائل بالعنوان أو التاج')}
              placeholder={t('ابحث بعنوان المسألة أو التاج…')}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          {/* منطقة حيّة: الرقم بيتعلن لقارئ الشاشة لما البحث أو الفلتر يغيّر النتايج. */}
          <span
            className="filters__label"
            style={{ marginInlineStart: 'auto' }}
            role="status"
            aria-live="polite"
          >
            {loading || (error && !items.length) ? '' : t(summary.key, summary.vars)}
          </span>
          {activeCount > 0 && (
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              onClick={() => setFilters(clearFilters())}
            >
              <IconClose width={14} height={14} />
              {t('امسح الفلاتر ({n})', { n: activeCount })}
            </button>
          )}
        </div>

        <div className="filters__row">
          <span className="filters__label">{t('الموضوع')}</span>
          <div className="chips">
            <button
              type="button"
              className={`chip ${topic === 'الكل' ? 'chip--active' : ''}`}
              onClick={() => setTopic('الكل')}
            >
              {t('الكل')} <span className="chip__count">{fmtNum(data?.total ?? items.length)}</span>
            </button>
            {topics.map((topicName) => (
              <button
                key={topicName}
                type="button"
                className={`chip ${topic === topicName ? 'chip--active' : ''}`}
                onClick={() => setTopic(topicName)}
              >
                {topicLabel(topicName, lang)}
                <span className="chip__count">{fmtNum(items.filter((p) => p.topic === topicName).length)}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="filters__row">
          <span className="filters__label">{t('المستوى')}</span>
          <div className="chips">
            <button
              type="button"
              className={`chip ${diff === 'الكل' ? 'chip--active' : ''}`}
              onClick={() => setDiff('الكل')}
            >
              {t('الكل')}
            </button>
            {difficulties.map((d) => (
              <button
                key={d}
                type="button"
                className={`chip ${diff === d ? 'chip--active' : ''}`}
                onClick={() => setDiff(d)}
              >
                {t(difficultyAr[d])}
                <span className="chip__count">{fmtNum(diffCounts[d] ?? 0)}</span>
              </button>
            ))}
          </div>
        </div>

        {canFilterStatus && (
          <div className="filters__row">
            <span className="filters__label">{t('حالة الحل')}</span>
            <div className="chips">
              <button
                type="button"
                className={`chip ${status === 'all' ? 'chip--active' : ''}`}
                onClick={() => setStatus('all')}
              >
                {t('الكل')} <span className="chip__count">{fmtNum(statusCounts.all)}</span>
              </button>
              <button
                type="button"
                className={`chip ${status === 'solved' ? 'chip--active' : ''}`}
                onClick={() => setStatus('solved')}
              >
                {t('محلولة')} <span className="chip__count">{fmtNum(statusCounts.solved)}</span>
              </button>
              <button
                type="button"
                className={`chip ${status === 'unsolved' ? 'chip--active' : ''}`}
                onClick={() => setStatus('unsolved')}
              >
                {t('مش محلولة')} <span className="chip__count">{fmtNum(statusCounts.unsolved)}</span>
              </button>
            </div>
          </div>
        )}

        {retryItems.length > 0 && (
          <div className="filters__row">
            <span className="filters__label">{t('متابعة')}</span>
            <div className="chips">
              <button
                type="button"
                className={`chip ${retryOnly ? 'chip--active' : ''}`}
                aria-pressed={retryOnly}
                onClick={() => setRetryOnly((v) => !v)}
              >
                {t('رجّع لمحاولاتي')} <span className="chip__count">{fmtNum(retryItems.length)}</span>
              </button>
            </div>
          </div>
        )}

        {savedList.length > 0 && (
          <div className="filters__row">
            <span className="filters__label">{t('قائمتي')}</span>
            <div className="chips">
              <button
                type="button"
                className={`chip ${savedOnly ? 'chip--active' : ''}`}
                aria-pressed={savedOnly}
                onClick={() => setSavedOnly((v) => !v)}
              >
                <IconStar width={13} height={13} />
                {t('المحفوظة')} <span className="chip__count">{fmtNum(savedList.length)}</span>
              </button>
              <Link to="/saved" className="chip">
                {t('افتح القائمة')}
              </Link>
            </div>
          </div>
        )}
      </div>

      <div className={`bank-state${items.length ? '' : ' bank-state--reserve'}`}>
      {loading && !items.length && (
        <>
          <div className="problem-grid" aria-busy="true" aria-hidden="true">
            {Array.from({ length: 3 }).map((_, i) => (
              <div className="skel-card" key={i}>
                <span className="skel-bar skel-bar--short" />
                <span className="skel-bar skel-bar--title" />
                <span className="skel-bar" style={{ width: '78%' }} />
                <span className="skel-bar skel-bar--short" />
              </div>
            ))}
          </div>
          <p className="muted" role="status" style={{ margin: 0, fontSize: 13 }}>
            {t('جاري تحميل المسائل من الـ API…')}
          </p>
        </>
      )}

      {!loading && !items.length && error && (
        <div className="card empty">
          {t('معرفناش نحمّل المسائل من الـ API. اتأكد من الاتصال وجرّب تاني.')}{' '}
          <button className="btn btn--secondary btn--sm" type="button" onClick={() => reload()}>
            {t('حاول تاني')}
          </button>
          <div className="chips" style={{ justifyContent: 'center', marginTop: 10 }}>
            <Link to="/tools" className="btn btn--secondary btn--sm">
              {t('الأدوات')}
            </Link>
            <Link to="/practice" className="btn btn--secondary btn--sm">
              {t('ابدأ محاكاة تدريبية')}
            </Link>
          </div>
        </div>
      )}

      {!loading && !items.length && !error && (
        <div className="card empty">
          {t('مفيش مسائل في البنك لسه.')}
          {` ${t('استورد بنك المسائل بالأمر: npm run import:problems')}`}
          <div className="chips" style={{ justifyContent: 'center', marginTop: 10 }}>
            <Link to="/tools" className="btn btn--secondary btn--sm">
              {t('الأدوات')}
            </Link>
            <Link to="/practice" className="btn btn--secondary btn--sm">
              {t('ابدأ محاكاة تدريبية')}
            </Link>
          </div>
        </div>
      )}

      {filtered.length === 0 && items.length > 0 ? (
        <div className="card empty">
          {retryOnly
            ? t('مفيش محاولات مطابقة للفلتر ده. جرّب تشيل الفلتر.')
            : savedOnly
              ? t('مفيش مسائل محفوظة مطابقة للفلتر ده. دوس النجمة على أي مسألة عشان ترجع لها بعدين.')
              : t('مفيش مسائل مطابقة للفلتر ده. جرّب تشيل فلتر أو تغيّر كلمة البحث.')}
        </div>
      ) : (
        <div className="problem-grid">
          {visible.map((p, index) => (
            <AnimatedProblemCard
              key={p.slug}
              problem={p}
              index={index}
              saved={isSaved(savedList, problemKey(p))}
              onToggleSave={toggleSave}
            />
          ))}
        </div>
      )}
      </div>

      {showPager && (
      <div className="pager">
        <span>
          {t('بتشوف')}{' '}
          <b style={{ color: 'var(--text-dim)' }}>
            {range.start}–{range.end}
          </b>{' '}
          {t('من {n} مسألة', { n: fmtNum(range.total) })}
        </span>
        <label className="pager__size">
          <span>{t('في الصفحة')}</span>
          <select
            className="select"
            value={PAGE_SIZE}
            onChange={(event) => {
              setFilters((f) => ({ ...f, per: Number(event.target.value) }));
              goToPage(1);
            }}
          >
            {PAGE_SIZES.map((size) => (
              <option key={size} value={size}>
                {size}
              </option>
            ))}
          </select>
        </label>
        {pageCount > 1 && (
          <nav className="pager__pages" aria-label={t('صفحات المسائل')}>
            <button type="button" className="pager__page" disabled={safePage <= 1} onClick={() => goToPage(safePage - 1)}>
              {t('السابق')}
            </button>
            {pageNumbers.map((n, i) =>
              n === pageNumbers[i - 1] + 1 || i === 0 ? (
                <button
                  key={n}
                  type="button"
                  className={`pager__page${n === safePage ? ' pager__page--active' : ''}`}
                  aria-current={n === safePage ? 'page' : undefined}
                  onClick={() => goToPage(n)}
                >
                  {n}
                </button>
              ) : (
                <span key={`gap-${n}`} aria-hidden="true" style={{ color: 'var(--muted-2)', alignSelf: 'center' }}>
                  …
                </span>
              ),
            )}
            <button type="button" className="pager__page" disabled={safePage >= pageCount} onClick={() => goToPage(safePage + 1)}>
              {t('التالي')}
            </button>
          </nav>
        )}
        <span>{t('نسب الحل محسوبة من التسليمات الحقيقية على المنصة')}</span>
      </div>
      )}
    </AppShell>
  );
}
