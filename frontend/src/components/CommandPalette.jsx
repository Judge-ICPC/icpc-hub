import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { listAllProblems } from '../lib/endpoints.js';
import { useT, useLanguage, toggleLanguage } from '../i18n/index.js';
import { toggleTheme } from '../theme/index.js';
import { IconSearch } from './Icons';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';

export const OPEN_PALETTE_EVENT = 'icpc:open-palette';

const PAGES = [
  { to: '/problems', label: 'بنك المسائل', keywords: 'problems bank practice' },
  { to: '/tools', label: 'الأدوات', keywords: 'tools codeforces dna api studio mashup gym verify bookmarklet' },
  { to: '/contest', label: 'المحاكاة الحية', keywords: 'contest live scoreboard' },
  { to: '/cf-postmortem', label: 'تحليل Codeforces', keywords: 'codeforces postmortem cf analysis radar whatif' },
  { to: '/duel', label: 'تحدي 1 ضد 1', keywords: 'duel 1v1 challenge' },
  { to: '/leaderboard', label: 'لوحة الترتيب', keywords: 'leaderboard ranking' },
  { to: '/path', label: 'مسار التعلّم', keywords: 'learning path roadmap' },
  { to: '/skills', label: 'خريطة المهارات', keywords: 'skill map mastery' },
  { to: '/review', label: 'مراجعة اليوم', keywords: 'review spaced repetition' },
  { to: '/coach', label: 'لوحة المدرب', keywords: 'coach dashboard team' },
  { to: '/profile', label: 'ملفي الشخصي', keywords: 'profile account' },
  { to: '/numbers', label: 'أرقام المنصة', keywords: 'numbers stats platform' },
];

const MAX_RESULTS = 40;
const FILTERS = [
  { key: 'all', label: 'الكل' },
  { key: 'page', label: 'صفحات' },
  { key: 'problem', label: 'مسائل' },
  { key: 'action', label: 'إجراءات' },
];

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
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen((was) => {
          if (!was) returnFocus.current = document.activeElement;
          return !was;
        });
      }
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener(OPEN_PALETTE_EVENT, openPalette);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener(OPEN_PALETTE_EVENT, openPalette);
    };
  }, [openPalette]);

  useEffect(() => {
    if (!open) return undefined;
    inputRef.current?.focus();
    let alive = true;
    if (!problems) {
      listAllProblems()
        .then((res) => alive && setProblems(res?.items ?? []))
        .catch(() => alive && setProblems([]));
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
        label: t('مسألة عشوائية'),
        hint: 'random',
        run: () => {
          const list = problems ?? [];
          if (list.length) navigate(`/problem/${list[Math.floor(Math.random() * list.length)].slug}`);
          else navigate('/problems');
        },
      },
      { id: 'act:theme', group: 'إجراءات', label: t('تبديل الثيم (فاتح / داكن)'), hint: 'theme dark light', run: () => toggleTheme() },
      { id: 'act:lang', group: 'إجراءات', label: t('تبديل اللغة (عربي / English)'), hint: 'language arabic english', run: () => toggleLanguage({ animate: true }) },
    ],
    [t, navigate, problems],
  );

  const items = useMemo(() => {
    const words = norm(query).split(/\s+/).filter(Boolean);
    const pageItems = PAGES.map((p) => ({
      id: `page:${p.to}`,
      kind: 'page',
      group: 'صفحات',
      label: t(p.label),
      hint: p.to,
      haystack: norm(`${p.label} ${t(p.label)} ${p.keywords} ${p.to}`),
      run: () => navigate(p.to),
    }));
    const actionItems = actions.map((a) => ({ ...a, kind: 'action', haystack: norm(`${a.label} ${a.hint}`) }));
    const nav = [...pageItems, ...actionItems].filter((x) => matches(x.haystack, words));

    const toProblemItem = (p) => ({
      id: `p:${p.slug}`,
      kind: 'problem',
      group: 'مسائل',
      label: (lang === 'en' && p.title_en) || p.title || p.title_en || p.slug,
      meta: [p.topic, p.difficulty, p.points != null ? `${p.points} pts` : null].filter(Boolean).join(' · '),
      run: () => navigate(`/problem/${p.slug}`),
    });

    let found = [];
    if (problems && words.length) {
      for (const p of problems) {
        const hay = norm(`${p.title_en ?? ''} ${p.title ?? ''} ${p.slug} ${p.topic} ${p.difficulty} ${p.points} ${p.code ?? ''}`);
        if (matches(hay, words)) {
          found.push(toProblemItem(p));
          if (found.length >= MAX_RESULTS) break;
        }
      }
    } else if (problems && !words.length && category === 'problem') {
      found = problems.slice(0, MAX_RESULTS).map(toProblemItem);
    }
    const allItems = [...nav, ...found];
    return category === 'all' ? allItems : allItems.filter((item) => item.kind === category);
  }, [query, category, problems, actions, navigate, t, lang]);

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
          <IconSearch width={17} height={17} />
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
          <kbd className="kbd">Esc</kbd>
        </div>
        <div className="cmdk__filters" role="tablist" aria-label={t('فلتر نتايج البحث')}>
          {FILTERS.map((filter) => (
            <button
              key={filter.key}
              type="button"
              role="tab"
              aria-selected={category === filter.key}
              className={`cmdk__filter${category === filter.key ? ' cmdk__filter--active' : ''}`}
              onClick={() => setCategory(filter.key)}
            >
              {t(filter.label)}
            </button>
          ))}
        </div>
        <div className="cmdk__list" id="cmdk-list" role="listbox" ref={listRef}>
          {items.length === 0 && (
            <div className="cmdk__empty">
              {problems === null && (query || category === 'problem') ? t('بيحمّل المسائل…') : t('مفيش نتايج')}
            </div>
          )}
          {items.map((item, index) => {
            const header = item.group !== lastGroup ? item.group : null;
            lastGroup = item.group;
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
                      transition={{ type: 'spring', stiffness: 500, damping: 38 }}
                      aria-hidden="true"
                    />
                  )}
                  <span className="cmdk__label" dir="auto">{item.label}</span>
                  {item.meta && <span className="cmdk__meta">{item.meta}</span>}
                </button>
              </div>
            );
          })}
          {problems && !query && (
            <div className="cmdk__tip">{t('اكتب اسم مسألة أو موضوع (DP، Graphs…) — {n} مسألة متاحة للبحث الفوري.', { n: problems.length })}</div>
          )}
        </div>
        <div className="cmdk__foot">
          <span><kbd className="kbd">↑</kbd> <kbd className="kbd">↓</kbd> {t('للتنقل')}</span>
          <span><kbd className="kbd">↵</kbd> {t('للفتح')}</span>
          <span><kbd className="kbd">Esc</kbd> {t('للإغلاق')}</span>
        </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
