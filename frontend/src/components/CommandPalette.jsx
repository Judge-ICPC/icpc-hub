import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { listAllProblems } from '../lib/endpoints.js';
import { useT, useLanguage, toggleLanguage } from '../i18n/index.js';
import { toggleTheme } from '../theme/index.js';
import { isPaletteShortcut } from '../lib/paletteShortcut.js';
import {
  IconBolt,
  IconClock,
  IconClose,
  IconCode,
  IconEye,
  IconGrid,
  IconRepeat,
  IconSearch,
  IconSpark,
  IconStar,
  IconTarget,
  IconTrophy,
  IconUser,
  IconUsers,
  IconWrench,
} from './Icons';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { paletteEmptyMessage, paletteEmptyState } from '../lib/paletteEmpty.js';
import { readRecent } from '../lib/recentProblems.js';

export const OPEN_PALETTE_EVENT = 'icpc:open-palette';

const PAGES = [
  { to: '/problems', label: 'بنك المسائل', keywords: 'problems bank practice', icon: IconCode },
  { to: '/tools', label: 'الأدوات', keywords: 'tools codeforces dna api studio mashup gym verify bookmarklet', icon: IconWrench },
  { to: '/cf-lab', label: 'مختبر Codeforces', keywords: 'codeforces cf lab insights dna graveyard autopsy', icon: IconTarget },
  { to: '/contest', label: 'المحاكاة الحية', keywords: 'contest live scoreboard', icon: IconClock },
  { to: '/cf-postmortem', label: 'تحليل Codeforces', keywords: 'codeforces postmortem cf analysis radar whatif', icon: IconTrophy },
  { to: '/duel', label: 'تحدي 1 ضد 1', keywords: 'duel 1v1 challenge', icon: IconBolt },
  { to: '/leaderboard', label: 'لوحة الترتيب', keywords: 'leaderboard ranking', icon: IconStar },
  { to: '/path', label: 'مسار التعلّم', keywords: 'learning path roadmap', icon: IconTarget },
  { to: '/skills', label: 'خريطة المهارات', keywords: 'skill map mastery', icon: IconGrid },
  { to: '/review', label: 'مراجعة اليوم', keywords: 'review spaced repetition', icon: IconRepeat },
  { to: '/coach', label: 'لوحة المدرب', keywords: 'coach dashboard team', icon: IconUsers },
  { to: '/profile', label: 'ملفي الشخصي', keywords: 'profile account', icon: IconUser },
  { to: '/numbers', label: 'أرقام المنصة', keywords: 'numbers stats platform', icon: IconGrid },
  { to: '/developers', label: 'المطورون', keywords: 'developers team creators مطورون فريق المطورين', icon: IconUsers },
];

const MAX_RESULTS = 40;
const FILTERS = [
  { key: 'all', label: 'الكل' },
  { key: 'page', label: 'صفحات' },
  { key: 'problem', label: 'مسائل' },
  { key: 'action', label: 'إجراءات' },
];

const DIFF_CLS = { Easy: 'easy', Medium: 'medium', Hard: 'hard' };

const norm = (s) => String(s ?? '').toLowerCase();

/** كل كلمات الاستعلام لازم تكون موجودة في النص (ترتيب حر). */
function matches(haystack, words) {
  return words.every((w) => haystack.includes(w));
}

/**
 * Ctrl+K / ⌘K: بحث فوري في كل مسائل البنك + تنقّل سريع + إجراءات.
 * الكتالوج بيتحمّل مرة واحدة (وبيتكاش في listAllProblems) أول ما البالِت تتفتح.
 */
export default function CommandPalette() {
  const t = useT();
  const lang = useLanguage();
  const navigate = useNavigate();
  const reduceMotion = useReducedMotion();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('all');
  const [active, setActive] = useState(0);
  const [problems, setProblems] = useState(null);
  // آخر المسائل اللي فتحتها — بتتقرا وقت الفتح عشان تبقى محدّثة.
  const [recent, setRecent] = useState([]);
  // فشل تحميل المسائل ≠ إن مفيش مسائل: بنفصلهم عشان الرسالة تقول الحقيقة.
  const [problemsFailed, setProblemsFailed] = useState(false);
  const inputRef = useRef(null);
  const listRef = useRef(null);
  const returnFocus = useRef(null);

  const close = useCallback(() => {
    setOpen(false);
    setQuery('');
    setCategory('all');
    setActive(0);
    const el = returnFocus.current;
    if (el && typeof el.focus === 'function') el.focus();
  }, []);

  const openPalette = useCallback(() => {
    returnFocus.current = document.activeElement;
    setOpen(true);
  }, []);

  useEffect(() => {
    const onKey = (e) => {
      if (isPaletteShortcut(e)) {
        e.preventDefault();
        e.stopPropagation();
        setOpen((was) => {
          if (!was) returnFocus.current = document.activeElement;
          return !was;
        });
      }
    };
    window.addEventListener('keydown', onKey, { capture: true });
    window.addEventListener(OPEN_PALETTE_EVENT, openPalette);
    return () => {
      window.removeEventListener('keydown', onKey, { capture: true });
      window.removeEventListener(OPEN_PALETTE_EVENT, openPalette);
    };
  }, [openPalette]);

  useEffect(() => {
    if (!open) return undefined;
    inputRef.current?.focus();
    setRecent(readRecent(typeof window === 'undefined' ? null : window.localStorage));
    let alive = true;
    if (!problems) {
      listAllProblems()
        .then((res) => alive && setProblems(res?.items ?? []))
        .catch(() => {
          if (!alive) return;
          setProblems([]);
          setProblemsFailed(true);
        });
    }
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      alive = false;
      document.body.style.overflow = prev;
    };
  }, [open, problems]);

  const actions = useMemo(
    () => [
      {
        id: 'act:random',
        group: 'إجراءات',
        icon: IconSpark,
        label: t('مسألة عشوائية'),
        hint: 'random',
        run: () => {
          const list = problems ?? [];
          if (list.length) navigate(`/problem/${list[Math.floor(Math.random() * list.length)].slug}`);
          else navigate('/problems');
        },
      },
      { id: 'act:theme', group: 'إجراءات', icon: IconEye, label: t('تبديل الثيم (فاتح / داكن)'), hint: 'theme dark light', run: () => toggleTheme() },
      { id: 'act:lang', group: 'إجراءات', icon: IconRepeat, label: t('تبديل اللغة (عربي / English)'), hint: 'language arabic english', run: () => toggleLanguage({ animate: true }) },
    ],
    [t, navigate, problems],
  );

  const { items, counts } = useMemo(() => {
    const words = norm(query).split(/\s+/).filter(Boolean);
    const pageItems = PAGES.map((p) => ({
      id: `page:${p.to}`,
      kind: 'page',
      group: 'صفحات',
      icon: p.icon,
      label: t(p.label),
      hint: p.to,
      haystack: norm(`${p.label} ${t(p.label)} ${p.keywords} ${p.to}`),
      run: () => navigate(p.to),
    }));
    const actionItems = actions.map((a) => ({ ...a, kind: 'action', haystack: norm(`${a.label} ${a.hint}`) }));
    // «آخر ما فتحت» بتظهر بس لما مفيش بحث — هي اختصار للرجوع، مش نتيجة بحث.
    const recentItems = words.length
      ? []
      : recent.slice(0, 5).map((item) => ({
          id: `recent:${item.slug}`,
          kind: 'recent',
          group: 'آخر ما فتحت',
          icon: IconClock,
          label: (lang === 'en' && item.title_en) || item.title || item.slug,
          difficulty: item.difficulty ?? null,
          meta: [item.topic].filter(Boolean).join(' · '),
          run: () => navigate(`/problem/${item.slug}`),
        }));

    const matchedPages = pageItems.filter((x) => matches(x.haystack, words));
    const matchedActions = actionItems.filter((x) => matches(x.haystack, words));

    const toProblemItem = (p) => ({
      id: `p:${p.slug}`,
      kind: 'problem',
      group: 'مسائل',
      icon: IconCode,
      label: (lang === 'en' && p.title_en) || p.title || p.title_en || p.slug,
      difficulty: p.difficulty ?? null,
      meta: [p.topic, p.points != null ? `${p.points} pts` : null].filter(Boolean).join(' · '),
      run: () => navigate(`/problem/${p.slug}`),
    });

    let found = [];
    let matchedProblemsTotal = 0;
    if (problems && words.length) {
      for (const p of problems) {
        const hay = norm(`${p.title_en ?? ''} ${p.title ?? ''} ${p.slug} ${p.topic} ${p.difficulty} ${p.points} ${p.code ?? ''}`);
        if (matches(hay, words)) {
          matchedProblemsTotal += 1;
          if (found.length < MAX_RESULTS) found.push(toProblemItem(p));
        }
      }
    } else if (problems && !words.length) {
      matchedProblemsTotal = problems.length;
      if (category === 'problem') found = problems.slice(0, MAX_RESULTS).map(toProblemItem);
    }

    const nav = [...matchedPages, ...matchedActions];
    const allItems = [...recentItems, ...nav, ...found];
    const filtered = category === 'all' ? allItems : allItems.filter((item) => item.kind === category);

    return {
      items: filtered,
      counts: {
        all: matchedPages.length + matchedActions.length + matchedProblemsTotal,
        page: matchedPages.length,
        problem: problems === null ? null : matchedProblemsTotal,
        action: matchedActions.length,
      },
    };
  }, [query, category, problems, actions, navigate, t, lang, recent]);

  useEffect(() => {
    setActive(0);
  }, [query, category]);

  useEffect(() => {
    listRef.current?.querySelector('[data-active="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [active, items]);

  const choose = (item) => {
    close();
    item?.run();
  };

  const onKeyDown = (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      close();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((i) => (items.length ? (i + 1) % items.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((i) => (items.length ? (i - 1 + items.length) % items.length : 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      choose(items[active]);
    }
  };

  let lastGroup = null;
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="cmdk"
          role="presentation"
          onMouseDown={(e) => e.target === e.currentTarget && close()}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reduceMotion ? 0 : 0.16 }}
        >
          <motion.div
            className="cmdk__panel"
            role="dialog"
            aria-modal="true"
            aria-label={t('بحث')}
            onKeyDown={onKeyDown}
            initial={reduceMotion ? false : { opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={reduceMotion ? undefined : { opacity: 0, scale: 0.96, y: 8 }}
            transition={{ type: 'spring', stiffness: 420, damping: 34 }}
          >
            <div className="cmdk__input-row">
              <span className="cmdk__search-icon" aria-hidden="true">
                <IconSearch width={17} height={17} />
              </span>
              <input
                ref={inputRef}
                className="cmdk__input"
                type="text"
                role="combobox"
                aria-expanded="true"
                aria-controls="cmdk-list"
                aria-activedescendant={items[active] ? `cmdk-${items[active].id}` : undefined}
                autoComplete="off"
                spellCheck={false}
                placeholder={t('ابحث عن مسألة أو صفحة أو إجراء…')}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              {query && (
                <button
                  type="button"
                  className="cmdk__clear"
                  onClick={() => {
                    setQuery('');
                    inputRef.current?.focus();
                  }}
                  aria-label={t('إغلاق')}
                >
                  <IconClose width={14} height={14} />
                </button>
              )}
              <button type="button" className="cmdk__esc" onClick={close}>
                Esc
              </button>
            </div>

            <div className="cmdk__filters" role="tablist" aria-label={t('فلتر نتايج البحث')}>
              {FILTERS.map((filter) => {
                const isSelected = category === filter.key;
                const count = counts[filter.key];
                return (
                  <button
                    key={filter.key}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    className={`cmdk__filter${isSelected ? ' cmdk__filter--active' : ''}`}
                    onClick={() => setCategory(filter.key)}
                  >
                    {isSelected && (
                      <motion.span
                        className="cmdk__filter-pill"
                        layoutId="cmdk-filter-pill"
                        transition={reduceMotion ? { duration: 0 } : { type: 'spring', stiffness: 480, damping: 36 }}
                        aria-hidden="true"
                      />
                    )}
                    <span className="cmdk__filter-text">{t(filter.label)}</span>
                    {count !== null && <span className="cmdk__filter-count">{count}</span>}
                  </button>
                );
              })}
            </div>

            <div className="cmdk__list" id="cmdk-list" role="listbox" ref={listRef}>
              {items.length === 0 && (
                <div className="cmdk__empty">
                  {(() => {
                    const state = paletteEmptyState({
                      loading: problems === null,
                      failed: problemsFailed,
                      searching: Boolean(query) || category === 'problem',
                    });
                    return (
                      <>
                        {t(paletteEmptyMessage(state))}
                        {state === 'failed' && (
                          <button
                            type="button"
                            className="btn btn--ghost btn--sm"
                            onClick={() => {
                              setProblemsFailed(false);
                              setProblems(null);
                            }}
                          >
                            {t('جرّب تاني')}
                          </button>
                        )}
                      </>
                    );
                  })()}
                </div>
              )}
              {items.map((item, index) => {
                const header = item.group !== lastGroup ? item.group : null;
                lastGroup = item.group;
                const ItemIcon = item.icon || IconGrid;
                const diffKey = DIFF_CLS[item.difficulty];
                return (
                  <div key={item.id}>
                    {header && <div className="cmdk__group">{t(header)}</div>}
                    <button
                      type="button"
                      id={`cmdk-${item.id}`}
                      role="option"
                      aria-selected={index === active}
                      data-active={index === active}
                      className={`cmdk__item${index === active ? ' cmdk__item--active' : ''}`}
                      onMouseMove={() => setActive(index)}
                      onClick={() => choose(item)}
                    >
                      {index === active && (
                        <motion.span
                          className="cmdk__highlight"
                          layoutId="cmdk-active-row"
                          transition={reduceMotion ? { duration: 0 } : { type: 'spring', stiffness: 500, damping: 38 }}
                          aria-hidden="true"
                        />
                      )}
                      <span className="cmdk__icon" aria-hidden="true">
                        <ItemIcon width={15} height={15} />
                      </span>
                      <span className="cmdk__label" dir="auto">{item.label}</span>
                      {diffKey && (
                        <span className={`cmdk__diff cmdk__diff--${diffKey}`}>{item.difficulty}</span>
                      )}
                      {item.kind === 'page' && item.hint && (
                        <span className="cmdk__route" dir="ltr">{item.hint}</span>
                      )}
                      {item.meta && <span className="cmdk__meta">{item.meta}</span>}
                      {index === active && <kbd className="cmdk__enter" aria-hidden="true">↵</kbd>}
                    </button>
                  </div>
                );
              })}
              {problems && !query && category !== 'action' && (
                <div className="cmdk__tip">{t('اكتب اسم مسألة أو موضوع (DP، Graphs…) — {n} مسألة متاحة للبحث الفوري.', { n: problems.length })}</div>
              )}
            </div>

            <div className="cmdk__foot">
              <div className="cmdk__foot-keys">
                <span><kbd className="kbd">↑</kbd> <kbd className="kbd">↓</kbd> {t('للتنقل')}</span>
                <span><kbd className="kbd">↵</kbd> {t('للفتح')}</span>
                <span><kbd className="kbd">Esc</kbd> {t('للإغلاق')}</span>
              </div>
              <span className="cmdk__foot-brand" dir="ltr">Ctrl + K · /</span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
